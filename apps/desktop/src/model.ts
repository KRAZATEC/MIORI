import { invoke, isTauri } from "@tauri-apps/api/core";
export const native = isTauri();
import { dateString, blankWork, type Work } from "./work";
export type Task = {
  started?: boolean;
  after?: string | null;
  minutes?: number;
  id: string;
  title: string;
  done: boolean;
  priority: string;
  due: string | null;
  remind: number | null;
  repeat: string;
  project: string | null;
};
export type Timer = {
  minutes: number;
  end: number | null;
  left: number | null;
  task: string | null;
};
export type Profile = {
  work: Work;
  version: number;
  tasks: Task[];
  projects: { id: string; title: string }[];
  timer: Timer;
  settings: {
    name: string;
    size: number;
    motion: boolean;
    pinned: boolean;
    visible: boolean;
    scale: number;
  };
};
export const blank: Profile = {
  work: blankWork,
  version: 0,
  tasks: [],
  projects: [],
  timer: { minutes: 25, end: null, left: null, task: null },
  settings: {
    name: "",
    motion: false,
    pinned: true,
    visible: false,
    size: 320,
    scale: 100,
  },
};
export { dateString } from "./work";
export const newTask = (title = "", remind: number | null = null): Task => ({
  id: crypto.randomUUID(),
  title,
  remind,
  due: dateString(remind ?? Date.now()).slice(0, 10),
  done: false,
  priority: "Normal",
  project: null,
  repeat: "Once",
});
export function finish(t: Task, now: number) {
  if (t.remind && t.repeat !== "Once" && !t.done) {
    const d = new Date(t.remind);
    do {
      d.setDate(d.getDate() + (t.repeat === "Daily" ? 1 : 7));
    } while (d.getTime() <= now);
    return {
      ...t,
      remind: d.getTime(),
      due: dateString(d.getTime()).slice(0, 10),
    };
  }
  return { ...t, done: !t.done };
}
export async function profile(data?: Profile): Promise<Profile> {
  if (native) return invoke("profile", { data: data ?? null, health: false });
  const current =
    JSON.parse(localStorage.getItem("miori.preview") || "null") ?? blank;
  if (!data) return { ...current, work: current.work ?? blankWork };
  if (current.version !== data.version)
    throw Error("Reload to see the latest changes.");
  const next = { ...data, version: data.version + 1 };
  localStorage.setItem("miori.preview", JSON.stringify(next));
  return next;
}
export async function health() {
  if (native)
    return invoke<{ ok: boolean; version: number }>("profile", {
      data: null,
      health: true,
    });
  return { ok: true, version: (await profile()).version };
}
export function parse(text: string, now: number) {
  const numerals: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    fifteen: 15,
    twenty: 20,
    thirty: 30,
  };
  text = text
    .trim()
    .replace(/[.!?]+$/, "")
    .replace(/ in ([a-z]+) (minutes?|hours?)$/i, (raw, w, unit) =>
      numerals[w.toLowerCase()]
        ? " in " + numerals[w.toLowerCase()] + " " + unit
        : raw,
    );
  const reminder = /^remind me to (.+) in (\d{1,4}) (minutes?|hours?)$/i.exec(
    text,
  );
  if (reminder && +reminder[2] > 0)
    return newTask(
      reminder[1],
      now + Number(reminder[2]) * (/^h/i.test(reminder[3]) ? 3600000 : 60000),
    );
  const task = /^(?:add|create) (?:a )?task[: ]+(.+)/i.exec(text);
  if (task) return newTask(task[1]);
  return null;
}
