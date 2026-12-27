/* ojo.js: encuentra las manos en cada cuadro de la cámara. Corre en segundo plano, en el
   procesador, sin tocar la tarjeta gráfica (que ya está ocupada dibujando la mesa).
   Son dos redes chicas de Google (MediaPipe Hands, licencia Apache 2.0) sobre TensorFlow Lite:
   - palma: busca palmas en la imagen entera. Es la lenta, y solo hace falta para encontrar una mano nueva.
   - mano: con un recorte de la mano, da sus 21 puntos. El recorte siguiente sale de esos mismos puntos.
   Todo pasa en este equipo: ninguna imagen sale de aquí. */
(function (g) {
  'use strict';
  const NP = 192, NM = 224, PI = Math.PI, norma = a => a - 2 * PI * Math.floor((a + PI) / (2 * PI));

  /* Las redes viajan como texto en base64, porque no todos los alojamientos web entregan archivos .tflite */
  function deBase64(t) {
    const v = new Uint8Array(256); 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((c, i) => { v[c.charCodeAt(0)] = i; });
    let n = t.length; while (n && (t[n - 1] === 61 || t[n - 1] < 33)) n--; const s = new Uint8Array(n * 3 >> 2);
    for (let i = 0, j = 0; i < n; i += 4) { const x = v[t[i]] << 18 | v[t[i + 1]] << 12 | (i + 2 < n ? v[t[i + 2]] : 0) << 6 | (i + 3 < n ? v[t[i + 3]] : 0); s[j++] = x >> 16; if (j < s.length) s[j++] = x >> 8 & 255; if (j < s.length) s[j++] = x & 255; }
    return s;
  }

  let M = null, redPalma = null, redMano = null, liviana = null, completa = null; // la red de manos viene en dos tamaños: la completa es más precisa y cuesta el doble
  function red(bytes) {
    const p = M._malloc(bytes.length); M.HEAPU8.set(bytes, p); const r = M.TFLiteWebModelRunner.CreateFromBufferAndOptions(p, bytes.length, { numThreads: 1, enableProfiling: false, maxProfilingBufferEntries: 1 }); if (!r.ok()) throw new Error(r.errorMessage());
    const R = r.value(), E = R.GetInputs(), S = R.GetOutputs(); return { entrada: () => E.get(0).data(), correr() { if (!R.Infer()) throw new Error('la red falló'); }, salida: i => S.get(i).data(), n: S.size() };
  }

  /* ---------- la imagen, como puntos RGBA ---------- */
  let px = null, pw = 0, ph = 0, lz = null, lg = null, directo = true;
  async function leer(img) {
    const w = img.displayWidth || img.width, h = img.displayHeight || img.height, cabe = img.copyTo && directo && w <= 1280;
    if (cabe) { try { const op = { format: 'RGBA' }, n = img.allocationSize(op); if (!px || px.length !== n) px = new Uint8Array(n); const r = await img.copyTo(px, op); pw = r[0].stride / 4; ph = n / r[0].stride; return; } catch (_) { directo = false; } }
    const k = Math.min(1, 640 / w), a = Math.round(w * k), b = Math.round(h * k); if (!lz || lz.width !== a || lz.height !== b) { lz = new OffscreenCanvas(a, b); lg = lz.getContext('2d', { willReadFrequently: true }); }
    lg.drawImage(img, 0, 0, a, b); px = lg.getImageData(0, 0, a, b).data; pw = a; ph = b;
  }
  /* Recorte girado y a escala, entre 0 y 1. (cx, cy, l): centro y lado en puntos de la imagen; a: giro. Fuera de la imagen, negro. */
  function recortar(d, n, cx, cy, l, a) {
    const p = px, W = pw, H = ph, c = Math.cos(a) * l / n, s = Math.sin(a) * l / n, W1 = W - 1, H1 = H - 1, K = 1 / 255; let o = 0;
    for (let j = 0; j < n; j++) {
      const dv = j + 0.5 - n / 2, du = 0.5 - n / 2; let x = cx + du * c - dv * s - 0.5, y = cy + du * s + dv * c - 0.5;
      for (let i = 0; i < n; i++, x += c, y += s, o += 3) {
        if (x < 0 || y < 0 || x >= W1 || y >= H1) { d[o] = d[o + 1] = d[o + 2] = 0; continue; }
        const X = x | 0, Y = y | 0, fx = x - X, fy = y - Y, q = (Y * W + X) << 2, r = q + (W << 2), k11 = fx * fy, k10 = fy - k11, k01 = fx - k11, k00 = 1 - fx - fy + k11;
        d[o] = (p[q] * k00 + p[q + 4] * k01 + p[r] * k10 + p[r + 4] * k11) * K; d[o + 1] = (p[q + 1] * k00 + p[q + 5] * k01 + p[r + 1] * k10 + p[r + 5] * k11) * K; d[o + 2] = (p[q + 2] * k00 + p[q + 6] * k01 + p[r + 2] * k10 + p[r + 6] * k11) * K;
      }
    }
  }

  /* ---------- palmas ---------- */
  const ANCLAS = (() => { const l = []; for (const [n, k] of [[24, 2], [12, 6]]) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let i = 0; i < k; i++) l.push((x + 0.5) / n, (y + 0.5) / n); return new Float32Array(l); })();
  const eP = new Float32Array(NP * NP * 3), eM = new Float32Array(NM * NM * 3);
  function iou(a, b) { const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); if (w <= 0 || h <= 0) return 0; const i = w * h; return i / ((a.x1 - a.x0) * (a.y1 - a.y0) + (b.x1 - b.x0) * (b.y1 - b.y0) - i); }
  function buscarPalmas(minimo) {
    const lado = Math.max(pw, ph); recortar(eP, NP, pw / 2, ph / 2, lado, 0); redPalma.entrada().set(eP); redPalma.correr();
    const S = [redPalma.salida(0), redPalma.salida(1)], caj = S[0].length > S[1].length ? S[0] : S[1], pun = S[0].length > S[1].length ? S[1] : S[0], l = [], um = Math.log(minimo / (1 - minimo));
    for (let i = 0; i < 2016; i++) {
      if (pun[i] < um) continue; const q = i * 18, ax = ANCLAS[i * 2], ay = ANCLAS[i * 2 + 1], cx = caj[q] / NP + ax, cy = caj[q + 1] / NP + ay, w = caj[q + 2] / NP, h = caj[q + 3] / NP, k = new Float32Array(14); for (let j = 0; j < 7; j++) { k[j * 2] = caj[q + 4 + j * 2] / NP + ax; k[j * 2 + 1] = caj[q + 5 + j * 2] / NP + ay; }
      l.push({ s: 1 / (1 + Math.exp(-pun[i])), x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2, k });
    }
    l.sort((a, b) => b.s - a.s); const sal = [];
    while (l.length && sal.length < 4) { // las cajas que se pisan se promedian según su puntaje
      const a = l[0], juntas = l.filter(b => iou(a, b) > 0.3), t = juntas.reduce((n, b) => n + b.s, 0), m = { s: a.s, x0: 0, y0: 0, x1: 0, y1: 0, k: new Float32Array(14) }; for (const b of juntas) { const z = b.s / t; m.x0 += b.x0 * z; m.y0 += b.y0 * z; m.x1 += b.x1 * z; m.y1 += b.y1 * z; for (let j = 0; j < 14; j++) m.k[j] += b.k[j] * z; }
      for (const b of juntas) l.splice(l.indexOf(b), 1); sal.push(m);
    }
    // de la palma al recorte de la mano entera, derecha y con aire alrededor
    const X = v => (v - 0.5) * lado + pw / 2, Y = v => (v - 0.5) * lado + ph / 2;
    return sal.map(m => { const a = norma(PI / 2 - Math.atan2(-(m.k[5] - m.k[1]), m.k[4] - m.k[0])), w = (m.x1 - m.x0) * lado, h = (m.y1 - m.y0) * lado, l2 = Math.max(w, h) * 2.6; return { cx: (X((m.x0 + m.x1) / 2) + h * 0.5 * Math.sin(a)) / pw, cy: (Y((m.y0 + m.y1) / 2) - h * 0.5 * Math.cos(a)) / ph, l: l2 / pw, a, s: m.s }; });
  }

  /* ---------- 21 puntos ---------- */
  const BASE = [0, 1, 2, 3, 5, 6, 9, 10, 13, 14, 17, 18];
  function verMano(r) { // r: recorte { cx, cy, l, a } en fracciones de la imagen
    const cx = r.cx * pw, cy = r.cy * ph, l = r.l * pw, c = Math.cos(r.a), s = Math.sin(r.a); recortar(eM, NM, cx, cy, l, r.a); redMano.entrada().set(eM); redMano.correr();
    const conf = redMano.salida(1)[0], L = redMano.salida(0), Q = redMano.salida(3), p = new Float32Array(63), w = new Float32Array(63);
    for (let k = 0; k < 63; k += 3) { const dx = (L[k] / NM - 0.5) * l, dy = (L[k + 1] / NM - 0.5) * l; p[k] = (cx + dx * c - dy * s) / pw; p[k + 1] = (cy + dx * s + dy * c) / ph; p[k + 2] = L[k + 2] / NM * r.l; w[k] = Q[k] * c - Q[k + 1] * s; w[k + 1] = Q[k] * s + Q[k + 1] * c; w[k + 2] = Q[k + 2]; }
    return { p, w, conf, lado: redMano.salida(2)[0], sigue: recorteDe(p) };
  }
  /* el recorte del cuadro siguiente: gira con la mano y la deja al centro */
  function recorteDe(p) {
    const X = i => p[i * 3] * pw, Y = i => p[i * 3 + 1] * ph, x1 = ((X(5) + X(13)) / 2 + X(9)) / 2, y1 = ((Y(5) + Y(13)) / 2 + Y(9)) / 2, a = norma(PI / 2 - Math.atan2(-(y1 - Y(0)), x1 - X(0))), c = Math.cos(a), s = Math.sin(a);
    let x0 = 1e9, x2 = -1e9, y0 = 1e9, y2 = -1e9; for (const i of BASE) { const u = X(i) * c + Y(i) * s, v = -X(i) * s + Y(i) * c; x0 = Math.min(x0, u); x2 = Math.max(x2, u); y0 = Math.min(y0, v); y2 = Math.max(y2, v); }
    const w = x2 - x0, h = y2 - y0, l = Math.max(w, h) * 2, u = (x0 + x2) / 2, v = (y0 + y2) / 2 - h * 0.1; return { cx: (u * c - v * s) / pw, cy: (u * s + v * c) / ph, l: l / pw, a };
  }

  g.onmessage = async e => {
    const m = e.data;
    if (m.tipo === 'iniciar') {
      try {
        importScripts(m.base + 'lib/tflite.js'); // el motor llega ya compilado: los dos ayudantes comparten la misma copia
        M = await g.tflite_web_api_ModuleFactory(m.modulo ? { instantiateWasm(imp, listo) { WebAssembly.instantiate(m.modulo, imp).then(i => listo(i, m.modulo)); return {}; } } : { wasmBinary: m.motor });
        redPalma = red(deBase64(m.palma)); redMano = liviana = red(deBase64(m.mano)); const t = []; for (let i = 0; i < 4; i++) { const t0 = performance.now(); redMano.correr(); t.push(performance.now() - t0); } redPalma.correr();
        g.postMessage({ tipo: 'listo', ms: Math.min(...t) });
      } catch (err) { g.postMessage({ tipo: 'error', error: String(err && err.message || err) }); }
      return;
    }
    if (m.tipo === 'red') { // cambiar de red sin cortar el seguimiento
      try { if (m.mano && !completa) { completa = red(deBase64(m.mano)); completa.correr(); } redMano = m.cual === 'completa' && completa ? completa : liviana; } catch (_) { redMano = liviana; } g.postMessage({ tipo: 'red', cual: redMano === completa ? 'completa' : 'liviana' }); return;
    }
    if (m.tipo !== 'ver') return; const t0 = performance.now(), r = { tipo: 'visto', n: m.n };
    try { await leer(m.img); r.leer = performance.now() - t0; if (m.manos) r.manos = m.manos.map(verMano); if (m.palma) r.palmas = buscarPalmas(m.palma); } catch (err) { r.error = String(err && err.message || err); }
    if (m.img.close) m.img.close(); r.ms = performance.now() - t0; g.postMessage(r);
  };
})(self);
