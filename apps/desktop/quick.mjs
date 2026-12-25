import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4185, strictPort: true },
});
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 368, height: 58 } });
  page.setDefaultTimeout(7000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("http://127.0.0.1:4185/#chat");
  const input = page.getByLabel("Message Miori", { exact: true }),
    tap = (name) => page.getByRole("button", { name, exact: true }).click();
  await input.waitFor();
  assert(await input.evaluate((e) => document.activeElement === e));
  assert.equal((await page.locator(".quick").boundingBox()).height, 58);
  await page.screenshot({
    path: "../../Miori-quick.png",
    omitBackground: true,
  });
  await page.setViewportSize({ width: 368, height: 280 });
  await tap("Add attachment or action");
  await page
    .locator(".quick")
    .screenshot({ path: "../../Miori-menu.png", omitBackground: true });
  await tap("Task");
  await input.pressSequentially("Check quick chat");
  await input.press("Enter");
  await page.locator(".qresult").waitFor();
  assert(
    await page.evaluate(() =>
      JSON.parse(localStorage.getItem("miori.preview")).tasks.some(
        (t) => t.title === "Check quick chat",
      ),
    ),
  );
  const choose = (name, txt) =>
    page.locator("input[type=file]").setInputFiles({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(txt),
    });
  await choose("report.exe", "no");
  await page.getByText(/UTF-8 text file/).waitFor();
  await choose("example.md", "api key: test");
  await page.getByText(/Remove credentials/).waitFor();
  await choose("example.md", "Study example");
  await tap("example.md");
  await page.getByText("Study example", { exact: true }).waitFor();
  await tap("Save to Study");
  await page.getByText(/Saved to Study/).waitFor();
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("miori.preview")).work.records[0].text,
    ),
    "Study example",
  );
  await tap("Add attachment or action");
  await page.getByLabel("Quick chat mode").selectOption("@nemotron");
  await page.getByText(/Online · Nemotron/).waitFor();
  await choose("data.csv", "name,number\na,2");
  await tap("Remove attachment");
  assert.equal(await page.locator(".qfile").count(), 0);

  await choose("bad.pdf", "Not a PDF");
  await page.getByText(/no PDF header/).waitFor();
  const sample = await browser.newPage();
  await sample.setContent(
    "<style>h2{break-before:page}</style><p>Text fixture one</p><h2>Second test page</h2>",
  );
  const pdf = await sample.pdf();
  await sample.close();
  await choose("sample.pdf", pdf);
  await page.getByText(/Text fixture one/).waitFor({ timeout: 20000 });
  await tap("Next PDF page");
  await page.getByText(/Second test page/).waitFor();
  await tap("Sending text ⇄");
  await page.getByAltText("Local attachment preview").waitFor();
  assert((await page.locator(".quick").boundingBox()).height <= 280);
  await tap("Remove attachment");
  await page.locator("input[type=file]").setInputFiles({
    name: "fixture.png", mimeType: "image/png", buffer: await page.screenshot(),
  });
  await page.getByAltText("Local attachment preview").waitFor();
  await input.fill("Describe the image");
  await tap("Send message");
  await page.getByText(/Choose Nemotron Vision/).waitFor();
  await tap("Add attachment or action");
  await page.getByLabel("Quick chat mode").selectOption("@vision");
  await page.getByText(/Online · Nemotron Vision/).waitFor();
  await tap("Remove attachment");
  console.log(
    "Image import, PDF validation, selected text and image pages, model gate passed",
  );
  assert.deepEqual(errors, []);

  console.log(
    "Quick bar height, focus, commands, file validation, preview, local save, model switching and removal passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
