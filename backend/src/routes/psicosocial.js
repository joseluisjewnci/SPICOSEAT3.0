import { Router } from 'express';
import { z } from 'zod';
import { query, one, tx } from '../db.js';
import { HttpError, wrap, parse, texto, textoOpc, fecha, idParam, idNum, emptyToUndef } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { authenticate, requirePermiso } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const TIPOS_DOC = ['CC', 'CE', 'Pasaporte', 'TI', 'PPT', 'RC', 'PEP'];
const likeEscape = (s) => s.replace(/[\\%_]/g, (c) => '\\' + c);

// ---------------------------------------------------------------
// Catálogo de coordinaciones
// ---------------------------------------------------------------
router.get('/coordinaciones',
  requirePermiso('PSICO_ATENCION_CREAR', 'PSICO_ANTECEDENTES_CONSULTAR', 'PSICO_INDICADORES_CONSULTAR'),
  wrap(async (_req, res) => {
    res.json(await query('SELECT id_coordinacion, nombre FROM coordinaciones WHERE activa ORDER BY nombre'));
  }));

router.post('/coordinaciones', requirePermiso('USUARIOS_GESTIONAR'), wrap(async (req, res) => {
  const d = parse(z.object({ nombre: texto(150, 'El nombre'), descripcion: textoOpc(500) }), req.body);
  const r = await one(
    'INSERT INTO coordinaciones (nombre, descripcion) VALUES ($1,$2) RETURNING id_coordinacion, nombre',
    [d.nombre, d.descripcion]);
  await audit(req, { accion: 'COORDINACION_CREAR', entidad: 'coordinaciones', idRegistro: r.idCoordinacion });
  res.status(201).json(r);
}));

// ---------------------------------------------------------------
// Aprendices: búsqueda y consulta de historial (confidencial)
// ---------------------------------------------------------------
router.get('/aprendices', requirePermiso('PSICO_ANTECEDENTES_CONSULTAR'), wrap(async (req, res) => {
  const { q } = parse(z.object({ q: z.string().trim().min(2, 'Escriba al menos 2 caracteres.').max(100) }), req.query);
  const like = `%${likeEscape(q)}%`;
  const filas = await query(
    `SELECT ap.id_aprendiz, ap.tipo_documento, ap.numero_documento, ap.nombres, ap.apellidos,
            ap.ficha, ap.programa_formacion, ap.estado,
            COUNT(at.id_atencion)::int AS total_atenciones,
            MAX(at.fecha_atencion) AS ultima_atencion
       FROM aprendices ap
       LEFT JOIN atenciones_psicosociales at ON at.id_aprendiz = ap.id_aprendiz
      WHERE ap.numero_documento ILIKE $1 ESCAPE '\\'
         OR (ap.nombres || ' ' || ap.apellidos) ILIKE $1 ESCAPE '\\'
      GROUP BY ap.id_aprendiz
      ORDER BY ap.apellidos, ap.nombres
      LIMIT 25`, [like]);
  await audit(req, { accion: 'APRENDIZ_BUSCAR', entidad: 'aprendices', detalle: `${filas.length} resultado(s)` });
  res.json(filas);
}));

// Datos mínimos para autocompletar el formulario de nueva atención.
router.get('/aprendices/documento/:numero',
  requirePermiso('PSICO_ATENCION_CREAR', 'PSICO_ANTECEDENTES_CONSULTAR'),
  wrap(async (req, res) => {
    const a = await one(
      `SELECT id_aprendiz, tipo_documento, numero_documento, nombres, apellidos
         FROM aprendices WHERE numero_documento = $1`, [req.params.numero.trim()]);
    res.json(a); // null si no existe
  }));

router.get('/aprendices/:id/historial', requirePermiso('PSICO_ANTECEDENTES_CONSULTAR'), wrap(async (req, res) => {
  const id = idParam(req.params.id);
  const aprendiz = await one(
    `SELECT id_aprendiz, tipo_documento, numero_documento, nombres, apellidos, correo, telefono,
            ficha, programa_formacion, estado
       FROM aprendices WHERE id_aprendiz = $1`, [id]);
  if (!aprendiz) throw new HttpError(404, 'Aprendiz no encontrado.');

  const atenciones = await query(
    `SELECT at.id_atencion, at.fecha_atencion, at.motivo_consulta, at.observaciones, at.creado_en,
            at.id_profesional, u.nombres || ' ' || u.apellidos AS profesional,
            c.nombre AS coordinacion
       FROM atenciones_psicosociales at
       JOIN usuarios u ON u.id_usuario = at.id_profesional
       LEFT JOIN coordinaciones c ON c.id_coordinacion = at.id_coordinacion
      WHERE at.id_aprendiz = $1
      ORDER BY at.fecha_atencion, at.id_atencion`, [id]);

  const ids = atenciones.map((a) => a.idAtencion);
  const seguimientos = ids.length
    ? await query(
        `SELECT s.id_seguimiento, s.id_atencion, s.fecha_seguimiento, s.observaciones,
                u.nombres || ' ' || u.apellidos AS profesional
           FROM seguimientos_psicosociales s JOIN usuarios u ON u.id_usuario = s.id_profesional
          WHERE s.id_atencion = ANY($1::bigint[])
          ORDER BY s.fecha_seguimiento, s.id_seguimiento`, [ids])
    : [];

  await audit(req, { accion: 'HISTORIAL_CONSULTAR', entidad: 'aprendices', idRegistro: id });
  res.json({
    aprendiz,
    atenciones: atenciones.map((a) => ({
      ...a, seguimientos: seguimientos.filter((s) => s.idAtencion === a.idAtencion),
    })),
  });
}));

// ---------------------------------------------------------------
// Atención inicial (crea el aprendiz si todavía no existe)
// ---------------------------------------------------------------
const atencionSchema = z.object({
  aprendiz: z.object({
    tipoDocumento: z.enum(TIPOS_DOC),
    numeroDocumento: texto(30, 'El documento del aprendiz'),
    nombres: textoOpc(100),
    apellidos: textoOpc(100),
    correo: textoOpc(150), telefono: textoOpc(30),
    ficha: textoOpc(30), programaFormacion: textoOpc(150),
  }),
  idCoordinacion: idNum.optional().nullable(),
  fechaAtencion: fecha,
  motivoConsulta: texto(4000, 'El motivo de consulta'),
  observaciones: texto(8000, 'Las observaciones'),
});

router.post('/atenciones', requirePermiso('PSICO_ATENCION_CREAR'), wrap(async (req, res) => {
  const d = parse(atencionSchema, req.body);
  const out = await tx(async (c) => {
    let { rows } = await c.query('SELECT id_aprendiz FROM aprendices WHERE numero_documento = $1', [d.aprendiz.numeroDocumento]);
    let idAprendiz = rows[0]?.id_aprendiz;
    let creado = false;
    if (!idAprendiz) {
      if (!d.aprendiz.nombres || !d.aprendiz.apellidos) {
        throw new HttpError(400, 'El aprendiz no está registrado: indique nombres y apellidos.');
      }
      ({ rows } = await c.query(
        `INSERT INTO aprendices (tipo_documento, numero_documento, nombres, apellidos, correo, telefono, ficha, programa_formacion)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id_aprendiz`,
        [d.aprendiz.tipoDocumento, d.aprendiz.numeroDocumento, d.aprendiz.nombres, d.aprendiz.apellidos,
         d.aprendiz.correo, d.aprendiz.telefono, d.aprendiz.ficha, d.aprendiz.programaFormacion]));
      idAprendiz = rows[0].id_aprendiz; creado = true;
    }
    const r = await c.query(
      `INSERT INTO atenciones_psicosociales
         (id_aprendiz, id_profesional, id_coordinacion, fecha_atencion, motivo_consulta, observaciones)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id_atencion`,
      [idAprendiz, req.user.id, d.idCoordinacion ?? null, d.fechaAtencion, d.motivoConsulta, d.observaciones]);
    return { idAtencion: r.rows[0].id_atencion, idAprendiz, aprendizCreado: creado };
  });
  await audit(req, {
    accion: 'ATENCION_CREAR', entidad: 'atenciones_psicosociales', idRegistro: out.idAtencion,
    detalle: out.aprendizCreado ? 'Aprendiz nuevo registrado' : null,
  });
  res.status(201).json(out);
}));

// ---------------------------------------------------------------
// Seguimientos (inmutables: solo se crean)
// ---------------------------------------------------------------
router.post('/atenciones/:id/seguimientos', requirePermiso('PSICO_SEGUIMIENTO_CREAR'), wrap(async (req, res) => {
  const id = idParam(req.params.id);
  const d = parse(z.object({
    fechaSeguimiento: z.string().datetime({ offset: true, message: 'Fecha y hora inválidas.' }).optional(),
    observaciones: texto(8000, 'Las observaciones'),
  }), req.body);
  const r = await one(
    `INSERT INTO seguimientos_psicosociales (id_atencion, id_profesional, fecha_seguimiento, observaciones)
     VALUES ($1,$2,COALESCE($3::timestamptz, CURRENT_TIMESTAMP),$4)
     RETURNING id_seguimiento, fecha_seguimiento`,
    [id, req.user.id, d.fechaSeguimiento ?? null, d.observaciones]);
  await audit(req, { accion: 'SEGUIMIENTO_CREAR', entidad: 'seguimientos_psicosociales', idRegistro: r.idSeguimiento, detalle: `Atención ${id}` });
  res.status(201).json(r);
}));

// ---------------------------------------------------------------
// Indicadores (usa la vista vw_indicadores_atenciones)
// ---------------------------------------------------------------
router.get('/indicadores', requirePermiso('PSICO_INDICADORES_CONSULTAR'), wrap(async (req, res) => {
  const opc = (s) => z.preprocess(emptyToUndef, s.optional());
  const f = parse(z.object({
    idProfesional: opc(idNum), idCoordinacion: opc(idNum), desde: opc(fecha), hasta: opc(fecha),
  }), req.query);
  const p = [f.idProfesional ?? null, f.idCoordinacion ?? null, f.desde ?? null, f.hasta ?? null];
  const F = `
    WITH f AS (
      SELECT * FROM vw_indicadores_atenciones
       WHERE ($1::bigint IS NULL OR id_profesional = $1)
         AND ($2::bigint IS NULL OR id_coordinacion = $2)
         AND ($3::date IS NULL OR periodo >= DATE_TRUNC('month', $3::date)::date)
         AND ($4::date IS NULL OR periodo <= $4::date))`;

  const [resumen, porPeriodo, porProfesional, porCoordinacion, profesionales, coordinaciones] = await Promise.all([
    one(`${F} SELECT COALESCE(SUM(total_atenciones),0)::int AS total,
                     COUNT(DISTINCT id_profesional)::int AS profesionales,
                     COUNT(DISTINCT id_coordinacion)::int AS coordinaciones FROM f`, p),
    query(`${F} SELECT TO_CHAR(periodo,'YYYY-MM') AS periodo, SUM(total_atenciones)::int AS total
                 FROM f GROUP BY periodo ORDER BY periodo`, p),
    query(`${F} SELECT u.nombres || ' ' || u.apellidos AS nombre, SUM(f.total_atenciones)::int AS total
                 FROM f JOIN usuarios u ON u.id_usuario = f.id_profesional
                 GROUP BY u.id_usuario ORDER BY total DESC, nombre`, p),
    query(`${F} SELECT COALESCE(c.nombre,'Sin coordinación') AS nombre, SUM(f.total_atenciones)::int AS total
                 FROM f LEFT JOIN coordinaciones c ON c.id_coordinacion = f.id_coordinacion
                 GROUP BY c.nombre ORDER BY total DESC, nombre`, p),
    query(`SELECT DISTINCT u.id_usuario AS id, u.nombres || ' ' || u.apellidos AS nombre
             FROM atenciones_psicosociales a JOIN usuarios u ON u.id_usuario = a.id_profesional
            ORDER BY nombre`),
    query('SELECT id_coordinacion AS id, nombre FROM coordinaciones WHERE activa ORDER BY nombre'),
  ]);
  await audit(req, { accion: 'INDICADORES_PSICO_CONSULTAR', entidad: 'atenciones_psicosociales' });
  res.json({ ...resumen, porPeriodo, porProfesional, porCoordinacion, filtros: { profesionales, coordinaciones } });
}));

export default router;
