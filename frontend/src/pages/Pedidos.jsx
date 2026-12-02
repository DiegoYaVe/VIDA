// src/pages/Pedidos.jsx
import { useState, useEffect, useCallback, useRef } from 'react';
import { useAuthStore } from '../store/authStore.js';
import api, { API_ORIGIN } from '../services/api.js';
import { useWebSocket } from '../hooks/useWebSocket.js';
import {
  ShoppingBag, Clock, CheckCircle, Truck, XCircle, ChevronRight,
  User, Phone, RefreshCw, Check, X, ArrowRight, Eye, AlertCircle,
  Wifi, WifiOff, AlertTriangle, LayoutGrid, Table2,
} from 'lucide-react';
import { hoyCaracas } from '../utils/fechas.js';
import { ModalFacturar, VistaFactura, puedeFacturar } from '../components/Factura.jsx';
import { numeroDoc } from '../utils/libroVentas.mjs';
import { ModalDevolucion, ROLES_DEVUELVEN } from '../components/Devolucion.jsx';
import { BotonVentasRevision } from '../components/VentasOfflineRevision.jsx';
import ResumenMoneda from '../components/ResumenMoneda.jsx';
import TablaDatos, { usePreferencia } from '../components/TablaDatos.jsx';

const ROLES_ESCRITURA = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN'];

// ── Config de estatus ──────────────────────────────────────────────────────
const STATUS_CFG = {
  ESPERANDO_PAGO: { label: 'Validando pago', color: 'bg-amber-100 text-amber-700', icon: Clock, dot: 'bg-amber-500' },
  NUEVO:      { label: 'Nuevo',       color: 'bg-blue-100 text-blue-700',   icon: ShoppingBag, dot: 'bg-blue-500' },
  PREPARANDO: { label: 'Preparando',  color: 'bg-yellow-100 text-yellow-700', icon: Clock,      dot: 'bg-yellow-500' },
  LISTO:      { label: 'Listo',       color: 'bg-green-100 text-green-700', icon: CheckCircle, dot: 'bg-green-500' },
  EN_CAMINO:  { label: 'En camino',   color: 'bg-purple-100 text-purple-700', icon: Truck,     dot: 'bg-purple-500' },
  ENTREGADO:  { label: 'Entregado',   color: 'bg-gray-100 text-gray-600',   icon: Check,       dot: 'bg-gray-400' },
  CANCELADO:  { label: 'Cancelado',   color: 'bg-red-100 text-red-600',     icon: XCircle,     dot: 'bg-red-500' },
};

const TRANSICIONES = {
  NUEVO:      ['PREPARANDO', 'CANCELADO'],
  PREPARANDO: ['LISTO', 'CANCELADO'],
  LISTO:      ['EN_CAMINO', 'ENTREGADO', 'CANCELADO'],
  EN_CAMINO:  ['ENTREGADO', 'CANCELADO'],
  ENTREGADO:  [],
  CANCELADO:  [],
};

const STATUS_PAGO_CFG = {
  PENDIENTE: { label: 'Pendiente', color: 'text-yellow-600' },
  PAGADO:    { label: 'Pagado',    color: 'text-green-600' },
  RECHAZADO: { label: 'Rechazado', color: 'text-red-600' },
};
const METODO_PAGO_LABEL = { EFECTIVO: 'Efectivo', TARJETA: 'Tarjeta (punto de venta)', PAGO_MOVIL: 'Pago Móvil' };

function StatusBadge({ status }) {
  const cfg = STATUS_CFG[status] || { label: status, color: 'bg-gray-100 text-gray-600' };
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold ${cfg.color}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`}/>
      {cfg.label}
    </span>
  );
}

// ── Tiempo restante de expiración ──────────────────────────────────────────
function Countdown({ fechaExpiracion }) {
  const [seg, setSeg] = useState(0);

  useEffect(() => {
    const calcular = () => {
      const resto = Math.max(0, Math.floor((new Date(fechaExpiracion) - Date.now()) / 1000));
      setSeg(resto);
    };
    calcular();
    const t = setInterval(calcular, 1000);
    return () => clearInterval(t);
  }, [fechaExpiracion]);

  if (seg <= 0) return <span className="text-xs text-red-500 font-semibold">Expirado</span>;
  const m = Math.floor(seg / 60);
  const s = seg % 60;
  return (
    <span className={`text-xs font-semibold ${seg < 120 ? 'text-red-500' : 'text-gray-400'}`}>
      {m}:{String(s).padStart(2, '0')}
    </span>
  );
}

// ── Modal detalle del pedido ───────────────────────────────────────────────
function ModalPedido({ idPedido, idBranch, idCuenta, puedeEscribir, repartidores, onClose, onActualizado }) {
  const [pedido, setPedido] = useState(null);
  const [loading, setLoading] = useState(true);
  const [cambiando, setCambiando] = useState(false);
  const [notas, setNotas] = useState('');
  const [idRepAsignar, setIdRepAsignar] = useState('');
  const [error, setError] = useState('');
  const [facturando, setFacturando] = useState(false);
  const [verFactura, setVerFactura] = useState(null);
  const [devolviendo, setDevolviendo] = useState(false);
  const { usuario } = useAuthStore();

  const cargar = useCallback(async () => {
    try {
      const r = await api.get(`/pedidos/${idPedido}`);
      setPedido(r.data);
      if (r.data.idRepartidor) setIdRepAsignar(String(r.data.idRepartidor));
    } finally {
      setLoading(false);
    }
  }, [idPedido]);

  useEffect(() => { cargar(); }, [cargar]);

  async function cambiarStatus(nuevoStatus) {
    setCambiando(true); setError('');
    try {
      await api.patch(`/pedidos/${idPedido}/status`, {
        StatusNuevo:  nuevoStatus,
        Notas:        notas || null,
        idRepartidor: idRepAsignar ? parseInt(idRepAsignar) : undefined,
      });
      setNotas('');
      window.dispatchEvent(new Event('vida:pendientes'));
      await cargar();
      onActualizado();
    } catch (err) {
      setError(err.response?.data?.error || 'Error al cambiar estado');
    } finally {
      setCambiando(false);
    }
  }

  async function aprobarComprobante(idComprobante, aprobado) {
    try {
      await api.patch(`/pedidos/${idPedido}/comprobante/${idComprobante}/revision`, {
        StatusRevision: aprobado ? 'APROBADO' : 'RECHAZADO',
      });
      cargar();
      onActualizado();
    } catch (err) {
      setError(err.response?.data?.error || 'Error');
    }
  }

  async function resolverRevision() {
    setCambiando(true); setError('');
    try {
      await api.patch(`/pedidos/${idPedido}/revision-stock`, { Notas: notas || null });
      setNotas('');
      await cargar();
      onActualizado();
    } catch (err) {
      setError(err.response?.data?.error || 'Error al resolver revisión');
    } finally {
      setCambiando(false);
    }
  }

  if (loading) return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
      <div className="bg-white rounded-2xl p-8"><p className="text-gray-400 text-sm">Cargando...</p></div>
    </div>
  );

  if (!pedido) return null;

  const siguientes = TRANSICIONES[pedido.Status] || [];
  const repActivos = repartidores.filter(r => r.StatusAprobacion === 'APROBADO');

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-gray-800">Pedido #{pedido.idPedido}</h3>
              <StatusBadge status={pedido.Status}/>
              <span className={`text-xs font-semibold ${STATUS_PAGO_CFG[pedido.StatusPago]?.color}`}>
                · {STATUS_PAGO_CFG[pedido.StatusPago]?.label}
              </span>
            </div>
            <p className="text-xs text-gray-400 mt-0.5">
              {pedido.Canal === 'APP' ? '📱 App' : '🖥️ POS'}
              {pedido.EsOffline ? ' · sincronizada offline' : ''} · {new Date(pedido.FechaAlta).toLocaleString()}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
        </div>

        <div className="overflow-y-auto flex-1 p-5 space-y-5">
          {error && <p className="text-red-600 text-sm bg-red-50 px-3 py-2 rounded-lg">{error}</p>}

          {/* Venta offline con stock insuficiente — requiere revisión */}
          {!!pedido.RequiereRevision && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
              <div className="flex items-start gap-2">
                <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5"/>
                <div>
                  <p className="text-sm font-bold text-amber-800">Venta offline con stock insuficiente</p>
                  <p className="text-xs text-amber-700 mt-1">
                    Esta venta se cobró sin conexión y al sincronizarla el inventario registrado era menor
                    a lo vendido. Verifica el conteo físico del producto en la sucursal y ajusta el stock
                    en Inventario si es necesario.
                  </p>
                </div>
              </div>
              {puedeEscribir && (
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={notas}
                    onChange={e => setNotas(e.target.value)}
                    placeholder="Nota de resolución (opcional)"
                    className="flex-1 border border-amber-200 rounded-lg px-3 py-1.5 text-sm bg-white"
                  />
                  <button
                    onClick={resolverRevision}
                    disabled={cambiando}
                    className="flex items-center gap-1 bg-amber-600 text-white text-xs font-semibold px-3 py-1.5 rounded-lg hover:opacity-90 disabled:opacity-50">
                    <Check size={12}/> Marcar como revisada
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Cliente y repartidor */}
          <div className="grid grid-cols-2 gap-3">
            {pedido.NombreCliente && (
              <div className="bg-gray-50 rounded-xl p-3">
                <p className="text-xs text-gray-400 mb-1">Cliente</p>
                <p className="text-sm font-semibold text-gray-800">{pedido.NombreCliente}</p>
                {pedido.TelefonoCliente && <p className="text-xs text-gray-500">{pedido.TelefonoCliente}</p>}
                {pedido.DireccionCliente && <p className="text-xs text-gray-500 mt-0.5">{pedido.DireccionCliente}</p>}
              </div>
            )}
            <div className="bg-gray-50 rounded-xl p-3">
              <p className="text-xs text-gray-400 mb-1">Repartidor</p>
              {pedido.NombreRepartidor ? (
                <>
                  <p className="text-sm font-semibold text-gray-800">{pedido.NombreRepartidor}</p>
                  {pedido.TelefonoRepartidor && <p className="text-xs text-gray-500">{pedido.TelefonoRepartidor}</p>}
                  {pedido.ETAEntrega && pedido.MinutosRestantes != null && pedido.MinutosRestantes >= 0 && (
                    <p className="text-xs font-semibold text-vida-blue mt-1">
                      ⏱ Entrega estimada en ~{pedido.MinutosRestantes} min
                      {pedido.OrdenRuta > 1 ? ` (parada ${pedido.OrdenRuta} de su ruta)` : ''}
                    </p>
                  )}
                </>
              ) : (
                puedeEscribir && repActivos.length > 0 ? (
                  <select value={idRepAsignar} onChange={e => setIdRepAsignar(e.target.value)}
                    className="w-full border border-gray-200 rounded-lg px-2 py-1 text-sm mt-1">
                    <option value="">Sin asignar</option>
                    {repActivos.map(r => <option key={r.idRepartidor} value={r.idRepartidor}>{r.Nombre}</option>)}
                  </select>
                ) : <p className="text-xs text-gray-400">Sin asignar</p>
              )}
            </div>
          </div>

          {/* Pago: método, moneda (USD, bolívares o combinado), IGTF y cambio */}
          <div className="bg-gray-50 rounded-xl p-3">
            <p className="text-xs text-gray-400 mb-1">Pago</p>
            <p className="text-sm font-semibold text-gray-800">
              {METODO_PAGO_LABEL[pedido.MetodoPago] || pedido.MetodoPago || '—'}
              {pedido.Canal === 'APP' && pedido.MetodoPago !== 'PAGO_MOVIL' ? ' · al entregar' : ''}
            </p>
            {pedido.PagoMonedaJSON && <ResumenMoneda datos={pedido.PagoMonedaJSON}/>}
          </div>

          {/* Evidencia de entrega (foto del repartidor) */}
          {pedido.EvidenciaEntregaURL && (
            <div>
              <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Prueba de entrega</h4>
              <a href={`${API_ORIGIN}${pedido.EvidenciaEntregaURL}`} target="_blank" rel="noreferrer">
                <img
                  src={`${API_ORIGIN}${pedido.EvidenciaEntregaURL}`}
                  alt="Evidencia de entrega"
                  className="w-32 h-32 object-cover rounded-xl border border-gray-200 hover:opacity-90 transition"
                />
              </a>
            </div>
          )}

          {/* Factura fiscal */}
          {(pedido.idFactura || (pedido.ModalidadFiscal && pedido.ModalidadFiscal !== 'NINGUNA' && puedeFacturar(usuario)
            && pedido.Status !== 'CANCELADO' && (pedido.Status === 'ENTREGADO' || pedido.StatusPago === 'PAGADO'))) && (
            <div className="flex items-center justify-between bg-gray-50 rounded-xl px-3 py-2">
              <span className="text-xs font-semibold text-gray-500 uppercase">Factura</span>
              {pedido.idFactura
                ? <button onClick={() => setVerFactura(pedido.idFactura)} className="text-sm font-bold text-vida-blue hover:underline">
                    N° {numeroDoc(pedido.NumeroFactura)}{pedido.StatusFactura === 'PENDIENTE_CONTROL' ? ' · sin n° de control' : ''}
                  </button>
                : <button onClick={() => setFacturando(true)} className="text-sm font-bold text-vida-blue hover:underline">Emitir factura</button>}
            </div>
          )}
          {facturando && (
            <ModalFacturar idPedido={pedido.idPedido}
              receptorInicial={{ Nombre: pedido.NombreCliente || '', Domicilio: pedido.DireccionCliente || '' }}
              onCerrar={() => setFacturando(false)}
              onEmitida={(id) => { setFacturando(false); setVerFactura(id); cargar(); }} />
          )}
          {verFactura && <VistaFactura idFactura={verFactura} onCerrar={() => setVerFactura(null)} onCambio={cargar} />}
          {pedido.Status === 'ENTREGADO' && ROLES_DEVUELVEN.includes(usuario?.TipoUsuario) && (
            <button onClick={() => setDevolviendo(true)} className="w-full text-sm font-bold text-red-600 border border-red-200 rounded-xl py-2 hover:bg-red-50">
              Registrar devolución
            </button>
          )}
          {devolviendo && <ModalDevolucion idPedido={pedido.idPedido} onCerrar={() => setDevolviendo(false)}
            onHecha={() => { setDevolviendo(false); cargar(); onActualizado(); }} />}

          {/* Productos */}
          <div>
            <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Productos</h4>
            <div className="space-y-1.5">
              {pedido.detalle.map(d => (
                <div key={d.idDetalle} className="flex justify-between items-center bg-gray-50 rounded-xl px-4 py-2.5">
                  <div>
                    <p className="text-sm font-medium text-gray-800">{d.NombreProducto}</p>
                    <p className="text-xs text-gray-400">SKU: {d.SKU} · {d.UnidadMedida}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold">{d.Cantidad} × ${d.PrecioUnitario}</p>
                    <p className="text-xs text-gray-400">${(d.Cantidad * d.PrecioUnitario).toFixed(2)}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="text-right mt-2 text-sm font-bold text-gray-700">
              Total: <span className="text-vida-blue">${Number(pedido.TotalUSD).toFixed(2)}</span>
            </div>
          </div>

          {/* Comprobantes de pago */}
          {pedido.comprobantes?.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Comprobantes de pago</h4>
              {pedido.comprobantes.map(c => (
                <div key={c.idComprobante} className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3">
                  <div>
                    {c.Referencia && <p className="text-sm font-medium">Ref: {c.Referencia}</p>}
                    <p className="text-xs text-gray-400">{new Date(c.FechaAlta).toLocaleString()}</p>
                    <a href={c.ImagenURL?.startsWith('http') ? c.ImagenURL : `${API_ORIGIN}${c.ImagenURL}`} target="_blank" rel="noreferrer"
                      className="text-xs text-vida-blue underline">Ver comprobante</a>
                  </div>
                  {c.StatusRevision === 'PENDIENTE' && puedeEscribir ? (
                    <div className="flex gap-2">
                      <button onClick={() => aprobarComprobante(c.idComprobante, true)}
                        className="flex items-center gap-1 bg-green-500 text-white text-xs px-3 py-1.5 rounded-lg hover:opacity-90">
                        <Check size={12}/> Aprobar
                      </button>
                      <button onClick={() => aprobarComprobante(c.idComprobante, false)}
                        className="flex items-center gap-1 bg-red-500 text-white text-xs px-3 py-1.5 rounded-lg hover:opacity-90">
                        <X size={12}/> Rechazar
                      </button>
                    </div>
                  ) : (
                    <span className={`text-xs font-semibold ${
                      c.StatusRevision === 'APROBADO' ? 'text-green-600' : 'text-red-600'
                    }`}>{c.StatusRevision}</span>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Historial */}
          {pedido.historial?.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-gray-500 uppercase mb-2">Historial</h4>
              <div className="space-y-1.5">
                {pedido.historial.map(h => (
                  <div key={h.idHistorial} className="flex items-center gap-2 text-xs text-gray-500">
                    {h.StatusAnterior && <><StatusBadge status={h.StatusAnterior}/><ArrowRight size={10}/></>}
                    <StatusBadge status={h.StatusNuevo}/>
                    {h.Notas && <span className="text-gray-400">— {h.Notas}</span>}
                    <span className="text-gray-300 ml-auto">{new Date(h.FechaAlta).toLocaleTimeString()}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Notas para el cambio */}
          {siguientes.length > 0 && puedeEscribir && (
            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">Nota para el cambio (opcional)</label>
              <input value={notas} onChange={e => setNotas(e.target.value)}
                placeholder="Ej: Cliente confirmó pago en efectivo..."
                className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm"/>
            </div>
          )}
        </div>

        {/* Acciones de estado */}
        {siguientes.length > 0 && puedeEscribir && (
          <div className="p-5 border-t">
            <p className="text-xs text-gray-400 mb-2">Cambiar estado:</p>
            <div className="flex gap-2 flex-wrap">
              <button onClick={onClose}
                className="border border-gray-200 text-gray-600 rounded-xl px-4 py-2 text-sm hover:bg-gray-50">
                Cerrar
              </button>
              {siguientes.map(s => (
                <button key={s} disabled={cambiando} onClick={() => cambiarStatus(s)}
                  className={`flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold disabled:opacity-50 ${
                    s === 'CANCELADO'
                      ? 'bg-red-500 text-white hover:opacity-90'
                      : 'bg-vida-blue text-white hover:opacity-90'
                  }`}>
                  {STATUS_CFG[s]?.label || s}
                </button>
              ))}
            </div>
          </div>
        )}
        {siguientes.length === 0 && (
          <div className="p-5 border-t">
            <button onClick={onClose}
              className="w-full border border-gray-200 text-gray-600 rounded-xl py-2.5 text-sm hover:bg-gray-50">
              Cerrar
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ── Modal resumen de repartidores: pedidos activos, comisiones, generado ──
function ModalResumenRepartidores({ onClose }) {
  const hoy = hoyCaracas();
  const [desde, setDesde] = useState(hoy);
  const [hasta, setHasta] = useState(hoy);
  const [datos, setDatos] = useState(null);
  const [loading, setLoading] = useState(true);

  const cargar = useCallback(async () => {
    setLoading(true);
    try {
      const r = await api.get('/delivery/admin/repartidores/resumen', { params: { desde, hasta } });
      setDatos(r.data);
    } catch {
      setDatos(null);
    } finally {
      setLoading(false);
    }
  }, [desde, hasta]);

  useEffect(() => { cargar(); }, [cargar]);

  const reps = datos?.repartidores || [];
  const totales = reps.reduce((acc, r) => ({
    entregados: acc.entregados + (r.Entregados || 0),
    generado:   acc.generado   + parseFloat(r.MontoGenerado || 0),
    comisiones: acc.comisiones + parseFloat(r.Comisiones || 0),
  }), { entregados: 0, generado: 0, comisiones: 0 });

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-3xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b">
          <div>
            <h3 className="font-bold text-gray-800">Repartidores</h3>
            <p className="text-xs text-gray-400 mt-0.5">Pedidos activos, entregas y comisiones</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600"><X size={20}/></button>
        </div>

        {/* Rango de fechas */}
        <div className="flex items-center gap-2 px-5 pt-4">
          <input type="date" value={desde} max={hasta}
            onChange={e => setDesde(e.target.value)}
            className="border border-gray-200 rounded-lg px-2 py-1.5 text-xs"/>
          <span className="text-xs text-gray-400">a</span>
          <input type="date" value={hasta} min={desde}
            onChange={e => setHasta(e.target.value)}
            className="border border-gray-200 rounded-lg px-2 py-1.5 text-xs"/>
          <div className="ml-auto flex items-center gap-3 text-xs text-gray-500">
            <span>Entregas: <b className="text-gray-800">{totales.entregados}</b></span>
            <span>Generado: <b className="text-vida-blue">${totales.generado.toFixed(2)}</b></span>
            <span>Comisiones: <b className="text-green-600">${totales.comisiones.toFixed(2)}</b></span>
          </div>
        </div>

        <div className="overflow-auto flex-1 p-5">
          {loading ? (
            <p className="text-center text-gray-400 py-10 text-sm">Cargando...</p>
          ) : reps.length === 0 ? (
            <p className="text-center text-gray-400 py-10 text-sm">Sin repartidores registrados</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-gray-400 uppercase border-b">
                  <th className="pb-2 font-semibold">Repartidor</th>
                  <th className="pb-2 font-semibold text-center">Activos</th>
                  <th className="pb-2 font-semibold text-center">Próx. entrega</th>
                  <th className="pb-2 font-semibold text-center">Entregados</th>
                  <th className="pb-2 font-semibold text-right">Generado</th>
                  <th className="pb-2 font-semibold text-right">Comisión</th>
                  <th className="pb-2 font-semibold text-right">Debe rendir</th>
                </tr>
              </thead>
              <tbody>
                {reps.map(r => (
                  <tr key={r.idRepartidor} className="border-b border-gray-50 hover:bg-gray-50">
                    <td className="py-2.5">
                      <div className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full shrink-0 ${
                          r.PedidosActivos > 0 ? 'bg-orange-400'
                          : r.StatusRepartidor === 'DISPONIBLE' ? 'bg-green-500' : 'bg-gray-300'
                        }`}/>
                        <div>
                          <p className="font-semibold text-gray-800">{r.Nombre}</p>
                          <p className="text-[11px] text-gray-400">{r.Vehiculo || '—'}{r.Telefono ? ` · ${r.Telefono}` : ''}</p>
                        </div>
                      </div>
                    </td>
                    <td className="text-center">
                      {r.PedidosActivos > 0 ? (
                        <span className="inline-flex items-center justify-center bg-orange-100 text-orange-700 font-bold rounded-full px-2 py-0.5 text-xs">
                          {r.PedidosActivos}
                        </span>
                      ) : <span className="text-gray-300">—</span>}
                    </td>
                    <td className="text-center text-xs text-gray-500">
                      {r.ProximaEntrega
                        ? new Date(r.ProximaEntrega).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
                        : '—'}
                    </td>
                    <td className="text-center font-semibold text-gray-700">{r.Entregados || 0}</td>
                    <td className="text-right font-semibold text-vida-blue">${parseFloat(r.MontoGenerado || 0).toFixed(2)}</td>
                    <td className="text-right font-semibold text-green-600">${parseFloat(r.Comisiones || 0).toFixed(2)}</td>
                    <td className="text-right font-semibold text-amber-600">${parseFloat(r.SaldoPendiente || 0).toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

// ══════════════════════════════════════════════════════════════════════════
// PÁGINA PRINCIPAL
// ══════════════════════════════════════════════════════════════════════════
export default function Pedidos() {
  const { usuario } = useAuthStore();
  const puedeEscribir = ROLES_ESCRITURA.includes(usuario?.TipoUsuario);

  const [pedidos, setPedidos]         = useState([]);
  const [total, setTotal]             = useState(0);
  const [page, setPage]               = useState(1);
  const [filtStatus, setFiltStatus]   = useState('');
  const [filtCanal, setFiltCanal]     = useState('');
  const [filtRevision, setFiltRevision] = useState(false);
  const [revisionCount, setRevisionCount] = useState(0);
  const [repPendientes, setRepPendientes] = useState([]);
  const [modalReps, setModalReps] = useState(false);
  const [modalResumen, setModalResumen] = useState(false);
  const [loading, setLoading]         = useState(true);
  const [repartidores, setRepartidores] = useState([]);
  const [pedidoAbierto, setPedidoAbierto] = useState(null);
  const [wsVivo,        setWsVivo]        = useState(false);
  const intervalRef = useRef(null);
  const cargarRef   = useRef(null); // referencia estable para usar dentro del WS callback
  // Vista de tabla: orden y filas por página los resuelve el servidor
  const [vista, setVista]         = usePreferencia('vida_pedidos_vista', 'tarjetas');
  const [porPagina, setPorPagina] = usePreferencia('vida_pedidos_filas', 25);
  const [orden, setOrden]         = useState({ col: 'FechaAlta', dir: 'desc' });
  const enTabla = vista === 'tabla';
  const limite  = enTabla ? porPagina : 20;

  const cargar = useCallback(async (p = page) => {
    setLoading(true);
    try {
      const r = await api.get('/pedidos', {
        params: {
          page: p, limit: limite, status: filtStatus, canal: filtCanal,
          requiereRevision: filtRevision ? 1 : '',
          ...(enTabla ? { orden: orden.col, dir: orden.dir } : {}),
        },
      });
      setPedidos(r.data.data);
      setTotal(r.data.total);
    } finally {
      setLoading(false);
    }
  }, [page, filtStatus, filtCanal, filtRevision, limite, enTabla, orden]);

  // Contador de ventas por revisar (para el badge del filtro)
  const cargarRevisionCount = useCallback(async () => {
    try {
      const r = await api.get('/pedidos', { params: { page: 1, limit: 1, requiereRevision: 1 } });
      setRevisionCount(r.data.total || 0);
    } catch { /* sin permiso o sin red — el badge simplemente no se muestra */ }
  }, []);

  useEffect(() => { cargar(1); setPage(1); }, [filtStatus, filtCanal, filtRevision, vista, porPagina, orden]);
  useEffect(() => { cargar(page); }, [page]);
  useEffect(() => { cargarRevisionCount(); }, [cargarRevisionCount]);

  // Mantener referencia estable de cargar para el callback WS
  useEffect(() => { cargarRef.current = cargar; }, [cargar]);

  // ── WebSocket: actualizaciones en tiempo real ───────────────────────────
  const handleWsMensaje = useCallback((msg) => {
    if (msg.tipo === 'conectado') { setWsVivo(true); return; }
    if (msg.tipo === 'pedido:nuevo') {
      // Nuevo pedido llegó → recargar desde la página 1 con los filtros actuales
      cargarRef.current?.(1);
      setPage(1);
      // Las ventas offline sincronizadas pueden traer revisión pendiente
      if (msg.esOffline) cargarRevisionCount();
    } else if (msg.tipo === 'pedido:actualizado') {
      // Actualizar el status del pedido en la lista sin recargar todo
      setPedidos(prev => prev.map(p =>
        p.idPedido === msg.idPedido ? { ...p, Status: msg.StatusNuevo } : p
      ));
    }
  }, [cargarRevisionCount]);

  useWebSocket(handleWsMensaje, true);

  // Fallback: auto-refresh cada 60s por si acaso el WS cae
  useEffect(() => {
    intervalRef.current = setInterval(() => cargarRef.current?.(page), 60_000);
    return () => clearInterval(intervalRef.current);
  }, [page]);

  // Cargar repartidores aprobados + solicitudes pendientes
  const cargarRepartidores = useCallback(() => {
    api.get('/repartidores', { params: { statusAprobacion: 'APROBADO' } })
      .then(r => setRepartidores(r.data))
      .catch(() => {});
    api.get('/repartidores', { params: { statusAprobacion: 'PENDIENTE' } })
      .then(r => setRepPendientes(r.data || []))
      .catch(() => {});
  }, []);

  useEffect(() => { cargarRepartidores(); }, [cargarRepartidores]);

  async function resolverSolicitudRep(idRepartidor, aprobado) {
    try {
      await api.patch(`/repartidores/${idRepartidor}/aprobacion`, {
        StatusAprobacion: aprobado ? 'APROBADO' : 'RECHAZADO',
      });
      cargarRepartidores();
    } catch { /* recargar mostrará el estado real */ }
  }

  const pages = Math.ceil(total / limite);
  const activos = pedidos.filter(p => !['ENTREGADO','CANCELADO'].includes(p.Status));
  const terminados = pedidos.filter(p => ['ENTREGADO','CANCELADO'].includes(p.Status));

  const columnasTabla = [
    { id: 'idPedido', titulo: 'Pedido', ordenable: true, render: p => (
      <span className="font-bold text-gray-800 inline-flex items-center gap-1.5 whitespace-nowrap">
        #{p.idPedido}
        {!!p.RequiereRevision && <AlertTriangle size={13} className="text-amber-500" aria-label="Requiere revisión de stock"/>}
      </span>) },
    { id: 'Canal', titulo: 'Canal', ordenable: true, render: p => (
      <span className="text-xs text-gray-500 whitespace-nowrap">{p.Canal === 'APP' ? '📱 App' : '🖥️ POS'}</span>) },
    { id: 'Status', titulo: 'Estado', ordenable: true, render: p => <StatusBadge status={p.Status}/> },
    { id: 'StatusPago', titulo: 'Pago', ordenable: true, render: p => (
      <div className="whitespace-nowrap">
        <span className={`text-xs font-semibold ${STATUS_PAGO_CFG[p.StatusPago]?.color || 'text-gray-500'}`}>
          {STATUS_PAGO_CFG[p.StatusPago]?.label || p.StatusPago || '—'}
        </span>
        {p.MetodoPago && <p className="text-[11px] text-gray-400">{METODO_PAGO_LABEL[p.MetodoPago] || p.MetodoPago}</p>}
      </div>) },
    { id: 'NombreCliente', titulo: 'Cliente', ordenable: true, render: p => <span className="text-gray-700">{p.NombreCliente || '—'}</span> },
    { id: 'NombreRepartidor', titulo: 'Repartidor', ordenable: true, render: p => <span className="text-gray-600">{p.NombreRepartidor || '—'}</span> },
    { id: 'NombreSucursal', titulo: 'Tienda', ordenable: true, render: p => <span className="text-gray-600 whitespace-nowrap">{p.NombreSucursal || '—'}</span> },
    { id: 'TotalUSD', titulo: 'Total', ordenable: true, alinear: 'right', render: p => (
      <span className="font-bold text-vida-blue tabular-nums">${Number(p.TotalUSD).toFixed(2)}</span>) },
    { id: 'FechaAlta', titulo: 'Fecha', ordenable: true, render: p => (
      <span className="text-xs text-gray-500 whitespace-nowrap tabular-nums">
        {new Date(p.FechaAlta).toLocaleString([], { day: '2-digit', month: '2-digit', hour: 'numeric', minute: '2-digit' })}
      </span>) },
    { id: 'entrega', titulo: 'Entrega', render: p => (
      p.Status === 'NUEVO' && p.FechaExpiracion ? <Countdown fechaExpiracion={p.FechaExpiracion}/>
      : p.ETAEntrega && p.MinutosRestantes != null && p.MinutosRestantes >= 0 && !['ENTREGADO', 'CANCELADO'].includes(p.Status)
        ? <span className="text-xs font-semibold text-vida-blue whitespace-nowrap">~{p.MinutosRestantes} min</span>
        : <span className="text-gray-300">—</span>) },
  ];

  return (
    <div className="w-full p-6 max-w-6xl mx-auto">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="text-2xl font-black text-gray-900">Panel de Pedidos</h1>
          <p className="text-gray-500 text-sm mt-1">Monitorea y gestiona los pedidos en tiempo real</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Indicador WebSocket */}
          <div className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-full border ${
            wsVivo
              ? 'bg-green-50 border-green-200 text-green-700'
              : 'bg-gray-50 border-gray-200 text-gray-400'
          }`}>
            {wsVivo
              ? <><span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"/> En vivo</>
              : <><WifiOff size={12}/> Reconectando...</>
            }
          </div>
          <div className="flex bg-gray-100 p-1 rounded-xl" role="group" aria-label="Vista">
            {[['tarjetas', LayoutGrid, 'Tarjetas'], ['tabla', Table2, 'Tabla']].map(([v, Ic, txt]) => (
              <button key={v} onClick={() => setVista(v)} aria-pressed={vista === v}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  vista === v ? 'bg-white shadow text-vida-blue' : 'text-gray-500 hover:text-gray-700'}`}>
                <Ic size={14}/> {txt}
              </button>
            ))}
          </div>
          <button onClick={() => cargar(page)}
            className="flex items-center gap-2 text-sm text-gray-500 hover:text-vida-blue border border-gray-200 px-3 py-2 rounded-xl">
            <RefreshCw size={14}/> Actualizar
          </button>
        </div>
      </div>

      {/* Filtros */}
      <div className="flex gap-2 flex-wrap mb-6">
        {/* Por status: en el teléfono se desliza de lado */}
        <div className="flex gap-1 bg-gray-100 p-1 rounded-xl max-w-full overflow-x-auto">
          {[
            { v: '',           label: 'Todos' },
            { v: 'NUEVO',      label: 'Nuevos' },
            { v: 'PREPARANDO', label: 'Preparando' },
            { v: 'LISTO',      label: 'Listos' },
            { v: 'EN_CAMINO',  label: 'En camino' },
            { v: 'ENTREGADO',  label: 'Entregados' },
            { v: 'CANCELADO',  label: 'Cancelados' },
          ].map(f => (
            <button key={f.v} onClick={() => setFiltStatus(f.v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                filtStatus === f.v ? 'bg-white text-vida-blue shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}>
              {f.label}
            </button>
          ))}
        </div>

        {/* Por canal */}
        <div className="flex gap-1 bg-gray-100 p-1 rounded-xl">
          {[{ v: '', label: 'App + POS' }, { v: 'APP', label: '📱 App' }, { v: 'POS', label: '🖥️ POS' }].map(f => (
            <button key={f.v} onClick={() => setFiltCanal(f.v)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                filtCanal === f.v ? 'bg-white text-vida-blue shadow-sm' : 'text-gray-500 hover:text-gray-700'
              }`}>
              {f.label}
            </button>
          ))}
        </div>

        {/* Resumen de repartidores: activos, comisiones, generado */}
        <button onClick={() => setModalResumen(true)}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border bg-white border-gray-200 text-gray-600 hover:border-vida-blue hover:text-vida-blue transition-all">
          <Truck size={13}/>
          Repartidores
        </button>

        {/* Solicitudes de repartidores nuevas */}
        {puedeEscribir && repPendientes.length > 0 && (
          <button onClick={() => setModalReps(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100 transition-all">
            <Truck size={13}/>
            Repartidores por aprobar
            <span className="bg-blue-500 text-white rounded-full px-1.5 text-[10px] font-bold">
              {repPendientes.length}
            </span>
          </button>
        )}

        {/* Ventas offline que el servidor rechazó al sincronizar */}
        <BotonVentasRevision usuario={usuario} onCambio={() => { cargar(1); setPage(1); }} />

        {/* Ventas offline con stock insuficiente pendientes de revisión */}
        {(revisionCount > 0 || filtRevision) && (
          <button onClick={() => setFiltRevision(v => !v)}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
              filtRevision
                ? 'bg-amber-500 border-amber-500 text-white shadow-sm'
                : 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
            }`}>
            <AlertTriangle size={13}/>
            Por revisar
            {revisionCount > 0 && (
              <span className={`rounded-full px-1.5 text-[10px] font-bold ${
                filtRevision ? 'bg-white text-amber-600' : 'bg-amber-500 text-white'
              }`}>{revisionCount}</span>
            )}
          </button>
        )}
      </div>

      {enTabla ? (
        <TablaDatos
          etiqueta="Pedidos"
          columnas={columnasTabla}
          filas={pedidos}
          clave={p => p.idPedido}
          onFila={p => setPedidoAbierto(p.idPedido)}
          cargando={loading}
          orden={orden}
          onOrden={(col, dir) => setOrden({ col, dir })}
          paginacion={{ page, total, porPagina, onPage: setPage, onPorPagina: setPorPagina }}
          vacio={
            <div className="text-center py-12 text-gray-400">
              <ShoppingBag size={40} className="mx-auto mb-3 opacity-20"/>
              <p className="font-medium">No hay pedidos con estos filtros</p>
            </div>
          }
        />
      ) : loading ? (
        <p className="text-center text-gray-400 py-12">Cargando pedidos...</p>
      ) : pedidos.length === 0 ? (
        <div className="text-center py-16 text-gray-400">
          <ShoppingBag size={48} className="mx-auto mb-3 opacity-20"/>
          <p className="font-medium">No hay pedidos</p>
          <p className="text-sm mt-1">Los pedidos nuevos aparecerán aquí automáticamente</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Pedidos activos */}
          {activos.length > 0 && (
            <div>
              <h2 className="text-xs font-bold text-gray-500 uppercase mb-3">
                Activos ({activos.length})
              </h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {activos.map(p => {
                  const cfg = STATUS_CFG[p.Status] || {};
                  const Icon = cfg.icon || ShoppingBag;
                  return (
                    <div key={p.idPedido}
                      onClick={() => setPedidoAbierto(p.idPedido)}
                      className="bg-white border-2 border-gray-100 rounded-2xl p-4 cursor-pointer hover:border-vida-blue hover:shadow-md transition-all">
                      <div className="flex items-start justify-between mb-3">
                        <div>
                          <p className="font-bold text-gray-800 flex items-center gap-1.5">
                            #{p.idPedido}
                            {!!p.RequiereRevision && <AlertTriangle size={14} className="text-amber-500" title="Requiere revisión de stock"/>}
                          </p>
                          <p className="text-xs text-gray-400">{p.Canal === 'APP' ? '📱 App' : '🖥️ POS'}</p>
                        </div>
                        <StatusBadge status={p.Status}/>
                      </div>

                      {p.NombreCliente && (
                        <div className="flex items-center gap-1.5 mb-2">
                          <User size={12} className="text-gray-400"/>
                          <p className="text-sm text-gray-600 truncate">{p.NombreCliente}</p>
                        </div>
                      )}
                      {p.NombreRepartidor && (
                        <div className="flex items-center gap-1.5 mb-2">
                          <Truck size={12} className="text-gray-400"/>
                          <p className="text-sm text-gray-600 truncate">{p.NombreRepartidor}</p>
                        </div>
                      )}
                      {p.ETAEntrega && p.MinutosRestantes != null && p.MinutosRestantes >= 0 && (
                        <div className="flex items-center gap-1.5 mb-2">
                          <Clock size={12} className="text-vida-blue"/>
                          <p className="text-xs font-semibold text-vida-blue">
                            Entrega en ~{p.MinutosRestantes} min
                            <span className="text-gray-400 font-normal">
                              {' '}· {new Date(p.ETAEntrega).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}
                            </span>
                          </p>
                        </div>
                      )}

                      <div className="flex items-center justify-between mt-3 pt-3 border-t border-gray-100">
                        <span className="font-bold text-vida-blue">${Number(p.TotalUSD).toFixed(2)}</span>
                        <div className="flex items-center gap-2">
                          {p.FechaExpiracion && p.Status === 'NUEVO' && (
                            <Countdown fechaExpiracion={p.FechaExpiracion}/>
                          )}
                          <ChevronRight size={16} className="text-gray-300"/>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Pedidos terminados */}
          {terminados.length > 0 && (
            <div>
              <h2 className="text-xs font-bold text-gray-500 uppercase mb-3">
                Finalizados ({terminados.length})
              </h2>
              <div className="space-y-2">
                {terminados.map(p => (
                  <div key={p.idPedido}
                    onClick={() => setPedidoAbierto(p.idPedido)}
                    className="flex items-center justify-between bg-white border border-gray-100 rounded-xl px-4 py-3 cursor-pointer hover:shadow-sm transition-shadow">
                    <div className="flex items-center gap-3">
                      <StatusBadge status={p.Status}/>
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-gray-700">#{p.idPedido}</span>
                        {!!p.RequiereRevision && <AlertTriangle size={13} className="text-amber-500" title="Requiere revisión de stock"/>}
                        {p.NombreCliente && <span className="text-xs text-gray-400 ml-1">{p.NombreCliente}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-right">
                      <span className="text-sm font-bold text-gray-600">${Number(p.TotalUSD).toFixed(2)}</span>
                      <span className="text-xs text-gray-400">{new Date(p.FechaAlta).toLocaleTimeString()}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Paginación (la vista de tabla trae la suya) */}
      {!enTabla && pages > 1 && (
        <div className="flex items-center justify-between mt-6 text-sm text-gray-500">
          <span>{total} pedido(s)</span>
          <div className="flex gap-2">
            <button disabled={page === 1} onClick={() => setPage(p => p - 1)}
              className="px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-30">
              ← Anterior
            </button>
            <span className="px-3 py-1.5">{page} / {pages}</span>
            <button disabled={page === pages} onClick={() => setPage(p => p + 1)}
              className="px-3 py-1.5 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-30">
              Siguiente →
            </button>
          </div>
        </div>
      )}

      {/* Modal detalle */}
      {pedidoAbierto && (
        <ModalPedido
          idPedido={pedidoAbierto}
          puedeEscribir={puedeEscribir}
          repartidores={repartidores}
          onClose={() => setPedidoAbierto(null)}
          onActualizado={() => { cargar(page); cargarRevisionCount(); }}
        />
      )}

      {/* Modal: resumen de repartidores (comisiones y pedidos activos) */}
      {modalResumen && <ModalResumenRepartidores onClose={() => setModalResumen(false)}/>}

      {/* Modal: solicitudes de repartidores */}
      {modalReps && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between p-5 border-b">
              <h3 className="font-bold text-gray-800">Solicitudes de repartidores</h3>
              <button onClick={() => setModalReps(false)} className="text-gray-400 hover:text-gray-600">
                <X size={20}/>
              </button>
            </div>
            <div className="overflow-y-auto flex-1 p-5 space-y-3">
              {repPendientes.length === 0 ? (
                <p className="text-center text-gray-400 py-8 text-sm">Sin solicitudes pendientes 🎉</p>
              ) : repPendientes.map(r => (
                <div key={r.idRepartidor} className="flex items-center justify-between bg-gray-50 rounded-xl px-4 py-3">
                  <div>
                    <p className="text-sm font-semibold text-gray-800">{r.Nombre}</p>
                    <p className="text-xs text-gray-500">
                      📞 {r.Telefono || '—'}
                      {r.Vehiculo ? ` · 🛵 ${r.Vehiculo}` : ''}
                      {r.PlacaVehiculo ? ` · ${r.PlacaVehiculo}` : ''}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={() => resolverSolicitudRep(r.idRepartidor, true)}
                      className="flex items-center gap-1 bg-green-500 text-white text-xs px-3 py-1.5 rounded-lg hover:opacity-90">
                      <Check size={12}/> Aprobar
                    </button>
                    <button onClick={() => resolverSolicitudRep(r.idRepartidor, false)}
                      className="flex items-center gap-1 bg-red-500 text-white text-xs px-3 py-1.5 rounded-lg hover:opacity-90">
                      <X size={12}/> Rechazar
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
