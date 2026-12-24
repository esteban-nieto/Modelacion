# syntax=docker/dockerfile:1

FROM python:3.12-slim-bookworm AS build
WORKDIR /srv
ENV PIP_DISABLE_PIP_VERSION_CHECK=1
RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"
# numpy solo lo usa el script de semilla; se toma la versión fijada en requirements-dev.txt
RUN --mount=type=cache,target=/root/.cache/pip \
    --mount=type=bind,source=requirements.txt,target=requirements.txt \
    --mount=type=bind,source=requirements-dev.txt,target=requirements-dev.txt \
    pip install -r requirements.txt "$(grep '^numpy==' requirements-dev.txt)"

FROM python:3.12-slim-bookworm AS runtime
LABEL org.opencontainers.image.source="https://github.com/esteban-nieto/modelacion"
ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH"
RUN groupadd --system --gid 1001 app \
    && useradd --system --uid 1001 --gid app --no-create-home app
WORKDIR /srv
COPY --from=build /opt/venv /opt/venv
COPY app ./app
COPY static ./static
COPY scripts/sembrar_datos.py ./scripts/
COPY simulacion/salidas/resultados.json ./simulacion/salidas/
USER 1001:1001
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/', timeout=4)"]
# SEMBRAR_AL_INICIAR=1 carga los datos de demostración antes de arrancar (útil donde no hay un servicio de semilla aparte)
CMD ["sh", "-c", "if [ \"$SEMBRAR_AL_INICIAR\" = 1 ]; then python scripts/sembrar_datos.py || exit 1; fi; exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --proxy-headers --forwarded-allow-ips '*'"]
