// Activate non-critical stylesheets deferred via media="print" without inline handlers (CSP-safe).
for (const link of document.querySelectorAll('link[data-defer-style]')) {
  const activate = () => {
    link.media = link.dataset.media || 'all';
  };
  if (link.sheet) {
    activate();
  } else {
    link.addEventListener('load', activate, { once: true });
    link.addEventListener('error', activate, { once: true });
  }
}
