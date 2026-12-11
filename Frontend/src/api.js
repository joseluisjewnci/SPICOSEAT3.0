// Cliente de la API de PSICOSEAT. La sesión viaja en una cookie httpOnly (no en localStorage).
export class ApiError extends Error {
  constructor(status, message, details) { super(message); this.status = status; this.details = details; }
}

let onUnauthorized = () => {};
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

export function qs(params = {}) {
  const u = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== '' && v != null) u.set(k, v); });
  const s = u.toString();
  return s ? `?${s}` : '';
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), 'X-Requested-With': 'psicoseat' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'No hay conexión con el servidor.');
  }
  const isJson = (res.headers.get('content-type') || '').includes('json');
  const data = isJson ? await res.json().catch(() => null) : null;
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/login')) onUnauthorized();
    throw new ApiError(res.status, data?.error || 'Ocurrió un error inesperado.', data?.detalles);
  }
  return data;
}

export const api = {
  get: (p, params) => request('GET', p + qs(params)),
  post: (p, body = {}) => request('POST', p, body),
  patch: (p, body = {}) => request('PATCH', p, body),
  del: (p) => request('DELETE', p),
};

export const errorMessage = (e) =>
  e?.details?.length ? `${e.message} ${e.details.map((d) => d.mensaje).join(' ')}` : (e?.message || 'Error');
