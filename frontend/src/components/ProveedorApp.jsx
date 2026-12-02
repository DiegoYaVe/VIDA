// src/components/ProveedorApp.jsx
// El proveedor en la app VIDA Compras (tareas 39, 43 y 51, 1 dic 2026).
// VIDA decide si sale en la app, si es «proveedor clave», si es de consumo
// local (de un estado) o nacional («Lo nuestro»), sube su logo y su revista o
// flyer (páginas que el cliente pasa). En la app no salen el RIF, el contacto
// ni los precios del proveedor.
import { useState, useEffect, useCallback } from 'react';
import { X, Upload, Trash2, Plus, Star, MapPin, Flag, BookOpen, AlertTriangle, Save, Smartphone } from 'lucide-react';
import api, { API_ORIGIN } from '../services/api.js';

const urlImg = (u) => (!u ? null : String(u).startsWith('http') ? u : API_ORIGIN + u);
const IMAGEN_OK = (f) => ['image/jpeg', 'image/png', 'image/webp'].includes(f.type) && f.size <= 5 * 1024 * 1024;
const multipart = { headers: { 'Content-Type': 'multipart/form-data' } };
const conArchivo = (f) => { const fd = new FormData(); fd.append('file', f); return fd; };

function Revista({ r, onCambio, setError }) {
  const [subiendo, setSubiendo] = useState(0);
  const lleno = r.Tipo === 'FLYER' && r.paginas.length >= 1;

  const subir = async (e) => {
    const archivos = [...(e.target.files || [])];
    e.target.value = '';
    if (!archivos.length) return;
    const malos = archivos.filter((f) => !IMAGEN_OK(f));
    if (malos.length) { setError(`«${malos[0].name}» no es JPG, PNG o WebP de hasta 5 MB`); return; }
    setError('');
    // Una página por llamada y en orden, para que queden como se eligieron
    for (let i = 0; i < archivos.length; i++) {
      setSubiendo(archivos.length - i);
      try { await api.post(`/proveedores/revistas/${r.idRevista}/paginas`, conArchivo(archivos[i]), multipart); }
      catch (err) { setError(err.response?.data?.error || err.message); break; }
    }
    setSubiendo(0);
    onCambio();
  };
  const quitarPagina = async (pg) => {
    if (!window.confirm('¿Quitar esta página?')) return;
    try { await api.delete(`/proveedores/revistas/paginas/${pg.idPagina}`); onCambio(); }
    catch (err) { setError(err.response?.data?.error || err.message); }
  };
  const quitar = async () => {
    if (!window.confirm(`¿Quitar «${r.Titulo}» de la app?`)) return;
    try { await api.delete(`/proveedores/revistas/${r.idRevista}`); onCambio(); }
    catch (err) { setError(err.response?.data?.error || err.message); }
  };

  return (
    <div className="border border-gray-100 rounded-xl p-3 space-y-2">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-bold text-sm text-gray-800 truncate">{r.Titulo}</p>
          <p className="text-[11px] text-gray-500">
            {r.Tipo === 'FLYER' ? 'Flyer (una imagen)' : `Revista · ${r.paginas.length} página${r.paginas.length === 1 ? '' : 's'}`}
            {r.FechaInicio || r.FechaFin ? ` · ${r.FechaInicio || '…'} a ${r.FechaFin || '…'}` : ' · sin fecha de fin'}
          </p>
        </div>
        <button onClick={quitar} className="p-1.5 rounded-lg hover:bg-red-50 text-red-500" title="Quitar de la app" aria-label={`Quitar ${r.Titulo}`}>
          <Trash2 size={15} />
        </button>
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1">
        {r.paginas.map((pg, i) => (
          <div key={pg.idPagina} className="relative shrink-0 w-20 aspect-[3/4] rounded-lg overflow-hidden border border-gray-100 bg-gray-50">
            <img src={urlImg(pg.ImagenURL)} alt={`Página ${i + 1}`} className="w-full h-full object-cover" />
            <span className="absolute bottom-0.5 left-1 text-[10px] font-bold text-white drop-shadow">{i + 1}</span>
            <button onClick={() => quitarPagina(pg)} className="absolute top-0.5 right-0.5 bg-white/90 rounded-full p-0.5 text-red-500" aria-label={`Quitar página ${i + 1}`}>
              <X size={11} />
            </button>
          </div>
        ))}
        {!lleno && (
          <label className={`shrink-0 w-20 aspect-[3/4] rounded-lg border-2 border-dashed border-gray-200 flex flex-col items-center justify-center text-[10px] text-gray-500 text-center cursor-pointer hover:border-vida-blue ${subiendo ? 'opacity-60 pointer-events-none' : ''}`}>
            <Upload size={16} className="mb-1" />
            {subiendo ? `Subiendo… (${subiendo})` : r.Tipo === 'FLYER' ? 'Subir imagen' : 'Agregar páginas'}
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple={r.Tipo !== 'FLYER'} className="hidden" onChange={subir} />
          </label>
        )}
      </div>
      {!r.paginas.length && <p className="text-[11px] text-amber-700">Sin páginas todavía: no sale en la app hasta que subas al menos una.</p>}
    </div>
  );
}

export default function ProveedorApp({ proveedor, onClose, onGuardado }) {
  const [datos, setDatos] = useState(null);
  const [estados, setEstados] = useState([]);
  const [f, setF] = useState({ PublicarApp: false, Destacado: false, Alcance: 'NACIONAL', idEstado: '', DescripcionApp: '' });
  const [nueva, setNueva] = useState(null); // { Titulo, Tipo, FechaInicio, FechaFin }
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState('');
  const cambiar = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const cargar = useCallback(async () => {
    try {
      const d = (await api.get(`/proveedores/${proveedor.idProveedor}/app`)).data;
      setDatos(d);
      return d;
    } catch (e) { setError(e.response?.data?.error || e.message); return null; }
  }, [proveedor.idProveedor]);

  useEffect(() => {
    cargar().then((d) => {
      if (d) setF({ PublicarApp: d.PublicarApp, Destacado: d.Destacado, Alcance: d.Alcance || 'NACIONAL', idEstado: d.idEstado ? String(d.idEstado) : '', DescripcionApp: d.DescripcionApp || '' });
    });
    api.get('/estados').then((r) => setEstados(r.data || [])).catch(() => {});
  }, [cargar]);

  const guardar = async () => {
    if (f.Alcance === 'LOCAL' && !f.idEstado) { setError('Elige el estado del proveedor local'); return; }
    setGuardando(true); setError('');
    try {
      await api.put(`/proveedores/${proveedor.idProveedor}/app`, { ...f, idEstado: f.idEstado ? Number(f.idEstado) : null });
      onGuardado?.();
      onClose();
    } catch (e) { setError(e.response?.data?.error || e.message); }
    finally { setGuardando(false); }
  };

  const subirLogo = async (e) => {
    const a = e.target.files?.[0];
    e.target.value = '';
    if (!a) return;
    if (!IMAGEN_OK(a)) { setError('El logo debe ser JPG, PNG o WebP de hasta 5 MB'); return; }
    setError('');
    try { await api.post(`/proveedores/${proveedor.idProveedor}/logo`, conArchivo(a), multipart); await cargar(); onGuardado?.(); }
    catch (err) { setError(err.response?.data?.error || err.message); }
  };

  const crearRevista = async () => {
    if (!nueva?.Titulo?.trim()) { setError('Escribe el título de la revista o flyer'); return; }
    setError('');
    try { await api.post(`/proveedores/${proveedor.idProveedor}/revistas`, nueva); setNueva(null); cargar(); }
    catch (err) { setError(err.response?.data?.error || err.message); }
  };

  const logo = urlImg(datos?.LogoURL);
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl w-full max-w-2xl max-h-[92vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100 sticky top-0 bg-white z-10">
          <div>
            <h3 className="font-black text-gray-900 flex items-center gap-2"><Smartphone size={18} className="text-vida-blue" /> {proveedor.Nombre} en la app</h3>
            <p className="text-[11px] text-gray-500">En la app solo salen el nombre, el logo, el estado y su revista. Nunca el RIF, el contacto ni sus precios.</p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100" aria-label="Cerrar"><X size={18} /></button>
        </div>

        {!datos ? <p className="p-6 text-sm text-gray-400">{error || 'Cargando…'}</p> : (
          <div className="p-5 space-y-5">
            <div className="flex gap-4 items-start">
              <div className="w-24 h-24 rounded-2xl border border-gray-100 bg-gray-50 flex items-center justify-center overflow-hidden shrink-0">
                {logo ? <img src={logo} alt="" className="w-full h-full object-contain" /> : <span className="text-3xl font-black text-gray-300">{proveedor.Nombre?.[0]}</span>}
              </div>
              <div className="flex-1 space-y-2">
                <label className="inline-flex items-center gap-2 text-sm font-semibold text-gray-700 border border-gray-200 rounded-xl px-3 py-2 cursor-pointer hover:border-vida-blue">
                  <Upload size={15} /> {logo ? 'Cambiar logo' : 'Subir logo'}
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={subirLogo} />
                </label>
                <p className="text-[11px] text-gray-400">Cuadrado, fondo blanco o transparente (PNG). Máx. 5 MB.</p>
                <label className="flex items-start gap-2 text-sm text-gray-700 bg-sky-50 border border-sky-100 rounded-xl p-3 cursor-pointer">
                  <input type="checkbox" checked={f.PublicarApp} onChange={(e) => cambiar('PublicarApp', e.target.checked)} className="mt-0.5" />
                  <span><b>Publicar en la app</b><br /><span className="text-xs text-gray-500">Sale en «Catálogo de proveedores» y, según su alcance, en «Consumo local» o «Lo nuestro».</span></span>
                </label>
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <label className="flex items-start gap-2 text-sm text-gray-700 bg-amber-50 border border-amber-100 rounded-xl p-3 cursor-pointer">
                <input type="checkbox" checked={f.Destacado} onChange={(e) => cambiar('Destacado', e.target.checked)} className="mt-0.5" />
                <span><b className="inline-flex items-center gap-1"><Star size={13} /> Proveedor clave</b><br /><span className="text-xs text-gray-500">Sale primero y en la franja «Proveedores clave» del inicio.</span></span>
              </label>
              <div className="border border-gray-100 rounded-xl p-3 space-y-2">
                <p className="text-xs font-bold text-gray-600">Alcance</p>
                <div className="flex gap-2">
                  {[{ id: 'NACIONAL', t: 'Nacional', i: Flag, d: 'Lo nuestro' }, { id: 'LOCAL', t: 'Local', i: MapPin, d: 'Consumo local' }].map(({ id, t, i: I, d }) => (
                    <button key={id} type="button" onClick={() => cambiar('Alcance', id)}
                      className={`flex-1 rounded-lg border px-2 py-1.5 text-xs text-left ${f.Alcance === id ? 'border-vida-blue bg-sky-50 text-sky-900' : 'border-gray-200 text-gray-600'}`}>
                      <span className="font-bold inline-flex items-center gap-1"><I size={12} /> {t}</span><br /><span className="text-[10px]">{d}</span>
                    </button>
                  ))}
                </div>
                <select value={f.idEstado} onChange={(e) => cambiar('idEstado', e.target.value)}
                  className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm bg-white">
                  <option value="">{f.Alcance === 'LOCAL' ? 'Elige su estado…' : 'Estado (opcional)'}</option>
                  {estados.map((e) => <option key={e.idEstado} value={e.idEstado}>{e.NombreEstado}</option>)}
                </select>
              </div>
            </div>

            <label className="block text-xs font-bold text-gray-600">Descripción corta para la app
              <textarea value={f.DescripcionApp} maxLength={300} rows={2} onChange={(e) => cambiar('DescripcionApp', e.target.value)}
                className="mt-1 w-full border border-gray-200 rounded-lg px-3 py-2 text-sm font-normal" placeholder="Ej.: Lácteos de Monagas desde 1985" />
            </label>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-gray-800 flex items-center gap-1.5"><BookOpen size={15} /> Revista o flyer</p>
                {!nueva && (
                  <button onClick={() => setNueva({ Titulo: '', Tipo: 'REVISTA', FechaInicio: '', FechaFin: '' })}
                    className="text-xs font-bold text-vida-blue flex items-center gap-1"><Plus size={14} /> Nueva</button>
                )}
              </div>
              <p className="text-[11px] text-gray-500">La revista son varias páginas que el cliente pasa con el dedo; el flyer es una sola imagen. Sale en el «Catálogo de proveedores» de la app mientras esté vigente.</p>
              {nueva && (
                <div className="border border-sky-100 bg-sky-50/50 rounded-xl p-3 space-y-2">
                  <input value={nueva.Titulo} maxLength={120} onChange={(e) => setNueva({ ...nueva, Titulo: e.target.value })}
                    placeholder="Título (ej.: Ofertas de diciembre)" className="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-sm" />
                  <div className="grid grid-cols-3 gap-2">
                    <select value={nueva.Tipo} onChange={(e) => setNueva({ ...nueva, Tipo: e.target.value })} className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm bg-white">
                      <option value="REVISTA">Revista</option><option value="FLYER">Flyer</option>
                    </select>
                    <input type="date" value={nueva.FechaInicio} onChange={(e) => setNueva({ ...nueva, FechaInicio: e.target.value })} title="Desde" className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
                    <input type="date" value={nueva.FechaFin} onChange={(e) => setNueva({ ...nueva, FechaFin: e.target.value })} title="Hasta" className="border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
                  </div>
                  <div className="flex justify-end gap-2">
                    <button onClick={() => setNueva(null)} className="text-xs px-3 py-1.5 rounded-lg text-gray-600 hover:bg-gray-100">Cancelar</button>
                    <button onClick={crearRevista} className="text-xs px-3 py-1.5 rounded-lg bg-vida-blue text-white font-bold">Crear y subir páginas</button>
                  </div>
                </div>
              )}
              {datos.revistas.length === 0 && !nueva
                ? <p className="text-xs text-gray-400">Sin revistas ni flyers.</p>
                : datos.revistas.map((r) => <Revista key={r.idRevista} r={r} onCambio={cargar} setError={setError} />)}
            </div>

            {error && <p className="text-sm text-red-600 flex items-center gap-1.5"><AlertTriangle size={15} /> {error}</p>}
          </div>
        )}

        <div className="flex justify-end gap-2 px-5 py-4 border-t border-gray-100 sticky bottom-0 bg-white">
          <button onClick={onClose} className="px-4 py-2 rounded-xl text-sm font-semibold text-gray-600 hover:bg-gray-100">Cerrar</button>
          <button onClick={guardar} disabled={guardando || !datos}
            className="px-4 py-2 rounded-xl text-sm font-bold text-white bg-vida-blue disabled:opacity-50 flex items-center gap-1.5">
            <Save size={15} /> {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  );
}
