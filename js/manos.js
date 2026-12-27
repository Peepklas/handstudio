/* manos.js: prende la cámara, sigue las dos manos y entiende los gestos.
   Gestos, sacados de mirar sesiones de DJ de verdad:
   - pulgar + índice juntos (o mano cerrada): tomar una perilla, un volumen o un disco
   - girar la muñeca con la perilla tomada: girarla
   - índice que baja y sube, como tocando una pantalla: tocar un botón o un pad
   - mano abierta sobre la mesa: cerrar la música de a poco; al bajarla, cae */
const Manos = (() => {
  'use strict';
  const cfg = { espejo: true, alcance: 1.3, pellizco: 0.5, suave: 0.45, anterior: false, liviana: false, camara: '', cal: null };
  const entre = (v, a, b) => Math.min(b, Math.max(a, v));
  const oyentes = {}; const avisar = (n, d) => (oyentes[n] || []).forEach(f => f(d));

  /* Filtro "1 euro": quieto cuando la mano está quieta, rápido cuando se mueve. dx es la velocidad:
     sube rápido al partir y baja más rápido todavía al frenar, para que adelantar la mano no la pase de largo. */
  class Euro {
    constructor(min, beta) { this.min = min; this.beta = beta; this.t = -1; this.x = 0; this.dx = 0; }
    paso(x, t) {
      const dt = t - this.t; if (this.t < 0 || dt > 1.2 || dt <= 0) { this.t = t; this.x = x; this.dx = 0; return x; }
      this.t = t; const a = f => 1 / (1 + 1 / (2 * Math.PI * f * dt)), v = (x - this.x) / dt; this.dx += a(Math.abs(v) < Math.abs(this.dx) || v * this.dx < 0 ? 30 : 6) * (v - this.dx);
      this.x += a(this.min + this.beta * Math.abs(this.dx)) * (x - this.x); return this.x;
    }
  }

  const ranura = i => ({ i, id: 'mano' + i, viva: false, visto: -1, x: 0, y: 0, vx: 0, vy: 0, giro: 0, agarra: false, toque: false, cambio: 0, abierta: 0, apunta: 0, q: null, dib: null, r: 1, fx: new Euro(2.2, 0.02), fy: new Euro(2.2, 0.02), fr: new Euro(9, 0.8), fg: new Euro(3, 0.7), ext: [],
    ofx: 0, ofy: 0,               // de la palma al punto que manda
    rAlto: 1, rBajo: 0, rTope: 1, // qué tan abierta estaba la pinza hace un momento, lo más cerrada mientras aprieta y lo más abierta desde que soltó
    tAbre: 0, inicio: 0,          // cuándo empezó a cerrarse, y cuándo empezó el gesto que terminó en un toque
    lar: [], armado: true, tNace: 0, tSuelta: -9, cerrando: false, arrastre: false, rPiso: 1,
    toca: false, rapido: false, rigido: false }); // los pone la mesa: abajo hay algo que se toca; se puede repetir rápido; tiene tomada una perilla
  const ran = [ranura(0), ranura(1)];

  let video = null, flujo = null, ojo = null, estado = 'apagada', ciclo = 0, msDet = 0, fps = 0, fpsCam = 0, ultimoCuadro = 0, ultimaToma = 0, sinManos = 0;
  let aEscena = (x, y) => [x * 1000, y * 1000];
  const fijar = (e, d) => { estado = e; avisar('estado', { estado: e, ...d }); };

  /* ---------- cuándo cuenta como pinza ----------
     Sin ajuste se usan medidas de una mano típica. Con el ajuste (abrir la mano y juntar
     los dedos frente a la cámara) los límites salen de la mano de cada persona. */
  function umbrales() {
    const c = cfg.cal;
    if (c && c.abierto - c.cerrado > 0.2) { const span = c.abierto - c.cerrado, entra = c.cerrado + span * (0.16 + 0.26 * cfg.pellizco); return { entra, sale: entra + Math.max(0.09, span * 0.2), abierto: c.abierto }; }
    const entra = 0.17 + 0.2 * cfg.pellizco; return { entra, sale: entra + 0.13, abierto: entra + 0.55 };
  }
  let calibrando = null; // { fase: 'abierta' | 'pinza', muestras: [] } mientras se ajusta

  /* ---------- medidas de una mano ---------- */
  function medir(m, av) {
    const p = m.p, w = m.w, q = new Float32Array(42);
    for (let k = 0; k < 21; k++) { q[k * 2] = (cfg.espejo ? 1 - p[k * 3] : p[k * 3]) * av; q[k * 2 + 1] = p[k * 3 + 1]; }
    const d = (i, j) => Math.hypot(q[i * 2] - q[j * 2], q[i * 2 + 1] - q[j * 2 + 1]);
    const d3 = (i, j) => Math.hypot(w[i * 3] - w[j * 3], w[i * 3 + 1] - w[j * 3 + 1], w[i * 3 + 2] - w[j * 3 + 2]);
    const ext = (a, b, c, e) => d3(a, e) / (d3(a, b) + d3(b, c) + d3(c, e) + 1e-6);
    const palma = Math.max(d(0, 5), d(0, 17), d(5, 17) * 1.5, 1e-4), e1 = ext(5, 6, 7, 8), e2 = ext(9, 10, 11, 12), e3 = ext(13, 14, 15, 16), e4 = ext(17, 18, 19, 20);
    return {
      q, palma, r: d(4, 8) / palma, r3: d3(4, 8) / (d3(0, 9) + 1e-6), e1,
      cerrada: (e1 + e2 + e3 + e4) / 4 < 0.55,
      apunta: e1 > 0.86 && e2 < 0.83 && e3 < 0.84 && e4 < 0.85,
      dobla: e2 < 0.86 && e3 < 0.86,
      abierta: Math.min(e1, e2, e3, e4) > 0.84 && d(4, 8) / palma > 0.5,
      giro: Math.atan2(q[35] - q[11], q[34] - q[10]),
      bx: (q[10] + q[18] + q[26] + q[34]) / 4, by: (q[11] + q[19] + q[27] + q[35]) / 4, // los nudillos: casi no se mueven al cerrar los dedos
      li: largo(q, palma, 5, 8), lm: largo(q, palma, 9, 12),
      cx: (q[0] + q[10] + q[34]) / 3, cy: (q[1] + q[11] + q[35]) / 3
    };
  }

  /* cuánto sobresale un dedo en la dirección de la mano, medido en palmas. Baja cuando el dedo se dobla o apunta a la cámara */
  function largo(q, palma, nudillo, punta) { const ux = q[18] - q[0], uy = q[19] - q[1], n = Math.hypot(ux, uy) + 1e-6; return ((q[punta * 2] - q[nudillo * 2]) * ux + (q[punta * 2 + 1] - q[nudillo * 2 + 1]) * uy) / n / palma; }

  function recibir(manos, t, av) {
    let l = manos.map(m => medir(m, av));
    if (l.length === 2 && Math.hypot(l[0].cx - l[1].cx, l[0].cy - l[1].cy) < 0.35 * Math.max(l[0].palma, l[1].palma)) l = [l[0]]; // la misma mano vista dos veces
    // cada mano conserva su lugar aunque se crucen o se pierda un cuadro
    const libres = ran.slice(), pares = [];
    l.forEach(f => ran.forEach(s => { if (s.viva) pares.push([Math.hypot(f.cx - s.cx, f.cy - s.cy), f, s]); }));
    pares.sort((a, b) => a[0] - b[0]);
    const hechas = new Set();
    for (const [d, f, s] of pares) { if (hechas.has(f) || !libres.includes(s) || d > 0.55) continue; hechas.add(f); libres.splice(libres.indexOf(s), 1); actualizar(s, f, t); }
    for (const f of l) { if (hechas.has(f)) continue; const s = libres.find(x => !x.viva) || libres[0]; if (!s) continue; libres.splice(libres.indexOf(s), 1); if (s.viva) perder(s); nacer(s); actualizar(s, f, t); }
    const plazo = Math.max(0.3, 2.6 / Math.max(1.2, fps || 30)); for (const s of libres) if (s.viva && t - s.visto > plazo) perder(s); // en equipos lentos se espera más
    sinManos = l.length ? 0 : sinManos || t;
    avisar('cuadro', { n: l.length, t, palma: l.length ? Math.max(...l.map(f => f.palma)) : 0 });
  }
  function nacer(s) { Object.assign(s, { viva: true, agarra: false, toque: false, abierta: 0, apunta: 0, ext: [], lar: [], armado: true, nueva: true, rAlto: 0.6, rBajo: 0, rTope: 1, rFirme: 1, tFirme: 0, tSuelta: -9, cerrando: false, arrastre: false, toca: false, rapido: false, rigido: false, tNace: 0 }); ['fx', 'fy', 'fr', 'fg'].forEach(k => { s[k].t = -1; }); }
  function perder(s) { if (s.agarra) { s.agarra = false; avisar('soltar', s); } s.viva = false; avisar('perder', s); }

  function actualizar(s, f, t) {
    const dt = s.nueva ? 0.033 : entre(t - s.visto, 0.004, 0.2); s.visto = t; s.cx = f.cx; s.cy = f.cy; s.palma = f.palma; s.q = f.q; s.rCrudo = f.r; if (s.nueva) s.tNace = s.tAbre = t;
    if (calibrando) calibrando.muestras.push({ r: f.r, e: (f.abierta ? 1 : 0), t });
    s.apunta += ((f.apunta ? 1 : 0) - s.apunta) * 0.35; s.abierta += ((f.abierta ? 1 : 0) - s.abierta) * 0.3;

    // la pinza se mide contra el tamaño de la palma, así no importa la distancia a la cámara
    const r = s.r = s.fr.paso(f.r, t), { entra, sale } = umbrales();
    s.rAlto = r >= s.rAlto ? r : s.rAlto + (r - s.rAlto) * (1 - Math.exp(-dt / 0.8)); if (r > s.rAlto * 0.9) s.tAbre = t;
    // el dedo índice: cuánto bajó respecto de lo más estirado que estuvo hace un instante
    s.ext.push([t, f.e1]); while (t - s.ext[0][0] > 0.26) s.ext.shift(); s.lar.push([t, f.li, f.lm]); while (t - s.lar[0][0] > 0.3) s.lar.shift();
    let pico = s.lar[0]; for (const x of s.lar) if (x[1] >= pico[1]) pico = x; const baja = pico[1] - f.li, bajaM = Math.max(...s.lar.map(x => x[2])) - f.lm, extMax = Math.max(...s.ext.map(e => e[1]));

    /* El punto que manda va anclado a los nudillos. Mientras los dedos se cierran o el índice baja, la
       distancia a los nudillos se congela: el gesto de tocar no mueve la puntería. */
    const cierra = !s.agarra && r < s.rAlto * 0.9 && t - s.tAbre < 0.6, abre = s.agarra ? r > s.rBajo + 0.06 : t - s.tSuelta < 0.18; s.cerrando = cierra || (s.toca && baja > 0.09);
    const mx = (f.q[8] + f.q[16]) / 2, my = (f.q[9] + f.q[17]) / 2, a = s.agarra && !s.toque ? 0 : s.apunta, ofx = mx + (f.q[16] - mx) * a - f.bx, ofy = my + (f.q[17] - my) * a - f.by;
    if (s.agarra && r < s.rFirme - 0.015) { s.rFirme = r; s.tFirme = t; } // los dedos se siguen juntando: todavía no cuenta como movimiento
    if (s.nueva) { s.ofx = ofx; s.ofy = ofy; }
    else if (s.agarra) { if (!s.toca && !abre && t - s.tFirme > 0.08) { const k = s.rigido ? 0.5 : 1; s.ofx += (ofx - s.pox) * k; s.ofy += (ofy - s.poy) * k; } } // con algo tomado solo cuenta cuánto se movió, para que no salte. En una perilla, la mitad: así girar la muñeca no se confunde con subir o bajar la mano
    else if (!s.cerrando && !abre) { const k = 1 - Math.exp(-dt / 0.1); s.ofx += (ofx - s.ofx) * k; s.ofy += (ofy - s.ofy) * k; }
    s.pox = ofx; s.poy = ofy;
    const [X, Y] = aEscena(f.bx + s.ofx, f.by + s.ofy), ks = 3.6 - 3 * cfg.suave; s.fx.min = s.fy.min = ks; s.x = s.fx.paso(X, t); s.y = s.fy.paso(Y, t);
    if (s.nueva) { s.vx = s.x; s.vy = s.y; s.nueva = false; s.g0 = f.giro; s.giro = 0; }
    let dg = f.giro - s.g0; while (dg > Math.PI) dg -= 2 * Math.PI; while (dg < -Math.PI) dg += 2 * Math.PI; s.g0 = f.giro; s.gAc = (s.gAc || 0) + dg; s.giro = s.fg.paso(s.gAc, t);

    if (calibrando) { s.t = t; if (s.agarra) { s.agarra = false; avisar('soltar', s); } return; } // mientras se ajusta no se toma nada
    let agarra = s.agarra, toque = s.toque, claro = false;
    if (!s.agarra) {
      s.rTope = Math.max(s.rTope, r); if (!s.armado && (baja < 0.06 || t - s.tSuelta > 0.5)) { s.armado = true; s.lar = [[t, f.li, f.lm]]; }
      if (s.arrastre) { s.rPiso = Math.min(s.rPiso, r); if (r > s.rPiso + 0.05) { s.arrastre = false; s.rTope = r; } } // el índice ya tocó y los dedos se siguen juntando: es el mismo gesto, no otro
      const juntos = f.r3 < 0.64, nueva = !s.arrastre && ((s.rTope > entra && s.armado) || r < s.rTope - 0.08); // tras un toque rápido basta con abrir un poco y volver a cerrar
      const quieta = Math.hypot(s.fx.dx, s.fy.dx) < 360 && t - s.tNace > 0.25 && t - s.tSuelta > 0.1, m = s.toca === 'pad' ? 0.2 : 0.27; // un botón de play pide un gesto más claro que un pad
      if (((r < entra && juntos) || f.cerrada) && nueva) { agarra = true; toque = false; claro = r < entra * 0.75; s.inicio = s.tAbre; }
      else if (s.rapido && juntos && nueva && s.fr.dx < -1.7 && r < entra + 0.1) { agarra = claro = true; toque = false; s.inicio = s.tAbre; } // viene cerrándose rápido: no hace falta esperar a que se junten
      else if (s.toca && s.armado && quieta && ((baja > m && baja - bajaM * 0.5 > m * 0.55) || (s.toca === 'pad' && baja > 0.38 && bajaM > 0.32))) { agarra = toque = claro = true; s.inicio = pico[0]; } // el índice (o la mano entera) baja de golpe
      else if (s.apunta > 0.35 && f.dobla && f.e1 < extMax - 0.085) { agarra = toque = claro = true; s.inicio = pico[0]; }
    } else {
      s.rBajo = Math.min(s.rBajo, r);
      if (s.toque && r < entra && f.r3 < 0.64) s.toque = false; // el toque terminó en pinza: es el mismo gesto, y dura hasta que abra los dedos
      if (s.toque) { s.fondo = Math.min(s.fondo, f.li); s.extFondo = Math.min(s.extFondo, f.e1); if (f.li > s.fondo + 0.1 || f.e1 > s.extFondo + 0.06 || t - s.desdeT > 0.26) agarra = false; }
      else if (!f.cerrada && (r > sale || (s.rapido && r > s.rBajo + 0.11 && t - s.desdeT > 0.05))) { agarra = false; claro = s.rapido; }
    }
    if (agarra !== s.agarra) {
      claro = claro || (!agarra && r > sale * 1.25); s.cambio++; // un solo cuadro raro no basta, salvo que el cambio sea muy claro
      if (claro || s.cambio >= 2) {
        s.agarra = agarra; s.cambio = 0; if (agarra) { s.toque = toque; s.desdeT = s.tFirme = t; s.rFirme = r; s.extFondo = f.e1; s.fondo = f.li; s.rBajo = r; s.armado = false; } else { s.arrastre = s.toque && r < s.rAlto * 0.9; s.rPiso = r; s.toque = false; s.tSuelta = t; s.rTope = r; }
        avisar(agarra ? 'apretar' : 'soltar', s);
      }
    } else s.cambio = 0;
    s.t = t;
  }

  /* ---------- cámara ---------- */
  async function encender() {
    if (estado !== 'apagada' && estado !== 'error') return; fijar('pidiendo');
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw Object.assign(new Error(), { name: 'SinCamara' });
      const v = { width: { ideal: 800 }, height: { ideal: 450 }, aspectRatio: { ideal: 16 / 9 }, frameRate: { ideal: 60 }, resizeMode: { ideal: 'none' } }; /* chica y rápida: así la cámara no tiene que comprimir */ if (cfg.camara) v.deviceId = { exact: cfg.camara }; else v.facingMode = 'user';
      try { flujo = await navigator.mediaDevices.getUserMedia({ video: v }); }
      catch (e) { if (e.name === 'OverconstrainedError' || e.name === 'NotFoundError') { cfg.camara = ''; flujo = await navigator.mediaDevices.getUserMedia({ video: true }); } else throw e; }
      video = video || document.createElement('video'); video.muted = true; video.playsInline = true; video.srcObject = flujo; await video.play();
      flujo.getVideoTracks()[0].addEventListener('ended', () => apagar());
      const c = ++ciclo; fijar('bajando', { p: 0 });
      if (!ojo) ojo = await abrirOjo(); if (c !== ciclo) return;
      fijar('lista'); mirar(c);
    } catch (e) { soltarCamara(); fijar('error', { nombre: e && e.name, mensaje: e && e.message }); }
  }
  function soltarCamara() { if (flujo) flujo.getTracks().forEach(t => t.stop()); flujo = null; if (video) video.srcObject = null; ran.forEach(s => s.viva && perder(s)); }
  function apagar() { ciclo++; soltarCamara(); fijar('apagada'); }
  async function reiniciar(conOjo) { const activa = estado === 'lista'; if (conOjo && ojo) { ojo.cerrar(); ojo = null; } if (activa) { apagar(); await encender(); } }

  const BASE = () => new URL('./', location.href).href;
  async function abrirOjo() {
    const avance = p => fijar(p >= 1 ? 'preparando' : 'bajando', { p });
    if (!cfg.anterior) { try { return await ojoRapido(BASE(), avance); } catch (e) { console.warn('Detector rápido: ' + (e && e.message || e)); } }
    return ojoAnterior(BASE(), avance);
  }

  /* ---------- detector rápido ----------
     Dos ayudantes en paralelo. Cada mano la sigue uno, así las dos avanzan al mismo tiempo; el que
     queda libre busca manos nuevas en la imagen entera, sin hacer esperar al otro. */
  async function bajar(url, suma) {
    const r = await fetch(url); if (!r.ok) throw new Error('no se pudo bajar ' + url + ' (' + r.status + ')'); if (!r.body) { const b = new Uint8Array(await r.arrayBuffer()); suma(b.length); return b; }
    const l = r.body.getReader(), partes = []; let n = 0; for (;;) { const { done, value } = await l.read(); if (done) break; partes.push(value); n += value.length; suma(value.length); } const t = new Uint8Array(n); let q = 0; for (const x of partes) { t.set(x, q); q += x.length; } return t;
  }
  async function ojoRapido(base, avance) {
    if (!self.WebAssembly || !self.Worker) throw new Error('este navegador no alcanza'); const PESO = 9571353; let n = 0; const suma = k => { n += k; avance(Math.min(1, n / PESO)); }; avance(0);
    const [motor, palma, mano] = await Promise.all(['tflite.wasm', 'palma.txt', 'mano.txt'].map(f => bajar(base + 'lib/' + f, suma))); avance(1);
    let modulo = null; try { modulo = await WebAssembly.compile(motor); } catch (_) { /* que lo compile cada ayudante */ }
    const ay = []; const cerrar = () => ay.forEach(a => a.w.terminate());
    try {
      await Promise.all([0, 1].map(i => new Promise((si, no) => {
        const w = new Worker('js/ojo.js'), a = ay[i] = { w, libre: true, ms: 0 }; let pide = null; const plazo = setTimeout(() => no(new Error('tardó demasiado')), 45000);
        a.pedir = async (m, img) => { a.libre = false; const f = await img; return new Promise(r => { pide = r; w.postMessage({ tipo: 'ver', img: f, ...m }, [f]); }); };
        w.onmessage = e => { const m = e.data; if (m.tipo === 'visto') { a.libre = true; const r = pide; pide = null; r && r(m); } else if (m.tipo === 'red') { a.red = m.cual; } else if (m.tipo === 'listo') { clearTimeout(plazo); a.ms = m.ms; si(); } else if (m.tipo === 'error') { clearTimeout(plazo); no(new Error(m.error)); } };
        w.onerror = e => { clearTimeout(plazo); no(new Error(e.message || 'no partió')); };
        w.postMessage({ tipo: 'iniciar', base, modulo, motor: modulo ? null : motor, palma, mano });
      })));
    } catch (e) { cerrar(); throw e; }

    /* Si el equipo tiene fuerza de sobra se pasa a la red completa, que ubica mejor las puntas de los dedos.
       Se baja con calma cuando ya está todo andando, y si pone lentas las manos se vuelve a la liviana. */
    const lento = Math.max(ay[0].ms, ay[1].ms); let cerrado = false, tRed = 0;
    if (lento < 9 && !cfg.liviana) setTimeout(async () => { try { const b = await bajar(base + 'lib/mano-completa.txt', () => {}); if (cerrado) return; ay.forEach(a => a.w.postMessage({ tipo: 'red', cual: 'completa', mano: b })); tRed = performance.now(); } catch (_) { /* con la liviana basta */ } }, 4000);
    const vigilar = () => { if (!tRed || performance.now() - tRed < 5000) return; if (msDet > 30 || (fpsCam > 24 && fps < fpsCam * 0.72)) { ay.forEach(a => a.w.postMessage({ tipo: 'red', cual: 'liviana' })); cfg.liviana = true; tRed = 0; avisar('red', 'liviana'); } };

    const seg = [null, null]; let buscando = false, tBusca = -9; // seg: las manos que se están siguiendo
    const lim = v => entre(v, -0.12, 0.12);
    async function seguir(i, img, t) {
      const s = seg[i], d = Math.min(0.12, t - s.t), roi = { cx: s.roi.cx + lim(s.vx * d), cy: s.roi.cy + lim(s.vy * d), l: s.roi.l * (s.fallas ? 1.3 : 1), a: s.roi.a }, r = await ay[i].pedir({ manos: [roi] }, img), m = r.manos && r.manos[0]; s.mano = null;
      if (!m || m.conf < 0.5) { if (++s.fallas > 1 || s.nueva) seg[i] = null; return; }
      const dt = Math.max(0.008, t - s.t); if (!s.nueva) { s.vx += ((m.sigue.cx - s.roi.cx) / dt - s.vx) * 0.6; s.vy += ((m.sigue.cy - s.roi.cy) / dt - s.vy) * 0.6; } s.roi = m.sigue; s.t = t; s.fallas = 0; s.nueva = false; s.mano = m;
    }
    function sumar(l, t, av) { // palmas encontradas: sirven solo las que no se están siguiendo ya
      for (const p of l || []) { const j = seg.indexOf(null); if (j < 0) return; if (seg.some(s => s && Math.hypot(s.roi.cx - p.cx, (s.roi.cy - p.cy) / av) < 0.45 * Math.max(s.roi.l, p.l * 0.8))) continue; seg[j] = { roi: p, vx: 0, vy: 0, t, fallas: 0, nueva: true, mano: null }; }
    }
    return {
      cerrar() { cerrado = true; cerrar(); }, get nombre() { return ay[0].red === 'completa' ? 'preciso' : 'rápido'; },
      async ver(copia, t, av) {
        vigilar();
        const tareas = seg.map((s, i) => s && seguir(i, copia(), t)).filter(Boolean), hueco = seg[0] ? 1 : 0;
        if (tareas.length < 2 && !buscando && ay[hueco].libre && t - tBusca > (tareas.length ? 0.2 : 0.05)) { buscando = true; tBusca = t; ay[hueco].pedir({ palma: 0.5 }, copia()).then(r => { buscando = false; sumar(r.palmas, t, av); }); }
        await Promise.all(tareas); const [a, b] = seg;
        if (a && b && a.mano && b.mano) { const c = m => [(m.p[0] + m.p[15] + m.p[51]) / 3 * av, (m.p[1] + m.p[16] + m.p[52]) / 3], x = c(a.mano), y = c(b.mano); if (Math.hypot(x[0] - y[0], x[1] - y[1]) < 0.12 * Math.max(a.roi.l, b.roi.l) * av) seg[1] = null; } // los dos seguían la misma mano
        return seg.filter(s => s && s.mano).map(s => s.mano);
      }
    };
  }

  /* ---------- detector anterior (MediaPipe completo): queda de respaldo ---------- */
  async function ojoAnterior(base, avance) {
    const PESO = 10425476, av = n => avance(Math.min(1, n / PESO)), de = f => ({ cerrar: f.cerrar, nombre: 'anterior', ver: async (copia, t) => f.ver(await copia(), t * 1000) });
    for (const del of ['GPU', 'CPU']) { try { return de(await ojoWorker(base, del, av)); } catch (e) { console.warn('Detector en segundo plano (' + del + '): ' + e.message); } }
    await new Promise((si, no) => { if (self.crearOjo) return si(); const s = document.createElement('script'); s.src = 'js/ojo-mediapipe.js'; s.onload = si; s.onerror = no; document.head.append(s); });
    const f = await crearOjo(base, 'CPU', av); return de({ ver: async (img, t) => { const r = f(img, t); img.close && img.close(); return r; }, cerrar() {} });
  }
  function ojoWorker(base, delegado, avance) {
    return new Promise((si, no) => {
      const w = new Worker('js/ojo-mediapipe.js'); let listo = false, pide = null; const plazo = setTimeout(() => { if (!listo) { w.terminate(); no(new Error('tardó demasiado')); } }, 60000);
      w.onerror = e => { if (!listo) { clearTimeout(plazo); w.terminate(); no(new Error(e.message || 'no partió')); } };
      w.onmessage = e => { const m = e.data; if (m.tipo === 'avance') avance(m.n); else if (m.tipo === 'listo') { listo = true; clearTimeout(plazo); si({ ver: (img, t) => new Promise(r => { pide = r; w.postMessage({ tipo: 'cuadro', img, t }, [img]); }), cerrar: () => w.terminate() }); } else if (m.tipo === 'manos') { if (pide) { pide(m.manos); pide = null; } } else if (m.tipo === 'error' && !listo) { clearTimeout(plazo); w.terminate(); no(new Error(m.error)); } };
      w.postMessage({ tipo: 'iniciar', base, delegado });
    });
  }

  /* ---------- cuadros de la cámara ----------
     Llegan directo de la cámara, sin esperar a que la pantalla se dibuje. Si el detector está ocupado,
     queda en espera solo el más nuevo: nunca se junta una fila de cuadros viejos. */
  function mirar(c) {
    let ocupado = false, espera = null; const hayVF = typeof VideoFrame === 'function';
    const soltarImg = f => { if (f && f.close) f.close(); };
    async function trabajar(f) {
      ocupado = true; const t0 = f.t, w = f.img ? f.img.displayWidth : video.videoWidth, h = f.img ? f.img.displayHeight : video.videoHeight;
      try {
        const m = await ojo.ver(() => f.img ? f.img.clone() : createImageBitmap(video, { resizeWidth: 640, resizeHeight: Math.round(640 * h / w), resizeQuality: 'low' }), t0 / 1000, w / h), t1 = performance.now();
        msDet += (t1 - t0 - msDet) * (msDet ? 0.1 : 1); if (ultimoCuadro) fps += (1000 / Math.max(1, t1 - ultimoCuadro) - fps) * 0.08; ultimoCuadro = t1; if (c === ciclo) recibir(m, t0 / 1000, w / h);
      } catch (e) { console.warn(e); } finally { soltarImg(f.img); ocupado = false; const s = espera; espera = null; if (s) { if (c === ciclo) trabajar(s); else soltarImg(s.img); } }
    }
    const llega = img => {
      const t = performance.now(); if (ultimaToma) fpsCam += (1000 / Math.max(4, t - ultimaToma) - fpsCam) * 0.05; else fpsCam = 30; ultimaToma = t;
      if (c !== ciclo || document.hidden) { soltarImg(img); return; } const f = { img, t }; if (ocupado) { if (espera) soltarImg(espera.img); espera = f; } else trabajar(f);
    };
    msDet = fps = ultimoCuadro = ultimaToma = 0;
    if (hayVF && typeof MediaStreamTrackProcessor === 'function') {
      try {
        const l = new MediaStreamTrackProcessor({ track: flujo.getVideoTracks()[0], maxBufferSize: 1 }).readable.getReader();
        (async () => { try { while (c === ciclo) { const { value, done } = await l.read(); if (done) break; llega(value); } l.cancel().catch(() => {}); } catch (e) { if (c === ciclo) deVideo(); } })(); return;
      } catch (_) { /* por el video, entonces */ }
    }
    deVideo();
    function deVideo() {
      let ult = -1; const pedir = () => { if (c === ciclo) video.requestVideoFrameCallback ? video.requestVideoFrameCallback(uno) : requestAnimationFrame(uno); };
      const uno = () => { if (c !== ciclo) return; pedir(); if (!video.videoWidth || video.currentTime === ult) return; ult = video.currentTime; let img = null; if (hayVF) { try { img = new VideoFrame(video, { timestamp: Math.round(ult * 1e6) }); } catch (_) {} } llega(img); }; pedir();
    }
  }

  /* Entre cuadro y cuadro de la cámara la mano sigue moviéndose. La imagen siempre llega tarde (lo que
     tarda la cámara más lo que tarda el detector), así que se adelanta la posición con la velocidad que
     traía. Quieta o lenta no se adelanta nada, para no agrandar el temblor. */
  const CAMARA = 0.025, TOPE = 0.032; // más que eso y al frenar en seco la mano se pasa de largo
  function avanzar(dt) {
    const ahora = performance.now() / 1000, k = 1 - Math.exp(-dt / 0.008);
    for (const s of ran) {
      if (!s.viva) continue; const vx = s.fx.dx, vy = s.fy.dx, v = Math.hypot(vx, vy), z = entre((v - 90) / 260, 0, 1), h = Math.min(TOPE, Math.max(0, ahora - s.visto) + CAMARA) * z * z * (3 - 2 * z);
      s.vx += (s.x + vx * h - s.vx) * k; s.vy += (s.y + vy * h - s.vy) * k; s.vg = (s.vg || 0) + (s.giro - (s.vg || 0)) * k;
    }
  }

  /* ---------- guante ----------
     Se dibuja siempre del mismo tamaño y enganchado a la punta de los dedos,
     para que una mano cerca de la cámara no tape la mesa. */
  const lienzos = new Map(), DEDOS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]];
  function guante(g, q, x, y, o) {
    const p = Object.assign({ alto: 118, color: '#fff', relleno: 0.2, agarra: false, ancla: [0, 0] }, o);
    const d = (i, j) => Math.hypot(q[i * 2] - q[j * 2], q[i * 2 + 1] - q[j * 2 + 1]), palma = Math.max(d(0, 5), d(0, 17), d(5, 17) * 1.5, 1e-4);
    const ax = (q[10] + q[18] + q[26] + q[34]) / 4 + p.ancla[0], ay = (q[11] + q[19] + q[27] + q[35]) / 4 + p.ancla[1]; // el mismo punto que manda: el guante no salta al cerrar los dedos
    if (p.real) { const [x0, y0, h] = p.real; p.alto = palma * h; x = x0 + ax * h; y = y0 + ay * h; } const e = p.alto / palma; // real: calcado sobre la mano de la cámara, de su mismo porte
    const X = i => x + (q[i * 2] - ax) * e, Y = i => y + (q[i * 2 + 1] - ay) * e, ancho = p.alto * (p.real ? 0.25 : 0.2);
    g.save(); g.lineJoin = g.lineCap = 'round';
    // silueta: borde oscuro, borde blanco e interior casi transparente
    const T = Math.ceil(p.alto * 3.4), m = g.getTransform().a, k = Math.min(2, Math.max(0.5, m)), n = Math.ceil(T * k / 64) * 64; let c = lienzos.get(n); if (!c) { if (lienzos.size > 5) lienzos.clear(); c = document.createElement('canvas'); c.width = c.height = n; lienzos.set(n, c); } // uno por tamaño: la pantalla y el video vertical no se lo pelean
    const s = c.getContext('2d'); s.setTransform(1, 0, 0, 1, 0, 0); s.clearRect(0, 0, c.width, c.height); s.setTransform(k, 0, 0, k, (T / 2 - x) * k, (T / 2 - y) * k); s.lineJoin = s.lineCap = 'round';
    const capa = (w, col, op) => { s.globalCompositeOperation = op || 'source-over'; s.strokeStyle = s.fillStyle = col; s.lineWidth = w; s.beginPath(); for (const f of DEDOS) { s.moveTo(X(f[0]), Y(f[0])); for (let j = 1; j < 4; j++) s.lineTo(X(f[j]), Y(f[j])); } s.stroke(); s.beginPath(); s.moveTo(X(0), Y(0)); for (const i of [1, 2, 5, 9, 13, 17]) s.lineTo(X(i), Y(i)); s.closePath(); s.fill(); s.stroke(); };
    capa(ancho + 11, 'rgba(12,12,14,.55)'); capa(ancho + 6, p.color); capa(ancho, '#000', 'destination-out'); s.globalAlpha = p.relleno; capa(ancho, p.color); s.globalAlpha = 1; s.globalCompositeOperation = 'source-over';
    g.drawImage(c, 0, 0, T * k, T * k, x - T / 2, y - T / 2, T, T);
    g.beginPath(); g.arc(x, y, p.agarra ? 10 : 8, 0, 7); g.fillStyle = p.agarra ? (p.punto || '#fff') : 'rgba(255,255,255,.9)'; g.fill(); g.lineWidth = 3; g.strokeStyle = 'rgba(12,12,14,.8)'; g.stroke();
    g.restore();
  }

  return {
    cfg, ran, encender, apagar, reiniciar, avanzar, guante, medir, recibir, umbrales,
    /* ajuste a la mano de cada persona: se juntan medidas con la mano abierta y con la pinza */
    calibrar(fase) { calibrando = fase ? { fase, muestras: [] } : null; },
    get calibracion() { return calibrando; },
    en: (n, f) => { (oyentes[n] || (oyentes[n] = [])).push(f); }, set mapa(f) { aEscena = f; },
    get estado() { return estado; }, get video() { return video; }, get ms() { return msDet; }, get fps() { return fps; }, get fpsCam() { return fpsCam; }, get detector() { return ojo ? ojo.nombre : ''; }, get sinManos() { return sinManos; },
    camaras: async () => { try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'videoinput'); } catch (_) { return []; } }
  };
})();
