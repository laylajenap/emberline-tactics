// Movement: Dijkstra over terrain costs. Allies can be passed through,
// enemies block, nobody may stop on an occupied tile.
import { TERRAIN } from './config.js';
import { inBounds, terrainAt, unitAt } from './state.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const key = (x, y) => `${x},${y}`;

export function reachableTiles(game, unit) {
  const dist = new Map([[key(unit.x, unit.y), 0]]);
  const prev = new Map();
  const queue = [[0, unit.x, unit.y]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [cost, x, y] = queue.shift();
    if (cost > dist.get(key(x, y))) continue;
    for (const [dx, dy] of DIRS) {
      const nx = x + dx; const ny = y + dy;
      if (!inBounds(nx, ny)) continue;
      const terrain = TERRAIN[terrainAt(game, nx, ny)];
      if (terrain.blocks) continue;
      const occupant = unitAt(game, nx, ny);
      if (occupant && occupant.side !== unit.side) continue; // enemies block the way
      const next = cost + terrain.cost;
      if (next > unit.move) continue;
      if (next < (dist.get(key(nx, ny)) ?? Infinity)) {
        dist.set(key(nx, ny), next);
        prev.set(key(nx, ny), key(x, y));
        queue.push([next, nx, ny]);
      }
    }
  }
  const stops = new Map();
  for (const [k, cost] of dist) {
    const [x, y] = k.split(',').map(Number);
    if (x === unit.x && y === unit.y) { stops.set(k, { x, y, cost }); continue; }
    if (unitAt(game, x, y)) continue; // may pass through allies, never stop on them
    stops.set(k, { x, y, cost });
  }
  return { stops, prev };
}

export function pathTo(reach, unit, tx, ty) {
  const path = [];
  let cur = key(tx, ty);
  const start = key(unit.x, unit.y);
  while (cur && cur !== start) {
    const [x, y] = cur.split(',').map(Number);
    path.unshift({ x, y });
    cur = reach.prev.get(cur);
  }
  return path;
}

// Tiles a unit could strike from where it stands (range ring, hill extends it).
export function strikeTiles(game, unit, fromX = unit.x, fromY = unit.y) {
  const hillBonus = terrainAt(game, fromX, fromY) === 'H' && unit.maxRange > 1 ? 1 : 0;
  const max = unit.maxRange + hillBonus;
  const tiles = [];
  for (let y = 0; y < 9; y++) {
    for (let x = 0; x < 13; x++) {
      const d = Math.abs(x - fromX) + Math.abs(y - fromY);
      if (d >= unit.minRange && d <= max) tiles.push({ x, y });
    }
  }
  return tiles;
}

export function targetsFrom(game, unit, fromX = unit.x, fromY = unit.y) {
  const ring = new Set(strikeTiles(game, unit, fromX, fromY).map((t) => key(t.x, t.y)));
  return game.units.filter((u) => !u.dead && u.side !== unit.side && ring.has(key(u.x, u.y)));
}
