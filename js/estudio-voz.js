/* estudio-voz.js: el micrófono. Lo abre solo mientras grabas, mide cuánto se atrasa tu equipo para que la voz calce con la música,
   y convierte cada toma en un archivo. Todo pasa en tu navegador: la voz no se envía a ninguna parte. */
const Voz = (() => {
  'use strict';
  const entre = (x, a, b) => x < a ? a : x > b ? b : x;
  const PORQUE = { NotAllowedError: 'El micrófono no tiene permiso aquí. Si acabas de permitirlo, espera a que la página se recargue y toca Grabar otra vez. Si no, abre la página en Chrome y acepta el permiso.', NotFoundError: 'No encontré ningún micrófono. Conecta uno y prueba de nuevo.', NotReadableError: 'Otro programa está usando el micrófono. Ciérralo y prueba de nuevo.', OverconstrainedError: 'Ese micrófono ya no está. Elige otro en las opciones de la voz.' };
  const EN_APP = 'La app de Claude no deja usar el micrófono. Graba tu voz con las notas de voz del teléfono y tráela aquí, o abre esta página en el navegador para cantar encima de la canción.';
  const porque = (x, enTelefono) => enTelefono && x && x.name === 'NotAllowedError' ? 'El micrófono no tiene permiso aquí. Si acabas de permitirlo, toca Grabar otra vez. ' + EN_APP : PORQUE[x && x.name] || 'Aquí no se puede usar el micrófono. Abre la página en Chrome.';

  /* ---------- abrir y cerrar ---------- */
  let flujo = null, fuente = null;
  /* op: { ctx, nodo: a dónde llega, mic: cuál, parlantes: si la música suena por parlantes, se intenta quitar de la grabación } */
  async function abrir(op) {
    cerrar(); if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('sin micrófono'); const audio = { echoCancellation: !!op.parlantes, noiseSuppression: !!op.parlantes, autoGainControl: false, channelCount: 1 }; if (op.mic) audio.deviceId = { exact: op.mic };
    Motor.sesion('play-and-record');
    try { flujo = await navigator.mediaDevices.getUserMedia({ audio }).catch(x => { if (!op.mic || x.name === 'NotAllowedError') throw x; delete audio.deviceId; return navigator.mediaDevices.getUserMedia({ audio }); }); } catch (x) { Motor.sesion('playback'); throw x; } // si el elegido ya no está, se usa el del equipo
    const pista = flujo.getAudioTracks()[0]; pista.onended = () => { if (op.alPerder) op.alPerder(); }; fuente = op.ctx.createMediaStreamSource(flujo); fuente.connect(op.nodo); const s = pista.getSettings ? pista.getSettings() : {}; return { nombre: pista.label || 'Micrófono', id: s.deviceId || '', latencia: s.latency || 0 };
  }
  function cerrar() { if (fuente) { try { fuente.disconnect(); } catch (_) { /* ya estaba suelto */ } fuente = null; } if (flujo) { for (const t of flujo.getTracks()) { t.onended = null; t.stop(); } flujo = null; Motor.sesion('playback'); } }
  /* los micrófonos del equipo. Sus nombres recién se saben después de dar el permiso */
  async function microfonos() { try { return (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput' && d.deviceId && d.label && d.deviceId !== 'communications').map(d => ({ id: d.deviceId, nombre: d.label.replace(/\s*\([0-9a-f]{4}:[0-9a-f]{4}\)$/i, '') })); } catch (_) { return []; } }

  /* ---------- el atraso ----------
     Lo que cantas llega tarde: la música demora en salir y el micrófono en entrar. Si los clics de la cuenta se alcanzan a oír en la
     grabación, dicen exactamente cuánto. clics: [{ i: en qué muestra se tocó, f: su tono }]. Devuelve segundos, o null si no se oyen */
  function atraso(x, sr, clics, tope = 0.45) {
    const alfa = Math.exp(-1 / (0.012 * sr)), D = Math.round(tope * sr), curvas = []; for (const c of clics) {
      const n = Math.min(x.length - c.i, D + Math.round(0.06 * sr)); if (n < D * 0.6 || c.i < 0) continue; const e = new Float32Array(D); let a = 0, b = 0; // filtro calzado con la forma del clic, recorrido de atrás para adelante
      for (let k = n - 1; k >= 0; k--) { const f = 6.283185307 * c.f * k / sr, v = x[c.i + k]; a = v * Math.cos(f) + alfa * a; b = v * Math.sin(f) + alfa * b; if (k < D) e[k] = Math.hypot(a, b); }
      const o = Float32Array.from(e).sort(), medio = o[o.length >> 1] + 1e-7; for (let k = 0; k < D; k++) e[k] /= medio; curvas.push(e);
    }
    if (curvas.length < 3) return null; let mejor = 0, d = -1; for (let k = Math.round(0.002 * sr); k < D; k++) { let s = 0; for (const e of curvas) s += Math.log(e[k] + 1e-3); if (s > mejor) { mejor = s; d = k; } } if (d < 0) return null;
    const W = Math.round(0.004 * sr); let claros = 0; for (const e of curvas) { let m = 0, en = 0; for (let k = 0; k < D; k++) if (e[k] > m) { m = e[k]; en = k; } if (m > 7 && Math.abs(en - d) <= W) claros++; } return claros >= Math.max(3, Math.ceil(curvas.length * 0.75)) ? d / sr : null; // casi todos los clics tienen que decir lo mismo
  }

  function fourier(n) { // transformada rápida, para comparar dos sonidos
    const c = new Float64Array(n / 2), s = new Float64Array(n / 2), rev = new Uint32Array(n); for (let i = 0; i < n / 2; i++) { c[i] = Math.cos(6.283185307179586 * i / n); s[i] = Math.sin(6.283185307179586 * i / n); } for (let i = 1; i < n; i++) rev[i] = rev[i >> 1] >> 1 | (i & 1 ? n >> 1 : 0);
    return (re, im) => { for (let i = 0; i < n; i++) { const j = rev[i]; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } } for (let l = 2; l <= n; l <<= 1) { const h = l >> 1, p = n / l; for (let i = 0; i < n; i += l) for (let k = 0, q = 0; k < h; k++, q += p) { const a = i + k, b = a + h, x = re[b] * c[q] + im[b] * s[q], y = im[b] * c[q] - re[b] * s[q]; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } } };
  }
  /* Con audífonos los clics no se oyen en la grabación, pero casi siempre se cuela un hilo de música. Se compara lo que salió (y, reducido
     cuatro veces) con lo que entró, sobre todo mientras no cantas. Solo vale si dos mitades distintas dicen lo mismo */
  function colada(x, y, sr) {
    const fs = sr / 4, n = Math.min(x.length >> 2, y.length), e = new Float32Array(n); for (let i = 0; i < n; i++) e[i] = (x[i * 4] + x[i * 4 + 1] + x[i * 4 + 2] + x[i * 4 + 3]) / 4;
    const N = 8192, F = 16384, antes = Math.min(N - 200, Math.round(0.5 * fs)), l = []; for (let i = antes; i + N <= n; i += N >> 1) { let a = 0, b = 0; for (let k = i; k < i + N; k += 3) { a += e[k] * e[k]; b += y[k] * y[k]; } if (b > N * 1e-6) l.push({ i, r: a / b }); }
    if (l.length < 6) return null; l.sort((a, b) => a.r - b.r); const usa = l.slice(0, Math.min(60, Math.max(6, Math.ceil(l.length * 0.6)))), tf = fourier(F), sumas = [0, 1].map(() => [new Float64Array(F), new Float64Array(F)]), k0 = Math.ceil(120 * F / fs), k1 = Math.floor(Math.min(5200, fs * 0.45) * F / fs);
    usa.forEach(({ i }, q) => { // los dos van en una sola transformada: uno en la parte real y otro en la imaginaria
      const re = new Float64Array(F), im = new Float64Array(F), [sr1, si1] = sumas[q & 1]; for (let k = 0; k < N; k++) re[antes + k] = e[i + k] * (0.5 - 0.5 * Math.cos(6.283185307 * k / N)); for (let k = 0; k < N + antes; k++) im[k] = y[i - antes + k]; tf(re, im);
      for (let k = k0; k < k1; k++) { const j = F - k, a = (re[k] + re[j]) / 2, b = (im[k] - im[j]) / 2, c = (im[k] + im[j]) / 2, d = (re[j] - re[k]) / 2, m = Math.hypot(a, b) * Math.hypot(c, d) + 1e-12; sr1[k] += (a * c + b * d) / m; si1[k] += (b * c - a * d) / m; }
    });
    const pico = (re, im) => { const a = Float64Array.from(re), b = im.map(v => -v); tf(a, b); let m = 0, en = 0, s = 0; for (let k = 0; k <= antes; k++) { s += a[k] * a[k]; if (a[k] > m) { m = a[k]; en = k; } } return { en, claro: m / Math.sqrt(s / (antes + 1) + 1e-12) }; }, [p, q] = sumas.map(([a, b]) => pico(a, b)), t = pico(sumas[0][0].map((v, k) => v + sumas[1][0][k]), sumas[0][1].map((v, k) => v + sumas[1][1][k]));
    return Math.abs(p.en - q.en) <= fs * 0.0006 && Math.abs(t.en - p.en) <= fs * 0.0006 && t.claro > 9 && Math.min(p.claro, q.claro) > 5.5 && t.en > fs * 0.002 ? t.en / fs : null;
  }

  /* ---------- las tomas ---------- */
  /* qué tan fuerte cantaste: se miran los momentos con voz, no los silencios, aunque cantes un pedacito. Devuelve cuánto hay que subirla (g),
     cuánto ruido de pieza hay debajo, ya con esa subida, su punto más fuerte y si se saturó */
  function nivel(x, sr, a = 0, b = x.length) {
    const B = Math.round(sr * 0.05), l = [], todos = []; let pico = 0, tope = 0; for (let i = 0; i + B <= x.length; i += B) { let s = 0; const dentro = i >= a && i < b; for (let k = i; k < i + B; k++) { const v = x[k] < 0 ? -x[k] : x[k]; s += v * v; if (dentro) { if (v > pico) pico = v; if (v > 0.985) tope++; } } todos.push(s / B); if (dentro) l.push(s / B); }
    const media = q => q.length ? q.reduce((s, v) => s + v, 0) / q.length : 0, o = l.slice().sort((p, q) => q - p), ref = o[Math.min(o.length - 1, Math.max(1, o.length * 0.01 | 0))] || 0, m1 = media(o.filter(v => v > ref * 0.016)), m2 = media(o.filter(v => v > m1 * 0.1)), g = entre(0.118 / (Math.sqrt(m2) + 1e-6), 0.1, 90);
    todos.sort((p, q) => p - q); const piso = Math.sqrt(todos[todos.length * 0.1 | 0] || 0); return { g, ruido: Math.min(0.016, piso * g), pico, saturada: tope > sr * 0.002, callada: pico < 0.0018 };
  }
  /* su forma, para dibujarla: 60 barras por segundo */
  const POR = 60;
  function forma(x, sr) { const n = Math.ceil(x.length / sr * POR), v = new Float32Array(n), p = sr / POR; for (let q = 0; q < n; q++) { let m = 0; for (let i = q * p | 0, z = Math.min(x.length, (q + 1) * p | 0); i < z; i += 2) { const y = x[i] < 0 ? -x[i] : x[i]; if (y > m) m = y; } v[q] = m; } return v; }
  function aWav(x, sr) {
    const n = x.length, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), t = (i, s) => { for (let k = 0; k < s.length; k++) v.setUint8(i + k, s.charCodeAt(k)); }; t(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); t(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); t(36, 'data'); v.setUint32(40, n * 2, true);
    const s = new Int16Array(b, 44); for (let i = 0; i < n; i++) s[i] = entre(x[i], -1, 1) * 32767; return new Blob([b], { type: 'audio/wav' });
  }
  /* solo abre lo que esta misma página guardó: un canal, 16 bits */
  async function deWav(f) { const b = await f.arrayBuffer(), v = new DataView(b); if (b.byteLength < 46 || v.getUint32(0) !== 0x52494646 || v.getUint32(8) !== 0x57415645 || v.getUint16(22, true) !== 1 || v.getUint16(34, true) !== 16) throw new Error('no es una toma'); const sr = v.getUint32(24, true), n = Math.min(v.getUint32(40, true), b.byteLength - 44) >> 1; if (sr < 8000 || sr > 192000) throw new Error('no es una toma'); const s = new Int16Array(b, 44, n), x = new Float32Array(n); for (let i = 0; i < n; i++) x[i] = s[i] / 32767; return { x, sr }; }
  const juntar = l => { let n = 0; for (const t of l) n += t.length; const x = new Float32Array(n); n = 0; for (const t of l) { x.set(t, n); n += t.length; } return x; };

  return { EN_APP, abrir, cerrar, microfonos, porque, atraso, colada, nivel, forma, aWav, deWav, juntar, POR, get abierto() { return !!flujo; } };
})();
if (typeof module !== 'undefined') module.exports = Voz;
