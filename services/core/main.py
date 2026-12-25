import hashlib
import http.client
import ipaddress
import itertools
import json
import re
import secrets
import socket
import sqlite3
import ssl
import sys
import threading
import time
import xml.etree.ElementTree as ET
from contextlib import closing
from datetime import date
from pathlib import Path
from typing import Literal
from urllib.parse import urlsplit
from uuid import UUID

import uvicorn
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, model_validator

import jobs


class DTO(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Settings(DTO):
    name: str = Field(default="", max_length=40)
    motion: bool = False
    pinned: bool = True
    visible: bool = False
    size: int = Field(default=320, ge=200, le=540)
    scale: int = Field(default=100, ge=90, le=125)


class Record(DTO):
    id: UUID
    kind: Literal[
        "Memory", "Note", "Card", "Decision", "Milestone", "Habit", "Draft", "Source"
    ]
    title: str = Field(min_length=1, max_length=240)
    text: str = Field(default="", max_length=12000)
    origin: str = Field(default="Manual", max_length=600)
    project: UUID | None = None
    pinned: bool = False
    updated: int = Field(ge=0)
    expires: int | None = None
    interval: int = Field(default=0, ge=0, le=365)
    dates: list[date] = Field(default_factory=list, max_length=4000)

    @model_validator(mode="after")
    def sensitive(self):
        if self.kind == "Memory" and re.search(
            r"(?i)\b(password|secret|bearer|api[ _-]?key|token|private key|passcode|ssn)\b|sk-[\w-]{12,}",
            self.title + " " + self.text,
        ):
            raise ValueError("Sensitive memory")
        return self


class Block(DTO):
    id: UUID
    title: str = Field(min_length=1, max_length=240)
    start: int = Field(ge=0, lt=253402300800000)
    minutes: int = Field(ge=5, le=720)
    task: UUID | None = None


class Options(DTO):
    paused: bool = False
    alerts: bool = False
    quiet: bool = True
    speech: bool = False
    routine: bool = False
    desktop: bool = False
    topic: str = Field(default="", max_length=100)
    feed: Literal[
        "NASA",
        "AI papers",
        "Python releases",
        "Robotics",
        "Machine learning",
        "Rust releases",
        "Node releases",
    ] = "NASA"
    daily: bool = False
    history: bool = False


class Workspace(DTO):
    records: list[Record] = Field(default_factory=list, max_length=2000)
    blocks: list[Block] = Field(default_factory=list, max_length=1000)
    options: Options = Options()
    history: list[str] = Field(default_factory=list, max_length=100)

    @model_validator(mode="after")
    def valid(self):
        if len({r.id for r in self.records}) != len(self.records):
            raise ValueError("Duplicate record")
        if len({r.id for r in self.blocks}) != len(self.blocks):
            raise ValueError("Duplicate block")
        slots = sorted(self.blocks, key=lambda b: b.start)
        if any(
            a.start + a.minutes * 60000 > b.start for a, b in itertools.pairwise(slots)
        ):
            raise ValueError("Overlap")
        if len(self.model_dump_json().encode()) > 2400000:
            raise ValueError("Storage limit")
        if not self.options.history and self.history:
            raise ValueError("History disabled")
        return self


class Item(DTO):
    started: bool = False
    minutes: int = Field(default=30, ge=5, le=480)
    after: UUID | None = None
    id: UUID
    title: str = Field(min_length=1, max_length=200)
    done: bool = False
    due: date | None = None
    project: UUID | None = None
    priority: Literal["Normal", "High", "Low"] = "Normal"
    remind: int | None = Field(default=None, gt=0, lt=253402300800000)
    repeat: Literal["Once", "Daily", "Weekly"] = "Once"


class Timer(DTO):
    minutes: int = Field(default=25, ge=1, le=180)
    end: int | None = Field(default=None, gt=0, lt=253402300800000)
    left: int | None = Field(default=None, ge=0, le=10800000)
    task: UUID | None = None


class Project(DTO):
    id: UUID
    title: str = Field(min_length=1, max_length=80)


class Profile(DTO):
    work: Workspace = Workspace()
    version: int = Field(default=0, ge=0)
    settings: Settings = Settings()
    tasks: list[Item] = Field(default_factory=list, max_length=2000)
    projects: list[Project] = Field(default_factory=list, max_length=200)
    timer: Timer = Timer()

    @model_validator(mode="after")
    def validate_links(self):
        ids = {p.id for p in self.projects}
        tasks = {t.id for t in self.tasks}
        if len(ids) != len(self.projects) or len(tasks) != len(self.tasks):
            raise ValueError("Duplicate identifier")
        if any(t.project and t.project not in ids for t in self.tasks):
            raise ValueError("Unknown project")
        if self.timer.task and self.timer.task not in tasks:
            raise ValueError("Unknown focus task")
        deps = {t.id: t.after for t in self.tasks}
        for t in self.tasks:
            seen = set()
            cur = t.after
            while cur:
                if cur in seen or cur not in deps:
                    raise ValueError("Invalid dependency")
                seen.add(cur)
                cur = deps[cur]
        if any(r.project and r.project not in ids for r in self.work.records):
            raise ValueError("Unknown record project")
        return self


class Event(DTO):
    schema_version: Literal[1] = 1
    kind: Literal["profile.updated"] = "profile.updated"
    version: int
    timestamp: int


FEEDS = {
    "Robotics": ("rss.arxiv.org", "/rss/cs.RO"),
    "Machine learning": ("rss.arxiv.org", "/rss/cs.LG"),
    "Rust releases": ("api.github.com", "/repos/rust-lang/rust/tags?per_page=20"),
    "Node releases": ("api.github.com", "/repos/nodejs/node/tags?per_page=20"),
    "NASA": ("www.nasa.gov", "/feed/"),
    "AI papers": ("rss.arxiv.org", "/rss/cs.AI"),
    "Python releases": ("api.github.com", "/repos/python/cpython/tags?per_page=20"),
}


def parse_feed(source, raw):
    if (
        len(raw) > 1500000
        or b"<!DOCTYPE"
        in re.sub(rb"<!\[CDATA\[.*?\]\]>", b"", raw, flags=re.DOTALL).upper()
        or b"<!ENTITY" in raw.upper()
        or b"\x00" in raw
    ):
        raise ValueError("Invalid feed")
    if source in {"Rust releases", "Python releases", "Node releases"}:
        repo = {
            "Rust releases": "rust-lang/rust",
            "Node releases": "nodejs/node",
            "Python releases": "python/cpython",
        }[source]
        candidates = [
            (
                v["name"],
                "https://github.com/" + repo + "/releases/tag/" + v["name"],
                "",
            )
            for v in json.loads(raw)
            if re.fullmatch(r"[A-Za-z0-9._-]{1,96}", v["name"])
        ]
    else:
        candidates = [
            (i.findtext("title", ""), i.findtext("link", ""), i.findtext("pubDate", ""))
            for i in ET.fromstring(raw).iter("item")
        ]
    result = []
    seen = set()
    for title, link, published in candidates:
        title = " ".join(title.split())[:220]
        url = urlsplit(link)
        if (
            not title
            or title.casefold() in seen
            or url.scheme != "https"
            or url.netloc
            not in {
                "NASA": {"www.nasa.gov", "science.nasa.gov"},
                "AI papers": {"arxiv.org"},
                "Python releases": {"github.com"},
                "Rust releases": {"github.com"},
                "Node releases": {"github.com"},
                "Machine learning": {"arxiv.org"},
                "Robotics": {"arxiv.org"},
            }[source]
        ):
            continue
        clean = "https://" + url.netloc + url.path
        if len(clean) > 560 or clean in seen:
            continue
        seen.update([clean, title.casefold()])
        result.append({"title": title, "url": clean, "published": published[:60]})
    return result[:40]


def download(source):
    host, path = FEEDS[source]
    ip = socket.gethostbyname(host)
    if not ipaddress.ip_address(ip).is_global:
        raise ValueError("Blocked address")
    conn = http.client.HTTPSConnection(
        host, timeout=8, context=ssl.create_default_context()
    )
    try:
        conn.sock = conn._context.wrap_socket(
            socket.create_connection((ip, 443), 8), server_hostname=host
        )
        conn.request(
            "GET", path, headers={"User-Agent": "MIORI/0.2 personal feed reader"}
        )
        r = conn.getresponse()
        if r.status != 200:
            raise ValueError("Source unavailable")
        return parse_feed(source, r.read(1500001))
    finally:
        conn.close()


class ProposedTask(DTO):
    tool: Literal["tasks.create"]
    title: str = Field(min_length=1, max_length=200)
    minutes: int = Field(ge=5, le=480, strict=True)


class Operation(DTO):
    reference: UUID | None = None
    first_run: int = Field(default=0, ge=0, lt=253402300800000)
    goal: str = Field(default="", max_length=1000)
    engine: str = Field(default="brief", max_length=128)
    hours: Literal[0, 1, 24, 168] = 0
    steps: list[ProposedTask] = Field(default_factory=list, max_length=8)
    op: Literal[
        "jobs",
        "job_reply",
        "job_log",
        "job_add",
        "job_read",
        "job_pause",
        "job_run",
        "job_delete",
        "job_tick",
        "memory_search",
        "propose",
        "audit",
        "backup",
        "delete_backup",
        "restore",
        "preview",
        "approve",
        "decline",
        "radar",
        "claim",
        "reported",
        "report",
        "cancel",
        "record",
    ]
    version: int = Field(default=0, ge=0)
    blocks: list[Block] = Field(default_factory=list, max_length=1000)
    key: str = Field(default="", max_length=128)
    status: Literal[
        "submitted", "shown", "failed", "declined", "requested", "saved", "stopped"
    ] = "failed"
    action: Literal[
        "report",
        "folder",
        "calculator",
        "voice",
        "model",
        "radar",
        "alert",
        "archive",
        "inventory",
        "github",
        "calendar",
        "studio",
        "briefing",
        "mail_draft",
    ] = "model"


def audit(db, stamp, action, status, target=""):
    db.execute(
        "INSERT INTO log(at,action,status,target) VALUES(?,?,?,?)",
        (stamp, action, status, str(target)),
    )
    db.execute("DELETE FROM log WHERE id<=(SELECT max(id)-500 FROM log)")


def snapshot(db, p, now):
    content = p.model_dump_json()
    digest = hashlib.sha256(content.encode()).hexdigest()
    db.execute(
        "INSERT INTO backups VALUES(?,?,?,?)",
        (secrets.token_hex(10), now, digest, content),
    )


def delta(db, old, new, now):
    for key in ["tasks", "projects", "records", "blocks"]:

        def index(p, key=key):
            return {
                i.id: i
                for i in getattr(p.work if key in ("records", "blocks") else p, key)
            }

        a, b = index(old), index(new)
        for k in a.keys() | b.keys():
            if a.get(k) != b.get(k):
                item = b.get(k) or a[k]
                label = getattr(item, "kind", key)
                action = (
                    "create" if k not in a else "remove" if k not in b else "update"
                )
                if key == "tasks" and k in b and k in a and b[k].done and not a[k].done:
                    action = "complete"
                audit(db, now, label + "." + action, "verified", k)
    if old.timer.end and old.timer.end <= now and old.timer.end != new.timer.end:
        db.execute(
            "INSERT OR IGNORE INTO sessions VALUES(?,?)",
            (old.timer.end, old.timer.minutes),
        )
    if old.timer != new.timer:
        audit(db, now, "focus", "verified")
    if old.settings != new.settings or old.work.options != new.work.options:
        audit(db, now, "preferences", "verified")


def write(db, old, new, now):
    new.version = old.version + 1
    text = new.model_dump_json()
    if len(text.encode()) > 3600000:
        raise ValueError("Profile full")
    db.execute("UPDATE profile SET version=?", (new.version,))
    db.execute("UPDATE settings SET snapshot=?", (text,))
    db.execute(
        "INSERT INTO outbox_events VALUES(?,1,?)",
        (new.version, Event(version=new.version, timestamp=now).model_dump_json()),
    )
    actual = Profile.model_validate_json(
        db.execute("SELECT snapshot FROM settings").fetchone()[0]
    )
    if actual != new:
        raise ValueError("Readback failed")
    if old.work.records != actual.work.records:
        index_memory(db, actual)
    db.execute("DELETE FROM approvals")
    db.execute("DELETE FROM outbox_events WHERE version<=?", (new.version - 1000,))
    jobs.reconcile(db, actual)
    delta(db, old, actual, now)
    return actual


def index_memory(db, p):
    db.execute("DELETE FROM memory_search")
    db.executemany(
        "INSERT INTO memory_search(id,title,body) VALUES(?,?,?)",
        [(str(r.id), r.title, r.text) for r in p.work.records if r.kind == "Memory"],
    )


class Store:
    def __init__(self, path, clock=time.time):
        self.path = Path(path)
        self.clock = clock
        with closing(self.open()) as db, db:
            db.execute("PRAGMA journal_mode=WAL")
            version = db.execute("PRAGMA user_version").fetchone()[0]
            if version > 2:
                raise RuntimeError("Unsupported schema")
            if version == 0:
                db.executescript("""
                BEGIN IMMEDIATE;
                CREATE TABLE profile(id INTEGER PRIMARY KEY CHECK(id=1),version INTEGER NOT NULL);
                INSERT INTO profile VALUES(1,0);
                CREATE TABLE settings(owner INTEGER PRIMARY KEY REFERENCES profile(id),snapshot TEXT NOT NULL);
                CREATE TABLE outbox_events(version INTEGER PRIMARY KEY,owner INTEGER REFERENCES profile(id),event TEXT NOT NULL);
                PRAGMA user_version=1;""")
                db.execute(
                    "INSERT INTO settings VALUES(1,?)", (Profile().model_dump_json(),)
                )
                db.commit()
            if version < 2:
                prior = self.current(db)
                db.executescript("""
                BEGIN IMMEDIATE;
                CREATE TABLE log(id INTEGER PRIMARY KEY AUTOINCREMENT,at INTEGER,action TEXT,status TEXT,target TEXT);
                CREATE TABLE approvals(key TEXT PRIMARY KEY,at INTEGER,version INTEGER,kind TEXT,payload TEXT);
                CREATE TABLE backups(key TEXT PRIMARY KEY,at INTEGER,digest TEXT,content TEXT);
                CREATE TABLE alerts(key TEXT PRIMARY KEY,at INTEGER,state TEXT);
                CREATE TABLE feeds(source TEXT PRIMARY KEY,at INTEGER,state TEXT,items TEXT);
                PRAGMA user_version=2;""")
                if version == 1:
                    snapshot(db, prior, int(clock() * 1000))
            db.execute(
                "CREATE TABLE IF NOT EXISTS sessions(ended INTEGER PRIMARY KEY,minutes INTEGER NOT NULL)"
            )
            db.execute(
                "CREATE VIRTUAL TABLE IF NOT EXISTS memory_search USING fts5(id UNINDEXED,title,body,tokenize='unicode61')"
            )
            jobs.install(db)
            index_memory(db, self.current(db))
            db.execute("DELETE FROM approvals")
            db.execute("UPDATE feeds SET state='interrupted' WHERE state='checking'")

    def open(self):
        db = sqlite3.connect(self.path, timeout=3)
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("PRAGMA secure_delete=ON")
        db.row_factory = sqlite3.Row
        return db

    def current(self, db):
        return Profile.model_validate_json(
            db.execute("SELECT snapshot FROM settings WHERE owner=1").fetchone()[0]
        )

    def read(self):
        with closing(self.open()) as db:
            return self.current(db)

    def save(self, data):
        with closing(self.open()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            old = self.current(db)
            if data.version != old.version:
                return None
            if data.work.blocks != old.work.blocks:
                raise ValueError("Approval required")
            return write(db, old, data, int(self.clock() * 1000))

    def operate(self, q):
        now = int(self.clock() * 1000)
        with closing(self.open()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            p = self.current(db)
            opts = p.work.options
            db.execute("DELETE FROM approvals WHERE at<=?", (now - 120000,))
            if q.op.startswith("job"):
                return jobs.operate(self, db, p, q, now, audit)
            if q.op == "memory_search":
                words = re.findall(r"\w+", q.key)[:10]
                current = {
                    str(r.id): r
                    for r in p.work.records
                    if r.kind == "Memory" and (not r.expires or r.expires > now)
                }
                if words:
                    expr = " AND ".join('"' + w + '"*' for w in words)
                    ids = [
                        r[0]
                        for r in db.execute(
                            "SELECT id FROM memory_search WHERE memory_search MATCH ? ORDER BY bm25(memory_search,0,4,1)",
                            (expr,),
                        )
                        if r[0] in current
                    ]
                else:
                    ids = sorted(
                        current, key=lambda k: current[k].updated, reverse=True
                    )
                ids.sort(key=lambda k: not current[k].pinned)
                return {"ids": ids[:40]}
            if q.op == "audit":
                return {
                    "log": [
                        dict(x)
                        for x in db.execute(
                            "SELECT * FROM log ORDER BY id DESC LIMIT 100"
                        )
                    ],
                    "sessions": [
                        dict(s)
                        for s in db.execute(
                            "SELECT * FROM sessions ORDER BY ended DESC LIMIT 100"
                        )
                    ],
                    "backups": [
                        dict(x)
                        for x in db.execute(
                            "SELECT key,at,digest FROM backups ORDER BY at DESC"
                        )
                    ],
                    "feeds": [dict(x) for x in db.execute("SELECT * FROM feeds")],
                }
            if q.op == "claim":
                hour = time.localtime(now / 1000).tm_hour
                if (
                    opts.paused
                    or not opts.alerts
                    or (opts.quiet and (hour >= 22 or hour < 7))
                ):
                    return {}
                events = [
                    (str(t.id), t.remind) for t in p.tasks if not t.done and t.remind
                ] + [("focus", p.timer.end)]
                events.extend(
                    ("job-" + r["id"], r["updated"])
                    for r in db.execute(
                        "SELECT id,updated FROM assignments WHERE unread=1 AND state IN ('queued','complete','failed','waiting')"
                    )
                )
                for target, due in sorted(events, key=lambda e: e[1] or 0):
                    if not due or due > now:
                        continue
                    key = f"{target}:{due}"
                    row = db.execute(
                        "SELECT * FROM alerts WHERE key=?", (key,)
                    ).fetchone()
                    if row and (row["state"] != "leased" or now - row["at"] < 90000):
                        continue
                    db.execute(
                        "INSERT OR REPLACE INTO alerts VALUES(?,?,'leased')", (key, now)
                    )
                    return {"key": key, "focus": target == "focus"}
                return {}
            if q.op == "reported":
                if db.execute(
                    "UPDATE alerts SET state=? WHERE key=? AND state='leased'",
                    (q.status, q.key),
                ).rowcount:
                    audit(db, now, "alert", q.status, q.key)
                return {}
            if q.op == "record":
                audit(db, now, q.action, q.status)
                return {}
            if q.version != p.version:
                return None
            if q.op == "backup":
                if db.execute("SELECT COUNT(*) FROM backups").fetchone()[0] >= 20:
                    raise ValueError("Backup limit")
                snapshot(db, p, now)
                audit(db, now, "backup", "saved")
                return {"saved": True}
            if q.op == "propose":
                if (
                    opts.paused
                    or not q.steps
                    or q.blocks
                    or len(p.tasks) + len(q.steps) > 2000
                ):
                    raise ValueError("Invalid proposal")
                proposal = [
                    Item(
                        id=UUID(bytes=secrets.token_bytes(16), version=4),
                        title=step.title,
                        minutes=step.minutes,
                    ).model_dump(mode="json")
                    for step in q.steps
                ]
                key = secrets.token_hex(24)
                db.execute(
                    "INSERT INTO approvals VALUES(?,?,?,?,?)",
                    (key, now, p.version, "propose", json.dumps(proposal)),
                )
                audit(db, now, "tasks.proposal", "awaiting approval")
                return {"key": key, "expires": now + 120000, "tasks": proposal}
            if q.op in ("preview", "restore", "delete_backup"):
                if opts.paused:
                    raise ValueError("Paused")
                if q.op == "preview":
                    revised = p.work.model_dump()
                    revised["blocks"] = q.blocks
                    Workspace.model_validate(revised)
                    payload = json.dumps([b.model_dump(mode="json") for b in q.blocks])
                else:
                    row = db.execute(
                        "SELECT * FROM backups WHERE key=?", (q.key,)
                    ).fetchone()
                    if not row:
                        raise ValueError("Missing backup")
                    payload = q.key
                key = secrets.token_hex(24)
                db.execute(
                    "INSERT INTO approvals VALUES(?,?,?,?,?)",
                    (key, now, p.version, q.op, payload),
                )
                audit(db, now, q.op, "awaiting approval")
                return {"key": key, "expires": now + 120000}
            if q.op in ("approve", "decline"):
                row = db.execute(
                    "SELECT * FROM approvals WHERE key=?", (q.key,)
                ).fetchone()
                if (
                    not row
                    or row["version"] != p.version
                    or q.blocks
                    or q.steps
                    or opts.paused
                ):
                    raise ValueError("Invalid approval")
                db.execute("DELETE FROM approvals WHERE key=?", (q.key,))
                kind = row["kind"]
                if q.op == "decline":
                    audit(db, now, kind, "declined")
                    return {"declined": True}
                if kind == "delete_backup":
                    db.execute("DELETE FROM backups WHERE key=?", (row["payload"],))
                    audit(db, now, kind, "removed")
                    return {"removed": True}
                if kind == "propose":
                    new = p.model_copy(deep=True)
                    additions = [
                        Item.model_validate(i) for i in json.loads(row["payload"])
                    ]
                    new.tasks.extend(additions)
                    saved = write(db, p, new, now)
                    audit(db, now, "tasks.proposal", "approved")
                    return {
                        "version": saved.version,
                        "ids": [str(i.id) for i in additions],
                    }
                if kind == "restore":
                    backup = db.execute(
                        "SELECT * FROM backups WHERE key=?", (row["payload"],)
                    ).fetchone()
                    if (
                        not backup
                        or hashlib.sha256(backup["content"].encode()).hexdigest()
                        != backup["digest"]
                    ):
                        raise ValueError("Corrupt backup")
                    new = Profile.model_validate_json(backup["content"])
                    new.work.options.paused = True
                    new.work.options.desktop = False
                    new.work.options.speech = False
                    new.work.options.daily = False
                    if db.execute("SELECT count(*) FROM backups").fetchone()[0] >= 20:
                        raise ValueError("Free a backup slot first")
                    db.execute("DELETE FROM sessions")
                    snapshot(db, p, now)
                else:
                    new = p.model_copy(deep=True)
                    new.work.blocks = [
                        Block.model_validate(b) for b in json.loads(row["payload"])
                    ]
                audit(db, now, kind, "approved")
                return {"version": write(db, p, new, now).version}
            if q.op == "cancel":
                db.execute("UPDATE feeds SET state='cancelled' WHERE state='checking'")
                audit(db, now, "radar", "cancelled")
                return {}
            if q.op == "radar" and not opts.paused:
                source = opts.feed
                prior = db.execute(
                    "SELECT at FROM feeds WHERE source=?", (source,)
                ).fetchone()
                if prior and now - prior[0] < (86400000 if q.key == "daily" else 60000):
                    return {"cached": True}
                if q.key == "daily" and not opts.daily:
                    return {}
                db.execute(
                    "INSERT INTO feeds VALUES(?,?,'checking','[]') ON CONFLICT(source) DO UPDATE SET at=excluded.at,state='checking'",
                    (source, now),
                )
                threading.Thread(
                    target=self.fetch, args=(source, now), daemon=True
                ).start()
                return {"started": True}
            raise ValueError("Action unavailable")

    def fetch(self, source, stamp):
        try:
            rows = download(source)
            state = "ready" if rows else "no results"
        except (
            ValueError,
            TypeError,
            KeyError,
            OSError,
            ET.ParseError,
            http.client.HTTPException,
        ):
            rows = []
            state = "unavailable"
        with closing(self.open()) as db, db:
            db.execute("BEGIN IMMEDIATE")
            opts = self.current(db).work.options
            if opts.paused or opts.feed != source:
                state = "cancelled"
                rows = []
            if db.execute(
                "UPDATE feeds SET state=?,items=CASE WHEN ?='ready' THEN ? ELSE items END WHERE source=? AND at=? AND state='checking'",
                (state, state, json.dumps(rows), source, stamp),
            ).rowcount:
                audit(db, int(self.clock() * 1000), "radar", state)


def error(code, status):
    return JSONResponse({"schema_version": 1, "error": code}, status_code=status)


def create(store, token, host):
    app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None, version="1")

    @app.middleware("http")
    async def authenticate(request: Request, call_next):
        h = request.headers
        if (
            h.get("host") != host
            or "origin" in h
            or not secrets.compare_digest(
                h.get("authorization", "").encode(), ("Bearer " + token).encode()
            )
        ):
            return error("unauthorized", 401)
        if request.method == "PUT" and (
            not h.get("content-length", "").isdigit()
            or int(h["content-length"]) > 4000000
        ):
            return error("size", 413)
        return await call_next(request)

    @app.exception_handler(RequestValidationError)
    async def invalid(request, exc):
        return error("invalid", 422)

    @app.exception_handler(ValueError)
    async def denied(request, exc):
        return error("invalid_operation", 422)

    @app.put("/v1/operate")
    def operate(data: Operation):
        result = store.operate(data)
        return result if result is not None else error("conflict", 409)

    @app.get("/v1/health")
    def health():
        return {"version": store.read().version, "ok": True}

    @app.get("/v1/profile")
    def profile() -> Profile:
        return store.read()

    @app.put("/v1/profile", response_model=Profile)
    def update(data: Profile):
        return store.save(data) or error("conflict", 409)

    return app


def serve():
    cfg = json.loads(sys.stdin.buffer.readline(16384))
    if len(cfg["token"]) < 32:
        raise ValueError()
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    port = sock.getsockname()[1]
    app = create(
        Store(Path(cfg["dir"]) / "miori.db"), cfg["token"], f"127.0.0.1:{port}"
    )
    server = uvicorn.Server(
        uvicorn.Config(
            app,
            access_log=False,
            log_config=None,
            proxy_headers=False,
            ws="none",
            loop="asyncio",
            http="h11",
            timeout_graceful_shutdown=2,
        )
    )

    def supervise():
        while not server.started:
            time.sleep(0.01)
        print(port, flush=True)
        sys.stdin.buffer.read(1)
        server.should_exit = True

    threading.Thread(target=supervise, daemon=True).start()
    server.run(sockets=[sock])


if __name__ == "__main__":
    serve()
