import { useRef, useEffect, useState } from "react";
type Motion = { names: string[]; clips: Record<string, number[][]> };
export function Layered({
  mode,
  moving,
  mouth,
}: {
  mode: string;
  moving: boolean;
  mouth: number;
}) {
  const paint = useRef<() => void>(() => {});
  useEffect(() => {
    paint.current();
  }, [mode, mouth]);
  const surface = useRef<HTMLCanvasElement>(null),
    target = useRef({ mode, mouth }),
    [failed, fail] = useState(false);
  target.current = { mode, mouth };
  useEffect(() => {
    const context = surface.current?.getContext("2d");
    if (!context) {
      fail(true);
      return;
    }
    const ctx = context;
    const atlas = new Image();
    atlas.src = "/pet-atlas.png";
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let active = true,
      timer = 0;
    Promise.all([
      atlas.decode(),
      fetch("/layered.json").then((r) => r.json() as Promise<Motion>),
    ])
      .then(([, data]) => {
        const indices = data.names
          .map((_, i) => i)
          .sort((a, b) => order(a) - order(b));
        function order(i: number) {
          return data.names[i].startsWith("Leg") ? 5.1 + i * 0.1 : i;
        }
        let values: number[] = [],
          previous = 0,
          phase = 0,
          last = "";
        function frame() {
          if (!active || document.hidden) return;
          const now = performance.now(),
            dt = Math.min(0.085, (now - previous) / 1000);
          previous = now;
          const { mode, mouth } = target.current,
            run = moving && !reduce.matches;
          const clip =
            mode === "Walking"
              ? "Walk"
              : mode === "Sitting"
                ? "Sit"
                : mode === "Resting"
                  ? "Sleep"
                  : "Idle";
          if (clip !== last) {
            phase = 0;
            last = clip;
          }
          const frames = data.clips[clip];
          phase = run ? (phase + dt * 20) % (frames.length - 1) : 0;
          const j = Math.floor(phase),
            mix = phase - j;
          const weights = frames[j].map(
            (x, i) => x * (1 - mix) + frames[j + 1][i] * mix,
          );
          // Cubism angles are stored in degrees. The joint formulas use normalized key weights.
          weights[1] /= 30;
          weights[13] /= 10;
          weights[16] /= 10;
          weights[6] = mode === "Speaking" ? mouth : 0;
          if (!values.length || !run) values = weights;
          else
            values = weights.map(
              (x, i) =>
                x +
                (values[i] - x) *
                  Math.exp(-dt * ([11, 12].includes(i) ? 3.6 : 23)),
            );
          ctx.setTransform(2, 0, 0, 2, 0, 0);
          ctx.clearRect(0, 0, 320, 404);
          function turn(x: number, y: number, angle: number) {
            ctx!.translate(x, y);
            ctx!.rotate((angle * Math.PI) / 180);
            ctx!.translate(-x, -y);
          }
          const [
            breath,
            tilt,
            back,
            fringe,
            eyeL,
            eyeR,
            lip,
            stepL,
            stepR,
            armL,
            armR,
            sit,
            sleep,
            body,
            bounce,
            ear,
            look,
          ] = values;
          for (const i of indices) {
            const n = data.names[i],
              r = n.endsWith("R"),
              side = r ? 1 : -1,
              open = r ? eyeR : eyeL;
            const opacity = n.startsWith("Eye")
              ? open
              : n.startsWith("Lid")
                ? 1 - open
                : n === "Smile"
                  ? 1 - lip
                  : n === "Mouth"
                    ? lip
                    : n === "Cushion"
                      ? sit
                      : n === "Quilt" || n === "Dream"
                        ? sleep
                        : 1;
            if (opacity < 0.006) continue;
            ctx.save();
            ctx.globalAlpha = opacity;
            if (n === "Shadow") {
              ctx.translate(160, 0);
              ctx.scale(1 - bounce * 0.12, 1);
              ctx.translate(-160, 0);
            } else if (n === "Dream") ctx.translate(0, -11 * breath);
            else if (n === "Quilt") ctx.translate(0, -4 * breath);
            else if (n.startsWith("Leg")) {
              const lift = r ? stepR : stepL;
              ctx.translate(5 * body, 29 * sit - 3 * bounce);
              turn(160 + side * 24, 295, -side * (14 * lift + 44 * sit));
              ctx.translate(side * (9 * lift + 7 * sit), 295);
              ctx.scale(1, 1 - 0.22 * lift - 0.43 * sit);
              ctx.translate(0, -295);
            } else if (n !== "Cushion") {
              ctx.translate(
                5 * body,
                29 * sit + 23 * sleep - 7 * bounce - 3 * breath,
              );
              if (n === "HairBack") {
                turn(160, 116, -3 * back);
                ctx.translate(0, 206);
                ctx.scale(1, 1 - 0.27 * sleep);
                ctx.translate(0, -206);
              }
              if (n.startsWith("Arm"))
                turn(
                  160 + side * 57,
                  231,
                  -side * (22 * (r ? armR : armL) - 24 * sit - 15 * sleep),
                );
              if (i >= 8) {
                ctx.translate(5 * look, 0);
                turn(160, 215, 6 * tilt - 8 * sleep);
                if (n.startsWith("Ear"))
                  turn(160 + side * 80, 74, side * 10 * ear);
                if (n === "Fringe" || n.startsWith("Lock"))
                  turn(160, 72, -2 * fringe);
              }
            }
            ctx.drawImage(
              atlas,
              (i % 6) * 336 + 6,
              Math.floor(i / 6) * 409 + 2,
              320,
              404,
              0,
              0,
              320,
              404,
            );
            ctx.restore();
          }
          if (run) timer = window.setTimeout(frame, 40);
        }
        function wake() {
          clearTimeout(timer);
          frame();
        }
        if (active) {
          redraw = wake;
          paint.current = () => {
            if (!moving || reduce.matches) wake();
          };
          wake();
        }
      })
      .catch(() => {
        if (active) fail(true);
      });
    let redraw = () => {};
    const resume = () => redraw();
    document.addEventListener("visibilitychange", resume);
    reduce.addEventListener("change", resume);
    return () => {
      active = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", resume);
      reduce.removeEventListener("change", resume);
    };
  }, [moving]);
  return failed ? (
    <img src="/miori.png" alt="Miori" />
  ) : (
    <canvas
      className="petLayers"
      ref={surface}
      width={640}
      height={808}
      aria-label={"Layered Miori · " + mode}
      style={{
        maxWidth: "100%",
        height: "100%",
        objectFit: "contain",
        objectPosition: "bottom",
      }}
    />
  );
}
