// TumbleWorks world — the single owner of simulation state.
// Sections: body/joint storage and undo history · part spawning · preset
// delegation (builders live in presets.js) · the four scored challenges
// with star progression · explosions and TNT chain reactions · impact
// scoring, damage and demolition · particles, floaters and shockwaves.
// Physics integration lives in physics.js; drawing lives in render.js.

import { BASE_GRAVITY, CHALLENGES, GROUND_Y, MAX_BODIES, PARTS, STEP, SUBSTEPS, WORLD_W } from './config.js';
import { applyExplosion, createBody, createJoint, resetBodyIds, stepPhysics } from './physics.js';
import { makeRng, rngRange } from './rng.js';
import { buildBridge, buildCar, buildCastle, buildCatapult, buildDominoes, buildMachine, buildTower } from './presets.js';

export class World {
  constructor(seed = 1) {
    this.rng = makeRng(seed);
    // Star progression survives clears and resets within a session.
    this.stars = { topple: 0, bridge: 0, launch: 0, demolition: 0, skyhigh: 0, lifter: 0, domino: 0, bullseye: 0, chain: 0, splash: 0, total: 0, world: 0, pulley: 0, dive: 0, slider: 0, rescue: 0, sweep: 0, haul: 0, portalhop: 0, bounce: 0, rocketride: 0, horizon: 0 };
    this.night = false; // night-mode lighting toggle
    this.waterY = null; // flood water surface height, null = dry
    // Level editor: place a goal zone, save the build as a puzzle, and
    // a ball resting inside the zone solves it.
    this.editor = { active: false, zone: null, zones: [], solved: false, insideSince: null };
    this.reset();
  }

  reset() {
    resetBodyIds();
    this.bodies = [];
    this.joints = [];
    this.particles = [];
    this.floaters = []; // floating score text
    this.shockwaves = [];
    this.score = 0;
    this.demolition = 0;
    this.time = 0;
    this.gravityScale = 1;
    this.windX = 0;
    this.paused = false;
    this.slowmo = false;
    this.challenge = null;
    this.challengeDone = false;
    this.goldenCrate = null;
    this.goalBall = null;
    this.hoop = null;
    this.targetZone = null;
    this.dominoes = null;
    this.liftCrate = null;
    this.catapultArm = null;
    this.catapultLoaded = null;
    this.shake = 0;
    this.undoStack = [];
    this.buildStaticWorld();
  }

  buildStaticWorld() {
    const ground = createBody({ kind: 'box', x: WORLD_W / 2, y: GROUND_Y + 40, w: WORLD_W + 400, h: 80, isStatic: true, material: 'stone', part: 'ground' });
    ground.sleeping = true;
    this.bodies.push(ground);
  }

  addBody(body) {
    if (this.bodies.length >= MAX_BODIES) return null;
    body.bornAt = this.time;
    this.bodies.push(body);
    return body;
  }

  spawnPart(partName, x, y, material, sizeScale = 1, angle = 0) {
    const spec = PARTS[partName];
    if (!spec) return null;
    const body = createBody({
      kind: spec.kind,
      x, y,
      w: spec.w ? spec.w * sizeScale : 0,
      h: spec.h ? spec.h * sizeScale : 0,
      r: spec.r ? spec.r * sizeScale : 0,
      angle: angle + (spec.angle || 0),
      material: spec.tnt ? 'wood' : material,
      part: partName,
      isStatic: !!(spec.fan || spec.magnet || spec.sensor || spec.portal || spec.trampoline || spec.well), // bolted-down parts
      tnt: !!spec.tnt,
      balloon: !!spec.balloon,
      wheel: !!spec.wheel,
      fan: !!spec.fan,
      magnet: !!spec.magnet,
      gear: !!spec.gear,
      sensor: !!spec.sensor,
      portal: !!spec.portal,
      trampoline: !!spec.trampoline,
      rocket: !!spec.rocket,
      well: !!spec.well,
    });
    if (spec.tnt) body.hp = 60; // fragile: hard hits set it off
    if (spec.portal) {
      // Portals link in pairs: 1st+2nd placed form pair 0, 3rd+4th pair 1...
      const placed = this.bodies.filter((b) => b.portal).length;
      body.portalPair = Math.floor(placed / 2);
      body.portalSide = placed % 2;
    }
    this.pushUndo();
    return this.addBody(body);
  }

  connect(kind, a, b, anchorA, anchorB) {
    const joint = createJoint(kind, a, b, { anchorA, anchorB });
    this.joints.push(joint);
    this.pushUndo();
    return joint;
  }

  removeBody(body) {
    this.bodies = this.bodies.filter((b) => b !== body);
    this.joints = this.joints.filter((j) => j.a !== body && j.b !== body);
    if (this.goldenCrate === body) this.goldenCrate = null;
    if (this.goalBall === body) this.goalBall = null;
    if (this.catapultLoaded === body) this.catapultLoaded = null;
  }

  clearAll() {
    this.pushUndo();
    this.bodies = this.bodies.filter((b) => b.part === 'ground');
    this.joints = [];
    this.challenge = null;
    this.challengeDone = false;
    this.goldenCrate = null;
    this.goalBall = null;
    this.hoop = null;
    this.targetZone = null;
    this.dominoes = null;
    this.liftCrate = null;
    this.catapultArm = null;
    this.catapultLoaded = null;
    this.demolition = 0;
  }

  pushUndo() {
    const snapshot = {
      bodies: this.bodies.map((b) => ({ ...b, trail: [] })),
      joints: this.joints.map((j) => ({ ...j })),
      score: this.score,
    };
    // Re-link joint endpoints to the cloned bodies by id.
    const byId = new Map(snapshot.bodies.map((b) => [b.id, b]));
    for (const j of snapshot.joints) { j.a = byId.get(j.a.id); j.b = byId.get(j.b.id); }
    this.undoStack.push(snapshot);
    if (this.undoStack.length > 24) this.undoStack.shift();
  }

  /** Serialize the current build (parts + joints) to plain JSON data so
   * the player can save a contraption and load it back later. */
  serializeBuild() {
    const bodies = this.bodies.filter((b) => b.part !== 'ground');
    const index = new Map(bodies.map((b, i) => [b.id, i]));
    return {
      bodies: bodies.map((b) => ({
        kind: b.kind, x: b.x, y: b.y, angle: b.angle, w: b.w, h: b.h, r: b.r,
        material: b.material, part: b.part, isStatic: b.isStatic,
        tnt: b.tnt, balloon: b.balloon, wheel: b.wheel, fan: b.fan, magnet: b.magnet, gear: b.gear, sensor: b.sensor, portal: b.portal, trampoline: b.trampoline, rocket: b.rocket, well: b.well, portalPair: b.portalPair, portalSide: b.portalSide, gearDir: b.gearDir, gearSpeed: b.gearSpeed, golden: b.golden,
        hp: Number.isFinite(b.hp) ? b.hp : null, damage: b.damage,
      })),
      joints: this.joints
        .filter((j) => index.has(j.a.id) && index.has(j.b.id))
        .map((j) => ({
          kind: j.kind, a: index.get(j.a.id), b: index.get(j.b.id),
          localA: j.localA, localB: j.localB,
          restLength: j.restLength, stiffness: j.stiffness, pulleyPoint: j.pulleyPoint, axis: j.axis,
        })),
    };
  }

  loadBuild(data) {
    if (!data || !Array.isArray(data.bodies)) return false;
    this.pushUndo();
    const ground = this.bodies.filter((b) => b.part === 'ground');
    const built = data.bodies.map((s) => {
      const body = createBody({
        kind: s.kind, x: s.x, y: s.y, w: s.w, h: s.h, r: s.r, angle: s.angle,
        material: s.material, part: s.part, isStatic: s.isStatic,
        tnt: s.tnt, balloon: s.balloon, wheel: s.wheel, fan: s.fan, magnet: s.magnet, gear: s.gear, sensor: s.sensor, portal: s.portal, trampoline: s.trampoline, rocket: s.rocket, well: s.well, portalPair: s.portalPair, portalSide: s.portalSide, gearDir: s.gearDir, gearSpeed: s.gearSpeed, golden: s.golden,
      });
      body.hp = s.hp === null ? Infinity : s.hp;
      body.damage = s.damage || 0;
      body.sleeping = true;
      return body;
    });
    this.bodies = [...ground, ...built];
    this.joints = (data.joints || [])
      .filter((j) => built[j.a] && built[j.b])
      .map((j) => ({
        id: 0, kind: j.kind, a: built[j.a], b: built[j.b],
        localA: j.localA, localB: j.localB,
        restLength: j.restLength, stiffness: j.stiffness, pulleyPoint: j.pulleyPoint || null, axis: j.axis || null, broken: false,
      }));
    return true;
  }

  undo() {
    const snapshot = this.undoStack.pop();
    if (!snapshot) return false;
    this.bodies = snapshot.bodies;
    this.joints = snapshot.joints;
    this.score = snapshot.score;
    return true;
  }

  // ---------- effects ----------

  burst(x, y, count, color, speed, life, gravity = 500, size = 4) {
    for (let i = 0; i < count; i++) {
      const angle = this.rng() * Math.PI * 2;
      const velocity = rngRange(this.rng, speed * 0.25, speed);
      this.particles.push({
        x, y,
        vx: Math.cos(angle) * velocity,
        vy: Math.sin(angle) * velocity - speed * 0.35,
        life: rngRange(this.rng, life * 0.5, life),
        maxLife: life,
        color, size: rngRange(this.rng, size * 0.5, size * 1.4),
        gravity,
      });
    }
  }

  floater(x, y, text, color = '#ffd34d') {
    this.floaters.push({ x, y, text, color, life: 1.4 });
  }

  explode(x, y, radius = 240, power = 26, sourceBody = null) {
    applyExplosion(this.bodies, this.joints, x, y, radius, power);
    // Chain fuse: any other TNT caught in the blast lights its fuse and
    // detonates on the next step as a TNT-caused explosion.
    for (const body of this.bodies) {
      if (body.tnt && body !== sourceBody && Math.hypot(body.x - x, body.y - y) < radius) body.fuseLit = true;
    }
    this.burst(x, y, 42, '#ffb02e', 520, 0.9, 350, 6);
    this.burst(x, y, 26, '#ff5d3c', 380, 1.1, 300, 5);
    this.burst(x, y, 18, '#8a939c', 180, 1.6, -60, 7);
    this.shockwaves.push({ x, y, r: 10, maxR: radius, life: 0.45, maxLife: 0.45 });
    this.shake = Math.min(18, this.shake + 12);
    this.demolition = Math.min(100, this.demolition + 6);
    if (sourceBody && sourceBody.tnt) {
      // Only TNT-caused explosions count toward Chain Reaction: a blast
      // tool click (no source body) starts the chain but is not part of it.
      this.tntExploded = (this.tntExploded || 0) + 1;
      (this.tntExplosionTimes ||= []).push(this.time);
    }
    if (sourceBody) this.removeBody(sourceBody);
    return { type: 'explosion', x, y };
  }

  // ---------- presets: one-click constructions ----------

  presetTower(cx = 640) {
    return buildTower(this, cx);
  }

  presetCastle(cx = 640) {
    return buildCastle(this, cx);
  }

  presetBridge() {
    return buildBridge(this);
  }

  presetCatapult(cx = 300) {
    return buildCatapult(this, cx);
  }

  fireCatapult() {
    if (!this.catapultArm) return false;
    const arm = this.catapultArm;
    arm.sleeping = false;
    arm.av = 10; // snap the arm forward; the ball rides the tip and lets go
    if (this.catapultLoaded) {
      const ball = this.catapultLoaded;
      ball.sleeping = false;
      // Clear the arm tip first so the launch velocity is not eaten by contact.
      ball.x += 34;
      ball.y -= 34;
      ball.vx = 780;
      ball.vy = -640;
      ball.trail = [];
      this.catapultLoaded = null;
    }
    this.burst(arm.x, arm.y - 60, 10, '#d8c690', 160, 0.5, 200, 3);
    return true;
  }

  presetCar(cx = 420) {
    return buildCar(this, cx);
  }

  presetDominoes(cx = 340) {
    return buildDominoes(this, cx);
  }

  presetMachine() {
    return buildMachine(this);
  }

  runPreset(name) {
    if (name === 'tower') this.presetTower();
    else if (name === 'castle') this.presetCastle();
    else if (name === 'bridge') this.presetBridge();
    else if (name === 'catapult') this.presetCatapult();
    else if (name === 'car') this.presetCar();
    else if (name === 'dominoes') this.presetDominoes();
    else if (name === 'machine') this.presetMachine();
  }

  // ---------- challenges ----------

  startChallenge(name) {
    this.clearAll();
    this.challenge = name;
    this.challengeDone = false;
    if (name === 'topple') {
      this.goldenCrate = this.presetTower(640);
    } else if (name === 'bridge') {
      const cliffY = GROUND_Y - 90;
      for (const side of [0, 1]) {
        const cx = side === 0 ? 180 : 1100;
        const cliff = createBody({ kind: 'box', x: cx, y: cliffY + 45, w: 330, h: 90, isStatic: true, material: 'stone', part: 'cliff' });
        cliff.sleeping = true;
        this.bodies.push(cliff);
      }
      const ball = createBody({ kind: 'circle', x: 130, y: cliffY - 26, r: 24, material: 'rubber', part: 'ball' });
      this.addBody(ball);
      this.goalBall = ball;
    } else if (name === 'launch') {
      this.presetCatapult(300);
      this.hoop = { x: 1010, y: 300, r: 58 };
    } else if (name === 'demolition') {
      this.presetCastle(460);
      this.presetTower(980);
    } else if (name === 'skyhigh') {
      // Starter parts on the ground: enough crates and planks for a 10 m
      // stack if the player builds a wide, careful base.
      for (let i = 0; i < 8; i++) this.spawnPart('crate', 300 + i * 52, GROUND_Y - 22, 'wood', 1, 0);
      for (let i = 0; i < 4; i++) this.spawnPart('plank', 760 + i * 60, GROUND_Y - 12, 'wood', 1, 0);
    } else if (name === 'lifter') {
      const heavy = this.spawnPart('crate', 640, GROUND_Y - 22, 'wood', 1, 0);
      this.liftCrate = heavy;
    } else if (name === 'domino') {
      // A row of standing dominoes with no free ball: the player must
      // start the chain themselves.
      this.dominoes = [];
      for (let i = 0; i < 12; i++) {
        const d = createBody({ kind: 'box', x: 340 + i * 52, y: GROUND_Y - 42, w: 16, h: 84, material: i % 3 === 0 ? 'ice' : 'wood', part: 'plank' });
        d.sleeping = true;
        this.addBody(d);
        this.dominoes.push(d);
      }
    } else if (name === 'bullseye') {
      this.presetCatapult(300);
      this.targetZone = { x: 980, w: 200 };
    } else if (name === 'chain') {
      this.tntExploded = 0;
      this.tntExplosionTimes = [];
      // A fuse line: barrels 230px apart, inside chain-fuse range of
      // each other but inert until the player lights one end.
      for (const x of [250, 480, 710, 940]) this.spawnPart('tnt', x, GROUND_Y - 30, 'wood', 1, 0);
    } else if (name === 'total') {
      this.presetCastle(460);
      this.presetTower(980);
    } else if (name === 'world') {
      this.presetCatapult(300);
      const ball = createBody({ kind: 'circle', x: 140, y: GROUND_Y - 24, r: 24, material: 'rubber', part: 'ball' });
      this.addBody(ball);
      this.worldBall = ball;
      this.worldBallSeenLeft = true;
    } else if (name === 'pulley') {
      const load = this.spawnPart('crate', 520, GROUND_Y - 24, 'steel', 1, 0);
      this.pulleyLoad = load;
      // Guide posts form shafts on both sides so load and counterweight
      // travel straight instead of swinging like pendulums.
      for (const gx of [472, 568, 712, 808]) {
        const post = createBody({ kind: 'box', x: gx, y: GROUND_Y - 150, w: 14, h: 300, isStatic: true, material: 'stone', part: 'plank' });
        post.sleeping = true;
        this.bodies.push(post);
      }
      this.spawnPart('crate', 760, GROUND_Y - 24, 'wood', 1, 0);
      this.spawnPart('crate', 760, GROUND_Y - 70, 'wood', 1, 0);
      this.spawnPart('crate', 760, GROUND_Y - 116, 'wood', 1, 0);
    } else if (name === 'dive') {
      this.waterY = GROUND_Y - 70;
      // A low platform: dropping from here is too slow to count. The
      // player must build height (or throw hard) to break 600 px/s.
      const platform = createBody({ kind: 'box', x: 640, y: GROUND_Y - 150, w: 160, h: 20, isStatic: true, material: 'stone', part: 'plank' });
      platform.sleeping = true;
      this.bodies.push(platform);
      const ball = createBody({ kind: 'circle', x: 640, y: GROUND_Y - 184, r: 24, material: 'rubber', part: 'ball' });
      this.addBody(ball);
    } else if (name === 'slider') {
      const rail = createBody({ kind: 'box', x: 640, y: GROUND_Y - 220, w: 700, h: 14, isStatic: true, material: 'steel', part: 'plank' });
      rail.sleeping = true;
      this.bodies.push(rail);
      const crate = this.spawnPart('crate', 340, GROUND_Y - 170, 'wood', 1, 0);
      this.sliderCrate = crate;
      this.sliderStartX = crate.x;
    } else if (name === 'rescue') {
      this.waterY = GROUND_Y - 70;
      const crate = this.spawnPart('crate', 640, GROUND_Y - 24, 'steel', 1, 0);
      this.rescueCrate = crate;
    } else if (name === 'sweep') {
      this.sensorTriggers = 0;
      this.spawnPart('sensor', 640, GROUND_Y - 120, 'steel', 1, 0);
      this.spawnPart('ball', 640, GROUND_Y - 320, 'rubber', 1, 0);
    } else if (name === 'portalhop') {
      this.portalTrips = 0;
      this.spawnPart('portal', 400, GROUND_Y - 120, 'steel', 1, 0);
      this.spawnPart('portal', 900, GROUND_Y - 320, 'steel', 1, 0);
      this.spawnPart('ball', 400, GROUND_Y - 340, 'rubber', 1, 0);
    } else if (name === 'rocketride') {
      const crate = this.spawnPart('crate', 300, GROUND_Y - 24, 'wood', 1, 0);
      this.rideCrate = crate;
      this.rideStartX = crate.x;
      this.spawnPart('rocket', 300, GROUND_Y - 70, 'steel', 1, 0);
    } else if (name === 'horizon') {
      this.spawnPart('well', 640, GROUND_Y - 200, 'steel', 1, 0);
      for (let i = 0; i < 5; i++) this.spawnPart(i % 2 ? 'ball' : 'crate', 380 + i * 130, GROUND_Y - 30, 'wood', 1, 0);
    } else if (name === 'bounce') {
      this.bouncePeak = Infinity;
      this.bounceBall = null;
      this.spawnPart('trampoline', 640, GROUND_Y - 24, 'steel', 1, 0);
      this.spawnPart('ball', 640, GROUND_Y - 420, 'rubber', 1, 0);
    } else if (name === 'haul') {
      const crate = this.spawnPart('crate', 300, GROUND_Y - 24, 'steel', 1, 0);
      this.haulCrate = crate;
      this.haulStartX = crate.x;
    } else if (name === 'splash') {
      this.waterY = GROUND_Y - 70;
      // A STEEL ball on a stone platform: it sinks on its own, so the
      // player must build it a raft or balloon rig and float it.
      const platform = createBody({ kind: 'box', x: 640, y: GROUND_Y - 150, w: 120, h: 20, isStatic: true, material: 'stone', part: 'plank' });
      platform.sleeping = true;
      this.bodies.push(platform);
      const ball = createBody({ kind: 'circle', x: 640, y: GROUND_Y - 184, r: 24, material: 'steel', part: 'ball' });
      this.addBody(ball);
      this.splashBall = ball;
      this.splashSince = null;
    }
  }

  checkChallenge() {
    if (!this.challenge || this.challengeDone) return null;
    if (this.challenge === 'topple' && this.goldenCrate) {
      if (this.goldenCrate.y > GROUND_Y - 60) return this.completeChallenge();
    }
    if (this.challenge === 'bridge' && this.goalBall) {
      if (this.goalBall.x > 1000 && this.goalBall.y > GROUND_Y - 170) return this.completeChallenge();
    }
    if (this.challenge === 'launch' && this.hoop) {
      for (const body of this.bodies) {
        if (body.part !== 'ball') continue;
        if (Math.hypot(body.x - this.hoop.x, body.y - this.hoop.y) < this.hoop.r) return this.completeChallenge();
      }
    }
    if (this.challenge === 'demolition' && this.demolition >= 90) return this.completeChallenge();
    if (this.challenge === 'total' && this.demolition >= 100) return this.completeChallenge();
    if (this.challenge === 'slider' && this.sliderCrate && Math.abs(this.sliderCrate.x - this.sliderStartX) > 200) {
      const railed = this.joints.some((j) => j.kind === 'slider' && (j.a === this.sliderCrate || j.b === this.sliderCrate));
      if (railed) return this.completeChallenge();
    }
    if (this.challenge === 'rescue' && this.rescueCrate && this.waterY != null && this.rescueCrate.y < this.waterY - 50) return this.completeChallenge();
    if (this.challenge === 'sweep' && (this.sensorTriggers || 0) >= 3) return this.completeChallenge();
    if (this.challenge === 'haul' && this.haulCrate && Math.abs(this.haulCrate.x - this.haulStartX) > 200) return this.completeChallenge();
    if (this.challenge === 'portalhop' && (this.portalTrips || 0) >= 1) return this.completeChallenge();
    if (this.challenge === 'bounce' && this.bounceBall) {
      this.bouncePeak = Math.min(this.bouncePeak ?? Infinity, this.bounceBall.y);
      if (this.bouncePeak < GROUND_Y - 380) return this.completeChallenge();
    }
    if (this.challenge === 'rocketride' && this.rideCrate && Math.abs(this.rideCrate.x - this.rideStartX) > 300) return this.completeChallenge();
    if (this.challenge === 'horizon') {
      const well = this.bodies.find((b) => b.well);
      if (well) {
        const fed = this.bodies.filter((b) => !b.isStatic && b.part !== 'ground' && Math.hypot(b.x - well.x, b.y - well.y) < 140).length;
        if (fed >= 5) return this.completeChallenge();
      }
    }
    if (this.challenge === 'pulley' && this.pulleyLoad && this.pulleyLoad.y < GROUND_Y - 110) {
      const hoisted = this.joints.some((j) => j.kind === 'pulley' && (j.a === this.pulleyLoad || j.b === this.pulleyLoad));
      if (hoisted) return this.completeChallenge();
    }
    if (this.challenge === 'world') {
      for (const body of this.bodies) {
        if (body.part !== 'ball') continue;
        if (body.x < 220) body.seenLeft = true;
        if (body.seenLeft && body.x > 1080) return this.completeChallenge();
      }
    }
    if (this.challenge === 'skyhigh') {
      // The tower must STAND at 10 metres for two full seconds: a stack
      // that flashes past the line on its way down does not count.
      if (this.tallestBuild() >= 10) {
        if (this.skySince == null) this.skySince = this.time;
        if (this.time - this.skySince >= 2) return this.completeChallenge();
      } else {
        this.skySince = null;
      }
    }
    if (this.challenge === 'lifter' && this.liftCrate) {
      // Lifted clear of the ground and not just flung by an explosion.
      if (this.liftCrate.y < GROUND_Y - 200 && Math.abs(this.liftCrate.vy) < 450) return this.completeChallenge();
    }
    if (this.challenge === 'domino' && this.dominoes) {
      const fallen = this.dominoes.filter((d) => Math.abs(d.angle) > 0.8).length;
      if (fallen >= 9) return this.completeChallenge();
    }
    if (this.challenge === 'chain' && this.tntExplosionTimes) {
      // Three TNT explosions inside any two-second window: a real chain,
      // not three separate clicks.
      const times = this.tntExplosionTimes;
      for (let i = 0; i + 2 < times.length; i++) {
        if (times[i + 2] - times[i] <= 2) return this.completeChallenge();
      }
    }
    if (this.challenge === 'splash' && this.splashBall && this.waterY != null) {
      // The steel ball must rest at the surface (on a raft or rig the
      // player built), settled, for a full second. On its platform it
      // sits far above the waterline, so nothing completes by itself.
      const ball = this.splashBall;
      // A ball held by the Grab tool does not count: it must float on
      // something the player built, not on the cursor.
      const floating = this.heldBody !== ball && ball.y > this.waterY - 50 && ball.y < this.waterY + 30 && Math.hypot(ball.vx, ball.vy) < 120;
      if (floating) {
        if (this.splashSince == null) this.splashSince = this.time;
        if (this.time - this.splashSince >= 1) return this.completeChallenge();
      } else {
        this.splashSince = null;
      }
    }
    if (this.challenge === 'bullseye' && this.targetZone) {
      for (const body of this.bodies) {
        if (body.part !== 'ball') continue;
        const inZone = body.x > this.targetZone.x && body.x < this.targetZone.x + this.targetZone.w;
        const settled = body.y > GROUND_Y - 70 && Math.hypot(body.vx, body.vy) < 150;
        if (inZone && settled) return this.completeChallenge();
      }
    }
    return null;
  }

  /** Level editor: drop a puzzle goal zone at a point (up to three;
   * the oldest is replaced past that). editor.zone tracks the newest. */
  setEditorZone(x, y) {
    const angle = this.editor.zone ? this.editor.zone.angle || 0 : 0;
    const zone = { x, y, w: 150, h: 100, angle };
    this.editor.zones.push(zone);
    if (this.editor.zones.length > 3) this.editor.zones.shift();
    this.editor.zone = zone;
    this.editor.solved = false;
    this.editor.insideSince = null;
  }

  /** Lock or unlock one part: locked parts become immovable starting
   * pieces of the puzzle. */
  setLocked(body, on) {
    if (on && !body.locked) {
      body.locked = true;
      body._invMass = body.invMass;
      body._invInertia = body.invInertia;
      body.invMass = 0;
      body.invInertia = 0;
      body.isStatic = true;
      body.sleeping = true;
    } else if (!on && body.locked) {
      body.locked = false;
      body.invMass = body._invMass;
      body.invInertia = body._invInertia;
      body.isStatic = false;
      body.sleeping = false;
    }
  }

  /** Lock or unlock every placed part at once. */
  setAllLocked(on) {
    for (const body of this.bodies) {
      if (body.part === 'ground') continue;
      this.setLocked(body, on);
    }
  }

  /** Every editor zone must hold a settled ball for a second: with
   * three zones placed, three balls must come to rest, one per zone. */
  checkEditorWin() {
    const zones = this.editor.zones && this.editor.zones.length ? this.editor.zones : (this.editor.zone ? [this.editor.zone] : []);
    if (!zones.length || this.editor.solved) return null;
    let allHeld = true;
    for (const zone of zones) {
      let held = false;
      for (const body of this.bodies) {
        if (body.part !== 'ball') continue;
        // Rotate the ball into the zone's frame so tilted zones work.
        const cos = Math.cos(-(zone.angle || 0)), sin = Math.sin(-(zone.angle || 0));
        const dx = body.x - zone.x, dy = body.y - zone.y;
        const localX = dx * cos - dy * sin, localY = dx * sin + dy * cos;
        if (Math.abs(localX) < zone.w / 2 && Math.abs(localY) < zone.h / 2 && Math.hypot(body.vx, body.vy) < 150) { held = true; break; }
      }
      if (held) {
        if (zone.since == null) zone.since = this.time;
        if (this.time - zone.since < 1) allHeld = false;
      } else {
        zone.since = null;
        allHeld = false;
      }
    }
    if (allHeld) {
      this.editor.solved = true;
      this.score += 1000;
      const zone = zones[0];
      this.burst(zone.x, zone.y, 50, '#4fd1a5', 360, 1.5, 500, 5);
      this.floater(zone.x, zone.y - 60, '+1000 PUZZLE SOLVED', '#4fd1a5');
      return { type: 'puzzle-solved' };
    }
    return null;
  }

  completeChallenge() {
    this.challengeDone = true;
    this.stars[this.challenge] = 3;
    const bonus = CHALLENGES[this.challenge].bonus;
    this.score += bonus;
    this.burst(640, 300, 70, '#4fd1a5', 420, 1.6, 500, 5);
    this.burst(640, 300, 50, '#ffd34d', 340, 1.8, 500, 5);
    this.floater(640, 250, `+${bonus} CHALLENGE BONUS`, '#4fd1a5');
    return { type: 'challenge-complete', challenge: this.challenge };
  }

  // ---------- simulation ----------

  tallestBuild() {
    let top = GROUND_Y;
    for (const body of this.bodies) {
      if (body.part === 'ground' || body.isStatic) continue;
      top = Math.min(top, body.y - (body.kind === 'circle' ? body.r : body.h / 2));
    }
    return Math.max(0, (GROUND_Y - top) / 40); // ~40px per metre
  }

  step(dt = STEP) {
    if (this.paused) return [];
    // Lit TNT fuses detonate first, as TNT-caused explosions.
    for (const body of [...this.bodies]) {
      if (body.tnt && body.fuseLit) { body.fuseLit = false; this.explode(body.x, body.y, 240, 26, body); }
    }
    // Sensors trigger once per body per second: score and a flash, so
    // machines can count what passes through them.
    for (const sensor of this.bodies) {
      if (!sensor.sensor) continue;
      for (const body of this.bodies) {
        if (body === sensor || body.part === 'ground' || body.isStatic) continue;
        const bodyRadius = body.kind === 'circle' ? body.r : Math.max(body.w, body.h) / 2;
        if (Math.hypot(body.x - sensor.x, body.y - sensor.y) < sensor.r + bodyRadius + 6) {
          if (!body.sensorCooldown || this.time - body.sensorCooldown >= 1) {
            body.sensorCooldown = this.time;
            sensor.sensorFlash = this.time;
            this.score += 50;
            this.sensorTriggers = (this.sensorTriggers || 0) + 1;
            this.floater(sensor.x, sensor.y - sensor.r - 8, '+50 SENSOR', '#7dffb0');
            // Sensor output: every gear within 250px reverses — the
            // sensor is a logic switch for machines, not just a counter.
            for (const gear of this.bodies) {
              if (gear.gear && Math.hypot(gear.x - sensor.x, gear.y - sensor.y) < 250) gear.gearDir = -(gear.gearDir || 1);
            }
          }
        }
      }
    }
    // Portals teleport bodies to their pair partner, velocity intact.
    const portals = this.bodies.filter((b) => b.portal);
    if (portals.length >= 2) {
      for (const body of this.bodies) {
        if (body.portal || body.part === 'ground' || body.isStatic) continue;
        if (body.portalCooldown && this.time - body.portalCooldown < 0.6) continue;
        for (const portal of portals) {
          if (Math.hypot(body.x - portal.x, body.y - portal.y) < portal.r * 0.85) {
            const partner = portals.find((p) => p !== portal && p.portalPair === portal.portalPair);
            if (!partner) continue;
            const bodyRadius = body.kind === 'circle' ? body.r : Math.max(body.w, body.h) / 2;
            const speed = Math.hypot(body.vx, body.vy) || 1;
            const dirx = body.vx / speed, diry = body.vy / speed;
            body.x = partner.x + dirx * (partner.r + bodyRadius + 6);
            body.y = partner.y + diry * (partner.r + bodyRadius + 6);
            body.portalCooldown = this.time;
            this.portalTrips = (this.portalTrips || 0) + 1;
            this.burst(partner.x, partner.y, 18, partner.portalSide ? '#54a0ff' : '#ff9f43', 260, 0.7, 0, 4);
            break;
          }
        }
      }
    }
    // Trampolines throw falling bodies back up, harder than they landed.
    for (const pad of this.bodies) {
      if (!pad.trampoline) continue;
      for (const body of this.bodies) {
        if (body === pad || body.part === 'ground' || body.isStatic) continue;
        const bodyBottom = body.y + (body.kind === 'circle' ? body.r : body.h / 2);
        const padTop = pad.y - pad.h / 2;
        if (body.vy > 100 && Math.abs(body.x - pad.x) < pad.w / 2 && bodyBottom >= padTop - 44 && bodyBottom <= padTop + 26) {
          body.vy = -(body.vy * 1.05 + 280);
          body.y = padTop - (body.kind === 'circle' ? body.r : body.h / 2) - 2;
          body.sleeping = false;
          if (body.part === 'ball') this.bounceBall = body;
          this.burst(body.x, padTop, 10, '#ff6b6b', 180, 0.5, 300, 3);
        }
      }
    }
    const scaled = this.slowmo ? dt * 0.3 : dt;
    const sub = scaled / SUBSTEPS;
    const allEvents = [];
    // Remember which bodies were above the flood line so a fast entry
    // into the water throws a visible splash.
    const aboveWater = this.waterY != null
      ? new Set(this.bodies.filter((b) => b.y + (b.kind === 'circle' ? b.r : b.h / 2) < this.waterY).map((b) => b.id))
      : null;
    for (let s = 0; s < SUBSTEPS; s++) {
      const events = stepPhysics(this.bodies, this.joints, sub, {
        gravityX: 0,
        gravityY: BASE_GRAVITY * this.gravityScale,
        windX: this.windX,
        waterY: this.waterY,
        time: this.time,
        bounds: { left: 6, right: WORLD_W - 6, groundY: GROUND_Y },
      });
      allEvents.push(...events);
      this.time += sub;
    }
    if (aboveWater) {
      for (const body of this.bodies) {
        if (!aboveWater.has(body.id)) continue;
        const bottom = body.y + (body.kind === 'circle' ? body.r : body.h / 2);
        if (bottom >= this.waterY && Math.abs(body.vy) > 180) {
          this.burst(body.x, this.waterY, 12, '#bfe6ff', 190, 0.6, 420, 4);
          if (this.challenge === 'dive' && body.part === 'ball' && body.vy > 600) this.completeChallenge();
        }
      }
    }

    // Impact consequences: score, damage, dust, TNT chain reactions.
    // Damage counts once per body per step (its hardest hit) so stacks
    // crack and crumble under real punishment instead of vanishing on contact.
    const exploded = [];
    const hardestHit = new Map();
    for (const event of allEvents) {
      const points = Math.min(120, Math.round(event.speed * 0.18));
      if (points >= 8) {
        this.score += points;
        this.demolition = Math.min(100, this.demolition + points * 0.02);
        if (points >= 40) this.floater(event.x, event.y - 16, `+${points}`, '#ffd34d');
      }
      this.burst(event.x, event.y, 4, '#c9b896', 130, 0.5, 320, 3);
      // Hard landings kick up a proper dust cloud, so the ground itself
      // reacts to force instead of only the parts.
      if ((event.a.isStatic || event.b.isStatic) && event.speed > 200) {
        this.burst(event.x, Math.min(event.y, GROUND_Y - 6), 10, '#d8c9a8', 170, 0.7, 260, 5);
      }
      for (const body of [event.a, event.b]) {
        if (body.isStatic) continue;
        hardestHit.set(body, Math.max(hardestHit.get(body) || 0, event.speed));
        if (body.tnt && event.speed > 260) exploded.push(body);
      }
    }
    for (const [body, speed] of hardestHit) body.damage += speed * 0.07;
    for (const body of exploded) {
      if (this.bodies.includes(body)) allEvents.push(this.explode(body.x, body.y, 230, 24, body));
    }

    // Broken parts crumble into debris.
    for (const body of [...this.bodies]) {
      if (body.damage > body.hp) {
        this.burst(body.x, body.y, 16, '#c98d4b', 240, 0.9, 500, 5);
        this.score += 60;
        this.floater(body.x, body.y - 20, '+60 SMASHED', '#ffb02e');
        this.removeBody(body);
      }
    }

    // Particles, floaters, shockwaves, trails.
    for (const p of this.particles) {
      p.life -= dt;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const f of this.floaters) { f.life -= dt; f.y -= 34 * dt; }
    this.floaters = this.floaters.filter((f) => f.life > 0);
    for (const s of this.shockwaves) { s.life -= dt; s.r += (s.maxR - s.r) * 9 * dt; }
    this.shockwaves = this.shockwaves.filter((s) => s.life > 0);
    for (const body of this.bodies) {
      if (body.part === 'ball' && Math.hypot(body.vx, body.vy) > 320) {
        body.trail.push({ x: body.x, y: body.y });
        if (body.trail.length > 26) body.trail.shift();
      } else if (body.trail.length > 0) body.trail.shift();
    }
    this.shake = Math.max(0, this.shake - 40 * dt);

    const challengeEvent = this.checkChallenge();
    if (challengeEvent) allEvents.push(challengeEvent);
    const puzzleEvent = this.checkEditorWin();
    if (puzzleEvent) allEvents.push(puzzleEvent);
    return allEvents;
  }
}
