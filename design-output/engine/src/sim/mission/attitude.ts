// attitude.ts — how the ship lies while you fly it, where its guns point, and what moves it. One rule for the
// simulation, the ship on the screen, the muzzle flashes and the thrusters, so that they agree:
//   · the barrels go to the target at once, as far as their joints let them
//   · the nose is heavy: it turns after them until the barrels are straight again. A quick small movement is over before
//     it has begun to; when the barrels run out of joint it hurries
//   · a shot leaves along the barrel. It never goes where the barrel does not point
//   · nothing jumps: turning and rolling speed up and slow down, and that acceleration is what the thrusters show
type V = [number, number, number];
export interface Attitude { yaw: number; pitch: number; roll: number } // yaw to the left, pitch up, roll to the left

/** How far the guns' joints turn, each way (radians). */
export const JOINT = 0.17;
/** Where a gun's joint sits, in the ship's own frame (Draft C at flight size): right, up, ahead. The other three are its mirror
 *  images. They slide in their bays: at the front to shoot ahead, at the back, turned round, to shoot over the tail (told as you
 *  see it when you look back: right, up, ahead, which is the ship's stern). LONG: from there to the muzzle.
 *  Measured in the exported model (cad-workbench, draftc.js: gunPos, gunRun, barrelLen). */
export const AHEAD: V = [0.56, 0.245, -0.277], ASTERN: V = [0.56, 0.245, 1.023], LONG = 1.054;
/** How far the joints turn over the tail (the model's poses backX, backY). */
export const JOINT_BACK = 1;

/** How the ship lies then, told the same way: how far its stern is to the left of where you look; and its roll, from behind. */
export const astern = (look: number, roll: number): Attitude => ({ yaw: Math.atan2(Math.sin(Math.PI - look), Math.cos(Math.PI - look)), pitch: 0, roll: -roll });

const clamp = (v: number, m: number) => Math.max(-m, Math.min(m, v));
const turn = (a: number, b: number, q: number): [number, number] => { const c = Math.cos(q), s = Math.sin(q); return [a * c - b * s, a * s + b * c]; };
/** From the ship's frame (x right, y up, −z ahead) to the world, and back. Order: roll, pitch, yaw. */
export function toWorld([x, y, z]: V, q: Attitude): V { [x, y] = turn(x, y, q.roll); [y, z] = turn(y, z, q.pitch); [z, x] = turn(z, x, q.yaw); return [x, y, z]; }
export function toShip([x, y, z]: V, q: Attitude): V { [z, x] = turn(z, x, -q.yaw); [y, z] = turn(y, z, -q.pitch); [x, y] = turn(x, y, -q.roll); return [x, y, z]; }

/** How the guns' joints stand to point along (x, y) per unit ahead: right and up, in radians, as far as they go. */
export function gunTurn(x: number, y: number, q: Attitude, far = JOINT): [number, number] { const [a, b, c] = toShip([x, y, -1], q); return [clamp(Math.atan2(a, -c), far), clamp(Math.atan2(b, Math.hypot(a, c)), far)]; }
/** Where the barrels then really point, per unit ahead: the shots go there. */
export function boresight(x: number, y: number, q: Attitude, far = JOINT): [number, number] {
  const [r, u] = gunTurn(x, y, q, far), d = toWorld([Math.sin(r) * Math.cos(u), Math.sin(u), -Math.cos(r) * Math.cos(u)], q);
  return [d[0] / -d[2], d[1] / -d[2]];
}

/** Where barrel g ends when it points at (x, y) per unit ahead, from the ship's middle: 0, 1 the upper pair (left, right), 2, 3 the lower. */
export function muzzle(g: number, x: number, y: number, q: Attitude, tail = false): V {
  const [r, u] = gunTurn(x, y, q, tail ? JOINT_BACK : JOINT), at = tail ? ASTERN : AHEAD;
  return toWorld([(g % 2 ? at[0] : -at[0]) + Math.sin(r) * Math.cos(u) * LONG, (g < 2 ? at[1] : -at[1]) + Math.sin(u) * LONG, -at[2] - Math.cos(r) * Math.cos(u) * LONG], q);
}

/** One step of something heavy that turns to where it should be and stops there without swinging over. w: how quick it is. */
export function heavy(q: number, rate: number, to: number, w: number, dt: number): [number, number] {
  const r = (rate + w * w * (to - q) * dt) / (1 + 2 * w * dt + w * w * dt * dt); // (stable at any step)
  return [q + r * dt, r];
}
/** How far round a barrel roll is after the share t of its time: it speeds up, then slows down. */
export const turned = (t: number) => t * t * (3 - 2 * t);
/** A barrel roll drags the barrels round with it, a few degrees off their line, and lets them go as it ends: each round still
 *  flies straight along its barrel, but the stream winds itself into a corkscrew. Per unit ahead, right and up; t: how far
 *  the roll is (0…1), roll: how the ship lies. */
export const WRING = 0.15;
export const wring = (rolling: boolean, t: number, roll: number): [number, number] => { const k = rolling ? WRING * 4 * t * (1 - t) : 0; return [-Math.sin(roll) * k, Math.cos(roll) * k]; };
/** The ship's angular acceleration in its own frame, from that of its yaw, pitch and roll. */
export function spin(yaw: number, pitch: number, roll: number, q: Attitude): V { const [x, y, z] = toShip([pitch, yaw, 0], { yaw: 0, pitch: q.pitch, roll: q.roll }); return [x, y, z + roll]; }
