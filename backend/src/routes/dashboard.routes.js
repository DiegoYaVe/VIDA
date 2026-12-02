// src/routes/dashboard.routes.js
import { getStats } from '../controllers/dashboard.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { pendientesPanel } from '../controllers/pendientes.controller.js';

export async function dashboardRoutes(fastify) {
  fastify.get('/dashboard/stats', { preHandler: [authenticate] }, getStats);
  // Notificaciones rojas del menú lateral (tarea 33)
  fastify.get('/dashboard/pendientes', { preHandler: [authenticate] }, pendientesPanel);
}
