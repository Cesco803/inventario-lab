# Guida di installazione — Inventario Lab

Questa guida ti accompagna passo-passo nell'installazione dell'app sul **tuo account Google** e su **GitHub Pages**, senza costi e senza scrivere codice.

---

## 1. Prerequisiti
- Un **account Google** (quello dove vuoi tenere il foglio Google Sheet e i PDF delle SDS).
- Un **account GitHub** gratuito (per pubblicare la PWA).
- Un PC con **Node.js ≥ 18** installato (scaricabile da https://nodejs.org).

---

## 2. Attivare l'API di Google Apps Script
1. Apri https://script.google.com/home/usersettings con il tuo account Google.
2. Attiva l'interruttore **Google Apps Script API**. *(Senza questo passaggio `clasp` non può creare o aggiornare il progetto.)*

---

## 3. Caricare il backend su Google Apps Script
Apri il terminale nella cartella `backend/` del progetto ed esegui:

```bash
npm i -g @google/clasp
clasp login
```

Si aprirà il browser per autorizzare `clasp` sul tuo account Google. Poi crea e carica il progetto:

```bash
clasp create --type standalone --title "Inventario Lab Backend" --rootDir src
clasp push
```

*(Se il progetto esiste già, usa `clasp clone <SCRIPT_ID> --rootDir src` al posto di `clasp create`.)*

---

## 4. Eseguire `setup()` e copiare il token
1. Apri il progetto appena creato eseguendo `clasp open` (oppure da https://script.google.com).
2. Nel menu a tendina in alto seleziona la funzione **`setup`** e clicca **Esegui**.
3. Google chiederà le autorizzazioni per Drive e Fogli: clicca **Avanzate → Vai a Inventario Lab Backend → Consenti**.
4. Al termine, leggi il **Registro di esecuzione** in basso:
   - annota l'**URL del foglio Google Sheet**;
   - copia l'**`API_TOKEN`** (ti servirà nelle Impostazioni dell'app).

---

## 5. Pubblicare il backend come Web App
1. Nell'editor Apps Script clicca **Esegui il deployment → Nuovo deployment**.
2. Tipo: **App web**.
3. Imposta:
   - **Esegui come**: *Io* (il tuo account Google)
   - **Chi ha accesso**: *Chiunque* (la sicurezza è garantita dal token)
4. Clicca **Esegui il deployment** e copia l'**URL dell'app web** (termina con `/exec`).

> **Importante per aggiornamenti futuri**: non creare un nuovo deployment (altrimenti cambia l'URL). Usa invece **Gestisci deployment → modifica (matita) → Nuova versione**, oppure da terminale:
> ```bash
> clasp push
> clasp deploy -i <DEPLOYMENT_ID>
> ```

---

## 6. Pubblicare il frontend su GitHub Pages
1. Crea un nuovo repository su GitHub (anche pubblico: non contiene token né URL privati).
2. Carica tutto il contenuto della cartella `inventario-lab` con git:
   ```bash
   git remote add origin https://github.com/<TUO-UTENTE>/<TUO-REPO>.git
   git push -u origin master
   ```
3. Su GitHub vai in **Settings → Pages → Build and deployment → Source** e seleziona **GitHub Actions**.
4. Attendi 1–2 minuti che il workflow *Pubblica PWA su GitHub Pages* completi il deploy e apri l'URL mostrato.

---

## 7. Collegare l'app (PC e telefono)
1. Apri l'app su GitHub Pages.
2. Vai su **⚙ Impostazioni**:
   - incolla l'**URL Web App (`/exec`)** e il **Token API**;
   - clicca **Prova connessione** (deve mostrare "Connesso!");
   - imposta **Nome del laboratorio** e carica il **Logo** per le etichette.

### Sul telefono
- **Android (Chrome)**: apri l'URL di GitHub Pages → menu ⋮ → **Aggiungi a schermata Home** / **Installa app**.
- **iPhone (Safari)**: apri l'URL → icona Condividi → **Aggiungi alla schermata Home**.
- Apri l'app installata, vai in **⚙ Impostazioni** e inserisci di nuovo URL e Token.

---

## 8. Etichette e stampa
1. Vai nella scheda **🏷 Etichette** e clicca **Stampa foglio di prova**.
2. Prova a scansionare con lo scanner dell'app i Data Matrix da 0,30 / 0,35 / 0,40 / 0,50 mm per scegliere la dimensione del modulo migliore per la tua stampante e il tuo telefono (predefinito: `0,40 mm`).
3. **Consiglio pratico**: per le bottiglie di laboratorio usa **etichette in poliestere resistenti ai solventi**, non carta comune.

---

## 9. Dove si trovano i dati e come ripristinare un backup
- I dati si trovano su Google Drive nella cartella **`Inventario Laboratorio`**:
  - foglio **`Inventario`** (con cronologia versioni di Google Fogli);
  - sottocartella **`SDS/`** con tutti i PDF caricati;
  - sottocartella **`Backup/`** con gli ultimi **8 backup settimanali** automatici (ogni domenica notte).
- Per ripristinare un backup: apri una copia in `Backup/` e sostituisci i dati, oppure usa **File → Cronologia versioni** sul foglio `Inventario`.

---

## 10. Se perdo il telefono (rotazione del token)
Se smarrisci un dispositivo:
1. Apri l'editor Apps Script (`https://script.google.com`) del tuo backend.
2. Seleziona la funzione **`rotateToken`** e clicca **Esegui**.
3. Copia il nuovo token dai log e reinseriscilo nelle Impostazioni dei dispositivi autorizzati. Il vecchio token smette subito di funzionare.

---

## 11. Sicurezza dell'account
- Attiva la **verifica in due passaggi (2FA)** sia sul tuo **account Google** sia sul tuo **account GitHub**.
- Una volta al mese apri il foglio `Inventario` e scarica una copia locale (**File → Scarica → Microsoft Excel (.xlsx)**) su PC o chiavetta USB come backup esterno a Google.
