// views/impostazioni.js - Backend config, lab name/logo, producers, positions, label prefs, CSV export.
import {
  getConfig, saveConfig, getData, loadDemoData, upsertProduttoreInCache, upsertPosizioneInCache
} from '../store.js';
import { callApi } from '../api.js';
import { esc, toast, showModal, closeModal } from '../ui.js';

export function renderImpostazioni(root, ctx) {
  const cfg = getConfig();
  const data = getData();

  root.innerHTML = `
    <header class="topbar">
      <button class="back-btn" onclick="location.hash='#/'">‹</button>
      <h1>Impostazioni</h1>
    </header>
    <div class="content">
      <div class="card">
        <div class="sect" style="margin-bottom:8px">Connessione Backend (Apps Script)</div>
        <div class="field"><label>URL Web App (/exec)</label><input id="cfg-url" type="url" value="${esc(cfg.backendUrl)}" placeholder="https://script.google.com/macros/s/.../exec"></div>
        <div class="field"><label>Token API</label><input id="cfg-tok" type="password" value="${esc(cfg.apiToken)}" placeholder="Incolla il token dai log di setup()"></div>
        <div class="btn-row">
          <button id="btn-save-conn" class="btn pri">Salva</button>
          <button id="btn-test-conn" class="btn ghost">Prova connessione</button>
        </div>
        <div style="margin-top:10px;border-top:1px solid var(--line);padding-top:10px">
          <button id="btn-load-demo" class="btn ghost sm" style="width:100%">Carica dati demo locali (anteprima senza backend)</button>
        </div>
      </div>

      <div class="card">
        <div class="sect" style="margin-bottom:8px">Laboratorio ed Etichette</div>
        <div class="field"><label>Nome del laboratorio (stampato sulle etichette)</label><input id="cfg-labname" value="${esc(cfg.labName)}"></div>
        <div class="field"><label>URL pubblico app per i Data Matrix (opzionale, default: URL corrente)</label><input id="cfg-appurl" type="url" value="${esc(cfg.appBaseUrl || '')}" placeholder="https://tuo-utente.github.io/inventario-lab/"></div>
        <div class="field">
          <label>Logo del laboratorio (PNG/JPG/SVG)</label>
          <div style="display:flex;align-items:center;gap:10px">
            <img id="logo-preview" src="${esc(cfg.labLogo || 'icons/icon.svg')}" alt="Logo" style="width:48px;height:48px;object-fit:contain;border:1px solid var(--line);border-radius:8px;background:#fff">
            <input id="cfg-logo" type="file" accept="image/*" style="flex:1">
            <button id="btn-reset-logo" class="btn ghost sm">Reset</button>
          </div>
        </div>
        <div class="btn-row">
          <div class="field"><label>Avviso SDS (anni)</label><input id="cfg-sds-anni" type="number" min="1" value="${esc(cfg.sdsAnniAvviso)}"></div>
          <div class="field"><label>Avviso scadenza (giorni)</label><input id="cfg-scad-gg" type="number" min="1" value="${esc(cfg.giorniAvvisoScadenza)}"></div>
        </div>
        <button id="btn-save-lab" class="btn pri" style="width:100%">Salva impostazioni laboratorio</button>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <span class="sect">Produttori (${(data.produttori || []).length})</span>
          <button id="btn-add-prod" class="btn ghost sm">+ Aggiungi</button>
        </div>
        <div id="prod-list">
          ${(data.produttori || []).map((p) => `
            <div class="item-row">
              <div class="item-main">
                <div class="item-name">${esc(p.Nome)} ${p.Verificato ? '<span class="pill ok">Verificato</span>' : ''}</div>
                <div class="item-sub">${esc(p.Template_SDS || p.Template_prodotto || 'Ripiego ricerca Google')}</div>
              </div>
              <button class="btn ghost sm btn-edit-prod" data-name="${esc(p.Nome)}">✎</button>
            </div>
          `).join('')}
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <span class="sect">Posizioni (${(data.posizioni || []).length})</span>
          <button id="btn-add-pos" class="btn ghost sm">+ Aggiungi</button>
        </div>
        ${(data.posizioni || []).map((p) => `
          <div class="item-row">
            <div class="item-main">
              <div class="item-name">${esc(p.Nome)}</div>
              <div class="item-sub">${esc(p.Descrizione || '')}</div>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="card">
        <div class="sect" style="margin-bottom:8px">Dati ed Esportazione</div>
        <div class="btn-row">
          <button id="btn-exp-sost" class="btn ghost">Esporta CSV Sostanze</button>
          <button id="btn-exp-conf" class="btn ghost">Esporta CSV Confezioni</button>
        </div>
        <div class="hint" style="margin-top:8px">
          App v1.0.0 · Schema v${esc(data.meta?.schema_version || '1')}
          ${data.syncedAt ? `· Ultima sincronizzazione: ${new Date(data.syncedAt).toLocaleString('it-IT')}` : ''}
        </div>
      </div>
    </div>
  `;

  root.querySelector('#btn-save-conn').onclick = () => {
    saveConfig({
      backendUrl: root.querySelector('#cfg-url').value.trim(),
      apiToken: root.querySelector('#cfg-tok').value.trim(),
    });
    toast('Connessione salvata', 'ok');
  };

  root.querySelector('#btn-test-conn').onclick = async () => {
    saveConfig({
      backendUrl: root.querySelector('#cfg-url').value.trim(),
      apiToken: root.querySelector('#cfg-tok').value.trim(),
    });
    try {
      const res = await callApi('ping');
      toast(`Connesso! Backend v${res.version} (schema ${res.schemaVersion})`, 'ok');
      await ctx.syncData(false);
    } catch (e) {
      toast(e.message, 'bad');
    }
  };

  root.querySelector('#btn-load-demo').onclick = () => {
    loadDemoData();
    toast('Dati demo caricati! Torna alla Home per esplorarli.', 'ok');
    renderImpostazioni(root, ctx);
  };

  root.querySelector('#cfg-logo').onchange = (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      saveConfig({ labLogo: dataUrl });
      root.querySelector('#logo-preview').src = dataUrl;
      toast('Logo salvato', 'ok');
    };
    reader.readAsDataURL(file);
  };

  root.querySelector('#btn-reset-logo').onclick = () => {
    saveConfig({ labLogo: '' });
    root.querySelector('#logo-preview').src = 'icons/icon.svg';
    toast('Logo ripristinato', 'ok');
  };

  root.querySelector('#btn-save-lab').onclick = () => {
    saveConfig({
      labName: root.querySelector('#cfg-labname').value.trim() || 'Laboratorio Chimico',
      appBaseUrl: root.querySelector('#cfg-appurl').value.trim(),
      sdsAnniAvviso: Number(root.querySelector('#cfg-sds-anni').value) || 3,
      giorniAvvisoScadenza: Number(root.querySelector('#cfg-scad-gg').value) || 60,
    });
    toast('Impostazioni laboratorio salvate', 'ok');
  };

  function openProdModal(existing) {
    const p = existing || { Nome: '', Alias: '', Template_SDS: '', Template_prodotto: '', Verificato: false };
    const box = showModal(`
      <h3 style="margin-top:0">${existing ? 'Modifica produttore' : 'Nuovo produttore'}</h3>
      <div class="field"><label>Nome *</label><input id="p-nome" value="${esc(p.Nome)}" ${existing ? 'readonly' : ''}></div>
      <div class="field"><label>Alias (separati da ;)</label><input id="p-alias" value="${esc(p.Alias || '')}"></div>
      <div class="field"><label>Template SDS ({codice}, {cas}, {lotto})</label><input id="p-sds" value="${esc(p.Template_SDS || '')}"></div>
      <div class="field"><label>Template pagina prodotto</label><input id="p-prod" value="${esc(p.Template_prodotto || '')}"></div>
      <label style="display:flex;gap:8px;align-items:center;margin-bottom:12px">
        <input id="p-ver" type="checkbox" ${p.Verificato ? 'checked' : ''}> Template verificato su prodotto reale
      </label>
      <div class="btn-row">
        <button id="p-cancel" class="btn ghost">Annulla</button>
        <button id="p-save" class="btn pri">Salva</button>
      </div>
    `);
    box.querySelector('#p-cancel').onclick = closeModal;
    box.querySelector('#p-save').onclick = async () => {
      const nome = box.querySelector('#p-nome').value.trim();
      if (!nome) return toast('Nome obbligatorio', 'bad');
      try {
        const saved = await callApi('upsertProduttore', {
          Nome: nome,
          Alias: box.querySelector('#p-alias').value.trim(),
          Template_SDS: box.querySelector('#p-sds').value.trim(),
          Template_prodotto: box.querySelector('#p-prod').value.trim(),
          Verificato: box.querySelector('#p-ver').checked,
        });
        upsertProduttoreInCache(saved);
        closeModal();
        toast('Produttore salvato', 'ok');
        renderImpostazioni(root, ctx);
      } catch (e) {
        toast(e.message, 'bad');
      }
    };
  }

  root.querySelector('#btn-add-prod').onclick = () => openProdModal(null);
  root.querySelectorAll('.btn-edit-prod').forEach((b) => {
    b.onclick = () => {
      const p = (data.produttori || []).find((x) => x.Nome === b.dataset.name);
      if (p) openProdModal(p);
    };
  });

  root.querySelector('#btn-add-pos').onclick = () => {
    const box = showModal(`
      <h3 style="margin-top:0">Nuova posizione</h3>
      <div class="field"><label>Nome *</label><input id="pos-nome"></div>
      <div class="field"><label>Descrizione</label><input id="pos-desc"></div>
      <div class="btn-row">
        <button id="pos-cancel" class="btn ghost">Annulla</button>
        <button id="pos-save" class="btn pri">Salva</button>
      </div>
    `);
    box.querySelector('#pos-cancel').onclick = closeModal;
    box.querySelector('#pos-save').onclick = async () => {
      const nome = box.querySelector('#pos-nome').value.trim();
      if (!nome) return toast('Nome obbligatorio', 'bad');
      try {
        const saved = await callApi('upsertPosizione', {
          Nome: nome,
          Descrizione: box.querySelector('#pos-desc').value.trim(),
        });
        upsertPosizioneInCache(saved);
        closeModal();
        toast('Posizione salvata', 'ok');
        renderImpostazioni(root, ctx);
      } catch (e) {
        toast(e.message, 'bad');
      }
    };
  };

  function downloadCsv(rows, filename) {
    if (!rows.length) return toast('Nessun dato da esportare', 'bad');
    const headers = Object.keys(rows[0]);
    const escCsv = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lines = [headers.join(';'), ...rows.map((r) => headers.map((h) => escCsv(r[h])).join(';'))];
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
  }

  root.querySelector('#btn-exp-sost').onclick = () => downloadCsv(data.sostanze || [], 'sostanze.csv');
  root.querySelector('#btn-exp-conf').onclick = () => downloadCsv(data.confezioni || [], 'confezioni.csv');
}
