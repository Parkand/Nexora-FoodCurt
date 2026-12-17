(() => {
  let panel;
  try {
    panel = window.parent !== window ? window.parent.document.documentElement : null;
  } catch {
    // The standalone designer does not require access to a parent document.
  }
  if (!panel) return;
  const syncTheme = () => {
    document.documentElement.dataset.theme = panel.dataset.theme === 'dark' ? 'dark' : 'light';
  };
  syncTheme();
  new MutationObserver(syncTheme).observe(panel, { attributes: true, attributeFilter: ['data-theme'] });
})();
