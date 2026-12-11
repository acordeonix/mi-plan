// Sincronización con Google Health (Fitbit Air, Pixel Watch, Fitbit) desde el navegador.
// Usa Google Identity Services para pedir un token de solo lectura y la Google Health API v4.
// Los datos se leen y se resumen aquí mismo; no pasan por ningún servidor propio.

const API = 'https://health.googleapis.com/v4/users/me/dataTypes';
export const GH_SCOPES = [
  'https://www.googleapis.com/auth/googlehealth.activity_and_fitness.readonly',
  'https://www.googleapis.com/auth/googlehealth.health_metrics_and_measurements.readonly',
  'https://www.googleapis.com/auth/googlehealth.sleep.readonly',
];

// ---------- fechas ----------
const addD = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const viernesDe = (iso) => { const d = new Date(iso + 'T00:00:00Z'); return addD(iso, (5 - d.getUTCDay() + 7) % 7); };
const civil = (iso) => { const [y, m, d] = iso.split('-').map(Number); return { date: { year: y, month: m, day: d } }; };
const z = (n) => String(n).padStart(2, '0');
const isoDeDate = (o) => (o && o.year ? `${o.year}-${z(o.month)}-${z(o.day)}` : null);
const isoDeCivil = (c) => (c ? isoDeDate(c.date || c) : null);
const num = (v) => (v === null || v === undefined || v === '' || isNaN(Number(v)) ? null : Number(v));

// ---------- token (Google Identity Services) ----------
let gisCargado = null, token = null, tokenVence = 0;
function cargarGIS() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!gisCargado) gisCargado = new Promise((ok, mal) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => ok(); s.onerror = () => { gisCargado = null; mal(new Error('No se pudo cargar el inicio de sesión de Google. Revisa tu internet.')); };
    document.head.appendChild(s);
  });
  return gisCargado;
}
async function pedirToken(clientId) {
  if (token && Date.now() < tokenVence - 60000) return token;
  await cargarGIS();
  return new Promise((ok, mal) => {
    const tc = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId, scope: GH_SCOPES.join(' '),
      callback: (r) => {
        if (r.error) return mal(new Error(r.error_description || r.error));
        const o2 = window.google.accounts.oauth2;
        if (o2.hasGrantedAllScopes && !o2.hasGrantedAllScopes(r, ...GH_SCOPES)) { token = null; return mal(new Error('No se marcaron los permisos. Vuelve a sincronizar y, en la ventana de Google, marca las casillas de actividad, métricas de salud y sueño (o "Seleccionar todo").')); }
        token = r.access_token; tokenVence = Date.now() + (Number(r.expires_in) || 3600) * 1000; ok(token);
      },
      error_callback: (e) => mal(new Error(e?.type === 'popup_closed' ? 'Se cerró la ventana de Google antes de terminar.' : (e?.message || 'No se pudo autorizar.'))),
    });
    tc.requestAccessToken({ prompt: token ? '' : 'consent' });
  });
}

// ---------- llamadas a la API ----------
async function llamar(url, opts = {}) {
  const r = await fetch(url, { ...opts, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  if (!r.ok) {
    let msg = ''; try { const j = await r.json(); msg = j.error?.message || ''; } catch { /* sin cuerpo */ }
    const e = new Error(explicar(r.status, msg)); e.status = r.status; throw e;
  }
  return r.json();
}
function explicar(status, msg) {
  if (status === 401) { token = null; return 'La autorización venció. Vuelve a sincronizar.'; }
  if (status === 403 && /insufficient/i.test(msg)) { token = null; return 'Google no dio permiso para este dato: vuelve a sincronizar y marca todas las casillas de permisos.'; }
  if (status === 403) return /not been used|disabled|SERVICE_DISABLED/i.test(msg) ? 'La Google Health API no está habilitada en tu proyecto de Google Cloud.' : `Sin permiso para leer este dato (${msg || '403'}). Revisa que tu cuenta esté como usuario de prueba y que aceptaste los permisos.`;
  if (status === 404) return 'No hay datos de este tipo en tu cuenta.';
  return `Error ${status}${msg ? ': ' + msg : ''}`;
}
// Valor numérico de un punto de resumen diario: busca el campo *Sum, o el primer número.
function valorRollup(p) {
  const k = Object.keys(p).find((x) => !['civilStartTime', 'civilEndTime', 'name'].includes(x));
  const v = k ? p[k] : null; if (v === null || typeof v !== 'object') return num(v);
  const claves = Object.keys(v);
  const suma = claves.find((x) => /sum$/i.test(x)) || claves.find((x) => /count|minutes|total/i.test(x)) || claves.find((x) => num(v[x]) !== null);
  return suma ? num(v[suma]) : null;
}
async function rollupDiario(tipo, desde, hastaExcl) {
  const out = {}; let pageToken = '';
  for (let i = 0; i < 5; i++) {
    const body = { range: { start: civil(desde), end: civil(hastaExcl) }, windowSizeDays: 1, pageSize: 90 };
    if (pageToken) body.pageToken = pageToken;
    const j = await llamar(`${API}/${tipo}/dataPoints:dailyRollUp`, { method: 'POST', body: JSON.stringify(body) });
    (j.rollupDataPoints || []).forEach((p) => { const f = isoDeCivil(p.civilStartTime); const v = valorRollup(p); if (f && v !== null) out[f] = v; });
    pageToken = j.nextPageToken; if (!pageToken) break;
  }
  return out;
}
async function listar(tipo, filtro, maxPaginas = 12) {
  const pts = []; let pageToken = '';
  for (let i = 0; i < maxPaginas; i++) {
    const q = new URLSearchParams({ filter: filtro }); if (pageToken) q.set('pageToken', pageToken);
    const j = await llamar(`${API}/${tipo}/dataPoints?${q}`);
    pts.push(...(j.dataPoints || [])); pageToken = j.nextPageToken; if (!pageToken) break;
  }
  return pts;
}

// ---------- resumen por semana (sábado a viernes) ----------
export function resumirSemanas({ pasos = {}, azm = {}, fc = {}, sueno = {}, peso = {}, grasa = {} }) {
  const sem = {};
  const add = (f, k, v) => { const w = viernesDe(f); (sem[w] = sem[w] || { pasos: [], azm: [], fc: [], sueno: [], peso: [], grasa: [] })[k].push(v); };
  Object.entries(pasos).forEach(([f, v]) => add(f, 'pasos', v));
  Object.entries(azm).forEach(([f, v]) => add(f, 'azm', v));
  Object.entries(fc).forEach(([f, v]) => add(f, 'fc', v));
  Object.entries(sueno).forEach(([f, v]) => add(f, 'sueno', v));
  Object.entries(peso).forEach(([f, v]) => v.forEach((x) => add(f, 'peso', x)));
  Object.entries(grasa).forEach(([f, v]) => v.forEach((x) => add(f, 'grasa', x)));
  const avg = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const res = {};
  Object.entries(sem).forEach(([w, d]) => {
    res[w] = {
      pasos: d.pasos.length ? Math.round(avg(d.pasos)) : null, diasPasos: d.pasos.length,
      ejercicioMin: d.azm.length ? Math.round(d.azm.reduce((x, y) => x + y, 0)) : null,
      fcReposo: d.fc.length ? Math.round(avg(d.fc)) : null,
      sueno: d.sueno.length ? Math.round(avg(d.sueno) / 6) / 10 : null, // minutos → horas, 1 decimal
      peso: d.peso.length ? Math.round(avg(d.peso) * 10) / 10 : null, pesajes: d.peso.length, // promedio de los pesajes de la semana
      grasa: d.grasa.length ? Math.round(avg(d.grasa) * 10) / 10 : null,
    };
  });
  return res;
}

// Lee de Google Health desde la fecha indicada hasta hoy y regresa el resumen semanal y los avisos.
export async function sincronizarGoogleHealth({ clientId, desde, hoy }) {
  if (!clientId) throw new Error('Falta tu Client ID de Google. Ponlo en Metas de salud 2027 › Google Health.');
  await pedirToken(clientId);
  const hasta = addD(hoy, 1), avisos = [], datos = {};
  const intenta = async (nombre, fn) => { try { datos[nombre] = await fn(); } catch (e) { if (e.status === 401) throw e; avisos.push(`${nombre}: ${e.message}`); } };
  await intenta('pasos', () => rollupDiario('steps', desde, hasta));
  await intenta('azm', () => rollupDiario('active-zone-minutes', desde, hasta));
  await intenta('fc', async () => { const o = {}; (await listar('daily-resting-heart-rate', `dailyRestingHeartRate.date >= "${desde}"`)).forEach((p) => { const r = p.dailyRestingHeartRate; const f = isoDeDate(r?.date); const v = num(r?.beatsPerMinute); if (f && v) o[f] = v; }); return o; });
  await intenta('sueno', async () => {
    const o = {};
    (await listar('sleep', `sleep.interval.civil_end_time >= "${desde}"`)).forEach((p) => {
      const s = p.sleep; const m = num(s?.summary?.minutesAsleep); if (!m) return;
      const f = isoDeCivil(s.interval?.civilEndTime) || (s.interval?.endTime || '').slice(0, 10); if (!f) return;
      o[f] = (o[f] || 0) + m; // siestas del mismo día se suman a la noche
    });
    return o;
  });
  // Báscula (VeSync → Health Connect / Google Health): peso y % de grasa
  const fechaMuestra = (st) => isoDeCivil(st?.civilTime) || (st?.physicalTime || '').slice(0, 10);
  await intenta('peso', async () => { const o = {}; (await listar('weight', `weight.sample_time.civil_time >= "${desde}"`)).forEach((p) => { const w = p.weight; const g = num(w?.weightGrams); const f = fechaMuestra(w?.sampleTime); if (f && g) (o[f] = o[f] || []).push(g / 1000); }); return o; });
  await intenta('grasa', async () => { const o = {}; (await listar('body-fat', `bodyFat.sample_time.civil_time >= "${desde}"`)).forEach((p) => { const b = p.bodyFat || {}; const k = Object.keys(b).find((x) => /percent/i.test(x)) || Object.keys(b).find((x) => x !== 'sampleTime' && num(b[x]) !== null); const v = k ? num(b[k]) : null; const f = fechaMuestra(b.sampleTime); if (f && v) (o[f] = o[f] || []).push(v); }); return o; });
  return { semanas: resumirSemanas(datos), avisos, dias: Object.keys(datos.pasos || {}).length, pesajes: Object.values(datos.peso || {}).flat().length };
}
