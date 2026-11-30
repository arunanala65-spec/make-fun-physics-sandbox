// TumbleWorks input: mouse tools (spawn with ghost preview + grid snap,
// grab-and-throw, rope/spring/weld linking, blast, erase) and keyboard
// (tool hotkeys, rotate, drive wheels, pause, slow-mo, undo, fire catapult).

import { PARTS } from './config.js';
import { bodyAtPoint } from './physics.js';

export class InputController {
  constructor(canvas, world, ui, sound) {
    this.canvas = canvas;
    this.world = world;
    this.ui = ui;
    this.sound = sound;
    this.mouse = { x: 640, y: 300, down: false };
    this.ghostAngle = 0;
    this.linkFrom = null;
    this.dragTarget = null;
    this.dragOffset = { x: 0, y: 0 };
    this.keys = new Set();
    this.transform = { scale: 1, ox: 0, oy: 0 };
    this.bind();
  }

  setTransform(scale, ox, oy) {
    this.transform = { scale, ox, oy };
  }

  toWorld(event) {
    const rect = this.canvas.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * this.canvas.width;
    const py = ((event.clientY - rect.top) / rect.height) * this.canvas.height;
    return {
      x: (px - this.transform.ox) / this.transform.scale,
      y: (py - this.transform.oy) / this.transform.scale,
    };
  }

  snapped(point) {
    if (!this.ui.snapEnabled()) return point;
    const grid = 22;
    return { x: Math.round(point.x / grid) * grid, y: Math.round(point.y / grid) * grid };
  }

  ghostSpec() {
    const tool = this.ui.tool;
    const spec = PARTS[tool];
    if (!spec) return null;
    const size = this.ui.sizeScale();
    const point = this.snapped(this.mouse);
    return {
      kind: spec.kind,
      x: point.x, y: point.y,
      w: spec.w ? spec.w * size : 0,
      h: spec.h ? spec.h * size : 0,
      r: spec.r ? spec.r * size : 0,
      angle: this.ghostAngle + (spec.angle || 0),
      snapped: this.ui.snapEnabled(),
    };
  }

  bind() {
    this.canvas.addEventListener('pointermove', (event) => {
      this.mouse = { ...this.toWorld(event), down: this.mouse.down };
    });
    this.canvas.addEventListener('pointerdown', (event) => {
      this.sound.ensure();
      const point = this.toWorld(event);
      this.mouse = { ...point, down: true };
      this.onPress(point);
    });
    window.addEventListener('pointerup', () => {
      this.mouse.down = false;
      this.dragTarget = null;
      this.world.heldBody = null;
    });
    this.canvas.addEventListener('wheel', (event) => {
      event.preventDefault();
      if (this.ui.tool === 'gear') {
        // The wheel over a gear tunes its spin speed.
        const gear = bodyAtPoint(this.world.bodies, this.mouse.x, this.mouse.y);
        if (gear && gear.gear) {
          gear.gearSpeed = Math.max(2, Math.min(9, (gear.gearSpeed || 5) + (event.deltaY < 0 ? 1 : -1)));
          return;
        }
      }
      if (this.world.editor.active && this.world.editor.zone) {
        // In the editor, the wheel resizes the goal zone.
        const zone = this.world.editor.zone;
        const scale = event.deltaY < 0 ? 1.12 : 0.89;
        zone.w = Math.max(60, Math.min(420, zone.w * scale));
        zone.h = Math.max(40, Math.min(300, zone.h * scale));
        return;
      }
      this.ui.nudgeSize(event.deltaY < 0 ? 0.1 : -0.1);
    }, { passive: false });
    this.canvas.addEventListener('contextmenu', (event) => event.preventDefault());

    window.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      this.keys.add(key);
      if (key === 'r') {
        if (this.world.editor.active && this.world.editor.zone) {
          this.world.editor.zone.angle = (this.world.editor.zone.angle || 0) + Math.PI / 12;
        } else {
          this.ghostAngle += Math.PI / 12;
        }
        this.sound.click();
      }
      if (key === ' ') { event.preventDefault(); this.ui.togglePause(); }
      if (key === 's') this.ui.toggleSlowmo();
      if (key === 'f') { if (this.world.fireCatapult()) this.sound.launch(); }
      if (key === 'z' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); this.world.undo(); }
      const hotkeys = { 1: 'crate', 2: 'plank', 3: 'ball', 4: 'wheel', 5: 'tnt', 6: 'balloon', 7: 'ramp', 8: 'rope', 9: 'spring', 0: 'weld', q: 'fan', e: 'magnet', t: 'gear', y: 'sensor', o: 'portal', n: 'trampoline', k: 'rocket', j: 'well', p: 'piston', h: 'hinge', u: 'pulley', l: 'slider', g: 'grab', b: 'blast', x: 'erase' };
      if (hotkeys[key]) this.ui.setTool(hotkeys[key]);
      this.updateMotors();
    });
    window.addEventListener('keyup', (event) => {
      this.keys.delete(event.key.toLowerCase());
      this.updateMotors();
    });
  }

  updateMotors() {
    let drive = 0;
    if (this.keys.has('arrowright') || this.keys.has('d')) drive = 1;
    if (this.keys.has('arrowleft') || this.keys.has('a')) drive = -1;
    for (const body of this.world.bodies) {
      if (body.wheel) body.motor = drive;
    }
  }

  onPress(point) {
    const tool = this.ui.tool;
    const world = this.world;

    if (world.editor.active) {
      if (this.ui.lockMode) {
        // Lock mode: a click toggles one part's lock instead.
        const body = bodyAtPoint(world.bodies, point.x, point.y);
        if (body && body.part !== 'ground') world.setLocked(body, !body.locked);
        this.sound.snap();
        return;
      }
      // In the level editor, a click places the puzzle goal zone.
      world.setEditorZone(point.x, point.y);
      this.sound.snap();
      return;
    }

    if (PARTS[tool]) {
      // Clicking an existing gear with the gear tool reverses its spin
      // instead of stacking another gear on top of it.
      if (tool === 'gear') {
        const existing = bodyAtPoint(world.bodies, point.x, point.y);
        if (existing && existing.gear) {
          existing.gearDir = -(existing.gearDir || 1);
          this.sound.snap();
          return;
        }
      }
      const place = this.snapped(point);
      const body = world.spawnPart(tool, place.x, place.y, this.ui.material, this.ui.sizeScale(), this.ghostAngle);
      if (body) this.sound.place();
      return;
    }

    if (tool === 'grab') {
      const body = bodyAtPoint(world.bodies, point.x, point.y);
      if (body) {
        this.dragTarget = body;
        world.heldBody = body;
        this.dragOffset = { x: body.x - point.x, y: body.y - point.y };
        body.sleeping = false;
      }
      return;
    }

    if (tool === 'rope' || tool === 'spring' || tool === 'weld' || tool === 'piston' || tool === 'hinge' || tool === 'pulley' || tool === 'slider') {
      const body = bodyAtPoint(world.bodies, point.x, point.y);
      if (!body) { this.linkFrom = null; return; }
      if (!this.linkFrom) {
        this.linkFrom = body;
        this.sound.click();
      } else if (body !== this.linkFrom) {
        world.connect(tool, this.linkFrom, body, { x: this.linkFrom.x, y: this.linkFrom.y }, { x: body.x, y: body.y });
        this.sound.snap();
        this.linkFrom = null;
      }
      return;
    }

    if (tool === 'blast') {
      world.explode(point.x, point.y, 230, 24);
      this.sound.boom();
      return;
    }

    if (tool === 'erase') {
      const body = bodyAtPoint(world.bodies, point.x, point.y);
      if (body) {
        world.pushUndo();
        world.burst(body.x, body.y, 10, '#e8e8e8', 160, 0.5, 300, 3);
        world.removeBody(body);
        this.sound.click();
      }
    }
  }

  /** Called every frame: the grab tool pulls its body toward the cursor with a stiff spring. */
  update() {
    if (!this.dragTarget) return;
    const body = this.dragTarget;
    if (!this.world.bodies.includes(body)) { this.dragTarget = null; return; }
    const targetX = this.mouse.x + this.dragOffset.x;
    const targetY = this.mouse.y + this.dragOffset.y;
    body.vx += (targetX - body.x) * 0.22;
    body.vy += (targetY - body.y) * 0.22;
    body.vx *= 0.82;
    body.vy *= 0.82;
    body.av *= 0.85;
    body.sleeping = false;
  }
}
