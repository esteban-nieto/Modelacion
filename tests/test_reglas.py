from datetime import datetime, timedelta, timezone

import jwt

from app import config
from app.negocio import reportes
from app.seguridad import verificar_clave


def crear_paciente(cliente, cabecera, documento):
    datos = {"documento": documento, "nombre": f"Paciente {documento}", "telefono": "3100000000", "fecha_nacimiento": "1980-01-01T00:00:00"}
    return cliente.post("/api/pacientes", json=datos, headers=cabecera).json()["id"]


def test_profesional_no_atiende_dos_citas_a_la_vez(cliente, entrar, cita_valida):
    cabecera = entrar("operador")
    assert cliente.post("/api/citas", json=cita_valida, headers=cabecera).status_code == 201
    otro = crear_paciente(cliente, cabecera, "777777")
    cruzada = {**cita_valida, "paciente_id": otro, "inicio_atencion": "2024-03-04T08:20:00", "fin_atencion": "2024-03-04T08:40:00"}
    respuesta = cliente.post("/api/citas", json=cruzada, headers=cabecera)
    assert respuesta.status_code == 409 and "profesional" in respuesta.json()["detail"]
    seguida = {**cruzada, "inicio_atencion": "2024-03-04T08:30:00", "fin_atencion": "2024-03-04T08:50:00"}
    assert cliente.post("/api/citas", json=seguida, headers=cabecera).status_code == 201


def test_paciente_no_esta_en_dos_atenciones_a_la_vez(cliente, entrar, cita_valida):
    cabecera = entrar("operador")
    cliente.post("/api/citas", json=cita_valida, headers=cabecera)
    otro = cliente.post("/api/profesionales", json={"nombre": "Dr. Otro", "sede_id": 1, "servicios_ids": [1]}, headers=cabecera).json()["id"]
    cruzada = {**cita_valida, "profesional_id": otro, "inicio_atencion": "2024-03-04T08:15:00", "fin_atencion": "2024-03-04T08:25:00"}
    respuesta = cliente.post("/api/citas", json=cruzada, headers=cabecera)
    assert respuesta.status_code == 409 and "paciente" in respuesta.json()["detail"]


def test_editar_cita_no_choca_consigo_misma(cliente, entrar, cita_valida):
    cabecera = entrar("operador")
    cita = cliente.post("/api/citas", json=cita_valida, headers=cabecera).json()
    cambio = {**cita_valida, "fin_atencion": "2024-03-04T08:35:00"}
    assert cliente.put(f"/api/citas/{cita['id']}", json=cambio, headers=cabecera).status_code == 200


def test_cita_cancelada_lleva_estado_y_tiempos_coherentes(cliente, entrar, cita_valida):
    cabecera = entrar("operador")
    cancelada = {**cita_valida, "estado": "cancelada"}
    assert cliente.post("/api/citas", json=cancelada, headers=cabecera).status_code == 422
    programada_terminada = {**cita_valida, "estado": "programada"}
    assert cliente.post("/api/citas", json=programada_terminada, headers=cabecera).status_code == 422
    sin_tiempos = {**cancelada, "inicio_atencion": None, "fin_atencion": None}
    assert cliente.post("/api/citas", json=sin_tiempos, headers=cabecera).status_code == 201


def test_fechas_con_zona_horaria_se_guardan_en_hora_local(cliente, entrar, cita_valida):
    cabecera = entrar("operador")
    mezclada = {**cita_valida, "llegada": "2024-03-04T13:00:00Z"}
    respuesta = cliente.post("/api/citas", json=mezclada, headers=cabecera)
    assert respuesta.status_code == 201
    assert respuesta.json()["llegada"] == "2024-03-04T08:00:00"


def test_fecha_de_nacimiento_futura(cliente, entrar):
    manana = (datetime.now() + timedelta(days=1)).strftime("%Y-%m-%dT00:00:00")
    datos = {"documento": "888888", "nombre": "Futuro Paciente", "telefono": "3100000000", "fecha_nacimiento": manana}
    assert cliente.post("/api/pacientes", json=datos, headers=entrar("operador")).status_code == 422


def test_admin_no_se_elimina_ni_deja_el_sistema_sin_administrador(cliente, entrar):
    cabecera = entrar("administrador")
    assert cliente.delete("/api/usuarios/1", headers=cabecera).status_code == 409
    degradado = {"nombre": "administrador", "correo": "administrador@prueba.co", "rol_id": 2}
    assert cliente.put("/api/usuarios/1", json=degradado, headers=cabecera).status_code == 409
    assert cliente.delete("/api/usuarios/2", headers=cabecera).status_code == 204
    nuevo = {"nombre": "Segundo Admin", "correo": "admin2@prueba.co", "clave": "Segura12345", "rol_id": 1}
    segundo_id = cliente.post("/api/usuarios", json=nuevo, headers=cabecera).json()["id"]
    assert cliente.put("/api/usuarios/1", json=degradado, headers=cabecera).status_code == 200
    token = cliente.post("/api/auth/login", json={"correo": "admin2@prueba.co", "clave": "Segura12345"}).json()["token"]
    segundo = {"Authorization": f"Bearer {token}"}
    assert cliente.delete(f"/api/usuarios/{segundo_id}", headers=segundo).status_code == 409
    assert cliente.delete("/api/usuarios/1", headers=segundo).status_code == 204


def test_correo_sin_distinguir_mayusculas(cliente, entrar):
    assert cliente.post("/api/auth/login", json={"correo": "Administrador@Prueba.co", "clave": "Prueba12345"}).status_code == 200
    datos = {"nombre": "Con Mayusculas", "correo": "Mayus@Prueba.co", "clave": "Segura12345", "rol_id": 2}
    creado = cliente.post("/api/usuarios", json=datos, headers=entrar("administrador"))
    assert creado.json()["correo"] == "mayus@prueba.co"
    repetido = {**datos, "correo": "MAYUS@prueba.co"}
    assert cliente.post("/api/usuarios", json=repetido, headers=entrar("administrador")).status_code == 409


def test_tokens_mal_formados_se_rechazan(cliente):
    expira = datetime.now(timezone.utc) + timedelta(minutes=5)
    sin_numero = jwt.encode({"sub": "abc", "rol": "administrador", "exp": expira}, config.SECRET_KEY, algorithm="HS256")
    sin_vencimiento = jwt.encode({"sub": "1", "rol": "administrador"}, config.SECRET_KEY, algorithm="HS256")
    for token in (sin_numero, sin_vencimiento):
        assert cliente.get("/api/auth/yo", headers={"Authorization": f"Bearer {token}"}).status_code == 401


def test_hash_corrupto_no_rompe_el_login():
    assert verificar_clave("Prueba12345", "no-es-un-hash") is False
    assert verificar_clave("Prueba12345", "zz$zz") is False


def test_clave_demasiado_larga(cliente):
    respuesta = cliente.post("/api/auth/login", json={"correo": "operador@prueba.co", "clave": "a1" * 100})
    assert respuesta.status_code == 422


def test_reporte_hasta_incluye_todo_el_dia(cliente, entrar, cita_valida):
    cabecera = entrar("operador")
    cliente.post("/api/citas", json=cita_valida, headers=cabecera)
    assert cliente.get("/api/reportes/tiempos?hasta=2024-03-04", headers=cabecera).json()[0]["citas"] == 1
    assert cliente.get("/api/reportes/tiempos?hasta=2024-03-04T07:59:00", headers=cabecera).json() == []
    assert cliente.get("/api/reportes/tiempos?desde=2024-03-05", headers=cabecera).json() == []


def test_csv_no_deja_formulas_activas():
    texto = reportes.a_csv([{"profesional": "=HYPERLINK(\"http://x\")", "minutos": -3, "sede": "@SUM(A1)"}])
    fila = texto.splitlines()[1]
    assert fila.startswith("\"'=HYPERLINK") and ",-3," in fila and fila.endswith("'@SUM(A1)")


def test_buscar_paciente_por_documento_exacto(cliente, entrar):
    cabecera = entrar("operador")
    crear_paciente(cliente, cabecera, "1234567")
    pagina = cliente.get("/api/pacientes?documento=123456&tamano=1", headers=cabecera).json()
    assert pagina["total"] == 1 and pagina["items"][0]["documento"] == "123456"
