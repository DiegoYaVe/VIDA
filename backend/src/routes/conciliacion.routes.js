// src/routes/conciliacion.routes.js
// Conciliación bancaria de los pagos electrónicos de la caja y comisiones del
// banco por forma de pago. La cajera no concilia sus propios cobros: lo hace
// el supervisor, el administrador de la tienda o la red.
import { authenticate, requireRole } from '../middlewares/auth.js';
import {
  verConciliacion, cargarMovimientos, listarCargas, borrarCarga,
  verComisiones, guardarComisiones, referenciaUsada,
} from '../controllers/conciliacion.controller.js';

const REVISAN   = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN_ESTADO', 'ADMIN', 'SUPERVISOR'];
const CONFIGURA = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN_ESTADO', 'ADMIN'];
const CAJA      = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN_ESTADO', 'ADMIN', 'SUPERVISOR', 'CAJERO', 'CASHIER'];

export async function conciliacionRoutes(fastify) {
  const revisan = { preHandler: [authenticate, requireRole(...REVISAN)] };
  const configura = { preHandler: [authenticate, requireRole(...CONFIGURA)] };

  fastify.get('/conciliacion/banco', revisan, verConciliacion);
  fastify.get('/conciliacion/banco/cargas', revisan, listarCargas);
  // El estado de cuenta puede traer miles de filas
  fastify.post('/conciliacion/banco/carga', { ...revisan, bodyLimit: 4 * 1024 * 1024 }, cargarMovimientos);
  fastify.delete('/conciliacion/banco/carga/:idCarga', revisan, borrarCarga);

  fastify.get('/conciliacion/comisiones', revisan, verComisiones);
  fastify.put('/conciliacion/comisiones', configura, guardarComisiones);

  fastify.get('/caja/referencia-usada', { preHandler: [authenticate, requireRole(...CAJA)] }, referenciaUsada);
}
