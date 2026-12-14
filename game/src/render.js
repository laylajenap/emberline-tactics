// Canvas renderer: terrain, distinct class silhouettes, overlays that
// never hide the board, HP bars, floating combat text and particles.
import { COLS, ROWS } from './config.js';
import { key } from './pathfinding.js';
import { terrainAt } from './state.js';

export const TILE = 64;
export const BOARD_W = COLS * TILE;
export const BOARD_H = ROWS * TILE;

// Deterministic per-tile decoration so the map looks hand-scattered.
function scatter(x, y, n) {
  let s = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0;
  s = (s ^ (s >> 13)) >>> 0;
  s = Math.imul(s, 1274126177) >>> 0;
  return ((s ^ (s >> 16)) >>> 0) / 4294967296;
}

const TILE_FILL = {
  '.': ['#3d5a3a', '#42623e'], F: ['#2c4a30', '#2f5033'], H: ['#6b5a43', '#726146'],
  R: ['#5a5a52', '#605f55'], '~': ['#24506e', '#285878'], B: ['#7a6248', '#7a6248'],
  S: ['#6e5636', '#75603c'],
};

function drawTerrain(ctx, game, now) {
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const t = terrainAt(game, x, y);
      const px = x * TILE; const py = y * TILE;
      ctx.fillStyle = TILE_FILL[t][(x + y) % 2];
      ctx.fillRect(px, py, TILE, TILE);
      ctx.strokeStyle = 'rgba(0,0,0,0.22)';
      ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
      if (t === '.') {
        ctx.strokeStyle = 'rgba(190,230,160,0.35)';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 3; i++) {
          const gx = px + 8 + scatter(x, y, i) * 48;
          const gy = py + 14 + scatter(y, x, i + 9) * 40;
          ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 6);
          ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 7); ctx.stroke();
        }
      } else if (t === 'F') {
        for (let i = 0; i < 3; i++) {
          const tx = px + 14 + scatter(x, y, i + 3) * 36;
          const ty = py + 18 + scatter(y, x, i + 6) * 30;
          ctx.fillStyle = '#4a3520';
          ctx.fillRect(tx - 2, ty + 6, 4, 8);
          ctx.fillStyle = i ? '#1f4226' : '#26522e';
          ctx.beginPath();
          ctx.moveTo(tx, ty - 16); ctx.lineTo(tx - 11, ty + 8); ctx.lineTo(tx + 11, ty + 8);
          ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,150,60,0.5)';
          ctx.beginPath(); ctx.arc(tx, ty - 16, 2.2, 0, 7); ctx.fill();
        }
      } else if (t === 'H') {
        ctx.fillStyle = 'rgba(0,0,0,0.18)';
        ctx.beginPath();
        ctx.moveTo(px + 6, py + 52); ctx.lineTo(px + 32, py + 14); ctx.lineTo(px + 58, py + 52);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,240,200,0.55)';
        ctx.beginPath();
        ctx.moveTo(px + 24, py + 26); ctx.lineTo(px + 32, py + 14); ctx.lineTo(px + 40, py + 26);
        ctx.lineTo(px + 32, py + 21); ctx.closePath(); ctx.fill();
      } else if (t === 'R') {
        ctx.fillStyle = '#8b8b80';
        ctx.fillRect(px + 10, py + 18, 9, 34);
        ctx.fillRect(px + 42, py + 26, 9, 26);
        ctx.fillRect(px + 8, py + 12, 45, 8);
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        ctx.fillRect(px + 24, py + 44, 16, 8);
      } else if (t === '~') {
        ctx.strokeStyle = 'rgba(170,220,255,0.55)';
        ctx.lineWidth = 2;
        for (let i = 0; i < 2; i++) {
          const wy = py + 18 + i * 26 + Math.sin(now / 700 + x + i * 2) * 2;
          ctx.beginPath();
          ctx.moveTo(px + 6, wy);
          ctx.quadraticCurveTo(px + 20, wy - 5, px + 32, wy);
          ctx.quadraticCurveTo(px + 44, wy + 5, px + 58, wy);
          ctx.stroke();
        }
      } else if (t === 'B') {
        ctx.fillStyle = '#8a6f4d';
        for (let i = 0; i < 4; i++) ctx.fillRect(px + 3, py + 4 + i * 15, TILE - 6, 11);
        ctx.fillStyle = '#5d4830';
        ctx.fillRect(px + 3, py, 6, TILE); ctx.fillRect(px + TILE - 9, py, 6, TILE);
      } else if (t === 'S') {
        const pulse = 0.5 + Math.sin(now / 500) * 0.18;
        ctx.fillStyle = `rgba(255,170,60,${pulse})`;
        ctx.beginPath(); ctx.arc(px + 32, py + 32, 17, 0, 7); ctx.fill();
        ctx.fillStyle = '#ffe3a3';
        ctx.beginPath();
        ctx.moveTo(px + 32, py + 12);
        ctx.quadraticCurveTo(px + 44, py + 30, px + 36, py + 42);
        ctx.quadraticCurveTo(px + 32, py + 47, px + 28, py + 42);
        ctx.quadraticCurveTo(px + 20, py + 30, px + 32, py + 12);
        ctx.fill();
        ctx.strokeStyle = '#c9a45c'; ctx.lineWidth = 3;
        ctx.strokeRect(px + 7, py + 7, TILE - 14, TILE - 14);
      }
    }
  }
}

function drawOverlays(ctx, view, now) {
  const { moveTiles, strikeSet, path, hover, cursor, novaTiles } = view;
  if (moveTiles) {
    for (const t of moveTiles.values()) {
      ctx.fillStyle = 'rgba(84,172,255,0.20)';
      ctx.fillRect(t.x * TILE + 2, t.y * TILE + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(190,225,255,0.9)';
      ctx.beginPath(); ctx.arc(t.x * TILE + 32, t.y * TILE + 32, 4, 0, 7); ctx.fill();
    }
  }
  if (strikeSet) {
    // Range reads as corner ticks, never a wash over the board; a full
    // frame is saved for tiles that actually hold a target.
    for (const k of strikeSet) {
      const [x, y] = k.split(',').map(Number);
      const px = x * TILE; const py = y * TILE;
      ctx.strokeStyle = 'rgba(255,110,85,0.75)';
      ctx.lineWidth = 2.5;
      for (const [ox, oy, dx, dy] of [[4, 4, 12, 0], [4, 4, 0, 12], [60, 4, -12, 0], [60, 4, 0, 12],
        [4, 60, 12, 0], [4, 60, 0, -12], [60, 60, -12, 0], [60, 60, 0, -12]]) {
        ctx.beginPath(); ctx.moveTo(px + ox, py + oy); ctx.lineTo(px + ox + dx, py + oy + dy); ctx.stroke();
      }
    }
  }
  if (novaTiles) {
    for (const t of novaTiles) {
      ctx.fillStyle = 'rgba(255,150,40,0.38)';
      ctx.fillRect(t.x * TILE + 1, t.y * TILE + 1, TILE - 2, TILE - 2);
    }
  }
  if (path && path.length) {
    ctx.strokeStyle = '#ffe66d';
    ctx.lineWidth = 4;
    ctx.setLineDash([2, 9]);
    ctx.lineCap = 'round';
    ctx.beginPath();
    path.forEach((p, i) => {
      const cx = p.x * TILE + 32; const cy = p.y * TILE + 32;
      if (i === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const last = path[path.length - 1];
    ctx.strokeStyle = '#ffe66d'; ctx.lineWidth = 3;
    ctx.strokeRect(last.x * TILE + 5, last.y * TILE + 5, TILE - 10, TILE - 10);
  }
  if (hover) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.strokeRect(hover.x * TILE + 1.5, hover.y * TILE + 1.5, TILE - 3, TILE - 3);
  }
  if (cursor) {
    const bob = Math.sin(now / 260) * 2;
    ctx.strokeStyle = '#ffe66d';
    ctx.lineWidth = 3;
    const cx = cursor.x * TILE; const cy = cursor.y * TILE + bob;
    for (const [ox, oy, dx, dy] of [[4, 4, 14, 0], [4, 4, 0, 14], [60, 4, -14, 0], [60, 4, 0, 14],
      [4, 60, 14, 0], [4, 60, 0, -14], [60, 60, -14, 0], [60, 60, 0, -14]]) {
      ctx.beginPath(); ctx.moveTo(cx + ox, cy + oy); ctx.lineTo(cx + ox + dx, cy + oy + dy); ctx.stroke();
    }
  }
}

// One silhouette per class: shield, bow, staff-orb, mace-cross, twin daggers,
// and the raiders' horns, spear, sling and the Warden's great helm.
function drawUnit(ctx, unit, view, now) {
  const cx = unit.px * TILE + 32;
  const cy = unit.py * TILE + 36;
  const hero = unit.side === 'hero';
  const body = hero ? '#1f7a72' : '#8c2f2f';
  const trim = hero ? '#ffd166' : '#ffb703';
  const dark = hero ? '#14524c' : '#5c1d1d';
  const spent = hero && unit.acted && view.phase === 'hero';
  const bob = spent ? 0 : Math.sin(now / 480 + unit.id * 1.7) * 1.6;

  ctx.save();
  if (spent) ctx.globalAlpha = 0.55;
  // shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(cx, cy + 20, 17, 6, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = hero ? 'rgba(122,209,195,0.95)' : 'rgba(255,122,89,0.95)';
  ctx.lineWidth = view.selectedId === unit.id ? 4 : 2.5;
  ctx.beginPath(); ctx.ellipse(cx, cy + 19, 19, 7.5, 0, 0, 7); ctx.stroke();
  if (view.selectedId === unit.id) {
    ctx.strokeStyle = '#ffe66d';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 44 + bob); ctx.lineTo(cx - 7, cy - 54 + bob); ctx.lineTo(cx + 7, cy - 54 + bob);
    ctx.closePath(); ctx.fillStyle = '#ffe66d'; ctx.fill();
  }
  const flash = now - unit.flash < 180;
  const b = flash ? '#ffffff' : body;
  // cloak / torso
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(cx - 13, cy + 18); ctx.lineTo(cx - 9, cy - 8 + bob);
  ctx.lineTo(cx + 9, cy - 8 + bob); ctx.lineTo(cx + 13, cy + 18);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = b;
  ctx.beginPath();
  ctx.moveTo(cx - 10, cy + 16); ctx.lineTo(cx - 7, cy - 10 + bob);
  ctx.lineTo(cx + 7, cy - 10 + bob); ctx.lineTo(cx + 10, cy + 16);
  ctx.closePath(); ctx.fill();
  // head
  ctx.fillStyle = flash ? '#fff' : '#f2c99a';
  ctx.beginPath(); ctx.arc(cx, cy - 17 + bob, 7.5, 0, 7); ctx.fill();
  ctx.fillStyle = trim;
  ctx.fillRect(cx - 8, cy - 25 + bob, 16, 5); // helm band / circlet

  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  const cls = unit.cls;
  if (cls === 'knight' || cls === 'brute') {
    ctx.fillStyle = hero ? '#c9d6df' : '#6e6e6e';
    ctx.beginPath(); // tower shield
    ctx.moveTo(cx - 20, cy - 12 + bob); ctx.lineTo(cx - 6, cy - 12 + bob);
    ctx.lineTo(cx - 6, cy + 8); ctx.lineTo(cx - 13, cy + 16); ctx.lineTo(cx - 20, cy + 8);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = trim; ctx.lineWidth = 2; ctx.stroke();
    ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cx + 12, cy + 10); ctx.lineTo(cx + 22, cy - 16 + bob); ctx.stroke();
  } else if (cls === 'archer' || cls === 'slinger') {
    ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(cx + 14, cy - 2 + bob, 15, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4;
    const ex = cx + 14 + Math.cos(1.25) * 15; const ey = Math.sin(1.25) * 15;
    ctx.beginPath(); ctx.moveTo(ex, cy - 2 + bob - ey); ctx.lineTo(ex, cy - 2 + bob + ey); ctx.stroke();
    ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(cx + 4, cy - 2 + bob); ctx.lineTo(cx + 28, cy - 2 + bob); ctx.stroke();
  } else if (cls === 'mage' || cls === 'hexer' || cls === 'warden') {
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cx + 15, cy + 16); ctx.lineTo(cx + 19, cy - 22 + bob); ctx.stroke();
    const orb = cls === 'mage' ? '#ff9f1c' : cls === 'hexer' ? '#c77dff' : '#ff4d2e';
    ctx.fillStyle = orb;
    ctx.beginPath(); ctx.arc(cx + 20, cy - 27 + bob, unit.boss ? 8 : 6, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.arc(cx + 18, cy - 29 + bob, 2, 0, 7); ctx.fill();
    if (unit.boss) { // horned helm
      ctx.strokeStyle = '#3a3a3a'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(cx - 7, cy - 22 + bob); ctx.quadraticCurveTo(cx - 18, cy - 30 + bob, cx - 16, cy - 40 + bob); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 7, cy - 22 + bob); ctx.quadraticCurveTo(cx + 18, cy - 30 + bob, cx + 16, cy - 40 + bob); ctx.stroke();
    }
  } else if (cls === 'cleric') {
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cx + 13, cy + 12); ctx.lineTo(cx + 18, cy - 14 + bob); ctx.stroke();
    ctx.fillStyle = '#ffe66d';
    ctx.fillRect(cx + 14, cy - 24 + bob, 8, 3.5);
    ctx.fillRect(cx + 16.2, cy - 27 + bob, 3.5, 10);
  } else if (cls === 'scout' || cls === 'skirmisher') {
    ctx.strokeStyle = '#e8e8e8'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx - 12, cy + 6); ctx.lineTo(cx - 22, cy - 8 + bob); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 12, cy + 6); ctx.lineTo(cx + 22, cy - 8 + bob); ctx.stroke();
    ctx.fillStyle = hero ? '#2a9d8f' : '#7f4f24'; // hood
    ctx.beginPath(); ctx.arc(cx, cy - 18 + bob, 9, Math.PI, 0); ctx.fill();
  } else if (cls === 'lancer') {
    ctx.strokeStyle = '#a9743f'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(cx + 8, cy + 16); ctx.lineTo(cx + 24, cy - 26 + bob); ctx.stroke();
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath();
    ctx.moveTo(cx + 24, cy - 34 + bob); ctx.lineTo(cx + 19, cy - 22 + bob); ctx.lineTo(cx + 28, cy - 24 + bob);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // HP bar + name for bosses and the selected unit
  const w = 40; const x0 = cx - w / 2; const y0 = cy + 24;
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillRect(x0 - 1, y0 - 1, w + 2, 7);
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = frac > 0.5 ? '#6ee06e' : frac > 0.25 ? '#ffd166' : '#ff5c48';
  ctx.fillRect(x0, y0, w * frac, 5);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${unit.hp}`, cx, y0 + 5);
  if (unit.boss || view.selectedId === unit.id || view.hoverId === unit.id) {
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const label = unit.name;
    const tw = ctx.measureText(label).width + 10;
    ctx.fillRect(cx - tw / 2, cy - 62 + bob, tw, 15);
    ctx.fillStyle = '#fff';
    ctx.fillText(label, cx, cy - 51 + bob);
  }
  if (hero && unit.cooldown === 0 && !unit.acted && view.phase === 'hero') {
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath(); ctx.arc(cx + 17, cy - 20 + bob, 3.4, 0, 7); ctx.fill();
  }
  if (unit.guardBonus > 0) {
    ctx.strokeStyle = 'rgba(140,200,255,0.9)';
    ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(cx, cy - 2, 21, 0, 7); ctx.stroke();
  }
}

export function drawBoard(ctx, game, view, now) {
  ctx.clearRect(0, 0, BOARD_W, BOARD_H);
  drawTerrain(ctx, game, now);
  drawOverlays(ctx, view, now);
  const sorted = game.units.filter((u) => !u.dead).sort((a, b) => a.py - b.py);
  for (const unit of sorted) drawUnit(ctx, unit, view, now);
  // particles
  game.particles = game.particles.filter((p) => p.life > 0);
  for (const p of game.particles) {
    p.x += p.vx * 0.016; p.y += p.vy * 0.016; p.vy += 2.2 * 0.016; p.life -= 0.022;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x * TILE, p.y * TILE, p.size, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // floating combat text
  game.floaters = game.floaters.filter((f) => now - f.born < 1500);
  ctx.textAlign = 'center';
  for (const f of game.floaters) {
    const age = (now - f.born) / 1500;
    ctx.globalAlpha = 1 - age * age;
    ctx.font = 'bold 17px system-ui, sans-serif';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    const fx = f.x * TILE + 32; const fy = f.y * TILE + 6 - age * 34;
    ctx.strokeText(f.text, fx, fy);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, fx, fy);
  }
  ctx.globalAlpha = 1;
  if (view.banner) {
    ctx.fillStyle = 'rgba(10,14,20,0.45)';
    ctx.fillRect(0, BOARD_H / 2 - 32, BOARD_W, 64);
    ctx.fillStyle = '#ffe9b8';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(view.banner, BOARD_W / 2, BOARD_H / 2 + 12);
  }
}

export { key };
