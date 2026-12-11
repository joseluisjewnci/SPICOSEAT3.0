import { Router } from 'express';
import { query, one } from '../db.js';
import { wrap } from '../lib/http.js';
import { authenticate, can } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// Resumen del panel principal: cada bloque se incluye solo si el usuario tiene el permiso.
router.get('/', wrap(async (req, res) => {
  const out = {};
  if (can(req, 'PSICO_INDICADORES_CONSULTAR')) {
    out.psicosocial = await one(
      `SELECT COUNT(*)::int AS atenciones, COUNT(DISTINCT id_aprendiz)::int AS aprendices
         FROM atenciones_psicosociales`);
  }
  if (can(req, 'PSICO_ATENCION_CREAR')) {
    out.misAtenciones = (await one(
      'SELECT COUNT(*)::int AS n FROM atenciones_psicosociales WHERE id_profesional = $1', [req.user.id])).n;
  }
  if (can(req, 'MESA_INDICADORES_CONSULTAR') || can(req, 'MESA_ORGANIZACION_GESTIONAR')) {
    out.organizaciones = (await one('SELECT COUNT(*)::int AS n FROM organizaciones')).n;
  }
  if (can(req, 'MESA_TAREAS_GESTIONAR')) {
    out.tareasPendientes = (await one("SELECT COUNT(*)::int AS n FROM tareas_seguimiento WHERE estado = 'Pendiente'")).n;
    out.tareasVencidas = (await one('SELECT COUNT(*)::int AS n FROM vw_tareas_vencidas')).n;
    out.proximosContactos = await query(
      `SELECT t.id_tarea, t.fecha_programada, o.nombre AS organizacion,
              u.nombres || ' ' || u.apellidos AS responsable, t.fecha_programada < CURRENT_DATE AS vencida
         FROM tareas_seguimiento t
         JOIN organizaciones o ON o.id_organizacion = t.id_organizacion
         JOIN usuarios u ON u.id_usuario = t.id_responsable
        WHERE t.estado = 'Pendiente' ORDER BY t.fecha_programada LIMIT 5`);
  }
  res.json(out);
}));

export default router;
