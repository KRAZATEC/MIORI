import fs from "node:fs";
import { bindings } from "./bind.mjs";
import { generateMoc3 } from "./moc3writer.mjs";
const folder = "MIORI-FullBody/",
  out = "apps/desktop/public/",
  W = 900,
  H = 1490;
const write = (name, data) =>
  fs.writeFileSync(folder + name, JSON.stringify(data, null, 2));
const textures = ["Standing.png", "Rest.png"],
  parts = [],
  nodes = [],
  regions = new Map();
const names = [
  "Breath",
  "AngleZ",
  "HairBack",
  "ArmL",
  "ArmR",
  "StepL",
  "StepR",
  "Sit",
  "Sleep",
  "BodyAngleX",
  "Bounce",
  "MouthOpenY",
  "EyeLOpen",
  "EyeROpen",
  "AngleX",
  "LegSwing",
  "Knee",
];
const parameters = names.map((name, i) => ({
  id: "Param" + name,
  min: [1, 2, 3, 4, 9, 14, 15].includes(i) ? -1 : 0,
  max: 1,
  default: [12, 13].includes(i) ? 1 : 0,
}));
const smooth = (x) => Math.max(0, Math.min(1, x)),
  ease = (x) => smooth(x) ** 2 * (3 - 2 * smooth(x));
const tilt = (x, y, cx, cy, a) => [(cy - y) * a, (x - cx) * a];
function piece(
  name,
  tex,
  sections,
  origin,
  scale,
  at,
  animate,
  visible = null,
  cols = 10,
) {
  const mesh = { vertices: [], triangles: [], uvs: [] },
    drivers = new Set(),
    [tw, th] = [
      [1672, 941],
      [1774, 887],
    ][tex];
  if (visible) drivers.add(Math.abs(visible));
  for (let row = 0; row < sections.length; row++) {
    const [v, l, r] = sections[row];
    for (let i = 0; i <= cols; i++) {
      const u = l + ((r - l) * i) / cols,
        x = at[0] + (u - origin[0]) * scale[0],
        y = at[1] + (v - origin[1]) * scale[1];
      const d = {};
      const set = (p, dx, dy) => {
        if (Math.abs(dx) + Math.abs(dy) > 0.00001) {
          d[p] = [dx, dy];
          drivers.add(p);
        }
      };
      animate({ x, y, u, v, set });
      const k = mesh.vertices.length;
      mesh.vertices.push({ x, y, d });
      mesh.uvs.push(u / tw, v / th);
      if (i < cols && row + 1 < sections.length)
        mesh.triangles.push(
          [k, k + cols + 1, k + 1],
          [k + 1, k + cols + 1, k + cols + 2],
        );
    }
  }
  const parent = "Part" + name,
    id = "Mesh" + name;
  const keys = [...drivers].sort((a, b) => a - b);
  const alpha = (k) =>
    visible
      ? Number(
          Boolean(k & (1 << keys.indexOf(Math.abs(visible)))) === visible > 0,
        )
      : 1;
  parts.push({
    type: "group",
    id: parent,
    name,
    visible: true,
    opacity: 1,
    parent: null,
  });
  nodes.push({
    id,
    parent,
    type: "part",
    mesh,
    drivers: keys,
    alpha,
    order: 400 + nodes.length,
    tex,
    visibleKey: visible,
  });
  regions.set(id, {
    atlasIndex: tex,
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
  });
}
const rect = (x, y, w, h, n = 10) =>
  Array.from({ length: n + 1 }, (_, i) => [y + (h * i) / n, x, x + w]);
function body({ set, y }, factor = 1) {
  set(7, 0, 201 * factor);
  set(10, 0, -16 * factor);
  set(9, 12 * factor, 0);
  set(0, 0, -4 * ease((715 - y) / 390));
}
piece(
  "Hair",
  0,
  [
    [0, 0, 547],
    [146, 0, 544],
    [260, 0, 555],
    [342, 0, 595],
    [453, 0, 596],
    [562, 0, 593],
    [641, 0, 590],
    [709, 0, 568],
    [800, 0, 533],
    [889, 0, 516],
  ],
  [280, 44],
  [1.23, 1.1],
  [449, 76],
  (p) => {
    body(p);
    p.set(2, 41 * ease((p.y - 190) / 835), -7 * ease((p.y - 190) / 800));
    p.set(8, -28 * ease((740 - p.y) / 580), 17);
  },
);
for (const sign of [-1, 1]) {
  const left = sign < 0,
    idx = left ? 5 : 6;
  piece(
    left ? "LegL" : "LegR",
    0,
    left
      ? [
          [20, 1340, 1491],
          [150, 1340, 1491],
          [273, 1340, 1491],
          [390, 1340, 1491],
          [540, 1333, 1491],
          [677, 1333, 1491],
          [805, 1333, 1491],
          [935, 1333, 1491],
        ]
      : rect(1491, 20, 174, 915, 10),
    [left ? 1418 : 1574, 55],
    [1.04, 1],
    [450 + sign * 67, 580],
    (p) => {
      const a = ease((p.y - 612) / 765),
        k = ease((p.y - 786) / 253);
      p.set(9, 12 * (1 - a), 0);
      p.set(10, 0, -16 * (1 - a));
      p.set(idx, sign * 19 * a, -82 * a);
      p.set(15, sign * 17 * a, 0);
      p.set(16, sign * 12 * k * (1 - a), 0);
      p.set(7, sign * 15 * a, 201 * (1 - a));
    },
    -7,
  );
}
piece(
  "Shorts",
  0,
  [
    [580, 616, 871],
    [620, 610, 872],
    [675, 590, 890],
    [734, 564, 920],
    [820, 539, 960],
    [940, 503, 982],
  ],
  [739, 580],
  [1, 1],
  [450, 496],
  (p) => {
    body(p);
    p.set(2, (p.y - 496) * 0.02, 0);
  },
  -7,
);
piece(
  "Bodice",
  0,
  [
    [326, 708, 769],
    [357, 702, 776],
    [366, 661, 815],
    [380, 604, 862],
    [427, 602, 863],
    [478, 600, 868],
    [531, 602, 871],
    [581, 616, 871],
  ],
  [739, 337],
  [1, 1],
  [450, 253],
  (p) => {
    body(p);
    p.set(8, -13 * ease((505 - p.y) / 230), 14 * ease((505 - p.y) / 230));
  },
);
piece(
  "Seated",
  1,
  [
    [0, 554, 1110],
    [103, 547, 1110],
    [231, 536, 1110],
    [326, 534, 1110],
    [400, 536, 1100],
    [519, 537, 1098],
    [635, 534, 1060],
    [730, 529, 1040],
    [883, 525, 1019],
  ],
  [831, 27],
  [0.77, 0.84],
  [450, 496],
  (p) => {
    body(p);
    const a = ease((p.y - 735) / 445);
    p.set(15, 38 * a, -6 * a);
  },
  7,
);
for (const sign of [-1, 1]) {
  const left = sign < 0;
  piece(
    left ? "SleeveL" : "SleeveR",
    0,
    left
      ? [
          [126, 896, 1104],
          [226, 887, 1104],
          [337, 880, 1104],
          [460, 883, 1104],
          [555, 883, 1104],
          [639, 890, 1104],
          [732, 939, 1104],
        ]
      : rect(1104, 128, 227, 604, 9),
    [left ? 1031 : 1186, 190],
    [0.91, 0.91],
    [450 + sign * 103, 311],
    (p) => {
      body(p);
      const t = ease((p.y - 304) / 428);
      p.set(
        left ? 3 : 4,
        ...tilt(p.x, p.y, 450 + sign * 103, 311, -sign * 0.174),
      );
      p.set(7, -sign * 84 * t, -94 * t + 201);
      p.set(8, -sign * 18 * t, -42 * t);
    },
  );
}
piece(
  "Blanket",
  1,
  [
    [106, 1120, 1774],
    [251, 1115, 1774],
    [401, 1110, 1774],
    [563, 1100, 1774],
    [672, 1056, 1774],
    [823, 1039, 1774],
  ],
  [1418, 143],
  [0.85, 1.03],
  [450, 414],
  (p) => {
    body(p);
    p.set(0, 0, -9 * ease((1170 - p.y) / 460));
  },
  8,
);
function head(p) {
  body(p);
  p.set(1, ...tilt(p.x, p.y, 450, 236, 0.092));
  p.set(14, 9, 0);
  p.set(
    8,
    ...tilt(p.x, p.y, 450, 235, -0.175).map((v, i) => v + (i ? 30 : -18)),
  );
}
const faceRows = [
  0, 73, 137, 147, 155, 159, 163, 167, 171, 175, 179, 183, 188, 195, 201, 204,
  206, 208, 211, 215, 220, 234, 268, 305, 329,
];
piece(
  "Face",
  0,
  faceRows.map((y) => [y, 546, 879]),
  [735, 227],
  [1, 1],
  [450, 265],
  (p) => {
    head(p);
    const { u, v, set } = p;
    for (const [i, x, y] of [
      [12, 701, 176],
      [13, 762, 166],
    ]) {
      const dy = v - y + (u - x) * 0.13;
      set(
        i,
        0,
        dy *
          ease((23 - Math.abs(u - x)) / 9) *
          ease((20 - Math.abs(dy)) / 10) *
          0.92,
      );
    }
    set(
      11,
      0,
      Math.tanh(p.v - 206) *
        3.8 *
        ease((15 - Math.abs(u - 737)) / 8) *
        ease((9 - Math.abs(v - 206)) / 6),
    );
  },
  -8,
  38,
);
piece(
  "CurlL",
  0,
  rect(633, 329, 71, 39, 2),
  [735, 227],
  [1, 1],
  [450, 265],
  head,
  -8,
  4,
);
piece(
  "CurlR",
  0,
  rect(769, 329, 72, 39, 2),
  [735, 227],
  [1, 1],
  [450, 265],
  head,
  -8,
  4,
);
piece(
  "DreamFace",
  1,
  rect(0, 70, 536, 721, 9),
  [329, 516],
  [0.537, 0.537],
  [450, 265],
  head,
  8,
);
const project = {
  nodes: [...parts, ...nodes],
  parameters,
  canvas: { width: W, height: H },
};
fs.writeFileSync(
  folder + "Full.moc3",
  new Uint8Array(
    generateMoc3({
      project,
      regions,
      atlasSize: 1,
      numAtlases: 2,
      bind: bindings(nodes, parts, parameters, W, H),
    }),
  ),
);
const clips = {},
  Motions = {};
for (const [name, duration] of Object.entries({
  Idle: 6,
  Walk: 4,
  Sit: 6,
  Sleep: 6,
  SitDown: 1.6,
  StandUp: 1.6,
  Goodnight: 2,
  WakeUp: 2,
})) {
  const count = Math.round(duration * 24),
    frames = [];
  for (let j = 0; j <= count; j++) {
    const t = j / count,
      phase = t * 2 * Math.PI,
      walking = name === "Walk",
      g = phase * 4,
      s = walking ? Math.sin(g) : 0,
      b = ease(t);
    const sit =
      name === "SitDown"
        ? b
        : name === "StandUp"
          ? 1 - b
          : ["Sit", "Sleep", "Goodnight", "WakeUp"].includes(name)
            ? 1
            : 0;
    const nap =
      name === "Goodnight"
        ? b
        : name === "WakeUp"
          ? 1 - b
          : name === "Sleep"
            ? 1
            : 0;
    const blink = 1 - Math.max(0, 1 - Math.abs(t - 0.5) * 38);
    frames.push(
      [
        0.5 - 0.5 * Math.cos(phase * (name === "Sleep" ? 1 : 2)),
        walking ? 0.28 * s : 0.32 * Math.sin(phase),
        walking ? 0.8 * Math.sin(g - 0.7) : 0.42 * Math.sin(phase - 0.4),
        -s * 0.63,
        s * 0.63,
        Math.max(0, s),
        Math.max(0, -s),
        sit,
        nap,
        walking ? 0.85 * Math.sin(g + 0.7) : 0.15 * Math.sin(phase),
        s * s,
        0,
        blink,
        blink,
        0.34 * Math.sin(phase),
        walking ? Math.sin(g - 0.4) : sit * 0.28 * Math.sin(phase),
        Math.abs(s),
      ].map((x) => Math.round(x * 10000) / 10000),
    );
  }
  clips[name] = frames;
  const Curves = parameters.map((p, i) => ({
    Target: "Parameter",
    Id: p.id,
    Segments: frames.flatMap((f, k) => (k ? [0, k / 24, f[i]] : [0, f[i]])),
  }));
  const File = name + ".motion3.json";
  write(File, {
    Version: 3,
    Meta: {
      Duration: duration,
      Fps: 24,
      Loop: duration > 2,
      AreBeziersRestricted: true,
      CurveCount: Curves.length,
      TotalSegmentCount: count * Curves.length,
      TotalPointCount: frames.length * Curves.length,
      UserDataCount: 0,
      TotalUserDataSize: 0,
    },
    Curves,
  });
  Motions[name] = [{ File, FadeInTime: 0.24, FadeOutTime: 0.24 }];
}
write("Full.cdi3.json", {
  Version: 3,
  Parameters: parameters.map((p) => ({
    Id: p.id,
    Name: p.id.slice(5),
    GroupId: "",
  })),
  ParameterGroups: [],
  Parts: parts.map((p) => ({ Id: p.id, Name: p.name })),
});
write("Full.model3.json", {
  Version: 3,
  FileReferences: {
    Moc: "Full.moc3",
    Textures: textures,
    DisplayInfo: "Full.cdi3.json",
    Motions,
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
for (const file of textures) fs.copyFileSync(folder + file, out + file);
fs.copyFileSync("tools/rig/LICENSE", folder + "Exporter-License.txt");
fs.writeFileSync(
  out + "full.json",
  JSON.stringify({
    clips,
    meshes: nodes.map((n) => ({
      tex: n.tex,
      alpha: n.visibleKey,
      xy: n.mesh.vertices.flatMap((p) => [p.x, p.y]),
      uv: n.mesh.uvs,
      indices: n.mesh.triangles.flat(),
      weights: n.drivers.map((i) => [
        i,
        n.mesh.vertices.flatMap((v) => v.d[i] || [0, 0]),
      ]),
    })),
  }),
);
