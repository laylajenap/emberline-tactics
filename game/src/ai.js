// Enemy AI: every raider scores every tile it can reach against every hero
// it could hit from there, then takes the best plan. Kills and weak targets
// score high; standing in cover and near the shrine scores a little;
// eating a counterattack costs. The Warden slams when heroes cluster.
import { TERRAIN } from './config.js';
import { forecast } from './combat.js';
import { key, reachableTiles, targetsFrom } from './pathfinding.js';
import { living, manhattan, terrainAt } from './state.js';

function tileScore(game, unit, x, y) {
  let score = TERRAIN[terrainAt(game, x, y)].cover * 0.12;
  if (terrainAt(game, x, y) === 'S') score += 6; // hold the shrine, heal there
  if (terrainAt(game, x, y) === 'H' && unit.maxRange > 1) score += 4;
  // Prefer ground the heroes cannot all reach next phase.
  const threats = living(game, 'hero').filter((h) => manhattan(h, { x, y }) <= h.move + h.maxRange).length;
  score -= Math.max(0, threats - 1) * 2.5;
  return score;
}

export function planFoeTurn(game, unit) {
  const heroes = living(game, 'hero');
  if (!heroes.length) return { moveTo: null, target: null };

  // Warden slam: two or more adjacent heroes is too good to pass up.
  if (unit.boss) {
    const adjacent = heroes.filter((h) => manhattan(h, unit) === 1);
    if (adjacent.length >= 2) return { moveTo: null, target: null, slam: true };
  }

  const reach = reachableTiles(game, unit);
  let best = null;
  for (const stop of reach.stops.values()) {
    const targets = targetsFrom(game, unit, stop.x, stop.y);
    const ground = tileScore(game, unit, stop.x, stop.y);
    if (!targets.length) {
      // No shot from here: value closing distance to the nearest hero,
      // but ranged units keep a respectful gap.
      const nearest = Math.min(...heroes.map((h) => manhattan(h, stop)));
      const ideal = unit.maxRange > 1 ? 3 : 1;
      const score = ground - Math.abs(nearest - ideal) * 3 - nearest * 0.4;
      if (!best || score > best.score) best = { score, moveTo: stop, target: null };
      continue;
    }
    for (const target of targets) {
      const ghost = { ...unit, x: stop.x, y: stop.y };
      const f = forecast(game, ghost, target);
      const expected = (f.hit / 100) * f.damage;
      let score = ground + expected * 2.2;
      if (f.kills) score += 30;                       // finish them
      score += (1 - target.hp / target.maxHp) * 8;    // focus the wounded
      if (target.cls === 'cleric' || target.cls === 'mage') score += 4; // hunt soft value
      if (f.counter) score -= (f.counter.hit / 100) * f.counter.damage * 0.9;
      if (unit.splash > 0) {
        const splashed = heroes.filter((h) => h !== target && manhattan(h, target) === 1).length;
        score += splashed * unit.splash * 1.4;
      }
      if (!best || score > best.score) best = { score, moveTo: stop, target };
    }
  }
  // Staying put beats shuffling for no gain.
  if (best && !best.target && best.moveTo && key(best.moveTo.x, best.moveTo.y) === key(unit.x, unit.y)) {
    best.moveTo = null;
  }
  return best || { moveTo: null, target: null };
}
