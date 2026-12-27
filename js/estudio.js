/* estudio.js: la otra modalidad. Aquí la música se hace desde cero: arriba se arma cada patrón y abajo se ordenan en la canción.
   Lo que se escucha lo hace estudio-dsp.js y lo que sabe de música está en estudio-musica.js; aquí se muestra y se toca.
   Todo queda guardado en este navegador, sin apretar nada. */
const Estudio = (() => {
  'use strict';
  const M = Musica, { COLORES, TINTA, HUESO } = Mesas, PAPEL = '#e6e4de', PAPEL2 = '#d6d4cc', RAYA = '#bfbdb5';
  const entre = (x, a, b) => x < a ? a : x > b ? b : x, mod = (a, b) => ((a % b) + b) % b, copia = x => JSON.parse(JSON.stringify(x)), dedo = matchMedia('(pointer:coarse)'), angosta = matchMedia('(max-width:860px),(max-height:480px)'), corta = matchMedia('(max-height:480px)'), calma = matchMedia('(prefers-reduced-motion:reduce)');
  const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b), reloj = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');

  /* lo que se ve y no se guarda. tope: la nota de más arriba en el piano; de: desde qué compás se muestra un patrón largo;
     sigue: si la vista avanza sola con la música. Apenas tocas un cuadro se queda quieta, para que no se te corra */
  const V = { tab: 'patron', vista: 'patron', pat: null, canal: null, modo: 'todos', toca: false, todas: false, acorde: false, tope: 84, centrar: true, de: 0, largo: 2, rec: false, metro: false, elige: '', inicio: 0, ciclo: null, octava: 0, sigue: true, parte: 'todo', toma: null, oye: null, graba: null, encima: false, parlantes: false, mic: '', cur: { f: 0, t: 0 }, ccur: { f: 0, t: 0 } };
  let raiz = null, P = null, abierto = false, puente = null, orden = null;
  const $ = s => raiz.querySelector(s);

  function h(que, op, ...hijos) { // crea un elemento
    const e = document.createElement(que); for (const k in op || {}) { const v = op[k]; if (v === undefined || v === null || (v === false && !k.startsWith('aria-'))) continue; if (k.startsWith('on')) e[k] = v; else if (k === 'html') e.innerHTML = v; else if (k === 'c') e.style.setProperty('--c', v); else e.setAttribute(k, v === true && !k.startsWith('aria-') ? '' : v); }
    e.append(...hijos.filter(x => x !== null && x !== undefined && x !== false)); return e;
  }
  const ICO = {
    toca: '<path d="M8 5v14l11-7z"/>', para: '<rect x="6" y="6" width="12" height="12" rx="1.5"/>', rayo: '<path d="M13.5 2.5 5 13.5h6l-1.5 8 9-11.5h-6.200z"/>', nota: '<path d="M9.500 17.500V5.500l9-2v12"/><circle cx="7" cy="17.500" r="2.500"/><circle cx="16" cy="15.500" r="2.500"/>',
    ajusta: '<path d="M4 7h9M18 7h2M4 17h2M11 17h9"/><circle cx="15.500" cy="7" r="2.500"/><circle cx="8.500" cy="17" r="2.500"/>', sube: '<path d="m6 14.500 6-6 6 6"/>', baja: '<path d="m6 9.500 6 6 6-6"/>',
    elige: '<rect x="3.500" y="4.500" width="17" height="15" rx="2" stroke-dasharray="3.600 2.900"/><rect x="7.500" y="8.200" width="6" height="2.600" rx="1" fill="currentColor" stroke="none"/><rect x="11" y="13.200" width="6" height="2.600" rx="1" fill="currentColor" stroke="none"/>', copia: '<rect x="8.500" y="8.500" width="11.500" height="11.500" rx="2"/><path d="M15.500 5.500a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v7.500a2 2 0 0 0 2 2"/>', pega: '<path d="M9 4.500H7a2 2 0 0 0-2 2V18.500a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V6.500a2 2 0 0 0-2-2h-2"/><rect x="9" y="3" width="6" height="3.600" rx="1"/><path d="M12 10.500v6M9.300 14l2.700 2.700 2.700-2.700"/>', dobla: '<rect x="3" y="7" width="8" height="10" rx="1.500" fill="currentColor"/><rect x="14" y="7" width="7" height="10" rx="1.500" stroke-dasharray="2.600 2.200"/>', borra: '<path d="M4.500 6.500h15M9.500 6V4h5v2M6.500 6.500l1 13.500h9l1-13.500M10.200 10.500v6M13.800 10.500v6"/>',
    metro: '<path d="M8.500 3.500h7l3 17h-13z"/><path d="m12 15 6-9"/>', rec: '<circle cx="12" cy="12" r="9.500"/><circle cx="12" cy="12" r="4.200" fill="currentColor" stroke="none"/>'
  }, svg = k => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICO[k] + '</svg>';

  /* ---------- el proyecto ---------- */
  const canalDe = id => P.canales.find(c => c.id === id), patDe = id => P.patrones.find(q => q.id === id), pat = () => patDe(V.pat) || P.patrones[0] || null, enCuadros = q => q.rol === 'bateria' || q.rol === 'extra', esVoz = M.esVoz, color = q => COLORES[q.color % 7];
  const elegido = () => canalDe(V.canal) || null, notasDe = (q, id) => q.notas[id] || (q.notas[id] = []), suyo = id => { const q = pat(); return q && q.canales.includes(id) ? q : P.patrones.find(q => q.canales.includes(id)); }, tambien = id => P.patrones.filter(q => q.canales.includes(id));
  /* la vista siempre apunta a algo que existe */
  function acomodar() { const q = pat(); V.pat = q ? q.id : null; if (!q || !q.canales.includes(V.canal)) V.canal = q ? q.canales[0] || null : null; if (q) V.de = entre(V.de, 0, Math.max(0, q.pasos / 16 - 1)); }

  /* Todo cambio pasa por aquí: recuerda cómo estaba para poder deshacerlo, avisa al motor y deja el guardado en espera.
     une: los cambios seguidos con el mismo nombre, como mover una perilla, cuentan como uno solo */
  let hist = [], fut = [], unido = '', tUnido = 0;
  function cambiar(f, une) { const antes = JSON.stringify(P); f(P); return anotar(antes, une); }
  function anotar(antes, une) {
    if (JSON.stringify(P) === antes) return false; const t = performance.now(); if (!(une && une === unido && t - tUnido < 1200)) { hist.push(antes); if (hist.length > 150) hist.shift(); } fut = []; unido = une || ''; tUnido = t; P.intacto = false; if (guia) guia.cambio = true; alCambiar(); return true;
  }
  function alCambiar() { acomodar(); sincronizar(); guardarPronto(); refrescar(); }
  function deshacer(atras) {
    if (gesto || V.graba) return;
    const de = atras ? hist : fut, a = atras ? fut : hist; if (!de.length) { avisar(atras ? 'No hay nada más que deshacer.' : 'No hay nada más que rehacer.', 2.5); return; } a.push(JSON.stringify(P)); P = JSON.parse(de.pop()); unido = ''; alCambiar();
  }

  /* se guarda solo, un momento después del último cambio */
  let tGuardar = 0, sinCupo = false; const guardarPronto = () => { clearTimeout(tGuardar); tGuardar = setTimeout(guardarYa, 700); };
  async function guardarYa() { clearTimeout(tGuardar); tGuardar = 0; if (!P) return; P.fecha = Date.now(); puente.recordar({ estudio: P.id }); if (!await Memoria.guardarProyecto(copia(P)) && !sinCupo) { sinCupo = true; avisar('Aquí no se pudo guardar tu canción para la próxima vez. Expórtala antes de cerrar.', 8); } }

  /* ---------- el motor de sonido ---------- */
  const va = { pos: 0, t: 0, modo: 'todos', picos: {}, pico: 0 }, env = { base: '', cancion: '', juntos: '', ciclo: '', canales: new Map(), patrones: new Map(), pistas: new Map() }; let conectando = null;
  const conectar = () => conectando || (conectando = (async () => { orden = await Motor.enchufar('js/estudio-dsp.js', 'estudio', 'EstudioDSP', recibe); sincronizar(); })().catch(e => { conectando = null; throw e; }));
  /* compara lo que el motor ya tiene con lo que hay ahora, y manda solo lo distinto */
  function sincronizar() {
    if (!orden || !P) return; const s = paraElMotor(), l = [], si = (k, x, m) => { const t = JSON.stringify(x); if (env[k] !== t) { env[k] = t; l.push(m); } };
    const dif = (mapa, lista, pone, saca) => { const hay = new Set(); for (const x of lista) { hay.add(x.id); const t = JSON.stringify(x); if (mapa.get(x.id) !== t) { mapa.set(x.id, t); l.push(pone(x)); } } for (const id of [...mapa.keys()]) if (!hay.has(id)) { mapa.delete(id); l.push(saca(id)); } };
    si('base', [s.bpm, s.swing, s.vol, V.metro], { o: 'base', bpm: s.bpm, swing: s.swing, vol: s.vol, metro: V.metro }); dif(env.canales, s.canales, c => ({ o: 'canal', c }), id => ({ o: 'quitarCanal', id })); dif(env.patrones, s.patrones, p => ({ o: 'patron', p }), id => ({ o: 'quitarPatron', id })); dif(env.pistas, s.pistas, p => ({ o: 'pista', p }), id => ({ o: 'quitarPista', id }));
    si('cancion', s.barras, { o: 'cancion', barras: s.barras, compases: s.compases }); const j = P.patrones.filter(q => !q.mudo && !esVoz(q)).map(q => [q.id, q.pasos / 16]); si('juntos', j, { o: 'juntos', l: j, n: vueltaDe(j) }); si('ciclo', V.ciclo, { o: 'ciclo', v: V.ciclo }); if (l.length) orden({ o: 'lista', l }); for (const c of P.canales) asegurar(c); for (const [x, q] of tomasDe()) asegurarToma(x, q);
  }
  const vueltaDe = j => { const mcd = (a, b) => b ? mcd(b, a % b) : a; return Math.min(64, j.reduce((m, [, k]) => m * k / mcd(m, k), 1)); };

  let trab = null, turno = 0; const esperan = new Map();
  function pedir(m, op = {}) { // op.w: otro trabajador, para que exportar no haga esperar a lo demás
    const w = op.w || trab || (trab = trabajador()); m.n = ++turno; return new Promise((si, no) => { esperan.set(m.n, { si, no, avance: op.avance, w }); w.postMessage(m, op.pasar || []); });
  }
  function trabajador() {
    const w = new Worker('js/estudio-trabajador.js'); w.onmessage = e => { const x = esperan.get(e.data.n); if (!x) return; if (e.data.avance !== undefined) { if (x.avance) x.avance(e.data.avance); return; } esperan.delete(e.data.n); if (e.data.error) x.no(new Error(e.data.error)); else x.si(e.data); };
    w.onerror = e => { for (const [n, x] of [...esperan]) if (x.w === w) { esperan.delete(n); x.no(new Error(e.message || 'falló el trabajador')); } }; return w;
  }
  /* los golpes se hacen una vez, y los sonidos tuyos se abren desde la biblioteca. Un loop tuyo se pasa al tempo de la canción */
  const listos = new Map(), recortes = {}, propios = new Map(); // listos: sonido → { p: promesa, bpm }; recortes: desde dónde y hasta dónde suena uno tuyo; propios: el sonido abierto y su ritmo
  /* un loop tuyo con otro tono es otra grabación: así cambia de tono sin salirse del tempo */
  const esLoop = c => { const y = propios.get(c.son); return !!(y && y.r); }, llave = c => esLoop(c) && c.ajustes.tono ? c.son + '@' + c.ajustes.tono : c.son;
  const paraElMotor = () => { const s = M.paraSonar(P, recortes); s.canales.forEach((x, i) => { const c = P.canales[i]; if (x.tipo !== 'muestra') return; x.son = llave(c); }); s.pistas = pistasDe(); return s; };
  const todoListo = () => Promise.all([...P.canales.map(asegurar), ...tomasDe().map(([x, q]) => asegurarToma(x, q))]);
  function asegurar(c) {
    const s = M.porId.get(c.son); if (!orden || (s && s.t)) return null; const k = llave(c), ya = listos.get(k); if (ya && (!ya.loop || ya.bpm === P.bpm)) return ya.p;
    if (ya) { clearTimeout(ya.espera); ya.espera = setTimeout(() => { if (P && ya.bpm !== P.bpm && P.canales.some(x => llave(x) === k)) { ya.bpm = P.bpm; ya.p = ponerLoop(c.son, k, P.bpm).catch(() => {}); } }, 350); return ya.p; } // cambió el tempo: se rehace cuando dejas de moverlo
    const yo = { p: null, loop: false, bpm: P.bpm, falta: false }; listos.set(k, yo); yo.p = (s ? golpe(c.son) : propio(c.son, k, yo)).catch(() => { yo.falta = true; refrescar(); }); return yo.p;
  }
  async function golpe(id) { const r = await pedir({ tipo: 'golpe', id, sr: Motor.sr }); orden({ o: 'muestra', id, L: r.L, R: r.R, sr: Motor.sr }, [...new Set([r.L.buffer, r.R.buffer])]); }
  async function propio(clave, k, yo) {
    if (!propios.has(clave)) { await puente.recuperado(); const s = puente.sonidos().find(x => x.clave === clave); if (!s) throw new Error('ya no está'); const son = await puente.abrirSonido(s); if (!s.guardado) puente.guardarSonido(s); propios.set(clave, { son, r: s.ritmo }); }
    const { son, r } = propios.get(clave); if (r) { yo.loop = true; yo.bpm = P.bpm; await ponerLoop(clave, k, P.bpm); } else { const [a, b] = Biblioteca.bordes(son); recortes[clave] = { a, b }; orden({ o: 'muestra', id: clave, L: son.L.slice(), R: son.R.slice(), sr: son.sr }); } sincronizar(); refrescar();
  }
  const dobla = (bpm, r) => { const z = Math.log2(bpm / r.bpm); return z > 0.5 ? 2 : z < -0.5 ? 0.5 : 1; }, compasesDe = (bpm, r) => Math.max(1, Math.ceil(r.pulsos * dobla(bpm, r) / 4 - 0.01)); // uno de 87 en una canción de 174 entra a la mitad
  async function enTempo(clave, k, bpm) { const { son, r } = propios.get(clave), t = +(k.slice(clave.length + 1) || 0), x = await pedir({ tipo: 'loop', L: son.L, R: son.R, sr: son.sr, a: r.a, b: r.b, r: bpm / (r.bpm * dobla(bpm, r)) / Math.pow(2, t / 12) }); return { L: x.L, R: x.R, sr: son.sr }; }
  async function ponerLoop(clave, k, bpm) { const x = await enTempo(clave, k, bpm); if (P.bpm === bpm) orden({ o: 'muestra', id: k, ...x }); }
  const falta = c => { const y = listos.get(c.son); return !!(y && y.falta); };

  /* ---------- tocar y parar ---------- */
  function recibe(m) {
    if (m.tipo === 'trozo') { juntar(m.x, m.y); return; } if (m.tipo === 'grabado') { terminarToma(m); return; }
    if (m.tipo === 'fin') { V.toca = false; if (V.oye) { V.oye = null; sincronizar(); } pintarBarra(); decirPos(); refrescar(); return; } if (m.tipo !== 'va' || !P) return; va.pos = m.pos; va.t = performance.now(); va.modo = m.modo; va.mic = Math.max(m.mic || 0, (va.mic || 0) * 0.85); va.pico = Math.max(m.pico, va.pico * 0.8); for (const id in va.picos) if (!(m.picos[id] > va.picos[id] * 0.8)) va.picos[id] *= 0.8; for (const id in m.picos) if (!(va.picos[id] > m.picos[id])) va.picos[id] = m.picos[id]; if (!late) latir();
  }
  const pasosPorSeg = () => P.bpm * 4 / 60, atraso = () => { const c = Motor.ctx; return c ? (c.outputLatency || c.baseLatency || 0) : 0; };
  /* en qué paso va lo que se está escuchando ahora mismo */
  const ahora = () => V.toca ? Math.max(0, va.pos + (Math.min(0.12, (performance.now() - va.t) / 1000) - atraso()) * pasosPorSeg()) : 0;
  async function tocar(desde, oye) {
    if (!P || V.graba) return; V.oye = oye || null; if (esVoz(pat()) && V.modo === 'patron') V.modo = 'cancion'; if (V.modo === 'cancion' && !M.compases(P)) { avisar('La canción está vacía. Pinta los cuadros de abajo o toca Armar sola.', 5); return; } if (V.modo === 'patron' && !pat()) return;
    V.toca = true; V.sigue = true; pintarBarra(); refrescar(); try { await conectar(); puente.despertar(); sincronizar(); await Promise.race([todoListo(), new Promise(s => setTimeout(s, 1500))]); } catch (_) { V.toca = false; pintarBarra(); avisar('No pude preparar el sonido. Recarga la página y prueba de nuevo.', 7); return; }
    if (!V.toca || !abierto) return; if (V.inicio >= M.compases(P)) V.inicio = 0; const pos = desde !== undefined ? desde : V.modo === 'cancion' ? V.inicio * 16 : 0; va.pos = pos; va.t = performance.now(); orden({ o: 'tocar', modo: V.modo, pat: V.pat, pos, repite: false }); if (!late) latir();
  }
  function parar() { if (V.graba) { pararGrabacion(); return; } V.toca = false; if (V.oye) { V.oye = null; sincronizar(); refrescar(); } if (V.rec) { V.rec = false; cerrarNotas(); } if (orden) orden({ o: 'parar' }); pintarBarra(); decirPos(); }
  const alternar = () => V.toca || V.graba ? parar() : tocar();
  let dicho = false; function elegirModo(m) { if (V.modo === m || V.graba) return; if (m !== 'cancion' && !dicho && tomasDe().length) { dicho = true; avisar('Tu voz se escucha en Canción, porque cada toma va en un lugar fijo.', 6); } const p = ahora(); if (V.toca && m === 'cancion' && !M.compases(P)) { V.modo = m; parar(); } else saltar(m, m === 'cancion' ? V.inicio * 16 + mod(p, 16) : p); }
  function saltar(modo, pos) { const igual = V.modo === modo; V.modo = modo; if (V.toca && orden) { orden(igual ? { o: 'ir', pos } : { o: 'cual', modo, pat: V.pat, pos }); va.pos = pos; va.t = performance.now(); } refrescar(); decirPos(); }
  /* prueba un sonido. En los instrumentos, la nota que da nombre al tono, cerca de donde queda cómodo */
  const comoda = c => { const s = M.porId.get(c.son); if (!s || !s.t) return 60; let n = 60 + P.raiz; while (n > s.o + 6) n -= 12; while (n <= s.o - 6) n += 12; return n; };
  function probar(c, notas, dura = 0.4, v = 0.85) { if (c.son === 'voz' || V.graba) return; conectar().then(() => { puente.despertar(); sincronizar(); const p = asegurar(c), va = () => { for (const n of [].concat(notas === undefined ? comoda(c) : notas)) orden({ o: 'nota', c: c.id, n: n + tonoDe(c), si: true, v, dura }); }; p ? p.then(va) : va(); }).catch(() => {}); }
  const tonoDe = c => M.esGolpe(c) ? 0 : c.ajustes.tono || 0;

  /* mientras algo suena se mueve la aguja y los medidores; en silencio no se dibuja nada */
  let late = false, ultimaPos = '';
  function latir() {
    late = true; if (!abierto) { late = false; return; } let sigue = V.toca; if (V.tab === 'mezcla') sigue = medidores() || sigue; if (V.graba) contarEntrada(); ponerAgujas(); decirPos(); if (sigue) requestAnimationFrame(latir); else late = false;
  }
  function decirPos() { const p = V.toca ? ahora() : V.modo === 'cancion' ? V.inicio * 16 : 0, t = Math.floor(p / 16) + 1 + '.' + (Math.floor(mod(p, 16) / 4) + 1); if (t !== ultimaPos) $('#e-pos').textContent = ultimaPos = t; if (!V.toca) ponerAgujas(); }
  /* dónde va la aguja dentro del patrón que está arriba, o -1 si ese patrón no está sonando */
  function posEnPatron(q) { if (!V.toca || !q) return -1; const p = ahora(); if (V.modo !== 'cancion') return mod(p, q.pasos); const c = Math.floor(p / 16), f = (P.cancion[q.id] || [])[c]; return f >= 0 && !q.mudo ? f * 16 + mod(p, 16) : -1; }
  /* la cuenta antes de cantar, y qué tan fuerte llega el micrófono */
  function contarEntrada() {
    const g = V.graba, e = $('#e-cuenta'), falta = g.estado === 'graba' ? g.desde - va.pos - (Math.min(0.12, (performance.now() - va.t) / 1000) - atraso()) * pasosPorSeg() : 0, n = falta > 0 && !g.medir ? entre(g.entrada / 4 - Math.ceil(falta / 4) + 1, 1, 8) : 0, t = n ? String((n - 1) % 4 + 1) : ''; if (e.textContent !== t) { e.textContent = t; e.hidden = !t; }
    const v = $('#e-vfilas .e-nivel i'); if (v) v.style.transform = 'scaleX(' + Math.sqrt(entre(va.mic || 0, 0, 1)).toFixed(3) + ')';
  }
  function ponerAgujas() {
    const av = $('#e-av'), vz = V.tab === 'patron' && esVoz(pat()), xv = vz && V.toca && V.modo === 'cancion' ? enV(ahora()) : -1; av.classList.toggle('si', xv >= 0 && ahora() <= R.hasta); if (xv >= 0) av.style.transform = 'translateX(' + (xv - 1.5).toFixed(1) + 'px)';
    const q = vz ? null : pat(), a = q && enCuadros(q) ? $('#e-ap') : $('#e-an'), b = a === $('#e-ap') ? $('#e-an') : $('#e-ap'), x = q && V.tab === 'patron' ? posEnPatron(q) : -1; b.classList.remove('si');
    if (x >= 0 && X.n) { const n = Math.floor(x / 16); if (X.n < q.pasos && V.sigue && !gesto && V.toca && (x < X.de || x >= X.de + X.n)) { V.de = Math.floor(n / (X.n / 16)) * (X.n / 16); refrescar(); } a.style.transform = 'translateX(' + (X.x(x - X.de) - 1.5).toFixed(1) + 'px)'; a.classList.toggle('si', x >= X.de && x < X.de + X.n); } else a.classList.remove('si');
    const s = V.modo === 'cancion', l = [$('#e-ac'), $('#e-ar')], c = Y.cw; for (const e of l) e.classList.toggle('si', s && V.toca); if (s && V.toca && c) { const y = ahora() / 16 * c, z = $('#e-cl'), w = z.clientWidth - Y.cab; for (const e of l) e.style.transform = 'translateX(' + (y - 1.5).toFixed(1) + 'px)'; if (!gesto && (y < z.scrollLeft || y > z.scrollLeft + w * 0.94)) z.scrollLeft = Math.max(0, y - w * 0.06); }
  }

  /* ---------- pintar ---------- */
  let pend = false; const firmas = {}, igual = (k, v) => { const s = JSON.stringify(v); if (firmas[k] === s) return true; firmas[k] = s; return false; };
  function refrescar() { if (pend || !abierto) return; pend = true; requestAnimationFrame(() => { pend = false; if (abierto && P) pintar(); }); }
  function pintar() { raiz.dataset.v = V.vista; revisarSel(); trabar(); pintarBarra(); pintarEditor(); pintarSon(); pintarCancion(); if (V.toca) ponerAgujas(); revisarGuia(); }
  /* mientras se graba solo se puede parar: cambiar el tempo o los patrones a mitad de camino dejaría la voz corrida */
  function trabar() { const g = !!V.graba; if (igual('traba', g)) return; raiz.classList.toggle('graba', g); if (!g) $('#e-cuenta').hidden = true; for (const e of [...$('.e-barra').children, ...$('.e-cab').children, $('#e-son'), $('.e-cancion'), $('#e-vistas'), $('#e-cv')]) if (e.id !== 'e-play' && e.id !== 'e-graba') e.inert = g; for (const b of [puente.mias, puente.exportar, puente.nombre]) b.disabled = g; }
  const marcar = (s, v) => { for (const b of $(s).querySelectorAll('[data-v]')) b.setAttribute('aria-pressed', b.dataset.v === String(v)); }, valor = (e, v) => { if (document.activeElement !== e && e.value !== String(v)) e.value = v; };
  function pintarBarra() {
    if (!igual('toca', V.toca)) { const b = $('#e-play'); b.innerHTML = svg(V.toca ? 'para' : 'toca'); b.setAttribute('aria-label', V.toca ? 'Parar' : 'Tocar'); b.classList.toggle('va', V.toca); } $('#e-modo [data-v=patron]').disabled = esVoz(pat());
    marcar('#e-modo', V.modo); valor($('#e-bpm'), P.bpm); valor($('#e-swing'), P.swing); $('#e-metro').setAttribute('aria-pressed', V.metro); $('#e-rec').setAttribute('aria-pressed', V.rec); valor(puente.nombre, P.nombre); puente.atras.disabled = !hist.length || !!V.graba; puente.delante.disabled = !fut.length || !!V.graba;
    if (!igual('tono', [P.raiz, P.escala, P.prog])) {
      $('#e-raiz').value = P.raiz; $('#e-escala').value = P.escala; const s = $('#e-aco'), k = M.PROGRESIONES.findIndex(x => x[1].every((g, i) => g === P.prog[i % P.prog.length]) && P.prog.length <= 4); s.textContent = '';
      const nom = l => l.map(g => M.nombreAcorde(P, g)).join(' · '); if (k < 0) s.append(h('option', { value: -1 }, 'A tu gusto: ' + nom(P.prog))); M.PROGRESIONES.forEach(([n, l], i) => s.append(h('option', { value: i }, n + ': ' + nom(l)))); s.value = k;
    }
  }

  function pintarEditor() {
    const q = pat(), mez = V.tab === 'mezcla'; marcar('#e-tabs', V.tab); $('#e-mezcla').hidden = !mez; $('#e-nada').hidden = !!q || mez; const cuad = q && enCuadros(q), vz = esVoz(q); $('#e-pasos').hidden = mez || !q || !cuad; $('#e-piano').hidden = mez || !q || cuad || vz; $('#e-voces').hidden = mez || !vz; raiz.classList.toggle('envoz', vz && !mez);
    for (const e of raiz.querySelectorAll('.e-solo-pat')) e.hidden = mez || !q; if (q && q.rol === 'extra') $('#e-idea').hidden = true; if (vz) $('#e-idea').hidden = $('#e-sel').hidden = $('#e-largo').parentElement.hidden = true; pintarSel(); for (const e of raiz.querySelectorAll('.e-solo-voz')) e.hidden = mez || !vz; for (const e of raiz.querySelectorAll('.e-solo-nota')) e.hidden = mez || !q || cuad || vz; $('#e-pie').hidden = mez || !q;
    const vent = $('#e-ventana'); if (mez || !q) vent.hidden = true; if (mez) { pintarMezcla(); return; } if (!q) return; $('#e-editor').style.setProperty('--c', color(q)); valor($('#e-nom'), q.nombre); for (const b of $('#e-largo').children) { const v = +b.dataset.v, si = v === q.pasos / 16; b.setAttribute('aria-pressed', si); b.textContent = !si ? v : corta.matches && !cuad ? v + ' c.' : plural(v, 'compás', 'compases'); b.setAttribute('aria-label', plural(v, 'compás', 'compases')); } marcar('#e-notas', V.acorde ? 1 : 0);
    if (!igual('pie', [cuad, vz, dedo.matches, sel.on])) $('#e-pie').textContent = sel.on ? (dedo.matches ? 'Toca las que quieras o dibuja un cuadro sobre ellas. Arrastra una elegida y se mueven todas.' : 'Arrastra una elegida y se mueven todas; las flechas también las mueven. Ctrl+C copia, Ctrl+V pega y Suprimir borra. Lo copiado sirve en cualquier compás, patrón o canción.') : vz ? 'Arrastra una toma para moverla, o sus bordes para recortarla. Tu voz se guarda en este navegador y no se envía a ninguna parte.' : cuad ? (dedo.matches ? 'Toca un cuadro para poner un golpe y desliza para pintar varios. Mantenlo apretado para cambiar su fuerza.' : 'Haz clic en un cuadro para poner un golpe y arrastra para pintar varios. Si arrastras hacia arriba o abajo, cambia su fuerza. Con clic derecho, redobles.') : 'Toca para poner una nota, arrastra para alargarla y tócala de nuevo para sacarla. Las filas blancas calzan con el acorde; toca su nombre para cambiarlo.';
    if (vz) { vent.hidden = true; pintarVoces(q); return; } const dibuja = () => cuad ? pintarPasos(q) : pintarPiano(q); dibuja(); const largo = q.pasos > X.n; if (vent.hidden === largo) { vent.hidden = !largo; dibuja(); } /* mostrarlo puede cambiar el alto que queda */ if (largo) { const a = X.de / 16 + 1, b = a + X.n / 16 - 1; vent.querySelector('output').textContent = a === b ? 'Compás ' + a : (corta.matches ? '' : 'Compases ') + a + ' a ' + b; }
  }
  /* cómo se ve el patrón ahora: desde qué paso, cuántos caben y dónde cae cada uno */
  const X = { de: 0, n: 0, cw: 0, x: () => 0, paso: () => 0, alto: 0, arriba: 0 }, Y = { cw: 0, n: 0, alto: 36, cab: 0 };
  function ventana(q, ancho, min) { const cabe = Math.max(1, [8, 4, 2, 1].find(k => ancho / (k * 16) >= min) || 1), n = Math.min(q.pasos, cabe * 16); X.n = n; X.de = Math.min(Math.floor(V.de / (n / 16)) * n, q.pasos - n); }
  function lienzo(c, w, alto) { const k = Math.min(devicePixelRatio || 1, 2.5), W = Math.round(w * k), H = Math.round(alto * k); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; c.style.height = alto + 'px'; } const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, alto); return g; }
  const caja = (g, x, y, w, a, r) => { w = Math.max(0.5, w); a = Math.max(0.5, a); g.beginPath(); g.roundRect(x, y, w, a, entre(r, 0, Math.min(w, a) / 2)); g.fill(); };
  const claro = (c, k) => Mesas.mezcla(c, '#ffffff', k);

  /* ---------- cuadros: batería y sonidos tuyos ---------- */
  function pintarPasos(q) {
    const filas = $('#e-filas'); if (!igual('filas', [q.id, q.color, q.canales.map(id => { const c = canalDe(id); return [id, c.nombre, c.mudo, c.solo, falta(c)]; }), V.canal])) {
      const foco = document.activeElement && filas.contains(document.activeElement) ? document.activeElement.dataset.k : ''; filas.textContent = '';
      q.canales.forEach((id, f) => { const c = canalDe(id); filas.append(h('div', { class: 'e-fila', c: color(q) },
        h('button', { class: 'e-oir', 'data-k': 'o' + id, 'aria-label': 'Tocar ' + c.nombre, title: f < TECLAS.length ? 'Tecla ' + LETRAS[f] : null, html: svg('toca'), onpointerdown: e => { if (!e.button) golpear(pat(), f); }, onclick: e => { if (!e.detail) golpear(pat(), f); } }),
        h('button', { class: 'e-nf', 'data-k': 'n' + id, 'aria-pressed': V.canal === id, title: falta(c) ? 'Este sonido ya no está guardado. Elige otro.' : 'Elegir y ajustar este sonido', onclick: () => { elegirCanal(id); if (angosta.matches) irAVista('sonido'); } }, (falta(c) ? 'Falta: ' : '') + c.nombre),
        h('button', { class: 'e-m', 'data-k': 'm' + id, 'aria-pressed': c.mudo, 'aria-label': 'Silenciar ' + c.nombre, title: 'Silenciar', onclick: () => cambiar(() => { canalDe(id).mudo = !canalDe(id).mudo; }) }, 'M'))); });
      if (foco) { const b = [...filas.querySelectorAll('[data-k]')].find(b => b.dataset.k === foco); if (b) b.focus({ preventScroll: true }); }
    }
    X.alto = parseFloat(getComputedStyle($('#e-pasos')).getPropertyValue('--alto')) || 42; X.arriba = angosta.matches && !corta.matches ? 32 : 0; const w = $('#e-cp').parentElement.clientWidth; if (w < 60) return; /* en el teléfono puede no estar a la vista */ const gr = w > 700 ? 6 : w > 420 ? 5 : 4; ventana(q, w, dedo.matches ? 15 : 12); const G = X.n / 4, cw = X.cw = (w - (G - 1) * gr) / X.n; X.x = i => i * cw + Math.floor(i / 4) * gr; X.paso = x => { const g = entre(Math.floor(x / (4 * cw + gr)), 0, G - 1); return g * 4 + entre(Math.floor((x - g * (4 * cw + gr)) / cw), 0, 3); }; dibujarPasos(q, w);
  }
  function dibujarPasos(q, w) {
    const c = $('#e-cp'), g = lienzo(c, w, Math.max(1, q.canales.length) * X.alto), a = X.alto - X.arriba - 8, r = Math.min(6, X.cw * 0.24), hueco = X.cw > 18 ? 3 : 2, col = color(q);
    q.canales.forEach((id, f) => {
      const y = f * X.alto + X.arriba + 4, cc = canalDe(id), mudo = cc.mudo || q.mudo || (!cc.solo && P.canales.some(x => x.solo)); for (let i = 0; i < X.n; i++) { g.fillStyle = Math.floor((X.de + i) / 4) % 2 ? PAPEL2 : PAPEL; caja(g, X.x(i), y, X.cw - hueco, a, r); }
      const y0 = propios.get(cc.son), cola = y0 && y0.r ? y0.r.pulsos * dobla(P.bpm, y0.r) * 4 : 0; if (cola) { g.fillStyle = mudo ? '#c9c7bf' : claro(col, 0.45); for (const n of notasDe(q, id)) { const s = notasDe(q, id).find(z => z.t > n.t), a0 = Math.max(0, n.t - X.de), b0 = Math.min(X.n, Math.min(n.t + cola, s ? s.t : q.pasos) - X.de); if (b0 > a0) caja(g, X.x(a0), y + a * 0.3, X.x(b0 - 1) + X.cw - hueco - X.x(a0), a * 0.4, 4); } }
      for (const n of notasDe(q, id)) { const i = Math.floor(n.t) - X.de; if (i < 0 || i >= X.n) continue; const x = X.x(i), an = X.cw - hueco, b = X.cw > 16 ? 2 : 1.5, al = (a - 2 * b) * (0.22 + 0.78 * n.v), k = n.r || 1;
        const si = sel.z.has(n); if (si) { g.fillStyle = TINTA; caja(g, x - 2, y - 2, an + 4, a + 4, r + 2); } g.fillStyle = mudo ? '#8b8983' : TINTA; caja(g, x, y, an, a, r); g.fillStyle = si ? '#45454b' : mudo ? '#c9c7bf' : claro(col, 0.72); caja(g, x + b, y + b, an - 2 * b, a - 2 * b, r - b); g.fillStyle = si ? '#fff' : mudo ? '#a5a39b' : col; caja(g, x + b, y + a - b - al, an - 2 * b, al, r - b);
        if (k > 1) { g.fillStyle = mudo ? '#8b8983' : TINTA; for (let j = 1; j < k; j++) g.fillRect(x + b + (an - 2 * b) * j / k - 1, y + b, 2, a - 2 * b); } }
      if (V.cual === 'pasos' && V.cur.f === f && V.cur.t >= X.de && V.cur.t < X.de + X.n) { g.strokeStyle = TINTA; g.lineWidth = 3; g.beginPath(); g.roundRect(X.x(V.cur.t - X.de) - 1, y - 2, X.cw - hueco + 2, a + 4, r + 2); g.stroke(); }
    }); dibujarCaja(g);
  }
  const hallar = (l, t) => l.find(n => Math.floor(n.t) === t), quitarDe = (l, x) => { const i = l.indexOf(x); if (i >= 0) l.splice(i, 1); };
  const poner = (l, x) => { l.push(x); l.sort((a, b) => a.t - b.t || a.n - b.n); return x; };

  /* ---------- gestos sobre los cuadros, el piano y la canción ----------
     Es siempre el mismo: tocar pone o saca, arrastrar pinta o mueve. Mientras dura se escucha, y al soltar cuenta como un solo cambio */
  let gesto = null, tLargo = 0;
  const vivo = () => { sincronizar(); refrescar(); };
  function alzar(cancela) { const x = gesto; gesto = null; clearTimeout(tLargo); if (!x) return; if (cancela) { P = JSON.parse(x.antes); acomodar(); sincronizar(); refrescar(); return; } if (x.fin) x.fin(); anotar(x.antes); refrescar(); }
  function oirLienzo(c, baja, mueve, menuEn) {
    c.addEventListener('pointerdown', e => { if (e.button || gesto) return; c.focus({ preventScroll: true }); V.cual = ''; gesto = { antes: JSON.stringify(P), id: e.pointerId, x0: e.clientX, y0: e.clientY, tacto: e.pointerType === 'touch', movio: false }; if (baja(e, gesto) === false) { gesto = null; return; } if (c.id !== 'e-cc') V.sigue = false; try { c.setPointerCapture(e.pointerId); } catch (_) { /* el dedo ya se levantó */ } if (gesto.tacto && menuEn) tLargo = setTimeout(() => { const g = gesto; if (!g || g.movio) return; g.fin = null; alzar(); menuEn(e); }, 480); vivo(); });
    c.addEventListener('pointermove', e => { const g = gesto; if (!g || g.id !== e.pointerId) return; if (!g.movio && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) > (g.tacto ? 9 : 4)) { g.movio = true; clearTimeout(tLargo); } if (g.movio) { mueve(e, g); vivo(); } });
    c.addEventListener('pointerup', e => { if (gesto && gesto.id === e.pointerId) alzar(); }); c.addEventListener('pointercancel', e => { if (gesto && gesto.id === e.pointerId) alzar(true); });
    c.addEventListener('contextmenu', e => { e.preventDefault(); if (menuEn && !dedo.matches) menuEn(e); });
  }
  const enLienzo = (c, e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  function bajaPasos(e, g) {
    if (pat() && (sel.on || e.shiftKey)) return bajaSel(e, g); const q = pat(), [x, y] = enLienzo($('#e-cp'), e), f = Math.floor(y / X.alto), t = X.de + X.paso(x); if (!q || f < 0 || f >= q.canales.length || y - f * X.alto < X.arriba) return false; const c = canalDe(q.canales[f]), l = notasDe(q, c.id), n = hallar(l, t); V.canal = c.id; V.cur = { f, t };
    Object.assign(g, { c, l, t, ult: t, n, pone: !n, que: '' }); if (!n) { g.n = poner(l, { t, l: 1, n: 60, v: 0.8 }); if (!V.toca) probar(c, 60, 0.4, 0.8); } else g.fin = () => { if (!g.que) quitarDe(l, n); }; g.v0 = g.n.v;
  }
  function muevePasos(e, g) {
    if (g.sel) { mueveSel(e, g); return; }
    const dx = Math.abs(e.clientX - g.x0), dy = g.y0 - e.clientY, t = X.de + X.paso(enLienzo($('#e-cp'), e)[0]); if (!g.que) { if (!g.tacto && Math.abs(dy) > dx) g.que = 'fuerza'; else if (t !== g.t) { g.que = g.pone ? 'pinta' : 'borra'; if (!g.pone) quitarDe(g.l, g.n); } else return; }
    if (g.que === 'fuerza') { g.n.v = Math.round(entre(g.v0 + dy / 110, 0.12, 1) * 100) / 100; return; } const a = Math.min(g.ult, t), b = Math.max(g.ult, t); for (let k = a; k <= b; k++) { const n = hallar(g.l, k); if (g.que === 'pinta') { if (!n) poner(g.l, { t: k, l: 1, n: 60, v: g.n.v }); } else if (n) quitarDe(g.l, n); } g.ult = t;
  }
  function menuPaso(e) {
    if (enMenuSel(e)) return;
    const q = pat(), [x, y] = enLienzo($('#e-cp'), e), f = Math.floor(y / X.alto), t = X.de + X.paso(x); if (!q || f < 0 || f >= q.canales.length) return; const id = q.canales[f]; if (!hallar(notasDe(q, id), t)) cambiar(() => poner(notasDe(patDe(q.id), id), { t, l: 1, n: 60, v: 0.8 })); menuGolpe(q.id, id, t, e.clientX, e.clientY);
  }
  function menuGolpe(qid, id, t, x, y) {
    const de = () => hallar(notasDe(patDe(qid), id), t), n = de(); if (!n) return; const pon = o => () => cambiar(() => Object.assign(de(), o)), r = n.r || 1, eq = v => Math.abs(n.v - v) < 0.13; menu(x, y, [{ t: 'Fuerza' }, ['Suave', pon({ v: 0.4 }), eq(0.4)], ['Normal', pon({ v: 0.8 }), eq(0.8) || (n.v > 0.53 && n.v < 0.9)], ['Fuerte', pon({ v: 1 }), n.v >= 0.9], { t: 'Redoble' }, ...[1, 2, 3, 4].map(k => [k === 1 ? 'Un golpe' : k + ' golpes', pon({ r: k === 1 ? undefined : k }), r === k]), '-', ['Quitar', () => cambiar(() => quitarDe(notasDe(patDe(qid), id), de()))]]);
  }

  /* ---------- piano: notas de los instrumentos ---------- */
  /* las filas que se ven: solo las notas del tono, para que nada suene mal, más las que ya estén puestas */
  function alturas(q) { const u = new Set(); for (const id of q.canales) for (const n of notasDe(q, id)) u.add(n.n); const l = []; for (let n = 103; n >= 24; n--) if (V.todas || M.enTono(P, n) || u.has(n)) l.push(n); return l; }
  const KX = 56, KY = 26;
  function pintarPiano(q) {
    const c = $('#e-cn'), w = c.parentElement.clientWidth - parseFloat(getComputedStyle(c.parentElement).paddingLeft), alto = c.parentElement.clientHeight; if (w < KX + 40 || alto < 60) return; const ideal = dedo.matches ? 30 : 23, l = X.alturas = alturas(q), nf = X.nf = Math.max(5, Math.floor((alto - KY) / ideal)); X.hf = (alto - KY) / nf;
    if (V.centrar) { V.centrar = false; const c0 = canalDe(q.canales[0]), t = q.canales.flatMap(id => notasDe(q, id)).map(n => n.n), mid = t.length ? (Math.max(...t) + Math.min(...t)) / 2 : (M.porId.get(c0.son) || {}).o || 60; let k = l.findIndex(n => n <= mid); if (k < 0) k = l.length - 1; V.tope = l[entre(k - (nf >> 1), 0, Math.max(0, l.length - nf))]; }
    X.f0 = entre(l.findIndex(n => n <= V.tope), 0, Math.max(0, l.length - nf)); ventana(q, w - KX, dedo.matches ? 13 : 9); X.cw = (w - KX) / X.n; X.x = i => KX + i * X.cw; X.paso = x => entre(Math.floor((x - KX) / X.cw * 4) / 4, 0, X.n - 0.01); dibujarPiano(q, w, alto);
  }
  function dibujarPiano(q, w, alto) {
    const g = lienzo($('#e-cn'), w, alto), { hf, nf, f0, cw, n: N, de, alturas: l } = X, col = color(q), E = M.ESCALAS[P.escala], abajo = KY + nf * hf, comp = N / 16; g.textBaseline = 'middle';
    for (let b = 0; b < comp; b++) { // cada compás pinta de blanco las notas de su acorde
      const k = P.prog[(de / 16 + b) % P.prog.length], ac = new Set([0, 2, 4].map(z => mod(M.deGrado(P, k + z), 12))), x = X.x(b * 16), an = 16 * cw; for (let f = 0; f < nf; f++) { const n = l[f0 + f]; if (n === undefined) break; const fuera = !E.includes(mod(n - P.raiz, 12)); g.fillStyle = fuera ? '#cbc9c1' : ac.has(mod(n, 12)) ? '#ffffff' : PAPEL; g.fillRect(x, KY + f * hf, an, hf); }
      g.fillStyle = TINTA; g.font = '650 14px Archivo'; g.textAlign = 'left'; g.fillText(M.nombreAcorde(P, k), x + 6, KY / 2 + 1); if (an > 120) { g.fillStyle = '#5d5c5a'; g.font = '500 12px "Chivo Mono"'; g.textAlign = 'right'; g.fillText(String(de / 16 + b + 1), x + an - 6, KY / 2 + 1); }
    }
    g.fillStyle = RAYA; for (let f = 1; f < nf; f++) g.fillRect(KX, KY + f * hf - 0.5, w - KX, 1); for (let i = 1; i < N; i++) { const b = i % 16 === 0, p = i % 4 === 0; if (!b && !p && cw < 11) continue; g.fillStyle = b ? TINTA : p ? '#96948c' : '#d8d6ce'; g.fillRect(X.x(i) - (b ? 1 : 0.5), b ? 0 : KY, b ? 2 : 1, abajo); }
    for (let f = 0; f < nf; f++) { const n = l[f0 + f]; if (n === undefined) break; const y = KY + f * hf, r = mod(n - P.raiz, 12) === 0, neg = V.todas && [1, 3, 6, 8, 10].includes(mod(n, 12)); g.fillStyle = r ? col : neg ? TINTA : '#ffffff'; g.fillRect(0, y, KX - 3, hf - 1); g.fillStyle = neg && !r ? '#fff' : TINTA; g.font = (r ? '800' : '600') + ' 13px Archivo'; g.textAlign = 'left'; g.fillText(M.nota(n), 6, y + hf / 2 + 0.5); }
    g.fillStyle = TINTA; g.fillRect(KX - 3, 0, 3, abajo); g.save(); g.beginPath(); g.rect(KX, KY, w - KX, nf * hf); g.clip(); const mudo = q.mudo || q.canales.every(id => canalDe(id).mudo);
    for (const id of q.canales) for (const n of notasDe(q, id)) { const f = l.indexOf(n.n) - f0; if (f < 0 || f >= nf || n.t + n.l <= de || n.t >= de + N) continue; const x = X.x(n.t - de), y = KY + f * hf + 1, an = Math.max(5, n.l * cw - 1.5), a = hf - 2, b = 2, si = sel.z.has(n); if (si) { g.fillStyle = TINTA; caja(g, x - 2, y - 2, an + 4, a + 4, 6); } g.fillStyle = mudo ? '#8b8983' : TINTA; caja(g, x, y, an, a, 5); g.fillStyle = si ? '#fff' : mudo ? '#c9c7bf' : claro(col, (1 - n.v) * 0.85); caja(g, x + b, y + b, an - 2 * b, a - 2 * b, 3.5); if (n.r > 1) { g.fillStyle = TINTA; for (let j = 1; j < n.r; j++) g.fillRect(x + an * j / n.r - 1, y, 2, a); } if (an > 20) { g.fillStyle = mudo ? '#8b8983' : TINTA; g.fillRect(x + an - 6.5, y + a * 0.28, 2, a * 0.44); } }
    if (V.cual === 'piano') { const f = entre(V.cur.f, 0, nf - 1); g.strokeStyle = TINTA; g.lineWidth = 3; g.beginPath(); g.roundRect(X.x(V.cur.t - de), KY + f * hf, cw, hf, 5); g.stroke(); } dibujarCaja(g); g.restore();
  }
  function dibujarCaja(g) { if (!sel.caja) return; const [a, b, c, d] = sel.caja; g.fillStyle = 'rgba(18,18,20,.1)'; g.fillRect(a, b, c - a, d - b); g.strokeStyle = TINTA; g.lineWidth = 2; g.setLineDash([7, 5]); g.strokeRect(a, b, c - a, d - b); g.setLineDash([]); }
  const cual = q => canalDe(q.canales[0]), filaDe = y => entre(Math.floor((y - KY) / X.hf), 0, X.nf - 1), notaDe = f => X.alturas[entre(X.f0 + f, 0, X.alturas.length - 1)];
  const notaEn = (l, t, n) => { let r = null; for (const x of l) if (x.n === n && t >= x.t && t < x.t + Math.max(x.l, 0.6)) r = x; return r; };
  /* las notas que se ponen o se mueven juntas: con Acorde, las tres que parten a la vez */
  const juntas = (l, x) => V.acorde ? l.filter(y => y.t === x.t) : [x], apilar = n => { if (!V.acorde) return [n]; const { k, resto } = M.aGrado(P, n); return resto ? [n] : [0, 2, 4].map(z => M.deGrado(P, k + z)); };
  function bajaPiano(e, g) {
    const q = pat(), [x, y] = enLienzo($('#e-cn'), e), c = q && cual(q); if (!c) return false; V.canal = c.id; if (y < KY) { if (x > KX) { const b = Math.floor((X.de + (x - KX) / X.cw) / 16); menuAcorde(mod(b, P.prog.length), e.clientX, e.clientY); } return false; }
    if (x >= KX && (sel.on || e.shiftKey)) return bajaSel(e, g); const f = filaDe(y), n = notaDe(f); if (x < KX) { g.tecla = n; empezarNota('raton', c, apilar(n)); g.fin = () => soltarNota('raton'); return; } const l = notasDe(q, c.id), t = X.de + (x - KX) / X.cw, ya = notaEn(l, t, n); V.cur = { f, t: Math.floor(t) }; Object.assign(g, { c, l, f });
    if (ya) { const an = ya.l * X.cw, borde = (ya.t + ya.l - t) * X.cw; g.l0 = juntas(l, ya).map(z => ({ z, t: z.t, l: z.l, f: X.alturas.indexOf(z.n) })); g.que = an > 14 && borde < Math.min(12, an * 0.36) ? 'largo' : 'mueve'; g.t0 = t; g.fin = () => { if (!g.movio) { for (const { z } of g.l0) quitarDe(l, z); V.largo = ya.l; } else V.largo = ya.l; ordenar(l); }; probar(c, g.l0.map(z => z.z.n), 0.25); }
    else { const s = Math.floor(t), nn = apilar(n).filter(z => !notaEn(l, s, z)); g.l0 = nn.map(z => ({ z: poner(l, { t: s, l: Math.min(V.largo, q.pasos - s), n: z, v: 0.8 }), t: s, f: X.alturas.indexOf(z) })); g.que = 'nueva'; g.t0 = t; g.f0 = f; g.fin = () => { if (g.l0[0]) V.largo = g.l0[0].z.l; ordenar(l); }; probar(c, nn, 0.3); }
  }
  const ordenar = l => l.sort((a, b) => a.t - b.t || a.n - b.n);
  function muevePiano(e, g) {
    if (g.sel) { mueveSel(e, g); return; }
    const [x, y] = enLienzo($('#e-cn'), e), q = pat(); if (g.tecla !== undefined) { const n = notaDe(filaDe(y)); if (n !== g.tecla) { soltarNota('raton'); g.tecla = n; empezarNota('raton', cual(q), apilar(n)); } return; } const t = X.de + (x - KX) / X.cw, fino = e.altKey ? 0.25 : 1, df = Math.floor((y - KY) / X.hf) - g.f;
    if (g.que === 'mueve') { let dt = Math.round((t - g.t0) / fino) * fino; const a = Math.min(...g.l0.map(z => z.t)), b = Math.max(...g.l0.map(z => z.t)); dt = entre(dt, -a, q.pasos - fino - b); const antes = g.l0[0].z.n; for (const z of g.l0) { z.z.t = z.t + dt; z.z.n = X.alturas[entre(z.f + df, 0, X.alturas.length - 1)]; } if (g.l0[0].z.n !== antes) probar(g.c, g.l0.map(z => z.z.n), 0.2); }
    else { const fin = Math.max(fino, Math.ceil((t - g.l0[0].t) / fino - (g.que === 'largo' ? 0.5 : 0.15)) * fino); if (g.que === 'largo' || Math.abs(e.clientX - g.x0) > X.cw * 0.5) for (const z of g.l0) z.z.l = Math.min(g.que === 'nueva' && fin < 1 ? 1 : fin, q.pasos - z.z.t); if (g.que === 'nueva') { const antes = g.l0[0].z.n; for (const z of g.l0) z.z.n = X.alturas[entre(z.f + df, 0, X.alturas.length - 1)]; if (g.l0[0].z.n !== antes) probar(g.c, g.l0.map(z => z.z.n), 0.2); } }
  }
  const enMenuSel = e => { const q = pat(); if (!sel.on || !q) return false; const [x, y] = enLienzo(lonaDe(q), e), ya = (enCuadros(q) || y >= KY && x >= KX) && loDeAhi(q, x, y); if (ya && !sel.z.has(ya[0])) { sel.z.set(...ya); refrescar(); } if (ya || sel.z.size) menuSel(e.clientX, e.clientY); return true; };
  function menuNota(e) { if (enMenuSel(e)) return; const q = pat(), [x, y] = enLienzo($('#e-cn'), e), c = q && cual(q); if (!c || y < KY || x < KX) return; const z = notaEn(notasDe(q, c.id), X.de + (x - KX) / X.cw, notaDe(filaDe(y))); if (z) menuDeNota(q.id, c.id, z, e.clientX, e.clientY); }
  function menuDeNota(qid, id, z, x, y) {
    const es = w => w.t === z.t && w.n === z.n, de = () => { const l = notasDe(patDe(qid), id), w = l.find(es); return w ? [l, juntas(l, w)] : [l, []]; }, pon = o => () => cambiar(() => { for (const w of de()[1]) Object.assign(w, o); }), r = z.r || 1;
    menu(x, y, [{ t: 'Fuerza' }, ['Suave', pon({ v: 0.45 }), z.v < 0.6], ['Normal', pon({ v: 0.8 }), z.v >= 0.6 && z.v < 0.92], ['Fuerte', pon({ v: 1 }), z.v >= 0.92], { t: 'Repetir' }, ...[1, 2, 3, 4].map(k => [k === 1 ? 'Una vez' : k + ' veces', pon({ r: k === 1 ? undefined : k }), r === k]), '-', ['Quitar', () => cambiar(() => { const [l, w] = de(); for (const a of w) quitarDe(l, a); })]]);
  }
  function menuAcorde(i, x, y) { const E = M.ESCALAS[P.escala].length; menu(x, y, [{ t: P.prog.length > 1 ? 'Acorde del compás ' + (i + 1) : 'Acorde' }, ...Array.from({ length: Math.min(7, E) }, (_, k) => [M.nombreAcorde(P, k), () => { const l = P.prog.slice(); l[i] = k; cambiar(() => M.cambiarAcordes(P, l)); }, P.prog[i] === k])]); }
  /* el puntero cuenta qué se puede hacer en cada lugar */
  function puntero(e) {
    if (gesto || e.pointerType === 'touch') return; const c = e.currentTarget, q = pat(), [x, y] = enLienzo(c, e); let v = 'pointer'; if (c.id === 'e-cn' && q && X.nf) { const l = cual(q) ? notasDe(q, cual(q).id) : [], t = X.de + (x - KX) / X.cw, n = x > KX && y > KY ? notaEn(l, t, notaDe(filaDe(y))) : null; v = sel.on && x > KX && y > KY ? (n ? 'grab' : 'crosshair') : y < KY ? (x > KX ? 'pointer' : 'default') : n ? (n.l * X.cw > 14 && (n.t + n.l - t) * X.cw < Math.min(12, n.l * X.cw * 0.36) ? 'ew-resize' : 'grab') : x < KX ? 'pointer' : 'cell'; }
    if (c.id === 'e-cp' && sel.on && q) v = loDeAhi(q, x, y) ? 'grab' : 'crosshair';
    if (c.id === 'e-cv') { const z = filaVoz(y), a = z && agarre(z, x, 11); v = !a ? 'pointer' : a === 'mueve' ? 'grab' : 'ew-resize'; }
    if (c.style.cursor !== v) c.style.cursor = v; const ay = c.id === 'e-cn' && y < KY && x > KX ? 'Cambiar este acorde' : c.id === 'e-cv' ? (y < R.arriba || !filaVoz(y) ? 'Tocar desde aquí' : '') : c.id === 'e-regla' ? (y < 23 ? 'Nombrar, repetir o duplicar esta parte' : 'Tocar desde aquí') : ''; if (c.title !== ay) c.title = ay;
  }
  /* ---------- elegir varias ----------
     Con «Elegir», o arrastrando con Mayúscula, se marcan varias notas o golpes. Después se mueven, se copian o se borran como si fueran una.
     Lo copiado se puede pegar en otro compás, en otro patrón y hasta en otra canción */
  const sel = { on: false, solo: false, z: new Map(), pat: null, caja: null }; let porta = null; // z: cada nota elegida y su sonido · solo: se prendió con Mayúscula, así que se apaga al tocar afuera
  const seElige = q => !!q && !esVoz(q) && V.tab !== 'mezcla', cosas = (q, n) => enCuadros(q) ? plural(n, 'golpe', 'golpes') : plural(n, 'nota', 'notas');
  function revisarSel() { // lo que ya no existe deja de estar elegido
    const q = pat(); if (!seElige(q)) sel.on = false; if (!sel.on || sel.pat !== q.id) { sel.z.clear(); sel.pat = q ? q.id : null; } for (const [z, c] of sel.z) if (!(q.notas[c] || []).includes(z)) sel.z.delete(z);
  }
  function elegirVarias(si, solo) { const q = pat(); sel.on = (si === undefined ? !sel.on : si) && seElige(q); sel.solo = !!solo; sel.caja = null; if (!sel.on) sel.z.clear(); else sel.pat = q.id; refrescar(); }
  const elegirTodas = () => { const q = pat(); if (!seElige(q)) return; elegirVarias(true, sel.solo || !sel.on); for (const id of enCuadros(q) ? q.canales : [cual(q).id]) for (const z of notasDe(q, id)) sel.z.set(z, id); voz(cosas(q, sel.z.size) + ' elegidas'); refrescar(); };
  /* qué hay justo ahí, y qué queda dentro de un cuadro dibujado */
  function loDeAhi(q, x, y) {
    if (enCuadros(q)) { const f = Math.floor(y / X.alto), id = q.canales[f], z = id && y - f * X.alto >= X.arriba && hallar(notasDe(q, id), X.de + X.paso(x)); return z ? [z, id] : null; }
    const c = cual(q), z = c && notaEn(notasDe(q, c.id), X.de + (x - KX) / X.cw, notaDe(filaDe(y))); return z ? [z, c.id] : null;
  }
  function enCaja(q, [x0, y0, x1, y1]) {
    const l = [], cuad = enCuadros(q); (cuad ? q.canales : [cual(q).id]).forEach((id, i) => { for (const z of notasDe(q, id)) { const t = z.t - X.de, f = cuad ? i : X.alturas.indexOf(z.n) - X.f0; if (t + (cuad ? 1 : z.l) <= 0 || t >= X.n || f < 0 || !cuad && f >= X.nf) continue; const a = X.x(cuad ? Math.floor(t) : t), b = a + (cuad ? X.cw : z.l * X.cw), c = cuad ? f * X.alto + X.arriba : KY + f * X.hf, d = cuad ? (f + 1) * X.alto : c + X.hf; if (a <= x1 && b >= x0 && c <= y1 && d >= y0) l.push([z, id]); } }); return l;
  }
  const lonaDe = q => $(enCuadros(q) ? '#e-cp' : '#e-cn');
  function bajaSel(e, g) {
    const q = pat(), [x, y] = enLienzo(lonaDe(q), e), ya = loDeAhi(q, x, y), cuad = enCuadros(q); if (!sel.on) elegirVarias(true, true); Object.assign(g, { sel: true, cuad, q, a: [x, y], suma: e.shiftKey || e.ctrlKey || e.metaKey || !!ya && (g.tacto || !sel.solo) }); // con el botón «Elegir», cada clic suma o suelta una
    if (!ya || !sel.z.has(ya[0])) { g.que = 'caja'; g.base = g.suma ? new Map(sel.z) : new Map(); g.ya = ya; } // desde una elegida se mueven todas; desde cualquier otra parte se dibuja un cuadro
    else { g.que = 'mueve'; [g.z, g.c] = ya; g.al = X.alturas; g.l0 = [...sel.z].map(([z, c]) => ({ z, t: z.t, f: cuad ? q.canales.indexOf(c) : g.al.indexOf(z.n) })); g.df = 0; if (!V.toca) probar(canalDe(g.c), g.z.n, 0.2, g.z.v); }
    g.fin = () => finSel(g);
  }
  function mueveSel(e, g) {
    const { q, cuad } = g, [x, y] = enLienzo(lonaDe(q), e); if (g.que === 'caja') { sel.caja = [Math.min(g.a[0], x), Math.min(g.a[1], y), Math.max(g.a[0], x), Math.max(g.a[1], y)]; sel.z = new Map([...g.base, ...enCaja(q, sel.caja)]); return; }
    const fino = !cuad && e.altKey ? 0.25 : 1, ts = g.l0.map(z => z.t), fs = g.l0.map(z => z.f), tope = (cuad ? q.canales : g.al).length - 1; let dt = cuad ? X.paso(x) - X.paso(g.a[0]) : Math.round((x - g.a[0]) / X.cw / fino) * fino, df = cuad ? Math.floor(y / X.alto) - Math.floor(g.a[1] / X.alto) : Math.floor((y - KY) / X.hf) - Math.floor((g.a[1] - KY) / X.hf);
    dt = entre(dt, -Math.min(...ts), q.pasos - fino - Math.max(...ts)); df = entre(df, -Math.min(...fs), tope - Math.max(...fs)); for (const z of g.l0) llevar(q, z.z, z.t + dt, z.f + df, g.al); if (df !== g.df && !cuad) probar(canalDe(g.c), g.l0.slice(0, 5).map(z => z.z.n), 0.2); g.df = df;
  }
  /* deja una nota en otro paso y otra fila. En los cuadros, cambiar de fila es cambiar de sonido */
  function llevar(q, z, t, f, al) { z.t = t; if (!enCuadros(q)) { z.n = al[f]; return; } const c = sel.z.get(z), c2 = q.canales[f]; if (c !== c2) { quitarDe(notasDe(q, c), z); notasDe(q, c2).push(z); sel.z.set(z, c2); } }
  function finSel(g) {
    sel.caja = null; if (g.que === 'caja') { if (!g.movio) { if (!g.suma) sel.z.clear(); if (g.ya) { sel.z.set(...g.ya); if (!V.toca) probar(canalDe(g.ya[1]), g.ya[0].n, 0.2, g.ya[0].v); } } if (!sel.z.size && sel.solo) sel.on = false; else if (g.movio) voz(sel.z.size ? cosas(g.q, sel.z.size) + ' elegidas' : 'Nada elegido'); return; }
    if (!g.movio) { if (g.suma) sel.z.delete(g.z); else sel.z = new Map([[g.z, sel.z.get(g.z)]]); return; } asentarSel(g.q);
  }
  /* donde caen, mandan ellas: lo que había justo debajo se va */
  function asentarSel(q) { const cuad = enCuadros(q); for (const c of new Set(sel.z.values())) { const l = notasDe(q, c), mias = l.filter(z => sel.z.has(z)); for (const z of [...l]) if (!sel.z.has(z) && mias.some(w => cuad ? Math.floor(w.t) === Math.floor(z.t) : w.t === z.t && w.n === z.n)) quitarDe(l, z); ordenar(l); } }
  function moverSel(dt, df, octava) {
    const q = pat(), cuad = enCuadros(q), l = [...sel.z]; if (!l.length || (octava && cuad)) return; const al = X.alturas, fila = ([z, c]) => cuad ? q.canales.indexOf(c) : al.indexOf(z.n), ts = l.map(([z]) => z.t), fs = l.map(fila);
    if (Math.min(...ts) + dt < 0 || Math.max(...ts) + dt >= q.pasos || (octava ? l.some(([z]) => z.n + octava * 12 < 24 || z.n + octava * 12 > 103) : Math.min(...fs) + df < 0 || Math.max(...fs) + df > (cuad ? q.canales : al).length - 1)) { avisar('Hasta ahí llegan.', 1.6); return; }
    cambiar(() => { l.forEach(([z], i) => { if (octava) z.n += octava * 12; else llevar(q, z, ts[i] + dt, fs[i] + df, al); }); asentarSel(q); }, 'mover sel'); if ((df || octava) && !V.toca && !cuad) probar(canalDe(l[0][1]), l.slice(0, 5).map(([z]) => z.n), 0.2); verSel();
  }
  /* que lo elegido quede a la vista */
  function verSel() {
    if (!sel.z.size) return; const q = pat(), l = [...sel.z.keys()], t = Math.min(...l.map(z => z.t)); if (t < X.de || t >= X.de + X.n) { V.de = Math.floor(t / 16); V.sigue = false; } if (!enCuadros(q)) { const al = alturas(q), fs = l.map(z => al.indexOf(z.n)), a = Math.min(...fs), b = Math.max(...fs); if (a < X.f0) V.tope = al[a]; else if (b >= X.f0 + X.nf) V.tope = al[Math.min(a, b - X.nf + 1)]; } refrescar();
  }
  const faltan = () => { if (sel.z.size) return false; avisar(dedo.matches ? 'Primero toca las que quieras, o dibuja un cuadro sobre ellas.' : 'Primero elige algunas: haz clic en ellas, o dibuja un cuadro.', 3.5); return true; };
  function copiarSel(calla) {
    if (faltan()) return false; const q = pat(), l = [...sel.z]; porta = { cuad: enCuadros(q), n: l.length, base: Math.floor(Math.min(...l.map(([z]) => z.t)) / 16) * 16, z: l.map(([z, c]) => ({ ...copia(z), c, son: canalDe(c).son, f: q.canales.indexOf(c) })) }; if (!calla) avisar(cosas(q, l.length) + (l.length === 1 ? ' copiad' : ' copiad') + (porta.cuad ? 'o' : 'a') + (l.length === 1 ? '' : 's') + '. Ve a otro compás o a otro patrón y toca Pegar.', 5); refrescar(); return true;
  }
  /* l: [nota, sonido]. Las suma al patrón corridas en dt pasos, y quedan elegidas */
  function sumarSel(q, l, dt) {
    const cuad = enCuadros(q), nuevas = []; cambiar(() => { for (const [z, c] of l) { const t = z.t + dt; if (t < 0 || t >= q.pasos) continue; const a = notasDe(q, c), ya = a.find(w => cuad ? Math.floor(w.t) === Math.floor(t) : w.t === t && w.n === z.n), n = ya || poner(a, { t, l: 1, n: 60, v: 0.8 }); n.l = Math.min(z.l, q.pasos - t); n.n = z.n; n.v = z.v; if (z.r > 1) n.r = z.r; else delete n.r; nuevas.push([n, c]); } });
    sel.on = true; sel.pat = q.id; sel.z = new Map(nuevas); verSel(); refrescar(); return nuevas.length;
  }
  function pegarSel() {
    const q = pat(); if (!porta || !seElige(q)) { avisar('Todavía no has copiado nada.', 3); return; } const cuad = enCuadros(q); if (porta.cuad !== cuad) { avisar(porta.cuad ? 'Copiaste golpes: van en un patrón de cuadros.' : 'Copiaste notas: van en un patrón con piano.', 4.5); return; }
    const l = porta.z.map(z => [z, cuad ? q.canales.includes(z.c) ? z.c : q.canales.find(c => canalDe(c).son === z.son) || q.canales[z.f] : cual(q).id]).filter(x => x[1]); if (!l.length) { avisar('Este patrón no tiene esos sonidos.', 4); return; }
    // en el primer compás a la vista donde no choque con lo que hay; si no queda ninguno libre, en el primero que se ve
    const tapa = b => l.some(([z, c]) => { const t = z.t - porta.base + b; return notasDe(q, c).some(w => cuad ? Math.floor(w.t) === Math.floor(t) : w.n === z.n && t < w.t + w.l && t + z.l > w.t); }), largo = Math.max(...l.map(([z]) => z.t)) - porta.base; let b = X.de; for (let k = X.de; k + largo < q.pasos; k += 16) if (!tapa(k)) { b = k; break; }
    const n = sumarSel(q, l, b - porta.base); avisar(n ? 'Pegado en el compás ' + (b / 16 + 1) + '. Arrástralo si lo quieres en otra parte.' : 'No cabe en este patrón.', 4);
  }
  /* una copia justo después, para repetir una frase */
  function doblarSel() {
    if (faltan()) return; const q = pat(), l = [...sel.z], a = Math.min(...l.map(([z]) => z.t)), b = Math.max(...l.map(([z]) => z.t + (enCuadros(q) ? 1 : z.l))), u = [4, 8].find(u => b - Math.floor(a / u) * u <= u) || 16, salto = Math.ceil((b - Math.floor(a / u) * u) / u) * u;
    if (a + salto >= q.pasos) { avisar('No queda espacio después. Alarga el patrón, o cópialas a otro.', 4.5); return; } sumarSel(q, l.map(([z, c]) => [{ ...z }, c]), salto);
  }
  function borrarSel() { if (faltan()) return; const q = pat(), n = sel.z.size; cambiar(() => { for (const [z, c] of sel.z) quitarDe(notasDe(q, c), z); }); sel.z.clear(); if (sel.solo) sel.on = false; avisar(n === 1 ? 'Se borró una.' : 'Se borraron ' + n + '.', 5, 'Deshacer', () => deshacer(true)); refrescar(); }
  const ponerSel = o => cambiar(() => { for (const z of sel.z.keys()) for (const k in o) if (o[k] === undefined) delete z[k]; else z[k] = o[k]; });
  function menuSel(x, y) {
    const q = pat(), cuad = enCuadros(q), v = [...sel.z.keys()].map(z => z.v), eq = f => v.length > 0 && v.every(f); if (!sel.z.size) { menu(x, y, [['Elegir todas', elegirTodas]]); return; }
    menu(x, y, [{ t: 'Fuerza de ' + (sel.z.size === 1 ? 'la elegida' : 'las ' + sel.z.size) }, ['Suave', () => ponerSel({ v: 0.42 }), eq(v => v < 0.6)], ['Normal', () => ponerSel({ v: 0.8 }), eq(v => v >= 0.6 && v < 0.92)], ['Fuerte', () => ponerSel({ v: 1 }), eq(v => v >= 0.92)], ...(cuad ? [] : ['-', ['Subir una octava', () => moverSel(0, 0, 1)], ['Bajar una octava', () => moverSel(0, 0, -1)]]), '-', ['Elegir todas', elegirTodas]]);
  }
  function pintarSel() { // la barra cambia mientras eliges
    raiz.classList.toggle('eligiendo', sel.on); $('#e-sel').setAttribute('aria-pressed', sel.on); if (!sel.on) return; const q = pat(), n = sel.z.size, p = !!porta && porta.cuad === enCuadros(q); if (igual('sel', [n, p, enCuadros(q), dedo.matches, angosta.matches])) return;
    $('#e-scuantas').textContent = n ? innerWidth < 385 ? n : cosas(q, n) : angosta.matches ? '' : (dedo.matches ? 'Toca' : 'Haz clic') + ' o dibuja un cuadro'; for (const s of ['#e-scopia', '#e-sdobla', '#e-sborra']) $(s).disabled = !n; $('#e-spega').disabled = !p;
  }

  /* sube o baja lo que se ve del piano */
  function correrPiano(n) { const l = X.alturas; if (!l) return; V.tope = l[entre(X.f0 + n, 0, Math.max(0, l.length - X.nf))]; refrescar(); }

  /* ---------- mezcla ---------- */
  function pintarMezcla() {
    const caja0 = $('#e-mezcla'); if (!igual('mezcla', [P.canales.map(c => [c.id, c.nombre, c.mudo, c.solo, (suyo(c.id) || {}).color]), V.canal])) {
      const foco = caja0.contains(document.activeElement) ? document.activeElement.dataset.k : ''; caja0.textContent = ''; const tira = (id, nombre, c, op) => h('div', { class: 'e-tira' + (V.canal === id ? ' si' : ''), c }, op.n || h('span', { class: 'e-nf' }, nombre), h('div', { class: 'e-fader' }, h('span', { class: 'e-vu', 'data-vu': id }, h('i')), h('input', { type: 'range', min: 0, max: 1, step: 0.01, 'data-k': 'v' + id, 'data-vol': id, 'aria-label': 'Volumen de ' + nombre, oninput: op.pon, ondblclick: op.normal })), h('output', { 'data-num': id }), op.b);
      for (const c of P.canales) { const q = suyo(c.id); if (!q) continue; const id = c.id; caja0.append(tira(id, c.nombre, color(q), { pon: e => cambiar(() => { canalDe(id).vol = +e.target.value; }, 'vol' + id), normal: () => cambiar(() => { const x = canalDe(id), s = M.porId.get(x.son); x.vol = s ? s.v : 0.7; }), n: h('button', { class: 'e-nf', 'data-k': 'n' + id, 'aria-pressed': V.canal === id, onclick: () => { elegirCanal(id); if (angosta.matches) irAVista('sonido'); } }, c.nombre),
        b: h('div', { class: 'e-ms' }, h('button', { class: 'e-m', 'data-k': 'm' + id, 'aria-pressed': c.mudo, 'aria-label': 'Silenciar ' + c.nombre, title: 'Silenciar', onclick: () => cambiar(() => { canalDe(id).mudo = !canalDe(id).mudo; }) }, 'M'), h('button', { class: 'e-m', 'data-k': 's' + id, 'aria-pressed': c.solo, 'aria-label': 'Escuchar solo ' + c.nombre, title: 'Escuchar solo este', onclick: () => cambiar(() => { canalDe(id).solo = !canalDe(id).solo; }) }, 'S')) })); }
      caja0.append(tira('todo', 'Todo', TINTA, { pon: e => cambiar(() => { P.vol = +e.target.value; }, 'voltodo'), normal: () => cambiar(() => { P.vol = 0.85; }), b: h('div', { class: 'e-ms' }) })); if (foco) { const b = [...caja0.querySelectorAll('[data-k]')].find(b => b.dataset.k === foco); if (b) b.focus({ preventScroll: true }); }
    }
    for (const i of caja0.querySelectorAll('[data-vol]')) { const v = i.dataset.vol === 'todo' ? P.vol : canalDe(i.dataset.vol).vol; if (+i.value !== v) i.value = v; } for (const o of caja0.querySelectorAll('[data-num]')) o.textContent = Math.round((o.dataset.num === 'todo' ? P.vol : canalDe(o.dataset.num).vol) * 100); medidores();
  }
  function medidores() { let hay = false; for (const e of raiz.querySelectorAll('[data-vu]')) { const v = Math.sqrt(entre(e.dataset.vu === 'todo' ? va.pico : va.picos[e.dataset.vu] || 0, 0, 1)); if (v > 0.02) hay = true; e.firstChild.style.transform = 'scaleY(' + (v > 0.02 ? v : 0).toFixed(3) + ')'; } if (!V.toca) { va.pico *= 0.85; for (const k in va.picos) va.picos[k] *= 0.85; } return hay; }

  /* ---------- el sonido elegido ---------- */
  const AJUSTES = [['vol', 'Volumen', 0, 1, 0.01, x => Math.round(x * 100)], ['a.brillo', 'Brillo', 0, 1, 0.01, x => Math.round(x * 100)], ['a.ataque', 'Entrada', 0, 1, 0.01, x => Math.round(x * 100), 'Más alto: entra de a poco'], ['a.cola', 'Salida', 0, 1, 0.01, x => Math.round(x * 100), 'Más alto: queda sonando'], ['a.tono', 'Tono', -12, 12, 1, x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x)],
    ['eco', 'Eco', 0, 1, 0.01, x => Math.round(x * 100)], ['sala', 'Sala', 0, 1, 0.01, x => Math.round(x * 100), 'Como si sonara en un lugar grande'], ['fuerza', 'Fuerza', 0, 1, 0.01, x => Math.round(x * 100), 'Lo ensucia y lo hace más presente'], ['bombeo', 'Bombeo', 0, 1, 0.01, x => Math.round(x * 100), 'Se agacha con cada bombo'], ['pan', 'Lado', -1, 1, 0.05, x => Math.abs(x) < 0.03 ? 'Centro' : (x < 0 ? 'Izq ' : 'Der ') + Math.round(Math.abs(x) * 100)]];
  const leer = (c, k) => k.startsWith('a.') ? c.ajustes[k.slice(2)] : c[k], ponle = (c, k, v) => { if (k.startsWith('a.')) c.ajustes[k.slice(2)] = v; else c[k] = v; };
  /* la voz se arregla distinto: primero cómo suena en general, después los detalles */
  const AFINA = [['No', 0, 'Tu voz tal como la cantaste'], ['Suave', 0.35, 'Corrige las notas sin que se note'], ['Medio', 0.7, 'Se empieza a notar'], ['Fuerte', 1, 'El efecto robótico del trap y el reggaetón']];
  const VOCES = [['Natural', { limpia: 0.35, brillo: 0.5, doble: 0, telefono: false }, { eco: 0, sala: 0.08, fuerza: 0 }], ['Estudio', { limpia: 0.55, brillo: 0.6, doble: 0.12, telefono: false }, { eco: 0.1, sala: 0.22, fuerza: 0 }], ['Grande', { limpia: 0.6, brillo: 0.64, doble: 0.5, telefono: false }, { eco: 0.26, sala: 0.46, fuerza: 0 }], ['Teléfono', { limpia: 0.7, brillo: 0.5, doble: 0, telefono: true }, { eco: 0.12, sala: 0.06, fuerza: 0.15 }]];
  const cien = x => Math.round(x * 100), DEVOZ = [['vol', 'Volumen', 0, 1, 0.01, cien], ['a.limpia', 'Limpieza', 0, 1, 0.01, cien, 'Calla el ruido entre frases y empareja lo fuerte con lo suave'], ['a.brillo', 'Brillo', 0, 1, 0.01, cien], ['a.doble', 'Doble', 0, 1, 0.01, cien, 'Como si cantaras dos veces lo mismo'], ['a.tono', 'Tono', -12, 12, 1, x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x), 'Más grave o más aguda, sin cambiar el tempo'], ...AJUSTES.filter(x => ['eco', 'sala', 'fuerza', 'pan'].includes(x[0]))];
  const NIVEL = ['nivel', 'Nivel', 0, 2, 0.01, cien, 'El volumen de esta toma, sin tocar las demás'], CALCE = ['calce', 'Calce', -250, 250, 5, x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x) + ' ms', 'Si esta toma suena adelantada o atrasada, muévelo mientras la escuchas'];
  function pintarSonVoz(e, c, q) {
    const z = tomaDe(V.toma), de = (k, v) => VOCES.find(x => x[0] === 'Estudio')[k][v], cual1 = VOCES.findIndex(([, a, b]) => Object.keys(a).every(k => (c.ajustes[k] || 0) === (a[k] || 0)) && Object.keys(b).every(k => c[k] === b[k])); if (!igual('son', ['voz', c.id, q.color, z && [z.id, z.nombre], tambien(c.id).length])) {
      const foco = e.contains(document.activeElement) ? document.activeElement.dataset.k : '', alto = e.scrollTop; e.textContent = ''; e.style.setProperty('--c', color(q)); const fila = x => filaDe1(x, () => x[0] === 'vol' ? M.porId.get('voz').v : x[0].startsWith('a.') ? de(1, x[0].slice(2)) || 0 : x[0] === 'pan' ? 0 : de(2, x[0]));
      e.append(h('h2', {}, 'Sonido de tu voz'), h('div', { class: 'dos e-tipos', role: 'group', 'aria-label': 'Cómo suena tu voz' }, ...VOCES.map(([n, a, b], i) => h('button', { 'data-k': 'p' + i, 'data-tipo': i, onclick: () => cambiar(() => { const x = elegido(); Object.assign(x.ajustes, a); Object.assign(x, b); }) }, n))), h('div', { class: 'e-afina' }, h('span', { id: 'e-tafina' }, 'Autotune'), h('div', { class: 'dos', role: 'group', 'aria-labelledby': 'e-tafina' }, ...AFINA.map(([n, v, t]) => h('button', { 'data-k': 'f' + n, 'data-afina': v, title: t, onclick: () => cambiar(() => { const a = elegido().ajustes; if (v) a.afina = v; else delete a.afina; }) }, n))), h('p', { role: 'status', hidden: true })), ...DEVOZ.slice(0, 5).map(fila), h('h3', {}, 'Espacio y carácter'), ...DEVOZ.slice(5).map(fila));
      if (z) e.append(h('h3', {}, z.nombre), filaDe1(NIVEL, () => 1), filaDe1(CALCE, () => 0)); if (foco) { const b = [...e.querySelectorAll('[data-k]')].find(b => b.dataset.k === foco); if (b) { b.focus({ preventScroll: true }); e.scrollTop = alto; } }
    }
    const af = c.ajustes.afina || 0, dice = e.querySelector('.e-afina p'), t = !af ? '' : afinando(q) ? 'Afinando…' : 'Lleva tu voz a las notas de ' + M.NOMBRES[P.raiz] + ' ' + P.escala + '.'; for (const b of e.querySelectorAll('[data-afina]')) b.setAttribute('aria-pressed', +b.dataset.afina === af); if (dice.textContent !== t) { dice.textContent = t; dice.hidden = !t; }
    for (const b of e.querySelectorAll('[data-tipo]')) b.setAttribute('aria-pressed', +b.dataset.tipo === cual1); ponerValores(e, DEVOZ, k => leer(c, k) || 0); if (z) ponerValores(e, [NIVEL, CALCE], k => k === 'calce' ? z.calce || 0 : z.v === undefined ? 1 : z.v);
  }
  function ponerValores(e, l, lee) { for (const [k, , , , , di] of l) { const i = e.querySelector('[data-aj="' + k + '"]'), v = lee(k); if (!i) continue; if (+i.value !== v) i.value = v; const t = String(di(v)); e.querySelector('[data-ajn="' + k + '"]').textContent = t; i.setAttribute('aria-valuetext', t); } }
  /* mueve un ajuste del sonido elegido, o el calce de la toma elegida, que se recuerda para las próximas */
  function ajustar(k, v) { if (k === 'calce') { const id = V.toma; cambiar(() => { const z = tomaDe(id); if (v) z.calce = v; else delete z.calce; }, 'calce' + id); puente.recordar({ estCalce: v }); return; } if (k === 'nivel') { const id = V.toma; cambiar(() => { const z = tomaDe(id); if (v !== 1) z.v = v; else delete z.v; }, 'nivel' + id); return; } const x = elegido(); cambiar(() => ponle(x, k, v), 'aj' + k + x.id); }
  const filaDe1 = ([k, n, a, b, paso, , ayuda], normal) => { const id = 'e-j-' + k.replace('.', ''); return h('div', { class: 'e-des' + (k === 'pan' || k === 'calce' ? ' ancha' : ''), title: ayuda }, h('label', { for: id }, n), h('input', { type: 'range', id, min: a, max: b, step: paso, 'data-k': k, 'data-aj': k, oninput: ev => ajustar(k, +ev.target.value), onchange: () => { if (!V.toca) probar(elegido()); }, ondblclick: () => ajustar(k, normal()) }), h('output', { for: id, 'data-ajn': k })); };
  let listaVista = '';
  function pintarSon() {
    const e = $('#e-son'), c = elegido(), q = c && suyo(c.id), nuevo = V.elige === 'nuevo', lista = !!V.elige && (nuevo || c); if (c && c.son === 'voz' && !nuevo) { V.elige = ''; pintarSonVoz(e, c, q); return; } if (!igual('son', [c && c.id, c && c.nombre, c && c.son, q && q.color, V.elige, lista && puente.sonidos().map(s => [s.clave, s.nombre]), lista && nuevo, c && tambien(c.id).map(x => x.nombre)])) {
      const foco = e.contains(document.activeElement) ? document.activeElement.dataset.k : '', alto = e.scrollTop; e.textContent = ''; if (q) e.style.setProperty('--c', color(q));
      if (!c && !nuevo) { e.append(h('h2', {}, 'Sonido'), h('p', { class: 'e-vacio' }, 'Elige un patrón o agrega uno para ver su sonido aquí.')); return; }
      e.append(h('h2', { id: 'e-tson' }, nuevo ? 'Agregar un sonido' : 'Sonido'));
      if (nuevo) e.append(h('div', { class: 'e-elige una' }, h('button', { 'data-k': 'cierra', onclick: () => { V.elige = ''; refrescar(); } }, 'Cancelar')));
      else e.append(h('div', { class: 'e-elige' }, h('button', { 'data-k': 'ant', 'aria-label': 'Sonido anterior', onclick: () => vecino(-1) }, '‹'), h('button', { 'data-k': 'lista', 'aria-expanded': lista, title: 'Ver todos los sonidos', onclick: () => { V.elige = V.elige ? '' : 'cambia'; refrescar(); } }, c.nombre), h('button', { 'data-k': 'sig', 'aria-label': 'Sonido siguiente', onclick: () => vecino(1) }, '›')));
      const otros = c && q ? tambien(c.id).filter(x => x !== q) : []; if (lista) { e.append(listaDeSonidos(nuevo ? null : c)); if (V.elige !== listaVista) { const b = e.querySelector('.e-lista [aria-pressed=true]'); if (b) requestAnimationFrame(() => { e.scrollTop = Math.max(0, b.offsetTop - e.clientHeight / 2); }); } listaVista = V.elige; } else { listaVista = '';
        if (otros.length) e.append(h('p', { class: 'e-otros' }, 'También suena en ' + otros.map(x => '“' + x.nombre + '”').join(' y ') + '. ', h('button', { 'data-k': 'separa', onclick: () => separar(c.id) }, 'Separarlo')));
        const fila = x => filaDe1(x, () => x[0] === 'vol' ? (M.porId.get(c.son) || {}).v || 0.7 : x[0].startsWith('a.') && x[0] !== 'a.tono' ? 0.5 : 0);
        e.append(...AJUSTES.slice(0, 5).map(fila), h('h3', {}, 'Espacio y carácter'), ...AJUSTES.slice(5).map(fila), h('div', { class: 'e-bots' }, h('button', { class: 'chico', 'data-k': 'oir', onclick: () => probar(elegido()) }, 'Escuchar'), q && enCuadros(q) && q.canales.length > 1 ? h('button', { class: 'chico', 'data-k': 'saca', onclick: () => quitarCanal(c.id) }, 'Quitar') : null));
      }
      if (foco) { const b = [...e.querySelectorAll('[data-k]')].find(b => b.dataset.k === foco); if (b) { b.focus({ preventScroll: true }); e.scrollTop = alto; } }
    }
    if (c && !lista) ponerValores(e, AJUSTES, k => leer(c, k));
  }
  const PRIMERO = { bajo: ['Bajos'], acordes: ['Acordes', 'Teclas', 'Cuerdas'], melodia: ['Melodías', 'Teclas', 'Cuerdas'] };
  /* los que se pueden elegir, con los que más sirven para ese papel al principio */
  function opcionesDe(c) { if (!c || M.esGolpe(c)) return M.GOLPES; const q = suyo(c.id), g = PRIMERO[q && q.rol] || [], pos = s => { const i = g.indexOf(s.g); return i < 0 ? 9 : i; }; return M.INSTRUMENTOS.map((s, i) => [s, i]).sort((a, b) => pos(a[0]) - pos(b[0]) || a[1] - b[1]).map(x => x[0]); }
  function listaDeSonidos(c) {
    const ul = h('ul', { class: 'e-lista', 'aria-labelledby': 'e-tson' }), son = !c || M.esGolpe(c), uno = (id, n) => h('li', {}, h('button', { 'data-k': 'x' + id, 'aria-pressed': !!c && c.son === id, onclick: () => c ? ponerSonido(c.id, id, n) : agregarSonido(id, n) }, n)); let g = '';
    if (son) { ul.append(h('li', { class: 'g' }, 'Tus sonidos')); for (const s of puente.sonidos().slice(0, 60)) ul.append(uno(s.clave, s.nombre)); ul.append(h('li', {}, h('button', { class: 'trae', 'data-k': 'trae', onclick: () => $('#e-archivo').click() }, 'Traer un archivo…')), h('li', {}, h('button', { class: 'trae', 'data-k': 'corta', onclick: () => cortarDe() }, 'Cortar de una canción…'))); const cs = puente.cortes(); if (cs.length) { ul.append(h('li', { class: 'g' }, 'Tus cortes de los pads')); for (const x of cs) ul.append(h('li', {}, h('button', { 'data-k': 'k' + x.i, onclick: () => { V.elige = ''; deCorte(x).catch(() => avisar('No pude usar ese corte. Prueba de nuevo.', 5)); } }, x.nombre))); } }
    for (const s of opcionesDe(c)) { if (s.g !== g) ul.append(h('li', { class: 'g' }, g = s.g)); ul.append(uno(s.id, s.n)); } return ul;
  }
  /* cambia de sonido sin perder los golpes ni las notas. El volumen pasa al que le queda bien al nuevo, salvo que lo hayas movido */
  function ponerSonido(id, son, nombre) {
    const c = canalDe(id), de = M.porId.get(c.son), a = M.porId.get(son); cambiar(() => { if (a && de && Math.abs(c.vol - de.v) < 0.005) c.vol = a.v; if (a && a.t) { if (de && c.eco === (de.e || 0)) c.eco = a.e || 0; if (de && c.sala === (de.s || 0)) c.sala = a.s || 0; } c.nombre = nombre; c.son = son; c.bombo = a && a.g === 'Bombos' ? true : undefined; }); const x = listos.get(son); if (x && x.falta) listos.delete(son); probar(canalDe(id));
  }
  function vecino(d) { const c = elegido(); if (!c) return; const l = opcionesDe(c), i = l.findIndex(s => s.id === c.son), s = l[i < 0 ? 0 : mod(i + d, l.length)]; ponerSonido(c.id, s.id, s.n); }
  /* una fila más en los cuadros */
  function agregarSonido(son, nombre, op = {}) {
    let q = pat(); if (!q || !enCuadros(q)) q = P.patrones.find(enCuadros); let id = ''; cambiar(() => { if (!q) { q = M.patron('Batería', 'bateria', 0, 16, [], {}); P.patrones.push(q); P.cancion[q.id] = []; } const c = M.canal(son, { nombre }); if ((M.porId.get(son) || {}).g === 'Bombos') c.bombo = true; P.canales.push(c); q.canales.push(c.id); q.notas[c.id] = []; id = c.id; V.pat = q.id; V.canal = c.id; }); V.elige = ''; V.tab = 'patron'; if (!op.mudo) { probar(canalDe(id)); if (angosta.matches) irAVista('patron'); requestAnimationFrame(() => requestAnimationFrame(() => { const l = $('#e-lona'); l.scrollTop = l.scrollHeight; })); } refrescar(); return id;
  }
  function quitarCanal(id) { const n = canalDe(id).nombre; cambiar(() => { const q = pat(); q.canales = q.canales.filter(x => x !== id); delete q.notas[id]; if (!tambien(id).length) P.canales = P.canales.filter(c => c.id !== id); }); avisar('“' + n + '” ya no está.', 5, 'Deshacer', () => deshacer(true)); }
  /* un sonido que comparten dos patrones se puede separar, para cambiarlo solo en este */
  function separar(id) { cambiar(() => { const q = pat(), c = copia(canalDe(id)); c.id = M.nuevoId('c'); P.canales.push(c); q.canales = q.canales.map(x => x === id ? c.id : x); q.notas[c.id] = q.notas[id] || []; delete q.notas[id]; V.canal = c.id; }); avisar('Listo: lo que cambies ahora es solo de “' + pat().nombre + '”.', 4); }
  function elegirCanal(id) { const q = suyo(id); V.canal = id; if (V.elige === 'nuevo') V.elige = ''; if (q && q.id !== V.pat) elegirPatron(q.id, id); probar(canalDe(id)); refrescar(); }
  function elegirPatron(id, canal) { if (V.pat !== id) { V.pat = id; V.sigue = true; V.de = 0; V.centrar = true; V.cur = { f: 0, t: 0 }; if (V.elige === 'nuevo') V.elige = ''; const q = patDe(id); if (esVoz(q)) { V.toma = null; if (V.modo === 'patron') elegirModo('cancion'); if (!V.toca) V.modo = 'cancion'; Voz.microfonos().then(l => { micros = l; }); } V.acorde = q.rol === 'acordes'; V.largo = q.rol === 'acordes' ? 4 : 2; V.octava = 0; if (V.toca && V.modo === 'patron' && orden) orden({ o: 'cual', pat: id }); } V.canal = canal || patDe(id).canales[0] || null; refrescar(); }

  /* ---------- patrones ---------- */
  const PAPELES = { bateria: 'Batería', bajo: 'Bajo', acordes: 'Acordes', melodia: 'Melodía', extra: 'Tus sonidos', voz: 'Voz' };
  const nombreLibre = n => { let k = 1, t = n; while (P.patrones.some(q => q.nombre === t)) t = n + ' ' + ++k; return t; }, colorLibre = (no = -1) => { const u = P.patrones.map(q => q.color); for (let k = 0; k < 7; k++) if (k !== no && !u.includes(k)) return k; return P.patrones.length % 7 === no ? (no + 1) % 7 : P.patrones.length % 7; };
  function nuevoPatron(rol) {
    const e = M.ESTILOS.find(x => x.id === P.estilo) || M.ESTILOS[0], q = M.patron(nombreLibre(PAPELES[rol]), rol, colorLibre(rol === 'voz' ? 0 : -1), rol === 'bateria' ? 32 : rol === 'voz' ? 16 : 64, [], {}); if (rol === 'voz') q.tomas = []; cambiar(() => {
      const suma = (son, x) => { const c = M.canal(son, x); P.canales.push(c); q.canales.push(c.id); q.notas[c.id] = []; return c; };
      if (rol === 'bateria') { const base = P.patrones.find(x => x.rol === 'bateria'); if (base) for (const id of base.canales) { q.canales.push(id); q.notas[id] = []; } else for (const [son, , v] of e.bat) { const c = suma(son, v ? { vol: v } : {}); if (/^bombo/.test(son)) c.bombo = true; } }
      else if (rol === 'voz') { const [, a, b] = VOCES[1], c = suma('voz', b); Object.assign(c.ajustes, a); }
      else if (rol !== 'extra') { const son = { bajo: e.bajo[0], acordes: e.aco[0], melodia: e.mel[0] }[rol]; suma(son, rol === 'melodia' ? {} : { bombeo: 0.3 }); } P.patrones.push(q); P.cancion[q.id] = []; if (rol !== 'extra' && rol !== 'voz') q.notas = M.idea(P, q, azarN());
    });
    V.tab = 'patron'; elegirPatron(q.id); if (rol === 'voz') { if (angosta.matches) irAVista('patron'); listaVoz(); } else if (rol === 'extra') { V.elige = 'nuevo'; if (angosta.matches) irAVista('sonido'); } else { if (angosta.matches) irAVista('patron'); avisar('Partió con una idea. Cámbiala tocando los cuadros, o toca Idea nueva.', 5); }
  }
  const azarN = () => Math.floor(Math.random() * 1e9);
  function ideaNueva() { const q = pat(); if (!q) return; if (!q.canales.length) { avisar('Primero agrega un sonido a este patrón.', 4); return; } cambiar(() => { q.notas = M.idea(P, q, azarN()); }); V.centrar = true; if (!V.toca) { if (V.modo === 'cancion') V.modo = 'todos'; tocar(); } }
  function largoDe(k) { const q = pat(), n = k * 16; if (!q || q.pasos === n) return; cambiar(() => { const a = q.pasos; for (const id in q.notas) { let l = q.notas[id].filter(x => x.t < n).map(x => ({ ...x, l: Math.min(x.l, n - x.t) })); if (n > a) for (let v = a; v < n; v += a) l = l.concat(q.notas[id].filter(x => x.t + v < n).map(x => ({ ...x, t: x.t + v }))); q.notas[id] = ordenar(l); } q.pasos = n; P.cancion[q.id] = refasear(P.cancion[q.id] || [], k); }); }
  function duplicarPatron(id) { const o = patDe(id), q = copia(o); q.id = M.nuevoId('p'); q.nombre = nombreLibre(o.nombre.replace(/ \d+$/, '')); q.color = colorLibre(); cambiar(() => { P.patrones.splice(P.patrones.indexOf(o) + 1, 0, q); P.cancion[q.id] = []; }); elegirPatron(q.id); avisar('“' + q.nombre + '” es una copia con los mismos sonidos: cámbiala y ponla en otra parte de la canción.', 5); }
  function borrarPatron(id) { const q = patDe(id); cambiar(() => { P.patrones = P.patrones.filter(x => x.id !== id); delete P.cancion[id]; P.canales = P.canales.filter(c => !q.canales.includes(c.id) || P.patrones.some(x => x.canales.includes(c.id))); }); V.centrar = true; if (V.toca && V.modo === 'patron') { if (pat()) orden({ o: 'cual', pat: V.pat }); else parar(); } avisar('“' + q.nombre + '” se borró.', 6, 'Deshacer', () => deshacer(true)); }
  const vaciarPatron = id => cambiar(() => { const q = patDe(id); for (const k in q.notas) q.notas[k] = []; });
  const mudarOctava = (id, d) => { cambiar(() => { const q = patDe(id); for (const k of q.canales) q.notas[k] = q.notas[k].map(x => ({ ...x, n: entre(x.n + 12 * d, 24, 103) })); }); V.centrar = true; refrescar(); };
  function menuPatron(id, x, y) {
    if (esVoz(patDe(id))) {
      const n = patDe(id).tomas.filter(t => t.mudo).length, actual = micros.some(m => m.id === V.mic) ? V.mic : 'default'; menu(x, y, [...(micros.length > 1 ? [{ t: 'Micrófono' }, ...micros.map(m => [m.nombre, () => { V.mic = m.id === 'default' ? '' : m.id; puente.recordar({ estMic: V.mic }); }, m.id === actual])] : []), { t: 'Al grabar' }, ['Rehacer: la toma anterior se calla', () => { V.encima = false; puente.recordar({ estEncima: false }); }, !V.encima], ['Sumar otra voz: se oye la que ya grabaste', () => { V.encima = true; puente.recordar({ estEncima: true }); }, V.encima], '-',
        ['Traer una voz ya grabada', pedirVoz], ['Medir el atraso de mi equipo', medirAtraso], ['Cambiar color', () => cambiar(() => { patDe(id).color = (patDe(id).color + 1) % 7; })], n ? ['Borrar ' + plural(n, 'toma en silencio', 'tomas en silencio'), () => { cambiar(() => { const q = patDe(id); q.tomas = q.tomas.filter(t => !t.mudo); }); avisar(plural(n, 'toma borrada.', 'tomas borradas.'), 6, 'Deshacer', () => deshacer(true)); }] : null, '-', ['Borrar esta voz', () => borrarPatron(id)]].filter(Boolean)); return;
    }
    const q = patDe(id), k = q.pasos / 16, tot = Math.max(M.compases(P), k); menu(x, y, [{ t: q.nombre }, ['Duplicar', () => duplicarPatron(id)], ['Cambiar color', () => cambiar(() => { patDe(id).color = (patDe(id).color + 1) % 7; })], ...(enCuadros(q) ? [] : [[V.todas ? 'Ver solo las notas del tono' : 'Ver todas las notas', () => { V.todas = !V.todas; V.centrar = true; V.tab = 'patron'; elegirPatron(id); }], ['Subir una octava', () => mudarOctava(id, 1)], ['Bajar una octava', () => mudarOctava(id, -1)]]), ['Vaciar', () => vaciarPatron(id)], '-', ['Poner en toda la canción', () => cambiar(() => { P.cancion[id] = Array.from({ length: tot }, (_, c) => c % k); })], ['Sacar de la canción', () => cambiar(() => { P.cancion[id] = []; })], '-', ['Borrar patrón', () => borrarPatron(id)]]);
  }

  /* ---------- la canción ---------- */
  const TOPE = 240, RY = 44;
  /* cada tramo seguido parte desde el comienzo del patrón */
  function refasear(l, k) { let s = -1; const r = l.map((f, c) => { if (f < 0) { s = -1; return -1; } if (s < 0) s = c; return (c - s) % k; }); while (r.length && r[r.length - 1] < 0) r.pop(); return r; }
  function pintarCancion() {
    const baja = V.baja && !angosta.matches; raiz.classList.toggle('baja', baja); if (!igual('baja', baja)) { const b = $('#e-dobla'); b.innerHTML = svg(baja ? 'sube' : 'baja'); b.setAttribute('aria-expanded', !baja); const t = baja ? 'Mostrar la canción' : 'Achicar la canción, para tener más espacio arriba'; b.setAttribute('aria-label', t); b.title = t; }
    const lab = $('#e-ch'); if (!igual('pats', [P.patrones.map(q => [q.id, q.nombre, q.color, q.mudo]), V.pat])) {
      const foco = lab.contains(document.activeElement) ? document.activeElement.dataset.k : ''; lab.textContent = ''; for (const q of P.patrones) { const id = q.id; lab.append(h('div', { class: 'e-cf', c: color(q) }, h('button', { class: 'e-nf', 'data-k': 'n' + id, 'aria-pressed': V.pat === id, title: q.nombre + ': verlo arriba', onclick: () => { V.tab = 'patron'; elegirPatron(id); if (angosta.matches) irAVista('patron'); } }, h('span', {}, q.nombre)),
        h('button', { class: 'e-m', 'data-k': 'm' + id, 'aria-pressed': !!q.mudo, 'aria-label': 'Silenciar ' + q.nombre, title: 'Silenciar', onclick: () => cambiar(() => { const z = patDe(id); z.mudo = !z.mudo; if (!z.mudo) delete z.mudo; }) }, 'M'), h('button', { class: 'e-m', 'data-k': 'x' + id, 'aria-label': 'Opciones de ' + q.nombre, 'aria-haspopup': 'menu', title: 'Opciones', onclick: e => { const r = e.currentTarget.getBoundingClientRect(); menuPatron(id, r.left, r.bottom); } }, '⋯'))); }
      if (foco) { const b = [...lab.querySelectorAll('[data-k]')].find(b => b.dataset.k === foco); if (b) b.focus({ preventScroll: true }); }
    }
    const n = M.compases(P); if (!igual('dura', [n, P.bpm])) { const d = $('#e-dura'); d.textContent = n ? reloj(n * 240 / P.bpm) : 'Vacía'; if (n) d.append(h('span', {}, ' · ' + plural(n, 'compás', 'compases'))); } const z = $('#e-cl'); if (!z.clientWidth) return; const fila = lab.firstChild; Y.alto = fila ? fila.offsetHeight || 36 : 36; Y.cab = lab.offsetWidth; const w = z.clientWidth - Y.cab, tot = Math.min(TOPE, Math.max(n + 8, 24)); Y.cw = entre(w / tot, dedo.matches ? 26 : 19, 46); Y.n = Math.min(TOPE, Math.max(tot, Math.ceil(w / Y.cw))); const an = Math.max(w, Y.n * Y.cw); for (const c of [$('#e-cc'), $('#e-regla')]) c.style.width = an + 'px'; dibujarRegla(an); dibujarCancion(an);
  }
  const parteEn = c => { let r = null; for (const s of P.secciones) if (s.c <= c) r = s; return r; }, finDe = s => { const i = P.secciones.indexOf(s); return P.secciones[i + 1] ? P.secciones[i + 1].c : Math.max(M.compases(P), s.c + 1); };
  function dibujarRegla(w) {
    const g = lienzo($('#e-regla'), w, RY), cw = Y.cw; g.textBaseline = 'middle'; g.textAlign = 'left'; if (V.ciclo) { g.fillStyle = '#fff'; g.fillRect(V.ciclo[0] * cw, RY - 5, (V.ciclo[1] - V.ciclo[0]) * cw, 5); }
    P.secciones.forEach((s, i) => { const x = s.c * cw, an = (finDe(s) - s.c) * cw; g.fillStyle = i % 2 ? '#2a2a2e' : '#3b3b40'; caja(g, x + 1, 2, an - 2, 20, 4); g.save(); g.beginPath(); g.rect(x, 0, an - 4, 22); g.clip(); g.fillStyle = '#fff'; g.font = '650 14px Archivo'; g.fillText(s.n, x + 8, 12.5); g.restore(); });
    g.font = '500 12px "Chivo Mono"'; const cada = cw < 24 ? 4 : cw < 34 ? 2 : 1; for (let c = 0; c < Y.n; c++) { const f = c % 4 === 0; g.fillStyle = f ? '#8b8983' : '#4a494c'; g.fillRect(c * cw, f ? 25 : 34, 1, RY); if (c % Math.max(cada, 1) === 0 && (cada > 1 || c % 2 === 0 || cw > 30)) { g.fillStyle = '#c9c7bf'; g.fillText(String(c + 1), c * cw + 4, 32); } }
    const x = V.inicio * cw; g.fillStyle = '#fff'; g.beginPath(); g.moveTo(x, 24); g.lineTo(x + 10, 24); g.lineTo(x, 36); g.fill(); g.fillRect(x, 24, 2, RY);
  }
  function dibujarCancion(w) {
    const A = Y.alto, g = lienzo($('#e-cc'), w, Math.max(1, P.patrones.length) * A), cw = Y.cw; P.patrones.forEach((q, f) => {
      const y = f * A, l = P.cancion[q.id] || [], k = q.pasos / 16, col = color(q), a = A - 5; for (let c = 0; c < Y.n; c++) { g.fillStyle = Math.floor(c / 4) % 2 ? '#1f1f22' : '#28282c'; g.fillRect(c * cw + 1, y + 2, cw - 2, a); } g.globalAlpha = q.mudo ? 0.35 : 1;
      if (esVoz(q)) for (const x of [...q.tomas].sort((p, r) => !!r.mudo - !!p.mudo)) { const t = M.tramo(x), x0 = Math.max(0, t.de / 16 * cw) + 1, an = Math.max(3, t.hasta / 16 * cw - x0 - 1), z = grabadas.get(x.son), ps = M.porSeg(x) / 16 * cw; g.globalAlpha = q.mudo || x.mudo ? 0.3 : 1; g.fillStyle = col; caja(g, x0, y + 2, an, a, 5); if (z && z.forma) { g.fillStyle = 'rgba(18,18,20,.72)'; onda(g, z.forma, x0, x0 + an, y + 3, a - 2, p => x.a + (p - t.de / 16 * cw) / ps, 2, x.g * 1.5 * (x.v === undefined ? 1 : x.v)); } }
      const todas = q.canales.flatMap((id, i) => notasDe(q, id).map(n => [n, i])), al = enCuadros(q) ? null : todas.map(x => x[0].n), lo = al && al.length ? Math.min(...al) : 0, hi = al && al.length ? Math.max(...al) : 1, filas = Math.max(1, q.canales.length), por = Array.from({ length: k }, () => []); for (const x of todas) (por[Math.floor(x[0].t / 16)] || []).push(x);
      for (let c = 0; c < l.length; c++) { if (l[c] < 0) continue; const ini = l[c] === 0 || !(l[c - 1] >= 0), fin = !(l[c + 1] >= 0) || l[c + 1] === 0, x = c * cw + (ini ? 1 : 0), an = cw - (ini ? 1 : 0) - (fin ? 1 : 0); g.fillStyle = col; g.beginPath(); g.roundRect(x, y + 2, an + (fin ? 0 : 0.5), a, [ini ? 5 : 0, fin ? 5 : 0, fin ? 5 : 0, ini ? 5 : 0]); g.fill();
        g.fillStyle = 'rgba(18,18,20,.72)'; const b = l[c] % k * 16; for (const [n, i] of por[l[c] % k]) { const nx = c * cw + (n.t - b) / 16 * cw, ny = al ? y + 5 + (a - 9) * (1 - (n.n - lo) / Math.max(5, hi - lo)) : y + 5 + (a - 8) * (i + 0.5) / filas - 1; g.fillRect(nx + 0.5, ny, al ? Math.max(1.5, Math.min(n.l, b + 16 - n.t) / 16 * cw - 0.8) : Math.max(1.5, cw / 20), 2); } }
      g.globalAlpha = 1; if (V.cual === 'cancion' && V.ccur.f === f) { g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(V.ccur.t * cw + 1.5, y + 2.5, cw - 3, a - 1); }
    });
  }
  function bajaCancion(e, g) {
    const [x, y] = enLienzo($('#e-cc'), e), f = Math.floor(y / Y.alto), q = P.patrones[f], c = Math.floor(x / Y.cw); if (!q || c < 0 || c >= Y.n) return false; if (esVoz(q)) { V.ccur = { f, t: c }; abrirVoz(q, x / Y.cw * 16); return false; } const l = (P.cancion[q.id] || []).slice(), k = q.pasos / 16; Object.assign(g, { q, c0: c, base: l, lleno: l[c] >= 0, k }); V.ccur = { f, t: c }; if (V.pat !== q.id) elegirPatron(q.id);
    pintarTramo(g, c, true); if (V.toca && V.modo !== 'cancion') return; if (!V.toca && V.modo !== 'cancion') V.modo = 'cancion';
  }
  /* tocar pone el patrón completo; al arrastrar decides hasta dónde llega */
  function pintarTramo(g, c, solo) {
    const l = g.base.slice(), pon = (a, b, v) => { for (let i = 0; i <= b; i++) if (l[i] === undefined) l[i] = -1; for (let i = a; i <= b; i++) l[i] = v; }; if (!g.lleno) { let b = Math.max(g.c0, c); const a = Math.min(g.c0, c); if (solo) { b = Math.min(TOPE - 1, g.c0 + g.k - 1); for (let i = g.c0 + 1; i <= b; i++) if (l[i] >= 0) { b = i - 1; break; } } pon(a, b, 0); }
    else if (solo) { let s = g.c0; while (s > 0 && l[s - 1] >= 0) s--; const a = s + Math.floor((g.c0 - s) / g.k) * g.k; let b = a; while (b + 1 < a + g.k && l[b + 1] >= 0) b++; pon(a, b, -1); } else pon(Math.min(g.c0, c), Math.max(g.c0, c), -1); P.cancion[g.q.id] = refasear(l, g.k);
  }
  /* las tomas no se pintan por compás: tocar su fila las abre arriba */
  function abrirVoz(q, paso) { V.tab = 'patron'; elegirPatron(q.id); const z = [...q.tomas].reverse().find(x => { const t = M.tramo(x); return paso >= t.de && paso <= t.hasta; }); if (z) { V.toma = z.id; if (typeof V.parte === 'number') { const s = P.secciones.find(s => s.c === V.parte), t = M.tramo(z); if (!s || t.hasta < s.c * 16 || t.de > finDe(s) * 16) V.parte = 'todo'; } } if (angosta.matches) irAVista('patron'); refrescar(); }
  const mueveCancion = (e, g) => { const c = entre(Math.floor(enLienzo($('#e-cc'), e)[0] / Y.cw), 0, Y.n - 1); if (c !== g.c0) g.corrio = true; if (g.corrio) { g.q = patDe(g.q.id); pintarTramo(g, c, false); } };
  function menuCancion(e) { const [, y] = enLienzo($('#e-cc'), e), q = P.patrones[Math.floor(y / Y.alto)]; if (q) menuPatron(q.id, e.clientX, e.clientY); }
  /* la regla: arriba el nombre de cada parte, abajo desde dónde se toca */
  function enRegla(e) { const [x, y] = enLienzo($('#e-regla'), e), c = entre(Math.floor(x / Y.cw), 0, Y.n - 1); if (y < 23) menuParte(c, e.clientX, e.clientY); else ponerInicio(c); }
  function ponerInicio(c) { V.inicio = c; if (V.ciclo && (c < V.ciclo[0] || c >= V.ciclo[1])) { V.ciclo = null; sincronizar(); } if (V.toca && V.modo === 'cancion' && c < M.compases(P)) saltar('cancion', c * 16); else if (!V.toca) V.modo = 'cancion'; decirPos(); refrescar(); }
  const NOMBRES = ['Intro', 'Estrofa', 'Subida', 'Coro', 'Pausa', 'Puente', 'Final'];
  function menuParte(c, x, y) {
    const s = parteEn(c), a = s ? s.c : 0, b = s ? finDe(s) : 0, dentro = s && c < b, llama = n => cambiar(() => { const z = P.secciones.find(w => w.c === a); if (dentro && z) z.n = n; else { P.secciones = P.secciones.filter(w => w.c !== c); P.secciones.push({ c, n }); P.secciones.sort((p, q) => p.c - q.c); } }), ig = V.ciclo && V.ciclo[0] === a && V.ciclo[1] === b;
    menu(x, y, [{ t: dentro ? 'Compases ' + (a + 1) + ' a ' + b : 'Desde el compás ' + (c + 1) }, ...NOMBRES.map(n => [n, () => llama(n), dentro && s.n === n]), ...(dentro ? ['-', [ig ? 'Dejar de repetirla' : 'Repetir solo esta parte', () => { V.ciclo = ig ? null : [a, b]; V.inicio = a; sincronizar(); saltar('cancion', a * 16); }], ['Duplicar esta parte', () => duplicarParte(a, b, s.n)], c > a ? ['Cortar aquí en dos', () => cambiar(() => { P.secciones.push({ c, n: s.n }); P.secciones.sort((p, q) => p.c - q.c); })] : null, ['Borrar esta parte', () => borrarParte(a, b)]] : [])].filter(Boolean));
  }
  const llenar = n => { for (const q of P.patrones) { const l = P.cancion[q.id] = P.cancion[q.id] || []; while (l.length < n) l.push(-1); } };
  function duplicarParte(a, b, n) { if (M.compases(P) + b - a > TOPE) { avisar('La canción ya es muy larga para duplicar esa parte.', 4); return; } cambiar(() => { llenar(Math.max(b, M.compases(P))); for (const q of P.patrones) { const l = P.cancion[q.id]; l.splice(b, 0, ...l.slice(a, b)); if (esVoz(q)) M.repetirVoz(q, a * 16, b * 16); } P.secciones = P.secciones.map(s => s.c >= b ? { ...s, c: s.c + b - a } : s); P.secciones.push({ c: b, n }); P.secciones.sort((p, q) => p.c - q.c); }); if (V.ciclo) { V.ciclo = null; sincronizar(); } }
  function borrarParte(a, b) { cambiar(() => { llenar(Math.max(b, M.compases(P))); for (const q of P.patrones) { P.cancion[q.id].splice(a, b - a); if (esVoz(q)) M.borrarVoz(q, a * 16, b * 16); } P.secciones = P.secciones.filter(s => s.c !== a).map(s => s.c > a ? { ...s, c: s.c - (b - a) } : s); }); if (V.ciclo) { V.ciclo = null; sincronizar(); } if (V.inicio >= M.compases(P)) V.inicio = 0; avisar('Se borró esa parte.', 5, 'Deshacer', () => deshacer(true)); }
  function armarSola() { if (!P.patrones.length) { avisar('Primero agrega un patrón.', 3); return; } const habia = M.compases(P) > 0; cambiar(() => M.armar(P)); V.ciclo = null; V.inicio = 0; sincronizar(); saltar('cancion', 0); avisar(habia ? 'Quedó ordenada de nuevo: intro, estrofa, coro, pausa, coro y final.' : 'Lista: intro, estrofa, coro, pausa, coro y final.', 6, 'Deshacer', () => deshacer(true)); }

  /* ---------- tu voz ----------
     Se graba encima de la canción: cuenta cuatro, suena la parte que elegiste y lo que cantas queda como una toma, en su lugar.
     Las tomas se guardan en este navegador; no se envían a ninguna parte */
  const R = { de: 0, hasta: 16, k: 1, alto: 58, arriba: 28, sube: 0, filas: [] }, grabadas = new Map(); let micros = []; // R: el tramo que se ve arriba; grabadas: las grabaciones ya abiertas
  const tomasDe = () => P.patrones.flatMap(q => esVoz(q) ? q.tomas.map(x => [x, q]) : []), tomaDe = id => (tomasDe().find(([x]) => x.id === id) || [null])[0];
  /* qué hay que hacerle a una grabación para que calce hoy. corre: cuánto cambió de tono la canción desde que la cantaste; tono: el que le pusiste tú;
     afina: el autotune, que la lleva a las notas de la canción */
  const recetaDe = (x, q) => { const a = canalDe(q.canales[0]).ajustes, afina = a.afina || 0; return { bpm: P.bpm, corre: x.tono || 0, tono: a.tono, afina, ...(afina ? { raiz: P.raiz, escala: P.escala } : {}) }; }, firma = JSON.stringify;
  /* Cada grabación se abre una vez. Si cambia el tempo o el tono se vuelve a estirar, siempre desde la original, cuando dejas de moverlo;
     mientras tanto sigue la que ya estaba, a la velocidad que calza */
  function asegurarToma(x, q) {
    const o = recetaDe(x, q), pide = firma(o); let y = grabadas.get(x.son); if (y && (y.pide === pide || y.falta)) return y.p;
    if (!y) {
      grabadas.set(x.son, y = { pide, son: '', forma: null, falta: false }); y.abre = (async () => { y.blob = await Memoria.toma(x.son); if (!y.blob) throw new Error('ya no está'); const w = await Voz.deWav(y.blob); y.forma = Voz.forma(w.x, w.sr); return w; })();
      y.abre.catch(() => { y.falta = true; refrescar(); }); return y.p = y.abre.then(w => ponerToma(x, y, o, w)).catch(() => {});
    }
    y.pide = pide; clearTimeout(y.espera); return y.p = new Promise(s => { y.espera = setTimeout(s, y.hecha && y.hecha.bpm === o.bpm && y.hecha.tono === o.tono ? 0 : 350); }).then(() => y.abre).then(() => ponerToma(x, y, o)).catch(() => {}); // un botón se atiende al tiro; una perilla, cuando dejas de moverla
  }
  /* an: qué notas cantaste. Se escucha una sola vez por grabación */
  async function prepararToma(x, y, o, w, op) {
    const { x: s, sr } = w || await Voz.deWav(y.blob), f = Math.pow(2, o.tono / 12), r = o.bpm / x.bpm / f, igual1 = Math.abs(r - 1) < 1e-4; if (igual1 && !o.afina && !o.corre) return { L: s, sr, r: 1, f };
    const z = await pedir({ tipo: 'voz', x: s, sr, r, corre: o.corre, tono: o.tono, fuerza: o.afina, raiz: o.raiz, escala: M.ESCALAS[o.escala], an: y.an }, op); if (z.an) y.an = z.an; return { L: z.L, sr, r: igual1 ? 1 : r, f };
  }
  async function ponerToma(x, y, o, w) {
    const pide = firma(o); let z; try { z = await prepararToma(x, y, o, w); } catch (e) { if (!o.afina && !o.corre) throw e; z = await prepararToma(x, y, { ...o, afina: 0, corre: 0 }); } /* antes sin afinar que en silencio */ if (!P || grabadas.get(x.son) !== y || y.pide !== pide) return; const antes = y.son, son = 'toma:' + x.son + pide; orden({ o: 'muestra', id: son, L: z.L, R: z.L, sr: z.sr }, [z.L.buffer]); Object.assign(y, { son, sr: z.sr, r: z.r, f: z.f, bpm: o.bpm, hecha: o }); sincronizar(); if (antes && antes !== son) setTimeout(() => { if (y.son !== antes) orden({ o: 'olvidar', id: antes }); }, 400); refrescar();
  }
  const afinando = q => q.tomas.some(x => { const y = grabadas.get(x.son); return y && !y.falta && (!y.hecha || firma(y.hecha) !== y.pide); });
  /* lo que el motor necesita saber de la voz. Al grabar de nuevo la misma parte, lo de antes se calla para que no estorbe */
  const pistasDe = () => P.patrones.filter(esVoz).map(q => ({ id: q.id, c: q.canales[0], mudo: !!q.mudo, clips: q.tomas.map(x => { const y = grabadas.get(x.son); if (!y || !y.son) return null; const t = M.tramo(x), g = V.graba, calla = V.oye ? V.oye !== x.id : x.mudo || (g && !V.encima && t.hasta > g.desde && t.de < g.hasta); return { id: x.id, son: y.son, t: t.de, largo: t.hasta - t.de, off: x.a / y.r * y.sr, paso: y.f * P.bpm / y.bpm, g: x.g, v: x.v === undefined ? 1 : x.v, r: x.r || 0, mudo: !!calla }; }).filter(Boolean) }));

  /* qué parte se ve y se graba: la canción entera, una de sus partes o desde la marca */
  function parteElegida() { const n = Math.max(1, M.compases(P) || 16); if (V.parte === 'marca') { const a = Math.min(V.inicio, n - 1); return [a, n]; } const s = P.secciones.find(s => s.c === V.parte); return s ? [s.c, finDe(s)] : [0, n]; }
  function pintarVoces(q) {
    if (typeof V.parte === 'number' && !P.secciones.some(s => s.c === V.parte)) V.parte = 'todo'; const sel = $('#e-parte'), ops = [['todo', 'Toda la canción'], ...P.secciones.map(s => [s.c, s.n + ' (' + (s.c + 1) + ' a ' + finDe(s) + ')']), ['marca', 'Desde el compás ' + (V.inicio + 1)]]; if (!igual('partes', ops)) { sel.textContent = ''; for (const [v, t] of ops) sel.append(h('option', { value: v }, t)); } sel.value = V.parte; marcar('#e-oido', V.parlantes ? 1 : 0);
    const g = V.graba, [a, b] = parteElegida(), todo = typeof V.parte !== 'number'; R.de = todo ? 0 : Math.max(0, a * 16 - 8); R.hasta = b * 16 + (todo ? 0 : 8); R.filas = q.tomas.filter(x => { const t = M.tramo(x); return t.hasta > R.de && t.de < R.hasta; }).reverse(); if (!R.filas.some(x => x.id === V.toma)) V.toma = R.filas.length ? R.filas[0].id : null;
    const boton = $('#e-graba'); if (!igual('graba', g && g.estado)) { boton.textContent = ''; boton.append(h('i', { class: 'e-punto' + (g ? ' cuadro' : '') }), !g ? 'Grabar' : g.estado === 'abre' ? 'Cancelar' : 'Parar'); boton.classList.toggle('va', !!g); }
    const filas = $('#e-vfilas'), fuera = q.tomas.length - R.filas.length; if (!igual('voces', [q.id, q.color, !!g, fuera, puente.sinMicro(), V.toma, V.toca && V.oye, R.filas.map(x => [x.id, x.nombre, x.mudo, (grabadas.get(x.son) || {}).falta])])) {
      const foco = filas.contains(document.activeElement) ? document.activeElement.dataset.k : ''; filas.textContent = ''; if (g) filas.append(h('div', { class: 'e-fila e-viva', c: color(q) }, h('span', { class: 'e-nivel', role: 'img', 'aria-label': 'Volumen del micrófono' }, h('i')), h('b', {}, 'Tu voz')));
      for (const x of R.filas) { const id = x.id, falta = (grabadas.get(x.son) || {}).falta, oye = V.toca && V.oye === id; filas.append(h('div', { class: 'e-fila', c: color(q) }, h('button', { class: 'e-oir', 'data-k': 'o' + id, 'aria-label': (oye ? 'Parar ' : 'Escuchar ') + x.nombre, title: 'Escuchar esta toma con la canción', html: svg(oye ? 'para' : 'toca'), onclick: () => oye ? parar() : oirToma(id) }),
        h('button', { class: 'e-nf', 'data-k': 'n' + id, 'aria-pressed': V.toma === id, title: falta ? 'Esta grabación ya no está guardada en este navegador' : 'Elegir esta toma', onclick: () => { V.toma = id; refrescar(); } }, (falta ? 'Falta: ' : '') + x.nombre), h('button', { class: 'e-m', 'data-k': 'm' + id, 'aria-pressed': !!x.mudo, 'aria-label': 'Silenciar ' + x.nombre, title: 'Silenciar', onclick: () => cambiar(() => { const z = tomaDe(id); z.mudo = !z.mudo; }) }, 'M'),
        h('button', { class: 'e-m', 'data-k': 'x' + id, 'aria-label': 'Opciones de ' + x.nombre, 'aria-haspopup': 'menu', title: 'Opciones', onclick: e => { V.toma = id; const r = e.currentTarget.getBoundingClientRect(); menuToma(id, r.left, r.bottom); } }, '⋯'))); }
      if (foco) { const b = [...filas.querySelectorAll('[data-k]')].find(b => b.dataset.k === foco); if (b) b.focus({ preventScroll: true }); }
      const nada = $('#e-vnada'); nada.hidden = !!g || R.filas.length > 0; nada.textContent = fuera ? (fuera === 1 ? 'Hay una toma' : 'Hay ' + fuera + ' tomas') + ' en otra parte de la canción. Elige “Toda la canción” para verlas.' : puente.sinMicro() ? Voz.EN_APP : 'Ponte audífonos, ojalá de cable, elige la parte y toca Grabar. Cuento cuatro y cantas encima de tu canción.'; if (!fuera) nada.append(h('button', { class: puente.sinMicro() ? 'b1' : 'e-txt', onclick: pedirVoz }, 'Traer una voz ya grabada'));
    }
    const vista = $('#e-voces'), n = R.filas.length + (g ? 1 : 0); vista.style.removeProperty('--alto'); const min = parseFloat(getComputedStyle(vista).getPropertyValue('--alto')) || 58; R.alto = entre(Math.floor(($('#e-lona').clientHeight - R.arriba - 6) / Math.max(n, 2.4)), min, min * 1.7); vista.style.setProperty('--alto', R.alto + 'px'); R.sube = angosta.matches && !corta.matches ? 34 : 0; const w = $('#e-cv').parentElement.clientWidth; if (w < 60) return; R.k = w / (R.hasta - R.de); dibujarVoces(q, w);
  }
  const enV = p => (p - R.de) * R.k;
  /* la onda de una toma: una barrita cada tres puntos, con lo más fuerte que hay en ese pedazo */
  function onda(g, forma, x0, x1, y, alto, seg, k, sube) { const dx = 3, medio = y + alto / 2; g.beginPath(); for (let x = Math.max(0, Math.ceil(x0 / dx) * dx); x < x1 - 1; x += dx) { const a = Math.max(0, seg(x) * Voz.POR | 0), b = Math.max(a + 1, seg(x + dx) * Voz.POR | 0); let m = 0; for (let i = a; i < b && i < forma.length; i++) if (forma[i] > m) m = forma[i]; const v = Math.max(1, Math.min(1, Math.pow(m * sube, 0.7)) * alto * 0.9); g.rect(x, medio - v / 2, k, v); } g.fill(); }
  function dibujarVoces(q, w) {
    const gr = V.graba, n = Math.max(1, R.filas.length + (gr ? 1 : 0)), g = lienzo($('#e-cv'), w, R.arriba + n * R.alto), col = color(q), [a, b] = parteElegida(), pc = 16 * R.k, y0 = R.arriba, alto = R.alto - R.sube - 8; g.textBaseline = 'middle'; g.textAlign = 'left';
    for (let f = 0; f < n; f++) for (let c = Math.floor(R.de / 16); c * 16 < R.hasta; c++) { const x = Math.max(0, enV(c * 16)), x1 = Math.min(w, enV(c * 16 + 16)); g.fillStyle = c < a || c >= b ? '#ebe9e3' : c % 2 ? PAPEL2 : PAPEL; g.fillRect(x, y0 + f * R.alto + R.sube + 4, x1 - x - 1, alto); }
    g.font = '650 14px Archivo'; const nombres = [], cada = [1, 2, 4, 8, 16].find(k => pc * k > 34) || 32; for (const s of P.secciones) { const x = Math.max(0, enV(s.c * 16)), fin = Math.min(w, enV(finDe(s) * 16)), an = Math.min(g.measureText(s.n).width, fin - x - 8); if (an < g.measureText(s.n).width && an < 60) continue; g.save(); g.beginPath(); g.rect(x, 0, an + 5, y0); g.clip(); g.fillStyle = TINTA; g.fillText(s.n, x + 4, 14); g.restore(); nombres.push([x - 2, x + an + 10]); }
    g.font = '500 12px "Chivo Mono"'; for (let c = Math.ceil(R.de / 16); c * 16 < R.hasta; c++) { const x = enV(c * 16); g.fillStyle = '#96948c'; g.fillRect(x, y0 - 5, 1, 5); if (c % cada || x > w - 16 || nombres.some(([p, r]) => x + 20 > p && x < r)) continue; g.fillStyle = '#5d5c5a'; g.fillText(String(c + 1), x + 4, 14.5); }
    const m = enV(V.inicio * 16); if (m >= 0 && m < w) { g.fillStyle = TINTA; g.beginPath(); g.moveTo(m, y0 - 10); g.lineTo(m + 9, y0 - 10); g.lineTo(m, y0); g.fill(); }
    if (gr && gr.estado !== 'abre') { const y = y0 + R.sube + 4, k = pasosPorSeg(), ini = gr.ini, hasta = Math.max(gr.desde, Math.min(gr.hasta + 4, va.pos)), x0 = enV(gr.desde), x1 = Math.min(w, enV(hasta)); g.fillStyle = '#ff5b3a'; if (x1 > x0 + 1) { caja(g, x0, y, x1 - x0, alto, 6); g.fillStyle = TINTA; onda(g, gr.f, x0, x1, y, alto, x => ini + (x - x0) / R.k / k, 2, 0.8 / Math.max(0.04, gr.pico)); } }
    R.filas.forEach((x, f) => {
      const t = M.tramo(x), y = y0 + (f + (gr ? 1 : 0)) * R.alto + R.sube + 4, x0 = enV(t.de), x1 = Math.max(x0 + 5, enV(t.hasta)), an = x1 - x0, yz = grabadas.get(x.son), ps = M.porSeg(x), calla = x.mudo || q.mudo; if (x1 < 0 || x0 > w) return; g.save(); g.beginPath(); g.rect(-4, 0, w + 8, y + alto + 8); g.clip();
      g.fillStyle = calla ? '#8b8983' : TINTA; caja(g, x0, y, an, alto, 6); g.fillStyle = calla ? '#c9c7bf' : col; caja(g, x0 + 2, y + 2, an - 4, alto - 4, 4.5); if (yz && yz.forma) { g.fillStyle = calla ? '#8b8983' : TINTA; g.save(); g.beginPath(); g.rect(x0 + 3, y, an - 6, alto); g.clip(); onda(g, yz.forma, x0 + 3, Math.min(w, x1 - 3), y + 3, alto - 6, p => x.a + (p - x0) / R.k / ps, 2, x.g * 1.5 * (x.v === undefined ? 1 : x.v)); g.restore(); }
      if (an > 44) { g.fillStyle = calla ? '#8b8983' : TINTA; for (const p of [x0 + 5, x1 - 8]) g.fillRect(p, y + alto * 0.3, 3, alto * 0.4); } if (x.id === V.toma && (R.filas.length > 1 || V.cual === 'voz')) { g.strokeStyle = TINTA; g.lineWidth = 3; g.beginPath(); g.roundRect(x0 - 2, y - 2, an + 4, alto + 4, 8); g.stroke(); } g.restore();
    });
  }
  /* tocar una toma la elige; arrastrarla la mueve de a cuadros, para que siga a tiempo; sus bordes la recortan */
  const filaVoz = y => { const f = Math.floor((y - R.arriba) / R.alto) - (V.graba ? 1 : 0); return y < R.arriba || f < 0 ? null : R.filas[f] || null; }, compasV = x => entre(Math.floor((R.de + x / R.k) / 16), 0, Math.max(0, M.compases(P) - 1));
  const agarre = (z, x, b) => { const t = M.tramo(z), x0 = enV(t.de), x1 = enV(t.hasta); if (x < x0 - b * 0.6 || x > x1 + b * 0.6) return ''; const e = Math.min(b, (x1 - x0) * 0.3); return x - x0 < e ? 'ini' : x1 - x < e ? 'fin' : 'mueve'; };
  function bajaVoz(e, g) { if (V.graba) return false; const [x, y] = enLienzo($('#e-cv'), e), z = filaVoz(y), que = z && agarre(z, x, g.tacto ? 20 : 11); if (!que) { ponerInicio(compasV(x)); return false; } V.toma = z.id; Object.assign(g, { z: z.id, que, t0: z.t, a0: z.a, b0: z.b }); }
  function mueveVoz(e, g) { const z = tomaDe(g.z); if (!z) return; const d = (e.clientX - g.x0) / R.k, s = d / M.porSeg(z), ms = v => Math.round(v * 1000) / 1000; if (g.que === 'mueve') z.t = g.t0 + (e.altKey ? d : Math.round(d)); else if (g.que === 'ini') z.a = ms(entre(g.a0 + s, 0, z.b - 0.1)); else z.b = ms(entre(g.b0 + s, z.a + 0.1, z.dura)); }
  function menuVoz(e) { const [x, y] = enLienzo($('#e-cv'), e), z = filaVoz(y); if (z && agarre(z, x, 12)) { V.toma = z.id; refrescar(); menuToma(z.id, e.clientX, e.clientY); } }
  function menuToma(id, x, y) {
    const z = tomaDe(id); if (!z) return; const t = M.tramo(z), m = V.inicio * 16, y0 = grabadas.get(z.son); menu(x, y, [{ t: z.nombre }, ['Dejar solo esta', () => soloEsta(id)], y0 && y0.forma ? ['Quitar silencios de las puntas', () => sinPuntas(id)] : null,
      m > t.de + 4 && m < t.hasta - 4 ? ['Cortar en dos en el compás ' + (V.inicio + 1), () => cambiar(() => { const q = P.patrones.find(q => (q.tomas || []).some(x => x.id === id)), z = tomaDe(id), s = (m - z.t) / M.porSeg(z) - (z.calce || 0) / 1000; q.tomas.push({ ...z, id: M.nuevoId('g'), nombre: nombreToma(q), a: s }); z.b = s; })] : null, '-', ['Borrar', () => { const n = z.nombre; cambiar(() => { for (const q of P.patrones) if (q.tomas) q.tomas = q.tomas.filter(x => x.id !== id); }); avisar('“' + n + '” se borró.', 6, 'Deshacer', () => deshacer(true)); }]].filter(Boolean));
  }
  const nombreToma = q => { let k = q.tomas.length + 1; while (q.tomas.some(x => x.nombre === 'Toma ' + k)) k++; return 'Toma ' + k; }, chocan = (a, b) => Math.min(a.hasta, b.hasta) - Math.max(a.de, b.de) > 4;
  function soloEsta(id) { cambiar(() => { const q = P.patrones.find(q => (q.tomas || []).some(x => x.id === id)), z = tomaDe(id), t = M.tramo(z); z.mudo = false; for (const x of q.tomas) if (x !== z && chocan(t, M.tramo(x))) x.mudo = true; }); }
  function sinPuntas(id) { const z = tomaDe(id), f = grabadas.get(z.son).forma, a = Math.floor(z.a * Voz.POR), b = Math.min(f.length, Math.ceil(z.b * Voz.POR)); let m = 0; for (let i = a; i < b; i++) m = Math.max(m, f[i]); let i = a, j = b - 1; const piso = Math.max(0.006, m * 0.08); while (i < j && f[i] < piso) i++; while (j > i && f[j] < piso) j--; cambiar(() => { const x = tomaDe(id); x.a = Math.max(x.a, i / Voz.POR - 0.12); x.b = Math.min(x.b, (j + 1) / Voz.POR + 0.25); }); }
  function oirToma(id) { if (V.toca) parar(); V.modo = 'cancion'; tocar(Math.max(0, Math.floor((M.tramo(tomaDe(id)).de + 1) / 4) * 4), id); }

  /* ---------- grabarla ---------- */
  const hayMusica = () => P.patrones.some(q => !esVoz(q) && !q.mudo && (P.cancion[q.id] || []).some(f => f >= 0)), claveAtraso = () => (V.mic || 'normal') + (V.parlantes ? '/p' : '/a');
  /* cuánto se demora el sonido en salir y volver a entrar, según el navegador. Lo que falte se aprende midiendo */
  const atrasoTeorico = m => { const c = Motor.ctx; return (c.outputLatency || 0) + (c.baseLatency || 0) + (m && m.latencia || 0.01) + 0.01; }, aprendido = () => (puente.memo('estAtraso') || {})[claveAtraso()] || 0, aprender = (x, ...claves) => puente.recordar({ estAtraso: { ...puente.memo('estAtraso'), ...Object.fromEntries((claves.length ? claves : [claveAtraso()]).map(k => [k, Math.round(x * 1e4) / 1e4])) } });
  let conTeclado = false; const alPintar = f => requestAnimationFrame(() => requestAnimationFrame(() => { if (abierto && P) f(); })), listaVoz = () => alPintar(() => { if (conTeclado) enfocar($('#e-graba')); verFila(V.pat); });
  function verFila(id) { const b = $('#e-ch').children[P.patrones.findIndex(q => q.id === id)], z = $('#e-cl'); if (!b || !z.clientHeight) return; const r = b.getBoundingClientRect(), c = z.getBoundingClientRect(), baja = r.bottom + 6 - c.top - z.clientHeight; if (baja > 0) z.scrollTop += baja; }
  function irAVoz() { if (guia) terminarGuia(); const q = P.patrones.find(esVoz); if (!q) { nuevoPatron('voz'); return; } V.tab = 'patron'; elegirPatron(q.id); if (angosta.matches) irAVista('patron'); listaVoz(); }
  async function abrirMicrofono(alPerder, crudo) {
    puente.recordar({ estVoz: { p: P.id, t: Date.now() } }); await guardarYa(); // al dar el permiso, la página puede recargarse: así vuelve justo aquí
    try { await conectar(); puente.despertar(); if (!orden.nodo) throw new Error('sin entrada'); const m = await Voz.abrir({ ctx: Motor.ctx, nodo: orden.nodo, mic: V.mic, parlantes: V.parlantes && !crudo, alPerder }); puente.recordar({ estVoz: null }); Voz.microfonos().then(l => { micros = l; }); return m; } catch (x) { setTimeout(() => puente.recordar({ estVoz: null }), 5000); throw x; }
  }
  let aCapela = false;
  async function grabar() {
    const q = pat(); if (V.graba || !esVoz(q)) return; if (V.toca) parar(); const [a, b] = parteElegida(), musica = hayMusica(); if (!musica && !aCapela && P.patrones.some(q => !esVoz(q) && !q.mudo && Object.values(q.notas).some(l => l.length))) { aCapela = true; avisar('La canción de abajo está vacía. Toca Armar sola para cantar encima de tus patrones, o Grabar otra vez para cantar solo con el metrónomo.', 14, 'Armar sola', armarSola); return; }
    const desde = a * 16, hasta = Math.min(musica ? b * 16 : desde + 64 * 16, desde + Math.floor((navigator.deviceMemory < 4 ? 240 : 480) * pasosPorSeg() / 16) * 16); // hasta 8 minutos de una vez, o 4 en un equipo con poca memoria
    const g = V.graba = { q: q.id, estado: 'abre', l: [], s: [], f: [], n: 0, desde, hasta, entrada: P.bpm > 150 ? 32 : 16, ini: 0, pico: 0 }; g.ini = g.entrada / pasosPorSeg(); refrescar(); $('#e-lona').scrollTop = 0; try { g.mic = await abrirMicrofono(() => { if (V.graba === g) { g.perdido = true; pararGrabacion(); } }); } catch (x) { if (V.graba === g) V.graba = null; Voz.cerrar(); refrescar(); avisar(Voz.porque(x, dedo.matches), 16, 'Traer una grabación', pedirVoz); return; }
    if (V.graba !== g || !abierto) { if (V.graba === g) V.graba = null; Voz.cerrar(); refrescar(); return; } g.estado = 'graba'; V.modo = 'cancion'; V.sigue = true; sincronizar(); await Promise.race([todoListo(), new Promise(s => setTimeout(s, 1500))]); if (V.graba !== g) { Voz.cerrar(); return; }
    V.toca = true; va.pos = desde - g.entrada; va.t = performance.now(); g.ini += atrasoTeorico(g.mic) + aprendido(); orden({ o: 'grabar', desde, hasta, entrada: g.entrada, cola: Math.min(4, 0.5 * pasosPorSeg()), clic: !musica }); $('#e-aviso').hidden = true; pintarBarra(); refrescar(); if (!late) latir();
  }
  function pararGrabacion() { const g = V.graba; if (!g) return; if (g.estado === 'abre' || !V.toca) { V.graba = null; Voz.cerrar(); sincronizar(); refrescar(); return; } g.aMano = true; orden({ o: 'dejar' }); setTimeout(() => { if (V.graba === g) { V.graba = null; V.toca = false; Voz.cerrar(); sincronizar(); pintarBarra(); refrescar(); } }, 2500); }
  /* cada pedacito que llega del micrófono */
  function juntar(x, y) { const g = V.graba; if (!g) return; const p = Motor.sr / Voz.POR; g.l.push(x); g.s.push(y); for (let i = 0; i < x.length; i += 2) { const k = (g.n + i) / p | 0, v = x[i] < 0 ? -x[i] : x[i]; if (!(g.f[k] >= v)) g.f[k] = v; if (v > g.pico) g.pico = v; } g.n += x.length; if (abierto && !pend && g.estado === 'graba' && !g.medir && !g.pinta) { g.pinta = true; requestAnimationFrame(() => { g.pinta = false; if (V.graba === g && abierto && esVoz(pat())) pintarVoces(pat()); }); } } // solo la fila que crece, no toda la pantalla
  const ms = v => Math.round(v * 1000) / 1000, r4 = v => Math.round(v * 1e4) / 1e4;
  /* se guarda usando todo el espacio del archivo: así un micrófono que entrega poco volumen no pierde calidad. Devuelve cuánto se subió */
  function alTope(x) { let alto = 0; for (let i = 0; i < x.length; i++) { const y = x[i] < 0 ? -x[i] : x[i]; if (y > alto) alto = y; } const sube = entre(0.9 / (alto || 1), 1, 300); if (sube > 1.01) for (let i = 0; i < x.length; i++) x[i] *= sube; else if (alto > 1) for (let i = 0; i < x.length; i++) x[i] = entre(x[i], -1, 1); return sube > 1.01 ? sube : 1; }
  /* deja una grabación como toma nueva, calla las que quedaron debajo y la guarda en este navegador */
  function sumarToma(q, x, sr, datos) {
    const id = M.nuevoId('g') + Date.now().toString(36), blob = Voz.aWav(x, sr), y = { pide: '', son: '', forma: Voz.forma(x, sr), falta: false, blob, abre: Promise.resolve() }, z = { id, son: id, nombre: nombreToma(q), bpm: P.bpm, mudo: false, ...datos }, receta = recetaDe(z, q); let calladas = 0;
    y.pide = firma(receta); grabadas.set(id, y); y.p = ponerToma(z, y, receta, { x, sr }).catch(() => { y.falta = true; }); cambiar(() => { const p = patDe(q.id), t = M.tramo(z); if (!V.encima) for (const o of p.tomas) if (!o.mudo && chocan(t, M.tramo(o))) { o.mudo = true; calladas++; } p.tomas.push(z); V.toma = id; });
    Memoria.guardarToma(id, new File([blob], id + '.wav', { type: 'audio/wav' })).then(si => { if (!si) avisar('Aquí no queda espacio para guardar la voz. Exporta tu canción antes de cerrar.', 12); }); return { z, calladas };
  }
  /* Una voz ya grabada en otra parte, como las notas de voz del teléfono: la app de Claude no deja usar el micrófono, y así también se
     puede cantar. Se le quita el silencio de las puntas y parte donde empieza la parte elegida; después se arrastra hasta que calce */
  const pedirVoz = () => $('#e-varchivo').click();
  async function traerVoz(f) {
    const q = pat(); if (!f || V.graba || !esVoz(q)) return; if (V.toca) parar(); avisar('Abriendo “' + f.name + '”…', 40); let s; try { s = await Motor.abrirSonido(f); } catch (_) { avisar('No pude abrir ese archivo. Prueba con un M4A, MP3 o WAV.', 7); return; } if (!abierto || !P || !patDe(q.id)) return;
    const sr = s.sr, n = Math.min(s.L.length, (navigator.deviceMemory < 4 ? 240 : 480) * sr), x = new Float32Array(n), k = pasosPorSeg(), POR = Voz.POR; for (let i = 0; i < n; i++) x[i] = s.L === s.R ? s.L[i] : (s.L[i] + s.R[i]) / 2;
    const l = Voz.forma(x, sr); let m = 0; for (const v of l) if (v > m) m = v; const piso = Math.max(0.0015, m * 0.07); let i = 0, j = l.length - 1; while (i < j && l[i] < piso) i++; while (j > i && l[j] < piso) j--; if (m < 0.0018 || j - i < POR * 0.2) { avisar('En ese archivo no se escucha nada.', 6); return; }
    const c = parteElegida()[0], suena = i / POR, a = Math.max(0, suena - Math.min(0.12, c * 16 / k)), b = Math.min(n / sr, (j + 1) / POR + 0.3), v = Voz.nivel(x, sr, a * sr | 0, b * sr | 0), gan = v.g / alTope(x);
    const { z } = sumarToma(q, x, sr, { t: c * 16 - suena * k, a: ms(a), b: ms(b), dura: ms(n / sr), g: r4(gan), r: r4(v.ruido) }); avisar('“' + z.nombre + '” quedó desde el compás ' + (c + 1) + '. Arrástrala hasta que calce con la música.', 14, 'Escuchar', () => oirToma(z.id));
  }
  function terminarToma(m) {
    const g = V.graba; if (!g) return; V.graba = null; V.toca = false; Voz.cerrar(); if (g.medir) { g.medir(Voz.juntar(g.l)); pintarBarra(); refrescar(); return; } pintarBarra(); decirPos(); const sr = Motor.sr, x = Voz.juntar(g.l), k = pasosPorSeg(), ini = m.ini / sr, dura = x.length / sr; if (m.ini < 0 || dura - ini < 0.5) { sincronizar(); refrescar(); avisar('Paraste antes de empezar: no quedó nada grabado.', 4); return; }
    // si los clics de la cuenta o un hilo de música se colaron en el micrófono, dicen el atraso exacto. Si no, se usa lo que declara el equipo más lo aprendido
    const teorico = atrasoTeorico(g.mic), clics = Voz.atraso(x.subarray(0, Math.min(x.length, m.ini + Math.round(0.6 * sr))), sr, clicsDe(g.entrada, sr)), hilo = clics === null ? Voz.colada(x, Voz.juntar(g.s), sr) : null, medido = clics !== null ? clics : hilo !== null && hilo > teorico - 0.06 && hilo < teorico + 0.4 ? hilo : null, L = medido !== null ? medido : entre(teorico + aprendido(), 0, 0.6); if (medido !== null) aprender(medido - teorico);
    const cero = ini + L, a = Math.max(0, cero - Math.min(0.2, 2.4 / k, g.desde / k)), b = Math.max(a + 0.2, Math.min(dura - (g.aMano ? 0.12 : 0), cero + (m.hasta - g.desde) / k)), v = Voz.nivel(x, sr, a * sr | 0, b * sr | 0); // parte un poco antes, para no cortar el primer respiro
    if (v.callada) { sincronizar(); refrescar(); avisar(g.perdido ? 'El micrófono se desconectó. Conéctalo y prueba de nuevo.' : 'No se escuchó nada. Revisa que el micrófono no esté silenciado o elige otro.', 12, 'Elegir micrófono', () => { const r = $('#e-mas').getBoundingClientRect(); menuPatron(g.q, r.left, r.bottom + 4); }); return; }
    const gan = v.g / alTope(x);
    const q = patDe(g.q); if (!q) return; const { z, calladas } = sumarToma(q, x, sr, { t: g.desde - cero * k, a: ms(a), b: ms(b), dura: ms(dura), g: r4(gan), r: r4(v.ruido), ...(medido === null && puente.memo('estCalce') ? { calce: puente.memo('estCalce') } : {}) }), id = z.id;
    const colado = clics !== null && !V.parlantes && g.f.slice(0, ini * Voz.POR | 0).reduce((s, v) => Math.max(s, v || 0), 0) > v.pico * 0.25; avisar(g.perdido ? 'El micrófono se desconectó. Quedó lo que alcanzaste a grabar.' : v.saturada ? 'Quedó muy fuerte y se distorsiona. Aléjate un poco del micrófono y graba otra.' : colado ? 'La música se coló en el micrófono. Ponte audífonos, o elige Parlantes para que intente quitarla.' : '“' + z.nombre + '” quedó en su lugar' + (calladas ? '. ' + (calladas === 1 ? 'La anterior quedó en silencio.' : 'Las anteriores quedaron en silencio.') : '.'), 12, 'Escuchar', () => oirToma(id));
  }
  const clicsDe = (entrada, sr) => { const n = entrada / 4, p = sr * 60 / P.bpm; return Array.from({ length: n }, (_, i) => ({ i: Math.round(i * p), f: (n - i) % 4 ? 1150 : 1720 })); };
  /* mide el atraso del equipo: toca ocho clics y los escucha con el micrófono */
  function medirAtraso() {
    const dice = h('p', { role: 'status' }), va1 = h('button', { class: 'b1', 'data-foco': 1 }, 'Medir'), d = ventanaDe('e-medir', 'Calzar la voz con la música', h('p', { class: 'e-intro' }, 'Si tu voz queda siempre antes o después de la música, mide el atraso de tu equipo: toco ocho clics y los escucho con el micrófono. Si usas audífonos, acércalos al micrófono.'), dice, h('div', { class: 'bots' }, va1, h('button', { class: 'b2', onclick: () => d.close() }, 'Cerrar')));
    d.alCerrar = () => { if (V.graba) pararGrabacion(); }; va1.onclick = async () => {
      if (V.graba) return; if (V.toca) parar(); va1.disabled = true; dice.textContent = 'Escuchando…'; const g = V.graba = { q: V.pat, estado: 'abre', l: [], s: [], f: [], n: 0, desde: 0, hasta: 0, entrada: 32, ini: 0 }; const fin = t => { dice.textContent = t; va1.disabled = false; va1.textContent = 'Medir de nuevo'; };
      try { g.mic = await abrirMicrofono(null, true); } catch (x) { V.graba = null; fin(Voz.porque(x)); return; } if (V.graba !== g || !d.open) { V.graba = null; Voz.cerrar(); return; }
      g.medir = x => { const s = Voz.atraso(x, Motor.sr, clicsDe(32, Motor.sr)); if (s === null) { fin('No alcancé a oír los clics. Sube el volumen o acerca los audífonos al micrófono.'); return; } { const m = V.mic || 'normal'; aprender(s - atrasoTeorico(g.mic), m + '/a', m + '/p'); } puente.recordar({ estCalce: 0 }); fin('Tu equipo se atrasa ' + Math.round(s * 1000) + ' ms. Desde ahora, cada toma se corrige sola.'); };
      g.estado = 'graba'; V.toca = true; orden({ o: 'grabar', desde: 0, hasta: 0, entrada: 32, cola: 0.6 * pasosPorSeg(), callada: true });
    };
  }

  /* ---------- tocar con el teclado, y grabarlo ---------- */
  const TECLAS = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon'], LETRAS = 'ASDFGHJKLÑ', sonando = new Map();
  const golpear = (q, f) => { const c = canalDe(q.canales[f]); if (!c) return; probar(c, 60, 0.4, 0.9); if (V.canal !== c.id) { V.canal = c.id; refrescar(); } if (V.rec && V.toca) grabarGolpe(q.id, c.id); };
  /* se acomoda al cuadro más cercano. Se escribe recién cuando ese cuadro ya pasó, para que no suene dos veces */
  function donde(q) { const p = V.modo === 'patron' || V.modo === 'todos' ? mod(ahora(), q.pasos) : posEnPatron(q); if (p < 0) return null; const t = Math.round(p); return { t: t % q.pasos, espera: Math.max(0, (t - p + 0.6) / pasosPorSeg() * 1000) }; }
  function grabarGolpe(qid, id) { const d = donde(patDe(qid)); if (!d) return; setTimeout(() => { const q = P && patDe(qid); if (!q || !q.canales.includes(id) || hallar(notasDe(q, id), d.t)) return; cambiar(() => poner(notasDe(q, id), { t: d.t, l: 1, n: 60, v: 0.85 }), 'rec'); }, d.espera); }
  function empezarNota(k, c, notas) { if (sonando.has(k)) return; const q = suyo(c.id), x = { c: c.id, q: q && q.id, notas, t0: performance.now(), d: V.rec && V.toca && q ? donde(q) : null }; sonando.set(k, x); conectar().then(() => { puente.despertar(); sincronizar(); if (sonando.get(k) === x) for (const n of notas) orden({ o: 'nota', c: c.id, n: n + tonoDe(c), si: true, v: 0.85 }); }).catch(() => {}); }
  function soltarNota(k) {
    const x = sonando.get(k); if (!x) return; sonando.delete(k); const c = canalDe(x.c); if (orden && c) for (const n of x.notas) orden({ o: 'nota', c: x.c, n: n + tonoDe(c), si: false }); if (!x.d) return; const seg = (performance.now() - x.t0) / 1000, l = Math.max(1, Math.round(seg * pasosPorSeg()));
    setTimeout(() => { const q = P && patDe(x.q); if (!q || !q.canales.includes(x.c)) return; cambiar(() => { const s = notasDe(q, x.c); for (const n of x.notas) { const v = s.find(z => z.t === x.d.t && z.n === n); if (v) v.l = Math.min(l, q.pasos - v.t); else poner(s, { t: x.d.t, l: Math.min(l, q.pasos - x.d.t), n, v: 0.82 }); } }, 'rec'); }, Math.max(0, x.d.espera - seg * 1000));
  }
  const cerrarNotas = () => { for (const k of [...sonando.keys()]) soltarNota(k); };
  function grabarTeclas() { if (esVoz(pat())) { grabar(); return; } if (V.rec) { V.rec = false; cerrarNotas(); refrescar(); return; } const q = pat(); if (!q) return; V.rec = true; if (V.modo === 'cancion') elegirModo('todos'); refrescar(); if (!V.toca) tocar(); avisar(dedo.matches ? 'Toca los botones de color o las teclas del piano: queda escrito en el patrón.' : enCuadros(q) ? 'Toca con las teclas A a ' + LETRAS[Math.min(9, q.canales.length - 1)] + ': cada una es una fila, y queda escrito.' : 'Toca con las teclas A a Ñ: todas calzan con el tono. Z y X cambian de octava.', 7); }
  /* la barra siempre toca o para, salvo que vengas recorriendo los botones con Tab: ahí aprieta el que está marcado */
  let frena = false;
  function tecla(e) {
    if (e.key === 'Tab') conTeclado = true;
    if (abierto && V.graba && !raiz.querySelector('dialog[open]')) { if (e.code === 'Space' || e.key === 'Escape') { e.preventDefault(); frena = true; if (!e.repeat) pararGrabacion(); } return; }
    if (!abierto || !P || raiz.querySelector('dialog[open]') || abiertoMenu || puente.cortando) return; const campo = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range', k = e.key.toLowerCase();
    if (e.ctrlKey || e.metaKey) { if (campo || e.altKey) return; if (k === 'z') { e.preventDefault(); deshacer(!e.shiftKey); } else if (k === 'y') { e.preventDefault(); deshacer(false); } else if (k === 's') { e.preventDefault(); guardarYa(); avisar('Se guarda solo en este navegador. Para tenerla en un archivo, toca Exportar.', 5); } else if (seElige(pat()) && !e.shiftKey) { const f = { a: elegirTodas, c: sel.z.size && copiarSel, x: sel.z.size && (() => { const n = sel.z.size; if (copiarSel(true)) borrarSel(); }), v: porta && pegarSel, d: sel.z.size && doblarSel }[k]; if (f) { e.preventDefault(); if (!e.repeat || k === 'd') f(); } } return; }
    if (campo || e.altKey) return; if (e.code === 'Space') { if (conTeclado && e.target.closest && e.target.closest('button')) return; e.preventDefault(); frena = true; if (!e.repeat) alternar(); return; } if (e.key === 'Escape') { if (sel.on) elegirVarias(false); else if (V.elige) { V.elige = ''; refrescar(); } else if (V.toca) parar(); return; }
    if (sel.on && sel.z.size && e.target.type !== 'range') { const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d) { e.preventDefault(); if (e.shiftKey && d[1]) moverSel(0, 0, -d[1]); else moverSel(d[0] * (e.shiftKey ? 4 : 1), d[1]); return; } if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); borrarSel(); return; } }
    const q = pat(); if (!q || e.repeat || esVoz(q)) return; const i = TECLAS.indexOf(e.code); if (i >= 0) { e.preventDefault(); if (enCuadros(q)) { if (i < q.canales.length) golpear(q, i); return; } const c = cual(q); if (c) empezarNota(e.code, c, apilar(notaDeTecla(c, i))); return; } if (e.code === 'KeyZ' || e.code === 'KeyX') { if (enCuadros(q)) return; V.octava = entre(V.octava + (e.code === 'KeyX' ? 1 : -1), -3, 3); avisar(V.octava ? 'Octava ' + (V.octava > 0 ? '+' : '−') + Math.abs(V.octava) : 'Octava normal', 1.5); }
  }
  const notaDeTecla = (c, i) => { const s = M.porId.get(c.son), E = M.ESCALAS[P.escala].length, k = Math.round(M.aGrado(P, (s && s.o || 60) - 3).k / E) * E; return entre(M.deGrado(P, k + i) + 12 * V.octava, 24, 103); };

  /* ---------- las cuadrículas también se recorren con las flechas ---------- */
  const voz = t => { $('#e-voz').textContent = t; };
  function flechas(e, cualEs) {
    if (e.ctrlKey || e.metaKey || e.altKey || (sel.on && sel.z.size && cualEs !== 'voz' && cualEs !== 'cancion' && /^(Arrow|Delete|Backspace)/.test(e.key))) return; const q = pat(), fl = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key], ent = e.key === 'Enter', mas = e.key === '+' || e.key === '-', saca = e.key === 'Delete' || e.key === 'Backspace', letra = e.key.toLowerCase(), otra = cualEs === 'voz' ? letra === 'm' : cualEs === 'cancion' ? /^[in]$/.test(letra) : cualEs === 'pasos' ? letra === 'r' : /^[rc]$/.test(letra); if (!fl && !ent && !mas && !saca && !otra) return; e.preventDefault(); e.stopPropagation(); V.cual = cualEs;
    if (cualEs === 'cancion') {
      const u = V.ccur; if (fl) { u.t = entre(u.t + fl[0], 0, Y.n - 1); u.f = entre(u.f + fl[1], 0, P.patrones.length - 1); const z = $('#e-cl'), x = u.t * Y.cw; if (x < z.scrollLeft) z.scrollLeft = x; if (x + Y.cw > z.scrollLeft + z.clientWidth - Y.cab) z.scrollLeft = x + Y.cw - z.clientWidth + Y.cab; } const p = P.patrones[u.f]; if (!p) return; if (esVoz(p) && (ent || saca)) { if (ent) { abrirVoz(p, u.t * 16 + 8); alPintar(() => enfocar(p.tomas.length ? $('#e-cv') : $('#e-graba'))); } return; } if (letra === 'i' && otra) ponerInicio(u.t); if (letra === 'n' && otra) { const r = $('#e-regla').getBoundingClientRect(); menuParte(u.t, r.left + u.t * Y.cw, r.bottom); return; } if (ent || saca) { const l = P.cancion[p.id] || [], hay = l[u.t] >= 0; if (ent || hay) cambiar(() => pintarTramo({ q: p, c0: u.t, base: l.slice(), lleno: hay, k: p.pasos / 16 }, u.t, true)); }
      const s = parteEn(u.t); voz(p.nombre + ', compás ' + (u.t + 1) + (s ? ', ' + s.n : '') + ': ' + ((P.cancion[p.id] || [])[u.t] >= 0 ? 'suena' : 'vacío')); refrescar(); return;
    }
    if (cualEs === 'voz') { // arriba y abajo eligen la toma; a los lados la mueven, y con Mayúscula de a 10 ms
      const l = R.filas, i = l.findIndex(x => x.id === V.toma); if (i < 0) return; if (fl && fl[1]) V.toma = l[entre(i + fl[1], 0, l.length - 1)].id; const id = V.toma, x = tomaDe(id); if (fl && fl[0]) { if (e.shiftKey) ajustar('calce', entre((x.calce || 0) + fl[0] * 10, -250, 250)); else cambiar(() => { tomaDe(id).t += fl[0]; }, 'mover' + id); } if (ent) { V.toca && V.oye === id ? parar() : oirToma(id); return; } if (mas) ajustar('nivel', Math.round(entre((x.v === undefined ? 1 : x.v) + (e.key === '+' ? 0.1 : -0.1), 0, 2) * 100) / 100); if (otra) cambiar(() => { const z = tomaDe(id); z.mudo = !z.mudo; });
      if (saca) { const n = x.nombre; cambiar(() => { q.tomas = q.tomas.filter(z => z.id !== id); }); avisar('“' + n + '” se borró.', 6, 'Deshacer', () => deshacer(true)); voz(n + ' borrada'); return; } const z = tomaDe(id), t = M.tramo(z); voz(z.nombre + ', desde el compás ' + (Math.floor(Math.max(0, t.de + 1) / 16) + 1) + ', dura ' + (z.b - z.a).toFixed(1).replace('.', ',') + ' segundos' + (z.calce ? ', corrida ' + z.calce + ' milisegundos' : '') + (z.v !== undefined ? ', nivel ' + cien(z.v) : '') + (z.mudo ? ', en silencio' : '')); refrescar(); return;
    }
    if (!q) return; const u = V.cur; if (ent && e.shiftKey) { const id = cualEs === 'pasos' ? q.canales[u.f] : cual(q).id, l = notasDe(q, id), z = cualEs === 'pasos' ? hallar(l, u.t) : notaEn(l, u.t, notaDe(u.f)); if (!z) return; if (!sel.on) elegirVarias(true, true); if (sel.z.has(z)) sel.z.delete(z); else sel.z.set(z, id); voz(cosas(q, sel.z.size) + ' elegidas'); refrescar(); return; }
    if (cualEs === 'pasos') {
      if (fl) { u.t = entre(u.t + fl[0], 0, q.pasos - 1); u.f = entre(u.f + fl[1], 0, q.canales.length - 1); V.de = Math.floor(u.t / 16); } const id = q.canales[u.f]; if (!id) return; V.canal = id; let n = hallar(notasDe(q, id), u.t); if (ent) { if (n) cambiar(() => quitarDe(notasDe(q, id), n)); else { cambiar(() => poner(notasDe(q, id), { t: u.t, l: 1, n: 60, v: 0.8 })); if (!V.toca) probar(canalDe(id), 60); } } else if (saca && n) cambiar(() => quitarDe(notasDe(q, id), n)); else if (mas && n) cambiar(() => { n.v = Math.round(entre(n.v + (e.key === '+' ? 0.1 : -0.1), 0.12, 1) * 100) / 100; }, 'fza'); else if (otra && n) cambiar(() => { const r = (n.r || 1) % 4 + 1; if (r > 1) n.r = r; else delete n.r; });
      n = hallar(notasDe(patDe(q.id), id), u.t); voz(canalDe(id).nombre + ', paso ' + (u.t + 1) + ': ' + (n ? (n.r > 1 ? 'redoble de ' + n.r : 'golpe') + ', fuerza ' + Math.round(n.v * 100) : 'vacío')); refrescar(); return;
    }
    const c = cual(q); if (!c) return; if (fl && !e.shiftKey) { u.t = entre(Math.floor(u.t) + fl[0], 0, q.pasos - 1); V.de = Math.floor(u.t / 16); const f = u.f + fl[1]; if (f < 0 || f >= X.nf) correrPiano(fl[1]); u.f = entre(f, 0, X.nf - 1); } if (fl && fl[1]) pintarPiano(q);
    const n = notaDe(u.f), l = notasDe(q, c.id); let z = notaEn(l, u.t, n); if (ent) { if (z) cambiar(() => { for (const w of juntas(l, z)) quitarDe(l, w); }); else { const nn = apilar(n); cambiar(() => { for (const w of nn) if (!notaEn(l, u.t, w)) poner(l, { t: u.t, l: Math.min(V.largo, q.pasos - u.t), n: w, v: 0.8 }); }); if (!V.toca) probar(c, nn, 0.3); } } else if (saca && z) cambiar(() => quitarDe(l, z)); else if (mas && z) cambiar(() => { z.v = Math.round(entre(z.v + (e.key === '+' ? 0.1 : -0.1), 0.12, 1) * 100) / 100; }, 'fza'); else if (fl && e.shiftKey && fl[0] && z) cambiar(() => { for (const w of juntas(l, z)) w.l = entre(w.l + fl[0], 1, q.pasos - w.t); V.largo = z.l; }, 'lar'); else if (letra === 'r' && z) cambiar(() => { const r = (z.r || 1) % 4 + 1; for (const w of juntas(l, z)) if (r > 1) w.r = r; else delete w.r; }); else if (letra === 'c') { const r = $('#e-cn').getBoundingClientRect(); menuAcorde(mod(Math.floor(u.t / 16), P.prog.length), r.left + X.x(u.t - X.de), r.top + KY); return; }
    z = notaEn(notasDe(patDe(q.id), c.id), u.t, n); voz(M.nota(n) + ', compás ' + (Math.floor(u.t / 16) + 1) + ', paso ' + (mod(u.t, 16) + 1) + ': ' + (z ? 'nota de ' + plural(z.l, 'paso', 'pasos') : 'vacío')); refrescar();
  }

  /* ---------- menús, avisos y ventanas ---------- */
  let abiertoMenu = null;
  /* l: { t: título }, '-' para una raya, o [texto, qué hace, está puesto] */
  function menu(x, y, l) {
    cerrarMenu(); const antes = document.activeElement, m = h('div', { class: 'e-menu', role: 'menu' }); for (const o of l) { if (o === '-') m.append(h('hr')); else if (o.t) m.append(h('p', {}, o.t)); else m.append(h('button', { role: o[2] === undefined ? 'menuitem' : 'menuitemradio', 'aria-checked': o[2] === undefined ? undefined : !!o[2], onclick: () => { cerrarMenu(); o[1](); } }, o[0])); }
    const t0 = performance.now(); m.addEventListener('click', e => { if (dedo.matches && e.detail && performance.now() - t0 < 300) { e.stopPropagation(); e.preventDefault(); } }, true); raiz.append(m); const r = m.getBoundingClientRect(); m.style.left = entre(x, 8, innerWidth - r.width - 8) + 'px'; m.style.top = (y + r.height > innerHeight - 8 ? Math.max(8, Math.min(y - 8, innerHeight - 8) - r.height) : y) + 'px'; const fuera = e => { if (!m.contains(e.target)) { cerrarMenu(); } }; setTimeout(() => { if (abiertoMenu) addEventListener('pointerdown', fuera, true); }, 0);
    m.onkeydown = e => { const b = [...m.querySelectorAll('button')], i = b.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); b[mod(i + (e.key === 'ArrowDown' ? 1 : -1), b.length)].focus(); } else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); cerrarMenu(); } }; abiertoMenu = { m, fuera, antes }; const p = m.querySelector('[aria-checked=true]') || m.querySelector('button'); if (p) p.focus({ preventScroll: true });
  }
  function cerrarMenu() { if (!abiertoMenu) return; const { m, fuera, antes } = abiertoMenu; abiertoMenu = null; removeEventListener('pointerdown', fuera, true); m.remove(); if (antes && antes.isConnected) antes.focus({ preventScroll: true }); }
  let tAviso = 0;
  function avisar(t, seg = 4, boton, hace) { if (!raiz) return; const a = $('#e-aviso'); clearTimeout(tAviso); delete a.dataset.g; a.textContent = t; if (boton) a.append(h('button', { onclick: () => { a.hidden = true; hace(); } }, boton)); a.hidden = false; if (seg) tAviso = setTimeout(() => { a.hidden = true; if (guia) mostrarPaso(); }, seg * 1000); }
  function ventanaDe(id, titulo, ...hijos) { let d = $('#' + id); if (d) d.remove(); d = h('dialog', { class: 'cortar e-dlg', id, 'aria-labelledby': id + '-t' }, h('div', { class: 'cab' }, h('h2', { id: id + '-t' }, titulo), h('button', { class: 'x', 'aria-label': 'Cerrar', onclick: () => d.close() }, '×')), ...hijos); d.onclick = e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close(); } }; d.onclose = () => { d.remove(); if (d.alCerrar) d.alCerrar(); }; raiz.append(d); d.showModal(); enfocar(d.querySelector('[data-foco]')); return d; }
  /* dentro de otra página no se puede tomar el foco hasta que la persona toque algo */
  const enfocar = e => { const u = navigator.userActivation; if (e && (!u || u.hasBeenActive)) e.focus({ preventScroll: true }); };

  /* ---------- los primeros pasos ----------
     Tres cosas y nada más, la primera vez: cada una espera a que la hagas */
  let guia = null; const PRIMEROS = [
    [() => 'Esta es tu batería: toca los cuadros para cambiarla.', () => guia.cambio],
    [() => angosta.matches ? 'Ahora entra a Canción, aquí ' + (corta.matches ? 'al lado' : 'abajo') + ', y elige otro patrón.' : 'Ahora elige otro patrón de la lista de abajo: se abre aquí arriba.', () => V.pat !== guia.pat],
    [() => (angosta.matches ? 'Juntos' : 'Todos juntos') + ' sirve para armar. Elige Canción para escucharla de principio a fin.', () => V.modo === 'cancion']
  ];
  function empezarGuia() { guia = { i: 0, pat: V.pat, cambio: false }; mostrarPaso(); }
  function mostrarPaso() { avisar(PRIMEROS[guia.i][0](), 0, 'Saltar', () => terminarGuia()); $('#e-aviso').prepend(h('span', { class: 'e-n' }, guia.i + 1 + '/' + PRIMEROS.length)); $('#e-aviso').dataset.g = 1; }
  function terminarGuia(t) { guia = null; puente.recordar({ estGuia: 1 }); if (t) avisar(t, 8); else if ($('#e-aviso').dataset.g) $('#e-aviso').hidden = true; }
  function revisarGuia() { if (!guia || !PRIMEROS[guia.i][1]()) return; guia.i++; guia.pat = V.pat; if (guia.i >= PRIMEROS.length) terminarGuia('Eso es todo. Se guarda sola, y con Exportar la llevas en MP3 o a la mesa de DJ.'); else setTimeout(() => { const a = $('#e-aviso'); if (guia && (a.hidden || a.dataset.g)) mostrarPaso(); }, 500); } // si hay otro aviso, espera a que termine

  /* con qué partir */
  function elegirEstilo(primera) {
    const d = ventanaDe('e-partir', primera ? 'Haz tu propia canción' : 'Canción nueva', h('p', { class: 'e-intro' }, 'Elige un estilo y suena al tiro, con batería, bajo, acordes y melodía. Después cambias lo que quieras.'), h('div', { class: 'e-tarjetas' }, ...M.ESTILOS.map((e, i) => h('button', { c: COLORES[e.color], 'data-foco': !i, onclick: () => { d.close(); empezar(M.partir(e.id), true, true); } }, e.n, h('small', {}, e.bpm + ' bpm'))), h('button', { class: 'blanco', onclick: () => { d.close(); empezar(desdeCero(), true); } }, 'Desde cero', h('small', {}, 'Todo vacío')))); if (primera) d.alCerrar = () => { if (!P) empezar(desdeCero(), true); };
  }
  function desdeCero() { const p = M.vacio(), notas = {}, ids = []; for (const s of ['bombo', 'palmas', 'platillo', 'platillo-abierto']) { const c = M.canal(s); if (s === 'bombo') c.bombo = true; p.canales.push(c); ids.push(c.id); notas[c.id] = []; } const q = M.patron('Batería', 'bateria', 0, 16, ids, notas); p.patrones.push(q); p.cancion[q.id] = []; return p; }
  /* abre un proyecto. El anterior, si nunca lo tocaste, no se guarda */
  const soltarTomas = () => { const usadas = new Set(tomasDe().map(([x]) => x.son)); for (const [k, y] of grabadas) if (!usadas.has(k)) { grabadas.delete(k); if (y.son && orden) orden({ o: 'olvidar', id: y.son }); } };
  async function empezar(p, nuevo, suena) {
    if (V.graba) pararGrabacion(); if (V.toca) parar(); if (P && P.intacto && P.id !== p.id) { clearTimeout(tGuardar); Memoria.quitarProyecto(P.id); } else if (P && tGuardar) await guardarYa(); if (nuevo) { p.nombre = nombreProyecto(p.nombre); p.intacto = true; } P = p; hist = []; fut = []; Object.assign(V, { pat: null, canal: null, de: 0, centrar: true, inicio: 0, ciclo: null, tab: 'patron', vista: 'patron', elige: '', acorde: false, largo: 2, parte: 'todo', toma: null, oye: null, modo: nuevo && !suena ? 'patron' : tomasDe().length ? 'cancion' : 'todos' }); soltarTomas(); // con voz parte en Canción, que es donde se escucha
    for (const k in firmas) delete firmas[k]; acomodar(); sincronizar(); guardarPronto(); refrescar(); decirPos(); if (raiz.contains(document.activeElement) || document.activeElement === document.body || puente.mias.parentElement.parentElement.contains(document.activeElement)) enfocar($('#e-play')); if (suena) { tocar(); if (!puente.conGuia()) empezarGuia(); } else if (guia) terminarGuia();
  }
  let nombres = []; const nombreProyecto = n => { let k = 1, t = n; while (nombres.includes(t)) t = n + ' ' + ++k; nombres.push(t); return t; };
  async function misCanciones() {
    if (tGuardar) await guardarYa(); const l = await Memoria.proyectos(), ul = h('ul', { class: 'e-proy' }), d = ventanaDe('e-mias', 'Mis canciones', l.length ? ul : h('p', {}, 'Todavía no hay canciones guardadas.'), h('p', { class: 'fino' }, 'Se guardan solas en este navegador. Para respaldar una o llevarla a otro equipo, usa Exportar.'), h('div', { class: 'bots' }, h('button', { class: 'b1', onclick: () => { d.close(); elegirEstilo(); } }, 'Canción nueva'), h('button', { class: 'b2', onclick: () => $('#e-copia').click() }, 'Abrir una copia')));
    const fecha = f => new Date(f).toLocaleDateString('es-CL', { day: 'numeric', month: 'long' }); for (const p of l) { const n = M.compases(p), suya = p.id === P.id, li = h('li', {}, h('div', {}, suya ? h('input', { value: P.nombre, maxlength: 40, 'aria-label': 'Nombre de la canción', autocomplete: 'off', onchange: e => { const v = e.target.value.trim(); if (v) cambiar(() => { P.nombre = v; }); else e.target.value = P.nombre; } }) : h('b', {}, p.nombre), h('small', {}, [suya ? 'Abierta ahora' : fecha(p.fecha), Math.round(p.bpm) + ' bpm', n ? reloj(n * 240 / p.bpm) : 'sin ordenar'].join(' · '))), suya ? null : h('button', { class: 'chico', 'aria-label': 'Abrir ' + p.nombre, onclick: () => { d.close(); empezar(p); } }, 'Abrir'), suya ? null : h('button', { class: 'chico', 'aria-label': 'Borrar ' + p.nombre, onclick: async () => { li.remove(); await Memoria.quitarProyecto(p.id); avisar('“' + p.nombre + '” se borró.', 7, 'Deshacer', () => Memoria.guardarProyecto(p)); } }, 'Borrar')); ul.append(li); }
  }

  /* ---------- exportar ---------- */
  const limpio = n => n.normalize('NFC').replace(/[^\p{L}\p{N} ._-]+/gu, ' ').replace(/\s+/g, ' ').trim() || 'Mi canción';
  function ventanaExportar() {
    const n = M.compases(P), q = pat(), op = (t, s, f, no) => h('button', { disabled: !!no, onclick: f }, t, h('small', {}, no || s)), vacia = n ? '' : 'Primero ordena la canción abajo', d = ventanaDe('e-exportar', 'Exportar “' + P.nombre + '”', h('p', { class: 'e-intro' }, n ? 'La canción dura ' + reloj(n * 240 / P.bpm) + '. ' + (P.canales.some(c => !M.porId.has(c.son)) ? 'Los sonidos del Estudio los puedes usar donde quieras; los que trajiste tú dependen de su licencia.' : 'Es tuya: puedes subirla donde quieras.') : 'La canción está vacía, pero puedes usar el patrón que está arriba.'),
      h('div', { class: 'e-exp' }, op('MP3', 'Liviano, para compartir o subir', () => hacer('mp3'), vacia), op('WAV y pistas', 'Un ZIP con la canción sin comprimir y cada patrón por separado', () => hacer('pistas'), vacia), op('A la mesa de DJ', 'Queda en tu música, lista para mezclar', () => hacer('mesa'), vacia), op('A un pad', 'Solo “' + (q ? q.nombre : '') + '”, como loop', () => hacer('pad'), !q ? 'Elige un patrón' : esVoz(q) ? 'Elige un patrón que no sea la voz' : '')),
      h('button', { class: 'liso', onclick: () => hacer('copia') }, 'Guardar una copia del proyecto'), h('div', { class: 'e-hace', hidden: true }, h('p', { role: 'status' }), h('div', { class: 'e-avance' }, h('i')), h('div', { class: 'bots' }, h('button', { class: 'b1', hidden: true }, 'Guardar archivo'), h('button', { class: 'b2' }, 'Cancelar'))));
    const hacer = async que => {
      const caja0 = d.querySelector('.e-hace'), dice = caja0.querySelector('p'), av = caja0.querySelector('.e-avance'), barra = av.firstChild, [si, no] = caja0.querySelectorAll('button'), w = que === 'copia' ? null : trabajador(); let corta = false; for (const e of [d.querySelector('.e-exp'), d.querySelector('.liso')]) e.hidden = true; caja0.hidden = false; dice.textContent = que === 'pad' ? 'Preparando el loop…' : que === 'copia' ? 'Juntando todo…' : 'Haciendo tu canción…'; no.onclick = () => d.close(); no.focus(); d.alCerrar = () => { corta = true; if (w) w.terminate(); };
      try {
        const n = limpio(P.nombre); let datos, nombre; if (que === 'copia') { datos = await copiaDelProyecto(); nombre = n + '.json'; } else { const r = await generar(que, w, x => { barra.style.width = Math.round(x * 100) + '%'; }); if (corta) return; if (que === 'mesa' || que === 'pad') { const x = await entregar(que, r); d.alCerrar = null; w.terminate(); d.close(); avisar(x.t, 8, x.boton, x.hace); return; } datos = r.blob; nombre = n + (que === 'mp3' ? '.mp3' : ' WAV.zip'); }
        if (corta) return; av.hidden = true; dice.textContent = '“' + nombre + '” está listo: pesa ' + peso(datos.size) + '.'; no.textContent = 'Cerrar'; si.hidden = false; si.focus();
        si.onclick = async () => { si.disabled = true; try { await puente.bajar(datos, nombre); dice.textContent = 'Listo, quedó en tus descargas como “' + nombre + '”.'; si.hidden = true; no.focus(); } catch (x) { dice.textContent = porque(x); } si.disabled = false; };
      } catch (_) { if (corta) return; av.hidden = true; no.textContent = 'Cerrar'; dice.textContent = 'No se pudo hacer el archivo. Cierra esta ventana y prueba de nuevo.'; }
    };
  }
  const peso = n => n < 1e6 ? Math.max(1, Math.round(n / 1e3)) + ' KB' : (n / 1e6).toFixed(n < 1e7 ? 1 : 0).replace('.', ',') + ' MB';
  const porque = x => ({ declined: 'No se guardó. Toca Guardar archivo si quieres intentarlo otra vez.', too_large: 'El archivo es demasiado grande para guardarlo aquí. Prueba en un computador.', rate_limited: 'Ya hay otra descarga esperando tu respuesta. Contéstala y prueba de nuevo.', host_unavailable: 'Desde aquí no se pueden guardar archivos. Abre la página en Chrome.' })[x && x.code] || 'No se pudo guardar aquí. Prueba abriendo la página en Chrome.';
  /* hace el sonido en otro hilo, varias veces más rápido que escucharlo */
  async function generar(que, w, avance) {
    await todoListo(); const sones = {}, bpm = P.bpm, sr = que === 'pad' || que === 'mesa' ? Motor.sr : 44100; for (const c of P.canales) if (!M.porId.has(c.son) && propios.has(c.son)) sones[llave(c)] = esLoop(c) ? await enTempo(c.son, llave(c), bpm) : propios.get(c.son).son;
    const oye = V.oye; V.oye = null; const p = paraElMotor(); V.oye = oye; p.pistas = que === 'pad' ? [] : p.pistas.filter(q => !q.mudo).map(q => ({ ...q, clips: q.clips.filter(k => !k.mudo) })).filter(q => q.clips.length);
    const usa = new Set(p.pistas.flatMap(q => q.clips.map(k => k.son))); for (const [x, q] of tomasDe()) { const y = grabadas.get(x.son); if (!y || !usa.has(y.son) || sones[y.son]) continue; const z = await prepararToma(x, y, y.hecha, null, { w }); sones[y.son] = { L: z.L, R: z.L, sr: z.sr }; }
    return pedir({ tipo: 'exportar', p, sr, formato: que === 'mp3' || que === 'pistas' ? que : 'wav', pat: que === 'pad' ? pat().id : null, sones, nombre: limpio(P.nombre), nombres: Object.fromEntries(P.patrones.map(q => [q.id, limpio(q.nombre)])) }, { w, avance });
  }
  async function entregar(que, r) {
    const n = limpio(P.nombre); if (que === 'mesa') { const t = await puente.aMesa(new File([r.blob], n + '.wav', { type: 'audio/wav' }), r.dura, P); if (!t) throw new Error('no entró'); return { t: '“' + P.nombre + '” ya está en tu música, lista para mezclar.', boton: 'Ir a la mesa', hace: () => puente.irADJ(t) }; }
    const q = pat(), k = await puente.aPad(new File([r.blob], limpio(P.nombre + ' ' + q.nombre) + '.wav', { type: 'audio/wav' }), { bpm: P.bpm, pulsos: q.pasos / 4, a: 0, b: r.dura }, P, q); if (k < 0) return { t: 'Tus 16 pads están ocupados. Quedó guardado en Sonidos.' }; return { t: 'El loop quedó en el pad ' + (k + 1) + ' y sigue el tempo de la mezcla.', boton: 'Ir a los pads', hace: () => puente.irADJ(null, true) };
  }

  /* ---------- una copia del proyecto, para respaldarlo o abrirlo en otro equipo ----------
     Lleva también los sonidos tuyos que use */
  /* nombre anterior de la app: así se siguen abriendo los proyectos ya guardados */ const TIPO = 'manos-al-aire/estudio', deTexto = t => { const b = atob(t), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  async function enTexto(f) { const u = new Uint8Array(await f.arrayBuffer()); let t = ''; for (let i = 0; i < u.length; i += 32768) t += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(t); }
  async function copiaDelProyecto() {
    const sonidos = []; for (const k of new Set(P.canales.map(c => c.son))) { const s = !M.porId.has(k) && puente.sonidos().find(x => x.clave === k); if (!s) continue; sonidos.push({ clave: k, nombre: s.nombre, archivo: s.archivo.name, tipo: s.archivo.type, fecha: s.archivo.lastModified, dur: s.dur, ritmo: s.ritmo, datos: await enTexto(s.archivo) }); }
    const tomas = []; for (const k of new Set(tomasDe().map(([x]) => x.son))) { const y = grabadas.get(k), f = y && y.blob || await Memoria.toma(k); if (f) tomas.push({ son: k, datos: await enTexto(f) }); }
    const { intacto, ...p } = copia(P); return new Blob([JSON.stringify({ tipo: TIPO, proyecto: p, sonidos, tomas })], { type: 'application/json' });
  }
  /* Lo que viene de un archivo se arma de nuevo pieza por pieza: solo pasa lo que el Estudio entiende */
  function revisar(x, sones) { // sones: las grabaciones de voz que venían en la copia, con su nombre nuevo y su largo
    const num = (v, a, b, d) => Number.isFinite(+v) && v !== null ? entre(+v, a, b) : d, txt = (v, n, d) => typeof v === 'string' && v.trim() ? v.trim().slice(0, n) : d, lista = (v, n) => Array.isArray(v) ? v.slice(0, n) : [], p = M.vacio(), ids = new Map(), esc = Object.keys(M.ESCALAS).includes(x.escala) ? x.escala : 'menor', gr = M.ESCALAS[esc].length;
    Object.assign(p, { nombre: txt(x.nombre, 40, 'Mi canción'), estilo: M.ESTILOS.some(e => e.id === x.estilo) ? x.estilo : 'house', bpm: Math.round(num(x.bpm, 50, 220, 120)), swing: num(x.swing, 0, 1, 0), raiz: Math.round(num(x.raiz, 0, 11, 9)), escala: esc, vol: num(x.vol, 0, 1, 0.85), prog: lista(x.prog, 8).map(g => Math.round(num(g, 0, gr - 1, 0))) }); if (!p.prog.length) p.prog = [0, 5, 2, 6].map(g => Math.min(g, gr - 1));
    for (const c of lista(x.canales, 200)) { if (!c || typeof c.son !== 'string') continue; const n = M.canal(c.son, { nombre: txt(c.nombre, 40, 'Sonido') }), a = c.ajustes || {}; for (const [k, lo, hi] of [['vol', 0, 1], ['pan', -1, 1], ['filtro', -1, 1], ['fuerza', 0, 1], ['eco', 0, 1], ['sala', 0, 1], ['bombeo', 0, 1]]) n[k] = num(c[k], lo, hi, n[k]); for (const k of ['mudo', 'solo']) n[k] = c[k] === true; if (c.bombo === true) n.bombo = true; for (const k of ['brillo', 'ataque', 'cola']) n.ajustes[k] = num(a[k], 0, 1, 0.5); n.ajustes.tono = Math.round(num(a.tono, -12, 12, 0)); if (c.son === 'voz') { n.ajustes.limpia = num(a.limpia, 0, 1, 0.5); n.ajustes.doble = num(a.doble, 0, 1, 0); n.ajustes.telefono = a.telefono === true; const af = num(a.afina, 0, 1, 0); if (af) n.ajustes.afina = AFINA.reduce((m, x) => Math.abs(x[1] - af) < Math.abs(m - af) ? x[1] : m, 1); } ids.set(c.id, n.id); p.canales.push(n); }
    for (const q of lista(x.patrones, 40)) { if (!q) continue; if (q.rol === 'voz') {
        const k = lista(q.canales, 1).map(id => ids.get(id)).find(k => p.canales.some(c => c.id === k && c.son === 'voz')); if (!k || p.patrones.some(o => o.canales.includes(k))) continue; const n = M.patron(txt(q.nombre, 24, 'Voz'), 'voz', Math.round(num(q.color, 0, 6, 0)), 16, [k], { [k]: [] }); if (q.mudo === true) n.mudo = true;
        n.tomas = lista(q.tomas, 300).map((z, i) => { const s = z && sones.get(z.son); if (!s) return null; const a = num(z.a, 0, s.dura - 0.05, 0), y = { id: M.nuevoId('g') + i, son: s.son, nombre: txt(z.nombre, 24, 'Toma ' + (i + 1)), t: num(z.t, -400, TOPE * 16, 0), a, b: num(z.b, a + 0.05, s.dura, s.dura), dura: s.dura, bpm: num(z.bpm, 50, 220, p.bpm), g: num(z.g, 0.01, 90, 1), r: num(z.r, 0, 0.016, 0), mudo: z.mudo === true }, tono = Math.round(num(z.tono, -12, 12, 0)), calce = Math.round(num(z.calce, -250, 250, 0)); if (tono) y.tono = tono; if (calce) y.calce = calce; const v = num(z.v, 0, 2, 1); if (v !== 1) y.v = v; return y; }).filter(Boolean); p.patrones.push(n); p.cancion[n.id] = []; continue; }
      const pasos = [16, 32, 64, 128].includes(q.pasos) ? q.pasos : 16, notas = {}, can = []; for (const id of lista(q.canales, 40)) { const k = ids.get(id); if (!k || can.includes(k) || p.canales.some(c => c.id === k && c.son === 'voz')) continue; can.push(k); notas[k] = lista((q.notas || {})[id], 3000).filter(n => n && Number.isFinite(n.t) && n.t >= 0 && n.t < pasos).map(n => { const y = { t: n.t, l: num(n.l, 0.25, pasos - n.t, 1), n: Math.round(num(n.n, 12, 108, 60)), v: num(n.v, 0.05, 1, 0.8) }, r = Math.round(num(n.r, 1, 8, 1)); if (r > 1) y.r = r; return y; }).sort((a, b) => a.t - b.t || a.n - b.n); }
      const golpes = can.every(k => M.esGolpe(p.canales.find(c => c.id === k))), rol = golpes ? (q.rol === 'extra' ? 'extra' : 'bateria') : ['bajo', 'acordes', 'melodia'].includes(q.rol) ? q.rol : 'melodia', n = M.patron(txt(q.nombre, 24, 'Patrón'), rol, Math.round(num(q.color, 0, 6, 0)), pasos, golpes ? can : can.slice(0, 1), notas); if (q.mudo === true) n.mudo = true; p.patrones.push(n); p.cancion[n.id] = lista((x.cancion || {})[q.id], TOPE).map(f => Number.isFinite(f) && f >= 0 ? Math.floor(f) % (pasos / 16) : -1); }
    p.secciones = lista(x.secciones, 60).filter(s => s && Number.isFinite(s.c)).map(s => ({ c: Math.round(entre(s.c, 0, TOPE)), n: txt(s.n, 24, 'Parte') })).sort((a, b) => a.c - b.c); p.canales = p.canales.filter(c => c.son !== 'voz' || p.patrones.some(q => q.canales.includes(c.id))); return p;
  }
  async function abrirCopia(f) {
    let x; try { x = JSON.parse(await f.text()); if (x.tipo !== TIPO || !x.proyecto || !Array.isArray(x.proyecto.patrones)) throw 0; } catch (_) { avisar('Ese archivo no es una copia de un proyecto del Estudio.', 6); return; }
    try {
      await puente.recuperado(); const cambio = new Map(); for (const s of Array.isArray(x.sonidos) ? x.sonidos.slice(0, 60) : []) { // los sonidos que faltan entran a tu biblioteca
        if (!s || typeof s.datos !== 'string' || typeof s.archivo !== 'string') continue; if (puente.sonidos().some(y => y.clave === s.clave)) continue; const u = deTexto(s.datos), r = s.ritmo, ritmo = r && [r.bpm, r.pulsos, r.a, r.b].every(Number.isFinite) && r.bpm > 20 && r.bpm < 400 && r.b > r.a ? { bpm: r.bpm, pulsos: r.pulsos, a: r.a, b: r.b } : undefined;
        const [n] = await puente.entrar([new File([u], s.archivo, { type: typeof s.tipo === 'string' ? s.tipo : '', lastModified: +s.fecha || 0 })], { mudo: true, como: 'sonido', seg: +s.dur || 1, ritmo, nombre: typeof s.nombre === 'string' ? s.nombre.slice(0, 60) : '' }); if (n && n.clave !== s.clave) cambio.set(s.clave, n.clave); }
      const p = x.proyecto; for (const c of Array.isArray(p.canales) ? p.canales : []) if (c && cambio.has(c.son)) c.son = cambio.get(c.son); for (const k of [...listos.keys()]) if (listos.get(k).falta) listos.delete(k);
      const sones = new Map(); for (const t of Array.isArray(x.tomas) ? x.tomas.slice(0, 100) : []) { if (!t || typeof t.datos !== 'string' || typeof t.son !== 'string') continue; const f = new File([deTexto(t.datos)], 'toma.wav', { type: 'audio/wav' }), w = await Voz.deWav(f).catch(() => null); if (!w || w.x.length < w.sr * 0.1) continue; const son = M.nuevoId('g') + Date.now().toString(36); await Memoria.guardarToma(son, f); sones.set(t.son, { son, dura: w.x.length / w.sr }); }
      await empezar(revisar(p, sones), true); P.intacto = false; refrescar(); avisar('“' + P.nombre + '” está abierta y quedó en Mis canciones.', 6);
    } catch (_) { avisar('No pude abrir esa copia: parece estar dañada.', 6); }
  }

  /* ---------- archivos tuyos ---------- */
  async function traer(l) {
    if (V.graba) { avisar('Primero termina de grabar.', 3); return; }
    const cop = l.find(f => /\.json$/i.test(f.name)); if (cop) return abrirCopia(cop); if (l.length === 1 && V.tab === 'patron' && esVoz(pat()) && !/\.zip$/i.test(l[0].name)) return traerVoz(l[0]); avisar('Abriendo…', 20); const r = await puente.entrar(l, { mudo: true }), son = r.filter(x => x.tipo === 'sonido'), can = r.filter(x => x.tipo !== 'sonido'); if (!r.length) { avisar('No encontré sonidos que pueda abrir ahí. Prueba con un MP3, WAV, M4A o ZIP.', 6); return; }
    for (const k in firmas) if (k === 'son') delete firmas[k]; if (!son.length) { avisar('“' + can[0].nombre + '” es una canción entera: quedó en tu música. Aquí puedes usar un pedazo.', 12, 'Cortar un pedazo', () => cortarDe(can[0])); refrescar(); return; }
    if (son.length > 4) { avisar(son.length + ' sonidos guardados. Están en la lista, en Tus sonidos.', 6); V.elige = V.elige || 'cambia'; refrescar(); return; } const c = V.elige === 'cambia' ? elegido() : null; if (c && M.esGolpe(c) && son.length === 1) { await puente.abrirSonido(son[0]); ponerSonido(c.id, son[0].clave, son[0].nombre); avisar('“' + son[0].nombre + '” quedó en esa fila.', 4); return; } for (const s of son) await usar(s);
  }
  /* Un pedazo de canción queda guardado como un sonido tuyo, con su ritmo, y desde ahí se usa como cualquier loop */
  async function deCorte(c) {
    const n = c.L.length, b = new ArrayBuffer(44 + n * 4), v = new DataView(b), t = (i, x) => { for (let k = 0; k < x.length; k++) v.setUint8(i + k, x.charCodeAt(k)); }; t(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); t(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, c.sr, true); v.setUint32(28, c.sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); t(36, 'data'); v.setUint32(40, n * 4, true); const s16 = new Int16Array(b, 44); for (let i = 0; i < n; i++) { s16[i * 2] = c.L[i]; s16[i * 2 + 1] = c.R[i]; }
    const [s] = await puente.entrar([new File([b], limpio(c.nombre) + '.wav', { type: 'audio/wav' })], { mudo: true, nuevo: true, como: 'sonido', seg: n / c.sr, nombre: c.nombre, color: c.color, ritmo: c.libre ? undefined : { bpm: c.bpm, pulsos: c.pulsos, a: c.antes / c.sr, b: (c.antes + c.dura) / c.sr } }); if (!s) throw new Error('no entró'); await usar(s);
  }
  function cortarDe(t) { if (V.toca) parar(); V.elige = ''; refrescar(); puente.cortar(t, { boton: 'Usar en mi canción', poner: deCorte }); }
  /* un golpe queda como una fila; un loop, como un patrón propio con su largo */
  async function usar(s) {
    try { await puente.abrirSonido(s); } catch (_) { avisar('No pude abrir “' + s.nombre + '”. Prueba con otro archivo.', 5); return; } const r = s.ritmo; if (!r) { agregarSonido(s.clave, s.nombre); avisar('“' + s.nombre + '” quedó como una fila. Toca los cuadros donde quieras que suene.', 6); return; }
    const k = [1, 2, 4, 8].find(x => x >= compasesDe(P.bpm, r)) || 8, c = M.canal(s.clave, { nombre: s.nombre, vol: 0.75 }), q = M.patron(nombreLibre(s.nombre.slice(0, 24)), 'extra', colorLibre(), k * 16, [c.id], { [c.id]: [] }), dura = compasesDe(P.bpm, r); for (let t = 0; t < k; t += dura) q.notas[c.id].push({ t: t * 16, l: 1, n: 60, v: 0.9 });
    const coros = P.secciones.filter(x => /coro/i.test(x.n)).map(x => [x.c, finDe(x)]); cambiar(() => { P.canales.push(c); P.patrones.push(q); const l = []; for (const [a, b] of coros) for (let i = 0; i < b; i++) { if (l[i] === undefined) l[i] = -1; if (i >= a) l[i] = 0; } P.cancion[q.id] = refasear(l, k); }); V.tab = 'patron'; elegirPatron(q.id); avisar('“' + s.nombre + '” ya va al tempo de tu canción' + (coros.length ? ' y suena en el coro.' : '. Píntalo abajo donde quieras.'), 7);
  }

  /* ---------- armar la pantalla ---------- */
  const PLANTILLA = `
  <div class="e-barra">
    <button class="e-play" id="e-play" title="Tocar o parar (barra espaciadora)"></button><div class="e-pos" id="e-pos" title="Compás y pulso">1.1</div>
    <div class="e-c"><span id="e-l1">Qué suena</span><div class="dos tres" id="e-modo" role="group" aria-labelledby="e-l1"><button data-v="patron" title="Solo el patrón que está arriba">Patrón</button><button data-v="todos" title="Todos los patrones a la vez, dando vueltas"><span class="e-nt">Todos juntos</span><span class="e-st">Juntos</span></button><button data-v="cancion" title="La canción de principio a fin">Canción</button></div></div>
    <div class="e-c e-ex"><label for="e-bpm">Tempo</label><div class="e-num"><button id="e-bmenos" aria-label="Más lento">−</button><input id="e-bpm" type="number" min="50" max="220" step="1" inputmode="numeric"><button id="e-bmas" aria-label="Más rápido">+</button></div></div>
    <div class="e-c e-ex"><span>Tono</span><div class="e-tono"><select id="e-raiz" aria-label="Nota que da el tono"></select><select id="e-escala" aria-label="Escala"></select></div></div>
    <div class="e-c e-ex"><label for="e-aco">Acordes</label><select id="e-aco"></select></div>
    <div class="e-c e-ex"><label for="e-swing" title="Atrasa un poco los golpes de entremedio">Swing</label><input type="range" id="e-swing" min="0" max="1" step="0.05"></div>
    <button class="e-luz" id="e-abre" aria-expanded="false" aria-label="Tempo, tono y acordes" title="Tempo, tono y acordes">${svg('ajusta')}</button>
    <button class="e-luz e-ex" id="e-metro" aria-pressed="false" title="Metrónomo: un clic en cada pulso" aria-label="Metrónomo">${svg('metro')}</button>
    <button class="e-luz e-ex" id="e-rec" aria-pressed="false" title="Graba en el patrón lo que tocas con el teclado">${svg('rec')}<span>Grabar teclas</span></button>
  </div>
  <div class="e-editor" id="e-editor">
    <div class="e-cab">
      <div class="dos e-tabs" id="e-tabs" role="group" aria-label="Qué se ve"><button data-v="patron">Patrón</button><button data-v="mezcla">Mezcla</button></div>
      <button class="e-color e-solo-pat" id="e-color" aria-label="Cambiar el color de este patrón" title="Cambiar color"></button><input class="e-nom e-solo-pat" id="e-nom" maxlength="24" aria-label="Nombre del patrón" title="Cambiar el nombre" autocomplete="off" spellcheck="false">
      <div class="e-gr e-solo-pat"><div class="dos" id="e-largo" role="group" aria-label="Cuánto dura el patrón" title="Cuánto dura el patrón"><button data-v="1">1</button><button data-v="2">2</button><button data-v="4">4</button><button data-v="8">8</button></div></div>
      <div class="e-gr e-solo-nota"><div class="dos" id="e-notas" role="group" aria-label="Qué pone cada toque"><button data-v="0">Nota</button><button data-v="1">Acorde</button></div></div>
      <label class="e-gr e-solo-voz"><span>Parte</span><select id="e-parte" aria-label="Parte de la canción que se ve y se graba"></select></label><div class="e-gr e-solo-voz"><div class="dos" id="e-oido" role="group" aria-label="Por dónde escuchas la canción"><button data-v="0" title="Lo mejor: el micrófono solo escucha tu voz">Audífonos</button><button data-v="1" title="El navegador intenta quitar la música que se cuela en el micrófono">Parlantes</button></div></div><button class="e-graba e-solo-voz" id="e-graba" title="Cuenta cuatro y graba encima de la canción"></button>
      <button class="e-idea e-solo-pat" id="e-idea" aria-label="Idea nueva" title="Cambia las notas por otras que calzan con tu canción">${svg('rayo')}<span>Idea nueva</span></button><button class="e-luz e-solo-pat" id="e-sel" aria-pressed="false" aria-label="Elegir varias" title="Elegir varias para moverlas, copiarlas o borrarlas juntas. También arrastrando con Mayúscula">${svg('elige')}<span>Elegir</span></button><button class="e-luz e-solo-pat" id="e-mas" aria-haspopup="menu" aria-label="Más opciones de este patrón" title="Más opciones">⋯</button>
      <div class="e-accion" id="e-accion" role="toolbar" aria-label="Qué hacer con lo elegido"><button class="e-luz" id="e-slisto" title="Volver al lápiz (Escape)">Listo</button><output id="e-scuantas"></output><button class="e-luz" id="e-scopia" aria-label="Copiar" title="Copiar (Ctrl+C)">${svg('copia')}<span>Copiar</span></button><button class="e-luz" id="e-spega" aria-label="Pegar" title="Pegar (Ctrl+V)">${svg('pega')}<span>Pegar</span></button><button class="e-luz" id="e-sdobla" aria-label="Duplicar" title="Repetir justo después (Ctrl+D)">${svg('dobla')}<span>Duplicar</span></button><button class="e-luz" id="e-sborra" aria-label="Borrar" title="Borrar (Suprimir)">${svg('borra')}<span>Borrar</span></button><button class="e-luz" id="e-smas" aria-haspopup="menu" aria-label="Más para lo elegido" title="Fuerza, octava y elegir todas">⋯</button></div>
      <div class="e-gr e-der" id="e-ventana" hidden><button class="e-luz" id="e-vant" aria-label="Compases anteriores">‹</button><output></output><button class="e-luz" id="e-vsig" aria-label="Compases siguientes">›</button></div>
    </div>
    <div class="e-lona" id="e-lona">
      <div class="e-pasos" id="e-pasos"><div class="e-filas" id="e-filas"></div><div class="e-cuadros"><canvas id="e-cp" tabindex="0" role="application" aria-label="Cuadros del patrón. Flechas para moverte, Enter para poner o sacar un golpe, más y menos para la fuerza, R para redoblar."></canvas><i class="e-aguja" id="e-ap"></i></div><div class="e-mas"><button class="e-txt" id="e-agrega">Agregar un sonido</button></div></div>
      <div class="e-piano" id="e-piano" hidden><canvas id="e-cn" tabindex="0" role="application" aria-label="Notas del patrón. Flechas para moverte, Enter para poner o sacar una nota, Mayúscula con flechas para alargarla, R para repetirla, C para cambiar el acorde."></canvas><i class="e-aguja" id="e-an"></i><div class="e-oct"><button id="e-osube" aria-label="Ver notas más agudas" title="Más agudas">▲</button><button id="e-obaja" aria-label="Ver notas más graves" title="Más graves">▼</button></div></div>
      <div class="e-pasos e-voces" id="e-voces" hidden><div class="e-filas" id="e-vfilas"></div><div class="e-cuadros"><canvas id="e-cv" tabindex="0" role="application" aria-label="Tomas de voz. Flechas arriba y abajo para elegir una, a los lados para moverla, con Mayúscula para moverla de a 10 milisegundos, Enter para escucharla, M para silenciarla, más y menos para su volumen, Suprimir para borrarla."></canvas><i class="e-aguja" id="e-av"></i></div><div class="e-vnada" id="e-vnada"></div><input type="file" id="e-varchivo" accept="audio/*,.m4a,.mp3,.wav,.aac,.ogg,.opus,.caf,.flac,.webm,video/mp4,video/quicktime" aria-label="Archivo con tu voz" hidden></div>
      <div class="e-cuenta" id="e-cuenta" aria-hidden="true" hidden></div><div class="e-mezcla" id="e-mezcla" hidden></div><p class="e-nada" id="e-nada" hidden>No hay patrones. Toca “Agregar patrón” para partir.</p>
    </div>
    <p class="e-pie" id="e-pie"></p>
  </div>
  <aside class="e-son" id="e-son" aria-label="Sonido elegido"></aside>
  <div class="e-cancion">
    <div class="e-cc"><h2>Canción</h2><output id="e-dura"></output><button id="e-voz1" title="Canta, rapea o habla encima de tu canción"><i class="e-punto"></i>Grabar voz</button><button id="e-nuevo" aria-haspopup="menu">Agregar<span> patrón</span></button><button id="e-armar" title="Ordena tus patrones en intro, estrofa, coro y final">Armar sola</button><button id="e-vaciar">Vaciar</button><button id="e-dobla" aria-expanded="true" aria-controls="e-cl"></button></div>
    <div class="e-cl" id="e-cl"><div class="e-esq"></div><div class="e-cr"><canvas id="e-regla" aria-hidden="true"></canvas><i class="e-aguja" id="e-ar"></i></div><div class="e-ch" id="e-ch"></div><div class="e-cs"><canvas id="e-cc" tabindex="0" role="application" aria-label="Orden de la canción. Flechas para moverte, Enter para poner o sacar un patrón, I para tocar desde ahí, N para nombrar, repetir o duplicar esa parte."></canvas><i class="e-aguja" id="e-ac"></i></div></div>
  </div>
  <div class="e-vistas" id="e-vistas" role="group" aria-label="Qué se ve"><button data-v="patron">Patrón</button><button data-v="sonido">Sonido</button><button data-v="mezcla">Mezcla</button><button data-v="cancion">Canción</button></div>
  <div class="e-aviso" id="e-aviso" role="status" hidden></div><div class="oculto" id="e-voz" aria-live="polite"></div><input type="file" id="e-archivo" accept="audio/*,.mp3,.wav,.m4a,.ogg,.flac,.aac,.opus,.zip" multiple hidden><input type="file" id="e-copia" accept=".json,application/json" hidden>`;
  function irAVista(v) { V.vista = v; if (v === 'mezcla') V.tab = 'mezcla'; else if (v === 'patron') V.tab = 'patron'; marcar('#e-vistas', v); raiz.dataset.v = v; if (v === 'patron') V.centrar = true; refrescar(); }

  function armar() {
    raiz.className = 'est'; raiz.innerHTML = PLANTILLA; const tocaEn = (s, f) => { $(s).onclick = f; }, elige = (s, f) => { $(s).onclick = e => { const b = e.target.closest('[data-v]'); if (b) f(b.dataset.v); }; };
    M.NOMBRES.forEach((n, i) => $('#e-raiz').append(h('option', { value: i }, n))); Object.keys(M.ESCALAS).forEach(n => $('#e-escala').append(h('option', { value: n }, n)));
    tocaEn('#e-play', alternar); elige('#e-modo', elegirModo); const tempo = v => cambiar(() => { P.bpm = entre(Math.round(v) || P.bpm, 50, 220); }, 'bpm'); $('#e-bpm').onchange = e => { tempo(+e.target.value); e.target.value = P.bpm; }; $('#e-bpm').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); }; tocaEn('#e-bmenos', () => tempo(P.bpm - 1)); tocaEn('#e-bmas', () => tempo(P.bpm + 1));
    for (const [s, d] of [['#e-bmenos', -1], ['#e-bmas', 1]]) { let t = 0; const para = () => clearTimeout(t); $(s).onpointerdown = () => { let ms = 420; const rep = () => { tempo(P.bpm + d); ms = Math.max(45, ms * 0.72); t = setTimeout(rep, ms); }; t = setTimeout(rep, ms); }; $(s).onpointerup = $(s).onpointerleave = $(s).onpointercancel = para; }
    $('#e-raiz').onchange = e => { cambiar(() => M.cambiarTono(P, +e.target.value, P.escala)); V.centrar = true; }; $('#e-escala').onchange = e => { const v = e.target.value; cambiar(() => { const a = M.ESCALAS[P.escala].length, b = M.ESCALAS[v].length; M.cambiarTono(P, P.raiz, v); if (a !== b) P.prog = P.prog.map(g => Math.min(g, b - 1)); }); V.centrar = true; }; $('#e-aco').onchange = e => { const k = +e.target.value; if (k >= 0) cambiar(() => M.cambiarAcordes(P, M.PROGRESIONES[k][1])); V.centrar = true; };
    $('#e-swing').oninput = e => cambiar(() => { P.swing = +e.target.value; }, 'swing'); tocaEn('#e-metro', () => { V.metro = !V.metro; sincronizar(); refrescar(); }); tocaEn('#e-rec', grabarTeclas);
    elige('#e-tabs', v => { V.tab = v; V.vista = v; marcar('#e-vistas', v); refrescar(); }); tocaEn('#e-color', () => cambiar(() => { const q = pat(); q.color = (q.color + 1) % 7; })); $('#e-nom').onchange = e => { const v = e.target.value.trim(); if (v) cambiar(() => { pat().nombre = v; }); else e.target.value = pat().nombre; }; $('#e-nom').onkeydown = e => { if (e.key === 'Enter' || e.key === 'Escape') { if (e.key === 'Escape') e.target.value = pat().nombre; e.target.blur(); } };
    elige('#e-largo', v => largoDe(+v)); elige('#e-notas', v => { V.acorde = v === '1'; refrescar(); }); tocaEn('#e-idea', ideaNueva); tocaEn('#e-sel', () => { elegirVarias(true); alPintar(() => $('#e-slisto').focus({ preventScroll: true })); }); tocaEn('#e-slisto', () => { elegirVarias(false); alPintar(() => $('#e-sel').focus({ preventScroll: true })); }); tocaEn('#e-scopia', () => copiarSel()); tocaEn('#e-spega', pegarSel); tocaEn('#e-sdobla', doblarSel); tocaEn('#e-sborra', borrarSel); tocaEn('#e-smas', e => { const r = e.currentTarget.getBoundingClientRect(); menuSel(r.left, r.bottom + 4); }); tocaEn('#e-mas', e => { const r = e.currentTarget.getBoundingClientRect(); menuPatron(V.pat, r.left, r.bottom + 4); }); const pasa = d => { V.sigue = false; V.de = entre(X.de / 16 + d * X.n / 16, 0, pat().pasos / 16 - 1); refrescar(); }; tocaEn('#e-vant', () => pasa(-1)); tocaEn('#e-vsig', () => pasa(1));
    tocaEn('#e-agrega', () => { V.elige = 'nuevo'; if (angosta.matches) irAVista('sonido'); refrescar(); }); tocaEn('#e-osube', () => correrPiano(-(V.todas ? 6 : 4))); tocaEn('#e-obaja', () => correrPiano(V.todas ? 6 : 4)); $('#e-cn').addEventListener('wheel', e => { if (e.ctrlKey || !e.deltaY) return; e.preventDefault(); correrPiano(Math.sign(e.deltaY) * (Math.abs(e.deltaY) > 60 ? 2 : 1)); }, { passive: false });
    $('#e-varchivo').onchange = e => { const f = e.target.files[0]; e.target.value = ''; traerVoz(f); }; tocaEn('#e-voz1', irAVoz); tocaEn('#e-graba', () => V.graba ? pararGrabacion() : grabar()); $('#e-parte').onchange = e => { const v = e.target.value; V.parte = isNaN(+v) ? v : +v; if (typeof V.parte === 'number') ponerInicio(V.parte); refrescar(); }; elige('#e-oido', v => { V.parlantes = v === '1'; puente.recordar({ estParlantes: V.parlantes }); refrescar(); });
    tocaEn('#e-nuevo', e => { const r = e.currentTarget.getBoundingClientRect(); menu(r.left, r.bottom + 4, [...['bateria', 'bajo', 'acordes', 'melodia', 'voz', 'extra'].map(k => [PAPELES[k], () => nuevoPatron(k)]), '-', ['Pedazo de una canción', () => cortarDe()]]); }); tocaEn('#e-armar', armarSola); tocaEn('#e-abre', () => { const si = $('.e-barra').classList.toggle('abierta'); $('#e-abre').setAttribute('aria-expanded', si); }); tocaEn('#e-dobla', () => { V.baja = !V.baja; puente.recordar({ estBaja: V.baja }); V.centrar = true; refrescar(); }); tocaEn('#e-vaciar', () => { if (!M.compases(P)) return; cambiar(() => { for (const k in P.cancion) P.cancion[k] = []; P.secciones = []; }); V.inicio = 0; V.ciclo = null; if (V.toca && V.modo === 'cancion') parar(); sincronizar(); avisar('La canción quedó vacía. Tus patrones siguen ahí.', 5, 'Deshacer', () => deshacer(true)); });
    elige('#e-vistas', irAVista); marcar('#e-vistas', V.vista); $('#e-regla').onclick = enRegla; $('#e-regla').oncontextmenu = e => { e.preventDefault(); menuParte(entre(Math.floor(enLienzo($('#e-regla'), e)[0] / Y.cw), 0, Y.n - 1), e.clientX, e.clientY); }; $('#e-archivo').onchange = e => { const l = [...e.target.files]; e.target.value = ''; if (l.length) traer(l); }; $('#e-copia').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const d = $('#e-mias'); if (d) d.close(); abrirCopia(f); };
    oirLienzo($('#e-cp'), bajaPasos, muevePasos, menuPaso); oirLienzo($('#e-cn'), bajaPiano, muevePiano, menuNota); oirLienzo($('#e-cc'), bajaCancion, mueveCancion, menuCancion); oirLienzo($('#e-cv'), bajaVoz, mueveVoz, menuVoz); $('#e-cv').onkeydown = e => flechas(e, 'voz'); for (const s of ['#e-cp', '#e-cn', '#e-cc', '#e-cv', '#e-regla']) $(s).addEventListener('pointermove', puntero); $('#e-cp').onkeydown = e => flechas(e, 'pasos'); $('#e-cn').onkeydown = e => flechas(e, 'piano'); $('#e-cc').onkeydown = e => flechas(e, 'cancion');
    for (const s of ['#e-cp', '#e-cn', '#e-cc', '#e-cv']) { $(s).addEventListener('focus', () => { if ($(s).matches(':focus-visible') && !gesto) { V.cual = { '#e-cp': 'pasos', '#e-cn': 'piano', '#e-cc': 'cancion', '#e-cv': 'voz' }[s]; if (s === '#e-cp') V.cur.f = Math.max(0, (pat() || { canales: [] }).canales.indexOf(V.canal)); refrescar(); } }); $(s).addEventListener('blur', () => { V.cual = ''; refrescar(); }); }
    puente.nombre.onchange = e => { const v = e.target.value.trim(); if (v) cambiar(() => { P.nombre = v; }); else e.target.value = P.nombre; }; puente.nombre.onkeydown = e => { if (e.key === 'Enter') e.target.blur(); }; puente.atras.onclick = () => deshacer(true); puente.delante.onclick = () => deshacer(false); puente.mias.onclick = misCanciones; puente.exportar.onclick = ventanaExportar;
    addEventListener('keydown', tecla); addEventListener('keyup', e => { if (e.code === 'Space' && frena) { frena = false; e.preventDefault(); } if (sonando.has(e.code)) soltarNota(e.code); }); addEventListener('pointerdown', () => { conTeclado = false; }, true); addEventListener('blur', cerrarNotas); const ve = new ResizeObserver(() => { if (V.vista !== 'mezcla') V.centrar = V.centrar || !X.nf; refrescar(); }); ve.observe(raiz); ve.observe($('#e-lona')); ve.observe($('#e-cl')); document.addEventListener('visibilitychange', () => { if (document.hidden && tGuardar) guardarYa(); }); addEventListener('pagehide', () => { if (tGuardar) guardarYa(); }); angosta.addEventListener('change', () => { for (const k in firmas) delete firmas[k]; if (!angosta.matches && V.vista !== 'mezcla') V.tab = 'patron'; refrescar(); });
    Promise.all(['650 14px Archivo', '800 13px Archivo', '500 12px "Chivo Mono"'].map(f => document.fonts.load(f))).catch(() => {}).then(refrescar);
  }

  /* las grabaciones que ya no usa ninguna canción se borran solas, dos días después */
  async function limpiarTomas(l) { const usadas = new Set(l.flatMap(p => (p.patrones || []).flatMap(q => (q.tomas || []).map(x => x.son)))), viejas = (await Memoria.tomas()).filter(t => !usadas.has(t.id) && Date.now() - t.fecha > 1728e5).map(t => t.id); if (viejas.length) Memoria.quitarTomas(viejas); }
  async function abrir() {
    abierto = true; if (!raiz.firstChild) { V.baja = puente.baja(); V.parlantes = !!puente.memo('estParlantes'); V.encima = !!puente.memo('estEncima'); V.mic = puente.memo('estMic') || ''; armar(); } raiz.hidden = false; conectar().catch(() => {}); if (P) { refrescar(); decirPos(); return; } const l = await Memoria.proyectos(); nombres = l.map(p => p.nombre); const p = l.find(x => x.id === puente.ultimo()) || l[0]; if (P || !abierto) return; limpiarTomas(l); if (!p) { elegirEstilo(true); return; } const v = puente.memo('estVoz'); await empezar(p); if (v && v.p === p.id && Date.now() - v.t < 180000 && P === p) { puente.recordar({ estVoz: null }); irAVoz(); avisar('Toca Grabar para seguir. Si el navegador pregunta por el micrófono, permítelo.', 10); }
  }
  let tSobre = 0; const sobre = (si = true) => { raiz.classList.toggle('e-sobre', si); clearTimeout(tSobre); if (si) tSobre = setTimeout(() => sobre(false), 300); }; // hay un archivo en el aire
  function cerrar() { if (!abierto) return; if (V.graba || V.toca) parar(); cerrarMenu(); abierto = false; raiz.hidden = true; if (tGuardar) guardarYa(); if (orden) orden({ o: 'callar' }); }

  return { sel, preparar(o) { puente = o; raiz = o.raiz; }, abrir, cerrar, traer, sobre, avisar, refrescar, empezar, elegirEstilo, V, X, Y, va, get abierto() { return abierto; }, get P() { return P; }, ahora, tocar, parar, cambiar, deshacer, R, grabadas, paraElMotor, trabajador, generar, copiaDelProyecto, grabar, pararGrabacion, irAVoz, tomaDe, get gesto() { return gesto; } };
})();
