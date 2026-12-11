import { z } from 'zod';

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Envuelve handlers async para que los errores lleguen al middleware de errores. */
export const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

export function parse(schema, data) {
  const r = schema.safeParse(data);
  if (!r.success) {
    throw new HttpError(
      400,
      'Hay datos inválidos o faltantes.',
      r.error.issues.map((i) => ({ campo: i.path.join('.'), mensaje: i.message })),
    );
  }
  return r.data;
}

export function idParam(value, nombre = 'id') {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) throw new HttpError(400, `Parámetro ${nombre} inválido.`);
  return n;
}

// ---- Validadores reutilizables (mensajes en español) ----
export const texto = (max = 200, campo = 'Este campo') =>
  z.string({ required_error: `${campo} es obligatorio.`, invalid_type_error: `${campo} no es válido.` })
    .trim()
    .min(1, `${campo} es obligatorio.`)
    .max(max, `${campo} admite máximo ${max} caracteres.`);

export const textoOpc = (max = 200) =>
  z.string().trim().max(max, `Admite máximo ${max} caracteres.`)
    .optional().nullable()
    .transform((v) => (v ? v : null));

export const fecha = z
  .string({ required_error: 'La fecha es obligatoria.' })
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use el formato AAAA-MM-DD.')
  .refine((s) => !Number.isNaN(Date.parse(s + 'T00:00:00Z')), 'Fecha inválida.');

export const idNum = z.coerce.number().int().positive();

/** Convierte '' / undefined de la query string en undefined. */
export const emptyToUndef = (v) => (v === '' || v == null ? undefined : v);
