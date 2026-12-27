/* afinar.js: el autotune. Escucha qué nota va cantando la voz y la lleva a la escala de la canción sin cambiarle el timbre ni el tiempo.
   Primero sigue el tono y marca cada vuelta de las cuerdas vocales; después pone esas mismas vueltas un poco más juntas (más agudo)
   o más separadas (más grave). Las consonantes y los respiros no se tocan. */
(function (raiz) {
  'use strict';
  const entre = (x, a, b) => x < a ? a : x > b ? b : x, mod = (a, b) => ((a % b) + b) % b, HOP = 0.005, BAJO = 62, ALTO = 1050; // mira el tono 200 veces por segundo, entre un Si muy grave y un Do muy agudo

  /* se queda con una de cada D muestras, sin que lo agudo ensucie */
  function reducir(x, D) {
    const M = 7 * D, h = new Float32Array(2 * M + 1); let s = 0; for (let i = -M; i <= M; i++) { const u = i / D * 0.86, w = 0.5 + 0.5 * Math.cos(Math.PI * i / (M + 1)); s += h[i + M] = (u ? Math.sin(Math.PI * u) / (Math.PI * u) : 1) * w; } for (let i = 0; i < h.length; i++) h[i] /= s;
    const n = Math.floor(x.length / D), y = new Float32Array(n); for (let k = 0; k < n; k++) { const c = k * D, a = Math.max(-M, -c), b = Math.min(M, x.length - 1 - c); let v = 0; for (let i = a; i <= b; i++) v += x[c + i] * h[i + M]; y[k] = v; } return y;
  }
  function sinGraves(x, sr, f) { // quita retumbos y golpes de aire
    const w = 6.283185307 * f / sr, c = Math.cos(w), al = Math.sin(w) / 1.4142, a0 = 1 + al, b0 = (1 + c) / 2 / a0, b1 = -(1 + c) / a0, a1 = -2 * c / a0, a2 = (1 - al) / a0, y = new Float32Array(x.length); let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y;
  }

  /* El tono en cada momento. Se busca a qué distancia la onda se vuelve a parecer a sí misma. Como suele haber varias respuestas posibles
     (una octava arriba, una abajo), se elige el camino completo que menos salta */
  function seguir(x, sr) {
    const D = Math.max(1, Math.round(sr / 11500)), fs = sr / D, y = sinGraves(reducir(x, D), fs, 55), N = y.length, n = Math.max(0, Math.floor(N / fs / HOP)), W = Math.round(0.025 * fs), L0 = Math.max(4, Math.floor(fs / ALTO)), L1 = Math.ceil(fs / BAJO), sq = new Float64Array(N + 1); for (let i = 0; i < N; i++) sq[i + 1] = sq[i] + y[i] * y[i];
    const en = new Float32Array(n), K = 6, F = new Float32Array(n * K), S = new Float32Array(n * K), cuantas = new Uint8Array(n), nv = new Float32Array(L1 + 2), suma = (a, b) => sq[entre(b, 0, N)] - sq[entre(a, 0, N)]; for (let k = 0; k < n; k++) { const c = Math.round((k + 0.5) * HOP * fs); en[k] = Math.sqrt(suma(c - (W >> 1), c + (W >> 1)) / W); } const o = Float32Array.from(en).sort(), fuerte = o[Math.floor(n * 0.97)] || 0, piso = Math.max(fuerte * 0.02, 1e-5);
    for (let k = 0; k < n; k++) {
      if (en[k] < piso) continue; const c = Math.round((k + 0.5) * HOP * fs); if (c - (W + L1 >> 1) < 1 || c + (W + L1 >> 1) + 2 >= N) continue;
      const parecido = (t, paso) => { const s = c - (W + t >> 1); let r = 0; for (let j = s, z = s + W; j < z; j += paso) r += y[j] * y[j + t]; return 2 * r * paso / (sq[s + W] - sq[s] + sq[s + t + W] - sq[s + t] + 1e-12); };
      for (let t = L0 - 1; t <= L1 + 1; t++) nv[t] = parecido(t, 2); let m = 0; const b = k * K;
      for (let t = L0; t <= L1; t++) { const v = nv[t]; if (v < 0.3 || v < nv[t - 1] || v <= nv[t + 1]) continue; const p = parecido(t - 1, 1), q = parecido(t, 1), r = parecido(t + 1, 1), d = p - 2 * q + r, dx = d < 0 ? entre(0.5 * (p - r) / d, -0.6, 0.6) : 0, f = fs / (t + dx), s = Math.min(1, q - 0.25 * (p - r) * dx) - 0.022 * Math.log2(ALTO / f); // a igual parecido, la más aguda
        let i = m; if (m < K) m++; else { i = 0; for (let j = 1; j < K; j++) if (S[b + j] < S[b + i]) i = j; if (S[b + i] >= s) continue; } S[b + i] = s; F[b + i] = f; }
      cuantas[k] = m;
    }
    // el mejor camino: cambiar de nota cuesta según el salto; pasar de voz a silencio, un poco
    const Z = K + 1, de = new Int8Array(n * Z); let ant = new Float64Array(Z).fill(-1e9), act = new Float64Array(Z); ant[0] = 0; for (let k = 0; k < n; k++) {
      const b = k * K, m = cuantas[k], pm = k ? cuantas[k - 1] : 0, callado = 0.5 + 0.35 * entre(1 - en[k] / (piso * 5), 0, 1); act.fill(-1e9); { let v = ant[0], q = 0; for (let j = 0; j < pm; j++) if (ant[j + 1] - 0.16 > v) { v = ant[j + 1] - 0.16; q = j + 1; } act[0] = v + callado; de[k * Z] = q; }
      for (let i = 0; i < m; i++) { let v = ant[0] - 0.16, q = 0; const lf = Math.log2(F[b + i]); for (let j = 0; j < pm; j++) { const z = ant[j + 1] - 0.75 * Math.abs(lf - Math.log2(F[b - K + j])); if (z > v) { v = z; q = j + 1; } } act[i + 1] = v + S[b + i]; de[k * Z + i + 1] = q; } [ant, act] = [act, ant];
    }
    const f0 = new Float32Array(n); let e = 0; for (let i = 1; i < Z; i++) if (ant[i] > ant[e]) e = i; for (let k = n - 1; k >= 0; k--) { if (e) f0[k] = F[k * K + e - 1]; e = de[k * Z + e]; }
    // los pedacitos con voz de menos de 25 ms son ruido; los huecos de 10 ms son parte de la nota
    for (let k = 1; k < n - 2; k++) if (!f0[k] && f0[k - 1]) { const z = f0[k + 1] ? 1 : f0[k + 2] ? 2 : 0; if (z && Math.abs(Math.log2(f0[k + z] / f0[k - 1])) < 0.1) for (let q = 0; q < z; q++) f0[k + q] = f0[k - 1] + (f0[k + z] - f0[k - 1]) * (q + 1) / (z + 1); } for (let k = 0; k < n;) { if (!f0[k]) { k++; continue; } let z = k; while (z < n && f0[z]) z++; if (z - k < 5) f0.fill(0, k, z); k = z; }
    return { f0, en };
  }

  /* El mismo punto de cada vuelta. Parte en lo más fuerte de cada tramo y avanza hacia los dos lados buscando dónde la onda se repite */
  function marcar(x, sr, f0) {
    const y = sinGraves(x, sr, 60), n = f0.length, H = HOP * sr, N = y.length, marcas = [], tramos = [], per = p => { const q = entre(p / H - 0.5, 0, n - 1), a = q | 0, b = Math.min(n - 1, a + 1), u = f0[a], v = f0[b]; return sr / (u && v ? u + (v - u) * (q - a) : u || v || 150); };
    const igual = (a, b, h, paso) => { let s = 0, p = 1e-12, q = 1e-12; for (let i = -h; i <= h; i += paso) { const u = y[a + i], v = y[b + i]; s += u * v; p += u * u; q += v * v; } return s / Math.sqrt(p * q); };
    const vecina = (m, lado) => { // dónde cae la vuelta de al lado, con decimales
      const T = per(m + lado * per(m) * 0.5), a = Math.round(m), h = Math.round(T * 0.55), i0 = Math.floor(T * 0.82), i1 = Math.ceil(T * 1.2); if (a - h - (lado < 0 ? i1 : 0) < 1 || a + h + (lado > 0 ? i1 : 0) >= N - 1) return null; const g = Math.max(1, T / 60 | 0); let mejor = -9, en = T; for (let d = i0; d <= i1; d += g) { const v = igual(a, a + lado * d, h, g) - 0.12 * Math.abs(d - T) / T; if (v > mejor) { mejor = v; en = d; } }
      en = Math.round(en); let c = en; mejor = -9; for (let d = Math.max(i0, en - g); d <= en + g; d++) { const v = igual(a, a + lado * d, h, 1); if (v > mejor) { mejor = v; c = d; } } if (mejor < 0.35) return m + lado * T; const p = igual(a, a + lado * (c - 1), h, 1), q = igual(a, a + lado * (c + 1), h, 1), z = p - 2 * mejor + q, dx = z < 0 ? entre(0.5 * (p - q) / z, -0.5, 0.5) : 0; return m + lado * (c + dx); // desde m y no desde a: perder los decimales en cada vuelta desafinaría
    };
    for (let k = 0; k < n;) {
      if (!f0[k]) { k++; continue; } let z = k; while (z < n && f0[z]) z++; const A = k * H, B = z * H, l = []; k = z; let c = 0, m = -1; for (let i = Math.round(A + (B - A) * 0.2), f = Math.round(A + (B - A) * 0.8); i < f; i++) { const v = y[i] < 0 ? -y[i] : y[i]; if (v > m) { m = v; c = i; } }
      for (let p = c; p !== null && p > A;) { l.push(p); p = vecina(p, -1); } l.reverse(); for (let p = vecina(c, 1); p !== null && p < B;) { l.push(p); p = vecina(p, 1); } if (l.length < 4) continue; tramos.push(marcas.length, marcas.length + l.length); marcas.push(...l);
    }
    return { marcas: Float64Array.from(marcas), tramos: Int32Array.from(tramos) };
  }
  /* con todas las muestras se afina la respuesta: a 700 Hz, una vuelta dura tan poco que en baja calidad se erraba por 10 centésimos */
  function refinar(y, sr, f0) {
    const N = y.length, D = Math.max(1, Math.round(sr / 11500)); for (let k = 0; k < f0.length; k++) {
      if (!f0[k]) continue; const T = sr / f0[k], W = Math.round(Math.max(1.6 * T, 0.018 * sr)), s = Math.round((k + 0.5) * HOP * sr - (W + T) / 2), a = Math.max(2, Math.floor(T - D * 1.2)), b = Math.ceil(T + D * 1.2); if (s < 0 || s + W + b + 1 >= N) continue; const v = []; let m = -9, en = 0;
      for (let d = a - 1; d <= b + 1; d++) { let r = 0, p = 1e-12, q = 1e-12; for (let i = s, z = s + W; i < z; i++) { const u = y[i], w = y[i + d]; r += u * w; p += u * u; q += w * w; } const c = 2 * r / (p + q); v.push(c); if (c > m && d >= a && d <= b) { m = c; en = d; } }
      const i = en - a + 1, z = v[i - 1] - 2 * v[i] + v[i + 1], dx = z < 0 ? entre(0.5 * (v[i - 1] - v[i + 1]) / z, -0.6, 0.6) : 0, f = sr / (en + dx); if (Math.abs(Math.log2(f / f0[k])) < 0.04) f0[k] = f;
    }
  }
  function analizar(x, sr) { const { f0, en } = seguir(x, sr); refinar(sinGraves(x, sr, 60), sr, f0); const { marcas, tramos } = marcar(x, sr, f0); return { f0, en, marcas, tramos }; }

  /* cuánto se nota. cuanto: qué parte del error se corrige; plano: cuánto se aplanan el vibrato y los arrastres; cambia: qué tan rápido
     acepta una nota nueva; une: en cuántos segundos pasa de una nota a otra */
  const modo = f => ({ cuanto: entre(0.72 + f * 0.6, 0, 1), plano: entre((f - 0.25) / 0.75, 0, 1), cambia: 26 - 18 * f, une: 0.07 * (1 - f) * (1 - f) });

  /* Qué nota de la escala quiso cantar en cada momento: la más cercana, sin saltar de una a otra por un vibrato. Devuelve la nota que debe
     sonar, en semitonos con decimales. op: { raiz, escala: [semitonos], fuerza: 0 a 1, tono: semitonos que se le suman después } */
  function notas(an, op) {
    const { f0, en } = an, n = f0.length, sale = new Float32Array(n), busca = new Int16Array(n), m = modo(op.fuerza), tono = op.tono || 0, h = new Float32Array(n); for (let k = 0; k < n; k++) if (f0[k]) h[k] = 69 + 12 * Math.log2(f0[k] / 440) + tono;
    const de0 = corrida(h, en, op); for (let k = 0; k < n; k++) if (h[k]) h[k] += de0; // desde aquí, h es lo que quiso cantar
    for (let k = 0; k < n;) {
      if (!f0[k]) { k++; continue; } let z = k, lo = 999, hi = -999; while (z < n && f0[z]) { lo = Math.min(lo, h[z]); hi = Math.max(hi, h[z]); z++; } const l = []; for (let q = Math.floor(lo) - 2; q <= Math.ceil(hi) + 2; q++) if (op.escala.includes(mod(q - op.raiz, 12))) l.push(q); const E = l.length, L = z - k, de = new Int16Array(L * E); let c = new Float64Array(E), d = new Float64Array(E);
      for (let i = 0; i < L; i++) { let mj = 0; for (let e = 1; e < E; e++) if (c[e] < c[mj]) mj = e; const salto = c[mj] + (i ? m.cambia : 0), peso = 0.4 + 0.6 * Math.min(1, en[k + i] / (an.medio || (an.medio = medio(an)))); for (let e = 0; e < E; e++) { const g = Math.abs(h[k + i] - l[e]), otra = salto < c[e]; d[e] = (otra ? salto : c[e]) + peso * Math.min(1.6, g); de[i * E + e] = otra ? mj : e; } [c, d] = [d, c]; }
      let e = 0; for (let q = 1; q < E; q++) if (c[q] < c[e]) e = q; for (let i = L - 1; i >= 0; i--) { busca[k + i] = l[e]; e = de[i * E + e]; }
      for (let a = k; a < z;) { // cada nota: su centro va a la escala; lo que se mueve alrededor se conserva según el modo
        let b = a; while (b < z && busca[b] === busca[a]) b++; const R = Math.round(0.16 / HOP); for (let i = a; i < b; i++) { let s = 0, w = 0; for (let j = Math.max(a, i - R), f = Math.min(b, i + R + 1); j < f; j++) { const p = (1 + Math.cos(Math.PI * (j - i) / (R + 1))) * (en[j] + 1e-6); s += h[j] * p; w += p; } const cen = s / w; sale[i] = busca[a] + (h[i] - cen) * (1 - m.plano) + (cen - busca[a]) * (1 - m.cuanto); } a = b;
      }
      const R = Math.round(m.une / HOP); if (R > 0) { const t = sale.slice(k, z); for (let i = 0; i < L; i++) { let s = 0, w = 0; for (let j = Math.max(0, i - R); j <= Math.min(L - 1, i + R); j++) { const p = R + 1 - Math.abs(j - i); s += (t[j] - h[k + j]) * p; w += p; } sale[k + i] = h[k + i] + s / w; } } // se suaviza la corrección, no el canto
      for (let i = k; i < z; i++) sale[i] = h[i] + entre(sale[i] - h[i], -4, 4) - tono - de0 * (1 - m.cuanto); k = z;
    }
    return { sale, busca, corrida: de0 };
  }
  /* Mucha gente canta todo un poco bajo, o todo un poco alto, respecto de la música. Se busca ese corrimiento parejo antes de decidir las notas;
     si no, una nota que venía 60 centésimos abajo se iría a la vecina equivocada */
  function corrida(h, en, op) {
    const o = Array.from({ length: 1200 }, (_, c) => { let m = 9; for (const e of op.escala) { const d = Math.abs(mod(c / 100 - op.raiz - e + 6, 12) - 6); if (d < m) m = d; } return Math.min(m, 0.9); }), hist = new Float64Array(1200); let t = 0; for (let k = 0; k < h.length; k++) if (h[k]) { hist[mod(Math.round(h[k] * 100), 1200)] += en[k]; t += en[k]; } if (!t) return 0;
    const costo = d => { let s = 0; for (let c = 0; c < 1200; c += 1) if (hist[c]) s += hist[c] * o[mod(c + d, 1200)]; return s / t; }, c0 = costo(0); let mejor = c0, en1 = 0; for (let d = -50; d <= 50; d += 2) { const v = costo(d) + 0.0012 * Math.abs(d); if (v < mejor) { mejor = v; en1 = d; } } return c0 - mejor > 0.025 && mejor < c0 * 0.85 ? en1 / 100 : 0;
  }
  const medio = an => { const l = []; for (let k = 0; k < an.f0.length; k++) if (an.f0[k]) l.push(an.en[k]); l.sort((a, b) => a - b); return l[l.length >> 1] || 1; };

  /* Vuelve a armar la voz: las mismas vueltas, a la distancia de la nota que corresponde. Entre dos vueltas siempre hay una mezcla pareja,
     así que el volumen no cambia. sale: la nota que debe sonar en cada momento */
  function armar(x, sr, an, sale) {
    const y = Float32Array.from(x), { marcas: M, tramos } = an, H = HOP * sr, n = sale.length, N = x.length, per = p => { const q = entre(p / H - 0.5, 0, n - 1), a = q | 0, b = Math.min(n - 1, a + 1), u = sale[a], v = sale[b], s = u && v ? (Math.abs(u - v) > 0.7 ? (q - a < 0.5 ? u : v) : u + (v - u) * (q - a)) : u || v; return s ? sr / (440 * Math.pow(2, (s - 69) / 12)) : 0; };
    for (let r = 0; r < tramos.length; r += 2) {
      const a = tramos[r], b = tramos[r + 1] - 1, t0 = M[a], fin = M[b], T0 = per(t0) || M[a + 1] - M[a], s0 = Math.max(0, Math.floor(t0 - T0) - 1), s1 = Math.min(N, Math.ceil(fin + sr / BAJO * 1.5) + 2), G = new Float32Array(s1 - s0), V = new Float32Array(s1 - s0); let t = t0, izq = T0, i = a;
      while (true) {
        while (i < b && Math.abs(M[i + 1] - t) <= Math.abs(M[i] - t)) i++; const T = per(t) || M[Math.min(b, i + 1)] - M[Math.min(b, i + 1) - 1], corre = M[i] - t, e = Math.floor(corre), f = corre - e, c0 = f * (-0.5 + f * (1 - 0.5 * f)), c1 = 1 + f * f * (-2.5 + 1.5 * f), c2 = f * (0.5 + f * (2 - 1.5 * f)), c3 = f * f * (-0.5 + 0.5 * f);
        for (let k = Math.max(s0, Math.ceil(t - izq)), z = Math.min(s1 - 1, Math.floor(t + T)); k <= z; k++) { const u = k - t, w = 0.5 + 0.5 * Math.cos(Math.PI * (u < 0 ? u / izq : u / T)), j = k + e; if (j < 1 || j + 2 >= N) continue; G[k - s0] += w * (c0 * x[j - 1] + c1 * x[j] + c2 * x[j + 1] + c3 * x[j + 2]); V[k - s0] += w; }
        if (t + T * 0.5 > fin) break; t += T; izq = T;
      }
      for (let k = s0; k < s1; k++) { const v = V[k - s0]; if (v > 0) y[k] = x[k] * (1 - Math.min(1, v)) + G[k - s0]; }
    }
    return y;
  }
  /* corre: semitonos que se sube o baja todo, aunque no se afine */
  function afinar(x, sr, an, op) { const corre = op.corre || 0; let sale; if (op.fuerza > 0) sale = notas(an, { ...op, tono: (op.tono || 0) + corre }).sale.map(v => v ? v + corre : 0); else sale = an.f0.map(f => f ? 69 + 12 * Math.log2(f / 440) + corre : 0); return armar(x, sr, an, sale); }

  raiz.Afinar = { analizar, notas, armar, afinar, modo, HOP };
})(typeof self !== 'undefined' ? self : globalThis);
