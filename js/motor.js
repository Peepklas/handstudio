/* motor.js: conecta los platos con el mezclador, los efectos y la grabación. */
const Motor = (() => {
  'use strict';
  const IDS = ['A', 'B'];
  const entre = (x, a, b) => x < a ? a : x > b ? b : x;

  // Posición de cada control. Existe antes de que haya sonido, para que la mesa ya se pueda mover.
  const canal = () => ({ vol: 0.85, alt: 0.5, med: 0.5, gra: 0.5, fil: 0.5, eco: 0, sala: 0, corte: 0 });
  const mez = { A: canal(), B: canal(), cruce: 0.5, filo: false, master: 0.85, pads: 0.8, padsFil: 0.5, alza: 0 };
  const plato = () => ({ pos: 0, vel: 0, girando: false, previa: false, sigue: false, tempo: 1, pico: 0, bucle: null, t: 0, cue: 0, bpm: 120, ini: 0, largo: 0, pista: null, cargando: false });
  const est = { A: plato(), B: plato() };
  const rej = { activo: [-1, -1, -1, -1], espera: [null, null, null, null], cortes: new Array(16).fill(-2), bpm: 124, pico: 0, beat: 0, corre: false, lista: false, enUso: false };
  const oyentes = {};
  const avisar = (n, d) => (oyentes[n] || []).forEach(f => f(d));

  let ctx = null, nodos = {}, listo = false, iniciando = null, turno = 0, respaldo = false;
  const trabajadores = [];

  /* ---------- trabajo pesado en otro hilo ----------
     Uno abre y mide canciones; el otro prepara los pads, así ninguno hace esperar al otro.
     Si el primero está ocupado y el segundo libre, una canción también puede ir al segundo. */
  const ocupado = k => !!trabajadores[k] && trabajadores[k].pendientes.size > 0;
  function pedir(m, transferir, pads) {
    const k = pads || (ocupado(0) && !ocupado(1)) ? 1 : 0; let t = trabajadores[k];
    if (!t) {
      t = trabajadores[k] = { w: new Worker('js/trabajador.js'), pendientes: new Map() }; const p = t.pendientes;
      t.w.onmessage = e => { const x = p.get(e.data.n); if (!x) return; p.delete(e.data.n); e.data.error ? x[1](new Error(e.data.error)) : x[0](e.data); };
      t.w.onerror = e => { for (const x of p.values()) x[1](new Error(e.message || 'falló el trabajador')); p.clear(); };
    }
    m.n = ++turno; return new Promise((si, no) => { t.pendientes.set(m.n, [si, no]); t.w.postMessage(m, transferir || []); });
  }

  /* ---------- armado ---------- */
  const ganancia = v => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const filtro = (tipo, f, q) => { const b = ctx.createBiquadFilter(); b.type = tipo; b.frequency.value = f; if (q !== undefined) b.Q.value = q; return b; };
  const fila = (...n) => { for (let i = 0; i < n.length - 1; i++) n[i].connect(n[i + 1]); return n[n.length - 1]; };
  const ir = (p, v, t, en) => p.setTargetAtTime(v, Math.max(ctx.currentTime, en || 0), t || 0.012);

  async function fuente(nombre, id) {
    if (!respaldo) {
      const n = new AudioWorkletNode(ctx, nombre, { numberOfInputs: 0, outputChannelCount: [2], processorOptions: { id } });
      n.port.onmessage = e => recibir(e.data); return { salida: n, orden: (m, t) => n.port.postMessage(m, t || []) };
    }
    const dsp = nombre === 'plato' ? new PlatoDSP(id, ctx.sampleRate, recibir) : new RejillaDSP(ctx.sampleRate, recibir);
    const n = ctx.createScriptProcessor(1024, 0, 2);
    n.onaudioprocess = e => { globalThis.currentFrame = Math.round(e.playbackTime * ctx.sampleRate); globalThis.currentTime = e.playbackTime; dsp.procesar(e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1), 1024); };
    return { salida: n, orden: m => dsp.orden(m) };
  }

  function impulso(seg) {
    const n = (seg * ctx.sampleRate) | 0, b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let z = 0; for (let i = 0; i < n; i++) { const u = i / n; z += ((Math.random() * 2 - 1) - z) * (0.75 - 0.55 * u); d[i] = z * Math.pow(1 - u, 2.6) * Math.min(1, i / 300); } }
    return b;
  }

  async function armarCanal(id) {
    const f = await fuente('plato', id), entrada = ganancia(0.9), suma = ganancia(1), Q = -3.01; // Butterworth
    const gG = ganancia(1), gM = ganancia(1), gA = ganancia(1);
    f.salida.connect(entrada);
    fila(entrada, filtro('lowpass', 240, Q), filtro('lowpass', 240, Q), gG, suma);
    fila(entrada, filtro('highpass', 240, Q), filtro('highpass', 240, Q), filtro('lowpass', 2600, Q), filtro('lowpass', 2600, Q), gM, suma);
    fila(entrada, filtro('highpass', 2600, Q), filtro('highpass', 2600, Q), gA, suma);
    const pb = filtro('lowpass', 21000, 1), pa = filtro('highpass', 10, 1), fader = ganancia(0), lado = ganancia(0);
    fila(suma, pb, pa, fader, lado, nodos.suma);
    const eIn = ganancia(0), eco = ctx.createDelay(3), vuelta = ganancia(0.55), eHp = filtro('highpass', 260, 0), eLp = filtro('lowpass', 5200, 0), eOut = ganancia(0.85);
    fila(lado, eIn, eco, eHp, eLp, eOut, nodos.suma); fila(eLp, vuelta, eco);
    const sIn = ganancia(0); fila(lado, sIn, nodos.sala);
    nodos[id] = { f, gG, gM, gA, pb, pa, fader, lado, eIn, eco, vuelta, sIn };
  }

  /* En iPhone una página suena como un aviso: con el interruptor de silencio queda muda. Aquí se pide sonar como música (y al grabar la voz, lo otro).
     Dentro de otra página, que es como se ve en claude.ai, el teléfono no hace caso; ahí se deja corriendo un audio en silencio, porque mientras
     hay uno sonando lo demás también se oye. Tiene que partir con un toque */
  const sesion = t => { try { if (navigator.audioSession) navigator.audioSession.type = t; } catch (_) {} };
  const esIPhone = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform || '') && navigator.maxTouchPoints > 1); let mudito = null;
  function destapar(si = true) {
    if (!esIPhone || (navigator.audioSession && navigator.audioSession.type !== 'auto')) return; if (!si) { if (mudito) mudito.pause(); return; }
    if (!mudito) { const n = 8000, b = new Uint8Array(44 + n * 2), v = new DataView(b.buffer), t = (i, s) => { for (let k = 0; k < s.length; k++) b[i + k] = s.charCodeAt(k); }; t(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); t(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, n, true); v.setUint32(28, n * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); t(36, 'data'); v.setUint32(40, n * 2, true); mudito = new Audio(URL.createObjectURL(new Blob([b], { type: 'audio/wav' }))); mudito.loop = true; mudito.setAttribute('playsinline', ''); mudito.setAttribute('x-webkit-airplay', 'deny'); mudito.disableRemotePlayback = true; }
    if (mudito.paused) mudito.play().catch(() => {});
  }

  function iniciar() {
    if (iniciando) return iniciando; sesion('playback');
    iniciando = (async () => {
      const AC = window.AudioContext || window.webkitAudioContext; ctx = new AC({ latencyHint: 'interactive' });
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      try { if (!ctx.audioWorklet || !window.AudioWorkletNode) throw 0; await ctx.audioWorklet.addModule('js/plato-dsp.js'); }
      catch (_) { respaldo = true; await new Promise((si, no) => { const s = document.createElement('script'); s.src = 'js/plato-dsp.js'; s.onload = si; s.onerror = () => no(new Error('No se pudo cargar el motor de sonido')); document.head.append(s); }); }
      nodos.suma = ganancia(1); nodos.alza1 = filtro('highpass', 10, -3); nodos.alza2 = filtro('highpass', 10, 2); nodos.master = ganancia(mez.master);
      const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -4; lim.knee.value = 3; lim.ratio.value = 16; lim.attack.value = 0.002; lim.release.value = 0.12;
      nodos.ojo = ctx.createAnalyser(); nodos.ojo.fftSize = 2048; nodos.graba = ctx.createMediaStreamDestination();
      nodos.recto = ganancia(1); fila(nodos.suma, nodos.alza1, nodos.alza2, nodos.master, lim, nodos.ojo, nodos.recto, ctx.destination); lim.connect(nodos.graba);
      const conv = ctx.createConvolver(); conv.buffer = impulso(2.6); nodos.sala = ganancia(1); fila(nodos.sala, filtro('highpass', 220, 0), conv, ganancia(1.5), nodos.master);
      nodos.alzaSala = ganancia(0); fila(nodos.alza2, nodos.alzaSala, nodos.sala);
      // soplido que acompaña al gesto de levantar la mano
      const r = ctx.createBufferSource(), rb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), rd = rb.getChannelData(0); for (let i = 0; i < rd.length; i++) rd[i] = Math.random() * 2 - 1;
      r.buffer = rb; r.loop = true; nodos.soploF = filtro('bandpass', 400, 1.2); nodos.soplo = ganancia(0); fila(r, nodos.soploF, nodos.soplo, nodos.master); r.start();
      await armarCanal('A'); await armarCanal('B');
      const g = await fuente('rejilla'); nodos.rej = g; nodos.pPb = filtro('lowpass', 21000, 1); nodos.pPa = filtro('highpass', 10, 1); nodos.pVol = ganancia(mez.pads); fila(g.salida, nodos.pPb, nodos.pPa, nodos.pVol, nodos.suma);
      if (respaldo) globalThis.__respaldo = true;
      listo = true; IDS.forEach(id => ['vol', 'alt', 'med', 'gra', 'fil', 'eco', 'sala', 'corte'].forEach(k => aplicar(k, id))); aplicar('cruce'); aplicar('master'); aplicar('padsFil');
      if (oido.on) oirAntes({}); avisar('listo');
    })();
    return iniciando;
  }

  /* el estudio usa la misma salida, sin pasar por la mezcla de los platos. Devuelve cómo darle órdenes */
  async function enchufar(archivo, nombre, clase, recibe) {
    await iniciar(); let sale, orden;
    if (!respaldo) { await ctx.audioWorklet.addModule(archivo); const n = new AudioWorkletNode(ctx, nombre, { numberOfInputs: 1, channelCount: 1, channelCountMode: 'explicit', outputChannelCount: [2] }); n.port.onmessage = e => recibe(e.data); sale = n; orden = (m, t) => n.port.postMessage(m, t || []); orden.nodo = n; }
    else { await new Promise((si, no) => { const s = document.createElement('script'); s.src = archivo; s.onload = si; s.onerror = () => no(new Error('No se pudo cargar el estudio')); document.head.append(s); }); const d = new globalThis[clase](ctx.sampleRate, recibe), n = ctx.createScriptProcessor(1024, 1, 2); n.onaudioprocess = e => d.procesar(e.outputBuffer.getChannelData(0), e.outputBuffer.getChannelData(1), 1024, e.inputBuffer.getChannelData(0)); sale = n; orden = m => m.o === 'lista' ? m.l.forEach(x => d.orden(x)) : d.orden(m); orden.nodo = n; }
    sale.connect(nodos.ojo); return orden;
  }

  /* ---------- controles ---------- */
  const curvaEq = v => v < 0.5 ? Math.pow(v * 2, 1.8) : 1 + (v - 0.5) * 2;
  function filtroDoble(pb, pa, v) {
    const d = 0.03; let lo = 21000, hi = 10, q = 0.5;
    if (v < 0.5 - d) { const u = (0.5 - d - v) / (0.5 - d); lo = 19000 * Math.pow(95 / 19000, u); q = 1 + 4 * u; }
    if (v > 0.5 + d) { const u = (v - 0.5 - d) / (0.5 - d); hi = 24 * Math.pow(6500 / 24, u); q = 1 + 4 * u; }
    ir(pb.frequency, lo, 0.02); ir(pa.frequency, hi, 0.02); ir(pb.Q, q, 0.03); ir(pa.Q, q, 0.03);
  }
  const ladoDe = (id, x) => mez.filo ? entre((id === 'A' ? 1 - x : x) / 0.07, 0, 1) : Math.pow(entre((id === 'A' ? 1 - x : x) * 2, 0, 1), 0.9);

  /* ---------- escuchar antes en audífonos ----------
     Una página no puede elegir por qué salida suena, así que se hace como en los controladores chicos: con un cable que separa los dos lados.
     Por el izquierdo sale la mezcla, hacia el parlante, y por el derecho lo que todavía no suena afuera, hacia tus audífonos.
     Lo que se graba no cambia: sigue siendo la mezcla en estéreo.
     cual: 'auto' (la que no está sonando afuera), 'A' o 'B' · mezcla: cuánto se oye también de lo de afuera · todo: en el Estudio, los dos lados llevan lo mismo */
  const oido = { on: false, vol: 0.7, mezcla: 0.3, cual: 'auto', todo: false, A: 0, B: 0, m: 0 };
  function armarOido() {
    const o = nodos.oido = { A: ganancia(0), B: ganancia(0), suma: ganancia(1), lim: ctx.createDynamicsCompressor(), vol: ganancia(0), mezcla: ganancia(0), lados: ctx.createChannelMerger(2), paso: ganancia(0) };
    o.lim.threshold.value = -4; o.lim.knee.value = 3; o.lim.ratio.value = 16; o.lim.attack.value = 0.002; o.lim.release.value = 0.12; // el mismo de la mezcla: así las dos llegan juntas
    IDS.forEach(id => fila(nodos[id].pa, o[id], o.suma)); fila(o.suma, o.lim, o.vol); fila(nodos.ojo, o.mezcla, o.vol); nodos.ojo.connect(o.lados, 0, 0); o.vol.connect(o.lados, 0, 1); fila(o.lados, o.paso, ctx.destination);
  }
  const alAire = id => Math.pow(mez[id].vol, 1.6) * ladoDe(id, mez.cruce);
  function afinarOido(ya) { // mientras una va saliendo al aire, se va yendo de los audífonos
    const o = nodos.oido; if (!o || !oido.on) return; let m = 0; for (const id of IDS) { const v = oido.todo ? 0 : oido.cual === 'auto' ? entre((0.6 - alAire(id)) / 0.5, 0, 1) : oido.cual === id ? 1 : 0; if (ya || Math.abs(v - oido[id]) > 0.004) { oido[id] = v; ir(o[id].gain, v, 0.02); } if (est[id].girando || est[id].previa) m = Math.max(m, v); }
    if (prueba) m = 1; const z = Math.max(oido.mezcla, 1 - m); if (ya || Math.abs(z - oido.m) > 0.004) { oido.m = z; ir(o.mezcla.gain, z, 0.08); } // si no hay nada que adelantar, se oye la mezcla
  }
  function oirAntes(op) {
    Object.assign(oido, op); if (!listo) return; if (oido.on && !nodos.oido) armarOido(); const o = nodos.oido; if (!o) return;
    ir(nodos.recto.gain, oido.on ? 0 : 1, 0.008); ir(o.paso.gain, oido.on ? 1 : 0, 0.008); ir(o.vol.gain, Math.pow(oido.vol, 1.6) * 1.2, 0.03); afinarOido(true);
  }
  /* tres pitidos por un solo lado, para saber qué quedó conectado dónde */
  function probarLado(l) { if (!listo || !nodos.oido) return; const g = ganancia(0), s = ctx.createOscillator(), t = ctx.currentTime + 0.05; s.frequency.value = l ? 880 : 440; for (let i = 0; i < 3; i++) { g.gain.setTargetAtTime(0.22, t + i * 0.3, 0.008); g.gain.setTargetAtTime(0, t + i * 0.3 + 0.16, 0.02); } s.connect(g); g.connect(nodos.oido.lados, 0, l); s.start(t); s.stop(t + 1.1); s.onended = () => g.disconnect(); }

  function aplicar(k, id, en) { // en: a qué hora exacta, si no es altiro
    if (!listo) return; const c = nodos[id], m = id && mez[id];
    switch (k) {
      case 'vol': ir(c.fader.gain, Math.pow(m.vol, 1.6)); break;
      case 'alt': ir(c.gA.gain, curvaEq(m.alt)); break;
      case 'med': ir(c.gM.gain, curvaEq(m.med)); break;
      case 'gra': ir(c.gG.gain, curvaEq(m.gra)); break;
      case 'fil': filtroDoble(c.pb, c.pa, m.fil); break;
      case 'eco': tiempoEco(id); ir(c.eIn.gain, m.eco, 0.02); ir(c.vuelta.gain, 0.42 + 0.26 * m.eco, 0.05); break;
      case 'sala': ir(c.sIn.gain, m.sala * 0.9, 0.03); break;
      case 'corte': c.f.orden({ o: 'corte', v: m.corte }); break;
      case 'cruce': IDS.forEach(i => ir(nodos[i].lado.gain, ladoDe(i, mez.cruce), mez.filo || en ? 0.002 : 0.01, en)); break;
      case 'master': ir(nodos.master.gain, Math.pow(mez.master, 1.5) * 1.15); break;
      case 'pads': ir(nodos.pVol.gain, Math.pow(mez.pads, 1.5)); break;
      case 'padsFil': filtroDoble(nodos.pPb, nodos.pPa, mez.padsFil); break;
    }
  }
  /* op.solo: lo está moviendo la mezcla automática. Si no, lo moviste tú, y ella tiene que saberlo */
  function poner(k, id, v, op) { if (id) mez[id][k] = v; else mez[k] = v; aplicar(k === 'filo' ? 'cruce' : k, id, op && op.en); if (!op || !op.solo) avisar('toca', { k, id }); }

  function tiempoEco(id) { const e = est[id], c = nodos[id]; if (!c) return; const t = entre(60 / (e.bpm * Math.max(0.4, e.tempo)) * 0.75, 0.05, 2.5); if (Math.abs((c.tEco || 0) - t) > 0.0004) { c.tEco = t; ir(c.eco.delayTime, t, 0.04); } }

  /* Levantar la mano: la música se va cerrando. Bajarla: cae justo en el próximo pulso. */
  let alzaAntes = 0;
  function alzar(h, dos) {
    h = entre(h, 0, 1); mez.alza = h; if (!listo) return; const t = ctx.currentTime;
    if (h > 0) { [nodos.alza1.frequency, nodos.alza2.frequency].forEach(p => { if (!alzaAntes) p.cancelScheduledValues(t); p.setTargetAtTime(24 * Math.pow(1500 / 24, h), t, 0.05); }); ir(nodos.alza2.Q, 2 + 6 * h, 0.05); ir(nodos.soploF.frequency, 500 * Math.pow(14, h), 0.05); ir(nodos.soplo.gain, h * h * 0.07, 0.05); ir(nodos.alzaSala.gain, dos ? h * 0.6 : 0, 0.08); }
    else if (alzaAntes) {
      const c = proximoPulso(); [nodos.alza1.frequency, nodos.alza2.frequency].forEach(p => p.setTargetAtTime(10, c, 0.004));
      nodos.soplo.gain.setTargetAtTime(0, c, 0.01); nodos.alzaSala.gain.setTargetAtTime(0, c, 0.05); nodos.alza2.Q.setTargetAtTime(2, c, 0.05);
      avisar('caida', (c - t) * 1000);
    }
    alzaAntes = h;
  }
  function lider() { const v = IDS.filter(i => est[i].girando); return v.find(i => !est[i].sigue) || v[0] || null; }
  function proximoPulso() {
    const id = lider(); if (!id) return ctx.currentTime; const e = est[id], f = fase(id), r = 1 - (f - Math.floor(f)); if (r > 0.88) return ctx.currentTime;
    return ctx.currentTime + r * 60 / (e.bpm * Math.max(0.3, e.tempo));
  }

  /* ---------- lo que cuentan los platos ---------- */
  function recibir(m) {
    if (m.tipo === 'estado') { const e = est[m.id]; if (!e.cargando) { e.pos = m.pos; e.vel = m.vel; e.girando = m.girando; e.previa = m.previa; e.sigue = m.sigue; if (e.tempo !== m.tempo) { e.tempo = m.tempo; if (mez[m.id].eco) tiempoEco(m.id); } e.pico = Math.max(m.pico, e.pico * 0.86); e.bucle = m.bucle; e.t = m.t; } if (m.id === 'B') { if (oido.on) afinarOido(); avisar('latido'); } }
    else if (m.tipo === 'cue') est[m.id].cue = m.v;
    else if (m.tipo === 'rejilla') { rej.activo = m.activo; rej.espera = m.espera; rej.beat = m.beat; rej.corre = m.corre; rej.cortes = m.cortes; rej.bpm = m.bpm; rej.pico = Math.max(m.pico, rej.pico * 0.86); revisarTempo(); }
    else avisar(m.tipo, m);
  }
  /* posición suave entre un aviso y el siguiente */
  function posicion(id) { const e = est[id]; if (!ctx || !e.vel) return e.pos; return e.pos + e.vel * ctx.sampleRate * entre(ctx.currentTime - e.t, 0, 0.06); }
  function fase(id) { const e = est[id]; return (posicion(id) - e.ini) / ((ctx ? ctx.sampleRate : 44100) * 60 / e.bpm); }
  const bpmReal = id => est[id].bpm * est[id].tempo;

  function orden(id, m, t) { if (listo) nodos[id].f.orden(m, t); }

  const MEDIDA = 5; // versión de la medición: si mejora, las canciones guardadas se vuelven a medir
  /* abre el sonido de un tema; si es un archivo nuevo, además mide su tempo y dibuja su onda */
  async function leer(pista, sr) { const a = adelanto && adelanto.pista === pista ? adelanto.p : null; if (a) { adelanto = null; const d = await a; if (d) return d; } return abrirSonidoDe(pista, sr); }
  async function abrirSonidoDe(pista, sr) {
    if (!pista.archivo) return pedir({ tipo: 'tema', id: pista.id, sr, guarda: !!pista.comienzo });
    const b = await ctx.decodeAudioData(await pista.archivo.arrayBuffer()), L = b.getChannelData(0).slice(), R = b.numberOfChannels > 1 ? b.getChannelData(1).slice() : L.slice();
    const v = !pista.onda || pista.vieja; return !v && pista.golpes && pista.gan && pista.sr === sr ? { L, R } : pedir({ tipo: v ? 'analizar' : 'golpes', L, R, sr, nota: !!pista.notaFija }, [L.buffer, R.buffer]);
  }
  function anotar(pista, d, sr) {
    if (pista.onda && pista.sr && pista.sr !== sr) { const k = sr / pista.sr; pista.ini *= k; pista.largo = d.L.length; pista.hot = (pista.hot || []).map(h => h && { ...h, pos: h.pos * k }); } // guardada con otra tarjeta de sonido
    pista.sr = sr; if (d.golpes) pista.golpes = d.golpes; if (d.gan) { pista.gan = d.gan; pista.bajo = d.bajo || 0; } if (pista.onda && !pista.vieja || !d.onda) return; const nueva = !pista.onda; pista.vieja = false; if (d.nota !== undefined && !pista.notaFija) pista.nota = d.nota;
    pista.onda = d.onda; const mia = pista.exacto || !nueva && pista.fijo; if (nueva || !pista.fijo) { pista.bpm = pista.exacto || d.bpm; pista.ini = pista.exacto ? 0 : d.ini; } else { const B = sr * 240 / pista.bpm; pista.ini -= Math.floor((pista.ini + 0.03 * sr) / B) * B; } /* antes el 1 quedaba donde lo marcaste, y lo de más atrás no se contaba */ pista.seguro = mia || d.seguro === undefined ? 1 : d.seguro; pista.mapa = (mia ? !pista.exacto && pista.mapa : d.mapa) || null; /* si tú corregiste el ritmo, manda lo tuyo. exacto: la hiciste en el estudio, así que su tempo no hay que adivinarlo */ pista.largo = d.L.length; pista.va = MEDIDA; pista.hot = pista.hot || (d.marcas ? d.marcas.map(m => ({ pos: d.ini + m.pulso * sr * 60 / d.bpm, nombre: m.nombre })) : [null, null, null, null]);
  }
  /* mide una canción sin ponerla en un plato, para saber si calza antes de usarla */
  async function estudiar(pista) { if (pista.onda && !pista.vieja) return; await iniciar(); const sr = ctx.sampleRate; anotar(pista, await leer(pista, sr), sr); }

  /* deja lista de antemano la canción que probablemente sigue: así "Otro tema" responde al tiro. Guarda una sola, para no llenar la memoria */
  let adelanto = null;
  function adelantar(pista) {
    if (!listo || !pista || (adelanto && adelanto.pista === pista) || IDS.some(i => est[i].pista === pista || est[i].cargando) || ocupado(0) || (pista.archivo && pista.archivo.size > 3e7)) return; const sr = ctx.sampleRate, yo = { pista };
    yo.p = abrirSonidoDe(pista, sr).then(d => { anotar(pista, d, sr); return d; }).catch(() => { if (adelanto === yo) adelanto = null; return null; }); adelanto = yo;
  }

  async function cargar(id, pista) {
    await iniciar(); const e = est[id], marca = {}; e.turno = marca; e.cargando = true; e.girando = false; e.vel = 0; e.pista = pista; avisar('cargando', { id, pista });
    orden(id, { o: 'pausar' });
    try {
      const sr = ctx.sampleRate, d = await leer(pista, sr); anotar(pista, d, sr); if (e.turno !== marca) return;
      const cue = Math.max(0, pista.ini);
      Object.assign(e, { pos: cue, vel: 0, girando: false, cue, bpm: pista.bpm, ini: pista.ini, largo: pista.largo, tempo: 1, bucle: null, cargando: false });
      orden(id, { o: 'cargar', L: d.L, R: d.R, bpm: pista.bpm, ini: pista.ini, cue, golpes: pista.golpes, gan: pista.gan || 1 }, [...new Set([d.L.buffer, d.R.buffer])]);
      tiempoEco(id); avisar('cargado', { id, pista });
    } catch (err) { if (e.turno === marca) { e.cargando = false; e.pista = null; } avisar('error', { id, pista, err }); }
  }

  let haciendoPads = null; // se piden de varios lados, pero se preparan una sola vez
  const cargarPads = () => haciendoPads || (haciendoPads = prepararPads().catch(e => { haciendoPads = null; throw e; }));
  async function prepararPads() { await iniciar(); const r = await pedir({ tipo: 'pads', sr: ctx.sampleRate }, null, true), p = r.pads, t = new Set(); rej.nombres = p.golpes.map(g => g.nombre); p.bucles.concat(p.golpes).forEach(b => { t.add(b.L.buffer); t.add(b.R.buffer); }); nodos.rej.orden({ o: 'cargar', bpm: p.bpm, bucles: p.bucles, golpes: p.golpes }, [...t]); rej.lista = true; avisar('pads'); }
  const pad = m => { if (listo && (rej.lista || m.o === 'parar' || m.o === 'cuantizar')) nodos.rej.orden(m); };

  /* ---------- cortes: pedazos de tus canciones en los pads ----------
     corte: { L, R (enteros de 16 bits, con un poco de sonido de más a cada lado), sr, antes, dura, bpm, pulsos, bucle, g } */
  const cortes = new Array(16).fill(null); // { c, t: tempo de su segunda versión }
  const versionDe = (c, r, bucle) => pedir({ tipo: 'corte', L: c.L, R: c.R, sr: c.sr, srF: ctx.sampleRate, antes: c.antes, dura: c.dura, r, bucle: bucle === undefined ? c.bucle : bucle }, null, true);
  const doble = (bpm, natural) => { const z = Math.log2(bpm / natural); return z > 0.5 ? 2 : z < -0.5 ? 0.5 : 1; }, distancia = (a, b) => Math.abs(Math.log2(a / b));
  async function ponerCorte(i, c) {
    await iniciar(); const yo = cortes[i] = c ? { c, t: 0 } : null; if (!c) { nodos.rej.orden({ o: 'corte', v: i }); return; }
    const s = await versionDe(c, 1); if (cortes[i] !== yo) return;
    nodos.rej.orden({ o: 'corte', v: i, cual: 0, bpm: c.bpm, pulsos: c.pulsos, L: s.L, R: s.R, g: c.g, bucle: c.bucle, desde: c.desde, libre: !!c.libre }, [s.L.buffer, s.R.buffer]); yo.puesto = true;
    await estirarCorte(i, rej.bpm);
  }
  /* hace la versión de un corte para el tempo de ahora, si la original quedaría muy aguda o muy grave */
  async function estirarCorte(i, bpm) {
    const yo = cortes[i]; if (!yo || !yo.puesto || yo.c.libre) return; const c = yo.c, k = doble(bpm, c.bpm), r = bpm / (c.bpm * k); if (distancia(r, 1) < 0.02 || (yo.t && distancia(bpm, yo.t) < 0.02)) return;
    const s = await versionDe(c, r); if (cortes[i] !== yo) return; yo.t = bpm; nodos.rej.orden({ o: 'corte', v: i, cual: 1, bpm, pulsos: c.pulsos * k, L: s.L, R: s.R }, [s.L.buffer, s.R.buffer]);
  }
  /* cuando cambia el tempo de la mesa, los pads se rehacen en el tempo nuevo para que no cambien de tono */
  let visto = 124, tVisto = 0, rehaciendo = false, juego = 0;
  async function revisarTempo() {
    const t = performance.now(), bpm = rej.bpm; if (distancia(bpm, visto) > 0.004) { visto = bpm; tVisto = t; } if (rehaciendo || t - tVisto < 350 || t - (revisarTempo.t || 0) < 200) return; revisarTempo.t = t; rehaciendo = true;
    try {
      for (let i = 0; i < 16; i++) if (cortes[i]) await estirarCorte(i, bpm);
      if (rej.lista && (rej.enUso || rej.activo.some(x => x >= 0)) && distancia(bpm, 124) > 0.035 && (!juego || distancia(bpm, juego) > 0.02)) { const b = (await pedir({ tipo: 'juego', sr: ctx.sampleRate, bpm }, null, true)).bucles; juego = bpm; nodos.rej.orden({ o: 'juego', bpm, bucles: b }, [...new Set(b.flatMap(x => [x.L.buffer, x.R.buffer]))]); }
    } catch (_) { /* sigue sonando la versión que ya estaba */ } finally { rehaciendo = false; }
  }
  const tocarCorte = i => { if (listo && cortes[i]) nodos.rej.orden({ o: 'tocar', v: i }); };
  /* el sonido completo de una canción, para elegir de dónde cortar */
  async function abrirCancion(pista) { await iniciar(); const sr = ctx.sampleRate, d = await leer(pista, sr); anotar(pista, d, sr); return { L: d.L, R: d.R, sr }; }
  /* el sonido completo de un archivo corto que metiste */
  async function abrirSonido(archivo) { await iniciar(); const b = await ctx.decodeAudioData(await archivo.arrayBuffer()), L = b.getChannelData(0); return { L, R: b.numberOfChannels > 1 ? b.getChannelData(1) : L, sr: b.sampleRate }; }
  /* escucha previa de un corte, por la salida de los pads */
  let prueba = null;
  function callar() { if (!prueba) return; const p = prueba; prueba = null; p.nodo.onended = null; p.g.gain.setTargetAtTime(0, ctx.currentTime, 0.004); p.nodo.stop(ctx.currentTime + 0.03); }
  async function escuchar(c, alTerminar) {
    await iniciar(); const s = await versionDe(c, 1); callar(); const b = ctx.createBuffer(2, s.L.length, ctx.sampleRate); b.copyToChannel(s.L, 0); b.copyToChannel(s.R, 1);
    const nodo = ctx.createBufferSource(), g = ganancia(c.g * 0.8); nodo.buffer = b; nodo.loop = c.bucle; fila(nodo, g, oido.on && !oido.todo ? nodos.oido.suma : nodos.pPb); /* con audífonos aparte, lo que estás probando no sale al aire */ const yo = prueba = { nodo, g, t0: ctx.currentTime, dura: b.duration, bucle: c.bucle }; nodo.onended = () => { if (prueba === yo) prueba = null; alTerminar && alTerminar(); }; nodo.start(); return yo;
  }
  const avancePrueba = () => { if (!prueba) return -1; const x = (ctx.currentTime - prueba.t0) / prueba.dura; return prueba.bucle ? x - Math.floor(x) : Math.min(1, x); };

  const forma = new Float32Array(1024);
  function osciloscopio() { if (!listo) return null; nodos.ojo.getFloatTimeDomainData(forma); return forma; }

  /* ---------- grabación ---------- */
  let grab = null;
  function grabar(lienzo) {
    if (grab || !listo || !window.MediaRecorder) return false;
    const audio = nodos.graba.stream.getAudioTracks(), video = lienzo && lienzo.captureStream ? lienzo.captureStream(30).getVideoTracks() : [];
    // MP4 con H.264 es lo que aceptan TikTok, Instagram y YouTube; si el navegador no puede, WebM
    const una = (pistas, tipos, bits) => {
      for (const tipo of tipos) { if (!MediaRecorder.isTypeSupported(tipo)) continue; try { const r = new MediaRecorder(new MediaStream(pistas), Object.assign({ mimeType: tipo }, bits)), p = []; r.ondataavailable = e => e.data.size && p.push(e.data); const fin = new Promise(s => { r.onstop = () => s(new Blob(p, { type: tipo.split(';')[0] })); }); r.start(1000); return { r, fin, tipo }; } catch (_) { /* prueba el siguiente formato */ } }
      return null;
    };
    grab = { ini: performance.now(), video,
      v: video.length ? una([...video, ...audio], ['video/mp4;codecs=avc1.640033,mp4a.40.2', 'video/mp4;codecs=avc1.4D0033,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'], { videoBitsPerSecond: 8e6, audioBitsPerSecond: 192000 }) : null,
      a: una(audio, ['audio/mp4;codecs=mp4a.40.2', 'audio/webm;codecs=opus', 'audio/webm'], { audioBitsPerSecond: 192000 }) };
    return !!(grab.v || grab.a) || !(grab = null);
  }
  async function detener() {
    if (!grab) return null; const g = grab; grab = null; const seg = (performance.now() - g.ini) / 1000;
    [g.v, g.a].forEach(x => x && x.r.state !== 'inactive' && x.r.stop()); const r = { seg, video: g.v && await g.v.fin, audio: g.a && await g.a.fin }; g.video.forEach(t => t.stop()); return r;
  }

  return {
    IDS, MEDIDA, mez, est, rej, oido, oirAntes, probarLado, sesion, destapar, iniciar, poner, aplicar, orden, cargar, adelantar, estudiar, cargarPads, pad, ponerCorte, tocarCorte, abrirCancion, abrirSonido, enchufar, escuchar, callar, avancePrueba, alzar, posicion, fase, bpmReal, lider, osciloscopio, grabar, detener, pedir,
    en: (n, f) => { (oyentes[n] || (oyentes[n] = [])).push(f); },
    grabando: () => grab ? (performance.now() - grab.ini) / 1000 : 0,
    get mudito() { return mudito; }, get listo() { return listo; }, get ctx() { return ctx; }, get sr() { return ctx ? ctx.sampleRate : 44100; }, get respaldo() { return respaldo; }
  };
})();
