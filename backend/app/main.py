from pathlib import Path
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, FileResponse
from fastapi.staticfiles import StaticFiles
import psycopg
from .config import CORS_ORIGIN
from .routers import auth, usuarios, aprendices, atenciones, indicadores, auditoria, catalogos

app = FastAPI(title="PSICOSEAT API", docs_url=None, redoc_url=None, openapi_url=None)

if CORS_ORIGIN:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[CORS_ORIGIN],
        allow_credentials=True,
        allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Content-Type", "X-Requested-With"],
    )

# Defensa CSRF b?sica: mutaciones deben traer cabecera X-Requested-With (la cookie es SameSite=Strict).
@app.middleware("http")
async def csrf_guard(request: Request, call_next):
    if request.url.path.startswith("/api") and request.method not in ("GET", "HEAD", "OPTIONS"):
        if request.headers.get("x-requested-with") != "psicoseat":
            return JSONResponse(status_code=403, content={"error": "Petici?n no permitida."})
    return await call_next(request)

@app.get("/api/salud")
def salud():
    return {"ok": True}

app.include_router(auth.router)
app.include_router(usuarios.router)
app.include_router(aprendices.router)
app.include_router(atenciones.router)
app.include_router(indicadores.router)
app.include_router(auditoria.router)
app.include_router(catalogos.router)

@app.api_route("/api/{path:path}", methods=["GET","POST","PATCH","DELETE"])
def api_not_found(path: str):
    return JSONResponse(status_code=404, content={"error": "Ruta no encontrada."})

# Errores seguros para constraints PostgreSQL conocidas.
CONSTRAINT_MESSAGES = {
    "usuarios_numero_documento_key": (409, "Ya existe un usuario con ese n?mero de documento."),
    "usuarios_correo_key": (409, "Ya existe un usuario con ese correo electr?nico."),
    "aprendices_numero_documento_key": (409, "Ya existe un aprendiz con ese documento."),
    "ck_atencion_fecha": (400, "La fecha de atenci?n no puede ser futura."),
    "coordinaciones_nombre_key": (409, "Ya existe una coordinaci?n con ese nombre."),
}

@app.exception_handler(psycopg.Error)
async def pg_error_handler(request: Request, exc: psycopg.Error):
    # Errores lanzados por triggers (RAISE EXCEPTION)
    if isinstance(exc, psycopg.errors.RaiseException):
        msg = str(exc).split("\n")[0].replace("ERROR:", "").strip()
        return JSONResponse(status_code=400, content={"error": msg or "Operaci?n no v?lida."})
    diag = getattr(exc, "diag", None)
    constraint = getattr(diag, "constraint_name", None) if diag else None
    if constraint and constraint in CONSTRAINT_MESSAGES:
        status, msg = CONSTRAINT_MESSAGES[constraint]
        return JSONResponse(status_code=status, content={"error": msg})
    if isinstance(exc, psycopg.errors.UniqueViolation):
        return JSONResponse(status_code=409, content={"error": "Ya existe un registro con esos datos."})
    if isinstance(exc, psycopg.errors.ForeignKeyViolation):
        return JSONResponse(status_code=400, content={"error": "Hace referencia a un registro que no existe."})
    if isinstance(exc, (psycopg.errors.CheckViolation, psycopg.errors.NotNullViolation)):
        return JSONResponse(status_code=400, content={"error": "Los datos no cumplen las reglas de validaci?n."})
    print(f"[error-db] {request.method} {request.url.path}: {exc}")
    return JSONResponse(status_code=500, content={"error": "Ocurri? un error interno. Intente de nuevo."})

@app.exception_handler(Exception)
async def generic_error_handler(request: Request, exc: Exception):
    print(f"[error] {request.method} {request.url.path}: {exc}")
    return JSONResponse(status_code=500, content={"error": "Ocurri? un error interno. Intente de nuevo."})

# Producci?n: servir frontend compilado (Frontend/dist) desde el mismo servidor.
DIST = Path(__file__).resolve().parents[2] / "Frontend" / "dist"
if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{full_path:path}")
    def spa_fallback(full_path: str):
        file_path = DIST / full_path
        if full_path and file_path.is_file():
            return FileResponse(file_path)
        return FileResponse(DIST / "index.html")
