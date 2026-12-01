// Avisos (la campanita del inicio): cómo van tus pedidos en curso, las
// promociones de hoy y las últimas actualizaciones de tus pedidos.
import { useState, useCallback } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, RefreshControl } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, useRouter, useFocusEffect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text } from '../components/Texto';
import { Icono } from '../components/ui';
import api from '../services/api';
import useAuthStore from '../store/authStore';
import { cargarInicio } from '../services/inicioApp';
import { ESTADO } from '../components/PantallaPedidos';
import { colores, fuentes } from '../constants/tema';

const TERMINADOS = ['ENTREGADO', 'CANCELADO'];
const hace = (f) => {
  const min = Math.max(0, Math.round((Date.now() - new Date(f).getTime()) / 60000));
  if (min < 60) return min <= 1 ? 'hace un momento' : `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ayer' : `hace ${d} días`;
};

export default function AvisosScreen() {
  const router = useRouter();
  const token = useAuthStore((s) => s.token);
  const [promos, setPromos] = useState([]);
  const [pedidos, setPedidos] = useState([]);
  const [refrescando, setRefrescando] = useState(false);

  const cargar = useCallback(async (forzar = false) => {
    const [ini, ped] = await Promise.all([
      cargarInicio({ forzar }),
      token ? api.get('/delivery/cliente/pedidos').then((r) => (Array.isArray(r.data) ? r.data : [])).catch(() => []) : Promise.resolve([]),
    ]);
    setPromos(ini.banners || []);
    setPedidos(ped.slice(0, 10));
    setRefrescando(false);
  }, [token]);
  useFocusEffect(useCallback(() => { cargar(); }, [cargar]));

  const enCurso = pedidos.filter((p) => !TERMINADOS.includes(p.Status));
  const pasados = pedidos.filter((p) => TERMINADOS.includes(p.Status)).slice(0, 5);
  const vacio = !enCurso.length && !promos.length && !pasados.length;

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style="dark" />
      <View style={styles.barra}>
        <TouchableOpacity style={styles.redondo} onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)'))} accessibilityLabel="Volver">
          <Icono nombre="arrow-back" tam={22} />
        </TouchableOpacity>
        <Text style={styles.titulo}>Avisos</Text>
      </View>

      <ScrollView contentContainerStyle={styles.contenido}
        refreshControl={<RefreshControl refreshing={refrescando} onRefresh={() => { setRefrescando(true); cargar(true); }} tintColor={colores.marino} />}>
        {enCurso.length > 0 && (
          <View style={styles.grupo}>
            <Text style={styles.grupoTitulo}>Tus pedidos en curso</Text>
            {enCurso.map((p) => (
              <TouchableOpacity key={p.idPedido} style={[styles.aviso, styles.avisoFuerte]} onPress={() => router.push(`/pedido/${p.idPedido}`)}>
                <View style={[styles.icono, { backgroundColor: colores.celeste }]}><Icono nombre={p.Status === 'EN_CAMINO' ? 'bicycle' : p.Status === 'ESPERANDO_PAGO' ? 'wallet' : 'bag-handle'} tam={20} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.avisoTitulo}>Pedido #{p.idPedido}: {ESTADO[p.Status] || 'En curso'}</Text>
                  <Text style={styles.avisoSub} numberOfLines={1}>{p.NombreSucursal} · toca para ver el seguimiento</Text>
                </View>
                <Icono nombre="chevron-forward" tam={18} color={colores.textoTenue} />
              </TouchableOpacity>
            ))}
          </View>
        )}

        {promos.length > 0 && (
          <View style={styles.grupo}>
            <Text style={styles.grupoTitulo}>Promociones de hoy</Text>
            {promos.map((b) => (
              <TouchableOpacity key={b.id} style={styles.aviso} onPress={() => router.push(b.Accion === 'CLUB' ? '/mi-club' : b.Accion === 'TIENDAS' ? '/(tabs)/tiendas' : '/ofertas')}>
                <View style={[styles.icono, { backgroundColor: '#FFF4D6' }]}><Icono nombre="pricetags" tam={20} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.avisoTitulo}>{b.Sello ? `${b.Sello} · ` : ''}{b.Titulo}</Text>
                  {b.Subtitulo ? <Text style={styles.avisoSub} numberOfLines={2}>{b.Subtitulo}</Text> : null}
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {pasados.length > 0 && (
          <View style={styles.grupo}>
            <Text style={styles.grupoTitulo}>Últimos pedidos</Text>
            {pasados.map((p) => (
              <TouchableOpacity key={p.idPedido} style={styles.aviso} onPress={() => router.push(`/pedido/${p.idPedido}`)}>
                <View style={[styles.icono, { backgroundColor: p.Status === 'ENTREGADO' ? colores.verdeClaro : colores.errorClaro }]}>
                  <Icono nombre={p.Status === 'ENTREGADO' ? 'checkmark' : 'close'} tam={20} color={p.Status === 'ENTREGADO' ? colores.verdeTexto : colores.error} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.avisoTitulo}>Pedido #{p.idPedido} {p.Status === 'ENTREGADO' ? 'entregado' : 'cancelado'}</Text>
                  <Text style={styles.avisoSub} numberOfLines={1}>{p.NombreSucursal}{p.FechaCreacion ? ` · ${hace(p.FechaCreacion)}` : ''}</Text>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {vacio && (
          <View style={styles.vacio}>
            <View style={styles.vacioIcono}><Icono nombre="notifications-outline" tam={36} /></View>
            <Text style={styles.vacioTitulo}>No tienes avisos</Text>
            <Text style={styles.vacioTexto}>Aquí verás cómo va tu pedido y las promociones del día.</Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colores.fondo },
  barra: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingTop: 8 },
  redondo: { width: 44, height: 44, borderRadius: 22, backgroundColor: colores.superficie, alignItems: 'center', justifyContent: 'center' },
  titulo: { fontFamily: fuentes.tituloFuerte, fontSize: 20, color: colores.marino },
  contenido: { padding: 20, gap: 22, flexGrow: 1 },
  grupo: { gap: 10 },
  grupoTitulo: { fontFamily: fuentes.titulo, fontSize: 16, color: colores.marino },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 16, padding: 12, backgroundColor: colores.superficie },
  avisoFuerte: { backgroundColor: colores.celesteClaro },
  icono: { width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  avisoTitulo: { fontWeight: '800', fontSize: 14, color: colores.marino },
  avisoSub: { fontSize: 12.5, color: colores.textoSuave },
  vacio: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, paddingTop: 60 },
  vacioIcono: { width: 76, height: 76, borderRadius: 38, backgroundColor: colores.superficie, alignItems: 'center', justifyContent: 'center' },
  vacioTitulo: { fontFamily: fuentes.titulo, fontSize: 17, color: colores.marino },
  vacioTexto: { textAlign: 'center', color: colores.textoSuave, fontSize: 14 },
});
