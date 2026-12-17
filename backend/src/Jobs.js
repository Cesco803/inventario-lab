// Jobs.js - Scheduled background jobs: retryPendingEnrichments and weeklyBackup.

function retryPendingEnrichments() {
  var data = readSheetData('Sostanze');
  var pending = data.rows.filter(function (r) {
    var st = r.Stato_arricchimento;
    var attempts = Number(r.Tentativi_arricchimento || 0);
    return (st === 'IN_ATTESA' || st === 'ERRORE') && attempts < 5 && r.CID;
  });

  for (var i = 0; i < pending.length; i++) {
    try {
      reenrichSostanzaById_(pending[i].ID_Sostanza);
    } catch (e) {
      Logger.log('Retry failed for ' + pending[i].ID_Sostanza + ': ' + e.message);
    }
    if (i < pending.length - 1) {
      Utilities.sleep(500);
    }
  }
}

function weeklyBackup() {
  var props = PropertiesService.getScriptProperties();
  var ssId = props.getProperty(PROP_KEYS.SPREADSHEET_ID);
  var backupFolderId = props.getProperty(PROP_KEYS.FOLDER_BACKUP_ID);
  if (!ssId || !backupFolderId) return;

  var backupFolder = DriveApp.getFolderById(backupFolderId);
  var dateStr = Utilities.formatDate(new Date(), TIMEZONE, 'yyyy-MM-dd');
  var name = 'Inventario_backup_' + dateStr;

  DriveApp.getFileById(ssId).makeCopy(name, backupFolder);

  // Keep only the latest 8 backups
  var files = [];
  var it = backupFolder.getFiles();
  while (it.hasNext()) {
    var f = it.next();
    if (f.getName().indexOf('Inventario_backup_') === 0) {
      files.push({ file: f, date: f.getDateCreated().getTime() });
    }
  }
  files.sort(function (a, b) { return b.date - a.date; });
  for (var i = 8; i < files.length; i++) {
    files[i].file.setTrashed(true);
  }
}
