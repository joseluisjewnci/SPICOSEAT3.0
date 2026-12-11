from datetime import date, datetime
from typing import Optional, Literal
from pydantic import BaseModel, EmailStr, Field, field_validator

TipoDocumento = Literal['CC', 'CE', 'Pasaporte', 'TI', 'PPT', 'RC', 'PEP']
TipoDocumentoUsuario = Literal['CC', 'CE', 'Pasaporte', 'TI', 'PPT']
EstadoAprendiz = Literal['Activo', 'Inactivo', 'Retirado']

def _trim(v):
    if isinstance(v, str):
        v = v.strip()
        return v or None
    return v

class LoginIn(BaseModel):
    documento: str = Field(min_length=1, max_length=30)
    password: str = Field(min_length=1, max_length=200)

class BootstrapIn(BaseModel):
    nombres: str = Field(min_length=1, max_length=100)
    apellidos: str = Field(min_length=1, max_length=100)
    tipoDocumento: TipoDocumentoUsuario
    numeroDocumento: str = Field(min_length=1, max_length=30)
    correo: EmailStr
    password: str = Field(min_length=8, max_length=72)

    @field_validator('nombres','apellidos','numeroDocumento', mode='before')
    @classmethod
    def strip(cls, v): return v.strip() if isinstance(v,str) else v

class UsuarioCreate(BaseModel):
    nombres: str = Field(min_length=1, max_length=100)
    apellidos: str = Field(min_length=1, max_length=100)
    tipoDocumento: TipoDocumentoUsuario
    numeroDocumento: str = Field(min_length=1, max_length=30)
    correo: EmailStr
    idRol: int = Field(gt=0)
    password: str = Field(min_length=8, max_length=72)

    @field_validator('nombres','apellidos','numeroDocumento', mode='before')
    @classmethod
    def strip(cls, v): return v.strip() if isinstance(v,str) else v

class UsuarioUpdate(BaseModel):
    nombres: Optional[str] = Field(default=None, min_length=1, max_length=100)
    apellidos: Optional[str] = Field(default=None, min_length=1, max_length=100)
    correo: Optional[EmailStr] = None
    idRol: Optional[int] = Field(default=None, gt=0)
    activo: Optional[bool] = None
    password: Optional[str] = Field(default=None, min_length=8, max_length=72)

    @field_validator('nombres','apellidos', mode='before')
    @classmethod
    def strip(cls, v): return v.strip() if isinstance(v,str) else v

class AprendizIn(BaseModel):
    tipoDocumento: TipoDocumento
    numeroDocumento: str = Field(min_length=1, max_length=30)
    nombres: str = Field(min_length=1, max_length=100)
    apellidos: str = Field(min_length=1, max_length=100)
    correo: Optional[EmailStr] = None
    telefono: Optional[str] = Field(default=None, max_length=30)
    ficha: Optional[str] = Field(default=None, max_length=30)
    programaFormacion: Optional[str] = Field(default=None, max_length=150)
    estado: EstadoAprendiz = 'Activo'

    @field_validator('numeroDocumento','nombres','apellidos','telefono','ficha','programaFormacion', mode='before')
    @classmethod
    def strip(cls, v):
        if isinstance(v,str):
            v=v.strip(); return v or None
        return v

class AprendizUpdate(BaseModel):
    tipoDocumento: Optional[TipoDocumento] = None
    numeroDocumento: Optional[str] = Field(default=None, min_length=1, max_length=30)
    nombres: Optional[str] = Field(default=None, min_length=1, max_length=100)
    apellidos: Optional[str] = Field(default=None, min_length=1, max_length=100)
    correo: Optional[EmailStr] = None
    telefono: Optional[str] = Field(default=None, max_length=30)
    ficha: Optional[str] = Field(default=None, max_length=30)
    programaFormacion: Optional[str] = Field(default=None, max_length=150)
    estado: Optional[EstadoAprendiz] = None

    @field_validator('numeroDocumento','nombres','apellidos','telefono','ficha','programaFormacion', mode='before')
    @classmethod
    def strip(cls, v):
        if isinstance(v,str):
            v=v.strip(); return v or None
        return v

class AprendizAtencion(BaseModel):
    # Para CU-001: si el aprendiz no existe se crea (requiere nombres/apellidos).
    tipoDocumento: TipoDocumento
    numeroDocumento: str = Field(min_length=1, max_length=30)
    nombres: Optional[str] = Field(default=None, max_length=100)
    apellidos: Optional[str] = Field(default=None, max_length=100)
    correo: Optional[EmailStr] = None
    telefono: Optional[str] = Field(default=None, max_length=30)
    ficha: Optional[str] = Field(default=None, max_length=30)
    programaFormacion: Optional[str] = Field(default=None, max_length=150)

    @field_validator('numeroDocumento','nombres','apellidos','telefono','ficha','programaFormacion', mode='before')
    @classmethod
    def strip(cls, v):
        if isinstance(v,str):
            v=v.strip(); return v or None
        return v

class AtencionCreate(BaseModel):
    aprendiz: AprendizAtencion
    idCoordinacion: Optional[int] = Field(default=None, gt=0)
    fechaAtencion: date
    motivoConsulta: str = Field(min_length=1, max_length=4000)
    observaciones: str = Field(min_length=1, max_length=8000)

    @field_validator('motivoConsulta','observaciones', mode='before')
    @classmethod
    def strip(cls, v): return v.strip() if isinstance(v,str) else v

class SeguimientoCreate(BaseModel):
    fechaSeguimiento: Optional[datetime] = None
    observaciones: str = Field(min_length=1, max_length=8000)

    @field_validator('observaciones', mode='before')
    @classmethod
    def strip(cls, v): return v.strip() if isinstance(v,str) else v

class CoordinacionCreate(BaseModel):
    nombre: str = Field(min_length=1, max_length=150)
    descripcion: Optional[str] = Field(default=None, max_length=500)

    @field_validator('nombre','descripcion', mode='before')
    @classmethod
    def strip(cls, v):
        if isinstance(v,str):
            v=v.strip(); return v or None
        return v
