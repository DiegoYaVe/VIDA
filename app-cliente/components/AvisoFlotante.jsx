// Aviso corto arriba de la pantalla ("Agregaste Agua VIDA 19 L"), como en las
// apps de delivery. Se muestra desde cualquier parte con mostrarAviso(texto)
// de services/aviso.js.
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from './Texto';
import { Icono } from './ui';
import { colores } from '../constants/tema';
import { escucharAvisos } from '../services/aviso';

export default function AvisoFlotante() {
  const insets = useSafeAreaInsets();
  const [texto, setTexto] = useState('');
  const op = useRef(new Animated.Value(0)).current;
  const timer = useRef(null);

  useEffect(() => {
    const dejar = escucharAvisos((t) => {
      setTexto(t);
      clearTimeout(timer.current);
      Animated.timing(op, { toValue: 1, duration: 180, useNativeDriver: true }).start();
      timer.current = setTimeout(() => Animated.timing(op, { toValue: 0, duration: 250, useNativeDriver: true }).start(), 2200);
    });
    return () => { dejar(); clearTimeout(timer.current); };
  }, []);

  return (
    <View pointerEvents="none" style={[styles.capa, { top: insets.top + 8 }]}>
      <Animated.View style={[styles.aviso, { opacity: op, transform: [{ translateY: op.interpolate({ inputRange: [0, 1], outputRange: [-12, 0] }) }] }]}
        accessibilityLiveRegion="polite">
        <Icono nombre="checkmark-circle" tam={18} color={colores.blanco} />
        <Text style={styles.texto} numberOfLines={2}>{texto}</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  capa: { position: 'absolute', left: 16, right: 16, alignItems: 'center', zIndex: 999, elevation: 999 },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 420, backgroundColor: colores.verdeTexto,
    borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 }, elevation: 6 },
  texto: { color: colores.blanco, fontWeight: '800', fontSize: 13.5, flexShrink: 1 },
});
