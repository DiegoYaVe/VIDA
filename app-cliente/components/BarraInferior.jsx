// Barra inferior (rediseño del 1 dic 2026, pedido de Lila y el equipo):
// Inicio · Categorías · PLUS · Estrella · Carrito. Tiendas, Mis pedidos y la
// cuenta se abren desde el muñequito de arriba a la derecha (Mi perfil).
// Mientras hay productos, encima va la barra "Ver carrito" en las pestañas de
// compra, y el Carrito lleva el número de productos.
import { View, TouchableOpacity, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { Text } from './Texto';
import { Icono, BarraCarrito } from './ui';
import { colores } from '../constants/tema';
import useCarritoStore from '../store/carritoStore';

const PESTANAS = [
  { ruta: 'index', etiqueta: 'Inicio', icono: 'home' },
  { ruta: 'categorias', etiqueta: 'Categorías', icono: 'grid' },
  { ruta: 'plus', etiqueta: 'PLUS', icono: 'star' },
  { ruta: 'estrella', etiqueta: 'Estrella', icono: 'sparkles' },
  { ruta: 'carrito', etiqueta: 'Carrito', icono: 'cart' },
];
const CON_CARRITO = ['index', 'tiendas', 'categorias', 'plus', 'estrella']; 

export function IconoCarrito({ tam = 24, color = colores.marino }) {
  return (
    <Svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <Circle cx={9} cy={20} r={1.5} />
      <Circle cx={18} cy={20} r={1.5} />
      <Path d="M3 4h2l2.4 11.2a2 2 0 0 0 2 1.6h7.7a2 2 0 0 0 2-1.5L21 8H6" />
    </Svg>
  );
}

export default function BarraInferior({ state, navigation }) {
  const insets = useSafeAreaInsets();
  const enCarrito = useCarritoStore((s) => s.items.reduce((a, i) => a + i.Cantidad, 0));
  const actual = state.routes[state.index]?.name;
  // El carrito es una pantalla completa (con su propia hoja de pago)
  if (actual === 'carrito') return null;

  const ir = (ruta) => {
    const r = state.routes.find((x) => x.name === ruta);
    if (!r) return;
    const evento = navigation.emit({ type: 'tabPress', target: r.key, canPreventDefault: true });
    if (actual !== ruta && !evento.defaultPrevented) navigation.navigate(ruta);
  };

  return (
    <View style={styles.contenedor}>
      {CON_CARRITO.includes(actual) && <View style={styles.carrito}><BarraCarrito enLinea /></View>}
      <View style={[styles.barra, { paddingBottom: Math.max(insets.bottom, 6) }]}>
        {PESTANAS.map((p) => {
          const on = actual === p.ruta;
          return (
            <TouchableOpacity key={p.ruta} style={styles.pestana} onPress={() => ir(p.ruta)}
              accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={p.etiqueta}>
              <View>
                <Icono nombre={on ? p.icono : `${p.icono}-outline`} tam={24} color={on ? colores.marino : colores.textoTenue} />
                {p.ruta === 'carrito' && enCarrito > 0 ? (
                  <View style={styles.globo}><Text style={styles.globoTexto}>{enCarrito > 99 ? '99+' : enCarrito}</Text></View>
                ) : null}
              </View>
              <Text style={[styles.texto, on && styles.textoActivo]}>{p.etiqueta}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  contenedor: { backgroundColor: colores.blanco },
  carrito: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 4 },
  barra: { flexDirection: 'row', backgroundColor: colores.blanco, borderTopWidth: 1, borderTopColor: colores.separador, paddingTop: 6 },
  pestana: { flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center', gap: 2 },
  texto: { fontSize: 11, fontWeight: '700', color: colores.textoTenue },
  textoActivo: { fontWeight: '800', color: colores.marino },
  globo: { position: 'absolute', top: -6, right: -12, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: colores.verde, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: colores.blanco },
  globoTexto: { color: colores.blanco, fontSize: 10, fontWeight: '900' },
});
