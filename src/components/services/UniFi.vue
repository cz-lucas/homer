<template>
  <Generic
    :item="item"
    :subtitle="displayVersion(versionstring)"
    :status="status"
    :badges="badges"
  />
</template>

<script>
import service from "@/mixins/service.js";
import { displayVersion } from "@/utils/format.js";

const API = "/proxy/network/integration/v1";
const DEVICE_BADGES = ["online", "offline", "other"];
const OFFLINE_STATES = ["OFFLINE", "CONNECTION_INTERRUPTED", "ISOLATED"];
const countIn = (devices, states) =>
  devices.data.filter((device) => states.includes(device.state)).length;

export default {
  name: "UniFi",
  mixins: [service],
  data: () => ({
    siteId: null,
    clients: null,
    online: null,
    offline: null,
    other: null,
    internet: null,
    serverError: null,
    versionstring: null,
  }),
  computed: {
    status() {
      if (this.serverError || this.internet === null) {
        return null;
      }
      return { state: this.internet ? "online" : "offline", label: null };
    },
    badges() {
      return [
        {
          key: "clients",
          label: "Clients",
          value: this.clients,
          tone: "info",
          cap: false,
        },
        {
          key: "online",
          label: "Online devices",
          value: this.online,
          tone: "success",
          cap: false,
        },
        {
          key: "offline",
          label: "Offline devices",
          value: this.offline,
          tone: "danger",
        },
        {
          key: "other",
          label: "Other devices (updating, adopting, etc.)",
          value: this.other,
          tone: "neutral",
          cap: false,
        },
        this.connectionBadge(),
      ];
    },
  },
  methods: {
    displayVersion,
    fetchData: function () {
      const headers = { "X-Api-Key": this.item.apikey };
      const requests = [this.fetchCounts(headers)];

      if (this.isValueShown("internet")) {
        requests.push(
          this.optional(this.fetch("/api/system")).then((system) => {
            this.internet = system?.hasInternet ?? null;
          }),
        );
      }

      if (!this.item.subtitle) {
        requests.push(
          this.fetch(`${API}/info`, { headers }).then((info) => {
            this.versionstring = info.applicationVersion;
          }),
        );
      }

      return this.load(...requests);
    },
    fetchCounts: async function (headers) {
      this.siteId ??= await this.findSiteId(headers);
      const site = `${API}/sites/${this.siteId}`;
      const showDevices = DEVICE_BADGES.some((key) => this.isValueShown(key));

      const [clients, devices] = await Promise.all([
        this.isValueShown("clients") &&
          this.fetch(`${site}/clients?limit=1`, { headers }),
        showDevices && this.fetch(`${site}/devices?limit=200`, { headers }),
      ]);
      this.clients = clients ? clients.totalCount : null;

      if (devices) {
        this.online = countIn(devices, ["ONLINE"]);
        this.offline = countIn(devices, OFFLINE_STATES);
        this.other = devices.data.length - this.online - this.offline;
      }
    },
    findSiteId: async function (headers) {
      const name = this.item.site || "default";
      const sites = await this.fetch(
        `${API}/sites?filter=internalReference.eq('${name}')`,
        { headers },
      );
      const site = sites.data.find((entry) => entry.internalReference === name);
      if (!site) {
        throw new Error(`No UniFi site "${name}"`);
      }
      return site.id;
    },
  },
};
</script>
