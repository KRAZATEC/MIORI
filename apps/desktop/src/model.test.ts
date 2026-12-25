import { it, expect } from "vitest";
import { parse, finish } from "./model";
it("validates relative reminders", () => {
  expect(parse("remind me to check in 5 minutes", 100)?.remind).toBe(300100);
  expect(parse("remind me later", 100)).toBeNull();
  expect(parse("add task Read", 100)?.title).toBe("Read");
});
it("skips missed repeats", () => {
  const item = parse("remind me to read in 1 hour", 100)!;
  const next = finish({ ...item, repeat: "Daily" }, 864000000);
  expect(next.remind).toBeGreaterThan(864000000);
  expect(next.done).toBe(false);
});
it("converts an English dictated reminder to a timed task", () => {
  const task = parse("Remind me to take a break in ten minutes.", 1234);
  expect(task?.title).toBe("take a break");
  expect(task?.remind).toBe(601234);
  expect(
    parse("Remind me to take a break in several minutes.", 1234),
  ).toBeNull();
});
