from datetime import datetime, timedelta, timezone
from typing import Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

T = TypeVar("T")

# Colombia no tiene horario de verano; las fechas se guardan como hora local sin zona.
ZONA_LOCAL = timezone(timedelta(hours=-5))


def a_hora_local(valor):
    if valor is not None and valor.tzinfo is not None:
        return valor.astimezone(ZONA_LOCAL).replace(tzinfo=None)
    return valor


class Pagina(BaseModel, Generic[T]):
    total: int
    pagina: int
    tamano: int
    paginas: int
    items: list[T]


class Salida(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int


class RolSalida(Salida):
    nombre: str


class UsuarioEntrada(BaseModel):
    nombre: str = Field(min_length=3, max_length=100)
    correo: EmailStr
    clave: str | None = Field(None, max_length=128)
    rol_id: int = Field(gt=0)

    @field_validator("correo")
    @classmethod
    def correo_en_minusculas(cls, valor):
        return valor.lower()

    @field_validator("clave")
    @classmethod
    def clave_segura(cls, valor):
        if valor is None:
            return valor
        if len(valor) < 8 or not any(c.isalpha() for c in valor) or not any(c.isdigit() for c in valor):
            raise ValueError("La clave debe tener al menos 8 caracteres, con letras y números")
        return valor


class UsuarioSalida(Salida):
    nombre: str
    correo: str
    rol: RolSalida


class SedeEntrada(BaseModel):
    nombre: str = Field(min_length=3, max_length=100)
    vereda: str = Field(min_length=3, max_length=100)


class SedeSalida(SedeEntrada, Salida):
    pass


class ServicioEntrada(BaseModel):
    nombre: str = Field(min_length=3, max_length=100)
    duracion_media_min: int = Field(ge=1, le=240)


class ServicioSalida(ServicioEntrada, Salida):
    pass


class ProfesionalEntrada(BaseModel):
    nombre: str = Field(min_length=3, max_length=100)
    sede_id: int = Field(gt=0)
    servicios_ids: list[int] = Field(min_length=1)


class ProfesionalSalida(Salida):
    nombre: str
    sede_id: int
    servicios: list[ServicioSalida]


class PacienteBase(BaseModel):
    documento: str = Field(pattern=r"^\d{5,15}$")
    nombre: str = Field(min_length=3, max_length=100)
    telefono: str = Field(pattern=r"^\d{7,15}$")
    fecha_nacimiento: datetime


class PacienteEntrada(PacienteBase):
    @field_validator("fecha_nacimiento")
    @classmethod
    def nacimiento_pasado(cls, valor):
        valor = a_hora_local(valor)
        if valor > datetime.now():
            raise ValueError("La fecha de nacimiento no puede estar en el futuro")
        return valor


class PacienteSalida(PacienteBase, Salida):
    pass


class CitaBase(BaseModel):
    paciente_id: int = Field(gt=0)
    profesional_id: int = Field(gt=0)
    servicio_id: int = Field(gt=0)
    sede_id: int = Field(gt=0)
    llegada: datetime
    inicio_atencion: datetime | None = None
    fin_atencion: datetime | None = None
    estado: Literal["programada", "atendida", "cancelada", "no_asistio"] = "programada"
    prioridad: Literal["normal", "prioritaria"] = "normal"


# Las reglas solo se aplican a lo que entra; la salida no debe fallar por registros antiguos.
class CitaEntrada(CitaBase):
    @field_validator("llegada", "inicio_atencion", "fin_atencion")
    @classmethod
    def sin_zona_horaria(cls, valor):
        return a_hora_local(valor)

    @model_validator(mode="after")
    def tiempos_coherentes(self):
        if self.estado in ("cancelada", "no_asistio") and (self.inicio_atencion or self.fin_atencion):
            raise ValueError("Una cita cancelada o sin asistencia no puede tener tiempos de atención")
        if self.estado == "programada" and self.fin_atencion:
            raise ValueError("Si la atención ya terminó, la cita debe quedar como atendida")
        if self.inicio_atencion and self.inicio_atencion < self.llegada:
            raise ValueError("El inicio de atención no puede ser anterior a la llegada")
        if self.fin_atencion and (not self.inicio_atencion or self.fin_atencion < self.inicio_atencion):
            raise ValueError("El fin de atención debe ser posterior al inicio")
        if self.estado == "atendida" and not self.fin_atencion:
            raise ValueError("Una cita atendida requiere inicio y fin de atención")
        return self


class CitaSalida(CitaBase, Salida):
    pass


class AuditoriaSalida(Salida):
    usuario_id: int | None
    entidad: str
    registro_id: int
    accion: str
    detalle: str
    fecha: datetime


class LoginEntrada(BaseModel):
    correo: EmailStr
    clave: str = Field(min_length=1, max_length=128)

    @field_validator("correo")
    @classmethod
    def correo_en_minusculas(cls, valor):
        return valor.lower()


class LoginSalida(BaseModel):
    token: str
    nombre: str
    rol: str
