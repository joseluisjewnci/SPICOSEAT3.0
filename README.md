# PSICOSEAT

Sistema de control y seguimiento: **Módulo A** (atenciones psicosociales) y **Módulo B** (mesas sectoriales y vinculación de organizaciones).

```
database/psicoseat.sql   Esquema PostgreSQL (el tuyo, sin cambios de estructura)
backend/                 API REST · Node.js + Express + pg
PSICOSEAT_React/         Frontend · React + Vite
```

## Puesta en marcha

Requisitos: Node 18+ y PostgreSQL 14+.

1. **Base de datos.** En pgAdmin cree `psicoseat_db`. El esquema se crea con `npm run db:init` (paso 3) o ejecutando `database/psicoseat.sql` en Query Tool (no haga ambas).
2. **Backend.**
   ```bash
   cd backend
   npm install
   cp .env.example .env     # edite DATABASE_URL y JWT_SECRET
   npm run db:init          # crea el esquema (omitir si ya corrió el SQL en pgAdmin)
   npm run db:seed          # OPCIONAL: usuarios y datos de demostración
   npm run dev              # http://localhost:4000
   ```
3. **Frontend.**
   ```bash
   cd PSICOSEAT_React
   npm install
   npm run dev              # http://localhost:5173
   ```
4. **Primer ingreso.** Con la base vacía, la pantalla de acceso pide crear el **administrador inicial**. Con `db:seed` existen (clave `Psicoseat#2026`, solo demo):
   `1000000001` Administrador · `1000000002` Profesional psicosocial · `1000000003` Coordinador.

**Producción en un solo servidor:** `npm run build` en el frontend y `NODE_ENV=production npm start` en el backend; Express sirve `dist/` y la API en el mismo origen. Defina `JWT_SECRET` (≥32 caracteres), `TRUST_PROXY=true` si hay proxy inverso y HTTPS (la cookie pasa a `Secure`).

**Pruebas:** con la API en marcha y el seed cargado, `cd backend && npm test` (RBAC, reglas de negocio, triggers, auditoría).

## Qué hace cada rol (según los permisos de la BD)

| Rol | Puede |
|---|---|
| Administrador | Todo: usuarios, auditoría, Módulo B completo y Módulo A |
| Profesional psicosocial | Registrar atenciones y seguimientos, consultar antecedentes |
| Coordinador | Solo indicadores de ambos módulos (incluye exportar CSV de vinculación) |

## API (`/api`)

| Grupo | Rutas | Permiso |
|---|---|---|
| Auth | `GET /auth/estado`, `POST /auth/registro-inicial` (solo si no hay usuarios), `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` | — |
| Usuarios | `GET/POST /usuarios`, `PATCH /usuarios/:id`, `GET /usuarios/roles` | `USUARIOS_GESTIONAR` |
| Auditoría | `GET /auditoria` (filtros + paginación) | `AUDITORIA_CONSULTAR` |
| Psicosocial | `GET /psicosocial/aprendices?q=`, `GET …/aprendices/:id/historial` | `PSICO_ANTECEDENTES_CONSULTAR` |
| | `POST /psicosocial/atenciones` (crea el aprendiz si no existe) | `PSICO_ATENCION_CREAR` |
| | `POST /psicosocial/atenciones/:id/seguimientos` | `PSICO_SEGUIMIENTO_CREAR` |
| | `GET /psicosocial/indicadores` (vista `vw_indicadores_atenciones`) | `PSICO_INDICADORES_CONSULTAR` |
| Mesas | `GET/POST /mesas/organizaciones`, `GET/PATCH …/:id`, `POST …/:id/contactos`, `DELETE /mesas/contactos/:id` | `MESA_ORGANIZACION_GESTIONAR` (campos de clasificación: `MESA_CATEGORIZAR`) |
| | `POST /mesas/organizaciones/:id/gestiones` (el trigger actualiza el estado) | `MESA_GESTION_REGISTRAR` |
| | `GET/POST/PATCH /mesas/comunicaciones` | `MESA_COMUNICACION_GESTIONAR` |
| | `GET/POST/PATCH /mesas/tareas` | `MESA_TAREAS_GESTIONAR` |
| | `GET /mesas/indicadores`, `GET /mesas/organizaciones/exportar` (CSV) | `MESA_INDICADORES_CONSULTAR` |

## Seguridad aplicada

- Contraseñas con **bcrypt** (costo 12); nunca se devuelven ni se registran.
- Permisos verificados **en el servidor en cada petición**, leídos de la BD (revocar un permiso o desactivar a alguien surte efecto de inmediato). Los accesos denegados quedan en la auditoría.
- Sesión en cookie `httpOnly` + `SameSite=Strict` (+ `Secure` en producción) y cabecera `X-Requested-With` obligatoria en escrituras (anti-CSRF). Límite de 10 intentos de login / 15 min por IP.
- Auditoría de logins, altas/cambios, **y de cada búsqueda y consulta de historial psicosocial**. El campo `detalle` nunca guarda contenido clínico.
- SQL 100 % parametrizado; validación de entradas con Zod; cabeceras de `helmet`; CSV protegido contra inyección de fórmulas.
- `CURRENT_DATE` de las validaciones usa la zona `America/Bogota` (configurable con `DB_TIMEZONE`).

## Decisiones que difieren del prototipo (y por qué)

1. **Rol «Metodólogo» eliminado.** El `CHECK` de `roles` solo admite tres roles; el frontend ahora coincide con la BD. Si lo necesitan, hay que ampliar el `CHECK` y los permisos en el SQL.
2. **Sin autorregistro con elección de rol.** Era una escalada de privilegios (cualquiera podía hacerse Administrador). Ahora solo se crea el primer administrador; el resto de cuentas las crea un administrador en «Perfiles y permisos».
3. **El estado de vinculación solo cambia registrando una gestión** (así lo define el trigger y deja historial), no editando el campo directamente.
4. **Duplicados de organización se rechazan** (índice único `uq_organizacion_nombre_pais`); el prototipo permitía «continuar» y la BD lo habría impedido de todos modos.
5. Los seguimientos y la auditoría no se editan ni borran (triggers); por eso la API solo ofrece crear/consultar.
6. En el encabezado del SQL original había una palabra suelta tras la nota de contraseñas (parecía una clave). La quité de la copia incluida en `database/`; si era una contraseña real, cámbiela.
