// Qué pasa al tocar un anuncio fuera del inicio (Aliados, anuncios a pantalla
// completa): lo mismo que en el carrusel, pero navegando a la pantalla que
// corresponde. El inicio tiene su propia versión que abre el producto ahí mismo.
import { Linking } from 'react-native';

export function abrirAnuncio(router, b) {
  if (!b) return;
  switch (b.Accion) {
    case 'PRODUCTO': return router.push({ pathname: '/buscar', params: { idProducto: String(b.Destino || '') } });
    case 'CATEGORIA': return router.push({ pathname: '/(tabs)/categorias', params: { id: String(b.Destino || '') } });
    case 'CLUB': return router.push('/mi-club');
    case 'TIENDAS': return router.push('/(tabs)/tiendas');
    case 'OFERTAS': return router.push('/ofertas');
    case 'URL': return /^https:\/\//.test(b.Destino || '') ? Linking.openURL(b.Destino).catch(() => {}) : undefined;
    default: return undefined;
  }
}
