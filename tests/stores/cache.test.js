import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createCache } from "@/stores/cache.js";

describe("cache store", () => {
  let store;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(1000);
    store = createCache();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keys entries from arbitrary parts and retains cached data", async () => {
    const request = vi.fn().mockResolvedValue({ payload: true });
    const data = await store.fetch(["service", 1], request, {
      ttlMs: 1000,
      transform: (response) => ({ ...response, status: "online" }),
    });
    const other = await store.fetch(["service", 2], request);

    expect(data).toMatchObject({
      status: "online",
      payload: true,
      expiresAt: 2000,
    });
    expect(other).toMatchObject({ payload: true });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it("refreshes expired entries", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce({ status: "online" })
      .mockResolvedValueOnce({ status: "offline" });

    await store.fetch(["service"], request);
    vi.setSystemTime(2000);
    await expect(store.fetch(["service"], request)).resolves.toMatchObject({
      status: "offline",
    });
    expect(request).toHaveBeenCalledTimes(2);
    expect(store.entries.size).toBe(1);
  });

  it("cleans up expired entries in one pass", async () => {
    await store.fetch(["first"], async () => ({ value: 1 }), { ttlMs: 1000 });
    await store.fetch(["second"], async () => ({ value: 2 }), { ttlMs: 2000 });

    store.deleteExpired(2000);

    expect(store.entries.size).toBe(1);
  });

  it("shares a request while caching transformed entries separately", async () => {
    let resolveRequest;
    const request = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );
    const first = store.fetch(["heartbeat", 1], request, {
      requestParts: ["heartbeat"],
      transform: (data) => ({ status: data.monitors[1] }),
    });
    const second = store.fetch(["heartbeat", 2], request, {
      requestParts: ["heartbeat"],
      transform: (data) => ({ status: data.monitors[2] }),
    });

    await Promise.resolve();
    resolveRequest({ monitors: { 1: "online", 2: "offline" } });

    await expect(first).resolves.toMatchObject({ status: "online" });
    await expect(second).resolves.toMatchObject({ status: "offline" });
    expect(request).toHaveBeenCalledTimes(1);
    expect(store.entries.size).toBe(2);
  });

  it("does not cache failed requests or transforms", async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValueOnce({ status: "online" });

    await expect(store.fetch(["service"], request)).rejects.toThrow(
      "unavailable",
    );
    await expect(store.fetch(["service"], request)).resolves.toMatchObject({
      status: "online",
    });
    expect(request).toHaveBeenCalledTimes(2);
  });
});
