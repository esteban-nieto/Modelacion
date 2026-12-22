<h1 align="center">Gestión de turnos en un puesto de salud rural</h1>
<p align="center"><strong>API, interfaz web y simulación para mejorar la asignación de citas</strong></p>

<p align="center">
  <a href="https://github.com/esteban-nieto/Modelacion/actions/workflows/ci.yml"><img src="https://github.com/esteban-nieto/Modelacion/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/Python-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python">
  <img src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/PostgreSQL-4169E1?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL">
  <img src="https://img.shields.io/badge/SQLAlchemy-D71F00?style=flat-square&logo=sqlalchemy&logoColor=white" alt="SQLAlchemy">
  <img src="https://img.shields.io/badge/SimPy-4B8BBE?style=flat-square" alt="SimPy">
  <img src="https://img.shields.io/badge/Docker-2496ED?style=flat-square&logo=docker&logoColor=white" alt="Docker">
</p>

---

Proyecto integrador de Modelación, Simulación y Desarrollo CRUD. El sistema gestiona pacientes, profesionales, servicios y citas de un puesto de salud rural, y usa los datos históricos para simular escenarios y mejorar la asignación de turnos.

## Contenido

| Carpeta | Descripción |
| --- | --- |
| `app/` | API REST (FastAPI) por capas: routers, negocio y acceso a datos |
| `static/` | Interfaz web en HTML, CSS y JavaScript |
| `scripts/` | Siembra de datos y exportación de esquema SQL y OpenAPI |
| `simulacion/` | Ajuste de distribuciones, modelo SimPy, escenarios, Monte Carlo y modelo financiero |
| `diagramas/` | Modelos de Vensim (`.mdl`), figuras y escenarios de dinámica de sistemas |
| `docs/` | Esquema SQL, OpenAPI, figuras e informes |
| `tests/` | Pruebas unitarias y de integración |

## Ejecución con Docker

```powershell
Copy-Item .env.example .env
```

Edite `.env` y defina `SECRET_KEY`, `POSTGRES_PASSWORD` y las claves de los usuarios de demostración (`CLAVE_ADMIN`, `CLAVE_OPERADOR` y `CLAVE_CONSULTA`). Sin esas claves la base no se siembra:

```powershell
docker compose up --build
```

La aplicación queda en `https://localhost:8443` (el certificado es local y el navegador pedirá confirmarlo). Al primer arranque se siembran 700 pacientes y más de 4 000 citas. En los siguientes arranques se conservan los datos; `docker compose down -v` borra la base para empezar de cero.

## Ejecución local

```powershell
python -m venv .venv
.venv\Scripts\pip install -r requirements-dev.txt
$env:SECRET_KEY = .venv\Scripts\python -c "import secrets; print(secrets.token_urlsafe(48))"
$env:CLAVE_ADMIN = "..."; $env:CLAVE_OPERADOR = "..."; $env:CLAVE_CONSULTA = "..."
.venv\Scripts\python scripts\sembrar_datos.py
.venv\Scripts\python -m uvicorn app.main:app
```

Abra `http://localhost:8000`. La documentación interactiva de la API está en `/docs`.

Usuarios de demostración, con la clave que defina en cada variable:

| Rol | Correo | Variable de la clave |
| --- | --- | --- |
| administrador | administrador@saludrural.co | `CLAVE_ADMIN` |
| operador | operador@saludrural.co | `CLAVE_OPERADOR` |
| consulta | consulta@saludrural.co | `CLAVE_CONSULTA` |

## Despliegue en Railway

El sistema está desplegado en Railway:

- Aplicación: https://modelacion-api-production.up.railway.app
- Documentación interactiva de la API: https://modelacion-api-production.up.railway.app/docs

El proyecto de Railway se llama `modelacion-turnos` y tiene dos servicios: `modelacion-api` (la aplicación, construida desde el `Dockerfile`) y `Postgres` (la base de datos). El contenedor usa el puerto que asigna Railway en la variable `PORT`, y `app/config.py` convierte la URL `postgresql://` al driver `psycopg2`.

Variables que deben estar definidas en el servicio `modelacion-api`: `SECRET_KEY`, `DATABASE_URL` (la de Postgres de Railway) y, si se cambian, `CLAVE_ADMIN`, `CLAVE_OPERADOR` y `CLAVE_CONSULTA`.

Para publicar una nueva versión desde la carpeta local, con la CLI de Railway instalada y sesión iniciada:

```powershell
railway up -s modelacion-api
```

Los usuarios de demostración son los de la sección de ejecución local.

## Pruebas

```powershell
.venv\Scripts\python -m pytest --cov=app
```

## Reproducir la simulación

Cada paso lee la salida del anterior y deja sus resultados en `simulacion/salidas/`.

```powershell
.venv\Scripts\python simulacion\exportar_datos.py
.venv\Scripts\python simulacion\ajuste_distribuciones.py
.venv\Scripts\python -m simulacion.escenarios
.venv\Scripts\python -m simulacion.monte_carlo
.venv\Scripts\python -m simulacion.financiero
```

`escenarios` genera `resultados.json`, que el tablero de la aplicación compara con los indicadores reales.

## Modelos de Vensim

`diagramas/turnos_causal.mdl` contiene el diagrama causal y `diagramas/turnos_flujos_niveles.mdl` el diagrama de flujos y niveles. Se abren con Vensim PLE y se regeneran con `python diagramas/generar_vensim.py`. El segundo modelo se ejecuta también desde Python con `python diagramas/correr_vensim.py`.

## Seguridad

- Contraseñas con scrypt y sal aleatoria.
- Autenticación con JWT en el encabezado `Authorization`, por lo que no hay cookies de sesión que un ataque CSRF pueda aprovechar.
- Consultas con SQLAlchemy parametrizado, sin SQL concatenado.
- La interfaz inserta texto con `textContent` y el servidor envía una política `Content-Security-Policy` estricta.
- Secretos únicamente por variables de entorno.
- HTTPS mediante el proxy Caddy del `docker-compose.yml`.

## Motores de simulación

El proyecto tiene dos modelos del mismo puesto de salud, con propósitos distintos:

| Modelo | Carpeta | Qué responde | Fuente de parámetros |
| --- | --- | --- | --- |
| Eventos discretos (SimPy) | `simulacion/` | Esperas por paciente, escenarios de fila y profesionales, Monte Carlo, financiero | Distribuciones ajustadas a `simulacion/datos/citas_historicas.csv` |
| Dinámica de sistemas (Vensim) | `diagramas/` | Evolución de la cola, abandono y confianza comunitaria en el tiempo | Calibrados con el mismo CSV (`diagramas/calibrar_vensim.py`) |

El modelo de Vensim se calibra con los primeros 30 días del CRUD y se valida con los últimos 30, que no se usan para calibrar. Para regenerarlo:

```powershell
.venv\Scripts\python diagramas\calibrar_vensim.py
.venv\Scripts\python diagramas\generar_vensim.py
.venv\Scripts\python diagramas\correr_vensim.py
```

## Salidas regeneradas

Los archivos de `simulacion/salidas/` y `simulacion/datos/` se generan con los scripts de arriba. Con las versiones fijadas en `requirements-dev.txt`, los resultados son reproducibles; si cambia el entorno (por ejemplo, otra versión de numpy o scipy), los números pueden variar en las últimas cifras. Por eso los cambios en esos archivos se revisan como salidas nuevas y no como cambios de código.

## Contacto

**Esteban Nieto** · [GitHub](https://github.com/esteban-nieto) · [LinkedIn](https://www.linkedin.com/in/esteban-nieto-84853234a)
