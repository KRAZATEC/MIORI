import { bindings } from "./bind.mjs";
import fs from "node:fs";
import { generateMoc3 } from "./moc3writer.mjs";
const folder = "MIORI-Live2D/";
fs.mkdirSync(folder, { recursive: true });
fs.copyFileSync("tools/rig/LICENSE", folder + "Exporter-License.txt");
const write = (file, data) =>
  fs.writeFileSync(folder + file, JSON.stringify(data, null, 2));
fs.copyFileSync("apps/desktop/public/miori.png", folder + "Miori.png");
const W = 1199,
  H = 1312;
const names = [
  "AngleX",
  "AngleY",
  "AngleZ",
  "EyeLOpen",
  "EyeROpen",
  "EyeBallX",
  "EyeBallY",
  "MouthOpenY",
  "MouthForm",
  "Breath",
  "BodyAngleX",
  "HairBack",
  "ArmL",
  "ArmR",
  "BrowLY",
  "BrowRY",
  "HairFront",
  "Skirt",
  "StepL",
  "StepR",
  "Sit",
];
const parameters = names.map((n, i) => {
  const max = [30, 30, 30, 1, 1, 1, 1, 1, 1, 1, 10][i] || 1;
  return {
    id: "Param" + n,
    min: [3, 4, 7, 9, 18, 19, 20].includes(i) ? 0 : -max,
    max,
    default: [3, 4].includes(i) ? 1 : 0,
  };
});
const smooth = (x) => Math.min(1, Math.max(0, x)),
  fade = (x) => {
    let t = smooth(x);
    return t * t * (3 - 2 * t);
  };
const spot = (x, r) => fade(1 - Math.abs(x) / r);
function vertex(x, y) {
  const d = {};
  const set = (i, a, b) => {
    if (Math.abs(a) + Math.abs(b) > 0.001) d[i] = [a, b];
  };
  const head = fade((316 - y) / 105) * fade((271 - Math.abs(x - 603)) / 110);
  const dx = x - 606,
    dy = y - 209;
  set(0, head * (8 + spot(dx, 90) * 6), head * dx * 0.018);
  set(1, 0, -head * (7 + spot(dx, 100) * 2));
  set(2, -dy * 0.092 * head, dx * 0.092 * head);
  for (const [i, cx, cy] of [
    [3, 634, 143],
    [4, 575, 154],
  ]) {
    const u = x - cx,
      v = y - cy + 0.18 * u,
      r = Math.abs(u);
    const mask = fade((28 - r) / 11);
    const lid = mask * fade((21 - Math.abs(v)) / 9);
    set(i, 0, (v - 3) * lid * 0.92);
    const gaze = spot(u, 14) * spot(v, 11);
    set(5, (d[5]?.[0] || 0) + gaze * 2.4, 0);
    set(6, 0, (d[6]?.[1] || 0) - gaze * 1.7);
    set(i + 11, 0, -spot(v + 19, 8) * spot(u, 21) * 2.2);
  }
  const mx = x - 613,
    my = y - 182 + 0.18 * mx;
  const lip = spot(mx, 14) * spot(my, 11);
  set(7, 0, Math.tanh(my * 1.3) * lip * 4.3);
  set(8, mx * 0.12 * lip, -spot(Math.abs(mx) - 8, 9) * spot(my, 8) * 2);
  set(9, (x - 600) * 0.012 * spot(y - 332, 185), -5 * fade((540 - y) / 260));
  set(10, 12 * spot(y - 490, 460), 0);
  const hair = fade((Math.abs(x - 600) - 210) / 75) * spot(y - 540, 400);
  set(11, 16 * hair, 4 * hair);
  for (const [i, sign] of [
    [12, 1],
    [13, -1],
  ]) {
    const arm =
      spot((x - 600) * sign - (153 + 0.22 * (y - 340)), 115) *
      fade((y - 319) / 310) *
      fade((794 - y) / 107);
    set(i, sign * arm * 21, -8 * arm);
  }
  set(
    16,
    3 * spot(dx, 80) * spot(y - 96, 38),
    1.5 * spot(dx, 80) * spot(y - 96, 38),
  );
  set(
    17,
    (x < 600 ? -1 : 1) *
      spot(Math.abs(x - 600) - 170, 96) *
      spot(y - 830, 195) *
      10,
    0,
  );
  const stride = fade((y - 590) / 520) * fade((158 - Math.abs(dx)) / 60);
  const left = fade((dx + 26) / 42);
  set(18, 21 * left * stride, -49 * left * stride);
  set(19, -21 * (1 - left) * stride, -49 * (1 - left) * stride);
  set(
    20,
    Math.sign(dx) * fade(Math.abs(dx) / 65) * spot(y - 865, 390) * 23,
    136 * fade((1240 - y) / 668),
  );
  return { x, y, d };
}
function grid(...spans) {
  const out = [];
  let k = spans.shift();
  for (const [end, step] of spans) {
    while (k < end) {
      out.push(k);
      k += step;
    }
    k = end;
  }
  return [...out, k];
}
const xs = grid(205, [447, 22], [545, 10], [665, 4], [760, 10], [991, 22]),
  ys = grid(
    0,
    [108, 9],
    [174, 3],
    [192, 1],
    [234, 6],
    [410, 14],
    [905, 22],
    [1312, 32],
  );
const points = ys.flatMap((y) => xs.map((x) => vertex(x, y)));
const groups = new Map(),
  triangles = [];
for (let j = 0; j < ys.length - 1; j++)
  for (let i = 0; i < xs.length - 1; i++) {
    const n = j * xs.length + i,
      k = n + xs.length;
    const ids = [n, n + 1, k, k + 1],
      set = new Set(ids.flatMap((q) => Object.keys(points[q].d)));
    const drivers = [...set].map(Number).sort((a, b) => a - b);
    const { x, y } = points[n],
      side = x < 600 ? "R" : "L",
      r = Math.abs(x - 600);
    const parent =
      "Part" +
      (y < 230 && r < 63 && y > 104
        ? y < 169
          ? "Eye" + side
          : y < 194
            ? "Mouth"
            : "Chin"
        : y < 233
          ? r > 111
            ? "Ribbon" + side
            : y < 105
              ? "Fringe"
              : "Head"
          : y < 870 && r > 225 + (y - 285) * 0.145
            ? "Hair" + side
            : y < 722 && r > 107
              ? "Sleeve" + side
              : y < 562
                ? "Body"
                : r > 135
                  ? "Coat" + side
                  : y < 927
                    ? "Thigh" + side
                    : "Boot" + side);
    const key = parent + ":" + drivers.join(",");
    if (!groups.has(key))
      groups.set(key, {
        id: "Mesh" + groups.size,
        type: "part",
        parent,
        drivers,
        indices: new Map(),
        mesh: { vertices: [], triangles: [], uvs: [] },
      });
    const g = groups.get(key);
    const [a, b, c, d] = ids.map((idx) => {
      if (!g.indices.has(idx)) {
        let v = points[idx];
        g.indices.set(idx, g.indices.size);
        g.mesh.vertices.push(v);
        g.mesh.uvs.push(v.x / W, v.y / H);
      }
      return g.indices.get(idx);
    });
    g.mesh.triangles.push([a, c, b], [b, c, d]);
    triangles.push(n, k, n + 1, n + 1, k, k + 1);
  }
const nodes = [...groups.values()];
const regions = new Map(
  nodes.map((p) => [
    p.id,
    {
      srcWidth: 1,
      srcHeight: 1,
      srcX: 0,
      srcY: 0,
      cropW: 1,
      cropH: 1,
      width: 1,
      height: 1,
      x: 0,
      y: 0,
    },
  ]),
);
const parts = [...new Set(nodes.map((g) => g.parent))].map((id) => ({
  id,
  type: "group",
  name: id.slice(4),
  visible: true,
  opacity: 1,
  parent: null,
}));
const project = {
  nodes: [...parts, ...nodes],
  parameters,
  canvas: { width: W, height: H },
};
const bind = bindings(nodes, parts, parameters, W, H);
fs.writeFileSync(
  "tools/rig/indices.json",
  JSON.stringify(nodes.map((g) => [...g.indices.keys()])),
);
const file = generateMoc3({
  project,
  regions,
  atlasSize: 1,
  numAtlases: 1,
  bind,
});
fs.writeFileSync(folder + "Miori.moc3", new Uint8Array(file));
const motions = {};
function motion(group, values) {
  const curves = Object.entries(values).map(([i, vs]) => ({
    Target: "Parameter",
    Id: "Param" + i,
    Segments: [
      0,
      vs[0],
      ...vs.slice(1).flatMap((v, k) => [0, ((k + 1) * 6) / (vs.length - 1), v]),
    ],
  }));
  const total = curves.reduce((n, c) => n + (c.Segments.length - 2) / 3, 0);
  const path = group + ".motion3.json";
  write(path, {
    Version: 3,
    Meta: {
      Duration: 6,
      Fps: 30,
      Loop: ["Idle", "Walk", "Sleep", "Sit"].includes(group),
      AreBeziersRestricted: true,
      CurveCount: curves.length,
      TotalSegmentCount: total,
      TotalPointCount: total + curves.length,
      UserDataCount: 0,
      TotalUserDataSize: 0,
    },
    Curves: curves,
  });
  motions[group] = [{ File: path, FadeInTime: 0.35, FadeOutTime: 0.35 }];
}
motion("Idle", {
  Breath: [0, 0.55, 1, 0.6, 0],
  AngleZ: [0, 6, 0, -6, 0],
  HairBack: [0, 0.6, 0, -0.6, 0],
  HairFront: [0, -0.4, 0, 0.4, 0],
  BodyAngleX: [0, 3, 0, -3, 0],
  Skirt: [0, 0.3, 0, -0.3, 0],
});
const cycle = (n, shift = 0) =>
  Array.from({ length: 49 }, (_, i) =>
    Math.sin((i * Math.PI * n) / 24 + shift),
  );
const swing = cycle(6);
motion("Walk", {
  StepL: swing.map((x) => Math.max(0, x)),
  StepR: swing.map((x) => Math.max(0, -x)),
  ArmL: swing,
  ArmR: swing.map((x) => -x),
  BodyAngleX: swing.map((x) => x * 5),
  HairBack: cycle(6, -0.7),
  Skirt: cycle(6, -0.4),
});
motion("Sit", {
  Sit: [1, 1],
  Breath: [0, 1, 0],
  AngleY: [-8, -3, -8],
  HairFront: [0, 0.6, 0],
});
motion("Sleep", {
  Sit: [1, 1],
  AngleZ: [-22, -25, -22],
  EyeLOpen: [0, 0],
  EyeROpen: [0, 0],
  Breath: [0, 1, 0],
});
motion("Greeting", {
  ArmL: [0, 0.2, 1, 0.3, 0.95, 0.2, 0],
  MouthForm: [0, 1, 1, 0],
  AngleZ: [0, 18, 5, 0],
  EyeROpen: [1, 1, 0, 1, 1, 1, 1],
});
const expressions = Object.entries({
  Happy: { MouthForm: 1, EyeLOpen: 0, EyeROpen: 0 },
  Sleep: { EyeLOpen: 0, EyeROpen: 0, AngleY: -20, AngleZ: -16 },
  Thinking: { AngleZ: 24, EyeBallX: 0.8, BrowLY: 0.9 },
  Focus: { AngleY: -12, EyeBallY: -0.7, MouthForm: -0.4 },
  Surprise: { BrowLY: 1, BrowRY: 1, MouthOpenY: 0.9 },
}).map(([Name, data]) => {
  const File = Name + ".exp3.json";
  write(File, {
    Type: "Live2D Expression",
    FadeInTime: 0.3,
    FadeOutTime: 0.3,
    Parameters: Object.entries(data).map(([key, Value]) => ({
      Id: "Param" + key,
      Value,
      Blend: "Overwrite",
    })),
  });
  return { Name, File };
});
write("Miori.model3.json", {
  Version: 3,
  FileReferences: {
    Moc: "Miori.moc3",
    Textures: ["Miori.png"],
    DisplayInfo: "Miori.cdi3.json",
    Motions: motions,
    Expressions: expressions,
  },
  Groups: [
    {
      Target: "Parameter",
      Name: "EyeBlink",
      Ids: ["ParamEyeLOpen", "ParamEyeROpen"],
    },
    { Target: "Parameter", Name: "LipSync", Ids: ["ParamMouthOpenY"] },
  ],
});
write("Miori.cdi3.json", {
  Version: 3,
  Parameters: parameters.map((p) => ({
    Id: p.id,
    GroupId: "",
    Name: p.id.slice(5),
  })),
  ParameterGroups: [],
  Parts: parts.map((p) => ({ Id: p.id, Name: p.name })),
});
const round = (x) => Math.round(x * 1000) / 1000;
fs.writeFileSync(
  "apps/desktop/public/pose.json",
  JSON.stringify({
    xy: points.flatMap((v) => [v.x, v.y]),
    triangles,
    weights: names.map((_, i) =>
      points.flatMap((v, j) => (v.d[i] ? [2 * j, ...v.d[i].map(round)] : [])),
    ),
  }),
);
console.log(points.length, triangles.length / 3, file.byteLength);
