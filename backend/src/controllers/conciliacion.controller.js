// src/controllers/conciliacion.controller.js
// Conciliación bancaria de los pagos electrónicos de la caja (Biopago, Pago
// Móvil, transferencia, Zelle), comisiones del banco por forma de pago y aviso
// de referencia repetida al cobrar. Reglas en domain/conciliacionBanco.mjs.
import { getPool, sql } from '../db/sqlserver.js';
import { tiendaEnAlcance, ROLES_TIENDA } from '../services/alcance.service.js';
import { registrarAuditoria } from '../services/audit.service.js';
import { FORMAS_ELECTRONICAS, pagosElectronicos, conComision } from '../services/pagoPos.service.js';
import {
  conciliar, pagosDeVentas, normalizarReferencia, fechaBanco, centavos,
  MAX_MOVIMIENTOS_CARGA, DIAS_TOLERANCIA,
} from '../domain/conciliacionBanco.mjs';

const fechaValida = f => /^\d{4}-\d{2}-\d{2}$/.test(f || '') && fechaBanco(f) === f;
const sumarDias = (f, n) => new Date(Date.parse(`${f}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

// Tienda sobre la que se trabaja: la propia para los roles de tienda; la que
// se pide (dentro de su alcance) para los de red.
async function tiendaDe(request, pool, pv) {
  const u = request.user;
  if (ROLES_TIENDA.includes(u.TipoUsuario)) return u.idPuntoVenta ? Number(u.idPuntoVenta) : null;
  if (!pv) return null;
  return (await tiendaEnAlcance(u, pv, pool)) ? Number(pv) : null;
}

// Comisiones de la tienda: {FORMA: %}. Si la tabla aún no existe (migración
// 67 sin aplicar) no rompe la caja: devuelve vacío. `ejecutor` puede ser la
// transacción del cierre de caja; por eso se pregunta antes si la tabla existe
// en vez de dejar que la consulta falle dentro de ella.
export async function comisionesDeTienda(ejecutor, idBranch, idCuenta, idPuntoVenta) {
  try {
    const r = await new sql.Request(ejecutor)
      .input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('pv', sql.BigInt, idPuntoVenta)
      .query(`IF OBJECT_ID('VIDA_COMISIONES_FORMA_PAGO','U') IS NOT NULL
                SELECT Forma, Pct FROM VIDA_COMISIONES_FORMA_PAGO WHERE idBranch=@b AND idCuenta=@c AND idPuntoVenta=@pv`);
    return Object.fromEntries((r.recordset || []).map(x => [x.Forma, Number(x.Pct)]));
  } catch { return {}; }
}

// ── GET /conciliacion/banco?idPuntoVenta&fechaInicio&fechaFin ──────────────
export async function verConciliacion(request, reply) {
  const { idBranch, idCuenta } = request.user;
  const { fechaInicio, fechaFin } = request.query;
  if (!fechaValida(fechaInicio) || !fechaValida(fechaFin) || fechaInicio > fechaFin)
    return reply.code(400).send({ error: 'Selecciona un rango de fechas válido' });
  if (Date.parse(fechaFin) - Date.parse(fechaInicio) > 92 * 86400000)
    return reply.code(400).send({ error: 'El rango máximo es de 3 meses' });
  try {
    const pool = await getPool();
    const pv = await tiendaDe(request, pool, request.query.idPuntoVenta);
    if (!pv) return reply.code(400).send({ error: 'Elige una tienda: cada tienda concilia con su propia cuenta de banco' });
    const desde = sumarDias(fechaInicio, -DIAS_TOLERANCIA), hasta = sumarDias(fechaFin, DIAS_TOLERANCIA);
    const r = await pool.request()
      .input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('pv', sql.BigInt, pv)
      .input('ini', sql.Date, new Date(fechaInicio)).input('fin', sql.Date, new Date(fechaFin))
      .input('desde', sql.Date, new Date(desde)).input('hasta', sql.Date, new Date(hasta))
      .query(`
        SELECT TOP (20001) p.idPedido, p.FechaAlta, p.PagoMonedaJSON
        FROM VIDA_PEDIDOS p
        WHERE p.idBranch=@b AND p.idCuenta=@c AND p.idPuntoVenta=@pv AND p.Canal='POS' AND p.Status='ENTREGADO'
          AND p.PagoMonedaJSON LIKE '%"Electronico"%'
          AND p.FechaAlta>=DATEADD(HOUR,4,CAST(@ini AS DATETIME)) AND p.FechaAlta<DATEADD(HOUR,4,DATEADD(day,1,CAST(@fin AS DATETIME)))
        ORDER BY p.FechaAlta;
        SELECT TOP (50001) m.idMovimiento, CONVERT(char(10), m.Fecha, 23) AS Fecha, m.Referencia, m.Monto, m.Moneda, m.Descripcion, m.idCarga
        FROM VIDA_BANCO_MOVIMIENTOS m
        WHERE m.idBranch=@b AND m.idCuenta=@c AND m.idPuntoVenta=@pv AND m.Fecha BETWEEN @desde AND @hasta
        ORDER BY m.Fecha, m.idMovimiento;
        SELECT Moneda, MAX(FechaHasta) AS UltimaFecha, COUNT(*) AS Cargas
        FROM VIDA_BANCO_CARGAS WHERE idBranch=@b AND idCuenta=@c AND idPuntoVenta=@pv GROUP BY Moneda;`);
    if (r.recordsets[0].length > 20000 || r.recordsets[1].length > 50000)
      return reply.code(422).send({ error: 'Hay demasiadas operaciones en el rango. Elige menos días.' });
    const movs = r.recordsets[1].map(m => ({ ...m, Monto: Number(m.Monto) }));
    const res = conciliar(pagosDeVentas(r.recordsets[0]), movs);
    // Lo que sobra en el banco solo se muestra dentro del rango pedido
    res.sinVenta = res.sinVenta.filter(m => m.Fecha >= fechaInicio && m.Fecha <= fechaFin);
    res.sinVentaTot = { Movimientos: res.sinVenta.length,
      VES: centavos(res.sinVenta.filter(m => m.Moneda === 'VES').reduce((s, m) => s + m.Monto, 0)),
      USD: centavos(res.sinVenta.filter(m => m.Moneda === 'USD').reduce((s, m) => s + m.Monto, 0)) };
    const comisiones = await comisionesDeTienda(pool, idBranch, idCuenta, pv);
    res.filas = res.filas.map(f => Number(comisiones[f.Forma]) > 0 ? { ...f, ...conComision(f.Monto, comisiones[f.Forma]) } : f);
    return reply.send({ idPuntoVenta: pv, ...res, comisiones,
      ultimasCargas: r.recordsets[2].map(x => ({ Moneda: x.Moneda, UltimaFecha: x.UltimaFecha, Cargas: x.Cargas })),
      sinMovimientos: movs.length === 0 });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'No se pudo hacer la conciliación' });
  }
}

// ── POST /conciliacion/banco/carga ─────────────────────────────────────────
// { idPuntoVenta?, Moneda: 'VES'|'USD', ArchivoNombre, Movimientos: [{Fecha, Referencia, Monto, Descripcion?}] }
export async function cargarMovimientos(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { Moneda, ArchivoNombre, Movimientos } = request.body || {};
  if (!['VES', 'USD'].includes(Moneda)) return reply.code(400).send({ error: 'Indica si el archivo es de bolívares o de dólares' });
  if (!Array.isArray(Movimientos) || !Movimientos.length) return reply.code(400).send({ error: 'El archivo no trae movimientos' });
  if (Movimientos.length > MAX_MOVIMIENTOS_CARGA)
    return reply.code(400).send({ error: `Máximo ${MAX_MOVIMIENTOS_CARGA} movimientos por archivo. Divídelo por fechas.` });
  // Validación y repetidos dentro del mismo archivo
  const vistos = new Set(), filas = [];
  let repetidos = 0;
  for (const [i, m] of Movimientos.entries()) {
    const Fecha = fechaBanco(m?.Fecha), Referencia = String(m?.Referencia ?? '').trim().slice(0, 40);
    const Monto = centavos(m?.Monto), RefNorm = normalizarReferencia(Referencia).slice(0, 40);
    if (!Fecha || !RefNorm || !(Monto > 0) || Monto > 1e12)
      return reply.code(400).send({ error: `Movimiento ${i + 1}: revisa la fecha, la referencia y el monto` });
    const k = `${Fecha}|${RefNorm}|${Monto}`;
    if (vistos.has(k)) { repetidos++; continue; }
    vistos.add(k);
    filas.push({ Fecha, Referencia, RefNorm, Monto, Descripcion: m?.Descripcion ? String(m.Descripcion).trim().slice(0, 200) : null });
  }
  const fechas = filas.map(f => f.Fecha).sort();
  let tx;
  try {
    const pool = await getPool();
    const pv = await tiendaDe(request, pool, request.body?.idPuntoVenta);
    if (!pv) return reply.code(400).send({ error: 'Elige la tienda dueña de la cuenta de banco' });
    tx = new sql.Transaction(pool);
    await tx.begin();
    const c = await new sql.Request(tx)
      .input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('pv', sql.BigInt, pv)
      .input('mon', sql.Char(3), Moneda).input('arch', sql.NVarChar(200), ArchivoNombre ? String(ArchivoNombre).slice(0, 200) : null)
      .input('desde', sql.Date, new Date(fechas[0])).input('hasta', sql.Date, new Date(fechas[fechas.length - 1]))
      .input('u', sql.VarChar(20), String(idUsuario))
      .query(`INSERT INTO VIDA_BANCO_CARGAS (idBranch,idCuenta,idPuntoVenta,Moneda,ArchivoNombre,Movimientos,FechaDesde,FechaHasta,UsuAlta)
              OUTPUT INSERTED.idCarga VALUES (@b,@c,@pv,@mon,@arch,0,@desde,@hasta,@u)`);
    const idCarga = c.recordset[0].idCarga;
    let nuevos = 0;
    // 150 filas por sentencia (5 parámetros cada una; límite de SQL Server: 2100)
    for (let i = 0; i < filas.length; i += 150) {
      const lote = filas.slice(i, i + 150);
      const req = new sql.Request(tx)
        .input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('pv', sql.BigInt, pv)
        .input('mon', sql.Char(3), Moneda).input('carga', sql.BigInt, idCarga);
      const valores = lote.map((f, j) => {
        req.input(`f${j}`, sql.Date, new Date(f.Fecha)).input(`r${j}`, sql.VarChar(40), f.Referencia)
          .input(`n${j}`, sql.VarChar(40), f.RefNorm).input(`m${j}`, sql.Decimal(18, 2), f.Monto)
          .input(`d${j}`, sql.NVarChar(200), f.Descripcion);
        return `(@f${j},@r${j},@n${j},@m${j},@d${j})`;
      }).join(',');
      const ins = await req.query(`
        INSERT INTO VIDA_BANCO_MOVIMIENTOS (idCarga,idBranch,idCuenta,idPuntoVenta,Moneda,Fecha,Referencia,RefNorm,Monto,Descripcion)
        SELECT @carga,@b,@c,@pv,@mon,v.Fecha,v.Referencia,v.RefNorm,v.Monto,v.Descripcion
        FROM (VALUES ${valores}) v(Fecha,Referencia,RefNorm,Monto,Descripcion)
        WHERE NOT EXISTS (SELECT 1 FROM VIDA_BANCO_MOVIMIENTOS m
          WHERE m.idBranch=@b AND m.idCuenta=@c AND m.idPuntoVenta=@pv AND m.Moneda=@mon
            AND m.Fecha=v.Fecha AND m.RefNorm=v.RefNorm AND m.Monto=v.Monto);
        SELECT @@ROWCOUNT AS n;`);
      nuevos += ins.recordset[0].n;
    }
    repetidos += filas.length - nuevos;
    if (!nuevos) {
      await tx.rollback(); tx = null;
      return reply.send({ idCarga: null, Nuevos: 0, Repetidos: repetidos, mensaje: 'Todos estos movimientos ya estaban cargados' });
    }
    await new sql.Request(tx).input('id', sql.BigInt, idCarga).input('n', sql.Int, nuevos).input('r', sql.Int, repetidos)
      .query('UPDATE VIDA_BANCO_CARGAS SET Movimientos=@n, Repetidos=@r WHERE idCarga=@id');
    await registrarAuditoria(tx, { idBranch, idCuenta, entityType: 'BANCO_CARGA', entityId: idCarga, accion: 'CARGA_MOVIMIENTOS_BANCO',
      actor: idUsuario, data: { idPuntoVenta: pv, Moneda, ArchivoNombre, Nuevos: nuevos, Repetidos: repetidos, Desde: fechas[0], Hasta: fechas[fechas.length - 1] } }, request.log);
    await tx.commit(); tx = null;
    return reply.code(201).send({ idCarga, Nuevos: nuevos, Repetidos: repetidos, Desde: fechas[0], Hasta: fechas[fechas.length - 1] });
  } catch (err) {
    if (tx) await tx.rollback().catch(() => {});
    request.log.error(err);
    return reply.code(500).send({ error: 'No se pudieron guardar los movimientos' });
  }
}

// ── GET /conciliacion/banco/cargas?idPuntoVenta ────────────────────────────
export async function listarCargas(request, reply) {
  const { idBranch, idCuenta } = request.user;
  try {
    const pool = await getPool();
    const pv = await tiendaDe(request, pool, request.query.idPuntoVenta);
    if (!pv) return reply.send({ cargas: [] });
    const r = await pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('pv', sql.BigInt, pv)
      .query(`SELECT TOP 30 idCarga, Moneda, ArchivoNombre, Movimientos, Repetidos,
                CONVERT(char(10),FechaDesde,23) AS FechaDesde, CONVERT(char(10),FechaHasta,23) AS FechaHasta, FechaAlta, UsuAlta
              FROM VIDA_BANCO_CARGAS WHERE idBranch=@b AND idCuenta=@c AND idPuntoVenta=@pv ORDER BY FechaAlta DESC`);
    return reply.send({ cargas: r.recordset });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'No se pudieron leer los archivos cargados' });
  }
}

// ── DELETE /conciliacion/banco/carga/:idCarga ──────────────────────────────
// Por si se subió el archivo equivocado: quita ese archivo y sus movimientos.
export async function borrarCarga(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  let tx;
  try {
    const pool = await getPool();
    const r = await pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('id', sql.BigInt, request.params.idCarga)
      .query('SELECT idCarga, idPuntoVenta, Moneda, ArchivoNombre, Movimientos FROM VIDA_BANCO_CARGAS WHERE idBranch=@b AND idCuenta=@c AND idCarga=@id');
    const carga = r.recordset[0];
    if (!carga || !(await tiendaEnAlcance(request.user, carga.idPuntoVenta, pool))) return reply.code(404).send({ error: 'Archivo no encontrado' });
    tx = new sql.Transaction(pool);
    await tx.begin();
    await new sql.Request(tx).input('id', sql.BigInt, carga.idCarga).query('DELETE FROM VIDA_BANCO_CARGAS WHERE idCarga=@id');
    await registrarAuditoria(tx, { idBranch, idCuenta, entityType: 'BANCO_CARGA', entityId: carga.idCarga, accion: 'BORRA_MOVIMIENTOS_BANCO',
      actor: idUsuario, data: carga }, request.log);
    await tx.commit(); tx = null;
    return reply.send({ ok: true });
  } catch (err) {
    if (tx) await tx.rollback().catch(() => {});
    request.log.error(err);
    return reply.code(500).send({ error: 'No se pudo quitar el archivo' });
  }
}

// ── GET/PUT /conciliacion/comisiones ───────────────────────────────────────
export async function verComisiones(request, reply) {
  const { idBranch, idCuenta } = request.user;
  try {
    const pool = await getPool();
    const pv = await tiendaDe(request, pool, request.query.idPuntoVenta);
    if (!pv) return reply.code(400).send({ error: 'Elige una tienda' });
    const actuales = await comisionesDeTienda(pool, idBranch, idCuenta, pv);
    return reply.send({ idPuntoVenta: pv, comisiones: Object.keys(FORMAS_ELECTRONICAS).map(f => ({
      Forma: f, Nombre: FORMAS_ELECTRONICAS[f].Nombre, Moneda: FORMAS_ELECTRONICAS[f].Moneda, Pct: actuales[f] ?? 0 })) });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'No se pudieron leer las comisiones' });
  }
}

// { idPuntoVenta?, Comisiones: { BIOPAGO: 1.5, ... } }
export async function guardarComisiones(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const entrada = request.body?.Comisiones || {};
  const valores = [];
  for (const [forma, v] of Object.entries(entrada)) {
    if (!FORMAS_ELECTRONICAS[forma]) return reply.code(400).send({ error: `Forma de pago inválida: ${forma}` });
    const pct = Number(v);
    if (!Number.isFinite(pct) || pct < 0 || pct > 20 || Math.round(pct * 1000) !== pct * 1000)
      return reply.code(400).send({ error: `${FORMAS_ELECTRONICAS[forma].Nombre}: la comisión va de 0 a 20 %` });
    valores.push([forma, pct]);
  }
  let tx;
  try {
    const pool = await getPool();
    const pv = await tiendaDe(request, pool, request.body?.idPuntoVenta);
    if (!pv) return reply.code(400).send({ error: 'Elige una tienda' });
    const antes = await comisionesDeTienda(pool, idBranch, idCuenta, pv);
    tx = new sql.Transaction(pool);
    await tx.begin();
    for (const [forma, pct] of valores) {
      await new sql.Request(tx).input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('pv', sql.BigInt, pv)
        .input('f', sql.VarChar(20), forma).input('p', sql.Decimal(6, 3), pct).input('u', sql.VarChar(20), String(idUsuario))
        .query(`MERGE VIDA_COMISIONES_FORMA_PAGO AS t
                USING (SELECT @b AS idBranch, @c AS idCuenta, @pv AS idPuntoVenta, @f AS Forma) s
                  ON t.idBranch=s.idBranch AND t.idCuenta=s.idCuenta AND t.idPuntoVenta=s.idPuntoVenta AND t.Forma=s.Forma
                WHEN MATCHED THEN UPDATE SET Pct=@p, FechaMod=GETUTCDATE(), UsuMod=@u
                WHEN NOT MATCHED THEN INSERT (idBranch,idCuenta,idPuntoVenta,Forma,Pct,UsuMod) VALUES (@b,@c,@pv,@f,@p,@u);`);
    }
    await registrarAuditoria(tx, { idBranch, idCuenta, entityType: 'PUNTO_VENTA', entityId: pv, accion: 'COMISIONES_FORMA_PAGO',
      actor: idUsuario, data: { antes, despues: Object.fromEntries(valores) } }, request.log);
    await tx.commit(); tx = null;
    return reply.send({ ok: true });
  } catch (err) {
    if (tx) await tx.rollback().catch(() => {});
    request.log.error(err);
    return reply.code(500).send({ error: 'No se pudieron guardar las comisiones' });
  }
}

// ── GET /caja/referencia-usada?Referencia&Forma&idPuntoVenta ───────────────
// Antes de cobrar: ¿esta referencia ya se usó en otra venta de la tienda en
// los últimos 90 días? Solo avisa; la venta física ya pudo ocurrir.
export async function referenciaUsada(request, reply) {
  const { idBranch, idCuenta } = request.user;
  const ref = normalizarReferencia(request.query.Referencia);
  const forma = request.query.Forma;
  if (ref.length < 4 || !FORMAS_ELECTRONICAS[forma]) return reply.send({ ventas: [] });
  try {
    const pool = await getPool();
    const pv = await tiendaDe(request, pool, request.query.idPuntoVenta);
    if (!pv) return reply.send({ ventas: [] });
    const moneda = FORMAS_ELECTRONICAS[forma].Moneda;
    const r = await pool.request()
      .input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('pv', sql.BigInt, pv)
      .input('pat', sql.NVarChar(60), `%${ref.slice(-4)}%`)
      .query(`SELECT TOP 200 p.idPedido, p.FechaAlta, p.PagoMonedaJSON FROM VIDA_PEDIDOS p
              WHERE p.idBranch=@b AND p.idCuenta=@c AND p.idPuntoVenta=@pv AND p.Canal='POS' AND p.Status<>'CANCELADO'
                AND p.FechaAlta>=DATEADD(day,-90,GETUTCDATE()) AND p.PagoMonedaJSON LIKE '%"Electronico"%'
                AND p.PagoMonedaJSON LIKE @pat
              ORDER BY p.FechaAlta DESC`);
    const ventas = r.recordset.filter(v => pagosElectronicos(v.PagoMonedaJSON)
      .some(e => e.Moneda === moneda && normalizarReferencia(e.Referencia) === ref))
      .slice(0, 5).map(v => ({ idPedido: v.idPedido, FechaAlta: v.FechaAlta }));
    return reply.send({ ventas });
  } catch (err) {
    request.log.error(err);
    return reply.send({ ventas: [] });
  }
}
