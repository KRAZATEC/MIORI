import fs from "node:fs";
import { chromium } from "playwright";
import { preview } from "vite";
import { exportPet } from "../../tools/rig/pet.mjs";
const folder = "../../MIORI-Live2D-Layered/";
const server = await preview({
  preview: { host: "127.0.0.1", port: 4190, strictPort: true },
});
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const page = await browser.newPage();
  await page.goto("http://127.0.0.1:4190/");
  await page.getByRole("button", { name: "Companion", exact: true }).click();
  await page.locator(".stage .doll.Idle").waitFor();
  const { layers, png, desktop } = await page
    .locator(".stage .doll")
    .evaluate(async (svg) => {
      const outer = (n) => new XMLSerializer().serializeToString(n);
      const root = svg.querySelector(":scope>g"),
        head = root.querySelector(".head"),
        torso = root.querySelector(".torso");
      const layers = {};
      function layer(id, content) {
        if (!content) throw Error(id);
        layers[id] =
          '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="808" viewBox="0 0 320 404">' +
          outer(svg.querySelector("defs")) +
          '<g stroke="#463660" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">' +
          content +
          "</g></svg>";
      }
      const group = (side, content) =>
        side === "L"
          ? content
          : '<g transform="translate(320 0) scale(-1 1)">' + content + "</g>";
      layer("Shadow", outer(svg.querySelector(":scope>ellipse")));
      layer("HairBack", outer(root.querySelector(".hairBack")));
      layer(
        "Cushion",
        '<ellipse cx="160" cy="352" rx="127" ry="39" fill="#9773bc"/><ellipse cx="160" cy="344" rx="126" ry="33" fill="#c5a5fc"/><path d="M61 346Q160 377 258 346" fill="none" stroke="#f9e5ff"/>',
      );
      for (const side of ["L", "R"])
        layer(
          "Leg" + side,
          group(side, outer(root.querySelector(".leg" + side))),
        );
      const coat = torso.cloneNode(true);
      coat.querySelectorAll(".armL,.armR").forEach((e) => e.remove());
      layer("Coat", outer(coat));
      for (const side of ["L", "R"])
        layer(
          "Arm" + side,
          group(side, outer(root.querySelector(".arm" + side))),
        );
      const h = [...head.children];
      if (!h[5].querySelector(".eye") || !h[11].querySelector(".ear"))
        throw Error("Update head layer order");
      layer("Face", h.slice(0, 5).map(outer).join(""));
      for (const [i, side] of ["L", "R"].entries()) {
        const half = h[5 + i],
          eye = half.querySelector(".eye"),
          cheek = half.cloneNode(true);
        cheek.querySelector(".eye").remove();
        layer("Cheek" + side, outer(cheek));
        layer("Eye" + side, group(side, outer(eye)));
        layer(
          "Lid" + side,
          group(
            side,
            '<path d="M95 157Q114 172 136 157" fill="none" stroke="#362042" stroke-width="6"/>',
          ),
        );
      }
      layer("Smile", outer(h[7]));
      layer(
        "Mouth",
        '<ellipse cx="160" cy="194" rx="9" ry="8" fill="#9c466b" stroke="#723752" stroke-width="2"/><path d="M154 198Q161 193 166 198" stroke="#f6a1c1" fill="none"/>',
      );
      layer("Fringe", h.slice(8, 11).map(outer).join(""));
      for (const [i, side] of ["L", "R"].entries()) {
        const a = [...h[11 + i].children];
        layer("Ear" + side, group(side, a.slice(2, 4).map(outer).join("")));
        layer(
          "Lock" + side,
          group(side, [...a.slice(0, 2), ...a.slice(4)].map(outer).join("")),
        );
      }
      layer("Headband", h.slice(13).map(outer).join(""));
      layer(
        "Quilt",
        '<path d="M36 359Q19 277 79 271Q161 292 245 268Q291 268 287 354Q157 407 36 359" fill="#b198ef"/><path d="M43 301Q160 340 278 297" stroke="#f5eaff" stroke-width="9" fill="none"/>' +
          [86, 160, 234]
            .map(
              (x, i) =>
                '<path d="M0 -12Q2 -2 9 0Q2 2 0 12Q-2 2 -9 0Q-2 -2 0 -12" transform="translate(' +
                x +
                " " +
                (i === 1 ? 351 : 337) +
                ')" fill="#fff0c9" stroke="none"/>',
            )
            .join(""),
      );
      layer(
        "Dream",
        '<path d="M261 93h16l-16 17h16m0-56h23l-23 24h23" fill="none" stroke="#d9b7ff" stroke-width="7"/>',
      );
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 4096;
      const ctx = canvas.getContext("2d");
      for (const [i, text] of Object.values(layers).entries()) {
        const img = new Image();
        img.src =
          "data:image/svg+xml;charset=utf-8," + encodeURIComponent(text);
        await img.decode();
        ctx.drawImage(img, (i % 6) * 672 + 12, Math.floor(i / 6) * 818 + 4);
      }
      const small = document.createElement("canvas");
      small.width = small.height = 2048;
      small.getContext("2d").drawImage(canvas, 0, 0, 2048, 2048);
      return {
        layers,
        png: canvas.toDataURL().split(",")[1],
        desktop: small.toDataURL().split(",")[1],
      };
    });
  fs.mkdirSync(folder + "art", { recursive: true });
  fs.copyFileSync("../../tools/rig/LICENSE", folder + "Exporter-License.txt");
  for (const [name, svg] of Object.entries(layers))
    fs.writeFileSync(folder + "art/" + name + ".svg", svg);
  fs.writeFileSync(folder + "Pet.png", Buffer.from(png, "base64"));
  fs.writeFileSync("public/pet-atlas.png", Buffer.from(desktop, "base64"));
  exportPet(folder, Object.keys(layers));
} finally {
  await browser.close();
  server.httpServer.close();
}
