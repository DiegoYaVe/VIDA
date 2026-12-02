// src/pages/Proveedores.jsx
import { useState, useEffect, useCallback } from 'react';
import { useAuthStore } from '../store/authStore.js';
import api, { API_ORIGIN } from '../services/api.js';
import {
  Plus, Search, Edit2, Power, Package, ShoppingCart,
  X, Check, AlertCircle,
  Truck, ClipboardList, Eye, ArrowRight, FileText, Link2, FileSpreadsheet, ListChecks, Smartphone,
} from 'lucide-react';
import TablaDatos, { usePreferencia } from '../components/TablaDatos.jsx';
import ModalProveedorReabasto from '../components/ProveedorReabasto.jsx';
import ListaProveedor from '../components/ListaProveedor.jsx';
import ProductosPorAprobar from '../components/ProductosPorAprobar.jsx';
import ProveedorApp from '../components/ProveedorApp.jsx';

const ROLES_ESCRITURA = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN'];

// ── Helpers ────────────────────────────────────────────────────────────────
const STATUS_ORDEN_LABEL = {
  BORRADOR:           { label: 'Borrador',          color: 'bg-gray-100 text-gray-700' },
  ENVIADA:            { label: 'Enviada',            color: 'bg-blue-100 text-blue-700' },
  RECIBIDA_PARCIAL:   { label: 'Parcial',            color: 'bg-yellow-100 text-yellow-700' },
  RECIBIDA_COMPLETA:  { label: 'Completa',           color: 'bg-green-100 text-green-700' },
  CANCELADA:          { label: 'Cancelada',          color: 'bg-red-100 text-red-700' },
};

const TRANSICIONES = {
  BORRADOR:          ['ENVIADA', 'CANCELADA'],
  ENVIADA:           ['RECIBIDA_PARCIAL', 'RECIBIDA_COMPLETA', 'CANCELADA'],
  RECIBIDA_PARCIAL:  ['RECIBIDA_PARCIAL', 'RECIBIDA_COMPLETA', 'CANCELADA'],
  RECIBIDA_COMPLETA: [],
  CANCELADA:         [],
};

function StatusBadge({ status }) {
  const cfg = STATUS_ORDEN_LABEL[status] || { label: status, color: 'bg-gray-100 text-gray-700' };
  return <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${cfg.color}`}>{cfg.label}</span>;
}

// ── Modal Proveedor ────────────────────────────────────────────────────────
function ModalProveedor({ proveedor, onClose, onSaved }) {
  const isEdit = !!proveedor?.idProveedor;
  const [form, setForm] = useState({
    Nombre:    proveedor?.Nombre    || '',
    RIF:       proveedor?.RIF       || '',
    Contacto:  proveedor?.Contacto  || '',
    Email:     proveedor?.Email     || '',
    Telefono:  proveedor?.Telefono  || '',
    Direccion: proveedor?.Direccion || '',
    Ciudad:    proveedor?.Ciudad    || '',
    Notas:     proveedor?.Notas     || '',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  const campo = (key) => ({
    value:    form[key],
    onChange: (e) => setForm(f => ({ ...f, [key]: e.target.value })),
  });

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.Nombre.trim()) { setError('El nombre es requerido'); return; }
    setLoading(true); setError('');
    try {
      if (isEdit) {
        await api.put(`/proveedores/${proveedor.idProveedor}`, form);
      } else {
        await api.post('/proveedores', form);
      }
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Error al guardar');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg">
        <div className="flex items-center justify-between p-5 border-b">
          <h3 className="font-bold text-gray-800">{isEdit ? 'Editar proveedor' : 'Nuevo proveedor'}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-3">
          {error && <p className="text-red-600 text-sm bg-red-50 px-3 py-2 rounded-lg">{error}</p>}

          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Nombre / Razón social *</label>
              <input {...campo('Nombre')} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" required />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">RIF / RFC</label>
              <input {...campo('RIF')} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Ciudad</label>
              <input {...campo('Ciudad')} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Persona de contacto</label>
              <input {...campo('Contacto')} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Teléfono</label>
              <input {...campo('Telefono')} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Email</label>
              <input {...campo('Email')} type="email" className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Dirección</label>
              <input {...campo('Direccion')} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Notas</label>
              <textarea {...campo('Notas')} rows={2} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm resize-none" />
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            <button type="button" onClick={onClose}
              className="flex-1 border border-gray-200 text-gray-600 rounded-xl py-2.5 text-sm hover:bg-gray-50">
              Cancelar
            </button>
            <button type="submit" disabled={loading}
              className="flex-1 bg-vida-blue text-white rounded-xl py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-50">
              {loading ? 'Guardando...' : (isEdit ? 'Actualizar' : 'Crear proveedor')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Modal Productos del proveedor ──────────────────────────────────────────
function ModalProductosProveedor({ proveedor, onClose }) {
  const [productos, setProductos]     = useState([]);
  const [catalogo, setCatalogo]       = useState([]);
  const [loading, setLoading]         = useState(true);
  const [showAdd, setShowAdd]         = useState(false);
  const [selected, setSelected]       = useState('');
  const [precioCosto, setPrecioCosto] = useState('');
  const [codigoProv, setCodigoProv]   = useState('');
  const [error, setError]             = useState('');

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const [provProd, cats] = await Promise.all([
        api.get(`/proveedores/${proveedor.idProveedor}/productos`),
        api.get('/inventario/productos?limit=200&page=1'),
      ]);
      setProductos(provProd.data);
      const ligados = new Set(provProd.data.map(p => p.idProducto));
      setCatalogo((cats.data.data || []).filter(p => !ligados.has(p.idProducto)));
    } finally {
      setLoading(false);
    }
  }, [proveedor.idProveedor]);

  useEffect(() => { cargar(); }, [cargar]);

  async function ligar() {
    if (!selected) return;
    setError('');
    try {
      await api.post(`/proveedores/${proveedor.idProveedor}/productos`, {
        idProducto:      parseInt(selected),
        PrecioCosto:     precioCosto ? parseFloat(precioCosto) : null,
        CodigoProveedor: codigoProv || null,
      });
      setShowAdd(false); setSelected(''); setPrecioCosto(''); setCodigoProv('');
      cargar();
    } catch (err) {
      setError(err.response?.data?.error || 'Error al ligar producto');
    }
  }

  async function desligar(idProducto) {
    if (!confirm('¿Desligar este producto del proveedor?')) return;
    await api.delete(`/proveedores/${proveedor.idProveedor}/productos/${idProducto}`);
    cargar();
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b">
          <div>
            <h3 className="font-bold text-gray-800">Productos — {proveedor.Nombre}</h3>
            <p className="text-xs text-gray-500 mt-0.5">Productos que surte y su precio de lista: es lo que paga la tienda a VIDA</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          <div className="flex justify-between items-center mb-4">
            <span className="text-sm text-gray-500">{productos.length} producto(s) ligado(s)</span>
            <button onClick={() => setShowAdd(v => !v)}
              className="flex items-center gap-1.5 bg-vida-blue text-white text-sm px-3 py-1.5 rounded-lg hover:opacity-90">
              <Plus size={14}/> Ligar producto
            </button>
          </div>

          {showAdd && (
            <div className="bg-gray-50 rounded-xl p-4 mb-4 space-y-3">
              {error && <p className="text-red-600 text-xs">{error}</p>}
              <select value={selected} onChange={e => setSelected(e.target.value)}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm">
                <option value="">Selecciona un producto...</option>
                {catalogo.map(p => (
                  <option key={p.idProducto} value={p.idProducto}>
                    {p.Nombre} — {p.SKU}
                  </option>
                ))}
              </select>
              <div className="flex gap-2">
                <input value={precioCosto} onChange={e => setPrecioCosto(e.target.value)}
                  placeholder="Precio de lista USD" type="number" step="0.01"
                  className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm" />
                <input value={codigoProv} onChange={e => setCodigoProv(e.target.value)}
                  placeholder="Código del proveedor"
                  className="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-sm" />
              </div>
              <button onClick={ligar}
                className="w-full bg-vida-green text-white rounded-lg py-2 text-sm font-semibold hover:opacity-90">
                Confirmar
              </button>
            </div>
          )}

          {loading ? (
            <p className="text-center text-gray-400 py-6 text-sm">Cargando...</p>
          ) : productos.length === 0 ? (
            <p className="text-center text-gray-400 py-6 text-sm">No hay productos ligados</p>
          ) : (
            <div className="space-y-2">
              {productos.map(p => (
                <div key={p.idProducto}
                  className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-gray-800">{p.Nombre}</p>
                    <p className="text-xs text-gray-500">SKU: {p.SKU} · {p.UnidadMedida}</p>
                    {p.CodigoProveedor && (
                      <p className="text-xs text-gray-400">Código prov: {p.CodigoProveedor}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    {p.PrecioCosto && (
                      <span className="text-sm font-semibold text-vida-blue">${p.PrecioCosto}</span>
                    )}
                    <button onClick={() => desligar(p.idProducto)}
                      className="text-red-400 hover:text-red-600 text-xs">
                      Quitar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Modal Cambiar Estado OC ────────────────────────────────────────────────
function ModalCambiarEstado({ orden, onClose, onSaved }) {
  const [statusNuevo, setStatusNuevo] = useState('');
  const [notas, setNotas]             = useState('');
  const [cantidades, setCantidades]   = useState([]);
  const [loading, setLoading]         = useState(false);
  const [error, setError]             = useState('');

  const opciones = TRANSICIONES[orden.Status] || [];
  const necesitaCantidades = ['RECIBIDA_PARCIAL', 'RECIBIDA_COMPLETA'].includes(statusNuevo);

  useEffect(() => {
    if (necesitaCantidades) {
      setCantidades((orden.detalle || []).map(d => ({
        idDetalle:         d.idDetalle,
        NombreProducto:    d.NombreProducto,
        CantidadOrdenada:  d.CantidadOrdenada,
        RecibidoAnterior: Number(d.CantidadRecibida || 0),
        Pendiente: Math.max(0, Number(d.CantidadOrdenada) - Number(d.CantidadRecibida || 0)),
        CantidadRecibida: Math.max(0, Number(d.CantidadOrdenada) - Number(d.CantidadRecibida || 0)),
      })));
    }
  }, [statusNuevo, orden.detalle, necesitaCantidades]);

  function actualizarCantidad(indice, valorCrudo) {
    const linea = cantidades[indice];
    if (!linea) return;
    const valor = Number(valorCrudo);
    let cantidad = valor;
    if (valorCrudo === '') cantidad = '';
    else if (!Number.isFinite(valor)) return;
    else if (valor > linea.Pendiente) {
      cantidad = linea.Pendiente;
      setError(`No puedes recibir más de ${linea.Pendiente} unidades de ${linea.NombreProducto}.`);
    } else if (valor < 0) {
      cantidad = 0;
      setError('La cantidad recibida no puede ser negativa.');
    } else {
      setError('');
    }
    setCantidades(arr => arr.map((x, j) => j === indice ? { ...x, CantidadRecibida: cantidad } : x));
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!statusNuevo) { setError('Selecciona el nuevo estado'); return; }
    if (necesitaCantidades) {
      const invalida = cantidades.find(c => {
        const n = Number(c.CantidadRecibida);
        return c.CantidadRecibida === '' || !Number.isFinite(n) || n < 0 || n > c.Pendiente;
      });
      if (invalida) {
        setError(`La cantidad de ${invalida.NombreProducto} debe estar entre 0 y ${invalida.Pendiente}.`);
        return;
      }
    }
    setLoading(true); setError('');
    try {
      await api.post(`/ordenes-compra/${orden.idOrden}/estado`, {
        StatusNuevo:          statusNuevo,
        Notas:                notas || null,
        cantidadesRecibidas:  necesitaCantidades ? cantidades : undefined,
      });
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Error al cambiar estado');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg">
        <div className="flex items-center justify-between p-5 border-b">
          <div>
            <h3 className="font-bold text-gray-800">Cambiar estado de orden</h3>
            <p className="text-xs text-gray-500">Estado actual: <StatusBadge status={orden.Status} /></p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
        </div>
        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && <p className="text-red-600 text-sm bg-red-50 px-3 py-2 rounded-lg">{error}</p>}

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Nuevo estado *</label>
            <div className="flex gap-2 flex-wrap">
              {opciones.map(op => (
                <button key={op} type="button"
                  onClick={() => setStatusNuevo(op)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-medium border transition-colors ${
                    statusNuevo === op
                      ? 'bg-vida-blue text-white border-vida-blue'
                      : 'border-gray-200 text-gray-600 hover:border-vida-blue hover:text-vida-blue'
                  }`}>
                  {STATUS_ORDEN_LABEL[op]?.label || op}
                </button>
              ))}
            </div>
          </div>

          {necesitaCantidades && cantidades.length > 0 && (
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-2">Cantidad que recibes ahora</label>
              <p className="text-xs text-gray-500 mb-2">Registra solo esta entrega, no el total acumulado.</p>
              <div className="space-y-2 max-h-52 overflow-y-auto">
                {cantidades.map((c, i) => (
                  <div key={c.idDetalle} className="flex items-center gap-3 bg-gray-50 rounded-lg px-3 py-2">
                    <span className="text-sm flex-1 text-gray-700">{c.NombreProducto}</span>
                    <span className="text-xs text-gray-500">Solicitado: {c.CantidadOrdenada} · Anterior: {c.RecibidoAnterior} · Pendiente: {c.Pendiente}</span>
                    <input
                      type="number" min="0" max={c.Pendiente} step="0.0001" aria-label={`Cantidad que recibes ahora de ${c.NombreProducto}`}
                      value={c.CantidadRecibida}
                      onChange={e => actualizarCantidad(i, e.target.value)}
                      inputMode="decimal"
                      className="w-24 border border-gray-200 rounded-lg px-2 py-1 text-sm text-right"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-gray-600 mb-1">Notas (opcional)</label>
            <textarea value={notas} onChange={e => setNotas(e.target.value)}
              rows={2} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm resize-none"
              placeholder="Comentario sobre el cambio de estado..." />
          </div>

          <div className="flex gap-2">
            <button type="button" onClick={onClose}
              className="flex-1 border border-gray-200 text-gray-600 rounded-xl py-2.5 text-sm hover:bg-gray-50">
              Cancelar
            </button>
            <button type="submit" disabled={loading || !statusNuevo}
              className="flex-1 bg-vida-blue text-white rounded-xl py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-50">
              {loading ? 'Guardando...' : 'Confirmar cambio'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Modal Crear Orden ──────────────────────────────────────────────────────
function ModalCrearOrden({ matriz, onClose, onSaved }) {
  const [proveedores, setProveedores] = useState([]);
  const [catalogo, setCatalogo]       = useState([]);
  const [form, setForm] = useState({
    idProveedor: '', Folio: 'Generando…',
    Notas: '', FechaEstimada: '',
  });
  const [items, setItems]   = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  useEffect(() => {
    Promise.all([
      api.get('/proveedores?limit=200&page=1'),
      api.get('/inventario/productos?limit=500&page=1'),
      api.get('/ordenes-compra/siguiente-folio'),
    ]).then(([prov, prod, folio]) => {
      setProveedores(prov.data.data || []);
      setCatalogo(prod.data.data || []);
      setForm(f => ({ ...f, Folio: folio.data?.folio || 'Se asignará al guardar' }));
    }).catch(() => {});
  }, []);

  function addItem() {
    setItems(arr => [...arr, { idProducto: '', NombreProducto: '', CantidadOrdenada: 1, PrecioUnitario: 0 }]);
  }

  function updateItem(i, key, value) {
    setItems(arr => arr.map((x, j) => {
      if (j !== i) return x;
      if (key === 'idProducto') {
        const prod = catalogo.find(p => String(p.idProducto) === String(value));
        return { ...x, idProducto: value, NombreProducto: prod?.Nombre || '', PrecioUnitario: prod?.CostoUSD || 0 };
      }
      return { ...x, [key]: value };
    }));
  }

  function removeItem(i) {
    setItems(arr => arr.filter((_, j) => j !== i));
  }

  const total = items.reduce((s, i) => s + (parseFloat(i.CantidadOrdenada) * parseFloat(i.PrecioUnitario)), 0);

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.idProveedor) { setError('Selecciona un proveedor'); return; }
    if (!matriz?.idPuntoVenta) { setError('La red todavía no tiene una Matriz designada'); return; }
    if (items.length === 0) { setError('Agrega al menos un producto'); return; }
    if (items.some(i => !i.idProducto)) { setError('Todos los items deben tener un producto'); return; }
    setLoading(true); setError('');
    try {
      await api.post('/ordenes-compra', {
        Notas: form.Notas,
        FechaEstimada: form.FechaEstimada,
        idProveedor:  parseInt(form.idProveedor),
        items: items.map(i => ({
          idProducto:       parseInt(i.idProducto),
          CantidadOrdenada: parseFloat(i.CantidadOrdenada),
          PrecioUnitario:   parseFloat(i.PrecioUnitario),
        })),
      });
      onSaved();
    } catch (err) {
      setError(err.response?.data?.error || 'Error al crear orden');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[92vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b">
          <h3 className="font-bold text-gray-800">Nueva orden de compra</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto flex-1 p-5 space-y-4">
          {error && <p className="text-red-600 text-sm bg-red-50 px-3 py-2 rounded-lg">{error}</p>}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Proveedor *</label>
              <select value={form.idProveedor} onChange={e => setForm(f => ({ ...f, idProveedor: e.target.value }))}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm">
                <option value="">Selecciona...</option>
                {proveedores.map(p => <option key={p.idProveedor} value={p.idProveedor}>{p.Nombre}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Destino de recepción</label>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
                <p className="text-sm font-semibold text-emerald-900">{matriz?.NomComercial || matriz?.Nombre || 'Matriz no designada'}</p>
                <p className="text-xs text-emerald-700">Matriz / CEDIS · destino fijo</p>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Folio de orden</label>
              <input value={form.Folio} readOnly
                className="w-full border border-gray-200 bg-gray-50 text-gray-700 rounded-lg px-3 py-2 text-sm font-semibold" />
              <p className="mt-1 text-[11px] text-gray-400">Vista previa. Se valida y asigna definitivamente al guardar.</p>
            </div>
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Fecha estimada de entrega</label>
              <input type="date" value={form.FechaEstimada} onChange={e => setForm(f => ({ ...f, FechaEstimada: e.target.value }))}
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm" />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-gray-600 mb-1">Notas</label>
              <textarea value={form.Notas} onChange={e => setForm(f => ({ ...f, Notas: e.target.value }))}
                rows={2} className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm resize-none" />
            </div>
          </div>

          {/* Items */}
          <div>
            <div className="flex justify-between items-center mb-2">
              <label className="text-xs font-medium text-gray-600">Productos *</label>
              <button type="button" onClick={addItem}
                className="flex items-center gap-1 text-xs text-vida-blue hover:underline">
                <Plus size={12}/> Agregar
              </button>
            </div>

            {items.length === 0 ? (
              <div className="border-2 border-dashed border-gray-200 rounded-xl py-6 text-center">
                <p className="text-sm text-gray-400">Agrega productos a la orden</p>
              </div>
            ) : (
              <div className="space-y-2">
                {items.map((item, i) => (
                  <div key={i} className="grid grid-cols-12 gap-2 items-center bg-gray-50 rounded-xl p-2">
                    <div className="col-span-5">
                      <select value={item.idProducto} onChange={e => updateItem(i, 'idProducto', e.target.value)}
                        className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm">
                        <option value="">Producto...</option>
                        {catalogo.map(p => <option key={p.idProducto} value={p.idProducto}>{p.Nombre}</option>)}
                      </select>
                    </div>
                    <div className="col-span-3">
                      <input type="number" min="0.01" step="0.01" placeholder="Cantidad"
                        value={item.CantidadOrdenada}
                        onChange={e => updateItem(i, 'CantidadOrdenada', e.target.value)}
                        className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
                    </div>
                    <div className="col-span-3">
                      <input type="number" min="0" step="0.01" placeholder="Precio USD"
                        value={item.PrecioUnitario}
                        onChange={e => updateItem(i, 'PrecioUnitario', e.target.value)}
                        className="w-full border border-gray-200 rounded-lg px-2 py-1.5 text-sm" />
                    </div>
                    <div className="col-span-1 text-right">
                      <button type="button" onClick={() => removeItem(i)} className="text-red-400 hover:text-red-600">
                        <X size={14}/>
                      </button>
                    </div>
                  </div>
                ))}
                <div className="text-right text-sm font-semibold text-gray-700 pr-1">
                  Total: <span className="text-vida-blue">${total.toFixed(2)}</span>
                </div>
              </div>
            )}
          </div>
        </form>

        <div className="p-5 border-t flex gap-2">
          <button type="button" onClick={onClose}
            className="flex-1 border border-gray-200 text-gray-600 rounded-xl py-2.5 text-sm hover:bg-gray-50">
            Cancelar
          </button>
          <button type="button" onClick={handleSubmit} disabled={loading}
            className="flex-1 bg-vida-blue text-white rounded-xl py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-50">
            {loading ? 'Creando...' : 'Crear orden'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ── Modal Detalle Orden ────────────────────────────────────────────────────
function ModalDetalleOrden({ orden, onClose, onCambioEstado }) {
  const resumenCantidades = (orden.detalle || []).reduce((acc, d) => {
    const ordenadas = Number(d.CantidadOrdenada || 0);
    const recibidas = Number(d.CantidadRecibida || 0);
    acc.ordenadas += ordenadas;
    acc.recibidas += recibidas;
    acc.pendientes += Math.max(0, ordenadas - recibidas);
    return acc;
  }, { ordenadas: 0, recibidas: 0, pendientes: 0 });

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b">
          <div>
            <h3 className="font-bold text-gray-800">
              Orden #{orden.Folio || orden.idOrden}
              <StatusBadge status={orden.Status} />
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">{orden.NombreProveedor} · {orden.NombreSucursal}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
        </div>

        <div className="overflow-y-auto flex-1 p-5 space-y-5">
          {/* Detalle productos */}
          <div>
            <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Productos</h4>
            <div className="grid grid-cols-3 gap-2 mb-3">
              <div className="rounded-xl border border-gray-200 px-3 py-2">
                <p className="text-[10px] font-semibold uppercase text-gray-400">Ordenadas</p>
                <p className="text-lg font-bold text-gray-800">{resumenCantidades.ordenadas}</p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2">
                <p className="text-[10px] font-semibold uppercase text-emerald-600">Recibidas</p>
                <p className="text-lg font-bold text-emerald-700">{resumenCantidades.recibidas}</p>
              </div>
              <div className={`rounded-xl border px-3 py-2 ${resumenCantidades.pendientes > 0 ? 'border-amber-200 bg-amber-50' : 'border-emerald-200 bg-emerald-50'}`}>
                <p className={`text-[10px] font-semibold uppercase ${resumenCantidades.pendientes > 0 ? 'text-amber-600' : 'text-emerald-600'}`}>Pendientes</p>
                <p className={`text-lg font-bold ${resumenCantidades.pendientes > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>{resumenCantidades.pendientes}</p>
              </div>
            </div>
            <div className="space-y-2">
              {(orden.detalle || []).map(d => {
                const ordenadas = Number(d.CantidadOrdenada || 0);
                const recibidas = Number(d.CantidadRecibida || 0);
                const pendientes = Math.max(0, ordenadas - recibidas);
                const avance = ordenadas > 0 ? Math.min(100, (recibidas / ordenadas) * 100) : 0;
                return (
                <div key={d.idDetalle} className="bg-gray-50 rounded-xl px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-medium text-gray-800">{d.NombreProducto}</p>
                    <p className="text-xs text-gray-500">SKU: {d.SKU}</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className={`text-sm font-bold ${pendientes > 0 ? 'text-amber-700' : 'text-emerald-700'}`}>Pendientes: {pendientes}</p>
                    <p className="text-xs text-gray-500">Recibidas {recibidas} de {ordenadas}</p>
                    <p className="text-xs text-gray-400">${(d.CantidadOrdenada * d.PrecioUnitario).toFixed(2)}</p>
                  </div>
                  </div>
                  <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-200">
                    <div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${avance}%` }} />
                  </div>
                </div>
              );})}
            </div>
            <div className="text-right mt-2 text-sm font-bold text-gray-700">
              Total: <span className="text-vida-blue">${orden.TotalUSD?.toFixed(2)}</span>
            </div>
          </div>

          {/* Historial */}
          {(orden.historial || []).length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Historial de cambios</h4>
              <div className="space-y-1.5">
                {orden.historial.map(h => (
                  <div key={h.idHistorial} className="flex items-start gap-3 text-sm">
                    <div className="flex items-center gap-1.5 shrink-0 mt-0.5">
                      {h.StatusAnterior
                        ? <><StatusBadge status={h.StatusAnterior}/><ArrowRight size={12} className="text-gray-400"/></>
                        : null
                      }
                      <StatusBadge status={h.StatusNuevo}/>
                    </div>
                    <div className="min-w-0">
                      {h.Notas && <p className="text-xs text-gray-500 truncate">{h.Notas}</p>}
                      <p className="text-xs text-gray-400">{new Date(h.FechaAlta).toLocaleString()}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="p-5 border-t flex gap-2">
          <button onClick={onClose}
            className="flex-1 border border-gray-200 text-gray-600 rounded-xl py-2.5 text-sm hover:bg-gray-50">
            Cerrar
          </button>
          {(TRANSICIONES[orden.Status] || []).length > 0 && (
            <button onClick={onCambioEstado}
              className="flex-1 bg-vida-blue text-white rounded-xl py-2.5 text-sm font-semibold hover:opacity-90 flex items-center justify-center gap-2">
              <ArrowRight size={16}/> Cambiar estado
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// TAB: Proveedores
// ══════════════════════════════════════════════════════════════════════════
function TabProveedores({ puedeEscribir, onIrAprobar, onCambioAprobar }) {
  const [data, setData]         = useState([]);
  const [total, setTotal]       = useState(0);
  const [page, setPage]         = useState(1);
  const [search, setSearch]     = useState('');
  const [loading, setLoading]   = useState(true);
  const [modal, setModal]       = useState(null); // null | { tipo: 'form'|'productos', proveedor }
  const [orden, setOrden]       = useState({ col: 'Nombre', dir: 'asc' });
  const [porPagina, setPorPagina] = usePreferencia('vida_proveedores_filas', 25);

  const cargar = useCallback(async (p = page) => {
    setLoading(true);
    try {
      const r = await api.get('/proveedores', { params: { page: p, limit: porPagina, search, orden: orden.col, dir: orden.dir } });
      setData(r.data.data);
      setTotal(r.data.total);
    } finally {
      setLoading(false);
    }
  }, [page, search, porPagina, orden]);

  useEffect(() => { cargar(1); setPage(1); }, [search, porPagina, orden]);
  useEffect(() => { cargar(page); }, [page]);

  async function toggleStatus(p) {
    const nuevo = p.Status === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO';
    await api.patch(`/proveedores/${p.idProveedor}/status`, { status: nuevo });
    cargar(page);
  }

  return (
    <div>
      {/* Barra superior */}
      <div className="flex flex-wrap gap-3 mb-5">
        <div className="relative flex-1 min-w-48">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"/>
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Buscar por nombre, RIF, contacto..."
            className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-xl text-sm"/>
        </div>
        {puedeEscribir && (
          <button onClick={() => setModal({ tipo: 'form', proveedor: null })}
            className="flex items-center gap-2 bg-vida-blue text-white px-4 py-2 rounded-xl text-sm font-semibold hover:opacity-90">
            <Plus size={16}/> Nuevo proveedor
          </button>
        )}
      </div>

      {/* Tabla */}
      <TablaDatos
        etiqueta="Proveedores"
        columnas={[
          { id: 'Nombre', titulo: 'Proveedor', ordenable: true, render: p => (
            <div className="min-w-[12rem]">
              <p className="font-semibold text-gray-800 flex items-center gap-2">
                {p.LogoURL && <img src={`${API_ORIGIN}${p.LogoURL}`} alt="" className="w-6 h-6 rounded object-contain border border-gray-100" />}
                {p.Nombre}
                {!!p.PublicarApp && (
                  <span className="text-[10px] bg-sky-100 text-sky-800 px-2 py-0.5 rounded-full font-bold" title="Sale en la app VIDA Compras">
                    En la app{p.Destacado ? ' · clave' : ''}
                  </span>
                )}
                {p.Status === 'INACTIVO' && (
                  <span className="text-xs bg-red-100 text-red-600 px-2 py-0.5 rounded-full">Inactivo</span>
                )}
              </p>
              {p.Email && <p className="text-xs text-gray-400">{p.Email}</p>}
            </div>) },
          { id: 'RIF', titulo: 'RIF', ordenable: true, render: p => <span className="text-gray-600 whitespace-nowrap">{p.RIF || '—'}</span> },
          { id: 'Contacto', titulo: 'Contacto', ordenable: true, render: p => (
            <div className="whitespace-nowrap">
              <p className="text-gray-700">{p.Contacto || '—'}</p>
              {p.Telefono && <p className="text-xs text-gray-400">{p.Telefono}</p>}
            </div>) },
          { id: 'Ciudad', titulo: 'Ciudad', ordenable: true, render: p => <span className="text-gray-600">{p.Ciudad || '—'}</span> },
          { id: 'lista', titulo: 'Lista de precios', render: p => {
            const vence = p.ListaVigenteHasta ? String(p.ListaVigenteHasta).slice(0, 10) : null;
            const vencida = vence && vence < new Date().toISOString().slice(0, 10);
            const f = (v) => new Date(v).toLocaleDateString('es-VE', { day: 'numeric', month: 'short', timeZone: 'UTC' });
            return (
              <div className="whitespace-nowrap text-xs">
                {p.ListaFechaCarga ? <p className="text-gray-700">Cargada {f(p.ListaFechaCarga)}</p> : <p className="text-gray-300">Sin cargar</p>}
                {vence && <p className={vencida ? 'text-red-600 font-semibold' : 'text-gray-400'}>{vencida ? 'Vencida' : 'Vence'} {f(vence)}</p>}
                {p.porAprobar > 0 && <button onClick={onIrAprobar} className="mt-0.5 bg-amber-100 text-amber-700 font-semibold px-2 py-0.5 rounded-full">{p.porAprobar} por aprobar</button>}
              </div>); } },
          { id: 'totalProductos', titulo: 'Productos', ordenable: true, alinear: 'center', render: p => (
            <span className="tabular-nums text-gray-700">{p.totalProductos}</span>) },
          { id: 'ordenesActivas', titulo: 'OC activas', ordenable: true, alinear: 'center', render: p => (
            p.ordenesActivas > 0
              ? <span className="text-xs bg-blue-100 text-blue-600 px-2 py-0.5 rounded-full tabular-nums">{p.ordenesActivas}</span>
              : <span className="text-gray-300">0</span>) },
          ...(puedeEscribir ? [{ id: 'acciones', titulo: '', render: p => (
            <div className="flex items-center gap-1 justify-end">
              <button onClick={() => setModal({ tipo: 'lista', proveedor: p })}
                title="Lista de precios (Excel)" aria-label={`Lista de precios de ${p.Nombre}`}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-vida-green">
                <FileSpreadsheet size={16}/>
              </button>
              <button onClick={() => setModal({ tipo: 'productos', proveedor: p })}
                title="Productos del proveedor"
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-vida-blue">
                <Package size={16}/>
              </button>
              <button onClick={() => setModal({ tipo: 'app', proveedor: p })}
                title="En la app: logo, proveedor clave, local o nacional y revista" aria-label={`${p.Nombre} en la app`}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-vida-blue">
                <Smartphone size={16}/>
              </button>
              <button onClick={() => setModal({ tipo: 'reabasto', proveedor: p })}
                title="Reabasto VIDA: comisión, portal y sucursales" aria-label={`Reabasto VIDA de ${p.Nombre}`}
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-vida-blue">
                <Link2 size={16}/>
              </button>
              <button onClick={() => setModal({ tipo: 'form', proveedor: p })}
                title="Editar"
                className="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-vida-blue">
                <Edit2 size={16}/>
              </button>
              <button onClick={() => toggleStatus(p)}
                title={p.Status === 'ACTIVO' ? 'Desactivar' : 'Activar'}
                className={`p-1.5 rounded-lg hover:bg-gray-100 ${
                  p.Status === 'ACTIVO' ? 'text-green-500' : 'text-gray-300'
                }`}>
                <Power size={16}/>
              </button>
            </div>) }] : []),
        ]}
        filas={data}
        clave={p => p.idProveedor}
        cargando={loading}
        orden={orden}
        onOrden={(col, dir) => setOrden({ col, dir })}
        paginacion={{ page, total, porPagina, onPage: setPage, onPorPagina: setPorPagina }}
        vacio={
          <div className="text-center py-12 text-gray-400">
            <Truck size={40} className="mx-auto mb-3 opacity-30"/>
            <p>No hay proveedores registrados</p>
          </div>
        }
      />

      {/* Modales */}
      {modal?.tipo === 'form' && (
        <ModalProveedor
          proveedor={modal.proveedor}
          onClose={() => setModal(null)}
          onSaved={() => { setModal(null); cargar(page); }}
        />
      )}
      {modal?.tipo === 'lista' && (
        <ListaProveedor proveedor={modal.proveedor} onClose={() => setModal(null)}
          onCargado={() => { cargar(page); onCambioAprobar?.(); }}
          onIrAprobar={() => { setModal(null); onIrAprobar?.(); }} />
      )}
      {modal?.tipo === 'app' && (
        <ProveedorApp proveedor={modal.proveedor} onClose={() => setModal(null)} onGuardado={() => cargar(page)} />
      )}
      {modal?.tipo === 'reabasto' && (
        <ModalProveedorReabasto proveedor={modal.proveedor} onClose={() => setModal(null)} />
      )}
      {modal?.tipo === 'productos' && (
        <ModalProductosProveedor
          proveedor={modal.proveedor}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// TAB: Órdenes de compra
// ══════════════════════════════════════════════════════════════════════════
function TabOrdenes({ puedeEscribir, matriz }) {
  const [data, setData]         = useState([]);
  const [total, setTotal]       = useState(0);
  const [page, setPage]         = useState(1);
  const [filtStatus, setFiltStatus] = useState('');
  const [loading, setLoading]   = useState(true);
  const [ordenDetalle, setOrdenDetalle] = useState(null);
  const [modal, setModal]       = useState(null); // null | 'crear' | 'estado'
  const [orden, setOrden]       = useState({ col: 'FechaAlta', dir: 'desc' });
  const [porPagina, setPorPagina] = usePreferencia('vida_ordenes_filas', 25);

  const cargar = useCallback(async (p = 1) => {
    setLoading(true);
    try {
      const r = await api.get('/ordenes-compra', { params: { page: p, limit: porPagina, status: filtStatus, orden: orden.col, dir: orden.dir } });
      setData(r.data.data);
      setTotal(r.data.total);
    } finally {
      setLoading(false);
    }
  }, [filtStatus, porPagina, orden]);

  useEffect(() => { cargar(1); setPage(1); }, [filtStatus, porPagina, orden]);
  useEffect(() => { cargar(page); }, [page]);

  async function verDetalle(orden) {
    try {
      const r = await api.get(`/ordenes-compra/${orden.idOrden}`);
      setOrdenDetalle(r.data);
    } catch {}
  }

  return (
    <div>
      {/* Barra superior */}
      <div className="flex gap-3 mb-5 flex-wrap">
        <div className="flex gap-2 flex-wrap flex-1">
          {['', 'BORRADOR', 'ENVIADA', 'RECIBIDA_PARCIAL', 'RECIBIDA_COMPLETA', 'CANCELADA'].map(s => (
            <button key={s} onClick={() => setFiltStatus(s)}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                filtStatus === s
                  ? 'bg-vida-blue text-white border-vida-blue'
                  : 'border-gray-200 text-gray-600 hover:border-vida-blue'
              }`}>
              {s === '' ? 'Todos' : (STATUS_ORDEN_LABEL[s]?.label || s)}
            </button>
          ))}
        </div>
        {puedeEscribir && (
          <button onClick={() => setModal('crear')}
            className="flex items-center gap-2 bg-vida-blue text-white px-4 py-2 rounded-xl text-sm font-semibold hover:opacity-90">
            <Plus size={16}/> Nueva orden
          </button>
        )}
      </div>

      {/* Tabla */}
      <TablaDatos
        etiqueta="Órdenes de compra"
        columnas={[
          { id: 'Folio', titulo: 'Folio', ordenable: true, render: o => (
            <span className="font-semibold text-gray-800 whitespace-nowrap">{o.Folio ? `#${o.Folio}` : `OC-${o.idOrden}`}</span>) },
          { id: 'NombreProveedor', titulo: 'Proveedor', ordenable: true, render: o => <span className="text-gray-700">{o.NombreProveedor}</span> },
          { id: 'NombreSucursal', titulo: 'Recibe', ordenable: true, render: o => <span className="text-gray-600 whitespace-nowrap">{o.NombreSucursal || '—'}</span> },
          { id: 'totalItems', titulo: 'Ítems', ordenable: true, alinear: 'center', render: o => <span className="tabular-nums">{o.totalItems}</span> },
          { id: 'Status', titulo: 'Estado', ordenable: true, render: o => <StatusBadge status={o.Status}/> },
          { id: 'FechaEstimada', titulo: 'Entrega', ordenable: true, render: o => (
            <span className="text-xs text-gray-500 whitespace-nowrap">{o.FechaEstimada ? new Date(o.FechaEstimada).toLocaleDateString() : '—'}</span>) },
          { id: 'FechaAlta', titulo: 'Creada', ordenable: true, render: o => (
            <span className="text-xs text-gray-500 whitespace-nowrap">{new Date(o.FechaAlta).toLocaleDateString()}</span>) },
          { id: 'TotalUSD', titulo: 'Total', ordenable: true, alinear: 'right', render: o => (
            <span className="font-bold text-vida-blue tabular-nums">${Number(o.TotalUSD).toFixed(2)}</span>) },
        ]}
        filas={data}
        clave={o => o.idOrden}
        onFila={verDetalle}
        cargando={loading}
        orden={orden}
        onOrden={(col, dir) => setOrden({ col, dir })}
        paginacion={{ page, total, porPagina, onPage: setPage, onPorPagina: setPorPagina }}
        vacio={
          <div className="text-center py-12 text-gray-400">
            <ClipboardList size={40} className="mx-auto mb-3 opacity-30"/>
            <p>No hay órdenes de compra</p>
          </div>
        }
      />

      {/* Modales */}
      {modal === 'crear' && (
        <ModalCrearOrden
          matriz={matriz}
          onClose={() => setModal(null)}
          onSaved={() => { setModal(null); cargar(1); setPage(1); }}
        />
      )}
      {ordenDetalle && modal !== 'estado' && (
        <ModalDetalleOrden
          orden={ordenDetalle}
          onClose={() => setOrdenDetalle(null)}
          onCambioEstado={() => setModal('estado')}
        />
      )}
      {ordenDetalle && modal === 'estado' && puedeEscribir && (
        <ModalCambiarEstado
          orden={ordenDetalle}
          onClose={() => { setModal(null); setOrdenDetalle(null); }}
          onSaved={() => { setModal(null); setOrdenDetalle(null); cargar(page); }}
        />
      )}
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// PÁGINA PRINCIPAL
// ══════════════════════════════════════════════════════════════════════════
export default function Proveedores() {
  const { usuario } = useAuthStore();
  const puedeEscribir = ROLES_ESCRITURA.includes(usuario?.TipoUsuario);
  const [tab, setTab] = useState('proveedores');

  // Desde el 28 oct 2026 todo el módulo es solo de VIDA (SUPER_ADMIN y la
  // Matriz): la tienda no debe saber quién es el proveedor. Quién opera lo
  // dice el backend (operaMatriz), no una lista de roles de esta pantalla.
  const [matriz, setMatriz] = useState(null);
  const [operaMatriz, setOperaMatriz] = useState(false);
  const [cargandoMatriz, setCargandoMatriz] = useState(true);

  useEffect(() => {
    api.get('/matriz')
      .then(r => { setMatriz(r.data?.matriz || null); setOperaMatriz(!!r.data?.operaMatriz); })
      .catch(() => setMatriz(null))
      .finally(() => setCargandoMatriz(false));
  }, []);

  // Productos nuevos de las listas de precios que esperan aprobación (tarea 26)
  const [porAprobar, setPorAprobar] = useState(0);
  const contarPorAprobar = useCallback(() => {
    api.get('/proveedores/productos-nuevos').then(r => setPorAprobar(Array.isArray(r.data) ? r.data.length : 0)).catch(() => {});
  }, []);
  useEffect(() => { if (operaMatriz) contarPorAprobar(); }, [operaMatriz, contarPorAprobar]);

  const tabs = [
    { key: 'proveedores', label: 'Proveedores',      icon: Truck },
    { key: 'aprobar', label: 'Productos por aprobar', icon: ListChecks, cuenta: porAprobar },
    { key: 'ordenes', label: 'Órdenes de compra', icon: ClipboardList },
  ];

  return (
    <div className="w-full p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-black text-gray-900">Proveedores</h1>
        <p className="text-gray-500 text-sm mt-1">Gestiona proveedores y órdenes de compra</p>
      </div>

      {cargandoMatriz ? null : !operaMatriz ? (
        <div className="text-center py-16 px-4 bg-white border border-gray-100 rounded-2xl">
          <Truck size={40} className="mx-auto mb-3 text-gray-300"/>
          <p className="font-semibold text-gray-700">Los proveedores los gestiona VIDA</p>
          <p className="text-sm text-gray-500 mt-1">
            Para surtir tu tienda, pide en <b>Matriz y Reabasto → Pedir a VIDA</b>: VIDA se encarga del resto.
          </p>
        </div>
      ) : (
        <>
          {/* Tabs */}
          <div className="flex gap-1 bg-gray-100 p-1 rounded-2xl w-fit max-w-full overflow-x-auto mb-6">
            {tabs.map(t => {
              const Icon = t.icon;
              return (
                <button key={t.key} onClick={() => setTab(t.key)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-all whitespace-nowrap ${
                    tab === t.key
                      ? 'bg-white text-vida-blue shadow-sm'
                      : 'text-gray-500 hover:text-gray-700'
                  }`}>
                  <Icon size={16}/> {t.label}
                  {t.cuenta > 0 && <span className="bg-amber-500 text-white text-[10px] font-black rounded-full px-1.5 py-0.5 tabular-nums">{t.cuenta}</span>}
                </button>
              );
            })}
          </div>

          {tab === 'proveedores' && <TabProveedores puedeEscribir={puedeEscribir} onIrAprobar={() => setTab('aprobar')} onCambioAprobar={contarPorAprobar}/>}
          {tab === 'aprobar' && <ProductosPorAprobar onCambio={contarPorAprobar}/>}
          {tab === 'ordenes' && <TabOrdenes puedeEscribir={puedeEscribir} matriz={matriz}/>}
        </>
      )}
    </div>
  );
}
