// Favoritos del cliente, guardados en el teléfono (también sin cuenta).
// Se guarda una copia del producto para mostrarlo aunque no haya conexión;
// la pantalla de Favoritos lo actualiza con el precio y la existencia de hoy.
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const claveFavorito = (p) => `${p.idProducto}-${p.idPuntoVenta ?? ''}`;

const useFavoritosStore = create(
  persist(
    (set, get) => ({
      favoritos: {},
      esFavorito: (p) => !!get().favoritos[claveFavorito(p)],
      alternar: (p) => {
        const k = claveFavorito(p);
        const actuales = { ...get().favoritos };
        if (actuales[k]) delete actuales[k];
        else actuales[k] = {
          idProducto: p.idProducto, idPuntoVenta: p.idPuntoVenta, Nombre: p.Nombre, PrecioUSD: p.PrecioUSD,
          ImagenProducto: p.ImagenProducto || '', NombreSucursal: p.NombreSucursal || '', idCategoria: p.idCategoria ?? null,
          agregado: Date.now(),
        };
        set({ favoritos: actuales });
        return !!actuales[k];
      },
    }),
    { name: 'vida_favoritos', storage: createJSONStorage(() => AsyncStorage) },
  ),
);

export default useFavoritosStore;
