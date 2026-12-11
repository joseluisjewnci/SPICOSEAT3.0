import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { one } from '../db.js';
import { HttpError, wrap } from '../lib/http.js';
import { audit } from '../lib/audit.js';

export async function cargarUsuario(id) {
  const u = await one(
    `SELECT u.id_usuario AS id, u.nombres, u.apellidos, u.numero_documento AS documento,
            u.correo, u.activo, u.id_rol, r.nombre AS rol, r.activo AS rol_activo,
            COALESCE(array_agg(p.codigo ORDER BY p.codigo) FILTER (WHERE p.codigo IS NOT NULL), '{}') AS permisos
       FROM usuarios u
       JOIN roles r ON r.id_rol = u.id_rol
       LEFT JOIN rol_permiso rp ON rp.id_rol = r.id_rol
       LEFT JOIN permisos p ON p.id_permiso = rp.id_permiso
      WHERE u.id_usuario = $1
      GROUP BY u.id_usuario, r.id_rol`,
    [id],
  );
  return u;
}

export function firmarToken(idUsuario) {
  return jwt.sign({ sub: String(idUsuario) }, config.jwtSecret, {
    expiresIn: `${config.jwtExpiresHours}h`,
  });
}

export const cookieOpts = () => ({
  httpOnly: true,
  sameSite: 'strict',
  secure: config.isProd,
  maxAge: config.jwtExpiresHours * 3600 * 1000,
  path: '/',
});

/** Exige sesión válida. Los permisos se leen de la BD en cada petición,
 *  así que revocar un permiso o desactivar a alguien surte efecto de inmediato. */
export const authenticate = wrap(async (req, _res, next) => {
  const token = req.cookies?.[config.cookieName];
  if (!token) throw new HttpError(401, 'Debe iniciar sesión.');
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new HttpError(401, 'Su sesión expiró. Inicie sesión de nuevo.');
  }
  const user = await cargarUsuario(payload.sub);
  if (!user || !user.activo || !user.rolActivo) {
    throw new HttpError(401, 'Su cuenta no está activa.');
  }
  req.user = user;
  next();
});

export const can = (req, codigo) => req.user?.permisos?.includes(codigo) ?? false;

/** Exige AL MENOS UNO de los permisos indicados. */
export const requirePermiso = (...codigos) =>
  wrap(async (req, _res, next) => {
    if (codigos.some((c) => can(req, c))) return next();
    await audit(req, {
      accion: 'ACCESO_DENEGADO',
      entidad: `${req.method} ${req.baseUrl}${req.path}`.slice(0, 100),
      resultado: 'Denegado',
      detalle: `Requiere: ${codigos.join(' | ')}`,
    });
    throw new HttpError(403, 'No tiene permiso para realizar esta acción.');
  });
