// src/routes/delivery.routes.js
import { authenticate, requireRole } from '../middlewares/auth.js';
import { authenticateCliente, authenticateRepartidor } from '../middlewares/authDelivery.js';
import { trazadoHandler } from '../services/trazadoRuta.service.js';
import { categoriasApp, popularesApp, proveedoresApp, registrarConsentimiento } from '../controllers/appPublicidad.controller.js';
import { solicitarCodigoRecuperacion, restablecerPasswordCliente } from '../controllers/delivery/recuperacion.js';
import {
  // Cliente
  registrarCliente,
  loginCliente,
  confirmarEmailCliente,
  googleLoginNativo,
  actualizarFcmCliente,
  actualizarPerfilCliente,
  obtenerPerfilCliente,
  subirFotoCliente,
  cambiarPasswordCliente,
  eliminarCuentaCliente,
  listarDireccionesCliente,
  guardarDireccionCliente,
  eliminarDireccionCliente,
  datosPagoMovil,
  subirComprobanteCliente, subirComprobantePrevio,
  listarSucursales,
  tiendaPublica,
  listarProductosApp,
  preciosCarrito,
  cotizacionMonedaCliente,
  tasaReferencial,
  crearPedidoApp,
  estadoPedidoCliente,
  historialPedidosCliente,
  puntosCliente,
  obtenerHidratacion, guardarHidratacion, registrarVaso, quitarVaso,
  extenderBusquedaPedido,
  cancelarPedidoCliente,
  // Repartidor
  registrarRepartidor,
  loginRepartidor,
  toggleDisponible,
  actualizarUbicacion,
  actualizarFcmRepartidor,
  subirEvidenciaEntrega,
  subirFotoRepartidor,
  perfilRepartidorApp,
  actualizarPerfilRepartidor,
  aceptarPedido,
  actualizarStatusPedido,
  liberarPedido,
  pedidosActivos,
  pedidosDisponibles,
  enviosProveedorDisponibles,
  enviosProveedorActivos,
  aceptarEnvioProveedor,
  recogerEnvioProveedor,
  entregarEnvioProveedor,
  historialRepartidor, gananciasRepartidor, cambiarPasswordRepartidor,
  rutaRepartidor,
  resumenRepartidores,
  mapaVivoDelivery,
  listarClientesAdmin,
  detalleClienteAdmin,
  // Cliente extra
  calificarRepartidor,
  // Admin
  listarRepartidores,
  crearRepartidor,
  editarRepartidor,
  resetContrasenaRepartidor,
  liquidarRepartidor,
  getConfigDelivery,
  setConfigDelivery,
} from '../controllers/delivery.controller.js';

const ADMIN_ROLES = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN_ESTADO', 'ADMIN', 'SUPERVISOR'];

export async function deliveryRoutes(fastify) {

  // ── Sin auth (app pública) ────────────────────────────────────────────
  fastify.get('/delivery/sucursales',   listarSucursales);
  fastify.get('/delivery/productos',    listarProductosApp);
  // Categorías con foto y color, lo más vendido y proveedores publicados (tareas 40, 42, 39/43/51)
  fastify.get('/delivery/categorias',   categoriasApp);
  fastify.get('/delivery/populares',    popularesApp);
  fastify.get('/delivery/proveedores-app', proveedoresApp);
  // Precios del carrito con promociones (mismos montos que cobra el pedido)
  fastify.post('/delivery/carrito/precios',
    { config: { rateLimit: { max: 120, timeWindow: '1 minute' } } }, preciosCarrito);
  // Destino del QR de los flyers: la pagina publica de una tienda
  fastify.get('/delivery/tienda/:idPuntoVenta', tiendaPublica);
  fastify.get('/delivery/pago-movil',   datosPagoMovil);
  fastify.get('/delivery/tasa-referencial', tasaReferencial);

  // ── Registro / login de cliente ───────────────────────────────────────
  fastify.post('/delivery/cliente/registro',        registrarCliente);
  fastify.post('/delivery/cliente/login',           loginCliente);
  // Recuperar contraseña con código por correo (límite por IP contra abuso)
  fastify.post('/delivery/cliente/password/codigo',
    { config: { rateLimit: { max: 5, timeWindow: '10 minutes' } } }, solicitarCodigoRecuperacion);
  fastify.post('/delivery/cliente/password/restablecer',
    { config: { rateLimit: { max: 10, timeWindow: '10 minutes' } } }, restablecerPasswordCliente);
  fastify.get('/delivery/cliente/confirmar-email',  confirmarEmailCliente);
  fastify.post('/delivery/cliente/google/native',   googleLoginNativo);
  // Aviso de privacidad aceptado (tarea 38)
  fastify.post('/delivery/cliente/consentimiento', { preHandler: [authenticateCliente] }, registrarConsentimiento);

  // ── Cliente autenticado ───────────────────────────────────────────────
  fastify.put('/delivery/cliente/fcm',
    { preHandler: [authenticateCliente] },
    actualizarFcmCliente);

  fastify.get('/delivery/cliente/direcciones',
    { preHandler: [authenticateCliente] },
    listarDireccionesCliente);

  fastify.post('/delivery/cliente/direcciones',
    { preHandler: [authenticateCliente] },
    guardarDireccionCliente);

  fastify.delete('/delivery/cliente/direcciones/:idDireccion',
    { preHandler: [authenticateCliente] },
    eliminarDireccionCliente);

  fastify.post('/delivery/pedido',
    { preHandler: [authenticateCliente] },
    crearPedidoApp);

  fastify.get('/delivery/cliente/cotizacion-moneda',
    { preHandler: [authenticateCliente] }, cotizacionMonedaCliente);

  // Trazado por calles para los mapas (Google Routes en producción)
  const limiteTrazado = { rateLimit: { max: 60, timeWindow: '1 minute' } };
  fastify.post('/delivery/cliente/trazado',
    { preHandler: [authenticateCliente], config: limiteTrazado }, trazadoHandler);
  fastify.post('/delivery/repartidor/trazado',
    { preHandler: [authenticateRepartidor], config: limiteTrazado }, trazadoHandler);

  fastify.get('/delivery/cliente/pedidos',
    { preHandler: [authenticateCliente] },
    historialPedidosCliente);

  fastify.get('/delivery/cliente/puntos',
    { preHandler: [authenticateCliente] },
    puntosCliente);

  fastify.get('/delivery/cliente/hidratacion',
    { preHandler: [authenticateCliente] }, obtenerHidratacion);
  fastify.put('/delivery/cliente/hidratacion',
    { preHandler: [authenticateCliente] }, guardarHidratacion);
  fastify.post('/delivery/cliente/hidratacion/vaso',
    { preHandler: [authenticateCliente] }, registrarVaso);
  fastify.post('/delivery/cliente/hidratacion/quitar',
    { preHandler: [authenticateCliente] }, quitarVaso);

  fastify.get('/delivery/pedido/:idPedido/estado',
    { preHandler: [authenticateCliente] },
    estadoPedidoCliente);

  fastify.post('/delivery/pedido/:idPedido/extender-busqueda',
    { preHandler: [authenticateCliente] },
    extenderBusquedaPedido);

  fastify.post('/delivery/pedido/:idPedido/cancelar',
    { preHandler: [authenticateCliente] },
    cancelarPedidoCliente);

  fastify.post('/delivery/pedido/:idPedido/comprobante',
    { preHandler: [authenticateCliente] },
    subirComprobanteCliente);

  // Comprobante de Pago Móvil antes de crear el pedido (se registran juntos)
  fastify.post('/delivery/comprobante-previo',
    { preHandler: [authenticateCliente] },
    subirComprobantePrevio);

  fastify.post('/delivery/pedido/:idPedido/calificar',
    { preHandler: [authenticateCliente] },
    calificarRepartidor);

  fastify.get('/delivery/cliente/perfil',
    { preHandler: [authenticateCliente] },
    obtenerPerfilCliente);
  fastify.put('/delivery/cliente/perfil',
    { preHandler: [authenticateCliente] },
    actualizarPerfilCliente);

  fastify.post('/delivery/cliente/foto',
    { preHandler: [authenticateCliente] },
    subirFotoCliente);

  fastify.put('/delivery/cliente/password',
    { preHandler: [authenticateCliente] },
    cambiarPasswordCliente);

  fastify.delete('/delivery/cliente',
    { preHandler: [authenticateCliente] },
    eliminarCuentaCliente);

  // ── Repartidor — auth ─────────────────────────────────────────────────
  fastify.post('/delivery/repartidor/registro', registrarRepartidor);
  fastify.post('/delivery/repartidor/login', loginRepartidor);

  fastify.post('/delivery/repartidor/disponible',
    { preHandler: [authenticateRepartidor] },
    toggleDisponible);

  fastify.post('/delivery/repartidor/ubicacion',
    { preHandler: [authenticateRepartidor] },
    actualizarUbicacion);

  fastify.put('/delivery/repartidor/fcm',
    { preHandler: [authenticateRepartidor] },
    actualizarFcmRepartidor);

  fastify.post('/delivery/repartidor/aceptar',
    { preHandler: [authenticateRepartidor] },
    aceptarPedido);

  fastify.post('/delivery/repartidor/status-pedido',
    { preHandler: [authenticateRepartidor] },
    actualizarStatusPedido);

  // Devolver el pedido al pool para que lo tome otro (solo antes de recogerlo)
  fastify.post('/delivery/repartidor/liberar',
    { preHandler: [authenticateRepartidor] },
    liberarPedido);

  fastify.post('/delivery/repartidor/pedido/:idPedido/evidencia',
    { preHandler: [authenticateRepartidor] },
    subirEvidenciaEntrega);

  fastify.get('/delivery/repartidor/pedidos-activos',
    { preHandler: [authenticateRepartidor] },
    pedidosActivos);

  fastify.get('/delivery/repartidor/pedidos-disponibles',
    { preHandler: [authenticateRepartidor] },
    pedidosDisponibles);

  // ── Repartidor — envíos proveedor → tienda (reabasto, tarea 24) ──────────
  fastify.get('/delivery/repartidor/envios-disponibles',
    { preHandler: [authenticateRepartidor] },
    enviosProveedorDisponibles);

  fastify.get('/delivery/repartidor/envios-activos',
    { preHandler: [authenticateRepartidor] },
    enviosProveedorActivos);

  fastify.post('/delivery/repartidor/envios/aceptar',
    { preHandler: [authenticateRepartidor] },
    aceptarEnvioProveedor);

  fastify.post('/delivery/repartidor/envios/recoger',
    { preHandler: [authenticateRepartidor] },
    recogerEnvioProveedor);

  fastify.post('/delivery/repartidor/envios/entregar',
    { preHandler: [authenticateRepartidor] },
    entregarEnvioProveedor);

  fastify.put('/delivery/repartidor/password',
    { preHandler: [authenticateRepartidor] },
    cambiarPasswordRepartidor);

  fastify.get('/delivery/repartidor/ganancias',
    { preHandler: [authenticateRepartidor] },
    gananciasRepartidor);

  fastify.get('/delivery/repartidor/historial',
    { preHandler: [authenticateRepartidor] },
    historialRepartidor);

  fastify.get('/delivery/repartidor/ruta',
    { preHandler: [authenticateRepartidor] },
    rutaRepartidor);

  fastify.get('/delivery/repartidor/perfil',
    { preHandler: [authenticateRepartidor] },
    perfilRepartidorApp);

  fastify.put('/delivery/repartidor/perfil',
    { preHandler: [authenticateRepartidor] },
    actualizarPerfilRepartidor);

  fastify.post('/delivery/repartidor/foto',
    { preHandler: [authenticateRepartidor] },
    subirFotoRepartidor);

  // ── Admin — panel web (JWT empleado + rol) ────────────────────────────
  fastify.get('/delivery/admin/repartidores',
    { preHandler: [authenticate, requireRole(...ADMIN_ROLES)] },
    listarRepartidores);

  fastify.get('/delivery/admin/repartidores/resumen',
    { preHandler: [authenticate, requireRole(...ADMIN_ROLES)] },
    resumenRepartidores);

  fastify.get('/delivery/admin/mapa-vivo',
    { preHandler: [authenticate, requireRole(...ADMIN_ROLES)] },
    mapaVivoDelivery);

  fastify.get('/delivery/admin/clientes',
    { preHandler: [authenticate, requireRole(...ADMIN_ROLES)] },
    listarClientesAdmin);

  fastify.get('/delivery/admin/clientes/:idCliente',
    { preHandler: [authenticate, requireRole(...ADMIN_ROLES)] },
    detalleClienteAdmin);

  fastify.post('/delivery/admin/repartidores',
    { preHandler: [authenticate, requireRole(...ADMIN_ROLES)] },
    crearRepartidor);

  fastify.put('/delivery/admin/repartidores/:id',
    { preHandler: [authenticate, requireRole(...ADMIN_ROLES)] },
    editarRepartidor);

  fastify.patch('/delivery/admin/repartidores/:id/contrasena',
    { preHandler: [authenticate, requireRole(...ADMIN_ROLES)] },
    resetContrasenaRepartidor);

  fastify.post('/delivery/admin/liquidar/:idRepartidor',
    { preHandler: [authenticate, requireRole(...ADMIN_ROLES)] },
    liquidarRepartidor);

  fastify.get('/delivery/admin/config',
    { preHandler: [authenticate, requireRole(...ADMIN_ROLES)] },
    getConfigDelivery);

  fastify.post('/delivery/admin/config',
    { preHandler: [authenticate, requireRole(...ADMIN_ROLES)] },
    setConfigDelivery);
}
