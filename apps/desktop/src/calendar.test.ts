import { it, expect } from "vitest";
import { readCalendar, calendarText } from "./calendar";
const block = {
  id: crypto.randomUUID(),
  title: "日本語,;\\❤".repeat(12),
  start: Date.UTC(2027, 2, 5, 8),
  minutes: 45,
  task: null,
};
it("round trips folded UTF-8 events", () => {
  const file = calendarText([block]);
  expect(
    file.split("\r\n").every((s) => new TextEncoder().encode(s).length <= 75),
  ).toBe(true);
  expect(readCalendar(file, []).blocks[0]).toMatchObject({
    ...block,
    id: expect.any(String),
  });
  expect(readCalendar(file, [block]).errors.length).toBe(1);
});
it("rejects recurrence, floating times and property injection", () => {
  const file = calendarText([{ ...block, title: "Meeting\r\nATTACH:file" }]);
  expect(file).not.toContain("\r\nATTACH");
  for (const bad of [
    file.replace("SUMMARY:", "RRULE:FREQ=DAILY\r\nSUMMARY:"),
    file.replace("DTSTART:", "DTSTART;TZID=UTC:"),
  ])
    expect(readCalendar(bad, []).blocks.length).toBe(0);
});

import { zonedInstant } from "./calendar";
it("handles named timezone events, gaps and folds", () => {
  const read = (date: string) =>
    zonedInstant("DTSTART;TZID=America/New_York:" + date, "DTSTART");
  expect(read("20260308T023000")).toBeNaN();
  expect(read("20261101T013000")).toBeNaN();
  expect(read("20260101T090000")).toBe(Date.UTC(2026, 0, 1, 14));
  expect(read("20260701T090000")).toBe(Date.UTC(2026, 6, 1, 13));
});
