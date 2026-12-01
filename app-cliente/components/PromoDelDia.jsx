// Ventana de la promo del día: sale al abrir la app, una sola vez por día y
// por promoción (si cambia la promo, vuelve a salir). Se cierra con la X o
// con "Ahora no".
import { useEffect, useState } from 'react';
import { View, Modal, TouchableOpacity, StyleSheet, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from './Texto';
import { Icono } from './ui';
import { TarjetaBanner } from './CarruselBanners';
import { colores } from '../constants/tema';

const CLAVE = 'vida_promo_dia_vista';
// Fecha de hoy en Venezuela (UTC−4), para que el "una vez al día" sea el de aquí
const hoy = () => new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 10);

export default function PromoDelDia({ promo, onAbrir }) {
  const { width } = useWindowDimensions();
  const [visible, setVisible] = useState(false);
  const ancho = Math.min(width - 48, 420);

  useEffect(() => {
    if (!promo) return;
    let activo = true;
    const marca = `${hoy()}|${promo.id}`;
    AsyncStorage.getItem(CLAVE).then((v) => {
      if (!activo || v === marca) return;
      setVisible(true);
      AsyncStorage.setItem(CLAVE, marca).catch(() => {});
    }).catch(() => {});
    return () => { activo = false; };
  }, [promo?.id]);

  if (!promo) return null;
  const cerrar = () => setVisible(false);
  const ver = () => { setVisible(false); onAbrir(promo); };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={cerrar}>
      <View style={styles.fondo}>
        <View style={{ width: ancho, gap: 12 }}>
          <TouchableOpacity style={styles.cerrar} onPress={cerrar} accessibilityLabel="Cerrar promoción">
            <Icono nombre="close" tam={22} />
          </TouchableOpacity>
          <TarjetaBanner b={promo} ancho={ancho} alto={promo.ImagenURL ? Math.round(ancho * 1.25) : Math.round(ancho * 0.8)} onPress={ver} grande />
          {promo.Accion !== 'NINGUNA' && (
            <TouchableOpacity style={styles.ver} onPress={ver}>
              <Text style={styles.verTexto}>Ver promoción</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={cerrar} style={styles.luego}><Text style={styles.luegoTexto}>Ahora no</Text></TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: 'rgba(0,16,52,0.6)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  cerrar: { alignSelf: 'flex-end', width: 40, height: 40, borderRadius: 20, backgroundColor: colores.blanco, alignItems: 'center', justifyContent: 'center' },
  ver: { backgroundColor: colores.verde, borderRadius: 14, minHeight: 50, alignItems: 'center', justifyContent: 'center' },
  verTexto: { color: colores.blanco, fontWeight: '800', fontSize: 16 },
  luego: { alignItems: 'center', paddingVertical: 6 },
  luegoTexto: { color: colores.blanco, fontWeight: '700', fontSize: 14, textDecorationLine: 'underline' },
});
