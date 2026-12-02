// src/routes/academia.routes.js
import { authenticate, requireRole } from '../middlewares/auth.js';
import { operadorMatriz } from '../services/alcance.service.js';
import { authenticateCliente } from '../middlewares/authDelivery.js';
import {
  listarCursos, listarCursosCliente, detalleCurso, iniciarLeccion, completarLeccion, responderQuiz, completarCurso,
  listarComentarios, crearComentario, eliminarComentario,
  misDiplomas, verConstancia,
} from '../controllers/academia.controller.js';
import {
  listarCursosAdmin, detalleCursoAdmin, crearCurso, editarCurso, eliminarCurso,
  guardarVisibilidad, usuariosAsignables,
  crearModulo, editarModulo, eliminarModulo,
  crearLeccion, editarLeccion, eliminarLeccion, subirArchivoLeccion,
  guardarQuiz, analitica, analiticaCurso,
} from '../controllers/academia.admin.controller.js';

// Alumnos: todos los roles con acceso a la pantalla /academia
const ROLES = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN_ESTADO', 'ADMIN', 'SUPERVISOR', 'CAJERO'];
// Autoría/analítica: roles de red
const CORP  = ['SUPER_ADMIN', 'ADMIN_PAIS', 'ADMIN_ESTADO'];
// Tarea 30: los cursos los crea solo VIDA (corporativo y el ADMIN de la
// Matriz) y se los manda a las tiendas; el empresario de tienda no crea cursos.
async function soloVida(request, reply) {
  if (CORP.includes(request.user?.TipoUsuario)) return;
  if ((await operadorMatriz(request.user)).permitido) return;
  return reply.code(403).send({ error: 'Los cursos de la Academia los crea VIDA' });
}

export async function academiaRoutes(fastify) {
  // ── LEARNER ────────────────────────────────────────────────────────────────
  fastify.get('/academia/cursos',
    { preHandler: [authenticate, requireRole(...ROLES)] }, listarCursos);
  fastify.get('/academia/cursos/:idCurso',
    { preHandler: [authenticate, requireRole(...ROLES)] }, detalleCurso);
  fastify.post('/academia/cursos/:idCurso/completar',
    { preHandler: [authenticate, requireRole(...ROLES)] }, completarCurso);
  fastify.post('/academia/lecciones/:idLeccion/iniciar',
    { preHandler: [authenticate, requireRole(...ROLES)] }, iniciarLeccion);
  fastify.post('/academia/lecciones/:idLeccion/completar',
    { preHandler: [authenticate, requireRole(...ROLES)] }, completarLeccion);
  fastify.post('/academia/lecciones/:idLeccion/quiz/responder',
    { preHandler: [authenticate, requireRole(...ROLES)] }, responderQuiz);

  // Comentarios
  fastify.get('/academia/cursos/:idCurso/comentarios',
    { preHandler: [authenticate, requireRole(...ROLES)] }, listarComentarios);
  fastify.post('/academia/cursos/:idCurso/comentarios',
    { preHandler: [authenticate, requireRole(...ROLES)] }, crearComentario);
  fastify.delete('/academia/comentarios/:idComentario',
    { preHandler: [authenticate, requireRole(...ROLES)] }, eliminarComentario);

  // Diplomas / constancias
  fastify.get('/academia/diplomas',
    { preHandler: [authenticate, requireRole(...ROLES)] }, misDiplomas);
  fastify.get('/academia/constancia/:folio',
    { preHandler: [authenticate, requireRole(...ROLES)] }, verConstancia);

  // ── AUTORÍA (corporativo) ────────────────────────────────────────────────
  fastify.get('/academia/admin/cursos',
    { preHandler: [authenticate, soloVida] }, listarCursosAdmin);
  fastify.get('/academia/admin/cursos/:idCurso',
    { preHandler: [authenticate, soloVida] }, detalleCursoAdmin);
  fastify.post('/academia/admin/cursos',
    { preHandler: [authenticate, soloVida] }, crearCurso);
  fastify.put('/academia/admin/cursos/:idCurso',
    { preHandler: [authenticate, soloVida] }, editarCurso);
  fastify.delete('/academia/admin/cursos/:idCurso',
    { preHandler: [authenticate, soloVida] }, eliminarCurso);

  fastify.put('/academia/admin/cursos/:idCurso/visibilidad',
    { preHandler: [authenticate, soloVida] }, guardarVisibilidad);
  fastify.get('/academia/admin/usuarios',
    { preHandler: [authenticate, soloVida] }, usuariosAsignables);

  // Módulos
  fastify.post('/academia/admin/cursos/:idCurso/modulos',
    { preHandler: [authenticate, soloVida] }, crearModulo);
  fastify.put('/academia/admin/modulos/:idModulo',
    { preHandler: [authenticate, soloVida] }, editarModulo);
  fastify.delete('/academia/admin/modulos/:idModulo',
    { preHandler: [authenticate, soloVida] }, eliminarModulo);

  // Lecciones
  fastify.post('/academia/admin/modulos/:idModulo/lecciones',
    { preHandler: [authenticate, soloVida] }, crearLeccion);
  fastify.put('/academia/admin/lecciones/:idLeccion',
    { preHandler: [authenticate, soloVida] }, editarLeccion);
  fastify.delete('/academia/admin/lecciones/:idLeccion',
    { preHandler: [authenticate, soloVida] }, eliminarLeccion);
  fastify.post('/academia/admin/lecciones/:idLeccion/video',
    { preHandler: [authenticate, soloVida] }, subirArchivoLeccion);
  fastify.put('/academia/admin/lecciones/:idLeccion/quiz',
    { preHandler: [authenticate, soloVida] }, guardarQuiz);

  // Analítica
  fastify.get('/academia/admin/analitica',
    { preHandler: [authenticate, soloVida] }, analitica);
  fastify.get('/academia/admin/analitica/curso/:idCurso',
    { preHandler: [authenticate, soloVida] }, analiticaCurso);

  // ── CLIENTE (app móvil) — mismos handlers, actor = request.cliente ───────────
  // El controller deriva el actor de request.cliente (TipoActor='CLIENTE').
  fastify.get('/delivery/cliente/academia/cursos',
    { preHandler: [authenticateCliente] }, listarCursosCliente);
  fastify.get('/delivery/cliente/academia/cursos/:idCurso',
    { preHandler: [authenticateCliente] }, detalleCurso);
  fastify.post('/delivery/cliente/academia/cursos/:idCurso/completar',
    { preHandler: [authenticateCliente] }, completarCurso);
  fastify.post('/delivery/cliente/academia/lecciones/:idLeccion/iniciar',
    { preHandler: [authenticateCliente] }, iniciarLeccion);
  fastify.post('/delivery/cliente/academia/lecciones/:idLeccion/completar',
    { preHandler: [authenticateCliente] }, completarLeccion);
  fastify.post('/delivery/cliente/academia/lecciones/:idLeccion/quiz/responder',
    { preHandler: [authenticateCliente] }, responderQuiz);
  fastify.get('/delivery/cliente/academia/cursos/:idCurso/comentarios',
    { preHandler: [authenticateCliente] }, listarComentarios);
  fastify.post('/delivery/cliente/academia/cursos/:idCurso/comentarios',
    { preHandler: [authenticateCliente] }, crearComentario);
  fastify.delete('/delivery/cliente/academia/comentarios/:idComentario',
    { preHandler: [authenticateCliente] }, eliminarComentario);
  fastify.get('/delivery/cliente/academia/diplomas',
    { preHandler: [authenticateCliente] }, misDiplomas);
  fastify.get('/delivery/cliente/academia/constancia/:folio',
    { preHandler: [authenticateCliente] }, verConstancia);
}
