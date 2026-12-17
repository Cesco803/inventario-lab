// Setup.js - Idempotent setup(), migrate(), showToken(), rotateToken(), installTriggers().

function getOrCreateFolder_(parent, name) {
  var it = parent.getFoldersByName(name);
  if (it.hasNext()) return it.next();
  return parent.createFolder(name);
}

function applySheetSchema_(sheet, def) {
  var cols = def.columns;
  var lastCol = sheet.getLastColumn();
  var existingHeaders = [];
  if (lastCol > 0 && sheet.getLastRow() > 0) {
    existingHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
      return String(h).trim();
    });
  }

  if (existingHeaders.length === 0) {
    sheet.getRange(1, 1, 1, cols.length).setValues([cols]);
    sheet.setFrozenRows(1);
    existingHeaders = cols.slice();
  } else {
    // Migration: append missing columns at the end
    var missing = cols.filter(function (c) { return existingHeaders.indexOf(c) === -1; });
    if (missing.length > 0) {
      var startCol = existingHeaders.length + 1;
      sheet.getRange(1, startCol, 1, missing.length).setValues([missing]);
      existingHeaders = existingHeaders.concat(missing);
    }
    sheet.setFrozenRows(1);
  }

  // Apply plain text format (@) to textColumns
  var maxRows = Math.max(sheet.getMaxRows(), 2);
  if (def.textColumns && def.textColumns.length > 0) {
    for (var i = 0; i < def.textColumns.length; i++) {
      var colIdx = existingHeaders.indexOf(def.textColumns[i]) + 1;
      if (colIdx > 0) {
        sheet.getRange(2, colIdx, maxRows - 1, 1).setNumberFormat('@');
      }
    }
  }

  // Apply enum data validation
  if (def.enums) {
    var enumKeys = Object.keys(def.enums);
    for (var j = 0; j < enumKeys.length; j++) {
      var eKey = enumKeys[j];
      var eIdx = existingHeaders.indexOf(eKey) + 1;
      if (eIdx > 0) {
        var rule = SpreadsheetApp.newDataValidation()
          .requireValueInList(def.enums[eKey], true)
          .setAllowInvalid(false)
          .build();
        sheet.getRange(2, eIdx, maxRows - 1, 1).setDataValidation(rule);
      }
    }
  }
}

function setup() {
  var props = PropertiesService.getScriptProperties();

  // 1. Drive folders
  var rootId = props.getProperty(PROP_KEYS.FOLDER_ROOT_ID);
  var rootFolder = rootId ? DriveApp.getFolderById(rootId) : getOrCreateFolder_(DriveApp.getRootFolder(), DRIVE_FOLDERS.ROOT);
  var sdsFolder = getOrCreateFolder_(rootFolder, DRIVE_FOLDERS.SDS);
  var backupFolder = getOrCreateFolder_(rootFolder, DRIVE_FOLDERS.BACKUP);

  props.setProperty(PROP_KEYS.FOLDER_ROOT_ID, rootFolder.getId());
  props.setProperty(PROP_KEYS.FOLDER_SDS_ID, sdsFolder.getId());
  props.setProperty(PROP_KEYS.FOLDER_BACKUP_ID, backupFolder.getId());

  // 2. Spreadsheet
  var ssId = props.getProperty(PROP_KEYS.SPREADSHEET_ID);
  var ss;
  if (ssId) {
    ss = SpreadsheetApp.openById(ssId);
  } else {
    var files = rootFolder.getFilesByName(SPREADSHEET_NAME);
    if (files.hasNext()) {
      ss = SpreadsheetApp.openById(files.next().getId());
    } else {
      ss = SpreadsheetApp.create(SPREADSHEET_NAME);
      var file = DriveApp.getFileById(ss.getId());
      file.moveTo(rootFolder);
    }
    props.setProperty(PROP_KEYS.SPREADSHEET_ID, ss.getId());
  }

  // 3. Apply SCHEMA to all sheets
  var sheetNames = Object.keys(SCHEMA);
  for (var i = 0; i < sheetNames.length; i++) {
    var name = sheetNames[i];
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    applySheetSchema_(sheet, SCHEMA[name]);
  }

  // Remove default Sheet1/Foglio1 if empty and not in SCHEMA
  var allSheets = ss.getSheets();
  for (var s = 0; s < allSheets.length; s++) {
    var sh = allSheets[s];
    if (!SCHEMA.hasOwnProperty(sh.getName()) && sh.getLastRow() === 0) {
      ss.deleteSheet(sh);
    }
  }

  // 4. Initialize _Meta if empty
  var metaData = readSheetData('_Meta');
  if (metaData.rows.length === 0) {
    appendRowObject('_Meta', { Chiave: 'schema_version', Valore: String(SCHEMA_VERSION) });
    appendRowObject('_Meta', { Chiave: 'next_S', Valore: '1' });
    appendRowObject('_Meta', { Chiave: 'next_C', Valore: '1' });
    appendRowObject('_Meta', { Chiave: 'created_at', Valore: nowIso() });
  }

  // 5. Pre-populate Produttori and Posizioni if empty
  var prodData = readSheetData('Produttori');
  if (prodData.rows.length === 0) {
    for (var p = 0; p < DEFAULT_PRODUTTORI.length; p++) {
      appendRowObject('Produttori', DEFAULT_PRODUTTORI[p]);
    }
  }

  var posData = readSheetData('Posizioni');
  if (posData.rows.length === 0) {
    for (var pos = 0; pos < DEFAULT_POSIZIONI.length; pos++) {
      appendRowObject('Posizioni', DEFAULT_POSIZIONI[pos]);
    }
  }

  // 6. Generate API_TOKEN if missing
  var token = props.getProperty(PROP_KEYS.API_TOKEN);
  if (!token) {
    token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
    props.setProperty(PROP_KEYS.API_TOKEN, token);
  }

  // 7. Install triggers
  installTriggers();

  Logger.log('Setup completato.');
  Logger.log('URL Foglio: ' + ss.getUrl());
  Logger.log('API_TOKEN (copia questo token nelle Impostazioni dell\'app): ' + token);
}

function migrate() {
  var ss = getSpreadsheet();
  var sheetNames = Object.keys(SCHEMA);
  for (var i = 0; i < sheetNames.length; i++) {
    var name = sheetNames[i];
    var sheet = ss.getSheetByName(name) || ss.insertSheet(name);
    applySheetSchema_(sheet, SCHEMA[name]);
  }
  var metaData = readSheetData('_Meta');
  var found = false;
  for (var j = 0; j < metaData.rows.length; j++) {
    if (metaData.rows[j].Chiave === 'schema_version') {
      metaData.rows[j].Valore = String(SCHEMA_VERSION);
      updateRowObject(metaData.sheet, metaData.headers, metaData.rows[j]._rowIndex, metaData.rows[j]);
      found = true;
      break;
    }
  }
  if (!found) {
    appendRowObject('_Meta', { Chiave: 'schema_version', Valore: String(SCHEMA_VERSION) });
  }
  Logger.log('Migrazione completata alla schema_version ' + SCHEMA_VERSION);
}

function showToken() {
  var token = PropertiesService.getScriptProperties().getProperty(PROP_KEYS.API_TOKEN);
  Logger.log('API_TOKEN: ' + (token || '(non ancora generato, eseguire setup())'));
}

function rotateToken() {
  var token = (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty(PROP_KEYS.API_TOKEN, token);
  Logger.log('Nuovo API_TOKEN (reinserire nelle Impostazioni di ogni dispositivo): ' + token);
}

function installTriggers() {
  var existing = ScriptApp.getProjectTriggers();
  var handlers = {};
  for (var i = 0; i < existing.length; i++) {
    handlers[existing[i].getHandlerFunction()] = true;
  }
  if (!handlers['retryPendingEnrichments'] && typeof retryPendingEnrichments === 'function') {
    ScriptApp.newTrigger('retryPendingEnrichments').timeBased().everyMinutes(30).create();
  }
  if (!handlers['weeklyBackup'] && typeof weeklyBackup === 'function') {
    ScriptApp.newTrigger('weeklyBackup').timeBased().onWeekDay(ScriptApp.WeekDay.SUNDAY).atHour(3).create();
  }
}
