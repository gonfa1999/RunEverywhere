// Calor, viento y avituallamientos. No toca la página. Con el día de referencia no cambia nada en el modelo.
(function (root) {
  // Día de referencia: fresco, sin viento y con agua cada 5 km. Es lo que ya suponen los ritmos de los corredores.
  const REF = { temp: 10, hum: 50, wind: 0, from: 0, aid: 5 };
  const AIDS = [0, 2.5, 5, 10], KG = 70, SIP = 0.2; // corredor de 70 kg que bebe 200 ml en cada puesto
  const isRef = w => !w || (w.temp === REF.temp && w.hum === REF.hum && !w.wind && w.aid === REF.aid);
  function clean(o) {
    const n = (k, lo, hi) => Number.isFinite(o?.[k]) ? Math.max(lo, Math.min(hi, Math.round(o[k]))) : REF[k];
    return { temp: n('temp', 0, 40), hum: n('hum', 10, 100), wind: n('wind', 0, 60), from: n('from', 0, 359), aid: AIDS.includes(o?.aid) ? o.aid : REF.aid };
  }
  // Índice WBGT simplificado de la oficina meteorológica australiana: junta temperatura y humedad, con sol moderado.
  const wbgt = (T, h) => 0.567 * T + 0.393 * h / 100 * 6.105 * Math.exp(17.27 * T / (237.7 + T)) + 3.94;
  // Velocidad que quita el calor. Crece con el tiempo en carrera: por eso castiga más a los lentos (Ely 2007, El Helou 2012).
  function heatLoss(w, seconds) { const x = Math.max(0, wbgt(w.temp, w.hum) - 12.1); return Math.min(0.3, 0.0007 * (x + x * x / 20) * Math.max(0.5, Math.min(6, seconds / 3600))); }
  // Sudor en l/h, ajustado a las tablas de Montain y Cheuvront para 18 y 28 °C (guía del ACSM, 2007).
  const sweat = (w, v) => Math.max(0.2, 0.092 * v * 3.6 - 0.13 + 0.0105 * (w.temp - 18));
  // Perder más del 2 % del peso frena si hace calor; en frío apenas se nota (Kenefick).
  const dryLoss = (w, pct) => Math.min(0.25, 0.02 * Math.max(0, pct - 2) * Math.max(0, Math.min(1.3, (w.temp - 10) / 17)));
  // Con menos puestos hay menos hidratos: se nota pasada la hora y media.
  const fuelLoss = (w, seconds) => w.aid ? Math.min(0.06, 0.015 * (1 - Math.min(1, REF.aid / w.aid)) * Math.max(0, seconds / 3600 - 1.5)) : Math.min(0.06, 0.015 * Math.max(0, seconds / 3600 - 1.5));
  /* Resistencia del aire: un 6,13 % más de gasto por cada 1 % del peso que empuja en contra (da Silva y otros, 2022).
     wind en km/h como en los partes, medido a 10 m; a la altura del corredor llega más o menos la mitad. head: [este, norte] del tramo. */
  const DRAG = 0.00248;
  function windCost(w, v, head) {
    if (!w.wind || !head) return 1;
    const s = w.wind / 3.6 / 2, a = w.from * Math.PI / 180, we = -Math.sin(a) * s, wn = -Math.cos(a) * s, along = we * head[0] + wn * head[1];
    const rel = v - along, side2 = Math.max(0, s * s - along * along), f = Math.sqrt(rel * rel + side2) * rel;
    return Math.max(0.85, (1 + DRAG * (f < 0 ? f / 2 : f)) / (1 + DRAG * v * v));
  }
  const Weather = { REF, AIDS, KG, SIP, isRef, clean, wbgt, heatLoss, sweat, dryLoss, fuelLoss, windCost };
  if (typeof module !== 'undefined') module.exports = Weather; else root.Weather = Weather;
})(typeof window !== 'undefined' ? window : globalThis);
