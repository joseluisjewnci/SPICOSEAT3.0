from fastapi import APIRouter, Depends, HTTPException, Request, Response
from ..db import fetch_one
from ..schemas import LoginIn, BootstrapIn
from ..security import hash_password, verify_password, DUMMY_HASH, set_session_cookie, clear_session_cookie
from ..audit import audit
from ..deps import get_db, current_user, _cargar_usuario

router = APIRouter(prefix="/api/auth", tags=["auth"])

def _public_user(u: dict) -> dict:
    return {
        "id": u["id"], "nombres": u["nombres"], "apellidos": u["apellidos"],
        "documento": u["documento"], "correo": u["correo"], "rol": u["rol"],
        "permisos": u.get("permisos") or [],
    }

@router.get("/estado")
def estado(conn=Depends(get_db)):
    row = fetch_one(conn, "SELECT COUNT(*)::int AS n FROM usuarios")
    return {"requiereBootstrap": row["n"] == 0}

# Registro SOLO del primer administrador (evita escalamiento de privilegios).
@router.post("/registro-inicial", status_code=201)
def registro_inicial(payload: BootstrapIn, request: Request, response: Response, conn=Depends(get_db)):
    password_hash = hash_password(payload.password)
    with conn.cursor() as cur:
        cur.execute("LOCK TABLE usuarios IN EXCLUSIVE MODE")
        cur.execute("SELECT COUNT(*)::int AS n FROM usuarios")
        if cur.fetchone()["n"] > 0:
            raise HTTPException(status_code=403, detail="El sistema ya tiene usuarios. Pida a un administrador que cree su cuenta.")
        cur.execute("SELECT id_rol FROM roles WHERE nombre='Administrador'")
        rol = cur.fetchone()
        if not rol:
            raise HTTPException(status_code=500, detail="No existe el rol Administrador. Ejecute el script SQL.")
        cur.execute(
            """INSERT INTO usuarios (id_rol, nombres, apellidos, tipo_documento, numero_documento, correo, password_hash)
               VALUES (%s,%s,%s,%s,%s,%s,%s) RETURNING id_usuario""",
            (rol["id_rol"], payload.nombres, payload.apellidos, payload.tipoDocumento,
             payload.numeroDocumento, payload.correo.lower(), password_hash),
        )
        new_id = cur.fetchone()["id_usuario"]
    user = _cargar_usuario(conn, new_id)
    audit(conn, request, accion="REGISTRO_INICIAL", entidad="usuarios", id_registro=new_id,
          detalle="Primer administrador creado", usuario=user)
    # No iniciamos sesi?n autom?ticamente para forzar login expl?cito.
    return {"ok": True}

@router.post("/login")
def login(payload: LoginIn, request: Request, response: Response, conn=Depends(get_db)):
    row = fetch_one(conn,
        "SELECT id_usuario AS id, password_hash, activo FROM usuarios WHERE numero_documento = %s",
        (payload.documento.strip(),))
    ok = verify_password(payload.password, row["password_hash"] if row else DUMMY_HASH)
    generico = HTTPException(status_code=401, detail="Documento o contrase?a incorrectos.")
    if not row or not ok:
        audit(conn, request, accion="LOGIN", entidad="usuarios", id_registro=(row["id"] if row else None),
              resultado="Denegado", detalle="Credenciales incorrectas",
              usuario=(_cargar_usuario(conn, row["id"]) if row else None))
        conn.commit()
        raise generico
    user = _cargar_usuario(conn, row["id"])
    if not row["activo"] or not user or not user["rol_activo"]:
        audit(conn, request, accion="LOGIN", entidad="usuarios", id_registro=row["id"],
              resultado="Denegado", detalle="Cuenta inactiva", usuario=user)
        conn.commit()
        raise generico
    with conn.cursor() as cur:
        cur.execute("UPDATE usuarios SET ultimo_acceso = CURRENT_TIMESTAMP WHERE id_usuario = %s", (row["id"],))
    audit(conn, request, accion="LOGIN", entidad="usuarios", id_registro=row["id"], usuario=user)
    set_session_cookie(response, row["id"])
    return {"usuario": _public_user(user)}

@router.post("/logout")
def logout(request: Request, response: Response, user=Depends(current_user), conn=Depends(get_db)):
    audit(conn, request, accion="LOGOUT", entidad="usuarios", id_registro=user["id"], usuario=user)
    clear_session_cookie(response)
    return {"ok": True}

@router.get("/me")
def me(user=Depends(current_user)):
    return {"usuario": _public_user(user)}
