import { operadorMatriz, tiendaEnAlcance, filtroTiendasRed } from '../services/alcance.service.js';
// src/controllers/inventario.controller.js
import path from 'path';
import fs from 'fs';
import { getPool, sql } from '../db/sqlserver.js';
import { registrarAuditoria } from '../services/audit.service.js';
import { ALICUOTAS } from '../domain/fiscal.mjs';
import { promocionesVigentes, mejorPromoUnitaria } from './promociones.controller.js';
import { ordenSql, limiteSeguro } from '../services/ordenLista.js';
import {
  alcanceProductos, filtroProductosVisibles, productoVisible, puedeEditarProducto, duenoAlCrear, esRolRed,
} from '../services/productosTienda.service.js';
import { sqlEsPlus, sqlEsEstrella } from '../services/destacadosTienda.service.js';

// ── Helpers ────────────────────────────────────────────────────────────────

// Inserta una fila con id secuencial por (idBranch, idCuenta) de forma ATÓMICA:
// calcula MAX+1 e inserta en UNA sola sentencia con UPDLOCK+HOLDLOCK, de modo
// que dos inserts concurrentes se serializan y no se duplica la PK. Antes se
// hacía SELECT MAX+1 y luego un INSERT aparte (sin lock efectivo): dos requests
// simultáneas leían el mismo MAX → PK duplicada (deuda técnica #1 de la auditoría).
// `req` debe traer ya enlazados @idBranch, @idCuenta y los @params de `valores`.
// `columnas`/`valores` son las columnas EXTRA (sin idBranch, idCuenta ni el id).
async function insertarConId(req, { tabla, idCol, columnas, valores }) {
  const colList = ['idBranch', 'idCuenta', idCol, ...columnas].join(', ');
  const valExpr = ['@idBranch', '@idCuenta', `ISNULL(MAX(${idCol}), 0) + 1`, ...valores].join(', ');
  const r = await req.query(`
    INSERT INTO ${tabla} (${colList})
    OUTPUT inserted.${idCol} AS nuevoId
    SELECT ${valExpr}
    FROM ${tabla} WITH (UPDLOCK, HOLDLOCK)
    WHERE idBranch = @idBranch AND idCuenta = @idCuenta`);
  return r.recordset[0].nuevoId;
}

// Piso y techo del precio (sql/62). undefined = no se tocan al editar.
function rangoPrecio(body) {
  const val = (v) => v === undefined ? undefined : (v === null || v === '' ? null : Number(v));
  const piso = val(body.PrecioPisoUSD), techo = val(body.PrecioTechoUSD);
  for (const v of [piso, techo]) {
    if (v != null && (!Number.isFinite(v) || v < 0)) return { error: 'El precio piso y el techo deben ser números mayores o iguales a cero' };
  }
  if (piso != null && techo != null && piso > techo) return { error: 'El precio piso no puede ser mayor que el techo' };
  return { piso, techo };
}

// Lee el dueño de un producto (sql/60) y decide si este usuario lo puede
// cambiar. Devuelve { error, code } listo para responder, o { dueno }.
async function permisoProducto(pool, user, idProducto) {
  const r = await pool.request()
    .input('idBranch', sql.BigInt, user.idBranch)
    .input('idCuenta', sql.BigInt, user.idCuenta)
    .input('idProducto', sql.BigInt, idProducto)
    .query(`SELECT idPuntoVentaDueno FROM VIDA_INVENTARIO_PRODUCTOS
            WHERE idBranch=@idBranch AND idCuenta=@idCuenta AND idProducto=@idProducto`);
  const prod = r.recordset[0];
  if (!prod || !productoVisible(alcanceProductos(user), prod.idPuntoVentaDueno) && !esRolRed(user))
    return { code: 404, error: 'Producto no encontrado' };
  const opera = (await operadorMatriz(user, pool)).permitido;
  if (!puedeEditarProducto(user, opera, prod.idPuntoVentaDueno))
    return { code: 403, error: 'Este producto es del catálogo de VIDA: solo VIDA lo cambia. Tu tienda puede dar de alta sus propios productos.' };
  return { dueno: prod.idPuntoVentaDueno, opera };
}

// ══════════════════════════════════════════════════════════════════════════
// CATEGORÍAS
// ══════════════════════════════════════════════════════════════════════════

// GET /api/inventario/categorias
export async function listarCategorias(request, reply) {
  const { idBranch, idCuenta } = request.user;
  try {
    const pool = await getPool();
    const r = await pool.request()
      .input('idBranch', sql.BigInt, idBranch)
      .input('idCuenta', sql.BigInt, idCuenta)
      .query(`SELECT idCategoria, Nombre, Descripcion, Icono, OrdenCategoria, Status, FechaAlta, ImagenCategoria, ColorCategoria
              FROM VIDA_INVENTARIO_CATEGORIAS
              WHERE idBranch = @idBranch AND idCuenta = @idCuenta AND Status = 'ACTIVO'
              ORDER BY OrdenCategoria, Nombre`);
    return reply.send(r.recordset);
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al obtener categorías' });
  }
}

// POST /api/inventario/categorias
export async function crearCategoria(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { Nombre, Descripcion, Icono, OrdenCategoria } = request.body;

  if (!Nombre) return reply.code(400).send({ error: 'El nombre es requerido' });

  try {
    const pool = await getPool();
    const req = pool.request()
      .input('idBranch',       sql.BigInt,      idBranch)
      .input('idCuenta',       sql.BigInt,      idCuenta)
      .input('Nombre',         sql.VarChar(100), Nombre)
      .input('Descripcion',    sql.VarChar(300), Descripcion || null)
      .input('Icono',          sql.VarChar(100), Icono || null)
      .input('OrdenCategoria', sql.Int,          OrdenCategoria ?? 0)
      .input('UsuAlta',        sql.VarChar(20),  String(idUsuario));
    const nuevoId = await insertarConId(req, {
      tabla: 'VIDA_INVENTARIO_CATEGORIAS', idCol: 'idCategoria',
      columnas: ['Nombre', 'Descripcion', 'Icono', 'OrdenCategoria', 'UsuAlta'],
      valores:  ['@Nombre', '@Descripcion', '@Icono', '@OrdenCategoria', '@UsuAlta'],
    });

    return reply.code(201).send({ message: 'Categoría creada', idCategoria: nuevoId });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al crear categoría' });
  }
}

// PUT /api/inventario/categorias/:idCategoria
export async function editarCategoria(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { idCategoria } = request.params;
  const { Nombre, Descripcion, Icono, OrdenCategoria } = request.body;

  if (!Nombre) return reply.code(400).send({ error: 'El nombre es requerido' });

  try {
    const pool = await getPool();
    await pool.request()
      .input('idBranch',       sql.BigInt,      idBranch)
      .input('idCuenta',       sql.BigInt,      idCuenta)
      .input('idCategoria',    sql.BigInt,      idCategoria)
      .input('Nombre',         sql.VarChar(100), Nombre)
      .input('Descripcion',    sql.VarChar(300), Descripcion || null)
      .input('Icono',          sql.VarChar(100), Icono || null)
      .input('OrdenCategoria', sql.Int,          OrdenCategoria ?? 0)
      .input('UsuMod',         sql.VarChar(20),  String(idUsuario))
      .query(`UPDATE VIDA_INVENTARIO_CATEGORIAS SET
                Nombre = @Nombre, Descripcion = @Descripcion, Icono = @Icono,
                OrdenCategoria = @OrdenCategoria, FechaMod = GETUTCDATE(), UsuMod = @UsuMod
              WHERE idBranch = @idBranch AND idCuenta = @idCuenta AND idCategoria = @idCategoria`);

    return reply.send({ message: 'Categoría actualizada' });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al editar categoría' });
  }
}

// PATCH /api/inventario/categorias/:idCategoria/status
export async function toggleCategoria(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { idCategoria } = request.params;
  const { status } = request.body;

  if (!['ACTIVO', 'INACTIVO'].includes(status))
    return reply.code(400).send({ error: 'Status debe ser ACTIVO o INACTIVO' });

  try {
    const pool = await getPool();
    await pool.request()
      .input('idBranch',    sql.BigInt,     idBranch)
      .input('idCuenta',    sql.BigInt,     idCuenta)
      .input('idCategoria', sql.BigInt,     idCategoria)
      .input('Status',      sql.VarChar(20), status)
      .input('UsuMod',      sql.VarChar(20), String(idUsuario))
      .query(`UPDATE VIDA_INVENTARIO_CATEGORIAS SET
                Status = @Status, FechaMod = GETUTCDATE(), UsuMod = @UsuMod
              WHERE idBranch = @idBranch AND idCuenta = @idCuenta AND idCategoria = @idCategoria`);

    return reply.send({ message: `Categoría ${status === 'ACTIVO' ? 'activada' : 'desactivada'}` });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al cambiar status de categoría' });
  }
}

// ══════════════════════════════════════════════════════════════════════════
// PRODUCTOS
// ══════════════════════════════════════════════════════════════════════════

// GET /api/inventario/productos
export async function listarProductos(request, reply) {
  const { idBranch, idCuenta, TipoUsuario, idPuntoVenta: pvUsuario } = request.user;
  const { page = 1, search = '', idCategoria = '', status = 'ACTIVO', idPuntoVenta = '', propios = '' } = request.query;
  const limit = limiteSeguro(request.query.limit, 20);
  const orden = ordenSql(request.query, {
    Nombre: 'p.Nombre', SKU: 'p.SKU', NombreCategoria: 'c.Nombre', UnidadMedida: 'p.UnidadMedida',
    PrecioUSD: 'p.PrecioUSD', Status: 'p.Status', StockDisponible: 'StockDisponible',
  }, 'p.Nombre', 'p.idProducto');
  const offset = (parseInt(page) - 1) * parseInt(limit);

  // Cajeros y cashiers solo ven productos con stock en su punto de venta
  const esCajero = ['CAJERO', 'CASHIER', 'SUPERVISOR'].includes(TipoUsuario);
  // Roles de red ven el stock sumado de TODA la red; los demás (incluido el
  // ADMIN de tienda) ven solo el stock de su propio punto de venta.
  const esRed = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN_ESTADO'].includes(TipoUsuario);

  try {
    const pool = await getPool();

    let whereExtra = '';
    if (search)      whereExtra += ` AND (p.Nombre LIKE @search OR p.SKU LIKE @search OR p.CodigoBarras LIKE @search)`;
    if (idCategoria) whereExtra += ` AND p.idCategoria = @idCategoria`;
    if (status)      whereExtra += ` AND p.Status = @status`;
    // propios=1: solo los productos propios de la tienda (no el catálogo de VIDA)
    if (propios === '1') whereExtra += ` AND p.idPuntoVentaDueno IS NOT NULL`;
    // Catálogo de VIDA + los productos propios de la tienda (sql/60)
    const alcance = alcanceProductos(request.user, esRed ? idPuntoVenta : null);
    const opera = (await operadorMatriz(request.user, pool)).permitido;

    const req = pool.request()
      .input('idBranch', sql.BigInt, idBranch)
      .input('idCuenta', sql.BigInt, idCuenta)
      .input('offset',   sql.Int,    offset)
      .input('limit',    sql.Int,    parseInt(limit));

    if (search)      req.input('search',      sql.VarChar(200), `%${search}%`);
    if (idCategoria) req.input('idCategoria', sql.BigInt,       idCategoria);
    if (status)      req.input('status',      sql.VarChar(20),  status);
    const filtroDueno = filtroProductosVisibles(alcance, 'p', req, sql);

    let query;
    if (esCajero && pvUsuario) {
      // Cajero: muestra solo productos con stock > 0 en su sucursal
      req.input('idPuntoVenta', sql.BigInt, pvUsuario);
      query = `
        SELECT p.idProducto, p.idCategoria, c.Nombre AS NombreCategoria,
               p.Nombre, p.Descripcion, p.SKU, p.CodigoBarras,
               p.UnidadMedida, p.PrecioUSD, p.CostoUSD, p.PrecioSuministroUSD, p.StockMinimo,
               p.ImagenProducto, p.Notas, ${sqlEsPlus('p', '@idPuntoVenta')} AS EsProductoPlus,
               ${sqlEsEstrella('p', '@idPuntoVenta')} AS EsEstrella, p.AlicuotaIVA, p.PesoKg, p.Status, p.FechaAlta,
               p.idPuntoVentaDueno, p.PrecioPisoUSD, p.PrecioTechoUSD, ISNULL(s.Cantidad, 0) AS StockDisponible
        FROM VIDA_INVENTARIO_PRODUCTOS p
        LEFT JOIN VIDA_INVENTARIO_CATEGORIAS c
          ON c.idBranch = p.idBranch AND c.idCuenta = p.idCuenta AND c.idCategoria = p.idCategoria
        INNER JOIN VIDA_INVENTARIO_STOCK s
          ON s.idBranch = p.idBranch AND s.idCuenta = p.idCuenta
         AND s.idProducto = p.idProducto AND s.idPuntoVenta = @idPuntoVenta
        WHERE p.idBranch = @idBranch AND p.idCuenta = @idCuenta
          AND s.Cantidad > 0
        ${whereExtra}${filtroDueno}
        ORDER BY ${orden}
        OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
      `;
    } else {
      // Todos los productos del catálogo. El stock mostrado es:
      //  - red (SUPER_ADMIN/ADMIN_PAIS/ADMIN_ESTADO): suma de toda la red
      //  - ADMIN de tienda: solo el de su propio punto de venta
      let filtroStockPv = '';
      // Los roles de red pueden consultar el agregado (sin parámetro) o el
      // stock de una tienda concreta (POS / selector de tienda). Los roles de
      // tienda siempre quedan limitados a la tienda incluida en su JWT.
      // El agregado de un rol regional suma solo las tiendas de su alcance.
      const pvStock = esRed ? idPuntoVenta : pvUsuario;
      if (pvStock) {
        if (esRed && !(await tiendaEnAlcance(request.user, pvStock, pool)))
          return reply.code(403).send({ error: 'Esa tienda está fuera de tu alcance' });
        req.input('pvStock', sql.BigInt, pvStock);
        filtroStockPv = ' AND s2.idPuntoVenta = @pvStock';
      } else if (esRed) {
        filtroStockPv = filtroTiendasRed(request.user, 's2.idPuntoVenta', req);
      }
      query = `
        SELECT p.idProducto, p.idCategoria, c.Nombre AS NombreCategoria,
               p.Nombre, p.Descripcion, p.SKU, p.CodigoBarras,
               p.UnidadMedida, p.PrecioUSD, p.CostoUSD, p.PrecioSuministroUSD, p.StockMinimo,
               p.ImagenProducto, p.Notas,
               ${pvStock ? sqlEsPlus('p', '@pvStock') : 'p.EsProductoPlus'} AS EsProductoPlus,
               ${pvStock ? sqlEsEstrella('p', '@pvStock') : 'CAST(0 AS BIT)'} AS EsEstrella, p.AlicuotaIVA, p.Status, p.FechaAlta,
               p.idPuntoVentaDueno, p.PesoKg, p.PrecioPisoUSD, p.PrecioTechoUSD,
               ISNULL((SELECT SUM(s2.Cantidad) FROM VIDA_INVENTARIO_STOCK s2
                       WHERE s2.idBranch=p.idBranch AND s2.idCuenta=p.idCuenta
                         AND s2.idProducto=p.idProducto${filtroStockPv}), 0) AS StockDisponible
        FROM VIDA_INVENTARIO_PRODUCTOS p
        LEFT JOIN VIDA_INVENTARIO_CATEGORIAS c
          ON c.idBranch = p.idBranch AND c.idCuenta = p.idCuenta AND c.idCategoria = p.idCategoria
        WHERE p.idBranch = @idBranch AND p.idCuenta = @idCuenta
        ${whereExtra}${filtroDueno}
        ORDER BY ${orden}
        OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
      `;
    }

    const r = await req.query(query);

    const totalReq = pool.request()
      .input('idBranch', sql.BigInt, idBranch)
      .input('idCuenta', sql.BigInt, idCuenta);
    if (search)      totalReq.input('search',      sql.VarChar(200), `%${search}%`);
    if (idCategoria) totalReq.input('idCategoria', sql.BigInt,       idCategoria);
    if (status)      totalReq.input('status',      sql.VarChar(20),  status);
    const filtroDuenoTotal = filtroProductosVisibles(alcance, 'p', totalReq, sql);

    let totalQuery;
    if (esCajero && pvUsuario) {
      totalReq.input('idPuntoVenta', sql.BigInt, pvUsuario);
      totalQuery = `
        SELECT COUNT(*) AS total
        FROM VIDA_INVENTARIO_PRODUCTOS p
        INNER JOIN VIDA_INVENTARIO_STOCK s
          ON s.idBranch = p.idBranch AND s.idCuenta = p.idCuenta
         AND s.idProducto = p.idProducto AND s.idPuntoVenta = @idPuntoVenta
        WHERE p.idBranch = @idBranch AND p.idCuenta = @idCuenta
          AND s.Cantidad > 0
        ${whereExtra}${filtroDuenoTotal}
      `;
    } else {
      totalQuery = `
        SELECT COUNT(*) AS total
        FROM VIDA_INVENTARIO_PRODUCTOS p
        WHERE p.idBranch = @idBranch AND p.idCuenta = @idCuenta
        ${whereExtra}${filtroDuenoTotal}
      `;
    }

    const totalR = await totalReq.query(totalQuery);

    return reply.send({
      // Propio = de la tienda; Editable = este usuario lo puede cambiar
      data:  r.recordset.map(p => ({
        ...p, Propio: p.idPuntoVentaDueno != null,
        Editable: puedeEditarProducto(request.user, opera, p.idPuntoVentaDueno),
      })),
      puedeFijarSuministro: opera,
      total: totalR.recordset[0].total,
      page:  parseInt(page),
      pages: Math.ceil(totalR.recordset[0].total / parseInt(limit)),
    });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al obtener productos' });
  }
}

// GET /api/inventario/productos/:idProducto
export async function obtenerProducto(request, reply) {
  const { idBranch, idCuenta } = request.user;
  const { idProducto } = request.params;

  try {
    const pool = await getPool();
    const r = await pool.request()
      .input('idBranch',   sql.BigInt, idBranch)
      .input('idCuenta',   sql.BigInt, idCuenta)
      .input('idProducto', sql.BigInt, idProducto)
      .query(`
        SELECT p.idProducto, p.idCategoria, c.Nombre AS NombreCategoria,
               p.Nombre, p.Descripcion, p.SKU, p.CodigoBarras,
               p.UnidadMedida, p.PrecioUSD, p.CostoUSD, p.PrecioSuministroUSD, p.StockMinimo,
               p.ImagenProducto, p.Notas, p.EsProductoPlus, p.AlicuotaIVA, p.PesoKg, p.Status, p.FechaAlta,
               p.idPuntoVentaDueno, p.PrecioPisoUSD, p.PrecioTechoUSD
        FROM VIDA_INVENTARIO_PRODUCTOS p
        LEFT JOIN VIDA_INVENTARIO_CATEGORIAS c
          ON c.idBranch = p.idBranch AND c.idCuenta = p.idCuenta AND c.idCategoria = p.idCategoria
        WHERE p.idBranch = @idBranch AND p.idCuenta = @idCuenta AND p.idProducto = @idProducto
      `);

    const prod = r.recordset[0];
    if (!prod || !productoVisible(alcanceProductos(request.user), prod.idPuntoVentaDueno) && !esRolRed(request.user))
      return reply.code(404).send({ error: 'Producto no encontrado' });
    return reply.send(prod);
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al obtener producto' });
  }
}

// POST /api/inventario/productos
export async function crearProducto(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { idCategoria, Nombre, Descripcion, SKU, CodigoBarras, UnidadMedida,
          PrecioUSD, CostoUSD, PrecioSuministroUSD, StockMinimo, Notas, EsProductoPlus, AlicuotaIVA, PesoKg } = request.body;
  if (AlicuotaIVA !== undefined && !ALICUOTAS.includes(AlicuotaIVA))
    return reply.code(400).send({ error: 'Alícuota de IVA inválida (GENERAL, REDUCIDA o EXENTO)' });
  if (PesoKg != null && (typeof PesoKg !== 'number' || !Number.isFinite(PesoKg) || PesoKg < 0))
    return reply.code(400).send({ error: 'El peso (kg) debe ser un número mayor o igual a cero' });

  if (!Nombre || !UnidadMedida || !idCategoria)
    return reply.code(400).send({ error: 'Nombre, UnidadMedida e idCategoria son requeridos' });
  const rango = rangoPrecio(request.body);
  if (rango.error) return reply.code(400).send({ error: rango.error });

  try {
    const pool = await getPool();
    const opera = (await operadorMatriz(request.user, pool)).permitido;
    // El precio de suministro (lo que la Matriz le cobra a la tienda) solo lo
    // fija la Matriz. Si una tienda lo manda (vacío, desde el formulario), se
    // ignora en vez de rechazar el alta.
    const suministro = opera ? PrecioSuministroUSD : undefined;
    if (suministro != null && (typeof suministro !== 'number' || !Number.isFinite(suministro) || suministro < 0))
      return reply.code(400).send({ error: 'Precio de suministro inválido' });
    // La tienda da de alta productos suyos; VIDA y la red, del catálogo (sql/60)
    const dueno = duenoAlCrear(request.user, opera);
    if (!opera && !esRolRed(request.user) && dueno == null)
      return reply.code(403).send({ error: 'Tu usuario no tiene una tienda asignada' });

    // SKU único entre lo que ve esa tienda (catálogo + sus productos); en el
    // catálogo de VIDA, único en toda la cuenta.
    if (SKU) {
      const existe = await pool.request()
        .input('idBranch', sql.BigInt,      idBranch)
        .input('idCuenta', sql.BigInt,      idCuenta)
        .input('SKU',      sql.VarChar(100), SKU)
        .input('dueno',    sql.BigInt,      dueno)
        .query(`SELECT idProducto FROM VIDA_INVENTARIO_PRODUCTOS
                WHERE idBranch = @idBranch AND idCuenta = @idCuenta AND SKU = @SKU
                  AND (@dueno IS NULL OR idPuntoVentaDueno IS NULL OR idPuntoVentaDueno = @dueno)`);
      if (existe.recordset.length > 0)
        return reply.code(409).send({ error: 'El SKU ya está en uso' });
    }

    const req = pool.request()
      .input('idBranch',     sql.BigInt,       idBranch)
      .input('idCuenta',     sql.BigInt,       idCuenta)
      .input('idCategoria',  sql.BigInt,       idCategoria)
      .input('Nombre',       sql.VarChar(200), Nombre)
      .input('Descripcion',  sql.VarChar(500), Descripcion || null)
      .input('SKU',          sql.VarChar(100), SKU || null)
      .input('CodigoBarras', sql.VarChar(100), CodigoBarras || null)
      .input('UnidadMedida', sql.VarChar(50),  UnidadMedida)
      .input('PrecioUSD',    sql.Decimal(18,4), PrecioUSD ?? 0)
      .input('CostoUSD',     sql.Decimal(18,4), CostoUSD || null)
      .input('PrecioSuministroUSD', sql.Decimal(18,4), suministro ?? null)
      .input('StockMinimo',  sql.Decimal(18,4), StockMinimo ?? 0)
      .input('Notas',        sql.VarChar(500), Notas || null)
      .input('EsProductoPlus', sql.Bit,        EsProductoPlus ? 1 : 0)
      .input('AlicuotaIVA',  sql.VarChar(10),  AlicuotaIVA || 'GENERAL')
      .input('PesoKg',       sql.Decimal(10,3), PesoKg ?? null)
      .input('Dueno',        sql.BigInt,       dueno)
      .input('Piso',         sql.Decimal(18,4), rango.piso ?? null)
      .input('Techo',        sql.Decimal(18,4), rango.techo ?? null)
      .input('UsuAlta',      sql.VarChar(20),  String(idUsuario));
    const nuevoId = await insertarConId(req, {
      tabla: 'VIDA_INVENTARIO_PRODUCTOS', idCol: 'idProducto',
      columnas: ['idCategoria', 'Nombre', 'Descripcion', 'SKU', 'CodigoBarras', 'UnidadMedida',
                 'PrecioUSD', 'CostoUSD', 'PrecioSuministroUSD', 'StockMinimo', 'Notas', 'EsProductoPlus', 'AlicuotaIVA', 'PesoKg', 'idPuntoVentaDueno', 'PrecioPisoUSD', 'PrecioTechoUSD', 'UsuAlta'],
      valores:  ['@idCategoria', '@Nombre', '@Descripcion', '@SKU', '@CodigoBarras', '@UnidadMedida',
                 '@PrecioUSD', '@CostoUSD', '@PrecioSuministroUSD', '@StockMinimo', '@Notas', '@EsProductoPlus', '@AlicuotaIVA', '@PesoKg', '@Dueno', '@Piso', '@Techo', '@UsuAlta'],
    });

    return reply.code(201).send({ message: 'Producto creado', idProducto: nuevoId, Propio: dueno != null });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al crear producto: ' + err.message });
  }
}

// PUT /api/inventario/productos/:idProducto
export async function editarProducto(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { idProducto } = request.params;
  const { idCategoria, Nombre, Descripcion, SKU, CodigoBarras, UnidadMedida,
          PrecioUSD, CostoUSD, PrecioSuministroUSD, StockMinimo, Notas, EsProductoPlus, AlicuotaIVA, PesoKg } = request.body;
  if (AlicuotaIVA !== undefined && !ALICUOTAS.includes(AlicuotaIVA))
    return reply.code(400).send({ error: 'Alícuota de IVA inválida (GENERAL, REDUCIDA o EXENTO)' });
  if (PesoKg != null && (typeof PesoKg !== 'number' || !Number.isFinite(PesoKg) || PesoKg < 0))
    return reply.code(400).send({ error: 'El peso (kg) debe ser un número mayor o igual a cero' });

  if (!Nombre || !UnidadMedida || !idCategoria)
    return reply.code(400).send({ error: 'Nombre, UnidadMedida e idCategoria son requeridos' });

  try {
    const pool = await getPool();
    const permiso = await permisoProducto(pool, request.user, idProducto);
    if (permiso.error) return reply.code(permiso.code).send({ error: permiso.error });
    const rango = rangoPrecio(request.body);
    if (rango.error) return reply.code(400).send({ error: rango.error });
    // Solo la Matriz cambia el precio de suministro; de los demás se ignora.
    const suministro = permiso.opera ? PrecioSuministroUSD : undefined;
    if (suministro != null && (typeof suministro !== 'number' || !Number.isFinite(suministro) || suministro < 0))
      return reply.code(400).send({ error: 'Precio de suministro inválido' });

    // SKU único (excluyendo el producto actual), con el mismo alcance que al crear
    if (SKU) {
      const existe = await pool.request()
        .input('idBranch',   sql.BigInt,       idBranch)
        .input('idCuenta',   sql.BigInt,       idCuenta)
        .input('SKU',        sql.VarChar(100), SKU)
        .input('idProducto', sql.BigInt,       idProducto)
        .input('dueno',      sql.BigInt,       permiso.dueno ?? null)
        .query(`SELECT idProducto FROM VIDA_INVENTARIO_PRODUCTOS
                WHERE idBranch = @idBranch AND idCuenta = @idCuenta
                  AND SKU = @SKU AND idProducto <> @idProducto
                  AND (@dueno IS NULL OR idPuntoVentaDueno IS NULL OR idPuntoVentaDueno = @dueno)`);
      if (existe.recordset.length > 0)
        return reply.code(409).send({ error: 'El SKU ya está en uso por otro producto' });
    }

    await pool.request()
      .input('idBranch',     sql.BigInt,        idBranch)
      .input('idCuenta',     sql.BigInt,        idCuenta)
      .input('idProducto',   sql.BigInt,        idProducto)
      .input('idCategoria',  sql.BigInt,        idCategoria)
      .input('Nombre',       sql.VarChar(200),  Nombre)
      .input('Descripcion',  sql.VarChar(500),  Descripcion || null)
      .input('SKU',          sql.VarChar(100),  SKU || null)
      .input('CodigoBarras', sql.VarChar(100),  CodigoBarras || null)
      .input('UnidadMedida', sql.VarChar(50),   UnidadMedida)
      .input('PrecioUSD',    sql.Decimal(18,4), PrecioUSD ?? 0)
      .input('CostoUSD',     sql.Decimal(18,4), CostoUSD || null)
      .input('PrecioSuministroUSD', sql.Decimal(18,4), suministro ?? null)
      .input('CambiarSuministro', sql.Bit, suministro !== undefined ? 1 : 0)
      .input('StockMinimo',  sql.Decimal(18,4), StockMinimo ?? 0)
      .input('Notas',        sql.VarChar(500),  Notas || null)
      .input('EsProductoPlus', sql.Bit,         EsProductoPlus ? 1 : 0)
      .input('AlicuotaIVA',  sql.VarChar(10),   AlicuotaIVA ?? null)
      .input('PesoKg',       sql.Decimal(10,3), PesoKg ?? null)
      .input('Piso',         sql.Decimal(18,4), rango.piso ?? null)
      .input('Techo',        sql.Decimal(18,4), rango.techo ?? null)
      .input('CambiarRango', sql.Bit,           rango.piso !== undefined || rango.techo !== undefined ? 1 : 0)
      .input('UsuMod',       sql.VarChar(20),   String(idUsuario))
      .query(`UPDATE VIDA_INVENTARIO_PRODUCTOS SET
                idCategoria = @idCategoria, Nombre = @Nombre, Descripcion = @Descripcion,
                SKU = @SKU, CodigoBarras = @CodigoBarras, UnidadMedida = @UnidadMedida,
                PrecioUSD = @PrecioUSD, CostoUSD = @CostoUSD, PrecioSuministroUSD = CASE WHEN @CambiarSuministro=1 THEN @PrecioSuministroUSD ELSE PrecioSuministroUSD END, StockMinimo = @StockMinimo,
                Notas = @Notas, EsProductoPlus = @EsProductoPlus, AlicuotaIVA = ISNULL(@AlicuotaIVA, AlicuotaIVA), PesoKg = @PesoKg,
                PrecioPisoUSD  = CASE WHEN @CambiarRango=1 THEN @Piso  ELSE PrecioPisoUSD  END,
                PrecioTechoUSD = CASE WHEN @CambiarRango=1 THEN @Techo ELSE PrecioTechoUSD END,
                FechaMod = GETUTCDATE(), UsuMod = @UsuMod
              WHERE idBranch = @idBranch AND idCuenta = @idCuenta AND idProducto = @idProducto`);

    return reply.send({ message: 'Producto actualizado' });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al editar producto' });
  }
}

// PUT /api/inventario/productos/precios
// Actualización de precios en lote — Body: [{ idProducto, PrecioUSD }]
export async function actualizarPreciosLote(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const items = Array.isArray(request.body) ? request.body : [];
  if (!items.length) return reply.code(400).send({ error: 'No se recibieron precios' });

  try {
    const pool = await getPool();
    const opera = (await operadorMatriz(request.user, pool)).permitido;
    // VIDA y la red cambian cualquier precio; una tienda, solo los de sus productos.
    const soloPropios = !opera && !esRolRed(request.user);
    let actualizados = 0;
    for (const it of items) {
      const precio = parseFloat(it.PrecioUSD);
      if (it.idProducto == null || isNaN(precio) || precio < 0) continue;
      const r = await pool.request()
        .input('idBranch',   sql.BigInt,       idBranch)
        .input('idCuenta',   sql.BigInt,       idCuenta)
        .input('idProducto', sql.BigInt,       it.idProducto)
        .input('PrecioUSD',  sql.Decimal(18,4), precio)
        .input('UsuMod',     sql.VarChar(30),  `U:${idUsuario}`)
        .input('pvDueno',    sql.BigInt,       soloPropios ? (request.user.idPuntoVenta ?? -1) : null)
        .query(`UPDATE VIDA_INVENTARIO_PRODUCTOS
                SET PrecioUSD=@PrecioUSD, FechaMod=GETUTCDATE(), UsuMod=@UsuMod
                WHERE idBranch=@idBranch AND idCuenta=@idCuenta AND idProducto=@idProducto
                  AND (@pvDueno IS NULL OR idPuntoVentaDueno = @pvDueno)`);
      actualizados += r.rowsAffected[0];
    }
    const omitidos = items.length - actualizados;
    // Tarea 34: una tienda solo cambia el precio de SUS productos; los del
    // catálogo de VIDA tienen un solo precio para toda la red y no se tocan.
    if (soloPropios && actualizados === 0)
      return reply.code(403).send({ error: 'Solo puedes cambiar el precio de tus productos propios. Los del catálogo de VIDA los define VIDA para toda la red.' });
    return reply.send({
      ok: true, actualizados, omitidos,
      ...(soloPropios && omitidos > 0 ? { aviso: `${omitidos} no se guardaron: son del catálogo de VIDA y su precio lo define VIDA.` } : {}),
    });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al actualizar precios' });
  }
}

// PATCH /api/inventario/productos/:idProducto/status
export async function toggleProducto(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { idProducto } = request.params;
  const { status } = request.body;

  if (!['ACTIVO', 'INACTIVO'].includes(status))
    return reply.code(400).send({ error: 'Status debe ser ACTIVO o INACTIVO' });

  try {
    const pool = await getPool();
    const permiso = await permisoProducto(pool, request.user, idProducto);
    if (permiso.error) return reply.code(permiso.code).send({ error: permiso.error });
    await pool.request()
      .input('idBranch',   sql.BigInt,     idBranch)
      .input('idCuenta',   sql.BigInt,     idCuenta)
      .input('idProducto', sql.BigInt,     idProducto)
      .input('Status',     sql.VarChar(20), status)
      .input('UsuMod',     sql.VarChar(20), String(idUsuario))
      .query(`UPDATE VIDA_INVENTARIO_PRODUCTOS SET
                Status = @Status, FechaMod = GETUTCDATE(), UsuMod = @UsuMod
              WHERE idBranch = @idBranch AND idCuenta = @idCuenta AND idProducto = @idProducto`);

    return reply.send({ message: `Producto ${status === 'ACTIVO' ? 'activado' : 'desactivado'}` });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al cambiar status del producto' });
  }
}

// ══════════════════════════════════════════════════════════════════════════
// STOCK
// ══════════════════════════════════════════════════════════════════════════

// GET /api/inventario/stock?idPuntoVenta=X
export async function verStock(request, reply) {
  const { idBranch, idCuenta, TipoUsuario, idPuntoVenta: pvUsuario } = request.user;
  const { soloStockBajo = false } = request.query;

  // Roles de tienda quedan forzados a su propio punto de venta; los de red
  // pueden consultar el que pasen por query.
  const esRed = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN_ESTADO'].includes(TipoUsuario);
  const idPuntoVenta = esRed ? request.query.idPuntoVenta : pvUsuario;

  if (!idPuntoVenta)
    return reply.code(400).send({ error: 'idPuntoVenta es requerido' });

  try {
    const pool = await getPool();
    if (!(await tiendaEnAlcance(request.user, idPuntoVenta, pool)))
      return reply.code(403).send({ error: 'Esa tienda está fuera de tu alcance' });

    let filtroStock = soloStockBajo === 'true'
      ? 'AND ISNULL(s.Cantidad, 0) <= p.StockMinimo'
      : '';

    const req = pool.request()
      .input('idBranch',    sql.BigInt, idBranch)
      .input('idCuenta',    sql.BigInt, idCuenta)
      .input('idPuntoVenta',sql.BigInt, idPuntoVenta);
    filtroStock += filtroProductosVisibles({ pv: String(idPuntoVenta) }, 'p', req, sql);
    const r = await req
      .query(`
        SELECT p.idProducto, p.Nombre, p.SKU, p.CodigoBarras,
               p.UnidadMedida, p.PrecioUSD, p.StockMinimo, p.idPuntoVentaDueno,
               c.Nombre AS NombreCategoria,
               ISNULL(s.Cantidad, 0) AS Cantidad,
               CASE WHEN ISNULL(s.Cantidad, 0) <= p.StockMinimo THEN 1 ELSE 0 END AS StockBajo
        FROM VIDA_INVENTARIO_PRODUCTOS p
        LEFT JOIN VIDA_INVENTARIO_STOCK s
          ON s.idBranch = p.idBranch AND s.idCuenta = p.idCuenta
         AND s.idProducto = p.idProducto AND s.idPuntoVenta = @idPuntoVenta
        LEFT JOIN VIDA_INVENTARIO_CATEGORIAS c
          ON c.idBranch = p.idBranch AND c.idCuenta = p.idCuenta AND c.idCategoria = p.idCategoria
        WHERE p.idBranch = @idBranch AND p.idCuenta = @idCuenta AND p.Status = 'ACTIVO'
        ${filtroStock}
        ORDER BY p.Nombre
      `);

    return reply.send(r.recordset);
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al obtener stock' });
  }
}

// ══════════════════════════════════════════════════════════════════════════
// MOVIMIENTOS (ENTRADAS / SALIDAS / AJUSTES)
// ══════════════════════════════════════════════════════════════════════════

// POST /api/inventario/movimientos
export async function registrarMovimiento(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { idPuntoVenta, idProducto, TipoMovimiento, Cantidad, Motivo, Referencia } = request.body;

  if (!idPuntoVenta || !idProducto || !TipoMovimiento || !Cantidad)
    return reply.code(400).send({ error: 'idPuntoVenta, idProducto, TipoMovimiento y Cantidad son requeridos' });

  if (!['ENTRADA', 'SALIDA', 'AJUSTE'].includes(TipoMovimiento))
    return reply.code(400).send({ error: 'TipoMovimiento debe ser ENTRADA, SALIDA o AJUSTE' });

  if (Cantidad <= 0)
    return reply.code(400).send({ error: 'La cantidad debe ser mayor a 0' });

  try {
    const pool = await getPool();
    // Antes cualquier rol de escritura podía mover el stock de otra tienda.
    if (!esRolRed(request.user) && String(idPuntoVenta) !== String(request.user.idPuntoVenta ?? ''))
      return reply.code(403).send({ error: 'Solo puedes mover el inventario de tu tienda' });
    if (!(await tiendaEnAlcance(request.user, idPuntoVenta, pool)))
      return reply.code(403).send({ error: 'Esa tienda está fuera de tu alcance' });
    const prodR = await pool.request()
      .input('idBranch', sql.BigInt, idBranch).input('idCuenta', sql.BigInt, idCuenta)
      .input('idProducto', sql.BigInt, idProducto)
      .query(`SELECT idPuntoVentaDueno FROM VIDA_INVENTARIO_PRODUCTOS
              WHERE idBranch=@idBranch AND idCuenta=@idCuenta AND idProducto=@idProducto`);
    if (!prodR.recordset.length || !productoVisible({ pv: String(idPuntoVenta) }, prodR.recordset[0].idPuntoVentaDueno))
      return reply.code(404).send({ error: 'Producto no encontrado en esa tienda' });

    // Stock actual
    const stockActual = await pool.request()
      .input('idBranch',    sql.BigInt, idBranch)
      .input('idCuenta',    sql.BigInt, idCuenta)
      .input('idPuntoVenta',sql.BigInt, idPuntoVenta)
      .input('idProducto',  sql.BigInt, idProducto)
      .query(`SELECT ISNULL(Cantidad, 0) AS Cantidad
              FROM VIDA_INVENTARIO_STOCK
              WHERE idBranch = @idBranch AND idCuenta = @idCuenta
                AND idPuntoVenta = @idPuntoVenta AND idProducto = @idProducto`);

    const cantidadAntes = stockActual.recordset[0]?.Cantidad ?? 0;

    let cantidadDespues;
    if (TipoMovimiento === 'ENTRADA') {
      cantidadDespues = cantidadAntes + parseFloat(Cantidad);
    } else if (TipoMovimiento === 'SALIDA') {
      if (cantidadAntes < Cantidad)
        return reply.code(409).send({ error: 'Stock insuficiente', stockActual: cantidadAntes });
      cantidadDespues = cantidadAntes - parseFloat(Cantidad);
    } else {
      // AJUSTE: la cantidad enviada ES el nuevo stock
      cantidadDespues = parseFloat(Cantidad);
    }

    // Upsert stock
    await pool.request()
      .input('idBranch',    sql.BigInt,        idBranch)
      .input('idCuenta',    sql.BigInt,        idCuenta)
      .input('idPuntoVenta',sql.BigInt,        idPuntoVenta)
      .input('idProducto',  sql.BigInt,        idProducto)
      .input('Cantidad',    sql.Decimal(18,4), cantidadDespues)
      .query(`MERGE VIDA_INVENTARIO_STOCK AS target
              USING (SELECT @idBranch AS idBranch, @idCuenta AS idCuenta,
                            @idPuntoVenta AS idPuntoVenta, @idProducto AS idProducto) AS src
                ON target.idBranch = src.idBranch AND target.idCuenta = src.idCuenta
               AND target.idPuntoVenta = src.idPuntoVenta AND target.idProducto = src.idProducto
              WHEN MATCHED THEN
                UPDATE SET Cantidad = @Cantidad, FechaMod = GETUTCDATE()
              WHEN NOT MATCHED THEN
                INSERT (idBranch, idCuenta, idPuntoVenta, idProducto, Cantidad)
                VALUES (@idBranch, @idCuenta, @idPuntoVenta, @idProducto, @Cantidad);`);

    // Registrar movimiento
    const reqMov = pool.request()
      .input('idBranch',         sql.BigInt,       idBranch)
      .input('idCuenta',         sql.BigInt,       idCuenta)
      .input('idPuntoVenta',     sql.BigInt,       idPuntoVenta)
      .input('idProducto',       sql.BigInt,       idProducto)
      .input('TipoMovimiento',   sql.VarChar(20),  TipoMovimiento)
      .input('Cantidad',         sql.Decimal(18,4), parseFloat(Cantidad))
      .input('CantidadAntes',    sql.Decimal(18,4), cantidadAntes)
      .input('CantidadDespues',  sql.Decimal(18,4), cantidadDespues)
      .input('Motivo',           sql.VarChar(300), Motivo || null)
      .input('Referencia',       sql.VarChar(100), Referencia || null)
      .input('UsuAlta',          sql.VarChar(20),  String(idUsuario));
    const nuevoId = await insertarConId(reqMov, {
      tabla: 'VIDA_INVENTARIO_MOVIMIENTOS', idCol: 'idMovimiento',
      columnas: ['idPuntoVenta', 'idProducto', 'TipoMovimiento', 'Cantidad', 'CantidadAntes',
                 'CantidadDespues', 'Motivo', 'Referencia', 'UsuAlta'],
      valores:  ['@idPuntoVenta', '@idProducto', '@TipoMovimiento', '@Cantidad', '@CantidadAntes',
                 '@CantidadDespues', '@Motivo', '@Referencia', '@UsuAlta'],
    });

    await registrarAuditoria(pool, {
      idBranch, idCuenta,
      entityType: 'INVENTARIO', entityId: nuevoId,
      accion: `MOVIMIENTO_${TipoMovimiento}`, actor: idUsuario,
      data: {
        idPuntoVenta: Number(idPuntoVenta), idProducto: Number(idProducto),
        Cantidad: parseFloat(Cantidad), CantidadAntes: parseFloat(cantidadAntes),
        CantidadDespues: parseFloat(cantidadDespues),
        Motivo: Motivo || null, Referencia: Referencia || null,
      },
    }, request.log);

    return reply.code(201).send({
      message: 'Movimiento registrado',
      idMovimiento:    nuevoId,
      cantidadAntes,
      cantidadDespues,
    });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al registrar movimiento: ' + err.message });
  }
}

// GET /api/inventario/movimientos?idPuntoVenta=X&idProducto=Y
export async function listarMovimientos(request, reply) {
  const { idBranch, idCuenta } = request.user;
  const { idPuntoVenta, idProducto, tipo, page = 1, limit = 30 } = request.query;
  const offset = (parseInt(page) - 1) * parseInt(limit);

  try {
    const pool = await getPool();

    let whereExtra = '';
    if (idPuntoVenta) whereExtra += ' AND m.idPuntoVenta = @idPuntoVenta';
    if (idProducto)   whereExtra += ' AND m.idProducto = @idProducto';
    if (tipo)         whereExtra += ' AND m.TipoMovimiento = @tipo';

    const req = pool.request()
      .input('idBranch', sql.BigInt, idBranch)
      .input('idCuenta', sql.BigInt, idCuenta)
      .input('offset',   sql.Int,    offset)
      .input('limit',    sql.Int,    parseInt(limit));

    if (idPuntoVenta) req.input('idPuntoVenta', sql.BigInt,    idPuntoVenta);
    if (idProducto)   req.input('idProducto',   sql.BigInt,    idProducto);
    if (tipo)         req.input('tipo',          sql.VarChar(20), tipo);

    const r = await req.query(`
      SELECT m.idMovimiento, m.idPuntoVenta, m.idProducto,
             p.Nombre AS NombreProducto, p.UnidadMedida,
             m.TipoMovimiento, m.Cantidad, m.CantidadAntes, m.CantidadDespues,
             m.Motivo, m.Referencia, m.FechaAlta, m.UsuAlta
      FROM VIDA_INVENTARIO_MOVIMIENTOS m
      INNER JOIN VIDA_INVENTARIO_PRODUCTOS p
        ON p.idBranch = m.idBranch AND p.idCuenta = m.idCuenta AND p.idProducto = m.idProducto
      WHERE m.idBranch = @idBranch AND m.idCuenta = @idCuenta
      ${whereExtra}
      ORDER BY m.FechaAlta DESC
      OFFSET @offset ROWS FETCH NEXT @limit ROWS ONLY
    `);

    return reply.send(r.recordset);
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al obtener movimientos' });
  }
}

// ── POST /api/inventario/productos/:idProducto/imagen ──────────────────────
// Sube la foto del producto (multipart) y actualiza ImagenProducto
export async function subirImagenProducto(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { idProducto } = request.params;

  try {
    const permiso = await permisoProducto(await getPool(), request.user, idProducto);
    if (permiso.error) return reply.code(permiso.code).send({ error: permiso.error });
    const data = await request.file();
    if (!data) return reply.code(400).send({ error: 'No se recibió ningún archivo' });

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(data.mimetype)) {
      return reply.code(400).send({ error: 'Solo se permiten imágenes JPG, PNG o WebP' });
    }

    const uploadDir = path.join(process.cwd(), 'uploads', 'productos');
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }

    const ext = (data.filename.split('.').pop() || 'jpg').toLowerCase();
    const filename = `prod_${idBranch}_${idCuenta}_${idProducto}_${Date.now()}.${ext}`;
    const filepath = path.join(uploadDir, filename);

    const buffer = await data.toBuffer();
    fs.writeFileSync(filepath, buffer);

    const urlImagen = `/uploads/productos/${filename}`;

    const pool = await getPool();
    const r = await pool.request()
      .input('idBranch',       sql.BigInt,       idBranch)
      .input('idCuenta',       sql.BigInt,       idCuenta)
      .input('idProducto',     sql.BigInt,       idProducto)
      .input('ImagenProducto', sql.VarChar(300), urlImagen)
      .input('UsuMod',         sql.VarChar(20),  String(idUsuario))
      .query(`UPDATE VIDA_INVENTARIO_PRODUCTOS SET
                ImagenProducto=@ImagenProducto, FechaMod=GETUTCDATE(), UsuMod=@UsuMod
              WHERE idBranch=@idBranch AND idCuenta=@idCuenta AND idProducto=@idProducto`);

    if (r.rowsAffected[0] === 0) {
      fs.unlinkSync(filepath);
      return reply.code(404).send({ error: 'Producto no encontrado' });
    }

    return reply.send({ url: urlImagen });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al subir imagen del producto' });
  }
}

// GET /api/inventario/catalogo
// Catálogo central de la red (T-0047): vista maestra consolidada de productos
// con categoría, costo, precio, stock total en la red, # de tiendas con stock
// y promoción activa. Complementa a Inventario (que es operativo por tienda).
export async function catalogoCentral(request, reply) {
  const { idBranch, idCuenta } = request.user;
  const { search, idCategoria } = request.query;
  try {
    const pool = await getPool();
    const req = pool.request()
      .input('idBranch', sql.BigInt, idBranch)
      .input('idCuenta', sql.BigInt, idCuenta);
    let filtro = '';
    if (search)      { req.input('search', sql.VarChar(200), `%${search}%`); filtro += ' AND (p.Nombre LIKE @search OR p.SKU LIKE @search)'; }
    if (idCategoria) { req.input('idCategoria', sql.BigInt, idCategoria);     filtro += ' AND p.idCategoria = @idCategoria'; }

    const r = await req.query(`
      SELECT p.idProducto, p.Nombre, p.SKU, p.UnidadMedida, p.ImagenProducto, p.Descripcion,
             p.CostoUSD, p.PrecioUSD, p.EsProductoPlus, p.idCategoria, cat.Nombre AS NombreCategoria,
             ISNULL(SUM(inv.Cantidad), 0) AS StockTotal,
             COUNT(DISTINCT CASE WHEN inv.Cantidad > 0 THEN inv.idPuntoVenta END) AS TiendasConStock
      FROM VIDA_INVENTARIO_PRODUCTOS p
      LEFT JOIN VIDA_INVENTARIO_STOCK inv
        ON inv.idBranch=p.idBranch AND inv.idCuenta=p.idCuenta AND inv.idProducto=p.idProducto
      LEFT JOIN VIDA_INVENTARIO_CATEGORIAS cat
        ON cat.idBranch=p.idBranch AND cat.idCuenta=p.idCuenta AND cat.idCategoria=p.idCategoria
      WHERE p.idBranch=@idBranch AND p.idCuenta=@idCuenta AND p.Status='ACTIVO'
        AND p.idPuntoVentaDueno IS NULL   -- los productos propios de cada tienda no son del catálogo de VIDA
        ${filtro}
      GROUP BY p.idProducto, p.Nombre, p.SKU, p.UnidadMedida, p.ImagenProducto, p.Descripcion,
               p.CostoUSD, p.PrecioUSD, p.EsProductoPlus, p.idCategoria, cat.Nombre
      ORDER BY p.Nombre`);

    // Categorías para el filtro + resumen
    const cats = await pool.request()
      .input('idBranch', sql.BigInt, idBranch)
      .input('idCuenta', sql.BigInt, idCuenta)
      .query(`SELECT idCategoria, Nombre FROM VIDA_INVENTARIO_CATEGORIAS
              WHERE idBranch=@idBranch AND idCuenta=@idCuenta AND Status='ACTIVO'
              ORDER BY OrdenCategoria, Nombre`);

    // Promociones vigentes → badge por producto
    const promos = await promocionesVigentes(pool, idBranch, idCuenta);
    const productos = r.recordset.map(p => {
      const unit = mejorPromoUnitaria(promos, p);
      const combo = promos.find(x => x.Tipo === 'NXM' &&
        (x.Alcance === 'TODO'
         || (x.Alcance === 'PRODUCTO'  && String(x.idProducto)  === String(p.idProducto))
         || (x.Alcance === 'CATEGORIA' && String(x.idCategoria) === String(p.idCategoria))));
      return {
        ...p,
        PrecioPromo: unit ? unit.precioUnitario : null,
        PromoBadge: combo ? `${parseInt(combo.Valor)}x${parseInt(combo.Valor2)}`
                    : (unit && unit.promo.Tipo === 'DESCUENTO_PCT' ? `-${parseInt(unit.promo.Valor)}%`
                    : (unit ? 'OFERTA' : null)),
        // Margen sobre el costo (referencia)
        MargenPct: (p.CostoUSD > 0 && p.PrecioUSD > 0)
          ? +(((p.PrecioUSD - p.CostoUSD) / p.CostoUSD) * 100).toFixed(0) : null,
      };
    });

    const resumen = {
      TotalProductos: productos.length,
      Categorias: cats.recordset.length,
      ValorCatalogoUSD: productos.reduce((s, p) => s + (p.StockTotal * p.CostoUSD), 0),
      ConPromo: productos.filter(p => p.PromoBadge).length,
    };

    return reply.send({ productos, categorias: cats.recordset, resumen });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al obtener el catálogo' });
  }
}
