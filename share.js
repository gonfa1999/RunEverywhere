// Convierte una carrera en texto para la dirección y al revés. Lo que llega de un enlace no es de fiar: se valida todo.
(function (root) {
  const node = typeof require === 'function';
  const Sim = node ? require('./sim.js') : root.Sim, Field = node ? require('./field.js') : root.Field;
  const Gpx = node ? require('./gpx.js') : root.Gpx, Weather = node ? require('./weather.js') : root.Weather, Stars = node ? require('./stars.js') : root.Stars;
  const PRESETS = ['nyc', 'london', 'paris', 'chicago', 'berlin'];
  const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const int = (v, lo, hi, def) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : def;
  const strategy = r => has(Sim.STRATS, r.strategy) ? r.strategy : 'even';
  const runner = r => Stars.get(r.star) ? Stars.runner(r.star, strategy(r)) : ({
    name: String(r.name ?? '').slice(0, 30), pace: int(r.pace, 140, 1200, 330),
    strategy: strategy(r), stamina: has(Sim.STAMINA, r.stamina) ? r.stamina : 'mid',
  });
  // edits: corredores cambiados a mano, por posición. El resto sale del sorteo.
  function clean(o) {
    if (!o || typeof o !== 'object' || !Array.isArray(o.pts)) return null;
    const pts = o.pts.slice(0, 50).filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85).map(p => [p[0], p[1]]);
    const n = int(o.n, Field.MIN, Field.MAX, Field.MIN), edits = {};
    if (o.edits && typeof o.edits === 'object') for (const k of Object.keys(o.edits)) if (/^\d{1,3}$/.test(k) && +k < Field.MAX && o.edits[k] && typeof o.edits[k] === 'object') edits[+k] = runner(o.edits[k]);
    const track = Gpx.clean(o.track), known = PRESETS.includes(o.preset) || (o.preset === 'gpx' && track);
    return {
      title: String(o.title ?? '').slice(0, 60), preset: known ? o.preset : null, track, wx: Weather.clean(o.wx), pts,
      mode: o.mode === 'line' ? 'line' : 'foot', kind: ['loop', 'one', 'back'].includes(o.kind) ? o.kind : 'loop', laps: int(o.laps, 1, 50, 1),
      n, level: has(Field.LEVELS, o.level) ? o.level : 'mix', draw: int(o.draw, 0, 2 ** 31, 1), edits, seed: int(o.seed, 0, 2 ** 31, 1),
    };
  }
  function encode(s) {
    const own = !s.preset, a = [2, own ? s.title : '', s.preset, own ? s.pts : [], s.mode, s.kind, s.laps, s.seed, s.n, s.level, s.draw, Object.entries(s.edits).filter(([i]) => i < s.n).map(([i, r]) => r.star ? [+i, 0, 0, r.strategy, 0, r.star] : [+i, r.name, r.pace, r.strategy, r.stamina])];
    // Solo van si hacen falta, para no alargar los demás enlaces.
    const w = s.wx, wx = Weather.isRef(w) ? 0 : [w.temp, w.hum, w.wind, w.from, w.aid], tr = s.preset === 'gpx' ? [s.track.name, s.track.d, s.track.c, s.track.e] : 0;
    if (wx || tr) a.push(wx); if (tr) a.push(tr);
    const j = JSON.stringify(a);
    return 'c-' + btoa(Array.from(new TextEncoder().encode(j), b => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  const edited = list => Object.fromEntries(list.slice(0, Field.MAX).map(([i, name, pace, strategy, stamina, star]) => [i, { name, pace, strategy, stamina, star }]));
  function decode(h) {
    try {
      if (!h.startsWith('c-')) return null;
      const a = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(h.slice(2).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
      const o = { title: a[1], mode: a[3 + (a[0] === 2)], kind: a[4 + (a[0] === 2)], laps: a[5 + (a[0] === 2)], seed: a[6 + (a[0] === 2)] };
      if (a[0] === 1) return clean({ ...o, pts: a[2], edits: edited(a[7].map((r, i) => [i, ...r])) }); // primera versión: lista completa de hasta 40
      if (a[0] === 2) return clean({ ...o, preset: a[2], pts: a[3], n: a[8], level: a[9], draw: a[10], edits: edited(a[11]), wx: a[12] ? { temp: a[12][0], hum: a[12][1], wind: a[12][2], from: a[12][3], aid: a[12][4] } : null, track: a[13] ? { name: a[13][0], d: a[13][1], c: a[13][2], e: a[13][3] } : null });
      return null;
    } catch { return null; }
  }
  const Share = { clean, encode, decode };
  if (typeof module !== 'undefined') module.exports = Share; else root.Share = Share;
})(typeof window !== 'undefined' ? window : globalThis);
