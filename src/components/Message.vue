<template>
  <div v-if="show" class="block" :class="{ 'is-contained': contained }">
    <article class="message" :class="message.style">
      <div v-if="message.title || message.icon" class="message-header">
        <p>
          <Icon v-if="message.icon" class="fa-fw" :icon="message.icon" />
          {{ message.title }}
        </p>
      </div>
      <div
        v-if="message.content"
        class="message-body"
        v-html="message.content"
      ></div>
    </article>
  </div>
</template>

<script>
import fetchOptions from "@/utils/fetchOptions.js";
import sanitizeHtml from "@/utils/sanitizeHtml.js";
import { readJsonField, readJsonValue } from "@/utils/json.js";
import updateScheduler from "@/utils/updateScheduler.js";
import Icon from "./Icon.vue";

const isSpec = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export default {
  name: "Message",
  components: {
    Icon,
  },
  props: {
    item: Object,
  },
  data: function () {
    return {
      message: {},
    };
  },
  computed: {
    show: function () {
      return this.message.title || this.message.content;
    },
    contained: function () {
      return this.item?.url && this.item.sanitize !== false;
    },
  },
  watch: {
    item: {
      immediate: true,
      // A page switch rebuilds the config and replaces this prop, so the
      // endpoint has to be queried again, not just reset to the config value.
      handler: function (item) {
        updateScheduler.unregister(this);
        this.message = { ...item };
        this.getMessage();

        const interval = item?.url ? this.updateInterval(item) : 0;
        if (interval > 0) {
          updateScheduler.register(this, interval, this.getMessage);
        }
      },
    },
  },
  beforeUnmount: function () {
    updateScheduler.unregister(this);
  },
  methods: {
    getMessage: async function () {
      const item = this.item;
      if (!item?.url) {
        return;
      }

      let fetchedMessage = await this.downloadMessage(item.url);

      // A page switch during the fetch makes this response obsolete.
      if (item !== this.item) {
        return;
      }

      if (item.mapping) {
        fetchedMessage = this.mapRemoteMessage(fetchedMessage);
      }

      if (fetchedMessage.content && item.sanitize !== false) {
        const { html, removed } = sanitizeHtml(fetchedMessage.content);
        fetchedMessage.content = html || null;
        if (removed.length) {
          console.warn(
            `XSS protection removed potentially unsafe HTML from the message at ${item.url}:`,
            removed.join(", "),
          );
        }
      }

      // keep the original config value if no value is provided by the endpoint
      for (const prop of ["title", "style", "content", "icon"]) {
        if (prop in fetchedMessage && fetchedMessage[prop] !== null) {
          this.message[prop] = fetchedMessage[prop];
        }
      }
    },

    // Never rejects, so a failing endpoint cannot break the refresh loop.
    downloadMessage: async function (url) {
      try {
        const response = await fetch(
          url,
          fetchOptions({
            item: this.item,
            init: { headers: { Accept: "application/json" } },
          }),
        );

        if (!response.ok) {
          throw new Error(`${response.status} error`);
        }

        const message = await response.json();
        return message instanceof Object ? message : {};
      } catch (error) {
        console.warn(`Failed to fetch message from ${url}:`, error);
        return {};
      }
    },

    mapRemoteMessage: function (message) {
      const mapped = {};
      for (const [prop, field] of Object.entries(this.item.mapping)) {
        const value = this.mapField(message, field);
        if (value) {
          mapped[prop] = value;
        }
      }
      return mapped;
    },

    mapField: function (message, field) {
      if (isSpec(field)) {
        return readJsonValue(message, field.value, field.where, field.format);
      }
      const value = readJsonField(message, field);
      return value === undefined && String(field).includes("{")
        ? readJsonValue(message, field)
        : value;
    },

    updateInterval: function (item) {
      let key = "updateIntervalMs";
      if (!Object.hasOwn(item, key) && Object.hasOwn(item, "refreshInterval")) {
        console.info(
          `[LEGACY] The message uses "refreshInterval", the old name of "${key}". Both work.`,
        );
        key = "refreshInterval";
      }
      return parseInt(item[key], 10) || 0;
    },
  },
};
</script>
