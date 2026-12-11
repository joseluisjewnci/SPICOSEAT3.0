/*
  BASE DE DATOS: PSICOSEAT
  Motor: PostgreSQL 14+
  Descripción: Sistema Integral de Control, Organización y Seguimiento
               de Equipos, Actividades y Tareas.

  IMPORTANTE:
  1. En pgAdmin, cree una base de datos llamada psicoseat_db.
  2. Seleccione esa base de datos.
  3. Abra Query Tool y ejecute este archivo completo.
  4. La aplicación debe guardar contraseñas con Argon2id o bcrypt.
     Esta base de datos no almacena contraseñas en texto plano.
*/

-- =========================================================
-- 1. ESQUEMA Y CONFIGURACIÓN
-- =========================================================
CREATE SCHEMA IF NOT EXISTS psicoseat;
SET search_path TO psicoseat, public;

-- =========================================================
-- 2. SEGURIDAD: ROLES, USUARIOS Y PERMISOS
-- =========================================================
CREATE TABLE roles (
    id_rol BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(60) NOT NULL UNIQUE,
    descripcion TEXT,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_roles_nombre CHECK (
        nombre IN ('Administrador', 'Profesional psicosocial',
                   'Coordinador')
    )
);

CREATE TABLE permisos (
    id_permiso BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo VARCHAR(100) NOT NULL UNIQUE,
    nombre VARCHAR(150) NOT NULL,
    modulo VARCHAR(30) NOT NULL,
    descripcion TEXT,
    CONSTRAINT ck_permisos_modulo
        CHECK (modulo IN ('TRANSVERSAL', 'PSICOSOCIAL', 'MESAS_SECTORIALES'))
);

CREATE TABLE rol_permiso (
    id_rol BIGINT NOT NULL REFERENCES roles(id_rol),
    id_permiso BIGINT NOT NULL REFERENCES permisos(id_permiso),
    PRIMARY KEY (id_rol, id_permiso)
);

CREATE TABLE usuarios (
    id_usuario BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_rol BIGINT NOT NULL REFERENCES roles(id_rol),
    nombres VARCHAR(100) NOT NULL,
    apellidos VARCHAR(100) NOT NULL,
    tipo_documento VARCHAR(20),
    numero_documento VARCHAR(30) UNIQUE,
    correo VARCHAR(150) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    ultimo_acceso TIMESTAMPTZ,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_usuarios_rol ON usuarios(id_rol);
CREATE INDEX idx_usuarios_activos ON usuarios(activo);

-- =========================================================
-- 3. MÓDULO A: ATENCIONES PSICOSOCIALES
-- =========================================================
CREATE TABLE coordinaciones (
    id_coordinacion BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL UNIQUE,
    descripcion TEXT,
    activa BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE aprendices (
    id_aprendiz BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    tipo_documento VARCHAR(20) NOT NULL,
    numero_documento VARCHAR(30) NOT NULL UNIQUE,
    nombres VARCHAR(100) NOT NULL,
    apellidos VARCHAR(100) NOT NULL,
    correo VARCHAR(150),
    telefono VARCHAR(30),
    ficha VARCHAR(30),
    programa_formacion VARCHAR(150),
    estado VARCHAR(20) NOT NULL DEFAULT 'Activo',
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_aprendiz_estado
        CHECK (estado IN ('Activo', 'Inactivo', 'Retirado'))
);

CREATE INDEX idx_aprendices_nombre
    ON aprendices (apellidos, nombres);

CREATE TABLE atenciones_psicosociales (
    id_atencion BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_aprendiz BIGINT NOT NULL REFERENCES aprendices(id_aprendiz),
    id_profesional BIGINT NOT NULL REFERENCES usuarios(id_usuario),
    id_coordinacion BIGINT REFERENCES coordinaciones(id_coordinacion),
    fecha_atencion DATE NOT NULL,
    motivo_consulta TEXT NOT NULL,
    observaciones TEXT NOT NULL,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_atencion_fecha CHECK (fecha_atencion <= CURRENT_DATE)
);

CREATE INDEX idx_atenciones_aprendiz_fecha
    ON atenciones_psicosociales(id_aprendiz, fecha_atencion);

CREATE INDEX idx_atenciones_profesional_fecha
    ON atenciones_psicosociales(id_profesional, fecha_atencion);

CREATE INDEX idx_atenciones_coordinacion_fecha
    ON atenciones_psicosociales(id_coordinacion, fecha_atencion);

CREATE TABLE seguimientos_psicosociales (
    id_seguimiento BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_atencion BIGINT NOT NULL
        REFERENCES atenciones_psicosociales(id_atencion),
    id_profesional BIGINT NOT NULL REFERENCES usuarios(id_usuario),
    fecha_seguimiento TIMESTAMPTZ NOT NULL,
    observaciones TEXT NOT NULL,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX idx_seguimientos_atencion_fecha
    ON seguimientos_psicosociales(id_atencion, fecha_seguimiento);

-- Impide que se registre un seguimiento anterior a la atención inicial.
CREATE OR REPLACE FUNCTION validar_fecha_seguimiento()
RETURNS TRIGGER AS $$
DECLARE
    fecha_inicial DATE;
BEGIN
    SELECT fecha_atencion
      INTO fecha_inicial
      FROM atenciones_psicosociales
     WHERE id_atencion = NEW.id_atencion;

    IF fecha_inicial IS NULL THEN
        RAISE EXCEPTION 'La atención inicial indicada no existe.';
    END IF;

    IF NEW.fecha_seguimiento::DATE < fecha_inicial THEN
        RAISE EXCEPTION
            'La fecha del seguimiento no puede ser anterior a la atención inicial.';
    END IF;

    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_validar_fecha_seguimiento
BEFORE INSERT OR UPDATE ON seguimientos_psicosociales
FOR EACH ROW EXECUTE FUNCTION validar_fecha_seguimiento();

-- Los seguimientos conservan su historial: no se editan ni eliminan.
CREATE OR REPLACE FUNCTION impedir_cambios_seguimiento()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION
        'El historial de seguimientos es inmutable: no se permite UPDATE ni DELETE.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_seguimiento_inmutable
BEFORE UPDATE OR DELETE ON seguimientos_psicosociales
FOR EACH ROW EXECUTE FUNCTION impedir_cambios_seguimiento();

-- =========================================================
-- 4. MÓDULO B: MESAS SECTORIALES Y ORGANIZACIONES
-- =========================================================
CREATE TABLE mesas_sectoriales (
    id_mesa BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL UNIQUE,
    descripcion TEXT,
    activa BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE tipos_entidad (
    id_tipo_entidad BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(100) NOT NULL UNIQUE,
    descripcion TEXT
);

CREATE TABLE organizaciones (
    id_organizacion BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(200) NOT NULL,
    id_tipo_entidad BIGINT REFERENCES tipos_entidad(id_tipo_entidad),
    pais VARCHAR(100) NOT NULL,
    ambito VARCHAR(20),
    id_mesa BIGINT REFERENCES mesas_sectoriales(id_mesa),
    pertinencia TEXT,
    estado_vinculacion VARCHAR(30) NOT NULL DEFAULT 'Identificada',
    creado_por BIGINT NOT NULL REFERENCES usuarios(id_usuario),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_organizacion_ambito
        CHECK (ambito IS NULL OR ambito IN ('Nacional', 'Internacional')),
    CONSTRAINT ck_organizacion_estado
        CHECK (estado_vinculacion IN
          ('Identificada', 'Contactada', 'Con respuesta',
           'Pendiente de respuesta', 'Vinculada'))
);

-- Evita duplicados exactos por nombre y país, ignorando mayúsculas y espacios.
CREATE UNIQUE INDEX uq_organizacion_nombre_pais
    ON organizaciones (LOWER(BTRIM(nombre)), LOWER(BTRIM(pais)));

CREATE INDEX idx_organizaciones_mesa ON organizaciones(id_mesa);
CREATE INDEX idx_organizaciones_estado ON organizaciones(estado_vinculacion);
CREATE INDEX idx_organizaciones_tipo ON organizaciones(id_tipo_entidad);

CREATE TABLE contactos_organizacion (
    id_contacto BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_organizacion BIGINT NOT NULL
        REFERENCES organizaciones(id_organizacion) ON DELETE CASCADE,
    nombre_contacto VARCHAR(150),
    cargo VARCHAR(120),
    medio_contacto VARCHAR(30) NOT NULL,
    dato_contacto VARCHAR(200) NOT NULL,
    principal BOOLEAN NOT NULL DEFAULT FALSE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_contacto_medio CHECK (
        medio_contacto IN ('Correo', 'Teléfono', 'Celular',
                           'Sitio web', 'Otro')
    )
);

CREATE INDEX idx_contactos_organizacion
    ON contactos_organizacion(id_organizacion);

-- =========================================================
-- 5. COMUNICACIONES DE ACERCAMIENTO
-- =========================================================
CREATE TABLE comunicaciones (
    id_comunicacion BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_organizacion BIGINT NOT NULL
        REFERENCES organizaciones(id_organizacion),
    creado_por BIGINT NOT NULL REFERENCES usuarios(id_usuario),
    asunto VARCHAR(200),
    contenido_borrador TEXT NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'Borrador',
    fecha_contacto DATE,
    canal_contacto VARCHAR(50),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_comunicacion_estado
        CHECK (estado IN ('Borrador', 'Realizado', 'Cancelado')),
    CONSTRAINT ck_comunicacion_realizada CHECK (
        estado <> 'Realizado'
        OR (fecha_contacto IS NOT NULL AND canal_contacto IS NOT NULL)
    )
);

CREATE INDEX idx_comunicaciones_organizacion
    ON comunicaciones(id_organizacion);

-- =========================================================
-- 6. GESTIONES E HISTORIAL DE VINCULACIÓN
-- =========================================================
CREATE TABLE gestiones_vinculacion (
    id_gestion BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_organizacion BIGINT NOT NULL
        REFERENCES organizaciones(id_organizacion),
    id_responsable BIGINT NOT NULL REFERENCES usuarios(id_usuario),
    fecha_gestion TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    tipo_gestion VARCHAR(100) NOT NULL,
    observacion TEXT NOT NULL,
    estado_resultante VARCHAR(30) NOT NULL,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_gestion_estado CHECK (
        estado_resultante IN
          ('Identificada', 'Contactada', 'Con respuesta',
           'Pendiente de respuesta', 'Vinculada')
    )
);

CREATE INDEX idx_gestiones_organizacion_fecha
    ON gestiones_vinculacion(id_organizacion, fecha_gestion);

-- Actualiza el estado actual de la organización al registrar una gestión.
CREATE OR REPLACE FUNCTION actualizar_estado_organizacion()
RETURNS TRIGGER AS $$
BEGIN
    UPDATE organizaciones
       SET estado_vinculacion = NEW.estado_resultante,
           actualizado_en = CURRENT_TIMESTAMP
     WHERE id_organizacion = NEW.id_organizacion;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_actualizar_estado_organizacion
AFTER INSERT ON gestiones_vinculacion
FOR EACH ROW EXECUTE FUNCTION actualizar_estado_organizacion();

-- =========================================================
-- 7. AGENDA DE PRÓXIMOS CONTACTOS
-- =========================================================
CREATE TABLE tareas_seguimiento (
    id_tarea BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_organizacion BIGINT NOT NULL
        REFERENCES organizaciones(id_organizacion),
    id_responsable BIGINT NOT NULL REFERENCES usuarios(id_usuario),
    fecha_programada DATE NOT NULL,
    descripcion TEXT,
    estado VARCHAR(20) NOT NULL DEFAULT 'Pendiente',
    fecha_cierre DATE,
    resultado TEXT,
    creado_por BIGINT NOT NULL REFERENCES usuarios(id_usuario),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_tarea_estado
        CHECK (estado IN ('Pendiente', 'Realizada', 'Cancelada')),
    CONSTRAINT ck_tarea_cierre CHECK (
        estado <> 'Realizada'
        OR (fecha_cierre IS NOT NULL AND resultado IS NOT NULL
            AND BTRIM(resultado) <> '')
    )
);

CREATE INDEX idx_tareas_fecha_estado
    ON tareas_seguimiento(fecha_programada, estado);

CREATE INDEX idx_tareas_responsable
    ON tareas_seguimiento(id_responsable, estado);

-- =========================================================
-- 8. AUDITORÍA DEL SISTEMA
-- =========================================================
CREATE TABLE auditoria (
    id_auditoria BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_usuario BIGINT REFERENCES usuarios(id_usuario),
    rol_en_evento VARCHAR(60),
    fecha_hora TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    accion VARCHAR(100) NOT NULL,
    entidad VARCHAR(100) NOT NULL,
    id_registro BIGINT,
    resultado VARCHAR(30) NOT NULL,
    detalle TEXT,
    direccion_ip INET,
    CONSTRAINT ck_auditoria_resultado
        CHECK (resultado IN ('Exitoso', 'Denegado', 'Error'))
);

CREATE INDEX idx_auditoria_fecha ON auditoria(fecha_hora);
CREATE INDEX idx_auditoria_usuario_fecha
    ON auditoria(id_usuario, fecha_hora);
CREATE INDEX idx_auditoria_evento ON auditoria(entidad, accion);

-- La bitácora es de solo inserción: no permite modificar ni borrar eventos.
CREATE OR REPLACE FUNCTION impedir_cambios_auditoria()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION
        'La bitácora de auditoría es inmutable: no se permite UPDATE ni DELETE.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_auditoria_inmutable
BEFORE UPDATE OR DELETE ON auditoria
FOR EACH ROW EXECUTE FUNCTION impedir_cambios_auditoria();

-- =========================================================
-- 9. VISTAS PARA CONSULTAS E INDICADORES
-- =========================================================
CREATE OR REPLACE VIEW vw_historial_psicosocial AS
SELECT
    ap.id_aprendiz,
    ap.tipo_documento,
    ap.numero_documento,
    ap.nombres,
    ap.apellidos,
    at.id_atencion,
    at.fecha_atencion,
    at.motivo_consulta,
    at.observaciones AS observaciones_atencion,
    at.id_profesional,
    s.id_seguimiento,
    s.fecha_seguimiento,
    s.observaciones AS observaciones_seguimiento
FROM aprendices ap
JOIN atenciones_psicosociales at
  ON at.id_aprendiz = ap.id_aprendiz
LEFT JOIN seguimientos_psicosociales s
  ON s.id_atencion = at.id_atencion;

CREATE OR REPLACE VIEW vw_indicadores_atenciones AS
SELECT
    COUNT(*) AS total_atenciones,
    id_profesional,
    id_coordinacion,
    DATE_TRUNC('month', fecha_atencion)::DATE AS periodo
FROM atenciones_psicosociales
GROUP BY id_profesional, id_coordinacion,
         DATE_TRUNC('month', fecha_atencion)::DATE;

CREATE OR REPLACE VIEW vw_indicadores_vinculacion AS
SELECT
    o.id_mesa,
    o.estado_vinculacion,
    COUNT(*) AS total_organizaciones
FROM organizaciones o
GROUP BY o.id_mesa, o.estado_vinculacion;

CREATE OR REPLACE VIEW vw_tareas_vencidas AS
SELECT
    t.id_tarea,
    t.id_organizacion,
    o.nombre AS organizacion,
    t.id_responsable,
    t.fecha_programada,
    t.descripcion
FROM tareas_seguimiento t
JOIN organizaciones o ON o.id_organizacion = t.id_organizacion
WHERE t.estado = 'Pendiente'
  AND t.fecha_programada < CURRENT_DATE;

-- =========================================================
-- 10. DATOS INICIALES: ROLES Y PERMISOS
-- =========================================================
INSERT INTO roles (nombre, descripcion) VALUES
('Administrador', 'Administra usuarios, permisos, auditoría, categorización y gestión del módulo de Mesas Sectoriales.'),
('Profesional psicosocial', 'Registra atenciones y seguimientos y consulta antecedentes autorizados.'),
('Coordinador', 'Consulta indicadores de los módulos autorizados.')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO permisos (codigo, nombre, modulo, descripcion) VALUES
('USUARIOS_GESTIONAR', 'Gestionar usuarios y roles', 'TRANSVERSAL', 'Crear, editar y desactivar usuarios.'),
('AUDITORIA_CONSULTAR', 'Consultar auditoría', 'TRANSVERSAL', 'Consultar la bitácora de eventos.'),
('PSICO_ATENCION_CREAR', 'Registrar atención inicial', 'PSICOSOCIAL', 'Crear atenciones psicosociales.'),
('PSICO_ANTECEDENTES_CONSULTAR', 'Consultar antecedentes', 'PSICOSOCIAL', 'Buscar aprendices y consultar historial.'),
('PSICO_SEGUIMIENTO_CREAR', 'Registrar seguimiento', 'PSICOSOCIAL', 'Registrar sesiones de seguimiento.'),
('PSICO_INDICADORES_CONSULTAR', 'Consultar indicadores psicosociales', 'PSICOSOCIAL', 'Consultar estadísticas de atenciones.'),
('MESA_ORGANIZACION_GESTIONAR', 'Gestionar organizaciones', 'MESAS_SECTORIALES', 'Registrar organizaciones y contactos.'),
('MESA_CATEGORIZAR', 'Categorizar organizaciones', 'MESAS_SECTORIALES', 'Clasificar organizaciones por ámbito, mesa, pertinencia y filtrar prospectos.'),
('MESA_COMUNICACION_GESTIONAR', 'Gestionar comunicaciones', 'MESAS_SECTORIALES', 'Crear borradores y registrar contactos realizados.'),
('MESA_GESTION_REGISTRAR', 'Registrar gestiones', 'MESAS_SECTORIALES', 'Registrar historial y estado de vinculación.'),
('MESA_TAREAS_GESTIONAR', 'Gestionar próximos contactos', 'MESAS_SECTORIALES', 'Programar y cerrar tareas de seguimiento.'),
('MESA_INDICADORES_CONSULTAR', 'Consultar indicadores sectoriales', 'MESAS_SECTORIALES', 'Consultar y exportar indicadores.')
ON CONFLICT (codigo) DO NOTHING;

-- Administrador: todos los permisos (incluye categorización y gestión de Mesas Sectoriales).
INSERT INTO rol_permiso (id_rol, id_permiso)
SELECT r.id_rol, p.id_permiso
FROM roles r CROSS JOIN permisos p
WHERE r.nombre = 'Administrador'
ON CONFLICT DO NOTHING;

-- Profesional psicosocial: funciones del Módulo A.
INSERT INTO rol_permiso (id_rol, id_permiso)
SELECT r.id_rol, p.id_permiso
FROM roles r CROSS JOIN permisos p
WHERE r.nombre = 'Profesional psicosocial'
  AND p.codigo IN (
    'PSICO_ATENCION_CREAR',
    'PSICO_ANTECEDENTES_CONSULTAR',
    'PSICO_SEGUIMIENTO_CREAR'
  )
ON CONFLICT DO NOTHING;

-- Coordinador: indicadores de ambos módulos.
INSERT INTO rol_permiso (id_rol, id_permiso)
SELECT r.id_rol, p.id_permiso
FROM roles r CROSS JOIN permisos p
WHERE r.nombre = 'Coordinador'
  AND p.codigo IN (
    'PSICO_INDICADORES_CONSULTAR',
    'MESA_INDICADORES_CONSULTAR'
  )
ON CONFLICT DO NOTHING;

-- NOTA DE SEGURIDAD:
-- Los permisos definidos aquí son datos de referencia. La aplicación/API
-- debe comprobarlos en el servidor en cada operación. No basta con ocultar
-- botones en la interfaz.
