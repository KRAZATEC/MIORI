import { useState, useEffect } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { native, newTask, type Profile } from "./model";
import { device, localDay, type Block } from "./work";
import { calendarText, readCalendar } from "./calendar";

export function useStudioLink(mode: string, mouth: number, paused: boolean) {
  const [status, set] = useState("Disconnected"),
    [active, start] = useState(false);
  useEffect(() => {
    if (active && !paused)
      void invoke("pose", { mode, mouth: Math.round(mouth * 100) });
  }, [active, mode, mouth, paused]);
  async function toggle() {
    const events = new Channel<string>();
    if (active) {
      await invoke("studio", { connect: false, events });
      return;
    }
    start(true);
    set("Waiting for approval in VTube Studio…");
    events.onmessage = set;
    try {
      await invoke("studio", { connect: true, events });
      set("Disconnected");
    } catch (e) {
      set(String(e));
    } finally {
      start(false);
    }
  }
  return (
    native && (
      <section className="card fields">
        <h2>Live2D · VTube Studio</h2>
        <small>
          Load your model and enable the local API on port 8001. This session
          drives head angle, eyes, smile and speech in Studio. No camera, audio
          or chat text is sent.
        </small>
        <div className="line">
          <button
            className="chip"
            disabled={paused && !active}
            onClick={toggle}
          >
            {active ? "Disconnect" : "Connect model"}
          </button>
          <small role="status">{status}</small>
        </div>
      </section>
    )
  );
}
type Props = {
  p: Profile;
  save: (changes: Partial<Profile>, msg?: string) => Promise<boolean>;
  calendar?: boolean;
  preview?: (blocks: Block[], errors: string[]) => void;
};
type Issue = { number: number; title: string; pr: boolean };
export function Connections({ p, save, calendar, preview }: Props) {
  const [repo, edit] = useState(""),
    [issues, list] = useState<Issue[]>([]),
    [files, show] = useState<string[]>([]),
    [message, set] = useState(""),
    [busy, wait] = useState(false),
    [draft, write] = useState("");
  const off = p.work.options.paused || busy,
    locked = off || !native || !p.work.options.desktop;
  async function run(action: string, value = "") {
    wait(true);
    set("Waiting for Windows…");
    try {
      const result = await device(action, value);
      if (action === "github") {
        list(JSON.parse(result));
        set(
          result === "[]"
            ? "No open issues or pull requests."
            : "Review each title before adding a task.",
        );
      } else if (action === "inventory") {
        show(JSON.parse(result));
        set(
          result === "[]"
            ? "No MIORI reports found."
            : "Choose a report to archive.",
        );
      } else {
        set(result);
        if (action === "archive") show(files.filter((f) => f !== value));
        write("");
      }
    } catch (e) {
      set(String(e));
    } finally {
      wait(false);
    }
  }
  const blocks = p.work.blocks;
  return (
    <section className="card fields">
      <h2>{calendar ? "Calendar exchange" : "Connected workflows"}</h2>
      {calendar ? (
        <>
          <small>
            Import up to 500 single events with UTC or named time zones.
            Ambiguous clock changes are skipped. Unsupported items and overlaps
            are skipped. Review before applying.
          </small>
          <input
            type="file"
            aria-label="Import iCalendar"
            accept=".ics"
            disabled={off || !preview}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (!f) return;
              try {
                if (f.size > 512000) throw Error("File exceeds 500 KB.");
                const r = readCalendar(await f.text(), blocks);
                set(
                  r.blocks.length -
                    blocks.length +
                    (r.blocks.length - blocks.length === 1
                      ? " new block · "
                      : " new blocks · ") +
                    r.errors.length +
                    " skipped. " +
                    r.errors.slice(0, 4).join(" · "),
                );
                if (r.blocks.length > blocks.length)
                  preview?.(r.blocks, r.errors);
              } catch (err) {
                set(String(err));
              }
            }}
          />
          <button
            className="chip"
            disabled={locked || !blocks.length}
            onClick={() => write(calendarText(blocks))}
          >
            Preview calendar export
          </button>
        </>
      ) : (
        <>
          <small>
            GitHub · Read up to ten open issues and pull requests. Public reads
            need no sign-in. Private reads request a one-time token in a
            separate Windows dialog.
          </small>
          <div className="line">
            <input
              aria-label="GitHub repository"
              placeholder="owner/repository"
              maxLength={140}
              value={repo}
              onChange={(e) => {
                edit(e.target.value);
                list([]);
              }}
              disabled={busy}
            />
            <button
              className="chip"
              disabled={locked || !repo.trim()}
              onClick={() => run("github", repo.trim())}
            >
              Fetch issues
            </button>
            <button
              className="chip"
              disabled={locked || !repo.trim()}
              onClick={() => run("github", "private:" + repo.trim())}
            >
              Read private repo
            </button>
            {issues.length > 0 && (
              <button
                className="chip"
                onClick={() => {
                  list([]);
                  edit("");
                  set("");
                }}
              >
                Clear results
              </button>
            )}
          </div>
          {issues.map((i) => {
            const title = (repo.trim() + " #" + i.number + " " + i.title).slice(
              0,
              200,
            );
            return (
              <div key={i.number} className="line">
                <span>
                  {i.pr ? "PR" : "Issue"} #{i.number} · {i.title}
                </span>
                <button
                  className="chip"
                  disabled={locked || p.tasks.some((t) => t.title === title)}
                  onClick={() =>
                    save({ tasks: [...p.tasks, newTask(title)] }, "Task added")
                  }
                >
                  Add task
                </button>
              </div>
            );
          })}
          <small>
            Report automation · Review a daily briefing, save a verified copy or
            move an existing report into Archive.
          </small>
          <div className="line">
            <button
              className="chip"
              disabled={locked}
              onClick={() =>
                write(
                  [
                    "MIORI · " + localDay(),
                    "",
                    "Today's schedule",
                    ...blocks
                      .filter((b) => localDay(b.start) === localDay())
                      .sort((a, b) => a.start - b.start)
                      .map(
                        (b) =>
                          new Date(b.start).toLocaleTimeString() +
                          " · " +
                          b.title,
                      ),
                    "",
                    "Open tasks",
                    ...p.tasks
                      .filter((t) => !t.done)
                      .map((t) => t.title + " · " + (t.due || "Unscheduled")),
                  ].join("\n"),
                )
              }
            >
              Prepare briefing
            </button>
            <button
              className="chip"
              disabled={locked}
              onClick={() => run("inventory")}
            >
              List reports
            </button>
          </div>
          {files.map((f) => (
            <div key={f} className="line">
              {f}
              <button
                disabled={locked}
                className="chip"
                onClick={() => run("archive", f)}
              >
                Archive
              </button>
            </div>
          ))}
        </>
      )}
      {!p.work.options.desktop && (
        <small>
          Enable Desktop actions in Settings for Windows file operations and
          GitHub.
        </small>
      )}
      {draft && (
        <>
          <textarea aria-label="File preview" rows={6} value={draft} readOnly />
          <div className="line">
            <button
              className="primary"
              disabled={
                locked || new TextEncoder().encode(draft).length > 60000
              }
              onClick={() => run(calendar ? "calendar" : "briefing", draft)}
            >
              Save verified copy
            </button>
            <button disabled={busy} className="chip" onClick={() => write("")}>
              Discard
            </button>
          </div>
          {new TextEncoder().encode(draft).length > 60000 && (
            <small>Export exceeds the 60 KB limit.</small>
          )}
        </>
      )}
      {busy && (
        <button className="chip" onClick={() => invoke("silence")}>
          Stop request
        </button>
      )}
      {message && <small role="status">{message}</small>}
    </section>
  );
}
