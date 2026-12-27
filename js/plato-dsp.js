/* plato-dsp.js: lo que suena dentro de cada plato.
   Corre en el hilo de audio (AudioWorklet). Si el navegador no lo permite,
   motor.js usa estas mismas clases en el hilo principal. */
(function (g) {
  'use strict';

  // Los dos platos viven en el mismo lugar, así uno puede seguir el ritmo del otro.
  const PLATOS = g.__platos || (g.__platos = new Map());
  const mod = (a, b) => ((a % b) + b) % b;
  const entre = (x, a, b) => x < a ? a : x > b ? b : x;

  class PlatoDSP {
    constructor(id, sr, avisar) {
      this.id = id; this.sr = sr; this.avisar = avisar || (() => {});
      this.L = this.R = null; this.n = 0;
      this.pos = 0; this.vel = 0; this.tempo = 1; this.tempoSync = 1; this.girando = false;
      this.cue = 0; this.bpm = 120; this.ini = 0; this.pulso = sr / 2;
      this.sync = true; this.lider = null; this.cuantizar = true; this.previa = false;
      this.mano = false; this.obj = 0; this.empuje = 0;
      this.sube = 0.012; this.baja = 0.06;
      this.bucle = null; this.redoble = null; this.rev = false; this.freno = false; this.fantasma = null;
      this.corte = 0; this.gc = 1; this.amp = 0;
      this.idos = []; this.entra = null; // lo que se está yendo y lo que está entrando, en cada salto
      this.tono = true; this.golpes = null; this.gp = null; this.gv = null; this.gh = 0; this.gs = 0; // ver "mantener el tono"
      this.gan = 1; /* cada canción entra con el mismo volumen */ this.pico = 0; this.cuenta = 0; this.marco = -1; this.posIni = 0; this.vueltas = 0;
      PLATOS.set(id, this);
    }

    /* ---------- órdenes que llegan desde la mesa ---------- */
    orden(m) {
      switch (m.o) {
        case 'cargar':
          this.L = m.L; this.R = m.R; this.n = m.L.length; this.rejilla(m.bpm, m.ini);
          this.girando = this.previa = this.mano = false; this.lider = null; this.vel = 0; this.pos = this.cue = m.cue || 0;
          this.golpes = m.golpes || null; this.gan = m.gan || 1; this.gp = this.gv = this.entra = null; this.idos = [];
          this.bucle = this.redoble = this.fantasma = null; this.rev = this.freno = false; this.tempo = m.tempo || 1; this.soltarSeguidores(); break;
        case 'tocar': if (this.previa) this.previa = false; else this.tocar(); break;
        case 'pausar': this.pausar(); break;
        case 'alternar': if (this.previa) this.previa = false; else if (this.girando) this.pausar(); else this.tocar(); break;
        case 'cue': m.v ? this.cueAbajo() : this.cueArriba(); break;
        case 'tempo': this.tempo = m.v; if (this.lider) { this.lider = null; } break;
        case 'sync': this.sync = m.v; if (!m.v) { if (this.lider) this.tempo = this.tempoSync; this.lider = null; } else if (this.girando) this.seguir(true); break;
        case 'cuantizar': this.cuantizar = m.v; break;
        case 'rejilla': this.rejilla(m.bpm, m.ini); break;
        case 'ir': this.saltar(entre(m.v, 0, Math.max(0, this.n - 1))); break;
        case 'entrar': this.entrar(m); break;
        case 'hot': this.hot(m.v); break;
        case 'salto': this.saltar(this.pos + m.v * this.pulso); break;
        case 'bucle': this.fijarBucle(m.v); break;
        case 'escala': if (this.bucle) { const l = entre((this.bucle.b - this.bucle.a) * m.v, this.pulso / 8, this.pulso * 64); this.bucle.b = this.bucle.a + l; if (this.pos >= this.bucle.b) this.saltar(this.bucle.a + mod(this.pos - this.bucle.a, l)); } break;
        case 'redoble': this.fijarRedoble(m.v); break;
        case 'reversa': this.desliz(m.v || this.redoble || this.freno, () => { this.rev = !!m.v; }); break;
        case 'freno': this.desliz(m.v || this.redoble || this.rev, () => { this.freno = !!m.v; }); break;
        case 'corte': this.corte = m.v; break;
        case 'tono': this.tono = m.v; break;
        case 'mano': this.tomar(m.v); break;
        case 'giro': this.obj += m.v; break;
        case 'empuje': this.empuje = m.v; break;
        case 'inercia': this.sube = m.sube; this.baja = m.baja; break;
      }
    }

    rejilla(bpm, ini) { this.bpm = bpm || 120; this.ini = ini || 0; this.pulso = this.sr * 60 / this.bpm; }
    fase(p) { return ((p === undefined ? this.pos : p) - this.ini) / this.pulso; }
    tempoActual() { return this.lider ? this.tempoSync : this.tempo; }
    otro() { for (const p of PLATOS.values()) if (p !== this && p.girando && p.L) return p; return null; }
    soltarSeguidores() { for (const p of PLATOS.values()) if (p.lider === this.id) { p.tempo = p.tempoSync; p.lider = null; } }

    /* razón entre los dos tempos, doblando o partiendo a la mitad si hace falta */
    razon(l) {
      let r = l.bpm * l.tempoActual() / this.bpm, k = 1;
      while (r > 1.42) { r /= 2; k /= 2; } while (r < 0.705) { r *= 2; k *= 2; }
      return Math.abs(Math.log2(r)) < 0.245 ? { r, k } : null; // hasta ±18 %
    }

    seguir(ajustar) {
      const l = this.otro(); if (!l || l.lider === this.id) return false;
      const z = this.razon(l); if (!z) { this.avisar({ tipo: 'lejos', id: this.id, a: l.bpm * l.tempoActual(), b: this.bpm }); return false; }
      this.lider = l.id; this.tempoSync = z.r; if (ajustar && this.cuantizar) this.pegar(); return true;
    }

    tocar() {
      if (!this.L) return;
      if (this.pos >= this.n - 2) this.pos = 0;
      this.lider = null;
      if (this.sync && this.seguir(false) && this.cuantizar) {
        // El primer golpe cae justo en el próximo compás del otro tema.
        const l = PLATOS.get(this.lider), z = this.razon(l), d = mod(l.fase() * z.k - this.fase(), 4);
        this.pos += (d <= 0.45 ? d : d - 4) * this.pulso;
      }
      this.girando = true; if (this.sube < 0.05) this.vel = this.tempoActual();
    }

    pausar() { this.girando = this.previa = false; this.lider = null; this.soltarSeguidores(); }

    /* La mezcla automática pide que el pulso m.b de este tema caiga justo cuando el otro llega a su pulso m.a. Se calcula aquí, con el lugar
       exacto de los dos, así que da lo mismo si la orden llega un poco antes o un poco tarde. junto: además queda siguiéndole el ritmo */
    entrar(m) {
      if (!this.L) return; const l = m.a === undefined ? null : this.otro(), z = l && m.junto ? this.razon(l) : null; this.previa = this.rev = this.freno = false; this.lider = null; this.bucle = this.redoble = this.fantasma = null; let p = m.p !== undefined ? m.p : this.ini + m.b * this.pulso; this.tempo = 1;
      if (z) { this.lider = l.id; this.tempoSync = z.r; p += (l.fase() - m.a) * z.k * this.pulso; } else if (l && l.vel > 0.05) p -= (m.a - l.fase()) * l.pulso / l.vel;
      const lento = this.sube >= 0.05; if (lento) p += this.tempoActual() * this.sube * this.sr / 2; /* el vinilo demora en tomar velocidad */ this.saltar(p); this.girando = true; if (!lento) this.vel = this.tempoActual();
    }

    cueAbajo() {
      if (this.girando) { this.pausar(); this.vel = 0; this.saltar(this.cue); }
      else if (Math.abs(this.pos - this.cue) < this.sr * 0.03) { this.previa = true; this.tocar(); }
      else { this.cue = this.cuantizar ? Math.max(0, this.ini + Math.round(this.fase()) * this.pulso) : this.pos; this.saltar(this.cue); this.avisar({ tipo: 'cue', id: this.id, v: this.cue }); }
    }
    cueArriba() { if (this.previa) { this.pausar(); this.vel = 0; this.saltar(this.cue); } }

    hot(p) {
      if (this.girando && this.cuantizar) { let f = mod(this.fase() - this.fase(p), 1); if (f >= 0.5) f -= 1; this.bucle = null; this.saltar(p + f * this.pulso); }
      else { this.saltar(p); if (!this.girando) this.tocar(); }
    }

    /* pega la fase al pulso más cercano del líder */
    pegar() {
      const l = this.lider && PLATOS.get(this.lider); if (!l) return; const z = this.razon(l); if (!z) return;
      let e = mod(l.fase() * z.k - this.fase(), 1); if (e >= 0.5) e -= 1; this.saltar(this.pos + e * this.pulso);
    }

    fijarBucle(p) {
      if (!p) { this.bucle = null; return; }
      const k = this.cuantizar ? this.ini + Math.floor(this.fase() + 0.02) * this.pulso : this.pos;
      this.bucle = { a: k, b: k + p * this.pulso };
    }

    desliz(activo, cambio) {
      if (activo && this.fantasma === null) this.fantasma = this.pos;
      cambio();
      if (!activo && this.fantasma !== null) { const f = this.fantasma; this.fantasma = null; if (this.girando) { this.vel = this.tempoActual(); this.saltar(f); } }
    }
    fijarRedoble(p) {
      this.desliz(p || this.rev || this.freno, () => {
        if (!p) { this.redoble = null; return; }
        const base = this.fantasma === null ? this.pos : this.fantasma, a = this.ini + Math.floor(this.fase(base) / p + 0.05) * p * this.pulso;
        this.redoble = { a, b: a + p * this.pulso };
      });
    }

    tomar(v) {
      if (v === this.mano) return; this.mano = v;
      if (v) { this.obj = this.pos; }
      else if (this.girando && this.lider && this.cuantizar) { this.vel = this.tempoSync; this.pegar(); }
    }

    /* salto sin chasquido: lo que sonaba se va en unas milésimas mientras entra lo nuevo. suave: cuando los dos se parecen mucho */
    dejar(suave) {
      const n = Math.round(this.sr * 0.005), e = this.entra, u = e ? e.i / e.n : 1, g = e && !e.suave ? Math.sin(u * Math.PI / 2) : u, fijo = this.gp !== null;
      this.idos.push({ pos: fijo ? this.gp : this.pos, vel: fijo ? 1 : this.vel, i: 0, n, g: this.amp * g, suave }); if (this.idos.length > 4) this.idos.shift(); this.entra = { i: 0, n, suave };
    }
    saltar(p) { this.dejar(false); this.pos = p; this.obj = p; if (this.gp !== null) this.afirmar(p); }

    /* ---------- mantener el tono ----------
       Leer la canción más rápido o más lento también le cambia el tono, y dos temas sincronizados quedaban desafinados entre sí.
       Aquí la aguja (gp) lee siempre a velocidad normal, y cada tanto salta un poco hasta alcanzar el lugar donde debería ir (pos).
       El salto cae donde la onda se parece, para que no se note, y los golpes se respetan: cada uno suena una sola vez y en su lugar
       exacto. Es lo mismo que hace estirar.js con los pads, pero mientras suena. Al hacer scratch, frenar o ir en reversa, el tono sí cambia. */
    afirmar(p) { this.gp = Math.round(p); this.gv = null; this.gh = p - 1; this.gs = this.sr * 0.05; }
    golpeTras(p) { const l = this.golpes; if (!l) return Infinity; let i = 0, j = l.length; while (i < j) { const m = (i + j) >> 1; if (l[m] > p) j = m; else i = m + 1; } return i < l.length ? l[i] : Infinity; }
    guiar(N, r) {
      const sr = this.sr, S = sr * 0.05, K = Math.round(sr * 0.013), O = Math.round(sr * 0.011), Of = Math.round(sr * 0.004), G = Math.round(sr * 0.005), pos = this.pos; if (pos < 2) { this.gp = Math.round(pos); this.gh = pos - 1; return; } // todavía no empieza
      let T = this.golpeTras(this.gh); while (T <= pos) { this.gh = T; T = this.golpeTras(T); } const falta = (T - pos) / r; this.gs -= N;
      if (Math.min(falta, T - this.gp - sr * 0.001) <= Of + N) { const q = Math.round(T - falta); if (q !== this.gp) { this.gv = { p: this.gp, i: 0, n: Of }; this.gp = q; } this.gh = T; this.gs = S; return; } // viene un golpe: la unión termina justo antes. Si la aguja va adelantada se hace un poco más temprano, o el golpe se alcanzaría a oír dos veces
      if (this.gs > 0 || this.gv || falta < Of + S * 0.4) return; this.gs = S;
      const meta = Math.round(pos), libre = T === Infinity ? Infinity : T - G - (falta <= S * 1.4 ? falta : S); if (Math.abs(this.gp - meta) < K * 0.8 && this.gp <= libre) return; // todavía va bien: mejor no cortar
      const a0 = Math.max(2, meta - K), a1 = Math.min(meta + K, Math.floor(libre), this.n - O - 4), q = a1 < a0 ? Math.max(2, a1) : this.parecido(a0, a1, meta, O, K);
      this.gv = { p: this.gp, i: 0, n: Math.max(24, Math.floor(Math.min(O, T - G - this.gp))) }; this.gp = q;
    }
    /* de todos los lugares entre a0 y a1, el que mejor sigue a lo que está sonando */
    parecido(a0, a1, meta, O, K) {
      const L = this.L, R = this.R, P = 3, m = Math.floor(O / P), n = a1 - a0 + O + 2, u = this.bu && this.bu.length >= m ? this.bu : (this.bu = new Float32Array(m + 8)), v = this.bv && this.bv.length >= n ? this.bv : (this.bv = new Float32Array(n + 64)); let x = 0;
      for (let i = 0; i < m; i++) { const q = entre(this.gp + i * P, 0, this.n - 1), a = L[q] + R[q]; u[i] = a; x += a * a; } for (let i = 0; i < n; i++) v[i] = L[a0 + i] + R[a0 + i];
      const nota = d => { let s = 0, y = 0; for (let i = 0, o = d - a0; i < m; i++, o += P) { const b = v[o]; s += u[i] * b; y += b * b; } return s / Math.sqrt(x * y + 1e-9) - 0.15 * Math.abs(d - meta) / K; };
      let mejor = -9, donde = meta; for (let d = a0; d <= a1; d += 6) { const w = nota(d); if (w > mejor) { mejor = w; donde = d; } } const c = donde; for (let d = Math.max(a0, c - 5); d <= Math.min(a1, c + 5); d++) { const w = nota(d); if (w > mejor) { mejor = w; donde = d; } } return donde;
    }

    leer(c, p) {
      const i = Math.floor(p); if (i < 1 || i > this.n - 3) return 0;
      const f = p - i, a = c[i - 1], b = c[i], d = c[i + 1], e = c[i + 2];
      const c1 = 0.5 * (d - a), c2 = a - 2.5 * b + 2 * d - 0.5 * e, c3 = 0.5 * (e - a) + 1.5 * (b - d);
      return ((c3 * f + c2) * f + c1) * f + b;
    }

    /* Los platos se calculan uno después del otro: si el líder ya avanzó en este bloque,
       hay que comparar con el lugar donde estaba al empezar. */
    faseInicial(marco) { return this.fase(this.marco === marco ? this.posIni : this.pos); }

    procesar(sL, sR, N) {
      const marco = this.marco = g.currentFrame !== undefined ? g.currentFrame : ++this.vueltas; this.posIni = this.pos;
      if (!this.L) { sL.fill(0); sR.fill(0); this.reportar(N); return; }
      const sr = this.sr; let motor = 0;
      if (this.girando) {
        motor = this.tempo;
        const l = this.lider && PLATOS.get(this.lider);
        if (l && l.girando && l.L) {
          const z = this.razon(l);
          if (z) { this.tempoSync = z.r; let e = mod(l.faseInicial(marco) * z.k - this.fase(this.fantasma === null ? this.pos : this.fantasma), 1); if (e >= 0.5) e -= 1; motor = z.r * (1 + (l.mano || l.fantasma !== null ? 0 : entre(e * 0.4, -0.04, 0.04))); }
          else { this.tempo = this.tempoSync; this.lider = null; motor = this.tempo; }
        }
        motor *= 1 + this.empuje;
      }
      let meta = motor; if (this.rev) meta = -motor; if (this.freno) meta = 0;
      const w = 62 / sr, w2 = w * w, paso = this.freno ? 1 / (0.75 * sr) : 1 / ((meta > this.vel ? this.sube : this.baja) * sr);
      const bucle = this.redoble || this.bucle, kc = 1 - Math.exp(-1 / (0.0015 * sr));
      let pico = this.pico; const gan = this.gan, L = this.L, R = this.R, fin = this.n - 3;
      const fijo = this.tono && this.girando && !this.mano && !this.rev && !this.freno && Math.abs(this.vel - motor) < 0.012 && Math.abs(motor - 1) > (this.gp === null ? 0.0015 : 0.0003); // si va a su velocidad original no hay nada que corregir
      if (fijo !== (this.gp !== null)) { this.dejar(true); if (fijo) this.afirmar(this.pos); else this.gp = this.gv = null; } if (fijo) this.guiar(N, this.vel);
      for (let i = 0; i < N; i++) {
        if (this.mano) { this.vel = entre(this.vel + w2 * (this.obj - this.pos) - 2 * w * this.vel, -18, 18); }
        else if (this.vel !== meta) { const d = meta - this.vel; this.vel = Math.abs(d) <= paso ? meta : this.vel + (d > 0 ? paso : -paso); if (this.rev && !this.freno) this.vel = meta; }
        const g0 = Math.min(1, Math.abs(this.vel) * 3.2); this.amp += (g0 - this.amp) * 0.02;
        let l = 0, r = 0;
        if (this.gp !== null) {
          const p = this.gp++, v = this.gv; if (p > 0 && p < fin) { l = L[p]; r = R[p]; }
          if (v) { const w = (v.i + 0.5) / v.n, q = v.p++, si = q > 0 && q < fin; l = l * w + (si ? L[q] : 0) * (1 - w); r = r * w + (si ? R[q] : 0) * (1 - w); if (++v.i >= v.n) this.gv = null; } l *= this.amp; r *= this.amp;
        } else if (this.amp > 1e-4) { l = this.leer(L, this.pos) * this.amp; r = this.leer(R, this.pos) * this.amp; }
        if (this.entra) {
          const e = this.entra, u = e.i / e.n, a = e.suave ? u : Math.sin(u * Math.PI / 2); l *= a; r *= a; if (++e.i >= e.n) this.entra = null;
          for (const c of this.idos) { const u = c.i / c.n, b = (c.suave ? 1 - u : Math.cos(u * Math.PI / 2)) * c.g; l += this.leer(L, c.pos) * b; r += this.leer(R, c.pos) * b; c.pos += c.vel; c.i++; } while (this.idos.length && this.idos[0].i >= this.idos[0].n) this.idos.shift();
        }
        if (this.corte > 0) { const f = mod((this.pos - this.ini) / this.pulso, 0.5); this.gc += ((f < 0.25 ? 1 : 1 - this.corte) - this.gc) * kc; l *= this.gc; r *= this.gc; }
        else if (this.gc < 0.9999) { this.gc += (1 - this.gc) * kc; l *= this.gc; r *= this.gc; }
        l *= gan; r *= gan; sL[i] = l; sR[i] = r; const m = l < 0 ? -l : l; if (m > pico) pico = m;
        this.pos += this.vel; if (this.fantasma !== null) this.fantasma += motor;
        if (bucle && !this.mano && this.vel > 0 && this.pos >= bucle.b && this.pos - this.vel < bucle.b + 1) { const p = this.pos - (bucle.b - bucle.a); this.saltar(p < bucle.a ? bucle.a : p); }
      }
      this.pico = pico;
      if (this.pos >= this.n && !this.mano) { this.pausar(); this.vel = 0; this.pos = this.n - 1; this.avisar({ tipo: 'fin', id: this.id }); }
      if (this.pos < -this.pulso * 8) this.pos = -this.pulso * 8;
      if (this.obj < -this.pulso * 2) this.obj = -this.pulso * 2; if (this.obj > this.n) this.obj = this.n;
      this.reportar(N);
    }

    reportar(N) {
      this.cuenta += N; if (this.cuenta < this.sr / 75) return; this.cuenta = 0;
      this.avisar({ tipo: 'estado', id: this.id, pos: this.pos, vel: this.vel, girando: this.girando, previa: this.previa, sigue: !!this.lider, tempo: this.tempoActual(), pico: this.pico, bucle: this.bucle && [this.bucle.a, this.bucle.b], t: g.currentTime || 0 });
      this.pico = 0;
    }
  }

  /* ---------- Mesa de pads: 16 bucles, 16 golpes y 16 cortes de tus canciones ----------
     Todo va amarrado al mismo pulso. Cada sonido puede tener dos versiones: la original y una hecha para el
     tempo de ahora. Se usa la más cercana, así seguir el ritmo casi no cambia el tono. */
  const LISTO = 0.22; // si el toque llegó hasta este poco después del pulso, entra al tiro en vez de esperar el siguiente
  class RejillaDSP {
    constructor(sr, avisar) {
      this.sr = sr; this.avisar = avisar || (() => {}); this.juegos = []; this.juego = 0; this.viejo = null; this.xj = 0; this.golpes = []; this.base = this.bpm = 124;
      this.activo = [-1, -1, -1, -1]; this.espera = [null, null, null, null]; this.gan = new Float32Array(16); this.voces = []; this.colaGolpes = [];
      this.cortes = new Array(16).fill(null); this.cuantizar = true; this.beat = 0; this.corre = false; this.cuenta = 0; this.pico = 0;
    }
    orden(m) {
      switch (m.o) {
        case 'cargar': this.juegos = [{ bpm: m.bpm, bucles: m.bucles }]; this.juego = 0; this.golpes = m.golpes; this.base = m.bpm; if (!this.corre && !this.guia()) this.bpm = m.bpm; break;
        case 'juego': if (this.juego === 1) { this.viejo = this.juegos[1]; this.xj = 1; } this.juegos[1] = { bpm: m.bpm, bucles: m.bucles }; break; // los mismos bucles, hechos en otro tempo
        case 'bucle': { const c = m.v >> 2, f = m.v; if (!this.corre && !this.guia()) { this.partir(this.base); this.activo[c] = f; break; } this.espera[c] = this.activo[c] === f && this.espera[c] === null ? -1 : f; break; }
        case 'golpe': this.golpe(m.v); break;
        case 'corte': this.ponerCorte(m); break;
        case 'tocar': this.tocar(m.v); break;
        case 'cuantizar': this.cuantizar = m.v; break;
        case 'parar': this.espera = [null, null, null, null]; this.activo = [-1, -1, -1, -1]; this.colaGolpes = []; for (const c of this.cortes) if (c) { c.on = false; c.espera = null; } break;
        case 'bpm': this.bpm = m.v; break;
      }
    }
    partir(bpm) { this.bpm = bpm; this.beat = 0; this.corre = true; } // el primero que suena pone el tempo
    guia() { for (const p of PLATOS.values()) if (p.girando && p.L && !p.lider) return p; for (const p of PLATOS.values()) if (p.girando && p.L) return p; return null; }
    lanzar() { for (let c = 0; c < 4; c++) if (this.espera[c] !== null) { this.activo[c] = this.espera[c]; this.espera[c] = null; } }
    golpe(i) {
      if (!this.golpes[i]) return;
      if (!this.corre && !this.guia()) { this.voces.push({ s: this.golpes[i], i: 0 }); return; }
      const f = mod(this.beat, 0.25); // si llegó apenas tarde suena al tiro; si no, espera la próxima semicorchea
      if (f < 0.125) this.voces.push({ s: this.golpes[i], i: 0 }); else this.colaGolpes.push({ s: this.golpes[i], b: this.beat - f + 0.25 });
    }

    /* ---------- cortes ---------- */
    ponerCorte(m) {
      const c = this.cortes[m.v]; if (!m.L) { if (c) { c.on = false; c.espera = null; c.fuera = true; } return; } // se va apagando y recién ahí se borra
      const v = { L: m.L, R: m.R, bpm: m.bpm, pulsos: m.pulsos };
      if (m.cual && c) { if (c.k === 1 && c.on) this.despedir(c, false); c.v[1] = v; return; }
      const n = this.cortes[m.v] = { v: [v], k: 0, g: m.g, bucle: m.bucle, desde: m.desde || 0, libre: !!m.libre, pos: 0, on: false, gan: 0, ancla: 0, espera: null, ida: null, x: 0 };
      if (c && c.gan > 0 && (c.libre || n.libre)) { n.ida = this.resto(c); if (c.on && c.bucle && n.bucle) this.tocar(m.v); }
      else if (c && c.gan > 0) { n.ida = { v: c.v[c.k], ancla: c.ancla, w: c.gan, encima: true, vuelve: c.bucle }; if (c.on && c.bucle && n.bucle) this.entrar(n, this.beat); } // si lo cambias mientras suena, el loop nuevo toma su lugar
    }
    /* una canción a 88 también calza con una a 176: se cuenta el doble de pulsos */
    doble(v) { const z = Math.log2(this.bpm / v.bpm); return z > 0.5 ? 2 : z < -0.5 ? 0.5 : 1; }
    lejos(v) { return Math.abs(Math.log2(this.bpm / v.bpm / this.doble(v))); }
    largo(c) { const v = c.v[c.k]; return v.pulsos * this.doble(v); }
    tocar(i) {
      const c = this.cortes[i]; if (!c || c.fuera) return; if (c.libre) { this.tocarLibre(c); return; } const P = this.largo(c);
      if (!this.corre && !this.guia()) { this.partir(c.v[0].bpm); c.k = 0; this.beat = c.bucle ? mod(c.desde, 4) : 0; this.entrar(c, this.beat); return; }
      if (c.espera) { if (c.bucle || !c.espera.si) { c.espera = null; return; } } // arrepentirse antes de que entre
      const f = mod(this.beat, 1), b = this.beat - f, si = !(c.bucle && c.on);
      if (!this.cuantizar) { si ? this.entrar(c, this.beat) : (c.on = false); return; }
      if (!c.bucle && P <= 1) { const q = mod(this.beat, 0.25); if (q < 0.125) this.entrar(c, this.beat); else c.espera = { b: this.beat - q + 0.25, si: true }; return; } // los cortitos responden como un golpe
      if (f < LISTO) si ? this.entrar(c, b) : (c.on = false); else c.espera = { b: b + 1, si };
    }
    entrar(c, b) {
      if (c.on && c.gan > 0.01) this.despedir(c, true); const P = this.largo(c); c.on = true; c.espera = null;
      if (!c.bucle) { c.ancla = b; c.gan = 1; } // una vez: parte desde el principio
      else if (this.cuantizar) { const t = P >= 4 ? 4 : Math.max(P, 0.25), f = mod(c.desde * P / c.v[0].pulsos, t); c.ancla = Math.floor((b - f) / t + 1e-6) * t + f; } else c.ancla = b; // en loop: cada pulso del pedazo cae en el mismo lugar del compás que tenía en su canción
    }
    /* un sonido tuyo que no sigue el ritmo: suena al tiro, a su velocidad, y no mueve el tempo de nadie */
    tocarLibre(c) { if (c.bucle && c.on) { c.on = false; return; } if (c.gan > 0.01) c.ida = this.resto(c); c.on = true; c.pos = 0; c.gan = c.bucle ? 0 : 1; }
    resto(c) { return c.libre ? { v: c.v[0], pos: c.pos, w: c.gan, libre: true, vuelve: c.bucle } : { v: c.v[c.k], ancla: c.ancla, w: c.gan, encima: true, vuelve: c.bucle }; }
    sonarLibre(c, sL, sR, N, kg, inc, b0) {
      if (!c.on && c.gan === 0 && !c.ida) return; const v = c.v[0], n = v.L.length, G = c.g * 0.8, kw = 1 / (0.006 * this.sr);
      for (let i = 0; i < N; i++) {
        const meta = c.on ? 1 : 0; if (c.gan !== meta) { c.gan += (meta - c.gan) * kg; if (Math.abs(meta - c.gan) < 1e-3) c.gan = meta; } let l = 0, r = 0;
        if (c.gan > 0) { if (c.pos >= n) { if (c.bucle) c.pos = 0; else { c.on = false; c.gan = 0; } } if (c.gan > 0) { l = v.L[c.pos] * c.gan; r = v.R[c.pos] * c.gan; c.pos++; } }
        const o = c.ida; if (o) { let j = -1; if (o.libre) { if (o.pos >= o.v.L.length && o.vuelve) o.pos = 0; if (o.pos < o.v.L.length) j = o.pos++; } else { let x = (b0 + (i + 1) * inc - o.ancla) / (o.v.pulsos * this.doble(o.v)); if (o.vuelve) x -= Math.floor(x); if (x >= 0 && x < 1) j = x * o.v.L.length | 0; } if (j >= 0) { l += o.v.L[j] * o.w; r += o.v.R[j] * o.w; } o.w -= kw; if (o.w <= 0) c.ida = null; }
        sL[i] += l * G; sR[i] += r * G;
      }
      c.x = c.on ? c.pos / n : 0;
    }
    despedir(c, encima) { c.ida = { v: c.v[c.k], ancla: c.ancla, w: 1, encima, vuelve: c.bucle }; } // lo que sonaba se va en unas milésimas, sin clic
    sonarCorte(c, sL, sR, N, inc, b0, kg) {
      if (c.on || c.gan > 0) { let m = c.k; if (c.v[1]) { const a = this.lejos(c.v[0]), b = this.lejos(c.v[1]); if (c.k ? a < b - 0.004 : b < a - 0.004) m = 1 - c.k; } if (m !== c.k) { this.despedir(c, false); c.k = m; } }
      if (!c.on && !c.espera && c.gan === 0 && !c.ida) return;
      const v = c.v[c.k], P = v.pulsos * this.doble(v), n = v.L.length, G = c.g * 0.8, kw = 1 / (0.008 * this.sr); let beat = b0, o = c.ida, oP = o ? o.v.pulsos * this.doble(o.v) : 1;
      for (let i = 0; i < N; i++) {
        beat += inc; if (c.espera && beat >= c.espera.b) { const e = c.espera; c.espera = null; if (e.si) { this.entrar(c, e.b); o = c.ida; if (o) oP = o.v.pulsos * this.doble(o.v); } else c.on = false; }
        const meta = c.on ? 1 : 0; if (c.gan !== meta) { c.gan += (meta - c.gan) * kg; if (Math.abs(meta - c.gan) < 1e-3) c.gan = meta; }
        let l = 0, r = 0;
        if (c.gan > 0) {
          let x = (beat - c.ancla) / P; if (c.bucle) x -= Math.floor(x); else if (x >= 1) { c.on = false; c.gan = 0; x = -1; } c.x = x < 0 ? 0 : x;
          if (x >= 0) { const p = x * n, j = p | 0, f = p - j, q = j + 1 < n ? j + 1 : c.bucle ? 0 : j, w = o && !o.encima ? c.gan * (1 - o.w) : c.gan; l = (v.L[j] + (v.L[q] - v.L[j]) * f) * w; r = (v.R[j] + (v.R[q] - v.R[j]) * f) * w; }
        }
        if (o && o.libre) { if (o.pos >= o.v.L.length && o.vuelve) o.pos = 0; if (o.pos < o.v.L.length) { l += o.v.L[o.pos] * o.w; r += o.v.R[o.pos] * o.w; o.pos++; } o.w -= kw; if (o.w <= 0) o = c.ida = null; }
        else if (o) { let x = (beat - o.ancla) / oP; if (o.vuelve) x -= Math.floor(x); if (x >= 0 && x < 1) { const a = o.v, m = a.L.length, p = x * m, j = p | 0, f = p - j, q = j + 1 < m ? j + 1 : j; l += (a.L[j] + (a.L[q] - a.L[j]) * f) * o.w; r += (a.R[j] + (a.R[q] - a.R[j]) * f) * o.w; } o.w -= kw; if (o.w <= 0) o = c.ida = null; }
        sL[i] += l * G; sR[i] += r * G;
      }
    }

    procesar(sL, sR, N) {
      sL.fill(0); sR.fill(0);
      const p = this.guia(); let inc = this.bpm / 60 / this.sr;
      if (p) {
        if (!p.mano && !p.freno && !p.rev) this.bpm = p.bpm * p.tempoActual(); // si el plato para, los pads siguen en ese mismo tempo
        const b = p.fase(), v = p.vel / p.pulso; inc = Math.max(0, v); let e = mod(b - this.beat, 4); if (e >= 2) e -= 4; if (Math.abs(e) > 0.2) this.beat += e; else inc += e * 0.0006 * inc * 100; this.corre = true;
      }
      const suena = this.activo.some(x => x >= 0) || this.espera.some(x => x !== null && x >= 0) || this.cortes.some(c => c && !c.libre && (c.on || c.espera || c.gan > 0));
      if (!p && !suena && !this.gan.some(x => x > 0.001)) this.corre = false;
      if (this.juegos[1]) { const l = k => Math.abs(Math.log2(this.bpm / this.juegos[k].bpm)), a = l(0), b = l(1), m = this.juego ? (a < b - 0.004 ? 0 : 1) : (b < a - 0.004 ? 1 : 0); if (m !== this.juego) { this.viejo = this.juegos[this.juego]; this.xj = 1; this.juego = m; } }
      const kg = 1 - Math.exp(-1 / (0.004 * this.sr)), kx = 1 / (0.012 * this.sr), b0 = this.beat; let pico = this.pico;
      if (this.corre) {
        const bucles = this.juegos.length ? this.juegos[this.juego].bucles : [];
        for (let i = 0; i < N; i++) {
          const antes = this.beat; this.beat += inc;
          if (Math.floor(antes) !== Math.floor(this.beat)) this.lanzar(); // al pulso siguiente: los bucles van amarrados al mismo compás, así que entran calzados igual
          if (this.colaGolpes.length) this.colaGolpes = this.colaGolpes.filter(q => { if (this.beat >= q.b) { this.voces.push({ s: q.s, i: 0 }); return false; } return true; });
          let l = 0, r = 0;
          for (let k = 0; k < 16; k++) {
            const meta = this.activo[k >> 2] === k ? 1 : 0; if (this.gan[k] !== meta) { this.gan[k] += (meta - this.gan[k]) * kg; if (Math.abs(meta - this.gan[k]) < 1e-4) this.gan[k] = meta; }
            const b = bucles[k]; if (!b || this.gan[k] === 0) continue;
            const n = b.L.length, u = mod(this.beat, b.pulsos) / b.pulsos, x = u * n, j = x | 0, f = x - j, q = j + 1 >= n ? 0 : j + 1, w = this.gan[k] * (1 - this.xj);
            l += (b.L[j] + (b.L[q] - b.L[j]) * f) * w; r += (b.R[j] + (b.R[q] - b.R[j]) * f) * w;
            if (this.xj > 0) { const a = this.viejo.bucles[k], m = a.L.length, z = Math.min(m - 1, u * m | 0); l += a.L[z] * this.gan[k] * this.xj; r += a.R[z] * this.gan[k] * this.xj; }
          }
          if (this.xj > 0) { this.xj -= kx; if (this.xj <= 0) { this.xj = 0; this.viejo = null; } }
          sL[i] = l * 0.55; sR[i] = r * 0.55;
        }
        for (const c of this.cortes) if (c && !c.libre) this.sonarCorte(c, sL, sR, N, inc, b0, kg);
      }
      for (const c of this.cortes) if (c && c.libre) this.sonarLibre(c, sL, sR, N, kg, this.corre ? inc : 0, b0);
      for (let k = 0; k < 16; k++) { const c = this.cortes[k]; if (c && c.fuera && c.gan === 0 && !c.ida) this.cortes[k] = null; }
      for (let v = this.voces.length - 1; v >= 0; v--) { const o = this.voces[v], n = o.s.L.length, g = o.s.g * 0.8; for (let i = 0; i < N && o.i < n; i++, o.i++) { sL[i] += o.s.L[o.i] * g; sR[i] += o.s.R[o.i] * g; } if (o.i >= n) this.voces.splice(v, 1); }
      if (this.voces.length > 24) this.voces.splice(0, this.voces.length - 24);
      for (let i = 0; i < N; i++) { const m = Math.abs(sL[i]); if (m > pico) pico = m; } this.pico = pico;
      this.cuenta += N; if (this.cuenta >= this.sr / 60) {
        this.cuenta = 0; // cortes: -2 no hay, -1 espera para entrar, 0 callado, 1 y algo suena (y por dónde va), 3 y algo espera para salir
        const cortes = this.cortes.map(c => !c || c.fuera ? -2 : c.on ? (c.espera && !c.espera.si ? 3 : 1) + Math.min(0.999, c.x) : c.espera ? -1 : 0);
        this.avisar({ tipo: 'rejilla', activo: this.activo.slice(), espera: this.espera.slice(), cortes, beat: this.beat, bpm: this.bpm, corre: this.corre, pico: this.pico }); this.pico = 0;
      }
    }
  }

  g.PlatoDSP = PlatoDSP; g.RejillaDSP = RejillaDSP;

  if (typeof registerProcessor === 'function') {
    registerProcessor('plato', class extends AudioWorkletProcessor {
      constructor(o) { super(); this.d = new PlatoDSP(o.processorOptions.id, sampleRate, m => this.port.postMessage(m)); this.port.onmessage = e => this.d.orden(e.data); }
      process(_, s) { const c = s[0]; this.d.procesar(c[0], c[1] || c[0], c[0].length); return true; }
    });
    registerProcessor('rejilla', class extends AudioWorkletProcessor {
      constructor() { super(); this.d = new RejillaDSP(sampleRate, m => this.port.postMessage(m)); this.port.onmessage = e => this.d.orden(e.data); }
      process(_, s) { const c = s[0]; this.d.procesar(c[0], c[1] || c[0], c[0].length); return true; }
    });
  }
})(typeof globalThis !== 'undefined' ? globalThis : self);
