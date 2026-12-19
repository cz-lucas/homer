import { describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import JSONCard from "@/components/services/JSON.vue";
import Generic from "@/components/services/Generic.vue";

const show = async (mapping, body, status = 200) => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
  vi.spyOn(console, "error").mockImplementation(() => {});
  const card = mount(JSONCard, {
    props: {
      item: { name: "API", endpoint: "https://api.example.com", mapping },
    },
    global: { components: { Generic }, provide: { config: () => ({}) } },
  });
  await flushPromises();
  return card;
};

const props = async (...args) =>
  (await show(...args)).findComponent(Generic).props();

describe("JSON", () => {
  it("shows a field, or text with placeholders", async () => {
    const match = { p1: "Alcaraz", p2: "Sinner", sets: [1, 0] };

    expect((await props({ subtitle: "p1" }, match)).subtitle).toBe("Alcaraz");
    expect(
      (await props({ subtitle: "{p1} vs {p2}, {sets.0}-{sets.1}" }, match))
        .subtitle,
    ).toBe("Alcaraz vs Sinner, 1-0");
  });

  it("shows a list of values with icons as the subtitle", async () => {
    const card = await show(
      {
        subtitle: [
          { icon: "fas fa-temperature-half", value: "{temperature} °C" },
          { icon: "fas fa-bell", value: "alerts" },
          { icon: "fas fa-droplet", value: "humidity" },
        ],
      },
      { temperature: 21.4, humidity: 48 },
    );
    const subtitle = card.find(".subtitle");

    expect(subtitle.text().replace(/\s+/g, " ")).toBe("21.4 °C | 48");
    expect(subtitle.findAll("i").map((icon) => icon.classes())).toEqual([
      ["fas", "fa-temperature-half"],
      ["fas", "fa-droplet"],
    ]);
  });

  it("shows nothing when every placeholder is empty", async () => {
    expect((await props({ subtitle: "{p1} vs {p2}" }, {})).subtitle).toBe(null);
  });

  it("rounds numbers and counts lists", async () => {
    const { badges } = await props(
      { badges: [{ value: "uptime" }, { value: "{alerts} alerts" }] },
      { uptime: 97.82608695652173, alerts: ["fan", "disk"] },
    );

    expect(badges.map((badge) => badge.value)).toEqual([97.83, "2 alerts"]);
  });

  it("counts the items of a list that match where", async () => {
    const mapping = {
      status: {
        value: "sites",
        where: { state: "down" },
        online: [0],
        label: "{sites} down, {uptime} %",
      },
      badges: [
        { value: "{sites} failing", where: { state: ["down", "slow"] } },
      ],
    };
    const sites = (...states) => ({
      uptime: 99.5,
      sites: states.map((state, index) => ({ name: `site${index}`, state })),
    });

    const failing = await props(mapping, sites("up", "down", "slow"));
    expect(failing.status).toEqual({
      state: "offline",
      label: "1 down, 99.5 %",
    });
    expect(failing.badges[0].value).toBe("2 failing");

    const healthy = await props(mapping, sites("up", "slow"));
    expect(healthy.status).toEqual({
      state: "online",
      label: "0 down, 99.5 %",
    });
    expect(healthy.badges[0].value).toBe("1 failing");
  });

  it("formats values, and keeps zero badges hidden", async () => {
    const errors = { value: "errors", format: ["displayCount", "error"] };
    const card = await show(
      {
        subtitle: [{ value: "{used} of {total}", format: "displaySize" }],
        status: {
          value: "temperature",
          label: "temperature",
          format: ["displayTemperature", "°F", 0],
        },
        badges: [
          { value: "uptime", format: "displayDuration" },
          errors,
          { ...errors, showZero: true },
          {
            value: "sites",
            where: { state: "down" },
            format: ["displayCount", "site"],
          },
        ],
      },
      {
        used: 1536,
        total: 1073741824,
        temperature: 71.6,
        uptime: 90061,
        errors: 0,
        sites: [{ state: "up" }, { state: "down" }, { state: "up" }],
      },
    );
    const { status, badges } = card.findComponent(Generic).props();

    expect(card.find(".subtitle").text()).toBe("1.50 KiB of 1.00 GiB");
    expect(status).toEqual({ state: "online", label: "72 °F" });
    expect(badges.map((badge) => badge.value)).toEqual([
      "1d 01h 01m",
      0,
      "0 errors",
      "1 site",
    ]);
    expect(card.findAll(".badge").map((badge) => badge.text())).toEqual([
      "1d 01h 01m",
      "0 errors",
      "1 site",
    ]);
  });

  it.each([
    ["up", "online"],
    ["degraded", "warning"],
    ["down", "offline"],
  ])("reads %s as %s", async (state, expected) => {
    const mapping = {
      status: { value: "state", online: ["up"], warning: ["degraded"] },
    };

    expect((await props(mapping, { state })).status.state).toBe(expected);
  });

  it("matches a missing value with null", async () => {
    const mapping = {
      status: { value: "conclusion", online: ["success"], busy: [null] },
    };

    expect((await props(mapping, { conclusion: null })).status.state).toBe(
      "busy",
    );
    expect((await props(mapping, {})).status.state).toBe("busy");
    expect((await props(mapping, { conclusion: "failure" })).status.state).toBe(
      "offline",
    );
  });

  it("follows the request without a status value", async () => {
    expect((await props({}, {})).status).toEqual({
      state: "online",
      label: "online",
    });
    expect((await props({}, {}, 500)).status).toEqual({
      state: "offline",
      label: "offline",
    });
  });

  it("shows only the offline status when the request fails", async () => {
    const card = await show(
      { subtitle: [{ value: "name" }], badges: [{ value: "count" }] },
      { name: "API", count: 3 },
      500,
    );
    const { status, badges } = card.findComponent(Generic).props();

    expect(status.state).toBe("offline");
    expect(badges[0].value).toBe(null);
    expect(card.find(".subtitle").exists()).toBe(false);
  });

  it("never renders HTML from the API", async () => {
    const body = { name: '<img src="x" onerror="alert(1)">' };
    const text = await show(
      { subtitle: "name", badges: [{ value: "name" }] },
      body,
    );
    const list = await show(
      { subtitle: [{ icon: "fas fa-tag", value: "name" }] },
      body,
    );

    for (const card of [text, list]) {
      expect(card.find(".subtitle").text()).toBe(body.name);
      expect(card.find("img").exists()).toBe(false);
    }
    expect(text.find(".badge").text()).toBe(body.name);
  });
});
