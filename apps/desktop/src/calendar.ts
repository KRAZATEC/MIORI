import type { Block } from "./work";
function utc(n: number) {
  return new Date(n)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
}
function fold(value: string) {
  let result = "",
    size = 0;
  const encoder = new TextEncoder();
  for (const c of value) {
    const bytes = encoder.encode(c).length;
    if (size + bytes > 75) {
      result += "\r\n ";
      size = 1;
    }
    result += c;
    size += bytes;
  }
  return result;
}
export function calendarText(blocks: Block[], now = Date.now()) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//MIORI//Calendar 0.4//EN",
  ];
  for (const b of blocks) {
    const title = b.title
      .replace(/\\/g, "\\\\")
      .replace(/\r\n?|\n/g, "\\n")
      .replace(/([;,])/g, "\\$1");
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + b.id + "@miori.local",
      "DTSTAMP:" + utc(now),
      "DTSTART:" + utc(b.start),
      "DTEND:" + utc(b.start + b.minutes * 60000),
      "SUMMARY:" + title,
      "END:VEVENT",
    );
  }
  return [...lines, "END:VCALENDAR", ""].map(fold).join("\r\n");
}
function instant(s: string) {
  if (!/^\d{8}T\d{6}Z$/.test(s)) return NaN;
  const n = Date.parse(
    s.replace(
      /^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/,
      "$1-$2-$3T$4:$5:$6Z",
    ),
  );
  return Number.isFinite(n) && utc(n) === s ? n : NaN;
}
export function zonedInstant(body: string, key: string) {
  const lines = body
    .split(/\r?\n/)
    .filter((l) => l.startsWith(key + ":") || l.startsWith(key + ";"));
  if (lines.length !== 1) return NaN;
  if (lines[0].startsWith(key + ":"))
    return instant(lines[0].slice(key.length + 1));
  const match = /^;TZID=([a-zA-Z0-9_+/-]{1,64}):(\d{8}T\d{6})$/.exec(
    lines[0].slice(key.length),
  );
  if (!match) return NaN;
  const wall = instant(match[2] + "Z");
  if (!Number.isFinite(wall)) return NaN;
  try {
    const fmt = new Intl.DateTimeFormat("en-GB", {
      timeZone: match[1],
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    });
    function local(n: number) {
      const v = Object.fromEntries(
        fmt.formatToParts(n).map((p) => [p.type, p.value]),
      );
      return Date.UTC(
        +v.year,
        +v.month - 1,
        +v.day,
        +v.hour,
        +v.minute,
        +v.second,
      );
    }
    const candidates = new Set<number>();
    for (const side of [-86400000, 0, 86400000]) {
      const probe = wall + side,
        point = wall + probe - local(probe);
      if (local(point) === wall) candidates.add(point);
    }
    return candidates.size === 1 ? [...candidates][0] : NaN;
  } catch {
    return NaN;
  }
}
export function readCalendar(text: string, current: Block[]) {
  if (text.length > 512000 || !text.includes("BEGIN:VCALENDAR"))
    throw Error("Choose an iCalendar file under 500 KB.");
  const blocks = [...current],
    errors: string[] = [];
  const events = text
    .replace(/\r?\n[ \t]/g, "")
    .split(/^BEGIN:VEVENT\r?$/m)
    .slice(1);
  if (!events.length || events.length > 500)
    throw Error("Choose a calendar with 1–500 events.");
  for (const [index, event] of events.entries()) {
    const body = event.split(/^END:VEVENT\r?$/m)[0];
    const field = (name: string) =>
      body
        .split(/\r?\n/)
        .find((s) => s.startsWith(name + ":"))
        ?.slice(name.length + 1) || "";
    const start = zonedInstant(body, "DTSTART"),
      end = zonedInstant(body, "DTEND"),
      minutes = (end - start) / 60000;
    const title =
      field("SUMMARY")
        .replace(/\\([nN,;\\])/g, (_, c) => (/[nN]/.test(c) ? " " : c))
        .trim()
        .slice(0, 240) || "Busy";
    if (
      body === event ||
      /^(RRULE|RDATE|RECURRENCE-ID|STATUS:CANCELLED|BEGIN:)/m.test(body) ||
      !Number.isInteger(minutes) ||
      minutes < 5 ||
      minutes > 720 ||
      start < 0 ||
      blocks.length >= 1000
    ) {
      errors.push("Event " + (index + 1) + " · unsupported or outside limits");
      continue;
    }
    if (
      blocks.some((b) => start < b.start + b.minutes * 60000 && b.start < end)
    ) {
      errors.push(title + " · conflict or duplicate");
      continue;
    }
    blocks.push({ id: crypto.randomUUID(), task: null, title, start, minutes });
  }
  return { blocks, errors };
}
