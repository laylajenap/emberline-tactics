// Combat maths. The forecast the player sees is exactly what resolveAttack
// rolls against — no hidden numbers.
import { TERRAIN } from './config.js';
import { addFloater, burst, checkEnd, living, manhattan, pushLog, terrainAt } from './state.js';

export function effectiveDef(game, unit) {
  return unit.def + (unit.guardBonus || 0);
}

export function forecast(game, attacker, defender, opts = {}) {
  const atkTerrain = terrainAt(game, attacker.x, attacker.y);
  const defTerrain = terrainAt(game, defender.x, defender.y);
  const cover = opts.ignoreCover ? 0 : TERRAIN[defTerrain].cover;
  const hillEdge = atkTerrain === 'H' && defTerrain !== 'H' ? 10 : 0;
  const hit = Math.max(35, Math.min(98, 88 + hillEdge - cover));
  const bonus = opts.bonusDamage || 0;
  const damage = Math.max(1, attacker.atk + bonus - effectiveDef(game, defender));
  const critDamage = Math.max(1, Math.round((attacker.atk + bonus) * 1.5) - effectiveDef(game, defender));
  const dist = manhattan(attacker, defender);
  const canCounter = !opts.noCounter && dist >= defender.minRange && dist <= defender.maxRange;
  const counter = canCounter
    ? {
        hit: Math.max(35, Math.min(98, 88 - TERRAIN[atkTerrain].cover)),
        damage: Math.max(1, defender.atk - effectiveDef(game, attacker)),
      }
    : null;
  return {
    hit, damage, critDamage, crit: attacker.crit, cover, hillEdge,
    coverName: cover > 0 ? TERRAIN[defTerrain].name : null,
    kills: damage >= defender.hp, counter,
  };
}

function hurt(game, unit, amount, sourceName) {
  unit.hp -= amount;
  unit.flash = performance.now();
  addFloater(game, unit.x, unit.y, `-${amount}`, unit.side === 'hero' ? '#ff8a7a' : '#ffd166');
  if (unit.hp <= 0 && !unit.dead) {
    unit.hp = 0;
    unit.dead = true;
    burst(game, unit.x, unit.y, unit.side === 'hero' ? '#7ad1c3' : '#ff7a59', 22);
    pushLog(game, `${unit.name} falls${sourceName ? ` to ${sourceName}` : ''}.`);
    if (unit.side === 'hero') game.heroesLost += 1; else game.foesDown += 1;
  }
  return unit.dead;
}

export function resolveAttack(game, attacker, defender, opts = {}) {
  const f = forecast(game, attacker, defender, opts);
  const events = [];
  const roll = game.rng() * 100;
  if (roll < f.hit) {
    const crit = game.rng() * 100 < f.crit;
    const dmg = crit ? f.critDamage : f.damage;
    if (attacker.side === 'hero') game.damageDealt += dmg;
    pushLog(game, `${attacker.name} hits ${defender.name} for ${dmg}${crit ? ' — CRIT!' : ''}.`);
    if (crit) addFloater(game, defender.x, defender.y - 0.4, 'CRIT!', '#ffe66d');
    burst(game, defender.x, defender.y, '#ffb703', crit ? 18 : 10);
    hurt(game, defender, dmg, attacker.name);
    events.push({ type: 'hit', crit, dmg });
    // Splash: pyromancers, hexers and the Warden scorch the target's neighbours.
    if (attacker.splash > 0 && !defender.dead) {
      for (const other of living(game, defender.side)) {
        if (other !== defender && manhattan(other, defender) === 1) {
          pushLog(game, `Embers splash onto ${other.name} for ${attacker.splash}.`);
          hurt(game, other, attacker.splash, attacker.name);
        }
      }
    }
  } else {
    const why = f.coverName ? ` — ${f.coverName.toLowerCase()} cover` : '';
    pushLog(game, `${attacker.name} misses ${defender.name}${why}.`);
    addFloater(game, defender.x, defender.y, `MISS${why}`, '#cfe8ff');
    events.push({ type: 'miss', why });
  }
  // Counterattack if the defender survived and can reach.
  if (!defender.dead && f.counter && !attacker.dead) {
    const cRoll = game.rng() * 100;
    if (cRoll < f.counter.hit) {
      pushLog(game, `${defender.name} counters ${attacker.name} for ${f.counter.damage}.`);
      hurt(game, attacker, f.counter.damage, defender.name);
      events.push({ type: 'counter', dmg: f.counter.damage });
    } else {
      pushLog(game, `${defender.name}'s counter misses.`);
      addFloater(game, attacker.x, attacker.y, 'MISS', '#cfe8ff');
    }
  }
  checkEnd(game);
  return events;
}

export function healUnit(game, unit, amount, sourceName) {
  const healed = Math.min(amount, unit.maxHp - unit.hp);
  if (healed <= 0) return 0;
  unit.hp += healed;
  addFloater(game, unit.x, unit.y, `+${healed} HP`, '#8affc1');
  burst(game, unit.x, unit.y, '#8affc1', 8);
  pushLog(game, `${sourceName} heals ${unit.name} for ${healed}.`);
  return healed;
}

export function areaDamage(game, cx, cy, radius, amount, side, sourceName) {
  let hits = 0;
  for (const unit of living(game, side)) {
    if (Math.abs(unit.x - cx) <= radius && Math.abs(unit.y - cy) <= radius) {
      hurt(game, unit, amount, sourceName);
      hits += 1;
    }
  }
  burst(game, cx, cy, '#ff9f1c', 26);
  checkEnd(game);
  return hits;
}
