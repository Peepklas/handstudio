/* mesas.js: las cuatro mesas. Cada una imita un TIPO de equipo (no una marca):
   controlador todo en uno, cabina de club, tornamesas con mezclador y pads.
   Medidas en unidades de mesa: 1560 de ancho por 600 de alto. */
const Mesas = (() => {
  'use strict';
  const ANCHO = 1560, ALTO = 600, TAU = Math.PI * 2, TINTA = '#121214', HUESO = '#f7f6f2';
  const COLORES = ['#ff5b3a', '#ffb21e', '#3fa9ff', '#ff86b8', '#a99bff', '#2cc8c3', '#e3dc30', '#f7f6f2'];
  const FUENTE = 'Archivo, "Arial Narrow", Arial, sans-serif', NUM = '"Chivo Mono", ui-monospace, Consolas, monospace';
  let escala = 1; // píxeles de pantalla por unidad: sirve para que los rótulos nunca queden diminutos
  const entre = (x, a, b) => x < a ? a : x > b ? b : x;

  /* ---------- herramientas de dibujo ---------- */
  function rr(g, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
  const circ = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, TAU); };
  function mezcla(a, b, t) { const h = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)), p = h(a), q = h(b); return '#' + p.map((v, i) => Math.round(v + (q[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
  function letra(g, t, x, y, tam, o) {
    const p = Object.assign({ peso: 600, ancho: 'semi-condensed', alin: 'center', color: TINTA, base: 'middle', max: 0, fijo: false, num: false, crece: 1.45 }, o);
    const s = p.fijo ? tam : entre(12 / escala, tam, tam * p.crece); g.font = p.num ? `${p.peso} ${s}px ${NUM}` : `${p.ancho} ${p.peso} ${s}px ${FUENTE}`;
    g.textAlign = p.alin; g.textBaseline = p.base; g.fillStyle = p.color; if (p.max) { const w = g.measureText(t).width; if (w > p.max) { g.save(); g.translate(x, y); g.scale(p.max / w, 1); g.fillText(t, 0, 0); g.restore(); return p.max; } } g.fillText(t, x, y); return p.max ? Math.min(p.max, g.measureText(t).width) : 0;
  }
  function placa(g, x, y, w, h, r, c1, c2, o) {
    const p = Object.assign({ sombra: 1, luz: 'rgba(255,255,255,.6)', canto: 'rgba(0,0,0,.28)' }, o);
    if (p.sombra) { g.fillStyle = 'rgba(12,8,14,.32)'; rr(g, x + 9, y + 13, w, h, r); g.fill(); }
    const d = g.createLinearGradient(x, y, x + w * 0.3, y + h); d.addColorStop(0, c1); d.addColorStop(1, c2); g.fillStyle = d; rr(g, x, y, w, h, r); g.fill();
    g.save(); rr(g, x, y, w, h, r); g.clip(); g.lineWidth = 5; g.strokeStyle = p.luz; rr(g, x - 1, y - 1, w + 12, h + 12, r); g.stroke(); g.strokeStyle = p.canto; rr(g, x - 12, y - 12, w + 13, h + 13, r); g.stroke(); g.restore();
  }
  function hundido(g, x, y, w, h, r, c, o) { const p = Object.assign({ s: 'rgba(0,0,0,.28)', l: 'rgba(255,255,255,.5)' }, o); g.fillStyle = c; rr(g, x, y, w, h, r); g.fill(); g.save(); rr(g, x, y, w, h, r); g.clip(); g.lineWidth = 5; g.strokeStyle = p.s; rr(g, x - 1, y - 1, w + 14, h + 14, r); g.stroke(); g.restore(); g.lineWidth = 1.5; g.strokeStyle = p.l; g.beginPath(); g.moveTo(x + r, y + h + 1); g.lineTo(x + w - r, y + h + 1); g.stroke(); }
  function tornillo(g, x, y, c, l) { g.fillStyle = 'rgba(0,0,0,.35)'; circ(g, x + 1, y + 2, 7); g.fill(); g.fillStyle = c; circ(g, x, y, 7); g.fill(); g.strokeStyle = l; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 4, y - 2); g.lineTo(x + 4, y + 2); g.stroke(); }

  /* ---------- estilos ---------- */
  const E = {
    controlador: { tinta: TINTA, tenue: 'rgba(18,18,20,.62)', riel: 'rgba(18,18,20,.2)', perilla: ['#3a3a3f', '#141416'], aguja: '#fff', tapa: ['#46464b', '#1a1a1d'], ranura: '#17171a', goma: ['#f9f8f5', '#d3d1cb'], gomaTxt: TINTA, borde: 'rgba(18,18,20,.35)', marca: '#ff5b3a' },
    club: { tinta: '#f3f2ee', tenue: 'rgba(243,242,238,.66)', riel: 'rgba(255,255,255,.2)', perilla: ['#55555b', '#1d1d20'], aguja: '#fff', tapa: ['#e9e8e4', '#a9a8a4'], ranura: '#050506', goma: ['#3b3b40', '#26262a'], gomaTxt: '#f3f2ee', borde: 'rgba(0,0,0,.6)', marca: '#fff' },
    vinilo: { tinta: '#f3f2ee', tenue: 'rgba(243,242,238,.7)', riel: 'rgba(255,255,255,.22)', perilla: ['#f2f1ee', '#b3b2ae'], aguja: TINTA, tapa: ['#f7f6f2', '#b9b8b4'], ranura: '#050506', goma: ['#3b3b40', '#26262a'], gomaTxt: '#f3f2ee', borde: 'rgba(0,0,0,.6)', marca: '#fff' },
    pads: { tinta: '#f3f2ee', tenue: 'rgba(243,242,238,.68)', riel: 'rgba(255,255,255,.2)', perilla: ['#e8e7e3', '#a6a5a1'], aguja: TINTA, tapa: ['#f7f6f2', '#b9b8b4'], ranura: '#050506', goma: ['#3d3d43', '#28282c'], gomaTxt: '#f3f2ee', borde: 'rgba(0,0,0,.6)', marca: '#fff' }
  };

  /* ---------- controles: parte fija ---------- */
  const tapaDe = c => [c.tw || (c.tipo === 'cruce' ? 46 : 62), c.th || (c.tipo === 'cruce' ? 62 : 38)]; // lo que se toma de un volumen
  const A0 = Math.PI * 0.75, A1 = Math.PI * 2.25;
  function fijoDe(g, c, e) {
    if (c.tipo === 'perilla') {
      g.lineCap = 'round'; g.lineWidth = Math.max(4, c.r * 0.12); g.strokeStyle = e.riel; g.beginPath(); g.arc(c.x, c.y, c.r * 1.19, A0, A1); g.stroke();
      if (c.neutro === 0.5) { g.fillStyle = e.tinta; circ(g, c.x, c.y - c.r * 1.19, 3.2); g.fill(); }
      g.fillStyle = 'rgba(0,0,0,.3)'; circ(g, c.x + c.r * 0.12, c.y + c.r * 0.2, c.r); g.fill();
      if (c.et) letra(g, c.et, c.x, c.y + c.r * 1.19 + (c.te ? c.te * 0.72 : 12), c.te || 17, { color: e.tinta, max: c.anchoEt || 104, crece: 1.2 });
    } else if (c.tipo === 'fader') {
      g.strokeStyle = e.riel; g.lineWidth = 2; for (let i = 0; i <= 10; i++) { const y = c.y1 + (c.y2 - c.y1) * i / 10, l = i % 5 ? 12 : 20; g.beginPath(); g.moveTo(c.x - 13 - l, y); g.lineTo(c.x - 13, y); g.moveTo(c.x + 13, y); g.lineTo(c.x + 13 + l, y); g.stroke(); }
      hundido(g, c.x - 6, c.y1 - 12, 12, c.y2 - c.y1 + 24, 6, e.ranura); if (c.et) letra(g, c.et, c.x, c.y2 + (c.te ? c.th / 2 + c.te * 0.8 : 46), c.te || 18, { color: c.tinta || e.tinta, max: 110, crece: c.te ? 1 : 1.45 });
    } else if (c.tipo === 'cruce') {
      g.strokeStyle = c.sinLetras ? 'rgba(18,18,20,.3)' : e.riel; g.lineWidth = 2; for (let i = 0; i <= 10; i++) { const x = c.x1 + (c.x2 - c.x1) * i / 10, l = i === 5 ? 18 : 10; g.beginPath(); g.moveTo(x, c.y - 14 - l); g.lineTo(x, c.y - 14); g.stroke(); }
      hundido(g, c.x1 - 14, c.y - 6, c.x2 - c.x1 + 28, 12, 6, e.ranura); if (!c.sinLetras) { letra(g, 'A', c.x1 - 44, c.y, 24, { color: e.tinta, peso: 800 }); letra(g, 'B', c.x2 + 44, c.y, 24, { color: e.tinta, peso: 800 }); }
    } else if (c.tipo === 'boton' && c.redondo) { g.fillStyle = 'rgba(0,0,0,.3)'; circ(g, c.x + 4, c.y + 6, c.r + 3); g.fill(); }
    else if (!c.propio && (c.tipo === 'boton' || c.tipo === 'pad')) { g.fillStyle = 'rgba(0,0,0,.26)'; rr(g, c.x - c.w / 2 + 3, c.y - c.h / 2 + 5, c.w, c.h, 9); g.fill(); }
  }

  /* ---------- controles: parte que se mueve ---------- */
  const ICONOS = {
    play: (g, x, y, r) => { g.beginPath(); g.moveTo(x - r * 0.62, y - r * 0.62); g.lineTo(x - r * 0.02, y); g.lineTo(x - r * 0.62, y + r * 0.62); g.closePath(); g.fill(); g.fillRect(x + r * 0.16, y - r * 0.6, r * 0.2, r * 1.2); g.fillRect(x + r * 0.5, y - r * 0.6, r * 0.2, r * 1.2); },
    sig: (g, x, y, r) => { g.beginPath(); g.moveTo(x - r * 0.6, y - r * 0.6); g.lineTo(x + r * 0.3, y); g.lineTo(x - r * 0.6, y + r * 0.6); g.closePath(); g.fill(); g.fillRect(x + r * 0.36, y - r * 0.6, r * 0.22, r * 1.2); }
  };
  function movil(g, c, e, S) {
    const luz = S.luz && S.luz.has(c.id);
    if (c.propio) c.propio(g, S);
    else if (c.tipo === 'perilla') {
      const v = c.leer(), a = A0 + (A1 - A0) * v, n = c.neutro === undefined ? 0 : c.neutro, an = A0 + (A1 - A0) * n, col = c.color ? c.color() : e.marca;
      if (Math.abs(v - n) > 0.004) { g.lineCap = 'round'; g.lineWidth = Math.max(5, c.r * 0.16); g.strokeStyle = col; g.beginPath(); g.arc(c.x, c.y, c.r * 1.19, Math.min(a, an), Math.max(a, an)); g.stroke(); }
      const d = g.createLinearGradient(c.x - c.r, c.y - c.r, c.x + c.r * 0.6, c.y + c.r); d.addColorStop(0, e.perilla[0]); d.addColorStop(1, e.perilla[1]); g.fillStyle = d; circ(g, c.x, c.y, c.r); g.fill();
      g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,.25)'; g.beginPath(); g.arc(c.x, c.y, c.r - 1.5, Math.PI * 0.95, Math.PI * 1.7); g.stroke(); g.fillStyle = 'rgba(255,255,255,.07)'; circ(g, c.x - c.r * 0.06, c.y - c.r * 0.08, c.r * 0.66); g.fill();
      g.lineCap = 'round'; g.lineWidth = Math.max(4, c.r * 0.15); g.strokeStyle = e.aguja; g.beginPath(); g.moveTo(c.x + Math.cos(a) * c.r * 0.36, c.y + Math.sin(a) * c.r * 0.36); g.lineTo(c.x + Math.cos(a) * c.r * 0.84, c.y + Math.sin(a) * c.r * 0.84); g.stroke();
    } else if (c.tipo === 'fader' || c.tipo === 'cruce') {
      const h = c.tipo === 'cruce', v = c.leer(), x = h ? c.x1 + (c.x2 - c.x1) * v : c.x, y = h ? c.y : c.y2 + (c.y1 - c.y2) * v, [w, H] = tapaDe(c);
      if (!h && c.color) { g.strokeStyle = c.color(); g.lineWidth = 6; g.lineCap = 'round'; const y0 = c.neutro ? c.y2 + (c.y1 - c.y2) * c.neutro : c.y2; if (Math.abs(y - y0) > 6) { g.beginPath(); g.moveTo(c.x, y0); g.lineTo(c.x, y); g.stroke(); } }
      g.fillStyle = 'rgba(0,0,0,.34)'; rr(g, x - w / 2 + 5, y - H / 2 + 8, w, H, 7); g.fill();
      const d = h ? g.createLinearGradient(x - w / 2, 0, x + w / 2, 0) : g.createLinearGradient(0, y - H / 2, 0, y + H / 2); d.addColorStop(0, e.tapa[0]); d.addColorStop(0.46, e.tapa[1]); d.addColorStop(0.54, e.tapa[1]); d.addColorStop(1, e.tapa[0]); g.fillStyle = d; rr(g, x - w / 2, y - H / 2, w, H, 7); g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(0,0,0,.4)'; g.stroke();
      g.fillStyle = e.tapa[0] === '#46464b' ? '#fff' : TINTA; h ? g.fillRect(x - 2, y - H / 2 + 7, 4, H - 14) : g.fillRect(x - w / 2 + 7, y - 2, w - 14, 4);
    } else if (c.tipo === 'boton' || c.tipo === 'pad') {
      const on = c.on ? +c.on() : 0, ap = c.apretado ? 1 : 0, col = c.color ? c.color() : e.marca, dy = ap * 2.5, mar = !ap && S.marcados && S.marcados.has(c); // marcado: es el que se va a tocar
      const lleno = c.tipo === 'pad' ? c.lleno() : 0, base = c.tipo === 'pad' && lleno ? col : null;
      g.save(); g.translate(0, dy);
      if (c.redondo) {
        const d = g.createLinearGradient(c.x - c.r, c.y - c.r, c.x + c.r, c.y + c.r); d.addColorStop(0, e.goma[0]); d.addColorStop(1, e.goma[1]); g.fillStyle = on >= 1 ? col : d; circ(g, c.x, c.y, c.r); g.fill();
        g.lineWidth = 5; g.strokeStyle = on > 0 ? col : e.borde; circ(g, c.x, c.y, c.r - 1); g.stroke(); if (on >= 1) { g.lineWidth = 2; g.strokeStyle = 'rgba(0,0,0,.35)'; circ(g, c.x, c.y, c.r + 2); g.stroke(); }
        g.fillStyle = on >= 1 ? TINTA : e.gomaTxt; if (c.icono) ICONOS[c.icono](g, c.x, c.y, c.r * 0.62); else letra(g, c.et, c.x, c.y + 1, c.tam || 21, { color: on >= 1 ? TINTA : e.gomaTxt, peso: 750, max: c.r * 1.7 });
      } else {
        const x = c.x - c.w / 2, y = c.y - c.h / 2, d = g.createLinearGradient(x, y, x, y + c.h);
        if (base) { const k = on > 0 || ap ? 0 : (c.apagado || 0) * (mar ? 0.35 : 1); d.addColorStop(0, ap ? mezcla(base, '#ffffff', 0.45) : mezcla(base, '#000000', k)); d.addColorStop(1, ap ? mezcla(base, '#ffffff', 0.25) : mezcla(base, '#000000', Math.min(0.85, k + 0.07))); } else { d.addColorStop(0, e.goma[0]); d.addColorStop(1, e.goma[1]); }
        g.fillStyle = !base && on >= 1 ? col : d; rr(g, x, y, c.w, c.h, 9); g.fill(); g.lineWidth = 2; g.strokeStyle = !base && on > 0 && on < 1 ? col : e.borde; g.stroke();
        if (!base && on > 0 && on < 1) { g.lineWidth = 4; g.strokeStyle = col; rr(g, x + 3, y + 3, c.w - 6, c.h - 6, 7); g.stroke(); }
        if (base && on >= 1) { g.lineWidth = 4; g.strokeStyle = '#fff'; rr(g, x + 4, y + 4, c.w - 8, c.h - 8, 7); g.stroke(); }
        if (mar && !base) { g.fillStyle = 'rgba(255,255,255,.16)'; rr(g, x, y, c.w, c.h, 9); g.fill(); }
        if (c.tipo === 'pad' && c.espera && c.espera()) { g.lineWidth = 6; g.strokeStyle = S.parpadeo ? '#fff' : TINTA; rr(g, x + 5, y + 5, c.w - 10, c.h - 10, 6); g.stroke(); }
        const t = typeof c.et === 'function' ? c.et() : c.et, tc = base ? (c.txt ? c.txt(on || ap) : TINTA) : on >= 1 ? TINTA : e.gomaTxt; if (c.icono) { g.fillStyle = tc; ICONOS[c.icono](g, c.x, c.y, Math.min(c.w, c.h) * 0.3); } else if (t) letra(g, t, c.x, c.y + 1 - (c.sube || 0), c.tam || 18, { color: tc, peso: 650, max: c.w - 12 });
        if (c.onda) c.onda(g, tc);
      }
      g.restore();
    } else if (c.dibujar) c.dibujar(g, S);
    if (luz) { const p = 0.5 + 0.5 * Math.sin(S.t * 5); g.lineWidth = 6; g.strokeStyle = '#fff'; contorno(g, c, 8 + 6 * p); g.stroke(); g.lineWidth = 3; g.strokeStyle = TINTA; contorno(g, c, 13 + 6 * p); g.stroke(); }
  }
  /* silueta de un control, para marcarlo cuando la mano está encima */
  function contorno(g, c, m) {
    if (c.tipo === 'perilla') return circ(g, c.x, c.y, c.r * 1.3 + m); if (c.tipo === 'disco') return circ(g, c.x, c.y, c.r + m); if (c.redondo) return circ(g, c.x, c.y, c.r + m);
    const [tw, th] = tapaDe(c); if (c.tipo === 'fader') { const y = c.y2 + (c.y1 - c.y2) * c.leer(); return rr(g, c.x - tw / 2 - m, y - th / 2 - m, tw + 2 * m, th + 2 * m, 8 + m); }
    if (c.tipo === 'cruce') { const x = c.x1 + (c.x2 - c.x1) * c.leer(); return rr(g, x - tw / 2 - m, c.y - th / 2 - m, tw + 2 * m, th + 2 * m, 8 + m); }
    if (c.tipo === 'brazo') { const p = c.punta(); return circ(g, p[0], p[1], 26 * (c.k || 1) + m); }
    rr(g, c.x - c.w / 2 - m, c.y - c.h / 2 - m, c.w + 2 * m, c.h + 2 * m, 9 + m);
  }
  /* distancia del dedo al control (0 si está encima) */
  function distancia(c, x, y) {
    if (c.tipo === 'perilla') return Math.max(0, Math.hypot(x - c.x, y - c.y) - c.r * 1.25);
    if (c.tipo === 'disco' || c.redondo) return Math.max(0, Math.hypot(x - c.x, y - c.y) - c.r);
    if (c.tipo === 'brazo') { const p = c.punta(); return Math.max(0, Math.hypot(x - p[0], y - p[1]) - 26 * (c.k || 1)); }
    const caja = (a, b, d, e) => Math.hypot(Math.max(a - x, 0, x - d), Math.max(b - y, 0, y - e));
    const [tw, th] = tapaDe(c); if (c.tipo === 'fader') { const t = c.y2 + (c.y1 - c.y2) * c.leer(); return Math.min(caja(c.x - tw / 2, t - th / 2, c.x + tw / 2, t + th / 2), 10 + caja(c.x - 20, c.y1 - 16, c.x + 20, c.y2 + 16)); }
    if (c.tipo === 'cruce') { const t = c.x1 + (c.x2 - c.x1) * c.leer(); return Math.min(caja(t - tw / 2, c.y - th / 2, t + tw / 2, c.y + th / 2), 10 + caja(c.x1 - 16, c.y - 24, c.x2 + 16, c.y + 24)); }
    return caja(c.x - c.w / 2, c.y - c.h / 2, c.x + c.w / 2, c.y + c.h / 2);
  }

  /* ---------- discos ---------- */
  const lamina = (R, f) => { const k = 2, c = document.createElement('canvas'); c.width = c.height = Math.ceil(R * 2 * k + 8); const g = c.getContext('2d'); g.scale(k, k); g.translate(R + 2, R + 2); f(g, R); return { c, R: R + 2 }; };
  const girar = (g, s, x, y, a) => { g.save(); g.translate(x, y); g.rotate(a); g.drawImage(s.c, -s.R, -s.R, s.R * 2, s.R * 2); g.restore(); };
  const brillo = (g, x, y, r0, r1, f) => { for (const a of [-0.9, Math.PI - 0.9]) { const gr = g.createConicGradient ? g.createConicGradient(a - 0.42, x, y) : null; if (!gr) return; gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.067, `rgba(255,255,255,${f})`); gr.addColorStop(0.134, 'rgba(255,255,255,0)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, r1, 0, TAU); g.arc(x, y, r0, 0, TAU, true); g.fill(); } };
  let platoGoma, platoClub; const vinilos = new Map();

  function discoGoma(g, c, S) {
    const p = S.p[c.plato]; platoGoma = platoGoma && platoGoma.r === c.r ? platoGoma : Object.assign(lamina(c.r - 8, (q, R) => {
      const d = q.createLinearGradient(-R, -R, R * 0.6, R); d.addColorStop(0, '#3c3c41'); d.addColorStop(1, '#1b1b1e'); q.fillStyle = d; circ(q, 0, 0, R); q.fill();
      q.lineWidth = 1; for (let r = R * 0.42; r < R * 0.8; r += 4) { q.strokeStyle = 'rgba(255,255,255,.05)'; circ(q, 0, 0, r); q.stroke(); }
      for (let i = 0; i < 28; i++) { const a = i / 28 * TAU, x = Math.cos(a) * R * 0.9, y = Math.sin(a) * R * 0.9; q.fillStyle = 'rgba(0,0,0,.42)'; circ(q, x, y, R * 0.045); q.fill(); q.strokeStyle = 'rgba(255,255,255,.12)'; q.beginPath(); q.arc(x, y, R * 0.045, 0.2, 2.2); q.stroke(); }
      q.fillStyle = '#fff'; rr(q, -4, -R * 0.8, 8, R * 0.34, 4); q.fill();
    }), { r: c.r });
    girar(g, platoGoma, c.x, c.y, p.angulo); brillo(g, c.x, c.y, c.r * 0.4, c.r * 0.82, 0.09);
    const col = p.color, R = c.r * 0.36; g.fillStyle = 'rgba(0,0,0,.4)'; circ(g, c.x + 3, c.y + 5, R + 3); g.fill(); g.fillStyle = col; circ(g, c.x, c.y, R * (1 + 0.05 * p.golpe)); g.fill();
    letra(g, c.plato, c.x, c.y + 3, R * 1.25, { ancho: 'expanded', peso: 850, fijo: true });
  }
  function discoClub(g, c, S) {
    const p = S.p[c.plato]; platoClub = platoClub && platoClub.r === c.r ? platoClub : Object.assign(lamina(c.r, (q, R) => {
      const d = q.createLinearGradient(-R, -R, R, R); d.addColorStop(0, '#e6e5e2'); d.addColorStop(0.5, '#8f8e8b'); d.addColorStop(1, '#c7c6c2'); q.fillStyle = d; circ(q, 0, 0, R); q.fill();
      for (let i = 0; i < 90; i++) { const a = i / 90 * TAU; q.strokeStyle = 'rgba(0,0,0,.38)'; q.lineWidth = 2; q.beginPath(); q.moveTo(Math.cos(a) * R * 0.93, Math.sin(a) * R * 0.93); q.lineTo(Math.cos(a) * R * 0.995, Math.sin(a) * R * 0.995); q.stroke(); }
      q.fillStyle = '#0d0d0f'; circ(q, 0, 0, R * 0.9); q.fill(); const e = q.createLinearGradient(-R, -R, R * 0.5, R); e.addColorStop(0, '#2e2e33'); e.addColorStop(1, '#121214'); q.fillStyle = e; circ(q, 0, 0, R * 0.88); q.fill();
      q.fillStyle = 'rgba(255,255,255,.85)'; rr(q, -3, -R * 0.86, 6, R * 0.2, 3); q.fill();
    }), { r: c.r });
    girar(g, platoClub, c.x, c.y, p.angulo); brillo(g, c.x, c.y, c.r * 0.46, c.r * 0.88, 0.13);
    const R = c.r * 0.42; g.fillStyle = '#060607'; circ(g, c.x, c.y, R); g.fill(); g.lineWidth = 9; g.strokeStyle = 'rgba(255,255,255,.14)'; circ(g, c.x, c.y, R - 9); g.stroke(); g.strokeStyle = p.color; g.lineCap = 'butt'; g.beginPath(); g.arc(c.x, c.y, R - 9, -Math.PI / 2, -Math.PI / 2 + TAU * p.compas); g.stroke();
    g.fillStyle = p.color; circ(g, c.x, c.y, R * 0.56 * (1 + 0.07 * p.golpe)); g.fill(); letra(g, c.plato, c.x, c.y + 3, R * 0.78, { ancho: 'expanded', peso: 850, fijo: true });
  }
  function laminaVinilo(p, r) {
    const k = p.titulo + p.estilo + p.color + r; if (vinilos.has(k)) return vinilos.get(k); if (vinilos.size > 5) vinilos.delete(vinilos.keys().next().value);
    const s = lamina(r, (q, R) => {
      q.fillStyle = '#141416'; circ(q, 0, 0, R); q.fill(); for (let x = R * 0.36; x < R * 0.975; x += 1.7) { const v = 0.035 + 0.05 * Math.abs(Math.sin(x * 12.9898) * 43758.5 % 1); q.strokeStyle = `rgba(255,255,255,${v})`; q.lineWidth = 0.8; circ(q, 0, 0, x); q.stroke(); }
      q.strokeStyle = 'rgba(0,0,0,.75)'; q.lineWidth = 3.5; for (const f of [0.52, 0.71, 0.86]) { circ(q, 0, 0, R * f); q.stroke(); }
      q.fillStyle = p.color; circ(q, 0, 0, R * 0.335); q.fill(); q.strokeStyle = 'rgba(0,0,0,.25)'; q.lineWidth = 1.5; circ(q, 0, 0, R * 0.3); q.stroke();
      letra(q, p.titulo, 0, -R * 0.15, 21, { peso: 850, max: R * 0.52, fijo: true }); letra(q, p.estilo, 0, R * 0.145, 14, { peso: 600, max: R * 0.5, fijo: true }); letra(q, c33(p), 0, R * 0.225, 12, { peso: 500, max: R * 0.4, fijo: true });
      q.fillStyle = HUESO; q.save(); q.rotate(0.02); q.fillRect(-7, -R * 0.965, 14, R * 0.6); q.restore(); // cinta para ver dónde va la aguja
      q.fillStyle = '#0b0b0c'; circ(q, 0, 0, 5); q.fill();
    }); vinilos.set(k, s); return s;
  }
  const c33 = p => p.bpm ? '33⅓ · ' + p.bpm + ' bpm' : '33⅓';
  function discoVinilo(g, c, S) {
    const p = S.p[c.plato]; g.save(); g.translate(c.x, c.y); g.rotate(p.anguloPlato); for (let i = 0; i < 72; i++) { const a = i / 72 * TAU; g.fillStyle = 'rgba(230,229,226,.85)'; circ(g, Math.cos(a) * (c.r + 12), Math.sin(a) * (c.r + 12), 2.6); g.fill(); } g.restore();
    girar(g, laminaVinilo(p, c.r), c.x, c.y, p.angulo); brillo(g, c.x, c.y, c.r * 0.34, c.r * 0.98, 0.17);
    g.fillStyle = '#d9d8d4'; circ(g, c.x, c.y, 5); g.fill();
  }

  /* un vinilo suelto, del porte que se pida */
  function vinilote(g, S, id, x, y, r) { g.save(); g.translate(x, y); g.scale(r / 214, r / 214); discoVinilo(g, { plato: id, x: 0, y: 0, r: 214 }, S); g.restore(); }

  /* ---------- fábrica de controles ---------- */
  const dB = v => v < 0.03 ? 'cortado' : Math.abs(v - 0.5) < 0.012 ? 'normal' : (x => (x > 0 ? '+' : '−') + Math.abs(x).toFixed(0) + ' dB')(20 * Math.log10(v < 0.5 ? Math.pow(v * 2, 1.8) : 1 + (v - 0.5) * 2));
  const pct = v => Math.round(v * 100) + ' %';
  const textoFiltro = v => Math.abs(v - 0.5) <= 0.03 ? 'abierto' : v < 0.5 ? 'quita agudos ' + pct((0.47 - v) / 0.47) : 'quita graves ' + pct((v - 0.53) / 0.47);
  const colorDe = id => () => S0.p[id].color; let S0 = { p: { A: { color: COLORES[1] }, B: { color: COLORES[0] } } };
  const nom = { alt: 'Agudos', med: 'Medios', gra: 'Graves', fil: 'Filtro' };

  function perillaCanal(id, k, x, y, r, o) { return Object.assign({ tipo: 'perilla', id: id + '.' + k, x, y, r, et: nom[k], nombre: nom[k] + ' ' + id, neutro: 0.5, leer: () => Motor.mez[id][k], poner: v => Motor.poner(k, id, v), texto: k === 'fil' ? textoFiltro : dB, color: colorDe(id) }, o); }
  function volumen(id, x, y1, y2, o) { return Object.assign({ tipo: 'fader', id: id + '.vol', x, y1, y2, et: 'Volumen', nombre: 'Volumen ' + id, leer: () => Motor.mez[id].vol, poner: v => Motor.poner('vol', id, v), texto: pct, color: colorDe(id) }, o); }
  function cruce(x1, x2, y) { return { tipo: 'cruce', id: 'cruce', x1, x2, y, nombre: 'Crossfader', neutro: 0.5, leer: () => Motor.mez.cruce, poner: v => Motor.poner('cruce', null, v), texto: v => Math.abs(v - 0.5) < 0.02 ? 'suenan los dos' : v < 0.03 ? 'solo A' : v > 0.97 ? 'solo B' : v < 0.5 ? 'más A' : 'más B' }; }
  function tempo(id, x, y1, y2, X, o) { return Object.assign({ tipo: 'fader', id: id + '.tempo', x, y1, y2, et: 'Tempo', nombre: 'Tempo ' + id, neutro: 0.5, leer: () => entre(0.5 - (Motor.est[id].tempo - 1) / 0.2, 0, 1), poner: v => X.tempo(id, 1 + (0.5 - v) * 0.2), texto: () => { const t = (Motor.est[id].tempo - 1) * 100; return (t >= 0 ? '+' : '−') + Math.abs(t).toFixed(1).replace('.', ',') + ' %'; }, color: colorDe(id) }, o); }
  const boton = (id, x, y, w, h, et, o) => Object.assign({ tipo: 'boton', id, x, y, w, h, et, nombre: et }, o);
  const redondo = (id, x, y, r, et, o) => Object.assign({ tipo: 'boton', redondo: true, id, x, y, r, et, nombre: et }, o);

  function transporte(id, X, c) { // lo que todo plato necesita
    const e = Motor.est[id], col = colorDe(id), l = [];
    if (c.play) l.push(redondo(id + '.play', c.play[0], c.play[1], c.play[2], 'Play', { nombre: 'Play y pausa ' + id, icono: 'play', color: col, on: () => e.girando && !e.previa ? (e.pos < 0 ? 0.5 : 1) : 0, bajo: () => X.alternar(id) }));
    if (c.cue) l.push(redondo(id + '.cue', c.cue[0], c.cue[1], c.cue[2], 'Cue', { nombre: 'Cue ' + id, color: () => HUESO, on: () => e.previa ? 1 : !e.girando && e.pista ? 0.5 : 0, bajo: () => X.cue(id, true), alto: () => X.cue(id, false) }));
    if (c.sync) l.push(boton(id + '.sync', ...c.sync, 'Sync', { nombre: 'Sincronizar ' + id, color: col, on: () => X.sync[id] ? 1 : 0, bajo: () => X.alternarSync(id) }));
    if (c.loop) { l.push(boton(id + '.loop', ...c.loop[0], 'Loop', { nombre: 'Loop ' + id, color: col, on: () => e.bucle ? 1 : 0, bajo: () => X.bucle(id) })); l.push(boton(id + '.mitad', ...c.loop[1], '÷2', { nombre: 'Loop a la mitad ' + id, bajo: () => X.escala(id, 0.5) })); l.push(boton(id + '.doble', ...c.loop[2], '×2', { nombre: 'Loop al doble ' + id, bajo: () => X.escala(id, 2) })); }
    if (c.sig) l.push(boton(id + '.sig', ...c.sig, 'Otro tema', { nombre: 'Cambiar tema ' + id, bajo: () => X.siguiente(id) }));
    return l;
  }
  function marcas(id, X, lugares, w, h, o) { return lugares.map(([x, y], i) => Object.assign({ tipo: 'pad', id: id + '.hot' + i, x, y, w, h, nombre: 'Marca ' + (i + 1) + ' ' + id, color: colorDe(id), lleno: () => !!X.marca(id, i), et: () => { const m = X.marca(id, i); return m ? m.nombre : '+'; }, on: () => 0, bajo: () => X.hot(id, i), apagado: 0 }, o)); }

  /* los que suenan mientras los mantienes apretados */
  function golpesFx(id, X, lugares, w, h, o) {
    return [['Redoble', v => X.redoble(id, v ? 0.5 : null)], ['Doble', v => X.redoble(id, v ? 0.25 : null)], ['Reversa', v => X.reversa(id, v)], ['Freno', v => X.freno(id, v)]].map(([et, f], i) => boton(id + '.fx' + i, ...lugares[i], w, h, et, Object.assign({ nombre: et + ' ' + id, color: colorDe(id), on: () => X.fx[id + i] ? 1 : 0, bajo: () => { X.fx[id + i] = 1; f(true); }, alto: () => { X.fx[id + i] = 0; f(false); } }, o)));
  }
  function ecoYSala(id, [e, s], w, h, o) {
    return [boton(id + '.eco', ...e, w, h, 'Eco', Object.assign({ nombre: 'Eco ' + id, color: colorDe(id), on: () => Motor.mez[id].eco ? 1 : 0, bajo: () => Motor.poner('eco', id, Motor.mez[id].eco ? 0 : 0.8) }, o)),
      boton(id + '.sala', ...s, w, h, 'Reverb', Object.assign({ nombre: 'Reverb ' + id, color: colorDe(id), on: () => Motor.mez[id].sala ? 1 : 0, bajo: () => Motor.poner('sala', id, Motor.mez[id].sala ? 0 : 0.7) }, o))];
  }

  /* ---------- mesa 1: controlador todo en uno ---------- */
  function controlador(X) {
    const e = E.controlador, C = [];
    for (const [id, ox] of [['A', 0], ['B', 1080]]) {
      const x = v => ox + v;
      C.push({ tipo: 'disco', id: id + '.disco', plato: id, x: x(240), y: 180, r: 150, nombre: 'Disco ' + id, dibujar(g, S) { discoGoma(g, this, S); } });
      C.push(...transporte(id, X, { sync: [x(48), 50, 78, 52], loop: [[x(48), 118, 78, 52], [x(48), 186, 78, 52], [x(48), 254, 78, 52]], sig: [x(431), 384, 92, 46], cue: [x(66), 418, 44], play: [x(66), 528, 50] }));
      C.push(tempo(id, x(431), 48, 288, X));
      C.push(...marcas(id, X, [0, 1, 2, 3].map(i => [x(178 + i * 86), 458]), 78, 64, {}));
      C.push(...golpesFx(id, X, [0, 1, 2, 3].map(i => [x(178 + i * 86), 540]), 78, 64));
    }
    for (const [id, kx, fx, s] of [['A', 580, 694, 1], ['B', 980, 866, -1]]) {
      ['alt', 'med', 'gra', 'fil'].forEach((k, i) => C.push(perillaCanal(id, k, kx, 56 + i * 108, 35)));
      C.push(volumen(id, fx, 60, 356));
      C.push(...ecoYSala(id, [[kx - 8 * s, 494], [kx + 98 * s, 494]], 96, 50));
    }
    C.push(cruce(640, 920, 562));
    return {
      estilo: e, controles: C, vu: [[768, 60, 356, 'A'], [784, 60, 356, 'B']],
      fondo(g) {
        placa(g, 0, 0, ANCHO, ALTO, 30, '#f8f7f4', '#dcdad4');
        for (const ox of [0, 1080]) { g.fillStyle = 'rgba(0,0,0,.3)'; circ(g, ox + 240 + 6, 190, 152); g.fill(); const d = g.createLinearGradient(ox + 90, 30, ox + 390, 330); d.addColorStop(0, '#fff'); d.addColorStop(1, '#a5a39d'); g.fillStyle = d; circ(g, ox + 240, 180, 152); g.fill(); g.fillStyle = '#0e0e10'; circ(g, ox + 240, 180, 145); g.fill(); hundido(g, ox + 126, 416, 354, 168, 14, '#cfcdc7'); letra(g, 'Marcas', ox + 178, 396, 17, { color: e.tenue }); }
        hundido(g, 492, 12, 268, 576, 18, '#e9e7e2'); hundido(g, 800, 12, 268, 576, 18, '#e9e7e2'); g.fillStyle = '#e9e7e2'; g.fillRect(640, 528, 280, 58);
        [[14, 14], [1546, 14], [14, 586], [1546, 586]].forEach(([x, y]) => tornillo(g, x, y, '#b5b3ad', '#66645f'));
      }
    };
  }

  /* ---------- mesa 2: cabina de club ---------- */
  const EFECTOS = [['eco', 'Eco'], ['sala', 'Reverb'], ['corte', 'Corte'], ['redoble', 'Redoble']];
  const fuerza = (X, o) => Object.assign({ tipo: 'perilla', id: 'fx.fuerza', et: 'Fuerza', nombre: 'Fuerza del efecto', leer: () => X.efecto.fuerza, poner: v => X.fijarEfecto({ fuerza: v }), texto: pct }, o);
  const maestro = o => Object.assign({ tipo: 'perilla', id: 'master', et: 'Master', nombre: 'Volumen general', leer: () => Motor.mez.master, poner: v => Motor.poner('master', null, v), texto: pct }, o);
  function club(X) {
    const e = E.club, C = [];
    for (const [id, ox] of [['A', 0], ['B', 1050]]) {
      const x = v => ox + v, est = Motor.est[id];
      C.push({ tipo: 'disco', id: id + '.disco', plato: id, x: x(262), y: 372, r: 168, nombre: 'Disco ' + id, dibujar(g, S) { discoClub(g, this, S); } });
      C.push(...marcas(id, X, [0, 1, 2, 3].map(i => [x(70 + i * 123), 150]), 110, 46, {}));
      C.push(...transporte(id, X, { loop: [[x(52), 214, 78, 50], [x(52), 276, 78, 50], [x(52), 338, 78, 50]], cue: [x(56), 436, 38], play: [x(60), 540, 46], sync: [x(462), 566, 84, 44], sig: [x(352), 572, 110, 40] }));
      C.push(tempo(id, x(466), 216, 470, X));
      C.push({ tipo: 'pantalla', id: id + '.pantalla', mudo: true, x: x(255), y: 62, w: 482, h: 96, dibujar(g, S) {
        const p = S.p[id], x0 = this.x - this.w / 2, y0 = this.y - this.h / 2; g.fillStyle = '#060607'; rr(g, x0, y0, this.w, this.h, 8); g.fill(); g.fillStyle = p.color; g.fillRect(x0 + 10, y0 + 10, 8, 76);
        letra(g, p.titulo, x0 + 30, y0 + 28, 27, { alin: 'left', color: '#fff', peso: 750, max: 250 }); letra(g, p.quedan, x0 + 30, y0 + 68, 29, { alin: 'left', color: '#fff', num: true, peso: 500 });
        letra(g, p.bpmTxt, x0 + this.w - 14, y0 + 32, 37, { alin: 'right', color: '#fff', num: true, peso: 600 }); for (let i = 0; i < 4; i++) { g.fillStyle = i === p.pulsoN && est.girando ? p.color : 'rgba(255,255,255,.2)'; rr(g, x0 + this.w - 154 + i * 36, y0 + 64, 30, 14, 3); g.fill(); }
      } });
    }
    for (const [id, kx] of [['A', 592], ['B', 736]]) { ['alt', 'med', 'gra', 'fil'].forEach((k, i) => C.push(perillaCanal(id, k, kx, 46 + i * 91, 28))); C.push(volumen(id, kx, 398, 490, { et: '' })); }
    C.push(cruce(600, 728, 566));
    const f = X.efecto; EFECTOS.forEach(([k, et], i) => C.push(boton('fx.' + k, 880 + (i % 2) * 106, 52 + (i >> 1) * 62, 98, 52, et, { nombre: 'Efecto ' + et, on: () => f.tipo === k ? 1 : 0, bajo: () => X.fijarEfecto({ tipo: k }) })));
    ['A', 'AB', 'B'].forEach((k, i) => C.push(boton('fx.c' + k, 863 + i * 70, 194, 62, 48, k === 'AB' ? 'A+B' : k, { nombre: 'Efecto en ' + k, on: () => f.canal === k ? 1 : 0, bajo: () => X.fijarEfecto({ canal: k }) })));
    C.push(fuerza(X, { x: 933, y: 294, r: 42 }));
    C.push(redondo('fx.on', 933, 436, 58, 'Efecto', { nombre: 'Encender el efecto', color: () => HUESO, on: () => f.on ? 1 : 0, bajo: () => X.fijarEfecto({ on: !f.on }) }));
    C.push(maestro({ x: 933, y: 542, r: 25 }));
    return {
      estilo: e, controles: C, vu: [[657, 30, 330, 'A'], [671, 30, 330, 'B']],
      fondo(g) {
        const o = { luz: 'rgba(255,255,255,.24)', canto: 'rgba(0,0,0,.6)' };
        for (const ox of [0, 1050]) { placa(g, ox, 0, 510, ALTO, 20, '#2e2e33', '#19191c', o); g.fillStyle = 'rgba(0,0,0,.5)'; circ(g, ox + 268, 382, 172); g.fill(); g.fillStyle = '#0a0a0b'; circ(g, ox + 262, 372, 174); g.fill(); }
        placa(g, 520, 0, 520, ALTO, 16, '#37373c', '#1e1e21', o); g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 2; g.beginPath(); g.moveTo(820, 20); g.lineTo(820, 580); g.stroke();
        letra(g, 'A', 540, 440, 30, { color: e.tinta, ancho: 'expanded', peso: 850 }); letra(g, 'B', 790, 440, 30, { color: e.tinta, ancho: 'expanded', peso: 850 });
        [[14, 14], [496, 14], [14, 586], [1064, 14], [1546, 14], [1546, 586], [534, 14], [1026, 14], [534, 586], [1026, 586]].forEach(([x, y]) => tornillo(g, x, y, '#77767a', '#222'));
      }
    };
  }

  /* la aguja: parte afuera y se acerca al centro a medida que avanza la canción. k: tamaño, 1 para un disco de 214 */
  function brazoDe(id, cx, cy, k) {
    const est = Motor.est[id], Rext = 206 * k, Rint = 84 * k, P = [cx + 242 * k, cy - 186 * k], D = Math.hypot(P[0] - cx, P[1] - cy), La = 306 * k, base = Math.atan2(cy - P[1], cx - P[0]);
    const brazo = { tipo: 'brazo', id: id + '.brazo', plato: id, nombre: 'Aguja ' + id, x: P[0], y: P[1], k, arrastre: null,
      frac: () => brazo.arrastre !== null ? brazo.arrastre : est.largo ? entre(est.pos / est.largo, 0, 1) : -0.12,
      angulo: () => { const ro = Rext + (Rint - Rext) * brazo.frac(); return base - Math.acos(entre((La * La + D * D - ro * ro) / (2 * La * D), -1, 1)); },
      punta: () => { const a = brazo.angulo(); return [P[0] + Math.cos(a) * La, P[1] + Math.sin(a) * La]; },
      fracDe: (px, py) => { const a = Math.atan2(py - P[1], px - P[0]), b = entre(base - a, 0, 1.2), ro = Math.sqrt(Math.max(0, La * La + D * D - 2 * La * D * Math.cos(b))); return entre((Rext - ro) / (Rext - Rint), 0, 0.985); },
      dibujar(g) { // se dibuja en su tamaño original y se achica entero
        const a = brazo.angulo(), nx = Math.cos(a), ny = Math.sin(a), px = nx * 306, py = ny * 306, sube = brazo.arrastre !== null ? 10 : 0; g.save(); g.translate(P[0], P[1]); g.scale(k, k);
        const tubo = (dx, dy, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(-nx * 66 + dx, -ny * 66 + dy); g.lineTo(px - nx * 38 + dx, py - ny * 38 + dy); g.stroke(); };
        tubo(8 + sube, 12 + sube, 'rgba(0,0,0,.35)', 12); g.fillStyle = 'rgba(0,0,0,.3)'; circ(g, 6, 9, 44); g.fill();
        const d = g.createLinearGradient(-44, -44, 44, 44); d.addColorStop(0, '#f4f3f0'); d.addColorStop(1, '#8e8d8a'); g.fillStyle = d; circ(g, 0, 0, 42); g.fill(); g.fillStyle = '#26262a'; circ(g, 0, 0, 27); g.fill();
        tubo(0, 0, '#8b8a87', 13); tubo(-1, -2, '#efeeea', 6); g.save(); g.translate(-nx * 62, -ny * 62); g.rotate(a); g.fillStyle = '#2b2b2f'; rr(g, -24, -20, 40, 40, 7); g.fill(); g.fillStyle = '#4b4b50'; g.fillRect(-14, -20, 4, 40); g.restore();
        g.translate(px - sube, py - sube); g.rotate(a + 0.38); g.fillStyle = 'rgba(0,0,0,.35)'; rr(g, -40 + 5, -13 + 8, 56, 28, 6); g.fill(); g.fillStyle = '#1b1b1e'; rr(g, -40, -14, 56, 28, 6); g.fill(); g.fillStyle = S0.p[id].color; rr(g, -8, -10, 20, 20, 3); g.fill(); g.strokeStyle = '#d9d8d4'; g.lineWidth = 4; g.beginPath(); g.moveTo(-14, 14); g.lineTo(-8, 28); g.stroke(); g.restore();
      } }; return brazo;
  }

  const corteDuro = (x, y, w, h, o) => boton('filo', x, y, w, h, 'Corte duro', Object.assign({ nombre: 'Crossfader de corte duro', on: () => Motor.mez.filo ? 1 : 0, bajo: () => Motor.poner('filo', null, !Motor.mez.filo) }, o));

  /* ---------- mesa 3: tornamesas de vinilo ---------- */
  function vinilo(X) {
    const e = E.vinilo, C = [];
    for (const [id, ox] of [['A', 0], ['B', 1000]]) {
      const x = v => ox + v, est = Motor.est[id];
      C.push({ tipo: 'disco', id: id + '.disco', plato: id, x: x(258), y: 262, r: 214, nombre: 'Vinilo ' + id, dibujar(g, S) { discoVinilo(g, this, S); } });
      C.push(brazoDe(id, x(258), 262, 1));
      C.push(...transporte(id, X, { cue: [x(150), 552, 34], sync: [x(238), 556, 84, 48], sig: [x(346), 556, 112, 48] }));
      C.push(boton(id + '.play', x(62), 548, 96, 70, 'Play', { nombre: 'Partir y parar ' + id, icono: 'play', color: colorDe(id), on: () => est.girando && !est.previa ? 1 : 0, bajo: () => X.alternar(id) }));
      C.push(tempo(id, x(520), 372, 536, X, { et: '' }));
    }
    for (const [id, kx, s] of [['A', 634, 1], ['B', 926, -1]]) {
      ['alt', 'med', 'gra', 'fil'].forEach((k, i) => C.push(perillaCanal(id, k, kx + (i === 3 ? 90 * s : 0), i === 3 ? 218 : 44 + i * 87, 26, { anchoEt: 84 })));
      C.push(...marcas(id, X, [[kx - 26 * s, 330], [kx + 37 * s, 330], [kx - 26 * s, 390], [kx + 37 * s, 390]], 57, 52, { tam: 15 }));
      C.push(volumen(id, 780 - 38 * s, 322, 404, { et: '' }));
    }
    C.push(corteDuro(780, 46, 118, 48));
    C.push(Object.assign(cruce(672, 888, 528), { sinLetras: true }));
    return {
      estilo: e, controles: C, vu: [[773, 92, 262, 'A'], [787, 92, 262, 'B']],
      fondo(g) {
        for (const ox of [0, 1000]) {
          placa(g, ox, 0, 560, ALTO, 22, '#e9e8e5', '#b4b3b0'); g.fillStyle = 'rgba(0,0,0,.34)'; circ(g, ox + 266, 274, 236); g.fill(); const d = g.createLinearGradient(ox + 30, 40, ox + 480, 500); d.addColorStop(0, '#6d6d72'); d.addColorStop(1, '#2a2a2d'); g.fillStyle = d; circ(g, ox + 258, 262, 236); g.fill(); g.fillStyle = '#1f1f22'; circ(g, ox + 258, 262, 219); g.fill();
          letra(g, ox ? 'B' : 'A', ox + 38, 44, 44, { ancho: 'expanded', peso: 850, fijo: true }); letra(g, 'Tempo', ox + 520, 350, 16, { color: 'rgba(18,18,20,.7)' });
        }
        const o = { luz: 'rgba(255,255,255,.24)', canto: 'rgba(0,0,0,.6)' }; placa(g, 570, 0, 420, ALTO, 14, '#2f2f34', '#1b1b1e', o);
        g.fillStyle = '#ecebe7'; rr(g, 584, 448, 392, 138, 8); g.fill(); letra(g, 'A', 612, 478, 26, { ancho: 'expanded', peso: 850 }); letra(g, 'B', 948, 478, 26, { ancho: 'expanded', peso: 850 });
        [[584, 14], [976, 14]].forEach(([x, y]) => tornillo(g, x, y, '#77767a', '#222'));
      }
    };
  }

  /* ---------- mesa 4: pads ---------- */
  const COL4 = [COLORES[0], COLORES[1], COLORES[2], COLORES[3]], COLG = [COLORES[0], COLORES[1], COLORES[4], COLORES[5]], BASES = ['Batería', 'Bajo', 'Acordes', 'Melodía'];
  const FORMAS = [['Bombo', 'Con palmas', 'Dembow', 'Quebrada'], ['Simple', 'Con salto', 'Reguetón', 'Rodado'], ['Corto', 'Colchón', 'Arpegio', 'Golpeado'], ['Marimba', 'Escalera', 'Flauta', 'Ácido']];
  const GOLPES = ['Bombo', 'Caja', 'Palmas', 'Platillo', 'Tom', 'Conga', 'Madera', 'Shaker', 'Acorde 1', 'Acorde 2', 'Campana', 'Flauta', 'Sirena', 'Bocina', 'Subida', 'Impacto'];
  /* cada pad recibe su lugar: { x, y, w, h, tam } */
  function padBase(X, c, f, l) { const k = c * 4 + f, R = Motor.rej; return Object.assign({ tipo: 'pad', id: 'bucle' + k, nombre: BASES[c] + ' ' + FORMAS[c][f], et: FORMAS[c][f], color: () => COL4[c], lleno: () => 1, apagado: 0.5, on: () => R.activo[c] === k ? 1 : 0, espera: () => R.espera[c] !== null && (R.espera[c] === k || (R.espera[c] === -1 && R.activo[c] === k)), txt: v => v ? TINTA : '#fff', bajo: () => X.bucle16(k) }, l); }
  function padGolpe(X, k, l) { return Object.assign({ tipo: 'pad', id: 'golpe' + k, nombre: GOLPES[k], et: GOLPES[k], color: () => COLG[k >> 2], lleno: () => 1, apagado: 0.5, on: () => X.brillo[k] > performance.now() ? 1 : 0, txt: v => v ? TINTA : '#fff', bajo: () => X.golpe(k) }, l); }
  function padCorte(X, k, l) { // un sonido tuyo o un pedazo de canción: su nombre, cuánto dura y su forma, con el lugar por donde va
    const c = X.cortes[k]; if (!c) return Object.assign({ tipo: 'pad', id: 'corte' + k, nombre: 'Pad ' + (k + 1) + ', vacío. Tócalo para elegir qué suena', et: '+', color: () => '#fff', lleno: () => 0, bajo: q => X.corte(k, q) }, l, { tam: 44 });
    const R = Motor.rej, estado = () => R.cortes[k], suena = () => estado() >= 1, dice = c.libre ? (c.bucle ? 'se repite' : c.largo) : c.bucle ? 'loop de ' + c.largo : c.largo + (c.pulsos > 1 ? ' pulsos' : ' pulso'), al = l.h / 114, t2 = l.tam > 20 ? 22 : 15;
    return Object.assign({ tipo: 'pad', id: 'corte' + k, sube: 35 * al, nombre: c.nombre + ', ' + dice, et: c.nombre, color: () => c.color, lleno: () => 1, apagado: 0.5, on: () => suena() || X.brillo[k] > performance.now() ? 1 : 0, espera: () => { const v = estado(); return v === -1 || v >= 3; }, txt: v => v ? TINTA : '#fff', bajo: q => X.corte(k, q),
      onda(g, tc) {
        if (al > 0.75) letra(g, X.cambiando ? 'cambiar' : dice, l.x, l.y - 13 * al + (t2 > 15 ? 3 : 0), t2, { color: tc, peso: 500, max: l.w - 12, crece: t2 > 15 ? 1 : 1.45 }); const n = c.forma.length, W = l.w - 16, w = W / n, v = estado(), va = v >= 1 ? v - (v >= 3 ? 3 : 1) : -1; g.fillStyle = tc;
        for (let q = 0; q < n; q++) { const h = Math.max(3, c.forma[q] / 255 * 46 * al); g.globalAlpha = va < 0 ? 0.6 : q / n <= va ? 1 : 0.35; g.fillRect(l.x - W / 2 + q * w, l.y + (al > 0.75 ? 26 : 14) * al - h / 2, Math.max(1.4, w - 1.2), h); } g.globalAlpha = 1;
      } }, l);
  }
  const cambiar = (X, x, y, w, h, o) => boton('banco.cambiar', x, y, w, h, 'Cambiar', Object.assign({ nombre: 'Cambiar o vaciar un pad', on: () => X.cambiando ? 1 : 0, bajo: () => { X.cambiando = !X.cambiando; } }, o));
  const volPads = o => Object.assign({ tipo: 'perilla', id: 'pads.vol', et: 'Volumen pads', nombre: 'Volumen de los pads', leer: () => Motor.mez.pads, poner: v => Motor.poner('pads', null, v), texto: pct }, o);
  const filPads = o => Object.assign({ tipo: 'perilla', id: 'pads.fil', et: 'Filtro pads', nombre: 'Filtro de los pads', neutro: 0.5, leer: () => Motor.mez.padsFil, poner: v => Motor.poner('padsFil', null, v), texto: textoFiltro }, o);
  const pararTodo = (X, x, y, w, h, et, o) => boton('parar', x, y, w, h, et, Object.assign({ nombre: 'Parar todos los pads', bajo: () => X.pararPads() }, o));

  function pads(X) {
    const e = E.pads, C = [], suyos = X.banco === 'cortes', hayCortes = X.cortes.some(Boolean), lugar = k => ({ x: 1088 + (k % 4) * 130, y: 122 + (k >> 2) * 124, w: 120, h: 114, tam: 19 });
    for (let c = 0; c < 4; c++) for (let f = 0; f < 4; f++) C.push(padBase(X, c, f, { x: 82 + c * 130, y: 122 + f * 124, w: 120, h: 114, tam: 19 }));
    // los 16 pads de la derecha tienen dos bancos: golpes que vienen con la mesa, y lo tuyo: sonidos y pedazos de canciones
    C.push(boton('banco.golpes', 1072, 27, 100, 40, 'Golpes', { on: () => suyos ? 0 : 1, bajo: () => X.elegirBanco('golpes') }), boton('banco.cortes', 1195, 27, 134, 40, 'Tus sonidos', { on: () => suyos ? 1 : 0, bajo: () => X.elegirBanco('cortes') }));
    if (suyos && hayCortes) C.push(cambiar(X, 1488, 27, 112, 40));
    for (let k = 0; k < 16; k++) C.push(suyos ? padCorte(X, k, lugar(k)) : padGolpe(X, k, lugar(k)));
    for (const [id, x, vx] of [['A', 634, 730], ['B', 926, 830]]) { C.push(...transporte(id, X, { play: [x, 262, 50], sig: [x, 352, 116, 48] })); C.push(volumen(id, vx, 214, 372, { et: id })); C.push(perillaCanal(id, 'gra', x, 446, 32, { et: 'Graves ' + id })); }
    C.push(volPads({ x: 634, y: 78, r: 40, anchoEt: 130 }), filPads({ x: 780, y: 78, r: 40, anchoEt: 120 }), pararTodo(X, 926, 78, 116, 72, 'Parar todo'), cruce(672, 888, 548));
    return {
      estilo: e, controles: C, vu: [[773, 200, 386, 'A'], [787, 200, 386, 'B']],
      fondo(g) {
        const o = { luz: 'rgba(255,255,255,.24)', canto: 'rgba(0,0,0,.6)' }; placa(g, 0, 0, ANCHO, ALTO, 26, '#303035', '#19191c', o);
        hundido(g, 10, 52, 534, 516, 14, '#0c0c0e', { l: 'rgba(255,255,255,.14)' }); hundido(g, 1016, 52, 534, 516, 14, '#0c0c0e', { l: 'rgba(255,255,255,.14)' });
        BASES.forEach((t, c) => letra(g, t, 82 + c * 130, 31, 20, { color: e.tinta, max: 120 })); if (!suyos || !hayCortes) letra(g, suyos ? 'Toca un pad para llenarlo' : 'se ajustan solos al ritmo', 1542, 28, 17, { color: e.tenue, alin: 'right', peso: 500, max: 270 });
      }
    };
  }

  /* ---------- las cuatro mesas en el teléfono ----------
     Cada control tiene el porte de un dedo, y lo que no cabe se reparte en pestañas. Son los mismos controles con los
     mismos nombres, así que la guía, el teclado y las manos siguen funcionando igual.
     m: { forma: 'alta' (el teléfono parado) o 'baja' (de lado), W y H: la pantalla en unidades de mesa, y0: dónde termina la onda } */
  const PESTANAS = { mezcla: 'Mezcla', marcas: 'Marcas y loop', efectos: 'Efectos', bases: 'Bases', golpes: 'Golpes', suyos: 'Tus sonidos' };
  const reparte = (n, x, w, sep) => { const a = (w - sep * (n - 1)) / n; return Array.from({ length: n }, (_, i) => ({ x: x + a / 2 + i * (a + sep), w: a })); }; // n lugares iguales, con su centro y su ancho
  function telefono(tipo, X, m) {
    const e = E[tipo], claro = tipo === 'controlador', conPads = tipo === 'pads', conAguja = tipo === 'vinilo', baja = m.forma === 'baja', W = m.W, A = m.H - m.y0, C = [], fondos = [], vu = [], discos = [], L = { tam: 27 }, TE = 25;
    const quien = conPads ? 'pads' : 'mesa', lista = conPads ? ['bases', 'golpes', 'suyos', 'mezcla'] : ['mezcla', 'marcas', 'efectos'], pes = lista.includes(X.pes[quien]) ? X.pes[quien] : lista[0];
    const techo = baja ? 0 : 104, P = { x: 8, y: baja ? 2 : techo, w: W - 16, h: A - (baja ? 12 : techo + 14) }; let corte = 0; // techo: lo que ocupan los títulos; P: la caja de la mesa; corte: hasta dónde llega la parte clara del vinilo
    const pozo = (x, y, w, h, c) => fondos.push(g => hundido(g, x, y, w, h, 14, c || (claro ? '#e9e7e2' : '#151517'), claro ? {} : { l: 'rgba(255,255,255,.12)' })), chicas = l => l.map(c => c.icono === 'play' ? c : Object.assign(c, L));

    /* ----- piezas ----- */
    const pestanas = (x, y, w, h) => {
      pozo(x, y, w, h, claro ? '#cfcdc7' : '#0a0a0b'); reparte(lista.length, x + 4, w - 8, 4).forEach((l, i) => {
        const k = lista[i], si = k === pes; C.push(boton('pes.' + k, l.x, y + h / 2, l.w, h - 8, PESTANAS[k], { nombre: 'Mostrar ' + PESTANAS[k].toLowerCase(), on: () => si ? 1 : 0, bajo: () => X.irAPestana(k),
          propio(g) { if (si || this.apretado) { g.fillStyle = si ? (claro ? TINTA : HUESO) : 'rgba(128,128,128,.4)'; rr(g, l.x - l.w / 2, y + 4, l.w, h - 8, 11); g.fill(); } letra(g, this.et, l.x, y + h / 2 + 1, 26, { peso: 700, max: l.w - 12, crece: 1.15, color: si ? (claro ? '#fff' : TINTA) : e.tinta }); } }));
      });
    };
    /* el nombre de la canción se toca para elegir otra; al lado, el botón que pone la que sigue */
    const titulo = (id, x, y, w, h) => { const b = Math.min(84, w * 0.24); C.push(boton(id + '.tema', x + (w - b - 8) / 2, y + h / 2, w - b - 8, h, '', { nombre: 'Elegir la canción del plato ' + id, bajo: () => X.abrirMusica(id), propio() {} })); C.push(...transporte(id, X, { sig: [x + w - b / 2, y + h / 2, b, Math.min(h, 68)] }).map(c => Object.assign(c, { icono: 'sig' }))); };
    const plato = (id, x, y, w, h) => { // el disco, con su aguja si es de vinilo, y el tempo a la derecha
      const l = w - 88, r = conAguja ? Math.min((h - 6) / 2.2, l / 2.44) : Math.min(h / 2 - 8, l / 2 - 8), cx = conAguja ? x + (l - 2.417 * r) / 2 + 1.08 * r : x + l / 2 + 2, cy = y + h / 2 + (conAguja ? r * 0.075 : 0), pinta = { controlador: discoGoma, vinilo: discoVinilo }[tipo] || discoClub;
      discos.push([cx, cy, r, x, y, w, h]); C.push({ tipo: 'disco', id: id + '.disco', plato: id, x: cx, y: cy, r, nombre: 'Disco ' + id, dibujar(g, S) { pinta(g, this, S); } }); if (conAguja) C.push(brazoDe(id, cx, cy, r / 214));
      C.push(tempo(id, x + w - 46, y + 34, y + h - 58, X, { tw: 74, th: 46, te: 22, tinta: conAguja ? TINTA : '' }));
    };
    const mezcla = (x, y, w, h) => {
      const d = w / 2, r = Math.min(h * 0.155, d * 0.108, 50); pozo(x, y, d - 5, h); pozo(x + d + 5, y, d - 5, h);
      for (const [id, x0, kx, fx] of [['A', x, [0.16, 0.47], 0.81], ['B', x + d, [0.53, 0.84], 0.19]]) { ['alt', 'med', 'gra', 'fil'].forEach((k, i) => C.push(perillaCanal(id, k, x0 + d * kx[i % 2], y + h * (i > 1 ? 0.75 : 0.26) - 14, r, { te: TE, anchoEt: d * 0.3 }))); C.push(volumen(id, x0 + d * fx, y + 40, y + h - 66, { tw: Math.min(86, d * 0.27), th: 50, te: TE, et: d < 330 ? 'Vol' : 'Volumen' })); }
      vu.push([x + d - 9, y + 6, y + h - 6, 'A'], [x + d + 9, y + 6, y + h - 6, 'B']);
    };
    /* dos mitades con tres filas de botones; la franja de arriba dice de qué plato es cada una */
    const mitades = (x, y, w, h, f) => {
      const d = w / 2, a = (h - 24) / 3; for (const [id, x0] of [['A', x], ['B', x + d + 5]]) {
        pozo(x0, y, d - 5, h); C.push({ tipo: 'pantalla', id: id + '.franja', mudo: true, x: x0, y: y + 11, w: d - 33, h: 6, dibujar(g, S) { g.fillStyle = S.p[id].color; rr(g, x0 + 14, y + 8, d - 33, 6, 3); g.fill(); } }); f(id, x0 + 10, d - 25, [0, 1, 2].map(i => y + 20 + a * (i + 0.5)), a - 10);
      }
    };
    const marcasYLoop = (x, y, w, h) => mitades(x, y, w, h, (id, x0, l, f, a) => { const q = reparte(2, x0, l, 10), t = reparte(3, x0, l, 10); C.push(...marcas(id, X, [0, 1, 2, 3].map(i => [q[i % 2].x, f[i >> 1]]), q[0].w, a, L), ...chicas(transporte(id, X, { loop: t.map(z => [z.x, f[2], z.w, a]) }))); });
    const efectos = (x, y, w, h) => mitades(x, y, w, h, (id, x0, l, f, a) => { const q = reparte(2, x0, l, 10); C.push(...golpesFx(id, X, [0, 1, 2, 3].map(i => [q[i % 2].x, f[i >> 1]]), q[0].w, a, L), ...ecoYSala(id, q.map(z => [z.x, f[2]]), q[0].w, a, L)); });
    const efectoClub = (x, y, w, h) => { // la cabina de club tiene un solo efecto, que se manda a un plato o a los dos
      const f = X.efecto, a = (h - 16) / 3, fila = i => y + 8 + a * (i + 0.5), d = w * 0.56; pozo(x, y, w, h); reparte(4, x + 10, w - 20, 10).forEach((l, i) => { const [k, et] = EFECTOS[i]; C.push(boton('fx.' + k, l.x, fila(0), l.w, a - 10, et, { nombre: 'Efecto ' + et, on: () => f.tipo === k ? 1 : 0, bajo: () => X.fijarEfecto({ tipo: k }), tam: 27 })); });
      reparte(3, x + 10, d - 20, 10).forEach((l, i) => { const k = ['A', 'AB', 'B'][i]; C.push(boton('fx.c' + k, l.x, fila(1), l.w, a - 10, k === 'AB' ? 'A+B' : k, { nombre: 'Efecto en ' + k, on: () => f.canal === k ? 1 : 0, bajo: () => X.fijarEfecto({ canal: k }), tam: 29 })); });
      C.push(boton('fx.on', x + d / 2, fila(2), d - 20, a - 10, 'Encender el efecto', { color: () => HUESO, on: () => f.on ? 1 : 0, bajo: () => X.fijarEfecto({ on: !f.on }), tam: 28 }), fuerza(X, { x: x + d + (w - d) * 0.32, y: y + 8 + a * 2 - 16, r: Math.min(56, a * 0.62), te: TE }), maestro({ x: x + d + (w - d) * 0.76, y: y + 8 + a * 2 - 16, r: Math.min(40, a * 0.45), te: TE }));
    };
    const elCruce = (x, y, w) => { const f = conAguja ? Math.min(170, w * 0.26) : 0; C.push(Object.assign(cruce(x + 92, x + w - 92 - f, y), { tw: 66, th: 80 })); if (f) C.push(corteDuro(x + w - f / 2 - 4, y, f - 8, 66, { tam: 25 })); };
    const contenido = (x, y, w, h) => (pes === 'mezcla' ? mezcla : pes === 'marcas' ? marcasYLoop : tipo === 'club' ? efectoClub : efectos)(x, y, w, h);
    const grilla = (x, y, w, h) => { // los 16 pads de la pestaña, con su título arriba si hay espacio
      const t = baja ? 0 : 44, hay = X.cortes.some(Boolean), al = (h - t - 8) / 4, q = reparte(4, x + 6, w - 12, 10); pozo(x, y + t, w, h - t, '#0c0c0e'); for (let i = 0; i < 16; i++) { const l = { x: q[i % 4].x, y: y + t + 4 + al * ((i >> 2) + 0.5), w: q[0].w, h: al - 10, tam: 28 }; C.push(pes === 'bases' ? padBase(X, i % 4, i >> 2, l) : pes === 'golpes' ? padGolpe(X, i, l) : padCorte(X, i, l)); }
      if (t) fondos.push(g => pes === 'bases' ? BASES.forEach((n, i) => letra(g, n, q[i].x, y + 21, 25, { color: e.tinta, max: q[i].w, crece: 1 })) : letra(g, pes === 'suyos' ? (hay ? 'Tus sonidos y pedazos de canciones' : 'Toca un pad y elige qué suena ahí') : 'Siguen solos el ritmo de la mezcla', x + 12, y + 21, 25, { color: e.tinta, alin: 'left', peso: 500, max: w - (pes === 'suyos' && hay ? 190 : 24), crece: 1 })); return hay;
    };

    /* ----- armado ----- */
    if (conPads) {
      const w1 = baja ? Math.round(P.w * 0.6) : P.w - 20, x1 = P.x + (baja ? 8 : 10), hP = baja ? 66 : 80, hX = 92, hB = baja ? 0 : 126, y1 = P.y + 10 + hP + 6, h1 = P.y + P.h - y1 - (baja ? 8 : hB + hX), x2 = baja ? x1 + w1 + 8 : P.x + 4, w2 = baja ? P.x + P.w - x2 - 4 : P.w - 8, y2 = baja ? (P.y + 76 + P.y + P.h - hX) / 2 : P.y + P.h - hX - hB / 2;
      const hay = pes === 'mezcla' ? mezcla(x1, y1, w1, h1) : grilla(x1, y1, w1, h1), sobra = pes === 'suyos' && hay; pestanas(x1, P.y + 8, sobra && baja ? w1 - 150 : w1, hP); if (sobra) C.push(baja ? cambiar(X, x1 + w1 - 71, P.y + 8 + hP / 2, 138, hP - 4, L) : cambiar(X, x1 + w1 - 78, y1 + 19, 152, 44, { tam: 25 }));
      if (baja) ['A', 'B'].forEach((id, i) => titulo(id, x2 + i * w2 / 2 + 4, P.y + 8, w2 / 2 - 10, 64)); else ['A', 'B'].forEach((id, i) => titulo(id, P.x + i * P.w / 2 + 8, 8, P.w / 2 - 18, techo - 18));
      ['A', 'B'].forEach((id, i) => C.push(...transporte(id, X, { play: [x2 + (i ? w2 - 58 : 58), y2 - 4, 47] }))); const z = reparte(3, x2 + 118, w2 - 236, 6), r = Math.min(34, z[0].w * 0.3); C.push(volPads({ x: z[0].x, y: y2 - 15, r, et: 'Volumen', te: 23 }), filPads({ x: z[1].x, y: y2 - 15, r, et: 'Filtro', te: 23 }), pararTodo(X, z[2].x, y2 - 4, z[2].w, 80, 'Parar', L)); elCruce(x2, P.y + P.h - hX / 2 - 2, w2);
    } else if (baja) {
      const wc = entre(P.w * 0.38, 480, 740), w = (P.w - wc) / 2, xc = P.x + w, hX = 90, hd = P.h - 80, k = Math.min(1, hd / 270), y = P.y + P.h - 8;
      ['A', 'B'].forEach((id, i) => { const x = P.x + (i ? w + wc : 0); titulo(id, x + 12, P.y + 8, w - 24, 62); plato(id, x + 112, P.y + 72, w - 116, hd); C.push(...chicas(transporte(id, X, { play: [x + 62, y - 52 * k, 48 * k], cue: [x + 62, y - 154 * k, 40 * k], sync: [x + 62, y - 238 * k, 100, 62 * k] }))); });
      pestanas(xc, P.y + 8, wc, 66); contenido(xc, P.y + 81, wc, P.h - 81 - hX - 2); elCruce(xc, P.y + P.h - hX / 2 - 2, wc);
    } else {
      const k = entre((P.h - 560) / 360, 0, 1), w = P.w / 2, hP = 74 + 8 * k, hX = 86 + 10 * k, tope = conAguja ? (w - 98) / 2.44 * 2.2 + 8 : w - 98 + 2; let hT = 92 + 14 * k, hC = 226 + 60 * k, hd = P.h - 24 - hP - hX - hT - hC;
      if (hd > tope) { const s = hd - tope; hd = tope; hC += s * 0.8; hT += s * 0.2; } const yt = P.y + 8 + hd + hT / 2, yp = P.y + 10 + hd + hT; corte = yp - P.y - 3;
      ['A', 'B'].forEach((id, i) => { const x = P.x + i * w; titulo(id, x + 8, 8, w - 18, techo - 18); plato(id, x + 6, P.y + 8, w - 10, hd); C.push(...chicas(transporte(id, X, { cue: [x + 58, yt, 40], play: [x + 160, yt, 48], sync: [x + w / 2 + 102, yt, w - 236, 76] }))); });
      pestanas(P.x + 10, yp, P.w - 20, hP); contenido(P.x + 10, yp + hP + 8, P.w - 20, hC); elCruce(P.x + 4, P.y + P.h - hX / 2 - 2, P.w - 8);
    }
    return { estilo: e, controles: C, vu, techo, ancho: W, alto: A, fondo(g) { fondoTel(g, tipo, P, discos, corte); fondos.forEach(f => f(g)); } };
  }
  function fondoTel(g, tipo, P, discos, corte) {
    const o = { luz: 'rgba(255,255,255,.24)', canto: 'rgba(0,0,0,.6)' };
    if (tipo === 'controlador') placa(g, P.x, P.y, P.w, P.h, 22, '#f8f7f4', '#dcdad4'); else placa(g, P.x, P.y, P.w, P.h, 20, '#303035', '#19191c', o);
    if (tipo === 'vinilo') { const w = P.w / 2; if (corte) for (const x of [P.x, P.x + w + 2]) placa(g, x, P.y, w - 2, corte, 18, '#e9e8e5', '#b4b3b0', { sombra: 0 }); else for (const [, , , x, y, w, h] of discos) placa(g, x - 2, y - 4, w - 2, h + 6, 16, '#e9e8e5', '#b4b3b0', { sombra: 0 }); }
    for (const [x, y, r] of discos) {
      if (tipo === 'controlador') { g.fillStyle = 'rgba(0,0,0,.3)'; circ(g, x + 5, y + 8, r + 2); g.fill(); const d = g.createLinearGradient(x - r, y - r, x + r, y + r); d.addColorStop(0, '#fff'); d.addColorStop(1, '#a5a39d'); g.fillStyle = d; circ(g, x, y, r + 2); g.fill(); g.fillStyle = '#0e0e10'; circ(g, x, y, r - 5); g.fill(); }
      else if (tipo === 'vinilo') { g.fillStyle = 'rgba(0,0,0,.34)'; circ(g, x + 4, y + 7, r * 1.09); g.fill(); const d = g.createLinearGradient(x - r, y - r, x + r, y + r); d.addColorStop(0, '#6d6d72'); d.addColorStop(1, '#2a2a2d'); g.fillStyle = d; circ(g, x, y, r * 1.09); g.fill(); g.fillStyle = '#1f1f22'; circ(g, x, y, r * 1.025); g.fill(); }
      else { g.fillStyle = 'rgba(0,0,0,.5)'; circ(g, x + 4, y + 7, r + 4); g.fill(); g.fillStyle = '#0a0a0b'; circ(g, x, y, r + 5); g.fill(); }
    }
  }

  /* medidor de nivel */
  function medidor(g, [x, y1, y2, id], S, e) { const n = 14, v = S.p[id].nivel, h = (y2 - y1) / n; for (let i = 0; i < n; i++) { const u = 1 - i / (n - 1), on = v > u * 0.96 + 0.02; g.fillStyle = on ? (i < 2 ? (e === E.controlador ? '#d12f12' : '#fff') : S.p[id].color) : e.riel; rr(g, x - 5, y1 + i * h + 1.5, 10, h - 3, 2); g.fill(); } }

  const LISTA = [
    { id: 'controlador', nombre: 'Controlador', nota: 'todo en uno, para empezar', crear: controlador },
    { id: 'club', nombre: 'Club', nota: 'dos reproductores y mezclador', crear: club },
    { id: 'vinilo', nombre: 'Vinilo', nota: 'tornamesas para scratch', crear: vinilo },
    { id: 'pads', nombre: 'Pads', nota: 'arma tu propia base', crear: pads }
  ];
  /* f: la forma de la pantalla. Sin ella, o si es 'grande', la mesa completa de siempre */
  function crear(id, X, f) { const m = f && f.forma !== 'grande' ? telefono(id, X, f) : Object.assign({ ancho: ANCHO, alto: ALTO, techo: 0 }, LISTA.find(l => l.id === id).crear(X)); m.id = id; m.porId = new Map(m.controles.map(c => [c.id, c])); return m; }
  function pintarFondo(g, m) { m.fondo(g); m.controles.forEach(c => fijoDe(g, c, m.estilo)); }
  function pintar(g, m, S) { S0 = S; for (const c of m.controles) if (c.tipo === 'disco') { movil(g, c, m.estilo, S); } if (m.vu) m.vu.forEach(v => medidor(g, v, S, m.estilo)); for (const c of m.controles) if (c.tipo !== 'disco' && c.tipo !== 'brazo') movil(g, c, m.estilo, S); for (const c of m.controles) if (c.tipo === 'brazo') movil(g, c, m.estilo, S); }

  return { ANCHO, ALTO, COLORES, TINTA, HUESO, LISTA, FUENTE, NUM, crear, pintarFondo, pintar, vinilote, contorno, distancia, letra, rr, circ, mezcla, set escala(v) { escala = v; }, get escala() { return escala; } };
})();
