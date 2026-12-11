import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { config } from '../config.js';
import { one, tx, query } from '../db.js';
import { HttpError, wrap, parse, texto } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { authenticate, cargarUsuario, cookieOpts, firmarToken } from '../middleware/auth.js';

const router = Router();
const BCRYPT_COST = 12;
// Hash falso para igualar el tiempo de respuesta cuando el documento no existe.
const DUMMY_HASH = bcrypt.hashSync('no-existe', BCRYPT_COST);

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Demasiados intentos. Espere 15 minutos e intente de nuevo.' },
});

export const passwordSchema = z
  .string({ required_error: 'La contraseña es obligatoria.' })
  .min(8, 'La contraseña debe tener mínimo 8 caracteres.')
  .max(72, 'La contraseña admite máximo 72 caracteres.');

export const publicUser = (u) => ({
  id: u.id, nombres: u.nombres, apellidos: u.apellidos, documento: u.documento,
  correo: u.correo, rol: u.rol, permisos: u.permisos,
});

// ¿Hace falta crear el primer administrador?
router.get('/estado', wrap(async (_req, res) => {
  const r = await one('SELECT COUNT(*)::int AS n FROM usuarios');
  res.json({ requiereBootstrap: r.n === 0 });
}));

// Registro SOLO para el primer usuario del sistema (queda como Administrador).
// Después de eso, las cuentas las crea un administrador desde "Perfiles y permisos".
// Así nadie puede autoasignarse un rol desde el navegador.
router.post('/registro-inicial', loginLimiter, wrap(async (req, res) => {
  const d = parse(z.object({
    nombres: texto(100, 'Los nombres'),
    apellidos: texto(100, 'Los apellidos'),
    tipoDocumento: z.enum(['CC', 'CE', 'Pasaporte', 'TI', 'PPT']),
    numeroDocumento: texto(30, 'El número de documento'),
    correo: z.string().trim().toLowerCase().email('Correo electrónico inválido.').max(150),
    password: passwordSchema,
  }), req.body);

  const hash = await bcrypt.hash(d.password, BCRYPT_COST);
  const nuevo = await tx(async (c) => {
    // Bloqueo para evitar dos "primeros usuarios" simultáneos.
    await c.query('LOCK TABLE usuarios IN EXCLUSIVE MODE');
    const { rows } = await c.query('SELECT COUNT(*)::int AS n FROM usuarios');
    if (rows[0].n > 0) throw new HttpError(403, 'El sistema ya tiene usuarios. Pida a un administrador que cree su cuenta.');
    const r = await c.query(
      `INSERT INTO usuarios (id_rol, nombres, apellidos, tipo_documento, numero_documento, correo, password_hash)
       VALUES ((SELECT id_rol FROM roles WHERE nombre='Administrador'), $1,$2,$3,$4,$5,$6)
       RETURNING id_usuario`,
      [d.nombres, d.apellidos, d.tipoDocumento, d.numeroDocumento, d.correo, hash],
    );
    return r.rows[0].id_usuario;
  });
  const u = await cargarUsuario(nuevo);
  await audit(req, { accion: 'REGISTRO_INICIAL', entidad: 'usuarios', idRegistro: nuevo, usuario: u, detalle: 'Primer administrador creado' });
  res.status(201).json({ ok: true });
}));

router.post('/login', loginLimiter, wrap(async (req, res) => {
  const d = parse(z.object({
    documento: texto(30, 'El número de documento'),
    password: z.string().min(1, 'La contraseña es obligatoria.').max(200),
  }), req.body);

  const row = await one(
    'SELECT id_usuario AS id, password_hash, activo FROM usuarios WHERE numero_documento = $1',
    [d.documento],
  );
  const ok = await bcrypt.compare(d.password, row?.passwordHash ?? DUMMY_HASH);
  const generico = new HttpError(401, 'Documento o contraseña incorrectos.');

  if (!row || !ok) {
    await audit(req, {
      accion: 'LOGIN', entidad: 'usuarios', idRegistro: row?.id ?? null, resultado: 'Denegado',
      detalle: 'Credenciales incorrectas', usuario: row ? { id: row.id } : null,
    });
    throw generico;
  }
  const user = await cargarUsuario(row.id);
  if (!row.activo || !user.rolActivo) {
    await audit(req, { accion: 'LOGIN', entidad: 'usuarios', idRegistro: row.id, resultado: 'Denegado', detalle: 'Cuenta inactiva', usuario: user });
    throw generico;
  }
  await query('UPDATE usuarios SET ultimo_acceso = CURRENT_TIMESTAMP WHERE id_usuario = $1', [row.id]);
  await audit(req, { accion: 'LOGIN', entidad: 'usuarios', idRegistro: row.id, usuario: user });
  res.cookie(config.cookieName, firmarToken(row.id), cookieOpts());
  res.json({ usuario: publicUser(user) });
}));

router.post('/logout', authenticate, wrap(async (req, res) => {
  await audit(req, { accion: 'LOGOUT', entidad: 'usuarios', idRegistro: req.user.id });
  res.clearCookie(config.cookieName, { ...cookieOpts(), maxAge: undefined });
  res.json({ ok: true });
}));

router.get('/me', authenticate, (req, res) => res.json({ usuario: publicUser(req.user) }));

export default router;
