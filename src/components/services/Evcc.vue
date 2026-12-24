<template>
  <Generic :item="item" :badges="badges">
    <template v-if="line.length" #subtitle>
      <span
        v-for="(metric, index) in line"
        :key="metric.key"
        :title="metric.label"
      >
        <span v-if="index" class="mx-1"> | </span>
        <i :class="metric.icon"></i> {{ metric.value }}
      </span>
    </template>
  </Generic>
</template>

<script>
import service from "@/mixins/service.js";
import { displayPercent } from "@/utils/format.js";

const BATTERY_LEVELS = ["empty", "quarter", "half", "three-quarters", "full"];

const METRICS = [
  {
    key: "pv",
    path: ".pvPower",
    label: "Solar power",
    icon: "fa-solid fa-solar-panel",
    unit: "W",
  },
  {
    key: "home",
    path: ".homePower",
    label: "Home power",
    icon: "fa-solid fa-house",
    unit: "W",
  },
  {
    key: "grid",
    path: ".grid.power",
    label: "Grid power",
    icon: "fa-solid fa-plug",
    unit: "W",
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
    unit: "W",
  },
  {
    key: "co2",
    path: ".tariffCo2",
    label: "Grid CO₂ intensity",
    icon: "fa-solid fa-leaf",
    unit: "g/kWh",
  },
];

const LINE = ["pv", "home", "battery", "grid", "co2"];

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
    line() {
      return LINE.map((key) => this.metrics[key]).filter(Boolean);
    },
    badges() {
      return [
        {
          key: "soc",
          label: "Battery charge",
          value: this.metrics.soc?.value ?? null,
        },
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
    createValueString: function (value, unit) {
      if (unit === "%") {
        return displayPercent(value, 0);
      }
      const kilowattConversionThreshold = Number.isInteger(
        this.item.kilowattConversionThreshold,
      )
        ? this.item.kilowattConversionThreshold
        : 1000;

      if (unit === "W" && Math.abs(value) >= kilowattConversionThreshold) {
        value = value / 1000;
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
