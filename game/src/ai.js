// Loch Frost Curling — the Ember AI opponent.
// One clear job: pick a delivery (angle, speed, spin) for the AI's turn.
// Strategy: draw to the button when tied or behind in the house; take out
// the player's closest stone when the player leads in the house. A small
// random error keeps it human. Same physics as the player — the AI only
// chooses numbers, the engine throws the stone.

import { HACK, HOUSE, PHYSICS, clamp } from './config.js';
import { distanceToButton, inHouse } from './physics.js';

/** Closest stone of a team that is in the house, or null. */
function closestInHouse(stones, team) {
  let best = null;
  let bestD = Infinity;
  for (const s of stones) {
    if (s.team !== team || s.out || !inHouse(s)) continue;
    const d = distanceToButton(s);
    if (d < bestD) {
      bestD = d;
      best = s;
    }
  }
  return best;
}

/**
 * Speed that makes a stone stop `travel` pixels up the sheet from the
 * hack, from v^2 = 2 * friction * travel (friction 55, no sweeping).
 */
function speedForTravel(travel) {
  return Math.sqrt(2 * PHYSICS.friction * Math.max(0, travel));
}

/**
 * Aim from the hack at a target point: returns { angle, speed, spin }.
 * The angle points straight at the target; the spin is chosen so the
 * curl bends the stone onto the target from the side it starts on.
 */
function aimAt(tx, ty, speed, spin) {
  const dx = tx - HACK.x;
  const dy = ty - HACK.y;
  const angle = Math.atan2(dy, dx);
  return { angle, speed, spin };
}

/**
 * Decide the AI delivery for the current end state.
 * `state` carries stones (all stones on the sheet) and the two scores.
 * Returns { angle, speed, spin, plan } where plan is 'draw' or 'takeout'.
 */
export function chooseShot(stones, rng) {
  const playerBest = closestInHouse(stones, 'aurora');
  const aiBest = closestInHouse(stones, 'ember');

  // The player leads in the house when their closest stone beats ours.
  const playerLeads =
    playerBest !== null && (aiBest === null || distanceToButton(playerBest) < distanceToButton(aiBest));

  let shot;
  if (playerLeads) {
    // Take-out: hit the player's closest stone full on, with enough
    // speed to knock it out and roll the shooter into the house.
    const target = playerBest;
    const travel = HACK.y - target.y + 30;
    const speed = speedForTravel(travel) * 1.12;
    shot = aimAt(target.x, target.y, speed, target.x >= HACK.x ? 1 : -1);
    shot.plan = 'takeout';
  } else {
    // Draw: stop on the button, or just behind the AI's own best stone
    // so it guards. Curl in from the open side.
    const guard = aiBest !== null && distanceToButton(aiBest) < 40;
    const ty = guard ? HOUSE.cy + 26 : HOUSE.cy;
    const tx = guard ? HOUSE.cx + (rng() < 0.5 ? -38 : 38) : HOUSE.cx;
    const travel = HACK.y - ty;
    const speed = speedForTravel(travel);
    shot = aimAt(tx, ty, speed, tx >= HACK.x ? 1 : -1);
    shot.plan = 'draw';
  }

  // Small human error: a few pixels of lateral miss, a little speed noise.
  const errAngle = (rng() - 0.5) * 0.02;
  shot.angle += errAngle;
  shot.speed = clamp(shot.speed * (0.97 + rng() * 0.06), 60, PHYSICS.maxSpeed);
  return shot;
}
