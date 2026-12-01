// Keyboard and mouse: WASD or arrows to walk, mouse to aim, click to swing
// the axe, E to gather, F to eat a berry, Q to eat a trail meal, C to open
// the crafting panel, 1-4 to craft, P or Escape to pause. The loop reads one
// fresh intent object per frame through `read`.
import { RECIPES } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

/** The craft recipes in HUD order, so keys 1-4 match the panel. */
export const CRAFT_ORDER = ['campfire', 'torch', 'spear', 'meal'];

export function createInput(canvas, onCraftClick) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, down: false, clicked: false };
  let actions = 0;
  let gatherPressed = false;
  let eatBerryPressed = false;
  let eatMealPressed = false;
  let craftPressed = null;
  let craftPanelToggle = false;

  function keyName(event) {
    return event.key.length === 1 ? event.key.toLowerCase() : event.key;
  }

  function onKeyDown(event) {
    const key = keyName(event);
    if ([' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) event.preventDefault();
    if (event.repeat) return;
    keys.add(key);
    if (key === ' ' || key === 'Enter') actions |= ACTION_CONFIRM;
    if (key === 'p' || key === 'Escape') actions |= ACTION_PAUSE;
    if (key === 'e') gatherPressed = true;
    if (key === 'f') eatBerryPressed = true;
    if (key === 'q') eatMealPressed = true;
    if (key === 'c') craftPanelToggle = true;
    const recipeIndex = ['1', '2', '3', '4'].indexOf(key);
    if (recipeIndex !== -1) craftPressed = CRAFT_ORDER[recipeIndex];
  }

  function onKeyUp(event) {
    keys.delete(keyName(event));
  }

  function updateMouse(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  }

  function onMouseDown(event) {
    updateMouse(event);
    mouse.down = true;
    mouse.clicked = true;
    if (onCraftClick) onCraftClick(mouse.x, mouse.y);
  }

  function onMouseUp(event) {
    updateMouse(event);
    mouse.down = false;
  }

  function onMouseMove(event) {
    updateMouse(event);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mouseup', onMouseUp);
  canvas.addEventListener('mousemove', onMouseMove);

  /** Movement from the held keys, normalised. */
  function direction() {
    let x = 0;
    let y = 0;
    if (keys.has('a') || keys.has('ArrowLeft')) x -= 1;
    if (keys.has('d') || keys.has('ArrowRight')) x += 1;
    if (keys.has('w') || keys.has('ArrowUp')) y -= 1;
    if (keys.has('s') || keys.has('ArrowDown')) y += 1;
    return { x, y };
  }

  /**
   * The player's intent this frame, in world coordinates: `camera` maps the
   * mouse position onto the world. One-shot presses are consumed here.
   */
  function read(camera) {
    const move = direction();
    const aim = camera.toWorld(mouse.x, mouse.y);
    const intent = {
      mx: move.x,
      my: move.y,
      aimX: aim.x,
      aimY: aim.y,
      attack: mouse.clicked || mouse.down,
      gather: gatherPressed,
      eatBerry: eatBerryPressed,
      eatMeal: eatMealPressed,
      craft: craftPressed,
      craftPanelToggle,
    };
    mouse.clicked = false;
    gatherPressed = false;
    eatBerryPressed = false;
    eatMealPressed = false;
    craftPressed = null;
    craftPanelToggle = false;
    return intent;
  }

  /** Actions since the last read (confirm, pause), consumed on read. */
  function takeActions() {
    const taken = actions;
    actions = 0;
    return taken;
  }

  /** Where the mouse is on the canvas, for hover highlights. */
  function mousePosition() {
    return { x: mouse.x, y: mouse.y };
  }

  return { read, takeActions, mousePosition, keys };
}
