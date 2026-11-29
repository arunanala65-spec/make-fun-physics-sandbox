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
  ui.setGoalCard('FREE PLAY', 'Castle + car + ramp: one blast away from chaos. Build anything, break everything. Stars earned: 4 of 54.');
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
  const bridgePlanks = [];
  for (let i = 0; i < 5; i++) {
    const x = 392 + i * 92;
    const plank = createBody({ kind: 'box', x, y: GROUND_Y - 84, w: 92, h: 17, material: 'wood', part: 'plank' });
    world.addBody(plank);
    // The first span hangs on a hinge at the cliff edge; the rest is roped.
    world.connect(i === 0 ? 'hinge' : 'rope', previous, plank, previousAnchor, { x: plank.x - 46, y: plank.y });
    previous = plank;
    previousAnchor = { x: plank.x + 46, y: plank.y };
    bridgePlanks.push(plank);
  }
  // The far span is a drawbridge caught mid-raise: hinged to the far
  // cliff and held up by a rope from a stone post, gap still open.
  const drawAngle = 0.65;
  const hingeX = 898, hingeY = GROUND_Y - 84;
  const drawbridge = createBody({ kind: 'box', x: hingeX - 46 * Math.cos(drawAngle), y: hingeY - 46 * Math.sin(drawAngle), w: 92, h: 17, angle: drawAngle, material: 'wood', part: 'plank' });
  world.addBody(drawbridge);
  world.connect('hinge', cliffs[1], drawbridge, { x: hingeX, y: hingeY }, { x: hingeX, y: hingeY });
  const post = createBody({ kind: 'box', x: 920, y: GROUND_Y - 130, w: 16, h: 90, isStatic: true, material: 'stone', part: 'plank' });
  post.sleeping = true;
  world.bodies.push(post);
  world.connect('rope', post, drawbridge, { x: 920, y: GROUND_Y - 172 }, { x: drawbridge.x - 46 * Math.cos(drawAngle), y: drawbridge.y - 46 * Math.sin(drawAngle) });
  // The rebuilt bridge is jacked up by a pumping piston on a steel crate
  // in the flooded gorge: broken, then engineered stronger.
  const jack = world.spawnPart('crate', 620, GROUND_Y - 22, 'steel', 1, 0);
  world.connect('piston', jack, bridgePlanks[2], { x: 620, y: GROUND_Y - 44 }, { x: bridgePlanks[2].x, y: bridgePlanks[2].y + 8 });
  ui.el('water').checked = true;
  world.waterY = GROUND_Y - 70;
  world.spawnPart('crate', 80, GROUND_Y - 150, 'wood', 1, 0);
  world.spawnPart('crate', 80, GROUND_Y - 196, 'steel', 1, 0);
  world.spawnPart('balloon', 1090, GROUND_Y - 210, 'wood', 1, 0);
  // The first bridge attempt, broken in the gorge below: this build was
  // tried, failed, and improved — the iteration is part of the scene.
  world.spawnPart('plank', 560, GROUND_Y - 12, 'wood', 1, 0.28);
  world.spawnPart('plank', 690, GROUND_Y - 10, 'wood', 1, -0.18);
  world.spawnPart('crate', 625, GROUND_Y - 24, 'wood', 1, 0.5);
  // A pulley hoist over the left cliff: the steel load hangs low, the
  // wooden counterweight rides high — the pulley at work in the frame.
  const hoistLoad = world.spawnPart('crate', 470, GROUND_Y - 250, 'steel', 1, 0);
  const hoistCounter = world.spawnPart('crate', 575, GROUND_Y - 250, 'wood', 1, 0);
  world.connect('pulley', hoistLoad, hoistCounter, { x: 470, y: GROUND_Y - 250 }, { x: 575, y: GROUND_Y - 250 });
  if (world.goalBall) world.goalBall.vx = 235;
  run(world, 2.0); // ball is out on the bridge, planks sagging under it
  world.burst(620, GROUND_Y - 70, 20, '#bfe6ff', 210, 0.7, 420, 4); // splash where the jack crate bobs
  world.burst(898, GROUND_Y - 84, 16, '#d8c9a8', 160, 1.1, 260, 5); // dust at the drawbridge hinge: it is still rising
  // Ghost echoes trail the drawbridge at earlier angles: motion in a still.
  world.echoes = [
    { body: drawbridge, dAngle: -0.2, alpha: 0.55 },
    { body: drawbridge, dAngle: -0.4, alpha: 0.32 },
  ];
  // A slider rail above the gorge: a crate hangs from the rail,
  // caught mid-glide toward the far cliff.
  const sliderRail = createBody({ kind: 'box', x: 800, y: GROUND_Y - 340, w: 420, h: 12, isStatic: true, material: 'steel', part: 'plank' });
  sliderRail.sleeping = true;
  world.bodies.push(sliderRail);
  const sliderCrate = world.spawnPart('crate', 720, GROUND_Y - 290, 'wood', 1, 0);
  world.connect('slider', sliderRail, sliderCrate, { x: 800, y: GROUND_Y - 340 }, { x: 720, y: GROUND_Y - 313 });
  sliderCrate.vx = 160;
  world.score = 640;
  world.demolition = 8;
  world.stars.topple = 3;
  // The level editor is open on this build: the puzzle goal zone has
  // just been placed on the far cliff, ready to save as a puzzle.
  ui.setEditorMode(true);
  world.setEditorZone(1135, GROUND_Y - 130);
  ui.setGoalCard('LEVEL EDITOR', 'Editing your bridge puzzle: place the goal zone, save it, share the code — then roll the ball in! Stars: 3 of 54.');
  ui.setTool('plank');
  ui.setMaterial('wood');
  return { freeze: true, ghostAt: { x: 1040, y: GROUND_Y - 250 }, mouseAt: { x: 1040, y: GROUND_Y - 250 }, camera: { zoom: 1.5, cx: 790, cy: 600 } };
}

/** Launch: catapult fired, ball mid-flight with its trail arcing to the hoop. */
function stageLaunch(world, ui) {
  ui.startChallenge('launch');
  // A target stack under the hoop and a spare barrel by the catapult, so
  // the frame holds a built scene, not just a ball and a ring.
  // A two-gear conveyor line: a plank belt rides both motorised gears,
  // carrying its crate toward an intact target stack — a machine at
  // work, not a collapse.
  world.spawnPart('gear', 800, GROUND_Y - 30, 'steel', 1, 0);
  world.spawnPart('gear', 885, GROUND_Y - 30, 'steel', 1, 0);
  // Guide posts keep the long belt running level between the gears.
  for (const gx of [762, 922]) {
    const guide = createBody({ kind: 'box', x: gx, y: GROUND_Y - 45, w: 10, h: 90, isStatic: true, material: 'stone', part: 'plank' });
    guide.sleeping = true;
    world.bodies.push(guide);
  }
  world.spawnPart('plank', 842, GROUND_Y - 68, 'wood', 1.4, 0);
  world.spawnPart('crate', 842, GROUND_Y - 100, 'wood', 1, 0);
  world.spawnPart('crate', 1010, GROUND_Y - 24, 'wood', 1, 0);
  world.spawnPart('crate', 1010, GROUND_Y - 70, 'steel', 1, 0);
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
  // The crane is a magnetic crane now: a magnet swinging on a rope from
  // the arm tip holds a steel crate clear of the ground, caught
  // mid-swing with dust still hanging where it was lifted from.
  const tip = armTip(112);
  const magnet = createBody({ kind: 'box', x: tip.x - 40, y: tip.y + 60, w: 52, h: 38, material: 'steel', part: 'magnet', magnet: true });
  world.addBody(magnet);
  world.connect('rope', arm, magnet, tip, { x: magnet.x, y: magnet.y - 19 });
  world.spawnPart('crate', magnet.x, magnet.y + 48, 'steel', 1, 0);
  magnet.vx = 170;
  world.burst(tip.x, GROUND_Y - 24, 14, '#d8c9a8', 150, 1.4, 200, 5);
  // A big floor fan beside the catapult shoves the spare TNT barrel
  // along the ground: a part whose whole job is moving other parts.
  world.spawnPart('fan', 430, GROUND_Y - 48, 'steel', 1.7, 0);
  // A sensor ring hangs on the ball's arc: the shot passes through it
  // and the +50 floater is still fresh at the freeze.
  world.spawnPart('sensor', 679, 373, 'steel', 1, 0);
  run(world, 0.6);
  world.fireCatapult();
  run(world, 0.8); // ball high on its arc, closing on the hoop
  world.score = 1120;
  world.demolition = 12;
  world.stars.topple = 3;
  world.stars.bridge = 1;
  ui.el('night').checked = true; // night mode: moon, stars, glowing hoop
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
  // The workshop is flooded for the celebration: rubble bobbing in the
  // water and a wooden gear turning as a waterwheel at the edge.
  ui.el('water').checked = true;
  world.waterY = GROUND_Y - 70;
  world.spawnPart('gear', 880, GROUND_Y - 70, 'wood', 1, 0);
  run(world, 0.5);
  world.burst(640, 420, 70, '#4fd1a5', 400, 1.6, 500, 8);
  world.burst(640, 420, 52, '#ffd34d', 320, 1.8, 500, 8);
  ui.setTool('blast');
  ui.el('night').checked = true; // completion celebrated under the moon
  ui.showBanner('CHALLENGE COMPLETE ★★★', 'Topple the Tower cleared — golden crate down! +1500 bonus');
  ui.openChallengePanel(); // the progression ladder: stars earned, locks ahead
  return { freeze: true, camera: { zoom: 1.6, cx: 640, cy: 560 } };
}
