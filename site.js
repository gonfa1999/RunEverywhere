// Común a todas las páginas: idioma, tema claro u oscuro y menú superior. Se carga en <head> para que la página no parpadee.
const Site = (() => {
  const root = document.documentElement, get = k => { try { return localStorage.getItem(k); } catch { return null; } }, set = (k, v) => { try { localStorage.setItem(k, v); } catch { /* almacenamiento no disponible */ } };
  const sys = matchMedia('(prefers-color-scheme: dark)'), listeners = [];
  const saved = get('runeverywhere:lang');
  let lang = saved === 'es' || saved === 'en' ? saved : (navigator.language || 'es').toLowerCase().startsWith('es') ? 'es' : 'en';
  const theme = () => { const s = get('runeverywhere:theme'); return s === 'dark' || s === 'light' ? s : sys.matches ? 'dark' : 'light'; };
  const paint = () => { root.lang = lang; root.dataset.theme = theme(); };
  paint();

  const t = (key, vars) => { let s = I18N[lang][key] ?? I18N.es[key] ?? key; if (vars) for (const k in vars) s = s.replaceAll('{' + k + '}', vars[k]); return s; };
  const locale = () => lang === 'es' ? 'es-ES' : 'en-GB';
  const num = (v, d = 0) => v.toLocaleString(locale(), { minimumFractionDigits: d, maximumFractionDigits: d });

  /* Textos fijos: data-t para el contenido, data-t-<atributo> para placeholder, aria-label o title. */
  function translate() {
    document.querySelectorAll('[data-t]').forEach(e => e.textContent = t(e.dataset.t));
    for (const a of ['placeholder', 'aria-label']) document.querySelectorAll(`[data-t-${a}]`).forEach(e => e.setAttribute(a, t(e.getAttribute('data-t-' + a))));
    const page = document.body.dataset.page; document.title = t('title.' + page);
    document.querySelector('meta[name=description]')?.setAttribute('content', t('desc.' + page));
    const th = document.getElementById('theme'); if (th) { const dark = theme() === 'dark'; th.setAttribute('aria-label', t(dark ? 'nav.light' : 'nav.dark')); th.title = t(dark ? 'nav.light' : 'nav.dark'); }
    document.querySelectorAll('[data-setlang]').forEach(b => b.setAttribute('aria-pressed', b.dataset.setlang === lang));
  }
  const change = what => { paint(); translate(); listeners.forEach(f => f(what)); };
  const fade = f => document.startViewTransition && !Motion.calm ? document.startViewTransition(f) : f(); // funde lo de antes con lo de ahora
  sys.addEventListener('change', () => change('theme'));

  const LOGO = '<svg width="26" height="26" viewBox="0 0 32 32" aria-hidden="true"><path d="M7 25c0-9 18-5 18-13a6 6 0 0 0-12 0" fill="none" stroke="var(--orange)" stroke-width="5" stroke-linecap="round"/></svg>';
  const ICON = '<svg class="moon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg><svg class="sun" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M19 5l-1.4 1.4M6.4 17.6L5 19"/></g></svg>';
  function header() {
    const page = document.body.dataset.page, on = p => p === page ? ' aria-current="page"' : '';
    document.body.insertAdjacentHTML('afterbegin', `<header class="bar">
      <a class="logo" href="./"${on('home')}>${LOGO}RunEverywhere</a>
      <nav id="menu" data-t-aria-label="nav.menu">
        <a href="sobre.html"${on('about')} data-t="nav.about"></a><a href="carrera.html"${on('race')} data-t="nav.race"></a><button id="share" data-t="nav.share"></button>
        <span class="tools"><span class="langs"><button data-setlang="es" lang="es" aria-label="Español">ES</button><button data-setlang="en" lang="en" aria-label="English">EN</button></span><button id="theme">${ICON}</button></span>
        <input type="text" id="link" data-t-aria-label="share.link" readonly hidden>
      </nav>
      ${page === 'race' ? '<button class="go" id="go" data-t="nav.go"></button>' : '<a class="go" href="carrera.html?salida" data-t="nav.go"></a>'}
      <button id="burger" aria-expanded="false" aria-controls="menu" data-t-aria-label="nav.menu"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button>
    </header>`);
    const $ = id => document.getElementById(id), menu = open => { document.querySelector('.bar').classList.toggle('open', open); $('burger').setAttribute('aria-expanded', open); };
    $('burger').onclick = () => menu($('burger').getAttribute('aria-expanded') !== 'true');
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('burger').getAttribute('aria-expanded') === 'true') { menu(false); $('burger').focus(); } });
    document.addEventListener('pointerdown', e => { if (!e.target.closest('.bar')) menu(false); });
    $('theme').onclick = () => { set('runeverywhere:theme', theme() === 'dark' ? 'light' : 'dark'); fade(() => change('theme')); };
    document.querySelectorAll('[data-setlang]').forEach(b => b.onclick = () => { lang = b.dataset.setlang; set('runeverywhere:lang', lang); fade(() => change('lang')); });
    $('share').onclick = share;
    document.addEventListener('DOMContentLoaded', translate); translate();
  }
  /* La página de carrera sustituye shareUrl por el enlace de la carrera en pantalla. */
  const api = { shareUrl: () => new URL('./', location.href).href };
  async function share() {
    const url = api.shareUrl(), b = document.getElementById('share'), box = document.getElementById('link');
    if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({ title: document.title, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
    try { await navigator.clipboard.writeText(url); b.textContent = t('share.done'); Motion.play(b, [{ transform: 'translateY(8px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 260); setTimeout(() => b.textContent = t('nav.share'), 2500); }
    catch { box.value = url; box.hidden = false; box.select(); }
  }
  return Object.defineProperties(api, Object.getOwnPropertyDescriptors({ t, num, locale, header, translate, get lang() { return lang; }, get dark() { return theme() === 'dark'; }, onchange: f => listeners.push(f) })); // Object.assign congelaría lang y dark
})();
const t = Site.t;
