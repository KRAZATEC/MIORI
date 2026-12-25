declare const __MIORI_STYLES__: string[];
export const hasPortrait = __MIORI_STYLES__.includes("Portrait");
function readStyle() {
  const name = localStorage.getItem("miori-style") || "Chibi";
  return __MIORI_STYLES__.includes(name) ? name : "Chibi";
}
import { Full } from "./Full";
import { Layered } from "./Layered";
import { Rig } from "./Rig";
import { useRef, useState, useEffect, useId, type CSSProperties } from "react";
import { Channel, invoke } from "@tauri-apps/api/core";
import { native } from "./model";
import "./companion.css";

export const looks = ["Daily", "Study", "Chill", "Night", "Work"] as const;
export const expressions = [
  "Idle",
  "Happy",
  "Thinking",
  "Focusing",
  "Listening",
  "Speaking",
  "Reading",
  "Resting",
  "Reminder",
  "Waving",
] as const;
export type Mode =
  | (typeof expressions)[number]
  | "Walking"
  | "Eating"
  | "Stretching"
  | "Sitting";
export type Look = (typeof looks)[number];
type Signal = {
  state?: Mode;
  until?: number;
  mouth?: number;
  focus?: number;
  alert?: boolean;
  routine?: boolean;
  style?: string;
  look?: Look;
  moving?: boolean;
};
const read = (key: string): Signal => {
  try {
    return JSON.parse(localStorage.getItem(key) || "{}") || {};
  } catch {
    return {};
  }
};
export function signal(state: Mode, millis: number, mouth = 0) {
  const value = { state, until: Date.now() + millis, mouth };
  localStorage.setItem("miori-action", JSON.stringify(value));
  window.dispatchEvent(new Event("miori-motion"));
}
export function chooseMode(a: Signal, b: Signal, now: number): Mode {
  if (
    (b.until || 0) > now &&
    b.state &&
    ["Listening", "Speaking"].includes(b.state)
  )
    return b.state;
  if (a.alert) return "Reminder";
  if ((b.until || 0) > now && b.state) return b.state;
  if ((a.focus || 0) > now) return "Focusing";
  if (!a.routine) return "Idle";
  const hr = new Date(now).getHours();
  return hr >= 22 || hr < 7
    ? "Resting"
    : hr >= 17
      ? "Reading"
      : hr < 10
        ? "Happy"
        : "Focusing";
}
export function useDirector() {
  const snapshot = () => {
    const a = read("avatarStatus"),
      b = read("miori-action");
    return {
      ...a,
      look: (localStorage.getItem("miori-look") || "Daily") as Look,
      style: readStyle(),
      moving: localStorage.getItem("miori-motion") !== "off",
      mode: chooseMode(a, b, Date.now()),
      mouth: b.mouth || 0,
    };
  };
  const [pose, update] = useState(snapshot);
  useEffect(() => {
    const refresh = () => {
      if (!document.hidden) {
        const next = snapshot();
        update((prev) =>
          prev.mode === next.mode &&
          prev.focus === next.focus &&
          prev.mouth === next.mouth &&
          prev.look === next.look &&
          prev.style === next.style &&
          prev.moving === next.moving
            ? prev
            : next,
        );
      }
    };
    window.addEventListener("storage", refresh);
    window.addEventListener("miori-motion", refresh);
    document.addEventListener("visibilitychange", refresh);
    const id = setInterval(refresh, 1700);
    return () => {
      clearInterval(id);
      window.removeEventListener("storage", refresh);
      window.removeEventListener("miori-motion", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);
  return pose;
}
export function articulation(viseme: number) {
  if ([0, 21, 18].includes(viseme)) return 0;
  if ([1, 2, 3, 4, 9, 11].includes(viseme)) return 1;
  if ([7, 8, 10].includes(viseme)) return 0.72;
  return 0.35;
}
export async function readAloud(text: string, voice: string) {
  const channel = new Channel<number>();
  let current = true;
  channel.onmessage = (v) => {
    if (current) signal("Speaking", 500, articulation(v));
  };
  signal("Speaking", 2000);
  try {
    return await invoke<string>("device", {
      action: "speak",
      text: (voice === "Default" ? "" : voice + "\n") + text.slice(0, 960),
      mouth: channel,
    });
  } finally {
    current = false;
    signal("Idle", 0);
  }
}

const palettes = {
  Daily: ["#f1eaff", "#ac91ef", "#433468"],
  Study: ["#dde7ff", "#7e98cf", "#252c52"],
  Chill: ["#d5c3ff", "#9262dc", "#483175"],
  Night: ["#ffdfee", "#d58ab8", "#633854"],
  Work: ["#675f87", "#433956", "#211d39"],
};
export function Chibi({
  mode = "Idle",
  look = "Daily",
  moving = true,
  mouth = 0,
}: {
  mode?: Mode;
  look?: Look;
  moving?: boolean;
  mouth?: number;
}) {
  const uid = "m" + useId().replace(/[^a-zA-Z0-9]/g, "");
  const url = (id: string) => "url(#" + uid + id + ")";
  const ref = useRef<SVGSVGElement>(null);
  const [wave, greet] = useState(false);
  useEffect(() => {
    if (wave) {
      const t = setTimeout(() => greet(false), 2100);
      return () => clearTimeout(t);
    }
  }, [wave]);
  const action = wave && mode === "Idle" ? "Waving" : mode;
  const sleep = action === "Resting",
    study = action === "Reading" || look === "Study",
    happy = action === "Happy" || action === "Waving";
  const [light, mid, shade] = palettes[look] || palettes.Daily;
  const both = [false, true];
  const mirror = (right: boolean) =>
    right ? "translate(320 0) scale(-1 1)" : undefined;
  const star = "M0 -12 Q2 -2 9 0 Q2 2 0 12 Q-2 2 -9 0 Q-2 -2 0 -12";
  const body =
    look === "Work" ? "#f6f1ff" : look === "Night" ? "#d78eaf" : "#242038";
  return (
    <svg
      ref={ref}
      viewBox="0 0 320 404"
      className={"doll " + (moving ? "animated " : "") + action}
      role="img"
      aria-label={"Miori · " + look + " · " + action}
      onClick={() => greet(true)}
      onPointerMove={(e) => {
        if (!moving || !ref.current) return;
        const r = ref.current.getBoundingClientRect();
        ref.current.style.setProperty(
          "--lookX",
          ((e.clientX - r.left) / r.width) * 7 - 3.5 + "px",
        );
        ref.current.style.setProperty(
          "--lookY",
          ((e.clientY - r.top) / r.height) * 5 - 2.5 + "px",
        );
      }}
      onPointerLeave={() => {
        ref.current?.style.removeProperty("--lookX");
        ref.current?.style.removeProperty("--lookY");
      }}
      style={{ "--open": mouth || 0 } as CSSProperties}
    >
      <defs>
        {Object.entries({
          hair: ["#fff8ff", "#ddd2fa", "#b0a1da", "#8666b3"],
          silk: ["#e9dfff", "#beaae6", "#9971cd", "#643e9f"],
          eye: ["#211340", "#8149c1", "#e88eff", "#ffdbec"],
          skin: ["#ffd6d5", "#fff1e9", "#ffdfd6"],
          jacket: [light, mid, shade],
          metal: ["#696084", "#271f43", "#161325"],
        }).map(([name, colors]) => (
          <linearGradient id={uid + name} key={name} x2="0" y2="1">
            {colors.map((c, i) => (
              <stop key={i} offset={i / (colors.length - 1)} stopColor={c} />
            ))}
          </linearGradient>
        ))}
        <radialGradient id={uid + "blush"}>
          <stop stopColor="#ff819b" stopOpacity=".65" />
          <stop offset="1" stopColor="#ff9ba9" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="160" cy="387" rx="85" ry="8" fill="#27174d" opacity=".24" />
      <g
        stroke="#463660"
        strokeWidth="3"
        strokeLinejoin="round"
        strokeLinecap="round"
      >
        <g className="hairBack">
          <path
            fill={url("silk")}
            d="M55 145Q32 217 66 251C88 286 22 306 67 345Q62 326 90 324Q112 364 166 342Q238 363 238 315Q262 340 250 353C296 327 246 280 265 240Q295 184 253 126Z"
          />
          {both.map((side) => (
            <g key={String(side)} transform={mirror(side)}>
              <path
                d="M67 109C16 128 48 198 27 236C-3 290 14 329 65 338Q27 319 42 285C36 342 116 324 94 365C149 331 58 300 97 247Q123 205 67 109"
                fill={url("hair")}
              />
              <path
                d="M53 150C70 231 12 249 29 295M78 172C85 250 23 255 73 300"
                stroke="#fff1ff"
                strokeWidth="4"
                fill="none"
                opacity=".6"
              />
              <path
                d="M80 218Q35 258 72 285Q58 269 80 218"
                fill="#7752ad"
                stroke="none"
              />
            </g>
          ))}
        </g>
        {both.map((side) => (
          <g key={String(side)} transform={mirror(side)}>
            <g className={side ? "legR" : "legL"}>
              <path d="M119 289L125 357H152L153 296Z" fill={url("skin")} />
              <path
                d="M119 321H153L151 365L156 375Q157 384 139 384H111Q100 379 111 367L123 359Z"
                fill={url("metal")}
              />
              <path
                d="M120 330H153M123 355L151 350M108 375H153"
                fill="none"
                stroke="#b394ee"
                strokeWidth="5"
              />
              <rect
                x="126"
                y="326"
                width="10"
                height="8"
                rx="2"
                stroke="#efe5ff"
                fill="#805bb7"
                strokeWidth="2"
              />
            </g>
          </g>
        ))}
        <g className="torso">
          <path
            d="M136 204Q87 209 88 266L77 324Q93 343 135 320H187Q230 342 242 320L230 239Q223 213 181 204"
            fill={url("jacket")}
          />
          <path d="M130 211L112 288L207 287L189 207Z" fill={body} />
          <path
            d="M116 275H204L211 306L166 311L160 302L155 311L108 306Z"
            fill={url("metal")}
          />
          <path d="M117 283H201" stroke="#a38cc5" strokeWidth="7" />
          <rect
            x="151"
            y="277"
            width="18"
            height="11"
            rx="2"
            fill="#78629e"
            stroke="#dfc5ff"
          />
          {both.map((side) => (
            <g key={String(side)} transform={mirror(side)}>
              <path
                d="M124 208L93 229L107 245L95 257L112 318L132 222Z"
                fill={light}
              />
              <path d="M109 250L103 256L112 287" fill="none" stroke={shade} />
              <g className={side ? "armR" : "armL"}>
                <ellipse cx="78" cy="297" rx="13" ry="16" fill={url("skin")} />
                <path
                  d="M107 220Q74 216 55 270L59 296L95 305L117 253"
                  fill={url("jacket")}
                />
                <path d="M57 281L98 292L93 306L58 296Z" fill="#322548" />
                <path
                  d="M67 269L88 277M76 254L98 264"
                  stroke={light}
                  strokeWidth="6"
                />
                <rect
                  x="72"
                  y="289"
                  width="11"
                  height="8"
                  fill="#b281ff"
                  transform="rotate(12 78 293)"
                />
              </g>
            </g>
          ))}
          {look === "Work" ? (
            <path
              fill="#7361a6"
              d="M150 220L160 228L170 220L165 239L171 259L160 269L149 259L155 239Z"
            />
          ) : (
            <>
              <path
                d="M137 219Q160 261 183 219"
                stroke="#e5b873"
                fill="none"
                strokeWidth="2"
              />
              <path
                d={star}
                transform="translate(160 248)"
                fill="#fff2af"
                stroke="#bd804d"
                strokeWidth="1.6"
              />
            </>
          )}
          {look === "Chill" && (
            <>
              <path d="M104 216Q125 279 217 216L199 201Z" fill={light} />
              <path stroke={light} d="M141 238V263M181 238V263" />
            </>
          )}
          {look === "Night" && (
            <path
              fill="#ffebae"
              d="M172 237Q144 249 168 265Q140 260 146 246Q151 232 172 237"
            />
          )}
        </g>
        <g className="head">
          <circle cx="89" cy="70" r="47" fill={url("hair")} />
          <path
            d="M64 94Q43 41 98 31Q60 48 73 93M67 71Q76 35 112 38"
            stroke="#a495ca"
            fill="none"
          />
          <path d="M55 72L38 89L34 127L53 109L77 127L86 77Z" fill="#7942b1" />
          <path
            d="M43 158C16 -9 302 -14 277 152L259 207L196 218L95 212Z"
            fill={url("hair")}
          />
          <path
            d="M61 131Q57 210 160 224Q262 215 257 114Q169 40 61 131"
            fill={url("skin")}
          />
          {both.map((side) => (
            <g key={String(side)} transform={mirror(side)}>
              <ellipse
                cx="96"
                cy="182"
                rx="28"
                ry="14"
                fill={url("blush")}
                stroke="none"
              />
              <path
                d="M85 180l-3 5m10-6-3 6m10-5-3 4"
                stroke="#ed92a0"
                strokeWidth="1.7"
              />
              <path
                d="M96 132Q111 122 131 132"
                fill="none"
                stroke="#965d79"
                strokeWidth="3"
              />
              {sleep || happy ? (
                <path
                  d={
                    sleep
                      ? "M95 157Q114 172 136 157"
                      : "M94 163Q112 138 136 163"
                  }
                  fill="none"
                  stroke="#362042"
                  strokeWidth="6"
                />
              ) : (
                <g className="eye">
                  <path
                    d="M91 155Q103 130 130 147L137 172Q103 186 94 169"
                    fill="#fff"
                    stroke="none"
                  />
                  <g
                    className="iris"
                    style={{
                      transform: side
                        ? "translate(calc(-1 * var(--lookX,0px)),var(--lookY,0px))"
                        : "translate(var(--lookX,0px),var(--lookY,0px))",
                    }}
                  >
                    <ellipse
                      cx="115"
                      cy="159"
                      rx="16"
                      ry="21"
                      fill={url("eye")}
                      stroke="#493362"
                      strokeWidth="2"
                    />
                    <ellipse
                      cx="115"
                      cy="155"
                      rx="8"
                      ry="13"
                      fill="#351449"
                      stroke="none"
                    />
                    <circle
                      cx="108"
                      cy="149"
                      r="6"
                      fill="white"
                      stroke="none"
                    />
                    <circle
                      cx="122"
                      cy="169"
                      r="3.8"
                      fill="white"
                      stroke="none"
                    />
                    <path
                      d={star}
                      transform="translate(110 171) scale(.38)"
                      stroke="none"
                      fill="#fff6cf"
                    />
                  </g>
                  <path
                    d="M86 143L97 146Q119 130 136 152Q110 135 94 160L87 155L93 154Z"
                    fill="#302039"
                    stroke="#302039"
                  />
                </g>
              )}
            </g>
          ))}
          {action === "Speaking" ? (
            <ellipse
              cx="160"
              cy="193"
              rx={5 + mouth * 5}
              ry={1 + mouth * 8}
              fill="#9c466b"
              stroke="#723752"
              strokeWidth="2"
            />
          ) : action === "Reminder" || action === "Listening" ? (
            <ellipse cx="160" cy="192" rx="5" ry="6" fill="#b56677" />
          ) : happy ? (
            <path
              d="M148 190Q160 195 172 190Q160 217 148 190"
              fill="#e78096"
              strokeWidth="2"
            />
          ) : (
            <path
              d="M150 191Q157 197 161 191Q166 196 171 190"
              fill="none"
              stroke="#8d455c"
              strokeWidth="2.6"
            />
          )}

          {study && (
            <g stroke="#493458" fill="none" strokeWidth="3">
              <rect x="83" y="143" width="61" height="42" rx="16" />
              <rect x="176" y="143" width="61" height="42" rx="16" />
              <path d="M145 156Q160 148 176 156" />
            </g>
          )}
          <path
            d="M59 146C19 35 203 -20 257 79L263 155Q236 136 216 92Q220 120 238 132Q202 132 175 76Q188 119 157 148Q159 125 137 98Q128 126 91 139L103 119L68 166Z"
            fill={url("hair")}
          />
          <path
            d="M76 105Q129 28 219 76L198 69L209 81Q151 53 111 91L116 80Z"
            fill="#fffaff"
            opacity=".83"
            stroke="none"
          />
          <path
            d="M146 61Q166 82 158 117M135 71Q127 99 111 112M201 70L213 102"
            fill="none"
            stroke="#b29cca"
            strokeWidth="2.4"
          />
          {both.map((side) => (
            <g key={String(side)} transform={mirror(side)}>
              <path
                d="M77 95Q101 108 78 161Q66 192 97 221Q46 216 48 136Z"
                fill={url("hair")}
              />
              <path
                d="M69 140Q55 190 81 205"
                fill="none"
                stroke="#fff1ff"
                strokeWidth="3"
              />
              <path
                className="ear"
                d="M59 89Q43 28 57 17Q104 26 121 62L88 91Z"
                fill={url("metal")}
              />
              <path
                d="M65 35L73 72L104 60Q93 43 65 35"
                fill="#c08cee"
                stroke="#fbceff"
                strokeWidth="2"
              />
              <rect
                x="34"
                y="122"
                rx="15"
                width="36"
                height="60"
                fill={url("metal")}
                transform="rotate(-9 52 152)"
              />
              <circle
                cx="49"
                cy="153"
                r="16"
                fill="#44355f"
                stroke="#b578ff"
                strokeWidth="3"
              />
              <path
                d="M41 154L41 146L47 150L52 150L57 146L57 154Q57 161 49 161Q41 161 41 154"
                stroke="#efc7ff"
                strokeWidth="2"
                fill="none"
              />
            </g>
          ))}
          <path
            d="M50 122C53 5 264 5 270 122"
            fill="none"
            stroke="#2a213d"
            strokeWidth="12"
          />
          <path
            d="M50 119C55 6 265 6 270 119"
            fill="none"
            stroke="#afa4d3"
            strokeWidth="3"
          />
          <path
            d="M73 104L101 119M80 124L96 98"
            stroke="#473659"
            strokeWidth="5"
          />
          <path
            d={star}
            transform="translate(88 111) rotate(20)"
            fill="#ffefac"
            stroke="#b47e52"
            strokeWidth="1.5"
          />
          {action === "Listening" && (
            <>
              <path d="M51 164Q51 218 138 206" fill="none" strokeWidth="5" />
              <rect
                x="122"
                y="199"
                width="21"
                height="13"
                rx="6"
                fill="#fa90bf"
              />
            </>
          )}
        </g>
        {action === "Reading" && (
          <g className="book">
            <path
              d="M160 267Q122 245 85 253L90 313L159 325L231 310L234 253Q195 243 160 267"
              fill="#694e94"
            />
            <path
              d="M92 257Q120 246 160 270Q191 247 226 255"
              fill="none"
              stroke="#ffebdb"
              strokeWidth="6"
            />
            <path d="M160 270V320" fill="none" />
            <path d={star} transform="translate(190 285)" fill="#fcd79d" />
          </g>
        )}
        {action === "Focusing" && (
          <g>
            <path
              d="M102 323L91 257Q90 250 99 250H222Q230 250 229 257L217 323Z"
              fill={url("metal")}
            />
            <rect x="90" y="320" width="141" height="9" rx="4" fill="#9583c1" />
            <path
              d={star}
              transform="translate(160 287)"
              fill="#f0b3fb"
              stroke="none"
            />
          </g>
        )}
        {action === "Eating" && (
          <g className="cookie">
            <circle cx="161" cy="240" r="30" fill="#ffce90" />
            {[
              [148, 238],
              [168, 222],
              [174, 244],
              [159, 255],
            ].map(([x, y]) => (
              <circle key={x} cx={x} cy={y} r="5" fill="#783d58" />
            ))}
          </g>
        )}
        {(sleep || action === "Sitting") && (
          <g>
            <path
              d="M57 324 Q76 304 106 326 Q149 346 218 326 Q274 318 268 357 Q257 389 153 382 Q45 387 57 324"
              fill="#9a7ad9"
            />
            <path d="M60 337 Q130 369 267 344" fill="none" stroke="#dbcaff" />
            {sleep && (
              <g>
                <path
                  d="M50 347 Q46 240 109 249 Q165 273 225 245 Q271 246 275 350 Q167 390 50 347"
                  fill="#b698ee"
                />
                {[93, 165, 225].map((x, i) => (
                  <path
                    key={x}
                    d={star}
                    transform={
                      "translate(" + x + " " + (i === 1 ? 329 : 290) + ")"
                    }
                    fill="#ffe8bf"
                    stroke="none"
                  />
                ))}
              </g>
            )}
          </g>
        )}
        {action === "Reminder" && (
          <g className="ping">
            <circle cx="271" cy="59" r="25" fill="#ffc0dd" />
            <path d="M271 46L271 61M271 70v1" strokeWidth="6" />
          </g>
        )}
        {action === "Thinking" && (
          <g className="ping" fill="#ffedfc">
            <circle cx="268" cy="91" r="5" />
            <circle cx="281" cy="70" r="9" />
            <circle cx="286" cy="41" r="13" />
          </g>
        )}
        {sleep && (
          <path
            className="ping"
            d="M263 57h15l-15 14h15m3-48h21l-21 20h21"
            stroke="#ffeaff"
            strokeWidth="6"
            fill="none"
          />
        )}
      </g>
    </svg>
  );
}

export function Studio() {
  const pose = useDirector();
  const [style, pick] = useState(
    readStyle(),
  );
  const [look, dress] = useState<Look>(
    (localStorage.getItem("miori-look") as Look) || "Daily",
  );
  const [moving, animate] = useState(
    localStorage.getItem("miori-motion") !== "off",
  );
  const [mode, preview] = useState<Mode>("Idle");
  function update(key: string, value: string) {
    localStorage.setItem("miori-" + key, value);
    window.dispatchEvent(new Event("miori-motion"));
  }
  return (
    <section className="studio card">
      <header>
        <h2>Character Studio</h2>
        <button
          className="chip"
          onClick={() => {
            update("motion", moving ? "off" : "on");
            animate(!moving);
          }}
        >
          {moving ? "Pause motion" : "Enable motion"}
        </button>
      </header>
      <div className="stage">
        {style === "Full body" ? (
          <Full
            mode={mode === "Idle" ? pose.mode : mode}
            moving={moving}
            mouth={mode === "Speaking" ? 1 : pose.mouth}
          />
        ) : style === "Layered" ? (
          <Layered
            mode={mode === "Idle" ? pose.mode : mode}
            moving={moving}
            mouth={mode === "Speaking" ? 1 : pose.mouth}
          />
        ) : style === "Rig" ? (
          <Rig
            mode={mode === "Idle" ? pose.mode : mode}
            mouth={mode === "Speaking" ? 0.95 : pose.mouth}
            moving={moving}
          />
        ) : style === "Chibi" ? (
          <Chibi
            mode={mode === "Idle" ? pose.mode : mode}
            look={look}
            moving={moving}
            mouth={pose.mouth}
          />
        ) : (
          <img src="/miori.png" alt="Miori portrait" />
        )}
      </div>
      <div className="line">
        {__MIORI_STYLES__.map((k) => (
          <button
            key={k}
            className={style === k ? "primary" : "chip"}
            onClick={() => {
              pick(k);
              update("style", k);
            }}
          >
            {k}
          </button>
        ))}
      </div>
      {style !== "Portrait" && (
        <>
          {style === "Chibi" && (
            <>
              <small>Outfit</small>
              <div className="line">
                {looks.map((k) => (
                  <button
                    key={k}
                    className={look === k ? "primary" : "chip"}
                    onClick={() => {
                      dress(k);
                      update("look", k);
                    }}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </>
          )}
          <small>Preview an expression · the desktop follows activity</small>
          <div className="line">
            {(style === "Layered" || style === "Full body"
              ? ([
                  "Idle",
                  "Walking",
                  "Sitting",
                  "Resting",
                  "Speaking",
                ] as Mode[])
              : expressions
            ).map((k) => (
              <button
                key={k}
                className={mode === k ? "primary" : "chip"}
                onClick={() => preview(k)}
              >
                {k === "Idle" ? "Automatic" : k}
              </button>
            ))}
          </div>
        </>
      )}
      <small>Style and motion are saved on this device.</small>
    </section>
  );
}
export function CompanionFigure({ action }: { action?: Mode }) {
  const source = useDirector();
  const pose = { ...source, mode: action || source.mode };
  const style = readStyle();
  if (
    style === "Layered" &&
    ["Idle", "Walking", "Sitting", "Resting", "Speaking"].includes(pose.mode)
  )
    return <Layered {...pose} />;
  if (style === "Full body") return <Full {...pose} />;
  if (style === "Rig")
    return <Rig mode={pose.mode} moving={pose.moving} mouth={pose.mouth} />;
  if (style === "Portrait")
    return <img src="/miori.png" alt="Miori" draggable={false} />;
  return (
    <Chibi
      mode={pose.mode}
      look={(localStorage.getItem("miori-look") as Look) || "Daily"}
      mouth={pose.mouth}
      moving={localStorage.getItem("miori-motion") !== "off"}
    />
  );
}
