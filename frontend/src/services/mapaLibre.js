// src/services/mapaLibre.js
// Mapas SIN Google (tarea 47, desde el 1 dic 2026): MapLibre GL + OpenFreeMap.
// No llevan key, no cobran y no tienen límite de uso. MapLibre se carga una sola
// vez desde el CDN (como el mapa de Logística), así no pesa en el panel.
// La búsqueda de direcciones usa Nominatim (OpenStreetMap), también gratis.
const VERSION = '4.7.1';
export const ESTILO_MAPA = 'https://tiles.openfreemap.org/styles/liberty';
export const CENTRO_VENEZUELA = [-66.0, 8.0]; // [lng, lat]

let promesa = null;
export function cargarMapLibre() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  if (promesa) return promesa;
  promesa = new Promise((resolve, reject) => {
    const css = document.createElement('link');
    css.rel = 'stylesheet';
    css.href = `https://unpkg.com/maplibre-gl@${VERSION}/dist/maplibre-gl.css`;
    document.head.appendChild(css);
    const s = document.createElement('script');
    s.src = `https://unpkg.com/maplibre-gl@${VERSION}/dist/maplibre-gl.js`;
    s.async = true;
    s.onload = () => (window.maplibregl ? resolve(window.maplibregl) : reject(new Error('error')));
    s.onerror = () => { promesa = null; reject(new Error('error')); };
    document.head.appendChild(s);
  });
  return promesa;
}

// Busca una dirección en Venezuela → [{ nombre, lat, lng }]
export async function buscarDireccion(texto) {
  const q = String(texto || '').trim();
  if (q.length < 3) return [];
  const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=ve&accept-language=es&q=${encodeURIComponent(q)}`;
  const r = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!r.ok) throw new Error('No se pudo buscar la dirección');
  const lista = await r.json();
  return lista.map((x) => ({ nombre: x.display_name, lat: Number(x.lat), lng: Number(x.lon) }));
}

// Enlace para abrir un punto en un mapa (OpenStreetMap; en el teléfono ofrece
// abrirlo con la app de mapas que tenga)
export const enlaceMapa = (lat, lng) => `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
