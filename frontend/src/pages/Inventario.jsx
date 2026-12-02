// src/pages/Inventario.jsx
import { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '../store/authStore.js';
import api, { API_ORIGIN } from '../services/api.js';
import { useToast } from '../components/Toast.jsx';
import {
  Plus, Search, Package, Tag, ArrowDownCircle, ArrowUpCircle,
  SlidersHorizontal, X, AlertTriangle,
  Pencil, PowerOff, CheckCircle, LayoutGrid, FileSpreadsheet,
} from 'lucide-react';
import CargaLayout from '../components/CargaLayout.jsx';
import * as Icons from 'lucide-react';
import TablaDatos, { usePreferencia, ordenarLocal } from '../components/TablaDatos.jsx';

function DynamicIcon({ name, size = 20 }) {
  const Icon = Icons[name] || Tag;
  return <Icon size={size} />;
}

// ── Constantes ─────────────────────────────────────────────────────────────
const UNIDADES = [
  { value: 'Pieza', label: 'Pieza' },
  { value: 'Kg',    label: 'Kilogramo (Kg)' },
  { value: 'Litro', label: 'Litro' },
  { value: 'Caja',  label: 'Caja' },
];
const ROLES_ESCRITURA = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN'];

// ── Helpers visuales ────────────────────────────────────────────────────────
function Badge({ children, color = 'gray' }) {
  const colors = {
    green:  'bg-green-100 text-green-700',
    red:    'bg-red-100 text-red-600',
    blue:   'bg-blue-100 text-blue-700',
    yellow: 'bg-yellow-100 text-yellow-700',
    gray:   'bg-gray-100 text-gray-600',
  };
  return (
    <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${colors[color]}`}>
      {children}
    </span>
  );
}

function Modal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: 'rgba(0,0,0,0.4)' }}>
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <h3 className="font-black text-gray-800 text-lg">{title}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 transition-colors">
            <X size={20} />
          </button>
        </div>
        <div className="overflow-y-auto flex-1 p-5">{children}</div>
      </div>
    </div>
  );
}

function InputField({ label, error, ...props }) {
  return (
    <div>
      <label className="block text-xs font-bold text-gray-600 mb-1">{label}</label>
      <input
        className={`w-full border rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-vida-blue transition
          ${error ? 'border-red-400' : 'border-gray-200'}`}
        {...props}
      />
      {error && <p className="text-xs text-red-500 mt-1">{error}</p>}
    </div>
  );
}

function SelectField({ label, children, ...props }) {
  return (
    <div>
      <label className="block text-xs font-bold text-gray-600 mb-1">{label}</label>
      <select
        className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-vida-blue transition bg-white"
        {...props}
      >
        {children}
      </select>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// MODAL — CATEGORÍA
// ══════════════════════════════════════════════════════════════════════════
// Colores sugeridos para la tarjeta de la categoría en la app (los de VIDA primero)
const COLORES_CATEGORIA = ['#5BBE6A', '#54C4E0', '#1E88E5', '#F9A825', '#EF6C00', '#E53935', '#8E24AA', '#00897B'];

function ModalCategoria({ data, esVida, onClose, onSaved }) {
  const toast = useToast();
  // Foto y color de la categoría en la app VIDA Compras (tarea 40, solo VIDA)
  const [color, setColor] = useState(data?.ColorCategoria || '');
  const [foto, setFoto] = useState(null);
  const [vistaFoto, setVistaFoto] = useState(data?.ImagenCategoria ? `${API_ORIGIN}${data.ImagenCategoria}` : null);
  const [form, setForm] = useState({
    Nombre: data?.Nombre || '',
    Descripcion: data?.Descripcion || '',
    Icono: data?.Icono || '',
    OrdenCategoria: data?.OrdenCategoria ?? 0,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.Nombre.trim()) { setError('El nombre es requerido'); return; }
    setSaving(true);
    try {
      let id = data?.idCategoria;
      if (id) {
        await api.put(`/inventario/categorias/${id}`, form);
      } else {
        const r = await api.post('/inventario/categorias', form);
        id = r.data?.idCategoria;
      }
      if (esVida && id) {
        if ((color || '') !== (data?.ColorCategoria || '')) {
          await api.put(`/inventario/categorias/${id}/app`, { ColorCategoria: color });
        }
        if (foto) {
          const fd = new FormData();
          fd.append('imagen', foto);
          await api.post(`/inventario/categorias/${id}/imagen`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
        }
      }
      toast.success(data?.idCategoria ? 'Categoría actualizada' : 'Categoría creada', form.Nombre);
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Error al guardar');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={data?.idCategoria ? 'Editar Categoría' : 'Nueva Categoría'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        <InputField label="Nombre *" value={form.Nombre} error={error}
          onChange={e => { setForm(f => ({ ...f, Nombre: e.target.value })); setError(''); }} />
        <InputField label="Descripción" value={form.Descripcion}
          onChange={e => setForm(f => ({ ...f, Descripcion: e.target.value }))} />
        <InputField label="Ícono (nombre Lucide, ej: ShoppingCart)" value={form.Icono}
          onChange={e => setForm(f => ({ ...f, Icono: e.target.value }))} />
        <InputField label="Orden" type="number" value={form.OrdenCategoria}
          onChange={e => setForm(f => ({ ...f, OrdenCategoria: parseInt(e.target.value) || 0 }))} />
        {esVida && (
          <div className="border border-gray-100 rounded-2xl p-3 space-y-3 bg-gray-50">
            <div>
              <p className="text-xs font-bold text-gray-700">Cómo se ve en la app VIDA Compras</p>
              <p className="text-[11px] text-gray-500">Sale en la pantalla Categorías, en una tarjeta con su foto y su color. Sin foto, la app usa la de un producto de la categoría.</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="relative w-24 h-24 rounded-2xl overflow-hidden bg-white border border-gray-200 flex-shrink-0">
                <div className="absolute -top-6 -right-6 w-14 h-14 rotate-45" style={{ background: color || '#5BBE6A' }} />
                {vistaFoto
                  ? <img src={vistaFoto} alt="" className="absolute inset-x-2 bottom-1 h-14 w-20 object-contain" />
                  : <div className="absolute inset-0 flex items-center justify-center text-gray-300"><DynamicIcon name={form.Icono} size={28} /></div>}
                <p className="absolute top-1 left-2 right-6 text-[10px] font-black text-gray-800 leading-tight truncate">{form.Nombre || 'Categoría'}</p>
              </div>
              <div className="flex-1 space-y-2">
                <label className="block">
                  <span className="text-xs font-bold text-gray-600">Foto (JPG, PNG o WebP, máx. 5 MB)</span>
                  <input type="file" accept="image/jpeg,image/png,image/webp" className="block w-full text-xs mt-1"
                    onChange={e => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (f.size > 5 * 1024 * 1024) { setError('La foto pesa más de 5 MB'); return; }
                      setFoto(f); setVistaFoto(URL.createObjectURL(f));
                    }} />
                </label>
                <div>
                  <span className="text-xs font-bold text-gray-600">Color de la tarjeta</span>
                  <div className="flex flex-wrap gap-1.5 mt-1 items-center">
                    {COLORES_CATEGORIA.map(c => (
                      <button key={c} type="button" onClick={() => setColor(c)} title={c}
                        className={`w-6 h-6 rounded-full border-2 ${color === c ? 'border-gray-800' : 'border-white'} shadow-sm`}
                        style={{ background: c }} />
                    ))}
                    <input type="color" value={color || '#5BBE6A'} onChange={e => setColor(e.target.value.toUpperCase())}
                      className="w-7 h-7 rounded cursor-pointer" title="Otro color" />
                    {color && <button type="button" onClick={() => setColor('')} className="text-[11px] text-gray-500 underline">Sin color</button>}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose}
            className="flex-1 border border-gray-200 rounded-xl py-2 text-sm font-bold text-gray-600 hover:bg-gray-50 transition">
            Cancelar
          </button>
          <button type="submit" disabled={saving}
            className="flex-1 rounded-xl py-2 text-sm font-bold text-white transition"
            style={{ background: 'linear-gradient(135deg, #54C4E0, #5BBE6A)' }}>
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// MODAL — PRODUCTO
// ══════════════════════════════════════════════════════════════════════════
function ModalProducto({ data, categorias, puedeFijarSuministro, idPuntoVenta, onClose, onSaved }) {
  const toast = useToast();
  const [imagenFile, setImagenFile] = useState(null);
  const [preview, setPreview] = useState(
    data?.ImagenProducto ? `${API_ORIGIN}${data.ImagenProducto}` : null
  );
  const [form, setForm] = useState({
    idCategoria:     data?.idCategoria     || '',
    Nombre:          data?.Nombre          || '',
    Descripcion:     data?.Descripcion     || '',
    SKU:             data?.SKU             || '',
    CodigoBarras:    data?.CodigoBarras    || '',
    UnidadMedida:    data?.UnidadMedida    || 'Pieza',
    UnidadesPorCaja: data?.UnidadesPorCaja ?? '',
    PrecioUSD:       data?.PrecioUSD       ?? '',
    CostoUSD:        data?.CostoUSD        ?? '',
    PrecioSuministroUSD: data?.PrecioSuministroUSD ?? '',
    StockMinimo:     data?.StockMinimo     ?? 0,
    PesoKg:          data?.PesoKg          ?? '',
    Notas:           data?.Notas           || '',
    EsProductoPlus:  !!data?.EsProductoPlus,
    AlicuotaIVA:     data?.AlicuotaIVA     || 'GENERAL',
    StockInicial:    '',
    PrecioPisoUSD:   data?.PrecioPisoUSD  ?? '',
    PrecioTechoUSD:  data?.PrecioTechoUSD ?? '',
  });
  // Producto nuevo creado por una tienda: queda como propio de esa tienda (sql/60)
  const nuevoDeTienda = !data?.idProducto && !puedeFijarSuministro && !!idPuntoVenta;
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState({});

  const validate = () => {
    const e = {};
    if (!form.Nombre.trim())    e.Nombre = 'Requerido';
    if (!form.idCategoria)      e.idCategoria = 'Selecciona una categoría';
    if (!form.UnidadMedida)     e.UnidadMedida = 'Requerido';
    if (form.PrecioUSD === '')  e.PrecioUSD = 'Requerido';
    return e;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const e2 = validate();
    if (Object.keys(e2).length) { setErrors(e2); return; }
    setSaving(true);
    try {
      const { StockInicial, PrecioSuministroUSD: _ps, ...resto } = form;
      const body = {
        ...resto,
        PrecioUSD:       parseFloat(form.PrecioUSD),
        CostoUSD:        form.CostoUSD !== '' ? parseFloat(form.CostoUSD) : null,
        PesoKg:          form.PesoKg !== '' && form.PesoKg != null ? parseFloat(form.PesoKg) : null,
        PrecioPisoUSD:   form.PrecioPisoUSD  !== '' && form.PrecioPisoUSD  != null ? parseFloat(form.PrecioPisoUSD)  : null,
        PrecioTechoUSD:  form.PrecioTechoUSD !== '' && form.PrecioTechoUSD != null ? parseFloat(form.PrecioTechoUSD) : null,
        // El precio de suministro solo lo manda la Matriz, y solo si lo cambió
        ...(puedeFijarSuministro && String(form.PrecioSuministroUSD) !== String(data?.PrecioSuministroUSD ?? '') ? { PrecioSuministroUSD: form.PrecioSuministroUSD === '' ? null : Number(form.PrecioSuministroUSD) } : {}),
        UnidadesPorCaja: form.UnidadMedida === 'Caja' && form.UnidadesPorCaja !== ''
                           ? parseInt(form.UnidadesPorCaja) : null,
      };
      let idProducto = data?.idProducto;
      if (idProducto) {
        await api.put(`/inventario/productos/${idProducto}`, body);
        toast.success('Producto actualizado', form.Nombre);
      } else {
        const res = await api.post('/inventario/productos', body);
        idProducto = res.data?.idProducto;
        toast.success('Producto creado', form.Nombre);
        // Existencia inicial en la tienda: una entrada de inventario en el mismo paso
        const inicial = parseFloat(StockInicial);
        if (idProducto && idPuntoVenta && inicial > 0) {
          try {
            await api.post('/inventario/movimientos', {
              idPuntoVenta, idProducto, TipoMovimiento: 'ENTRADA', Cantidad: inicial, Motivo: 'Inventario inicial',
            });
          } catch {
            toast.error('Producto creado, pero no se pudo cargar la existencia inicial. Cárgala en la pestaña Stock.');
          }
        }
      }

      // Subir la foto si se seleccionó una nueva
      if (imagenFile && idProducto) {
        const fd = new FormData();
        fd.append('file', imagenFile);
        try {
          await api.post(`/inventario/productos/${idProducto}/imagen`, fd, {
            headers: { 'Content-Type': 'multipart/form-data' },
          });
        } catch {
          toast.error('Producto guardado, pero la imagen no se pudo subir');
        }
      }
      onSaved();
    } catch (err) {
      setErrors({ general: err.response?.data?.error || 'Error al guardar' });
    } finally {
      setSaving(false);
    }
  };

  const f = (k, v) => setForm(prev => ({ ...prev, [k]: v }));

  return (
    <Modal title={data?.idProducto ? 'Editar Producto' : 'Nuevo Producto'} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {errors.general && (
          <div className="bg-red-50 border border-red-200 text-red-600 text-sm rounded-xl px-4 py-3">
            {errors.general}
          </div>
        )}
        {nuevoDeTienda && (
          <div className="bg-blue-50 border border-blue-100 text-blue-800 text-sm rounded-xl px-4 py-3">
            Este producto será <b>solo de tu tienda</b>: no lo ven las demás tiendas de la red.
          </div>
        )}

        {/* Foto del producto — es lo que ven los clientes en la app */}
        <div className="flex items-center gap-4">
          <label className="relative w-24 h-24 rounded-2xl border-2 border-dashed border-gray-300 hover:border-[#0A1E3F] cursor-pointer overflow-hidden flex items-center justify-center bg-gray-50 transition shrink-0">
            {preview ? (
              <img src={preview} alt="" className="w-full h-full object-cover" />
            ) : (
              <span className="text-3xl text-gray-300">📷</span>
            )}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={e => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 5 * 1024 * 1024) {
                  setErrors(p => ({ ...p, general: 'La imagen no debe superar 5MB' }));
                  return;
                }
                setImagenFile(file);
                setPreview(URL.createObjectURL(file));
              }}
            />
          </label>
          <div className="text-xs text-gray-400">
            <p className="font-semibold text-gray-600 text-sm mb-0.5">Foto del producto</p>
            <p>JPG, PNG o WebP · máx 5MB.</p>
            <p>Se muestra en la app de clientes — una buena foto vende más.</p>
          </div>
        </div>

        <SelectField label="Categoría *" value={form.idCategoria} error={errors.idCategoria}
          onChange={e => f('idCategoria', e.target.value)}>
          <option value="">Selecciona...</option>
          {categorias.map(c => <option key={c.idCategoria} value={c.idCategoria}>{c.Nombre}</option>)}
        </SelectField>

        <InputField label="Nombre *" value={form.Nombre} error={errors.Nombre}
          onChange={e => { f('Nombre', e.target.value); setErrors(p => ({ ...p, Nombre: '' })); }} />

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <InputField label="SKU" value={form.SKU}
            onChange={e => f('SKU', e.target.value)} placeholder="Ej: PROD-001" />
          <InputField label="Código de Barras" value={form.CodigoBarras}
            onChange={e => f('CodigoBarras', e.target.value)} />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <SelectField label="Unidad de Medida *" value={form.UnidadMedida}
            onChange={e => f('UnidadMedida', e.target.value)}>
            {UNIDADES.map(u => <option key={u.value} value={u.value}>{u.label}</option>)}
          </SelectField>
          <InputField label="Stock Mínimo (alerta)" type="number" step="0.01"
            value={form.StockMinimo} onChange={e => f('StockMinimo', e.target.value)} />
        </div>

        <div>
          <InputField label="Peso por unidad (kg)" type="number" min="0" step="0.001"
            value={form.PesoKg} placeholder="Ej: 1.5"
            onChange={e => f('PesoKg', e.target.value)} />
          <p className="text-xs text-gray-400 mt-1">Para el reabasto: se usa para saber en qué vehículo cabe el pedido del repartidor. Opcional.</p>
        </div>

        {form.UnidadMedida === 'Caja' && (
          <div className="bg-blue-50 border border-blue-100 rounded-xl px-4 py-3">
            <InputField
              label="¿Cuántas unidades tiene cada caja? *"
              type="number" min="1" step="1"
              value={form.UnidadesPorCaja}
              placeholder="Ej: 24"
              onChange={e => f('UnidadesPorCaja', e.target.value)}
            />
            <p className="text-xs text-blue-400 mt-1">
              Esto permite calcular el equivalente en piezas al registrar movimientos.
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <InputField label="Precio Venta USD *" type="number" step="0.0001"
            value={form.PrecioUSD} error={errors.PrecioUSD}
            onChange={e => { f('PrecioUSD', e.target.value); setErrors(p => ({ ...p, PrecioUSD: '' })); }}
            placeholder="0.00" />
          <InputField label="Costo proveedor USD" type="number" step="0.0001"
            value={form.CostoUSD} onChange={e => f('CostoUSD', e.target.value)}
            placeholder="0.00 (opcional)" />
        </div>

        {/* Rango de precio (Plan PLUS): el precio de venta debería quedar entre piso y techo */}
        <div>
          <div className="grid grid-cols-2 gap-3">
            <InputField label="Precio piso USD" type="number" min="0" step="0.0001"
              value={form.PrecioPisoUSD} placeholder="Opcional" onChange={e => f('PrecioPisoUSD', e.target.value)} />
            <InputField label="Precio techo USD" type="number" min="0" step="0.0001"
              value={form.PrecioTechoUSD} placeholder="Opcional" onChange={e => f('PrecioTechoUSD', e.target.value)} />
          </div>
          {form.PrecioUSD !== '' && ((form.PrecioPisoUSD !== '' && Number(form.PrecioUSD) < Number(form.PrecioPisoUSD))
            || (form.PrecioTechoUSD !== '' && Number(form.PrecioUSD) > Number(form.PrecioTechoUSD))) ? (
            <p className="text-xs text-orange-600 mt-1">El precio de venta queda fuera del rango piso–techo.</p>
          ) : (
            <p className="text-xs text-gray-400 mt-1">El mínimo y el máximo al que se debería vender. Se usa en el Plan PLUS de Reportes.</p>
          )}
        </div>

        {puedeFijarSuministro && (
          <InputField label="Precio Matriz → Tienda USD" type="number" min="0" step="0.0001"
            value={form.PrecioSuministroUSD} onChange={e => f('PrecioSuministroUSD', e.target.value)}
            placeholder="Vacío: costo + margen configurado" />
        )}
        {!data?.idProducto && idPuntoVenta && (
          <div>
            <InputField label="Existencia inicial en tu tienda" type="number" min="0" step="0.01"
              value={form.StockInicial} placeholder="Ej: 24"
              onChange={e => f('StockInicial', e.target.value)} />
            <p className="text-xs text-gray-400 mt-1">Cuántas unidades tienes hoy. Después se ajusta en la pestaña Stock.</p>
          </div>
        )}
        <label className="block">
          <span className="block text-xs font-semibold text-gray-600 mb-1">IVA (incluido en el precio de venta)</span>
          <select value={form.AlicuotaIVA} onChange={e => f('AlicuotaIVA', e.target.value)}
            className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-vida-blue">
            <option value="GENERAL">Alícuota general</option>
            <option value="REDUCIDA">Alícuota reducida</option>
            <option value="EXENTO">Exento</option>
          </select>
        </label>
        {/* Producto PLUS — alta rentabilidad */}
        <button type="button" onClick={() => f('EsProductoPlus', !form.EsProductoPlus)}
          className={`w-full flex items-center justify-between rounded-xl px-4 py-3 border transition text-left
            ${form.EsProductoPlus ? 'border-amber-300 bg-amber-50' : 'border-gray-200 bg-white hover:bg-gray-50'}`}>
          <div className="flex items-center gap-2">
            <span className={`text-xs font-black px-2 py-0.5 rounded-lg ${form.EsProductoPlus ? 'bg-amber-400 text-white' : 'bg-gray-200 text-gray-500'}`}>PLUS</span>
            <div>
              <p className="text-sm font-bold text-gray-800">Producto Plus</p>
              <p className="text-xs text-gray-400">Alta rentabilidad — badge dorado en la app y el panel</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {form.PrecioUSD !== '' && form.CostoUSD !== '' && Number(form.PrecioUSD) > 0 && (
              <span className="text-xs font-bold text-amber-600">
                Margen {(((Number(form.PrecioUSD) - Number(form.CostoUSD)) / Number(form.PrecioUSD)) * 100).toFixed(0)}%
              </span>
            )}
            <span className={`w-10 h-6 rounded-full flex items-center px-0.5 transition ${form.EsProductoPlus ? 'bg-amber-400 justify-end' : 'bg-gray-300 justify-start'}`}>
              <span className="w-5 h-5 bg-white rounded-full shadow" />
            </span>
          </div>
        </button>

        <InputField label="Descripción" value={form.Descripcion}
          onChange={e => f('Descripcion', e.target.value)} />
        <InputField label="Notas" value={form.Notas}
          onChange={e => f('Notas', e.target.value)} />

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose}
            className="flex-1 border border-gray-200 rounded-xl py-2 text-sm font-bold text-gray-600 hover:bg-gray-50 transition">
            Cancelar
          </button>
          <button type="submit" disabled={saving}
            className="flex-1 rounded-xl py-2 text-sm font-bold text-white transition"
            style={{ background: 'linear-gradient(135deg, #54C4E0, #5BBE6A)' }}>
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// MODAL — MOVIMIENTO
// ══════════════════════════════════════════════════════════════════════════
function ModalMovimiento({ producto, puntoVentaInicial, onClose, onSaved }) {
  const toast = useToast();

  const [sucursales,    setSucursales]    = useState([]);
  const [loadingSucs,   setLoadingSucs]   = useState(true);
  const [stockActual,   setStockActual]   = useState(null);  // stock en la sucursal elegida
  const [loadingStock,  setLoadingStock]  = useState(false);

  const [form, setForm] = useState({
    idPuntoVenta:   puntoVentaInicial || '',
    TipoMovimiento: 'ENTRADA',
    Cantidad:       '',
    Motivo:         '',
    Referencia:     '',
  });
  const [saving, setSaving] = useState(false);
  const [error,  setError]  = useState('');

  // Cargar lista de sucursales al abrir
  useEffect(() => {
    api.get('/sucursales/puntos-venta')
      .then(r => {
        setSucursales(r.data.filter(s => s.StatusPuntoVenta === 'ACTIVO'));
        // Si no viene puntoVentaInicial y hay sucursales, pre-seleccionar la primera
        if (!puntoVentaInicial && r.data.length > 0) {
          setForm(f => ({ ...f, idPuntoVenta: r.data[0].idPuntoVenta }));
        }
      })
      .finally(() => setLoadingSucs(false));
  }, []);

  // Cada vez que cambia la sucursal seleccionada, obtener el stock de ese producto ahí
  useEffect(() => {
    if (!form.idPuntoVenta) { setStockActual(null); return; }
    setLoadingStock(true);
    api.get('/inventario/stock', {
      params: { idPuntoVenta: form.idPuntoVenta },
    })
      .then(r => {
        const fila = r.data.find(p => p.idProducto === producto.idProducto);
        setStockActual(fila ? fila.Cantidad : 0);
      })
      .catch(() => setStockActual(null))
      .finally(() => setLoadingStock(false));
  }, [form.idPuntoVenta, producto.idProducto]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.idPuntoVenta) { setError('Selecciona una sucursal'); return; }
    if (!form.Cantidad || parseFloat(form.Cantidad) <= 0) {
      setError('La cantidad debe ser mayor a 0'); return;
    }
    setSaving(true);
    try {
      await api.post('/inventario/movimientos', {
        idPuntoVenta:   form.idPuntoVenta,
        idProducto:     producto.idProducto,
        TipoMovimiento: form.TipoMovimiento,
        Cantidad:       parseFloat(form.Cantidad),
        Motivo:         form.Motivo   || null,
        Referencia:     form.Referencia || null,
      });
      const labels = { ENTRADA: 'Entrada registrada', SALIDA: 'Salida registrada', AJUSTE: 'Stock ajustado' };
      toast.success(labels[form.TipoMovimiento], producto.Nombre);
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Error al registrar movimiento');
    } finally {
      setSaving(false);
    }
  };

  const tipoConfig = {
    ENTRADA: { label: 'Entrada',  bg: 'border-green-400 bg-green-50 text-green-700' },
    SALIDA:  { label: 'Salida',   bg: 'border-red-400 bg-red-50 text-red-600'       },
    AJUSTE:  { label: 'Ajuste',   bg: 'border-blue-400 bg-blue-50 text-blue-700'    },
  };
  const inactivo = 'border-gray-200 text-gray-500 hover:bg-gray-50';

  const sucursalElegida = sucursales.find(s => String(s.idPuntoVenta) === String(form.idPuntoVenta));

  return (
    <Modal title="Registrar Movimiento" onClose={onClose}>
      {/* Producto */}
      <div className="bg-gray-50 rounded-xl p-3 mb-4 flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: 'linear-gradient(135deg, #0A1E3F22, #5BBE6A22)' }}>
          <Package size={16} className="text-vida-blue" />
        </div>
        <div>
          <p className="font-bold text-gray-800 text-sm leading-tight">{producto.Nombre}</p>
          {producto.SKU && <p className="text-xs text-gray-400">SKU: {producto.SKU}</p>}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">

        {/* Selector de sucursal */}
        <div>
          <label className="block text-xs font-bold text-gray-600 mb-1">Sucursal *</label>
          {loadingSucs ? (
            <div className="border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-400">
              Cargando sucursales...
            </div>
          ) : sucursales.length === 0 ? (
            <div className="border border-red-200 bg-red-50 rounded-xl px-3 py-2 text-sm text-red-500">
              No hay sucursales activas
            </div>
          ) : (
            <select
              value={form.idPuntoVenta}
              onChange={e => { setForm(f => ({ ...f, idPuntoVenta: e.target.value })); setError(''); }}
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-vida-blue bg-white">
              <option value="">— Selecciona sucursal —</option>
              {sucursales.map(s => (
                <option key={s.idPuntoVenta} value={s.idPuntoVenta}>
                  {s.NomComercial || s.Nombre}
                </option>
              ))}
            </select>
          )}

          {/* Stock actual en esa sucursal */}
          {sucursalElegida && (
            <div className="mt-2 flex items-center gap-2 text-xs">
              <span className="text-gray-400">Stock actual en</span>
              <span className="font-bold text-gray-700">{sucursalElegida.NomComercial || sucursalElegida.Nombre}:</span>
              {loadingStock ? (
                <span className="text-gray-400">cargando...</span>
              ) : (
                <span className={`font-black ${stockActual <= 0 ? 'text-red-500' : 'text-green-600'}`}>
                  {stockActual ?? 0} {producto.UnidadMedida}
                </span>
              )}
            </div>
          )}
        </div>

        {/* Tipo de movimiento */}
        <div>
          <label className="block text-xs font-bold text-gray-600 mb-2">Tipo de Movimiento</label>
          <div className="grid grid-cols-3 gap-2">
            {['ENTRADA', 'SALIDA', 'AJUSTE'].map(tipo => (
              <button key={tipo} type="button"
                onClick={() => { setForm(f => ({ ...f, TipoMovimiento: tipo })); setError(''); }}
                className={`py-2 rounded-xl text-xs font-bold border transition
                  ${form.TipoMovimiento === tipo ? tipoConfig[tipo].bg : inactivo}`}>
                {tipoConfig[tipo].label}
              </button>
            ))}
          </div>
          <p className="text-xs text-gray-400 mt-1">
            {form.TipoMovimiento === 'ENTRADA' && 'Suma unidades al stock existente'}
            {form.TipoMovimiento === 'SALIDA'  && 'Resta unidades del stock existente'}
            {form.TipoMovimiento === 'AJUSTE'  && 'Reemplaza el stock con el valor que ingreses'}
          </p>
        </div>

        <InputField
          label={form.TipoMovimiento === 'AJUSTE' ? 'Nuevo stock total' : 'Cantidad'}
          type="number" step="0.01" min="0.01" value={form.Cantidad} error={error}
          onChange={e => { setForm(f => ({ ...f, Cantidad: e.target.value })); setError(''); }}
          placeholder="0" />

        <InputField label="Motivo"
          value={form.Motivo}
          onChange={e => setForm(f => ({ ...f, Motivo: e.target.value }))}
          placeholder="Ej: Compra a proveedor, merma, inventario físico..." />

        <InputField label="Referencia (folio / factura)"
          value={form.Referencia}
          onChange={e => setForm(f => ({ ...f, Referencia: e.target.value }))}
          placeholder="Opcional" />

        <div className="flex gap-3 pt-2">
          <button type="button" onClick={onClose}
            className="flex-1 border border-gray-200 rounded-xl py-2 text-sm font-bold text-gray-600 hover:bg-gray-50 transition">
            Cancelar
          </button>
          <button type="submit" disabled={saving || loadingSucs}
            className="flex-1 rounded-xl py-2 text-sm font-bold text-white transition disabled:opacity-50"
            style={{ background: 'linear-gradient(135deg, #54C4E0, #5BBE6A)' }}>
            {saving ? 'Guardando...' : 'Confirmar'}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// PESTAÑA — CATEGORÍAS
// ══════════════════════════════════════════════════════════════════════════
function TabCategorias({ puedeEscribir, usuario }) {
  const toast = useToast();
  // Solo VIDA define cómo se ve la categoría en la app (foto y color)
  const [opera, setOpera] = useState(false);
  useEffect(() => { api.get('/matriz').then(r => setOpera(!!r.data?.operaMatriz)).catch(() => {}); }, []);
  const esVida = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN_ESTADO'].includes(usuario?.TipoUsuario) || opera;
  const [categorias, setCategorias] = useState([]);
  const [loading, setLoading]       = useState(true);
  const [modal, setModal]           = useState(null); // null | { data? }

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get('/inventario/categorias');
      setCategorias(r.data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { cargar(); }, [cargar]);

  const toggleStatus = async (cat) => {
    const nuevoStatus = cat.Status === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO';
    await api.patch(`/inventario/categorias/${cat.idCategoria}/status`, { status: nuevoStatus });
    toast.success(
      nuevoStatus === 'ACTIVO' ? 'Categoría activada' : 'Categoría desactivada',
      cat.Nombre
    );
    cargar();
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-gray-500">{categorias.length} categorías</p>
        {puedeEscribir && (
          <button onClick={() => setModal({})}
            className="flex items-center gap-2 text-sm font-bold text-white px-4 py-2 rounded-xl transition"
            style={{ background: 'linear-gradient(135deg, #54C4E0, #5BBE6A)' }}>
            <Plus size={16} /> Nueva Categoría
          </button>
        )}
      </div>

      {loading ? (
        <div className="text-center py-12 text-gray-400">Cargando...</div>
      ) : categorias.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          <Tag size={40} className="mx-auto mb-3 opacity-30" />
          <p className="font-bold">Sin categorías aún</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {categorias.map(cat => (
            <div key={cat.idCategoria}
              className="bg-white border border-gray-100 rounded-2xl p-4 flex items-center gap-3 shadow-sm">
              {cat.ImagenCategoria ? (
                <img src={`${API_ORIGIN}${cat.ImagenCategoria}`} alt=""
                  className="w-10 h-10 rounded-xl object-cover flex-shrink-0 border-2"
                  style={{ borderColor: cat.ColorCategoria || '#5BBE6A' }} />
              ) : (
                <div className="w-10 h-10 rounded-xl flex items-center justify-center text-white flex-shrink-0"
                  style={{ background: cat.ColorCategoria || 'linear-gradient(135deg, #54C4E0, #5BBE6A)' }}>
                  <DynamicIcon name={cat.Icono} size={18} />
                </div>
              )}
              <div className="flex-1 min-w-0">
                <p className="font-bold text-gray-800 text-sm truncate">{cat.Nombre}</p>
                {cat.Descripcion && <p className="text-xs text-gray-400 truncate">{cat.Descripcion}</p>}
              </div>
              {puedeEscribir && (
                <div className="flex gap-1">
                  <button onClick={() => setModal({ data: cat })}
                    className="p-1.5 text-gray-400 hover:text-vida-blue hover:bg-blue-50 rounded-lg transition">
                    <Pencil size={14} />
                  </button>
                  <button onClick={() => toggleStatus(cat)}
                    className={`p-1.5 rounded-lg transition ${cat.Status === 'ACTIVO'
                      ? 'text-gray-400 hover:text-red-500 hover:bg-red-50'
                      : 'text-green-500 hover:bg-green-50'}`}>
                    {cat.Status === 'ACTIVO' ? <PowerOff size={14} /> : <CheckCircle size={14} />}
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {modal !== null && (
        <ModalCategoria
          data={modal.data}
          esVida={esVida}
          onClose={() => setModal(null)}
          onSaved={() => { setModal(null); cargar(); }}
        />
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// PESTAÑA — PRODUCTOS
// ══════════════════════════════════════════════════════════════════════════
function TabProductos({ puedeEscribir, usuario }) {
  const toast = useToast();
  const [origen,      setOrigen]      = useState('');   // '' todos | '1' solo los propios de la tienda
  const [puedeFijarSuministro, setPuedeFijarSuministro] = useState(false);
  const [productos,   setProductos]   = useState([]);
  const [categorias,  setCategorias]  = useState([]);
  const [total,       setTotal]       = useState(0);
  const [page,        setPage]        = useState(1);
  const [pages,       setPages]       = useState(1);
  const [search,      setSearch]      = useState('');
  const [catFiltro,   setCatFiltro]   = useState('');
  const [loading,     setLoading]     = useState(true);
  const [modal,       setModal]       = useState(null);
  const [layout,      setLayout]      = useState(false);
  const [orden,       setOrden]       = useState({ col: 'Nombre', dir: 'asc' });
  const [porPagina,   setPorPagina]   = usePreferencia('vida_inventario_filas', 25);

  const cargarCats = useCallback(async () => {
    const r = await api.get('/inventario/categorias');
    setCategorias(r.data);
  }, []);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const params = { page, limit: porPagina, search, idCategoria: catFiltro, propios: origen, orden: orden.col, dir: orden.dir };
      const r = await api.get('/inventario/productos', { params });
      setProductos(r.data.data);
      setPuedeFijarSuministro(!!r.data.puedeFijarSuministro);
      setTotal(r.data.total);
      setPages(r.data.pages);
    } finally {
      setLoading(false);
    }
  }, [page, search, catFiltro, origen, porPagina, orden]);

  useEffect(() => { cargarCats(); }, [cargarCats]);
  useEffect(() => { setPage(1); }, [search, catFiltro, origen, porPagina, orden]);
  useEffect(() => { cargar(); }, [cargar]);

  const toggleStatus = async (prod) => {
    const nuevoStatus = prod.Status === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO';
    try {
      await api.patch(`/inventario/productos/${prod.idProducto}/status`, { status: nuevoStatus });
    } catch (e) {
      toast.error(e.response?.data?.error || 'No se pudo cambiar el producto');
      return;
    }
    toast.success(
      nuevoStatus === 'ACTIVO' ? 'Producto activado' : 'Producto desactivado',
      prod.Nombre
    );
    cargar();
  };

  return (
    <div>
      {/* Filtros */}
      <div className="flex flex-wrap gap-3 mb-4">
        <div className="relative flex-1 min-w-48">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por nombre, SKU o código..."
            className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-vida-blue" />
        </div>
        <select value={catFiltro} onChange={e => setCatFiltro(e.target.value)}
          className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-vida-blue bg-white">
          <option value="">Todas las categorías</option>
          {categorias.map(c => <option key={c.idCategoria} value={c.idCategoria}>{c.Nombre}</option>)}
        </select>
        <select value={origen} onChange={e => setOrigen(e.target.value)} aria-label="Origen de los productos"
          className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-vida-blue bg-white">
          <option value="">Catálogo VIDA y propios</option>
          <option value="1">{puedeFijarSuministro ? 'Solo propios de las tiendas' : 'Solo mis productos'}</option>
        </select>
        {puedeEscribir && (
          <button onClick={() => setLayout(true)}
            className="flex items-center gap-2 text-sm font-bold text-vida-blue border-2 border-vida-blue px-4 py-2 rounded-xl transition hover:bg-vida-blue/5">
            <FileSpreadsheet size={16} /> Carga por layout
          </button>
        )}
        {puedeEscribir && (
          <button onClick={() => setModal({})}
            className="flex items-center gap-2 text-sm font-bold text-white px-4 py-2 rounded-xl transition"
            style={{ background: 'linear-gradient(135deg, #54C4E0, #5BBE6A)' }}>
            <Plus size={16} /> Nuevo Producto
          </button>
        )}
      </div>

      <TablaDatos
        etiqueta="Productos"
        columnas={[
          { id: 'Nombre', titulo: 'Producto', ordenable: true, render: p => (
            <div className="flex items-center gap-3 min-w-[14rem]">
              {p.ImagenProducto ? (
                <img src={`${API_ORIGIN}${p.ImagenProducto}`} alt=""
                  className="w-10 h-10 rounded-lg object-cover shrink-0 border border-gray-100" />
              ) : (
                <div className="w-10 h-10 rounded-lg bg-gray-100 flex items-center justify-center text-gray-300 shrink-0 text-lg">📷</div>
              )}
              <div className="min-w-0">
                <p className="font-bold text-gray-800 flex items-center gap-1.5">
                  {p.Nombre}
                  {p.EsProductoPlus ? <span className="text-[10px] font-black px-1.5 py-0.5 rounded-md bg-amber-400 text-white">PLUS</span> : null}
                  {p.Propio
                    ? <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-blue-100 text-blue-700">{puedeFijarSuministro ? 'De una tienda' : 'Propio'}</span>
                    : null}
                </p>
                {p.Descripcion && <p className="text-xs text-gray-400 truncate max-w-48">{p.Descripcion}</p>}
              </div>
            </div>) },
          { id: 'SKU', titulo: 'SKU', ordenable: true, render: p => <span className="text-gray-500 font-mono text-xs">{p.SKU || '—'}</span> },
          { id: 'NombreCategoria', titulo: 'Categoría', ordenable: true, render: p => <Badge color="blue">{p.NombreCategoria || '—'}</Badge> },
          { id: 'UnidadMedida', titulo: 'Unidad', ordenable: true, render: p => <span className="text-gray-500">{p.UnidadMedida}</span> },
          { id: 'StockDisponible', titulo: 'Stock', ordenable: true, alinear: 'right', render: p => (
            <span className="tabular-nums text-gray-700">{parseFloat(p.StockDisponible ?? 0).toLocaleString()}</span>) },
          { id: 'PrecioUSD', titulo: 'Precio USD', ordenable: true, alinear: 'right', render: p => (
            <span className="font-bold text-gray-800 tabular-nums">${parseFloat(p.PrecioUSD).toFixed(2)}</span>) },
          { id: 'Status', titulo: 'Status', ordenable: true, alinear: 'center', render: p => (
            <Badge color={p.Status === 'ACTIVO' ? 'green' : 'red'}>{p.Status}</Badge>) },
          ...(puedeEscribir ? [{ id: 'acciones', titulo: '', render: p => !p.Editable ? (
            <span className="block text-right text-[11px] text-gray-400 whitespace-nowrap" title="Producto del catálogo de VIDA: solo VIDA lo cambia">Catálogo VIDA</span>
          ) : (
            <div className="flex gap-1 justify-end">
              <button onClick={() => setModal({ data: p })} title="Editar"
                className="p-1.5 text-gray-400 hover:text-vida-blue hover:bg-blue-50 rounded-lg transition">
                <Pencil size={14} />
              </button>
              <button onClick={() => toggleStatus(p)} title={p.Status === 'ACTIVO' ? 'Desactivar' : 'Activar'}
                className={`p-1.5 rounded-lg transition ${p.Status === 'ACTIVO'
                  ? 'text-gray-400 hover:text-red-500 hover:bg-red-50'
                  : 'text-green-500 hover:bg-green-50'}`}>
                {p.Status === 'ACTIVO' ? <PowerOff size={14} /> : <CheckCircle size={14} />}
              </button>
            </div>) }] : []),
        ]}
        filas={productos}
        clave={p => p.idProducto}
        cargando={loading}
        orden={orden}
        onOrden={(col, dir) => setOrden({ col, dir })}
        paginacion={{ page, total, porPagina, onPage: setPage, onPorPagina: setPorPagina }}
        vacio={
          <div className="text-center py-12 text-gray-400">
            <Package size={40} className="mx-auto mb-3 opacity-30" />
            <p className="font-bold">Sin productos</p>
          </div>
        }
      />

      {modal !== null && (
        <ModalProducto
          data={modal.data}
          categorias={categorias}
          puedeFijarSuministro={puedeFijarSuministro}
          idPuntoVenta={usuario?.idPuntoVenta ?? null}
          onClose={() => setModal(null)}
          onSaved={() => { setModal(null); cargar(); }}
        />
      )}

      {layout && (
        <CargaLayout
          esVida={puedeFijarSuministro || ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN_ESTADO'].includes(usuario?.TipoUsuario)}
          idPuntoVentaUsuario={usuario?.idPuntoVenta ?? null}
          onClose={() => setLayout(false)}
          onCargado={() => { cargar(); cargarCats(); }}
        />
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// PESTAÑA — STOCK / MOVIMIENTOS
// ══════════════════════════════════════════════════════════════════════════
function TabStock({ puedeEscribir, usuario }) {
  const [stock,         setStock]         = useState([]);
  const [puntoVenta,    setPuntoVenta]     = useState(usuario?.idPuntoVenta || '');
  const [puntosVenta,   setPuntosVenta]    = useState([]);
  const [soloStockBajo, setSoloStockBajo] = useState(false);
  const [search,        setSearch]        = useState('');
  const [loading,       setLoading]       = useState(false);
  const [modal,         setModal]         = useState(null); // { producto }
  const [orden,         setOrden]         = useState({ col: 'Nombre', dir: 'asc' });
  const [page,          setPage]          = useState(1);
  const [porPagina,     setPorPagina]     = usePreferencia('vida_stock_filas', 25);

  // Cargar puntos de venta
  useEffect(() => {
    api.get('/sucursales/puntos-venta').then(r => {
      setPuntosVenta(r.data);
      if (!puntoVenta && r.data.length > 0) setPuntoVenta(r.data[0].idPuntoVenta);
    }).catch(() => {
      // Si no existe el endpoint aún, usar el del usuario
    });
  }, []);

  const cargar = useCallback(async () => {
    if (!puntoVenta) return;
    setLoading(true);
    try {
      const r = await api.get('/inventario/stock', {
        params: { idPuntoVenta: puntoVenta, soloStockBajo },
      });
      setStock(r.data);
    } finally {
      setLoading(false);
    }
  }, [puntoVenta, soloStockBajo]);

  useEffect(() => { cargar(); }, [cargar]);

  const stockFiltrado = stock.filter(p =>
    p.Nombre.toLowerCase().includes(search.toLowerCase()) ||
    (p.SKU || '').toLowerCase().includes(search.toLowerCase())
  );

  const stockBajoCount = stock.filter(p => p.StockBajo).length;
  const stockOrdenado  = ordenarLocal(stockFiltrado, orden);
  const stockPagina    = stockOrdenado.slice((page - 1) * porPagina, page * porPagina);
  useEffect(() => { setPage(1); }, [search, soloStockBajo, puntoVenta, porPagina, orden]);

  return (
    <div>
      {/* Controles */}
      <div className="flex flex-wrap gap-3 mb-4">
        {puntosVenta.length > 0 && (
          <select value={puntoVenta} onChange={e => setPuntoVenta(e.target.value)}
            className="border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-vida-blue bg-white">
            {puntosVenta.map(pv => (
              <option key={pv.idPuntoVenta} value={pv.idPuntoVenta}>{pv.NomComercial}</option>
            ))}
          </select>
        )}
        <div className="relative flex-1 min-w-48">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Buscar producto..."
            className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-vida-blue" />
        </div>
        <button onClick={() => setSoloStockBajo(v => !v)}
          className={`flex items-center gap-2 text-sm font-bold px-4 py-2 rounded-xl border transition
            ${soloStockBajo ? 'bg-yellow-50 border-yellow-400 text-yellow-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}>
          <AlertTriangle size={15} />
          Stock bajo {stockBajoCount > 0 && <span className="bg-yellow-400 text-white text-xs rounded-full w-5 h-5 flex items-center justify-center">{stockBajoCount}</span>}
        </button>
      </div>

      {!puntoVenta ? (
        <div className="text-center py-12 text-gray-400">
          <SlidersHorizontal size={40} className="mx-auto mb-3 opacity-30" />
          <p className="font-bold">Selecciona una tienda</p>
        </div>
      ) : (
        <TablaDatos
          etiqueta="Stock por tienda"
          columnas={[
            { id: 'Nombre', titulo: 'Producto', ordenable: true, render: p => (
              <div className="flex items-center gap-2 min-w-[12rem]">
                {p.StockBajo && <AlertTriangle size={14} className="text-yellow-500 flex-shrink-0" aria-label="Stock bajo" />}
                <div>
                  <p className="font-bold text-gray-800">{p.Nombre}</p>
                  {p.SKU && <p className="text-xs text-gray-400 font-mono">{p.SKU}</p>}
                </div>
              </div>) },
            { id: 'NombreCategoria', titulo: 'Categoría', ordenable: true, render: p => <Badge color="blue">{p.NombreCategoria || '—'}</Badge> },
            { id: 'Cantidad', titulo: 'Stock', ordenable: true, alinear: 'center', render: p => (
              <span className="whitespace-nowrap">
                <span className={`font-black text-base ${p.StockBajo ? 'text-yellow-600' : 'text-gray-800'}`}>
                  {parseFloat(p.Cantidad).toLocaleString()}
                </span>
                <span className="text-xs text-gray-400 ml-1">{p.UnidadMedida}</span>
              </span>) },
            { id: 'StockMinimo', titulo: 'Mínimo', ordenable: true, alinear: 'center', render: p => (
              <span className="text-xs text-gray-400 whitespace-nowrap">{parseFloat(p.StockMinimo).toLocaleString()} {p.UnidadMedida}</span>) },
            { id: 'PrecioUSD', titulo: 'Precio USD', ordenable: true, alinear: 'right', render: p => (
              <span className="font-bold text-gray-800 tabular-nums">${parseFloat(p.PrecioUSD).toFixed(2)}</span>) },
            ...(puedeEscribir ? [{ id: 'acciones', titulo: '', render: p => (
              <div className="flex gap-1 justify-end">
                <button onClick={() => setModal({ producto: p, tipo: 'ENTRADA' })}
                  className="p-1.5 text-green-500 hover:bg-green-50 rounded-lg transition" title="Entrada">
                  <ArrowDownCircle size={16} />
                </button>
                <button onClick={() => setModal({ producto: p, tipo: 'SALIDA' })}
                  className="p-1.5 text-red-400 hover:bg-red-50 rounded-lg transition" title="Salida">
                  <ArrowUpCircle size={16} />
                </button>
                <button onClick={() => setModal({ producto: p, tipo: 'AJUSTE' })}
                  className="p-1.5 text-blue-400 hover:bg-blue-50 rounded-lg transition" title="Ajuste">
                  <SlidersHorizontal size={16} />
                </button>
              </div>) }] : []),
          ]}
          filas={stockPagina}
          clave={p => p.idProducto}
          cargando={loading}
          orden={orden}
          onOrden={(col, dir) => setOrden({ col, dir })}
          paginacion={{ page, total: stockOrdenado.length, porPagina, onPage: setPage, onPorPagina: setPorPagina }}
          vacio={
            <div className="text-center py-12 text-gray-400">
              <Package size={40} className="mx-auto mb-3 opacity-30" />
              <p className="font-bold">Sin productos</p>
            </div>
          }
        />
      )}

      {modal && (
        <ModalMovimiento
          producto={modal.producto}
          puntoVentaInicial={puntoVenta}
          onClose={() => setModal(null)}
          onSaved={() => { setModal(null); cargar(); }}
        />
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// PÁGINA PRINCIPAL
// ══════════════════════════════════════════════════════════════════════════
const TABS = [
  { key: 'productos',   label: 'Productos',   icon: Package },
  { key: 'categorias',  label: 'Categorías',  icon: Tag },
  { key: 'stock',       label: 'Stock',       icon: LayoutGrid },
];

export default function Inventario() {
  const { usuario } = useAuthStore();
  const [tab, setTab] = useState('productos');

  const puedeEscribir = ROLES_ESCRITURA.includes(usuario?.TipoUsuario);

  return (
    <div className="flex-1 p-6 bg-gray-50 min-h-screen">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-black text-gray-800">Inventario</h1>
        <p className="text-sm text-gray-400 mt-1">Gestión de productos, categorías y stock por sucursal</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-white border border-gray-100 rounded-2xl p-1 mb-6 w-fit max-w-full overflow-x-auto shadow-sm">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition whitespace-nowrap shrink-0
              ${tab === key
                ? 'text-white shadow-sm'
                : 'text-gray-500 hover:text-gray-700 hover:bg-gray-50'}`}
            style={tab === key ? { background: 'linear-gradient(135deg, #54C4E0, #5BBE6A)' } : {}}>
            <Icon size={15} />
            {label}
          </button>
        ))}
      </div>

      {/* Contenido */}
      {tab === 'productos'  && <TabProductos  puedeEscribir={puedeEscribir} usuario={usuario} />}
      {tab === 'categorias' && <TabCategorias puedeEscribir={puedeEscribir} usuario={usuario} />}
      {tab === 'stock'      && <TabStock      puedeEscribir={puedeEscribir} usuario={usuario} />}
    </div>
  );
}
