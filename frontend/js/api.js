// api.js - Backend HTTP client (POST text/plain;charset=utf-8, 60s timeout).
import { getConfig } from './store.js';

export async function callApi(action, params = {}, timeoutMs = 60000) {
  const { backendUrl, apiToken } = getConfig();
  if (!backendUrl || !apiToken) {
    throw new Error('Backend non configurato. Vai in Impostazioni per inserire URL e token.');
  }
  if (!navigator.onLine) {
    throw new Error('Sei offline: le modifiche sono disabilitate.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(backendUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ token: apiToken, action, params }),
      signal: controller.signal,
    });

    const text = await res.text();
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      throw new Error('Risposta non valida dal server.');
    }

    if (!json.ok) {
      const msg = json.error?.message || json.error?.code || 'Errore sconosciuto';
      const err = new Error(msg);
      err.code = json.error?.code;
      throw err;
    }
    return json.data;
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new Error('Timeout della richiesta (60 s). Riprova.');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
