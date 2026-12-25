import pytest
from market_consumer import config
from market_consumer.storage import RedisStore


@pytest.fixture
def secret(tmp_path):
    path = tmp_path / "parola.txt"
    path.write_text("dosyadaki-parola\n")
    return str(path)


def test_password_read_from_file(secret, monkeypatch):
    monkeypatch.delenv("POSTGRES_PASSWORD", raising=False)
    monkeypatch.setenv("POSTGRES_PASSWORD_FILE", secret)
    assert "password=dosyadaki-parola" in config.postgres_conninfo()


def test_password_read_from_environment(monkeypatch):
    monkeypatch.delenv("POSTGRES_PASSWORD_FILE", raising=False)
    monkeypatch.setenv("POSTGRES_PASSWORD", "ortamdaki-parola")
    assert "password=ortamdaki-parola" in config.postgres_conninfo()


def test_redis_client_uses_password_file(secret, monkeypatch):
    monkeypatch.setenv("REDIS_PASSWORD_FILE", secret)
    assert RedisStore().client().connection_pool.connection_kwargs["password"] == "dosyadaki-parola"
