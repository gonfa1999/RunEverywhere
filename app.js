'use strict';
const $ = id => document.getElementById(id);
const { clock } = RaceMap, { hav, cumulate, along } = Course;
const calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
const KEY = 'runeverywhere:v2';
const SPEEDS = [1, 10, 30, 60, 120, 300, 600, 1200, 3600];

/* ---------- Estado ---------- */
// preset: una maratón de marathons.js, o null para el recorrido propio (pts).
let S = Share.clean({ title: '', preset: 'nyc', pts: [], draw: 1 });
let past = [], base = null, course = null, race = null, tab = 'route', follow = null, field = [];
/* Una carrera abierta desde un enlace vive en la dirección, para no pisar la que tenías guardada. */
const linked = Share.decode(location.hash.slice(1));
let replay = !!linked; // la primera salida de una carrera compartida repite el mismo resultado
if (linked) S = linked;
else try { S = Share.clean(JSON.parse(localStorage.getItem(KEY))) || S; } catch { /* sin datos guardados */ }
if (S.title === 'Mi carrera') S.title = '';
const query = new URLSearchParams(location.search);
if (!linked && MARATHONS.some(m => m.id === query.get('m'))) S.preset = query.get('m');
if (!linked && query.has('crear')) S.preset = null;
if (location.search) history.replaceState(null, '', location.pathname + location.hash);
const save = () => { try { linked ? history.replaceState(null, '', '#' + Share.encode(S)) : localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* almacenamiento no disponible */ } };
const preset = () => MARATHONS.find(m => m.id === S.preset);
const raceName = () => S.preset === 'gpx' ? S.track.name || t('track') : S.preset ? t('race.' + S.preset) : S.title.trim() || t('myrace');
addEventListener('hashchange', () => location.reload());

/* ---------- Formato ---------- */
const km = m => Site.num(m / 1000, m < 1e5 ? 2 : 0) + ' km';
const parsePace = s => { const m = /^\s*(\d{1,2})[:.,'](\d{2})\s*$/.exec(s); if (!m || +m[2] > 59) return null; const v = m[1] * 60 + +m[2]; return v >= 140 && v <= 1200 ? v : null; };

const rad = Math.PI / 180;

/* ---------- Mapa ---------- */
let map = null, ready = false, wpMarks = [];
function startMap() {
  if (!window.maplibregl) { $('map').innerHTML = `<p style="padding:90px 20px">${t('noMap')}</p>`; return; }
  map = new maplibregl.Map({ container: 'map', style: RaceMap.style(), center: preset()?.coords[0] || S.pts[0] || [-3.7, 40.42], zoom: preset() ? 10 : S.pts.length ? 13.5 : 4, attributionControl: false });
  credits();
  map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');
  map.addControl(new maplibregl.ScaleControl(), 'bottom-left');
  let first = true;
  map.on('style.load', () => { // también al cambiar de tema, que trae otro estilo de mapa
    RaceMap.addLayers(map); ready = true; setBase(); drawRoute(); if (race) paint();
    if (first) { first = false; fit(false); setTimeout(foldCredits, 5000); }
  });
  map.on('click', 'field', e => { if (race) pick(e.features[0].properties.i); });
  for (const ev of ['mouseenter', 'mouseleave']) map.on(ev, 'field', () => map.getCanvas().style.cursor = ev === 'mouseenter' ? 'pointer' : '');
  map.on('click', e => {
    if (tab !== 'route' || S.preset) return;
    const p = [e.lngLat.wrap().lng, e.lngLat.lat].map(v => +v.toFixed(6)), at = base ? legNear(e.point) : -1;
    if (S.pts.length >= 50) return note(t('max50'));
    edit(() => at >= 0 ? S.pts.splice(at + 1, 0, p) : S.pts.push(p));
  });
}
let credit = null;
const foldCredits = () => document.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show'); // queda plegado tras el botón «i»
function credits() {
  const a = (url, txt) => `<a href="${url}">${txt}</a>`;
  if (credit) map.removeControl(credit);
  credit = new maplibregl.AttributionControl({ compact: true, customAttribution: t('credits', { osrm: a('https://routing.openstreetmap.de/about.html', 'FOSSGIS/OSRM'), fix: a('https://www.openstreetmap.org/fixthemap', t('fixmap')), mm: a('https://github.com/jojomango/marathon-majors', 'marathon-majors'), tt: a('https://github.com/tilezen/joerd/blob/master/docs/attribution.md', 'Terrain Tiles'), sat: t('satCredit'), ph: a('https://photon.komoot.io', 'Photon'), om: a('https://open-meteo.com', 'Open-Meteo') }) });
  map.addControl(credit);
}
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
let sweepNext = true, sweeping = null; // el recorrido se traza solo al abrir la página o al elegir otro, no en cada retoque
function drawRoute() {
  if (!ready) return;
  const zoned = $('zonemap').checked && course?.hasEle && !!lap;
  if (sweeping && (sweeping.base !== base || zoned)) { sweeping.stop(); sweeping = null; }
  if (sweepNext && course && !zoned && !Motion.calm) { sweeping = { base, stop: RaceMap.sweep(map, base, 1100, () => sweeping = null) }; }
  if (course) sweepNext = false;
  if (!sweeping) map.getSource('route').setData(!base ? RaceMap.none : zoned ? { type: 'FeatureCollection', features: Course.zones(lap).map(z => RaceMap.line(Course.slice(lap, z.from, z.to), z.zone)) } : RaceMap.line(base.coords));
  const D = base ? base.cum.at(-1) : 0, gap = [1, 5, 10, 50, 100, 500, 1000].find(g => D / 1000 / g <= 16) || 5000, marks = [];
  for (let k = gap; k * 1000 < D; k += gap) marks.push({ type: 'Feature', properties: { k: Site.num(k) + ' km' }, geometry: { type: 'Point', coordinates: along(base.coords, base.cum, k * 1000) } });
  map.getSource('kms').setData({ type: 'FeatureCollection', features: marks });
  drawAid();
  wpMarks.forEach(m => m.remove()); wpMarks = [];
  $('map').classList.toggle('draw', tab === 'route' && !S.preset);
  if (tab !== 'route' || S.preset) return;
  S.pts.forEach((p, i) => {
    const el = document.createElement('button');
    el.className = 'wp' + (i ? '' : ' start'); el.textContent = i + 1; el.type = 'button'; el.setAttribute('aria-label', t('removePoint', { n: i + 1 }));
    const m = new maplibregl.Marker({ element: el, draggable: true }).setLngLat(p).addTo(map);
    let moved = false;
    m.on('dragstart', () => moved = true);
    m.on('dragend', () => { const l = m.getLngLat().wrap(); edit(() => S.pts[i] = [+l.lng.toFixed(6), +l.lat.toFixed(6)]); });
    el.onclick = e => { e.stopPropagation(); if (!moved) edit(() => S.pts.splice(i, 1)); };
    wpMarks.push(m);
  });
}
const aidAt = () => { const g = S.wx.aid * 1000, out = []; if (g && course) for (let d = g; d < course.length - 1; d += g) out.push(d); return out; };
function drawAid() { // en un circuito con vueltas, cada puesto se pinta donde toca
  if (ready) map.getSource('aid').setData({ type: 'FeatureCollection', features: aidAt().slice(0, 400).map(d => ({ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: along(course.coords, course.cum, d) } })) });
}
function setBase() {
  const sat = document.querySelector('[name=base]:checked').value === 'sat'; if (!ready) return;
  map.setLayoutProperty('sat', 'visibility', sat ? 'visible' : 'none'); map.setPaintProperty('route-case', 'line-width', sat ? 9 : 7);
}
document.querySelectorAll('[name=base]').forEach(i => i.onchange = setBase);
function fit(anim = !calm) {
  const c = base ? base.coords : S.pts; if (!map || c.length < 2) return;
  map.resize();
  map.fitBounds(RaceMap.bounds(c), { padding: { top: innerWidth > 1000 ? 84 : 120, bottom: 40, left: 40, right: 60 }, animate: anim, duration: 1300, maxZoom: 16 });
}

/* ---------- Recorrido ---------- */
function edit(fn) { past.push(JSON.stringify(S.pts)); if (past.length > 100) past.shift(); S.pts = S.pts.map(p => p.slice()); replay = false; fn(); build(); }
function note(txt, retry) {
  $('note').hidden = !txt; $('note').textContent = txt || '';
  if (retry) { const b = document.createElement('button'); b.textContent = t('retry'); b.onclick = () => build(); $('note').append(' ', b); }
}
let lap = null; // el trazado de una sola vuelta, para las zonas de ritmo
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
  const id = ++job; race = null; stop(); base = course = lap = null; save(); note(''); syncRoute();
  const m = preset();
  if (m) { course = lap = Course.fromPreset(m); base = { coords: m.coords, cum: course.cum, legs: [] }; drawRoute(); return refresh(); }
  if (S.preset === 'gpx') return buildTrack(id);
  const pts = S.kind === 'loop' && S.pts.length > 1 ? [...S.pts, S.pts[0]] : S.pts;
  if (pts.length < 2) { drawRoute(); return refresh(); }
  const straight = { coords: pts, legs: pts.slice(1).map((p, i) => hav(pts[i], p)) };
  let r = straight, msg = '';
  base = pack(straight); drawRoute(); refresh(t('routing'));
  if (S.mode === 'foot') {
    try { r = await footRoute(pts, id); }
    catch { msg = t('noRoute'); }
    if (id !== job) return;
  }
  base = pack(r); if (msg) note(msg, true); drawRoute();
  const D = base.cum.at(-1);
  if (D < 200) return refresh(t('short'));
  refresh(t('climbing'));
  let ele;
  try { ele = await elevation(base); } catch { ele = null; }
  if (id !== job) return;
  if (!ele && !msg) note(t('noEle'), true);
  compose(ele); drawRoute(); refresh();
}
async function buildTrack(id) {
  const o = Gpx.open(S.track); base = { coords: o.coords, cum: o.cum, legs: [] };
  let ele = o.ele;
  if (!ele) {
    drawRoute(); refresh(t('climbing'));
    try { ele = await elevation(base); } catch { /* se corre en llano */ }
    if (id !== job) return; if (!ele) note(t('noEle'), true);
  }
  course = lap = Course.make(o.coords, o.cum, ele || level(o.cum), !!ele);
  drawRoute(); refresh();
}
const level = cum => Array(Math.max(8, Math.min(1500, Math.round(cum.at(-1) / 20))) + 1).fill(0); // sin altitudes, todo llano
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
  const loop = !S.preset && S.kind === 'loop'; // en un circuito la salida y la meta deben casar
  let e = raw; for (let k = 0; k < 2; k++) e = e.map((_, i) => { let s = 0, c = 0; for (let j = i - h; j <= i + h; j++) { const q = loop ? (j % n + n) % n : j; if (q >= 0 && q <= n) { s += e[q]; c++; } } return s / c; });
  return e;
}
/* Repite el trazado según vueltas o ida y vuelta y deja el perfil completo. */
function compose(ele) {
  const co = base.coords, e = ele || level(base.cum), kind = S.kind, reps = kind === 'loop' ? S.laps : 1;
  let full = co, prof = e;
  if (kind === 'back') { full = [...co, ...co.slice(0, -1).reverse()]; prof = [...e, ...e.slice(0, -1).reverse()]; }
  for (let i = 1; i < reps; i++) { full = full.concat(co.slice(1)); prof = prof.concat(e.slice(1)); }
  lap = Course.make(co, base.cum, e, !!ele); course = Course.make(full, cumulate(full), prof, !!ele);
}

/* ---------- Corredores ---------- */
let open = 0;
const options = (o, v, g) => Object.keys(o).map(k => `<option value="${k}"${k === v ? ' selected' : ''}>${t(g + '.' + k)}</option>`).join('');
const makeField = () => field = Field.make(S.n, S.level, S.draw).map((r, i) => { r = S.edits[i] || r; return !i && ['Tú', 'You'].includes(r.name) ? { ...r, name: t('you') } : r; });
/* Marca con décimas si baja del minuto o es de pista: 9,58 · 3:26,73 · 2:01:09 */
const markTime = s => s >= 3600 || Number.isInteger(s) && s >= 60 ? clock(s) : s < 60 ? Site.num(s, 2) : (s / 60 | 0) + ':' + Site.num(s % 60, 2).padStart(5, '0');
const markDist = d => d === Stars.HALF ? t('half') : d === Stars.FULL ? t('marathon') : `${d} m`;
const best = id => { const s = Stars.get(id), m = s.marks.find(x => x[0] === s.tag); return t('starMark', { d: markDist(m[0]), t: markTime(m[1]) }).replace(/^./, c => c.toUpperCase()); };
const rowText = r => r.star ? `<span class="isstar"><b>${esc(r.name)}</b></span><small>${t('strat.' + r.strategy)}. ${best(r.star)}</small>` : `<b>${esc(r.name)}</b><small>${t('strat.' + r.strategy)}, ${t('staminaOf', { s: t('stam.' + r.stamina).toLowerCase() })}</small>`;
function renderField() {
  $('n').value = S.n; $('level').innerHTML = options(Field.LEVELS, S.level, 'level');
  renderStars(); const q = $('filter').value.trim().toLowerCase();
  const rows = field.map((r, i) => ({ r, i })).filter(({ r, i }) => !q || r.name.toLowerCase().includes(q) || String(i + 1) === q);
  $('runners').innerHTML = rows.map(({ r, i }) => `<li data-i="${i}"><button aria-expanded="${i === open}"><span class="n">${i + 1}</span><span>${rowText(r)}</span><span class="t">${clock(r.pace)}<small>min/km</small></span></button>${i === open ? form(r, i) : ''}</li>`).join('') || `<li class="pad muted">${t('noRunner')}</li>`;
}
const starTime = (r, i) => { if (S.wx.wind) Course.headings(course); return Sim.simulate(course, r, S.seed + i * 7919, S.wx).finish; };
const starForm = (r, i) => { const s = Stars.get(r.star); return `<div class="form"><dl class="marks">${s.marks.map(([d, x]) => `<dt>${s.est?.includes(d) ? t('starTrain', { d: markDist(d) }) : markDist(d)}</dt><dd>${markTime(x)}</dd>`).join('')}${course ? `<dt>${t('starRace')}</dt><dd>${clock(starTime(r, i))}</dd>` : ''}</dl><label class="wide">${t('strategy')}<select data-k="strategy">${options(Sim.STRATS, r.strategy, 'strat')}</select></label><button class="btn wide" data-drop="${r.star}">${t('starDrop')}</button></div>`; };
/* Cada atleta ocupa el primer dorsal que no hayas cambiado a mano. Al quitarlo vuelve el corredor del sorteo. */
const starSlot = id => Object.keys(S.edits).find(i => i < S.n && S.edits[i].star === id);
function toggleStar(id) {
  const at = starSlot(id); if (at) { delete S.edits[at]; if (open === +at) open = -1; return; }
  let i = 1; while (i < S.n && S.edits[i]) i++; if (i < S.n) S.edits[i] = Stars.runner(id);
}
function renderStars() {
  const ids = Object.keys(Stars.STARS), n = ids.filter(starSlot).length;
  $('starcount').textContent = n ? t('starsIn', { n }) : ''; $('allstars').textContent = t(n === ids.length ? 'starsNone' : 'starsAll');
  const f = document.activeElement?.dataset?.star;
  $('stargrid').innerHTML = ids.map(id => `<button data-star="${id}" aria-pressed="${!!starSlot(id)}">${esc(Stars.get(id).name)}<small>${best(id)}</small></button>`).join('');
  if (f) $('stargrid').querySelector(`[data-star="${f}"]`).focus({ preventScroll: true });
}
$('stargrid').onclick = e => { const b = e.target.closest('button'); if (b) { toggleStar(b.dataset.star); redraw(); } };
$('allstars').onclick = () => { const ids = Object.keys(Stars.STARS), out = ids.filter(id => !starSlot(id)); (out.length ? out : ids).forEach(toggleStar); redraw(); };
const form = (r, i) => r.star ? starForm(r, i) : `<div class="form"><label class="wide">${t('name')}<input type="text" data-k="name" maxlength="30" value="${esc(r.name)}"></label><label>${t('pace')}<input type="text" data-k="pace" value="${clock(r.pace)}"></label><label>${t('stamina')}<select data-k="stamina">${options(Sim.STAMINA, r.stamina, 'stam')}</select></label><label class="wide">${t('strategy')}<select data-k="strategy">${options(Sim.STRATS, r.strategy, 'strat')}</select></label></div>`;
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
  const drop = e.target.closest('[data-drop]'); if (drop) { toggleStar(drop.dataset.drop); return redraw(); }
  const b = e.target.closest('li>button'); if (!b) return; const i = +b.parentNode.dataset.i;
  open = open === i ? -1 : i; renderField(); const f = $('runners').querySelector('.form'); if (f) Motion.play(f, [{ height: 0, paddingBlock: 0, opacity: 0, overflow: 'hidden' }, { height: f.offsetHeight + 'px', opacity: 1, overflow: 'hidden' }], 240); $('runners').querySelector(`[data-i="${i}"]>button`).focus({ preventScroll: true });
});
$('filter').oninput = renderField;
const redraw = () => { makeField(); renderField(); dirty(); };
$('n').onchange = e => { S.n = Math.max(Field.MIN, Math.min(Field.MAX, e.target.value | 0)); redraw(); };
const reroll = () => { S.draw = Math.random() * 2 ** 31 | 0; S.edits = Object.fromEntries(Object.entries(S.edits).filter(([i, r]) => i === '0' || r.star)); redraw(); }; // tú y los especiales os quedáis
$('level').onchange = e => { S.level = e.target.value; reroll(); };
$('gen').onclick = reroll;

/* ---------- Carrera ---------- */
let T = 0, playing = false, frame = 0, last = 0, rankAt = 0, mapAt = 0;
function launch() {
  if (!replay) S.seed = Math.random() * 2 ** 31 | 0;
  replay = false; follow = null; save();
  race = RaceMap.run(field, course, S.seed, S.wx);
  race.end = Math.max(...race.map(x => x.res.finish)); race.win = Math.min(...race.map(x => x.res.finish));
  const want = race.end / 75, sp = SPEEDS.reduce((a, b) => Math.abs(Math.log(b / want)) < Math.abs(Math.log(a / want)) ? b : a);
  $('speed').value = sp; $('scrub').max = Math.ceil(race.end); T = 0;
  show('race'); fit(); playing = true; last = 0; countdown(); cancelAnimationFrame(frame); frame = requestAnimationFrame(tick);
}
/* Cuenta atrás: la carrera ya está en marcha, pero el reloj espera. Cualquier mando de la carrera se la salta. */
let goAt = 0, countId = 0;
function countdown() {
  endCount(); if (Motion.calm) return;
  const BEAT = 550, box = $('count'), beat = i => {
    if (i > 3) return endCount();
    box.hidden = false; box.textContent = i < 3 ? 3 - i : t('goNow');
    Motion.play(box, [{ transform: 'scale(1.5)', opacity: 0 }, { transform: 'scale(1)', opacity: 1, offset: 0.35 }, { transform: 'scale(1)', opacity: 1, offset: 0.7 }, { transform: 'scale(.8)', opacity: 0 }], BEAT, { fill: 'both' });
    countId = setTimeout(beat, BEAT, i + 1);
  };
  goAt = performance.now() + BEAT * 3; beat(0);
}
function endCount() { clearTimeout(countId); goAt = 0; $('count').hidden = true; }
/* Avisos de llegada, solo cuando pasan en directo. */
let bannerId = 0;
function banner(txt) {
  clearTimeout(bannerId); const b = $('banner'); b.textContent = txt; if (!txt) return;
  Motion.play(b, [{ transform: 'translate(-50%,24px)', opacity: 0 }, { transform: 'translate(-50%,0)', opacity: 1 }], 320); bannerId = setTimeout(banner, 4500, '');
}
function goal() { // ondas en la meta
  if (!map || Motion.calm) return;
  const el = document.createElement('div'); el.className = 'goal'; el.innerHTML = '<i></i><i></i><i></i>';
  const m = new maplibregl.Marker({ element: el }).setLngLat(course.coords.at(-1)).addTo(map);
  [...el.children].forEach((r, i) => Motion.play(r, [{ transform: 'scale(.1)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }], 1300, { delay: i * 260, fill: 'both' })); setTimeout(() => m.remove(), 2100);
}
function arrivals(before) {
  const who = follow ?? 0, me = race[who].res.finish, hit = f => before < f && T >= f;
  if (hit(race.win)) { goal(); banner(t('wonBy', { name: race.find(x => x.res.finish === race.win).r.name, t: clock(race.win) })); }
  else if (hit(me)) { goal(); banner(t('arrived', { name: race[who].r.name, p: race.filter(x => x.res.finish < me).length + 1, n: race.length, t: clock(me) })); }
}
function stop() { endCount(); banner(''); playing = false; cancelAnimationFrame(frame); if (ready) map.getSource('field').setData({ type: 'FeatureCollection', features: [] }); }
function tick(now) {
  if (!race) return;
  if (playing && now >= goAt) {
    const before = T; if (last) T = Math.min(race.end, T + Math.min(now - last, 200) / 1000 * $('speed').value); last = now;
    arrivals(before); if (T >= race.end) playing = false;
  }
  paint(now); if (playing) frame = requestAnimationFrame(tick);
}
/* La cámara se acerca al corredor elegido y luego va pegada a él. */
let cam = null;
function chase(to) {
  const f = cam && !Motion.calm ? Motion.ease((performance.now() - cam.at) / 900) : 1;
  if (f >= 1) { map.jumpTo(cam ? { center: to, zoom: cam.to } : { center: to }); cam = null; return; }
  map.jumpTo({ center: [cam.c.lng + (to[0] - cam.c.lng) * f, cam.c.lat + (to[1] - cam.c.lat) * f], zoom: cam.z + (cam.to - cam.z) * f });
}
const standings = () => RaceMap.standings(race, T);
function paint(now = 1e12) {
  const st = standings();
  if (ready && (now - mapAt > 30 || !playing)) {
    mapAt = now === 1e12 ? 0 : now;
    map.getSource('field').setData(RaceMap.field(st, course, follow));
  }
  if (follow != null && map && playing) { chase(along(course.coords, course.cum, st.find(x => x.i === follow).d)); }
  $('clock').textContent = clock(T); $('scrub').value = T; $('pp').textContent = t(playing ? 'pause' : T >= race.end ? 'repeat' : 'resume');
  dots(st);
  if (now - rankAt > 400 || !playing) { rankAt = now === 1e12 ? 0 : now; rank(st); }
}
function rank(st) {
  const lead = st[0], active = document.activeElement?.closest?.('#rank button')?.dataset.i, over = T >= race.end;
  const who = follow ?? 0, pos = st.findIndex(x => x.i === who), me = st[pos], name = esc(me.r.name);
  $('mine').innerHTML = `<strong>${t('place', { name, p: pos + 1, n: st.length })}</strong><span class="muted">${me.done ? t('finishesIn', { t: clock(me.res.finish) }) : t('covered', { d: km(me.d) })}${over && pos ? '. ' + t('wins', { name: esc(lead.r.name), t: clock(lead.res.finish) }) : ''}</span>`;
  $('followme').textContent = t(follow == null ? 'follow' : 'showAll');
  $('rank').innerHTML = st.map((x, p) => {
    const back = Math.max(0, x.d - 100), dt = Sim.timeAt(x.res, x.d) - Sim.timeAt(x.res, back);
    const pace = x.done ? x.res.finish / course.length * 1000 : x.d > 100 ? dt / (x.d - back) * 1000 : 0;
    const gap = p ? (x.done ? x.res.finish : T) - Sim.timeAt(lead.res, x.d) : 0;
    return `<li${p < 3 ? ' class="top"' : ''}><button data-i="${x.i}" aria-pressed="${x.i === follow}"><span class="n">${p + 1}</span><span${x.r.star ? ' class="isstar"' : ''}><b>${esc(x.r.name)}</b><small>${t('strat.' + x.r.strategy)}</small></span><span class="t">${x.done ? clock(x.res.finish) : p ? '+' + clock(gap) : km(x.d)}<small>${pace ? clock(pace) + ' min/km' : t('atStart')}</small></span></button></li>`;
  }).join('');
  overtakes(st); if (active != null) $('rank').querySelector(`[data-i="${active}"]`)?.focus({ preventScroll: true });
  splits(me);
}
/* Los adelantamientos se ven: cada fila sale de donde estaba. Solo se mueven las que están a la vista. */
let order = [];
function overtakes(st) {
  const was = new Map(order.map((i, p) => [i, p])), rows = $('rank').children; order = st.map(x => x.i);
  if (!playing || Motion.calm || !was.size || document.hidden) return;
  const h = rows[0].offsetHeight, top = $('rank').getBoundingClientRect().top, a = Math.max(0, Math.floor(-top / h)), b = Math.min(rows.length, Math.ceil((innerHeight - top) / h));
  for (let p = a; p < b; p++) {
    const d = (was.get(order[p]) ?? p) - p; if (!d) continue;
    if (d > 0) rows[p].classList.add('up');
    Motion.play(rows[p], [{ transform: `translateY(${Math.max(-5, Math.min(5, d)) * h}px)` }, { transform: 'none' }], 340);
  }
}
function splits(me) {
  const box = $('splits'); box.hidden = follow == null; if (follow == null) return;
  const x = race[follow], L = course.length, u = L < 3000 ? 500 : L <= 15000 ? 1000 : L <= 110000 ? 5000 : 25000, d = me.d, rows = [];
  for (let a = 0; a < d - 1; a += u) { const b = Math.min(a + u, L); if (b > d + 0.1 || b - a < 100) break; rows.push([b, (Sim.timeAt(x.res, b) - Sim.timeAt(x.res, a)) / (b - a) * 1000]); }
  const v = rows.map(r => r[1]), lo = Math.min(...v), hi = Math.max(...v);
  box.innerHTML = `<h3>${t('energy', { n: Math.round(me.en * 100) })}</h3><div class="energy" style="display:block"><i style="width:${me.en * 100}%"></i></div>${x.res.water ? `<h3 style="margin-bottom:14px">${t('water', { n: Site.num(Sim.at(x.res, x.res.water, T), 1) })}</h3>` : ''}<h2>${t('splits')}</h2>` + (rows.length ? rows.map(([b, p]) => `<div><span>${(b / 1000).toLocaleString(Site.locale(), { maximumFractionDigits: 1 })} km</span><i style="width:${100 - 60 * (p - lo) / Math.max(hi - lo, 20)}%"></i><span>${clock(p)}</span></div>`).join('') + `<p class="muted">${t('splitsHelp')}</p>` : `<p class="muted">${t('noSplit')}</p>`);
}
$('followme').onclick = () => { if (race) pick(follow ?? 0); };
// pointerdown: la lista se redibuja varias veces por segundo y un click se perdería entre dos redibujados.
let press = null;
$('rank').addEventListener('pointerdown', e => press = { i: e.target.closest('button')?.dataset.i, y: e.clientY });
$('rank').addEventListener('pointerup', e => { if (press?.i != null && Math.abs(e.clientY - press.y) < 10) pick(+press.i); press = null; });
$('rank').addEventListener('keydown', e => { const b = e.target.closest('button'); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); pick(+b.dataset.i); } });
function pick(i) {
  follow = follow === i ? null : i;
  if (follow == null) { cam = null; fit(); }
  else if (map) {
    const to = { center: along(course.coords, course.cum, Sim.at(race[i].res, race[i].res.dist, T)), zoom: Math.max(map.getZoom(), 14) }; map.stop();
    if (playing) cam = { at: performance.now(), c: map.getCenter(), z: map.getZoom(), to: to.zoom }; else map.easeTo({ ...to, duration: 900, animate: !calm });
  }
  document.querySelector('.body').scrollTop = 0; paint();
}
$('pp').onclick = () => { if (!race) return; endCount(); if (!playing && T >= race.end) T = 0; playing = !playing; last = 0; cancelAnimationFrame(frame); playing ? frame = requestAnimationFrame(tick) : paint(); };
$('scrub').oninput = e => { endCount(); T = Math.min(+e.target.value, race.end); last = 0; if (!playing) paint(); };
$('speed').innerHTML = SPEEDS.map(s => `<option value="${s}">${s}×</option>`).join('');

/* ---------- Perfil ---------- */
let X = d => d, Y = () => 0;
function profile() {
  const s = $('prof'), W = s.clientWidth, H = s.clientHeight; if (!W) return;
  if (!course) { s.innerHTML = `<text x="0" y="${H / 2}">${t('noProfile')}</text>`; return; }
  const p = course.prof, lo = Math.min(...p), hi = Math.max(...p), top = Math.max(hi, lo + 30), l = 48, r = 16, mt = 12, b = 20;
  X = d => l + d / course.length * (W - l - r); Y = e => H - b - 6 - (e - lo) / (top - lo) * (H - b - mt - 6);
  const k = Math.max(1, Math.floor(p.length / 1200)), q = []; for (let i = 0; i < p.length; i += k) q.push([i, p[i]]); q.push([p.length - 1, p.at(-1)]);
  const path = q.map(([i, e]) => X(i * course.step).toFixed(1) + ',' + Y(e).toFixed(1)).join('L');
  const every = [0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 5000].find(v => course.length / 1000 / v <= Math.max(3, W / 90)) || 5000; let ticks = '';
  for (let v = every; v * 1000 < course.length; v += every) if (X(v * 1000) < W - 40) ticks += `<text x="${X(v * 1000)}" y="${H - 4}" text-anchor="middle">${v.toLocaleString(Site.locale())} km</text>`;
  const bands = course.hasEle ? Course.zones(course).filter(z => z.zone !== 'flat').map(z => `<rect x="${X(z.from).toFixed(1)}" y="${H - b}" width="${Math.max(1.5, X(z.to) - X(z.from) - 1).toFixed(1)}" height="4" style="fill:var(--${z.zone === 'slow' ? 'orange' : 'violet'})"/>`).join('') : ''; // franja de zonas de ritmo
  s.innerHTML = `<path d="M${path}L${W - r},${H - b}L${l},${H - b}Z" style="fill:var(--lilac-fill)"/>${bands}<path d="M${path}" fill="none" style="stroke:var(--dot)" stroke-width="2"/>`
    + (course.hasEle ? `<text x="0" y="${Y(hi) + 4}">${Math.round(hi)} m</text>${Y(lo) - Y(hi) > 16 ? `<text x="0" y="${Y(lo) + 4}">${Math.round(lo)} m</text>` : ''}` : `<text x="0" y="14">${t('noEleShort')}</text>`) + ticks + aidAt().slice(0, 400).map(d => `<circle cx="${X(d).toFixed(1)}" cy="${H - b + 2}" r="3.5" style="fill:var(--bg);stroke:var(--violet)" stroke-width="2"/>`).join('') + '<g id="dots"></g>';
  if (race) dots(standings());
}
const revealProfile = () => Motion.play($('prof'), [{ clipPath: 'inset(0 100% 0 0)' }, { clipPath: 'inset(0 0 0 0)' }], 1100, { easing: 'ease-in-out' });
function dots(st) {
  const g = $('dots'); if (!g) return;
  g.innerHTML = st.map((x, p) => ({ ...x, p })).reverse().sort((a, b) => (a.i === follow) - (b.i === follow)).map(x => { const me = x.i === follow, f = Math.min(course.prof.length - 1, x.d / course.step), i = f | 0, e = course.prof[i] + ((course.prof[i + 1] ?? course.prof[i]) - course.prof[i]) * (f - i); return `<circle cx="${X(x.d).toFixed(1)}" cy="${Y(e).toFixed(1)}" r="${me ? 6 : x.p < 3 ? 5 : x.r.star ? 4.5 : 3}" style="fill:${me ? '#fff' : x.p < 3 ? 'var(--orange)' : x.r.star ? 'var(--violet)' : 'var(--dot)'}" stroke="${me ? '#1f1735' : '#fff'}" stroke-width="${me ? 3 : 1}"/>`; }).join('');
}
const sizer = new ResizeObserver(profile); sizer.observe($('prof'));

/* ---------- Página ---------- */
function refresh(why = '') {
  if (!why && !base) why = t(S.pts.length ? 'addOne' : 'addTwo');
  $('name').textContent = raceName(); $('why').textContent = why; $('why').hidden = !why;
  $('f-dist').hidden = $('f-up').hidden = !course;
  if (course) { $('f-dist').innerHTML = `${t('distance')} <b>${km(course.length)}</b>`; $('f-up').innerHTML = `${t('ascent')} <b>${course.hasEle ? Site.num(Math.round(course.up)) + ' m' : t('noData')}</b>`; }
  $('go').disabled = !course; $('go').textContent = t(race ? 'repeat' : 'nav.go');
  $('undo').disabled = !past.length; $('clear').disabled = !S.pts.length; $('gpx').disabled = !course; $('t-race').disabled = !race; $('play').hidden = !race;
  if (tab === 'race' && !race) show('route'); if (field[open]?.star && document.activeElement?.dataset?.k == null) renderField(); profile(); character(); effect();
}
function character() {
  const ok = !!course?.hasEle; $('char').hidden = $('zonebox').hidden = !ok; if (!ok) return;
  const c = Course.character(course), pct = Math.abs(c.total - 1) * 100;
  $('char').innerHTML = `<h2>${t('character')}</h2><strong>${t('char.' + c.type)}</strong><p class="muted">${t(pct < 0.5 ? 'charEven' : c.total > 1 ? 'charCost' : 'charGain', { n: Site.num(pct, 1) })}</p>
    <div class="zones" aria-hidden="true">${['slow', 'flat', 'fast'].filter(k => c[k] > 0).map(k => `<i class="z-${k}" style="flex:${c[k]}"></i>`).join('')}</div>
    <div class="key">${[['slow', '--orange'], ['flat', '--lilac'], ['fast', '--violet']].map(([k, v]) => `<span style="--c:var(${v})">${t('zone.' + k)} ${Site.num(Math.round(c[k] * 100))}%</span>`).join('')}</div>`
    + (c.hard && c.hard.cost - c.easy.cost > 0.01 ? `<dl><dt>${t('hardest')}</dt><dd>km ${c.hard.km}</dd><dt>${t('easiest')}</dt><dd>km ${c.easy.km}</dd></dl>` : '');
}
$('zonemap').onchange = drawRoute;
const renderRaces = () => {
  $('races').innerHTML = MARATHONS.map(m => `<li><button data-p="${m.id}">${Course.shape(m.coords)}<span><b>${t('race.' + m.id)}</b><span>${t('race.finishers', { n: Site.num(m.finishers) })}</span></span></button></li>`).join('')
    + (S.track ? `<li><button data-p="gpx">${Course.shape(Gpx.open(S.track).coords)}<span><b>${esc(S.track.name || t('track'))}</b><span>${t('trackSub', { d: km(S.track.d) })}</span></span></button></li>` : '')
    + `<li><button data-p=""><svg viewBox="0 0 64 52" aria-hidden="true"><path d="M32 14v24M20 26h24"/></svg><span><b>${t('ownTitle')}</b><span>${t('ownSub')}</span></span></button></li>`
    + `<li><button data-import><svg viewBox="0 0 64 52" aria-hidden="true"><path d="M32 38V14M22 24l10-10 10 10"/></svg><span><b>${t('importGpx')}</b><span>${t('importSub')}</span></span></button></li>`;
};
renderRaces();
$('races').onclick = e => { const b = e.target.closest('button'); if (!b) return; if ('import' in b.dataset) return $('file').click(); S.preset = b.dataset.p || null; replay = false; sweepNext = true; build(); fit(); Motion.draw(b.querySelector('path'), 900); revealProfile(); };
/* Importar un GPX: con el botón o soltando el archivo sobre la página. */
async function importGpx(f) {
  let track, msg = '';
  if (f.size > 3e7) msg = 'gpxBig';
  else try { track = Gpx.parse(await f.text()); } catch (e) { msg = { short: 'gpxShort', long: 'gpxLong' }[e.message] || 'gpxEmpty'; }
  show('route'); if (msg) { note(t(msg)); return $('note').scrollIntoView({ block: 'nearest' }); }
  track.name ||= f.name.replace(/\.\w+$/, '').slice(0, 60);
  S.track = track; S.preset = 'gpx'; replay = false; renderRaces(); sweepNext = true; build(); fit(false); revealProfile();
}
$('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) importGpx(f); };
const files = e => e.dataTransfer?.types.includes('Files');
addEventListener('dragover', e => { if (files(e)) { e.preventDefault(); document.body.classList.add('dropping'); } });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dropping'); });
addEventListener('drop', e => { if (!files(e)) return; e.preventDefault(); document.body.classList.remove('dropping'); if (e.dataTransfer.files[0]) importGpx(e.dataTransfer.files[0]); });

/* ---------- Clima ---------- */
const QUICK = { ref: Weather.REF, hot: { temp: 30, hum: 60, wind: 0 }, windy: { temp: 12, hum: 60, wind: 35 } };
const arrow = (from, size) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" style="transform:rotate(${from + 180}deg)"><path d="M12 21V4M5 11l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
let turn = 180; const gusts = WindLayer($('gusts'), () => ({ wind: S.wx.wind, from: S.wx.from, bearing: map?.getBearing() ?? 0 }));
function syncSky() {
  const w = S.wx, dir = Math.round(w.from / 45) % 8 * 45;
  for (const [k, u] of [['temp', ' °C'], ['hum', ' %'], ['wind', ' km/h']]) { $('w-' + k).value = w[k]; $('o-' + k).textContent = w[k] + u; }
  $('w-from').innerHTML = [0, 45, 90, 135, 180, 225, 270, 315].map(d => `<option value="${d}"${d === dir ? ' selected' : ''}>${t('dir.' + d)}</option>`).join('');
  $('w-aid').innerHTML = Weather.AIDS.map(a => `<option value="${a}"${a === w.aid ? ' selected' : ''}>${t('aid.' + a)}</option>`).join('');
  $('windy').hidden = !w.wind; if (!$('arrow').firstChild) $('arrow').innerHTML = arrow(0, 28);
  turn += ((w.from + 180 - turn) % 360 + 540) % 360 - 180; $('arrow').firstChild.style.transform = `rotate(${turn}deg)`; gusts.update(); // gira por el lado corto
  document.querySelectorAll('[name=quick]').forEach(i => i.checked = ['temp', 'hum', 'wind'].every(k => QUICK[i.value][k] === w[k]));
  $('sky').hidden = w.temp === Weather.REF.temp && !w.wind;
  $('sky').innerHTML = `${w.temp} °C` + (w.wind ? ` ${arrow(w.from, 18)} <span aria-label="${t('windNow', { d: t('dir.' + dir), n: w.wind })}">${w.wind} km/h</span>` : '');
}
function setSky(o) { S.wx = Weather.clean({ ...S.wx, ...o }); syncSky(); dirty(); drawAid(); }
for (const k of ['temp', 'hum', 'wind']) $('w-' + k).oninput = e => setSky({ [k]: +e.target.value });
for (const k of ['from', 'aid']) $('w-' + k).onchange = e => setSky({ [k]: +e.target.value });
document.querySelectorAll('[name=quick]').forEach(i => i.onchange = () => { const { temp, hum, wind } = QUICK[i.value]; setSky({ temp, hum, wind }); });
/* Cuánto cambia el tiempo del dorsal 1, con la misma suerte, al poner cada cosa por separado y todas juntas. */
function effect() {
  const box = $('effect'); box.hidden = !course || !field.length || tab !== 'sky'; if (box.hidden) return;
  const w = S.wx, R = Weather.REF, me = field[0], name = me.name === t('you') ? t('youTo') : esc(me.name); if (w.wind) Course.headings(course);
  const sim = x => Sim.simulate(course, me, S.seed, x), ideal = sim(null).finish;
  if (Weather.isRef(w)) { box.innerHTML = `<p class="muted">${t('effectIdeal', { t: clock(ideal) })}</p>`; return; }
  const all = sim(w), diff = s => { s = Math.round(s); return s ? (s > 0 ? '+' : '−') + clock(Math.abs(s)) : '0:00'; };
  const aidless = sim({ ...w, aid: R.aid }).finish; // el efecto de los puestos depende del calor que haga
  const rows = [['effectHeat', sim({ ...R, temp: w.temp, hum: w.hum }).finish - ideal], ['effectWind', sim({ ...R, wind: w.wind, from: w.from }).finish - ideal], ['effectAid', all.finish - aidless]];
  box.innerHTML = `<h2 style="margin-bottom:10px">${t('effectTitle', { name })}</h2><dl class="effect">${rows.map(([k, v]) => `<dt>${t(k)}</dt><dd>${diff(v)}</dd>`).join('')}<dt class="sum">${t('effectSum')}</dt><dd class="sum">${clock(all.finish)} (${diff(all.finish - ideal)})</dd></dl><p class="muted" style="margin-top:10px">${t('effectRef')} ${t('effectDry', { n: Site.num(all.water.at(-1), 1) })}</p>`;
}
function syncRoute() {
  $('trackinfo').hidden = S.preset !== 'gpx'; if (S.track) $('trackinfo').textContent = t('trackInfo') + (S.track.e ? '' : ' ' + t('trackNoEle'));
  $('title').value = S.title; $('laps').value = S.laps; $('lapbox').hidden = S.kind !== 'loop'; $('own').hidden = !!S.preset;
  document.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.p || null) === S.preset));
  for (const k of ['mode', 'kind']) document.querySelector(`[name=${k}][value=${S[k]}]`).checked = true;
}
/* La raya naranja se desliza hasta la pestaña abierta. */
function ink() { const b = document.querySelector('.tabs [aria-selected=true]'); if (b) $('ink').style.transform = `translateX(${b.offsetLeft}px) scaleX(${b.offsetWidth})`; }
new ResizeObserver(ink).observe($('t-route')); new ResizeObserver(ink).observe(document.querySelector('.tabs'));
function show(t) {
  const names = ['route', 'sky', 'field', 'race'], way = Math.sign(names.indexOf(t) - names.indexOf(tab));
  if (t !== tab) document.querySelector('.body').scrollTop = 0;
  tab = t; document.body.dataset.tab = t;
  document.querySelectorAll('[data-tab]').forEach(b => { const on = b.dataset.tab === t; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; $('p-' + b.dataset.tab).hidden = !on; });
  ink(); if (way) Motion.play($('p-' + t), [{ transform: `translateX(${way * 28}px)`, opacity: 0 }, { transform: 'none', opacity: 1 }], 240);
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
  const high = d => { const x = Math.min(course.prof.length - 1.001, d / course.step), i = x | 0; return course.prof[i] + (course.prof[i + 1] - course.prof[i]) * (x - i); };
  const p = course.coords.map((c, i) => `<trkpt lat="${c[1]}" lon="${c[0]}">${course.hasEle ? `<ele>${high(course.cum[i]).toFixed(1)}</ele>` : ''}</trkpt>`).join('\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="RunEverywhere" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${esc(raceName())}</name><trkseg>\n${p}\n</trkseg></trk></gpx>`], { type: 'application/gpx+xml' }));
  a.download = (raceName().replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'carrera') + '.gpx'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

Site.shareUrl = () => location.href.split(/[?#]/)[0] + '#' + Share.encode(S);
Site.onchange(what => {
  if (what === 'theme') { gusts.update(); refresh(); if (map) { ready = false; map.setStyle(RaceMap.style(), { diff: false }); } return; }
  renderRaces(); syncRoute(); syncSky(); makeField(); if (race) race.forEach(x => x.r = field[x.i]);
  renderField(); if (map) { credits(); foldCredits(); } drawRoute(); refresh(); if (race) paint();
});

/* ---------- Buscador ---------- */
let typing, asked = 0;
/* Reserva si Photon no responde: solo encuentra poblaciones y algunos lugares, por nombre exacto. */
async function cities(q) {
  const j = await getJSON(`https://geocoding-api.open-meteo.com/v1/search?count=5&language=${Site.lang}&name=${encodeURIComponent(q)}`);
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
    find.hits = f; html = f.length ? f.map((h, i) => { const p = h.properties; return `<li><button type="button" data-h="${i}">${esc(p.name || p.street || q)}<small>${esc([...new Set([p.city, p.state, p.country])].filter(x => x && x !== p.name).join(', '))}</small></button></li>`; }).join('') : `<li><p>${t('noPlace')}</p></li>`;
  } catch { if (id !== asked) return; html = `<li><p>${t('noSearch')}</p></li>`; }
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

{ const again = replay; startMap(); makeField(); renderField(); syncSky(); show('route'); build(); replay = again; revealProfile(); }
