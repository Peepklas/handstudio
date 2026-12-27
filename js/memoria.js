/* memoria.js: guarda en este navegador las canciones que agregas, para que sigan aquí la próxima vez.
   Todo queda en tu equipo. Si el navegador no deja guardar, la mesa funciona igual, solo que sin recordar. */
const Memoria = (() => {
  'use strict';
  /* cinco cajones: los datos de cada canción o sonido (ritmo, marcas, onda) cambian seguido, el archivo se copia una sola vez,
     los cortes son lo que pusiste en los pads, los listos son los temas con que parte la mesa, para no hacerlos en cada visita,
     y los proyectos son las canciones que haces en el estudio */
  /* se conserva el nombre anterior de la app, para no perder lo guardado */ const BASE = 'manos-al-aire', DATOS = 'canciones', ARCHIVOS = 'archivos', CORTES = 'cortes', LISTOS = 'listos', PROYECTOS = 'proyectos'; let abierta = null;
  const listo = r => new Promise((s, n) => { r.onsuccess = () => s(r.result); r.onerror = () => n(r.error); });
  const cerrada = t => new Promise((s, n) => { t.oncomplete = () => s(true); t.onabort = t.onerror = () => n(t.error); });

  function abrir() {
    return abierta || (abierta = new Promise((s, n) => {
      const r = indexedDB.open(BASE, 4); // en una página sin almacenamiento esto lanza un error, y la promesa falla
      r.onupgradeneeded = () => { const d = r.result, falta = n => !d.objectStoreNames.contains(n); if (falta(DATOS)) d.createObjectStore(DATOS, { keyPath: 'clave' }); if (falta(ARCHIVOS)) d.createObjectStore(ARCHIVOS); if (falta(CORTES)) d.createObjectStore(CORTES, { keyPath: 'i' }); if (falta(LISTOS)) d.createObjectStore(LISTOS, { keyPath: 'id' }); if (falta(PROYECTOS)) d.createObjectStore(PROYECTOS, { keyPath: 'id' }); }; // lo que ya estaba guardado se queda
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); abierta = null; }; s(r.result); };
      r.onerror = () => n(r.error); r.onblocked = () => n(new Error('ocupada')); setTimeout(() => n(new Error('tarda demasiado')), 10000);
    }));
  }

  async function todas() {
    try {
      const t = (await abrir()).transaction([DATOS, ARCHIVOS]), [l, k, a] = await Promise.all([listo(t.objectStore(DATOS).getAll()), listo(t.objectStore(ARCHIVOS).getAllKeys()), listo(t.objectStore(ARCHIVOS).getAll())]);
      const m = new Map(k.map((x, i) => [x, a[i]])); return l.map(c => ({ ...c, archivo: m.get(c.clave) })).filter(c => c.archivo && c.archivo.size).sort((x, y) => x.fecha - y.fecha);
    } catch (_) { return []; }
  }

  /* con archivo la guarda entera; sin archivo solo actualiza sus datos. Devuelve false si no se pudo, por ejemplo porque no queda espacio */
  async function guardar(datos, archivo) {
    try { const t = (await abrir()).transaction(archivo ? [DATOS, ARCHIVOS] : [DATOS], 'readwrite'), fin = cerrada(t); t.objectStore(DATOS).put(datos); if (archivo) t.objectStore(ARCHIVOS).put(archivo, datos.clave); return await fin; } catch (_) { return false; }
  }
  async function quitar(clave) { try { const t = (await abrir()).transaction([DATOS, ARCHIVOS], 'readwrite'), fin = cerrada(t); t.objectStore(DATOS).delete(clave); t.objectStore(ARCHIVOS).delete(clave); return await fin; } catch (_) { return false; } }

  const cortes = async () => { try { return await listo((await abrir()).transaction(CORTES).objectStore(CORTES).getAll()); } catch (_) { return []; } };
  async function guardarCorte(c) { try { const t = (await abrir()).transaction(CORTES, 'readwrite'), fin = cerrada(t); t.objectStore(CORTES).put(c); return await fin; } catch (_) { return false; } }
  async function quitarCorte(i) { try { const t = (await abrir()).transaction(CORTES, 'readwrite'), fin = cerrada(t); t.objectStore(CORTES).delete(i); return await fin; } catch (_) { return false; } }

  const proyectos = async () => { try { return (await listo((await abrir()).transaction(PROYECTOS).objectStore(PROYECTOS).getAll())).sort((x, y) => y.fecha - x.fecha); } catch (_) { return []; } };
  async function guardarProyecto(p) { try { const t = (await abrir()).transaction(PROYECTOS, 'readwrite'), fin = cerrada(t); t.objectStore(PROYECTOS).put(p); return await fin; } catch (_) { return false; } }
  async function quitarProyecto(id) { try { const t = (await abrir()).transaction(PROYECTOS, 'readwrite'), fin = cerrada(t); t.objectStore(PROYECTOS).delete(id); return await fin; } catch (_) { return false; } }

  /* lo que grabas con el micrófono va junto a los archivos, con su propio apellido */
  const TOMA = 'toma:'; async function guardarToma(id, archivo) { try { const t = (await abrir()).transaction(ARCHIVOS, 'readwrite'), fin = cerrada(t); t.objectStore(ARCHIVOS).put(archivo, TOMA + id); return await fin; } catch (_) { return false; } }
  const toma = async id => { try { return await listo((await abrir()).transaction(ARCHIVOS).objectStore(ARCHIVOS).get(TOMA + id)) || null; } catch (_) { return null; } };
  async function tomas() { try { const o = (await abrir()).transaction(ARCHIVOS).objectStore(ARCHIVOS), r = IDBKeyRange.bound(TOMA, TOMA + '\uffff'), [k, v] = await Promise.all([listo(o.getAllKeys(r)), listo(o.getAll(r))]); return k.map((x, i) => ({ id: x.slice(TOMA.length), fecha: v[i].lastModified || 0, peso: v[i].size })); } catch (_) { return []; } }
  async function quitarTomas(l) { try { const t = (await abrir()).transaction(ARCHIVOS, 'readwrite'), fin = cerrada(t); for (const id of l) t.objectStore(ARCHIVOS).delete(TOMA + id); return await fin; } catch (_) { return false; } }

  /* un tema del comienzo, ya hecho. ver: con qué versión del código se hizo; si cambió, se hace de nuevo */
  async function temaListo(id, sr, ver) { try { const t = await listo((await abrir()).transaction(LISTOS).objectStore(LISTOS).get(id)); return t && t.sr === sr && t.ver === ver ? t : null; } catch (_) { return null; } }
  async function guardarTemaListo(t) { try { const x = (await abrir()).transaction(LISTOS, 'readwrite'), fin = cerrada(x); x.objectStore(LISTOS).put(t); return await fin; } catch (_) { return false; } }

  /* espacio que queda para guardar, en bytes; si el navegador no lo dice, se intenta igual */
  async function espacio() { try { const e = await navigator.storage.estimate(); return Math.max(0, e.quota - e.usage); } catch (_) { return Infinity; } }

  return { todas, guardar, quitar, cortes, guardarCorte, quitarCorte, temaListo, guardarTemaListo, proyectos, guardarProyecto, quitarProyecto, guardarToma, toma, tomas, quitarTomas, espacio };
})();
