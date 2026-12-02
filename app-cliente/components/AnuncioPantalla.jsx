// Anuncio a pantalla completa (tarea 31, pedido de Lila):
//   · APERTURA: al abrir la app, después del logo, una vez al día por anuncio
//     (ej.: «Agua VIDA ya disponible», sin precio). Si sale uno, ese día no se
//     muestra además la promo del día, para no encimar ventanas.
//   · FLASH: de vez en cuando mientras se navega (una vez por sesión, después
//     de un rato en la app).
// Se cierra con la X; si el anuncio lleva a algún lado, también con el botón.
import { useEffect, useState } from 'react';
import { View, Modal, TouchableOpacity, Image, StyleSheet, useWindowDimensions } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Text } from './Texto';
import { Icono } from './ui';
import { absImg } from '../constants/config';
import { colores, fuentes } from '../constants/tema';

const CLAVE = 'vida_apertura_vista';
const hoy = () => new Date(Date.now() - 4 * 3600 * 1000).toISOString().slice(0, 10);
const TEXTO_BOTON = { OFERTAS: 'Ver ofertas', PRODUCTO: 'Ver producto', CATEGORIA: 'Ver productos', CLUB: 'Conocer Club VIDA', TIENDAS: 'Ver tiendas', URL: 'Ver más' };

// ¿Ya se vio hoy este anuncio de apertura? (y lo marca como visto)
export async function aperturaPendiente(anuncios) {
  const a = (anuncios || [])[0];
  if (!a) return null;
  try {
    const marca = `${hoy()}|${a.id}`;
    if ((await AsyncStorage.getItem(CLAVE)) === marca) return null;
    await AsyncStorage.setItem(CLAVE, marca);
  } catch { /* sin almacenamiento: se muestra */ }
  return a;
}

// Para el flash: uno al azar, una sola vez por sesión
let flashMostrado = false;
export function tomarFlash(anuncios) {
  if (flashMostrado || !anuncios?.length) return null;
  flashMostrado = true;
  return anuncios[Math.floor(Math.random() * anuncios.length)];
}

export default function AnuncioPantalla({ anuncio, onCerrar, onAbrir }) {
  const { width, height } = useWindowDimensions();
  const [visible, setVisible] = useState(!!anuncio);
  useEffect(() => { setVisible(!!anuncio); }, [anuncio?.id]);
  if (!anuncio) return null;
  const img = absImg(anuncio.ImagenURL);
  const ancho = Math.min(width - 32, 480);
  const alto = Math.min(height - 190, Math.round(ancho * 1600 / 1080));
  const boton = TEXTO_BOTON[anuncio.Accion];
  const cerrar = () => { setVisible(false); onCerrar?.(); };
  const ir = () => { setVisible(false); onCerrar?.(); onAbrir?.(anuncio); };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={cerrar}>
      <View style={styles.fondo}>
        <View style={{ width: ancho, gap: 12 }}>
          <TouchableOpacity style={styles.cerrar} onPress={cerrar} accessibilityLabel="Cerrar anuncio">
            <Icono nombre="close" tam={22} />
          </TouchableOpacity>
          <TouchableOpacity activeOpacity={0.95} onPress={boton ? ir : undefined} disabled={!boton}
            style={[styles.tarjeta, { height: alto, backgroundColor: anuncio.ColorFondo || colores.marino }]}
            accessibilityLabel={[anuncio.Titulo, anuncio.Subtitulo].filter(Boolean).join('. ')}>
            {img ? <Image source={{ uri: img }} style={styles.imagen} /> : (
              <View style={styles.texto}>
                <View style={styles.circulo} />
                <Text style={styles.titulo}>{anuncio.Titulo}</Text>
                {anuncio.Subtitulo ? <Text style={styles.sub}>{anuncio.Subtitulo}</Text> : null}
              </View>
            )}
          </TouchableOpacity>
          {boton ? (
            <TouchableOpacity style={styles.ver} onPress={ir}><Text style={styles.verTexto}>{boton}</Text></TouchableOpacity>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: 'rgba(0,16,52,0.78)', alignItems: 'center', justifyContent: 'center', padding: 16 },
  cerrar: { alignSelf: 'flex-end', width: 40, height: 40, borderRadius: 20, backgroundColor: colores.blanco, alignItems: 'center', justifyContent: 'center' },
  tarjeta: { borderRadius: 24, overflow: 'hidden' },
  imagen: { width: '100%', height: '100%', resizeMode: 'cover' },
  texto: { flex: 1, justifyContent: 'center', padding: 28, gap: 10 },
  circulo: { position: 'absolute', right: -60, top: -60, width: 220, height: 220, borderRadius: 110, backgroundColor: 'rgba(98,198,222,0.25)' },
  titulo: { fontFamily: fuentes.tituloFuerte, fontSize: 32, lineHeight: 38, color: colores.blanco },
  sub: { fontSize: 17, color: colores.sobreMarino, fontWeight: '700' },
  ver: { backgroundColor: colores.verde, borderRadius: 14, minHeight: 50, alignItems: 'center', justifyContent: 'center' },
  verTexto: { color: colores.blanco, fontWeight: '800', fontSize: 16 },
});
