// mounts.ts — where the turrets sit on what carries them, in world units: x, y, z (toward its
// stern), which way is up. Written from public/fleet/fleet.json (the models' own mounts).
export const MOUNTS = {
  platform: [[0,1.16,14.96,1],[12.96,1.16,-7.48,1],[-12.96,1.16,-7.48,1]],
  frigate: [[0,10.98,-3.6,1],[0,11.16,29.52,1],[4.5,11.16,14.4,1],[-4.5,11.16,14.4,1],[5.4,-11.16,3.6,-1],[-5.4,-11.16,3.6,-1],[0,-11.16,14.4,-1],[0,10.44,70.56,1]],
  gunship: [[8.6,6.62,2.2,1],[-8.6,6.62,2.2,1],[8.6,-6.12,3.4,-1],[-8.6,-6.12,3.4,-1]],
};
/** The second boss, the same way: what can be shot off it (hunter.js). under: the plates a weak point lies behind. */
export const HUNTER = {
  plates: [[-4.3, 3.1, -32.8], [4.3, 3.1, -32.8], [-3.9, -4.0, -30.8], [3.9, -4.0, -30.8], [-5.9, 10.8, -18.4], [5.9, 10.8, -18.4], [-12.3, -0.2, -12.6], [12.3, -0.2, -12.6]].map((at) => ({ at })),
  nodes: [{ at: [-5.3, 0.1, -25.5], under: [0, 2] }, { at: [5.3, 0.1, -25.5], under: [1, 3] }, { at: [-9.7, 7.8, -13.9], under: [4, 6] }, { at: [9.7, 7.8, -13.9], under: [5, 7] }],
  pods: [[-25.2, 15.2, 0], [-38.2, 0.4, 0], [-24, -14.4, 0], [25.2, 15.2, 0], [38.2, 0.4, 0], [24, -14.4, 0]].map((at) => ({ at })),
  spine: { at: [0, 0, 1.3] }, half: [42.5, 26.6, 41],
};
