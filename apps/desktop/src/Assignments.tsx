import { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { operate, sensitive, device, make } from "./work";
import { type Profile } from "./model";

type Job = {
  id: string;
  project: string;
  goal: string;
  reference: string | null;
  model: string;
  state: string;
  due: number;
  hours: number;
  result: string;
  unread: number;
};
export function Assignments({
  p,
  save,
}: {
  p: Profile;
  save: (c: Partial<Profile>, m?: string) => Promise<boolean>;
}) {
  const [first, schedule] = useState("");
  const [reference, link] = useState(""),
    [history, view] = useState<{
      key: string;
      runs: { at: number; reply?: string; result: string }[];
    }>();
  const notes = p.work.records.filter(
    (r) =>
      r.project === project && ["Note", "Draft", "Decision"].includes(r.kind),
  );
  async function past(key: string) {
    if (history?.key === key) {
      view(undefined);
      return;
    }
    try {
      const { runs } = await operate<{
        runs: { at: number; reply?: string; result: string }[];
      }>("job_log", p.version, { key });
      view({ key, runs });
    } catch {
      warn("Run history unavailable.");
    }
  }
  async function archive(j: Job) {
    lock(true);
    try {
      const note = make(
        "Draft",
        j.goal.slice(0, 235),
        j.result,
        "Assignment result",
      );
      note.project = j.project;
      if (
        !(await save(
          { work: { ...p.work, records: [...p.work.records, note] } },
          "Saved as a project draft",
        ))
      )
        warn("Could not save draft.");
    } finally {
      lock(false);
    }
  }
  async function mail(j: Job) {
    lock(true);
    try {
      warn(await device("mail_draft", j.result));
    } catch (e) {
      warn(String(e));
    } finally {
      lock(false);
    }
  }
  const [items, list] = useState<Job[]>([]),
    [goal, describe] = useState(""),
    [engine, choose] = useState("brief"),
    [project, select] = useState(""),
    [hours, repeat] = useState(0),
    [local, models] = useState<string[]>([]),
    [error, warn] = useState(""),
    [busy, lock] = useState(false),
    [serial, reload] = useState(0),
    [remove, confirm] = useState("");
  useEffect(() => {
    let ended = false,
      id = 0;
    async function refresh() {
      try {
        if (!document.hidden) {
          const data = await operate<{ items: Job[] }>("jobs", p.version);
          if (!ended) list(data.items);
        }
      } catch {
        if (!ended)
          warn("Could not refresh assignments. Reopen Mission Control.");
      }
      if (!ended) id = window.setTimeout(refresh, 5000);
    }
    void refresh();
    return () => {
      ended = true;
      clearTimeout(id);
    };
  }, [p.version, serial]);
  const paused = p.work.options.paused;
  async function act(op: string, key: string) {
    lock(true);
    warn("");
    try {
      await operate(
        op,
        p.version,
        op === "job_add"
          ? {
              key,
              goal: goal.trim(),
              first_run: first ? new Date(first).getTime() : 0,
              engine,
              hours,
              reference: engine === "brief" ? null : reference || null,
            }
          : { key },
      );
      if (op === "job_add") {
        describe("");
        schedule("");
        link("");
      }
      view(undefined);
      confirm("");
      reload((n) => n + 1);
    } catch {
      warn(
        "Could not update this assignment. Check the project, instructions and 20 assignment limit.",
      );
    } finally {
      lock(false);
    }
  }
  return (
    <section className="card fields">
      <header>
        <h2>Assignment inbox</h2>
        <span>{items.filter((j) => j.unread).length} new</span>
      </header>
      <small>
        While MIORI is running, each assignment uses one project's tasks. The
        local brief lists progress and deadlines. Choose Ollama for custom
        instructions. Review the last ten runs or save a result as a project
        draft. Export creates an unsent email file in Documents/MIORI.
      </small>
      <div className="line">
        <select
          aria-label="Assignment project"
          value={project}
          onChange={(e) => {
            select(e.target.value);
            link("");
          }}
        >
          <option value="">Choose project</option>
          {p.projects.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </select>
        <select
          aria-label="Assignment engine"
          value={engine}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="brief">Progress brief</option>
          {local.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
        <button
          className="chip"
          disabled={paused}
          onClick={async () => {
            try {
              const names = await invoke<string[]>("list_models");
              models(names);
              choose(names[0] || "brief");
              warn(names.length ? "" : "No local models installed.");
            } catch {
              warn("Start Ollama to use a local model.");
            }
          }}
        >
          Load local models
        </button>
        <select
          aria-label="Assignment schedule"
          value={hours}
          onChange={(e) => repeat(Number(e.target.value))}
        >
          {["Once", "Hourly", "Daily", "Weekly"].map((t, i) => (
            <option key={t} value={[0, 1, 24, 168][i]}>
              {t}
            </option>
          ))}
        </select>
      </div>
      {engine !== "brief" && project && (
        <label>
          Include a project reference in each local run (first 3,000 characters)
          <select
            aria-label="Reference note"
            value={reference}
            onChange={(e) => link(e.target.value)}
          >
            <option value="">Tasks only</option>
            {notes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.kind} · {n.title}
              </option>
            ))}
          </select>
        </label>
      )}
      <label>
        First run · local time (leave empty to queue now)
        <input
          type="datetime-local"
          value={first}
          onChange={(e) => schedule(e.target.value)}
        />
      </label>
      <textarea
        aria-label="Assignment instructions"
        value={goal}
        maxLength={1000}
        placeholder={
          engine === "brief"
            ? "Name this progress brief"
            : "What should Miori prepare for this project?"
        }
        onChange={(e) => describe(e.target.value)}
      />
      {sensitive(goal) && <small>Remove sensitive information first.</small>}
      <button
        className="chip"
        disabled={paused || busy || !project || !goal.trim() || sensitive(goal)}
        onClick={() => act("job_add", project)}
      >
        Queue assignment
      </button>
      {error && <small role="alert">{error}</small>}
      {items.map((j) => (
        <article
          key={j.id}
          style={{
            overflowWrap: "anywhere",
            borderTop: "1px solid #494160",
            paddingTop: 14,
          }}
        >
          <strong>
            {j.unread ? "✦ " : ""}
            {j.goal}
          </strong>
          <p>
            {p.projects.find((t) => t.id === j.project)?.title} · {j.model} ·{" "}
            {j.state} {j.hours ? " · every " + j.hours + "h" : ""}
            {j.state === "queued"
              ? " · " + new Date(j.due).toLocaleString()
              : ""}
          </p>
          <p style={{ whiteSpace: "pre-wrap" }}>{j.result}</p>
          <Thread job={j} update={() => reload((n) => n + 1)} />
          {j.reference && (
            <small>
              Using {p.work.records.find((r) => r.id === j.reference)?.title}
            </small>
          )}
          {history?.key === j.id && (
            <div>
              {history.runs.length === 0
                ? "No archived runs yet."
                : history.runs.map((r, i) => (
                    <details key={i}>
                      <summary>{new Date(r.at).toLocaleString()}</summary>
                      {r.reply && <p>You · {r.reply}</p>}
                      <p style={{ whiteSpace: "pre-wrap" }}>{r.result}</p>
                    </details>
                  ))}
            </div>
          )}
          <div className="line">
            {j.result && (
              <>
                <button className="chip" onClick={() => past(j.id)}>
                  {history?.key === j.id ? "Hide history" : "Run history"}
                </button>
                <button
                  disabled={busy || paused}
                  className="chip"
                  onClick={() => archive(j)}
                >
                  Save project draft
                </button>
                <button
                  className="chip"
                  disabled={busy || paused || !p.work.options.desktop}
                  title="Enable Desktop actions for local file export"
                  onClick={() => mail(j)}
                >
                  Export unsent email
                </button>
              </>
            )}
            {!!j.unread && (
              <button
                className="chip"
                disabled={busy}
                onClick={() => act("job_read", j.id)}
              >
                Mark read
              </button>
            )}
            {["running", "queued"].includes(j.state) && (
              <button
                className="chip"
                disabled={busy}
                onClick={() => act("job_pause", j.id)}
              >
                Pause
              </button>
            )}
            <button
              className="chip"
              disabled={busy || paused || j.state === "running"}
              onClick={() => act("job_run", j.id)}
            >
              Run now
            </button>
            {j.result && j.model !== "brief" && (
              <button
                className="chip"
                onClick={() => {
                  select(j.project);
                  link(j.reference || "");
                  models((prev) => Array.from(new Set([...prev, j.model])));
                  choose(j.model);
                  repeat(0);
                  describe(
                    j.goal.slice(0, 250) +
                      "\nPrevious result: " +
                      j.result.slice(-440) +
                      "\nFollow-up: ",
                  );
                }}
              >
                Branch into new assignment
              </button>
            )}
            <button
              className="chip"
              disabled={busy}
              onClick={() =>
                remove === j.id ? act("job_delete", j.id) : confirm(j.id)
              }
            >
              {remove === j.id ? "Confirm removal" : "Remove"}
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}

export function InboxLink({
  open,
  version,
}: {
  open: () => void;
  version: number;
}) {
  const [count, set] = useState(0);
  useEffect(() => {
    let disposed = false,
      id = 0;
    async function check() {
      if (!document.hidden) {
        try {
          const value = await operate<{ items: Job[] }>("jobs", version);
          if (!disposed) set(value.items.filter((j) => j.unread).length);
        } catch {
          if (!disposed) set(0);
        }
      }
      if (!disposed) id = window.setTimeout(check, 20000);
    }
    void check();
    return () => {
      disposed = true;
      clearTimeout(id);
    };
  }, [version]);
  return count ? (
    <button className="dueStrip" onClick={open}>
      ✦ {count} new assignment {count === 1 ? "result" : "results"} · Open inbox
    </button>
  ) : null;
}

function Thread({ job, update }: { job: Job; update: () => void }) {
  const [text, write] = useState(""),
    [busy, lock] = useState(false),
    [message, report] = useState("");
  if (
    !job.result ||
    job.model === "brief" ||
    job.state === "running" ||
    job.state === "paused"
  )
    return null;
  async function send() {
    lock(true);
    try {
      await operate("job_reply", 0, { key: job.id, goal: text.trim() });
      write("");
      report("Reply queued locally.");
      update();
    } catch {
      report("Unable to queue. Check pending replies and pause settings.");
    } finally {
      lock(false);
    }
  }
  return (
    <div>
      <div className="line">
        <input
          aria-label="Reply to assignment"
          placeholder={
            job.state === "waiting"
              ? "Miori needs your answer…"
              : "Continue this assignment…"
          }
          value={text}
          onChange={(e) => write(e.target.value)}
          maxLength={1000}
        />
        <button
          className="chip"
          disabled={!text.trim() || sensitive(text) || busy}
          onClick={send}
        >
          Reply
        </button>
      </div>
      {message && <small>{message}</small>}
    </div>
  );
}
export function PetInbox({ back }: { back: () => void }) {
  const [rows, set] = useState<Job[]>([]),
    [selected, select] = useState(""),
    [error, warn] = useState(""),
    [version, reload] = useState(0);
  useEffect(() => {
    let active = true;
    async function poll() {
      try {
        const { items } = await operate<{ items: Job[] }>("jobs", 0);
        if (active) set(items.filter((j) => j.result));
      } catch {
        if (active) warn("Inbox unavailable");
      }
    }
    void poll();
    const id = setInterval(poll, 5000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [version]);
  const current = rows.find((j) => j.id === selected);
  return (
    <div className="qmenu inbox">
      <button onClick={() => (current ? select("") : back())}>
        ‹ {current ? "Results" : "Back"}
      </button>
      {error ||
        (!rows.length ? (
          "No results yet. Create an assignment in Mission Control."
        ) : current ? (
          <>
            <strong>{current.goal}</strong>
            <div style={{ whiteSpace: "pre-wrap" }}>{current.result}</div>
            <Thread
              key={current.id}
              job={current}
              update={() => reload((v) => v + 1)}
            />
          </>
        ) : (
          rows.map((j) => (
            <button
              key={j.id}
              onClick={() => {
                select(j.id);
                if (j.unread)
                  void operate("job_read", 0, { key: j.id })
                    .then(() => reload((v) => v + 1))
                    .catch(() => warn("Could not mark as read."));
              }}
            >
              {j.unread ? "✦ " : ""}
              {j.state === "waiting" ? "Question · " : ""}
              {j.goal.slice(0, 60)}
            </button>
          ))
        ))}
    </div>
  );
}
