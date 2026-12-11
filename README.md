# PSICOSEAT (RETO C)

Sistema de **Consolidado y Seguimiento de Atenciones Psicosociales**.  
La implementaci?n est? alineada con la documentaci?n de documentacion a tener en cuenta/:
- Documentacion_PSICOSEAT_Actualizada (1).xlsx (HU-01..HU-05, RF-001..RF-013, RNF, CU-001..CU-006, matriz de trazabilidad)
- script (1).sql (esquema PostgreSQL oficial)

> Alcance (DEC-01): **solo M?dulo de Atenciones Psicosociales + Seguridad/Auditor?a**. No incluye Mesas Sectoriales.

## Estructura

`
documentacion a tener en cuenta/   Documentaci?n y script fuente (referencia)
database/psicoseat.sql             Esquema PostgreSQL (copia del script oficial)
backend/                           API REST - Python + FastAPI + psycopg
Frontend/                          Frontend - React + TypeScript + Vite
`

## Requisitos

- Python 3.11+
- Node.js 18+
- PostgreSQL 14+

## 1) Base de datos

1. En pgAdmin cree la base psicoseat_db.
2. Abra Query Tool sobre psicoseat_db y ejecute database/psicoseat.sql (o el script de la carpeta de documentaci?n).  
   El script crea el esquema psicoseat, tablas, triggers de inmutabilidad/validaci?n, vistas, roles y permisos.

## 2) Backend (FastAPI)

`ash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux/Mac: source .venv/bin/activate
pip install -r requirements.txt
copy .env.example .env   # Windows (en Linux/Mac: cp .env.example .env)
# Edite .env: DATABASE_URL y JWT_SECRET (>= 32 chars)
uvicorn app.main:app --reload --port 4000
`

API: http://localhost:4000/api/salud

## 3) Frontend (React + TypeScript)

`ash
cd Frontend
npm install
npm run dev
`

App: http://localhost:5173 (proxy /api -> http://localhost:4000).

## Primer ingreso

Con la base vac?a, la pantalla de acceso permite crear el **Administrador inicial** (?nica auto-creaci?n permitida).
Luego el Administrador crea los dem?s usuarios desde **Perfiles y permisos** (sin autoasignaci?n de rol).

## Roles y permisos (seg?n script/BD)

| Rol | Permisos |
|---|---|
| Administrador | USUARIOS_GESTIONAR, APRENDICES_GESTIONAR, AUDITORIA_CONSULTAR |
| Profesional psicosocial | PSICO_ATENCION_CREAR, PSICO_ANTECEDENTES_CONSULTAR, PSICO_SEGUIMIENTO_CREAR |
| Coordinador | PSICO_INDICADORES_CONSULTAR |

La autorizaci?n se valida **en el servidor en cada petici?n** leyendo permisos desde la BD (RF-010/RNF-002). 
Los accesos denegados se registran en auditor?a.

## Funcionalidades cubiertas

- **HU-01 / CU-001 / RF-001,002**: registro de atenci?n inicial. Autor?a tomada de la sesi?n (inmutable). Si el aprendiz no existe, se registra (flujo alterno).
- **HU-02 / CU-002 / RF-003,004**: b?squeda por documento/nombre e historial consolidado (atenciones + seguimientos).
- **HU-03 / CU-003 / RF-005,006**: registro de seguimiento vinculado a atenci?n inicial; orden cronol?gico; inmutable (trigger BD).
- **HU-04 / CU-004 / RF-007,008**: indicadores por profesional, coordinaci?n y per?odo (vista w_indicadores_atenciones), consistentes.
- **HU-05 / CU-005,CU-006 / RF-009..012**: gesti?n de usuarios/roles, restricci?n por rol, bit?cora inmutable y consultable.
- **RF-013**: padr?n de aprendices (Administraci?n).

## Seguridad y reglas (RNF)

- Contrase?as con **bcrypt** (hash, nunca texto plano). No se exponen ni se registran en auditor?a.
- Sesi?n en cookie httpOnly + SameSite=Strict y expiraci?n por inactividad (JWT_EXPIRES_MINUTES, por defecto 15 min, RNF-003).
- Cabecera X-Requested-With obligatoria en mutaciones (mitigaci?n CSRF) + CORS restringido.
- Auditor?a inmutable en BD (trigger bloquea UPDATE/DELETE). Se registra login/logout, accesos denegados, creaci?n/edici?n y consultas sensibles.
- El detalle de auditor?a **no** guarda contenido cl?nico ni contrase?as.
- SQL parametrizado (psycopg), validaci?n de entrada (Pydantic/FastAPI).
- CURRENT_DATE/zona horaria configurable (DB_TIMEZONE).

## Notas

- El Coordinador y el Administrador **no** tienen permisos sobre atenciones/seguimientos cl?nicos (confidencialidad RNF-001). Solo el Profesional psicosocial registra/consulta lo cl?nico.
- Los seguimientos y la auditor?a son inmutables por dise?o de BD: la API no expone edici?n/borrado.
- Producci?n: construir frontend (
pm run build) y servir detr?s de HTTPS/TLS; ajustar CORS_ORIGIN/cookie secure y secrets.
