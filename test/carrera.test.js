const test = require('node:test'), assert = require('node:assert');
const Sim = require('../sim.js'), Share = require('../share.js'), Field = require('../field.js');
const course = (length, f) => { const n = Math.round(length / 20); return { length, step: 20, grade: Array.from({ length: n }, (_, i) => f(i / n)) }; };
const runner = (o = {}) => ({ name: 'A', pace: 300, strategy: 'even', stamina: 'mid', ...o });
const mean = (c, r) => { let s = 0; for (let k = 0; k < 40; k++) s += Sim.simulate(c, r, k * 7919 + 3).finish / 40; return s; };

test('todas las estrategias acaban y nunca retroceden', () => {
  for (const L of [300, 10000, 42195]) for (const strategy in Sim.STRATS) {
    const r = Sim.simulate(course(L, x => 0.04 * Math.sin(x * 25)), runner({ strategy }), 5);
    assert.equal(r.dist.at(-1), L);
    assert.ok(r.dist.every((d, i) => !i || d > r.dist[i - 1]));
  }
});
test('10 km llanos salen al ritmo indicado', () => assert.ok(Math.abs(mean(course(10000, () => 0), runner()) - 3000) < 30));
test('cuestas, distancia y poco fondo hacen ir más lento', () => {
  const flat = course(10000, () => 0), far = course(42195, () => 0);
  assert.ok(mean(course(10000, x => 0.04 * Math.sin(x * 25)), runner()) > mean(flat, runner()) + 60);
  assert.ok(mean(far, runner()) / 42.195 > mean(flat, runner()) / 10);
  assert.ok(mean(far, runner({ stamina: 'low' })) > mean(far, runner({ stamina: 'high' })));
});
test('la misma semilla repite la carrera', () => { const c = course(5000, () => 0); assert.equal(Sim.simulate(c, runner(), 9).finish, Sim.simulate(c, runner(), 9).finish); });
test('timeAt es la inversa de at', () => { const r = Sim.simulate(course(5000, () => 0), runner(), 9); assert.ok(Math.abs(Sim.timeAt(r, Sim.at(r, r.dist, 700)) - 700) < 0.5); });

const S = Share.clean({ title: 'Vuelta ñ 🏃', pts: [[-3.68, 40.41], [-3.67, 40.42]], laps: 2, n: 250, level: 'club', draw: 9, seed: 77, edits: { 3: runner({ name: 'Lucía' }) } });
test('un enlace devuelve la misma carrera', () => assert.deepEqual(Share.decode(Share.encode(S)), S));
test('un enlace de maratón es corto y conserva la maratón', () => { const e = Share.encode({ ...S, preset: 'berlin', edits: {} }); assert.ok(e.length < 150); assert.equal(Share.decode(e).preset, 'berlin'); });
test('los enlaces de la primera versión siguen abriendo', () => {
  const old = 'c-' + Buffer.from(JSON.stringify([1, 'Retiro', [[-3.68, 40.41], [-3.67, 40.42]], 'foot', 'loop', 2, 5, [['Tú', 330, 'even', 'mid'], ['Ana', 290, 'neg', 'high']]])).toString('base64url');
  const o = Share.decode(old); assert.deepEqual([o.title, o.laps, o.seed, o.n, o.edits[1].name, o.preset], ['Retiro', 2, 5, 100, 'Ana', null]);
});
test('un enlace roto o manipulado no pasa', () => {
  for (const h of ['', 'c-', 'c-@@', 'race', Share.encode(S).slice(0, 30)]) assert.equal(Share.decode(h), null);
  const bad = Share.clean({ pts: [['x', 1], [500, 2], [1, 2]], laps: 1e9, n: 1e9, level: 'constructor', preset: 'x', edits: { 1: { name: 'B', pace: 'x', strategy: 'constructor', stamina: '__proto__' }, 9999: {}, a: {} } });
  assert.deepEqual([bad.laps, bad.pts, bad.n, bad.level, bad.preset, bad.edits], [50, [[1, 2]], 500, 'mix', null, { 1: { name: 'B', pace: 330, strategy: 'even', stamina: 'mid' } }]);
  assert.equal(Share.clean({ pts: [], n: 3 }).n, 100);
});
test('el sorteo es estable y ampliar el pelotón conserva a los que ya estaban', () => {
  const a = Field.make(100, 'mix', 4), b = Field.make(300, 'mix', 4);
  assert.deepEqual(b.slice(0, 100), a); assert.notDeepEqual(Field.make(100, 'mix', 5), a);
  assert.ok(b.every(r => r.pace >= 170 && r.pace <= 450));
});
const Course = require('../course.js'), fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const load = (file, name) => vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8') + ';' + name);
test('español e inglés tienen los mismos textos y huecos', () => {
  const I = load('i18n.js', 'I18N'), gaps = s => (s.match(/\{\w+\}/g) || []).sort().join();
  assert.deepEqual(Object.keys(I.es).sort().join(), Object.keys(I.en).sort().join());
  for (const k in I.es) assert.equal(gaps(I.es[k]), gaps(I.en[k]), k);
});
test('las maratones miden 42,195 km y las zonas cubren todo el recorrido', () => {
  const type = {};
  for (const m of load('marathons.js', 'MARATHONS')) {
    const c = Course.fromPreset(m), z = Course.zones(c), k = Course.character(c); type[m.id] = k.type;
    assert.ok(Math.abs(c.length - 42195) < 0.01); assert.equal(z[0].from, 0); assert.ok(Math.abs(z.at(-1).to - c.length) < 0.01);
    z.forEach((x, i) => i && assert.equal(x.from, z[i - 1].to)); assert.ok(Math.abs(k.slow + k.flat + k.fast - 1) < 1e-9);
  }
  assert.deepEqual([type.berlin, type.chicago, type.nyc], ['flat', 'flat', 'rolling']);
});
test('una cuesta constante es toda zona lenta', () => {
  const c = Course.make([[0, 0], [0, 0.09]], [0, 10000], Array.from({ length: 101 }, (_, i) => i * 5), true);
  assert.deepEqual(Course.zones(c).map(z => z.zone), ['slow']); assert.equal(Course.character(c).type, 'mountain');
});

test('las páginas cargan la versión actual de los archivos', () => {
  for (const p of require('../version.js')()) assert.ok(p.html === p.next, `${p.file}: ejecuta «node version.js»`);
});

const Weather = require('../weather.js'), Gpx = require('../gpx.js');
const REF = Weather.REF, headed = (h) => ({ ...course(42195, () => 0), head: Array(2110).fill(h) });
const time = (wx, h = [0, 1], r = {}) => Sim.simulate(headed(h), runner(r), 3, { ...REF, ...wx }).finish;
test('el día de referencia no cambia ningún resultado', () => {
  for (const strategy in Sim.STRATS) assert.deepEqual(Sim.simulate(headed([0, 1]), runner({ strategy }), 3, { ...REF, from: 90 }), Sim.simulate(course(42195, () => 0), runner({ strategy }), 3));
});
test('más calor y más humedad, más lento, y peor para quien tarda más', () => {
  assert.ok(time({ temp: 20 }) > time({}) && time({ temp: 30 }) > time({ temp: 20 }) && time({ temp: 30, hum: 90 }) > time({ temp: 30, hum: 30 }));
  const extra = pace => time({ temp: 28 }, [0, 1], { pace }) / time({}, [0, 1], { pace }); assert.ok(extra(420) > extra(200));
});
test('el viento de cara frena más de lo que ayuda el de espaldas', () => {
  const calm = time({}), face = time({ wind: 25, from: 0 }), back = time({ wind: 25, from: 180 }), side = time({ wind: 25, from: 90 });
  assert.ok(face > calm && back < calm && side > calm && side < face && face - calm > calm - back);
});
test('con calor, menos avituallamientos es más lento y se pierde más agua', () => {
  const hot = aid => Sim.simulate(headed([0, 1]), runner(), 3, { ...REF, temp: 28, aid }), a = [2.5, 5, 10, 0].map(hot);
  a.forEach((r, i) => { assert.equal(r.water.length, r.dist.length); assert.ok(r.water.every(w => w >= 0)); if (i) assert.ok(r.finish > a[i - 1].finish && r.water.at(-1) > a[i - 1].water.at(-1)); });
});
test('todas las estrategias acaban en el peor clima', () => {
  for (const L of [300, 42195]) for (const strategy in Sim.STRATS) { const c = course(L, () => 0.02); c.head = c.grade.map(() => [0, 1]); const r = Sim.simulate(c, runner({ strategy, pace: 450 }), 3, { temp: 40, hum: 100, wind: 60, from: 0, aid: 0 }); assert.equal(r.dist.at(-1), L); }
});
test('un GPX largo se reduce, conserva distancia y altitud, y cabe en un enlace', () => {
  const pts = Array.from({ length: 12000 }, (_, i) => { const a = i / 12000 * 25; return [-3.68 + a * 0.002 + 0.01 * Math.cos(a), 40.41 + 0.01 * Math.sin(a), 650 + 40 * Math.sin(a / 3)]; });
  const g = Gpx.fromPoints(pts, 'Rodaje <b>'), o = Gpx.open(g), real = Course.cumulate(pts).at(-1);
  assert.ok(Math.abs(o.cum.at(-1) / real - 1) < 0.01 && o.coords.length <= 500); assert.ok(Math.abs(Math.max(...o.ele) - 690) < 2 && Math.abs(Math.min(...o.ele) - 610) < 2);
  const s = Share.clean({ pts: [], preset: 'gpx', track: g, wx: { temp: 31, hum: 70, wind: 20, from: 270, aid: 2.5 }, seed: 8, draw: 2 }), e = Share.encode(s);
  assert.deepEqual(Share.decode(e), s); assert.ok(e.length < 6000, 'enlace de ' + e.length);
});
test('un GPX vacío, corto o manipulado no pasa', () => {
  assert.throws(() => Gpx.fromPoints([]), /empty/); assert.throws(() => Gpx.fromPoints([[0, 0], [0, 0.001]]), /short/); assert.throws(() => Gpx.fromPoints([[0, 0], [0, 20]]), /long/);
  const g = Gpx.fromPoints([[0, 0], [0, 0.01], [0.01, 0.01]]); assert.equal(Gpx.open(g).ele, null);
  for (const bad of [null, 1, {}, { ...g, c: g.c.slice(0, -1) }, { ...g, c: '~~~~' }, { ...g, d: 1 }, { ...g, d: '9e9' }, { ...g, e: ' ' }]) assert.equal(Share.clean({ pts: [], preset: 'gpx', track: bad }).preset, null);
  assert.deepEqual(Share.clean({ pts: [], wx: { temp: 999, hum: 'x', wind: -4, from: 720, aid: 3 } }).wx, { temp: 40, hum: 50, wind: 0, from: 359, aid: 5 });
});
const Stars = require('../stars.js');
test('los atletas especiales rondan sus marcas y no las mejoran', () => {
  for (const id in Stars.STARS) for (const [d, best] of Stars.STARS[id].marks) {
    assert.ok(Math.abs(Stars.time(id, d) - best) < 1e-6);
    if (d < 200) continue;
    for (let s = 0; s < 12; s++) { const f = Sim.simulate(course(d, () => 0), Stars.runner(id), s * 7919).finish / best; assert.ok(f > 0.995 && f < 1.035, `${id} ${d} ${f}`); }
  }
});
test('su tiempo crece siempre con la distancia, y su ritmo no mejora', () => {
  for (const id in Stars.STARS) for (let d = 200; d < 1e5; d *= 1.07) { const a = Stars.time(id, d), b = Stars.time(id, d * 1.07); assert.ok(b > a * 1.069, `${id} ${d}`); }
});
test('Bolt gana en 200 m y Kipchoge en la maratón', () => {
  const f = (id, d) => Sim.simulate(course(d, () => 0), Stars.runner(id), 3).finish;
  assert.ok(f('bolt', 200) < f('kipchoge', 200) && f('bolt', 42195) > f('kipchoge', 42195) * 1.5);
});
test('un enlace conserva a los atletas especiales y rechaza a los inventados', () => {
  const s = Share.clean({ pts: [], preset: 'berlin', edits: { 1: Stars.runner('bolt', 'fast'), 2: { name: 'X', pace: 300, star: 'constructor' }, 3: { star: 'bolt', name: '<b>', pace: 1, strategy: 'x' } } });
  assert.deepEqual(s.edits[1], Stars.runner('bolt', 'fast')); assert.equal(s.edits[2].star, undefined); assert.deepEqual(s.edits[3], Stars.runner('bolt'));
  assert.deepEqual(Share.decode(Share.encode(s)), s);
});
