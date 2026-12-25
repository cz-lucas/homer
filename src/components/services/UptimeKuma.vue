<template>
  <Generic :item="item" :subtitle="statusMessage" :status="status" />
</template>

<script>
import service from "@/mixins/service.js";
import { displayPercent } from "@/utils/format.js";
import {
  deleteExpiredCacheEntries,
  fetchCacheEntry,
} from "@/stores/UptimeKuma.js";

const PAGE_STATE = {
  good: "online",
  warn: "warning",
  bad: "offline",
  maintenance: "maintenance",
};

const BEAT_STATE = {
  0: "offline",
  1: "online",
  2: "warning",
  3: "maintenance",
};

export default {
  name: "UptimeKuma",
  mixins: [service],
  data: () => ({
    incident: null,
    heartbeat: null,
    serverError: null,
  }),
  computed: {
    slug: function () {
      return this.item.slug ? this.item.slug : "default";
    },
    state: function () {
      if (!this.incident) {
        return "";
      }
      return this.activeIncident ? "bad" : this.pageStatus;
    },
    activeIncident: function () {
      return this.incident?.incident ?? this.incident?.incidents?.[0];
    },
    status: function () {
      if (this.serverError) {
        return this.reachabilityStatus();
      }
      if (this.item.monitorId) {
        return this.monitorStatus;
      }
      return this.state
        ? { state: PAGE_STATE[this.state], label: displayPercent(this.uptime) }
        : null;
    },
    monitorStatus: function () {
      if (!this.heartbeat) {
        return null;
      }
      const beat = this.lastHeartBeatList[this.item.monitorId];
      if (!beat) {
        return { state: "unknown", label: "no data" };
      }
      return {
        state: BEAT_STATE[beat.status] ?? "unknown",
        label: displayPercent(
          this.heartbeat.uptimeList[`${this.item.monitorId}_24`] * 100,
        ),
      };
    },
    lastHeartBeatList: function () {
      let result = {};

      for (let id in this.heartbeat.heartbeatList) {
        let index = this.heartbeat.heartbeatList[id].length - 1;
        if (index >= 0) {
          result[id] = this.heartbeat.heartbeatList[id][index];
        }
      }

      return result;
    },
    pageStatus: function () {
      if (!this.heartbeat) {
        return "";
      }
      if (Object.keys(this.lastHeartBeatList).length === 0) {
        return "";
      }
      let result = "good";
      let hasUp = false;
      for (let id in this.lastHeartBeatList) {
        let beat = this.lastHeartBeatList[id];
        if (beat.status == 3) {
          return "maintenance";
        } else if (beat.status == 1) {
          hasUp = true;
        } else {
          result = "warn";
        }
      }
      if (!hasUp) {
        result = "bad";
      }
      return result;
    },
    statusMessage: function () {
      if (this.serverError || !this.incident) {
        return "";
      }
      if (this.activeIncident) {
        return this.activeIncident.title;
      }

      let message;
      switch (this.pageStatus) {
        case "good":
          message = "All Systems Operational";
          break;
        case "warn":
          message = "Partially Degraded Service";
          break;
        case "bad":
          message = "Degraded Service";
          break;
        case "maintenance":
          message = "Under Maintenance";
          break;
        default:
          message = "Unknown service status";
      }
      return message;
    },
    uptime: function () {
      if (!this.heartbeat) {
        return null;
      }
      let data = [];
      for (let id in this.lastHeartBeatList) {
        data.push(this.heartbeat.uptimeList[id + "_24"]);
      }
      const percent = data.reduce((a, b) => a + b, 0) / data.length || 0;
      return percent * 100;
    },
  },
  methods: {
    heartbeatStatus: function (heartbeat) {
      const beats = heartbeat.heartbeatList?.[this.item.monitorId];
      return {
        ...heartbeat,
        status: beats?.[beats.length - 1]?.status ?? null,
      };
    },
    fetchData: function () {
      const now = Date.now();
      deleteExpiredCacheEntries();
      const heartbeatEndpoint = `${this.endpoint}/api/status-page/heartbeat/${this.slug}`;
      const requests = [
        fetchCacheEntry(
          heartbeatEndpoint,
          this.item.monitorId ?? null,
          () =>
            this.fetch(
              `/api/status-page/heartbeat/${this.slug}?cachebust=${now}`,
            ),
          (heartbeat) => {
            if (
              this.item.monitorId &&
              !Object.hasOwn(heartbeat.heartbeatList, this.item.monitorId)
            ) {
              throw new Error(
                `No monitor with id "${this.item.monitorId}" on status page "${this.slug}"`,
              );
            }
            return this.item.monitorId
              ? this.heartbeatStatus(heartbeat)
              : heartbeat;
          },
        ).then((heartbeat) => {
          this.heartbeat = heartbeat;
        }),
      ];
      if (!this.item.monitorId) {
        const incidentEndpoint = `${this.endpoint}/api/status-page/${this.slug}`;
        requests.push(
          fetchCacheEntry(incidentEndpoint, null, () =>
            this.fetch(`/api/status-page/${this.slug}?cachebust=${now}`),
          ).then((incident) => {
            this.incident = incident;
          }),
        );
      }

      return this.load(...requests);
    },
  },
};
</script>
