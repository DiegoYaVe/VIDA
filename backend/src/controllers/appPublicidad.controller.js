// src/controllers/appPublicidad.controller.js
// Lo nuevo de la app VIDA Compras (sql/70, 1 dic 2026):
//   · Tarea 40: categorías con foto y color (pantalla Categorías).
//   · Tareas 39, 43 y 51: proveedores en la app (logo, «proveedor clave»,
//     local o nacional, estado) y su revista o flyer (páginas que se pasan).
//   · Tarea 42: «Lo más popular» (lo más vendido de los últimos 30 días).
//   · Tarea 38: consentimiento de datos del cliente.
// Lo de la app es público (sin sesión, como /delivery/productos); lo del panel
// es solo de VIDA (SUPER_ADMIN, roles de red y la Matriz).
import fs from 'fs';
import path from 'path';
import { getPool, sql } from '../db/sqlserver.js';
import { operadorMatriz } from '../services/alcance.service.js';
import { registrarAuditoria } from '../services/audit.service.js';

const IMAGENES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const ROLES_RED = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN_ESTADO'];
const idValido = (v) => /^\d{1,18}$/.test(String(v ?? ''));
const hoyVE = `CAST(DATEADD(HOUR,-4,GETUTCDATE()) AS DATE)`;
export const VERSION_CONSENTIMIENTO = '2026-12';

async function esVida(user, pool) {
  return ROLES_RED.includes(user?.TipoUsuario) || (await operadorMatriz(user, pool)).permitido;
}
async function soloVida(request, reply, pool) {
  if (await esVida(request.user, pool)) return true;
  reply.code(403).send({ error: 'Solo VIDA administra lo que sale en la app' });
  return false;
}

// Guarda la imagen subida en /uploads/<carpeta> y devuelve su URL pública
async function guardarImagen(request, carpeta, prefijo) {
  const data = await request.file();
  if (!data) throw Object.assign(new Error('No se recibió ninguna imagen'), { statusCode: 400 });
  const ext = IMAGENES[data.mimetype];
  if (!ext) throw Object.assign(new Error('Solo se permiten imágenes JPG, PNG o WebP'), { statusCode: 400 });
  const dir = path.join(process.cwd(), 'uploads', carpeta);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const nombre = `${prefijo}_${Date.now()}.${ext}`;
  const archivo = path.join(dir, nombre);
  fs.writeFileSync(archivo, await data.toBuffer());
  if (data.file.truncated) { fs.unlinkSync(archivo); throw Object.assign(new Error('La imagen pesa más de 5 MB'), { statusCode: 413 }); }
  return { url: `/uploads/${carpeta}/${nombre}`, archivo };
}
const fallo = (request, reply, err, texto) => {
  if (err.statusCode) return reply.code(err.statusCode).send({ error: err.message });
  request.log.error(err);
  return reply.code(500).send({ error: texto });
};

// ══════════════════════ Tarea 40: categorías ══════════════════════

// PUT /inventario/categorias/:idCategoria/app { ColorCategoria } (VIDA)
export async function colorCategoria(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { idCategoria } = request.params;
  const color = String(request.body?.ColorCategoria ?? '').trim();
  if (!idValido(idCategoria)) return reply.code(400).send({ error: 'Categoría no válida' });
  if (color && !/^#[0-9A-Fa-f]{6}$/.test(color)) return reply.code(400).send({ error: 'Color no válido' });
  try {
    const pool = await getPool();
    if (!(await soloVida(request, reply, pool))) return undefined;
    const r = await pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta)
      .input('id', sql.BigInt, idCategoria).input('color', sql.VarChar(9), color || null).input('u', sql.VarChar(20), String(idUsuario))
      .query(`UPDATE VIDA_INVENTARIO_CATEGORIAS SET ColorCategoria=@color, FechaMod=GETUTCDATE(), UsuMod=@u
              WHERE idBranch=@b AND idCuenta=@c AND idCategoria=@id`);
    if (!r.rowsAffected[0]) return reply.code(404).send({ error: 'Categoría no encontrada' });
    return reply.send({ ok: true });
  } catch (err) { return fallo(request, reply, err, 'No se pudo guardar el color'); }
}

// POST /inventario/categorias/:idCategoria/imagen (VIDA, multipart)
export async function imagenCategoria(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { idCategoria } = request.params;
  if (!idValido(idCategoria)) return reply.code(400).send({ error: 'Categoría no válida' });
  try {
    const pool = await getPool();
    if (!(await soloVida(request, reply, pool))) return undefined;
    const { url, archivo } = await guardarImagen(request, 'categorias', `cat_${idBranch}_${idCuenta}_${idCategoria}`);
    const r = await pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta)
      .input('id', sql.BigInt, idCategoria).input('url', sql.VarChar(300), url).input('u', sql.VarChar(20), String(idUsuario))
      .query(`UPDATE VIDA_INVENTARIO_CATEGORIAS SET ImagenCategoria=@url, FechaMod=GETUTCDATE(), UsuMod=@u
              WHERE idBranch=@b AND idCuenta=@c AND idCategoria=@id`);
    if (!r.rowsAffected[0]) { fs.unlinkSync(archivo); return reply.code(404).send({ error: 'Categoría no encontrada' }); }
    return reply.send({ ImagenCategoria: url });
  } catch (err) { return fallo(request, reply, err, 'No se pudo subir la imagen'); }
}

// GET /delivery/categorias?idBranch=&idCuenta= (app, sin sesión)
// Categorías que tienen productos a la venta en la app, con su foto, su color y,
// si no tienen foto, hasta dos fotos de sus productos para armar la tarjeta.
export async function categoriasApp(request, reply) {
  const { idBranch, idCuenta } = request.query;
  if (!idValido(idBranch) || !idValido(idCuenta)) return reply.code(400).send({ error: 'idBranch e idCuenta son requeridos' });
  try {
    const pool = await getPool();
    const r = await pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).query(`
      SELECT c.idCategoria, c.Nombre, c.ImagenCategoria, c.ColorCategoria, c.OrdenCategoria, x.Productos,
             (SELECT TOP 2 p2.ImagenProducto + '|' FROM VIDA_INVENTARIO_PRODUCTOS p2
                WHERE p2.idBranch=c.idBranch AND p2.idCuenta=c.idCuenta AND p2.idCategoria=c.idCategoria
                  AND p2.Status='ACTIVO' AND p2.ImagenProducto IS NOT NULL AND p2.ImagenProducto <> ''
                ORDER BY p2.idProducto FOR XML PATH('')) AS Fotos
      FROM VIDA_INVENTARIO_CATEGORIAS c
      CROSS APPLY (SELECT COUNT(DISTINCT p.idProducto) AS Productos
                   FROM VIDA_INVENTARIO_PRODUCTOS p
                   JOIN VIDA_INVENTARIO_STOCK s ON s.idBranch=p.idBranch AND s.idCuenta=p.idCuenta AND s.idProducto=p.idProducto AND s.Cantidad > 0
                   JOIN VIDA_CUENTA_PUNTOS_VENTA pv ON pv.idBranch=s.idBranch AND pv.idCuenta=s.idCuenta AND pv.idPuntoVenta=s.idPuntoVenta AND pv.Status='ACTIVO'
                   WHERE p.idBranch=c.idBranch AND p.idCuenta=c.idCuenta AND p.idCategoria=c.idCategoria AND p.Status='ACTIVO') x
      WHERE c.idBranch=@b AND c.idCuenta=@c AND ISNULL(c.Status,'ACTIVO')='ACTIVO' AND x.Productos > 0
      ORDER BY ISNULL(c.OrdenCategoria, 0), c.Nombre`);
    return reply.send(r.recordset.map(({ Fotos, OrdenCategoria, ...c }) => ({
      ...c, Fotos: String(Fotos || '').split('|').filter(Boolean),
    })));
  } catch (err) { return fallo(request, reply, err, 'No se pudieron cargar las categorías'); }
}

// ══════════════════════ Tarea 42: lo más popular ══════════════════════

// GET /delivery/populares?idBranch=&idCuenta= (app, sin sesión)
// Lo más vendido (unidades) de los últimos 30 días, en caja y en la app.
export async function popularesApp(request, reply) {
  const { idBranch, idCuenta } = request.query;
  if (!idValido(idBranch) || !idValido(idCuenta)) return reply.code(400).send({ error: 'idBranch e idCuenta son requeridos' });
  try {
    const pool = await getPool();
    const r = await pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).query(`
      SELECT TOP 12 d.idProducto, SUM(d.Cantidad) AS Unidades
      FROM VIDA_PEDIDOS_DETALLE d
      JOIN VIDA_PEDIDOS ped ON ped.idBranch=d.idBranch AND ped.idCuenta=d.idCuenta AND ped.idPedido=d.idPedido
      JOIN VIDA_INVENTARIO_PRODUCTOS p ON p.idBranch=d.idBranch AND p.idCuenta=d.idCuenta AND p.idProducto=d.idProducto AND p.Status='ACTIVO'
      WHERE d.idBranch=@b AND d.idCuenta=@c AND ped.Status='ENTREGADO' AND ped.FechaAlta >= DATEADD(DAY,-30,GETUTCDATE())
      GROUP BY d.idProducto
      ORDER BY SUM(d.Cantidad) DESC`);
    return reply.send(r.recordset.map((x) => ({ idProducto: Number(x.idProducto), Unidades: Number(x.Unidades) })));
  } catch (err) { return fallo(request, reply, err, 'No se pudo cargar lo más popular'); }
}

// ══════════════════════ Tareas 39, 43 y 51: proveedores en la app ══════════════════════

// GET /proveedores/:idProveedor/app (VIDA) → datos de la app y sus revistas
export async function verProveedorApp(request, reply) {
  const { idBranch, idCuenta } = request.user;
  const { idProveedor } = request.params;
  try {
    const pool = await getPool();
    if (!(await soloVida(request, reply, pool))) return undefined;
    const base = () => pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('p', sql.BigInt, idProveedor);
    const [prov, rev, pags] = await Promise.all([
      base().query(`SELECT idProveedor, Nombre, LogoURL, PublicarApp, Destacado, Alcance, idEstado, DescripcionApp
                    FROM VIDA_PROVEEDORES WHERE idBranch=@b AND idCuenta=@c AND idProveedor=@p`),
      base().query(`SELECT idRevista, Titulo, Tipo, CONVERT(VARCHAR(10),FechaInicio,23) AS FechaInicio, CONVERT(VARCHAR(10),FechaFin,23) AS FechaFin, Status
                    FROM VIDA_PROVEEDORES_REVISTAS WHERE idBranch=@b AND idCuenta=@c AND idProveedor=@p AND Status='ACTIVO'
                    ORDER BY idRevista DESC`),
      base().query(`SELECT pg.idPagina, pg.idRevista, pg.Orden, pg.ImagenURL FROM VIDA_PROVEEDORES_REVISTA_PAGINAS pg
                    JOIN VIDA_PROVEEDORES_REVISTAS r ON r.idRevista=pg.idRevista
                    WHERE r.idBranch=@b AND r.idCuenta=@c AND r.idProveedor=@p ORDER BY pg.Orden, pg.idPagina`),
    ]);
    if (!prov.recordset.length) return reply.code(404).send({ error: 'Proveedor no encontrado' });
    const p = prov.recordset[0];
    return reply.send({
      ...p, PublicarApp: !!p.PublicarApp, Destacado: !!p.Destacado,
      revistas: rev.recordset.map((r) => ({ ...r, paginas: pags.recordset.filter((g) => String(g.idRevista) === String(r.idRevista)) })),
    });
  } catch (err) { return fallo(request, reply, err, 'No se pudo leer el proveedor'); }
}

// PUT /proveedores/:idProveedor/app { PublicarApp, Destacado, Alcance, idEstado, DescripcionApp } (VIDA)
export async function guardarProveedorApp(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { idProveedor } = request.params;
  const b = request.body || {};
  const alcance = b.Alcance ? String(b.Alcance).toUpperCase() : null;
  if (alcance && !['LOCAL', 'NACIONAL'].includes(alcance)) return reply.code(400).send({ error: 'Elige si es local o nacional' });
  if (alcance === 'LOCAL' && !idValido(b.idEstado)) return reply.code(400).send({ error: 'Elige el estado del proveedor local' });
  const desc = b.DescripcionApp ? String(b.DescripcionApp).trim().slice(0, 300) : null;
  try {
    const pool = await getPool();
    if (!(await soloVida(request, reply, pool))) return undefined;
    const r = await pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('p', sql.BigInt, idProveedor)
      .input('pub', sql.Bit, b.PublicarApp ? 1 : 0).input('dest', sql.Bit, b.Destacado ? 1 : 0)
      .input('alc', sql.VarChar(10), alcance).input('est', sql.BigInt, alcance === 'LOCAL' ? Number(b.idEstado) : (idValido(b.idEstado) ? Number(b.idEstado) : null))
      .input('desc', sql.NVarChar(300), desc).input('u', sql.VarChar(20), String(idUsuario))
      .query(`UPDATE VIDA_PROVEEDORES SET PublicarApp=@pub, Destacado=@dest, Alcance=@alc, idEstado=@est, DescripcionApp=@desc,
                FechaMod=GETDATE(), UsuMod=@u
              WHERE idBranch=@b AND idCuenta=@c AND idProveedor=@p`);
    if (!r.rowsAffected[0]) return reply.code(404).send({ error: 'Proveedor no encontrado' });
    registrarAuditoria(pool, { idBranch, idCuenta, entityType: 'PROVEEDOR', entityId: idProveedor, accion: 'PROVEEDOR_EN_APP', actor: idUsuario,
      data: { PublicarApp: !!b.PublicarApp, Destacado: !!b.Destacado, Alcance: alcance } }, request.log).catch(() => {});
    return reply.send({ ok: true });
  } catch (err) { return fallo(request, reply, err, 'No se pudo guardar'); }
}

// POST /proveedores/:idProveedor/logo (VIDA, multipart)
export async function logoProveedor(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { idProveedor } = request.params;
  if (!idValido(idProveedor)) return reply.code(400).send({ error: 'Proveedor no válido' });
  try {
    const pool = await getPool();
    if (!(await soloVida(request, reply, pool))) return undefined;
    const { url, archivo } = await guardarImagen(request, 'proveedores', `logo_${idBranch}_${idCuenta}_${idProveedor}`);
    const r = await pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('p', sql.BigInt, idProveedor)
      .input('url', sql.VarChar(300), url).input('u', sql.VarChar(20), String(idUsuario))
      .query(`UPDATE VIDA_PROVEEDORES SET LogoURL=@url, FechaMod=GETDATE(), UsuMod=@u WHERE idBranch=@b AND idCuenta=@c AND idProveedor=@p`);
    if (!r.rowsAffected[0]) { fs.unlinkSync(archivo); return reply.code(404).send({ error: 'Proveedor no encontrado' }); }
    return reply.send({ LogoURL: url });
  } catch (err) { return fallo(request, reply, err, 'No se pudo subir el logo'); }
}

// POST /proveedores/:idProveedor/revistas { Titulo, Tipo, FechaInicio, FechaFin } (VIDA)
export async function crearRevista(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { idProveedor } = request.params;
  const b = request.body || {};
  const titulo = String(b.Titulo ?? '').trim().slice(0, 120);
  const tipo = String(b.Tipo || 'REVISTA').toUpperCase();
  const fecha = (v) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null);
  if (!titulo) return reply.code(400).send({ error: 'Escribe el título' });
  if (!['REVISTA', 'FLYER'].includes(tipo)) return reply.code(400).send({ error: 'Elige revista o flyer' });
  if (fecha(b.FechaInicio) && fecha(b.FechaFin) && b.FechaFin < b.FechaInicio) return reply.code(400).send({ error: 'La fecha final es antes que la inicial' });
  try {
    const pool = await getPool();
    if (!(await soloVida(request, reply, pool))) return undefined;
    const r = await pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('p', sql.BigInt, idProveedor)
      .input('t', sql.NVarChar(120), titulo).input('tipo', sql.VarChar(8), tipo)
      .input('fi', sql.Date, fecha(b.FechaInicio)).input('ff', sql.Date, fecha(b.FechaFin)).input('u', sql.VarChar(20), String(idUsuario))
      .query(`IF EXISTS (SELECT 1 FROM VIDA_PROVEEDORES WHERE idBranch=@b AND idCuenta=@c AND idProveedor=@p)
                INSERT INTO VIDA_PROVEEDORES_REVISTAS (idBranch,idCuenta,idProveedor,Titulo,Tipo,FechaInicio,FechaFin,UsuAlta)
                OUTPUT INSERTED.idRevista VALUES (@b,@c,@p,@t,@tipo,@fi,@ff,@u)`);
    if (!r.recordset?.length) return reply.code(404).send({ error: 'Proveedor no encontrado' });
    return reply.code(201).send({ idRevista: r.recordset[0].idRevista });
  } catch (err) { return fallo(request, reply, err, 'No se pudo crear la revista'); }
}

// Revista de esta cuenta (y que exista)
async function revistaDe(pool, idBranch, idCuenta, idRevista) {
  const r = await pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('r', sql.BigInt, idRevista)
    .query(`SELECT idRevista, Tipo, (SELECT COUNT(*) FROM VIDA_PROVEEDORES_REVISTA_PAGINAS WHERE idRevista=@r) AS Paginas
            FROM VIDA_PROVEEDORES_REVISTAS WHERE idBranch=@b AND idCuenta=@c AND idRevista=@r`);
  return r.recordset[0] || null;
}

// POST /proveedores/revistas/:idRevista/paginas (VIDA, multipart: una página por llamada)
export async function subirPaginaRevista(request, reply) {
  const { idBranch, idCuenta } = request.user;
  const { idRevista } = request.params;
  if (!idValido(idRevista)) return reply.code(400).send({ error: 'Revista no válida' });
  try {
    const pool = await getPool();
    if (!(await soloVida(request, reply, pool))) return undefined;
    const rev = await revistaDe(pool, idBranch, idCuenta, idRevista);
    if (!rev) return reply.code(404).send({ error: 'Revista no encontrada' });
    if (rev.Tipo === 'FLYER' && rev.Paginas >= 1) return reply.code(409).send({ error: 'Un flyer lleva una sola imagen' });
    if (rev.Paginas >= 40) return reply.code(409).send({ error: 'Máximo 40 páginas por revista' });
    const { url } = await guardarImagen(request, 'revistas', `rev_${idBranch}_${idCuenta}_${idRevista}`);
    const r = await pool.request().input('r', sql.BigInt, idRevista).input('o', sql.Int, rev.Paginas + 1).input('url', sql.VarChar(300), url)
      .query(`INSERT INTO VIDA_PROVEEDORES_REVISTA_PAGINAS (idRevista, Orden, ImagenURL) OUTPUT INSERTED.idPagina VALUES (@r,@o,@url)`);
    return reply.code(201).send({ idPagina: r.recordset[0].idPagina, ImagenURL: url, Orden: rev.Paginas + 1 });
  } catch (err) { return fallo(request, reply, err, 'No se pudo subir la página'); }
}

// DELETE /proveedores/revistas/:idRevista (VIDA) — deja de salir en la app
export async function quitarRevista(request, reply) {
  const { idBranch, idCuenta } = request.user;
  try {
    const pool = await getPool();
    if (!(await soloVida(request, reply, pool))) return undefined;
    const r = await pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('r', sql.BigInt, request.params.idRevista)
      .query(`UPDATE VIDA_PROVEEDORES_REVISTAS SET Status='INACTIVO' WHERE idBranch=@b AND idCuenta=@c AND idRevista=@r`);
    if (!r.rowsAffected[0]) return reply.code(404).send({ error: 'Revista no encontrada' });
    return reply.send({ ok: true });
  } catch (err) { return fallo(request, reply, err, 'No se pudo quitar la revista'); }
}

// DELETE /proveedores/revistas/paginas/:idPagina (VIDA)
export async function quitarPaginaRevista(request, reply) {
  const { idBranch, idCuenta } = request.user;
  try {
    const pool = await getPool();
    if (!(await soloVida(request, reply, pool))) return undefined;
    const r = await pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('g', sql.BigInt, request.params.idPagina)
      .query(`DELETE pg FROM VIDA_PROVEEDORES_REVISTA_PAGINAS pg
              JOIN VIDA_PROVEEDORES_REVISTAS r ON r.idRevista=pg.idRevista
              WHERE pg.idPagina=@g AND r.idBranch=@b AND r.idCuenta=@c`);
    if (!r.rowsAffected[0]) return reply.code(404).send({ error: 'Página no encontrada' });
    return reply.send({ ok: true });
  } catch (err) { return fallo(request, reply, err, 'No se pudo quitar la página'); }
}

// GET /delivery/proveedores-app?idBranch=&idCuenta= (app, sin sesión)
// Solo los proveedores que VIDA marcó «Publicar en la app». Sin RIF, contacto
// ni precios: nombre, logo, estado, si es clave, local o nacional, sus
// revistas vigentes y qué productos del catálogo trae (para mostrarlos).
export async function proveedoresApp(request, reply) {
  const { idBranch, idCuenta } = request.query;
  if (!idValido(idBranch) || !idValido(idCuenta)) return reply.code(400).send({ error: 'idBranch e idCuenta son requeridos' });
  try {
    const pool = await getPool();
    const base = () => pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta);
    const [prov, rev, pags, prods] = await Promise.all([
      base().query(`SELECT p.idProveedor, p.Nombre, p.LogoURL, p.Destacado, p.Alcance, p.idEstado, e.NombreEstado AS Estado, p.DescripcionApp
                    FROM VIDA_PROVEEDORES p
                    LEFT JOIN VIDA_CUENTA_ESTADOS e ON e.idBranch=p.idBranch AND e.idCuenta=p.idCuenta AND e.idEstado=p.idEstado
                    WHERE p.idBranch=@b AND p.idCuenta=@c AND p.Status='ACTIVO' AND p.PublicarApp=1
                    ORDER BY p.Destacado DESC, p.Nombre`),
      base().query(`SELECT r.idRevista, r.idProveedor, r.Titulo, r.Tipo FROM VIDA_PROVEEDORES_REVISTAS r
                    JOIN VIDA_PROVEEDORES p ON p.idBranch=r.idBranch AND p.idCuenta=r.idCuenta AND p.idProveedor=r.idProveedor AND p.PublicarApp=1
                    WHERE r.idBranch=@b AND r.idCuenta=@c AND r.Status='ACTIVO'
                      AND (r.FechaInicio IS NULL OR r.FechaInicio <= ${hoyVE}) AND (r.FechaFin IS NULL OR r.FechaFin >= ${hoyVE})
                    ORDER BY r.idRevista DESC`),
      base().query(`SELECT pg.idRevista, pg.ImagenURL FROM VIDA_PROVEEDORES_REVISTA_PAGINAS pg
                    JOIN VIDA_PROVEEDORES_REVISTAS r ON r.idRevista=pg.idRevista
                    WHERE r.idBranch=@b AND r.idCuenta=@c AND r.Status='ACTIVO' ORDER BY pg.Orden, pg.idPagina`),
      base().query(`SELECT pp.idProveedor, pp.idProducto FROM VIDA_PROVEEDORES_PRODUCTOS pp
                    JOIN VIDA_PROVEEDORES p ON p.idBranch=pp.idBranch AND p.idCuenta=pp.idCuenta AND p.idProveedor=pp.idProveedor AND p.PublicarApp=1
                    WHERE pp.idBranch=@b AND pp.idCuenta=@c AND pp.Disponible=1`),
    ]);
    const revistas = rev.recordset.map((r) => ({ ...r, paginas: pags.recordset.filter((g) => String(g.idRevista) === String(r.idRevista)).map((g) => g.ImagenURL) }))
      .filter((r) => r.paginas.length);
    return reply.send(prov.recordset.map((p) => ({
      idProveedor: Number(p.idProveedor), Nombre: p.Nombre, LogoURL: p.LogoURL, Destacado: !!p.Destacado,
      Alcance: p.Alcance || 'NACIONAL', idEstado: p.idEstado != null ? Number(p.idEstado) : null, Estado: p.Estado || null,
      Descripcion: p.DescripcionApp || null,
      revistas: revistas.filter((r) => String(r.idProveedor) === String(p.idProveedor)).map(({ idProveedor, ...r }) => r),
      productos: prods.recordset.filter((x) => String(x.idProveedor) === String(p.idProveedor)).map((x) => Number(x.idProducto)),
    })));
  } catch (err) { return fallo(request, reply, err, 'No se pudieron cargar los proveedores'); }
}

// ══════════════════════ Tarea 38: consentimiento de datos ══════════════════════

// POST /delivery/cliente/consentimiento { version } (cliente con sesión)
export async function registrarConsentimiento(request, reply) {
  const { idBranch, idCuenta, idCliente } = request.cliente;
  const version = String(request.body?.version || VERSION_CONSENTIMIENTO).slice(0, 10);
  try {
    const pool = await getPool();
    await pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('cl', sql.BigInt, idCliente)
      .input('v', sql.VarChar(10), version)
      .query(`UPDATE VIDA_APP_CLIENTES SET ConsentimientoFecha=GETUTCDATE(), ConsentimientoVersion=@v
              WHERE idBranch=@b AND idCuenta=@c AND idCliente=@cl`);
    return reply.send({ ok: true, version });
  } catch (err) { return fallo(request, reply, err, 'No se pudo guardar tu consentimiento'); }
}
