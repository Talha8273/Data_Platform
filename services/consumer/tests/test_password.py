import importlib
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


def test_password_read_from_file(tmp_path, monkeypatch):
    secret = tmp_path / "pw.txt"
    secret.write_text("dosyadaki-sifre\n")
    monkeypatch.delenv("POSTGRES_PASSWORD", raising=False)
    monkeypatch.setenv("POSTGRES_PASSWORD_FILE", str(secret))
    consumer = importlib.import_module("consumer")
    assert "password=dosyadaki-sifre" in consumer._build_conninfo()


def test_password_env_still_works(monkeypatch):
    monkeypatch.delenv("POSTGRES_PASSWORD_FILE", raising=False)
    monkeypatch.setenv("POSTGRES_PASSWORD", "env-sifre")
    consumer = importlib.import_module("consumer")
    assert "password=env-sifre" in consumer._build_conninfo()


def test_redis_client_uses_password_file(tmp_path, monkeypatch):
    secret = tmp_path / "redis.txt"
    secret.write_text("redis-sifre\n")
    monkeypatch.setenv("REDIS_PASSWORD_FILE", str(secret))
    consumer = importlib.import_module("consumer")
    client = consumer.SinkConsumer()._redis_client()
    assert client.connection_pool.connection_kwargs["password"] == "redis-sifre"
