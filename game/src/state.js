// Game state: one plain object the rules mutate and the renderer reads.
import { CLASSES, DIFFICULTIES, MAPS } from './config.js';

let nextId = 1;

export function makeRng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function makeUnit([cls, name, x, y], side, diff) {
  const base = CLASSES[cls];
  const foeBoost = side === 'foe' ? diff : { foeHp: 0, foeAtk: 0 };
  const maxHp = Math.max(8, base.hp + foeBoost.foeHp);
  return {
    id: nextId++, cls, name, side, x, y,
    hp: maxHp, maxHp,
    atk: base.atk + foeBoost.foeAtk, def: base.def,
    move: base.move, minRange: base.minRange, maxRange: base.maxRange,
    crit: base.crit, splash: base.splash || 0, boss: !!base.boss,
    moved: false, acted: false, cooldown: 0, guardBonus: 0,
    px: x, py: y, flash: 0, dead: false,
  };
}

export function createGame(mapIndex = 0, difficulty = 'normal', seed = 20261213) {
  nextId = 1;
  const map = MAPS[mapIndex];
  const diff = DIFFICULTIES[difficulty];
  const units = [
    ...map.heroes.map((h) => makeUnit(h, 'hero', diff)),
    ...map.foes.map((f) => makeUnit(f, 'foe', diff)),
  ];
  return {
    map, mapIndex, difficulty, units,
    turn: 1, phase: 'hero', // 'hero' | 'foe' | 'won' | 'lost'
    rng: makeRng(seed),
    log: [`${map.name} — ${map.objective}.`],
    floaters: [], particles: [],
    heroesLost: 0, foesDown: 0, damageDealt: 0,
    startedAt: Date.now(),
  };
}

export const living = (game, side) => game.units.filter((u) => !u.dead && (!side || u.side === side));
export const unitAt = (game, x, y) => game.units.find((u) => !u.dead && u.x === x && u.y === y) || null;
export const terrainAt = (game, x, y) => game.map.rows[y][x];
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < 13 && y < 9;
export const manhattan = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function pushLog(game, line) {
  game.log.unshift(line);
  if (game.log.length > 40) game.log.length = 40;
}

export function addFloater(game, x, y, text, color) {
  game.floaters.push({ x, y, text, color, born: performance.now() });
}

export function burst(game, x, y, color, n = 14) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = 0.6 + Math.random() * 1.8;
    game.particles.push({
      x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.7,
      life: 1, color, size: 2 + Math.random() * 3,
    });
  }
}

export function checkEnd(game) {
  if (living(game, 'foe').length === 0) { game.phase = 'won'; return 'won'; }
  if (living(game, 'hero').length === 0) { game.phase = 'lost'; return 'lost'; }
  return null;
}

export function rating(game) {
  if (game.phase !== 'won') return 0;
  let stars = 1;
  if (game.heroesLost === 0) stars += 1;
  if (game.turn <= 8) stars += 1;
  return stars;
}
