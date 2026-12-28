// Loch Frost Curling — match state machine.
// One clear job: ends, turns, hammer, scoring and the win. A match is 4
// ends; each end is 4 stones per team (8 throws), alternating, the hammer
// team throwing last. Only the team whose stone is closest to the button
// scores, 1 point per stone closer than the opponent's closest. The team
// that did not score takes the hammer next end; a tie after 4 ends plays
// one extra end.

import { HACK, HOUSE, RULES, TEAMS, clamp, mulberry32 } from './config.js';
import {
  allAtRest,
  distanceToButton,
  inHouse,
  makeStone,
  offSheet,
  resolveCollisions,
  speedOf,
  stepStone,
} from './physics.js';
import { chooseShot } from './ai.js';

export const PHASES = {
  AIM: 'aim', // waiting for the player's delivery
  SLIDING: 'sliding', // a stone is travelling
  AI: 'ai', // the AI is thinking
  SCORING: 'scoring', // end banner showing, before the next end
  OVER: 'over', // match finished
  FROZEN: 'frozen', // screenshot state: rendered once, never advanced
};

export class CurlingGame {
  constructor(sound) {
    this.sound = sound;
    this.rng = mulberry32(20261228);
    this.resetMatch();
  }

  resetMatch() {
    this.end = 1;
    this.extraEnd = false;
    this.scores = { aurora: 0, ember: 0 };
    this.hammer = 'aurora'; // the player holds the hammer in end 1
    this.stones = [];
    this.throwIndex = 0;
    this.phase = PHASES.AIM;
    this.turn = 'ember'; // non-hammer throws first
    this.aim = null;
    this.spin = 1;
    this.sweeping = false;
    this.banner = null;
    this.closestStone = null;
    this.matchWinner = null;
    this.aiTimer = 0;
    this.lastCollisionAt = 0;
    this.updateClosest();
  }

  /** Who throws next: alternate, hammer team throws last (odd indices). */
  nextThrower() {
    const hammerThrowsLast = this.throwIndex % 2 === 1;
    return hammerThrowsLast ? this.hammer : this.otherTeam(this.hammer);
  }

  otherTeam(team) {
    return team === 'aurora' ? 'ember' : 'aurora';
  }

  get endLabel() {
    return this.extraEnd ? 'Extra end' : `End ${this.end}/${RULES.ends}`;
  }

  /** Begin an end: clear the sheet, first throw to the non-hammer team. */
  startEnd() {
    this.stones = [];
    this.throwIndex = 0;
    this.banner = null;
    this.closestStone = null;
    this.beginTurn();
  }

  beginTurn() {
    this.turn = this.nextThrower();
    this.aim = null;
    this.sweeping = false;
    if (this.turn === 'ember') {
      this.phase = PHASES.AI;
      this.aiTimer = 0.9 + this.rng() * 0.7; // a short "thinking" pause
    } else {
      this.phase = PHASES.AIM;
    }
  }

  /** Deliver a stone from the hack with the given aim. */
  throwStone(angle, speed, spin) {
    if (this.phase !== PHASES.AIM && this.phase !== PHASES.AI) return false;
    const stone = makeStone(this.turn, HACK.x, HACK.y);
    stone.spin = spin;
    stone.vx = Math.cos(angle) * speed;
    stone.vy = Math.sin(angle) * speed;
    stone.moving = true;
    this.stones.push(stone);
    this.phase = PHASES.SLIDING;
    this.aim = null;
    this.sweeping = false;
    this.sound.ensure();
    this.sound.knock();
    return true;
  }

  /** The AI's turn: pick a shot and deliver it. */
  deliverAi() {
    const shot = chooseShot(this.stones, this.rng);
    this.throwStone(shot.angle, shot.speed, shot.spin);
  }

  /** Advance the match by dt seconds (called from the animation loop). */
  update(dt) {
    if (this.phase === PHASES.AI) {
      this.aiTimer -= dt;
      if (this.aiTimer <= 0) this.deliverAi();
      return;
    }
    if (this.phase !== PHASES.SLIDING) return;

    const sub = 4; // sub-steps keep fast stones from tunnelling through.
    const h = dt / sub;
    for (let s = 0; s < sub; s++) {
      let fastest = 0;
      for (const stone of this.stones) {
        if (!stone.moving) continue;
        const wasMoving = stepStone(stone, h, this.sweeping);
        if (wasMoving) {
          fastest = Math.max(fastest, speedOf(stone));
          if (this.sweeping) this.recordTrail(stone);
        }
      }
      this.detectCollisions();
      resolveCollisions(this.stones);
      this.sound.slide(fastest);
    }
    this.sound.brush(this.sweeping && this.anyMoving());
    this.updateClosest();

    if (allAtRest(this.stones)) {
      this.sound.slide(0);
      this.sound.brush(false);
      this.resolveThrow();
    }
  }

  anyMoving() {
    return this.stones.some((s) => s.moving);
  }

  /** Remember where a swept stone has been, for the brush trail. */
  recordTrail(stone) {
    const last = stone.trail[stone.trail.length - 1];
    if (!last || Math.hypot(stone.x - last.x, stone.y - last.y) > 9) {
      stone.trail.push({ x: stone.x, y: stone.y });
      if (stone.trail.length > 90) stone.trail.shift();
    }
  }

  detectCollisions() {
    // A click when two stones first touch while at least one is moving.
    for (let i = 0; i < this.stones.length; i++) {
      for (let j = i + 1; j < this.stones.length; j++) {
        const a = this.stones[i];
        const b = this.stones[j];
        if (a.out || b.out) continue;
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d < 32 && (a.moving || b.moving)) {
          const now = performance.now();
          if (now - this.lastCollisionAt > 120) {
            this.lastCollisionAt = now;
            const impact = Math.max(speedOf(a), speedOf(b)) / 500;
            this.sound.collide(clamp(impact, 0.1, 1));
          }
        }
      }
    }
  }

  updateClosest() {
    let best = null;
    let bestD = Infinity;
    for (const s of this.stones) {
      if (s.out || !inHouse(s)) continue;
      const d = distanceToButton(s);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    this.closestStone = best;
  }

  /** A throw has come to rest: remove dead stones, then next turn or score. */
  resolveThrow() {
    for (const stone of this.stones) {
      if (stone.out) continue;
      if (offSheet(stone)) {
        stone.out = true;
        continue;
      }
      if (RULES.hogRule && !stone.crossedHog) {
        stone.out = true; // hogged: never crossed the near hog line
      }
    }
    this.stones = this.stones.filter((s) => !s.out);
    this.updateClosest();
    this.throwIndex++;
    if (this.throwIndex >= RULES.stonesPerTeamPerEnd * 2) {
      this.scoreEnd();
    } else {
      this.beginTurn();
    }
  }

  /** Score the end and set up the next one (or finish the match). */
  scoreEnd() {
    const inHouseStones = this.stones.filter((s) => inHouse(s));
    let auroraBest = Infinity;
    let emberBest = Infinity;
    for (const s of inHouseStones) {
      const d = distanceToButton(s);
      if (s.team === 'aurora') auroraBest = Math.min(auroraBest, d);
      else emberBest = Math.min(emberBest, d);
    }
    let scorer = null;
    let points = 0;
    if (auroraBest < emberBest) {
      scorer = 'aurora';
      points = inHouseStones.filter((s) => s.team === 'aurora' && distanceToButton(s) < emberBest).length;
    } else if (emberBest < auroraBest) {
      scorer = 'ember';
      points = inHouseStones.filter((s) => s.team === 'ember' && distanceToButton(s) < auroraBest).length;
    }
    if (scorer) {
      this.scores[scorer] += points;
      // The team that did not score takes the hammer next end.
      this.hammer = this.otherTeam(scorer);
    }
    const endName = this.extraEnd ? 'Extra end' : `End ${this.end}`;
    this.banner =
      scorer === null
        ? `${endName} — blank end, no score`
        : `${endName} — ${TEAMS[scorer].label} scores ${points}`;
    this.phase = PHASES.SCORING;
    this.sound.chime();
    this.afterScoreTimer = 2.6;
  }

  /** Called every frame while the end banner shows. */
  tickScoring(dt) {
    if (this.phase !== PHASES.SCORING) return;
    this.afterScoreTimer -= dt;
    if (this.afterScoreTimer > 0) return;
    if (this.end >= RULES.ends && !this.extraEnd) {
      if (this.scores.aurora === this.scores.ember) {
        // Tied after 4 ends: one extra end decides it.
        this.extraEnd = true;
        this.end = 5;
        this.startEnd();
      } else {
        this.finishMatch();
      }
    } else if (this.extraEnd) {
      this.finishMatch();
    } else {
      this.end++;
      this.startEnd();
    }
  }

  finishMatch() {
    this.phase = PHASES.OVER;
    const a = this.scores.aurora;
    const e = this.scores.ember;
    this.matchWinner = a === e ? null : a > e ? 'aurora' : 'ember';
    this.banner =
      this.matchWinner === null
        ? `Match tied ${a}–${e} — share the honours`
        : this.matchWinner === 'aurora'
          ? `Aurora wins ${a}–${e} — Loch Frost champions!`
          : `Ember wins ${e}–${a} — Aurora falls at Loch Frost`;
  }

  /** Human-readable turn line for the HUD. */
  turnText() {
    if (this.phase === PHASES.OVER) return 'Match over';
    if (this.phase === PHASES.SCORING) return 'End scored';
    if (this.phase === PHASES.SLIDING) return 'Stone sliding…';
    if (this.turn === 'aurora') return 'Your throw — Aurora';
    return 'Ember throws';
  }
}
