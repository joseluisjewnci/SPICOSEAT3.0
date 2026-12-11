from fastapi import APIRouter, Depends, HTTPException, Request
from ..db import fetch_one
from ..schemas import AtencionCreate, SeguimientoCreate
from ..audit import audit
from ..deps import get_db, require_permiso

router = APIRouter(prefix="/api/atenciones", tags=["atenciones"])

# CU-001 / RF-001, RF-002: registra atenci?n inicial. La autor?a se toma de la sesi?n (RNF/RF-002).
@router.post("", status_code=201, dependencies=[Depends(require_permiso('PSICO_ATENCION_CREAR'))])
def crear_atencion(payload: AtencionCreate, request: Request, conn=Depends(get_db)):
    with conn.cursor() as cur:
        cur.execute("SELECT id_aprendiz FROM aprendices WHERE numero_documento=%s", (payload.aprendiz.numeroDocumento,))
        row = cur.fetchone()
        aprendiz_creado = False
        if row:
            id_aprendiz = row["id_aprendiz"]
        else:
            # CU-001 flujo alterno A1: registrar aprendiz si no existe.
            if not payload.aprendiz.nombres or not payload.aprendiz.apellidos:
                raise HTTPException(status_code=400, detail="El aprendiz no est? registrado: indique nombres y apellidos.")
            cur.execute(
                """INSERT INTO aprendices (tipo_documento, numero_documento, nombres, apellidos, correo, telefono, ficha, programa_formacion, creado_por)
                   VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s) RETURNING id_aprendiz""",
                (payload.aprendiz.tipoDocumento, payload.aprendiz.numeroDocumento, payload.aprendiz.nombres,
                 payload.aprendiz.apellidos,
                 (str(payload.aprendiz.correo).lower() if payload.aprendiz.correo else None),
                 payload.aprendiz.telefono, payload.aprendiz.ficha, payload.aprendiz.programaFormacion,
                 request.state.user["id"]))
            id_aprendiz = cur.fetchone()["id_aprendiz"]
            aprendiz_creado = True

        cur.execute(
            """INSERT INTO atenciones_psicosociales
                 (id_aprendiz, id_profesional, id_coordinacion, fecha_atencion, motivo_consulta, observaciones)
               VALUES (%s,%s,%s,%s,%s,%s) RETURNING id_atencion""",
            (id_aprendiz, request.state.user["id"], payload.idCoordinacion,
             payload.fechaAtencion, payload.motivoConsulta, payload.observaciones))
        id_atencion = cur.fetchone()["id_atencion"]

    audit(conn, request, accion="ATENCION_CREAR", entidad="atenciones_psicosociales", id_registro=id_atencion,
          detalle=("Aprendiz nuevo registrado" if aprendiz_creado else None))
    return {"idAtencion": id_atencion, "idAprendiz": id_aprendiz, "aprendizCreado": aprendiz_creado}

# CU-003 / RF-005, RF-006: seguimiento vinculado; autor?a desde sesi?n; inmutable por trigger.
@router.post("/{id_atencion}/seguimientos", status_code=201, dependencies=[Depends(require_permiso('PSICO_SEGUIMIENTO_CREAR'))])
def crear_seguimiento(id_atencion: int, payload: SeguimientoCreate, request: Request, conn=Depends(get_db)):
    atencion = fetch_one(conn, "SELECT id_atencion FROM atenciones_psicosociales WHERE id_atencion=%s", (id_atencion,))
    if not atencion:
        raise HTTPException(status_code=404, detail="La atenci?n inicial indicada no existe.")
    row = fetch_one(conn,
        """INSERT INTO seguimientos_psicosociales (id_atencion, id_profesional, fecha_seguimiento, observaciones)
           VALUES (%s,%s,COALESCE(%s, CURRENT_TIMESTAMP),%s)
           RETURNING id_seguimiento, fecha_seguimiento""",
        (id_atencion, request.state.user["id"], payload.fechaSeguimiento, payload.observaciones))
    audit(conn, request, accion="SEGUIMIENTO_CREAR", entidad="seguimientos_psicosociales",
          id_registro=row["id_seguimiento"], detalle=f"Atenci?n {id_atencion}")
    return row
