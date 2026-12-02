// Datos del inicio que comparten varias pantallas: banners, promo del día y
// contacto/redes (GET /delivery/inicio). Se guardan un minuto para no pedirlos
// de nuevo en cada pantalla.
import { Share, Platform } from 'react-native';
import api from './api';
import useAuthStore from '../store/authStore';

const VIGENCIA_MS = 60 * 1000;
// apertura / flash / aliados: anuncios a pantalla completa y de aliados (tarea 31)
const VACIO = { banners: [], promoDelDia: null, apertura: [], flash: [], aliados: [], contacto: { canales: [], app: { android: null, ios: null } } };
let cache = null; // { t, promesa }

export function cargarInicio({ forzar = false } = {}) {
  if (!forzar && cache && Date.now() - cache.t < VIGENCIA_MS) return cache.promesa;
  const { idBranch, idCuenta } = useAuthStore.getState();
  const promesa = api.get('/delivery/inicio', { params: { idBranch, idCuenta } })
    .then((r) => ({ ...VACIO, ...r.data, contacto: { ...VACIO.contacto, ...(r.data?.contacto || {}) } }))
    .catch(() => { cache = null; return VACIO; });
  cache = { t: Date.now(), promesa };
  return promesa;
}

// Mensaje con el enlace de la app para mandarlo por WhatsApp, etc.
export async function compartirApp() {
  const { contacto } = await cargarInicio();
  const { android, ios } = contacto.app || {};
  const enlaces = Platform.OS === 'ios' && ios ? [ios] : [android, ios].filter(Boolean);
  const texto = `¡Pide tu agua VIDA y todo lo de la bodega sin salir de casa! Descarga la app VIDA Compras:\n${enlaces.join('\n')}`;
  try { await Share.share({ message: texto }); } catch { /* lo canceló */ }
}

export async function compartirProducto(p, precioTexto) {
  const { contacto } = await cargarInicio();
  const { android, ios } = contacto.app || {};
  const enlace = Platform.OS === 'ios' && ios ? ios : android;
  const texto = `Mira ${p.Nombre}${precioTexto ? ` a ${precioTexto}` : ''}${p.NombreSucursal ? ` en ${p.NombreSucursal}` : ''}. Pídelo en la app VIDA Compras${enlace ? `: ${enlace}` : '.'}`;
  try { await Share.share({ message: texto }); } catch { /* lo canceló */ }
}
