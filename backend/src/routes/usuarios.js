import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { query, one } from '../db.js';
import { HttpError, wrap, parse, texto, idParam, idNum } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { authenticate, requirePermiso } from '../middleware/auth.js';
import { passwordSchema } from './auth.js';

const router = Router();
router.use(authenticate, requirePermiso('USUARIOS_GESTIONAR'));

const SELECT_USUARIO = `
  SELECT u.id_usuario AS id, u.nombres, u.apellidos, u.tipo_documento, u.numero_documento AS documento,
         u.correo, u.activo, u.ultimo_acceso, u.creado_en, u.id_rol, r.nombre AS rol
    FROM usuarios u JOIN roles r ON r.id_rol = u.id_rol`;

router.get('/', wrap(async (_req, res) => {
  res.json(await query(`${SELECT_USUARIO} ORDER BY u.apellidos, u.nombres`));
}));

// Roles con sus permisos (para la pantalla de Perfiles y permisos).
router.get('/roles', wrap(async (_req, res) => {
  const roles = await query('SELECT id_rol, nombre, descripcion, activo FROM roles ORDER BY id_rol');
  const permisos = await query(
    `SELECT rp.id_rol, p.codigo, p.nombre, p.modulo, p.descripcion
       FROM rol_permiso rp JOIN permisos p ON p.id_permiso = rp.id_permiso
      ORDER BY p.modulo, p.codigo`,
  );
  res.json(roles.map((r) => ({ ...r, permisos: permisos.filter((p) => p.idRol === r.idRol) })));
}));

const crearSchema = z.object({
  nombres: texto(100, 'Los nombres'),
  apellidos: texto(100, 'Los apellidos'),
  tipoDocumento: z.enum(['CC', 'CE', 'Pasaporte', 'TI', 'PPT']),
  numeroDocumento: texto(30, 'El número de documento'),
  correo: z.string().trim().toLowerCase().email('Correo electrónico inválido.').max(150),
  idRol: idNum,
  password: passwordSchema,
});

router.post('/', wrap(async (req, res) => {
  const d = parse(crearSchema, req.body);
  const hash = await bcrypt.hash(d.password, 12);
  const r = await one(
    `INSERT INTO usuarios (id_rol, nombres, apellidos, tipo_documento, numero_documento, correo, password_hash)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id_usuario AS id`,
    [d.idRol, d.nombres, d.apellidos, d.tipoDocumento, d.numeroDocumento, d.correo, hash],
  );
  await audit(req, { accion: 'USUARIO_CREAR', entidad: 'usuarios', idRegistro: r.id, detalle: `Rol asignado id=${d.idRol}` });
  res.status(201).json(await one(`${SELECT_USUARIO} WHERE u.id_usuario = $1`, [r.id]));
}));

const editarSchema = z.object({
  nombres: texto(100, 'Los nombres').optional(),
  apellidos: texto(100, 'Los apellidos').optional(),
  correo: z.string().trim().toLowerCase().email('Correo electrónico inválido.').max(150).optional(),
  idRol: idNum.optional(),
  activo: z.boolean().optional(),
  password: passwordSchema.optional(),
});

router.patch('/:id', wrap(async (req, res) => {
  const id = idParam(req.params.id);
  const d = parse(editarSchema, req.body);

  // Evita que el administrador se bloquee a sí mismo.
  if (id === req.user.id && (d.activo === false || (d.idRol && d.idRol !== req.user.idRol))) {
    throw new HttpError(400, 'No puede desactivar su propia cuenta ni cambiar su propio rol.');
  }
  const campos = []; const vals = [];
  const set = (col, v) => { vals.push(v); campos.push(`${col} = $${vals.length}`); };
  if (d.nombres !== undefined) set('nombres', d.nombres);
  if (d.apellidos !== undefined) set('apellidos', d.apellidos);
  if (d.correo !== undefined) set('correo', d.correo);
  if (d.idRol !== undefined) set('id_rol', d.idRol);
  if (d.activo !== undefined) set('activo', d.activo);
  if (d.password !== undefined) set('password_hash', await bcrypt.hash(d.password, 12));
  if (!campos.length) throw new HttpError(400, 'No hay cambios para guardar.');

  vals.push(id);
  const r = await one(
    `UPDATE usuarios SET ${campos.join(', ')}, actualizado_en = CURRENT_TIMESTAMP
      WHERE id_usuario = $${vals.length} RETURNING id_usuario AS id`, vals);
  if (!r) throw new HttpError(404, 'Usuario no encontrado.');

  const cambios = Object.keys(d).map((k) => (k === 'password' ? 'contraseña' : k)).join(', ');
  await audit(req, { accion: 'USUARIO_EDITAR', entidad: 'usuarios', idRegistro: id, detalle: `Campos: ${cambios}` });
  res.json(await one(`${SELECT_USUARIO} WHERE u.id_usuario = $1`, [id]));
}));

export default router;
