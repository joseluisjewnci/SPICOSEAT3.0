/*
  BASE DE DATOS: PSICOSEAT
  Motor: PostgreSQL 14+
  Descripción: Sistema de Consolidado y Seguimiento de Atenciones Psicosociales (RETO C).
  Cobertura: HU-01 a HU-05, Requisitos Funcionales RF-001 a RF-013,
             Casos de Uso CU-001 a CU-007 y Pruebas de Aceptación PA-01 a PA-06.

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
-- 2. SEGURIDAD: ROLES, USUARIOS Y PERMISOS (HU-05 / RF-009, RF-010)
-- =========================================================
CREATE TABLE roles (
    id_rol BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(60) NOT NULL UNIQUE,
    descripcion TEXT,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_roles_nombre CHECK (
        nombre IN ('Administrador', 'Profesional psicosocial', 'Coordinador')
    )
);

CREATE TABLE permisos (
    id_permiso BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    codigo VARCHAR(100) NOT NULL UNIQUE,
    nombre VARCHAR(150) NOT NULL,
    modulo VARCHAR(30) NOT NULL,
    descripcion TEXT,
    CONSTRAINT ck_permisos_modulo
        CHECK (modulo IN ('TRANSVERSAL', 'PSICOSOCIAL'))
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
-- 3. PADRÓN DE APRENDICES Y ATENCIONES PSICOSOCIALES (HU-01 A HU-05)
-- =========================================================
CREATE TABLE coordinaciones (
    id_coordinacion BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL UNIQUE,
    descripcion TEXT,
    activa BOOLEAN NOT NULL DEFAULT TRUE
);

-- Gestionado por el Administrador (HU-05 / RF-013 / CU-007)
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
    creado_por BIGINT REFERENCES usuarios(id_usuario),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actualizado_en TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT ck_aprendiz_estado
        CHECK (estado IN ('Activo', 'Inactivo', 'Retirado'))
);

CREATE INDEX idx_aprendices_nombre
    ON aprendices (apellidos, nombres);

CREATE INDEX idx_aprendices_ficha
    ON aprendices (ficha);

-- Atenciones iniciales registradas por Profesional psicosocial (HU-01 / RF-001, RF-002 / CU-001)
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

-- Sesiones posteriores de seguimiento (HU-03 / RF-005, RF-006 / CU-003)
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

-- Impide que se registre un seguimiento anterior a la atención inicial (RN-05 / PA-03).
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

-- Los seguimientos conservan su historial cronológico y autoría: no se editan ni eliminan (RF-006 / RNF-007).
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
-- 4. AUDITORÍA DEL SISTEMA (HU-05 / RF-011, RF-012 / CU-006 / RNF-005)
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
-- 5. VISTAS PARA ANTECEDENTES E INDICADORES (HU-02, HU-04 / PA-02, PA-04, PA-06)
-- =========================================================
CREATE OR REPLACE VIEW vw_historial_psicosocial AS
SELECT
    ap.id_aprendiz,
    ap.tipo_documento,
    ap.numero_documento,
    ap.nombres,
    ap.apellidos,
    ap.ficha,
    ap.programa_formacion,
    ap.estado AS estado_aprendiz,
    at.id_atencion,
    at.fecha_atencion,
    at.motivo_consulta,
    at.observaciones AS observaciones_atencion,
    at.id_profesional AS id_profesional_atencion,
    u_at.nombres || ' ' || u_at.apellidos AS profesional_atencion,
    s.id_seguimiento,
    s.fecha_seguimiento,
    s.observaciones AS observaciones_seguimiento,
    s.id_profesional AS id_profesional_seguimiento,
    u_seg.nombres || ' ' || u_seg.apellidos AS profesional_seguimiento
FROM aprendices ap
JOIN atenciones_psicosociales at
  ON at.id_aprendiz = ap.id_aprendiz
JOIN usuarios u_at
  ON u_at.id_usuario = at.id_profesional
LEFT JOIN seguimientos_psicosociales s
  ON s.id_atencion = at.id_atencion
LEFT JOIN usuarios u_seg
  ON u_seg.id_usuario = s.id_profesional;

CREATE OR REPLACE VIEW vw_indicadores_atenciones AS
SELECT
    COUNT(*) AS total_atenciones,
    id_profesional,
    id_coordinacion,
    DATE_TRUNC('month', fecha_atencion)::DATE AS periodo
FROM atenciones_psicosociales
GROUP BY id_profesional, id_coordinacion,
         DATE_TRUNC('month', fecha_atencion)::DATE;

-- =========================================================
-- 6. DATOS INICIALES: ROLES Y PERMISOS (RF-009, RF-010, RF-013)
-- =========================================================
INSERT INTO roles (nombre, descripcion) VALUES
('Administrador', 'Gestiona perfiles, padrón de aprendices, roles diferenciados, restricciones de acceso y auditoría.'),
('Profesional psicosocial', 'Registra atenciones iniciales, consulta antecedentes y documenta seguimientos cronológicos.'),
('Coordinador', 'Visualiza indicadores estadísticos de atenciones por profesional, coordinación y período.')
ON CONFLICT (nombre) DO NOTHING;

INSERT INTO permisos (codigo, nombre, modulo, descripcion) VALUES
('USUARIOS_GESTIONAR', 'Gestionar usuarios y roles', 'TRANSVERSAL', 'Crear, editar y desactivar perfiles de usuario (RF-009).'),
('APRENDICES_GESTIONAR', 'Gestionar padrón de aprendices', 'TRANSVERSAL', 'Registrar y actualizar aprendices en el padrón institucional (RF-013).'),
('AUDITORIA_CONSULTAR', 'Consultar auditoría', 'TRANSVERSAL', 'Consultar la bitácora inmutable de eventos (RF-012).'),
('PSICO_ATENCION_CREAR', 'Registrar atención inicial', 'PSICOSOCIAL', 'Registrar atenciones psicosociales iniciales (RF-001, RF-002).'),
('PSICO_ANTECEDENTES_CONSULTAR', 'Consultar antecedentes', 'PSICOSOCIAL', 'Buscar aprendices y visualizar historial consolidado (RF-003, RF-004).'),
('PSICO_SEGUIMIENTO_CREAR', 'Registrar seguimiento', 'PSICOSOCIAL', 'Documentar sesiones posteriores en orden cronológico (RF-005, RF-006).'),
('PSICO_INDICADORES_CONSULTAR', 'Consultar indicadores psicosociales', 'PSICOSOCIAL', 'Visualizar estadísticas por profesional, coordinación y período (RF-007, RF-008).')
ON CONFLICT (codigo) DO NOTHING;

-- Administrador: gestión de usuarios, padrón de aprendices y auditoría (sin acceso a datos clínicos).
INSERT INTO rol_permiso (id_rol, id_permiso)
SELECT r.id_rol, p.id_permiso
FROM roles r CROSS JOIN permisos p
WHERE r.nombre = 'Administrador'
  AND p.codigo IN (
    'USUARIOS_GESTIONAR',
    'APRENDICES_GESTIONAR',
    'AUDITORIA_CONSULTAR'
  )
ON CONFLICT DO NOTHING;

-- Profesional psicosocial: registro de atenciones, consulta de antecedentes y seguimientos.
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

-- Coordinador: indicadores estadísticos agregados.
INSERT INTO rol_permiso (id_rol, id_permiso)
SELECT r.id_rol, p.id_permiso
FROM roles r CROSS JOIN permisos p
WHERE r.nombre = 'Coordinador'
  AND p.codigo = 'PSICO_INDICADORES_CONSULTAR'
ON CONFLICT DO NOTHING;

-- =========================================================
-- 7. CONSULTAS DE COMPROBACIÓN
-- =========================================================
-- Ejecutar para comprobar que las tablas fueron creadas:
-- SELECT table_name
-- FROM information_schema.tables
-- WHERE table_schema = 'psicoseat'
-- ORDER BY table_name;

-- Consultar roles:
-- SELECT * FROM psicoseat.roles ORDER BY id_rol;

-- Consultar permisos por rol:
-- SELECT r.nombre AS rol, p.codigo, p.nombre AS permiso
-- FROM psicoseat.rol_permiso rp
-- JOIN psicoseat.roles r ON r.id_rol = rp.id_rol
-- JOIN psicoseat.permisos p ON p.id_permiso = rp.id_permiso
-- ORDER BY r.nombre, p.codigo;

-- NOTA DE SEGURIDAD:
-- Los permisos definidos aquí son datos de referencia. La aplicación/API
-- debe comprobarlos en el servidor en cada operación (RF-010 / RNF-002).
-- El Administrador y el Coordinador tienen bloqueado el acceso a
-- atenciones_psicosociales y seguimientos_psicosociales (RNF-001).