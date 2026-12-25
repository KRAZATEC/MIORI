import { expect, test } from "vitest";
import { chooseMode, articulation } from "./Chibi";
test("speech overrides a due reminder until the voice signal expires", () => {
  expect(
    chooseMode(
      { alert: true, focus: 120 },
      { state: "Speaking", until: 110 },
      100,
    ),
  ).toBe("Speaking");
  expect(
    chooseMode(
      { alert: true, focus: 120 },
      { state: "Speaking", until: 110 },
      110,
    ),
  ).toBe("Reminder");
  expect(chooseMode({ focus: 120 }, { state: "Happy", until: 110 }, 110)).toBe(
    "Focusing",
  );
  expect(chooseMode({ focus: 120 }, {}, 120)).toBe("Idle");
});
test("speech mouth targets stay bounded and silence closes the mouth", () => {
  expect(articulation(0)).toBe(0);
  expect(articulation(1)).toBe(1);
  for (let i = 0; i <= 21; i++)
    expect(articulation(i) >= 0 && articulation(i) <= 1).toBe(true);
});
