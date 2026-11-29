// TumbleWorks world — the single owner of simulation state.
// Sections: body/joint storage and undo history · part spawning · preset
// delegation (builders live in presets.js) · the four scored challenges
// with star progression · explosions and TNT chain reactions · impact
// scoring, damage and demolition · particles, floaters and shockwaves.
// Physics integration lives in physics.js; drawing lives in render.js.

import { BASE_GRAVITY, CHALLENGES, GROUND_Y, MAX_BODIES, PARTS, STEP, SUBSTEPS, WORLD_W } from './config.js';
import { applyExplosion, createBody, createJoint, resetBodyIds, stepPhysics } from './physics.js';
import { makeRng, rngRange } from './rng.js';
import { buildBridge, buildCar, buildCastle, buildCatapult, buildDominoes, buildTower } from './presets.js';

export class World {
  constructor(seed = 1) {
    this.rng = makeRng(seed);
    // Star progression survives clears and resets within a session.
    this.stars = { topple: 0, bridge: 0, launch: 0, demolition: 0, skyhigh: 0, lifter: 0 };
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
      tnt: !!spec.tnt,
      balloon: !!spec.balloon,
      wheel: !!spec.wheel,
    });
    if (spec.tnt) body.hp = 60; // fragile: hard hits set it off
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
        tnt: b.tnt, balloon: b.balloon, wheel: b.wheel, golden: b.golden,
        hp: Number.isFinite(b.hp) ? b.hp : null, damage: b.damage,
      })),
      joints: this.joints
        .filter((j) => index.has(j.a.id) && index.has(j.b.id))
        .map((j) => ({
          kind: j.kind, a: index.get(j.a.id), b: index.get(j.b.id),
          localA: j.localA, localB: j.localB,
          restLength: j.restLength, stiffness: j.stiffness,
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
        tnt: s.tnt, balloon: s.balloon, wheel: s.wheel, golden: s.golden,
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
        restLength: j.restLength, stiffness: j.stiffness, broken: false,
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
    this.burst(x, y, 42, '#ffb02e', 520, 0.9, 350, 6);
    this.burst(x, y, 26, '#ff5d3c', 380, 1.1, 300, 5);
    this.burst(x, y, 18, '#8a939c', 180, 1.6, -60, 7);
    this.shockwaves.push({ x, y, r: 10, maxR: radius, life: 0.45, maxLife: 0.45 });
    this.shake = Math.min(18, this.shake + 12);
    this.demolition = Math.min(100, this.demolition + 6);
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

  runPreset(name) {
    if (name === 'tower') this.presetTower();
    else if (name === 'castle') this.presetCastle();
    else if (name === 'bridge') this.presetBridge();
    else if (name === 'catapult') this.presetCatapult();
    else if (name === 'car') this.presetCar();
    else if (name === 'dominoes') this.presetDominoes();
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
    if (this.challenge === 'skyhigh' && this.tallestBuild() >= 10) return this.completeChallenge();
    if (this.challenge === 'lifter' && this.liftCrate) {
      // Lifted clear of the ground and not just flung by an explosion.
      if (this.liftCrate.y < GROUND_Y - 200 && Math.abs(this.liftCrate.vy) < 450) return this.completeChallenge();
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
    const scaled = this.slowmo ? dt * 0.3 : dt;
    const sub = scaled / SUBSTEPS;
    const allEvents = [];
    for (let s = 0; s < SUBSTEPS; s++) {
      const events = stepPhysics(this.bodies, this.joints, sub, {
        gravityX: 0,
        gravityY: BASE_GRAVITY * this.gravityScale,
        windX: this.windX,
        bounds: { left: 6, right: WORLD_W - 6, groundY: GROUND_Y },
      });
      allEvents.push(...events);
      this.time += sub;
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
    return allEvents;
  }
}
