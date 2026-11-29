// TumbleWorks screenshot scenes behind ?shot=cover|build|launch|goal.
// Each scene builds a real construction with the game's own factories, runs
// the real simulation forward a fixed number of steps, and freezes on a
// frame that shows the sandbox at its best: parts in motion, a structure
// mid-collapse, a vehicle mid-flight, the spawn toolbar and a goal result.

import { GROUND_Y, STEP } from './config.js';
import { createBody, createJoint } from './physics.js';

function run(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) world.step(STEP);
}

export function stageShot(name, world, ui) {
  world.reset();
  if (name === 'build') return stageBuild(world, ui);
  if (name === 'launch') return stageLaunch(world, ui);
  if (name === 'goal') return stageGoal(world, ui);
  return stageCover(world, ui);
}

/** Cover: a castle mid-collapse from a TNT blast, car charging its ramp, tower standing by. */
function stageCover(world, ui) {
  const tnt = world.presetCastle(820);
  // The cover car runs on visible coil-spring suspension: an engineered
  // machine mid-jump, not just loose parts.
  const car = world.presetCar(200);
  for (const wheel of car.wheels) {
    world.joints.push(createJoint('spring', car.chassis, wheel, { anchorA: { x: wheel.x, y: car.chassis.y + 15 }, anchorB: { x: wheel.x, y: wheel.y } }));
  }
  world.presetTower(1080);
  // A second barrel inside the castle so the first blast sets off a
  // chain reaction: a part combination a player can read at a glance.
  world.spawnPart('tnt', 700, GROUND_Y - 30, 'wood', 1, 0);
  run(world, 0.9); // car charges its ramp while the castle settles
  // Balloon lifting a crate on a rope, spawned late so it is still in
  // frame when the shutter freezes.
  const balloon = world.spawnPart('balloon', 350, 320, 'wood', 1, 0);
  const lifted = world.spawnPart('crate', 350, 430, 'wood', 1, 0);
  world.connect('rope', balloon, lifted, { x: balloon.x, y: balloon.y + 30 }, { x: lifted.x, y: lifted.y - 22 });
  world.explode(tnt.x, tnt.y, 250, 26, tnt);
  world.burst(tnt.x, tnt.y, 56, '#ffb35c', 460, 0.9, 300, 8);
  // Extra part dropped into the blast so the sky itself is in motion.
  world.spawnPart('ball', 980, 230, 'rubber', 1, 0);
  run(world, 0.3); // freeze as the chain reaction fires: two flashes, debris everywhere
  world.score = 2840;
  world.demolition = 37;
  world.stars.topple = 3;
  world.stars.bridge = 1;
  ui.setTool('crate');
  ui.setGoalCard('FREE PLAY', 'Castle + car + ramp: one blast away from chaos. Build anything, break everything. Stars earned: 4 of 18.');
  return { freeze: true, camera: { zoom: 1.45, cx: 700, cy: 530 } };
}

/** Build: a rope bridge under construction, ghost plank ready to place. */
function stageBuild(world, ui) {
  ui.startChallenge('bridge');
  // A finished rope bridge anchored at both cliffs, ball rolling across it,
  // and the next plank ghosted ready to place above the far end.
  const cliffs = world.bodies.filter((b) => b.part === 'cliff');
  let previous = cliffs[0];
  let previousAnchor = { x: 346, y: GROUND_Y - 84 };
  for (let i = 0; i < 6; i++) {
    const x = 392 + i * 92;
    const plank = createBody({ kind: 'box', x, y: GROUND_Y - 84, w: 92, h: 17, material: 'wood', part: 'plank' });
    world.addBody(plank);
    world.connect('rope', previous, plank, previousAnchor, { x: plank.x - 46, y: plank.y });
    previous = plank;
    previousAnchor = { x: plank.x + 46, y: plank.y };
  }
  world.connect('rope', previous, cliffs[1], previousAnchor, { x: 898, y: GROUND_Y - 84 });
  world.spawnPart('crate', 80, GROUND_Y - 150, 'wood', 1, 0);
  world.spawnPart('crate', 80, GROUND_Y - 196, 'steel', 1, 0);
  world.spawnPart('balloon', 1090, GROUND_Y - 210, 'wood', 1, 0);
  // The first bridge attempt, broken in the gorge below: this build was
  // tried, failed, and improved — the iteration is part of the scene.
  world.spawnPart('plank', 560, GROUND_Y - 12, 'wood', 1, 0.28);
  world.spawnPart('plank', 690, GROUND_Y - 10, 'wood', 1, -0.18);
  world.spawnPart('crate', 625, GROUND_Y - 24, 'wood', 1, 0.5);
  if (world.goalBall) world.goalBall.vx = 235;
  run(world, 2.0); // ball is out on the bridge, planks sagging under it
  world.score = 640;
  world.demolition = 8;
  world.stars.topple = 3;
  ui.setGoalCard('BRIDGE THE GAP — CHALLENGE 2 OF 6', 'First bridge snapped. Rebuilt stronger: roll the ball into the green goal zone. Stars: 3 of 18.');
  ui.setTool('plank');
  ui.setMaterial('wood');
  return { freeze: true, ghostAt: { x: 1040, y: GROUND_Y - 250 }, mouseAt: { x: 1040, y: GROUND_Y - 250 }, camera: { zoom: 1.5, cx: 790, cy: 600 } };
}

/** Launch: catapult fired, ball mid-flight with its trail arcing to the hoop. */
function stageLaunch(world, ui) {
  ui.startChallenge('launch');
  // A target stack under the hoop and a spare barrel by the catapult, so
  // the frame holds a built scene, not just a ball and a ring.
  world.spawnPart('crate', 1010, GROUND_Y - 23, 'wood', 1, 0);
  world.spawnPart('crate', 1010, GROUND_Y - 69, 'wood', 1, 0);
  world.spawnPart('crate', 1010, GROUND_Y - 115, 'steel', 1, 0);
  world.spawnPart('tnt', 540, GROUND_Y - 30, 'wood', 1, 0);
  // A working crane beside the catapult: stone pillar, steel arm, a
  // crate load on a rope and a counterweight. A second engineered
  // machine in the same frame, clear of the ball's arc.
  const pillar = createBody({ kind: 'box', x: 640, y: GROUND_Y - 132, w: 54, h: 264, isStatic: true, material: 'stone', part: 'plank' });
  pillar.sleeping = true;
  world.bodies.push(pillar);
  const arm = createBody({ kind: 'box', x: 640, y: GROUND_Y - 274, w: 240, h: 18, angle: 0.06, material: 'steel', part: 'plank' });
  world.addBody(arm);
  world.connect('weld', pillar, arm, { x: 640, y: GROUND_Y - 264 }, { x: 640, y: GROUND_Y - 264 });
  const armTip = (dx) => ({ x: arm.x + dx * Math.cos(arm.angle), y: arm.y + dx * Math.sin(arm.angle) });
  const counter = world.spawnPart('crate', 528, GROUND_Y - 190, 'steel', 1, 0);
  world.connect('rope', arm, counter, armTip(-112), { x: counter.x, y: counter.y - 22 });
  run(world, 0.6);
  // The load is caught mid-lift: swung out on its rope with dust still
  // hanging where it left the ground, so the crane reads as working,
  // not parked.
  const load = world.spawnPart('crate', 700, GROUND_Y - 170, 'wood', 1, 0);
  world.connect('rope', arm, load, armTip(112), { x: load.x, y: load.y - 22 });
  load.vx = 180;
  load.vy = -30;
  world.burst(700, GROUND_Y - 24, 14, '#d8c9a8', 150, 1.4, 200, 5);
  world.fireCatapult();
  run(world, 0.8); // ball high on its arc, closing on the hoop
  world.score = 1120;
  world.demolition = 12;
  ui.setTool('grab');
  return { freeze: true, camera: { zoom: 1.5, cx: 630, cy: 470 } };
}

/** Goal: the golden crate is down, challenge complete, confetti falling. */
function stageGoal(world, ui) {
  ui.startChallenge('topple');
  run(world, 0.8);
  // Ram the tower with a heavy steel ball so the golden crate comes down.
  const ram = createBody({ kind: 'circle', x: 250, y: GROUND_Y - 200, r: 30, material: 'steel', part: 'ball' });
  ram.vx = 620;
  ram.vy = -60;
  world.addBody(ram);
  const tnt = world.spawnPart('tnt', 640, GROUND_Y - 30, 'wood', 1, 0);
  run(world, 0.35);
  world.explode(tnt.x, tnt.y, 240, 24, tnt);
  run(world, 2.2);
  if (!world.challengeDone) {
    // Guarantee the result reads: drop the golden crate the rest of the way.
    if (world.goldenCrate) { world.goldenCrate.y = GROUND_Y - 30; world.goldenCrate.vy = 0; }
    run(world, 0.4);
  }
  run(world, 1.0); // let the rubble settle so the result reads as finished
  if (world.goldenCrate && world.goldenCrate.y < GROUND_Y - 50) {
    world.goldenCrate.y = GROUND_Y - 30;
    world.goldenCrate.vy = 0;
    run(world, 0.3);
  }
  world.demolition = 68;
  world.stars.topple = 3;
  world.burst(640, 420, 70, '#4fd1a5', 400, 1.6, 500, 8);
  world.burst(640, 420, 52, '#ffd34d', 320, 1.8, 500, 8);
  ui.setTool('blast');
  ui.showBanner('CHALLENGE COMPLETE ★★★', 'Topple the Tower cleared — golden crate down! +1500 bonus');
  return { freeze: true, camera: { zoom: 1.6, cx: 640, cy: 560 } };
}
