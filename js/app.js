/* app.js: junta todo. Dibuja la escena, recibe manos, mouse, dedos y teclado,
   y maneja la música, la guía y la grabación. */
{
  'use strict';
  const $ = s => document.querySelector(s), { COLORES, TINTA, HUESO } = Mesas, IDS = Motor.IDS, est = Motor.est, mez = Motor.mez;
  const entre = (x, a, b) => x < a ? a : x > b ? b : x, mod = (a, b) => ((a % b) + b) % b, TAU = Math.PI * 2;
  const quieto = matchMedia('(prefers-reduced-motion:reduce)');
  const coma = (x, d) => x.toFixed(d).replace('.', ','), reloj = s => Math.floor(Math.max(0, s) / 60) + ':' + String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0');

  let enEstudio = false, estudioListo = false, parado = false, recuperando = Promise.resolve(); // en qué modalidad está la página

  /* ---------- lo que se recuerda entre visitas ---------- */
  /* nombre anterior de la app: se conserva para no perder los ajustes */ const CLAVE = 'manos-al-aire:1'; let memo = {}; try { memo = JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch (_) {}
  const recordar = o => { Object.assign(memo, o); try { localStorage.setItem(CLAVE, JSON.stringify(memo)); } catch (_) {} };
  Object.assign(Manos.cfg, memo.manos || {}); let vista = memo.vista || 'color', cuantizar = memo.cuantizar !== false, tono = memo.tono !== false;

  /* ---------- música ---------- */
  const temas = Temas.TEMAS.map(t => ({ ...t, color: COLORES[t.color], largo: 0, onda: null, hot: null }));
  function siguienteColor() { const usados = temas.slice(-5).map(t => t.color); return COLORES.find((c, i) => i < 7 && !usados.includes(c)) || COLORES[temas.length % 7]; }
  const claveDe = f => f.name + '|' + f.size + '|' + f.lastModified, nuevoId = () => 'u' + Math.random().toString(36).slice(2), porFecha = (a, b) => (b.fecha || 0) - (a.fecha || 0), suelta = t => !!t.lote && !t.guardado; // suelta: se ve en la lista, pero todavía no está guardada
  /* primero lo que trajiste de Audius en esta visita; después las propias, con las últimas arriba; las de tu carpeta que no has guardado, y al final las incluidas */
  const enOrden = () => { const p = temas.filter(t => t.archivo).sort(porFecha), m = p.filter(t => !t.audius); return [...p.filter(t => t.audius), ...m.filter(t => !suelta(t)), ...m.filter(suelta), ...temas.filter(t => !t.archivo)]; };
  /* recuerda una canción propia en este navegador, con su ritmo y sus marcas ya corregidas. Las copias van de a una */
  let avisoCupo = false, fila1 = Promise.resolve();
  const enFila = f => (fila1 = fila1.then(f).catch(() => {})), guardarTema = t => enFila(() => guardarUna(t));
  async function guardarUna(t) {
    if (!t || !t.archivo || t.fuera || t.audius) return; /* lo de Audius no se guarda: dura mientras la página esté abierta */ if (!t.guardado && await Memoria.espacio() < t.archivo.size * 1.2) return faltaCupo(); if (t.lote && !t.guardado) t.fecha = Date.now();
    const de = [...sp.fijos].find(x => x[1] === t), ok = await Memoria.guardar({ clave: t.clave, nombre: t.nombre, estilo: t.estilo, bpm: t.bpm, ini: t.ini || 0, largo: t.largo, sr: t.sr || 0, onda: t.onda, golpes: t.golpes || null, gan: t.gan || 0, bajo: t.bajo || 0, seguro: t.seguro === undefined ? 1 : t.seguro, mapa: t.mapa || null, nota: t.nota === undefined ? null : t.nota, notaFija: !!t.notaFija, hot: t.hot, claves: t.claves || null, color: t.color, uri: de ? de[0] : '', va: t.va || 0, fijo: !!t.fijo, exacto: t.exacto || 0, proyecto: t.proyecto || '', fecha: t.fecha }, t.guardado ? null : t.archivo);
    if (t.fuera) Memoria.quitar(t.clave); else if (ok) { const era = suelta(t); t.guardado = true; t.lote = false; if (era) pintarLista(); } else if (!t.guardado) faltaCupo();
  }
  function faltaCupo(son) { if (avisoCupo) return; avisoCupo = true; decir(son ? 'Puedes usar este sonido, pero aquí no se pudo guardar para la próxima vez.' : 'Puedes mezclar esta canción, pero aquí no se pudo guardar para la próxima vez.', 6); }
  function quitarTema(t) {
    const i = temas.indexOf(t); if (i < 0) return; const enAuto = colaAuto().includes(t); temas.splice(i, 1); t.fuera = true; if (enAuto) guardarAuto(colaAuto().filter(x => x !== t)); else if (Auto.on) Auto.lista(Auto.E.cola.filter(x => x !== t)); for (const [u, x] of [...sp.fijos]) if (x === t) sp.fijos.delete(u); if (t.guardado) Memoria.quitar(t.clave); masDe = null;
    trasQuitar('#lista', () => { cruzar(); pintarLista(); pintarSp(); }); decir(t.audius ? '“' + t.nombre + '” ya no está en tu lista. Puedes volver a buscarla en Audius.' : '“' + t.nombre + '” ya no está en tu música. El archivo original sigue en tu equipo.', 5); if (t.audius) pintarAd();
  }
  /* al sacar una fila, el foco del teclado pasa a la que queda en su lugar */
  function trasQuitar(lista, pintar) { const ul = $(lista), a = document.activeElement, li = a && ul.contains(a) && a.closest('li'), k = li ? [...ul.children].indexOf(li) : -1; pintar(); if (k < 0) return; const q = [...ul.children].slice(Math.min(k, ul.children.length - 1)).concat([...ul.children]).map(x => x.querySelector('[data-k$=m]')).find(Boolean); if (q) q.focus({ preventScroll: true }); }
  /* mide de a una las canciones propias que faltan, cuando el equipo tiene un respiro: así ves su tempo y si calzan antes de cargarlas */
  let midiendo = false;
  async function medirPropias() {
    if (midiendo) return; midiendo = true; const saltar = new Set();
    for (;;) {
      const l = enOrden().filter(t => t.archivo && !t.lote && !saltar.has(t)), t = l.find(t => !t.onda) || l.find(t => t.vieja); if (!t) break; // primero las que no tienen nada
      while (IDS.some(i => est[i].cargando) || document.hidden || (enEstudio && estudioSuena()) || (IDS.some(i => est[i].girando) && (calidad < 1 || medio))) await new Promise(s => setTimeout(s, 1500));
      if (t.onda && !t.vieja || t.fuera) continue; saltar.add(t); t.midiendo = true; pintarLista(); try { await Motor.estudiar(t); guardarTema(t); } catch (_) { /* si no se puede abrir, se avisa al cargarla */ } t.midiendo = false; pintarLista(); await new Promise(s => setTimeout(s, 300));
    }
    midiendo = false;
  }
  async function recuperar() {
    const l = await Memoria.todas(), ya = new Set([...temas, ...sonidos].map(t => t.clave));
    for (const c of l) {
      if (ya.has(c.clave)) continue; if (c.tipo === 'sonido') { sonidos.push({ ...c, guardado: true }); continue; }
      const { uri, ...x } = c, t = { ...x, id: nuevoId(), tono: '', guardado: true }; t.vieja = t.va !== Motor.MEDIDA; /* se mide de nuevo sola, y mientras tanto sirve lo que ya se sabía */ temas.push(t); if (uri) sp.fijos.set(uri, t);
    }
    recuperadas = true; if (l.length) { cruzar(); pintarLista(); pintarSonidos(); pintarSp(); setTimeout(medirPropias, 4000); }
  }

  /* ---------- lo que metes: canciones, sonidos, un ZIP o una carpeta ---------- */
  const plural = (n, uno, varios) => n + ' ' + (n === 1 ? uno : varios), cuales = (c, s) => [c && plural(c, 'canción', 'canciones'), s && plural(s, 'sonido', 'sonidos')].filter(Boolean).join(' y ');
  /* Todo pasa por aquí. op.carpeta: viene de esa carpeta, así que se muestra y se guarda lo que uses. op.llega: apareció solo en la carpeta que se está mirando.
     op.pad y op.plato: lo soltaste justo ahí. op.mudo: lo pidió la ventana del pad. Devuelve las canciones y sonidos que entraron */
  async function entrar(archivos, op = {}) {
    const todos = [...archivos], zips = todos.filter(Biblioteca.esZip), l = todos.filter(f => !Biblioteca.esZip(f) && (op.carpeta ? Biblioteca.esAudio(f) : Biblioteca.sirve(f))); let roto = '';
    if (!op.carpeta) for (const z of zips) { decir('Abriendo “' + z.name + '”…', 0); try { l.push(...await Biblioteca.abrirZip(z)); } catch (x) { roto = /contraseña/.test(x.message) ? 'Ese ZIP tiene contraseña. Ábrelo en tu equipo y suelta aquí los archivos.' : 'No pude abrir ese ZIP. Ábrelo en tu equipo y suelta aquí los archivos.'; } }
    if (!l.length) { if (!op.mudo) decir(roto || (op.vivo ? 'En “' + op.carpeta + '” todavía no hay música. Lo que bajes desde ahora se guarda solo.' : op.carpeta ? 'En esa carpeta no encontré música que pueda abrir. Prueba con otra.' : zips.length ? 'Ese ZIP no trae canciones ni sonidos.' : 'Ese archivo no parece ser música. Prueba con un MP3, WAV o M4A.'), 6); return []; }
    const dur = op.seg ? new Map(l.map(f => [f, op.seg])) : await Biblioteca.largos(l, l.length > 80 ? (n, t) => { if (n % 25 === 0) decir('Revisando ' + n + ' de ' + t, 0); } : null), corto = f => op.como ? op.como === 'sonido' : dur.get(f) <= Biblioteca.TOPE, cortos = l.filter(corto), largos = l.filter(f => !corto(f));
    const c = largos.length ? await agregar(largos, op) : { nuevos: [], todos: [] }, s = cortos.length ? await agregarSonidos(cortos, op, dur) : { nuevos: [], todos: [], pads: [] };
    if (!op.mudo) contarEntrada(c, s, op); return [...c.todos, ...s.todos];
  }
  const sinPanel = () => !$('#musica').offsetWidth; // en el teléfono el panel está siempre a la vista
  function contarEntrada(c, s, op) {
    const nc = c.nuevos.length, ns = s.nuevos.length, n = nc + ns, uno = n === 1 ? [...c.nuevos, ...s.nuevos][0] : null, pads = s.pads || [], enPads = mesa.id === 'pads', verlos = { boton: 'Ver', hacer: () => { mostrarMusica(ns && !nc ? 'son' : 'mias'); abrir('musica', true); } }; if (n && $('#p-sp').hidden && !op.llega) mostrarMusica(ns && !nc ? 'son' : 'mias'); // lo que llega solo no te cambia de pestaña
    if (op.carpeta) {
      const hay = c.todos.length, sue = s.todos.length, m = sp.canciones.filter(x => x.tema).length; let t = 'En “' + op.carpeta + '” hay ' + cuales(hay, sue) + '.' + (op.vivo ? ' Lo que bajes desde ahora se guarda solo.' : '');
      if (sp.canciones.length && !op.vivo) t += ' ' + (m ? m + ' de tu lista de Spotify ya se ' + (m > 1 ? 'pueden' : 'puede') + ' mezclar.' : 'Ninguna es de tu lista de Spotify.'); decir(t, 8, sinPanel() ? verlos : {}); return;
    }
    if (!n) { const v = [...c.todos, ...s.todos]; decir(v.length === 1 ? '“' + v[0].nombre + '” ya estaba en tu música.' : 'Eso ya estaba en tu música.', 4); return; }
    const y = pads.map(k => k + 1).join(', ').replace(/, (\d+)$/, ' y $1'), lugar = pads.length === 1 ? ' en el pad ' + y : pads.length ? ' en los pads ' + y : '', aPads = { boton: 'Ir a los pads', hacer: () => { X.elegirBanco('cortes'); elegirMesa('pads'); } };
    if (uno && ns) { const hecho = op.llega ? 'Llegó “' + uno.nombre + '” y quedó guardado' : '“' + uno.nombre + '” quedó guardado'; decir(hecho + (lugar || (s.llenos ? '. Tus 16 pads están ocupados' : ' en Sonidos')) + (lugar && enPads ? '. Tócalo para que suene.' : '.'), 7, s.antes ? { boton: 'Deshacer', hacer: () => { ponerCorte(s.antes, true); callar(); } } : lugar && !enPads ? aPads : !lugar && sinPanel() ? verlos : {}); return; }
    if (uno) { decir(op.llega ? 'Llegó “' + uno.nombre + '” y quedó en tu música.' : '“' + uno.nombre + '” quedó en tu música.', 5, op.llega && sinPanel() ? verlos : {}); return; }
    const g = ns ? 'guardados' : 'guardadas'; decir((op.llega ? 'Llegaron ' + cuales(nc, ns) + ' y quedaron ' + g : cuales(nc, ns) + ' ' + g) + (lugar ? '. ' + (nc ? 'Los sonidos están' : 'Están') + lugar : '') + '.', 7, lugar && !enPads ? aPads : sinPanel() ? verlos : {});
  }
  /* suma canciones. op.para: es el archivo de esa canción de Spotify */
  async function agregar(l, op = {}) {
    if (op.carpeta) l = [...l].sort((a, b) => (a.webkitRelativePath || a.name).localeCompare(b.webkitRelativePath || b.name, 'es', { numeric: true }));
    const ya = new Map(), nuevos = [], todos = []; for (const t of temas) if (t.archivo) { ya.set(t.clave, t); ya.set(Biblioteca.gemela(t.archivo), t); }
    for (const f of l) {
      const k = claveDe(f), g = Biblioteca.gemela(f), v = ya.get(k) || (!op.proyecto && ya.get(g)); if (v) { if (!todos.includes(v)) todos.push(v); if (suelta(v) && !op.carpeta) { guardarTema(v); nuevos.push(v); } continue; }
      const n = { id: nuevoId(), nombre: op.nombre || Parejas.bonito(f.name.replace(/\s*\(\d{1,2}\)(\.[^.]+)$/, '$1')), estilo: op.exacto ? 'Hecha en el Estudio' : 'Tu música', bpm: op.exacto || 0, ...(op.exacto ? { exacto: op.exacto, fijo: true, proyecto: op.proyecto } : {}), ...(op.nota >= 0 ? { nota: op.nota, notaFija: true } : {}), tono: '', color: op.color || siguienteColor(), clave: k, fecha: op.carpeta ? f.lastModified : Date.now() + nuevos.length, archivo: f, largo: 0, onda: null, hot: null, lote: !!op.carpeta, carpeta: op.carpeta || '' }; ya.set(k, n); ya.set(g, n); temas.push(n); nuevos.push(n); todos.push(n);
    }
    const primera = todos[0]; if (op.para) { sp.fijos.set(op.para.uri, primera); op.para.tema = primera; } pintarLista(); pintarSp();
    const quieto = i => !est[i].girando && !est[i].cargando, libre = op.plato ? (quieto(op.plato) ? op.plato : null) : !op.para && !op.carpeta && !op.llega && !op.mudo && op.pad === undefined && !sp.abierto && IDS.find(quieto); if (libre) cargar(libre, primera);
    if (op.para) decir('“' + op.para.nombre + '” ya se puede mezclar.', 4);
    for (let i = 0; i < nuevos.length; i += 24) { // el título y el artista vienen dentro del archivo o en su nombre
      await Promise.all(nuevos.slice(i, i + 24).map(async t => { if (t.claves) return; const e = await Parejas.etiquetas(t.archivo); t.claves = Parejas.claves(t.archivo.name, e); if (e) { t.nombre = e.t; if (e.a) t.estilo = e.a; } }));
      if (nuevos.length > 150) decir('Reconociendo tu música: ' + Math.min(i + 24, nuevos.length) + ' de ' + nuevos.length, 3);
    }
    cruzar(); pintarLista(); pintarSp();
    if (op.para) guardarTema(primera); else if (!op.carpeta) { nuevos.forEach(guardarTema); medirPropias(); } // lo de una carpeta se guarda recién cuando lo usas o lo pides
    if (op.pad !== undefined && primera) cortar(op.pad, primera); return { nuevos, todos };
  }

  /* ---------- sonidos: lo corto que metes, para los pads ---------- */
  const sonidos = []; // { tipo: 'sonido', clave, gemela, nombre, color, archivo, dur, ritmo: si es un loop, visto: ya se abrió una vez, fecha }
  const misSonidos = () => { const l = [...sonidos].sort(porFecha); return [...l.filter(s => !suelta(s)), ...l.filter(suelta)]; }, padDe = s => X.cortes.findIndex(c => c && c.sonido === s.clave), padLibre = () => X.cortes.findIndex(c => !c);
  const guardarSonido = s => enFila(async () => {
    if (s.fuera) return; if (!s.guardado && await Memoria.espacio() < s.archivo.size * 1.2) return faltaCupo(true); if (suelta(s)) s.fecha = Date.now();
    const { archivo, guardado, lote, carpeta, ...datos } = s, ok = await Memoria.guardar(datos, guardado ? null : archivo); if (s.fuera) Memoria.quitar(s.clave); else if (ok) { const era = suelta(s); s.guardado = true; s.lote = false; if (era) pintarSonidos(); } else if (!s.guardado) faltaCupo(true);
  });
  /* lo abre entero; la primera vez además mira si es un loop, para que siga el ritmo */
  async function abrirSonido(s) { const son = await Motor.abrirSonido(s.archivo); if (!s.visto) { s.visto = true; s.dur = son.L.length / son.sr; s.ritmo = Biblioteca.ritmoDe(s.archivo.name, son); if (s.guardado) guardarSonido(s); } return son; }
  async function sonidoAPad(s, k, mudo) {
    if (k === undefined) k = padLibre(); if (k < 0) { if (!mudo) decir('Tus 16 pads están ocupados. En la mesa Pads, toca Cambiar para liberar uno.', 6); return -1; }
    try { const son = await abrirSonido(s), r = s.ritmo, [a, b] = r ? [r.a, r.b] : Biblioteca.bordes(son); if (!s.guardado) guardarSonido(s); await ponerCorte({ ...Biblioteca.preparar(son, { a, b, bucle: !!r, ritmo: r }), i: k, nombre: Cortador.corto(s.nombre), cancion: s.nombre, clave: s.clave, sonido: s.clave, color: s.color, fecha: Date.now() }, mudo); pintarSonidos(); return k; }
    catch (_) { if (!mudo) decir('No pude abrir “' + s.nombre + '”. Prueba con otro archivo.', 5); return -1; }
  }
  async function agregarSonidos(l, op, dur) {
    const nuevos = [], todos = [], pads = []; let antes = null, llenos = false;
    for (const f of l) {
      const k = claveDe(f), g = Biblioteca.gemela(f), v = sonidos.find(s => s.clave === k || (!op.proyecto && !op.nuevo && s.gemela === g)); if (v) { if (!todos.includes(v)) todos.push(v); if (suelta(v) && !op.carpeta) nuevos.push(v); continue; }
      const s = { tipo: 'sonido', clave: k, gemela: g, nombre: op.nombre || Biblioteca.nombreDe(f.name), color: op.color || COLORES[sonidos.length % 7], proyecto: op.proyecto || '', archivo: f, dur: dur.get(f), ritmo: op.ritmo || null, visto: !!op.ritmo, fecha: op.carpeta ? f.lastModified : Date.now() + nuevos.length, guardado: false, lote: !!op.carpeta, carpeta: op.carpeta || '' }; sonidos.push(s); nuevos.push(s); todos.push(s);
    }
    pintarSonidos(); if (op.carpeta) return { nuevos, todos, pads };
    // si son pocos quedan altiro en los pads; si son muchos, solo guardados, para no llenarlos sin que lo pidas
    if (op.pad !== undefined) { antes = X.cortes[op.pad]; if (await sonidoAPad(todos[0], op.pad, true) >= 0) pads.push(op.pad); else antes = null; } else if (!op.mudo && nuevos.length <= 4) for (const s of nuevos) { if (padDe(s) >= 0) continue; const k = await sonidoAPad(s, undefined, true); if (k >= 0) pads.push(k); else if (padLibre() < 0) llenos = true; }
    nuevos.forEach(guardarSonido); pintarSonidos(); return { nuevos, todos, pads, antes, llenos };
  }
  function quitarSonido(s) {
    const i = sonidos.indexOf(s); if (i < 0) return; sonidos.splice(i, 1); s.fuera = true; if (s.guardado) Memoria.quitar(s.clave); if (sonando === s.clave) escucharSonido(s); masDe = null; const p = X.cortes.map((c, k) => c && c.sonido === s.clave ? k : -1).filter(k => k >= 0); p.forEach(vaciarPad); if (p.length) rehacerPads();
    trasQuitar('#sonidos', pintarSonidos); decir('“' + s.nombre + '” ya no está guardado' + (p.length ? ' y el pad ' + (p[0] + 1) + ' quedó vacío' : '') + '. El archivo original sigue en tu equipo.', 5);
  }
  /* escuchar uno desde la lista: el mismo botón lo para */
  let sonando = null;
  async function escucharSonido(s) {
    Motor.callar(); if (sonando === s.clave) { sonando = null; pintarSonidos(); return; } sonando = s.clave; pintarSonidos();
    try { const son = await abrirSonido(s); if (sonando !== s.clave) return; const [a, b] = s.ritmo ? [s.ritmo.a, s.ritmo.b] : Biblioteca.bordes(son); await Motor.escuchar(Biblioteca.preparar(son, { a, b }), () => { if (sonando === s.clave) { sonando = null; pintarSonidos(); } }); pintarSonidos(); if (sonando !== s.clave) Motor.callar(); }
    catch (_) { sonando = null; pintarSonidos(); decir('No pude abrir “' + s.nombre + '”. Prueba con otro archivo.', 5); }
  }
  /* si la mesa se equivocó: una canción muy corta puede ser un sonido, y al revés */
  function pasarASonido(t) { const id = IDS.find(i => est[i].pista === t); if (id) { decir('Está puesta en el plato ' + id + '. Cambia el tema de ese plato y prueba de nuevo.', 5); return; } temas.splice(temas.indexOf(t), 1); t.fuera = true; if (Auto.on) Auto.lista(Auto.E.cola.filter(x => x !== t)); masDe = null; const s = { tipo: 'sonido', clave: t.clave, gemela: Biblioteca.gemela(t.archivo), nombre: t.nombre, color: t.color, archivo: t.archivo, dur: t.largo ? t.largo / t.sr : t.seg || 0, ritmo: null, visto: false, fecha: Date.now(), guardado: false, lote: false }; sonidos.push(s); enFila(async () => { await Memoria.quitar(t.clave); }); guardarSonido(s); cruzar(); pintarLista(); mostrarMusica('son'); pintarSonidos(); decir('“' + s.nombre + '” pasó a Sonidos.', 4); }
  function pasarACancion(s) { sonidos.splice(sonidos.indexOf(s), 1); s.fuera = true; masDe = null; const t = { id: nuevoId(), nombre: s.nombre, estilo: 'Tu música', bpm: 0, tono: '', color: s.color, clave: s.clave, fecha: Date.now(), archivo: s.archivo, largo: 0, onda: null, hot: null, claves: Parejas.claves(s.archivo.name, null) }; temas.push(t); enFila(async () => { await Memoria.quitar(s.clave); }); guardarTema(t); medirPropias(); cruzar(); pintarSonidos(); mostrarMusica('mias'); pintarLista(); decir('“' + t.nombre + '” pasó a Canciones.', 4); }

  /* ---------- tu carpeta de descargas ---------- */
  /* El navegador deja seguir una carpeta solo si la arrastras, y solo mientras la página siga abierta */
  const miradas = []; let tMirar = 0, mirando = false;
  async function mirar(raices) {
    for (const r of raices) {
      const m = Biblioteca.seguir(r); let l; decir('Leyendo “' + r.name + '”…', 0); try { l = await m.leer(true); } catch (_) { decir('No pude leer esa carpeta. Prueba arrastrándola de nuevo.', 6); continue; }
      const v = miradas.findIndex(x => x.nombre === r.name); if (v >= 0) miradas.splice(v, 1); miradas.push(m); pintarMirando(); await entrar(l, { carpeta: r.name, vivo: true });
    }
    clearTimeout(tMirar); if (miradas.length) tMirar = setTimeout(revisarCarpetas, 3000);
  }
  async function revisarCarpetas() {
    if (mirando) return; mirando = true; clearTimeout(tMirar); const t0 = performance.now();
    for (const m of [...miradas]) {
      try {
        const l = await m.leer(), z = l.filter(Biblioteca.esZip), f = l.filter(x => !Biblioteca.esZip(x)); m.falla = 0; if (f.length) await entrar(f, { llega: true });
        for (const x of z) { const n = await Biblioteca.contarZip(x).catch(() => 0); if (n) decir('Bajaste “' + x.name + '”, que trae ' + plural(n, 'audio', 'audios') + '.', 14, { boton: n > 1 ? 'Guardarlos' : 'Guardarlo', hacer: () => entrar([x]) }); }
      } catch (_) { m.falla = (m.falla || 0) + 1; if (m.falla > 2) { miradas.splice(miradas.indexOf(m), 1); pintarMirando(); } } // la carpeta ya no está
    }
    mirando = false; if (miradas.length) tMirar = setTimeout(revisarCarpetas, Math.max(document.hidden ? 8000 : 2500, (performance.now() - t0) * 20));
  }
  addEventListener('visibilitychange', () => { if (!document.hidden && miradas.length) revisarCarpetas(); }); // al volver de bajar algo en otra pestaña
  function pintarMirando() { const d = $('#mirando'); d.hidden = !miradas.length; if (miradas.length) $('#mirando-t').textContent = 'Mirando ' + miradas.map(m => '“' + m.nombre + '”').join(' y ') + '. Lo que bajes mientras esta página esté abierta se guarda solo.'; }

  /* lo que se suelta: archivos sueltos o carpetas */
  function alSoltar(dt, donde) {
    const ent = [...(dt.items || [])].map(i => i.webkitGetAsEntry && i.webkitGetAsEntry()).filter(Boolean), dirs = ent.filter(e => e.isDirectory), sueltos = [...dt.files].filter((f, i) => !(ent[i] && ent[i].isDirectory));
    if (dirs.length) return mirar(dirs).then(() => sueltos.length ? entrar(sueltos) : null); if (sueltos.length) return entrar(sueltos, donde || {}); decir('Suelta el archivo ya descargado, no el enlace.', 5);
  }
  /* en los ratos libres se prepara el tema que sigue, para el plato que está callado */
  if (!(navigator.deviceMemory < 4)) setInterval(() => { if (document.hidden || enEstudio || Auto.on || !$('#inicio').hidden || !Motor.rej.lista || Motor.grabando()) return; const id = ['B', 'A'].find(i => !suena(i)); if (id) Motor.adelantar(X.candidato(id).t); }, 2500);
  /* cola: de qué lista salió, para que "Otro tema" siga por la misma */
  function cargar(id, t, cola) { if (Motor.grabando() && noGraba(t)) { decir('Mientras grabas no se puede usar “' + t.nombre + '”: su artista no permite copias.', 7); return; } if (Auto.on && ['suena', 'mezcla'].includes(Auto.E.etapa)) { if (Auto.pedir(t)) decir('“' + t.nombre + '” entra después de esta.', 4); else decir('“' + t.nombre + '” ya está sonando.', 4); return; } if (est[id].girando && mez[id].vol > 0.05 && !est[id].previa) { decir('Pausa el plato ' + id + ' antes de cambiar el tema.', 4); return; } S.p[id].v = 0; S.p[id].cola = cola || ''; Motor.cargar(id, t); }

  /* ---------- la mezcla automática ----------
     Mueve los mismos controles de la mesa. Aquí se le cuenta qué tienes tomado tú, para que no te lo quite */
  Auto.preparar({ suelto: () => !tono, est, mez, orden: Motor.orden, poner(k, id, v, op) { Motor.poner(k, id, v, op); movidos.set(id ? id + '.' + k : k, performance.now()); }, fase: Motor.fase, sr: () => Motor.sr, ahora: () => Motor.ctx ? Motor.ctx.currentTime : 0, tempo(id, v) { est[id].tempo = v; Motor.orden(id, { o: 'tempo', v }); movidos.set(id + '.tempo', performance.now()); },
    cargar(id, t) { S.p[id].v = 0; S.p[id].cola = ''; Motor.cargar(id, t); }, tomado(k, id) { const c = id ? id + '.' + k : k; for (const p of punt.values()) if (p.toma && p.toma.c.id === c) return true; return false; }, cambio: () => { pintarAuto(); pintarListaAuto(); } });
  /* a una canción tocada por gente se le va corriendo el pulso: la rejilla de su plato la sigue, compás por compás, y así la sincronía no se pierde */
  const compas = { A: '', B: '' }; function seguirPulso() {
    for (const id of IDS) { const e = est[id], t = e.pista; if (!t || !t.mapa || e.cargando) continue; const c = Math.floor(Auto.barraEn(t, Motor.posicion(id)) + 0.01), k = t.id + ' ' + c; if (compas[id] === k) continue; compas[id] = k; e.ini = Auto.posDe(t, c + 0.5) - (c + 0.5) * t.sr * 240 / t.bpm; Motor.orden(id, { o: 'rejilla', ...Auto.rejillaEn(t, c - 1, c + 3) }); }
  }
  Motor.en('latido', () => { seguirPulso(); Auto.paso(); }); Motor.en('toca', m => Auto.toco(m.k, m.id));
  const movidos = new Map(); // qué está moviendo la mesa sola, para marcarlo
  /* la lista que armaste se recuerda por nombre: las canciones propias tardan un poco en aparecer */
  let autoIds = memo.auto && memo.auto.l || [], recuperadas = false; Auto.corta = !!(memo.auto && memo.auto.corta); const idAuto = t => t.archivo ? t.clave : t.id, colaAuto = () => autoIds.map(k => temas.find(t => idAuto(t) === k)).filter(Boolean);
  function guardarAuto(l) { const faltan = recuperadas ? [] : autoIds.filter(k => !temas.some(t => idAuto(t) === k)); autoIds = [...l.map(idAuto), ...faltan]; recordar({ auto: { l: autoIds, corta: Auto.corta } }); if (Auto.on) Auto.lista(l.length > 1 ? l : [...l, ...todasAuto().filter(t => t !== l[0])]); pintarListaAuto(); pintarAuto(); }
  /* si no elegiste ninguna: las tuyas, o las incluidas, ordenadas para que calcen y partiendo por la que ya está puesta */
  function todasAuto() { const p = temas.filter(t => t.archivo && !suelta(t)), l = Auto.ordenar(p.length > 1 ? p : temas.filter(t => !t.archivo)), i = Math.max(l.indexOf(est.A.pista), 0); return [...l.slice(i), ...l.slice(0, i)]; }
  async function empezarAuto(l) {
    l = l && l.length ? l : colaAuto(); if (l.length < 2) l = [...l, ...todasAuto().filter(t => t !== l[0])]; const nueva = !memo.pistaAuto; if (guia) terminarGuia(); $('#inicio').hidden = true; callar(); Motor.iniciar(); despertar(); await Motor.iniciar(); Auto.empezar(l);
    if (forma !== 'grande' || innerWidth < 1180) abrir('musica', false); recordar({ pistaAuto: 1 }); if (nueva) decir('La mesa mezcla sola. Toma un control cuando quieras.', 6);
  }
  function pararAuto(mudo) { if (!Auto.on) return; const dos = IDS.every(i => est[i].girando); Auto.parar(); if (!mudo) decir(dos ? 'Listo, sigues tú. Las dos canciones quedaron sonando.' : 'Listo, sigues tú.', 4); }
  let autoVisto = '';
  function pintarAuto() {
    const i = Auto.info(), b = $('#auto'); if (b.hidden === i.on) { b.hidden = !i.on; document.body.classList.toggle('con-auto', i.on); autoVisto = ''; medir(); pintarListaAuto(); } if (!i.on) return; const o = est[i.otro], t = i.etapa === 'carga' ? i.suena : i.sigue; b.classList.toggle('uniendo', i.etapa === 'mezcla'); let que = 'Sigue', cual = t ? t.nombre : '', c = '', ya = 'Mezclar ahora', puede = i.falta !== null && i.falta > 0;
    if (i.etapa === 'carga') que = 'Preparando'; else if (i.etapa === 'mezcla') que = 'Entrando'; else if (i.etapa === 'mano') { que = 'Mezclas tú'; cual = ''; ya = 'Que siga la mesa'; puede = true; } else if (i.etapa === 'pausa') { que = 'En pausa'; cual = ''; ya = 'Seguir'; puede = true; } else if (!t) { que = 'No hay otra canción'; } else if (i.falta !== null) c = reloj(i.falta); else if (est[i.va].bucle && o.pista === t && !o.cargando) c = 'al soltar el loop'; else que = 'Preparando';
    b.style.setProperty('--u', i.u.toFixed(4)); const v = [que, cual, c, ya, puede, t && t.color].join('|'); if (v === autoVisto) return; autoVisto = v; $('#auto-que').textContent = que; $('#auto-cual').textContent = cual; $('#auto-cuanto').textContent = c; $('#auto-cuanto').classList.toggle('hora', i.falta !== null); $('#auto-ya').textContent = ya; $('#auto-ya').disabled = !puede; b.style.setProperty('--c', t ? t.color : '#8b8984'); $('#auto-ver').setAttribute('aria-label', [que, cual, c && (i.falta !== null ? 'en ' + c : c)].filter(Boolean).join(' ') + '. Ver la lista');
  }
  setInterval(() => { if (Auto.on && !document.hidden) pintarAuto(); }, 200);
  /* la pestaña Auto: arriba lo que se va a mezclar, en orden; abajo lo que puedes sumar */
  function grupoAuto(t, l) { const h = document.createElement('li'); h.className = 'grupo'; h.append(t); for (const [n, f] of l) { const q = document.createElement('button'); q.className = 'quita'; q.textContent = n; q.dataset.k = 'g' + n; q.onclick = f; h.append(q); } return h; }
  function pintarListaAuto() {
    if ($('#p-auto').hidden) return; const l = colaAuto(), i = Auto.info(), propias = temas.filter(t => t.archivo && !suelta(t)).length, b = $('#au-partir'); $('#au-toda').setAttribute('aria-pressed', !Auto.corta); $('#au-rato').setAttribute('aria-pressed', Auto.corta);
    b.textContent = i.on ? 'Parar la mezcla automática' : l.length > 1 ? 'Empezar con estas ' + l.length : l.length ? 'Empezar con “' + l[0].nombre + '”' : propias > 1 ? 'Empezar con tus ' + propias + ' canciones' : 'Empezar con los temas incluidos'; b.className = (i.on ? 'b2' : 'b1') + ' ancho';
    const det = t => [t.estilo, t.bpm ? coma(t.bpm, t.bpm % 1 ? 1 : 0) + '\u00a0bpm' + (t.archivo && !Auto.seguro(t) ? ' por confirmar' : '') : t.midiendo ? 'midiendo el tempo…' : 'tempo por medir', elTono(t)].filter(Boolean).join(' · '), fila2 = (t, num, botones) => { const li = document.createElement('li'), n = document.createElement('span'), d = document.createElement('div'), q = document.createElement('b'), s = document.createElement('small'), r = document.createElement('div'); li.style.setProperty('--c', t.color); n.className = num ? 'n' : 'd'; if (num) n.textContent = num; q.textContent = t.nombre; s.textContent = det(t); d.append(q, s); r.className = 'r';
      if (i.on && num && (t === i.suena || t === i.sigue)) { const p = document.createElement('span'); p.className = 'pasa'; p.textContent = t === i.suena ? 'Suena ahora · ' : i.etapa === 'mezcla' ? 'Entrando · ' : 'Sigue · '; s.prepend(p); if (t === i.suena) li.className = 'va'; } for (const [ic, k, et, f] of botones) { const z = document.createElement('button'); z.className = 'mover'; z.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + ic + '"/></svg>'; z.dataset.k = idAuto(t) + k; z.setAttribute('aria-label', et + t.nombre); z.onclick = f; r.append(z); } li.append(n, d, r); return li; };
    const pone = (k, n) => { const q = [...l], [t] = q.splice(k, 1); q.splice(n, 0, t); guardarAuto(q); }; repintar($('#au-lista'), l.length ? [grupoAuto('En la mezcla', [['Vaciar', () => guardarAuto([])], ...(l.length > 2 ? [['Ordenar para que calcen', () => guardarAuto(Auto.ordenar(l))]] : [])]), ...l.map((t, k) => fila2(t, k + 1, [...(k ? [['M12 19V6M6 11.500 12 5.500l6 6', 's', 'Subir ', () => pone(k, k - 1)]] : []), ['M7 7l10 10M17 7 7 17', 'q', 'Quitar de la mezcla ', () => guardarAuto(l.filter(x => x !== t))]]))] : []);
    const calza = filtro('#au-buscar'), libres = enOrden().filter(t => !l.includes(t)), v = libres.filter(t => calza(Parejas.plano(t.nombre + ' ' + t.estilo))), sobran = v.length - TOPE; $('#au-buscar').hidden = libres.length < 17;
    repintar($('#au-resto'), v.length ? [grupoAuto(l.length ? 'Para agregar' : 'O elige cuáles', []), ...v.slice(0, TOPE).map(t => fila2(t, 0, [['M12 5v14M5 12h14', 'a', 'Agregar a la mezcla ', () => guardarAuto([...colaAuto(), t])]]))] : []);
    const m = $('#au-mas'); m.textContent = sobran > 0 ? 'Hay ' + sobran + ' más. Escribe arriba para encontrarlas.' : propias ? '' : 'Para mezclar tus propias canciones, agrégalas primero en la pestaña Canciones.'; m.hidden = !m.textContent;
  }

  /* ---------- acciones que usan las mesas ---------- */
  const X = {
    sync: { A: true, B: true }, fx: {}, brillo: new Array(16).fill(0), efecto: { tipo: 'eco', canal: 'A', fuerza: 0.6, on: false },
    alternar(id) { if (est[id].pista && !est[id].cargando) Motor.orden(id, { o: 'alternar' }); },
    cue(id, v) { Motor.orden(id, { o: 'cue', v }); },
    alternarSync(id) { X.sync[id] = !X.sync[id]; Motor.orden(id, { o: 'sync', v: X.sync[id] }); },
    tempo(id, v) { est[id].tempo = v; Motor.orden(id, { o: 'tempo', v }); Auto.toco('tempo', id); },
    bucle(id) { Motor.orden(id, { o: 'bucle', v: est[id].bucle ? null : 4 }); },
    escala(id, v) { est[id].bucle ? Motor.orden(id, { o: 'escala', v }) : Motor.orden(id, { o: 'bucle', v: 4 * v }); },
    marca: (id, i) => est[id].pista && est[id].pista.hot && est[id].pista.hot[i],
    hot(id, i) { const p = est[id].pista; if (!p || !p.hot) return; if (p.hot[i]) Motor.orden(id, { o: 'hot', v: p.hot[i].pos }); else { const k = Motor.sr * 60 / est[id].bpm, f = cuantizar ? Math.round(Motor.fase(id)) : Motor.fase(id); p.hot[i] = { pos: est[id].ini + f * k, nombre: 'Marca ' + (i + 1) }; guardarTema(p); } },
    redoble(id, v) { Motor.orden(id, { o: 'redoble', v }); }, reversa(id, v) { Motor.orden(id, { o: 'reversa', v }); }, freno(id, v) { Motor.orden(id, { o: 'freno', v }); },
    /* "Otro tema": el que sigue en la lista; si el otro plato está sonando, el que sigue y calza con su tempo */
    candidato(id) {
      const otro = id === 'A' ? 'B' : 'A', deSp = S.p[id].cola === 'sp' ? colaSp() : [], propia = deSp.length > 1, l = propia ? deSp : enOrden(), i = l.indexOf(est[id].pista), giro = l.map((_, k) => l[(i + 1 + k) % l.length]).filter(t => t !== est[otro].pista && t !== est[id].pista);
      const r = suena(otro) ? est[otro].bpm * est[otro].tempo : 0; return { t: r && giro.find(x => !x.bpm || calza(x.bpm, r, 0.09)) || giro[0], cola: propia ? 'sp' : '' };
    },
    siguiente(id) { if (Auto.on) { if (id === Auto.E.va) Auto.ahora(); else Auto.saltar(); pintarAuto(); return; } const { t, cola } = X.candidato(id); if (t) cargar(id, t, cola); },
    fijarEfecto(o) {
      const f = X.efecto, r0 = X.redobleEn || {}; Object.assign(f, o); X.redobleEn = {};
      for (const id of IDS) {
        const v = f.on && f.canal.includes(id); for (const k of ['eco', 'sala', 'corte']) { const n = v && f.tipo === k ? 0.25 + 0.75 * f.fuerza : 0; if (mez[id][k] !== n) Motor.poner(k, id, n); }
        const p = v && f.tipo === 'redoble' ? [1, 0.5, 0.25, 0.125][Math.min(3, f.fuerza * 4 | 0)] : null; if (p) X.redobleEn[id] = p; if ((r0[id] || null) !== p) X.redoble(id, p);
      }
    },
    bucle16(k) { if (!Motor.rej.lista) { decir('Preparando los pads, un segundo.', 2); return; } Motor.pad({ o: 'bucle', v: k }); },
    golpe(k) { X.brillo[k] = performance.now() + 140; Motor.pad({ o: 'golpe', v: k }); },
    pararPads() { Motor.pad({ o: 'parar' }); },
    /* tus sonidos y tus cortes: el segundo banco de la mesa Pads */
    cortes: new Array(16).fill(null), banco: memo.banco === 'cortes' ? 'cortes' : 'golpes', cambiando: false,
    /* en el teléfono no cabe todo a la vez: cada mesa recuerda qué pestaña tenía abierta */
    pes: { mesa: 'mezcla', pads: 'bases' },
    irAPestana(k) { const q = mesa.id === 'pads' ? 'pads' : 'mesa'; if (X.pes[q] === k) return; X.pes[q] = k; X.cambiando = false; if (k === 'efectos' && mesa.id !== 'club' && !memo.pistaFx && !guia) { recordar({ pistaFx: 1 }); decir('Los cuatro de arriba suenan mientras los mantienes apretados. Eco y Reverb quedan prendidos.', 7); } if (k === 'golpes' || k === 'suyos') { const b = k === 'suyos' ? 'cortes' : 'golpes'; if (X.banco !== b) { X.elegirBanco(b); return; } } elegirMesa(mesa.id); },
    abrirMusica(id) { setTimeout(() => { mostrarMusica(sp.abierto ? 'sp' : 'mias'); abrir('musica', true); }, 60); },
    elegirBanco(b) { X.pes.pads = b === 'cortes' ? 'suyos' : 'golpes'; if (X.banco === b) return; X.banco = b; X.cambiando = false; recordar({ banco: b }); rehacerPads(); if (b === 'cortes' && !guia && !X.cortes.some(Boolean) && (forma !== 'alta' || Manos.estado === 'lista')) decir(Manos.estado === 'lista' ? 'Con una canción sonando, toca un pad vacío: guarda lo que acaba de sonar.' : 'Toca un pad vacío y elige qué suena ahí: un sonido tuyo o un pedazo de una canción.', 7); },
    corte(k, con) { const c = X.cortes[k]; if (c && !X.cambiando) { X.brillo[k] = performance.now() + 140; Motor.tocarCorte(k); return; } if (con === 'mano') { atrapar(k); return; } X.cambiando = false; setTimeout(() => cortar(k), 90); }
  };

  /* ---------- tus cortes: pedazos de canciones en los pads ---------- */
  const rehacerPads = () => { if (mesa && mesa.id === 'pads') elegirMesa('pads'); };
  function cortar(k, t) { // sin canción elegida, parte de la que está sonando
    if (!$('#inicio').hidden) return; for (const p of punt.values()) if (p.toma) soltar(p); const id = IDS.filter(i => est[i].pista && !est[i].cargando).sort((a, b) => est[b].girando * mez[b].vol - est[a].girando * mez[a].vol)[0];
    Motor.iniciar(); despertar(); Cortador.abrir(k, t || (id ? est[id].pista : enOrden()[0]), t ? null : X.cortes[k], !!t);
  }
  /* con las manos no hay que ir al mouse: el pad se queda con lo que acaba de sonar, o con el loop que está puesto */
  let atrapando = false;
  async function atrapar(k) {
    const id = IDS.filter(suena).sort((a, b) => mez[b].vol - mez[a].vol)[0], m = memo.corte || {}; if (!id) { decir('Pon play a un plato y vuelve a tocar este pad: guarda lo que acaba de sonar.', 6); return; } if (atrapando) return; atrapando = true;
    const e = est[id], t = e.pista, f = Motor.fase(id), T = Motor.sr * 60 / e.bpm, l = e.bucle && [0.5, 1, 2, 4, 8, 16].find(x => Math.abs((e.bucle[1] - e.bucle[0]) / T - x) < 0.02), pulsos = l || m.pulsos || 4, ini = l ? (e.bucle[0] - e.ini) / T : Math.max(0, Math.floor(f + 0.12) - pulsos), n = pulsos === 1 ? 'el último pulso' : pulsos === 0.5 ? 'el último medio pulso' : 'los últimos ' + pulsos + ' pulsos';
    X.cambiando = false; decir('Guardando ' + (l ? 'el loop' : n) + ' de “' + t.nombre + '”…', 4); try { const son = await Motor.abrirCancion(t); await ponerCorte({ ...Cortador.hacer(t, son, ini, pulsos), i: k, bucle: l ? true : !!m.bucle, fecha: Date.now() }); } catch (_) { decir('No pude guardar ese pedazo. Prueba de nuevo.', 5); } atrapando = false;
  }
  function cortarDe(t) { const k = X.cortes.findIndex(c => !c); if (k < 0) { decir('Tus 16 pads están ocupados. En la mesa Pads, toca Cambiar para liberar uno.', 6); return; } cortar(k, t); }
  const vaciarPad = i => { X.cortes[i] = null; Motor.ponerCorte(i, null); Memoria.quitarCorte(i); };
  async function ponerCorte(c, mudo) {
    await Motor.ponerCorte(c.i, c); X.cortes[c.i] = c; X.banco = 'cortes'; recordar({ banco: 'cortes' }); rehacerPads(); const aqui = mesa.id === 'pads', queda = '“' + c.nombre + '” quedó en el pad ' + (c.i + 1) + (aqui ? '. Tócalo para que suene.' : ' de la mesa Pads.');
    const prestado = /^audius:/.test(c.clave || ''), guardado = prestado || await Memoria.guardarCorte(c); if (mudo) return; decir(queda + (prestado ? ' Dura hasta que cierres la página.' : guardado ? '' : ' Aquí no se pudo guardar para la próxima vez.'), 6, aqui ? {} : { boton: 'Ir a los pads', hacer: () => elegirMesa('pads') });
  }
  Cortador.preparar({
    canciones: enOrden, sonidos: misSonidos, abrirSonido, recuerdo: memo.corte, async traer(l) { return (await entrar(l, { mudo: true }))[0] || null; },
    async poner(c, esSonido) { // lo que se usa en un pad queda guardado, aunque venga de una carpeta
      if (esSonido) { const s = sonidos.find(s => s.clave === c.sonido); if (s && !s.guardado) guardarSonido(s); } else { this.recuerdo = { pulsos: c.pulsos, bucle: c.bucle }; recordar({ corte: this.recuerdo }); const t = temas.find(t => t.clave === c.clave); if (t && suelta(t)) guardarTema(t); }
      await ponerCorte(c); pintarSonidos();
    },
    vaciar(i) { const c = X.cortes[i]; vaciarPad(i); rehacerPads(); pintarSonidos(); if (c) decir('El pad ' + (i + 1) + ' quedó vacío.', 4); }
  });
  async function recuperarCortes() { const l = await Memoria.cortes(); for (const c of l) if (!X.cortes[c.i]) { X.cortes[c.i] = c; Motor.ponerCorte(c.i, c).catch(() => {}); } if (l.length) { rehacerPads(); pintarSonidos(); } }

  /* ---------- estado que se dibuja ---------- */
  const sp = { abierto: false, conectado: false, leyendo: false, pegar: false, listas: [], canciones: [], fijos: new Map(), uri: '', cursor: '', total: 0, leidas: 0, fuera: 0, turno: 0, falla: '', para: null, orden: memo.spOrden || 'lista' };
  /* Audius: lo que se buscó y lo que está llegando. bajan: de cada canción que viene en camino, cuánto ha llegado */
  const ad = { abierto: false, q: '', genero: memo.adGenero || '', calzan: false, graban: false, usadas: [], pedidas: false, canciones: [], desde: 0, sigue: false, populares: false, leyendo: false, vista: false, falla: '', encerrada: false, turno: 0, bajan: new Map() };
  const S = { t: 0, parpadeo: false, luz: new Set(), p: {} };
  IDS.forEach((id, i) => { S.p[id] = { color: COLORES[i ? 0 : 1], titulo: '', estilo: '', bpm: 0, angulo: 0, anguloPlato: 0, golpe: 0, compas: 0, pulsoN: 0, nivel: 0, quedan: '0:00', bpmTxt: '' }; });
  function actualizar(dt) {
    S.t += dt; S.parpadeo = (S.t * 5 | 0) % 2 === 0; const auto = Auto.on ? Auto.info() : null;
    for (const id of IDS) {
      const e = est[id], p = S.p[id], t = e.pista, pos = Motor.posicion(id), seg = pos / Motor.sr, f = Motor.fase(id);
      if (t) { p.titulo = t.nombre; p.estilo = [t.estilo, elTono(t)].filter(Boolean).join(' · '); p.bpm = e.bpm; let c = t.color; const otro = est.A.pista; if (id === 'B' && otro && otro.color === c) c = Mesas.mezcla(c, '#ffffff', 0.42); p.color = c; }
      p.angulo = seg / 1.8 * TAU; p.anguloPlato += (e.girando ? 1 : 0) * dt / 1.8 * TAU; const g = f - Math.floor(f); p.golpe = e.girando && e.pos >= 0 && !quieto.matches ? Math.pow(1 - g, 3) : 0; p.compas = mod(f, 4) / 4; p.pulsoN = mod(Math.floor(f), 4);
      p.nivel += (entre(e.pico * 1.05, 0, 1) - p.nivel) * 0.4; p.quedan = e.cargando ? 'cargando' : auto && auto.otro === id && auto.falta !== null ? 'entra en ' + reloj(auto.falta) : e.pos < 0 && e.girando ? 'entra en ' + Math.ceil(-f) : '−' + reloj(e.largo / Motor.sr - seg); p.bpmTxt = e.largo ? coma(e.bpm * e.tempo, 1) : '';
    }
    document.documentElement.style.setProperty('--a', S.p.A.color); document.documentElement.style.setProperty('--b', S.p.B.color);
  }

  /* ---------- medidas de la escena ---------- */
  const escena = $('#escena'), lienzo = $('#lienzo'), capa = document.createElement('canvas'), gc = capa.getContext('2d'); let g = lienzo.getContext('2d', { alpha: false });
  let W = 1600, H = 900, esc = 1, dpr = 1, ox = 20, oy = 280, mesa = null, sucia = true, calidad = 1, BANDA = 122, TIRA = 30;
  /* La mesa completa necesita espacio. Si sus botones quedarían más chicos que un dedo, se arma la del teléfono: 'alta' si está parado, 'baja' si está de lado */
  const cuerpo = $('.cuerpo'), conDedo = matchMedia('(pointer:coarse)'); let forma = 'grande', medida = '';
  function formaDe() { const w = cuerpo.clientWidth, h = cuerpo.clientHeight; return Math.min(w / 1600, h / 960) >= (conDedo.matches ? 0.6 : 0.42) ? 'grande' : w > h * 1.15 ? 'baja' : 'alta'; }
  function medir() { // con la cámara prendida la mesa se achica un poco para que te veas
    if (!cuerpo.clientWidth || enEstudio) return; forma = formaDe(); document.body.dataset.forma = forma; const cw = escena.clientWidth, ch = escena.clientHeight; if (!cw || !ch) return;
    if (forma === 'grande') { BANDA = 122; TIRA = 30; esc = Math.min(cw / 1600, ch / (Manos.estado === 'lista' ? 1030 : 960)); } else if (forma === 'alta') { BANDA = 96; TIRA = 32; esc = Math.min(cw / 780, ch / 970, 1.15); } else { BANDA = 86; TIRA = 30; esc = Math.min(cw / 1300, ch / 530, 1.15); }
    W = cw / esc; H = ch / esc; dpr = Math.max(0.6, Math.min(devicePixelRatio || 1, 2, 2400 / cw) * calidad); const m = [forma, cw, ch, esc, dpr].join(); if (m === medida) { ubicarCinta(); return; } medida = m;
    lienzo.width = Math.round(cw * dpr / 2) * 2; lienzo.height = Math.round(ch * dpr / 2) * 2; // pares: así lo pide la grabación
    Mesas.escala = esc; if (mesa && (mesa.forma !== forma || (forma !== 'grande' && (mesa.W !== W || mesa.H !== H)))) { armarMesa(mesa.id); hacerToques(); }
    ubicarMesa(); sucia = true; ubicarToques(); ubicarCinta();
  }
  function ubicarMesa() { if (!mesa) return; ox = (W - mesa.ancho) / 2; oy = forma === 'grande' ? H - mesa.alto - 22 : BANDA + TIRA; cuerpo.style.setProperty('--hoja', Math.round((oy + mesa.techo) * esc) + 'px'); /* hasta dónde sube la música en el teléfono */ }
  new ResizeObserver(medir).observe(escena); conDedo.addEventListener('change', medir);

  /* ---------- cambiar de mesa ---------- */
  function armarMesa(id) {
    for (const p of punt.values()) if (p.toma) soltar(p); mesa = Mesas.crear(id, X, { forma, W, H, y0: BANDA + TIRA }); Object.assign(mesa, { forma, W, H });
    mesa.controles.push(tira('A'), tira('B'), laOnda('A'), laOnda('B')); mesa.porId = new Map(mesa.controles.map(c => [c.id, c])); ubicarMesa(); sucia = true;
  }
  function elegirMesa(id) {
    armarMesa(id); recordar({ mesa: id });
    if (id !== 'vinilo' && mez.filo) Motor.poner('filo', null, false); if (id !== 'club' && X.efecto.on) X.fijarEfecto({ on: false });
    const v = id === 'vinilo'; IDS.forEach(i => Motor.orden(i, { o: 'inercia', sube: v ? 0.28 : 0.012, baja: v ? 0.75 : 0.06 }));
    Motor.rej.enUso = id === 'pads'; if (id === 'pads') Motor.cargarPads().catch(() => decir('No se pudieron preparar los pads.', 5));
    const foco = document.activeElement && document.activeElement._c && document.activeElement._c.id; document.querySelectorAll('.mesas button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === id)); hacerToques();
    if (foco) { const q = [...toques.children].find(x => x._c.id === foco); if (q) q.focus({ preventScroll: true }); } pistaPads();
  }
  function pistaPads() { const n = memo.pistaPads || 0; if (mesa.id !== 'pads' || Manos.estado !== 'lista' || guia || n > 1) return; recordar({ pistaPads: n + 1 }); decir('Para tocar un pad, baja el índice de golpe, como en una tecla. También sirve pellizcar encima.', 7); }
  /* tira con la canción completa, para saltar a cualquier parte */
  function tira(id) {
    const c = { tipo: 'busca', id: id + '.busca', plato: id, nombre: 'Recorrer ' + id, get x() { return id === 'A' ? W / 4 - ox : W * 0.75 - ox; }, get y() { return BANDA + TIRA / 2 - oy; }, get w() { return W / 2 - 16; }, h: TIRA };
    return c;
  }
  /* la onda también se toma: arrastrarla corre la canción, igual que girar el disco */
  function laOnda(id) { return { tipo: 'onda', id: id + '.onda', plato: id, nombre: 'Onda ' + id, get x() { return W / 2 - ox; }, get y() { const h = (BANDA - 14) / 2; return (id === 'A' ? 5 : 9 + h) + h / 2 - oy; }, get w() { return W; }, get h() { return (BANDA - 14) / 2; } }; }

  /* ---------- fondo: dos colores y la frontera que mueve el crossfader ---------- */
  let frontera = 0.5, claro = 0; const desvios = [];
  function lineaDivisoria() {
    const meta = entre(1 - mez.cruce, 0.045, 0.955); frontera += (meta - frontera) * 0.22; const x0 = W * frontera, o = Motor.osciloscopio(), n = 90, p = [];
    for (let i = 0; i <= n; i++) { const y = H * i / n; let a = 0; if (o && !quieto.matches) a = o[Math.floor(i * 9.5)] * (forma === 'grande' ? 62 : 34); desvios[i] = a; p.push([x0 + a, y]); } return p;
  }
  /* solo la franja donde está la curva necesita un trazo; el resto son dos rectángulos */
  function dosColores(q, p, cA, cB) {
    let a = W, b = 0; for (const [x] of p) { if (x < a) a = x; if (x > b) b = x; } const k = q.getTransform().a || 1; a = Math.floor(entre(a - 2, 0, W) * k) / k; b = Math.ceil(entre(b + 2, 0, W) * k) / k; /* bordes en puntos enteros: si no, queda una raya */
    q.fillStyle = cA; q.fillRect(0, 0, a, H); q.beginPath(); q.moveTo(a, 0); for (const [x, y] of p) q.lineTo(x, y); q.lineTo(a, H); q.closePath(); q.fill();
    q.fillStyle = cB; q.fillRect(b, 0, W - b, H); q.beginPath(); q.moveTo(b, 0); for (const [x, y] of p) q.lineTo(x, y); q.lineTo(b, H); q.closePath(); q.fill();
  }
  /* De la cámara a la escena. Se agranda un poco y se corre hacia abajo: la fila de más abajo
     de la mesa queda al 80 % de la imagen, así la palma y la muñeca nunca se salen de cuadro. */
  function transf() {
    const v = Manos.video, av = v && v.videoWidth ? v.videoWidth / v.videoHeight : 16 / 9, s = Math.max(W / av, H) * Manos.cfg.alcance; return { av, s, x0: W / 2 - av * s / 2, y0: Math.min(0, H - 0.8 * s) };
  }
  /* La cámara en grises se prepara una vez por cuadro de video, en chico: después basta teñirla. */
  const gris = document.createElement('canvas'), gg = gris.getContext('2d'); let tGris = -1, cGris = '';
  function camaraLista(v) {
    const c = vista + Manos.cfg.espejo; if (v.currentTime === tGris && c === cGris) return; tGris = v.currentTime; cGris = c;
    const w = Math.min(640, v.videoWidth), h = Math.round(w * v.videoHeight / v.videoWidth); if (gris.width !== w || gris.height !== h) { gris.width = w; gris.height = h; }
    const con = vista === 'color', filtra = 'filter' in gg; if (filtra) gg.filter = con ? 'grayscale(1) brightness(1.41)' : 'none'; // en grises y un poco más clara, para teñirla después
    gg.globalCompositeOperation = 'source-over'; gg.setTransform(Manos.cfg.espejo ? -1 : 1, 0, 0, 1, Manos.cfg.espejo ? w : 0, 0); gg.drawImage(v, 0, 0, w, h); if (!con || filtra) return;
    gg.setTransform(1, 0, 0, 1, 0, 0); gg.globalCompositeOperation = 'saturation'; gg.fillStyle = '#777'; gg.fillRect(0, 0, w, h); gg.globalCompositeOperation = 'color-dodge'; gg.fillStyle = '#4a4a4a'; gg.fillRect(0, 0, w, h);
  }
  Manos.mapa = (x, y) => { const t = transf(); return [entre(t.x0 + x * t.s, 6, W - 6), entre(t.y0 + y * t.s, 6, H - 6)]; };
  /* Los dos colores se tiñen sobre la cámara en un lienzo chico y después se agranda de una vez.
     La frontera queda debajo de la línea negra, así que no se nota. */
  const tinte = document.createElement('canvas'), gt = tinte.getContext('2d', { alpha: false });
  function pintarEscena() {
    const cA = S.p.A.color, cB = S.p.B.color, linea = lineaDivisoria(), v = Manos.video, hay = Manos.estado !== 'apagada' && Manos.estado !== 'error' && v && v.videoWidth && v.readyState >= 2 && vista !== 'nada';
    if (hay) {
      camaraLista(v); const t = transf();
      if (vista === 'natural') g.drawImage(gris, t.x0, t.y0, t.av * t.s, t.s);
      else {
        const k = 720 / W, w = 720, h = Math.max(2, Math.round(H * k)); if (tinte.width !== w || tinte.height !== h) { tinte.width = w; tinte.height = h; } gt.setTransform(k, 0, 0, k, 0, 0); gt.globalCompositeOperation = 'source-over'; gt.drawImage(gris, t.x0, t.y0, t.av * t.s, t.s); gt.globalCompositeOperation = 'multiply'; dosColores(gt, linea, cA, cB); g.drawImage(tinte, 0, 0, W, H);
      }
    } else dosColores(g, linea, cA, cB);
    g.strokeStyle = TINTA; g.lineWidth = 7; g.lineJoin = 'round'; g.beginPath(); linea.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke();
    // la mano levantada va aclarando todo; al caer vuelve el color de golpe
    claro += (mez.alza * 0.72 - claro) * (mez.alza ? 0.2 : 0.55); if (claro > 0.01) { g.fillStyle = `rgba(255,255,255,${claro})`; g.fillRect(0, 0, W, H); }
    return hay;
  }

  /* ---------- ondas ---------- */
  /* La onda se pinta por tramos en lienzos aparte, una sola vez, y en cada cuadro basta correrlos.
     Pintarla entera cada vez costaba más que todo el resto de la mesa. */
  const BARRAS = 256, PASO = 3, PXS = 186; let tramos = { A: null, B: null };
  function tramo(id, t, n, h, col) {
    const z = esc * dpr, clave = col + Math.round(h * z * 8); let m = tramos[id]; if (!m || m.t !== t || m.clave !== clave) m = tramos[id] = { t, clave, l: new Map() };
    let c = m.l.get(n); if (c) return c; if (m.l.size > 6) { const v = m.l.keys().next().value; c = m.l.get(v); m.l.delete(v); } else c = document.createElement('canvas');
    c.width = Math.ceil(BARRAS * PASO * z); c.height = Math.ceil(h * z); const q = c.getContext('2d'), o = t.onda, seg = PASO / PXS; q.setTransform(c.width / (BARRAS * PASO), 0, 0, c.height / h, 0, 0);
    [[o.todo, 0.42, col, 0.5], [o.graves, 1, col, 0.5], [o.agudos, 0.8, '#fff', 0.2]].forEach(([arr, op, pinta, alto]) => { q.globalAlpha = op; q.fillStyle = pinta; for (let i = 0; i < BARRAS; i++) { const s0 = (n * BARRAS + i) * seg, a = Math.floor(s0 * o.porSeg), b = Math.max(a + 1, Math.floor((s0 + seg) * o.porSeg)); if (b < 0 || a >= arr.length) continue; let v = 0; for (let k = Math.max(0, a); k < b && k < arr.length; k++) if (arr[k] > v) v = arr[k]; const r = Math.min(1, v / 255 * (t.gan || 1)) * h * alto; if (r > 0.4) q.fillRect(i * PASO, h / 2 - r, PASO - 0.6, r * 2); } });
    m.l.set(n, c); return c;
  }
  function pintarOnda(id, y, h) {
    const e = est[id], t = e.pista, p = S.p[id], xc = W / 2, px = PXS; if (!t || !t.onda) { if (e.cargando) Mesas.letra(g, 'Cargando ' + (t ? t.nombre : ''), 24, y + h / 2, 20, { color: 'rgba(255,255,255,.75)', alin: 'left' }); return; }
    const seg = Motor.posicion(id) / Motor.sr, k = Math.max(0.3, e.tempo);
    const Tp = 60 / e.bpm, i0 = e.ini / Motor.sr, s0 = seg - xc / px * k, s1 = seg + (W - xc) / px * k;
    if (e.bucle) { const a = xc + (e.bucle[0] / Motor.sr - seg) / k * px, b = xc + (e.bucle[1] / Motor.sr - seg) / k * px; g.fillStyle = 'rgba(255,255,255,.24)'; g.fillRect(a, y, b - a, h); }
    const dura = BARRAS * PASO / PXS; for (let n = Math.max(0, Math.floor(s0 / dura)); n * dura < s1 && n * dura < e.largo / Motor.sr; n++) g.drawImage(tramo(id, t, n, h, p.color), xc + (n * dura - seg) / k * px, y, BARRAS * PASO / k, h);
    for (let b = Math.ceil((s0 - i0) / Tp); i0 + b * Tp < s1; b++) { const x = xc + (i0 + b * Tp - seg) / k * px, uno = mod(b, 4) === 0; if (i0 + b * Tp > e.largo / Motor.sr) break; g.fillStyle = uno ? '#fff' : 'rgba(255,255,255,.38)'; const l = uno ? 13 : 7; g.fillRect(x - 1, y, uno ? 3 : 2, l); g.fillRect(x - 1, y + h - l, uno ? 3 : 2, l); }
    (t.hot || []).forEach(q => { if (!q) return; const x = xc + (q.pos / Motor.sr - seg) / k * px; if (x < -120 || x > W) return; g.fillStyle = HUESO; g.fillRect(x, y, 3, h); g.font = `semi-condensed 650 ${entre(12 / esc, 15, 24)}px ${Mesas.FUENTE}`; const w = g.measureText(q.nombre).width + 12, al2 = entre(15 / esc, 19, 28); g.fillRect(x, y, w, al2); g.fillStyle = TINTA; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(q.nombre, x + 6, y + al2 / 2 + 1); });
  }
  /* dónde va a entrar la que sigue, sobre la onda de la que suena */
  const unionEn = id => { const z = Auto.on && Auto.E.va === id && Auto.E.plan; return z && z.a === est[id].pista && z.tipo !== 'directo' && !est[id].cargando ? z : null; };
  function pintarUnion(id, y, h) {
    const z = unionEn(id); if (!z) return; const e = est[id], k = Math.max(0.3, e.tempo), Tp = 60 / e.bpm, xDe = b => W / 2 + (e.ini / Motor.sr + b * Tp - Motor.posicion(id) / Motor.sr) / k * PXS, x = xDe(z.a0 * 4), x1 = Math.max(x + 4, xDe((z.a0 + z.L) * 4)); if (x > W || x1 < 0) return;
    g.fillStyle = z.b.color; g.globalAlpha = 0.14; g.fillRect(x, y, x1 - x, h); g.globalAlpha = 1; g.fillRect(x, y, 4, h); g.fillRect(x, y + h - 5, x1 - x, 5); const tam = entre(12 / esc, 15, 24), t = 'Entra ' + z.b.nombre, al = entre(15 / esc, 19, 28); g.font = `semi-condensed 700 ${tam}px ${Mesas.FUENTE}`; const w = g.measureText(t).width + 14; g.fillRect(x, y + h - al, w, al); g.fillStyle = TINTA; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(t, x + 8, y + h - al / 2 + 1);
  }
  const minis = new Map();
  function miniatura(t) { if (minis.has(t)) return minis.get(t); const c = document.createElement('canvas'); c.width = 800; c.height = 40; const q = c.getContext('2d'), o = t.onda.todo, b = t.onda.graves; q.fillStyle = '#fff'; for (let x = 0; x < 800; x += 2) { const i0 = Math.floor(x / 800 * o.length), i1 = Math.floor((x + 2) / 800 * o.length); let v = 0, w = 0; for (let i = i0; i < i1; i++) { v += o[i]; w += b[i]; } v /= Math.max(1, i1 - i0) * 255; w /= Math.max(1, i1 - i0) * 255; q.globalAlpha = 0.45; let h = Math.max(1, v * 38); q.fillRect(x, 20 - h / 2, 1.4, h); q.globalAlpha = 1; h = w * 38; q.fillRect(x, 20 - h / 2, 1.4, h); } minis.set(t, c); return c; }
  function pintarBanda() {
    g.fillStyle = TINTA; g.fillRect(0, 0, W, BANDA + TIRA); const h = (BANDA - 14) / 2; pintarOnda('A', 5, h); pintarUnion('A', 5, h); pintarOnda('B', 9 + h, h); pintarUnion('B', 9 + h, h);
    g.fillStyle = '#fff'; g.fillRect(W / 2 - 1.5, 0, 3, BANDA); g.beginPath(); g.moveTo(W / 2 - 9, 0); g.lineTo(W / 2 + 9, 0); g.lineTo(W / 2, 11); g.closePath(); g.fill(); g.beginPath(); g.moveTo(W / 2 - 9, BANDA); g.lineTo(W / 2 + 9, BANDA); g.lineTo(W / 2, BANDA - 11); g.closePath(); g.fill();
    for (const id of IDS) { const e = est[id], t = e.pista, x = (id === 'A' ? 0 : W / 2) + 8, w = W / 2 - 16, y = BANDA; g.fillStyle = '#2a2a2e'; g.fillRect(x, y + 2, w, TIRA - 6); if (t && t.onda) { g.drawImage(miniatura(t), x, y + 2, w, TIRA - 6); const f = entre(Motor.posicion(id) / e.largo, 0, 1); g.globalCompositeOperation = 'multiply'; g.fillStyle = S.p[id].color; g.fillRect(x, y + 2, w * f, TIRA - 6); g.globalCompositeOperation = 'source-over'; g.fillStyle = S.p[id].color; g.fillRect(x + w * f - 2, y - 1, 4, TIRA); (t.hot || []).forEach(q => { if (q) { g.fillStyle = '#fff'; g.fillRect(x + w * q.pos / e.largo, y + 1, 2, 8); } }); const z = unionEn(id); if (z) { const k = Motor.sr * 240 / e.bpm / e.largo, x0 = x + w * (e.ini / e.largo + z.a0 * k); g.fillStyle = z.b.color; g.fillRect(x0, y + 2, Math.max(4, Math.min(w * z.L * k, x + w - x0)), TIRA - 6); } } }
  }

  /* El aviso va en el hueco entre los títulos; si hay espacio, justo encima de la mesa para no tapar la cara. */
  let medioAviso = 0;
  function ubicarCinta() { const c = $('#cinta'); if (c.hidden) { medioAviso = 0; return; } if (forma !== 'grande') { medioAviso = 0; c.style.top = forma === 'baja' ? '4px' : Math.round((BANDA + TIRA) * esc) + 3 + 'px'; return; } const y0 = (BANDA + TIRA) * esc, zona = oy * esc - y0, abajo = zona > 150; c.style.top = Math.round(abajo ? oy * esc - c.offsetHeight - 12 : y0 + 12) + 'px'; medioAviso = abajo ? 0 : c.offsetWidth / 2 / esc; }

  /* ---------- títulos sobre cinta ---------- */
  function cinta(x, y, w, h, der, col) { g.fillStyle = 'rgba(12,8,14,.3)'; g.fillRect(x + 5, y + 7, w, h); g.fillStyle = col || HUESO; g.beginPath(); const d = 5, n = 5; g.moveTo(x, y); g.lineTo(x + w, y); for (let i = 1; i <= n; i++) { g.lineTo(x + w - (i % 2 ? d : 0), y + h * i / n); } g.lineTo(x, y + h); for (let i = n - 1; i >= 0; i--) g.lineTo(x + (i % 2 ? d : 0), y + h * i / n); g.closePath(); g.fill(); }
  /* en el teléfono la canción va sobre su disco, y se toca para elegir otra: por eso lleva una flecha */
  function pintarTitulosTel(hay) {
    const baja = forma === 'baja'; if (!baja && !cin.hidden) return; /* el aviso ocupa ese lugar */ for (const id of IDS) {
      const c = mesa.porId.get(id + '.tema'), e = est[id], p = S.p[id]; if (!c) continue; const x = ox + c.x - c.w / 2, y = oy + c.y - c.h / 2, t = e.pista ? p.titulo : 'Elige una canción', tam = baja ? 28 : 33, h = baja ? c.h - 6 : 50, tinta = baja ? mesa.estilo.tinta : hay ? '#fff' : TINTA;
      g.font = `semi-expanded 800 ${tam}px ${Mesas.FUENTE}`; const cabe = baja && c.w > 280, w = Math.min(g.measureText(t).width + 60, cabe ? c.w - 116 : c.w), xf = x + w - 27, yf = y + h / 2; cinta(x, y, w, h, false, baja ? p.color : ''); Mesas.letra(g, t, x + 15, yf + 2, tam, { alin: 'left', peso: 800, ancho: 'semi-expanded', max: w - 56, fijo: true });
      g.fillStyle = TINTA; g.beginPath(); g.moveTo(xf - 9, yf - 5); g.lineTo(xf + 9, yf - 5); g.lineTo(xf, yf + 7); g.closePath(); g.fill(); if (!e.pista || (baja && !cabe)) continue; const queda = e.cargando ? 'cargando…' : enOido(id) ? 'en audífonos' : p.quedan, bpm = p.bpmTxt && !e.cargando ? p.bpmTxt : '';
      if (baja) { const xd = x + w + 14, m = c.x + ox + c.w / 2 - xd; if (bpm) Mesas.letra(g, bpm, xd, y + 14, 25, { alin: 'left', peso: 750, max: m, fijo: true, color: tinta }); Mesas.letra(g, queda, xd, y + (bpm ? 40 : h / 2), 24, { alin: 'left', peso: 500, max: m, fijo: true, color: tinta }); }
      else { const y2 = y + h + 27; if (bpm) Mesas.letra(g, bpm + ' bpm', x + 2, y2, 29, { alin: 'left', peso: 750, max: c.w * 0.58, fijo: true, color: tinta }); Mesas.letra(g, queda, bpm ? x + c.w - 2 : x + 2, y2, 27, { alin: bpm ? 'right' : 'left', peso: 600, max: c.w * 0.4, fijo: true, color: tinta }); }
    }
  }
  const enOido = id => Motor.oido.on && !Motor.oido.todo && Motor.oido[id] > 0.5 && (est[id].girando || est[id].previa);
  function pintarTitulos(hay) {
    if (forma !== 'grande') return pintarTitulosTel(hay); const y0 = BANDA + TIRA, zona = oy - y0, chico = zona < 175;
    for (const id of IDS) {
      const e = est[id], p = S.p[id], der = id === 'B'; if (!e.pista) continue; const tam = entre(Math.max(30, 15 / esc), 30, 50), h = tam * 1.5, lado = ox + 4; g.font = `semi-expanded 800 ${tam}px ${Mesas.FUENTE}`; const w = Math.min(g.measureText(p.titulo).width + 34, W * 0.4, medioAviso ? Math.max(140, W / 2 - medioAviso - lado - 14) : W), x = der ? W - lado - w : lado, y = y0 + 18;
      let num = entre(zona - h - 58, 0, 190); // el tempo, gigante, directo sobre el color
      if (medioAviso && num > 44) { g.font = `expanded 850 ${num}px ${Mesas.FUENTE}`; num *= Math.min(1, (W / 2 - medioAviso - lado - 24) / (g.measureText(p.bpmTxt).width + num * 0.55)); } /* que no se meta bajo el aviso */
      if (num > 40) { g.font = `expanded 850 ${num}px ${Mesas.FUENTE}`; g.textBaseline = 'alphabetic'; g.textAlign = der ? 'right' : 'left'; const tx = der ? W - lado + num * 0.05 : lado - num * 0.05, ty = y + h + 14 + num * 0.78; g.fillStyle = hay ? '#fff' : TINTA; g.fillText(p.bpmTxt, tx, ty); if (p.bpmTxt) { const ww = g.measureText(p.bpmTxt).width; Mesas.letra(g, 'bpm', der ? tx - ww - 10 : tx + ww + 10, ty - num * 0.04, Math.max(20, num * 0.2), { alin: der ? 'right' : 'left', base: 'alphabetic', color: hay ? '#fff' : TINTA, peso: 700 }); } }
      cinta(x, y, w, h, der); Mesas.letra(g, p.titulo, x + 17, y + h / 2 + 2, tam, { alin: 'left', peso: 800, ancho: 'semi-expanded', max: w - 34, fijo: true });
      const tx2 = e.cargando ? 'Cargando…' : enOido(id) ? 'En tus audífonos · ' + p.quedan : p.quedan.startsWith('entra') ? p.quedan : p.estilo + ' · ' + p.quedan, t2 = entre(13 / esc, 19, 30), hy = y + h / 2; g.font = `semi-condensed 600 ${t2}px ${Mesas.FUENTE}`; const w2 = g.measureText(tx2).width + 22; const x2 = der ? x - w2 - 8 : x + w + 8, tope = W / 2 - Math.max(40, medioAviso + 12); if (der ? x2 > W - tope : x2 + w2 < tope) { g.fillStyle = TINTA; g.fillRect(x2, hy - t2 * 0.85, w2, t2 * 1.7); Mesas.letra(g, tx2, x2 + 11, hy + 1, t2, { alin: 'left', color: '#fff', fijo: true }); }
    }
  }

  /* ---------- punteros: manos, mouse y dedos hablan el mismo idioma ---------- */
  const punt = new Map();
  const nuevo = (id, clase) => { const p = { id, clase, x: 0, y: 0, giro: 0, sobre: null, toma: null, hist: [], t: 0 }; punt.set(id, p); return p; };
  const IMAN = { mano: 46, dedo: 20, mouse: 4 }; let destellos = []; // toques recién hechos: un anillo que se abre confirma que la mesa los tomó
  function buscar(p) {
    const x = p.x - ox, y = p.y - oy, lim = p.clase === 'dedo' ? Math.max(IMAN.dedo, 12 / esc) : IMAN[p.clase]; let mejor = null, md = lim;
    for (const c of mesa.controles) { if (c.mudo || (c.tipo === 'onda' && p.clase === 'mano')) continue; let d = Mesas.distancia(c, x, y); if (c.tipo === 'disco') d = d ? d + 6 : 1; // lo que está encima del disco gana
      if (c === p.sobre && p.clase === 'mano') d -= c.tipo === 'pad' || c.tipo === 'boton' ? 20 : 16; /* el que ya está marcado cuesta soltarlo: así no salta entre dos vecinos */ if (d < md) { md = d; mejor = c; } } return mejor;
  }
  const tapada = () => enEstudio || Cortador.abierto || !$('#fin').hidden; // con una ventana encima, las manos no tocan lo de abajo
  function mover(p, x, y, giro) {
    p.x = x; p.y = y; if (giro !== undefined) p.giro = giro; const ahora = performance.now();
    if (!p.toma) { if (!(p.fijo && p.sobre)) p.sobre = p.clase === 'mano' && tapada() ? null : buscar(p); if (p.clase === 'mano') { p.hist.push([ahora, p.sobre, x, y]); while (p.hist.length && ahora - p.hist[0][0] > 900) p.hist.shift(); } return; }
    const m = p.toma, c = m.c, X0 = x - ox, Y0 = y - oy; if (!m.movido) { const lim = p.clase === 'mano' ? 6 : 2, d = Math.hypot(x - m.x0, y - m.y0); if (d > lim) { m.movido = true; m.x0 += (x - m.x0) * lim / d; m.y0 += (y - m.y0) * lim / d; } } // un temblor no mueve nada
    let v = null;
    if (c.tipo === 'perilla' && p.clase !== 'mano') v = m.v0 + (m.movido ? (m.y0 - y) / 190 : 0);
    else if (c.tipo === 'perilla') { // con la mano: girar la muñeca o subir y bajar. Manda lo primero que se note; si venía subiendo y gira con ganas, pasa a girar
      if (ahora - m.t < 160) { m.g0 = p.giro; m.y0 = y; } /* al cerrar los dedos la mano se acomoda sola */ const d = p.giro - m.g0, h = m.y0 - y, zg = 0.15, zh = 14; if (!m.modo) { if (Math.abs(d) > zg) m.modo = 'giro'; else if (Math.abs(h) - 45 * Math.abs(d) > zh) m.modo = 'alto'; /* al girar, la mano también sube o baja un poco */ if (m.modo) { m.v0 = c.leer(); m.g1 = m.g0 + Math.sign(d) * Math.min(Math.abs(d), zg); m.y1 = m.y0 - Math.sign(h) * Math.min(Math.abs(h), zh); } }
      else if (m.modo === 'alto' && Math.abs(p.giro - (m.gQ === undefined ? (m.gQ = p.giro) : m.gQ)) > 0.45) { m.modo = 'giro'; m.v0 = c.leer(); m.g1 = p.giro; }
      v = !m.modo ? m.v0 : m.modo === 'giro' ? m.v0 + (p.giro - m.g1) / 1.9 : m.v0 + (m.y1 - y) / 260;
    }
    else if (c.tipo === 'fader' && m.movido) v = m.v0 + (m.y0 - y) / (c.y2 - c.y1); else if (c.tipo === 'cruce' && m.movido) v = m.v0 + (x - m.x0) / (c.x2 - c.x1);
    else if (c.tipo === 'disco') { let rx = m.px - c.x, ry = m.py - c.y; const r = Math.hypot(rx, ry), rm = c.r * 0.4; if (r < rm) { const k = r < 1 ? 0 : rm / r; rx = k ? rx * k : rm; ry *= k; } const d = (rx * (Y0 - m.py) - ry * (X0 - m.px)) / (rx * rx + ry * ry); m.px = X0; m.py = Y0; if (d) Motor.orden(c.plato, { o: 'giro', v: d / TAU * 1.8 * Motor.sr }); }
    else if (c.tipo === 'onda') { const d = X0 - m.px; m.px = X0; if (d) Motor.orden(c.plato, { o: 'giro', v: -d / PXS * Math.max(0.3, est[c.plato].tempo) * Motor.sr }); }
    else if (c.tipo === 'busca') buscarEn(c, x); else if (c.tipo === 'brazo') c.arrastre = c.fracDe(X0, Y0);
    if (v !== null) { v = entre(v, 0, 1); if (c.neutro === 0.5 && Math.abs(v - 0.5) < 0.022) v = 0.5; if (m.v !== v) { m.v = v; c.poner(v); } m.hist.push([ahora, v]); while (m.hist.length > 2 && ahora - m.hist[0][0] > 200) m.hist.shift(); }
  }
  function buscarEn(c, x) { const e = est[c.plato]; if (!e.largo) return; const x0 = (c.plato === 'A' ? 0 : W / 2) + 8, f = entre((x - x0) / (W / 2 - 16), 0, 0.985), k = Motor.sr * 60 / e.bpm; let pos = f * e.largo; if (cuantizar) pos = Math.max(0, e.ini + Math.round((pos - e.ini) / (4 * k)) * 4 * k + (e.girando ? mod(Motor.fase(c.plato), 4) * k : 0)); if (Math.abs(pos - (c.ult || -1)) < k * 2 && performance.now() - (c.tUlt || 0) < 1500) return; c.ult = pos; c.tUlt = performance.now(); Motor.orden(c.plato, { o: 'ir', v: pos }); if (!e.girando) { e.pos = pos; } }
  const ultimo = { c: null, t: 0 }, alCentro = c => c.id.endsWith('.tempo') ? X.tempo(c.id[0], 1) : c.poner(0.5); // dos toques seguidos dejan la perilla en el centro
  function apretar(p) {
    let c = p.sobre;
    if (p.clase === 'mano') { // vale lo que estaba marcado cuando empezó el gesto, no lo que quedó debajo al terminar de cerrar los dedos
      const t = (p.inicio || performance.now() - 90) - 20, v = new Map(); let mejor = null, n = 0, h = null; for (const x of p.hist) { if (x[0] < t - 150 || x[0] > t + 30) continue; h = x; if (!x[1]) continue; const k = (v.get(x[1]) || 0) + 1; v.set(x[1], k); if (k >= n) { n = k; mejor = x[1]; } }
      if (mejor && Math.hypot(h[2] - p.x, h[3] - p.y) < 90) c = mejor; if (p.toque && c && c.tipo !== 'boton' && c.tipo !== 'pad') return;
    }
    if (!c) return; for (const q of punt.values()) if (q !== p && q.toma && q.toma.c === c) return;
    if (p.clase === 'dedo') { const t = performance.now(); if (c.neutro === 0.5 && ultimo.c === c && t - ultimo.t < 320) { alCentro(c); ultimo.c = null; return; } ultimo.c = c; ultimo.t = t; }
    p.toma = { c, x0: p.x, y0: p.y, px: p.x - ox, py: p.y - oy, g0: p.giro, v0: c.leer ? c.leer() : 0, movido: false, hist: [], t: performance.now() }; c.apretado = true;
    if (c.tipo === 'pad' || c.tipo === 'boton') destellos.push({ c, t: performance.now() });
    if (c.bajo) c.bajo(p.clase); else if (c.tipo === 'disco' || c.tipo === 'onda') Motor.orden(c.plato, { o: 'mano', v: true }); else if (c.tipo === 'busca') buscarEn(c, p.x); else if (c.tipo === 'brazo') c.arrastre = c.frac();
  }
  function soltar(p) {
    const m = p.toma; if (!m) return; const c = m.c; p.toma = null; c.apretado = false;
    if (c.alto) c.alto(); else if (c.tipo === 'disco' || c.tipo === 'onda') Motor.orden(c.plato, { o: 'mano', v: false }); else if (c.tipo === 'brazo') { const e = est[c.plato]; if (m.movido && e.largo) { const k = Motor.sr * 60 / e.bpm; let q = c.arrastre * e.largo; if (cuantizar && X.sync[c.plato]) q = Math.max(0, e.ini + Math.round((q - e.ini) / k) * k + (e.girando ? mod(Motor.fase(c.plato), 1) * k : 0)); Motor.orden(c.plato, { o: 'ir', v: q }); if (!e.girando) e.pos = q; } c.arrastre = null; }
    else if (p.clase === 'mano' && m.hist.length > 3) { const t = performance.now() - 110, h = m.hist.reduce((a, b) => Math.abs(b[0] - t) < Math.abs(a[0] - t) ? b : a); if (Math.abs(h[1] - m.v) < 0.07) c.poner(h[1]); } // borra el temblor de abrir los dedos
  }
  const enEscena = e => { const r = lienzo.getBoundingClientRect(); return [(e.clientX - r.left) / esc, (e.clientY - r.top) / esc]; };
  escena.addEventListener('pointerdown', e => { if (e.target.closest('.inicio,.cinta') || e.button > 0) return; const p = punt.get('p' + e.pointerId) || nuevo('p' + e.pointerId, e.pointerType === 'mouse' ? 'mouse' : 'dedo'); mover(p, ...enEscena(e)); if (p.sobre) { e.preventDefault(); try { escena.setPointerCapture(e.pointerId); } catch (_) {} } apretar(p); despertar(); });
  escena.addEventListener('pointermove', e => { const p = punt.get('p' + e.pointerId) || nuevo('p' + e.pointerId, e.pointerType === 'mouse' ? 'mouse' : 'dedo'); mover(p, ...enEscena(e)); escena.style.cursor = p.toma ? 'grabbing' : p.sobre ? (p.sobre.bajo ? 'pointer' : 'grab') : ''; });
  const fuera = e => { const p = punt.get('p' + e.pointerId); if (!p) return; soltar(p); if (e.type !== 'pointerup' || p.clase === 'dedo') punt.delete(p.id); };
  escena.addEventListener('pointerup', fuera); escena.addEventListener('pointercancel', fuera); escena.addEventListener('pointerleave', e => { const p = punt.get('p' + e.pointerId); if (p && !p.toma) punt.delete(p.id); });
  escena.addEventListener('dblclick', e => { const p = { x: 0, y: 0, clase: 'mouse', sobre: null }; [p.x, p.y] = enEscena(e); const c = buscar(p); if (c && c.poner && c.neutro === 0.5) alCentro(c); });
  escena.addEventListener('wheel', e => { const p = { x: 0, y: 0, clase: 'mouse', sobre: null }; [p.x, p.y] = enEscena(e); const c = buscar(p); if (c && c.poner) { e.preventDefault(); c.poner(entre(c.leer() - Math.sign(e.deltaY) * 0.03, 0, 1)); } }, { passive: false });

  Manos.en('apretar', s => { const p = punt.get(s.id); if (p && !tapada()) { p.toque = s.toque; p.inicio = s.inicio * 1000; apretar(p); } });
  /* le cuenta a cada mano qué tiene debajo, porque un pad se toca y una perilla se toma */
  function contarleALaMano(s, p) {
    const c = p.toma ? p.toma.c : p.sobre, se = !!c && (c.tipo === 'pad' || c.tipo === 'boton'); s.toca = se && c.tipo; s.rapido = se && !c.alto; s.rigido = !!p.toma && c.tipo === 'perilla';
  }
  Manos.en('soltar', s => { const p = punt.get(s.id); if (p) soltar(p); });
  Manos.en('perder', s => { const p = punt.get(s.id); if (p) { soltar(p); punt.delete(s.id); } s.tAlza = 0; });

  /* levantar la mano abierta sobre la mesa */
  let alzaV = 0, alzas = 0, bajoT = -1e9;
  function gestoAlza(t) {
    const linea = oy + mesa.techo - 6; let h = 0, n = 0;
    for (const s of Manos.ran) { if (!s.viva || ajuste) continue; if (s.vy > linea + 24) bajoT = t; const lista = !s.agarra && s.abierta > 0.5 && s.vy < linea && (s.tAlza || alzaV > 0 || t - bajoT < 2500); /* tiene que venir desde la mesa */ s.tAlza = lista ? s.tAlza || t : 0; if (s.tAlza && t - s.tAlza > 170) { n++; h = Math.max(h, entre((linea - s.vy) / Math.max(150, linea - 40), 0.04, 1)); } }
    if (!n) { if (alzaV > 0) { if (alzaV > 0.3) alzas++; alzaV = 0; Motor.alzar(0); } return; }
    alzaV += (h - alzaV) * 0.25; Motor.alzar(alzaV, n > 1);
  }

  /* marca lo que la mesa está moviendo sola: así se ve qué hace y se aprende mirando */
  function pintarMovidos() { const ya = performance.now(); for (const c of mesa.controles) { const t = movidos.get(c.id); if (!t || ya - t > 260 || c.mudo || c.apretado) continue; g.globalAlpha = Math.min(1, (260 - ya + t) / 120); if (c.tipo === 'perilla') { g.lineWidth = Math.max(6, c.r * 0.2); g.strokeStyle = c.color ? c.color() : '#fff'; g.beginPath(); g.arc(c.x, c.y, c.r * 0.94, 0, TAU); g.stroke(); } else { Mesas.contorno(g, c, 5); g.lineWidth = 6; g.strokeStyle = TINTA; g.stroke(); g.lineWidth = 3; g.strokeStyle = '#fff'; g.stroke(); } g.globalAlpha = 1; } }

  /* ---------- manos en pantalla ---------- */
  function pintarGuantes(algo, real) { for (const s of Manos.ran) if (s.viva && s.q) { const p = punt.get(s.id); Manos.guante(g, s.q, s.vx, s.vy, { real, agarra: s.agarra, ancla: [s.ofx, s.ofy], relleno: real || s.agarra || s.toca ? 0.1 : 0.24, alto: mesa.id === 'pads' ? 88 : 112, punto: p && p.toma && p.toma.c.color ? p.toma.c.color() : '#fff' }); if (algo) algo(s, p); } }
  function pintarPunteros() {
    const ya = performance.now(); destellos = destellos.filter(d => ya - d.t < 280 && mesa.controles.includes(d.c)); if (destellos.length) { g.save(); g.translate(ox, oy); for (const { c, t } of destellos) { const k = (ya - t) / 280; g.globalAlpha = 1 - k; g.lineWidth = 9 * (1 - k) + 2; g.strokeStyle = '#fff'; Mesas.contorno(g, c, 6 + 26 * k); g.stroke(); } g.restore(); }
    for (const p of punt.values()) {
      const c = p.toma ? p.toma.c : p.sobre; if (c && (p.clase === 'mano' || p.toma) && c.tipo !== 'busca' && c.tipo !== 'onda') { g.save(); g.translate(ox, oy); g.lineWidth = 9; g.strokeStyle = 'rgba(18,18,20,.55)'; Mesas.contorno(g, c, 6); g.stroke(); g.lineWidth = 5; g.strokeStyle = '#fff'; if (!p.toma) g.setLineDash([10, 7]); Mesas.contorno(g, c, 6); g.stroke(); g.restore(); }
    }
    pintarGuantes(anilloPinza);
    for (const p of punt.values()) {
      const c = p.toma ? p.toma.c : p.clase === 'mano' ? p.sobre : null; if (!c || c.mudo || c.tipo === 'onda' || ((p.clase === 'mano' || forma !== 'grande') && (c.et || c.propio || c.icono) && (c.tipo === 'pad' || c.tipo === 'boton'))) continue; /* los botones ya dicen su nombre: el cartel tapaba al de arriba */ const v = p.toma && c.leer ? c.texto(c.leer()) : '', t = c.nombre + (v ? ': ' + v : ''), tam = entre(15 / esc, 23, 34); g.font = `semi-condensed 700 ${tam}px ${Mesas.FUENTE}`; const w = g.measureText(t).width + 28, h = tam * 1.7, dx = p.clase === 'mano' ? 0 : 0, x = entre(p.x - w / 2 + dx, 8, W - w - 8), y = entre(p.y - (p.clase === 'mano' ? 150 : p.clase === 'dedo' ? Math.max(84, 78 / esc) : 84), BANDA + TIRA + 6, H - h - 8); /* con el dedo va más arriba, para que no lo tape */ g.fillStyle = TINTA; Mesas.rr(g, x, y, w, h, 8); g.fill(); Mesas.letra(g, t, x + w / 2, y + h / 2 + 1, tam, { color: '#fff', peso: 700, fijo: true });
    }
  }

  /* Anillo que se va llenando a medida que juntas el pulgar y el índice: así sabes cuánto falta para tomar. */
  function anilloPinza(s, p) {
    if (s.agarra || s.apunta > 0.5 || !(p && p.sobre) || ajuste) return; const u = Manos.umbrales(), tope = Math.max(u.entra + 0.12, u.abierto * 0.72), k = entre((tope - s.r) / (tope - u.entra), 0, 1); if (k < 0.12) return;
    g.save(); g.lineCap = 'round'; g.lineWidth = 7; g.strokeStyle = 'rgba(12,12,14,.55)'; g.beginPath(); g.arc(s.vx, s.vy, 17, 0, TAU); g.stroke();
    g.lineWidth = 4; g.strokeStyle = k > 0.92 ? (p.sobre.color ? p.sobre.color() : '#fff') : '#fff'; g.beginPath(); g.arc(s.vx, s.vy, 17, -Math.PI / 2, -Math.PI / 2 + TAU * k); g.stroke(); g.restore();
  }

  /* ---------- ajuste a la mano de cada persona ----------
     Dos pasos cortos: la mano abierta y la pinza. Con eso los límites para tomar salen de tu mano y no de una mano típica. */
  function mediana(l) { const o = l.slice().sort((a, b) => a - b); return o.length ? o[o.length >> 1] : 0; }
  function ajustarManos(auto) {
    if (Manos.estado !== 'lista') { decir('Prende la cámara primero para ajustar la mesa a tu mano.', 5); return; }
    if (ajuste) return; for (const p of punt.values()) if (p.toma) soltar(p); abrir('ajustes', false);
    ajuste = { fase: 'abierta', t0: performance.now(), visto: 0, abierto: 0, auto }; Manos.calibrar('abierta'); S.luz = new Set();
    decir('Muestra una mano abierta a la cámara, con los dedos separados.', 0, { p: 'Ajuste 1/2', boton: auto ? 'Ahora no' : 'Cancelar', hacer: () => terminarAjuste() });
  }
  function terminarAjuste(texto) { const a = ajuste; ajuste = null; Manos.calibrar(null); if (a && a.auto) recordar({ ajusteVisto: 1 }); texto ? decir(texto, 6) : callar(); if (!texto && guia) mostrarPaso(); }
  function revisarAjuste(ms) {
    const a = ajuste; if (!a) return; const c = Manos.calibracion; if (!c) { ajuste = null; return; }
    const m = c.muestras, ahora = ms / 1000; if (m.length && !a.visto) a.visto = ms; const espera = a.visto ? ms - a.visto : 0;
    if (ms - a.t0 > 20000) { terminarAjuste('No alcancé a ver bien tu mano. Puedes probar de nuevo en Ajustes, con más luz.'); return; }
    if (a.fase === 'abierta') {
      const ok = m.filter(x => x.e && ahora - x.t < 1.5).map(x => x.r); if (espera < 900 || ok.length < 12) return;
      a.abierto = mediana(ok); a.fase = 'pinza'; a.t0 = ms; a.visto = 0; Manos.calibrar('pinza');
      decir('Ahora junta la punta del pulgar con la del índice y mantenla así.', 0, { p: 'Ajuste 2/2', boton: a.auto ? 'Ahora no' : 'Cancelar', hacer: () => terminarAjuste() });
    } else {
      const ok = m.filter(x => x.r < a.abierto * 0.5 && ahora - x.t < 1.5).map(x => x.r); if (espera < 700 || ok.length < 12) return;
      const cerrado = mediana(ok.sort((x, y) => x - y).slice(0, Math.ceil(ok.length * 0.7)));
      if (a.abierto - cerrado < 0.25) { a.fase = 'abierta'; a.t0 = ms; a.visto = 0; Manos.calibrar('abierta'); decir('No noté bien la diferencia. Abre otra vez la mano, bien estirada.', 0, { p: 'Ajuste 1/2', boton: 'Cancelar', hacer: () => terminarAjuste() }); return; }
      Manos.cfg.cal = { cerrado: +cerrado.toFixed(3), abierto: +a.abierto.toFixed(3), dia: new Date().toLocaleDateString('es-CL') }; guardarManos(); pintarAjuste();
      terminarAjuste(); decir('Listo, la mesa quedó ajustada a tu mano. Acerca la mano a una perilla y mira cómo se llena el anillo al juntar los dedos.', 7);
    }
  }
  function pintarAjuste() { const c = Manos.cfg.cal, e = $('#ajuste-nota'); if (e) e.textContent = c ? 'Ajustada a tu mano' + (c.dia ? ' el ' + c.dia : '') + '. Repite el ajuste si cambias de luz o de cámara.' : 'Todavía usa las medidas de una mano típica.'; }

  /* ---------- cuadro a cuadro ---------- */
  let tAntes = 0, tRitmo = 0, ritmo = 16, revisado = 0, subidas = 0, medio = false, vez = 0, tGesto = 0, dibujados = 0, ritmoVisto = 60, tVisto = 0, nVisto = 0;
  ['pointermove', 'pointerdown', 'keydown', 'wheel', 'resize'].forEach(n => addEventListener(n, () => { tGesto = performance.now(); }, { passive: true }));
  /* Si el equipo no alcanza a dibujar fluido, primero se dibuja cuadro por medio y después se baja un poco la
     nitidez: lo primero es que las manos respondan. */
  function medirRitmo(ms) {
    const d = ms - tRitmo; tRitmo = ms; if (d > 0 && d < 400) ritmo += (Math.min(d, 90) - ritmo) * 0.03; if (ms - tVisto > 1000) { ritmoVisto = Math.round((dibujados - nVisto) * 1000 / (ms - tVisto)); tVisto = ms; nVisto = dibujados; }
    if (ms - revisado < 2500 || est.A.cargando || est.B.cargando || ['bajando', 'preparando', 'pidiendo'].includes(Manos.estado)) return; const antes = revisado; revisado = ms; if (!antes) return;
    if (ritmo > 23) { if (!medio) medio = true; else if (calidad > 0.7) { calidad = Math.max(0.7, calidad - 0.15); medir(); } subidas = 0; ritmo = 17; }
    else if (ritmo < 17.6 && ++subidas > 12 && (medio || calidad < 1)) { subidas = -40; if (calidad < 1) { calidad = Math.min(1, calidad + 0.15); medir(); } else medio = false; }
  }
  /* Nadie está tocando nada y no suena nada: se dibuja apenas, para no gastar equipo de más */
  const padsVivos = () => Motor.rej.corre || Motor.rej.cortes.some(x => x >= 1 || x === -1) || X.brillo.some(b => b > performance.now()); // con los pads callados también descansa
  function saltar(ms) {
    vez++; if (est.A.girando || est.B.girando || est.A.cargando || est.B.cargando || Manos.estado === 'lista' || (mesa.id === 'pads' && padsVivos()) || Motor.grabando()) return medio && vez % 2;
    if (ms - tGesto < 1500 || !$('#inicio').hidden) return false; return vez % (S.luz.size ? 3 : 12);
  }
  function cuadro(ms) {
    if (enEstudio) { parado = true; return; } requestAnimationFrame(cuadro); if (!mesa || !lienzo.width) return; medirRitmo(ms); if (saltar(ms)) return; const dt = Math.min(0.1, (ms - tAntes) / 1000 || 0.016); tAntes = ms; dibujados++;
    Manos.avanzar(dt); for (const s of Manos.ran) if (s.viva) { const p = punt.get(s.id) || nuevo(s.id, 'mano'); p.fijo = s.cerrando; mover(p, s.vx, s.vy, s.vg); contarleALaMano(s, p); } gestoAlza(ms); actualizar(dt); revisarAjuste(ms); revisarGuia();
    if (sucia) { const k = esc * dpr; capa.width = Math.ceil((mesa.ancho + 40) * k); capa.height = Math.ceil((mesa.alto + 40) * k); gc.setTransform(k, 0, 0, k, 10 * k, 10 * k); Mesas.pintarFondo(gc, mesa); sucia = false; capaV = null; }
    S.marcados = new Set(); for (const p of punt.values()) if (p.sobre && !p.toma && p.clase !== 'dedo') S.marcados.add(p.sobre);
    g.setTransform(esc * dpr, 0, 0, esc * dpr, 0, 0); const hay = seVe = pintarEscena(); if (forma !== 'baja') pintarTitulos(hay); pintarBanda();
    const bom = quieto.matches ? 0 : Math.max(0, claro - 0.2) * 5; g.save(); g.translate(ox, oy + bom); g.drawImage(capa, -10, -10, capa.width / esc / dpr, capa.height / esc / dpr); Mesas.pintar(g, mesa, S); if (Auto.on) pintarMovidos(); g.restore(); if (forma === 'baja') pintarTitulos(hay); pintarPunteros();
    if (!$('#inicio').hidden) pintarDemo(ms);
    const gr = Motor.grabando(); if (gr) { copiar(); const t = (innerWidth <= 480 ? '' : 'Detener ') + reloj(gr); if ($('#bgrabar span').textContent !== t) $('#bgrabar span').textContent = t; }
  }

  /* ---------- avisos sobre cinta ---------- */
  let tCinta = 0; const cin = $('#cinta');
  function decir(t, seg, op) { if (enEstudio && estudioListo) { Estudio.avisar(t, seg || 8, op && op.boton, op && op.hacer && (() => { irA('dj'); op.hacer(); })); Estudio.refrescar(); return; } clearTimeout(tCinta); cin.textContent = ''; if (op && op.p) { const s = document.createElement('span'); s.className = 'p'; s.textContent = op.p; cin.append(s); } cin.append(t); if (op && op.boton) { const b = document.createElement('button'); b.textContent = op.boton; b.onclick = op.hacer; cin.append(b); } cin.hidden = false; ubicarCinta(); if (seg) tCinta = setTimeout(() => { if (ajuste) return; callar(); if (guia) mostrarPaso(); }, seg * 1000); }
  const callar = () => { clearTimeout(tCinta); cin.hidden = true; medioAviso = 0; };

  /* ---------- guía: la primera mezcla ---------- */
  const PASOS = [
    { t: 'Dale play al plato A.', luz: ['A.play'], ok: () => est.A.girando && est.A.pos > Motor.sr },
    { t: 'Corta los graves de B: toma la perilla y bájala.', dedo: 'Corta los graves de B: pon el dedo en la perilla y arrastra hacia abajo.', luz: ['B.gra'], ok: () => mez.B.gra < 0.1 },
    { t: 'Dale play al plato B. Entra solo, justo a tiempo.', luz: ['B.play'], ok: () => est.B.girando && est.B.pos > Motor.sr * 2 },
    { t: 'Ahora con las dos manos: baja los graves de A mientras subes los de B.', dedo: 'Ahora con dos dedos: baja los graves de A mientras subes los de B.', luz: ['A.gra', 'B.gra'], ok: () => mez.A.gra < 0.15 && mez.B.gra > 0.4 },
    { t: 'Baja el volumen de A hasta el fondo.', luz: ['A.vol'], ok: () => mez.A.vol < 0.06 },
    { t: 'Abre una mano sobre la mesa, súbela de a poco y bájala de golpe.', luz: [], camara: true, ok: () => alzas > (guia.alzas || 0) }
  ];
  let guia = null, ajuste = null;
  function empezarGuia() {
    pararAuto(true);    if (mesa.id !== 'controlador') elegirMesa('controlador'); if (est.A.girando) Motor.orden('A', { o: 'cue', v: true }); if (est.B.girando) Motor.orden('B', { o: 'cue', v: true });
    IDS.forEach(i => { ['alt', 'med', 'gra', 'fil'].forEach(k => Motor.poner(k, i, 0.5)); Motor.poner('vol', i, 0.85); Motor.poner('eco', i, 0); Motor.poner('sala', i, 0); if (!X.sync[i]) X.alternarSync(i); }); Motor.poner('cruce', null, 0.5); guia = { i: 0, t: 0, alzas }; mostrarPaso();
  }
  const pasos = () => PASOS.filter(p => !p.camara || Manos.estado === 'lista');
  const conLosDedos = () => conDedo.matches && Manos.estado !== 'lista';
  function mostrarPaso() { const l = pasos(), p = l[guia.i]; if (mesa.id !== 'pads' && p.luz.some(k => !mesa.porId.has(k))) X.irAPestana('mezcla'); S.luz = new Set(p.luz); decir(p.dedo && conLosDedos() ? p.dedo : p.t, 0, { p: guia.i + 1 + '/' + l.length, boton: 'Salir', hacer: () => terminarGuia() }); }
  function terminarGuia(t) { guia = null; S.luz = new Set(); recordar({ guia: 1 }); t ? decir(t, 8) : callar(); }
  function revisarGuia() { if (!guia || ajuste) return; const l = pasos(); if (!l[guia.i]) return; if (l[guia.i].ok()) { guia.t += 1; if (guia.t > 14) { guia.i++; guia.t = 0; guia.alzas = alzas; guia.i >= l.length ? terminarGuia(forma === 'grande' ? 'Listo: esa fue tu primera mezcla. Carga tus canciones en Música y sigue.' : 'Listo: esa fue tu primera mezcla. Toca el nombre de una canción para poner otra.') : mostrarPaso(); } } else guia.t = 0; }

  /* ---------- partida ---------- */
  function despertar() { const c = Motor.ctx; if (c && c.state !== 'running' && c.state !== 'closed') c.resume().catch(() => {}); } // en iPhone una llamada lo deja 'interrupted'
  ['pointerup', 'touchend', 'click', 'keydown'].forEach(n => addEventListener(n, () => { if (!Motor.listo) return; despertar(); Motor.destapar(); }, { capture: true, passive: true })); // al tocar con el dedo, el permiso para sonar llega recién cuando se levanta
  function cerrarInicio() { $('#inicio').hidden = true; if (!memo.guia) empezarGuia(); }
  $('#imouse').onclick = () => { Motor.iniciar(); despertar(); cerrarInicio(); }; $('#iauto').onclick = () => empezarAuto();
  $('#icam').onclick = $('#bcam').onclick = () => { Motor.iniciar(); despertar(); if (Manos.estado === 'lista') Manos.apagar(); else Manos.encender(); };
  const SIN_PERMISO = 'La cámara no tiene permiso aquí. Si acabas de permitirla, vuelve a tocar el botón. ', EN_APP = 'La app de Claude no deja usar la cámara: para mezclar con las manos en el aire, abre esta página en el navegador o en tu computador.';
  const PORQUE = { NotAllowedError: SIN_PERMISO + 'Si no, abre esta página en Chrome y acepta el permiso.', NotFoundError: 'No encontré ninguna cámara conectada.', NotReadableError: 'Otra aplicación está usando la cámara. Ciérrala y prueba de nuevo.', SinCamara: 'Este navegador no deja usar la cámara aquí. Abre la página en Chrome.' };
  const razon = e => conDedo.matches && e.nombre === 'NotAllowedError' ? SIN_PERMISO + EN_APP : conDedo.matches && e.nombre === 'SinCamara' ? EN_APP : PORQUE[e.nombre] || 'No se pudo prender la cámara (' + (e.mensaje || e.nombre || 'error desconocido') + ').';
  /* en el teléfono se mezcla tocando: las manos frente a la cámara quedan como segunda opción, y donde no hay cámara no se ofrecen */
  function prepararInicio() { if (!conDedo.matches) return; const t = $('#imouse'), c = $('#icam'); t.textContent = 'Empezar a mezclar'; t.className = 'b1'; c.className = 'b2'; t.after(c); $('#iaviso').hidden = true; }
  function quitarCamara() { $('#bcam').hidden = $('#icam').hidden = $('#aj-manos').hidden = true; const a = $('#iaviso'); a.hidden = false; a.textContent = EN_APP; $('#imouse').className = 'b1'; }
  /* dentro de la app de Claude la página puede preguntar si hay cámara y micrófono. Si no se sabe, se ofrecen igual, y si no se puede se explica */
  let sinMicro = false; prepararInicio(); if (conDedo.matches) (async () => { // en un computador no se esconde nada: ahí la cámara casi siempre se puede
    try { const p = window.claude && window.claude.use && await window.claude.use('permissions'); if (!p || !p.state) return; const no = async k => { const e = await p.state(k); return (e && e.state || e) === 'unavailable'; }; if (await no('camera')) quitarCamara(); if (await no('microphone')) { sinMicro = true; if (estudioListo) Estudio.refrescar(); } } catch (_) { /* queda como estaba */ }
  })();
  /* La pantalla no se apaga mientras suena algo, se graba o las manos están en el aire: en un teléfono, al apagarse se corta la música.
     Algunos navegadores piden que la primera vez sea al tocar la pantalla */
  let vela = null; const haceFalta = () => Manos.estado === 'lista' || est.A.girando || est.B.girando || Motor.grabando() > 0 || estudioSuena(); const velaNo = document.featurePolicy && document.featurePolicy.allowsFeature && !document.featurePolicy.allowsFeature('screen-wake-lock'); let velaFalla = 0; function despierta(si) { if (!navigator.wakeLock || velaNo || velaFalla > 2) return; if (si && !vela) navigator.wakeLock.request('screen').then(v => { vela = v; velaFalla = 0; v.addEventListener('release', () => { vela = null; }); }).catch(() => { velaFalla++; }); else if (!si && vela) vela.release().catch(() => {}); }
  addEventListener('pointerup', () => despierta(true), { once: true }); setInterval(() => { if (!document.hidden) despierta(haceFalta()); }, 4000);
  addEventListener('visibilitychange', () => { if (Motor.listo) Motor.destapar(!document.hidden); if (document.hidden) return; if (Motor.listo) despertar(); if (haceFalta()) despierta(true); }); // al volver de otra app o de una llamada
  let vistas = 0;
  Manos.en('estado', e => {
    const b = $('#icam'), a = $('#iaviso'), activa = !['apagada', 'error'].includes(e.estado); $('#bcam').setAttribute('aria-pressed', activa); b.disabled = activa && e.estado !== 'lista';
    if (e.estado === 'pidiendo') b.textContent = 'Acepta el permiso…'; else if (e.estado === 'bajando') b.textContent = 'Preparando ' + Math.round(e.p * 100) + ' %'; else if (e.estado === 'preparando') b.textContent = 'Casi listo…'; else b.textContent = 'Usar mis manos';
    a.classList.toggle('alerta', e.estado === 'error');
    if (e.estado === 'pidiendo') { a.hidden = false; a.textContent = 'La imagen de la cámara se procesa en tu equipo y no se envía a ninguna parte. Solo queda en un video si tú grabas.'; }
    if (e.estado === 'error') { const m = razon(e); a.hidden = false; a.textContent = m + (conDedo.matches ? ' Mientras, puedes mezclar tocando la pantalla.' : ' Mientras, puedes mezclar con el mouse.'); if ($('#inicio').hidden) decir(m, 9); }
    if (e.estado === 'lista' || e.estado === 'apagada') medir(); if (e.estado === 'lista') despierta(true);
    if (e.estado === 'lista') { vistas = 0; tLista = performance.now(); avisoLuz = false; listarCamaras(); if (!$('#inicio').hidden) cerrarInicio(); if (!guia) decir('Muestra tus manos a la cámara.', 6); }
    if (e.estado === 'apagada') { if (ajuste) terminarAjuste(); gestoAlza(performance.now()); if (guia) guia.i = Math.min(guia.i, pasos().length - 1); }
    if (['bajando', 'preparando'].includes(e.estado) && $('#inicio').hidden) decir('Preparando la detección de manos' + (e.p ? ': ' + Math.round(e.p * 100) + ' %' : ''), 0);
  });
  let avisoManos = 0;
  let palmaM = 0.1, avisoDist = 0, tLista = 0, avisoLuz = false;
  Manos.en('cuadro', c => {
    const t = performance.now(); // con poca luz las cámaras bajan solas a 10 o 15 cuadros por segundo, y ahí el retraso no lo arregla ningún programa
    if (!avisoLuz && !ajuste && t - tLista > 9000 && Manos.fpsCam > 2 && Manos.fpsCam < 19) { avisoLuz = true; decir('Con esta luz tu cámara va a solo ' + Math.round(Manos.fpsCam) + ' cuadros por segundo. Prende otra luz y las manos van a responder mejor.', 8); }
    if (c.n) {
      if (!vistas++) { if (!Manos.cfg.cal && !memo.ajusteVisto) setTimeout(() => ajustarManos(true), 600); else if (!guia) { callar(); pistaPads(); } }
      avisoManos = t; palmaM += (c.palma - palmaM) * 0.05; // qué tan grande se ve la mano: dice si estás muy cerca o muy lejos
      if (!ajuste && t - avisoDist > 25000 && vistas > 90) { if (palmaM < 0.045) { avisoDist = t; decir('Te veo lejos: acércate un poco a la cámara para que tome mejor.', 5); } else if (palmaM > 0.3) { avisoDist = t; decir('Estás muy cerca: aléjate un poco para que la mano entera quepa en la imagen.', 5); } }
    } else if (vistas && t - avisoManos > 9000) { avisoManos = t + 20000; decir('No veo tus manos. Aléjate un poco o busca más luz.', 5); }
  });
  Motor.en('error', e => { if (Auto.on && Auto.fallo(e.pista)) decir('No pude abrir “' + e.pista.nombre + '”, así que sigo con la próxima.', 6); else decir('No pude abrir “' + e.pista.nombre + '”. Prueba con ' + (e.pista.audius ? 'otra canción.' : 'otro archivo.'), 6); });
  Motor.en('lejos', m => decir('El tempo de estos temas es muy distinto (' + coma(m.a, 0) + ' y ' + coma(m.b, 0) + ' bpm), así que suenan sin sincronizar.', 6));
  Motor.en('fin', m => { if (!guia && !Auto.on) decir('Se acabó el tema del plato ' + m.id + '.', 4); });
  Motor.en('cargado', ({ id, pista }) => { guardarTema(pista); Motor.orden(id, { o: 'sync', v: X.sync[id] }); Motor.orden(id, { o: 'cuantizar', v: cuantizar }); Motor.orden(id, { o: 'tono', v: tono }); Motor.pad({ o: 'cuantizar', v: cuantizar }); pintarLista(); pintarAd(); });
  Motor.en('cargando', () => { pintarLista(); if (sp.abierto) pintarSp(); pintarAd(); });

  /* dibujo de la tarjeta de inicio: una mano que toma y mueve una perilla */
  const POSES = { abierta: [-0.43,1.45,-0.15,1.22,0.04,0.91,0.17,0.62,0.29,0.41,-0.35,0.46,-0.3,0.06,-0.29,-0.19,-0.29,-0.41,-0.6,0.46,-0.71,0.03,-0.78,-0.24,-0.86,-0.46,-0.8,0.56,-1.01,0.23,-1.15,0.01,-1.26,-0.19,-0.95,0.73,-1.18,0.54,-1.32,0.41,-1.44,0.28], pellizco: [-0.54,1.18,-0.27,0.9,-0.06,0.6,0.06,0.32,0.05,0.06,-0.5,0.23,-0.38,-0.1,-0.2,-0.13,-0.05,-0.06,-0.71,0.18,-0.74,-0.28,-0.7,-0.58,-0.67,-0.83,-0.91,0.23,-1.01,-0.19,-1.01,-0.47,-0.98,-0.7,-1.1,0.36,-1.32,0.08,-1.43,-0.13,-1.49,-0.33] }; // 21 puntos de una mano
  function pintarDemo(ms) {
    const c = $('#demo'), w = c.clientWidth, h = c.clientHeight, k = Math.min(devicePixelRatio || 1, 2); if (!w || !POSES.abierta.length) return; if (c.width !== Math.round(w * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
    const q = c.getContext('2d'); q.setTransform(k, 0, 0, k, 0, 0); const t = quieto.matches ? 2.2 : (ms / 1000) % 5, s = u => u * u * (3 - 2 * u), cierre = t < 0.9 ? 0 : t < 1.3 ? s((t - 0.9) / 0.4) : t < 3.6 ? 1 : t < 4 ? 1 - s((t - 3.6) / 0.4) : 0, vuelta = t < 1.4 ? 0 : t < 3.4 ? s((t - 1.4) / 2) : 1, vis = t > 4.3 ? s((t - 4.3) / 0.7) : 0, v = vuelta * (1 - vis);
    q.fillStyle = S.p.A.color; q.fillRect(0, 0, w, h); q.fillStyle = S.p.B.color; q.beginPath(); q.moveTo(w, 0); q.lineTo(w * (0.62 - 0.24 * v), 0); q.lineTo(w * (0.62 - 0.24 * v), h); q.lineTo(w, h); q.fill(); q.fillStyle = TINTA; q.fillRect(w * (0.62 - 0.24 * v) - 2.5, 0, 5, h);
    const R = h * 0.27, x = w / 2, y = h * 0.52, a0 = Math.PI * 0.75, a = a0 + Math.PI * 1.5 * (0.12 + 0.76 * v); q.lineCap = 'round'; q.lineWidth = 9; q.strokeStyle = 'rgba(18,18,20,.25)'; q.beginPath(); q.arc(x, y, R * 1.32, a0, a0 + Math.PI * 1.5); q.stroke(); q.strokeStyle = '#fff'; q.beginPath(); q.arc(x, y, R * 1.32, a0, a); q.stroke(); q.fillStyle = 'rgba(12,8,14,.32)'; q.beginPath(); q.arc(x + 6, y + 9, R, 0, 7); q.fill(); const d = q.createLinearGradient(x - R, y - R, x + R, y + R); d.addColorStop(0, '#3a3a3f'); d.addColorStop(1, '#141416'); q.fillStyle = d; q.beginPath(); q.arc(x, y, R, 0, 7); q.fill(); q.strokeStyle = '#fff'; q.lineWidth = 6; q.beginPath(); q.moveTo(x + Math.cos(a) * R * 0.35, y + Math.sin(a) * R * 0.35); q.lineTo(x + Math.cos(a) * R * 0.82, y + Math.sin(a) * R * 0.82); q.stroke();
    const p = POSES.abierta.map((n, i) => n + (POSES.pellizco[i] - n) * cierre), g1 = (v - 0.5) * 1.1, cs = Math.cos(g1), sn = Math.sin(g1), z = p.map((_, i) => i % 2 ? p[i - 1] * sn + p[i] * cs : p[i] * cs - p[i + 1] * sn); Manos.guante(q, z, x + (1 - cierre) * 16, y - (1 - cierre) * 6, { alto: h * 0.5, agarra: cierre > 0.8, relleno: 0.3 });
  }

  /* ---------- paneles ---------- */
  function abrir(id, si) { const p = $('#' + id), v = si === undefined ? p.hidden : si; ['musica', 'ajustes'].forEach(i => { $('#' + i).hidden = i === id ? !v : true; $('#b' + i).setAttribute('aria-expanded', i === id && v); }); if (v) { p.querySelector('.x').focus({ preventScroll: true }); if (id === 'ajustes') listarCamaras(); } medir(); /* en una pantalla ancha, el panel le quita espacio a la mesa */ }
  $('#bmusica').onclick = () => abrir('musica'); $('#bajustes').onclick = () => abrir('ajustes');
  document.querySelectorAll('[data-cierra]').forEach(b => { b.onclick = () => { const p = $('#' + b.dataset.cierra); if (p.id === 'fin') { p.hidden = true; $('#vfin').pause(); } else abrir(p.id, false); }; });
  $('#bguia').onclick = () => { Motor.iniciar(); despertar(); $('#inicio').hidden = true; guia ? terminarGuia() : empezarGuia(); };
  $('#bpantalla').onclick = pantalla; function pantalla() { document.fullscreenElement ? document.exitFullscreen() : $('#app').requestFullscreen && $('#app').requestFullscreen().catch(() => decir('Aquí no se puede usar pantalla completa.', 4)); }
  $('#archivos').onchange = e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) { Motor.iniciar(); despertar(); entrar(l); } };
  $('#carpeta').onchange = e => { const l = [...e.target.files]; e.target.value = ''; if (!l.length) return; Motor.iniciar(); despertar(); entrar(l, { carpeta: (l[0].webkitRelativePath || '').split('/')[0] || 'tu carpeta' }); $('#sp-nota').hidden = true; $('#sp-carpeta').textContent = 'Elegir otra carpeta'; };
  document.querySelectorAll('[data-carpeta]').forEach(b => { b.onclick = () => $('#carpeta').click(); });
  $('#mirando-no').onclick = () => { miradas.length = 0; clearTimeout(tMirar); pintarMirando(); decir('Listo, ya no miro esa carpeta. Lo guardado sigue aquí.', 4); };
  /* al arrastrar un archivo sobre la mesa se marca dónde va a quedar: un pad, un plato o la biblioteca */
  let tArrastre = 0, sobreQue = '';
  function destino(e) {
    if (tapada() || !$('#inicio').hidden || !e.target.closest || !e.target.closest('#escena')) return {}; const p = { x: 0, y: 0, clase: 'mouse', sobre: null }; [p.x, p.y] = enEscena(e); const c = buscar(p); if (c && /^corte\d+$/.test(c.id)) return { pad: +c.id.slice(5), luz: c.id }; return { plato: p.x < W / 2 ? 'A' : 'B' };
  }
  function finArrastre() { clearTimeout(tArrastre); if (!sobreQue) return; sobreQue = ''; $('#suelta').classList.remove('si'); S.luz = new Set(guia ? pasos()[guia.i].luz : []); guia ? mostrarPaso() : callar(); }
  addEventListener('dragover', e => {
    if (![...e.dataTransfer.types].includes('Files')) return; e.preventDefault(); if (enEstudio) { if (estudioListo) Estudio.sobre(); return; } clearTimeout(tArrastre); tArrastre = setTimeout(finArrastre, 400); const d = destino(e), q = d.pad !== undefined ? 'p' + d.pad : d.plato || 'm'; if (q === sobreQue) return; sobreQue = q; $('#suelta').classList.add('si'); S.luz = new Set(d.luz ? [d.luz] : []);
    decir(d.pad !== undefined ? 'Suéltalo aquí y queda en el pad ' + (d.pad + 1) + '.' : d.plato && !suena(d.plato) ? 'Suéltalo: se guarda, y si es una canción va al plato ' + d.plato + '.' : 'Suéltalo y queda guardado en tu música.', 0);
  });
  addEventListener('drop', e => { e.preventDefault(); if (enEstudio) { if (!estudioListo) return; Estudio.sobre(false); const dt = e.dataTransfer, dir = [...dt.items].some(i => { const x = i.webkitGetAsEntry && i.webkitGetAsEntry(); return x && x.isDirectory; }); if (dir || !dt.files.length) alSoltar(dt); else Estudio.traer([...dt.files]); return; } const d = destino(e); finArrastre(); Motor.iniciar(); despertar(); alSoltar(e.dataTransfer, d.pad !== undefined ? { pad: d.pad } : d.plato && !suena(d.plato) ? { plato: d.plato } : {}); });
  addEventListener('paste', e => { const l = [...((e.clipboardData || {}).files || [])]; if (!l.length || (tapada() && !(enEstudio && estudioListo))) return; e.preventDefault(); Motor.iniciar(); despertar(); enEstudio ? Estudio.traer(l) : entrar(l); }); // copiar un archivo y pegarlo aquí también sirve

  /* bajo cada nombre van sus acciones. Las que se usan poco se abren con "Más" */
  let masDe = null, editando = null; // de qué fila están abiertas, y a cuál se le está cambiando el nombre
  const repintarMusica = () => { pintarLista(); pintarSonidos(); pintarListaAuto(); };
  function acciones(k, nombre, l, mas) {
    const d = document.createElement('div'), poner = (t, id, et, f) => { const q = document.createElement('button'); q.className = 'quita'; q.textContent = t; q.dataset.k = k + id; q.setAttribute('aria-label', et); q.onclick = f; d.append(q); return q; }; d.className = 'enl' + (mas && masDe === k ? ' abierto' : '');
    for (const [t, id, et, f] of l) poner(t, id, et, f); if (mas) { const v = masDe === k, q = poner(v ? 'Menos' : 'Más', 'm', 'Más opciones para ' + nombre, () => { masDe = v ? null : k; repintarMusica(); }); q.setAttribute('aria-expanded', v); if (v) for (const [t, id, f] of mas) poner(t, id, t + ': ' + nombre, f); } return d;
  }
  function campoNombre(x, alCambiar) {
    const i = document.createElement('input'); i.type = 'text'; i.maxLength = 60; i.value = x.nombre; i.dataset.k = 'nombre'; i.setAttribute('aria-label', 'Nombre nuevo'); i.className = 'nombre'; let ya = false;
    const fin = si => { if (ya) return; ya = true; editando = null; const v = i.value.trim(); if (si && v && v !== x.nombre) { x.nombre = v; alCambiar(); } const k = masDe; repintarMusica(); const q = k && [...document.querySelectorAll('.lista [data-k]')].find(b => b.dataset.k === k + 'm'); if (q) q.focus({ preventScroll: true }); };
    i.onkeydown = e => { if (e.key !== 'Enter' && e.key !== 'Escape') return; e.preventDefault(); /* si no, el Enter también aprieta el botón que recibe el foco */ e.stopPropagation(); fin(e.key === 'Enter'); }; i.onblur = () => { if (i.isConnected) fin(true); }; return i;
  }
  const editar = x => { editando = x; repintarMusica(); const i = document.querySelector('.lista input.nombre'); if (i) { i.focus(); i.select(); } };
  /* una fila: disco, nombre, detalle y los botones para llevarla al plato A o B */
  function fila(o) {
    const li = document.createElement('li'), d = document.createElement('span'), n = document.createElement('div'), edita = o.tema && editando === o.tema, b = edita ? campoNombre(o.tema, () => { guardarTema(o.tema); cruzar(); pintarSp(); }) : document.createElement(o.url ? 'a' : 'b'), s = document.createElement('small'), r = document.createElement('div'); d.className = o.tema ? 'd' : 'd no'; if (o.tema) li.style.setProperty('--c', o.tema.color); if (!edita) b.textContent = o.nombre; if (o.url) { b.href = o.url; b.target = '_blank'; b.rel = 'noopener'; } s.textContent = o.detalle; n.append(b, s); r.className = 'r';
    if (o.tema) for (const id of IDS) { const q = document.createElement('button'); q.textContent = id; q.dataset.k = o.k + id; q.setAttribute('aria-label', 'Cargar ' + o.nombre + ' en el plato ' + id); q.setAttribute('aria-pressed', est[id].pista === o.tema); q.onclick = () => { despertar(); cargar(id, o.tema, o.cola); }; r.append(q); }
    if (o.calce) { const z = document.createElement('span'); z.className = 'cz'; s.append(z); li._z = z; li._c = o.calce; }
    if (o.acciones) n.append(acciones(o.k, o.nombre, o.acciones, o.mas));
    li.append(d, n, r); li._s = s; li._r = r; return li;
  }
  const ICONO = { toca: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/></svg>', para: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="7" width="10" height="10" rx="1.5" fill="currentColor" stroke="none"/></svg>' };
  /* la fila de un sonido: escucharlo, su nombre y el pad donde está */
  function filaSonido(s) {
    const li = document.createElement('li'), p = document.createElement('button'), n = document.createElement('div'), r = document.createElement('div'), q = document.createElement('button'), k = 's' + s.clave, va = sonando === s.clave, pad = padDe(s), edita = editando === s, sueltoAun = suelta(s); li.style.setProperty('--c', s.color); li.className = 'son';
    p.className = 'toca-son'; p.innerHTML = va ? ICONO.para : ICONO.toca; p.dataset.k = k + 'p'; p.setAttribute('aria-label', (va ? 'Parar ' : 'Escuchar ') + s.nombre); p.onclick = () => { despertar(); escucharSonido(s); };
    const b = edita ? campoNombre(s, () => { const c = Cortador.corto(s.nombre); X.cortes.forEach((x, i) => { if (x && x.sonido === s.clave) { x.nombre = c; x.cancion = s.nombre; Memoria.guardarCorte(x); } }); rehacerPads(); if (s.guardado) guardarSonido(s); }) : document.createElement('b'), d = document.createElement('small'); if (!edita) b.textContent = s.nombre;
    d.textContent = (s.ritmo ? 'loop de ' + s.ritmo.pulsos + ' · ' + coma(s.ritmo.bpm, s.ritmo.bpm % 1 ? 1 : 0) + '\u00a0bpm' : coma(s.dur, s.dur < 9.95 ? 1 : 0) + '\u00a0s'); const det = document.createElement('div'); det.className = 'det'; n.append(b, det); det.append(d,
      acciones(k, s.nombre, [], [['Cambiar nombre', 'n', () => editar(s)], ...(s.dur > 6 ? [['Usar como canción', 'x', () => pasarACancion(s)]] : []), ['Quitar', 'q', () => quitarSonido(s)]]));
    r.className = 'r'; q.className = 'chico'; q.dataset.k = k + 'a';
    if (sueltoAun) { q.textContent = 'Guardar'; q.setAttribute('aria-label', 'Guardar ' + s.nombre); q.onclick = async () => { despertar(); const i = await sonidoAPad(s, undefined, true); decir('“' + s.nombre + '” quedó guardado' + (i >= 0 ? ' en el pad ' + (i + 1) + '.' : '.'), 5); }; }
    else { q.textContent = pad >= 0 ? 'Pad ' + (pad + 1) : 'Al pad'; q.setAttribute('aria-pressed', pad >= 0); q.setAttribute('aria-label', pad >= 0 ? s.nombre + ' está en el pad ' + (pad + 1) + '. Sacarlo' : 'Poner ' + s.nombre + ' en un pad'); q.onclick = async () => { despertar(); if (pad >= 0) { X.cortes.forEach((c, i) => { if (c && c.sonido === s.clave) vaciarPad(i); }); rehacerPads(); pintarSonidos(); decir('El pad ' + (pad + 1) + ' quedó vacío. El sonido sigue guardado.', 4); return; } const i = await sonidoAPad(s); if (i >= 0) decir('“' + s.nombre + '” quedó en el pad ' + (i + 1) + '.', 4, mesa.id === 'pads' ? {} : { boton: 'Ir a los pads', hacer: () => { X.elegirBanco('cortes'); elegirMesa('pads'); } }); }; }
    r.append(q); li.append(p, n, r); return li;
  }
  /* al volver a pintar una lista, el foco del teclado queda en el mismo botón */
  function repintar(ul, filas) { if (editando && ul.querySelector('input.nombre:focus')) return; /* no se interrumpe a quien está escribiendo */ const a = document.activeElement, k = a && ul.contains(a) && a.dataset.k; ul.replaceChildren(...filas); if (k) { const q = [...ul.querySelectorAll('[data-k]')].find(x => x.dataset.k === k); if (q) q.focus({ preventScroll: true }); } }
  const TOPE = 60;
  const filtro = id => { const q = Parejas.plano($(id).value).split(' ').filter(Boolean); return x => q.every(p => x.includes(p)); };
  /* el título de cada grupo; el de lo que está en tu carpeta lleva el botón para guardarlo todo */
  function grupo(t, sueltos, guardarlos) { const h = document.createElement('li'); h.className = 'grupo'; h.append(t); if (sueltos) { const p = sueltos.reduce((s, x) => s + x.archivo.size, 0), q = document.createElement('button'); q.className = 'quita'; q.textContent = 'Guardar todo' + (p > 5e7 ? ' (' + peso(p) + ')' : ''); q.dataset.k = 'todo' + t; q.onclick = guardarlos; h.append(q); } return h; }
  const peso = b => b >= 1e9 ? coma(b / 1e9, 1) + ' GB' : Math.max(1, Math.round(b / 1e6)) + ' MB', deCarpeta = l => { const n = [...new Set(l.map(x => x.carpeta))]; return 'En ' + (n.length === 1 ? '“' + n[0] + '”' : 'tus carpetas') + ', sin guardar'; };
  async function guardarTodo(l, guarda) { const p = l.reduce((s, x) => s + x.archivo.size, 0); if (await Memoria.espacio() < p * 1.1) { decir('No cabe todo: son ' + peso(p) + '. Guarda solo lo que más uses.', 6); return; } decir('Guardando ' + l.length + '…', 0); await Promise.all(l.map(guarda)); repintarMusica(); medirPropias(); decir('Listo, quedó todo guardado.', 4); }
  /* marcar el ritmo: sigues la canción tocando un botón, y de ahí sale a qué tempo va. El primer toque es el 1 del compás */
  const marca = { id: '', t: null, l: [], dedo: 0, calla: 0, lista: null }, /* dedo: cuándo bajó, para no contar dos veces el mismo toque (con el teclado llega solo el clic). calla: hasta cuándo no cuentan los toques que sobran */ CUANTOS = 8, oigo = id => Motor.posicion(id) - (Motor.ctx && Motor.ctx.outputLatency || 0) * Motor.sr * Math.max(0, est[id].vel || 0); // lo que suena en este momento en el parlante
  const dice = (id, t) => marca.id !== id || marca.t !== t ? 'Marcar el ritmo' : marca.l.length ? marca.l.length + ' de ' + CUANTOS : 'Tócame con cada golpe';
  async function calzar(t, toques, fijar) { const r = await Motor.pedir({ tipo: 'marcado', toques, golpes: t.golpes || null, sr: t.sr, largo: t.largo }).catch(() => null); if (!r || r.malo) return decir('No pude seguir el ritmo. Prueba de nuevo, con un toque por cada golpe.', 5); marca.lista = t; fijar(r.bpm, r.ini, r.mapa); decir('Listo: “' + t.nombre + '” va a ' + coma(t.bpm, t.bpm % 1 ? 1 : 0) + '.', 4); }
  // al partir la canción aparecen cosas más arriba en la lista. Mientras marcas, el botón se queda en el mismo punto de la pantalla
  let ancla = null; for (const n of ['wheel', 'touchmove']) $('#musica').addEventListener(n, () => { ancla = null; }, { passive: true });
  function clavar(id, b) { const va = !!ancla; ancla = { id, y: b.getBoundingClientRect().top, hasta: performance.now() + 5000 }; if (!va) requestAnimationFrame(sostener); }
  function sostener() { const b = ancla && $('#marcar-' + ancla.id), m = $('#musica'); if (!b || performance.now() > ancla.hasta) { ancla = null; return; } const d = b.getBoundingClientRect().top - ancla.y; if (Math.abs(d) > 1) { m.scrollTop += d; ancla.y = b.getBoundingClientRect().top; } requestAnimationFrame(sostener); }
  function marcarRitmo(id, b, fijar) {
    const e = est[id], t = e.pista, m = marca; clavar(id, b); if (performance.now() < m.calla) return; if (m.id !== id || m.t !== t) Object.assign(m, { id, t, l: [] });
    if (!e.girando) { m.l = []; despertar(); Motor.iniciar(); X.alternar(id); } else { const p = oigo(id), u = m.l[m.l.length - 1]; if (m.l.length && (p < u || p - u > 1.7 * Motor.sr)) m.l = []; m.l.push(p); }
    if (m.l.length === CUANTOS) { const l = m.l; m.id = ''; m.l = []; m.calla = performance.now() + 1800; calzar(t, l, fijar); } b.textContent = dice(id, t);
  }
  function pintarLista() {
    const id = manda(), ref = id && est[id].pista, junto = porCalce && !!ref, nivel = junto ? new Map(temas.map(t => [t, t === ref ? 3 : calce(id, t.bpm, t)])) : null; $('#calzan').hidden = !ref; $('#calzan-nota').hidden = !junto; $('#lista').classList.toggle('junta', junto);
    const calza = filtro('#buscar'), todos = junto ? enOrden().sort((a, b) => nivel.get(b) - nivel.get(a)) : enOrden(), l = todos.filter(t => calza(Parejas.plano(t.nombre + ' ' + t.estilo))), sobran = l.length - TOPE, sueltos = l.filter(suelta), hayPropias = temas.some(x => x.archivo); $('#buscar').hidden = temas.length < 17;
    const filas = []; let antes = null; for (const t of l.slice(0, TOPE)) {
      const n = junto && nivel.get(t), g = junto ? ['Las demás', 'Calzan en ritmo', 'Calzan perfecto', 'Suena ahora'][n] : !t.archivo ? 'Temas incluidos' : t.audius ? 'De Audius, hasta que cierres la página' : suelta(t) ? deCarpeta(sueltos) : 'Tus canciones'; if (g !== antes && (hayPropias || junto)) filas.push(grupo(g, !junto && t.archivo && suelta(t) ? sueltos : null, () => guardarTodo(sueltos, guardarTema))); antes = g;
      const seg = t.largo ? t.largo / (t.sr || Motor.sr) : 0;
      filas.push(fila({ tema: t, k: t.id, nombre: t.nombre, url: t.audius ? t.audius.url : '', detalle: [t.estilo === 'Tu música' ? '' : t.estilo, t.bpm ? coma(t.bpm, t.bpm % 1 ? 1 : 0) + '\u00a0bpm' + (t.archivo && !Auto.seguro(t) ? ' por confirmar' : '') : t.midiendo ? 'midiendo el tempo…' : 'tempo por medir', elTono(t), seg ? reloj(seg) : ''].filter(Boolean).join(' · '), calce: { bpm: t.bpm, tema: t },
        acciones: t.audius ? [['Quitar', 'q', 'Quitar ' + t.nombre + ' de tu lista', () => quitarTema(t)]] : t.archivo && (suelta(t) ? [['Guardar', 'g', 'Guardar ' + t.nombre, () => { guardarTema(t); medirPropias(); }]] : [['Cortar un pedazo', 'c', 'Cortar un pedazo de ' + t.nombre + ' para un pad', () => cortarDe(t)]]),
        mas: !t.audius && t.archivo && [...(suelta(t) ? [['Cortar un pedazo', 'c', () => cortarDe(t)]] : []), ['Cambiar nombre', 'n', () => editar(t)], ...(seg && seg < 90 ? [['Usar como sonido', 'x', () => pasarASonido(t)]] : []), ['Quitar', 'q', () => quitarTema(t)]] }));
    }
    repintar($('#lista'), filas); marcarCalce(); pintarPeso(); pintarListaAuto();
    const m = $('#lista-mas'); m.textContent = sobran > 0 ? 'Hay ' + sobran + ' canciones más. Escribe arriba para encontrarlas.' : l.length ? '' : 'Ninguna canción se llama así.'; m.hidden = !m.textContent;
    // corregir el ritmo de canciones propias
    const z = $('#rejillas'); z.textContent = ''; for (const id of IDS) {
      const e = est[id], t = e.pista; if (!t || !t.archivo || !t.onda || (id === 'B' && t === est.A.pista)) continue; const c = document.createElement('div'); c.className = 'rej'; const h = document.createElement('h3'); h.textContent = 'Ritmo y tono de “' + t.nombre + '”'; h.style.margin = '0 0 8px'; const f = document.createElement('div'); f.className = 'f'; const duda = (!Auto.seguro(t) || marca.lista === t) && document.createElement('p'); if (duda) { duda.className = 'fino'; duda.textContent = marca.lista === t ? 'Listo, va a ' + coma(t.bpm, t.bpm % 1 ? 1 : 0) + '. Si no calza, márcalo de nuevo.' : 'De este ritmo no estoy seguro. Si no calza, toca «Marcar el ritmo» y síguelo: un toque por golpe, partiendo en el 1.'; }
      const fijar = (bpm, ini, mapa = null) => { t.bpm = entre(bpm, 40, 240); t.ini = ini; t.fijo = true; t.seguro = 1; t.mapa = mapa; if (e.pista === t) { e.bpm = t.bpm; e.ini = ini; Motor.orden(id, { o: 'rejilla', bpm: t.bpm, ini }); } pintarLista(); guardarTema(t); }, cuenta = (f, pos) => { const r = Auto.otraCuenta(t, f, pos); if (r.bpm >= 40 && r.bpm <= 240) fijar(r.bpm, r.ini, r.mapa); }; const i = document.createElement('input'); i.type = 'number'; i.step = '0.01'; i.id = 'bpm-' + id; i.value = Math.round(t.bpm * 100) / 100; i.setAttribute('aria-label', 'Pulsos por minuto'); i.onchange = () => +i.value && fijar(+i.value, t.ini); f.append(i);
      for (const [txt, fn] of [['El 1 es aquí', () => { const p = oigo(id), x = Auto.barraEn(t, p) * 4; if (Math.abs(x - Math.round(x)) < 0.2) cuenta(1, Auto.posDe(t, Math.round(x) / 4)); else calzar(t, Array.from({ length: CUANTOS }, (_, i) => p + i * t.sr * 60 / t.bpm), fijar); }], ['÷2', () => cuenta(0.5)], ['×2', () => cuenta(2)], ['Borrar marcas', () => { t.hot = [null, null, null, null]; guardarTema(t); }]]) { const b = document.createElement('button'); b.className = 'chico'; b.textContent = txt; b.onclick = fn; f.append(b); }
      // ancho completo y siempre en el mismo lugar: se toca al ritmo, sin mirar, y no se puede correr ni achicar bajo el dedo
      const r = document.createElement('button'); r.className = 'chico marcar'; r.id = 'marcar-' + id; r.textContent = dice(id, t); r.onpointerdown = ev => { if (ev.button) return; marca.dedo = performance.now(); marcarRitmo(id, r, fijar); }; r.onclick = () => { if (marca.dedo && performance.now() - marca.dedo < 3000) marca.dedo = 0; else marcarRitmo(id, r, fijar); };
      const lt = document.createElement('label'), st = document.createElement('select'); lt.className = 'tono'; st.id = 'tono-' + id; for (let n = -1; n < 24; n++) st.append(new Option(n < 0 ? 'No tiene' : Tonos.nombre(n), n)); st.value = Tonos.de(t); st.onchange = () => { t.nota = +st.value; t.notaFija = true; guardarTema(t); firma = ''; pintarLista(); }; lt.append('Tono', st); c.append(h, f, r, ...(duda ? [duda] : []), lt); z.append(c);
    }
  }

  function pintarSonidos() {
    const calza = filtro('#buscar-son'), l = misSonidos().filter(s => calza(Parejas.plano(s.nombre))), sobran = l.length - TOPE, sueltos = l.filter(suelta), filas = []; let antes = null; $('#buscar-son').hidden = sonidos.length < 12; $('#son-vacio').hidden = sonidos.length > 0;
    for (const s of l.slice(0, TOPE)) { const g = suelta(s) ? deCarpeta(sueltos) : 'Guardados'; if (g !== antes && sueltos.length) filas.push(grupo(g, suelta(s) ? sueltos : null, () => guardarTodo(sueltos, guardarSonido))); antes = g; filas.push(filaSonido(s)); }
    repintar($('#sonidos'), filas); const m = $('#sonidos-mas'); m.textContent = sobran > 0 ? 'Hay ' + sobran + ' sonidos más. Escribe arriba para encontrarlos.' : l.length || !sonidos.length ? '' : 'Ningún sonido se llama así.'; m.hidden = !m.textContent; pintarPeso();
  }
  function pintarPeso() { const l = [...temas, ...sonidos].filter(x => x.archivo && x.guardado), p = l.reduce((s, x) => s + x.archivo.size, 0); $('#peso').textContent = l.length ? 'Guardado en este navegador: ' + cuales(l.filter(x => x.tipo !== 'sonido').length, l.filter(x => x.tipo === 'sonido').length) + ' (' + peso(p) + '). Nada sale de tu equipo.' : 'Lo que agregas queda guardado en este navegador y no sale de tu equipo.'; }

  /* ---------- listas de Spotify: guían la mezcla; el audio siempre sale de tus archivos ---------- */
  function cruzar() { const ind = Parejas.indice(temas.filter(t => t.archivo)); for (const c of sp.canciones) c.tema = sp.fijos.get(c.uri) || Parejas.buscar(c, ind); }
  function ordenadas() { const l = sp.canciones.slice(); if (sp.orden === 'tempo') l.sort((a, b) => (a.bpm || 999) - (b.bpm || 999)); if (sp.orden === 'mias') l.sort((a, b) => !!b.tema - !!a.tema); if (sp.orden === 'calzan' && manda()) { const id = manda(), n = new Map(l.map(c => [c, calce(id, c.bpm, c.tema)])); l.sort((a, b) => n.get(b) - n.get(a)); } return l; }
  const colaSp = () => [...new Set(ordenadas().map(c => c.tema).filter(Boolean))];
  const elTono = t => Tonos.nombre(Tonos.de(t));
  const calza = (bpm, r, tope = 0.06) => [1, 2, 0.5].some(k => Math.abs(bpm * k / r - 1) < tope), suena = i => est[i].girando && mez[i].vol > 0.05 && !est[i].previa;
  /* ¿calza con lo que suena en ese plato? 0: no · 1: van al mismo ritmo, a menos de 6 % (o uno es el doble del otro) · 2: y además su tono combina */
  const manda = () => IDS.find(i => suena(i) && est[i].pista);
  function calce(id, bpm, t) {
    const e = est[id], r = e.bpm * e.tempo, k = bpm && r ? [1, 2, 0.5].find(k => Math.abs(bpm * k / r - 1) < 0.06) : 0; if (!k || t && t === e.pista) return 0;
    const d = Tonos.lejos(Tonos.de(e.pista), Tonos.de(t), tono ? 0 : 12 * Math.log2(r / (bpm * k) / e.tempo)); return d !== null && d < 2 ? 2 : 1; // con el tono suelto, al igualar el tempo también se corren las notas
  }
  let porCalce = false, firma = ''; const firmar = () => { const id = manda(); return id ? id + est[id].pista.id + Math.round(est[id].bpm * est[id].tempo) + tono : ''; }; // cambia cuando hay que volver a ordenar
  function marcarCalce() {
    const id = manda(), f = firmar(); if (f !== firma) { firma = f; $('#calzan').hidden = !id; if (porCalce) { pintarLista(); return; } if (sp.orden === 'calzan' && sp.canciones.length) { pintarSp(); return; } }
    for (const li of [...$('#lista').children, ...$('#sp-canciones').children, ...$('#ad-lista').children]) { const c = li._c; if (!c) continue; const n = id ? calce(id, c.bpm, c.tema) : 0; li.classList.toggle('calza', n > 0); li.classList.toggle('justo', n > 1); if (n) li._z.textContent = (n > 1 ? 'calza perfecto con ' : 'calza en ritmo con ') + id; }
  }
  function pintarSp() {
    const l = ordenadas(), n = l.filter(c => c.tema).length, hay = temas.some(t => t.archivo), a = $('#sp-aviso');
    $('#sp-antes').hidden = sp.conectado; $('#sp-lleno').hidden = !sp.conectado; $('#sp-traer').disabled = sp.leyendo; $('#sp-reintentar').hidden = !sp.falla || !sp.conectado; $('#sp-canciones').hidden = !l.length; $('#sp-fuente').hidden = !sp.conectado; $('#sp-mas').hidden = !sp.cursor || !l.length; $('#sp-mas').disabled = sp.leyendo;
    $('#sp-mas').textContent = sp.leyendo ? 'Cargando…' : 'Cargar más canciones (van ' + sp.leidas + ' de ' + sp.total + ')';
    a.textContent = sp.falla ? sp.falla : sp.leyendo && !l.length ? (sp.conectado ? 'Leyendo la lista…' : 'Buscando tus listas…') : !sp.conectado ? '' : sp.pegar ? 'Pega el enlace de una lista o de un disco de Spotify.' : !l.length ? 'Esta lista está vacía.' : (n ? 'Puedes mezclar ' + n + ' de ' + l.length + '.' : hay ? 'Ninguna de estas canciones está entre tus archivos.' : 'Para mezclar estas canciones necesitas sus archivos: elige tu carpeta o agrégalos uno por uno.') + (sp.fuera ? ' Spotify no mostró ' + sp.fuera + ' por licencia.' : '');
    $('#sp-auto').hidden = colaSp().length < 2; repintar($('#sp-canciones'), l.map((c, i) => {
      const li = fila({ tema: c.tema, k: c.uri + i, cola: 'sp', nombre: c.nombre, url: c.url, detalle: [c.artistas.join(', '), c.bpm ? coma(Math.round(c.bpm), 0) + '\u00a0bpm' : '', c.seg ? reloj(c.seg) : ''].filter(Boolean).join(' · '), calce: c });
      if (!c.tema) { const q = document.createElement('button'); q.className = 'chico'; q.textContent = 'Agregar'; q.dataset.k = c.uri + i; q.setAttribute('aria-label', 'Agregar el archivo de ' + c.nombre); q.onclick = () => { sp.para = c; $('#sp-archivo').click(); }; li._r.append(q); } return li;
    })); marcarCalce();
  }
  async function traerListas() {
    if (sp.leyendo) return; sp.leyendo = true; sp.falla = ''; pintarSp();
    try {
      const l = await Spotify.listas(); sp.listas = l; sp.conectado = true; const s = $('#sp-lista'); s.replaceChildren(...l.map(x => new Option(x.nombre, x.uri)), new Option('Otra, con su enlace…', '')); const u = memo.spUri || (l.length ? l[0].uri : ''); s.value = l.some(x => x.uri === u) ? u : ''; if (u && !s.value) $('#sp-enlace').value = 'https://open.spotify.com/' + u.split(':').slice(1).join('/'); sp.leyendo = false; elegirLista(u);
    } catch (e) { sp.leyendo = false; sp.falla = Spotify.explicar(e); pintarSp(); }
  }
  function elegirLista(uri) { sp.turno++; Object.assign(sp, { uri, canciones: [], cursor: '', total: 0, leidas: 0, fuera: 0, falla: '', leyendo: false, pegar: !uri }); $('#sp-otra').hidden = !!uri && !!$('#sp-lista').value; pintarSp(); if (uri) { recordar({ spUri: uri }); leerLista(1); } else if (sp.abierto) $('#sp-enlace').focus({ preventScroll: true }); }
  async function leerLista(paginas) {
    if (sp.leyendo) return; const turno = sp.turno; sp.leyendo = true; sp.falla = ''; pintarSp();
    try {
      do { const r = await Spotify.canciones(sp.uri, sp.cursor); if (turno !== sp.turno) return; sp.canciones.push(...r.canciones); sp.cursor = r.cursor; sp.total = r.total; sp.fuera += r.fuera; sp.leidas = r.cursor ? sp.leidas + r.canciones.length + r.fuera : r.total; cruzar(); if (paginas > 1 && r.cursor) pintarSp(); } while (--paginas > 0 && sp.cursor);
    } catch (e) { if (turno !== sp.turno) return; sp.falla = Spotify.explicar(e); }
    sp.leyendo = false; pintarSp();
  }
  /* ---------- Audius: música que se busca en línea, para mezclar sin tener el archivo ----------
     Suena mientras la página esté abierta y no se guarda. De lo usado solo se recuerda su número, para volver a pedirlo.
     Mezclar no deja copia; grabar sí. Por eso en una grabación solo entran las que su artista deja copiar */
  const temaAd = c => temas.find(t => t.clave === 'audius:' + c.id), ritmoQueSuena = () => { const id = manda(), r = id ? est[id].bpm * est[id].tempo : 0; return r > 40 ? { id, r } : null; };
  const idsAd = () => (Array.isArray(memo.adUsadas) ? memo.adUsadas : []).map(x => typeof x === 'string' ? x : x && x.id).filter(x => typeof x === 'string' && /^[A-Za-z0-9]{1,24}$/.test(x)), noGraba = t => !!t && !!t.audius && !Audius.seGraba(t.audius);
  async function pedirUsadas() { if (ad.pedidas) return; ad.pedidas = true; const ids = idsAd(); if (!ids.length) return; try { const l = await Audius.porIds(ids), ya = new Set(ad.usadas.map(c => c.id)); ad.usadas.push(...l.filter(c => !ya.has(c.id))); pintarAd(); } catch (_) { ad.pedidas = false; /* se intenta de nuevo al volver a abrir */ } }
  async function buscarAd(mas) {
    const turno = ++ad.turno, s = ad.calzan && ritmoQueSuena(); ad.leyendo = true; ad.falla = ''; if (!mas) { ad.canciones = []; ad.desde = 0; ad.sigue = false; } pintarAd();
    try {
      for (let vez = 0, antes = ad.canciones.length; vez < 4; vez++) { // de las que se pueden grabar hay pocas por página: se piden varias seguidas hasta juntar un puñado
        const r = await Audius.buscar({ q: ad.q, genero: ad.genero, bpm: s ? [s.r / 1.06, s.r * 1.06] : null, graban: ad.graban, desde: ad.desde }); if (turno !== ad.turno) return;
        const ya = new Set(ad.canciones.map(c => c.id)); ad.canciones.push(...r.canciones.filter(c => !ya.has(c.id))); ad.desde += r.vistas; ad.sigue = r.sigue; ad.populares = r.populares; ad.vista = true; if (!ad.graban || !r.sigue || ad.canciones.length - antes >= 8) break;
      }
    } catch (e) { if (turno !== ad.turno || (e && e.name === 'AbortError')) return; ad.falla = Audius.explicar(e); ad.encerrada = !!e && e.code === 'sin_red' && Audius.encerrada(); }
    ad.leyendo = false; pintarAd();
  }
  /* trae una canción y la deja entre las tuyas. Con plato, además la carga ahí */
  async function traerAd(c, plato) {
    let t = temaAd(c); if (plato && !Auto.on && est[plato].girando && mez[plato].vol > 0.05 && !est[plato].previa) { decir('Pausa el plato ' + plato + ' antes de cambiar el tema.', 4); return; }
    if (!t) {
      if (ad.bajan.has(c.id)) return; ad.bajan.set(c.id, 0); pintarAd(); decir('Trayendo “' + c.nombre + '” desde Audius…', 0);
      try {
        const f = await Audius.bajar(c, (n, total) => { const p = total ? Math.min(99, Math.floor(n / total * 100)) : 0; if (p === ad.bajan.get(c.id)) return; ad.bajan.set(c.id, p); for (const li of $('#ad-lista').children) if (li._id === c.id && li._e) li._e.textContent = 'Trayéndola… ' + p + ' %'; });
        t = temaAd(c); if (!t) { t = { id: nuevoId(), nombre: c.nombre, estilo: c.artista + ' · Audius', bpm: 0, tono: '', color: siguienteColor(), clave: 'audius:' + c.id, fecha: Date.now(), archivo: f, largo: 0, onda: null, hot: null, lote: false, carpeta: '', audius: c, claves: Parejas.claves(f.name, { t: c.nombre, a: c.artista }) }; temas.push(t); }
        recordar({ adUsadas: [c.id, ...idsAd().filter(x => x !== c.id)].slice(0, 24) }); ad.usadas = [c, ...ad.usadas.filter(x => x.id !== c.id)];
      } catch (e) { ad.bajan.delete(c.id); pintarAd(); decir(Audius.explicar(e), 7); return; }
      ad.bajan.delete(c.id); cruzar(); pintarLista(); pintarSp(); pintarAd();
    }
    if (plato) { callar(); cargar(plato, t); } else decir('“' + t.nombre + '” quedó entre tus canciones hasta que cierres la página.', 5); medirPropias();
  }
  function filaAd(c, pre) {
    const t = temaAd(c), li = document.createElement('li'), d = document.createElement('span'), n = document.createElement('div'), b = document.createElement(c.url ? 'a' : 'b'), s = document.createElement('small'), z = document.createElement('span'), e = document.createElement('small'), r = document.createElement('div'), k = 'ad' + pre + c.id, p = ad.bajan.get(c.id);
    d.className = t ? 'd' : 'd no'; if (t) li.style.setProperty('--c', t.color); else if (c.caratula) { const im = new Image(); im.alt = ''; im.width = im.height = 40; im.loading = 'lazy'; im.referrerPolicy = 'no-referrer'; im.onload = () => d.classList.add('foto'); im.onerror = () => im.remove(); im.src = c.caratula; d.append(im); }
    b.textContent = c.nombre; if (c.url) { b.href = c.url; b.target = '_blank'; b.rel = 'noopener'; }
    s.textContent = [c.artista, reloj(c.seg), c.bpm ? coma(c.bpm, 0) + '\u00a0bpm' : '', Tonos.nombre(c.nota), Audius.licencia(c).corta, Audius.seGraba(c) ? 'se puede grabar' : ''].filter(Boolean).join(' · '); z.className = 'cz'; s.append(z); li._z = z; li._c = { bpm: t && t.bpm || c.bpm, tema: t || (c.nota >= 0 ? { nota: c.nota } : null) };
    e.className = 'trae'; e.hidden = p === undefined; e.textContent = p === undefined ? '' : 'Trayéndola… ' + p + ' %'; e.setAttribute('role', 'status'); li._e = e; li._id = c.id; n.append(b, s, e); r.className = 'r';
    for (const id of IDS) { const q = document.createElement('button'); q.textContent = id; q.dataset.k = k + id; q.disabled = p !== undefined; q.setAttribute('aria-label', 'Cargar ' + c.nombre + ' en el plato ' + id); q.setAttribute('aria-pressed', !!t && est[id].pista === t); q.onclick = () => { Motor.iniciar(); despertar(); traerAd(c, id); }; r.append(q); }
    if (!t && p === undefined) n.append(acciones(k, c.nombre, [['Dejarla en mi lista', 'g', 'Dejar ' + c.nombre + ' entre tus canciones, sin cargarla', () => { Motor.iniciar(); despertar(); traerAd(c); }]]));
    li.append(d, n, r); return li;
  }
  function pintarAd() {
    if (!ad.abierto) return; const s = ritmoQueSuena(), a = $('#ad-aviso'), cz = $('#ad-calzan'), m = $('#ad-mas'), usadas = !ad.q && !(ad.calzan && s) && !ad.graban && !ad.falla ? ad.usadas.slice(0, 6) : [], filas = []; $('#ad-graban').setAttribute('aria-pressed', ad.graban);
    cz.hidden = !s && !ad.calzan; cz.setAttribute('aria-pressed', ad.calzan); cz.textContent = s ? 'Solo las que calzan con el plato ' + s.id : 'Solo las que calzan';
    if (usadas.length) { filas.push(grupo('Las últimas que usaste')); for (const c of usadas) filas.push(filaAd(c, 'u')); }
    if (ad.canciones.length) { filas.push(grupo(ad.populares ? 'Lo más escuchado esta semana' : 'Lo que encontré')); for (const c of ad.canciones) filas.push(filaAd(c, 'r')); }
    repintar($('#ad-lista'), filas); $('#ad-ir').disabled = ad.leyendo && !ad.canciones.length;
    a.textContent = ad.falla ? ad.falla : ad.leyendo && !ad.canciones.length ? 'Buscando en Audius…' : ad.vista && !ad.canciones.length ? (ad.calzan && s ? 'No encontré canciones a ese ritmo. Prueba sin ese filtro.' : ad.graban ? 'No encontré canciones así que se puedan grabar. Prueba con otras palabras o sin ese filtro.' : 'No encontré canciones así. Prueba con otras palabras.') : ''; a.hidden = !a.textContent; a.classList.toggle('alerta', !!ad.falla);
    $('#ad-publica').hidden = !(ad.falla && ad.encerrada); m.hidden = !ad.sigue || !ad.canciones.length || !!ad.falla; m.disabled = ad.leyendo; m.textContent = ad.leyendo ? 'Buscando…' : 'Mostrar más'; marcarCalce();
  }
  function mostrarMusica(k) { sp.abierto = k === 'sp'; ad.abierto = k === 'ad'; $('#p-entra').hidden = sp.abierto || ad.abierto || k === 'auto'; $('#peso').hidden = k === 'auto' || ad.abierto; for (const x of ['mias', 'auto', 'son', 'sp']) { $('#p-' + x).hidden = x !== k; $('#v-' + x).setAttribute('aria-pressed', x === k || (ad.abierto && x === 'mias')); } $('#p-ad').hidden = !ad.abierto; if (sp.abierto) { pintarSp(); if (memo.spUri && !sp.conectado && !sp.falla) traerListas(); } if (ad.abierto) { pintarAd(); if (!ad.vista && !ad.leyendo) buscarAd(); pedirUsadas(); } }
  $('#v-auto').onclick = () => { mostrarMusica('auto'); pintarListaAuto(); }; $('#au-partir').onclick = () => { if (Auto.on) pararAuto(); else empezarAuto(); }; $('#au-buscar').oninput = pintarListaAuto; const modoAuto = v => { Auto.corta = v; recordar({ auto: { l: autoIds, corta: v } }); pintarListaAuto(); pintarAuto(); }; $('#au-toda').onclick = () => modoAuto(false); $('#au-rato').onclick = () => modoAuto(true);
  $('#auto-ver').onclick = () => { if (!$('#musica').hidden && !$('#p-auto').hidden) { abrir('musica', false); return; } mostrarMusica('auto'); abrir('musica', true); pintarListaAuto(); }; $('#auto-para').onclick = () => pararAuto(); $('#auto-ya').onclick = () => { despertar(); ['mano', 'pausa'].includes(Auto.E.etapa) ? Auto.seguir() : Auto.ahora(); pintarAuto(); };
  $('#sp-auto').onclick = () => { const l = colaSp(); guardarAuto(l); empezarAuto(l); };
  $('#v-mias').onclick = () => mostrarMusica('mias'); $('#v-son').onclick = () => mostrarMusica('son'); $('#v-sp').onclick = () => mostrarMusica('sp'); $('#buscar').oninput = pintarLista; $('#buscar-son').oninput = pintarSonidos;
  $('#sp-traer').onclick = traerListas; $('#sp-reintentar').onclick = () => leerLista(1); $('#sp-mas').onclick = () => leerLista(3);
  $('#sp-lista').onchange = e => elegirLista(e.target.value); $('#sp-orden').value = sp.orden; $('#sp-orden').onchange = e => { sp.orden = e.target.value; recordar({ spOrden: sp.orden }); pintarSp(); };
  $('#sp-enlace').onchange = e => { const u = Spotify.uriDe(e.target.value); if (u) elegirLista(u); else if (e.target.value.trim()) { sp.falla = ''; $('#sp-aviso').textContent = 'Ese enlace no es de una lista ni de un disco de Spotify.'; } };
  $('#sp-archivo').onchange = e => { const l = [...e.target.files].filter(Biblioteca.sirve); if (sp.para && l.length) agregar(l, { para: sp.para }); sp.para = null; e.target.value = ''; };
  $('#ad-abrir').onclick = () => { mostrarMusica('ad'); if (!conDedo.matches) $('#ad-q').focus({ preventScroll: true }); }; $('#ad-volver').onclick = () => { mostrarMusica('mias'); $('#ad-abrir').focus({ preventScroll: true }); };
  $('#ad-form').onsubmit = e => { e.preventDefault(); ad.q = $('#ad-q').value.trim(); buscarAd(); }; $('#ad-q').oninput = e => { if (!e.target.value.trim() && ad.q) { ad.q = ''; buscarAd(); } }; // al borrar lo escrito vuelve lo más escuchado
  $('#ad-genero').append(...Audius.GENEROS.map(([v, n]) => new Option(n, v))); $('#ad-genero').value = ad.genero; if ($('#ad-genero').value !== ad.genero) ad.genero = $('#ad-genero').value = ''; $('#ad-genero').onchange = e => { ad.genero = e.target.value; recordar({ adGenero: ad.genero }); buscarAd(); };
  $('#ad-calzan').onclick = () => { ad.calzan = !ad.calzan; buscarAd(); }; $('#ad-graban').onclick = () => { ad.graban = !ad.graban; buscarAd(); }; $('#ad-mas').onclick = () => buscarAd(true);
  setInterval(() => { if (!$('#musica').hidden) marcarCalce(); }, 1000);
  $('#calzan').onclick = e => { porCalce = !porCalce; e.currentTarget.setAttribute('aria-pressed', porCalce); pintarLista(); $('#musica').scrollTop = Math.min($('#musica').scrollTop, $('#calzan').offsetTop - 12); };

  async function listarCamaras() { const l = await Manos.camaras(), s = $('#s-camara'); if (!l.some(c => c.label)) return; s.textContent = ''; const o = document.createElement('option'); o.value = ''; o.textContent = 'La de siempre'; s.append(o); l.forEach((c, i) => { const q = document.createElement('option'); q.value = c.deviceId; q.textContent = c.label || 'Cámara ' + (i + 1); s.append(q); }); s.value = Manos.cfg.camara; }
  const guardarManos = () => recordar({ manos: { ...Manos.cfg } });
  for (const [id, k] of [['#s-pellizco', 'pellizco'], ['#s-alcance', 'alcance'], ['#s-suave', 'suave']]) { $(id).value = Manos.cfg[k]; $(id).oninput = e => { Manos.cfg[k] = +e.target.value; guardarManos(); }; }
  $('#s-espejo').checked = Manos.cfg.espejo; $('#s-espejo').onchange = e => { Manos.cfg.espejo = e.target.checked; guardarManos(); };
  $('#s-ajustar').onclick = () => ajustarManos(false); pintarAjuste();
  $('#s-compat').checked = Manos.cfg.anterior; $('#s-compat').onchange = e => { Manos.cfg.anterior = e.target.checked; guardarManos(); Manos.reiniciar(true); };
  $('#s-camara').onchange = e => { Manos.cfg.camara = e.target.value; guardarManos(); Manos.reiniciar(false); };
  $('#s-vista').value = vista; $('#s-vista').onchange = e => { vista = e.target.value; recordar({ vista }); };
  $('#s-cuant').checked = cuantizar; $('#s-cuant').onchange = e => { cuantizar = e.target.checked; recordar({ cuantizar }); IDS.forEach(i => Motor.orden(i, { o: 'cuantizar', v: cuantizar })); Motor.pad({ o: 'cuantizar', v: cuantizar }); };
  /* escuchar antes en audífonos: el gusto se recuerda, pero siempre parte apagado, porque prendido la música sale por un solo lado */
  Object.assign(Motor.oido, { vol: 0.7, mezcla: 0.3, cual: 'auto', ...(memo.oido || {}), on: false });
  function pintarOido() { const o = Motor.oido; $('#s-oido').checked = o.on; $('#oido-mas').hidden = !o.on; $('#s-oidovol').value = o.vol; $('#s-oidomez').value = o.mezcla; for (const b of $('#oido-cual').children) b.setAttribute('aria-pressed', b.dataset.v === o.cual); }
  const ponerOido = op => { Motor.oirAntes(op); const { vol, mezcla, cual } = Motor.oido; recordar({ oido: { vol, mezcla, cual } }); pintarOido(); };
  $('#s-oido').onchange = async e => { const on = e.target.checked; if (on) { await Motor.iniciar(); despertar(); } ponerOido({ on }); if (on && forma === 'grande') decir('La mezcla sale por el lado izquierdo y tus audífonos van en el derecho.', 6, { boton: 'Apagar', hacer: () => { ponerOido({ on: false }); callar(); } }); };
  $('#oido-p').onclick = () => { despertar(); Motor.probarLado(0); }; $('#oido-a').onclick = () => { despertar(); Motor.probarLado(1); }; $('#oido-cual').onclick = e => { const b = e.target.closest('[data-v]'); if (b) ponerOido({ cual: b.dataset.v }); }; $('#s-oidovol').oninput = e => ponerOido({ vol: +e.target.value }); $('#s-oidomez').oninput = e => ponerOido({ mezcla: +e.target.value }); pintarOido();
  $('#s-tono').checked = tono; $('#s-tono').onchange = e => { tono = e.target.checked; recordar({ tono }); IDS.forEach(i => Motor.orden(i, { o: 'tono', v: tono })); };
  setInterval(() => { if (!$('#ajustes').hidden) $('#medida').textContent = Manos.estado === 'lista' ? 'Manos: ' + Math.round(Manos.fps) + ' por segundo, ' + Math.round(Manos.ms) + ' ms. Cámara: ' + Math.round(Manos.fpsCam) + '. Dibujo: ' + ritmoVisto + (calidad < 1 ? ' (nitidez ' + Math.round(calidad * 100) + ' %)' : '') + '. Detector ' + Manos.detector + '.' : ''; }, 700);

  /* ---------- controles invisibles para teclado y lector de pantalla ---------- */
  const toques = $('#toques');
  function hacerToques() {
    toques.textContent = ''; for (const c of mesa.controles) { if (c.mudo || c.tipo === 'disco' || c.tipo === 'brazo' || c.tipo === 'onda') continue; let e; if (c.leer || c.tipo === 'busca') { e = document.createElement('input'); e.type = 'range'; e.min = 0; e.max = 1; e.step = 0.02; if (c.leer) { e.value = c.leer(); e.oninput = () => { c.poner(+e.value); e.setAttribute('aria-valuetext', c.texto(+e.value)); }; e.onfocus = () => { e.value = c.leer(); e.setAttribute('aria-valuetext', c.texto(c.leer())); }; } else { e.step = 0.05; e.oninput = () => { c.tUlt = 0; buscarEn(c, (c.plato === 'A' ? 0 : W / 2) + 8 + e.value * (W / 2 - 16)); }; } } else { e = document.createElement('button'); e.type = 'button'; e.onkeydown = k => { if ((k.key === 'Enter' || k.key === ' ') && !k.repeat) { k.preventDefault(); despertar(); c.apretado = true; c.bajo(); } }; e.onkeyup = k => { if (k.key === 'Enter' || k.key === ' ') { c.apretado = false; c.alto && c.alto(); } }; e.onclick = k => { if (k.detail === 0) { c.bajo(); c.alto && c.alto(); } }; }
      e.className = 'toca'; e.setAttribute('aria-label', c.nombre); e._c = c; toques.append(e); } ubicarToques();
  }
  function ubicarToques() { for (const e of toques.children) { const c = e._c, r = c.tipo === 'fader' ? [c.x - 34, c.y1 - 20, 68, c.y2 - c.y1 + 40] : c.tipo === 'cruce' ? [c.x1 - 26, c.y - 34, c.x2 - c.x1 + 52, 68] : c.r ? [c.x - c.r * 1.2, c.y - c.r * 1.2, c.r * 2.4, c.r * 2.4] : [c.x - c.w / 2, c.y - c.h / 2, c.w, c.h]; e.style.cssText = `left:${(ox + r[0]) * esc}px;top:${(oy + r[1]) * esc}px;width:${r[2] * esc}px;height:${r[3] * esc}px`; } }

  const TECLAS = { a: () => X.alternar('A'), l: () => X.alternar('B'), c: () => Motor.poner('cruce', null, 0.5), f: pantalla, n: () => { if (Auto.on) { Auto.ahora(); pintarAuto(); } }, m: () => { const i = Mesas.LISTA.findIndex(m => m.id === mesa.id); elegirMesa(Mesas.LISTA[(i + 1) % 4].id); } }; '1234'.split('').forEach((k, i) => { TECLAS[k] = () => X.hot('A', i); }); '7890'.split('').forEach((k, i) => { TECLAS[k] = () => X.hot('B', i); });
  addEventListener('keydown', e => { if (enEstudio || e.ctrlKey || e.metaKey || e.altKey || !$('#inicio').hidden || tapada() || /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && !e.target.classList.contains('toca')) return; const k = e.key.toLowerCase(); if (k === 'escape') { abrir('musica', false); return; } despertar(); if (e.key.startsWith('Arrow')) { if (e.target.type === 'range' || !/Left|Right/.test(e.key)) return; Motor.poner('cruce', null, entre(mez.cruce + (e.key === 'ArrowRight' ? 0.04 : -0.04), 0, 1)); e.preventDefault(); return; } if (e.repeat) return; if (k === 's' || k === 'k') X.cue(k === 's' ? 'A' : 'B', true); else if (TECLAS[k]) TECLAS[k](); });
  addEventListener('keyup', e => { const k = e.key.toLowerCase(); if (!enEstudio && (k === 's' || k === 'k')) X.cue(k === 's' ? 'A' : 'B', false); });

  /* ---------- grabar ---------- */
  /* El video sale de una copia que no cambia de porte: si la ventana, el teléfono o la nitidez cambian a mitad de camino, un MP4 queda dañado */
  const copia = document.createElement('canvas'), gv = copia.getContext('2d', { alpha: false });
  function copiar() { if (vertical && forma === 'grande') { const t = performance.now(); if (t - tComp > 30) { tComp = t; componer(); } return; } gv.setTransform(1, 0, 0, 1, 0, 0); const k = Math.min(copia.width / lienzo.width, copia.height / lienzo.height), w = Math.round(lienzo.width * k), h = Math.round(lienzo.height * k); if (w < copia.width || h < copia.height) { gv.fillStyle = TINTA; gv.fillRect(0, 0, copia.width, copia.height); } gv.drawImage(lienzo, (copia.width - w) >> 1, (copia.height - h) >> 1, w, h); }
  /* ---------- video vertical ----------
     Para TikTok, Reels y Shorts: tú arriba y la mesa abajo, cada uno con su espacio. Se arma aparte, con sus propias medidas, así que
     en la pantalla no cambia nada. Van en unidades de 780 de ancho. Abajo queda libre a propósito: ahí esas apps ponen el texto. */
  const VERT = { ancho: 780, ondas: 50, banda: 156, tira: 24, tu: 230, mesa: 804, placa: 850 }, tramosV = { A: null, B: null };
  let vertical = false, tComp = 0, capaV = null, seVe = false; // seVe: la cámara está saliendo en la escena
  /* las mismas funciones de la escena, dibujando en otro lienzo y con otras medidas */
  function enOtro(q, m, f) { const a = [g, W, H, esc, dpr, BANDA, TIRA, tramos], o = Object.assign({ W, H, esc, dpr, BANDA, TIRA, tramos }, m); g = q; ({ W, H, esc, dpr, BANDA, TIRA, tramos } = o); try { f(); } finally { [g, W, H, esc, dpr, BANDA, TIRA, tramos] = a; } }
  function componer() {
    const q = gv, V = VERT, an = V.ancho, k = copia.width / an, al = copia.height / k, zh = V.mesa - V.tu, cA = S.p.A.color, cB = S.p.B.color, pon = (e, x, y) => q.setTransform(k * e, 0, 0, k * e, k * x, k * y), n = desvios.length - 1;
    const linea = desvios.map((a, i) => [an * frontera + a * 0.55, al * i / n]), dos = () => enOtro(q, { W: an, H: al }, () => dosColores(q, linea, cA, cB));
    pon(1, 0, 0); dos();
    if (seVe) { // la cámara con toda su altura; de lado cabe casi todo lo que alcanzan las manos
      const { av } = transf(), h = Math.max(zh, an / av), x = (an - av * h) / 2, y = V.tu + (zh - h) * 0.3; q.save(); q.beginPath(); q.rect(0, V.tu, an, zh); q.clip(); q.drawImage(gris, x, y, av * h, h);
      if (vista !== 'natural') { q.globalCompositeOperation = 'multiply'; dos(); q.globalCompositeOperation = 'source-over'; } enOtro(q, {}, () => pintarGuantes(null, [x, y, h])); q.restore();
    }
    pon(1, 0, 0); q.strokeStyle = TINTA; q.lineWidth = 5; q.lineJoin = 'round'; q.beginPath(); linea.forEach(([x, y], i) => i ? q.lineTo(x, y) : q.moveTo(x, y)); q.stroke();
    if (!seVe) IDS.forEach((id, i) => { if (est[id].pista) Mesas.vinilote(q, S, id, an * (i ? 0.75 : 0.25), V.tu + zh * 0.6, 168); }); // sin cámara, arriba van los discos
    if (claro > 0.01) { q.fillStyle = `rgba(255,255,255,${claro})`; q.fillRect(0, V.tu, an, al - V.tu); }
    if (seVe) { q.fillStyle = TINTA; q.fillRect(0, V.mesa - 3, an, 6); }
    for (const id of IDS) { // el nombre y el tempo, a cada lado de la cabeza
      const e = est[id], p = S.p[id], der = id === 'B'; if (!e.pista) continue; q.font = `semi-expanded 800 29px ${Mesas.FUENTE}`; const w = Math.min(q.measureText(p.titulo).width + 32, an / 2 - 30), x = der ? an - 16 - w : 16, y = V.tu + 16; enOtro(q, {}, () => cinta(x, y, w, 44, der)); Mesas.letra(q, p.titulo, x + 16, y + 24, 29, { alin: 'left', peso: 800, ancho: 'semi-expanded', max: w - 32, fijo: true });
      if (!p.bpmTxt) continue; q.font = `expanded 850 70px ${Mesas.FUENTE}`; q.textBaseline = 'alphabetic'; q.textAlign = der ? 'right' : 'left'; q.fillStyle = seVe ? '#fff' : TINTA; const tx = der ? an - 14 : 13, ty = y + 112, ww = q.measureText(p.bpmTxt).width; q.fillText(p.bpmTxt, tx, ty); Mesas.letra(q, 'bpm', der ? tx - ww - 7 : tx + ww + 7, ty - 2, 21, { alin: der ? 'right' : 'left', base: 'alphabetic', color: seVe ? '#fff' : TINTA, peso: 700, fijo: true });
    }
    q.fillStyle = TINTA; q.fillRect(0, 0, an, V.ondas + 1); pon(1, 0, V.ondas); enOtro(q, { W: an, BANDA: V.banda, TIRA: V.tira, esc: 0.6, dpr: k / 0.6, tramos: tramosV }, pintarBanda);
    const z = 760 / mesa.ancho, x0 = (an - mesa.ancho * z) / 2, y0 = V.placa + (quieto.matches ? 0 : Math.max(0, claro - 0.2) * 5) * z, r = k * z; Mesas.escala = 0.45; // los rótulos van un poco más grandes: se mira en un teléfono
    if (!capaV || capaV.r !== r) { capaV = document.createElement('canvas'); capaV.r = r; capaV.width = Math.ceil((mesa.ancho + 40) * r); capaV.height = Math.ceil((mesa.alto + 40) * r); const c = capaV.getContext('2d'); c.setTransform(r, 0, 0, r, 10 * r, 10 * r); Mesas.pintarFondo(c, mesa); }
    pon(z, x0, y0); q.drawImage(capaV, -10, -10, capaV.width / r, capaV.height / r); Mesas.pintar(q, mesa, S); if (Auto.on) enOtro(q, {}, pintarMovidos);
    q.save(); pon(1, 0, 0); q.beginPath(); q.rect(0, V.mesa + 3, an, al); q.clip(); pon(z, x0 - ox * z, V.placa - oy * z); enOtro(q, { esc: 0.44 }, pintarPunteros); q.restore(); Mesas.escala = esc;
  }

  let toma = null, bajar = null, enToma = null, botando = false; // enToma: las canciones de Audius que sonaron mientras se grababa
  /* Una grabación es una copia. De Audius solo entran las canciones que su artista deja copiar: con otra puesta no se empieza, y si una llega a sonar, la grabación se bota */
  const vetoToma = () => [...IDS.map(i => est[i].pista), ...(Auto.on ? Auto.E.cola || [] : [])].find(noGraba);
  async function botarToma(t) { if (botando) return; botando = true; const b = $('#bgrabar'); b.setAttribute('aria-pressed', false); b.setAttribute('aria-label', 'Grabar'); $('#bgrabar span').textContent = 'Grabar'; enToma = null; try { await Motor.detener(); } catch (_) {} botando = false; decir('La grabación se detuvo y no se guardó: “' + t.nombre + '” no permite copias.', 10); }
  setInterval(() => { if (!Motor.grabando()) return; for (const i of IDS) { const t = est[i].pista; if (!t || !t.audius || !est[i].girando) continue; if (noGraba(t)) { botarToma(t); return; } if (enToma && suena(i)) enToma.add(t.audius); } }, 300); if (window.claude && window.claude.use) window.claude.use('downloads').then(d => { bajar = d; }).catch(() => {});
  $('#bgrabar').onclick = async () => {
    const b = $('#bgrabar'); if (Motor.grabando()) { b.setAttribute('aria-pressed', false); b.setAttribute('aria-label', 'Grabar'); $('#bgrabar span').textContent = 'Grabar'; toma = await Motor.detener(); if (!toma) return; toma.vertical = vertical; $('#fin').classList.toggle('alto', vertical); const v = $('#vfin'); if (v.src) URL.revokeObjectURL(v.src); v.src = URL.createObjectURL(toma.video || toma.audio); $('#gvideo').hidden = !toma.video; $('#gaudio').hidden = !toma.audio; $('#finaviso').textContent = 'Dura ' + reloj(toma.seg) + '. Guárdala antes de cerrar: no queda ninguna copia.'; $('#gmusica').hidden = !toma.audio; $('#gmusica').disabled = false; creditos(enToma ? [...enToma] : []); enToma = null; $('#fin').hidden = false; $('#gvideo').focus(); return; }
    const veto = vetoToma(); if (veto) { decir('No se puede grabar con “' + veto.nombre + '” puesta: su artista no permite copias. Cámbiala por una que diga «se puede grabar».', 9); return; }
    if (forma === 'grande' && lienzo.captureStream && window.MediaRecorder) elegirVideo(); else grabarEn(false);
  };
  /* con la mesa completa se elige antes: acostado o parado. En el teléfono el video sale tal como se ve */
  const elige = $('#elige'), cerrarElige = foco => { if (elige.hidden) return; elige.hidden = true; $('#bgrabar').setAttribute('aria-expanded', false); if (foco) $('#bgrabar').focus({ preventScroll: true }); };
  function elegirVideo() {
    if (!elige.hidden) { cerrarElige(); return; } elige.hidden = false; $('#bgrabar').setAttribute('aria-expanded', true); const c = cuerpo.getBoundingClientRect(), b = $('#bgrabar').getBoundingClientRect(); elige.style.right = entre(c.right - b.right, 8, Math.max(8, c.width - elige.offsetWidth - 8)) + 'px';
    $(memo.video === 'horizontal' ? '#g-horizontal' : '#g-vertical').focus({ preventScroll: true });
  }
  async function grabarEn(v) {
    const b = $('#bgrabar'); cerrarElige(true); if (vetoToma()) return; await Motor.iniciar(); despertar(); $('#inicio').hidden = true; vertical = v; tComp = 0; capaV = null; if (v) { copia.width = medio || calidad < 1 ? 720 : 1080; copia.height = copia.width * 16 / 9; } else { copia.width = lienzo.width; copia.height = lienzo.height; }
    copiar(); if (!Motor.grabar(copia)) { decir('Este navegador no permite grabar.', 5); return; } enToma = new Set(); b.setAttribute('aria-pressed', true); b.setAttribute('aria-label', 'Detener la grabación');
    if (v) decir(Manos.estado === 'lista' && vista !== 'nada' ? 'Grabando en vertical. En el video sales tú arriba y la mesa abajo.' : 'Grabando en vertical. Arriba van los discos; si prendes la cámara, sales tú.', 6);
  }
  $('#g-vertical').onclick = () => { recordar({ video: 'vertical' }); grabarEn(true); }; $('#g-horizontal').onclick = () => { recordar({ video: 'horizontal' }); grabarEn(false); };
  addEventListener('pointerdown', e => { if (!elige.hidden && !e.target.closest('#elige,#bgrabar')) cerrarElige(); }); elige.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); cerrarElige(true); } });
  $('#gmusica').onclick = async () => { // la mezcla que grabaste también se puede volver a usar
    const b = toma.audio, d = new Date(), dos = n => String(n).padStart(2, '0'), n = 'Mezcla ' + dos(d.getDate()) + '-' + dos(d.getMonth() + 1) + ' ' + dos(d.getHours()) + '.' + dos(d.getMinutes()); $('#gmusica').disabled = true;
    const r = await entrar([new File([b], n + (/mp4/.test(b.type) ? '.m4a' : '.weba'), { type: b.type, lastModified: +d })], { seg: toma.seg, mudo: true }); $('#finaviso').textContent = r.length ? 'Listo, “' + r[0].nombre + '” quedó en ' + (r[0].tipo === 'sonido' ? 'tus sonidos' : 'tu música') + '.' : 'No se pudo dejar en tu música. Prueba guardándola como archivo.';
  };
  async function guardar(blob, nombre) {
    const ext = /mp4/.test(blob.type) ? (nombre === 'video' ? 'mp4' : 'm4a') : 'webm', f = 'mezcla-' + (nombre === 'video' && toma.vertical ? 'vertical-' : '') + new Date().toLocaleDateString('sv') + '.' + ext, a = $('#finaviso');
    try { if (bajar) { await bajar.save({ filename: f, data: blob }); a.textContent = 'Listo, quedó guardada como ' + f + '.'; } else { const l = document.createElement('a'); l.href = URL.createObjectURL(blob); l.download = f; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 60000); a.textContent = 'Se está guardando como ' + f + '.'; } }
    catch (e) { a.textContent = e && e.code === 'declined' ? 'No se guardó. Puedes intentarlo de nuevo.' : 'No se pudo guardar aquí. Prueba abriendo la página en Chrome.'; }
  }
  $('#gvideo').onclick = () => guardar(toma.video, 'video'); $('#gaudio').onclick = () => guardar(toma.audio, 'audio');
  /* si en la grabación sonó música de Audius, se dice de quién es y se deja el texto listo para copiar */
  function creditos(l) {
    $('#fincred').hidden = !l.length; if (!l.length) return; const q = $('#gcred'), txt = 'Música: ' + l.map(c => '“' + c.nombre + '” de ' + c.artista).join(' · ') + ' (vía Audius). Mezclado con HandStudio.';
    $('#fincred-l').replaceChildren(...l.map(c => { const li = document.createElement('li'); li.textContent = '“' + c.nombre + '”, de ' + c.artista + ': ' + Audius.licencia(c).larga + '.'; return li; }));
    q.textContent = 'Copiar créditos'; q.onclick = async () => { try { await navigator.clipboard.writeText(txt); q.textContent = 'Créditos copiados'; } catch (_) { q.textContent = 'No se pudo copiar'; } };
  }

  /* ---------- las dos modalidades: mezclar canciones o hacer la tuya ----------
     El Estudio se carga recién cuando lo abres, y mientras estás en una la otra no suena ni gasta */
  const pieza = u => new Promise((si, no) => { const css = /css$/.test(u), e = document.createElement(css ? 'link' : 'script'); if (css) { e.rel = 'stylesheet'; e.href = u; } else e.src = u; e.onload = () => si(); e.onerror = () => no(new Error('no cargó ' + u)); document.head.append(e); });
  let trayendo = null; const traerEstudio = () => trayendo || (trayendo = (async () => { await Promise.all([pieza('css/estudio.css'), pieza('js/estudio-musica.js'), pieza('js/estudio-voz.js')]); await pieza('js/estudio.js'); Estudio.preparar(puente); estudioListo = true; })().catch(e => { trayendo = null; throw e; }));
  const estudioSuena = () => estudioListo && Estudio.V.toca;
  let conCamara = false;
  async function irA(m) {
    if ((m === 'estudio') === enEstudio) return; if (Motor.grabando()) { decir('Primero detén la grabación.', 4); return; }
    if (m === 'estudio') {
      pararAuto(true); Motor.iniciar(); despertar(); IDS.forEach(i => { if (est[i].girando) Motor.orden(i, { o: 'pausar' }); }); Motor.pad({ o: 'parar' }); Motor.callar(); sonando = null; for (const p of punt.values()) if (p.toma) soltar(p); if (guia) terminarGuia(); conCamara = !['apagada', 'error'].includes(Manos.estado); if (conCamara) Manos.apagar(); $('#musica').hidden = $('#ajustes').hidden = true; callar();
      enEstudio = true; document.body.classList.add('en-estudio'); try { await traerEstudio(); if (enEstudio) await Estudio.abrir(); } catch (_) { enEstudio = false; document.body.classList.remove('en-estudio'); marcarModo(); despertarDibujo(); decir('No pude abrir el Estudio. Revisa tu conexión y prueba de nuevo.', 6); return; }
    } else { if (estudioListo) Estudio.cerrar(); enEstudio = false; document.body.classList.remove('en-estudio'); medir(); despertarDibujo(); pintarSonidos(); if (conCamara) { conCamara = false; setTimeout(() => { if (!enEstudio && Manos.estado === 'apagada') decir('La cámara quedó apagada.', 9, { boton: 'Prenderla', hacer: () => { callar(); Manos.encender(); } }); }, 300); } }
    marcarModo(); recordar({ modo: enEstudio ? 'estudio' : 'dj' });
  }
  const marcarModo = () => { for (const b of $('#modos').children) b.setAttribute('aria-pressed', (b.dataset.m === 'estudio') === enEstudio); Motor.oirAntes({ todo: enEstudio }); };
  const despertarDibujo = () => { if (!parado) return; parado = false; tAntes = performance.now(); requestAnimationFrame(cuadro); };
  for (const b of $('#modos').children) b.onclick = () => irA(b.dataset.m);
  /* lo que el Estudio le pide a la página: tus sonidos, tu música, los pads y las descargas */
  const puente = {
    raiz: $('#estudio'), nombre: $('#est-nombre'), atras: $('#est-atras'), delante: $('#est-delante'), mias: $('#est-mias'), exportar: $('#est-exportar'), sonidos: misSonidos, abrirSonido, guardarSonido, entrar, despertar, recordar, ultimo: () => memo.estudio || '', baja: () => !!memo.estBaja, conGuia: () => !!memo.estGuia, memo: k => memo[k], sinMicro: () => sinMicro, recuperado: () => recuperando,
    async bajar(datos, f) { if (bajar) await bajar.save({ filename: f, data: datos }); else { const l = document.createElement('a'); l.href = URL.createObjectURL(datos); l.download = f; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 60000); } return f; },
    /* los pedazos de canciones que ya tienes en los pads, y la ventana para cortar otro */
    cortes: () => X.cortes.filter(c => c && !c.sonido && !c.libre && !/^audius:/.test(c.clave || '')), cortar(t, para) { Motor.iniciar(); despertar(); Cortador.abrir(-1, t || enOrden()[0], null, true, para); }, get cortando() { return Cortador.abierto; },
    /* la canción queda en tu música con su tempo exacto. Si ya habías pasado una versión anterior, esta la reemplaza */
    async aMesa(f, seg, p) { const v = temas.find(t => t.proyecto === p.id), t = (await entrar([f], { mudo: true, como: 'cancion', seg, exacto: p.bpm, nombre: p.nombre, proyecto: p.id, nota: p.raiz % 12 + (/mayor/.test(p.escala) ? 0 : 12) }))[0]; if (t && v && v !== t) { if (IDS.some(i => est[i].pista === v)) { v.proyecto = ''; v.nombre += ' (anterior)'; guardarTema(v); pintarLista(); } else quitarTema(v); } return t; },
    async aPad(f, ritmo, p, q) { const id = p.id + q.id, v = sonidos.find(s => s.proyecto === id), k0 = v ? padDe(v) : -1, s = (await entrar([f], { mudo: true, como: 'sonido', seg: ritmo.b, ritmo, proyecto: id, color: COLORES[q.color % 7] }))[0]; if (!s) throw new Error('no entró'); const k = await sonidoAPad(s, k0 >= 0 ? k0 : undefined, true); if (v && v !== s) quitarSonido(v); return k; },
    irADJ(t, pads) { irA('dj'); $('#inicio').hidden = true; if (pads) { X.elegirBanco('cortes'); elegirMesa('pads'); } else if (t) cargar(IDS.find(i => !est[i].girando) || 'A', t); else abrir('musica', true); }
  };

  /* ---------- vamos ---------- */
  $('#mesas').append(...Mesas.LISTA.map(m => { const b = document.createElement('button'); b.textContent = m.nombre; b.title = m.nombre + ': ' + m.nota; b.dataset.m = m.id; b.onclick = () => { despertar(); elegirMesa(m.id); }; return b; }));
  medir(); elegirMesa(Mesas.LISTA.some(m => m.id === memo.mesa) ? memo.mesa : 'controlador'); pintarLista(); pintarSonidos();
  Promise.all(['condensed 600 18px Archivo', 'semi-condensed 700 18px Archivo', 'expanded 850 40px Archivo', 'semi-expanded 800 40px Archivo', '500 20px "Chivo Mono"'].map(f => document.fonts.load(f))).catch(() => {}).then(() => { sucia = true; });
  requestAnimationFrame(cuadro); recuperando = recuperar(); recuperarCortes();
  const COMIENZO = ['terraza', 'doble'].map(id => { const t = temas.find(t => t.id === id); t.comienzo = true; return t; });
  Motor.iniciar().then(() => Promise.all([Motor.cargar('A', COMIENZO[0]), Motor.cargar('B', COMIENZO[1])])).then(() => setTimeout(() => Motor.cargarPads().catch(() => {}), 900)).catch(e => decir('No pude preparar el sonido: ' + (e && e.message || e), 0));
  if (memo.modo === 'estudio') irA('estudio');
  window.__mesa = { ad, buscarAd, traerAd, ponerCorte, X, irA, empezarAuto, colaAuto, guardarAuto, puente, S, sp, punt, get dibujo() { return { ritmo, calidad, medio, porSegundo: ritmoVisto }; }, temas, sonidos, miradas, entrar, mirar, revisarCarpetas, mostrarMusica, POSES, elegirMesa, get mesa() { return mesa; }, get W() { return W; }, get H() { return H; }, get ox() { return ox; }, get oy() { return oy; }, get esc() { return esc; }, get guia() { return guia; }, get alza() { return alzaV; }, vertical() { copia.width = 1080; copia.height = 1920; capaV = null; componer(); return copia.toDataURL('image/png'); }, armar: () => componer() };
}
