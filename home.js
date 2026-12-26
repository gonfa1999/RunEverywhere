'use strict';
{
  const $ = id => document.getElementById(id), calm = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const five = () => $('five').innerHTML = MARATHONS.map(m => `<li><a href="carrera.html?m=${m.id}">${Course.shape(m.coords, 150, 130)}<b>${t('race.' + m.id)}</b><span class="muted">${t('race.finishers', { n: Site.num(m.finishers) })}</span><span class="muted">${t('race.up', { n: Math.round(Course.fromPreset(m).up) })}</span></a></li>`).join('');
  five(); StrategyChart.mount($('chart'));
  const outline = (a, wait = 0) => Motion.draw(a.querySelector('path'), 1100, wait);
  Motion.seen($('five'), ul => ul.querySelectorAll('a').forEach((a, i) => outline(a, i * 140)));
  $('five').addEventListener('pointerover', e => { const a = e.target.closest('a'); if (a && !a.contains(e.relatedTarget)) outline(a); });
  document.querySelectorAll('.steps').forEach(ol => Motion.seen(ol, () => [...ol.children].forEach((li, i) => { Motion.play(li, [{ backgroundSize: '0 3px' }, { backgroundSize: '100% 3px' }], 600, { delay: i * 260 }); Motion.play(li, [{ opacity: 0 }, { opacity: 1 }], 400, { delay: i * 260 }); })));

  /* Carrera de ejemplo: Berlín con 100 corredores, unos 60 segundos en bucle. */
  const course = Course.fromPreset(MARATHONS.find(m => m.id === 'berlin')), race = RaceMap.run(Field.make(100, 'mix', 5), course, 21);
  const end = Math.max(...race.map(x => x.res.finish)), from = end * 0.2;
  let T = calm ? end * 0.4 : from, last = 0, drawn = 0, map = null, ready = false, visible = true, frame = 0, sweeping = false;
  const name = x => x.i ? x.r.name : t('you');
  /* Primero se traza el recorrido y luego aparecen los corredores. */
  function intro() {
    if (calm) { map.getSource('route').setData(RaceMap.line(course.coords)); return paint(); }
    sweeping = true; map.getSource('field').setData(RaceMap.none); RaceMap.sweep(map, course, 1800, () => sweeping = false);
  }
  function paint() {
    const st = RaceMap.standings(race, T);
    if (ready && !sweeping) map.getSource('field').setData(RaceMap.field(st, course));
    $('clock').textContent = RaceMap.clock(T);
    $('lead').innerHTML = st.slice(0, 3).map((x, p) => `<li><span>${p + 1}</span><b>${esc(name(x))}</b><span>${x.done ? RaceMap.clock(x.res.finish) : p ? '+' + RaceMap.clock(T - Sim.timeAt(st[0].res, x.d)) : Site.num(x.d / 1000, 1) + ' km'}</span></li>`).join('');
  }
  function tick(now) {
    frame = 0; if (!visible) { last = 0; return; }
    if (last && !sweeping) T += Math.min(now - last, 200) / 1000 * end / 70; last = now;
    if (T > end * 0.8) { T = from; if (ready) intro(); }
    if (now - drawn > 50) { drawn = now; paint(); }
    frame = requestAnimationFrame(tick);
  }
  const fit = () => { const small = innerWidth <= 820; map.fitBounds(RaceMap.bounds(course.coords), { padding: small ? { top: 24, left: 20, right: 20, bottom: 175 } : { top: 40, left: 40, right: 40, bottom: 190 }, animate: false }); };
  let first = true;
  if (window.maplibregl) {
    map = new maplibregl.Map({ container: 'hero', style: RaceMap.style(), center: course.coords[0], zoom: 10, interactive: false, attributionControl: false });
    map.on('style.load', () => { RaceMap.addLayers(map); ready = true; fit(); if (first) { first = false; intro(); } else { map.getSource('route').setData(RaceMap.line(course.coords)); paint(); } });
    map.on('resize', fit);
  }
  Site.onchange(what => { if (what === 'theme') { if (map) { ready = false; map.setStyle(RaceMap.style(), { diff: false }); } } else { five(); paint(); } });
  paint();
  if (!calm) { const io = new IntersectionObserver(e => { visible = e.at(-1).isIntersecting; if (visible && !frame) frame = requestAnimationFrame(tick); }); io.observe($('hero')); }
}
