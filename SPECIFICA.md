# SPECIFICA DI PROGETTO — Inventario reagenti di laboratorio chimico

> **Istruzioni per l'agente (leggere prima di tutto)**
>
> Questo documento è la specifica **definitiva** del progetto. Il brainstorming è già stato fatto: le decisioni qui sotto sono prese e **non vanno rimesse in discussione**, né serve proporre alternative.
>
> - Lavora **per fasi** (sezione 14), nell'ordine indicato. Alla fine di ogni fase verifica i criteri di accettazione, fai un commit git e passa alla fase successiva **senza chiedere conferma**.
> - Se qualcosa è ambiguo, scegli **l'opzione più semplice coerente con questa specifica**, annotala in `DECISIONS.md` (una riga: problema → scelta → motivo) e prosegui. Fermati a chiedere **solo** se sei davvero bloccato (es. serve un'azione manuale dell'utente, come un login).
> - **Non aggiungere framework, librerie o servizi** oltre a quelli elencati nella sezione 3. Niente React, niente bundler, niente database esterni, niente servizi a pagamento.
> - **Non inventare mai dati chimici**, URL di produttori o formati di API. I punti marcati **[VERIFICARE]** vanno controllati con una chiamata reale o leggendo la documentazione ufficiale prima di scrivere il codice che ne dipende. Se una verifica fallisce, applica il ripiego indicato.
> - Progetta i parser sui **dati reali**: nella Fase 0 scarichi risposte vere di PubChem in `fixtures/` e scrivi i parser su quelle, non su ipotesi.
> - Per risparmiare crediti: file piccoli e con un solo compito, niente rilettura dell'intero repository a ogni passo, niente download di record PubChem completi (pesano diversi MB: usa sempre `?heading=`), e test dei parser in locale con Node invece di cicli di deploy.
> - **Riferimento grafico**: il file `riferimenti/anteprima_app.html` (aprilo nel browser) mostra l'aspetto atteso di Home, Nuovo reagente, Dettaglio confezione, Scanner ed etichette. Segui layout, gerarchia delle informazioni e palette; i dati che contiene sono di esempio, mentre le icone GHS e i Data Matrix disegnati lì sono finti (in produzione: SVG ufficiali e bwip-js).
> - Lingue: **interfaccia utente in italiano**. Identificatori del codice e commenti in inglese. **Nomi delle colonne del foglio in italiano**, esattamente come in sezione 5.

---

## 1. Obiettivo

Un'app personale (**un solo utente**) per l'inventario dei reagenti di un laboratorio chimico, usabile da **PC e telefono**, a **costo zero** (nessun servizio a pagamento, nessuna carta di credito).

Funzioni principali:
1. Aggiungere un reagente inserendo **CAS oppure nome**. Dal nome il sistema propone i **CAS possibili**; dopo la scelta recupera **in automatico da PubChem** i dati base: massa molare, formula, densità, punti di fusione e di ebollizione, classificazione GHS (pittogrammi, avvertenza, frasi H e P).
2. Registrare per ogni bottiglia fisica: produttore, codice prodotto, lotto, quantità, posizione, date, stato.
3. Tenere aggiornata la **quantità residua** (non serve lo storico dei prelievi, ma ogni modifica finisce nel registro tecnico `Log`).
4. **SDS semi-automatiche**: il sistema genera il link alla scheda di sicurezza del produttore (o una ricerca di ripiego); l'utente scarica il PDF e lo carica dall'app; il PDF viene salvato su Google Drive.
5. **Etichette Data Matrix piccole** da stampare e attaccare alle bottiglie. Scansionandole con lo scanner dell'app si apre direttamente la scheda di quella confezione.
6. Elenco "**Da sistemare**": densità da confermare, SDS mancanti o vecchie, scadenze, quantità sotto soglia, arricchimenti falliti.

Fuori dallo scopo: più utenti e permessi, recupero delle SDS dalle email, storico dei prelievi, IA a runtime (nessuna chiamata a modelli linguistici mentre l'app gira).

---

## 2. Architettura (decisione definitiva)

```
┌──────────────────────────────┐        HTTPS (fetch, POST text/plain)
│  PWA statica (HTML/JS/CSS)   │ ─────────────────────────────────────┐
│  ospitata su GitHub Pages    │                                      │
│  - installabile su telefono  │                                      ▼
│  - scanner Data Matrix       │                     ┌──────────────────────────────┐
│  - stampa etichette          │                     │  Google Apps Script Web App  │
│  - cache locale dei dati     │                     │  (backend JSON, doPost)      │
└──────────────────────────────┘                     │  - API azioni                │
                                                     │  - client PubChem            │
                                                     │  - upload SDS su Drive       │
                                                     │  - trigger: backup, retry    │
                                                     └──────┬──────────────┬────────┘
                                                            │              │
                                                 ┌──────────▼───┐   ┌──────▼─────────────┐
                                                 │ Google Sheet │   │ Google Drive       │
                                                 │ "Inventario" │   │ SDS/  Backup/      │
                                                 └──────────────┘   └────────────────────┘
                                                            │
                                                 UrlFetchApp ▼
                                                 ┌──────────────────────────┐
                                                 │ PubChem PUG REST/PUG View│ (gratuito, senza chiave)
                                                 └──────────────────────────┘
```

**Perché non AppSheet** (non riproporlo):
- lo scanner predefinito di AppSheet **non legge i Data Matrix** (servirebbe Scandit, a pagamento);
- le attività Apps Script dentro le automazioni AppSheet sono documentate come piano Core (a pagamento);
- AppSheet si configura a mano, non si genera con codice.

Con la PWA tutto il progetto è codice, versionato in git e riproducibile.

**Hosting del frontend**: GitHub Pages (gratuito). Il repository può essere pubblico perché **non contiene segreti**: URL del backend e token si inseriscono a runtime nelle Impostazioni dell'app e restano nel browser del dispositivo.

---

## 3. Tecnologie e dipendenze ammesse

### Backend (Google Apps Script)
- Runtime V8, progetto **standalone** gestito con **`clasp`** (`@google/clasp`) da riga di comando.
- Servizi Google: `SpreadsheetApp`, `DriveApp`, `UrlFetchApp` (anche `fetchAll`), `PropertiesService`, `LockService`, `CacheService`, `ScriptApp` (trigger), `Utilities`, `ContentService`.
- Nessuna libreria esterna.

### Frontend (PWA)
- **HTML + CSS + JavaScript vanilla con moduli ES**. **Nessun passaggio di build**, nessun framework.
- Librerie **copiate nel repository** in `frontend/vendor/` (non da CDN a runtime, così l'app funziona anche offline), con versione fissata e annotata in `frontend/vendor/VENDOR.md`:
  1. **bwip-js**, versione stabile più recente, build per browser: genera i Data Matrix in SVG. **[VERIFICARE]** il nome del file browser e l'API `toSVG` nella documentazione della versione scelta.
  2. **barcode-detector** (polyfill dell'API `BarcodeDetector` basato su `zxing-wasm`): serve perché Safari/iOS non ha `BarcodeDetector` nativo. **[VERIFICARE]** come caricare il file `.wasm` da percorso locale (`vendor/`) invece che da CDN.
  3. I **9 pittogrammi GHS ufficiali** in SVG (GHS01…GHS09, pubblico dominio, fonte UNECE/Wikimedia Commons) in `frontend/ghs/`.
- Niente altro.

### Strumenti di sviluppo
- Node.js ≥ 18 solo per: `clasp`, test locali dei parser (`node --test`), script che scarica le fixture.
- Git e GitHub, con GitHub Actions per pubblicare `frontend/` su Pages.

---

## 4. Struttura del repository

```
inventario-lab/
├── README.md                 # cos'è, come si usa (breve)
├── INSTALL.md                # guida passo-passo per l'utente non sviluppatore (sezione 13)
├── DECISIONS.md              # registro delle micro-decisioni prese durante lo sviluppo
├── .github/workflows/pages.yml   # pubblica /frontend su GitHub Pages
├── backend/
│   ├── .clasp.json           # scriptId + "rootDir": "src"
│   ├── src/
│   │   ├── appsscript.json
│   │   ├── Main.js           # doGet / doPost, router delle azioni, envelope delle risposte
│   │   ├── Config.js         # costanti, SCHEMA (unica fonte di verità per fogli e colonne)
│   │   ├── Setup.js          # setup(), migrate(), showToken(), installTriggers()
│   │   ├── Repo.js           # accesso al foglio per NOME di colonna, ID, soft-delete, Log
│   │   ├── Api.js            # implementazione delle azioni (sezione 7)
│   │   ├── PubChem.js        # client HTTP: rate limit, retry, cache
│   │   ├── Parsers.js        # funzioni PURE: CAS, densità, temperature, GHS (testabili in Node)
│   │   ├── ItalianNames.js   # traduzione nomi italiani → inglesi (funzioni pure + dizionari)
│   │   ├── Sds.js            # upload PDF, nomi file, cartelle
│   │   ├── Jobs.js           # backup settimanale, nuovo tentativo sugli arricchimenti in attesa
│   │   └── Tests.js          # runAllTests() eseguibile dall'editor Apps Script
│   ├── test/
│   │   ├── fixtures/         # JSON reali di PubChem (Fase 0)
│   │   ├── parsers.test.js   # node --test
│   │   └── italianNames.test.js
│   └── tools/
│       └── fetch-fixtures.mjs
└── frontend/
    ├── index.html
    ├── manifest.webmanifest
    ├── sw.js                 # service worker: cache della shell + vendor
    ├── css/app.css
    ├── icons/                # icone PWA 192/512
    ├── ghs/GHS01.svg … GHS09.svg
    ├── vendor/ (bwip-js, barcode-detector + wasm, VENDOR.md)
    └── js/
        ├── app.js            # bootstrap, router a hash
        ├── api.js            # client del backend (POST text/plain, token, timeout, errori)
        ├── store.js          # cache locale (IndexedDB o localStorage), getAll, aggiornamenti
        ├── search.js         # ricerca lato client, normalizzazione accenti
        ├── units.js          # conversioni g/mL/mol, parsing numeri con virgola
        ├── sdsLinks.js       # costruzione link SDS dai template dei produttori
        ├── scanner.js        # fotocamera + BarcodeDetector (polyfill)
        ├── labels.js         # layout etichette + bwip-js
        ├── ui.js             # piccoli helper DOM, toast, modali
        └── views/            # home.js, scan.js, confezione.js, sostanza.js, nuovo.js,
                              # etichette.js, daSistemare.js, impostazioni.js
```

**Nota per Apps Script**: tutti i file `.js` condividono lo scope globale e l'ordine di caricamento non è garantito. Niente codice a livello globale che dipenda da altri file: solo dichiarazioni di funzioni e costanti letterali.
**Trucco per i test in Node**: alla fine di `Parsers.js` e `ItalianNames.js` aggiungi
`if (typeof module !== 'undefined') module.exports = { ... };`
In Apps Script `module` non esiste e la riga viene ignorata; in Node permette `require` nei test.

---

## 5. Modello dati (Google Sheet "Inventario")

### Regole generali (obbligatorie)
1. **Lo `SCHEMA` in `Config.js` è l'unica fonte di verità**: fogli, colonne, tipi e colonne da formattare come testo. `setup()` e `migrate()` lo usano.
2. Il codice accede alle colonne **sempre per nome dell'intestazione**, mai per indice fisso. Le migrazioni **aggiungono colonne in fondo**: non riordinano e non cancellano.
3. **ID generati dal backend**, sotto `LockService`, con contatori nel foglio `_Meta`:
   - Sostanze: `S` + 5 cifre (`S00001`)
   - Confezioni: `C` + 5 cifre (`C00001`). Formato corto per tenere il Data Matrix piccolo.
4. **Mai cancellare righe**: si usa `Eliminato = TRUE` (soft delete). Una confezione finita diventa `ESAURITO`, una buttata `SMALTITO`.
5. Colonne **formattate come testo semplice (`@`) in `setup()`**: tutti gli ID, `CAS`, `CAS_alternativi`, `Codice_prodotto`, `Lotto`, tutte le date. Motivo: Sheets potrebbe convertire un CAS in data o togliere gli zeri iniziali dai codici prodotto.
6. **Date** salvate come testo ISO `YYYY-MM-DD`, timestamp come ISO completo (`2026-12-17T10:31:00+01:00`). Fuso orario del progetto: `Europe/Rome`.
7. **Numeri** salvati come numeri JS. Il frontend accetta sia `1,19` sia `1.19` e normalizza prima di inviare.
8. Prevenire l'**iniezione di formule**: ogni stringa scritta dall'utente che inizia con `=`, `+`, `-` o `@` viene salvata con un apostrofo iniziale (solo i campi stringa, non i numeri).
9. Ogni scrittura aggiorna `Modificato_il` e aggiunge una riga a `Log`.

### Foglio `Sostanze` (una riga per composto)

| Colonna | Tipo | Origine | Note |
|---|---|---|---|
| ID_Sostanza | testo | backend | `S00001` |
| Nome | testo | utente | nome scelto dall'utente, di solito in italiano |
| Nome_PubChem | testo | PubChem | `Title` |
| Nome_IUPAC | testo | PubChem | |
| CAS | testo | utente/PubChem | CAS principale scelto, checksum valido |
| CAS_alternativi | testo | PubChem | altri CAS validi trovati, separati da `; ` |
| CID | numero | PubChem | vuoto per sostanze manuali |
| Formula | testo | PubChem | |
| Massa_molare_g_mol | numero | PubChem | `MolecularWeight` (PubChem la restituisce come stringa: convertire) |
| SMILES | testo | PubChem | **[VERIFICARE]** il nome attuale della proprietà: PubChem ha rinominato le proprietà SMILES (es. `SMILES` / `ConnectivitySMILES` al posto di `IsomericSMILES` / `CanonicalSMILES`). Gestire entrambe le varianti. |
| InChIKey | testo | PubChem | |
| Densita_g_mL | numero | PubChem→utente | valore scelto |
| Densita_stato | enum | backend/utente | `DA_CONFERMARE`, `CONFERMATA`, `MANUALE`, `ASSENTE` |
| Densita_candidati | testo JSON | PubChem | `[{value, tempC, raw}]` tutti i valori interpretati |
| T_fusione_C | numero | PubChem | indicativa |
| T_ebollizione_C | numero | PubChem | indicativa |
| Punto_infiammabilita_C | numero | PubChem | indicativo |
| Proprieta_raw | testo JSON | PubChem | stringhe originali di fusione/ebollizione/infiammabilità (per controllo) |
| GHS_pittogrammi | testo | PubChem | es. `GHS02,GHS07` |
| GHS_avvertenza | testo | PubChem | `Pericolo` / `Attenzione` (tradotto da Danger/Warning) |
| Frasi_H | testo | PubChem | es. `H225,H319` (solo codici) |
| Frasi_P | testo | PubChem | es. `P210,P233,P305+P351+P338` |
| GHS_fonte | testo | PubChem | nome della fonte usata (es. ECHA C&L) |
| Link_PubChem | testo | backend | `https://pubchem.ncbi.nlm.nih.gov/compound/{CID}` |
| Stato_arricchimento | enum | backend | `IN_ATTESA`, `OK`, `PARZIALE`, `NON_TROVATO`, `MANUALE`, `ERRORE` |
| Tentativi_arricchimento | numero | backend | per i nuovi tentativi automatici |
| Errore | testo | backend | ultimo messaggio d'errore |
| Data_arricchimento | testo ISO | backend | |
| Note | testo | utente | |
| Creato_il, Modificato_il | testo ISO | backend | |
| Eliminato | booleano | backend | |

### Foglio `Confezioni` (una riga per bottiglia fisica)

| Colonna | Tipo | Note |
|---|---|---|
| ID_Confezione | testo | `C00001`, è il contenuto del Data Matrix |
| ID_Sostanza | testo | riferimento a `Sostanze` |
| Produttore | testo | riferimento a `Produttori.Nome` |
| Codice_prodotto | testo | codice catalogo del produttore |
| Lotto | testo | |
| Grado_purezza | testo | es. `ACS reagent, ≥99.5%` |
| Concentrazione | testo | per le soluzioni, es. `37% p/p`, `96% v/v`, `1 M` |
| Stato_fisico | enum | `SOLIDO`, `LIQUIDO`, `SOLUZIONE`, `GAS`, `ALTRO` |
| Densita_confezione_g_mL | numero | **ha la precedenza** su quella della sostanza (soluzioni, miscele) |
| Quantita_iniziale | numero | |
| Quantita_residua | numero | |
| Unita | enum | `mg`, `g`, `kg`, `mL`, `L` |
| Soglia_minima | numero | stessa unità; vuoto = nessun avviso |
| Posizione | testo | riferimento a `Posizioni.Nome` |
| Data_arrivo | testo ISO | |
| Data_apertura | testo ISO | |
| Data_scadenza | testo ISO | |
| Stato | enum | `SIGILLATO`, `APERTO`, `ESAURITO`, `SMALTITO` |
| SDS_file_id | testo | ID del file su Drive |
| SDS_url | testo | link di visualizzazione su Drive |
| SDS_revisione | testo ISO | data di revisione scritta sulla SDS (inserita dall'utente) |
| SDS_lingua | testo | default `it` |
| Note | testo | |
| Creato_il, Modificato_il | testo ISO | |
| Eliminato | booleano | |

### Foglio `Produttori`

| Colonna | Note |
|---|---|
| Nome | es. `Sigma-Aldrich` (chiave) |
| Alias | nomi alternativi separati da `;` (es. `Merck; MilliporeSigma; Sigma`), usati per l'autocompletamento |
| Template_SDS | URL con segnaposto `{codice}`, `{cas}`, `{marchio}`, `{lotto}`; vuoto se non noto |
| Template_prodotto | URL della pagina prodotto, stessi segnaposto; facoltativo |
| Verificato | booleano: `TRUE` solo se il template è stato provato con un prodotto reale |
| Note | |

### Foglio `Posizioni`
`Nome` (chiave, es. `Armadio infiammabili – ripiano 2`), `Descrizione`, `Note`.

### Foglio `Log`
`Timestamp`, `Azione` (es. `updateConfezione`), `Entita`, `ID`, `Dettagli_JSON` (per le modifiche: `{campo: [prima, dopo]}`).

### Foglio `_Meta`
Chiave/valore: `schema_version`, `next_S`, `next_C`, `created_at`.

### Script Properties (non nel foglio)
`SPREADSHEET_ID`, `FOLDER_ROOT_ID`, `FOLDER_SDS_ID`, `FOLDER_BACKUP_ID`, `API_TOKEN`.

---

## 6. Backend: requisiti tecnici

### 6.1 `appsscript.json`
- `"timeZone": "Europe/Rome"`, `"runtimeVersion": "V8"`, `"exceptionLogging": "STACKDRIVER"`.
- `"webapp": { "executeAs": "USER_DEPLOYING", "access": "ANYONE_ANONYMOUS" }`. È necessario perché la PWA su un altro dominio non può usare il login Google; la sicurezza è data dal token (6.3).
- `oauthScopes` espliciti: `spreadsheets`, `drive`, `script.external_request`, `script.scriptapp`.

### 6.2 `setup()` (idempotente: si può rilanciare senza danni)
1. Crea, se non esistono, la cartella Drive `Inventario Laboratorio` con le sottocartelle `SDS` e `Backup`.
2. Crea il foglio `Inventario` dentro la cartella, con tutti i fogli e le intestazioni dello `SCHEMA`, riga di intestazione bloccata, formati testo dove previsto e convalida dati sulle colonne enum.
3. Precompila `Produttori` con la lista della sezione 9 (`Verificato = FALSE` dove indicato) e `Posizioni` con 2–3 esempi modificabili.
4. Genera `API_TOKEN` (due `Utilities.getUuid()` concatenati senza trattini) se non esiste, e salva tutti gli ID nelle Script Properties.
5. Installa i trigger (6.8).
6. Scrive nei log di esecuzione l'URL del foglio e il token, con l'istruzione "copia questo token nelle Impostazioni dell'app".

Aggiungi anche `showToken()` (riscrive il token nei log), `rotateToken()` (genera un nuovo token e invalida subito il vecchio: da usare se si perde un telefono o si sospetta una fuga; dopo va reinserito nelle Impostazioni di ogni dispositivo) e `migrate()` (aggiunge fogli e colonne mancanti secondo lo `SCHEMA` e aggiorna `schema_version`).

### 6.3 Protocollo HTTP
- **Tutte** le chiamate sono `POST` con `Content-Type: text/plain;charset=utf-8`. Il corpo è una stringa JSON: `{ "token": "...", "action": "...", "params": {...} }`. Usare `text/plain` evita la richiesta preflight CORS, che Apps Script non gestisce. Il backend legge `e.postData.contents`.
- `doGet` risponde solo a `?action=ping` senza dati sensibili (serve per i test).
- Risposta sempre JSON con `ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON)`:
  - successo: `{ "ok": true, "data": ..., "serverTime": "..." }`
  - errore: `{ "ok": false, "error": { "code": "CAS_INVALID", "message": "Messaggio in italiano per l'utente" } }`
- Token errato o mancante → `{ ok:false, error:{ code:"UNAUTHORIZED" } }`. Il token non va mai scritto nei log del Log sheet.
- Il fetch del frontend deve seguire i redirect (comportamento predefinito): Apps Script risponde con un redirect verso `script.googleusercontent.com`.
- Codici d'errore minimi: `UNAUTHORIZED`, `BAD_REQUEST`, `NOT_FOUND`, `CAS_INVALID`, `PUBCHEM_NOT_FOUND`, `PUBCHEM_UNAVAILABLE`, `LOCK_TIMEOUT`, `FILE_TOO_LARGE`, `INTERNAL`.

### 6.4 Concorrenza e prestazioni
- Ogni azione che scrive prende `LockService.getScriptLock().waitLock(15000)`; se scade → `LOCK_TIMEOUT`.
- Lettura: una sola `getDataRange().getValues()` per foglio a richiesta, poi mappa in oggetti `{nomeColonna: valore}`.
- Scrittura: aggiornare **solo la riga interessata** con un singolo `setValues`; per gli inserimenti usare `appendRow` o `setValues` sulla prima riga libera.

### 6.5 Client PubChem (`PubChem.js`)
Basi URL:
- PUG REST: `https://pubchem.ncbi.nlm.nih.gov/rest/pug`
- PUG View: `https://pubchem.ncbi.nlm.nih.gov/rest/pug_view`

Regole d'uso di PubChem (vincolanti): **massimo 5 richieste al secondo e 400 al minuto**.
- `UrlFetchApp.fetch` / `fetchAll` con `muteHttpExceptions: true`.
- `fetchAll` a blocchi di **massimo 4 richieste**, con `Utilities.sleep(250)` tra un blocco e l'altro.
- HTTP 503 o `PUGREST.ServerBusy` → nuovo tentativo con attesa crescente (1 s, 2 s, 4 s), poi `PUBCHEM_UNAVAILABLE`.
- HTTP 404 o `PUGREST.NotFound` → "non trovato", non è un errore di sistema.
- Cache delle risposte con `CacheService.getScriptCache()`: chiave = hash dell'URL, durata 6 ore, solo se il valore è sotto ~90 KB.
- I nomi vanno codificati con `encodeURIComponent`. Per nomi con `/` o caratteri problematici usare la variante POST di PUG REST (`/compound/name/cids/JSON` con corpo `name=...`).

**Chiamate da usare** (esempi con CID 702 = etanolo):
| Scopo | Endpoint |
|---|---|
| Nome o CAS → CID | `GET /rest/pug/compound/name/{query}/cids/JSON` (trova il CAS perché i CAS sono tra i sinonimi) |
| Se 0 risultati per un nome | stessa chiamata con `?name_type=word` |
| CAS → CID (ripiego) | `GET /rest/pug/compound/xref/RN/{cas}/cids/JSON` **[VERIFICARE]**; se non funziona, ometterlo |
| Proprietà (più CID insieme) | `GET /rest/pug/compound/cid/{cid1,cid2,...}/property/Title,MolecularFormula,MolecularWeight,IUPACName,InChIKey,SMILES/JSON` **[VERIFICARE i nomi delle proprietà SMILES]** |
| Sinonimi (più CID insieme) | `GET /rest/pug/compound/cid/{cid1,cid2,...}/synonyms/JSON` |
| Immagine della struttura | `https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/{cid}/PNG?image_size=300x300`, usata direttamente come `<img src>` nel frontend, non salvata |
| Sezioni di PUG View | `GET /rest/pug_view/data/compound/{cid}/JSON?heading={Heading}` con `Heading` ∈ `Density`, `Melting Point`, `Boiling Point`, `Flash Point`, `GHS Classification`, `CAS` |
| Pagina web | `https://pubchem.ncbi.nlm.nih.gov/compound/{cid}` |

**Non scaricare mai** il record PUG View completo senza `?heading=`.

### 6.6 Ricerca e candidati (`searchCompound`)
Input: una stringa `query`.
1. **Riconoscimento del CAS**: se `query.trim()` corrisponde a `^\d{2,7}-\d{2}-\d$`, verifica il checksum. Se non è valido → errore `CAS_INVALID` ("Il CAS inserito non è valido: controlla le cifre").
   - Algoritmo del checksum: togli i trattini; l'ultima cifra è il controllo; le altre cifre, lette da destra verso sinistra, si moltiplicano per 1, 2, 3, …; la somma modulo 10 deve essere uguale alla cifra di controllo. Esempio: `64-17-5` → 7·1 + 1·2 + 4·3 + 6·4 = 45 → 45 mod 10 = 5 ✓; `64-17-6` ✗.
2. **CAS valido**: CID tramite `name/{cas}/cids`. Se arrivano più CID (succede con idrati, sali, miscele), restituisci tutti i candidati (al massimo 5).
3. **Nome**: lista di nomi da provare, in ordine:
   a. la query così com'è;
   b. la traduzione italiano→inglese di `ItalianNames.js` (6.7), se diversa;
   c. per ciascuno, prima `name_type` completo, poi `word`.
   Ti fermi al primo tentativo che restituisce CID e prendi **al massimo i primi 5 CID** nell'ordine di PubChem.
4. Per i CID trovati: **1 chiamata proprietà + 1 chiamata sinonimi** (multi-CID), poi costruisci i candidati:
   ```json
   {
     "queryType": "name",
     "tried": ["acido solforico", "sulfuric acid"],
     "candidates": [
       {
         "cid": 1118,
         "title": "Sulfuric Acid",
         "iupac": "sulfuric acid",
         "formula": "H2SO4",
         "mw": 98.08,
         "casList": [ {"cas": "7664-93-9", "primary": true} ],
         "imageUrl": "https://pubchem.ncbi.nlm.nih.gov/rest/pug/compound/cid/1118/PNG?image_size=300x300",
         "existingSostanzaId": null
       }
     ]
   }
   ```
5. **CAS dai sinonimi**: filtra i sinonimi con la regex del CAS **e** il checksum. Se ce ne sono più di uno, `primary` è: il CAS cercato (se la query era un CAS), altrimenti il primo nell'ordine dei sinonimi. In fase di arricchimento si può confermare con `heading=CAS` di PUG View, prendendo il CAS citato dal maggior numero di fonti.
6. `existingSostanzaId`: se nel foglio esiste già una sostanza non eliminata con lo stesso CID o lo stesso CAS, il frontend propone di **usare quella esistente** invece di crearne un duplicato.
7. Nessun risultato → `candidates: []` e messaggio: "Nessun composto trovato. Prova con il nome inglese o con il CAS, oppure inserisci la sostanza manualmente."

### 6.7 Nomi italiani (`ItalianNames.js`)
PubChem è in inglese: "acido solforico" o "cloruro di sodio" non vengono trovati. Serve un traduttore **a regole e dizionari**, deterministico, **senza IA**:
- Funzioni pure: `normalize(s)` (minuscole, niente accenti, spazi compressi) e `translateItalianName(s)` → stringa inglese oppure `null`.
- Dizionari in oggetti letterali facili da estendere:
  - **Acidi**: `acido X` → `X acid` con una tabella esplicita: solforico→sulfuric, cloridrico→hydrochloric, nitrico→nitric, fosforico→phosphoric, acetico→acetic, citrico→citric, ossalico→oxalic, formico→formic, borico→boric, fluoridrico→hydrofluoric, bromidrico→hydrobromic, perclorico→perchloric, solforoso→sulfurous, nitroso→nitrous, lattico→lactic, tartarico→tartaric, benzoico→benzoic, salicilico→salicylic, ascorbico→ascorbic, stearico→stearic, oleico→oleic, tricloroacetico→trichloroacetic, cromico→chromic, carbonico→carbonic.
  - **Sali**: `<anione> di <catione>` → `<cation> <anion>`, eventuale stato di ossidazione tra parentesi da conservare: `solfato di rame(II)` → `copper(II) sulfate`.
    Anioni: cloruro→chloride, bromuro→bromide, ioduro→iodide, fluoruro→fluoride, solfato→sulfate, solfito→sulfite, solfuro→sulfide, tiosolfato→thiosulfate, nitrato→nitrate, nitrito→nitrite, carbonato→carbonate, bicarbonato/idrogenocarbonato→bicarbonate, fosfato→phosphate, idrogenofosfato→hydrogen phosphate, diidrogenofosfato→dihydrogen phosphate, acetato→acetate, citrato→citrate, ossalato→oxalate, tartrato→tartrate, idrossido→hydroxide, ossido→oxide, perossido→peroxide, permanganato→permanganate, cromato→chromate, dicromato→dichromate, clorato→chlorate, perclorato→perchlorate, ipoclorito→hypochlorite, cianuro→cyanide, tiocianato→thiocyanate, silicato→silicate, borato→borate, formiato→formate, benzoato→benzoate.
    Cationi: sodio→sodium, potassio→potassium, litio→lithium, calcio→calcium, magnesio→magnesium, bario→barium, stronzio→strontium, alluminio→aluminum, ammonio→ammonium, rame→copper, ferro→iron, zinco→zinc, argento→silver, oro→gold, piombo→lead, stagno→tin, mercurio→mercury, manganese→manganese, nichel→nickel, cobalto→cobalt, cromo→chromium, cadmio→cadmium, platino→platinum, palladio→palladium, titanio→titanium. Gruppi organici per gli esteri: metile→methyl, etile→ethyl, propile→propyl, isopropile→isopropyl, butile→butyl, benzile→benzyl, fenile→phenyl (così `acetato di etile` → `ethyl acetate`).
  - **Idrati**: suffisso `pentaidrato`/`eptaidrato`/`esaidrato`/`diidrato`/`monoidrato`/`decaidrato`/`triidrato`/`tetraidrato` → `pentahydrate`, `heptahydrate`, `hexahydrate`, `dihydrate`, `monohydrate`, `decahydrate`, `trihydrate`, `tetrahydrate`; anche `anidro` → `anhydrous`.
  - **Nomi comuni diretti**: etanolo→ethanol, metanolo→methanol, propanolo/1-propanolo→1-propanol, isopropanolo/2-propanolo/alcol isopropilico→isopropanol, butanolo→1-butanol, acetone→acetone, acetonitrile→acetonitrile, toluene→toluene, benzene→benzene, xilene→xylene, esano/n-esano→hexane, eptano→heptane, pentano→pentane, cicloesano→cyclohexane, diclorometano/cloruro di metilene→dichloromethane, cloroformio→chloroform, tetracloruro di carbonio→carbon tetrachloride, etere dietilico/etere etilico→diethyl ether, tetraidrofurano/THF→tetrahydrofuran, dimetilsolfossido/DMSO→dimethyl sulfoxide, dimetilformammide/DMF→dimethylformamide, glicerolo/glicerina→glycerol, glicole etilenico→ethylene glycol, acqua ossigenata/perossido di idrogeno→hydrogen peroxide, ammoniaca→ammonia, idrossido di ammonio→ammonium hydroxide, urea→urea, glucosio→glucose, saccarosio→sucrose, fenolftaleina→phenolphthalein, metilarancio→methyl orange, blu di metilene→methylene blue, iodio→iodine, zolfo→sulfur, carbone attivo→activated charcoal, EDTA→edetic acid, formaldeide→formaldehyde, fenolo→phenol, anilina→aniline, piridina→pyridine, naftalene→naphthalene, amido→starch, cloruro di sodio→sodium chloride (questo funziona già con le regole), soda caustica→sodium hydroxide, potassa caustica→potassium hydroxide, candeggina→sodium hypochlorite, bicarbonato→sodium bicarbonate.
- `translateItalianName` prova nell'ordine: dizionario diretto → regola acidi → regola sali/esteri (con eventuale idrato) → `null`.
- Test in `italianNames.test.js` per tutti gli esempi sopra.
- Nel frontend, quando la ricerca ha usato la traduzione, mostra "Cercato anche come: *sulfuric acid*".

### 6.8 Arricchimento (`createSostanza` / `reenrichSostanza`)
Dopo la scelta del candidato (CID + CAS scelto + nome dell'utente):
1. Crea subito la riga con `Stato_arricchimento = IN_ATTESA`, così non si perde nulla se PubChem fallisce.
2. Lancia in parallelo (blocchi da 4) le chiamate: proprietà, `Density`, `Melting Point`, `Boiling Point`, `Flash Point`, `GHS Classification` (sinonimi e CAS se servono).
3. Applica i parser (6.9) e aggiorna la riga. Stato finale:
   - `OK` se ci sono almeno proprietà base e GHS (anche "nessuna classificazione");
   - `PARZIALE` se manca qualcosa per errore;
   - `ERRORE` con messaggio se PubChem non risponde.
   Una sezione PUG View assente (404) **non è un errore**: per esempio nessuna densità → `Densita_stato = ASSENTE`.
4. **Densità: mai confermata in automatico.** Stato `DA_CONFERMARE` con il valore proposto; l'utente conferma o corregge dall'app.
5. Trigger `retryPendingEnrichments` ogni 30 minuti: riprova le sostanze `IN_ATTESA` o `ERRORE` con `Tentativi_arricchimento < 5`.

**Sostanza manuale** (miscele, kit, tamponi, prodotti non presenti su PubChem): `createSostanza` con `manual: true` e i campi inseriti dall'utente. `Stato_arricchimento = MANUALE`, nessuna chiamata a PubChem.

### 6.9 Parser (`Parsers.js`, funzioni pure, testate su fixture reali)
Struttura generica di PUG View: `Record.Section[] → Section[] → Information[]`, con valori in `Value.StringWithMarkup[].String`, oppure `Value.Number[]` con `Value.Unit`. Ogni `Information` ha `ReferenceNumber`, collegato a `Record.Reference[]` (che contiene `SourceName`). **Scrivi una funzione ricorsiva `collectInformation(json, headingName)`** che restituisca tutte le `Information` sotto la sezione cercata, insieme al nome della fonte. **Verifica la struttura sulle fixture** prima di fidarti di questa descrizione.

**Densità** → `{ chosen, candidates: [{value, tempC, raw}] }`
- Testi tipici: `"0.7893 g/cu cm at 20 °C"`, `"1.049 g/cm³ at 25 °C"`, `"Relative density (water = 1): 0.79"`, `"Specific gravity: 1.84"`, `"0.78-0.79"`, `"49.3 lb/cu ft"`, `"1.19 g/mL (37% solution)"`.
- Scarta i testi che parlano di vapore o aria (`vapor`, `air = 1`, `Relative vapor density`) e quelli riferiti a soluzioni (`solution`, `%`), che restano solo in `raw`.
- Unità: `g/cm3`, `g/cu cm`, `g/mL`, `g/cc`, `kg/L` → così come sono; `kg/m3` → ÷1000; `lb/cu ft` → ×0.0160185; densità relativa o specific gravity → valore numerico come g/mL. Un intervallo `a-b` → media.
- Temperatura: estrai `at X °C` (converti °F e K).
- `chosen`: la mediana dei valori con temperatura tra 15 e 25 °C; se non ce ne sono, la mediana di tutti; arrotonda a 4 cifre significative.
- Valori impossibili (< 0.05 o > 25 g/mL per solidi e liquidi) → scartati.

**Temperature** (fusione, ebollizione, infiammabilità) → `{ valueC, raw[] }`
- `"-114.1 °C"`, `"173.1 °F"`, `"351.44 K"`, `"78.29 °C at 760 mm Hg"`, `"decomposes"`, `"117-118 °C"`. Converti tutto in °C; intervallo → media; le ebollizioni a pressione diversa da ~760 mmHg / 101 kPa vanno escluse da `valueC` ma tenute in `raw`. `valueC` = mediana, arrotondata a 1 decimale.

**GHS** → `{ pictograms[], signal, hCodes[], pCodes[], source }`
- Raggruppa le `Information` di `GHS Classification` per `ReferenceNumber`. Scegli il gruppo la cui fonte contiene `European Chemicals Agency` o `ECHA` (la più pertinente per l'Italia); se non c'è, il primo gruppo con pittogrammi.
- Pittogrammi: dai `Markup[].URL` del tipo `.../GHS02.svg` estrai `GHS02`; elenco senza duplicati, ordinato.
- Avvertenza: `Danger` → `Pericolo`, `Warning` → `Attenzione`.
- Frasi H: regex `\b(EU)?H\d{3}[A-Za-z]{0,2}\b` sulle stringhe delle "Hazard Statements". Se compare una percentuale `(xx.x%)`, tieni la frase solo se ≥ `GHS_SOGLIA_PERCENTUALE` (costante, default 10). Niente duplicati, ordinate.
- Frasi P: regex `P\d{3}(?:\+P\d{3})*` sulla stringa dei codici precauzionali.
- Nessuna sezione GHS (404) → array vuoti e `signal = ""`. In interfaccia: "Nessuna classificazione GHS su PubChem".

### 6.10 SDS (`Sds.js`)
- `uploadSds`: riceve base64, nome, MIME (solo `application/pdf`), dimensione massima **15 MB** (altrimenti `FILE_TOO_LARGE`).
- Crea il file in `SDS/` con nome `{CAS}_{Produttore}_{Codice_prodotto}_rev{SDS_revisione}.pdf`, sanificato (caratteri non alfanumerici → `-`).
- Salva `SDS_file_id`, `SDS_url` (`https://drive.google.com/file/d/{id}/view`), `SDS_revisione`, `SDS_lingua`.
- Opzione `applyToSameProduct`: collega lo stesso file a tutte le confezioni non eliminate con stesso `Produttore` + `Codice_prodotto` e restituisce gli ID aggiornati.
- Il file resta **privato** sul Drive dell'utente: niente condivisione pubblica. Dal telefono si apre perché l'utente è già collegato a Google.

### 6.11 Job pianificati (`Jobs.js`, installati da `installTriggers()` senza duplicati)
- `weeklyBackup` (domenica notte): copia il foglio in `Backup/` con nome `Inventario_backup_YYYY-MM-DD`, tiene le ultime **8** copie e sposta nel cestino le più vecchie.
- `retryPendingEnrichments`: ogni 30 minuti (6.8).

### 6.12 Test del backend
- `test/parsers.test.js` e `test/italianNames.test.js` con `node --test`, sulle fixture.
- `Tests.js → runAllTests()` dall'editor Apps Script: checksum CAS, una ricerca reale per nome (`ethanol`), una per CAS (`7647-01-0`), una con nome italiano (`acido solforico`). Esito nei log.

---

## 7. API: elenco delle azioni

Tutte via `POST {token, action, params}`. Ogni azione che scrive restituisce il record aggiornato (oggetto con i nomi delle colonne come chiavi).

| Azione | Parametri | Restituisce |
|---|---|---|
| `ping` | — | `{version, schemaVersion}` |
| `getAll` | — | `{sostanze[], confezioni[], produttori[], posizioni[], meta}`; non include le righe con `Eliminato=TRUE` |
| `searchCompound` | `{query}` | 6.6 |
| `createSostanza` | `{cid, cas, nome}` oppure `{manual:true, ...campi}` | sostanza |
| `reenrichSostanza` | `{id}` | sostanza |
| `updateSostanza` | `{id, patch}` (es. conferma densità: `{Densita_g_mL: 1.19, Densita_stato: "CONFERMATA"}`) | sostanza |
| `deleteSostanza` | `{id}` (soft; rifiutata se ha confezioni attive) | `{id}` |
| `createConfezione` | `{ID_Sostanza, Produttore, Codice_prodotto, ...}` | confezione |
| `updateConfezione` | `{id, patch}` | confezione |
| `setQuantita` | `{id, mode: "set"\|"delta", value}` | confezione; se il residuo arriva a 0 la risposta include `suggestEsaurito: true`. Residuo negativo → `BAD_REQUEST` |
| `deleteConfezione` | `{id}` (soft) | `{id}` |
| `uploadSds` | `{confezioneId, filename, base64, revisione, lingua, applyToSameProduct}` | `{fileId, url, updatedIds[]}` |
| `upsertProduttore` | `{Nome, ...}` | produttore |
| `upsertPosizione` | `{Nome, ...}` | posizione |

Le patch accettano solo le colonne modificabili dall'utente. ID, date di sistema e `Stato_arricchimento` si ignorano senza errore.
Validazioni: CAS con checksum, `Unita` ed enum nei valori ammessi, numeri ≥ 0, date ISO valide.

---

## 8. Frontend (PWA)

### 8.1 Principi
- Mobile-first, pulsanti grandi (si usa con i guanti), alto contrasto, tema chiaro e scuro secondo il sistema.
- Router a hash: `#/`, `#/scan`, `#/c/C00042`, `#/s/S00007`, `#/nuovo`, `#/etichette`, `#/da-sistemare`, `#/impostazioni`.
- **Dati**: all'avvio `getAll`, salvato in cache locale (IndexedDB con un piccolo wrapper scritto a mano, oppure localStorage se i dati stanno sotto ~4 MB). La ricerca avviene **lato client** sulla cache. Dopo ogni scrittura si aggiorna il record in cache con la risposta del server. Pulsante "Sincronizza" e aggiornamento automatico all'apertura.
- **Offline (fase 1)**: con la rete assente la cache è consultabile in sola lettura, con un banner "Offline: dati del {data}". Le scritture sono disabilitate con un messaggio chiaro.
- Service worker: mette in cache la shell (`index.html`, css, js, vendor, ghs, icone) con versione nel nome della cache. Ogni rilascio incrementa la versione.
- Numeri: input `inputmode="decimal"`; si accettano `,` e `.`; si mostrano in formato italiano (virgola).
- Le **chiamate lente** (ricerca PubChem, arricchimento: 3–15 s) mostrano uno spinner con testo ("Cerco su PubChem…") e un timeout lato client di 60 s.
- Nessun dato sensibile nel codice. URL del backend e token si salvano in `localStorage` dalla schermata Impostazioni.

### 8.2 Schermate

**Home `#/`**
- Barra di ricerca grande. Cerca in: Nome, Nome_PubChem, Nome_IUPAC, CAS, Formula, ID (S/C), Produttore, Codice_prodotto, Lotto, Posizione. Insensibile a maiuscole e accenti. Risultati raggruppati per sostanza con le loro confezioni. Ogni oggetto/confezione in elenco ha accanto un pulsante rapido (**🏷 Etichetta**) per generare subito la sua etichetta.
- Pulsanti grandi: **Scansiona**, **+ Nuovo reagente**.
- Riquadro "**Da sistemare (N)**" con collegamento a `#/da-sistemare`.
- Filtri rapidi: posizione, stato.

**Scanner `#/scan`**
- Fotocamera posteriore (`getUserMedia({video:{facingMode:"environment"}})`), rilevamento ogni ~150 ms con `BarcodeDetector` (formati `data_matrix` e `qr_code`), pulsante torcia se il dispositivo lo supporta.
- Dal testo letto estrai l'ID con la regex `/C\d{5}/i`: funziona sia se il codice contiene solo `C00042`, sia se contiene un URL che termina con `#/c/C00042`. Trovato → vibrazione breve e navigazione a `#/c/C00042`.
- Campo di ripiego "Digita l'ID".
- Suggerimento a schermo: "Avvicina il telefono a 8–12 cm".

**Dettaglio confezione `#/c/:id`**
- In alto: nome, CAS, pittogrammi GHS (SVG locali), avvertenza.
- **Quantità residua in grande** con le azioni:
  - "Imposta residuo" (nuovo valore);
  - "Preleva" (valore da sottrarre);
  - informazioni calcolate: equivalente in massa o volume grazie alla densità (quella della confezione, se presente, altrimenti quella della sostanza, solo se confermata) e moli `n = m / M`, solo per sostanze pure (non per `SOLUZIONE`).
  - Arrivati a 0 → "Segnare come esaurita?".
- Dati della confezione: produttore, codice, lotto, grado, concentrazione, posizione, date, stato, tutti modificabili.
- **Sezione SDS**:
  - se c'è un PDF: "Apri SDS (rev. 2025-03-14)" e, se la revisione è più vecchia di `SDS_ANNI_AVVISO` (default 3), l'avviso "SDS da ricontrollare";
  - sempre: "Cerca SDS del produttore" (link da `sdsLinks.js`, sezione 9) e "Carica PDF" (file picker `accept="application/pdf"`, campo data di revisione obbligatorio, casella "Applica a tutte le confezioni dello stesso prodotto").
- Frasi H e P con i codici; testo d'avviso fisso: "Classificazione indicativa da PubChem. Fa fede la SDS del fornitore."
- Pulsanti "Vai alla sostanza", "Aggiungi alla coda etichette".

**Dettaglio sostanza `#/s/:id`**
- Immagine della struttura (URL PNG di PubChem; con l'app offline non si vede), formula, massa molare, IUPAC, CAS principale e alternativi, link a PubChem.
- **Densità** con il suo stato. Se `DA_CONFERMARE`: elenco dei candidati con il testo originale e pulsanti "Usa questo valore" / "Inserisci manualmente". Per conferma o modifica si chiama `updateSostanza`.
- Temperature indicative e GHS completo.
- Elenco delle confezioni con il **totale disponibile** (somma convertita in grammi con la densità quando serve; se manca la densità, totali separati per unità).
- Pulsanti "Aggiungi confezione", "Ricarica dati da PubChem", "Modifica".

**Procedura guidata "Nuovo reagente" `#/nuovo`**
1. **Ricerca**: un campo "Nome o CAS".
   - Se è un CAS non valido → errore immediato lato client (stesso algoritmo del checksum).
   - Altrimenti `searchCompound`. I candidati si mostrano come card: immagine, titolo, formula, massa molare, CAS (se più di uno, scelta a pulsanti) e "Già in inventario" quando `existingSostanzaId` è presente.
   - Pulsante "Non è su PubChem → inserimento manuale".
2. **Scelta**: se la sostanza esiste già si salta alla confezione; altrimenti il campo "Nome da usare" è precompilato con la query dell'utente se in italiano, altrimenti con il titolo PubChem. Poi `createSostanza` con spinner.
3. **Confezione**:
   - campi: produttore con autocompletamento da `Produttori` e alias, e possibilità di crearne uno nuovo; codice prodotto; lotto; grado/purezza; stato fisico; concentrazione (visibile se `SOLUZIONE`); quantità iniziale + unità; soglia minima; posizione con autocompletamento e creazione; date; stato (default `SIGILLATO`);
   - la quantità residua parte uguale a quella iniziale;
   - se `Stato_fisico = SOLUZIONE` compare l'avviso: "La densità di PubChem si riferisce alla sostanza pura. Inserisci la densità della soluzione dalla SDS." con il campo `Densita_confezione_g_mL`;
   - per i sali idrati e anidri (titolo che contiene `hydrate` o `anhydrous`): "Controlla che il CAS corrisponda all'etichetta: idrato e anidro hanno masse molari diverse".
4. **SDS**: "Cerca SDS del produttore" + "Carica PDF" (si può saltare: la confezione finirà in "Da sistemare").
5. **Fine**: "Stampa etichetta ora" / "Aggiungi alla coda etichette" / "Nuovo reagente".

**Da sistemare `#/da-sistemare`** (calcolato lato client sulla cache, raggruppato e con link):
- sostanze con `Densita_stato = DA_CONFERMARE` che hanno confezioni attive;
- `Stato_arricchimento` in `IN_ATTESA`, `ERRORE`, `NON_TROVATO`, `PARZIALE`;
- confezioni attive senza SDS;
- SDS con revisione più vecchia di `SDS_ANNI_AVVISO`;
- confezioni scadute o in scadenza entro `GIORNI_AVVISO_SCADENZA` (default 60);
- residuo ≤ soglia minima.

**Etichette `#/etichette`**: sezione 10.

**Impostazioni `#/impostazioni`**
- URL del backend e token, con "Prova connessione" (`ping` con token tramite POST).
- Gestione `Produttori` (con template SDS, test del template su un codice di prova, casella Verificato) e `Posizioni`.
- Preferenze etichette (sezione 10), inclusi **Nome del laboratorio** e **Logo del laboratorio** (caricabile come immagine e salvato in `localStorage` come Data URL, con logo predefinito se assente).
- Soglie (`SDS_ANNI_AVVISO`, `GIORNI_AVVISO_SCADENZA`).
- "Esporta CSV" (Sostanze e Confezioni, generato lato client dalla cache, separatore `;`, UTF-8 con BOM per Excel italiano).
- Versione dell'app e dello schema.

---

## 9. Link alle SDS (`sdsLinks.js`)

Logica:
1. Se il produttore ha `Template_SDS` → sostituisci i segnaposto (`{codice}`, `{cas}`, `{marchio}`, `{lotto}`) con i valori codificati per URL.
2. Altrimenti, se ha `Template_prodotto` → link alla pagina prodotto, dove di solito c'è la SDS.
3. Altrimenti **ripiego universale**:
   `https://www.google.com/search?q={Produttore}+{Codice_prodotto}+SDS+pdf` (se manca il codice: `{Produttore}+{CAS}+SDS`).
4. Mostra sempre anche il link alla pagina PubChem del composto (sicurezza riassuntiva), con la dicitura "non sostituisce la SDS".

Produttori da precompilare in `setup()`. **Tutti i template sono `Verificato = FALSE`** finché non vengono provati con un prodotto reale, e **non vanno inventati**: se non riesci a verificare uno schema di URL, lascia il template vuoto (si userà il ripiego) e annotalo in `DECISIONS.md`.
- **Sigma-Aldrich** (alias: Merck; MilliporeSigma; Sigma; Aldrich; Supelco; Fluka). Schema noto, da verificare: `https://www.sigmaaldrich.com/IT/it/sds/{marchio}/{codice}`, dove `{marchio}` è un codice interno (es. `sigald`, `sial`, `aldrich`, `mm`). Il marchio non è sull'etichetta: aggiungi alla confezione un campo facoltativo `Marchio_produttore`, **oppure** usa solo il `Template_prodotto` o il ripiego. Scegli la soluzione più semplice e annotala.
- **TCI** (alias: Tokyo Chemical Industry). Pagina prodotto da verificare: `https://www.tcichemicals.com/IT/it/p/{codice}`.
- **Thermo Fisher Scientific** (alias: Alfa Aesar; Acros Organics; Fisher Scientific; Fisher Chemical). Probabilmente nessun template diretto affidabile → ripiego.
- **Carlo Erba** (alias: Carlo Erba Reagents) → ripiego, salvo verifica.
- **VWR** (alias: Avantor; VWR Chemicals) → ripiego, salvo verifica.
- **Honeywell** (alias: Riedel-de Haën; Fluka Honeywell) → ripiego.
- **PanReac AppliChem** (alias: ITW Reagents) → ripiego.
- **Altro** (voce generica) → ripiego.

L'utente può aggiungere o modificare produttori e template dalle Impostazioni, senza toccare il codice.

---

## 10. Etichette Data Matrix

### 10.1 Contenuto del codice
- Impostazione `LABEL_PAYLOAD`:
  - `"id"` (**predefinito**): il codice contiene solo `C00042`. Il simbolo è minuscolo (Data Matrix 12×12 moduli) e **non si rompe mai**, anche se un giorno l'app cambia indirizzo. Si legge con lo scanner dell'app, che apre subito la scheda della confezione.
  - `"url"`: il codice contiene `{APP_BASE_URL}#/c/C00042`. Così alcune fotocamere di sistema possono aprire direttamente l'app, ma il simbolo diventa circa due volte più grande (~24×24 moduli). Il supporto ai Data Matrix nelle fotocamere di sistema varia da telefono a telefono.
- Lo scanner dell'app riconosce entrambi i formati (regex `/C\d{5}/i`).

### 10.2 Generazione
- `bwip-js` lato client, `toSVG` con:
  - `bcid: "datamatrix"` (quadrato), oppure `"datamatrixrectangular"` per etichette strette (es. 8×18 moduli: con un ID di 6 caratteri ci sta);
  - nessun testo incluso nel simbolo.
- **Dimensione del modulo** configurabile in mm (default **0,40 mm**; minimo consigliato 0,33 mm). La dimensione fisica del simbolo = moduli × dimensione del modulo, impostata in `mm` nell'SVG così la stampa è esatta.
- Zona di rispetto bianca di almeno 1 modulo su ogni lato (consigliati 2).

### 10.3 Layout
Ogni etichetta: intestazione opzionale con **logo e nome del laboratorio**; Data Matrix a sinistra; a destra `C00042` in grassetto, nome del composto, CAS, e (nei formati medi/completi o secondo opzioni selezionabili) **fornitore (`Produttore`)**, **massa/quantità** (`Quantita_residua`/`Quantita_iniziale` + `Unita`), formula, massa molare, lotto, concentrazione, data di scadenza. Opzione: pittogrammi GHS in miniatura (spenta per default).

Preset (modificabili e salvati in localStorage):
- **Micro rettangolare** 22 × 8 mm (Data Matrix rettangolare + ID): per fiale e flaconcini.
- **Piccola** 30 × 12 mm.
- **Media** 45 × 20 mm.
- **Completa / Laboratorio** 60 × 30 mm (predefinita per il pulsante rapido "Etichetta"): con logo, nome laboratorio, nome composto, fornitore, massa/quantità, CAS, lotto e Data Matrix.
- **Foglio A4 adesivo**: griglia configurabile (righe, colonne, margini, spaziature, dimensione etichetta) per i fogli di etichette standard; opzione "inizia dalla posizione N" per riusare fogli già in parte usati.
- **Stampante di etichette**: pagina CSS `@page { size: Wmm Hmm; margin: 0 }`, un'etichetta per pagina.

### 10.4 Coda di stampa
- Coda in localStorage (aggiunta dal dettaglio confezione, dalla procedura guidata o selezionando dalla ricerca).
- Anteprima a schermo in scala reale, "Stampa" (`window.print()` con CSS di stampa dedicato) e "Svuota coda".
- Pulsante "**Stampa foglio di prova**": una griglia di Data Matrix di prova con moduli da 0,30 / 0,35 / 0,40 / 0,50 mm, per capire quale dimensione leggono bene i telefoni dell'utente.

---

## 11. Sicurezza e affidabilità (riepilogo)
- Il token si confronta lato server; con un token sbagliato non si restituisce alcun dato.
- Repository pubblico **senza** token, URL del backend o ID del foglio.
- Foglio e PDF restano privati sul Drive dell'utente.
- Soft delete, `Log` di ogni modifica, backup settimanale con 8 copie, cronologia delle versioni di Sheets come ulteriore rete.
- Accesso al foglio per nome di colonna e migrazioni solo in aggiunta.
- `LockService` su tutte le scritture.
- Il Data Matrix contiene solo l'ID e nessun dato sensibile.
- Il backend rifiuta richieste con corpo oltre 20 MB e, dopo **10 token errati in 10 minuti**, blocca temporaneamente le richieste per 15 minuti (contatore in `CacheService`) per scoraggiare tentativi a caso.
- `rotateToken()` documentata in `INSTALL.md`, nella sezione "Se perdo il telefono".
- In `INSTALL.md` aggiungi una sezione **"Sicurezza dell'account"**: attivare la verifica in due passaggi su Google e su GitHub, e scaricare ogni mese una copia del foglio (File → Scarica → .xlsx) su PC o chiavetta come copia fuori da Google.

---

## 12. Casi chimici difficili (devono funzionare)

| Caso | Comportamento atteso |
|---|---|
| **HCl 37%** (soluzione) | Sostanza = acido cloridrico (CAS 7647-01-0). Confezione con `SOLUZIONE`, `Concentrazione = 37% p/p`, densità della confezione inserita a mano dalla SDS (~1,18). Avviso sulla densità mostrato. |
| **Etanolo 96%** | Sostanza = etanolo (64-17-5); confezione `SOLUZIONE` 96% v/v con densità propria. |
| **CuSO₄·5H₂O vs anidro** | CAS 7758-99-8 e 7758-98-7 portano a CID diversi con masse molari diverse (~249,7 e ~159,6). Avviso idrato/anidro mostrato. |
| **Nome italiano** | `acido solforico` → trova sulfuric acid, 7664-93-9; `cloruro di sodio` → sodium chloride, 7647-14-5; `solfato di rame(II) pentaidrato` → copper(II) sulfate pentahydrate. |
| **Nome ambiguo** | `xilene` → più candidati (isomeri e miscela), scelta esplicita dell'utente. |
| **CAS con più CID** | Tutti i candidati mostrati, nessuna scelta automatica. |
| **CAS errato** | `64-17-6` → "CAS non valido", nessuna chiamata a PubChem. |
| **Prodotto non su PubChem** (tampone commerciale, kit) | Inserimento manuale, `Stato_arricchimento = MANUALE`. |
| **Sostanza senza densità su PubChem** | `Densita_stato = ASSENTE`, non è un errore. |
| **Sostanza senza GHS** (es. cloruro di sodio, spesso non classificato) | "Nessuna classificazione GHS su PubChem". |
| **PubChem non disponibile** | Sostanza salvata `IN_ATTESA`, nuovo tentativo automatico; nessun dato perso. |
| **Doppione** | Cercando un CAS già presente → "Già in inventario: aggiungi una confezione a S000xx". |

---

## 13. `INSTALL.md` (da scrivere per un utente non sviluppatore, passo-passo, in italiano)
Deve coprire, con comandi copiabili:
1. Prerequisiti: account Google (quello dell'utente, **non** quello dello sviluppatore), account GitHub gratuito, Node.js.
2. **Attivare l'API Apps Script** su `https://script.google.com/home/usersettings` (senza questo `clasp` non funziona).
3. `npm i -g @google/clasp`, `clasp login` con l'account Google dell'utente, `clasp create --type standalone --rootDir src` (o `clasp clone` se il progetto esiste), `clasp push`.
4. Dall'editor Apps Script: eseguire `setup()`, autorizzare, copiare il token dai log.
5. Distribuzione: *Esegui il deployment → Nuovo deployment → App web → Esegui come: io → Chi ha accesso: chiunque*. Copiare l'URL `/exec`.
   **Per gli aggiornamenti successivi** usare sempre `clasp deploy -i <DEPLOYMENT_ID>` (oppure "Gestisci deployment → modifica → nuova versione") così **l'URL non cambia**.
6. GitHub: creare il repository, push, abilitare Pages con GitHub Actions (workflow incluso).
7. Aprire l'app, Impostazioni → incollare URL e token → "Prova connessione".
8. Sul telefono: aprire l'URL di GitHub Pages → "Aggiungi a schermata Home" (iOS: Condividi → Aggiungi alla schermata Home). Reinserire URL e token sul telefono.
9. Stampare il foglio di prova delle etichette e scegliere la dimensione del modulo.
10. Consiglio pratico: per le bottiglie usare **etichette in poliestere resistenti ai solventi**, non carta.
11. Come aggiornare l'app, come ripristinare un backup, dove si trovano i dati.

---

## 14. Fasi di lavoro e criteri di accettazione

### Fase 0 — Struttura e fixture
- Struttura del repository (sezione 4), `README.md`, `DECISIONS.md` vuoto, `.gitignore`.
- `tools/fetch-fixtures.mjs`: scarica in `backend/test/fixtures/` le risposte reali di PubChem (proprietà, sinonimi e sezioni PUG View `Density`, `Melting Point`, `Boiling Point`, `Flash Point`, `GHS Classification`, `CAS`) per questi CAS: `64-17-5` (etanolo), `67-64-1` (acetone), `7647-01-0` (HCl), `7664-93-9` (acido solforico), `7647-14-5` (NaCl), `7758-99-8` (CuSO₄·5H₂O), `7758-98-7` (CuSO₄), `1310-73-2` (NaOH), `67-68-5` (DMSO), `108-88-3` (toluene), `7722-64-7` (KMnO₄), `1330-20-7` (xilene). Rispettare il limite di 4–5 richieste al secondo.
- Verificare i punti **[VERIFICARE]** che riguardano PubChem (nomi delle proprietà SMILES, `xref/RN`) e annotare l'esito in `DECISIONS.md`.
- ✅ Accettazione: le fixture esistono, sono JSON validi, gli esiti delle verifiche sono annotati.

### Fase 1 — Backend di base
- `Config.js` (SCHEMA), `Setup.js`, `Repo.js`, `Main.js` (router, envelope, token), azioni `ping`, `getAll`, CRUD di produttori e posizioni, `Log`.
- ✅ Accettazione: `setup()` crea cartelle, foglio, intestazioni, formati e token; rilanciato non duplica nulla. `ping` via POST con token risponde `ok:true`; con token errato `UNAUTHORIZED`. Una modifica crea una riga in `Log`.

### Fase 2 — PubChem, parser, nomi italiani
- `Parsers.js`, `ItalianNames.js`, `PubChem.js`, azioni `searchCompound`, `createSostanza`, `reenrichSostanza`, `updateSostanza`, trigger di nuovo tentativo.
- ✅ Accettazione (test Node sulle fixture + `runAllTests()` reale):
  - checksum CAS corretto (`64-17-5` valido, `64-17-6` no);
  - etanolo: massa molare ≈ 46,07, densità proposta ≈ 0,789, pittogrammi con GHS02, frasi H con H225;
  - CuSO₄·5H₂O: massa molare ≈ 249,7; anidro ≈ 159,6;
  - `acido solforico` → candidato con 7664-93-9; `cloruro di sodio` → 7647-14-5;
  - NaCl senza GHS → array vuoti, nessun errore;
  - densità mai `CONFERMATA` in automatico.

### Fase 3 — PWA di base
- Shell, router, Impostazioni (URL, token, prova connessione), `store.js`, Home con ricerca, dettaglio sostanza e confezione, quantità (imposta e preleva), procedura "Nuovo reagente" completa (esclusa la SDS), conferma della densità, modifica dei campi, soft delete.
- ✅ Accettazione: dal telefono si aggiunge HCl 37% dal nome "acido cloridrico" fino alla confezione salvata; la quantità si aggiorna; i dati compaiono nel foglio; la ricerca trova per nome, CAS e ID.

### Fase 4 — SDS e "Da sistemare"
- `sdsLinks.js`, gestione dei produttori con template, `uploadSds` con applicazione allo stesso prodotto, schermata "Da sistemare", esportazione CSV.
- ✅ Accettazione: caricare un PDF dal telefono lo salva in `SDS/` col nome corretto e lo apre dal dettaglio; il ripiego di ricerca funziona per un produttore senza template; "Da sistemare" elenca correttamente i casi della sezione 8.2.

### Fase 5 — Scanner ed etichette
- `scanner.js` con il polyfill (wasm locale), `labels.js`, coda di stampa, preset, foglio di prova.
- ✅ Accettazione: un Data Matrix 12×12 stampato a 0,40 mm/modulo viene letto **sia da Android (Chrome) sia da iPhone (Safari, app installata)** e apre la confezione giusta. La stampa A4 rispetta le misure in mm (controllo con il righello sul foglio di prova).

### Fase 6 — Robustezza e consegna
- Service worker e lettura offline, `weeklyBackup` con rotazione, `INSTALL.md` completo, `README.md`, ripulitura del codice, `DECISIONS.md` aggiornato.
- ✅ Accettazione: in modalità aereo l'app si apre e mostra i dati in cache; il backup crea una copia e ne tiene al massimo 8; un'installazione da zero seguendo solo `INSTALL.md` funziona.

### Fase 7 — Facoltativa (solo se richiesta dopo la consegna)
- Coda delle scritture offline con sincronizzazione.
- QR di configurazione: il PC mostra un QR con URL e token, il telefono lo scansiona.
- Testi ufficiali in italiano delle frasi H e P (Regolamento CLP 1272/2008, allegati III e IV, da EUR-Lex): **solo da fonte ufficiale, mai generati**.

---

## 15. Cose da NON fare
- Non usare AppSheet, Firebase, Supabase o qualunque servizio che richieda un piano a pagamento o una carta di credito.
- Non chiamare modelli di IA a runtime.
- Non confermare in automatico densità o classificazioni.
- Non scaricare record PubChem completi né superare 5 richieste al secondo.
- Non accedere alle colonne per indice, non cancellare righe, non riordinare colonne.
- Non mettere segreti nel repository.
- Non inventare template di URL dei produttori: se non verificati → vuoti + ripiego.
- Non introdurre framework, bundler o dipendenze non elencate.
- Non chiedere conferme a ogni passo: procedi per fasi e annota le decisioni.

---

## 16. Contesto per chi sviluppa
- L'utente finale è un chimico, non uno sviluppatore: messaggi chiari in italiano, niente gergo tecnico nell'interfaccia, `INSTALL.md` molto guidato.
- Volume previsto: da decine a qualche migliaio di confezioni, un solo utente, due dispositivi (PC e telefono).
- La qualità del dato conta più della velocità: in caso di dubbio l'app **chiede all'utente** (stato `DA_CONFERMARE`) invece di indovinare.
