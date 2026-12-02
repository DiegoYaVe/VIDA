// Revista o flyer de un proveedor a pantalla completa (tarea 51): páginas que
// se pasan con el dedo, con el número de página abajo.
import { useState, useRef } from 'react';
import { View, Modal, FlatList, Image, TouchableOpacity, StyleSheet, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from './Texto';
import { Icono } from './ui';
import { absImg } from '../constants/config';
import { colores, fuentes } from '../constants/tema';

export default function VisorRevista({ revista, proveedor, onClose }) {
  const { width, height } = useWindowDimensions();
  const [pagina, setPagina] = useState(0);
  const lista = useRef(null);
  const [alto, setAlto] = useState(Math.max(200, height - 170)); // lo que mide el área de las páginas
  if (!revista) return null;
  const paginas = revista.paginas || [];
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <View style={styles.barra}>
          <View style={{ flex: 1 }}>
            <Text style={styles.titulo} numberOfLines={1}>{revista.Titulo}</Text>
            {proveedor ? <Text style={styles.sub} numberOfLines={1}>{proveedor}</Text> : null}
          </View>
          <TouchableOpacity style={styles.cerrar} onPress={onClose} accessibilityLabel="Cerrar revista">
            <Icono nombre="close" tam={22} color={colores.blanco} />
          </TouchableOpacity>
        </View>
        <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e) => setAlto(e.nativeEvent.layout.height)}>
        <FlatList
          data={paginas}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(u, i) => `${i}-${u}`}
          ref={lista}
          scrollEventThrottle={100}
          onScroll={(e) => setPagina(Math.round(e.nativeEvent.contentOffset.x / width))}
          getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
          renderItem={({ item, index }) => (
            <View style={{ width, height: alto, alignItems: 'center', justifyContent: 'center' }}>
              <Image source={{ uri: absImg(item) }} style={{ width: width - 16, height: alto - 8, resizeMode: 'contain' }}
                accessibilityLabel={`Página ${index + 1}`} />
            </View>
          )}
        />
        </View>
        {paginas.length > 1 && (
          <View style={styles.pie}>
            <TouchableOpacity style={[styles.flecha, pagina === 0 && { opacity: 0.3 }]} disabled={pagina === 0}
              onPress={() => lista.current?.scrollToIndex({ index: pagina - 1 })} accessibilityLabel="Página anterior">
              <Icono nombre="chevron-back" tam={22} color={colores.blanco} />
            </TouchableOpacity>
            <Text style={styles.contador}>{pagina + 1} de {paginas.length} · desliza para pasar</Text>
            <TouchableOpacity style={[styles.flecha, pagina >= paginas.length - 1 && { opacity: 0.3 }]} disabled={pagina >= paginas.length - 1}
              onPress={() => lista.current?.scrollToIndex({ index: pagina + 1 })} accessibilityLabel="Página siguiente">
              <Icono nombre="chevron-forward" tam={22} color={colores.blanco} />
            </TouchableOpacity>
          </View>
        )}
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000A22' },
  barra: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 },
  titulo: { fontFamily: fuentes.titulo, fontSize: 17, color: colores.blanco },
  sub: { fontSize: 12.5, color: colores.sobreMarino },
  cerrar: { width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  pie: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 16 },
  flecha: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' },
  contador: { textAlign: 'center', color: colores.sobreMarino, fontSize: 13, fontWeight: '700', paddingVertical: 12 },
});
