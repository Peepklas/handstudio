/* auto.js: la mezcla automática. Elige en qué momento unir cada canción con la que sigue y mueve los mismos controles que
   moverías tú: el crossfader, los graves, los filtros y el tempo. Si tomas un control, ese control es tuyo. */
const Auto = (() => {
  'use strict';
  const entre = (x, a, b) => x < a ? a : x > b ? b : x, mod = (a, b) => ((a % b) + b) % b, media = (l, a, b) => { a = Math.max(0, a); b = Math.min(l.length, b); let s = 0; for (let i = a; i < b; i++) s += l[i]; return b > a ? s / (b - a) : 0; };
  const mediana = l => { const o = [...l].sort((a, b) => a - b); return o.length ? o[o.length >> 1] : 0; };

  /* ---------- leer la canción ----------
     Con el dibujo de la onda, que ya está guardado, basta para saber qué pasa en cada compás:
     e: cuánta energía · p: cuánta en su primer pulso · g: cuántos graves · a: cuántos agudos · s: cuánto suena entre golpe y golpe (con puros tambores es casi nada; con voces y acordes, mucho) */
  /* En una canción tocada por gente el pulso se corre de a poco. mapa: cuántos milisegundos, en la mitad de cada compás.
     corre: cuántas muestras se aparta el compás x · posDe: dónde parte el compás x · barraEn: en qué compás va esa muestra */
  const largoDe = t => t.sr * 240 / t.bpm, mapaDe = t => t.mapa && t.mapa.length && seguro(t) ? t.mapa : null, /* de un ritmo dudoso el mapa no dice nada: sigue al ruido */ corre = (t, x) => { const m = mapaDe(t); if (!m) return 0; const y = entre(x - 0.5, 0, m.length - 1), i = Math.floor(y), j = Math.min(i + 1, m.length - 1); return (m[i] + (m[j] - m[i]) * (y - i)) * t.sr / 1000; };
  const posDe = (t, x) => t.ini + x * largoDe(t) + corre(t, x), barraEn = (t, pos) => { const B = largoDe(t); let x = (pos - t.ini) / B; if (mapaDe(t)) for (let i = 0; i < 4; i++) x = (pos - t.ini - corre(t, x)) / B; return x; };
  /* la misma canción contada de otra manera: con el doble o la mitad de pulsos, o con el 1 donde lo marcaste. Lo que ya se sabe de cómo se corre su pulso no se pierde */
  function otraCuenta(t, f, pos) {
    const B = largoDe(t) / f, p0 = barraEn(t, -0.03 * t.sr); let x0 = pos === undefined ? 0 : barraEn(t, pos); x0 -= Math.floor((x0 - p0) * f) / f; const ini = Math.round(posDe(t, x0)), r = { bpm: Math.round(t.bpm * f * 1000) / 1000, ini, mapa: null }; if (!mapaDe(t)) return r; // el 1 se lleva al principio de la canción
    const m = Int16Array.from({ length: Math.max(1, Math.ceil((barraEn(t, t.largo) - x0) * f)) }, (_, b) => Math.round((posDe(t, x0 + (b + 0.5) / f) - ini - (b + 0.5) * B) * 1000 / t.sr)); if (m.some(v => Math.abs(v) > 3)) r.mapa = m; return r;
  }
  const leidas = new WeakMap();
  function perfil(t) {
    const clave = [t.bpm, t.ini, t.largo].join(), ya = leidas.get(t); if (ya && ya.clave === clave) return ya; if (!t.onda || !t.bpm) return null;
    const o = t.onda, q = o.porSeg / t.sr, n = Math.max(1, Math.floor(barraEn(t, o.todo.length / q) + 0.03)), P = { clave, n, seg: 240 / t.bpm, e: new Float32Array(n), p: new Float32Array(n), g: new Float32Array(n), a: new Float32Array(n), s: new Float32Array(n) }, cta = new Uint16Array(256);
    for (let b = 0; b < n; b++) {
      const x0 = Math.max(0, Math.round(posDe(t, b) * q)), x1 = Math.min(o.todo.length, Math.round(posDe(t, b + 1) * q)), m = x1 - x0; if (m < 4) continue; let e = 0, g = 0, a = 0; const x4 = x0 + (m >> 2); cta.fill(0);
      for (let i = x0; i < x1; i++) { if (i === x4) P.p[b] = e / (x4 - x0); e += o.todo[i]; g += o.graves[i]; a += o.agudos[i]; cta[o.todo[i]]++; } P.e[b] = e / m; P.g[b] = g / m; P.a[b] = a / m; let k = 0, v = 0; while (v < 255 && (k += cta[v]) < m * 0.2) v++; P.s[b] = v; // el piso: lo que queda sonando el 20 % más callado del tiempo
    }
    for (const k of ['e', 'g', 'a', 's']) { const l = P[k], tope = [...l].sort((x, y) => x - y)[Math.floor(n * 0.9)] || 1; if (k === 'e') for (let i = 0; i < n; i++) P.p[i] = Math.min(1.15, P.p[i] / tope); for (let i = 0; i < n; i++) l[i] = Math.min(1.15, l[i] / tope); }
    P.pri = 0; while (P.pri < n - 1 && P.e[P.pri] < 0.1) P.pri++; P.fin = n; while (P.fin > P.pri + 1 && P.e[P.fin - 1] < 0.18) P.fin--; // sin los silencios de las puntas
    // cuánto cambia la canción al empezar cada compás, y si es para arriba o para abajo
    P.nov = new Float32Array(n + 1); P.sube = new Float32Array(n + 1); const w = 4, dif = (l, b) => media(l, b, b + w) - media(l, b - w, b);
    for (let b = 1; b < n; b++) { const e = dif(P.e, b), g = dif(P.g, b), s = dif(P.s, b), a = dif(P.a, b); P.nov[b] = Math.abs(e) + Math.abs(g) + 0.6 * Math.abs(s) + 0.4 * Math.abs(a); P.sube[b] = e + g + 0.4 * s; } P.sube[n] = -1;
    P.fra = frase(P);
    P.firme = firmeza(t); const l = t.golpes; if (P.firme < 9 && l && l.length >= 24) { const F = P.fh = new Uint16Array((n + 1) * 64); for (const g of l) { const x = barraEn(t, g); if (x < 0 || x >= n) continue; const f = x * 4; F[(Math.floor(x) + 1) * 64 + (Math.floor((f - Math.floor(f)) * 64) & 63)]++; } for (let i = 64; i < F.length; i++) F[i] += F[i - 64]; }
    leidas.set(t, P); return P;
  }
  /* lo mismo que firmeza, pero solo entre dos compases: una canción puede tener el pulso claro en general y, justo en el pedazo de la unión, no calzar con su rejilla
     (una entrada sin batería, un tramo que se corre). Con pocos golpes no se puede saber, y tampoco hay mucho que pueda chocar: vale como firme */
  function firmeEn(P, c0, c1, lado = 0) { // lado: hacia dónde mirar más lejos si ahí casi no hay golpes (-1 antes, 1 después)
    const F = P.fh; if (!F) return 9; for (let v = 0; v < 3; v++) {
      const a = entre(Math.floor(c0 - (lado < 0 ? 8 * v : 0)), 0, P.n) * 64, b = entre(Math.ceil(c1 + (lado > 0 ? 8 * v : 0)), 0, P.n) * 64, h = k => F[b + (k & 63)] - F[a + (k & 63)]; let n = 0, m = 0; for (let k = 0; k < 64; k++) n += h(k);
      if (n >= 12) { for (let k = -6; k <= 6; k++) m = Math.max(m, h(k - 1) + h(k) + h(k + 1)); return m / n / (3 / 64); } if (!lado) break;
    } return 9;
  }

  /* Las canciones se arman por frases, casi siempre de 8 compases. Aquí se busca en qué compás parten: el corte en que cada grupo de 8
     queda más parejo por dentro. Se compara con la mediana, para que un redoble o un platillo suelto no mande */
  function frase(P) {
    let mejor = Infinity, donde = 0; for (const [f, x] of [[0, 1], [4, 1.04], [2, 1.07], [6, 1.07], [1, 1.08], [3, 1.08], [5, 1.08], [7, 1.08]]) {
      let t = 0; for (const [k, w] of [['e', 1], ['g', 1], ['s', 0.6], ['a', 0.4]]) for (let b = f - 8; b < P.fin; b += 8) { const l = [...P[k].subarray(Math.max(P.pri, b), Math.max(P.pri, Math.min(P.fin, b + 8)))], c = mediana(l); for (const v of l) t += w * Math.abs(v - c); }
      if (t * x < mejor - 1e-6) { mejor = t * x; donde = f; }
    } return donde;
  }

  /* ¿los golpes caen donde dice la rejilla? Cerca de 1 es puro azar; en una canción con pulso claro pasa de 3 */
  function firmeza(t) {
    const l = t.golpes; if (t.fijo || t.exacto || !t.archivo && !t.prueba) return 9; if (!l || l.length < 24) return 0; const B = 64, h = new Float32Array(B); for (const g of l) { const f = barraEn(t, g) * 4; h[Math.floor((f - Math.floor(f)) * B) & 63]++; }
    let m = 0; for (let k = -6; k <= 6; k++) m = Math.max(m, h[(k + 63) & 63] + h[(k + 64) & 63] + h[(k + 65) & 63]); return m / l.length / (3 / B);
  }

  /* El tempo medido es un promedio de toda la canción. Si la tocó gente, en cada parte va un poco adelante o atrás: aquí se mira
     dónde caen de verdad los golpes entre esos dos compases, para que los bombos de las dos canciones suenen como uno */
  function rejillaEn(t, c0, c1) {
    const base = { bpm: t.bpm, ini: t.ini }, l = t.golpes; if (mapaDe(t)) { // cuánto se corre en cada compás ya está medido: la recta que mejor pasa por esos
      const m = t.mapa, a = Math.max(0, Math.min(m.length - 2, Math.floor(c0))), b = Math.max(a + 2, Math.min(m.length, Math.ceil(c1))), n = b - a, xm = (a + b) / 2; let y = 0, xy = 0, xx = 0; for (let i = a; i < b; i++) { const x = i + 0.5 - xm; y += m[i]; xy += x * m[i]; xx += x * x; }
      const pen = n > 3 ? xy / xx : 0, ms = t.sr / 1000, T = t.sr * 60 / t.bpm; return { bpm: t.sr * 60 / (T + pen * ms / 4), ini: t.ini + (y / n - pen * xm) * ms }; // el compás x empieza en ini + 4·T·x + (corrimiento ahí)
    }
    const T = t.sr * 60 / t.bpm, ms = t.sr / 1000; if (!l) return base; const x0 = t.ini + c0 * 4 * T, x1 = t.ini + c1 * 4 * T, h = new Uint16Array(108); let n = 0;
    for (const g of l) { if (g < x0 || g >= x1) continue; const d = (g - t.ini - Math.round((g - t.ini) / T) * T) / ms + 1; if (Math.abs(d) < 45) { h[Math.round(d) + 54]++; n++; } } if (n < 10) return base;
    let m = 0, c = 0; for (let i = 5; i < 103; i++) { let s = 0; for (let k = -3; k <= 3; k++) s += h[i + k]; if (s > m || s === m && Math.abs(i - 54) < Math.abs(c)) { m = s; c = i - 54; } } if (m < n * 0.45) return base; // golpes muy repartidos: mejor el promedio
    let s = 0; for (let k = -3; k <= 3; k++) s += h[c + 54 + k] * (c + k); const d = s / m; return Math.abs(d) < 1.5 ? base : { bpm: t.bpm, ini: t.ini + d * ms };
  }

  /* ---------- decidir cómo unirlas ---------- */
  /* cuántas veces más rápido tendría que ir b para seguir a una canción que va a bpm. Una a 88 calza con una a 176: k son los pulsos de b por cada uno de a */
  function razon(bpm, b) { let r = bpm / b, k = 1; while (r > 1.42) { r /= 2; k /= 2; } while (r < 0.705) { r *= 2; k *= 2; } return { r, k }; }
  const curva = x => Math.pow(entre(x * 2, 0, 1), 0.9); // la del crossfader

  /* qué tan bien queda empezar en el compás a0 de una con el compás b0 de la otra, durante L compases. Mientras menos, mejor */
  function costo(A, B, a0, b0, L, k, op) {
    let hoyo = 0, choque = 0; for (let i = 0; i < L; i++) {
      const u = (i + 0.5) / L, ia = Math.min(A.n - 1, a0 + i), ib = Math.min(B.n - 1, b0 + Math.floor(i * k)), va = a0 + i < A.fin ? curva(1 - u) : 0, vb = curva(u), antes = u < 0.5, x = va * A.e[ia] * (antes ? 1 : 0.75), y = vb * B.e[ib] * (antes ? 0.75 : 1);
      hoyo += Math.max(0, 0.7 - Math.sqrt(x * x + y * y)) + 0.9 * Math.max(0, 0.55 - (antes ? va * A.g[ia] : vb * B.g[ib])); choque += Math.min(va * (antes ? 1 : 0.55), vb * (antes ? 0.55 : 1)) * A.s[ia] * B.s[ib];
    }
    const seg = L * A.seg, bf = b0 + Math.round(L * k), sube = b => Math.max(0, B.sube[b] || 0), baja = b => Math.max(0, -(A.sube[Math.min(b, A.n)] || 0)); let c = 3 * hoyo / L + 0.05 * choque * A.seg * (op.pelea || 1) + 0.012 * Math.abs(seg - 22) + (seg > 38 ? 1 : 0) + (seg < 5 ? 0.5 : 0);
    c += 0.25 * (mod(a0 - A.fra, 8) ? 1 : 0) + 0.25 * (mod(b0 - B.fra, 8) ? 1 : 0) - 0.5 * Math.min(1, Math.max(baja(a0), baja(a0 + L / 2))) - 0.5 * Math.min(1, Math.max(sube(bf), sube(b0 + Math.round(L * k / 2))));
    return c + sobra(A, B, a0, a0 + L, b0, op);
  }
  /* lo que se deja de escuchar de cada una */
  function sobra(A, B, a0, a1, b0, op) {
    let c = 0, q = 0; for (let i = 0; i < b0; i++) q += B.e[i] * B.e[i]; c += 2.2 * q / B.n + 0.6 * b0 / B.n;
    if (op.corta) { const s = (a0 - op.entro) * A.seg; c = 0.3 * b0 / B.n + 2 * (1 - Math.min(1, media(B.e, b0 + 4, b0 + 4 + Math.round(75 / B.seg)))) + 0.6 * Math.pow((s - 72) / 28, 2); } /* de cada una suena poco más de un minuto: que sea su mejor parte */ else if (!op.ahora) { q = 0; for (let i = a1; i < A.fin; i++) q += Math.min(1, A.e[i]); c += 3 * q / A.n; } return c;
  }
  /* un corte con eco: a termina en el compás c y b parte de lleno en el b0, así que ahí tiene que sonar fuerte desde el primer golpe */
  function costoCorte(A, B, c, b0, op) {
    const e = media(B.e, b0, b0 + 4), g = media(B.g, b0, b0 + 4); return 2.5 * Math.max(0, 0.85 - e) + 1.5 * Math.max(0, 0.8 - B.p[b0]) + 1.2 * Math.max(0, 0.7 - g) + 0.25 * (mod(c - A.fra, 8) ? 1 : 0) + 0.25 * (mod(b0 - B.fra, 8) ? 1 : 0) - 0.6 * Math.min(1, Math.max(0, -(A.sube[Math.min(c, A.n)] || 0))) - 0.5 * Math.min(1, Math.max(0, B.sube[b0] || 0)) + sobra(A, B, c, c, b0, op);
  }

  /* op.desde: primer compás en que se puede empezar · op.entro: en qué compás quedó sola · op.corta: que suene un rato y no entera
     op.ahora: la pidieron ya, así que parte en ese compás · op.tempo: a qué velocidad va a · op.mueve: si su tempo se puede ir corriendo antes de la unión
     op.suelto: si al cambiar el tempo también cambia el tono */
  const PELEA = [1, 1, 1.6, 2.2, 2.5, 2.6, 2.6];
  const seguro = t => t.seguro === undefined || t.seguro >= 0.5; // si no se sabe bien dónde cae el pulso, mejor un corte con eco que dos ritmos chocando
  function planear(a, b, op) {
    const A = perfil(a), B = perfil(b); if (!A || !B) return null; op = { desde: 0, entro: 0, tempo: 1, mueve: true, suelto: !!(H && H.suelto && H.suelto()), ...op }; const { r, k } = razon(a.bpm * op.tempo, b.bpm), dif = Math.abs(Math.log2(r)); let tA = op.tempo, tB = r;
    let res0, calzan = dif <= 0.09; if (op.mueve && !op.ahora) { const z = razon(a.bpm, b.bpm), d = Math.abs(Math.log2(z.r)); if (d <= 0.085) { tA = 1; tB = z.r; calzan = true; } else if (d <= 0.215) { tA = Math.pow(z.r, -0.5); tB = Math.pow(z.r, 0.5); calzan = true; } else { tA = 1; calzan = false; } } // si están un poco lejos, cada una pone la mitad
    res0 = Tonos.lejos(Tonos.de(a), Tonos.de(b), op.suelto ? 12 * Math.log2(tB / tA) : 0); op.pelea = res0 === null ? 1 : PELEA[res0]; // si los tonos se pelean, conviene juntarlas menos rato o donde casi no haya melodía
    const FIRME = 2.6, AHI = 3, fb = new Map(), firmes = A.firme > (seguro(a) ? FIRME : 3.3) && B.firme > (seguro(b) ? FIRME : 3.3), /* a una dudosa se le pide más: su rejilla se acomodó a los golpes que hubiera, aunque sean puro ruido */ d0 = Math.max(0, Math.ceil(op.desde - 0.01)), res = { a, b, tA, tB, lejos: res0, k: calzan ? k : 1 }, tope = Math.min(B.n - 4, Math.ceil(op.corta ? Math.max(B.n * 0.3, B.fin - 85 / B.seg) : B.n * 0.45)); let mejor = Infinity, veto = false;
    const cada = (A, x) => mod(x - A.fra, 4) === 0, inicios = []; for (let c = d0; c <= A.fin; c++) if (op.ahora ? c === d0 : cada(A, c) || c === d0 && c > A.fin - 6) inicios.push(c); const partes = []; for (let x = B.pri; x <= Math.max(B.pri, tope); x++) if (cada(B, x) || x === B.pri) partes.push(x);
    const util = c => !op.corta || op.ahora || (c - op.entro) * A.seg > 30, prueba = (c, x) => { if (c < mejor) { mejor = c; Object.assign(res, x, { costo: c }); } };
    if (calzan && firmes && seguro(a) && seguro(b)) for (const a0 of inicios) for (const L of op.ahora ? [4, 8] : [4, 8, 16]) { if (a0 + L > A.fin + 1 || !util(a0)) continue; if (firmeEn(A, a0 - 2, a0 + L, -1) < AHI) { veto = true; continue; } for (const b0 of partes) { const q = b0 * 64 + L; let f = fb.get(q); if (f === undefined) fb.set(q, f = firmeEn(B, b0, b0 + L * k + 2, 1)); if (f >= AHI) prueba(costo(A, B, a0, b0, L, k, op), { tipo: 'mezcla', a0, b0, L }); else veto = true; } }
    // si donde tocaba unirlas alguna no calza con su rejilla, puede que la única unión con ritmo encima quede mucho antes: se mira también el corte
    const mez = veto && mejor < Infinity && !op.corta && !op.ahora ? { ...res } : null; if (mez) mejor = Infinity;
    if (mejor === Infinity) { const tipo = firmes ? 'eco' : 'suave'; res.k = 1; if (!op.ahora || !calzan) res.tA = op.mueve && !op.ahora ? 1 : op.tempo; res.tB = 1; for (const c of inicios) if (util(c) || c >= A.fin - 4) for (const b0 of partes) prueba(costoCorte(A, B, c, b0, op) + (tipo === 'suave' ? 0.3 * Math.max(0, 8 / A.seg - (A.fin - c)) : 0), { tipo, a0: c, b0, L: tipo === 'eco' ? 0 : Math.max(2, Math.round(8 / A.seg)) }); }
    if (mez && (mejor === Infinity || (res.a0 - mez.a0 - mez.L) * A.seg <= 30)) { Object.assign(res, mez); mejor = mez.costo; } // el corte gana solo si deja oír medio minuto más de la canción
    if (mejor === Infinity) Object.assign(res, { tipo: 'directo', a0: A.fin, b0: B.pri, L: 0, k: 1, tB: 1, costo: 9 }); // ya no queda canción: entra apenas termine
    return res;
  }

  /* ---------- ordenar para que calcen ----------
     Pasar de una a otra cuesta poco si van a un tempo parecido y si sus tonos combinan. 70 y 140 calzan, pero el ambiente cambia entero:
     se puede hacer una vez, no a cada rato */
  const ROCE = [0, 0.02, 0.22, 0.4, 0.46, 0.5, 0.5], DOBLE = 0.6;
  function salto(a, b) { const { r, k } = razon(a.bpm, b.bpm), d = Math.abs(Math.log2(r)), q = Tonos.lejos(Tonos.de(a), Tonos.de(b)); return (d <= 0.085 ? d * 3 : d <= 0.215 ? 0.5 + (d - 0.085) * 6 : 2.2 + d) + (q === null ? 0.15 : ROCE[q]) * (d > 0.215 ? 0.3 : 1) + (k === 1 || d > 0.215 ? 0 : DOBLE); } // en un corte con eco casi no se juntan
  /* se parte con las canciones por tempo y se va mejorando el camino: dar vuelta un tramo, o cambiar una de lugar, mientras el total baje */
  function ordenar(l) {
    const o = porTempo(l), n = o.filter(t => t.bpm).length; if (n < 3) return o; const D = new Float32Array(n * n), c = (i, j) => i < 0 || j >= n ? 0 : D[p[i] * n + p[j]], V = n > 120 ? 24 : n; let p = o.slice(0, n).map((_, i) => i); for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) D[i * n + j] = i === j ? 0 : salto(o[i], o[j]);
    for (let v = 0, sigue = true; sigue && v < 40; v++) {
      sigue = false; for (let i = 0; i < n; i++) for (let j = i + 1; j < Math.min(n, i + V); j++) if (c(i - 1, j) + (j + 1 < n ? D[p[i] * n + p[j + 1]] : 0) < c(i - 1, i) + c(j, j + 1) - 1e-5) { p = [...p.slice(0, i), ...p.slice(i, j + 1).reverse(), ...p.slice(j + 1)]; sigue = true; }
      for (let i = 0; i < n; i++) { const x = p[i], q = p.filter(y => y !== x), en = (a, b) => (a >= 0 ? D[q[a] * n + x] : 0) + (b < n - 1 ? D[x * n + q[b]] : 0) - (a >= 0 && b < n - 1 ? D[q[a] * n + q[b]] : 0); let mejor = en(i - 1, i) - 1e-5, k = -1; for (let j = Math.max(0, i - V); j < Math.min(n, i + V); j++) { const w = en(j - 1, j); if (w < mejor) { mejor = w; k = j; } } if (k >= 0) { q.splice(k, 0, x); p = q; sigue = true; } }
    }
    let a = 0; p.forEach((x, i) => { a += Math.log2(o[x].bpm) * (i - (n - 1) / 2); }); if (a < 0) p.reverse(); return [...p.map(i => o[i]), ...o.slice(n)]; // que vaya de menos a más
  }
  /* El tempo se mira como una rueda. Se parte después del salto más grande, así cada una queda al lado de las más parecidas */
  function porTempo(l) {
    const con = l.filter(t => t.bpm).map(t => ({ t, x: mod(Math.log2(t.bpm / 60), 1) })).sort((p, q) => p.x - q.x), sin = l.filter(t => !t.bpm); if (con.length < 3) return [...con.map(p => p.t), ...sin];
    let hueco = -1, parte = 0; con.forEach((p, i) => { const d = i ? p.x - con[i - 1].x : p.x + 1 - con[con.length - 1].x; if (d > hueco) { hueco = d; parte = i; } }); return [...con.slice(parte), ...con.slice(0, parte)].map(p => p.t).concat(sin);
  }

  /* ---------- el que mezcla ----------
     Vive de lo que cuentan los platos, unas 40 veces por segundo, así que sigue aunque la página esté en otra pestaña.
     etapa: carga (abre la primera) · suena (hay una sola y falta para la unión) · mezcla (las está uniendo) · mano (estás mezclando tú) · pausa */
  const OTRO = { A: 'B', B: 'A' }, NEUTRO = { alt: 0.5, med: 0.5, gra: 0.5, fil: 0.5, eco: 0, sala: 0 }; let H = null;
  const E = { on: false, etapa: 'nada', va: 'A', cola: [], i: -1, corta: false, plan: null, p: 0, entro: 0, t: 0 }, tuyo = new Map(), malas = new Set(); let pedida = null, apuro = false, vuelta = null, subida = null, reposo = new Map(), callado = 0, libre = 0, cuenta = 0, base = {}, cortado = false, adentro = false;
  const lado = id => curva(id === 'A' ? 1 - H.mez.cruce : H.mez.cruce), aSuLado = id => id === 'A' ? 0 : 1, oye = id => H.est[id].girando && !H.est[id].previa && H.mez[id].vol > 0.05 && lado(id) > 0.03, bpmDe = id => H.est[id].bpm * H.est[id].tempo;
  const nivel = t => Math.min(1 / 0.85, Math.pow(10, (t && t.bajo || 0) / 32)); // si la grabación quedó baja aun después de emparejarla, su control va más arriba
  const punto = (l, u) => { if (u <= l[0][0]) return l[0][1]; for (let i = 1; i < l.length; i++) if (u <= l[i][0]) { const [a, x] = l[i - 1], [b, y] = l[i]; return x + (y - x) * (u - a) / (b - a); } return l[l.length - 1][1]; };

  /* mueve un control, salvo que lo tengas tú. Si lo soltaste hace poco espera un par de compases, y después vuelve de a poco */
  function mover(k, id, v, dt, vel, en) {
    const c = (id || '') + k, m = id ? H.mez[id] : H.mez, t = H.ahora(); if (H.tomado(k, id)) { tuyo.set(c, t); return; } if (tuyo.has(c)) { if (t - tuyo.get(c) < 4) return; vel = Math.min(vel || 9, 0.35); if (Math.abs(m[k] - v) < 0.02) tuyo.delete(c); }
    if (vel) v = m[k] + entre(v - m[k], -vel * dt, vel * dt); if (Math.abs(m[k] - v) > 1e-4) H.poner(k, id, v, { solo: true, en });
  }
  const toco = (k, id) => { if (E.on) tuyo.set((id || '') + k, H.ahora()); if (k === 'tempo' && E.on && id === E.va) { vuelta = null; subida = null; } };

  /* ---------- la lista ---------- */
  function cual() { // la que sigue
    if (pedida) return pedida; const n = E.cola.length, ya = H.est[E.va].pista; for (let k = 1; k <= n; k++) { const t = E.cola[(E.i + k) % n]; if (t !== ya && !malas.has(t)) return t; } return null;
  }
  function lista(l) { const ya = E.on && H.est[E.va].pista, ant = E.cola[E.i]; E.cola = l; let i = l.indexOf(ya); if (i < 0) i = l.indexOf(ant); E.i = i >= 0 ? i : Math.min(E.i, l.length - 1); if (E.on && l.length < 1) parar(); }
  /* la que venía no te gustó: entra la de más allá */
  function saltar() { if (!E.on || E.etapa === 'mezcla') return null; const ya = cual(), n = E.cola.length, i = E.cola.indexOf(ya); for (let k = 1; k <= n; k++) { const t = E.cola[((i < 0 ? E.i : i) + k) % n]; if (t !== ya && t !== H.est[E.va].pista && !malas.has(t)) { pedir(t); return t; } } return null; }
  function pedir(t) { if (!E.on || t === H.est[E.va].pista) return false; pedida = t; if (E.etapa === 'suena') E.plan = null; return true; }

  /* ---------- partir, parar, apurar ---------- */
  function empezar(l) {
    if (!l.length) return; E.cola = l; E.on = true; E.plan = null; E.i = -1; E.entro = 0; pedida = null; apuro = false; vuelta = subida = null; tuyo.clear(); malas.clear(); reposo.clear(); callado = 0; libre = 0; E.t = H.ahora(); const s = ['A', 'B'].filter(oye).sort((a, b) => H.mez[b].vol * lado(b) - H.mez[a].vol * lado(a))[0];
    if (s) { E.va = s; E.i = l.indexOf(H.est[s].pista); E.entro = Math.max(0, H.fase(s) / 4); E.etapa = 'suena'; } else { E.i = 0; E.va = H.est.B.pista === l[0] && H.est.A.pista !== l[0] ? 'B' : 'A'; E.etapa = 'carga'; if (H.est[E.va].pista !== l[0]) H.cargar(E.va, l[0]); } H.cambio();
  }
  function parar() { if (!E.on) return; E.on = false; if (E.etapa === 'mezcla') ['A', 'B'].forEach(rejillaDeSiempre); E.etapa = 'nada'; E.plan = null; pedida = null; apuro = false; vuelta = subida = null; reposo.clear(); H.cambio(); }
  function ahora() { if (!E.on || E.etapa === 'mezcla') return false; apuro = true; return true; }
  const enSuSitio = (id, b) => { const t = H.est[id].pista; if (t && t.bpm) H.orden(id, { o: 'rejilla', ...rejillaEn(t, b, b + 4) }); H.orden(id, { o: 'entrar', b: b * 4 }); }; // parte justo en ese compás
  const rejillaDeSiempre = id => { const t = H.est[id].pista; if (t && t.bpm) H.orden(id, { o: 'rejilla', bpm: H.est[id].bpm, ini: H.est[id].ini }); };

  /* ---------- cada paso ---------- */
  function paso() {
    if (!E.on) return; const t = H.ahora(), dt = Math.min(0.5, t - E.t); if (dt < 0.024 && dt >= 0) return; E.t = t; const antes = E.etapa, x = E.va; if (E.etapa === 'carga') esperar(); else if (E.etapa === 'mezcla') unir(dt); else sonar(dt);
    for (const [id, a] of reposo) { let falta = false; for (const k in a) { mover(k, id, a[k], dt, 1.4); if (Math.abs(H.mez[id][k] - a[k]) > 1e-3 && !tuyo.has(id + k)) falta = true; } if (!falta) reposo.delete(id); } if (antes !== E.etapa || x !== E.va) H.cambio();
  }
  /* la primera: cuando ya está abierta, parte */
  function esperar() {
    const id = E.va, e = H.est[id]; if (e.cargando || !e.largo || !e.pista) return; for (const k in NEUTRO) mover(k, id, NEUTRO[k]); mover('vol', id, 0.85 * nivel(e.pista)); mover('cruce', null, aSuLado(id)); const P = perfil(e.pista), b = E.corta && P ? planear(e.pista, e.pista, { corta: true, ahora: true, desde: 0 }) : null; E.entro = b && b.b0 > 4 && b.tipo !== 'directo' ? b.b0 : 0; H.orden(id, { o: 'tempo', v: 1 });
    if (E.entro) enSuSitio(id, E.entro); else { H.orden(id, { o: 'ir', v: e.cue }); H.orden(id, { o: 'entrar', p: e.cue }); } e.girando = true; E.etapa = 'suena'; callado = H.ahora() + 0.6;
  }

  const volPara = (t, va) => H.mez[va].vol > 0.3 ? Math.min(1, H.mez[va].vol / nivel(H.est[va].pista) * nivel(t)) : 0.85 * nivel(t); // al mismo nivel que tengas puesto
  function sonar(dt) {
    const t = H.ahora(); if (t < callado) return; let va = E.va, o = OTRO[va], a = H.est[va], b = H.est[o];
    /* le diste play al otro plato: estás mezclando tú. Cuando quede uno solo, sigo desde ese */
    if (b.girando && !b.previa && !b.cargando) {
      const sb = oye(o); if (a.girando && (oye(va) || !sb)) { cuenta = 0; E.etapa = 'mano'; E.plan = null; return; } cuenta += dt; if (a.girando && cuenta < 4) { E.etapa = 'mano'; return; } // un corte corto con el crossfader no cuenta
      if (a.girando) H.orden(va, { o: 'pausar' }); a.girando = false; relevo(o); if (!sb) { mover('cruce', null, aSuLado(o)); if (H.mez[o].vol <= 0.05) mover('vol', o, 0.85); } return;
    }
    if (a.cargando) return; if (!a.girando) { // se acabó la canción, o la pausaste
      if (a.largo && a.pos >= a.largo - H.sr() * 0.6) { directo(dt); return; } E.etapa = 'pausa'; return;
    }
    E.etapa = 'suena'; const n = cual(), beat = 60 / bpmDe(va);
    if (vuelta) { vuelta.p += dt / beat; const f = entre(vuelta.p / 64, 0, 1), v = vuelta.de + (1 - vuelta.de) * f; if ((vuelta.t += dt) > 0.1 || f === 1) { vuelta.t = 0; H.tempo(va, f === 1 ? 1 : v); } if (f === 1) vuelta = null; } // cada canción vuelve de a poco a su velocidad
    if (!n) return; if (b.pista !== n) { if (!b.cargando && t < libre) return; E.plan = null; H.cargar(o, n); return; } if (b.cargando || !b.largo) return;
    const f = H.fase(va); if (apuro) { apuro = false; if (a.bucle && (a.bucle[1] - a.bucle[0]) < 3.9 * H.sr() * 60 / a.bpm) H.orden(va, { o: 'bucle', v: null }); const z = planear(a.pista, n, { ahora: true, desde: (f + 1.3) / 4, entro: E.entro, corta: E.corta, tempo: a.tempo }); E.plan = z && (z.tipo === 'mezcla' ? z : planear(a.pista, n, { ahora: true, desde: (f + 3.2) / 4, entro: E.entro, corta: E.corta, tempo: a.tempo })); if (E.plan) { E.plan.ya = true; vuelta = null; } subida = null; H.cambio(); }
    if (!E.plan || E.plan.a !== a.pista || E.plan.b !== n || (f > E.plan.a0 * 4 - 0.25 && !E.plan.ya)) { E.plan = planear(a.pista, n, { desde: (f + 4) / 4, entro: E.entro, corta: E.corta, tempo: a.tempo }); subida = null; if (E.plan) H.orden(o, { o: 'ir', v: Math.max(0, Math.round(posDe(n, E.plan.b0))) }); H.cambio(); } const z = E.plan; if (!z) return;
    const falta = z.a0 * 4 - f; if (z.tipo === 'directo') return;
    if (!z.ya && Math.abs(z.tA - 1) > 0.002 && falta < 64) { vuelta = null; if (!subida) subida = { de: a.tempo, n: Math.max(8, falta - 2), t: 0 }; if ((subida.t += dt) > 0.1) { subida.t = 0; H.tempo(va, z.tA + (subida.de - z.tA) * entre((falta - 2) / subida.n, 0, 1)); } } // si están un poco lejos, esta se va acercando de antes
    if (falta < 12 || z.ya) { const junta = z.tipo === 'mezcla'; mover('cruce', null, aSuLado(va), dt, 0.9); mover('vol', o, volPara(n, va), dt, 1.2); for (const k in NEUTRO) mover(k, o, junta ? ENTRA[k] ? ENTRA[k][0][1] : NEUTRO[k] : NEUTRO[k], dt, 1.2); } // la mano ya va preparando el otro plato
    if (falta <= (z.tipo === 'eco' ? 4 : 1.1)) partir(z, falta);
  }

  /* ---------- la unión ----------
     u va de 0 (entra) a 1 (queda sola). Los graves se cambian de una a otra justo en la mitad, en el primer golpe: dos bajos a la vez suenan a barro */
  const CRUCE = [[0, 0], [0.25, 0.36], [0.5, 0.5], [0.75, 0.62], [1, 1]], ENTRA = { med: [[0, 0.32], [0.25, 0.41], [0.5, 0.48], [0.6, 0.5]], alt: [[0, 0.36], [0.3, 0.5]], gra: [[0, 0]] }, SALE = { med: [[0, 1], [0.5, 0.94], [1, 0.45]], alt: [[0.55, 1], [1, 0.6]] };
  const parejo = c => Math.pow(entre(c, 0, 1), 1 / 1.8); // la perilla de graves no es pareja: con esto, lo que baja una lo sube la otra y no queda un hoyo
  function partir(z, falta) {
    const va = E.va, o = OTRO[va], sr = H.sr(); E.p = -falta; E.etapa = 'mezcla'; cortado = adentro = false; base = { ...H.mez[va] }; if (H.mez.filo) H.poner('filo', null, false, { solo: true }); // con el crossfader en corte seco no hay cómo pasar de a poco
    const m = z.tipo === 'mezcla'; H.orden(va, { o: 'rejilla', ...rejillaEn(z.a, z.a0 - 6, z.a0 + (m ? z.L : 0)) }); H.orden(o, { o: 'rejilla', ...rejillaEn(z.b, z.b0, z.b0 + (m ? z.L * z.k + 2 : 4)) });
  }
  function unir(dt) {
    const z = E.plan, va = E.va, o = OTRO[va], a = H.est[va], b = H.est[o], corre = a.girando ? va : o, n = z.L * 4; E.p += dt * bpmDe(corre) / 60 * (corre === o ? 1 / z.k : 1);
    if (!adentro && E.p > -1.1) { adentro = true; callado = H.ahora() + 0.4; H.orden(o, { o: 'entrar', b: z.b0 * 4, a: z.a0 * 4, junto: z.tipo === 'mezcla' }); }
    if (adentro && H.ahora() > callado) { // ¿pausaste alguna?
      if (!b.girando) { soltarUnion(); return; } if (!a.girando && E.p < n) E.p += dt * 14; else if (z.tipo === 'mezcla' && !b.bucle) { const e = (H.fase(o) - z.b0 * 4) / z.k - E.p; if (Math.abs(e) < 2) E.p += e * 0.1; } // el reloj de la unión es la canción que entra
    }
    const p = E.p, u = n ? entre(p / n, 0, 1) : p < 0 ? 0 : 1, va0 = aSuLado(va), cr = x => mover('cruce', null, va0 ? 1 - x : x, dt);
    if (z.tipo === 'mezcla') {
      const m = n / 2, cambio = p - m + 0.5; cr(punto(CRUCE, u)); mover('gra', o, 0.5 * parejo(cambio), dt); mover('gra', va, base.gra * parejo(1 - cambio), dt); for (const k of ['med', 'alt']) { mover(k, o, punto(ENTRA[k], u), dt); mover(k, va, base[k] * punto(SALE[k], u), dt); } mover('fil', va, base.fil + (0.74 - base.fil) * entre((u - 0.62) / 0.38, 0, 1), dt);
    } else if (z.tipo === 'eco') {
      if (p < 0) { mover('eco', va, 0.85 * entre((p + 4) / 3, 0, 1), dt); mover('fil', va, base.fil + (0.72 - base.fil) * entre((p + 4) / 4, 0, 1), dt); const s = -p * 60 / bpmDe(va); if (!cortado && s < 0.22) { cortado = true; mover('cruce', null, 1 - va0, dt, 0, H.ahora() + Math.max(0, s - 0.012)); } } // el corte se deja agendado, para que caiga justo
    } else { cr(punto(CRUCE, u)); mover('gra', va, base.gra * parejo((0.6 - u) / 0.2), dt); mover('gra', o, 0.5 * parejo((u - 0.4) / 0.2), dt); }
    if (p >= n + (z.tipo === 'eco' ? 0.3 : 0)) { if (oye(va)) { E.p = n + 0.3; return; } /* tienes tú el crossfader: espero */ H.orden(va, { o: 'pausar' }); a.girando = false; if (z.tipo === 'eco') libre = H.ahora() + 4; relevo(o); }
  }
  /* le toca al otro plato: el que salió vuelve a cero y espera la que sigue */
  function relevo(o) {
    const t = H.est[o], k = E.cola.indexOf(t.pista), z = E.plan; rejillaDeSiempre(o); if (pedida === t.pista) pedida = null; if (k >= 0) E.i = k; reposo.set(OTRO[o], NEUTRO); reposo.delete(o); E.va = o; E.entro = z && z.b === t.pista ? z.b0 + Math.round(z.L * z.k) : Math.max(0, H.fase(o) / 4); E.plan = null; E.etapa = 'suena'; cuenta = 0; subida = null; callado = H.ahora() + 0.25; vuelta = Math.abs(t.tempo - 1) > 0.0005 ? { de: t.tempo, p: 0, t: 0 } : null; H.cambio();
  }
  /* pausaste la que venía entrando: se deshace la unión y se busca otro momento */
  function soltarUnion() { const va = E.va; rejillaDeSiempre(va); reposo.set(OTRO[va], NEUTRO); reposo.set(va, { alt: base.alt, med: base.med, gra: base.gra, fil: base.fil, eco: base.eco }); mover('cruce', null, aSuLado(va)); E.plan = null; E.etapa = 'suena'; subida = null; callado = H.ahora() + 0.3; H.cambio(); }
  /* no alcanzó a haber unión: entra apenas se puede */
  function directo(dt) {
    const va = E.va, o = OTRO[va], n = cual(), b = H.est[o]; if (!n) { parar(); return; } if (b.pista !== n && !b.cargando) { H.cargar(o, n); return; } if (b.pista !== n || b.cargando || !b.largo) return;
    const z = planear(H.est[va].pista, n, { desde: 1e6, corta: E.corta }); E.plan = z; for (const k in NEUTRO) mover(k, o, NEUTRO[k]); mover('vol', o, volPara(n, va)); mover('cruce', null, aSuLado(o)); enSuSitio(o, z ? z.b0 : 0); b.girando = true; b.tempo = 1; relevo(o); callado = H.ahora() + 0.6;
  }
  function fallo(t) { if (!E.on) return false; malas.add(t); if (pedida === t) pedida = null; E.plan = null; if (E.etapa === 'carga') { const n = E.cola.find(x => !malas.has(x)); if (n) { E.i = E.cola.indexOf(n); H.cargar(E.va, n); } else parar(); } return E.on && !!(E.etapa === 'carga' || cual()); }
  function info() {
    const a = H.est[E.va], r = { on: E.on, etapa: E.etapa, va: E.va, otro: OTRO[E.va], suena: a.pista, sigue: E.on ? E.etapa === 'mezcla' && E.plan ? E.plan.b : cual() : null, plan: E.plan, falta: null, u: 0 }; if (!E.on) return r; if (E.etapa === 'mezcla') r.u = E.plan.L ? entre(E.p / (E.plan.L * 4), 0, 1) : entre((E.p + 4) / 4, 0, 1);
    else if (E.plan && E.etapa === 'suena' && !a.cargando) { const f = H.fase(E.va), m = E.plan.a0 * 4; r.falta = a.bucle ? null : Math.max(0, (m - f) * 60 / bpmDe(E.va)); r.u = entre((f - E.entro * 4) / Math.max(1, m - E.entro * 4), 0, 1); } return r;
  }
  /* estabas mezclando tú, o la pausaste: la mesa vuelve a tomar los controles */
  function seguir() {
    if (!E.on) return; const va = E.va, o = OTRO[va], a = H.est[va], b = H.est[o]; tuyo.clear(); if (E.etapa === 'pausa') { H.orden(va, { o: 'tocar' }); callado = H.ahora() + 0.3; return; } if (E.etapa !== 'mano') return;
    const queda = b.girando && (!a.girando || H.mez[o].vol * lado(o) > H.mez[va].vol * lado(va)) ? o : va, sale = OTRO[queda]; if (H.est[sale].girando) H.orden(sale, { o: 'pausar' }); H.est[sale].girando = false; if (queda !== va) relevo(o); else { reposo.set(o, NEUTRO); E.etapa = 'suena'; E.plan = null; callado = H.ahora() + 0.3; } H.cambio();
  }
  const preparar = h => { H = h; };

  return { perfil, planear, ordenar, rejillaEn, posDe, barraEn, otraCuenta, seguro, razon, firmeza, firmeEn, preparar, empezar, parar, seguir, ahora, saltar, pedir, lista, paso, toco, fallo, info, get on() { return E.on; }, get corta() { return E.corta; }, set corta(v) { E.corta = v; if (E.etapa === 'suena') E.plan = null; }, get E() { return E; } };
})();
if (typeof module !== 'undefined') module.exports = Auto;
