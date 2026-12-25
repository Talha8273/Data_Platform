FROM python:3.11-slim-bookworm

LABEL org.opencontainers.image.source=https://github.com/Talha8273/Data_Platform

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    MALLOC_ARENA_MAX=2 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

RUN groupadd -r appgroup && useradd -r -g appgroup -d /app -s /sbin/nologin appuser
WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt && pip uninstall -y setuptools wheel

COPY market_ingestor market_ingestor
USER appuser
EXPOSE 8000 8080
CMD ["python", "-m", "market_ingestor"]
