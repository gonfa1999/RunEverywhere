// Genera el pelotón a partir de una semilla: el mismo número, nivel y semilla dan siempre los mismos corredores.
// Los enlaces compartidos dependen de esto: si cambias el sorteo, los enlaces antiguos darán otros corredores.
(function (root) {
  const Sim = typeof require === 'function' ? require('./sim.js') : root.Sim;
  const MIN = 100, MAX = 500;
  const LEVELS = { mix: 'Popular y élite', pop: 'Popular (5:00 a 7:30)', club: 'Club (3:45 a 5:00)', elite: 'Élite (2:50 a 3:20)' };
  const FIRST = 'Lucía Mateo Carmen Hugo Aitana Leo Marta Nil Irene Pablo Noa Adrián Vera Iker Alba Bruno Sara Omar Elena Marcos Julia Diego Ainhoa Samuel Clara Joel Nora Raúl Inés Dani Olga Víctor Laia Rubén Paula Yago Celia Álex Rocío Unai'.split(' ');
  const LAST = 'Abad Beltrán Cano Durán Esteve Ferrer Gallego Herrero Ibarra Jurado Lozano Marín Navarro Ortega Pascual Quiroga Rivas Soler Torres Urrutia Vidal Zamora Bravo Cortés Delgado Fuentes Gil Iglesias Molina Nieto Prieto Romero Serra Vega'.split(' ');
  const STAM = ['low', 'mid', 'mid', 'high'];
  function make(n, level, seed) {
    const st = Object.keys(Sim.STRATS), out = [{ name: 'Tú', pace: 330, strategy: 'even', stamina: 'mid' }];
    for (let i = 1; i < n; i++) {
      const r = Sim.rng(seed + i * 104729 | 0), kind = r(), bell = (r() + r() + r()) / 3;
      const [a, b] = level === 'mix' ? (kind < 0.03 ? [170, 200] : kind < 0.08 ? [190, 245] : kind < 0.25 ? [225, 300] : [285, 450]) : { pop: [300, 450], club: [225, 300], elite: [170, 200] }[level];
      const pace = Math.round(a + (b - a) * bell);
      let strategy = st[r() * st.length | 0]; if (strategy === 'walk' && pace < 330) strategy = 'even';
      out.push({ name: FIRST[r() * FIRST.length | 0] + ' ' + LAST[r() * LAST.length | 0], pace, strategy, stamina: STAM[r() * 4 | 0] });
    }
    return out;
  }
  const Field = { make, MIN, MAX, LEVELS };
  if (typeof module !== 'undefined') module.exports = Field; else root.Field = Field;
})(typeof window !== 'undefined' ? window : globalThis);
