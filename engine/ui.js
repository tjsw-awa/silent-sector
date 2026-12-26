// BlueSea 2D · tiny canvas UI toolkit: panel, text, bars, buttons with hit testing.
export class CanvasUI {
  constructor(ctx, width, height) {
    this.ctx = ctx;
    this.width = width;
    this.height = height;
    this.buttons = [];
    this.pixelScale = 1;
  }

  clearButtons() {
    this.buttons = [];
  }

  font(size, weight = 'bold') {
    return `${weight} ${size}px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", monospace`;
  }

  text(str, x, y, { size = 12, color = '#ffffff', align = 'left', baseline = 'middle', weight = 'bold', shadow = true, stroke = null } = {}) {
    const ctx = this.ctx;
    ctx.save();
    ctx.font = this.font(size, weight);
    ctx.textAlign = align;
    ctx.textBaseline = baseline;
    if (shadow) {
      ctx.fillStyle = 'rgba(15,20,14,0.75)';
      ctx.fillText(String(str), x + 1, y + 1);
    }
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2;
      ctx.strokeText(String(str), x, y);
    }
    ctx.fillStyle = color;
    ctx.fillText(String(str), x, y);
    ctx.restore();
  }

  textWidth(str, size = 12, weight = 'bold') {
    this.ctx.save();
    this.ctx.font = this.font(size, weight);
    const w = this.ctx.measureText(String(str)).width;
    this.ctx.restore();
    return w;
  }

  panel(x, y, w, h, { fill = 'rgba(20,26,20,0.82)', stroke = 'rgba(140,170,120,0.45)', radius = 4, lineWidth = 1 } = {}) {
    const ctx = this.ctx;
    ctx.save();
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    if (radius > 0) {
      ctx.beginPath();
      ctx.moveTo(x + radius, y);
      ctx.arcTo(x + w, y, x + w, y + h, radius);
      ctx.arcTo(x + w, y + h, x, y + h, radius);
      ctx.arcTo(x, y + h, x, y, radius);
      ctx.arcTo(x, y, x + w, y, radius);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
    ctx.restore();
  }

  bar(x, y, w, h, ratio, { color = '#d9534f', bg = 'rgba(0,0,0,0.55)', border = 'rgba(230,240,220,0.35)', label = null } = {}) {
    const ctx = this.ctx;
    const r = Math.max(0, Math.min(1, ratio));
    ctx.save();
    ctx.fillStyle = bg;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(x + 1, y + 1, Math.max(0, (w - 2) * r), Math.max(0, h - 2));
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    ctx.restore();
    if (label) {
      this.text(label, x + w / 2, y + h / 2 + 0.5, { size: Math.max(8, h - 4), align: 'center', color: '#ffffff', shadow: true });
    }
  }

  button({ x, y, w, h, label, onClick, fill = '#4f7a3a', hover = '#6a9a4b', textColor = '#ffffff', disabled = false, fontSize = 12 }) {
    const btn = { x, y, w, h, label, onClick, fill, hover, textColor, disabled, fontSize, hovered: false };
    this.buttons.push(btn);
    return btn;
  }

  drawButtons(pointer = null) {
    for (const b of this.buttons) {
      const hovered = pointer && pointer.x >= b.x && pointer.x <= b.x + b.w && pointer.y >= b.y && pointer.y <= b.y + b.h;
      b.hovered = hovered;
      const ctx = this.ctx;
      ctx.save();
      ctx.fillStyle = b.disabled ? 'rgba(80,85,80,0.7)' : hovered ? b.hover : b.fill;
      ctx.strokeStyle = 'rgba(240,245,225,0.55)';
      ctx.lineWidth = 1;
      ctx.fillRect(Math.round(b.x), Math.round(b.y), b.w, b.h);
      ctx.strokeRect(Math.round(b.x) + 0.5, Math.round(b.y) + 0.5, b.w - 1, b.h - 1);
      ctx.restore();
      this.text(b.label, b.x + b.w / 2, b.y + b.h / 2 + 0.5, {
        size: b.fontSize,
        align: 'center',
        color: b.disabled ? '#b9beb4' : b.textColor
      });
    }
  }

  handleClick(x, y) {
    for (let i = this.buttons.length - 1; i >= 0; i--) {
      const b = this.buttons[i];
      if (b.disabled) continue;
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        b.onClick?.(b);
        return b;
      }
    }
    return null;
  }
}
