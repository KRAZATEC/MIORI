import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4180, strictPort: true },
});
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1180, height: 770 } });
const errors = [];
page.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e);
});
page.setDefaultTimeout(22000);
const click = (s) =>
  page.getByRole("button", { name: s, exact: true }).first().click();
const present = (text) =>
  page.getByText(text, { exact: true }).first().waitFor();
try {
  await page.goto("http://127.0.0.1:4180");
  await present("Browser preview");
  await page.screenshot({ path: "../../preview-05.png" });
  await click("Memory");
  await click("New memory");
  await page.locator("[name=title]").fill("Synthetic memory");
  await click("Remember this");
  await present("Synthetic memory");
  await page.reload();
  await click("Memory");
  await present("Synthetic memory");
  await click("Forget");
  await click("Confirm removal");
  await page
    .getByText("Synthetic memory", { exact: true })
    .waitFor({ state: "hidden" });
  await click("Study");
  await click("Cards");
  await click("New card");
  await page.getByLabel("Question").fill("Example question");
  await page.getByLabel("Answer").fill("Example answer");
  await click("Save");
  await click("Show answer");
  await present("Example answer");
  await click("Good");
  await click("Calendar");
  await page.getByPlaceholder("Block title").fill("Practice");
  await click("Add block");
  await click("Apply preview");
  await present("Practice");
  await page
    .getByLabel("Import iCalendar")
    .setInputFiles({
      name: "fixture.ics",
      mimeType: "text/calendar",
      buffer: Buffer.from(
        "BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nDTSTART:20340501T093000Z\r\nDTEND:20340501T100000Z\r\nSUMMARY:Calendar fixture\r\nEND:VEVENT\r\nEND:VCALENDAR\r\n",
      ),
    });
  await present("Calendar fixture");
  await click("Apply preview");
  await present("Scheduled blocks");
  await page.screenshot({ path: "../../schedule-05.png" });
  await click("Settings");
  await present("Local recovery");
  await click("Radar");
  await present("Research radar");
  await click("Mission Control");
  await present("Activity");
  await click("Projects");
  await click("New project");
  await page.getByLabel("Project name").fill("Fixture");
  await click("Save project");
  await page
    .getByText("Fixture", { exact: false })
    .first()
    .waitFor({ state: "attached" });
  await click("Tasks");
  await click("Add task");
  await page.getByLabel("Title", { exact: true }).fill("Demo");
  await page.getByLabel("Estimated minutes").fill("45");
  await click("Save task");
  await present("Demo");
  await click("Board view");
  await page.getByLabel("Move Demo").selectOption("1");
  await page.getByText("In progress · 1", { exact: true }).waitFor();
  await click("Undo task change");
  await page.getByText("To do · 1", { exact: true }).waitFor();
  await page.getByLabel("Move Demo").selectOption("2");
  await page.getByText("Done · 1", { exact: true }).waitFor();
  const data = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("miori.preview")),
  );
  assert.equal(data.tasks[0].minutes, 45);
  assert.equal(data.work.records.length, 1);
  assert.equal(data.work.blocks.length, 2);
  assert.equal(data.work.records[0].interval, 1);
  assert.deepEqual(errors, []);
  console.log("Extended workflow passed");
} catch (e) {
  await page.screenshot({ path: "../../failure.png" });
  throw e;
} finally {
  await browser.close();
  server.httpServer.close();
}
