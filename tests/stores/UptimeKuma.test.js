import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cache,
  cacheKey,
  deleteCacheEntry,
  deleteExpiredCacheEntries,
  fetchCacheEntry,
  getCacheEntry,
  setCacheEntry,
} from "@/stores/UptimeKuma.js";

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(1000);
  cache.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("UptimeKuma cache", () => {
  it("keys entries by endpoint and monitor id", () => {
    const first = setCacheEntry("/status", 1, { status: 1 }, 1000);
    const second = setCacheEntry("/status", 2, { status: 0 }, 1000);

    expect(cacheKey("/status", 1)).not.toBe(cacheKey("/status", 2));
    expect(getCacheEntry("/status", 1, 1000)).toBe(first);
    expect(getCacheEntry("/status", 2, 1000)).toBe(second);
  });

  it("retains API data and cache metadata", () => {
    const entry = setCacheEntry(
      "/status",
      3,
      { status: 1, ping: 12, important: true },
      4000,
    );

    expect(entry).toEqual({
      status: 1,
      ping: 12,
      important: true,
      expiresAt: 5000,
      endpoint: "/status",
      monitorId: 3,
    });
  });

  it("removes expired entries when they are read", () => {
    setCacheEntry("/status", 4, { status: 1 }, 4000);

    expect(getCacheEntry("/status", 4, 5000)).toBeNull();
    expect(cache.size).toBe(0);
  });

  it("deletes an entry by endpoint and monitor id", () => {
    setCacheEntry("/status", 5, { status: 1 }, 5000);

    expect(deleteCacheEntry("/status", 5)).toBe(true);
    expect(getCacheEntry("/status", 5, 1000)).toBeNull();
  });

  it("removes all expired entries in one pass", () => {
    setCacheEntry("/status", 1, { status: 1 }, 1000);
    setCacheEntry("/status", 2, { status: 1 }, 2000);

    deleteExpiredCacheEntries(2000);

    expect(cache.size).toBe(1);
    expect(getCacheEntry("/status", 2, 2000)).not.toBeNull();
  });

  it("shares an in-flight request while caching monitor-specific entries", async () => {
    let resolveRequest;
    const request = vi.fn(
      () =>
        new Promise((resolve) => {
          resolveRequest = resolve;
        }),
    );
    const first = fetchCacheEntry("/heartbeat/default", 1, request, (data) => ({
      ...data,
      status: data.heartbeats[1],
    }));
    const second = fetchCacheEntry(
      "/heartbeat/default",
      2,
      request,
      (data) => ({ ...data, status: data.heartbeats[2] }),
    );

    await Promise.resolve();
    resolveRequest({ heartbeats: { 1: "online", 2: "offline" } });
    await expect(first).resolves.toMatchObject({ status: "online" });
    await expect(second).resolves.toMatchObject({ status: "offline" });
    expect(request).toHaveBeenCalledTimes(1);
    expect(cache.size).toBe(2);
  });

  it("does not cache a failed request", async () => {
    const request = vi
      .fn()
      .mockRejectedValueOnce(new Error("unavailable"))
      .mockResolvedValueOnce({ status: 1 });

    await expect(fetchCacheEntry("/status", 1, request)).rejects.toThrow(
      "unavailable",
    );
    await expect(fetchCacheEntry("/status", 1, request)).resolves.toMatchObject(
      {
        status: 1,
      },
    );
    expect(request).toHaveBeenCalledTimes(2);
  });
});
