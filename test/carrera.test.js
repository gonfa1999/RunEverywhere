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
