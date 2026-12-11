import app from './app.js';
import { config } from './config.js';
import { pool } from './db.js';

const server = app.listen(config.port, () => {
  console.log(`PSICOSEAT API escuchando en http://localhost:${config.port}`);
});

const cerrar = async () => {
  server.close();
  await pool.end().catch(() => {});
  process.exit(0);
};
process.on('SIGINT', cerrar);
process.on('SIGTERM', cerrar);
