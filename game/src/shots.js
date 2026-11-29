// TumbleWorks screenshot scenes behind ?shot=cover|build|launch|goal.
// Each scene builds a real construction with the game's own factories, runs
// the real simulation forward a fixed number of steps, and freezes on a
// frame that shows the sandbox at its best: parts in motion, a structure
// mid-collapse, a vehicle mid-flight, the spawn toolbar and a goal result.

import { GROUND_Y, STEP } from './config.js';
import { createBody } from './physics.js';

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
  world.presetCar(200);
  world.presetTower(1150);
  world.spawnPart('balloon', 150, 360, 'wood', 1, 0);
  run(world, 0.9); // car charges its ramp while the castle settles
  world.explode(tnt.x, tnt.y, 250, 26, tnt);
  world.burst(tnt.x, tnt.y, 42, '#ffb35c', 420, 0.9, 300, 6);
  // Extra parts dropped into the blast so the sky itself is in motion.
  world.spawnPart('crate', 520, 250, 'wood', 1, 0);
  world.spawnPart('ball', 980, 230, 'rubber', 1, 0);
  run(world, 0.38); // freeze mid-collapse: crates tumbling, dust in the air
  world.score = 2840;
  world.demolition = 37;
  ui.setTool('crate');
  ui.setGoalCard('FREE PLAY', 'Castle + car + ramp: one blast away from chaos. Build anything, break everything.');
  return { freeze: true, camera: { zoom: 1.3, cx: 700, cy: 540 } };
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
  if (world.goalBall) world.goalBall.vx = 235;
  run(world, 1.5); // ball is out on the bridge, planks sagging under it
  world.score = 640;
  world.demolition = 8;
  ui.setTool('plank');
  ui.setMaterial('wood');
  return { freeze: true, ghostAt: { x: 1040, y: GROUND_Y - 250 }, mouseAt: { x: 1040, y: GROUND_Y - 250 }, camera: { zoom: 1.45, cx: 750, cy: 590 } };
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
  run(world, 0.6);
  world.fireCatapult();
  run(world, 0.72); // ball high on its arc, streaking toward the hoop
  world.score = 1120;
  world.demolition = 12;
  ui.setTool('grab');
  return { freeze: true, camera: { zoom: 1.48, cx: 635, cy: 470 } };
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
  world.burst(640, 420, 60, '#4fd1a5', 380, 1.6, 500, 6);
  world.burst(640, 420, 44, '#ffd34d', 300, 1.8, 500, 6);
  ui.setTool('blast');
  ui.showBanner('CHALLENGE COMPLETE ★★★', 'Topple the Tower cleared — golden crate down! +1500 bonus');
  return { freeze: true, camera: { zoom: 1.5, cx: 640, cy: 560 } };
}
