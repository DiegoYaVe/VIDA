// src/routes/inventario.routes.js
import { requireRole } from '../middlewares/auth.js';
import {
  listarCategorias, crearCategoria, editarCategoria, toggleCategoria,
  listarProductos, obtenerProducto, crearProducto, editarProducto, toggleProducto,
  actualizarPreciosLote,
  catalogoCentral,
  verStock,
  registrarMovimiento, listarMovimientos,
  subirImagenProducto,
} from '../controllers/inventario.controller.js';
import { cargarLayout } from '../controllers/inventarioLayout.controller.js';
import { colorCategoria, imagenCategoria } from '../controllers/appPublicidad.controller.js';

// Roles que pueden escribir (alta/edición)
const ESCRITURA = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN_ESTADO', 'ADMIN'];

// Roles que pueden leer (consultas) — incluye cajeros porque el POS busca productos
const LECTURA   = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN_ESTADO', 'ADMIN', 'SUPERVISOR', 'CAJERO', 'CASHIER'];

export async function inventarioRoutes(fastify) {

  // ── CATEGORÍAS ────────────────────────────────────────────────────────
  fastify.get('/inventario/categorias',
    { preHandler: [requireRole(...LECTURA)] }, listarCategorias);

  fastify.post('/inventario/categorias',
    { preHandler: [requireRole(...ESCRITURA)] }, crearCategoria);

  fastify.put('/inventario/categorias/:idCategoria',
    { preHandler: [requireRole(...ESCRITURA)] }, editarCategoria);

  // Foto y color de la categoría en la app (tarea 40; el controlador deja solo a VIDA)
  fastify.put('/inventario/categorias/:idCategoria/app',
    { preHandler: [requireRole(...ESCRITURA)] }, colorCategoria);
  fastify.post('/inventario/categorias/:idCategoria/imagen',
    { preHandler: [requireRole(...ESCRITURA)] }, imagenCategoria);

  fastify.patch('/inventario/categorias/:idCategoria/status',
    { preHandler: [requireRole(...ESCRITURA)] }, toggleCategoria);

  // ── PRODUCTOS ─────────────────────────────────────────────────────────
  fastify.get('/inventario/catalogo',
    { preHandler: [requireRole(...LECTURA)] }, catalogoCentral);

  fastify.get('/inventario/productos',
    { preHandler: [requireRole(...LECTURA)] }, listarProductos);

  fastify.get('/inventario/productos/:idProducto',
    { preHandler: [requireRole(...LECTURA)] }, obtenerProducto);

  fastify.post('/inventario/productos',
    { preHandler: [requireRole(...ESCRITURA)] }, crearProducto);

  // Carga de productos por layout (Excel) a una tienda: revisar y confirmar
  fastify.post('/inventario/layout',
    { preHandler: [requireRole(...ESCRITURA)] }, cargarLayout);

  fastify.put('/inventario/productos/precios',
    { preHandler: [requireRole(...ESCRITURA)] }, actualizarPreciosLote);

  fastify.put('/inventario/productos/:idProducto',
    { preHandler: [requireRole(...ESCRITURA)] }, editarProducto);

  fastify.patch('/inventario/productos/:idProducto/status',
    { preHandler: [requireRole(...ESCRITURA)] }, toggleProducto);

  fastify.post('/inventario/productos/:idProducto/imagen',
    { preHandler: [requireRole(...ESCRITURA)] }, subirImagenProducto);

  // ── STOCK ─────────────────────────────────────────────────────────────
  fastify.get('/inventario/stock',
    { preHandler: [requireRole(...LECTURA)] }, verStock);

  // ── MOVIMIENTOS ───────────────────────────────────────────────────────
  // SUPERVISOR incluido en escritura de movimientos pero el botón en UI
  // se ocultará hasta que sea necesario
  fastify.post('/inventario/movimientos',
    { preHandler: [requireRole(...ESCRITURA, 'SUPERVISOR')] }, registrarMovimiento);

  fastify.get('/inventario/movimientos',
    { preHandler: [requireRole(...LECTURA)] }, listarMovimientos);
}
