// Repo.js - Sheet access by column name, ID generation, soft-delete, formula-injection guard, Log.

function getSpreadsheet() {
  var id = PropertiesService.getScriptProperties().getProperty(PROP_KEYS.SPREADSHEET_ID);
  if (!id) {
    throw new Error('SPREADSHEET_ID non configurato. Eseguire setup() prima.');
  }
  return SpreadsheetApp.openById(id);
}

function nowIso() {
  return Utilities.formatDate(new Date(), TIMEZONE, "yyyy-MM-dd'T'HH:mm:ssXXX");
}

function sanitizeFormula(val) {
  if (typeof val !== 'string' || val.length === 0) return val;
  var first = val.charAt(0);
  if (first === '=' || first === '+' || first === '-' || first === '@') {
    return "'" + val;
  }
  return val;
}

function readSheetData(sheetName) {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    throw new Error('Foglio mancante: ' + sheetName);
  }
  var values = sheet.getDataRange().getValues();
  if (values.length === 0) {
    return { sheet: sheet, headers: [], rows: [] };
  }
  var headers = values[0].map(function (h) { return String(h).trim(); });
  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var rowArr = values[r];
    var obj = { _rowIndex: r + 1 };
    var hasAny = false;
    for (var c = 0; c < headers.length; c++) {
      var key = headers[c];
      if (!key) continue;
      var v = rowArr[c];
      if (v !== '' && v !== null && v !== undefined) hasAny = true;
      obj[key] = v;
    }
    if (hasAny) rows.push(obj);
  }
  return { sheet: sheet, headers: headers, rows: rows };
}

function stripInternalFields(obj) {
  var out = {};
  var keys = Object.keys(obj);
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (k.charAt(0) !== '_') out[k] = obj[k];
  }
  return out;
}

function buildRowArray(headers, obj) {
  return headers.map(function (h) {
    var v = obj.hasOwnProperty(h) ? obj[h] : '';
    if (v === null || v === undefined) return '';
    if (typeof v === 'string') return sanitizeFormula(v);
    return v;
  });
}

function appendRowObject(sheetName, obj) {
  var ss = getSpreadsheet();
  var sheet = ss.getSheetByName(sheetName);
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(function (h) {
    return String(h).trim();
  });
  var row = buildRowArray(headers, obj);
  sheet.appendRow(row);
  return stripInternalFields(obj);
}

function updateRowObject(sheet, headers, rowIndex, obj) {
  var row = buildRowArray(headers, obj);
  sheet.getRange(rowIndex, 1, 1, headers.length).setValues([row]);
  return stripInternalFields(obj);
}

function nextId(prefix) {
  var metaKey = prefix === 'S' ? 'next_S' : 'next_C';
  var data = readSheetData('_Meta');
  var rowObj = null;
  for (var i = 0; i < data.rows.length; i++) {
    if (data.rows[i].Chiave === metaKey) {
      rowObj = data.rows[i];
      break;
    }
  }
  var current = rowObj ? parseInt(rowObj.Valore, 10) : 1;
  if (isNaN(current) || current < 1) current = 1;
  var id = prefix + ('00000' + current).slice(-5);
  var nextVal = String(current + 1);
  if (rowObj) {
    rowObj.Valore = nextVal;
    updateRowObject(data.sheet, data.headers, rowObj._rowIndex, rowObj);
  } else {
    appendRowObject('_Meta', { Chiave: metaKey, Valore: nextVal });
  }
  return id;
}

function writeLog(azione, entita, id, dettagli) {
  appendRowObject('Log', {
    Timestamp: nowIso(),
    Azione: azione,
    Entita: entita,
    ID: id || '',
    Dettagli_JSON: dettagli ? JSON.stringify(dettagli) : '',
  });
}

function getMetaMap() {
  var data = readSheetData('_Meta');
  var map = {};
  for (var i = 0; i < data.rows.length; i++) {
    map[data.rows[i].Chiave] = data.rows[i].Valore;
  }
  return map;
}
