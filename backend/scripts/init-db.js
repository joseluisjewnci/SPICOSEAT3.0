// Crea el esquema ejecutando database/psicoseat.sql. Uso: npm run db:init
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from '../src/db.js';

const sqlPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../database/psicoseat.sql');

try {
  const { rows } = await pool.query(
    "SELECT COUNT(*)::int AS n FROM information_schema.tables WHERE table_schema = 'psicoseat'");
  if (rows[0].n > 0) {
    console.log('El esquema psicoseat ya existe; no se modificó nada.');
  } else {
    await pool.query(fs.readFileSync(sqlPath, 'utf8'));
    console.log('Esquema psicoseat creado correctamente.');
  }
} catch (e) {
  console.error('No se pudo crear el esquema:', e.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
