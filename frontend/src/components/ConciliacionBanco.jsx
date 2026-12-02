// Conciliación bancaria de los pagos electrónicos de la caja: Biopago, Pago
// Móvil, transferencia y Zelle. La tienda sube el listado de operaciones de
// su banco (Excel o CSV) y el sistema lo cruza con las ventas por referencia,
// monto y fecha. Reglas en backend/src/domain/conciliacionBanco.mjs.
import { useState, useEffect, useCallback, useRef } from 'react';
import { Landmark, Upload, RefreshCw, AlertTriangle, CheckCircle2, XCircle, HelpCircle, Trash2, Percent, X, FileSpreadsheet } from 'lucide-react';
import api from '../services/api.js';
import { useAuthStore } from '../store/authStore.js';
import { hoyCaracas } from '../utils/fechas.js';
import { simbolo } from '../utils/monedas.js';
import { leerMovimientos, MAX_MOVIMIENTOS_CARGA } from '../../../backend/src/domain/conciliacionBanco.mjs';

const ROLES_TIENDA = ['ADMIN', 'SUPERVISOR', 'CAJERO', 'CASHIER'];
const FMT = v => Number(v || 0).toLocaleString('es-VE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const monto = (v, m) => `${FMT(v)} ${simbolo(m)}`;
const fechaHora = f => new Date(f).toLocaleString('es-VE', { timeZone: 'America/Caracas', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const fechaCorta = f => f ? `${f.slice(8, 10)}/${f.slice(5, 7)}/${f.slice(0, 4)}` : '—';
const montosPorMoneda = t => [t.VES ? monto(t.VES, 'VES') : null, t.USD ? monto(t.USD, 'USD') : null].filter(Boolean).join(' · ') || '—';
const campo = 'text-sm border border-gray-200 rounded-xl px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-vida-blue/30';

const ESTADO = {
  CONFIRMADO:          { label: 'Confirmado',            cls: 'bg-green-100 text-green-700',  icon: CheckCircle2 },
  MONTO_DISTINTO:      { label: 'Monto distinto',        cls: 'bg-amber-100 text-amber-800',  icon: HelpCircle },
  REFERENCIA_DISTINTA: { label: 'Referencia distinta',   cls: 'bg-amber-100 text-amber-800',  icon: HelpCircle },
  NO_EN_BANCO:         { label: 'No está en el banco',   cls: 'bg-red-100 text-red-700',      icon: XCircle },
};

function Tarjeta({ titulo, valor, sub, color, activo, onClick }) {
  const tonos = { green: 'text-green-700', amber: 'text-amber-700', red: 'text-red-700', purple: 'text-purple-700' };
  return (
    <button type="button" onClick={onClick} aria-pressed={activo}
      className={`text-left bg-white rounded-2xl p-4 border shadow-sm transition ${activo ? 'border-vida-blue ring-2 ring-vida-blue/20' : 'border-gray-100 hover:border-gray-200'}`}>
      <p className="text-xs font-semibold text-gray-500">{titulo}</p>
      <p className={`text-2xl font-black ${tonos[color]}`}>{valor}</p>
      <p className="text-xs text-gray-500 mt-0.5">{sub}</p>
    </button>
  );
}

export default function ConciliacionBanco({ filtros }) {
  const { usuario } = useAuthStore();
  const esTienda = ROLES_TIENDA.includes(usuario?.TipoUsuario);
  const puedeConfigurar = usuario?.TipoUsuario !== 'SUPERVISOR';
  const [pv, setPv] = useState(esTienda ? String(usuario?.idPuntoVenta || '') : '');
  const [rango, setRango] = useState({ ini: hoyCaracas(-6), fin: hoyCaracas() });
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState('');
  const [filtro, setFiltro] = useState('');
  const [pendiente, setPendiente] = useState(null);   // archivo leído, aún sin subir
  const [subiendo, setSubiendo] = useState(false);
  const [aviso, setAviso] = useState('');
  const [cargas, setCargas] = useState([]);
  const [verCargas, setVerCargas] = useState(false);
  const [comisiones, setComisiones] = useState(null); // modal abierto si no es null
  const inputArchivo = useRef(null);

  const cargar = useCallback(async () => {
    if (!pv) { setDatos(null); return; }
    setCargando(true); setError('');
    try {
      const [r, c] = await Promise.all([
        api.get('/conciliacion/banco', { params: { idPuntoVenta: pv, fechaInicio: rango.ini, fechaFin: rango.fin } }),
        api.get('/conciliacion/banco/cargas', { params: { idPuntoVenta: pv } }),
      ]);
      setDatos(r.data); setCargas(c.data.cargas || []);
    } catch (e) {
      setError(e.response?.data?.error || 'No se pudo cargar la conciliación'); setDatos(null);
    } finally { setCargando(false); }
  }, [pv, rango]);
  useEffect(() => { cargar(); }, [cargar]);

  async function leerArchivo(file) {
    if (!file) return;
    setError(''); setAviso(''); setPendiente(null);
    try {
      const XLSX = await import('xlsx');
      // raw: el CSV conserva las fechas como texto (dd/mm/aaaa), sin que se
      // interpreten al estilo de EE. UU.
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array', raw: true });
      const hoja = wb.Sheets[wb.SheetNames[0]];
      const r = leerMovimientos(XLSX.utils.sheet_to_json(hoja, { header: 1, defval: '', raw: true }));
      if (r.error) { setError(`${r.error}. Revisa que sea el listado de operaciones del banco en Excel o CSV.`); return; }
      if (!r.movimientos.length) { setError('El archivo no trae ingresos (abonos) que conciliar.'); return; }
      if (r.movimientos.length > MAX_MOVIMIENTOS_CARGA) { setError(`El archivo trae ${r.movimientos.length} movimientos; el máximo es ${MAX_MOVIMIENTOS_CARGA}. Descárgalo por menos días.`); return; }
      const fechas = r.movimientos.map(m => m.Fecha).sort();
      // Zelle viene en dólares; el resto de los bancos, en bolívares
      const esZelle = /zelle/i.test(file.name);
      setPendiente({ archivo: file.name, ...r, desde: fechas[0], hasta: fechas[fechas.length - 1], moneda: esZelle ? 'USD' : 'VES' });
    } catch {
      setError('No se pudo leer el archivo. Usa el Excel (.xlsx o .xls) o CSV que descargas del banco.');
    } finally {
      if (inputArchivo.current) inputArchivo.current.value = '';
    }
  }

  async function subir() {
    setSubiendo(true); setError('');
    try {
      const { data } = await api.post('/conciliacion/banco/carga', {
        idPuntoVenta: Number(pv), Moneda: pendiente.moneda, ArchivoNombre: pendiente.archivo, Movimientos: pendiente.movimientos,
      });
      setAviso(data.Nuevos
        ? `Listo: ${data.Nuevos} movimientos nuevos${data.Repetidos ? ` (${data.Repetidos} ya estaban cargados)` : ''}.`
        : data.mensaje || 'Esos movimientos ya estaban cargados.');
      // Muestra el periodo del archivo si quedó fuera del rango elegido
      if (pendiente.desde < rango.ini || pendiente.hasta > rango.fin) setRango({ ini: pendiente.desde, fin: pendiente.hasta });
      setPendiente(null);
      if (!(pendiente.desde < rango.ini || pendiente.hasta > rango.fin)) cargar();
    } catch (e) {
      setError(e.response?.data?.error || 'No se pudo subir el archivo');
    } finally { setSubiendo(false); }
  }

  async function quitarCarga(c) {
    if (!window.confirm(`¿Quitar el archivo «${c.ArchivoNombre || 'sin nombre'}» y sus ${c.Movimientos} movimientos? Las ventas que confirmaba volverán a quedar sin confirmar.`)) return;
    try { await api.delete(`/conciliacion/banco/carga/${c.idCarga}`); cargar(); }
    catch (e) { setError(e.response?.data?.error || 'No se pudo quitar el archivo'); }
  }

  async function abrirComisiones() {
    try { const { data } = await api.get('/conciliacion/comisiones', { params: { idPuntoVenta: pv } }); setComisiones(data.comisiones.map(c => ({ ...c, Pct: String(c.Pct) }))); }
    catch (e) { setError(e.response?.data?.error || 'No se pudieron leer las comisiones'); }
  }
  async function guardarComisiones() {
    try {
      await api.put('/conciliacion/comisiones', { idPuntoVenta: Number(pv), Comisiones: Object.fromEntries(comisiones.map(c => [c.Forma, Number(c.Pct || 0)])) });
      setComisiones(null); setAviso('Comisiones guardadas.'); cargar();
    } catch (e) { setError(e.response?.data?.error || 'No se pudieron guardar las comisiones'); }
  }

  const t = datos?.totales;
  const porRevisar = t ? t.MONTO_DISTINTO.Pagos + t.REFERENCIA_DISTINTA.Pagos : 0;
  const filas = (datos?.filas || []).filter(f => !filtro
    || (filtro === 'REVISAR' ? ['MONTO_DISTINTO', 'REFERENCIA_DISTINTA'].includes(f.Estado) : filtro === 'REPETIDA' ? f.ReferenciaRepetida : f.Estado === filtro));
  const elegir = e => setFiltro(f => (f === e ? '' : e));
  const tiendas = filtros?.sucursales || [];

  return (
    <div className="space-y-5">
      {/* Filtros y acciones */}
      <div className="bg-white rounded-2xl p-4 border border-gray-100 shadow-sm space-y-3">
        <div className="flex items-start gap-3">
          <Landmark size={22} className="text-vida-blue shrink-0 mt-0.5" />
          <p className="text-sm text-gray-600">
            Sube el listado de operaciones que descargas del banco (o de la página de comercios de Biopago) y el sistema
            revisa que cada Biopago, Pago Móvil, transferencia y Zelle de la caja haya llegado, por referencia, monto y fecha.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 items-end">
          {!esTienda && (
            <label className="text-xs font-semibold text-gray-500">Tienda
              <select value={pv} onChange={e => { setPv(e.target.value); setPendiente(null); }} className={`${campo} block mt-1 max-w-[16rem]`}>
                <option value="">Elige la tienda…</option>
                {tiendas.map(s => <option key={s.idPuntoVenta} value={s.idPuntoVenta}>{s.NombrePuntoVenta}</option>)}
              </select>
            </label>
          )}
          <label className="text-xs font-semibold text-gray-500">Ventas desde
            <input type="date" value={rango.ini} onChange={e => setRango(r => ({ ...r, ini: e.target.value }))} className={`${campo} block mt-1`} />
          </label>
          <label className="text-xs font-semibold text-gray-500">Hasta
            <input type="date" value={rango.fin} onChange={e => setRango(r => ({ ...r, fin: e.target.value }))} className={`${campo} block mt-1`} />
          </label>
          <button onClick={cargar} disabled={cargando || !pv}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 text-gray-700 text-sm font-semibold rounded-xl disabled:opacity-40">
            <RefreshCw size={14} className={cargando ? 'animate-spin' : ''} /> Actualizar
          </button>
          <input ref={inputArchivo} type="file" accept=".xlsx,.xls,.csv,.txt" className="hidden" onChange={e => leerArchivo(e.target.files?.[0])} />
          <button onClick={() => inputArchivo.current?.click()} disabled={!pv}
            className="flex items-center gap-2 px-4 py-2 bg-vida-blue hover:bg-vida-blue/90 text-white text-sm font-semibold rounded-xl disabled:opacity-40">
            <Upload size={14} /> Subir archivo del banco
          </button>
          {puedeConfigurar && (
            <button onClick={abrirComisiones} disabled={!pv}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-200 text-gray-700 text-sm font-semibold rounded-xl disabled:opacity-40">
              <Percent size={14} /> Comisiones del banco
            </button>
          )}
        </div>
        {!pv && <p className="text-xs text-gray-500">Elige una tienda: cada tienda concilia con su propia cuenta de banco.</p>}
      </div>

      {error && <div role="alert" className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-sm flex items-center gap-2"><AlertTriangle size={16} className="shrink-0" /> {error}</div>}
      {aviso && <div role="status" className="bg-green-50 border border-green-200 text-green-800 rounded-xl px-4 py-3 text-sm flex items-center justify-between gap-2"><span>{aviso}</span><button onClick={() => setAviso('')} aria-label="Cerrar aviso"><X size={16} /></button></div>}

      {/* Archivo leído: revisar y subir */}
      {pendiente && (
        <div className="bg-white rounded-2xl p-4 border-2 border-vida-blue/30 shadow-sm space-y-3">
          <div className="flex items-start gap-2">
            <FileSpreadsheet size={20} className="text-vida-green shrink-0 mt-0.5" />
            <div className="min-w-0">
              <p className="font-bold text-gray-800 break-words">{pendiente.archivo}</p>
              <p className="text-sm text-gray-600">{pendiente.movimientos.length} ingresos del {fechaCorta(pendiente.desde)} al {fechaCorta(pendiente.hasta)}
                {pendiente.egresos ? ` · ${pendiente.egresos} egresos (no se usan)` : ''}
                {pendiente.descartadas ? ` · ${pendiente.descartadas} filas sin fecha, referencia o monto` : ''}</p>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-gray-500"><th className="py-1 pr-3">Fecha</th><th className="py-1 pr-3">Referencia</th><th className="py-1 pr-3 text-right">Monto</th><th className="py-1">Descripción</th></tr></thead>
              <tbody>{pendiente.movimientos.slice(0, 5).map((m, i) => (
                <tr key={i} className="border-t border-gray-100"><td className="py-1 pr-3 whitespace-nowrap">{fechaCorta(m.Fecha)}</td><td className="py-1 pr-3 font-mono">{m.Referencia}</td>
                  <td className="py-1 pr-3 text-right whitespace-nowrap">{FMT(m.Monto)}</td><td className="py-1 text-gray-500 truncate max-w-[12rem]">{m.Descripcion || ''}</td></tr>))}
              </tbody>
            </table>
            {pendiente.movimientos.length > 5 && <p className="text-xs text-gray-400 mt-1">… y {pendiente.movimientos.length - 5} más</p>}
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm font-semibold text-gray-700">Los montos están en:</span>
            {[['VES', 'Bolívares (Bs)'], ['USD', 'Dólares ($, Zelle)']].map(([m, l]) => (
              <label key={m} className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-sm cursor-pointer ${pendiente.moneda === m ? 'border-vida-blue bg-blue-50' : 'border-gray-200'}`}>
                <input type="radio" checked={pendiente.moneda === m} onChange={() => setPendiente(p => ({ ...p, moneda: m }))} /> {l}
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={subir} disabled={subiendo} className="px-4 py-2 bg-vida-green text-white text-sm font-bold rounded-xl disabled:opacity-40">{subiendo ? 'Subiendo…' : 'Guardar movimientos'}</button>
            <button onClick={() => setPendiente(null)} disabled={subiendo} className="px-4 py-2 border border-gray-200 text-gray-600 text-sm font-semibold rounded-xl">Cancelar</button>
          </div>
          <p className="text-xs text-gray-500">Si vuelves a subir días que ya estaban, los movimientos repetidos se omiten.</p>
        </div>
      )}

      {cargando && !datos && <p className="text-sm text-gray-500">Cargando…</p>}

      {datos && (
        <>
          {datos.sinMovimientos && (
            <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl px-4 py-3 text-sm">
              Todavía no hay movimientos del banco para estas fechas: sube el archivo del banco para confirmar los pagos.
            </div>
          )}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Tarjeta titulo="Confirmados en el banco" valor={t.CONFIRMADO.Pagos} sub={montosPorMoneda(t.CONFIRMADO)} color="green"
              activo={filtro === 'CONFIRMADO'} onClick={() => elegir('CONFIRMADO')} />
            <Tarjeta titulo="Por revisar" valor={porRevisar} sub="Monto o referencia no coinciden" color="amber"
              activo={filtro === 'REVISAR'} onClick={() => elegir('REVISAR')} />
            <Tarjeta titulo="No están en el banco" valor={t.NO_EN_BANCO.Pagos} sub={montosPorMoneda(t.NO_EN_BANCO)} color="red"
              activo={filtro === 'NO_EN_BANCO'} onClick={() => elegir('NO_EN_BANCO')} />
            <Tarjeta titulo="Referencias repetidas" valor={datos.repetidas} sub="La misma referencia en varias ventas" color="purple"
              activo={filtro === 'REPETIDA'} onClick={() => elegir('REPETIDA')} />
          </div>

          {/* Pagos de la caja */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm">
            <div className="px-4 py-3 border-b border-gray-100 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-gray-800">Pagos electrónicos de la caja {filtro && <span className="text-xs font-semibold text-vida-blue">· filtrados</span>}</h3>
              {filtro && <button onClick={() => setFiltro('')} className="text-xs font-semibold text-vida-blue">Ver todos</button>}
            </div>
            {filas.length === 0
              ? <p className="p-4 text-sm text-gray-500">{datos.filas.length ? 'Ninguno con este filtro.' : 'No hubo pagos electrónicos en la caja en estas fechas.'}</p>
              : <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-xs text-gray-500 text-left">
                    <tr><th className="px-4 py-2">Venta</th><th className="px-4 py-2">Forma</th><th className="px-4 py-2">Referencia</th>
                      <th className="px-4 py-2 text-right">Monto</th><th className="px-4 py-2">En el banco</th><th className="px-4 py-2">Estado</th></tr>
                  </thead>
                  <tbody>
                    {filas.map(f => {
                      const e = ESTADO[f.Estado], Icono = e.icon;
                      return (
                        <tr key={`${f.idPedido}-${f.Linea}`} className="border-t border-gray-100 align-top">
                          <td className="px-4 py-2 whitespace-nowrap"><b>#{f.idPedido}</b><span className="block text-xs text-gray-500">{fechaHora(f.Fecha)}</span></td>
                          <td className="px-4 py-2 whitespace-nowrap">{f.Nombre}</td>
                          <td className="px-4 py-2 font-mono whitespace-nowrap">{f.Referencia || '—'}
                            {f.ReferenciaRepetida && <span className="block text-xs font-sans text-purple-700">También en #{f.ReferenciaRepetida.join(', #')}</span>}</td>
                          <td className="px-4 py-2 text-right whitespace-nowrap">{monto(f.Monto, f.Moneda)}
                            {f.Neto != null && <span className="block text-xs text-gray-500">neto {FMT(f.Neto)}</span>}</td>
                          <td className="px-4 py-2 whitespace-nowrap">{f.Movimiento
                            ? <><span className="font-mono">{f.Movimiento.Referencia}</span><span className="block text-xs text-gray-500">{fechaCorta(f.Movimiento.Fecha)} · {monto(f.Movimiento.Monto, f.Movimiento.Moneda)}
                              {f.Diferencia ? <b className="text-amber-700"> ({f.Diferencia > 0 ? '+' : ''}{FMT(f.Diferencia)})</b> : null}</span></>
                            : <span className="text-gray-400">—</span>}</td>
                          <td className="px-4 py-2"><span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-semibold whitespace-nowrap ${e.cls}`}><Icono size={12} /> {e.label}</span></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>}
            <p className="px-4 py-3 text-xs text-gray-500 border-t border-gray-100">
              <b>Monto distinto:</b> el banco tiene esa referencia con otro monto. <b>Referencia distinta:</b> el mismo monto llegó ese día con otra referencia (quizá se anotó mal).
              {' '}<b>No está en el banco:</b> no llegó, se anotó mal o falta subir ese día. Se aceptan referencias cortas si coinciden con el final de la del banco.
            </p>
          </div>

          {/* Lo que está en el banco y no corresponde a ninguna venta */}
          {datos.sinVenta.length > 0 && (
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm">
              <div className="px-4 py-3 border-b border-gray-100">
                <h3 className="font-bold text-gray-800">En el banco sin venta en la caja ({datos.sinVenta.length})</h3>
                <p className="text-xs text-gray-500">Ingresos que no se cruzaron con ninguna venta: pedidos de la app, depósitos u otros cobros. {montosPorMoneda(datos.sinVentaTot)}</p>
              </div>
              <div className="overflow-x-auto max-h-80">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-xs text-gray-500 text-left sticky top-0"><tr><th className="px-4 py-2">Fecha</th><th className="px-4 py-2">Referencia</th><th className="px-4 py-2 text-right">Monto</th><th className="px-4 py-2">Descripción</th></tr></thead>
                  <tbody>{datos.sinVenta.map(m => (
                    <tr key={m.idMovimiento} className="border-t border-gray-100"><td className="px-4 py-2 whitespace-nowrap">{fechaCorta(m.Fecha)}</td><td className="px-4 py-2 font-mono">{m.Referencia}</td>
                      <td className="px-4 py-2 text-right whitespace-nowrap">{monto(m.Monto, m.Moneda)}</td><td className="px-4 py-2 text-gray-500">{m.Descripcion || ''}</td></tr>))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Archivos subidos */}
          <div className="bg-white rounded-2xl border border-gray-100 shadow-sm">
            <button onClick={() => setVerCargas(v => !v)} aria-expanded={verCargas} className="w-full px-4 py-3 flex items-center justify-between text-left">
              <span className="font-bold text-gray-800">Archivos del banco subidos ({cargas.length})</span>
              <span className="text-xs font-semibold text-vida-blue">{verCargas ? 'Ocultar' : 'Ver'}</span>
            </button>
            {verCargas && (cargas.length === 0
              ? <p className="px-4 pb-4 text-sm text-gray-500">Aún no se ha subido ningún archivo de esta tienda.</p>
              : <ul className="divide-y divide-gray-100 border-t border-gray-100">
                {cargas.map(c => (
                  <li key={c.idCarga} className="px-4 py-2 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-gray-700 truncate">{c.ArchivoNombre || 'Archivo'} <span className="text-xs text-gray-500">({simbolo(c.Moneda)})</span></p>
                      <p className="text-xs text-gray-500">{fechaCorta(c.FechaDesde)} al {fechaCorta(c.FechaHasta)} · {c.Movimientos} movimientos · subido {fechaHora(c.FechaAlta)}</p>
                    </div>
                    <button onClick={() => quitarCarga(c)} className="p-2 text-gray-400 hover:text-red-600" aria-label={`Quitar ${c.ArchivoNombre || 'archivo'}`}><Trash2 size={16} /></button>
                  </li>
                ))}
              </ul>)}
          </div>
        </>
      )}

      {/* Comisiones del banco por forma de pago */}
      {comisiones && (
        <div className="fixed inset-0 bg-black/50 flex items-end sm:items-center justify-center z-50 sm:p-4" role="dialog" aria-modal="true" aria-label="Comisiones del banco">
          <div className="bg-white rounded-t-3xl sm:rounded-2xl p-5 w-full max-w-md space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-black text-lg text-gray-800">Comisiones del banco</h3>
                <p className="text-xs text-gray-500">El % que cobra el banco en esta tienda por cada forma de pago. Sirve para ver en el cierre de caja y aquí lo que llega neto.</p>
              </div>
              <button onClick={() => setComisiones(null)} aria-label="Cerrar"><X size={18} /></button>
            </div>
            {comisiones.map((c, i) => (
              <label key={c.Forma} className="flex items-center justify-between gap-3 text-sm font-semibold text-gray-700">
                <span>{c.Nombre} <span className="text-xs font-normal text-gray-500">({simbolo(c.Moneda)})</span></span>
                <span className="flex items-center gap-1">
                  <input type="number" inputMode="decimal" min="0" max="20" step="0.01" value={c.Pct}
                    onChange={e => setComisiones(l => l.map((x, j) => (j === i ? { ...x, Pct: e.target.value } : x)))}
                    className={`${campo} w-24 text-right`} /> %
                </span>
              </label>
            ))}
            <div className="flex gap-2">
              <button onClick={guardarComisiones} className="flex-1 px-4 py-2.5 bg-vida-green text-white text-sm font-bold rounded-xl">Guardar</button>
              <button onClick={() => setComisiones(null)} className="px-4 py-2.5 border border-gray-200 text-gray-600 text-sm font-semibold rounded-xl">Cancelar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
