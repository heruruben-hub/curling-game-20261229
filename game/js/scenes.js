// Fixed demonstration scenes, reached with ?scene=cover|aim|sweep|score.
// Each one is a real match position rendered by the normal game code, so a
// screenshot shows the sheet, house, both teams, brush trail and scoreboard
// exactly as they look in play. Normal play never uses these.

import { SHEET, createStone } from './state.js';

function placeStone(state, team, x, y, handleAngle) {
  const stone = createStone(team, x, y);
  stone.handleAngle = handleAngle;
  stone.deliveredOrder = state.stones.length;
  state.stones.push(stone);
  return stone;
}

function layOutContestedHouse(state) {
  // Shot rock and counters around the button, plus guards out front.
  placeStone(state, 'glacier', SHEET.houseX - 26, SHEET.houseY - 34, 0.6);
  placeStone(state, 'ember', SHEET.houseX + 14, SHEET.houseY + 30, 2.2);
  placeStone(state, 'ember', SHEET.houseX - 74, SHEET.houseY + 52, -0.8);
  placeStone(state, 'glacier', SHEET.houseX + 66, SHEET.houseY - 58, 1.4);
  placeStone(state, 'ember', 842, SHEET.centerY - 66, 0.2); // centre guard
  placeStone(state, 'glacier', 884, SHEET.centerY + 84, -1.9); // corner guard
  placeStone(state, 'glacier', SHEET.houseX - 112, SHEET.houseY - 6, 2.8);
}

function layBrushTrail(state, fromX, toX, baseY, bend) {
  state.brushTrail = [];
  state.stoneTrail = [];
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = fromX + (toX - fromX) * t;
    const y = baseY + Math.sin(t * Math.PI) * bend;
    state.brushTrail.push({ x, y: y - 16, age: (1 - t) * 2.6, strength: 1 });
    state.stoneTrail.push({ x, y, age: (1 - t) * 2.6 });
  }
}

function sceneCover(state) {
  state.endNumber = 3;
  state.scores = { ember: 4, glacier: 3 };
  state.endScores = [
    { ember: 2, glacier: 0 },
    { ember: 0, glacier: 3 },
    { ember: 2, glacier: 0 },
  ];
  state.hammer = 'ember';
  state.deliveryIndex = 9; // Ember's fifth stone is on its way
  layOutContestedHouse(state);
  const sliding = placeStone(state, 'ember', 742, SHEET.centerY + 38, 0.9);
  sliding.vx = 250;
  sliding.vy = -26;
  sliding.spin = 0.8;
  sliding.moving = true;
  state.activeStoneId = sliding.id;
  state.sweepingNow = true;
  state.sweepStamina = 0.72;
  layBrushTrail(state, 470, 742, SHEET.centerY + 58, -34);
  state.message = 'END 3 — EMBER SWEEPS FOR SHOT ROCK';
  state.messageTimer = 999;
  state.phase = 'scene';
}

function sceneAim(state) {
  state.endNumber = 2;
  state.scores = { ember: 2, glacier: 2 };
  state.endScores = [{ ember: 2, glacier: 0 }];
  state.hammer = 'glacier';
  state.deliveryIndex = 6;
  layOutContestedHouse(state);
  state.aimAngle = -0.01;
  state.spin = 0.85;
  state.charge = 0.38;
  state.sweepStamina = 1;
  state.message = 'DRAW AROUND THE GUARD — SPIN BENDS IT HOME';
  state.messageTimer = 999;
  state.phase = 'scene';
}

function sceneSweep(state) {
  state.endNumber = 4;
  state.scores = { ember: 5, glacier: 5 };
  state.endScores = [
    { ember: 2, glacier: 0 },
    { ember: 0, glacier: 3 },
    { ember: 3, glacier: 0 },
    { ember: 0, glacier: 2 },
  ];
  state.hammer = 'ember';
  state.deliveryIndex = 11; // the hammer stone itself
  layOutContestedHouse(state);
  const sliding = placeStone(state, 'ember', 896, SHEET.centerY - 30, 1.7);
  sliding.vx = 168;
  sliding.vy = 12;
  sliding.spin = -0.6;
  sliding.moving = true;
  state.activeStoneId = sliding.id;
  state.sweepingNow = true;
  state.sweepStamina = 0.46;
  layBrushTrail(state, 560, 896, SHEET.centerY - 4, -46);
  state.message = 'THE HAMMER STONE — SWEEP IT TO THE BUTTON!';
  state.messageTimer = 999;
  state.phase = 'scene';
}

function sceneScore(state) {
  state.endNumber = 2;
  state.scores = { ember: 4, glacier: 3 };
  state.endScores = [
    { ember: 2, glacier: 3 },
    { ember: 2, glacier: 0 },
  ];
  state.hammer = 'glacier';
  state.deliveryIndex = 12;
  layOutContestedHouse(state);
  placeStone(state, 'ember', SHEET.houseX + 4, SHEET.houseY - 12, 0.4);
  placeStone(state, 'glacier', SHEET.houseX - 52, SHEET.houseY + 78, -2.4);
  state.endResultText = 'Ember scores 2 — hammer passes to Glacier';
  state.phase = 'endScore';
}

export function applyScreenshotScene(state, sceneName) {
  state.sceneName = sceneName;
  if (sceneName === 'cover') sceneCover(state);
  else if (sceneName === 'aim') sceneAim(state);
  else if (sceneName === 'sweep') sceneSweep(state);
  else if (sceneName === 'score') sceneScore(state);
  else state.sceneName = '';
  return state.sceneName !== '';
}
