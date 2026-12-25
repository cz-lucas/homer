import { reactive } from "vue";

const DEFAULT_CACHE_TTL_MS = 1000;

export function createCache({ defaultTtlMs = DEFAULT_CACHE_TTL_MS } = {}) {
  const entries = reactive(new Map());
  const pendingRequests = new Map();

  function key(parts) {
    return JSON.stringify(parts);
  }

  function get(parts, now = Date.now()) {
    const entryKey = key(parts);
    const entry = entries.get(entryKey);

    if (!entry) {
      return null;
    }

    if (entry.expiresAt <= now) {
      entries.delete(entryKey);
      return null;
    }

    return entry;
  }

  function set(parts, data, ttlMs = defaultTtlMs) {
    const entryKey = key(parts);

    entries.set(entryKey, {
      ...data,
      expiresAt: Date.now() + ttlMs,
    });

    return entries.get(entryKey);
  }

  function deleteExpired(now = Date.now()) {
    for (const [entryKey, entry] of entries) {
      if (entry.expiresAt <= now) {
        entries.delete(entryKey);
      }
    }
  }

  async function fetch(
    parts,
    request,
    {
      requestParts = parts,
      transform = (data) => data,
      ttlMs = defaultTtlMs,
    } = {},
  ) {
    const cached = get(parts);
    if (cached) {
      return cached;
    }

    const requestKey = key(requestParts);
    let pending = pendingRequests.get(requestKey);
    if (!pending) {
      pending = Promise.resolve().then(request);
      pendingRequests.set(requestKey, pending);
    }

    try {
      return set(parts, transform(await pending), ttlMs);
    } finally {
      if (pendingRequests.get(requestKey) === pending) {
        pendingRequests.delete(requestKey);
      }
    }
  }

  return {
    entries,
    deleteExpired,
    fetch,
  };
}
