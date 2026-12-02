import { test } from 'node:test';
import assert from 'node:assert/strict';
import { textoPromo, selloPromo, bannerDePromo, armarInicio, validarBanner } from '../src/domain/bannersApp.mjs';

test('texto y sello de cada tipo de promoción', () => {
  assert.equal(textoPromo({ Tipo: 'DESCUENTO_PCT', Valor: 20 }), '20% de descuento');
  assert.equal(textoPromo({ Tipo: 'DESCUENTO_USD', Valor: 1.5 }), '$1.50 de descuento');
  assert.equal(textoPromo({ Tipo: 'PRECIO_ESPECIAL', Valor: 1 }), 'Precio especial $1');
  assert.equal(textoPromo({ Tipo: 'NXM', Valor: 3, Valor2: 2 }), 'Lleva 3 y paga 2');
  assert.equal(selloPromo({ Tipo: 'DESCUENTO_PCT', Valor: 15 }), '-15%');
  assert.equal(selloPromo({ Tipo: 'NXM', Valor: 2, Valor2: 1 }), '2x1');
  assert.equal(selloPromo({ Tipo: 'PRECIO_ESPECIAL', Valor: 1 }), 'OFERTA');
});

test('la tarjeta automática lleva al producto, la categoría o a ofertas', () => {
  const prod = bannerDePromo({ idPromocion: 5, Nombre: 'Primer mes', Tipo: 'PRECIO_ESPECIAL', Valor: 1, Alcance: 'PRODUCTO', idProducto: 42 });
  assert.equal(prod.Accion, 'PRODUCTO');
  assert.equal(prod.Destino, '42');
  assert.equal(prod.Automatico, true);
  const cat = bannerDePromo({ idPromocion: 6, Nombre: 'Bebidas', Tipo: 'DESCUENTO_PCT', Valor: 10, Alcance: 'CATEGORIA', idCategoria: 7 });
  assert.equal(cat.Accion, 'CATEGORIA');
  const todo = bannerDePromo({ idPromocion: 7, Nombre: 'Todo', Tipo: 'DESCUENTO_PCT', Valor: 10, Alcance: 'TODO' });
  assert.equal(todo.Accion, 'OFERTAS');
  assert.match(todo.Subtitulo, /toda la tienda/);
});

test('promo del día: la marcada en el panel gana a las automáticas', () => {
  const promos = [{ idPromocion: 1, Nombre: 'Auto', Tipo: 'DESCUENTO_PCT', Valor: 10, Alcance: 'TODO' }];
  const subidos = [
    { idBanner: 1, Titulo: 'Normal', Accion: 'OFERTAS', EsPromoDelDia: false },
    { idBanner: 2, Titulo: 'La del día', Accion: 'CLUB', EsPromoDelDia: true },
  ];
  const r = armarInicio(subidos, promos);
  assert.equal(r.banners.length, 3);
  assert.equal(r.banners[0].id, 'banner-1');
  assert.equal(r.promoDelDia.id, 'banner-2');
  assert.equal(armarInicio([], promos).promoDelDia.id, 'promo-1');
  assert.equal(armarInicio([], []).promoDelDia, null);
});

test('validación de lo que manda el panel', () => {
  assert.match(validarBanner({}).error, /título/);
  assert.match(validarBanner({ Titulo: 'x', Accion: 'PRODUCTO' }).error, /producto/);
  assert.match(validarBanner({ Titulo: 'x', Accion: 'URL', Destino: 'http://a.com' }).error, /https/);
  assert.match(validarBanner({ Titulo: 'x', FechaInicio: '2026-12-10', FechaFin: '2026-12-01' }).error, /antes/);
  assert.match(validarBanner({ Titulo: 'x', ColorFondo: 'rojo' }).error, /Color/);
  const ok = validarBanner({ Titulo: ' Navidad ', Accion: 'OFERTAS', Destino: '99', Orden: '3', EsPromoDelDia: 1 });
  assert.equal(ok.datos.Titulo, 'Navidad');
  assert.equal(ok.datos.Destino, null); // ofertas no usa destino
  assert.equal(ok.datos.Orden, 3);
  assert.equal(ok.datos.EsPromoDelDia, true);
});

// ── Tarea 31: anuncios al abrir, flash y aliados ──
test('cada anuncio va a su lugar: carrusel, apertura, flash y aliados', () => {
  const r = armarInicio([
    { idBanner: 1, Titulo: 'Agua VIDA ya disponible', Accion: 'NINGUNA', Ubicacion: 'APERTURA' },
    { idBanner: 2, Titulo: 'Farmacia aliada', Accion: 'URL', Destino: 'https://x.com', Ubicacion: 'ALIADO' },
    { idBanner: 3, Titulo: 'Café PLUS', Accion: 'PRODUCTO', Destino: '5', Ubicacion: 'FLASH' },
    { idBanner: 4, Titulo: 'Ofertas', Accion: 'OFERTAS' },
  ], []);
  assert.deepEqual(r.banners.map((b) => b.id), ['banner-4']);
  assert.deepEqual([r.apertura[0].id, r.aliados[0].id, r.flash[0].id], ['banner-1', 'banner-2', 'banner-3']);
});

test('la ubicación se valida y por defecto es el carrusel', () => {
  assert.equal(validarBanner({ Titulo: 'X', Ubicacion: 'apertura' }).datos.Ubicacion, 'APERTURA');
  assert.equal(validarBanner({ Titulo: 'X', Ubicacion: 'otra' }).datos.Ubicacion, 'CARRUSEL');
  assert.equal(validarBanner({ Titulo: 'X' }).datos.Ubicacion, 'CARRUSEL');
});
