// TumbleWorks renderer: draws the workshop, every body with its material
// texture, joints, particles, shockwaves, trails, the hoop and ghost preview.
// Canvas 2D only; all art is procedural so the game needs no image files.

import { GROUND_Y, MATERIALS, PALETTE, WORLD_H, WORLD_W } from './config.js';
import { jointAnchors } from './physics.js';

export function drawWorld(ctx, world, view) {
  view.time = world.time; // drives fan blades and other small animations
  const shakeX = world.shake > 0 ? (Math.random() - 0.5) * world.shake : 0;
  const shakeY = world.shake > 0 ? (Math.random() - 0.5) * world.shake : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawBackground(ctx, world);
  drawGoalZone(ctx, world);
  drawGroundShadows(ctx, world);
  drawTrails(ctx, world, view);
  drawJoints(ctx, world);
  // Motion echoes: ghost copies of a body at earlier angles, so a
  // frozen frame still reads as movement.
  if (world.echoes) {
    for (const echo of world.echoes) {
      ctx.save();
      ctx.globalAlpha = echo.alpha;
      drawBody(ctx, { ...echo.body, angle: echo.body.angle + echo.dAngle }, view);
      // A streak from the ghost to the real body sells the motion.
      ctx.strokeStyle = 'rgba(255,240,200,0.8)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(echo.body.x, echo.body.y);
      ctx.lineTo(echo.body.x + Math.sin(echo.dAngle) * 40, echo.body.y - Math.abs(echo.dAngle) * 30);
      ctx.stroke();
      ctx.restore();
    }
  }
  for (const body of world.bodies) drawBody(ctx, body, view);
  drawWater(ctx, world);
  drawParticles(ctx, world);
  drawShockwaves(ctx, world);
  if (view.ghost) drawGhost(ctx, view.ghost);
  if (view.linkFrom) drawLinkPreview(ctx, view.linkFrom, view.mouse);
  if (view.dragTarget) drawDragLine(ctx, view.dragTarget, view.mouse);
  drawFloaters(ctx, world);
  ctx.restore();
  // A soft vignette frames the workshop and keeps the eye on the action.
  const vignette = ctx.createRadialGradient(WORLD_W / 2, WORLD_H / 2, WORLD_H * 0.42, WORLD_W / 2, WORLD_H / 2, WORLD_W * 0.72);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(6,4,18,0.34)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
}

function drawBackground(ctx, world) {
  // Sunset workshop: indigo zenith melting into orange at the horizon,
  // so every part pops against the sky even at thumbnail size. Night
  // mode swaps in a deep indigo sky, stars and a crescent moon.
  const gradient = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  if (world.night) {
    gradient.addColorStop(0, '#0a1030');
    gradient.addColorStop(0.55, '#1b2450');
    gradient.addColorStop(1, '#3a2f5e');
  } else {
    gradient.addColorStop(0, PALETTE.skyTop);
    gradient.addColorStop(0.55, PALETTE.skyMid);
    gradient.addColorStop(1, PALETTE.skyBottom);
  }
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  if (world.night) {
    // Deterministic star field (seeded positions, no Math.random so
    // screenshots stay reproducible) plus a crescent moon.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 90; i++) {
      const sx = (i * 137.5) % WORLD_W;
      const sy = (i * 89.3) % (GROUND_Y - 180);
      const sr = 1 + ((i * 7) % 3) * 0.7;
      ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
    }
    ctx.save();
    ctx.shadowColor = '#cfe3f5';
    ctx.shadowBlur = 26;
    ctx.fillStyle = '#f4f1e8';
    ctx.beginPath(); ctx.arc(1050, 300, 46, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#141c44';
    ctx.beginPath(); ctx.arc(1072, 286, 40, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Low sun with a halo, top right.
  ctx.save();
  // Halftone print dots in the top-left sky: a comic-poster texture
  // that keeps the sunset from reading as a plain gradient.
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  for (let row = 0; row < 12; row++) {
    for (let col = 0; col < 20; col++) {
      const hx = 26 + col * 21 + (row % 2) * 10;
      const hy = 26 + row * 21;
      const hr = Math.max(0.6, 3.2 - (col + row) * 0.09);
      ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Striped retro sun: banded poster colours inside the disc, gaps
  // widening toward the horizon. The one motif that is ours. (Night
  // mode already drew its moon above.)
  if (!world.night) {
  ctx.shadowColor = '#ffd34d';
  ctx.shadowBlur = 28;
  ctx.fillStyle = '#ffe27a';
  ctx.beginPath(); ctx.arc(1050, 300, 52, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.save();
  ctx.beginPath(); ctx.arc(1050, 300, 52, 0, Math.PI * 2); ctx.clip();
  const bands = ['#fff3b0', '#ffe27a', '#ffd34d', '#ff9e4d', '#ff6b4a'];
  let bandY = 248;
  for (let i = 0; i < bands.length; i++) {
    const bandH = 15 - i * 1.6;
    ctx.fillStyle = bands[i];
    ctx.fillRect(998, bandY, 104, bandH);
    bandY += bandH + 2 + i * 1.8;
  }
  ctx.restore();
  }
  ctx.restore();

  // Chunky clouds.
  ctx.fillStyle = 'rgba(255,244,230,0.85)';
  for (const [cx, cy, s] of [[240, 110, 1], [640, 70, 0.7], [880, 170, 0.85]]) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, 70 * s, 24 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 42 * s, cy + 8 * s, 44 * s, 18 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 46 * s, cy + 6 * s, 48 * s, 20 * s, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Jagged mountain range with snow caps, the farthest layer.
  ctx.fillStyle = world.night ? 'rgba(20,26,64,0.9)' : 'rgba(88,64,140,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  const peaks = [[0, 0], [120, 210], [230, 90], [360, 260], [470, 120], [600, 240], [720, 80], [850, 230], [970, 110], [1090, 250], [1200, 130], [1280, 200]];
  for (const [px, ph] of peaks) ctx.lineTo(px, GROUND_Y - ph);
  ctx.lineTo(WORLD_W, GROUND_Y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(244,241,232,0.85)';
  for (const [px, ph] of peaks) {
    if (ph < 150) continue;
    ctx.beginPath();
    ctx.moveTo(px - 16, GROUND_Y - ph + 26);
    ctx.lineTo(px, GROUND_Y - ph);
    ctx.lineTo(px + 16, GROUND_Y - ph + 26);
    ctx.lineTo(px + 6, GROUND_Y - ph + 18);
    ctx.lineTo(px, GROUND_Y - ph + 26);
    ctx.lineTo(px - 6, GROUND_Y - ph + 18);
    ctx.closePath(); ctx.fill();
  }

  // Distant hill silhouettes, two depths.
  ctx.fillStyle = 'rgba(43,42,107,0.35)';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(260, GROUND_Y - 150, 560, GROUND_Y - 60);
  ctx.quadraticCurveTo(900, GROUND_Y - 170, WORLD_W, GROUND_Y - 70);
  ctx.lineTo(WORLD_W, GROUND_Y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(31,42,30,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, GROUND_Y);
  ctx.quadraticCurveTo(380, GROUND_Y - 80, 760, GROUND_Y - 30);
  ctx.quadraticCurveTo(1040, GROUND_Y - 95, WORLD_W, GROUND_Y - 40);
  ctx.lineTo(WORLD_W, GROUND_Y);
  ctx.closePath(); ctx.fill();

  // Faint blueprint grid over the sky.
  ctx.strokeStyle = PALETTE.grid;
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= WORLD_W; x += 40) { ctx.moveTo(x, 0); ctx.lineTo(x, GROUND_Y); }
  for (let y = 0; y <= GROUND_Y; y += 40) { ctx.moveTo(0, y); ctx.lineTo(WORLD_W, y); }
  ctx.stroke();

  // Height ruler so builds read at a glance.
  ctx.fillStyle = 'rgba(244,241,232,0.55)';
  ctx.font = '11px "Segoe UI", sans-serif';
  ctx.textAlign = 'left';
  for (let m = 2; m <= 16; m += 2) {
    const y = GROUND_Y - m * 40;
    ctx.fillRect(4, y, 14, 1);
    ctx.fillText(`${m}m`, 20, y + 3);
  }

  // Ground.
  ctx.fillStyle = PALETTE.ground;
  ctx.fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
  ctx.fillStyle = PALETTE.groundTop;
  ctx.fillRect(0, GROUND_Y, WORLD_W, 7);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let x = 10; x < WORLD_W; x += 90) ctx.fillRect(x, GROUND_Y + 22, 46, 5);
  // Grass tufts and pebbles along the ground line, seeded positions.
  ctx.strokeStyle = world.night ? 'rgba(90,160,110,0.7)' : 'rgba(46,120,60,0.9)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 46; i++) {
    const gx = (i * 97.3) % WORLD_W;
    const gh = 7 + ((i * 13) % 7);
    ctx.beginPath();
    ctx.moveTo(gx, GROUND_Y + 2); ctx.lineTo(gx - 3, GROUND_Y - gh);
    ctx.moveTo(gx + 4, GROUND_Y + 2); ctx.lineTo(gx + 5, GROUND_Y - gh - 3);
    ctx.moveTo(gx + 8, GROUND_Y + 2); ctx.lineTo(gx + 12, GROUND_Y - gh);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(120,110,95,0.8)';
  for (let i = 0; i < 26; i++) {
    const px = (i * 173.7) % WORLD_W;
    ctx.beginPath(); ctx.ellipse(px, GROUND_Y + 4, 5 + (i % 3) * 2, 3, 0, 0, Math.PI * 2); ctx.fill();
  }

  if (world.windX !== 0) {
    ctx.fillStyle = 'rgba(244,241,232,0.7)';
    ctx.font = 'bold 13px "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(world.windX > 0 ? 'WIND >>' : '<< WIND', WORLD_W - 12, 24);
  }
}

/** Soft shadows projected onto the ground plane: the cheapest way to
 * make weight read true. A part near the ground casts a dark, tight
 * shadow; the higher it flies, the wider and fainter the shadow gets. */
function drawGroundShadows(ctx, world) {
  ctx.save();
  for (const body of world.bodies) {
    if (body.isStatic || body.part === 'ground') continue;
    const reach = body.kind === 'circle' ? body.r : Math.max(body.w, body.h) / 2;
    const height = Math.max(0, GROUND_Y - (body.y + reach));
    const alpha = Math.max(0.05, 0.34 - height * 0.00055);
    const width = reach * (1.15 + height * 0.0012);
    ctx.fillStyle = `rgba(8,12,8,${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.ellipse(body.x, GROUND_Y + 9, width, Math.max(4, reach * 0.22), 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawGoalZone(ctx, world) {
  const editorZones = world.editor.zones && world.editor.zones.length ? world.editor.zones : (world.editor.zone ? [world.editor.zone] : []);
  for (const zone of editorZones) {
    // The level editor's puzzle goals: get a ball to rest inside one.
    ctx.save();
    ctx.translate(zone.x, zone.y);
    ctx.rotate(zone.angle || 0);
    ctx.fillStyle = world.editor.solved ? 'rgba(79,209,165,0.35)' : 'rgba(79,209,165,0.16)';
    ctx.fillRect(-zone.w / 2, -zone.h / 2, zone.w, zone.h);
    ctx.strokeStyle = '#4fd1a5';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 3;
    ctx.strokeRect(-zone.w / 2, -zone.h / 2, zone.w, zone.h);
    ctx.setLineDash([]);
    ctx.fillStyle = '#4fd1a5';
    ctx.font = 'bold 22px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(10,14,20,0.85)';
    ctx.lineWidth = 4;
    ctx.strokeText('PUZZLE GOAL', 0, -zone.h / 2 - 10);
    ctx.fillText('PUZZLE GOAL', 0, -zone.h / 2 - 10);
    ctx.restore();
  }
  if (world.challenge === 'bullseye' && world.targetZone) {
    const { x, w } = world.targetZone;
    ctx.save();
    ctx.fillStyle = 'rgba(255,93,93,0.14)';
    ctx.fillRect(x, GROUND_Y - 90, w, 90);
    ctx.strokeStyle = '#ff5d5d';
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    ctx.strokeRect(x, GROUND_Y - 90, w, 90);
    ctx.setLineDash([]);
    // Bullseye rings on the ground.
    const cx = x + w / 2;
    for (const [r, col] of [[52, '#f4f1e8'], [36, '#ff5d5d'], [20, '#f4f1e8'], [9, '#ff5d5d']]) {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.ellipse(cx, GROUND_Y - 4, r, r * 0.32, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ff5d5d';
    ctx.font = 'bold 24px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(10,14,20,0.85)';
    ctx.lineWidth = 4;
    ctx.strokeText('TARGET', cx, GROUND_Y - 104);
    ctx.fillText('TARGET', cx, GROUND_Y - 104);
    ctx.restore();
  }
  if (world.challenge === 'bridge' && !world.editor.active) {
    ctx.save();
    ctx.fillStyle = 'rgba(79,209,165,0.16)';
    ctx.fillRect(1000, GROUND_Y - 170, 270, 80);
    ctx.strokeStyle = PALETTE.goal;
    ctx.setLineDash([8, 6]);
    ctx.lineWidth = 2;
    ctx.strokeRect(1000, GROUND_Y - 170, 270, 80);
    ctx.setLineDash([]);
    ctx.fillStyle = PALETTE.goal;
    ctx.font = 'bold 24px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(10,14,20,0.85)';
    ctx.lineWidth = 4;
    ctx.strokeText('GOAL ZONE', 1135, GROUND_Y - 184);
    ctx.fillText('GOAL ZONE', 1135, GROUND_Y - 184);
    ctx.restore();
  }
  if (world.hoop) {
    const { x, y, r } = world.hoop;
    ctx.save();
    ctx.strokeStyle = PALETTE.goal;
    ctx.lineWidth = 11;
    ctx.shadowColor = PALETTE.goal;
    ctx.shadowBlur = 26;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = PALETTE.goal;
    ctx.font = 'bold 21px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(10,14,20,0.85)';
    ctx.lineWidth = 4;
    ctx.strokeText('HOOP', x, y - r - 12);
    ctx.fillText('HOOP', x, y - r - 12);
    ctx.restore();
  }
}

function drawTrails(ctx, world, view) {
  if (!view.trails) return;
  for (const body of world.bodies) {
    if (body.trail.length < 2) continue;
    // Two passes: a wide faint ribbon under a bright core, so a fast
    // part's path reads even when the scene is shrunk to a thumbnail.
    for (const [width, style] of [[10, 'rgba(255,180,60,0.30)'], [4.5, 'rgba(255,220,120,0.95)']]) {
      ctx.save();
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(body.trail[0].x, body.trail[0].y);
      for (const p of body.trail) ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawJoints(ctx, world) {
  for (const joint of world.joints) {
    if (joint.broken) continue;
    const { pa, pb } = jointAnchors(joint);
    ctx.save();
    if (joint.kind === 'rope') {
      // Strain tint: a rope under load warms from tan to orange to red,
      // so the player can see which connection is about to give.
      const dist = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      const stretch = dist - joint.restLength;
      ctx.strokeStyle = stretch > 12 ? '#e2543e' : stretch > 5 ? '#e8a34d' : PALETTE.rope;
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 4]);
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
    } else if (joint.kind === 'spring') {
      const springLen = Math.hypot(pb.x - pa.x, pb.y - pa.y);
      const ratio = joint.restLength > 0 ? springLen / joint.restLength : 1;
      ctx.strokeStyle = ratio > 1.6 ? '#e2543e' : ratio > 1.25 ? '#e8a34d' : PALETTE.spring;
      ctx.lineWidth = 4;
      const dx = pb.x - pa.x, dy = pb.y - pa.y;
      const dist = Math.hypot(dx, dy) || 1;
      const nx = -dy / dist, ny = dx / dist;
      ctx.beginPath();
      ctx.moveTo(pa.x, pa.y);
      const coils = 7;
      for (let i = 1; i < coils; i++) {
        const t = i / coils;
        const offset = (i % 2 === 0 ? -1 : 1) * 9;
        ctx.lineTo(pa.x + dx * t + nx * offset, pa.y + dy * t + ny * offset);
      }
      ctx.lineTo(pb.x, pb.y);
      ctx.stroke();
    } else if (joint.kind === 'piston') {
      // Hydraulic ram: fat cylinder barrel from A, bright rod to B.
      const dx = pb.x - pa.x, dy = pb.y - pa.y;
      const dist = Math.hypot(dx, dy) || 1;
      const mx = pa.x + dx * 0.55, my = pa.y + dy * 0.55;
      ctx.strokeStyle = '#5b7a99';
      ctx.lineWidth = 17;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(mx, my); ctx.stroke();
      ctx.strokeStyle = '#e8f2fb';
      ctx.lineWidth = 8;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      ctx.fillStyle = '#2e3d52';
      ctx.beginPath(); ctx.arc(pa.x, pa.y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(pb.x, pb.y, 7, 0, Math.PI * 2); ctx.fill();
    } else if (joint.kind === 'weld') {
      ctx.fillStyle = PALETTE.weld;
      ctx.beginPath(); ctx.arc(pa.x, pa.y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a4d00';
      ctx.beginPath(); ctx.arc(pa.x, pa.y, 2.5, 0, Math.PI * 2); ctx.fill();
    } else if (joint.kind === 'pulley') {
      // Rope over a fixed wheel: two segments meeting at the pulley.
      const P = joint.pulleyPoint;
      ctx.strokeStyle = PALETTE.rope;
      ctx.lineWidth = 3;
      ctx.setLineDash([7, 4]);
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(P.x, P.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#c9a227';
      ctx.strokeStyle = 'rgba(10,14,20,0.85)';
      ctx.beginPath(); ctx.arc(P.x, P.y, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1d2733';
      ctx.beginPath(); ctx.arc(P.x, P.y, 3.5, 0, Math.PI * 2); ctx.fill();
    } else if (joint.kind === 'slider') {
      // A rail with a sliding sleeve at its middle.
      ctx.strokeStyle = '#9fb4c7';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(pa.x, pa.y); ctx.lineTo(pb.x, pb.y); ctx.stroke();
      const mx = (pa.x + pb.x) / 2, my = (pa.y + pb.y) / 2;
      ctx.fillStyle = '#5b7d99';
      ctx.strokeStyle = 'rgba(10,14,20,0.85)';
      ctx.lineWidth = 2;
      ctx.fillRect(mx - 11, my - 11, 22, 22);
      ctx.strokeRect(mx - 11, my - 11, 22, 22);
    } else if (joint.kind === 'hinge') {
      // A hinge is a pin in a ring: pinned, but free to rotate.
      ctx.strokeStyle = '#7fd4c1';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(pa.x, pa.y, 8, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#1d2733';
      ctx.beginPath(); ctx.arc(pa.x, pa.y, 3.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
}

/** Flood water: translucent body with a bright animated surface line. */
function drawWater(ctx, world) {
  if (world.waterY == null) return;
  const y = world.waterY;
  ctx.save();
  ctx.fillStyle = 'rgba(46,140,220,0.35)';
  ctx.fillRect(0, y, WORLD_W, GROUND_Y - y + 8);
  ctx.strokeStyle = 'rgba(180,230,255,0.9)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let x = 0; x <= WORLD_W; x += 16) {
    const wy = y + Math.sin(x * 0.05 + world.time * 2.2) * 3;
    if (x === 0) ctx.moveTo(x, wy); else ctx.lineTo(x, wy);
  }
  ctx.stroke();
  ctx.restore();
}

function drawBody(ctx, body, view) {
  if (body.part === 'ground') return; // ground is part of the background
  const material = MATERIALS[body.material] || MATERIALS.wood;
  ctx.save();
  ctx.translate(body.x, body.y);
  ctx.rotate(body.angle);

  // The golden crate glows so the goal object is unmissable.
  if (body.golden) { ctx.shadowColor = '#ffd700'; ctx.shadowBlur = 22; }
  if (body.kind === 'circle') drawCircleBody(ctx, body, material);
  else drawBoxBody(ctx, body, material);
  ctx.shadowBlur = 0;

  // Fans get a spinning blade behind a grill; magnets get the classic
  // red-and-white horseshoe so their job reads at a glance.
  if (body.fan) {
    const r = body.w / 2 - 6;
    ctx.save();
    ctx.fillStyle = '#22303f';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.rotate((view.time || 0) * 9);
    ctx.fillStyle = '#cfe3f5';
    for (let i = 0; i < 3; i++) {
      ctx.rotate((Math.PI * 2) / 3);
      ctx.beginPath();
      ctx.ellipse(r * 0.55, 0, r * 0.5, r * 0.22, 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(10,14,20,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd34d';
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
  }
  if (body.sensor) {
    // A sensor ring: pulses when a part passes through it.
    const pulse = body.sensorFlash && (view.time || 0) - body.sensorFlash < 0.4;
    ctx.strokeStyle = pulse ? '#7dffb0' : '#3fae6a';
    ctx.lineWidth = pulse ? 6 : 3;
    ctx.beginPath(); ctx.arc(0, 0, body.r - 3, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = pulse ? '#7dffb0' : '#3fae6a';
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
  }
  if (body.portal) {
    // A portal ring: orange and blue pairs, glowing core, rotating ticks.
    const color = body.portalSide ? '#54a0ff' : '#ff9f43';
    const spin = (view.time || 0) * 1.5;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.strokeStyle = color;
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(0, 0, body.r - 4, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.25;
    ctx.beginPath(); ctx.arc(0, 0, body.r - 8, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    for (let i = 0; i < 4; i++) {
      const a = spin + (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (body.r - 12), Math.sin(a) * (body.r - 12));
      ctx.lineTo(Math.cos(a) * (body.r - 2), Math.sin(a) * (body.r - 2));
      ctx.stroke();
    }
    ctx.restore();
  }
  if (body.rocket) {
    // A rocket thruster: white body, red nose and fins, live flame.
    const w = body.w / 2, h = body.h / 2;
    ctx.save();
    ctx.fillStyle = '#f4f1e8';
    ctx.strokeStyle = 'rgba(10,14,20,0.85)';
    ctx.lineWidth = 3;
    ctx.fillRect(-w, -h, body.w, body.h);
    ctx.strokeRect(-w, -h, body.w, body.h);
    ctx.fillStyle = '#e23b2e';
    ctx.beginPath();
    ctx.moveTo(w, -h); ctx.lineTo(w + 14, 0); ctx.lineTo(w, h); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillRect(-w, -h - 6, 12, 6);
    ctx.fillRect(-w, h, 12, 6);
    const flicker = 0.7 + 0.3 * Math.sin((view.time || 0) * 30 + body.x);
    ctx.fillStyle = '#ffb35c';
    ctx.beginPath();
    ctx.moveTo(-w, -h + 4); ctx.lineTo(-w - 26 * flicker, 0); ctx.lineTo(-w, h - 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3c4';
    ctx.beginPath();
    ctx.moveTo(-w, -h + 8); ctx.lineTo(-w - 14 * flicker, 0); ctx.lineTo(-w, h - 8); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  if (body.well) {
    // A gravity well: dark core with purple swirl rings.
    const spin = (view.time || 0) * 2;
    ctx.save();
    ctx.shadowColor = '#b388ff';
    ctx.shadowBlur = 20;
    ctx.fillStyle = '#1a1033';
    ctx.beginPath(); ctx.arc(0, 0, body.r - 6, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#b388ff';
    ctx.lineWidth = 4;
    for (let i = 0; i < 3; i++) {
      const a = spin + (i / 3) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(0, 0, body.r - 2 - i * 3, a, a + 1.6);
      ctx.stroke();
    }
    ctx.fillStyle = '#e6d5ff';
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  if (body.trampoline) {
    // A trampoline pad: striped spring bed on two legs.
    const w = body.w / 2, h = body.h / 2;
    ctx.save();
    ctx.fillStyle = '#e23b2e';
    ctx.strokeStyle = 'rgba(10,14,20,0.85)';
    ctx.lineWidth = 3;
    ctx.fillRect(-w, -h, body.w, body.h);
    ctx.strokeRect(-w, -h, body.w, body.h);
    ctx.fillStyle = '#f4f1e8';
    for (let i = 0; i < 5; i++) ctx.fillRect(-w + 8 + i * (body.w - 16) / 5, -h + 3, 10, body.h - 6);
    ctx.fillStyle = '#8a5a2b';
    ctx.fillRect(-w + 6, h, 8, 14);
    ctx.fillRect(w - 14, h, 8, 14);
    ctx.restore();
  }
  if (body.magnet) {
    const w = body.w / 2, h = body.h / 2;
    ctx.save();
    ctx.fillStyle = '#e23b2e';
    ctx.strokeStyle = 'rgba(10,14,20,0.85)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-w, h); ctx.lineTo(-w, -h + 10); ctx.quadraticCurveTo(-w, -h, -w + 10, -h);
    ctx.lineTo(w - 10, -h); ctx.quadraticCurveTo(w, -h, w, -h + 10); ctx.lineTo(w, h);
    ctx.lineTo(w - 13, h); ctx.lineTo(w - 13, -h + 13); ctx.lineTo(-w + 13, -h + 13); ctx.lineTo(-w + 13, h);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#f4f1e8';
    ctx.fillRect(-w, h - 11, 13, 11);
    ctx.fillRect(w - 13, h - 11, 13, 11);
    ctx.restore();
  }
  if (body.gear) {
    // Toothed drive wheel: eight chunky teeth around a brass rim, so
    // the spin reads even in a thumbnail.
    const r = body.r;
    ctx.save();
    ctx.fillStyle = '#c9a227';
    ctx.strokeStyle = 'rgba(10,14,20,0.85)';
    ctx.lineWidth = 3;
    for (let i = 0; i < 8; i++) {
      ctx.save();
      ctx.rotate((i / 8) * Math.PI * 2);
      ctx.fillRect(r - 6, -7, 12, 14);
      ctx.strokeRect(r - 6, -7, 12, 14);
      ctx.restore();
    }
    ctx.beginPath(); ctx.arc(0, 0, r - 2, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#7a5800';
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // Damage cracks on breakable parts.
  if (body.hp !== Infinity && body.damage > body.hp * 0.25) {
    ctx.strokeStyle = 'rgba(30,18,6,0.75)';
    ctx.lineWidth = 1.6;
    const w = body.kind === 'circle' ? body.r : body.w / 2;
    const h = body.kind === 'circle' ? body.r : body.h / 2;
    ctx.beginPath();
    ctx.moveTo(-w * 0.6, -h * 0.5); ctx.lineTo(-w * 0.1, 0); ctx.lineTo(-w * 0.45, h * 0.55);
    ctx.moveTo(w * 0.55, -h * 0.4); ctx.lineTo(w * 0.05, h * 0.1); ctx.lineTo(w * 0.5, h * 0.5);
    ctx.stroke();
  }
  ctx.restore();

  if (body.golden) {
    ctx.save();
    ctx.fillStyle = '#ffd34d';
    ctx.strokeStyle = 'rgba(10,14,20,0.85)';
    ctx.lineWidth = 3;
    ctx.font = 'bold 19px "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeText('★ GOLD', body.x, body.y - body.h / 2 - 12);
    ctx.fillText('★ GOLD', body.x, body.y - body.h / 2 - 12);
    ctx.restore();
  }

  // Speed streaks: fast parts drag short lines behind them so force and
  // direction read at a glance.
  const speed = Math.hypot(body.vx, body.vy);
  if (speed > 380) {
    const ux = body.vx / speed, uy = body.vy / speed;
    const reach = body.kind === 'circle' ? body.r : Math.max(body.w, body.h) / 2;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    for (const off of [-0.45, 0, 0.45]) {
      const px = body.x - uy * reach * off, py = body.y + ux * reach * off;
      ctx.beginPath();
      ctx.moveTo(px - ux * reach * 0.7, py - uy * reach * 0.7);
      ctx.lineTo(px - ux * (reach + 38), py - uy * (reach + 38));
      ctx.stroke();
    }
    ctx.restore();
  }
  void view;
}

function drawBoxBody(ctx, body, material) {
  const hw = body.w / 2, hh = body.h / 2;
  ctx.fillStyle = material.fill;
  ctx.fillRect(-hw, -hh, body.w, body.h);
  ctx.strokeStyle = material.edge;
  ctx.lineWidth = 4.6;
  ctx.strokeRect(-hw, -hh, body.w, body.h);

  if (body.tnt) {
    ctx.fillStyle = '#d63c2f';
    ctx.fillRect(-hw, -hh, body.w, body.h);
    ctx.fillStyle = '#f4f1e8';
    ctx.fillRect(-hw, -9, body.w, 18);
    ctx.fillStyle = '#8f1f14';
    ctx.font = `bold ${Math.max(11, body.w * 0.34)}px "Segoe UI", sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('TNT', 0, 5);
    ctx.strokeStyle = '#5d130c';
    ctx.strokeRect(-hw, -hh, body.w, body.h);
    return;
  }

  if (body.material === 'wood' || body.material === 'gold') {
    // Plank grain + cross brace for crates.
    ctx.strokeStyle = 'rgba(90,55,15,0.6)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-hw + 3, -hh * 0.35); ctx.lineTo(hw - 3, -hh * 0.35);
    ctx.moveTo(-hw + 3, hh * 0.35); ctx.lineTo(hw - 3, hh * 0.35);
    ctx.stroke();
    if (Math.abs(body.w - body.h) < 8) {
      ctx.beginPath();
      ctx.moveTo(-hw + 4, -hh + 4); ctx.lineTo(hw - 4, hh - 4);
      ctx.moveTo(hw - 4, -hh + 4); ctx.lineTo(-hw + 4, hh - 4);
      ctx.stroke();
    }
  } else if (body.material === 'steel' || body.material === 'stone') {
    ctx.fillStyle = 'rgba(20,28,38,0.65)';
    for (const [rx, ry] of [[-hw + 8, -hh + 8], [hw - 8, -hh + 8], [-hw + 8, hh - 8], [hw - 8, hh - 8]]) {
      ctx.beginPath(); ctx.arc(rx, ry, 3.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.fillRect(-hw, -hh, body.w, 4);
  } else if (body.material === 'ice') {
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath();
    ctx.moveTo(-hw + 5, hh - 6); ctx.lineTo(-hw * 0.2, -hh + 6); ctx.lineTo(hw * 0.15, -hh + 6); ctx.lineTo(-hw * 0.45, hh - 6);
    ctx.closePath(); ctx.fill();
  } else if (body.material === 'rubber') {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(-hw, -hh, body.w, 5);
  }
}

function drawCircleBody(ctx, body, material) {
  const r = body.r;
  if (body.balloon) {
    ctx.fillStyle = '#ff7eb6';
    ctx.beginPath(); ctx.ellipse(0, -2, r * 0.92, r * 1.05, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.beginPath(); ctx.ellipse(-r * 0.32, -r * 0.42, r * 0.22, r * 0.34, -0.4, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#c24d84';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(0, -2, r * 0.92, r * 1.05, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#c24d84';
    ctx.beginPath(); ctx.moveTo(-4, r * 1.02); ctx.lineTo(4, r * 1.02); ctx.lineTo(0, r * 1.22); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(40,30,20,0.7)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(0, r * 1.22); ctx.quadraticCurveTo(6, r * 1.5, 0, r * 1.8); ctx.stroke();
    return;
  }
  if (body.wheel) {
    ctx.fillStyle = '#39424e';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#aebfd2';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#5d6d80';
    ctx.lineWidth = 4;
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9); ctx.stroke();
    }
    ctx.fillStyle = '#2c3540';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2); ctx.fill();
    return;
  }
  ctx.fillStyle = material.fill;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = material.edge;
  ctx.lineWidth = 4.6;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.45)';
  ctx.beginPath(); ctx.ellipse(-r * 0.35, -r * 0.4, r * 0.24, r * 0.16, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(0, 0, r * 0.62, 0.3, 2.4); ctx.stroke();
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    ctx.restore();
  }
}

function drawShockwaves(ctx, world) {
  for (const s of world.shockwaves) {
    const fade = Math.max(0, s.life / s.maxLife);
    ctx.save();
    // Hot flash at the centre while the ring is young, then the ring alone.
    // The blast is the one effect allowed to outshine everything else.
    if (fade > 0.45) {
      ctx.globalAlpha = Math.min(0.95, (fade - 0.45) * 1.6);
      ctx.fillStyle = '#ffb35c';
      ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(10, s.r * 0.78), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff6e0';
      ctx.beginPath(); ctx.arc(s.x, s.y, Math.max(5, s.r * 0.34), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = fade * 0.95;
    ctx.strokeStyle = '#ffd9a0';
    ctx.lineWidth = 9;
    ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

function drawGhost(ctx, ghost) {
  // Snap cell highlight: the 22px grid cell the part will land in, so
  // precise placement reads before the click.
  if (ghost.snapped) {
    ctx.save();
    ctx.fillStyle = 'rgba(20,224,200,0.18)';
    ctx.strokeStyle = 'rgba(20,224,200,0.7)';
    ctx.lineWidth = 1.5;
    ctx.fillRect(ghost.x - 11, ghost.y - 11, 22, 22);
    ctx.strokeRect(ghost.x - 11, ghost.y - 11, 22, 22);
    ctx.restore();
  }
  ctx.save();
  ctx.translate(ghost.x, ghost.y);
  ctx.rotate(ghost.angle || 0);
  ctx.fillStyle = PALETTE.ghost;
  ctx.strokeStyle = '#14e0c8';
  ctx.lineWidth = 4.5;
  ctx.setLineDash([8, 4]);
  if (ghost.kind === 'circle') {
    ctx.beginPath(); ctx.arc(0, 0, ghost.r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  } else {
    ctx.fillRect(-ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h);
    ctx.strokeRect(-ghost.w / 2, -ghost.h / 2, ghost.w, ghost.h);
  }
  ctx.restore();

  // Rotation readout: the exact angle the part will be placed at.
  const degrees = Math.round((((ghost.angle || 0) * 180) / Math.PI) % 360 + 360) % 360;
  const reach = ghost.kind === 'circle' ? ghost.r : Math.max(ghost.w, ghost.h) / 2;
  ctx.save();
  ctx.font = 'bold 20px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(10,14,20,0.9)';
  ctx.lineWidth = 4.5;
  ctx.fillStyle = '#ffffff';
  const label = `${degrees}°`;
  ctx.strokeText(label, ghost.x, ghost.y - reach - 10);
  ctx.fillText(label, ghost.x, ghost.y - reach - 10);
  ctx.restore();
}

function drawLinkPreview(ctx, fromBody, mouse) {
  ctx.save();
  ctx.strokeStyle = PALETTE.weld;
  ctx.lineWidth = 2;
  ctx.setLineDash([5, 5]);
  ctx.beginPath(); ctx.moveTo(fromBody.x, fromBody.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
  ctx.restore();
}

function drawDragLine(ctx, body, mouse) {
  ctx.save();
  ctx.strokeStyle = 'rgba(79,209,165,0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath(); ctx.moveTo(body.x, body.y); ctx.lineTo(mouse.x, mouse.y); ctx.stroke();
  ctx.fillStyle = '#4fd1a5';
  ctx.beginPath(); ctx.arc(mouse.x, mouse.y, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawFloaters(ctx, world) {
  ctx.save();
  ctx.font = 'bold 24px "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  // Only the freshest dozen: a wall of tiny numbers reads as noise.
  for (const f of world.floaters.slice(-12)) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
    ctx.fillStyle = f.color;
    ctx.strokeStyle = 'rgba(10,14,20,0.8)';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
}
