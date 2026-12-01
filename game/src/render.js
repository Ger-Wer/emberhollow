// Emberhollow's painter: the world, its creatures and its light, then the
// HUD in the same art, then the title, pause and ending screens. All drawing
// is canvas 2D from the state; nothing is loaded from anywhere.
import {
  DAY_LENGTH, FIRE, FONT, HOUND, PALETTE, PLAYER, RECIPES, VIEW, WORLD,
} from './config.js';
import { darkness, isDusk, isNight, phaseName } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

const TAU = Math.PI * 2;
const TILE = 130;

/** Clamp a value into [min, max]. */
function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/** Round a number to the nearest integer. */
function round(value) {
  return Math.round(value);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  const light = document.createElement('canvas');
  light.width = VIEW.width;
  light.height = VIEW.height;
  const lightCtx = light.getContext('2d');

  /** The camera: where the view's top-left corner sits in the world. */
  function cameraFor(player) {
    return {
      x: clamp(player.x - VIEW.width / 2, 0, WORLD.width - VIEW.width),
      y: clamp(player.y - VIEW.height / 2, 0, WORLD.height - VIEW.height),
      toWorld(sx, sy) {
        return { x: sx + this.x, y: sy + this.y };
      },
    };
  }

  function drawGround(state, camera) {
    const dark = darkness(state.dayTime);
    const x0 = Math.max(0, Math.floor(camera.x / TILE));
    const y0 = Math.max(0, Math.floor(camera.y / TILE));
    const x1 = Math.min(Math.ceil(WORLD.width / TILE), Math.ceil((camera.x + VIEW.width) / TILE));
    const y1 = Math.min(Math.ceil(WORLD.height / TILE), Math.ceil((camera.y + VIEW.height) / TILE));
    for (let ty = y0; ty < y1; ty += 1) {
      for (let tx = x0; tx < x1; tx += 1) {
        const shade = ((tx * 7 + ty * 13) % 3 + 3) % 3;
        ctx.fillStyle = shade === 0 ? PALETTE.grassA : shade === 1 ? PALETTE.grassB : PALETTE.grassC;
        ctx.fillRect(tx * TILE - camera.x, ty * TILE - camera.y, TILE + 1, TILE + 1);
      }
    }
    // A dirt clearing where the player woke up.
    ctx.fillStyle = PALETTE.dirt;
    ctx.beginPath();
    ctx.ellipse(WORLD.width / 2 - camera.x, WORLD.height / 2 - camera.y, 120, 85, 0, 0, TAU);
    ctx.fill();
    // Decor: tufts, flowers, mushrooms, pebbles.
    for (let i = 0; i < state.decor.length; i += 1) {
      const item = state.decor[i];
      const sx = item.x - camera.x;
      const sy = item.y - camera.y;
      if (sx < -20 || sx > VIEW.width + 20 || sy < -20 || sy > VIEW.height + 20) continue;
      if (item.kind === 'tuft') {
        ctx.strokeStyle = 'rgba(30, 80, 30, 0.8)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(sx - 5, sy);
        ctx.lineTo(sx - 7, sy - 9);
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx, sy - 11);
        ctx.moveTo(sx + 5, sy);
        ctx.lineTo(sx + 7, sy - 9);
        ctx.stroke();
      } else if (item.kind === 'flower') {
        ctx.fillStyle = item.seed > 0.5 ? '#e8e4f2' : '#f2c94c';
        ctx.beginPath();
        ctx.arc(sx, sy, 3.5, 0, TAU);
        ctx.fill();
      } else if (item.kind === 'mushroom') {
        ctx.fillStyle = PALETTE.mushroom;
        ctx.beginPath();
        ctx.arc(sx, sy - 3, 6, Math.PI, 0);
        ctx.fill();
        ctx.fillStyle = '#e8dcc8';
        ctx.fillRect(sx - 2, sy - 3, 4, 6);
      } else {
        ctx.fillStyle = '#7d7f78';
        ctx.beginPath();
        ctx.arc(sx, sy, 3, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawTree(tree, camera) {
    const sx = tree.x - camera.x;
    const sy = tree.y - camera.y;
    ctx.fillStyle = PALETTE.treeTrunk;
    ctx.fillRect(sx - 5, sy - 6, 10, 22);
    const leaf = tree.shade === 0 ? PALETTE.treeLeaf : tree.shade === 1 ? PALETTE.treeLeafLight : '#356b31';
    ctx.fillStyle = leaf;
    ctx.beginPath();
    ctx.moveTo(sx + tree.lean * 40, sy - 58);
    ctx.lineTo(sx - 26, sy - 8);
    ctx.lineTo(sx + 26, sy - 8);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(sx + tree.lean * 40, sy - 58);
    ctx.lineTo(sx - 12, sy - 14);
    ctx.lineTo(sx + 4, sy - 14);
    ctx.closePath();
    ctx.fill();
  }

  function drawRock(rock, camera) {
    const sx = rock.x - camera.x;
    const sy = rock.y - camera.y;
    ctx.fillStyle = rock.shade === 0 ? PALETTE.rock : PALETTE.rockDark;
    ctx.beginPath();
    ctx.moveTo(sx - 18, sy + 8);
    ctx.lineTo(sx - 12, sy - 12);
    ctx.lineTo(sx + 6, sy - 16);
    ctx.lineTo(sx + 18, sy + 2);
    ctx.lineTo(sx + 10, sy + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy - 12);
    ctx.lineTo(sx + 6, sy - 16);
    ctx.lineTo(sx + 2, sy - 4);
    ctx.lineTo(sx - 8, sy - 2);
    ctx.closePath();
    ctx.fill();
  }

  function drawBush(bush, camera, time) {
    const sx = bush.x - camera.x;
    const sy = bush.y - camera.y;
    ctx.fillStyle = PALETTE.berryBush;
    ctx.beginPath();
    ctx.arc(sx - 10, sy, 13, 0, TAU);
    ctx.arc(sx + 10, sy, 13, 0, TAU);
    ctx.arc(sx, sy - 9, 14, 0, TAU);
    ctx.fill();
    if (bush.berries > 0) {
      const sway = Math.sin(time * 2 + bush.x) * 1.5;
      ctx.fillStyle = PALETTE.berry;
      for (let i = 0; i < bush.berries; i += 1) {
        ctx.beginPath();
        ctx.arc(sx - 10 + i * 10 + sway, sy - 12 + (i % 2) * 6, 4, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawFire(fire, camera, time) {
    const sx = fire.x - camera.x;
    const sy = fire.y - camera.y;
    const flicker = Math.sin(time * 9 + fire.x) * 3 + Math.sin(time * 13) * 2;
    ctx.fillStyle = '#4a3a28';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 8, 26, 9, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.fireOuter;
    ctx.beginPath();
    ctx.moveTo(sx - 13, sy + 6);
    ctx.quadraticCurveTo(sx - 8, sy - 22 - flicker, sx, sy - 34 - flicker);
    ctx.quadraticCurveTo(sx + 8, sy - 22 - flicker, sx + 13, sy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.fireCore;
    ctx.beginPath();
    ctx.moveTo(sx - 7, sy + 6);
    ctx.quadraticCurveTo(sx - 4, sy - 14 - flicker, sx, sy - 22 - flicker);
    ctx.quadraticCurveTo(sx + 4, sy - 14 - flicker, sx + 7, sy + 6);
    ctx.closePath();
    ctx.fill();
    // Logs.
    ctx.strokeStyle = '#3a2a18';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(sx - 16, sy + 4);
    ctx.lineTo(sx + 16, sy + 8);
    ctx.moveTo(sx - 16, sy + 8);
    ctx.lineTo(sx + 16, sy + 4);
    ctx.stroke();
  }

  function drawHound(hound, camera, time) {
    const sx = hound.x - camera.x;
    const sy = hound.y - camera.y;
    const bob = Math.sin(time * 10 + hound.phase) * 2;
    ctx.fillStyle = PALETTE.hound;
    ctx.beginPath();
    ctx.ellipse(sx, sy + bob, 20, 12, 0, 0, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(sx + 16, sy - 6 + bob, 9, 0, TAU);
    ctx.fill();
    // Ears.
    ctx.beginPath();
    ctx.moveTo(sx + 10, sy - 12 + bob);
    ctx.lineTo(sx + 12, sy - 22 + bob);
    ctx.lineTo(sx + 17, sy - 12 + bob);
    ctx.closePath();
    ctx.fill();
    // Tail.
    ctx.strokeStyle = PALETTE.hound;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(sx - 18, sy + bob);
    ctx.quadraticCurveTo(sx - 30, sy - 8 + bob, sx - 26, sy - 16 + bob);
    ctx.stroke();
    // Glowing eyes.
    ctx.fillStyle = PALETTE.houndEye;
    ctx.beginPath();
    ctx.arc(sx + 18, sy - 8 + bob, 2.4, 0, TAU);
    ctx.arc(sx + 21, sy - 4 + bob, 2.4, 0, TAU);
    ctx.fill();
    // Health bar when hurt.
    if (hound.hp < HOUND.hp + 32) {
      const width = 36;
      const ratio = clamp(hound.hp / (HOUND.hp + 32), 0, 1);
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(sx - width / 2, sy - 30 + bob, width, 5);
      ctx.fillStyle = PALETTE.hp;
      ctx.fillRect(sx - width / 2, sy - 30 + bob, width * ratio, 5);
    }
  }

  function drawPlayer(player, camera, time) {
    const sx = player.x - camera.x;
    const sy = player.y - camera.y;
    const step = player.moving ? Math.sin(player.walk) * 3 : 0;
    const blink = player.invuln > 0 && Math.floor(time * 12) % 2 === 0;
    if (blink) ctx.globalAlpha = 0.45;
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + 16, 16, 6, 0, 0, TAU);
    ctx.fill();
    // Cloak.
    ctx.fillStyle = PALETTE.playerCloak;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 20);
    ctx.lineTo(sx - 14, sy + 14 + step);
    ctx.lineTo(sx + 14, sy + 14 - step);
    ctx.closePath();
    ctx.fill();
    // Hood and face.
    ctx.fillStyle = PALETTE.playerHood;
    ctx.beginPath();
    ctx.arc(sx, sy - 16, 11, 0, TAU);
    ctx.fill();
    ctx.fillStyle = PALETTE.playerSkin;
    ctx.beginPath();
    ctx.arc(sx + Math.cos(player.face) * 3, sy - 15 + Math.sin(player.face) * 2, 6.5, 0, TAU);
    ctx.fill();
    // The tool in hand: axe, or spear once crafted.
    const toolAngle = player.swing > 0
      ? player.swingAngle + (1 - player.swing / (player.hasSpear ? PLAYER.spearCooldown : PLAYER.axeCooldown)) * 1.9 - 0.9
      : player.face - 0.5;
    const toolLength = player.hasSpear ? 44 : 30;
    const handX = sx + Math.cos(toolAngle) * 14;
    const handY = sy + Math.sin(toolAngle) * 14 - 4;
    ctx.strokeStyle = '#6b4a26';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(handX + Math.cos(toolAngle) * toolLength, handY + Math.sin(toolAngle) * toolLength);
    ctx.stroke();
    if (player.hasSpear) {
      ctx.fillStyle = '#cfd3da';
      ctx.beginPath();
      ctx.moveTo(handX + Math.cos(toolAngle) * (toolLength + 12), handY + Math.sin(toolAngle) * (toolLength + 12));
      ctx.lineTo(handX + Math.cos(toolAngle + 2.6) * 7, handY + Math.sin(toolAngle + 2.6) * 7);
      ctx.lineTo(handX + Math.cos(toolAngle - 2.6) * 7, handY + Math.sin(toolAngle - 2.6) * 7);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = '#b9bcc4';
      ctx.beginPath();
      ctx.arc(handX + Math.cos(toolAngle) * (toolLength + 4), handY + Math.sin(toolAngle) * (toolLength + 4), 7, 0, TAU);
      ctx.fill();
    }
    // Torch flame when lit.
    if (player.hasTorch) {
      const flameX = sx - Math.cos(player.face) * 12;
      const flameY = sy - 22;
      ctx.fillStyle = PALETTE.fireCore;
      ctx.beginPath();
      ctx.arc(flameX, flameY + Math.sin(time * 11) * 1.5, 5, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawParticles(state, camera) {
    for (let i = 0; i < state.particles.length; i += 1) {
      const p = state.particles[i];
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.colour;
      ctx.beginPath();
      ctx.arc(p.x - camera.x, p.y - camera.y, p.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function drawFloats(state, camera) {
    ctx.textAlign = 'center';
    ctx.font = `bold 15px ${FONT}`;
    for (let i = 0; i < state.floats.length; i += 1) {
      const f = state.floats[i];
      ctx.globalAlpha = clamp(f.left, 0, 1);
      ctx.fillStyle = f.colour;
      ctx.fillText(f.text, f.x - camera.x, f.y - camera.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }

  /** Night darkness with holes of light around the player, torch and fires. */
  function drawLighting(state, camera) {
    const dark = darkness(state.dayTime);
    if (dark <= 0.02) return;
    lightCtx.clearRect(0, 0, VIEW.width, VIEW.height);
    lightCtx.globalCompositeOperation = 'source-over';
    const nightColour = isNight(state.dayTime) ? 'rgba(6, 8, 26, 0.88)' : `rgba(20, 16, 48, ${dark.toFixed(2)})`;
    lightCtx.fillStyle = nightColour;
    lightCtx.fillRect(0, 0, VIEW.width, VIEW.height);
    lightCtx.globalCompositeOperation = 'destination-out';
    function hole(x, y, radius) {
      const gradient = lightCtx.createRadialGradient(x, y, radius * 0.15, x, y, radius);
      gradient.addColorStop(0, 'rgba(0,0,0,1)');
      gradient.addColorStop(0.7, 'rgba(0,0,0,0.85)');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      lightCtx.fillStyle = gradient;
      lightCtx.beginPath();
      lightCtx.arc(x, y, radius, 0, TAU);
      lightCtx.fill();
    }
    const player = state.player;
    hole(player.x - camera.x, player.y - camera.y, player.hasTorch ? 190 : 120);
    for (let i = 0; i < state.fires.length; i += 1) {
      hole(state.fires[i].x - camera.x, state.fires[i].y - camera.y, FIRE.lightRadius);
    }
    ctx.drawImage(light, 0, 0);
  }

  function drawRain(state, camera) {
    if (!state.rain.active) return;
    ctx.strokeStyle = 'rgba(180, 200, 230, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 70; i += 1) {
      const seed = i * 97.13;
      const x = ((seed * 1.7 + state.time * 260) % (VIEW.width + 40)) - 20;
      const y = ((seed * 2.3 + state.time * 520) % (VIEW.height + 40)) - 20;
      ctx.moveTo(x, y);
      ctx.lineTo(x - 5, y + 16);
    }
    ctx.stroke();
  }

  /** A labelled bar: health, hunger. */
  function drawBar(x, y, width, height, ratio, colour, label, valueText) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(x - 2, y - 2, width + 4, height + 4);
    ctx.fillStyle = '#2a2f3a';
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = colour;
    ctx.fillRect(x, y, width * clamp(ratio, 0, 1), height);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(label, x, y - 6);
    ctx.textAlign = 'right';
    ctx.fillText(valueText, x + width, y - 6);
    ctx.textAlign = 'left';
  }

  function drawHud(state, screen, craftOpen, mouse) {
    const player = state.player;
    // Top-left panel: health, hunger, day.
    ctx.fillStyle = PALETTE.panel;
    ctx.strokeStyle = PALETTE.panelBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.roundRect(14, 14, 300, 110, 10);
    ctx.fill();
    ctx.stroke();
    drawBar(28, 58, 220, 13, player.hp / PLAYER.maxHp, PALETTE.hp, '❤ Health', `${round(player.hp)}`);
    drawBar(28, 92, 220, 13, player.hunger / PLAYER.maxHunger, PALETTE.hunger, '🍖 Hunger', `${round(player.hunger)}`);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 15px ${FONT}`;
    const phase = phaseName(state.dayTime);
    ctx.fillText(`Day ${state.day} · ${phase}`, 28, 30);
    // Day dial: a sun or moon travelling an arc.
    const arcX = 282;
    const arcY = 34;
    ctx.strokeStyle = PALETTE.muted;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(arcX, arcY, 14, Math.PI, 0);
    ctx.stroke();
    const dialAngle = Math.PI + (state.dayTime / DAY_LENGTH) * Math.PI;
    const dialX = arcX + Math.cos(dialAngle) * 14;
    const dialY = arcY + Math.sin(dialAngle) * 14;
    ctx.fillStyle = isNight(state.dayTime) ? '#e8e4f2' : PALETTE.gold;
    ctx.beginPath();
    ctx.arc(dialX, dialY, 6, 0, TAU);
    ctx.fill();

    // Top-right: score and the night count.
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(VIEW.width - 294, 14, 280, 64, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `bold 20px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`★ ${state.score}`, VIEW.width - 28, 42);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `13px ${FONT}`;
    ctx.fillText(`Night ${state.day - 1}/5 · Hounds ${state.kills}`, VIEW.width - 28, 63);
    ctx.textAlign = 'left';

    // Bottom-left: the inventory.
    const inv = state.inv;
    const items = [
      { icon: '🪵', label: 'Wood', value: inv.wood },
      { icon: '🪨', label: 'Stone', value: inv.stone },
      { icon: '🫐', label: 'Berries', value: inv.berry },
      { icon: '🔥', label: 'Embers', value: inv.ember },
      { icon: '🍲', label: 'Meals', value: player.meals },
    ];
    let ix = 14;
    ctx.font = `bold 15px ${FONT}`;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      const text = `${item.icon} ${item.value}`;
      const width = ctx.measureText(text).width + 18;
      ctx.fillStyle = PALETTE.panel;
      ctx.beginPath();
      ctx.roundRect(ix, VIEW.height - 46, width, 32, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(text, ix + 9, VIEW.height - 24);
      ix += width + 8;
    }

    // Bottom-right: crafting. Closed, it is one button; open, the recipes.
    const panelX = VIEW.width - 300;
    if (!craftOpen) {
      ctx.fillStyle = PALETTE.panel;
      ctx.beginPath();
      ctx.roundRect(panelX, VIEW.height - 46, 286, 32, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText('⚒ Craft  [C]  ·  1-4 to build', panelX + 12, VIEW.height - 24);
    } else {
      const rows = Object.keys(RECIPES).length;
      const panelHeight = 40 + rows * 44;
      const panelY = VIEW.height - 14 - panelHeight;
      ctx.fillStyle = PALETTE.panel;
      ctx.beginPath();
      ctx.roundRect(panelX, panelY, 286, panelHeight, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = PALETTE.text;
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText('⚒ Craft  [C to close]', panelX + 12, panelY + 24);
      const keys = Object.keys(RECIPES);
      for (let i = 0; i < keys.length; i += 1) {
        const id = keys[i];
        const recipe = RECIPES[id];
        const affordable = Object.keys(recipe.cost).every((key) => inv[key] >= recipe.cost[key]);
        const owned = id === 'torch' && player.hasTorch ? ' — owned' : id === 'spear' && player.hasSpear ? ' — owned' : '';
        const rowY = panelY + 36 + i * 44;
        const hovered = mouse && mouse.x >= panelX + 8 && mouse.x <= panelX + 278 && mouse.y >= rowY && mouse.y <= rowY + 38;
        ctx.fillStyle = hovered ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.03)';
        ctx.beginPath();
        ctx.roundRect(panelX + 8, rowY, 270, 38, 6);
        ctx.fill();
        const costText = Object.keys(recipe.cost).map((key) => `${recipe.cost[key]} ${key}`).join(' + ');
        ctx.fillStyle = affordable && !owned ? PALETTE.text : PALETTE.muted;
        ctx.font = `bold 14px ${FONT}`;
        ctx.fillText(`[${i + 1}] ${recipe.name}${owned}`, panelX + 16, rowY + 16);
        ctx.font = `12px ${FONT}`;
        ctx.fillText(`${costText}  —  ${recipe.hint}`, panelX + 16, rowY + 32);
      }
    }

    // Toasts, centre-top.
    ctx.textAlign = 'center';
    ctx.font = `15px ${FONT}`;
    for (let i = 0; i < state.toasts.length; i += 1) {
      const toast = state.toasts[i];
      ctx.globalAlpha = clamp(toast.left, 0, 1);
      const width = ctx.measureText(toast.text).width + 28;
      ctx.fillStyle = PALETTE.panel;
      ctx.beginPath();
      ctx.roundRect(VIEW.width / 2 - width / 2, 122 + i * 34, width, 26, 8);
      ctx.fill();
      ctx.fillStyle = PALETTE.text;
      ctx.fillText(toast.text, VIEW.width / 2, 122 + i * 34 + 18);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';

    // A hint line while the player is new.
    if (screen === SCREEN_PLAY && state.day === 1 && state.dayTime < 20 && state.gathered === 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.text;
      ctx.font = `16px ${FONT}`;
      ctx.fillText('WASD to walk · Click to chop and fight · E to gather berries · C to craft', VIEW.width / 2, VIEW.height - 60);
      ctx.textAlign = 'left';
    }
  }

  function drawOverlay(title, lines, accent) {
    ctx.fillStyle = 'rgba(8, 10, 18, 0.62)';
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    ctx.textAlign = 'center';
    ctx.fillStyle = accent ?? PALETTE.gold;
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText(title, VIEW.width / 2, 250);
    ctx.fillStyle = PALETTE.text;
    ctx.font = `19px ${FONT}`;
    for (let i = 0; i < lines.length; i += 1) {
      ctx.fillText(lines[i], VIEW.width / 2, 300 + i * 30);
    }
    ctx.textAlign = 'left';
  }

  function drawTitle(state, best) {
    drawOverlay('EMBERHOLLOW', [
      'Survive five nights in the hollow.',
      'Gather wood and stone, eat berries, build a campfire —',
      'and when the dark comes, keep the gloomhounds out of its light.',
      '',
      'WASD / arrows — walk      Click — chop & fight      E — gather',
      'F — eat a berry      Q — eat a meal      C — craft      P — pause',
      '',
      'Press SPACE or click to begin',
    ], PALETTE.gold);
    if (best > 0) {
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.muted;
      ctx.font = `16px ${FONT}`;
      ctx.fillText(`Best score: ${best}`, VIEW.width / 2, 560);
      ctx.textAlign = 'left';
    }
  }

  function drawPaused(state) {
    drawOverlay('Paused', [
      'The hollow waits.',
      '',
      'P or Escape — keep playing      Space — resume',
    ], PALETTE.text);
  }

  function drawOver(state, best) {
    drawOverlay('The hollow keeps you', [
      state.cause,
      '',
      `Days lived: ${state.day}    ·    Score: ${state.score}    ·    Best: ${Math.max(best, state.score)}`,
      `Wood ${state.inv.wood} · Stone ${state.inv.stone} · Berries ${state.inv.berry} · Hounds down ${state.kills}`,
      '',
      'Press SPACE or click to try again',
    ], PALETTE.hp);
  }

  function drawWin(state, best) {
    drawOverlay('Dawn breaks — you lived', [
      state.cause,
      '',
      `Five nights survived    ·    Score: ${state.score}    ·    Best: ${Math.max(best, state.score)}`,
      `Hounds down: ${state.kills}    ·    Gathered: ${state.gathered}    ·    Built: ${state.crafted}`,
      '',
      'Press SPACE or click to play again',
    ], PALETTE.gold);
  }

  /** Paint one frame: world, light, weather, HUD, then the screen overlay. */
  function draw(state, screen, best, craftOpen, mouse) {
    const camera = cameraFor(state.player);
    ctx.clearRect(0, 0, VIEW.width, VIEW.height);
    drawGround(state, camera);
    // Depth order: everything that stands on the ground, by its y.
    const standing = [];
    for (let i = 0; i < state.trees.length; i += 1) {
      if (state.trees[i].alive) standing.push({ y: state.trees[i].y, draw: () => drawTree(state.trees[i], camera) });
    }
    for (let i = 0; i < state.rocks.length; i += 1) {
      if (state.rocks[i].alive) standing.push({ y: state.rocks[i].y, draw: () => drawRock(state.rocks[i], camera) });
    }
    for (let i = 0; i < state.bushes.length; i += 1) {
      standing.push({ y: state.bushes[i].y, draw: () => drawBush(state.bushes[i], camera, state.time) });
    }
    for (let i = 0; i < state.fires.length; i += 1) {
      standing.push({ y: state.fires[i].y, draw: () => drawFire(state.fires[i], camera, state.time) });
    }
    for (let i = 0; i < state.hounds.length; i += 1) {
      standing.push({ y: state.hounds[i].y, draw: () => drawHound(state.hounds[i], camera, state.time) });
    }
    standing.push({ y: state.player.y, draw: () => drawPlayer(state.player, camera, state.time) });
    standing.sort((a, b) => a.y - b.y);
    for (let i = 0; i < standing.length; i += 1) standing[i].draw();
    drawParticles(state, camera);
    drawFloats(state, camera);
    drawLighting(state, camera);
    drawRain(state, camera);
    if (screen !== SCREEN_TITLE) drawHud(state, screen, craftOpen, mouse);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused(state);
    else if (screen === SCREEN_OVER) drawOver(state, best);
    else if (screen === SCREEN_WIN) drawWin(state, best);
    return camera;
  }

  return { draw, cameraFor };
}
