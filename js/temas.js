/* temas.js: música original hecha con código.
   No hay ninguna grabación: cada bombo, bajo y acorde se calcula aquí.
   Corre dentro de un Worker para no trabar la pantalla. */
(function (raiz) {
  'use strict';

  const TAU = Math.PI * 2;
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  function azar(semilla) {
    let a = semilla >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Filtro de estado variable: sirve de pasa bajos, pasa altos o pasa banda. */
  class Filtro {
    constructor(sr) { this.sr = sr; this.s1 = 0; this.s2 = 0; this.fijar(1000, 0.7); }
    fijar(fc, q) {
      const g = Math.tan(Math.PI * Math.min(Math.max(fc, 10), this.sr * 0.45) / this.sr);
      this.k = 1 / q; this.a1 = 1 / (1 + g * (g + this.k)); this.a2 = g * this.a1; this.a3 = g * this.a2;
    }
    paso(x) {
      const v3 = x - this.s2;
      const v1 = this.a1 * this.s1 + this.a2 * v3;
      const v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
      this.s1 = 2 * v1 - this.s1; this.s2 = 2 * v2 - this.s2;
      this.bp = v1; this.lp = v2; this.hp = x - this.k * v1 - v2;
    }
  }

  /* Diente de sierra y cuadrada sin aristas digitales. */
  function borde(t, dt) {
    if (t < dt) { t /= dt; return t + t - t * t - 1; }
    if (t > 1 - dt) { t = (t - 1) / dt; return t * t + t + t + 1; }
    return 0;
  }
  const sierra = (f, d) => 2 * f - 1 - borde(f, d);
  const cuadrada = (f, d) => (f < 0.5 ? 1 : -1) + borde(f, d) - borde((f + 0.5) % 1, d);

  const cierre = (i, n, sr, seg) => Math.min(1, (n - i) / (seg * sr));

  /* ---------- Batería ---------- */

  function bombo(sr, o) {
    const p = Object.assign({ dur: 0.42, grave: 47, alto: 170, caida: 0.034, cola: 0.15, golpe: 1, empuje: 1.7 }, o);
    const n = (p.dur * sr) | 0, s = new Float32Array(n), r = azar(7);
    let fase = 0, z = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      fase += TAU * (p.grave + p.alto * Math.exp(-t / p.caida) + 1100 * p.golpe * Math.exp(-t / 0.0032)) / sr;
      const env = (1 - Math.exp(-t / 0.0005)) * (t < 0.045 ? 1 : Math.exp(-(t - 0.045) / p.cola));
      const ruido = r() * 2 - 1; const alto = ruido - z; z = ruido;
      s[i] = (Math.tanh(Math.sin(fase) * env * p.empuje) / Math.tanh(p.empuje) + alto * 0.09 * p.golpe * Math.exp(-t / 0.0022)) * cierre(i, n, sr, 0.012);
    }
    return [s, s];
  }

  function palmas(sr, o) {
    const p = Object.assign({ dur: 0.34, cola: 0.085, tono: 1300, cuerpo: 0 }, o);
    const n = (p.dur * sr) | 0, sal = [];
    for (let c = 0; c < 2; c++) {
      const s = new Float32Array(n), r = azar(31 + c * 17), f = new Filtro(sr), h = new Filtro(sr);
      f.fijar(p.tono, 0.9); h.fijar(620, 0.7);
      for (let i = 0; i < n; i++) {
        const t = i / sr; let e = 0;
        for (let k = 0; k < 3; k++) { const u = t - k * 0.0105; if (u >= 0) e += Math.exp(-u / 0.0036) * 0.8; }
        if (t >= 0.031) e += Math.exp(-(t - 0.031) / p.cola);
        f.paso((r() * 2 - 1) * e); h.paso(f.bp * 1.5 + f.lp * 0.12);
        s[i] = (Math.tanh(h.hp * 1.6) + p.cuerpo * Math.sin(TAU * 188 * t) * Math.exp(-t / 0.05)) * cierre(i, n, sr, 0.02);
      }
      sal.push(s);
    }
    return sal;
  }

  function caja(sr, o) {
    const p = Object.assign({ dur: 0.24, tono: 196, cola: 0.07, ruido: 0.75, brillo: 2600 }, o);
    const n = (p.dur * sr) | 0, sal = [];
    for (let c = 0; c < 2; c++) {
      const s = new Float32Array(n), r = azar(91 + c * 5), f = new Filtro(sr);
      f.fijar(p.brillo, 0.6); let fase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr; fase += TAU * (p.tono + 130 * Math.exp(-t / 0.012)) / sr;
        f.paso(r() * 2 - 1);
        const cuerpo = Math.sin(fase) * Math.exp(-t / (p.cola * 0.7)) + 0.4 * Math.sin(fase * 1.72) * Math.exp(-t / 0.03);
        s[i] = Math.tanh((cuerpo * 0.8 + (f.bp * 0.9 + f.hp * 0.35) * p.ruido * Math.exp(-t / p.cola)) * 1.5) * 0.85 * cierre(i, n, sr, 0.015);
      }
      sal.push(s);
    }
    return sal;
  }

  function platillo(sr, o) {
    const p = Object.assign({ dur: 0.07, cola: 0.018, corte: 7600, metal: 0.5 }, o);
    const n = (p.dur * sr) | 0, sal = [], razones = [2, 3, 4.16, 5.43, 6.79, 8.21];
    for (let c = 0; c < 2; c++) {
      const s = new Float32Array(n), r = azar(11 + c * 3), a = new Filtro(sr), b = new Filtro(sr);
      a.fijar(p.corte, 0.8); b.fijar(p.corte * 0.9, 0.7);
      for (let i = 0; i < n; i++) {
        const t = i / sr; let m = 0;
        for (const q of razones) m += ((t * 341 * q + c * 0.13) % 1) < 0.5 ? 1 : -1;
        a.paso((r() * 2 - 1) * (1 - p.metal) + (m / 6) * p.metal * 1.4); b.paso(a.hp);
        s[i] = b.hp * Math.exp(-t / p.cola) * (1 - Math.exp(-t / 0.0004)) * cierre(i, n, sr, 0.01);
      }
      sal.push(s);
    }
    return sal;
  }

  function sonajero(sr, o) {
    const p = Object.assign({ dur: 0.09, sube: 0.018, cola: 0.022, tono: 6200 }, o);
    const n = (p.dur * sr) | 0, s = new Float32Array(n), r = azar(53), f = new Filtro(sr); f.fijar(p.tono, 1.1);
    for (let i = 0; i < n; i++) {
      const t = i / sr; f.paso(r() * 2 - 1);
      s[i] = f.bp * (t < p.sube ? t / p.sube : Math.exp(-(t - p.sube) / p.cola)) * cierre(i, n, sr, 0.01);
    }
    return [s, s];
  }

  function parche(sr, o) { // conga, tom, madera
    const p = Object.assign({ dur: 0.26, tono: 210, baja: 0.25, cola: 0.075, golpe: 0.25 }, o);
    const n = (p.dur * sr) | 0, s = new Float32Array(n), r = azar(77), f = new Filtro(sr); f.fijar(p.tono * 7, 1.2);
    let fase = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr; fase += TAU * p.tono * (1 + p.baja * Math.exp(-t / 0.018)) / sr; f.paso(r() * 2 - 1);
      s[i] = (Math.sin(fase) * Math.exp(-t / p.cola) + 0.22 * Math.sin(fase * 1.504) * Math.exp(-t / (p.cola * 0.5)) + f.bp * p.golpe * Math.exp(-t / 0.005)) * (1 - Math.exp(-t / 0.0006)) * cierre(i, n, sr, 0.02);
    }
    return [s, s];
  }

  /* ---------- Notas ---------- */

  function bajo(sr, nota, seg, o) {
    const p = Object.assign({ corte: 260, abre: 700, cae: 0.09, q: 1.3, sub: 0.75, sierra: 0.6, empuje: 1.5, sale: 0.03 }, o);
    const n = ((seg + p.sale) * sr) | 0, s = new Float32Array(n), f = new Filtro(sr), g = new Filtro(sr);
    const d = hz(nota) / sr; let a = 0.02, b = 0.31, sb = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      if ((i & 15) === 0) { const c = p.corte + p.abre * Math.exp(-t / p.cae); f.fijar(c, p.q); g.fijar(c * 1.4, 0.7); }
      a += d; if (a >= 1) a -= 1; b += d * 1.004; if (b >= 1) b -= 1; sb += TAU * d;
      f.paso((sierra(a, d) + cuadrada(b, d) * 0.5) * p.sierra); g.paso(f.lp);
      const env = Math.min(1, t / 0.004) * (t > seg ? Math.max(0, 1 - (t - seg) / p.sale) : 1);
      s[i] = Math.tanh((g.lp + Math.sin(sb) * p.sub) * p.empuje) / Math.tanh(p.empuje + 0.35) * env;
    }
    return [s, s];
  }

  function acorde(sr, notas, seg, o) {
    const p = Object.assign({ corte: 900, abre: 2600, cae: 0.12, q: 1.0, desafine: 0.006, sube: 0.004, sale: 0.09, cola: 0, ancho: 0.8, forma: 0 }, o);
    const n = ((seg + p.sale) * sr) | 0, L = new Float32Array(n), R = new Float32Array(n);
    const fl = new Filtro(sr), fr = new Filtro(sr), r = azar(5);
    const voces = [];
    notas.forEach((m, k) => {
      for (let v = -1; v <= 1; v++) voces.push({ f: r(), d: hz(m) * (1 + v * p.desafine * (1 + 0.13 * k)) / sr, l: 0.5 - v * 0.5 * p.ancho * (k & 1 ? 1 : -1) });
    });
    const g = 0.62 / Math.sqrt(voces.length);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      if ((i & 15) === 0) { const c = p.corte + p.abre * Math.exp(-t / p.cae); fl.fijar(c, p.q); fr.fijar(c, p.q); }
      let l = 0, d = 0;
      for (const v of voces) {
        v.f += v.d; if (v.f >= 1) v.f -= 1;
        const x = p.forma ? cuadrada(v.f, v.d) * 0.7 : sierra(v.f, v.d);
        l += x * v.l; d += x * (1 - v.l);
      }
      fl.paso(l * g); fr.paso(d * g);
      const env = Math.min(1, t / p.sube) * (p.cola ? Math.exp(-t / p.cola) : 1) * (t > seg ? Math.max(0, 1 - (t - seg) / p.sale) : 1);
      L[i] = fl.lp * env * 1.7; R[i] = fr.lp * env * 1.7;
    }
    return [L, R];
  }

  function pulsada(sr, nota, seg, o) { // marimba, campana, flauta: síntesis FM
    const p = Object.assign({ razon: 3.01, indice: 1.6, caeI: 0.05, cola: 0.22, aire: 0, sube: 0.002, vibra: 0 }, o);
    const n = (Math.min(seg * 2.2 + p.cola * 3, 2.4) * sr) | 0, L = new Float32Array(n), R = new Float32Array(n);
    const w = TAU * hz(nota) / sr, r = azar(nota), f = new Filtro(sr); f.fijar(hz(nota) * 2, 2.5); let a = 0, b = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, vib = 1 + p.vibra * Math.sin(TAU * 5.4 * t) * Math.min(1, t / 0.2);
      a += w * vib; b += w * p.razon * vib; if (p.aire) f.paso(r() * 2 - 1);
      const m = Math.sin(b) * p.indice * Math.exp(-t / p.caeI);
      const env = Math.min(1, t / p.sube) * (p.vibra ? (t < seg ? 1 : Math.exp(-(t - seg) / p.cola)) : Math.exp(-t / p.cola)) * cierre(i, n, sr, 0.03);
      L[i] = (Math.sin(a + m) * 0.7 + Math.sin(a * 1.003 + m) * 0.22 + (p.aire ? f.bp * p.aire : 0)) * env;
      R[i] = (Math.sin(a + m) * 0.7 + Math.sin(a * 0.997 - m) * 0.22 + (p.aire ? f.bp * p.aire : 0)) * env;
    }
    return [L, R];
  }

  function acida(sr, nota, seg, o) {
    const p = Object.assign({ corte: 320, abre: 1700, cae: 0.085, q: 6.5 }, o);
    const n = ((seg + 0.02) * sr) | 0, s = new Float32Array(n), f = new Filtro(sr), g = new Filtro(sr), d = hz(nota) / sr;
    let a = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      if ((i & 7) === 0) { const c = p.corte + p.abre * Math.exp(-t / p.cae); f.fijar(c, p.q); g.fijar(c * 1.8, 0.8); }
      a += d; if (a >= 1) a -= 1; f.paso(sierra(a, d) * 0.55); g.paso(f.lp);
      s[i] = Math.tanh(g.lp * 1.7) * Math.min(1, t / 0.003) * (t > seg ? Math.max(0, 1 - (t - seg) / 0.02) : 1);
    }
    return [s, s];
  }

  /* bajo de caja de ritmos: un bombo largo y afinado. sucio: cuánta distorsión */
  function ocho(sr, nota, seg, o) {
    const p = Object.assign({ cae: 0.03, salto: 1.6, empuje: 2, cola: 0.5, sucio: 0 }, o), n = ((seg + 0.04) * sr) | 0, s = new Float32Array(n), w = TAU * hz(nota) / sr, t0 = Math.tanh(p.empuje); let a = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr; a += w * (1 + p.salto * Math.exp(-t / p.cae)); const x = Math.sin(a), y = Math.tanh(x * p.empuje) / t0;
      s[i] = (y * (1 - p.sucio) + Math.tanh((x + 0.22) * p.empuje * 5) * p.sucio * 0.7) * Math.min(1, t / 0.002) * Math.exp(-t / p.cola) * (t > seg ? Math.max(0, 1 - (t - seg) / 0.04) : 1);
    }
    return [s, s];
  }

  function cencerro(sr, nota, o) { // dos cuadradas a una quinta: el cencerro de las cajas de ritmo, afinado
    const p = Object.assign({ dur: 0.5, cola: 0.13, empuje: 1.5 }, o), n = (p.dur * sr) | 0, s = new Float32Array(n), d = hz(nota) / sr, e = d * 1.498, f = new Filtro(sr); f.fijar(hz(nota) * 2.4, 0.9); let a = 0.1, b = 0.4;
    for (let i = 0; i < n; i++) { const t = i / sr; a += d; if (a >= 1) a -= 1; b += e; if (b >= 1) b -= 1; const x = cuadrada(a, d) * 0.6 + cuadrada(b, e) * 0.45; f.paso(x); s[i] = Math.tanh((f.bp * 1.5 + x * 0.16) * p.empuje) * (0.5 * Math.exp(-t / 0.01) + 0.7 * Math.exp(-t / p.cola)) * (1 - Math.exp(-t / 0.0005)) * cierre(i, n, sr, 0.03); }
    return [s, s];
  }

  function guiro(sr, seg, o) { // raspado: muchos golpecitos de ruido seguidos
    const p = Object.assign({ dientes: 92, tono: 4300 }, o), n = ((seg + 0.03) * sr) | 0, s = new Float32Array(n), r = azar(63), f = new Filtro(sr); f.fijar(p.tono, 1.5);
    for (let i = 0; i < n; i++) { const t = i / sr, u = t / seg, d = (t * p.dientes * (0.85 + 0.4 * u)) % 1; f.paso((r() * 2 - 1) * Math.exp(-d * 5)); s[i] = f.bp * 1.6 * (u < 1 ? 0.35 + 0.65 * u : Math.max(0, 1 - (t - seg) / 0.03)) * Math.min(1, t / 0.004); }
    return [s, s];
  }

  function teclado(sr, notas, seg, o) { // piano eléctrico
    const p = Object.assign({ cola: 0.9, indice: 0.9, brillo: 0.1, sale: 0.14, sube: 0.004 }, o), n = ((seg + p.sale) * sr) | 0, L = new Float32Array(n), R = new Float32Array(n), g = 0.62 / Math.sqrt(notas.length);
    notas.forEach((m, k) => {
      const w = TAU * hz(m) / sr, pan = notas.length > 1 ? (k / (notas.length - 1) - 0.5) * 0.6 : 0; let a = 0;
      for (let i = 0; i < n; i++) { const t = i / sr; a += w; const x = (Math.sin(a + p.indice * Math.exp(-t / 0.22) * Math.sin(a)) + p.brillo * Math.exp(-t / 0.045) * Math.sin(a * 7.01)) * Math.exp(-t / p.cola) * Math.min(1, t / p.sube) * (t > seg ? Math.max(0, 1 - (t - seg) / p.sale) : 1) * g; L[i] += x * (1 - pan); R[i] += x * (1 + pan); }
    });
    return [L, R];
  }

  function crujido(sr, seg) { // aguja sobre un disco viejo
    const n = (seg * sr) | 0, sal = []; for (let c = 0; c < 2; c++) { const s = new Float32Array(n), r = azar(401 + c), f = new Filtro(sr); f.fijar(2600, 0.8); let e = 0; for (let i = 0; i < n; i++) { if (r() < 9 / sr) e = 0.4 + r() * 0.6; e *= 0.985; f.paso((r() * 2 - 1) * (0.05 + e)); s[i] = f.bp * 0.9 + f.hp * 0.12; } sal.push(s); } return sal;
  }

  /* ---------- Transiciones ---------- */

  function subida(sr, seg, o) {
    const p = Object.assign({ desde: 380, hasta: 9500, tono: 0.16 }, o);
    const n = (seg * sr) | 0, sal = [];
    for (let c = 0; c < 2; c++) {
      const s = new Float32Array(n), r = azar(201 + c), f = new Filtro(sr); let a = 0;
      for (let i = 0; i < n; i++) {
        const u = i / n;
        if ((i & 31) === 0) f.fijar(p.desde * Math.pow(p.hasta / p.desde, u), 1.6);
        f.paso(r() * 2 - 1); const d = 110 * Math.pow(2, u * 3 + c * 0.006) / sr; a += d; if (a >= 1) a -= 1;
        s[i] = (f.bp * 0.75 + sierra(a, d) * p.tono * u) * u * u * cierre(i, n, sr, 0.01);
      }
      sal.push(s);
    }
    return sal;
  }

  function impacto(sr, o) {
    const p = Object.assign({ dur: 2.2, brillo: 0.5, sub: 0.9 }, o);
    const n = (p.dur * sr) | 0, sal = [];
    for (let c = 0; c < 2; c++) {
      const s = new Float32Array(n), r = azar(301 + c), f = new Filtro(sr); f.fijar(4800, 0.6); let fase = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr; f.paso(r() * 2 - 1); fase += TAU * (33 + 62 * Math.exp(-t / 0.12)) / sr;
        s[i] = (f.hp * p.brillo * Math.exp(-t / 0.55) * 0.55 + Math.sin(fase) * p.sub * Math.exp(-t / 0.42)) * cierre(i, n, sr, 0.05);
      }
      sal.push(s);
    }
    return sal;
  }

  function sirena(sr) {
    const n = (1.5 * sr) | 0, s = new Float32Array(n); let a = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr, d = (620 + 330 * Math.sin(TAU * 2.6 * t - 1.5)) / sr; a += d; if (a >= 1) a -= 1;
      s[i] = Math.tanh(cuadrada(a, d) * 0.6) * 0.55 * Math.min(1, t / 0.01) * Math.exp(-Math.max(0, t - 0.9) / 0.2) * cierre(i, n, sr, 0.03);
    }
    return [s, s];
  }

  function bocina(sr) {
    const n = (0.95 * sr) | 0, s = new Float32Array(n), f = new Filtro(sr), notas = [58, 62, 65, 70], fases = [0.1, 0.4, 0.7, 0.2];
    f.fijar(3100, 0.9); let env = 0;
    for (let i = 0; i < n; i++) {
      const t = i / sr; let x = 0; const golpe = t < 0.14 || (t > 0.19 && t < 0.33) || t > 0.38 ? 1 : 0;
      for (let k = 0; k < 4; k++) { const d = hz(notas[k]) * (1 - 0.05 * Math.exp(-t / 0.03)) / sr; fases[k] += d; if (fases[k] >= 1) fases[k] -= 1; x += sierra(fases[k], d); }
      f.paso(Math.tanh(x * 0.7)); env += (golpe - env) * 0.004;
      s[i] = f.lp * 0.62 * env * Math.exp(-Math.max(0, t - 0.7) / 0.08) * cierre(i, n, sr, 0.03);
    }
    return [s, s];
  }

  /* ---------- Mezclador fuera de línea ---------- */

  /* tangente hiperbólica desde una tabla: suena igual y cuesta la quinta parte */
  const TT = new Float64Array(8194); for (let i = 0; i < 8194; i++) TT[i] = Math.tanh((i - 4096) / 512);
  const suave = v => { if (v >= 7.99) return 1; if (v <= -7.99) return -1; const p = v * 512 + 4096, i = p | 0; return TT[i] + (TT[i + 1] - TT[i]) * (p - i); };

  class Cinta {
    constructor(sr, bpm, compases, colaSeg) {
      this.sr = sr; this.bpm = bpm; this.pulso = sr * 60 / bpm; this.paso = this.pulso / 4;
      this.n = Math.round(compases * 4 * this.pulso) + ((colaSeg || 0) * sr | 0);
      this.L = new Float32Array(this.n); this.R = new Float32Array(this.n);
      this.rev = new Float32Array(this.n); this.eco = new Float32Array(this.n);
      // curva para que el bombo empuje al resto (compresión lateral)
      const k = Math.round(this.pulso); this.curva = new Float32Array(k);
      for (let i = 0; i < k; i++) { const u = i / k; this.curva[i] = u < 0.02 ? 1 - u / 0.02 : Math.pow(Math.max(0, 1 - (u - 0.02) / 0.52), 1.6); }
    }
    /* t en semicorcheas; lateral = cuánto baja cuando pega el bombo */
    poner(son, t, g, o) {
      const p = o || {}, ini = Math.round(t * this.paso), l = son[0], r = son[1], n = Math.min(l.length, this.n - ini);
      const pan = p.pan || 0, gl = g * Math.min(1, 1 - pan), gr = g * Math.min(1, 1 + pan), rv = (p.rev || 0) * 0.5, ec = (p.eco || 0) * 0.5, lat = p.lateral || 0;
      const { L, R, rev, eco, curva, pulso } = this, k = curva.length, i0 = ini < 0 ? -ini : 0;
      if (lat) {
        for (let i = i0, j = ini + i0; i < n; i++, j++) {
          const f = (j % pulso) | 0, d = 1 - lat * curva[f < k ? f : k - 1], a = l[i] * gl * d, b = r[i] * gr * d; L[j] += a; R[j] += b; rev[j] += (a + b) * rv; eco[j] += (a + b) * ec;
        }
        return;
      }
      for (let i = i0, j = ini + i0; i < n; i++, j++) { L[j] += l[i] * gl; R[j] += r[i] * gr; }
      if (rv) for (let i = i0, j = ini + i0; i < n; i++, j++) rev[j] += (l[i] * gl + r[i] * gr) * rv;
      if (ec) for (let i = i0, j = ini + i0; i < n; i++, j++) eco[j] += (l[i] * gl + r[i] * gr) * ec;
    }
    cerrar(o) {
      const p = Object.assign({ sala: 0.82, apaga: 0.35, rev: 0.9, eco: 0.55, ecoPasos: 3, nivel: 1, brillo: 1.15, bucle: false }, o);
      const { L, R, n, sr } = this;
      // eco que va de un lado al otro
      const d = Math.round(this.paso * p.ecoPasos), a = new Float32Array(d), b = new Float32Array(d), eco = this.eco, rev = this.rev, pe0 = p.eco; let h = 0, za = 0, zb = 0;
      const vueltas = p.bucle ? 2 : 1;
      for (let v = 0; v < vueltas; v++) for (let i = 0; i < n; i++) {
        const xa = a[h], xb = b[h]; za += (xb - za) * 0.45; zb += (xa - zb) * 0.45;
        a[h] = eco[i] + za * 0.52; b[h] = zb * 0.9; if (++h >= d) h = 0;
        if (v === vueltas - 1) { L[i] += xa * pe0; R[i] += xb * pe0; if (!p.bucle) rev[i] += (xa + xb) * 0.08; }
      }
      // sala (reverberación tipo Freeverb), de a bloques: cada filtro recorre su bloque de una vez, que es mucho más rápido que saltar entre doce en cada muestra
      const e = sr / 44100, pe = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], pt = [556, 441, 341, 225], B = 512, x = new Float64Array(B), y = new Float64Array(B), z1 = 1 - p.apaga, z2 = p.apaga, sala = p.sala, gr = p.rev * 1.6;
      for (let c = 0; c < 2; c++) {
        const pn = pe.map(q => ({ b: new Float32Array(Math.round((q + c * 23) * e)), i: 0, z: 0 })), pp = pt.map(q => ({ b: new Float32Array(Math.round((q + c * 23) * e)), i: 0 })), sal = c ? R : L; let zh = 0;
        for (let v = 0; v < vueltas; v++) for (let i0 = 0; i0 < n; i0 += B) {
          const m = Math.min(B, n - i0); for (let i = 0; i < m; i++) { x[i] = rev[i0 + i] * 0.028; y[i] = 0; }
          for (const q of pn) { const t = q.b, l = t.length; let z = q.z, j = q.i; for (let i = 0; i < m;) { const hasta = Math.min(m, i + l - j); for (; i < hasta; i++, j++) { const s = t[j]; z = s * z1 + z * z2; t[j] = x[i] + z * sala; y[i] += s; } if (j >= l) j = 0; } q.z = z; q.i = j; }
          for (const q of pp) { const t = q.b, l = t.length; let j = q.i; for (let i = 0; i < m;) { const hasta = Math.min(m, i + l - j); for (; i < hasta; i++, j++) { const s = t[j], w = y[i]; t[j] = w + s * 0.5; y[i] = s - w; } if (j >= l) j = 0; } q.i = j; }
          const suma = v === vueltas - 1; for (let i = 0; i < m; i++) { zh += (y[i] - zh) * 0.035; if (suma) sal[i0 + i] += (y[i] - zh) * gr; } // la sala no ensucia los graves
        }
      }
      // cierre: un poco más de brillo, menos subgrave, saturación suave y nivel parejo
      const ka = 1 - Math.exp(-TAU * 2400 / sr), kb = 1 - Math.exp(-TAU * 38 / sr), br = p.brillo, niv = p.nivel;
      for (const c of [L, R]) { let a = 0, b = 0; for (let i = 0; i < n; i++) { const x = c[i]; a += (x - a) * ka; b += (x - b) * kb; c[i] = x - b * 0.6 + (x - a) * br; } }
      let pico = 0;
      for (const c of [L, R]) for (let i = 0; i < n; i++) { const v = suave(c[i] * niv), m = v < 0 ? -v : v; c[i] = v; if (m > pico) pico = m; }
      const g = 0.93 / Math.max(pico, 0.5);
      for (let i = 0; i < n; i++) { L[i] *= g; R[i] *= g; }
      if (!p.bucle) for (let i = 0; i < Math.min(n, sr * 0.5); i++) { const f = i / (sr * 0.5); L[n - 1 - i] *= f; R[n - 1 - i] *= f; }
      this.rev = this.eco = null;
      return { L, R };
    }
  }

  /* ---------- Instrumentos que comparten los temas ---------- */

  function caja_de_sonidos(sr) {
    const m = new Map();
    return (clave, crear) => { if (!m.has(clave)) m.set(clave, crear(sr)); return m.get(clave); };
  }

  // Acordes en La menor (y vecinos), con sus graves
  const AC = {
    Am9: { raiz: 33, v: [57, 60, 64, 67, 71] }, Fmaj9: { raiz: 29, v: [57, 60, 64, 67] }, G6: { raiz: 31, v: [55, 59, 62, 64] },
    Em9: { raiz: 28, v: [55, 59, 62, 66] }, Cmaj7: { raiz: 36, v: [55, 59, 60, 64] }, D6: { raiz: 38, v: [57, 59, 62, 66] }, Dm9: { raiz: 26, v: [57, 60, 64, 65] },
    Am: { raiz: 33, v: [57, 60, 64] }, F: { raiz: 29, v: [57, 60, 65] }, C: { raiz: 36, v: [55, 60, 64] }, G: { raiz: 31, v: [55, 59, 62] }, E: { raiz: 28, v: [56, 59, 64] },
    A5: { raiz: 33, v: [57, 64, 69] }, Bb: { raiz: 34, v: [58, 62, 65] }, Dm: { raiz: 26, v: [57, 62, 65] }
  };

  /* ---------- Los temas ---------- */

  const TEMAS = [
    { id: 'siesta', nombre: 'Siesta larga', estilo: 'Hip hop', bpm: 88, tono: 'La menor', color: 2, familia: 'hiphop', compases: 56 },
    { id: 'vereda', nombre: 'Vereda caliente', estilo: 'Reguetón', bpm: 94, tono: 'La menor', color: 3, familia: 'regueton', compases: 56 },
    { id: 'patio', nombre: 'Patio de cumbia', estilo: 'Cumbia', bpm: 96, tono: 'La menor', color: 6, familia: 'cumbia', compases: 56 },
    { id: 'micro', nombre: 'Última micro', estilo: 'Perreo', bpm: 98, tono: 'La menor', color: 5, familia: 'regueton', compases: 56 },
    { id: 'domingo', nombre: 'Domingo afuera', estilo: 'Amapiano', bpm: 112, tono: 'La menor', color: 0, familia: 'amapiano', compases: 56 },
    { id: 'terraza', nombre: 'Terraza', estilo: 'House', bpm: 122, tono: 'La menor', color: 1, familia: 'house', compases: 76 },
    { id: 'ventana', nombre: 'Ventana abierta', estilo: 'Deep house', bpm: 124, tono: 'Mi menor', color: 2, familia: 'house', compases: 76 },
    { id: 'doble', nombre: 'Doble giro', estilo: 'Tech house', bpm: 126, tono: 'La menor', color: 0, familia: 'tech', compases: 76 },
    { id: 'maquinas', nombre: 'Sala de máquinas', estilo: 'Techno', bpm: 130, tono: 'La menor', color: 4, familia: 'techno', compases: 76 },
    { id: 'paradero', nombre: 'Paradero vacío', estilo: 'UK garage', bpm: 132, tono: 'La menor', color: 4, familia: 'garage', compases: 76 },
    { id: 'curva', nombre: 'Curva cerrada', estilo: 'Phonk', bpm: 138, tono: 'La menor', color: 3, familia: 'phonk', compases: 76 },
    { id: 'tunel', nombre: 'Salida del túnel', estilo: 'Drum and bass', bpm: 174, tono: 'La menor', color: 1, familia: 'dnb', compases: 128 }
  ];

  const PLAN = { // compás en que parte cada sección
    largo: { intro: 0, intro2: 8, base: 16, quiebre: 32, sube: 40, drop: 44, sale: 60, sale2: 68, fin: 76 },
    corto: { intro: 0, intro2: 4, base: 8, quiebre: 24, sube: 28, drop: 32, sale: 48, sale2: 52, fin: 56 },
    extra: { intro: 0, intro2: 16, base: 32, quiebre: 64, sube: 72, drop: 80, sale: 112, sale2: 120, fin: 128 }
  };
  const planDe = d => d.compases === 56 ? PLAN.corto : d.compases === 128 ? PLAN.extra : PLAN.largo;
  const seccion = (P, c) => c < P.intro2 ? 'intro' : c < P.base ? 'intro2' : c < P.quiebre ? 'base' : c < P.sube ? 'quiebre' : c < P.drop ? 'sube' : c < P.sale ? 'drop' : c < P.sale2 ? 'sale' : 'sale2';

  function transiciones(K, son, P, sr) {
    const comp = 4 * K.pulso / sr;
    K.poner(son('impA', s => impacto(s, { brillo: 0.5, sub: 0.0 })), P.base * 16, 0.32, { rev: 0.3 });
    K.poner(son('impB', s => impacto(s, { brillo: 0.35, sub: 0.75 })), P.quiebre * 16, 0.5, { rev: 0.5 });
    K.poner(subida(sr, comp * (P.drop - P.sube)), P.sube * 16, 0.5, { rev: 0.15 });
    K.poner(son('impC', s => impacto(s, { brillo: 0.75, sub: 0.55 })), P.drop * 16, 0.55, { rev: 0.4 });
    K.poner(subida(sr, comp * 2, { tono: 0 }), (P.base - 2) * 16, 0.2, { rev: 0.1 });
    K.poner(son('impA', s => impacto(s, {})), P.sale * 16, 0.28, { rev: 0.3 });
  }

  function hacerHouse(d, sr) {
    const P = PLAN.largo, K = new Cinta(sr, d.bpm, d.compases, 0), son = caja_de_sonidos(sr), r = azar(d.id.length * 97 + d.bpm);
    const deep = d.id === 'ventana', giro = 0.32;
    const prog = deep ? ['Em9', 'Cmaj7', 'G6', 'D6'] : ['Am9', 'Am9', 'Fmaj9', 'G6'];
    const patAc = deep ? [[0, 3], [6, 2], [11, 3]] : [[3, 1.5], [6, 1.5], [10, 1.2], [13, 1.6]];
    const patBajo = deep ? [[2, 1.6, 0], [5, 1, 0], [7, 1.2, 12], [10, 1.8, 0], [13, 1.2, 7], [15, 0.8, 0]] : [[2, 1.7, 0], [6, 1.7, 0], [9, 0.8, 12], [10, 1.7, 0], [14, 1.2, 7], [15, 0.8, 12]];
    const mel = deep ? [[0, 71], [3, 74], [6, 76], [12, 78], [16, 74], [19, 71], [22, 69], [28, 66], [30, 69]] : [[0, 76], [3, 74], [6, 72], [8, 69], [14, 72], [16, 74], [19, 72], [22, 69], [24, 67], [30, 69]];
    const B = son('b', s => bombo(s, { grave: deep ? 45 : 48, cola: deep ? 0.17 : 0.14 }));
    const CL = son('cl', s => palmas(s, { cola: deep ? 0.07 : 0.095 })), HA = son('ha', s => platillo(s, { dur: 0.32, cola: 0.085 })), HC = son('hc', s => platillo(s, {})), SH = son('sh', s => sonajero(s, {}));
    const CG = [186, 226, 250].map((t, i) => son('cg' + i, s => parche(s, { tono: t }))), RM = son('rm', s => parche(s, { tono: 820, dur: 0.09, cola: 0.014, baja: 0.1, golpe: 0.5 }));
    for (let c = 0; c < P.fin; c++) {
      const sec = seccion(P, c), t0 = c * 16, a = AC[prog[c % 4]], relleno = c % 8 === 7;
      const conB = sec !== 'quiebre' && !(sec === 'sube');
      const fuerte = sec === 'drop' || sec === 'base';
      for (let q = 0; q < 4; q++) if (conB && !(relleno && sec === 'base' && q === 3)) K.poner(B, t0 + q * 4, 0.92);
      if (sec !== 'intro' && sec !== 'quiebre' && sec !== 'sube') for (const q of [4, 12]) K.poner(CL, t0 + q, 0.42, { rev: 0.22 });
      if (conB) for (const q of [2, 6, 10, 14]) K.poner(HA, t0 + q, sec === 'intro' && c < 4 ? 0.14 : 0.25);
      if (sec !== 'quiebre' && !(sec === 'intro' && c < 4)) for (let q = 0; q < 16; q++) { const v = [0.5, 0.35, 0.8, 0.45][q % 4]; K.poner(q % 4 === 2 ? HC : SH, t0 + q + (q & 1 ? giro : 0), v * (sec === 'sube' ? 0.2 : 0.27), { pan: q & 1 ? 0.25 : -0.2 }); }
      if (sec === 'intro2' || fuerte || sec === 'sale') { [[3, 1, 0.5], [6, 0, 0.7], [7, 2, 0.4], [11, 1, 0.55], [14, 0, 0.6]].forEach(([q, k, v]) => K.poner(CG[k], t0 + q + (q & 1 ? giro : 0), v * 0.36, { pan: k * 0.3 - 0.3, rev: 0.18 })); if (c % 2) K.poner(RM, t0 + 9 + giro, 0.2, { pan: 0.4, eco: 0.3 }); }
      if (sec === 'intro2' || fuerte || sec === 'sale') patBajo.forEach(([q, l, m]) => { const nota = a.raiz + m, ab = sec === 'intro2' ? 160 : 620; K.poner(son('bj' + nota + '_' + l + '_' + ab, s => bajo(s, nota, l * K.paso / s, { corte: 210, abre: ab })), t0 + q + (q & 1 ? giro : 0), 0.46, { lateral: 0.55 }); });
      if (fuerte || sec === 'sube' || sec === 'quiebre') {
        const avance = sec === 'quiebre' ? (c - P.quiebre) / 8 : sec === 'sube' ? 1 : 0.55, corte = Math.round((500 + 1500 * avance) / 100) * 100;
        patAc.forEach(([q, l]) => K.poner(son('ac' + prog[c % 4] + corte + '_' + l, s => acorde(s, a.v, l * K.paso / s, { corte, abre: 1400 + 1600 * avance, cae: deep ? 0.25 : 0.1, sale: deep ? 0.2 : 0.08, q: 1.1 })), t0 + q, sec === 'drop' ? 0.34 : 0.3, { rev: deep ? 0.55 : 0.35, eco: 0.3, lateral: conB ? 0.45 : 0 }));
      }
      if (sec === 'quiebre' || sec === 'sube' || (deep && fuerte)) K.poner(son('co' + prog[c % 4], s => acorde(s, a.v.map(x => x - 12).concat(a.v), 16 * K.paso / s, { corte: 620, abre: 0, sube: 0.5, sale: 0.5, desafine: 0.009, q: 0.7 })), t0, fuerte ? 0.16 : 0.3, { rev: 0.5, lateral: conB ? 0.6 : 0 });
      if ((sec === 'drop' || (sec === 'quiebre' && c >= P.quiebre + 4)) && c % 2 === 0) mel.forEach(([q, nota]) => K.poner(son('ml' + nota, s => pulsada(s, nota, 0.2, { razon: 2, indice: 1.1, caeI: 0.07, cola: 0.2 })), t0 + q, 0.2, { rev: 0.4, eco: 0.55 }));
      if (sec === 'sube') { const den = c < P.drop - 2 ? 4 : c < P.drop - 1 ? 2 : 1; for (let q = 0; q < 16; q += den) if (!(c === P.drop - 1 && q >= 12)) K.poner(CL, t0 + q, 0.12 + 0.2 * ((c - P.sube) * 16 + q) / 64, { rev: 0.3 }); }
      if (relleno && fuerte) for (const q of [12, 13, 14.5, 15]) K.poner(CG[(q | 0) % 3], t0 + q, 0.42, { pan: r() - 0.5, rev: 0.3 });
    }
    transiciones(K, son, P, sr);
    return K.cerrar({ nivel: 1.12, rev: 1 });
  }

  function hacerTech(d, sr) {
    const P = PLAN.largo, K = new Cinta(sr, d.bpm, d.compases, 0), son = caja_de_sonidos(sr), giro = 0.22;
    const B = son('b', s => bombo(s, { grave: 50, cola: 0.115, alto: 200, empuje: 2.1 })), CL = son('cl', s => palmas(s, { cola: 0.06, tono: 1500, cuerpo: 0.25 }));
    const HA = son('ha', s => platillo(s, { dur: 0.24, cola: 0.06, corte: 8400 })), HC = son('hc', s => platillo(s, { cola: 0.013 })), SH = son('sh', s => sonajero(s, { tono: 7200 }));
    const T1 = son('t1', s => parche(s, { tono: 128, cola: 0.09 })), T2 = son('t2', s => parche(s, { tono: 172, cola: 0.07 })), MA = son('ma', s => parche(s, { tono: 1150, dur: 0.07, cola: 0.012, golpe: 0.6 }));
    const linea = [[0.02, 0, 0.8], [2, 0, 0.8], [3, 12, 0.7], [5, 0, 0.8], [6, 3, 0.9], [8.02, 0, 0.8], [10, 0, 0.8], [11, 10, 0.7], [13, 12, 0.8], [14, 7, 1.2]];
    const canto = [[0, 69], [1.5, 69], [3, 72], [6, 69], [8, 67], [9.5, 69], [14, 64]];
    for (let c = 0; c < P.fin; c++) {
      const sec = seccion(P, c), t0 = c * 16, relleno = c % 8 === 7, fuerte = sec === 'drop' || sec === 'base', conB = sec !== 'quiebre' && sec !== 'sube';
      const raiz = 33 + (c % 8 >= 6 && fuerte ? 3 : 0);
      for (let q = 0; q < 4; q++) if (conB && !(relleno && fuerte && q >= 2)) K.poner(B, t0 + q * 4, 0.95);
      if (sec !== 'intro' && sec !== 'quiebre') for (const q of [4, 12]) K.poner(CL, t0 + q, sec === 'sube' ? 0.2 : 0.42, { rev: 0.16 });
      if (conB && !(sec === 'intro' && c < 4)) for (const q of [2, 6, 10, 14]) K.poner(HA, t0 + q, 0.25);
      if (sec !== 'quiebre') for (let q = 0; q < 16; q++) K.poner(q % 4 === 0 ? HC : SH, t0 + q + (q & 1 ? giro : 0), [0.3, 0.55, 0.4, 0.7][q % 4] * (sec === 'sube' ? 0.18 : 0.26), { pan: q % 3 * 0.25 - 0.25 });
      if (sec === 'intro2' || fuerte || sec === 'sale') { [[3, T2, 0.4], [7, T1, 0.5], [10, T2, 0.32], [15, T1, 0.38]].forEach(([q, s, v]) => K.poner(s, t0 + q + (q & 1 ? giro : 0), v * 0.55, { pan: s === T1 ? -0.3 : 0.3, rev: 0.15 })); [1, 6, 9, 14].forEach((q, i) => K.poner(MA, t0 + q, 0.15 + 0.03 * i, { pan: 0.45 - i * 0.3, eco: 0.25 })); }
      if (sec === 'intro2' || fuerte || sec === 'sale') linea.forEach(([q, m, l]) => { const nota = raiz + m, ab = sec === 'intro2' ? 140 : sec === 'drop' ? 1250 : 700; K.poner(son('bj' + nota + l + ab, s => bajo(s, nota, l * K.paso / s, { corte: 230, abre: ab, cae: 0.06, q: 2.2, sierra: 0.75, sub: 0.6, empuje: 1.9 })), t0 + q + (q & 1 ? giro : 0), 0.42, { lateral: 0.5 }); });
      if (fuerte || sec === 'quiebre' || sec === 'sube') { const u = sec === 'quiebre' ? (c - P.quiebre) / 8 : sec === 'sube' ? 1 : 0.4, corte = Math.round((420 + 1900 * u) / 100) * 100; (c % 4 === 3 ? [2, 5, 8, 11, 14] : [6, 14]).forEach(q => K.poner(son('st' + corte, s => acorde(s, [57, 60, 64, 67], 1.1 * K.paso / s, { corte, abre: 2400, cae: 0.07, q: 1.8, forma: 1 })), t0 + q, 0.24, { rev: 0.4, eco: 0.6, lateral: conB ? 0.4 : 0 })); }
      if (sec === 'drop' || (sec === 'quiebre' && c >= P.quiebre + 4)) if (c % 2 === 0) canto.forEach(([q, n]) => K.poner(son('cn' + n, s => pulsada(s, n, 0.09, { razon: 1, indice: 2.6, caeI: 0.045, cola: 0.085, aire: 0.5 })), t0 + q, 0.26, { rev: 0.3, eco: 0.4 }));
      if (sec === 'quiebre' || sec === 'sube') K.poner(son('dr', s => acorde(s, [45, 57, 64], 16 * K.paso / s, { corte: 480, abre: 0, sube: 0.4, sale: 0.4, desafine: 0.012, q: 0.9 })), t0, 0.26, { rev: 0.5 });
      if (sec === 'sube') { const den = c < P.drop - 2 ? 2 : 1; for (let q = 0; q < 16; q += den) if (!(c === P.drop - 1 && q >= 12)) K.poner(T2, t0 + q, 0.12 + 0.3 * ((c - P.sube) * 16 + q) / 64, { rev: 0.25 }); }
      if (relleno && fuerte) [8, 10, 11, 12.5, 14, 15].forEach((q, i) => K.poner(i & 1 ? T1 : T2, t0 + q, 0.5, { pan: i * 0.2 - 0.5, rev: 0.2 }));
    }
    transiciones(K, son, P, sr);
    return K.cerrar({ nivel: 1.15, rev: 0.9 });
  }

  function hacerTechno(d, sr) {
    const P = PLAN.largo, K = new Cinta(sr, d.bpm, d.compases, 0), son = caja_de_sonidos(sr);
    const B = son('b', s => bombo(s, { grave: 46, cola: 0.13, alto: 230, empuje: 2.8, golpe: 1.2 })), CL = son('cl', s => palmas(s, { cola: 0.12, tono: 1100 }));
    const HA = son('ha', s => platillo(s, { dur: 0.2, cola: 0.05, metal: 0.75 })), HC = son('hc', s => platillo(s, { cola: 0.012, metal: 0.8 })), RI = son('ri', s => platillo(s, { dur: 0.5, cola: 0.16, corte: 5200, metal: 0.9 }));
    const MA = son('ma', s => parche(s, { tono: 540, dur: 0.12, cola: 0.03, golpe: 0.4 }));
    const pat = [0, 0, 12, 0, 3, 0, 12, 10, 0, 0, 15, 0, 7, 0, 12, 3], acento = [1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1];
    for (let c = 0; c < P.fin; c++) {
      const sec = seccion(P, c), t0 = c * 16, relleno = c % 8 === 7, fuerte = sec === 'drop' || sec === 'base', conB = sec !== 'quiebre' && sec !== 'sube';
      for (let q = 0; q < 4; q++) if (conB && !(relleno && fuerte && q === 3)) K.poner(B, t0 + q * 4, 0.98, { rev: 0.02 });
      if (conB) for (let q = 0; q < 16; q++) if (q % 4) { const nota = 33, v = [0, 0.5, 0.85, 0.7][q % 4]; K.poner(son('rb' + nota, s => bajo(s, nota, 0.8 * K.paso / s, { corte: 95, abre: 120, sierra: 0.5, sub: 0.95, empuje: 1.3 })), t0 + q, 0.4 * v * (sec === 'intro' ? 0.7 : 1), { lateral: 0.45, rev: 0.05 }); }
      if (conB && !(sec === 'intro' && c < 4)) for (const q of [2, 6, 10, 14]) K.poner(HA, t0 + q, 0.3);
      if (sec !== 'intro' && sec !== 'quiebre') for (let q = 0; q < 16; q++) K.poner(HC, t0 + q, [0.5, 0.25, 0.4, 0.3][q % 4] * 0.26, { pan: q % 2 ? 0.2 : -0.2 });
      if (sec === 'drop') for (let q = 0; q < 16; q += 2) K.poner(RI, t0 + q, 0.1, { pan: 0.15 });
      if (fuerte || sec === 'sale' || sec === 'intro2') { for (const q of [4, 12]) K.poner(CL, t0 + q, 0.3, { rev: 0.35 }); [3, 6, 11].forEach((q, i) => K.poner(MA, t0 + q, 0.2, { pan: i * 0.4 - 0.4, eco: 0.5, rev: 0.2 })); }
      if (fuerte || sec === 'quiebre' || sec === 'sube') {
        const u = sec === 'base' ? (c - P.base) / 16 * 0.5 : sec === 'quiebre' ? 0.25 + (c - P.quiebre) / 8 * 0.5 : sec === 'sube' ? 0.75 + (c - P.sube) / 4 * 0.25 : 0.55 + 0.45 * ((c - P.drop) % 8) / 8, corte = Math.round((180 + 900 * u) / 60) * 60;
        pat.forEach((m, q) => { const nota = 45 + m, ab = Math.round((acento[q] ? 2600 : 900) * (0.35 + u) / 100) * 100; if (!(m === 0 && q % 4 === 0)) K.poner(son('ac' + nota + corte + ab, s => acida(s, nota, 0.75 * K.paso / s, { corte, abre: ab, q: 5.5 })), t0 + q, sec === 'quiebre' ? 0.2 : 0.25, { rev: 0.12, eco: 0.22, lateral: conB ? 0.35 : 0 }); });
      }
      if (sec === 'quiebre' || sec === 'sube' || sec === 'drop') { const n = c % 4 < 2 ? 'Am' : c % 4 === 2 ? 'F' : 'E'; K.poner(son('co' + n, s => acorde(s, AC[n].v.concat(AC[n].v.map(x => x - 12)), 16 * K.paso / s, { corte: 700, abre: 0, sube: 0.35, sale: 0.4, desafine: 0.011, q: 0.8 })), t0, sec === 'drop' ? 0.13 : 0.32, { rev: 0.7, lateral: conB ? 0.65 : 0 }); }
      if (sec === 'sube') { const den = c < P.drop - 2 ? 2 : 1; for (let q = 0; q < 16; q += den) if (!(c === P.drop - 1 && q >= 12)) K.poner(CL, t0 + q, 0.08 + 0.2 * ((c - P.sube) * 16 + q) / 64, { rev: 0.3 }); }
    }
    transiciones(K, son, P, sr);
    return K.cerrar({ nivel: 1.18, rev: 1.1, sala: 0.86 });
  }

  function hacerRegueton(d, sr) {
    const P = PLAN.corto, K = new Cinta(sr, d.bpm, d.compases, 0), son = caja_de_sonidos(sr), oscuro = d.id === 'micro';
    const prog = oscuro ? ['Am', 'Am', 'Bb', 'Am'] : ['Am', 'F', 'C', 'G'];
    const B = son('b', s => bombo(s, { grave: 49, cola: 0.13, alto: 150, empuje: 2 })), CA = son('ca', s => caja(s, { tono: oscuro ? 210 : 188 })), CL = son('cl', s => palmas(s, { cola: 0.05, tono: 1700 }));
    const HC = son('hc', s => platillo(s, { cola: 0.02 })), HA = son('ha', s => platillo(s, { dur: 0.22, cola: 0.06 })), GU = son('gu', s => sonajero(s, { dur: 0.13, sube: 0.05, cola: 0.03, tono: 4800 }));
    const TI = [330, 440].map((t, i) => son('ti' + i, s => parche(s, { tono: t, cola: 0.05, dur: 0.18, baja: 0.12 })));
    const mel = oscuro ? [[0, 69], [2, 69], [3, 70], [6, 69], [8, 72], [11, 70], [14, 69], [16, 69], [18, 69], [19, 70], [22, 69], [24, 64], [27, 65], [30, 64]]
      : [[0, 76], [3, 72], [6, 69], [8, 72], [11, 76], [14, 77], [16, 76], [19, 74], [22, 72], [24, 74], [27, 71], [30, 67]];
    for (let c = 0; c < P.fin; c++) {
      const sec = seccion(P, c), t0 = c * 16, a = AC[prog[c % 4]], relleno = c % 8 === 7, fuerte = sec === 'drop' || sec === 'base', conB = sec !== 'quiebre' && sec !== 'sube';
      if (conB) for (let q = 0; q < 16; q += 4) if (!(relleno && fuerte && q === 12)) K.poner(B, t0 + q, 0.9);
      if (sec !== 'quiebre' && !(sec === 'intro' && c < 2)) for (const q of [3, 6, 11, 14]) { K.poner(CA, t0 + q, sec === 'sube' ? 0.22 : q % 8 === 6 ? 0.5 : 0.4, { rev: 0.12 }); if (sec === 'drop') K.poner(CL, t0 + q, 0.16, { rev: 0.1 }); }
      if (sec !== 'intro' && sec !== 'quiebre') for (let q = 0; q < 16; q += 2) K.poner(HC, t0 + q, q % 4 ? 0.2 : 0.12, { pan: 0.2 });
      if (fuerte || sec === 'sale') { for (const q of [2, 10]) K.poner(GU, t0 + q, 0.24, { pan: -0.35 }); K.poner(HA, t0 + 14, 0.14); if (c % 2) [[7, 0], [9, 1], [10, 0], [15, 1]].forEach(([q, k]) => K.poner(TI[k], t0 + q, 0.2, { pan: k ? 0.4 : -0.4, rev: 0.25 })); }
      if (fuerte || sec === 'intro2' || sec === 'sale') { const golpes = oscuro ? [[0, 2.6], [3, 2.6], [6, 1.8], [8, 2.6], [11, 2.6], [14, 1.8]] : [[0, 2.8], [3, 2.8], [6, 1.6], [8, 2.8], [11, 2.8], [14, 1.6]]; golpes.forEach(([q, l]) => { const nota = a.raiz + (a.raiz < 31 ? 12 : 0) - (oscuro ? 0 : 0); K.poner(son('bj' + nota + l, s => bajo(s, nota, l * K.paso / s, { corte: 130, abre: oscuro ? 420 : 220, cae: 0.07, sierra: oscuro ? 0.65 : 0.4, sub: 1, empuje: 1.7, sale: 0.05 })), t0 + q, 0.5, { lateral: 0.35 }); }); }
      if (sec !== 'intro' || c >= 2) if (sec !== 'sale2') { const callado = sec === 'base' && c < P.base + 8 && !oscuro ? 0.6 : 1; K.poner(son('co' + prog[c % 4], s => acorde(s, a.v, 16 * K.paso / s, { corte: oscuro ? 520 : 760, abre: 0, sube: 0.12, sale: 0.3, desafine: 0.008, q: 0.8 })), t0, (fuerte ? 0.17 : 0.24) * callado, { rev: 0.4, lateral: conB ? 0.5 : 0 }); }
      if ((sec === 'intro' || sec === 'drop' || sec === 'quiebre' || sec === 'sube' || (sec === 'base' && c >= P.base + 8)) && c % 2 === 0) mel.forEach(([q, n]) => K.poner(son('ml' + n, s => oscuro ? pulsada(s, n + 12, 0.16, { razon: 1, indice: 0.7, caeI: 0.3, cola: 0.09, aire: 0.7, sube: 0.018, vibra: 0.006 }) : pulsada(s, n, 0.2, { razon: 4, indice: 0.9, caeI: 0.03, cola: 0.19 })), t0 + q, sec === 'intro' ? 0.2 : oscuro ? 0.2 : 0.3, { rev: 0.35, eco: 0.4 }));
      if (sec === 'drop') [4, 12].forEach(q => K.poner(son('st' + prog[c % 4], s => acorde(s, a.v.map(x => x + 12), 0.9 * K.paso / s, { corte: 1500, abre: 2600, cae: 0.06 })), t0 + q + 2, 0.15, { eco: 0.4, rev: 0.3 }));
      if (sec === 'sube') { const den = c < P.drop - 2 ? 4 : c < P.drop - 1 ? 2 : 1; for (let q = 0; q < 16; q += den) if (!(c === P.drop - 1 && q >= 12)) K.poner(CL, t0 + q, 0.14 + 0.22 * ((c - P.sube) * 16 + q) / 64, { rev: 0.25 }); }
      if (relleno && fuerte) [[12, 1], [13, 0], [14, 1], [15, 0]].forEach(([q, k]) => K.poner(TI[k], t0 + q, 0.42, { rev: 0.25 }));
    }
    transiciones(K, son, P, sr);
    return K.cerrar({ nivel: 1.15, rev: 0.9 });
  }

  /* lo que comparten los estilos de batería quebrada */
  const largoDe = (K, sr, l) => l * K.paso / sr;
  function redobleSubida(K, son, P, c, t0) { const den = c < P.drop - 2 ? 4 : c < P.drop - 1 ? 2 : 1; for (let q = 0; q < 16; q += den) if (!(c === P.drop - 1 && q >= 12)) K.poner(son, t0 + q, 0.12 + 0.22 * ((c - P.sube) / (P.drop - P.sube) + q / 64), { rev: 0.25 }); }

  function hacerCumbia(d, sr) {
    const P = planDe(d), K = new Cinta(sr, d.bpm, d.compases, 0), son = caja_de_sonidos(sr), prog = ['Am', 'Am', 'Dm', 'E'];
    const B = son('b', s => bombo(s, { grave: 52, cola: 0.12, alto: 130, empuje: 1.8 })), CA = son('ca', s => caja(s, { tono: 230, cola: 0.055 })), CC = son('cc', s => cencerro(s, 79, { dur: 0.2, cola: 0.045 })), HC = son('hc', s => platillo(s, {})), CL = son('cl', s => palmas(s, { cola: 0.06 }));
    const GL = son('gl', s => guiro(s, 0.2)), GC = son('gc', s => guiro(s, 0.06, { dientes: 120 })), CG = [196, 262, 330].map((t, i) => son('cg' + i, s => parche(s, { tono: t, cola: 0.09 })));
    const m1 = [[0, 76, 1.6], [2, 77, 0.9], [3, 76, 2.6], [6, 74, 1.6], [8, 72, 2.6], [11, 71, 2.6], [14, 69, 1.8], [16, 72, 1.6], [18, 74, 0.9], [19, 76, 2.6], [22, 72, 1.6], [24, 69, 5]], m2 = [[0, 77, 1.6], [2, 81, 0.9], [3, 77, 2.6], [6, 74, 1.6], [8, 77, 2.6], [11, 76, 2.6], [14, 74, 1.8], [16, 76, 1.6], [18, 74, 0.9], [19, 71, 2.6], [22, 68, 1.6], [24, 71, 2.6], [27, 74, 2], [30, 71, 1.6]];
    for (let c = 0; c < P.fin; c++) {
      const sec = seccion(P, c), t0 = c * 16, n = prog[c % 4], a = AC[n], relleno = c % 8 === 7, fuerte = sec === 'drop' || sec === 'base', conB = sec !== 'quiebre' && sec !== 'sube';
      if (conB) for (const q of sec === 'drop' ? [0, 4, 8, 12] : [0, 8]) K.poner(B, t0 + q, q % 8 ? 0.62 : 0.88);
      for (let q = 0; q < 16; q += 4) { K.poner(GL, t0 + q, 0.3, { pan: 0.25 }); K.poner(GC, t0 + q + 2, 0.24, { pan: 0.25 }); K.poner(GC, t0 + q + 3, 0.2, { pan: 0.25 }); }
      if (!(sec === 'intro' && c < 2) && sec !== 'quiebre') for (let q = 0; q < 16; q += 4) K.poner(CC, t0 + q, q % 8 ? 0.12 : 0.18, { pan: -0.35 });
      if (sec !== 'intro' && conB) { for (const q of [4, 12]) K.poner(CA, t0 + q, 0.26, { rev: 0.14 }); [[4, 2, 0.4], [6, 0, 0.6], [7, 0, 0.5], [12, 2, 0.4], [14, 1, 0.6], [15, 0, 0.55]].forEach(([q, k, v]) => K.poner(CG[k], t0 + q, v * 0.5, { pan: k * 0.25 - 0.2, rev: 0.16 })); }
      if (fuerte) for (let q = 2; q < 16; q += 4) K.poner(HC, t0 + q, 0.16, { pan: -0.2 });
      if (fuerte || sec === 'intro2' || sec === 'sale') { const g = a.raiz + (a.raiz < 31 ? 12 : 0); [[0, 5.4, 0], [8, 3.3, 7], [12, 3.3, c % 2 ? 12 : 7]].forEach(([q, l, m]) => { const nota = g + m - (g + m > 45 ? 12 : 0); K.poner(son('bj' + nota + l, s => bajo(s, nota, largoDe(K, s, l), { corte: 230, abre: 420, cae: 0.12, sub: 0.85, sierra: 0.45 })), t0 + q, 0.52); }); }
      if (sec !== 'intro' || c >= 2) for (let q = 2; q < 16; q += 4) K.poner(son('ch' + n, s => acorde(s, a.v, largoDe(K, s, 1.1), { corte: 1300, abre: 1500, cae: 0.07, forma: 1, sale: 0.05 })), t0 + q, sec === 'quiebre' ? 0.26 : 0.2, { pan: -0.15, rev: 0.22 });
      if ((sec === 'intro' && c < 2) || sec === 'quiebre' || sec === 'sube' || sec === 'drop' || (sec === 'base' && c >= P.base + 8)) if (c % 2 === 0) (c % 4 ? m2 : m1).forEach(([q, nota, l]) => K.poner(son('ac' + nota + l, s => acorde(s, [nota, nota - 12], largoDe(K, s, l), { corte: 1500, abre: 1300, cae: 0.2, forma: 1, desafine: 0.007, sube: 0.012, sale: 0.06, ancho: 0.4 })), t0 + q, sec === 'drop' ? 0.25 : 0.22, { rev: 0.3, eco: 0.22 }));
      if (sec === 'sube') redobleSubida(K, CA, P, c, t0);
      if (relleno && fuerte) [[10, 2], [11, 2], [12, 1], [13, 1], [14, 0], [15, 0]].forEach(([q, k]) => K.poner(CG[k], t0 + q, 0.5, { rev: 0.25, pan: k * 0.3 - 0.3 }));
    }
    transiciones(K, son, P, sr); return K.cerrar({ nivel: 1.4, rev: 0.8 });
  }

  function hacerHipHop(d, sr) {
    const P = planDe(d), K = new Cinta(sr, d.bpm, d.compases, 0), son = caja_de_sonidos(sr), prog = ['Dm9', 'G6', 'Cmaj7', 'Am9'], giro = 0.42;
    const B = son('b', s => bombo(s, { grave: 50, cola: 0.12, alto: 110, golpe: 0.6, empuje: 2.2 })), CA = son('ca', s => caja(s, { tono: 178, cola: 0.085, brillo: 1900 })), CL = son('cl', s => palmas(s, { cola: 0.05, tono: 1000 })), HC = son('hc', s => platillo(s, { cola: 0.024, corte: 6200, metal: 0.3 })), HA = son('ha', s => platillo(s, { dur: 0.26, cola: 0.07, corte: 6000, metal: 0.3 }));
    const mel = [[0, 76], [3, 74], [4, 72], [10, 69], [14, 72], [16, 71], [22, 67], [24, 69], [30, 64]], polvo = crujido(sr, 4 * 4 * K.pulso / sr);
    for (let c = 0; c < P.fin; c++) {
      const sec = seccion(P, c), t0 = c * 16, n = prog[c % 4], a = AC[n], relleno = c % 8 === 7, fuerte = sec === 'drop' || sec === 'base', conB = sec !== 'quiebre' && sec !== 'sube';
      if (c % 4 === 0) K.poner(polvo, t0, 0.14);
      if (conB) (c % 2 ? [0, 7, 10, 13] : [0, 7, 10]).forEach(q => K.poner(B, t0 + q + (q & 1 ? giro : 0), q ? 0.78 : 0.92));
      if (sec !== 'quiebre' && !(sec === 'intro' && c < 2)) for (const q of [4, 12]) { K.poner(CA, t0 + q + 0.12, sec === 'sube' ? 0.24 : 0.5, { rev: 0.12 }); if (sec === 'drop') K.poner(CL, t0 + q + 0.12, 0.2, { rev: 0.2 }); }
      if (sec !== 'quiebre') for (let q = 0; q < 16; q++) if (q % 2 === 0 || q === 7 || q === 15) K.poner(q === 14 && c % 2 ? HA : HC, t0 + q + (q & 1 ? giro : 0), [0.3, 0.16, 0.22, 0.2][q % 4], { pan: 0.18 });
      [[0, 5.5], [6 + giro, 1.4], [10, 4]].forEach(([q, l], i) => { if (sec === 'intro' && i) return; K.poner(son('te' + n + l, s => teclado(s, a.v, largoDe(K, s, l), { cola: 1.1, sale: 0.2 })), t0 + q, i ? 0.3 : 0.4, { rev: 0.3, eco: 0.12 }); });
      if (fuerte || sec === 'intro2' || sec === 'sale') { const g = a.raiz + (a.raiz < 31 ? 12 : 0); [[0, 2.6, 0], [3, 1.2, 0], [7 + giro, 2, 0], [10, 2.2, 7], [14, 1.5, 12]].forEach(([q, l, m]) => { const nota = g + m > 46 ? g + m - 12 : g + m; K.poner(son('bj' + nota + l, s => bajo(s, nota, largoDe(K, s, l), { corte: 170, abre: 260, cae: 0.1, sub: 1, sierra: 0.3, empuje: 1.3 })), t0 + q, 0.52); }); }
      if ((sec === 'drop' || sec === 'quiebre' || (sec === 'base' && c >= P.base + 8)) && c % 2 === 0) mel.forEach(([q, nota]) => K.poner(son('ml' + nota, s => pulsada(s, nota, 0.35, { razon: 1, indice: 0.8, caeI: 0.3, cola: 0.16, aire: 0.5, sube: 0.03, vibra: 0.006 })), t0 + q, 0.2, { rev: 0.45, eco: 0.4, pan: -0.2 }));
      if (sec === 'quiebre' || sec === 'sube') K.poner(son('co' + n, s => acorde(s, a.v.map(x => x - 12), largoDe(K, s, 16), { corte: 520, abre: 0, sube: 0.4, sale: 0.4, desafine: 0.01, q: 0.7 })), t0, 0.22, { rev: 0.5 });
      if (sec === 'sube') redobleSubida(K, CL, P, c, t0);
      if (relleno && fuerte) [12, 13 + giro, 14, 15 + giro].forEach((q, i) => K.poner(CA, t0 + q, 0.18 + i * 0.07, { rev: 0.15 }));
    }
    transiciones(K, son, P, sr); return K.cerrar({ nivel: 1.36, rev: 0.9 });
  }

  function hacerAmapiano(d, sr) {
    const P = planDe(d), K = new Cinta(sr, d.bpm, d.compases, 0), son = caja_de_sonidos(sr), prog = ['Dm9', 'Am9', 'Fmaj9', 'Em9'], giro = 0.16;
    const B = son('b', s => bombo(s, { grave: 47, cola: 0.13, golpe: 0.5, alto: 120 })), SH = son('sh', s => sonajero(s, { tono: 7000, dur: 0.1, sube: 0.024 })), HC = son('hc', s => platillo(s, { cola: 0.015 })), HA = son('ha', s => platillo(s, { dur: 0.26, cola: 0.07 })), RM = son('rm', s => parche(s, { tono: 880, dur: 0.09, cola: 0.013, golpe: 0.55 })), CA = son('ca', s => caja(s, { tono: 240, cola: 0.05, ruido: 0.6 })), CL = son('cl', s => palmas(s, { cola: 0.07 }));
    const CG = [180, 232, 300].map((t, i) => son('cg' + i, s => parche(s, { tono: t, cola: 0.085 }))), tronco = [[[0, 0, 1.6], [3, 0, 1.2], [6, 12, 1.4], [7, 0, 1.2], [10, 7, 1.4], [11, 0, 2.4], [14, 12, 1.4]], [[0, 0, 1.6], [3, 12, 1.2], [5, 0, 1], [6, 7, 1.4], [9, 0, 1.6], [11, 12, 1], [12, 10, 1], [13, 7, 1.2], [15, 0, 0.9]]];
    const mel = [[2, 81], [5, 79], [8, 76], [14, 74], [18, 76], [21, 72], [24, 69]];
    for (let c = 0; c < P.fin; c++) {
      const sec = seccion(P, c), t0 = c * 16, n = prog[c % 4], a = AC[n], relleno = c % 8 === 7, fuerte = sec === 'drop' || sec === 'base', conB = sec !== 'quiebre' && sec !== 'sube';
      if (conB) for (let q = 0; q < 16; q += 4) K.poner(B, t0 + q, sec === 'intro' ? 0.55 : 0.7);
      for (let q = 0; q < 16; q++) K.poner(SH, t0 + q + (q & 1 ? giro : 0), [0.55, 0.3, 0.9, 0.4][q % 4] * (sec === 'quiebre' ? 0.2 : 0.3), { pan: q & 1 ? 0.3 : -0.25 });
      if (sec !== 'intro' && sec !== 'quiebre') { for (const q of [2, 6, 10, 14]) K.poner(HA, t0 + q, 0.13); [3, 6, 11, 14].forEach(q => K.poner(RM, t0 + q, 0.2, { pan: -0.4, rev: 0.12 })); if (conB) for (const q of [4, 12]) K.poner(CA, t0 + q, 0.2, { rev: 0.2 }); }
      if (fuerte || sec === 'sale' || sec === 'intro2') [[1, 1, 0.4], [4, 2, 0.35], [7, 0, 0.6], [9, 1, 0.45], [12, 2, 0.35], [15, 0, 0.6]].forEach(([q, k, v]) => K.poner(CG[k], t0 + q + (q & 1 ? giro : 0), v * 0.42, { pan: 0.35 - k * 0.3, rev: 0.18 }));
      if (fuerte || (sec === 'sale' && c < P.sale2)) { const g = a.raiz + (a.raiz < 33 ? 12 : 0); tronco[c % 2].forEach(([q, m, l], i) => { const nota = g + m > 52 ? g + m - 12 : g + m; K.poner(son('lo' + nota + l, s => ocho(s, nota, largoDe(K, s, l), { cae: 0.022, salto: 1.1, empuje: 2.6, cola: 0.2, sucio: 0.12 })), t0 + q + (q & 1 ? giro : 0), i % 3 ? 0.44 : 0.54, { rev: 0.06 }); }); }
      else if (sec === 'intro2') K.poner(son('bs' + a.raiz, s => bajo(s, a.raiz + (a.raiz < 31 ? 12 : 0), largoDe(K, s, 14), { corte: 140, abre: 60, sub: 1, sierra: 0.2 })), t0, 0.36);
      [[0, 7], [7, 2], [10, 5]].forEach(([q, l], i) => { if (sec === 'intro' && (c < 2 || i)) return; K.poner(son('te' + n + l, s => teclado(s, a.v, largoDe(K, s, l), { cola: 1.4, sale: 0.25, brillo: 0.06 })), t0 + q + (q & 1 ? giro : 0), fuerte ? 0.24 : 0.32, { rev: 0.42, eco: 0.16, lateral: conB ? 0.25 : 0 }); });
      if ((sec === 'drop' || sec === 'quiebre' || (sec === 'base' && c >= P.base + 8)) && c % 2 === 0) mel.forEach(([q, nota]) => K.poner(son('ml' + nota, s => pulsada(s, nota, 0.4, { razon: 1, indice: 0.6, caeI: 0.4, cola: 0.14, aire: 0.6, sube: 0.03, vibra: 0.008 })), t0 + q, 0.19, { rev: 0.5, eco: 0.5 }));
      if (sec === 'sube') redobleSubida(K, CL, P, c, t0);
      if (relleno && fuerte) [[12, 2], [13, 1], [14, 1], [15, 0]].forEach(([q, k]) => K.poner(CG[k], t0 + q, 0.5, { rev: 0.3 }));
    }
    transiciones(K, son, P, sr); return K.cerrar({ nivel: 1.42, rev: 1 });
  }

  function hacerGarage(d, sr) {
    const P = planDe(d), K = new Cinta(sr, d.bpm, d.compases, 0), son = caja_de_sonidos(sr), prog = ['Fmaj9', 'Em9', 'Am9', 'Am9'], giro = 0.38;
    const B = son('b', s => bombo(s, { grave: 51, cola: 0.11, alto: 160, empuje: 2 })), CA = son('ca', s => caja(s, { tono: 205, cola: 0.06, brillo: 3200 })), CL = son('cl', s => palmas(s, { cola: 0.06, tono: 1600 })), HC = son('hc', s => platillo(s, { cola: 0.012 })), HA = son('ha', s => platillo(s, { dur: 0.22, cola: 0.055 })), SH = son('sh', s => sonajero(s, {})), RM = son('rm', s => parche(s, { tono: 960, dur: 0.08, cola: 0.012, golpe: 0.6 }));
    const linea = [[0, 0, 1.6], [3, 12, 0.8], [6, 0, 1.4], [10, 0, 1.6], [13, 7, 0.8], [15, 12, 0.7]], canto = [[0, 76], [3, 76], [5, 79], [8, 76], [11, 74], [14, 72], [19, 74], [22, 71], [24, 72], [27, 69]];
    for (let c = 0; c < P.fin; c++) {
      const sec = seccion(P, c), t0 = c * 16, n = prog[c % 4], a = AC[n], relleno = c % 8 === 7, fuerte = sec === 'drop' || sec === 'base', conB = sec !== 'quiebre' && sec !== 'sube', w = q => t0 + q + (q & 1 ? giro : 0);
      if (conB) (sec === 'intro' && c < 4 ? [0, 8] : c % 2 ? [0, 7, 10] : [0, 10]).forEach(q => K.poner(B, w(q), 0.92));
      if (sec !== 'quiebre' && !(sec === 'intro' && c < 4)) for (const q of [4, 12]) { K.poner(CA, t0 + q, sec === 'sube' ? 0.2 : 0.42, { rev: 0.14 }); if (fuerte) K.poner(CL, t0 + q, 0.24, { rev: 0.18 }); }
      if (sec !== 'quiebre') for (let q = 0; q < 16; q++) if (q % 4) K.poner(q % 4 === 2 ? HA : q % 2 ? HC : SH, w(q), q % 4 === 2 ? 0.19 : 0.24, { pan: q & 1 ? 0.25 : -0.2 });
      if (fuerte || sec === 'sale') [[1, 0.2], [6, 0.24], [9, 0.18], [14, 0.22]].forEach(([q, v], i) => K.poner(RM, w(q), v, { pan: i % 2 ? 0.45 : -0.45, eco: 0.2 }));
      if (fuerte || sec === 'intro2' || sec === 'sale') { const g = a.raiz + (a.raiz < 31 ? 12 : 0); linea.forEach(([q, m, l]) => { const nota = g + m > 50 ? g + m - 12 : g + m; K.poner(son('bj' + nota + l + sec[0], s => bajo(s, nota, largoDe(K, s, l), { corte: 260, abre: sec === 'intro2' ? 200 : 900, cae: 0.05, q: 1.8, sub: 0.9, sierra: 0.5, empuje: 1.8 })), w(q), 0.48); }); }
      if (!(sec === 'intro' && c < 4)) [[0, 2.4], [6, 1.2], [11, 1.6]].forEach(([q, l]) => K.poner(son('te' + n + l, s => teclado(s, a.v, largoDe(K, s, l), { cola: 0.5, indice: 1.5, brillo: 0.16 })), w(q), fuerte ? 0.34 : 0.3, { rev: 0.35, eco: 0.3 }));
      if ((sec === 'drop' || (sec === 'quiebre' && c >= P.quiebre + 2) || sec === 'sube' || (sec === 'base' && c >= P.base + 8)) && c % 2 === 0) canto.forEach(([q, nota]) => K.poner(son('cn' + nota, s => pulsada(s, nota, 0.1, { razon: 1, indice: 1.9, caeI: 0.05, cola: 0.09, aire: 0.7, vibra: 0 })), w(q), 0.24, { rev: 0.4, eco: 0.45 }));
      if (sec === 'quiebre' || sec === 'sube') K.poner(son('co' + n, s => acorde(s, a.v.concat(a.v.map(x => x - 12)), largoDe(K, s, 16), { corte: 700, abre: 0, sube: 0.3, sale: 0.3, desafine: 0.01, q: 0.7 })), t0, 0.26, { rev: 0.55 });
      if (sec === 'sube') redobleSubida(K, CA, P, c, t0);
      if (relleno && fuerte) [12, 13, 14, 15].forEach((q, i) => K.poner(CA, w(q), 0.16 + i * 0.07, { rev: 0.2, pan: i * 0.2 - 0.3 }));
    }
    transiciones(K, son, P, sr); return K.cerrar({ nivel: 1.48, rev: 0.95 });
  }

  function hacerPhonk(d, sr) {
    const P = planDe(d), K = new Cinta(sr, d.bpm, d.compases, 0), son = caja_de_sonidos(sr), raices = [33, 33, 29, 31];
    const B = son('b', s => bombo(s, { grave: 48, cola: 0.14, alto: 210, empuje: 3.4, golpe: 1.2 })), CL = son('cl', s => palmas(s, { cola: 0.09, tono: 1250, cuerpo: 0.3 })), HC = son('hc', s => platillo(s, { cola: 0.012, metal: 0.7 })), HA = son('ha', s => platillo(s, { dur: 0.3, cola: 0.08, metal: 0.7 })), T1 = son('t1', s => parche(s, { tono: 118, cola: 0.12, dur: 0.36 }));
    const mel = [[0, 69], [3, 69], [6, 72], [8, 69], [11, 76], [14, 74], [16, 72], [19, 72], [22, 69], [24, 67], [27, 69], [30, 64]], mel2 = [[0, 81], [3, 81], [6, 79], [8, 76], [11, 74], [14, 76], [16, 74], [19, 72], [22, 74], [24, 69], [28, 72], [30, 67]];
    for (let c = 0; c < P.fin; c++) {
      const sec = seccion(P, c), t0 = c * 16, g = raices[c % 4], relleno = c % 8 === 7, fuerte = sec === 'drop' || sec === 'base', conB = sec !== 'quiebre' && sec !== 'sube';
      if (conB) (sec === 'intro' ? [0, 8] : [0, 6, 8, 14]).forEach(q => { if (!(relleno && fuerte && q > 8)) K.poner(B, t0 + q, q % 8 ? 0.72 : 0.95); });
      if (sec !== 'intro' && sec !== 'quiebre') for (const q of [4, 12]) K.poner(CL, t0 + q, sec === 'sube' ? 0.22 : 0.46, { rev: 0.2 });
      if (sec !== 'quiebre') for (let q = 0; q < 16; q++) K.poner(HC, t0 + q, [0.3, 0.14, 0.26, 0.16][q % 4], { pan: q % 2 ? 0.2 : -0.15 });
      if (fuerte) { K.poner(HA, t0 + 2, 0.16); K.poner(HA, t0 + 10, 0.16); if (c % 4 === 3) [13, 13.5, 14, 14.5, 15, 15.5].forEach((q, i) => K.poner(HC, t0 + q, 0.12 + i * 0.03, { pan: 0.3 })); }
      if (fuerte || sec === 'intro2' || sec === 'sale') [[0, 2.8, 0], [3, 2.6, 0], [6, 1.7, 0], [8, 2.8, 0], [11, 2.6, c % 2 ? 3 : 0], [14, 1.7, 0]].forEach(([q, l, m]) => K.poner(son('oc' + (g + m) + l + (fuerte ? 'f' : ''), s => ocho(s, g + m, largoDe(K, s, l), { cae: 0.016, salto: 1.4, empuje: 2.6, cola: 0.4, sucio: fuerte ? 0.42 : 0.15 })), t0 + q, 0.46));
      if ((sec === 'intro' || fuerte || sec === 'quiebre' || sec === 'sube' || (sec === 'sale' && c < P.sale2)) && c % 2 === 0) { const suave = sec === 'intro' || sec === 'quiebre'; (sec === 'drop' && c % 8 >= 4 ? mel2 : mel).forEach(([q, nota]) => K.poner(son('ce' + nota + (suave ? 's' : ''), s => cencerro(s, nota, { cola: suave ? 0.2 : 0.14, empuje: suave ? 1 : 2.1 })), t0 + q, suave ? 0.2 : 0.27, { rev: suave ? 0.5 : 0.25, eco: suave ? 0.5 : 0.28 })); }
      if (sec !== 'intro2' && sec !== 'sale2') { const n = ['Am', 'Am', 'F', 'G'][c % 4]; K.poner(son('co' + n, s => acorde(s, AC[n].v.map(x => x - 12), largoDe(K, s, 16), { corte: 560, abre: 0, sube: 0.2, sale: 0.3, desafine: 0.013, q: 0.9 })), t0, fuerte ? 0.13 : 0.24, { rev: 0.6, lateral: conB ? 0.5 : 0 }); }
      if (sec === 'sube') redobleSubida(K, CL, P, c, t0);
      if (relleno && fuerte) [8, 10, 12, 13, 14, 15].forEach((q, i) => K.poner(T1, t0 + q, 0.4 + i * 0.05, { pan: i * 0.16 - 0.4, rev: 0.2 }));
    }
    transiciones(K, son, P, sr); return K.cerrar({ nivel: 1, rev: 0.95 });
  }

  function hacerDnb(d, sr) {
    const P = planDe(d), K = new Cinta(sr, d.bpm, d.compases, 0), son = caja_de_sonidos(sr), prog = ['Am9', 'Am9', 'Fmaj9', 'Fmaj9', 'Dm9', 'Dm9', 'Em9', 'Em9'];
    const B = son('b', s => bombo(s, { dur: 0.3, grave: 54, cola: 0.075, alto: 220, empuje: 2.4 })), CA = son('ca', s => caja(s, { tono: 208, cola: 0.075, brillo: 3600, ruido: 0.9 })), CF = son('cf', s => caja(s, { tono: 230, cola: 0.03, dur: 0.12 })), HC = son('hc', s => platillo(s, { cola: 0.014 })), HA = son('ha', s => platillo(s, { dur: 0.2, cola: 0.05 })), RI = son('ri', s => platillo(s, { dur: 0.5, cola: 0.15, corte: 5400, metal: 0.8 })), SH = son('sh', s => sonajero(s, { dur: 0.07, sube: 0.012 }));
    const canto = [[0, 76], [6, 79], [12, 76], [16, 74], [22, 72], [28, 69], [32, 72], [38, 74], [44, 76], [48, 71], [56, 67]];
    for (let c = 0; c < P.fin; c++) {
      const sec = seccion(P, c), t0 = c * 16, n = prog[c % 8], a = AC[n], relleno = c % 8 === 7, fuerte = sec === 'drop' || sec === 'base', conB = sec !== 'quiebre' && sec !== 'sube', lleno = conB && !(sec === 'intro' && c < 8);
      if (lleno) { (c % 4 === 3 ? [0, 7, 10] : [0, 10]).forEach(q => K.poner(B, t0 + q, 0.95)); for (const q of [4, 12]) K.poner(CA, t0 + q, 0.56, { rev: 0.1 }); }
      if (fuerte) (c % 2 ? [[7, 0.2], [9, 0.24], [15, 0.2]] : [[6, 0.14], [9, 0.22], [14, 0.16]]).forEach(([q, v]) => K.poner(CF, t0 + q, v, { rev: 0.1, pan: 0.15 }));
      if (sec !== 'quiebre') for (let q = 0; q < 16; q += 2) K.poner(q % 4 ? HA : HC, t0 + q, (q % 4 ? 0.17 : 0.24) * (sec === 'intro' ? 0.8 : 1), { pan: q % 4 ? 0.2 : -0.15 });
      if (fuerte) for (let q = 1; q < 16; q += 2) K.poner(SH, t0 + q, 0.16, { pan: -0.3 }); if (sec === 'drop') for (let q = 0; q < 16; q += 4) K.poner(RI, t0 + q, 0.1, { pan: 0.25 });
      if (fuerte || sec === 'sale' || sec === 'intro2') { const g = a.raiz + (a.raiz < 28 ? 12 : 0); (c % 2 ? [[0, 5.5], [6, 3.5], [10, 5.5]] : [[0, 9.5], [10, 5.5]]).forEach(([q, l], i) => { const nota = i === 2 || (c % 2 && i === 1) ? g + (i === 1 ? 7 : 0) : g, lim = nota > 45 ? nota - 12 : nota; K.poner(son('sb' + lim + l, s => bajo(s, lim, largoDe(K, s, l), { corte: 90, abre: 30, sub: 1, sierra: 0.2, empuje: 1.2 })), t0 + q, 0.46); if (fuerte) K.poner(son('re' + lim + l + sec[0], s => acorde(s, [lim + 12], largoDe(K, s, l), { corte: sec === 'drop' ? 520 : 340, abre: sec === 'drop' ? 900 : 300, cae: 0.3, desafine: 0.016, q: 1.5, sube: 0.01, sale: 0.04, ancho: 0.7 })), t0 + q, 0.3); }); }
      if (c % 2 === 0 && !(sec === 'intro' && c < 4)) K.poner(son('co' + n, s => acorde(s, a.v.concat(a.v.map(x => x - 12)), largoDe(K, s, 32), { corte: 820, abre: 0, sube: 0.4, sale: 0.5, desafine: 0.009, q: 0.7 })), t0, fuerte ? 0.15 : 0.28, { rev: 0.6 });
      if (sec !== 'intro2' && c % 2 === 0) [[0, 3], [6, 2], [14, 3], [22, 3]].forEach(([q, l]) => K.poner(son('te' + n + l, s => teclado(s, a.v, largoDe(K, s, l), { cola: 0.6, indice: 1.2 })), t0 + q, fuerte ? 0.17 : 0.26, { rev: 0.5, eco: 0.4 }));
      if ((sec === 'drop' || (sec === 'quiebre' && c >= P.quiebre + 4) || sec === 'sube' || (sec === 'base' && c >= P.base + 16)) && c % 4 === 0) canto.forEach(([q, nota]) => K.poner(son('cn' + nota, s => pulsada(s, nota, 0.3, { razon: 2, indice: 1, caeI: 0.1, cola: 0.26 })), t0 + q, 0.2, { rev: 0.5, eco: 0.5 }));
      if (sec === 'sube') redobleSubida(K, CA, P, c, t0);
      if (relleno && fuerte) [10, 11, 13, 14, 15].forEach((q, i) => K.poner(CA, t0 + q, 0.2 + i * 0.07, { rev: 0.15, pan: i * 0.15 - 0.3 }));
    }
    transiciones(K, son, P, sr); return K.cerrar({ nivel: 1.2, rev: 0.95 });
  }

  function generar(id, sr) {
    const d = TEMAS.find(t => t.id === id), f = { house: hacerHouse, tech: hacerTech, techno: hacerTechno, regueton: hacerRegueton, cumbia: hacerCumbia, hiphop: hacerHipHop, amapiano: hacerAmapiano, garage: hacerGarage, phonk: hacerPhonk, dnb: hacerDnb }[d.familia];
    const son = f(d, sr), P = planDe(d);
    const marcas = [['Intro', P.intro], ['Quiebre', P.quiebre], ['Drop', P.drop], ['Salida', P.sale]].map(([nombre, c]) => ({ nombre, pulso: c * 4 }));
    return { L: son.L, R: son.R, bpm: d.bpm, inicio: 0, marcas };
  }

  /* ---------- Mesa de pads: 16 bucles y 16 golpes que siempre calzan ---------- */

  const BUCLES = { bpm: 124, columnas: ['Batería', 'Bajo', 'Acordes', 'Melodía'] };

  function generarPads(sr, tempo) { // tempo: para volver a hacer los mismos bucles más lentos o más rápidos, sin que cambien de tono
    const bpm = tempo || BUCLES.bpm, bucles = [], son = caja_de_sonidos(sr), giro = 0.25;
    const prog = ['Am9', 'Am9', 'Fmaj9', 'G6'];
    const B = son('b', s => bombo(s, {})), CL = son('cl', s => palmas(s, {})), HA = son('ha', s => platillo(s, { dur: 0.3, cola: 0.08 })), HC = son('hc', s => platillo(s, {})), SH = son('sh', s => sonajero(s, {})), CA = son('ca', s => caja(s, {}));
    const CG = [186, 226, 250].map((t, i) => son('cg' + i, s => parche(s, { tono: t })));
    const cinta = (compases, fn, nivel, rev) => { const K = new Cinta(sr, bpm, compases, 0); for (let c = 0; c < compases; c++) fn(K, c, c * 16); const s = K.cerrar({ nivel, rev: rev == null ? 0.8 : rev, bucle: true }); return { L: s.L, R: s.R, pulsos: compases * 4 }; };
    const hats = (K, t, v) => { for (let q = 0; q < 16; q++) K.poner(q % 4 === 2 ? HC : SH, t + q + (q & 1 ? giro : 0), [0.5, 0.35, 0.8, 0.45][q % 4] * v, { pan: q & 1 ? 0.25 : -0.2 }); };
    // columna 1: batería
    bucles.push(cinta(2, (K, c, t) => { for (let q = 0; q < 16; q += 4) K.poner(B, t + q, 0.95); for (const q of [2, 6, 10, 14]) K.poner(HA, t + q, 0.24); }, 1));
    bucles.push(cinta(2, (K, c, t) => { for (let q = 0; q < 16; q += 4) K.poner(B, t + q, 0.95); for (const q of [4, 12]) K.poner(CL, t + q, 0.45, { rev: 0.2 }); for (const q of [2, 6, 10, 14]) K.poner(HA, t + q, 0.22); hats(K, t, 0.26); }, 1.05));
    bucles.push(cinta(2, (K, c, t) => { for (let q = 0; q < 16; q += 4) K.poner(B, t + q, 0.92); [3, 6, 11, 14].forEach(q => K.poner(CA, t + q, 0.42, { rev: 0.12 })); for (let q = 0; q < 16; q += 2) K.poner(HC, t + q, 0.18); [[7, 0], [10, 1], [15, 2]].forEach(([q, k]) => K.poner(CG[k], t + q, 0.3, { rev: 0.2 })); }, 1.05));
    bucles.push(cinta(2, (K, c, t) => { [0, 7, 10].forEach(q => K.poner(B, t + q, 0.95)); [4, 12].forEach(q => K.poner(CL, t + q, 0.5, { rev: 0.3 })); if (c) K.poner(CL, t + 15, 0.3); hats(K, t, 0.3); }, 1.05));
    // columna 2: bajo
    const lineas = [[[2, 1.7, 0], [6, 1.7, 0], [10, 1.7, 0], [14, 1.7, 0]], [[2, 1.7, 0], [5, 0.8, 0], [7, 0.9, 12], [10, 1.7, 0], [13, 0.9, 7], [15, 0.8, 12]], [[0, 2.8, 0], [3, 2.8, 0], [6, 1.6, 0], [8, 2.8, 0], [11, 2.8, 0], [14, 1.6, 0]], [[1, 0.7, 0], [2, 0.7, 0], [3, 0.7, 12], [5, 0.7, 0], [6, 0.7, 12], [7, 0.7, 0], [9, 0.7, 0], [10, 0.7, 0], [11, 0.7, 10], [13, 0.7, 12], [14, 0.7, 0], [15, 0.7, 7]]];
    lineas.forEach((lin, i) => bucles.push(cinta(4, (K, c, t) => { const a = AC[prog[c]]; lin.forEach(([q, l, m]) => K.poner(son('bj' + i + (a.raiz + m) + l, s => bajo(s, a.raiz + m, l * K.paso / s, { corte: [200, 220, 130, 260][i], abre: [500, 700, 220, 1300][i], q: i === 3 ? 2.4 : 1.3, sub: i === 2 ? 1 : 0.7 })), t + q + (q & 1 ? giro : 0), 0.55, { lateral: 0.4 })); }, 1, 0.2)));
    // columna 3: acordes
    bucles.push(cinta(4, (K, c, t) => [[3, 1.5], [6, 1.5], [10, 1.2], [13, 1.6]].forEach(([q, l]) => K.poner(son('a1' + prog[c] + l, s => acorde(s, AC[prog[c]].v, l * K.paso / s, { corte: 1100, abre: 2400, cae: 0.1 })), t + q, 0.5, { rev: 0.4, eco: 0.3 })), 0.9));
    bucles.push(cinta(4, (K, c, t) => K.poner(son('a2' + prog[c], s => acorde(s, AC[prog[c]].v.concat(AC[prog[c]].v.map(x => x - 12)), 16 * K.paso / s, { corte: 800, abre: 0, sube: 0.3, sale: 0.35, desafine: 0.01, q: 0.7 })), t, 0.5, { rev: 0.6, lateral: 0.6 }), 0.9));
    bucles.push(cinta(4, (K, c, t) => [0, 2, 4, 6, 8, 10, 12, 14].forEach((q, i) => K.poner(son('a3' + prog[c] + i % 4, s => pulsada(s, AC[prog[c]].v[i % AC[prog[c]].v.length] + 12, 0.12, { razon: 2, indice: 0.8, cola: 0.14 })), t + q, 0.34, { eco: 0.6, rev: 0.3, pan: i % 2 ? 0.4 : -0.4 })), 0.9));
    bucles.push(cinta(4, (K, c, t) => [0, 4, 7, 10].forEach(q => K.poner(son('a4' + prog[c], s => acorde(s, AC[prog[c]].v, 1.4 * K.paso / s, { corte: 700, abre: 3600, cae: 0.16, sale: 0.25, forma: 1 })), t + q, 0.42, { rev: 0.5, lateral: 0.3 })), 0.9));
    // columna 4: melodía
    const mels = [[[0, 76], [3, 74], [6, 72], [8, 69], [14, 72], [16, 74], [19, 72], [22, 69], [24, 67], [30, 69]], [[0, 69], [2, 72], [4, 76], [6, 72], [8, 79], [10, 76], [12, 72], [14, 76], [16, 69], [18, 72], [20, 76], [22, 81], [24, 79], [26, 76], [28, 74], [30, 72]], [[0, 81], [6, 79], [8, 76], [16, 77], [22, 76], [24, 72]], [[0, 57], [1, 57], [2, 69], [3, 57], [4, 60], [6, 69], [7, 67], [8, 57], [10, 72], [11, 57], [12, 64], [14, 69], [15, 60]]];
    bucles.push(cinta(4, (K, c, t) => { if (c % 2 === 0) mels[0].forEach(([q, n]) => K.poner(son('m1' + n, s => pulsada(s, n, 0.2, { razon: 4, indice: 0.9, caeI: 0.03, cola: 0.2 })), t + q, 0.5, { rev: 0.35, eco: 0.5 })); }, 0.95));
    bucles.push(cinta(4, (K, c, t) => { if (c % 2 === 0) mels[1].forEach(([q, n], i) => K.poner(son('m2' + n, s => pulsada(s, n, 0.1, { razon: 2, indice: 1.4, cola: 0.11 })), t + q, 0.4, { rev: 0.25, eco: 0.35, pan: i % 2 ? 0.35 : -0.35 })); }, 0.95));
    bucles.push(cinta(4, (K, c, t) => { if (c % 2 === 0) mels[2].forEach(([q, n], i) => { const l = ((mels[2][i + 1] || [32])[0] - q) * 0.9; K.poner(son('m3' + n + l, s => pulsada(s, n, l * K.paso / s, { razon: 1, indice: 0.6, caeI: 0.4, cola: 0.12, aire: 0.6, sube: 0.03, vibra: 0.007 })), t + q, 0.4, { rev: 0.5, eco: 0.35 }); }); }, 0.95));
    bucles.push(cinta(2, (K, c, t) => mels[3].forEach(([q, n], i) => K.poner(son('m4' + n + (i % 3), s => acida(s, n - 12, 0.75 * K.paso / s, { corte: 380, abre: i % 3 ? 900 : 2600, q: 5.5 })), t + q, 0.5, { eco: 0.25, rev: 0.12 })), 0.95));

    const golpes = [
      ['Bombo', bombo(sr, {})], ['Caja', caja(sr, {})], ['Palmas', palmas(sr, {})], ['Platillo', platillo(sr, { dur: 0.3, cola: 0.08 })],
      ['Tom', parche(sr, { tono: 120, cola: 0.13, dur: 0.4 })], ['Conga', parche(sr, { tono: 226 })], ['Madera', parche(sr, { tono: 1100, dur: 0.09, cola: 0.014, golpe: 0.6 })], ['Shaker', sonajero(sr, {})],
      ['Acorde 1', acorde(sr, AC.Am9.v, 0.22, { corte: 1300, abre: 2600, sale: 0.3 })], ['Acorde 2', acorde(sr, AC.Fmaj9.v, 0.22, { corte: 1300, abre: 2600, sale: 0.3 })], ['Campana', pulsada(sr, 81, 0.4, { razon: 3.51, indice: 2, caeI: 0.3, cola: 0.45 })], ['Flauta', pulsada(sr, 76, 0.35, { razon: 1, indice: 0.6, caeI: 0.4, cola: 0.12, aire: 0.6, sube: 0.03, vibra: 0.008 })],
      ['Sirena', sirena(sr)], ['Bocina', bocina(sr)], ['Subida', subida(sr, 60 / bpm * 8)], ['Impacto', impacto(sr, {})]
    ].map(([nombre, s], i) => ({ nombre, L: s[0].slice(), R: s[1].slice(), g: [0.95, 0.6, 0.6, 0.45, 0.8, 0.6, 0.5, 0.6, 0.65, 0.65, 0.45, 0.5, 0.45, 0.55, 0.7, 0.8][i] }));
    return { bpm, bucles, golpes };
  }

  const HECHO = 1; // súbelo si cambia cómo suena algún tema: así se vuelven a hacer los que quedaron guardados
  raiz.Temas = { TEMAS, BUCLES, HECHO, generar, generarPads, hacer: { bombo, palmas, caja, platillo, sonajero, parche, ocho, cencerro, guiro, crujido, subida, impacto, sirena, bocina, Filtro, azar } }; // hacer: los golpes sueltos, para el estudio
})(typeof self !== 'undefined' ? self : globalThis);
