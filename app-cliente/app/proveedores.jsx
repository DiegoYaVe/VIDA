// Catálogo de proveedores (tareas 39, 43 y 51, 1 dic 2026). Solo salen los que
// VIDA marcó «Publicar en la app» (Proveedores → En la app). Filtros:
//   · Proveedores clave: los que VIDA destacó.
//   · Consumo local: los de un estado (Monagas, Guárico…), por estado.
//   · Lo nuestro: los nacionales, hechos en Venezuela.
//   · Revistas: los que tienen revista o flyer vigente.
// Cada proveedor muestra su logo, su revista (se pasa con el dedo) y sus
// productos que hay en las tiendas VIDA (de tu tienda o la más cercana).
import { useState, useEffect, useMemo } from 'react';
import { View, ScrollView, FlatList, TouchableOpacity, StyleSheet, Image, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text } from '../components/Texto';
import { Icono, useCantidades } from '../components/ui';
import { BotonAtras } from '../components/Cabecera';
import DetalleProducto from '../components/DetalleProducto';
import VisorRevista from '../components/VisorRevista';
import { FilaProducto } from './(tabs)/index';
import { absImg } from '../constants/config';
import { colores, fuentes, sombra } from '../constants/tema';
import useCarritoStore from '../store/carritoStore';
import { useTasaReferencial } from '../services/moneda';
import { cargarProveedores, cargarProductos, cargarSucursales, unaPorProducto } from '../services/catalogoApp';

const FILTROS = [
  { id: 'todos', texto: 'Todos', icono: 'apps' },
  { id: 'clave', texto: 'Proveedores clave', icono: 'star' },
  { id: 'local', texto: 'Consumo local', icono: 'location' },
  { id: 'nacional', texto: 'Lo nuestro', icono: 'flag' },
  { id: 'revistas', texto: 'Revistas', icono: 'book' },
];
const TITULOS = {
  todos: ['Catálogo de proveedores', 'Las marcas que llegan a las tiendas VIDA'],
  clave: ['Proveedores clave', 'Los aliados principales de VIDA'],
  local: ['Consume lo local', 'Productores de tu estado'],
  nacional: ['Lo nuestro', 'Hecho en Venezuela 🇻🇪'],
  revistas: ['Revistas y flyers', 'Las ofertas de nuestros proveedores'],
};

function Proveedor({ p, abierto, onAlternar, onRevista, productos, tasa, cantidades, onProducto }) {
  const logo = absImg(p.LogoURL);
  return (
    <View style={styles.prov}>
      <TouchableOpacity style={styles.provCabeza} activeOpacity={0.85} onPress={onAlternar} accessibilityRole="button"
        accessibilityLabel={`${p.Nombre}, ${abierto ? 'ocultar' : 'ver'} productos`}>
        <View style={styles.logo}>
          {logo ? <Image source={{ uri: logo }} style={styles.logoImg} /> : <Text style={styles.logoLetra}>{p.Nombre?.[0]}</Text>}
        </View>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.provNombre} numberOfLines={1}>{p.Nombre}</Text>
          <View style={styles.sellos}>
            {p.Destacado ? <View style={[styles.sello, { backgroundColor: '#FFF1C2' }]}><Text style={styles.selloTexto}>★ Clave</Text></View> : null}
            {p.Alcance === 'LOCAL'
              ? <View style={[styles.sello, { backgroundColor: colores.verdeClaro }]}><Text style={styles.selloTexto}>Local{p.Estado ? ` · ${p.Estado}` : ''}</Text></View>
              : <View style={[styles.sello, { backgroundColor: colores.celesteClaro }]}><Text style={styles.selloTexto}>🇻🇪 Lo nuestro</Text></View>}
          </View>
          {p.Descripcion ? <Text style={styles.provDesc} numberOfLines={2}>{p.Descripcion}</Text> : null}
        </View>
        <Icono nombre={abierto ? 'chevron-up' : 'chevron-down'} tam={18} color={colores.textoSuave} />
      </TouchableOpacity>

      {p.revistas.length > 0 && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingTop: 10 }}>
          {p.revistas.map((r) => (
            <TouchableOpacity key={r.idRevista} style={styles.revista} activeOpacity={0.9} onPress={() => onRevista(r)}
              accessibilityLabel={`Abrir ${r.Tipo === 'FLYER' ? 'flyer' : 'revista'} ${r.Titulo}`}>
              <Image source={{ uri: absImg(r.paginas[0]) }} style={styles.revistaImg} />
              <View style={styles.revistaPie}>
                <Icono nombre={r.Tipo === 'FLYER' ? 'image' : 'book'} tam={12} color={colores.blanco} />
                <Text style={styles.revistaTexto} numberOfLines={1}>{r.Titulo}</Text>
              </View>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {abierto && (
        <View style={{ marginHorizontal: -20, marginTop: 6 }}>
          {productos.length === 0
            ? <Text style={styles.sinProd}>Sus productos llegan pronto a las tiendas VIDA.</Text>
            : productos.map((x, i) => (
              <View key={`${x.idProducto}-${x.idPuntoVenta}`}>
                <FilaProducto p={x} tasa={tasa} cantidad={cantidades.cantidadDe(x)} ultimo={i === productos.length - 1}
                  onAbrir={() => onProducto(x)} onMas={() => cantidades.mas(x)} onMenos={() => cantidades.menos(x)} />
                {x.EnOtraTienda ? <Text style={styles.otra}>en {x.NombreSucursal}</Text> : null}
              </View>
            ))}
        </View>
      )}
    </View>
  );
}

export default function ProveedoresScreen() {
  const { filtro: inicial } = useLocalSearchParams();
  const tasa = useTasaReferencial();
  const cantidades = useCantidades();
  const idPVCarrito = useCarritoStore((s) => s.idPuntoVenta);
  const [filtro, setFiltro] = useState(FILTROS.some((f) => f.id === inicial) ? inicial : 'todos');
  const [estado, setEstado] = useState(null);
  const [proveedores, setProveedores] = useState([]);
  const [productos, setProductos] = useState([]);
  const [sucursales, setSucursales] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [abierto, setAbierto] = useState(null);
  const [revista, setRevista] = useState(null);
  const [producto, setProducto] = useState(null);

  useEffect(() => {
    Promise.all([cargarProveedores(), cargarProductos(), cargarSucursales()]).then(([pv, pr, s]) => {
      setProveedores(pv); setProductos(pr); setSucursales(s); setCargando(false);
    });
  }, []);

  const idTienda = idPVCarrito || sucursales[0]?.idPuntoVenta || null;
  // Estados con proveedores locales (para «Consumo local»)
  const estados = useMemo(() => {
    const m = new Map();
    proveedores.filter((p) => p.Alcance === 'LOCAL' && p.Estado).forEach((p) => m.set(p.Estado, (m.get(p.Estado) || 0) + 1));
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [proveedores]);
  const lista = useMemo(() => proveedores.filter((p) => (
    filtro === 'clave' ? p.Destacado
      : filtro === 'local' ? p.Alcance === 'LOCAL' && (!estado || p.Estado === estado)
        : filtro === 'nacional' ? p.Alcance !== 'LOCAL'
          : filtro === 'revistas' ? p.revistas.length > 0 : true)), [proveedores, filtro, estado]);
  const productosDe = (p) => unaPorProducto(productos.filter((x) => p.productos.includes(Number(x.idProducto))), sucursales, idTienda);

  const [titulo, sub] = TITULOS[filtro];
  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.barra}>
        <BotonAtras />
        <View style={{ flex: 1 }}>
          <Text style={styles.titulo} numberOfLines={1}>{titulo}</Text>
          <Text style={styles.sub}>{sub}</Text>
        </View>
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtros}>
          {FILTROS.map((f) => {
            const on = f.id === filtro;
            return (
              <TouchableOpacity key={f.id} style={[styles.filtro, on && styles.filtroOn]} onPress={() => { setFiltro(f.id); setEstado(null); }}
                accessibilityState={{ selected: on }}>
                <Icono nombre={f.icono} tam={14} color={on ? colores.blanco : colores.marino} />
                <Text style={[styles.filtroTexto, on && { color: colores.blanco }]}>{f.texto}</Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
        {filtro === 'local' && estados.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[styles.filtros, { paddingTop: 0 }]}>
            {[[null, proveedores.filter((p) => p.Alcance === 'LOCAL').length], ...estados].map(([e, n]) => (
              <TouchableOpacity key={e || 'todos'} style={[styles.estado, estado === e && styles.estadoOn]} onPress={() => setEstado(e)}>
                <Text style={[styles.estadoTexto, estado === e && { color: colores.marino }]}>{e || 'Todos los estados'} ({n})</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        )}
      </View>

      {cargando ? <ActivityIndicator size="large" color={colores.marino} style={{ marginTop: 80 }} /> : (
        <FlatList
          data={lista}
          keyExtractor={(p) => String(p.idProveedor)}
          contentContainerStyle={{ padding: 20, paddingTop: 6, gap: 14 }}
          renderItem={({ item }) => (
            <Proveedor p={item} abierto={abierto === item.idProveedor} onAlternar={() => setAbierto(abierto === item.idProveedor ? null : item.idProveedor)}
              onRevista={(r) => setRevista({ r, proveedor: item.Nombre })} productos={abierto === item.idProveedor ? productosDe(item) : []}
              tasa={tasa} cantidades={cantidades} onProducto={setProducto} />
          )}
          ListEmptyComponent={
            <View style={styles.centro}>
              <Icono nombre="business-outline" tam={40} color={colores.textoTenue} />
              <Text style={styles.vacio}>
                {proveedores.length === 0 ? 'Muy pronto conocerás aquí a los proveedores de VIDA y sus revistas de ofertas.' : 'No hay proveedores con este filtro por ahora.'}
              </Text>
            </View>
          }
        />
      )}

      {revista && <VisorRevista revista={revista.r} proveedor={revista.proveedor} onClose={() => setRevista(null)} />}
      {producto && <DetalleProducto producto={producto} onClose={() => setProducto(null)} sugeridos={productos} onAbrir={setProducto} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colores.fondo },
  barra: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 8 },
  titulo: { fontFamily: fuentes.tituloFuerte, fontSize: 20, color: colores.marino },
  sub: { fontSize: 13, color: colores.textoSuave },
  filtros: { paddingHorizontal: 20, paddingVertical: 12, gap: 8 },
  filtro: { flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 99, paddingHorizontal: 14, minHeight: 36, backgroundColor: colores.superficie },
  filtroOn: { backgroundColor: colores.marino },
  filtroTexto: { fontSize: 13, fontWeight: '800', color: colores.marino },
  estado: { borderRadius: 99, paddingHorizontal: 12, minHeight: 32, justifyContent: 'center', borderWidth: 1, borderColor: colores.bordeFuerte },
  estadoOn: { backgroundColor: colores.verdeClaro, borderColor: colores.verde },
  estadoTexto: { fontSize: 12.5, fontWeight: '700', color: colores.textoSuave },
  prov: { backgroundColor: colores.blanco, borderRadius: 20, padding: 14, ...sombra },
  provCabeza: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  logo: { width: 60, height: 60, borderRadius: 16, backgroundColor: colores.superficie, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  logoImg: { width: '100%', height: '100%', resizeMode: 'contain' },
  logoLetra: { fontFamily: fuentes.tituloFuerte, fontSize: 24, color: colores.textoTenue },
  provNombre: { fontFamily: fuentes.titulo, fontSize: 16, color: colores.marino },
  sellos: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  sello: { borderRadius: 99, paddingHorizontal: 8, paddingVertical: 2 },
  selloTexto: { fontSize: 11, fontWeight: '800', color: colores.marino },
  provDesc: { fontSize: 12.5, color: colores.textoSuave },
  revista: { width: 110, height: 150, borderRadius: 14, overflow: 'hidden', backgroundColor: colores.superficie },
  revistaImg: { width: '100%', height: '100%', resizeMode: 'cover' },
  revistaPie: { position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, paddingVertical: 5, backgroundColor: 'rgba(0,16,52,0.72)' },
  revistaTexto: { flex: 1, color: colores.blanco, fontSize: 11, fontWeight: '800' },
  sinProd: { paddingHorizontal: 20, paddingTop: 8, fontSize: 13, color: colores.textoSuave },
  otra: { marginTop: -10, marginBottom: 6, marginHorizontal: 20, fontSize: 11, fontWeight: '700', color: colores.verdeTexto },
  centro: { alignItems: 'center', padding: 32, gap: 10 },
  vacio: { textAlign: 'center', color: colores.textoSuave, fontSize: 14 },
});
