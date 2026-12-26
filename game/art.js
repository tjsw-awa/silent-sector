// 缄默地带 | Silent Sector — pixel-art sprites (external PNG overrides with procedural fallback).
import { createSpriteSheet, Animator } from '../engine/index.js';
import { getArtBank } from './artAssets.js';

const cache = new Map();
const CONTAINER_KEYS = {
  crate: 'prop_crate',
  cabinet: 'prop_cabinet',
  locker: 'prop_locker',
  safe: 'prop_safe',
  corpse: 'prop_corpse'
};
const CHARACTER_KEYS = {
  player: 'char_player_walk',
  enemy: 'char_enemy_walk',
  elite: 'char_elite_walk'
};

function makeCharacterSheet(palette) {
  return createSpriteSheet(16, 16, 4, 1, (ctx, i) => {
    const stride = [0, 2, 0, -2][i];
    const { body, dark, accent, legs, head } = palette;
    // legs (two dark blocks, alternate step)
    ctx.fillStyle = legs;
    ctx.fillRect(3 + stride, 5, 4, 2);
    ctx.fillRect(3 - stride, 9, 4, 2);
    // backpack
    ctx.fillStyle = dark;
    ctx.fillRect(2, 5, 3, 6);
    ctx.fillRect(3, 6, 1, 4);
    ctx.fillStyle = accent;
    ctx.fillRect(3, 7, 1, 2);
    // torso
    ctx.fillStyle = dark;
    ctx.fillRect(5, 4, 6, 8);
    ctx.fillStyle = body;
    ctx.fillRect(6, 5, 4, 6);
    // arm / shoulder
    ctx.fillStyle = accent;
    ctx.fillRect(7, 4, 2, 1);
    // head (top-down, facing right)
    ctx.fillStyle = dark;
    ctx.fillRect(8, 6, 4, 4);
    ctx.fillStyle = head;
    ctx.fillRect(9, 7, 2, 2);
    // gun pointing right
    ctx.fillStyle = '#222722';
    ctx.fillRect(10, 7, 6, 2);
    ctx.fillRect(12, 8, 2, 1);
    ctx.fillStyle = '#c8c9b8';
    ctx.fillRect(14, 7, 1, 1);
    // outline highlights
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(6, 5, 4, 1);
  });
}

export function getCharacterStyle(kind) {
  if (kind === 'player') return { body: '#567d4d', dark: '#2f4a32', accent: '#e2d36a', legs: '#39483a', head: '#d7b083' };
  if (kind === 'elite') return { body: '#6f4294', dark: '#3b2250', accent: '#f0c54f', legs: '#30233c', head: '#d7b083' };
  return { body: '#9a4030', dark: '#5c241b', accent: '#e5a35c', legs: '#3d2622', head: '#d7b083' };
}

export function getCharacterSheet(kind) {
  const bank = getArtBank();
  const external = bank && bank.sheet(CHARACTER_KEYS[kind] || CHARACTER_KEYS.enemy);
  if (external) return external;
  if (!cache.has(kind)) cache.set(kind, makeCharacterSheet(getCharacterStyle(kind)));
  return cache.get(kind);
}

export function makeAnimator(kind) {
  const a = new Animator([0, 1, 2, 3], { fps: 10, loop: true });
  a.playing = false;
  return a;
}

/** Draw a pixel container/corpse at cell coordinates (world-unit context). */
export function drawContainer(ctx, c, { time = 0, near = false } = {}) {
  const x = c.x;
  const y = c.y;
  const dim = c.searched ? 0.62 : 1;
  ctx.save();
  ctx.globalAlpha = dim;
  // shadow
  ctx.fillStyle = 'rgba(10,14,10,0.35)';
  ctx.fillRect(x - 0.42, y + 0.24, 0.84, 0.22);

  const bank = getArtBank();
  const externalKey = CONTAINER_KEYS[c.kind];
  const externalImg = externalKey && bank ? bank.ready(externalKey) : null;
  if (externalImg) {
    const frame = c.searched ? 1 : 0;
    const size = 1.0;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(externalImg, frame * 64, 0, 64, 64, x - size / 2, y - size / 2, size, size);
    if (c.kind === 'corpse' && c.dynamic && !c.searched) {
      ctx.fillStyle = '#e2d36a';
      ctx.fillRect(x + 0.06, y - 0.2, 0.1, 0.1);
    }
  } else if (c.kind === 'corpse') {
    ctx.fillStyle = c.dynamic ? '#6a3a30' : '#5c5145';
    ctx.fillRect(x - 0.32, y - 0.22, 0.64, 0.44);
    ctx.fillStyle = '#3b2d27';
    ctx.fillRect(x - 0.42, y - 0.1, 0.14, 0.22);
    ctx.fillRect(x + 0.28, y - 0.06, 0.14, 0.18);
    ctx.fillStyle = '#b55b4f';
    ctx.fillRect(x - 0.12, y - 0.06, 0.2, 0.12);
    if (c.dynamic) {
      ctx.fillStyle = '#e2d36a';
      ctx.fillRect(x + 0.06, y - 0.2, 0.1, 0.1);
    }
  } else {
    let base = '#7c6038';
    let top = '#9c7d4b';
    let accent = '#d6b25e';
    if (c.kind === 'cabinet') { base = '#5a6b62'; top = '#768a7d'; accent = '#b7c8b5'; }
    if (c.kind === 'locker') { base = '#4e5b48'; top = '#6e7f64'; accent = '#c7d973'; }
    if (c.kind === 'safe') { base = '#4a4a4f'; top = '#6a6a72'; accent = '#e8c44d'; }
    ctx.fillStyle = '#2f2d25';
    ctx.fillRect(x - 0.42, y - 0.38, 0.84, 0.8);
    ctx.fillStyle = base;
    ctx.fillRect(x - 0.36, y - 0.32, 0.72, 0.68);
    ctx.fillStyle = top;
    ctx.fillRect(x - 0.36, y - 0.32, 0.72, 0.14);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(x - 0.36, y + 0.2, 0.72, 0.10);
    // lock / latch
    ctx.fillStyle = accent;
    const pulse = !c.searched && Math.sin(time * 3 + c.id) > 0.55 ? 1 : 0.75;
    ctx.globalAlpha = dim * pulse;
    ctx.fillRect(x - 0.06, y - 0.06, 0.12, 0.16);
    ctx.globalAlpha = dim;
    if (c.kind === 'locker') {
      ctx.fillStyle = '#2c352b';
      ctx.fillRect(x - 0.22, y - 0.12, 0.44, 0.06);
      ctx.fillRect(x - 0.22, y + 0.02, 0.44, 0.06);
    }
    if (c.kind === 'safe') {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 0.045;
      ctx.strokeRect(x - 0.2, y - 0.12, 0.4, 0.38);
    }
  }
  if (near) {
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#eef5df';
    ctx.lineWidth = 0.055;
    ctx.strokeRect(x - 0.5, y - 0.48, 1.0, 0.98);
  }
  ctx.restore();
}
