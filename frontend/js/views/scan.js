// views/scan.js - Scanner view (completed in Fase 5).
export function renderScan(root) {
  root.innerHTML = `
    <header class="topbar">
      <button class="back-btn" onclick="location.hash='#/'">‹</button>
      <h1>Scansiona</h1>
    </header>
    <div class="content">
      <div class="card">
        <div class="field">
          <label>Digita ID confezione (es. C00001)</label>
          <div style="display:flex;gap:8px">
            <input id="manual-id" placeholder="C00001" style="flex:1">
            <button id="go-id" class="btn pri">Apri</button>
          </div>
        </div>
      </div>
    </div>
  `;
  root.querySelector('#go-id').onclick = () => {
    const m = root.querySelector('#manual-id').value.trim().match(/C\d{5}/i);
    if (m) location.hash = `#/c/${m[0].toUpperCase()}`;
  };
}
