import { useEffect, useState, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { native } from "./model";
import { CompanionFigure, useDirector, type Mode } from "./Chibi";
const choices = [
  "Stay",
  "Roam",
  "Sit",
  "Sleep",
  "Read",
  "Snack",
  "Stretch",
  "Wave",
  "Auto",
];
function usePet() {
  const read = () => localStorage.getItem("miori-pet") || "Stay";
  const [pet, change] = useState(read);
  useEffect(() => {
    const sync = () => change(read());
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);
  function set(v: string) {
    localStorage.setItem("miori-pet", v);
    change(v);
  }
  return { pet, set };
}
function Buttons({ pet, set }: { pet: string; set: (v: string) => void }) {
  return (
    <div className="line petChoices">
      {choices.map((c) => (
        <button
          className="chip"
          aria-pressed={c === pet}
          key={c}
          onClick={() => set(c)}
        >
          {c}
        </button>
      ))}
    </div>
  );
}
export function PetControls() {
  const state = usePet();
  return (
    <section className="studio">
      <strong>Desktop pet · {state.pet}</strong>
      <Buttons {...state} />
      <small>
        Show on desktop to play. Auto alternates walks, reading, snacks and
        naps. Hover to pause, drag to move, or right-click Miori for controls.
        Turn motion on to walk.
      </small>
    </section>
  );
}
const poses: Record<string, Mode> = {
  Roam: "Walking",
  Sit: "Sitting",
  Sleep: "Resting",
  Read: "Reading",
  Snack: "Eating",
  Stretch: "Stretching",
  Wave: "Waving",
};
const routine = [
  "Roam",
  "Sit",
  "Read",
  "Stretch",
  "Roam",
  "Snack",
  "Sleep",
  "Wave",
];
export function Pet() {
  const { pet, set } = usePet(),
    pose = useDirector();
  const [phase, next] = useState(0),
    [hover, over] = useState(false),
    [menu, open] = useState(false),
    direction = useRef(1);
  const [chatting, chat] = useState(false);
  const current = pet === "Auto" ? routine[phase] : pet;
  const busy =
    ["Listening", "Speaking", "Reminder", "Thinking"].includes(pose.mode) ||
    (pose.focus || 0) > Date.now();
  const mode = busy || menu ? undefined : poses[current];
  useEffect(() => {
    if (pet !== "Auto" || hover || busy || menu) return;
    const id = setTimeout(
      () => next((i) => (i + 1) % routine.length),
      current === "Sleep"
        ? 60000
        : current === "Stretch" || current === "Wave"
          ? 5000
          : 18000,
    );
    return () => clearTimeout(id);
  }, [phase, pet, hover, busy, menu, current]);
  useEffect(() => {
    if (
      !native ||
      !pose.moving ||
      mode !== "Walking" ||
      hover ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    let cancelled = false,
      id = 0;
    async function tick() {
      let delay = 40;
      if (!document.hidden) {
        try {
          direction.current = await invoke<number>("pet_step", {
            direction: direction.current,
          });
          if (!cancelled) chat(false);
        } catch {
          if (!cancelled) chat(true);
          delay = 1200;
        }
      } else delay = 1200;
      if (!cancelled) id = window.setTimeout(tick, delay);
    }
    void tick();
    return () => {
      cancelled = true;
      clearTimeout(id);
    };
  }, [pose.moving, mode, hover]);
  return (
    <div
      className={
        "petFrame " +
        (pose.moving ? "motion " : "") +
        (mode === "Walking" && (hover || chatting) ? "Standing" : mode || "")
      }
      onPointerEnter={() => over(true)}
      onPointerLeave={() => over(false)}
      onPointerDown={(e) => {
        if (e.button !== 0 || menu) e.stopPropagation();
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        open(!menu);
      }}
      onDoubleClick={(e) => {
        if (menu) e.stopPropagation();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") open(false);
      }}
    >
      <CompanionFigure
        action={mode === "Walking" && (hover || chatting) ? "Idle" : mode}
      />
      {menu && (
        <div className="petMenu">
          <Buttons
            pet={pet}
            set={(v) => {
              next(0);
              set(v);
              open(false);
            }}
          />
          <button onClick={() => open(false)}>Close</button>
        </div>
      )}
    </div>
  );
}
