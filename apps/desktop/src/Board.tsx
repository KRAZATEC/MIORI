import { useState } from "react";
import { finish, type Task } from "./model";
export const lanes = ["To do", "In progress", "Done"];
export function moveTask(task: Task, to: number, now: number) {
  if (to === 2 && !task.done) return { ...finish(task, now), started: false };
  return { ...task, done: to === 2, started: to === 1 };
}
export function Board({
  tasks,
  all,
  put,
  edit,
}: {
  tasks: Task[];
  all: Task[];
  put: (t: Task, m?: string) => Promise<boolean>;
  edit: (t: Task) => void;
}) {
  const [note, show] = useState("");
  async function move(t: Task, n: number) {
    if (n !== 0 && t.after && all.some((a) => a.id === t.after && !a.done)) {
      show("Finish the prerequisite first.");
      return;
    }
    if (await put(moveTask(t, n, Date.now())))
      show(
        n === 2 && t.remind && t.repeat !== "Once"
          ? "Next occurrence scheduled."
          : "",
      );
  }
  return (
    <>
      {note && <small role="status">{note}</small>}
      <div className="kanban">
        {lanes.map((lane, n) => {
          const cards = tasks.filter(
            (t) => (t.done ? 2 : t.started ? 1 : 0) === n,
          );
          return (
            <section
              key={lane}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const t = tasks.find(
                  (t) =>
                    t.id === e.dataTransfer.getData("application/miori-task"),
                );
                if (t) void move(t, n);
              }}
            >
              <h3>
                {lane} · {cards.length}
              </h3>
              {cards.map((t) => (
                <div
                  draggable
                  key={t.id}
                  onDragStart={(e) =>
                    e.dataTransfer.setData("application/miori-task", t.id)
                  }
                >
                  <button className="link" onClick={() => edit(t)}>
                    {t.title}
                  </button>
                  <small>
                    {t.due || "Unscheduled"} · {t.minutes || 30} min
                  </small>
                  <select
                    aria-label={"Move " + t.title}
                    value={n}
                    onChange={(e) => move(t, Number(e.target.value))}
                  >
                    {lanes.map((s, i) => (
                      <option key={s} value={i}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </section>
          );
        })}
      </div>
    </>
  );
}
