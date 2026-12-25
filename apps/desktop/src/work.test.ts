import { expect, it } from "vitest";
import { plan, valid, grade, make, search, sensitive } from "./work";
import { newTask } from "./model";
it("plans prerequisites first and skips busy slots", () => {
  const a = newTask("A"),
    b = { ...newTask("B"), priority: "High", after: a.id };
  const existing = {
    id: "1",
    task: null,
    title: "blocked",
    start: +new Date("2030-05-05T09:00"),
    minutes: 30,
  };
  const result = plan([b, a], [existing], "2030-05-05", 2, 0);
  expect(result.extra.map((t) => t.title)).toEqual(["A", "B"]);
  expect(valid(result.blocks)).toBe(true);
  expect(valid([existing, existing])).toBe(false);
  expect(plan([a, b], [existing], "2030-05-05", 1, 0).unplaced.length).toBe(1);
});
it("excludes expired memories and schedules reviews", () => {
  const e = make("Memory", "First");
  expect(search([{ ...e, expires: 100 }], "first", 101)).toEqual([]);
  expect(grade(grade(e, true, 1), true, 3).interval).toBe(2);
  expect(grade(e, false, 1).expires).toBe(600001);
  expect(sensitive("password: example")).toBe(true);
});
