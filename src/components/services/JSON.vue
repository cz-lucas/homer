<template>
  <Generic :item="item" :subtitle="subtitle" :status="status" :badges="badges">
    <template v-if="parts.length" #subtitle>
      <span v-for="(part, index) in parts" :key="index">
        <span v-if="index" class="mx-1"> | </span>
        <Icon v-if="part.icon" :icon="part.icon" /> {{ part.text }}
      </span>
    </template>
  </Generic>
</template>

<script>
import service from "@/mixins/service.js";
import { matches, readJsonValue } from "@/utils/json.js";
import Icon from "@/components/Icon.vue";

const STATES = [
  "online",
  "warning",
  "busy",
  "maintenance",
  "offline",
  "unknown",
];

const isObject = (value) => value !== null && typeof value === "object";

export default {
  name: "JSON",
  components: {
    Icon,
  },
  mixins: [service],
  data: () => ({
    response: null,
    serverError: null,
  }),
  computed: {
    mapping: function () {
      return isObject(this.item.mapping) ? this.item.mapping : {};
    },
    loaded: function () {
      return this.serverError === false && this.response !== null;
    },
    subtitle: function () {
      return (this.loaded && this.text(this.mapping.subtitle)) || null;
    },
    parts: function () {
      if (!this.loaded || !Array.isArray(this.mapping.subtitle)) {
        return [];
      }
      return this.mapping.subtitle
        .filter(isObject)
        .map(({ icon, value, where, format }) => ({
          icon,
          text: this.text(value, where, format),
        }))
        .filter((part) => part.text);
    },
    status: function () {
      if (!this.loaded) {
        return this.reachabilityStatus();
      }
      const rule = isObject(this.mapping.status)
        ? this.mapping.status
        : { value: this.mapping.status };
      const state = this.stateOf(rule);
      const label = this.text(rule.label, rule.where, rule.format);
      return { state, label: label || state };
    },
    badges: function () {
      const badges = Array.isArray(this.mapping.badges)
        ? this.mapping.badges.filter(isObject)
        : [];
      return badges.map((badge, index) => ({
        key: `badge${index + 1}`,
        label: badge.label,
        value: this.loaded ? this.badgeValue(badge) : null,
        tone: badge.tone ?? "info",
        cap: badge.cap,
        showZero: badge.showZero,
      }));
    },
  },
  methods: {
    value: function (spec, where, format) {
      return readJsonValue(this.response, spec, where, format);
    },
    text: function (spec, where, format) {
      return String(this.value(spec, where, format) ?? "").trim();
    },
    badgeValue: function ({ value, where, format, showZero }) {
      const count = this.value(value, where);
      return count === 0 && !showZero ? 0 : this.value(value, where, format);
    },
    stateOf: function (rule) {
      if (typeof rule.value !== "string") {
        return "online";
      }
      const value = this.value(rule.value, rule.where);
      const listed = STATES.filter(
        (state) => rule[state] !== undefined && rule[state] !== null,
      );
      if (!listed.length) {
        return value ? "online" : "offline";
      }
      const unlisted = listed.includes("online") ? "offline" : "online";
      return listed.find((state) => matches(rule[state], value)) ?? unlisted;
    },
    fetchData: function () {
      if (!this.item.endpoint && !this.requireConfig("url")) {
        return;
      }
      return this.load(
        this.fetch("").then((response) => {
          this.response = response;
        }),
      );
    },
  },
};
</script>
