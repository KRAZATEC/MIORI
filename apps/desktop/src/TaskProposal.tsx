import { useState, useRef, useEffect } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { type Profile, type Task } from "./model";
import { operate, sensitive, search } from "./work";

type Preview = { key: string; expires: number; tasks: Task[] };
export function TaskProposal({
  p,
  model,
  now,
  load,
}: {
  p: Profile;
  model: string;
  now: number;
  load: () => Promise<void>;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, wait] = useState(false),
    [prompt, edit] = useState(""),
    [review, show] = useState<Preview | null>(null),
    [status, tell] = useState(""),
    [version, base] = useState(p.version),
    [context, select] = useState("");
  const memories = search(p.work.records, "", now).slice(0, 30);
  const selected = memories.find((m) => m.id === context);
  const token = useRef(0);
  useEffect(
    () => () => {
      token.current++;
    },
    [],
  );
  async function preview() {
    if (!prompt.trim() || busy || sensitive(prompt)) {
      tell("Enter a request without private credentials.");
      return;
    }
    wait(true);
    tell("Preparing a proposal…");
    const id = ++token.current;
    base(p.version);
    try {
      let steps: unknown;
      if (model) {
        let output = "";
        const channel = new Channel<string>();
        channel.onmessage = (part) => {
          output += part;
        };
        const request =
          prompt +
          (selected
            ? "\nOptional memory for this task only: " +
              selected.title +
              " " +
              selected.text.slice(0, 500)
            : "");
        await invoke("ask_model", {
          model,
          prompt: request,
          channel,
          planning: true,
        });
        if (token.current !== id) return;
        const parsed = JSON.parse(output);
        if (
          typeof parsed !== "object" ||
          !parsed ||
          Object.keys(parsed).join() !== "steps"
        )
          throw Error("Invalid model plan");
        steps = parsed.steps;
      } else
        steps = prompt
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean)
          .map((title) => ({ title, tool: "tasks.create", minutes: 30 }));
      if (!Array.isArray(steps) || !steps.length || steps.length > 8)
        throw Error("Use one to eight tasks.");
      const plan = await operate<Preview>("propose", p.version, { steps });
      if (id !== token.current) return;
      show(plan);
      tell("Review the exact tasks. Nothing has been added yet.");
    } catch (e) {
      if (id === token.current)
        tell(
          e instanceof SyntaxError
            ? "The model returned an invalid proposal. No tasks were added."
            : String(e),
        );
    } finally {
      if (id === token.current) wait(false);
    }
  }
  async function respond(approve: boolean) {
    if (!review) return;
    wait(true);
    try {
      const r = await operate<{ ids?: string[] }>(
        approve ? "approve" : "decline",
        version,
        { key: review.key },
      );
      tell(
        approve
          ? "Created and verified · " + r.ids?.join(", ")
          : "Declined. No tasks added.",
      );
      show(null);
      edit("");
      select("");
      await load();
    } catch (e) {
      tell(String(e));
      show(null);
      await load();
    } finally {
      wait(false);
    }
  }
  function close() {
    if (busy && model) void invoke("stop_reply");
    if (review && !busy)
      void operate("decline", version, { key: review.key }).catch(() => {});
    token.current++;
    wait(false);
    show(null);
    tell("");
    select("");
    ref.current?.close();
  }
  return (
    <>
      <button
        className="chip"
        disabled={p.work.options.paused}
        onClick={() => ref.current?.showModal()}
      >
        Plan tasks
      </button>
      <dialog ref={ref} onCancel={close}>
        <header>
          <h2>Plan tasks</h2>
          <button disabled={busy && !!review} onClick={close}>
            Close
          </button>
        </header>
        <div className="workspace">
          <small>
            {model
              ? "Generate up to eight proposed tasks with " +
                model +
                (model.startsWith("@")
                  ? ". Your request and selected memory go online after review."
                  : ". Only this request and the selected memory go to the local model.")
              : "Enter one task per line, up to eight. Each starts with a 30-minute estimate."}
          </small>
          {!review && (
            <>
              <textarea
                aria-label="Task plan"
                value={prompt}
                maxLength={1400}
                rows={6}
                disabled={busy}
                onChange={(e) => edit(e.target.value)}
              />
              {model && (
                <>
                  <select
                    disabled={busy}
                    value={context}
                    onChange={(e) => select(e.target.value)}
                  >
                    <option value="">No memory attached</option>
                    {memories.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title}
                      </option>
                    ))}
                  </select>
                  {selected && (
                    <small>
                      {selected.origin} · {selected.title} ·{" "}
                      {selected.text.slice(0, 500)}
                    </small>
                  )}
                </>
              )}
              <button
                className="primary"
                disabled={busy || !prompt.trim() || p.work.options.paused}
                onClick={preview}
              >
                Preview tasks
              </button>
            </>
          )}
          <small role="status" style={{ overflowWrap: "anywhere" }}>
            {status}
          </small>
          {review && (
            <>
              {review.tasks.map((t) => (
                <div className="line" key={t.id}>
                  <b style={{ overflowWrap: "anywhere" }}>{t.title}</b>
                  <small>{t.minutes} minutes · undated</small>
                </div>
              ))}
              <small>
                {p.version !== version
                  ? "Your profile changed. Close and preview again."
                  : Math.max(0, Math.ceil((review.expires - now) / 1000)) +
                    " seconds left"}
              </small>
              <div className="line">
                <button
                  className="primary"
                  disabled={
                    busy ||
                    now >= review.expires ||
                    version !== p.version ||
                    p.work.options.paused
                  }
                  onClick={() => respond(true)}
                >
                  Approve once
                </button>
                <button disabled={busy} onClick={() => respond(false)}>
                  Decline
                </button>
              </div>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
