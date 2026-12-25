import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cache,
  deleteExpiredCacheEntries,
  fetchCacheEntry,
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
  it("keys entries by endpoint and monitor id", async () => {
    const request = vi.fn().mockResolvedValue({
      heartbeats: { 1: "online", 2: "offline" },
    });
    const first = await fetchCacheEntry("/status", 1, request, (data) => ({
      status: data.heartbeats[1],
    }));
    const second = await fetchCacheEntry("/status", 2, request, (data) => ({
      status: data.heartbeats[2],
    }));

    expect(first.status).toBe("online");
    expect(second.status).toBe("offline");
    expect(cache.size).toBe(2);
  });

  it("retains API data and cache metadata", async () => {
    const entry = await fetchCacheEntry(
      "/status",
      3,
      async () => ({ status: 1, ping: 12, important: true }),
      undefined,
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

  it("refreshes expired entries when they are read", async () => {
    const request = vi
      .fn()
      .mockResolvedValueOnce({ status: 1 })
      .mockResolvedValueOnce({ status: 0 });

    await fetchCacheEntry("/status", 4, request);
    vi.setSystemTime(2000);
    await expect(fetchCacheEntry("/status", 4, request)).resolves.toMatchObject(
      { status: 0 },
    );

    expect(request).toHaveBeenCalledTimes(2);
    expect(cache.size).toBe(1);
  });

  it("removes all expired entries in one pass", async () => {
    await fetchCacheEntry("/status", 1, async () => ({ status: 1 }));
    await fetchCacheEntry(
      "/status",
      2,
      async () => ({ status: 1 }),
      undefined,
      2000,
    );

    deleteExpiredCacheEntries(2000);

    expect(cache.size).toBe(1);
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
