// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between five screens: title,
// play, paused, game over and victory.
//
// ?seed=N fixes the world. ?shot=start|play|night|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import {
  createWorld, EVENT_CHOP, EVENT_CRAFT, EVENT_DAWN, EVENT_DUSK,
  EVENT_EAT, EVENT_HIT, EVENT_OVER, EVENT_PICKUP, EVENT_WIN,
} from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, CRAFT_ORDER, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, false, null);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let craftOpen = false;
  let accumulator = 0;
  let last = performance.now();
  let camera = renderer.cameraFor(world.state.player);

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  /** The craft panel's rows, in canvas coordinates, for click-to-craft. */
  function craftRowAt(x, y) {
    if (!craftOpen) return null;
    const panelX = 1280 - 300;
    const rows = CRAFT_ORDER.length;
    const panelHeight = 40 + rows * 44;
    const panelY = 720 - 14 - panelHeight;
    if (x < panelX + 8 || x > panelX + 278) return null;
    for (let i = 0; i < rows; i += 1) {
      const rowY = panelY + 36 + i * 44;
      if (y >= rowY && y <= rowY + 38) return CRAFT_ORDER[i];
    }
    return null;
  }

  /** The collapsed craft button, in canvas coordinates. */
  function craftButtonAt(x, y) {
    if (craftOpen) return false;
    return x >= 1280 - 300 && x <= 1280 - 14 && y >= 720 - 46 && y <= 720 - 14;
  }

  const input = createInput(canvas, (x, y) => {
    if (screen !== SCREEN_PLAY) return;
    const row = craftRowAt(x, y);
    if (row) {
      inputCraft = row;
      return;
    }
    if (craftButtonAt(x, y)) craftOpen = true;
  });
  let inputCraft = null;

  function startGame() {
    world.reset();
    accumulator = 0;
    craftOpen = false;
    screen = SCREEN_PLAY;
    announce('Playing. Gather wood and stone, eat berries, build a campfire before night.');
  }

  function endGame(won) {
    screen = won ? SCREEN_WIN : SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(won
      ? `You survived. Score ${world.state.score}. Best ${best}.`
      : `Game over. ${world.state.cause} Score ${world.state.score}. Best ${best}.`);
  }

  function playEventSounds(events) {
    if (events & EVENT_CHOP) audio.chop();
    if (events & EVENT_PICKUP) audio.pickup();
    if (events & EVENT_EAT) audio.eat();
    if (events & EVENT_CRAFT) audio.craft();
    if (events & EVENT_HIT) audio.hurt();
    if (events & EVENT_DUSK) audio.dusk();
    if (events & EVENT_DAWN) audio.dawn();
    if (events & EVENT_WIN) audio.win();
    if (events & EVENT_OVER) audio.over();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN)) {
      audio.unlock();
      startGame();
    } else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { mx: 0, my: 0, aimX: world.state.player.x, aimY: world.state.player.y - 10, attack: false, gather: false, eatBerry: false, eatMeal: false, craft: null, craftPanelToggle: false }, true);
      return;
    }
    const intent = input.read(camera);
    if (intent.craftPanelToggle) craftOpen = !craftOpen;
    if (inputCraft) {
      intent.craft = inputCraft;
      inputCraft = null;
    }
    const events = world.step(STEP, intent, false);
    playEventSounds(events);
    if (events & EVENT_WIN) endGame(true);
    else if (events & EVENT_OVER) endGame(false);
    else if (events & EVENT_HIT) {
      announce(world.state.player.hp <= 25 ? 'Hurt badly — get to a fire or eat.' : 'A hound bit you.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    camera = renderer.draw(world.state, screen, best, craftOpen, input.mousePosition());
  }

  // Leaving the tab pauses a running game rather than letting hounds hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberhollow. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
