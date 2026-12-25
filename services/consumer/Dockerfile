FROM python:3.11-slim-bookworm

LABEL org.opencontainers.image.source=https://github.com/Talha8273/Data_Platform

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    MALLOC_ARENA_MAX=2 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    HEALTH_FILE=/tmp/consumer.alive

RUN groupadd -r appgroup \
 && useradd -r -g appgroup -d /app -s /sbin/nologin appuser

WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt && pip uninstall -y setuptools wheel

COPY market_consumer market_consumer

USER appuser

EXPOSE 8001

HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD ["python", "-c", "import os,sys,time,pathlib; p=pathlib.Path(os.getenv('HEALTH_FILE','/tmp/consumer.alive')); sys.exit(0 if p.exists() and time.time()-p.stat().st_mtime<60 else 1)"]

CMD ["python", "-m", "market_consumer"]
