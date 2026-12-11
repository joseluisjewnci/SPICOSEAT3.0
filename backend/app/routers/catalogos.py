from fastapi import APIRouter, Depends, Request
from ..db import fetch_all, fetch_one
from ..schemas import CoordinacionCreate
from ..audit import audit
from ..deps import get_db, require_permiso

router = APIRouter(prefix="/api/catalogos", tags=["catalogos"])

@router.get("/coordinaciones", dependencies=[Depends(require_permiso('PSICO_ATENCION_CREAR','PSICO_ANTECEDENTES_CONSULTAR','PSICO_INDICADORES_CONSULTAR','APRENDICES_GESTIONAR'))])
def listar_coordinaciones(conn=Depends(get_db)):
    return fetch_all(conn, "SELECT id_coordinacion, nombre, descripcion, activa FROM coordinaciones ORDER BY nombre")

@router.post("/coordinaciones", status_code=201, dependencies=[Depends(require_permiso('USUARIOS_GESTIONAR','APRENDICES_GESTIONAR'))])
def crear_coordinacion(payload: CoordinacionCreate, request: Request, conn=Depends(get_db)):
    row = fetch_one(conn,
        "INSERT INTO coordinaciones (nombre, descripcion) VALUES (%s,%s) RETURNING id_coordinacion, nombre, descripcion, activa",
        (payload.nombre, payload.descripcion))
    audit(conn, request, accion="COORDINACION_CREAR", entidad="coordinaciones", id_registro=row["id_coordinacion"])
    return row
