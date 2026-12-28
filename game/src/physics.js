// Loch Frost Curling — motion, friction, curl and stone-stone collisions.
// A stone is a plain object: { x, y, vx, vy, spin, team, moving,
// crossedHog, out }. All speeds are px/s; dt is seconds.

import { HOUSE, PHYSICS, SHEET, STONE_R, BACK_LINE_Y } from './config.js';

/** A fresh stone sitting at the hack, ready to be delivered. */
export function makeStone(team, x, y) {
  return {
    team,
    x,
    y,
    vx: 0,
    vy: 0,
    spin: 1, // +1 in-turn, -1 out-turn; set by the thrower before release.
    moving: false,
    crossedHog: false,
    out: false,
    // Brush-trail samples left behind while this stone slides and is swept.
    trail: [],
  };
}

export function speedOf(stone) {
  return Math.hypot(stone.vx, stone.vy);
}

export function distanceToButton(stone) {
  return Math.hypot(stone.x - HOUSE.cx, stone.y - HOUSE.cy);
}

/** True when the stone's centre lies inside the 12-foot ring. */
export function inHouse(stone) {
  return distanceToButton(stone) <= HOUSE.r12;
}

/** True when the stone has left the sheet (side, back or past the hack). */
export function offSheet(stone) {
  return (
    stone.x < SHEET.left + STONE_R ||
    stone.x > SHEET.right - STONE_R ||
    stone.y < BACK_LINE_Y ||
    stone.y > SHEET.bottom - STONE_R
  );
}

/**
 * Advance one stone by dt seconds. Friction slows it along its travel
 * direction; curl pushes it sideways, proportional to speed and spin.
 * Sweeping cuts friction (the stone runs ~15% farther) and straightens
 * the curl. Returns true while the stone is still moving.
 */
export function stepStone(stone, dt, sweeping) {
  if (!stone.moving) return false;
  const speed = speedOf(stone);
  if (speed <= 0) {
    stone.moving = false;
    return false;
  }
  const friction = sweeping ? PHYSICS.frictionSwept : PHYSICS.friction;
  const curlFactor = sweeping ? PHYSICS.curlSwept : 1;

  // Curl acts sideways to travel: for an upward throw, +spin bends right.
  const ux = stone.vx / speed;
  const uy = stone.vy / speed;
  const curlAccel = stone.spin * PHYSICS.curlK * speed * curlFactor;
  // Sideways unit vector (-uy, ux).
  stone.vx += -uy * curlAccel * dt;
  stone.vy += ux * curlAccel * dt;

  // Friction along the (new) travel direction.
  const speed2 = speedOf(stone);
  if (speed2 > 0) {
    const drop = friction * dt;
    if (drop >= speed2) {
      stone.vx = 0;
      stone.vy = 0;
      stone.moving = false;
    } else {
      const keep = (speed2 - drop) / speed2;
      stone.vx *= keep;
      stone.vy *= keep;
    }
  }

  stone.x += stone.vx * dt;
  stone.y += stone.vy * dt;

  if (stone.y < 500) stone.crossedHog = true;

  if (speedOf(stone) < PHYSICS.restSpeed) {
    stone.vx = 0;
    stone.vy = 0;
    stone.moving = false;
  }
  return stone.moving;
}

/**
 * Resolve every overlapping pair of stones as an elastic collision with
 * restitution ~0.9, exchanging momentum along the line of centres so
 * take-outs knock the target away and the shooter rolls on or stops.
 * Stones are also pushed apart so they never rest overlapped.
 */
export function resolveCollisions(stones) {
  const rest = PHYSICS.restitution;
  for (let i = 0; i < stones.length; i++) {
    const a = stones[i];
    if (a.out) continue;
    for (let j = i + 1; j < stones.length; j++) {
      const b = stones[j];
      if (b.out) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minD = STONE_R * 2;
      if (d <= 0 || d >= minD) continue;
      const nx = dx / d;
      const ny = dy / d;
      // Push apart so the circles just touch.
      const overlap = (minD - d) / 2;
      a.x -= nx * overlap;
      a.y -= ny * overlap;
      b.x += nx * overlap;
      b.y += ny * overlap;
      // Relative velocity along the normal.
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const along = rvx * nx + rvy * ny;
      if (along >= 0) continue; // separating already
      const impulse = (-(1 + rest) * along) / 2;
      a.vx -= impulse * nx;
      a.vy -= impulse * ny;
      b.vx += impulse * nx;
      b.vy += impulse * ny;
      if (speedOf(a) >= PHYSICS.restSpeed) a.moving = true;
      if (speedOf(b) >= PHYSICS.restSpeed) b.moving = true;
    }
  }
}

/** True when no stone on the sheet is still sliding. */
export function allAtRest(stones) {
  return stones.every((s) => !s.moving);
}

/**
 * Simulate a delivery with no other stones: returns the predicted path
 * (points every 0.08 s) the aim arrow draws, including the curl bend.
 * Sweeping is assumed off for the preview.
 */
export function simulatePath(x, y, angle, speed, spin) {
  const probe = makeStone('aurora', x, y);
  probe.spin = spin;
  probe.vx = Math.cos(angle) * speed;
  probe.vy = Math.sin(angle) * speed;
  probe.moving = true;
  const points = [];
  const dt = 0.08;
  for (let step = 0; step < 60; step++) {
    stepStone(probe, dt, false);
    points.push({ x: probe.x, y: probe.y });
    if (!probe.moving) break;
  }
  return points;
}
