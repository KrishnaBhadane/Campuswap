import { api, pageData } from './api.js';
import { optimizeImg, cloudinarySrcset } from './cards.js';

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text) element.textContent = text;
  return element;
}

try {
  const content = document.querySelector('.cards-track')
    ? await pageData('__homepageContent', 'campuswap:homepage-content')
    : (await api('/api/homepage')).content;
  const banners = (content || []).filter(item => item.slot && item.slot.startsWith('banner-'));
  const track = document.getElementById('homepage-banners');
  const heroSection = document.getElementById('homepage-hero');

  if (banners.length && track) {
    const fragment = document.createDocumentFragment();
    banners.forEach((item, index) => {
      const slide = node(item.link ? 'a' : 'div', 'slide');
      if (item.link) slide.href = item.link;
      const image = node('img');
      const rawUrl = item.image.url;
      image.src = optimizeImg(rawUrl, 768);
      const srcset = cloudinarySrcset(rawUrl, [480, 768, 1050]);
      if (srcset) {
        image.srcset = srcset;
        image.sizes = banners.length === 1 ? '(max-width: 1140px) 92vw, 1050px' : '(max-width: 899px) 92vw, 520px';
      }
      image.width = 1050;
      image.height = 300;
      image.alt = item.title || 'Campus announcement';
      image.decoding = 'async';
      if (index === 0) image.fetchPriority = 'high';
      else image.loading = 'lazy';
      slide.append(image);
      if (item.title) {
        const caption = node('div', 'slide-content');
        caption.append(node('h2', '', item.title));
        slide.append(caption);
      }
      fragment.append(slide);
    });
    track.replaceChildren(fragment);
    if (heroSection) heroSection.hidden = false;

    // Clean out any controls container if it exists
    const controls = document.getElementById('homepage-controls');
    if (controls) controls.replaceChildren();

    // Behavior depends on active hero banner count:
    // 1 banner: show it, NO auto movement, NO arrows, NO Prev/Next
    // 2 banners: NO auto cycling, NO arrows, NO Prev/Next, clean static display
    // Exactly 3 banners: auto-advance every 5 seconds, loop 1 -> 2 -> 3 -> 1, NO Prev/Next
    if (banners.length === 3) {
      let activeIndex = 0;
      const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (!prefersReduced) {
        setInterval(() => {
          activeIndex = (activeIndex + 1) % 3;
          requestAnimationFrame(() => {
            const slide = track.children[activeIndex];
            if (!slide) return;
            const left = slide.offsetLeft;
            track.scrollTo({
              left,
              behavior: 'smooth'
            });
          });
        }, 5000);
      }
    }
  } else if (heroSection) {
    heroSection.hidden = true;
  }

  const highlight = (content || []).find(item => item.slot === 'highlight');
  if (highlight && highlight.image?.url) {
    const image = node('img', 'highlight-img');
    image.src = optimizeImg(highlight.image.url, 768);
    const srcset = cloudinarySrcset(highlight.image.url, [480, 768, 1050]);
    if (srcset) {
      image.srcset = srcset;
      image.sizes = '(max-width: 1140px) 92vw, 1050px';
    }
    image.width = 1050;
    image.height = 300;
    image.alt = highlight.title || 'Featured on CampusSwap';
    image.loading = 'lazy';
    image.decoding = 'async';
    const card = document.getElementById('homepage-highlight-card');
    if (card) {
      card.replaceChildren();
      if (highlight.link && !highlight.title && !highlight.subtitle) {
        const link = node('a', 'highlight-link');
        link.href = highlight.link;
        link.append(image);
        card.append(link);
      } else {
        card.append(image);
      }
      if (highlight.title || highlight.subtitle) {
        const copy = node('div', 'highlight-content');
        if (highlight.title) copy.append(node('h2', 'highlight-title', highlight.title));
        if (highlight.subtitle) copy.append(node('p', 'highlight-subtitle', highlight.subtitle));
        if (highlight.link) {
          const link = node('a', 'btn-explore', 'Explore');
          link.href = highlight.link;
          copy.append(link);
        }
        card.append(copy);
      }
      document.getElementById('homepage-highlight').hidden = false;
    }
  }
} catch {
  // Optional promotional content must not prevent the marketplace from loading.
}
