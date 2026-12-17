// labels.js - Data Matrix SVG generation with bwip-js + laboratory label layouts.
import { esc } from './ui.js';
import { fmtNum } from './units.js';

export const LABEL_PRESETS = {
  micro: { name: 'Micro rettangolare (22 × 8 mm)', w: 22, h: 8, rect: true, compact: true },
  piccola: { name: 'Piccola (30 × 12 mm)', w: 30, h: 12, rect: false, compact: true },
  media: { name: 'Media (45 × 20 mm)', w: 45, h: 20, rect: false, compact: false },
  completa: { name: 'Completa / Laboratorio (60 × 30 mm)', w: 60, h: 30, rect: false, compact: false },
};

let bwipLoaded = false;
export async function ensureBwip() {
  if (bwipLoaded && window.bwipjs) return window.bwipjs;
  if (window.bwipjs) {
    bwipLoaded = true;
    return window.bwipjs;
  }
  await new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = './vendor/bwip-js-min.js';
    s.onload = resolve;
    s.onerror = () => reject(new Error('Impossibile caricare bwip-js locale'));
    document.head.appendChild(s);
  });
  bwipLoaded = true;
  return window.bwipjs;
}

export function makeDataMatrixSvg(bwipjs, text, moduleMm = 0.4, rect = false) {
  const svgStr = bwipjs.toSVG({
    bcid: rect ? 'datamatrixrectangular' : 'datamatrix',
    text: String(text),
    scale: 1,
    padding: 1,
    includetext: false,
  });

  // Extract viewBox to compute exact physical mm size = modules * moduleMm
  const vb = svgStr.match(/viewBox="0 0 (\d+(?:\.\d+)?) (\d+(?:\.\d+)?)"/);
  const wMod = vb ? Number(vb[1]) : 14;
  const hMod = vb ? Number(vb[2]) : 14;
  const wMm = (wMod * moduleMm).toFixed(2);
  const hMm = (hMod * moduleMm).toFixed(2);

  return svgStr.replace('<svg ', `<svg style="width:${wMm}mm;height:${hMm}mm;display:block;flex-shrink:0" `);
}

export function renderSingleLabelHtml(bwipjs, conf, subst, config, prefs) {
  const preset = LABEL_PRESETS[prefs.preset] || LABEL_PRESETS.completa;
  const w = prefs.customW && prefs.preset === 'custom' ? prefs.customW : preset.w;
  const h = prefs.customH && prefs.preset === 'custom' ? prefs.customH : preset.h;
  const baseUrl = (config.appBaseUrl || `${location.origin}${location.pathname}`).replace(/#.*$/, '');
  const payload = prefs.payload === 'id'
    ? conf.ID_Confezione
    : `${baseUrl}#/c/${conf.ID_Confezione}`;

  const dmSvg = makeDataMatrixSvg(bwipjs, payload, Number(prefs.moduleMm || 0.4), preset.rect);

  if (preset.compact) {
    return `
      <div class="lbl-box" style="width:${w}mm;height:${h}mm;padding:1mm;display:flex;align-items:center;gap:1.5mm;overflow:hidden;background:#fff;color:#111;border:0.2mm dashed #99a;box-sizing:border-box">
        ${dmSvg}
        <div style="min-width:0;flex:1;line-height:1.15;font-size:${h <= 9 ? '6.5pt' : '7.5pt'}">
          <div style="font-weight:800;font-family:monospace">${esc(conf.ID_Confezione)}</div>
          <div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-weight:600">${esc(subst?.Nome || '')}</div>
          ${h > 9 && subst?.CAS ? `<div style="font-size:6.5pt;color:#444">${esc(subst.CAS)}</div>` : ''}
        </div>
      </div>
    `;
  }

  const logoSrc = config.labLogo || 'icons/icon.svg';
  const showHeader = (prefs.showLogo || prefs.showLabName) && h >= 22;
  const qtyText = `${fmtNum(conf.Quantita_residua)} / ${fmtNum(conf.Quantita_iniziale)} ${conf.Unita}`;
  const ghsCodes = prefs.showGhs && subst?.GHS_pittogrammi
    ? subst.GHS_pittogrammi.split(',').filter((g) => /^GHS0[1-9]$/.test(g.trim()))
    : [];

  return `
    <div class="lbl-box" style="width:${w}mm;height:${h}mm;padding:1.5mm;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;background:#fff;color:#111;border:0.2mm dashed #99a;box-sizing:border-box;font-family:system-ui,sans-serif">
      ${showHeader ? `
        <div style="display:flex;align-items:center;gap:1.5mm;border-bottom:0.2mm solid #ccc;padding-bottom:0.8mm;margin-bottom:0.8mm">
          ${prefs.showLogo ? `<img src="${esc(logoSrc)}" alt="" style="width:4.2mm;height:4.2mm;object-fit:contain">` : ''}
          ${prefs.showLabName ? `<span style="font-size:7pt;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(config.labName || 'Laboratorio')}</span>` : ''}
          <span style="margin-left:auto;font-family:monospace;font-weight:800;font-size:7.5pt">${esc(conf.ID_Confezione)}</span>
        </div>
      ` : ''}
      <div style="display:flex;align-items:center;gap:2mm;flex:1;min-height:0">
        ${dmSvg}
        <div style="flex:1;min-width:0;line-height:1.2;font-size:7pt">
          <div style="font-weight:800;font-size:8pt;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(subst?.Nome || conf.ID_Sostanza)}</div>
          <div style="color:#333;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">
            ${subst?.CAS ? `CAS ${esc(subst.CAS)}` : ''}
            ${prefs.showFormula && subst?.Formula ? ` · ${esc(subst.Formula)}` : ''}
            ${subst?.Massa_molare_g_mol ? ` · ${fmtNum(subst.Massa_molare_g_mol)} g/mol` : ''}
          </div>
          ${prefs.showSupplier && conf.Produttore ? `<div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">Forn.: <b>${esc(conf.Produttore)}</b>${conf.Codice_prodotto ? ' (' + esc(conf.Codice_prodotto) + ')' : ''}</div>` : ''}
          ${prefs.showMass ? `<div>Q.tà: <b>${esc(qtyText)}</b>${conf.Concentrazione ? ' · ' + esc(conf.Concentrazione) : ''}</div>` : ''}
          ${prefs.showLot && (conf.Lotto || conf.Data_scadenza) ? `<div style="font-size:6.5pt;color:#444">${conf.Lotto ? 'Lotto: ' + esc(conf.Lotto) : ''} ${conf.Data_scadenza ? '· Scad: ' + esc(conf.Data_scadenza) : ''}</div>` : ''}
        </div>
        ${ghsCodes.length ? `
          <div style="display:flex;flex-direction:column;gap:0.5mm">
            ${ghsCodes.slice(0, 3).map((g) => `<img src="ghs/${g.trim()}.svg" style="width:4.5mm;height:4.5mm">`).join('')}
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

export function renderTestSheetHtml(bwipjs) {
  const sizes = [0.30, 0.35, 0.40, 0.50];
  return `
    <div style="background:#fff;color:#111;padding:6mm;border:1px solid #ccc">
      <div style="font-weight:800;margin-bottom:4mm">Foglio di prova Data Matrix (C00001)</div>
      <div style="display:flex;gap:8mm;flex-wrap:wrap;align-items:flex-end">
        ${sizes.map((sz) => `
          <div style="text-align:center">
            <div style="padding:1mm;border:0.2mm dashed #aaa;display:inline-block">
              ${makeDataMatrixSvg(bwipjs, 'C00001', sz, false)}
            </div>
            <div style="font-size:8pt;margin-top:1.5mm"><b>${sz.toFixed(2).replace('.', ',')} mm</b>/modulo</div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}
