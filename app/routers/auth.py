from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select

from app.database import obtener_db
from app.dependencias import ADMIN, requiere_roles, usuario_actual
from app.models import Rol, Usuario
from app.schemas import LoginEntrada, LoginSalida, RolSalida, UsuarioSalida
from app.seguridad import CLAVE_SENUELO, crear_token, limite_login, verificar_clave

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=LoginSalida)
def iniciar_sesion(datos: LoginEntrada, db=Depends(obtener_db)):
    clave_limite = datos.correo
    if limite_login.bloqueado(clave_limite):
        raise HTTPException(429, "Demasiados intentos fallidos. Intente de nuevo en unos minutos")
    usuario = db.scalar(select(Usuario).where(func.lower(Usuario.correo) == datos.correo, Usuario.eliminado.is_(False)))
    # Se verifica contra un hash señuelo para que el tiempo de respuesta no revele si el correo existe
    clave_valida = verificar_clave(datos.clave, usuario.clave_hash if usuario else CLAVE_SENUELO)
    if usuario is None or not clave_valida:
        limite_login.registrar_fallo(clave_limite)
        raise HTTPException(401, "Correo o clave incorrectos")
    limite_login.limpiar(clave_limite)
    return LoginSalida(token=crear_token(usuario.id, usuario.rol.nombre), nombre=usuario.nombre, rol=usuario.rol.nombre)


@router.get("/roles", response_model=list[RolSalida])
def listar_roles(db=Depends(obtener_db), _=Depends(requiere_roles(*ADMIN))):
    return db.scalars(select(Rol).order_by(Rol.id)).all()


@router.get("/yo", response_model=UsuarioSalida)
def usuario_en_sesion(usuario=Depends(usuario_actual)):
    return usuario
