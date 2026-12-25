import { useEffect, useRef, useState } from "react";
type Source = { xy: number[]; triangles: number[]; weights: number[][] };
export function Rig({
  mode,
  mouth,
  moving,
}: {
  mode: string;
  mouth: number;
  moving: boolean;
}) {
  const surface = useRef<HTMLCanvasElement>(null);
  const pose = useRef({ mode, mouth, moving });
  pose.current = { mode, mouth, moving };
  const refresh = useRef<() => void>(() => {});
  useEffect(() => {
    refresh.current();
  }, [mode, moving, mouth]);
  const [failed, fail] = useState(false);
  useEffect(() => {
    const canvas = surface.current!;
    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: false,
    });
    if (!gl) {
      fail(true);
      return;
    }
    let active = true,
      raf = 0,
      last = -100,
      px = 0,
      py = 0,
      dx = 0,
      dy = 0;
    const move = (e: PointerEvent) => {
      const b = canvas.getBoundingClientRect();
      px = Math.max(-1, Math.min(1, ((e.clientX - b.left) / b.width) * 2 - 1));
      py = Math.max(-1, Math.min(1, 1 - ((e.clientY - b.top) / b.height) * 2));
    };
    const reset = () => {
      px = py = 0;
    };
    window.addEventListener("pointermove", move);
    document.addEventListener("pointerleave", reset);
    const program = gl.createProgram()!,
      tex = gl.createTexture(),
      positions = gl.createBuffer(),
      uv = gl.createBuffer(),
      indices = gl.createBuffer();
    async function start(g: WebGLRenderingContext) {
      const img = new Image();
      img.src = "/miori.png";
      const [data] = await Promise.all([
        fetch("/pose.json").then((r) => r.json() as Promise<Source>),
        img.decode(),
      ]);
      if (!active) return;
      function attach(type: number, code: string) {
        const sh = g.createShader(type)!;
        g.shaderSource(sh, code);
        g.compileShader(sh);
        if (!g.getShaderParameter(sh, g.COMPILE_STATUS)) throw Error("shader");
        g.attachShader(program, sh);
        g.deleteShader(sh);
      }
      attach(
        g.VERTEX_SHADER,
        "attribute vec2 xy,uv;varying vec2 st;void main(){st=uv/vec2(1199.,1312.);gl_Position=vec4((xy.x-600.)/418.,(656.-xy.y)/677.,0.,1.);}",
      );
      attach(
        g.FRAGMENT_SHADER,
        "precision mediump float;varying vec2 st;uniform sampler2D art;void main(){gl_FragColor=texture2D(art,st);}",
      );
      g.linkProgram(program);
      if (!g.getProgramParameter(program, g.LINK_STATUS)) throw Error("link");
      g.useProgram(program);
      g.bindTexture(g.TEXTURE_2D, tex);
      for (const k of [g.TEXTURE_WRAP_S, g.TEXTURE_WRAP_T])
        g.texParameteri(g.TEXTURE_2D, k, g.CLAMP_TO_EDGE);
      g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR);
      g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, g.RGBA, g.UNSIGNED_BYTE, img);
      const original = new Float32Array(data.xy),
        v = original.slice();
      for (const [name, buffer] of [
        ["uv", uv],
        ["xy", positions],
      ] as const) {
        const slot = g.getAttribLocation(program, name);
        g.bindBuffer(g.ARRAY_BUFFER, buffer);
        g.bufferData(g.ARRAY_BUFFER, original, g.DYNAMIC_DRAW);
        g.enableVertexAttribArray(slot);
        g.vertexAttribPointer(slot, 2, g.FLOAT, false, 0, 0);
      }
      g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, indices);
      g.bufferData(
        g.ELEMENT_ARRAY_BUFFER,
        new Uint16Array(data.triangles),
        g.STATIC_DRAW,
      );
      const reduce = matchMedia("(prefers-reduced-motion: reduce)");
      let previous = "";
      function render(time: number) {
        if (!active) return;
        raf = 0;
        if (document.hidden) return;
        const { mode, mouth, moving } = pose.current;
        const animate = moving && !reduce.matches;
        if (animate) {
          raf = requestAnimationFrame(render);
          if (time - last < 40) return;
        }
        last = time;
        if (!animate && previous === mode) return;
        previous = animate ? "" : mode;
        const t = animate ? time / 1000 : 0,
          sleep = mode === "Resting",
          happy = mode === "Happy",
          focus = mode === "Reading" || mode === "Focusing";
        dx += ((animate ? px : 0) - dx) * 0.13;
        dy += ((animate ? py : 0) - dy) * 0.13;
        const blink =
          sleep || happy ? 1 : Math.max(0, 1 - Math.abs((t % 4.1) - 2) * 9);
        const weights = [
          dx * 0.68,
          focus ? -0.55 : dy * 0.6,
          mode === "Thinking"
            ? 0.85
            : mode === "Listening"
              ? -0.54
              : sleep
                ? -0.85
                : Math.sin(t * 1.4) * 0.2,
          -blink,
          -blink,
          dx,
          dy,
          mode === "Speaking"
            ? animate
              ? mouth
              : 0.3
            : mode === "Reminder"
              ? 0.75
              : 0,
          happy ? 1 : focus ? -0.6 : 0,
          (1 - Math.cos(t * 1.9)) / 2,
          Math.sin(t * 0.8) * 0.47,
          Math.sin(t * 1.45) * 0.69,
          mode === "Waving"
            ? 0.65 + 0.35 * Math.sin(t * 6)
            : Math.sin(t * 1.6) * 0.18,
          -Math.sin(t * 1.6) * 0.18,
          mode === "Thinking" ? 1 : 0,
          mode === "Listening" ? 1 : 0,
          Math.sin(t * 1.8) * 0.6,
          Math.sin(t * 1.1) * 0.4,
          mode === "Walking" ? Math.max(0, Math.sin(t * 7)) : 0,
          mode === "Walking" ? Math.max(0, -Math.sin(t * 7)) : 0,
          mode === "Sitting" || sleep ? 1 : 0,
        ];
        v.set(original);
        for (let i = 0; i < weights.length; i++) {
          const w = weights[i],
            a = data.weights[i];
          if (!w) continue;
          for (let j = 0; j < a.length; j += 3) {
            const k = a[j];
            v[k] += a[j + 1] * w;
            v[k + 1] += a[j + 2] * w;
          }
        }
        g.bufferSubData(g.ARRAY_BUFFER, 0, v);
        g.clear(g.COLOR_BUFFER_BIT);
        g.drawElements(g.TRIANGLES, data.triangles.length, g.UNSIGNED_SHORT, 0);
      }
      refresh.current = () => {
        if (active && !raf && !document.hidden)
          raf = requestAnimationFrame(render);
      };
      refresh.current();
    }
    const wake = () => refresh.current();
    const preference = matchMedia("(prefers-reduced-motion: reduce)");
    preference.addEventListener("change", wake);
    document.addEventListener("visibilitychange", wake);
    start(gl).catch(() => {
      if (active) fail(true);
    });
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", wake);
      preference.removeEventListener("change", wake);
      cancelAnimationFrame(raf);
      window.removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", reset);
      gl.deleteTexture(tex);
      gl.deleteProgram(program);
      for (const b of [uv, indices, positions]) gl.deleteBuffer(b);
    };
  }, []);
  return failed ? (
    <img src="/miori.png" alt="Miori · static fallback" />
  ) : (
    <canvas
      ref={surface}
      className="mioriRig"
      aria-label={"Miori rig · " + mode}
      width="836"
      height="1354"
      style={{ height: "100%", maxWidth: "100%", objectFit: "contain" }}
    />
  );
}
