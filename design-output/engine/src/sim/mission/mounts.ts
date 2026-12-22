// mounts.ts — where the turrets sit on what carries them, in world units: x, y, z (toward its
// stern), which way is up. Written from public/fleet/fleet.json (the models' own mounts).
export const MOUNTS = {
  platform: [[0,1.16,14.96,1],[12.96,1.16,-7.48,1],[-12.96,1.16,-7.48,1]],
  frigate: [[0,10.98,-3.6,1],[0,11.16,29.52,1],[4.5,11.16,14.4,1],[-4.5,11.16,14.4,1],[5.4,-11.16,3.6,-1],[-5.4,-11.16,3.6,-1],[0,-11.16,14.4,-1],[0,10.44,70.56,1]],
  gunship: [[8.6,6.62,2.2,1],[-8.6,6.62,2.2,1],[8.6,-6.12,3.4,-1],[-8.6,-6.12,3.4,-1]],
};
/** The second boss, the same way: what can be shot off it (hunter.js). under: the plates a weak point lies behind. */
export const HUNTER = {
  plates: [[-9,7,-40],[9,7,-40],[-9,-7,-40],[9,-7,-40],[-7,13,-22],[7,13,-22],[-20,0,-22],[20,0,-22]].map((at) => ({ at })),
  nodes: [{ at: [-9, 5, -30], under: [0, 4] }, { at: [9, 5, -30], under: [1, 5] }, { at: [-11, -5, -28], under: [2, 6] }, { at: [11, -5, -28], under: [3, 7] }],
  spine: { at: [0, 0, 0] }, half: [42, 25, 35],
  pods: [[-38, 16, -8], [-40, 0, -8], [-36, -16, -8], [38, 16, -8], [40, 0, -8], [36, -16, -8]].map((at) => ({ at })),
};
