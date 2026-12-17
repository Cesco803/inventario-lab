// sdsLinks.js - Build manufacturer SDS / product search links.
export function buildSdsLinks(conf, subst, produttori) {
  const prodName = conf.Produttore || '';
  const prod = (produttori || []).find((p) => p.Nome.toLowerCase() === prodName.toLowerCase());
  const vars = {
    codice: encodeURIComponent(conf.Codice_prodotto || ''),
    cas: encodeURIComponent(subst?.CAS || ''),
    marchio: encodeURIComponent(prodName.toLowerCase()),
    lotto: encodeURIComponent(conf.Lotto || ''),
  };

  const replaceVars = (tpl) =>
    tpl
      .replace(/\{codice\}/g, vars.codice)
      .replace(/\{cas\}/g, vars.cas)
      .replace(/\{marchio\}/g, vars.marchio)
      .replace(/\{lotto\}/g, vars.lotto);

  let primaryUrl = '';
  let primaryLabel = 'Cerca SDS del produttore';

  if (prod && prod.Template_SDS && conf.Codice_prodotto) {
    primaryUrl = replaceVars(prod.Template_SDS);
    primaryLabel = `Apri SDS ${prodName}`;
  } else if (prod && prod.Template_prodotto && conf.Codice_prodotto) {
    primaryUrl = replaceVars(prod.Template_prodotto);
    primaryLabel = `Pagina prodotto ${prodName}`;
  } else {
    const qParts = [prodName, conf.Codice_prodotto || subst?.CAS || subst?.Nome || '', 'SDS', 'pdf']
      .filter(Boolean)
      .join(' ');
    primaryUrl = `https://www.google.com/search?q=${encodeURIComponent(qParts)}`;
  }

  const pubchemUrl = subst?.CID
    ? `https://pubchem.ncbi.nlm.nih.gov/compound/${subst.CID}#section=Safety-and-Hazards`
    : '';

  return { primaryUrl, primaryLabel, pubchemUrl };
}
