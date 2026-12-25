import { InboxLink } from "./Assignments";
import { Pet, PetControls } from "./Pet";
import { Board } from "./Board";
import { useStudioLink } from "./Connections";
import { Channel } from "@tauri-apps/api/core";
import { useEffect, useState, useRef, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Sun,
  ListChecks,
  FolderClosed,
  Bell,
  Timer as Clock,
  Settings,
  MessagesSquare,
  Sparkles,
  ArrowUp,
  Plus,
  Check,
  X,
  RotateCcw,
  Play,
  Pause,
  ShieldCheck,
  ChevronRight,
  CalendarDays,
  SlidersHorizontal,
  Pencil,
  Trash2,
  PanelLeft,
  Cat,
  CircleCheck,
  Moon,
} from "lucide-react";
import "@fontsource-variable/nunito-sans";
import {
  type Profile,
  type Task,
  native,
  blank,
  profile,
  health,
  dateString,
  newTask,
  finish,
  parse,
} from "./model";
import "./style.css";
import { Quick } from "./Quick";

import { modules, Workspace, Voice } from "./Workspace";
import { make, search as lookupMemory, sensitive } from "./work";
import { Studio, signal, Chibi, useDirector, hasPortrait } from "./Chibi";
import { TaskProposal } from "./TaskProposal";
const pages = {
  Today: Sun,
  Chat: MessagesSquare,
  Tasks: ListChecks,
  Projects: FolderClosed,
  Reminders: Bell,
  Focus: Clock,
  ...modules,
  Companion: Cat,
  Settings,
};
type Page = keyof typeof pages;
const compact = location.hash === "#chat";
const format = (n: number) =>
  new Date(n).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
function Mark() {
  return (
    <svg
      width="38"
      height="38"
      viewBox="0 0 48 48"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinejoin="round"
    >
      <path d="M24 25C21 12 11 8 3 6Q4 27 24 25C12 24 7 34 7 41Q20 40 24 25C27 39 36 41 41 41Q40 26 24 25C40 26 43 16 45 6Q28 9 24 25Z" />
      <path
        fill="#ffd1e9"
        stroke="none"
        d="M24 5Q25 13 30 14Q25 15 24 21Q23 15 18 14Q23 13 24 5"
      />
    </svg>
  );
}
declare const __MIORI_NIGHT__: boolean;
if (__MIORI_NIGHT__) {
  document.documentElement.style.setProperty("--night", "url(/night.png)");
}

function Portrait() {
  const [failed, set] = useState(false);
  return failed || !hasPortrait ? (
    <span role="img" aria-label="Miori">
      <Mark />
    </span>
  ) : (
    <img
      draggable={false}
      src="/miori.png"
      alt="Miori"
      onError={() => set(true)}
    />
  );
}
function Avatar() {
  const [activity, setActivity] = useState("");
  useEffect(() => {
    const update = () => {
      const a = JSON.parse(localStorage.getItem("avatarStatus") || "{}"),
        hr = new Date().getHours();
      setActivity(
        a.alert
          ? "Reminder"
          : a.focus > Date.now()
            ? "Focusing"
            : !a.routine
              ? ""
              : hr < 7 || hr >= 22
                ? "Resting"
                : hr < 10
                  ? "Morning"
                  : hr < 17
                    ? "Working"
                    : "Reading",
      );
    };
    update();
    window.addEventListener("storage", update);
    const id = setInterval(update, 20000);
    return () => {
      clearInterval(id);
      window.removeEventListener("storage", update);
    };
  }, []);
  return (
    <div
      className="avatar"
      onPointerDown={(e) => {
        if (e.button === 0 && native) getCurrentWindow().startDragging();
      }}
      onDoubleClick={() => invoke("open_panel", { chat: true })}
    >
      <Pet />
      <button
        onPointerDown={(e) => e.stopPropagation()}
        onClick={() => invoke("open_panel", { chat: true })}
        aria-label="Open chat"
      >
        <MessagesSquare />
      </button>
      {activity && <output>{activity}</output>}
    </div>
  );
}
function Empty() {
  return (
    <svg
      width="104"
      height="76"
      viewBox="0 0 104 76"
      fill="none"
      aria-hidden="true"
    >
      <ellipse cx="51" cy="69" rx="32" ry="4" fill="#9c7de8" opacity=".14" />
      <g
        stroke="#c7acff"
        strokeWidth="2"
        strokeLinecap="round"
        transform="rotate(-10 52 40)"
      >
        <rect x="32" y="11" width="40" height="52" rx="7" fill="#655388" />
        <rect x="36" y="15" width="32" height="44" rx="4" fill="#c8b6f6" />
        <rect x="44" y="8" width="16" height="10" rx="3" fill="#8f73c6" />
        <path
          stroke="#64508c"
          d="M43 28l2 2 4-5m4 3h8M43 39l2 2 4-5m4 3h8M44 50h12"
        />
      </g>
      <circle
        cx="70"
        cy="53"
        r="13"
        fill="#9775df"
        stroke="#e1cffa"
        strokeWidth="2"
      />
      <path
        d="M64 53l4 4 8-9"
        stroke="white"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <path
        fill="#f2b5ed"
        d="M18 18l2 7 6 2-6 2-2 7-2-7-6-2 6-2zM84 7l2 8 7 2-7 2-2 8-2-8-7-2 7-2z"
      />
      <circle cx="94" cy="39" r="2" fill="#cfadff" />
      <circle cx="15" cy="53" r="2" fill="#cfadff" />
    </svg>
  );
}
function App() {
  const [p, set] = useState<Profile>(blank),
    [ready, loaded] = useState(false),
    [err, error] = useState(""),
    [saving, busy] = useState(false);
  const [page, go] = useState<Page>(compact ? "Chat" : "Today"),
    [small, collapse] = useState(false),
    [now, tick] = useState(Date.now());
  const [draft, edit] = useState<Task | null>(null),
    [modal, dialog] = useState(""),
    [project, select] = useState(""),
    [search, filter] = useState(""),
    [status, choose] = useState("All");

  const [board, toggleBoard] = useState(false);
  const [undo, rememberUndo] = useState<{
    version: number;
    tasks: Task[];
  } | null>(null);
  const activity = useDirector();
  const studioLink = useStudioLink(
    activity.mode,
    activity.mouth,
    p.work.options.paused,
  );
  const [context, setContext] = useState(false);
  const [models, setModels] = useState<string[]>([]),
    [model, pick] = useState(""),
    [statusText, report] = useState(""),
    [generating, generate] = useState(false);
  const current = useRef(0);
  const restored = useRef(false);
  useEffect(() => {
    if (!ready || restored.current || !native || p.work.options.paused) return;
    restored.current = true;
    if (localStorage.getItem("miori-model")) discover();
  }, [ready, p.work.options.paused]);
  async function discover() {
    report("Checking Ollama…");
    try {
      const names = await invoke<string[]>("list_models");
      setModels(names);
      const chosen = localStorage.getItem("miori-model");
      if (chosen && names.includes(chosen)) {
        pick(chosen);
        report("Restored local model.");
        return;
      }
      if (chosen) {
        pick("");
        localStorage.removeItem("miori-model");
      }
      report(
        names.length
          ? "Select a model to send individual messages to Ollama."
          : "No local models found.",
      );
    } catch (e) {
      report(String(e));
    }
  }
  function stop() {
    current.current++;
    generate(false);
    signal("Idle", 0);
    say((prev) => [...prev.slice(0, -1), (prev.at(-1) || "") + " · Stopped"]);
    void invoke("stop_reply");
  }
  const [query, type] = useState(""),
    [chat, say] = useState<string[]>([]),
    [notice, notify] = useState("");
  const ref = useRef<HTMLDialogElement>(null),
    end = useRef<HTMLDivElement>(null);
  const { tasks, timer, settings: s, projects } = p;
  const filteredTasks = tasks.filter(
    (t) =>
      (!project || t.project === project) &&
      t.title.toLowerCase().includes(search.toLowerCase()) &&
      (status === "All" || t.done === (status === "Completed")),
  );
  const today = dateString(now).slice(0, 10);
  const reminders = tasks
    .filter((t) => t.remind && !t.done)
    .sort((a, b) => a.remind! - b.remind!);
  const pending = reminders.filter((t) => t.remind! <= now);
  const daily = tasks
    .filter((t) => !t.due || t.due <= today)
    .sort((a, b) => Number(a.done) - Number(b.done));
  const remaining =
    timer.end === null
      ? (timer.left ?? timer.minutes * 60000)
      : Math.max(0, timer.end - now);
  const active = timer.end !== null,
    finished = active && !remaining;
  const total = pending.length + Number(finished);
  const chatLoaded = useRef(false);
  const dirty = useRef(false);
  useEffect(() => {
    if (!compact && ready)
      localStorage.setItem(
        "avatarStatus",
        JSON.stringify({
          alert: total > 0,
          focus: timer.end,
          routine: p.work.options.routine,
        }),
      );
  }, [total, timer.end, p.work.options.routine, ready]);
  useEffect(() => {
    if (
      (!chatLoaded.current ||
        (p.work.options.history && !dirty.current && !generating)) &&
      ready
    ) {
      if (!compact) say(p.work.history);
      chatLoaded.current = true;
    }
    if (!p.work.options.history || !dirty.current || generating || saving)
      return;
    const id = setTimeout(() => {
      dirty.current = false;
      void save({ work: { ...p.work, history: chat.slice(-100) } });
    }, 500);
    return () => clearTimeout(id);
  }, [ready, chat, generating, saving, p.version]);
  async function load() {
    try {
      const fresh = await profile();
      set((prev) => (prev.version > fresh.version ? prev : fresh));
      loaded(true);
      error("");
    } catch (e) {
      error(String(e));
    }
  }
  useEffect(() => {
    if (!ready) load();
    const id = setInterval(() => {
      if (!document.hidden) tick(Date.now());
    }, 1000);
    const poll = setInterval(() => {
      if (!document.hidden && ready)
        health()
          .then((r) => {
            if (r.version !== p.version) load();
          })
          .catch((e) => error(String(e)));
    }, 15000);
    window.addEventListener("focus", load);
    return () => {
      clearInterval(id);
      clearInterval(poll);
      window.removeEventListener("focus", load);
    };
  }, [p.version, ready]);
  useEffect(() => {
    if (modal) ref.current?.showModal();
    else ref.current?.close();
  }, [modal]);
  useEffect(() => {
    end.current?.scrollIntoView();
  }, [chat, page]);
  useEffect(() => {
    if (notice) {
      const id = setTimeout(() => notify(""), 3000);
      return () => clearTimeout(id);
    }
  }, [notice]);
  async function save(
    changes: Partial<Profile>,
    message = "",
    reversing = false,
  ) {
    if (!ready || saving) return false;
    busy(true);
    try {
      const saved = await profile({ ...p, ...changes });
      set(saved);
      if (changes.tasks) {
        rememberUndo(
          reversing || changes.work || changes.projects || changes.timer
            ? null
            : { version: saved.version, tasks: p.tasks },
        );
        signal("Happy", 3000);
      }
      if (!p.work.options.history && saved.work.options.history) say([]);
      if (
        (p.work.options.history && !saved.work.options.history) ||
        (p.work.history.length && !saved.work.history.length)
      ) {
        dirty.current = false;
        say([]);
      }
      error("");
      dialog("");
      if (message) notify(message);
      return true;
    } catch (e) {
      error(String(e));
      return false;
    } finally {
      busy(false);
    }
  }
  function navigate(next: Page) {
    go(next);
    filter("");
    choose("All");
    select("");
    dialog("");
  }
  function startEdit(t = newTask(), mode = "Task") {
    edit(t);
    dialog(mode);
  }
  function put(t: Task, message = "") {
    return save(
      {
        tasks: tasks.some((o) => o.id === t.id)
          ? tasks.map((o) => (o.id === t.id ? t : o))
          : [...tasks, t],
      },
      message,
    );
  }
  const reset = () => save({ timer: { ...timer, left: null, end: null } });
  const play = () =>
    save({
      timer: {
        ...timer,
        end:
          active && !finished
            ? null
            : Date.now() + (finished ? timer.minutes * 60000 : remaining),
        left: active && !finished ? remaining : null,
      },
    });
  async function send(e: FormEvent, attachment = "", image?: string) {
    e.preventDefault();
    const text = query.trim();
    if (!text || generating) return;
    if (p.work.options.paused) {
      notify("Resume actions in Mission Control first.");
      return;
    }
    dirty.current = !compact && p.work.options.history && !sensitive(text);
    if (sensitive(text)) {
      notify("Please remove credentials from your message.");
      return;
    }
    if (model && page === "Chat") {
      type("");
      generate(true);
      signal("Thinking", 180000);
      const id = ++current.current;
      const channel = new Channel<string>();
      say((prev) => [...prev, text, ""]);
      channel.onmessage = (part) => {
        if (current.current === id)
          say((prev) => [...prev.slice(0, -1), prev.at(-1) + part]);
      };
      try {
        await invoke("ask_model", {
          model,
          prompt: text + attachment,
          image,
          channel,
          history: context ? chat.slice(-4).map((t) => t.slice(0, 420)) : [],
        });
      } catch (e) {
        if (current.current === id)
          say((prev) => [
            ...prev.slice(0, -1),
            (prev.at(-1) || "") + " · " + String(e),
          ]);
      } finally {
        if (current.current === id) {
          generate(false);
          signal("Idle", 0);
        }
      }
      return;
    }
    pick("");
    setContext(false);
    report("");
    type("");
    navigate("Chat");
    const t = parse(text, Date.now());
    let response =
      "I can help with local commands. Try “add task Read”, “list today”, “remind me to stretch in 10 minutes” or “focus 25”.";
    const m = /^focus (\d{1,3})$/i.exec(text);
    if (/^remember (.+)$/i.test(text)) {
      const title = text.slice(9).trim();
      const item = make("Memory", title, "", "Explicit chat command");
      response =
        title &&
        title.length <= 240 &&
        (await save({
          work: { ...p.work, records: [...p.work.records, item] },
        }))
          ? "Saved in Memory Garden · " + item.id
          : "Could not save memory. Keep the fact under 240 characters.";
    } else if (/^recall /i.test(text)) {
      response =
        lookupMemory(p.work.records, text.slice(7), Date.now())
          .slice(0, 5)
          .map((i) => i.title + " " + i.text)
          .join("\\n") || "No matching memories.";
    } else if (/^list projects$/i.test(text)) {
      response = projects.map((i) => i.title).join(", ") || "No projects yet.";
    } else if (/^list reminders$/i.test(text)) {
      response =
        reminders.map((i) => i.title + " · " + format(i.remind!)).join("\\n") ||
        "No reminders.";
    } else if (/^(complete|snooze) /i.test(text)) {
      const title = text.slice(text.indexOf(" ") + 1).toLowerCase(),
        snooze = /^snooze /i.test(text);
      const match = tasks.filter(
        (t) =>
          !t.done && t.title.toLowerCase() === title && (!snooze || t.remind),
      );
      response =
        match.length !== 1
          ? "Use the exact title of one open item."
          : (await put(
                snooze
                  ? { ...match[0], remind: Date.now() + 600000 }
                  : finish(match[0], Date.now()),
              ))
            ? (snooze ? "Snoozed 10 minutes" : "Completed") +
              " · " +
              match[0].id
            : "No change saved.";
    } else if (t) {
      if (t.title.length > 200)
        response = "Please shorten the title to 200 characters.";
      else
        response = (await put(t))
          ? (t.remind
              ? "Reminder set for " + format(t.remind)
              : "Added to today") +
            " · " +
            t.title +
            " · " +
            t.id
          : "I couldn’t save that. Please retry.";
    } else if (/^(list today|today|list tasks)$/i.test(text))
      response =
        daily
          .filter((t) => !t.done)
          .map((t) => "• " + t.title)
          .join("\n") || "You’re all caught up for today.";
    else if (m && +m[1] > 0 && +m[1] <= 180)
      response =
        active || timer.left !== null
          ? "Finish or reset your current session first."
          : (await save({
                timer: {
                  ...timer,
                  minutes: +m[1],
                  end: Date.now() + +m[1] * 60000,
                },
              }))
            ? "Started a " + m[1] + " minute session."
            : "Couldn’t start focus.";
    say((prev) => [...prev, text, response]);
  }
  const composer = (
    <form className="composer" onSubmit={send}>
      <Sparkles size={21} />
      <input
        aria-label="Message Miori"
        placeholder="Message Miori..."
        maxLength={model && page === "Chat" ? 2000 : 250}
        value={query}
        onChange={(e) => type(e.target.value)}
      />
      <button
        aria-label="Send message"
        className="primary square"
        disabled={saving || !ready || generating}
      >
        <ArrowUp />
      </button>
    </form>
  );
  function rows(list: Task[], short = false) {
    return !list.length ? (
      <div className="empty">
        <Empty />
        <b>
          {search || status !== "All"
            ? "No matching tasks"
            : page === "Reminders"
              ? "No upcoming reminders"
              : page === "Today"
                ? "Your day is wide open"
                : "No tasks yet"}
        </b>
        <span>
          {search || status !== "All"
            ? "Try a different filter."
            : page === "Reminders"
              ? "Set a reminder for later."
              : "Add a task to get started."}
        </span>
      </div>
    ) : (
      list.slice(0, short ? 3 : undefined).map((t) => (
        <div className={"row " + (t.done ? "done" : "")} key={t.id}>
          <button
            className="square"
            aria-label={t.done ? "Reopen" : "Complete"}
            onClick={() => put(finish(t, now))}
          >
            <span className="check">{t.done && <Check size={15} />}</span>
          </button>
          <button className="title" onClick={() => startEdit(t)}>
            <b>{t.title}</b>
            <small>
              {[
                projects.find((o) => o.id === t.project)?.title,
                t.priority === "Normal" ? "" : t.priority + " priority",
                t.remind ? format(t.remind) : t.due === today ? "Today" : t.due,
                t.repeat === "Once" ? "" : t.repeat,
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </button>
          {t.remind && !t.done && t.remind <= now ? (
            <button
              className="chip"
              onClick={() =>
                put({ ...t, remind: now + 600000 }, "Snoozed for 10 minutes")
              }
            >
              +10 min
            </button>
          ) : t.remind ? (
            <Bell size={16} />
          ) : null}
          <button
            className="square"
            aria-label="Edit"
            onClick={() => startEdit(t)}
          >
            <Pencil size={16} />
          </button>
        </div>
      ))
    );
  }
  const seconds = Math.ceil(remaining / 1000);
  const focus = (
    <section className="card focus">
      <header>
        <Clock />
        <h2>Focus timer</h2>
        <button
          className="square"
          aria-label="Timer settings"
          onClick={() => dialog("Timer settings")}
        >
          <SlidersHorizontal size={18} />
        </button>
      </header>
      <div className="timer">
        <svg viewBox="0 0 140 140">
          <circle cx="70" cy="70" r="64" />
          <circle
            cx="70"
            cy="70"
            r="64"
            pathLength="100"
            strokeDasharray={
              (100 * remaining) / (timer.minutes * 60000) + " 100"
            }
          />
        </svg>
        <strong>
          {String(Math.floor(seconds / 60)).padStart(2, "0")}:
          {String(seconds % 60).padStart(2, "0")}
        </strong>
        <small>
          {finished
            ? "Complete"
            : active
              ? "Focusing"
              : timer.left !== null
                ? "Paused"
                : "Focus"}
        </small>
      </div>
      {timer.task && (
        <small>{tasks.find((t) => t.id === timer.task)?.title}</small>
      )}
      <div className="line">
        <button className="primary" onClick={play}>
          {active && !finished ? (
            <Pause size={16} />
          ) : (
            <Play fill="currentColor" size={15} />
          )}
          {finished
            ? "Start again"
            : active
              ? "Pause"
              : timer.left !== null
                ? "Resume"
                : "Start focus"}
        </button>
        <button
          className="chip square"
          aria-label="Reset timer"
          onClick={reset}
        >
          <RotateCcw size={17} />
        </button>
      </div>
    </section>
  );
  if (compact)
    return (
      <Quick
        draft={query}
        type={type}
        ready={ready}
        busy={saving}
        generating={generating}
        stop={stop}
        model={model}
        models={models}
        pick={pick}
        discover={discover}
        context={context}
        setContext={setContext}
        send={send}
        saveNote={(name, text) =>
          p.work.options.paused
            ? Promise.resolve(false)
            : save({
                work: {
                  ...p.work,
                  records: [
                    ...p.work.records,
                    make("Note", name, text, "Quick attachment"),
                  ],
                },
              })
        }
        reply={chat.at(-1) || ""}
        notice={notice}
        status={statusText}
        reload={load}
        error={err}
      />
    );
  const onToday = page === "Today";
  const add = (
    <button
      className="add"
      onClick={() => startEdit({ ...newTask(), project: project || null })}
    >
      <Plus size={17} />
      Add task
    </button>
  );
  const warning = (
    <div role="alert">
      {err}
      <button onClick={load}>Retry</button>
    </div>
  );
  return (
    <div
      style={{ fontSize: s.scale + "%" }}
      className={
        "shell " +
        (small ? "small " : "") +
        (compact ? "compact " : "") +
        (s.motion ? "motion" : "")
      }
    >
      {!compact && (
        <aside>
          <div className="brand">
            <Mark />
            <strong>MIORI</strong>
          </div>
          {(Object.keys(pages) as Page[]).map((name, i) => {
            const Icon = pages[name];
            return (
              <div key={name} className={"nav n" + i}>
                {i === 2 && <small>Workspace</small>}
                {i === 11 && <small>Personal</small>}
                <button
                  title={name}
                  className={page === name ? "selected" : ""}
                  onClick={() => navigate(name)}
                >
                  <Icon />
                  <span>{name}</span>
                </button>
              </div>
            );
          })}
          <button className="user" onClick={() => navigate("Settings")}>
            <span>{s.name ? s.name[0].toUpperCase() : <Moon size={20} />}</span>
            <div>
              <b>{s.name || "My profile"}</b>
              <small>Local account</small>
            </div>
            <ChevronRight size={16} />
          </button>
        </aside>
      )}
      <main>
        <header className="top">
          {!compact && (
            <button
              className="square"
              aria-label="Toggle sidebar"
              onClick={() => collapse(!small)}
            >
              <PanelLeft />
            </button>
          )}
          <h2>{compact ? "Miori" : page}</h2>
          <button className="pill" onClick={() => dialog("Connection")}>
            <i className={!ready || err ? "off" : ""} />
            {err
              ? "Disconnected"
              : !ready
                ? "Connecting"
                : native
                  ? "Local mode"
                  : "Browser preview"}
          </button>
          {!compact && (
            <button
              className="square"
              aria-label="Notifications"
              onClick={() => navigate("Reminders")}
            >
              <Bell />
              {total > 0 && <em>{total}</em>}
            </button>
          )}
        </header>
        {err && !modal && warning}
        <article key={page}>
          {page in modules && <Workspace {...{ page, p, save, load, now }} />}
          {total > 0 && page !== "Reminders" && (
            <button className="dueStrip" onClick={() => navigate("Reminders")}>
              <Bell />
              {finished ? "Focus session complete" : pending[0]?.title} · Review
              alerts
              <ChevronRight />
            </button>
          )}
          {onToday && (
            <>
              {native && (
                <InboxLink
                  version={p.version}
                  open={() => navigate("Mission Control")}
                />
              )}
              <section className="hero">
                <div className="portrait">
                  <Portrait />
                </div>
                <div className="copy">
                  <div className="date">
                    <CalendarDays size={16} />
                    {new Date(now).toLocaleDateString("en-US", {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                    })}
                  </div>
                  <h1>
                    {s.name ? (
                      <>
                        {now && new Date(now).getHours() < 12
                          ? "Morning"
                          : "Hello"}
                        , <span>{s.name}</span>
                      </>
                    ) : (
                      <>
                        Hi, I’m <span>Miori</span>
                      </>
                    )}{" "}
                    <span className="stars">
                      ✦<sup>✧</sup>
                    </span>
                  </h1>
                  <p>
                    {total
                      ? total +
                        " alert" +
                        (total === 1 ? " is" : "s are") +
                        " waiting in your inbox."
                      : "What would you like to do today?"}
                  </p>
                  {composer}
                  <div className="line shortcuts">
                    <button onClick={() => startEdit()}>
                      <Plus />
                      Add task
                    </button>
                    <button
                      onClick={() =>
                        startEdit(newTask("", now + 3600000), "Reminder")
                      }
                    >
                      <Bell />
                      Set reminder
                    </button>
                    <button onClick={() => navigate("Focus")}>
                      <Clock />
                      Focus
                    </button>
                  </div>
                </div>
              </section>
              <div className="grid">
                <section className="card">
                  <header>
                    <CircleCheck />
                    <h2>Today’s tasks</h2>
                    <span className="counter">
                      {daily.filter((t) => t.done).length}/{daily.length}
                    </span>
                    <button className="link" onClick={() => navigate("Tasks")}>
                      View all
                      <ChevronRight size={15} />
                    </button>
                  </header>
                  <div className="body">{rows(daily, true)}</div>
                  {add}
                </section>
                {focus}
              </div>
              <section className="card alerts">
                <header>
                  <Bell />
                  <h2>Reminders</h2>
                  <button
                    className="link"
                    onClick={() => navigate("Reminders")}
                  >
                    View all
                    <ChevronRight size={15} />
                  </button>
                </header>
                {reminders.length ? (
                  rows(reminders.slice(0, 2))
                ) : (
                  <small>No reminders scheduled</small>
                )}
              </section>
            </>
          )}
          {page === "Chat" && (
            <div className="chat">
              {native && (
                <div className="line">
                  {!compact && !generating && (
                    <TaskProposal {...{ p, model, now, load }} />
                  )}
                  {
                    <select
                      aria-label="Chat mode"
                      value={model}
                      disabled={generating}
                      onChange={(e) => {
                        pick(e.target.value);
                        localStorage.setItem(
                          "miori-model",
                          e.target.value.startsWith("@") ? "" : e.target.value,
                        );
                        setContext(false);
                        report("");
                      }}
                    >
                      <option value="">Local commands</option>
                      <optgroup label="Online · confirm each send">
                        <option value="@groq">Groq · Llama 3.1 8B</option>
                        <option value="@nemotron">
                          OpenRouter · Nemotron Lightning (free)
                        </option>
                        <option value="@ultra">
                          OpenRouter · Nemotron Ultra (free)
                        </option>
                      </optgroup>
                      {models.map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  }
                  {generating ? (
                    <button className="chip" onClick={stop}>
                      Stop reply
                    </button>
                  ) : (
                    <button className="chip" onClick={discover}>
                      Find Ollama models
                    </button>
                  )}
                  {statusText && <small role="status">{statusText}</small>}
                </div>
              )}
              {model && (
                <label className="history-choice">
                  <input
                    type="checkbox"
                    disabled={generating}
                    checked={context}
                    onChange={(e) => setContext(e.target.checked)}
                  />
                  Include the last two turns with each local request
                </label>
              )}
              <div className="messages">
                <div className="bubble hello">
                  <div className="mini">
                    <Chibi
                      mode={activity.mode}
                      mouth={activity.mouth}
                      moving={localStorage.getItem("miori-motion") !== "off"}
                    />
                  </div>
                  <span>
                    {model
                      ? (context
                          ? "This message and up to two previous turns go to "
                          : "Only your next message goes to ") +
                        (model.startsWith("@")
                          ? (model === "@groq" ? "Groq" : "OpenRouter") +
                            " online after review."
                          : model + " on this computer.") +
                        " AI replies cannot change your tasks."
                      : "I can save tasks, list your day, set reminders and start focus sessions."}
                  </span>
                </div>
                {chat.map((text, i) => (
                  <div key={i} className={"bubble " + (i % 2 ? "" : "mine")}>
                    {text || (generating ? "Thinking…" : "No text returned")}
                  </div>
                ))}
                <div ref={end} />
              </div>
              <div className="line">
                {!model &&
                  ["List today", "Add task ", "Remind me to ", "Focus 25"].map(
                    (q) => (
                      <button key={q} className="chip" onClick={() => type(q)}>
                        {q}
                      </button>
                    ),
                  )}
              </div>
              {native &&
                !compact &&
                p.work.options.speech &&
                !p.work.options.paused &&
                !generating && <Voice insert={type} last={chat.at(-1) || ""} />}
              {composer}
              <small>
                {model.startsWith("@")
                  ? model === "@groq"
                    ? "Groq · Online"
                    : "OpenRouter · Online"
                  : model
                    ? "Ollama · On device"
                    : "Local commands"}{" "}
                ·{" "}
                {p.work.options.history
                  ? "Local chat history"
                  : "Chat clears on quit"}
              </small>
            </div>
          )}
          {page === "Projects" && (
            <>
              <header>
                <h2>My projects</h2>
                <button
                  className="primary"
                  onClick={() => {
                    select("");
                    dialog("Project");
                  }}
                >
                  <Plus />
                  New project
                </button>
              </header>
              {!projects.length && (
                <p>
                  Create a project to group related tasks and track progress.
                </p>
              )}
              {projects.map((o) => {
                const list = tasks.filter((t) => t.project === o.id);
                return (
                  <div className="card" key={o.id}>
                    <header>
                      <FolderClosed />
                      <button
                        className="title"
                        onClick={() => {
                          navigate("Tasks");
                          select(o.id);
                        }}
                      >
                        {o.title}
                        <small>
                          {list.filter((t) => t.done).length} of {list.length}{" "}
                          complete
                        </small>
                      </button>
                      <button
                        aria-label="Edit project"
                        onClick={() => {
                          select(o.id);
                          dialog("Project");
                        }}
                      >
                        <Pencil />
                      </button>
                    </header>
                  </div>
                );
              })}
            </>
          )}
          {page === "Tasks" && (
            <section className="card">
              <div className="line">
                <input
                  placeholder="Search tasks"
                  value={search}
                  onChange={(e) => filter(e.target.value)}
                />
                <select
                  aria-label="Project filter"
                  value={project}
                  onChange={(e) => select(e.target.value)}
                >
                  <option value="">All projects</option>
                  {projects.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.title}
                    </option>
                  ))}
                </select>
                <select
                  aria-label="Status filter"
                  value={status}
                  onChange={(e) => choose(e.target.value)}
                >
                  {["All", "Open", "Completed"].map((o) => (
                    <option key={o}>{o}</option>
                  ))}
                </select>
                {add}
              </div>
              <div className="line">
                <button className="chip" onClick={() => toggleBoard(!board)}>
                  {board ? "List view" : "Board view"}
                </button>
                {undo && undo.version === p.version && (
                  <button
                    className="chip"
                    onClick={() =>
                      save({ tasks: undo.tasks }, "Task changes undone", true)
                    }
                  >
                    Undo task change
                  </button>
                )}
              </div>
              {board ? (
                <Board
                  tasks={filteredTasks}
                  all={tasks}
                  put={put}
                  edit={startEdit}
                />
              ) : (
                rows(filteredTasks)
              )}
            </section>
          )}
          {page === "Reminders" && (
            <section className="card">
              <header>
                <Bell />
                <h2>Inbox</h2>
                <button
                  className="primary"
                  onClick={() =>
                    startEdit(newTask("", now + 3600000), "Reminder")
                  }
                >
                  <Plus />
                  Set reminder
                </button>
              </header>
              <p>
                Alerts appear here while MIORI is open. Missed reminders stay
                until you complete or snooze them.
              </p>
              {finished && (
                <button className="chip" onClick={reset}>
                  Focus session complete · Dismiss
                </button>
              )}
              {rows(reminders)}
            </section>
          )}
          {page === "Focus" && (
            <div className="central">
              {focus}
              <section className="card">
                <h2>Choose a session</h2>
                <div className="line">
                  {[15, 25, 45, 60].map((n) => (
                    <button
                      key={n}
                      disabled={active || timer.left !== null}
                      className={timer.minutes === n ? "primary" : "chip"}
                      onClick={() => save({ timer: { ...timer, minutes: n } })}
                    >
                      {n} min
                    </button>
                  ))}
                </div>
                <p>
                  Use timer settings to link a task. Reset the session before
                  changing its duration.
                </p>
              </section>
            </div>
          )}
          {(page === "Settings" || page === "Companion") && (
            <div className="central">
              {page === "Companion" && (
                <>
                  <Studio />
                  <PetControls />
                  {studioLink}
                </>
              )}
              <form
                key={p.version}
                className="card fields"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  save(
                    {
                      settings:
                        page === "Settings"
                          ? {
                              ...s,
                              name: String(f.get("name")).trim(),
                              scale: Number(f.get("scale")),
                              motion: f.has("motion"),
                            }
                          : {
                              ...s,
                              pinned: f.has("pinned"),
                              visible: f.has("visible"),
                              size: Number(f.get("size")),
                            },
                    },
                    "Preferences saved",
                  );
                }}
              >
                {page === "Settings" ? (
                  <>
                    <h2>Personal preferences</h2>
                    <label>
                      What should I call you?
                      <input name="name" maxLength={40} defaultValue={s.name} />
                    </label>
                    <label>
                      Text size
                      <select name="scale" defaultValue={s.scale}>
                        {[90, 100, 110, 125].map((n) => (
                          <option key={n} value={n}>
                            {n}%
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        name="motion"
                        defaultChecked={s.motion}
                      />{" "}
                      Gentle portrait motion
                    </label>
                  </>
                ) : (
                  <>
                    <h2>Desktop companion</h2>
                    <p>
                      Drag Miori to move her. Double-click to chat. Use the tray
                      to center her again.
                    </p>
                    {!native && (
                      <p>Floating windows require the Windows app.</p>
                    )}
                    <label>
                      <input
                        type="checkbox"
                        name="visible"
                        defaultChecked={s.visible}
                      />{" "}
                      Show on desktop
                    </label>
                    <label>
                      <input
                        type="checkbox"
                        name="pinned"
                        defaultChecked={s.pinned}
                      />{" "}
                      Always on top
                    </label>
                    <label>
                      Height in pixels
                      <input
                        name="size"
                        type="number"
                        min="200"
                        max="540"
                        required
                        defaultValue={s.size}
                      />
                    </label>
                  </>
                )}
                <button
                  className="primary"
                  disabled={saving || (!native && page === "Companion")}
                >
                  Save changes
                </button>
              </form>
              {page === "Settings" && (
                <Workspace {...{ page, p, save, load, now }} />
              )}
              {page === "Settings" && (
                <section className="card">
                  <header>
                    <ShieldCheck />
                    <h2>Privacy</h2>
                  </header>
                  <p>
                    Local profile storage. No passive listening or screen
                    monitoring.
                  </p>
                  <button className="chip" onClick={() => dialog("Connection")}>
                    Connection details
                  </button>
                </section>
              )}
            </div>
          )}
          {page === "Projects" && (
            <Workspace {...{ page, p, save, load, now }} />
          )}
        </article>
        {notice && (
          <div className="toast" role="status">
            {notice}
          </div>
        )}
      </main>
      <dialog ref={ref} onCancel={() => dialog("")}>
        <header>
          <h2>{modal}</h2>
          <button
            aria-label="Close"
            className="square"
            onClick={() => dialog("")}
          >
            <X />
          </button>
        </header>
        {err && warning}
        {modal === "Connection" && (
          <>
            <p>
              {native
                ? "Windows desktop · Local SQLite storage"
                : "Browser preview · Separate browser storage"}
            </p>
            <p>
              {err
                ? "Connection failed"
                : ready
                  ? "Connected · Profile revision " + p.version
                  : "Starting…"}
            </p>
            <button
              className="chip"
              onClick={async () => {
                await load();
                dialog("");
              }}
            >
              Refresh
            </button>
          </>
        )}
        {draft && (modal === "Task" || modal === "Reminder") && (
          <form
            className="fields"
            key={draft.id}
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                date = String(f.get("remind"));
              put(
                {
                  ...draft,
                  title: String(f.get("title")).trim(),
                  due: String(f.get("due")) || null,
                  project: String(f.get("project")) || null,
                  priority: String(f.get("priority")),
                  after: String(f.get("after") || "") || null,
                  minutes: Number(f.get("minutes")),
                  remind: date ? new Date(date).getTime() : null,
                  repeat: date ? String(f.get("repeat")) : "Once",
                },
                "Saved",
              );
            }}
          >
            <label>
              Title
              <input
                name="title"
                autoFocus
                required
                pattern=".*\S.*"
                maxLength={200}
                defaultValue={draft.title}
              />
            </label>
            <div className="line">
              <label>
                Due date
                <input name="due" type="date" defaultValue={draft.due ?? ""} />
              </label>
              <label>
                Priority
                <select name="priority" defaultValue={draft.priority}>
                  {["High", "Normal", "Low"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Project
              <select name="project" defaultValue={draft.project ?? ""}>
                <option value="">No project</option>
                {projects.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title}
                  </option>
                ))}
              </select>
            </label>
            <div className="line">
              <label>
                Reminder · local time
                <input
                  name="remind"
                  type="datetime-local"
                  required={modal === "Reminder"}
                  defaultValue={draft.remind ? dateString(draft.remind) : ""}
                />
              </label>
              <label>
                Repeat
                <select name="repeat" defaultValue={draft.repeat}>
                  {["Once", "Daily", "Weekly"].map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>
              Estimated minutes
              <input
                name="minutes"
                type="number"
                min={5}
                max={480}
                required
                defaultValue={draft.minutes ?? 30}
              />
            </label>
            <label>
              After task
              <select name="after" defaultValue={draft.after ?? ""}>
                <option value="">No prerequisite</option>
                {tasks
                  .filter((t) => t.id !== draft.id)
                  .map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
              </select>
            </label>
            <button className="primary" disabled={saving}>
              Save {modal.toLowerCase()}
            </button>
            {tasks.some((t) => t.id === draft.id) && (
              <button type="button" onClick={() => dialog("Delete task?")}>
                <Trash2 />
                Delete
              </button>
            )}
          </form>
        )}
        {modal === "Delete task?" && draft && (
          <button
            className="primary"
            onClick={() =>
              save(
                {
                  tasks: tasks
                    .filter((t) => t.id !== draft.id)
                    .map((t) =>
                      t.after === draft.id ? { ...t, after: null } : t,
                    ),
                  timer:
                    timer.task === draft.id ? { ...timer, task: null } : timer,
                },
                "Deleted",
              )
            }
          >
            Confirm deletion
          </button>
        )}
        {modal === "Project" && (
          <form
            className="fields"
            onSubmit={(e) => {
              e.preventDefault();
              const title = String(
                new FormData(e.currentTarget).get("title"),
              ).trim();
              save({
                projects: project
                  ? projects.map((o) =>
                      o.id === project ? { ...o, title } : o,
                    )
                  : [...projects, { title, id: crypto.randomUUID() }],
              });
            }}
          >
            <input
              name="title"
              aria-label="Project name"
              placeholder="Project name"
              pattern=".*\S.*"
              required
              maxLength={80}
              defaultValue={projects.find((o) => o.id === project)?.title}
            />
            <button className="primary">Save project</button>
            {project && (
              <button type="button" onClick={() => dialog("Remove project?")}>
                Remove project
              </button>
            )}
          </form>
        )}
        {modal === "Remove project?" && (
          <button
            className="primary"
            onClick={() =>
              save({
                projects: projects.filter((o) => o.id !== project),
                work: {
                  ...p.work,
                  records: p.work.records.map((i) =>
                    i.project === project ? { ...i, project: null } : i,
                  ),
                },
                tasks: tasks.map((t) =>
                  t.project === project ? { ...t, project: null } : t,
                ),
              })
            }
          >
            Remove and keep tasks
          </button>
        )}
        {modal === "Timer settings" && (
          <form
            className="fields"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              save({
                timer: {
                  ...timer,
                  minutes: Number(f.get("minutes") ?? timer.minutes),
                  task: String(f.get("task")) || null,
                },
              });
            }}
          >
            <label>
              Minutes
              <input
                disabled={active || timer.left !== null}
                name="minutes"
                defaultValue={timer.minutes}
                type="number"
                min="1"
                max="180"
                required
              />
            </label>
            <label>
              Focus task
              <select name="task" defaultValue={timer.task ?? ""}>
                <option value="">No task</option>
                {tasks.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            </label>
            <button className="primary">Apply</button>
          </form>
        )}
      </dialog>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  location.hash === "#avatar" ? <Avatar /> : <App />,
);
