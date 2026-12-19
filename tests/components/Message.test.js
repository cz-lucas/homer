import { afterEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import Message from "@/components/Message.vue";

afterEach(() => vi.useRealTimers());

const ENDPOINT = "https://status.example/message";

const respond = (body, { ok = true, status = 200 } = {}) => ({
  ok,
  status,
  json: async () => body,
});

const serve = (body, init) =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => respond(body, init)),
  );

const mountMessage = async (item) => {
  const wrapper = mount(Message, { props: { item } });
  await flushPromises();
  return wrapper;
};

const useSchedulerClock = () => {
  vi.useFakeTimers({
    toFake: [
      "setInterval",
      "clearInterval",
      "setTimeout",
      "clearTimeout",
      "Date",
    ],
  });
  for (const method of ["info", "log", "groupCollapsed", "groupEnd"]) {
    vi.spyOn(console, method).mockImplementation(() => {});
  }
};

const title = (wrapper) => wrapper.find(".message-header").text();
const body = (wrapper) => wrapper.find(".message-body");

describe("Message", () => {
  it("shows a static message without fetching", async () => {
    serve({});
    const message = await mountMessage({
      title: "Hi",
      content: "<b>there</b>",
    });

    expect(title(message)).toBe("Hi");
    expect(body(message).html()).toContain("<b>there</b>");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("renders nothing without a title or content", async () => {
    const message = await mountMessage({ style: "is-info" });
    expect(message.find(".message").exists()).toBe(false);
  });

  it("replaces the configured values with the remote ones", async () => {
    serve({ title: "Remote", content: "news" });
    const message = await mountMessage({
      url: ENDPOINT,
      title: "Local",
      content: "local",
    });

    expect(fetch).toHaveBeenCalledWith(ENDPOINT, {
      headers: { accept: "application/json" },
    });
    expect(title(message)).toBe("Remote");
    expect(body(message).text()).toBe("news");
  });

  it("keeps a configured value the endpoint leaves out", async () => {
    serve({ content: "news", title: null });
    const message = await mountMessage({ url: ENDPOINT, title: "Local" });

    expect(title(message)).toBe("Local");
    expect(body(message).text()).toBe("news");
  });

  it("maps the remote fields", async () => {
    serve({ headline: "Mapped", text: "body", extra: "ignored" });
    const message = await mountMessage({
      url: ENDPOINT,
      mapping: { title: "headline", content: "text" },
    });

    expect(title(message)).toBe("Mapped");
    expect(body(message).text()).toBe("body");
  });

  it.each([
    [
      "a nested field",
      { data: { headline: "Nested" } },
      "data.headline",
      "Nested",
    ],
    ["a list item", [{ q: "quote", a: "Author" }], "0.a", "Author"],
    [
      "an exact key containing a dot",
      { "data.headline": "Exact", data: { headline: "Nested" } },
      "data.headline",
      "Exact",
    ],
  ])("maps %s", async (_, response, field, expected) => {
    serve(response);
    const message = await mountMessage({
      url: ENDPOINT,
      mapping: { title: field },
    });

    expect(title(message)).toBe(expected);
  });

  it("fills placeholders, and reads a value with where and format", async () => {
    serve({
      source: "Status",
      headline: "All good",
      level: "warning",
      items: [{ unread: true }, { unread: false }, { unread: true }],
    });
    const message = await mountMessage({
      url: ENDPOINT,
      mapping: {
        title: "{source}: {headline}",
        style: "is-{level}",
        content: {
          value: "items",
          where: { unread: true },
          format: ["displayCount", "unread item"],
        },
      },
    });

    expect(title(message)).toBe("Status: All good");
    expect(message.find(".message").classes()).toContain("is-warning");
    expect(body(message).text()).toBe("2 unread items");
  });

  it("reads a field named with braces as before, and keeps the configured value when placeholders are empty", async () => {
    serve({ "{odd}": "Exact", text: "body" });
    const message = await mountMessage({
      url: ENDPOINT,
      title: "Local",
      content: "local",
      mapping: { title: "{odd}", content: "{missing}" },
    });

    expect(title(message)).toBe("Exact");
    expect(body(message).text()).toBe("local");
  });

  it("keeps the configured value when the mapping names an inherited property", async () => {
    serve({ text: "body" });
    const message = await mountMessage({
      url: ENDPOINT,
      title: "Local",
      mapping: { title: "constructor", content: "text" },
    });

    expect(title(message)).toBe("Local");
    expect(body(message).text()).toBe("body");
  });

  it("sanitizes HTML picked out of a nested field", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    serve({ data: { html: "<p>ok</p><form><button>go</button></form>" } });
    const message = await mountMessage({
      url: ENDPOINT,
      mapping: { content: "data.html" },
    });

    expect(body(message).find("p").text()).toBe("ok");
    expect(body(message).find("form").exists()).toBe(false);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining(`XSS protection removed potentially unsafe HTML`),
      "form",
    );
  });

  it("sanitizes remote HTML and says what it removed", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    serve({ content: "<p>ok</p><form><button>go</button></form>" });
    const message = await mountMessage({ url: ENDPOINT });

    expect(body(message).find("p").text()).toBe("ok");
    expect(body(message).find("form").exists()).toBe(false);
    expect(message.find(".is-contained").exists()).toBe(true);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining(`XSS protection removed potentially unsafe HTML`),
      "form",
    );
  });

  it("keeps the configured content when nothing survives sanitizing", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    serve({ content: "<script>void 0</script>" });
    const message = await mountMessage({ url: ENDPOINT, content: "local" });

    expect(body(message).text()).toBe("local");
  });

  it("trusts remote HTML with sanitize: false", async () => {
    serve({ content: "<form><button>go</button></form>" });
    const message = await mountMessage({ url: ENDPOINT, sanitize: false });

    expect(body(message).find("form").exists()).toBe(true);
    expect(message.find(".is-contained").exists()).toBe(false);
  });

  it.each([
    ["the request fails", () => Promise.reject(new TypeError("offline"))],
    [
      "the endpoint errors",
      async () => respond({}, { ok: false, status: 500 }),
    ],
    ["the body is not an object", async () => respond("text")],
    ["the body is null", async () => respond(null)],
  ])("keeps the configured message when %s", async (_, response) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.stubGlobal("fetch", vi.fn(response));
    const message = await mountMessage({
      url: ENDPOINT,
      title: "Local",
      content: "local",
    });

    expect(title(message)).toBe("Local");
    expect(body(message).text()).toBe("local");
  });

  it.each([
    ["updateIntervalMs", false],
    ["refreshInterval", true],
  ])("refreshes on %s until unmounted", async (key, legacy) => {
    useSchedulerClock();
    serve({ title: "Remote" });
    const message = await mountMessage({ url: ENDPOINT, [key]: 1000 });
    expect(fetch).toHaveBeenCalledTimes(1);

    vi.advanceTimersByTime(1000);
    expect(fetch).toHaveBeenCalledTimes(2);

    message.unmount();
    vi.advanceTimersByTime(5000);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(console.info).toHaveBeenCalledTimes(legacy ? 1 : 0);
  });

  it("prefers updateIntervalMs over refreshInterval, and stops at 0", async () => {
    useSchedulerClock();
    serve({ title: "Remote" });
    await mountMessage({
      url: ENDPOINT,
      updateIntervalMs: 0,
      refreshInterval: 1000,
    });

    vi.advanceTimersByTime(5000);
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(console.info).not.toHaveBeenCalled();
  });

  it.each([0, false, -1, true, "soon"])(
    "does not refresh with updateIntervalMs: %s",
    async (interval) => {
      useSchedulerClock();
      serve({ title: "Remote" });
      await mountMessage({ url: ENDPOINT, updateIntervalMs: interval });

      vi.advanceTimersByTime(5000);
      expect(fetch).toHaveBeenCalledTimes(1);
    },
  );

  it("ignores the global updateIntervalMs", async () => {
    useSchedulerClock();
    serve({ title: "Remote" });
    mount(Message, {
      props: { item: { url: ENDPOINT } },
      global: { provide: { config: () => ({ updateIntervalMs: 1000 }) } },
    });
    await flushPromises();

    vi.advanceTimersByTime(5000);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("pauses while the tab is hidden, and catches up on return", async () => {
    useSchedulerClock();
    onTestFinished(() => delete document.hidden);
    const setHidden = (hidden) => {
      Object.defineProperty(document, "hidden", {
        configurable: true,
        get: () => hidden,
      });
      document.dispatchEvent(new Event("visibilitychange"));
    };
    serve({ title: "Remote" });
    await mountMessage({ url: ENDPOINT, updateIntervalMs: 1000 });

    setHidden(true);
    vi.advanceTimersByTime(5000);
    expect(fetch).toHaveBeenCalledTimes(1);

    setHidden(false);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("drops a response that arrives after the item changed", async () => {
    let release;
    const slow = new Promise((resolve) => (release = resolve));
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockImplementationOnce(() =>
          slow.then(() => respond({ title: "Old page" })),
        )
        .mockImplementation(async () => respond({ title: "New page" })),
    );

    const message = mount(Message, { props: { item: { url: ENDPOINT } } });
    await message.setProps({ item: { url: `${ENDPOINT}/next` } });
    await flushPromises();
    expect(title(message)).toBe("New page");

    release();
    await flushPromises();
    expect(title(message)).toBe("New page");
  });
});
