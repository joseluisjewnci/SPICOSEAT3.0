import { Router } from 'express';
import { z } from 'zod';
import { query, one, tx } from '../db.js';
import { HttpError, wrap, parse, texto, textoOpc, fecha, idParam, idNum, emptyToUndef } from '../lib/http.js';
import { audit } from '../lib/audit.js';
import { authenticate, requirePermiso, can } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const ESTADOS = ['Identificada', 'Contactada', 'Con respuesta', 'Pendiente de respuesta', 'Vinculada'];
const MEDIOS = ['Correo', 'Teléfono', 'Celular', 'Sitio web', 'Otro'];
const opc = (s) => z.preprocess(emptyToUndef, s.optional());

const P_ORG = 'MESA_ORGANIZACION_GESTIONAR';
const P_CAT = 'MESA_CATEGORIZAR';
const P_COM = 'MESA_COMUNICACION_GESTIONAR';
const P_GES = 'MESA_GESTION_REGISTRAR';
const P_TAR = 'MESA_TAREAS_GESTIONAR';
const P_IND = 'MESA_INDICADORES_CONSULTAR';
const CUALQUIERA_MESA = [P_ORG, P_CAT, P_COM, P_GES, P_TAR, P_IND];

// ---------------------------------------------------------------
// Catálogos: mesas, tipos de entidad, responsables
// ---------------------------------------------------------------
router.get('/catalogos', requirePermiso(...CUALQUIERA_MESA), wrap(async (_req, res) => {
  const [mesas, tiposEntidad, responsables] = await Promise.all([
    query('SELECT id_mesa, nombre, descripcion FROM mesas_sectoriales WHERE activa ORDER BY nombre'),
    query('SELECT id_tipo_entidad, nombre FROM tipos_entidad ORDER BY nombre'),
    query(`SELECT DISTINCT u.id_usuario AS id, u.nombres || ' ' || u.apellidos AS nombre
             FROM usuarios u
             JOIN rol_permiso rp ON rp.id_rol = u.id_rol
             JOIN permisos p ON p.id_permiso = rp.id_permiso AND p.codigo = 'MESA_TAREAS_GESTIONAR'
            WHERE u.activo ORDER BY nombre`),
  ]);
  res.json({ mesas, tiposEntidad, responsables, estados: ESTADOS, medios: MEDIOS });
}));

router.post('/mesas', requirePermiso(P_CAT), wrap(async (req, res) => {
  const d = parse(z.object({ nombre: texto(150, 'El nombre'), descripcion: textoOpc(500) }), req.body);
  const r = await one('INSERT INTO mesas_sectoriales (nombre, descripcion) VALUES ($1,$2) RETURNING id_mesa, nombre', [d.nombre, d.descripcion]);
  await audit(req, { accion: 'MESA_CREAR', entidad: 'mesas_sectoriales', idRegistro: r.idMesa });
  res.status(201).json(r);
}));

router.post('/tipos-entidad', requirePermiso(P_CAT), wrap(async (req, res) => {
  const d = parse(z.object({ nombre: texto(100, 'El nombre'), descripcion: textoOpc(500) }), req.body);
  const r = await one('INSERT INTO tipos_entidad (nombre, descripcion) VALUES ($1,$2) RETURNING id_tipo_entidad, nombre', [d.nombre, d.descripcion]);
  await audit(req, { accion: 'TIPO_ENTIDAD_CREAR', entidad: 'tipos_entidad', idRegistro: r.idTipoEntidad });
  res.status(201).json(r);
}));

// ---------------------------------------------------------------
// Organizaciones
// ---------------------------------------------------------------
const filtrosSchema = z.object({
  q: opc(z.string().trim().max(100)),
  idMesa: opc(z.union([z.literal('sin'), z.coerce.number().int().positive()])),
  idTipoEntidad: opc(idNum),
  estado: opc(z.enum(ESTADOS)),
  ambito: opc(z.enum(['Nacional', 'Internacional'])),
  pertinencia: opc(z.string().trim().max(50)),
  desde: opc(fecha), hasta: opc(fecha),
});

const likeEscape = (s) => s.replace(/[\\%_]/g, (c) => '\\' + c);

/** Construye el WHERE compartido por listado, exportación e indicadores,
 *  para que los totales siempre coincidan con el listado filtrado. */
function whereOrganizaciones(f, alias = 'o') {
  const w = []; const p = [];
  const add = (sql, v) => { p.push(v); w.push(sql.replace('?', `$${p.length}`)); };
  if (f.q) {
    p.push(`%${likeEscape(f.q)}%`);
    const n = p.length;
    w.push(`(${alias}.nombre ILIKE $${n} ESCAPE '\\' OR ${alias}.pais ILIKE $${n} ESCAPE '\\')`);
  }
  if (f.idMesa === 'sin') w.push(`${alias}.id_mesa IS NULL`);
  else if (f.idMesa) add(`${alias}.id_mesa = ?`, f.idMesa);
  if (f.idTipoEntidad) add(`${alias}.id_tipo_entidad = ?`, f.idTipoEntidad);
  if (f.estado) add(`${alias}.estado_vinculacion = ?`, f.estado);
  if (f.ambito) add(`${alias}.ambito = ?`, f.ambito);
  if (f.pertinencia) add(`${alias}.pertinencia = ?`, f.pertinencia);
  if (f.desde) add(`${alias}.creado_en::date >= ?::date`, f.desde);
  if (f.hasta) add(`${alias}.creado_en::date <= ?::date`, f.hasta);
  return { where: w.length ? `WHERE ${w.join(' AND ')}` : '', params: p };
}

const SELECT_ORG = `
  SELECT o.id_organizacion, o.nombre, o.pais, o.ambito, o.pertinencia, o.estado_vinculacion,
         o.id_mesa, m.nombre AS mesa, o.id_tipo_entidad, t.nombre AS tipo_entidad,
         c.medio_contacto, c.dato_contacto, o.creado_en, o.actualizado_en
    FROM organizaciones o
    LEFT JOIN mesas_sectoriales m ON m.id_mesa = o.id_mesa
    LEFT JOIN tipos_entidad t ON t.id_tipo_entidad = o.id_tipo_entidad
    LEFT JOIN LATERAL (
      SELECT medio_contacto, dato_contacto FROM contactos_organizacion x
       WHERE x.id_organizacion = o.id_organizacion ORDER BY x.principal DESC, x.id_contacto LIMIT 1
    ) c ON TRUE`;

router.get('/organizaciones', requirePermiso(P_ORG, P_CAT, P_COM, P_GES, P_TAR), wrap(async (req, res) => {
  const { where, params } = whereOrganizaciones(parse(filtrosSchema, req.query));
  res.json(await query(`${SELECT_ORG} ${where} ORDER BY o.nombre LIMIT 500`, params));
}));

const csvCell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; // evita inyección de fórmulas en Excel
  return `"${s.replaceAll('"', '""')}"`;
};

router.get('/organizaciones/exportar', requirePermiso(P_IND, P_ORG, P_CAT), wrap(async (req, res) => {
  const { where, params } = whereOrganizaciones(parse(filtrosSchema, req.query));
  const filas = await query(`${SELECT_ORG} ${where} ORDER BY o.nombre`, params);
  const enc = ['Organización', 'Tipo', 'País', 'Ámbito', 'Mesa sectorial', 'Pertinencia', 'Estado', 'Medio de contacto', 'Contacto'];
  const lineas = [enc, ...filas.map((o) => [o.nombre, o.tipoEntidad, o.pais, o.ambito, o.mesa, o.pertinencia, o.estadoVinculacion, o.medioContacto, o.datoContacto])]
    .map((r) => r.map(csvCell).join(',')).join('\r\n');
  await audit(req, { accion: 'ORGANIZACIONES_EXPORTAR', entidad: 'organizaciones', detalle: `${filas.length} fila(s)` });
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="PSICOSEAT_organizaciones.csv"');
  res.send('\ufeff' + lineas);
}));

const contactoSchema = z.object({
  nombreContacto: textoOpc(150), cargo: textoOpc(120),
  medioContacto: z.enum(MEDIOS),
  datoContacto: texto(200, 'El dato de contacto'),
});

const orgBase = {
  nombre: texto(200, 'El nombre'),
  pais: texto(100, 'El país'),
  idTipoEntidad: idNum.optional().nullable(),
};
const orgCategoria = {
  ambito: z.enum(['Nacional', 'Internacional']).optional().nullable(),
  idMesa: idNum.optional().nullable(),
  pertinencia: textoOpc(500),
};
const CAMPOS_CATEGORIA = ['ambito', 'idMesa', 'pertinencia'];

function exigirCategorizar(req, body) {
  if (CAMPOS_CATEGORIA.some((k) => body[k] !== undefined) && !can(req, P_CAT)) {
    throw new HttpError(403, 'No tiene permiso para categorizar organizaciones.');
  }
}

router.post('/organizaciones', requirePermiso(P_ORG), wrap(async (req, res) => {
  const d = parse(z.object({ ...orgBase, ...orgCategoria, contacto: contactoSchema }), req.body);
  exigirCategorizar(req, req.body);
  const id = await tx(async (c) => {
    const r = await c.query(
      `INSERT INTO organizaciones (nombre, id_tipo_entidad, pais, ambito, id_mesa, pertinencia, creado_por)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id_organizacion`,
      [d.nombre, d.idTipoEntidad ?? null, d.pais, d.ambito ?? null, d.idMesa ?? null, d.pertinencia, req.user.id]);
    const id = r.rows[0].id_organizacion;
    await c.query(
      `INSERT INTO contactos_organizacion (id_organizacion, nombre_contacto, cargo, medio_contacto, dato_contacto, principal)
       VALUES ($1,$2,$3,$4,$5,TRUE)`,
      [id, d.contacto.nombreContacto, d.contacto.cargo, d.contacto.medioContacto, d.contacto.datoContacto]);
    return id;
  });
  await audit(req, { accion: 'ORGANIZACION_CREAR', entidad: 'organizaciones', idRegistro: id });
  res.status(201).json(await one(`${SELECT_ORG} WHERE o.id_organizacion = $1`, [id]));
}));

router.get('/organizaciones/:id', requirePermiso(P_ORG, P_CAT, P_COM, P_GES, P_TAR), wrap(async (req, res) => {
  const id = idParam(req.params.id);
  const org = await one(`${SELECT_ORG} WHERE o.id_organizacion = $1`, [id]);
  if (!org) throw new HttpError(404, 'Organización no encontrada.');
  const [contactos, gestiones] = await Promise.all([
    query(`SELECT id_contacto, nombre_contacto, cargo, medio_contacto, dato_contacto, principal
             FROM contactos_organizacion WHERE id_organizacion = $1 ORDER BY principal DESC, id_contacto`, [id]),
    query(`SELECT g.id_gestion, g.fecha_gestion, g.tipo_gestion, g.observacion, g.estado_resultante,
                  u.nombres || ' ' || u.apellidos AS responsable
             FROM gestiones_vinculacion g JOIN usuarios u ON u.id_usuario = g.id_responsable
            WHERE g.id_organizacion = $1 ORDER BY g.fecha_gestion DESC, g.id_gestion DESC`, [id]),
  ]);
  res.json({ ...org, contactos, gestiones });
}));

router.patch('/organizaciones/:id', requirePermiso(P_ORG, P_CAT), wrap(async (req, res) => {
  const id = idParam(req.params.id);
  const d = parse(z.object({ ...orgBase, ...orgCategoria }).partial(), req.body);
  exigirCategorizar(req, req.body);
  if (['nombre', 'pais', 'idTipoEntidad'].some((k) => req.body[k] !== undefined) && !can(req, P_ORG)) {
    throw new HttpError(403, 'No tiene permiso para editar los datos básicos.');
  }
  const mapa = { nombre: 'nombre', pais: 'pais', idTipoEntidad: 'id_tipo_entidad', ambito: 'ambito', idMesa: 'id_mesa', pertinencia: 'pertinencia' };
  const sets = []; const vals = [];
  for (const [k, col] of Object.entries(mapa)) {
    if (req.body[k] !== undefined) { vals.push(d[k] ?? null); sets.push(`${col} = $${vals.length}`); }
  }
  if (!sets.length) throw new HttpError(400, 'No hay cambios para guardar.');
  vals.push(id);
  const r = await one(
    `UPDATE organizaciones SET ${sets.join(', ')}, actualizado_en = CURRENT_TIMESTAMP
      WHERE id_organizacion = $${vals.length} RETURNING id_organizacion`, vals);
  if (!r) throw new HttpError(404, 'Organización no encontrada.');
  await audit(req, { accion: 'ORGANIZACION_EDITAR', entidad: 'organizaciones', idRegistro: id, detalle: `Campos: ${Object.keys(d).join(', ')}` });
  res.json(await one(`${SELECT_ORG} WHERE o.id_organizacion = $1`, [id]));
}));

// ---- Contactos ----
router.post('/organizaciones/:id/contactos', requirePermiso(P_ORG), wrap(async (req, res) => {
  const id = idParam(req.params.id);
  const d = parse(contactoSchema.extend({ principal: z.boolean().optional() }), req.body);
  const out = await tx(async (c) => {
    const { rows: ex } = await c.query('SELECT 1 FROM organizaciones WHERE id_organizacion = $1', [id]);
    if (!ex.length) throw new HttpError(404, 'Organización no encontrada.');
    if (d.principal) await c.query('UPDATE contactos_organizacion SET principal = FALSE WHERE id_organizacion = $1', [id]);
    const { rows } = await c.query(
      `INSERT INTO contactos_organizacion (id_organizacion, nombre_contacto, cargo, medio_contacto, dato_contacto, principal)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id_contacto`,
      [id, d.nombreContacto, d.cargo, d.medioContacto, d.datoContacto, !!d.principal]);
    return rows[0].id_contacto;
  });
  await audit(req, { accion: 'CONTACTO_CREAR', entidad: 'contactos_organizacion', idRegistro: out, detalle: `Organización ${id}` });
  res.status(201).json({ idContacto: out });
}));

router.delete('/contactos/:id', requirePermiso(P_ORG), wrap(async (req, res) => {
  const id = idParam(req.params.id);
  const r = await one(
    `DELETE FROM contactos_organizacion c
      WHERE c.id_contacto = $1
        AND (SELECT COUNT(*) FROM contactos_organizacion x WHERE x.id_organizacion = c.id_organizacion) > 1
      RETURNING c.id_contacto, c.id_organizacion`, [id]);
  if (!r) throw new HttpError(409, 'No se puede eliminar: el contacto no existe o es el único de la organización.');
  // Si se eliminó el contacto principal, el más antiguo pasa a ser el principal.
  await query(
    `UPDATE contactos_organizacion SET principal = TRUE
      WHERE id_contacto = (SELECT id_contacto FROM contactos_organizacion WHERE id_organizacion = $1 ORDER BY id_contacto LIMIT 1)
        AND NOT EXISTS (SELECT 1 FROM contactos_organizacion WHERE id_organizacion = $1 AND principal)`, [r.idOrganizacion]);
  await audit(req, { accion: 'CONTACTO_ELIMINAR', entidad: 'contactos_organizacion', idRegistro: id });
  res.json({ ok: true });
}));

// ---------------------------------------------------------------
// Gestiones de vinculación (el trigger actualiza el estado de la organización)
// ---------------------------------------------------------------
router.post('/organizaciones/:id/gestiones', requirePermiso(P_GES), wrap(async (req, res) => {
  const id = idParam(req.params.id);
  const d = parse(z.object({
    tipoGestion: texto(100, 'El tipo de gestión'),
    observacion: texto(4000, 'La observación'),
    estadoResultante: z.enum(ESTADOS),
  }), req.body);
  const r = await one(
    `INSERT INTO gestiones_vinculacion (id_organizacion, id_responsable, tipo_gestion, observacion, estado_resultante)
     VALUES ($1,$2,$3,$4,$5) RETURNING id_gestion`,
    [id, req.user.id, d.tipoGestion, d.observacion, d.estadoResultante]);
  await audit(req, { accion: 'GESTION_REGISTRAR', entidad: 'gestiones_vinculacion', idRegistro: r.idGestion, detalle: `Organización ${id} → ${d.estadoResultante}` });
  res.status(201).json(r);
}));

// ---------------------------------------------------------------
// Comunicaciones (borradores; el sistema NO envía mensajes)
// ---------------------------------------------------------------
const SELECT_COM = `
  SELECT c.id_comunicacion, c.id_organizacion, o.nombre AS organizacion, c.asunto, c.contenido_borrador,
         c.estado, c.fecha_contacto, c.canal_contacto, c.creado_en, c.actualizado_en,
         u.nombres || ' ' || u.apellidos AS creado_por
    FROM comunicaciones c
    JOIN organizaciones o ON o.id_organizacion = c.id_organizacion
    JOIN usuarios u ON u.id_usuario = c.creado_por`;

router.get('/comunicaciones', requirePermiso(P_COM), wrap(async (req, res) => {
  const f = parse(z.object({ idOrganizacion: opc(idNum), estado: opc(z.enum(['Borrador', 'Realizado', 'Cancelado'])) }), req.query);
  const w = []; const p = [];
  if (f.idOrganizacion) { p.push(f.idOrganizacion); w.push(`c.id_organizacion = $${p.length}`); }
  if (f.estado) { p.push(f.estado); w.push(`c.estado = $${p.length}`); }
  res.json(await query(`${SELECT_COM} ${w.length ? 'WHERE ' + w.join(' AND ') : ''} ORDER BY c.actualizado_en DESC LIMIT 300`, p));
}));

router.post('/comunicaciones', requirePermiso(P_COM), wrap(async (req, res) => {
  const d = parse(z.object({
    idOrganizacion: idNum, asunto: textoOpc(200), contenidoBorrador: texto(10000, 'El contenido'),
  }), req.body);
  const r = await one(
    `INSERT INTO comunicaciones (id_organizacion, creado_por, asunto, contenido_borrador)
     VALUES ($1,$2,$3,$4) RETURNING id_comunicacion`,
    [d.idOrganizacion, req.user.id, d.asunto, d.contenidoBorrador]);
  await audit(req, { accion: 'COMUNICACION_CREAR', entidad: 'comunicaciones', idRegistro: r.idComunicacion });
  res.status(201).json(await one(`${SELECT_COM} WHERE c.id_comunicacion = $1`, [r.idComunicacion]));
}));

router.patch('/comunicaciones/:id', requirePermiso(P_COM), wrap(async (req, res) => {
  const id = idParam(req.params.id);
  const d = parse(z.object({
    asunto: textoOpc(200), contenidoBorrador: texto(10000, 'El contenido').optional(),
    estado: z.enum(['Borrador', 'Realizado', 'Cancelado']).optional(),
    fechaContacto: fecha.optional().nullable(), canalContacto: textoOpc(50),
  }), req.body);

  const actual = await one('SELECT estado FROM comunicaciones WHERE id_comunicacion = $1', [id]);
  if (!actual) throw new HttpError(404, 'Comunicación no encontrada.');
  if (actual.estado !== 'Borrador') throw new HttpError(409, `Una comunicación ${actual.estado.toLowerCase()} ya no se puede modificar.`);

  const nuevoEstado = d.estado ?? 'Borrador';
  if (nuevoEstado === 'Realizado' && (!d.fechaContacto || !d.canalContacto)) {
    throw new HttpError(400, 'Para marcarla como realizada indique la fecha y el canal de contacto.');
  }
  const r = await one(
    `UPDATE comunicaciones SET
        asunto = CASE WHEN $2::boolean THEN $3 ELSE asunto END,
        contenido_borrador = COALESCE($4, contenido_borrador),
        estado = $5, fecha_contacto = $6, canal_contacto = $7, actualizado_en = CURRENT_TIMESTAMP
      WHERE id_comunicacion = $1 AND estado = 'Borrador' RETURNING id_comunicacion`,
    [id, req.body.asunto !== undefined, d.asunto, d.contenidoBorrador ?? null, nuevoEstado,
     nuevoEstado === 'Realizado' ? d.fechaContacto : null, nuevoEstado === 'Realizado' ? d.canalContacto : null]);
  if (!r) throw new HttpError(409, 'La comunicación cambió de estado. Recargue e intente de nuevo.');
  await audit(req, { accion: nuevoEstado === 'Borrador' ? 'COMUNICACION_EDITAR' : `COMUNICACION_${nuevoEstado.toUpperCase()}`, entidad: 'comunicaciones', idRegistro: id });
  res.json(await one(`${SELECT_COM} WHERE c.id_comunicacion = $1`, [id]));
}));

// ---------------------------------------------------------------
// Agenda de próximos contactos
// ---------------------------------------------------------------
const SELECT_TAREA = `
  SELECT t.id_tarea, t.id_organizacion, o.nombre AS organizacion, t.id_responsable,
         u.nombres || ' ' || u.apellidos AS responsable, t.fecha_programada, t.descripcion,
         t.estado, t.fecha_cierre, t.resultado,
         (t.estado = 'Pendiente' AND t.fecha_programada < CURRENT_DATE) AS vencida
    FROM tareas_seguimiento t
    JOIN organizaciones o ON o.id_organizacion = t.id_organizacion
    JOIN usuarios u ON u.id_usuario = t.id_responsable`;

router.get('/tareas', requirePermiso(P_TAR), wrap(async (req, res) => {
  const f = parse(z.object({
    estado: opc(z.enum(['Pendiente', 'Realizada', 'Cancelada'])),
    idOrganizacion: opc(idNum), idResponsable: opc(idNum),
    soloVencidas: opc(z.enum(['true', 'false'])),
  }), req.query);
  const w = []; const p = [];
  if (f.estado) { p.push(f.estado); w.push(`t.estado = $${p.length}`); }
  if (f.idOrganizacion) { p.push(f.idOrganizacion); w.push(`t.id_organizacion = $${p.length}`); }
  if (f.idResponsable) { p.push(f.idResponsable); w.push(`t.id_responsable = $${p.length}`); }
  if (f.soloVencidas === 'true') w.push(`t.estado = 'Pendiente' AND t.fecha_programada < CURRENT_DATE`);
  res.json(await query(
    `${SELECT_TAREA} ${w.length ? 'WHERE ' + w.join(' AND ') : ''}
      ORDER BY (t.estado = 'Pendiente') DESC, t.fecha_programada, t.id_tarea LIMIT 500`, p));
}));

router.post('/tareas', requirePermiso(P_TAR), wrap(async (req, res) => {
  const d = parse(z.object({
    idOrganizacion: idNum, idResponsable: idNum.optional(),
    fechaProgramada: fecha, descripcion: textoOpc(2000),
  }), req.body);
  const idResp = d.idResponsable ?? req.user.id;
  const ok = await one(
    `SELECT 1 AS ok FROM usuarios u
       JOIN rol_permiso rp ON rp.id_rol = u.id_rol
       JOIN permisos p ON p.id_permiso = rp.id_permiso
      WHERE u.id_usuario = $1 AND u.activo AND p.codigo = 'MESA_TAREAS_GESTIONAR'`, [idResp]);
  if (!ok) throw new HttpError(400, 'El responsable elegido no puede gestionar tareas de seguimiento.');
  const hoy = await one('SELECT CURRENT_DATE AS hoy');
  if (d.fechaProgramada < hoy.hoy) throw new HttpError(400, 'La fecha programada no puede estar en el pasado.');
  const r = await one(
    `INSERT INTO tareas_seguimiento (id_organizacion, id_responsable, fecha_programada, descripcion, creado_por)
     VALUES ($1,$2,$3,$4,$5) RETURNING id_tarea`,
    [d.idOrganizacion, idResp, d.fechaProgramada, d.descripcion, req.user.id]);
  await audit(req, { accion: 'TAREA_CREAR', entidad: 'tareas_seguimiento', idRegistro: r.idTarea });
  res.status(201).json(await one(`${SELECT_TAREA} WHERE t.id_tarea = $1`, [r.idTarea]));
}));

router.patch('/tareas/:id', requirePermiso(P_TAR), wrap(async (req, res) => {
  const id = idParam(req.params.id);
  const d = parse(z.object({ accion: z.enum(['cerrar', 'cancelar']), resultado: textoOpc(4000) }), req.body);
  if (d.accion === 'cerrar' && !d.resultado) throw new HttpError(400, 'Escriba el resultado del seguimiento para cerrar la tarea.');
  const r = await one(
    `UPDATE tareas_seguimiento
        SET estado = $2, fecha_cierre = CURRENT_DATE, resultado = $3
      WHERE id_tarea = $1 AND estado = 'Pendiente' RETURNING id_tarea`,
    [id, d.accion === 'cerrar' ? 'Realizada' : 'Cancelada', d.resultado]);
  if (!r) throw new HttpError(409, 'La tarea no existe o ya fue cerrada.');
  await audit(req, { accion: d.accion === 'cerrar' ? 'TAREA_CERRAR' : 'TAREA_CANCELAR', entidad: 'tareas_seguimiento', idRegistro: id });
  res.json(await one(`${SELECT_TAREA} WHERE t.id_tarea = $1`, [id]));
}));

// ---------------------------------------------------------------
// Indicadores de vinculación
// ---------------------------------------------------------------
router.get('/indicadores', requirePermiso(P_IND), wrap(async (req, res) => {
  const f = parse(filtrosSchema.pick({ idMesa: true, desde: true, hasta: true }), req.query);
  const sinPeriodo = !f.desde && !f.hasta;
  let porEstado; let porMesa;
  if (sinPeriodo) {
    // Sin filtro de período se usa directamente la vista del esquema.
    const p = []; let W = '';
    if (f.idMesa === 'sin') W = 'WHERE v.id_mesa IS NULL';
    else if (f.idMesa) { p.push(f.idMesa); W = 'WHERE v.id_mesa = $1'; }
    porEstado = await query(`SELECT v.estado_vinculacion AS estado, SUM(v.total_organizaciones)::int AS total FROM vw_indicadores_vinculacion v ${W} GROUP BY 1`, p);
    porMesa = await query(`SELECT COALESCE(m.nombre,'Sin asignar') AS mesa, v.estado_vinculacion AS estado, SUM(v.total_organizaciones)::int AS total
                             FROM vw_indicadores_vinculacion v LEFT JOIN mesas_sectoriales m ON m.id_mesa = v.id_mesa ${W} GROUP BY 1,2 ORDER BY 1`, p);
  } else {
    const { where, params } = whereOrganizaciones(f);
    porEstado = await query(`SELECT o.estado_vinculacion AS estado, COUNT(*)::int AS total FROM organizaciones o ${where} GROUP BY 1`, params);
    porMesa = await query(`SELECT COALESCE(m.nombre,'Sin asignar') AS mesa, o.estado_vinculacion AS estado, COUNT(*)::int AS total
                             FROM organizaciones o LEFT JOIN mesas_sectoriales m ON m.id_mesa = o.id_mesa ${where} GROUP BY 1,2 ORDER BY 1`, params);
  }
  const conteo = Object.fromEntries(ESTADOS.map((e) => [e, 0]));
  porEstado.forEach((r) => { conteo[r.estado] = r.total; });
  const mesas = await query('SELECT id_mesa, nombre FROM mesas_sectoriales WHERE activa ORDER BY nombre');
  await audit(req, { accion: 'INDICADORES_MESAS_CONSULTAR', entidad: 'organizaciones' });
  res.json({
    total: Object.values(conteo).reduce((a, b) => a + b, 0),
    porEstado: ESTADOS.map((e) => ({ estado: e, total: conteo[e] })),
    porMesa, filtros: { mesas },
  });
}));

export default router;
