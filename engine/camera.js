// BlueSea 2D · world camera (cell units; zoom = pixels per cell).
import { clamp, lerp } from './collision.js';

export class Camera {
  constructor({ viewW = 640, viewH = 360, zoom = 32, smoothing = 12, bounds = null } = {}) {
    this.viewW = viewW;
    this.viewH = viewH;
    this.zoom = zoom;
    this.smoothing = smoothing;
    this.x = 0;
    this.y = 0;
    this.prevX = 0;
    this.prevY = 0;
    this.targetX = 0;
    this.targetY = 0;
    this.bounds = bounds; // { width, height } in cells
    this.shakeStrength = 0;
    this.shakeDuration = 0;
    this.shakeTime = 0;
    this.shakeOffsetX = 0;
    this.shakeOffsetY = 0;
  }

  snapTo(x, y) {
    this.x = this.prevX = this.targetX = x;
    this.y = this.prevY = this.targetY = y;
    this.clampToBounds();
    this.x = this.prevX = this.targetX;
    this.y = this.prevY = this.targetY;
  }

  follow(x, y, dt) {
    this.prevX = this.x;
    this.prevY = this.y;
    this.targetX = x;
    this.targetY = y;
    const k = 1 - Math.exp(-this.smoothing * dt);
    this.x = lerp(this.x, x, k);
    this.y = lerp(this.y, y, k);
    this.clampToBounds();
  }

  clampToBounds() {
    if (!this.bounds) return;
    const halfW = this.viewW / (2 * this.zoom);
    const halfH = this.viewH / (2 * this.zoom);
    const { width, height } = this.bounds;
    if (width <= halfW * 2) this.x = width / 2;
    else this.x = clamp(this.x, halfW, width - halfW);
    if (height <= halfH * 2) this.y = height / 2;
    else this.y = clamp(this.y, halfH, height - halfH);
  }

  shake(strength = 0.12, duration = 0.18) {
    this.shakeStrength = Math.max(this.shakeStrength, strength);
    this.shakeDuration = Math.max(this.shakeDuration, duration);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  updateShake(dt) {
    if (this.shakeTime <= 0) {
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
      return;
    }
    this.shakeTime = Math.max(0, this.shakeTime - dt);
    const k = this.shakeDuration > 0 ? this.shakeTime / this.shakeDuration : 0;
    this.shakeOffsetX = (Math.random() - 0.5) * 2 * this.shakeStrength * k;
    this.shakeOffsetY = (Math.random() - 0.5) * 2 * this.shakeStrength * k;
  }

  /** Interpolated camera center for rendering. */
  renderCenter(alpha = 1) {
    return {
      x: lerp(this.prevX, this.x, alpha) + this.shakeOffsetX,
      y: lerp(this.prevY, this.y, alpha) + this.shakeOffsetY
    };
  }

  /** Apply world transform to a 2D context. */
  apply(ctx, alpha = 1) {
    const c = this.renderCenter(alpha);
    ctx.translate(this.viewW / 2 - c.x * this.zoom, this.viewH / 2 - c.y * this.zoom);
    ctx.scale(this.zoom, this.zoom);
  }

  visibleBounds(viewW = this.viewW, viewH = this.viewH, alpha = 1) {
    const c = this.renderCenter(alpha);
    const halfW = viewW / (2 * this.zoom);
    const halfH = viewH / (2 * this.zoom);
    return { x0: c.x - halfW, y0: c.y - halfH, x1: c.x + halfW, y1: c.y + halfH };
  }

  worldToScreen(wx, wy, alpha = 1) {
    const c = this.renderCenter(alpha);
    return {
      x: this.viewW / 2 + (wx - c.x) * this.zoom,
      y: this.viewH / 2 + (wy - c.y) * this.zoom
    };
  }

  screenToWorld(sx, sy, alpha = 1) {
    const c = this.renderCenter(alpha);
    return {
      x: (sx - this.viewW / 2) / this.zoom + c.x,
      y: (sy - this.viewH / 2) / this.zoom + c.y
    };
  }
}
