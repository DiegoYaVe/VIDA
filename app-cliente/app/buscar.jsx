// Buscador de toda la app (tarea 49, 1 dic 2026). Busca a la vez:
//   · Productos: uno por producto, de tu tienda o de la más cercana que lo
//     tenga (y dice en cuántas tiendas más está). Marca PLUS, estrella y oferta.
//   · Tiendas: por nombre, ciudad o zona.
//   · Categorías y proveedores publicados en la app.
// Sin acentos ni mayúsculas («cafe» encuentra «Café»).
import { useState, useEffect, useMemo } from 'react';
import { View, ScrollView, TouchableOpacity, StyleSheet, Image, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Text } from '../components/Texto';
import { Icono, Buscador, useCantidades } from '../components/ui';
import { BotonAtras } from '../components/Cabecera';
import DetalleProducto from '../components/DetalleProducto';
import { FilaProducto } from './(tabs)/index';
import { absImg } from '../constants/config';
import { colores, fuentes } from '../constants/tema';
import useCarritoStore from '../store/carritoStore';
import { useTasaReferencial } from '../services/moneda';
import { textoDistancia } from '../services/cercania';
import { cargarProductos, cargarSucursales, cargarCategorias, cargarProveedores, unaPorProducto, sinAcentos } from '../services/catalogoApp';

const SUGERENCIAS = ['Agua', 'Harina', 'Arroz', 'Café', 'Aceite', 'Jabón'];

export default function BuscarScreen() {
  const router = useRouter();
  const { q: qInicial, idProducto } = useLocalSearchParams();
  const tasa = useTasaReferencial();
  const { cantidadDe, mas, menos } = useCantidades();
  const idPVCarrito = useCarritoStore((s) => s.idPuntoVenta);
  const [q, setQ] = useState(String(qInicial || ''));
  const [datos, setDatos] = useState(null);
  const [abierto, setAbierto] = useState(null);

  useEffect(() => {
    Promise.all([cargarProductos(), cargarSucursales(), cargarCategorias(), cargarProveedores()])
      .then(([productos, sucursales, categorias, proveedores]) => setDatos({ productos, sucursales, categorias, proveedores }));
  }, []);

  const idTienda = idPVCarrito || datos?.sucursales[0]?.idPuntoVenta || null;

  // Desde un anuncio «Abrir un producto»
  useEffect(() => {
    if (!idProducto || !datos) return;
    const p = unaPorProducto(datos.productos.filter((x) => String(x.idProducto) === String(idProducto)), datos.sucursales, idTienda)[0];
    if (p) setAbierto(p);
  }, [idProducto, datos]);

  const r = useMemo(() => {
    const t = sinAcentos(q.trim());
    if (!datos || t.length < 2) return null;
    const palabras = t.split(/\s+/);
    const coincide = (...campos) => { const x = sinAcentos(campos.filter(Boolean).join(' ')); return palabras.every((w) => x.includes(w)); };
    const prods = datos.productos.filter((p) => coincide(p.Nombre, p.Descripcion, p.NombreCategoria, p.EsProductoPlus && 'plus', p.EsEstrella && 'estrella', (p.PromoNombre || p.PromoBadge) && 'oferta promocion'));
    const tiendasPorProducto = new Map();
    prods.forEach((p) => tiendasPorProducto.set(String(p.idProducto), (tiendasPorProducto.get(String(p.idProducto)) || 0) + 1));
    return {
      productos: unaPorProducto(prods, datos.sucursales, idTienda).map((p) => ({ ...p, Tiendas: tiendasPorProducto.get(String(p.idProducto)) || 1 })).slice(0, 40),
      tiendas: datos.sucursales.filter((s) => coincide(s.NomComercial, s.Ciudad, s.Direccion, s.Colonia, s.Zona)).slice(0, 8),
      categorias: datos.categorias.filter((c) => coincide(c.Nombre)).slice(0, 8),
      proveedores: datos.proveedores.filter((p) => coincide(p.Nombre, p.Descripcion, p.Estado)).slice(0, 8),
    };
  }, [q, datos, idTienda]);

  const nada = r && !r.productos.length && !r.tiendas.length && !r.categorias.length && !r.proveedores.length;

  return (
    <SafeAreaView edges={['top']} style={styles.root}>
      <StatusBar style="dark" />
      <View style={styles.barra}>
        <BotonAtras />
        <View style={{ flex: 1 }}>
          <Buscador valor={q} onCambiar={setQ} placeholder="Productos, tiendas, categorías…" autoFocus={!idProducto} />
        </View>
      </View>

      {!datos ? <ActivityIndicator size="large" color={colores.marino} style={{ marginTop: 80 }} /> : (
        <ScrollView contentContainerStyle={{ paddingBottom: 32 }} keyboardShouldPersistTaps="handled">
          {!r ? (
            <View style={styles.bloque}>
              <Text style={styles.seccion}>Lo más buscado</Text>
              <View style={styles.chips}>
                {SUGERENCIAS.map((s) => (
                  <TouchableOpacity key={s} style={styles.chip} onPress={() => setQ(s)}><Text style={styles.chipTexto}>{s}</Text></TouchableOpacity>
                ))}
              </View>
              <Text style={styles.ayuda}>Escribe al menos 2 letras. También puedes buscar «plus», «estrella» u «oferta».</Text>
            </View>
          ) : nada ? (
            <View style={styles.centro}>
              <Icono nombre="search-outline" tam={40} color={colores.textoTenue} />
              <Text style={styles.vacio}>No encontramos «{q}». Prueba con otra palabra.</Text>
            </View>
          ) : (
            <>
              {r.categorias.length > 0 && (
                <View style={styles.bloque}>
                  <Text style={styles.seccion}>Categorías</Text>
                  <View style={styles.chips}>
                    {r.categorias.map((c) => (
                      <TouchableOpacity key={c.idCategoria} style={[styles.chip, { backgroundColor: colores.celesteClaro }]}
                        onPress={() => router.push({ pathname: '/(tabs)/categorias', params: { id: String(c.idCategoria) } })}>
                        <Text style={styles.chipTexto}>{c.Nombre}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </View>
              )}
              {r.productos.length > 0 && (
                <View>
                  <Text style={[styles.seccion, styles.bloqueTitulo]}>Productos ({r.productos.length})</Text>
                  {r.productos.map((p, i) => (
                    <View key={`${p.idProducto}-${p.idPuntoVenta}`}>
                      <FilaProducto p={p} tasa={tasa} cantidad={cantidadDe(p)} ultimo={i === r.productos.length - 1}
                        onAbrir={() => setAbierto(p)} onMas={() => mas(p)} onMenos={() => menos(p)} />
                      <Text style={styles.donde}>
                        {[p.EsProductoPlus ? 'PLUS' : null, p.EsEstrella ? '★ Estrella' : null,
                          p.EnOtraTienda ? `en ${p.NombreSucursal}` : (p.NombreSucursal ? `en tu tienda` : null),
                          p.Tiendas > 1 ? `y en ${p.Tiendas - 1} tienda${p.Tiendas - 1 === 1 ? '' : 's'} más` : null].filter(Boolean).join(' · ')}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
              {r.tiendas.length > 0 && (
                <View style={styles.bloque}>
                  <Text style={styles.seccion}>Tiendas</Text>
                  {r.tiendas.map((s) => (
                    <TouchableOpacity key={s.idPuntoVenta} style={styles.fila} onPress={() => router.push(`/sucursal/${s.idPuntoVenta}`)}>
                      <View style={styles.filaIcono}><Icono nombre="storefront" tam={18} /></View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.filaNombre} numberOfLines={1}>{s.NomComercial}</Text>
                        <Text style={styles.filaSub} numberOfLines={1}>{[s.Ciudad, textoDistancia(s.DistanciaKm)].filter(Boolean).join(' · ')}</Text>
                      </View>
                      <Icono nombre="chevron-forward" tam={18} color={colores.textoTenue} />
                    </TouchableOpacity>
                  ))}
                </View>
              )}
              {r.proveedores.length > 0 && (
                <View style={styles.bloque}>
                  <Text style={styles.seccion}>Proveedores</Text>
                  {r.proveedores.map((p) => (
                    <TouchableOpacity key={p.idProveedor} style={styles.fila} onPress={() => router.push('/proveedores')}>
                      <View style={styles.filaIcono}>
                        {p.LogoURL ? <Image source={{ uri: absImg(p.LogoURL) }} style={{ width: 36, height: 36, borderRadius: 10 }} /> : <Icono nombre="business" tam={18} />}
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.filaNombre} numberOfLines={1}>{p.Nombre}</Text>
                        <Text style={styles.filaSub} numberOfLines={1}>{p.Alcance === 'LOCAL' ? `Local${p.Estado ? ` · ${p.Estado}` : ''}` : 'Hecho en Venezuela'}</Text>
                      </View>
                      <Icono nombre="chevron-forward" tam={18} color={colores.textoTenue} />
                    </TouchableOpacity>
                  ))}
                </View>
              )}
            </>
          )}
        </ScrollView>
      )}

      {abierto && <DetalleProducto producto={abierto} onClose={() => setAbierto(null)} sugeridos={datos?.productos || []} onAbrir={setAbierto} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colores.fondo },
  barra: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 6 },
  bloque: { paddingHorizontal: 20, paddingTop: 16, gap: 10 },
  bloqueTitulo: { paddingHorizontal: 20, paddingTop: 16 },
  seccion: { fontFamily: fuentes.titulo, fontSize: 16, color: colores.marino },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: 99, paddingHorizontal: 14, minHeight: 36, justifyContent: 'center', backgroundColor: colores.superficie },
  chipTexto: { fontSize: 13, fontWeight: '800', color: colores.marino },
  ayuda: { fontSize: 13, color: colores.textoSuave },
  donde: { marginTop: -10, marginBottom: 6, marginHorizontal: 20, fontSize: 11, fontWeight: '700', color: colores.verdeTexto },
  fila: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderBottomWidth: 1, borderBottomColor: colores.separador },
  filaIcono: { width: 40, height: 40, borderRadius: 12, backgroundColor: colores.superficie, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  filaNombre: { fontWeight: '800', fontSize: 15, color: colores.marino },
  filaSub: { fontSize: 12, color: colores.textoSuave },
  centro: { alignItems: 'center', padding: 32, gap: 10 },
  vacio: { textAlign: 'center', color: colores.textoSuave, fontSize: 14 },
});
