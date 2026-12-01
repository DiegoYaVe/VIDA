// Selector de la ubicación de entrega: mapa con el pin fijo al centro (se
// mueve el mapa, no el pin), la dirección escrita del punto y avisos claros
// cuando no se puede ubicar al cliente (sin permiso, GPS apagado o sin señal).
// Nunca deja la pantalla esperando: el GPS tiene tiempo límite y, sin GPS, el
// cliente igual puede mover el mapa hasta su casa.
import { useState, useRef, useEffect, useMemo } from 'react';
import { View, StyleSheet, TouchableOpacity, Modal, ActivityIndicator, Platform, Switch, Linking } from 'react-native';
import { Text, TextInput } from './Texto';
import { WebView } from 'react-native-webview';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { ESTILO_GOOGLE, CENTRO_DEFECTO, TILE_URL } from './estiloMapa';
import { Maps, PROVEEDOR, ES_GOOGLE } from './proveedorMapa';

const GPS_ESPERA_MS = 10000;
const conLimite = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);

// "Calle 5 12, Tipuro, Maturín" a partir de lo que devuelve el teléfono
export function textoDireccion(a) {
  if (!a) return '';
  const calle = [a.street, a.streetNumber].filter(Boolean).join(' ');
  const partes = [calle || a.name, a.district, a.city || a.subregion].map((x) => String(x || '').trim()).filter(Boolean);
  return [...new Set(partes)].join(', ');
}

function buildMapHTML(lat, lon) {
  return `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"/>
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#map{margin:0;padding:0;width:100%;height:100%;background:#E6F3F7}</style>
</head><body>
<div id="map"></div>
<script>
  var map = L.map('map', { zoomControl: false, attributionControl: false }).setView([${lat}, ${lon}], 16);
  L.tileLayer('${TILE_URL}').addTo(map);
  function enviar(o) { window.ReactNativeWebView.postMessage(JSON.stringify(o)); }
  map.on('dragstart', function () { enviar({ arrastre: true }); });
  map.on('moveend', function () { var c = map.getCenter(); enviar({ lat: c.lat, lon: c.lng }); });
  window.moveTo = function (lat, lon) { map.setView([lat, lon], 17); };
</script>
</body></html>`;
}

// Avisos según lo que pasó con el GPS
const AVISOS = {
  buscando: { icono: null, texto: 'Buscando tu ubicación…' },
  sinPermiso: { icono: 'location-outline', texto: 'Sin permiso de ubicación. Mueve el mapa hasta tu casa o', boton: 'Dar permiso' },
  bloqueado: { icono: 'lock-closed-outline', texto: 'La ubicación está desactivada para VIDA en tu teléfono.', boton: 'Abrir ajustes' },
  apagado: { icono: 'navigate-outline', texto: 'La ubicación (GPS) de tu teléfono está apagada.', boton: 'Reintentar' },
  noEncontrada: { icono: 'alert-circle-outline', texto: 'No pudimos encontrarte. Mueve el mapa hasta tu casa.', boton: 'Reintentar' },
};

// pedirNombre: la dirección siempre se guarda (Mis direcciones) y se pide su
// nombre; puedeGuardar: interruptor opcional "Guardar esta dirección" (carrito)
export default function SelectorUbicacion({ visible, onClose, onConfirmar, puedeGuardar, inicial, pedirNombre = false }) {
  const webRef = useRef(null);
  const mapRef = useRef(null);
  const listoRef = useRef(false);
  const destinoRef = useRef(null);   // a dónde debe ir el mapa en cuanto esté listo
  const tocoRef = useRef(false);     // el cliente ya movió el mapa: el GPS no lo mueve más
  const sesionRef = useRef(0);       // descarta respuestas del GPS de una apertura anterior
  const [inicio, setInicio] = useState(CENTRO_DEFECTO);
  const [centro, setCentro] = useState(CENTRO_DEFECTO);
  const [gps, setGps] = useState('ok');
  const [direccion, setDireccion] = useState('');
  const [buscandoDir, setBuscandoDir] = useState(false);
  const [guardar, setGuardar] = useState(false);
  const [alias, setAlias] = useState('');

  const html = useMemo(() => buildMapHTML(inicio.lat, inicio.lon), [inicio]);

  function mover(lat, lon) {
    destinoRef.current = { lat, lon };
    setCentro({ lat, lon });
    if (!listoRef.current) return;
    if (Maps) mapRef.current?.animateToRegion({ latitude: lat, longitude: lon, latitudeDelta: 0.004, longitudeDelta: 0.004 }, 500);
    else webRef.current?.injectJavaScript(`window.moveTo(${lat}, ${lon}); true;`);
  }

  function alEstarListo() {
    listoRef.current = true;
    if (destinoRef.current) mover(destinoRef.current.lat, destinoRef.current.lon);
  }

  async function buscarUbicacion() {
    const sesion = sesionRef.current;
    const vigente = () => sesion === sesionRef.current;
    tocoRef.current = false;
    setGps('buscando');
    try {
      let perm = await Location.getForegroundPermissionsAsync();
      if (perm.status !== 'granted' && perm.canAskAgain !== false) perm = await Location.requestForegroundPermissionsAsync();
      if (!vigente()) return;
      if (perm.status !== 'granted') { setGps(perm.canAskAgain === false ? 'bloqueado' : 'sinPermiso'); return; }

      if (!(await Location.hasServicesEnabledAsync().catch(() => true))) {
        // Android muestra su propio aviso para encender la ubicación
        let encendido = false;
        if (Platform.OS === 'android') { try { await Location.enableNetworkProviderAsync(); encendido = true; } catch { /* lo rechazó */ } }
        if (!vigente()) return;
        if (!encendido) { setGps('apagado'); return; }
      }

      // Primero la última posición conocida (instantánea), luego la precisa
      const ultima = await Location.getLastKnownPositionAsync({ maxAge: 2 * 60 * 1000 }).catch(() => null);
      if (!vigente()) return;
      if (ultima?.coords && !tocoRef.current) mover(ultima.coords.latitude, ultima.coords.longitude);
      const actual = await conLimite(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High }).catch(() => null), GPS_ESPERA_MS);
      if (!vigente()) return;
      if (actual?.coords && !tocoRef.current) mover(actual.coords.latitude, actual.coords.longitude);
      setGps(actual?.coords || ultima?.coords ? 'ok' : 'noEncontrada');
    } catch {
      if (vigente()) setGps('noEncontrada');
    }
  }

  // Cada vez que se abre: arranca en la ubicación ya elegida o, si no hay,
  // en Maturín mientras se busca el GPS
  useEffect(() => {
    if (!visible) { listoRef.current = false; sesionRef.current += 1; return; }
    const tiene = inicial && Number.isFinite(Number(inicial.Latitud)) && Number.isFinite(Number(inicial.Longitud));
    const punto = tiene ? { lat: Number(inicial.Latitud), lon: Number(inicial.Longitud) } : CENTRO_DEFECTO;
    destinoRef.current = null;
    setInicio(punto);
    setCentro(punto);
    setDireccion('');
    setGps('ok');
    if (!tiene) buscarUbicacion();
  }, [visible]);

  // Dirección escrita del punto, cuando el mapa se queda quieto
  useEffect(() => {
    if (!visible) return;
    let cancelado = false;
    setBuscandoDir(true);
    const t = setTimeout(async () => {
      try {
        const r = await Location.reverseGeocodeAsync({ latitude: centro.lat, longitude: centro.lon });
        if (!cancelado) setDireccion(textoDireccion(r?.[0]));
      } catch { if (!cancelado) setDireccion(''); }
      finally { if (!cancelado) setBuscandoDir(false); }
    }, 700);
    return () => { cancelado = true; clearTimeout(t); };
  }, [visible, centro.lat, centro.lon]);

  function onMessage(e) {
    try {
      const m = JSON.parse(e.nativeEvent.data);
      if (m.arrastre) { tocoRef.current = true; return; }
      if (Number.isFinite(m.lat) && Number.isFinite(m.lon)) setCentro({ lat: m.lat, lon: m.lon });
    } catch (_) {}
  }

  function confirmar() {
    onConfirmar({
      Latitud: centro.lat,
      Longitud: centro.lon,
      direccion,
      guardar: puedeGuardar && guardar,
      alias: alias.trim(),
    });
    setGuardar(false);
    setAlias('');
  }

  const aviso = AVISOS[gps];
  const accionAviso = () => (gps === 'bloqueado' ? Linking.openSettings() : buscarUbicacion());

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.container}>
        {Maps ? (
          <Maps.default
            ref={mapRef}
            provider={PROVEEDOR}
            customMapStyle={ES_GOOGLE ? ESTILO_GOOGLE : undefined}
            style={StyleSheet.absoluteFill}
            initialRegion={{ latitude: inicio.lat, longitude: inicio.lon, latitudeDelta: 0.008, longitudeDelta: 0.008 }}
            onMapReady={alEstarListo}
            onPanDrag={() => { tocoRef.current = true; }}
            onRegionChangeComplete={(r) => setCentro({ lat: r.latitude, lon: r.longitude })}
            showsUserLocation
            showsMyLocationButton={false}
            toolbarEnabled={false}
          />
        ) : (
          <WebView
            ref={webRef}
            style={StyleSheet.absoluteFill}
            source={{ html }}
            onMessage={onMessage}
            onLoadEnd={alEstarListo}
            javaScriptEnabled
            domStorageEnabled
            originWhitelist={['*']}
          />
        )}

        {/* Pin fijo al centro: se mueve el mapa */}
        <View pointerEvents="none" style={styles.pinCentro}>
          <Text style={styles.pinCentroEmoji}>📍</Text>
        </View>

        {/* Cabecera y aviso */}
        <View style={styles.arriba}>
          <View style={styles.header}>
            <TouchableOpacity style={styles.headerBtn} onPress={onClose} accessibilityLabel="Cerrar mapa">
              <Ionicons name="close" size={22} color="#001034" />
            </TouchableOpacity>
            <Text style={styles.headerTitle}>¿Dónde entregamos?</Text>
            <View style={{ width: 40 }} />
          </View>
          {aviso ? (
            <View style={[styles.aviso, gps !== 'buscando' && styles.avisoAlerta]}>
              {gps === 'buscando'
                ? <ActivityIndicator size="small" color="#001034" />
                : <Ionicons name={aviso.icono} size={18} color="#9A5B00" />}
              <Text style={styles.avisoTexto}>{aviso.texto}</Text>
              {aviso.boton ? (
                <TouchableOpacity onPress={accionAviso} style={styles.avisoBtn}>
                  <Text style={styles.avisoBtnTexto}>{aviso.boton}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : (
            <Text style={styles.pista}>Mueve el mapa hasta que el pin quede sobre tu puerta</Text>
          )}
        </View>

        {/* Botón mi ubicación */}
        <TouchableOpacity style={styles.gpsBtn} onPress={buscarUbicacion} accessibilityLabel="Usar mi ubicación actual">
          {gps === 'buscando'
            ? <ActivityIndicator size="small" color="#001034" />
            : <Ionicons name="locate" size={22} color="#001034" />}
        </TouchableOpacity>

        {/* Panel inferior */}
        <View style={styles.panel}>
          <Text style={styles.panelEtiqueta}>Entregar en</Text>
          <Text style={styles.panelDireccion} numberOfLines={2}>
            {buscandoDir && !direccion ? 'Buscando la dirección…' : direccion || 'Punto marcado en el mapa'}
          </Text>

          {pedirNombre && (
            <TextInput
              style={[styles.aliasInput, { marginTop: 0, marginBottom: 14 }]}
              placeholder='Nombre de la dirección (ej. "Casa", "Trabajo")'
              placeholderTextColor="#8C9BB0"
              value={alias}
              onChangeText={setAlias}
              accessibilityLabel="Nombre de la dirección"
            />
          )}
          {puedeGuardar && !pedirNombre && (
            <View style={styles.guardarRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.guardarLabel}>Guardar esta dirección</Text>
                {guardar && (
                  <TextInput
                    style={styles.aliasInput}
                    placeholder='Nombre (ej. "Casa", "Trabajo")'
                    placeholderTextColor="#8C9BB0"
                    value={alias}
                    onChangeText={setAlias}
                  />
                )}
              </View>
              <Switch
                value={guardar}
                onValueChange={setGuardar}
                trackColor={{ false: '#DCEEF3', true: '#4DAD66' }}
                thumbColor="#fff"
              />
            </View>
          )}

          <TouchableOpacity style={styles.confirmBtn} onPress={confirmar}>
            <Ionicons name="checkmark-circle" size={20} color="#fff" />
            <Text style={styles.confirmBtnText}>Confirmar ubicación</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const sombra = { shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4 };
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#E6F3F7' },
  pinCentro: { position: 'absolute', left: 0, right: 0, top: '50%', alignItems: 'center', marginTop: -40 },
  pinCentroEmoji: {
    fontSize: 40,
    textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 4,
  },
  arriba: { position: 'absolute', top: Platform.OS === 'ios' ? 54 : 40, left: 16, right: 16, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...sombra },
  headerTitle: {
    backgroundColor: '#fff', paddingHorizontal: 16, paddingVertical: 9, borderRadius: 20,
    fontSize: 14, fontWeight: '800', color: '#001034', overflow: 'hidden', ...sombra,
  },
  pista: {
    alignSelf: 'center', backgroundColor: '#4DAD66', color: '#fff', fontSize: 12.5, fontWeight: '700',
    paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, overflow: 'hidden', textAlign: 'center', ...sombra,
  },
  aviso: {
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8,
    backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, ...sombra,
  },
  avisoAlerta: { backgroundColor: '#FFF6E5' },
  avisoTexto: { flexShrink: 1, fontSize: 13, color: '#001034', fontWeight: '600' },
  avisoBtn: { backgroundColor: '#001034', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 7 },
  avisoBtnTexto: { color: '#fff', fontSize: 12.5, fontWeight: '800' },
  gpsBtn: {
    position: 'absolute', right: 16, bottom: 250, width: 46, height: 46, borderRadius: 23,
    backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', ...sombra,
  },
  panel: {
    position: 'absolute', left: 0, right: 0, bottom: 0,
    backgroundColor: '#fff', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    padding: 20, paddingBottom: Platform.OS === 'ios' ? 34 : 22,
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 12, shadowOffset: { width: 0, height: -4 }, elevation: 12,
  },
  panelEtiqueta: { fontSize: 12, color: '#4B5B73', fontWeight: '700' },
  panelDireccion: { fontSize: 16, color: '#001034', fontWeight: '800', marginTop: 2, marginBottom: 14 },
  guardarRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#F7FBFC', borderRadius: 14, padding: 12, marginBottom: 14,
  },
  guardarLabel: { fontSize: 14, fontWeight: '700', color: '#001034' },
  aliasInput: {
    marginTop: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: '#DCEEF3',
    borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 14, color: '#001034',
  },
  confirmBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: '#4DAD66', borderRadius: 14, paddingVertical: 15,
  },
  confirmBtnText: { color: '#fff', fontSize: 16, fontWeight: '800' },
});
