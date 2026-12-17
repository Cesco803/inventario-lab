// views/daSistemare.js - Grouped list of items needing attention.
import { getData, getConfig } from '../store.js';
import { computeIssues } from '../daSistemareHelper.js';
import { esc } from '../ui.js';
import { fmtNum } from '../units.js';

export function renderDaSistemare(root) {
  const data = getData();
  const config = getConfig();
  const issues = computeIssues(data, config);
  const substMap = new Map((data.sostanze || []).map((s) => [s.ID_Sostanza, s]));

  function renderConfGroup(title, list, pillText, pillClass) {
    if (!list.length) return '';
    return `
      <div class="card">
        <div class="sect" style="margin-bottom:6px">${esc(title)} (${list.length})</div>
        ${list.map((c) => {
          const s = substMap.get(c.ID_Sostanza) || {};
          return `
            <a href="#/c/${esc(c.ID_Confezione)}" class="item-row" style="text-decoration:none;color:inherit">
              <div class="item-main">
                <div class="item-name"><span class="mono">${esc(c.ID_Confezione)}</span> · ${esc(s.Nome || c.ID_Sostanza)}</div>
                <div class="item-sub">${esc(c.Produttore || '—')} · ${fmtNum(c.Quantita_residua)} ${esc(c.Unita)}</div>
              </div>
              <span class="pill ${pillClass}">${esc(pillText)}</span>
            </a>
          `;
        }).join('')}
      </div>
    `;
  }

  function renderSubstGroup(title, list, pillFn) {
    if (!list.length) return '';
    return `
      <div class="card">
        <div class="sect" style="margin-bottom:6px">${esc(title)} (${list.length})</div>
        ${list.map((s) => `
          <a href="#/s/${esc(s.ID_Sostanza)}" class="item-row" style="text-decoration:none;color:inherit">
            <div class="item-main">
              <div class="item-name">${esc(s.Nome)}</div>
              <div class="item-sub">${esc(s.CAS || 'Senza CAS')}</div>
            </div>
            <span class="pill warn">${esc(pillFn(s))}</span>
          </a>
        `).join('')}
      </div>
    `;
  }

  root.innerHTML = `
    <header class="topbar">
      <button class="back-btn" onclick="location.hash='#/'">‹</button>
      <h1>Da sistemare (${issues.total})</h1>
    </header>
    <div class="content">
      ${issues.total === 0 ? `<div class="card" style="text-align:center">Tutto in ordine! Nessun problema rilevato.</div>` : ''}
      ${renderSubstGroup('Densità da confermare', issues.densityPending, () => 'Conferma densità')}
      ${renderSubstGroup('Arricchimenti PubChem in sospeso', issues.enrichmentIssues, (s) => s.Stato_arricchimento)}
      ${renderConfGroup('Confezioni senza SDS', issues.missingSds, 'Manca SDS', 'warn')}
      ${renderConfGroup('SDS da ricontrollare', issues.oldSds, 'SDS vecchia', 'warn')}
      ${renderConfGroup('Scadenze vicine o superate', issues.expiring, 'Scadenza', 'bad')}
      ${renderConfGroup('Quantità sotto soglia minima', issues.lowStock, 'Sotto soglia', 'bad')}
    </div>
  `;
}
