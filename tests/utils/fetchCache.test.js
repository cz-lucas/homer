import { describe, expect, it, vi } from "vitest";
import { createFetchCache } from "@/utils/fetchCache.js";

const stubFetch = () =>
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response('{"ok":1}')),
  );

describe("fetchCache", () => {
  it("shares concurrent and recent GETs with independent response bodies", async () => {
    stubFetch();
    const cache = createFetchCache();
    const cachedFetch = (url, options) => cache(url, options, 1000);
    const responses = await Promise.all([
      cachedFetch("http://svc/api?cachebust=1"),
      cachedFetch("http://svc/api?cachebust=1"),
    ]);
    responses.push(await cachedFetch("http://svc/api?cachebust=1"));
    expect(fetch).toHaveBeenCalledTimes(1);
    for (const response of responses) {
      expect(await response.json()).toEqual({ ok: 1 });
    }
    await cachedFetch("http://svc/api?cachebust=2");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("refreshes expired entries", async () => {
    stubFetch();
    const clock = vi.spyOn(Date, "now").mockReturnValue(1000);
    const cachedFetch = createFetchCache();
    await cachedFetch("http://svc/api", {}, 1000);
    clock.mockReturnValue(2000);
    await cachedFetch("http://svc/api", {}, 1000);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("shares pending requests beyond their TTL but refreshes once settled", async () => {
    let resolveResponse;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise((resolve) => (resolveResponse = resolve))),
    );
    const clock = vi.spyOn(Date, "now").mockReturnValue(1000);
    const cachedFetch = createFetchCache();
    const first = cachedFetch("http://svc/api", {}, 1000);
    await Promise.resolve();
    clock.mockReturnValue(3000);
    const second = cachedFetch("http://svc/api", {}, 1000);
    resolveResponse(new Response("ok"));
    await Promise.all([first, second]);
    expect(fetch).toHaveBeenCalledTimes(1);
    const fresh = cachedFetch("http://svc/api", {}, 1000);
    await Promise.resolve();
    resolveResponse(new Response("fresh"));
    await fresh;
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("normalizes headers but isolates credentials and header values", async () => {
    stubFetch();
    const cache = createFetchCache();
    const cachedFetch = (url, options) => cache(url, options, 1000);
    await cachedFetch("http://svc/api", {
      headers: { Authorization: "one", "X-Key": "key" },
    });
    await cachedFetch("http://svc/api", {
      headers: { "x-key": "key", authorization: "one" },
    });
    await cachedFetch("http://svc/api", { headers: { Authorization: "two" } });
    await cachedFetch("http://svc/api", { credentials: "include" });
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it.each([
    [{ method: "POST", body: "payload" }, 1000],
    [{ signal: new AbortController().signal }, 1000],
    [{ cache: "no-store" }, 1000],
    [{ cache: "reload" }, 1000],
    [{}, 0],
    [{}, false],
  ])("bypasses caching with %o and TTL %s", async (options, ttlMs) => {
    stubFetch();
    const cachedFetch = createFetchCache();
    await cachedFetch("http://svc/api", options, ttlMs);
    await cachedFetch("http://svc/api", options, ttlMs);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("does not retain HTTP or network failures", async () => {
    stubFetch();
    fetch.mockResolvedValueOnce(new Response("down", { status: 503 }));
    const cache = createFetchCache();
    const cachedFetch = (url, options) => cache(url, options, 1000);
    expect((await cachedFetch("http://svc/api")).status).toBe(503);
    fetch.mockRejectedValueOnce(new Error("offline"));
    await expect(cachedFetch("http://svc/api")).rejects.toThrow("offline");
    expect((await cachedFetch("http://svc/api")).ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it("bounds the cache and supports clearing it", async () => {
    stubFetch();
    const cachedFetch = createFetchCache({ maxEntries: 1 });
    await cachedFetch("http://svc/one", {}, 1000);
    await cachedFetch("http://svc/two", {}, 1000);
    await cachedFetch("http://svc/one", {}, 1000);
    cachedFetch.clear();
    await cachedFetch("http://svc/one", {}, 1000);
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it("does not cache unless a span is supplied", async () => {
    stubFetch();
    const cachedFetch = createFetchCache();
    await cachedFetch("http://svc/api");
    await cachedFetch("http://svc/api");
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});