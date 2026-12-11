from typing import Any
from fastapi import Request

# Registra evento en bit?cora inmutable (RNF-005 / HU-05 / RF-011).
# IMPORTANTE: nunca incluir contrase?as ni contenido cl?nico en detalle.
def audit(conn, request: Request | None, *, accion: str, entidad: str, id_registro: int | None = None,
          resultado: str = "Exitoso", detalle: str | None = None, usuario: dict | None = None) -> None:
    u = usuario or (getattr(request.state, "user", None) if request else None)
    ip = None
    if request is not None:
        ip = request.headers.get("x-forwarded-for", request.client.host if request.client else None)
        if ip and "," in ip:
            ip = ip.split(",")[0].strip()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO auditoria
                  (id_usuario, rol_en_evento, accion, entidad, id_registro, resultado, detalle, direccion_ip)
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s)
                """,
                (u.get("id") if u else None,
                 u.get("rol") if u else None,
                 accion, entidad, id_registro, resultado, (detalle[:500] if detalle else None), ip),
            )
    except Exception as e:
        # La falla de auditor?a no debe tumbar la operaci?n, pero queda en log del servidor.
        print(f"[auditoria] no se pudo registrar el evento: {e}")
