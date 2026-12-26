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
