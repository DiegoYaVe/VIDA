// «¿Cómo pedir?» (tarea 45): el tutorial de la primera vez, para volver a verlo
// desde Mi perfil.
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Tutorial } from '../components/Bienvenida';
import { colores } from '../constants/tema';

export default function ComoPedirScreen() {
  const router = useRouter();
  const salir = () => (router.canGoBack() ? router.back() : router.replace('/(tabs)'));
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colores.fondo }}>
      <StatusBar style="dark" />
      <Tutorial onTerminar={salir} textoFinal="Entendido" />
    </SafeAreaView>
  );
}
