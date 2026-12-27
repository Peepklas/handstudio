/* estirar.js: cambia el tempo de un pedazo de canción sin cambiarle el tono.
   Copia tramos cortos del sonido y salta un poco hacia adelante (para ir más rápido) o hacia atrás
   (para ir más lento), eligiendo un salto donde la onda se parezca, para que no se note la unión.
   Los golpes se tratan aparte: cada uno queda en su lugar exacto y suena una sola vez. */
(function (raiz) {
  'use strict';
  const entre = (x, a, b) => x < a ? a : x > b ? b : x;

  /* cambia la frecuencia de muestreo, con una curva por cuatro puntos */
  function remuestrear(x, k) { // k: muestras de entrada por cada una de salida
    if (Math.abs(k - 1) < 1e-9) return Float32Array.from(x); const n = Math.floor(x.length / k), y = new Float32Array(n);
    for (let i = 0; i < n; i++) { const p = i * k, j = p | 0, f = p - j, a = x[j - 1] || 0, b = x[j] || 0, c = x[j + 1] || 0, d = x[j + 2] || 0; y[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a))); }
    return y;
  }

  /* dónde empieza cada golpe: el sonido crece de repente, sobre todo en los agudos */
  function golpes(m, sr) {
    const H = 48, n = Math.floor(m.length / H), a = new Float32Array(n), b = new Float32Array(n); let ant = 0;
    for (let k = 0, i = 0; k < n; k++) { let s = 0, t = 0; for (let h = 0; h < H; h++, i++) { const d = m[i] - ant; ant = m[i]; s += d * d; t += m[i] * m[i]; } a[k] = s; b[k] = t; }
    let ma = 0, mb = 0; for (let k = 0; k < n; k++) { if (a[k] > ma) ma = a[k]; if (b[k] > mb) mb = b[k]; }
    const V = Math.round(0.012 * sr / H), sube = (x, k, piso) => { let s = 0; for (let q = 1; q <= V; q++) s += x[Math.max(0, k - q)]; return Math.log((x[k] + piso) / (s / V + piso)); }, f = new Float32Array(n);
    for (let k = 1; k < n; k++) f[k] = Math.max(sube(a, k, ma * 1e-3), 0.8 * sube(b, k, mb * 3e-3));
    const l = [], G = Math.round(0.045 * sr / H); for (let k = 1; k < n; k++) { if (f[k] < 1.5) continue; let si = true; for (let q = -G; si && q <= G; q++) if (q && f[k + q] > f[k]) si = false; if (!si) continue; let j = k; while (j > 1 && j > k - 4 && f[j - 1] > 0.5) j--; const p = j * H - Math.round(0.0005 * sr); if (!l.length || p - l[l.length - 1] > G * H * 0.8) l.push(Math.max(0, p)); }
    return l;
  }

  /* L, R: el pedazo con un poco de sonido de más a cada lado; antes: cuánto sobra al principio; n: cuánto dura.
     r: cuánto más rápido (1,3 = 30 % más rápido). bucle: une el final con el principio. */
  function estirar(L, R, sr, antes, n, r, bucle) {
    const nq = Math.max(64, Math.round(n / r)), F = Math.round(sr * 0.003), largo = nq + (bucle ? F : 0), sL = new Float32Array(largo), sR = new Float32Array(largo), N = L.length;
    if (Math.abs(r - 1) < 1e-4) for (let i = 0; i < largo; i++) { sL[i] = L[antes + i] || 0; sR[i] = R[antes + i] || 0; }
    else {
      const m = new Float32Array(N); for (let i = 0; i < N; i++) m[i] = L[i] + R[i];
      const S = Math.round(sr * 0.05), K = Math.round(sr * 0.013), O = Math.round(sr * 0.011), Of = Math.round(sr * 0.004), G = Of + Math.round(sr * 0.001);
      const at = [...golpes(m, sr).map(x => x - antes).filter(x => x > S * 0.5 && x < n - S * 0.3), n], en = // el final también se respeta, para no alcanzar el golpe que viene después
         i => { i += antes; return i < 0 ? 0 : i >= N ? N - 1 : i; };
      // cuánto se parecen dos lugares de la onda
      const igual = (a, b) => { let s = 0, x = 0, y = 0; for (let i = 0; i < O; i += 3) { const u = m[en(a + i)], v = m[en(b + i)]; s += u * v; x += u * u; y += v * v; } return s / Math.sqrt(x * y + 1e-9); };
      let q = 0, p = 0, viejo = null, vi = 0, vl = 1, g = 0; // q: por dónde vamos en la salida; p: de dónde copiamos; viejo: lo que se está yendo en la unión
      while (q < largo) {
        const ta = g < at.length ? at[g] : Infinity, qa = ta === Infinity ? Infinity : Math.round(ta / r); let hasta = Math.min(largo, q + S), forzado = false;
        if (hasta >= qa - Of - S * 0.4) { // el próximo golpe manda: la unión termina justo antes. Si la copia va adelantada se une un poco más temprano, o el golpe se alcanzaría a oír dos veces
          const ade = p + qa - q - ta, une = ade > 0 ? Math.max(q, qa - Of - Math.ceil(ade + sr * 0.001)) : qa - Of; hasta = Math.min(largo, une); forzado = hasta === une;
        }
        for (; q < hasta; q++, p++) {
          let a = L[en(p)], b = R[en(p)]; if (viejo !== null) { const w = (vi + 0.5) / vl; a = a * w + L[en(viejo)] * (1 - w); b = b * w + R[en(viejo)] * (1 - w); viejo++; if (++vi >= vl) viejo = null; }
          sL[q] = a; sR[q] = b;
        }
        if (q >= largo) break;
        if (forzado) { viejo = p; vi = 0; vl = Of; p = ta - (qa - q); g++; continue; }
        const falta = qa - Of - q, meta = Math.round(q * r), libre = ta === Infinity ? Infinity : ta - G - (falta <= S * 1.4 ? falta : S); // hasta dónde se puede seguir sin adelantar el golpe que viene
        if (Math.abs(p - meta) < K * 0.8 && p <= libre) continue; // todavía va bien: mejor no cortar
        let mejor = -9, donde = meta; const a0 = meta - K, a1 = Math.min(meta + K, libre); if (a1 < a0) donde = a1;
        else { const nota = d => igual(p, d) - 0.15 * Math.abs(d - meta) / K; for (let d = a0; d <= a1; d += 6) { const v = nota(d); if (v > mejor) { mejor = v; donde = d; } } const c = donde; for (let d = Math.max(a0, c - 5); d <= Math.min(a1, c + 5); d++) { const v = nota(d); if (v > mejor) { mejor = v; donde = d; } } }
        viejo = p; vi = 0; vl = Math.max(24, Math.min(O, ta - G - p)); p = donde;
      }
    }
    if (bucle) { for (let i = 0; i < F; i++) { const w = i / F; sL[i] = sL[i] * w + sL[nq + i] * (1 - w); sR[i] = sR[i] * w + sR[nq + i] * (1 - w); } return { L: sL.slice(0, nq), R: sR.slice(0, nq) }; }
    const a = Math.min(Math.round(sr * 0.0006), nq), z = Math.min(Math.round(sr * 0.012), nq >> 1); for (let i = 0; i < a; i++) { sL[i] *= i / a; sR[i] *= i / a; } for (let i = 0; i < z; i++) { const w = i / z; sL[nq - 1 - i] *= w; sR[nq - 1 - i] *= w; }
    return { L: sL, R: sR };
  }

  /* volumen parejo: que un pedazo suave y uno fuerte se escuchen parecido */
  function nivelar(L, R, antes, n) {
    let s = 0, p = 0; const B = 2048, l = []; for (let i = antes; i < antes + n; i += B) { let q = 0; const f = Math.min(antes + n, i + B); for (let k = i; k < f; k++) { const a = L[k], b = R[k]; q += a * a + b * b; const x = Math.max(Math.abs(a), Math.abs(b)); if (x > p) p = x; } l.push(q / 2 / (f - i)); }
    l.sort((a, b) => b - a); const k = Math.max(1, Math.ceil(l.length * 0.5)); for (let i = 0; i < k; i++) s += l[i] / k; // la mitad más fuerte: los silencios no cuentan
    return entre(0.24 / (Math.sqrt(s) + 1e-4), 0.2, Math.min(4, 0.98 / (p + 1e-4)));
  }

  raiz.Estirar = { estirar, remuestrear, golpes, nivelar };
})(typeof self !== 'undefined' ? self : globalThis);
