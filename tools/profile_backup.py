"""Offline MIORI backup utility. Quit the desktop app before use."""

import argparse
import hashlib
import json
import os
import sqlite3
import tempfile
from contextlib import closing
from datetime import datetime
from pathlib import Path


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def validate(path):
    with closing(sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)) as db:
        db.execute("PRAGMA trusted_schema=OFF")
        if (
            db.execute("PRAGMA integrity_check").fetchall() != [("ok",)]
            or db.execute("PRAGMA foreign_key_check").fetchall()
        ):
            raise ValueError("Database failed validation")
        version = db.execute("PRAGMA user_version").fetchone()[0]
        if version not in (1, 2):
            raise ValueError("Unknown schema")
        if db.execute(
            "SELECT count(*) FROM sqlite_master WHERE type IN ('trigger','view')"
        ).fetchone()[0]:
            raise ValueError("Unexpected schema")
        row = db.execute(
            "SELECT version,snapshot FROM profile JOIN settings ON owner=id WHERE id=1"
        ).fetchone()
        if not row or json.loads(row[1]).get("version") != row[0]:
            raise ValueError("Profile version mismatch")
        return version


def manifest(path):
    return {"sha256": digest(path), "schema": validate(path), "app": "MIORI"}


def copy(source, target):
    with (
        closing(sqlite3.connect(source.as_uri() + "?mode=ro", uri=True)) as db,
        closing(sqlite3.connect(target)) as dest,
    ):
        db.backup(dest)


def backup(source, directory):
    directory.mkdir(exist_ok=True, parents=True)
    path = directory / ("MIORI-" + datetime.now().strftime("%Y%m%d-%H%M%S-%f") + ".db")
    path.touch(exist_ok=False)
    copy(source, path)
    path.with_suffix(".json").write_text(json.dumps(manifest(path), indent=2))
    return path


def restore(source, target, approve):
    if source == target or source.is_symlink() or not source.is_file():
        raise ValueError("Invalid source")
    expected = json.loads(source.with_suffix(".json").read_text())
    if expected != manifest(source):
        raise ValueError("Invalid manifest")
    if not target.is_file() or target.is_symlink():
        raise ValueError("Existing profile required")
    if any(
        Path(str(target) + suffix).exists() for suffix in ("-wal", "-shm", "-journal")
    ):
        raise ValueError("Quit MIORI and allow SQLite to close before restore")
    with tempfile.TemporaryDirectory(dir=target.parent) as temp:
        staged = Path(temp) / "validated.db"
        staged.write_bytes(source.read_bytes())
        if manifest(staged) != expected:
            raise ValueError("Staging changed")
        if not approve(source, target):
            return None
        safety = backup(target, target.parent / "Recovery")
        if any(
            Path(str(target) + suffix).exists()
            for suffix in ("-wal", "-shm", "-journal")
        ):
            raise ValueError("Profile busy")
        os.replace(staged, target)
        return safety


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=["backup", "restore"])
    parser.add_argument("path", type=Path)
    args = parser.parse_args()
    profile = Path(os.environ["LOCALAPPDATA"]) / "local.miori.desktop" / "miori.db"
    if args.operation == "backup":
        print(backup(profile, args.path.resolve()))
    else:
        saved = restore(
            args.path.resolve(),
            profile,
            lambda s, t: (
                input(f"Replace {t} with {s}? Type RESTORE to confirm. ") == "RESTORE"
            ),
        )
        print("Safety copy " + str(saved) if saved else "Cancelled")


if __name__ == "__main__":
    main()
