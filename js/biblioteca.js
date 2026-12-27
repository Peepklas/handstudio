/* biblioteca.js: lo que metes en la mesa. Distingue una canción de un sonido corto, abre los ZIP,
   sigue la carpeta que arrastres y deja cada sonido listo para tocarlo con un pad.
   Todo se lee aquí mismo, en tu navegador: nada sale de tu equipo. */
const Biblioteca = (() => {
  'use strict';
  const TOPE = 30; // segundos: hasta aquí es un sonido; si dura más, es una canción
  const AUDIO = /\.(mp3|wav|wave|m4a|ogg|oga|flac|aac|opus|weba)$/i, VIDEO = /\.(webm|mp4)$/i, ZIP = /\.zip$/i;
  const esZip = f => ZIP.test(f.name) || /^application\/(x-)?zip/.test(f.type);
  const esAudio = f => !f.name.startsWith('._') && (AUDIO.test(f.name) || (/^audio\//.test(f.type) && !/midi|mpegurl|scpls/.test(f.type)));
  const sirve = f => esAudio(f) || (VIDEO.test(f.name) && !f.name.startsWith('._')); // un video también sirve si lo metes a propósito: se usa su audio
  const entre = (x, a, b) => x < a ? a : x > b ? b : x, mod = (a, b) => ((a % b) + b) % b;

  /* ---------- cuánto dura ---------- */
  async function largoWav(f) {
    const v = new DataView(await f.slice(0, 65536).arrayBuffer()), t = i => String.fromCharCode(v.getUint8(i), v.getUint8(i + 1), v.getUint8(i + 2), v.getUint8(i + 3)); if (v.byteLength < 44 || t(0) !== 'RIFF') return 0;
    let i = 12, tasa = 0; while (i + 8 <= v.byteLength) { const n = v.getUint32(i + 4, true), que = t(i); if (que === 'fmt ' && i + 20 <= v.byteLength) tasa = v.getUint32(i + 16, true); if (que === 'data') return tasa ? Math.min(n || Infinity, f.size - i - 8) / tasa : 0; i += 8 + n + (n & 1); } return 0;
  }
  const largoComun = f => new Promise(s => {
    const a = new Audio(), u = URL.createObjectURL(f), fin = v => { clearTimeout(t); a.onloadedmetadata = a.onerror = null; a.removeAttribute('src'); a.load(); URL.revokeObjectURL(u); s(v); }, t = setTimeout(() => fin(0), 5000);
    a.preload = 'metadata'; a.onloadedmetadata = () => fin(isFinite(a.duration) ? a.duration : 0); a.onerror = () => fin(0); a.src = u;
  });
  /* si el navegador no lo dice, se calcula por el peso */
  async function largoDe(f) { try { return (/\.wave?$/i.test(f.name) && await largoWav(f)) || await largoComun(f) || f.size / 16000; } catch (_) { return f.size / 16000; } }
  async function largos(l, avance) { const m = new Map(); let k = 0; const uno = async () => { while (k < l.length) { const f = l[k++]; m.set(f, await largoDe(f)); if (avance) avance(m.size, l.length); } }; await Promise.all(Array.from({ length: 6 }, uno)); return m; }

  /* ---------- ZIP ---------- */
  const leerDe = f => async (a, b) => new DataView(await f.slice(a, b).arrayBuffer());
  /* lo que trae un ZIP, mirando solo su índice */
  async function indiceZip(f) {
    const leer = leerDe(f), cola = await leer(Math.max(0, f.size - 65557), f.size); let e = cola.byteLength - 22; while (e >= 0 && cola.getUint32(e, true) !== 0x06054b50) e--; if (e < 0) throw new Error('no es un ZIP');
    const n = cola.getUint16(e + 10, true), ini = cola.getUint32(e + 16, true), d = await leer(ini, ini + cola.getUint32(e + 12, true)), l = []; if (ini === 0xffffffff) throw new Error('demasiado grande'); let i = 0, conClave = 0;
    for (let k = 0; k < n && i + 46 <= d.byteLength && d.getUint32(i, true) === 0x02014b50; k++) {
      const u16 = q => d.getUint16(i + q, true), u32 = q => d.getUint32(i + q, true), marca = u16(8), largo = u16(28), b = new Uint8Array(d.buffer, d.byteOffset + i + 46, Math.min(largo, d.byteLength - i - 46)); let nombre; try { nombre = new TextDecoder('utf-8', { fatal: true }).decode(b); } catch (_) { nombre = new TextDecoder('windows-1252').decode(b); }
      const x = { nombre: nombre.split(/[\\/]/).pop(), met: u16(10), peso: u32(20), real: u32(24), lugar: u32(42), fecha: +new Date((u16(14) >> 9) + 1980, (u16(14) >> 5 & 15) - 1, u16(14) & 31, u16(12) >> 11, u16(12) >> 5 & 63, (u16(12) & 31) * 2) || 0 }; i += 46 + largo + u16(30) + u16(32);
      if (/(^|\/)__MACOSX\//.test(nombre) || x.nombre.startsWith('._') || !AUDIO.test(x.nombre) || !x.real || x.real > 4e8) continue; if (marca & 1) { conClave++; continue; } if (l.length < 400) l.push(x);
    }
    return { l, conClave };
  }
  const contarZip = async f => (await indiceZip(f)).l.length;
  /* saca los archivos de audio que trae un ZIP, sin tocar lo demás */
  async function abrirZip(f) {
    const { l, conClave } = await indiceZip(f), leer = leerDe(f), fuera = []; for (const x of l) {
      const c = await leer(x.lugar, x.lugar + 30), a = x.lugar + 30 + c.getUint16(26, true) + c.getUint16(28, true), trozo = f.slice(a, a + x.peso); let datos = null;
      if (x.met === 0) datos = await trozo.arrayBuffer(); else if (x.met === 8 && typeof DecompressionStream === 'function') { try { datos = await new Response(trozo.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); } catch (_) { /* dañado: se salta */ } }
      if (datos) fuera.push(new File([datos], x.nombre, { type: tipoDe(x.nombre), lastModified: x.fecha }));
    }
    if (!fuera.length && conClave) throw new Error('tiene contraseña'); return fuera;
  }
  const tipoDe = n => ({ mp3: 'audio/mpeg', wav: 'audio/wav', wave: 'audio/wav', m4a: 'audio/mp4', aac: 'audio/aac', flac: 'audio/flac', opus: 'audio/ogg', ogg: 'audio/ogg', oga: 'audio/ogg', weba: 'audio/webm' })[n.split('.').pop().toLowerCase()] || '';

  /* ---------- la carpeta que arrastras ---------- */
  /* Cada vez que se le pregunta, dice qué archivos nuevos hay. El navegador solo lo permite mientras la página siga abierta. */
  function seguir(raiz) {
    const vistos = new Map(); // lugar → true si ya se avisó, o lo que pesaba la vez pasada, por si todavía se está copiando
    async function recorrer(d, lugar, nivel, l) {
      const r = d.createReader(); for (;;) {
        const x = await new Promise((s, n) => r.readEntries(s, n)); if (!x.length) return;
        for (const h of x) { if (l.size >= 4000) return; if (h.name.startsWith('.')) continue; if (h.isDirectory) { if (nivel < 4 && h.name !== '__MACOSX' && h.name !== 'node_modules') await recorrer(h, lugar + h.name + '/', nivel + 1, l).catch(() => {}); } else if (AUDIO.test(h.name) || ZIP.test(h.name)) l.set(lugar + h.name, h); }
      }
    }
    return {
      nombre: raiz.name,
      async leer(primera) {
        const l = new Map(), nuevos = []; await recorrer(raiz, '', 0, l); for (const k of vistos.keys()) if (!l.has(k)) vistos.delete(k); // si lo borras y lo vuelves a bajar, cuenta como nuevo
        for (const [k, h] of l) { if (vistos.get(k) === true) continue; const f = await new Promise(s => h.file(s, () => s(null))); if (!f || !f.size) continue; if (primera || vistos.get(k) === f.size) { vistos.set(k, true); nuevos.push(f); } else vistos.set(k, f.size); }
        return nuevos;
      }
    };
  }

  /* ---------- nombres ---------- */
  const sinCopia = n => n.replace(/\.[^.]+$/, '').replace(/\s*\(\d{1,2}\)$/, ''); // "Bocina (1).mp3" es la misma "Bocina.mp3"
  const gemela = f => sinCopia(f.name).toLowerCase() + '|' + f.size;
  /* "vine-boom-sound-effect-240236.mp3" queda como "Vine boom" */
  function nombreDe(n) {
    let s = sinCopia(n); const fs = s.match(/^\d{3,}__.+?__(.+)$/); if (fs) s = fs[1]; s = s.replace(/_+/g, ' '); if (!/\s/.test(s)) s = s.replace(/-+/g, ' ');
    s = s.replace(/\s*[([][^)\]]*(\.(com|net|org|io|cc)|\bmp3\b|\bwww\b|official|oficial)[^)\]]*[)\]]/gi, ' ').replace(/\b(www\.)?[\w-]+\.(com|net|org|io|cc)\b/gi, ' ')
      .replace(/\b(sound ?effects?|efectos? de sonidos?|sfx|(no|free|libre de) copyright|royalty free|free download|(mp3 )?(free )?download|descargar?( gratis)?|mp3|hq|hd|\d{2,3} ?kbps)\b/gi, ' ').replace(/[([]\s*[)\]]/g, ' ').replace(/(\s+\d{4,})+\s*$/, '').replace(/\s+/g, ' ').replace(/^[\s\-–—.,]+|[\s\-–—.,]+$/g, '');
    return s ? s[0].toUpperCase() + s.slice(1) : sinCopia(n).trim() || 'Sonido';
  }

  /* ---------- loops ---------- */
  const LARGOS = [1, 2, 4, 8, 16, 32, 64];
  /* Un loop dura justo una cantidad redonda de pulsos. Si el nombre dice su tempo, basta comprobar el largo.
     Si no, se prueba cada largo posible: en un loop caen golpes justo en los pulsos, en un efecto o en una voz no. */
  function ritmoDe(nombre, son) {
    const { L, R, sr } = son, n = L.length, dice = [...sinCopia(nombre).replace(/_/g, ' ').matchAll(/(?:^|[^\d.])(\d{2,3}(?:\.\d+)?)\s*(bpm)?(?![\d.])/gi)].map(m => ({ bpm: +m[1], seguro: !!m[2] })).filter(x => x.bpm >= 55 && x.bpm <= 200);
    const [a, b] = bordes(son), ini = a < 0.09 ? a : 0; // los MP3 traen unas milésimas de silencio al principio
    const calza = (bpm, tol) => { for (const dur of [n / sr, n / sr - ini, b - ini]) for (const p of LARGOS) if (Math.abs(dur * bpm / 60 / p - 1) < tol) return p; return 0; };
    for (const x of dice.sort((p, q) => q.seguro - p.seguro)) { const p = calza(x.bpm, x.seguro ? 0.02 : 0.008); if (p && (x.seguro || p >= 4)) return arreglo(x.bpm, p, ini, n / sr); }
    if (n / sr < 1.3 || b < n / sr * 0.9) return null; // muy corto, o termina apagándose: es un efecto
    const m = new Float32Array(n); for (let i = 0; i < n; i++) m[i] = L[i] + R[i]; const g = Estirar.golpes(m, sr).map(x => x / sr); if (g.length < 6) return null;
    let mejor = null; for (const dur of [n / sr - ini, n / sr, b - 0.04 - ini]) for (const p of LARGOS) {
      let bpm = 60 * p / dur; if (bpm < 70 || bpm > 180 || p < 4) continue; const en = []; for (let k = 1; k < p; k++) { const x = g.find(x => Math.abs(x - ini - k * 60 / bpm) < 0.012); if (x !== undefined) en.push([k, x - ini]); } // en qué pulsos cae un golpe
      if (en.length / (p - 1) < 0.66 || (mejor && Math.abs(Math.log2(bpm / 112)) >= Math.abs(Math.log2(mejor.bpm / 112)) - 0.02)) continue;
      if (dur < n / sr - ini - 0.004) { let a = 0, c = 0; for (const [k, x] of en) { a += k * x; c += k * k; } bpm = 60 * c / a; } /* trae silencio al final: su largo de verdad lo dicen los golpes */ mejor = { bpm, p };
    }
    return mejor && arreglo(mejor.bpm, mejor.p, ini, n / sr);
  }
  const arreglo = (bpm, pulsos, ini, dur) => { const largo = pulsos * 60 / bpm, a = ini + largo <= dur + 0.002 ? ini : Math.max(0, dur - largo); return { bpm: Math.round(bpm * 100) / 100, pulsos, a, b: a + largo }; };

  /* ---------- dejar un sonido listo para un pad ---------- */
  /* dónde empieza y dónde termina de verdad, sin el silencio: así el pad responde al tiro */
  function bordes({ L, R, sr }) {
    const n = L.length; let p = 0; for (let i = 0; i < n; i++) { const x = Math.max(Math.abs(L[i]), Math.abs(R[i])); if (x > p) p = x; } if (p < 1e-4) return [0, n / sr];
    let i = 0, j = n - 1; while (i < n && Math.abs(L[i]) < p * 0.012 && Math.abs(R[i]) < p * 0.012) i++; while (j > i && Math.abs(L[j]) < p * 0.004 && Math.abs(R[j]) < p * 0.004) j--; return [Math.max(0, i / sr - 0.003), Math.min(n / sr, j / sr + 0.04)];
  }
  /* la forma del sonido en N barras, para dibujarlo */
  function silueta(L, desde, dura, N, curva = 1) {
    const v = new Float32Array(N), f = new Uint8Array(N); let m = 1e-4; for (let q = 0; q < N; q++) { let x = 0; for (let i = Math.floor(q * dura / N), z = Math.max(i + 1, Math.floor((q + 1) * dura / N)); i < z; i += dura > N * 9 ? 3 : 1) { const y = Math.abs(L[desde + i] || 0); if (y > x) x = y; } v[q] = x; if (x > m) m = x; }
    for (let q = 0; q < N; q++) f[q] = 255 * Math.pow(v[q] / m, curva); return f;
  }
  /* son: { L, R, sr }; op: { a, b: de qué segundo a qué segundo; bucle; ritmo: { bpm, pulsos } si sigue el tempo de la mesa } */
  function preparar(son, op) {
    const { L, R, sr } = son, n = L.length, a = entre(Math.round(op.a * sr), 0, n - 1), total = Math.max(Math.round(sr * 0.02), Math.min(n - a, Math.round((op.b - op.a) * sr))), ritmo = op.bucle && op.ritmo ? op.ritmo : null, F = Math.round(sr * 0.005);
    const dura = op.bucle && !ritmo ? Math.max(F, total - F) : total, antes = ritmo ? Math.round(sr * 0.05) : 0, largo = antes + dura + (ritmo ? Math.round(sr * 0.12) : op.bucle ? F : 0), de = ritmo ? i => a + mod(i, dura) : i => a + i; // un loop se une con su propio principio
    const x = new Float32Array(largo), y = new Float32Array(largo), l = new Int16Array(largo), r = new Int16Array(largo); for (let i = 0; i < largo; i++) { const k = de(i - antes); x[i] = L[k] || 0; y[i] = R[k] || 0; l[i] = entre(x[i], -1, 1) * 32767; r[i] = entre(y[i], -1, 1) * 32767; }
    const seg = dura / sr; return { L: l, R: r, sr, antes, dura, seg, libre: !ritmo, bucle: !!op.bucle, bpm: ritmo ? ritmo.pulsos * 60 / seg : 120, pulsos: ritmo ? ritmo.pulsos : seg * 2, largo: ritmo ? String(ritmo.pulsos) : (seg < 9.95 ? seg.toFixed(1).replace('.', ',') : Math.round(seg)) + ' s', g: Estirar.nivelar(x, y, antes, dura), desde: 0, forma: silueta(x, antes, dura, 36, 1.3), recorte: [op.a, op.b], ritmo };
  }

  return { TOPE, LARGOS, esZip, esAudio, sirve, largoDe, largos, contarZip, abrirZip, seguir, gemela, nombreDe, sinCopia, ritmoDe, bordes, silueta, preparar };
})();
if (typeof globalThis !== 'undefined') globalThis.Biblioteca = Biblioteca;
