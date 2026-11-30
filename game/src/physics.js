// TumbleWorks rigid-body physics: circles and oriented boxes, impulse solver
// with friction and restitution, distance/spring/weld joints, sleeping.
// Written from scratch for this game; no library. Units are pixels and seconds.

import { MATERIALS, RESTITUTION_CUTOFF, SLEEP_FRAMES, SLEEP_SPEED, SOLVER_ITERATIONS } from './config.js';

let nextId = 1;

export function resetBodyIds() {
  nextId = 1;
}

function bodyMass(kind, w, h, r, density) {
  if (kind === 'circle') return Math.PI * r * r * density;
  return w * h * density;
}

function bodyInertia(kind, w, h, r, mass) {
  if (kind === 'circle') return 0.5 * mass * r * r;
  return (mass * (w * w + h * h)) / 12;
}

/** Create a body. opts: {kind,x,y,w,h,r,angle,material,isStatic,part,tnt,balloon,wheel,golden} */
export function createBody(opts) {
  const material = MATERIALS[opts.material] || MATERIALS.wood;
  const kind = opts.kind;
  const mass = opts.isStatic ? 0 : bodyMass(kind, opts.w || 0, opts.h || 0, opts.r || 0, material.density);
  const inertia = opts.isStatic ? 0 : bodyInertia(kind, opts.w || 0, opts.h || 0, opts.r || 0, mass);
  return {
    id: nextId++,
    kind,
    x: opts.x, y: opts.y,
    vx: opts.vx || 0, vy: opts.vy || 0,
    angle: opts.angle || 0, av: 0,
    w: opts.w || 0, h: opts.h || 0, r: opts.r || 0,
    material: opts.material || 'wood',
    friction: material.friction,
    restitution: material.restitution,
    mass, invMass: mass > 0 ? 1 / mass : 0,
    inertia, invInertia: inertia > 0 ? 1 / inertia : 0,
    isStatic: !!opts.isStatic,
    part: opts.part || kind,
    tnt: !!opts.tnt,
    balloon: !!opts.balloon,
    wheel: !!opts.wheel,
    fan: !!opts.fan,
    magnet: !!opts.magnet,
    gear: !!opts.gear,
    sensor: !!opts.sensor,
    portal: !!opts.portal,
    trampoline: !!opts.trampoline,
    rocket: !!opts.rocket,
    well: !!opts.well,
    portalPair: opts.portalPair,
    portalSide: opts.portalSide,
    gearDir: opts.gearDir || 1, // gear spin direction, flipped by clicking it
    gearSpeed: opts.gearSpeed || 5, // gear spin rate, tuned with the wheel
    golden: !!opts.golden,
    motor: 0, // wheel drive torque, set by input
    hp: material.breakable ? 950 : Infinity,
    damage: 0,
    sleeping: false,
    sleepCounter: 0,
    bornAt: 0,
    trail: [],
  };
}

export function bodyCorners(body) {
  const cos = Math.cos(body.angle), sin = Math.sin(body.angle);
  const hw = body.w / 2, hh = body.h / 2;
  return [
    { x: body.x + (-hw * cos - -hh * sin), y: body.y + (-hw * sin + -hh * cos) },
    { x: body.x + (hw * cos - -hh * sin), y: body.y + (hw * sin + -hh * cos) },
    { x: body.x + (hw * cos - hh * sin), y: body.y + (hw * sin + hh * cos) },
    { x: body.x + (-hw * cos - hh * sin), y: body.y + (-hw * sin + hh * cos) },
  ];
}

export function pointVelocity(body, px, py) {
  const rx = px - body.x, ry = py - body.y;
  return { x: body.vx - body.av * ry, y: body.vy + body.av * rx };
}

function applyImpulse(body, ix, iy, px, py) {
  if (body.isStatic) return;
  body.vx += ix * body.invMass;
  body.vy += iy * body.invMass;
  const rx = px - body.x, ry = py - body.y;
  body.av += (rx * iy - ry * ix) * body.invInertia;
}

function wake(body) {
  body.sleeping = false;
  body.sleepCounter = 0;
}

// ---------- collision detection ----------

function collideCircles(a, b, out) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const distSq = dx * dx + dy * dy;
  const radius = a.r + b.r;
  if (distSq >= radius * radius) return;
  const dist = Math.sqrt(distSq) || 0.0001;
  const nx = dx / dist, ny = dy / dist;
  out.push({ a, b, nx, ny, depth: radius - dist, px: a.x + nx * a.r, py: a.y + ny * a.r });
}

function collideCircleBox(circle, box, out, flip) {
  const cos = Math.cos(-box.angle), sin = Math.sin(-box.angle);
  const dx = circle.x - box.x, dy = circle.y - box.y;
  const localX = dx * cos - dy * sin;
  const localY = dx * sin + dy * cos;
  const hw = box.w / 2, hh = box.h / 2;
  const clampedX = Math.max(-hw, Math.min(hw, localX));
  const clampedY = Math.max(-hh, Math.min(hh, localY));
  const inside = clampedX === localX && clampedY === localY;
  let nxLocal, nyLocal, depth, contactLocalX, contactLocalY;
  if (inside) {
    // Circle centre inside the box: push out along the shallowest face.
    const penX = hw - Math.abs(localX), penY = hh - Math.abs(localY);
    if (penX < penY) {
      nxLocal = localX >= 0 ? 1 : -1; nyLocal = 0; depth = penX + circle.r;
      contactLocalX = nxLocal * hw; contactLocalY = localY;
    } else {
      nxLocal = 0; nyLocal = localY >= 0 ? 1 : -1; depth = penY + circle.r;
      contactLocalX = localX; contactLocalY = nyLocal * hh;
    }
  } else {
    const ddx = localX - clampedX, ddy = localY - clampedY;
    const distSq = ddx * ddx + ddy * ddy;
    if (distSq >= circle.r * circle.r) return;
    const dist = Math.sqrt(distSq) || 0.0001;
    nxLocal = ddx / dist; nyLocal = ddy / dist; depth = circle.r - dist;
    contactLocalX = clampedX; contactLocalY = clampedY;
  }
  const cosB = Math.cos(box.angle), sinB = Math.sin(box.angle);
  // (nx, ny) points from the box surface toward the circle centre. The solver
  // expects every contact normal to point from body a to body b, so when the
  // circle is body a the normal must be negated.
  let nx = nxLocal * cosB - nyLocal * sinB;
  let ny = nxLocal * sinB + nyLocal * cosB;
  const px = box.x + contactLocalX * cosB - contactLocalY * sinB;
  const py = box.y + contactLocalX * sinB + contactLocalY * cosB;
  if (flip) out.push({ a: box, b: circle, nx, ny, depth, px, py });
  else out.push({ a: circle, b: box, nx: -nx, ny: -ny, depth, px, py });
}

function projectOnto(corners, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const c of corners) {
    const p = c.x * ax + c.y * ay;
    if (p < min) min = p;
    if (p > max) max = p;
  }
  return { min, max };
}

function pointInBox(px, py, box) {
  const cos = Math.cos(-box.angle), sin = Math.sin(-box.angle);
  const dx = px - box.x, dy = py - box.y;
  const lx = dx * cos - dy * sin, ly = dx * sin + dy * cos;
  return Math.abs(lx) <= box.w / 2 && Math.abs(ly) <= box.h / 2;
}

function collideBoxes(a, b, out) {
  const cornersA = bodyCorners(a), cornersB = bodyCorners(b);
  const axes = [];
  for (const body of [a, b]) {
    const cos = Math.cos(body.angle), sin = Math.sin(body.angle);
    axes.push({ x: cos, y: sin }, { x: -sin, y: cos });
  }
  let bestDepth = Infinity, bestNx = 0, bestNy = 0;
  for (const axis of axes) {
    const pa = projectOnto(cornersA, axis.x, axis.y);
    const pb = projectOnto(cornersB, axis.x, axis.y);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap <= 0) return;
    if (overlap < bestDepth) {
      bestDepth = overlap;
      const sign = (b.x - a.x) * axis.x + (b.y - a.y) * axis.y >= 0 ? 1 : -1;
      bestNx = axis.x * sign; bestNy = axis.y * sign;
    }
  }
  // Contact points: vertices of each box inside the other.
  const points = [];
  for (const c of cornersA) if (pointInBox(c.x, c.y, b)) points.push(c);
  for (const c of cornersB) if (pointInBox(c.x, c.y, a)) points.push(c);
  if (points.length === 0) points.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  // Keep every contact point: truncating to an odd count makes stacked
  // boxes walk sideways from asymmetric torque.
  for (const p of points) {
    out.push({ a, b, nx: bestNx, ny: bestNy, depth: bestDepth, px: p.x, py: p.y });
  }
}

function detectCollisions(bodies) {
  const contacts = [];
  for (let i = 0; i < bodies.length; i++) {
    for (let j = i + 1; j < bodies.length; j++) {
      const a = bodies[i], b = bodies[j];
      if (a.isStatic && b.isStatic) continue;
      if (a.portal || b.portal) continue; // portals are gates, not solids
      if (a.sensor || b.sensor) continue; // sensor rings are passed through
      // Cheap broad-phase: bounding circles.
      const ra = a.kind === 'circle' ? a.r : Math.hypot(a.w, a.h) / 2;
      const rb = b.kind === 'circle' ? b.r : Math.hypot(b.w, b.h) / 2;
      const dx = b.x - a.x, dy = b.y - a.y;
      if (dx * dx + dy * dy > (ra + rb) * (ra + rb)) continue;
      if (a.kind === 'circle' && b.kind === 'circle') collideCircles(a, b, contacts);
      else if (a.kind === 'circle') collideCircleBox(a, b, contacts, false);
      else if (b.kind === 'circle') collideCircleBox(b, a, contacts, true);
      else collideBoxes(a, b, contacts);
    }
  }
  return contacts;
}

// ---------- solver ----------

function solveContact(contact, events, dt) {
  const { a, b, nx, ny, px, py } = contact;
  const va = pointVelocity(a, px, py), vb = pointVelocity(b, px, py);
  const rvx = vb.x - va.x, rvy = vb.y - va.y;
  const vn = rvx * nx + rvy * ny;

  const raX = px - a.x, raY = py - a.y, rbX = px - b.x, rbY = py - b.y;
  const raCrossN = raX * ny - raY * nx, rbCrossN = rbX * ny - rbY * nx;
  const invMassSum = a.invMass + b.invMass
    + raCrossN * raCrossN * a.invInertia + rbCrossN * rbCrossN * b.invInertia;
  if (invMassSum === 0) return;

  // Baumgarte bias: penetration asks for a separating velocity, so stacks
  // push themselves out instead of sinking a little deeper every step.
  const bias = (0.2 / dt) * Math.max(0, contact.depth - 0.3);
  if (vn > bias) return; // already separating faster than the bias asks
  const restitution = vn < -RESTITUTION_CUTOFF ? Math.min(a.restitution, b.restitution) : 0;
  const jn = (-(1 + restitution) * vn + bias) / invMassSum;
  if (jn <= 0) return;
  applyImpulse(a, -jn * nx, -jn * ny, px, py);
  applyImpulse(b, jn * nx, jn * ny, px, py);

  // Friction along the tangent.
  const tx = -ny, ty = nx;
  const va2 = pointVelocity(a, px, py), vb2 = pointVelocity(b, px, py);
  const vt = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
  const raCrossT = raX * ty - raY * tx, rbCrossT = rbX * ty - rbY * tx;
  const invMassSumT = a.invMass + b.invMass
    + raCrossT * raCrossT * a.invInertia + rbCrossT * rbCrossT * b.invInertia;
  if (invMassSumT > 0) {
    const mu = Math.sqrt(a.friction * b.friction);
    let jt = -vt / invMassSumT;
    const maxFriction = mu * jn;
    jt = Math.max(-maxFriction, Math.min(maxFriction, jt));
    applyImpulse(a, -jt * tx, -jt * ty, px, py);
    applyImpulse(b, jt * tx, jt * ty, px, py);
  }

  if (events && -vn > 140) {
    events.push({ type: 'impact', a, b, speed: -vn, x: px, y: py, impulse: jn });
  }
}

function positionalCorrection(contact) {
  const { a, b, nx, ny, depth } = contact;
  const slop = 0.3, percent = 0.85;
  const totalInv = a.invMass + b.invMass;
  if (totalInv === 0 || depth <= slop) return;
  const magnitude = ((depth - slop) * percent) / totalInv;
  if (!a.isStatic) { a.x -= nx * magnitude * a.invMass; a.y -= ny * magnitude * a.invMass; }
  if (!b.isStatic) { b.x += nx * magnitude * b.invMass; b.y += ny * magnitude * b.invMass; }
}

// ---------- joints ----------

export function createJoint(kind, a, b, opts = {}) {
  const anchorA = opts.anchorA || { x: a.x, y: a.y };
  const anchorB = opts.anchorB || { x: b.x, y: b.y };
  const dx = anchorB.x - anchorA.x, dy = anchorB.y - anchorA.y;
  return {
    id: nextId++,
    kind, // 'rope' | 'spring' | 'weld'
    a, b,
    localA: toLocal(a, anchorA.x, anchorA.y),
    localB: toLocal(b, anchorB.x, anchorB.y),
    // A pulley runs over a fixed point above the midpoint: the total
    // rope length over the wheel stays constant, so one side's fall
    // lifts the other.
    pulleyPoint: kind === 'pulley'
      ? (opts.pulleyPoint || { x: (anchorA.x + anchorB.x) / 2, y: Math.min(anchorA.y, anchorB.y) - 120 })
      : null,
    // A slider (prismatic joint) lets its anchors glide along one
    // fixed axis and blocks every other relative motion.
    axis: kind === 'slider'
      ? (opts.axis || (() => { const d = Math.hypot(dx, dy); return d < 1 ? { x: 1, y: 0 } : { x: dx / d, y: dy / d }; })())
      : null,
    restLength: opts.restLength ?? (kind === 'pulley'
      ? Math.hypot(anchorA.x - ((opts.pulleyPoint || { x: (anchorA.x + anchorB.x) / 2 }).x), anchorA.y - ((opts.pulleyPoint || { y: Math.min(anchorA.y, anchorB.y) - 120 }).y))
        + Math.hypot(anchorB.x - ((opts.pulleyPoint || { x: (anchorA.x + anchorB.x) / 2 }).x), anchorB.y - ((opts.pulleyPoint || { y: Math.min(anchorA.y, anchorB.y) - 120 }).y))
      : Math.hypot(dx, dy)),
    stiffness: opts.stiffness ?? (kind === 'piston' ? 1.4 : 0.35),
    phase: (nextId % 7) * 0.9, // pistons pump out of sync with each other
    broken: false,
  };
}

function toLocal(body, wx, wy) {
  const cos = Math.cos(-body.angle), sin = Math.sin(-body.angle);
  const dx = wx - body.x, dy = wy - body.y;
  return { x: dx * cos - dy * sin, y: dx * sin + dy * cos };
}

function toWorld(body, local) {
  const cos = Math.cos(body.angle), sin = Math.sin(body.angle);
  return { x: body.x + local.x * cos - local.y * sin, y: body.y + local.x * sin + local.y * cos };
}

export function jointAnchors(joint) {
  return { pa: toWorld(joint.a, joint.localA), pb: toWorld(joint.b, joint.localB) };
}

function solveJoint(joint, dt, time = 0) {
  if (joint.broken) return;
  const { pa, pb } = jointAnchors(joint);
  const dx = pb.x - pa.x, dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy) || 0.0001;
  const nx = dx / dist, ny = dy / dist;

  if (joint.kind === 'spring' || joint.kind === 'piston') {
    // Hooke force along the axis, plus damping from relative velocity.
    // A piston is a spring whose rest length breathes in and out, so it
    // pumps like a hydraulic ram.
    const rest = joint.kind === 'piston'
      ? joint.restLength + Math.sin(time * 2.4 + (joint.phase || 0)) * 34
      : joint.restLength;
    const va = pointVelocity(joint.a, pa.x, pa.y), vb = pointVelocity(joint.b, pb.x, pb.y);
    const relVel = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
    const force = joint.stiffness * 900 * (dist - rest) + 6 * relVel;
    const ix = nx * force * dt, iy = ny * force * dt;
    applyImpulse(joint.a, ix, iy, pa.x, pa.y);
    applyImpulse(joint.b, -ix, -iy, pb.x, pb.y);
    return;
  }

  if (joint.kind === 'pulley') {
    const P = joint.pulleyPoint;
    const da = Math.hypot(pa.x - P.x, pa.y - P.y) || 0.0001;
    const db = Math.hypot(pb.x - P.x, pb.y - P.y) || 0.0001;
    const nax = (pa.x - P.x) / da, nay = (pa.y - P.y) / da;
    const nbx = (pb.x - P.x) / db, nby = (pb.y - P.y) / db;
    const va = pointVelocity(joint.a, pa.x, pa.y), vb = pointVelocity(joint.b, pb.x, pb.y);
    const relVel = va.x * nax + va.y * nay + vb.x * nbx + vb.y * nby;
    const error = da + db - joint.restLength;
    const invMassSum = joint.a.invMass + joint.b.invMass;
    if (invMassSum === 0) return;
    // Adaptive stiffness: firm when stretched far (heavy hoists),
    // gentle near rest length so free pulleys still swing naturally.
    const bias = Math.abs(error) > 20 ? 0.35 : 0.2;
    const lambda = -(relVel + (bias / dt) * error) / invMassSum;
    applyImpulse(joint.a, lambda * nax, lambda * nay, pa.x, pa.y);
    applyImpulse(joint.b, lambda * nbx, lambda * nby, pb.x, pb.y);
    return;
  }

  if (joint.kind === 'slider') {
    const axis = joint.axis;
    const va = pointVelocity(joint.a, pa.x, pa.y), vb = pointVelocity(joint.b, pb.x, pb.y);
    const relX = vb.x - va.x, relY = vb.y - va.y;
    const along = relX * axis.x + relY * axis.y;
    const perpX = relX - along * axis.x, perpY = relY - along * axis.y;
    const invMassSum = joint.a.invMass + joint.b.invMass;
    if (invMassSum === 0) return;
    const offX = (pb.x - pa.x) - ((pb.x - pa.x) * axis.x + (pb.y - pa.y) * axis.y) * axis.x;
    const offY = (pb.y - pa.y) - ((pb.x - pa.x) * axis.x + (pb.y - pa.y) * axis.y) * axis.y;
    const ix = -(perpX + (0.2 / dt) * offX) / invMassSum;
    const iy = -(perpY + (0.2 / dt) * offY) / invMassSum;
    applyImpulse(joint.a, -ix, -iy, pa.x, pa.y);
    applyImpulse(joint.b, ix, iy, pb.x, pb.y);
    return;
  }

  if (joint.kind === 'rope' && dist <= joint.restLength) return; // slack rope does nothing

  // Distance constraint (rope when taut) / point constraint (weld and
  // hinge; a hinge skips the weld's second axis so it can rotate).
  const error = (joint.kind === 'weld' || joint.kind === 'hinge') ? dist : dist - joint.restLength;
  const va = pointVelocity(joint.a, pa.x, pa.y), vb = pointVelocity(joint.b, pb.x, pb.y);
  const relVel = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
  const raX = pa.x - joint.a.x, raY = pa.y - joint.a.y;
  const rbX = pb.x - joint.b.x, rbY = pb.y - joint.b.y;
  const raCross = raX * ny - raY * nx, rbCross = rbX * ny - rbY * nx;
  const invMassSum = joint.a.invMass + joint.b.invMass
    + raCross * raCross * joint.a.invInertia + rbCross * rbCross * joint.b.invInertia;
  if (invMassSum === 0) return;
  const bias = (0.2 / dt) * error;
  const lambda = -(relVel + bias) / invMassSum;
  applyImpulse(joint.a, -lambda * nx, -lambda * ny, pa.x, pa.y);
  applyImpulse(joint.b, lambda * nx, lambda * ny, pb.x, pb.y);

  if (joint.kind === 'weld') {
    // Second axis so the weld holds like a rigid pin, not a hinge.
    const tx = -ny, ty = nx;
    const va2 = pointVelocity(joint.a, pa.x, pa.y), vb2 = pointVelocity(joint.b, pb.x, pb.y);
    const relVelT = (vb2.x - va2.x) * tx + (vb2.y - va2.y) * ty;
    const raCrossT = raX * ty - raY * tx, rbCrossT = rbX * ty - rbY * tx;
    const invMassSumT = joint.a.invMass + joint.b.invMass
      + raCrossT * raCrossT * joint.a.invInertia + rbCrossT * rbCrossT * joint.b.invInertia;
    if (invMassSumT > 0) {
      const lambdaT = -relVelT / invMassSumT;
      applyImpulse(joint.a, -lambdaT * tx, -lambdaT * ty, pa.x, pa.y);
      applyImpulse(joint.b, lambdaT * tx, lambdaT * ty, pb.x, pb.y);
    }
  }
}

/** Positional joint fix-up: pull stretched ropes (and welds) back to length. */
function positionalJointCorrection(joint) {
  if (joint.broken || joint.kind === 'spring' || joint.kind === 'piston') return;
  if (joint.kind === 'pulley') {
    const { pa, pb } = jointAnchors(joint);
    const P = joint.pulleyPoint;
    const da = Math.hypot(pa.x - P.x, pa.y - P.y) || 0.0001;
    const db = Math.hypot(pb.x - P.x, pb.y - P.y) || 0.0001;
    const error = da + db - joint.restLength;
    const totalInv = joint.a.invMass + joint.b.invMass;
    if (totalInv === 0) return;
    const correction = (error * 0.6) / totalInv;
    if (!joint.a.isStatic) { joint.a.x -= ((pa.x - P.x) / da) * correction * joint.a.invMass; joint.a.y -= ((pa.y - P.y) / da) * correction * joint.a.invMass; }
    if (!joint.b.isStatic) { joint.b.x -= ((pb.x - P.x) / db) * correction * joint.b.invMass; joint.b.y -= ((pb.y - P.y) / db) * correction * joint.b.invMass; }
    return;
  }
  if (joint.kind === 'slider') {
    // Only the perpendicular offset is corrected; travel along the
    // axis is free.
    const { pa, pb } = jointAnchors(joint);
    const axis = joint.axis;
    const along = (pb.x - pa.x) * axis.x + (pb.y - pa.y) * axis.y;
    const offX = (pb.x - pa.x) - along * axis.x;
    const offY = (pb.y - pa.y) - along * axis.y;
    const totalInv = joint.a.invMass + joint.b.invMass;
    if (totalInv === 0) return;
    const cx = (offX * 0.6) / totalInv, cy = (offY * 0.6) / totalInv;
    if (!joint.a.isStatic) { joint.a.x += cx * joint.a.invMass; joint.a.y += cy * joint.a.invMass; }
    if (!joint.b.isStatic) { joint.b.x -= cx * joint.b.invMass; joint.b.y -= cy * joint.b.invMass; }
    return;
  }
  const { pa, pb } = jointAnchors(joint);
  const dx = pb.x - pa.x, dy = pb.y - pa.y;
  const dist = Math.hypot(dx, dy) || 0.0001;
  const target = (joint.kind === 'weld' || joint.kind === 'hinge') ? 0 : joint.restLength;
  const error = dist - target;
  if (joint.kind === 'rope' && error <= 0) return;
  const totalInv = joint.a.invMass + joint.b.invMass;
  if (totalInv === 0) return;
  const nx = dx / dist, ny = dy / dist;
  const correction = (error * 0.6) / totalInv;
  if (!joint.a.isStatic) { joint.a.x += nx * correction * joint.a.invMass; joint.a.y += ny * correction * joint.a.invMass; }
  if (!joint.b.isStatic) { joint.b.x -= nx * correction * joint.b.invMass; joint.b.y -= ny * correction * joint.b.invMass; }
}

// ---------- world step ----------

/**
 * Advance all bodies by dt. env: {gravityX, gravityY, windX, bounds:{left,right,groundY}}
 * Returns impact events for sound/score/particles.
 */
export function stepPhysics(bodies, joints, dt, env) {
  const events = [];
  // A sleeping body joined to a moving one must wake, or the joint would
  // drag a frozen partner (a sleeping car chassis over rolling wheels).
  for (const joint of joints) {
    const speedA = Math.hypot(joint.a.vx, joint.a.vy) + Math.abs(joint.a.av) * 10;
    const speedB = Math.hypot(joint.b.vx, joint.b.vy) + Math.abs(joint.b.av) * 10;
    if (joint.a.sleeping && !joint.b.sleeping && speedB > 10) wake(joint.a);
    if (joint.b.sleeping && !joint.a.sleeping && speedA > 10) wake(joint.b);
  }
  for (const body of bodies) {
    if (body.isStatic || body.sleeping) continue;
    body.vx += (env.gravityX + env.windX * (body.balloon ? 2.2 : 0.25)) * dt;
    body.vy += env.gravityY * dt;
    if (body.balloon) {
      body.vy -= 2300 * dt; // buoyancy beats gravity, strong enough to lift a roped crate
      body.vx *= 1 - 0.6 * dt;
      body.vy *= 1 - 1.6 * dt;
    }
    if (env.waterY != null) {
      // Flood water: buoyancy by material density (wood and ice float,
      // steel and gold sink slowly) plus heavy drag while submerged.
      const radius = body.kind === 'circle' ? body.r : body.h / 2;
      const submerged = (body.y + radius - env.waterY) / (2 * radius);
      if (submerged > 0) {
        const frac = Math.min(1, submerged);
        const density = (MATERIALS[body.material] || MATERIALS.wood).density;
        body.vy -= env.gravityY * (0.0022 / density) * frac * dt;
        const drag = Math.min(0.85, 2.6 * dt * frac);
        body.vx *= 1 - drag;
        body.vy *= 1 - drag;
        body.av *= 1 - drag * 0.7;
        if (body.sleeping) wake(body);
      }
    }
    if (body.gear) {
      // A gear is a motorised toothed wheel: it spins at a steady rate
      // (direction flippable) and friction carries whatever touches
      // its teeth along.
      body.av = (body.gearSpeed || 5) * (body.gearDir || 1);
      body.sleepCounter = 0;
    }
    if (body.wheel && body.motor !== 0) {
      // Arcade drive: spin the wheel at a steady rate and push it forward.
      // (A pure torque increment loses to the friction solver, which cancels
      // the spin against a chassis that has not started moving yet.)
      body.av = body.motor * 16;
      body.vx += body.motor * 620 * dt;
      body.sleepCounter = 0;
    }
    // Gentle air drag keeps chaos fair.
    body.vx *= 1 - 0.02 * dt;
    body.vy *= 1 - 0.02 * dt;
    body.av *= 1 - 0.15 * dt;
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.av * dt;
  }

  for (let iter = 0; iter < SOLVER_ITERATIONS; iter++) {
    for (const joint of joints) solveJoint(joint, dt, env.time || 0);
    const contacts = detectCollisions(bodies);
    for (const contact of contacts) {
      // Wake a sleeping body when something awake touches it with any real
      // speed, then solve the contact normally: skipping contacts against
      // sleepers would let awake bodies fall through a sleeping stack.
      const relSpeed = Math.hypot(contact.b.vx - contact.a.vx, contact.b.vy - contact.a.vy);
      if (relSpeed > 8) {
        if (contact.a.sleeping && !contact.b.sleeping) wake(contact.a);
        if (contact.b.sleeping && !contact.a.sleeping) wake(contact.b);
      }
      solveContact(contact, iter === 0 ? events : null, dt);
    }
    if (iter === SOLVER_ITERATIONS - 1) {
      for (const contact of contacts) positionalCorrection(contact);
      for (const joint of joints) positionalJointCorrection(joint);
    }
  }

  // World bounds: floor and side walls as hard clamps with a soft bounce.
  for (const body of bodies) {
    if (body.isStatic) continue;
    const radius = body.kind === 'circle' ? body.r : Math.min(body.w, body.h) / 2;
    if (body.y + radius > env.bounds.groundY) {
      body.y = env.bounds.groundY - radius;
      if (body.vy > 0) body.vy = body.vy > RESTITUTION_CUTOFF ? -body.vy * body.restitution * 0.6 : 0;
      body.vx *= 1 - body.friction * 0.4;
      body.av *= 0.85;
    }
    if (body.x - radius < env.bounds.left) { body.x = env.bounds.left + radius; body.vx = Math.abs(body.vx) * 0.4; }
    if (body.x + radius > env.bounds.right) { body.x = env.bounds.right - radius; body.vx = -Math.abs(body.vx) * 0.4; }
    if (body.y < -400) { body.y = -400; body.vy = Math.max(body.vy, 0); }

    // Sleep bookkeeping.
    const speed = Math.hypot(body.vx, body.vy);
    if (speed < SLEEP_SPEED && Math.abs(body.av) < 0.08 && !body.balloon) {
      body.sleepCounter++;
      if (body.sleepCounter > SLEEP_FRAMES) { body.sleeping = true; body.vx = 0; body.vy = 0; body.av = 0; }
    } else {
      body.sleepCounter = 0;
    }
  }

  // Rockets: thrusters that push themselves (and whatever they are
  // welded to) along their facing direction, all the time.
  for (const body of bodies) {
    if (!body.rocket || body.isStatic) continue;
    const thrust = 3000;
    body.vx += Math.cos(body.angle) * thrust * dt;
    body.vy += Math.sin(body.angle) * thrust * dt;
    if (body.sleeping) wake(body);
  }

  // Fans, magnets and gravity wells: bolted parts that push or pull
  // nearby bodies, so players can build conveyors, wind tunnels,
  // magnetic cranes and orbital machines.
  for (const source of bodies) {
    if (!source.fan && !source.magnet && !source.well) continue;
    for (const body of bodies) {
      if (body.isStatic || body === source) continue;
      const dx = body.x - source.x, dy = body.y - source.y;
      const dist = Math.hypot(dx, dy) || 1;
      if (source.fan) {
        const range = 300;
        if (dist > range) continue;
        const fx = Math.cos(source.angle), fy = Math.sin(source.angle);
        const ahead = (dx * fx + dy * fy) / dist;
        if (ahead < 0.25) continue; // only blows forward
        const accel = 4600 * (1 - dist / range) * ahead; // strong enough to beat ground friction
        body.vx += fx * accel * dt;
        body.vy += fy * accel * dt;
        if (body.sleeping && accel > 60) wake(body);
      } else if (source.magnet) {
        const range = 280;
        if (dist > range) continue;
        if (body.material !== 'steel' && !body.golden) continue;
        const accel = 1500 * (1 - dist / range) + 250;
        body.vx -= (dx / dist) * accel * dt;
        body.vy -= (dy / dist) * accel * dt;
        if (body.sleeping) wake(body);
      } else if (source.well) {
        const range = 380;
        if (dist > range) continue;
        // Pulls every material, stronger the closer a body gets, with
        // a sideways swirl so loose parts orbit instead of just falling in.
        const accel = 2000 * (1 - dist / range) + 500;
        body.vx -= (dx / dist) * accel * dt;
        body.vy -= (dy / dist) * accel * dt;
        body.vx += (-dy / dist) * accel * 0.35 * dt;
        body.vy += (dx / dist) * accel * 0.35 * dt;
        if (body.sleeping) wake(body);
      }
    }
  }
  return events;
}

/** Radial explosion: impulse falls off with distance, breaks weak joints. */
export function applyExplosion(bodies, joints, x, y, radius, power) {
  for (const body of bodies) {
    if (body.isStatic) continue;
    const dx = body.x - x, dy = body.y - y;
    const dist = Math.hypot(dx, dy) || 1;
    if (dist > radius) continue;
    wake(body);
    const falloff = 1 - dist / radius;
    const impulse = power * falloff * body.mass;
    body.vx += (dx / dist) * impulse * body.invMass * 60;
    body.vy += (dy / dist) * impulse * body.invMass * 60 - falloff * 260;
    body.av += (dx > 0 ? 1 : -1) * falloff * 3.5;
    body.damage += falloff * 160;
  }
  for (const joint of joints) {
    const { pa } = jointAnchors(joint);
    if (Math.hypot(pa.x - x, pa.y - y) < radius * 0.7 && joint.kind !== 'weld') joint.broken = true;
  }
}

export function bodyAtPoint(bodies, x, y) {
  for (let i = bodies.length - 1; i >= 0; i--) {
    const body = bodies[i];
    if (body.isStatic) continue;
    if (body.kind === 'circle') {
      if (Math.hypot(body.x - x, body.y - y) <= body.r + 4) return body;
    } else if (pointInBox(x, y, body)) return body;
  }
  return null;
}
