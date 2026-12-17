// Parsers.js - Pure functions for CAS validation and PubChem PUG View parsing.
// Testable in Node.js and runnable in Google Apps Script V8.

var CAS_REGEX = /^\d{2,7}-\d{2}-\d$/;
var GHS_PCT_THRESHOLD = 10;

function isValidCas(cas) {
  if (typeof cas !== 'string') return false;
  var trimmed = cas.trim();
  if (!CAS_REGEX.test(trimmed)) return false;
  var digits = trimmed.replace(/-/g, '');
  var checkDigit = parseInt(digits.charAt(digits.length - 1), 10);
  var sum = 0;
  var weight = 1;
  for (var i = digits.length - 2; i >= 0; i--) {
    sum += parseInt(digits.charAt(i), 10) * weight;
    weight++;
  }
  return (sum % 10) === checkDigit;
}

function extractCasList(synonyms, preferredCas) {
  var seen = {};
  var list = [];
  if (Array.isArray(synonyms)) {
    for (var i = 0; i < synonyms.length; i++) {
      var s = String(synonyms[i]).trim();
      if (isValidCas(s) && !seen[s]) {
        seen[s] = true;
        list.push(s);
      }
    }
  }
  if (preferredCas && isValidCas(preferredCas) && !seen[preferredCas]) {
    list.unshift(preferredCas);
  }
  var primary = (preferredCas && isValidCas(preferredCas)) ? preferredCas : (list[0] || null);
  return list.map(function (c) {
    return { cas: c, primary: c === primary };
  });
}

function collectInformation(pugViewJson, headingName) {
  if (!pugViewJson || !pugViewJson.Record) return [];
  var refMap = {};
  var refs = pugViewJson.Record.Reference || [];
  for (var i = 0; i < refs.length; i++) {
    refMap[refs[i].ReferenceNumber] = refs[i].SourceName || '';
  }

  var results = [];
  var targetLower = String(headingName || '').toLowerCase();

  function gatherAllInfo(section) {
    if (!section) return;
    if (Array.isArray(section.Information)) {
      for (var k = 0; k < section.Information.length; k++) {
        var info = section.Information[k];
        results.push({
          info: info,
          referenceNumber: info.ReferenceNumber,
          sourceName: refMap[info.ReferenceNumber] || '',
        });
      }
    }
    if (Array.isArray(section.Section)) {
      for (var m = 0; m < section.Section.length; m++) {
        gatherAllInfo(section.Section[m]);
      }
    }
  }

  function walk(sections) {
    if (!Array.isArray(sections)) return;
    for (var j = 0; j < sections.length; j++) {
      var sec = sections[j];
      var heading = String(sec.TOCHeading || '').toLowerCase();
      if (heading === targetLower) {
        gatherAllInfo(sec);
      } else if (Array.isArray(sec.Section)) {
        walk(sec.Section);
      }
    }
  }

  walk(pugViewJson.Record.Section);
  return results;
}

function extractStringsFromInfo(info) {
  var out = [];
  if (!info || !info.Value) return out;
  var val = info.Value;
  if (Array.isArray(val.StringWithMarkup)) {
    for (var i = 0; i < val.StringWithMarkup.length; i++) {
      if (val.StringWithMarkup[i].String !== undefined) {
        out.push(String(val.StringWithMarkup[i].String));
      }
    }
  }
  if (out.length === 0 && Array.isArray(val.Number) && val.Number.length > 0) {
    var unit = val.Unit ? ' ' + val.Unit : '';
    out.push(String(val.Number[0]) + unit);
  }
  return out;
}

function median_(arr) {
  if (!arr.length) return null;
  var sorted = arr.slice().sort(function (a, b) { return a - b; });
  var mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function roundSigFigs_(num, sig) {
  if (num === 0) return 0;
  return Number(num.toPrecision(sig));
}

function extractTempC_(text) {
  var m = text.match(/at\s+(-?\d+(?:[.,]\d+)?)\s*°?\s*([CFK])\b/i);
  if (!m) {
    m = text.match(/(-?\d+(?:[.,]\d+)?)\s*°\s*([CF])\b/i);
  }
  if (!m) return null;
  var v = parseFloat(m[1].replace(',', '.'));
  var u = m[2].toUpperCase();
  if (u === 'F') return Number(((v - 32) * 5 / 9).toFixed(1));
  if (u === 'K') return Number((v - 273.15).toFixed(1));
  return v;
}

function parseDensity(pugViewJson) {
  var items = collectInformation(pugViewJson, 'Density');
  var candidates = [];

  for (var i = 0; i < items.length; i++) {
    var strs = extractStringsFromInfo(items[i].info);
    for (var j = 0; j < strs.length; j++) {
      var raw = strs[j].trim();
      if (!raw) continue;
      var lower = raw.toLowerCase();
      if (/vapor|vapour|air\s*=\s*1|relative\s+vapor/.test(lower)) continue;
      if (/solution|%/.test(lower)) continue;

      // Match range or single number with optional unit
      var match = raw.match(/(\d+(?:[.,]\d+)?)(?:\s*[-–to]+\s*(\d+(?:[.,]\d+)?))?\s*(g\/cu\s*cm|g\/cm3|g\/cm³|g\/mL|g\/cc|kg\/L|kg\/m3|kg\/m³|lb\/cu\s*ft)?/i);
      if (!match) continue;

      var v1 = parseFloat(match[1].replace(',', '.'));
      var v2 = match[2] ? parseFloat(match[2].replace(',', '.')) : null;
      var val = v2 !== null ? (v1 + v2) / 2 : v1;
      var unit = (match[3] || '').toLowerCase().replace(/\s+/g, '');

      if (unit === 'kg/m3' || unit === 'kg/m³') {
        val = val / 1000;
      } else if (unit === 'lb/cuft') {
        val = val * 0.0160185;
      } else if (!unit && !/relative\s+density|specific\s+gravity|water\s*=\s*1/.test(lower)) {
        // If no unit and not relative density/specific gravity, skip ambiguous numbers (e.g. temperature-only)
        if (/°|deg|mm\s*hg/i.test(raw) && !/^\d/.test(raw)) continue;
      }

      if (isNaN(val) || val < 0.05 || val > 25) continue;

      var tempC = extractTempC_(raw);
      candidates.push({
        value: roundSigFigs_(val, 4),
        tempC: tempC,
        raw: raw,
      });
    }
  }

  var roomTemp = candidates
    .filter(function (c) { return c.tempC !== null && c.tempC >= 15 && c.tempC <= 25; })
    .map(function (c) { return c.value; });
  var allVals = candidates.map(function (c) { return c.value; });
  var chosenRaw = roomTemp.length > 0 ? median_(roomTemp) : median_(allVals);
  var chosen = chosenRaw !== null ? roundSigFigs_(chosenRaw, 4) : null;

  return { chosen: chosen, candidates: candidates };
}

function isNonStandardPressure_(text) {
  var m = text.match(/at\s+(\d+(?:[.,]\d+)?)\s*(mm\s*hg|torr|kpa|hpa|mbar|bar|atm|psi)\b/i);
  if (!m) return false;
  var p = parseFloat(m[1].replace(',', '.'));
  var u = m[2].toLowerCase().replace(/\s+/g, '');
  if (u === 'mmhg' || u === 'torr') return p < 700 || p > 800;
  if (u === 'kpa') return p < 95 || p > 107;
  if (u === 'hpa' || u === 'mbar') return p < 950 || p > 1070;
  if (u === 'atm' || u === 'bar') return p < 0.9 || p > 1.1;
  return true;
}

function parseTemperature(pugViewJson, headingName) {
  var items = collectInformation(pugViewJson, headingName);
  var rawList = [];
  var valuesC = [];
  var isBoiling = String(headingName).toLowerCase().indexOf('boiling') !== -1;

  for (var i = 0; i < items.length; i++) {
    var strs = extractStringsFromInfo(items[i].info);
    for (var j = 0; j < strs.length; j++) {
      var raw = strs[j].trim();
      if (!raw) continue;
      rawList.push(raw);

      if (/decomp/i.test(raw)) continue;
      if (isBoiling && isNonStandardPressure_(raw)) continue;

      var m = raw.match(/(-?\d+(?:[.,]\d+)?)(?:\s*[-–to]+\s*(-?\d+(?:[.,]\d+)?))?\s*(?:°\s*([CF])|([K])\b|deg\s*([CF]))/i);
      if (!m) continue;

      var n1 = parseFloat(m[1].replace(',', '.'));
      var n2 = m[2] ? parseFloat(m[2].replace(',', '.')) : null;
      var val = n2 !== null ? (n1 + n2) / 2 : n1;
      var unit = (m[3] || m[4] || m[5] || 'C').toUpperCase();

      var c = val;
      if (unit === 'F') c = (val - 32) * 5 / 9;
      else if (unit === 'K') c = val - 273.15;

      if (!isNaN(c) && c > -273.2 && c < 5000) {
        valuesC.push(c);
      }
    }
  }

  var med = median_(valuesC);
  return {
    valueC: med !== null ? Number(med.toFixed(1)) : null,
    raw: rawList,
  };
}

function parseGhs(pugViewJson) {
  var empty = { pictograms: [], signal: '', hCodes: [], pCodes: [], source: '' };
  var items = collectInformation(pugViewJson, 'GHS Classification');
  if (!items.length) return empty;

  // Group by ReferenceNumber
  var groups = {};
  var order = [];
  for (var i = 0; i < items.length; i++) {
    var ref = items[i].referenceNumber || 0;
    if (!groups[ref]) {
      groups[ref] = { sourceName: items[i].sourceName || '', items: [] };
      order.push(ref);
    }
    groups[ref].items.push(items[i].info);
  }

  function extractFromGroup(group) {
    var picSet = {};
    var hSet = {};
    var pSet = {};
    var signal = '';

    for (var k = 0; k < group.items.length; k++) {
      var info = group.items[k];
      var name = String(info.Name || '').toLowerCase();
      var val = info.Value || {};
      var swm = val.StringWithMarkup || [];

      for (var m = 0; m < swm.length; m++) {
        var entry = swm[m];
        var str = String(entry.String || '');

        if (Array.isArray(entry.Markup)) {
          for (var u = 0; u < entry.Markup.length; u++) {
            var url = String(entry.Markup[u].URL || '') + ' ' + String(entry.Markup[u].Extra || '');
            var pm = url.match(/GHS(\d{2})/i);
            if (pm) picSet['GHS' + pm[1]] = true;
          }
        }

        if (name.indexOf('signal') !== -1 || /^\s*(danger|warning)\s*$/i.test(str)) {
          if (/danger/i.test(str)) signal = 'Pericolo';
          else if (/warning/i.test(str) && !signal) signal = 'Attenzione';
        }

        if (name.indexOf('hazard statement') !== -1 || /\b(EU)?H\d{3}/i.test(str)) {
          var pctMatch = str.match(/\((\d+(?:[.,]\d+)?)\s*%\)/);
          if (pctMatch && parseFloat(pctMatch[1].replace(',', '.')) < GHS_PCT_THRESHOLD) {
            continue;
          }
          var hMatches = str.match(/\b(?:EU)?H\d{3}[A-Za-z]{0,2}\b/g);
          if (hMatches) {
            for (var h = 0; h < hMatches.length; h++) hSet[hMatches[h]] = true;
          }
        }

        if (name.indexOf('precautionary') !== -1 || /\bP\d{3}/.test(str)) {
          var pMatches = str.match(/P\d{3}(?:\+P\d{3})*/g);
          if (pMatches) {
            for (var p = 0; p < pMatches.length; p++) pSet[pMatches[p]] = true;
          }
        }
      }
    }

    return {
      pictograms: Object.keys(picSet).sort(),
      signal: signal,
      hCodes: Object.keys(hSet).sort(),
      pCodes: Object.keys(pSet).sort(),
      source: group.sourceName,
    };
  }

  // Prefer ECHA
  var chosen = null;
  for (var g = 0; g < order.length; g++) {
    var grp = groups[order[g]];
    if (/european chemicals agency|echa/i.test(grp.sourceName)) {
      var parsed = extractFromGroup(grp);
      if (parsed.pictograms.length > 0 || parsed.hCodes.length > 0 || parsed.signal) {
        chosen = parsed;
        break;
      }
    }
  }

  if (!chosen) {
    for (var g2 = 0; g2 < order.length; g2++) {
      var parsed2 = extractFromGroup(groups[order[g2]]);
      if (parsed2.pictograms.length > 0 || parsed2.hCodes.length > 0 || parsed2.signal) {
        chosen = parsed2;
        break;
      }
    }
  }

  return chosen || empty;
}

function parseCasFromPugView(pugViewJson) {
  var items = collectInformation(pugViewJson, 'CAS');
  var counts = {};
  for (var i = 0; i < items.length; i++) {
    var strs = extractStringsFromInfo(items[i].info);
    for (var j = 0; j < strs.length; j++) {
      var c = strs[j].trim();
      if (isValidCas(c)) {
        counts[c] = (counts[c] || 0) + 1;
      }
    }
  }
  var best = null;
  var bestCount = 0;
  var keys = Object.keys(counts);
  for (var k = 0; k < keys.length; k++) {
    if (counts[keys[k]] > bestCount) {
      best = keys[k];
      bestCount = counts[keys[k]];
    }
  }
  return best;
}

if (typeof module !== 'undefined') {
  module.exports = {
    isValidCas: isValidCas,
    extractCasList: extractCasList,
    collectInformation: collectInformation,
    parseDensity: parseDensity,
    parseTemperature: parseTemperature,
    parseGhs: parseGhs,
    parseCasFromPugView: parseCasFromPugView,
  };
}
