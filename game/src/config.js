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
  wood:   { label: 'Wood',   density: 0.0016, friction: 0.55, restitution: 0.12, fill: '#eda24a', edge: '#5f3a10', breakable: true },
  steel:  { label: 'Steel',  density: 0.0045, friction: 0.35, restitution: 0.05, fill: '#c3d5ea', edge: '#2e3d52', breakable: false },
  rubber: { label: 'Rubber', density: 0.0011, friction: 0.85, restitution: 0.82, fill: '#ff4d3d', edge: '#6e1508', breakable: false },
  ice:    { label: 'Ice',    density: 0.0009, friction: 0.04, restitution: 0.25, fill: '#aee9ff', edge: '#2f7ea6', breakable: true },
  gold:   { label: 'Gold',   density: 0.0030, friction: 0.45, restitution: 0.10, fill: '#ffd700', edge: '#7a5800', breakable: false },
  stone:  { label: 'Stone',  density: 0.0032, friction: 0.70, restitution: 0.02, fill: '#9fb0c0', edge: '#333f4d', breakable: false },
};

export const PALETTE = {
  skyTop: '#2b2a6b',
  skyMid: '#ff7e5f',
  skyBottom: '#feb47b',
  grid: 'rgba(255,255,255,0.07)',
  ground: '#1f2a1e',
  groundTop: '#57cc5a',
  wall: '#33465c',
  rope: '#d8c690',
  spring: '#ffd34d',
  weld: '#ffb02e',
  ghost: 'rgba(255,255,255,0.5)',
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
  skyhigh: {
    title: 'SKY HIGH',
    text: 'Stack crates and planks until your tallest build reaches 10 metres. Wide base, gentle hands!',
    bonus: 1500,
  },
  lifter: {
    title: 'HEAVY LIFTER',
    text: 'Get the crate 5 metres off the ground. Balloons, ropes, springs or a crane — your call!',
    bonus: 1500,
  },
};
