/* audius.js: busca canciones en Audius y trae su sonido para mezclarlo.
   Audius es un catálogo abierto: los artistas suben ahí su música y dejan que otras apps la toquen.
   Sus condiciones para apps piden no quedarse con copias: aquí lo que llega dura mientras la página
   esté abierta, y de una visita a otra solo se recuerda el número de cada canción usada.
   Cada canción se muestra con su artista y enlaza de vuelta a Audius. No necesita cuenta ni clave. */
const Audius = (() => {
  'use strict';
  const API = 'https://api.audius.co/v1', APP = 'HandStudio', SITIO = 'https://audius.co';
  const ENLACES = { licencia: 'https://audius.org/open-music-license.pdf', condiciones: SITIO + '/legal/api-terms', privacidad: SITIO + '/legal/privacy-policy' };
  const MIN = 45, MAX = 600; // segundos. Más corto es un sonido; más largo es un set entero, que no cabe abierto en la memoria
  const TOPE = 6e7, PAGINA = 30;
  const falla = (code, m) => Object.assign(new Error(m || code), { code });
  const pausa = ms => new Promise(s => setTimeout(s, ms));
  const cortada = e => !!e && e.name === 'AbortError';

  /* los estilos tal como los nombra Audius, y cómo se muestran aquí */
  const GENEROS = [['', 'Todos'], ['House', 'House'], ['Deep House', 'Deep house'], ['Tech House', 'Tech house'], ['Techno', 'Techno'], ['Trance', 'Trance'], ['Drum & Bass', 'Drum and bass'], ['Dubstep', 'Dubstep'], ['Trap', 'Trap'],
    ['Hip-Hop/Rap', 'Hip hop y rap'], ['Latin', 'Latina'], ['Dancehall', 'Dancehall'], ['Moombahton', 'Moombahton'], ['Pop', 'Pop'], ['R&B/Soul', 'R&B y soul'], ['Disco', 'Disco'], ['Lo-Fi', 'Lo-fi'], ['Electronic', 'Electrónica'], ['Rock', 'Rock']];

  async function pedir(ruta, datos, corte) {
    const u = new URL(API + ruta); for (const [k, v] of Object.entries({ ...datos, app_name: APP })) if (v !== '' && v !== null && v !== undefined) u.searchParams.set(k, v);
    let r; try { r = await fetch(u, { signal: corte, headers: { Accept: 'application/json' } }); } catch (e) { if (cortada(e)) throw e; throw falla('sin_red'); }
    if (r.status === 429) throw falla('lento'); if (!r.ok) throw falla(r.status >= 500 ? 'caido' : 'rechazo', String(r.status));
    let j; try { j = await r.json(); } catch (e) { if (cortada(e)) throw e; throw falla('caido'); } return Array.isArray(j && j.data) ? j.data : [];
  }

  const texto = (x, n) => String(x === null || x === undefined ? '' : x).replace(/\s+/g, ' ').trim().slice(0, n);
  const segura = (u, base) => { try { const x = new URL(u, base); return x.protocol === 'https:' && (!base || x.origin === base) ? x.href : ''; } catch (_) { return ''; } };
  /* "B flat minor" → el número que usa la mesa: 0 a 11 los mayores desde Do, 12 a 23 los menores, -1 si no se sabe */
  const LETRAS = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
  function nota(k) { const m = /^([a-g])\s*(flat|sharp)?\s*(major|minor)$/i.exec(texto(k, 30)); if (!m) return -1; const corre = !m[2] ? 0 : /flat/i.test(m[2]) ? -1 : 1; return (LETRAS[m[1].toLowerCase()] + corre + 12) % 12 + (/minor/i.test(m[3]) ? 12 : 0); }

  /* deja de cada canción solo lo que la mesa usa. Devuelve null si no se puede tocar aquí */
  function limpiar(d) {
    if (!d || !d.id || !d.title || d.is_streamable === false || d.is_stream_gated || d.is_delete || d.is_unlisted || (d.access && d.access.stream === false)) return null;
    const seg = +d.duration || 0, u = d.user || {}, bpm = +d.bpm || 0; if (seg < MIN || seg > MAX) return null;
    return { id: String(d.id), baja: d.is_downloadable === true && !d.is_download_gated && !(d.access && d.access.download === false), /* su artista deja descargarla, sin condiciones */ nombre: texto(d.title, 120), artista: texto(u.name, 60) || texto(u.handle, 60) || 'Sin nombre', seg, bpm: bpm > 40 && bpm < 260 ? bpm : 0, nota: nota(d.musical_key), genero: texto(d.genre, 30), licencia: texto(d.license, 70),
      url: typeof d.permalink === 'string' && d.permalink[0] === '/' ? segura(d.permalink, SITIO) : '', caratula: d.artwork && typeof d.artwork['150x150'] === 'string' ? segura(d.artwork['150x150']) : '' };
  }
  const unicas = l => { const v = new Set(); return l.filter(c => c && !v.has(c.id) && v.add(c.id)); };

  /* Sin texto ni filtros: lo más escuchado de la semana. Con cualquiera de ellos: la búsqueda.
     o.bpm: [mínimo, máximo], para traer solo las que van al ritmo de lo que suena. o.graban: solo las que se pueden grabar.
     Una búsqueda nueva corta la anterior */
  let enCurso = null;
  async function buscar(o = {}) {
    if (enCurso) enCurso.abort(); const yo = enCurso = new AbortController(), q = texto(o.q, 80), desde = o.desde || 0;
    try {
      const libre = !q && !o.bpm && !o.graban, crudas = libre ? (desde ? [] : await pedir('/tracks/trending', { time: 'week', genre: o.genero || '', limit: 100 }, yo.signal))
        : await pedir('/tracks/search', { query: q, genre: o.genero || '', bpm_min: o.bpm ? Math.floor(o.bpm[0]) : '', bpm_max: o.bpm ? Math.ceil(o.bpm[1]) : '', has_downloads: o.graban ? 'true' : '', sort_method: q ? '' : 'popular', limit: PAGINA, offset: desde }, yo.signal);
      return { canciones: unicas(crudas.map(limpiar)).filter(c => !o.graban || seGraba(c)), vistas: crudas.length, sigue: !libre && crudas.length >= PAGINA, populares: libre };
    } finally { if (enCurso === yo) enCurso = null; }
  }

  /* las canciones con esos números, tal como están hoy en Audius: si su artista sacó alguna, no vuelve */
  async function porIds(ids) {
    const l = [...new Set(ids)].filter(x => /^[A-Za-z0-9]{1,24}$/.test(x)).slice(0, 30); if (!l.length) return [];
    let r; try { r = await fetch(API + '/tracks?' + l.map(x => 'id=' + x).join('&') + '&app_name=' + APP, { headers: { Accept: 'application/json' } }); } catch (_) { throw falla('sin_red'); }
    if (!r.ok) throw falla(r.status >= 500 ? 'caido' : 'rechazo', String(r.status)); const j = await r.json().catch(() => null), m = new Map(unicas((j && Array.isArray(j.data) ? j.data : []).map(limpiar)).map(c => [c.id, c])); return l.map(x => m.get(x)).filter(Boolean);
  }

  /* trae el sonido entero. avance(recibido, total) se llama mientras llega. Si se corta a medio camino, lo intenta de nuevo */
  const bajando = new Map();
  function bajar(c, avance) {
    const ya = bajando.get(c.id); if (ya) return ya;
    const p = (async () => { let ultima = null; for (let i = 0; i < 3; i++) { try { return await bajarUna(c, avance); } catch (e) { if (['grande', 'no_esta', 'rechazo'].includes(e && e.code)) throw e; ultima = e; await pausa(600 + 900 * i); } } throw ultima || falla('sin_red'); })();
    bajando.set(c.id, p); const fin = () => bajando.delete(c.id); p.then(fin, fin); return p;
  }
  async function bajarUna(c, avance) {
    let r; try { r = await fetch(API + '/tracks/' + encodeURIComponent(c.id) + '/stream?app_name=' + APP); } catch (_) { throw falla('sin_red'); }
    if ([401, 403, 404, 410].includes(r.status)) throw falla('no_esta'); if (r.status === 429) throw falla('lento'); if (!r.ok) throw falla(r.status >= 500 ? 'caido' : 'rechazo', String(r.status));
    const total = +r.headers.get('content-length') || 0; if (total > TOPE) throw falla('grande'); const partes = []; let n = 0;
    if (r.body && r.body.getReader) {
      const lector = r.body.getReader();
      for (;;) { let x; try { x = await lector.read(); } catch (_) { throw falla('cortado'); } if (x.done) break; partes.push(x.value); n += x.value.length; if (n > TOPE) { lector.cancel().catch(() => {}); throw falla('grande'); } if (avance) avance(n, total); }
    } else { let b; try { b = await r.blob(); } catch (_) { throw falla('cortado'); } partes.push(b); n = b.size; }
    if (total && n < total) throw falla('cortado'); if (n < 20000) throw falla('no_esta'); // tan chico no es una canción: es un aviso de error
    return new File(partes, (c.artista + ' - ' + c.nombre).replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120) + '.mp3', { type: 'audio/mpeg', lastModified: Date.now() });
  }

  /* la licencia que eligió quien la subió. Sin ninguna, vale la general de Audius, que deja tocarla y transmitirla */
  function licencia(c) {
    const l = texto(c && c.licencia, 70), cc = /CC BY(?:-(?:NC|ND|SA))*/i.exec(l);
    if (cc) { const k = cc[0].toUpperCase(); return { tipo: 'cc', corta: k, larga: 'Creative Commons ' + k.slice(3) + (/NC/.test(k) ? ', solo sin fines comerciales' : ''), sinCambios: /ND/.test(k) }; }
    if (/all rights reserved/i.test(l)) return { tipo: 'reservada', corta: 'derechos reservados', larga: 'todos los derechos reservados' };
    return l ? { tipo: 'otra', corta: l.slice(0, 30), larga: l } : { tipo: 'general', corta: '', larga: 'licencia general de Audius' };
  }

  /* Una grabación es una copia que queda. Solo entran las canciones que su artista deja descargar, o que comparte con una
     licencia Creative Commons que permite adaptarlas (una mezcla las cambia) */
  const seGraba = c => { if (!c) return false; const l = licencia(c); return !!c.baja || (l.tipo === 'cc' && !l.sinCambios); };

  function explicar(e) {
    switch (e && e.code) {
      case 'sin_red': return window.claude && window.claude.use ? 'Dentro de Claude esta página no puede salir a buscar música.' : 'No pude llegar a Audius. Revisa tu conexión y prueba de nuevo.';
      case 'lento': return 'Audius pide ir más lento. Espera un momento y prueba de nuevo.';
      case 'caido': return 'Audius no responde en este momento. Prueba de nuevo en un minuto.';
      case 'no_esta': return 'Esa canción ya no está disponible en Audius.';
      case 'grande': return 'Esa canción es demasiado larga para la mesa.';
      case 'cortado': return 'La canción no alcanzó a llegar completa. Prueba de nuevo.';
      case 'rechazo': return 'Audius no entregó eso (' + (e.message || 'sin detalle') + '). Prueba con otra canción.';
      default: return 'Audius no pudo responder (' + ((e && (e.message || e.code)) || 'error desconocido') + '). Prueba de nuevo.';
    }
  }
  const encerrada = () => !!(window.claude && window.claude.use); // dentro de Claude la página no puede pedirle nada a otros sitios
  return { buscar, porIds, bajar, limpiar, licencia, seGraba, nota, explicar, encerrada, GENEROS, MAX, ENLACES };
})();
if (typeof module !== 'undefined') module.exports = Audius;
