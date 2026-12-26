// Pone la misma versión en todos los archivos propios que cargan las páginas (app.js?v=…).
// Sin ella, tras publicar, el navegador puede mezclar una página nueva con un archivo antiguo de su caché.
// Uso: node version.js, antes de subir cambios en un .js o .css.
const fs = require('fs'), path = require('path');
const PAGES = ['index.html', 'carrera.html', 'sobre.html'];
const LOCAL = /(<(?:script src|link rel="stylesheet" href)=")([\w-]+\.(?:js|css))(?:\?v=\w+)?"/g;
const read = f => fs.readFileSync(path.join(__dirname, f), 'utf8').replace(/\r\n/g, '\n');

function stamped() {
  const pages = PAGES.map(f => [f, read(f)]);
  const files = [...new Set(pages.flatMap(([, html]) => [...html.matchAll(LOCAL)].map(m => m[2])))].sort();
  const v = require('crypto').createHash('sha256').update(files.map(read).join('\0')).digest('hex').slice(0, 10);
  return pages.map(([f, html]) => ({ file: f, html, next: html.replace(LOCAL, `$1$2?v=${v}"`) }));
}
if (require.main === module) for (const p of stamped()) if (p.html !== p.next) { fs.writeFileSync(path.join(__dirname, p.file), p.next); console.log('Actualizada', p.file); }
module.exports = stamped;
