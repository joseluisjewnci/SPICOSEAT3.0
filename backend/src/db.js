import pg from 'pg';
import { config } from './config.js';

// BIGINT -> number (los ids y conteos de este sistema caben de sobra en un entero seguro)
pg.types.setTypeParser(20, (v) => parseInt(v, 10));
// NUMERIC (resultado de SUM) -> number
pg.types.setTypeParser(1700, (v) => parseFloat(v));
// DATE -> 'YYYY-MM-DD' (evita corrimientos de zona horaria al convertir a Date)
pg.types.setTypeParser(1082, (v) => v);

const toCamel = (s) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const camelize = (row) =>
  Object.fromEntries(Object.entries(row).map(([k, v]) => [toCamel(k), v]));

export const pool = new pg.Pool({
  connectionString: config.databaseUrl,
  max: 10,
  // Todas las conexiones usan el esquema psicoseat y la zona horaria institucional.
  options: `-c search_path=psicoseat,public -c timezone=${config.dbTimezone}`,
});

pool.on('error', (e) => console.error('[pg] error en conexión inactiva:', e.message));

/** Ejecuta una consulta y devuelve las filas con claves en camelCase. */
export async function query(sql, params = [], client = pool) {
  const res = await client.query(sql, params);
  return res.rows.map(camelize);
}

export async function one(sql, params = [], client = pool) {
  return (await query(sql, params, client))[0] ?? null;
}

/** Ejecuta fn dentro de una transacción. */
export async function tx(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
