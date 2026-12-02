// Aliados (tarea 31, pedido de Lila): gremios, aliados y patrocinantes de VIDA.
// Son los anuncios que VIDA sube en el panel con «Dónde sale: Sección Aliados».
import { useState, useEffect } from 'react';
import { View, FlatList, StyleSheet, ActivityIndicator, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text } from '../components/Texto';
import { Icono } from '../components/ui';
import { BotonAtras } from '../components/Cabecera';
import { TarjetaBanner } from '../components/CarruselBanners';
import { cargarInicio } from '../services/inicioApp';
import { abrirAnuncio } from '../services/accionBanner';
import { colores, fuentes } from '../constants/tema';

export default function AliadosScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const [aliados, setAliados] = useState(null);
  useEffect(() => { cargarInicio().then((d) => setAliados(d.aliados || [])); }, []);
  const ancho = Math.min(width, 640) - 40;

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.barra}>
        <BotonAtras />
        <View style={{ flex: 1 }}>
          <Text style={styles.titulo}>Aliados VIDA</Text>
          <Text style={styles.sub}>Gremios y aliados que apoyan a las tiendas VIDA</Text>
        </View>
      </View>
      {aliados == null ? <ActivityIndicator size="large" color={colores.marino} style={{ marginTop: 80 }} /> : (
        <FlatList
          data={aliados}
          keyExtractor={(b) => String(b.id)}
          contentContainerStyle={{ padding: 20, gap: 14 }}
          renderItem={({ item }) => (
            <TarjetaBanner b={item} ancho={ancho} alto={Math.round(ancho * 0.48)} onPress={() => abrirAnuncio(router, item)} />
          )}
          ListEmptyComponent={
            <View style={styles.centro}>
              <Icono nombre="people-outline" tam={40} color={colores.textoTenue} />
              <Text style={styles.vacio}>Muy pronto conocerás aquí a los aliados de VIDA.</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colores.fondo },
  barra: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 8 },
  titulo: { fontFamily: fuentes.tituloFuerte, fontSize: 20, color: colores.marino },
  sub: { fontSize: 13, color: colores.textoSuave },
  centro: { alignItems: 'center', padding: 32, gap: 10 },
  vacio: { textAlign: 'center', color: colores.textoSuave, fontSize: 14 },
});
