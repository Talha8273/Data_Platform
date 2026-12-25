"""scripts/backup_postgres.sh betiğini sahte docker komutuyla sınar."""
import fcntl
import os
import shutil
import subprocess
import time
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
HOUR = 3600


@pytest.fixture
def backup(tmp_path):
    shutil.copytree(ROOT / "scripts", tmp_path / "scripts")
    commands = tmp_path / "bin"
    commands.mkdir()
    for name, body in {"docker": "[ ! -f fail ] && echo veri", "curl": 'echo "$*" >> alarm'}.items():
        (commands / name).write_text(f"#!/bin/bash\n{body}\n")
        (commands / name).chmod(0o755)
    (tmp_path / "backups").mkdir()

    def run(*arguments):
        env = {**os.environ, "PATH": f"{commands}:{os.environ['PATH']}"}
        return subprocess.run(["bash", "scripts/backup_postgres.sh", *arguments], cwd=tmp_path, env=env).returncode

    run.path = tmp_path
    return run


def add_dump(backup, name, age_hours):
    dump = backup.path / "backups" / name
    dump.write_text("eski")
    os.utime(dump, (time.time() - age_hours * HOUR,) * 2)


def dumps(backup):
    return {path.name for path in (backup.path / "backups").glob("*.dump*")}


@pytest.mark.parametrize("arguments, age_hours, expected", [
    (["--if-due"], 19, 1),
    (["--if-due"], 21, 2),
    ([], 1, 2),
])
def test_backup_depends_on_age_of_last_dump(backup, arguments, age_hours, expected):
    add_dump(backup, "postgres_eski.dump", age_hours)
    assert backup(*arguments) == 0
    assert len(dumps(backup)) == expected


def test_first_backup_is_always_due(backup):
    add_dump(backup, "postgres_yarim.dump.part", 1)
    assert backup("--if-due") == 0
    assert len([name for name in dumps(backup) if name.endswith(".dump")]) == 1


def test_failed_backup_alerts_and_keeps_old_dumps(backup):
    add_dump(backup, "postgres_eski.dump", 200)
    (backup.path / "fail").touch()
    assert backup("--if-due") != 0
    assert dumps(backup) == {"postgres_eski.dump"}
    assert (backup.path / "alarm").exists()


@pytest.mark.parametrize("arguments, status", [(["--if-due"], 0), ([], 1)])
def test_only_one_backup_runs_at_a_time(backup, monkeypatch, arguments, status):
    monkeypatch.setenv("LOCK_WAIT_SECONDS", "0")
    add_dump(backup, "postgres_suren.dump.part", 0)
    with open(backup.path / "backups/backup.lock", "w") as lock:
        fcntl.flock(lock, fcntl.LOCK_EX)
        assert backup(*arguments) == status
    assert dumps(backup) == {"postgres_suren.dump.part"}
