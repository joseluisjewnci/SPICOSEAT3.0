// Prueba de humo de la API. Requiere: API en marcha (npm start) y `npm run db:seed` ejecutado.
// Uso: API_URL=http://localhost:4000 npm test
import test from 'node:test';
import assert from 'node:assert/strict';

const BASE = process.env.API_URL || 'http://localhost:4000';
const PASS = process.env.SEED_PASSWORD || 'Psicoseat#2026';

async function sesion(documento) {
  let cookie = '';
  const call = async (method, path, body) => {
    const res = await fetch(BASE + '/api' + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'psicoseat', cookie },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0];
    const ct = res.headers.get('content-type') || '';
    return { status: res.status, data: ct.includes('json') ? await res.json() : await res.text() };
  };
  const r = await call('POST', '/auth/login', { documento, password: PASS });
  assert.equal(r.status, 200, 'login ' + documento);
  return call;
}

test('login incorrecto y rutas sin sesión', async () => {
  const r = await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'psicoseat' },
    body: JSON.stringify({ documento: '1000000001', password: 'mala-clave' }),
  });
  assert.equal(r.status, 401);
  assert.equal((await fetch(BASE + '/api/mesas/organizaciones')).status, 401);
  // Sin cabecera anti-CSRF se rechaza cualquier escritura
  const csrf = await fetch(BASE + '/api/auth/logout', { method: 'POST' });
  assert.equal(csrf.status, 403);
});

test('RBAC: cada rol solo accede a lo suyo', async () => {
  const prof = await sesion('1000000002');
  const coord = await sesion('1000000003');
  assert.equal((await prof('GET', '/mesas/organizaciones')).status, 403);
  assert.equal((await prof('GET', '/usuarios')).status, 403);
  assert.equal((await prof('GET', '/psicosocial/indicadores')).status, 403);
  assert.equal((await coord('GET', '/psicosocial/aprendices?q=laura')).status, 403);
  assert.equal((await coord('GET', '/psicosocial/indicadores')).status, 200);
  assert.equal((await coord('GET', '/mesas/indicadores')).status, 200);
  assert.equal((await coord('POST', '/mesas/organizaciones', {})).status, 403);
});

test('Módulo A: atención, seguimiento e historial', async () => {
  const prof = await sesion('1000000002');
  const doc = String(Date.now()).slice(-10);
  const futura = new Date(Date.now() + 3 * 864e5).toISOString().slice(0, 10);
  const hoy = new Date().toISOString().slice(0, 10);
  const base = { aprendiz: { tipoDocumento: 'CC', numeroDocumento: doc, nombres: 'Prueba', apellidos: 'Automática' }, motivoConsulta: 'm', observaciones: 'o' };

  assert.equal((await prof('POST', '/psicosocial/atenciones', { ...base, fechaAtencion: futura })).status, 400, 'fecha futura');
  const ok = await prof('POST', '/psicosocial/atenciones', { ...base, fechaAtencion: hoy });
  assert.equal(ok.status, 201);
  const seg = await prof('POST', `/psicosocial/atenciones/${ok.data.idAtencion}/seguimientos`, { observaciones: 'seguimiento' });
  assert.equal(seg.status, 201);
  const ant = await prof('POST', `/psicosocial/atenciones/${ok.data.idAtencion}/seguimientos`, { observaciones: 'x', fechaSeguimiento: '2000-01-01T10:00:00Z' });
  assert.equal(ant.status, 400, 'seguimiento anterior a la atención');
  const h = await prof('GET', `/psicosocial/aprendices/${ok.data.idAprendiz}/historial`);
  assert.equal(h.data.atenciones[0].seguimientos.length, 1);
});

test('Módulo B: organización, duplicado, gestión, tarea, comunicación, CSV', async () => {
  const admin = await sesion('1000000001');
  const nombre = 'Org prueba ' + Date.now();
  const nueva = { nombre, pais: 'Colombia', contacto: { medioContacto: 'Correo', datoContacto: 'x@y.test' } };
  const o = await admin('POST', '/mesas/organizaciones', nueva);
  assert.equal(o.status, 201);
  const dup = await admin('POST', '/mesas/organizaciones', { ...nueva, nombre: '  ' + nombre.toUpperCase() + ' ' });
  assert.equal(dup.status, 409, 'duplicado ignorando mayúsculas/espacios');

  const id = o.data.idOrganizacion;
  assert.equal((await admin('POST', `/mesas/organizaciones/${id}/gestiones`, { tipoGestion: 'Llamada', observacion: 'ok', estadoResultante: 'Contactada' })).status, 201);
  const det = await admin('GET', `/mesas/organizaciones/${id}`);
  assert.equal(det.data.estadoVinculacion, 'Contactada', 'el trigger actualiza el estado');

  const hoy = new Date().toISOString().slice(0, 10);
  const t = await admin('POST', '/mesas/tareas', { idOrganizacion: id, fechaProgramada: hoy });
  assert.equal(t.status, 201);
  assert.equal((await admin('PATCH', `/mesas/tareas/${t.data.idTarea}`, { accion: 'cerrar' })).status, 400, 'cerrar exige resultado');
  assert.equal((await admin('PATCH', `/mesas/tareas/${t.data.idTarea}`, { accion: 'cerrar', resultado: 'Hecho' })).data.estado, 'Realizada');

  const c = await admin('POST', '/mesas/comunicaciones', { idOrganizacion: id, contenidoBorrador: 'Hola' });
  assert.equal((await admin('PATCH', `/mesas/comunicaciones/${c.data.idComunicacion}`, { estado: 'Realizado' })).status, 400);
  assert.equal((await admin('PATCH', `/mesas/comunicaciones/${c.data.idComunicacion}`, { estado: 'Realizado', fechaContacto: hoy, canalContacto: 'Correo' })).data.estado, 'Realizado');

  const csv = await admin('GET', '/mesas/organizaciones/exportar?q=' + encodeURIComponent(nombre));
  assert.equal(csv.status, 200);
  assert.match(csv.data, /Organización/);

  const ind = await admin('GET', '/mesas/indicadores');
  assert.equal(ind.data.total, ind.data.porEstado.reduce((a, b) => a + b.total, 0));
});

test('Auditoría: registra eventos y es inmutable', async () => {
  const admin = await sesion('1000000001');
  const a = await admin('GET', '/auditoria?porPagina=5');
  assert.equal(a.status, 200);
  assert.ok(a.data.total > 0);
  const prof = await sesion('1000000002');
  assert.equal((await prof('GET', '/auditoria')).status, 403);
});
