// Emberline Tactics — game flow, input, panels and overlays.
// Rules live in combat.js / ai.js / pathfinding.js; this file conducts.
import { ABILITY_COOLDOWN, CLASSES, DIFFICULTIES, MAPS, TERRAIN } from './config.js';
import { areaDamage, forecast, healUnit, resolveAttack } from './combat.js';
import { planFoeTurn } from './ai.js';
import { key, pathTo, reachableTiles, strikeTiles, targetsFrom } from './pathfinding.js';
import { BOARD_H, BOARD_W, TILE, drawBoard } from './render.js';
import {
  addFloater, checkEnd, createGame, living, manhattan, pushLog, rating, terrainAt, unitAt,
} from './state.js';
import { isMuted, setMuted, sfx } from './audio.js';

const $ = (id) => document.getElementById(id);
const canvas = $('board');
const ctx = canvas.getContext('2d');
canvas.width = BOARD_W; canvas.height = BOARD_H;

let game = createGame(0, 'normal');
let selected = null;       // hero being commanded
let reach = null;          // reachableTiles for selected
let preMove = null;        // where selected stood before moving (undo)
let mode = 'move';         // 'move' | 'nova' | 'pierce'
let hover = null;          // tile under pointer
let cursor = { x: 2, y: 4 };
let busy = false;          // animating or enemy phase
let banner = null;
let endArmed = false;
let inspected = null;      // unit shown in the card when nothing is selected
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- selection
function canCommand(unit) {
  return unit && unit.side === 'hero' && !unit.dead && game.phase === 'hero' && !busy
    && (!unit.acted || unit.canMoveAgain);
}

function select(unit) {
  selected = unit;
  inspected = unit;
  mode = 'move';
  preMove = null;
  reach = unit && !unit.moved ? reachableTiles(game, unit) : null;
  if (unit) { cursor = { x: unit.x, y: unit.y }; sfx.select(); }
  refresh();
}

function deselect() {
  selected = null; reach = null; preMove = null; mode = 'move';
  refresh();
}

function strikeSetFor(unit) {
  if (!unit || unit.acted) return null;
  return new Set(strikeTiles(game, unit).map((t) => key(t.x, t.y)));
}

function targetsNow(unit) {
  return unit && !unit.acted ? targetsFrom(game, unit) : [];
}

function healTargets(unit) {
  if (!unit || unit.cls !== 'cleric' || unit.acted) return [];
  return living(game, 'hero').filter((a) => a !== unit && a.hp < a.maxHp
    && manhattan(a, unit) >= 1 && manhattan(a, unit) <= 2);
}

// ---------------------------------------------------------------- animation
async function animatePath(unit, path) {
  for (const step of path) {
    const fromX = unit.px; const fromY = unit.py;
    const t0 = performance.now();
    await new Promise((resolve) => {
      const tick = () => {
        const t = Math.min(1, (performance.now() - t0) / 150);
        unit.px = fromX + (step.x - fromX) * t;
        unit.py = fromY + (step.y - fromY) * t;
        if (t < 1) requestAnimationFrame(tick); else resolve();
      };
      tick();
    });
  }
  unit.px = unit.x; unit.py = unit.y;
}

async function moveUnit(unit, tx, ty) {
  const r = reachableTiles(game, unit);
  const path = pathTo(r, unit, tx, ty);
  unit.x = tx; unit.y = ty;
  sfx.move();
  await animatePath(unit, path);
}

// ---------------------------------------------------------------- hero acts
async function heroMove(tx, ty) {
  if (!selected || selected.moved || !reach) return;
  if (!reach.stops.has(key(tx, ty))) return;
  busy = true;
  preMove = { x: selected.x, y: selected.y };
  const unit = selected;
  await moveUnit(unit, tx, ty);
  unit.moved = true;
  unit.canMoveAgain = false;
  reach = null;
  busy = false;
  pushLog(game, `${unit.name} moves to ${TERRAIN[terrainAt(game, tx, ty)].name.toLowerCase()}.`);
  if (unit.acted) { finishUnit(unit); return; }
  refresh();
}

function finishUnit(unit) {
  unit.acted = true;
  unit.canMoveAgain = false;
  const next = living(game, 'hero').find((h) => !h.acted);
  if (next) select(next); else deselect();
  refresh();
}

async function heroAttack(target) {
  const unit = selected;
  if (!unit || unit.acted) return;
  busy = true;
  const piercing = mode === 'pierce';
  const events = resolveAttack(game, unit, target,
    piercing ? { ignoreCover: true, bonusDamage: 3 } : {});
  if (piercing) { unit.cooldown = ABILITY_COOLDOWN; mode = 'move'; }
  if (events.some((e) => e.type === 'crit')) sfx.crit();
  else if (events.some((e) => e.type === 'hit')) sfx.hit();
  else sfx.miss();
  refresh();
  await sleep(620);
  busy = false;
  if (checkEnd(game)) return showEnd();
  finishUnit(unit);
}

async function heroHeal(ally) {
  const unit = selected;
  busy = true;
  healUnit(game, ally, 8, unit.name);
  sfx.heal();
  refresh();
  await sleep(520);
  busy = false;
  finishUnit(unit);
}

async function useAbility() {
  const unit = selected;
  if (!unit || unit.cooldown > 0 || unit.acted) return;
  if (unit.cls === 'archer') { mode = mode === 'pierce' ? 'move' : 'pierce'; refresh(); return; }
  if (unit.cls === 'mage') { mode = mode === 'nova' ? 'move' : 'nova'; refresh(); return; }
  busy = true;
  unit.cooldown = ABILITY_COOLDOWN;
  if (unit.cls === 'knight') {
    unit.guardBonus = 4;
    for (const ally of living(game, 'hero')) {
      if (ally !== unit && manhattan(ally, unit) === 1) ally.guardBonus = Math.max(ally.guardBonus, 3);
    }
    addFloater(game, unit.x, unit.y, 'BULWARK!', '#8cc8ff');
    pushLog(game, `${unit.name} raises a bulwark over the line.`);
    sfx.turn();
    refresh(); await sleep(520); busy = false; finishUnit(unit);
  } else if (unit.cls === 'cleric') {
    for (const ally of living(game, 'hero')) healUnit(game, ally, 5, `${unit.name}'s Renewal`);
    sfx.heal();
    refresh(); await sleep(620); busy = false; finishUnit(unit);
  } else if (unit.cls === 'scout') {
    unit.moved = false;
    unit.canMoveAgain = true;
    unit.acted = true; // second wind is movement only
    addFloater(game, unit.x, unit.y, 'SECOND WIND!', '#8affc1');
    pushLog(game, `${unit.name} catches a second wind and moves again.`);
    sfx.turn();
    busy = false;
    reach = reachableTiles(game, unit);
    refresh();
  }
}

async function castNova(tx, ty) {
  const unit = selected;
  if (manhattan(unit, { x: tx, y: ty }) > 2) return;
  busy = true;
  unit.cooldown = ABILITY_COOLDOWN;
  mode = 'move';
  addFloater(game, tx, ty, 'EMBER NOVA!', '#ff9f1c');
  const hits = areaDamage(game, tx, ty, 1, 6, 'foe', unit.name);
  pushLog(game, `${unit.name}'s ember nova scorches ${hits} raider${hits === 1 ? '' : 's'}.`);
  sfx.nova();
  refresh();
  await sleep(680);
  busy = false;
  if (checkEnd(game)) return showEnd();
  finishUnit(unit);
}

// ---------------------------------------------------------------- foe phase
async function foePhase() {
  game.phase = 'foe';
  deselect();
  banner = 'Raiders’ turn';
  sfx.turn();
  refresh();
  await sleep(850);
  banner = null;
  for (const foe of living(game, 'foe')) {
    if (foe.dead || game.phase !== 'foe') continue;
    inspected = foe;
    const plan = planFoeTurn(game, foe);
    if (plan.slam) {
      addFloater(game, foe.x, foe.y, 'EMBER SLAM!', '#ff4d2e');
      pushLog(game, 'The Ash Warden slams the ground!');
      sfx.nova();
      for (const hero of living(game, 'hero')) {
        if (manhattan(hero, foe) === 1) {
          hero.hp -= 5; hero.flash = performance.now();
          addFloater(game, hero.x, hero.y, '-5', '#ff8a7a');
          if (hero.hp <= 0) { hero.hp = 0; hero.dead = true; game.heroesLost += 1; pushLog(game, `${hero.name} falls to the slam.`); }
        }
      }
      refresh();
      await sleep(750);
    } else {
      if (plan.moveTo && (plan.moveTo.x !== foe.x || plan.moveTo.y !== foe.y)) {
        busy = true;
        await moveUnit(foe, plan.moveTo.x, plan.moveTo.y);
        busy = false;
      }
      if (plan.target && !plan.target.dead) {
        const events = resolveAttack(game, foe, plan.target);
        if (events.some((e) => e.type === 'hit')) sfx.hit(); else sfx.miss();
        refresh();
        await sleep(680);
      } else {
        await sleep(220);
      }
    }
    if (checkEnd(game)) return showEnd();
    refresh();
  }
  startHeroPhase();
}

function startHeroPhase() {
  game.turn += 1;
  game.phase = 'hero';
  endArmed = false;
  for (const unit of living(game)) {
    unit.moved = false; unit.acted = false; unit.canMoveAgain = false;
    unit.guardBonus = 0;
    if (unit.cooldown > 0) unit.cooldown -= 1;
    if (terrainAt(game, unit.x, unit.y) === 'S') healUnit(game, unit, 4, 'The ember shrine');
  }
  banner = `Turn ${game.turn} — heroes`;
  sfx.turn();
  pushLog(game, `— Turn ${game.turn}: heroes to move. —`);
  const first = living(game, 'hero')[0];
  if (first) select(first); else refresh();
  setTimeout(() => { banner = null; }, 900);
}

function endHeroPhase() {
  if (busy || game.phase !== 'hero') return;
  const unacted = living(game, 'hero').filter((h) => !h.acted).length;
  if (unacted > 0 && !endArmed) {
    endArmed = true;
    refresh();
    return;
  }
  endArmed = false;
  foePhase();
}

// ---------------------------------------------------------------- input
function tileFromEvent(e) {
  const rect = canvas.getBoundingClientRect();
  const x = Math.floor((e.clientX - rect.left) / rect.width * 13);
  const y = Math.floor((e.clientY - rect.top) / rect.height * 9);
  return x >= 0 && y >= 0 && x < 13 && y < 9 ? { x, y } : null;
}

async function clickTile(tile) {
  if (!tile || busy || game.phase !== 'hero') return;
  cursor = tile;
  const unit = unitAt(game, tile.x, tile.y);
  if (mode === 'nova' && selected) { await castNova(tile.x, tile.y); return; }
  if (selected && unit && unit.side === 'foe' && targetsNow(selected).includes(unit)) {
    await heroAttack(unit);
    return;
  }
  if (selected && unit && healTargets(selected).includes(unit)) { await heroHeal(unit); return; }
  if (unit && canCommand(unit)) { select(unit); return; }
  if (selected && reach && reach.stops.has(key(tile.x, tile.y))) { await heroMove(tile.x, tile.y); return; }
  if (unit) { inspected = unit; refresh(); return; }
  deselect();
}

canvas.addEventListener('pointermove', (e) => {
  const tile = tileFromEvent(e);
  if (tile && (!hover || tile.x !== hover.x || tile.y !== hover.y)) {
    hover = tile;
    refreshForecast();
  }
});
canvas.addEventListener('pointerdown', (e) => { clickTile(tileFromEvent(e)); });
canvas.addEventListener('pointerleave', () => { hover = null; refreshForecast(); });

document.addEventListener('keydown', (e) => {
  if ($('overlay').innerHTML && e.key !== 'Escape' && e.key !== 'h' && e.key !== 'H') return;
  const k = e.key.toLowerCase();
  if (k === 'arrowleft' || k === 'a') cursor.x = Math.max(0, cursor.x - 1);
  else if (k === 'arrowright' || k === 'd') cursor.x = Math.min(12, cursor.x + 1);
  else if (k === 'arrowup' || k === 'w') cursor.y = Math.max(0, cursor.y - 1);
  else if (k === 'arrowdown' || k === 's') cursor.y = Math.min(8, cursor.y + 1);
  else if (k === 'enter') { clickTile({ ...cursor }); return; }
  else if (k === 'tab') {
    e.preventDefault();
    const ready = living(game, 'hero').filter((h) => !h.acted);
    if (ready.length) {
      const i = selected ? ready.indexOf(selected) : -1;
      select(ready[(i + 1) % ready.length]);
    }
    return;
  } else if (k === ' ') { e.preventDefault(); endHeroPhase(); return; }
  else if (k === 'escape') { $('overlay').innerHTML = ''; deselect(); return; }
  else if (k === 'h') { showHelp(); return; }
  else if (k === 'm') { toggleSound(); return; }
  else if (k === 'u') { undoMove(); return; }
  else return;
  e.preventDefault();
  hover = { ...cursor };
  refreshForecast();
});

function undoMove() {
  if (!selected || !preMove || selected.acted || busy) return;
  selected.x = preMove.x; selected.y = preMove.y;
  selected.px = preMove.x; selected.py = preMove.y;
  selected.moved = false;
  preMove = null;
  reach = reachableTiles(game, selected);
  pushLog(game, `${selected.name} steps back.`);
  refresh();
}

function toggleSound() {
  setMuted(!isMuted());
  $('btn-sound').textContent = isMuted() ? 'Sound off' : 'Sound on';
}
$('btn-sound').addEventListener('click', toggleSound);
$('btn-help').addEventListener('click', showHelp);

// ---------------------------------------------------------------- panels
function unitCardHtml(unit) {
  if (!unit) return '<div class="blurb">Select a hero to command them. Blue tiles are movement, red frames are strike range. Hover an enemy to preview the fight.</div>';
  const cls = CLASSES[unit.cls];
  const frac = Math.round(unit.hp / unit.maxHp * 100);
  const terrain = TERRAIN[terrainAt(game, unit.x, unit.y)];
  const range = unit.minRange === unit.maxRange ? `${unit.maxRange}` : `${unit.minRange}–${unit.maxRange}`;
  const cd = unit.side === 'hero'
    ? (unit.cooldown > 0 ? ` · ready in ${unit.cooldown}` : ' · READY') : '';
  return `
    <div class="card-head"><span class="name">${unit.name}</span><span class="cls">${cls.label}</span>
      <span class="side ${unit.side}">${unit.side === 'hero' ? 'HERO' : unit.boss ? 'BOSS' : 'RAIDER'}</span></div>
    <div class="hpbar ${frac <= 30 ? 'low' : ''}"><div style="width:${frac}%"></div></div>
    <div class="blurb"><b>${unit.hp} / ${unit.maxHp} HP</b>${unit.acted && unit.side === 'hero' ? ' · acted' : ''}${unit.guardBonus ? ` · guard +${unit.guardBonus}` : ''}</div>
    <div class="stats">
      <div><b>${unit.atk}</b><span>Attack</span></div>
      <div><b>${unit.def + unit.guardBonus}</b><span>Defence</span></div>
      <div><b>${unit.move}</b><span>Move</span></div>
      <div><b>${range}</b><span>Range</span></div>
    </div>
    <div class="blurb">${cls.blurb} Crit ${unit.crit}%${unit.splash ? ` · splash ${unit.splash}` : ''}.</div>
    ${cls.ability !== '—' ? `<div class="ability"><b>${cls.ability}${cd}</b> — ${cls.abilityText}</div>` : ''}
    <div class="terrain-line">Standing on <b>${terrain.name}</b> — ${terrain.hint}</div>`;
}

function forecastHtml() {
  if (!selected || !hover || game.phase !== 'hero') return '';
  const unit = unitAt(game, hover.x, hover.y);
  if (mode === 'nova') {
    const inRange = manhattan(selected, hover) <= 2;
    const hits = living(game, 'foe').filter((f) => Math.abs(f.x - hover.x) <= 1 && Math.abs(f.y - hover.y) <= 1).length;
    return `<div class="forecast-title">Ember nova</div>
      <div class="forecast-main">${inRange ? `<span class="dmg">6</span> damage to ${hits} raider${hits === 1 ? '' : 's'}` : 'Out of range (2)'}</div>
      <div class="forecast-sub">Click to blast the highlighted 3×3. Allies are not harmed.</div>`;
  }
  if (unit && healTargets(selected).includes(unit)) {
    return `<div class="forecast-title">Mend</div>
      <div class="forecast-main">Heal ${unit.name} for <span class="dmg">${Math.min(8, unit.maxHp - unit.hp)}</span> HP</div>
      <div class="forecast-sub">Click to mend. Mira can still be countered by nobody — healing is safe.</div>`;
  }
  if (!unit || unit.side !== 'foe' || !targetsNow(selected).includes(unit)) return '';
  const piercing = mode === 'pierce';
  const f = forecast(game, selected, unit, piercing ? { ignoreCover: true, bonusDamage: 3 } : {});
  const coverLine = f.cover > 0
    ? `${f.coverName} cover: −${f.cover}% to hit. Move to flank or use a piercing shot.`
    : 'No cover — a clean shot.';
  const counterLine = f.counter
    ? `Counter: ${f.counter.hit}% for ${f.counter.damage} damage back.`
    : 'No counterattack — they cannot reach you.';
  return `<div class="forecast-title">Forecast${piercing ? ' · piercing shot' : ''} — click to strike</div>
    <div class="forecast-main">${f.hit}% to hit for <span class="dmg">${f.damage}</span> damage
      ${f.kills ? '<span class="kill-tag">LETHAL</span>' : ''}</div>
    <div class="forecast-sub">Crit ${f.crit}% for ${f.critDamage}. ${coverLine}<br>${counterLine}
    ${selected.splash ? `<br>Splash ${selected.splash} to raiders beside ${unit.name}.` : ''}</div>`;
}

function refreshForecast() {
  $('forecast-card').innerHTML = forecastHtml();
}

function refresh() {
  const heroes = living(game, 'hero');
  const foes = living(game, 'foe');
  $('objective').innerHTML = `<b>${game.map.name}</b> · ${game.map.objective} · Raiders left: <b>${foes.length}</b>`;
  const badge = $('turn-badge');
  badge.textContent = game.phase === 'hero' ? `Turn ${game.turn} · Heroes`
    : game.phase === 'foe' ? `Turn ${game.turn} · Raiders` : game.phase === 'won' ? 'Victory' : 'Defeat';
  badge.classList.toggle('foe', game.phase === 'foe');

  const order = [...game.units.filter((u) => u.side === 'hero'), ...game.units.filter((u) => u.side === 'foe')];
  $('order-list').innerHTML = order.map((u) => `
    <div class="order-item ${u.side} ${selected === u || inspected === u && game.phase === 'foe' ? 'active' : ''} ${u.dead || (u.side === 'hero' && u.acted) ? 'spent' : ''}">
      <span class="pip">${CLASSES[u.cls].glyph}</span><span>${u.name.split(' ')[0]}</span>
      <span class="hp">${u.dead ? '✕' : `${u.hp}hp`}</span>
    </div>`).join('');

  $('unit-card').innerHTML = unitCardHtml(selected || inspected);
  refreshForecast();

  const unacted = heroes.filter((h) => !h.acted).length;
  $('phase-strip').innerHTML = game.phase === 'hero'
    ? (selected
      ? `<b>${selected.name}</b> — blue tiles move, red frames strike. Hover a raider for the forecast, then click to attack.`
      : `${unacted} hero${unacted === 1 ? '' : 'es'} ready. Click one, or press Tab.`)
    : game.phase === 'foe' ? 'The raiders move… watch who they hunt, then answer next turn.'
      : game.phase === 'won' ? 'The ford is yours.' : 'The line has broken.';

  const canAct = selected && !selected.acted && !busy && game.phase === 'hero';
  const cls = selected ? CLASSES[selected.cls] : null;
  $('actions').innerHTML = `
    <button class="act-btn" id="act-ability" ${canAct && selected.cooldown === 0 ? '' : 'disabled'}>
      ${cls && cls.ability !== '—' ? cls.ability : 'Ability'}
      <small>${selected ? (selected.cooldown > 0 ? `ready in ${selected.cooldown} turns` : mode === 'nova' || mode === 'pierce' ? 'aiming — click a target' : 'ready now') : 'select a hero'}</small>
    </button>
    <button class="act-btn" id="act-undo" ${selected && preMove && !selected.acted && !busy ? '' : 'disabled'}>Undo move<small>U</small></button>
    <button class="act-btn" id="act-wait" ${canAct ? '' : 'disabled'}>Wait<small>end this hero</small></button>
    <button class="act-btn" id="act-next" ${game.phase === 'hero' && unacted > 0 ? '' : 'disabled'}>Next hero<small>Tab</small></button>
    <button class="act-btn primary" id="act-end" ${game.phase === 'hero' && !busy ? '' : 'disabled'}>
      ${endArmed ? `End anyway? ${unacted} hero${unacted === 1 ? '' : 'es'} have not acted` : 'End turn — raiders move'}<small>Space</small>
    </button>`;
  $('act-ability').addEventListener('click', useAbility);
  $('act-undo').addEventListener('click', undoMove);
  $('act-wait').addEventListener('click', () => { if (selected) { pushLog(game, `${selected.name} waits.`); finishUnit(selected); } });
  $('act-next').addEventListener('click', () => {
    const ready = heroes.filter((h) => !h.acted);
    if (ready.length) select(ready[(ready.indexOf(selected) + 1) % ready.length]);
  });
  $('act-end').addEventListener('click', endHeroPhase);

  $('log').innerHTML = game.log.slice(0, 14).map((l) => `<li>${l}</li>`).join('');
}

// ---------------------------------------------------------------- overlays
let pickMap = 0;
let pickDiff = 'normal';

function showTitle() {
  $('overlay').innerHTML = `
  <div class="sheet">
    <h1>EMBERLINE <span class="sub">TACTICS</span></h1>
    <p class="tagline">Five wardens hold the ember ford against the Ash Warden’s raiding party.
    Move on the grid, strike from cover and high ground, read the damage forecast before you commit —
    and bring everyone home.</p>
    <div class="roster">
      <div><b>Bram · Knight</b>Shield wall for the line</div>
      <div><b>Wren · Archer</b>Range 2–3, piercing shot</div>
      <div><b>Sola · Pyromancer</b>Splash + ember nova</div>
      <div><b>Mira · Cleric</b>Heals, then Renewal</div>
      <div><b>Fenn · Scout</b>Move 6, second wind</div>
    </div>
    <div class="pick-row" id="pick-map">
      ${MAPS.map((m, i) => `<button class="pick ${i === pickMap ? 'on' : ''}" data-map="${i}">${m.name}</button>`).join('')}
    </div>
    <div class="pick-row" id="pick-diff">
      ${Object.entries(DIFFICULTIES).map(([k, d]) => `<button class="pick ${k === pickDiff ? 'on' : ''}" data-diff="${k}">${d.label} · ${d.note}</button>`).join('')}
    </div>
    <button class="big-btn" id="btn-start">TO BATTLE</button>
    <p class="tagline" style="margin-top:14px;font-size:13.5px">Mouse or touch · Arrows + Enter · Tab next hero · Space end turn · H help</p>
  </div>`;
  $('pick-map').addEventListener('click', (e) => {
    const b = e.target.closest('[data-map]');
    if (b) { pickMap = Number(b.dataset.map); showTitle(); }
  });
  $('pick-diff').addEventListener('click', (e) => {
    const b = e.target.closest('[data-diff]');
    if (b) { pickDiff = b.dataset.diff; showTitle(); }
  });
  $('btn-start').addEventListener('click', () => startGame(pickMap, pickDiff));
}

function showHelp() {
  $('overlay').innerHTML = `
  <div class="sheet">
    <h1 style="font-size:30px">HOW TO PLAY</h1>
    <div class="howto">
      <p><b>Your phase:</b> command each hero once — move (blue tiles), then attack, heal, use an ability, or wait. Then press <b>End turn</b> and the raiders answer.</p>
      <p><b>Forecast first:</b> hover any raider in red range to see hit %, damage, crit, cover and the counterattack before you click. A miss always tells you why.</p>
      <p><b>Terrain matters:</b> Cinderwood and ruins grant evade, hills extend ranged reach and accuracy, the river only opens at the bridge, and the ember shrine heals whoever holds it.</p>
      <p><b>Abilities</b> recharge over 3 turns: Bulwark, Piercing shot, Ember nova, Renewal, Second wind. The Ash Warden slams heroes who cluster beside it.</p>
      <p><b>Win</b> by defeating the whole raiding party. Stars reward a fast win with no hero lost.</p>
      <p><b>Keys:</b> arrows/WASD move the cursor, Enter confirms, Tab cycles heroes, Space ends the turn, U undoes a move, M mutes.</p>
    </div>
    <button class="big-btn" id="btn-close-help">BACK TO BATTLE</button>
  </div>`;
  $('btn-close-help').addEventListener('click', () => { $('overlay').innerHTML = ''; });
}

function showEnd() {
  const won = game.phase === 'won';
  if (won) sfx.win(); else sfx.lose();
  const stars = rating(game);
  const starHtml = [1, 2, 3].map((i) => `<span class="${i <= stars ? '' : 'off'}">★</span>`).join('');
  $('overlay').innerHTML = `
  <div class="sheet">
    <h1>${won ? 'THE FORD HOLDS' : 'THE LINE BREAKS'}</h1>
    ${won ? `<div class="stars">${starHtml}</div>` : ''}
    <p class="tagline">${won
      ? 'The Ash Warden’s party is scattered and the shrine-flame burns on.'
      : 'The raiders take the ford tonight. Regroup, use the cover, and try again.'}</p>
    <div class="result-stats">
      <div><b>${game.turn}</b><span>Turns</span></div>
      <div><b>${game.foesDown}</b><span>Raiders down</span></div>
      <div><b>${game.heroesLost}</b><span>Heroes lost</span></div>
      <div><b>${game.damageDealt}</b><span>Damage dealt</span></div>
    </div>
    <div class="pick-row">
      <button class="pick" id="btn-retry">Replay ${game.map.name}</button>
      <button class="pick" id="btn-other-map">${MAPS[1 - game.mapIndex].name}</button>
      <button class="pick" id="btn-menu">Title screen</button>
    </div>
  </div>`;
  $('btn-retry').addEventListener('click', () => startGame(game.mapIndex, game.difficulty));
  $('btn-other-map').addEventListener('click', () => startGame(1 - game.mapIndex, game.difficulty));
  $('btn-menu').addEventListener('click', showTitle);
  refresh();
}

function startGame(mapIndex, difficulty) {
  game = createGame(mapIndex, difficulty);
  selected = null; inspected = null; reach = null; preMove = null;
  mode = 'move'; busy = false; banner = null; endArmed = false;
  $('overlay').innerHTML = '';
  const first = living(game, 'hero')[0];
  select(first);
  banner = `Turn 1 — heroes`;
  setTimeout(() => { banner = null; }, 1000);
}

// ---------------------------------------------------------------- render loop
function viewState() {
  let path = null;
  if (selected && reach && hover && reach.stops.has(key(hover.x, hover.y))
    && (hover.x !== selected.x || hover.y !== selected.y)) {
    path = [{ x: selected.x, y: selected.y }, ...pathTo(reach, selected, hover.x, hover.y)];
  }
  let novaTiles = null;
  if (mode === 'nova' && hover) {
    novaTiles = [];
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = hover.x + dx; const y = hover.y + dy;
      if (x >= 0 && y >= 0 && x < 13 && y < 9) novaTiles.push({ x, y });
    }
  }
  return {
    moveTiles: reach ? reach.stops : null,
    strikeSet: strikeSetFor(selected),
    path, hover, cursor, novaTiles, banner,
    selectedId: selected ? selected.id : null,
    hoverId: hover && unitAt(game, hover.x, hover.y) ? unitAt(game, hover.x, hover.y).id : null,
    phase: game.phase,
  };
}

function frame(now) {
  drawBoard(ctx, game, viewState(), now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ------------------------------------------------- staged scenes for shots
// ?scene=cover|nova|raid|victory renders a real mid-game moment for the
// entry screenshots; normal play never passes a scene.
function stage(scene) {
  const byName = (n) => game.units.find((u) => u.name === n);
  const put = (n, x, y, hp) => {
    const u = byName(n);
    u.x = x; u.y = y; u.px = x; u.py = y;
    if (hp) u.hp = hp;
    return u;
  };
  $('overlay').innerHTML = '';
  if (scene === 'cover') {
    game.turn = 3;
    put('Bram', 6, 4); put('Fenn', 7, 4, 17); put('Wren', 5, 4);
    put('Sola', 4, 5); put('Mira', 5, 5);
    put('Tik', 8, 4, 13); put('Ghor', 9, 3, 26); put('Vex', 9, 5);
    put('Pell', 10, 1); put('Odra', 10, 7); put('Ash Warden', 11, 4, 38);
    pushLog(game, 'Fenn holds the bridge. Wren lines up a shot from the hill.');
    select(byName('Wren'));
    hover = { x: 8, y: 4 };
    // Wren on hill (5,3) range 2-4: Tik at (8,4) is distance 4 — forecast shows.
    refresh();
  } else if (scene === 'nova') {
    game.turn = 4;
    put('Bram', 7, 4, 24); put('Fenn', 8, 5, 15); put('Wren', 5, 3);
    put('Sola', 8, 6); put('Mira', 6, 5);
    put('Tik', 8, 4, 11); put('Ghor', 9, 4, 22); put('Vex', 9, 5, 18);
    put('Pell', 10, 1); put('Odra', 10, 7); put('Ash Warden', 11, 4, 31);
    pushLog(game, 'The raiders bunch at the bridgehead — Sola sees her moment.');
    select(byName('Sola'));
    mode = 'nova';
    hover = { x: 9, y: 5 };
    refresh();
  } else if (scene === 'raid') {
    game.turn = 5;
    game.phase = 'foe';
    put('Bram', 8, 4, 19); put('Fenn', 9, 5, 12); put('Wren', 6, 3);
    put('Sola', 8, 6, 14); put('Mira', 6, 5);
    put('Tik', 9, 4, 9); put('Ghor', 9, 3, 18); put('Vex', 10, 5, 16);
    put('Pell', 10, 1); put('Odra', 10, 7, 12); put('Ash Warden', 10, 4, 27);
    inspected = byName('Ash Warden');
    addFloater(game, 8, 4, '-7', '#ff8a7a');
    addFloater(game, 9, 3, 'MISS — ruins cover', '#cfe8ff');
    pushLog(game, 'Ash Warden hits Bram for 7.');
    pushLog(game, 'Pell misses Fenn — cinderwood cover.');
    banner = 'Raiders’ turn';
    refresh();
  } else if (scene === 'victory') {
    game.turn = 7;
    game.phase = 'won';
    game.foesDown = 6; game.heroesLost = 0; game.damageDealt = 148;
    put('Bram', 10, 4, 21); put('Fenn', 11, 5, 15); put('Wren', 8, 3);
    put('Sola', 9, 6, 12); put('Mira', 10, 5);
    for (const foe of living(game, 'foe')) { foe.dead = true; foe.hp = 0; }
    select(byName('Bram'));
    showEnd();
  }
}

const scene = new URLSearchParams(location.search).get('scene');
if (scene) stage(scene);
else { refresh(); showTitle(); }

// Small handle for automated play-testing and screenshots.
window.Emberline = { get game() { return game; }, startGame, select, clickTile, endHeroPhase };
