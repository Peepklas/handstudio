/* spotify.js: trae tus listas de Spotify como guía y reconoce qué canciones ya tienes en archivo.
   No reproduce ni mezcla audio de Spotify: sus reglas no lo permiten. Solo usa nombres, artistas y
   tempo, y cada canción enlaza de vuelta a Spotify. */
const Spotify = (() => {
  'use strict';
  let mcp = null;
  const falla = (code, m) => Object.assign(new Error(m || code), { code });
  const pausa = ms => new Promise(s => setTimeout(s, ms));

  async function abrir() {
    if (mcp) return mcp; if (!(window.claude && window.claude.use)) throw falla('sin_claude');
    const m = await Promise.race([window.claude.use('mcp'), pausa(20000)]); if (!m) throw falla('sin_claude'); return (mcp = m);
  }
  async function pedir(herramienta, datos, segunda) {
    const m = await abrir();
    try {
      const r = await m.callTool('Spotify', herramienta, datos, { cache: { staleTime: 60000, gcTime: 600000 } }) || {};
      for (let x of [r.payload, r.structuredContent, ...(r.content || []).map(c => c && c.text)]) { if (typeof x === 'string') { try { x = JSON.parse(x); } catch (_) { continue; } } if (x && Array.isArray(x.entities)) return x; }
      throw falla('tool_error', typeof r.payload === 'string' ? r.payload.slice(0, 160) : 'la respuesta llegó vacía');
    } catch (e) {
      if (e && e.retryable && !segunda) { await pausa(Math.min(8000, (e.retryAfterMs || 900) + Math.random() * 600)); return pedir(herramienta, datos, true); }
      throw e;
    }
  }

  const enlace = u => typeof u === 'string' && u.startsWith('https://open.spotify.com/') ? u : '';
  const aLista = e => ({ uri: e.uri, nombre: String(e.name || 'Sin nombre'), de: (e.creators || []).map(c => c.name).filter(Boolean).join(', '), url: enlace(e.url) });
  const esLista = e => e && e.entity_type === 'COLLECTION' && /^spotify:playlist:/.test(e.uri || '');

  /* primero "Canciones que te gustan" y después las listas propias y guardadas */
  async function listas() {
    const todas = (await pedir('search', { prompt: 'mis playlists', language: 'es-CL', limit: 20 })).entities.filter(esLista).map(aLista);
    let gustan = []; try { gustan = (await pedir('search', { prompt: 'mis canciones que me gustan', language: 'es-CL', limit: 3 })).entities.filter(esLista).map(aLista).slice(0, 1); } catch (_) { /* las listas alcanzan */ }
    const vistas = new Set(); return gustan.concat(todas).filter(l => !vistas.has(l.uri) && vistas.add(l.uri));
  }
  async function canciones(uri, cursor) {
    const d = { uri, page_size: 60 }; if (cursor) d.cursor = cursor; const p = await pedir('get_collection_items', d);
    if (p.status && p.status !== 'READY') throw falla('tool_error', p.status === 'FAILED' ? 'no se pudo abrir la lista' : 'la lista todavía se está armando');
    return {
      total: +p.total_items || p.entities.length, cursor: (p.pagination && p.pagination.next_cursor) || '',
      fuera: (p.explanations || []).reduce((n, x) => n + (+x.affected_count || 0), 0), // las que Spotify no muestra por licencia
      canciones: p.entities.filter(e => e.entity_type === 'MUSIC').map(e => ({ uri: e.uri, nombre: String(e.name || ''), artistas: (e.creators || []).map(c => String(c.name || '')).filter(Boolean), bpm: +e.bpm || 0, seg: (+(e.playback && e.playback.duration_ms) || 0) / 1000, url: enlace(e.url) }))
    };
  }
  /* acepta el enlace (o el URI) de una lista o de un disco, pegado por la persona */
  const uriDe = t => { const m = /\b(playlist|album)[/:]([A-Za-z0-9]{22})\b/.exec(t || ''); return m ? 'spotify:' + m[1] + ':' + m[2] : ''; };

  function explicar(e) {
    switch (e && e.code) {
      case 'sin_claude': case 'not_granted': case 'capability_disabled': case 'capability_removed': case 'held_export': return 'Tus listas solo se pueden traer cuando abres esta mesa en claude.ai, con tu cuenta.';
      case 'needs_reauth': return 'Spotify pide que inicies sesión de nuevo. Hazlo en los conectores de claude.ai y vuelve a intentar.';
      case 'server_not_connected': case 'server_not_found': return 'Spotify no está conectado a tu cuenta de Claude. Conéctalo en claude.ai y vuelve a intentar.';
      case 'approval_required': case 'consent_required': case 'cancelled': return 'Falta tu permiso para leer tus listas. Toca de nuevo el botón y acéptalo.';
      case 'not_in_manifest': return 'Esta mesa no tiene permiso para leer tus listas. Actívalo en los permisos, dentro del menú que está junto al nombre de la página, arriba.'; // tras rechazarlo, el visor no vuelve a preguntar
      case 'selection_required': return 'Tienes más de una cuenta de Spotify conectada. Elige una en claude.ai y vuelve a intentar.';
      case 'blocked_by_policy': return 'Tu cuenta de Claude no permite usar Spotify desde esta página.';
      case 'server_unavailable': case 'rate_limited': return 'Spotify no responde en este momento. Prueba de nuevo en un minuto.';
      case 'tool_error': return 'Spotify no pudo entregar la lista: ' + (e.message || 'sin detalle') + '.';
      default: return 'No pude leer tus listas (' + ((e && (e.code || e.message)) || 'error desconocido') + '). Prueba de nuevo.';
    }
  }
  return { listas, canciones, uriDe, explicar };
})();

/* ---------- ¿cuál de tus archivos es cada canción? ---------- */
const Parejas = (() => {
  'use strict';
  const RUIDO = /\b(official|oficial|video|audio|visuali[sz]er|lyrics?|letra|hd|hq|4k|mv|m v|explicit|clean|prod|remaster(ed|izado)?|full|free ?download|out now|kbps|\d{2,3}k)\b/g;
  const VERSION = ['remix', 'edit', 'bootleg', 'mashup', 'live', 'vivo', 'acoustic', 'acustico', 'acustica', 'instrumental', 'karaoke', 'cover', 'sped', 'slowed', 'nightcore', 'extended', 'radio', 'demo', 'reverb', 'acapella', 'tribute', '8d'];
  const LEVES = new Set(['edit', 'extended', 'radio']), SOBRA = new RegExp('^(' + RUIDO.source.replace(/\\b/g, '') + ')$'); // las leves cambian el largo, no la grabación
  const VACIAS = new Set(['the', 'a', 'an', 'el', 'la', 'los', 'las', 'de', 'del', 'y', 'and', 'e', 'o', 'of', 'feat', 'ft', 'featuring', 'con', 'with', 'x', 'vs', 'mix', 'version', 'original', 'dj', 'mc', 'lil']);
  const base = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/&/g, ' and ').replace(/\$/g, 's').replace(/['’`´]/g, '');
  const plano = s => base(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim(), trozos = s => s.split(' ').filter(Boolean);
  const palabras = s => { const p = plano(s), t = trozos(p.replace(RUIDO, ' ')), u = t.filter(w => !VACIAS.has(w)); return u.length ? u : t.length ? t : trozos(p); };
  /* deja solo el título: sin "(feat. X)", sin "- 2011 Remaster", sin "Radio Edit" */
  const titulo = s => { const l = base(s).replace(/[([][^)\]]*\b(feat|ft|featuring|with|con|prod)\b[^)\]]*[)\]]/g, ' ').replace(/\s[-–]\s[^-–]*\b(remaster(ed|izado)?|bonus track|mono|stereo)\b.*$/g, ' ').replace(/\b(feat|ft|featuring)\b\.?\s.*$/g, ' ').replace(/\b((radio|single|album|extended|original) (edit|version|mix)|version original)\b/g, ' '); return plano(l) ? l : base(s); };
  const versiones = s => { const l = trozos(plano(s)); return VERSION.filter(v => l.includes(v) && !LEVES.has(v)).join(); };
  const sinNumero = n => n.replace(/\.[^.]+$/, '').replace(/_+/g, ' ').replace(/^\s*\(?\d{1,3}\)?\s*[-.)\]]\s*/, '');

  /* prepara un archivo: con sus etiquetas si las trae y con su nombre */
  function claves(nombreArchivo, etq) {
    const limpio = sinNumero(nombreArchivo), partes = limpio.split(/\s+[-–—]\s+/), con = !!(etq && etq.a) || partes.length > 1, junto = limpio + ' ' + (etq ? etq.t + ' ' + etq.a : '');
    const t = etq && etq.t ? [etq.t] : partes.length > 1 ? [partes.slice(1).join(' '), partes[0]] : [limpio]; // "Artista - Título" o al revés
    return { todo: new Set(trozos(plano(junto))), titulos: t.map(x => palabras(titulo(x))), conArtista: con, ver: versiones(etq && etq.t ? etq.t + ' ' + limpio : limpio) };
  }
  function puntaje(c, k) {
    const t = c.tk || (c.tk = palabras(titulo(c.nombre))), a = c.ak || (c.ak = c.artistas.map(palabras)); if (!t.length) return 0;
    for (const p of t) if (!k.todo.has(p)) return 0;
    if ((c.vk === undefined ? (c.vk = versiones(c.nombre)) : c.vk) !== k.ver) return 0; // una versión en vivo, un remix o un karaoke son otra grabación
    const artista = a.some(l => l.length && l.every(p => k.todo.has(p))), ts = new Set(t), as = new Set(a.flat()); let mejor = 0;
    for (const u of k.titulos) {
      const exacto = u.length === t.length && u.every(p => ts.has(p)); if (!artista && !(exacto && !k.conArtista)) continue;
      const ajenas = u.filter(p => !ts.has(p) && !as.has(p) && !/^\d+$/.test(p) && !VERSION.includes(p) && !SOBRA.test(p)).length; if (ajenas && ajenas >= t.length) continue; // "One" no es "One More Time"
      if (!u.some(p => ts.has(p))) continue; mejor = Math.max(mejor, 10 + (exacto ? 6 : 0) + (artista ? 4 : 0) - Math.min(5, ajenas));
    }
    if (mejor) for (const v of LEVES) if (k.todo.has(v) !== trozos(plano(c.nombre)).includes(v)) mejor -= 0.5; // entre "Radio Edit" y la normal, la que diga lo mismo
    return mejor;
  }
  /* para no comparar cada canción con cada archivo, se busca por la palabra más rara del título */
  function indice(pistas) { const m = new Map(); for (const p of pistas) if (p.claves) for (const w of p.claves.todo) { const l = m.get(w); l ? l.push(p) : m.set(w, [p]); } return m; }
  function buscar(c, ind) {
    const t = c.tk || (c.tk = palabras(titulo(c.nombre))); let cand = null; for (const w of t) { const l = ind.get(w); if (!l) return null; if (!cand || l.length < cand.length) cand = l; }
    let m = null, mp = 0; for (const p of cand || []) { const x = puntaje(c, p.claves); if (x > mp) { mp = x; m = p; } } return m;
  }

  /* título y artista guardados dentro de un MP3 (ID3v2): se lee solo el comienzo del archivo */
  async function etiquetas(f) {
    if (!/\.mp3$/i.test(f.name) && f.type !== 'audio/mpeg') return null;
    try {
      const b = new Uint8Array(await f.slice(0, 65536).arrayBuffer()); if (b[0] !== 73 || b[1] !== 68 || b[2] !== 51) return null; // "ID3"
      const v = b[3], s7 = i => (b[i] & 127) << 21 | (b[i + 1] & 127) << 14 | (b[i + 2] & 127) << 7 | (b[i + 3] & 127), s8 = i => (b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]) >>> 0, fin = Math.min(b.length, 10 + s7(6)), s = {}, cab = v === 2 ? 6 : 10; let i = 10;
      if (b[5] & 64 && v > 2) i += v === 4 ? s7(10) : 4 + s8(10);
      while (i + cab < fin) {
        const id = String.fromCharCode(...b.subarray(i, i + (v === 2 ? 3 : 4))); if (!/^[A-Z0-9]+$/.test(id)) break;
        const n = v === 2 ? b[i + 3] << 16 | b[i + 4] << 8 | b[i + 5] : v === 4 ? s7(i + 4) : s8(i + 4), d = i + cab, que = { TIT2: 't', TT2: 't', TPE1: 'a', TP1: 'a' }[id]; if (!n) break;
        if (que && d + n <= b.length) { const e = b[d], x = b.subarray(d + 1, d + n); s[que] = new TextDecoder(e === 1 ? (x[0] === 254 ? 'utf-16be' : 'utf-16le') : e === 2 ? 'utf-16be' : e === 3 ? 'utf-8' : 'windows-1252').decode(x).replace(/^\uFEFF/, '').replace(/\0+$/, '').replace(/\0/g, ', ').trim(); }
        if (s.t && s.a) break; i = d + n;
      }
      return !s.t || /^(track|pista|audio ?track|unknown)[\s\d]*$/i.test(s.t) || /www\.|https?:/i.test(s.t) ? null : { t: s.t, a: s.a || '' };
    } catch (_) { return null; }
  }
  /* nombre para mostrar: sin número de pista ni "(Official Video)" */
  const bonito = n => sinNumero(n).replace(/\s*[([][^)\]]*\b(official|oficial|video|audio|lyrics?|letra|visuali[sz]er|hd|hq|4k)\b[^)\]]*[)\]]/gi, '').replace(/\s+/g, ' ').trim() || 'Sin nombre';
  return { claves, puntaje, indice, buscar, etiquetas, bonito, plano, palabras, titulo };
})();
