// views/nuovo.js - 4-step wizard for adding a new reagent (substance + package).
import {
  getData, upsertSostanzaInCache, upsertConfezioneInCache, addToLabelQueue
} from '../store.js';
import { callApi } from '../api.js';
import { esc, toast } from '../ui.js';
import { CAS_REGEX, isValidCas, parseDecimal, fmtNum } from '../units.js';

export function renderNuovo(root, ctx, queryParams) {
  const data = getData();
  const presetSid = queryParams?.get('sid') || null;

  let step = presetSid ? 2 : 1; // 1: search, 1.5: manual subst, 2: package, 3: done
  let searchResult = null;
  let selectedCand = null;
  let selectedCas = '';
  let chosenSubst = presetSid
    ? (data.sostanze || []).find((s) => s.ID_Sostanza === presetSid) || null
    : null;
  let createdConf = null;
  let userQuery = '';

  function render() {
    if (step === 1) renderSearch();
    else if (step === 1.5) renderManualSubst();
    else if (step === 2) renderPackageForm();
    else renderDone();
  }

  function renderSearch() {
    root.innerHTML = `
      <header class="topbar">
        <button class="back-btn" onclick="location.hash='#/'">‹</button>
        <h1>Nuovo reagente</h1>
        <span class="hint">1 di 3</span>
      </header>
      <div class="content">
        <div class="field">
          <label>Nome (italiano o inglese) oppure CAS</label>
          <div style="display:flex;gap:8px">
            <input id="q-input" type="text" value="${esc(userQuery)}" placeholder="es. acido cloridrico oppure 7647-01-0" style="flex:1">
            <button id="btn-search" class="btn pri">Cerca</button>
          </div>
        </div>
        <div id="search-status"></div>
        <div id="search-results"></div>
        <button id="btn-manual" class="btn ghost" style="width:100%">Non è su PubChem → inserimento manuale</button>
      </div>
    `;

    const input = root.querySelector('#q-input');
    const btnSearch = root.querySelector('#btn-search');
    const statusEl = root.querySelector('#search-status');
    const resultsEl = root.querySelector('#search-results');

    async function doSearch() {
      const q = input.value.trim();
      if (!q) return toast('Inserisci un nome o un CAS', 'bad');
      if (CAS_REGEX.test(q) && !isValidCas(q)) {
        return toast('Il CAS inserito non è valido: controlla le cifre.', 'bad');
      }
      userQuery = q;
      btnSearch.disabled = true;
      statusEl.innerHTML = `<div class="card" style="display:flex;align-items:center;gap:10px"><span class="spinner"></span><span>Cerco su PubChem…</span></div>`;
      resultsEl.innerHTML = '';
      try {
        searchResult = await callApi('searchCompound', { query: q });
        statusEl.innerHTML = '';
        renderCandidates();
      } catch (e) {
        statusEl.innerHTML = '';
        toast(e.message, 'bad');
      } finally {
        btnSearch.disabled = false;
      }
    }

    function renderCandidates() {
      if (!searchResult) return;
      const triedNote = searchResult.tried && searchResult.tried.length > 1
        ? `<div class="hint" style="margin-bottom:8px">Cercato anche come: <i>${esc(searchResult.tried[1])}</i> · ${searchResult.candidates.length} risultati</div>`
        : '';

      if (!searchResult.candidates.length) {
        resultsEl.innerHTML = `${triedNote}<div class="card hint">${esc(searchResult.message || 'Nessun composto trovato.')}</div>`;
        return;
      }

      resultsEl.innerHTML = triedNote + searchResult.candidates.map((c, idx) => {
        const casBtns = (c.casList || []).slice(0, 4).map((item, ci) =>
          `<button class="chip ${ci === 0 ? 'active' : ''} cas-pick" data-idx="${idx}" data-cas="${esc(item.cas)}">${esc(item.cas)}${item.primary ? ' ✓' : ''}</button>`
        ).join('');

        return `
          <div class="card cand-card ${selectedCand?.cid === c.cid ? 'selected' : ''}" data-idx="${idx}" style="margin-bottom:10px;flex-direction:column">
            <div style="display:flex;gap:12px;width:100%">
              <img class="cand-img" src="${esc(c.imageUrl)}" alt="${esc(c.title)}">
              <div style="flex:1;min-width:0">
                <div style="font-weight:750">${esc(c.title)}</div>
                <div class="hint">${esc(c.formula || '—')} · ${c.mw ? fmtNum(c.mw) + ' g/mol' : '—'} · CID ${c.cid}</div>
                ${c.existingSostanzaId ? `<span class="pill info" style="margin-top:4px">Già in inventario (${esc(c.existingSostanzaId)})</span>` : ''}
              </div>
            </div>
            ${casBtns ? `<div class="chips" style="margin-top:8px">${casBtns}</div>` : ''}
            <div style="width:100%;margin-top:8px">
              ${c.existingSostanzaId
                ? `<button class="btn pri sm btn-use-existing" data-sid="${esc(c.existingSostanzaId)}" style="width:100%">Usa sostanza esistente (${esc(c.existingSostanzaId)})</button>`
                : `<button class="btn pri sm btn-pick-cand" data-idx="${idx}" style="width:100%">Seleziona questo composto ›</button>`}
            </div>
          </div>
        `;
      }).join('');

      resultsEl.querySelectorAll('.cas-pick').forEach((b) => {
        b.onclick = (e) => {
          e.stopPropagation();
          const parent = b.closest('.cand-card');
          parent.querySelectorAll('.cas-pick').forEach((x) => x.classList.remove('active'));
          b.classList.add('active');
        };
      });

      resultsEl.querySelectorAll('.btn-use-existing').forEach((b) => {
        b.onclick = () => {
          const sid = b.dataset.sid;
          chosenSubst = (getData().sostanze || []).find((s) => s.ID_Sostanza === sid);
          step = 2;
          render();
        };
      });

      resultsEl.querySelectorAll('.btn-pick-cand').forEach((b) => {
        b.onclick = async () => {
          const idx = Number(b.dataset.idx);
          selectedCand = searchResult.candidates[idx];
          const card = b.closest('.cand-card');
          const activeCasBtn = card.querySelector('.cas-pick.active');
          selectedCas = activeCasBtn ? activeCasBtn.dataset.cas : (selectedCand.casList?.[0]?.cas || '');

          const defaultName = !CAS_REGEX.test(userQuery) ? userQuery : selectedCand.title;
          const chosenName = prompt('Nome da usare in inventario:', defaultName);
          if (!chosenName || !chosenName.trim()) return;

          b.disabled = true;
          b.textContent = 'Salvataggio e recupero dati da PubChem…';
          try {
            chosenSubst = await callApi('createSostanza', {
              cid: selectedCand.cid,
              cas: selectedCas,
              nome: chosenName.trim(),
            });
            upsertSostanzaInCache(chosenSubst);
            step = 2;
            render();
          } catch (err) {
            toast(err.message, 'bad');
            b.disabled = false;
            b.textContent = 'Seleziona questo composto ›';
          }
        };
      });
    }

    btnSearch.onclick = doSearch;
    input.onkeydown = (e) => { if (e.key === 'Enter') doSearch(); };
    root.querySelector('#btn-manual').onclick = () => {
      step = 1.5;
      render();
    };
    if (searchResult) renderCandidates();
  }

  function renderManualSubst() {
    root.innerHTML = `
      <header class="topbar">
        <button id="back-1" class="back-btn">‹</button>
        <h1>Sostanza manuale</h1>
      </header>
      <div class="content">
        <div class="card">
          <div class="field"><label>Nome *</label><input id="m-nome" value="${esc(userQuery)}"></div>
          <div class="field"><label>CAS (opzionale)</label><input id="m-cas" placeholder="es. 64-17-5"></div>
          <div class="field"><label>Formula</label><input id="m-form"></div>
          <div class="field"><label>Massa molare (g/mol)</label><input id="m-mw" inputmode="decimal"></div>
          <div class="field"><label>Densità (g/mL)</label><input id="m-dens" inputmode="decimal"></div>
          <div class="field"><label>Note</label><textarea id="m-note"></textarea></div>
          <button id="m-save" class="btn pri" style="width:100%">Crea sostanza manuale ›</button>
        </div>
      </div>
    `;
    root.querySelector('#back-1').onclick = () => { step = 1; render(); };
    root.querySelector('#m-save').onclick = async () => {
      const nome = root.querySelector('#m-nome').value.trim();
      const cas = root.querySelector('#m-cas').value.trim();
      if (!nome) return toast('Il nome è obbligatorio', 'bad');
      if (cas && !isValidCas(cas)) return toast('CAS non valido', 'bad');
      try {
        chosenSubst = await callApi('createSostanza', {
          manual: true,
          Nome: nome,
          CAS: cas,
          Formula: root.querySelector('#m-form').value.trim(),
          Massa_molare_g_mol: parseDecimal(root.querySelector('#m-mw').value) ?? '',
          Densita_g_mL: parseDecimal(root.querySelector('#m-dens').value) ?? '',
          Note: root.querySelector('#m-note').value.trim(),
        });
        upsertSostanzaInCache(chosenSubst);
        step = 2;
        render();
      } catch (e) {
        toast(e.message, 'bad');
      }
    };
  }

  function renderPackageForm() {
    const titleStr = `${chosenSubst?.Nome || ''} ${chosenSubst?.Nome_PubChem || ''}`;
    const isHydrateWarn = /hydrate|anhydrous|idrato|anidro/i.test(titleStr);

    const prodOptions = (data.produttori || []).map((p) => {
      const aliases = p.Alias ? ` (${p.Alias})` : '';
      return `<option value="${esc(p.Nome)}">${esc(p.Nome + aliases)}</option>`;
    }).join('');
    const posOptions = (data.posizioni || []).map((p) => `<option value="${esc(p.Nome)}">`).join('');

    root.innerHTML = `
      <header class="topbar">
        <button class="back-btn" onclick="location.hash='#/'">‹</button>
        <h1>Nuova confezione</h1>
        <span class="hint">2 di 3</span>
      </header>
      <div class="content">
        <div class="card">
          <div style="font-weight:800">${esc(chosenSubst?.Nome || '')}</div>
          <div class="hint">${esc(chosenSubst?.CAS || 'Senza CAS')} · ${esc(chosenSubst?.Formula || '')}</div>
          ${isHydrateWarn ? `<div class="pill warn" style="margin-top:6px;white-space:normal">Controlla che il CAS corrisponda all'etichetta: idrato e anidro hanno masse molari diverse.</div>` : ''}
        </div>

        <div class="card">
          <div class="field">
            <label>Produttore</label>
            <input id="c-prod" list="dl-prod" placeholder="es. Sigma-Aldrich">
            <datalist id="dl-prod">${prodOptions}</datalist>
          </div>
          <div class="btn-row">
            <div class="field"><label>Codice prodotto</label><input id="c-cod"></div>
            <div class="field"><label>Lotto</label><input id="c-lotto"></div>
          </div>
          <div class="field"><label>Grado / purezza</label><input id="c-grado" placeholder="es. ACS reagent, ≥99.5%"></div>
          <div class="btn-row">
            <div class="field">
              <label>Stato fisico</label>
              <select id="c-fisico">
                <option value="LIQUIDO">LIQUIDO</option>
                <option value="SOLIDO">SOLIDO</option>
                <option value="SOLUZIONE">SOLUZIONE</option>
                <option value="GAS">GAS</option>
                <option value="ALTRO">ALTRO</option>
              </select>
            </div>
            <div class="field">
              <label>Stato</label>
              <select id="c-stato">
                <option value="SIGILLATO">SIGILLATO</option>
                <option value="APERTO">APERTO</option>
              </select>
            </div>
          </div>

          <div id="sol-fields" class="hidden">
            <div class="pill warn" style="margin-bottom:8px;white-space:normal">
              La densità di PubChem si riferisce alla sostanza pura. Inserisci la densità della soluzione dalla SDS.
            </div>
            <div class="btn-row">
              <div class="field"><label>Concentrazione</label><input id="c-conc" placeholder="es. 37% p/p"></div>
              <div class="field"><label>Densità soluzione (g/mL)</label><input id="c-dens" inputmode="decimal" placeholder="es. 1,18"></div>
            </div>
          </div>

          <div class="btn-row">
            <div class="field"><label>Quantità iniziale *</label><input id="c-qinit" inputmode="decimal" placeholder="es. 1000"></div>
            <div class="field">
              <label>Unità</label>
              <select id="c-unita">
                <option value="mL">mL</option>
                <option value="L">L</option>
                <option value="g">g</option>
                <option value="kg">kg</option>
                <option value="mg">mg</option>
              </select>
            </div>
          </div>

          <div class="btn-row">
            <div class="field"><label>Soglia minima</label><input id="c-soglia" inputmode="decimal"></div>
            <div class="field">
              <label>Posizione</label>
              <input id="c-pos" list="dl-pos" placeholder="es. Armadio acidi">
              <datalist id="dl-pos">${posOptions}</datalist>
            </div>
          </div>

          <div class="btn-row">
            <div class="field"><label>Data arrivo</label><input id="c-arr" type="date"></div>
            <div class="field"><label>Data scadenza</label><input id="c-scad" type="date"></div>
          </div>

          <button id="c-save" class="btn pri" style="width:100%">Salva confezione ›</button>
        </div>
      </div>
    `;

    const fisicoEl = root.querySelector('#c-fisico');
    const solFields = root.querySelector('#sol-fields');
    fisicoEl.onchange = () => {
      solFields.classList.toggle('hidden', fisicoEl.value !== 'SOLUZIONE');
    };

    root.querySelector('#c-save').onclick = async () => {
      const qInit = parseDecimal(root.querySelector('#c-qinit').value);
      if (qInit === null || qInit < 0) return toast('Inserisci una quantità iniziale valida', 'bad');

      const btn = root.querySelector('#c-save');
      btn.disabled = true;
      btn.textContent = 'Salvataggio…';
      try {
        createdConf = await callApi('createConfezione', {
          ID_Sostanza: chosenSubst.ID_Sostanza,
          Produttore: root.querySelector('#c-prod').value.trim(),
          Codice_prodotto: root.querySelector('#c-cod').value.trim(),
          Lotto: root.querySelector('#c-lotto').value.trim(),
          Grado_purezza: root.querySelector('#c-grado').value.trim(),
          Stato_fisico: fisicoEl.value,
          Concentrazione: root.querySelector('#c-conc').value.trim(),
          Densita_confezione_g_mL: parseDecimal(root.querySelector('#c-dens').value) ?? '',
          Quantita_iniziale: qInit,
          Unita: root.querySelector('#c-unita').value,
          Soglia_minima: parseDecimal(root.querySelector('#c-soglia').value) ?? '',
          Posizione: root.querySelector('#c-pos').value.trim(),
          Data_arrivo: root.querySelector('#c-arr').value,
          Data_scadenza: root.querySelector('#c-scad').value,
          Stato: root.querySelector('#c-stato').value,
        });
        upsertConfezioneInCache(createdConf);
        step = 3;
        render();
      } catch (e) {
        toast(e.message, 'bad');
        btn.disabled = false;
        btn.textContent = 'Salva confezione ›';
      }
    };
  }

  function renderDone() {
    root.innerHTML = `
      <header class="topbar">
        <button class="back-btn" onclick="location.hash='#/'">‹</button>
        <h1>Confezione salvata</h1>
      </header>
      <div class="content">
        <div class="card" style="text-align:center">
          <div style="font-size:36px">✅</div>
          <div style="font-size:20px;font-weight:800;margin:6px 0">${esc(createdConf.ID_Confezione)}</div>
          <div class="hint">${esc(chosenSubst.Nome)} · ${fmtNum(createdConf.Quantita_iniziale)} ${esc(createdConf.Unita)}</div>
        </div>
        <button id="btn-print-now" class="btn pri">🏷 Genera / Stampa etichetta ora</button>
        <button id="btn-queue" class="btn ghost">Aggiungi alla coda etichette</button>
        <a href="#/c/${esc(createdConf.ID_Confezione)}" class="btn ghost">Apri scheda confezione</a>
        <button id="btn-another" class="btn ghost">+ Nuovo reagente</button>
      </div>
    `;
    root.querySelector('#btn-print-now').onclick = () => {
      addToLabelQueue(createdConf.ID_Confezione);
      location.hash = `#/etichette?focus=${encodeURIComponent(createdConf.ID_Confezione)}`;
    };
    root.querySelector('#btn-queue').onclick = () => {
      addToLabelQueue(createdConf.ID_Confezione);
      toast('Aggiunta alla coda etichette', 'ok');
    };
    root.querySelector('#btn-another').onclick = () => {
      step = 1;
      searchResult = null;
      chosenSubst = null;
      createdConf = null;
      userQuery = '';
      render();
    };
  }

  render();
}
