// BlueSea 2D · sprite sheets + frame animator (pixel art, nearest-neighbour, rotation support).
export class SpriteSheet {
  constructor(image, frameW, frameH, { cols = null, rows = null } = {}) {
    this.image = image;
    this.frameW = frameW;
    this.frameH = frameH;
    this.cols = cols ?? Math.floor(image.width / frameW);
    this.rows = rows ?? Math.floor(image.height / frameH);
    this.frameCount = this.cols * this.rows;
  }

  frameRect(index) {
    const i = ((index % this.frameCount) + this.frameCount) % this.frameCount;
    return {
      sx: (i % this.cols) * this.frameW,
      sy: Math.floor(i / this.cols) * this.frameH,
      sw: this.frameW,
      sh: this.frameH
    };
  }

  /** Draw a frame centred at (x, y) in current context units. angle in radians. */
  drawFrame(ctx, index, x, y, { size = null, angle = 0, flipX = false, alpha = 1 } = {}) {
    const r = this.frameRect(index);
    const w = size ?? this.frameW / this.frameH;
    const h = size ?? 1;
    ctx.save();
    ctx.translate(x, y);
    if (angle) ctx.rotate(angle);
    if (flipX) ctx.scale(-1, 1);
    ctx.globalAlpha *= alpha;
    ctx.drawImage(this.image, r.sx, r.sy, r.sw, r.sh, -w / 2, -h / 2, w, h);
    ctx.restore();
  }
}

export class Animator {
  constructor(frames, { fps = 8, loop = true } = {}) {
    this.frames = frames;
    this.fps = fps;
    this.loop = loop;
    this.time = 0;
    this.index = 0;
    this.playing = true;
  }

  reset() {
    this.time = 0;
    this.index = 0;
    this.playing = true;
    return this;
  }

  update(dt) {
    if (!this.playing || this.frames.length <= 1) return;
    this.time += dt;
    const step = 1 / this.fps;
    while (this.time >= step) {
      this.time -= step;
      this.index += 1;
      if (this.index >= this.frames.length) {
        if (this.loop) this.index = 0;
        else {
          this.index = this.frames.length - 1;
          this.playing = false;
          break;
        }
      }
    }
  }

  get frame() {
    return this.frames[this.index] ?? 0;
  }
}

/** Build a SpriteSheet from a procedural canvas painter: painter(ctx, frameIndex, fw, fh). */
export function createSpriteSheet(frameW, frameH, cols, rows, painter) {
  const canvas = document.createElement('canvas');
  canvas.width = frameW * cols;
  canvas.height = frameH * rows;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < cols * rows; i++) {
    ctx.save();
    ctx.translate((i % cols) * frameW, Math.floor(i / cols) * frameH);
    painter(ctx, i, frameW, frameH);
    ctx.restore();
  }
  return new SpriteSheet(canvas, frameW, frameH, { cols, rows });
}
