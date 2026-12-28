// Loch Frost Curling — sheet geometry, physics constants and match rules.
// Every number here is the single source of truth for physics, AI, input
// and rendering, so a shot behaves the same in every module.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

// The sheet, seen from above. The hack sits at the bottom, the house at
// the far (top) end. All coordinates are canvas pixels.
export const SHEET = {
  x: 360,
  y: 70,
  w: 560,
  h: 630,
  // Side lines and back line are inset by the stone radius for play.
  left: 360,
  right: 920,
  top: 70,
  bottom: 700,
};

export const HOUSE = {
  cx: 640,
  cy: 185,
  r12: 96, // 12-foot ring: a stone counts when its centre is inside this.
  r8: 64, // 8-foot ring
  r4: 32, // 4-foot ring
  button: 10,
};

export const HACK = { x: 640, y: 645 };

// Hog lines: a delivered stone must cross the near hog line (y = 500)
// to stay in play; the far hog line marks the house approach.
export const HOG_NEAR_Y = 500;
export const HOG_FAR_Y = 310;
export const TEE_Y = HOUSE.cy;
export const BACK_LINE_Y = 92;

export const STONE_R = 16;

export const PHYSICS = {
  // Base sliding friction: deceleration in px/s^2.
  friction: 55,
  // Friction while a stone is being swept (distance grows ~15%).
  frictionSwept: 48,
  // Curl: lateral acceleration = spin * curlK * speed (px/s^2).
  curlK: 0.055,
  // Curl multiplier while sweeping: sweeping straightens the line.
  curlSwept: 0.3,
  // Stone-stone collision restitution (take-outs keep most of the energy).
  restitution: 0.9,
  // Below this speed a stone is at rest.
  restSpeed: 3,
  // Fastest delivery: drag length maps 0..MAX_DRAG to 0..MAX_SPEED.
  maxDrag: 320,
  maxSpeed: 640,
};

// Match rules.
export const RULES = {
  ends: 4,
  stonesPerTeamPerEnd: 4,
  // A stone that stops short of the near hog line is removed.
  hogRule: true,
};

export const TEAMS = {
  aurora: { name: 'Aurora', color: '#17a398', dark: '#0d6e66', light: '#7fe3d8', label: 'Aurora' },
  ember: { name: 'Ember', color: '#e2572b', dark: '#9c3413', light: '#ff9d76', label: 'Ember' },
};

// Deterministic seeded random, used for ice texture and screenshot setups
// so a render is identical every time it runs.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

export function dist(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.sqrt(dx * dx + dy * dy);
}
