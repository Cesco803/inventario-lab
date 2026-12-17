# Registro delle decisioni (DECISIONS.md)

Formato: `Fase | Problema | Scelta | Motivo`

- **Fase 0** | Node.js installato sul PC è v6.14.0 (Brackets) | Creato `backend/tools/fetch-fixtures.mjs` per Node ≥ 18 e scaricate le fixture tramite PowerShell | Permette di completare Fase 0 subito; per `node --test` (Fase 2) e `clasp` servirà Node ≥ 18.
- **Fase 0** | [VERIFICARE] `GET /rest/pug/compound/xref/RN/{cas}/cids/JSON` | Verificato funzionante: `64-17-5` → CID 702; `1330-20-7` → CID 887 (dove `name/1330-20-7` dava 404) | Da mantenere come ripiego in `PubChem.js` quando `name/{cas}` non trova risultati.
- **Fase 0** | [VERIFICARE] Nomi proprietà SMILES su PubChem | Verificato: `/property/.../SMILES,ConnectivitySMILES/JSON` restituisce entrambi i campi `SMILES` e `ConnectivitySMILES` | In `PubChem.js` leggere `SMILES || ConnectivitySMILES || IsomericSMILES || CanonicalSMILES`.
- **Post-Fase 1** | Richiesta utente: pulsante etichetta accanto a ogni oggetto in inventario + etichetta con logo, nome laboratorio, composto, fornitore, massa e altri dati | Aggiornata `SPECIFICA.md` (sez. 8.2 e 10.3) con pulsante rapido `🏷` su ogni riga, impostazioni `LAB_NAME`/`LAB_LOGO` in `localStorage` e preset `Completa / Laboratorio` 60×30 mm | Mantiene l'architettura statica senza backend/dipendenze extra e sarà implementato nelle Fasi 3 e 5.
- **Fase 5** | [VERIFICARE] `bwip-js` e `barcode-detector` locali | Verificati: `bwip-js@4.11.4` (`bwip-js-min.js` espone `bwipjs.toSVG`) e `barcode-detector@3.2.6` (`ponyfill.js` + `zxing-exported.js` + `zxing_reader.wasm` via `setZXingModuleOverrides({ locateFile })`) | Nessuna chiamata a CDN a runtime; funziona offline e su iOS Safari.
