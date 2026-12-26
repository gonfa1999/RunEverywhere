// Capas del mapa que comparten la portada y la página de carrera.
const RaceMap = (() => {
  const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
  const none = { type: 'FeatureCollection', features: [] };
  const line = (co, zone = 'route') => ({ type: 'Feature', properties: { zone }, geometry: { type: 'LineString', coordinates: co } });
  const style = () => 'https://tiles.openfreemap.org/styles/' + (Site.dark ? 'dark' : 'positron');
  function addLayers(map) {
    const bg = css('--bg'), ink = css('--ink'), orange = css('--orange'), dot = css('--dot'), layout = { 'line-join': 'round', 'line-cap': 'round' };
    const halo = { 'text-color': ink, 'text-halo-color': bg, 'text-halo-width': 2 };
    // El satélite va bajo las etiquetas del mapa, para que los nombres sigan a la vista.
    const labels = map.getStyle().layers.find(l => l.type === 'symbol')?.id;
    map.addSource('sat', { type: 'raster', tileSize: 256, maxzoom: 19, tiles: ['https://services.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'] });
    map.addLayer({ id: 'sat', type: 'raster', source: 'sat', layout: { visibility: 'none' } }, labels);
    map.addSource('route', { type: 'geojson', data: none });
    map.addLayer({ id: 'route-case', type: 'line', source: 'route', layout, paint: { 'line-color': bg, 'line-width': 7 } });
    map.addLayer({ id: 'route', type: 'line', source: 'route', layout, paint: { 'line-color': ['match', ['get', 'zone'], 'flat', css('--lilac'), 'fast', css('--violet'), orange], 'line-width': 3.5 } });
    map.addSource('kms', { type: 'geojson', data: none });
    map.addLayer({ id: 'kms', type: 'symbol', source: 'kms', layout: { 'text-field': ['get', 'k'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-variable-anchor': ['left', 'right', 'top', 'bottom'], 'text-radial-offset': 0.8 }, paint: halo });
    map.addSource('aid', { type: 'geojson', data: none });
    map.addLayer({ id: 'aid', type: 'circle', source: 'aid', paint: { 'circle-radius': 5.5, 'circle-color': bg, 'circle-stroke-color': css('--violet'), 'circle-stroke-width': 3 } });
    // kind: 0 pelotón, 1 podio, 2 corredor seguido, 3 corredor especial
    map.addSource('field', { type: 'geojson', data: none });
    const by = (a, b, c, d = b) => ['match', ['get', 'kind'], 1, b, 2, c, 3, d, a];
    map.addLayer({ id: 'field', type: 'circle', source: 'field', layout: { 'circle-sort-key': ['get', 'z'] }, paint: { 'circle-radius': by(5, 10, 9, 7), 'circle-color': by(dot, css('--cta'), '#fff', css('--violet')), 'circle-stroke-color': by('#fff', '#fff', '#1f1735', bg), 'circle-stroke-width': by(1.5, 2, 4) } });
    map.addLayer({ id: 'podium', type: 'symbol', source: 'field', filter: ['==', ['get', 'kind'], 1], layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 12, 'text-allow-overlap': true, 'text-ignore-placement': true, 'symbol-sort-key': ['get', 'z'] }, paint: { 'text-color': '#fff' } });
    map.addLayer({ id: 'stars', type: 'symbol', source: 'field', filter: ['has', 'star'], layout: { 'text-field': ['get', 'star'], 'text-font': ['Noto Sans Bold'], 'text-size': 13, 'text-anchor': 'left', 'text-offset': [1, 0], 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: halo });
    map.addLayer({ id: 'followed', type: 'symbol', source: 'field', filter: ['==', ['get', 'kind'], 2], layout: { 'text-field': ['get', 'label'], 'text-font': ['Noto Sans Bold'], 'text-size': 14, 'text-anchor': 'bottom', 'text-offset': [0, -1], 'text-allow-overlap': true }, paint: halo });
  }
  /* Dibuja el recorrido de la salida a la meta. Devuelve una función que lo corta. */
  function sweep(map, c, ms, done) {
    let id = 0, t0 = 0, waiting = false; const D = c.cum.at(-1);
    const step = now => {
      if (!t0 && map.isMoving()) { if (!waiting) { waiting = true; map.getSource('route')?.setData(none); } id = requestAnimationFrame(step); return; } // espera a que la cámara llegue
      t0 ||= now; const f = Motion.ease((now - t0) / ms), src = map.getSource('route'); if (!src) return done?.();
      src.setData(line(f < 1 ? Course.slice(c, 0, Math.max(1, D * f)) : c.coords)); if (f < 1) id = requestAnimationFrame(step); else done?.();
    };
    id = requestAnimationFrame(step); return () => cancelAnimationFrame(id);
  }
  const run = (runners, course, seed, wx = null) => { if (wx?.wind) Course.headings(course); return runners.map((r, i) => ({ r, i, res: Sim.simulate(course, r, seed + i * 7919, wx) })); };
  const standings = (race, T) => race.map(x => ({ ...x, d: Sim.at(x.res, x.res.dist, T), en: Sim.at(x.res, x.res.energy, T), done: T >= x.res.finish }))
    .sort((a, b) => a.done && b.done ? a.res.finish - b.res.finish : b.done - a.done || b.d - a.d || a.i - b.i);
  // Si varios corredores especiales van juntos, solo lleva nombre el primero, para que se pueda leer.
  function named(st, course, follow) {
    const out = new Set(); let last = Infinity;
    for (const x of st) if (x.r.star && x.i !== follow && last - x.d > course.length * 0.015) { out.add(x.i); last = x.d; }
    return out;
  }
  const field = (st, course, follow = null, names = named(st, course, follow)) => ({ type: 'FeatureCollection', features: st.map((x, p) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: Course.along(course.coords, course.cum, x.d) },
    properties: { i: x.i, z: x.i === follow ? 1e4 : 1e3 - p + (x.r.star ? 1e3 : 0), kind: x.i === follow ? 2 : p < 3 ? 1 : x.r.star ? 3 : 0, label: x.i === follow ? x.r.name : String(p + 1), ...(names.has(x.i) && { star: Stars.get(x.r.star).short }) } })) });
  const bounds = c => c.reduce((b, p) => b.extend(p), new maplibregl.LngLatBounds());
  const pad = n => String(n).padStart(2, '0');
  const clock = s => { s = Math.round(s); const h = s / 3600 | 0, m = (s % 3600) / 60 | 0; return (h ? h + ':' + pad(m) : m) + ':' + pad(s % 60); };
  return { style, addLayers, sweep, line, none, run, standings, field, bounds, clock };
})();
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
