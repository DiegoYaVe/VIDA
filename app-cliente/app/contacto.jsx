// Contáctanos: WhatsApp, teléfono, correo, redes sociales y página web de
// VIDA (se configuran en el panel: Logística → Configuración → "Contacto y
// redes de la app"), más el botón para compartir la app.
import { useState, useEffect } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, Linking, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text } from '../components/Texto';
import { Icono } from '../components/ui';
import { cargarInicio, compartirApp } from '../services/inicioApp';
import { colores, fuentes } from '../constants/tema';

const ESTILO = {
  whatsapp: { icono: 'logo-whatsapp', fondo: '#DCF8E4', color: '#128C4A', sub: 'Escríbenos, te respondemos rápido' },
  telefono: { icono: 'call', fondo: colores.celesteClaro, color: colores.marino, sub: 'Llámanos' },
  correo: { icono: 'mail', fondo: colores.superficie, color: colores.marino, sub: 'Escríbenos un correo' },
  instagram: { icono: 'logo-instagram', fondo: '#FCE4F1', color: '#B5297B', sub: 'Promos y novedades' },
  facebook: { icono: 'logo-facebook', fondo: '#E3ECFB', color: '#1B5BC6', sub: 'Síguenos' },
  tiktok: { icono: 'logo-tiktok', fondo: colores.superficie, color: colores.marino, sub: 'Síguenos' },
  web: { icono: 'globe-outline', fondo: colores.verdeClaro, color: colores.verdeTexto, sub: 'Nuestra página' },
};

export default function ContactoScreen() {
  const router = useRouter();
  const [canales, setCanales] = useState(null);
  useEffect(() => { cargarInicio({ forzar: true }).then((d) => setCanales(d.contacto?.canales || [])); }, []);

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />
      <View style={styles.barra}>
        <TouchableOpacity style={styles.redondo} onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))} accessibilityLabel="Volver">
          <Icono nombre="arrow-back" tam={22} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.titulo}>Contáctanos</Text>
          <Text style={styles.sub}>Estamos para ayudarte</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.contenido}>
        {canales === null ? <ActivityIndicator color={colores.marino} style={{ marginTop: 40 }} /> : canales.length === 0 ? (
          <View style={styles.aviso}>
            <Icono nombre="chatbubbles-outline" tam={28} />
            <Text style={styles.avisoTexto}>Muy pronto podrás escribirnos desde aquí. Mientras tanto, revisa la sección de Ayuda.</Text>
            <TouchableOpacity style={styles.botonSec} onPress={() => router.push('/info-ayuda')}><Text style={styles.botonSecTexto}>Ver Ayuda</Text></TouchableOpacity>
          </View>
        ) : canales.map((c) => {
          const e = ESTILO[c.id] || ESTILO.web;
          return (
            <TouchableOpacity key={c.id} style={styles.canal} activeOpacity={0.85} onPress={() => Linking.openURL(c.url).catch(() => {})}
              accessibilityRole="link" accessibilityLabel={`${c.nombre}: ${c.detalle}`}>
              <View style={[styles.canalIcono, { backgroundColor: e.fondo }]}><Icono nombre={e.icono} tam={24} color={e.color} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.canalNombre}>{c.nombre}</Text>
                <Text style={styles.canalDetalle} numberOfLines={1}>{c.detalle || e.sub}</Text>
              </View>
              <Icono nombre="open-outline" tam={18} color={colores.textoTenue} />
            </TouchableOpacity>
          );
        })}

        <TouchableOpacity style={styles.compartir} activeOpacity={0.9} onPress={compartirApp}>
          <View style={styles.compartirIcono}><Icono nombre="share-social" tam={24} color={colores.marino} /></View>
          <View style={{ flex: 1 }}>
            <Text style={styles.compartirTitulo}>Comparte la app VIDA Compras</Text>
            <Text style={styles.compartirSub}>Mándasela a tu familia y amigos</Text>
          </View>
          <Icono nombre="chevron-forward" color={colores.blanco} />
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colores.fondo },
  barra: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 8 },
  redondo: { width: 44, height: 44, borderRadius: 22, backgroundColor: colores.superficie, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontFamily: fuentes.tituloFuerte, fontSize: 20, color: colores.marino },
  sub: { fontSize: 13, color: colores.textoSuave },
  contenido: { padding: 20, gap: 12 },
  canal: { flexDirection: 'row', alignItems: 'center', gap: 14, borderWidth: 1, borderColor: colores.separador, borderRadius: 18, padding: 14 },
  canalIcono: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  canalNombre: { fontWeight: '800', fontSize: 15, color: colores.marino },
  canalDetalle: { fontSize: 13, color: colores.textoSuave },
  aviso: { alignItems: 'center', gap: 10, backgroundColor: colores.superficie, borderRadius: 18, padding: 20 },
  avisoTexto: { textAlign: 'center', color: colores.textoSuave, fontSize: 14 },
  botonSec: { borderRadius: 99, borderWidth: 1, borderColor: colores.marino, paddingHorizontal: 18, minHeight: 40, justifyContent: 'center' },
  botonSecTexto: { color: colores.marino, fontWeight: '800' },
  compartir: { marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colores.marino, borderRadius: 20, padding: 16 },
  compartirIcono: { width: 48, height: 48, borderRadius: 16, backgroundColor: colores.celeste, alignItems: 'center', justifyContent: 'center' },
  compartirTitulo: { fontFamily: fuentes.titulo, fontSize: 15, color: colores.blanco },
  compartirSub: { fontSize: 12.5, color: colores.sobreMarino },
});
