from fastapi import HTTPException
from sqlalchemy import or_, select

from app.models import Cita, Profesional, Servicio
from app.seguridad import hashear_clave


def preparar_usuario(db, datos, existente):
    clave = datos.pop("clave")
    if clave:
        datos["clave_hash"] = hashear_clave(clave)
    elif existente is None:
        raise HTTPException(422, "La clave es obligatoria")
    return datos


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
