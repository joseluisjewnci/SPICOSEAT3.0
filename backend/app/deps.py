from fastapi import Depends, HTTPException, Request
from .db import get_conn, fetch_one
from .security import decode_token, get_token
from .audit import audit

def get_db():
    conn = get_conn()
    try:
        yield conn
        conn.commit()
    except HTTPException:
        # Permite persistir auditor?as (ej. acceso denegado / login fallido) antes de lanzar 4xx.
        conn.commit()
        raise
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

def _cargar_usuario(conn, user_id: int):
    return fetch_one(conn, """
        SELECT u.id_usuario AS id, u.nombres, u.apellidos, u.numero_documento AS documento,
               u.correo, u.activo, u.id_rol, r.nombre AS rol, r.activo AS rol_activo,
               COALESCE(array_agg(p.codigo ORDER BY p.codigo) FILTER (WHERE p.codigo IS NOT NULL), ARRAY[]::varchar[]) AS permisos
          FROM usuarios u
          JOIN roles r ON r.id_rol = u.id_rol
          LEFT JOIN rol_permiso rp ON rp.id_rol = r.id_rol
          LEFT JOIN permisos p ON p.id_permiso = rp.id_permiso
         WHERE u.id_usuario = %s
         GROUP BY u.id_usuario, r.id_rol
    """, (user_id,))

# Exige sesi?n v?lida. Los permisos se leen de la BD en cada petici?n (RF-010):
# revocar un permiso o desactivar a alguien surte efecto de inmediato.
def current_user(request: Request, conn=Depends(get_db)):
    token = get_token(request)
    if not token:
        raise HTTPException(status_code=401, detail="Debe iniciar sesi?n.")
    try:
        payload = decode_token(token)
        user_id = int(payload.get("sub"))
    except Exception:
        raise HTTPException(status_code=401, detail="Su sesi?n expir?. Inicie sesi?n de nuevo.")
    user = _cargar_usuario(conn, user_id)
    if not user or not user["activo"] or not user["rol_activo"]:
        raise HTTPException(status_code=401, detail="Su cuenta no est? activa.")
    request.state.user = user
    return user

def require_permiso(*codigos: str):
    def dep(request: Request, user=Depends(current_user), conn=Depends(get_db)):
        if any(c in (user.get("permisos") or []) for c in codigos):
            return user
        audit(conn, request, accion="ACCESO_DENEGADO",
              entidad=f"{request.method} {request.url.path}"[:100],
              resultado="Denegado",
              detalle=f"Requiere: {' | '.join(codigos)}", usuario=user)
        conn.commit()
        raise HTTPException(status_code=403, detail="No tiene permiso para realizar esta acci?n.")
    return dep
