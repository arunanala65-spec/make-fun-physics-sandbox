// TumbleWorks preset constructions: the one-click builds behind the
// bottom-bar buttons. Each builder takes the world and assembles real
// bodies and joints with the game's own factories; World delegates its
// preset methods here so world.js stays focused on simulation state.

import { GROUND_Y } from './config.js';
import { createBody, createJoint } from './physics.js';

export function buildTower(world, cx = 640) {
  world.pushUndo();
  const rows = 7;
  for (let row = 0; row < rows; row++) {
    const y = GROUND_Y - 23 - row * 45;
    for (const dx of [-45, 0, 45]) {
      const crate = world.addBody(createBody({ kind: 'box', x: cx + dx, y, w: 44, h: 44, material: 'wood', part: 'crate' }));
      if (crate) crate.sleeping = true; // presets start asleep: frozen until disturbed
    }
  }
  const top = createBody({ kind: 'box', x: cx, y: GROUND_Y - 23 - rows * 45, w: 44, h: 44, material: 'gold', part: 'crate', golden: true });
  world.addBody(top);
  top.sleeping = true;
  return top;
}

export function buildCastle(world, cx = 640) {
  world.pushUndo();
  // Two towers with a bridge plank and a flag ball on top.
  for (const towerX of [cx - 190, cx + 190]) {
    for (let row = 0; row < 5; row++) {
      const y = GROUND_Y - 23 - row * 46;
      const left = world.addBody(createBody({ kind: 'box', x: towerX - 24, y, w: 44, h: 44, material: 'stone', part: 'crate' }));
      const right = world.addBody(createBody({ kind: 'box', x: towerX + 24, y, w: 44, h: 44, material: 'stone', part: 'crate' }));
      if (left) left.sleeping = true;
      if (right) right.sleeping = true;
    }
  }
  const bridgeY = GROUND_Y - 23 - 5 * 46;
  const bridgePlank = world.addBody(createBody({ kind: 'box', x: cx, y: bridgeY, w: 430, h: 18, material: 'wood', part: 'plank' }));
  if (bridgePlank) bridgePlank.sleeping = true;
  for (let i = 0; i < 4; i++) {
    const crate = world.addBody(createBody({ kind: 'box', x: cx - 90 + i * 60, y: bridgeY - 32, w: 44, h: 44, material: 'wood', part: 'crate' }));
    if (crate) crate.sleeping = true;
  }
  const ball = world.addBody(createBody({ kind: 'circle', x: cx, y: bridgeY - 92, r: 24, material: 'rubber', part: 'ball' }));
  if (ball) ball.sleeping = true;
  // TNT tucked at the base, ready to bring it all down.
  const tnt = createBody({ kind: 'box', x: cx - 190, y: GROUND_Y - 27, w: 40, h: 52, material: 'wood', part: 'tnt', tnt: true });
  tnt.hp = 60;
  world.addBody(tnt);
  return tnt;
}

export function buildBridge(world) {
  world.pushUndo();
  const cliffY = GROUND_Y - 90;
  const cliffs = [];
  for (const side of [0, 1]) {
    const cx = side === 0 ? 180 : 1100;
    const cliff = createBody({ kind: 'box', x: cx, y: cliffY + 45, w: 330, h: 90, isStatic: true, material: 'stone', part: 'cliff' });
    cliff.sleeping = true;
    world.bodies.push(cliff);
    cliffs.push(cliff);
  }
  // A rope bridge of planks between the cliffs, roped to the cliffs
  // themselves. Plank centres step by exactly one plank width and the end
  // ropes tie to points one half-plank beyond the outer planks, so the
  // chain is nearly taut with only a gentle sag.
  let previous = cliffs[0];
  let previousAnchor = { x: 346, y: cliffY + 6 };
  const planks = [];
  for (let i = 0; i < 6; i++) {
    const x = 392 + i * 92;
    const plank = createBody({ kind: 'box', x, y: cliffY + 6, w: 92, h: 14, material: 'wood', part: 'plank' });
    world.addBody(plank);
    planks.push(plank);
    world.joints.push(createJoint('rope', previous, plank, { anchorA: previousAnchor, anchorB: { x: plank.x - 46, y: plank.y } }));
    previous = plank;
    previousAnchor = { x: plank.x + 46, y: plank.y };
  }
  world.joints.push(createJoint('rope', previous, cliffs[1], { anchorA: previousAnchor, anchorB: { x: 898, y: cliffY + 6 } }));
  const ball = createBody({ kind: 'circle', x: 150, y: cliffY - 30, r: 24, material: 'rubber', part: 'ball' });
  ball.vx = 150;
  world.addBody(ball);
  return { ball, planks };
}

export function buildCatapult(world, cx = 300) {
  world.pushUndo();
  const baseY = GROUND_Y - 12;
  // Static base: the catapult stays planted when the arm snaps forward.
  const base = createBody({ kind: 'box', x: cx, y: baseY, w: 190, h: 24, material: 'steel', part: 'plank', isStatic: true });
  base.sleeping = true;
  world.addBody(base);
  for (const dx of [-70, 70]) {
    const wheel = createBody({ kind: 'circle', x: cx + dx, y: GROUND_Y - 22, r: 22, material: 'steel', part: 'wheel', wheel: true });
    world.addBody(wheel);
    world.joints.push(createJoint('weld', base, wheel, { anchorA: { x: cx + dx, y: GROUND_Y - 22 }, anchorB: { x: cx + dx, y: GROUND_Y - 22 } }));
  }
  // The throwing arm on a hinge (a zero-length rope acts as a pin joint),
  // leaning back with the ball resting on its tip, ready to snap forward.
  const armAngle = -0.65;
  const arm = createBody({ kind: 'box', x: cx + 30, y: baseY - 70, w: 18, h: 190, angle: armAngle, material: 'steel', part: 'plank' });
  world.addBody(arm);
  world.joints.push(createJoint('rope', base, arm, { anchorA: { x: cx + 10, y: baseY - 10 }, anchorB: { x: cx + 10, y: baseY - 10 }, restLength: 2 }));
  const stop = createBody({ kind: 'box', x: cx + 120, y: baseY - 30, w: 30, h: 60, isStatic: true, material: 'stone', part: 'cliff' });
  stop.sleeping = true;
  world.bodies.push(stop);
  const tipX = arm.x + 95 * Math.sin(armAngle);
  const tipY = arm.y - 95 * Math.cos(armAngle);
  const ball = createBody({ kind: 'circle', x: tipX, y: tipY - 18, r: 20, material: 'rubber', part: 'ball' });
  world.addBody(ball);
  ball.sleeping = true; // stays cupped on the arm tip until fired
  world.catapultArm = arm;
  world.catapultLoaded = ball;
  return { arm, ball };
}

export function buildCar(world, cx = 420) {
  world.pushUndo();
  const chassisY = GROUND_Y - 66;
  const chassis = createBody({ kind: 'box', x: cx, y: chassisY, w: 210, h: 30, material: 'steel', part: 'plank' });
  world.addBody(chassis);
  const cabin = createBody({ kind: 'box', x: cx - 10, y: chassisY - 34, w: 96, h: 38, material: 'steel', part: 'crate' });
  world.addBody(cabin);
  world.joints.push(createJoint('weld', chassis, cabin, { anchorA: { x: cx - 10, y: chassisY - 15 }, anchorB: { x: cx - 10, y: chassisY - 15 } }));
  const wheels = [];
  for (const dx of [-72, 72]) {
    const wheel = createBody({ kind: 'circle', x: cx + dx, y: GROUND_Y - 24, r: 24, material: 'rubber', part: 'wheel', wheel: true });
    world.addBody(wheel);
    wheels.push(wheel);
    // Axle weld at the wheel centre: the wheel stays under the chassis
    // but still spins freely, so the motor can drive the car.
    world.joints.push(createJoint('weld', chassis, wheel, { anchorA: { x: cx + dx, y: GROUND_Y - 24 }, anchorB: { x: cx + dx, y: GROUND_Y - 24 } }));
  }
  const ramp = createBody({ kind: 'box', x: cx + 330, y: GROUND_Y - 52, w: 260, h: 18, angle: -0.38, isStatic: true, material: 'stone', part: 'ramp' });
  ramp.sleeping = true;
  world.bodies.push(ramp);
  for (const wheel of wheels) wheel.motor = 1;
  return { chassis, wheels };
}

export function buildDominoes(world, cx = 340) {
  world.pushUndo();
  for (let i = 0; i < 12; i++) {
    world.addBody(createBody({ kind: 'box', x: cx + i * 52, y: GROUND_Y - 42, w: 16, h: 84, material: i % 3 === 0 ? 'ice' : 'wood', part: 'plank' }));
  }
  const ball = createBody({ kind: 'circle', x: cx - 90, y: GROUND_Y - 120, r: 20, material: 'rubber', part: 'ball' });
  ball.vx = 260;
  world.addBody(ball);
  return ball;
}

