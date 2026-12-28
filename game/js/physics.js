// Stone physics: pebbled-ice friction, sideways curl that grows as the stone
// slows, sweeping that eases friction and straightens the line, elastic
// stone-on-stone collisions, and the lines that take a stone out of play.

import { SHEET, distanceToButton } from './state.js';

export const ICE_FRICTION = 58; // px per second squared on unswept ice
export const SWEPT_FRICTION = 33; // sweeping warms a film of water under the stone
export const MIN_SPEED = 150;
export const MAX_SPEED = 575;

export function speedForCharge(charge) {
  return MIN_SPEED + Math.max(0, Math.min(1, charge)) * (MAX_SPEED - MIN_SPEED);
}

export function weightLabelForCharge(charge) {
  if (charge < 0.24) return 'GUARD WEIGHT';
  if (charge < 0.4) return 'DRAW WEIGHT';
  if (charge < 0.55) return 'FIRM DRAW';
  if (charge < 0.72) return 'HIT AND ROLL';
  return 'TAKEOUT WEIGHT';
}

export function launchStone(stone, angle, speed, spin) {
  stone.vx = Math.cos(angle) * speed;
  stone.vy = Math.sin(angle) * speed;
  stone.spin = spin;
  stone.moving = true;
  stone.out = false;
}

export function stoneSpeed(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function anyStoneMoving(state) {
  return state.stones.some((stone) => stone.moving && !stone.out);
}

function curlAcceleration(stone, sweeping) {
  // A rotating stone curls toward its spin, more sharply as it slows down.
  const speed = stoneSpeed(stone);
  const slowFactor = Math.max(0.25, Math.min(1.15, 1.15 - speed / 520));
  const sweepFactor = sweeping ? 0.35 : 1;
  return stone.spin * 12 * slowFactor * sweepFactor;
}

function stepOneStone(stone, dt, sweeping) {
  const speed = stoneSpeed(stone);
  if (speed <= 0) {
    stone.moving = false;
    return;
  }
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  // Curl pushes at right angles to travel, in the spin direction.
  const curl = curlAcceleration(stone, sweeping);
  stone.vx += -uy * curl * dt;
  stone.vy += ux * curl * dt;
  const friction = sweeping ? SWEPT_FRICTION : ICE_FRICTION;
  const newSpeed = Math.max(0, stoneSpeed(stone) - friction * dt);
  if (newSpeed < 7) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
    return;
  }
  const scale = newSpeed / stoneSpeed(stone);
  stone.vx *= scale;
  stone.vy *= scale;
  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;
  stone.handleAngle += stone.spin * dt * 1.6;
}

function markStoneOutOfPlay(stone) {
  const r = SHEET.stoneRadius;
  const pastBackLine = stone.x - r > SHEET.backX;
  const offSide = stone.y + r < SHEET.top || stone.y - r > SHEET.bottom;
  const behindHack = stone.x + r < SHEET.left;
  if (pastBackLine || offSide || behindHack) {
    stone.out = true;
    stone.moving = false;
    stone.vx = 0;
    stone.vy = 0;
    return true;
  }
  return false;
}

// Equal-mass elastic collisions with a whisper of energy loss, so a square
// hit sends the struck stone away and leaves the shooter nearly still.
export function resolveStoneCollisions(state, events) {
  const stones = state.stones.filter((stone) => !stone.out);
  const diameter = SHEET.stoneRadius * 2;
  for (let i = 0; i < stones.length; i++) {
    for (let j = i + 1; j < stones.length; j++) {
      const a = stones[i];
      const b = stones[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      if (dist === 0 || dist >= diameter) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (diameter - dist) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      const relativeSpeed = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (relativeSpeed <= 0) continue;
      const restitution = 0.94;
      const impulse = ((1 + restitution) / 2) * relativeSpeed;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
      // A struck stone picks up a little of the shooter's rotation.
      b.spin = b.spin * 0.6 + a.spin * 0.25;
      a.spin *= 0.55;
      a.moving = stoneSpeed(a) > 7;
      b.moving = stoneSpeed(b) > 7;
      if (a.id === state.activeStoneId || b.id === state.activeStoneId) {
        state.deliveryTouchedStone = true;
      }
      events.push({
        type: 'clack',
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        strength: Math.min(1, relativeSpeed / 320),
      });
    }
  }
}

// Advance every stone. `sweeping` applies to the delivered stone only.
// Returns collision events for sound and impact rings.
export function stepPhysics(state, dt, sweeping) {
  const events = [];
  const subSteps = 4;
  const subDt = dt / subSteps;
  for (let step = 0; step < subSteps; step++) {
    for (const stone of state.stones) {
      if (stone.out || !stone.moving) continue;
      stepOneStone(stone, subDt, sweeping && stone.id === state.activeStoneId);
      markStoneOutOfPlay(stone);
    }
    resolveStoneCollisions(state, events);
    for (const stone of state.stones) {
      if (!stone.out && stone.moving) markStoneOutOfPlay(stone);
    }
  }
  return events;
}

// The dotted preview line while aiming: the same friction and curl model,
// without collisions, so the bend you see is the bend you get.
export function predictTrajectory(angle, speed, spin) {
  const ghost = {
    x: SHEET.hackX,
    y: SHEET.centerY,
    vx: Math.cos(angle) * speed,
    vy: Math.sin(angle) * speed,
    spin,
    handleAngle: 0,
    moving: true,
    out: false,
  };
  const points = [{ x: ghost.x, y: ghost.y }];
  const dt = 1 / 30;
  for (let i = 0; i < 30 * 9 && ghost.moving; i++) {
    stepOneStone(ghost, dt, false);
    if (markStoneOutOfPlay(ghost)) break;
    if (i % 3 === 0) points.push({ x: ghost.x, y: ghost.y });
  }
  points.push({ x: ghost.x, y: ghost.y });
  return { points, restX: ghost.x, restY: ghost.y, restDistance: distanceToButton(ghost) };
}

// Free-guard rule, simplified: during the first four deliveries, an opponent
// guard in the free-guard zone may not be removed from play. If it is, the
// guard is restored and the delivered stone is taken off.
export function enforceFreeGuardRule(state) {
  if (state.deliveryIndex >= 4) return null;
  const shooter = state.stones.find((stone) => stone.id === state.activeStoneId);
  if (!shooter) return null;
  for (const before of state.preShotSnapshot) {
    if (!before.wasGuard || before.team === shooter.team) continue;
    const guard = state.stones.find((stone) => stone.id === before.id);
    if (guard && guard.out) {
      guard.out = false;
      guard.x = before.x;
      guard.y = before.y;
      guard.vx = 0;
      guard.vy = 0;
      guard.moving = false;
      shooter.out = true;
      shooter.moving = false;
      return 'Free guard protected — guard restored, shooter removed.';
    }
  }
  return null;
}

// A delivered stone that stops short of the hog line without touching another
// stone never legally entered play.
export function enforceHogLineRule(state) {
  const shooter = state.stones.find((stone) => stone.id === state.activeStoneId);
  if (!shooter || shooter.out || state.deliveryTouchedStone) return null;
  if (shooter.x + SHEET.stoneRadius < SHEET.hogX) {
    shooter.out = true;
    return 'Hog line — the stone never crossed, so it comes off.';
  }
  return null;
}
