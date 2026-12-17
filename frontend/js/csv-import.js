// frontend/js/csv-import.js

export function parseReagentCsv(text) {
  const clean = text.replace(/^\uFEFF/, '').trim();
  const lines = clean.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (!lines.length) return [];

  const delimiter = lines[0].includes(';') ? ';' : ',';
  const splitRow = (line) =>
    line.split(delimiter).map((cell) => cell.trim().replace(/^"|"$/g, ''));

  const headers = splitRow(lines[0]).map((h) => h.toLowerCase());
  const casIdx = headers.findIndex((h) => h.includes('cas'));
  const qtyIdx = headers.findIndex((h) => h.includes('quant') || h === 'qty' || h === 'qta');
  const srcIdx = headers.findIndex((h) =>
    h.includes('source') || h.includes('azienda') || h.includes('produtt') || h.includes('proven')
  );
  const unitIdx = headers.findIndex((h) => h.includes('unit') || h === 'um');

  const hasHeader = casIdx !== -1 || qtyIdx !== -1 || srcIdx !== -1 || unitIdx !== -1;
  const start = hasHeader ? 1 : 0;

  const rows = [];
  for (let i = start; i < lines.length; i++) {
    const cols = splitRow(lines[i]);
    const cas = (cols[hasHeader && casIdx !== -1 ? casIdx : 0] || '').replace(/\s+/g, '');

    const rawQty = (cols[hasHeader && qtyIdx !== -1 ? qtyIdx : 1] || '').trim();
    const unitMatch = rawQty.match(/(kg|mg|ml|l|g|pz)\s*$/i);
    const numPart = rawQty.replace(/(kg|mg|ml|l|g|pz)\s*$/i, '').replace(',', '.').trim();
    const parsedQty = numPart === '' ? NaN : parseFloat(numPart);
    const quantita = Number.isNaN(parsedQty) ? 0 : parsedQty;

    const source = (hasHeader ? (srcIdx !== -1 ? cols[srcIdx] : '') : (cols[2] || '')).trim();
    const explicitUnit = (hasHeader ? (unitIdx !== -1 ? cols[unitIdx] : '') : (cols[3] || '')).trim();
    const unita = explicitUnit || (unitMatch ? unitMatch[1] : 'g');

    if (!cas && !source && numPart === '') continue;

    rows.push({
      cas,
      quantita,
      source,
      unita: unita || 'g',
    });
  }

  return rows;
}

export async function importCsvRowsInBatches(apiUrl, token, rows, batchSize = 5, onProgress = null) {
  const allResults = [];

  for (let i = 0; i < rows.length; i += batchSize) {
    const chunk = rows.slice(i, i + batchSize);
    const res = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        token,
        action: 'importCsvBatch',
        params: { items: chunk },
      }),
    });

    const data = await res.json();
    if (!res.ok || !data || data.ok === false) {
      throw new Error((data && data.error && data.error.message) || 'Errore durante l’importazione CSV.');
    }

    if (Array.isArray(data.data && data.data.results)) {
      allResults.push(...data.data.results);
    }

    if (typeof onProgress === 'function') {
      onProgress(Math.min(i + chunk.length, rows.length), rows.length);
    }
  }

  return allResults;
}
