// scanner.js - Camera + BarcodeDetector (with local zxing-wasm ponyfill fallback).
let detectorPromise = null;

async function getDetector() {
  if (detectorPromise) return detectorPromise;
  detectorPromise = (async () => {
    if ('BarcodeDetector' in window) {
      try {
        const supported = await window.BarcodeDetector.getSupportedFormats();
        if (supported.includes('data_matrix')) {
          return new window.BarcodeDetector({ formats: ['data_matrix', 'qr_code'] });
        }
      } catch {}
    }
    const mod = await import('../vendor/barcode-detector-ponyfill.js');
    mod.setZXingModuleOverrides({
      locateFile: (path, prefix) => (path.endsWith('.wasm') ? './vendor/zxing_reader.wasm' : prefix + path),
    });
    return new mod.BarcodeDetector({ formats: ['data_matrix', 'qr_code'] });
  })();
  return detectorPromise;
}

export async function startScanner(videoEl, onDetect, onError) {
  let stream = null;
  let timer = null;
  let stopped = false;

  try {
    const detector = await getDetector();
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    videoEl.srcObject = stream;
    await videoEl.play();

    const track = stream.getVideoTracks()[0];
    const caps = track.getCapabilities ? track.getCapabilities() : {};
    const hasTorch = Boolean(caps.torch);

    const tick = async () => {
      if (stopped) return;
      if (videoEl.readyState >= 2) {
        try {
          const codes = await detector.detect(videoEl);
          for (const code of codes) {
            const m = String(code.rawValue || '').match(/C\d{5}/i);
            if (m) {
              if (navigator.vibrate) navigator.vibrate(60);
              onDetect(m[0].toUpperCase());
              return;
            }
          }
        } catch {}
      }
      if (!stopped) timer = setTimeout(tick, 150);
    };
    timer = setTimeout(tick, 200);

    return {
      hasTorch,
      async setTorch(on) {
        if (!hasTorch) return;
        await track.applyConstraints({ advanced: [{ torch: Boolean(on) }] });
      },
      stop() {
        stopped = true;
        if (timer) clearTimeout(timer);
        if (stream) stream.getTracks().forEach((t) => t.stop());
      },
    };
  } catch (err) {
    if (stream) stream.getTracks().forEach((t) => t.stop());
    onError(err);
    return { hasTorch: false, setTorch: async () => {}, stop: () => {} };
  }
}
