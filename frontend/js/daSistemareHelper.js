// daSistemareHelper.js - Compute items needing attention from cached data.
export function computeIssues(data, config) {
  const sostanze = data.sostanze || [];
  const confezioni = data.confezioni || [];
  const sdsYears = Number(config.sdsAnniAvviso || 3);
  const expDays = Number(config.giorniAvvisoScadenza || 60);

  const activeConfs = confezioni.filter((c) => c.Stato !== 'ESAURITO' && c.Stato !== 'SMALTITO');
  const activeSubstIds = new Set(activeConfs.map((c) => c.ID_Sostanza));

  const densityPending = sostanze.filter(
    (s) => s.Densita_stato === 'DA_CONFERMARE' && activeSubstIds.has(s.ID_Sostanza)
  );
  const enrichmentIssues = sostanze.filter((s) =>
    ['IN_ATTESA', 'ERRORE', 'NON_TROVATO', 'PARZIALE'].includes(s.Stato_arricchimento)
  );

  const now = new Date();
  const sdsCutoff = new Date(now);
  sdsCutoff.setFullYear(sdsCutoff.getFullYear() - sdsYears);
  const expCutoff = new Date(now);
  expCutoff.setDate(expCutoff.getDate() + expDays);

  const missingSds = [];
  const oldSds = [];
  const expiring = [];
  const lowStock = [];

  for (const c of activeConfs) {
    if (!c.SDS_file_id && !c.SDS_url) {
      missingSds.push(c);
    } else if (c.SDS_revisione) {
      const rev = new Date(c.SDS_revisione);
      if (!isNaN(rev) && rev < sdsCutoff) oldSds.push(c);
    }

    if (c.Data_scadenza) {
      const exp = new Date(c.Data_scadenza);
      if (!isNaN(exp) && exp <= expCutoff) expiring.push(c);
    }

    if (c.Soglia_minima !== '' && c.Soglia_minima !== null && c.Soglia_minima !== undefined) {
      if (Number(c.Quantita_residua) <= Number(c.Soglia_minima)) {
        lowStock.push(c);
      }
    }
  }

  const total =
    densityPending.length +
    enrichmentIssues.length +
    missingSds.length +
    oldSds.length +
    expiring.length +
    lowStock.length;

  return {
    total,
    densityPending,
    enrichmentIssues,
    missingSds,
    oldSds,
    expiring,
    lowStock,
  };
}
