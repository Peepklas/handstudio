/* tonos.js: los nombres de los tonos y cuáles combinan entre sí.
   Van de 0 a 23: de 0 a 11 los mayores, desde Do; de 12 a 23 los menores. -1 es que no se sabe. */
const Tonos = (() => {
  'use strict';
  const NOMBRES = ['Do', 'Do♯', 'Re', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'La♭', 'La', 'Si♭', 'Si'], mod = (a, b) => ((a % b) + b) % b;
  const nombre = n => n >= 0 && n < 24 ? NOMBRES[n % 12] + '\u00a0' + (n > 11 ? 'menor' : 'mayor') : '';
  const numero = t => { const [a, b] = String(t || '').split(/[\s\u00a0]+/), i = NOMBRES.indexOf(a); return i < 0 || !/^(mayor|menor)$/.test(b) ? -1 : i + (b === 'menor' ? 12 : 0); };
  /* el de una canción: el que se midió, o el que traen escrito los temas incluidos */
  const de = t => !t ? -1 : t.nota !== undefined && t.nota !== null ? t.nota : numero(t.tono);
  /* Los doce tonos forman una rueda en que los vecinos comparten casi todas sus notas. Cada menor va en el mismo lugar que su relativo mayor.
     0: el mismo o su relativo · 1: vecinos, suenan bien juntos · de 2 para arriba se van peleando · null: no se sabe */
  const lugar = n => mod((n % 12 + (n > 11 ? 3 : 0)) * 7, 12);
  function lejos(a, b, corre = 0) { // corre: cuántos semitonos se movió la segunda, si al cambiar el tempo también cambia el tono
    if (a < 0 || b < 0) return null; const s = Math.round(corre); if (Math.abs(corre - s) > 0.3) return 6; const d = mod(lugar(a) - lugar(mod(b % 12 + s, 12) + (b > 11 ? 12 : 0)), 12); return Math.min(d, 12 - d);
  }
  return { NOMBRES, nombre, numero, de, lugar, lejos };
})();
if (typeof module !== 'undefined') module.exports = Tonos;
