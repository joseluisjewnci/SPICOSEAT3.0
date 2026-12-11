import { Router } from 'express';
import { z } from 'zod';
import { query, one } from '../db.js';
import { wrap, parse, fecha, emptyToUndef } from '../lib/http.js';
import { authenticate, requirePermiso } from '../middleware/auth.js';
import { audit } from '../lib/audit.js';

const router = Router();
router.use(authenticate, requirePermiso('AUDITORIA_CONSULTAR'));

const opc = (s) => z.preprocess(emptyToUndef, s.optional());

router.get('/', wrap(async (req, res) => {
  const f = parse(z.object({
    idUsuario: opc(z.coerce.number().int().positive()),
    entidad: opc(z.string().max(100)),
    accion: opc(z.string().max(100)),
    resultado: opc(z.enum(['Exitoso', 'Denegado', 'Error'])),
    desde: opc(fecha), hasta: opc(fecha),
    pagina: z.preprocess(emptyToUndef, z.coerce.number().int().min(1).default(1)),
    porPagina: z.preprocess(emptyToUndef, z.coerce.number().int().min(1).max(100).default(25)),
  }), req.query);

  const where = []; const p = [];
  const add = (sql, v) => { p.push(v); where.push(sql.replace('?', `$${p.length}`)); };
  if (f.idUsuario) add('a.id_usuario = ?', f.idUsuario);
  if (f.entidad) add('a.entidad ILIKE ?', `%${f.entidad}%`);
  if (f.accion) add('a.accion ILIKE ?', `%${f.accion}%`);
  if (f.resultado) add('a.resultado = ?', f.resultado);
  if (f.desde) add('a.fecha_hora >= ?::date', f.desde);
  if (f.hasta) add("a.fecha_hora < (?::date + 1)", f.hasta);
  const W = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const total = (await one(`SELECT COUNT(*)::int AS n FROM auditoria a ${W}`, p)).n;
  const filas = await query(
    `SELECT a.id_auditoria AS id, a.fecha_hora, a.accion, a.entidad, a.id_registro, a.resultado,
            a.detalle, a.direccion_ip, a.rol_en_evento AS rol,
            u.nombres || ' ' || u.apellidos AS usuario
       FROM auditoria a LEFT JOIN usuarios u ON u.id_usuario = a.id_usuario
       ${W} ORDER BY a.fecha_hora DESC, a.id_auditoria DESC
       LIMIT ${f.porPagina} OFFSET ${(f.pagina - 1) * f.porPagina}`, p);
  await audit(req, { accion: 'AUDITORIA_CONSULTAR', entidad: 'auditoria' });
  res.json({ total, pagina: f.pagina, porPagina: f.porPagina, filas });
}));

export default router;
