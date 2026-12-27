/* Servidor mínimo para probar Manos al aire en tu propio computador: node servidor.js . 8123
   Solo responde a este equipo (127.0.0.1) y solo entrega archivos de la carpeta indicada. */
const http = require('http'), fs = require('fs'), path = require('path');
const raiz = path.resolve(process.argv[2] || '.'), puerto = +process.argv[3] || 8123;
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8' };
http.createServer((q, r) => {
  let ruta; try { ruta = decodeURIComponent(q.url.split('?')[0]); } catch { r.writeHead(400); return r.end('no'); }
  if (q.method !== 'GET' && q.method !== 'HEAD') { r.writeHead(405); return r.end('no'); }
  if (ruta.endsWith('/')) ruta += 'index.html';
  const f = path.resolve(raiz, '.' + path.posix.normalize('/' + ruta.replace(/\\/g, '/')));
  if (f !== raiz && !f.startsWith(raiz + path.sep)) { r.writeHead(403); return r.end('no'); } // nada fuera de la carpeta
  fs.readFile(f, (e, d) => {
    if (e) { r.writeHead(404); return r.end('no'); }
    r.writeHead(200, { 'Content-Type': tipos[path.extname(f).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }); r.end(q.method === 'HEAD' ? undefined : d);
  });
}).listen(puerto, '127.0.0.1', () => console.log('Listo: abre http://localhost:' + puerto));
