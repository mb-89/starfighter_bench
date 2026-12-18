// lockbox.ts — the lock box.
//
// The README's one-line promise for rockets is "acquire a lock (the box turns
// solid red), then fire", so this is the HUD's loudest element by design.
// While the lock-on system is still deciding, four amber brackets close in on
// the target with lock.progress. The instant it commits (lockAcquired) they
// slam shut into a solid red box with a LOCK tag, what it has caught and the
// range — the only filled red rectangle anywhere on the overlay. lockLost
// throws it open again.
//
// A locked target sits on the nose line, so the box and the gunsight share
// the same patch of screen. Two rules keep them apart: the box is never
// smaller than the gunsight's collar (it frames the sight instead of cutting
// through it), and everything it has to say rides its TOP edge — the sight
// keeps its rocket rack and its one line of text underneath.
import type { Enemy, GameEvent, World } from "../world.ts";
import type { FrameView } from "../loop.ts";
import type { Engine, ScreenPoint } from "../render/scene.ts";
import type { HudEnv, Instrument, Slots } from "./layout.ts";
import { h, attrWriter, numberWriter, opacityWriter, placeWriter, shownWriter, sizeWriter, textWriter } from "./dom.ts";
import { NEVER, easeBack, easeOut, lerp, phase, within } from "./motion.ts";

const SNAP = 0.2; // seconds the slam takes
const RELEASE = 0.26; // seconds the box takes to fall open
const MIN_SIDE = 5.8; // layout units: just clear of the gunsight collar (reticle.ts draws it 4.8 across)
const MAX_SIDE = 26;
const FIT = 2.7; // box side, in projected target radii

export function createLockBox(slots: Slots, env: HudEnv): Instrument {
  const root = slots.world.appendChild(h("div", "fi-lock"));
  const setShown = shownWriter(root, false);
  const setState = attrWriter(root, "data-state");
  const place = placeWriter(root);
  const fade = opacityWriter(root);

  const box = root.appendChild(h("div", "fi-lock-box"));
  for (let i = 0; i < 4; i++) box.appendChild(h("i"));
  const sizeBox = sizeWriter(box);

  const snap = root.appendChild(h("div", "fi-lock-snap"));
  const showSnap = shownWriter(snap, false);
  const sizeSnap = sizeWriter(snap);
  const fadeSnap = opacityWriter(snap);

  // the head rides the top edge: what it caught · LOCK · how far
  const headAnchor = root.appendChild(h("div", "fi-lock-anchor"));
  const head = headAnchor.appendChild(h("div", "fi-lock-head"));
  const setKind = textWriter(head.appendChild(h("span", "fi-lock-kind")));
  head.appendChild(h("span", "fi-lock-tag", "LOCK"));
  const setRange = numberWriter(head.appendChild(h("span", "fi-lock-range")), (n) => n + " m");
  const placeHead = placeWriter(headAnchor);
  const showHead = shownWriter(headAnchor, false);

  const centre: ScreenPoint = { x: 0, y: 0, visible: false };
  const rim: ScreenPoint = { x: 0, y: 0, visible: false };
  let lockedAt = NEVER, lostAt = NEVER;
  let lastX = 0, lastY = 0, lastSide = 0, tracking = false;
  let named = "";

  const find = (w: World): Enemy | null => {
    const id = w.lock.targetId;
    if (id === null) return null;
    for (const e of w.enemies) if (e.id === id) return e.alive ? e : null;
    return null;
  };

  return {
    name: "lock box",

    event(ev: GameEvent, w: World) {
      if (ev.kind === "lockAcquired") lockedAt = w.time;
      else if (ev.kind === "lockLost" && tracking) lostAt = w.time;
    },

    reset() {
      lockedAt = lostAt = NEVER;
      tracking = false;
    },

    frame(view: FrameView, engine: Engine | null) {
      if (!env.flying) return;
      const { w } = view;
      const now = view.simTime;
      const e = engine ? find(w) : null;

      if (e && engine) {
        const a = view.alpha;
        const x = lerp(e.prev.x, e.pos.x, a), y = lerp(e.prev.y, e.pos.y, a), z = lerp(e.prev.z, e.pos.z, a);
        engine.project(x, y, z, centre);
        engine.project(x + e.radius, y, z, rim);
        tracking = centre.visible;
        if (tracking) {
          const fitted = Math.hypot(rim.x - centre.x, rim.y - centre.y) * FIT;
          const base = Math.min(env.u * MAX_SIDE, Math.max(env.u * MIN_SIDE, fitted));
          const locked = w.lock.locked;
          let side = base;
          let pop = 1;
          if (locked) {
            // the slam: in from wide, a hair past its mark, then home
            const t = phase(now, lockedAt, SNAP);
            if (t < 1 && !env.calm) {
              side = base * lerp(1.6, 1, easeBack(t));
              pop = 1 + 0.35 * (1 - easeOut(t));
            }
            showSnap(t < 1);
            if (t < 1) { sizeSnap(base * (1 + 1.1 * (1 - easeOut(t)))); fadeSnap(1 - t); }
          } else {
            side = base * (1 + 1.1 * (1 - easeOut(w.lock.progress)));
            showSnap(false);
          }
          setShown(true);
          setState(locked ? "locked" : "seek");
          fade(1);
          place(centre.x, centre.y);
          sizeBox(side);
          showHead(locked);
          if (locked) {
            placeHead(0, -side / 2 - env.u * 0.55, pop);
            if (e.kind !== named) { named = e.kind; setKind(named.toUpperCase()); }
            setRange(z);
          }
          lastX = centre.x; lastY = centre.y; lastSide = base;
          return;
        }
      }
      tracking = false;

      // let go: the brackets fall open where the target last was, and fade
      if (within(now, lostAt, RELEASE)) {
        const t = phase(now, lostAt, RELEASE);
        setShown(true);
        setState("lost");
        showSnap(false); showHead(false);
        place(lastX, lastY);
        sizeBox(lastSide * (1 + 0.7 * easeOut(t)));
        fade(1 - t);
      } else {
        setShown(false);
      }
    },

    dispose() {
      root.remove();
    },
  };
}
