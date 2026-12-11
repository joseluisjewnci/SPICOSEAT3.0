from fastapi import APIRouter, Depends, HTTPException, Query, Request
from ..db import fetch_all, fetch_one
from ..schemas import AprendizIn, AprendizUpdate
from ..audit import audit
from ..deps import get_db, require_permiso

router = APIRouter(prefix="/api/aprendices", tags=["aprendices"])

# RF-013 / HU-05: padr?n gestionado por Administrador.
@router.get("", dependencies=[Depends(require_permiso('APRENDICES_GESTIONAR'))])
def listar(q: str = Query("", max_length=100), conn=Depends(get_db)):
    q = q.strip()
    params = []
    where = ""
    if q:
        like = f"%{q.replace(chr(92), chr(92)+chr(92)).replace('%','\\%').replace('_','\\_')}%"
        where = """WHERE ap.numero_documento ILIKE %s ESCAPE '\\'
                      OR (ap.nombres || ' ' || ap.apellidos) ILIKE %s ESCAPE '\\'"""
        params = [like, like]
    return fetch_all(conn, f"""
        SELECT ap.id_aprendiz, ap.tipo_documento, ap.numero_documento, ap.nombres, ap.apellidos,
               ap.correo, ap.telefono, ap.ficha, ap.programa_formacion, ap.estado, ap.creado_en
          FROM aprendices ap
          {where}
         ORDER BY ap.apellidos, ap.nombres
         LIMIT 100
    """, params)

@router.get("/buscar", dependencies=[Depends(require_permiso('PSICO_ANTECEDENTES_CONSULTAR'))])
def buscar(q: str = Query(..., min_length=2, max_length=100), request: Request = None, conn=Depends(get_db)):
    like = f"%{q.strip().replace(chr(92), chr(92)+chr(92)).replace('%','\\%').replace('_','\\_')}%"
    filas = fetch_all(conn, """
        SELECT ap.id_aprendiz, ap.tipo_documento, ap.numero_documento, ap.nombres, ap.apellidos,
               ap.ficha, ap.programa_formacion, ap.estado,
               COUNT(at.id_atencion)::int AS total_atenciones,
               MAX(at.fecha_atencion) AS ultima_atencion
          FROM aprendices ap
          LEFT JOIN atenciones_psicosociales at ON at.id_aprendiz = ap.id_aprendiz
         WHERE ap.numero_documento ILIKE %s ESCAPE '\\'
            OR (ap.nombres || ' ' || ap.apellidos) ILIKE %s ESCAPE '\\'
         GROUP BY ap.id_aprendiz
         ORDER BY ap.apellidos, ap.nombres
         LIMIT 25
    """, [like, like])
    audit(conn, request, accion="APRENDIZ_BUSCAR", entidad="aprendices", detalle=f"{len(filas)} resultado(s)")
    return filas

# Autocompletar para registro de atenci?n (CU-001) y consulta.
@router.get("/documento/{numero}", dependencies=[Depends(require_permiso('PSICO_ATENCION_CREAR','PSICO_ANTECEDENTES_CONSULTAR','APRENDICES_GESTIONAR'))])
def por_documento(numero: str, conn=Depends(get_db)):
    return fetch_one(conn, """
        SELECT id_aprendiz, tipo_documento, numero_documento, nombres, apellidos, correo, telefono,
               ficha, programa_formacion, estado
          FROM aprendices WHERE numero_documento = %s
    """, (numero.strip(),))

@router.get("/{id_aprendiz}/historial", dependencies=[Depends(require_permiso('PSICO_ANTECEDENTES_CONSULTAR'))])
def historial(id_aprendiz: int, request: Request, conn=Depends(get_db)):
    aprendiz = fetch_one(conn, """
        SELECT id_aprendiz, tipo_documento, numero_documento, nombres, apellidos, correo, telefono,
               ficha, programa_formacion, estado
          FROM aprendices WHERE id_aprendiz = %s
    """, (id_aprendiz,))
    if not aprendiz:
        raise HTTPException(status_code=404, detail="Aprendiz no encontrado.")
    atenciones = fetch_all(conn, """
        SELECT at.id_atencion, at.fecha_atencion, at.motivo_consulta, at.observaciones, at.creado_en,
               at.id_profesional, (u.nombres || ' ' || u.apellidos) AS profesional,
               c.nombre AS coordinacion
          FROM atenciones_psicosociales at
          JOIN usuarios u ON u.id_usuario = at.id_profesional
          LEFT JOIN coordinaciones c ON c.id_coordinacion = at.id_coordinacion
         WHERE at.id_aprendiz = %s
         ORDER BY at.fecha_atencion, at.id_atencion
    """, (id_aprendiz,))
    ids = [a["id_atencion"] for a in atenciones]
    seguimientos = []
    if ids:
        seguimientos = fetch_all(conn, """
            SELECT s.id_seguimiento, s.id_atencion, s.fecha_seguimiento, s.observaciones,
                   (u.nombres || ' ' || u.apellidos) AS profesional
              FROM seguimientos_psicosociales s
              JOIN usuarios u ON u.id_usuario = s.id_profesional
             WHERE s.id_atencion = ANY(%s)
             ORDER BY s.fecha_seguimiento, s.id_seguimiento
        """, (ids,))
    for a in atenciones:
        a["seguimientos"] = [s for s in seguimientos if s["id_atencion"] == a["id_atencion"]]
    audit(conn, request, accion="HISTORIAL_CONSULTAR", entidad="aprendices", id_registro=id_aprendiz)
    return {"aprendiz": aprendiz, "atenciones": atenciones}

@router.post("", status_code=201, dependencies=[Depends(require_permiso('APRENDICES_GESTIONAR'))])
def crear(payload: AprendizIn, request: Request, conn=Depends(get_db)):
    row = fetch_one(conn, """
        INSERT INTO aprendices (tipo_documento, numero_documento, nombres, apellidos, correo, telefono, ficha, programa_formacion, estado, creado_por)
        VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s,%s)
        RETURNING id_aprendiz
    """, (payload.tipoDocumento, payload.numeroDocumento, payload.nombres, payload.apellidos,
          (str(payload.correo).lower() if payload.correo else None), payload.telefono, payload.ficha,
          payload.programaFormacion, payload.estado, request.state.user["id"]))
    audit(conn, request, accion="APRENDIZ_CREAR", entidad="aprendices", id_registro=row["id_aprendiz"])
    return fetch_one(conn, "SELECT * FROM aprendices WHERE id_aprendiz=%s", (row["id_aprendiz"],))

@router.patch("/{id_aprendiz}", dependencies=[Depends(require_permiso('APRENDICES_GESTIONAR'))])
def actualizar(id_aprendiz: int, payload: AprendizUpdate, request: Request, conn=Depends(get_db)):
    actual = fetch_one(conn, "SELECT id_aprendiz FROM aprendices WHERE id_aprendiz=%s", (id_aprendiz,))
    if not actual:
        raise HTTPException(status_code=404, detail="Aprendiz no encontrado.")
    campos, vals = [], []
    def set_(col, v): campos.append(f"{col}=%s"); vals.append(v)
    data = payload.model_dump()
    mapping = {
        "tipoDocumento":"tipo_documento","numeroDocumento":"numero_documento","nombres":"nombres","apellidos":"apellidos",
        "correo":"correo","telefono":"telefono","ficha":"ficha","programaFormacion":"programa_formacion","estado":"estado"
    }
    for k, col in mapping.items():
        if data.get(k) is not None:
            v = data[k]
            if k == 'correo' and v is not None: v = str(v).lower()
            set_(col, v)
    if not campos:
        raise HTTPException(status_code=400, detail="No hay cambios para guardar.")
    vals.append(id_aprendiz)
    with conn.cursor() as cur:
        cur.execute(f"UPDATE aprendices SET {', '.join(campos)}, actualizado_en=CURRENT_TIMESTAMP WHERE id_aprendiz=%s", vals)
    audit(conn, request, accion="APRENDIZ_EDITAR", entidad="aprendices", id_registro=id_aprendiz,
          detalle=f"Campos: {', '.join([k for k,v in data.items() if v is not None])}")
    return fetch_one(conn, "SELECT * FROM aprendices WHERE id_aprendiz=%s", (id_aprendiz,))
