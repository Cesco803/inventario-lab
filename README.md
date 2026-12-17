# Inventario Lab

App personale per l'inventario dei reagenti di un laboratorio chimico, usabile da PC e telefono, a costo zero.

- **Frontend (`frontend/`)**: PWA statica (HTML/CSS/JS vanilla con moduli ES) ospitata su GitHub Pages, installabile su Android e iOS, con funzionamento offline in sola lettura, scanner Data Matrix locale (`barcode-detector` + `zxing-wasm`) e generatore di etichette (`bwip-js`) personalizzabili con logo e nome del laboratorio.
- **Backend (`backend/src/`)**: Google Apps Script Web App collegata a Google Sheet (`Inventario`) e Google Drive (`SDS/`, `Backup/`), con client PubChem PUG REST/PUG View e traduttore deterministico italiano → inglese.

## Documentazione
- [INSTALL.md](INSTALL.md): guida passo-passo per installare e configurare l'app.
- [SPECIFICA.md](SPECIFICA.md): specifica completa del progetto.
- [DECISIONS.md](DECISIONS.md): registro delle decisioni tecniche.

## Test locali (Node.js ≥ 18)
```bash
node --test backend/test/*.test.js
```
