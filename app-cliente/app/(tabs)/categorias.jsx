// Pestaña Categorías (tarea 40, 1 dic 2026): tarjetas de dos en dos con la
// foto de la categoría, una esquina en diagonal con su color y un «+». Las
// pone VIDA en el panel (Inventarios → Categorías); sin foto se usa la de un
// producto de la categoría. Al tocar una, sus productos (de tu tienda o de la
// más cercana que los tenga).
import { useState, useEffect, useCallback, useMemo } from 'react';
import { View, FlatList, TouchableOpacity, StyleSheet, Image, ActivityIndicator, RefreshControl, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useLocalSearchParams } from 'expo-router';
import { Text } from '../../components/Texto';
import { Icono, Buscador, useCantidades } from '../../components/ui';
import DetalleProducto from '../../components/DetalleProducto';
import { FilaProducto } from './index';
import { absImg } from '../../constants/config';
import { colores, fuentes, sombra } from '../../constants/tema';
import useCarritoStore from '../../store/carritoStore';
import { useTasaReferencial } from '../../services/moneda';
import { cargarCategorias, cargarProductos, cargarSucursales, unaPorProducto, sinAcentos } from '../../services/catalogoApp';

// Si VIDA no le puso color, uno de la marca según su posición
const COLORES = ['#5BBE6A', '#54C4E0', '#1E88E5', '#F9A825', '#EF6C00', '#8E24AA', '#00897B', '#E53935'];

function TarjetaCategoria({ c, i, ancho, onPress }) {
  const color = c.ColorCategoria || COLORES[i % COLORES.length];
  const foto = absImg(c.ImagenCategoria || c.Fotos?.[0]);
  return (
    <TouchableOpacity style={[styles.tarjeta, { width: ancho }]} activeOpacity={0.88} onPress={onPress}
      accessibilityRole="button" accessibilityLabel={`${c.Nombre}, ${c.Productos} productos`}>
      <View style={[styles.esquina, { backgroundColor: color }]} />
      <Text style={styles.nombre} numberOfLines={2}>{c.Nombre}</Text>
      <Text style={styles.cuantos}>{c.Productos} producto{c.Productos === 1 ? '' : 's'}</Text>
      <View style={styles.fotoCaja}>
        {foto ? <Image source={{ uri: foto }} style={styles.foto} /> : <Icono nombre="basket-outline" tam={40} color={colores.textoTenue} />}
      </View>
      <View style={[styles.mas, { backgroundColor: color }]}><Icono nombre="add" tam={20} color={colores.blanco} /></View>
    </TouchableOpacity>
  );
}

export default function CategoriasTab() {
  const { id: idInicial } = useLocalSearchParams(); // desde un anuncio «Mostrar una categoría»
  const { width } = useWindowDimensions();
  const tasa = useTasaReferencial();
  const { cantidadDe, mas, menos } = useCantidades();
  const idPVCarrito = useCarritoStore((s) => s.idPuntoVenta);
  const [categorias, setCategorias] = useState([]);
  const [productos, setProductos] = useState([]);
  const [sucursales, setSucursales] = useState([]);
  const [elegida, setElegida] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [abierto, setAbierto] = useState(null);

  const cargar = useCallback(async (forzar = false) => {
    const [c, p, s] = await Promise.all([cargarCategorias(forzar), cargarProductos(forzar), cargarSucursales(forzar)]);
    setCategorias(c); setProductos(p); setSucursales(s);
    setCargando(false); setRefrescando(false);
  }, []);
  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => {
    if (!idInicial || !categorias.length) return;
    const c = categorias.find((x) => String(x.idCategoria) === String(idInicial));
    if (c) setElegida(c);
  }, [idInicial, categorias]);

  const idTienda = idPVCarrito || sucursales[0]?.idPuntoVenta || null;
  const visibles = useMemo(() => {
    const q = sinAcentos(busqueda.trim());
    return q ? categorias.filter((c) => sinAcentos(c.Nombre).includes(q)) : categorias;
  }, [categorias, busqueda]);
  const deLaCategoria = useMemo(() => (!elegida ? [] : unaPorProducto(
    productos.filter((p) => String(p.idCategoria) === String(elegida.idCategoria)), sucursales, idTienda)
    .sort((a, b) => a.Nombre.localeCompare(b.Nombre))), [elegida, productos, sucursales, idTienda]);

  const ancho = (Math.min(width, 640) - 20 * 2 - 12) / 2;

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.barra}>
        {elegida ? (
          <TouchableOpacity style={styles.redondo} onPress={() => setElegida(null)} accessibilityLabel="Volver a categorías">
            <Icono nombre="arrow-back" tam={22} />
          </TouchableOpacity>
        ) : null}
        <View style={{ flex: 1 }}>
          <Text style={styles.titulo} numberOfLines={1}>{elegida ? elegida.Nombre : 'Categorías'}</Text>
          <Text style={styles.sub}>{elegida ? 'De tu tienda o la más cercana que lo tenga' : '¿Qué estás buscando hoy?'}</Text>
        </View>
      </View>
      {!elegida && (
        <View style={styles.buscarCaja}>
          <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Buscar una categoría" />
        </View>
      )}

      {cargando ? (
        <ActivityIndicator size="large" color={colores.marino} style={{ marginTop: 80 }} />
      ) : elegida ? (
        <FlatList
          data={deLaCategoria}
          keyExtractor={(p) => `${p.idProducto}-${p.idPuntoVenta}`}
          contentContainerStyle={{ paddingBottom: 24 }}
          renderItem={({ item, index }) => (
            <View>
              <FilaProducto p={item} tasa={tasa} cantidad={cantidadDe(item)} ultimo={index === deLaCategoria.length - 1}
                onAbrir={() => setAbierto(item)} onMas={() => mas(item)} onMenos={() => menos(item)} />
              {item.EnOtraTienda ? <Text style={styles.otra}>en {item.NombreSucursal}</Text> : null}
            </View>
          )}
          ListEmptyComponent={<Text style={styles.vacio}>Por ahora no hay productos en esta categoría.</Text>}
        />
      ) : (
        <FlatList
          key="rejilla"
          data={visibles}
          numColumns={2}
          keyExtractor={(c) => String(c.idCategoria)}
          columnWrapperStyle={{ gap: 12, paddingHorizontal: 20 }}
          contentContainerStyle={{ gap: 12, paddingBottom: 24, paddingTop: 4 }}
          refreshControl={<RefreshControl refreshing={refrescando} onRefresh={() => { setRefrescando(true); cargar(true); }} tintColor={colores.marino} />}
          renderItem={({ item, index }) => <TarjetaCategoria c={item} i={index} ancho={ancho} onPress={() => setElegida(item)} />}
          ListEmptyComponent={
            <View style={styles.centro}>
              <Icono nombre="grid-outline" tam={40} color={colores.textoTenue} />
              <Text style={styles.vacio}>{busqueda ? `No hay categorías con "${busqueda}".` : 'Todavía no hay categorías con productos.'}</Text>
            </View>
          }
        />
      )}

      {abierto && <DetalleProducto producto={abierto} onClose={() => setAbierto(null)} sugeridos={productos} onAbrir={setAbierto} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colores.fondo },
  barra: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 10 },
  redondo: { width: 44, height: 44, borderRadius: 22, backgroundColor: colores.superficie, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontFamily: fuentes.tituloFuerte, fontSize: 22, color: colores.marino },
  sub: { fontSize: 13, color: colores.textoSuave },
  buscarCaja: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 10 },
  tarjeta: { height: 190, borderRadius: 20, backgroundColor: colores.blanco, overflow: 'hidden', padding: 14, ...sombra },
  esquina: { position: 'absolute', top: -46, right: -46, width: 92, height: 92, transform: [{ rotate: '45deg' }], opacity: 0.9 },
  nombre: { fontFamily: fuentes.titulo, fontSize: 15, lineHeight: 19, color: colores.marino, marginRight: 34 },
  cuantos: { fontSize: 11.5, color: colores.textoSuave, fontWeight: '700' },
  fotoCaja: { flex: 1, alignItems: 'center', justifyContent: 'center', marginTop: 6 },
  foto: { width: '88%', height: '100%', resizeMode: 'contain' },
  mas: { position: 'absolute', right: 10, bottom: 10, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  otra: { marginTop: -10, marginBottom: 6, marginHorizontal: 20, fontSize: 11, fontWeight: '700', color: colores.verdeTexto },
  centro: { alignItems: 'center', padding: 32, gap: 10 },
  vacio: { textAlign: 'center', color: colores.textoSuave, padding: 24 },
});
