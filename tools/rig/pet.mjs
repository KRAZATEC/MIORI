import fs from "node:fs";
import { bindings } from "./bind.mjs";
import { generateMoc3 } from "./moc3writer.mjs";
export function exportPet(folder, names) {
  const W = 320,
    H = 404;
  const param = [
    "Breath",
    "AngleZ",
    "HairBack",
    "HairFront",
    "EyeLOpen",
    "EyeROpen",
    "MouthOpenY",
    "StepL",
    "StepR",
    "ArmL",
    "ArmR",
    "Sit",
    "Sleep",
    "BodyAngleX",
    "Bounce",
    "Ear",
    "AngleX",
  ];
  const parameters = param.map((n, i) => {
    const max = i === 1 ? 30 : i === 13 || i === 16 ? 10 : 1;
    return {
      id: "Param" + n,
      default: [4, 5].includes(i) ? 1 : 0,
      min: [1, 2, 3, 9, 10, 13, 15, 16].includes(i) ? -max : 0,
      max,
    };
  });
  const groups = [],
    nodes = [],
    regions = new Map();
  for (const [index, name] of names.entries()) {
    const side = name.endsWith("R") ? 1 : -1,
      leg = name.startsWith("Leg"),
      arm = name.startsWith("Arm"),
      eye = /^(Eye|Lid)/.test(name),
      ear = name.startsWith("Ear");
    const head =
      index >= names.indexOf("Face") && index < names.indexOf("Quilt");
    const drivers =
      name === "Shadow"
        ? [14]
        : name === "Cushion"
          ? [11]
          : name === "Dream" || name === "Quilt"
            ? [0, 12]
            : leg
              ? [side < 0 ? 7 : 8, 11, 13, 14]
              : [0, 11, 12, 13, 14];
    if (arm) drivers.push(side < 0 ? 9 : 10);
    if (head) drivers.push(1, 16);
    if (eye) drivers.push(side < 0 ? 4 : 5);
    if (ear) drivers.push(15);
    if (["Mouth", "Smile"].includes(name)) drivers.push(6);
    if (name === "HairBack") drivers.push(2);
    if (name === "Fringe" || name.startsWith("Lock")) drivers.push(3);
    drivers.sort((a, b) => a - b);
    const weight = (k, n) => {
      const j = drivers.indexOf(n);
      return j < 0 ? 0 : k & (1 << j) ? 1 : parameters[n].min < 0 ? -1 : 0;
    };
    function alpha(k) {
      if (eye) {
        const open = weight(k, side < 0 ? 4 : 5);
        return name.startsWith("Eye") ? open : 1 - open;
      }
      if (name === "Smile") return 1 - weight(k, 6);
      if (name === "Mouth") return weight(k, 6);
      if (name === "Cushion") return weight(k, 11);
      if (["Quilt", "Dream"].includes(name)) return weight(k, 12);
      return 1;
    }
    function pose(v, k) {
      let { x, y } = v;
      const val = (n) => weight(k, n),
        sit = val(11),
        sleep = val(12),
        breath = val(0),
        bounce = val(14);
      function rotate(cx, cy, degrees) {
        const a = (degrees * Math.PI) / 180,
          c = Math.cos(a),
          s = Math.sin(a),
          u = x - cx,
          w = y - cy;
        x = cx + u * c - w * s;
        y = cy + u * s + w * c;
      }
      if (name === "Shadow") return [160 + (x - 160) * (1 - bounce * 0.12), y];
      if (name === "Dream") return [x, y - 11 * breath];
      if (name === "Cushion") return [x, y];
      if (name === "Quilt") return [x, y - (1 - y / H) * 10 * breath];
      if (leg) {
        const lift = val(side < 0 ? 7 : 8);
        x += side * (9 * lift + 7 * sit);
        y = 295 + (y - 295) * (1 - 0.22 * lift - 0.43 * sit);
        rotate(160 + side * 24, 295, -side * (14 * lift + 44 * sit));
        return [x + val(13) * 5, y + sit * 29 - bounce * 3];
      }
      if (arm)
        rotate(
          160 + side * 57,
          231,
          -side * (22 * val(side < 0 ? 9 : 10) - 24 * sit - 15 * sleep),
        );
      if (head) {
        if (ear) rotate(160 + side * 80, 74, side * 10 * val(15));
        if (name === "Fringe" || name.startsWith("Lock"))
          x += val(3) * Math.max(0, y - 72) * 0.036;
        rotate(160, 215, 6 * val(1) - 8 * sleep);
        x += val(16) * 5;
      }
      if (name === "HairBack") {
        x += val(2) * Math.max(0, y - 116) * 0.06;
        y -= sleep * Math.max(0, y - 206) * 0.27;
      }
      return [
        x + val(13) * 5,
        y + sit * 29 + sleep * 23 - bounce * 7 - breath * 3,
      ];
    }
    const mesh = { vertices: [], triangles: [], uvs: [] };
    for (let row = 0; row <= 6; row++)
      for (let col = 0; col <= 4; col++) {
        const i = row * 5 + col;
        mesh.vertices.push({ x: (W * col) / 4, y: (H * row) / 6, d: {} });
        mesh.uvs.push(col / 4, row / 6);
        if (row < 6 && col < 4)
          mesh.triangles.push([i, i + 5, i + 1], [i + 1, i + 5, i + 6]);
      }
    const id = "Mesh" + name,
      parent = "Part" + name;
    groups.push({
      type: "group",
      id: parent,
      name,
      visible: true,
      opacity: 1,
      parent: null,
    });
    nodes.push({
      type: "part",
      id,
      parent,
      drivers,
      mesh,
      pose,
      alpha,
      order: leg ? 405.1 + index * 0.1 : 400 + index,
    });
    regions.set(id, {
      srcWidth: 640,
      srcHeight: 808,
      srcX: 0,
      srcY: 0,
      cropW: 640,
      cropH: 808,
      width: 640,
      height: 808,
      x: (index % 6) * 672 + 12,
      y: Math.floor(index / 6) * 818 + 4,
    });
  }
  const project = {
    nodes: [...groups, ...nodes],
    parameters,
    canvas: { width: W, height: H },
  };
  const file = generateMoc3({
    project,
    regions,
    atlasSize: 4096,
    numAtlases: 1,
    bind: bindings(nodes, groups, parameters, W, H),
  });
  fs.writeFileSync(folder + "Pet.moc3", new Uint8Array(file));
  const write = (name, obj) =>
    fs.writeFileSync(folder + name, JSON.stringify(obj, null, 2));
  const motions = {},
    clips = {};
  for (const name of [
    "Idle",
    "Walk",
    "Sit",
    "Sleep",
    "SitDown",
    "WakeUp",
    "Goodnight",
    "StandUp",
  ]) {
    const duration =
      name === "Walk"
        ? 4
        : name === "Idle" || name === "Sleep" || name === "Sit"
          ? 6
          : 1.6;
    const count = Math.round(duration * 20);
    const curves = parameters.map((param, i) => {
      const segments = [];
      for (let j = 0; j <= count; j++) {
        const t = j / count,
          phase = t * 2 * Math.PI,
          gait = phase * 4,
          walking = name === "Walk",
          w = walking ? Math.sin(gait) : 0,
          ease = t * t * (3 - 2 * t);
        const seated =
          name === "SitDown"
            ? ease
            : name === "StandUp"
              ? 1 - ease
              : ["Sit", "Sleep", "Goodnight", "WakeUp"].includes(name)
                ? 1
                : 0;
        const sleep =
          name === "Sleep"
            ? 1
            : name === "WakeUp"
              ? 1 - ease
              : name === "Goodnight"
                ? ease
                : 0;
        const blink =
          name === "Idle" ? Math.max(0, 1 - Math.abs(t - 0.5) * 34) : 0;
        const open = (1 - sleep) * (1 - blink);
        const vals = [
          0.5 - 0.5 * Math.cos(phase * (name === "Sleep" ? 1 : 2)),
          walking ? 4 * w : 7 * Math.sin(phase) - sleep * 9,
          walking ? Math.sin(gait - 0.65) : 0.5 * Math.sin(phase),
          walking ? Math.sin(gait - 0.9) : 0.38 * Math.sin(phase),
          open,
          open,
          0,
          Math.max(0, w),
          Math.max(0, -w),
          -w,
          w,
          seated,
          sleep,
          walking ? 7 * Math.sin(gait + 0.5) : 0,
          w * w,
          0.5 * Math.sin(phase * 2),
          walking ? 4 * w : 3 * Math.sin(phase),
        ];
        segments.push(
          ...(j ? [0] : []),
          t * duration,
          Math.round(vals[i] * 10000) / 10000,
        );
      }
      return { Target: "Parameter", Id: param.id, Segments: segments };
    });
    clips[name] = Array.from({ length: count + 1 }, (_, i) =>
      curves.map((c) => c.Segments[3 * i + 1]),
    );
    const File = name + ".motion3.json";
    write(File, {
      Version: 3,
      Meta: {
        Duration: duration,
        Fps: 20,
        Loop: duration > 2,
        AreBeziersRestricted: true,
        CurveCount: curves.length,
        TotalSegmentCount: curves.length * count,
        TotalPointCount: curves.length * (count + 1),
        UserDataCount: 0,
        TotalUserDataSize: 0,
      },
      Curves: curves,
    });
    motions[name] = [{ File, FadeInTime: 0.25, FadeOutTime: 0.25 }];
  }
  write("Pet.cdi3.json", {
    Version: 3,
    Parameters: parameters.map((p) => ({
      Id: p.id,
      Name: p.id.slice(5),
      GroupId: "",
    })),
    ParameterGroups: [],
    Parts: groups.map((p) => ({ Id: p.id, Name: p.name })),
  });
  write("Pet.model3.json", {
    Version: 3,
    FileReferences: {
      Moc: "Pet.moc3",
      Textures: ["Pet.png"],
      DisplayInfo: "Pet.cdi3.json",
      Motions: motions,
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
  fs.writeFileSync("public/layered.json", JSON.stringify({ names, clips }));
  console.log(
    names.length,
    "independent art layers",
    parameters.length,
    "controls",
    Object.keys(motions).length,
    "motions",
  );
}
