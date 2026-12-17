// views/etichette.js - Labels view (completed in Fase 5).
import { getLabelQueue } from '../store.js';
export function renderEtichette(root) {
  const q = getLabelQueue();
  root.innerHTML = `
    <header class="topbar">
      <button class="back-btn" onclick="location.hash='#/'">‹</button>
      <h1>Etichette (${q.length})</h1>
    </header>
    <div class="content">
      <div class="card hint">Generatore etichette Data Matrix in preparazione (Fase 5). In coda: ${q.join(', ') || 'nessuna'}.</div>
    </div>
  `;
}
