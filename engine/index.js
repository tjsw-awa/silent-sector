// BlueSea 2D — a dependency-free 2D game engine (fixed-step loop, scenes, input, touch, sprites,
// tile maps, collision, camera, canvas UI, procedural audio, particles, asset loading).
export { FixedLoop } from './loop.js';
export { SceneManager } from './scene.js';
export { AssetLoader } from './assets.js';
export * from './collision.js';
export { TileMap, parseAsciiEntities } from './tilemap.js';
export { Camera } from './camera.js';
export { SpriteSheet, Animator, createSpriteSheet } from './sprites.js';
export { CanvasUI } from './ui.js';
export { AudioManager } from './audio.js';
export { ParticleSystem } from './particles.js';
export { Input, TouchControls, DEFAULT_TOUCH_BUTTONS } from './input.js';

export const ENGINE_NAME = 'BlueSea 2D';
export const ENGINE_VERSION = '0.1.0';
