// BlueSea 2D · lightweight world-space particle system (pixel squares).
export class ParticleSystem {
  constructor() {
    this.particles = [];
  }

  spawn({ x, y, vx = 0, vy = 0, life = 0.5, size = 0.08, color = '#ffffff', gravity = 0, drag = 0 }) {
    this.particles.push({ x, y, vx, vy, life, maxLife: life, size, color, gravity, drag });
  }

  burst(x, y, count, { speed = [0.5, 2], life = [0.25, 0.6], size = [0.05, 0.12], colors = ['#ffffff'], gravity = 0, drag = 0 } = {}) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = speed[0] + Math.random() * (speed[1] - speed[0]);
      this.spawn({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: life[0] + Math.random() * (life[1] - life[0]),
        size: size[0] + Math.random() * (size[1] - size[0]),
        color: colors[Math.floor(Math.random() * colors.length)],
        gravity,
        drag
      });
    }
  }

  update(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      const d = Math.max(0, 1 - p.drag * dt);
      p.vx *= d;
      p.vy *= d;
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
    if (this.particles.length) this.particles = this.particles.filter(p => p.life > 0);
  }

  render(ctx) {
    for (const p of this.particles) {
      const a = Math.max(0, Math.min(1, p.life / p.maxLife));
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      const s = p.size * (0.5 + 0.5 * a);
      ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }

  clear() {
    this.particles.length = 0;
  }
}
