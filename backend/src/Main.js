// Main.js - HTTP entrypoints (doGet / doPost), token auth, rate limit, action router.

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function errorResponse_(code, message) {
  return jsonResponse_({
    ok: false,
    error: {
      code: code || 'INTERNAL',
      message: message || 'Errore interno del server.',
    },
  });
}

function doGet(e) {
  var action = e && e.parameter ? e.parameter.action : '';
  if (action === 'ping') {
    return jsonResponse_({ ok: true, data: { status: 'alive', version: APP_VERSION }, serverTime: nowIso() });
  }
  return errorResponse_('BAD_REQUEST', 'Usa POST per le chiamate API.');
}

function checkAuth_(token) {
  var cache = CacheService.getScriptCache();
  if (cache.get('AUTH_BLOCKED') === '1') {
    return { ok: false, code: 'UNAUTHORIZED', message: 'Troppi tentativi errati. Riprova tra 15 minuti.' };
  }
  var expected = PropertiesService.getScriptProperties().getProperty(PROP_KEYS.API_TOKEN);
  if (!expected || !token || token !== expected) {
    var count = Number(cache.get('AUTH_FAIL_COUNT') || '0') + 1;
    cache.put('AUTH_FAIL_COUNT', String(count), 600); // 10 minutes
    if (count >= 10) {
      cache.put('AUTH_BLOCKED', '1', 900); // 15 minutes
    }
    return { ok: false, code: 'UNAUTHORIZED', message: 'Token non valido o mancante.' };
  }
  return { ok: true };
}

function doPost(e) {
  try {
    var raw = e && e.postData ? e.postData.contents : '';
    if (!raw || raw.length > MAX_BODY_BYTES) {
      return errorResponse_('BAD_REQUEST', 'Richiesta vuota o troppo grande.');
    }

    var body;
    try {
      body = JSON.parse(raw);
    } catch (parseErr) {
      return errorResponse_('BAD_REQUEST', 'Corpo JSON non valido.');
    }

    var auth = checkAuth_(body.token);
    if (!auth.ok) {
      return errorResponse_(auth.code, auth.message);
    }

    var action = body.action;
    var params = body.params || {};
    var data;

    switch (action) {
      case 'ping':
        data = apiPing_();
        break;
      case 'getAll':
        data = apiGetAll_();
        break;
      case 'upsertProduttore':
        data = apiUpsertProduttore_(params);
        break;
      case 'upsertPosizione':
        data = apiUpsertPosizione_(params);
        break;
      case 'searchCompound':
        data = apiSearchCompound_(params);
        break;
      case 'createSostanza':
        data = apiCreateSostanza_(params);
        break;
      case 'reenrichSostanza':
        data = reenrichSostanzaById_(params.id);
        break;
      case 'updateSostanza':
        data = apiUpdateSostanza_(params);
        break;
      case 'deleteSostanza':
        data = apiDeleteSostanza_(params);
        break;
      case 'createConfezione':
        data = apiCreateConfezione_(params);
        break;
      case 'updateConfezione':
        data = apiUpdateConfezione_(params);
        break;
      case 'setQuantita':
        data = apiSetQuantita_(params);
        break;
      case 'deleteConfezione':
        data = apiDeleteConfezione_(params);
        break;
      case 'uploadSds':
        data = apiUploadSds_(params);
        break;
      case 'importCsvBatch':
        data = apiImportCsvBatch_(params);
        break;
      default:
        return errorResponse_('BAD_REQUEST', 'Azione non supportata: ' + action);
    }

    return jsonResponse_({
      ok: true,
      data: data,
      serverTime: nowIso(),
    });
  } catch (err) {
    var code = err && err.apiCode ? err.apiCode : 'INTERNAL';
    var msg = err && err.message ? err.message : 'Errore interno del server.';
    return errorResponse_(code, msg);
  }
}
