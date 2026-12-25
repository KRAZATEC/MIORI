import time
from uuid import uuid4

import pytest

from main import Item, Operation, Project, Store


def test_assignments(tmp_path):
    s = Store(tmp_path / "test")
    p = s.read()
    p.projects.append(Project(id=uuid4(), title="Demo"))
    p.tasks.extend(
        [
            Item(id=uuid4(), title="In scope", project=p.projects[0].id),
            Item(id=uuid4(), title="Private"),
        ]
    )
    p = s.save(p)

    def op(name, **kw):
        return s.operate(Operation(op=name, **kw))

    key = str(p.projects[0].id)
    with pytest.raises(ValueError):
        op("job_add", goal="Check", key=key, engine="remote:cloud")
    task = op("job_add", goal="Review", key=key, hours=24)["id"]
    op("job_tick")
    for _ in range(100):
        item = op("jobs")["items"][0]
        if item["unread"]:
            break
        time.sleep(0.02)
    assert (
        item["state"] == "queued"
        and "In scope" in item["result"]
        and "Private" not in item["result"]
    )
    assert not op("claim")
    p.work.options.alerts = True
    p.work.options.quiet = False
    p = s.save(p)
    assert op("claim")["key"].startswith("job-")
    assert not op("claim")
    assert not op("job_tick")
    op("job_read", key=task)
    op("job_pause", key=task)
    assert op("jobs")["items"][0]["state"] == "paused"
    p.work.options.paused = True
    s.save(p)
    with pytest.raises(ValueError):
        op("job_run", key=task)
    op("job_delete", key=task)
    assert not op("jobs")["items"]


def test_cancel_delayed_result(tmp_path, monkeypatch):
    import threading

    import jobs

    s = Store(tmp_path / "delayed")
    p = s.read()
    p.projects.append(Project(id=uuid4(), title="Local"))
    p = s.save(p)
    started, finish, exited = threading.Event(), threading.Event(), threading.Event()

    def delayed(row, tasks):
        started.set()
        assert finish.wait(5)
        return "Late result"

    original = jobs.work

    def run(*args):
        try:
            original(*args)
        finally:
            exited.set()

    monkeypatch.setattr(jobs, "generate", delayed)
    monkeypatch.setattr(jobs, "work", run)
    op = s.operate
    key = op(
        Operation(
            op="job_add",
            key=str(p.projects[0].id),
            goal="Prepare",
            engine="local:small",
        )
    )["id"]
    op(Operation(op="job_tick"))
    assert started.wait(4)
    assert op(Operation(op="job_tick")) == {}
    op(Operation(op="job_pause", key=key))
    finish.set()
    assert exited.wait(4)
    item = op(Operation(op="jobs"))["items"][0]
    assert item["state"] == "paused" and not item["result"]
    p.projects.clear()
    s.save(p)
    assert not op(Operation(op="jobs"))["items"]


def test_local_only_model(monkeypatch):
    import jobs

    class Remote:
        status = 200

        def __init__(self, host, port, timeout):
            assert host == "127.0.0.1" and port == 11434

        def request(self, method, path):
            assert (method, path) == ("GET", "/api/tags")

        def getresponse(self):
            return self

        def read(self, size):
            return b'{"models":[{"name":"alias","remote_host":"remote"}]}'

        def close(self):
            pass

    monkeypatch.setattr(jobs.http.client, "HTTPConnection", Remote)
    with pytest.raises(ValueError):
        jobs.generate({"model": "alias"}, [])


def test_project_reference(tmp_path, monkeypatch):
    import jobs
    from main import Record, parse_feed

    assert (
        parse_feed("Rust releases", b'[{"name":"1.2.0"},{"name":"../bad"}]')[0]["url"]
        == "https://github.com/rust-lang/rust/releases/tag/1.2.0"
    )
    assert parse_feed(
        "Robotics",
        b"<rss><item><title>robotics</title><link>https://arxiv.org/abs/1</link></item></rss>",
    )
    s = Store(tmp_path / "reference")
    p = s.read()
    project = Project(id=uuid4(), title="Demo")
    p.projects.append(project)
    note = Record(
        id=uuid4(),
        title="Reference",
        text="Scoped note",
        kind="Note",
        updated=1,
        project=project.id,
    )
    private = Record(
        id=uuid4(), title="Preference", kind="Memory", updated=1, project=project.id
    )
    p.work.records.extend([note, private])
    p = s.save(p)
    op = s.operate

    def add(ref):
        return op(
            Operation(
                op="job_add",
                goal="Review",
                engine="example:1",
                key=str(project.id),
                reference=ref,
            )
        )

    with pytest.raises(ValueError):
        add(private.id)
    key = add(note.id)["id"]
    monkeypatch.setattr(jobs, "generate", lambda row, tasks: row["note"]["text"])
    for i in range(11):
        op(Operation(op="job_run", key=key))
        assert op(Operation(op="job_tick"))["started"]
        for _ in range(200):
            if op(Operation(op="jobs"))["items"][0]["state"] == "complete":
                break
            time.sleep(0.01)
    history = op(Operation(op="job_log", key=key))["runs"]
    assert len(history) == 10 and history[0]["result"] == "Scoped note"
    p.work.records = []
    s.save(p)
    assert op(Operation(op="jobs"))["items"][0]["state"] == "paused"
    op(Operation(op="job_delete", key=key))
    with s.open() as db:
        assert not db.execute("SELECT 1 FROM job_results").fetchone()


def test_threaded_question(tmp_path, monkeypatch):
    import jobs

    s = Store(tmp_path / "questions")
    p = s.read()
    project = Project(id=uuid4(), title="Example")
    p.projects.append(project)
    s.save(p)
    op = s.operate
    task = op(
        Operation(
            op="job_add",
            goal="Draft",
            engine="test:tiny",
            key=str(project.id),
            hours=24,
            first_run=int(time.time() * 1000) + 86400000,
        )
    )["id"]
    assert not op(Operation(op="job_tick"))
    op(Operation(op="job_run", key=task))
    monkeypatch.setattr(
        jobs,
        "generate",
        lambda r, t: (
            "QUESTION: Audience?"
            if not r["reply"]
            else r["thread"][-1]["result"] + " " + r["reply"]
        ),
    )

    def execute():
        assert op(Operation(op="job_tick"))["started"]
        for _ in range(150):
            row = op(Operation(op="jobs"))["items"][0]
            if row["unread"]:
                return row
            time.sleep(0.01)
        raise AssertionError()

    assert execute()["state"] == "waiting"
    with pytest.raises(ValueError):
        op(Operation(op="job_reply", key=task, goal="password test"))
    op(Operation(op="job_reply", key=task, goal="Developers"))
    with pytest.raises(ValueError):
        op(Operation(op="job_reply", key=task, goal="Duplicate"))
    assert execute()["result"].endswith("Developers")
    assert op(Operation(op="job_log", key=task))["runs"][0]["reply"] == "Developers"
