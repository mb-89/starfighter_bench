// ─────────────────────────────────────────────────────────────────────────────
// stage.ts — what a bench scene is made of.
//
// A Scene is a short play for the audio rig: a world, somebody (or nobody) at
// the stick, a director who may pose the world or turn a dial before each frame,
// and the rules the result is held against. bench.ts performs scenes; the files
// beside it (weapons.ts, score.ts, rules.ts) write them. This file is the
// vocabulary they share, and the few tools every scene reaches for.
//
// Not part of the game: only the bench loads it.
// ─────────────────────────────────────────────────────────────────────────────
import type { FrameView } from "../../loop.ts";
import type { Tuning } from "../../tuning.ts";
import type { Input } from "../../input.ts";
import type { Enemy, EnemyKind, GameEvent, GameEventKind, World } from "../../world.ts";
import type { Bank } from "../bank.ts";
import type { SessionStats } from "../session.ts";
import type { Take, Verdict } from "./scope.ts";

/**
 * The simulation, HANDED IN by the checker (loop.ts's `dev` entry points and the
 * tuning file). A perceptual module may not import loop.ts's values, and the
 * bench keeps to that.
 */
export interface Sim {
  tuning: Tuning;
  hz: number;
  step(w: World, input: Input, dt: number, T: Tuning): void;
  beginSortie(w: World, T: Tuning, seed?: number): void;
  botInput(w: World, T: Tuning, memory: Record<string, number>): Input;
  spawnBoss(w: World, T: Tuning): void;
  spawnEnemy(w: World, kind: EnemyKind, x: number, y: number, z: number, T: Tuning): Enemy;
}

/** What a scene's director may touch while a frame is being set up. */
export interface Stage {
  readonly w: World;
  /** The frame about to be presented: time control, settings, epoch and autopilot are the director's to change. */
  readonly view: FrameView;
  /** This frame's events. Push to hand the session something the sim did not say. */
  readonly events: GameEvent[];
  /** Set false for a frame nobody hears (a fast-forward warm-up). True again next frame. */
  heard: boolean;
  /** Plant a flag at the current moment. */
  mark(label: string): void;
  /** The session's own account of itself (voices, the score's mood). */
  stats(): SessionStats;
  /** What the voices have asked the bank for so far, by sound. */
  readonly played: Readonly<Record<string, number>>;
}

/** Who flies: a function of the world and the seconds into the take, the autopilot, or nobody (the world is only posed). */
export type Pilot = ((w: World, t: number) => Partial<Input>) | "bot" | null;

export interface Scene {
  name: string;
  group: string;
  about: string;
  seconds: number;
  w: World;
  T: Tuning;
  music: boolean;
  pilot: Pilot;
  /** Frames a second the display presents in this scene (60 unless it says otherwise). */
  fps?: number;
  /** Before each frame's sim steps: pose the world, turn a dial, push an event. `t` is seconds into the take. */
  direct?(t: number, stage: Stage): void;
  /** After each frame has been presented. */
  settle?(t: number, stage: Stage): void;
  /** Events worth a flag on the picture, and what to call them. */
  flags?: Partial<Record<GameEventKind, string | ((ev: GameEvent) => string)>>;
  /** True when the rules say the whole take must be silence. */
  silent?: boolean;
  /** Hold the finished take against the scene's own rules. */
  judge?(take: Take): Verdict[];
}

export interface Result {
  takes: Take[];
  notes: string[]; // lines for the report
  verdicts: Verdict[]; // findings that belong to no single take
}

export interface Job {
  name: string;
  group: string;
  run(): Promise<Result>;
}

/** What the scene files build on. */
export interface Bench {
  readonly sim: Sim;
  readonly bank: Bank;
  /** An empty range: a sortie with the director held still, the ship at cruise, nothing in the event log. */
  range(over?: Partial<Tuning>): { w: World; T: Tuning };
  /** Render one scene. */
  perform(scene: Scene): Promise<Take>;
  /** How loud the voices of the game measured, each alone (scope.ts: loudness), by name: how the mix is compared across scenes. */
  readonly levels: Record<string, number>;
}

export const verdict = (rule: string, ok: boolean, detail: string): Verdict => ({ rule, ok, detail });

/** A job that performs one scene. */
export function sceneJob(bench: Bench, scene: () => Scene): Job {
  const { name, group } = scene();
  return { name, group, run: async () => ({ takes: [await bench.perform(scene())], notes: [], verdicts: [] }) };
}

/** True exactly once: on the first call at or after `at`. For edge inputs and one-off stage directions. */
export function once(at: number): (t: number) => boolean {
  let done = false;
  return (t) => (!done && t >= at ? (done = true) : false);
}

/** The time of the nth flag with this label (NaN when it never happened). */
export function flagged(take: Take, label: string, nth = 0): number {
  const found = take.marks.filter((m) => m.label === label)[nth];
  return found ? found.at : Number.NaN;
}

/** A stretch of a take as a take of its own (flags moved along with it). */
export function excerpt(take: Take, from: number, to: number, name: string, about: string): Take {
  const a = Math.round(from * take.rate), b = Math.min(take.left.length, Math.round(to * take.rate));
  return {
    ...take, name, about,
    left: take.left.subarray(a, b), right: take.right.subarray(a, b),
    marks: take.marks.filter((m) => m.at >= from && m.at < to).map((m) => ({ at: m.at - from, label: m.label })),
    verdicts: [],
  };
}
