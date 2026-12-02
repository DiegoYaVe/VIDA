import { useEffect } from 'react';
import { Tabs, useRouter } from 'expo-router';
import useAuthStore from '../../store/authStore';
import { registrarPushToken, escucharTapsNotificacion } from '../../services/push';
import BarraInferior from '../../components/BarraInferior';

export default function TabsLayout() {
  const token = useAuthStore((s) => s.token);
  const router = useRouter();

  // Push: registrar token con sesión activa; al tocar una notificación se abre
  // el seguimiento del pedido, el carrito (cupón) o Mi hidratación (recordatorio)
  useEffect(() => {
    if (token) registrarPushToken();
    return escucharTapsNotificacion((data) => {
      if (data?.tipo === 'status_pedido' && data?.idPedido) {
        router.push(`/pedido/${data.idPedido}`);
      } else if (data?.tipo === 'CUPON') {
        router.push('/(tabs)/carrito');       // ahí aparece en "Tus cupones"
      } else if (data?.url === '/mi-consumo') {
        router.push('/mi-consumo');           // recordatorio de agua
      }
    });
  }, [token]);

  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={(props) => <BarraInferior {...props} />}>
      {/* En la barra (1 dic 2026): Inicio · Categorías · PLUS · Estrella · Carrito */}
      <Tabs.Screen name="index" options={{ title: 'Inicio' }} />
      <Tabs.Screen name="categorias" options={{ title: 'Categorías' }} />
      <Tabs.Screen name="plus" options={{ title: 'PLUS' }} />
      <Tabs.Screen name="estrella" options={{ title: 'Estrella' }} />
      <Tabs.Screen name="carrito" options={{ title: 'Carrito' }} />
      {/* Fuera de la barra: se abren desde Mi perfil (muñequito de arriba) */}
      <Tabs.Screen name="tiendas" options={{ title: 'Tiendas', href: null }} />
      <Tabs.Screen name="pedidos" options={{ title: 'Pedidos', href: null }} />
      <Tabs.Screen name="puntos" options={{ title: 'Puntos', href: null }} />
      <Tabs.Screen name="perfil" options={{ title: 'Mi perfil', href: null }} />
    </Tabs>
  );
}
