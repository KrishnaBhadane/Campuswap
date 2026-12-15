import { getUser } from './auth.js';
import { readCachedUser } from './api.js';
import { renderHeader } from './header.js';
import { markPageReady } from './loader.js';

renderHeader(readCachedUser() || { name: 'Guest', role: 'guest' });
markPageReady();
getUser(false).then(user => { if (user) renderHeader(user); }).catch(() => {});
