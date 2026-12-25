import { useEffect, useRef, useState } from "react";
type Part = {
  tex: number;
  alpha: number | null;
  xy: number[];
  uv: number[];
  indices: number[];
  weights: [number, number[]][];
};
type Model = { clips: Record<string, number[][]>; meshes: Part[] };
export function Full({
  mode,
  mouth,
  moving,
}: {
  mode: string;
  mouth: number;
  moving: boolean;
}) {
  const surface = useRef<HTMLCanvasElement>(null),
    target = useRef({ mode, mouth, moving }),
    refresh = useRef(() => {}),
    [broken, fail] = useState(false);
  target.current = { mode, mouth, moving };
  useEffect(() => {
    refresh.current();
  }, [mode, mouth, moving]);
  useEffect(() => {
    const canvas = surface.current!;
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
    });
    if (!gl) {
      fail(true);
      return;
    }
    let active = true,
      timer = 0;
    const cleanup: (() => void)[] = [];
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    async function start(g: WebGLRenderingContext) {
      const [data, ...images] = await Promise.all([
        fetch("/full.json").then((r) => r.json() as Promise<Model>),
        ...["Standing", "Rest"].map(async (name) => {
          const im = new Image();
          im.src = "/" + name + ".png";
          await im.decode();
          return im;
        }),
      ]);
      if (!active) return;
      const prog = g.createProgram()!;
      cleanup.push(() => g.deleteProgram(prog));
      function shader(type: number, source: string) {
        const s = g.createShader(type)!;
        g.shaderSource(s, source);
        g.compileShader(s);
        g.attachShader(prog, s);
        g.deleteShader(s);
      }
      shader(
        g.VERTEX_SHADER,
        "attribute vec2 xy,uv; varying vec2 pos; void main(){pos=uv;gl_Position=vec4(xy.x/450.-1.,1.-xy.y/745.,0.,1.);}",
      );
      shader(
        g.FRAGMENT_SHADER,
        "precision mediump float; varying vec2 pos; uniform sampler2D tex;uniform float alpha;void main(){gl_FragColor=texture2D(tex,pos)*alpha;}",
      );
      g.linkProgram(prog);
      if (!g.getProgramParameter(prog, g.LINK_STATUS)) throw Error("Shader");
      g.useProgram(prog);
      g.enable(g.BLEND);
      g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
      g.pixelStorei(g.UNPACK_PREMULTIPLY_ALPHA_WEBGL, 1);
      const textures = images.map((im) => {
        const t = g.createTexture()!;
        cleanup.push(() => g.deleteTexture(t));
        g.bindTexture(g.TEXTURE_2D, t);
        for (const axis of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
          g.texParameteri(g.TEXTURE_2D, axis, g.CLAMP_TO_EDGE);
        g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
        g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, im);
        return t;
      });
      const alpha = g.getUniformLocation(prog, "alpha"),
        xy = g.getAttribLocation(prog, "xy"),
        uv = g.getAttribLocation(prog, "uv");
      function buffer(type: number, values: number[]) {
        const b = g.createBuffer()!;
        cleanup.push(() => g.deleteBuffer(b));
        g.bindBuffer(type, b);
        g.bufferData(
          type,
          type === g.ARRAY_BUFFER
            ? new Float32Array(values)
            : new Uint16Array(values),
          g.DYNAMIC_DRAW,
        );
        return b;
      }
      const meshes = data.meshes.map((p) => ({
        ...p,
        v: new Float32Array(p.xy),
        coords: buffer(g.ARRAY_BUFFER, p.xy),
        index: buffer(g.ELEMENT_ARRAY_BUFFER, p.indices),
        lookup: buffer(g.ARRAY_BUFFER, p.uv),
      }));
      function bind(slot: number, b: WebGLBuffer) {
        g.bindBuffer(g.ARRAY_BUFFER, b);
        g.enableVertexAttribArray(slot);
        g.vertexAttribPointer(slot, 2, g.FLOAT, false, 0, 0);
      }
      let weights: number[] = [],
        last = 0,
        phase = 0,
        prior = "";
      function render() {
        if (!active || document.hidden) return;
        const { mode, mouth, moving } = target.current;
        const animate = moving && !reduced.matches;
        const clip =
          mode === "Walking"
            ? "Walk"
            : mode === "Resting"
              ? "Sleep"
              : mode === "Sitting" || mode === "Reading" || mode === "Focusing"
                ? "Sit"
                : "Idle";
        const frames = data.clips[clip],
          now = performance.now(),
          dt = Math.min(0.1, (now - last) / 1000);
        if (prior !== clip) phase = 0;
        prior = clip;
        last = now;
        phase = animate ? (phase + dt * 24) % (frames.length - 1) : 0;
        const k = Math.floor(phase),
          f = phase - k;
        const next = frames[k].map((x, i) => x + (frames[k + 1][i] - x) * f);
        next[11] = mode === "Speaking" ? mouth : 0;
        if (mode === "Listening" || mode === "Thinking")
          next[1] = mode === "Listening" ? -0.72 : 0.72;
        if (mode === "Waving")
          next[4] = animate ? 0.72 + 0.26 * Math.sin(phase * 0.3) : 1;
        weights =
          weights.length && animate
            ? next.map(
                (x, i) =>
                  x +
                  (weights[i] - x) *
                    Math.exp(-dt * ([7, 8].includes(i) ? 4 : 32)),
              )
            : next;
        g.clear(g.COLOR_BUFFER_BIT);
        for (const m of meshes) {
          const opacity =
            m.alpha === null
              ? 1
              : m.alpha > 0
                ? weights[m.alpha]
                : 1 - weights[-m.alpha];
          if (opacity < 0.003) continue;
          m.v.set(m.xy);
          for (const [i, d] of m.weights) {
            const scale = weights[i] - (i === 12 || i === 13 ? 1 : 0);
            if (!scale) continue;
            for (let j = 0; j < d.length; j++) m.v[j] += scale * d[j];
          }
          g.uniform1f(alpha, opacity);
          g.bindTexture(g.TEXTURE_2D, textures[m.tex]);
          bind(uv, m.lookup);
          bind(xy, m.coords);
          g.bufferSubData(g.ARRAY_BUFFER, 0, m.v);
          g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, m.index);
          g.drawElements(g.TRIANGLES, m.indices.length, g.UNSIGNED_SHORT, 0);
        }
        if (animate) timer = window.setTimeout(render, 40);
      }
      refresh.current = () => {
        clearTimeout(timer);
        render();
      };
      render();
    }
    const wake = () => refresh.current();
    document.addEventListener("visibilitychange", wake);
    reduced.addEventListener("change", wake);
    start(gl).catch(() => {
      if (active) fail(true);
    });
    return () => {
      active = false;
      clearTimeout(timer);
      refresh.current = () => {};
      cleanup.forEach((fn) => fn());
      document.removeEventListener("visibilitychange", wake);
      reduced.removeEventListener("change", wake);
    };
  }, []);
  return broken ? (
    <img src="/miori.png" alt="Miori portrait fallback" />
  ) : (
    <canvas
      ref={surface}
      aria-label={"Full body · " + mode}
      width={630}
      height={1043}
      style={{
        width: "100%",
        height: "100%",
        objectFit: "contain",
        objectPosition: "bottom",
      }}
    />
  );
}
