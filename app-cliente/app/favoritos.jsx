// Mis favoritos: los productos guardados con el corazón. Se guardan en el
// teléfono; al abrir se actualizan con el precio y la existencia de hoy.
import { useState, useEffect, useCallback, useMemo } from 'react';
import { View, FlatList, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text } from '../components/Texto';
import api from '../services/api';
import useAuthStore from '../store/authStore';
import useFavoritosStore, { claveFavorito } from '../store/favoritosStore';
import { colores, fuentes } from '../constants/tema';
import DetalleProducto from '../components/DetalleProducto';
import { Icono, useCantidades } from '../components/ui';
import { FilaProducto } from './(tabs)/index';
import { useTasaReferencial } from '../services/moneda';

export default function FavoritosScreen() {
  const router = useRouter();
  const { idBranch, idCuenta } = useAuthStore();
  const tasa = useTasaReferencial();
  const { cantidadDe, mas, menos } = useCantidades();
  const favoritos = useFavoritosStore((s) => s.favoritos);
  const [hoy, setHoy] = useState(null); // productos con precio y existencia de hoy
  const [refrescando, setRefrescando] = useState(false);
  const [abierto, setAbierto] = useState(null);

  const cargar = useCallback(async () => {
    try {
      const r = await api.get('/delivery/productos', { params: { idBranch, idCuenta } });
      setHoy(r.data?.productos ?? r.data ?? []);
    } catch { setHoy(null); }
    finally { setRefrescando(false); }
  }, [idBranch, idCuenta]);
  useEffect(() => { cargar(); }, [cargar]);

  const lista = useMemo(() => {
    const porClave = new Map((hoy || []).map((p) => [claveFavorito(p), p]));
    return Object.values(favoritos)
      .sort((a, b) => (b.agregado || 0) - (a.agregado || 0))
      .map((f) => {
        const actual = porClave.get(claveFavorito(f));
        // Sin datos de hoy se muestra la copia guardada; si ya no hay, se marca agotado
        return actual || { ...f, StockDisponible: hoy ? 0 : f.StockDisponible, Agotado: !!hoy };
      });
  }, [favoritos, hoy]);

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />
      <View style={styles.barra}>
        <TouchableOpacity style={styles.redondo} onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))} accessibilityLabel="Volver">
          <Icono nombre="arrow-back" tam={22} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.titulo}>Mis favoritos</Text>
          <Text style={styles.sub}>{lista.length ? `${lista.length} producto${lista.length === 1 ? '' : 's'} guardado${lista.length === 1 ? '' : 's'}` : 'Tus productos guardados'}</Text>
        </View>
      </View>

      <FlatList
        data={lista}
        keyExtractor={(p) => claveFavorito(p)}
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 32, flexGrow: 1 }}
        refreshControl={<RefreshControl refreshing={refrescando} onRefresh={() => { setRefrescando(true); cargar(); }} tintColor={colores.marino} />}
        renderItem={({ item, index }) => (
          <View>
            <FilaProducto p={item} tasa={tasa} cantidad={cantidadDe(item)} ultimo={index === lista.length - 1}
              onAbrir={() => !item.Agotado && setAbierto(item)} onMas={() => !item.Agotado && mas(item)} onMenos={() => menos(item)} />
            {item.Agotado ? <Text style={styles.agotado}>Ya no está disponible en {item.NombreSucursal || 'esta tienda'}</Text> : null}
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.centro}>
            <View style={styles.vacioIcono}><Icono nombre="heart-outline" tam={36} /></View>
            <Text style={styles.vacioTitulo}>Aún no tienes favoritos</Text>
            <Text style={styles.vacio}>Toca el corazón ❤️ en un producto para guardarlo aquí y pedirlo más rápido.</Text>
            <TouchableOpacity style={styles.boton} onPress={() => router.replace('/(tabs)')}><Text style={styles.botonTexto}>Ir a comprar</Text></TouchableOpacity>
          </View>
        }
      />

      {abierto && <DetalleProducto producto={abierto} onClose={() => setAbierto(null)} sugeridos={hoy || []} onAbrir={setAbierto} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colores.fondo },
  barra: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  redondo: { width: 44, height: 44, borderRadius: 22, backgroundColor: colores.superficie, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontFamily: fuentes.tituloFuerte, fontSize: 20, color: colores.marino },
  sub: { fontSize: 13, color: colores.textoSuave },
  agotado: { marginHorizontal: 20, marginTop: -8, marginBottom: 8, fontSize: 12, fontWeight: '700', color: colores.error },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 10 },
  vacioIcono: { width: 76, height: 76, borderRadius: 38, backgroundColor: colores.superficie, alignItems: 'center', justifyContent: 'center' },
  vacioTitulo: { fontFamily: fuentes.titulo, fontSize: 17, color: colores.marino, textAlign: 'center' },
  vacio: { textAlign: 'center', color: colores.textoSuave, fontSize: 14 },
  boton: { backgroundColor: colores.marino, borderRadius: 99, paddingHorizontal: 22, minHeight: 44, justifyContent: 'center', marginTop: 4 },
  botonTexto: { color: colores.blanco, fontWeight: '800' },
});
