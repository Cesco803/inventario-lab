// views/etichette.js - Data Matrix label queue, customization, real-scale preview & print.
import { getData, getConfig, saveConfig, getLabelQueue, setLabelQueue } from '../store.js';
import { ensureBwip, LABEL_PRESETS, renderSingleLabelHtml, renderTestSheetHtml } from '../labels.js';
import { esc, toast } from '../ui.js';

export async function renderEtichette(root, ctx, queryParams) {
  const data = getData();
  const config = getConfig();
  const prefs = config.labelPrefs;
  const focusId = queryParams?.get('focus');
  let queue = getLabelQueue();
  if (focusId && !queue.includes(focusId)) {
    queue.push(focusId);
    setLabelQueue(queue);
  }

  const confMap = new Map((data.confezioni || []).map((c) => [c.ID_Confezione, c]));
  const substMap = new Map((data.sostanze || []).map((s) => [s.ID_Sostanza, s]));
  let showTestSheet = false;

  root.innerHTML = `
    <header class="topbar">
      <button class="back-btn" onclick="location.hash='#/'">‹</button>
      <h1>Etichette (${queue.length})</h1>
    </header>
    <div class="content">
      <div class="card no-print">
        <div class="sect" style="margin-bottom:8px">Formato e opzioni etichetta</div>
        <div class="btn-row">
          <div class="field">
            <label>Preset dimensione</label>
            <select id="lbl-preset">
              ${Object.entries(LABEL_PRESETS).map(([k, v]) => `<option value="${k}" ${prefs.preset === k ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Modulo Data Matrix (mm)</label>
            <input id="lbl-mod" type="number" step="0.05" min="0.25" max="1" value="${esc(prefs.moduleMm)}">
          </div>
        </div>
        <div class="btn-row">
          <div class="field">
            <label>Contenuto codice</label>
            <select id="lbl-payload">
              <option value="url" ${prefs.payload !== 'id' ? 'selected' : ''}>Link alla scheda reagente (consigliato)</option>
              <option value="id" ${prefs.payload === 'id' ? 'selected' : ''}>Solo ID (compatto)</option>
            </select>
          </div>
          <div class="field">
            <label>A4: inizia da posizione N</label>
            <input id="lbl-start" type="number" min="1" max="40" value="${esc(prefs.a4StartPos || 1)}">
          </div>
        </div>
        <div class="chips" style="margin-bottom:10px">
          <label class="chip"><input type="checkbox" id="opt-logo" ${prefs.showLogo ? 'checked' : ''}> Logo</label>
          <label class="chip"><input type="checkbox" id="opt-lab" ${prefs.showLabName ? 'checked' : ''}> Nome lab</label>
          <label class="chip"><input type="checkbox" id="opt-sup" ${prefs.showSupplier ? 'checked' : ''}> Fornitore</label>
          <label class="chip"><input type="checkbox" id="opt-mass" ${prefs.showMass ? 'checked' : ''}> Massa/Q.tà</label>
          <label class="chip"><input type="checkbox" id="opt-lot" ${prefs.showLot ? 'checked' : ''}> Lotto/Scad</label>
          <label class="chip"><input type="checkbox" id="opt-form" ${prefs.showFormula ? 'checked' : ''}> Formula</label>
          <label class="chip"><input type="checkbox" id="opt-ghs" ${prefs.showGhs ? 'checked' : ''}> GHS</label>
        </div>
        <div class="btn-row">
          <button id="btn-print" class="btn pri">🖨 Stampa</button>
          <button id="btn-clear" class="btn ghost">Svuota coda</button>
        </div>
        <button id="btn-test-sheet" class="btn ghost sm" style="width:100%;margin-top:8px">Stampa foglio di prova (0,30–0,50 mm)</button>
      </div>

      <div id="lbl-preview-wrap">
        <div class="card hint no-print">Caricamento generatore Data Matrix…</div>
      </div>
    </div>
  `;

  const previewWrap = root.querySelector('#lbl-preview-wrap');
  let bwipjs;
  try {
    bwipjs = await ensureBwip();
  } catch (e) {
    previewWrap.innerHTML = `<div class="card bad">${esc(e.message)}</div>`;
    return;
  }

  function readAndSavePrefs() {
    const next = {
      preset: root.querySelector('#lbl-preset').value,
      moduleMm: Number(root.querySelector('#lbl-mod').value) || 0.4,
      payload: root.querySelector('#lbl-payload').value,
      a4StartPos: Math.max(1, Number(root.querySelector('#lbl-start').value) || 1),
      showLogo: root.querySelector('#opt-logo').checked,
      showLabName: root.querySelector('#opt-lab').checked,
      showSupplier: root.querySelector('#opt-sup').checked,
      showMass: root.querySelector('#opt-mass').checked,
      showLot: root.querySelector('#opt-lot').checked,
      showFormula: root.querySelector('#opt-form').checked,
      showGhs: root.querySelector('#opt-ghs').checked,
    };
    saveConfig({ labelPrefs: next });
    return next;
  }

  function renderPreview() {
    const curCfg = getConfig();
    const curPrefs = curCfg.labelPrefs;
    if (showTestSheet) {
      previewWrap.innerHTML = renderTestSheetHtml(bwipjs);
      return;
    }

    const items = queue.map((id) => confMap.get(id)).filter(Boolean);
    if (!items.length) {
      previewWrap.innerHTML = `<div class="card hint no-print">La coda etichette è vuota. Premi 🏷 accanto a qualsiasi confezione in Home per aggiungerla.</div>`;
      return;
    }

    const preset = LABEL_PRESETS[curPrefs.preset] || LABEL_PRESETS.completa;
    const blanks = Array(Math.max(0, (curPrefs.a4StartPos || 1) - 1))
      .fill(`<div style="width:${preset.w}mm;height:${preset.h}mm"></div>`)
      .join('');

    const labelsHtml = items
      .map((c) => renderSingleLabelHtml(bwipjs, c, substMap.get(c.ID_Sostanza), curCfg, curPrefs))
      .join('');

    previewWrap.innerHTML = `
      <div class="sect no-print" style="margin-bottom:6px">Anteprima in scala reale</div>
      <div style="display:flex;flex-wrap:wrap;gap:3mm;background:#fff;padding:4mm;border-radius:10px;border:1px solid var(--line)">
        ${blanks}${labelsHtml}
      </div>
    `;
  }

  ['#lbl-preset', '#lbl-mod', '#lbl-payload', '#lbl-start', '#opt-logo', '#opt-lab', '#opt-sup', '#opt-mass', '#opt-lot', '#opt-form', '#opt-ghs']
    .forEach((sel) => {
      root.querySelector(sel).addEventListener('change', () => {
        showTestSheet = false;
        readAndSavePrefs();
        renderPreview();
      });
    });

  root.querySelector('#btn-print').onclick = () => window.print();
  root.querySelector('#btn-clear').onclick = () => {
    setLabelQueue([]);
    queue = [];
    showTestSheet = false;
    toast('Coda svuotata', 'ok');
    renderPreview();
  };
  root.querySelector('#btn-test-sheet').onclick = () => {
    showTestSheet = !showTestSheet;
    renderPreview();
    if (showTestSheet) setTimeout(() => window.print(), 100);
  };

  renderPreview();
}
