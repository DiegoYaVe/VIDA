// src/controllers/pendientes.controller.js
// Notificaciones rojas del menú lateral (tarea 33): cuánto hay que atender en
// cada módulo, según quién entra.
//   · VIDA (SUPER_ADMIN y el ADMIN de la Matriz): toda la red.
//   · ADMIN_PAIS / ADMIN_ESTADO: las tiendas de su región.
//   · Roles de tienda: solo su tienda.
// GET /dashboard/pendientes → { conteos: { '/inventarios': 3, '/pedidos': 1, … } }
// La llave es el Link de la pantalla del menú. Si un conteo falla, ese
// módulo simplemente no lleva número (los demás sí).
import { getPool, sql } from '../db/sqlserver.js';
import { operadorMatriz, filtroTiendasRed } from '../services/alcance.service.js';
import { promocionesVigentes } from './promociones.controller.js';
import { puedeVerCurso } from './academia.logic.js';

const ROLES_RED = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN_ESTADO'];

export async function pendientesPanel(request, reply) {
  const user = request.user;
  const { idBranch, idCuenta, idUsuario, TipoUsuario } = user;
  const pool = await getPool();
  const opera = (await operadorMatriz(user, pool)).permitido;
  const esVida = opera || TipoUsuario === 'SUPER_ADMIN';
  const esRed = ROLES_RED.includes(TipoUsuario);
  const pvUsuario = user.idPuntoVenta;

  // Petición con el alcance de tiendas de este usuario sobre la columna `col`
  const conAlcance = (col) => {
    const req = pool.request().input('idBranch', sql.BigInt, idBranch).input('idCuenta', sql.BigInt, idCuenta);
    let filtro = '';
    if (esVida) filtro = '';
    else if (esRed) filtro = filtroTiendasRed(user, col, req);
    else if (pvUsuario != null) { req.input('pvUsuario', sql.BigInt, pvUsuario); filtro = ` AND ${col}=@pvUsuario`; }
    else filtro = ' AND 1=0';
    return { req, filtro };
  };
  const n = async (fn) => { try { return Number(await fn()) || 0; } catch (e) { request.log.warn({ err: e.message }, 'pendientes'); return null; } };

  const conteos = {};

  // Inventarios: productos en su mínimo o por debajo (solo los que tienen mínimo)
  conteos['/inventarios'] = await n(async () => {
    const { req, filtro } = conAlcance('s.idPuntoVenta');
    const r = await req.query(`SELECT COUNT(*) AS n FROM VIDA_INVENTARIO_STOCK s
      JOIN VIDA_INVENTARIO_PRODUCTOS p ON p.idBranch=s.idBranch AND p.idCuenta=s.idCuenta AND p.idProducto=s.idProducto
      WHERE s.idBranch=@idBranch AND s.idCuenta=@idCuenta AND p.Status='ACTIVO'
        AND p.StockMinimo > 0 AND s.Cantidad <= p.StockMinimo ${filtro}`);
    return r.recordset[0].n;
  });

  // Precios: promociones activas ahora
  conteos['/precios'] = await n(async () => (await promocionesVigentes(pool, idBranch, idCuenta)).length);

  // Pedidos de la app que esperan a la tienda: validar el pago, aceptar o preparar
  conteos['/pedidos'] = await n(async () => {
    const { req, filtro } = conAlcance('ped.idPuntoVenta');
    const r = await req.query(`SELECT COUNT(*) AS n FROM VIDA_PEDIDOS ped
      WHERE ped.idBranch=@idBranch AND ped.idCuenta=@idCuenta AND ped.Canal='APP'
        AND ped.Status IN ('ESPERANDO_PAGO','NUEVO','PREPARANDO') ${filtro}`);
    return r.recordset[0].n;
  });

  // Repartidores y logística: pedidos sin repartidor; VIDA además los
  // repartidores por aprobar y los envíos de reabasto sin repartidor
  conteos['/logistica'] = await n(async () => {
    const { req, filtro } = conAlcance('ped.idPuntoVenta');
    let total = (await req.query(`SELECT COUNT(*) AS n FROM VIDA_PEDIDOS ped
      WHERE ped.idBranch=@idBranch AND ped.idCuenta=@idCuenta AND ped.Status='BUSCANDO_REPARTIDOR' ${filtro}`)).recordset[0].n;
    if (esVida || esRed) {
      const base = () => pool.request().input('idBranch', sql.BigInt, idBranch).input('idCuenta', sql.BigInt, idCuenta);
      total += (await base().query(`SELECT COUNT(*) AS n FROM VIDA_REPARTIDORES
        WHERE idBranch=@idBranch AND idCuenta=@idCuenta AND StatusAprobacion='PENDIENTE'`)).recordset[0].n;
      if (esVida) total += (await base().query(`SELECT COUNT(*) AS n FROM VIDA_PEDIDOS_PROVEEDOR pp
        JOIN VIDA_PEDIDOS_MATRIZ pm ON pm.idBranch=pp.idBranch AND pm.idCuenta=pp.idCuenta AND pm.idPedidoMatriz=pp.idPedidoMatriz
        WHERE pp.idBranch=@idBranch AND pp.idCuenta=@idCuenta AND pm.ModoRecepcion='ENVIO_VIDA'
          AND pp.Status IN ('CONFIRMADO','LISTO') AND pp.idRepartidor IS NULL`)).recordset[0].n;
    }
    return total;
  });

  // Matriz y reabasto: VIDA valida pagos; la tienda paga sus pedidos y recibe paquetes
  conteos['/matriz'] = await n(async () => {
    const base = () => pool.request().input('idBranch', sql.BigInt, idBranch).input('idCuenta', sql.BigInt, idCuenta);
    if (esVida) {
      return (await base().query(`SELECT COUNT(*) AS n FROM VIDA_PEDIDOS_MATRIZ
        WHERE idBranch=@idBranch AND idCuenta=@idCuenta AND Modalidad='PROVEEDOR' AND Status='PAGO_REPORTADO'`)).recordset[0].n;
    }
    if (pvUsuario == null) return 0;
    const r = await base().input('pv', sql.BigInt, pvUsuario).query(`SELECT
      (SELECT COUNT(*) FROM VIDA_PEDIDOS_MATRIZ WHERE idBranch=@idBranch AND idCuenta=@idCuenta
         AND idPuntoVentaSolicita=@pv AND Modalidad='PROVEEDOR' AND Status='POR_PAGAR') +
      (SELECT COUNT(*) FROM VIDA_PEDIDOS_PROVEEDOR pp
         JOIN VIDA_PEDIDOS_MATRIZ pm ON pm.idBranch=pp.idBranch AND pm.idCuenta=pp.idCuenta AND pm.idPedidoMatriz=pp.idPedidoMatriz
         WHERE pp.idBranch=@idBranch AND pp.idCuenta=@idCuenta AND pm.idPuntoVentaSolicita=@pv AND pp.Status='RETIRADO') AS n`);
    return r.recordset[0].n;
  });

  if (esVida) {
    // Proveedores: productos nuevos de las listas de precios, por aprobar
    conteos['/proveedores'] = await n(async () => (await pool.request()
      .input('idBranch', sql.BigInt, idBranch).input('idCuenta', sql.BigInt, idCuenta)
      .query(`SELECT COUNT(*) AS n FROM VIDA_PROVEEDORES_PRODUCTOS_NUEVOS
              WHERE idBranch=@idBranch AND idCuenta=@idCuenta AND Status='PENDIENTE'`)).recordset[0].n);
    // Portal Corporativo: registros nuevos de la página web
    conteos['/corporativo'] = await n(async () => (await pool.request()
      .input('idBranch', sql.BigInt, idBranch).input('idCuenta', sql.BigInt, idCuenta)
      .query(`SELECT COUNT(*) AS n FROM VIDA_PROSPECTOS_WEB
              WHERE idBranch=@idBranch AND idCuenta=@idCuenta AND Status='NUEVO'`)).recordset[0].n);
  }

  // Academia: cursos obligatorios que esta persona tiene sin terminar
  conteos['/academia'] = await n(async () => {
    const base = () => pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('u', sql.BigInt, idUsuario);
    const [cursos, roles, usuarios] = await Promise.all([
      base().query(`SELECT c.idCurso, c.Visibilidad FROM VIDA_ACADEMIA_CURSOS c
        LEFT JOIN VIDA_ACADEMIA_PROGRESO pr ON pr.idBranch=c.idBranch AND pr.idCuenta=c.idCuenta AND pr.idCurso=c.idCurso
          AND pr.TipoActor='EMPRESARIO' AND pr.idUsuario=@u
        WHERE c.idBranch=@b AND c.idCuenta=@c AND c.Status='ACTIVO' AND c.Obligatorio=1
          AND c.Audiencia IN ('EMPRESARIO','AMBOS') AND ISNULL(pr.Completado,0)=0`),
      base().query(`SELECT idCurso, Rol FROM VIDA_ACADEMIA_CURSO_ROLES WHERE idBranch=@b AND idCuenta=@c`),
      base().query(`SELECT idCurso, idUsuario FROM VIDA_ACADEMIA_CURSO_USUARIOS WHERE idBranch=@b AND idCuenta=@c`),
    ]);
    const rp = {}, up = {};
    for (const r of roles.recordset) (rp[r.idCurso] ||= []).push(r.Rol);
    for (const r of usuarios.recordset) (up[r.idCurso] ||= []).push(Number(r.idUsuario));
    return cursos.recordset.filter(c => puedeVerCurso(c, rp[c.idCurso], up[c.idCurso], { TipoUsuario, idUsuario })).length;
  });

  // Los que no se pudieron contar no se mandan
  for (const k of Object.keys(conteos)) if (conteos[k] == null) delete conteos[k];
  return reply.send({ conteos });
}
