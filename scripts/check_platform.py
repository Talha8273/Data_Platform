#!/usr/bin/env python3
"""Platform tutarlilik kontrolu: isimlendirme, yollar ve servis referanslari.

Kullanim: python scripts/check_platform.py   (repo kokunden, PyYAML gerekir)
Hata varsa cikis kodu 1; uyarilar cikisi etkilemez.
"""
import re
import sys
from pathlib import Path

import yaml

ROOT = Path(__file__).resolve().parent.parent
PREFIX = "dp-"                      # tum container_name'ler: dp-<servis-anahtari>
RUNTIME_DIRS = {"logs", "plugins"}  # gitignore'da, calisirken olusur
SKIP_PARTS = {".git", "graphify-out", "node_modules", "venv", ".venv"}

errors, warnings = [], []


def find(name: str) -> Path | None:
    hits = [p for p in ROOT.rglob(name) if not SKIP_PARTS & set(p.parts)]
    return hits[0] if hits else None


def env_dict(svc: dict) -> dict:
    env = svc.get("environment") or {}
    if isinstance(env, list):
        env = dict(e.split("=", 1) for e in env if "=" in e)
    return {str(k): str(v) for k, v in env.items()}


compose_text = (ROOT / "docker-compose.yml").read_text()
compose = yaml.safe_load(compose_text)
services = compose["services"]

# 1) isimlendirme: container_name == dp-<anahtar>
for key, svc in services.items():
    if svc.get("container_name") != f"{PREFIX}{key}":
        errors.append(f"isim: '{key}' container_name='{svc.get('container_name')}' (beklenen '{PREFIX}{key}')")

# 2) compose'daki ${VAR} degiskenleri .env.example'da tanimli olmali
env_example = (ROOT / ".env.example").read_text() if (ROOT / ".env.example").exists() else ""
defined = set(re.findall(r"^([A-Z_][A-Z0-9_]*)=", env_example, re.M))
for var in sorted(set(re.findall(r"\$\{([A-Z_][A-Z0-9_]*)", compose_text)) - defined):
    errors.append(f"env: ${{{var}}} compose'da kullaniliyor ama .env.example'da yok")

# 3) build context + bind-mount kaynaklari + bildirilmis network/secret/volume/depends_on
for key, svc in services.items():
    build = svc.get("build")
    if build:
        ctx = build if isinstance(build, str) else build.get("context", ".")
        if not (ROOT / ctx / "Dockerfile").exists():
            errors.append(f"build: '{key}' icin {ctx}/Dockerfile yok")
    for vol in svc.get("volumes", []):
        src = str(vol).split(":")[0]
        if src.startswith("./") and Path(src).parts[0] not in RUNTIME_DIRS and not (ROOT / src).exists():
            errors.append(f"volume: '{key}' bind kaynagi yok: {src}")
        elif not src.startswith(("./", "/", ".")) and src not in (compose.get("volumes") or {}):
            errors.append(f"volume: '{key}' named volume '{src}' bildirilmemis")
    for net in svc.get("networks", []):
        if net not in compose["networks"]:
            errors.append(f"network: '{key}' -> '{net}' bildirilmemis")
    for sec in svc.get("secrets", []):
        if sec not in (compose.get("secrets") or {}):
            errors.append(f"secret: '{key}' -> '{sec}' bildirilmemis")
    deps = svc.get("depends_on", [])
    for dep in deps if isinstance(deps, list) else deps.keys():
        if dep not in services:
            errors.append(f"depends_on: '{key}' -> '{dep}' servis yok")

# 4) environment icindeki host:port referanslari gercek servis olmali; duz sifre olmamali
for key, svc in services.items():
    for k, v in env_dict(svc).items():
        m = re.match(r"^(?:\w+://)?([a-z][a-z0-9-]*):\d+", v)
        if m and m.group(1) not in services and m.group(1) != "localhost":
            errors.append(f"host: {key}.{k}='{v}' -> '{m.group(1)}' diye servis yok")
        if "PASSWORD" in k and not k.endswith("_FILE") and not v.startswith("${"):
            errors.append(f"sifre: {key}.{k} duz metin (secret/env kullan)")

# 5) prometheus: rule_files compose'da mount edilmis olmali, hedefler gercek servis olmali
prom_path = find("prometheus.yml")
if prom_path:
    prom = yaml.safe_load(prom_path.read_text())
    mounts = [str(v).split(":")[:2] for v in services.get("prometheus", {}).get("volumes", []) if ":" in str(v)]
    for rf in prom.get("rule_files", []):
        ok = any(dst == f"/etc/prometheus/{rf}" or (dst == "/etc/prometheus" and (ROOT / src / rf).exists())
                 for src, dst in mounts)
        if not ok:
            errors.append(f"prometheus: rule_file '{rf}' prometheus servisine mount edilmemis (alarm hic yuklenmez)")
    for sc in prom.get("scrape_configs", []):
        for cfg in sc.get("static_configs", []):
            for tgt in cfg.get("targets", []):
                host = tgt.split(":")[0]
                if host not in services and host != "localhost":
                    errors.append(f"prometheus: job '{sc['job_name']}' hedefi '{tgt}' -> servis yok")

# 6) nginx upstream'leri gercek servis olmali
nginx_path = find("nginx.conf")
if nginx_path:
    for host in sorted(set(re.findall(r"http://([a-z][a-z0-9-]*):\d+", nginx_path.read_text()))):
        if host not in services:
            errors.append(f"nginx: upstream '{host}' -> servis yok")

# 7) kodlardaki os.getenv("X", "host:port") varsayilanlari gercek servis olmali
for py in ROOT.rglob("*.py"):
    if SKIP_PARTS & set(py.parts):
        continue
    for m in re.finditer(r"getenv\(\s*[\"'][A-Z_]+[\"']\s*,\s*[\"']((?:\w+://)?([a-z][a-z0-9-]*):\d+[^\"']*)[\"']", py.read_text()):
        if m.group(2) not in services and m.group(2) != "localhost":
            errors.append(f"kod: {py.relative_to(ROOT)} varsayilani '{m.group(1)}' -> '{m.group(2)}' diye servis yok")

# uyarilar
for key, svc in services.items():
    img = svc.get("image", "")
    tag = img.rsplit(":", 1)[1] if ":" in img.split("/")[-1] else ""
    if img and not re.search(r"\d+\.\d+", tag):  # en az major.minor: postgres:15, redis:alpine, :latest yakalanir
        errors.append(f"imaj: {key} -> '{img}' hareketli etiket; en az major.minor sabitle")
    opts = (svc.get("logging") or {}).get("options") or {}
    if not opts.get("max-size") or not opts.get("max-file"):
        errors.append(f"log: '{key}' log boyut siniri yok (x-logging anchor'unu kullan)")
    if "mem_limit" not in svc:
        errors.append(f"kaynak: '{key}' mem_limit yok (tek servis tum makineyi yiyebilir)")
    if "no-new-privileges:true" not in (svc.get("security_opt") or []):
        errors.append(f"guvenlik: '{key}' security_opt no-new-privileges:true yok")
    if svc.get("privileged"):
        errors.append(f"guvenlik: '{key}' privileged calisiyor")
    if any("docker.sock" in str(v) for v in svc.get("volumes", [])) and "admin-tools" not in svc.get("profiles", []):
        errors.append(f"guvenlik: '{key}' docker.sock kullaniyor (sunucuda root demek); sadece admin-tools profilinde olabilir")
    if "restart" not in svc:
        errors.append(f"restart: '{key}' restart politikasi yok")
    for port in svc.get("ports", []):
        if str(port).count(":") < 2:
            errors.append(f"port: {key} '{port}' tum arayuzlere acik; '${{BIND_ADDR:-127.0.0.1}}:...' kullan")
    if svc.get("ports") and set(svc.get("networks", [])) <= {"data"} and compose["networks"]["data"].get("internal"):
        warnings.append(f"port: {key} sadece internal 'data' agında; ports: host'a yayinlanmaz")

for w in warnings:
    print(f"UYARI  {w}")
for e in errors:
    print(f"HATA   {e}")
print(f"\n{len(errors)} hata, {len(warnings)} uyari")
sys.exit(1 if errors else 0)
