// Sds.js - Upload PDF SDS to Drive and link to package(s).

var MAX_SDS_BYTES = 15 * 1024 * 1024; // 15 MB

function sanitizeFilenamePart_(s) {
  return String(s || '')
    .trim()
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'nd';
}

function apiUploadSds_(params) {
  var confId = params && params.confezioneId ? String(params.confezioneId).trim() : '';
  var base64 = params && params.base64 ? String(params.base64) : '';
  var revisione = params && params.revisione ? String(params.revisione).trim() : '';
  var lingua = params && params.lingua ? String(params.lingua).trim() : 'it';
  var applyToSameProduct = Boolean(params && params.applyToSameProduct);

  if (!confId || !base64) {
    throw makeApiError_('BAD_REQUEST', 'confezioneId e file PDF sono obbligatori.');
  }

  var bytes = Utilities.base64Decode(base64);
  if (bytes.length > MAX_SDS_BYTES) {
    throw makeApiError_('FILE_TOO_LARGE', 'Il file PDF supera il limite di 15 MB.');
  }

  var sdsFolderId = PropertiesService.getScriptProperties().getProperty(PROP_KEYS.FOLDER_SDS_ID);
  if (!sdsFolderId) {
    throw makeApiError_('INTERNAL', 'FOLDER_SDS_ID non configurato. Eseguire setup().');
  }

  return withWriteLock_(function () {
    var confData = readSheetData('Confezioni');
    var target = null;
    for (var i = 0; i < confData.rows.length; i++) {
      if (confData.rows[i].ID_Confezione === confId && confData.rows[i].Eliminato !== true && confData.rows[i].Eliminato !== 'TRUE') {
        target = confData.rows[i];
        break;
      }
    }
    if (!target) throw makeApiError_('NOT_FOUND', 'Confezione non trovata: ' + confId);

    var substData = readSheetData('Sostanze');
    var subst = null;
    for (var j = 0; j < substData.rows.length; j++) {
      if (substData.rows[j].ID_Sostanza === target.ID_Sostanza) {
        subst = substData.rows[j];
        break;
      }
    }

    var casPart = sanitizeFilenamePart_(subst ? subst.CAS : target.ID_Sostanza);
    var prodPart = sanitizeFilenamePart_(target.Produttore);
    var codPart = sanitizeFilenamePart_(target.Codice_prodotto || confId);
    var revPart = sanitizeFilenamePart_(revisione || 'nd');
    var fileName = casPart + '_' + prodPart + '_' + codPart + '_rev' + revPart + '.pdf';

    var blob = Utilities.newBlob(bytes, 'application/pdf', fileName);
    var folder = DriveApp.getFolderById(sdsFolderId);
    var file = folder.createFile(blob);
    var fileId = file.getId();
    var fileUrl = 'https://drive.google.com/file/d/' + fileId + '/view';

    var updatedIds = [];
    var now = nowIso();
    for (var k = 0; k < confData.rows.length; k++) {
      var row = confData.rows[k];
      if (row.Eliminato === true || row.Eliminato === 'TRUE') continue;
      var sameId = row.ID_Confezione === confId;
      var sameProduct = applyToSameProduct &&
        target.Produttore && target.Codice_prodotto &&
        row.Produttore === target.Produttore &&
        row.Codice_prodotto === target.Codice_prodotto;

      if (sameId || sameProduct) {
        row.SDS_file_id = fileId;
        row.SDS_url = fileUrl;
        row.SDS_revisione = revisione;
        row.SDS_lingua = lingua;
        row.Modificato_il = now;
        updateRowObject(confData.sheet, confData.headers, row._rowIndex, row);
        updatedIds.push(row.ID_Confezione);
      }
    }

    writeLog('uploadSds', 'Confezioni', confId, { fileId: fileId, fileName: fileName, updatedIds: updatedIds });
    return { fileId: fileId, url: fileUrl, updatedIds: updatedIds };
  });
}
