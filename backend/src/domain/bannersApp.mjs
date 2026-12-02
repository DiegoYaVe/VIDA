// Banners del inicio de la app VIDA Compras (lógica pura, sin BD).
// Dos fuentes:
//   · Los que la empresa sube en el panel (VIDA_APP_BANNERS, con imagen).
//   · Tarjetas armadas solas con las promociones vigentes, para que el
//     carrusel nunca quede vacío mientras haya ofertas.
// La "promo del día" (ventana al abrir la app) es el banner marcado como tal
// en el panel o, si no hay, la primera promoción vigente.

export const ACCIONES_BANNER = ['OFERTAS', 'PRODUCTO', 'CATEGORIA', 'CLUB', 'TIENDAS', 'URL', 'NINGUNA'];
// Dónde sale cada anuncio (tarea 31, sql/70):
//   CARRUSEL: el carrusel del inicio · APERTURA: a pantalla completa al abrir la
//   app, sin precio · FLASH: a pantalla completa, de vez en cuando, mientras se
//   navega · ALIADO: en la sección «Aliados» (gremiales y patrocinantes)
export const UBICACIONES_BANNER = ['CARRUSEL', 'APERTURA', 'FLASH', 'ALIADO'];
// Colores VIDA para las tarjetas automáticas (texto blanco encima)
const COLORES_AUTO = ['#001034', '#0C2A5E', '#1A6A9A', '#1F7A3F'];

const num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const monto = (v) => `$${num(v).toFixed(2).replace(/\.00$/, '')}`;

// Lo que ofrece la promo en pocas palabras
export function textoPromo(p) {
  if (p.Tipo === 'DESCUENTO_PCT') return `${num(p.Valor)}% de descuento`;
  if (p.Tipo === 'DESCUENTO_USD') return `${monto(p.Valor)} de descuento`;
  if (p.Tipo === 'PRECIO_ESPECIAL') return `Precio especial ${monto(p.Valor)}`;
  if (p.Tipo === 'NXM') return `Lleva ${num(p.Valor)} y paga ${num(p.Valor2)}`;
  return 'Oferta especial';
}

// Etiqueta corta para la esquina de la tarjeta ("-20%", "3x2", "OFERTA")
export function selloPromo(p) {
  if (p.Tipo === 'DESCUENTO_PCT') return `-${num(p.Valor)}%`;
  if (p.Tipo === 'NXM') return `${num(p.Valor)}x${num(p.Valor2)}`;
  return 'OFERTA';
}

// Tarjeta automática a partir de una promoción vigente
export function bannerDePromo(p, i = 0) {
  const alcance = p.Alcance === 'PRODUCTO' && p.idProducto != null
    ? { Accion: 'PRODUCTO', Destino: String(p.idProducto) }
    : p.Alcance === 'CATEGORIA' && p.idCategoria != null
      ? { Accion: 'CATEGORIA', Destino: String(p.idCategoria) }
      : { Accion: 'OFERTAS', Destino: null };
  return {
    id: `promo-${p.idPromocion}`,
    Titulo: String(p.Nombre || textoPromo(p)).slice(0, 80),
    Subtitulo: p.Alcance === 'TODO' ? `${textoPromo(p)} en toda la tienda` : textoPromo(p),
    Sello: selloPromo(p),
    ImagenURL: null,
    ColorFondo: COLORES_AUTO[i % COLORES_AUTO.length],
    ...alcance,
    Automatico: true,
  };
}

// Banner subido en el panel, tal como lo recibe la app
export function bannerSubido(b) {
  return {
    id: `banner-${b.idBanner}`,
    Titulo: b.Titulo,
    Subtitulo: b.Subtitulo || null,
    Sello: null,
    ImagenURL: b.ImagenURL || null,
    ColorFondo: b.ColorFondo || COLORES_AUTO[0],
    Accion: ACCIONES_BANNER.includes(b.Accion) ? b.Accion : 'NINGUNA',
    Destino: b.Destino ?? null,
    EsPromoDelDia: !!b.EsPromoDelDia,
    Ubicacion: UBICACIONES_BANNER.includes(b.Ubicacion) ? b.Ubicacion : 'CARRUSEL',
    Automatico: false,
  };
}

export function armarInicio(subidos = [], promos = []) {
  const todos = subidos.map(bannerSubido);
  const de = (u) => todos.filter((b) => b.Ubicacion === u);
  const propios = de('CARRUSEL');
  const auto = promos.map((p, i) => bannerDePromo(p, i));
  const promoDelDia = propios.find((b) => b.EsPromoDelDia) || auto[0] || null;
  return {
    banners: [...propios, ...auto].slice(0, 10), promoDelDia,
    apertura: de('APERTURA'), flash: de('FLASH'), aliados: de('ALIADO'),
  };
}

const fechaValida = (s) => s == null || s === '' || (/^\d{4}-\d{2}-\d{2}$/.test(String(s)) && !Number.isNaN(Date.parse(s)));

// Revisa lo que manda el panel. Devuelve { datos } o { error }.
export function validarBanner(body = {}) {
  const Titulo = String(body.Titulo ?? '').trim();
  if (!Titulo) return { error: 'Escribe el título del banner' };
  if (Titulo.length > 80) return { error: 'El título admite hasta 80 letras' };
  const Subtitulo = String(body.Subtitulo ?? '').trim();
  if (Subtitulo.length > 160) return { error: 'El texto admite hasta 160 letras' };
  const Accion = String(body.Accion || 'OFERTAS').toUpperCase();
  if (!ACCIONES_BANNER.includes(Accion)) return { error: 'Acción no válida' };
  const Destino = String(body.Destino ?? '').trim();
  if (['PRODUCTO', 'CATEGORIA'].includes(Accion) && !/^\d+$/.test(Destino)) {
    return { error: Accion === 'PRODUCTO' ? 'Elige el producto del banner' : 'Elige la categoría del banner' };
  }
  if (Accion === 'URL' && !/^https:\/\/[^\s]{4,290}$/.test(Destino)) return { error: 'El enlace debe empezar con https://' };
  const ColorFondo = String(body.ColorFondo ?? '').trim();
  if (ColorFondo && !/^#[0-9A-Fa-f]{6}$/.test(ColorFondo)) return { error: 'Color no válido' };
  if (!fechaValida(body.FechaInicio) || !fechaValida(body.FechaFin)) return { error: 'Fecha no válida' };
  if (body.FechaInicio && body.FechaFin && body.FechaFin < body.FechaInicio) return { error: 'La fecha final es antes que la inicial' };
  const Orden = Math.max(0, Math.min(999, parseInt(body.Orden, 10) || 0));
  return {
    datos: {
      Titulo,
      Subtitulo: Subtitulo || null,
      Accion,
      Destino: ['PRODUCTO', 'CATEGORIA', 'URL'].includes(Accion) ? Destino : null,
      ColorFondo: ColorFondo || null,
      Orden,
      EsPromoDelDia: !!body.EsPromoDelDia,
      FechaInicio: body.FechaInicio || null,
      FechaFin: body.FechaFin || null,
      Status: body.Status === 'INACTIVO' ? 'INACTIVO' : 'ACTIVO',
      Ubicacion: UBICACIONES_BANNER.includes(String(body.Ubicacion || '').toUpperCase()) ? String(body.Ubicacion).toUpperCase() : 'CARRUSEL',
    },
  };
}
