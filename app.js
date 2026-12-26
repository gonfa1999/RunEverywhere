'use strict';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const KEY = 'runeverywhere:v2';
const ORANGE = '#e65100', VIOLET = '#8f73e0';
const SPEEDS = [1, 10, 30, 60, 120, 300, 600, 1200, 3600];

/* ---------- Estado ---------- */
// preset: una maratón de marathons.js, o null para el recorrido propio (pts).
let S = Share.clean({ title: 'Mi carrera', preset: 'nyc', pts: [], draw: 1 });
let past = [], base = null, course = null, race = null, tab = 'route', follow = null, field = [];
/* Una carrera abierta desde un enlace vive en la dirección, para no pisar la que tenías guardada. */
const linked = Share.decode(location.hash.slice(1));
let replay = !!linked; // la primera salida de una carrera compartida repite el mismo resultado
if (linked) S = linked;
else try { S = Share.clean(JSON.parse(localStorage.getItem(KEY))) || S; } catch { /* sin datos guardados */ }
const save = () => { try { linked ? history.replaceState(null, '', '#' + Share.encode(S)) : localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* almacenamiento no disponible */ } };
const preset = () => MARATHONS.find(m => m.id === S.preset);
const raceName = () => preset()?.name || S.title.trim() || 'Mi carrera';
addEventListener('hashchange', () => location.reload());

/* ---------- Formato ---------- */
const pad = n => String(n).padStart(2, '0');
const clock = s => { s = Math.round(s); const h = s / 3600 | 0, m = (s % 3600) / 60 | 0; return (h ? h + ':' + pad(m) : m) + ':' + pad(s % 60); };
const km = m => (m / 1000).toLocaleString('es-ES', { minimumFractionDigits: m < 1e5 ? 2 : 0, maximumFractionDigits: m < 1e5 ? 2 : 0 }) + ' km';
const parsePace = s => { const m = /^\s*(\d{1,2})[:.,'](\d{2})\s*$/.exec(s); if (!m || +m[2] > 59) return null; const v = m[1] * 60 + +m[2]; return v >= 140 && v <= 1200 ? v : null; };

/* ---------- Geometría ---------- */
const rad = Math.PI / 180;
function hav(a, b) {
  const x = Math.sin((b[1] - a[1]) * rad / 2), y = Math.sin((b[0] - a[0]) * rad / 2);
  return 12742017.6 * Math.asin(Math.sqrt(x * x + Math.cos(a[1] * rad) * Math.cos(b[1] * rad) * y * y));
}
function cumulate(co) { const c = [0]; for (let i = 1; i < co.length; i++) c.push(c[i - 1] + hav(co[i - 1], co[i])); return c; }
function along(co, cum, d) {
  let lo = 0, hi = cum.length - 1;
  if (d <= 0) return co[0]; if (d >= cum[hi]) return co[hi];
  while (hi - lo > 1) { const m = lo + hi >> 1; cum[m] <= d ? lo = m : hi = m; }
  const f = (d - cum[lo]) / ((cum[hi] - cum[lo]) || 1);
  return [co[lo][0] + (co[hi][0] - co[lo][0]) * f, co[lo][1] + (co[hi][1] - co[lo][1]) * f];
}

/* ---------- Mapa ---------- */
let map = null, ready = false, wpMarks = [];
function startMap() {
  if (!window.maplibregl) { $('map').innerHTML = '<p style="padding:90px 20px">No se ha podido cargar el mapa. Comprueba la conexión y recarga la página.</p>'; return; }
  map = new maplibregl.Map({ container: 'map', style: 'https://tiles.openfreemap.org/styles/positron', center: preset()?.coords[0] || S.pts[0] || [-3.7, 40.42], zoom: preset() ? 10 : S.pts.length ? 13.5 : 4, attributionControl: false });
  map.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: 'Rutas: <a href="https://routing.openstreetmap.de/about.html">FOSSGIS/OSRM</a>, <a href="https://www.openstreetmap.org/fixthemap">corregir el mapa</a>. Maratones: <a href="https://github.com/jojomango/marathon-majors">marathon-majors</a>. Altitud: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md">Terrain Tiles</a>. <span id="satcredit" hidden>Imágenes: Esri, Maxar, Earthstar Geographics y comunidad SIG. </span>Búsqueda: <a href="https://photon.komoot.io">Photon</a> y <a href="https://open-meteo.com">Open-Meteo</a>' }));
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.ScaleControl(), 'bottom-left');
  map.on('load', () => {
    map.addSource('route', { type: 'geojson', data: line([]) });
    const layout = { 'line-join': 'round', 'line-cap': 'round' };
    // El satélite va bajo las etiquetas del mapa, para que los nombres sigan a la vista.
    const labels = map.getStyle().layers.find(l => l.type === 'symbol')?.id;
    map.addSource('sat', { type: 'raster', tileSize: 256, maxzoom: 19, tiles: ['https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'] });
    map.addLayer({ id: 'sat', type: 'raster', source: 'sat', layout: { visibility: 'none' } }, labels);
    map.addLayer({ id: 'route-case', type: 'line', source: 'route', layout, paint: { 'line-color': '#fff', 'line-width': 7 } });
    map.addLayer({ id: 'route', type: 'line', source: 'route', layout, paint: { 'line-color': ORANGE, 'line-width': 3.5 } });
    const none = { type: 'FeatureCollection', features: [] }, halo = { 'text-color': '#1f1735', 'text-halo-color': '#fff', 'text-halo-width': 2 };
    map.addSource('kms', { type: 'geojson', data: none });
    map.addLayer({ id: 'kms', type: 'symbol', source: 'kms', layout: { 'text-field': ['get', 'k'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.8 }, paint: halo });
    // kind: 0 pelotón, 1 podio, 2 corredor seguido
    map.addSource('field', { type: 'geojson', data: none });
    const by = (a, b, c) => ['match', ['get', 'kind'], 1, b, 2, c, a];
    map.addLayer({ id: 'field', type: 'circle', source: 'field', layout: { 'circle-sort-key': ['get', 'z'] }, paint: { 'circle-radius': by(5, 10, 9), 'circle-color': by(VIOLET, ORANGE, '#fff'), 'circle-stroke-color': by('#fff', '#fff', '#1f1735'), 'circle-stroke-width': by(1.5, 2, 4) } });
    map.addLayer({ id: 'podium', type: 'symbol', source: 'field', filter: ['==', ['get', 'kind'], 1], layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-allow-overlap': true, 'text-ignore-placement': true, 'symbol-sort-key': ['get', 'z'] }, paint: { 'text-color': '#fff' } });
    map.addLayer({ id: 'followed', type: 'symbol', source: 'field', filter: ['==', ['get', 'kind'], 2], layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 14, 'text-anchor': 'bottom', 'text-offset': [0, -1], 'text-allow-overlap': true }, paint: halo });
    map.on('click', 'field', e => { if (race) pick(e.features[0].properties.i); });
    for (const ev of ['mouseenter', 'mouseleave']) map.on(ev, 'field', () => map.getCanvas().style.cursor = ev === 'mouseenter' ? 'pointer' : '');
    setBase();
    ready = true; drawRoute(); fit(false);
    setTimeout(() => document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'), 5000); // queda plegado tras el botón «i»
  });
  map.on('click', e => {
    if (tab !== 'route' || S.preset) return;
    const p = [e.lngLat.wrap().lng, e.lngLat.lat].map(v => +v.toFixed(6)), at = base ? legNear(e.point) : -1;
    if (S.pts.length >= 50) return note('El máximo son 50 puntos.');
    edit(() => at >= 0 ? S.pts.splice(at + 1, 0, p) : S.pts.push(p));
  });
}
const line = co => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: co } });
function legNear(pt) { // tramo entre puntos sobre el que se ha pulsado, o -1
  let best = 11, at = -1; const c = base.coords;
  let prev = map.project(c[0]);
  for (let i = 1; i < c.length; i++) {
    const q = map.project(c[i]), dx = q.x - prev.x, dy = q.y - prev.y, f = Math.max(0, Math.min(1, ((pt.x - prev.x) * dx + (pt.y - prev.y) * dy) / (dx * dx + dy * dy || 1)));
    const h = Math.hypot(pt.x - prev.x - f * dx, pt.y - prev.y - f * dy);
    if (h < best) { best = h; at = base.cum[i - 1] + f * (base.cum[i] - base.cum[i - 1]); }
    prev = q;
  }
  if (at < 0) return -1;
  let i = 0; while (i < base.legs.length - 1 && base.legs[i] < at) i++;
  return i;
}
function drawRoute() {
  if (!ready) return;
  map.getSource('route').setData(line(base ? base.coords : []));
  const D = base ? base.cum.at(-1) : 0, gap = [1, 5, 10, 50, 100, 500, 1000].find(g => D / 1000 / g <= 16) || 5000, marks = [];
  for (let k = gap; k * 1000 < D; k += gap) marks.push({ type: 'Feature', properties: { k: k.toLocaleString('es-ES') + ' km' }, geometry: { type: 'Point', coordinates: along(base.coords, base.cum, k * 1000) } });
  map.getSource('kms').setData({ type: 'FeatureCollection', features: marks });
  wpMarks.forEach(m => m.remove()); wpMarks = [];
  $('map').classList.toggle('draw', tab === 'route' && !S.preset);
  if (tab !== 'route' || S.preset) return;
  S.pts.forEach((p, i) => {
    const el = document.createElement('button');
    el.className = 'wp' + (i ? '' : ' start'); el.textContent = i + 1; el.type = 'button'; el.setAttribute('aria-label', `Quitar el punto ${i + 1}`);
    const m = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(p).addTo(map);
    let moved = false;
    m.on('dragstart', () => moved = true);
    m.on('dragend', () => { const l = m.getLngLat().wrap(); edit(() => S.pts[i] = [+l.lng.toFixed(6), +l.lat.toFixed(6)]); });
    el.onclick = e => { e.stopPropagation(); if (!moved) edit(() => S.pts.splice(i, 1)); };
    wpMarks.push(m);
  });
}
function setBase() {
  const sat = document.querySelector('[name=base]:checked').value === 'sat'; if (!ready && !map?.getLayer('sat')) return;
  map.setLayoutProperty('sat', 'visibility', sat ? 'visible' : 'none'); map.setPaintProperty('route-case', 'line-width', sat ? 9 : 7);
  const c = $('satcredit'); if (c) c.hidden = !sat;
}
document.querySelectorAll('[name=base]').forEach(i => i.onchange = setBase);
function fit(anim = !calm) {
  const c = base ? base.coords : S.pts; if (!map || c.length < 2) return;
  map.resize();
  const b = new maplibregl.LngLatBounds(); c.forEach(p => b.extend(p));
  map.fitBounds(b, { padding: { top: innerWidth > 1000 ? 84 : 120, bottom: 40, left: 40, right: 60 }, animate: anim, maxZoom: 16 });
}

/* ---------- Recorrido ---------- */
function edit(fn) { past.push(JSON.stringify(S.pts)); if (past.length > 100) past.shift(); S.pts = S.pts.map(p => p.slice()); replay = false; fn(); build(); }
function note(txt, retry) {
  $('note').hidden = !txt; $('note').textContent = txt || '';
  if (retry) { const b = document.createElement('button'); b.textContent = 'Reintentar'; b.onclick = () => build(); $('note').append(' ', b); }
}
let job = 0, lastCall = 0, cache = {};
const wait = ms => new Promise(r => setTimeout(r, ms));
async function getJSON(url, ms = 15000) { const r = await fetch(url, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); }
async function footRoute(pts, id) {
  const key = pts.join(';'); if (cache[key]) return cache[key];
  await wait(Math.max(300, lastCall + 1100 - Date.now())); // el servicio pide un máximo de una petición por segundo
  if (id !== job) return null;
  lastCall = Date.now();
  const j = await getJSON(`https://routing.openstreetmap.de/routed-foot/route/v1/foot/${key}?overview=full&geometries=geojson`);
  if (j.code !== 'Ok') throw new Error(j.code);
  return cache[key] = { coords: j.routes[0].geometry.coordinates, legs: j.routes[0].legs.map(l => l.distance) };
}
async function build() {
  const id = ++job; race = null; stop(); base = course = null; save(); note(''); syncRoute();
  const m = preset();
  if (m) { // trazado guardado: se ajusta a la distancia oficial, porque sigue el eje de las calles
    const cum = cumulate(m.coords), f = 42195 / cum.at(-1);
    base = { coords: m.coords, cum: cum.map(d => d * f), legs: [] }; drawRoute(); compose(m.ele); return refresh();
  }
  const pts = S.kind === 'loop' && S.pts.length > 1 ? [...S.pts, S.pts[0]] : S.pts;
  if (pts.length < 2) { drawRoute(); return refresh(); }
  const straight = { coords: pts, legs: pts.slice(1).map((p, i) => hav(pts[i], p)) };
  let r = straight, msg = '';
  base = pack(straight); drawRoute(); refresh('Calculando el recorrido…');
  if (S.mode === 'foot') {
    try { r = await footRoute(pts, id); }
    catch { msg = 'No se ha encontrado un camino a pie entre estos puntos o el servicio de rutas no responde. De momento van unidos en línea recta.'; }
    if (id !== job) return;
  }
  base = pack(r); if (msg) note(msg, true); drawRoute();
  const D = base.cum.at(-1);
  if (D < 200) return refresh('El recorrido es demasiado corto. Añade puntos hasta llegar a 200 m.');
  refresh('Calculando las cuestas…');
  let ele;
  try { ele = await elevation(base); } catch { ele = null; }
  if (id !== job) return;
  if (!ele && !msg) note('No se han podido cargar las altitudes. La carrera se simulará en llano.', true);
  compose(ele); refresh();
}
function pack({ coords, legs }) {
  const cum = cumulate(coords), tot = legs.reduce((a, b) => a + b, 0) || 1, f = cum.at(-1) / tot; let s = 0;
  return { coords, cum, legs: legs.map(l => s += l * f) };
}
/* Altitud: teselas «terrarium», donde cada píxel codifica metros en RGB. */
const tiles = new Map();
function tile(z, x, y) {
  const k = `${z}/${x}/${y}`;
  if (!tiles.has(k)) {
    const p = new Promise((ok, no) => {
      const im = new Image(); im.crossOrigin = 'anonymous'; const to = setTimeout(() => no(new Error('timeout')), 15000);
      im.onload = () => { clearTimeout(to); const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0); ok(g.getImageData(0, 0, 256, 256).data); };
      im.onerror = () => { clearTimeout(to); no(new Error('tile')); };
      im.src = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${k}.png`;
    });
    p.catch(() => tiles.delete(k)); tiles.set(k, p);
    if (tiles.size > 200) tiles.delete(tiles.keys().next().value);
  }
  return tiles.get(k);
}
async function elevation(b) {
  const D = b.cum.at(-1), n = Math.max(8, Math.min(1500, Math.round(D / 20))), pos = Array.from({ length: n + 1 }, (_, i) => along(b.coords, b.cum, D * i / n));
  let z = 14, px, set;
  do {
    const w = 2 ** z * 256;
    px = pos.map(([lo, la]) => { const s = Math.sin(Math.max(-85, Math.min(85, la)) * rad); return [(lo + 540) % 360 / 360 * w, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * w]; });
    set = new Set(px.map(([x, y]) => (x >> 8) + '/' + (y >> 8)));
  } while (set.size > 24 && z-- > 3);
  const got = {}; await Promise.all([...set].map(async k => { const [x, y] = k.split('/'); got[k] = await tile(z, x, y); }));
  const raw = px.map(([x, y]) => { const o = got[(x >> 8) + '/' + (y >> 8)], i = ((y & 255) * 256 + (x & 255)) * 4; return Math.max(0, o[i] * 256 + o[i + 1] + o[i + 2] / 256 - 32768); });
  // Media móvil de unos 200 m: quita el ruido de edificios y puentes.
  const h = Math.max(1, Math.round(100 / (D / n)));
  const loop = S.kind === 'loop'; // en un circuito la salida y la meta deben casar
  let e = raw; for (let k = 0; k < 2; k++) e = e.map((_, i) => { let s = 0, c = 0; for (let j = i - h; j <= i + h; j++) { const q = loop ? (j % n + n) % n : j; if (q >= 0 && q <= n) { s += e[q]; c++; } } return s / c; });
  return e;
}
/* Repite el trazado según vueltas o ida y vuelta y deja el perfil completo. */
function compose(ele) {
  let co = base.coords, e = ele || [0, 0]; const kind = S.preset ? 'one' : S.kind, reps = kind === 'loop' ? S.laps : 1, D0 = base.cum.at(-1);
  let full = co, prof = e;
  if (kind === 'back') { full = [...co, ...co.slice(0, -1).reverse()]; prof = [...e, ...e.slice(0, -1).reverse()]; }
  for (let i = 1; i < reps; i++) { full = full.concat(co.slice(1)); prof = prof.concat(e.slice(1)); }
  const cum = S.preset ? base.cum : cumulate(full), length = cum.at(-1), n = prof.length - 1, step = length / n;
  const grade = Array.from({ length: n }, (_, i) => (prof[i + 1] - prof[i]) / step);
  let up = 0, ref = prof[0]; // solo cuentan subidas de más de 2 m seguidos
  for (const v of prof) { if (v > ref + 2) { up += v - ref; ref = v; } else if (v < ref) ref = v; }
  course = { coords: full, cum, length, step, grade, prof, up, hasEle: !!ele, lap: D0, reps };
}

/* ---------- Corredores ---------- */
let open = 0;
const options = (o, v) => Object.entries(o).map(([k, x]) => `<option value="${k}"${k === v ? ' selected' : ''}>${x.name || x}</option>`).join('');
const makeField = () => field = Field.make(S.n, S.level, S.draw).map((r, i) => S.edits[i] || r);
const rowText = r => `<b>${esc(r.name)}</b><small>${Sim.STRATS[r.strategy].name}, fondo ${Sim.STAMINA[r.stamina].name.toLowerCase()}</small>`;
function renderField() {
  $('n').value = S.n; $('level').innerHTML = options(Field.LEVELS, S.level);
  const q = $('filter').value.trim().toLowerCase();
  const rows = field.map((r, i) => ({ r, i })).filter(({ r, i }) => !q || r.name.toLowerCase().includes(q) || String(i + 1) === q);
  $('runners').innerHTML = rows.map(({ r, i }) => `<li data-i="${i}"><button aria-expanded="${i === open}"><span class="n">${i + 1}</span><span>${rowText(r)}</span><span class="t">${clock(r.pace)}<small>min/km</small></span></button>${i === open ? form(r, i) : ''}</li>`).join('') || '<li class="pad muted">Ningún corredor coincide con la búsqueda.</li>';
}
const form = (r, i) => `<div class="form"><label class="wide">Nombre<input type="text" data-k="name" maxlength="30" value="${esc(r.name)}"></label><label>Ritmo<input type="text" data-k="pace" value="${clock(r.pace)}"></label><label>Fondo<select data-k="stamina">${options(Sim.STAMINA, r.stamina)}</select></label><label class="wide">Estrategia<select data-k="strategy">${options(Sim.STRATS, r.strategy)}</select></label></div>`;
function dirty() { replay = false; race = null; stop(); save(); refresh(); }
$('runners').addEventListener('input', e => {
  const k = e.target.dataset.k; if (!k) return; const li = e.target.closest('li'), i = +li.dataset.i, r = { ...field[i] };
  if (k === 'pace') { const v = parsePace(e.target.value); e.target.setAttribute('aria-invalid', !v); if (!v) return; r.pace = v; } else r[k] = e.target.value;
  field[i] = S.edits[i] = r;
  const b = li.querySelector('button').children; b[1].innerHTML = rowText(r); b[2].firstChild.textContent = clock(r.pace);
  dirty();
});
$('runners').addEventListener('change', e => { if (e.target.dataset.k === 'pace') { e.target.value = clock(field[e.target.closest('li').dataset.i].pace); e.target.setAttribute('aria-invalid', false); } });
$('runners').addEventListener('click', e => {
  const b = e.target.closest('li>button'); if (!b) return; const i = +b.parentNode.dataset.i;
  open = open === i ? -1 : i; renderField(); $('runners').querySelector(`[data-i="${i}"]>button`).focus({ preventScroll: true });
});
$('filter').oninput = renderField;
const redraw = () => { makeField(); renderField(); dirty(); };
$('n').onchange = e => { S.n = Math.max(Field.MIN, Math.min(Field.MAX, e.target.value | 0)); redraw(); };
const reroll = () => { S.draw = Math.random() * 2 ** 31 | 0; S.edits = S.edits[0] ? { 0: S.edits[0] } : {}; redraw(); };
$('level').onchange = e => { S.level = e.target.value; reroll(); };
$('gen').onclick = reroll;

/* ---------- Carrera ---------- */
let T = 0, playing = false, frame = 0, last = 0, rankAt = 0, mapAt = 0;
function launch() {
  if (!replay) S.seed = Math.random() * 2 ** 31 | 0;
  replay = false; follow = null; save();
  race = field.map((r, i) => ({ r, i, res: Sim.simulate(course, r, S.seed + i * 7919) }));
  race.end = Math.max(...race.map(x => x.res.finish)); race.win = Math.min(...race.map(x => x.res.finish));
  const want = race.end / 75, sp = SPEEDS.reduce((a, b) => Math.abs(Math.log(b / want)) < Math.abs(Math.log(a / want)) ? b : a);
  $('speed').value = sp; $('scrub').max = Math.ceil(race.end); T = 0;
  show('race'); fit(); playing = true; last = 0; cancelAnimationFrame(frame); frame = requestAnimationFrame(tick);
}
function stop() { playing = false; cancelAnimationFrame(frame); if (ready) map.getSource('field').setData({ type: 'FeatureCollection', features: [] }); }
function tick(now) {
  if (!race) return;
  if (playing) { if (last) T = Math.min(race.end, T + Math.min(now - last, 200) / 1000 * $('speed').value); last = now; if (T >= race.end) playing = false; }
  paint(now); if (playing) frame = requestAnimationFrame(tick);
}
function standings() {
  return race.map(x => ({ ...x, d: Sim.at(x.res, x.res.dist, T), en: Sim.at(x.res, x.res.energy, T), done: T >= x.res.finish }))
    .sort((a, b) => a.done && b.done ? a.res.finish - b.res.finish : b.done - a.done || b.d - a.d || a.i - b.i);
}
function paint(now = 1e12) {
  const st = standings();
  if (ready && (now - mapAt > 30 || !playing)) {
    mapAt = now === 1e12 ? 0 : now;
    map.getSource('field').setData({ type: 'FeatureCollection', features: st.map((x, p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: along(course.coords, course.cum, x.d) },
      properties: { i: x.i, z: x.i === follow ? 1e4 : 1e3 - p, kind: x.i === follow ? 2 : p < 3 ? 1 : 0, label: x.i === follow ? x.r.name : String(p + 1) } })) });
  }
  if (follow != null && map && playing) { const x = st.find(x => x.i === follow); map.setCenter(along(course.coords, course.cum, x.d)); }
  $('clock').textContent = clock(T); $('scrub').value = T; $('pp').textContent = playing ? 'Pausa' : T >= race.end ? 'Repetir' : 'Seguir';
  dots(st);
  if (now - rankAt > 400 || !playing) { rankAt = now === 1e12 ? 0 : now; rank(st); }
}
function rank(st) {
  const lead = st[0], active = document.activeElement?.closest?.('#rank button')?.dataset.i, over = T >= race.end;
  const who = follow ?? 0, pos = st.findIndex(x => x.i === who), me = st[pos], name = esc(me.r.name);
  $('mine').innerHTML = `<strong>${name}: ${pos + 1}.º de ${st.length}</strong><span class="muted">${me.done ? 'Llega en ' + clock(me.res.finish) : km(me.d) + ' recorridos'}${over && pos ? '. Gana ' + esc(lead.r.name) + ' con ' + clock(lead.res.finish) : ''}</span>`;
  $('followme').textContent = follow == null ? 'Seguir' : 'Ver todos';
  $('rank').innerHTML = st.map((x, p) => {
    const back = Math.max(0, x.d - 100), dt = Sim.timeAt(x.res, x.d) - Sim.timeAt(x.res, back);
    const pace = x.done ? x.res.finish / course.length * 1000 : x.d > 100 ? dt / (x.d - back) * 1000 : 0;
    const gap = p ? (x.done ? x.res.finish : T) - Sim.timeAt(lead.res, x.d) : 0;
    return `<li${p < 3 ? ' class="top"' : ''}><button data-i="${x.i}" aria-pressed="${x.i === follow}"><span class="n">${p + 1}</span><span><b>${esc(x.r.name)}</b><small>${Sim.STRATS[x.r.strategy].name}</small></span><span class="t">${x.done ? clock(x.res.finish) : p ? '+' + clock(gap) : km(x.d)}<small>${pace ? clock(pace) + ' min/km' : 'En la salida'}</small></span></button></li>`;
  }).join('');
  if (active != null) $('rank').querySelector(`[data-i="${active}"]`)?.focus({ preventScroll: true });
  splits(me);
}
function splits(me) {
  const box = $('splits'); box.hidden = follow == null; if (follow == null) return;
  const x = race[follow], L = course.length, u = L < 3000 ? 500 : L <= 15000 ? 1000 : L <= 110000 ? 5000 : 25000, d = me.d, rows = [];
  for (let a = 0; a < d - 1; a += u) { const b = Math.min(a + u, L); if (b > d + 0.1 || b - a < 100) break; rows.push([b, (Sim.timeAt(x.res, b) - Sim.timeAt(x.res, a)) / (b - a) * 1000]); }
  const v = rows.map(r => r[1]), lo = Math.min(...v), hi = Math.max(...v);
  box.innerHTML = `<h3>Energía: ${Math.round(me.en * 100)} %</h3><div class="energy" style="display:block"><i style="width:${me.en * 100}%"></i></div><h2>Ritmo por tramos</h2>` + (rows.length ? rows.map(([b, p]) => `<div><span>${(b / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} km</span><i style="width:${100 - 60 * (p - lo) / Math.max(hi - lo, 20)}%"></i><span>${clock(p)}</span></div>`).join('') + '<p class="muted">En min/km. Cuanto más larga la barra, más rápido.</p>' : '<p class="muted">Aún no ha completado el primer tramo.</p>');
}
$('followme').onclick = () => { if (race) pick(follow ?? 0); };
// pointerdown: la lista se redibuja varias veces por segundo y un click se perdería entre dos redibujados.
let press = null;
$('rank').addEventListener('pointerdown', e => press = { i: e.target.closest('button')?.dataset.i, y: e.clientY });
$('rank').addEventListener('pointerup', e => { if (press?.i != null && Math.abs(e.clientY - press.y) < 10) pick(+press.i); press = null; });
$('rank').addEventListener('keydown', e => { const b = e.target.closest('button'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(+b.dataset.i); } });
function pick(i) {
  follow = follow === i ? null : i;
  if (follow == null) fit(); else if (map) map.jumpTo({ center: along(course.coords, course.cum, Sim.at(race[i].res, race[i].res.dist, T)), zoom: Math.max(map.getZoom(), 14) });
  document.querySelector('.body').scrollTop = 0; paint();
}
$('pp').onclick = () => { if (!race) return; if (!playing && T >= race.end) T = 0; playing = !playing; last = 0; cancelAnimationFrame(frame); playing ? frame = requestAnimationFrame(tick) : paint(); };
$('scrub').oninput = e => { T = Math.min(+e.target.value, race.end); last = 0; if (!playing) paint(); };
$('speed').innerHTML = SPEEDS.map(s => `<option value="${s}">${s}×</option>`).join('');

/* ---------- Perfil ---------- */
let X = d => d, Y = () => 0;
function profile() {
  const s = $('prof'), W = s.clientWidth, H = s.clientHeight; if (!W) return;
  if (!course) { s.innerHTML = `<text x="0" y="${H / 2}">Aquí verás el perfil del recorrido.</text>`; return; }
  const p = course.prof, lo = Math.min(...p), hi = Math.max(...p), top = Math.max(hi, lo + 30), l = 48, r = 16, t = 12, b = 20;
  X = d => l + d / course.length * (W - l - r); Y = e => H - b - 6 - (e - lo) / (top - lo) * (H - b - t - 6);
  const k = Math.max(1, Math.floor(p.length / 1200)), q = []; for (let i = 0; i < p.length; i += k) q.push([i, p[i]]); q.push([p.length - 1, p.at(-1)]);
  const path = q.map(([i, e]) => X(i * course.step).toFixed(1) + ',' + Y(e).toFixed(1)).join('L');
  const every = [0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 5000].find(v => course.length / 1000 / v <= Math.max(3, W / 90)) || 5000; let ticks = '';
  for (let v = every; v * 1000 < course.length; v += every) if (X(v * 1000) < W - 40) ticks += `<text x="${X(v * 1000)}" y="${H - 4}" text-anchor="middle">${v.toLocaleString('es-ES')} km</text>`;
  s.innerHTML = `<path d="M${path}L${W - r},${H - b}L${l},${H - b}Z" fill="#e6ddfb"/><path d="M${path}" fill="none" stroke="#8f73e0" stroke-width="2"/>`
    + (course.hasEle ? `<text x="0" y="${Y(hi) + 4}">${Math.round(hi)} m</text>${Y(lo) - Y(hi) > 16 ? `<text x="0" y="${Y(lo) + 4}">${Math.round(lo)} m</text>` : ''}` : '<text x="0" y="14">Sin altitud</text>') + ticks + '<g id="dots"></g>';
  if (race) dots(standings());
}
function dots(st) {
  const g = $('dots'); if (!g) return;
  g.innerHTML = st.map((x, p) => ({ ...x, p })).reverse().sort((a, b) => (a.i === follow) - (b.i === follow)).map(x => { const me = x.i === follow, f = Math.min(course.prof.length - 1, x.d / course.step), i = f | 0, e = course.prof[i] + ((course.prof[i + 1] ?? course.prof[i]) - course.prof[i]) * (f - i); return `<circle cx="${X(x.d).toFixed(1)}" cy="${Y(e).toFixed(1)}" r="${me ? 6 : x.p < 3 ? 5 : 3}" fill="${me ? '#fff' : x.p < 3 ? ORANGE : VIOLET}" stroke="${me ? '#1f1735' : '#fff'}" stroke-width="${me ? 3 : 1}"/>`; }).join('');
}
const sizer = new ResizeObserver(profile); sizer.observe($('prof'));

/* ---------- Página ---------- */
function refresh(why = '') {
  if (!why && !base) why = S.pts.length ? 'Añade al menos un punto más en el mapa.' : 'Marca dos puntos o más en el mapa.';
  $('name').textContent = raceName(); $('why').textContent = why; $('why').hidden = !why;
  $('f-dist').hidden = $('f-up').hidden = !course;
  if (course) { $('f-dist').innerHTML = `Distancia <b>${km(course.length)}</b>`; $('f-up').innerHTML = `Desnivel positivo <b>${course.hasEle ? Math.round(course.up) + ' m' : 'sin datos'}</b>`; }
  $('go').disabled = !course; $('go').textContent = race ? 'Repetir' : 'Dar la salida';
  $('undo').disabled = !past.length; $('clear').disabled = !S.pts.length; $('gpx').disabled = !course; $('t-race').disabled = !race; $('play').hidden = !race;
  if (tab === 'race' && !race) show('route'); profile();
}
const shape = c => { // silueta del recorrido para la lista
  const k = Math.cos(c[0][1] * rad), xs = c.map(p => p[0] * k), ys = c.map(p => -p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, s = Math.min(58 / w, 46 / h);
  return `<svg viewBox="0 0 64 52" aria-hidden="true"><path d="M${xs.map((x, i) => (3 + (58 - w * s) / 2 + (x - x0) * s).toFixed(1) + ' ' + (3 + (46 - h * s) / 2 + (ys[i] - y0) * s).toFixed(1)).join('L')}"/></svg>`;
};
$('races').innerHTML = MARATHONS.map(m => `<li><button data-p="${m.id}">${shape(m.coords)}<span><b>${m.name}</b><span>${m.finishers.toLocaleString('es-ES')} llegados en 2026</span></span></button></li>`).join('')
  + '<li><button data-p=""><svg viewBox="0 0 64 52" aria-hidden="true"><path d="M32 14v24M20 26h24"/></svg><span><b>Crear mi recorrido</b><span>En cualquier lugar del mundo</span></span></button></li>';
$('races').onclick = e => { const b = e.target.closest('button'); if (!b) return; S.preset = b.dataset.p || null; replay = false; build(); fit(); };
function syncRoute() {
  $('title').value = S.title; $('laps').value = S.laps; $('lapbox').hidden = S.kind !== 'loop'; $('own').hidden = !!S.preset;
  document.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.p || null) === S.preset));
  for (const k of ['mode', 'kind']) document.querySelector(`[name=${k}][value=${S[k]}]`).checked = true;
}
function show(t) {
  if (t !== tab) document.querySelector('.body').scrollTop = 0;
  tab = t; document.body.dataset.tab = t;
  document.querySelectorAll('[data-tab]').forEach(b => { const on = b.dataset.tab === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $('p-' + b.dataset.tab).hidden = !on; });
  drawRoute(); refresh(); if (race) paint();
}
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => show(b.dataset.tab));
document.querySelector('.tabs').addEventListener('keydown', e => { const s = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!s) return; const l = [...document.querySelectorAll('[data-tab]:not(:disabled)')], n = l[(l.indexOf(document.activeElement) + s + l.length) % l.length]; n.focus(); show(n.dataset.tab); });
$('go').onclick = () => { if (!course) return; stop(); launch(); };
$('title').oninput = e => { S.title = e.target.value; $('name').textContent = raceName(); save(); };
$('undo').onclick = () => { if (past.length) { S.pts = JSON.parse(past.pop()); build(); } };
$('clear').onclick = () => edit(() => S.pts = []);
document.querySelectorAll('[name=mode],[name=kind]').forEach(i => i.onchange = () => { S[i.name] = i.value; build(); });
$('laps').onchange = e => { S.laps = Math.max(1, Math.min(50, e.target.value | 0)); build(); };
$('gpx').onclick = () => {
  const p = course.coords.map(c => `<trkpt lat="${c[1]}" lon="${c[0]}"/>`).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="RunEverywhere" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${esc(raceName())}</name><trkseg>\n${p}\n</trkseg></trk></gpx>`], { type: 'application/gpx+xml' }));
  a.download = (raceName().replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'carrera') + '.gpx'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

$('share').hidden = !location.protocol.startsWith('http');
$('share').onclick = async () => {
  const url = location.href.split('#')[0] + '#' + Share.encode(S), b = $('share');
  try { await navigator.clipboard.writeText(url); b.textContent = 'Enlace copiado'; setTimeout(() => b.textContent = 'Compartir', 2500); }
  catch { $('link').value = url; $('link').hidden = false; $('link').select(); }
};

/* ---------- Buscador ---------- */
let typing, asked = 0;
/* Reserva si Photon no responde: solo encuentra poblaciones y algunos lugares, por nombre exacto. */
async function cities(q) {
  const j = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?count=5&language=es&name=${encodeURIComponent(q)}`);
  return (j.results || []).map(r => ({ geometry: { coordinates: [r.longitude, r.latitude] }, properties: { name: r.name, state: r.admin1, country: r.country, zoom: r.population ? 12 : 14 } }));
}
async function find() {
  const q = $('q').value.trim(), id = ++asked, box = $('hits'); if (q.length < 3) { box.hidden = true; return; }
  let html;
  try {
    const c = map?.getCenter(), near = c && map.getZoom() > 8 ? `&lat=${c.lat.toFixed(2)}&lon=${c.lng.toFixed(2)}` : '';
    let f;
    try { f = (await getJSON(`https://photon.komoot.io/api/?limit=5&q=${encodeURIComponent(q)}${near}`, 6000)).features; }
    catch { f = await cities(q); }
    if (id !== asked) return;
    find.hits = f; html = f.length ? f.map((h, i) => { const p = h.properties; return `<li><button type="button" data-h="${i}">${esc(p.name || p.street || q)}<small>${esc([...new Set([p.city, p.state, p.country])].filter(x => x && x !== p.name).join(', '))}</small></button></li>`; }).join('') : '<li><p>Ningún lugar coincide. Prueba con la ciudad o el país.</p></li>';
  } catch { if (id !== asked) return; html = '<li><p>El buscador no responde. Puedes mover el mapa a mano.</p></li>'; }
  box.innerHTML = html; box.hidden = false;
}
$('q').oninput = () => { clearTimeout(typing); typing = setTimeout(find, 450); };
$('search').onsubmit = e => { e.preventDefault(); clearTimeout(typing); find(); };
$('hits').onclick = e => {
  const h = find.hits?.[e.target.closest('button')?.dataset.h]; if (!h || !map) return;
  const x = h.properties.extent; $('hits').hidden = true; $('q').value = h.properties.name || ''; asked++;
  if (x) map.fitBounds([[x[0], x[3]], [x[2], x[1]]], { padding: 40, maxZoom: 16, animate: !calm }); else map.jumpTo({ center: h.geometry.coordinates, zoom: h.properties.zoom || 15 });
};
document.addEventListener('keydown', e => { if (e.key === 'Escape') $('hits').hidden = true; });
document.addEventListener('pointerdown', e => { if (!e.target.closest('#search')) $('hits').hidden = true; });

{ const again = replay; startMap(); makeField(); renderField(); show('route'); build(); replay = again; }
