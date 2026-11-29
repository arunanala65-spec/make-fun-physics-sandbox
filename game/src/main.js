// TumbleWorks entry point: wires the world, renderer, input, UI and sound
// together and runs the fixed-step game loop. With ?shot=<name> it instead
// stages one deterministic screenshot scene and freezes on it.

import { STEP, WORLD_H, WORLD_W } from './config.js';
import { SoundBank } from './audio.js';
import { InputController } from './input.js';
import { drawWorld } from './render.js';
import { stageShot } from './shots.js';
import { GameUI } from './ui.js';
import { World } from './world.js';

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || 1);
const shotName = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const world = new World(seed);
const sound = new SoundBank();
const ui = new GameUI(world, sound);
const input = new InputController(canvas, world, ui, sound);

// Fit the 1280x800 world into the canvas box with a uniform scale and
// letterbox offset, so circles stay round at any window size. On top of
// that sits a camera: zoom in on the action with the top-bar buttons or
// the + / - keys, reset to the full workshop with the home button. The
// view transform folds letterboxing and camera into one scale+offset
// that both the renderer and pointer input share, so clicks always land
// where the player sees them.
const camera = { zoom: 1, cx: WORLD_W / 2, cy: WORLD_H / 2 };
const viewTransform = { scale: 1, ox: 0, oy: 0 };
let baseScale = 1;
function applyCamera() {
  const viewW = WORLD_W / camera.zoom;
  const viewH = WORLD_H / camera.zoom;
  camera.cx = Math.min(WORLD_W - viewW / 2, Math.max(viewW / 2, camera.cx));
  camera.cy = Math.min(WORLD_H - viewH / 2, Math.max(viewH / 2, camera.cy));
  viewTransform.scale = baseScale * camera.zoom;
  viewTransform.ox = canvas.width / 2 - camera.cx * viewTransform.scale;
  viewTransform.oy = canvas.height / 2 - camera.cy * viewTransform.scale;
  input.setTransform(viewTransform.scale, viewTransform.ox, viewTransform.oy);
}
function fitCanvas() {
  const wrap = canvas.parentElement;
  const w = Math.max(320, wrap.clientWidth);
  const h = Math.max(240, wrap.clientHeight);
  canvas.width = w;
  canvas.height = h;
  baseScale = Math.min(w / WORLD_W, h / WORLD_H);
  applyCamera();
}
function setZoom(zoom, cx = camera.cx, cy = camera.cy) {
  camera.zoom = Math.min(2.4, Math.max(1, zoom));
  camera.cx = cx;
  camera.cy = cy;
  applyCamera();
}
fitCanvas();
window.addEventListener('resize', fitCanvas);
document.getElementById('zoom-in').addEventListener('click', () => setZoom(camera.zoom * 1.25));
document.getElementById('zoom-out').addEventListener('click', () => setZoom(camera.zoom / 1.25));
document.getElementById('zoom-reset').addEventListener('click', () => setZoom(1, WORLD_W / 2, WORLD_H / 2));
window.addEventListener('keydown', (event) => {
  if (event.key === '+' || event.key === '=') setZoom(camera.zoom * 1.25);
  else if (event.key === '-') setZoom(camera.zoom / 1.25);
});

let shotView = null;
if (shotName) {
  shotView = stageShot(shotName, world, ui);
  if (shotView && shotView.mouseAt) input.mouse = { ...shotView.mouseAt, down: false };
  if (shotView && shotView.camera) setZoom(shotView.camera.zoom, shotView.camera.cx, shotView.camera.cy);
}

function handleEvents(events) {
  for (const event of events) {
    if (event.type === 'impact' && !shotName) {
      const mass = Math.max(event.a.mass, event.b.mass);
      sound.thud(event.speed, mass);
    } else if (event.type === 'explosion' && !shotName) {
      sound.boom();
    } else if (event.type === 'challenge-complete') {
      ui.showBanner('CHALLENGE COMPLETE ★★★', 'Goal reached — bonus banked. Keep building, or pick another challenge!');
      if (!shotName) sound.success();
    } else if (event.type === 'puzzle-solved') {
      ui.showBanner('PUZZLE SOLVED!', 'Your level works — save it and challenge a friend!');
      if (!shotName) sound.success();
    }
  }
}

function currentView() {
  world.night = ui.nightEnabled();
  world.waterY = ui.waterEnabled() ? 654 : null; // GROUND_Y - 70
  const view = {
    mouse: input.mouse,
    ghost: null,
    linkFrom: input.linkFrom,
    dragTarget: input.dragTarget,
    trails: ui.trailsEnabled(),
  };
  if (!shotName) view.ghost = input.ghostSpec();
  else if (shotView && shotView.ghostAt) {
    const spec = input.ghostSpec();
    if (spec) view.ghost = { ...spec, x: shotView.ghostAt.x, y: shotView.ghostAt.y };
  }
  return view;
}

function frame() {
  // Layout can settle after the module first runs; refit if the box changed.
  if (canvas.width !== canvas.parentElement.clientWidth || canvas.height !== canvas.parentElement.clientHeight) fitCanvas();
  if (!shotName) {
    input.update();
    handleEvents(world.step(STEP));
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0d1219';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(viewTransform.scale, 0, 0, viewTransform.scale, viewTransform.ox, viewTransform.oy);
  drawWorld(ctx, world, currentView());
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ui.refreshStats();
  if (shotName) window.__shotReady = true;
  // Shot mode keeps redrawing the frozen scene (physics stays paused) so a
  // late layout/resize refit never leaves a cleared canvas behind.
  requestAnimationFrame(frame);
}

// A lively starter scene so the sandbox never opens empty.
if (!shotName) {
  world.presetCastle(640);
  world.presetDominoes(180);
  world.spawnPart('balloon', 1080, 300, 'wood', 1, 0);
  ui.setGoalCard('FREE PLAY', 'Build anything. Break everything. Pick a challenge below for stars.');
}

frame();
