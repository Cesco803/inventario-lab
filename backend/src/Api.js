// Api.js - Action implementations.

function makeApiError_(code, message) {
  var err = new Error(message || code);
  err.apiCode = code;
  return err;
}

function withWriteLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) {
    throw makeApiError_('LOCK_TIMEOUT', 'Il sistema è occupato, riprova tra qualche secondo.');
  }
  try {
    return fn();
  } finally {
    lock.releaseLock();
  }
}

function filterActiveRows_(rows) {
  return rows
    .filter(function (r) {
      return r.Eliminato !== true && r.Eliminato !== 'TRUE' && r.Eliminato !== 'true';
    })
    .map(stripInternalFields);
}

function apiPing_() {
  var meta = getMetaMap();
  return {
    version: APP_VERSION,
    schemaVersion: Number(meta.schema_version || SCHEMA_VERSION),
  };
}

function apiGetAll_() {
  var sostanze = filterActiveRows_(readSheetData('Sostanze').rows);
  var confezioni = filterActiveRows_(readSheetData('Confezioni').rows);
  var produttori = readSheetData('Produttori').rows.map(stripInternalFields);
  var posizioni = readSheetData('Posizioni').rows.map(stripInternalFields);
  var meta = getMetaMap();
  return {
    sostanze: sostanze,
    confezioni: confezioni,
    produttori: produttori,
    posizioni: posizioni,
    meta: meta,
  };
}

function apiUpsertProduttore_(params) {
  var nome = params && params.Nome ? String(params.Nome).trim() : '';
  if (!nome) {
    throw makeApiError_('BAD_REQUEST', 'Il nome del produttore è obbligatorio.');
  }
  return withWriteLock_(function () {
    var data = readSheetData('Produttori');
    var existing = null;
    for (var i = 0; i < data.rows.length; i++) {
      if (String(data.rows[i].Nome).trim().toLowerCase() === nome.toLowerCase()) {
        existing = data.rows[i];
        break;
      }
    }
    var record = {
      Nome: nome,
      Alias: params.Alias !== undefined ? String(params.Alias) : (existing ? existing.Alias : ''),
      Template_SDS: params.Template_SDS !== undefined ? String(params.Template_SDS) : (existing ? existing.Template_SDS : ''),
      Template_prodotto: params.Template_prodotto !== undefined ? String(params.Template_prodotto) : (existing ? existing.Template_prodotto : ''),
      Verificato: params.Verificato !== undefined ? Boolean(params.Verificato) : (existing ? Boolean(existing.Verificato) : false),
      Note: params.Note !== undefined ? String(params.Note) : (existing ? existing.Note : ''),
    };
    var saved;
    if (existing) {
      saved = updateRowObject(data.sheet, data.headers, existing._rowIndex, record);
      writeLog('upsertProduttore', 'Produttori', nome, { updated: true });
    } else {
      saved = appendRowObject('Produttori', record);
      writeLog('upsertProduttore', 'Produttori', nome, { created: true });
    }
    return saved;
  });
}

function apiUpsertPosizione_(params) {
  var nome = params && params.Nome ? String(params.Nome).trim() : '';
  if (!nome) {
    throw makeApiError_('BAD_REQUEST', 'Il nome della posizione è obbligatorio.');
  }
  return withWriteLock_(function () {
    var data = readSheetData('Posizioni');
    var existing = null;
    for (var i = 0; i < data.rows.length; i++) {
      if (String(data.rows[i].Nome).trim().toLowerCase() === nome.toLowerCase()) {
        existing = data.rows[i];
        break;
      }
    }
    var record = {
      Nome: nome,
      Descrizione: params.Descrizione !== undefined ? String(params.Descrizione) : (existing ? existing.Descrizione : ''),
      Note: params.Note !== undefined ? String(params.Note) : (existing ? existing.Note : ''),
    };
    var saved;
    if (existing) {
      saved = updateRowObject(data.sheet, data.headers, existing._rowIndex, record);
      writeLog('upsertPosizione', 'Posizioni', nome, { updated: true });
    } else {
      saved = appendRowObject('Posizioni', record);
      writeLog('upsertPosizione', 'Posizioni', nome, { created: true });
    }
    return saved;
  });
}

function findExistingSostanzaId_(cid, casList) {
  var rows = filterActiveRows_(readSheetData('Sostanze').rows);
  var casSet = {};
  for (var i = 0; i < casList.length; i++) {
    casSet[casList[i].cas] = true;
  }
  for (var r = 0; r < rows.length; r++) {
    var s = rows[r];
    if (cid && Number(s.CID) === Number(cid)) return s.ID_Sostanza;
    if (s.CAS && casSet[String(s.CAS).trim()]) return s.ID_Sostanza;
  }
  return null;
}

function apiSearchCompound_(params) {
  var query = params && params.query ? String(params.query).trim() : '';
  if (!query) {
    throw makeApiError_('BAD_REQUEST', 'Inserisci un nome o un numero CAS.');
  }

  var isCasPattern = CAS_REGEX.test(query);
  if (isCasPattern) {
    if (!isValidCas(query)) {
      throw makeApiError_('CAS_INVALID', 'Il CAS inserito non è valido: controlla le cifre.');
    }
  }

  var tried = [];
  var cids = [];
  var queryType = isCasPattern ? 'cas' : 'name';

  if (isCasPattern) {
    tried.push(query);
    cids = pubchemSearchCids_(query, false, true);
  } else {
    var translated = translateItalianName(query);
    var attempts = [
      { q: query, word: false },
    ];
    if (translated && translated.toLowerCase() !== query.toLowerCase()) {
      attempts.push({ q: translated, word: false });
    }
    attempts.push({ q: query, word: true });
    if (translated && translated.toLowerCase() !== query.toLowerCase()) {
      attempts.push({ q: translated, word: true });
    }

    for (var i = 0; i < attempts.length; i++) {
      var att = attempts[i];
      if (!att.word && tried.indexOf(att.q) === -1) tried.push(att.q);
      cids = pubchemSearchCids_(att.q, att.word, false);
      if (cids.length > 0) break;
    }
  }

  if (cids.length === 0) {
    return {
      queryType: queryType,
      tried: tried,
      candidates: [],
      message: 'Nessun composto trovato. Prova con il nome inglese o con il CAS, oppure inserisci la sostanza manualmente.',
    };
  }

  var topCids = cids.slice(0, 5);
  var props = pubchemGetProperties_(topCids);
  var synMap = pubchemGetSynonyms_(topCids);

  var propByCid = {};
  for (var p = 0; p < props.length; p++) {
    propByCid[props[p].CID] = props[p];
  }

  var candidates = topCids.map(function (cid) {
    var pr = propByCid[cid] || {};
    var syns = synMap[cid] || [];
    var casList = extractCasList(syns, isCasPattern ? query : null);
    return {
      cid: cid,
      title: pr.Title || ('CID ' + cid),
      iupac: pr.IUPACName || '',
      formula: pr.MolecularFormula || '',
      mw: pr.MolecularWeight ? Number(pr.MolecularWeight) : null,
      casList: casList,
      imageUrl: 'https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/' + cid + '/PNG?image_size=300x300',
      existingSostanzaId: findExistingSostanzaId_(cid, casList),
    };
  });

  return {
    queryType: queryType,
    tried: tried,
    candidates: candidates,
  };
}

function applyEnrichmentToRecord_(record, cid, preferredCas) {
  var data = pubchemGetEnrichmentData_(cid);
  var hasPropError = !data.properties || data.properties._error;
  var props = (data.properties && data.properties.PropertyTable && data.properties.PropertyTable.Properties && data.properties.PropertyTable.Properties[0]) || {};

  if (props.Title) record.Nome_PubChem = props.Title;
  if (props.IUPACName) record.Nome_IUPAC = props.IUPACName;
  if (props.MolecularFormula) record.Formula = props.MolecularFormula;
  if (props.MolecularWeight) record.Massa_molare_g_mol = Number(props.MolecularWeight);
  record.SMILES = props.SMILES || props.ConnectivitySMILES || props.IsomericSMILES || props.CanonicalSMILES || '';
  if (props.InChIKey) record.InChIKey = props.InChIKey;
  record.Link_PubChem = 'https://pubchem.ncbi.nlm.nih.gov/compound/' + cid;

  var syns = (data.synonyms && data.synonyms.InformationList && data.synonyms.InformationList.Information && data.synonyms.InformationList.Information[0])
    ? (data.synonyms.InformationList.Information[0].Synonym || [])
    : [];
  var pvCas = data.cas && !data.cas._error ? parseCasFromPugView(data.cas) : null;
  var casList = extractCasList(syns, preferredCas || pvCas);
  if (!record.CAS && casList.length > 0) {
    record.CAS = casList[0].cas;
  }
  var alts = casList.filter(function (c) { return c.cas !== record.CAS; }).map(function (c) { return c.cas; });
  record.CAS_alternativi = alts.join('; ');

  // Density (never auto-confirmed)
  if (data.density && !data.density._error) {
    var dens = parseDensity(data.density);
    if (dens.chosen !== null) {
      record.Densita_g_mL = dens.chosen;
      record.Densita_stato = 'DA_CONFERMARE';
      record.Densita_candidati = JSON.stringify(dens.candidates);
    } else {
      record.
