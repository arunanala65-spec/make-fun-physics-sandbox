// TumbleWorks UI wiring: toolbar, material picker, sliders, preset and
// challenge buttons, HUD stats and the challenge-complete banner.

import { CHALLENGES } from './config.js';

export class GameUI {
  constructor(world, sound) {
    this.world = world;
    this.sound = sound;
    this.tool = 'grab';
    this.material = 'wood';
    this.bindToolbar();
    this.bindPanel();
    this.bindBottomBar();
  }

  el(id) { return document.getElementById(id); }

  setTool(tool) {
    this.tool = tool;
    for (const button of document.querySelectorAll('[data-tool]')) {
      button.classList.toggle('active', button.dataset.tool === tool);
    }
    this.sound.click();
  }

  setMaterial(material) {
    this.material = material;
    for (const button of document.querySelectorAll('[data-material]')) {
      button.classList.toggle('active', button.dataset.material === material);
    }
    this.sound.click();
  }

  sizeScale() { return Number(this.el('size').value); }
  snapEnabled() { return this.el('snap').checked; }
  trailsEnabled() { return this.el('trails').checked; }

  nudgeSize(delta) {
    const slider = this.el('size');
    slider.value = Math.max(0.6, Math.min(1.8, Number(slider.value) + delta)).toFixed(1);
    this.el('size-val').textContent = `${Number(slider.value).toFixed(1)}x`;
  }

  bindToolbar() {
    for (const button of document.querySelectorAll('[data-tool]')) {
      button.addEventListener('click', () => this.setTool(button.dataset.tool));
    }
  }

  bindPanel() {
    for (const button of document.querySelectorAll('[data-material]')) {
      button.addEventListener('click', () => this.setMaterial(button.dataset.material));
    }
    this.el('size').addEventListener('input', () => {
      this.el('size-val').textContent = `${this.sizeScale().toFixed(1)}x`;
    });
    this.el('gravity').addEventListener('input', () => {
      this.world.gravityScale = Number(this.el('gravity').value);
      this.el('grav-val').textContent = `${this.world.gravityScale.toFixed(1)}x`;
    });
    this.el('wind').addEventListener('input', () => {
      this.world.windX = Number(this.el('wind').value);
      this.el('wind-val').textContent = String(this.world.windX);
    });
  }

  bindBottomBar() {
    for (const button of document.querySelectorAll('[data-preset]')) {
      button.addEventListener('click', () => {
        this.world.runPreset(button.dataset.preset);
        this.sound.place();
        this.setGoalCard('FREE PLAY', 'Build anything. Break everything. Pick a challenge for stars.');
      });
    }
    for (const button of document.querySelectorAll('[data-challenge]')) {
      button.addEventListener('click', () => this.startChallenge(button.dataset.challenge));
    }
    this.el('btn-pause').addEventListener('click', () => this.togglePause());
    this.el('btn-slow').addEventListener('click', () => this.toggleSlowmo());
    this.el('btn-undo').addEventListener('click', () => { this.world.undo(); this.sound.click(); });
    this.el('btn-clear').addEventListener('click', () => {
      this.world.clearAll();
      this.hideBanner();
      this.setGoalCard('FREE PLAY', 'Build anything. Break everything. Pick a challenge for stars.');
      this.sound.click();
    });
    this.el('btn-save').addEventListener('click', () => {
      try {
        localStorage.setItem('tumbleworks-build', JSON.stringify(this.world.serializeBuild()));
        this.setGoalCard('BUILD SAVED', 'Your contraption is stored in this browser. Load it any time.');
      } catch { this.setGoalCard('SAVE FAILED', 'This browser would not store the build.'); }
      this.sound.click();
    });
    this.el('btn-load').addEventListener('click', () => {
      try {
        const raw = localStorage.getItem('tumbleworks-build');
        if (raw && this.world.loadBuild(JSON.parse(raw))) {
          this.setGoalCard('BUILD LOADED', 'Your saved contraption is back on the field.');
        } else {
          this.setGoalCard('NOTHING SAVED', 'Save a build first, then load it back here.');
        }
      } catch { this.setGoalCard('LOAD FAILED', 'The saved build could not be read.'); }
      this.sound.click();
    });
  }

  startChallenge(name) {
    this.world.startChallenge(name);
    const challenge = CHALLENGES[name];
    this.setGoalCard(challenge.title, challenge.text);
    this.hideBanner();
    this.sound.place();
  }

  setGoalCard(title, text) {
    this.el('goal-title').textContent = title;
    this.el('goal-text').textContent = text;
  }

  togglePause() {
    this.world.paused = !this.world.paused;
    this.el('btn-pause').classList.toggle('active', this.world.paused);
    this.el('btn-pause').textContent = this.world.paused ? 'Resume' : 'Pause';
    this.sound.click();
  }

  toggleSlowmo() {
    this.world.slowmo = !this.world.slowmo;
    this.el('btn-slow').classList.toggle('active', this.world.slowmo);
    this.sound.click();
  }

  showBanner(title, text) {
    this.el('banner-title').textContent = title;
    this.el('banner-text').textContent = text;
    this.el('banner').style.display = 'block';
  }

  hideBanner() {
    this.el('banner').style.display = 'none';
  }

  refreshStats() {
    this.el('stat-score').textContent = String(Math.round(this.world.score));
    const dynamic = this.world.bodies.filter((b) => !b.isStatic).length;
    this.el('stat-objects').textContent = String(dynamic);
    this.el('stat-height').textContent = `${this.world.tallestBuild().toFixed(1)} m`;
    this.el('stat-damage').textContent = `${Math.round(this.world.demolition)}%`;
    const totalStars = Object.values(this.world.stars).reduce((sum, n) => sum + n, 0);
    this.el('stat-stars').textContent = `★ ${totalStars}/18`;
    this.syncChallengeStars();
  }

  /** Challenge buttons carry the star progression: earned stars fill in,
   * the rest stay hollow, so the goal loop is visible at a glance. */
  syncChallengeStars() {
    const labels = { topple: 'Topple Tower', bridge: 'Bridge Gap', launch: 'Launch Hoop', demolition: 'Demolition', skyhigh: 'Sky High', lifter: 'Heavy Lift' };
    for (const button of document.querySelectorAll('[data-challenge]')) {
      const key = button.dataset.challenge;
      const earned = this.world.stars[key] || 0;
      const text = `${labels[key]} ${'★'.repeat(earned)}${'☆'.repeat(3 - earned)}`;
      if (button.textContent !== text) button.textContent = text;
    }
  }
}
