const CACHE_OPTIONS = new Set([
  "method",
  "headers",
  "credentials",
  "cache",
  "mode",
  "redirect",
  "referrer",
  "referrerPolicy",
  "integrity",
  "keepalive",
  "priority",
]);

export function createFetchCache({ maxEntries = 100 } = {}) {
  const entries = new Map();

  const cachedFetch = async (url, options = {}, ttlMs = 0) => {
    const method = (options.method ?? "GET").toUpperCase();
    if (
      method !== "GET" ||
      !(ttlMs > 0) ||
      !Number.isFinite(ttlMs) ||
      options.cache === "no-store" ||
      options.cache === "reload" ||
      Object.keys(options).some((name) => !CACHE_OPTIONS.has(name))
    ) {
      return fetch(url, options);
    }

    const headers = [...new Headers(options.headers).entries()].sort(
      ([first], [second]) => first.localeCompare(second),
    );
    const key = JSON.stringify([
      url,
      Object.entries({ ...options, method, headers }).sort(
        ([first], [second]) => first.localeCompare(second),
      ),
    ]);
    const now = Date.now();
    for (const [entryKey, entry] of entries) {
      if (!entry.pending && now >= entry.expiresAt) {
        entries.delete(entryKey);
      }
    }
    let entry = entries.get(key);
    if (!entry || (!entry.pending && now >= entry.startedAt + ttlMs)) {
      entry = { pending: true, startedAt: now, expiresAt: now + ttlMs };
      entry.response = Promise.resolve()
        .then(() => fetch(url, options))
        .then(
          (response) => {
            entry.pending = false;
            if (!response.ok && entries.get(key) === entry) {
              entries.delete(key);
            }
            return response;
          },
          (error) => {
            if (entries.get(key) === entry) {
              entries.delete(key);
            }
            throw error;
          },
        );
      if (entries.size >= maxEntries) {
        entries.delete(entries.keys().next().value);
      }
      entries.set(key, entry);
    }
    return (await entry.response).clone();
  };

  cachedFetch.clear = () => entries.clear();
  return cachedFetch;
}

export default createFetchCache();