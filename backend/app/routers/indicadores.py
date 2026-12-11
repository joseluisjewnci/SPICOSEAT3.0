from datetime import date
from typing import Optional
from fastapi import APIRouter, Depends, Query, Request
from ..db import fetch_all, fetch_one
from ..audit import audit
from ..deps import get_db, require_permiso

router = APIRouter(prefix="/api/indicadores", tags=["indicadores"], dependencies=[Depends(require_permiso('PSICO_INDICADORES_CONSULTAR'))])

@router.get("")
def indicadores(
    request: Request,
    idProfesional: Optional[int] = Query(default=None, gt=0),
    idCoordinacion: Optional[int] = Query(default=None, gt=0),
    desde: Optional[date] = None,
    hasta: Optional[date] = None,
    conn=Depends(get_db),
):
    if desde and hasta and desde > hasta:
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="La fecha inicial no puede ser mayor que la fecha final.")

    p = [idProfesional, idCoordinacion, desde, hasta]
    F = """
      WITH f AS (
        SELECT * FROM vw_indicadores_atenciones
         WHERE (%s::bigint IS NULL OR id_profesional = %s)
           AND (%s::bigint IS NULL OR id_coordinacion = %s)
           AND (%s::date IS NULL OR periodo >= DATE_TRUNC('month', %s::date)::date)
           AND (%s::date IS NULL OR periodo <= DATE_TRUNC('month', %s::date)::date))
    """
    # duplicamos params por cada comparaci?n (psycopg no reusa por nombre en este estilo simple)
    pf = [idProfesional, idProfesional, idCoordinacion, idCoordinacion, desde, desde, hasta, hasta]

    resumen = fetch_one(conn, F + """
        SELECT COALESCE(SUM(total_atenciones),0)::int AS total,
               COUNT(DISTINCT id_profesional)::int AS profesionales,
               COUNT(DISTINCT id_coordinacion)::int AS coordinaciones
          FROM f
    """, pf)

    por_periodo = fetch_all(conn, F + """
        SELECT TO_CHAR(periodo,'YYYY-MM') AS periodo, SUM(total_atenciones)::int AS total
          FROM f GROUP BY periodo ORDER BY periodo
    """, pf)

    por_profesional = fetch_all(conn, F + """
        SELECT (u.nombres || ' ' || u.apellidos) AS nombre, SUM(f.total_atenciones)::int AS total
          FROM f JOIN usuarios u ON u.id_usuario = f.id_profesional
         GROUP BY u.id_usuario, u.nombres, u.apellidos
         ORDER BY total DESC, nombre
    """, pf)

    por_coordinacion = fetch_all(conn, F + """
        SELECT COALESCE(c.nombre,'Sin coordinaci?n') AS nombre, SUM(f.total_atenciones)::int AS total
          FROM f LEFT JOIN coordinaciones c ON c.id_coordinacion = f.id_coordinacion
         GROUP BY c.nombre
         ORDER BY total DESC, nombre
    """, pf)

    profesionales = fetch_all(conn, """
        SELECT DISTINCT u.id_usuario AS id, (u.nombres || ' ' || u.apellidos) AS nombre
          FROM atenciones_psicosociales a JOIN usuarios u ON u.id_usuario = a.id_profesional
         ORDER BY nombre
    """)
    coordinaciones = fetch_all(conn, "SELECT id_coordinacion AS id, nombre FROM coordinaciones WHERE activa ORDER BY nombre")

    audit(conn, request, accion="INDICADORES_CONSULTAR", entidad="atenciones_psicosociales")
    return {
        **resumen,
        "porPeriodo": por_periodo,
        "porProfesional": por_profesional,
        "porCoordinacion": por_coordinacion,
        "filtros": {"profesionales": profesionales, "coordinaciones": coordinaciones},
    }
