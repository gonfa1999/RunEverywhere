// Lee un GPX y lo reduce a un trazado corto que cabe en un enlace: {name, d: metros, c: puntos, e: altitudes o ''}.
// Del archivo solo se guardan el nombre, los puntos y las altitudes: ni horas ni pulsaciones.
(function (root) {
  const Course = typeof require === 'function' ? require('./course.js') : root.Course;
  const MAX_PTS = 500, MAX_ELE = 300, MIN_D = 200, MAX_D = 1e6;

  /* Enteros con signo en texto, como en las polilíneas de Google: diferencias en grupos de 5 bits. */
  function pack(nums, dims) {
    const prev = Array(dims).fill(0); let s = '';
    nums.forEach((n, i) => { let v = n - prev[i % dims]; prev[i % dims] = n; v = v < 0 ? -v * 2 - 1 : v * 2; while (v >= 32) { s += String.fromCharCode(v % 32 + 95); v = Math.floor(v / 32); } s += String.fromCharCode(v + 63); });
    return s;
  }
  function unpack(s, dims) {
    const prev = Array(dims).fill(0), out = []; let v = 0, m = 1;
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i) - 63; if (c < 0 || c > 63 || m > 2 ** 40) return null;
      if (c >= 32) { v += (c - 32) * m; m *= 32; continue; }
      v += c * m; const k = out.length % dims; prev[k] += v % 2 ? -(v + 1) / 2 : v / 2; out.push(prev[k]); v = 0; m = 1;
    }
    return m === 1 && out.length % dims === 0 ? out : null;
  }
  /* Douglas-Peucker: quita los puntos que se apartan menos de «tol» metros de la línea. */
  function thin(p, tol) {
    const keep = new Uint8Array(p.length), k = 111320, stack = [[0, p.length - 1]]; keep[0] = keep[p.length - 1] = 1;
    while (stack.length) {
      const [a, b] = stack.pop(), cos = Math.cos(p[a][1] * Math.PI / 180), dx = (p[b][0] - p[a][0]) * k * cos, dy = (p[b][1] - p[a][1]) * k, q = dx * dx + dy * dy; let far = tol, at = 0;
      for (let i = a + 1; i < b; i++) { const x = (p[i][0] - p[a][0]) * k * cos, y = (p[i][1] - p[a][1]) * k, f = q ? Math.max(0, Math.min(1, (x * dx + y * dy) / q)) : 0, h = Math.hypot(x - f * dx, y - f * dy); if (h > far) { far = h; at = i; } }
      if (at) { keep[at] = 1; stack.push([a, at], [at, b]); }
    }
    return p.filter((_, i) => keep[i]);
  }
  // points: [lon, lat, altitud o NaN]. Lanza Error('empty' | 'short' | 'long').
  function fromPoints(points, name = '') {
    const p = [];
    for (const q of points) if (Math.abs(q[0]) <= 180 && Math.abs(q[1]) <= 85 && (!p.length || Course.hav(p.at(-1), q) >= 4)) p.push(q); // parado, el GPS baila y sumaría metros
    if (p.length < 2) throw new Error('empty');
    const cum = Course.cumulate(p), D = cum.at(-1);
    if (D < MIN_D) throw new Error('short'); if (D > MAX_D) throw new Error('long');
    let tol = 2, line = thin(p, tol); while (line.length > MAX_PTS) line = thin(line, tol *= 1.5);
    return { name: String(name).trim().slice(0, 60), d: Math.round(D), c: pack(line.flatMap(q => [Math.round(q[0] * 1e5), Math.round(q[1] * 1e5)]), 2), e: heights(p, cum, D) };
  }
  function heights(p, cum, D) {
    const ok = p.map((q, i) => i).filter(i => Number.isFinite(p[i][2]) && p[i][2] > -500 && p[i][2] < 9000);
    if (ok.length < p.length / 2 || ok.length < 2) return '';
    const n = Math.max(8, Math.min(6000, Math.round(D / 20))); let j = 0, e = [];
    for (let i = 0; i <= n; i++) { const d = D * i / n; while (j < ok.length - 2 && cum[ok[j + 1]] < d) j++; const a = ok[j], b = ok[j + 1], f = Math.max(0, Math.min(1, (d - cum[a]) / (cum[b] - cum[a]))); e.push(p[a][2] + (p[b][2] - p[a][2]) * f); }
    const h = Math.max(1, Math.round(100 / (D / n))); // media móvil de unos 200 m, como en los recorridos dibujados
    for (let k = 0; k < 2; k++) { const s = [0]; for (const v of e) s.push(s.at(-1) + v); e = e.map((_, i) => { const a = Math.max(0, i - h), b = Math.min(n, i + h); return (s[b + 1] - s[a]) / (b - a + 1); }); }
    const m = Math.min(MAX_ELE, n);
    return pack(Array.from({ length: m + 1 }, (_, i) => { const x = n * i / m, a = Math.min(n - 1, x | 0); return Math.round((e[a] + (e[a + 1] - e[a]) * (x - a)) * 10); }), 1);
  }
  // Lo guardado y lo que llega en un enlace pasa siempre por aquí. Devuelve {coords, cum, ele} o null.
  function open(o) {
    if (!o || typeof o !== 'object' || typeof o.c !== 'string' || typeof o.e !== 'string' || o.c.length > 9000 || o.e.length > 3000 || !(o.d >= MIN_D && o.d <= MAX_D)) return null;
    const c = unpack(o.c, 2), e = unpack(o.e, 1); if (!c || !e || c.length < 4 || c.length > MAX_PTS * 2 || (e.length && e.length < 9)) return null;
    const coords = []; for (let i = 0; i < c.length; i += 2) coords.push([c[i] / 1e5, c[i + 1] / 1e5]);
    if (coords.some(q => Math.abs(q[0]) > 180 || Math.abs(q[1]) > 85) || e.some(v => v < -6000 || v > 90000)) return null;
    const cum = Course.cumulate(coords), f = o.d / cum.at(-1); if (!Number.isFinite(f)) return null;
    return { coords, cum: cum.map(v => v * f), ele: e.length ? e.map(v => v / 10) : null };
  }
  const clean = o => open(o) ? { name: String(o.name ?? '').slice(0, 60), d: +o.d, c: o.c, e: o.e } : null;
  function parse(text) { // en el navegador
    const doc = new DOMParser().parseFromString(text, 'application/xml'), all = (n, el = doc) => [...el.getElementsByTagNameNS('*', n)];
    if (doc.getElementsByTagName('parsererror').length || !all('gpx').length) throw new Error('empty');
    const src = all('trkpt').length ? 'trk' : 'rte', pts = all(src + 'pt').map(p => { const el = all('ele', p)[0]; return [parseFloat(p.getAttribute('lon')), parseFloat(p.getAttribute('lat')), el ? parseFloat(el.textContent) : NaN]; });
    const named = el => [...(el?.children || [])].find(c => c.localName === 'name')?.textContent.trim();
    return fromPoints(pts, named(all(src)[0]) || named(all('metadata')[0]) || '');
  }
  const Gpx = { parse, fromPoints, open, clean };
  if (typeof module !== 'undefined') module.exports = Gpx; else root.Gpx = Gpx;
})(typeof window !== 'undefined' ? window : globalThis);
