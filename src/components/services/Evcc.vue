<template>
  <Generic class="evcc-card" :item="item" :badges="badges">
    <template
      v-if="metrics.pv || metrics.home || metrics.battery || metrics.grid"
      #subtitle
    >
      <div class="evcc-metrics">
        <span v-if="metrics.pv" :title="metrics.pv.label">
          <i :class="metrics.pv.icon"></i> {{ metrics.pv.value }}
        </span>
        <span
          v-if="metrics.pv && (metrics.home || metrics.battery || metrics.grid)"
          class="mx-1"
          >|</span
        >
        <span v-if="metrics.home" :title="metrics.home.label">
          <i :class="metrics.home.icon"></i> {{ metrics.home.value }}
        </span>
        <span
          v-if="metrics.home && (metrics.battery || metrics.grid)"
          class="mx-1"
          >|</span
        >
        <span v-if="metrics.battery" :title="metrics.battery.label">
          <i :class="metrics.battery.icon"></i> {{ metrics.battery.value }}
        </span>
        <span v-if="metrics.battery && metrics.grid" class="mx-1">|</span>
        <span v-if="metrics.grid" :title="metrics.grid.label">
          <i :class="metrics.grid.icon"></i> {{ metrics.grid.value }}
        </span>
      </div>
    </template>
  </Generic>
</template>

<script>
import service from "@/mixins/service.js";

const BATTERY_LEVELS = ["empty", "quarter", "half", "three-quarters", "full"];

const METRICS = [
  {
    key: "pv",
    path: ".pvPower",
    label: "Solar power",
    icon: "fa-solid fa-solar-panel",
    unit: " W",
  },
  {
    key: "home",
    path: ".homePower",
    label: "Home power",
    icon: "fa-solid fa-house",
    unit: " W",
  },
  {
    key: "grid",
    path: ".grid.power",
    label: "Grid power",
    icon: "fa-solid fa-plug",
    unit: " W",
  },
  {
    key: "soc",
    path: ".battery.soc",
    label: "Battery charge",
    icon: (soc) =>
      `fa-solid fa-battery-${BATTERY_LEVELS[Math.min(Math.round(soc / 25), 4)]}`,
    unit: "%",
  },
  {
    key: "battery",
    path: ".battery.power",
    label: "Battery power",
    icon: "fa-solid fa-car-battery",
    unit: " W",
  },
  {
    key: "co2",
    path: ".tariffCo2",
    label: "Grid CO₂ intensity",
    icon: "fa-solid fa-leaf",
    unit: " g/kWh",
  },
];

const STATE_QUERY = `{${METRICS.map(({ key, path }) => `${key}:(${path}?//null)`).join(",")}}`;

export default {
  name: "Evcc",
  mixins: [service],
  data: () => ({
    state: null,
    serverError: null,
  }),
  computed: {
    metrics() {
      if (this.serverError || !this.state) {
        return {};
      }
      return Object.fromEntries(
        METRICS.flatMap(({ key, label, icon, unit }) => {
          const value = this.state[key];
          if (!this.isValueShown(key) || typeof value !== "number") {
            return [];
          }
          return [
            [
              key,
              {
                key,
                label,
                icon: typeof icon === "function" ? icon(value) : icon,
                value: `${this.createValueString(value, unit)}`,
              },
            ],
          ];
        }),
      );
    },
    badges() {
      return [
        ...Object.values(this.metrics)
          .filter(({ key }) => key === "soc" || key === "co2")
          .map(({ key, label, value }) => ({
            key,
            label,
            value,
            ...(key === "co2" ? { cap: false } : {}),
            ...(key === "soc" ? { showZero: true } : {}),
          })),
        this.connectionBadge(),
      ];
    },
  },
  methods: {
    fetchData: function () {
      return this.load(
        this.fetch(`/api/state?jq=${encodeURIComponent(STATE_QUERY)}`).then(
          (state) => {
            if (!Object.values(state).some((v) => typeof v === "number")) {
              throw new Error("No EVCC power data in the response");
            }
            this.state = state;
          },
        ),
      );
    },
    // Converts the value from W to kW if it is bigger than 500W and adds the unit
    createValueString: function (value, unit) {
      // Remove all leading whitespaces from the unit
      unit = unit.trimStart();

      const kilowattConversionThreshold = Number.isInteger(
        this.item.kilowattConversionThreshold,
      )
        ? this.item.kilowattConversionThreshold
        : 500;

      if (unit === "W" && Math.abs(value) >= kilowattConversionThreshold) {
        // Convert value to kW
        value = value / 1000;

        // Round value
        value = Math.round(value * 10) / 10;

        unit = "k" + unit;
      } else {
        value = Math.round(value);
      }
      return value + " " + unit;
    },
  },
};
</script>

<style scoped>
/* card-contract: off style -- power metrics need the full subtitle width beneath the badges */
.evcc-card :deep(.card-content) {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: 1fr;
  grid-template-areas: "body";
}

.evcc-card :deep(.card-badges) {
  position: absolute;
  inset-block-start: var(--card-pad-block);
  inset-inline-end: var(--card-pad);
  margin-inline-end: 0;
}
</style>
