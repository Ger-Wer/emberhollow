// Emberhollow's world: the clearing, its trees, rocks and berry bushes, the
// day-night clock, the campfires the player builds, and the gloomhounds that
// come out after dark. Everything the game simulates lives here; nothing here
// draws anything.
import {
  BERRY_FOOD, BUSH_REGROW, DAY_LENGTH, DAY_PHASE, FIRE, HOUND, MEAL_FOOD,
  MEAL_HEAL, MEAL_MAX, NIGHTS_TO_WIN, PALETTE, PLAYER, RAIN, RECIPES, SCORE,
  STEP, WORLD, YIELD,
} from './config.js';
import { createRandom } from './random.js';

/** Event bits world.step returns, so the loop can play sounds and announce. */
export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_WIN = 4;
export const EVENT_PICKUP = 8;
export const EVENT_CRAFT = 16;
export const EVENT_CHOP = 32;
export const EVENT_DUSK = 64;
export const EVENT_DAWN = 128;
export const EVENT_SPAWN = 256;
export const EVENT_EAT = 512;

const KIND_TREE = 'tree';
const KIND_ROCK = 'rock';
const KIND_BUSH = 'bush';

const TAU = Math.PI * 2;

/** Distance between two points. */
function distance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Clamp a value into [min, max]. */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** True while the clock stands in the night part of the cycle. */
export function isNight(dayTime) {
  return dayTime >= DAY_PHASE.duskEnd;
}

/** True while the clock stands in the dusk part of the cycle. */
export function isDusk(dayTime) {
  return dayTime >= DAY_PHASE.dayEnd && dayTime < DAY_PHASE.duskEnd;
}

/** 0 at noon, 1 at midnight: how dark the world is right now. */
export function darkness(dayTime) {
  if (dayTime < DAY_PHASE.dayEnd) return 0;
  if (dayTime < DAY_PHASE.duskEnd) return (dayTime - DAY_PHASE.dayEnd) / (DAY_PHASE.duskEnd - DAY_PHASE.dayEnd) * 0.55;
  const night = (dayTime - DAY_PHASE.duskEnd) / (DAY_LENGTH - DAY_PHASE.duskEnd);
  return 0.55 + Math.sin(Math.min(night, 1) * Math.PI) * 0.35;
}

/** The name of the current stretch of the day, for the HUD clock. */
export function phaseName(dayTime) {
  if (dayTime < 6) return 'Dawn';
  if (dayTime < DAY_PHASE.dayEnd) return 'Day';
  if (dayTime < DAY_PHASE.duskEnd) return 'Dusk';
  return 'Night';
}

export function createWorld(random) {
  const state = freshState();

  /** A brand-new world from the seed: scatter trees, rocks and bushes. */
  function freshState() {
    const rng = random;
    const trees = [];
    const rocks = [];
    const bushes = [];
    const decor = [];
    const placed = [];
    // Keep the spawn clearing open so the first seconds are readable.
    const clearX = WORLD.width / 2;
    const clearY = WORLD.height / 2;
    function farEnough(x, y, radius) {
      if (distance(x, y, clearX, clearY) < 190) return false;
      for (let i = 0; i < placed.length; i += 1) {
        if (distance(x, y, placed[i].x, placed[i].y) < radius + placed[i].r) return false;
      }
      return true;
    }
    function scatter(count, radius, make) {
      const items = [];
      let guard = 0;
      while (items.length < count && guard < count * 40) {
        guard += 1;
        const x = rng.range(70, WORLD.width - 70);
        const y = rng.range(70, WORLD.height - 70);
        if (!farEnough(x, y, radius)) continue;
        const item = make(x, y);
        placed.push({ x, y, r: radius });
        items.push(item);
      }
      return items;
    }
    scatter(95, 34, (x, y) => ({
      kind: KIND_TREE, x, y, r: 20, hp: PLAYER.chopHitsTree, alive: true,
      lean: rng.range(-0.12, 0.12), shade: rng.pick([0, 1, 2]),
    })).forEach((t) => trees.push(t));
    scatter(42, 26, (x, y) => ({
      kind: KIND_ROCK, x, y, r: 17, hp: PLAYER.chopHitsRock, alive: true,
      shade: rng.pick([0, 1, 2]),
    })).forEach((t) => rocks.push(t));
    scatter(36, 26, (x, y) => ({
      kind: KIND_BUSH, x, y, r: 18, berries: YIELD.berriesPerBush, regrow: 0,
      shade: rng.pick([0, 1]),
    })).forEach((t) => bushes.push(t));
    for (let i = 0; i < 90; i += 1) {
      decor.push({
        x: rng.range(40, WORLD.width - 40), y: rng.range(40, WORLD.height - 40),
        kind: rng.pick(['tuft', 'tuft', 'flower', 'mushroom', 'pebble']),
        seed: rng.next(),
      });
    }
    return {
      time: 0,
      day: 1,
      dayTime: 8,
      player: {
        x: clearX, y: clearY, hp: PLAYER.maxHp, hunger: PLAYER.maxHunger,
        face: -Math.PI / 2, moving: false, swing: 0, swingAngle: 0,
        invuln: 0, hasTorch: false, hasSpear: false, meals: 0, walk: 0,
      },
      inv: { wood: 0, stone: 0, berry: 0, ember: 0 },
      kills: 0,
      gathered: 0,
      crafted: 0,
      trees,
      rocks,
      bushes,
      decor,
      fires: [],
      hounds: [],
      particles: [],
      floats: [],
      toasts: [],
      score: 0,
      over: false,
      won: false,
      cause: '',
      rain: { active: false, until: 0, next: RAIN.firstAt },
      nightSpawned: 0,
      announcedDusk: false,
    };
  }

  function toast(text) {
    state.toasts.push({ text, left: 4 });
    if (state.toasts.length > 3) state.toasts.shift();
  }

  function floatText(x, y, text, colour) {
    state.floats.push({ x, y, text, colour: colour ?? PALETTE.text, left: 1.1 });
    if (state.floats.length > 24) state.floats.shift();
  }

  function burst(x, y, colour, count, speed) {
    for (let i = 0; i < count; i += 1) {
      const angle = random.range(0, TAU);
      const velocity = random.range(speed * 0.4, speed);
      state.particles.push({
        x, y, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity - 30,
        life: random.range(0.35, 0.8), max: 0.8, colour, size: random.range(2, 4.5),
      });
    }
    if (state.particles.length > 220) state.particles.splice(0, state.particles.length - 220);
  }

  function addScore(points) {
    state.score += points;
  }

  /** The nearest living thing of a kind within `range` of a point. */
  function nearest(list, x, y, range, alive) {
    let best = null;
    let bestDistance = range;
    for (let i = 0; i < list.length; i += 1) {
      const item = list[i];
      if (alive && !item.alive) continue;
      const d = distance(x, y, item.x, item.y) - item.r;
      if (d < bestDistance) {
        bestDistance = d;
        best = item;
      }
    }
    return best;
  }

  function canAfford(recipe) {
    const cost = recipe.cost;
    return Object.keys(cost).every((key) => state.inv[key] >= cost[key]);
  }

  function pay(recipe) {
    const cost = recipe.cost;
    Object.keys(cost).forEach((key) => { state.inv[key] -= cost[key]; });
  }

  function craft(id) {
    const recipe = RECIPES[id];
    if (!recipe || !canAfford(recipe)) return 0;
    if (id === 'torch' && state.player.hasTorch) return 0;
    if (id === 'spear' && state.player.hasSpear) return 0;
    if (id === 'meal' && state.player.meals >= MEAL_MAX) return 0;
    pay(recipe);
    state.crafted += 1;
    addScore(SCORE.perCraft);
    if (id === 'campfire') {
      state.fires.push({ x: state.player.x, y: state.player.y + 30, born: state.time });
      toast('Campfire built — its light keeps the hounds back.');
    } else if (id === 'torch') {
      state.player.hasTorch = true;
      toast('Torch lit — the dark is a little less dark.');
    } else if (id === 'spear') {
      state.player.hasSpear = true;
      toast('Spear ready — longer reach, harder hits.');
    } else if (id === 'meal') {
      state.player.meals += 1;
      toast('Trail meal cooked. Press Q to eat it.');
    }
    return EVENT_CRAFT;
  }

  function eatBerry() {
    if (state.inv.berry <= 0 || state.player.hunger >= PLAYER.maxHunger) return 0;
    state.inv.berry -= 1;
    state.player.hunger = Math.min(PLAYER.maxHunger, state.player.hunger + BERRY_FOOD);
    floatText(state.player.x, state.player.y - 30, `+${BERRY_FOOD} food`, PALETTE.hunger);
    return EVENT_EAT;
  }

  function eatMeal() {
    if (state.player.meals <= 0 || state.player.hunger >= PLAYER.maxHunger) return 0;
    state.player.meals -= 1;
    state.player.hunger = Math.min(PLAYER.maxHunger, state.player.hunger + MEAL_FOOD);
    state.player.hp = Math.min(PLAYER.maxHp, state.player.hp + MEAL_HEAL);
    floatText(state.player.x, state.player.y - 30, `+${MEAL_FOOD} food`, PALETTE.hunger);
    return EVENT_EAT;
  }

  function gatherBush() {
    const bush = nearest(state.bushes, state.player.x, state.player.y, PLAYER.radius + 46, false);
    if (!bush || bush.berries <= 0) return 0;
    state.inv.berry += bush.berries;
    state.gathered += bush.berries;
    addScore(SCORE.perGather * bush.berries);
    floatText(bush.x, bush.y - 26, `+${bush.berries} berries`, PALETTE.berry);
    burst(bush.x, bush.y - 8, PALETTE.berry, 8, 60);
    bush.berries = 0;
    bush.regrow = BUSH_REGROW;
    return EVENT_PICKUP;
  }

  /** One axe or spear swing: hits what the aim falls on. */
  function swing() {
    const player = state.player;
    const damage = player.hasSpear ? PLAYER.spearDamage : PLAYER.axeDamage;
    const range = player.hasSpear ? PLAYER.spearRange : PLAYER.axeRange;
    const cooldown = player.hasSpear ? PLAYER.spearCooldown : PLAYER.axeCooldown;
    player.swing = cooldown;
    player.swingAngle = player.face;
    const hx = player.x + Math.cos(player.face) * (PLAYER.radius + range * 0.55);
    const hy = player.y + Math.sin(player.face) * (PLAYER.radius + range * 0.55);
    let events = 0;
    // Hounds first: the swing is a weapon before it is a tool.
    let hitHound = null;
    let hitDistance = range + HOUND.radius;
    for (let i = 0; i < state.hounds.length; i += 1) {
      const hound = state.hounds[i];
      const d = distance(hx, hy, hound.x, hound.y);
      if (d < hitDistance) {
        hitDistance = d;
        hitHound = hound;
      }
    }
    if (hitHound) {
      hitHound.hp -= damage;
      hitHound.x += Math.cos(player.face) * 26;
      hitHound.y += Math.sin(player.face) * 26;
      burst(hitHound.x, hitHound.y, PALETTE.ember, 10, 130);
      floatText(hitHound.x, hitHound.y - 24, `-${damage}`, PALETTE.text);
      if (hitHound.hp <= 0) {
        hitHound.dead = true;
        state.kills += 1;
        state.inv.ember += 1;
        addScore(SCORE.perKill);
        burst(hitHound.x, hitHound.y, PALETTE.houndEye, 16, 160);
        floatText(hitHound.x, hitHound.y - 24, '+1 ember', PALETTE.ember);
        toast('Gloomhound down — its ember is yours.');
      }
      return EVENT_CHOP;
    }
    const tree = nearest(state.trees, hx, hy, range * 0.7, true);
    if (tree) {
      tree.hp -= 1;
      burst(tree.x, tree.y - 10, '#a9804f', 7, 90);
      if (tree.hp <= 0) {
        tree.alive = false;
        state.inv.wood += YIELD.woodPerTree;
        state.gathered += YIELD.woodPerTree;
        addScore(SCORE.perGather * YIELD.woodPerTree);
        floatText(tree.x, tree.y - 40, `+${YIELD.woodPerTree} wood`, '#d8b078');
        burst(tree.x, tree.y - 20, '#7a9a4a', 12, 110);
      } else {
        floatText(tree.x, tree.y - 40, 'chop', PALETTE.muted);
      }
      return EVENT_CHOP;
    }
    const rock = nearest(state.rocks, hx, hy, range * 0.7, true);
    if (rock) {
      rock.hp -= 1;
      burst(rock.x, rock.y - 6, PALETTE.rock, 7, 90);
      if (rock.hp <= 0) {
        rock.alive = false;
        state.inv.stone += YIELD.stonePerRock;
        state.gathered += YIELD.stonePerRock;
        addScore(SCORE.perGather * YIELD.stonePerRock);
        floatText(rock.x, rock.y - 30, `+${YIELD.stonePerRock} stone`, PALETTE.rock);
        burst(rock.x, rock.y - 10, '#b9bcc4', 12, 110);
      } else {
        floatText(rock.x, rock.y - 30, 'chip', PALETTE.muted);
      }
      return EVENT_CHOP;
    }
    return events;
  }

  function spawnHounds() {
    const night = state.day;
    const count = HOUND.spawnBase + HOUND.spawnPerNight * (night - 1);
    const player = state.player;
    for (let i = 0; i < count; i += 1) {
      const angle = random.range(0, TAU);
      const radius = random.range(560, 720);
      const x = clamp(player.x + Math.cos(angle) * radius, 50, WORLD.width - 50);
      const y = clamp(player.y + Math.sin(angle) * radius, 50, WORLD.height - 50);
      state.hounds.push({
        x, y, hp: HOUND.hp + (night - 1) * 8, speed: HOUND.baseSpeed + HOUND.speedPerNight * (night - 1),
        damage: HOUND.damage, attackCd: random.range(0, 0.6), phase: random.range(0, TAU),
        wander: random.range(0, TAU), dead: false,
      });
    }
    state.nightSpawned = count;
    return EVENT_SPAWN;
  }

  /** Push the player out of solid trees and rocks. */
  function collideSolids() {
    const player = state.player;
    const solids = [...state.trees.filter((t) => t.alive), ...state.rocks.filter((r) => r.alive)];
    for (let i = 0; i < solids.length; i += 1) {
      const item = solids[i];
      const d = distance(player.x, player.y, item.x, item.y);
      const min = PLAYER.radius + item.r - 4;
      if (d < min && d > 0.01) {
        const push = (min - d) / d;
        player.x += (player.x - item.x) * push;
        player.y += (player.y - item.y) * push;
      }
    }
    player.x = clamp(player.x, PLAYER.radius + 8, WORLD.width - PLAYER.radius - 8);
    player.y = clamp(player.y, PLAYER.radius + 8, WORLD.height - PLAYER.radius - 8);
  }

  function nearFire(x, y) {
    for (let i = 0; i < state.fires.length; i += 1) {
      if (distance(x, y, state.fires[i].x, state.fires[i].y) < FIRE.safeRadius) return state.fires[i];
    }
    return null;
  }

  function updateHounds(dt) {
    const player = state.player;
    let events = 0;
    for (let i = state.hounds.length - 1; i >= 0; i -= 1) {
      const hound = state.hounds[i];
      if (hound.dead) {
        state.hounds.splice(i, 1);
        continue;
      }
      // Dawn burns them away.
      if (!isNight(state.dayTime) && !isDusk(state.dayTime)) {
        hound.hp -= 26 * dt;
        burst(hound.x, hound.y - 6, PALETTE.ember, 1, 40);
        if (hound.hp <= 0) {
          state.hounds.splice(i, 1);
          continue;
        }
      }
      const fire = nearFire(hound.x, hound.y);
      const d = distance(hound.x, hound.y, player.x, player.y);
      hound.attackCd -= dt;
      if (fire) {
        // Circle the fire's edge, unwilling to step into the light.
        hound.wander += dt * 0.9;
        const angle = Math.atan2(hound.y - fire.y, hound.x - fire.x) + dt * 0.55;
        const targetX = fire.x + Math.cos(angle) * (FIRE.safeRadius + 14);
        const targetY = fire.y + Math.sin(angle) * (FIRE.safeRadius + 14);
        hound.x += (targetX - hound.x) * Math.min(1, dt * 3);
        hound.y += (targetY - hound.y) * Math.min(1, dt * 3);
      } else if (d > PLAYER.radius + HOUND.radius + 2) {
        const speed = hound.speed * (d > 320 ? 1.25 : 1);
        hound.x += ((player.x - hound.x) / d) * speed * dt;
        hound.y += ((player.y - hound.y) / d) * speed * dt;
      } else if (hound.attackCd <= 0) {
        hound.attackCd = HOUND.attackCooldown;
        if (player.invuln <= 0) {
          player.hp -= hound.damage;
          player.invuln = PLAYER.invulnerable;
          player.x += ((player.x - hound.x) / Math.max(d, 1)) * 18;
          player.y += ((player.y - hound.y) / Math.max(d, 1)) * 18;
          burst(player.x, player.y, PALETTE.hp, 10, 130);
          events |= EVENT_HIT;
          if (player.hp <= 0) {
            player.hp = 0;
            state.over = true;
            state.cause = `Taken by the gloomhounds on night ${state.day}.`;
            events |= EVENT_OVER;
          }
        }
      }
    }
    return events;
  }

  /**
   * Advance the world by `dt` seconds. `input` is the player's intent this
   * step ({ mx, my, aimX, aimY, attack, gather, eatBerry, eatMeal, craft }),
   * and `ambient` steps the world without a player (the title screen's living
   * backdrop). Returns event bits.
   */
  function step(dt, input, ambient) {
    if (state.over || state.won) return 0;
    let events = 0;
    const player = state.player;
    const wasDusk = isDusk(state.dayTime);
    const wasNight = isNight(state.dayTime);

    state.time += dt;
    state.dayTime += dt;
    if (state.dayTime >= DAY_LENGTH) {
      state.dayTime -= DAY_LENGTH;
      state.day += 1;
      addScore(SCORE.perDay);
      if (state.day > NIGHTS_TO_WIN) {
        state.won = true;
        state.cause = `Dawn of day ${state.day}: five nights survived. Emberhollow is yours.`;
        return EVENT_WIN;
      }
      toast(`Day ${state.day} — the hollow is yours again. For now.`);
      events |= EVENT_DAWN;
    }

    // Weather: showers come and go on a seeded schedule.
    if (state.rain.active) {
      if (state.time >= state.rain.until) state.rain.active = false;
    } else if (state.time >= state.rain.next) {
      state.rain.active = true;
      state.rain.until = state.time + random.range(RAIN.lengthMin, RAIN.lengthMax);
      state.rain.next = state.rain.until + random.range(RAIN.gapMin, RAIN.gapMax);
      toast('Rain rolls in over the hollow.');
    }

    // Hunger and health.
    const night = isNight(state.dayTime);
    player.hunger -= (night ? PLAYER.hungerNight : PLAYER.hungerDay) * dt;
    if (player.hunger <= 0) {
      player.hunger = 0;
      player.hp -= PLAYER.starveDrain * dt;
      if (player.hp <= 0) {
        player.hp = 0;
        state.over = true;
        state.cause = 'Hunger took you before the hounds could.';
        return events | EVENT_OVER;
      }
    } else if (player.hunger > PLAYER.fedAbove && player.hp < PLAYER.maxHp) {
      player.hp = Math.min(PLAYER.maxHp, player.hp + PLAYER.fedHeal * dt);
    }
    if (nearFire(player.x, player.y) && player.hp < PLAYER.maxHp) {
      player.hp = Math.min(PLAYER.maxHp, player.hp + PLAYER.fireWarmth * dt);
    }
    if (player.invuln > 0) player.invuln -= dt;
    if (player.swing > 0) player.swing -= dt;

    // The night arrives: hounds, and a warning.
    if (!wasDusk && isDusk(state.dayTime) && !state.announcedDusk) {
      state.announcedDusk = true;
      toast('Dusk falls — the gloomhounds are stirring.');
      events |= EVENT_DUSK;
    }
    if (!wasNight && night) {
      state.announcedDusk = false;
      events |= spawnHounds();
      toast(`Night ${state.day}: ${state.nightSpawned} gloomhounds hunt. Stay near fire.`);
    }

    // Bushes regrow.
    for (let i = 0; i < state.bushes.length; i += 1) {
      const bush = state.bushes[i];
      if (bush.berries === 0) {
        bush.regrow -= dt;
        if (bush.regrow <= 0) bush.berries = YIELD.berriesPerBush;
      }
    }

    if (!ambient) {
      // Movement.
      const length = Math.hypot(input.mx, input.my);
      player.moving = length > 0.01;
      if (player.moving) {
        const nx = input.mx / Math.max(length, 1);
        const ny = input.my / Math.max(length, 1);
        player.x += nx * PLAYER.speed * dt;
        player.y += ny * PLAYER.speed * dt;
        player.face = Math.atan2(input.aimY - player.y, input.aimX - player.x);
        player.walk += dt * 11;
      } else {
        player.face = Math.atan2(input.aimY - player.y, input.aimX - player.x);
      }
      collideSolids();
      if (input.attack && player.swing <= 0) events |= swing();
      if (input.gather) events |= gatherBush();
      if (input.eatBerry) events |= eatBerry();
      if (input.eatMeal) events |= eatMeal();
      if (input.craft) events |= craft(input.craft);
    } else {
      // The title screen's backdrop: drift the camera's focus slowly.
      player.walk += dt * 2;
    }

    events |= updateHounds(dt);

    // Particles and floating text age out.
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 60 * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.floats.length - 1; i >= 0; i -= 1) {
      const f = state.floats[i];
      f.left -= dt;
      f.y -= 34 * dt;
      if (f.left <= 0) state.floats.splice(i, 1);
    }
    for (let i = state.toasts.length - 1; i >= 0; i -= 1) {
      state.toasts[i].left -= dt;
      if (state.toasts[i].left <= 0) state.toasts.splice(i, 1);
    }

    // Campfire embers rise while it burns.
    for (let i = 0; i < state.fires.length; i += 1) {
      const fire = state.fires[i];
      if (random.next() < dt * 14) {
        state.particles.push({
          x: fire.x + random.range(-12, 12), y: fire.y - 6,
          vx: random.range(-8, 8), vy: random.range(-70, -40),
          life: random.range(0.5, 1.1), max: 1.1,
          colour: random.pick([PALETTE.ember, PALETTE.fireCore, PALETTE.fireOuter]),
          size: random.range(1.5, 3.5),
        });
      }
    }
    return events;
  }

  function reset() {
    const fresh = freshState();
    Object.keys(fresh).forEach((key) => { state[key] = fresh[key]; });
  }

  return {
    state,
    step,
    reset,
    craft,
    canAfford,
    nearest,
    isNight: () => isNight(state.dayTime),
    isDusk: () => isDusk(state.dayTime),
    darkness: () => darkness(state.dayTime),
    phaseName: () => phaseName(state.dayTime),
  };
}
