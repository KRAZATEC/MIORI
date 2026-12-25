import { Channel } from "@tauri-apps/api/core";
import { invoke } from "@tauri-apps/api/core";
import type { Task } from "./model";
export const dateString = (n = Date.now()) => {
  const d = new Date(n);
  return new Date(n - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
export type Kind =
  | "Memory"
  | "Note"
  | "Card"
  | "Decision"
  | "Milestone"
  | "Habit"
  | "Draft"
  | "Source";
export type Entry = {
  id: string;
  kind: Kind;
  title: string;
  text: string;
  origin: string;
  updated: number;
  pinned: boolean;
  expires: number | null;
  interval: number;
  dates: string[];
  project: string | null;
};
export type Block = {
  id: string;
  task: string | null;
  title: string;
  start: number;
  minutes: number;
};
export const options = {
  paused: false,
  alerts: false,
  quiet: true,
  speech: false,
  routine: false,
  desktop: false,
  topic: "",
  feed: "NASA",
  daily: false,
  history: false,
};
export type Work = {
  options: typeof options;
  records: Entry[];
  blocks: Block[];
  history: string[];
};
export const blankWork: Work = {
  records: [],
  blocks: [],
  options,
  history: [],
};
export const make = (
  kind: Kind,
  title = "",
  text = "",
  origin = "Manual",
): Entry => ({
  kind,
  id: crypto.randomUUID(),
  title,
  text,
  origin,
  updated: Date.now(),
  expires: null,
  pinned: false,
  project: null,
  interval: 0,
  dates: [],
});
export function grade(entry: Entry, easy: boolean, now: number) {
  const interval = easy ? Math.min(365, Math.max(1, entry.interval * 2)) : 0;
  return {
    ...entry,
    updated: now,
    interval,
    expires: now + (easy ? interval * 86400000 : 600000),
  };
}
export function search(list: Entry[], q: string, now: number) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  return list
    .filter(
      (e) =>
        e.kind === "Memory" &&
        (!e.expires || e.expires > now) &&
        words.every((w) => (e.title + " " + e.text).toLowerCase().includes(w)),
    )
    .sort(
      (a, b) => Number(b.pinned) - Number(a.pinned) || b.updated - a.updated,
    );
}
export function valid(slots: Block[]) {
  const sorted = [...slots].sort((a, b) => a.start - b.start);
  return sorted.every(
    (b, i) =>
      Number.isFinite(b.start) &&
      b.minutes >= 5 &&
      b.minutes <= 720 &&
      (!i || sorted[i - 1].start + sorted[i - 1].minutes * 60000 <= b.start),
  );
}
export function plan(
  tasks: Task[],
  existing: Block[],
  day: string,
  hours: number,
  now: number,
  days = 1,
) {
  const blocks = [...existing];
  const score = (t: Task) =>
    (t.due && t.due <= day ? 10 : 0) +
    (t.priority === "High" ? 5 : t.priority === "Normal" ? 2 : 0);
  const todo = tasks
    .filter((t) => !t.done && !existing.some((b) => b.task === t.id))
    .sort(
      (a, b) =>
        score(b) - score(a) ||
        (a.due || "9999").localeCompare(b.due || "9999") ||
        a.id.localeCompare(b.id),
    );
  const done = new Set(tasks.filter((t) => t.done).map((t) => t.id));
  const extra: Block[] = [];
  for (let d = 0; d < days; d++) {
    const date = new Date(day + "T09:00");
    date.setDate(date.getDate() + d);
    const end = date.getTime() + hours * 3600000;
    let start = Math.max(date.getTime(), Math.ceil(now / 300000) * 300000);
    while (start < end && todo.length) {
      const pos = todo.findIndex((t) => {
        const finish = start + (t.minutes || 30) * 60000;
        return (
          (!t.after ||
            done.has(t.after) ||
            blocks.some(
              (b) => b.task === t.after && b.start + b.minutes * 60000 <= start,
            )) &&
          finish <= end &&
          !blocks.some(
            (b) => b.start < finish && b.start + b.minutes * 60000 > start,
          )
        );
      });
      if (pos < 0) {
        start += 300000;
        continue;
      }
      const [task] = todo.splice(pos, 1);
      const b = {
        task: task.id,
        id: crypto.randomUUID(),
        start,
        minutes: task.minutes || 30,
        title: task.title,
      };
      blocks.push(b);
      extra.push(b);
      start += b.minutes * 60000;
    }
  }
  return {
    blocks,
    extra,
    unplaced: todo.map(
      (t) =>
        t.title +
        (t.after
          ? " · prerequisite or time conflict"
          : " · insufficient free time"),
    ),
  };
}
export const localDay = (n = Date.now()) => dateString(n).slice(0, 10);
export const operate = <T = unknown>(
  op: string,
  version: number,
  fields: Record<string, unknown> = {},
) => invoke<T>("workspace", { data: { op, version, ...fields } });
export const device = (action: string, text = "") =>
  invoke<string>("device", { action, text, mouth: new Channel<number>() });
export const sensitive = (s: string) =>
  /\b(password|secret|bearer|api[ _-]?key|token|private key|passcode|ssn)\b|(?:sk-|gsk_|github_pat_|ghp_)[\w-]{12,}/i.test(
    s,
  );
