// mounts.ts — where the turrets sit on what carries them, in world units: x, y, z (toward its
// stern), which way is up. Written from public/fleet/fleet.json (the models' own mounts).
export const MOUNTS = {
  platform: [[0,1.16,14.96,1],[12.96,1.16,-7.48,1],[-12.96,1.16,-7.48,1]],
  frigate: [[0,10.98,-3.6,1],[0,11.16,29.52,1],[4.5,11.16,14.4,1],[-4.5,11.16,14.4,1],[5.4,-11.16,3.6,-1],[-5.4,-11.16,3.6,-1],[0,-11.16,14.4,-1],[0,10.44,70.56,1]],
  gunship: [[8.6,6.62,2.2,1],[-8.6,6.62,2.2,1],[8.6,-6.12,3.4,-1],[-8.6,-6.12,3.4,-1]],
};
