import { Assignments } from "./Assignments";
import { Connections } from "./Connections";
import { Channel } from "@tauri-apps/api/core";
import { useState, useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  BookOpen,
  CalendarDays,
  Radio,
  ShieldCheck,
  Sprout,
  Plus,
  Mic,
  Volume2,
  Square,
  ChevronLeft,
  ChevronRight,
  Pin,
  Activity,
  LockKeyhole,
} from "lucide-react";
import { native, dateString, type Profile } from "./model";
import {
  make,
  plan,
  grade,
  search,
  valid,
  localDay,
  sensitive,
  device,
  operate,
  type Entry,
  type Kind,
  type Block,
  type Work,
} from "./work";
import { signal, readAloud } from "./Chibi";
import "./workspace.css";
export const modules = {
  Calendar: CalendarDays,
  Study: BookOpen,
  Memory: Sprout,
  Radar: Radio,
  "Mission Control": Activity,
};
type Props = {
  page: string;
  p: Profile;
  save: (c: Partial<Profile>, m?: string) => Promise<boolean>;
  load: () => Promise<void>;
  now: number;
};
type Log = {
  id: number;
  at: number;
  action: string;
  status: string;
  target: string;
};
type Feed = { at: number; state: string; source: string; items: string };
type Result = { title: string; url: string; published: string };
type Audit = {
  sessions?: { ended: number; minutes: number }[];
  backups: { at: number; key: string; digest: string }[];
  log: Log[];
  feeds: Feed[];
};
const stamp = (n: number) =>
  new Date(n).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
const hour = (n: number) =>
  new Date(n).toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });
const dayAfter = (day: string, delta: number) => {
  const d = new Date(day + "T12:00");
  d.setDate(d.getDate() + delta);
  return localDay(+d);
};
export function Voice({
  insert,
  last,
}: {
  insert: (s: string) => void;
  last: string;
}) {
  const [state, set] = useState(""),
    [error, show] = useState("");
  const id = useRef(0);
  const [level, meter] = useState(0);
  const [deviceId, pick] = useState(""),
    [inputs, setInputs] = useState<string[]>([]);
  useEffect(() => {
    device("inputs")
      .then((r) => setInputs(JSON.parse(r)))
      .catch(() => show("Could not list inputs. Check your default device."));
  }, []);
  const stop = () => {
    id.current++;
    set("");
    signal("Idle", 0);
    void invoke("silence");
  };
  useEffect(
    () => () => {
      if (id.current % 2) {
        id.current++;
        signal("Idle", 0);
        void invoke("silence");
      }
    },
    [],
  );
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && state) stop();
      else if (e.altKey && e.key.toLowerCase() === "m" && !state && !e.repeat) {
        e.preventDefault();
        void run(true);
      }
    };
    const hide = () => {
      if (document.hidden && id.current % 2) stop();
    };
    window.addEventListener("keydown", key);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("keydown", key);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [state]);
  async function run(listen: boolean, action = "listen") {
    meter(0);
    const token = ++id.current;
    set(
      listen
        ? action === "wake"
          ? deviceId === "windows"
            ? "Listening · Say Hey Miori"
            : "Starting offline recognition…"
          : "Starting mic…"
        : "Speaking",
    );
    show("");
    try {
      const mouth = new Channel<number>();
      mouth.onmessage = (n) => {
        if (n === 252) {
          if (token === id.current)
            set("Listening · Hey Miori, list today · 55s");
          return;
        }
        if (n <= 100) {
          if (token === id.current) meter(n);
          return;
        }
        if (token === id.current)
          set(
            n === 250
              ? "Heard you · preparing mic…"
              : action === "listen"
                ? "Dictating · 12s max"
                : "Say a command now",
          );
      };
      if (listen) signal("Listening", action === "wake" ? 75000 : 12000);
      const reply = listen
        ? await invoke<string>("device", {
            action,
            text: action === "wake" ? deviceId : "",
            mouth,
          })
        : await readAloud(last, localStorage.getItem("miori-voice") || "Zira");
      if (listen && token === id.current) insert(reply);
    } catch (e) {
      if (token === id.current) show(String(e));
    } finally {
      if (token === id.current) {
        signal("Idle", 0);
        set("");
        id.current++;
      }
    }
  }
  return (
    <div className="line">
      {state && state !== "Speaking" && (
        <meter aria-label="Microphone level" min="0" max="100" value={level} />
      )}
      {state ? (
        <button className="chip" onClick={stop}>
          <Square />
          {state} · Stop
        </button>
      ) : (
        <>
          <button className="chip" onClick={() => run(true)}>
            <Mic />
            Dictate
          </button>
          <button
            className="chip"
            title="Say list today, list tasks, list reminders, list projects, focus twenty five, or remind me to take a break in ten minutes"
            onClick={() => run(true, "commands")}
          >
            Command
          </button>
          <button
            className="chip"
            title="Say Hey Miori, list today in one sentence, or pause and wait for the command prompt."
            onClick={() => run(true, "wake")}
          >
            Hey Miori · 55s
          </button>
          <select
            aria-label="Wake microphone"
            style={{ maxWidth: 190 }}
            value={deviceId}
            onChange={(e) => pick(e.target.value)}
          >
            <option value="">Wake · Default mic</option>
            {inputs.map((name, i) => (
              <option key={i} value={i}>
                {name}
              </option>
            ))}
            <option value="windows">Windows recognizer</option>
          </select>{" "}
          {last && (
            <button className="chip" onClick={() => run(false)}>
              <Volume2 />
              Read reply
            </button>
          )}
        </>
      )}
      <small role="status">
        {error || "Windows voice · review before sending"}
      </small>
    </div>
  );
}
export function Workspace({ page, p, save, load, now }: Props) {
  const work = p.work,
    opt = work.options,
    items = work.records,
    blocks = work.blocks;
  const [query, filter] = useState(""),
    [project, scope] = useState(""),
    [edit, change] = useState<Entry | null>(null),
    [revealed, flip] = useState("");
  const [day, date] = useState(localDay()),
    [slots, preview] = useState<Block[] | null>(null),
    [base, revision] = useState(p.version),
    [unplaced, explain] = useState<string[]>([]);
  const [receipts, audit] = useState<Audit>({
      log: [],
      backups: [],
      feeds: [],
    }),
    [message, info] = useState(""),
    [review, ask] = useState<{
      key: string;
      label: string;
      version: number;
      expires: number;
    } | null>(null);
  const [busy, wait] = useState(false),
    [report, exportText] = useState(""),
    [limit, capacity] = useState(8),
    [lens, capture] = useState("");
  const [remove, confirm] = useState(""),
    [kind, tab] = useState<Kind>(
      page === "Memory" ? "Memory" : page === "Projects" ? "Decision" : "Note",
    );
  const [logFilter, selectLog] = useState(""),
    [memoryOnly, showExpired] = useState(false);
  const week = Array.from({ length: 7 }, (_, i) => dayAfter(day, i));
  const feed = receipts.feeds.find((f) => f.source === opt.feed);
  const found: Result[] = JSON.parse(feed?.items || "[]");
  const words = opt.topic.toLowerCase().split(/[, ]+/).filter(Boolean);
  const matches = found
    .map((item) => ({
      ...item,
      hits: words.filter((w) => item.title.toLowerCase().includes(w)).length,
    }))
    .filter((item) => !words.length || item.hits)
    .sort((a, b) => b.hits - a.hits);
  const visible = items.filter((i) => !project || i.project === project);
  const [ranked, setRanked] = useState<{
    q: string;
    version: number;
    ids: string[];
  } | null>(null);
  useEffect(() => {
    if (!native || page !== "Memory" || !query.trim() || memoryOnly) return;
    let current = true;
    const timer = setTimeout(
      () =>
        operate<{ ids: string[] }>("memory_search", p.version, {
          key: query.slice(0, 128),
        })
          .then(({ ids }) => {
            if (current) setRanked({ q: query, version: p.version, ids });
          })
          .catch(() => {
            if (current) setRanked(null);
          }),
      180,
    );
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [page, query, memoryOnly, p.version]);
  const list =
    kind === "Memory" && !memoryOnly
      ? ranked && ranked.q === query && ranked.version === p.version
        ? ranked.ids.flatMap((id) =>
            visible.filter(
              (i) =>
                i.id === id &&
                i.kind === "Memory" &&
                (!i.expires || i.expires > now),
            ),
          )
        : search(visible, query, now)
      : visible
          .filter(
            (i) =>
              i.kind === kind &&
              (i.title + " " + i.text)
                .toLowerCase()
                .includes(query.toLowerCase()),
          )
          .sort((a, b) =>
            kind === "Card"
              ? (a.expires || 0) - (b.expires || 0)
              : b.updated - a.updated,
          );
  const update = (data: Partial<Work>, msg = "") =>
    save({ work: { ...work, ...data } }, msg);
  async function commit(entry: Entry) {
    if (entry.kind === "Memory" && sensitive(entry.title + " " + entry.text)) {
      info("Please remove private credentials before saving.");
      return;
    }
    if (!entry.title.trim()) return;
    const e = { ...entry, updated: Date.now() };
    if (
      await update(
        {
          records: items.some((x) => x.id === e.id)
            ? items.map((i) => (i.id === e.id ? e : i))
            : [...items, e],
        },
        "Saved",
      )
    ) {
      change(null);
      flip("");
      capture("");
      info("");
    }
  }
  const settings = (data: Partial<typeof opt>) =>
    update({
      options: { ...opt, ...data },
      history: data.history === false ? [] : work.history,
    });
  async function refresh() {
    if (native)
      try {
        audit(await operate<Audit>("audit", p.version));
      } catch (e) {
        info(String(e));
      }
  }
  useEffect(() => {
    if (
      !native ||
      !["Mission Control", "Radar", "Settings", "Study"].includes(page)
    )
      return;
    refresh();
    const t = setInterval(refresh, 6000);
    return () => clearInterval(t);
  }, [page, p.version]);
  async function guarded(fn: () => Promise<void>) {
    if (busy) return;
    wait(true);
    info("");
    try {
      await fn();
      await refresh();
    } catch (e) {
      info(String(e));
    } finally {
      wait(false);
    }
  }
  function authorize(
    op: string,
    label: string,
    fields: Record<string, unknown> = {},
  ) {
    guarded(async () => {
      const result = await operate<{ key: string; expires: number }>(
        op,
        p.version,
        fields,
      );
      ask({ ...result, label, version: p.version });
    });
  }
  function respond(allow: boolean) {
    if (!review) return;
    guarded(async () => {
      await operate(allow ? "approve" : "decline", review.version, {
        key: review.key,
      });
      ask(null);
      preview(null);
      await load();
      info(allow ? "Change verified." : "Declined. No changes applied.");
    });
  }
  function desktop(action: string, text = "") {
    guarded(async () => {
      const result = await device(action, text);
      info(result);
      exportText("");
    });
  }
  function showSlots(next: Block[], missing: string[] = []) {
    if (!slots) revision(p.version);
    preview(next);
    explain(missing);
  }
  const banner = (title: string, sub: string) => (
    <section className="banner">
      <h2>{title}</h2>
      <p>{sub}</p>
    </section>
  );
  const projectPicker = (
    <select
      aria-label="Project scope"
      value={project}
      onChange={(e) => scope(e.target.value)}
    >
      <option value="">All projects</option>
      {p.projects.map((t) => (
        <option key={t.id} value={t.id}>
          {t.title}
        </option>
      ))}
    </select>
  );
  const active = slots ?? blocks;
  const kinds: Kind[] =
    page === "Study"
      ? ["Note", "Card", "Habit", "Draft"]
      : page === "Projects"
        ? ["Decision", "Milestone", "Note"]
        : ["Memory"];
  const next = p.tasks.filter(
    (t) =>
      !t.done &&
      (!project || project === t.project) &&
      (!t.after || p.tasks.some((o) => o.id === t.after && o.done)),
  );
  const toggles: { key: keyof typeof opt; title: string; detail: string }[] = [
    {
      key: "alerts",
      title: "Windows reminders",
      detail:
        "Submit a private alert when a reminder or focus timer is due while the app runs.",
    },
    {
      key: "quiet",
      title: "Quiet hours",
      detail: "Defer Windows alerts from 10 pm to 7 am local time.",
    },
    {
      key: "speech",
      title: "Windows voice",
      detail:
        "In main chat press Alt+M for dictation or start a 55-second session with “Hey Miori” or “Hey assistant”. Say “Hey Miori, list today” together or pause for a command. The wake selector only changes wake sessions. Review before sending. Escape stops listening.",
    },
    {
      key: "desktop",
      title: "Desktop actions",
      detail:
        "Allow individually confirmed report exports, opening the reports folder and Calculator.",
    },
    {
      key: "history",
      title: "Keep recent chat",
      detail:
        "Store the last 50 turns locally in plain text. Switching off clears saved history.",
    },
    {
      key: "routine",
      title: "Companion routines",
      detail: "Show time-of-day and focus activities on the desktop portrait.",
    },
  ];
  return (
    <div className="workspace">
      {message && (
        <div role="status" className="notice">
          {message}
          <button onClick={() => info("")}>Dismiss</button>
        </div>
      )}
      {review && (
        <section className="card pending">
          <h2>Review request</h2>
          <p>{review.label}</p>
          <small>
            Profile revision {review.version} · Expires {hour(review.expires)}
          </small>
          <div className="line">
            <button
              disabled={
                busy || now >= review.expires || p.version !== review.version
              }
              className="primary"
              onClick={() => respond(true)}
            >
              Approve once
            </button>
            <button
              onClick={() => {
                if (now >= review.expires || p.version !== review.version)
                  ask(null);
                else respond(false);
              }}
            >
              Decline
            </button>
          </div>
        </section>
      )}
      {report && (
        <section className="card fields">
          <h2>Report preview</h2>
          <textarea
            rows={8}
            value={report}
            onChange={(e) => exportText(e.target.value)}
          />
          <small>
            New text file in Documents / MIORI. No existing file will be
            replaced.
          </small>
          <div className="line">
            <button
              disabled={!native || busy || !opt.desktop || opt.paused}
              className="primary"
              onClick={() => desktop("report", report)}
            >
              Choose whether to save
            </button>
            <button onClick={() => exportText("")}>Cancel</button>
          </div>
          {!opt.desktop && (
            <small>Enable Desktop actions in Settings to save a file.</small>
          )}
        </section>
      )}
      {page === "Calendar" && (
        <>
          {banner(
            "Your week",
            "Build a local schedule from open tasks. Times follow this computer’s clock.",
          )}
          <Connections
            p={p}
            save={save}
            calendar
            preview={slots ? undefined : showSlots}
          />
          <section className="card fields">
            <div className="line">
              <button
                className="square"
                aria-label="Previous week"
                onClick={() => date(dayAfter(day, -7))}
              >
                <ChevronLeft />
              </button>
              <input
                aria-label="Start date"
                type="date"
                value={day}
                onChange={(e) => e.target.value && date(e.target.value)}
              />
              <button
                className="square"
                aria-label="Next week"
                onClick={() => date(dayAfter(day, 7))}
              >
                <ChevronRight />
              </button>
              <button className="chip" onClick={() => date(localDay())}>
                Today
              </button>
            </div>
            <div className="week">
              {week.map((d) => (
                <button
                  key={d}
                  className={d === day ? "selected" : ""}
                  onClick={() => date(d)}
                >
                  <small>
                    {new Date(d + "T12:00").toLocaleDateString(undefined, {
                      weekday: "short",
                    })}
                  </small>
                  <b>{Number(d.slice(-2))}</b>
                  <small>
                    {active.filter((b) => localDay(b.start) === d).length} slots
                  </small>
                </button>
              ))}
            </div>
            <div className="line">
              <label>
                Workday from 9 am
                <select
                  value={limit}
                  onChange={(e) => capacity(+e.target.value)}
                >
                  {[3, 4, 6, 8, 10].map((n) => (
                    <option value={n} key={n}>
                      {n} hours
                    </option>
                  ))}
                </select>
              </label>
              {[1, 7].map((n) => (
                <button
                  key={n}
                  disabled={!!review || opt.paused}
                  className="chip"
                  onClick={() => {
                    const r = plan(p.tasks, active, day, limit, Date.now(), n);
                    showSlots(r.blocks, r.unplaced);
                  }}
                >
                  Plan {n === 1 ? "day" : "week"}
                </button>
              ))}
            </div>
            <form
              className="line"
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                showSlots([
                  ...active,
                  {
                    title: String(f.get("title")),
                    start: +new Date(day + "T" + f.get("time")),
                    minutes: +String(f.get("minutes")),
                    id: crypto.randomUUID(),
                    task: null,
                  },
                ]);
                e.currentTarget.reset();
              }}
            >
              <input
                name="title"
                required
                maxLength={180}
                placeholder="Block title"
              />
              <input type="time" name="time" required defaultValue="09:00" />
              <input
                aria-label="Minutes"
                name="minutes"
                type="number"
                min={5}
                max={720}
                defaultValue={30}
                required
              />
              <button disabled={!!review} className="chip">
                <Plus />
                Add block
              </button>
            </form>
          </section>
          <section className="card fields">
            <h2>{slots ? "Schedule preview" : "Scheduled blocks"}</h2>
            {active
              .filter(
                (b) =>
                  week.includes(localDay(b.start)) ||
                  (slots && !blocks.some((old) => old.id === b.id)),
              )
              .sort((a, b) => a.start - b.start)
              .map((b) => (
                <div className="line slot" key={b.id}>
                  <b>{b.title}</b>
                  <input
                    type="datetime-local"
                    disabled={!!review}
                    value={dateString(b.start)}
                    onChange={(e) =>
                      e.target.value &&
                      showSlots(
                        active.map((o) =>
                          o.id === b.id
                            ? { ...b, start: +new Date(e.target.value) }
                            : o,
                        ),
                      )
                    }
                  />
                  <small>{b.minutes} min</small>
                  <button
                    disabled={!!review}
                    onClick={() =>
                      showSlots(active.filter((o) => o.id !== b.id))
                    }
                  >
                    Remove
                  </button>
                </div>
              ))}
            {!active.some((b) => week.includes(localDay(b.start))) && (
              <small>No blocks in this week.</small>
            )}
            {unplaced.map((t, i) => (
              <small key={i}>{t}</small>
            ))}
            {slots && (
              <>
                <small>
                  {valid(slots)
                    ? "Changes are pending approval."
                    : "Overlapping blocks. Adjust times to continue."}
                </small>
                <div className="line">
                  <button
                    className="primary"
                    disabled={
                      !!review ||
                      !valid(slots) ||
                      base !== p.version ||
                      opt.paused
                    }
                    onClick={() =>
                      native
                        ? authorize(
                            "preview",
                            "Apply the schedule below, replacing " +
                              blocks.length +
                              " blocks with " +
                              slots.length +
                              " blocks?",
                            { blocks: slots },
                          )
                        : update({ blocks: slots }).then(
                            (ok) => ok && preview(null),
                          )
                    }
                  >
                    {base !== p.version
                      ? "Stale preview"
                      : native
                        ? "Review schedule"
                        : "Apply preview"}
                  </button>
                  <button
                    disabled={!!review}
                    onClick={() => {
                      preview(null);
                      explain([]);
                    }}
                  >
                    Discard changes
                  </button>
                </div>
              </>
            )}
          </section>
        </>
      )}
      {["Study", "Projects", "Memory"].includes(page) && (
        <>
          {page === "Memory"
            ? banner(
                "Memory Garden",
                "Only facts you choose to save appear here. Search stays on this device. Nothing is added to model prompts automatically.",
              )
            : page === "Study"
              ? banner(
                  "Study room",
                  "Keep notes, make flashcards and revisit the cards that are due today.",
                )
              : null}
          <section className="card fields">
            <div className="line">
              {kinds.map((k) => (
                <button
                  key={k}
                  className={kind === k ? "primary" : "chip"}
                  onClick={() => {
                    tab(k);
                    change(null);
                    filter("");
                  }}
                >
                  {k === "Memory" ? "All memories" : k + "s"}
                </button>
              ))}
              {projectPicker}
            </div>
            {page === "Projects" && (
              <div>
                <small>Next actions · prerequisites complete</small>
                <p>
                  {next
                    .slice(0, 4)
                    .map((t) => t.title)
                    .join(" · ") || "No ready tasks"}
                </p>
                <progress
                  value={
                    p.tasks.filter(
                      (t) => t.done && (!project || t.project === project),
                    ).length
                  }
                  max={
                    p.tasks.filter((t) => !project || t.project === project)
                      .length || 1
                  }
                />
              </div>
            )}
            <div className="line">
              <input
                placeholder={"Search " + kind.toLowerCase() + "s"}
                value={query}
                onChange={(e) => filter(e.target.value)}
              />
              <button
                className="primary"
                onClick={() =>
                  change({ ...make(kind), project: project || null })
                }
              >
                <Plus />
                New {kind.toLowerCase()}
              </button>
              {kind === "Memory" && (
                <>
                  <button
                    className="chip"
                    onClick={() => showExpired(!memoryOnly)}
                  >
                    {memoryOnly ? "Hide expired" : "Include expired"}
                  </button>
                  <button
                    disabled={!list.length}
                    onClick={() => exportText(JSON.stringify(list, null, 2))}
                  >
                    Export
                  </button>
                </>
              )}
            </div>
            {kind === "Card" && (
              <small>
                {list.filter((i) => !i.expires || now >= i.expires).length} due
                now · Good doubles the interval, starting at one day. Again
                schedules ten minutes.
              </small>
            )}
          </section>
          {edit && (
            <form
              className="card fields"
              onSubmit={(e) => {
                e.preventDefault();
                commit(edit);
              }}
            >
              <h2>{edit.kind}</h2>
              <label>
                {edit.kind === "Card" ? "Question" : "Title"}
                <input
                  name="title"
                  required
                  maxLength={240}
                  value={edit.title}
                  onChange={(e) => change({ ...edit, title: e.target.value })}
                />
              </label>
              <label>
                {edit.kind === "Card" ? "Answer" : "Details"}
                <textarea
                  rows={4}
                  maxLength={12000}
                  required={edit.kind === "Card"}
                  value={edit.text}
                  onChange={(e) => change({ ...edit, text: e.target.value })}
                />
              </label>
              <label>
                Source
                <input
                  maxLength={600}
                  required
                  value={edit.origin}
                  onChange={(e) => change({ ...edit, origin: e.target.value })}
                />
              </label>
              {edit.kind === "Memory" && (
                <label>
                  Expires at midnight (optional)
                  <input
                    type="date"
                    value={edit.expires ? localDay(edit.expires) : ""}
                    onChange={(e) =>
                      change({
                        ...edit,
                        expires: e.target.value
                          ? +new Date(e.target.value + "T00:00")
                          : null,
                      })
                    }
                  />
                </label>
              )}
              <label>
                Project
                <select
                  value={edit.project || ""}
                  onChange={(e) =>
                    change({ ...edit, project: e.target.value || null })
                  }
                >
                  <option value="">No project</option>
                  {p.projects.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className="line">
                <button className="primary">
                  {edit.kind === "Memory" ? "Remember this" : "Save"}
                </button>
                <button type="button" onClick={() => change(null)}>
                  Cancel
                </button>
              </div>
            </form>
          )}
          {list.map((i) => (
            <section key={i.id} className="card entry">
              <header>
                <h2>{i.title}</h2>
                <button
                  aria-label="Pin"
                  className={i.pinned ? "selected square" : "square"}
                  onClick={() => commit({ ...i, pinned: !i.pinned })}
                >
                  <Pin />
                </button>
              </header>
              <small>
                {i.origin} · {stamp(i.updated)}
                {i.expires
                  ? " · " +
                    (i.kind === "Card" ? "Review " : "Expires ") +
                    stamp(i.expires)
                  : ""}
              </small>
              {(kind !== "Card" || revealed === i.id) && <p>{i.text}</p>}
              <div className="line">
                {kind === "Card" &&
                  (revealed === i.id ? (
                    <>
                      <button
                        className="chip"
                        onClick={() => commit(grade(i, false, now))}
                      >
                        Again
                      </button>
                      <button
                        className="primary"
                        onClick={() => commit(grade(i, true, now))}
                      >
                        Good
                      </button>
                    </>
                  ) : (
                    <button className="primary" onClick={() => flip(i.id)}>
                      Show answer
                    </button>
                  ))}
                {kind === "Note" && (
                  <button
                    className="chip"
                    onClick={() =>
                      change({
                        ...make("Card", i.title, i.text, "Note · " + i.title),
                        project: i.project,
                      })
                    }
                  >
                    Make card
                  </button>
                )}
                {["Habit", "Milestone"].includes(kind) && (
                  <>
                    <button
                      className="chip"
                      onClick={() =>
                        commit({
                          ...i,
                          dates: i.dates.includes(localDay())
                            ? i.dates.filter((d) => d !== localDay())
                            : [...i.dates, localDay()],
                        })
                      }
                    >
                      {i.dates.includes(localDay())
                        ? "Undo today"
                        : "Check off today"}
                    </button>
                    <small>{i.dates.length} check-ins</small>
                    <div className="habit">
                      {Array.from({ length: 14 }, (_, n) =>
                        dayAfter(localDay(), n - 13),
                      ).map((d) => (
                        <span
                          key={d}
                          title={d}
                          className={i.dates.includes(d) ? "filled" : ""}
                        />
                      ))}
                    </div>
                  </>
                )}
                <button onClick={() => change(i)}>Edit</button>
                {remove === i.id ? (
                  <>
                    <button
                      className="chip"
                      onClick={async () => {
                        if (
                          await update(
                            { records: items.filter((r) => r.id !== i.id) },
                            "Removed",
                          )
                        ) {
                          change(null);
                          confirm("");
                        }
                      }}
                    >
                      Confirm removal
                    </button>
                    <button onClick={() => confirm("")}>Cancel</button>
                  </>
                ) : (
                  <button onClick={() => confirm(i.id)}>
                    {kind === "Memory" ? "Forget" : "Delete"}
                  </button>
                )}
              </div>
            </section>
          ))}
          {!list.length && !edit && (
            <div className="card">
              <p>
                {query
                  ? "No matches."
                  : "Nothing here yet. Add your first " +
                    kind.toLowerCase() +
                    "."}
              </p>
            </div>
          )}
          {page === "Study" && (
            <section className="card fields">
              {native && (
                <>
                  <h2>Completed focus sessions</h2>
                  {!receipts.sessions?.length && (
                    <small>Finish a focus timer to start your history.</small>
                  )}
                  {receipts.sessions?.slice(0, 10).map((s) => (
                    <small key={s.ended}>
                      {stamp(s.ended)} · {s.minutes} min
                    </small>
                  ))}
                </>
              )}
              <h2>Miori Lens</h2>
              <small>
                Paste selected text or choose a text file up to 12 KB. Preview
                stays in this window until you save a note. No screen or cloud
                access.
              </small>
              <input
                aria-label="Select text file"
                type="file"
                accept=".txt,.md"
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  if (f.size > 12000 || !/[.](txt|md)$/i.test(f.name)) {
                    info("Choose a .txt or .md file up to 12 KB.");
                    return;
                  }
                  const text = await f.text();
                  if (sensitive(text)) {
                    info("Remove sensitive content first.");
                    return;
                  }
                  capture(text);
                }}
              />
              <textarea
                placeholder="Paste an excerpt"
                maxLength={12000}
                rows={5}
                value={lens}
                onChange={(e) => capture(e.target.value)}
              />
              <div className="line">
                <button
                  disabled={!lens.trim() || sensitive(lens)}
                  className="chip"
                  onClick={() => {
                    tab("Note");
                    change({
                      ...make("Note", "Selected excerpt", lens, "Miori Lens"),
                      project: project || null,
                    });
                  }}
                >
                  Review as note
                </button>
                <button onClick={() => capture("")}>Discard</button>
              </div>
            </section>
          )}
        </>
      )}
      {page === "Radar" && (
        <>
          {banner(
            "Research radar",
            "Choose a public source. Topic words are matched locally and never sent to the publisher.",
          )}
          <form
            key={p.version}
            className="card fields"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              settings({
                feed: String(f.get("feed")),
                topic: String(f.get("topic")),
                daily: f.has("daily"),
              });
            }}
          >
            <div className="line">
              <select aria-label="Feed" name="feed" defaultValue={opt.feed}>
                {[
                  "NASA",
                  "AI papers",
                  "Python releases",
                  "Node releases",
                  "Rust releases",
                  "Robotics",
                  "Machine learning",
                ].map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
              <input
                name="topic"
                placeholder="Topic words, or all headlines"
                maxLength={100}
                defaultValue={opt.topic}
              />
            </div>
            <label>
              <input type="checkbox" name="daily" defaultChecked={opt.daily} />{" "}
              Check automatically once a day while MIORI is running
            </label>
            <button className="chip">Save source preferences</button>
          </form>
          <section className="card fields">
            <header>
              <Radio />
              <h2>{opt.feed}</h2>
              <button
                className="primary"
                disabled={busy || !native || opt.paused}
                onClick={() =>
                  guarded(async () => {
                    const cancel = feed?.state === "checking";
                    const r = await operate<{ cached?: boolean }>(
                      cancel ? "cancel" : "radar",
                      p.version,
                    );
                    info(
                      cancel
                        ? "Results discarded."
                        : r.cached
                          ? "Please wait one minute between checks."
                          : "Checking public feed…",
                    );
                  })
                }
              >
                {feed?.state === "checking" ? "Cancel" : "Check now"}
              </button>
            </header>
            <small>
              {!native
                ? "Live sources require Windows."
                : feed
                  ? "Last attempt " +
                    stamp(feed.at) +
                    " · " +
                    feed.state +
                    (feed.state !== "ready"
                      ? " · Older results may remain."
                      : "")
                  : "No source check yet."}
            </small>
            {matches.length > 0 && (
              <button
                className="chip"
                onClick={() =>
                  exportText(
                    [
                      opt.feed,
                      ...matches.map(
                        (r) => r.title + "\n" + r.url + "\n" + r.published,
                      ),
                    ].join("\n\n"),
                  )
                }
              >
                Preview digest
              </button>
            )}
          </section>
          {matches.map((r) => (
            <section className="card entry" key={r.url}>
              <h2>{r.title}</h2>
              <p>{r.url}</p>
              <small>
                {r.published || "Publication date unavailable"} ·{" "}
                {words.length ? r.hits + " keywords matched" : "All headlines"}
              </small>
              <button
                className="chip"
                disabled={items.some(
                  (i) => i.kind === "Source" && i.origin === r.url,
                )}
                onClick={() =>
                  commit(make("Source", r.title, r.published, r.url))
                }
              >
                Save source
              </button>
            </section>
          ))}
          <h2>Saved sources</h2>
          {items
            .filter((i) => i.kind === "Source")
            .map((i) => (
              <section key={i.id} className="card entry">
                <h2>{i.title}</h2>
                <p>{i.origin}</p>
                <button
                  onClick={() =>
                    update({ records: items.filter((o) => o.id !== i.id) })
                  }
                >
                  Unsave
                </button>
              </section>
            ))}
        </>
      )}
      {page === "Mission Control" && (
        <>
          {banner(
            "Mission Control",
            "Review verified profile changes and Windows requests. Submitted alerts depend on your Windows notification settings.",
          )}
          <Connections p={p} save={save} />
          {native && <Assignments p={p} save={save} />}
          <section className="card fields">
            <header>
              <ShieldCheck />
              <h2>{opt.paused ? "Actions paused" : "Actions enabled"}</h2>
              <button
                className="chip"
                onClick={() => settings({ paused: !opt.paused })}
              >
                {opt.paused ? "Resume" : "Pause actions"}
              </button>
            </header>
            <small>
              Pause blocks new schedule approvals, model calls, voice, desktop
              requests, feed checks and Windows alerts. Manual edits still work.
            </small>
            <div className="line">
              <button
                disabled={!native || busy || opt.paused || !opt.desktop}
                className="chip"
                onClick={() => desktop("calculator")}
              >
                Open Calculator
              </button>
              <button
                disabled={!native || busy || opt.paused || !opt.desktop}
                className="chip"
                onClick={() => desktop("folder")}
              >
                Reports folder
              </button>
              <button
                className="chip"
                onClick={() =>
                  exportText(
                    [
                      "MIORI • " + localDay(),
                      "Open tasks",
                      ...p.tasks
                        .filter((t) => !t.done)
                        .map((t) => t.title + " · " + (t.due || "No date")),
                      "Upcoming schedule",
                      ...blocks
                        .filter((b) => b.start >= now)
                        .map((b) => stamp(b.start) + " · " + b.title),
                    ].join("\n"),
                  )
                }
              >
                Preview task report
              </button>
            </div>
            {!opt.desktop && (
              <small>
                Enable Desktop actions in Settings for individual Windows
                approvals.
              </small>
            )}
          </section>
          <section className="card fields">
            <header>
              <Activity />
              <h2>Activity</h2>
              <input
                placeholder="Filter actions"
                value={logFilter}
                onChange={(e) => selectLog(e.target.value)}
              />
            </header>
            {!receipts.log.length && (
              <small>
                {native
                  ? "No recorded actions yet."
                  : "Activity requires the Windows service."}
              </small>
            )}
            {receipts.log
              .filter((l) => l.action.includes(logFilter))
              .map((l) => (
                <div key={l.id} className="log">
                  <div>
                    <b>{l.action}</b>
                    <small>{l.target}</small>
                  </div>
                  <span>{l.status}</span>
                  <small>{stamp(l.at)}</small>
                </div>
              ))}
          </section>
        </>
      )}
      {page === "Settings" && (
        <>
          <section className="card fields">
            <header>
              <ShieldCheck />
              <h2>Privacy & permissions</h2>
            </header>
            <div className="line">
              <button
                className="chip"
                disabled={!native || busy || opt.paused}
                onClick={() =>
                  guarded(async () => {
                    info("Waiting for Windows…");
                    const result = await device("check_alert");
                    info(
                      result === "shown"
                        ? "Windows confirmed the notification appeared."
                        : "Submitted. Windows did not confirm display.",
                    );
                  })
                }
              >
                Test notification
              </button>
              {opt.speech && (
                <label>
                  Windows voice{" "}
                  <select
                    aria-label="Windows voice"
                    defaultValue={localStorage.getItem("miori-voice") || "Zira"}
                    onChange={(e) =>
                      localStorage.setItem("miori-voice", e.target.value)
                    }
                  >
                    <option>Zira</option>
                    <option>David</option>
                    <option>Default</option>
                  </select>
                </label>
              )}
            </div>
            {toggles.map((t) => (
              <label key={t.key} className="toggle">
                <input
                  type="checkbox"
                  checked={!!opt[t.key]}
                  onChange={(e) => settings({ [t.key]: e.target.checked })}
                />
                <div>
                  {t.title}
                  <small>{t.detail}</small>
                </div>
              </label>
            ))}
            {opt.history && (
              <button
                onClick={() => update({ history: [] }, "History cleared")}
              >
                Clear saved chat
              </button>
            )}
          </section>
          <section className="card fields">
            <header>
              <LockKeyhole />
              <h2>Local recovery</h2>
              <button
                className="chip"
                disabled={!native || busy}
                onClick={() =>
                  guarded(async () => {
                    await operate("backup", p.version);
                    info("Snapshot saved.");
                  })
                }
              >
                Create snapshot
              </button>
            </header>
            <small>
              Profile snapshots share your local database. They include saved
              chat and memories, even after you forget them. Restore creates a
              safety copy and pauses actions.
            </small>
            {receipts.backups.map((b) => (
              <div key={b.key} className="line">
                <b>{stamp(b.at)}</b>
                <small>{b.digest.slice(0, 10)}</small>
                <button
                  disabled={!!review || opt.paused}
                  onClick={() =>
                    authorize(
                      "restore",
                      "Replace your current profile with the snapshot from " +
                        stamp(b.at) +
                        " · " +
                        b.digest.slice(0, 10) +
                        "?",
                      { key: b.key },
                    )
                  }
                >
                  Restore
                </button>
                <button
                  disabled={!!review || opt.paused}
                  onClick={() =>
                    authorize(
                      "delete_backup",
                      "Permanently remove snapshot " +
                        b.digest.slice(0, 10) +
                        " from " +
                        stamp(b.at) +
                        "?",
                      { key: b.key },
                    )
                  }
                >
                  Delete
                </button>
              </div>
            ))}
            <button
              className="chip"
              onClick={() =>
                exportText(
                  JSON.stringify(
                    {
                      app: "MIORI 0.2",
                      revision: p.version,
                      storage: native ? "SQLite" : "Preview",
                      tasks: p.tasks.length,
                      projects: p.projects.length,
                      blocks: blocks.length,
                      alerts: opt.alerts,
                      paused: opt.paused,
                    },
                    null,
                    2,
                  ),
                )
              }
            >
              Preview diagnostics
            </button>
          </section>
        </>
      )}
    </div>
  );
}
