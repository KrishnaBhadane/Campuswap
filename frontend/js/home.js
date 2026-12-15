import { hydrateUser, showAuthError } from './auth.js';
import { cachedApi, readCache, readCachedUser } from './api.js';
import { element, listingCard } from './cards.js';
import { createGooeyLoader, markPageReady } from './loader.js';

const track = document.querySelector('.cards-track');
const params = new URLSearchParams(location.search);
let page = 1, hasMore = false, saved = new Set(), loadGeneration = 0;
const category = document.getElementById('category-filter');
if ([...category.options].some(option => option.value === params.get('category'))) category.value = params.get('category');

function renderCards(container, listings, emptyText) {
  const fragment = document.createDocumentFragment();
  listings.forEach(item => fragment.append(listingCard(item, saved.has(item._id))));
  if (!listings.length) fragment.append(element('p', emptyText));
  container.replaceChildren(fragment);
}

function applyBootstrap(bootstrap) {
  const user = (!window.__currentUser || JSON.stringify(window.__currentUser) !== JSON.stringify(bootstrap.user))
    ? hydrateUser(bootstrap.user, { ready: false })
    : window.__currentUser;
  window.__homepageContent = bootstrap.content || [];
  document.dispatchEvent(new CustomEvent('campuswap:homepage-content', { detail: window.__homepageContent }));

  document.querySelector('.recent-subtitle').textContent = user.college ? 'Listings inside ' + user.college : 'Your campus listings';
  saved = new Set(bootstrap.favoriteIds || []);

  if (page === 1) {
    renderCards(track, bootstrap.listings || [], 'No listings match your campus and filters.');
    hasMore = Boolean(bootstrap.pagination?.hasMore ?? (page < (bootstrap.pagination?.pages || 0)));
    document.getElementById('listing-page').textContent = 'Page ' + page;
    document.getElementById('previous-listings').disabled = page === 1;
    document.getElementById('next-listings').disabled = !hasMore;
  }

  renderCards(document.querySelector('.material-track'), bootstrap.studyMaterial || [], 'No books listed in your campus yet.');
  requestAnimationFrame(() => markPageReady());
}

const cachedUser = readCachedUser();
if (cachedUser) hydrateUser(cachedUser, { ready: false });

const initialQuery = new URLSearchParams({ page });
if (category.value) initialQuery.set('category', category.value);
if (params.get('q')) initialQuery.set('q', params.get('q'));

let bootstrap;
try {
  bootstrap = await cachedApi('/api/listings/home?' + initialQuery, {
    ttlMs: 45_000,
    revalidate: true,
    onUpdate: applyBootstrap
  });
} catch (error) {
  showAuthError(error);
  throw error;
}

applyBootstrap(bootstrap);

async function load() {
  const currentGen = ++loadGeneration;
  category.disabled = true;
  const query = new URLSearchParams({ page });
  if (category.value) query.set('category', category.value);
  if (params.get('q')) query.set('q', params.get('q'));
  const path = '/api/listings?' + query;
  if (!readCache(path)) track.replaceChildren(createGooeyLoader('Loading listings'));
  document.getElementById('previous-listings').disabled = document.getElementById('next-listings').disabled = true;
  try {
    const data = await cachedApi(path, { ttlMs: 30_000, revalidate: false });
    if (currentGen !== loadGeneration) return;
    renderCards(track, data.listings, 'No listings match your campus and filters.');
    hasMore = Boolean(data.pagination?.hasMore ?? (page < (data.pagination?.pages || 0)));
  } catch (error) {
    if (currentGen !== loadGeneration) return;
    track.replaceChildren(element('p', error.message));
    hasMore = false;
  }
  category.disabled = false;
  document.getElementById('listing-page').textContent = 'Page ' + page;
  document.getElementById('previous-listings').disabled = page === 1;
  document.getElementById('next-listings').disabled = !hasMore;
}

category.onchange = () => { page = 1; load(); };
document.getElementById('previous-listings').onclick = () => { page--; load(); };
document.getElementById('next-listings').onclick = () => { page++; load(); };
