// Loch Frost Curling — bootstrap and game loop.
// Wires the canvas, HUD, input and sound together; runs the animation
// loop; applies ?shot= screenshot states and ?selftest=1 verification.

import { CANVAS_H, CANVAS_W, TEAMS } from './config.js';
import { CurlingGame, PHASES } from './game.js';
import { Input } from './input.js';
import { Renderer } from './render.js';
import { SoundEngine } from './audio.js';
import { applyShot } from './shots.js';
import { allAtRest, distanceToButton, inHouse } from './physics.js';

const $ = (id) => document.getElementById(id);

function main() {
  const canvas = $('sheet');
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;

  const sound = new SoundEngine();
  const game = new CurlingGame(sound);
  const renderer = new Renderer(canvas);

  const hud = {
    end: $('hud-end'),
    score: $('hud-score'),
    hammer: $('hud-hammer'),
    turn: $('hud-turn'),
    powerWrap: $('power-wrap'),
    powerFill: $('power-fill'),
    spin: $('hud-spin'),
    banner: $('banner'),
    help: $('help-overlay'),
  };

  const params = new URLSearchParams(location.search);
  const shotName = params.get('shot');
  const selftest = params.get('selftest') === '1';
  let frozen = false;
  if (shotName) {
    const applied = applyShot(game, shotName);
    frozen = applied !== null;
  }

  const input = new Input(canvas, {
    isAiming: () => game.phase === PHASES.AIM && game.turn === 'aurora',
    onAim: (aim) => {
      game.aim = aim;
      updatePowerMeter(aim);
    },
    onThrow: (aim) => {
      game.throwStone(aim.angle, aim.speed, aim.spin);
      updatePowerMeter(null);
    },
    onSpin: (dir) => {
      game.spin = dir;
      updateSpinLabel();
    },
    onSweep: (held) => {
      game.sweeping = held;
    },
  });

  function updatePowerMeter(aim) {
    if (!aim || aim.power <= 0) {
      hud.powerWrap.classList.add('hidden');
      return;
    }
    hud.powerWrap.classList.remove('hidden');
    hud.powerFill.style.width = `${Math.round(aim.power * 100)}%`;
  }

  function updateSpinLabel() {
    hud.spin.textContent = game.spin > 0 ? 'Rotation: in-turn ↷ (Q/E)' : 'Rotation: out-turn ↶ (Q/E)';
  }

  function updateHud() {
    hud.end.textContent = game.endLabel;
    hud.score.textContent = `Aurora ${game.scores.aurora} — ${game.scores.ember} Ember`;
    hud.hammer.textContent = `Hammer: ${TEAMS[game.hammer].label}`;
    hud.turn.textContent = game.turnText();
    if (game.banner) {
      hud.banner.textContent = game.banner;
      hud.banner.classList.remove('hidden');
    } else {
      hud.banner.classList.add('hidden');
    }
    updateSpinLabel();
  }

  $('btn-new').addEventListener('click', () => {
    game.resetMatch();
    game.startEnd();
    updateHud();
  });
  $('btn-help').addEventListener('click', () => hud.help.classList.remove('hidden'));
  $('btn-close-help').addEventListener('click', () => hud.help.classList.add('hidden'));
  hud.help.addEventListener('click', (e) => {
    if (e.target === hud.help) hud.help.classList.add('hidden');
  });
  $('btn-sound').addEventListener('click', (e) => {
    sound.ensure();
    sound.setMuted(!sound.muted);
    e.currentTarget.textContent = sound.muted ? 'Sound: off' : 'Sound: on';
  });
  canvas.addEventListener('pointerdown', () => sound.ensure(), { once: true });

  // A screenshot state already sets the whole match up; starting a fresh
  // end here would wipe its stones. Normal play starts end 1.
  if (!frozen) game.startEnd();
  // The aim shot sets its aim directly: show its power meter too.
  if (game.aim) updatePowerMeter(game.aim);
  updateHud();

  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (!frozen) {
      game.update(dt);
      game.tickScoring(dt);
    }
    renderer.draw(game);
    updateHud();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  if (selftest) runSelftest(game);
}

/**
 * ?selftest=1: drive one player throw and one AI throw through the real
 * code path, step the physics synchronously, and report the result into
 * #selftest so a headless run can read it (no console needed).
 */
function runSelftest(game) {
  const out = { errors: [], throws: 0, stonesAtRest: 0, scores: null, aiThrew: false };
  try {
    // Force the player's turn for the test throw.
    game.turn = 'aurora';
    game.phase = PHASES.AIM;
    // Player draw to the button.
    const angle = Math.atan2(185 - 645, 640 - 640);
    game.throwStone(angle, 225, 1);
    out.throws++;
    stepUntilRest(game);
    const playerStone = game.stones[game.stones.length - 1];
    out.playerDistanceToButton = Math.round(distanceToButton(playerStone));
    out.playerInHouse = inHouse(playerStone);
    // Force the AI's turn and let it answer.
    game.turn = 'ember';
    game.phase = PHASES.AI;
    game.deliverAi();
    out.aiThrew = true;
    out.throws++;
    stepUntilRest(game);
    out.stonesAtRest = game.stones.length;
    out.scores = { ...game.scores };
    out.end = game.end;
    out.phase = game.phase;
  } catch (err) {
    out.errors.push(String(err && err.message ? err.message : err));
  }
  const el = document.getElementById('selftest');
  el.textContent = JSON.stringify(out);
  el.classList.remove('hidden');
  document.title = 'selftest-done';
}

/** Step the physics in fixed slices until every stone rests (max 30 s). */
function stepUntilRest(game) {
  let guard = 0;
  while (!allAtRest(game.stones) && guard < 600) {
    game.update(0.05);
    game.tickScoring(0.05);
    guard++;
  }
}

document.addEventListener('DOMContentLoaded', main);
