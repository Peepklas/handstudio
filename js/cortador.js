/* cortador.js: la ventana para elegir qué suena en un pad: un pedazo de una canción o un sonido tuyo.
   La canción se arrastra como una cinta bajo un marco fijo: lo que queda dentro del marco es el pedazo.
   El sonido se ve entero y se recorta moviendo sus dos bordes. */
const Cortador = (() => {
  'use strict';
  const $ = s => document.querySelector(s), entre = (x, a, b) => x < a ? a : x > b ? b : x, mod = (a, b) => ((a % b) + b) % b;
  const LARGOS = [0.5, 1, 2, 4, 8, 16, 32], txt = p => p === 0.5 ? '½' : String(p), TINTA = '#121214', quieto = matchMedia('(prefers-reduced-motion:reduce)');
  const corto = n => { n = n.trim(); if (n.length <= 16) return n; const c = n.slice(0, 17).replace(/\s+\S*$/, '').replace(/\s*[([][^)\]]*$/, '').replace(/[\s\-–—,.&(\[]+$/, ''); return c && c.length <= 16 ? c : n.slice(0, 16); }; // en el pad caben 16 letras: se corta entre palabras
  const reloj = s => Math.floor(Math.max(0, s) / 60) + ':' + String(Math.floor(Math.max(0, s) % 60)).padStart(2, '0'), coma = (x, d) => x.toFixed(d).replace('.', ',');
  let mesa = null, e = null, cuadro = 0; // mesa: lo que presta la app { canciones, sonidos, abrirSonido, traer, poner, vaciar }; e: lo que se está cortando. t: canción, s: sonido

  const caja = () => $('#cortar'), pulso = () => e.t.sr * 60 / e.t.bpm, paso = () => !e.pegar ? 0 : e.pulsos < 1 ? 0.5 : 1;
  const limites = () => { const k = pulso(); return [-Math.max(0, e.t.ini) / k, Math.max(0, (e.t.largo - e.t.ini) / k - e.pulsos)]; };
  function pegar(x) { const [a, b] = limites(), q = paso(); if (!q) return entre(x, a, b); return entre(Math.round(x / q) * q, Math.ceil(a / q) * q, Math.floor(b / q) * q); }
  const hay = () => !!(e && e.t && e.t.onda), haySon = () => !!(e && e.s && e.ds), conRitmo = () => e.bucle && e.ritmo;

  /* ---------- mover el pedazo ---------- */
  function ir(x, suave) { if (!hay()) return; const n = pegar(x); if (n !== e.ini) { e.ini = n; e.tocado = true; reoir(); } if (!suave || quieto.matches) e.vis = n; contar(); }
  function contar() {
    const c = $('#co-cerca'); let t;
    if (e.s) { const d = e.b - e.a, bpm = 60 * e.cuenta / d; t = conRitmo() ? 'Loop de ' + e.cuenta + (e.cuenta > 1 ? ' pulsos' : ' pulso') + ' a ' + coma(bpm, Math.abs(bpm - Math.round(bpm)) < 0.05 ? 0 : 1) + ' bpm' : (e.bucle ? 'Se repite cada ' : 'Suena ') + (d < 0.95 ? coma(d, 2) : coma(d, 1)) + ' segundos'; c.setAttribute('aria-valuemin', 0); c.setAttribute('aria-valuemax', Math.ceil(e.dur * 100)); c.setAttribute('aria-valuenow', Math.round(e.a * 100)); c.setAttribute('aria-valuetext', 'De ' + coma(e.a, 2) + ' a ' + coma(e.b, 2) + ' segundos'); }
    else { const s = (e.t.ini + e.ini * pulso()) / e.t.sr, d = e.pulsos * 60 / e.t.bpm, [a, b] = limites(); t = 'Empieza en ' + reloj(s) + ' y dura ' + coma(d, 1) + ' segundos'; c.setAttribute('aria-valuetext', t); c.setAttribute('aria-valuenow', Math.round(e.ini)); c.setAttribute('aria-valuemin', Math.floor(a)); c.setAttribute('aria-valuemax', Math.floor(b)); }
    $('#co-donde').textContent = t + '.';
  }
  /* los dos bordes de un sonido, en segundos */
  function bordes(a, b) { if (!haySon()) return; a = entre(a, 0, e.dur - 0.05); b = entre(b, a + 0.05, e.dur); if (a === e.a && b === e.b) return; e.a = a; e.b = b; e.tocado = true; const c = e.cuenta; recontar(); if (c !== e.cuenta) botones(); reoir(); contar(); }

  /* ---------- abrir una canción o un sonido ---------- */
  function donde(t) { // de dónde partir: lo que acaba de sonar, el drop o un tercio de la canción
    const id = Motor.IDS.find(i => Motor.est[i].pista === t && !Motor.est[i].cargando); if (id) { const f = Motor.fase(id); return Motor.est[id].girando ? Math.max(0, Math.floor(f) - e.pulsos) : Math.max(0, Math.round(f)); }
    const m = (t.hot || []).find(h => h && /drop/i.test(h.nombre)) || (t.hot || []).find(Boolean), k = t.sr * 60 / t.bpm; return m ? Math.round((m.pos - t.ini) / k) : Math.round((t.largo - t.ini) / k / 3 / 16) * 16;
  }
  function limpiar(x) { Motor.callar(); const deSonido = !!e.s; Object.assign(e, { t: null, s: null, son: null, ds: null, oyendo: false, arrastre: null }, x); e.turno = {}; if (deSonido && e.t) { e.bucle = e.modoCancion; } if (!e.propio) $('#co-nombre').value = corto((e.t || e.s).nombre); caja().classList.toggle('son', !!e.s); return e.turno; }
  async function elegir(t, ini) {
    const yo = limpiar({ t }); if (e.pulsos > 16) e.pulsos = 4; botones();
    const listo = () => { e.ini = e.vis = pegar(ini === undefined ? donde(t) : ini); contar(); };
    const medida = !!t.onda; if (medida) listo(); else $('#co-donde').textContent = 'Abriendo la canción…';
    try { const s = await Motor.abrirCancion(t); if (!e || e.turno !== yo) return; e.son = s; if (!medida) listo(); botones(); }
    catch (_) { if (e && e.turno === yo) { e.t = null; $('#co-donde').textContent = 'No pude abrir esta canción. Prueba con otra.'; botones(); } }
  }
  /* cuántos pulsos dura un loop, si nadie lo dice: los que lo dejan en un tempo normal */
  const cuentaPara = (d, bpm = 112) => LARGOS.slice(1).reduce((m, p) => Math.abs(Math.log2(60 * p / d / bpm)) < Math.abs(Math.log2(60 * m / d / bpm)) ? p : m, 4);
  const recontar = () => { if (e.s && !e.mia) e.cuenta = cuentaPara(e.b - e.a, e.s.ritmo ? e.s.ritmo.bpm : 112); }; // al recortar cambia sola, salvo que tú la hayas elegido
  async function elegirSonido(s, viejo) {
    const yo = limpiar({ s }); $('#co-donde').textContent = 'Abriendo el sonido…'; botones();
    try {
      const d = await mesa.abrirSonido(s); if (!e || e.turno !== yo) return; const r = s.ritmo; e.dur = d.L.length / d.sr; e.sil = Biblioteca.silueta(d.L, 0, d.L.length, 720);
      [e.a, e.b] = viejo && viejo.recorte ? viejo.recorte : r ? [r.a, r.b] : Biblioteca.bordes(d); e.bucle = viejo ? viejo.bucle : !!r; e.ritmo = viejo && viejo.bucle ? !viejo.libre : !!r; e.mia = !!(viejo && !viejo.libre); if (e.mia) e.cuenta = viejo.pulsos; else recontar(); e.ds = d; contar(); botones();
    } catch (_) { if (e && e.turno === yo) { e.s = null; $('#co-donde').textContent = 'No pude abrir este sonido. Prueba con otro.'; botones(); } }
  }

  /* ---------- hacer el corte ---------- */
  /* t: canción; son: su sonido completo; ini y pulsos: desde qué pulso y cuántos */
  function hacer(t, son, ini, pulsos) {
    const { L, R, sr } = son, k = sr * 60 / t.bpm, a = Math.max(0, Math.round(typeof Auto === 'undefined' ? t.ini + ini * k : Auto.posDe(t, ini / 4))), dura = Math.round(pulsos * k), antes = Math.min(a, Math.round(sr * 0.05)), largo = antes + dura + Math.round(sr * 0.12), l = L.subarray(a - antes, a - antes + largo), r = R.subarray(a - antes, a - antes + largo); // un poco de sonido de más a cada lado, para unir sin clics
    const e16 = x => { const y = new Int16Array(largo); for (let i = 0; i < x.length; i++) y[i] = entre(x[i], -1, 1) * 32767; return y; };
    return { L: e16(l), R: e16(r), sr, antes, dura, bpm: t.bpm, pulsos, largo: txt(pulsos), g: Estirar.nivelar(l, r, antes, Math.min(dura, l.length - antes)), cancion: t.nombre, clave: t.clave || t.id, desde: ini, color: t.color, forma: Biblioteca.silueta(l, antes, dura, 36, 1.3), nombre: corto(t.nombre) };
  }
  function recortar() {
    const c = e.viejo, de = e.t || e.s, nombre = $('#co-nombre').value.trim() || (de ? corto(de.nombre) : c.nombre), comun = { i: e.i, bucle: e.bucle, nombre, fecha: Date.now() };
    if (c && !e.tocado) return { ...c, ...comun }; // si solo cambió el nombre o la forma de sonar, el sonido es el mismo
    if (e.s) return { ...Biblioteca.preparar(e.ds, { a: e.a, b: e.b, bucle: e.bucle, ritmo: conRitmo() ? { pulsos: e.cuenta } : null }), sonido: e.s.clave, clave: e.s.clave, cancion: e.s.nombre, color: e.s.color, ...comun };
    return { ...hacer(e.t, e.son, e.ini, e.pulsos), ...comun };
  }

  /* ---------- escuchar ---------- */
  let espera = 0;
  async function oir(si) {
    clearTimeout(espera); if (!si) { Motor.callar(); e.oyendo = false; botones(); return; }
    const yo = e; e.oyendo = true; botones(); try { await Motor.escuchar(recortar(), () => { if (e === yo && !e.bucle) { e.oyendo = false; botones(); } }); if (e !== yo || !e.oyendo) Motor.callar(); } catch (_) { if (e === yo) { e.oyendo = false; botones(); } }
  }
  const reoir = () => { if (e.oyendo) { clearTimeout(espera); espera = setTimeout(() => e && e.oyendo && oir(true), 160); } };

  function botones() {
    const abriendo = (!!e.t && !e.son || !!e.s && !e.ds) && !(e.viejo && !e.tocado), nada = !e.t && !e.s && !e.viejo, d = caja(); $('#co-oir').disabled = $('#co-poner').disabled = abriendo || nada;
    $('#co-oir').textContent = e.oyendo ? 'Parar' : 'Escuchar'; $('#co-poner').textContent = abriendo ? (e.s ? 'Abriendo el sonido…' : 'Abriendo la canción…') : e.para ? e.para.boton : e.viejo ? 'Guardar cambios' : 'Poner en el pad ' + (e.i + 1); $('#co-vaciar').hidden = !e.viejo;
    const son = !!e.s; d.classList.toggle('repite', e.bucle); d.classList.toggle('ritmo', conRitmo()); $('#co-l1').textContent = son ? 'Cuántos pulsos dura' : 'Largo, en pulsos'; $('#co-pegar-t').textContent = son ? 'Sigue el ritmo de la mezcla' : 'Pegar al ritmo'; $('#co-pegar').checked = son ? e.ritmo : e.pegar;
    $('#co-ayuda').textContent = son ? 'Arrastra los bordes para dejar solo la parte que quieres.' : 'Arrastra la onda hasta dejar en el marco lo que quieres.'; $('#co-cerca').setAttribute('aria-label', son ? 'Parte del sonido que se usa. Las flechas mueven el principio, y con Mayúsculas el final' : 'Dónde empieza el pedazo');
    for (const b of $('#co-largo').children) b.setAttribute('aria-pressed', +b.dataset.v === (son ? e.cuenta : e.pulsos)); for (const b of $('#co-modo').children) b.setAttribute('aria-pressed', !!+b.dataset.v === e.bucle);
  }

  /* ---------- dibujo ---------- */
  function lienzo(c) { const w = c.clientWidth, h = c.clientHeight, k = Math.min(devicePixelRatio || 1, 2); if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); } const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); return [g, w, h]; }
  const alto = (a, i0, i1) => { let v = 0; for (let i = Math.max(0, i0); i < i1 && i < a.length; i++) if (a[i] > v) v = a[i]; return v / 255; };
  const ancho = () => Math.max(8, e.pulsos * 2); // cuántos pulsos se ven a lo ancho
  function barras(g, w, h, x0, x1, de, seg, tenue) { // de: segundo que cae en x = 0; seg: segundos por punto
    const o = e.t.onda, P = 3; for (const [a, f, op] of [[o.todo, 0.94, tenue ? 0.3 : 0.5], [o.graves, 0.94, tenue ? 0.45 : 1]]) { g.globalAlpha = op; g.fillStyle = TINTA; for (let x = Math.floor(x0 / P) * P; x < x1; x += P) { const t = de + x * seg, i = Math.floor(t * o.porSeg), j = Math.max(i + 1, Math.floor((t + P * seg) * o.porSeg)); if (j < 0) continue; const y = alto(a, i, j) * h * f; if (y > 0.5) g.fillRect(x, (h - y) / 2, P - 0.8, y); } } g.globalAlpha = 1;
  }
  function aguja(g, x, h) { g.fillStyle = '#fff'; g.fillRect(x - 3, 2, 6, h - 4); g.fillStyle = TINTA; g.fillRect(x - 1, 2, 2, h - 4); }
  function pintarSonido() {
    const [g, w, h] = lienzo($('#co-cerca')), P = 3, n = e.sil.length, xa = e.a / e.dur * w, xb = e.b / e.dur * w; g.fillStyle = e.s.color; g.fillRect(xa, 0, xb - xa, h); g.fillStyle = TINTA;
    for (let x = 0; x < w; x += P) { const i = Math.floor(x / w * n), y = Math.max(1.5, alto(e.sil, i, Math.max(i + 1, Math.floor((x + P) / w * n))) * h * 0.86); g.globalAlpha = x + P / 2 > xa && x + P / 2 < xb ? 1 : 0.3; g.fillRect(x, (h - y) / 2, P - 0.8, y); } g.globalAlpha = 1;
    if (conRitmo()) for (let q = 1; q < e.cuenta; q++) { const x = xa + (xb - xa) * q / e.cuenta, uno = q % 4 === 0, l = uno ? 16 : 8; g.fillStyle = uno ? TINTA : 'rgba(18,18,20,.45)'; g.fillRect(x - 1, 0, uno ? 3 : 1.5, l); g.fillRect(x - 1, h - l, uno ? 3 : 1.5, l); }
    g.lineWidth = 4; g.strokeStyle = TINTA; g.strokeRect(xa + 2, 2, Math.max(2, xb - xa - 4), h - 4); const v = Motor.avancePrueba(); if (e.oyendo && v >= 0) aguja(g, xa + v * (xb - xa), h);
    for (const x of [xa, xb]) { const c = entre(x, 10, w - 10); g.fillStyle = TINTA; g.beginPath(); g.roundRect ? g.roundRect(c - 10, h / 2 - 19, 20, 38, 7) : g.rect(c - 10, h / 2 - 19, 20, 38); g.fill(); g.fillStyle = '#fff'; g.fillRect(c - 3.5, h / 2 - 8, 2, 16); g.fillRect(c + 1.5, h / 2 - 8, 2, 16); }
  }
  function pintar() {
    cuadro = 0; if (!e) return; cuadro = requestAnimationFrame(pintar); if (haySon()) { pintarSonido(); return; } if (!hay()) { lienzo($('#co-cerca')); lienzo($('#co-todo')); return; }
    if (!e.arrastre && e.vis !== e.ini) { e.vis += (e.ini - e.vis) * 0.3; if (Math.abs(e.vis - e.ini) < 0.004) e.vis = e.ini; }
    const T = 60 / e.t.bpm, i0 = e.t.ini / e.t.sr;
    { // de cerca
      const [g, w, h] = lienzo($('#co-cerca')), A = ancho(), px = w / A, m0 = (w - e.pulsos * px) / 2, m1 = w - m0, de = i0 + (e.vis - m0 / px) * T, seg = T / px;
      g.fillStyle = e.t.color; g.fillRect(m0, 0, m1 - m0, h); g.save(); g.beginPath(); g.rect(0, 0, m0, h); g.rect(m1, 0, w - m1, h); g.clip(); barras(g, w, h, 0, w, de, seg, true); g.restore(); g.save(); g.beginPath(); g.rect(m0, 0, m1 - m0, h); g.clip(); barras(g, w, h, m0, m1, de, seg); g.restore();
      for (let b = Math.ceil(e.vis - m0 / px); (b - e.vis) * px + m0 < w; b++) { const x = m0 + (b - e.vis) * px, uno = mod(b, 4) === 0, l = uno ? 16 : 8; g.fillStyle = uno ? TINTA : 'rgba(18,18,20,.45)'; g.fillRect(x - 1, 0, uno ? 3 : 1.5, l); g.fillRect(x - 1, h - l, uno ? 3 : 1.5, l); }
      g.lineWidth = 4; g.strokeStyle = TINTA; g.strokeRect(m0, 2, m1 - m0, h - 4); const v = Motor.avancePrueba(); if (e.oyendo && v >= 0) aguja(g, m0 + v * (m1 - m0), h);
    }
    { // la canción completa
      const [g, w, h] = lienzo($('#co-todo')), dur = e.t.largo / e.t.sr, a = (i0 + e.ini * T) / dur * w, l = Math.max(7, e.pulsos * T / dur * w); barras(g, w, h, 0, w, 0, dur / w);
      g.fillStyle = e.t.color; g.fillRect(a - 1, 0, l, h); g.lineWidth = 2; g.strokeStyle = TINTA; g.strokeRect(a - 1, 1, l, h - 2);
      g.font = '600 12px Archivo, Arial, sans-serif'; g.textBaseline = 'top'; let hasta = -1; for (const m of (e.t.hot || []).filter(Boolean).sort((x, y) => x.pos - y.pos)) { const x = m.pos / e.t.largo * w, n = g.measureText(m.nombre).width + 8; if (x < hasta || x + n > w) continue; hasta = x + n + 4; g.fillStyle = TINTA; g.fillRect(x, 0, 2, h); g.fillRect(x, 0, n, 16); g.fillStyle = '#fff'; g.fillText(m.nombre, x + 4, 2.5); }
    }
  }

  /* ---------- botones y gestos ---------- */
  function armar() {
    const d = caja(), z = $('#co-cerca'), o = $('#co-todo');
    $('#co-largo').append(...LARGOS.map(p => { const b = document.createElement('button'); b.type = 'button'; b.dataset.v = p; b.className = p === 0.5 ? 'de-cancion' : p === 32 ? 'de-sonido' : ''; b.textContent = txt(p); b.setAttribute('aria-label', p === 0.5 ? 'Medio pulso' : p + (p > 1 ? ' pulsos' : ' pulso')); b.onclick = () => { if (e.s) { e.mia = true; if (e.cuenta === p) return; e.cuenta = p; e.tocado = true; contar(); } else { if (e.pulsos === p) return; e.pulsos = p; e.tocado = true; if (hay()) ir(e.ini); } reoir(); botones(); }; return b; }));
    for (const b of $('#co-modo').children) b.onclick = () => { e.bucle = !!+b.dataset.v; if (e.s) { e.tocado = true; if (e.ds) contar(); } else e.modoCancion = e.bucle; reoir(); botones(); };
    $('#co-pegar').onchange = x => { if (e.s) { e.ritmo = x.target.checked; e.tocado = true; if (e.ds) contar(); reoir(); botones(); return; } e.pegar = x.target.checked; if (hay()) ir(e.ini, true); };
    $('#co-nombre').oninput = () => { e.propio = true; }; $('#co-cancion').onchange = x => { e.tocado = true; const v = x.target.value; if (v.startsWith('s:')) { const s = mesa.sonidos().find(s => 's:' + s.clave === v); if (s) elegirSonido(s); } else { const t = mesa.canciones().find(t => t.id === v); if (t) elegir(t); } };
    $('#co-traer').onclick = () => $('#co-archivo').click(); $('#co-archivo').onchange = async x => { const f = [...x.target.files]; x.target.value = ''; if (!f.length || !e) return; const yo = e; $('#co-donde').textContent = 'Guardando “' + f[0].name + '”…'; const r = await mesa.traer(f); if (e !== yo) return; if (!r) { $('#co-donde').textContent = 'No pude abrir ese archivo. Prueba con un MP3, WAV, M4A u OGG.'; return; } e.tocado = true; lista(r.tipo === 'sonido' ? 's:' + r.clave : r.id); r.tipo === 'sonido' ? elegirSonido(r) : elegir(r); };
    $('#co-oir').onclick = () => oir(!e.oyendo); $('#co-vaciar').onclick = () => { const i = e.i; d.close(); mesa.vaciar(i); };
    $('#co-poner').onclick = async () => { const c = recortar(), son = !!e.s; $('#co-poner').disabled = true; try { await (e.para ? e.para.poner(c) : mesa.poner(c, son)); d.close(); } catch (_) { $('#co-donde').textContent = 'No pude guardarlo. Prueba de nuevo.'; if (e) botones(); } };
    $('#co-cerrar').onclick = () => d.close(); d.addEventListener('close', () => { Motor.callar(); clearTimeout(espera); e = null; });
    let abajo = false; d.addEventListener('pointerdown', x => { abajo = x.target === d; }); d.addEventListener('click', x => { if (x.target === d && abajo) d.close(); }); // tocar afuera cierra
    const seg = x => { const r = z.getBoundingClientRect(); return entre((x.clientX - r.left) / r.width, 0, 1) * e.dur; };
    z.onpointerdown = x => {
      if (x.button > 0) return; if (haySon()) { z.setPointerCapture(x.pointerId); const t = seg(x), cerca = 26 / z.clientWidth * e.dur, da = Math.abs(t - e.a), db = Math.abs(t - e.b), q = Math.min(da, db) < cerca || t < e.a || t > e.b ? (da < db || (da === db && t < e.a) ? 'a' : 'b') : 'ab'; e.arrastre = { q, d: t - (q === 'b' ? e.b : e.a) }; if (q !== 'ab' && Math.min(da, db) >= cerca) { e.arrastre.d = 0; mover(t); } return; }
      if (!hay()) return; z.setPointerCapture(x.pointerId); e.arrastre = { x: x.clientX, v: e.vis, m: false };
    };
    const mover = t => { const a = e.arrastre, v = t - a.d; if (a.q === 'a') bordes(Math.min(v, e.b - 0.05), e.b); else if (a.q === 'b') bordes(e.a, v); else { const l = e.b - e.a, n = entre(v, 0, e.dur - l); bordes(n, n + l); } };
    z.onpointermove = x => { const a = e && e.arrastre; if (haySon() && !a) { const t = seg(x), c = 26 / z.clientWidth * e.dur; z.style.cursor = Math.min(Math.abs(t - e.a), Math.abs(t - e.b)) < c ? 'ew-resize' : ''; } if (!a) return; if (a.q) { mover(seg(x)); return; } const dx = x.clientX - a.x; if (Math.abs(dx) > 4) a.m = true; if (!a.m) return; const [l0, l1] = limites(); e.vis = entre(a.v - dx / (z.clientWidth / ancho()), l0, l1); ir(e.vis, true); };
    z.onpointerup = x => { const a = e && e.arrastre; if (!a) return; e.arrastre = null; if (a.m || a.q) return; const r = z.getBoundingClientRect(), px = r.width / ancho(), b = e.vis + (x.clientX - r.left - (r.width - e.pulsos * px) / 2) / px, q = paso(); ir(q ? Math.floor(b / q) * q : b, true); }; // un toque: el pedazo parte ahí
    z.onpointercancel = () => { if (e) e.arrastre = null; };
    z.onkeydown = x => {
      if (x.key === ' ' || x.key === 'Enter') { if (!$('#co-oir').disabled) oir(!e.oyendo); x.preventDefault(); return; }
      if (haySon()) { const p = { ArrowLeft: -0.02, ArrowRight: 0.02, ArrowDown: -0.2, ArrowUp: 0.2 }[x.key]; if (!p) return; x.shiftKey ? bordes(e.a, e.b + p) : bordes(Math.min(e.a + p, e.b - 0.05), e.b); x.preventDefault(); return; }
      if (!hay()) return; const q = paso() || 0.05, s = { ArrowLeft: -q, ArrowRight: q, ArrowDown: -4, ArrowUp: 4, PageDown: -16, PageUp: 16 }[x.key]; if (s) ir(e.ini + s, true); else if (x.key === 'Home') ir(-1e9, true); else if (x.key === 'End') ir(1e9, true); else return; x.preventDefault();
    };
    const saltar = x => { if (!hay()) return; const r = o.getBoundingClientRect(), b = ((x.clientX - r.left) / r.width * e.t.largo - e.t.ini) / pulso(); ir(e.pegar ? Math.round((b - e.pulsos / 2) / 4) * 4 : b, true); };
    o.onpointerdown = x => { if (x.button > 0) return; o.setPointerCapture(x.pointerId); saltar(x); }; o.onpointermove = x => { if (o.hasPointerCapture(x.pointerId)) saltar(x); };
  }

  /* la lista para elegir: tus sonidos, tus canciones y los temas incluidos */
  function lista(valor, perdido) {
    const g = (n, l, op) => { if (!l.length) return []; const o = document.createElement('optgroup'); o.label = n; o.append(...l.map(op)); return [o]; }, cs = mesa.canciones(), op = x => new Option(x.nombre, x.id);
    $('#co-cancion').replaceChildren(...(perdido ? [new Option(perdido, '')] : []), ...g('Tus sonidos', e && e.para ? [] : mesa.sonidos(), s => new Option(s.nombre, 's:' + s.clave)), ...g('Tus canciones', cs.filter(x => x.archivo), op), ...g('Temas incluidos', cs.filter(x => !x.archivo), op)); $('#co-cancion').value = valor || '';
  }

  /* i: a qué pad va; t: de qué canción o sonido; viejo: lo que ya había en ese pad.
     para: { boton, poner } si el pedazo no va a un pad, sino al Estudio */
  function abrir(i, t, viejo, cortando, para) {
    if (!caja().open) caja().showModal(); const m = mesa.recuerdo || {}, deSon = !!(viejo && viejo.sonido), suya = viejo && (deSon ? mesa.sonidos().find(x => x.clave === viejo.sonido) : mesa.canciones().find(x => (x.clave || x.id) === viejo.clave)), que = viejo ? suya : t, esSon = !!que && que.tipo === 'sonido';
    e = { i, t: null, s: null, son: null, ds: null, ini: 0, vis: 0, pulsos: viejo && !deSon ? viejo.pulsos : m.pulsos || 4, bucle: viejo ? viejo.bucle : !!m.bucle, modoCancion: viejo && !deSon ? viejo.bucle : !!m.bucle, pegar: true, ritmo: false, cuenta: 4, mia: false, a: 0, b: 1, dur: 1, viejo: viejo || null, tocado: !viejo, propio: !!viejo, oyendo: false, arrastre: null, para: para || null };
    caja().classList.toggle('para', !!para); $('#co-g3').firstChild.data = para ? 'Nombre' : 'Nombre en el pad'; $('#tcor').textContent = viejo ? 'Cambia el pad ' + (i + 1) : cortando ? 'Corta un pedazo' : 'Elige qué suena en el pad ' + (i + 1); $('#co-nombre').value = viejo ? viejo.nombre : ''; caja().classList.toggle('son', deSon || esSon);
    lista(que ? (esSon ? 's:' + que.clave : que.id) : '', viejo && !suya ? viejo.cancion + ' (ya no está en tu música)' : '');
    if (esSon) elegirSonido(que, viejo); else if (que) elegir(que, viejo ? viejo.desde : undefined); else { $('#co-donde').textContent = deSon ? 'Ese sonido ya no está guardado. Puedes dejar el pad como está o elegir otro.' : 'Esa canción ya no está en tu música. Puedes dejar el pedazo como está o cortar otra.'; botones(); }
    if (!cuadro) cuadro = requestAnimationFrame(pintar); $('#co-cerca').focus({ preventScroll: true });
  }

  return { abrir, hacer, corto, preparar(m) { mesa = m; armar(); }, get abierto() { return !!caja() && caja().open; }, get estado() { return e; } };
})();
