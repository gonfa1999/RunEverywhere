// Corredores especiales: atletas reales que corren según sus marcas personales, no según un ritmo y un fondo.
// marks: [metros, segundos]. Entre dos marcas se interpola; más allá de la más larga el ritmo cae con el exponente «end»,
// que es una estimación nuestra. tag: distancia por la que se le conoce. est: distancias que no son marcas oficiales.
(function (root) {
  const HALF = 21097.5, FULL = 42195, m = (min, s) => min * 60 + s, h = (hr, min, s) => hr * 3600 + min * 60 + s;
  const STARS = {
    bolt: { name: 'Usain Bolt', short: 'Bolt', tag: 100, end: 0.17, est: [800], marks: [[100, 9.58], [200, 19.19], [300, 30.97], [400, 45.28], [800, m(2, 5)]] }, // los 800 m son de un entrenamiento de 2021
    rudisha: { name: 'David Rudisha', short: 'Rudisha', tag: 800, end: 0.14, marks: [[400, 45.5], [600, m(1, 13.1)], [800, m(1, 40.91)], [1000, m(2, 19.43)]] },
    ingebrigtsen: { name: 'Jakob Ingebrigtsen', short: 'Ingebrigtsen', tag: 1500, end: 0.06, marks: [[800, m(1, 46.44)], [1500, m(3, 26.73)], [3000, m(7, 17.55)], [5000, m(12, 48.45)], [10000, m(27, 27)], [HALF, h(1, 3, 13)]] },
    kipyegon: { name: 'Faith Kipyegon', short: 'Kipyegon', tag: 1500, end: 0.07, marks: [[800, m(1, 57.68)], [1500, m(3, 48.68)], [3000, m(8, 7.04)], [5000, m(14, 5.2)]] },
    cheptegei: { name: 'Joshua Cheptegei', short: 'Cheptegei', tag: 10000, end: 0.06, marks: [[1500, m(3, 37.36)], [3000, m(7, 33.24)], [5000, m(12, 35.36)], [10000, m(26, 11)], [FULL, h(2, 4, 52)]] },
    bekele: { name: 'Kenenisa Bekele', short: 'Bekele', tag: 5000, end: 0.06, marks: [[1500, m(3, 32.35)], [3000, m(7, 25.79)], [5000, m(12, 37.35)], [10000, m(26, 17.53)], [HALF, h(1, 0, 22)], [FULL, h(2, 1, 41)]] },
    hassan: { name: 'Sifan Hassan', short: 'Hassan', tag: FULL, end: 0.06, marks: [[800, m(1, 56.81)], [1500, m(3, 51.95)], [5000, m(14, 13.42)], [10000, m(29, 6.82)], [HALF, h(1, 5, 15)], [FULL, h(2, 13, 44)]] },
    radcliffe: { name: 'Paula Radcliffe', short: 'Radcliffe', tag: FULL, end: 0.06, marks: [[800, m(2, 5.22)], [1500, m(4, 5.37)], [3000, m(8, 22.2)], [5000, m(14, 29.11)], [10000, m(30, 1.09)], [HALF, h(1, 5, 40)], [FULL, h(2, 15, 25)]] },
    kipchoge: { name: 'Eliud Kipchoge', short: 'Kipchoge', tag: FULL, end: 0.06, marks: [[1500, m(3, 33.2)], [3000, m(7, 27.66)], [5000, m(12, 46.53)], [10000, m(26, 49.02)], [HALF, m(59, 25)], [FULL, h(2, 1, 9)]] },
    sawe: { name: 'Sabastian Sawe', short: 'Sawe', tag: FULL, end: 0.06, marks: [[10000, m(26, 49)], [HALF, m(58, 5)], [FULL, h(1, 59, 30)]] },
  };
  const get = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(STARS, id) ? STARS[id] : null;
  // Tiempo que haría en llano en su mejor día, en segundos.
  function time(id, d) {
    const { marks: a, end } = STARS[id], z = a[a.length - 1];
    if (d >= z[0]) return z[1] * Math.pow(d / z[0], 1 + end);
    if (d <= a[0][0]) return a[0][1] * Math.pow(d / a[0][0], 1.05);
    const i = a.findIndex(x => x[0] > d), [d0, t0] = a[i - 1], [d1, t1] = a[i];
    return t0 * Math.pow(t1 / t0, Math.log(d / d0) / Math.log(d1 / d0));
  }
  const runner = (id, strategy = 'even') => ({ name: STARS[id].name, pace: Math.round(time(id, 10000) / 10), strategy, stamina: 'mid', star: id });
  const Stars = { STARS, HALF, FULL, get, time, runner };
  if (typeof module !== 'undefined') module.exports = Stars; else root.Stars = Stars;
})(typeof window !== 'undefined' ? window : globalThis);
