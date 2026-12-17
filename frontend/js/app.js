// app.js - Bootstrap, hash router, offline banner, and auto-sync.
import { getConfig, getData, saveData } from './store.js';
import { callApi } from './api.js';
import { toast } from './ui.js';
import { renderHome } from './views/home.js';
import { renderConfezione } from './views/confezione.js';
import { renderSostanza } from './views/sostanza.js';
import { renderNuovo } from './views/nuovo.js';
import { renderImpostazioni } from './views/impostazioni.js';
import { renderDaSistemare } from './views/daSistemare.js';
import { renderScan } from './views/scan.js';
import { renderEtichette } from './views/etichette.js';

const ctx = {
  state: {},
  async syncData(showFeedback = false) {
    const cfg = getConfig();
    if (!cfg.backendUrl || !cfg.apiToken) {
      if (showFeedback) toast('Configura URL e token in Impostazioni', 'bad');
      return;
    }
    if (!navigator.onLine) {
      if (showFeedback) toast('Sei offline', 'bad');
      return;
    }
    try {
      const data = await callApi('getAll');
      saveData(data);
      if (showFeedback) toast('Sincronizzazione completata', 'ok');
      route();
    } catch (e) {
      if (showFeedback) toast(e.message, 'bad');
    }
  },
};

function updateOfflineBanner() {
  const banner = document.getElementById('offline-banner');
  if (!navigator.onLine) {
    const data = getData();
    const dt = data.syncedAt ? new Date(data.syncedAt).toLocaleString('it-IT') : 'nessuna sincronizzazione';
    banner.textContent = `Offline: dati del ${dt} (sola lettura)`;
    banner.classList.remove('hidden');
  } else {
    banner.classList.add('hidden');
  }
}

function updateTabbar(path) {
  document.querySelectorAll('.tabbar .tab-item').forEach((el) => {
    const r = el.dataset.route;
    const active = r === '/' ? (path === '/' || path === '') : path.startsWith(r);
    el.classList.toggle('active', active);
  });
}

function route() {
  const rawHash = location.hash || '#/';
  const [hashPath, queryStr] = rawHash.slice(1).split('?');
  const path = hashPath || '/';
  const queryParams = new URLSearchParams(queryStr || '');
  const root = document.getElementById('view-root');

  updateTabbar(path);

  if (path === '/' || path === '') {
    renderHome(root, ctx);
  } else if (path === '/scan') {
    renderScan(root, ctx);
  } else if (path === '/nuovo') {
    renderNuovo(root, ctx, queryParams);
  } else if (path === '/etichette') {
    renderEtichette(root, ctx, queryParams);
  } else if (path === '/da-sistemare') {
    renderDaSistemare(root, ctx);
  } else if (path === '/impostazioni') {
    renderImpostazioni(root, ctx);
  } else if (path.startsWith('/c/')) {
    renderConfezione(root, ctx, decodeURIComponent(path.slice(3)));
  } else if (path.startsWith('/s/')) {
    renderSostanza(root, ctx, decodeURIComponent(path.slice(3)));
  } else {
    renderHome(root, ctx);
  }
}

window.addEventListener('hashchange', route);
window.addEventListener('online', updateOfflineBanner);
window.addEventListener('offline', updateOfflineBanner);

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

updateOfflineBanner();
route();
ctx.syncData(false);
