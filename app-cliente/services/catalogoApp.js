// Datos del catálogo que comparten varias pantallas (1 dic 2026): productos con
// su tienda, tiendas por cercanía, categorías con foto y color, lo más vendido
// y los proveedores que VIDA publicó en la app. Se guardan un minuto para no
// pedirlos otra vez en cada pestaña. Si algo falla, esa parte queda vacía y el
// resto sigue.
import api from './api';
import useAuthStore from '../store/authStore';
import { obtenerUbicacion, ordenarPorCercania } from './cercania';

const VIGENCIA_MS = 60 * 1000;
const cache = {};

function pedir(clave, fn, forzar) {
  const c = cache[clave];
  if (!forzar && c && Date.now() - c.t < VIGENCIA_MS) return c.promesa;
  const promesa = fn().catch(() => { delete cache[clave]; return null; });
  cache[clave] = { t: Date.now(), promesa };
  return promesa;
}
const params = () => {
  const { idBranch, idCuenta } = useAuthStore.getState();
  return { idBranch, idCuenta };
};

export const cargarProductos = (forzar) => pedir('productos',
  () => api.get('/delivery/productos', { params: params() }).then((r) => r.data?.productos ?? r.data ?? []), forzar).then((x) => x || []);

export const cargarSucursales = (forzar) => pedir('sucursales', async () => {
  const [r, pos] = await Promise.all([
    api.get('/delivery/sucursales', { params: params() }),
    obtenerUbicacion({ pedirUnaVez: true }),
  ]);
  return ordenarPorCercania(r.data?.sucursales ?? r.data ?? [], pos);
}, forzar).then((x) => x || []);

export const cargarCategorias = (forzar) => pedir('categorias',
  () => api.get('/delivery/categorias', { params: params() }).then((r) => r.data || []), forzar).then((x) => x || []);

export const cargarPopulares = (forzar) => pedir('populares',
  () => api.get('/delivery/populares', { params: params() }).then((r) => r.data || []), forzar).then((x) => x || []);

export const cargarProveedores = (forzar) => pedir('proveedores',
  () => api.get('/delivery/proveedores-app', { params: params() }).then((r) => r.data || []), forzar).then((x) => x || []);

// De las filas (producto, tienda), una por producto: la de la tienda elegida
// si lo tiene; si no, la de la tienda más cercana que lo tenga.
export function unaPorProducto(productos, sucursales, idTienda) {
  const orden = new Map(sucursales.map((s, i) => [String(s.idPuntoVenta), i]));
  const mejor = new Map();
  for (const p of productos) {
    const k = String(p.idProducto);
    const actual = mejor.get(k);
    const rank = String(p.idPuntoVenta) === String(idTienda) ? -1 : (orden.get(String(p.idPuntoVenta)) ?? 9999);
    if (!actual || rank < actual.rank) mejor.set(k, { p, rank });
  }
  return [...mejor.values()].map(({ p, rank }) => ({ ...p, EnOtraTienda: rank !== -1 && !!idTienda }));
}

// Normaliza para buscar sin acentos ni mayúsculas
export const sinAcentos = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
