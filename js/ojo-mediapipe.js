/* ojo.js: encuentra las manos en cada cuadro de la cámara.
   Usa MediaPipe Hand Landmarker (Google, licencia Apache 2.0) y funciona
   por completo en este equipo: ninguna imagen sale de aquí. */
(function (g) {
  'use strict';
  const enWorker = typeof importScripts === 'function';

  async function bajar(url, avance) {
    const r = await fetch(url); if (!r.ok) throw new Error('No se pudo bajar ' + url + ' (' + r.status + ')');
    if (!r.body || !r.body.getReader) return new Uint8Array(await r.arrayBuffer());
    const lector = r.body.getReader(), partes = []; let n = 0;
    for (;;) { const { done, value } = await lector.read(); if (done) break; partes.push(value); n += value.length; avance && avance(n); }
    const t = new Uint8Array(n); let p = 0; for (const x of partes) { t.set(x, p); p += x.length; } return t;
  }

  /* El modelo viaja como texto en base64, porque no todos los alojamientos web entregan archivos .task */
  function deBase64(t) {
    const v = new Uint8Array(256); 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.split('').forEach((c, i) => { v[c.charCodeAt(0)] = i; });
    let n = t.length; while (n && (t[n - 1] === 61 || t[n - 1] < 33)) n--; const s = new Uint8Array(n * 3 >> 2);
    for (let i = 0, j = 0; i < n; i += 4) { const x = v[t[i]] << 18 | v[t[i + 1]] << 12 | (i + 2 < n ? v[t[i + 2]] : 0) << 6 | (i + 3 < n ? v[t[i + 3]] : 0); s[j++] = x >> 16; if (j < s.length) s[j++] = x >> 8 & 255; if (j < s.length) s[j++] = x & 255; }
    return s;
  }

  async function crearOjo(base, delegado, avance) {
    if (!g.exports || !g.exports.HandLandmarker) {
      g.exports = {};
      if (enWorker) importScripts(base + 'lib/vision_bundle.js');
      else await new Promise((si, no) => { const s = document.createElement('script'); s.src = base + 'lib/vision_bundle.js'; s.onload = si; s.onerror = () => no(new Error('No cargó el detector')); document.head.append(s); });
    }
    const modelo = deBase64(await bajar(base + 'lib/hand_landmarker.txt', avance));
    const det = await g.exports.HandLandmarker.createFromOptions(
      { wasmLoaderPath: base + 'lib/vision_wasm_internal.js', wasmBinaryPath: base + 'lib/vision_wasm_internal.wasm' },
      { baseOptions: { modelAssetBuffer: modelo, delegate: delegado }, runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.55, minHandPresenceConfidence: 0.55, minTrackingConfidence: 0.5 });
    let ultimo = 0;
    return (img, t) => {
      t = Math.max(ultimo + 1, Math.round(t)); ultimo = t;
      const r = det.detectForVideo(img, t);
      return r.landmarks.map((l, i) => {
        const p = new Float32Array(63), w = new Float32Array(63);
        for (let k = 0; k < 21; k++) { p[k * 3] = l[k].x; p[k * 3 + 1] = l[k].y; p[k * 3 + 2] = l[k].z; const q = r.worldLandmarks[i][k]; w[k * 3] = q.x; w[k * 3 + 1] = q.y; w[k * 3 + 2] = q.z; }
        return { p, w, conf: r.handedness[i][0].score };
      });
    };
  }

  if (enWorker) {
    let ojo = null;
    self.onmessage = async e => {
      const m = e.data;
      if (m.tipo === 'iniciar') {
        try { ojo = await crearOjo(m.base, m.delegado, n => self.postMessage({ tipo: 'avance', n })); self.postMessage({ tipo: 'listo' }); }
        catch (err) { self.postMessage({ tipo: 'error', error: String(err && err.message || err) }); }
      } else if (m.tipo === 'cuadro' && ojo) {
        let manos = []; try { manos = ojo(m.img, m.t); } catch (err) { self.postMessage({ tipo: 'error', error: String(err && err.message || err) }); }
        if (m.img.close) m.img.close(); self.postMessage({ tipo: 'manos', manos, t: m.t });
      }
    };
  }
  g.crearOjo = crearOjo;
})(typeof self !== 'undefined' ? self : globalThis);
