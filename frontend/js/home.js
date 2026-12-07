import { hydrateUser, showAuthError } from './auth.js';
import { api } from './api.js';
import { element, listingCard } from './cards.js';

const track = document.querySelector('.cards-track');
const params = new URLSearchParams(location.search);
let page = 1, hasMore = false, saved = new Set();
const category = document.getElementById('category-filter');
if ([...category.options].some(option => option.value === params.get('category'))) category.value = params.get('category');

function renderCards(container, listings, emptyText) {
  const fragment = document.createDocumentFragment();
  listings.forEach(item => fragment.append(listingCard(item, saved.has(item._id))));
  if (!listings.length) fragment.append(element('p', emptyText));
  container.replaceChildren(fragment);
}

function renderSkeletons(container, count = 5) {
  const fragment = document.createDocumentFragment();
  for (let i = 0; i < count; i++) {
    const card = element('article', '', 'product-card skeleton-card');
    card.setAttribute('aria-hidden', 'true');
    card.innerHTML = '<div class="skeleton skeleton-img"></div><div class="skeleton skeleton-line"></div><div class="skeleton skeleton-line short"></div><div class="skeleton skeleton-btn"></div>';
    fragment.append(card);
  }
  container.replaceChildren(fragment);
}

const initialQuery = new URLSearchParams({ page });
if (category.value) initialQuery.set('category', category.value);
if (params.get('q')) initialQuery.set('q', params.get('q'));

let bootstrap;
try {
  bootstrap = await api('/api/listings/home?' + initialQuery);
} catch (error) {
  showAuthError(error);
  throw error;
}

const user = hydrateUser(bootstrap.user);
window.__homepageContent = bootstrap.content || [];
document.dispatchEvent(new CustomEvent('campuswap:homepage-content', { detail: window.__homepageContent }));

document.querySelector('.recent-subtitle').textContent = user.college ? 'Listings inside ' + user.college : 'Your campus listings';
saved = new Set(bootstrap.favoriteIds || []);

renderCards(track, bootstrap.listings || [], 'No listings match your campus and filters.');
hasMore = page < (bootstrap.pagination?.pages || 0);
document.getElementById('listing-page').textContent = 'Page ' + page;
document.getElementById('previous-listings').disabled = page === 1;
document.getElementById('next-listings').disabled = !hasMore;

renderCards(document.querySelector('.material-track'), bootstrap.studyMaterial || [], 'No books listed in your campus yet.');

async function load() {
  category.disabled = true;
  const query = new URLSearchParams({ page });
  if (category.value) query.set('category', category.value);
  if (params.get('q')) query.set('q', params.get('q'));
  renderSkeletons(track, 5);
  document.getElementById('previous-listings').disabled = document.getElementById('next-listings').disabled = true;
  try {
    const data = await api('/api/listings?' + query);
    renderCards(track, data.listings, 'No listings match your campus and filters.');
    hasMore = page < data.pagination.pages;
  } catch (error) { track.replaceChildren(element('p', error.message)); hasMore = false; }
  category.disabled = false;
  document.getElementById('listing-page').textContent = 'Page ' + page;
  document.getElementById('previous-listings').disabled = page === 1; document.getElementById('next-listings').disabled = !hasMore;
}

category.onchange = () => { page = 1; load(); };
document.getElementById('previous-listings').onclick = () => { page--; load(); };
document.getElementById('next-listings').onclick = () => { page++; load(); };
