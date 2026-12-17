// views/home.js - Home screen with search, quick actions, filters, grouped results, and label button per item.
import { getConfig, getData, addToLabelQueue } from '../store.js';
import { normalizeText, matchesSubstance, matchesConfezione } from '../search.js';
import { esc, renderGhsIcons, statusPill, toast } from '../ui.js';
import { fmtNum } from '../units.js';
import { computeIssues } from '../daSistemareHelper.js';

export function renderHome(root, ctx) {
  const data = getData();
  const config = getConfig();
  const issues = computeIssues(data, config);

  let query = ctx.state.homeQuery || '';
  let filterPos = ctx.state.homePos || '';
  let filterStato = ctx.state.homeStato || '';

  const issueLines = [];
  if (issues.densityPending.length) issueLines.push(`${issues.densityPending.length} densità da confermare`);
  if (issues.missingSds.length) issueLines.push(`${issues.missingSds.length} confezioni senza SDS`);
  if (issues.lowStock.length) issueLines.push(`${issues.lowStock.length} sotto la soglia minima`);
  if (issues.expiring.length) issueLines.push(`${issues.expiring.length} in scadenza/scadute`);
  if (issues.enrichmentIssues.length) issueLines.push(`${issues.enrichmentIssues.length} arricchimenti da rivedere`);

  const posOptions = (data.posizioni || []).map((p) => p.Nome);

  root.innerHTML = `
    <header class="topbar">
      <h1>${esc(config.labName || 'Inventario Lab')}</h1>
      <button id="btn-sync" class="icon-btn" title="Sincronizza">⟳</button>
      <a href="#/impostazioni" class="icon-btn" title="Impostazioni">⚙</a>
    </header>
    <div class="content">
      ${!config.backendUrl ? `
        <div class="card" style="border-color:var(--pri);background:var(--pri-soft)">
          <b>Configurazione iniziale</b>
          <div class="hint" style="margin:4px 0 8px">Collega il backend Apps Script in Impostazioni, oppure carica i dati demo per provare l'app.</div>
          <a href="#/impostazioni" class="btn pri sm">Apri Impostazioni</a>
        </div>
      ` : ''}

      <div class="search-wrap">
        <span>🔍</span>
        <input id="home-search" type="search" placeholder="Nome, CAS, formula, ID, lotto, posizione…" value="${esc(query)}">
      </div>

      <div class="bigbtns">
        <a href="#/scan" class="bigbtn pri"><span style="font-size:24px">▦</span>Scansiona</a>
        <a href="#/nuovo" class="bigbtn sec"><span style="font-size:24px">＋</span>Nuovo reagente</a>
      </div>

      ${issues.total > 0 ? `
        <a href="#/da-sistemare" class="warncard">
          <div class="warncard-title"><span>⚠ Da sistemare (${issues.total})</span><span>›</span></div>
          <ul>${issueLines.slice(0, 4).map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
        </a>
      ` : ''}

      <div class="chips" id="home-filters">
        <select id="filter-pos" class="chip">
          <option value="">Tutte le posizioni</option>
          ${posOptions.map((p) => `<option value="${esc(p)}" ${filterPos === p ? 'selected' : ''}>${esc(p)}</option>`).join('')}
        </select>
        <select id="filter-stato" class="chip">
          <option value="">Tutti gli stati</option>
          <option value="APERTO" ${filterStato === 'APERTO' ? 'selected' : ''}>Aperto</option>
          <option value="SIGILLATO" ${filterStato === 'SIGILLATO' ? 'selected' : ''}>Sigillato</option>
          <option value="ESAURITO" ${filterStato === 'ESAURITO' ? 'selected' : ''}>Esaurito</option>
          <option value="SMALTITO" ${filterStato === 'SMALTITO' ? 'selected' : ''}>Smaltito</option>
        </select>
      </div>

      <div class="sect" id="results-title">Inventario</div>
      <div id="home-results"></div>
    </div>
  `;

  const searchInput = root.querySelector('#home-search');
  const posSelect = root.querySelector('#filter-pos');
  const statoSelect = root.querySelector('#filter-stato');
  const resultsEl = root.querySelector('#home-results');
  const titleEl = root.querySelector('#results-title');

  function renderList() {
    const nq = normalizeText(query);
    const substMap = new Map((data.sostanze || []).map((s) => [s.ID_Sostanza, s]));
    const bySubst = new Map();

    for (const c of data.confezioni || []) {
      if (filterPos && c.Posizione !== filterPos) continue;
      if (filterStato && c.Stato !== filterStato) continue;
      const s = substMap.get(c.ID_Sostanza);
      const match = !nq || matchesConfezione(c, nq) || (s && matchesSubstance(s, nq));
      if (!match) continue;
      if (!bySubst.has(c.ID_Sostanza)) bySubst.set(c.ID_Sostanza, []);
      bySubst.get(c.ID_Sostanza).push(c);
    }

    // Also show matching substances with 0 packages when searching
    if (nq && !filterPos && !filterStato) {
      for (const s of data.sostanze || []) {
        if (!bySubst.has(s.ID_Sostanza) && matchesSubstance(s, nq)) {
          bySubst.set(s.ID_Sostanza, []);
        }
      }
    }

    const groups = Array.from(bySubst.entries());
    titleEl.textContent = nq || filterPos || filterStato
      ? `Risultati (${groups.length} sostanze)`
      : `Inventario (${(data.confezioni || []).length} confezioni)`;

    if (groups.length === 0) {
      resultsEl.innerHTML = `<div class="card hint">Nessun reagente trovato.</div>`;
      return;
    }

    resultsEl.innerHTML = groups.map(([sid, confs]) => {
      const s = substMap.get(sid) || { ID_Sostanza: sid, Nome: sid };
      const confRows = confs.map((c) => `
        <div class="item-row">
          <a href="#/c/${esc(c.ID_Confezione)}" class="item-main">
            <div class="item-name"><span class="mono">${esc(c.ID_Confezione)}</span> · ${esc(c.Produttore || 'Produttore n.d.')}</div>
            <div class="item-sub">${esc(c.Posizione || 'Senza posizione')} · ${fmtNum(c.Quantita_residua)} / ${fmtNum(c.Quantita_iniziale)} ${esc(c.Unita)}</div>
          </a>
          ${statusPill(c)}
          <button class="btn ghost sm btn-quick-label" data-id="${esc(c.ID_Confezione)}" title="Genera etichetta">🏷</button>
        </div>
      `).join('');

      return `
        <div class="card" style="margin-bottom:10px">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px">
            <a href="#/s/${esc(s.ID_Sostanza)}" style="text-decoration:none;color:inherit;flex:1;min-width:0">
              <div style="font-weight:800;font-size:16px">${esc(s.Nome)}</div>
              <div class="hint">${esc(s.CAS || 'Senza CAS')} ${s.Formula ? '· ' + esc(s.Formula) : ''}</div>
            </a>
            ${renderGhsIcons(s.GHS_pittogrammi)}
          </div>
          ${confRows || '<div class="hint">Nessuna confezione attiva</div>'}
        </div>
      `;
    }).join('');

    resultsEl.querySelectorAll('.btn-quick-label').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        const cid = btn.dataset.id;
        addToLabelQueue(cid);
        toast(`Etichetta ${cid} pronta`, 'ok');
        location.hash = `#/etichette?focus=${encodeURIComponent(cid)}`;
      });
    });
  }

  searchInput.addEventListener('input', (e) => {
    query = e.target.value;
    ctx.state.homeQuery = query;
    renderList();
  });
  posSelect.addEventListener('change', (e) => {
    filterPos = e.target.value;
    ctx.state.homePos = filterPos;
    renderList();
  });
  statoSelect.addEventListener('change', (e) => {
    filterStato = e.target.value;
    ctx.state.homeStato = filterStato;
    renderList();
  });
  root.querySelector('#btn-sync').addEventListener('click', () => ctx.syncData(true));

  renderList();
}
