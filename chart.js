// Gráfico «misma maratón, tres estrategias»: sale del mismo modelo que las carreras.
const StrategyChart = (() => {
  const KEYS = [['fast', '--orange'], ['neg', '--violet'], ['even', '--soft']], L = 42195, STEP = 5000, RUNS = 40;
  let data = null;
  function compute() {
    const course = { length: L, step: L / 200, grade: Array(200).fill(0) }, marks = []; for (let d = STEP; d < L; d += STEP) marks.push(d); marks.push(L);
    return KEYS.map(([k, color]) => {
      const pace = marks.map(() => 0); let total = 0;
      for (let s = 0; s < RUNS; s++) { const r = Sim.simulate(course, { pace: 330, strategy: k, stamina: 'mid' }, 11 + s * 7919); total += r.finish / RUNS; marks.forEach((m, i) => { const a = i ? marks[i - 1] : 0; pace[i] += (Sim.timeAt(r, m) - Sim.timeAt(r, a)) / (m - a) * 1000 / RUNS; }); }
      return { k, color, pace, total, marks };
    });
  }
  function draw(box) {
    data ??= compute();
    const W = box.clientWidth, H = W < 560 ? 300 : 340, small = W < 560, l = 48, r = small ? 14 : 150, tp = 26, b = 30, all = data.flatMap(d => d.pace), lo = Math.floor(Math.min(...all) / 15) * 15, hi = Math.ceil(Math.max(...all) / 15) * 15;
    const x = i => l + i / (data[0].marks.length - 1) * (W - l - r), y = p => tp + (p - lo) / (hi - lo) * (H - tp - b), end = i => i === data[0].marks.length - 1 ? '42' : String(data[0].marks[i] / 1000);
    let g = ''; for (let p = lo; p <= hi; p += 15) g += `<line x1="${l}" x2="${W - r}" y1="${y(p)}" y2="${y(p)}" style="stroke:var(--rule)"/><text x="${l - 10}" y="${y(p) + 5}" text-anchor="end">${RaceMap.clock(p)}</text>`;
    data[0].marks.forEach((_, i) => g += `<text x="${x(i)}" y="${H - 6}" text-anchor="middle">${end(i)}${i ? '' : ' km'}</text>`);
    const ends = data.map(d => ({ d, y: y(d.pace.at(-1)) })).sort((a, b) => a.y - b.y); for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 20);
    const lines = data.map(d => `<path d="M${d.pace.map((p, i) => x(i).toFixed(1) + ',' + y(p).toFixed(1)).join('L')}" fill="none" style="stroke:var(${d.color})" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>`).join('');
    const labels = small ? '' : ends.map(e => `<text class="lab" x="${W - r + 10}" y="${e.y + 5}">${t('strat.' + e.d.k)}</text>`).join('');
    const key = `<div class="key">${data.map(d => `<span style="--c:var(${d.color})">${t('strat.' + d.k)}</span>`).join('')}</div>`;
    box.innerHTML = `${key}<div class="plot"><svg width="${W}" height="${H}" role="img" aria-label="${t('chartCaption')}"><text x="${l}" y="12">↑ ${t('chartFast')}</text>${g}${lines}${labels}<line class="cross" y1="${tp}" y2="${H - b}" style="stroke:var(--edge)" hidden/><g class="pts"></g></svg><div class="tip" hidden></div></div>
      <p class="muted">${t('chartCaption')}</p><details><summary>${t('chartTable')}</summary><div class="scroll"><table><tr><th>${t('chartKm')}</th>${data.map(d => `<th>${t('strat.' + d.k)}</th>`).join('')}</tr>${data[0].marks.map((_, i) => `<tr><td>${end(i)}</td>${data.map(d => `<td>${RaceMap.clock(d.pace[i])}</td>`).join('')}</tr>`).join('')}<tr><th>${t('chartTotal')}</th>${data.map(d => `<th>${RaceMap.clock(d.total)}</th>`).join('')}</tr></table></div></details>`;
    const svg = box.querySelector('svg'), tip = box.querySelector('.tip'), cross = box.querySelector('.cross'), pts = box.querySelector('.pts');
    svg.onpointermove = e => {
      const px = e.clientX - svg.getBoundingClientRect().left, i = Math.max(0, Math.min(data[0].marks.length - 1, Math.round((px - l) / (W - l - r) * (data[0].marks.length - 1))));
      cross.removeAttribute('hidden'); cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i));
      pts.innerHTML = data.map(d => `<circle cx="${x(i)}" cy="${y(d.pace[i])}" r="5" style="fill:var(${d.color});stroke:var(--bg)" stroke-width="2"/>`).join('');
      tip.innerHTML = `<b>km ${end(i)}</b>` + data.map(d => `<span style="--c:var(${d.color})">${t('strat.' + d.k)} <b>${RaceMap.clock(d.pace[i])}</b></span>`).join('');
      tip.hidden = false; tip.style.left = Math.max(0, Math.min(W - tip.offsetWidth, x(i) + (x(i) > W / 2 ? -tip.offsetWidth - 12 : 12))) + 'px';
    };
    svg.onpointerleave = () => { tip.hidden = true; cross.setAttribute('hidden', ''); pts.innerHTML = ''; };
  }
  function mount(box) { let w = 0; Motion.seen(box, () => { if (box.querySelector('svg')) box.querySelectorAll('svg>path').forEach(p => Motion.draw(p, 1400)); }, 0.4); const ro = new ResizeObserver(() => { if (box.clientWidth !== w) { w = box.clientWidth; draw(box); } }); ro.observe(box); Site.onchange(what => { if (what === 'lang') draw(box); }); }
  return { mount };
})();
