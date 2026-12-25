import { reactive } from "vue";

export const DEFAULT_CACHE_TTL_MS = 1000;

export const cache = reactive(new Map());
const pendingRequests = new Map();

export function cacheKey(endpoint, monitorId = null) {
  return JSON.stringify([endpoint, monitorId]);
}

export function getCacheEntry(endpoint, monitorId = null, now = Date.now()) {
  const key = cacheKey(endpoint, monitorId);
  const entry = cache.get(key);

  if (!entry) {
    return null;
  }

  if (entry.expiresAt <= now) {
    cache.delete(key);
    return null;
  }

  return entry;
}

export function deleteExpiredCacheEntries(now = Date.now()) {
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= now) {
      cache.delete(key);
    }
  }
}

export function setCacheEntry(
  endpoint,
  monitorId,
  data,
  timeToLive = DEFAULT_CACHE_TTL_MS,
) {
  const entry = {
    ...data,
    status: data?.status ?? null,
    expiresAt: Date.now() + timeToLive,
    endpoint,
    monitorId,
  };
  const key = cacheKey(endpoint, monitorId);

  cache.set(key, entry);
  return cache.get(key);
}

export async function fetchCacheEntry(
  endpoint,
  monitorId,
  request,
  transform = (data) => data,
  ttlMs = DEFAULT_CACHE_TTL_MS,
) {
  const cached = getCacheEntry(endpoint, monitorId);
  if (cached) {
    return cached;
  }

  let pending = pendingRequests.get(endpoint);
  if (!pending) {
    pending = Promise.resolve().then(request);
    pendingRequests.set(endpoint, pending);
  }

  try {
    const data = await pending;
    return setCacheEntry(endpoint, monitorId, transform(data), ttlMs);
  } finally {
    if (pendingRequests.get(endpoint) === pending) {
      pendingRequests.delete(endpoint);
    }
  }
}

export function deleteCacheEntry(endpoint, monitorId = null) {
  return cache.delete(cacheKey(endpoint, monitorId));
}
