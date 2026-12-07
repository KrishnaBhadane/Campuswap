import { requireUser } from './auth.js';
import { api } from './api.js';
import { element, listingCard } from './cards.js';
const user = await requireUser(), grid = document.getElementById('favorites-grid');
document.getElementById('campus-subtitle').textContent = 'Items you saved inside ' + user.college;
try {
  const { favorites } = await api('/api/favorites');
  const empty = () => { if (!grid.children.length) grid.append(element('p', 'No saved items yet.')); };
  const fragment = document.createDocumentFragment();
  favorites.forEach(({ listing }) => fragment.append(listingCard(listing, true, card => { card.remove(); empty(); })));
  grid.replaceChildren(fragment);
  empty();
} catch (error) { grid.textContent = error.message; }
