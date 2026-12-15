const CACHE_PREFIX = 'cw_cache:';
const USER_CACHE_KEY = 'cw_user';
const inflightGets = new Map();

export function readCachedUserEntry() {
  try {
    const raw = sessionStorage.getItem(USER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.expiresAt > Date.now() && parsed.user) return parsed;
    sessionStorage.removeItem(USER_CACHE_KEY);
  } catch {}
  return null;
}

export function readCachedUser() {
  return readCachedUserEntry()?.user ?? null;
}

export function writeCachedUser(user) {
  if (!user) return;
  try {
    const now = Date.now();
    sessionStorage.setItem(USER_CACHE_KEY, JSON.stringify({ user, verifiedAt: now, expiresAt: now + 60_000 }));
  } catch {}
}

export function readCacheEntry(key) {
  try {
    const raw = sessionStorage.getItem(CACHE_PREFIX + key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && parsed.expiresAt > Date.now()) return parsed;
    sessionStorage.removeItem(CACHE_PREFIX + key);
  } catch {}
  return null;
}

export function readCache(key) {
  return readCacheEntry(key)?.data ?? null;
}

export function writeCache(key, data, ttlMs = 45_000) {
  try {
    const now = Date.now();
    sessionStorage.setItem(CACHE_PREFIX + key, JSON.stringify({ data, cachedAt: now, expiresAt: now + ttlMs }));
  } catch {}
}

export function invalidateCache(prefix = '') {
  try {
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith(CACHE_PREFIX + prefix)) sessionStorage.removeItem(k);
    }
  } catch {}
}

export function clearAllCache() {
  inflightGets.clear();
  try {
    sessionStorage.removeItem(USER_CACHE_KEY);
    invalidateCache('');
  } catch {}
}

function patchFavoriteCaches(listingId, isFavorite) {
  if (!listingId) return;
  try {
    for (let i = 0; i < sessionStorage.length; i++) {
      const k = sessionStorage.key(i);
      if (!k) continue;
      if (k.startsWith(CACHE_PREFIX + '/api/listings/home')) {
        const entry = JSON.parse(sessionStorage.getItem(k) || 'null');
        if (entry?.data && Array.isArray(entry.data.favoriteIds)) {
          const ids = new Set(entry.data.favoriteIds);
          if (isFavorite) ids.add(listingId);
          else ids.delete(listingId);
          entry.data.favoriteIds = [...ids];
          sessionStorage.setItem(k, JSON.stringify(entry));
        }
      } else if (k === CACHE_PREFIX + `/api/listings/${listingId}?withMeta=1`) {
        const entry = JSON.parse(sessionStorage.getItem(k) || 'null');
        if (entry?.data) {
          entry.data.isFavorite = isFavorite;
          sessionStorage.setItem(k, JSON.stringify(entry));
        }
      }
    }
  } catch {}
}

function invalidateForMutation(path, method) {
  if (path.startsWith('/api/auth/')) {
    clearAllCache();
  } else if (path.startsWith('/api/favorites')) {
    invalidateCache('/api/favorites');
    const listingId = path.slice('/api/favorites/'.length).split('?')[0];
    if (listingId && (method === 'PUT' || method === 'DELETE')) {
      patchFavoriteCaches(listingId, method === 'PUT');
    } else {
      invalidateCache('/api/listings/home');
    }
  } else if (path.startsWith('/api/listings')) {
    invalidateCache('/api/listings');
    invalidateCache('/api/favorites');
  } else if (path.startsWith('/api/users/me')) {
    try { sessionStorage.removeItem(USER_CACHE_KEY); } catch {}
    invalidateCache('/api/users/me');
    invalidateCache('/api/listings/home');
  }
}

export async function fetchAPI(path, options = {}, redirect = true) {
  const method = (options.method || 'GET').toUpperCase();
  const response = await fetch(path, { credentials: 'same-origin', cache: 'no-store', ...options });
  if (method !== 'GET' && response.ok) {
    invalidateForMutation(path, method);
  }
  if (redirect && [401, 403].includes(response.status)) {
    const data = await response.clone().json().catch(() => ({}));
    if (response.status === 401 || data.code === 'EMAIL_VERIFICATION_REQUIRED') {
      clearAllCache();
      location.replace('/auth.html?next=' + encodeURIComponent(location.pathname + location.search));
    }
  }
  return response;
}

export async function api(path, options = {}, redirect = true) {
  const method = (options.method || 'GET').toUpperCase();
  if (method === 'GET' && !options.body && inflightGets.has(path)) {
    return inflightGets.get(path);
  }
  if (options.body && !(options.body instanceof FormData)) {
    options = { ...options, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options.body) };
  }
  const run = (async () => {
    const response = await fetchAPI(path, options, redirect);
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || 'Request failed. Please try again.');
    return data;
  })();

  if (method === 'GET' && !options.body) {
    inflightGets.set(path, run);
    run.finally(() => inflightGets.delete(path)).catch(() => {});
  }
  return run;
}

export async function cachedApi(path, { ttlMs = 45_000, freshMs = 20_000, revalidate = true, onUpdate } = {}) {
  const entry = readCacheEntry(path);
  if (entry) {
    const age = Date.now() - (entry.cachedAt || 0);
    if (revalidate && age >= freshMs) {
      api(path).then((fresh) => {
        writeCache(path, fresh, ttlMs);
        if (onUpdate && JSON.stringify(fresh) !== JSON.stringify(entry.data)) {
          onUpdate(fresh);
        }
      }).catch(() => {});
    }
    return entry.data;
  }
  const fresh = await api(path);
  writeCache(path, fresh, ttlMs);
  return fresh;
}

export const pageData = (key, event) => window[key] ? Promise.resolve(window[key]) : new Promise(resolve => document.addEventListener(event, e => resolve(e.detail), { once: true }));
