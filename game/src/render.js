// TumbleWorks renderer: draws the workshop, every body with its material
// texture, joints, particles, shockwaves, trails, the hoop and ghost preview.
// Canvas 2D only; all art is procedural so the game needs no image files.

import { GROUND_Y, MATERIALS, PALETTE, WORLD_H, WORLD_W } from './config.js';
import { jointAnchors } from './physics.js';

export function drawWorld(ctx, world, view) {
  const shakeX = world.shake > 0 ? (Math.random() - 0.5) * world.shake : 0;
  const shakeY = world.shake > 0 ? (Math.random() - 0.5) * world.shake : 0;
  ctx.save();
  ctx.translate(shakeX, shakeY);
  drawBackground(ctx, world);
  drawGoalZone(ctx, world);
  drawGroundShadows(ctx, world);
  drawTrails(ctx, world, view);
  drawJoints(ctx, world);
  for (const body of world.bodies) drawBody(ctx, body, view);
  drawParticles(ctx, world);
  drawShockwaves(ctx, world);
  if (view.ghost) drawGhost(ctx, view.ghost);
  if (view.linkFrom) drawLinkPreview(ctx, view.linkFrom, view.mouse);
  if (view.dragTarget) drawDragLine(ctx, view.dragTarget, view.mouse);
  drawFloaters(ctx, world);
  ctx.restore();
}

function drawBackground(ctx, world) {
  // Sunset workshop: indigo zenith melting into orange at the horizon,
  // so every part pops against the sky even at thumbnail size.
  const gradient = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  gradient.addColorStop(0, PALETTE.skyTop);
  gradient.addColorStop(0.55, PALETTE.skyMid);
  gradient.addColorStop(1, PALETTE.skyBottom);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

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
  // widening toward the horizon. The one motif that is ours.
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
  if (world.challenge === 'bridge') {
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
    } else if (joint.kind === 'weld') {
      ctx.fillStyle = PALETTE.weld;
      ctx.beginPath(); ctx.arc(pa.x, pa.y, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7a4d00';
      ctx.beginPath(); ctx.arc(pa.x, pa.y, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }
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
