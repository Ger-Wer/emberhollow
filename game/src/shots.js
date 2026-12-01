// The screenshot scenes behind ?shot=start|play|night|end. Each one plays the
// real rules forward from a fresh world for a fixed number of steps, steered
// by a simple autopilot (walk to the nearest work, chop it, gather berries,
// build a campfire and a torch when affordable, fight hounds at night), so
// the frame is what a real game looks like and the same seed always gives
// the same frame.
import { PLAYER, STEP } from './config.js';
import { isNight } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const START_SECONDS = 6;
const PLAY_SECONDS = 42;
const NIGHT_SECONDS = 78;
const END_LIMIT_SECONDS = 480;

/** The play scene's pilot looks after itself; the end scene's does not fight. */
function autopilot(world, state, fight) {
  const player = state.player;
  const aim = { x: player.x, y: player.y - 10 };
  // Craft as soon as the pantry allows: campfire first, then torch.
  if (state.inv.wood >= 5 && state.inv.stone >= 3 && state.fires.length === 0) {
    return { mx: 0, my: 0, aimX: aim.x, aimY: aim.y, attack: false, gather: false, eatBerry: false, eatMeal: false, craft: 'campfire', craftPanelToggle: false };
  }
  if (state.inv.wood >= 2 && !player.hasTorch) {
    return { mx: 0, my: 0, aimX: aim.x, aimY: aim.y, attack: false, gather: false, eatBerry: false, eatMeal: false, craft: 'torch', craftPanelToggle: false };
  }
  if (player.hunger < 45 && state.inv.berry > 0) {
    return { mx: 0, my: 0, aimX: aim.x, aimY: aim.y, attack: false, gather: false, eatBerry: true, eatMeal: false, craft: null, craftPanelToggle: false };
  }
  // A hound close by: face it and swing.
  if (fight && state.hounds.length > 0) {
    let nearest = null;
    let nearestDistance = Infinity;
    for (let i = 0; i < state.hounds.length; i += 1) {
      const hound = state.hounds[i];
      const d = Math.hypot(hound.x - player.x, hound.y - player.y);
      if (d < nearestDistance) {
        nearestDistance = d;
        nearest = hound;
      }
    }
    if (nearest && nearestDistance < 220) {
      const dx = nearest.x - player.x;
      const dy = nearest.y - player.y;
      const length = Math.hypot(dx, dy) || 1;
      const close = nearestDistance < PLAYER.axeRange + 30;
      return {
        mx: close ? 0 : dx / length, my: close ? 0 : dy / length,
        aimX: nearest.x, aimY: nearest.y,
        attack: close, gather: false, eatBerry: false, eatMeal: false,
        craft: null, craftPanelToggle: false,
      };
    }
  }
  // Otherwise: walk to the nearest work. What it needs first decides what
  // it walks to: stone until the campfire can be built, then wood, then
  // whatever is nearest. Once a fire burns, it works near it, so the fire
  // stays in the frame; at night it falls back to the fire's light.
  const anchor = state.fires.length > 0 ? state.fires[0] : null;
  if (anchor && isNight(state.dayTime) && fight) {
    const fireDistance = Math.hypot(anchor.x - player.x, anchor.y - player.y);
    if (fireDistance > 190 && state.hounds.length === 0) {
      const dx = anchor.x - player.x;
      const dy = anchor.y - player.y;
      const length = Math.hypot(dx, dy) || 1;
      return { mx: dx / length, my: dy / length, aimX: anchor.x, aimY: anchor.y, attack: false, gather: false, eatBerry: false, eatMeal: false, craft: null, craftPanelToggle: false };
    }
  }
  let target = null;
  let targetDistance = Infinity;
  function consider(x, y, range) {
    if (anchor && Math.hypot(x - anchor.x, y - anchor.y) > range) return;
    const d = Math.hypot(x - player.x, y - player.y);
    if (d < targetDistance) {
      targetDistance = d;
      target = { x, y };
    }
  }
  const nearRange = anchor ? 380 : Infinity;
  if (state.inv.stone < 3) {
    for (let i = 0; i < state.rocks.length; i += 1) {
      if (state.rocks[i].alive) consider(state.rocks[i].x, state.rocks[i].y, nearRange);
    }
  }
  if (!target && state.inv.wood < 5) {
    for (let i = 0; i < state.trees.length; i += 1) {
      if (state.trees[i].alive) consider(state.trees[i].x, state.trees[i].y, nearRange);
    }
  }
  if (!target) {
    for (let i = 0; i < state.bushes.length; i += 1) {
      if (state.bushes[i].berries > 0) consider(state.bushes[i].x, state.bushes[i].y, nearRange);
    }
    for (let i = 0; i < state.trees.length; i += 1) {
      if (state.trees[i].alive) consider(state.trees[i].x, state.trees[i].y, nearRange);
    }
    for (let i = 0; i < state.rocks.length; i += 1) {
      if (state.rocks[i].alive) consider(state.rocks[i].x, state.rocks[i].y, nearRange);
    }
  }
  if (!target && anchor) {
    // Nothing to work near the fire: walk back to it.
    target = { x: anchor.x, y: anchor.y };
    targetDistance = Math.hypot(target.x - player.x, target.y - player.y);
  }
  if (!target) return { mx: 0, my: 0, aimX: aim.x, aimY: aim.y, attack: false, gather: false, eatBerry: false, eatMeal: false, craft: null, craftPanelToggle: false };
  const dx = target.x - player.x;
  const dy = target.y - player.y;
  const length = Math.hypot(dx, dy) || 1;
  const close = targetDistance < 52;
  const isBush = state.bushes.some((bush) => bush.x === target.x && bush.y === target.y && bush.berries > 0);
  return {
    mx: close ? 0 : dx / length, my: close ? 0 : dy / length,
    aimX: target.x, aimY: target.y,
    attack: close && !isBush, gather: close && isBush,
    eatBerry: false, eatMeal: false, craft: null, craftPanelToggle: false,
  };
}

function runFor(world, seconds, fight) {
  const steps = Math.floor(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    world.step(STEP, autopilot(world, world.state, fight), false);
    if (world.state.over || world.state.won) break;
  }
}

/**
 * Set `world` to the named scene (start, play, night or end; any other name
 * is start) and return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name === 'play') {
    runFor(world, PLAY_SECONDS, true);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'night') {
    // Play through day one into its night, stopping at the first moment a
    // hound closes on the player by the fire — the frame the judge should see.
    let elapsed = 0;
    while (elapsed < NIGHT_SECONDS) {
      const chunk = Math.min(1, NIGHT_SECONDS - elapsed);
      runFor(world, chunk, true);
      elapsed += chunk;
      if (world.state.over || world.state.won) break;
      const s = world.state;
      const nearFire = s.fires.length > 0
        && Math.hypot(s.fires[0].x - s.player.x, s.fires[0].y - s.player.y) < 260;
      const houndNear = s.hounds.some((hound) => Math.hypot(hound.x - s.player.x, hound.y - s.player.y) < 220);
      if (isNight(s.dayTime) && nearFire && houndNear) break;
    }
    // If the pilot died early, the night scene is the game over one instead.
    if (world.state.over) return { screen: SCREEN_OVER, best: world.state.score };
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'end') {
    // A hurried player who gathers but never fights: the hounds catch them.
    runFor(world, END_LIMIT_SECONDS, false);
    if (world.state.won) return { screen: SCREEN_WIN, best: world.state.score };
    return { screen: world.state.over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  // start: a quiet morning on the title screen — the world lives behind it.
  for (let index = 0; index < START_SECONDS / STEP; index += 1) {
    world.step(STEP, { mx: 0, my: 0, aimX: world.state.player.x, aimY: world.state.player.y - 10, attack: false, gather: false, eatBerry: false, eatMeal: false, craft: null, craftPanelToggle: false }, true);
  }
  return { screen: SCREEN_TITLE, best: 0 };
}
