#!/usr/bin/env python3
"""Compose, yapılandırma ve kod arasındaki tutarlılığı denetler.

Kullanım: python scripts/check_platform.py
Kural ihlali varsa çıkış kodu 1'dir.
"""
import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
CONTAINER_PREFIX = "dp-"
DOCKER_SOCKET_PROFILE = "admin-tools"
APP_IMAGE = "ghcr.io/talha8273/data_platform-{name}:${{APP_VERSION:-local}}"
SKIPPED_DIRS = {".git", "graphify-out", "venv", ".venv"}
HOST_PORT = r"(?:\w+://)?([a-z][a-z0-9-]*):\d+"


def as_dict(environment):
    if isinstance(environment, list):
        environment = dict(item.split("=", 1) for item in environment if "=" in item)
    return {str(key): str(value) for key, value in (environment or {}).items()}


def check_names(compose):
    for name, service in compose["services"].items():
        expected = f"{CONTAINER_PREFIX}{name}"
        if service.get("container_name") != expected:
            yield f"{name}: container_name '{expected}' olmalı"


def check_env_example(compose_text):
    defined = set(re.findall(r"^([A-Z_][A-Z0-9_]*)=", (ROOT / ".env.example").read_text(), re.M))
    used = set(re.findall(r"\$\{([A-Z_][A-Z0-9_]*)", compose_text))
    for variable in sorted(used - defined):
        yield f".env.example: {variable} tanımlı değil"


def check_references(compose):
    services = compose["services"]
    for name, service in services.items():
        if "build" in service and not (ROOT / service["build"] / "Dockerfile").exists():
            yield f"{name}: {service['build']}/Dockerfile bulunamadı"

        for volume in service.get("volumes", []):
            source = volume.split(":")[0]
            if source.startswith("./"):
                if not (ROOT / source).exists():
                    yield f"{name}: {source} bulunamadı"
            elif not source.startswith("/") and source not in compose["volumes"]:
                yield f"{name}: '{source}' volume listesinde yok"

        for kind in ("networks", "secrets"):
            for item in service.get(kind, []):
                if item not in compose[kind]:
                    yield f"{name}: '{item}' {kind} listesinde yok"

        for dependency in service.get("depends_on", []):
            if dependency not in services:
                yield f"{name}: '{dependency}' adında servis yok"


def check_environment(compose):
    services = compose["services"]
    for name, service in services.items():
        for key, value in as_dict(service.get("environment")).items():
            match = re.match(HOST_PORT, value)
            if match and match[1] not in services:
                yield f"{name}.{key}: '{match[1]}' adında servis yok"
            if "PASSWORD" in key and not key.endswith("_FILE") and not value.startswith("${"):
                yield f"{name}.{key}: parola düz metin yazılamaz"


def check_service_policy(compose):
    for name, service in compose["services"].items():
        image = service.get("image", "")
        if "build" in service:
            expected = APP_IMAGE.format(name=name)
            if image != expected:
                yield f"{name}: image '{expected}' olmalı"
        elif not re.search(r":[^/]*\d+\.\d+[^/]*$", image):
            yield f"{name}: '{image}' en az major.minor sürümüne sabitlenmeli"
        for key in ("restart", "mem_limit"):
            if key not in service:
                yield f"{name}: {key} tanımlı değil"
        options = service.get("logging", {}).get("options", {})
        if not {"max-size", "max-file"} <= options.keys():
            yield f"{name}: günlük boyutu sınırlandırılmamış"
        if "no-new-privileges:true" not in service.get("security_opt", []):
            yield f"{name}: no-new-privileges tanımlı değil"
        if service.get("privileged"):
            yield f"{name}: privileged kullanılamaz"
        uses_socket = any("docker.sock" in volume for volume in service.get("volumes", []))
        if uses_socket and DOCKER_SOCKET_PROFILE not in service.get("profiles", []):
            yield f"{name}: docker.sock yalnızca {DOCKER_SOCKET_PROFILE} profilinde kullanılabilir"
        for port in service.get("ports", []):
            if port.count(":") < 2:
                yield f"{name}: '{port}' bir adrese bağlanmalı"


def check_prometheus(compose):
    services = compose["services"]
    directory = ROOT / "config/prometheus"
    config = yaml.safe_load((directory / "prometheus.yml").read_text())
    if "./config/prometheus:/etc/prometheus:ro" not in services["prometheus"]["volumes"]:
        yield "prometheus: config/prometheus bağlanmamış"
    for rule_file in config.get("rule_files", []):
        if not (directory / rule_file).exists():
            yield f"prometheus: {rule_file} bulunamadı"
    for job in config["scrape_configs"]:
        for target in (t for group in job["static_configs"] for t in group["targets"]):
            host = target.split(":")[0]
            if host not in services and host != "localhost":
                yield f"prometheus: {target} için servis yok"


def check_nginx(compose):
    config = (ROOT / "config/nginx/nginx.conf").read_text()
    for host in sorted(set(re.findall(rf"\$upstream {HOST_PORT}", config))):
        if host not in compose["services"]:
            yield f"nginx: '{host}' adında servis yok"


def check_code_defaults(compose):
    pattern = rf"getenv\(\s*[\"']\w+[\"']\s*,\s*[\"']{HOST_PORT}"
    for path in sorted(ROOT.rglob("*.py")):
        if SKIPPED_DIRS & set(path.parts):
            continue
        for host in re.findall(pattern, path.read_text()):
            if host not in compose["services"]:
                yield f"{path.relative_to(ROOT)}: '{host}' adında servis yok"


def check_ansible(compose):
    play = yaml.safe_load((ROOT / "ansible/site.yml").read_text())[0]
    created = {f"{name}_password" for name in play["vars"]["secret_names"]}
    for secret in sorted(set(compose["secrets"]) ^ created):
        yield f"ansible: '{secret}' compose ile secret_names arasında farklı"


def main():
    compose_text = (ROOT / "docker-compose.yml").read_text()
    compose = yaml.safe_load(compose_text)
    violations = [
        *check_names(compose),
        *check_env_example(compose_text),
        *check_references(compose),
        *check_environment(compose),
        *check_service_policy(compose),
        *check_prometheus(compose),
        *check_nginx(compose),
        *check_code_defaults(compose),
        *check_ansible(compose),
    ]
    for violation in violations:
        print(f"HATA   {violation}")
    print(f"{len(violations)} ihlal")
    return 1 if violations else 0


if __name__ == "__main__":
    sys.exit(main())
