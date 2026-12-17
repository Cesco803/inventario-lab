// search.js - Client-side accent-insensitive search.
export function normalizeText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export function matchesSubstance(s, normQuery) {
  if (!normQuery) return true;
  const hay = [
    s.ID_Sostanza,
    s.Nome,
    s.Nome_PubChem,
    s.Nome_IUPAC,
    s.CAS,
    s.CAS_alternativi,
    s.Formula,
  ]
    .map(normalizeText)
    .join(' ');
  return hay.includes(normQuery);
}

export function matchesConfezione(c, normQuery) {
  if (!normQuery) return true;
  const hay = [
    c.ID_Confezione,
    c.Produttore,
    c.Codice_prodotto,
    c.Lotto,
    c.Posizione,
    c.Grado_purezza,
    c.Concentrazione,
  ]
    .map(normalizeText)
    .join(' ');
  return hay.includes(normQuery);
}
