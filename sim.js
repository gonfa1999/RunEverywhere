// Modelo de carrera. No toca la página: recibe un recorrido y corredores, y devuelve tiempos.
(function (root) {
  const Weather = typeof require === 'function' ? require('./weather.js') : root.Weather, Stars = typeof require === 'function' ? require('./stars.js') : root.Stars;
  const STRATS = {
    even:   { name: 'Ritmo constante',     mult: () => 1 },
    fast:   { name: 'Sale a tope',         mult: s => s.f < 0.3 ? 1.1 : 1 },
    neg:    { name: 'De menos a más',      mult: s => s.f < 0.5 ? 0.97 : 1 },
    kick:   { name: 'Sprint final',        mult: s => s.f < 0.92 ? 0.985 : 1.05 },
    surge:  { name: 'Cambios de ritmo',    mult: s => s.t % 240 < 60 ? 1.09 : 0.98 },
    hills:  { name: 'Ataca en cuestas', mult: s => s.g > 0.015 ? 1.08 : s.g < -0.015 ? 0.97 : 1 },
    walk:   { name: 'Corre y camina',      mult: s => s.t % 300 >= 240 ? 0 : 1 }, // 0 = tramo andando
  };
  // Exponente de Riegel: cuánto cae el ritmo al alargar la distancia.
  const STAMINA = { low: { name: 'Bajo', k: 0.1 }, mid: { name: 'Medio', k: 0.06 }, high: { name: 'Alto', k: 0.04 } };
  const P = 6; // coste convexo: ir un 10 % más rápido gasta mucho más de un 10 %

  function rng(seed) { // mulberry32
    return () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  // Coste metabólico de correr en pendiente (Minetti et al., 2002), relativo al llano.
  function hillCost(g) {
    g = Math.max(-0.3, Math.min(0.3, g));
    const c = ((((155.4 * g - 30.4) * g - 43.3) * g + 46.3) * g + 19.5) * g + 3.6;
    const r = c / 3.6;
    return r >= 1 ? r : Math.max(0.88, 1 - (1 - r) * 0.5); // cuesta abajo se aprovecha solo una parte
  }
  // course: {length (m), step (m), grade: [pendiente por tramo], head: [[este, norte] por tramo], solo si hay viento}
  // wx: calor, viento y avituallamientos (weather.js). Sin él, o con el día de referencia, el resultado es el de siempre.
  function simulate(course, runner, seed, wx) {
    if (Weather.isRef(wx)) wx = null;
    const D = course.length, gr = course.grade, n = gr.length, rnd = rng(seed);
    const eq = new Float64Array(n + 1); // distancia llana equivalente que queda desde cada tramo
    const v10 = 1000 / runner.pace, k = STAMINA[runner.stamina].k, cost = i => hillCost(gr[i]) * (air ? air[i] : 1);
    // Velocidad que aguanta en una distancia llana: un atleta especial va por sus marcas; los demás, por su ritmo y su fondo.
    const star = Stars.get(runner.star), speed = m => star ? m / Stars.time(runner.star, m) : v10 * Math.pow(Math.max(400, m) / 10000, -k);
    const v0 = speed(D), air = wx?.wind && course.head ? course.head.map(h => Weather.windCost(wx, v0, h)) : null;
    for (let i = n - 1; i >= 0; i--) eq[i] = eq[i + 1] + (D / n) * cost(i);
    const Deq = eq[0];
    const gauss = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd());
    const form = 0.012 * Math.max(-2, Math.min(2, gauss)), day = 1 + (star ? -Math.abs(form) : form); // forma del día; una marca personal es el mejor día posible
    let vs = speed(Deq) * day;
    if (wx) vs *= 1 - Weather.heatLoss(wx, Deq / vs);
    const T = Deq / vs;
    const dt = Math.max(star ? 0.25 : 1, T / 4000), a = rnd() * 6.28, b = rnd() * 6.28, mult = STRATS[runner.strategy].mult;
    const dist = [0], energy = [1], water = wx ? [0] : null, gap = wx ? wx.aid * 1000 : 0; // water: peso perdido, en %
    let lost = 0, drunk = 0, next = gap || Infinity;
    let d = 0, t = 0, R = 1, finish = 0;
    while (d < D && dist.length < 40000) {
      const x = d / D * n, i = Math.min(n - 1, x | 0), left = eq[i] + (eq[i + 1] - eq[i]) * (x - i), g = gr[i];
      // Esfuerzo que agotaría la reserva justo en la meta.
      const sustain = Math.pow(Math.max(0, R) * Deq / Math.max(left, 1), 1 / (P - 1));
      const m = mult({ f: d / D, t, g });
      let e, v;
      if (m === 0) { v = Math.min(1.6, vs * 0.75) / cost(i); e = 0.55; }
      else {
        e = Math.max(0.6, Math.min(1.22, sustain * m * (1 + 0.007 * Math.sin(t / 97 + a) + 0.006 * Math.sin(t / 41 + b))));
        v = vs * e / cost(i);
      }
      if (wx) v *= (1 - Weather.dryLoss(wx, lost / Weather.KG * 100)) * (1 - Weather.fuelLoss(wx, t));
      const step = v * dt;
      if (d + step >= D) { finish = t + (D - d) / v; d = D; R = Math.max(0, R - Math.pow(e, P) * (finish - t) / T); }
      else { d += step; t += dt; R = Math.max(0, R - Math.pow(e, P) * dt / T); }
      dist.push(d); energy.push(R);
      if (wx) {
        lost += Weather.sweat(wx, v) * dt / 3600;
        while (d >= next) { const sip = Math.min(Weather.SIP, Math.max(0, 0.8 * t / 3600 - drunk), lost); lost -= sip; drunk += sip; next += gap; } // nadie bebe más de 0,8 l/h
        water.push(lost / Weather.KG * 100);
      }
    }
    return { dt, dist, energy, water, finish: finish || t };
  }
  function at(res, arr, t) {
    if (t >= res.finish) return arr[arr.length - 1];
    const n = arr.length, x = t / res.dt, i = Math.min(n - 2, x | 0);
    const end = i === n - 2 ? res.finish / res.dt - i : 1; // el último paso es más corto
    return arr[i] + (arr[i + 1] - arr[i]) * Math.min(1, (x - i) / (end || 1));
  }
  function timeAt(res, d) { // instante en que pasa por el metro d
    const a = res.dist; let lo = 0, hi = a.length - 1;
    if (d >= a[hi]) return res.finish;
    while (hi - lo > 1) { const m = lo + hi >> 1; a[m] <= d ? lo = m : hi = m; }
    const t0 = lo * res.dt, t1 = hi === a.length - 1 ? res.finish : hi * res.dt;
    return t0 + (t1 - t0) * (d - a[lo]) / ((a[hi] - a[lo]) || 1);
  }
  const Sim = { STRATS, STAMINA, simulate, at, timeAt, rng, hillCost };
  if (typeof module !== 'undefined') module.exports = Sim; else root.Sim = Sim;
})(typeof window !== 'undefined' ? window : globalThis);
