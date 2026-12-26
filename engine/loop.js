// BlueSea 2D · fixed timestep loop with accumulator, dt cap and render interpolation.
export class FixedLoop {
  constructor({ update, render, fixedStep = 1 / 60, maxFrameDt = 0.1, maxSubSteps = 5 }) {
    this.update = update;
    this.render = render;
    this.fixedStep = fixedStep;
    this.maxFrameDt = maxFrameDt;
    this.maxSubSteps = maxSubSteps;
    this.accumulator = 0;
    this.lastTime = 0;
    this.time = 0;
    this.paused = false;
    this.running = false;
    this.rafId = 0;
    this._frame = this._frame.bind(this);
  }

  start() {
    if (this.running) return this;
    this.running = true;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this._frame);
    return this;
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    return this;
  }

  /** Clear accumulated time (call when un-pausing so the paused gap is never simulated). */
  resetClock() {
    this.accumulator = 0;
    this.lastTime = performance.now();
  }

  setPaused(paused) {
    if (this.paused === paused) return;
    this.paused = paused;
    if (!paused) this.resetClock();
  }

  /** Advance deterministically without requestAnimationFrame (used by tests / headless capture). */
  step(dt = this.fixedStep) {
    this.update(dt);
    this.time += dt;
  }

  _frame(now) {
    if (!this.running) return;
    const rawDt = Math.max(0, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const frameDt = Math.min(rawDt, this.maxFrameDt);
    let alpha = 0;
    if (!this.paused) {
      this.accumulator += frameDt;
      let steps = 0;
      while (this.accumulator >= this.fixedStep && steps < this.maxSubSteps) {
        this.update(this.fixedStep);
        this.time += this.fixedStep;
        this.accumulator -= this.fixedStep;
        steps += 1;
      }
      // Long stalls are discarded rather than simulated in a burst.
      if (steps >= this.maxSubSteps) this.accumulator = 0;
      alpha = this.accumulator / this.fixedStep;
    }
    this.render(alpha, frameDt);
    this.rafId = requestAnimationFrame(this._frame);
  }
}
