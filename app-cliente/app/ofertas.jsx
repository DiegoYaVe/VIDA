// Ofertas: todos los productos con promoción vigente, agrupados por tienda
// (la más cercana primero). Se llega desde el botón "Ofertas" del inicio y
// desde los banners de promociones.
import { useState, useEffect, useCallback, useMemo } from 'react';
import { View, SectionList, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text } from '../components/Texto';
import api from '../services/api';
import useAuthStore from '../store/authStore';
import { colores, fuentes } from '../constants/tema';
import DetalleProducto from '../components/DetalleProducto';
import { Icono, Buscador, useCantidades } from '../components/ui';
import { FilaProducto } from './(tabs)/index';
import { obtenerUbicacion, ordenarPorCercania, textoDistancia } from '../services/cercania';
import { useTasaReferencial } from '../services/moneda';

const conOferta = (p) => p.PrecioPromo != null || !!p.PromoBadge;

export default function OfertasScreen() {
  const router = useRouter();
  const { idBranch, idCuenta } = useAuthStore();
  const tasa = useTasaReferencial();
  const { cantidadDe, mas, menos } = useCantidades();
  const [productos, setProductos] = useState([]);
  const [sucursales, setSucursales] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [cargando, setCargando] = useState(true);
  const [refrescando, setRefrescando] = useState(false);
  const [error, setError] = useState('');
  const [abierto, setAbierto] = useState(null);

  const cargar = useCallback(async () => {
    try {
      setError('');
      const [prodRes, sucRes, pos] = await Promise.all([
        api.get('/delivery/productos', { params: { idBranch, idCuenta } }),
        api.get('/delivery/sucursales', { params: { idBranch, idCuenta } }),
        obtenerUbicacion({ pedirUnaVez: true }),
      ]);
      setProductos((prodRes.data?.productos ?? prodRes.data ?? []).filter(conOferta));
      setSucursales(ordenarPorCercania(sucRes.data?.sucursales ?? sucRes.data ?? [], pos));
    } catch (e) {
      setError(e.message);
    } finally {
      setCargando(false);
      setRefrescando(false);
    }
  }, [idBranch, idCuenta]);
  useEffect(() => { cargar(); }, [cargar]);

  const secciones = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const lista = q ? productos.filter((p) => (p.Nombre || '').toLowerCase().includes(q)) : productos;
    return sucursales
      .map((s) => ({ ...s, data: lista.filter((p) => String(p.idPuntoVenta) === String(s.idPuntoVenta)) }))
      .filter((s) => s.data.length > 0);
  }, [productos, sucursales, busqueda]);

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />
      <View style={styles.barra}>
        <TouchableOpacity style={styles.redondo} onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))} accessibilityLabel="Volver">
          <Icono nombre="arrow-back" tam={22} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.titulo} numberOfLines={1}>Ofertas</Text>
          <Text style={styles.sub}>Descuentos y promociones de hoy</Text>
        </View>
      </View>
      <View style={styles.buscarCaja}>
        <Buscador valor={busqueda} onCambiar={setBusqueda} placeholder="Buscar en ofertas" />
      </View>

      {cargando ? (
        <ActivityIndicator size="large" color={colores.marino} style={{ marginTop: 80 }} />
      ) : error ? (
        <View style={styles.centro}>
          <Icono nombre="cloud-offline-outline" tam={40} color={colores.textoTenue} />
          <Text style={styles.error}>{error}</Text>
          <TouchableOpacity style={styles.boton} onPress={cargar}><Text style={styles.botonTexto}>Reintentar</Text></TouchableOpacity>
        </View>
      ) : (
        <SectionList
          sections={secciones}
          keyExtractor={(p) => `${p.idProducto}-${p.idPuntoVenta}`}
          stickySectionHeadersEnabled={false}
          contentContainerStyle={{ paddingBottom: 32, flexGrow: 1 }}
          refreshControl={<RefreshControl refreshing={refrescando} onRefresh={() => { setRefrescando(true); cargar(); }} tintColor={colores.marino} />}
          renderSectionHeader={({ section }) => (
            <TouchableOpacity style={styles.tienda} activeOpacity={0.8} onPress={() => router.push(`/sucursal/${section.idPuntoVenta}`)}
              accessibilityLabel={`Ver la tienda ${section.NomComercial}`}>
              <View style={styles.tiendaIcono}><Icono nombre="pricetags" tam={18} color={colores.marino} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.tiendaNombre} numberOfLines={1}>{section.NomComercial}</Text>
                <Text style={styles.tiendaSub} numberOfLines={1}>
                  {[textoDistancia(section.DistanciaKm), `${section.data.length} oferta${section.data.length === 1 ? '' : 's'}`].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <Icono nombre="chevron-forward" tam={18} color={colores.textoSuave} />
            </TouchableOpacity>
          )}
          renderItem={({ item, index, section }) => (
            <FilaProducto p={item} tasa={tasa} cantidad={cantidadDe(item)} ultimo={index === section.data.length - 1}
              onAbrir={() => setAbierto(item)} onMas={() => mas(item)} onMenos={() => menos(item)} />
          )}
          ListEmptyComponent={
            <View style={styles.centro}>
              <View style={styles.vacioIcono}><Icono nombre="pricetags-outline" tam={36} /></View>
              <Text style={styles.vacioTitulo}>{busqueda ? `No encontramos "${busqueda}" en ofertas` : 'Hoy no hay ofertas cerca de ti'}</Text>
              <Text style={styles.vacio}>Vuelve pronto: cada semana hay promociones nuevas.</Text>
              <TouchableOpacity style={styles.boton} onPress={() => router.replace('/productos-club')}>
                <Text style={styles.botonTexto}>Ver productos PLUS</Text>
              </TouchableOpacity>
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
  barra: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 8 },
  redondo: { width: 44, height: 44, borderRadius: 22, backgroundColor: colores.superficie, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontFamily: fuentes.tituloFuerte, fontSize: 20, color: colores.marino },
  sub: { fontSize: 13, color: colores.textoSuave },
  buscarCaja: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 6 },
  tienda: { flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 20, marginTop: 18, paddingVertical: 10,
    paddingHorizontal: 12, borderRadius: 16, backgroundColor: colores.superficie },
  tiendaIcono: { width: 36, height: 36, borderRadius: 12, backgroundColor: colores.blanco, alignItems: 'center', justifyContent: 'center' },
  tiendaNombre: { fontWeight: '800', fontSize: 15, color: colores.marino },
  tiendaSub: { fontSize: 12, color: colores.textoSuave },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  vacioIcono: { width: 76, height: 76, borderRadius: 38, backgroundColor: colores.superficie, alignItems: 'center', justifyContent: 'center' },
  vacioTitulo: { fontFamily: fuentes.titulo, fontSize: 17, color: colores.marino, textAlign: 'center' },
  error: { color: colores.error, textAlign: 'center', fontSize: 14 },
  boton: { backgroundColor: colores.marino, borderRadius: 99, paddingHorizontal: 22, minHeight: 44, justifyContent: 'center' },
  botonTexto: { color: colores.blanco, fontWeight: '800' },
  vacio: { textAlign: 'center', color: colores.textoSuave, fontSize: 14 },
});
