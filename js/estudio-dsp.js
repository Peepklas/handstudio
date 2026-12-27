/* estudio-dsp.js: el estudio por dentro. Lee los patrones, toca los instrumentos y los mezcla.
   La misma clase corre en vivo (AudioWorklet) y al exportar (Worker), así lo que guardas suena igual a lo que escuchas.
   El tiempo se cuenta en pasos: 4 pasos son un pulso y 16 son un compás. */
(function (g) {
  'use strict';
  const entre = (x, a, b) => x < a ? a : x > b ? b : x, hz = n => 440 * Math.pow(2, (n - 69) / 12), PI = Math.PI;

  /* seno y saturación salen de tablas: suenan igual y cuestan mucho menos */
  const NS = 2048, SENO = new Float32Array(NS + 2); for (let i = 0; i < NS + 2; i++) SENO[i] = Math.sin(i / NS * PI * 2);
  const seno = f => { f = (f - Math.floor(f)) * NS; const i = f | 0; return SENO[i] + (SENO[i + 1] - SENO[i]) * (f - i); }; // f: vueltas
  const TT = new Float32Array(4098); for (let i = 0; i < 4098; i++) TT[i] = Math.tanh((i - 2048) / 341);
  const suave = v => { if (v >= 5.99) return 1; if (v <= -5.99) return -1; const p = v * 341 + 2048, i = p | 0; return TT[i] + (TT[i + 1] - TT[i]) * (p - i); };
  const ruidos = new Float32Array(65536); { let a = 12345; for (let i = 0; i < 65536; i++) { a = (Math.imul(a, 1103515245) + 12345) | 0; ruidos[i] = (a >>> 8 & 0xffff) / 32768 - 1; } }
  /* quita el filo digital de la sierra y la cuadrada */
  const borde = (t, d) => { if (t < d) { t /= d; return t + t - t * t - 1; } if (t > 1 - d) { t = (t - 1) / d; return t * t + t + t + 1; } return 0; };

  /* filtro de estado variable, de a dos canales. modo 0: deja pasar los graves; 1: deja pasar los agudos */
  class Filtro2 {
    constructor() { this.a = this.b = this.c = this.d = 0; this.a1 = this.a2 = this.a3 = this.k = 0; }
    fijar(fc, q, sr) { const w = Math.tan(PI * entre(fc, 12, sr * 0.45) / sr); this.k = 1 / q; this.a1 = 1 / (1 + w * (w + this.k)); this.a2 = w * this.a1; this.a3 = w * this.a2; }
    pasar(L, R, N, alto) {
      const { a1, a2, a3, k } = this; let { a, b, c, d } = this;
      for (let i = 0; i < N; i++) {
        let x = L[i], v3 = x - b, v1 = a1 * a + a2 * v3, v2 = b + a2 * a + a3 * v3; a = 2 * v1 - a; b = 2 * v2 - b; L[i] = alto ? x - k * v1 - v2 : v2;
        x = R[i]; v3 = x - d; v1 = a1 * c + a2 * v3; v2 = d + a2 * c + a3 * v3; c = 2 * v1 - c; d = 2 * v2 - d; R[i] = alto ? x - k * v1 - v2 : v2;
      }
      this.a = Math.abs(a) < 1e-20 ? 0 : a; this.b = Math.abs(b) < 1e-20 ? 0 : b; this.c = Math.abs(c) < 1e-20 ? 0 : c; this.d = Math.abs(d) < 1e-20 ? 0 : d;
    }
  }

  /* ---------- instrumentos ----------
     Cada uno suma N muestras de una voz en L y R, desde i0. Devuelve falso cuando la voz terminó. */
  const kte = (seg, sr) => 1 - Math.exp(-1 / (Math.max(seg, 1e-4) * sr)); // qué tan rápido se acerca una curva

  /* sube, cae hasta su sostén, y al soltar se va */
  function curva(v, p, sr) { if (v.est === 0) { v.env += 1 / (Math.max(p.sube, 0.001) * sr); if (v.env >= 1) { v.env = 1; v.est = 1; } } else if (v.est === 1) v.env += (p.sosten - v.env) * v.kd; else v.env -= v.env * v.kr; return v.env; }

  /* sierra, cuadrada o triángulo con filtro: bajos, cuerdas, colchones, melodías */
  function sub(v, p, L, R, i0, N, sr) {
    const U = v.d.length, ph = v.ph, d = v.d, w = v.w, dos = U > 1, on = p.onda, gs = p.sub, gr = p.ruido, em = p.empuje, ne = em > 0 ? 1 / suave(em + 0.35) : 1, s = v.s; let i = i0;
    while (i < N) {
      // cada 16 muestras se mueven el filtro, el vibrato y el deslizamiento
      if (v.desliza) { v.f += (v.fm - v.f) * v.desliza; if (Math.abs(v.fm - v.f) < 0.01) { v.f = v.fm; v.desliza = 0; } } const vib = p.vibra ? 1 + p.vibra * seno(v.t * 5.3) * entre(v.t * 3 - 0.5, 0, 1) : 1; for (let u = 0; u < U; u++) d[u] = v.f * w[u] * vib / sr;
      const fc = entre(p.corte * Math.pow(v.f / 261.6, p.sigue) + p.abre * v.fe * (0.45 + 0.55 * v.v), 20, sr * 0.42), T = Math.tan(PI * fc / sr), k = 1 / p.q, a1 = 1 / (1 + T * (T + k)), a2 = T * a1, a3 = T * a2; v.fe *= v.kf; v.t += 16 / sr;
      const z = Math.min(N, i + 16), ds = v.f * vib * 0.5 / sr;
      for (; i < z; i++) {
        let l = 0, r = 0;
        for (let u = 0; u < U; u++) { const du = d[u]; let f = ph[u] + du; if (f >= 1) f -= 1; ph[u] = f; let x; if (on === 0) x = 2 * f - 1 - borde(f, du); else if (on === 1) { let h = f + 0.5; if (h >= 1) h -= 1; x = (f < 0.5 ? 0.8 : -0.8) + 0.8 * (borde(f, du) - borde(h, du)); } else x = f < 0.5 ? 4 * f - 1 : 3 - 4 * f; if (dos) { const q = v.p[u]; l += x * (1 - q); r += x * q; } else l += x; }
        if (gr) { const x = ruidos[v.r = v.r + 1 & 65535] * gr; l += x; r += x; }
        let v3 = l * v.g - s[1], v1 = a1 * s[0] + a2 * v3, v2 = s[1] + a2 * s[0] + a3 * v3; s[0] = 2 * v1 - s[0]; s[1] = 2 * v2 - s[1]; l = v2;
        if (dos) { v3 = r * v.g - s[3]; v1 = a1 * s[2] + a2 * v3; v2 = s[3] + a2 * s[2] + a3 * v3; s[2] = 2 * v1 - s[2]; s[3] = 2 * v2 - s[3]; r = v2; } else r = l;
        if (gs) { v.sf += ds; if (v.sf >= 1) v.sf -= 1; const x = seno(v.sf) * gs; l += x; r += x; }
        if (em > 0) { l = suave(l * em) * ne; r = dos ? suave(r * em) * ne : l; }
        const e = curva(v, p, sr) * v.a; L[i] += l * e; R[i] += r * e;
      }
    }
    return v.est < 2 || v.env > 2e-4;
  }

  /* dos senos, uno moviendo al otro: teclas, campanas, marimbas, flautas */
  function fm(v, p, L, R, i0, N, sr) {
    const w = v.f / sr, w2 = w * p.razon, wd = w * 1.0035; let { fa, fb, fc, ix, ib } = v; const al = 0.5 - v.pan * 0.5, ar = 0.5 + v.pan * 0.5;
    for (let i = i0; i < N; i++) {
      const vib = p.vibra ? 1 + p.vibra * seno(v.t * 5.2) * entre(v.t * 4 - 0.6, 0, 1) : 1; v.t += 1 / sr; fa += w * vib; if (fa >= 1) fa -= 1; fb += w2 * vib; if (fb >= 1) fb -= Math.floor(fb); fc += wd * vib; if (fc >= 1) fc -= 1;
      ix -= ix * v.ki; const m = seno(fb) * ix, x = seno(fa + m + 1) * 0.74, y = seno(fc + m + 1) * 0.26; let l = x + y, r = x - y * 0.6;
      if (p.brillo) { ib -= ib * v.kb; const z = seno(fa * 7.01) * ib; l += z; r += z; } if (p.aire) { const n = ruidos[v.r = v.r + 1 & 65535]; v.s[0] += (n - v.s[0]) * v.ka; const z = (n - v.s[0]) * 0.3 * p.aire + v.s[0] * p.aire; l += z; r += z; }
      const e = curva(v, p, sr) * v.a * 2; L[i] += l * e * al; R[i] += r * e * ar;
    }
    v.fa = fa; v.fb = fb; v.fc = fc; v.ix = ix; v.ib = ib; return v.env > 2e-4 || v.est === 0;
  }

  /* suma de armónicos, cada uno con su propia caída: piano y órgano */
  function armonicos(v, p, L, R, i0, N, sr) {
    const n = v.am.length, am = v.am, ph = v.ph, d = v.d, ka = v.k, al = 1 - v.pan * 0.5, ar = 1 + v.pan * 0.5;
    for (let i = i0; i < N; i++) {
      let l = 0; for (let h = 0; h < n; h++) { let f = ph[h] + d[h]; if (f >= 1) f -= 1; ph[h] = f; l += seno(f) * am[h]; am[h] *= ka[h]; }
      if (v.go > 1e-4) { v.s[0] += (ruidos[v.r = v.r + 1 & 65535] - v.s[0]) * 0.2; l += v.s[0] * v.go; v.go *= v.kg; }
      const e = curva(v, p, sr) * v.a; L[i] += l * e * al; R[i] += l * e * ar;
    }
    return v.est < 2 ? !(p.sosten === 0 && v.env < 2e-4) : v.env > 2e-4;
  }

  /* cuerda pulsada: un golpecito de ruido que da vueltas y se va apagando */
  function cuerda(v, p, L, R, i0, N, sr) {
    const b = v.b, n = v.n, al = 1 - v.pan * 0.5, ar = 1 + v.pan * 0.5; let j = v.j, z = v.z, z1 = v.z1, max = 0; const am = v.am, ap = v.ap, em = p.empuje || 0;
    for (let i = i0; i < N; i++) {
      const x = b[j], y = x * (1 - p.apaga) + z * p.apaga; z = x; const q = ap * y + z1; z1 = y - ap * q; b[j] = q * am; if (++j >= n) j = 0; // el último filtro afina la fracción de muestra
      let s = em ? suave(x * (1 + em * 5)) * (1 - em * 0.35) : x; const e = curva(v, p, sr) * v.a * 1.75; s *= e; L[i] += s * al; R[i] += s * ar; const m = s < 0 ? -s : s; if (m > max) max = m;
    }
    v.j = j; v.z = z; v.z1 = z1; v.t += (N - i0) / sr; return !(v.t > 0.05 && max < 1e-4);
  }

  /* bajo 808: un seno con golpe, largo y afinado */
  function ocho(v, p, L, R, i0, N, sr) {
    const em = p.empuje, ne = 1 / suave(em), su = p.sucio;
    for (let i = i0; i < N; i++) {
      if (v.desliza) { v.f += (v.fm - v.f) * v.desliza * 0.08; if (Math.abs(v.fm - v.f) < 0.01) { v.f = v.fm; v.desliza = 0; } } v.ix -= v.ix * v.ki; let f = v.fa + v.f * (1 + p.salto * v.ix) / sr; if (f >= 1) f -= 1; v.fa = f;
      const x = seno(f), y = suave(x * em) * ne * (1 - su) + (su ? suave((x + 0.22) * em * 5) * su * 0.7 : 0), e = curva(v, p, sr) * v.a; L[i] += y * e; R[i] += y * e;
    }
    return v.env > 2e-4 || v.est === 0;
  }

  /* un sonido grabado: golpes de batería y los sonidos tuyos. A otra nota suena más rápido o más lento */
  function muestra(v, p, L, R, i0, N, sr) {
    const s = v.son, A = s.L, B = s.R, n = v.fin, paso = v.paso; let j = v.j; const kc = v.kc;
    for (let i = i0; i < N; i++) {
      if (j >= n) { if (!v.bucle) { v.j = j; return false; } j = v.ini + (j - n) % Math.max(1, n - v.ini); } const q = j | 0, f = j - q, a1 = q + 1 < n ? A[q + 1] : 0, b1 = q + 1 < n ? B[q + 1] : 0; const e = curva(v, p, sr) * v.a; if (kc) v.a *= kc;
      if (f === 0) { L[i] += A[q] * e; R[i] += B[q] * e; } else { L[i] += (A[q] + (a1 - A[q]) * f) * e; R[i] += (B[q] + (b1 - B[q]) * f) * e; } j += paso;
    }
    v.j = j; return v.env > 2e-4 || v.est === 0;
  }
  const TOCA = { sub, fm, armonicos, cuerda, ocho, muestra };

  /* lo que cada tipo de sonido necesita si el proyecto no lo dice */
  const BASE = {
    sub: { onda: 0, voces: 1, desafine: 0.006, ancho: 0.8, sub: 0, ruido: 0, corte: 1200, abre: 0, cae: 0.15, q: 0.8, sigue: 0.3, sube: 0.004, decae: 0.4, sosten: 1, sale: 0.08, empuje: 0, vibra: 0, desliza: 0, uno: false },
    fm: { razon: 1, indice: 1, caeI: 0.2, brillo: 0, aire: 0, vibra: 0, sube: 0.002, decae: 0.8, sosten: 0, sale: 0.12, uno: false },
    armonicos: { partes: [1, 0.5, 0.3], caen: 1.2, duro: 0, golpe: 0, estira: 0, sube: 0.002, decae: 3, sosten: 0, sale: 0.12, uno: false },
    cuerda: { dura: 1.6, apaga: 0.4, brillo: 0.6, empuje: 0, sube: 0.001, decae: 8, sosten: 0.2, sale: 0.09, uno: false },
    ocho: { caeI: 0.03, salto: 1.6, empuje: 2, sucio: 0, sube: 0.002, decae: 0.7, sosten: 0, sale: 0.05, desliza: 0, uno: true },
    voz: { limpia: 0.5, brillo: 0, doble: 0, telefono: false },
    muestra: { raiz: 60, tono: 0, cola: 1, sube: 0.0005, decae: 1, sosten: 1, sale: 0.03, entero: true, uno: true, bucle: false }
  };

  /* ---------- eco y sala ---------- */
  class Eco { // va de un lado al otro, a tiempo con la canción
    constructor(sr) { this.sr = sr; this.a = new Float32Array(sr * 2 | 0); this.b = new Float32Array(sr * 2 | 0); this.i = 0; this.za = this.zb = 0; this.d = sr * 0.36; this.vivo = 0; }
    pasar(x, L, R, rev, N, d, vuelve) {
      const { a, b } = this, n = a.length; this.d += (entre(d, 200, n - 2) - this.d) * 0.2; const at = Math.round(this.d); let { i, za, zb } = this, m = 0;
      for (let k = 0; k < N; k++) { let j = i - at; if (j < 0) j += n; const xa = a[j], xb = b[j]; za += (xb - za) * 0.45; zb += (xa - zb) * 0.45; a[i] = x[k] + za * vuelve; b[i] = zb * 0.92; L[k] += xa; R[k] += xb; rev[k] += (xa + xb) * 0.1; if (++i >= n) i = 0; const y = Math.abs(xa) + Math.abs(xb) + Math.abs(x[k]); if (y > m) m = y; }
      this.i = i; this.za = Math.abs(za) < 1e-15 ? 0 : za; this.zb = Math.abs(zb) < 1e-15 ? 0 : zb; this.vivo = m > 1e-5 ? n / this.sr : this.vivo - N / this.sr;
    }
  }
  class Sala { // reverberación tipo Freeverb, de a bloques
    constructor(sr) {
      const e = sr / 44100, pe = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], pt = [556, 441, 341, 225]; this.sr = sr; this.vivo = 0;
      this.l = [0, 1].map(c => ({ p: pe.map(q => ({ b: new Float32Array(Math.round((q + c * 23) * e)), i: 0, z: 0 })), t: pt.map(q => ({ b: new Float32Array(Math.round((q + c * 23) * e)), i: 0 })), z: 0 })); this.x = new Float32Array(1024); this.y = new Float32Array(1024);
    }
    pasar(ent, L, R, N, sala, apaga) {
      const { x, y } = this, z1 = 1 - apaga; let m = 0; for (let i = 0; i < N; i++) { x[i] = ent[i] * 0.045 + 1e-18; const q = Math.abs(ent[i]); if (q > m) m = q; }
      for (let c = 0; c < 2; c++) {
        const l = this.l[c], S = c ? R : L; for (let i = 0; i < N; i++) y[i] = 0;
        for (const q of l.p) { const t = q.b, n = t.length; let z = q.z, j = q.i; for (let i = 0; i < N;) { const h = Math.min(N, i + n - j); for (; i < h; i++, j++) { const s = t[j]; z = s * z1 + z * apaga; t[j] = x[i] + z * sala; y[i] += s; } if (j >= n) j = 0; } q.z = z; q.i = j; }
        for (const q of l.t) { const t = q.b, n = t.length; let j = q.i; for (let i = 0; i < N;) { const h = Math.min(N, i + n - j); for (; i < h; i++, j++) { const s = t[j], w = y[i]; t[j] = w + s * 0.5; y[i] = s - w; } if (j >= n) j = 0; } q.i = j; }
        let z = l.z; for (let i = 0; i < N; i++) { z += (y[i] - z) * 0.035; S[i] += y[i] - z; } l.z = z; // la sala no ensucia los graves
      }
      this.vivo = m > 1e-5 ? 4 : this.vivo - N / this.sr;
    }
  }

  /* ---------- voz ----------
     Lo que se le hace a una voz para que se entienda encima de la música: se calla el ruido entre frases, se quitan los
     graves que no son voz, se empareja lo fuerte con lo suave y se le da brillo. Entra por L, en un solo canal, con los
     momentos cantados cerca de 0,12 (Voz.nivel) y sale unos 3 dB bajo la mezcla completa, que es donde la dejan los discos */
  class Vocal {
    constructor(sr) { this.sr = sr; this.e = 0; this.g = 0; this.c = 0; this.z = 0; this.t = 0; this.alto = new Filtro2(); this.bajo = new Filtro2(); this.b = new Float32Array(Math.ceil(sr * 0.05)); this.i = 0; this.f = 0; }
    /* ruido: el de la pieza, medido en cada toma. La puerta se pone justo encima */
    pasar(L, R, N, p, ruido) {
      const { sr, b } = this, nb = b.length, li = p.limpia, tel = p.telefono, piso = li > 0.02 ? Math.max(0.006 * Math.pow(10, li * 0.95), (ruido || 0) * 6 * Math.min(1, li * 1.8)) : 0, suelta = Math.exp(-1 / (0.05 * sr)), kg1 = kte(0.002, sr), kg2 = kte(0.045, sr), kc1 = kte(0.004, sr), kc2 = kte(0.09, sr), desde = 0.07, razon = 1 - 1 / (1 + 3 * li), sube = 3 * Math.pow(2, razon), kz = 1 - Math.exp(-6.2832 * 3000 / sr), br = 0.25 + (p.brillo > 0 ? p.brillo * 1.7 : p.brillo * 0.9), dob = p.doble, tope = 0.85, kt = Math.exp(-1 / (0.06 * sr)); let { e, g, c, z, t: q1, i: w, f } = this;
      for (let i = 0; i < N; i++) R[i] = 0; this.alto.fijar(tel ? 420 : 95, 0.75, sr); this.alto.pasar(L, R, N, true);
      for (let i = 0; i < N; i++) {
        let x = L[i]; const a = x < 0 ? -x : x; e = a > e ? a : e * suelta; const q = piso === 0 || e >= piso ? 1 : (e / piso) * (e / piso); g += (q - g) * (q > g ? kg1 : kg2); x *= g;
        const y = x * x; c += (y - c) * (y > c ? kc1 : kc2); const n = Math.sqrt(c); if (n > desde) x *= Math.pow(desde / n, razon); x *= sube; z += (x - z) * kz; L[i] = x + (x - z) * br;
      }
      if (tel) { this.bajo.fijar(3100, 0.8, sr); this.bajo.pasar(L, R, N, false); for (let i = 0; i < N; i++) L[i] = suave(L[i] * 1.5) * 0.85; }
      for (let i = 0; i < N; i++) { const x = L[i], a = x < 0 ? -x : x; q1 = a > q1 ? a : q1 * kt; if (q1 > tope) L[i] = x * tope / q1; } // los golpes de la boca no pasan de aquí
      const toma = d => { let j = w - d; if (j < 0) j += nb; const k = j | 0, r = j - k; return b[k] + (b[k + 1 >= nb ? 0 : k + 1] - b[k]) * r; }, m = 1 / (1 + dob * 0.35);
      for (let i = 0; i < N; i++) { const x = L[i]; b[w] = x; if (dob > 0.01) { f += 0.6 / sr; if (f >= 1) f -= 1; L[i] = (x + toma((0.0165 + 0.0011 * seno(f)) * sr) * dob * 0.8) * m; R[i] = (x + toma((0.0255 + 0.0014 * seno(f * 0.83 + 0.4)) * sr) * dob * 0.8) * m; } else R[i] = x; if (++w >= nb) w = 0; }
      this.e = e < 1e-9 ? 0 : e; this.g = g; this.c = c < 1e-12 ? 0 : c; this.z = Math.abs(z) < 1e-12 ? 0 : z; this.t = q1 < 1e-9 ? 0 : q1; this.i = w; this.f = f;
    }
  }

  /* ---------- el estudio ---------- */
  class EstudioDSP {
    constructor(sr, avisar) {
      this.sr = sr; this.avisar = avisar || null; this.canales = new Map(); this.patrones = new Map(); this.sones = new Map(); this.voces = []; this.barras = []; this.compases = 0;
      this.bpm = 120; this.swing = 0; this.vol = 0.85; this.metro = false; this.corre = false; this.modo = 'patron'; this.pat = null; this.pos = 0; this.repite = true; this.ciclo = null; this.haySolo = false; this.juntos = []; this.vuelta = 0; this.quieto = false; this.resto = 0; this.coda = false; this.pistas = new Map(); this.espera = 0; this.rec = null; this.mic = 0; this.segs = 0; this.sOff = new Int32Array(24); this.sLen = new Int32Array(24); this.sPos = new Float64Array(24); this.solito = null; /* al exportar por separado: el único patrón que se escucha */
      this.eco = new Eco(sr); this.sala = new Sala(sr); this.ecoPasos = 3; this.ecoVuelve = 0.45; this.salaT = 0.84; this.apaga = 0.32; this.bomba = 1e9; this.cuenta = 0; this.clics = []; this.comp = 0; this.pico = 0; this.fuera = null;
      this.TL = new Float32Array(1024); this.TR = new Float32Array(1024); this.BE = new Float32Array(1024); this.BS = new Float32Array(1024); this.dl = 0; this.dr = 0; this.al = 0; this.ar = 0; this.gm = this.vol * this.vol * 1.25;
      const B = this.CB = new Float32Array(Math.round(sr * 0.32)); for (let i = 0; i < B.length; i++) { const t = i / B.length; B[i] = t < 0.02 ? t / 0.02 : t < 0.14 ? 1 : Math.pow(1 - (t - 0.14) / 0.86, 1.8); } // cómo se agacha la música con cada bombo
    }

    orden(m) {
      switch (m.o) {
        case 'base': for (const k of ['bpm', 'swing', 'vol', 'metro', 'ecoPasos', 'salaT']) if (m[k] !== undefined) { if (k === 'swing' && m[k] !== this.swing) { this.swing = m[k]; for (const p of this.patrones.values()) this.compilar(p); } this[k] = m[k]; } break;
        case 'canal': this.canal(m.c); break;
        case 'quitarCanal': { const c = this.canales.get(m.id); if (c) { this.voces = this.voces.filter(v => v.c !== c); this.canales.delete(m.id); this.solos(); } break; }
        case 'patron': { const p = { id: m.p.id, pasos: m.p.pasos, notas: m.p.notas, ev: null, de: null }; this.compilar(p); this.patrones.set(p.id, p); break; }
        case 'quitarPatron': this.patrones.delete(m.id); break;
        case 'cancion': this.barras = m.barras; this.compases = m.compases; break; // barras: por compás, qué patrones suenan y en qué compás de cada uno van
        case 'juntos': this.juntos = m.l; this.vuelta = m.n; break; // l: [patrón, cuántos compases dura]; n: cada cuántos compases vuelven a coincidir
        case 'pista': this.pista(m.p); break; // la voz: pedazos grabados que van en un lugar fijo de la canción
        case 'quitarPista': this.pistas.delete(m.id); break;
        case 'grabar': // cuenta la entrada, y graba el micrófono mientras suena la canción. callada: sin la canción, para medir el atraso
          this.modo = 'cancion'; this.pos = m.desde; this.resto = 0; this.coda = false; this.repite = false; this.corre = true; this.soltarTodo(); this.espera = m.entrada || 0; this.rec = { hasta: m.hasta, cola: m.cola || 0, callada: !!m.callada, clic: !!m.clic, b: new Float32Array(4096), s: new Float32Array(1024), k: 0, n: 0, ini: this.espera ? -1 : 0 }; break;
        case 'dejar': this.terminar(); break;
        case 'ciclo': this.ciclo = m.v || null; break; // de qué compás a qué compás se repite la canción
        case 'muestra': this.sones.set(m.id, { L: m.L, R: m.R, sr: m.sr }); break;
        case 'olvidar': this.sones.delete(m.id); break;
        case 'tocar': if (m.modo) this.modo = m.modo; if (m.pat !== undefined) this.pat = m.pat; if (m.pos !== undefined) this.pos = m.pos; this.resto = 0; this.coda = false; this.repite = m.repite !== false; this.corre = true; this.soltarTodo(); break;
        case 'cual': { // cambia de patrón sin cortar el ritmo
          const p = this.patrones.get(m.pat); this.pat = m.pat; if (m.modo && m.modo !== this.modo) { this.modo = m.modo; if (m.pos !== undefined) this.pos = m.pos; this.soltarTodo(); } if (this.modo === 'patron' && p) this.pos %= p.pasos; else if (this.modo === 'todos' && this.vuelta) this.pos %= this.vuelta * 16; break;
        }
        case 'ir': this.pos = Math.max(0, m.pos); this.soltarTodo(); break;
        case 'parar': if (this.rec) this.terminar(); this.corre = false; this.coda = false; this.soltarTodo(); break;
        case 'nota': m.si ? this.lanzar(this.canales.get(m.c), m.n, m.v || 0.85, 0, m.dura ? m.dura * this.sr : Infinity, m.n) : this.soltarViva(m.c, m.n); break;
        case 'callar': for (const v of this.voces) this.cortar(v); break;
      }
    }

    canal(c) {
      const y = this.canales.get(c.id) || { fil: new Filtro2(), gl: 0, gr: 0, ge: 0, gs: 0, pico: 0, nuevo: true }; const p = Object.assign({}, BASE[c.tipo], c.p);
      if (y.tipo && y.tipo !== c.tipo) for (const v of this.voces) if (v.c === y) this.cortar(v);
      Object.assign(y, { id: c.id, tipo: c.tipo, p, son: c.son || null, vol: c.vol, pan: c.pan || 0, mudo: !!c.mudo, solo: !!c.solo, filtro: c.filtro || 0, fuerza: c.fuerza || 0, eco: c.eco || 0, sala: c.sala || 0, bombeo: c.bombeo || 0, bombo: !!c.bombo, grupo: c.grupo || 0 }); this.canales.set(c.id, y); this.solos();
    }
    solos() { this.haySolo = [...this.canales.values()].some(c => c.solo); }

    /* deja las notas de un patrón en orden, con el swing ya puesto y los redobles abiertos */
    torcer(t) { const u = t % 2, s = this.swing * 0.34; return t - u + (u < 1 ? u * (1 + s) : 1 + s + (u - 1) * (1 - s)); }
    compilar(p) {
      const ev = []; for (const id in p.notas) for (const n of p.notas[id]) { if (n.t >= p.pasos) continue; const r = n.r || 1; for (let k = 0; k < r; k++) ev.push({ t: this.torcer(n.t + k * n.l / r), c: id, n: n.n, v: n.v * (r > 1 ? 0.72 + 0.28 * k / (r - 1) : 1), l: n.l / r }); }
      ev.sort((a, b) => a.t - b.t); const de = new Int32Array(Math.ceil(p.pasos) + 2); let j = 0; for (let s = 0; s < de.length; s++) { while (j < ev.length && ev[j].t < s) j++; de[s] = j; } p.ev = ev; p.de = de;
    }

    /* ---------- voces ---------- */
    lanzar(c, n, vel, esp, dura, viva) {
      if (!c || c.tipo === 'voz' || (viva === undefined && (c.mudo || (this.haySolo && !c.solo)))) return; const p = c.p, sr = this.sr, tipo = c.tipo; if (c.bombo) this.golpe = esp;
      if (p.uno || c.grupo) for (const v of this.voces) if ((v.c === c || (c.grupo && v.c.grupo === c.grupo)) && v.est < 3) { if (p.uno && v.c === c && v.esp <= 0 && p.desliza && v.est < 2 && tipo !== 'muestra') { v.fm = hz(n); v.desliza = 1 - Math.exp(-16 / (p.desliza * sr)); v.queda = dura + esp; v.viva = viva; v.v = vel; return; } v.fin2 = esp; } // si uno solo puede sonar, el anterior se corta justo cuando entra el nuevo
      const v = { c, tipo, f: hz(n), fm: hz(n), v: vel, a: Math.pow(vel, 1.35), esp, queda: dura + esp, viva, est: 0, env: 0, t: 0, s: new Float64Array(4), r: Math.random() * 65535 | 0, kd: kte(p.decae, sr), kr: kte(p.sale, sr), fin2: -1 };
      if (tipo === 'muestra') {
        const s = this.sones.get(c.son); if (!s || !s.L.length) return; v.son = s; v.fin = Math.min(s.L.length, p.fin ? p.fin * s.sr | 0 : s.L.length); v.ini = v.j = Math.min(v.fin - 1, p.ini ? p.ini * s.sr | 0 : 0); v.paso = s.sr / sr * Math.pow(2, (n - p.raiz + p.tono) / 12); v.bucle = p.bucle; if (p.entero && !p.bucle) v.queda = Infinity;
        v.kc = p.cola < 0.995 ? Math.exp(-1 / (sr * (0.012 + Math.pow(p.cola, 2.4) * 1.6))) : 0; if (p.entero && viva !== undefined) v.viva = undefined;
      } else if (tipo === 'sub') {
        const U = p.voces; v.d = new Float64Array(U); v.ph = Float64Array.from({ length: U }, (_, u) => U > 1 ? (u * 0.37 + 0.1 + Math.random() * 0.2) % 1 : 0); v.w = Float64Array.from({ length: U }, (_, u) => U > 1 ? Math.pow(2, (u - (U - 1) / 2) / ((U - 1) / 2) * p.desafine * 1.4) : 1); v.p = Float64Array.from({ length: U }, (_, u) => U > 1 ? 0.5 + (u / (U - 1) - 0.5) * p.ancho * (u & 1 ? -1 : 1) : 0.5); v.g = 0.62 / Math.sqrt(U) * (U > 1 ? 1.5 : 1); v.fe = 1; v.kf = Math.exp(-16 / (p.cae * sr)); v.sf = 0;
      } else if (tipo === 'fm') { v.fa = v.fb = v.fc = 0; v.ix = p.indice * (0.35 + 0.65 * vel) / 6.2832 * entre(1.25 - (n - 60) * 0.012, 0.5, 1.6); v.ki = kte(p.caeI, sr); v.ib = p.brillo * vel; v.kb = kte(0.045, sr); v.ka = entre(v.f * 9 / sr, 0.01, 0.9); v.pan = entre((n - 64) / 40, -0.5, 0.5); }
      else if (tipo === 'armonicos') {
        const N = p.partes.filter((_, h) => v.f * (h + 1) < sr * 0.42).length; v.am = new Float64Array(N); v.ph = new Float64Array(N); v.d = new Float64Array(N); v.k = new Float64Array(N); const bajo = entre(Math.pow(2, (60 - n) / 24), 0.35, 2.6); let suma = 0; for (let h = 0; h < N; h++) suma += p.partes[h];
        for (let h = 0; h < N; h++) { const q = h + 1; v.am[h] = p.partes[h] / suma * (1 - p.duro + p.duro * Math.pow(vel, h * 0.28)); v.d[h] = v.f * (p.razones ? p.razones[h] : q * Math.sqrt(1 + p.estira * q * q)) / sr; v.ph[h] = h * 0.13 % 1; v.k[h] = p.caen ? Math.exp(-1 / (p.caen * bajo / (1 + h * 0.55) * sr)) : 1; } v.go = p.golpe * vel; v.kg = Math.exp(-1 / (0.006 * sr)); v.pan = entre((n - 62) / 36, -0.55, 0.55);
      } else if (tipo === 'cuerda') {
        const T = sr / v.f - p.apaga; v.n = Math.max(8, Math.floor(T - 0.3)); const fr = T - v.n; v.ap = (1 - fr) / (1 + fr) * 0.999; if (v.ap > 0.98) v.ap = 0.98; v.b = new Float32Array(v.n); let z = 0; const br = 0.12 + 0.85 * p.brillo * (0.4 + 0.6 * vel); for (let i = 0; i < v.n; i++) { z += (ruidos[(v.r + i * 7) & 65535] - z) * br; v.b[i] = z; }
        const q = Math.max(1, v.n * 0.18 | 0), b = v.b.slice(); let m = 1e-6; for (let i = 0; i < v.n; i++) { v.b[i] = b[i] - b[(i + q) % v.n] * 0.8; m = Math.max(m, Math.abs(v.b[i])); } for (let i = 0; i < v.n; i++) v.b[i] *= 0.8 / m; v.j = 0; v.z = v.z1 = 0; v.am = Math.pow(0.001, 1 / (p.dura * entre(Math.pow(2, (57 - n) / 26), 0.3, 1.9) * v.f)); v.pan = entre((n - 60) / 40, -0.5, 0.5);
      } else if (tipo === 'ocho') { v.fa = 0; v.ix = 1; v.ki = kte(p.caeI, sr); }
      this.voces.push(v); if (this.voces.length > 64) { let peor = 0, m = 9; for (let i = 0; i < this.voces.length - 8; i++) { const q = this.voces[i], x = q.env + (q.est < 2 ? 1 : 0); if (x < m) { m = x; peor = i; } } this.voces.splice(peor, 1); }
    }
    soltar(v) { if (v.est < 2) v.est = 2; }
    cortar(v) { if (v.est < 3) { v.est = 3; v.kr = kte(0.004, this.sr); if (!v.env) v.env = 1e-3; } }
    soltarViva(c, n) { for (const v of this.voces) if (v.c.id === c && v.viva === n) { v.viva = undefined; this.soltar(v); } }
    soltarTodo() { for (const v of this.voces) if (v.viva === undefined) { if (v.esp > 0) v.est = 9; else this.cortar(v); } this.voces = this.voces.filter(v => v.est !== 9); }

    /* ---------- leer los patrones ---------- */
    /* lanza lo que cae entre a y b (en pasos) de un patrón. off: a cuántas muestras del bloque está a */
    leer(p, a, b, off, inc) { const de = p.de, ev = p.ev; for (let k = de[Math.min(de.length - 1, Math.floor(a))]; k < ev.length && ev[k].t < b; k++) { const e = ev[k]; if (e.t < a) continue; if (this.solito && p.id !== this.solito) { const c = this.canales.get(e.c); if (c && c.bombo && !c.mudo && (!this.haySolo || c.solo)) this.golpe = off + ((e.t - a) / inc | 0); continue; } this.lanzar(this.canales.get(e.c), e.n, e.v, off + ((e.t - a) / inc | 0), e.l / inc); } }
    avanzar(N) {
      const inc = this.bpm * 4 / 60 / this.sr, rec = this.rec; let off = 0; this.segs = 0; if (this.espera > 0) off = this.contar(N, inc);
      while (off < N && this.corre) {
        let ini, fin; const p = this.modo === 'patron' ? this.patrones.get(this.pat) : null, todos = this.modo === 'todos'; if (this.modo === 'patron') { if (!p) { this.corre = false; break; } ini = 0; fin = p.pasos; } else if (todos) { ini = 0; fin = Math.max(1, this.vuelta) * 16; } else if (rec) { ini = 0; fin = rec.hasta + rec.cola; if (this.pos >= fin) { this.terminar(); break; } } else { const c = this.ciclo; ini = c ? c[0] * 16 : 0; fin = (c ? c[1] : Math.max(1, this.compases)) * 16; }
        if (this.pos >= fin) this.pos = ini; let hasta = this.pos + inc * (N - off); const tope = this.modo === 'patron' ? fin : Math.min(fin, (Math.floor(this.pos / 16) + 1) * 16); const llega = hasta >= tope; if (llega) hasta = tope;
        if (p) this.leer(p, this.pos, hasta, off, inc); else if (todos) { const c = Math.floor(this.pos / 16); for (let j = 0; j < this.juntos.length; j++) { const [id, k] = this.juntos[j], q = this.patrones.get(id); if (q) { const base = c % k * 16; this.leer(q, base + this.pos - c * 16, base + hasta - c * 16, off, inc); } } } else if (!rec || !rec.callada) { const c = Math.floor(this.pos / 16), en = this.barras[c]; if (en) for (const [id, f] of en) { const q = this.patrones.get(id); if (q) { const base = f * 16; this.leer(q, base + this.pos - c * 16, base + hasta - c * 16, off, inc); } } }
        if (this.metro || (rec && rec.clic)) for (let q = Math.ceil(this.pos / 4 - 1e-9); q * 4 < hasta; q++) this.clics.push({ esp: off + ((q * 4 - this.pos) / inc | 0), f: q % 4 ? 1150 : 1720, t: 0 });
        // cada compás dura una cantidad de muestras con decimales: lo que sobra se descuenta del siguiente, y así nunca se corre
        let n = N - off; if (llega) { const x = (hasta - this.pos) / inc - this.resto; n = Math.max(0, Math.ceil(x - 1e-9)); this.resto = n - x; } if (this.modo === 'cancion' && n && this.segs < 24) { const z = this.segs++; this.sOff[z] = off; this.sLen[z] = n; this.sPos[z] = this.pos; }
        off += n; this.pos = hasta; if (llega && hasta >= fin) { if (rec) this.terminar(); else if (!this.repite && this.modo === 'cancion' && !this.ciclo) { this.corre = false; this.pos = 0; this.coda = true; if (this.avisar) this.avisar({ tipo: 'fin' }); } else this.pos = ini; }
      }
    }

    /* ---------- grabar el micrófono ---------- */
    /* la cuenta de entrada: un clic por pulso, sin música. Devuelve en qué muestra del bloque termina */
    contar(N, inc) {
      const n = Math.min(N, Math.ceil(this.espera / inc - 1e-9)), fin = this.espera - n * inc; for (let q = Math.floor(this.espera / 4 + 1e-9); q > 0 && q * 4 > fin + 1e-9; q--) this.clics.push({ esp: Math.max(0, (this.espera - q * 4) / inc | 0), f: q % 4 ? 1150 : 1720, t: 0 }); this.espera = fin > 1e-9 ? fin : 0;
      if (!this.espera) { this.rec.ini = this.rec.n + n; return n; } return N;
    }
    /* junto con el micrófono va lo que salió por los parlantes, en baja calidad: comparándolos se sabe cuánto se atrasa el equipo */
    captar(x, L, R, N) {
      const r = this.rec; let m = this.mic; for (let i = 0; i < N; i++) { const v = x ? x[i] : 0, a = v < 0 ? -v : v; if (a > m) m = a; r.s[r.k >> 2] += (L[i] + R[i]) * 0.125; r.b[r.k++] = v; if (r.k === 4096) this.soltarTrozo(); } r.n += N; this.mic = m;
    }
    soltarTrozo() { const r = this.rec; if (!r.k) return; const todo = r.k === 4096; if (this.avisar) this.avisar({ tipo: 'trozo', x: todo ? r.b : r.b.slice(0, r.k), y: todo ? r.s : r.s.slice(0, r.k >> 2) }); r.b = new Float32Array(4096); r.s = new Float32Array(1024); r.k = 0; }
    terminar() { const r = this.rec; if (!r) return; this.soltarTrozo(); this.rec = null; this.espera = 0; this.corre = false; this.soltarTodo(); if (this.avisar) this.avisar({ tipo: 'grabado', ini: r.ini, n: r.n, hasta: this.pos }); }

    /* ---------- la voz grabada ----------
       clips: { id, son, t: en qué paso empieza, largo: cuántos pasos dura, off: desde qué muestra se lee, paso: a qué velocidad,
       g: cuánto se sube para dejarla pareja, v: su nivel, r: su ruido de fondo, mudo }. El nivel va después de emparejar; si suenan varias a la vez, la más fuerte manda y las demás quedan debajo */
    pista(p) { // lo que estaba sonando y cambió de lugar se apaga en 5 ms, sin clic, mientras entra lo nuevo
      const ya = this.pistas.get(p.id), viejos = new Map((ya ? ya.clips : []).map(k => [k.id, k])); for (const k of p.clips) { const v = viejos.get(k.id), mismo = v && v.son === k.son && v.t === k.t && v.off === k.off && v.paso === k.paso; k.j = mismo ? v.j : 0; k.sig = mismo ? v.sig : -1e9; k.amp = mismo ? v.amp : 0; k.fa = mismo ? v.fa : undefined; if (mismo) viejos.delete(k.id); }
      p.idos = ya ? ya.idos : []; for (const v of viejos.values()) if (v.amp > 0) p.idos.push(v); this.pistas.set(p.id, p);
    }
    cantar(c, L, N) {
      const inc = this.bpm * 4 / 60 / this.sr, suena = (q, k) => { if (q.mudo || k.mudo) return false; if (k.amp > 0) return true; for (let z = 0; z < this.segs; z++) if (this.sPos[z] + this.sLen[z] * inc > k.t && this.sPos[z] < k.t + k.largo) return true; return false; }; let hay = false, m = -1, ru = 0;
      for (const q of this.pistas.values()) if (q.c === c.id) for (const k of q.clips) if (suena(q, k)) { m = Math.max(m, k.v === undefined ? 1 : k.v); ru = Math.max(ru, k.r || 0); } if (m >= 0) { c.nivel = m; c.ruido = ru; }
      for (const q of this.pistas.values()) if (q.c === c.id) { if (q.idos.length) { for (const k of q.idos) this.irse(k, L, N); q.idos = q.idos.filter(k => k.amp > 0); hay = true; } for (const k of q.clips) if (this.clip(q, k, L, N, m > 0 ? Math.min(1, (k.v === undefined ? 1 : k.v) / m) : 1)) hay = true; } return hay;
    }
    irse(k, L, N) { const s = this.sones.get(k.son); if (!s) { k.amp = 0; return; } const A = s.L, vel = k.paso * s.sr / this.sr, r = 1 / Math.round(0.005 * this.sr); let { j, amp } = k; for (let i = 0; i < N && amp > 0; i++) { const a = j | 0, f = j - a; if (a >= 0 && a + 1 < A.length) L[i] += (A[a] + (A[a + 1] - A[a]) * f) * amp * amp * (3 - 2 * amp) * k.g * (k.fa === undefined ? 1 : k.fa); j += vel; amp -= r; } k.j = j; k.amp = amp > 0 ? amp : 0; }
    clip(q, k, L, N, f1) {
      const s = this.sones.get(k.son); if (!s) return false; const A = s.L, nA = A.length, inc = this.bpm * 4 / 60 / this.sr, vel = k.paso * s.sr / this.sr, r = 1 / Math.round(0.005 * this.sr), largo = k.largo / inc, suena = !q.mudo && !k.mudo && (!this.solito || this.solito === q.id), f0 = k.fa === undefined ? f1 : k.fa, df = (f1 - f0) / N, g = i => k.g * (f0 + df * i); k.fa = f1; let { j, amp } = k, hay = false, z = 0;
      const lee = () => { const a = j | 0, f = j - a; return a < 0 || a >= nA ? 0 : f === 0 ? A[a] : A[a] + ((a + 1 < nA ? A[a + 1] : 0) - A[a]) * f; }, apagar = (desde, hasta) => { for (let i = desde; i < hasta && amp > 0; i++) { L[i] += lee() * amp * amp * (3 - 2 * amp) * g(i); j += vel; amp -= r; } if (amp < 0) amp = 0; };
      for (; z < this.segs; z++) {
        const off = this.sOff[z], n = this.sLen[z], pos = this.sPos[z], rel = (pos - k.t) / inc, a = Math.max(0, Math.ceil(-rel - 1e-6)), b = Math.min(n, Math.ceil(largo - rel)); if (!suena || a >= n || b <= 0) { if (amp > 0) { hay = true; apagar(off, off + n); } k.sig = -1e9; continue; } hay = true;
        if (Math.abs(pos - k.sig) > inc * 2.5) { if (amp > 0) { const j0 = j, m = amp; for (let i = off; i < N && amp > 0; i++) { L[i] += lee() * amp * amp * (3 - 2 * amp) * g(i); j += vel; amp -= m / (N - off); } j = j0; } amp = 0; j = k.off + (rel + a) * vel; } // empezó recién, o saltaste a otra parte
        for (let i = a; i < b; i++) { const queda = (largo - rel - i) * r; amp = Math.min(1, amp + r, queda); if (amp < 0) amp = 0; L[off + i] += lee() * amp * amp * (3 - 2 * amp) * g(off + i); j += vel; } k.sig = b < n ? -1e9 : pos + n * inc; if (b < n) amp = 0;
      }
      if (!this.segs && amp > 0) {
        const rel = (k.sig - k.t) / inc, b = Math.min(N, Math.ceil(largo - rel)); hay = true; if (!this.coda || !suena || k.sig < 0) { apagar(0, N); k.sig = -1e9; }
        else { for (let i = 0; i < b; i++) { amp = Math.min(1, amp + r, (largo - rel - i) * r); if (amp < 0) amp = 0; L[i] += lee() * amp * amp * (3 - 2 * amp) * g(i); j += vel; } k.sig = b < N ? -1e9 : k.sig + N * inc; if (b < N) amp = 0; }
      } k.j = j; k.amp = amp; return hay;
    }

    /* ---------- un bloque de sonido ---------- */
    procesar(sL, sR, N, mic) {
      const { sr, TL, TR, BE, BS } = this; if (!this.corre && !this.rec && !this.voces.length && !this.clics.length && !this.canta && this.eco.vivo <= 0 && this.sala.vivo <= 0) { // nada suena ni queda sonando: descansa
        for (let i = 0; i < N; i++) sL[i] = sR[i] = 0; this.gm = this.vol * this.vol * 1.25; if (!this.quieto) { this.quieto = true; if (this.avisar) this.avisar({ tipo: 'va', pos: this.pos, corre: false, modo: this.modo, pat: this.pat, pico: 0, picos: {}, voces: 0 }); } return;
      } this.quieto = false; this.golpe = -1; this.segs = 0; if (this.corre) this.avanzar(N); let canta = false; for (let i = 0; i < N; i++) { sL[i] = sR[i] = 0; BE[i] = BS[i] = 0; }
      const kb = this.bomba, golpe = this.golpe; if (this.voces.length || this.pistas.size) {
        for (const c of this.canales.values()) {
          let hay = false; for (const v of this.voces) if (v.c === c) { if (!hay) { TL.fill(0, 0, N); TR.fill(0, 0, N); hay = true; } this.una(v, TL, TR, N); }
          if (c.tipo === 'voz' && !hay) { TL.fill(0, 0, N); const h = this.cantar(c, TL, N); if (h) c.queda = 0.12; else c.queda = (c.queda || 0) - N / sr; if (c.queda > 0) { hay = canta = true; (c.vz || (c.vz = new Vocal(sr))).pasar(TL, TR, N, c.p, c.ruido); const n1 = c.nivel === undefined ? 1 : c.nivel, n0 = c.na === undefined ? n1 : c.na, dn = (n1 - n0) / N; if (n0 !== 1 || dn) for (let i = 0; i < N; i++) { const n = n0 + dn * i; TL[i] *= n; TR[i] *= n; } c.na = n1; } }
          if (!hay) { if (c.pico) c.pico = 0; continue; }
          if (Math.abs(c.filtro) > 0.02) { c.fil.fijar(c.filtro < 0 ? 18000 * Math.pow(0.008, -c.filtro) : 24 * Math.pow(260, c.filtro), 0.85, sr); c.fil.pasar(TL, TR, N, c.filtro > 0); }
          if (c.fuerza > 0.01) { const k = 1 + c.fuerza * 7, n = (1 - c.fuerza * 0.42) / suave(k * 0.5) * 0.5; for (let i = 0; i < N; i++) { TL[i] = suave(TL[i] * k) * n; TR[i] = suave(TR[i] * k) * n; } }
          const vol = c.tipo === 'voz' && (c.mudo || (this.haySolo && !c.solo)) ? 0 : Math.pow(c.vol, 1.6), gl = vol * Math.min(1, 1 - c.pan), gr = vol * Math.min(1, 1 + c.pan), ge = c.eco * c.eco * 0.9, gs = c.sala * c.sala * 1.1; if (c.nuevo) { c.gl = gl; c.gr = gr; c.ge = ge; c.gs = gs; c.nuevo = false; } const dl = (gl - c.gl) / N, dr = (gr - c.gr) / N, de = (ge - c.ge) / N, ds = (gs - c.gs) / N, bo = c.bombeo, B = this.CB, nb = B.length; let m = 0;
          for (let i = 0; i < N; i++) { c.gl += dl; c.gr += dr; c.ge += de; c.gs += ds; let d = 1; if (bo) { const t = golpe >= 0 && i >= golpe ? i - golpe : kb + i; if (t < nb) d = 1 - bo * B[t]; } const l = TL[i] * c.gl * d, r = TR[i] * c.gr * d, s = l + r; sL[i] += l; sR[i] += r; BE[i] += s * c.ge; BS[i] += s * c.gs; const a = l < 0 ? -l : l, b = r < 0 ? -r : r; if (a > m) m = a; if (b > m) m = b; }
          if (m > c.pico) c.pico = m;
        }
        this.voces = this.voces.filter(v => !v.muerta);
      } this.canta = canta;
      this.bomba = golpe >= 0 ? N - golpe : Math.min(1e9, kb + N);
      const paso = sr * 60 / this.bpm / 4; this.eco.pasar(BE, sL, sR, BS, N, paso * this.ecoPasos, this.ecoVuelve); this.sala.pasar(BS, sL, sR, N, this.salaT, this.apaga);
      // salida: saca lo que no se oye abajo, empareja un poco y nunca se pasa
      const dv = (this.vol * this.vol * 1.25 - this.gm) / N, kh = 28 * 6.2832 / sr, ca = kte(0.008, sr), cr = kte(0.16, sr); const solito = this.solito; let { dl, dr, gm, comp, pico, al, ar } = this; const ka = kte(1 / (6.2832 * 3000), sr);
      for (let i = 0; i < N; i++) {
        let l = sL[i], r = sR[i]; dl += (l - dl) * kh; dr += (r - dr) * kh; l -= dl; r -= dr; al += (l - al) * ka; ar += (r - ar) * ka; l += (l - al) * 0.35; r += (r - ar) * 0.35; gm += dv; l *= gm; r *= gm;
        const x = Math.max(l < 0 ? -l : l, r < 0 ? -r : r); comp += (x - comp) * (x > comp ? ca : cr); if (comp > 0.32 && !solito) { const q = Math.pow(0.32 / comp, 0.42) * 1; l *= q; r *= q; } l *= 1.12; r *= 1.12;
        let a = l < 0 ? -l : l; if (a > 0.7) { a = 0.7 + 0.28 * suave((a - 0.7) / 0.28); l = l < 0 ? -a : a; } let b = r < 0 ? -r : r; if (b > 0.7) { b = 0.7 + 0.28 * suave((b - 0.7) / 0.28); r = r < 0 ? -b : b; } sL[i] = l; sR[i] = r; if (a > pico) pico = a; if (b > pico) pico = b;
      }
      this.dl = dl; this.dr = dr; this.al = al; this.ar = ar; this.gm = gm; this.comp = comp; this.pico = pico;
      for (let k = this.clics.length - 1; k >= 0; k--) { const c = this.clics[k]; for (let i = Math.max(0, c.esp); i < N; i++) { const x = seno(c.t * c.f) * Math.exp(-c.t / 0.012) * 0.35; sL[i] += x; sR[i] += x; c.t += 1 / sr; } c.esp -= N; if (c.t > 0.08) this.clics.splice(k, 1); } // el metrónomo no pasa por la mezcla
      if (this.rec) this.captar(mic, sL, sR, N); this.cuenta += N; if (this.avisar && this.cuenta >= sr / 50) { this.cuenta = 0; const picos = {}; for (const c of this.canales.values()) { if (c.pico > 1e-4) picos[c.id] = c.pico; c.pico = 0; } this.avisar({ tipo: 'va', pos: this.pos - this.espera, graba: !!this.rec, mic: this.mic, corre: this.corre, modo: this.modo, pat: this.pat, pico: this.pico, picos, voces: this.voces.length }); this.pico = 0; this.mic = 0; }
    }
    una(v, L, R, N) {
      let i0 = 0; if (v.esp > 0) { if (v.esp >= N) { v.esp -= N; if (v.queda !== Infinity) v.queda -= N; if (v.fin2 >= 0) v.fin2 -= N; return; } i0 = v.esp; v.esp = 0; }
      if (v.fin2 >= 0 && v.fin2 < N) { const z = Math.max(i0, v.fin2); if (z > i0 && !TOCA[v.tipo](v, v.c.p, L, R, i0, z, this.sr)) { v.muerta = true; return; } i0 = z; v.fin2 = -1; this.cortar(v); } else if (v.fin2 >= N) v.fin2 -= N;
      if (v.est < 2 && v.queda < N) { const z = Math.max(i0, v.queda | 0); if (z > i0 && !TOCA[v.tipo](v, v.c.p, L, R, i0, z, this.sr)) { v.muerta = true; return; } i0 = z; this.soltar(v); } else if (v.queda !== Infinity) v.queda -= N;
      if (i0 < N && !TOCA[v.tipo](v, v.c.p, L, R, i0, N, this.sr)) v.muerta = true;
    }

    /* todo el proyecto de una vez */
    proyecto(p) { this.orden({ o: 'base', bpm: p.bpm, swing: p.swing, vol: p.vol, ecoPasos: p.ecoPasos || 3 }); for (const c of p.canales) this.canal(c); for (const q of p.patrones) this.orden({ o: 'patron', p: q }); for (const q of p.pistas || []) this.pista({ ...q, clips: q.clips.map(k => ({ ...k })) }); this.orden({ o: 'cancion', barras: p.barras, compases: p.compases }); }
  }

  g.EstudioDSP = EstudioDSP;
  if (typeof registerProcessor === 'function') registerProcessor('estudio', class extends AudioWorkletProcessor {
    constructor() { super(); this.d = new EstudioDSP(sampleRate, m => this.port.postMessage(m, m.x ? [m.x.buffer, m.y.buffer] : [])); this.port.onmessage = e => { if (e.data.o === 'lista') e.data.l.forEach(m => this.d.orden(m)); else this.d.orden(e.data); }; }
    process(e, s) { const c = s[0]; this.d.procesar(c[0], c[1] || c[0], c[0].length, e[0] && e[0][0]); return true; }
  });
})(typeof globalThis !== 'undefined' ? globalThis : self);
