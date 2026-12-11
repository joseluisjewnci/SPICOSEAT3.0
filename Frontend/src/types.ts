export type RolNombre = 'Administrador' | 'Profesional psicosocial' | 'Coordinador';

export interface Usuario {
  id: number;
  nombres: string;
  apellidos: string;
  documento: string;
  correo: string;
  rol: RolNombre;
  permisos: string[];
}

export interface UsuarioRow {
  id: number;
  nombres: string;
  apellidos: string;
  tipo_documento: string;
  documento: string;
  correo: string;
  activo: boolean;
  ultimo_acceso: string | null;
  creado_en: string;
  id_rol: number;
  rol: RolNombre;
}

export interface Rol {
  id_rol: number;
  nombre: RolNombre;
  descripcion: string | null;
  activo: boolean;
  permisos: { codigo: string; nombre: string; modulo: string; descripcion: string | null }[];
}

export interface Coordinacion {
  id_coordinacion: number;
  nombre: string;
  descripcion?: string | null;
  activa?: boolean;
}

export interface Aprendiz {
  id_aprendiz: number;
  tipo_documento: string;
  numero_documento: string;
  nombres: string;
  apellidos: string;
  correo: string | null;
  telefono: string | null;
  ficha: string | null;
  programa_formacion: string | null;
  estado: 'Activo' | 'Inactivo' | 'Retirado';
  total_atenciones?: number;
  ultima_atencion?: string | null;
}

export interface Seguimiento {
  id_seguimiento: number;
  id_atencion: number;
  fecha_seguimiento: string;
  observaciones: string;
  profesional: string;
}

export interface Atencion {
  id_atencion: number;
  fecha_atencion: string;
  motivo_consulta: string;
  observaciones: string;
  creado_en: string;
  id_profesional: number;
  profesional: string;
  coordinacion: string | null;
  seguimientos: Seguimiento[];
}

export interface Historial {
  aprendiz: Aprendiz;
  atenciones: Atencion[];
}

export interface Indicadores {
  total: number;
  profesionales: number;
  coordinaciones: number;
  porPeriodo: { periodo: string; total: number }[];
  porProfesional: { nombre: string; total: number }[];
  porCoordinacion: { nombre: string; total: number }[];
  filtros: { profesionales: { id: number; nombre: string }[]; coordinaciones: { id: number; nombre: string }[] };
}

export interface AuditoriaFila {
  id: number;
  fecha_hora: string;
  accion: string;
  entidad: string;
  id_registro: number | null;
  resultado: 'Exitoso' | 'Denegado' | 'Error';
  detalle: string | null;
  direccion_ip: string | null;
  rol: string | null;
  usuario: string | null;
}

export interface AuditoriaResp {
  total: number;
  pagina: number;
  porPagina: number;
  filas: AuditoriaFila[];
}
