// ui.js - Small DOM helpers, toast, modals, GHS icons.
export function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function toast(msg, type = '') {
  const root = document.getElementById('toast-root');
  const div = document.createElement('div');
  div.className = 'toast ' + type;
  div.textContent = msg;
  root.appendChild(div);
  setTimeout(() => div.remove(), 3500);
}

export function showModal(html) {
  const root = document.getElementById('modal-root');
  root.innerHTML = `<div class="modal-box">${html}</div>`;
  root.classList.remove('hidden');
  root.onclick = (e) => {
    if (e.target === root) closeModal();
  };
  return root.querySelector('.modal-box');
}

export function closeModal() {
  const root = document.getElementById('modal-root');
  root.classList.add('hidden');
  root.innerHTML = '';
}

export function renderGhsIcons(codesStr, large = false) {
  if (!codesStr) return '';
  const codes = String(codesStr)
    .split(',')
    .map((s) => s.trim())
    .filter((s) => /^GHS0[1-9]$/.test(s));
  if (!codes.length) return '';
  return `<div class="ghs-row">${codes
    .map((c) => `<img class="ghs-ico ${large ? 'lg' : ''}" src="ghs/${c}.svg" alt="${c}" title="${c}">`)
    .join('')}</div>`;
}

export function statusPill(conf) {
  if (conf.Soglia_minima && Number(conf.Quantita_residua) <= Number(conf.Soglia_minima)) {
    return '<span class="pill bad">Sotto soglia</span>';
  }
  if (conf.Stato === 'APERTO') return '<span class="pill ok">Aperto</span>';
  if (conf.Stato === 'SIGILLATO') return '<span class="pill info">Sigillato</span>';
  if (conf.Stato === 'ESAURITO') return '<span class="pill warn">Esaurito</span>';
  if (conf.Stato === 'SMALTITO') return '<span class="pill bad">Smaltito</span>';
  return `<span class="pill info">${esc(conf.Stato)}</span>`;
}
