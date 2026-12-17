// Tests.js - Live integration tests runnable from Apps Script editor (runAllTests).

function assertTrue_(cond, msg) {
  if (!cond) throw new Error('ASSERTION FAILED: ' + msg);
}

function runAllTests() {
  Logger.log('=== Avvio runAllTests() ===');

  // 1. CAS checksum
  assertTrue_(isValidCas('64-17-5') === true, '64-17-5 deve essere valido');
  assertTrue_(isValidCas('64-17-6') === false, '64-17-6 deve essere invalido');
  Logger.log('OK: CAS checksum');

  // 2. Search by English name: ethanol
  var resEth = apiSearchCompound_({ query: 'ethanol' });
  assertTrue_(resEth.candidates.length > 0, 'ethanol deve restituire candidati');
  assertTrue_(resEth.candidates[0].cid === 702, 'ethanol primo candidato deve essere CID 702');
  Logger.log('OK: searchCompound("ethanol") -> CID ' + resEth.candidates[0].cid);

  // 3. Search by CAS: 7647-01-0 (HCl)
  var resHcl = apiSearchCompound_({ query: '7647-01-0' });
  assertTrue_(resHcl.candidates.length > 0, '7647-01-0 deve restituire candidati');
  Logger.log('OK: searchCompound("7647-01-0") -> CID ' + resHcl.candidates[0].cid);

  // 4. Search by Italian name: acido solforico
  var resSulf = apiSearchCompound_({ query: 'acido solforico' });
  assertTrue_(resSulf.candidates.length > 0, 'acido solforico deve restituire candidati');
  var hasCas = resSulf.candidates[0].casList.some(function (c) { return c.cas === '7664-93-9'; });
  assertTrue_(hasCas, 'acido solforico deve avere CAS 7664-93-9');
  Logger.log('OK: searchCompound("acido solforico") -> ' + resSulf.tried.join(', '));

  Logger.log('=== Tutti i test Apps Script superati ===');
}
