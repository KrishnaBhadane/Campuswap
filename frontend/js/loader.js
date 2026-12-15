const FILTER_ID = 'gooey-loader-filter';
const SHELL_READY_KEY = 'cw_shell_ready';
let pageStartTime = typeof performance !== 'undefined' ? performance.now() : Date.now();
let pageReady = false;
let initialized = false;
let minLoaderMs = 0;
let hideTimer = null;
let maxTimer = null;

function isShellReady() {
  try {
    return sessionStorage.getItem(SHELL_READY_KEY) === '1';
  } catch {
    return false;
  }
}

function setShellReady() {
  try {
    sessionStorage.setItem(SHELL_READY_KEY, '1');
  } catch {}
}

function now() {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

export function ensureGooeyFilter() {
  if (document.getElementById(FILTER_ID)) return;
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('class', 'gooey-svg-defs');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = `<defs><filter id="${FILTER_ID}" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="5" result="blur"/><feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -7" result="goo"/><feComposite in="SourceGraphic" in2="goo" operator="atop"/></filter></defs>`;
  document.body.append(svg);
}

export function createGooeyLoader(label = 'Loading', options = {}) {
  ensureGooeyFilter();
  const wrap = document.createElement('div');
  wrap.className = 'gooey-loader-wrap' + (options.className ? ' ' + options.className : '');
  wrap.setAttribute('role', 'status');
  wrap.setAttribute('aria-label', label);
  if (options.primaryColor) wrap.style.setProperty('--gooey-primary-color', options.primaryColor);
  if (options.secondaryColor) wrap.style.setProperty('--gooey-secondary-color', options.secondaryColor);
  if (options.borderColor) wrap.style.setProperty('--gooey-border-color', options.borderColor);
  const loader = document.createElement('div');
  loader.className = 'gooey-loader';
  wrap.append(loader);
  return wrap;
}

function hidePageLoader() {
  clearTimeout(hideTimer);
  clearTimeout(maxTimer);
  setShellReady();
  const overlay = document.getElementById('page-loader');
  if (overlay) overlay.classList.add('is-hidden');
}

function tryHidePageLoader() {
  if (!pageReady) return;
  const elapsed = now() - pageStartTime;
  const remaining = Math.max(0, minLoaderMs - elapsed);
  clearTimeout(hideTimer);
  hideTimer = setTimeout(hidePageLoader, remaining);
}

export function markPageReady() {
  pageReady = true;
  tryHidePageLoader();
}

export function showPageLoader() {
  clearTimeout(hideTimer);
  clearTimeout(maxTimer);
  pageStartTime = now();
  pageReady = false;
  const overlay = document.getElementById('page-loader');
  if (overlay) overlay.classList.remove('is-hidden');
}

export function initPageLoader({ minMs = 0, maxMs = 2500 } = {}) {
  minLoaderMs = minMs;
  ensureGooeyFilter();
  const overlay = document.getElementById('page-loader');
  if (initialized) return;
  initialized = true;

  document.addEventListener('campuswap:ready', () => markPageReady());

  window.addEventListener('pageshow', (event) => {
    if (event.persisted) {
      pageReady = true;
      hidePageLoader();
    }
  });

  if (!overlay) {
    pageReady = true;
    return;
  }

  if (isShellReady() || window.__currentUser) {
    pageReady = true;
    overlay.classList.add('is-hidden');
    return;
  }

  maxTimer = setTimeout(() => {
    pageReady = true;
    hidePageLoader();
  }, maxMs);

  tryHidePageLoader();
}
