// Emberhollow — every tuning number and colour in one place.
// The world is a fixed 2600x1800 clearing; the renderer shows a 1280x720
// window of it through a camera that follows the player, so no rule below
// depends on the screen size.

export const VIEW = { width: 1280, height: 720 };

export const WORLD = { width: 2600, height: 1800 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day cycle, in seconds: dawn, day, dusk, then night. */
export const DAY_LENGTH = 90;
export const DAY_PHASE = { dayEnd: 52, duskEnd: 64 };
/** Survive this many nights; dawn of the next day is the win. */
export const NIGHTS_TO_WIN = 5;

export const PLAYER = {
  radius: 16,
  speed: 265,
  maxHp: 100,
  maxHunger: 100,
  /** Hunger lost per second while the sun is up; faster in the dark. */
  hungerDay: 0.42,
  hungerNight: 0.7,
  /** Health lost per second while starving. */
  starveDrain: 2.5,
  /** Health regained per second near a lit campfire. */
  fireWarmth: 3,
  /** Health regained per second while well fed (hunger above this). */
  fedHeal: 1.2,
  fedAbove: 70,
  invulnerable: 0.9,
  axeDamage: 34,
  axeRange: 66,
  axeCooldown: 0.45,
  spearDamage: 58,
  spearRange: 86,
  spearCooldown: 0.38,
  chopHitsTree: 3,
  chopHitsRock: 3,
};

export const BERRY_FOOD = 18;
export const MEAL_FOOD = 55;
export const MEAL_HEAL = 10;
export const MEAL_MAX = 5;

/** What a tree, a rock and a berry bush give when worked. */
export const YIELD = { woodPerTree: 3, stonePerRock: 3, berriesPerBush: 2 };
/** Seconds until a picked bush grows berries again. */
export const BUSH_REGROW = 40;

export const RECIPES = {
  campfire: { name: 'Campfire', cost: { wood: 5, stone: 3 }, hint: 'Light + warmth. Hounds keep their distance.' },
  torch: { name: 'Torch', cost: { wood: 2 }, hint: 'Carried light for the night.' },
  spear: { name: 'Spear', cost: { wood: 3, stone: 1 }, hint: 'Longer reach, harder hits.' },
  meal: { name: 'Trail Meal', cost: { berry: 3 }, hint: 'Cooked berries: fills hunger, mends a little.' },
};

export const FIRE = { lightRadius: 230, safeRadius: 125 };

/** Gloomhounds: the night's threat. Count and strength grow with the night. */
export const HOUND = {
  radius: 15,
  hp: 42,
  baseSpeed: 148,
  speedPerNight: 9,
  damage: 9,
  attackCooldown: 1.1,
  spawnPerNight: 2,
  spawnBase: 2,
  despawnAtDawn: true,
};

export const SCORE = { perDay: 100, perKill: 15, perGather: 2, perCraft: 10 };

/** Rain: a seeded schedule of showers, purely weather and mood. */
export const RAIN = { firstAt: 35, gapMin: 55, gapMax: 110, lengthMin: 14, lengthMax: 26 };

export const PALETTE = {
  grassA: '#4a7c3f',
  grassB: '#4d8142',
  grassC: '#477839',
  dirt: '#5f4c36',
  treeTrunk: '#5d4128',
  treeLeaf: '#2e5d2a',
  treeLeafLight: '#3a7a33',
  rock: '#8d8f96',
  rockDark: '#6e7076',
  berryBush: '#2f6b2c',
  berry: '#d84a6b',
  mushroom: '#c96a3b',
  playerCloak: '#c98a2e',
  playerHood: '#8a5a1d',
  playerSkin: '#e8b98a',
  hound: '#23202e',
  houndEye: '#ff5a3c',
  fireCore: '#ffb347',
  fireOuter: '#ff6b35',
  ember: '#ff9a3c',
  daySky: '#9fc7e8',
  duskSky: '#e8905a',
  nightSky: '#0a0e22',
  panel: 'rgba(18, 22, 32, 0.82)',
  panelBorder: '#3a4257',
  text: '#f2ead8',
  muted: '#b9b09a',
  hp: '#e5534b',
  hunger: '#f2a541',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'emberhollow.best';
