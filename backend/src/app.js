import express from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { HttpError } from './lib/http.js';
import { audit } from './lib/audit.js';
import authRoutes from './routes/auth.js';
import usuariosRoutes from './routes/usuarios.js';
import auditoriaRoutes from './routes/auditoria.js';
import psicoRoutes from './routes/psicosocial.js';
import mesasRoutes from './routes/mesas.js';
import dashboardRoutes from './routes/dashboard.js';

const app = express();
if (config.trustProxy) app.set('trust proxy', 1);
app.disable('x-powered-by');
app.use(helmet());
app.use(express.json({ limit: '200kb' }));
app.use(cookieParser());

if (config.corsOrigin) {
  // Solo necesario si el frontend se sirve desde otro origen sin proxy.
  app.use((req, res, next) => {
    if (req.headers.origin === config.corsOrigin) {
      res.setHeader('Access-Control-Allow-Origin', config.corsOrigin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Requested-With');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS');
      res.setHeader('Vary', 'Origin');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
}

// Defensa extra contra CSRF: las peticiones que modifican datos deben traer esta
// cabecera, que un formulario de otro sitio no puede enviar. Además la cookie es SameSite=Strict.
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  if (req.get('X-Requested-With') !== 'psicoseat') {
    return res.status(403).json({ error: 'Petición no permitida.' });
  }
  next();
});

app.get('/api/salud', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/auditoria', auditoriaRoutes);
app.use('/api/psicosocial', psicoRoutes);
app.use('/api/mesas', mesasRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api', (_req, res) => res.status(404).json({ error: 'Ruta no encontrada.' }));

// En producción se puede servir el frontend compilado desde el mismo servidor.
const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../PSICOSEAT_React/dist');
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));
}

// Mensajes seguros para errores de PostgreSQL conocidos.
const MENSAJES_CONSTRAINT = {
  uq_organizacion_nombre_pais: [409, 'Ya existe una organización con el mismo nombre y país.'],
  usuarios_numero_documento_key: [409, 'Ya existe un usuario con ese número de documento.'],
  usuarios_correo_key: [409, 'Ya existe un usuario con ese correo electrónico.'],
  aprendices_numero_documento_key: [409, 'Ya existe un aprendiz con ese documento.'],
  ck_atencion_fecha: [400, 'La fecha de atención no puede ser futura.'],
  coordinaciones_nombre_key: [409, 'Ya existe una coordinación con ese nombre.'],
  mesas_sectoriales_nombre_key: [409, 'Ya existe una mesa sectorial con ese nombre.'],
  tipos_entidad_nombre_key: [409, 'Ya existe un tipo de entidad con ese nombre.'],
};

// eslint-disable-next-line no-unused-vars
app.use(async (err, req, res, _next) => {
  if (err instanceof HttpError) {
    return res.status(err.status).json({ error: err.message, detalles: err.details });
  }
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'JSON inválido.' });
  if (err?.type === 'entity.too.large') return res.status(413).json({ error: 'La petición es demasiado grande.' });

  // Errores de PostgreSQL
  if (err?.code === 'P0001') return res.status(400).json({ error: err.message }); // RAISE EXCEPTION de los triggers
  if (err?.constraint && MENSAJES_CONSTRAINT[err.constraint]) {
    const [st, msg] = MENSAJES_CONSTRAINT[err.constraint];
    return res.status(st).json({ error: msg });
  }
  if (err?.code === '23505') return res.status(409).json({ error: 'Ya existe un registro con esos datos.' });
  if (err?.code === '23503') return res.status(400).json({ error: 'Hace referencia a un registro que no existe.' });
  if (err?.code === '23514' || err?.code === '23502') return res.status(400).json({ error: 'Los datos no cumplen las reglas de validación.' });

  console.error('[error]', req.method, req.originalUrl, err);
  await audit(req, { accion: 'ERROR_INTERNO', entidad: `${req.method} ${req.baseUrl || req.path}`.slice(0, 100), resultado: 'Error', detalle: String(err?.code || err?.message || 'desconocido').slice(0, 200) });
  res.status(500).json({ error: 'Ocurrió un error interno. Intente de nuevo.' });
});

export default app;
