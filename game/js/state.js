// Match state for Pebblelight Curling: sheet geometry, teams, ends, hammer and scoring.
// The sheet is drawn left to right: hack on the left, house on the right.

export const VIEW = { width: 1280, height: 720 };

export const SHEET = {
  left: 40,
  top: 104,
  right: 1240,
  bottom: 588,
  centerY: 346,
  hackX: 158,
  hogX: 392,
  teeX: 1032,
  backX: 1184,
  houseX: 1032,
  houseY: 346,
  houseRadius: 118,
  stoneRadius: 17,
};

export const TEAMS = {
  ember: {
    id: 'ember',
    name: 'EMBER',
    handle: '#e4572e',
    handleDark: '#a83a1c',
    glow: '#ffb59d',
    isHuman: true,
  },
  glacier: {
    id: 'glacier',
    name: 'GLACIER',
    handle: '#1b7f9e',
    handleDark: '#0f5570',
    glow: '#a5e3f5',
    isHuman: false,
  },
};

export const TOTAL_ENDS = 4;
export const STONES_PER_TEAM = 6;

let nextStoneId = 1;

export function otherTeam(teamId) {
  return teamId === 'ember' ? 'glacier' : 'ember';
}

export function createStone(teamId, x, y) {
  return {
    id: nextStoneId++,
    team: teamId,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 0,
    handleAngle: -Math.PI / 2,
    moving: false,
    out: false,
    deliveredOrder: -1,
  };
}

export function createMatchState() {
  return {
    phase: 'title', // title | aim | sliding | aiAim | endScore | matchEnd | scene
    endNumber: 1,
    scores: { ember: 0, glacier: 0 },
    endScores: [], // { ember, glacier } per finished end
    hammer: 'glacier', // Glacier holds the hammer first, so the player throws first
    stones: [],
    deliveryIndex: 0, // 0 .. 2*STONES_PER_TEAM-1 within the end
    aimAngle: 0,
    spin: 0.7,
    charge: 0,
    charging: false,
    activeStoneId: null,
    sweepHeld: false,
    sweepStamina: 1,
    sweepingNow: false,
    brushTrail: [], // { x, y, age, strength } swept-ice streaks
    stoneTrail: [], // { x, y, age } faint path of the sliding stone
    particles: [], // { x, y, vx, vy, age, life, kind }
    message: '',
    messageTimer: 0,
    lastShotLabel: '',
    aiTimer: 0,
    aiPlan: null,
    aiWillSweep: false,
    deliveryTouchedStone: false,
    preShotSnapshot: [],
    paused: false,
    showHelp: false,
    muted: false,
    winner: null,
    endResultText: '',
    sceneName: '',
    time: 0,
  };
}

export function firstThrowerOfEnd(state) {
  // The team without the hammer throws first; the hammer throws last.
  return otherTeam(state.hammer);
}

export function currentThrower(state) {
  const first = firstThrowerOfEnd(state);
  return state.deliveryIndex % 2 === 0 ? first : otherTeam(first);
}

export function stonesDeliveredBy(state, teamId) {
  const first = firstThrowerOfEnd(state);
  let count = 0;
  for (let i = 0; i < state.deliveryIndex; i++) {
    const thrower = i % 2 === 0 ? first : otherTeam(first);
    if (thrower === teamId) count++;
  }
  return count;
}

export function stonesLeftFor(state, teamId) {
  return STONES_PER_TEAM - stonesDeliveredBy(state, teamId);
}

export function resetEnd(state) {
  state.stones = [];
  state.deliveryIndex = 0;
  state.activeStoneId = null;
  state.brushTrail = [];
  state.stoneTrail = [];
  state.particles = [];
  state.charge = 0;
  state.charging = false;
  state.sweepStamina = 1;
  state.aiPlan = null;
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - SHEET.houseX, stone.y - SHEET.houseY);
}

export function stoneCountsInHouse(stone) {
  return !stone.out && distanceToButton(stone) - SHEET.stoneRadius <= SHEET.houseRadius;
}

export function stonesInHouse(state) {
  return state.stones
    .filter(stoneCountsInHouse)
    .sort((a, b) => distanceToButton(a) - distanceToButton(b));
}

// The team holding shot rock scores one point per stone closer than the
// opponent's best stone in the house. A blank end scores nothing.
export function scoreCurrentEnd(state) {
  const inHouse = stonesInHouse(state);
  if (inHouse.length === 0) return { ember: 0, glacier: 0, scoringTeam: null };
  const scoringTeam = inHouse[0].team;
  const opponentBest = inHouse.find((stone) => stone.team !== scoringTeam);
  const limit = opponentBest ? distanceToButton(opponentBest) : Infinity;
  const points = inHouse.filter(
    (stone) => stone.team === scoringTeam && distanceToButton(stone) < limit,
  ).length;
  const result = { ember: 0, glacier: 0, scoringTeam };
  result[scoringTeam] = points;
  return result;
}

export function shotRockTeam(state) {
  const inHouse = stonesInHouse(state);
  return inHouse.length ? inHouse[0].team : null;
}

export function isGuardStone(stone) {
  // A guard sits between the hog line and the house, outside the rings.
  return (
    !stone.out &&
    stone.x > SHEET.hogX &&
    stone.x < SHEET.teeX - SHEET.houseRadius &&
    !stoneCountsInHouse(stone)
  );
}

export function takePreShotSnapshot(state) {
  state.preShotSnapshot = state.stones.map((stone) => ({
    id: stone.id,
    team: stone.team,
    x: stone.x,
    y: stone.y,
    wasGuard: isGuardStone(stone),
  }));
}

export function setMessage(state, text, seconds = 3.2) {
  state.message = text;
  state.messageTimer = seconds;
}
