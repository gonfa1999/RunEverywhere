// Movimiento común a las páginas. Con «reducir movimiento» en el sistema, nada de esto se mueve y todo sale ya en su sitio.
const Motion = (() => {
  const mq = matchMedia('(prefers-reduced-motion:reduce)'), OUT = 'cubic-bezier(.22,.8,.3,1)';
  const play = (el, frames, ms, o = {}) => mq.matches || !el?.animate ? null : el.animate(frames, { duration: ms, easing: OUT, fill: 'backwards', ...o });
  const ease = f => f <= 0 ? 0 : f >= 1 ? 1 : f < 0.5 ? 2 * f * f : 1 - (2 - 2 * f) ** 2 / 2;
  /* Llama a fn la primera vez que el elemento se ve. Hasta entonces lleva la clase «unseen». */
  function seen(el, fn, threshold = 0.25) {
    if (mq.matches || !window.IntersectionObserver) return;
    el.classList.add('unseen');
    const io = new IntersectionObserver(e => { if (!e.at(-1).isIntersecting) return; io.disconnect(); el.classList.remove('unseen'); fn(el); }, { threshold }); io.observe(el);
  }
  /* Traza una línea SVG de principio a fin. */
  function draw(path, ms, delay = 0) {
    const m = path?.getScreenCTM?.(); if (!m) return;
    const L = Math.ceil(path.getTotalLength() * (getComputedStyle(path).vectorEffect === 'none' ? 1 : Math.hypot(m.a, m.b))) + 2;
    play(path, [{ strokeDasharray: `${L} ${L}`, strokeDashoffset: L }, { strokeDasharray: `${L} ${L}`, strokeDashoffset: 0 }], ms, { delay, easing: 'ease-in-out' });
  }
  const grow = (els, step = 60) => [...els].forEach((e, i) => play(e, [{ transform: 'scaleX(0)', transformOrigin: 'left' }, { transform: 'none', transformOrigin: 'left' }], 700, { delay: i * step }));
  return { play, ease, seen, draw, grow, get calm() { return mq.matches; } };
})();
