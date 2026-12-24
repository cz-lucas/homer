<template>
  <Generic
    :item="item"
    :subtitle="displayVersion(versionstring)"
    :status="reachabilityStatus()"
    :badges="badges"
  />
</template>

<script>
import service from "@/mixins/service.js";
import { displayVersion } from "@/utils/format.js";

export default {
  name: "Bazarr",
  mixins: [service],
  data: () => ({
    counts: null,
    serverError: null,
    versionstring: null,
  }),
  computed: {
    badges() {
      return [
        {
          key: "missing",
          label: "Missing subtitles",
          value: this.counts && this.counts.episodes + this.counts.movies,
          tone: "accent",
          cap: false,
        },
        {
          key: "warnings",
          label: "Warning",
          value: this.counts && this.counts.status + this.counts.providers,
          tone: "warning",
        },
      ];
    },
  },
  methods: {
    displayVersion,
    fetchData: function () {
      const headers = { "X-Api-Key": this.item.apikey };
      const requests = [
        this.fetch("/api/badges", { headers }).then((counts) => {
          this.counts = counts;
        }),
      ];

      if (!this.item.subtitle) {
        requests.push(
          this.fetch("/api/system/status", { headers }).then(({ data }) => {
            this.versionstring = data.bazarr_version;
          }),
        );
      }

      return this.load(...requests);
    },
  },
};
</script>
