# Librerie di terze parti in `frontend/vendor/`

Tutte le librerie sono copiate localmente per garantire il funzionamento offline senza CDN a runtime.

1. **bwip-js** `v4.11.4` (`bwip-js-min.js`)
   - Origine: `https://cdn.jsdelivr.net/npm/bwip-js@4.11.4/dist/bwip-js-min.js`
   - Licenza: MIT
   - Uso: `window.bwipjs.toSVG({ bcid: 'datamatrix', text: ..., scale: 1, includetext: false })`

2. **barcode-detector** `v3.2.6` + **zxing-wasm** `v3.1.9` (`barcode-detector-ponyfill.js`, `zxing-exported.js`, `zxing_reader.wasm`)
   - Origine: `https://cdn.jsdelivr.net/npm/barcode-detector@3.2.6/dist/es/` e `zxing-wasm@3.1.9/dist/reader/zxing_reader.wasm`
   - Licenza: MIT
   - Uso: `import { BarcodeDetector, setZXingModuleOverrides } from '../vendor/barcode-detector-ponyfill.js';` con `locateFile` puntato a `./vendor/zxing_reader.wasm`.
