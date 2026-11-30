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
  nightEnabled() { return this.el('night').checked; }
  waterEnabled() { return this.el('water').checked; }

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
    this.el('btn-challenges').addEventListener('click', () => { this.openChallengePanel(); this.sound.click(); });
    this.el('btn-editor').addEventListener('click', () => { this.setEditorMode(!this.world.editor.active); this.sound.click(); });
    this.el('btn-save-puzzle').addEventListener('click', () => {
      const data = { build: this.world.serializeBuild(), zone: this.world.editor.zone, zones: this.world.editor.zones };
      localStorage.setItem('tumbleworks-puzzle', JSON.stringify(data));
      this.sound.snap();
    });
    this.el('btn-copy-code').addEventListener('click', () => {
      // A puzzle travels as a shareable code: build + goal zones, base64
      // with numbers rounded and default fields dropped so the code
      // stays short enough to paste into a chat message.
      const data = { build: this.world.serializeBuild(), zone: this.world.editor.zone, zones: this.world.editor.zones };
      const rounded = JSON.stringify(data, (k, v) => {
        if (v === null || v === false) return undefined;
        return typeof v === 'number' ? Math.round(v * 10) / 10 : v;
      });
      const code = btoa(unescape(encodeURIComponent(rounded)));
      if (navigator.clipboard) navigator.clipboard.writeText(code);
      this.sound.snap();
    });
    this.el('btn-lock').addEventListener('click', () => {
      this.partsLocked = !this.partsLocked;
      this.world.setAllLocked(this.partsLocked);
      this.el('btn-lock').textContent = this.partsLocked ? 'Unlock parts' : 'Lock starting parts';
      this.sound.snap();
    });
    this.el('btn-lock-mode').addEventListener('click', () => {
      this.lockMode = !this.lockMode;
      this.el('btn-lock-mode').textContent = this.lockMode ? 'Lock mode ON — click parts' : 'Lock mode: click parts';
      this.sound.snap();
    });
    this.el('btn-load-code').addEventListener('click', () => {
      const code = window.prompt('Paste a puzzle code:');
      if (!code) return;
      try {
        const data = JSON.parse(decodeURIComponent(escape(atob(code.trim()))));
        if (data && this.world.loadBuild(data.build)) {
          this.world.editor.zones = data.zones || (data.zone ? [data.zone] : []);
          this.world.editor.zone = this.world.editor.zones[this.world.editor.zones.length - 1] || null;
          this.world.editor.solved = false;
          this.setEditorMode(true);
          this.sound.snap();
        }
      } catch { /* not a valid puzzle code */ }
    });
    this.el('btn-load-puzzle').addEventListener('click', () => {
      try {
        const data = JSON.parse(localStorage.getItem('tumbleworks-puzzle') || 'null');
        if (data && this.world.loadBuild(data.build)) {
          this.world.editor.zones = data.zones || (data.zone ? [data.zone] : []);
          this.world.editor.zone = this.world.editor.zones[this.world.editor.zones.length - 1] || null;
          this.world.editor.solved = false;
          this.setEditorMode(true);
          this.sound.snap();
        }
      } catch { /* no saved puzzle yet */ }
    });
    this.el('challenge-close').addEventListener('click', () => { this.closeChallengePanel(); this.sound.click(); });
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
    if (name === 'splash') this.el('water').checked = true; // Splashdown needs the flood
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
    // The editor chip doubles as a numeric readout for the newest zone.
    if (this.world.editor.active) {
      const z = this.world.editor.zone;
      const count = this.world.editor.zones ? this.world.editor.zones.length : 0;
      this.el('editor-chip').textContent = z
        ? `LEVEL EDITOR — zone ${count}/3 · ${Math.round(z.w)}×${Math.round(z.h)} px · ${Math.round(((z.angle || 0) * 180) / Math.PI)}° · wheel resizes, R rotates`
        : 'LEVEL EDITOR — click places a goal zone (up to 3), wheel resizes, R rotates';
    }
    this.el('stat-score').textContent = String(Math.round(this.world.score));
    const dynamic = this.world.bodies.filter((b) => !b.isStatic).length;
    this.el('stat-objects').textContent = String(dynamic);
    this.el('stat-height').textContent = `${this.world.tallestBuild().toFixed(1)} m`;
    this.el('stat-damage').textContent = `${Math.round(this.world.demolition)}%`;
    const totalStars = Object.values(this.world.stars).reduce((sum, n) => sum + n, 0);
    this.el('stat-stars').textContent = `★ ${totalStars}/66`;
    this.syncChallengeStars();
  }

  /** Challenge buttons carry the star progression: earned stars fill in,
   * the rest stay hollow, so the goal loop is visible at a glance. */
  totalStars() {
    return Object.values(this.world.stars).reduce((sum, n) => sum + n, 0);
  }

  syncChallengeStars() {
    const labels = { topple: 'Topple', bridge: 'Bridge', launch: 'Launch', demolition: 'Demo', skyhigh: 'Sky High', lifter: 'Lift', domino: 'Domino', bullseye: 'Bullseye', chain: 'Chain', splash: 'Splash', total: 'Total', world: 'World', pulley: 'Pulley', dive: 'Dive', slider: 'Slider', rescue: 'Rescue', sweep: 'Sweep', haul: 'Haul', portalhop: 'Portal', bounce: 'Bounce', rocketride: 'Rocket', horizon: 'Horizon' };
    const total = this.totalStars();
    for (const button of document.querySelectorAll('[data-challenge]')) {
      const key = button.dataset.challenge;
      const earned = this.world.stars[key] || 0;
      const locked = total < (CHALLENGES[key].unlock || 0);
      const text = locked ? `🔒 ${labels[key]}` : `${labels[key]} ${'★'.repeat(earned)}${'☆'.repeat(3 - earned)}`;
      if (button.textContent !== text) button.textContent = text;
      button.disabled = locked;
      button.title = locked ? `Earn ${CHALLENGES[key].unlock} stars to unlock` : CHALLENGES[key].title;
    }
    if (this.panelOpen) this.renderChallengePanel();
  }

  /** Challenge select overlay: every challenge as a card with its stars
   * and lock state, so the progression ladder is visible at a glance. */
  setEditorMode(on) {
    this.world.editor.active = on;
    this.el('editor-chip').hidden = !on;
    this.el('btn-editor').textContent = on ? 'Exit editor' : 'Level editor';
  }

  openChallengePanel() {
    this.panelOpen = true;
    this.el('challenge-panel').hidden = false;
    document.getElementById('canvaswrap').classList.add('panel-open');
    this.renderChallengePanel();
  }

  closeChallengePanel() {
    this.panelOpen = false;
    this.el('challenge-panel').hidden = true;
    document.getElementById('canvaswrap').classList.remove('panel-open');
  }

  renderChallengePanel() {
    const total = this.totalStars();
    const grid = this.el('challenge-grid');
    grid.innerHTML = '';
    for (const [key, challenge] of Object.entries(CHALLENGES)) {
      const earned = this.world.stars[key] || 0;
      const locked = total < (challenge.unlock || 0);
      const card = document.createElement('button');
      card.className = 'challenge-card' + (locked ? ' locked' : '');
      card.disabled = locked;
      card.innerHTML = `<b>${locked ? '🔒 ' : ''}${challenge.title}</b><span>${'★'.repeat(earned)}${'☆'.repeat(3 - earned)}</span><small>${locked ? `Unlock at ${challenge.unlock} stars` : challenge.text}</small>`;
      if (!locked) card.addEventListener('click', () => { this.closeChallengePanel(); this.startChallenge(key); });
      grid.appendChild(card);
    }
    this.el('challenge-total').textContent = `★ ${total}/66 stars`;
    // Progress toward the next unlock, so the locks read as a ladder
    // to climb rather than missing content.
    const locked = Object.values(CHALLENGES).filter((c) => total < (c.unlock || 0)).sort((a, b) => a.unlock - b.unlock);
    const next = locked[0];
    this.el('unlock-bar').style.width = `${Math.min(100, (total / 24) * 100)}%`;
    this.el('unlock-next').textContent = next
      ? `Next unlock: ${next.title} at ${next.unlock}★ (${next.unlock - total} to go)`
      : 'All challenges unlocked!';
  }
}
