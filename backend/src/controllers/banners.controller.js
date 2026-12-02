// Banners de la app VIDA Compras: el inicio de la app (público) y la
// administración desde el panel (Precios → Banners de la app).
// Si la tabla VIDA_APP_BANNERS aún no existe (migración 68 sin aplicar), el
// inicio funciona solo con las promociones vigentes y el panel lo avisa.
import fs from 'fs';
import path from 'path';
import { getPool, sql } from '../db/sqlserver.js';
import { promocionesVigentes } from './promociones.controller.js';
import { registrarAuditoria } from '../services/audit.service.js';
import { armarInicio, validarBanner } from '../domain/bannersApp.mjs';
import { contactoApp, CLAVES_CONTACTO } from '../domain/contactoApp.mjs';

const SIN_TABLA = 'Falta aplicar la migración 68 (banners de la app).';
const IMAGENES = ['image/jpeg', 'image/png', 'image/webp'];

async function hayTabla(pool) {
  const r = await pool.request().query(`SELECT OBJECT_ID('VIDA_APP_BANNERS','U') AS id`);
  return r.recordset[0]?.id != null;
}

const idValido = (v) => /^\d{1,18}$/.test(String(v ?? ''));

// ── GET /delivery/inicio?idBranch=&idCuenta= (app, sin sesión) ─────────────
export async function inicioApp(request, reply) {
  const { idBranch, idCuenta } = request.query;
  if (!idValido(idBranch) || !idValido(idCuenta)) return reply.code(400).send({ error: 'idBranch e idCuenta son requeridos' });
  try {
    const pool = await getPool();
    let subidos = [];
    if (await hayTabla(pool)) {
      const r = await pool.request()
        .input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta)
        .query(`SELECT idBanner, Titulo, Subtitulo, ImagenURL, ColorFondo, Accion, Destino, EsPromoDelDia, Ubicacion
                FROM VIDA_APP_BANNERS
                WHERE idBranch=@b AND idCuenta=@c AND Status='ACTIVO'
                  AND (FechaInicio IS NULL OR FechaInicio <= CAST(DATEADD(HOUR,-4,GETUTCDATE()) AS DATE))
                  AND (FechaFin    IS NULL OR FechaFin    >= CAST(DATEADD(HOUR,-4,GETUTCDATE()) AS DATE))
                ORDER BY Orden, idBanner DESC`);
      subidos = r.recordset;
    }
    const promos = await promocionesVigentes(pool, idBranch, idCuenta);
    // Contacto y redes (solo esas claves de la configuración: son públicas)
    const reqCfg = pool.request().input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta);
    CLAVES_CONTACTO.forEach((k, i) => reqCfg.input(`k${i}`, sql.VarChar(100), k));
    const cfgR = await reqCfg.query(`SELECT Clave, Valor FROM VIDA_CONFIG_DELIVERY
      WHERE idBranch=@b AND idCuenta=@c AND Clave IN (${CLAVES_CONTACTO.map((_, i) => `@k${i}`).join(',')})`);
    const cfg = Object.fromEntries(cfgR.recordset.map((x) => [x.Clave, x.Valor]));
    return reply.send({ ...armarInicio(subidos, promos), contacto: contactoApp(cfg) });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'No se pudo cargar el inicio' });
  }
}

// ── GET /banners-app (panel) ───────────────────────────────────────────────
export async function listarBanners(request, reply) {
  const { idBranch, idCuenta } = request.user;
  try {
    const pool = await getPool();
    if (!(await hayTabla(pool))) return reply.send({ disponible: false, aviso: SIN_TABLA, banners: [] });
    const r = await pool.request()
      .input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta)
      .query(`SELECT idBanner, Titulo, Subtitulo, ImagenURL, ColorFondo, Accion, Destino, Orden, EsPromoDelDia, Ubicacion,
                     CONVERT(VARCHAR(10), FechaInicio, 23) AS FechaInicio, CONVERT(VARCHAR(10), FechaFin, 23) AS FechaFin,
                     Status, FechaAlta
              FROM VIDA_APP_BANNERS WHERE idBranch=@b AND idCuenta=@c
              ORDER BY CASE WHEN Status='ACTIVO' THEN 0 ELSE 1 END, Orden, idBanner DESC`);
    return reply.send({ disponible: true, banners: r.recordset });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al obtener los banners' });
  }
}

function entradas(req, d) {
  return req
    .input('Titulo', sql.NVarChar(80), d.Titulo)
    .input('Subtitulo', sql.NVarChar(160), d.Subtitulo)
    .input('ColorFondo', sql.VarChar(9), d.ColorFondo)
    .input('Accion', sql.VarChar(12), d.Accion)
    .input('Destino', sql.VarChar(300), d.Destino)
    .input('Orden', sql.Int, d.Orden)
    .input('EsPromoDelDia', sql.Bit, d.EsPromoDelDia ? 1 : 0)
    .input('FechaInicio', sql.Date, d.FechaInicio)
    .input('FechaFin', sql.Date, d.FechaFin)
    .input('Status', sql.VarChar(10), d.Status)
    .input('Ubicacion', sql.VarChar(10), d.Ubicacion);
}

// ── POST /banners-app ──────────────────────────────────────────────────────
export async function crearBanner(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const v = validarBanner(request.body);
  if (v.error) return reply.code(400).send({ error: v.error });
  try {
    const pool = await getPool();
    if (!(await hayTabla(pool))) return reply.code(409).send({ error: SIN_TABLA });
    const r = await entradas(pool.request(), v.datos)
      .input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('u', sql.VarChar(20), String(idUsuario))
      .query(`INSERT INTO VIDA_APP_BANNERS
                (idBranch,idCuenta,Titulo,Subtitulo,ColorFondo,Accion,Destino,Orden,EsPromoDelDia,FechaInicio,FechaFin,Status,Ubicacion,UsuAlta)
              OUTPUT INSERTED.idBanner
              VALUES (@b,@c,@Titulo,@Subtitulo,@ColorFondo,@Accion,@Destino,@Orden,@EsPromoDelDia,@FechaInicio,@FechaFin,@Status,@Ubicacion,@u)`);
    const idBanner = r.recordset[0].idBanner;
    await registrarAuditoria(pool, { idBranch, idCuenta, entityType: 'BANNER_APP', entityId: idBanner, accion: 'CREA_BANNER_APP',
      actor: idUsuario, data: v.datos }, request.log);
    return reply.code(201).send({ idBanner });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al crear el banner' });
  }
}

// ── PUT /banners-app/:idBanner ─────────────────────────────────────────────
export async function editarBanner(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { idBanner } = request.params;
  if (!idValido(idBanner)) return reply.code(400).send({ error: 'Banner no válido' });
  const v = validarBanner(request.body);
  if (v.error) return reply.code(400).send({ error: v.error });
  try {
    const pool = await getPool();
    if (!(await hayTabla(pool))) return reply.code(409).send({ error: SIN_TABLA });
    const r = await entradas(pool.request(), v.datos)
      .input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('id', sql.BigInt, idBanner)
      .input('u', sql.VarChar(20), String(idUsuario))
      .query(`UPDATE VIDA_APP_BANNERS SET Titulo=@Titulo, Subtitulo=@Subtitulo, ColorFondo=@ColorFondo, Accion=@Accion,
                Destino=@Destino, Orden=@Orden, EsPromoDelDia=@EsPromoDelDia, FechaInicio=@FechaInicio, FechaFin=@FechaFin,
                Status=@Status, Ubicacion=@Ubicacion, FechaMod=GETUTCDATE(), UsuMod=@u
              WHERE idBranch=@b AND idCuenta=@c AND idBanner=@id`);
    if (!r.rowsAffected[0]) return reply.code(404).send({ error: 'Banner no encontrado' });
    await registrarAuditoria(pool, { idBranch, idCuenta, entityType: 'BANNER_APP', entityId: idBanner, accion: 'EDITA_BANNER_APP',
      actor: idUsuario, data: v.datos }, request.log);
    return reply.send({ ok: true });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al guardar el banner' });
  }
}

// ── DELETE /banners-app/:idBanner ──────────────────────────────────────────
export async function eliminarBanner(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { idBanner } = request.params;
  if (!idValido(idBanner)) return reply.code(400).send({ error: 'Banner no válido' });
  try {
    const pool = await getPool();
    if (!(await hayTabla(pool))) return reply.code(409).send({ error: SIN_TABLA });
    const r = await pool.request()
      .input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('id', sql.BigInt, idBanner)
      .query(`DELETE FROM VIDA_APP_BANNERS OUTPUT DELETED.Titulo, DELETED.ImagenURL
              WHERE idBranch=@b AND idCuenta=@c AND idBanner=@id`);
    const borrado = r.recordset[0];
    if (!borrado) return reply.code(404).send({ error: 'Banner no encontrado' });
    await registrarAuditoria(pool, { idBranch, idCuenta, entityType: 'BANNER_APP', entityId: idBanner, accion: 'BORRA_BANNER_APP',
      actor: idUsuario, data: { Titulo: borrado.Titulo } }, request.log);
    return reply.send({ ok: true });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al borrar el banner' });
  }
}

// ── POST /banners-app/:idBanner/imagen (multipart) ─────────────────────────
export async function subirImagenBanner(request, reply) {
  const { idBranch, idCuenta, idUsuario } = request.user;
  const { idBanner } = request.params;
  if (!idValido(idBanner)) return reply.code(400).send({ error: 'Banner no válido' });
  try {
    const pool = await getPool();
    if (!(await hayTabla(pool))) return reply.code(409).send({ error: SIN_TABLA });
    const data = await request.file();
    if (!data) return reply.code(400).send({ error: 'No se recibió ninguna imagen' });
    if (!IMAGENES.includes(data.mimetype)) return reply.code(400).send({ error: 'Solo se permiten imágenes JPG, PNG o WebP' });

    const dir = path.join(process.cwd(), 'uploads', 'banners');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const ext = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }[data.mimetype];
    const filename = `banner_${idBranch}_${idCuenta}_${idBanner}_${Date.now()}.${ext}`;
    const archivo = path.join(dir, filename);
    fs.writeFileSync(archivo, await data.toBuffer());
    if (data.file.truncated) { fs.unlinkSync(archivo); return reply.code(413).send({ error: 'La imagen pesa más de 5 MB' }); }

    const url = `/uploads/banners/${filename}`;
    const r = await pool.request()
      .input('b', sql.BigInt, idBranch).input('c', sql.BigInt, idCuenta).input('id', sql.BigInt, idBanner)
      .input('url', sql.VarChar(300), url).input('u', sql.VarChar(20), String(idUsuario))
      .query(`UPDATE VIDA_APP_BANNERS SET ImagenURL=@url, FechaMod=GETUTCDATE(), UsuMod=@u
              WHERE idBranch=@b AND idCuenta=@c AND idBanner=@id`);
    if (!r.rowsAffected[0]) { fs.unlinkSync(archivo); return reply.code(404).send({ error: 'Banner no encontrado' }); }
    return reply.send({ ImagenURL: url });
  } catch (err) {
    request.log.error(err);
    return reply.code(500).send({ error: 'Error al subir la imagen' });
  }
}
