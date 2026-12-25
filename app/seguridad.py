import hashlib
import hmac
import os
import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import jwt

from app import config

PARAMETROS_SCRYPT = {"n": 2**14, "r": 8, "p": 1}


def _derivar(clave, sal):
    return hashlib.scrypt(clave.encode(), salt=sal, **PARAMETROS_SCRYPT)


def hashear_clave(clave):
    sal = os.urandom(16)
    return f"{sal.hex()}${_derivar(clave, sal).hex()}"


def verificar_clave(clave, almacenada):
    try:
        sal_hex, hash_hex = almacenada.split("$")
        sal, esperado = bytes.fromhex(sal_hex), bytes.fromhex(hash_hex)
    except (AttributeError, ValueError):
        return False
    return hmac.compare_digest(_derivar(clave, sal), esperado)


CLAVES_DE_EJEMPLO = {"cambiar-por-un-valor-largo-y-aleatorio"}

CLAVE_SENUELO = hashear_clave(os.urandom(16).hex())


def _clave_secreta():
    clave = config.SECRET_KEY
    if not clave:
        raise RuntimeError("Falta la variable de entorno SECRET_KEY")
    if clave in CLAVES_DE_EJEMPLO or len(clave.encode()) < 32:
        raise RuntimeError("SECRET_KEY debe ser un valor aleatorio de al menos 32 caracteres")
    return clave


def crear_token(usuario_id, rol):
    expira = datetime.now(timezone.utc) + timedelta(minutes=config.TOKEN_MINUTOS)
    return jwt.encode({"sub": str(usuario_id), "rol": rol, "exp": expira}, _clave_secreta(), algorithm="HS256")


def leer_token(token):
    return jwt.decode(token, _clave_secreta(), algorithms=["HS256"], options={"require": ["exp", "sub"]})


class LimiteDeIntentos:
    """Ventana deslizante en memoria; alcanza para una sola instancia de la API."""

    def __init__(self, maximo: int, ventana_segundos: int):
        self.maximo = maximo
        self.ventana = ventana_segundos
        self._registros: dict[str, deque[float]] = defaultdict(deque)
        self._candado = threading.Lock()

    def _vigentes(self, clave: str, ahora: float) -> deque[float]:
        registro = self._registros[clave]
        while registro and ahora - registro[0] > self.ventana:
            registro.popleft()
        return registro

    def bloqueado(self, clave: str) -> bool:
        with self._candado:
            return len(self._vigentes(clave, time.monotonic())) >= self.maximo

    def registrar_fallo(self, clave: str) -> None:
        ahora = time.monotonic()
        with self._candado:
            self._vigentes(clave, ahora).append(ahora)
            if len(self._registros) > 10_000:
                for k in [k for k, r in self._registros.items() if not r or ahora - r[-1] > self.ventana]:
                    del self._registros[k]

    def limpiar(self, clave: str | None = None) -> None:
        with self._candado:
            if clave is None:
                self._registros.clear()
            else:
                self._registros.pop(clave, None)


limite_login = LimiteDeIntentos(maximo=5, ventana_segundos=15 * 60)
