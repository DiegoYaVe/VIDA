// Carrusel del inicio: banners subidos en el panel (con imagen) y tarjetas
// armadas con las promociones vigentes. Pasa solo cada 5 s; si la persona lo
// desliza, se espera a que lo suelte.
import { useRef, useState, useEffect } from 'react';
import { View, FlatList, TouchableOpacity, Image, StyleSheet, useWindowDimensions } from 'react-native';
import { Text } from './Texto';
import { Icono } from './ui';
import { absImg } from '../constants/config';
import { colores, fuentes } from '../constants/tema';

const MARGEN = 20;
const SEPARACION = 10;
const CAMBIO_MS = 5000;

const textoBoton = (b) => ({ OFERTAS: 'Ver ofertas', PRODUCTO: 'Ver producto', CATEGORIA: 'Ver productos', CLUB: 'Conocer Club VIDA', TIENDAS: 'Ver tiendas', URL: 'Ver más' }[b.Accion] || null);

// Tarjeta de un banner (también la usa la ventana de la promo del día)
export function TarjetaBanner({ b, ancho, alto, onPress, grande = false }) {
  const img = absImg(b.ImagenURL);
  const boton = textoBoton(b);
  return (
    <TouchableOpacity activeOpacity={0.92} onPress={onPress} disabled={b.Accion === 'NINGUNA'}
      style={[styles.tarjeta, { width: ancho, height: alto, backgroundColor: b.ColorFondo || colores.marino }]}
      accessibilityRole="button" accessibilityLabel={[b.Titulo, b.Subtitulo].filter(Boolean).join('. ')}>
      {img ? (
        // Con imagen, la imagen es el banner (el texto ya viene en ella)
        <Image source={{ uri: img }} style={styles.imagen} />
      ) : (
        <>
          <View style={styles.circulo} />
          <View style={styles.circuloChico} />
          <View style={[styles.contenido, grande && { padding: 24 }]}>
            {b.Sello ? <View style={styles.sello}><Text style={styles.selloTexto}>{b.Sello}</Text></View> : null}
            <Text style={[styles.titulo, grande && { fontSize: 26, lineHeight: 32 }]} numberOfLines={grande ? 3 : 2}>{b.Titulo}</Text>
            {b.Subtitulo ? <Text style={styles.sub} numberOfLines={2}>{b.Subtitulo}</Text> : null}
            {boton && !grande ? (
              <View style={styles.boton}>
                <Text style={styles.botonTexto}>{boton}</Text>
                <Icono nombre="arrow-forward" tam={14} color={colores.marino} />
              </View>
            ) : null}
          </View>
        </>
      )}
    </TouchableOpacity>
  );
}

export default function CarruselBanners({ banners, onAbrir }) {
  const { width } = useWindowDimensions();
  const ancho = width - MARGEN * 2;
  const alto = Math.round(ancho * 0.48);
  const ref = useRef(null);
  const tocando = useRef(false);
  const [actual, setActual] = useState(0);

  useEffect(() => {
    if (banners.length < 2) return;
    const t = setInterval(() => {
      if (tocando.current) return;
      setActual((i) => {
        const sig = (i + 1) % banners.length;
        ref.current?.scrollToOffset({ offset: sig * (ancho + SEPARACION), animated: true });
        return sig;
      });
    }, CAMBIO_MS);
    return () => clearInterval(t);
  }, [banners.length, ancho]);

  if (!banners.length) return null;
  return (
    <View style={{ gap: 10 }}>
      <FlatList
        ref={ref}
        data={banners}
        horizontal
        keyExtractor={(b) => b.id}
        showsHorizontalScrollIndicator={false}
        snapToInterval={ancho + SEPARACION}
        decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: MARGEN, gap: SEPARACION }}
        onScrollBeginDrag={() => { tocando.current = true; }}
        onMomentumScrollEnd={(e) => {
          tocando.current = false;
          setActual(Math.round(e.nativeEvent.contentOffset.x / (ancho + SEPARACION)));
        }}
        renderItem={({ item }) => <TarjetaBanner b={item} ancho={ancho} alto={alto} onPress={() => onAbrir(item)} />}
      />
      {banners.length > 1 && (
        <View style={styles.puntos}>
          {banners.map((b, i) => <View key={b.id} style={[styles.punto, i === actual && styles.puntoOn]} />)}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  tarjeta: { borderRadius: 20, overflow: 'hidden' },
  imagen: { width: '100%', height: '100%', resizeMode: 'cover' },
  circulo: { position: 'absolute', right: -40, top: -50, width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(255,255,255,0.08)' },
  circuloChico: { position: 'absolute', right: 40, bottom: -40, width: 110, height: 110, borderRadius: 55, backgroundColor: 'rgba(98,198,222,0.18)' },
  contenido: { flex: 1, padding: 18, justifyContent: 'center', gap: 6, maxWidth: '88%' },
  sello: { alignSelf: 'flex-start', backgroundColor: '#FFD43B', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 3 },
  selloTexto: { fontFamily: fuentes.tituloFuerte, fontSize: 14, color: colores.marino },
  titulo: { fontFamily: fuentes.tituloFuerte, fontSize: 20, lineHeight: 25, color: colores.blanco },
  sub: { fontSize: 13, color: colores.sobreMarino, fontWeight: '600' },
  boton: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4,
    backgroundColor: colores.blanco, borderRadius: 99, paddingHorizontal: 12, paddingVertical: 6 },
  botonTexto: { fontSize: 12, fontWeight: '800', color: colores.marino },
  puntos: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  punto: { width: 6, height: 6, borderRadius: 3, backgroundColor: colores.bordeFuerte },
  puntoOn: { width: 18, backgroundColor: colores.marino },
});
