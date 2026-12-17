// store.js - Local cache, settings, label queue, and demo data helper.
const KEYS = {
  CONFIG: 'inv_config_v1',
  DATA: 'inv_data_v1',
  QUEUE: 'inv_label_queue_v1',
};

const DEFAULT_CONFIG = {
  backendUrl: '',
  apiToken: '',
  appBaseUrl: '',
  labName: 'Laboratorio Chimico',
  labLogo: '',
  sdsAnniAvviso: 3,
  giorniAvvisoScadenza: 60,
  labelPrefs: {
    preset: 'completa',
    payload: 'url',
    moduleMm: 0.4,
    showGhs: false,
    showLogo: true,
    showLabName: true,
    showSupplier: true,
    showMass: true,
    showLot: true,
    showFormula: true,
    a4Cols: 3,
    a4Rows: 7,
    a4StartPos: 1,
    customW: 60,
    customH: 30,
  },
};

export function getConfig() {
  try {
    const raw = localStorage.getItem(KEYS.CONFIG);
    if (!raw) return structuredClone(DEFAULT_CONFIG);
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_CONFIG),
      ...parsed,
      labelPrefs: { ...DEFAULT_CONFIG.labelPrefs, ...(parsed.labelPrefs || {}) },
    };
  } catch {
    return structuredClone(DEFAULT_CONFIG);
  }
}

export function saveConfig(patch) {
  const cur = getConfig();
  const next = {
    ...cur,
    ...patch,
    labelPrefs: { ...cur.labelPrefs, ...(patch.labelPrefs || {}) },
  };
  localStorage.setItem(KEYS.CONFIG, JSON.stringify(next));
  return next;
}

export function getData() {
  try {
    const raw = localStorage.getItem(KEYS.DATA);
    if (!raw) return { sostanze: [], confezioni: [], produttori: [], posizioni: [], meta: {}, syncedAt: null };
    return JSON.parse(raw);
  } catch {
    return { sostanze: [], confezioni: [], produttori: [], posizioni: [], meta: {}, syncedAt: null };
  }
}

export function saveData(data) {
  const payload = { ...data, syncedAt: new Date().toISOString() };
  localStorage.setItem(KEYS.DATA, JSON.stringify(payload));
  return payload;
}

export function upsertSostanzaInCache(sostanza) {
  const data = getData();
  const idx = data.sostanze.findIndex((s) => s.ID_Sostanza === sostanza.ID_Sostanza);
  if (idx >= 0) data.sostanze[idx] = sostanza;
  else data.sostanze.unshift(sostanza);
  saveData(data);
}

export function removeSostanzaFromCache(id) {
  const data = getData();
  data.sostanze = data.sostanze.filter((s) => s.ID_Sostanza !== id);
  saveData(data);
}

export function upsertConfezioneInCache(conf) {
  const data = getData();
  const idx = data.confezioni.findIndex((c) => c.ID_Confezione === conf.ID_Confezione);
  if (idx >= 0) data.confezioni[idx] = conf;
  else data.confezioni.unshift(conf);
  saveData(data);
}

export function removeConfezioneFromCache(id) {
  const data = getData();
  data.confezioni = data.confezioni.filter((c) => c.ID_Confezione !== id);
  saveData(data);
}

export function upsertProduttoreInCache(prod) {
  const data = getData();
  const idx = data.produttori.findIndex((p) => p.Nome.toLowerCase() === prod.Nome.toLowerCase());
  if (idx >= 0) data.produttori[idx] = prod;
  else data.produttori.push(prod);
  saveData(data);
}

export function upsertPosizioneInCache(pos) {
  const data = getData();
  const idx = data.posizioni.findIndex((p) => p.Nome.toLowerCase() === pos.Nome.toLowerCase());
  if (idx >= 0) data.posizioni[idx] = pos;
  else data.posizioni.push(pos);
  saveData(data);
}

export function getLabelQueue() {
  try {
    return JSON.parse(localStorage.getItem(KEYS.QUEUE) || '[]');
  } catch {
    return [];
  }
}

export function setLabelQueue(ids) {
  localStorage.setItem(KEYS.QUEUE, JSON.stringify([...new Set(ids)]));
}

export function addToLabelQueue(id) {
  const q = getLabelQueue();
  if (!q.includes(id)) q.push(id);
  setLabelQueue(q);
}

export function loadDemoData() {
  saveData({
    sostanze: [
      {
        ID_Sostanza: 'S00001',
        Nome: 'Acido cloridrico',
        Nome_PubChem: 'Hydrochloric Acid',
        Nome_IUPAC: 'chlorane',
        CAS: '7647-01-0',
        CAS_alternativi: '',
        CID: 313,
        Formula: 'HCl',
        Massa_molare_g_mol: 36.46,
        Densita_g_mL: 1.18,
        Densita_stato: 'CONFERMATA',
        Densita_candidati: '[{"value":1.18,"tempC":20,"raw":"1.18 g/mL"}]',
        GHS_pittogrammi: 'GHS05,GHS07',
        GHS_avvertenza: 'Pericolo',
        Frasi_H: 'H290,H314,H335',
        Frasi_P: 'P280,P305+P351+P338',
        Stato_arricchimento: 'OK',
        Link_PubChem: 'https://pubchem.ncbi.nlm.nih.gov/compound/313',
      },
      {
        ID_Sostanza: 'S00002',
        Nome: 'Etanolo',
        Nome_PubChem: 'Ethanol',
        Nome_IUPAC: 'ethanol',
        CAS: '64-17-5',
        CID: 702,
        Formula: 'C2H6O',
        Massa_molare_g_mol: 46.07,
        Densita_g_mL: 0.7893,
        Densita_stato: 'DA_CONFERMARE',
        Densita_candidati: '[{"value":0.7893,"tempC":20,"raw":"0.7893 g/cu cm at 20 °C"}]',
        GHS_pittogrammi: 'GHS02,GHS07',
        GHS_avvertenza: 'Pericolo',
        Frasi_H: 'H225,H319',
        Frasi_P: 'P210,P233',
        Stato_arricchimento: 'OK',
        Link_PubChem: 'https://pubchem.ncbi.nlm.nih.gov/compound/702',
      },
      {
        ID_Sostanza: 'S00003',
        Nome: 'Solfato di rame(II) pentaidrato',
        Nome_PubChem: 'Copper(II) sulfate pentahydrate',
        CAS: '7758-99-8',
        CID: 24463,
        Formula: 'CuSO4·5H2O',
        Massa_molare_g_mol: 249.69,
        Densita_g_mL: 2.286,
        Densita_stato: 'CONFERMATA',
        GHS_pittogrammi: 'GHS07,GHS09',
        GHS_avvertenza: 'Attenzione',
        Frasi_H: 'H302,H315,H319,H410',
        Stato_arricchimento: 'OK',
      },
    ],
    confezioni: [
      {
        ID_Confezione: 'C00001',
        ID_Sostanza: 'S00001',
        Produttore: 'Sigma-Aldrich',
        Codice_prodotto: '320331',
        Lotto: 'STBK4412',
        Grado_purezza: 'ACS reagent, 37%',
        Concentrazione: '37% p/p',
        Stato_fisico: 'SOLUZIONE',
        Densita_confezione_g_mL: 1.18,
        Quantita_iniziale: 1000,
        Quantita_residua: 650,
        Unita: 'mL',
        Soglia_minima: 200,
        Posizione: 'Armadio acidi e basi',
        Stato: 'APERTO',
        SDS_revisione: '2025-03-14',
        SDS_url: '',
      },
      {
        ID_Confezione: 'C00002',
        ID_Sostanza: 'S00002',
        Produttore: 'Carlo Erba',
        Codice_prodotto: '414608',
        Lotto: 'V2N19801',
        Grado_purezza: '96% v/v',
        Concentrazione: '96% v/v',
        Stato_fisico: 'SOLUZIONE',
        Densita_confezione_g_mL: 0.805,
        Quantita_iniziale: 1000,
        Quantita_residua: 180,
        Unita: 'mL',
        Soglia_minima: 250,
        Posizione: 'Armadio infiammabili',
        Stato: 'APERTO',
      },
      {
        ID_Confezione: 'C00003',
        ID_Sostanza: 'S00003',
        Produttore: 'TCI',
        Codice_prodotto: 'C0318',
        Lotto: '8A72K',
        Grado_purezza: '≥99%',
        Stato_fisico: 'SOLIDO',
        Quantita_iniziale: 500,
        Quantita_residua: 420,
        Unita: 'g',
        Soglia_minima: 100,
        Posizione: 'Scaffale sali',
        Stato: 'APERTO',
      },
    ],
    produttori: [
      { Nome: 'Sigma-Aldrich', Alias: 'Merck; MilliporeSigma', Template_SDS: '', Template_prodotto: '', Verificato: false },
      { Nome: 'TCI', Alias: 'Tokyo Chemical Industry', Template_SDS: '', Template_prodotto: 'https://www.tcichemicals.com/IT/it/p/{codice}', Verificato: false },
      { Nome: 'Carlo Erba', Alias: 'Carlo Erba Reagents', Template_SDS: '', Template_prodotto: '', Verificato: false },
    ],
    posizioni: [
      { Nome: 'Armadio infiammabili', Descrizione: 'Solventi infiammabili' },
      { Nome: 'Armadio acidi e basi', Descrizione: 'Corrosivi' },
      { Nome: 'Scaffale sali', Descrizione: 'Solidi' },
    ],
    meta: { schema_version: '1' },
  });
}
