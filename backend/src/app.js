import { monedaRoutes } from './routes/moneda.routes.js';
// src/app.js
import 'dotenv/config';
import Fastify from 'fastify';
import fjwt from '@fastify/jwt';
import cors from '@fastify/cors';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import fws from '@fastify/websocket';
import { getPool } from './db/sqlserver.js';
import { authRoutes } from './routes/auth.routes.js';
import { dashboardRoutes } from './routes/dashboard.routes.js';
import { usuariosRoutes } from './routes/usuarios.routes.js';
import { perfilRoutes } from './routes/perfil.routes.js';
import { inventarioRoutes } from './routes/inventario.routes.js';
import { sucursalesRoutes } from './routes/sucursales.routes.js';
import { proveedoresRoutes } from './routes/proveedores.routes.js';
import { pedidosRoutes } from './routes/pedidos.routes.js';
import { reportesRoutes }   from './routes/reportes.routes.js';
import { heartbeatRoutes }  from './routes/heartbeat.routes.js';
import { cajaRoutes }       from './routes/caja.routes.js';
import { deliveryRoutes }   from './routes/delivery.routes.js';
import { promocionesRoutes } from './routes/promociones.routes.js';
import { matrizRoutes }      from './routes/matriz.routes.js';
import { reabastoVidaRoutes } from './routes/reabastoVida.routes.js';
import { suscripcionRoutes } from './routes/suscripcion.routes.js';
import { prospectosRoutes } from './routes/prospectos.routes.js';
import { generarCargosSuscripcion } from './services/suscripcionDatos.service.js';
import { corporativoRoutes } from './routes/corporativo.routes.js';
import { paisesRoutes }     from './routes/paises.routes.js';
import { estadosRoutes }    from './routes/estados.routes.js';
import { ciudadesRoutes }   from './routes/ciudades.routes.js';
import { finanzasRoutes }   from './routes/finanzas.routes.js';
import { clubRoutes }       from './routes/club.routes.js';
import { serviciosRoutes }  from './routes/servicios.routes.js';
import { academiaRoutes }   from './routes/academia.routes.js';
import { premiosRoutes }    from './routes/premios.routes.js';
import { cuponesRoutes }    from './routes/cupones.routes.js';
import { cuentasRoutes }    from './routes/cuentas.routes.js';
import { facturasRoutes, devolucionesRoutes } from './routes/facturas.routes.js';
import { auditRoutes }      from './routes/audit.routes.js';
import { conciliacionRoutes } from './routes/conciliacion.routes.js';
import { bannersRoutes }    from './routes/banners.routes.js';
import { marcarInactivos }  from './controllers/heartbeat.controller.js';
import { expirarPedidosVencidos } from './controllers/pedidos.controller.js';
import { expirarPuntosInactivosJob } from './controllers/premios.controller.js';
import { emitirCuponesInactividad } from './services/cuponesAutomaticos.service.js';
import { procesarBusquedas } from './services/dispatch.service.js';
import { procesarEnviosProveedor } from './services/reabastoDispatch.service.js';
import { vencerPagosMovilesImpagos } from './services/pagoMovil.service.js';
import { wsRoutes } from './ws/ws.routes.js';
import multipart from '@fastify/multipart';
import staticFiles from '@fastify/static';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import path from 'path';

const ES_PRODUCCION = process.env.NODE_ENV === 'production';
const SECRET_DEV = 'pos_venezuela_dev_secret_12345678';

// ── Hardening: en producción el JWT_SECRET es obligatorio y no puede ser el
// valor de desarrollo (si no, cualquiera podría forjar tokens con el secreto
// conocido del repo).
const JWT_SECRET = process.env.JWT_SECRET;
if (ES_PRODUCCION && (!JWT_SECRET || JWT_SECRET.length < 32 || JWT_SECRET === SECRET_DEV)) {
  console.error('FATAL: en producción JWT_SECRET debe estar definido, tener 32+ caracteres y NO ser el valor de desarrollo.');
  process.exit(1);
}

// ── Hardening: el secreto de auditoría (HMAC de VIDA_AUDIT_LOG) también debe ser
// fuerte en producción. Debe coincidir con lo que resuelve audit.service.js:
// AUDIT_SECRET, o JWT_SECRET como respaldo. Si es débil o es un valor de
// desarrollo conocido del repo, las firmas de auditoría serían falsificables.
const AUDIT_SECRET_DEV = 'audit_dev_secret';
const AUDIT_SECRET_EFECTIVO = process.env.AUDIT_SECRET || process.env.JWT_SECRET;
if (ES_PRODUCCION && (!AUDIT_SECRET_EFECTIVO || AUDIT_SECRET_EFECTIVO.length < 32
    || AUDIT_SECRET_EFECTIVO === AUDIT_SECRET_DEV || AUDIT_SECRET_EFECTIVO === SECRET_DEV)) {
  console.error('FATAL: en producción AUDIT_SECRET (o JWT_SECRET como respaldo) debe tener 32+ caracteres y NO ser un valor de desarrollo.');
  process.exit(1);
}

const fastify = Fastify({
  // En producción se sube el nivel de log y se redactan cabeceras sensibles
  logger: ES_PRODUCCION
    ? { level: 'warn', redact: ['req.headers.authorization', 'req.headers.cookie'] }
    : true,
  trustProxy: true, // detrás de IIS/reverse proxy: usa el IP real del cliente
});
const __dirname = dirname(fileURLToPath(import.meta.url));

// CORS — permite llamadas desde el frontend React
const origensPermitidos = [
  'http://localhost:5173',
  'http://localhost:5174',
  process.env.FRONTEND_URL,
  // La página web pública envía su formulario "Regístrate" (POST /api/prospectos)
  'https://comercializadoravida.com',
  'https://www.comercializadoravida.com',
  // Solo en desarrollo: las apps móviles corriendo en modo web (Expo web)
  ...(ES_PRODUCCION ? [] : ['http://localhost:8081', 'http://localhost:8082', 'http://localhost:8090', 'http://localhost:8091']),
].filter(Boolean);

await fastify.register(cors, {
  origin: origensPermitidos,
  credentials: true,
});

// Cabeceras de seguridad (CSP, X-Frame-Options, HSTS, etc.). Se desactiva la
// CSP por defecto para no bloquear los recursos servidos desde /uploads.
// Cross-Origin-Resource-Policy se pone en 'cross-origin' porque el frontend
// (otro origen/puerto) debe poder mostrar las imágenes servidas desde /uploads;
// con el valor por defecto ('same-origin') el navegador las bloquea.
await fastify.register(helmet, {
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: { policy: 'cross-origin' },
});

// Rate limiting global — frena abuso/fuerza bruta. El login tiene un límite
// más estricto configurado en su propia ruta.
await fastify.register(rateLimit, {
  global: true,
  max: 300,               // 300 req/min por IP en general
  timeWindow: '1 minute',
  allowList: [],
});

// WebSocket
await fastify.register(fws);

// JWT (el secreto ya fue validado arriba en producción)
await fastify.register(fjwt, {
  secret: JWT_SECRET || SECRET_DEV,
});

// Permitir POST/PUT con body JSON vacío (ej. acciones tipo "+1 vaso" sin payload):
// sin esto Fastify responde 400 FST_ERR_CTP_EMPTY_JSON_BODY.
fastify.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
  if (!body || body.trim() === '') return done(null, {});
  try { done(null, JSON.parse(body)); }
  catch (err) { err.statusCode = 400; done(err); }
});

await fastify.register(multipart, { limits: { fileSize: 5 * 1024 * 1024 } }); // 5MB máximo

// Los archivos subidos (imágenes, video y PDF de Academia) deben poder
// EMBEBERSE en el panel, que en desarrollo corre en otro origen (5173) que el
// API (3001). Helmet pone X-Frame-Options: SAMEORIGIN globalmente, lo que hace
// que el navegador rechace el <iframe>/<embed> del PDF cross-origin (se veía en
// blanco/roto). Como estos son assets estáticos pensados para incrustarse y la
// CSP ya está desactivada, se quita ese header solo para las rutas /uploads.
// Se usa onSend (no setHeaders de @fastify/static) porque helmet escribe sus
// cabeceras después, así que hay que retirarla del store de la reply antes del flush.
fastify.addHook('onSend', async (request, reply) => {
  const url = request.raw.url || '';
  if (url.startsWith('/uploads/') || url.startsWith('/api/uploads/')) {
    reply.removeHeader('X-Frame-Options');           // store de fastify
    try { reply.raw.removeHeader('X-Frame-Options'); } catch { /* noop */ } // por si helmet escribió en el res crudo
  }
});

await fastify.register(staticFiles, {
  root: path.join(__dirname, '..', 'uploads'),
  prefix: '/uploads/',
});

// Las mismas imagenes bajo /api/uploads/. En produccion el API corre como
// aplicacion IIS en /api del mismo sitio que el panel: ahi una peticion a
// /uploads/... no llega al backend (la atiende el sitio del panel, que no
// tiene esos archivos). Con este segundo prefijo las imagenes funcionan tanto
// si el backend esta montado en la raiz como si cuelga de /api.
await fastify.register(staticFiles, {
  root: path.join(__dirname, '..', 'uploads'),
  prefix: '/api/uploads/',
  decorateReply: false, // solo un registro puede decorar reply.sendFile
});

// Health check — se expone en las dos rutas por el mismo motivo que /uploads:
// montado bajo /api, el backend recibe la ruta con ese prefijo.
fastify.get('/api/health', async () => {
  try {
    const pool = await getPool();
    await pool.request().query('SELECT 1');
    return { status: 'ok', db: 'ok', timestamp: new Date().toISOString() };
  } catch (err) {
    return { status: 'error', db: 'error', error: err.message };
  }
});

fastify.get('/health', async () => {
  try {
    const pool = await getPool();
    await pool.request().query('SELECT 1');
    return { status: 'ok', db: 'ok', timestamp: new Date().toISOString() };
  } catch {
    return { status: 'ok', db: 'error' };
  }
});

// Rutas bajo /api
fastify.register(authRoutes,      { prefix: '/api' });
fastify.register(dashboardRoutes, { prefix: '/api' });
fastify.register(usuariosRoutes, { prefix: '/api' });

fastify.register(perfilRoutes,    { prefix: '/api' });
fastify.register(inventarioRoutes,  { prefix: '/api' });
fastify.register(sucursalesRoutes,  { prefix: '/api' });
fastify.register(proveedoresRoutes, { prefix: '/api' });
fastify.register(pedidosRoutes,    { prefix: '/api' });
fastify.register(reportesRoutes,   { prefix: '/api' });
fastify.register(heartbeatRoutes,  { prefix: '/api' });
fastify.register(cajaRoutes,       { prefix: '/api' });
fastify.register(deliveryRoutes,   { prefix: '/api' });
fastify.register(promocionesRoutes, { prefix: '/api' });
fastify.register(matrizRoutes,      { prefix: '/api' });
fastify.register(reabastoVidaRoutes, { prefix: '/api' });
fastify.register(suscripcionRoutes, { prefix: '/api' });
fastify.register(prospectosRoutes, { prefix: '/api' });
fastify.register(corporativoRoutes, { prefix: '/api' });
fastify.register(paisesRoutes,     { prefix: '/api' });
fastify.register(estadosRoutes,    { prefix: '/api' });
fastify.register(ciudadesRoutes,   { prefix: '/api' });
fastify.register(finanzasRoutes,   { prefix: '/api' });
fastify.register(clubRoutes,       { prefix: '/api' });
fastify.register(serviciosRoutes,  { prefix: '/api' });
fastify.register(academiaRoutes,   { prefix: '/api' });
fastify.register(premiosRoutes,    { prefix: '/api' });
fastify.register(cuponesRoutes,    { prefix: '/api' });
fastify.register(monedaRoutes, { prefix: '/api' });
fastify.register(cuentasRoutes,    { prefix: '/api' });
fastify.register(facturasRoutes,   { prefix: '/api' });
fastify.register(devolucionesRoutes, { prefix: '/api' });
fastify.register(auditRoutes,      { prefix: '/api' });
fastify.register(conciliacionRoutes, { prefix: '/api' });
fastify.register(bannersRoutes,    { prefix: '/api' });
fastify.register(wsRoutes,         { prefix: '/api' });

// Job: expirar pedidos vencidos cada 60 segundos
setInterval(async () => {
  try {
    const pool = await getPool();
    await expirarPedidosVencidos(pool, fastify.log);
  } catch {}
}, 60_000);

// Job: detectar sucursales sin heartbeat cada 60 segundos
setInterval(async () => {
  try {
    const pool = await getPool();
    await marcarInactivos(pool, fastify.log);
  } catch {}
}, 60_000);

// Job: búsqueda de repartidor — escalar radio, avisar al cliente sin
// repartidor y cancelar pedidos cuya búsqueda venció (cada 60 segundos)
setInterval(async () => {
  try {
    await procesarBusquedas(fastify.log);
  } catch {}
}, 60_000);

// Job: despacho del envío proveedor → tienda — ofrece cada paquete listo a los
// repartidores de proveedores cuyo vehículo aguanta el peso (cada 60 segundos)
setInterval(async () => {
  try {
    await procesarEnviosProveedor(fastify.log);
  } catch {}
}, 60_000);

// Job: plazo de Pago Móvil — cancela los pedidos ESPERANDO_PAGO sin
// comprobante en revisión cuyo plazo (PlazoPagoMovilMin, 60 por defecto)
// venció, y les devuelve los puntos canjeados (cada 60 segundos)
setInterval(async () => {
  try {
    await vencerPagosMovilesImpagos(fastify.log);
  } catch {}
}, 60_000);

// Job: cupón por inactividad (CuponInactivo* en VIDA_CONFIG_DELIVERY; nace
// apagado). Una vez al día, y una primera corrida 10 min después de arrancar.
const correrCuponesInactividad = async () => {
  try { await emitirCuponesInactividad(await getPool(), fastify.log); } catch (e) { fastify.log.error(e, 'job cupones por inactividad'); }
};
setInterval(correrCuponesInactividad, 24 * 60 * 60 * 1000);
setTimeout(correrCuponesInactividad, 10 * 60 * 1000);

// Job: mensualidades de las tiendas y multas de reconexión (sql/63). Una vez
// al día y una primera corrida 15 min después de arrancar (el server se
// reinicia seguido en IIS). Es idempotente: no duplica cargos.
const correrSuscripciones = async () => {
  try { await generarCargosSuscripcion(await getPool(), fastify.log); } catch (e) { fastify.log.error(e, 'job suscripciones'); }
};
setInterval(correrSuscripciones, 24 * 60 * 60 * 1000);
setTimeout(correrSuscripciones, 15 * 60 * 1000);

// Job: vencimiento de puntos por inactividad. Corre una vez al día (el
// vencimiento es por meses, no necesita más). Configurable con
// PUNTOS_EXPIRACION_INTERVALO_MS (0 lo desactiva). En producción hace una
// corrida inicial al arrancar, porque el server puede reiniciarse a diario y
// no llegar nunca al intervalo.
const PUNTOS_EXP_MS = process.env.PUNTOS_EXPIRACION_INTERVALO_MS !== undefined
  ? parseInt(process.env.PUNTOS_EXPIRACION_INTERVALO_MS)
  : 24 * 60 * 60 * 1000;
if (PUNTOS_EXP_MS > 0) {
  setInterval(async () => {
    try {
      const pool = await getPool();
      await expirarPuntosInactivosJob(pool, fastify.log);
    } catch {}
  }, PUNTOS_EXP_MS);

  if (process.env.NODE_ENV === 'production') {
    setTimeout(async () => {
      try {
        const pool = await getPool();
        await expirarPuntosInactivosJob(pool, fastify.log);
      } catch {}
    }, 120_000);
  }
}

// Arrancar. En IIS (iisnode) PORT no es un número sino una named pipe
// (\\.\pipe\...) por la que IIS le pasa las peticiones: se escucha en esa pipe.
const PORT = process.env.PORT || 3001;
const escucha = /^\d+$/.test(String(PORT)) ? { port: Number(PORT), host: '0.0.0.0' } : { path: String(PORT) };
try {
  await getPool(); // Verificar conexión BD al arrancar
  await fastify.listen(escucha);
  console.log(`🚀 POS Venezuela Backend corriendo en ${escucha.path ? `la pipe de IIS ${escucha.path}` : `http://localhost:${PORT}`}`);
} catch (err) {
  fastify.log.error(err);
  process.exit(1);
}
