// units.js - Italian decimal parsing/formatting, CAS validation, mass/volume/moles math.
export const CAS_REGEX = /^\d{2,7}-\d{2}-\d$/;

export function isValidCas(cas) {
  const s = String(cas || '').trim();
  if (!CAS_REGEX.test(s)) return false;
  const digits = s.replace(/-/g, '');
  const check = parseInt(digits[digits.length - 1], 10);
  let sum = 0;
  let w = 1;
  for (let i = digits.length - 2; i >= 0; i--) {
    sum += parseInt(digits[i], 10) * w++;
  }
  return (sum % 10) === check;
}

export function parseDecimal(val) {
  if (val === '' || val === null || val === undefined) return null;
  const n = Number(String(val).trim().replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export function fmtNum(val, decimals = 2) {
  if (val === '' || val === null || val === undefined || isNaN(Number(val))) return '—';
  return Number(val).toLocaleString('it-IT', { maximumFractionDigits: decimals });
}

export function toGrams(qty, unit, densityGmL) {
  const q = Number(qty);
  if (isNaN(q)) return null;
  if (unit === 'mg') return q / 1000;
  if (unit === 'g') return q;
  if (unit === 'kg') return q * 1000;
  if (!densityGmL || isNaN(Number(densityGmL))) return null;
  const d = Number(densityGmL);
  if (unit === 'mL') return q * d;
  if (unit === 'L') return q * 1000 * d;
  return null;
}

export function getEffectiveDensity(conf, subst) {
  if (conf && conf.Densita_confezione_g_mL) {
    return { value: Number(conf.Densita_confezione_g_mL), source: 'confezione' };
  }
  if (subst && subst.Densita_g_mL && (subst.Densita_stato === 'CONFERMATA' || subst.Densita_stato === 'MANUALE')) {
    return { value: Number(subst.Densita_g_mL), source: 'sostanza' };
  }
  return null;
}
