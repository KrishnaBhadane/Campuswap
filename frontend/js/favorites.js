import { requireUser } from './auth.js';
import { cachedApi } from './api.js';
import { element, listingCard } from './cards.js';
import { markPageReady } from './loader.js';
const user = await requireUser(false), grid = document.getElementById('favorites-grid');
document.getElementById('campus-subtitle').textContent = 'Items you saved inside ' + user.college;
function renderFavorites({ favorites }) {
  const empty = () => { if (!grid.children.length) grid.append(element('p', 'No saved items yet.')); };
  const fragment = document.createDocumentFragment();
  favorites.forEach(({ listing }) => fragment.append(listingCard(listing, true, card => { card.remove(); empty(); })));
  grid.replaceChildren(fragment);
  empty();
}
try {
  renderFavorites(await cachedApi('/api/favorites', { ttlMs: 45_000, revalidate: true, onUpdate: renderFavorites }));
} catch (error) { grid.textContent = error.message; }
finally { markPageReady(); }
