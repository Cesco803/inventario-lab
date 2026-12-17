// views/scan.js - Camera Data Matrix scanner with manual ID fallback.
import { startScanner } from '../scanner.js';
import { toast } from '../ui.js';

export function renderScan(root) {
  root.innerHTML = `
    <header class="topbar">
      <button class="back-btn" onclick="location.hash='#/'">‹</button>
      <h1>Scansiona etichetta</h1>
      <button id="btn-torch" class="icon-btn hidden" title="Torcia">🔦</button>
    </header>
    <div class="content">
      <div class="card" style="padding:0;overflow:hidden;position:relative;background:#000;min-height:300px;display:grid;place-items:center">
        <video id="scan-video" playsinline muted style="width:100%;max-height:58dvh;object-fit:cover"></video>
        <div style="position:absolute;width:180px;height:180px;border:3px solid #5ee0a0;border-radius:16px;pointer-events:none;box-shadow:0 0 0 9999px rgba(0,0,0,.35)"></div>
        <div style="position:absolute;bottom:12px;left:0;right:0;text-align:center;color:#fff;font-size:13px;text-shadow:0 1px 4px #000">
          Avvicina il telefono a 8–12 cm
        </div>
      </div>

      <div id="scan-err" class="hint"></div>

      <div class="card">
        <div class="field" style="margin-bottom:0">
          <label>Oppure digita l'ID confezione</label>
          <div style="display:flex;gap:8px">
            <input id="manual-id" placeholder="es. C00001" style="flex:1">
            <button id="go-id" class="btn pri">Apri</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const videoEl = root.querySelector('#scan-video');
  const errEl = root.querySelector('#scan-err');
  const torchBtn = root.querySelector('#btn-torch');
  let torchOn = false;
  let scannerCtrl = null;

  function cleanup() {
    if (scannerCtrl) {
      scannerCtrl.stop();
      scannerCtrl = null;
    }
    window.removeEventListener('hashchange', cleanup);
  }
  window.addEventListener('hashchange', cleanup);

  startScanner(
    videoEl,
    (id) => {
      cleanup();
      toast(`Trovato ${id}`, 'ok');
      location.hash = `#/c/${id}`;
    },
    (err) => {
      errEl.textContent = 'Fotocamera non disponibile o permesso negato (' + (err?.message || 'errore') + '). Usa il campo manuale qui sotto.';
    }
  ).then((ctrl) => {
    scannerCtrl = ctrl;
    if (ctrl.hasTorch) {
      torchBtn.classList.remove('hidden');
      torchBtn.onclick = async () => {
        torchOn = !torchOn;
        await ctrl.setTorch(torchOn);
        torchBtn.style.background = torchOn ? 'var(--pri-soft)' : '';
      };
    }
  });

  root.querySelector('#go-id').onclick = () => {
    const m = root.querySelector('#manual-id').value.trim().match(/C\d{5}/i);
    if (!m) return toast('Inserisci un ID valido (es. C00001)', 'bad');
    cleanup();
    location.hash = `#/c/${m[0].toUpperCase()}`;
  };
}
