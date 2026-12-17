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
      record.Densita_stato = 'ASSENTE';
      record.Densita_candidati = JSON.stringify(dens.candidates);
    }
  } else if (!data.density) {
    record.Densita_stato = 'ASSENTE';
    record.Densita_candidati = '[]';
  }

  // Temperatures
  var melt = (data.meltingPoint && !data.meltingPoint._error) ? parseTemperature(data.meltingPoint, 'Melting Point') : { valueC: null, raw: [] };
  var boil = (data.boilingPoint && !data.boilingPoint._error) ? parseTemperature(data.boilingPoint, 'Boiling Point') : { valueC: null, raw: [] };
  var flash = (data.flashPoint && !data.flashPoint._error) ? parseTemperature(data.flashPoint, 'Flash Point') : { valueC: null, raw: [] };

  if (melt.valueC !== null) record.T_fusione_C = melt.valueC;
  if (boil.valueC !== null) record.T_ebollizione_C = boil.valueC;
  if (flash.valueC !== null) record.Punto_infiammabilita_C = flash.valueC;
  record.Proprieta_raw = JSON.stringify({
    melting: melt.raw,
    boiling: boil.raw,
    flash: flash.raw,
  });

  // GHS
  var hasGhsError = data.ghs && data.ghs._error;
  if (data.ghs && !hasGhsError) {
    var ghs = parseGhs(data.ghs);
    record.GHS_pittogrammi = ghs.pictograms.join(',');
    record.GHS_avvertenza = ghs.signal;
    record.Frasi_H = ghs.hCodes.join(',');
    record.Frasi_P = ghs.pCodes.join(',');
    record.GHS_fonte = ghs.source;
  } else if (!data.ghs) {
    record.GHS_pittogrammi = '';
    record.GHS_avvertenza = '';
    record.Frasi_H = '';
    record.Frasi_P = '';
    record.GHS_fonte = '';
  }

  record.Data_arricchimento = nowIso();
  if (hasPropError && hasGhsError) {
    record.Stato_arricchimento = 'ERRORE';
    record.Errore = 'Errore PubChem durante il recupero dati';
  } else if (hasPropError || hasGhsError) {
    record.Stato_arricchimento = 'PARZIALE';
    record.Errore = '';
  } else {
    record.Stato_arricchimento = 'OK';
    record.Errore = '';
  }
}

function reenrichSostanzaById_(id) {
  var data = readSheetData('Sostanze');
  var rowObj = null;
  for (var i = 0; i < data.rows.length; i++) {
    if (data.rows[i].ID_Sostanza === id) {
      rowObj = data.rows[i];
      break;
    }
  }
  if (!rowObj) throw makeApiError_('NOT_FOUND', 'Sostanza non trovata: ' + id);
  if (!rowObj.CID) throw makeApiError_('BAD_REQUEST', 'Sostanza manuale senza CID PubChem.');

  rowObj.Tentativi_arricchimento = Number(rowObj.Tentativi_arricchimento || 0) + 1;
  try {
    applyEnrichmentToRecord_(rowObj, rowObj.CID, rowObj.CAS);
  } catch (e) {
    rowObj.Stato_arricchimento = 'ERRORE';
    rowObj.Errore = e.message;
  }
  rowObj.Modificato_il = nowIso();

  return withWriteLock_(function () {
    var fresh = readSheetData('Sostanze');
    for (var j = 0; j < fresh.rows.length; j++) {
      if (fresh.rows[j].ID_Sostanza === id) {
        var saved = updateRowObject(fresh.sheet, fresh.headers, fresh.rows[j]._rowIndex, rowObj);
        writeLog('reenrichSostanza', 'Sostanze', id, { stato: saved.Stato_arricchimento });
        return saved;
      }
    }
    throw makeApiError_('NOT_FOUND', 'Sostanza non trovata: ' + id);
  });
}

function apiCreateSostanza_(params) {
  var isManual = Boolean(params && params.manual);
  var nome = params && params.Nome ? String(params.Nome).trim() : (params && params.nome ? String(params.nome).trim() : '');
  if (!nome) {
    throw makeApiError_('BAD_REQUEST', 'Il nome della sostanza è obbligatorio.');
  }

  var cas = params.CAS || params.cas || '';
  if (cas && !isValidCas(String(cas).trim())) {
    throw makeApiError_('CAS_INVALID', 'Il CAS inserito non è valido.');
  }

  var now = nowIso();
  var record = withWriteLock_(function () {
    var id = nextId('S');
    var obj = {
      ID_Sostanza: id,
      Nome: nome,
      Nome_PubChem: params.Nome_PubChem || '',
      Nome_IUPAC: params.Nome_IUPAC || '',
      CAS: cas ? String(cas).trim() : '',
      CAS_alternativi: params.CAS_alternativi || '',
      CID: isManual ? '' : (params.cid || params.CID || ''),
      Formula: params.Formula || '',
      Massa_molare_g_mol: params.Massa_molare_g_mol !== undefined && params.Massa_molare_g_mol !== '' ? Number(params.Massa_molare_g_mol) : '',
      SMILES: params.SMILES || '',
      InChIKey: params.InChIKey || '',
      Densita_g_mL: params.Densita_g_mL !== undefined && params.Densita_g_mL !== '' ? Number(params.Densita_g_mL) : '',
      Densita_stato: isManual ? (params.Densita_g_mL ? 'MANUALE' : 'ASSENTE') : 'ASSENTE',
      Densita_candidati: '[]',
      T_fusione_C: params.T_fusione_C !== undefined && params.T_fusione_C !== '' ? Number(params.T_fusione_C) : '',
      T_ebollizione_C: params.T_ebollizione_C !== undefined && params.T_ebollizione_C !== '' ? Number(params.T_ebollizione_C) : '',
      Punto_infiammabilita_C: params.Punto_infiammabilita_C !== undefined && params.Punto_infiammabilita_C !== '' ? Number(params.Punto_infiammabilita_C) : '',
      Proprieta_raw: '',
      GHS_pittogrammi: params.GHS_pittogrammi || '',
      GHS_avvertenza: params.GHS_avvertenza || '',
      Frasi_H: params.Frasi_H || '',
      Frasi_P: params.Frasi_P || '',
      GHS_fonte: isManual ? 'Manuale' : '',
      Link_PubChem: '',
      Stato_arricchimento: isManual ? 'MANUALE' : 'IN_ATTESA',
      Tentativi_arricchimento: 0,
      Errore: '',
      Data_arricchimento: '',
      Note: params.Note || '',
      Creato_il: now,
      Modificato_il: now,
      Eliminato: false,
    };
    var saved = appendRowObject('Sostanze', obj);
    writeLog('createSostanza', 'Sostanze', id, { nome: nome, manual: isManual, cid: obj.CID });
    return saved;
  });

  if (!isManual && record.CID) {
    return reenrichSostanzaById_(record.ID_Sostanza);
  }
  return record;
}

function apiUpdateSostanza_(params) {
  var id = params && params.id ? String(params.id).trim() : '';
  var patch = (params && params.patch) || {};
  if (!id) throw makeApiError_('BAD_REQUEST', 'ID_Sostanza mancante.');

  var editable = [
    'Nome', 'CAS', 'Formula', 'Massa_molare_g_mol', 'Densita_g_mL', 'Densita_stato',
    'T_fusione_C', 'T_ebollizione_C', 'Punto_infiammabilita_C',
    'GHS_pittogrammi', 'GHS_avvertenza', 'Frasi_H', 'Frasi_P', 'Note',
  ];

  if (patch.CAS && !isValidCas(String(patch.CAS).trim())) {
    throw makeApiError_('CAS_INVALID', 'Il CAS inserito non è valido.');
  }
  if (patch.Densita_stato && ENUMS.Densita_stato.indexOf(patch.Densita_stato) === -1) {
    throw makeApiError_('BAD_REQUEST', 'Stato densità non valido.');
  }

  return withWriteLock_(function () {
    var data = readSheetData('Sostanze');
    var rowObj = null;
    for (var i = 0; i < data.rows.length; i++) {
      if (data.rows[i].ID_Sostanza === id && data.rows[i].Eliminato !== true && data.rows[i].Eliminato !== 'TRUE') {
        rowObj = data.rows[i];
        break;
      }
    }
    if (!rowObj) throw makeApiError_('NOT_FOUND', 'Sostanza non trovata: ' + id);

    var diff = {};
    for (var k = 0; k < editable.length; k++) {
      var field = editable[k];
      if (patch.hasOwnProperty(field)) {
        diff[field] = [rowObj[field], patch[field]];
        rowObj[field] = patch[field];
      }
    }
    rowObj.Modificato_il = nowIso();
    var saved = updateRowObject(data.sheet, data.headers, rowObj._rowIndex, rowObj);
    writeLog('updateSostanza', 'Sostanze', id, diff);
    return saved;
  });
}

function apiDeleteSostanza_(params) {
  var id = params && params.id ? String(params.id).trim() : '';
  if (!id) throw makeApiError_('BAD_REQUEST', 'ID_Sostanza mancante.');

  return withWriteLock_(function () {
    var confs = filterActiveRows_(readSheetData('Confezioni').rows);
    var hasActive = confs.some(function (c) { return c.ID_Sostanza === id; });
    if (hasActive) {
      throw makeApiError_('BAD_REQUEST', 'Impossibile eliminare: esistono confezioni collegate a questa sostanza.');
    }

    var data = readSheetData('Sostanze');
    for (var i = 0; i < data.rows.length; i++) {
      if (data.rows[i].ID_Sostanza === id) {
        data.rows[i].Eliminato = true;
        data.rows[i].Modificato_il = nowIso();
        updateRowObject(data.sheet, data.headers, data.rows[i]._rowIndex, data.rows[i]);
        writeLog('deleteSostanza', 'Sostanze', id, { Eliminato: [false, true] });
        return { id: id };
      }
    }
    throw makeApiError_('NOT_FOUND', 'Sostanza non trovata: ' + id);
  });
}

function apiCreateConfezione_(params) {
  if (!params || !params.ID_Sostanza) {
    throw makeApiError_('BAD_REQUEST', 'ID_Sostanza obbligatorio.');
  }
  var unita = params.Unita || 'g';
  if (ENUMS.Unita.indexOf(unita) === -1) {
    throw makeApiError_('BAD_REQUEST', 'Unità non valida: ' + unita);
  }
  var statoFisico = params.Stato_fisico || 'ALTRO';
  if (ENUMS.Stato_fisico.indexOf(statoFisico) === -1) {
    throw makeApiError_('BAD_REQUEST', 'Stato fisico non valido.');
  }
  var stato = params.Stato || 'SIGILLATO';
  if (ENUMS.Stato_confezione.indexOf(stato) === -1) {
    throw makeApiError_('BAD_REQUEST', 'Stato confezione non valido.');
  }
  var qInit = Number(params.Quantita_iniziale);
  if (isNaN(qInit) || qInit < 0) {
    throw makeApiError_('BAD_REQUEST', 'Quantità iniziale non valida.');
  }
  var qRes = params.Quantita_residua !== undefined && params.Quantita_residua !== '' ? Number(params.Quantita_residua) : qInit;
  if (isNaN(qRes) || qRes < 0) {
    throw makeApiError_('BAD_REQUEST', 'Quantità residua non valida.');
  }

  var now = nowIso();
  return withWriteLock_(function () {
    var id = nextId('C');
    var obj = {
      ID_Confezione: id,
      ID_Sostanza: String(params.ID_Sostanza).trim(),
      Produttore: params.Produttore || '',
      Codice_prodotto: params.Codice_prodotto || '',
      Lotto: params.Lotto || '',
      Grado_purezza: params.Grado_purezza || '',
      Concentrazione: params.Concentrazione || '',
      Stato_fisico: statoFisico,
      Densita_confezione_g_mL: params.Densita_confezione_g_mL !== undefined && params.Densita_confezione_g_mL !== '' ? Number(params.Densita_confezione_g_mL) : '',
      Quantita_iniziale: qInit,
      Quantita_residua: qRes,
      Unita: unita,
      Soglia_minima: params.Soglia_minima !== undefined && params.Soglia_minima !== '' ? Number(params.Soglia_minima) : '',
      Posizione: params.Posizione || '',
      Data_arrivo: params.Data_arrivo || '',
      Data_apertura: params.Data_apertura || '',
      Data_scadenza: params.Data_scadenza || '',
      Stato: stato,
      SDS_file_id: params.SDS_file_id || '',
      SDS_url: params.SDS_url || '',
      SDS_revisione: params.SDS_revisione || '',
      SDS_lingua: params.SDS_lingua || 'it',
      Note: params.Note || '',
      Creato_il: now,
      Modificato_il: now,
      Eliminato: false,
    };
    var saved = appendRowObject('Confezioni', obj);
    writeLog('createConfezione', 'Confezioni', id, { ID_Sostanza: obj.ID_Sostanza, Produttore: obj.Produttore });
    return saved;
  });
}

function apiUpdateConfezione_(params) {
  var id = params && params.id ? String(params.id).trim() : '';
  var patch = (params && params.patch) || {};
  if (!id) throw makeApiError_('BAD_REQUEST', 'ID_Confezione mancante.');

  var editable = [
    'Produttore', 'Codice_prodotto', 'Lotto', 'Grado_purezza', 'Concentrazione',
    'Stato_fisico', 'Densita_confezione_g_mL', 'Quantita_iniziale', 'Quantita_residua',
    'Unita', 'Soglia_minima', 'Posizione', 'Data_arrivo', 'Data_apertura',
    'Data_scadenza', 'Stato', 'SDS_revisione', 'SDS_lingua', 'Note',
  ];

  return withWriteLock_(function () {
    var data = readSheetData('Confezioni');
    var rowObj = null;
    for (var i = 0; i < data.rows.length; i++) {
      if (data.rows[i].ID_Confezione === id && data.rows[i].Eliminato !== true && data.rows[i].Eliminato !== 'TRUE') {
        rowObj = data.rows[i];
        break;
      }
    }
    if (!rowObj) throw makeApiError_('NOT_FOUND', 'Confezione non trovata: ' + id);

    var diff = {};
    for (var k = 0; k < editable.length; k++) {
      var f = editable[k];
      if (patch.hasOwnProperty(f)) {
        diff[f] = [rowObj[f], patch[f]];
        rowObj[f] = patch[f];
      }
    }
    rowObj.Modificato_il = nowIso();
    var saved = updateRowObject(data.sheet, data.headers, rowObj._rowIndex, rowObj);
    writeLog('updateConfezione', 'Confezioni', id, diff);
    return saved;
  });
}

function apiSetQuantita_(params) {
  var id = params && params.id ? String(params.id).trim() : '';
  var mode = params && params.mode ? params.mode : 'set';
  var value = Number(params && params.value);
  if (!id || isNaN(value)) {
    throw makeApiError_('BAD_REQUEST', 'Parametri non validi per la quantità.');
  }

  return withWriteLock_(function () {
    var data = readSheetData('Confezioni');
    var rowObj = null;
    for (var i = 0; i < data.rows.length; i++) {
      if (data.rows[i].ID_Confezione === id && data.rows[i].Eliminato !== true && data.rows[i].Eliminato !== 'TRUE') {
        rowObj = data.rows[i];
        break;
      }
    }
    if (!rowObj) throw makeApiError_('NOT_FOUND', 'Confezione non trovata: ' + id);

    var current = Number(rowObj.Quantita_residua || 0);
    var nextVal = mode === 'delta' ? (current + value) : value;
    nextVal = Math.round(nextVal * 10000) / 10000;
    if (nextVal < 0) {
      throw makeApiError_('BAD_REQUEST', 'La quantità residua non può diventare negativa.');
    }

    var diff = { Quantita_residua: [current, nextVal] };
    rowObj.Quantita_residua = nextVal;
    if (rowObj.Stato === 'SIGILLATO' && nextVal < Number(rowObj.Quantita_iniziale || 0)) {
      rowObj.Stato = 'APERTO';
      if (!rowObj.Data_apertura) {
        rowObj.Data_apertura = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
      }
    }
    rowObj.Modificato_il = nowIso();
    var saved = updateRowObject(data.sheet, data.headers, rowObj._rowIndex, rowObj);
    writeLog('setQuantita', 'Confezioni', id, diff);
    if (nextVal === 0) {
      saved.suggestEsaurito = true;
    }
    return saved;
  });
}

function apiDeleteConfezione_(params) {
  var id = params && params.id ? String(params.id).trim() : '';
  if (!id) throw makeApiError_('BAD_REQUEST', 'ID_Confezione mancante.');

  return withWriteLock_(function () {
    var data = readSheetData('Confezioni');
    for (var i = 0; i < data.rows.length; i++) {
      if (data.rows[i].ID_Confezione === id) {
        data.rows[i].Eliminato = true;
        data.rows[i].Modificato_il = nowIso();
        updateRowObject(data.sheet, data.headers, data.rows[i]._rowIndex, data.rows[i]);
        writeLog('deleteConfezione', 'Confezioni', id, { Eliminato: [false, true] });
        return { id: id };
      }
    }
    throw makeApiError_('NOT_FOUND', 'Confezione non trovata: ' + id);
  });
}

function apiImportCsvBatch_(params) {
  var items = (params && Array.isArray(params.items)) ? params.items : [];
  if (!items.length) {
    throw makeApiError_('BAD_REQUEST', 'Nessuna riga da importare.');
  }

  var results = [];

  for (var i = 0; i < items.length; i++) {
    var raw = items[i] || {};
    var cas = String(raw.cas || '').trim();
    var qty = Number(raw.quantita);
    var source = String(raw.source || '').trim();
    var unita = String(raw.unita || 'g').trim();
    if (ENUMS.Unita.indexOf(unita) === -1) {
      unita = 'g';
    }

    if (!cas || !isValidCas(cas) || isNaN(qty) || qty < 0) {
      results.push({
        cas: cas,
        status: 'skipped',
        reason: 'CAS non valido o quantità errata'
      });
      continue;
    }

    try {
      var existingId = findExistingSostanzaId_(null, [{ cas: cas }]);
      var sostanzaId = existingId;
      var nomeSostanza = '';
      var isNewSostanza = false;

      if (!sostanzaId) {
        var cids = pubchemSearchCids_(cas, false, true);
        var cid = (cids && cids.length > 0) ? cids[0] : '';
        var now = nowIso();

        var newSost = {
          ID_Sostanza: '',
          Nome: cas,
          Nome_PubChem: '',
          Nome_IUPAC: '',
          CAS: cas,
          CAS_alternativi: '',
          CID: cid,
          Formula: '',
          Massa_molare_g_mol: '',
          SMILES: '',
          InChIKey: '',
          Densita_g_mL: '',
          Densita_stato: 'ASSENTE',
          Densita_candidati: '[]',
          T_fusione_C: '',
          T_ebollizione_C: '',
          Punto_infiammabilita_C: '',
          Proprieta_raw: '',
          GHS_pittogrammi: '',
          GHS_avvertenza: '',
          Frasi_H: '',
          Frasi_P: '',
          GHS_fonte: '',
          Link_PubChem: '',
          Stato_arricchimento: cid ? 'IN_ATTESA' : 'MANUALE',
          Tentativi_arricchimento: 0,
          Errore: '',
          Data_arricchimento: '',
          Note: 'Importato da CSV',
          Creato_il: now,
          Modificato_il: now,
          Eliminato: false,
        };

        if (cid) {
          newSost.Tentativi_arricchimento = 1;
          try {
            applyEnrichmentToRecord_(newSost, cid, cas);
            if (newSost.Nome_PubChem) newSost.Nome = newSost.Nome_PubChem;
          } catch (enrichErr) {
            newSost.Stato_arricchimento = 'ERRORE';
            newSost.Errore = enrichErr.message;
          }
        }

        sostanzaId = withWriteLock_(function () {
          var recheck = findExistingSostanzaId_(cid || null, [{ cas: cas }]);
          if (recheck) return recheck;
          newSost.ID_Sostanza = nextId('S');
          var saved = appendRowObject('Sostanze', newSost);
          writeLog('importCsvSostanza', 'Sostanze', saved.ID_Sostanza, { cas: cas, cid: cid });
          isNewSostanza = true;
          return saved.ID_Sostanza;
        });

        nomeSostanza = newSost.Nome;
      }

      var sdsUrlFromTemplate = '';
      if (source) {
        var prodData = readSheetData('Produttori');
        var foundProd = null;
        for (var p = 0; p < prodData.rows.length; p++) {
          if (String(prodData.rows[p].Nome).trim().toLowerCase() === source.toLowerCase()) {
            foundProd = prodData.rows[p];
            break;
          }
        }
        if (foundProd) {
          source = foundProd.Nome;
          if (foundProd.Template_SDS) {
            sdsUrlFromTemplate = String(foundProd.Template_SDS).replace(/\{CAS\}/gi, encodeURIComponent(cas));
          }
        } else {
          apiUpsertProduttore_({ Nome: source, Verificato: false, Note: 'Creato da import CSV' });
        }
      }

      var conf = apiCreateConfezione_({
        ID_Sostanza: sostanzaId,
        Produttore: source,
        Quantita_iniziale: qty,
        Quantita_residua: qty,
        Unita: unita,
        Stato_fisico: 'ALTRO',
        Stato: 'SIGILLATO',
        SDS_url: sdsUrlFromTemplate,
        Note: 'Importato da CSV'
      });

      results.push({
        cas: cas,
        status: 'ok',
        sostanzaId: sostanzaId,
        confezioneId: conf.ID_Confezione,
        nome: nomeSostanza,
        isNewSostanza: isNewSostanza,
        sdsUrl: sdsUrlFromTemplate
      });
    } catch (err) {
      results.push({
        cas: cas,
        status: 'error',
        reason: err.message
      });
    }
  }

  return { ok: true, results: results };
}
