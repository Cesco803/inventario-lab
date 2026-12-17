// views/confezione.js - Package detail view, quantity update, SDS, edit & delete.
import {
  getData, getConfig, upsertConfezioneInCache, removeConfezioneFromCache, addToLabelQueue
} from '../store.js';
import { callApi } from '../api.js';
import { esc, renderGhsIcons, statusPill, showModal, closeModal, toast } from '../ui.js';
import { fmtNum, parseDecimal, getEffectiveDensity, toGrams } from '../units.js';
import { buildSdsLinks } from '../sdsLinks.js';

export function renderConfezione(root, ctx, id) {
  const data = getData();
  const config = getConfig();
  const conf = (data.confezioni || []).find((c) => c.ID_Confezione === id);
  if (!conf) {
    root.innerHTML = `<header class="topbar"><button class="back-btn" onclick="history.back()">‹</button><h1>${esc(id)}</h1></header>
      <div class="content"><div class="card">Confezione non trovata.</div></div>`;
    return;
  }
  const subst = (data.sostanze || []).find((s) => s.ID_Sostanza === conf.ID_Sostanza) || {};
  const effDens = getEffectiveDensity(conf, subst);
  const pct = conf.Quantita_iniziale > 0
    ? Math.min(100, Math.max(0, (Number(conf.Quantita_residua) / Number(conf.Quantita_iniziale)) * 100))
    : 0;

  let equivText = '';
  if (effDens) {
    if (conf.Unita === 'mL' || conf.Unita === 'L') {
      const g = toGrams(conf.Quantita_residua, conf.Unita, effDens.value);
      if (g !== null) equivText = `≈ ${fmtNum(g, 1)} g (densità ${fmtNum(effDens.value, 3)} g/mL da ${effDens.source})`;
    } else if (['mg', 'g', 'kg'].includes(conf.Unita)) {
      const g = toGrams(conf.Quantita_residua, conf.Unita, effDens.value);
      if (g !== null) equivText = `≈ ${fmtNum(g / effDens.value, 1)} mL (densità ${fmtNum(effDens.value, 3)} g/mL)`;
    }
  }
  if (conf.Stato_fisico !== 'SOLUZIONE' && subst.Massa_molare_g_mol) {
    const g = toGrams(conf.Quantita_residua, conf.Unita, effDens?.value);
    if (g !== null) {
      const mol = g / Number(subst.Massa_molare_g_mol);
      equivText += (equivText ? ' · ' : '') + `${fmtNum(mol, 3)} mol`;
    }
  }

  const sdsLinks = buildSdsLinks(conf, subst, data.produttori);
  let sdsWarning = '';
  if (conf.SDS_revisione) {
    const cutoff = new Date();
    cutoff.setFullYear(cutoff.getFullYear() - Number(config.sdsAnniAvviso || 3));
    if (new Date(conf.SDS_revisione) < cutoff) {
      sdsWarning = `<div class="pill warn" style="margin-top:6px">SDS da ricontrollare (&gt; ${config.sdsAnniAvviso || 3} anni)</div>`;
    }
  }

  const hCodes = subst.Frasi_H ? subst.Frasi_H.split(',').filter(Boolean).join(' · ') : '';
  const pCodes = subst.Frasi_P ? subst.Frasi_P.split(',').filter(Boolean).join(' · ') : '';

  root.innerHTML = `
    <header class="topbar">
      <button class="back-btn" onclick="location.hash='#/'">‹</button>
      <h1><span class="mono">${esc(conf.ID_Confezione)}</span></h1>
      <button id="btn-edit-conf" class="icon-btn" title="Modifica">✎</button>
      <button id="btn-label-conf" class="icon-btn" title="Etichetta">🏷</button>
    </header>
    <div class="content">
      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
          <div>
            <div style="font-size:18px;font-weight:800">${esc(subst.Nome || conf.ID_Sostanza)}</div>
            <div class="hint">${esc(subst.CAS || 'Senza CAS')} ${subst.Formula ? '· ' + esc(subst.Formula) : ''} ${subst.Massa_molare_g_mol ? '· ' + fmtNum(subst.Massa_molare_g_mol) + ' g/mol' : ''}</div>
          </div>
          ${subst.GHS_avvertenza ? `<span class="pill ${subst.GHS_avvertenza === 'Pericolo' ? 'bad' : 'warn'}">${esc(subst.GHS_avvertenza)}</span>` : ''}
        </div>
        <div style="margin-top:8px">${renderGhsIcons(subst.GHS_pittogrammi, true)}</div>
        ${hCodes ? `<div class="hint mono" style="margin-top:6px;font-size:12px">H: ${esc(hCodes)}</div>` : ''}
        ${pCodes ? `<div class="hint mono" style="margin-top:2px;font-size:12px">P: ${esc(pCodes)}</div>` : ''}
        <div class="hint" style="margin-top:6px;font-size:11px">Classificazione indicativa da PubChem. Fa fede la SDS del fornitore.</div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="sect">Quantità residua</span>
          ${statusPill(conf)}
        </div>
        <div class="qty-big" style="margin-top:4px">
          <span class="val">${fmtNum(conf.Quantita_residua)}</span>
          <span class="unit">${esc(conf.Unita)}</span>
          <span class="hint" style="margin-left:auto">di ${fmtNum(conf.Quantita_iniziale)} ${esc(conf.Unita)}</span>
        </div>
        <div class="meter"><span style="width:${pct}%"></span></div>
        ${equivText ? `<div class="hint">${esc(equivText)}</div>` : ''}
        <div class="btn-row" style="margin-top:10px">
          <button id="btn-preleva" class="btn pri">− Preleva</button>
          <button id="btn-imposta" class="btn ghost">Imposta residuo</button>
        </div>
      </div>

      <div class="card">
        <div class="sect" style="margin-bottom:8px">Scheda di sicurezza (SDS)</div>
        ${conf.SDS_url ? `
          <a href="${esc(conf.SDS_url)}" target="_blank" rel="noopener" class="btn pri" style="width:100%;margin-bottom:8px">
            Apri SDS ${conf.SDS_revisione ? '(rev. ' + esc(conf.SDS_revisione) + ')' : ''}
          </a>
          ${sdsWarning}
        ` : `<div class="hint" style="margin-bottom:8px">Nessuna SDS caricata.</div>`}
        <div class="btn-row">
          <a href="${esc(sdsLinks.primaryUrl)}" target="_blank" rel="noopener" class="btn ghost sm">${esc(sdsLinks.primaryLabel)}</a>
          <button id="btn-upload-sds" class="btn ghost sm">Carica PDF</button>
        </div>
        ${sdsLinks.pubchemUrl ? `
          <div class="hint" style="margin-top:8px">
            <a href="${esc(sdsLinks.pubchemUrl)}" target="_blank" rel="noopener">Sicurezza su PubChem</a> (non sostituisce la SDS)
          </div>
        ` : ''}
      </div>

      <div class="card">
        <div class="sect" style="margin-bottom:8px">Dettagli confezione</div>
        <div class="kv">
          <span class="k">Produttore</span><span class="v">${esc(conf.Produttore || '—')}</span>
          <span class="k">Codice prodotto</span><span class="v mono">${esc(conf.Codice_prodotto || '—')}</span>
          <span class="k">Lotto</span><span class="v mono">${esc(conf.Lotto || '—')}</span>
          <span class="k">Grado / purezza</span><span class="v">${esc(conf.Grado_purezza || '—')}</span>
          ${conf.Concentrazione ? `<span class="k">Concentrazione</span><span class="v">${esc(conf.Concentrazione)}</span>` : ''}
          <span class="k">Stato fisico</span><span class="v">${esc(conf.Stato_fisico)}</span>
          ${conf.Densita_confezione_g_mL ? `<span class="k">Densità confezione</span><span class="v">${fmtNum(conf.Densita_confezione_g_mL, 4)} g/mL</span>` : ''}
          <span class="k">Posizione</span><span class="v">${esc(conf.Posizione || '—')}</span>
          <span class="k">Data arrivo</span><span class="v">${esc(conf.Data_arrivo || '—')}</span>
          <span class="k">Data apertura</span><span class="v">${esc(conf.Data_apertura || '—')}</span>
          <span class="k">Data scadenza</span><span class="v">${esc(conf.Data_scadenza || '—')}</span>
          <span class="k">Note</span><span class="v">${esc(conf.Note || '—')}</span>
        </div>
      </div>

      <div class="btn-row">
        <a href="#/s/${esc(conf.ID_Sostanza)}" class="btn ghost">Vai alla sostanza</a>
        <button id="btn-add-queue" class="btn ghost">Aggiungi a coda etichette</button>
      </div>
      <button id="btn-del-conf" class="btn bad" style="width:100%">Elimina confezione</button>
    </div>
  `;

  async function updateQty(mode) {
    const label = mode === 'delta' ? `Quantità prelevata (${conf.Unita})` : `Nuova quantità residua (${conf.Unita})`;
    const box = showModal(`
      <h3 style="margin-top:0">${mode === 'delta' ? 'Preleva reagente' : 'Imposta residuo'}</h3>
      <div class="field">
        <label>${esc(label)}</label>
        <input id="qty-input" type="text" inputmode="decimal" placeholder="es. 25,5" autofocus>
      </div>
      <div class="btn-row">
        <button id="qty-cancel" class="btn ghost">Annulla</button>
        <button id="qty-ok" class="btn pri">Salva</button>
      </div>
    `);
    box.querySelector('#qty-cancel').onclick = closeModal;
    box.querySelector('#qty-ok').onclick = async () => {
      const val = parseDecimal(box.querySelector('#qty-input').value);
      if (val === null || val < 0) {
        toast('Inserisci un numero valido ≥ 0', 'bad');
        return;
      }
      try {
        const updated = await callApi('setQuantita', {
          id: conf.ID_Confezione,
          mode,
          value: mode === 'delta' ? -val : val,
        });
        upsertConfezioneInCache(updated);
        closeModal();
        toast('Quantità aggiornata', 'ok');
        if (updated.suggestEsaurito && confirm('Quantità arrivata a 0. Segnare la confezione come ESAURITO?')) {
          const stUpd = await callApi('updateConfezione', { id: conf.ID_Confezione, patch: { Stato: 'ESAURITO' } });
          upsertConfezioneInCache(stUpd);
        }
        renderConfezione(root, ctx, id);
      } catch (e) {
        toast(e.message, 'bad');
      }
    };
  }

  root.querySelector('#btn-preleva').onclick = () => updateQty('delta');
  root.querySelector('#btn-imposta').onclick = () => updateQty('set');

  root.querySelector('#btn-label-conf').onclick = () => {
    addToLabelQueue(conf.ID_Confezione);
    location.hash = `#/etichette?focus=${encodeURIComponent(conf.ID_Confezione)}`;
  };
  root.querySelector('#btn-add-queue').onclick = () => {
    addToLabelQueue(conf.ID_Confezione);
    toast(`Aggiunta ${conf.ID_Confezione} alla coda etichette`, 'ok');
  };

  root.querySelector('#btn-edit-conf').onclick = () => {
    const box = showModal(`
      <h3 style="margin-top:0">Modifica ${esc(conf.ID_Confezione)}</h3>
      <div class="field"><label>Produttore</label><input id="e-prod" value="${esc(conf.Produttore || '')}"></div>
      <div class="field"><label>Codice prodotto</label><input id="e-cod" value="${esc(conf.Codice_prodotto || '')}"></div>
      <div class="field"><label>Lotto</label><input id="e-lotto" value="${esc(conf.Lotto || '')}"></div>
      <div class="field"><label>Posizione</label><input id="e-pos" value="${esc(conf.Posizione || '')}"></div>
      <div class="field"><label>Concentrazione</label><input id="e-conc" value="${esc(conf.Concentrazione || '')}"></div>
      <div class="field"><label>Densità confezione (g/mL)</label><input id="e-dens" inputmode="decimal" value="${esc(conf.Densita_confezione_g_mL || '')}"></div>
      <div class="field"><label>Data scadenza (YYYY-MM-DD)</label><input id="e-scad" type="date" value="${esc(conf.Data_scadenza || '')}"></div>
      <div class="field"><label>Stato</label>
        <select id="e-stato">
          ${['SIGILLATO', 'APERTO', 'ESAURITO', 'SMALTITO'].map((s) => `<option value="${s}" ${conf.Stato === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
      </div>
      <div class="field"><label>Note</label><textarea id="e-note">${esc(conf.Note || '')}</textarea></div>
      <div class="btn-row">
        <button id="e-cancel" class="btn ghost">Annulla</button>
        <button id="e-save" class="btn pri">Salva</button>
      </div>
    `);
    box.querySelector('#e-cancel').onclick = closeModal;
    box.querySelector('#e-save').onclick = async () => {
      try {
        const densVal = parseDecimal(box.querySelector('#e-dens').value);
        const updated = await callApi('updateConfezione', {
          id: conf.ID_Confezione,
          patch: {
            Produttore: box.querySelector('#e-prod').value.trim(),
            Codice_prodotto: box.querySelector('#e-cod').value.trim(),
            Lotto: box.querySelector('#e-lotto').value.trim(),
            Posizione: box.querySelector('#e-pos').value.trim(),
            Concentrazione: box.querySelector('#e-conc').value.trim(),
            Densita_confezione_g_mL: densVal !== null ? densVal : '',
            Data_scadenza: box.querySelector('#e-scad').value,
            Stato: box.querySelector('#e-stato').value,
            Note: box.querySelector('#e-note').value.trim(),
          },
        });
        upsertConfezioneInCache(updated);
        closeModal();
        toast('Confezione aggiornata', 'ok');
        renderConfezione(root, ctx, id);
      } catch (e) {
        toast(e.message, 'bad');
      }
    };
  };

  root.querySelector('#btn-upload-sds').onclick = () => {
    const box = showModal(`
      <h3 style="margin-top:0">Carica PDF SDS</h3>
      <div class="field"><label>File PDF (max 15 MB)</label><input id="sds-file" type="file" accept="application/pdf"></div>
      <div class="field"><label>Data revisione SDS *</label><input id="sds-rev" type="date" value="${esc(conf.SDS_revisione || '')}" required></div>
      <div class="field"><label>Lingua</label><input id="sds-lang" value="${esc(conf.SDS_lingua || 'it')}"></div>
      <label style="display:flex;gap:8px;align-items:center;margin-bottom:14px;font-size:14px">
        <input id="sds-apply" type="checkbox" checked> Applica a tutte le confezioni dello stesso prodotto
      </label>
      <div class="btn-row">
        <button id="sds-cancel" class="btn ghost">Annulla</button>
        <button id="sds-send" class="btn pri">Carica</button>
      </div>
    `);
    box.querySelector('#sds-cancel').onclick = closeModal;
    box.querySelector('#sds-send').onclick = async () => {
      const file = box.querySelector('#sds-file').files[0];
      const rev = box.querySelector('#sds-rev').value;
      if (!file) return toast('Seleziona un file PDF', 'bad');
      if (!rev) return toast('Inserisci la data di revisione', 'bad');
      if (file.size > 15 * 1024 * 1024) return toast('File oltre 15 MB', 'bad');

      const btn = box.querySelector('#sds-send');
      btn.disabled = true;
      btn.textContent = 'Caricamento…';
      try {
        const base64 = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(',')[1]);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
        const res = await callApi('uploadSds', {
          confezioneId: conf.ID_Confezione,
          filename: file.name,
          base64,
          revisione: rev,
          lingua: box.querySelector('#sds-lang').value.trim() || 'it',
          applyToSameProduct: box.querySelector('#sds-apply').checked,
        });
        await ctx.syncData(false);
        closeModal();
        toast(`SDS caricata (${res.updatedIds.length} confezioni aggiornate)`, 'ok');
        renderConfezione(root, ctx, id);
      } catch (e) {
        toast(e.message, 'bad');
        btn.disabled = false;
        btn.textContent = 'Carica';
      }
    };
  };

  root.querySelector('#btn-del-conf').onclick = async () => {
    if (!confirm(`Eliminare la confezione ${conf.ID_Confezione}?`)) return;
    try {
      await callApi('deleteConfezione', { id: conf.ID_Confezione });
      removeConfezioneFromCache(conf.ID_Confezione);
      toast('Confezione eliminata', 'ok');
      location.hash = '#/';
    } catch (e) {
      toast(e.message, 'bad');
    }
  };
}
