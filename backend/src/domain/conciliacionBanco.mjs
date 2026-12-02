// Conciliación bancaria de los pagos electrónicos de la caja (Biopago, Pago
// Móvil, transferencia y Zelle). La tienda sube el listado de operaciones que
// descarga de su banco (o de la página de comercios de Biopago) y aquí se
// cruza referencia, monto y fecha con las ventas.
//
// Lo usan el servidor (al guardar y al conciliar) y el panel (para leer el
// Excel o CSV antes de subirlo), por eso no depende de nada más.
import { pagosElectronicos } from './pagoPos.mjs';

export const centavos = v => Math.round((Number(v) + Number.EPSILON) * 100) / 100;
export const MAX_MOVIMIENTOS_CARGA = 5000;
export const DIAS_TOLERANCIA = 3;

export const ESTADOS_CONCILIACION_BANCO = {
  CONFIRMADO:          'Confirmado en el banco',
  MONTO_DISTINTO:      'Referencia encontrada, monto distinto',
  REFERENCIA_DISTINTA: 'Monto encontrado, referencia distinta',
  NO_EN_BANCO:         'No aparece en el banco',
};

// ── Referencias ─────────────────────────────────────────────────────────────
// Los bancos muestran la referencia completa (12 dígitos o más) y la cajera a
// veces anota solo los últimos. Se compara por dígitos; si la referencia no
// trae dígitos suficientes, por letras y números.
export function normalizarReferencia(r) {
  const t = String(r ?? '').trim();
  const dig = t.replace(/\D/g, '');
  if (dig.length >= 4) return dig.replace(/^0+(?=\d{4})/, '');
  return t.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

// Igual o una termina con la otra (mínimo 4 caracteres en la corta)
export function referenciasCoinciden(a, b) {
  const x = normalizarReferencia(a), y = normalizarReferencia(b);
  if (!x || !y) return false;
  if (x === y) return true;
  const [corta, larga] = x.length <= y.length ? [x, y] : [y, x];
  return corta.length >= 4 && larga.endsWith(corta);
}

// ── Lectura del archivo del banco ───────────────────────────────────────────
// Montos venezolanos (1.848,71) y de otros formatos (1,848.71 · 1848.71).
export function numeroBanco(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let t = String(v ?? '').trim().replace(/\s|Bs\.?|USD|\$|VES/gi, '');
  if (!t) return null;
  let neg = false;
  if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
  if (t.endsWith('-')) { neg = true; t = t.slice(0, -1); }
  if (t.startsWith('-')) { neg = !neg; t = t.slice(1); }
  if (t.startsWith('+')) t = t.slice(1);
  const coma = t.lastIndexOf(','), punto = t.lastIndexOf('.');
  if (coma >= 0 && punto >= 0) {
    t = coma > punto ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  } else if (coma >= 0) {
    t = /,\d{1,2}$/.test(t) && (t.match(/,/g) || []).length === 1 ? t.replace(',', '.') : t.replace(/,/g, '');
  } else if (punto >= 0) {
    // Un solo punto con 3 dígitos detrás es separador de miles (1.848)
    if ((t.match(/\./g) || []).length > 1 || /^\d{1,3}\.\d{3}$/.test(t)) t = t.replace(/\./g, '');
  }
  if (!/^\d+(\.\d+)?$/.test(t)) return null;
  const n = Number(t);
  return neg ? -n : n;
}

const dos = n => String(n).padStart(2, '0');
// Fecha del movimiento como 'AAAA-MM-DD'. Admite fecha de Excel (número de
// serie), Date, 'dd/mm/aaaa', 'dd-mm-aa' y 'aaaa-mm-dd', con hora o sin ella.
export function fechaBanco(v) {
  if (v instanceof Date && !isNaN(v)) return `${v.getFullYear()}-${dos(v.getMonth() + 1)}-${dos(v.getDate())}`;
  if (typeof v === 'number' && v > 20000 && v < 80000) {
    const d = new Date(Math.round((v - 25569) * 86400000));
    return `${d.getUTCFullYear()}-${dos(d.getUTCMonth() + 1)}-${dos(d.getUTCDate())}`;
  }
  const t = String(v ?? '').trim();
  let m = t.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  let a, mes, d;
  if (m) [, a, mes, d] = m;
  else if ((m = t.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/))) { [, d, mes, a] = m; if (a.length === 2) a = `20${a}`; }
  else return null;
  const f = new Date(Date.UTC(+a, +mes - 1, +d));
  if (f.getUTCMonth() !== +mes - 1 || f.getUTCDate() !== +d) return null;
  return `${a}-${dos(mes)}-${dos(d)}`;
}

const sinAcentos = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const COLUMNAS = {
  Fecha:       ['fecha', 'fecha operacion', 'fecha valor', 'fecha transaccion', 'date'],
  Referencia:  ['referencia', 'ref', 'ref.', 'nro referencia', 'numero de referencia', 'n referencia', 'nro. referencia', 'numero referencia', 'nro de operacion', 'numero de operacion', 'operacion', 'nro', 'reference', 'confirmation', 'numero de confirmacion'],
  Monto:       ['monto', 'importe', 'monto bs', 'monto (bs)', 'monto bs.', 'amount', 'monto operacion'],
  Credito:     ['credito', 'creditos', 'abono', 'abonos', 'haber', 'ingreso', 'ingresos', 'deposito'],
  Debito:      ['debito', 'debitos', 'cargo', 'cargos', 'debe', 'egreso', 'egresos', 'retiro'],
  Descripcion: ['descripcion', 'concepto', 'detalle', 'description', 'motivo', 'observacion'],
};
// Índice de cada columna a partir de los encabezados (o null si no está)
export function detectarColumnas(encabezados) {
  const h = (encabezados || []).map(sinAcentos);
  const res = {};
  for (const [campo, nombres] of Object.entries(COLUMNAS)) {
    let i = h.findIndex(x => nombres.includes(x));
    if (i < 0) i = h.findIndex(x => x && nombres.some(n => n.length > 3 && x.startsWith(n)));
    res[campo] = i >= 0 ? i : null;
  }
  return res;
}
const columnasUtiles = c => c.Fecha != null && c.Referencia != null && (c.Monto != null || c.Credito != null);

// filas: arreglo de arreglos (hoja de Excel o CSV). Busca la fila de
// encabezados en las primeras 30 y devuelve solo los ingresos (montos > 0).
export function leerMovimientos(filas, columnas = null) {
  const lista = filas || [];
  let inicio = 0, col = columnas;
  if (!col) {
    for (let i = 0; i < Math.min(30, lista.length); i++) {
      const c = detectarColumnas(lista[i]);
      if (columnasUtiles(c)) { col = c; inicio = i + 1; break; }
    }
  }
  if (!col || !columnasUtiles(col))
    return { error: 'No encontré las columnas Fecha, Referencia y Monto en el archivo', movimientos: [], descartadas: 0 };
  const movimientos = [];
  let descartadas = 0, egresos = 0;
  for (const f of lista.slice(inicio)) {
    if (!f || f.every(x => String(x ?? '').trim() === '')) continue;
    const fecha = fechaBanco(f[col.Fecha]);
    const ref = String(f[col.Referencia] ?? '').trim();
    let monto = col.Credito != null ? numeroBanco(f[col.Credito]) : null;
    if ((monto == null || monto === 0) && col.Monto != null) monto = numeroBanco(f[col.Monto]);
    if (col.Credito != null && (monto == null || monto === 0) && col.Debito != null && numeroBanco(f[col.Debito])) { egresos++; continue; }
    if (monto != null && monto < 0) { egresos++; continue; }
    if (!fecha || !ref || !monto) { descartadas++; continue; }
    movimientos.push({ Fecha: fecha, Referencia: ref.slice(0, 40), Monto: centavos(monto),
      Descripcion: col.Descripcion != null ? String(f[col.Descripcion] ?? '').trim().slice(0, 200) || null : null });
  }
  return { movimientos, descartadas, egresos, columnas: col };
}

// ── Cruce con las ventas ────────────────────────────────────────────────────
// Fecha de la venta en Venezuela (UTC-4) como 'AAAA-MM-DD'
export function fechaLocal(fecha) {
  const d = new Date(new Date(fecha).getTime() - 4 * 3600000);
  return d.toISOString().slice(0, 10);
}
const dias = (a, b) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000;

// Cada pago electrónico de las ventas: [{idPedido, Fecha, Forma, Nombre,
// Moneda, Monto, Referencia}]
export function pagosDeVentas(ventas) {
  const res = [];
  for (const v of ventas || [])
    pagosElectronicos(v.PagoMonedaJSON).forEach((e, i) =>
      res.push({ idPedido: Number(v.idPedido), Linea: i, Fecha: v.FechaAlta, Dia: fechaLocal(v.FechaAlta), ...e }));
  return res;
}

// pagos: de pagosDeVentas. movimientos: [{idMovimiento, Fecha 'AAAA-MM-DD',
// Referencia, Monto, Moneda}]. Cada movimiento sirve a un solo pago.
export function conciliar(pagos, movimientos, { diasTolerancia = DIAS_TOLERANCIA } = {}) {
  const usados = new Set();
  const cerca = (p, m) => m.Moneda === p.Moneda && dias(p.Dia, m.Fecha) <= diasTolerancia;
  const filas = pagos.map(p => ({ ...p, Estado: 'NO_EN_BANCO', Movimiento: null }));
  const exacto = (p, m) => normalizarReferencia(p.Referencia) === normalizarReferencia(m.Referencia);
  const mismoMonto = (p, m) => Math.abs(centavos(p.Monto) - centavos(m.Monto)) < 0.005;
  // Pasadas de la más segura a la menos: referencia igual y monto igual,
  // referencia por terminación y monto igual, referencia sola, monto solo.
  const pasadas = [
    ['CONFIRMADO', (p, m) => exacto(p, m) && mismoMonto(p, m)],
    ['CONFIRMADO', (p, m) => referenciasCoinciden(p.Referencia, m.Referencia) && mismoMonto(p, m)],
    ['MONTO_DISTINTO', (p, m) => referenciasCoinciden(p.Referencia, m.Referencia)],
  ];
  for (const [estado, regla] of pasadas) {
    for (const f of filas) {
      if (f.Movimiento) continue;
      const m = movimientos.find(m => !usados.has(m.idMovimiento) && cerca(f, m) && regla(f, m));
      if (m) { usados.add(m.idMovimiento); f.Movimiento = m; f.Estado = estado; }
    }
  }
  // Monto exacto el mismo día con una sola opción: posible error al anotar
  // la referencia. Solo se sugiere, no se da por confirmado.
  for (const f of filas) {
    if (f.Movimiento) continue;
    const opciones = movimientos.filter(m => !usados.has(m.idMovimiento) && m.Moneda === f.Moneda && m.Fecha === f.Dia && mismoMonto(f, m));
    if (opciones.length === 1) { usados.add(opciones[0].idMovimiento); f.Movimiento = opciones[0]; f.Estado = 'REFERENCIA_DISTINTA'; }
  }
  // Misma referencia en dos ventas: posible pago reutilizado
  const porRef = new Map();
  for (const f of filas) {
    const k = `${f.Moneda}|${normalizarReferencia(f.Referencia)}`;
    if (!normalizarReferencia(f.Referencia)) continue;
    porRef.set(k, [...(porRef.get(k) || []), f.idPedido]);
  }
  for (const f of filas) {
    const otros = (porRef.get(`${f.Moneda}|${normalizarReferencia(f.Referencia)}`) || []).filter(id => id !== f.idPedido);
    f.ReferenciaRepetida = otros.length ? [...new Set(otros)] : null;
    if (f.Movimiento) f.Diferencia = centavos(f.Movimiento.Monto - f.Monto);
  }
  const sinVenta = movimientos.filter(m => !usados.has(m.idMovimiento));

  const totales = {};
  for (const e of Object.keys(ESTADOS_CONCILIACION_BANCO)) totales[e] = { Pagos: 0, VES: 0, USD: 0 };
  for (const f of filas) { const t = totales[f.Estado]; t.Pagos++; t[f.Moneda] = centavos((t[f.Moneda] || 0) + f.Monto); }
  const sinVentaTot = { Movimientos: sinVenta.length, VES: 0, USD: 0 };
  for (const m of sinVenta) sinVentaTot[m.Moneda] = centavos((sinVentaTot[m.Moneda] || 0) + m.Monto);
  const repetidas = filas.filter(f => f.ReferenciaRepetida).length;
  return {
    filas: filas.map(f => ({ ...f, EstadoLabel: ESTADOS_CONCILIACION_BANCO[f.Estado] })),
    sinVenta, totales, sinVentaTot, repetidas,
    atencion: filas.length - totales.CONFIRMADO.Pagos + repetidas,
  };
}
