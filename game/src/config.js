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
  fan:     { kind: 'box',    w: 56,  h: 56,  label: 'Fan', fan: true },
  magnet:  { kind: 'box',    w: 52,  h: 38,  label: 'Magnet', magnet: true },
  gear:    { kind: 'circle', r: 30,          label: 'Gear', gear: true },
  sensor:  { kind: 'circle', r: 34,          label: 'Sensor', sensor: true },
  portal:  { kind: 'circle', r: 38,          label: 'Portal', portal: true },
  trampoline: { kind: 'box', w: 130, h: 16,  label: 'Trampoline', trampoline: true },
  rocket:  { kind: 'box', w: 64, h: 26,      label: 'Rocket', rocket: true },
  well:    { kind: 'circle', r: 30,          label: 'Gravity Well', well: true },
};

export const CHALLENGES = {
  topple: {
    title: 'TOPPLE THE TOWER',
    text: 'Knock the golden crate off the tower and onto the ground. Blast, ram or undermine it!',
    bonus: 1500,
    unlock: 0,
  },
  bridge: {
    title: 'BRIDGE THE GAP',
    text: 'Build a bridge of planks and ropes so the ball rolls into the green goal zone.',
    bonus: 1500,
    unlock: 0,
  },
  launch: {
    title: 'LAUNCH TO THE HOOP',
    text: 'Fire the catapult (click its arm, or press F) and fly the ball through the glowing hoop.',
    bonus: 1500,
    unlock: 0,
  },
  demolition: {
    title: 'DEMOLITION DERBY',
    text: 'Wreck the castle and the tower until demolition hits 90%. TNT is your friend!',
    bonus: 1500,
    unlock: 0,
  },
  skyhigh: {
    title: 'SKY HIGH',
    text: 'Stack crates and planks until your tallest build reaches 10 metres — and it must STAND for 2 seconds. Weld or brace your tower!',
    bonus: 1500,
    unlock: 3,
  },
  lifter: {
    title: 'HEAVY LIFTER',
    text: 'Get the crate 5 metres off the ground. Balloons, ropes, springs or a crane — your call!',
    bonus: 1500,
    unlock: 6,
  },
  domino: {
    title: 'DOMINO RUN',
    text: 'Topple at least 9 of the 12 dominoes. One good nudge should chain the whole row!',
    bonus: 1500,
    unlock: 9,
  },
  bullseye: {
    title: 'BULLSEYE',
    text: 'Land a ball in the target zone on the right and let it settle there. Catapult, ramp or a good throw!',
    bonus: 1500,
    unlock: 12,
  },
  chain: {
    title: 'CHAIN REACTION',
    text: 'Light one end of the barrel line and let the fuse chain do the rest: 3 TNT explosions within 2 seconds!',
    bonus: 1500,
    unlock: 15,
  },
  splash: {
    title: 'SPLASHDOWN',
    text: 'The steel ball sinks! Build it a raft or balloon rig and float it on the flood water for a second.',
    bonus: 1500,
    unlock: 18,
  },
  total: {
    title: 'TOTAL DEMOLITION',
    text: 'Wreck everything until demolition hits 100%. Castle, tower, the lot — leave nothing standing!',
    bonus: 1500,
    unlock: 21,
  },
  world: {
    title: 'AROUND THE WORLD',
    text: 'Send a ball from the far left all the way to the far right. Catapult, car, gear conveyor — any ride counts!',
    bonus: 1500,
    unlock: 24,
  },
  pulley: {
    title: 'PULLEY POWER',
    text: 'Hoist the steel crate 3 metres up with a pulley. Heavy load one side, counterweight the other!',
    bonus: 1500,
    unlock: 27,
  },
  dive: {
    title: 'HIGH DIVE',
    text: 'The low platform is too slow! Build a tower or launch the ball so it hits the flood water faster than 600 px/s.',
    bonus: 1500,
    unlock: 30,
  },
  slider: {
    title: 'SLIDER GATE',
    text: 'Ride the crate 200 px along a slider rail. Rails glide, ropes swing — pick the right joint!',
    bonus: 1500,
    unlock: 33,
  },
  rescue: {
    title: 'FLOOD RESCUE',
    text: 'The steel crate is drowning! Lift it clear of the flood water with balloons, a crane or a pulley.',
    bonus: 1500,
    unlock: 36,
  },
  sweep: {
    title: 'SENSOR SWEEP',
    text: 'Trigger a sensor 3 times. Roll, drop or launch parts through the ring — each pass flips nearby gears!',
    bonus: 1500,
    unlock: 39,
  },
  haul: {
    title: 'HEAVY HAUL',
    text: 'Move the steel crate 200 px sideways by any machine you can build: conveyor, car, crane or brute force.',
    bonus: 1500,
    unlock: 42,
  },
  portalhop: {
    title: 'PORTAL HOP',
    text: 'Drop the ball into the orange portal and catch it flying out of the blue one. Portals keep your speed!',
    bonus: 1500,
    unlock: 45,
  },
  bounce: {
    title: 'BOUNCE HOUSE',
    text: 'Bounce the ball off the trampoline so high it nearly leaves the workshop. Drop it from a tower you build!',
    bonus: 1500,
    unlock: 48,
  },
  rocketride: {
    title: 'ROCKET RIDE',
    text: 'Weld the rocket to the crate and let it fly 300 px. Rockets never switch off — steer with more rockets!',
    bonus: 1500,
    unlock: 51,
  },
  horizon: {
    title: 'EVENT HORIZON',
    text: 'Feed the gravity well: pull 5 loose parts into its swirl. It attracts everything, even wood and ice!',
    bonus: 1500,
    unlock: 54,
  },
};
