/* estudio-musica.js: lo que el estudio sabe de música. Los sonidos, los tonos, los estilos con que se puede partir,
   las ideas nuevas y el orden de una canción. No dibuja ni suena: solo entrega notas y recetas. */
(function (g) {
  'use strict';
  const mod = (a, b) => ((a % b) + b) % b, entre = (x, a, b) => x < a ? a : x > b ? b : x;
  const azar = s => { let a = s >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

  /* ---------- golpes ----------
     Se calculan una vez en segundo plano. n: nombre, g: grupo, v: volumen con que entra, f: cómo se hace */
  const largo = (sr, s) => [s * sr | 0, new Float32Array(s * sr | 0)];
  const extra = { // los que no estaban en la mesa de DJ
    aro(H, sr, o) { const p = { tono: 1720, cola: 0.018, cuerpo: 0.5, ...o }, [n, s] = largo(sr, 0.12), f = new H.Filtro(sr), r = H.azar(3); f.fijar(p.tono * 1.6, 3); for (let i = 0; i < n; i++) { const t = i / sr; f.paso((r() * 2 - 1) * Math.exp(-t / 0.003)); s[i] = (Math.sin(6.2832 * p.tono * t) * Math.exp(-t / p.cola) * 0.7 + Math.sin(6.2832 * p.tono * 0.44 * t) * Math.exp(-t / (p.cola * 1.4)) * p.cuerpo + f.bp * 1.4) * Math.min(1, t / 0.0003); } return [s, s]; },
    chasquido(H, sr) { const sal = []; for (let c = 0; c < 2; c++) { const [n, s] = largo(sr, 0.2), f = new H.Filtro(sr), h = new H.Filtro(sr), r = H.azar(61 + c); f.fijar(2300, 2.2); h.fijar(1100, 0.7); for (let i = 0; i < n; i++) { const t = i / sr, e = Math.exp(-Math.abs(t - 0.012) / 0.003) * 0.6 + (t > 0.018 ? Math.exp(-(t - 0.018) / 0.022) : 0); f.paso((r() * 2 - 1) * e); h.paso(f.bp * 1.8); s[i] = h.hp; } sal.push(s); } return sal; },
    pandereta(H, sr) { const a = H.platillo(sr, { dur: 0.2, cola: 0.045, corte: 6200, metal: 0.85 }), b = H.sonajero(sr, { dur: 0.2, sube: 0.004, cola: 0.04, tono: 8200 }); return a.map(x => x.map((v, i) => v * 0.8 + (b[0][i] || 0) * 0.7)); },
    plato(H, sr, o) { const p = { dur: 1.9, cola: 0.55, corte: 4200, golpe: 0, ...o }, s = H.platillo(sr, { dur: p.dur, cola: p.cola, corte: p.corte, metal: 0.55 }); if (p.golpe) for (const x of s) for (let i = 0; i < x.length; i++) { const t = i / sr; x[i] = x[i] * 0.8 + Math.sin(6.2832 * 3150 * t + Math.sin(6.2832 * 4720 * t) * 1.4) * Math.exp(-t / 0.09) * p.golpe; } return s; },
    laser(H, sr) { const [n, s] = largo(sr, 0.35); let a = 0; for (let i = 0; i < n; i++) { const t = i / sr; a += (180 + 3400 * Math.exp(-t / 0.05)) / sr; s[i] = Math.sin(6.2832 * a) * Math.exp(-t / 0.1) * 0.8; } return [s, s]; },
    cajaSucia(H, sr) { const x = H.caja(sr, { dur: 0.3, tono: 172, cola: 0.085, ruido: 0.9, brillo: 1700 }); return x.map(s => { let z = 0, k = 0; return s.map((v, i) => { if (i % 3 === 0) k = Math.round(v * 40) / 40; z += (k - z) * 0.5; return z; }); }); }
  };
  const G = (id, n, g, v, f) => ({ id, n, g, v, f });
  const GOLPES = [
    G('bombo', 'Bombo redondo', 'Bombos', 0.88, (H, s) => H.bombo(s, {})),
    G('bombo-seco', 'Bombo seco', 'Bombos', 0.88, (H, s) => H.bombo(s, { dur: 0.28, grave: 54, alto: 210, caida: 0.022, cola: 0.075, golpe: 1.3, empuje: 2.2 })),
    G('bombo-profundo', 'Bombo profundo', 'Bombos', 0.88, (H, s) => H.bombo(s, { dur: 0.65, grave: 43, alto: 125, caida: 0.045, cola: 0.27, golpe: 0.6, empuje: 1.6 })),
    G('bombo-duro', 'Bombo duro', 'Bombos', 0.86, (H, s) => H.bombo(s, { dur: 0.45, grave: 49, alto: 270, caida: 0.03, cola: 0.17, golpe: 1.5, empuje: 3.4 })),
    G('bombo-trap', 'Bombo trap', 'Bombos', 0.86, (H, s) => H.bombo(s, { dur: 0.24, grave: 58, alto: 320, caida: 0.018, cola: 0.055, golpe: 1.4, empuje: 2.6 })),
    G('bombo-viejo', 'Bombo de disco viejo', 'Bombos', 0.86, (H, s) => { const [x] = H.bombo(s, { dur: 0.3, grave: 61, alto: 105, caida: 0.02, cola: 0.1, golpe: 0.5, empuje: 2.8 }), f = new H.Filtro(s); f.fijar(3200, 0.7); const y = x.map(v => { f.paso(v); return f.lp; }); return [y, y]; }),
    G('palmas', 'Palmas', 'Cajas y palmas', 0.68, (H, s) => H.palmas(s, {})),
    G('palmas-largas', 'Palmas grandes', 'Cajas y palmas', 0.66, (H, s) => H.palmas(s, { dur: 0.55, cola: 0.15, tono: 1100, cuerpo: 0.25 })),
    G('caja', 'Caja', 'Cajas y palmas', 0.7, (H, s) => H.caja(s, {})),
    G('caja-dembow', 'Caja dembow', 'Cajas y palmas', 0.72, (H, s) => H.caja(s, { dur: 0.17, tono: 262, cola: 0.042, ruido: 0.55, brillo: 3300 })),
    G('caja-trap', 'Caja trap', 'Cajas y palmas', 0.7, (H, s) => H.caja(s, { dur: 0.22, tono: 224, cola: 0.055, ruido: 1.15, brillo: 4200 })),
    G('caja-grande', 'Caja grande', 'Cajas y palmas', 0.72, (H, s) => H.caja(s, { dur: 0.46, tono: 178, cola: 0.13, ruido: 1.1, brillo: 2100 })),
    G('caja-vieja', 'Caja de disco viejo', 'Cajas y palmas', 0.7, (H, s) => extra.cajaSucia(H, s)),
    G('aro', 'Aro', 'Cajas y palmas', 0.55, (H, s) => extra.aro(H, s)),
    G('chasquido', 'Chasquido de dedos', 'Cajas y palmas', 0.62, (H, s) => extra.chasquido(H, s)),
    G('platillo', 'Platillo cerrado', 'Platillos', 0.5, (H, s) => H.platillo(s, {})),
    G('platillo-fino', 'Platillo fino', 'Platillos', 0.5, (H, s) => H.platillo(s, { dur: 0.05, cola: 0.011, corte: 9200, metal: 0.35 })),
    G('platillo-medio', 'Platillo a medio abrir', 'Platillos', 0.46, (H, s) => H.platillo(s, { dur: 0.16, cola: 0.045 })),
    G('platillo-abierto', 'Platillo abierto', 'Platillos', 0.46, (H, s) => H.platillo(s, { dur: 0.42, cola: 0.12 })),
    G('ride', 'Ride', 'Platillos', 0.42, (H, s) => extra.plato(H, s, { dur: 1.1, cola: 0.3, corte: 5600, golpe: 0.32 })),
    G('crash', 'Crash', 'Platillos', 0.5, (H, s) => extra.plato(H, s, {})),
    G('sonajero', 'Sonajero', 'Platillos', 0.5, (H, s) => H.sonajero(s, {})),
    G('pandereta', 'Pandereta', 'Platillos', 0.48, (H, s) => extra.pandereta(H, s)),
    G('conga-aguda', 'Conga aguda', 'Percusión', 0.58, (H, s) => H.parche(s, { tono: 330, cola: 0.07, golpe: 0.35 })),
    G('conga-grave', 'Conga grave', 'Percusión', 0.6, (H, s) => H.parche(s, { tono: 208, cola: 0.1, golpe: 0.25 })),
    G('bongo', 'Bongó', 'Percusión', 0.55, (H, s) => H.parche(s, { dur: 0.18, tono: 470, cola: 0.045, golpe: 0.4 })),
    G('timbal', 'Timbal', 'Percusión', 0.58, (H, s) => H.parche(s, { dur: 0.3, tono: 400, baja: 0.08, cola: 0.07, golpe: 0.9 })),
    G('tom-alto', 'Tom alto', 'Percusión', 0.66, (H, s) => H.parche(s, { dur: 0.42, tono: 168, baja: 0.5, cola: 0.13, golpe: 0.35 })),
    G('tom-bajo', 'Tom bajo', 'Percusión', 0.7, (H, s) => H.parche(s, { dur: 0.55, tono: 98, baja: 0.55, cola: 0.18, golpe: 0.3 })),
    G('cencerro', 'Cencerro', 'Percusión', 0.5, (H, s) => H.cencerro(s, 73, { dur: 0.4, cola: 0.09 })),
    G('clave', 'Clave', 'Percusión', 0.52, (H, s) => extra.aro(H, s, { tono: 2480, cola: 0.026, cuerpo: 0.05 })),
    G('madera', 'Caja china', 'Percusión', 0.55, (H, s) => H.parche(s, { dur: 0.14, tono: 860, baja: 0.1, cola: 0.03, golpe: 0.2 })),
    G('guiro', 'Güiro largo', 'Percusión', 0.5, (H, s) => H.guiro(s, 0.17)),
    G('guiro-corto', 'Güiro corto', 'Percusión', 0.5, (H, s) => H.guiro(s, 0.06, { tono: 5000 })),
    G('subida', 'Subida', 'Efectos', 0.5, (H, s) => H.subida(s, 3.6)),
    G('impacto', 'Impacto', 'Efectos', 0.7, (H, s) => H.impacto(s, {})),
    G('bocina', 'Bocina', 'Efectos', 0.5, (H, s) => H.bocina(s)),
    G('sirena', 'Sirena', 'Efectos', 0.45, (H, s) => H.sirena(s)),
    G('laser', 'Láser', 'Efectos', 0.45, (H, s) => extra.laser(H, s)),
    G('crujido', 'Disco viejo', 'Efectos', 0.4, (H, s) => H.crujido(s, 6))
  ];

  /* ---------- instrumentos ----------
     t: tipo de motor, p: cómo suena, v: volumen, o: nota donde queda cómodo, e y s: eco y sala con que entra */
  const I = (id, n, g, t, v, o, p, m) => ({ id, n, g, t, v, o, p, ...m });
  const INSTRUMENTOS = [
    I('bajo-redondo', 'Bajo redondo', 'Bajos', 'sub', 0.72, 38, { onda: 0, corte: 230, abre: 520, cae: 0.1, q: 1.1, sub: 0.85, sigue: 0.2, empuje: 1.3, decae: 0.5, sosten: 0.8, sale: 0.04, uno: true }),
    I('bajo-808', 'Bajo 808', 'Bajos', 'ocho', 0.78, 36, { empuje: 2, decae: 0.75, caeI: 0.03 }),
    I('bajo-808-sucio', 'Bajo 808 sucio', 'Bajos', 'ocho', 0.66, 36, { empuje: 2.6, sucio: 0.45, decae: 0.8 }),
    I('bajo-club', 'Bajo de club', 'Bajos', 'fm', 0.7, 38, { razon: 2, indice: 1.5, caeI: 0.09, decae: 0.3, sosten: 0.25, sale: 0.05, uno: true }),
    I('bajo-dedo', 'Bajo con los dedos', 'Bajos', 'cuerda', 0.86, 38, { dura: 2.4, apaga: 0.62, brillo: 0.22, sale: 0.06, uno: true }),
    I('bajo-acido', 'Bajo ácido', 'Bajos', 'sub', 0.6, 38, { onda: 0, corte: 300, abre: 1900, cae: 0.09, q: 6, sigue: 0.4, empuje: 1.7, sale: 0.02, uno: true, desliza: 0.03 }),
    I('bajo-reese', 'Bajo oscuro', 'Bajos', 'sub', 0.66, 38, { onda: 0, voces: 3, desafine: 0.011, ancho: 0.45, corte: 420, abre: 260, cae: 0.4, q: 1.2, sub: 0.7, empuje: 1.4, sale: 0.09, uno: true }),
    I('bajo-pulso', 'Bajo retro', 'Bajos', 'sub', 0.62, 40, { onda: 1, corte: 380, abre: 1300, cae: 0.12, q: 1.4, sub: 0.5, sosten: 0.7, decae: 0.3, sale: 0.03, uno: true }),
    I('piano', 'Piano', 'Teclas', 'armonicos', 0.74, 62, { partes: [1, 0.62, 0.38, 0.3, 0.2, 0.13, 0.09, 0.06, 0.04, 0.03], caen: 1.5, duro: 0.75, golpe: 0.1, estira: 0.00035, decae: 6, sale: 0.13 }, { s: 0.3 }),
    I('piano-electrico', 'Piano eléctrico', 'Teclas', 'fm', 0.62, 62, { razon: 1, indice: 1.15, caeI: 0.3, brillo: 0.1, decae: 1, sosten: 0, sale: 0.16 }, { s: 0.3 }),
    I('organo', 'Órgano', 'Teclas', 'armonicos', 0.5, 62, { partes: [0.8, 1, 0.7, 0.35, 0, 0.22, 0, 0.16], caen: 0, sosten: 1, sube: 0.006, sale: 0.05, golpe: 0.05 }, { s: 0.25 }),
    I('acordeon', 'Acordeón', 'Teclas', 'sub', 0.5, 67, { onda: 1, voces: 2, desafine: 0.0045, ancho: 0.5, corte: 2600, q: 0.8, sube: 0.018, sale: 0.05 }, { s: 0.25 }),
    I('clavinet', 'Clavinete', 'Teclas', 'cuerda', 0.7, 60, { dura: 0.7, apaga: 0.12, brillo: 1, empuje: 0.35, sale: 0.03 }),
    I('campanas', 'Campanas', 'Teclas', 'fm', 0.5, 76, { razon: 3.51, indice: 1.8, caeI: 0.35, decae: 0.7, sale: 0.5 }, { e: 0.35, s: 0.45 }),
    I('marimba', 'Marimba', 'Teclas', 'fm', 0.66, 67, { razon: 3.99, indice: 1.1, caeI: 0.035, decae: 0.2, sale: 0.18 }, { s: 0.3 }),
    I('kalimba', 'Kalimba', 'Teclas', 'fm', 0.64, 72, { razon: 5.4, indice: 0.9, caeI: 0.03, decae: 0.38, sale: 0.35 }, { e: 0.25, s: 0.35 }),
    I('caja-musica', 'Caja de música', 'Teclas', 'armonicos', 0.5, 79, { partes: [1, 0.5, 0.24], razones: [1, 4.02, 9.1], caen: 0.7, duro: 0.3, decae: 3, sale: 0.6 }, { s: 0.45 }),
    I('acorde-house', 'Acorde house', 'Acordes', 'sub', 0.56, 62, { onda: 0, voces: 3, desafine: 0.006, corte: 850, abre: 2700, cae: 0.13, q: 1, sigue: 0.15, decae: 0.5, sosten: 0.6, sale: 0.09 }, { e: 0.3, s: 0.35 }),
    I('acorde-garage', 'Acorde garage', 'Acordes', 'armonicos', 0.54, 62, { partes: [1, 0.5, 0.62, 0.2, 0.12, 0.1], caen: 0.35, golpe: 0.15, decae: 1.2, sosten: 0, sale: 0.05 }, { e: 0.25, s: 0.3 }),
    I('colchon', 'Colchón suave', 'Acordes', 'sub', 0.52, 62, { onda: 0, voces: 3, desafine: 0.008, ancho: 1, corte: 900, abre: 500, cae: 1.2, q: 0.7, sube: 0.35, sale: 0.6 }, { s: 0.5 }),
    I('cuerdas', 'Cuerdas', 'Acordes', 'sub', 0.5, 62, { onda: 0, voces: 3, desafine: 0.007, ancho: 1, corte: 2100, abre: 400, cae: 0.8, q: 0.7, sube: 0.12, sale: 0.35, vibra: 0.003 }, { s: 0.45 }),
    I('coro', 'Coro', 'Acordes', 'sub', 0.56, 62, { onda: 2, voces: 3, desafine: 0.009, ancho: 1, ruido: 0.03, corte: 1300, q: 2.4, sigue: 0.5, sube: 0.22, sale: 0.5, vibra: 0.004 }, { s: 0.6 }),
    I('cielo', 'Cielo', 'Acordes', 'sub', 0.46, 65, { onda: 0, voces: 5, desafine: 0.012, ancho: 1, corte: 4200, q: 0.7, sube: 0.05, sale: 0.4 }, { e: 0.2, s: 0.5 }),
    I('guitarra', 'Guitarra', 'Cuerdas', 'cuerda', 0.8, 57, { dura: 2.6, apaga: 0.3, brillo: 0.55, sale: 0.12 }, { s: 0.3 }),
    I('guitarra-electrica', 'Guitarra eléctrica', 'Cuerdas', 'cuerda', 0.52, 57, { dura: 4, apaga: 0.34, brillo: 0.7, empuje: 0.8, sale: 0.09, sosten: 0.7 }, { e: 0.25, s: 0.3 }),
    I('arpa', 'Arpa', 'Cuerdas', 'cuerda', 0.78, 69, { dura: 2, apaga: 0.42, brillo: 0.35, sale: 0.5 }, { s: 0.45 }),
    I('sinte-brillante', 'Sintetizador brillante', 'Melodías', 'sub', 0.46, 72, { onda: 0, voces: 5, desafine: 0.01, ancho: 0.9, corte: 3200, abre: 2200, cae: 0.3, q: 0.8, sale: 0.12, vibra: 0.002 }, { e: 0.35, s: 0.35 }),
    I('pluck', 'Pulsado', 'Melodías', 'sub', 0.58, 69, { onda: 0, voces: 2, desafine: 0.005, corte: 500, abre: 4200, cae: 0.07, q: 1.2, decae: 0.18, sosten: 0, sale: 0.14 }, { e: 0.4, s: 0.3 }),
    I('flauta', 'Flauta', 'Melodías', 'fm', 0.56, 74, { razon: 1, indice: 0.32, caeI: 0.6, aire: 0.16, vibra: 0.006, sube: 0.045, decae: 2, sosten: 0.85, sale: 0.09, uno: true }, { e: 0.2, s: 0.4 }),
    I('silbido', 'Silbido', 'Melodías', 'fm', 0.5, 81, { razon: 2, indice: 0.05, caeI: 0.1, aire: 0.06, vibra: 0.009, sube: 0.03, sosten: 1, sale: 0.07, uno: true }, { e: 0.25, s: 0.4 }),
    I('trompetas', 'Trompetas', 'Melodías', 'sub', 0.52, 67, { onda: 0, voces: 3, desafine: 0.004, ancho: 0.6, corte: 700, abre: 2600, cae: 0.35, q: 0.9, sigue: 0.6, sube: 0.025, sosten: 0.85, decae: 0.4, sale: 0.07 }, { s: 0.35 }),
    I('videojuego', 'Videojuego', 'Melodías', 'sub', 0.4, 72, { onda: 1, corte: 9000, q: 0.7, sale: 0.02, vibra: 0.003, uno: true }, { e: 0.25 }),
    I('pitido', 'Pitido', 'Melodías', 'fm', 0.5, 76, { razon: 2.01, indice: 0.7, caeI: 0.05, decae: 0.12, sale: 0.08 }, { e: 0.45, s: 0.3 })
  ];
  const VOZ = { id: 'voz', n: 'Voz', g: 'Voz', t: 'voz', v: 0.8, o: 60, s: 0.2 }; // tu voz: no se elige de la lista, se graba
  const porId = new Map([...GOLPES, ...INSTRUMENTOS, VOZ].map(x => [x.id, x]));

  /* ---------- notas y tonos ---------- */
  const NOMBRES = ['Do', 'Do♯', 'Re', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
  const ESCALAS = { menor: [0, 2, 3, 5, 7, 8, 10], mayor: [0, 2, 4, 5, 7, 9, 11], 'menor armónica': [0, 2, 3, 5, 7, 8, 11], 'dórica': [0, 2, 3, 5, 7, 9, 10], 'frigia': [0, 1, 3, 5, 7, 8, 10], 'pentatónica menor': [0, 3, 5, 7, 10], 'pentatónica mayor': [0, 2, 4, 7, 9] };
  const nota = n => NOMBRES[mod(n, 12)] + ' ' + (Math.floor(n / 12) - 1);
  const enTono = (p, n) => ESCALAS[p.escala].includes(mod(n - p.raiz, 12));
  /* grado 0 es la nota que da nombre al tono, en la octava 4 */
  const deGrado = (p, k) => { const e = ESCALAS[p.escala]; return 60 + p.raiz + e[mod(k, e.length)] + 12 * Math.floor(k / e.length); };
  function aGrado(p, n) { const e = ESCALAS[p.escala], x = n - 60 - p.raiz, o = Math.floor(x / 12), r = mod(x, 12); let m = 0, d = 99; e.forEach((q, i) => { if (Math.abs(q - r) < d) { d = Math.abs(q - r); m = i; } }); return { k: m + o * e.length, resto: r - e[m] }; }
  /* las notas de una canción pasan a otro tono: cada una conserva su lugar en la escala */
  function cambiarTono(p, raiz, escala) { const a = { raiz: p.raiz, escala: p.escala }, salto = mod(raiz - p.raiz + 6, 12) - 6, b = { raiz: p.raiz + salto, escala }; const mapa = n => { const { k, resto } = aGrado(a, n); if (ESCALAS[a.escala].length !== ESCALAS[escala].length) { const z = n + salto; let m = z, d = 99; for (let q = z - 3; q <= z + 3; q++) if (enTono({ raiz, escala }, q) && Math.abs(q - z) < d) { d = Math.abs(q - z); m = q; } return m; } return deGrado(b, k) + resto; }; for (const q of p.patrones) for (const id in q.notas) if (!esGolpe(p.canales.find(c => c.id === id))) q.notas[id] = q.notas[id].map(x => ({ ...x, n: entre(mapa(x.n), 12, 108) })); for (const q of p.patrones) for (const x of q.tomas || []) { const t = entre((x.tono || 0) + salto, -12, 12); if (t) x.tono = t; else delete x.tono; } p.raiz = raiz; p.escala = escala; }
  const esGolpe = c => !!c && !(porId.get(c.son) || {}).t; // los golpes y los sonidos tuyos se tocan en cuadros; los instrumentos, con notas

  /* acorde de un grado, con sus notas juntas alrededor de una altura */
  const acorde = (p, k, tam, centro) => { const l = []; for (let q = 0; q < tam; q++) { let n = deGrado(p, k + q * 2); while (n > centro + 6) n -= 12; while (n <= centro - 6) n += 12; l.push(n); } return [...new Set(l)].sort((a, b) => a - b); };

  /* ---------- estilos ----------
     Los cuadros se escriben como texto: X fuerte, x normal, o suave, - muy suave, y 2, 3 o 4 un redoble. Notas: [paso, largo, grado]; el bajo cuenta desde la raíz de cada acorde */
  const FZA = { X: 1, x: 0.8, o: 0.56, '-': 0.34 };
  const cuadros = (t, n = 60) => [...t].map((c, i) => c === '.' ? null : /[2-8]/.test(c) ? { t: i, l: 1, n, v: 0.72, r: +c } : { t: i, l: 1, n, v: FZA[c] }).filter(Boolean);
  const TRESILLO = [[0, 2.6, 0], [3, 2.6, 0], [6, 1.6, 0], [8, 2.6, 0], [11, 2.6, 0], [14, 1.6, 4]];
  const ESTILOS = [
    { id: 'regueton', n: 'Reggaetón', bpm: 94, raiz: 9, escala: 'menor', prog: [0, 5, 2, 6], tam: 3, color: 1,
      bat: [['bombo-seco', 'X...X...X...X...'], ['caja-dembow', '...X..X....X..X.'], ['platillo', 'o.x.o.x.o.x.o.x.', 0.52], ['sonajero', '-.o.-.o.-.o.-.o.', 0.48], ['conga-aguda', '..........o..o.o', 0.4]],
      bajo: ['bajo-redondo', TRESILLO], aco: ['pluck', [[0, 2.6], [3, 2.6], [6, 1.8], [11, 2.6], [14, 1.8]], 0.7], mel: ['flauta', [[0, 3, 4], [3, 3, 4], [6, 2, 2], [8, 3, 4], [11, 3, 5], [14, 2, 4], [16, 3, 2], [19, 3, 2], [22, 2, 0], [24, 6, 2], [32, 3, 4], [35, 3, 4], [38, 2, 2], [40, 3, 6], [43, 3, 5], [46, 2, 4], [48, 3, 3], [51, 3, 3], [54, 2, 1], [56, 6, 3], [62, 2, 2]]] },
    { id: 'trap', n: 'Trap', bpm: 140, raiz: 2, escala: 'menor', prog: [0, 0, 5, 6], tam: 3, color: 6,
      bat: [['bombo-trap', 'X......x..X.....X..x......X.....'], ['caja-trap', '........X...............X.......'], ['palmas', '........x...............x......o', 0.5], ['platillo-fino', 'x.x.x.x.x.x.x.3.x.x.x.x.2.x.4.x.'], ['platillo-abierto', '..............x.................', 0.5]],
      bajo: ['bajo-808', [[0, 6, 0], [7, 2.8, 0], [10, 5.6, 0], [16, 2.8, 0], [19, 6.6, 0], [26, 5.6, 4]]], aco: ['coro', [[0, 16]], 0.5], mel: ['campanas', [[0, 2, 7], [2, 2, 4], [4, 2, 2], [6, 2, 4], [8, 2, 6], [10, 2, 4], [12, 4, 5], [16, 2, 7], [18, 2, 4], [20, 2, 2], [22, 2, 4], [24, 2, 8], [26, 2, 7], [28, 4, 4], [32, 2, 7], [34, 2, 5], [36, 2, 2], [38, 2, 5], [40, 2, 9], [42, 2, 8], [44, 4, 7], [48, 2, 6], [50, 2, 5], [52, 2, 3], [54, 2, 5], [56, 6, 6]]] },
    { id: 'house', n: 'House', bpm: 124, raiz: 9, escala: 'menor', prog: [0, 0, 5, 6], tam: 5, color: 0,
      bat: [['bombo', 'X...X...X...X...'], ['palmas', '....X.......X...'], ['platillo-abierto', '..x...x...x...x.', 0.54], ['sonajero', 'x-o-x-o-x-o-x-o-', 0.52], ['conga-aguda', '......o...o....o', 0.42]],
      bajo: ['bajo-club', [[2, 1.6, 0], [5, 0.8, 0], [7, 0.9, 7], [10, 1.6, 0], [13, 0.9, 4], [15, 0.8, 7]]], aco: ['acorde-house', [[3, 1.5], [6, 1.5], [10, 1.2], [13, 1.6]]], mel: ['kalimba', [[0, 2, 4], [3, 2, 3], [6, 2, 2], [8, 4, 0], [14, 2, 2], [16, 3, 3], [19, 3, 2], [22, 2, 0], [24, 4, -1], [30, 2, 0], [32, 2, 4], [35, 2, 3], [38, 2, 2], [40, 4, 7], [46, 2, 6], [48, 3, 4], [51, 3, 3], [54, 2, 1], [56, 6, 3]]] },
    { id: 'techno', n: 'Techno', bpm: 132, raiz: 5, escala: 'frigia', prog: [0, 0, 0, 1], tam: 3, color: 4,
      bat: [['bombo-duro', 'X...X...X...X...'], ['platillo-abierto', '..x...x...x...x.', 0.56], ['aro', '...x..x....x..o.', 0.46], ['platillo-fino', 'xoxoxoxoxoxoxoxo', 0.5], ['palmas', '....o.......o...', 0.45]],
      bajo: ['bajo-acido', [[1, 0.8, 0], [2, 0.8, 0], [3, 0.8, 7], [5, 0.8, 0], [6, 0.8, 7], [7, 0.8, 0], [9, 0.8, 0], [10, 0.8, 1], [11, 0.8, 0], [13, 0.8, 7], [14, 0.8, 0], [15, 0.8, 6]]], aco: ['acorde-garage', [[3, 1], [11, 1]], 0.62], mel: ['pitido', [[0, 1, 4], [3, 1, 0], [6, 1, 1], [9, 1, 4], [12, 1, 0], [15, 1, 1], [18, 1, 4], [21, 1, 0], [24, 1, 1], [27, 1, 4], [30, 1, 7], [32, 1, 4], [35, 1, 0], [38, 1, 1], [41, 1, 4], [44, 1, 0], [47, 1, 1], [50, 1, 4], [53, 1, 0], [56, 1, 7], [59, 1, 5], [62, 1, 4]], 0.6] },
    { id: 'lofi', n: 'Lo-fi', bpm: 80, swing: 0.5, raiz: 5, escala: 'mayor', prog: [1, 4, 0, 5], tam: 4, color: 3,
      bat: [['bombo-viejo', 'X......x..X.....X..x...x..X.....'], ['caja-vieja', '....X.......X.......X.......X..-'], ['platillo', 'x.o.x.o.x.o.x.ooo.x.o.x.o.x.x.o.', 0.46], ['crujido', 'X...............................', 0.42]],
      bajo: ['bajo-dedo', [[0, 5, 0], [7, 2.6, 0], [10, 4, 4], [14, 2, 2]]], aco: ['piano-electrico', [[0, 9], [10, 5.5]]], mel: ['piano', [[4, 2, 3], [6, 2, 5], [8, 5, 7], [20, 2, 3], [22, 2, 4], [24, 5, 1], [36, 2, 4], [38, 2, 2], [40, 3, 4], [43, 4, 2], [52, 2, 2], [54, 2, 4], [56, 6, 5]], 0.74] },
    { id: 'cumbia', n: 'Cumbia', bpm: 94, raiz: 4, escala: 'menor armónica', prog: [0, 0, 4, 0], tam: 3, color: 2,
      bat: [['bombo', 'X.......X.......', 0.78], ['guiro', 'X...X...X...X...', 0.46], ['guiro-corto', '..oo..oo..oo..oo', 0.42], ['conga-grave', '......x.......x.', 0.55], ['conga-aguda', '....o..x....o..x', 0.5], ['cencerro', 'x...o...x...o...', 0.32]],
      bajo: ['bajo-dedo', [[0, 5, 0], [8, 3, 2], [12, 3, 4]]], aco: ['organo', [[2, 1.1], [6, 1.1], [10, 1.1], [14, 1.1]], 0.54], mel: ['acordeon', [[0, 2, 4], [2, 1, 4], [3, 1, 3], [4, 2, 2], [6, 2, 0], [8, 2, 2], [10, 2, 4], [12, 3, 7], [16, 2, 4], [18, 1, 4], [19, 1, 3], [20, 2, 2], [22, 2, 3], [24, 6, 4], [32, 2, 6], [34, 1, 6], [35, 1, 5], [36, 2, 4], [38, 2, 3], [40, 2, 1], [42, 2, 3], [44, 3, 4], [48, 2, 4], [50, 2, 3], [52, 2, 2], [54, 2, 1], [56, 6, 0]]] },
    { id: 'dnb', n: 'Drum and bass', bpm: 174, raiz: 5, escala: 'menor', prog: [0, 5, 2, 6], tam: 4, color: 5,
      bat: [['bombo-seco', 'X.........X.....X.........X..x..'], ['caja-grande', '....X.......X.......X.......X...'], ['caja', '.......-.-.....-.......-.-.....-', 0.5], ['platillo', 'x.o.x.o.x.o.x.o.x.o.x.o.x.o.x.oo', 0.54], ['ride', '..o...o...o...o...o...o...o...o.', 0.4]],
      bajo: ['bajo-reese', [[0, 9.6, 0], [10, 5.6, 0]]], aco: ['colchon', [[0, 16]]], mel: ['pluck', [[0, 2, 0], [2, 2, 2], [4, 2, 4], [6, 2, 6], [8, 2, 4], [10, 2, 7], [12, 4, 6], [16, 2, 0], [18, 2, 2], [20, 2, 5], [22, 2, 7], [24, 2, 5], [26, 2, 4], [28, 4, 2], [32, 2, 2], [34, 2, 4], [36, 2, 6], [38, 2, 8], [40, 2, 6], [42, 2, 9], [44, 4, 8], [48, 2, 1], [50, 2, 3], [52, 2, 6], [54, 2, 8], [56, 2, 6], [58, 6, 3]], 0.7] },
    { id: 'retro', n: 'Retro ochentero', bpm: 104, raiz: 9, escala: 'menor', prog: [5, 6, 0, 0], tam: 3, color: 1,
      bat: [['bombo', 'X.......X.......'], ['caja-grande', '....X.......X...'], ['platillo', 'x.o.x.o.x.o.x.o.', 0.54], ['tom-alto', '............o.o.', 0.42], ['tom-bajo', '...............o', 0.46]],
      bajo: ['bajo-pulso', [[0, 1.6, 0], [2, 1.6, 0], [4, 1.6, 7], [6, 1.6, 0], [8, 1.6, 0], [10, 1.6, 0], [12, 1.6, 7], [14, 1.6, 4]]], aco: ['cuerdas', [[0, 16]]], mel: ['sinte-brillante', [[0, 6, 4], [6, 2, 5], [8, 8, 7], [16, 6, 8], [22, 2, 7], [24, 8, 6], [32, 6, 7], [38, 2, 6], [40, 4, 4], [44, 4, 2], [48, 12, 4], [60, 2, 5], [62, 2, 6]], 0.56] }
  ];
  const estilo = id => ESTILOS.find(e => e.id === id) || ESTILOS[0];

  /* ---------- proyectos ---------- */
  const nuevoId = p => p + Math.random().toString(36).slice(2, 8);
  function canal(son, extra) { const s = porId.get(son) || {}; return { id: nuevoId('c'), nombre: s.n || 'Sonido', son, vol: s.v || 0.7, pan: 0, mudo: false, solo: false, filtro: 0, fuerza: 0, eco: s.e || 0, sala: s.s || 0, bombeo: 0, ajustes: { brillo: 0.5, ataque: 0.5, cola: 0.5, tono: 0 }, ...extra }; }
  const patron = (nombre, rol, color, pasos, canales, notas) => ({ id: nuevoId('p'), nombre, rol, color, pasos, canales, notas });
  const vacio = () => ({ v: 1, id: nuevoId('y'), nombre: 'Mi canción', estilo: 'house', bpm: 120, swing: 0, raiz: 9, escala: 'menor', prog: [0, 5, 2, 6], vol: 0.85, canales: [], patrones: [], cancion: {}, secciones: [], fecha: Date.now() });

  function lineaBajo(p, forma, centro, compases) { const n = [], ancho = Math.max(16, Math.ceil(Math.max(...forma.map(x => x[0] + 1)) / 16) * 16); for (let c = 0; c < compases; c++) { const g = p.prog[c % p.prog.length]; let r = deGrado(p, g); while (r > centro + 6) r -= 12; while (r <= centro - 6) r += 12; const k0 = aGrado(p, r).k; for (const [t, l, d] of forma) { const b = c * 16 % ancho; if (t >= b && t < b + 16) n.push({ t: c * 16 + t - b, l, n: deGrado(p, k0 + d), v: 0.9 }); } } return n; }
  function lineaAcordes(p, forma, tam, centro, compases) { const n = []; for (let c = 0; c < compases; c++) for (const [t, l] of forma) acorde(p, p.prog[c % p.prog.length], tam, centro).forEach((x, i) => n.push({ t: c * 16 + t, l, n: x, v: 0.78 - i * 0.02 })); return n; }
  const lineaMelodia = (p, forma, centro) => { let o = 0; const m = forma.reduce((s, x) => s + deGrado(p, x[2]), 0) / forma.length; while (m + o > centro + 6) o -= 12; while (m + o < centro - 6) o += 12; return forma.map(([t, l, k]) => ({ t, l, n: deGrado(p, k) + o, v: t % 4 ? 0.74 : 0.86 })); };

  /* un proyecto listo para sonar, en el estilo que elijas */
  function partir(id) {
    const e = estilo(id), p = Object.assign(vacio(), { nombre: e.n, estilo: e.id, bpm: e.bpm, swing: e.swing || 0, raiz: e.raiz, escala: e.escala, prog: e.prog.slice() }), poner = (son, x) => { const c = canal(son, x); p.canales.push(c); return c; }, notas = {}, ids = []; let pasos = 16;
    for (const [son, t, v] of e.bat) { const c = poner(son, v ? { vol: v } : {}); if (/^bombo/.test(son)) c.bombo = true; ids.push(c.id); notas[c.id] = cuadros(t); pasos = Math.max(pasos, t.length); } for (const [i, [, t]] of e.bat.entries()) if (t.length < pasos) notas[ids[i]] = cuadros(t + t);
    const C = [e.color, (e.color + 3) % 7, (e.color + 5) % 7, (e.color + 1) % 7]; p.patrones.push(patron('Batería', 'bateria', C[0], pasos, ids, notas)); const pares = e.bpm > 115 && e.id !== 'trap' ? 0.55 : 0.3;
    const b = poner(e.bajo[0], { bombeo: pares }), a = poner(e.aco[0], { bombeo: pares * 0.8, ...(e.aco[2] ? { vol: e.aco[2] } : {}) }), m = poner(e.mel[0], e.mel[2] ? { vol: e.mel[2] } : {}), I = x => porId.get(x).o;
    p.patrones.push(patron('Bajo', 'bajo', C[1], 64, [b.id], { [b.id]: lineaBajo(p, e.bajo[1], I(e.bajo[0]), 4) })); p.patrones.push(patron('Acordes', 'acordes', C[2], 64, [a.id], { [a.id]: lineaAcordes(p, e.aco[1], e.tam, I(e.aco[0]), 4) })); p.patrones.push(patron('Melodía', 'melodia', C[3], 64, [m.id], { [m.id]: lineaMelodia(p, e.mel[1], I(e.mel[0])) }));
    armar(p); return p;
  }

  /* ---------- armar la canción sola ----------
     Entra de a poco, llega al coro, descansa y vuelve. Cada patrón tiene un papel; si hay dos con el mismo, se turnan */
  /* ---------- voz ----------
     Cada toma es una grabación puesta en un lugar fijo de la canción: { id, son: qué grabación, t: en qué paso cae su segundo cero,
     a y b: qué pedazo suena, en segundos, bpm: a qué tempo se cantó, g: cuánto se sube para quedar pareja, v: su nivel si lo cambiaste, r: el ruido de la pieza, tono: semitonos que se corrió la canción después, calce: milisegundos que la corriste tú } */
  const esVoz = q => !!q && q.rol === 'voz', CERCA = 4, porSeg = x => x.bpm * 4 / 60, corre = x => (x.calce || 0) / 1000, tramo = x => ({ de: x.t + (x.a + corre(x)) * porSeg(x), hasta: x.t + (x.b + corre(x)) * porSeg(x) }); // CERCA: un pulso. Lo que se asoma menos que eso no cuenta
  const corrida = (x, d) => ({ ...x, t: x.t + d }), enSeg = (x, paso) => (paso - x.t) / porSeg(x) - corre(x);
  /* si se repiten o se borran compases, la voz va con ellos. Una toma que sigue de largo se parte en dos */
  function repetirVoz(q, a, b) {
    const d = b - a, r = []; for (const x of q.tomas) { const { de, hasta } = tramo(x), sigue = hasta > b + CERCA;
      if (de >= b - CERCA) r.push(corrida(x, d)); else if (sigue) r.push({ ...x, b: enSeg(x, b) }, { ...corrida(x, d), id: nuevoId('g'), a: enSeg(x, b) }); else r.push(x);
      if (hasta > a + CERCA && de < b - CERCA) r.push({ ...corrida(x, d), id: nuevoId('g'), a: de < a - CERCA ? enSeg(x, a) : x.a, b: sigue ? enSeg(x, b) : x.b }); } q.tomas = r;
  }
  function borrarVoz(q, a, b) {
    const d = b - a, r = []; for (const x of q.tomas) { const { de, hasta } = tramo(x); if (hasta <= a + CERCA) r.push(x); else if (de >= b - CERCA) r.push(corrida(x, -d)); else { if (de < a - CERCA) r.push({ ...x, b: enSeg(x, a) }); if (hasta > b + CERCA) r.push({ ...corrida(x, -d), id: de < a - CERCA ? nuevoId('g') : x.id, a: enSeg(x, b) }); } } q.tomas = r;
  }

  const TODO = 'bateria bajo acordes melodia extra', FORMA = [['Intro', 4, 'acordes melodia'], ['Entrada', 4, 'acordes bateria'], ['Estrofa', 8, 'bateria bajo acordes'], ['Coro', 8, TODO], ['Pausa', 4, 'acordes melodia'], ['Coro', 8, TODO], ['Final', 4, 'bateria acordes']];
  const CLUB = [['Intro', 4, 'bateria'], ['Entrada', 4, 'bateria bajo'], ['Estrofa', 8, 'bateria bajo acordes'], ['Coro', 8, TODO], ['Pausa', 4, 'acordes melodia'], ['Coro', 8, TODO], ['Final', 4, 'bateria bajo']];
  function armar(p) {
    const roles = {}; for (const q of p.patrones) (roles[q.rol] = roles[q.rol] || []).push(q); const hay = r => !!roles[r]; let forma = (/house|techno|dnb/.test(p.estilo) ? CLUB : FORMA).map(([n, c, r]) => [n, c, r.split(' ').filter(hay)]); if (!hay('acordes')) forma = forma.map(([n, c, r]) => [n, c, r.length ? r : [['melodia', 'bajo', 'bateria', 'extra'].find(hay)].filter(Boolean)]);
    p.cancion = {}; p.secciones = []; for (const q of p.patrones) p.cancion[q.id] = []; let c0 = 0, vez = {}; for (const [n, c, r] of forma) { p.secciones.push({ c: c0, n }); for (const x of r) { const l = roles[x], q = l[(vez[n] || 0) % l.length], K = Math.max(1, q.pasos / 16); for (let k = 0; k < c; k++) p.cancion[q.id][c0 + k] = k % K; } vez[n] = (vez[n] || 0) + 1; c0 += c; }
    for (const id in p.cancion) for (let k = 0; k < c0; k++) if (p.cancion[id][k] === undefined) p.cancion[id][k] = -1; return p;
  }
  const compases = p => { let m = 0; for (const q of p.patrones) { (p.cancion[q.id] || []).forEach((f, k) => { if (f >= 0 && k + 1 > m) m = k + 1; }); for (const x of q.tomas || []) m = Math.max(m, Math.ceil((tramo(x).hasta - CERCA) / 16)); } return m; };
  const barras = p => Array.from({ length: compases(p) }, (_, k) => p.patrones.filter(q => (p.cancion[q.id] || [])[k] >= 0 && !q.mudo).map(q => [q.id, p.cancion[q.id][k]]));

  /* ---------- ideas nuevas ---------- */
  const uno = (r, l) => l[Math.floor(r() * l.length)], euclides = (k, n, g) => Array.from({ length: n }, (_, i) => (i * k + g) % n < k);
  const RITMOS = { // por papel de cada golpe
    bombo: { recto: ['X...X...X...X...', 'X...X...X...X..o', 'X...X...X..xX...', 'X...X...X...X.x.'], roto: ['X......x..X.....', 'X..x......X..x..', 'X.....x...X.....', 'X..x..X...X.....', 'X.......X.x.....'], cumbia: ['X.......X.......', 'X......xX.......', 'X.......X.....x.'] },
    caja: { recto: ['....X.......X...', '....X.......X..o', '....X..o....X...', '....X.......X.-x'], dembow: ['...X..X....X..X.', '...X..X....X..Xo', '...X..X...oX..X.'], medio: ['........X.......', '........X......o', '........X..o....'] },
    platillo: ['x.x.x.x.x.x.x.x.', 'xoxoxoxoxoxoxoxo', '..x...x...x...x.', 'x.oox.oox.oox.oo', 'x.x.x.x.x.x.x.3.', 'x.x.x.2.x.x.3.x.', 'o.x.o.x.o.x.oxx.', 'x..x..x.x..x..x.'],
    bajo: [TRESILLO, [[0, 3.6, 0], [4, 1.6, 0], [6, 1.6, 4], [8, 3.6, 0], [12, 1.6, 0], [14, 1.6, 7]], [[2, 1.6, 0], [6, 1.6, 0], [10, 1.6, 0], [14, 1.6, 0]], [[0, 1.4, 0], [3, 1.4, 0], [6, 1.4, 7], [8, 1.4, 0], [11, 1.4, 4], [14, 1.4, 2]], [[0, 7, 0], [8, 5, 0], [14, 1.8, 4]], [[0, 1.6, 0], [2, 1.6, 0], [4, 1.6, 0], [6, 1.6, 0], [8, 1.6, 0], [10, 1.6, 4], [12, 1.6, 7], [14, 1.6, 4]], [[0, 14, 0]], [[0, 5, 0], [8, 3, 2], [12, 3, 4]]],
    acordes: [[[0, 16]], [[0, 7.6], [8, 7.6]], [[0, 2.6], [3, 2.6], [6, 1.8], [11, 2.6], [14, 1.8]], [[2, 1.2], [6, 1.2], [10, 1.2], [14, 1.2]], [[3, 1.5], [6, 1.5], [10, 1.2], [13, 1.6]], [[0, 5.6], [6, 5.6], [12, 3.6]], [[0, 1.4], [4, 1.4], [8, 1.4], [12, 1.4]], [[0, 9], [10, 5.5]]],
    melodia: [[[0, 3], [3, 3], [6, 2], [8, 3], [11, 3], [14, 2]], [[0, 2], [2, 2], [4, 4], [8, 2], [10, 2], [12, 4]], [[0, 4], [6, 2], [8, 6]], [[0, 2], [3, 2], [6, 2], [8, 4], [14, 2]], [[2, 2], [4, 2], [6, 2], [8, 6]], [[0, 1], [2, 1], [4, 2], [7, 1], [8, 2], [10, 2], [12, 3]], [[0, 6], [6, 2], [8, 8]], [[4, 2], [6, 2], [8, 3], [11, 4]]]
  };
  const FINALES = [[[0, 3], [3, 3], [6, 9]], [[0, 2], [2, 2], [4, 11]], [[0, 4], [4, 11]], [[0, 12]]];
  function melodia(p, r, centro, comp) {
    const a = uno(r, RITMOS.melodia), b = uno(r, RITMOS.melodia), f = uno(r, FINALES), forma = Array.from({ length: comp }, (_, c) => c === comp - 1 ? f : c % 4 === 1 ? b : a), n = [], E = ESCALAS[p.escala].length; let k = aGrado(p, centro).k + (r() * 4 | 0) - 1; const k0 = k, dichas = [];
    forma.forEach((l, c) => { const g = p.prog[c % p.prog.length], tonos = [0, 2, 4].map(x => mod(g + x, E)), cerca = x => { let m = x, d = 99; for (let q = x - 4; q <= x + 4; q++) if (tonos.includes(mod(q, E)) && Math.abs(q - x) + (q === k ? 0.6 : 0) < d) { d = Math.abs(q - x) + (q === k ? 0.6 : 0); m = q; } return m; };
      l.forEach(([t, d], i) => { const igual = c % 4 === 2 && forma[c - 2] === l && dichas[c - 2]; let x = igual ? dichas[c - 2][i] + (r() < 0.2 ? 1 : 0) : t % 4 === 0 || d >= 4 ? cerca(k + (r() * 5 | 0) - 2) : k + uno(r, [-1, 1, 1, -1, 2, -2, 0]); if (igual && t % 4 === 0) x = cerca(x); while (x > k0 + 6) x -= 3; while (x < k0 - 5) x += 3; if (c === comp - 1 && i === l.length - 1) x = cerca(k0); k = x; (dichas[c] = dichas[c] || [])[i] = x; n.push({ t: c * 16 + t, l: d - 0.1, n: deGrado(p, x), v: t % 4 ? 0.72 : 0.86 }); }); });
    return n;
  }
  /* cambia las notas de un patrón por otras del mismo papel. Devuelve las notas nuevas; no toca el proyecto */
  function idea(p, q, semilla) {
    const r = azar(semilla), e = estilo(p.estilo), comp = Math.max(1, q.pasos / 16), notas = {}; const recto = /house|techno|retro/.test(e.id), dem = e.id === 'regueton', medio = e.id === 'trap', cum = e.id === 'cumbia';
    if (q.rol === 'bateria') for (const id of q.canales) {
      const c = p.canales.find(x => x.id === id), s = c && porId.get(c.son), hasta = Math.min(comp, 2), linea = f => Array.from({ length: comp }, (_, k) => k % hasta).map((_, k, l) => l[k] % 2 && r() < 0.5 ? null : 0); let trozos = [], op;
      if (c.bombo || (s && s.g === 'Bombos')) op = cum ? RITMOS.bombo.cumbia : recto || dem ? RITMOS.bombo.recto : RITMOS.bombo.roto; else if (s && s.g === 'Cajas y palmas') op = dem ? RITMOS.caja.dembow : medio ? RITMOS.caja.medio : RITMOS.caja.recto; else if (s && s.g === 'Platillos') op = RITMOS.platillo; else op = null; void linea;
      if (!s || s.g === 'Efectos') { notas[id] = q.notas[id] || []; continue; } const a = op ? uno(r, op) : null, b = op ? (r() < 0.5 ? a : uno(r, op)) : null, eu = () => { const m = euclides(uno(r, [2, 3, 3, 4, 5]), 16, r() * 16 | 0); return m.map(x => x ? (r() < 0.6 ? 'o' : 'x') : '.').join(''); }, ea = eu(), eb = r() < 0.6 ? ea : eu(); for (let k = 0; k < comp; k++) trozos.push(op ? (k % 2 ? b : a) : k % 2 ? eb : ea); notas[id] = cuadros(trozos.join(''));
    } else for (const id of q.canales) {
      const c = p.canales.find(x => x.id === id), s = porId.get(c.son), centro = s ? s.o : 62; if (!s || !s.t) { notas[id] = q.notas[id] || []; continue; }
      if (q.rol === 'bajo') notas[id] = lineaBajo(p, uno(r, RITMOS.bajo), centro, comp); else if (q.rol === 'acordes') notas[id] = lineaAcordes(p, uno(r, RITMOS.acordes), e.tam, centro, comp); else notas[id] = melodia(p, r, centro, comp);
    } return notas;
  }

  /* otros acordes para toda la canción: el bajo y los acordes se mudan, y la melodía se acomoda donde choque */
  const PROGRESIONES = [['Emotiva', [0, 5, 2, 6]], ['Oscura', [0, 0, 5, 4]], ['Que sube', [5, 6, 0, 0]], ['Clásica', [0, 3, 4, 0]], ['Nostálgica', [0, 2, 5, 3]], ['Tensa', [0, 1, 0, 6]], ['Paseo', [0, 6, 5, 4]], ['De club', [0, 0, 5, 6]], ['De cumbia', [0, 0, 4, 0]], ['De jazz', [1, 4, 0, 5]], ['Hipnótica', [0, 0, 0, 1]], ['Fija', [0, 0, 0, 0]]];
  function cambiarAcordes(p, prog) {
    const E = ESCALAS[p.escala].length; for (const q of p.patrones) if (q.rol !== 'bateria') for (const id in q.notas) if (!esGolpe(p.canales.find(c => c.id === id))) q.notas[id] = q.notas[id].map(x => {
      const c = Math.floor(x.t / 16), a = p.prog[c % p.prog.length], b = prog[c % prog.length]; if (a === b) return x; const { k, resto } = aGrado(p, x.n); let d = mod(b - a + 3, E) - 3; if (q.rol === 'melodia') { const suyo = [0, 2, 4].map(z => mod(b + z, E)); if (suyo.includes(mod(k, E)) || (x.t % 4 && x.l < 2)) return x; d = [1, -1, 2, -2].find(z => suyo.includes(mod(k + z, E))) || 0; } return { ...x, n: entre(deGrado(p, k + d) + (q.rol === 'melodia' ? 0 : resto), 12, 108) }; }); p.prog = prog.slice(); return p;
  }
  const nombreAcorde = (p, k) => { const a = deGrado(p, k), t = mod(deGrado(p, k + 2) - a, 12), q = mod(deGrado(p, k + 4) - a, 12); return NOMBRES[mod(a, 12)] + (t === 3 ? (q === 6 ? ' dis' : ' m') : q === 8 ? ' aum' : ''); };

  /* ---------- del proyecto al motor ---------- */
  /* lo que se ajusta en la pantalla (brillo, ataque, cola, tono) convertido en lo que entiende cada instrumento */
  function paraMotor(c, extras) {
    const s = porId.get(c.son), a = c.ajustes || {}, b = ((a.brillo ?? 0.5) - 0.5) * 2, at = ((a.ataque ?? 0.5) - 0.5) * 2, co = ((a.cola ?? 0.5) - 0.5) * 2, x = { id: c.id, vol: c.vol, pan: c.pan, mudo: c.mudo, solo: c.solo, filtro: c.filtro, fuerza: c.fuerza, eco: c.eco, sala: c.sala, bombeo: c.bombeo, bombo: !!c.bombo, grupo: 0 };
    if (c.son === 'voz') return { ...x, tipo: 'voz', p: { limpia: a.limpia ?? 0.5, brillo: b, doble: a.doble || 0, telefono: !!a.telefono } };
    if (!s || !s.t) { const m = extras || {}; return { ...x, tipo: 'muestra', son: c.son, grupo: /^platillo/.test(c.son) ? 1 : 0, filtro: c.filtro || (b < 0 ? b * 0.75 : b * 0.35), p: { raiz: 60, tono: a.tono || 0, cola: co < 0 ? 1 + co * 0.92 : 1, sube: at > 0 ? 0.0005 + at * at * 0.3 : 0.0005, entero: !c.corto, ini: m.a || 0, fin: m.b || 0 } }; }
    const p = { ...s.p }, k = Math.pow(2, b * 2.2); if (s.t === 'sub') { p.corte = p.corte * k; p.abre = (p.abre || 0) * Math.pow(2, b * 1.4); } else if (s.t === 'fm') { p.indice *= Math.pow(2, b * 1.8); if (p.brillo) p.brillo *= k; } else if (s.t === 'armonicos') p.partes = p.partes.map((v, h) => v * Math.pow(2, b * h * 0.45)); else if (s.t === 'cuerda') { p.brillo = entre(p.brillo * Math.pow(2, b * 1.2), 0.05, 1); p.apaga = entre(p.apaga - b * 0.25, 0.04, 0.8); } else if (s.t === 'ocho') { p.sucio = entre((p.sucio || 0) + Math.max(0, b) * 0.6, 0, 1); p.empuje *= Math.pow(2, b * 0.6); }
    const sube = p.sube || 0.002; p.sube = at > 0 ? sube + at * at * 0.8 : sube * Math.pow(2, at * 2); const m = Math.pow(2, co * 1.8); p.sale = (p.sale || 0.08) * m; if (p.decae) p.decae *= m; if (p.caen) p.caen *= m; if (p.dura) p.dura *= m; if (c.desliza !== undefined) p.desliza = c.desliza; if (c.uno !== undefined) p.uno = c.uno; return { ...x, tipo: s.t, p };
  }
  /* el proyecto entero como lo lee el motor. tono: los instrumentos afinados se mueven por semitonos aquí, no en el motor */
  const notasDe = (p, q) => { const n = {}; for (const id in q.notas) { const c = p.canales.find(c => c.id === id); if (!c) continue; const t = porId.get(c.son) && porId.get(c.son).t ? (c.ajustes || {}).tono || 0 : 0; n[id] = t ? q.notas[id].map(x => ({ ...x, n: x.n + t })) : q.notas[id]; } return n; };
  const paraSonar = (p, extras) => ({ bpm: p.bpm, swing: p.swing, vol: p.vol, canales: p.canales.map(c => paraMotor(c, extras && extras[c.son])), patrones: p.patrones.filter(q => !esVoz(q)).map(q => ({ id: q.id, pasos: q.pasos, notas: notasDe(p, q) })), barras: barras(p), compases: compases(p) });

  g.Musica = { GOLPES, INSTRUMENTOS, ESTILOS, NOMBRES, ESCALAS, PROGRESIONES, porId, nota, enTono, deGrado, aGrado, acorde, cambiarTono, cambiarAcordes, nombreAcorde, esVoz, tramo, porSeg, repetirVoz, borrarVoz, esGolpe, canal, patron, vacio, partir, armar, barras, compases, idea, paraMotor, notasDe, paraSonar, nuevoId, hacerGolpe: (id, sr) => { const x = porId.get(id); const [L, R] = x.f(g.Temas.hacer, sr); let m = 0; for (const y of [L, R]) for (let i = 0; i < y.length; i++) if (Math.abs(y[i]) > m) m = Math.abs(y[i]); if (m > 0.98) for (const y of new Set([L, R])) for (let i = 0; i < y.length; i++) y[i] *= 0.98 / m; return { L, R }; } };
})(typeof globalThis !== 'undefined' ? globalThis : self);
