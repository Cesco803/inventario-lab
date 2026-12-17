// PubChem.js - PubChem PUG REST & PUG View HTTP client with caching, rate-limiting, and retries.

var PUBCHEM_REST = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug';
var PUBCHEM_VIEW = 'https://pubchem.ncbi.nlm.nih.gov/rest/pug_view';
var PUBCHEM_CACHE_TTL = 21600; // 6 hours
var PUBCHEM_MAX_CACHE_BYTES = 90000;

function cacheKeyForUrl_(url) {
  var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, url);
  return 'pc_' + digest.map(function (b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length === 1 ? '0' + v : v;
  }).join('');
}

function pubchemFetchJson_(url, postPayload) {
  var cache = CacheService.getScriptCache();
  var cacheKey = postPayload ? null : cacheKeyForUrl_(url);
  if (cacheKey) {
    var cached = cache.get(cacheKey);
    if (cached) {
      return JSON.parse(cached);
    }
  }

  var delays = [1000, 2000, 4000];
  for (var attempt = 0; attempt <= delays.length; attempt++) {
    var opts = {
      muteHttpExceptions: true,
      method: postPayload ? 'post' : 'get',
    };
    if (postPayload) {
      opts.payload = postPayload;
    }

    var res = UrlFetchApp.fetch(url, opts);
    var code = res.getResponseCode();
    var text = res.getContentText();

    if (code === 404 || (text && text.indexOf('PUGREST.NotFound') !== -1)) {
      return null;
    }

    if (code === 503 || (text && text.indexOf('PUGREST.ServerBusy') !== -1)) {
      if (attempt < delays.length) {
        Utilities.sleep(delays[attempt]);
        continue;
      }
      throw makeApiError_('PUBCHEM_UNAVAILABLE', 'PubChem è temporaneamente occupato. Riprova tra poco.');
    }

    if (code >= 200 && code < 300) {
      if (cacheKey && text.length < PUBCHEM_MAX_CACHE_BYTES) {
        try {
          cache.put(cacheKey, text, PUBCHEM_CACHE_TTL);
        } catch (e) {
          // Ignore cache write errors
        }
      }
      return JSON.parse(text);
    }

    throw makeApiError_('PUBCHEM_UNAVAILABLE', 'Errore PubChem HTTP ' + code);
  }
}

function pubchemFetchBatch_(urls) {
  var cache = CacheService.getScriptCache();
  var results = new Array(urls.length);
  var toFetch = [];

  for (var i = 0; i < urls.length; i++) {
    var key = cacheKeyForUrl_(urls[i]);
    var cached = cache.get(key);
    if (cached) {
      results[i] = JSON.parse(cached);
    } else {
      toFetch.push({ index: i, url: urls[i], key: key });
    }
  }

  // Max 4 requests per batch, 250ms sleep between batches
  for (var start = 0; start < toFetch.length; start += 4) {
    if (start > 0) Utilities.sleep(250);
    var chunk = toFetch.slice(start, start + 4);
    var requests = chunk.map(function (item) {
      return { url: item.url, muteHttpExceptions: true };
    });
    var responses = UrlFetchApp.fetchAll(requests);

    for (var j = 0; j < responses.length; j++) {
      var res = responses[j];
      var item = chunk[j];
      var code = res.getResponseCode();
      var text = res.getContentText();

      if (code === 404 || (text && text.indexOf('PUGREST.NotFound') !== -1)) {
        results[item.index] = null;
      } else if (code >= 200 && code < 300) {
        if (text.length < PUBCHEM_MAX_CACHE_BYTES) {
          try {
            cache.put(item.key, text, PUBCHEM_CACHE_TTL);
          } catch (e) {}
        }
        results[item.index] = JSON.parse(text);
      } else if (code === 503 || (text && text.indexOf('PUGREST.ServerBusy') !== -1)) {
        // Retry individually with backoff
        results[item.index] = pubchemFetchJson_(item.url);
      } else {
        results[item.index] = { _error: 'HTTP ' + code };
      }
    }
  }

  return results;
}

function pubchemSearchCids_(query, useWordType, isCas) {
  var q = String(query).trim();
  var data;
  if (q.indexOf('/') !== -1) {
    var postUrl = PUBCHEM_REST + '/compound/name/cids/JSON' + (useWordType ? '?name_type=word' : '');
    data = pubchemFetchJson_(postUrl, { name: q });
  } else {
    var getUrl = PUBCHEM_REST + '/compound/name/' + encodeURIComponent(q) + '/cids/JSON' + (useWordType ? '?name_type=word' : '');
    data = pubchemFetchJson_(getUrl);
  }

  if ((!data || !data.IdentifierList || !data.IdentifierList.CID || !data.IdentifierList.CID.length) && isCas) {
    data = pubchemFetchJson_(PUBCHEM_REST + '/compound/xref/RN/' + encodeURIComponent(q) + '/cids/JSON');
  }

  if (data && data.IdentifierList && Array.isArray(data.IdentifierList.CID)) {
    return data.IdentifierList.CID;
  }
  return [];
}

function pubchemGetProperties_(cids) {
  if (!cids.length) return [];
  var url = PUBCHEM_REST + '/compound/cid/' + cids.join(',') +
    '/property/Title,MolecularFormula,MolecularWeight,IUPACName,InChIKey,SMILES,ConnectivitySMILES/JSON';
  var data = pubchemFetchJson_(url);
  return (data && data.PropertyTable && data.PropertyTable.Properties) ? data.PropertyTable.Properties : [];
}

function pubchemGetSynonyms_(cids) {
  if (!cids.length) return {};
  var url = PUBCHEM_REST + '/compound/cid/' + cids.join(',') + '/synonyms/JSON';
  var data = pubchemFetchJson_(url);
  var map = {};
  var list = (data && data.InformationList && data.InformationList.Information) ? data.InformationList.Information : [];
  for (var i = 0; i < list.length; i++) {
    map[list[i].CID] = list[i].Synonym || [];
  }
  return map;
}

function pubchemGetEnrichmentData_(cid) {
  var urls = [
    PUBCHEM_REST + '/compound/cid/' + cid + '/property/Title,MolecularFormula,MolecularWeight,IUPACName,InChIKey,SMILES,ConnectivitySMILES/JSON',
    PUBCHEM_REST + '/compound/cid/' + cid + '/synonyms/JSON',
    PUBCHEM_VIEW + '/data/compound/' + cid + '/JSON?heading=Density',
    PUBCHEM_VIEW + '/data/compound/' + cid + '/JSON?heading=' + encodeURIComponent('Melting Point'),
    PUBCHEM_VIEW + '/data/compound/' + cid + '/JSON?heading=' + encodeURIComponent('Boiling Point'),
    PUBCHEM_VIEW + '/data/compound/' + cid + '/JSON?heading=' + encodeURIComponent('Flash Point'),
    PUBCHEM_VIEW + '/data/compound/' + cid + '/JSON?heading=' + encodeURIComponent('GHS Classification'),
    PUBCHEM_VIEW + '/data/compound/' + cid + '/JSON?heading=CAS',
  ];
  var res = pubchemFetchBatch_(urls);
  return {
    properties: res[0],
    synonyms: res[1],
    density: res[2],
    meltingPoint: res[3],
    boilingPoint: res[4],
    flashPoint: res[5],
    ghs: res[6],
    cas: res[7],
  };
}
