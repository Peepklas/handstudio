/* estudio-trabajador.js: hace los golpes y exporta las canciones del estudio sin trabar la pantalla */
'use strict';
importScripts('temas.js', 'estirar.js', 'estudio-musica.js', 'estudio-dsp.js');

/* los golpes se hacen una vez por trabajador, aunque se toque el proyecto varias veces */
const hechos = new Map(), golpe = (id, sr) => { const k = id + sr; if (!hechos.has(k)) hechos.set(k, { ...Musica.hacerGolpe(id, sr), sr }); return hechos.get(k); };

/* toca el proyecto más rápido que el tiempo real. m.pat: solo ese patrón, como un loop que se une con su propio principio.
   solito: la canción entera, pero escuchando un solo patrón. largo: hasta dónde llegar, para que todas las pistas midan lo mismo */
function tocar(m, avance, solito, largo) {
  const { p, sr } = m, d = new EstudioDSP(sr), N = 128, paso = sr * 60 / p.bpm / 4; for (const c of p.canales) if (c.tipo === 'muestra' && !d.sones.has(c.son)) { const s = m.sones[c.son] || (Musica.porId.has(c.son) ? golpe(c.son, sr) : null); if (s) d.orden({ o: 'muestra', id: c.son, ...s }); } for (const q of p.pistas || []) for (const k of q.clips) if (!d.sones.has(k.son) && m.sones[k.son]) d.orden({ o: 'muestra', id: k.son, ...m.sones[k.son] }); d.proyecto(p); d.solito = solito || null; // los tuyos vienen en el mensaje; los demás se hacen aquí
  const q = m.pat && p.patrones.find(x => x.id === m.pat), uno = q ? Math.round(q.pasos * paso) : Math.round(p.compases * 16 * paso), n = largo || (q ? uno * 2 : uno + Math.round(sr * 3.5)), L = new Float32Array(n + N), R = new Float32Array(n + N), a = new Float32Array(N), b = new Float32Array(N);
  d.orden(q ? { o: 'tocar', modo: 'patron', pat: q.id, pos: 0 } : { o: 'tocar', modo: 'cancion', pos: 0, repite: false });
  for (let i = 0, k = 0; i < n; i += N, k++) { d.procesar(a, b, N); L.set(a, i); R.set(b, i); if (k % 1500 === 0) avance(i / n); }
  if (q) return { L: L.slice(uno, uno * 2), R: R.slice(uno, uno * 2) }; // la segunda vuelta ya trae la cola de la primera
  let z = n; if (!largo) { while (z > uno && Math.abs(L[z]) < 6e-4 && Math.abs(R[z]) < 6e-4) z--; z = Math.min(n, z + Math.round(sr * 0.25)); } const f = Math.round(sr * 0.25); for (let i = 0; i < f; i++) { const g = i / f; L[z - 1 - i] *= g; R[z - 1 - i] *= g; } return { L: L.subarray(0, z), R: R.subarray(0, z) };
}

function wav({ L, R }, sr) {
  const n = L.length, b = new ArrayBuffer(44 + n * 4), v = new DataView(b), t = (i, s) => { for (let k = 0; k < s.length; k++) v.setUint8(i + k, s.charCodeAt(k)); };
  t(0, 'RIFF'); v.setUint32(4, 36 + n * 4, true); t(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 2, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 4, true); v.setUint16(32, 4, true); v.setUint16(34, 16, true); t(36, 'data'); v.setUint32(40, n * 4, true);
  const s = new Int16Array(b, 44); for (let i = 0; i < n; i++) { s[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; s[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; } return b;
}

/* un poco más bajo que el WAV: al comprimir, la onda se pasa del borde y se rompería */
function mp3({ L, R }, sr, avance, m) {
  if (typeof lamejs === 'undefined') importScripts('../lib/lamejs.iife.js'); const e = new lamejs.Mp3Encoder(2, sr, 256), n = L.length, l = new Int16Array(1152), r = new Int16Array(1152), p = [];
  for (let i = 0, k = 0; i < n; i += 1152, k++) { const m = Math.min(1152, n - i); for (let j = 0; j < m; j++) { l[j] = Math.max(-1, Math.min(1, L[i + j])) * 30100; r[j] = Math.max(-1, Math.min(1, R[i + j])) * 30100; } const x = e.encodeBuffer(m === 1152 ? l : l.slice(0, m), m === 1152 ? r : r.slice(0, m)); if (x.length) p.push(new Uint8Array(x)); if (k % 200 === 0) avance(i / n); }
  const z = e.flush(); if (z.length) p.push(new Uint8Array(z)); return new Blob([etiqueta({ TIT2: m.nombre, TBPM: String(m.p.bpm) }), ...p], { type: 'audio/mpeg' });
}
/* el nombre y el tempo van dentro del MP3 (ID3), para que los reproductores los muestren */
function etiqueta(datos) {
  const l = []; for (const id in datos) { const t = datos[id], u = new Uint8Array(10 + 3 + t.length * 2), v = new DataView(u.buffer); for (let i = 0; i < 4; i++) u[i] = id.charCodeAt(i); v.setUint32(4, 3 + t.length * 2); u[10] = 1; u[11] = 0xff; u[12] = 0xfe; for (let i = 0; i < t.length; i++) v.setUint16(13 + i * 2, t.charCodeAt(i), true); l.push(u); }
  const n = l.reduce((s, x) => s + x.length, 0), c = new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, n >> 21 & 127, n >> 14 & 127, n >> 7 & 127, n & 127]); return new Blob([c, ...l]);
}

/* varios archivos en un ZIP, sin comprimir */
const TABLA = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), suma = u => { let c = 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = TABLA[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
class Zip {
  constructor() { this.partes = []; this.indice = []; this.lugar = 0; const d = new Date(); this.hora = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1; this.dia = d.getFullYear() - 1980 << 9 | d.getMonth() + 1 << 5 | d.getDate(); }
  comun(v, i, x) { v.setUint16(i, 20, true); v.setUint16(i + 2, 0x800, true); v.setUint16(i + 4, 0, true); v.setUint16(i + 6, this.hora, true); v.setUint16(i + 8, this.dia, true); v.setUint32(i + 10, x.suma, true); v.setUint32(i + 14, x.peso, true); v.setUint32(i + 18, x.peso, true); v.setUint16(i + 22, x.n.length, true); }
  meter(nombre, datos) { const u = new Uint8Array(datos), x = { n: new TextEncoder().encode(nombre), suma: suma(u), peso: u.length, lugar: this.lugar }, v = new DataView(new ArrayBuffer(30)); v.setUint32(0, 0x04034b50, true); this.comun(v, 4, x); this.partes.push(v.buffer, x.n, new Blob([datos])); this.indice.push(x); this.lugar += 30 + x.n.length + x.peso; }
  cerrar() { let t = 0; for (const x of this.indice) { const v = new DataView(new ArrayBuffer(46)); v.setUint32(0, 0x02014b50, true); v.setUint16(4, 20, true); this.comun(v, 6, x); v.setUint32(42, x.lugar, true); this.partes.push(v.buffer, x.n); t += 46 + x.n.length; } const v = new DataView(new ArrayBuffer(22)), n = this.indice.length; v.setUint32(0, 0x06054b50, true); v.setUint16(8, n, true); v.setUint16(10, n, true); v.setUint32(12, t, true); v.setUint32(16, this.lugar, true); this.partes.push(v.buffer); return new Blob(this.partes, { type: 'application/zip' }); }
}
/* la canción completa y cada patrón por separado, todos del mismo largo para que calcen en otro programa */
function pistas(m, avance) {
  const usados = [...m.p.patrones.filter(q => m.p.barras.some(b => b.some(x => x[0] === q.id))), ...(m.p.pistas || [])], T = usados.length + 1, z = new Zip(), t = tocar(m, avance([0, 1 / T])), n = t.L.length; z.meter(m.nombre + '.wav', wav(t, m.sr)); usados.forEach((q, i) => z.meter('Pistas/' + (i + 1) + ' ' + m.nombres[q.id] + '.wav', wav(tocar(m, avance([(i + 1) / T, (i + 2) / T]), q.id, n), m.sr))); return { blob: z.cerrar(), dura: n / m.sr };
}

self.onmessage = e => {
  const m = e.data, avance = de => x => self.postMessage({ n: m.n, avance: de[0] + (de[1] - de[0]) * x });
  try {
    if (m.tipo === 'golpe') { const { L, R } = Musica.hacerGolpe(m.id, m.sr); self.postMessage({ n: m.n, L, R }, [...new Set([L.buffer, R.buffer])]); }
    else if (m.tipo === 'loop') { // un loop tuyo en el tempo de la canción, sin cambiarle el tono
      const a = Math.round(m.a * m.sr), n = Math.round((m.b - m.a) * m.sr), s = Estirar.estirar(m.L, m.R, m.sr, a, n, m.r, true); self.postMessage({ n: m.n, L: s.L, R: s.R }, [s.L.buffer, s.R.buffer]);
    } else if (m.tipo === 'voz') { // una toma: primero sus notas, después el tempo. an: lo que ya se escuchó de ella, si se sabe
      if (typeof Afinar === 'undefined') importScripts('afinar.js'); let y = m.x, an = null; if (m.fuerza || m.corre) { an = m.an || Afinar.analizar(m.x, m.sr); y = Afinar.afinar(m.x, m.sr, an, { fuerza: m.fuerza, corre: m.corre, tono: m.tono, raiz: m.raiz, escala: m.escala }); }
      if (Math.abs(m.r - 1) >= 1e-4) y = Estirar.estirar(y, y, m.sr, 0, y.length, m.r, false).L; self.postMessage({ n: m.n, L: y, an: m.an ? undefined : an }, [y.buffer]);
    } else if (m.tipo === 'exportar' && m.formato === 'pistas') self.postMessage({ n: m.n, ...pistas(m, avance) });
    else if (m.tipo === 'exportar') { // un MP3 no acepta cualquier frecuencia: si la tarjeta de sonido usa otra, se hace a 44.100
      const s = tocar(m, avance([0, m.formato === 'mp3' ? 0.5 : 0.95])); if (m.formato === 'crudo') self.postMessage({ n: m.n, L: s.L, R: s.R }, [s.L.buffer, s.R.buffer].filter((x, i, l) => l.indexOf(x) === i)); else self.postMessage({ n: m.n, blob: m.formato === 'wav' ? new Blob([wav(s, m.sr)], { type: 'audio/wav' }) : mp3(s, m.sr, avance([0.5, 1]), m), dura: s.L.length / m.sr });
    }
  } catch (err) { self.postMessage({ n: m.n, error: String(err && err.message || err) }); }
};
