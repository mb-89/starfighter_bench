// tuning.ts — every feel number. Flight values are the seed's, unchanged.

export const SIM_HZ = 120;
export const DT = 1 / SIM_HZ;

export const T = {
  // forward motion (the rig advances; the world scrolls toward you)
  cruiseSpeed: 60,
  boostSpeed: 110,
  brakeSpeed: 32,
  throttleAccel: 140,

  // lateral flight inside a box
  lateralAccel: 190,
  lateralMaxSpeed: 46,
  lateralDamping: 6.0,
  boxHalfWidth: 24,
  boxHalfHeight: 14,
  edgeSoftness: 0.12,

  // bank, pitch, barrel roll
  bankMaxRoll: 0.85,
  bankResponse: 7.0,
  pitchFromInput: 0.32,
  rollDuration: 0.42,
  rollCooldown: 0.15,

  // chase camera (now simulated, so stepping back shows the same frame)
  camDistance: 15,
  camHeight: 4.2,
  camLerp: 8.0,
  camLateralLead: 0.35,
  fovBase: 68,
  fovBoostKick: 12,
  fovResponse: 5.0,

  // scene lengths, in ticks (the warp timelines in systems/warp use these)
  warpOutTicks: 420, // 3.5 s
  warpInTicks: 384, // 3.2 s
};
