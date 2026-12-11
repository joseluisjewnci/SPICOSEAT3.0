import { pool } from '../db.js';

/**
 * Registra un evento en la bitácora (inmutable por trigger en la BD).
 * Nunca debe lanzar: una falla de auditoría no debe tumbar la operación,
 * pero sí queda en el log del servidor.
 * IMPORTANTE: no incluir contenido clínico ni contraseñas en `detalle`.
 */
export async function audit(req, { accion, entidad, idRegistro = null, resultado = 'Exitoso', detalle = null, usuario }) {
  const u = usuario ?? req.user ?? null;
  try {
    await pool.query(
      `INSERT INTO auditoria
         (id_usuario, rol_en_evento, accion, entidad, id_registro, resultado, detalle, direccion_ip)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [u?.id ?? null, u?.rol ?? null, accion, entidad, idRegistro, resultado, detalle, req.ip || null],
    );
  } catch (e) {
    console.error('[auditoria] no se pudo registrar el evento:', e.message);
  }
}
