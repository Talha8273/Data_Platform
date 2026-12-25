"""scripts/update.sh betiğini sahte docker komutu ve geçici bir depoyla sınar."""
import os
import shutil
import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent

COMPOSE = """services:
  postgres:
    image: {postgres}
  kafka:
    image: kafka:1.0
  airflow:
    image: airflow:1.0
  grafana:
    image: grafana:1.0
  prometheus:
    image: prometheus:1.0
"""

DOCKER = """#!/bin/bash
echo "$*" >> "$DOCKER_LOG"
last="${@: -1}"
case "$*" in
  "inspect -f {{.Config.Image}} dp-"*)
    if [ "$last" = dp-postgres ]; then echo postgres:15.20; else echo "${last#dp-}:1.0"; fi ;;
  "inspect -f {{.Image}} dp-"*) echo "sha256:$last" ;;
  *"config --images"*)
    version=${APP_VERSION:-$(sed -n 's/^APP_VERSION=//p' .env)}
    echo "registry/app-$last:${version:-local}" ;;
  *"up -d"*) [ ! -f fail_up ] ;;
esac
"""


def run(*command, cwd):
    return subprocess.run(command, cwd=cwd, check=True, capture_output=True, text=True).stdout.strip()


class Server:
    def __init__(self, tmp_path):
        self.origin = tmp_path / "origin"
        self.path = tmp_path / "server"
        self.log = tmp_path / "docker.log"
        self.bin = tmp_path / "bin"
        self.bin.mkdir()
        (self.bin / "docker").write_text(DOCKER)
        (self.bin / "docker").chmod(0o755)

        (self.origin / "scripts/lib").mkdir(parents=True)
        run("git", "init", "-q", "-b", "main", cwd=self.origin)
        run("git", "config", "user.name", "test", cwd=self.origin)
        run("git", "config", "user.email", "test@localhost", cwd=self.origin)
        run("git", "config", "commit.gpgsign", "false", cwd=self.origin)
        for script in ("update.sh", "lib/common.sh"):
            shutil.copy(ROOT / "scripts" / script, self.origin / "scripts" / script)
        self.release("v1.0.0", {
            ".gitignore": ".env\nbackups/\n",
            "docker-compose.yml": COMPOSE.format(postgres="postgres:15.20"),
            "config/grafana/ayar.yml": "eski",
            "scripts/smoke_test.sh": "[ ! -f broken ]",
            "scripts/backup_postgres.sh": "touch backups/alindi",
        })
        run("git", "clone", "-q", str(self.origin), str(self.path), cwd=tmp_path)
        (self.path / ".env").write_text("ADMIN_PASSWORD=gizli\nAPP_VERSION=v1.0.0\n")
        (self.path / ".env").chmod(0o600)

    def release(self, version, files):
        for name, content in files.items():
            target = self.origin / name
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(content)
        run("git", "add", "-A", cwd=self.origin)
        run("git", "commit", "-q", "--allow-empty", "-m", version, cwd=self.origin)
        run("git", "tag", version, cwd=self.origin)

    def update(self, version):
        env = {**os.environ, "PATH": f"{self.bin}:{os.environ['PATH']}", "DOCKER_LOG": str(self.log),
               "SETTLE_SECONDS": "0", "RETRY_SECONDS": "0"}
        return subprocess.run(["bash", "scripts/update.sh", version], cwd=self.path, env=env,
                              capture_output=True, text=True)

    @property
    def env(self):
        return (self.path / ".env").read_text()

    @property
    def backed_up(self):
        return (self.path / "backups/alindi").exists()

    def commit(self, ref="HEAD"):
        return run("git", "rev-parse", ref, cwd=self.path)

    def docker_calls(self):
        return self.log.read_text().splitlines() if self.log.exists() else []


@pytest.fixture
def server(tmp_path):
    return Server(tmp_path)


def test_success_switches_version_and_recreates_changed_config(server):
    server.release("v1.1.0", {"config/grafana/ayar.yml": "yeni"})
    result = server.update("v1.1.0")
    assert result.returncode == 0, result.stdout + result.stderr
    assert server.env == "ADMIN_PASSWORD=gizli\nAPP_VERSION=v1.1.0\n"
    assert (server.path / ".env").stat().st_mode & 0o777 == 0o600
    assert server.commit() == server.commit("v1.1.0")
    assert server.backed_up
    assert "compose up -d --no-build --no-deps --force-recreate grafana" in server.docker_calls()


def test_containers_of_removed_services_are_cleaned_up(server):
    server.release("v1.1.0", {})
    assert server.update("v1.1.0").returncode == 0
    assert "compose up -d --no-build --remove-orphans" in server.docker_calls()


@pytest.mark.parametrize("failure", ["broken", "fail_up"])
def test_failure_returns_to_previous_version(server, failure):
    before = server.commit()
    server.release("v1.1.0", {failure: ""})
    result = server.update("v1.1.0")
    assert result.returncode == 1
    assert "Önceki sürüm çalışıyor: v1.0.0" in result.stdout
    assert server.env == "ADMIN_PASSWORD=gizli\nAPP_VERSION=v1.0.0\n"
    assert server.commit() == before
    assert run("git", "symbolic-ref", "--short", "HEAD", cwd=server.path) == "main"


def test_failure_without_previous_version_restores_empty_value(server):
    (server.path / ".env").write_text("ADMIN_PASSWORD=gizli")
    server.release("v1.1.0", {"broken": ""})
    assert server.update("v1.1.0").returncode == 1
    assert server.env == "ADMIN_PASSWORD=gizli\nAPP_VERSION=\n"


def assert_untouched(server, result, message):
    assert result.returncode == 1
    assert message in result.stderr
    assert not server.backed_up
    assert "APP_VERSION=v1.0.0" in server.env
    assert not any("up -d" in call for call in server.docker_calls())


def test_stops_when_data_service_image_changes(server):
    server.release("v1.1.0", {"docker-compose.yml": COMPOSE.format(postgres="postgres:16.1")})
    assert_untouched(server, server.update("v1.1.0"), "postgres imajı değişiyor")


@pytest.mark.parametrize("allowed, status", [("postgres", 0), ("kafka", 1)])
def test_image_change_is_allowed_only_for_named_service(server, monkeypatch, allowed, status):
    monkeypatch.setenv("ALLOW_IMAGE_CHANGE", allowed)
    server.release("v1.1.0", {"docker-compose.yml": COMPOSE.format(postgres="postgres:16.1")})
    assert server.update("v1.1.0").returncode == status


def test_stops_on_local_changes(server):
    server.release("v1.1.0", {"config/grafana/ayar.yml": "yeni"})
    (server.path / "config/grafana/ayar.yml").write_text("elle")
    assert_untouched(server, server.update("v1.1.0"), "kaydedilmemiş dosya değişikliği")


def test_stops_when_system_is_already_failing(server):
    server.release("v1.1.0", {"config/grafana/ayar.yml": "yeni"})
    (server.path / "broken").touch()
    assert_untouched(server, server.update("v1.1.0"), "güncellemeden önce hatalı")


@pytest.mark.parametrize("version, message", [("v9.9.9", "bulunamadı"), ("main", "kullanım")])
def test_stops_on_invalid_version(server, version, message):
    assert_untouched(server, server.update(version), message)
