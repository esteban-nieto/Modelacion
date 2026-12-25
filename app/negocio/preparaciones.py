from fastapi import HTTPException
from sqlalchemy import func, or_, select

from app.models import Cita, Profesional, Rol, Servicio, Usuario
from app.seguridad import hashear_clave


def administradores_activos(db):
    consulta = (
        select(func.count(Usuario.id))
        .join(Rol, Rol.id == Usuario.rol_id)
        .where(Rol.nombre == "administrador", Usuario.eliminado.is_(False))
    )
    return db.scalar(consulta)


def es_ultimo_administrador(db, usuario):
    return usuario.rol.nombre == "administrador" and administradores_activos(db) <= 1


def preparar_usuario(db, datos, existente):
    clave = datos.pop("clave")
    if clave:
        datos["clave_hash"] = hashear_clave(clave)
    elif existente is None:
        raise HTTPException(422, "La clave es obligatoria")
    if existente is not None and es_ultimo_administrador(db, existente):
        nuevo_rol = db.get(Rol, datos["rol_id"])
        if nuevo_rol is None or nuevo_rol.nombre != "administrador":
            raise HTTPException(409, "Debe quedar al menos un administrador activo")
    return datos


def antes_de_eliminar_usuario(db, registro, usuario):
    if registro.id == usuario.id:
        raise HTTPException(409, "No puede eliminar su propio usuario")
    if es_ultimo_administrador(db, registro):
        raise HTTPException(409, "Debe quedar al menos un administrador activo")


def preparar_profesional(db, datos, existente):
    ids = set(datos.pop("servicios_ids"))
    servicios = db.scalars(select(Servicio).where(Servicio.id.in_(ids), Servicio.eliminado.is_(False))).all()
    if len(servicios) != len(ids):
        raise HTTPException(422, "Alguno de los servicios indicados no existe")
    datos["servicios"] = servicios
    return datos


def cruce_de_atencion(db, datos, existente):
    inicio, fin = datos.get("inicio_atencion"), datos.get("fin_atencion")
    if not (inicio and fin):
        return None
    consulta = select(Cita).where(
        Cita.eliminado.is_(False),
        Cita.estado == "atendida",
        Cita.inicio_atencion < fin,
        Cita.fin_atencion > inicio,
        or_(Cita.profesional_id == datos["profesional_id"], Cita.paciente_id == datos["paciente_id"]),
    )
    if existente is not None:
        consulta = consulta.where(Cita.id != existente.id)
    return db.scalars(consulta.limit(1)).first()


def preparar_cita(db, datos, existente):
    profesional = db.get(Profesional, datos["profesional_id"])
    if profesional is None or profesional.eliminado:
        raise HTTPException(422, "El profesional indicado no existe")
    if profesional.sede_id != datos["sede_id"]:
        raise HTTPException(422, "El profesional no pertenece a la sede indicada")
    if datos["servicio_id"] not in {s.id for s in profesional.servicios}:
        raise HTTPException(422, "El profesional no presta el servicio indicado")
    cruce = cruce_de_atencion(db, datos, existente)
    if cruce is not None:
        quien = "El profesional" if cruce.profesional_id == datos["profesional_id"] else "El paciente"
        raise HTTPException(409, f"{quien} ya tiene la cita {cruce.id} en ese horario de atención")
    return datos
