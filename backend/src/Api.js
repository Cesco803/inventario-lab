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
