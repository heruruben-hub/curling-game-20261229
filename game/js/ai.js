// The Glacier skip: reads the house, then picks a guard, a draw, a freeze or
// a takeout, with human-sized errors in line and weight.

import { SHEET, distanceToButton, isGuardStone, stonesInHouse } from './state.js';
import { ICE_FRICTION } from './physics.js';

function gaussianError(sigma) {
  const u = Math.max(1e-6, Math.random());
  const v = Math.random();
  return sigma * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Speed that lets a stone coast `distance` px and stop there.
function speedToStopAt(distance) {
  return Math.sqrt(2 * ICE_FRICTION * Math.max(40, distance));
}

// Aim at a target point, allowing for the curl the spin will add on the way.
function shotAtPoint(targetX, targetY, speed, spin, curlAllowance) {
  const aimY = targetY - spin * curlAllowance;
  const angle = Math.atan2(aimY - SHEET.centerY, targetX - SHEET.hackX);
  return { angle, speed, spin };
}

export function chooseAiShot(state) {
  const inHouse = stonesInHouse(state);
  const emberBest = inHouse.find((stone) => stone.team === 'ember');
  const glacierBest = inHouse.find((stone) => stone.team === 'glacier');
  const glacierCounting =
    glacierBest && (!emberBest || distanceToButton(glacierBest) < distanceToButton(emberBest));
  const spin = (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.5);
  const lateInEnd = state.deliveryIndex >= 8;

  let plan;
  if (emberBest && distanceToButton(emberBest) < 92 && Math.random() < 0.78) {
    // Takeout: hit the shot rock square and roll a little.
    const dist = Math.hypot(emberBest.x - SHEET.hackX, emberBest.y - SHEET.centerY);
    plan = {
      ...shotAtPoint(emberBest.x, emberBest.y, speedToStopAt(dist + 240), spin, 34),
      label: 'Glacier calls the takeout',
      willSweep: false,
    };
  } else if (glacierCounting && state.deliveryIndex < 9 && Math.random() < 0.6) {
    // Sitting shot: hide behind a centre guard.
    const guardX = 806 + Math.random() * 60;
    const guardY = SHEET.centerY + (Math.random() - 0.5) * 90;
    const dist = Math.hypot(guardX - SHEET.hackX, guardY - SHEET.centerY);
    plan = {
      ...shotAtPoint(guardX, guardY, speedToStopAt(dist), spin, 40),
      label: 'Glacier guards the house',
      willSweep: true,
    };
  } else if (emberBest && !lateInEnd && Math.random() < 0.35) {
    // Freeze: draw right up against the shot rock.
    const targetX = emberBest.x - SHEET.stoneRadius * 2 - 4;
    const targetY = emberBest.y;
    const dist = Math.hypot(targetX - SHEET.hackX, targetY - SHEET.centerY);
    plan = {
      ...shotAtPoint(targetX, targetY, speedToStopAt(dist + 26), spin, 52),
      label: 'Glacier tries the freeze',
      willSweep: true,
    };
  } else {
    // Draw to the button, or to the side the guards leave open.
    const guards = state.stones.filter(isGuardStone);
    const openSide = guards.length && guards[0].y < SHEET.centerY ? 1 : -1;
    const targetX = SHEET.houseX + (Math.random() - 0.5) * 44;
    const targetY = SHEET.houseY + openSide * Math.random() * 40;
    const dist = Math.hypot(targetX - SHEET.hackX, targetY - SHEET.centerY);
    plan = {
      ...shotAtPoint(targetX, targetY, speedToStopAt(dist), spin, 56),
      label: 'Glacier draws to the button',
      willSweep: true,
    };
  }

  // Human hands: a touch of line and weight error on every delivery.
  plan.angle += gaussianError(0.0055);
  plan.speed *= 1 + gaussianError(0.022);
  return plan;
}
