// views/sostanza.js - Substance detail view, density confirmation, PubChem re-enrichment, packages list.
import { getData, upsertSostanzaInCache } from '../store.js';
import { callApi } from '../api.js';
import { esc, renderGhsIcons, statusPill, showModal, closeModal, toast } from '../ui.js';
import { fmtNum, parseDecimal, toGrams, getEffectiveDensity } from '../units.js';

export function renderSostanza(root, ctx, id) {
  const data = getData();
  const s = (data.sostanze || []).find((x) => x.ID_Sostanza === id);
  if (!s) {
    root.innerHTML = `<header class="topbar"><button class="back-btn" onclick="history.back()">‹</button><h1>${esc(id)}</h1></header>
      <div class="content"><div class="card">Sostanza non trovata.</div></div>`;
    return;
  }

  const confs = (data.confezioni || []).filter((c) => c.ID_Sostanza === id);
  const activeConfs = confs.filter((c) => c.Stato !== 'ESAURITO' && c.Stato !== 'SMALTITO');

  // Compute total available
  let totalGrams = 0;
  let allConvertible = activeConfs.length > 0;
  const byUnit = {};
  for (const c of activeConfs) {
    const q = Number(c.Quantita_residua || 0);
    byUnit[c.Unita] = (byUnit[c.Unita] || 0) + q;
    const dens = getEffectiveDensity(c, s);
    const g = toGrams(q, c.Unita, dens?.value);
    if (g === null) allConvertible = false;
    else totalGrams += g;
  }
  const totalSummary = allConvertible
    ? `${fmtNum(totalGrams, 1)} g equivalenti`
    : Object.entries(byUnit).map(([u, v]) => `${fmtNum(v)} ${u}`).join(' + ') || '0';

  let densCandidates = [];
  try {
    densCandidates = JSON.parse(s.Densita_candidati || '[]');
  } catch {}

  const imgUrl = s.CID ? `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${s.CID}/PNG?image_size=300x300` : '';

  root.innerHTML = `
    <header class="topbar">
      <button class="back-btn" onclick="location.hash='#/'">‹</button>
      <h1>${esc(s.Nome)}</h1>
      <button id="btn-edit-subst" class="icon-btn" title="Modifica">✎</button>
    </header>
    <div class="content">
      <div class="card" style="display:flex;gap:12px;align-items:center">
        ${imgUrl ? `<img class="cand-img" src="${esc(imgUrl)}" alt="${esc(s.Nome)}">` : ''}
        <div style="flex:1;min-width:0">
          <div style="font-size:18px;font-weight:800">${esc(s.Nome)}</div>
          <div class="hint">${esc(s.Nome_PubChem || '')}</div>
          <div class="hint mono" style="margin-top:4px">CAS: ${esc(s.CAS || '—')} · ${esc(s.Formula || '—')} · ${s.Massa_molare_g_mol ? fmtNum(s.Massa_molare_g_mol) + ' g/mol' : '—'}</div>
          ${s.Link_PubChem ? `<a href="${esc(s.Link_PubChem)}" target="_blank" rel="noopener" style="font-size:13px">Apri su PubChem ↗</a>` : ''}
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center">
          <span class="sect">Densità</span>
          <span class="pill ${s.Densita_stato === 'CONFERMATA' || s.Densita_stato === 'MANUALE' ? 'ok' : s.Densita_stato === 'DA_CONFERMARE' ? 'warn' : 'info'}">${esc(s.Densita_stato)}</span>
        </div>
        <div style="font-size:22px;font-weight:800;margin:6px 0">${s.Densita_g_mL ? fmtNum(s.Densita_g_mL, 4) + ' g/mL' : 'Non presente'}</div>
        ${s.Densita_stato === 'DA_CONFERMARE' ? `
          <div class="hint" style="margin-bottom:8px">Verifica il valore proposto da PubChem prima di confermarlo:</div>
          ${densCandidates.slice(0, 5).map((c) => `
            <div class="item-row">
              <div class="item-main">
                <div class="item-name">${fmtNum(c.value, 4)} g/mL ${c.tempC !== null ? `(${c.tempC} °C)` : ''}</div>
                <div class="item-sub">${esc(c.raw)}</div>
              </div>
              <button class="btn pri sm btn-use-dens" data-val="${c.value}">Usa questo</button>
            </div>
          `).join('')}
          <button id="btn-manual-dens" class="btn ghost sm" style="margin-top:8px">Inserisci manualmente</button>
        ` : `<button id="btn-manual-dens" class="btn ghost sm">Modifica densità</button>`}
      </div>

      <div class="card">
        <div class="sect" style="margin-bottom:8px">Sicurezza GHS e proprietà</div>
        ${s.GHS_pittogrammi ? renderGhsIcons(s.GHS_pittogrammi, true) : '<div class="hint">Nessuna classificazione GHS su PubChem</div>'}
        ${s.GHS_avvertenza ? `<div style="margin-top:6px"><b>Avvertenza:</b> ${esc(s.GHS_avvertenza)}</div>` : ''}
        ${s.Frasi_H ? `<div class="hint mono" style="margin-top:4px">H: ${esc(s.Frasi_H)}</div>` : ''}
        ${s.Frasi_P ? `<div class="hint mono" style="margin-top:2px">P: ${esc(s.Frasi_P)}</div>` : ''}
        <div class="kv" style="margin-top:10px">
          <span class="k">T. fusione</span><span class="v">${s.T_fusione_C !== '' && s.T_fusione_C !== undefined ? fmtNum(s.T_fusione_C, 1) + ' °C' : '—'}</span>
          <span class="k">T. ebollizione</span><span class="v">${s.T_ebollizione_C !== '' && s.T_ebollizione_C !== undefined ? fmtNum(s.T_ebollizione_C, 1) + ' °C' : '—'}</span>
          <span class="k">Infiammabilità</span><span class="v">${s.Punto_infiammabilita_C !== '' && s.Punto_infiammabilita_C !== undefined ? fmtNum(s.Punto_infiammabilita_C, 1) + ' °C' : '—'}</span>
        </div>
      </div>

      <div class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
          <span class="sect">Confezioni (${confs.length})</span>
          <span class="hint">Totale attivo: <b>${esc(totalSummary)}</b></span>
        </div>
        ${confs.map((c) => `
          <a href="#/c/${esc(c.ID_Confezione)}" class="item-row" style="text-decoration:none;color:inherit">
            <div class="item-main">
              <div class="item-name"><span class="mono">${esc(c.ID_Confezione)}</span> · ${esc(c.Produttore || '—')}</div>
              <div class="item-sub">${esc(c.Posizione || '—')} · ${fmtNum(c.Quantita_residua)} / ${fmtNum(c.Quantita_iniziale)} ${esc(c.Unita)}</div>
            </div>
            ${statusPill(c)}
          </a>
        `).join('') || '<div class="hint">Nessuna confezione registrata.</div>'}
      </div>

      <div class="btn-row">
        <a href="#/nuovo?sid=${esc(s.ID_Sostanza)}" class="btn pri">+ Aggiungi confezione</a>
        ${s.CID ? `<button id="btn-reenrich" class="btn ghost">Ricarica da PubChem</button>` : ''}
      </div>
    </div>
  `;

  root.querySelectorAll('.btn-use-dens').forEach((btn) => {
    btn.onclick = async () => {
      try {
        const updated = await callApi('updateSostanza', {
          id: s.ID_Sostanza,
          patch: { Densita_g_mL: Number(btn.dataset.val), Densita_stato: 'CONFERMATA' },
        });
        upsertSostanzaInCache(updated);
        toast('Densità confermata', 'ok');
        renderSostanza(root, ctx, id);
      } catch (e) {
        toast(e.message, 'bad');
      }
    };
  });

  root.querySelector('#btn-manual-dens').onclick = () => {
    const box = showModal(`
      <h3 style="margin-top:0">Densità manuale (g/mL)</h3>
      <div class="field"><label>Valore in g/mL</label><input id="md-val" inputmode="decimal" value="${esc(s.Densita_g_mL || '')}"></div>
      <div class="btn-row">
        <button id="md-cancel" class="btn ghost">Annulla</button>
        <button id="md-save" class="btn pri">Salva</button>
      </div>
    `);
    box.querySelector('#md-cancel').onclick = closeModal;
    box.querySelector('#md-save').onclick = async () => {
      const val = parseDecimal(box.querySelector('#md-val').value);
      if (val === null || val <= 0) return toast('Valore non valido', 'bad');
      try {
        const updated = await callApi('updateSostanza', {
          id: s.ID_Sostanza,
          patch: { Densita_g_mL: val, Densita_stato: 'MANUALE' },
        });
        upsertSostanzaInCache(updated);
        closeModal();
        toast('Densità aggiornata', 'ok');
        renderSostanza(root, ctx, id);
      } catch (e) {
        toast(e.message, 'bad');
      }
    };
  };

  const reenrichBtn = root.querySelector('#btn-reenrich');
  if (reenrichBtn) {
    reenrichBtn.onclick = async () => {
      reenrichBtn.disabled = true;
      reenrichBtn.textContent = 'Aggiornamento…';
      try {
        const updated = await callApi('reenrichSostanza', { id: s.ID_Sostanza });
        upsertSostanzaInCache(updated);
        toast('Dati PubChem aggiornati', 'ok');
        renderSostanza(root, ctx, id);
      } catch (e) {
        toast(e.message, 'bad');
        reenrichBtn.disabled = false;
        reenrichBtn.textContent = 'Ricarica da PubChem';
      }
    };
  }

  root.querySelector('#btn-edit-subst').onclick = () => {
    const box = showModal(`
      <h3 style="margin-top:0">Modifica sostanza</h3>
      <div class="field"><label>Nome</label><input id="es-nome" value="${esc(s.Nome || '')}"></div>
      <div class="field"><label>Note</label><textarea id="es-note">${esc(s.Note || '')}</textarea></div>
      <div class="btn-row">
        <button id="es-cancel" class="btn ghost">Annulla</button>
        <button id="es-save" class="btn pri">Salva</button>
      </div>
    `);
    box.querySelector('#es-cancel').onclick = closeModal;
    box.querySelector('#es-save').onclick = async () => {
      try {
        const updated = await callApi('updateSostanza', {
          id: s.ID_Sostanza,
          patch: {
            Nome: box.querySelector('#es-nome').value.trim(),
            Note: box.querySelector('#es-note').value.trim(),
          },
        });
        upsertSostanzaInCache(updated);
        closeModal();
        toast('Sostanza aggiornata', 'ok');
        renderSostanza(root, ctx, id);
      } catch (e) {
        toast(e.message, 'bad');
      }
    };
  };
}
