// Cliente API. La sesi?n viaja en cookie httpOnly (no localStorage). RNF-003.
export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message); this.status = status; this.details = details;
  }
}

let onUnauthorized: () => void = () => {};
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

function qs(params: Record<string, string | number | undefined | null>) {
  const u = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== '' && v != null) u.set(k, String(v)); });
  const s = u.toString();
  return s ? ? : '';
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(/api, {
      method,
      credentials: 'same-origin',
      headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), 'X-Requested-With': 'psicoseat' },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'No hay conexi?n con el servidor.');
  }
  const isJson = (res.headers.get('content-type') || '').includes('json');
  const data = isJson ? await res.json().catch(() => null) : null;
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith('/auth/login')) onUnauthorized();
    throw new ApiError(res.status, (data as any)?.error || (data as any)?.detail || 'Ocurri? un error inesperado.', (data as any)?.detalles);
  }
  return data as T;
}

export const api = {
  get: <T>(p: string, params: Record<string, string | number | undefined | null> = {}) => request<T>('GET', p + qs(params)),
  post: <T>(p: string, body: unknown = {}) => request<T>('POST', p, body),
  patch: <T>(p: string, body: unknown = {}) => request<T>('PATCH', p, body),
  del: <T>(p: string) => request<T>('DELETE', p),
};

export const errorMessage = (e: unknown) => {
  if (e instanceof ApiError) {
    const d = e.details;
    if (Array.isArray(d) && d.length) return ${e.message} ;
    return e.message;
  }
  return (e as any)?.message || 'Error';
};
