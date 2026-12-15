// Lightweight in-memory TTL cache shared across warm serverless invocations.
const store = (globalThis.__campuswapCache ??= new Map());

export function has(key) {
  const entry = store.get(key);
  if (entry && entry.expiresAt > Date.now()) return true;
  if (entry) store.delete(key);
  return false;
}

export async function getOrSet(key, ttlMs, loader, shouldCache = (value) => value !== undefined && value !== null) {
  const entry = store.get(key);
  if (entry && entry.expiresAt > Date.now()) {
    return entry.value;
  }
  const value = await loader();
  if (shouldCache(value)) {
    store.set(key, { value, expiresAt: Date.now() + ttlMs });
  } else {
    store.delete(key);
  }
  return value;
}

export function del(key) {
  store.delete(key);
}

export function delByPrefix(prefix) {
  for (const key of store.keys()) {
    if (key.startsWith(prefix)) store.delete(key);
  }
}
