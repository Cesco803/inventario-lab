// Script to download real PubChem fixtures for parser tests (Node >= 18).
// Usage: node backend/tools/fetch-fixtures.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = path.resolve(__dirname, '../test/fixtures');

const CAS_LIST = [
  '64-17-5',   // ethanol
  '67-64-1',   // acetone
  '7647-01-0', // HCl
  '7664-93-9', // sulfuric acid
  '7647-14-5', // NaCl
  '7758-99-8', // CuSO4.5H2O
  '7758-98-7', // CuSO4 anhydrous
  '1310-73-2', // NaOH
  '67-68-5',   // DMSO
  '108-88-3',  // toluene
  '7722-64-7', // KMnO4
  '1330-20-7', // xylene
];

const HEADINGS = [
  'Density',
  'Melting Point',
  'Boiling Point',
  'Flash Point',
  'GHS Classification',
  'CAS',
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchJson(url) {
  await sleep(250); // max 4 req/s
  const res = await fetch(url);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
  return res.json();
}

async function main() {
  fs.mkdirSync(FIXTURES_DIR, { recursive: true });

  for (const cas of CAS_LIST) {
    console.log(`Fetching ${cas}...`);
    const cidsData = await fetchJson(
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/name/${encodeURIComponent(cas)}/cids/JSON`
    );
    const cid = cidsData?.IdentifierList?.CID?.[0];
    if (!cid) {
      console.warn(`  No CID found for ${cas}`);
      continue;
    }

    const properties = await fetchJson(
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/property/Title,MolecularFormula,MolecularWeight,IUPACName,InChIKey,SMILES,ConnectivitySMILES/JSON`
    );
    const synonyms = await fetchJson(
      `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/${cid}/synonyms/JSON`
    );

    const pugView = {};
    for (const heading of HEADINGS) {
      pugView[heading] = await fetchJson(
        `https://pubchem.ncbi.nlm.nih.gov/rest/pug_view/data/compound/${cid}/JSON?heading=${encodeURIComponent(heading)}`
      );
    }

    const outPath = path.join(FIXTURES_DIR, `${cas}.json`);
    fs.writeFileSync(outPath, JSON.stringify({ cas, cid, properties, synonyms, pugView }, null, 2));
    console.log(`  Saved ${outPath} (CID ${cid})`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
