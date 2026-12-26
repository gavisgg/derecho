(() => {
'use strict';
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app');
const LETRAS = 'ABCD';

/* ---------- Banco ---------- */
const Q = new Map();
for (const t of TEMAS) (BANCO[t.n] || []).forEach((q, i) => Q.set(`${t.n}-${i + 1}`, { ...q, id: `${t.n}-${i + 1}`, t: t.n }));
const idsDe = n => [...Q.values()].filter(q => q.t === n).map(q => q.id);
const TEMA = Object.fromEntries(TEMAS.map(t => [t.n, t]));

/* ---------- Guardado (en este navegador) ---------- */
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem('derecho.' + k)) ?? d; } catch { return d; } };
let avisado = false;
const guardar = (k, v) => {
  try { localStorage.setItem('derecho.' + k, JSON.stringify(v)); }
  catch { if (!avisado) { avisado = true; preguntar('No se puede guardar tu progreso', 'El navegador no permite guardar datos en esta página. Puedes seguir practicando, pero las estadísticas se perderán al cerrarla.', 'Entendido'); } }
};
let stats = leer('stats', {});       // id -> { a: aciertos, f: fallos, u: último (1 acierto, 0 fallo) }
let hist = leer('historial', []);    // exámenes terminados, el más reciente primero
let act = leer('actual', null);      // examen en curso
if (act && !act.qs?.every(x => Q.has(x.id))) act = null;
hist = hist.filter(h => h.qs?.every(x => Q.has(x.id)));

const baraja = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;
const plural = (n, s, p) => `${n.toLocaleString('es-ES')} ${n === 1 ? s : p}`;
const nota = (a, n) => (10 * a / n).toLocaleString('es-ES', { maximumFractionDigits: 1 });
const reloj = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const falladas = () => [...Q.keys()].filter(id => stats[id]?.u === 0);
const resumen = n => {
  const r = { bien: 0, mal: 0, a: 0, f: 0, total: 0 };
  for (const id of n ? idsDe(n) : Q.keys()) {
    const s = stats[id]; r.total++;
    if (s) { r.a += s.a; r.f += s.f; s.u ? r.bien++ : r.mal++; }
  }
  r.sin = r.total - r.bien - r.mal; return r;
};
const ok = x => x.r === 0;           // la opción 0 del banco es siempre la correcta
const cuenta = e => ({ n: e.qs.length, bien: e.qs.filter(ok).length, blanco: e.qs.filter(x => x.r === null).length, mal: e.qs.filter(x => x.r !== null && !ok(x)).length });

function preguntar(t, m, si) {
  const d = $('#dlg'); $('#dlg-t').textContent = t; $('#dlg-m').textContent = m; $('#dlg-ok').textContent = si;
  d.returnValue = 'no'; d.showModal(); $('#dlg-ok').focus();
  return new Promise(r => d.addEventListener('close', () => r(d.returnValue === 'si'), { once: true }));
}
const ir = h => { if (location.hash === h) pintar(); else location.hash = h; };

/* ---------- Crear exámenes ---------- */
async function empezar(ids, modo, titulo) {
  if (!ids.length) return;
  if (act && act.qs.some(x => x.r !== null || x.v) &&
    !await preguntar('Tienes un test a medias', `Si empiezas otro, se descartará «${act.titulo}».`, 'Empezar otro')) return;
  act = { id: Date.now(), modo, titulo, i: 0, s: 0, qs: baraja(ids).map(id => ({ id, o: baraja([0, 1, 2, 3]), r: null, v: false })) };
  guardar('actual', act); ir('#/test');
}
// Reparte por igual entre los temas elegidos
function elegir(temas, cuantas, filtro) {
  const montones = baraja(temas).map(n => baraja(idsDe(n).filter(filtro)));
  const out = [];
  while (out.length < cuantas && montones.some(m => m.length)) for (const m of montones) if (m.length && out.length < cuantas) out.push(m.pop());
  return out;
}
function anotar(x) {
  if (x.g) return; x.g = true;
  const s = stats[x.id] ||= { a: 0, f: 0, u: 0 };
  if (ok(x)) { s.a++; s.u = 1; } else { s.f++; s.u = 0; }
  guardar('stats', stats);
}

/* ---------- Inicio ---------- */
function vInicio() {
  const g = resumen(), f = falladas().length;
  app.innerHTML = `
  <section class="hero"><div class="wrap">
    <div class="intro">
      <div><h1>Llena los catorce tomos</h1>
      <p>Cada tomo es un tema con 300 preguntas. El pan de oro sube con las que aciertas: ${g.bien ? `llevas <b>${g.bien.toLocaleString('es-ES')}</b> de ${g.total.toLocaleString('es-ES')}` : 'elige uno para empezar'}.</p></div>
      <div class="cta">
        ${act ? `<a class="btn gold" href="#/test">Seguir: pregunta ${act.i + 1} de ${act.qs.length}</a>` : ''}
        <button class="btn ${act ? 'line' : 'gold'}" data-a="azar">Examen de todos los temas</button>
        <button class="btn line" data-a="fallos" ${f ? '' : 'disabled'}>${f ? `Repasar ${plural(f, 'fallo', 'fallos')}` : 'Sin fallos que repasar'}</button>
      </div>
    </div>
    <ol class="shelf">${TEMAS.map(t => { const r = resumen(t.n), p = pct(r.bien, r.total);
      return `<li><a class="spine c${t.n % 4}" style="--p:${p}%" href="#/nuevo/${t.n}" title="${esc(t.titulo)}" aria-label="Tema ${t.n}: ${esc(t.titulo)}. ${r.bien} de ${r.total} acertadas">
        <span class="leaf"></span><span class="num">${t.n}</span><span class="name">${esc(t.corto)}</span></a><span class="lvl" aria-hidden="true">${p}%</span></li>`; }).join('')}</ol>
  </div></section>
  <section class="wrap block"><h2>Temario</h2>
    <ul class="temario">${TEMAS.map(t => { const r = resumen(t.n);
      return `<li><a href="#/nuevo/${t.n}"><b>${t.n}</b><span>${esc(t.titulo)}</span><small>${r.bien + r.mal ? `${r.bien} acertadas, ${r.mal} falladas` : 'Sin empezar'}</small></a></li>`; }).join('')}</ul>
  </section>`;
  $('[data-a=azar]').onclick = () => empezar(elegir(TEMAS.map(t => t.n), 30, () => true), 'examen', 'Examen de todos los temas');
  $('[data-a=fallos]').onclick = () => empezar(elegir(TEMAS.map(t => t.n), 50, id => stats[id]?.u === 0), 'practica', 'Repaso de fallos');
}

/* ---------- Nuevo test ---------- */
const CANTIDADES = [10, 20, 30, 50, 100, 300];
const conf = Object.assign({ n: 20, modo: 'practica', de: 'todas' }, leer('conf', {}));
if (!CANTIDADES.includes(conf.n)) conf.n = 20;
let sel = new Set(TEMAS.map(t => t.n));
const FILTRO = { todas: () => true, nuevas: id => !stats[id], falladas: id => stats[id]?.u === 0 };
function vNuevo(arg) {
  if (arg) sel = TEMA[arg] ? new Set([+arg]) : sel;
  const radio = (name, ops) => ops.map(([v, t, d]) => `<label class="pick"><input type="radio" name="${name}" value="${v}" ${String(conf[name]) === String(v) ? 'checked' : ''}><span><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span></label>`).join('');
  app.innerHTML = `<div class="wrap block narrow"><h1>Nuevo test</h1>
  <form id="f">
    <fieldset><legend>Temas</legend>
      <div class="row"><button type="button" class="mini" data-s="1">Marcar todos</button><button type="button" class="mini" data-s="0">Quitar todos</button></div>
      <div class="temas">${TEMAS.map(t => `<label class="chk"><input type="checkbox" name="t" value="${t.n}" ${sel.has(t.n) ? 'checked' : ''}><span><b>${t.n}</b> ${esc(t.titulo)}</span></label>`).join('')}</div></fieldset>
    <fieldset><legend>Número de preguntas</legend><div class="picks six">${radio('n', CANTIDADES.map(x => [x, x]))}</div></fieldset>
    <fieldset><legend>Qué preguntas</legend><div class="picks">${radio('de', [['todas', 'Todas', 'Al azar entre las 300 de cada tema'], ['nuevas', 'Sin responder', 'Las que aún no has visto'], ['falladas', 'Falladas', 'Las que fallaste la última vez']])}</div></fieldset>
    <fieldset><legend>Corrección</legend><div class="picks two">${radio('modo', [['practica', 'Práctica', 'Se corrige al responder cada pregunta'], ['examen', 'Examen', 'Se corrige todo al terminar']])}</div></fieldset>
    <div class="bar"><p id="hay" role="status"></p><button class="btn big" id="go">Empezar</button></div>
  </form></div>`;
  const f = $('#f');
  const upd = () => {
    sel = new Set($$('[name=t]:checked', f).map(x => +x.value));
    conf.n = +f.elements.n.value; conf.de = f.elements.de.value; conf.modo = f.elements.modo.value; guardar('conf', conf);
    const hay = [...sel].flatMap(idsDe).filter(FILTRO[conf.de]).length, k = Math.min(hay, conf.n);
    $('#go').disabled = !k; $('#go').textContent = k ? `Empezar ${plural(k, 'pregunta', 'preguntas')}` : 'Empezar';
    $('#hay').textContent = !sel.size ? 'Marca al menos un tema.' : !hay ? (conf.de === 'falladas' ? 'No tienes fallos pendientes en estos temas.' : 'Ya has respondido todas las preguntas de estos temas.') : `${plural(hay, 'pregunta disponible', 'preguntas disponibles')}.`;
  };
  f.onchange = upd; upd();
  $$('[data-s]', f).forEach(b => b.onclick = () => { $$('[name=t]', f).forEach(c => c.checked = b.dataset.s === '1'); upd(); });
  f.onsubmit = e => {
    e.preventDefault(); const ts = [...sel];
    const t = ts.length === 1 ? `Tema ${ts[0]}: ${TEMA[ts[0]].corto}` : ts.length === TEMAS.length ? 'Todos los temas' : `Temas ${ts.join(', ')}`;
    empezar(elegir(ts, conf.n, FILTRO[conf.de]), conf.modo, t + (conf.de === 'falladas' ? ' (falladas)' : ''));
  };
}

/* ---------- Pregunta ---------- */
// x: respuesta, ver: mostrar corrección, vivo: se puede contestar
function hPregunta(x, ver, vivo) {
  const q = Q.get(x.id);
  return `<p class="meta"><span class="tag c${q.t % 4}">Tema ${q.t}</span>${esc(TEMA[q.t].corto)}</p>
  <h2 class="enun" id="enun" tabindex="-1">${esc(q.p)}</h2>
  <div class="ops" role="group" aria-labelledby="enun">${x.o.map((k, i) => {
    const cl = ver ? (k === 0 ? 'ok' : k === x.r ? 'ko' : 'off') : (k === x.r ? 'sel' : '');
    const nt = ver ? (k === 0 ? (x.r === 0 ? 'Tu respuesta, correcta' : 'Correcta') : k === x.r ? 'Tu respuesta' : '') : '';
    const inn = `<i>${ver && k === 0 ? '✓' : ver && k === x.r ? '✕' : LETRAS[i]}</i><span>${esc(q.o[k])}${nt ? `<small>${nt}</small>` : ''}</span>`;
    return vivo ? `<button type="button" class="op ${cl}" data-k="${k}" ${ver ? 'disabled' : ''} aria-pressed="${k === x.r}">${inn}</button>` : `<div class="op ${cl}">${inn}</div>`;
  }).join('')}</div>
  ${ver ? hSolucion(x, q) : ''}`;
}
const hSolucion = (x, q) => `<section class="sol ${x.r === null ? 'nd' : ok(x) ? 'ok' : 'ko'}" aria-live="polite">
  <h3>${x.r === null ? 'No la respondiste' : ok(x) ? 'Correcto' : 'Incorrecto'}: la respuesta es la ${LETRAS[x.o.indexOf(0)]}</h3>
  <p>${esc(q.e)}</p>
  <blockquote>«${esc(q.c)}»<cite>${esc(FUENTES[q.f])}${q.a ? ', apartado ' + esc(q.a) : ''}</cite></blockquote></section>`;

/* ---------- Test en curso ---------- */
let tic;
function vTest() {
  if (!act) return ir('#/nuevo');
  const visto = x => x.v || (act.modo === 'practica' && x.r !== null);
  const draw = foco => {
    const x = act.qs[act.i], ver = visto(x), n = act.qs.length, ult = act.i === n - 1;
    const hechas = act.qs.filter(y => y.r !== null || y.v).length;
    app.innerHTML = `<div class="wrap block test">
      <div class="thead"><div><b>${esc(act.titulo)}</b><small>${act.modo === 'practica' ? 'Práctica' : 'Examen'}, pregunta ${act.i + 1} de ${n}</small></div>
        <span class="clock" id="clock" aria-label="Tiempo">${reloj(act.s)}</span><button class="btn ghost" id="fin">Terminar</button></div>
      <div class="prog" role="progressbar" aria-label="Preguntas respondidas" aria-valuemin="0" aria-valuemax="${n}" aria-valuenow="${hechas}"><i style="width:${pct(hechas, n)}%"></i></div>
      <article class="card">${hPregunta(x, ver, true)}
        <div class="acts"><button class="btn ghost" id="prev" ${act.i ? '' : 'disabled'}>Anterior</button>
        ${ver ? '' : `<button class="btn ghost" id="ver">Ver respuesta</button>`}
        <button class="btn" id="next">${ult ? 'Terminar' : 'Siguiente'}</button></div></article>
      <nav class="mapa" aria-label="Ir a una pregunta">${act.qs.map((y, i) => { const v = visto(y), c = v ? (ok(y) ? 'ok' : y.r === null ? 'nd' : 'ko') : y.r !== null ? 'sel' : '';
        return `<button type="button" class="${c}" data-i="${i}" ${i === act.i ? 'aria-current="true"' : ''} aria-label="Pregunta ${i + 1}${{ ok: ', acertada', ko: ', fallada', nd: ', respuesta vista', sel: ', respondida' }[c] || ''}">${i + 1}</button>`; }).join('')}</nav>
      <p class="keys">Teclado: A, B, C, D para responder; V para ver la respuesta; flechas para moverte.</p></div>`;
    $$('.op', app).forEach(b => b.onclick = () => resp(+b.dataset.k));
    $('#prev').onclick = () => mover(-1);
    $('#next').onclick = () => ult ? terminar() : mover(1);
    $('#fin').onclick = terminar;
    if ($('#ver')) $('#ver').onclick = revelar;
    $$('.mapa button', app).forEach(b => b.onclick = () => { act.i = +b.dataset.i; guardar('actual', act); draw('enun'); });
    if (foco === 'enun') { scrollTo({ top: 0 }); $('#enun').focus({ preventScroll: true }); }
    if (foco === 'sol') { $('#next').focus({ preventScroll: true }); $('.sol')?.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
    if (typeof foco === 'number') $(`.op[data-k="${foco}"]`).focus({ preventScroll: true });
  };
  const resp = k => {
    const x = act.qs[act.i]; if (visto(x)) return;
    x.r = act.modo === 'examen' && x.r === k ? null : k;   // en examen se puede desmarcar
    if (act.modo === 'practica') anotar(x);
    guardar('actual', act); draw(act.modo === 'practica' ? 'sol' : k);
  };
  const revelar = () => { const x = act.qs[act.i]; if (visto(x)) return; x.v = true; anotar(x); guardar('actual', act); draw('sol'); };
  const mover = d => { const j = act.i + d; if (j < 0 || j >= act.qs.length) return; act.i = j; guardar('actual', act); draw('enun'); };
  const terminar = async () => {
    const faltan = act.qs.filter(x => x.r === null && !x.v).length;
    if (faltan && !await preguntar('¿Terminar el test?', faltan === 1 ? 'Queda 1 pregunta sin responder. Contará como no acertada.' : `Quedan ${faltan} preguntas sin responder. Contarán como no acertadas.`, 'Terminar')) return;
    if (!act) return;
    const e = act; e.qs.forEach(x => { if (x.r !== null) anotar(x); });
    act = null; guardar('actual', null); hist.unshift(e); hist = hist.slice(0, 150); guardar('historial', hist);
    ir('#/resultado/' + e.id);
  };
  teclas = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || $('#dlg').open) return;
    const k = e.key.toLowerCase(), i = 'abcd'.indexOf(k) >= 0 ? 'abcd'.indexOf(k) : '1234'.indexOf(k);
    if (i >= 0) resp(act.qs[act.i].o[i]);
    else if (k === 'v') revelar(); else if (k === 'arrowright') mover(1); else if (k === 'arrowleft') mover(-1);
    else return; e.preventDefault();
  };
  tic = setInterval(() => { if (document.hidden || !act) return; act.s++; const c = $('#clock'); if (c) c.textContent = reloj(act.s); if (act.s % 5 === 0) guardar('actual', act); }, 1000);
  draw();
}

/* ---------- Resultado ---------- */
const repetir = (e, solo) => {
  const ids = e.qs.filter(x => !solo || !ok(x)).map(x => x.id), base = e.titulo.replace(/ \((repetido|solo fallos)\)$/, '');
  empezar(ids, e.modo, `${base} (${solo ? 'solo fallos' : 'repetido'})`);
};
function vResultado(id) {
  const e = hist.find(h => String(h.id) === id); if (!e) return ir('#/historial');
  const c = cuenta(e), no = c.n - c.bien, apto = c.bien / c.n >= .5;
  const ts = [...new Set(e.qs.map(x => Q.get(x.id).t))].sort((a, b) => a - b);
  app.innerHTML = `<div class="wrap block narrow">
    <section class="res"><div class="big-n ${apto ? 'ok' : 'ko'}"><b>${nota(c.bien, c.n)}</b><span>sobre 10</span></div>
      <div><h1>${no === 0 ? 'Pleno de aciertos' : c.bien / c.n >= .8 ? 'Muy bien' : apto ? 'Aprobado' : 'Toca repasar'}</h1>
      <p>${esc(e.titulo)}. ${plural(c.bien, 'acierto', 'aciertos')}, ${plural(c.mal, 'fallo', 'fallos')} y ${c.blanco} sin responder en ${reloj(e.s)}.</p>
      <div class="row">${no ? `<button class="btn" id="rf">Repetir solo ${no === 1 ? 'la no acertada' : `las ${no} no acertadas`}</button>` : ''}<button class="btn ${no ? 'ghost' : ''}" id="rt">Repetir el examen</button></div></div></section>
    ${ts.length > 1 ? `<h2>Por temas</h2><ul class="mt">${ts.map(t => { const xs = e.qs.filter(x => Q.get(x.id).t === t), b = xs.filter(ok).length; return `<li><span><b>${t}</b> ${esc(TEMA[t].corto)}</span><span class="meter"><i style="width:${pct(b, xs.length)}%"></i></span><span class="v">${b} de ${xs.length}</span></li>`; }).join('')}</ul>` : ''}
    <div class="row sb"><h2>Corrección</h2><div class="seg" role="group" aria-label="Filtrar preguntas"><button type="button" data-f="0" aria-pressed="${!!no}">No acertadas (${no})</button><button type="button" data-f="1" aria-pressed="${!no}">Todas (${c.n})</button></div></div>
    <div id="rev"></div></div>`;
  const lista = todas => { $('#rev').innerHTML = e.qs.filter(x => todas || !ok(x)).map(x => `<article class="card rev">${hPregunta(x, true, false).replace('id="enun" tabindex="-1"', '').replace(' role="group" aria-labelledby="enun"', '')}</article>`).join('') || '<p class="empty">No hay fallos en este examen.</p>'; };
  lista(!no);
  $$('.seg button', app).forEach(b => b.onclick = () => { $$('.seg button', app).forEach(y => y.setAttribute('aria-pressed', y === b)); lista(b.dataset.f === '1'); });
  if ($('#rf')) $('#rf').onclick = () => repetir(e, true);
  $('#rt').onclick = () => repetir(e, false);
}

/* ---------- Historial ---------- */
let soloFallos = false;
function vHistorial() {
  const L = hist.filter(e => !soloFallos || cuenta(e).bien < e.qs.length);
  app.innerHTML = `<div class="wrap block narrow"><div class="row sb"><h1>Exámenes hechos</h1>
    ${hist.length ? `<div class="seg" role="group" aria-label="Filtrar exámenes"><button type="button" data-f="0" aria-pressed="${!soloFallos}">Todos</button><button type="button" data-f="1" aria-pressed="${soloFallos}">Con fallos</button></div>` : ''}</div>
    ${L.length ? `<ul class="hist">${L.map(e => { const c = cuenta(e), no = c.n - c.bien; return `<li><a class="n ${c.bien / c.n >= .5 ? 'ok' : 'ko'}" href="#/resultado/${esc(e.id)}" aria-label="Ver corrección, nota ${nota(c.bien, c.n)}">${nota(c.bien, c.n)}</a>
      <div class="d"><a href="#/resultado/${esc(e.id)}">${esc(e.titulo)}</a><small>${new Date(+e.id).toLocaleString('es-ES', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}. ${c.bien} de ${c.n} acertadas</small></div>
      <div class="row">${no ? `<button class="btn ghost" data-r="${esc(e.id)}" data-s="1">Repetir ${plural(no, 'fallo', 'fallos')}</button>` : ''}<button class="btn ghost" data-r="${esc(e.id)}">Repetir entero</button></div></li>`; }).join('')}</ul>`
    : hist.length ? '<p class="empty">Ningún examen con fallos.</p>' : `<div class="empty"><p>Cuando termines un test aparecerá aquí, y podrás repetirlo entero o solo con lo que fallaste.</p><a class="btn" href="#/nuevo">Hacer el primer test</a></div>`}</div>`;
  $$('.seg button', app).forEach(b => b.onclick = () => { soloFallos = b.dataset.f === '1'; vHistorial(); });
  $$('[data-r]', app).forEach(b => b.onclick = () => repetir(hist.find(h => String(h.id) === b.dataset.r), !!b.dataset.s));
}

/* ---------- Estadísticas ---------- */
function vEstadisticas() {
  const g = resumen(), resp = g.a + g.f;
  const media = hist.length ? (hist.reduce((s, e) => s + 10 * cuenta(e).bien / e.qs.length, 0) / hist.length).toLocaleString('es-ES', { maximumFractionDigits: 1 }) : '–';
  app.innerHTML = `<div class="wrap block"><h1>Estadísticas</h1>
    <dl class="kpis"><div><dt>Acierto global</dt><dd>${resp ? pct(g.a, resp) + '%' : '–'}</dd></div><div><dt>Preguntas vistas</dt><dd>${(g.bien + g.mal).toLocaleString('es-ES')}<small> de ${g.total.toLocaleString('es-ES')}</small></dd></div><div><dt>Fallos pendientes</dt><dd>${g.mal}</dd></div><div><dt>Nota media</dt><dd>${media}<small>${hist.length ? ` en ${plural(hist.length, 'examen', 'exámenes')}` : ''}</small></dd></div></dl>
    <h2>Por temas</h2>
    <p class="leg"><span><i class="ok"></i>Acertadas</span><span><i class="ko"></i>Falladas</span><span><i></i>Sin responder</span><em>Cuenta tu última respuesta a cada pregunta. El porcentaje incluye todos los intentos.</em></p>
    <ul class="est">${TEMAS.map(t => { const r = resumen(t.n), n = r.a + r.f; return `<li>
      <div class="tt"><b>${t.n}</b><span>${esc(t.titulo)}</span></div>
      <div class="stack" role="img" aria-label="${r.bien} acertadas, ${r.mal} falladas, ${r.sin} sin responder" title="${r.bien} acertadas, ${r.mal} falladas, ${r.sin} sin responder">${r.bien ? `<i class="ok" style="flex:${r.bien}"></i>` : ''}${r.mal ? `<i class="ko" style="flex:${r.mal}"></i>` : ''}${r.sin ? `<i style="flex:${r.sin}"></i>` : ''}</div>
      <div class="nums"><strong>${n ? pct(r.a, n) + '%' : '–'}</strong><small>${n ? `${r.a} aciertos de ${n}` : 'Sin intentos'}</small></div>
      <div class="go"><a class="mini" href="#/nuevo/${t.n}" aria-label="Practicar tema ${t.n}">Practicar</a>${r.mal ? `<button class="mini" data-t="${t.n}">Repasar ${plural(r.mal, 'fallo', 'fallos')}</button>` : ''}</div></li>`; }).join('')}</ul>
    <h2>Tus datos</h2><p class="mut">El progreso se guarda solo en este navegador. Descarga una copia para llevarlo a otro dispositivo.</p>
    <div class="row"><button class="btn ghost" id="exp">Descargar copia</button><button class="btn ghost" id="imp">Cargar copia</button><input type="file" id="file" accept="application/json,.json" hidden><button class="btn ghost danger" id="del">Borrar progreso</button></div><p id="msg" role="status" class="mut"></p></div>`;
  $$('[data-t]', app).forEach(b => b.onclick = () => empezar(elegir([+b.dataset.t], 300, id => stats[id]?.u === 0), 'practica', `Tema ${b.dataset.t}: ${TEMA[b.dataset.t].corto} (falladas)`));
  $('#exp').onclick = () => {
    const a = document.createElement('a'), u = URL.createObjectURL(new Blob([JSON.stringify({ app: 'derecho', stats, historial: hist })], { type: 'application/json' }));
    a.href = u; a.download = `derecho-progreso-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  };
  $('#imp').onclick = () => $('#file').click();
  $('#file').onchange = async ev => {
    try {
      const d = JSON.parse(await ev.target.files[0].text());
      if (d.app !== 'derecho' || typeof d.stats !== 'object' || !Array.isArray(d.historial)) throw 0;
      if (!await preguntar('¿Cargar esta copia?', 'Sustituirá el progreso que hay ahora en este navegador.', 'Cargar')) { ev.target.value = ''; return; }
      const st = {};
      for (const [id, s] of Object.entries(d.stats)) if (Q.has(id)) st[id] = { a: +s.a || 0, f: +s.f || 0, u: s.u ? 1 : 0 };
      stats = st; hist = d.historial.filter(h => Number.isFinite(h.id) && h.qs?.length && h.qs.every(x => Q.has(x.id) && Array.isArray(x.o) && x.o.length === 4)).map(h => ({ ...h, titulo: String(h.titulo), s: +h.s || 0 }));
      guardar('stats', stats); guardar('historial', hist); vEstadisticas(); $('#msg').textContent = 'Copia cargada.';
    } catch { $('#msg').textContent = 'Ese archivo no es una copia de esta web. Elige el .json que descargaste aquí.'; ev.target.value = ''; }
  };
  $('#del').onclick = async () => {
    if (!await preguntar('¿Borrar todo el progreso?', 'Se eliminarán las estadísticas, los exámenes hechos y el test en curso. No se puede deshacer.', 'Borrar')) return;
    stats = {}; hist = []; act = null; guardar('stats', stats); guardar('historial', hist); guardar('actual', null); vEstadisticas(); $('#msg').textContent = 'Progreso borrado.';
  };
}

/* ---------- Rutas ---------- */
let teclas = null;
addEventListener('keydown', e => teclas?.(e));
const V = { '': vInicio, nuevo: vNuevo, test: vTest, resultado: vResultado, historial: vHistorial, estadisticas: vEstadisticas };
function pintar() {
  clearInterval(tic); teclas = null;
  if (act) guardar('actual', act);
  const [, r = '', arg] = location.hash.split('/');
  $$('[data-nav]').forEach(a => a.dataset.nav === r ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  scrollTo(0, 0); (V[r] || vInicio)(arg);
}
addEventListener('hashchange', () => { pintar(); app.focus({ preventScroll: true }); });
$('#theme').onclick = () => {
  const h = document.documentElement, osc = h.dataset.theme ? h.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  h.dataset.theme = osc ? 'light' : 'dark'; try { localStorage.setItem('derecho.tema', h.dataset.theme); } catch {}
};
pintar();
})();
