import { createCache } from "@/stores/cache.js";

const uptimeKumaCache = createCache();

export const cache = uptimeKumaCache.entries;

export function deleteExpiredCacheEntries(now = Date.now()) {
  uptimeKumaCache.deleteExpired(now);
}

export async function fetchCacheEntry(
  endpoint,
  monitorId,
  request,
  transform = (data) => data,
  ttlMs,
) {
  return uptimeKumaCache.fetch([endpoint, monitorId], request, {
    requestParts: [endpoint],
    transform: (data) => {
      const transformed = transform(data);
      return {
        ...transformed,
        status: transformed?.status ?? null,
        endpoint,
        monitorId,
      };
    },
    ttlMs,
  });
}
