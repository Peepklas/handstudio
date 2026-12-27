/* trabajador.js: hace el trabajo pesado aparte (crear música y analizar canciones)
   para que la mesa nunca se trabe. */
'use strict';
importScripts('temas.js', 'analisis.js', 'estirar.js', 'memoria.js');

const a16 = x => { const y = new Int16Array(x.length); for (let i = 0; i < x.length; i++) { const v = x[i]; y[i] = (v > 1 ? 1 : v < -1 ? -1 : v) * 32767; } return y; }, de16 = x => { const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = x[i] / 32767; return y; };
/* dónde cae cada golpe de la canción: con eso el plato puede cambiarle el tempo sin cambiarle el tono */
const golpesDe = (L, R, sr) => { const m = new Float32Array(L.length); for (let i = 0; i < m.length; i++) m[i] = L[i] + R[i]; return Int32Array.from(Estirar.golpes(m, sr)); };
/* un tema incluido. Los del comienzo se guardan ya hechos, y en la próxima visita salen de ahí */
async function tema(m) {
  try {
    const g = m.guarda ? await Memoria.temaListo(m.id, m.sr, Temas.HECHO) : null, t = g ? { L: de16(g.L), R: de16(g.R), bpm: g.bpm, inicio: g.ini, marcas: g.marcas } : Temas.generar(m.id, m.sr), o = g ? g.onda : Analisis.onda(t.L, t.R, m.sr), golpes = g && g.golpes || golpesDe(t.L, t.R, m.sr);
    const copia = m.guarda && !(g && g.golpes) ? { id: m.id, ver: Temas.HECHO, sr: m.sr, L: g ? g.L : a16(t.L), R: g ? g.R : a16(t.R), bpm: t.bpm, ini: t.inicio, marcas: t.marcas, golpes, onda: { ...o, todo: o.todo.slice(), graves: o.graves.slice(), agudos: o.agudos.slice() } } : null;
    self.postMessage({ n: m.n, L: t.L, R: t.R, bpm: t.bpm, ini: t.inicio, marcas: t.marcas, golpes, onda: o }, [t.L.buffer, t.R.buffer, o.todo.buffer, o.graves.buffer, o.agudos.buffer]);
    if (copia) Memoria.guardarTemaListo(copia);
  } catch (err) { self.postMessage({ n: m.n, error: String(err && err.message || err) }); }
}
/* los loops y golpes que vienen con los pads: también se hacen una sola vez */
async function pads(m) {
  try {
    const con = f => { const ya = new Map(), una = x => ya.get(x) || (ya.set(x, f(x)), ya.get(x)); return l => l.map(b => ({ ...b, L: una(b.L), R: una(b.R) })); }; // los que son iguales a los dos lados se guardan una vez
    const g = await Memoria.temaListo('pads', m.sr, Temas.HECHO), p = g ? { bpm: g.bpm, bucles: con(de16)(g.bucles), golpes: con(de16)(g.golpes) } : Temas.generarPads(m.sr), copia = g ? null : { id: 'pads', ver: Temas.HECHO, sr: m.sr, bpm: p.bpm, bucles: con(a16)(p.bucles), golpes: con(a16)(p.golpes) };
    self.postMessage({ n: m.n, pads: p }, [...new Set(p.bucles.concat(p.golpes).flatMap(b => [b.L.buffer, b.R.buffer]))]); if (copia) Memoria.guardarTemaListo(copia);
  } catch (err) { self.postMessage({ n: m.n, error: String(err && err.message || err) }); }
}

self.onmessage = e => {
  const m = e.data;
  try {
    if (m.tipo === 'tema') {
      tema(m);
    } else if (m.tipo === 'pads') {
      pads(m);
    } else if (m.tipo === 'juego') {
      const b = Temas.generarPads(m.sr, m.bpm).bucles; self.postMessage({ n: m.n, bucles: b }, [...new Set(b.flatMap(x => [x.L.buffer, x.R.buffer]))]);
    } else if (m.tipo === 'corte') { // un pedazo de canción, listo para un pad: en su tempo o en otro
      const f = x => { const y = new Float32Array(x.length); for (let i = 0; i < x.length; i++) y[i] = x[i] / 32767; return y; }, k = m.sr / m.srF; let L = f(m.L), R = f(m.R), antes = m.antes, dura = m.dura;
      if (k !== 1) { L = Estirar.remuestrear(L, k); R = Estirar.remuestrear(R, k); antes = Math.round(antes / k); dura = Math.round(dura / k); }
      const s = Estirar.estirar(L, R, m.srF, antes, dura, m.r, m.bucle); self.postMessage({ n: m.n, L: s.L, R: s.R }, [s.L.buffer, s.R.buffer]);
    } else if (m.tipo === 'marcado') { // seguiste el ritmo con el dedo
      self.postMessage({ n: m.n, ...Analisis.marcado(m.toques, m.golpes, m.sr, m.largo) });
    } else if (m.tipo === 'golpes') { // una canción guardada antes de que se midieran sus golpes y su volumen
      self.postMessage({ n: m.n, L: m.L, R: m.R, golpes: golpesDe(m.L, m.R, m.sr), ...Analisis.volumen(m.L, m.R, m.sr) }, [...new Set([m.L.buffer, m.R.buffer])]);
    } else if (m.tipo === 'analizar') {
      const o = Analisis.onda(m.L, m.R, m.sr), golpes = golpesDe(m.L, m.R, m.sr), r = Analisis.medir(m.L, m.R, m.sr, golpes);
      self.postMessage({ n: m.n, L: m.L, R: m.R, ...r, golpes, ...Analisis.volumen(m.L, m.R, m.sr), nota: m.nota ? undefined : Analisis.tono(m.L, m.R, m.sr), onda: o }, [...new Set([m.L.buffer, m.R.buffer, o.todo.buffer, o.graves.buffer, o.agudos.buffer])]);
    }
  } catch (err) { self.postMessage({ n: m.n, error: String(err && err.message || err) }); }
};
