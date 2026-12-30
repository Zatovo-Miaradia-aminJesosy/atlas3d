(() => {
  const $ = id => document.getElementById(id);
  const panel = $('panel'), btn = $('btnPanel'), install = $('btnInstall');
  const show = v => { panel.hidden = !v; btn.setAttribute('aria-expanded', v); };
  btn.addEventListener('click', () => show(panel.hidden));
  $('scene').addEventListener('pointerdown', () => show(false));
  window.addEventListener('keydown', e => { if (e.key === 'Escape') show(false); });
  $('btnFull').addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  });
  let prompt = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; install.hidden = false; });
  install.addEventListener('click', async () => {
    if (!prompt) return;
    prompt.prompt(); await prompt.userChoice; prompt = null; install.hidden = true;
  });
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
})();
