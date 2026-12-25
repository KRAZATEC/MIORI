from profile_backup import backup, restore
from contextlib import closing
import sqlite3
import pytest


def test_recovery(tmp_path):
    path = tmp_path / "data.db"
    with closing(sqlite3.connect(path)) as db:
        db.executescript("""CREATE TABLE profile(id INTEGER, version INTEGER);
        CREATE TABLE settings(owner INTEGER,snapshot TEXT);
        INSERT INTO profile VALUES(1,1);
        INSERT INTO settings VALUES(1,'{"version":1}'); PRAGMA user_version=2;""")
    snapshot = backup(path, tmp_path / "copies")
    assert restore(snapshot, path, lambda *_: False) is None
    assert restore(snapshot, path, lambda *_: True).exists()
    snapshot.write_bytes(b"corrupted")
    with pytest.raises((ValueError, sqlite3.DatabaseError)):
        restore(snapshot, path, lambda *_: True)
