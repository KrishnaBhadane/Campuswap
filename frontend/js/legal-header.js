import { getUser } from './auth.js';
import { renderHeader } from './header.js';
import { markPageReady } from './loader.js';
renderHeader(await getUser(false).catch(() => ({ name: 'Guest', role: 'guest' })));
markPageReady();
