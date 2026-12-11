from fastapi import APIRouter, Depends, HTTPException, Request
from ..db import fetch_all, fetch_one
from ..schemas import UsuarioCreate, UsuarioUpdate
from ..security import hash_password
from ..audit import audit
from ..deps import get_db, require_permiso

router = APIRouter(prefix="/api/usuarios", tags=["usuarios"], dependencies=[Depends(require_permiso('USUARIOS_GESTIONAR'))])

SELECT_USUARIO = """
  SELECT u.id_usuario AS id, u.nombres, u.apellidos, u.tipo_documento, u.numero_documento AS documento,
         u.correo, u.activo, u.ultimo_acceso, u.creado_en, u.id_rol, r.nombre AS rol
    FROM usuarios u JOIN roles r ON r.id_rol = u.id_rol
"""

@router.get("")
def listar(conn=Depends(get_db)):
    return fetch_all(conn, SELECT_USUARIO + " ORDER BY u.apellidos, u.nombres")

@router.get("/roles")
def listar_roles(conn=Depends(get_db)):
    roles = fetch_all(conn, "SELECT id_rol, nombre, descripcion, activo FROM roles ORDER BY id_rol")
    permisos = fetch_all(conn, """
        SELECT rp.id_rol, p.codigo, p.nombre, p.modulo, p.descripcion
          FROM rol_permiso rp JOIN permisos p ON p.id_permiso = rp.id_permiso
         ORDER BY p.modulo, p.codigo
    """)
    for r in roles:
        r["permisos"] = [p for p in permisos if p["id_rol"] == r["id_rol"]]
    return roles

@router.post("", status_code=201)
def crear(payload: UsuarioCreate, request: Request, conn=Depends(get_db)):
    # Validar que el rol exista
    rol = fetch_one(conn, "SELECT id_rol, nombre FROM roles WHERE id_rol=%s", (payload.idRol,))
    if not rol:
        raise HTTPException(status_code=400, detail="El rol indicado no existe.")
    pwd = hash_password(payload.password)
    row = fetch_one(conn,
        """INSERT INTO usuarios (id_rol, nombres, apellidos, tipo_documento, numero_documento, correo, password_hash)
           VALUES (%s,%s,%s,%s,%s,%s,%s) RETURNING id_usuario AS id""",
        (payload.idRol, payload.nombres, payload.apellidos, payload.tipoDocumento,
         payload.numeroDocumento, payload.correo.lower(), pwd))
    audit(conn, request, accion="USUARIO_CREAR", entidad="usuarios", id_registro=row["id"],
          detalle=f"Rol asignado: {rol['nombre']}")
    return fetch_one(conn, SELECT_USUARIO + " WHERE u.id_usuario=%s", (row["id"],))

@router.patch("/{id_usuario}")
def editar(id_usuario: int, payload: UsuarioUpdate, request: Request, conn=Depends(get_db)):
    actual = fetch_one(conn, "SELECT id_usuario, id_rol, activo FROM usuarios WHERE id_usuario=%s", (id_usuario,))
    if not actual:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")
    actor = request.state.user
    if id_usuario == actor["id"] and (payload.activo is False or (payload.idRol is not None and payload.idRol != actor["id_rol"])):
        raise HTTPException(status_code=400, detail="No puede desactivar su propia cuenta ni cambiar su propio rol.")
    campos, vals = [], []
    def set_(col, v): campos.append(f"{col} = %s"); vals.append(v)
    if payload.nombres is not None: set_("nombres", payload.nombres)
    if payload.apellidos is not None: set_("apellidos", payload.apellidos)
    if payload.correo is not None: set_("correo", payload.correo.lower())
    if payload.idRol is not None:
        rol = fetch_one(conn, "SELECT id_rol FROM roles WHERE id_rol=%s", (payload.idRol,))
        if not rol: raise HTTPException(status_code=400, detail="El rol indicado no existe.")
        set_("id_rol", payload.idRol)
    if payload.activo is not None: set_("activo", payload.activo)
    if payload.password is not None: set_("password_hash", hash_password(payload.password))
    if not campos:
        raise HTTPException(status_code=400, detail="No hay cambios para guardar.")
    vals.append(id_usuario)
    with conn.cursor() as cur:
        cur.execute(f"UPDATE usuarios SET {', '.join(campos)}, actualizado_en=CURRENT_TIMESTAMP WHERE id_usuario=%s", vals)
    cambios = [k for k, v in payload.model_dump().items() if v is not None]
    cambios = ["contrase?a" if c == "password" else c for c in cambios]
    audit(conn, request, accion="USUARIO_EDITAR", entidad="usuarios", id_registro=id_usuario,
          detalle=f"Campos: {', '.join(cambios)}")
    return fetch_one(conn, SELECT_USUARIO + " WHERE u.id_usuario=%s", (id_usuario,))
