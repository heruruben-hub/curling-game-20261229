// Rendering for Pebblelight Curling: the sheet from above, house rings,
// granite stones with coloured handles, brush trail, scoreboard HUD with
// end, hammer and score, power and spin meters, and overlay panels.

import {
  SHEET,
  TEAMS,
  TOTAL_ENDS,
  STONES_PER_TEAM,
  currentThrower,
  distanceToButton,
  stonesInHouse,
  stonesLeftFor,
} from './state.js';
import { predictTrajectory, speedForCharge, weightLabelForCharge } from './physics.js';

const INK = '#10233b';
const GOLD = '#e9b44c';

// Deterministic pebble speckle so the ice looks the same every frame.
const PEBBLES = (() => {
  const dots = [];
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 900; i++) {
    dots.push({
      x: SHEET.left + rand() * (SHEET.right - SHEET.left),
      y: SHEET.top + rand() * (SHEET.bottom - SHEET.top),
      r: 0.8 + rand() * 1.7,
      a: 0.05 + rand() * 0.12,
    });
  }
  return dots;
})();

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawText(ctx, text, x, y, size, color, align = 'center', weight = 'bold') {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", Arial, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

export function drawGame(ctx, state) {
  drawRinkSurround(ctx, state);
  drawSheetIce(ctx);
  drawHouseRings(ctx);
  drawSheetLines(ctx);
  drawBrushTrail(ctx, state);
  drawStoneTrail(ctx, state);
  if (state.phase === 'aim' || state.sceneName === 'aim') drawAimPreview(ctx, state);
  drawAllStones(ctx, state);
  if (state.sweepingNow) drawBrush(ctx, state);
  drawParticles(ctx, state);
  drawScoreboardHud(ctx, state);
  drawControlPanel(ctx, state);
  if (state.message && state.messageTimer > 0) drawMessageBanner(ctx, state);
  if (state.phase === 'title') drawTitleOverlay(ctx, state);
  if (state.phase === 'endScore') drawEndScoreOverlay(ctx, state);
  if (state.phase === 'matchEnd') drawMatchEndOverlay(ctx, state);
  if (state.showHelp) drawHelpOverlay(ctx);
  if (state.paused) drawPausedOverlay(ctx);
}

function drawRinkSurround(ctx, state) {
  const sky = ctx.createLinearGradient(0, 0, 0, 720);
  sky.addColorStop(0, '#0a1a2e');
  sky.addColorStop(0.55, '#12314d');
  sky.addColorStop(1, '#0a1a2e');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, 1280, 720);
  // Lantern dots along the top and bottom edges of the rink hall.
  for (let i = 0; i < 16; i++) {
    const x = 48 + i * 79;
    const flicker = 0.55 + 0.25 * Math.sin(state.time * 2.2 + i * 1.7);
    ctx.fillStyle = `rgba(255, 196, 110, ${flicker})`;
    ctx.beginPath();
    ctx.arc(x, 94, 3, 0, Math.PI * 2);
    ctx.arc(x, 598, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Wooden boards around the sheet.
  ctx.fillStyle = '#5d4028';
  roundedRect(ctx, SHEET.left - 14, SHEET.top - 14, SHEET.right - SHEET.left + 28, SHEET.bottom - SHEET.top + 28, 18);
  ctx.fill();
  ctx.fillStyle = '#77552f';
  roundedRect(ctx, SHEET.left - 8, SHEET.top - 8, SHEET.right - SHEET.left + 16, SHEET.bottom - SHEET.top + 16, 14);
  ctx.fill();
}

function drawSheetIce(ctx) {
  const ice = ctx.createLinearGradient(SHEET.left, SHEET.top, SHEET.right, SHEET.bottom);
  ice.addColorStop(0, '#dceef7');
  ice.addColorStop(0.5, '#eef7fb');
  ice.addColorStop(1, '#d4e9f4');
  ctx.fillStyle = ice;
  roundedRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 10);
  ctx.fill();
  ctx.save();
  roundedRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 10);
  ctx.clip();
  // Faint lengthwise lanes from the ice maker's passes.
  for (let i = 0; i < 8; i++) {
    if (i % 2) continue;
    ctx.fillStyle = 'rgba(120, 175, 210, 0.07)';
    const laneH = (SHEET.bottom - SHEET.top) / 8;
    ctx.fillRect(SHEET.left, SHEET.top + i * laneH, SHEET.right - SHEET.left, laneH);
  }
  for (const dot of PEBBLES) {
    ctx.fillStyle = `rgba(90, 140, 175, ${dot.a})`;
    ctx.beginPath();
    ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
    ctx.fill();
  }
  // The club name painted under the ice.
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillStyle = 'rgba(27, 90, 130, 0.13)';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('P E B B L E L I G H T', 600, SHEET.centerY + 128);
  ctx.restore();
}

function drawHouseRings(ctx) {
  const rings = [
    [SHEET.houseRadius, '#2b6cb0'],
    [88, '#f7fafc'],
    [58, '#c53030'],
    [28, '#f7fafc'],
  ];
  for (const [radius, color] of rings) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(SHEET.houseX, SHEET.houseY, radius, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(16, 35, 59, 0.35)';
  ctx.lineWidth = 1.5;
  for (const [radius] of rings) {
    ctx.beginPath();
    ctx.arc(SHEET.houseX, SHEET.houseY, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#c53030';
  ctx.beginPath();
  ctx.arc(SHEET.houseX, SHEET.houseY, 7, 0, Math.PI * 2);
  ctx.fill();
}

function drawSheetLines(ctx) {
  ctx.save();
  roundedRect(ctx, SHEET.left, SHEET.top, SHEET.right - SHEET.left, SHEET.bottom - SHEET.top, 10);
  ctx.clip();
  // Centre line.
  ctx.strokeStyle = 'rgba(43, 108, 176, 0.4)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(SHEET.left, SHEET.centerY);
  ctx.lineTo(SHEET.right, SHEET.centerY);
  ctx.stroke();
  // Hog line: a stone must cross it to stay in play.
  ctx.fillStyle = 'rgba(197, 48, 48, 0.75)';
  ctx.fillRect(SHEET.hogX - 5, SHEET.top, 10, SHEET.bottom - SHEET.top);
  drawText(ctx, 'HOG LINE', SHEET.hogX, SHEET.bottom - 16, 13, 'rgba(140, 30, 30, 0.85)');
  // Tee line and back line.
  ctx.strokeStyle = 'rgba(16, 35, 59, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(SHEET.teeX, SHEET.top);
  ctx.lineTo(SHEET.teeX, SHEET.bottom);
  ctx.moveTo(SHEET.backX, SHEET.top);
  ctx.lineTo(SHEET.backX, SHEET.bottom);
  ctx.stroke();
  drawText(ctx, 'BACK LINE', SHEET.backX, SHEET.bottom - 16, 12, 'rgba(16, 35, 59, 0.6)');
  // Free-guard zone shading between hog line and house.
  ctx.fillStyle = 'rgba(233, 180, 76, 0.045)';
  ctx.fillRect(SHEET.hogX + 5, SHEET.top, SHEET.teeX - SHEET.houseRadius - SHEET.hogX - 5, SHEET.bottom - SHEET.top);
  drawText(ctx, 'FREE-GUARD ZONE', 650, SHEET.bottom - 16, 13, 'rgba(146, 104, 26, 0.8)');
  // The hack the thrower pushes from.
  ctx.fillStyle = '#2d3748';
  roundedRect(ctx, SHEET.hackX - 26, SHEET.centerY - 30, 12, 60, 4);
  ctx.fill();
  drawText(ctx, 'HACK', SHEET.hackX - 20, SHEET.centerY + 52, 12, 'rgba(16, 35, 59, 0.6)');
  ctx.restore();
}

function drawBrushTrail(ctx, state) {
  // The glossy swept path: sweeping melts the pebble and leaves a shining band.
  const points = state.brushTrail.filter((point) => point.age < 5.5);
  if (points.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const passes = [
    [34, 'rgba(110, 195, 240, 0.55)'],
    [18, 'rgba(200, 238, 255, 0.65)'],
    [7, 'rgba(255, 255, 255, 0.85)'],
  ];
  for (const [width, color] of passes) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
    ctx.stroke();
  }
  ctx.restore();
}

function drawStoneTrail(ctx, state) {
  for (const point of state.stoneTrail) {
    const alpha = Math.max(0, 0.35 - point.age * 0.08);
    if (alpha <= 0.01) continue;
    ctx.fillStyle = `rgba(70, 120, 160, ${alpha})`;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawAimPreview(ctx, state) {
  const charge = state.charging || state.sceneName === 'aim' ? state.charge : 0.38;
  const speed = speedForCharge(charge);
  const { points, restX, restY } = predictTrajectory(state.aimAngle, speed, state.spin);
  ctx.save();
  points.forEach((point, index) => {
    if (index % 2) return;
    const t = index / Math.max(1, points.length);
    ctx.fillStyle = `rgba(228, 87, 46, ${0.25 + t * 0.65})`;
    ctx.beginPath();
    ctx.arc(point.x, point.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  });
  // Ghost stone where it would come to rest, if nothing is in the way.
  ctx.strokeStyle = 'rgba(228, 87, 46, 0.9)';
  ctx.lineWidth = 2.5;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.arc(restX, restY, SHEET.stoneRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
  drawStoneShape(ctx, SHEET.hackX, SHEET.centerY, TEAMS.ember, -Math.PI / 2, 1);
}

function countingStoneIds(state) {
  const inHouse = stonesInHouse(state);
  if (!inHouse.length) return new Set();
  const team = inHouse[0].team;
  const opponentBest = inHouse.find((stone) => stone.team !== team);
  const limit = opponentBest ? distanceToButton(opponentBest) : Infinity;
  return new Set(
    inHouse
      .filter((stone) => stone.team === team && distanceToButton(stone) < limit)
      .map((stone) => stone.id),
  );
}

function drawAllStones(ctx, state) {
  const counting = countingStoneIds(state);
  const sorted = [...state.stones].filter((stone) => !stone.out).sort((a, b) => a.y - b.y);
  for (const stone of sorted) {
    if (counting.has(stone.id)) {
      const pulse = 3 + Math.sin(state.time * 4) * 1.6;
      ctx.strokeStyle = GOLD;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(stone.x, stone.y, SHEET.stoneRadius + 5 + pulse, 0, Math.PI * 2);
      ctx.stroke();
    }
    drawStoneShape(ctx, stone.x, stone.y, TEAMS[stone.team], stone.handleAngle, 1);
    if (stone.id === state.activeStoneId && stone.moving) {
      drawText(ctx, '▼', stone.x, stone.y - SHEET.stoneRadius - 14, 15, TEAMS[stone.team].handleDark);
    }
  }
}

function drawStoneShape(ctx, x, y, team, handleAngle, alpha) {
  const r = SHEET.stoneRadius;
  ctx.save();
  ctx.globalAlpha = alpha;
  // Shadow.
  ctx.fillStyle = 'rgba(20, 50, 80, 0.28)';
  ctx.beginPath();
  ctx.ellipse(x + 3, y + 5, r, r * 0.82, 0, 0, Math.PI * 2);
  ctx.fill();
  // Granite body.
  const granite = ctx.createRadialGradient(x - 6, y - 7, 3, x, y, r + 2);
  granite.addColorStop(0, '#9fb2c1');
  granite.addColorStop(0.55, '#64798c');
  granite.addColorStop(1, '#3d4f61');
  ctx.fillStyle = granite;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(16, 35, 59, 0.55)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // Running band highlight.
  ctx.strokeStyle = 'rgba(230, 242, 250, 0.75)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(x, y, r - 4, Math.PI * 0.9, Math.PI * 1.65);
  ctx.stroke();
  // Team-coloured handle, rotating with the stone's spin.
  ctx.translate(x, y);
  ctx.rotate(handleAngle);
  ctx.fillStyle = team.handleDark;
  roundedRect(ctx, -11, -4.5, 22, 9, 4.5);
  ctx.fill();
  ctx.fillStyle = team.handle;
  roundedRect(ctx, -11, -4.5, 22, 5.5, 3);
  ctx.fill();
  ctx.fillStyle = '#f7fafc';
  ctx.beginPath();
  ctx.arc(0, 0, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function activeStone(state) {
  return state.stones.find((stone) => stone.id === state.activeStoneId) || null;
}

function drawBrush(ctx, state) {
  const stone = activeStone(state);
  if (!stone) return;
  const speed = Math.hypot(stone.vx, stone.vy) || 1;
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  const wiggle = Math.sin(state.time * 30) * 13;
  const brushX = stone.x + ux * 34 - uy * wiggle;
  const brushY = stone.y + uy * 34 + ux * wiggle;
  ctx.save();
  // Handle reaching back toward the sweeper.
  ctx.strokeStyle = '#8a5a2b';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(brushX, brushY);
  ctx.lineTo(brushX - ux * 66 - uy * 34, brushY - uy * 66 + ux * 34);
  ctx.stroke();
  // Brush head with bristles.
  ctx.translate(brushX, brushY);
  ctx.rotate(Math.atan2(uy, ux));
  ctx.fillStyle = '#274b73';
  roundedRect(ctx, -7, -24, 14, 48, 5);
  ctx.fill();
  ctx.fillStyle = '#e9b44c';
  roundedRect(ctx, -7, -24, 14, 8, 4);
  ctx.fill();
  ctx.strokeStyle = 'rgba(240, 248, 255, 0.9)';
  ctx.lineWidth = 2;
  for (let i = -20; i <= 20; i += 5) {
    ctx.beginPath();
    ctx.moveTo(6, i);
    ctx.lineTo(13, i + 2);
    ctx.stroke();
  }
  ctx.restore();
  drawText(ctx, 'SWEEPING!', brushX, brushY - 44, 16, '#0f5570');
}

function drawParticles(ctx, state) {
  for (const particle of state.particles) {
    const t = particle.age / particle.life;
    if (particle.kind === 'ring') {
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.75 * (1 - t)})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, 8 + t * 34, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      ctx.fillStyle = `rgba(235, 248, 255, ${0.9 * (1 - t)})`;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawHammerBadge(ctx, x, y, teamId) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.6);
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(-2.5, -4, 5, 22);
  ctx.fillStyle = '#cbd5e0';
  roundedRect(ctx, -11, -13, 22, 10, 3);
  ctx.fill();
  ctx.restore();
  drawText(ctx, `HAMMER: ${TEAMS[teamId].name}`, x + 16, y, 15, GOLD, 'left');
}

function drawStonePips(ctx, x, y, teamId, left, alignRight) {
  for (let i = 0; i < STONES_PER_TEAM; i++) {
    const px = alignRight ? x - i * 22 : x + i * 22;
    ctx.beginPath();
    ctx.arc(px, y, 8, 0, Math.PI * 2);
    if (i < left) {
      ctx.fillStyle = TEAMS[teamId].handle;
      ctx.fill();
      ctx.fillStyle = '#f7fafc';
      ctx.beginPath();
      ctx.arc(px, y, 2.6, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawScoreboardHud(ctx, state) {
  ctx.fillStyle = 'rgba(8, 24, 42, 0.92)';
  ctx.fillRect(0, 0, 1280, 86);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 86, 1280, 3);
  drawText(ctx, 'PEBBLELIGHT CURLING', 24, 26, 19, '#f7fafc', 'left');
  drawText(ctx, 'you throw EMBER · the Glacier skip answers', 24, 54, 13.5, '#a9c6de', 'left', 'normal');

  // Ember score block.
  drawText(ctx, 'EMBER', 470, 24, 17, TEAMS.ember.glow);
  drawText(ctx, String(state.scores.ember), 470, 58, 36, '#ffffff');
  drawStonePips(ctx, 318, 58, 'ember', stonesLeftFor(state, 'ember'), false);

  // End indicator in the middle.
  ctx.fillStyle = 'rgba(233, 180, 76, 0.16)';
  roundedRect(ctx, 560, 8, 160, 70, 10);
  ctx.fill();
  drawText(ctx, state.endNumber > TOTAL_ENDS ? 'EXTRA END' : `END ${state.endNumber} / ${TOTAL_ENDS}`, 640, 30, 22, GOLD);
  const thrower = state.phase === 'matchEnd' ? state.winner || 'ember' : currentThrower(state);
  const throwerText =
    state.phase === 'endScore'
      ? `${TEAMS[thrower].name} FIRST NEXT END`
      : `${TEAMS[thrower].name} TO THROW`;
  drawText(ctx, throwerText, 640, 60, 13.5, '#f7fafc');

  // Glacier score block.
  drawText(ctx, 'GLACIER', 812, 24, 17, TEAMS.glacier.glow);
  drawText(ctx, String(state.scores.glacier), 812, 58, 36, '#ffffff');
  drawStonePips(ctx, 908, 58, 'glacier', stonesLeftFor(state, 'glacier'), false);

  drawHammerBadge(ctx, 1052, 34, state.hammer);
  drawText(ctx, state.muted ? 'M: sound off' : 'M: sound on · H: help', 1052, 64, 13, '#a9c6de', 'left', 'normal');
}

function drawControlPanel(ctx, state) {
  ctx.fillStyle = 'rgba(8, 24, 42, 0.92)';
  ctx.fillRect(0, 606, 1280, 114);
  ctx.fillStyle = GOLD;
  ctx.fillRect(0, 606, 1280, 3);

  drawSpinDial(ctx, state);
  drawPowerMeter(ctx, state);
  drawSweepMeter(ctx, state);
}

function drawSpinDial(ctx, state) {
  const cx = 112;
  const cy = 664;
  drawText(ctx, 'SPIN  A / D', cx, 626, 14, '#a9c6de');
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(cx, cy, 30, Math.PI * 0.85, Math.PI * 2.15);
  ctx.stroke();
  const angle = Math.PI * 1.5 + state.spin * 0.95;
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(angle) * 28, cy + Math.sin(angle) * 28);
  ctx.stroke();
  ctx.fillStyle = '#f7fafc';
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  const curlText = state.spin > 0.15 ? 'curls right ↷' : state.spin < -0.15 ? 'curls left ↶' : 'runs straight';
  drawText(ctx, curlText, cx, 706, 13.5, '#f7fafc', 'center', 'normal');
}

function drawPowerMeter(ctx, state) {
  const x = 220;
  const y = 644;
  const w = 620;
  const h = 26;
  const aiming = state.phase === 'aim' || state.sceneName === 'aim';
  drawText(
    ctx,
    aiming ? `WEIGHT — ${weightLabelForCharge(state.charge)}` : 'WEIGHT',
    x + w / 2,
    628,
    16,
    aiming ? '#ffffff' : '#7d99b5',
  );
  const zones = [
    [0, 0.24, '#63b3ed', 'GUARD'],
    [0.24, 0.4, '#48bb78', 'DRAW'],
    [0.4, 0.55, '#ecc94b', 'FIRM'],
    [0.55, 0.72, '#ed8936', 'HIT+ROLL'],
    [0.72, 1, '#e4572e', 'TAKEOUT'],
  ];
  for (const [from, to, color, label] of zones) {
    ctx.fillStyle = color;
    ctx.globalAlpha = aiming ? 0.9 : 0.35;
    ctx.fillRect(x + from * w, y, (to - from) * w - 2, h);
    ctx.globalAlpha = 1;
    drawText(ctx, label, x + ((from + to) / 2) * w, y + h + 13, 12, '#a9c6de');
  }
  if (aiming) {
    const markerX = x + state.charge * w;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(markerX, y - 8);
    ctx.lineTo(markerX - 8, y - 20);
    ctx.lineTo(markerX + 8, y - 20);
    ctx.closePath();
    ctx.fill();
    ctx.fillRect(markerX - 2, y - 4, 4, h + 8);
  }
  const hint =
    state.phase === 'aim'
      ? 'Mouse aims · hold mouse / SPACE to charge · release to deliver'
      : state.phase === 'aiAim'
        ? state.lastShotLabel || 'Glacier is reading the ice…'
        : state.phase === 'sliding'
          ? 'Hold SPACE or mouse to sweep — sweeping carries it farther and straighter'
          : 'P pause · R restart match · H help';
  drawText(ctx, hint, x + w / 2, 707, 14.5, '#d7e7f4', 'center', 'normal');
}

function drawSweepMeter(ctx, state) {
  const x = 896;
  const y = 644;
  const w = 330;
  const sliding = state.phase === 'sliding' || state.sweepingNow;
  drawText(ctx, sliding ? 'SWEEP!  hold SPACE / mouse' : 'SWEEP STAMINA', x + w / 2, 628, 16, sliding ? GOLD : '#7d99b5');
  ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
  roundedRect(ctx, x, y, w, 26, 6);
  ctx.fill();
  const fill = Math.max(0, Math.min(1, state.sweepStamina));
  const gradient = ctx.createLinearGradient(x, y, x + w, y);
  gradient.addColorStop(0, '#2b6cb0');
  gradient.addColorStop(1, '#63d2f2');
  ctx.fillStyle = gradient;
  if (fill > 0.02) {
    roundedRect(ctx, x, y, w * fill, 26, 6);
    ctx.fill();
  }
  drawText(ctx, 'SWEEP POWER', x + w / 2, y + 13, 13, 'rgba(255, 255, 255, 0.85)');
  drawText(ctx, state.sweepingNow ? 'ice is shining — friction dropping' : 'sweeping bends the line straight', x + w / 2, 706, 13.5, '#a9c6de', 'center', 'normal');
}

function drawMessageBanner(ctx, state) {
  ctx.font = 'bold 21px "Trebuchet MS", Arial, sans-serif';
  const width = ctx.measureText(state.message).width + 56;
  ctx.fillStyle = 'rgba(8, 24, 42, 0.88)';
  roundedRect(ctx, 640 - width / 2, 116, width, 44, 12);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2;
  roundedRect(ctx, 640 - width / 2, 116, width, 44, 12);
  ctx.stroke();
  drawText(ctx, state.message, 640, 138, 21, '#ffffff');
}

function drawPanel(ctx, w, h) {
  const x = 640 - w / 2;
  const y = 360 - h / 2;
  ctx.fillStyle = 'rgba(6, 20, 36, 0.9)';
  roundedRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.5;
  roundedRect(ctx, x, y, w, h, 18);
  ctx.stroke();
  return { x, y };
}

function drawTitleOverlay(ctx, state) {
  const { y } = drawPanel(ctx, 760, 430);
  ctx.font = 'bold 54px Georgia, serif';
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Pebblelight Curling', 640, y + 62);
  drawText(ctx, 'Four ends against the Glacier skip. Closest stone scores — hammer throws last.', 640, y + 108, 17, '#cfe3f2', 'center', 'normal');
  const lines = [
    'Mouse aims the stone — the dotted line bends with your spin',
    'A / D  set the spin: the stone curls left or right as it slows',
    'Hold mouse or SPACE to charge the weight, release to deliver',
    'While it slides, hold SPACE / mouse to sweep it farther',
    'Guards, draws, freezes and takeouts all earn their keep',
  ];
  lines.forEach((line, index) => {
    drawText(ctx, line, 640, y + 152 + index * 34, 17.5, '#e8f2fa', 'center', 'normal');
  });
  const pulse = 0.75 + 0.25 * Math.sin(state.time * 4);
  ctx.globalAlpha = pulse;
  drawText(ctx, 'Click or press ENTER to throw the first stone', 640, y + 382, 21, GOLD);
  ctx.globalAlpha = 1;
}

function drawEndScoreTable(ctx, state, topY) {
  const colX = [470, 590, 700, 810];
  drawText(ctx, 'END', colX[0], topY, 15, '#a9c6de');
  for (let end = 1; end <= TOTAL_ENDS; end++) {
    drawText(ctx, String(end), colX[0] + end * 74, topY, 15, '#a9c6de');
  }
  drawText(ctx, 'TOTAL', colX[0] + 5 * 74, topY, 15, GOLD);
  const rows = [
    ['EMBER', 'ember', TEAMS.ember.glow],
    ['GLACIER', 'glacier', TEAMS.glacier.glow],
  ];
  rows.forEach(([label, teamId, color], row) => {
    const y = topY + 36 + row * 38;
    drawText(ctx, label, colX[0], y, 17, color);
    for (let end = 0; end < TOTAL_ENDS; end++) {
      const value = state.endScores[end] ? state.endScores[end][teamId] : '·';
      drawText(ctx, String(value), colX[0] + (end + 1) * 74, y, 20, '#ffffff');
    }
    drawText(ctx, String(state.scores[teamId]), colX[0] + 5 * 74, y, 22, GOLD);
  });
}

function drawEndScoreOverlay(ctx, state) {
  const { y } = drawPanel(ctx, 720, 380);
  drawText(ctx, `END ${state.endNumber} COMPLETE`, 640, y + 52, 34, '#ffffff');
  drawText(ctx, state.endResultText, 640, y + 96, 19, GOLD);
  drawEndScoreTable(ctx, state, y + 150);
  drawHammerBadge(ctx, 520, y + 292, state.hammer);
  drawText(ctx, 'throws last next end', 700, y + 292, 15, '#cfe3f2', 'left', 'normal');
  drawText(ctx, 'Click or press ENTER for the next end', 640, y + 338, 18, '#ffffff');
}

function drawMatchEndOverlay(ctx, state) {
  const { y } = drawPanel(ctx, 720, 400);
  const winnerName = state.winner ? TEAMS[state.winner].name : 'NOBODY';
  drawText(ctx, `${winnerName} WINS THE MATCH`, 640, y + 58, 36, '#ffffff');
  drawText(ctx, state.endResultText, 640, y + 104, 18, GOLD);
  drawEndScoreTable(ctx, state, y + 158);
  drawText(ctx, 'Press R or click to play another match', 640, y + 356, 19, '#ffffff');
}

function drawHelpOverlay(ctx) {
  const { y } = drawPanel(ctx, 780, 470);
  drawText(ctx, 'HOW TO PLAY', 640, y + 46, 30, '#ffffff');
  const lines = [
    'Each end, both skips throw 6 stones, alternating. The hammer throws last.',
    'Only the team with the stone closest to the button scores:',
    'one point for each of its stones closer than the opponent\u2019s best.',
    'A blank end keeps the hammer where it is; otherwise it changes hands.',
    '',
    'Mouse — aim.   A / D or Q / E — spin (curl).',
    'Hold mouse / SPACE — charge weight. Release — deliver.',
    'Hold SPACE / mouse while sliding — sweep: less friction, straighter line.',
    'Stones that stop before the hog line, or slide past the back line, come off.',
    'Early guards are protected: removing one restores it and costs your stone.',
    'P — pause.   R — restart.   M — mute.   H — close help.',
  ];
  lines.forEach((line, index) => {
    drawText(ctx, line, 640, y + 96 + index * 31, 16.5, '#e8f2fa', 'center', 'normal');
  });
}

function drawPausedOverlay(ctx) {
  ctx.fillStyle = 'rgba(6, 20, 36, 0.55)';
  ctx.fillRect(0, 0, 1280, 720);
  drawText(ctx, 'PAUSED — press P to resume', 640, 360, 34, '#ffffff');
}
