// Primera vez que se abre la app (1 dic 2026):
//   1. Aviso de privacidad (tarea 38, pedido de Lila): qué datos usamos y para
//      qué; la persona acepta para seguir. Si tiene sesión se guarda también en
//      el servidor (fecha y versión del aviso).
//   2. Tutorial «¿Cómo pedir?» (tarea 45): cuatro pasos (Siguiente / Atrás). Se
//      puede volver a ver desde Mi perfil → ¿Cómo pedir?
import { useEffect, useState } from 'react';
import { View, Modal, TouchableOpacity, StyleSheet, Image, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useSegments } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from './Texto';
import { Icono } from './ui';
import api from '../services/api';
import useAuthStore from '../store/authStore';
import { colores, fuentes, logos } from '../constants/tema';

export const VERSION_AVISO = '2026-12';
const CLAVE_AVISO = 'vida_aviso_privacidad';
const CLAVE_TUTORIAL = 'vida_tutorial_visto';
const clave_enviado = (id) => `vida_aviso_enviado_${id}`;

export const PASOS = [
  { icono: 'search', titulo: 'Busca lo que necesitas', texto: 'Usa el buscador o entra a Categorías, PLUS o Estrella. Te mostramos tu tienda o la más cercana que lo tenga.' },
  { icono: 'add-circle', titulo: 'Agrégalo al carrito', texto: 'Toca el «+» en cada producto. Un pedido es de una sola tienda: si cambias de tienda, te avisamos.' },
  { icono: 'location', titulo: 'Dinos dónde entregarlo', texto: 'En el carrito elige tu dirección (o pasa a buscarlo a la tienda) y cómo vas a pagar: pago móvil, efectivo o en divisas.' },
  { icono: 'bicycle', titulo: 'Síguelo hasta tu puerta', texto: 'Verás cuando la tienda lo prepara y al repartidor en el mapa. Tus pedidos quedan en Mi perfil → Mis pedidos.' },
];

// Tutorial a pantalla completa (también lo usa la pantalla «¿Cómo pedir?»)
export function Tutorial({ onTerminar, textoFinal = '¡Empezar a comprar!' }) {
  const [paso, setPaso] = useState(0);
  const ultimo = paso === PASOS.length - 1;
  const item = PASOS[paso];
  return (
    <View style={{ flex: 1 }}>
      <View style={styles.tutoBarra}>
        <Image source={logos.completoOscuro} style={styles.logoChico} />
        {!ultimo ? <TouchableOpacity onPress={onTerminar} hitSlop={10}><Text style={styles.saltar}>Saltar</Text></TouchableOpacity> : null}
      </View>
      <View style={styles.paso} accessibilityLiveRegion="polite">
        <View style={styles.pasoCirculo}><Icono nombre={item.icono} tam={64} color={colores.marino} /></View>
        <Text style={styles.pasoNum}>Paso {paso + 1} de {PASOS.length}</Text>
        <Text style={styles.pasoTitulo}>{item.titulo}</Text>
        <Text style={styles.pasoTexto}>{item.texto}</Text>
      </View>
      <View style={styles.puntos}>
        {PASOS.map((p, i) => (
          <TouchableOpacity key={p.titulo} onPress={() => setPaso(i)} hitSlop={8} accessibilityLabel={`Paso ${i + 1}`}>
            <View style={[styles.punto, i === paso && styles.puntoOn]} />
          </TouchableOpacity>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 10, marginHorizontal: 24, marginBottom: 16 }}>
        {paso > 0 ? (
          <TouchableOpacity style={[styles.boton, styles.botonAtras]} onPress={() => setPaso(paso - 1)} accessibilityLabel="Paso anterior">
            <Icono nombre="arrow-back" tam={20} />
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity style={[styles.boton, { flex: 1 }]} onPress={() => (ultimo ? onTerminar() : setPaso(paso + 1))}>
          <Text style={styles.botonTexto}>{ultimo ? textoFinal : 'Siguiente'}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

export default function Bienvenida() {
  const router = useRouter();
  const token = useAuthStore((s) => s.token);
  const idCliente = useAuthStore((s) => s.cliente?.idCliente);
  const [etapa, setEtapa] = useState(null); // null | 'aviso' | 'tutorial'
  const [acepta, setAcepta] = useState(false);
  // Mientras lee el aviso completo, la ventana se esconde y vuelve al regresar
  const segmentos = useSegments();
  const leyendo = segmentos[0] === 'info-privacidad';

  useEffect(() => {
    (async () => {
      try {
        const aviso = await AsyncStorage.getItem(CLAVE_AVISO);
        if (aviso !== VERSION_AVISO) return setEtapa('aviso');
        if (!(await AsyncStorage.getItem(CLAVE_TUTORIAL))) setEtapa('tutorial');
      } catch { /* sin almacenamiento: no se insiste */ }
    })();
  }, []);

  // Con sesión: si ya aceptó en este teléfono y aún no se guardó en el servidor
  useEffect(() => {
    if (!token || !idCliente) return;
    (async () => {
      try {
        if ((await AsyncStorage.getItem(CLAVE_AVISO)) !== VERSION_AVISO) return;
        if ((await AsyncStorage.getItem(clave_enviado(idCliente))) === VERSION_AVISO) return;
        await api.post('/delivery/cliente/consentimiento', { version: VERSION_AVISO });
        await AsyncStorage.setItem(clave_enviado(idCliente), VERSION_AVISO);
      } catch { /* se reintenta la próxima vez */ }
    })();
  }, [token, idCliente, etapa]);

  const aceptar = async () => {
    try { await AsyncStorage.setItem(CLAVE_AVISO, VERSION_AVISO); } catch { /* */ }
    const visto = await AsyncStorage.getItem(CLAVE_TUTORIAL).catch(() => null);
    setEtapa(visto ? null : 'tutorial');
  };
  const terminarTutorial = () => {
    AsyncStorage.setItem(CLAVE_TUTORIAL, '1').catch(() => {});
    setEtapa(null);
  };

  if (!etapa) return null;
  return (
    <Modal visible={!leyendo} animationType="fade" onRequestClose={() => {}}>
      <SafeAreaView style={styles.root}>
        {etapa === 'aviso' ? (
          <View style={{ flex: 1 }}>
            <ScrollView contentContainerStyle={styles.aviso}>
              <Image source={logos.completoOscuro} style={styles.logo} />
              <View style={styles.escudo}><Icono nombre="shield-checkmark" tam={40} color={colores.verdeTexto} /></View>
              <Text style={styles.titulo}>Tus datos están protegidos</Text>
              <Text style={styles.texto}>
                Para llevarte tus compras usamos tu nombre, teléfono, correo, tus direcciones y tu ubicación mientras usas la app. Con ellos:
              </Text>
              {[
                ['bicycle-outline', 'Preparamos y entregamos tus pedidos, y te avisamos cómo van.'],
                ['storefront-outline', 'Te mostramos la tienda VIDA más cercana y sus productos.'],
                ['notifications-outline', 'Te enviamos avisos de tus pedidos y, si quieres, promociones.'],
                ['lock-closed-outline', 'No vendemos tus datos. Puedes borrar tu cuenta cuando quieras desde Mi perfil.'],
              ].map(([i, t]) => (
                <View key={t} style={styles.punto2}>
                  <Icono nombre={i} tam={20} color={colores.marino} />
                  <Text style={styles.puntoTexto}>{t}</Text>
                </View>
              ))}
              <TouchableOpacity onPress={() => router.push('/info-privacidad')}>
                <Text style={styles.enlace}>Leer el aviso de privacidad completo</Text>
              </TouchableOpacity>
            </ScrollView>
            <View style={styles.pie}>
              <TouchableOpacity style={styles.check} onPress={() => setAcepta(!acepta)} accessibilityRole="checkbox" accessibilityState={{ checked: acepta }}>
                <View style={[styles.caja, acepta && styles.cajaOn]}>{acepta ? <Icono nombre="checkmark" tam={16} color={colores.blanco} /> : null}</View>
                <Text style={styles.checkTexto}>Leí y acepto el aviso de privacidad y el uso de mis datos para mis compras.</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.boton, !acepta && { opacity: 0.4 }]} disabled={!acepta} onPress={aceptar}>
                <Text style={styles.botonTexto}>Aceptar y continuar</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <Tutorial onTerminar={terminarTutorial} />
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colores.fondo },
  aviso: { padding: 24, gap: 14, alignItems: 'stretch' },
  logo: { width: 140, height: 48, resizeMode: 'contain', alignSelf: 'center' },
  escudo: { alignSelf: 'center', width: 84, height: 84, borderRadius: 42, backgroundColor: colores.verdeClaro, alignItems: 'center', justifyContent: 'center', marginTop: 8 },
  titulo: { fontFamily: fuentes.tituloFuerte, fontSize: 24, textAlign: 'center', color: colores.marino },
  texto: { fontSize: 15, lineHeight: 21, color: colores.textoSuave },
  punto2: { flexDirection: 'row', gap: 12, alignItems: 'flex-start', backgroundColor: colores.superficie, borderRadius: 14, padding: 12 },
  puntoTexto: { flex: 1, fontSize: 14, lineHeight: 19, color: colores.marino, fontWeight: '600' },
  enlace: { textAlign: 'center', fontWeight: '800', color: colores.marino, textDecorationLine: 'underline', paddingVertical: 6 },
  pie: { padding: 20, gap: 12, borderTopWidth: 1, borderTopColor: colores.separador },
  check: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  caja: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: colores.marino, alignItems: 'center', justifyContent: 'center' },
  cajaOn: { backgroundColor: colores.verde, borderColor: colores.verde },
  checkTexto: { flex: 1, fontSize: 13.5, color: colores.marino, fontWeight: '600' },
  boton: { backgroundColor: colores.marino, borderRadius: 16, minHeight: 54, alignItems: 'center', justifyContent: 'center' },
  botonAtras: { width: 54, backgroundColor: colores.superficie },
  botonTexto: { color: colores.blanco, fontWeight: '800', fontSize: 16 },

  tutoBarra: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 12 },
  logoChico: { width: 100, height: 34, resizeMode: 'contain' },
  saltar: { fontWeight: '800', color: colores.textoSuave, fontSize: 15 },
  paso: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 14 },
  pasoCirculo: { width: 160, height: 160, borderRadius: 80, backgroundColor: colores.celesteClaro, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  pasoNum: { fontSize: 12, fontWeight: '800', color: colores.verdeTexto, textTransform: 'uppercase', letterSpacing: 0.6 },
  pasoTitulo: { fontFamily: fuentes.tituloFuerte, fontSize: 26, textAlign: 'center', color: colores.marino },
  pasoTexto: { fontSize: 16, lineHeight: 23, textAlign: 'center', color: colores.textoSuave },
  puntos: { flexDirection: 'row', justifyContent: 'center', gap: 8, paddingVertical: 16 },
  punto: { width: 8, height: 8, borderRadius: 4, backgroundColor: colores.bordeFuerte },
  puntoOn: { width: 24, backgroundColor: colores.marino },
});
