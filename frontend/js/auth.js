import { api, readCachedUserEntry, writeCachedUser, clearAllCache } from './api.js';
import { renderHeader } from './header.js';
import { markPageReady } from './loader.js';

let account;
let backgroundVerified = false;

export function getUser(redirect = true) {
  if (!account) {
    const entry = readCachedUserEntry();
    if (entry) {
      account = Promise.resolve(entry.user);
      const age = Date.now() - (entry.verifiedAt || 0);
      if (!backgroundVerified && age >= 30_000) {
        backgroundVerified = true;
        api('/api/auth/me', {}, redirect)
          .then(data => hydrateUser(data.user, { ready: false }))
          .catch(() => {});
      }
    } else {
      account = api('/api/auth/me', {}, redirect).then(data => {
        writeCachedUser(data.user);
        return data.user;
      });
    }
  }
  return account;
}

export function hydrateUser(user, { ready = true } = {}) {
  writeCachedUser(user);
  account = Promise.resolve(user);
  window.__currentUser = user;
  renderHeader(user);
  const events = ready ? ['campuswap:ready', 'campuswap:user-ready'] : ['campuswap:user-ready'];
  for (const event of events) {
    document.dispatchEvent(new CustomEvent(event, { detail: user }));
  }
  return user;
}

export function showAuthError(error) {
  markPageReady();
  const message = document.createElement('p');
  message.textContent = error.message;
  message.setAttribute('role', 'alert');
  (document.querySelector('main') || document.body).prepend(message);
}

export async function requireUser(ready = true) {
  try {
    return hydrateUser(await getUser(), { ready });
  } catch (error) {
    showAuthError(error);
    throw error;
  }
}

export async function logout() {
  await api('/api/auth/logout', { method: 'POST' });
  account = undefined;
  clearAllCache();
  location.replace('/auth.html');
}
