// Geometría y carácter de un recorrido. No toca la página.
(function (root) {
  const Sim = typeof require === 'function' ? require('./sim.js') : root.Sim;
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
  // prof: altitudes en puntos equidistantes, de la salida a la meta.
  function make(coords, cum, prof, hasEle) {
    const length = cum.at(-1), n = prof.length - 1, step = length / n, grade = Array.from({ length: n }, (_, i) => (prof[i + 1] - prof[i]) / step);
    let up = 0, ref = prof[0]; // solo cuentan subidas de más de 2 m seguidos
    for (const v of prof) { if (v > ref + 2) { up += v - ref; ref = v; } else if (v < ref) ref = v; }
    return { coords, cum, length, step, grade, prof, up, hasEle };
  }
  // Rumbo de cada tramo, [este, norte], para el viento. Un tramo con curvas cuenta solo lo que avanza.
  function headings(c) {
    return c.head ??= c.grade.map((_, i) => { const a = along(c.coords, c.cum, i * c.step), b = along(c.coords, c.cum, (i + 1) * c.step), x = (b[0] - a[0]) * 111320 * Math.cos(a[1] * rad) / c.step, y = (b[1] - a[1]) * 111320 / c.step, m = Math.max(1, Math.hypot(x, y)); return [x / m, y / m]; });
  }
  // El trazado de una maratón sigue el eje de las calles: se ajusta a la distancia oficial.
  function fromPreset(m) { const c = cumulate(m.coords), f = 42195 / c.at(-1); return make(m.coords, c.map(d => d * f), m.ele, true); }

  /* Zonas de ritmo: tramos en los que la pendiente hace ir más lento o más rápido que en llano. */
  const SLOW = 1.04, FAST = 0.97;
  function zones(c) {
    const D = c.length, w = Math.max(100, Math.min(400, D / 40)), n = Math.max(1, Math.round(D / w)), out = [];
    for (let i = 0; i < n; i++) {
      const a = D * i / n, b = D * (i + 1) / n, k = cost(c, a, b), z = k > SLOW ? 'slow' : k < FAST ? 'fast' : 'flat', l = out.at(-1);
      if (l && l.zone === z) l.to = b; else out.push({ zone: z, from: a, to: b });
    }
    return out;
  }
  function cost(c, a, b) { // coste medio entre dos distancias, respecto al llano
    let s = 0; const n = c.grade.length;
    for (let i = Math.floor(a / c.step); i < n && i * c.step < b; i++) s += Sim.hillCost(c.grade[i]) * (Math.min(b, (i + 1) * c.step) - Math.max(a, i * c.step));
    return s / (b - a);
  }
  function character(c) {
    const D = c.length, perKm = c.up / (D / 1000), z = zones(c), share = k => z.filter(x => x.zone === k).reduce((s, x) => s + x.to - x.from, 0) / D;
    let hard = null, easy = null;
    for (let a = 0; a + 1000 <= D + 1; a += 1000) { const k = cost(c, a, Math.min(D, a + 1000)); if (!hard || k > hard.cost) hard = { km: a / 1000 + 1, cost: k }; if (!easy || k < easy.cost) easy = { km: a / 1000 + 1, cost: k }; }
    return { type: perKm < 2.5 ? 'flat' : perKm < 10 ? 'rolling' : perKm < 25 ? 'hilly' : 'mountain', perKm, total: cost(c, 0, D), slow: share('slow'), flat: share('flat'), fast: share('fast'), hard, easy };
  }
  function slice(c, a, b) { return [along(c.coords, c.cum, a), ...c.coords.filter((_, i) => c.cum[i] > a && c.cum[i] < b), along(c.coords, c.cum, b)]; }
  function shape(c, W = 64, H = 52, p = 3) { // silueta en SVG
    const k = Math.cos(c[0][1] * rad), xs = c.map(q => q[0] * k), ys = c.map(q => -q[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, s = Math.min((W - 2 * p) / w, (H - 2 * p) / h);
    return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path d="M${xs.map((x, i) => ((W - w * s) / 2 + (x - x0) * s).toFixed(1) + ' ' + ((H - h * s) / 2 + (ys[i] - y0) * s).toFixed(1)).join('L')}"/></svg>`;
  }
  const Course = { hav, cumulate, along, make, headings, fromPreset, zones, character, slice, shape };
  if (typeof module !== 'undefined') module.exports = Course; else root.Course = Course;
})(typeof window !== 'undefined' ? window : globalThis);
