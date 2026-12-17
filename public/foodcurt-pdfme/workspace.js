(() => {
  let panel;
  try {
    panel = window.parent !== window ? window.parent.document.documentElement : null;
  } catch {
    // The standalone designer does not require access to a parent document.
  }
  if (panel) {
    const syncTheme = () => {
      document.documentElement.dataset.theme = panel.dataset.theme === 'dark' ? 'dark' : 'light';
    };
    syncTheme();
    new MutationObserver(syncTheme).observe(panel, { attributes: true, attributeFilter: ['data-theme'] });
  }

  const dialog = document.getElementById('receipt-preview');
  const frame = document.getElementById('preview-frame');
  const status = document.getElementById('preview-status');
  const download = document.getElementById('preview-download');
  let request, url;
  function clear() {
    request?.abort();
    request = undefined;
    frame.hidden = download.hidden = true;
    frame.removeAttribute('src');
    download.removeAttribute('href');
    if (url) URL.revokeObjectURL(url);
    url = undefined;
  }
  dialog.addEventListener('close', () => { if (!dialog.open) clear(); });
  document.addEventListener('foodcurt:receipt-preview', async ({detail: template}) => {
    if (dialog.open) return;
    clear();
    const controller = request = new AbortController();
    status.textContent = 'در حال ساخت پیش‌نمایش…';
    dialog.showModal();
    try {
      const response = await fetch('/api/pdf-print', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: controller.signal,
        body: JSON.stringify({ action: 'preview', width: template.basePdf.width, template }),
      });
      if (!response.ok || !response.headers.get('content-type')?.startsWith('application/pdf')) {
        const error = await response.json().catch(() => null);
        throw new Error(error?.error || 'پیش‌نمایش PDF آماده نشد.');
      }
      const pdf = await response.blob();
      if (request !== controller || !dialog.open) return;
      url = URL.createObjectURL(pdf);
      download.href = url;
      download.hidden = false;
      if (navigator.pdfViewerEnabled) {
        frame.src = url;
        frame.hidden = false;
        status.textContent = '';
      } else {
        status.textContent = 'این مرورگر PDF را داخل صفحه نمایش نمی‌دهد؛ از «دانلود PDF» استفاده کنید.';
      }
    } catch (error) {
      if (request === controller && dialog.open) status.textContent = error.message;
    }
  });
})();
