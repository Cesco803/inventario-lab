// Config.js - Constants and SCHEMA (single source of truth for sheets and columns).
// No top-level code depending on other files.

var APP_VERSION = '1.0.0';
var SCHEMA_VERSION = 1;
var TIMEZONE = 'Europe/Rome';
var GHS_SOGLIA_PERCENTUALE = 10;
var SDS_ANNI_AVVISO = 3;
var GIORNI_AVVISO_SCADENZA = 60;
var MAX_BODY_BYTES = 20 * 1024 * 1024; // 20 MB

var DRIVE_FOLDERS = {
  ROOT: 'Inventario Laboratorio',
  SDS: 'SDS',
  BACKUP: 'Backup',
};

var SPREADSHEET_NAME = 'Inventario';

var PROP_KEYS = {
  SPREADSHEET_ID: 'SPREADSHEET_ID',
  FOLDER_ROOT_ID: 'FOLDER_ROOT_ID',
  FOLDER_SDS_ID: 'FOLDER_SDS_ID',
  FOLDER_BACKUP_ID: 'FOLDER_BACKUP_ID',
  API_TOKEN: 'API_TOKEN',
};

var ENUMS = {
  Densita_stato: ['DA_CONFERMARE', 'CONFERMATA', 'MANUALE', 'ASSENTE'],
  Stato_arricchimento: ['IN_ATTESA', 'OK', 'PARZIALE', 'NON_TROVATO', 'MANUALE', 'ERRORE'],
  Stato_fisico: ['SOLIDO', 'LIQUIDO', 'SOLUZIONE', 'GAS', 'ALTRO'],
  Unita: ['mg', 'g', 'kg', 'mL', 'L'],
  Stato_confezione: ['SIGILLATO', 'APERTO', 'ESAURITO', 'SMALTITO'],
};

var SCHEMA = {
  Sostanze: {
    columns: [
      'ID_Sostanza',
      'Nome',
      'Nome_PubChem',
      'Nome_IUPAC',
      'CAS',
      'CAS_alternativi',
      'CID',
      'Formula',
      'Massa_molare_g_mol',
      'SMILES',
      'InChIKey',
      'Densita_g_mL',
      'Densita_stato',
      'Densita_candidati',
      'T_fusione_C',
      'T_ebollizione_C',
      'Punto_infiammabilita_C',
      'Proprieta_raw',
      'GHS_pittogrammi',
      'GHS_avvertenza',
      'Frasi_H',
      'Frasi_P',
      'GHS_fonte',
      'Link_PubChem',
      'Stato_arricchimento',
      'Tentativi_arricchimento',
      'Errore',
      'Data_arricchimento',
      'Note',
      'Creato_il',
      'Modificato_il',
      'Eliminato',
    ],
    textColumns: [
      'ID_Sostanza',
      'CAS',
      'CAS_alternativi',
      'Data_arricchimento',
      'Creato_il',
      'Modificato_il',
    ],
    enums: {
      Densita_stato: ENUMS.Densita_stato,
      Stato_arricchimento: ENUMS.Stato_arricchimento,
    },
  },
  Confezioni: {
    columns: [
      'ID_Confezione',
      'ID_Sostanza',
      'Produttore',
      'Codice_prodotto',
      'Lotto',
      'Grado_purezza',
      'Concentrazione',
      'Stato_fisico',
      'Densita_confezione_g_mL',
      'Quantita_iniziale',
      'Quantita_residua',
      'Unita',
      'Soglia_minima',
      'Posizione',
      'Data_arrivo',
      'Data_apertura',
      'Data_scadenza',
      'Stato',
      'SDS_file_id',
      'SDS_url',
      'SDS_revisione',
      'SDS_lingua',
      'Note',
      'Creato_il',
      'Modificato_il',
      'Eliminato',
    ],
    textColumns: [
      'ID_Confezione',
      'ID_Sostanza',
      'Codice_prodotto',
      'Lotto',
      'Data_arrivo',
      'Data_apertura',
      'Data_scadenza',
      'SDS_revisione',
      'Creato_il',
      'Modificato_il',
    ],
    enums: {
      Stato_fisico: ENUMS.Stato_fisico,
      Unita: ENUMS.Unita,
      Stato: ENUMS.Stato_confezione,
    },
  },
  Produttori: {
    columns: [
      'Nome',
      'Alias',
      'Template_SDS',
      'Template_prodotto',
      'Verificato',
      'Note',
    ],
    textColumns: ['Nome'],
    enums: {},
  },
  Posizioni: {
    columns: ['Nome', 'Descrizione', 'Note'],
    textColumns: ['Nome'],
    enums: {},
  },
  Log: {
    columns: ['Timestamp', 'Azione', 'Entita', 'ID', 'Dettagli_JSON'],
    textColumns: ['Timestamp', 'ID'],
    enums: {},
  },
  _Meta: {
    columns: ['Chiave', 'Valore'],
    textColumns: ['Chiave', 'Valore'],
    enums: {},
  },
};

var DEFAULT_PRODUTTORI = [
  {
    Nome: 'Sigma-Aldrich',
    Alias: 'Merck; MilliporeSigma; Sigma; Aldrich; Supelco; Fluka',
    Template_SDS: '',
    Template_prodotto: '',
    Verificato: false,
    Note: 'Usare ricerca ripiego o inserire template verificato',
  },
  {
    Nome: 'TCI',
    Alias: 'Tokyo Chemical Industry',
    Template_SDS: '',
    Template_prodotto: 'https://www.tcichemicals.com/IT/it/p/{codice}',
    Verificato: false,
    Note: 'Template pagina prodotto da verificare',
  },
  {
    Nome: 'Thermo Fisher Scientific',
    Alias: 'Alfa Aesar; Acros Organics; Fisher Scientific; Fisher Chemical',
    Template_SDS: '',
    Template_prodotto: '',
    Verificato: false,
    Note: '',
  },
  {
    Nome: 'Carlo Erba',
    Alias: 'Carlo Erba Reagents',
    Template_SDS: '',
    Template_prodotto: '',
    Verificato: false,
    Note: '',
  },
  {
    Nome: 'VWR',
    Alias: 'Avantor; VWR Chemicals',
    Template_SDS: '',
    Template_prodotto: '',
    Verificato: false,
    Note: '',
  },
  {
    Nome: 'Honeywell',
    Alias: 'Riedel-de Haën; Fluka Honeywell',
    Template_SDS: '',
    Template_prodotto: '',
    Verificato: false,
    Note: '',
  },
  {
    Nome: 'PanReac AppliChem',
    Alias: 'ITW Reagents',
    Template_SDS: '',
    Template_prodotto: '',
    Verificato: false,
    Note: '',
  },
  {
    Nome: 'Altro',
    Alias: '',
    Template_SDS: '',
    Template_prodotto: '',
    Verificato: false,
    Note: 'Voce generica',
  },
];

var DEFAULT_POSIZIONI = [
  { Nome: 'Armadio infiammabili', Descrizione: 'Armadio ventilato per solventi infiammabili', Note: '' },
  { Nome: 'Armadio acidi e basi', Descrizione: 'Armadio per corrosivi', Note: '' },
  { Nome: 'Scaffale sali', Descrizione: 'Scaffale reagenti solidi non pericolosi', Note: '' },
];
