// Run with: node --test backend/test/italianNames.test.js (Node >= 18)
const test = require('node:test');
const assert = require('node:assert/strict');
const ItalianNames = require('../src/ItalianNames.js');

test('Italian acids', () => {
  assert.equal(ItalianNames.translateItalianName('acido solforico'), 'sulfuric acid');
  assert.equal(ItalianNames.translateItalianName('Acido Cloridrico'), 'hydrochloric acid');
  assert.equal(ItalianNames.translateItalianName('acido nitrico'), 'nitric acid');
  assert.equal(ItalianNames.translateItalianName('acido acetico'), 'acetic acid');
});

test('Italian salts and esters', () => {
  assert.equal(ItalianNames.translateItalianName('cloruro di sodio'), 'sodium chloride');
  assert.equal(ItalianNames.translateItalianName('solfato di rame(II)'), 'copper(II) sulfate');
  assert.equal(ItalianNames.translateItalianName('solfato di rame(II) pentaidrato'), 'copper(II) sulfate pentahydrate');
  assert.equal(ItalianNames.translateItalianName('acetato di etile'), 'ethyl acetate');
  assert.equal(ItalianNames.translateItalianName('permanganato di potassio'), 'potassium permanganate');
});

test('Italian direct names and accents', () => {
  assert.equal(ItalianNames.translateItalianName('etanolo'), 'ethanol');
  assert.equal(ItalianNames.translateItalianName('alcol isopropilico'), 'isopropanol');
  assert.equal(ItalianNames.translateItalianName('soda caustica'), 'sodium hydroxide');
  assert.equal(ItalianNames.translateItalianName('dimetilsolfossido'), 'dimethyl sulfoxide');
  assert.equal(ItalianNames.normalize('  Àcìdò   Sólforicò '), 'acido solforico');
});
