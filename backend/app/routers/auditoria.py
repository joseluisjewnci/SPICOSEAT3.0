from datetime import date
from typing import Optional, Literal
from fastapi import APIRouter, Depends, Query, Request
from ..db import fetch_all, fetch_one
from ..audit import audit
from ..deps import get_db, require_permiso

router = APIRouter(prefix="/api/auditoria", tags=["auditoria"], dependencies=[Depends(require_permiso('AUDITORIA_CONSULTAR'))])

@router.get("")
def listar(
    request: Request,
    idUsuario: Optional[int] = Query(default=None, gt=0),
    rol: Optional[str] = Query(default=None, max_length=60),
    accion: Optional[str] = Query(default=None, max_length=100),
    entidad: Optional[str] = Query(default=None, max_length=100),
    resultado: Optional[Literal['Exitoso','Denegado','Error']] = None,
    desde: Optional[date] = None,
    hasta: Optional[date] = None,
    pagina: int = Query(default=1, ge=1),
    porPagina: int = Query(default=25, ge=1, le=100),
    conn=Depends(get_db),
):
    where, params = [], []
    def add(sql, val):
        params.append(val)
        where.append(sql.replace("?", "%s"))
    if idUsuario: add("a.id_usuario = ?", idUsuario)
    if rol: add("a.rol_en_evento ILIKE ?", f"%{rol.strip()}%")
    if accion: add("a.accion ILIKE ?", f"%{accion.strip()}%")
    if entidad: add("a.entidad ILIKE ?", f"%{entidad.strip()}%")
    if resultado: add("a.resultado = ?", resultado)
    if desde: add("a.fecha_hora >= ?::date", desde)
    if hasta: add("a.fecha_hora < (?::date + 1)", hasta)
    W = ("WHERE " + " AND ".join(where)) if where else ""
    total = fetch_one(conn, f"SELECT COUNT(*)::int AS n FROM auditoria a {W}", params)["n"]
    filas = fetch_all(conn, f"""
        SELECT a.id_auditoria AS id, a.fecha_hora, a.accion, a.entidad, a.id_registro, a.resultado,
               a.detalle, a.direccion_ip, a.rol_en_evento AS rol,
               (u.nombres || ' ' || u.apellidos) AS usuario
          FROM auditoria a
          LEFT JOIN usuarios u ON u.id_usuario = a.id_usuario
          {W}
         ORDER BY a.fecha_hora DESC, a.id_auditoria DESC
         LIMIT %s OFFSET %s
    """, params + [porPagina, (pagina - 1) * porPagina])
    audit(conn, request, accion="AUDITORIA_CONSULTAR", entidad="auditoria")
    return {"total": total, "pagina": pagina, "porPagina": porPagina, "filas": filas}
