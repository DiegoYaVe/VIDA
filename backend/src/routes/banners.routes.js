// src/routes/banners.routes.js
// Banners de la app VIDA Compras. El inicio es público (la app lo pide antes
// de iniciar sesión); administrarlos es de los mismos roles que crean promociones.
import { authenticate, requireRole } from '../middlewares/auth.js';
import {
  inicioApp, listarBanners, crearBanner, editarBanner, eliminarBanner, subirImagenBanner,
} from '../controllers/banners.controller.js';

const VEN       = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN', 'ADMIN_ESTADO', 'SUPERVISOR'];
const ESCRITURA = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN'];

export async function bannersRoutes(fastify) {
  fastify.get('/delivery/inicio', inicioApp);

  const ven = { preHandler: [authenticate, requireRole(...VEN)] };
  const escriben = { preHandler: [authenticate, requireRole(...ESCRITURA)] };
  fastify.get('/banners-app', ven, listarBanners);
  fastify.post('/banners-app', escriben, crearBanner);
  fastify.put('/banners-app/:idBanner', escriben, editarBanner);
  fastify.delete('/banners-app/:idBanner', escriben, eliminarBanner);
  fastify.post('/banners-app/:idBanner/imagen', escriben, subirImagenBanner);
}
