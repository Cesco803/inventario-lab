// Run with: node --test backend/test/parsers.test.js (Node >= 18)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Parsers = require('../src/Parsers.js');

function loadFixture(cas) {
  const p = path.join(__dirname, 'fixtures', `${cas}.json`);
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

test('CAS checksum validation', () => {
  assert.equal(Parsers.isValidCas('64-17-5'), true);
  assert.equal(Parsers.isValidCas('64-17-6'), false);
  assert.equal(Parsers.isValidCas('7647-01-0'), true);
  assert.equal(Parsers.isValidCas('7664-93-9'), true);
  assert.equal(Parsers.isValidCas('invalid'), false);
});

test('Ethanol (64-17-5) properties, density, GHS', () => {
  const f = loadFixture('64-17-5');
  const props = f.properties.PropertyTable.Properties[0];
  assert.ok(Math.abs(Number(props.MolecularWeight) - 46.07) < 0.1);

  const dens = Parsers.parseDensity(f.pugView.Density);
  assert.ok(dens.chosen !== null && Math.abs(dens.chosen - 0.789) < 0.01);

  const ghs = Parsers.parseGhs(f.pugView['GHS Classification']);
  assert.ok(ghs.pictograms.includes('GHS02'));
  assert.ok(ghs.hCodes.includes('H225'));
  assert.equal(ghs.signal, 'Pericolo');
});

test('CuSO4.5H2O (7758-99-8) vs CuSO4 anhydrous (7758-98-7)', () => {
  const hyd = loadFixture('7758-99-8');
  const anh = loadFixture('7758-98-7');
  const mwHyd = Number(hyd.properties.PropertyTable.Properties[0].MolecularWeight);
  const mwAnh = Number(anh.properties.PropertyTable.Properties[0].MolecularWeight);
  assert.ok(Math.abs(mwHyd - 249.7) < 0.5);
  assert.ok(Math.abs(mwAnh - 159.6) < 0.5);
});

test('NaCl (7647-14-5) without GHS or with empty GHS does not error', () => {
  const f = loadFixture('7647-14-5');
  const ghs = Parsers.parseGhs(f.pugView['GHS Classification']);
  assert.ok(Array.isArray(ghs.pictograms));
  assert.ok(Array.isArray(ghs.hCodes));
  assert.ok(Array.isArray(ghs.pCodes));
  const emptyGhs = Parsers.parseGhs(null);
  assert.deepEqual(emptyGhs, { pictograms: [], signal: '', hCodes: [], pCodes: [], source: '' });
});

test('Boiling point excludes reduced pressure', () => {
  const f = loadFixture('67-68-5'); // DMSO
  const bp = Parsers.parseTemperature(f.pugView['Boiling Point'], 'Boiling Point');
  assert.ok(bp.valueC !== null && bp.valueC > 180 && bp.valueC < 195);
});
