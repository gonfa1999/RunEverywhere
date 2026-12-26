// Convierte una carrera en texto para la dirección y al revés. Lo que llega de un enlace no es de fiar: se valida todo.
(function (root) {
  const Sim = typeof require === 'function' ? require('./sim.js') : null;
  const has = (o, k) => typeof k === 'string' && Object.prototype.hasOwnProperty.call(o, k);
  const int = (v, lo, hi, def) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, Math.round(v))) : def;
  function clean(o) {
    const M = Sim || root.Sim;
    if (!o || !Array.isArray(o.pts) || !Array.isArray(o.runners)) return null;
    const pts = o.pts.slice(0, 50).filter(p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85).map(p => [p[0], p[1]]);
    const runners = o.runners.slice(0, 40).filter(r => r && typeof r === 'object').map(r => ({
      name: String(r.name ?? '').slice(0, 24), pace: int(r.pace, 140, 1200, 330),
      strategy: has(M.STRATS, r.strategy) ? r.strategy : 'even', stamina: has(M.STAMINA, r.stamina) ? r.stamina : 'mid',
    }));
    if (!runners.length) return null;
    return { title: String(o.title ?? '').slice(0, 60), pts, mode: o.mode === 'line' ? 'line' : 'foot', kind: ['loop', 'one', 'back'].includes(o.kind) ? o.kind : 'loop', laps: int(o.laps, 1, 50, 1), runners, seed: int(o.seed, 0, 2 ** 31, 1) };
  }
  function encode(s) {
    const j = JSON.stringify([1, s.title, s.pts, s.mode, s.kind, s.laps, s.seed, s.runners.map(r => [r.name, r.pace, r.strategy, r.stamina])]);
    return 'c-' + btoa(Array.from(new TextEncoder().encode(j), b => String.fromCharCode(b)).join('')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decode(h) {
    try {
      if (!h.startsWith('c-')) return null;
      const a = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(h.slice(2).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))));
      if (a[0] !== 1) return null;
      return clean({ title: a[1], pts: a[2], mode: a[3], kind: a[4], laps: a[5], seed: a[6], runners: a[7].map(r => ({ name: r[0], pace: r[1], strategy: r[2], stamina: r[3] })) });
    } catch { return null; }
  }
  const Share = { clean, encode, decode };
  if (typeof module !== 'undefined') module.exports = Share; else root.Share = Share;
})(typeof window !== 'undefined' ? window : globalThis);
