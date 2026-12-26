// Rachas de viento sobre el mapa: van hacia donde sopla y más deprisa cuanto más fuerte.
// state() devuelve {wind: km/h, from: grados, bearing: giro del mapa}.
function WindLayer(canvas, state) {
  const g = canvas.getContext('2d'); let list = [], frame = 0, last = 0, W = 0, H = 0, color = '';
  const born = p => Object.assign(p, { x: Math.random() * W, y: Math.random() * H, age: 0, life: 1.2 + Math.random() * 1.6, k: 0.7 + Math.random() * 0.6 });
  function size() {
    const r = Math.min(2, devicePixelRatio || 1); W = canvas.clientWidth; H = canvas.clientHeight; canvas.width = W * r; canvas.height = H * r; g.setTransform(r, 0, 0, r, 0, 0);
    list = Array.from({ length: Math.min(60, Math.round(W * H / 14000)) }, () => { const p = born({}); p.age = Math.random() * p.life; return p; });
  }
  function tick(now) {
    frame = 0; const s = state(); if (!s.wind || Motion.calm) return void g.clearRect(0, 0, W, H);
    frame = requestAnimationFrame(tick); if (now - last < 30) return;
    const dt = Math.min(0.1, (now - last) / 1000), a = (s.from + 180 - s.bearing) * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a), v = 40 + s.wind * 6, len = 12 + s.wind * 0.9; last = now;
    g.clearRect(0, 0, W, H); g.strokeStyle = color; g.lineWidth = 1.5; g.lineCap = 'round';
    for (const p of list) {
      p.age += dt; p.x += dx * v * p.k * dt; p.y += dy * v * p.k * dt;
      if (p.age > p.life || p.x < -len || p.y < -len || p.x > W + len || p.y > H + len) { born(p); continue; }
      g.globalAlpha = 0.6 * Math.sin(Math.PI * p.age / p.life); g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x - dx * len * p.k, p.y - dy * len * p.k); g.stroke();
    }
    g.globalAlpha = 1;
  }
  const update = () => { color = getComputedStyle(document.documentElement).getPropertyValue('--violet').trim(); if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } };
  new ResizeObserver(() => { size(); update(); }).observe(canvas);
  return { update };
}
