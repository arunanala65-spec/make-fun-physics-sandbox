// TumbleWorks constants: world size, physics tuning, materials and palette.
// One clear job: every number the rest of the game shares lives here.

export const WORLD_W = 1280;
export const WORLD_H = 800;
export const GROUND_Y = 724;
export const STEP = 1 / 60;
export const SUBSTEPS = 2;
export const SOLVER_ITERATIONS = 12;
export const BASE_GRAVITY = 980; // px/s^2, downward (+y)
export const MAX_BODIES = 220;
export const SLEEP_SPEED = 9;
export const SLEEP_FRAMES = 30;
export const RESTITUTION_CUTOFF = 60; // below this impact speed, no bounce

// Materials: density drives mass (weight you can feel), friction grips,
// restitution bounces. Colours are the base fill; render.js adds texture.
export const MATERIALS = {
  wood:   { label: 'Wood',   density: 0.0016, friction: 0.55, restitution: 0.12, fill: '#c98d4b', edge: '#8a5a28', breakable: true },
  steel:  { label: 'Steel',  density: 0.0045, friction: 0.35, restitution: 0.05, fill: '#8fa3b8', edge: '#4d5f73', breakable: false },
  rubber: { label: 'Rubber', density: 0.0011, friction: 0.85, restitution: 0.82, fill: '#e2543e', edge: '#8f2f20', breakable: false },
  ice:    { label: 'Ice',    density: 0.0009, friction: 0.04, restitution: 0.25, fill: '#bfe6f5', edge: '#6fb3cc', breakable: true },
  gold:   { label: 'Gold',   density: 0.0030, friction: 0.45, restitution: 0.10, fill: '#ffd34d', edge: '#a87e14', breakable: false },
  stone:  { label: 'Stone',  density: 0.0032, friction: 0.70, restitution: 0.02, fill: '#7d8894', edge: '#4a545e', breakable: false },
};

export const PALETTE = {
  skyTop: '#22344a',
  skyBottom: '#3d5a78',
  grid: 'rgba(160,200,240,0.10)',
  ground: '#2e3d2b',
  groundTop: '#4a6b3f',
  wall: '#33465c',
  rope: '#d8c690',
  spring: '#c7d6e6',
  weld: '#ffb02e',
  ghost: 'rgba(255,176,46,0.55)',
  goal: '#4fd1a5',
  text: '#f4f1e8',
};

// Spawnable part catalogue: base sizes at 1.0x, before the size slider scales them.
export const PARTS = {
  crate:   { kind: 'box',    w: 44,  h: 44,  label: 'Crate' },
  plank:   { kind: 'box',    w: 150, h: 16,  label: 'Plank' },
  ball:    { kind: 'circle', r: 22,          label: 'Ball' },
  wheel:   { kind: 'circle', r: 20,          label: 'Wheel', wheel: true },
  tnt:     { kind: 'box',    w: 40,  h: 52,  label: 'TNT barrel', tnt: true },
  balloon: { kind: 'circle', r: 26,          label: 'Balloon', balloon: true },
  ramp:    { kind: 'box',    w: 170, h: 18,  label: 'Ramp', angle: -0.42 },
};

export const CHALLENGES = {
  topple: {
    title: 'TOPPLE THE TOWER',
    text: 'Knock the golden crate off the tower and onto the ground. Blast, ram or undermine it!',
    bonus: 1500,
  },
  bridge: {
    title: 'BRIDGE THE GAP',
    text: 'Build a bridge of planks and ropes so the ball rolls into the green goal zone.',
    bonus: 1500,
  },
  launch: {
    title: 'LAUNCH TO THE HOOP',
    text: 'Fire the catapult (click its arm, or press F) and fly the ball through the glowing hoop.',
    bonus: 1500,
  },
  demolition: {
    title: 'DEMOLITION DERBY',
    text: 'Wreck the castle and the tower until demolition hits 90%. TNT is your friend!',
    bonus: 1500,
  },
};
