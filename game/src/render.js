// Loch Frost Curling — canvas rendering.
// One clear job: draw the sheet from above (ice, lines, house, stones,
// brush trails, aim arrow and curl preview) from the game state. No DOM
// here except the canvas itself; the scoreboard lives in the page HUD.

import {
  BACK_LINE_Y,
  CANVAS_H,
  CANVAS_W,
  HACK,
  HOG_FAR_Y,
  HOG_NEAR_Y,
  HOUSE,
  SHEET,
  STONE_R,
  TEAMS,
  mulberry32,
} from './config.js';
import { distanceToButton } from './physics.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ice = this.makeIceTexture();
  }

  /** Procedural ice: pale blue with faint seeded speckles and skate marks. */
  makeIceTexture() {
    const off = document.createElement('canvas');
    off.width = CANVAS_W;
    off.height = CANVAS_H;
    const c = off.getContext('2d');
    const g = c.createLinearGradient(0, 0, 0, CANVAS_H);
    g.addColorStop(0, '#e8f4f8');
    g.addColorStop(0.5, '#d9edf3');
    g.addColorStop(1, '#cfe6ee');
    c.fillStyle = g;
    c.fillRect(0, 0, CANVAS_W, CANVAS_H);
    const rng = mulberry32(20261228);
    // Faint skate scratches across the sheet.
    c.strokeStyle = 'rgba(255,255,255,0.5)';
    c.lineWidth = 1;
    for (let i = 0; i < 260; i++) {
      const x = SHEET.x + rng() * SHEET.w;
      const y = SHEET.y + rng() * SHEET.h;
      const len = 12 + rng() * 46;
      const a = rng() * Math.PI;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
      c.stroke();
    }
    // Pale speckles.
    for (let i = 0; i < 900; i++) {
      const x = rng() * CANVAS_W;
      const y = rng() * CANVAS_H;
      c.fillStyle = rng() < 0.5 ? 'rgba(255,255,255,0.35)' : 'rgba(120,170,190,0.18)';
      c.fillRect(x, y, 1.6, 1.6);
    }
    return off;
  }

  draw(game) {
    const c = this.ctx;
    c.clearRect(0, 0, CANVAS_W, CANVAS_H);
    c.drawImage(this.ice, 0, 0);
    this.drawSurround(c);
    this.drawSheetLines(c);
    this.drawHouse(c);
    this.drawTrails(c, game);
    this.drawStones(c, game);
    if (game.aim) this.drawAim(c, game);
    if (game.sweeping) this.drawSweepHint(c, game);
  }

  /** The rink surround: boards, the Loch Frost name and the hack area. */
  drawSurround(c) {
    // Wooden boards around the sheet.
    c.fillStyle = '#7a5c3e';
    c.fillRect(SHEET.x - 14, SHEET.y - 14, SHEET.w + 28, SHEET.h + 28);
    c.fillStyle = '#8d6b48';
    c.fillRect(SHEET.x - 10, SHEET.y - 10, SHEET.w + 20, SHEET.h + 20);
    // Rink name along the side, in the sport's own spirit.
    c.save();
    c.translate(SHEET.x - 34, CANVAS_H / 2);
    c.rotate(-Math.PI / 2);
    c.fillStyle = '#3d6b7a';
    c.font = 'bold 26px Georgia, serif';
    c.textAlign = 'center';
    c.fillText('LOCH FROST RINK', 0, 0);
    c.restore();
    c.save();
    c.translate(SHEET.x + SHEET.w + 34, CANVAS_H / 2);
    c.rotate(Math.PI / 2);
    c.fillStyle = '#3d6b7a';
    c.font = 'bold 26px Georgia, serif';
    c.textAlign = 'center';
    c.fillText('EST. 1926 · FROSTBITE LEAGUE', 0, 0);
    c.restore();
  }

  drawSheetLines(c) {
    // Sheet ice.
    c.fillStyle = '#e6f3f7';
    c.fillRect(SHEET.x, SHEET.y, SHEET.w, SHEET.h);
    // Centre line.
    c.strokeStyle = '#c33';
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(HOUSE.cx, SHEET.y);
    c.lineTo(HOUSE.cx, SHEET.bottom);
    c.stroke();
    // Hog lines.
    c.strokeStyle = '#c33';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(SHEET.x, HOG_NEAR_Y);
    c.lineTo(SHEET.x + SHEET.w, HOG_NEAR_Y);
    c.stroke();
    c.beginPath();
    c.moveTo(SHEET.x, HOG_FAR_Y);
    c.lineTo(SHEET.x + SHEET.w, HOG_FAR_Y);
    c.stroke();
    // Tee line through the button.
    c.strokeStyle = 'rgba(180,40,40,0.55)';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(SHEET.x, HOUSE.cy);
    c.lineTo(SHEET.x + SHEET.w, HOUSE.cy);
    c.stroke();
    // Back line.
    c.beginPath();
    c.moveTo(SHEET.x, BACK_LINE_Y);
    c.lineTo(SHEET.x + SHEET.w, BACK_LINE_Y);
    c.stroke();
    // Hack: two footholds at the bottom.
    c.fillStyle = '#33414d';
    c.beginPath();
    c.ellipse(HACK.x - 26, HACK.y + 8, 12, 7, 0, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(HACK.x + 26, HACK.y + 8, 12, 7, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#5a6b78';
    c.font = '13px Georgia, serif';
    c.textAlign = 'center';
    c.fillText('HACK', HACK.x, HACK.y + 34);
  }

  drawHouse(c) {
    const rings = [
      { r: HOUSE.r12, color: '#c0392b' },
      { r: HOUSE.r8, color: '#f4f7f8' },
      { r: HOUSE.r4, color: '#2e6fb0' },
    ];
    for (const ring of rings) {
      c.fillStyle = ring.color;
      c.beginPath();
      c.arc(HOUSE.cx, HOUSE.cy, ring.r, 0, Math.PI * 2);
      c.fill();
    }
    // Button.
    c.fillStyle = '#f4f7f8';
    c.beginPath();
    c.arc(HOUSE.cx, HOUSE.cy, HOUSE.button, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = '#c0392b';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(HOUSE.cx, HOUSE.cy, HOUSE.button, 0, Math.PI * 2);
    c.stroke();
    c.fillStyle = '#7a8a92';
    c.font = 'bold 13px Georgia, serif';
    c.textAlign = 'left';
    c.fillText('HOUSE', HOUSE.cx + HOUSE.r12 + 14, HOUSE.cy + 4);
  }

  /** Brush trails: lighter swept ice with brush streaks behind stones. */
  drawTrails(c, game) {
    for (const stone of game.stones) {
      if (stone.out) continue;
      const trail = stone.trail;
      if (!trail || trail.length < 2) continue;
      for (let i = 1; i < trail.length; i++) {
        const p0 = trail[i - 1];
        const p1 = trail[i];
        const alpha = (i / trail.length) * 0.55;
        c.strokeStyle = `rgba(255,255,255,${alpha.toFixed(3)})`;
        c.lineWidth = 13;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(p0.x, p0.y);
        c.lineTo(p1.x, p1.y);
        c.stroke();
        // Brush streaks across the swept path.
        c.strokeStyle = `rgba(140,180,195,${(alpha * 0.7).toFixed(3)})`;
        c.lineWidth = 1.5;
        const mx = (p0.x + p1.x) / 2;
        const my = (p0.y + p1.y) / 2;
        c.beginPath();
        c.moveTo(mx - 8, my - 5);
        c.lineTo(mx + 8, my + 5);
        c.stroke();
      }
    }
  }

  drawStones(c, game) {
    // Stones farther up the sheet draw first so nearer ones overlap.
    const ordered = [...game.stones]
      .filter((s) => !s.out)
      .sort((a, b) => b.y - a.y);
    for (const stone of ordered) this.drawStone(c, stone, game);
    // The stone waiting at the hack, ready to be thrown.
    if (game.phase === 'aim' && game.turn === 'aurora') {
      this.drawStone(c, { team: 'aurora', x: HACK.x, y: HACK.y, spin: game.spin }, game, true);
    }
  }

  drawStone(c, stone, game, atHack = false) {
    const team = TEAMS[stone.team];
    const r = STONE_R;
    // Soft shadow.
    c.fillStyle = 'rgba(30,50,60,0.28)';
    c.beginPath();
    c.ellipse(stone.x + 3, stone.y + 5, r, r * 0.85, 0, 0, Math.PI * 2);
    c.fill();
    // Granite body with radial shading.
    const g = c.createRadialGradient(stone.x - 5, stone.y - 6, 2, stone.x, stone.y, r);
    g.addColorStop(0, team.light);
    g.addColorStop(0.55, team.color);
    g.addColorStop(1, team.dark);
    c.fillStyle = g;
    c.beginPath();
    c.arc(stone.x, stone.y, r, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = 'rgba(20,30,35,0.55)';
    c.lineWidth = 1.5;
    c.stroke();
    // Running band.
    c.strokeStyle = 'rgba(255,255,255,0.35)';
    c.lineWidth = 2;
    c.beginPath();
    c.arc(stone.x, stone.y, r - 4, 0, Math.PI * 2);
    c.stroke();
    // Handle: a small grip on top, pointing back down the sheet.
    c.fillStyle = '#2b3a44';
    c.beginPath();
    c.arc(stone.x, stone.y + 7, 4.5, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = 'rgba(255,255,255,0.85)';
    c.beginPath();
    c.arc(stone.x - 1.2, stone.y + 5.8, 1.4, 0, Math.PI * 2);
    c.fill();
    // Closest stone to the button gets a small crown marker.
    if (!atHack && game && game.closestStone === stone) {
      c.fillStyle = '#f5c542';
      c.font = 'bold 13px Georgia, serif';
      c.textAlign = 'center';
      c.fillText('★', stone.x, stone.y - r - 6);
    }
  }

  /** Aim arrow plus the faint predicted curl curve. */
  drawAim(c, game) {
    const aim = game.aim;
    if (!aim || aim.power <= 0) return;
    const x0 = HACK.x;
    const y0 = HACK.y;
    const len = 34 + aim.power * 90;
    const ex = x0 + Math.cos(aim.angle) * len;
    const ey = y0 + Math.sin(aim.angle) * len;
    // Predicted curl path: faint dots.
    c.fillStyle = 'rgba(40,90,110,0.45)';
    for (const p of aim.path || []) {
      c.beginPath();
      c.arc(p.x, p.y, 3, 0, Math.PI * 2);
      c.fill();
    }
    // Arrow shaft and head.
    c.strokeStyle = aim.spin > 0 ? '#0d6e66' : '#9c3413';
    c.lineWidth = 4;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(x0, y0);
    c.lineTo(ex, ey);
    c.stroke();
    const head = 12;
    const a1 = aim.angle + 2.6;
    const a2 = aim.angle - 2.6;
    c.fillStyle = aim.spin > 0 ? '#0d6e66' : '#9c3413';
    c.beginPath();
    c.moveTo(ex, ey);
    c.lineTo(ex + Math.cos(a1) * head, ey + Math.sin(a1) * head);
    c.lineTo(ex + Math.cos(a2) * head, ey + Math.sin(a2) * head);
    c.closePath();
    c.fill();
    // Curl direction hint.
    c.fillStyle = '#3d6b7a';
    c.font = 'bold 14px Georgia, serif';
    c.textAlign = 'left';
    const curlWord = aim.spin > 0 ? 'curls right ↷' : 'curls left ↶';
    c.fillText(curlWord, x0 + 30, y0 - 26);
  }

  drawSweepHint(c, game) {
    const moving = game.stones.find((s) => s.moving);
    if (!moving) return;
    c.fillStyle = 'rgba(40,90,110,0.9)';
    c.font = 'bold 15px Georgia, serif';
    c.textAlign = 'center';
    c.fillText('SWEEPING — stone runs farther and straighter', moving.x, moving.y - 30);
  }
}
