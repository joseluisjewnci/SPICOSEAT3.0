// Datos de DEMOSTRACIÓN. Uso: npm run db:seed  (no se ejecuta en producción)
import bcrypt from 'bcryptjs';
import { pool } from '../src/db.js';

if (process.env.NODE_ENV === 'production') {
  console.error('Este script de demostración no se ejecuta en producción.');
  process.exit(1);
}
const PASSWORD = process.env.SEED_PASSWORD || 'Psicoseat#2026';
const hash = await bcrypt.hash(PASSWORD, 12);
const q = (sql, p) => pool.query(sql, p);

try {
  const usuarios = [
    ['Administrador', 'Ana', 'Administradora', '1000000001', 'admin@psicoseat.test'],
    ['Profesional psicosocial', 'Pablo', 'Psicosocial', '1000000002', 'profesional@psicoseat.test'],
    ['Coordinador', 'Carla', 'Coordinadora', '1000000003', 'coordinador@psicoseat.test'],
  ];
  for (const [rol, n, a, doc, correo] of usuarios) {
    await q(`INSERT INTO usuarios (id_rol, nombres, apellidos, tipo_documento, numero_documento, correo, password_hash)
             VALUES ((SELECT id_rol FROM roles WHERE nombre=$1),$2,$3,'CC',$4,$5,$6) ON CONFLICT DO NOTHING`,
      [rol, n, a, doc, correo, hash]);
  }
  const id = async (doc) => (await q('SELECT id_usuario FROM usuarios WHERE numero_documento=$1', [doc])).rows[0].id_usuario;
  const admin = await id('1000000001'); const prof = await id('1000000002');

  for (const c of ['Coordinación Académica', 'Coordinación de Bienestar', 'Coordinación de Formación'])
    await q('INSERT INTO coordinaciones (nombre) VALUES ($1) ON CONFLICT DO NOTHING', [c]);
  for (const m of ['Gestión empresarial', 'Servicios sociales', 'Tecnologías'])
    await q('INSERT INTO mesas_sectoriales (nombre) VALUES ($1) ON CONFLICT DO NOTHING', [m]);
  for (const t of ['Empresa', 'Fundación', 'Institución', 'Asociación', 'Entidad pública'])
    await q('INSERT INTO tipos_entidad (nombre) VALUES ($1) ON CONFLICT DO NOTHING', [t]);

  const orgs = [
    ['Organización de ejemplo Norte', 'Empresa', 'Colombia', 'Nacional', 'Gestión empresarial', 'Alta', 'Correo', 'contacto@ejemplo.org'],
    ['Fundación de ejemplo Andina', 'Fundación', 'Colombia', 'Nacional', 'Servicios sociales', 'Media', 'Teléfono', '601 000 0000'],
    ['Instituto de ejemplo Global', 'Institución', 'México', 'Internacional', 'Tecnologías', 'Alta', 'Correo', 'info@instituto.test'],
    ['Red de ejemplo Técnica', 'Asociación', 'Colombia', 'Nacional', 'Tecnologías', 'Baja', 'Sitio web', 'https://red.test'],
  ];
  for (const [nombre, tipo, pais, ambito, mesa, pert, medio, dato] of orgs) {
    const r = await q(
      `INSERT INTO organizaciones (nombre, id_tipo_entidad, pais, ambito, id_mesa, pertinencia, creado_por)
       VALUES ($1,(SELECT id_tipo_entidad FROM tipos_entidad WHERE nombre=$2),$3,$4,(SELECT id_mesa FROM mesas_sectoriales WHERE nombre=$5),$6,$7)
       ON CONFLICT DO NOTHING RETURNING id_organizacion`, [nombre, tipo, pais, ambito, mesa, pert, admin]);
    if (r.rows[0]) await q(
      `INSERT INTO contactos_organizacion (id_organizacion, medio_contacto, dato_contacto, principal) VALUES ($1,$2,$3,TRUE)`,
      [r.rows[0].id_organizacion, medio, dato]);
  }
  const org = async (n) => (await q('SELECT id_organizacion FROM organizaciones WHERE nombre=$1', [n])).rows[0].id_organizacion;
  const gestiones = [['Organización de ejemplo Norte', 'Contactada'], ['Instituto de ejemplo Global', 'Con respuesta'], ['Red de ejemplo Técnica', 'Vinculada']];
  for (const [n, est] of gestiones) {
    const o = await org(n);
    const ya = await q('SELECT 1 FROM gestiones_vinculacion WHERE id_organizacion=$1', [o]);
    if (!ya.rowCount) await q(
      `INSERT INTO gestiones_vinculacion (id_organizacion,id_responsable,tipo_gestion,observacion,estado_resultante)
       VALUES ($1,$2,'Primer acercamiento','Gestión de demostración.',$3)`, [o, admin, est]);
  }
  if (!(await q('SELECT 1 FROM tareas_seguimiento')).rowCount) {
    for (const [n, dias] of [['Organización de ejemplo Norte', -2], ['Fundación de ejemplo Andina', 4], ['Instituto de ejemplo Global', 10]])
      await q(`INSERT INTO tareas_seguimiento (id_organizacion,id_responsable,fecha_programada,descripcion,creado_por)
               VALUES ($1,$2,CURRENT_DATE + $3::int,'Llamar para confirmar interés.',$2)`, [await org(n), admin, dias]);
  }
  if (!(await q('SELECT 1 FROM atenciones_psicosociales')).rowCount) {
    const aprendices = [['CC', '1100000001', 'Laura', 'Gómez Ruiz'], ['TI', '1100000002', 'Mateo', 'Pérez Díaz'], ['CC', '1100000003', 'Sofía', 'Rojas León']];
    for (const [t, d, n, a] of aprendices)
      await q(`INSERT INTO aprendices (tipo_documento,numero_documento,nombres,apellidos,ficha,programa_formacion)
               VALUES ($1,$2,$3,$4,'2800001','Análisis y Desarrollo de Software') ON CONFLICT DO NOTHING`, [t, d, n, a]);
    const coord = (await q('SELECT id_coordinacion FROM coordinaciones ORDER BY id_coordinacion')).rows;
    let i = 0;
    for (const [d, dias] of [['1100000001', 75], ['1100000001', 40], ['1100000002', 33], ['1100000003', 12], ['1100000002', 5]]) {
      const ap = (await q('SELECT id_aprendiz FROM aprendices WHERE numero_documento=$1', [d])).rows[0].id_aprendiz;
      const r = await q(`INSERT INTO atenciones_psicosociales (id_aprendiz,id_profesional,id_coordinacion,fecha_atencion,motivo_consulta,observaciones)
                         VALUES ($1,$2,$3,CURRENT_DATE - $4::int,'Motivo de consulta de demostración.','Observaciones de demostración.') RETURNING id_atencion`,
        [ap, prof, coord[i++ % coord.length].id_coordinacion, dias]);
      if (dias > 30) await q(`INSERT INTO seguimientos_psicosociales (id_atencion,id_profesional,fecha_seguimiento,observaciones)
                              VALUES ($1,$2,CURRENT_TIMESTAMP - interval '10 days','Seguimiento de demostración.')`, [r.rows[0].id_atencion, prof]);
    }
  }
  console.log('Datos de demostración listos.');
  console.log(`Usuarios (documento / contraseña): 1000000001 admin, 1000000002 profesional, 1000000003 coordinador / ${PASSWORD}`);
} catch (e) {
  console.error('Error en el seed:', e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
