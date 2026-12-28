// Pebblelight Curling — entry point. Wires mouse and keyboard input to the
// match state, runs the delivery loop (aim, charge, slide, sweep, settle),
// hands turns to the Glacier skip, and scores each end.

import {
  SHEET,
  TEAMS,
  TOTAL_ENDS,
  STONES_PER_TEAM,
  createMatchState,
  createStone,
  currentThrower,
  otherTeam,
  resetEnd,
  scoreCurrentEnd,
  setMessage,
  shotRockTeam,
  takePreShotSnapshot,
} from './state.js';
import {
  anyStoneMoving,
  enforceFreeGuardRule,
  enforceHogLineRule,
  launchStone,
  speedForCharge,
  stepPhysics,
  stoneSpeed,
} from './physics.js';
import { chooseAiShot } from './ai.js';
import { drawGame } from './render.js';
import { applyScreenshotScene } from './scenes.js';
import {
  ensureAudio,
  playReleaseWhoosh,
  playScoreChime,
  playStoneClack,
  playSweepSwish,
  playUiClick,
  setAudioMuted,
  setSlideRumble,
} from './audio.js';

const canvas = document.getElementById('rink');
const ctx = canvas.getContext('2d');
const statusLine = document.getElementById('status');

const state = createMatchState();
const sceneName = new URLSearchParams(window.location.search).get('scene') || '';
const sceneMode = sceneName ? applyScreenshotScene(state, sceneName) : false;

const keysDown = new Set();
let mouseDown = false;
let settleTimer = 0;
let sweepSwishTimer = 0;
let lastTimestamp = performance.now();

function announce(text) {
  statusLine.textContent = text;
}

function startMatch() {
  const muted = state.muted;
  Object.assign(state, createMatchState());
  state.muted = muted;
  state.phase = 'aim';
  setMessage(state, 'END 1 — GLACIER HAS THE HAMMER, YOU THROW FIRST. AIM!', 4);
  announce('Match started. Ember to throw, aim with the mouse.');
}

function beginTurn() {
  state.charge = 0;
  state.charging = false;
  state.sweepHeld = false;
  state.sweepingNow = false;
  state.sweepStamina = Math.min(1, state.sweepStamina + 0.55);
  const thrower = currentThrower(state);
  if (thrower === 'ember') {
    state.phase = 'aim';
    announce('Your stone. Aim, hold to charge, release to deliver.');
  } else {
    state.phase = 'aiAim';
    state.aiPlan = chooseAiShot(state);
    state.aiWillSweep = state.aiPlan.willSweep;
    state.lastShotLabel = state.aiPlan.label + '…';
    state.aiTimer = 1.5;
    announce(state.lastShotLabel);
  }
}

function deliverStone(teamId, angle, speed, spin, label) {
  takePreShotSnapshot(state);
  const stone = createStone(teamId, SHEET.hackX, SHEET.centerY);
  stone.deliveredOrder = state.deliveryIndex;
  state.stones.push(stone);
  state.activeStoneId = stone.id;
  state.deliveryTouchedStone = false;
  state.stoneTrail = [];
  launchStone(stone, angle, speed, spin);
  state.phase = 'sliding';
  state.lastShotLabel = label;
  settleTimer = 0;
  playReleaseWhoosh();
}

function deliverPlayerStone() {
  const speed = speedForCharge(state.charge);
  deliverStone('ember', state.aimAngle, speed, state.spin, 'Ember delivers');
  state.charging = false;
}

function deliverAiStone() {
  const plan = state.aiPlan;
  deliverStone('glacier', plan.angle, plan.speed, plan.spin, plan.label);
  setMessage(state, plan.label.toUpperCase(), 2.2);
}

function spawnImpactRing(x, y) {
  state.particles.push({ x, y, vx: 0, vy: 0, age: 0, life: 0.45, kind: 'ring' });
}

function spawnSweepSpray(x, y) {
  for (let i = 0; i < 3; i++) {
    state.particles.push({
      x: x + (Math.random() - 0.5) * 26,
      y: y + (Math.random() - 0.5) * 26,
      vx: 30 + Math.random() * 60,
      vy: (Math.random() - 0.5) * 90,
      age: 0,
      life: 0.4 + Math.random() * 0.3,
      kind: 'spray',
    });
  }
}

function activeStone() {
  return state.stones.find((stone) => stone.id === state.activeStoneId) || null;
}

function updateSliding(dt) {
  const stone = activeStone();
  const humanSweeping =
    stone && stone.team === 'ember' && (state.sweepHeld || mouseDown) && state.sweepStamina > 0.02;
  const aiSweeping =
    stone && stone.team === 'glacier' && state.aiWillSweep && stoneSpeed(stone) < 300 && stone.x > SHEET.hogX;
  state.sweepingNow = Boolean(stone && stone.moving && (humanSweeping || aiSweeping));
  if (humanSweeping && state.sweepingNow) {
    state.sweepStamina = Math.max(0, state.sweepStamina - dt * 0.22);
  }

  const events = stepPhysics(state, dt, state.sweepingNow);
  for (const event of events) {
    if (event.type === 'clack') {
      playStoneClack(event.strength);
      spawnImpactRing(event.x, event.y);
    }
  }

  if (stone && stone.moving && !stone.out) {
    state.stoneTrail.push({ x: stone.x, y: stone.y, age: 0 });
    if (state.sweepingNow) {
      const speed = stoneSpeed(stone) || 1;
      state.brushTrail.push({
        x: stone.x + (stone.vx / speed) * 34,
        y: stone.y + (stone.vy / speed) * 34,
        age: 0,
        strength: 1,
      });
      spawnSweepSpray(stone.x + 26, stone.y);
      sweepSwishTimer -= dt;
      if (sweepSwishTimer <= 0) {
        playSweepSwish();
        sweepSwishTimer = 0.34;
      }
    }
    setSlideRumble(stoneSpeed(stone));
  } else {
    setSlideRumble(0);
  }

  if (!anyStoneMoving(state)) {
    settleTimer += dt;
    if (settleTimer > 0.55) finishDelivery();
  } else {
    settleTimer = 0;
  }
}

function finishDelivery() {
  state.sweepingNow = false;
  setSlideRumble(0);
  const guardNote = enforceFreeGuardRule(state);
  const hogNote = guardNote ? null : enforceHogLineRule(state);
  if (guardNote || hogNote) setMessage(state, (guardNote || hogNote).toUpperCase(), 3.6);

  state.deliveryIndex++;
  state.activeStoneId = null;
  if (state.deliveryIndex >= STONES_PER_TEAM * 2) {
    finishEnd();
    return;
  }
  const shot = shotRockTeam(state);
  if (!guardNote && !hogNote && shot) {
    setMessage(state, `${TEAMS[shot].name} HOLDS SHOT ROCK`, 2.0);
  }
  beginTurn();
}

function finishEnd() {
  const result = scoreCurrentEnd(state);
  state.endScores.push({ ember: result.ember, glacier: result.glacier });
  state.scores.ember += result.ember;
  state.scores.glacier += result.glacier;
  const points = Math.max(result.ember, result.glacier);
  if (result.scoringTeam) {
    // The team that did not score takes the hammer for the next end.
    state.hammer = otherTeam(result.scoringTeam);
    state.endResultText = `${TEAMS[result.scoringTeam].name === 'EMBER' ? 'Ember' : 'Glacier'} scores ${points} — hammer passes to ${state.hammer === 'ember' ? 'Ember' : 'Glacier'}`;
  } else {
    state.endResultText = 'Blank end — nobody scores, hammer stays put';
  }
  playScoreChime(points >= 3);
  announce(state.endResultText);

  if (state.endNumber >= TOTAL_ENDS) {
    if (state.scores.ember === state.scores.glacier) {
      // Tied match: an extra end decides it (advanceToNextEnd moves past 4).
      state.phase = 'endScore';
      state.endResultText += ' · Tied! An extra end decides the match';
      return;
    }
    state.winner = state.scores.ember > state.scores.glacier ? 'ember' : 'glacier';
    state.phase = 'matchEnd';
    return;
  }
  state.phase = 'endScore';
}

function advanceToNextEnd() {
  state.endNumber++;
  resetEnd(state);
  setMessage(
    state,
    `END ${state.endNumber} — ${TEAMS[state.hammer].name} HAS THE HAMMER`,
    3.4,
  );
  beginTurn();
}

function updateAim(dt) {
  if (keysDown.has('a') || keysDown.has('q') || keysDown.has('arrowleft')) {
    state.spin = Math.max(-1.4, state.spin - dt * 1.7);
  }
  if (keysDown.has('d') || keysDown.has('e') || keysDown.has('arrowright')) {
    state.spin = Math.min(1.4, state.spin + dt * 1.7);
  }
  if (state.charging) {
    state.charge = Math.min(1, state.charge + dt * 0.52);
  }
}

function ageTrailsAndParticles(dt) {
  for (const point of state.brushTrail) point.age += dt;
  for (const point of state.stoneTrail) point.age += dt;
  state.brushTrail = state.brushTrail.filter((point) => point.age < 6);
  state.stoneTrail = state.stoneTrail.filter((point) => point.age < 5);
  for (const particle of state.particles) {
    particle.age += dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
  }
  state.particles = state.particles.filter((particle) => particle.age < particle.life);
  if (state.messageTimer > 0 && state.messageTimer < 900) state.messageTimer -= dt;
}

function update(dt) {
  state.time += dt;
  if (sceneMode || state.paused || state.showHelp) return;
  ageTrailsAndParticles(dt);
  if (state.phase === 'aim') updateAim(dt);
  else if (state.phase === 'sliding') updateSliding(dt);
  else if (state.phase === 'aiAim') {
    state.aiTimer -= dt;
    if (state.aiTimer <= 0) deliverAiStone();
  }
}

function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  update(dt);
  drawGame(ctx, state);
  requestAnimationFrame(frame);
}

// --- Input -----------------------------------------------------------------

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 1280,
    y: ((event.clientY - rect.top) / rect.height) * 720,
  };
}

function updateAimFromMouse(event) {
  if (state.phase !== 'aim' || state.charging) return;
  const point = canvasPoint(event);
  const angle = Math.atan2(point.y - SHEET.centerY, Math.max(60, point.x - SHEET.hackX));
  state.aimAngle = Math.max(-0.17, Math.min(0.17, angle));
}

canvas.addEventListener('mousemove', updateAimFromMouse);

canvas.addEventListener('mousedown', (event) => {
  ensureAudio();
  mouseDown = true;
  if (sceneMode) return;
  if (state.phase === 'title' || state.phase === 'matchEnd') {
    playUiClick();
    startMatch();
    return;
  }
  if (state.phase === 'endScore') {
    playUiClick();
    advanceToNextEnd();
    return;
  }
  if (state.phase === 'aim' && !state.paused && !state.showHelp) {
    updateAimFromMouse(event);
    state.charging = true;
    state.charge = 0;
  }
});

window.addEventListener('mouseup', () => {
  const wasDown = mouseDown;
  mouseDown = false;
  if (!wasDown || sceneMode) return;
  if (state.phase === 'aim' && state.charging) deliverPlayerStone();
});

canvas.addEventListener('wheel', (event) => {
  if (state.phase !== 'aim') return;
  event.preventDefault();
  state.spin = Math.max(-1.4, Math.min(1.4, state.spin + Math.sign(event.deltaY) * 0.12));
}, { passive: false });

window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if ([' ', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown'].includes(key)) event.preventDefault();
  if (event.repeat) return;
  keysDown.add(key);
  ensureAudio();
  if (sceneMode) return;
  if (key === 'h') state.showHelp = !state.showHelp;
  else if (key === 'p') state.paused = !state.paused;
  else if (key === 'm') {
    state.muted = !state.muted;
    setAudioMuted(state.muted);
  } else if (key === 'r') startMatch();
  else if (key === 'enter') {
    if (state.phase === 'title' || state.phase === 'matchEnd') startMatch();
    else if (state.phase === 'endScore') advanceToNextEnd();
  } else if (key === ' ') {
    if (state.phase === 'aim' && !state.paused && !state.showHelp) {
      state.charging = true;
      state.charge = 0;
    } else if (state.phase === 'sliding') {
      state.sweepHeld = true;
    }
  }
});

window.addEventListener('keyup', (event) => {
  const key = event.key.toLowerCase();
  keysDown.delete(key);
  if (key === ' ') {
    state.sweepHeld = false;
    if (!sceneMode && state.phase === 'aim' && state.charging) deliverPlayerStone();
  }
});

window.addEventListener('blur', () => {
  keysDown.clear();
  mouseDown = false;
  state.sweepHeld = false;
});

requestAnimationFrame(frame);
