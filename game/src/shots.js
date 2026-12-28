// Loch Frost Curling — screenshot states (?shot=cover|aim|scored|takeout).
// Each state is a fixed, seeded setup so the four screenshots are
// reproducible: the same query always shows the same sheet. Shot states
// freeze the match (phase 'frozen') so the render never moves between
// setup and capture.

import { HACK, HOUSE } from './config.js';
import { makeStone, simulatePath } from './physics.js';
import { PHASES } from './game.js';

function stoneAt(game, team, x, y, trail) {
  const s = makeStone(team, x, y);
  s.crossedHog = true;
  if (trail) s.trail = trail;
  game.stones.push(s);
  return s;
}

/** A brush-trail polyline from (x0,y0) to (x1,y1), sampled every ~9 px. */
function trailLine(x0, y0, x1, y1) {
  const pts = [];
  const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 9));
  for (let i = 0; i <= n; i++) {
    pts.push({ x: x0 + ((x1 - x0) * i) / n, y: y0 + ((y1 - y0) * i) / n });
  }
  return pts;
}

/**
 * Build one of the four screenshot states on the game. Returns the state
 * name, or null for an unknown query value (normal play continues).
 */
export function applyShot(game, name) {
  game.resetMatch();
  game.phase = PHASES.FROZEN;

  if (name === 'cover') {
    // Mid-game: 6 stones in and around the house, one sliding stone with
    // a brush trail, scoreboard End 2, Aurora 2 — Ember 1.
    game.end = 2;
    game.scores = { aurora: 2, ember: 1 };
    game.hammer = 'ember';
    game.turn = 'aurora';
    game.throwIndex = 5;
    stoneAt(game, 'aurora', HOUSE.cx - 18, HOUSE.cy + 8);
    stoneAt(game, 'aurora', HOUSE.cx + 42, HOUSE.cy - 30);
    stoneAt(game, 'ember', HOUSE.cx + 6, HOUSE.cy - 14);
    stoneAt(game, 'ember', HOUSE.cx - 62, HOUSE.cy + 52);
    stoneAt(game, 'aurora', HOUSE.cx + 88, HOUSE.cy + 66);
    stoneAt(game, 'ember', HOUSE.cx - 30, HOUSE.cy - 96);
    const sliding = stoneAt(
      game,
      'aurora',
      612,
      342,
      trailLine(640, 470, 612, 342),
    );
    sliding.moving = true;
    sliding.vx = -14;
    sliding.vy = -120;
    game.sweeping = true;
    game.banner = null;
    game.updateClosest();
    return 'cover';
  }

  if (name === 'aim') {
    // The player's delivery: stone at the hack, aim arrow, curl preview
    // and a half-full power meter, two stones already in the house.
    game.end = 1;
    game.scores = { aurora: 0, ember: 0 };
    game.hammer = 'aurora';
    game.turn = 'aurora';
    game.throwIndex = 1;
    game.phase = PHASES.AIM;
    stoneAt(game, 'ember', HOUSE.cx + 30, HOUSE.cy - 20);
    stoneAt(game, 'aurora', HOUSE.cx - 44, HOUSE.cy + 34);
    game.spin = 1;
    const angle = Math.atan2(HOUSE.cy - 40 - HACK.y, HOUSE.cx + 24 - HACK.x);
    const speed = 0.62 * 640;
    game.aim = {
      angle,
      power: 0.62,
      speed,
      spin: 1,
      path: simulatePath(HACK.x, HACK.y, angle, speed, 1),
    };
    game.updateClosest();
    return 'aim';
  }

  if (name === 'scored') {
    // An end just finished: three stones clustered in the house and the
    // "End 3 — Aurora scores 2" banner.
    game.end = 3;
    game.scores = { aurora: 4, ember: 2 };
    game.hammer = 'ember';
    game.turn = 'aurora';
    game.throwIndex = 8;
    game.phase = PHASES.SCORING;
    stoneAt(game, 'aurora', HOUSE.cx - 10, HOUSE.cy + 4);
    stoneAt(game, 'aurora', HOUSE.cx + 22, HOUSE.cy - 18);
    stoneAt(game, 'aurora', HOUSE.cx + 4, HOUSE.cy + 30);
    stoneAt(game, 'ember', HOUSE.cx - 58, HOUSE.cy - 44);
    game.banner = 'End 3 — Aurora scores 2';
    game.updateClosest();
    return 'scored';
  }

  if (name === 'takeout') {
    // The collision moment: the Aurora shooter has just hit Ember's
    // guard; the Ember stone is knocked flying with a trail, the
    // shooter rolls on toward the button.
    game.end = 2;
    game.scores = { aurora: 1, ember: 1 };
    game.hammer = 'aurora';
    game.turn = 'aurora';
    game.throwIndex = 6;
    stoneAt(game, 'aurora', HOUSE.cx - 40, HOUSE.cy + 20);
    stoneAt(game, 'ember', HOUSE.cx + 52, HOUSE.cy + 8);
    const shooter = stoneAt(game, 'aurora', HOUSE.cx + 18, HOUSE.cy - 46);
    shooter.moving = true;
    shooter.vx = 26;
    shooter.vy = -70;
    const flying = stoneAt(
      game,
      'ember',
      HOUSE.cx + 84,
      HOUSE.cy - 108,
      trailLine(HOUSE.cx + 34, HOUSE.cy - 62, HOUSE.cx + 84, HOUSE.cy - 108),
    );
    flying.moving = true;
    flying.vx = 150;
    flying.vy = -190;
    game.sweeping = false;
    game.banner = null;
    game.updateClosest();
    return 'takeout';
  }

  return null;
}
