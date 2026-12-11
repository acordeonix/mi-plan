// Salud y rutina integral: peso semanal, índices corporales, actividad y los 5 pilares
// (alimentación, ejercicio, lectura, descanso y familia). Cálculos puros + vistas.
import { esc, dia } from './format.js';

// ---------- fechas: la semana termina en viernes (igual que la pantalla Semana) ----------
const addD = (s, n) => { const d = new Date(s + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
export const viernesDe = (iso) => { const d = new Date(iso + 'T00:00:00Z'); const k = (5 - d.getUTCDay() + 7) % 7; return addD(iso, k); };
export const semanaAnt = (f) => addD(f, -7);
export const semanaSig = (f) => addD(f, 7);
const semanasEntre = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / (7 * 864e5));

// ---------- valores por defecto ----------
export const SALUD_BASE = () => ({
  perfil: { estatura: null, edad: 35, sexo: 'H', actividad: 1.375, ritmo: 0.5, pesoMeta: null, cinturaMeta: null },
  metas: { pasos: 8000, ejercicioMin: 150, fuerza: 2, diasComida: 5, lecturaMin: 150, sueno: 7, familia: 4 },
  textos: {
    alimentacion: 'Comer en casa la mayoría de los días: más verdura y proteína, menos refresco y antojos.',
    ejercicio: 'Moverme todos los días: caminar 8,000 pasos y hacer fuerza 2 veces por semana.',
    lectura: 'Leer 20 minutos diarios, de preferencia antes de dormir y sin pantalla.',
    descanso: 'Dormir 7 horas con horario fijo, también en fin de semana.',
    familia: 'Tiempo de calidad con mi familia: comidas sin celular y una salida a la semana.',
  },
  registros: {},
});

export function normalizarSalud(s) {
  const b = SALUD_BASE();
  s = s || {};
  return { perfil: { ...b.perfil, ...(s.perfil || {}) }, metas: { ...b.metas, ...(s.metas || {}) }, textos: { ...b.textos, ...(s.textos || {}) }, registros: s.registros || {} };
}

// ---------- índices corporales ----------
const n = (v) => (v === null || v === undefined || v === '' || isNaN(v) ? null : Number(v));
export function categoriaIMC(imc) {
  if (imc === null) return ['—', 'neutral'];
  if (imc < 18.5) return ['Bajo peso', 'warn'];
  if (imc < 25) return ['Saludable', 'ok'];
  if (imc < 30) return ['Sobrepeso', 'warn'];
  if (imc < 35) return ['Obesidad grado 1', 'bad'];
  if (imc < 40) return ['Obesidad grado 2', 'bad'];
  return ['Obesidad grado 3', 'bad'];
}
export function categoriaICE(ice) { // índice cintura / estatura
  if (ice === null) return ['—', 'neutral'];
  if (ice < 0.5) return ['Saludable', 'ok'];
  if (ice < 0.6) return ['Riesgo aumentado', 'warn'];
  return ['Riesgo alto', 'bad'];
}

// % de grasa (hombres/mujeres por edad, referencia general de bioimpedancia)
export function categoriaGrasa(g, edad, sexo) {
  if (g === null) return ['—', 'neutral'];
  const H = sexo !== 'M', e = edad || 35;
  const [lo, ok, alto] = H ? (e < 40 ? [8, 20, 25] : e < 60 ? [11, 22, 28] : [13, 25, 30]) : (e < 40 ? [21, 33, 39] : e < 60 ? [23, 34, 40] : [24, 36, 42]);
  if (g < lo) return ['Bajo', 'warn'];
  if (g < ok) return ['Saludable', 'ok'];
  if (g < alto) return ['Alto', 'warn'];
  return ['Muy alto', 'bad'];
}
export function categoriaVisceral(v) {
  if (v === null) return ['—', 'neutral'];
  if (v <= 9) return ['Saludable', 'ok'];
  if (v <= 14) return ['Alto', 'warn'];
  return ['Muy alto', 'bad'];
}

// Pilares: cada uno da 0–1 contra su meta semanal (sin pasarse de 1).
export const PILARES = [
  { id: 'alimentacion', t: 'Alimentación' }, { id: 'ejercicio', t: 'Ejercicio' }, { id: 'lectura', t: 'Lectura' },
  { id: 'descanso', t: 'Descanso' }, { id: 'familia', t: 'Familia' },
];
const r01 = (v, meta) => (v === null || !meta ? null : Math.max(0, Math.min(1, v / meta)));
const prom = (arr) => { const v = arr.filter((x) => x !== null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
export function pilaresDe(reg, M) {
  if (!reg) return { alimentacion: null, ejercicio: null, lectura: null, descanso: null, familia: null, total: null };
  const p = {
    alimentacion: r01(n(reg.diasComida), M.diasComida),
    ejercicio: prom([r01(n(reg.ejercicioMin), M.ejercicioMin), r01(n(reg.pasos), M.pasos), r01(n(reg.fuerza), M.fuerza)]),
    lectura: r01(n(reg.lecturaMin), M.lecturaMin),
    descanso: r01(n(reg.sueno), M.sueno),
    familia: r01(n(reg.familia), M.familia),
  };
  p.total = prom(PILARES.map((x) => p[x.id]));
  return p;
}

export function calcularSalud(S, hoyISO) {
  const P = S.perfil, M = S.metas;
  const est = n(P.estatura) ? n(P.estatura) / 100 : null;
  const semanas = Object.keys(S.registros).sort();
  const filas = semanas.map((f) => ({ fecha: f, ...S.registros[f], pil: pilaresDe(S.registros[f], M) }));
  const conPeso = filas.filter((r) => n(r.peso) !== null);
  const ult = conPeso[conPeso.length - 1] || null, primero = conPeso[0] || null;
  const peso = ult ? n(ult.peso) : null;
  const imc = peso && est ? peso / (est * est) : null;
  const sanoMin = est ? 18.5 * est * est : null, sanoMax = est ? 24.9 * est * est : null;
  const ultCintura = [...filas].reverse().find((r) => n(r.cintura) !== null);
  const cintura = ultCintura ? n(ultCintura.cintura) : null;
  const ice = cintura && est ? cintura / (est * 100) : null;
  // metas de peso: la que tú pongas, o una sugerida (primer paso de 5% si hay sobrepeso)
  const pesoMetaFinal = n(P.pesoMeta) ?? (sanoMax && peso && peso > sanoMax ? Math.round(sanoMax) : null);
  const primeraMeta = peso && imc !== null && imc >= 25 ? Math.round(peso * 0.95 * 10) / 10 : null;
  const ritmo = n(P.ritmo) || 0.5;
  const faltan = peso && pesoMetaFinal ? Math.max(0, peso - pesoMetaFinal) : null;
  const semanasMeta = faltan !== null ? Math.ceil(faltan / ritmo) : null;
  const fechaMeta = semanasMeta !== null && ult ? addD(ult.fecha, semanasMeta * 7) : null;
  // ritmo real: últimas hasta 6 semanas con peso
  const ven = conPeso.slice(-6);
  let ritmoReal = null;
  if (ven.length >= 2) { const w = semanasEntre(ven[0].fecha, ven[ven.length - 1].fecha); if (w > 0) ritmoReal = (n(ven[0].peso) - n(ven[ven.length - 1].peso)) / w; }
  // calorías de referencia (Mifflin-St Jeor)
  const edad = n(P.edad), sexoH = P.sexo !== 'M';
  const tmb = peso && est && edad ? 10 * peso + 6.25 * est * 100 - 5 * edad + (sexoH ? 5 : -161) : null;
  const gasto = tmb ? tmb * (n(P.actividad) || 1.375) : null;
  const piso = sexoH ? 1500 : 1200;
  const kcalMeta = gasto && faltan ? Math.max(piso, Math.round((gasto - ritmo * 7700 / 7) / 50) * 50) : (gasto ? Math.round(gasto / 50) * 50 : null);
  const semHoy = viernesDe(hoyISO);
  const ultPil = [...filas].reverse().find((r) => r.pil.total !== null);
  const ultDe = (k) => { const r = [...filas].reverse().find((x) => n(x[k]) !== null); return r ? n(r[k]) : null; };
  const primeroDe = (k) => { const r = filas.find((x) => n(x[k]) !== null); return r ? n(r[k]) : null; };
  const grasa = ultDe('grasa'), visceral = ultDe('visceral'), musculo = ultDe('musculo');
  // masa grasa en kg: la semana más reciente que tenga peso y % de grasa juntos, contra la primera
  const conAmbos = filas.filter((r) => n(r.peso) !== null && n(r.grasa) !== null);
  const kgGrasa = (r) => (r ? n(r.peso) * n(r.grasa) / 100 : null);
  const grasaKg = kgGrasa(conAmbos[conAmbos.length - 1]), grasaKg0 = kgGrasa(conAmbos[0]);
  const musculo0 = primeroDe('musculo');
  return { est, filas, conPeso, ult, primero, peso, imc, catIMC: categoriaIMC(imc), sanoMin, sanoMax, cintura, ice, catICE: categoriaICE(ice),
    pesoMetaFinal, primeraMeta, ritmo, faltan, semanasMeta, fechaMeta, ritmoReal, tmb, gasto, kcalMeta, semHoy,
    bajado: primero && ult ? n(primero.peso) - n(ult.peso) : null, ultPil,
    grasa, catGrasa: categoriaGrasa(grasa, n(P.edad), P.sexo), visceral, catVisc: categoriaVisceral(visceral), musculo,
    grasaKg, cambioGrasaKg: conAmbos.length >= 2 ? grasaKg - grasaKg0 : null, cambioMusculo: musculo !== null && musculo0 !== null ? musculo - musculo0 : null };
}

// ---------- vistas ----------
const kg = (v, d = 1) => (v === null || v === undefined || isNaN(v) ? '—' : `${Number(v).toFixed(d)} kg`);
const num = (v, d = 0) => (v === null || v === undefined || isNaN(v) ? '—' : Number(v).toLocaleString('es-MX', { maximumFractionDigits: d }));
const pc = (v) => (v === null || v === undefined ? '—' : `${Math.round(v * 100)}%`);
const tono = (v) => (v === null ? 'neutral' : v >= 0.8 ? 'ok' : v >= 0.5 ? 'warn' : 'bad');
const mesCorto = (iso) => { if (!iso) return '—'; const m = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']; const [y, mm] = iso.split('-'); return `${m[Number(mm) - 1]} ${y}`; };

function campo(attr, key, val, label, help = '', type = 'number', step = 'any') {
  const v = val === null || val === undefined ? '' : val;
  return `<label class="f"><span>${label}</span><input type="${type}" step="${step}" inputmode="decimal" ${attr}="${key}" value="${esc(v)}">${help ? `<small>${help}</small>` : ''}</label>`;
}
function selector(attr, key, val, label, opts, help = '') {
  return `<label class="f"><span>${label}</span><select ${attr}="${key}">${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(val) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>${help ? `<small>${help}</small>` : ''}</label>`;
}

export function vistaSalud(ctx, semSal) {
  const { S, H, kpi, card, badge, canvas, mkChart, ds, C, tablaHTML, trHTML } = ctx;
  const M = S.metas, reg = S.registros[semSal] || {};
  const pil = pilaresDe(S.registros[semSal], M);
  const falta = !n(S.perfil.estatura);
  const ultimas = [...H.filas].reverse().slice(0, 12);
  const html = `
  ${falta ? `<div class="card aviso"><b>Primer paso:</b> pon tu estatura en <a href="#metasSalud">Metas de salud</a> para calcular tu IMC y tus metas de peso.</div>` : ''}
  <div class="kpis">
    ${kpi('Peso actual', kg(H.peso), H.ult ? `semana del ${dia(H.ult.fecha)}` : 'sin registros', '')}
    ${kpi('IMC', H.imc ? H.imc.toFixed(1) : '—', H.catIMC[0], H.catIMC[1] === 'bad' ? 'bad' : H.catIMC[1] === 'ok' ? 'ok' : '')}
    ${kpi('Peso saludable para tu estatura', H.sanoMin ? `${Math.round(H.sanoMin)}–${Math.round(H.sanoMax)} kg` : '—', 'IMC 18.5 a 24.9')}
    ${kpi('Meta de peso', kg(H.pesoMetaFinal, 0), H.semanasMeta ? `≈ ${mesCorto(H.fechaMeta)} a ${H.ritmo} kg/sem` : (H.pesoMetaFinal ? 'meta alcanzada' : 'define tu meta'), '')}
    ${kpi('Llevas', H.bajado === null ? '—' : `${H.bajado >= 0 ? '−' : '+'}${Math.abs(H.bajado).toFixed(1)} kg`, H.ritmoReal !== null ? `ritmo real ${H.ritmoReal.toFixed(2)} kg/sem` : 'desde tu primer registro', H.bajado > 0 ? 'ok' : '')}
    ${kpi('Bienestar de la semana', pc(pil.total), 'promedio de los 5 pilares', pil.total === null ? '' : pil.total >= 0.8 ? 'ok' : pil.total < 0.5 ? 'bad' : '')}
  </div>
  <div class="card ghbar"><div><b>Google Health</b> <span class="muted">${S.perfil.ghClientId ? (S.perfil.ghUltima ? `· última sincronización: ${S.perfil.ghUltima.replace('T', ' ').slice(0, 16)}` : '· listo para sincronizar') : '· falta configurar tu Client ID en <a href="#metasSalud">Metas de salud</a>'}</span></div>
    <button class="btn primary" data-action="ghSync" ${S.perfil.ghClientId ? '' : 'disabled'}>⟳ Sincronizar pasos, ritmo y sueño</button></div>
  <div class="weeknav"><button class="btn" data-action="salPrev">◀</button><b>Semana del ${dia(semSal)}</b> <span class="muted">(${dia(addD(semSal, -6))} al ${dia(semSal)})</span>
    <button class="btn" data-action="salNext">▶</button>${semSal !== H.semHoy ? '<button class="btn ghost" data-action="salHoy">Esta semana</button>' : ''}</div>
  <div class="grid2">
    ${card('1 · Cuerpo (una vez por semana, en ayunas)', `<div class="form">
      ${campo('data-sal-reg', 'peso', reg.peso, 'Peso (kg)', 'Misma báscula, misma hora: en la mañana, antes de desayunar.')}
      ${campo('data-sal-reg', 'cintura', reg.cintura, 'Cintura (cm)', 'A la altura del ombligo. Cada 2–4 semanas basta.')}
      ${campo('data-sal-reg', 'grasa', reg.grasa, '% de grasa corporal', 'Lo trae tu báscula al sincronizar, o cópialo de VeSync.')}
      ${campo('data-sal-reg', 'musculo', reg.musculo, 'Masa muscular (kg)', 'De VeSync ("Muscle Mass"). Debe mantenerse mientras bajas.')}
      ${campo('data-sal-reg', 'visceral', reg.visceral, 'Grasa visceral (índice)', 'De VeSync ("Visceral Fat"). Saludable: 9 o menos.', 'number', '1')}
    </div>`)}
    ${card('2 · Actividad (del celular o el reloj)', `<div class="form">
      ${campo('data-sal-reg', 'pasos', reg.pasos, 'Pasos: promedio diario', `Meta ${num(M.pasos)}. Se llena al sincronizar con Google Health.`)}
      ${campo('data-sal-reg', 'ejercicioMin', reg.ejercicioMin, 'Minutos de ejercicio en la semana', `Meta ${M.ejercicioMin} (caminar rápido cuenta).`)}
      ${campo('data-sal-reg', 'fuerza', reg.fuerza, 'Sesiones de fuerza', `Meta ${M.fuerza} por semana.`)}
      ${campo('data-sal-reg', 'fcReposo', reg.fcReposo, 'Ritmo cardiaco en reposo (lpm)', 'Lo trae tu Fitbit al sincronizar.')}
    </div>`)}
  </div>
  <div class="grid2">
    ${card('3 · Rutina de la semana', `<div class="form">
      ${campo('data-sal-reg', 'diasComida', reg.diasComida, 'Alimentación: días que cumplí mi plan (0–7)', `Meta ${M.diasComida} de 7.`, 'number', '1')}
      ${campo('data-sal-reg', 'lecturaMin', reg.lecturaMin, 'Lectura: minutos en la semana', `Meta ${M.lecturaMin} (≈${Math.round(M.lecturaMin / 7)} al día).`)}
      ${campo('data-sal-reg', 'sueno', reg.sueno, 'Descanso: horas de sueño promedio', `Meta ${M.sueno} h.`)}
      ${campo('data-sal-reg', 'familia', reg.familia, 'Familia: momentos de calidad', `Meta ${M.familia}: comidas sin celular, juegos, salidas.`, 'number', '1')}
      <label class="f full"><span>Notas de la semana</span><input type="text" data-sal-reg="notas" value="${esc(reg.notas || '')}" placeholder="¿Qué funcionó? ¿Qué no?"></label>
    </div>`)}
    ${card('Pilares de esta semana', `<div class="sems">${PILARES.map((p) => `<div class="sem"><span>${p.t}</span><b>${pc(pil[p.id])}</b>${badge(pil[p.id] === null ? 'sin dato' : pil[p.id] >= 0.8 ? 'Cumplido' : pil[p.id] >= 0.5 ? 'A medias' : 'Bajo', tono(pil[p.id]))}</div>`).join('')}</div>${canvas('c-pilares', 240)}`)}
  </div>
  <div class="grid2">
    ${card('Peso: real vs meta', canvas('c-peso', 280))}
    ${card('Bienestar semana a semana', canvas('c-bien', 280))}
  </div>
  ${card('Historial', ultimas.length ? tablaHTML(['Semana', 'Peso', 'IMC', '% grasa', 'Cintura', 'Pasos/día', 'Ejercicio', 'Sueño', 'Bienestar'],
    ultimas.map((r) => trHTML([`<a href="#salud" data-action="goSal" data-fecha="${r.fecha}">${dia(r.fecha)}</a>`, kg(n(r.peso)), n(r.peso) && H.est ? (n(r.peso) / (H.est * H.est)).toFixed(1) : '—', n(r.grasa) !== null ? `${num(r.grasa, 1)}%` : '—',
      n(r.cintura) ? `${num(r.cintura, 1)} cm` : '—', num(n(r.pasos)), n(r.ejercicioMin) !== null ? `${num(r.ejercicioMin)} min` : '—', n(r.sueno) !== null ? `${num(r.sueno, 1)} h` : '—', pc(r.pil.total)]))) : '<p class="muted">Todavía no hay semanas registradas. Empieza con tu peso de esta semana.</p>')}`;
  return { html, after: () => {
    mkChart('c-pilares', { type: 'radar', data: { labels: PILARES.map((p) => p.t), datasets: [ds('Esta semana', PILARES.map((p) => (pil[p.id] === null ? 0 : Math.round(pil[p.id] * 100))), C.green, { pointRadius: 3 })] },
      options: { plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.label}: ${c.parsed.r}%` } } }, scales: { r: { min: 0, max: 100, ticks: { display: false, stepSize: 25 }, grid: { color: 'rgba(127,127,127,.25)' }, angleLines: { color: 'rgba(127,127,127,.25)' }, pointLabels: { color: C.light } } } } });
    const F = H.conPeso; if (!F.length) return;
    const labs = F.map((r) => dia(r.fecha));
    // proyección: desde el primer registro, al ritmo elegido, hasta la meta
    const p0 = n(F[0].peso), meta = H.pesoMetaFinal;
    const proy = F.map((r) => (meta ? Math.max(meta, p0 - H.ritmo * semanasEntre(F[0].fecha, r.fecha)) : null));
    const dsets = [ds('Peso real', F.map((r) => n(r.peso)), C.navy, { borderWidth: 3, pointRadius: 3 }), ds('Plan', proy, C.orange, { borderDash: [5, 4], pointRadius: 0 })];
    if (meta) dsets.push(ds('Meta', F.map(() => meta), C.green, { pointRadius: 0, borderDash: [2, 3] }));
    if (H.sanoMax) dsets.push(ds('Límite saludable (IMC 25)', F.map(() => Math.round(H.sanoMax * 10) / 10), C.gray, { pointRadius: 0, borderDash: [1, 4] }));
    mkChart('c-peso', { type: 'line', data: { labels: labs, datasets: dsets },
      options: { plugins: { legend: { position: 'bottom', labels: { color: C.light, boxWidth: 12 } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${c.parsed.y?.toFixed(1)} kg` } } },
        scales: { x: { ticks: { color: C.light } }, y: { ticks: { color: C.light, callback: (v) => `${v} kg` } } } } });
    const W = H.filas.filter((r) => r.pil.total !== null);
    if (W.length) mkChart('c-bien', { type: 'bar', data: { labels: W.map((r) => dia(r.fecha)), datasets: PILARES.map((p, i) => ds(p.t, W.map((r) => (r.pil[p.id] === null ? 0 : Math.round(r.pil[p.id] * 20))), [C.green, C.blue, C.purple, C.light, C.orange][i], { backgroundColor: [C.green, C.blue, C.purple, C.light, C.orange][i] })) },
      options: { plugins: { legend: { position: 'bottom', labels: { color: C.light, boxWidth: 12 } }, tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${c.parsed.y * 5}%` } } },
        scales: { x: { stacked: true, ticks: { color: C.light } }, y: { stacked: true, max: 100, ticks: { color: C.light, callback: (v) => `${v}%` } } } } });
  } };
}

export function vistaMetasSalud(ctx) {
  const { S, H, kpi, card, badge } = ctx;
  const P = S.perfil, M = S.metas, T = S.textos;
  const html = `
  <div class="kpis">
    ${kpi('IMC', H.imc ? H.imc.toFixed(1) : '—', H.catIMC[0], H.catIMC[1] === 'bad' ? 'bad' : H.catIMC[1] === 'ok' ? 'ok' : '')}
    ${kpi('Cintura / estatura', H.ice ? H.ice.toFixed(2) : '—', H.catICE[0] + (H.ice ? ' (meta < 0.50)' : ''), H.catICE[1] === 'bad' ? 'bad' : H.catICE[1] === 'ok' ? 'ok' : '')}
    ${kpi('Primera meta (−5%)', kg(H.primeraMeta), H.primeraMeta ? 'el primer 5% ya mejora presión, azúcar y energía' : 'aplica si tu IMC es 25 o más')}
    ${kpi('Meta final', kg(H.pesoMetaFinal, 0), H.fechaMeta ? `≈ ${mesCorto(H.fechaMeta)} (${H.semanasMeta} semanas)` : '—')}
    ${kpi('% de grasa', H.grasa !== null ? `${H.grasa.toFixed(1)}%` : '—', H.grasa !== null ? H.catGrasa[0] + (H.grasaKg ? ` · ${H.grasaKg.toFixed(1)} kg de grasa` : '') : 'de tu báscula', H.catGrasa[1] === 'bad' ? 'bad' : H.catGrasa[1] === 'ok' ? 'ok' : '')}
    ${kpi('Grasa visceral', H.visceral !== null ? num(H.visceral) : '—', H.visceral !== null ? H.catVisc[0] + ' (meta 9 o menos)' : 'la que rodea tus órganos', H.catVisc[1] === 'bad' ? 'bad' : H.catVisc[1] === 'ok' ? 'ok' : '')}
    ${kpi('Músculo', H.musculo !== null ? `${H.musculo.toFixed(1)} kg` : '—', H.cambioMusculo !== null ? `${H.cambioMusculo >= 0 ? '+' : '−'}${Math.abs(H.cambioMusculo).toFixed(1)} kg desde el inicio` : 'que no baje al bajar de peso', H.cambioMusculo !== null && H.cambioMusculo < -1 ? 'bad' : '')}
    ${kpi('Energía de referencia', H.kcalMeta ? `${num(H.kcalMeta)} kcal/día` : '—', H.gasto ? `gastas ≈ ${num(Math.round(H.gasto / 50) * 50)} kcal/día` : 'necesita peso, estatura y edad')}
  </div>
  <div class="grid2">
    ${card('Tus datos', `<div class="form">
      ${campo('data-sal-perfil', 'estatura', P.estatura, 'Estatura (cm)')}
      ${campo('data-sal-perfil', 'edad', P.edad, 'Edad', '', 'number', '1')}
      ${selector('data-sal-perfil', 'sexo', P.sexo, 'Sexo', [['H', 'Hombre'], ['M', 'Mujer']])}
      ${selector('data-sal-perfil', 'actividad', P.actividad, 'Nivel de actividad', [[1.2, 'Sedentario (oficina, casi sin ejercicio)'], [1.375, 'Ligero (1–3 días de ejercicio)'], [1.55, 'Moderado (3–5 días)'], [1.725, 'Activo (6–7 días)']])}
      ${campo('data-sal-perfil', 'pesoMeta', P.pesoMeta, 'Mi meta de peso (kg)', H.sanoMax ? `Sugerida: ${Math.round(H.sanoMax)} kg (IMC 24.9). Vacío = usar la sugerida.` : '')}
      ${selector('data-sal-perfil', 'ritmo', P.ritmo, 'Ritmo para bajar', [[0.25, '0.25 kg por semana (suave)'], [0.5, '0.5 kg por semana (recomendado)'], [0.75, '0.75 kg por semana (exigente)']], 'Bajar más de ~1% de tu peso por semana suele perder músculo y rebotar.')}
      ${campo('data-sal-perfil', 'cinturaMeta', P.cinturaMeta, 'Mi meta de cintura (cm)', H.est ? `Saludable: menos de ${Math.round(H.est * 50)} cm (la mitad de tu estatura).` : '')}
    </div>`)}
    ${card('Metas semanales de tu rutina', `<div class="form">
      ${campo('data-sal-meta', 'pasos', M.pasos, 'Pasos promedio por día', '7,000–10,000 se asocia con mejor salud.')}
      ${campo('data-sal-meta', 'ejercicioMin', M.ejercicioMin, 'Minutos de ejercicio por semana', 'La OMS recomienda 150–300 moderados.')}
      ${campo('data-sal-meta', 'fuerza', M.fuerza, 'Sesiones de fuerza por semana', 'Mínimo 2 (protege músculo al bajar de peso).')}
      ${campo('data-sal-meta', 'diasComida', M.diasComida, 'Días por semana cumpliendo mi plan de comida')}
      ${campo('data-sal-meta', 'lecturaMin', M.lecturaMin, 'Minutos de lectura por semana')}
      ${campo('data-sal-meta', 'sueno', M.sueno, 'Horas de sueño por noche', 'Adultos: 7–9 h.')}
      ${campo('data-sal-meta', 'familia', M.familia, 'Momentos de calidad en familia por semana')}
    </div>`)}
  </div>
  ${card('Mis metas 2027: rutina integral', `<div class="form">${PILARES.map((p) => `<label class="f full"><span>${p.t}</span><input type="text" data-sal-txt="${p.id}" value="${esc(T[p.id] || '')}"></label>`).join('')}</div>`)}
  <div class="grid2">
    ${card('Semana tipo (sugerencia)', `<div class="tw"><table><thead><tr><th>Día</th><th>Cuerpo</th><th>Mente y familia</th></tr></thead><tbody>
      <tr><td>Lunes</td><td>Caminata 30 min</td><td>Lectura 20 min antes de dormir</td></tr>
      <tr><td>Martes</td><td>Fuerza 25 min (casa: sentadillas, lagartijas, plancha)</td><td>Cena sin celular</td></tr>
      <tr><td>Miércoles</td><td>Caminata 30 min</td><td>Lectura 20 min</td></tr>
      <tr><td>Jueves</td><td>Fuerza 25 min</td><td>Cena sin celular</td></tr>
      <tr><td>Viernes</td><td>Caminata + <b>registro aquí (10 min)</b></td><td>Lectura 20 min</td></tr>
      <tr><td>Sábado</td><td>Actividad larga (bici, cerro, parque)</td><td>Salida o actividad en familia</td></tr>
      <tr><td>Domingo</td><td>Descanso activo</td><td>Planear comidas de la semana · dormir a la misma hora</td></tr>
    </tbody></table></div>`)}
    ${card('Google Health (tu Fitbit Air)', `<div class="form">
      <label class="f full"><span>Client ID de Google (OAuth, aplicación web)</span><input type="text" data-sal-perfil="ghClientId" value="${esc(P.ghClientId || '')}" placeholder="1234567890-xxxx.apps.googleusercontent.com"><small>Se crea una sola vez en Google Cloud. No es secreto.</small></label>
      ${selector('data-sal-perfil', 'ghSemanas', P.ghSemanas || 8, 'Semanas a sincronizar', [[2, 'Últimas 2'], [4, 'Últimas 4'], [8, 'Últimas 8'], [12, 'Últimas 12']])}
    </div>
    <ul class="lista">
      <li><b>Qué trae:</b> pasos (promedio diario), minutos en zona activa (cuentan como ejercicio), ritmo cardiaco en reposo y horas de sueño, resumidos por semana.</li>
      <li><b>Qué no toca:</b> tu peso, cintura, fuerza y la rutina (comida, lectura, familia), que siguen siendo tuyos. Si ya escribiste tus minutos de ejercicio a mano, se respetan.</li>
      <li><b>Al sincronizar</b> se abre la ventana de Google: elige la cuenta donde está tu Fitbit Air y acepta los permisos de solo lectura.</li>
    </ul>`)}
  </div>
  <p class="muted">Estos cálculos son referencias generales (IMC, cintura/estatura y la fórmula Mifflin-St Jeor). Antes de cambiar mucho tu alimentación o empezar ejercicio intenso, consúltalo con tu médico; tu seguro de gastos médicos puede cubrir un chequeo.</p>`;
  return { html };
}
