// Banners de la app VIDA Compras (Precios → Banners de la app).
// Cada anuncio elige dónde sale (tarea 31): el carrusel del inicio, a pantalla
// completa al abrir la app, de vez en cuando mientras se navega, o en la
// sección «Aliados». Lo que va al carrusel es lo de siempre; el marcado
// como "Promo del día" sale además en una ventana al abrir la app (una vez
// al día por persona). Si no hay banners, la app arma tarjetas solas con las
// promociones vigentes.
import { useState, useEffect, useCallback } from 'react';
import { Plus, Pencil, Trash2, X, Save, Image as ImageIcon, AlertTriangle, Sparkles, Upload } from 'lucide-react';
import api, { API_ORIGIN } from '../services/api.js';
import BotonManual, { GUIA_PUBLICAR_APP } from './BotonManual.jsx';

const ACCIONES = [
  { id: 'OFERTAS', label: 'Abrir la pantalla de Ofertas' },
  { id: 'PRODUCTO', label: 'Abrir un producto' },
  { id: 'CATEGORIA', label: 'Mostrar una categoría' },
  { id: 'CLUB', label: 'Abrir Club VIDA' },
  { id: 'TIENDAS', label: 'Abrir la lista de tiendas' },
  { id: 'URL', label: 'Abrir un enlace (Instagram, web…)' },
  { id: 'NINGUNA', label: 'Nada (solo informativo)' },
];
// Dónde sale el anuncio (mismo orden y nombres que el servidor)
const UBICACIONES = [
  { id: 'CARRUSEL', label: 'Carrusel del inicio', ayuda: 'Horizontal, arriba del inicio. Medida: 1200 × 580 px.', corto: 'Carrusel' },
  { id: 'APERTURA', label: 'Al abrir la app (pantalla completa)', ayuda: 'Sale después del logo, una vez al día por cliente, a pantalla completa y sin precio (ej.: «Agua VIDA ya disponible»). Medida: 1080 × 1600 px (vertical).', corto: 'Al abrir' },
  { id: 'FLASH', label: 'Flash mientras navega (pantalla completa)', ayuda: 'Aparece de vez en cuando mientras el cliente recorre la app; se cierra con la X. Medida: 1080 × 1600 px (vertical).', corto: 'Flash' },
  { id: 'ALIADO', label: 'Sección «Aliados»', ayuda: 'Gremios, aliados y patrocinantes. Sale en la sección Aliados de la app. Medida: 1200 × 580 px.', corto: 'Aliado' },
];
const vertical = (u) => u === 'APERTURA' || u === 'FLASH';
const COLORES = ['#001034', '#0C2A5E', '#1A6A9A', '#1F7A3F', '#B7791F', '#C53030'];
const VACIO = { Titulo: '', Subtitulo: '', Accion: 'OFERTAS', Destino: '', ColorFondo: '#001034', Orden: 0, EsPromoDelDia: false, FechaInicio: '', FechaFin: '', Status: 'ACTIVO', Ubicacion: 'CARRUSEL' };
const urlImg = (u) => (!u ? null : String(u).startsWith('http') ? u : API_ORIGIN + u);

function Vista({ b }) {
  const img = urlImg(b.ImagenURL);
  const alto = vertical(b.Ubicacion);
  return (
    <div className={`relative rounded-2xl overflow-hidden text-white ${alto ? 'w-1/2 mx-auto aspect-[1080/1600]' : 'w-full aspect-[2.08/1]'}`} style={{ background: b.ColorFondo || '#001034' }}>
      {img ? <img src={img} alt="" className="w-full h-full object-cover" /> : (
        <div className="h-full p-4 flex flex-col justify-center gap-1 max-w-[88%]">
          <p className="font-black text-lg leading-tight line-clamp-2">{b.Titulo || 'Título del banner'}</p>
          {b.Subtitulo ? <p className="text-xs text-sky-100 font-semibold line-clamp-2">{b.Subtitulo}</p> : null}
        </div>
      )}
    </div>
  );
}

function Editor({ inicial, productos, categorias, onCerrar, onGuardado }) {
  const [f, setF] = useState({ ...VACIO, ...inicial, Destino: inicial?.Destino ?? '', FechaInicio: inicial?.FechaInicio || '', FechaFin: inicial?.FechaFin || '' });
  const [archivo, setArchivo] = useState(null);
  const [vista, setVista] = useState(urlImg(inicial?.ImagenURL));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const cambiar = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const elegirImagen = (e) => {
    const a = e.target.files?.[0];
    if (!a) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(a.type)) { setError('La imagen debe ser JPG, PNG o WebP'); return; }
    if (a.size > 5 * 1024 * 1024) { setError('La imagen pesa más de 5 MB'); return; }
    setError(''); setArchivo(a); setVista(URL.createObjectURL(a));
  };

  const guardar = async () => {
    setGuardando(true); setError('');
    try {
      const cuerpo = { ...f, Orden: Number(f.Orden) || 0 };
      let id = inicial?.idBanner;
      if (id) await api.put(`/banners-app/${id}`, cuerpo);
      else id = (await api.post('/banners-app', cuerpo)).data.idBanner;
      if (archivo) {
        const fd = new FormData();
        fd.append('file', archivo);
        await api.post(`/banners-app/${id}/imagen`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
      }
      onGuardado();
    } catch (e) {
      setError(e.response?.data?.error || e.message);
    } finally { setGuardando(false); }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onCerrar}>
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white z-10">
          <h3 className="font-black text-gray-900">{inicial?.idBanner ? 'Editar banner' : 'Nuevo banner'}</h3>
          <button onClick={onCerrar} className="p-1.5 rounded-lg hover:bg-gray-100" aria-label="Cerrar"><X size={18} /></button>
        </div>
        <div className="p-5 grid md:grid-cols-2 gap-5">
          <div className="space-y-3">
            <label className="block text-xs font-bold text-gray-600">Título *
              <input value={f.Titulo} maxLength={80} onChange={(e) => cambiar('Titulo', e.target.value)}
                className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" placeholder="Ej.: 20% en bebidas este fin de semana" />
            </label>
            <label className="block text-xs font-bold text-gray-600">Texto corto
              <input value={f.Subtitulo || ''} maxLength={160} onChange={(e) => cambiar('Subtitulo', e.target.value)}
                className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" placeholder="Ej.: Solo en tiendas VIDA de Maturín" />
            </label>
            <label className="block text-xs font-bold text-gray-600">Dónde sale
              <select value={f.Ubicacion || 'CARRUSEL'} onChange={(e) => cambiar('Ubicacion', e.target.value)}
                className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white">
                {UBICACIONES.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
              </select>
              <span className="block mt-1 text-[11px] font-normal text-gray-500">{UBICACIONES.find((u) => u.id === (f.Ubicacion || 'CARRUSEL'))?.ayuda}</span>
            </label>
            <label className="block text-xs font-bold text-gray-600">Al tocar el banner
              <select value={f.Accion} onChange={(e) => { cambiar('Accion', e.target.value); cambiar('Destino', ''); }}
                className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white">
                {ACCIONES.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
            </label>
            {f.Accion === 'PRODUCTO' && (
              <label className="block text-xs font-bold text-gray-600">Producto
                <select value={f.Destino} onChange={(e) => cambiar('Destino', e.target.value)} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white">
                  <option value="">Elige…</option>
                  {productos.map((p) => <option key={p.idProducto} value={p.idProducto}>{p.Nombre}</option>)}
                </select>
              </label>
            )}
            {f.Accion === 'CATEGORIA' && (
              <label className="block text-xs font-bold text-gray-600">Categoría
                <select value={f.Destino} onChange={(e) => cambiar('Destino', e.target.value)} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white">
                  <option value="">Elige…</option>
                  {categorias.map((c) => <option key={c.idCategoria} value={c.idCategoria}>{c.Nombre}</option>)}
                </select>
              </label>
            )}
            {f.Accion === 'URL' && (
              <label className="block text-xs font-bold text-gray-600">Enlace
                <input value={f.Destino} onChange={(e) => cambiar('Destino', e.target.value)} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" placeholder="https://instagram.com/…" />
              </label>
            )}
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-bold text-gray-600">Desde
                <input type="date" value={f.FechaInicio} onChange={(e) => cambiar('FechaInicio', e.target.value)} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
              </label>
              <label className="block text-xs font-bold text-gray-600">Hasta
                <input type="date" value={f.FechaFin} onChange={(e) => cambiar('FechaFin', e.target.value)} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-bold text-gray-600">Orden
                <input type="number" min="0" max="999" value={f.Orden} onChange={(e) => cambiar('Orden', e.target.value)} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
              </label>
              <label className="block text-xs font-bold text-gray-600">Estado
                <select value={f.Status} onChange={(e) => cambiar('Status', e.target.value)} className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white">
                  <option value="ACTIVO">Activo</option><option value="INACTIVO">Pausado</option>
                </select>
              </label>
            </div>
            {(f.Ubicacion || 'CARRUSEL') === 'CARRUSEL' && <label className="flex items-start gap-2 text-sm text-gray-700 bg-amber-50 border border-amber-100 rounded-xl p-3 cursor-pointer">
              <input type="checkbox" checked={!!f.EsPromoDelDia} onChange={(e) => cambiar('EsPromoDelDia', e.target.checked)} className="mt-0.5" />
              <span><b>Promo del día</b><br /><span className="text-xs text-gray-500">Sale en una ventana al abrir la app (una vez al día por cliente).</span></span>
            </label>}
          </div>

          <div className="space-y-3">
            <p className="text-xs font-bold text-gray-600">Así se verá en la app</p>
            <Vista b={{ ...f, ImagenURL: null }} />
            {vista ? (
              <div className={`relative rounded-2xl overflow-hidden border border-gray-100 ${vertical(f.Ubicacion) ? 'w-1/2 mx-auto aspect-[1080/1600]' : 'w-full aspect-[2.08/1]'}`}>
                <img src={vista} alt="" className="w-full h-full object-cover" />
              </div>
            ) : null}
            <label className="flex items-center justify-center gap-2 border-2 border-dashed border-gray-200 rounded-xl py-3 text-sm font-semibold text-gray-600 cursor-pointer hover:border-vida-blue">
              <Upload size={16} /> {vista ? 'Cambiar imagen' : 'Subir imagen (opcional)'}
              <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={elegirImagen} />
            </label>
            <p className="text-[11px] text-gray-400">Medida recomendada: {vertical(f.Ubicacion) ? '1080 × 1600 px (vertical)' : '1200 × 580 px (horizontal)'}. Con imagen, se muestra solo la imagen: pon el texto dentro de ella.</p>
            {!vista && (
              <div>
                <p className="text-xs font-bold text-gray-600 mb-1.5">Color de fondo</p>
                <div className="flex gap-2">
                  {COLORES.map((c) => (
                    <button key={c} type="button" onClick={() => cambiar('ColorFondo', c)} aria-label={`Color ${c}`}
                      className={`w-8 h-8 rounded-full border-2 ${f.ColorFondo === c ? 'border-vida-blue ring-2 ring-sky-200' : 'border-white'}`} style={{ background: c }} />
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
        {error && <p className="mx-5 mb-3 text-sm text-red-600 flex items-center gap-1.5"><AlertTriangle size={15} /> {error}</p>}
        <div className="flex justify-end gap-2 px-5 py-4 border-t border-gray-100">
          <button onClick={onCerrar} className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-100">Cancelar</button>
          <button onClick={guardar} disabled={guardando || !f.Titulo.trim()}
            className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-vida-blue disabled:opacity-50 flex items-center gap-1.5">
            <Save size={15} /> {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function BannersApp({ puedeEscribir, productos = [], categorias = [] }) {
  const [datos, setDatos] = useState({ disponible: true, banners: [] });
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [editando, setEditando] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true); setError('');
    try { setDatos((await api.get('/banners-app')).data); }
    catch (e) { setError(e.response?.data?.error || e.message); }
    finally { setCargando(false); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const borrar = async (b) => {
    if (!window.confirm(`¿Borrar el banner "${b.Titulo}"? Deja de salir en la app.`)) return;
    try { await api.delete(`/banners-app/${b.idBanner}`); cargar(); }
    catch (e) { setError(e.response?.data?.error || e.message); }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-black text-gray-900">Banners de la app VIDA Compras</h2>
          <p className="text-xs text-gray-500 max-w-xl">Cada anuncio elige dónde sale: el carrusel del inicio, a pantalla completa al abrir la app, como flash mientras se navega o en la sección Aliados. Si no hay banners en el carrusel, la app muestra sola una tarjeta por cada promoción vigente.</p>
        </div>
        <div className="flex items-center gap-2">
        <BotonManual href={GUIA_PUBLICAR_APP} texto="Guía: publicar en la app" />
        {puedeEscribir && datos.disponible && (
          <button onClick={() => setEditando({})} className="flex items-center gap-1.5 bg-vida-blue text-white text-sm font-bold px-4 py-2 rounded-xl">
            <Plus size={16} /> Nuevo banner
          </button>
        )}
        </div>
      </div>

      {!datos.disponible && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl p-4 flex gap-2">
          <AlertTriangle size={18} className="shrink-0" />
          <span>Todavía no se pueden subir banners: {datos.aviso || 'falta preparar la base de datos.'} Mientras tanto, la app muestra las promociones vigentes.</span>
        </div>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}

      {cargando ? <p className="text-sm text-gray-400">Cargando…</p> : datos.disponible && datos.banners.length === 0 ? (
        <div className="text-center py-14 bg-white rounded-2xl border border-gray-100">
          <ImageIcon size={42} className="mx-auto mb-2 opacity-30" />
          <p className="text-sm text-gray-500">Aún no hay banners. La app está mostrando las promociones vigentes.</p>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">
          {datos.banners.map((b) => (
            <div key={b.idBanner} className={`bg-white rounded-2xl border border-gray-100 p-3 space-y-2 ${b.Status !== 'ACTIVO' ? 'opacity-60' : ''}`}>
              <Vista b={b} />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-sm text-gray-900 truncate">{b.Titulo}</p>
                  <p className="text-[11px] text-gray-500">
                    {ACCIONES.find((a) => a.id === b.Accion)?.label}
                    {b.FechaInicio || b.FechaFin ? ` · ${b.FechaInicio || '…'} a ${b.FechaFin || '…'}` : ''}
                  </p>
                  <div className="flex gap-1.5 mt-1 flex-wrap">
                    <span className="text-[10px] font-bold bg-sky-50 text-sky-800 rounded-full px-2 py-0.5">{UBICACIONES.find((u) => u.id === (b.Ubicacion || 'CARRUSEL'))?.corto}</span>
                    {b.EsPromoDelDia ? <span className="text-[10px] font-bold bg-amber-100 text-amber-800 rounded-full px-2 py-0.5 flex items-center gap-1"><Sparkles size={10} /> Promo del día</span> : null}
                    {b.Status !== 'ACTIVO' ? <span className="text-[10px] font-bold bg-gray-100 text-gray-600 rounded-full px-2 py-0.5">Pausado</span> : null}
                  </div>
                </div>
                {puedeEscribir && (
                  <div className="flex gap-1 shrink-0">
                    <button onClick={() => setEditando(b)} className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-500" aria-label="Editar"><Pencil size={15} /></button>
                    <button onClick={() => borrar(b)} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500" aria-label="Borrar"><Trash2 size={15} /></button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {editando && (
        <Editor inicial={editando} productos={productos} categorias={categorias}
          onCerrar={() => setEditando(null)} onGuardado={() => { setEditando(null); cargar(); }} />
      )}
    </div>
  );
}
