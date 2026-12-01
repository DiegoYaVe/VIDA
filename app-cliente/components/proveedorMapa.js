// Qué mapa usar en cada teléfono:
//  - Android: Google Maps, solo si el build trae la llave (app.config.js).
//  - iPhone: Apple Maps (no necesita llave). Antes se pedía Google también en
//    iPhone y, sin la llave de iOS, el mapa no cargaba.
//  - Expo Go o sin mapa nativo: Leaflet (OpenStreetMap) dentro de un WebView.
import { Platform } from 'react-native';
import Constants from 'expo-constants';

const ES_EXPO_GO = Constants.executionEnvironment === 'storeClient';
const NATIVO = !ES_EXPO_GO && (
  Platform.OS === 'ios' || (Platform.OS === 'android' && !!Constants.expoConfig?.extra?.mapasGoogle)
);

let modulo = null;
if (NATIVO) {
  try { modulo = require('react-native-maps'); } catch (_) { modulo = null; }
}

export const Maps = modulo;
// Google solo en Android; en iPhone el proveedor por defecto (Apple Maps)
export const PROVEEDOR = Platform.OS === 'android' ? modulo?.PROVIDER_GOOGLE : undefined;
// El estilo de colores VIDA solo lo entiende Google
export const ES_GOOGLE = Platform.OS === 'android' && !!modulo;
