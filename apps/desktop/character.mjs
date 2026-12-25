import { existsSync } from "node:fs";
import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4181, strictPort: true },
});
const browser = await chromium.launch({ channel: "msedge", headless: true });
const context = await browser.newContext({
  viewport: { width: 1180, height: 800 },
});
const page = await context.newPage();
const errors = [];
page
  .context()
  .on("page", (p) => p.on("pageerror", (e) => errors.push(e.message)));
page.on("pageerror", (e) => errors.push(e.message));
const click = (name) =>
  page.locator(".studio").getByRole("button", { name, exact: true }).click();
try {
  await page.goto("http://127.0.0.1:4181");
  assert.deepEqual(errors, [], "Startup error: " + errors.join(", "));
  await page.getByRole("button", { name: "Companion", exact: true }).click();
  await page.locator(".stage .doll").waitFor();
  const other = await page.context().newPage();
  await other.goto("http://127.0.0.1:4181/#avatar");
  for (const name of ["Daily", "Study", "Work", "Night", "Chill"]) {
    await click(name);
    await other.locator('.doll[aria-label*="' + name + '"]').waitFor();
  }
  for (const name of [
    "Happy",
    "Thinking",
    "Focusing",
    "Listening",
    "Speaking",
    "Reading",
    "Resting",
    "Reminder",
    "Waving",
  ]) {
    await click(name);
    await page.locator(".stage .doll." + name).waitFor();
  }
  await page
    .locator(".stage")
    .screenshot({ path: "../../Miori-character.png" });
  if (existsSync("dist/pose.json")) {
    assert.ok(existsSync("dist/pose.json"));
    await click("Rig");
    await click("Speaking");
    const canvas = page.locator(".stage canvas");
    await canvas.waitFor();
    await other.locator(".mioriRig").waitFor();
    await page.waitForFunction(() =>
      performance
        .getEntriesByType("resource")
        .some((e) => e.name.endsWith("/pose.json") && e.responseEnd > 0),
    );
    await page.waitForTimeout(1000);
    await canvas.screenshot({ path: "../../Miori-rig-preview.png" });
    await click("Chibi");
  } else {
    console.log("Personal texture absent · skipped WebGL rig check");
  }

  for (const [name, pose] of [
    ["Sit", "Sitting"],
    ["Sleep", "Resting"],
    ["Roam", "Walking"],
    ["Snack", "Eating"],
    ["Stretch", "Stretching"],
    ["Read", "Reading"],
    ["Wave", "Waving"],
  ]) {
    await click(name);
    await other.locator(".doll." + pose).waitFor({ timeout: 4500 });
    if (name === "Sleep" || name === "Sit")
      await other
        .locator(".petFrame")
        .screenshot({ path: "../../Miori-" + name + ".png" });
  }
  await other.locator(".petFrame").click({ button: "right" });
  await other.getByRole("button", { name: "Stay", exact: true }).click();
  await page
    .locator(".petChoices button[aria-pressed=true]")
    .filter({ hasText: "Stay" })
    .waitFor();
  console.log("Pet activities and context menu passed");
  if (existsSync("dist/full.json")) {
    await click("Full body");
    for (const mode of ["Walking", "Sitting", "Resting"]) {
      await click(mode);
      await page.locator(".stage canvas").waitFor();
      await page.waitForTimeout(2100);
      await page
        .locator(".stage canvas")
        .screenshot({ path: "../../Body-" + mode + ".png" });
      assert(
        await page
          .locator(".stage canvas")
          .evaluate((c) => !!c.getContext("webgl")),
      );
    }
  }
  if (existsSync("dist/layered.json")) {
    await click("Layered");
    for (const mode of ["Walking", "Sitting", "Resting"]) {
      await click(mode);
      await page.locator(".stage canvas").waitFor();
      await page.waitForTimeout(1500);
      assert(
        await page
          .locator(".stage canvas")
          .evaluate(
            (c) => c.getContext("2d").getImageData(320, 340, 1, 1).data[3] > 0,
          ),
      );
      await page
        .locator(".stage canvas")
        .screenshot({ path: "../../Layered-" + mode + ".png" });
    }
  }
  await click("Chibi");
  await click("Pause motion");
  await other.locator(".doll:not(.animated)").waitFor();
  if (existsSync("dist/miori.png")) {
    await click("Portrait");
    await other.getByAltText("Miori", { exact: true }).waitFor();
  }
  await click("Chibi");
  await page.evaluate(() =>
    localStorage.setItem(
      "miori-action",
      JSON.stringify({
        state: "Speaking",
        until: Date.now() + 15000,
        mouth: 1,
      }),
    ),
  );
  await other.locator(".doll.Speaking").waitFor();
  await other.reload();
  await other.locator(".doll.Speaking:not(.animated)").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Character Studio, 5 outfits, 9 expressions, available styles, motion and cross-window state passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
