// BlueSea 2D · keyboard/mouse input + touch virtual joystick/buttons.
// All coordinates are converted to the canvas' internal pixel space.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressedKeys = new Set();
    this.mouse = {
      x: canvas.width / 2,
      y: canvas.height / 2,
      inside: false,
      left: false,
      right: false,
      leftPressed: false,
      rightPressed: false
    };
    this.wheelDelta = 0;
    this.attached = false;
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onKeyUp = this._onKeyUp.bind(this);
    this._onMouseMove = this._onMouseMove.bind(this);
    this._onMouseDown = this._onMouseDown.bind(this);
    this._onMouseUp = this._onMouseUp.bind(this);
    this._onWheel = this._onWheel.bind(this);
    this._onBlur = this._onBlur.bind(this);
    this._onLeave = () => { this.mouse.inside = false; };
  }

  attach() {
    if (this.attached) return;
    this.attached = true;
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this.canvas.addEventListener('mousemove', this._onMouseMove);
    this.canvas.addEventListener('mousedown', this._onMouseDown);
    this.canvas.addEventListener('mouseenter', () => { this.mouse.inside = true; });
    this.canvas.addEventListener('mouseleave', this._onLeave);
    window.addEventListener('mouseup', this._onMouseUp);
    this.canvas.addEventListener('wheel', this._onWheel, { passive: false });
    window.addEventListener('blur', this._onBlur);
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());
  }

  _canvasPoint(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * this.canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * this.canvas.height
    };
  }

  _onKeyDown(e) {
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT')) return;
    if (!e.repeat) {
      this.keys.add(e.code);
      this.pressedKeys.add(e.code);
    }
  }

  _onKeyUp(e) {
    this.keys.delete(e.code);
  }

  _onMouseMove(e) {
    const p = this._canvasPoint(e);
    this.mouse.x = p.x;
    this.mouse.y = p.y;
    this.mouse.inside = true;
  }

  _onMouseDown(e) {
    if (e.button === 0) {
      this.mouse.left = true;
      this.mouse.leftPressed = true;
    } else if (e.button === 2) {
      this.mouse.right = true;
      this.mouse.rightPressed = true;
    }
  }

  _onMouseUp(e) {
    if (e.button === 0) this.mouse.left = false;
    else if (e.button === 2) this.mouse.right = false;
  }

  _onWheel(e) {
    e.preventDefault();
    this.wheelDelta += e.deltaY;
  }

  _onBlur() {
    this.keys.clear();
    this.mouse.left = false;
    this.mouse.right = false;
  }

  down(code) {
    return this.keys.has(code);
  }

  wasPressed(code) {
    return this.pressedKeys.has(code);
  }

  consumeKey(code) {
    if (this.pressedKeys.has(code)) {
      this.pressedKeys.delete(code);
      return true;
    }
    return false;
  }

  consumeAnyKey(codes) {
    for (const c of codes) if (this.consumeKey(c)) return true;
    return false;
  }

  consumeWheel() {
    const d = this.wheelDelta;
    this.wheelDelta = 0;
    return d;
  }

  consumeMousePressed(button = 'left') {
    const key = button === 'left' ? 'leftPressed' : 'rightPressed';
    if (this.mouse[key]) {
      this.mouse[key] = false;
      return true;
    }
    return false;
  }

  endFrame() {
    this.pressedKeys.clear();
    this.mouse.leftPressed = false;
    this.mouse.rightPressed = false;
    this.wheelDelta = 0;
  }
}

export const DEFAULT_TOUCH_BUTTONS = (viewW, viewH) => [
  { id: 'fire', label: '开火', x: viewW - 66, y: viewH - 54, r: 38, mode: 'hold', color: '#8f3b2f' },
  { id: 'reload', label: '换弹', x: viewW - 134, y: viewH - 40, r: 24, mode: 'tap', color: '#3f5d8f' },
  { id: 'switch', label: '切枪', x: viewW - 72, y: viewH - 122, r: 25, mode: 'tap', color: '#4f6b3a' },
  { id: 'interact', label: '交互', x: viewW - 140, y: viewH - 106, r: 26, mode: 'hold', color: '#6b5a2f' },
  { id: 'med', label: '药品', x: viewW - 202, y: viewH - 38, r: 22, mode: 'tap', color: '#3f7a5a' },
  { id: 'bag', label: '背包', x: viewW - 28, y: 100, r: 18, mode: 'tap', color: '#434a40' },
  { id: 'pause', label: '暂停', x: viewW - 28, y: 146, r: 18, mode: 'tap', color: '#434a40' }
];

export class TouchControls {
  constructor(canvas, { viewW = 640, viewH = 360, buttons = null } = {}) {
    this.canvas = canvas;
    this.viewW = viewW;
    this.viewH = viewH;
    this.buttons = buttons || DEFAULT_TOUCH_BUTTONS(viewW, viewH);
    this.enabled = false;
    this.active = false;
    this.lastTouchAt = -1e9;
    this.pointers = new Map();
    this.joystick = { active: false, ox: 0, oy: 0, x: 0, y: 0, radius: 46, baseX: 84, baseY: viewH - 84, moveX: 0, moveY: 0 };
    this.heldState = new Map();
    this.pressedState = new Set();
    this.attached = false;
    this._down = this._onDown.bind(this);
    this._move = this._onMove.bind(this);
    this._up = this._onUp.bind(this);
  }

  attach() {
    if (this.attached) return;
    this.attached = true;
    this.canvas.addEventListener('pointerdown', this._down);
    window.addEventListener('pointermove', this._move);
    window.addEventListener('pointerup', this._up);
    window.addEventListener('pointercancel', this._up);
  }

  setEnabled(enabled) {
    this.enabled = enabled;
    if (!enabled) this.reset();
  }

  reset() {
    this.pointers.clear();
    this.heldState.clear();
    this.pressedState.clear();
    this.joystick.active = false;
    this.joystick.moveX = 0;
    this.joystick.moveY = 0;
    this.joystick.x = this.joystick.ox = this.joystick.baseX;
    this.joystick.y = this.joystick.oy = this.joystick.baseY;
  }

  _point(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * this.viewW,
      y: ((e.clientY - rect.top) / rect.height) * this.viewH
    };
  }

  _hitButton(x, y) {
    let best = null;
    let bestD2 = Infinity;
    for (const b of this.buttons) {
      const dx = x - b.x;
      const dy = y - b.y;
      const hitR = b.r + 8;
      const d2 = dx * dx + dy * dy;
      if (d2 > hitR * hitR) continue;
      if (d2 < bestD2) {
        bestD2 = d2;
        best = b;
      }
    }
    return best;
  }

  _onDown(e) {
    if (!this.enabled) return;
    if (e.pointerType !== 'touch' && e.pointerType !== 'pen') return;
    e.preventDefault();
    const p = this._point(e);
    this.active = true;
    this.lastTouchAt = performance.now();
    const btn = this._hitButton(p.x, p.y);
    if (btn) {
      this.pointers.set(e.pointerId, { kind: 'button', buttonId: btn.id });
      this.heldState.set(btn.id, true);
      if (btn.mode === 'tap') this.pressedState.add(btn.id);
      return;
    }
    // Left half → virtual joystick (fixed base snapped if close, otherwise floating).
    if (p.x < this.viewW * 0.48 && p.y > this.viewH * 0.25) {
      const j = this.joystick;
      const base = { x: j.baseX, y: j.baseY };
      const nearBase = Math.hypot(p.x - base.x, p.y - base.y) <= j.radius + 44;
      j.ox = nearBase ? base.x : p.x;
      j.oy = nearBase ? base.y : p.y;
      j.x = p.x;
      j.y = p.y;
      j.active = true;
      this.pointers.set(e.pointerId, { kind: 'joystick' });
      this._updateJoystick();
    } else {
      this.pointers.set(e.pointerId, { kind: 'none' });
    }
  }

  _onMove(e) {
    if (!this.enabled) return;
    const ptr = this.pointers.get(e.pointerId);
    if (!ptr) return;
    e.preventDefault?.();
    const p = this._point(e);
    if (ptr.kind === 'joystick') {
      this.joystick.x = p.x;
      this.joystick.y = p.y;
      this._updateJoystick();
    }
  }

  _updateJoystick() {
    const j = this.joystick;
    let dx = j.x - j.ox;
    let dy = j.y - j.oy;
    const len = Math.hypot(dx, dy);
    const max = j.radius;
    if (len > max) {
      dx = (dx / len) * max;
      dy = (dy / len) * max;
    }
    const nx = dx / max;
    const ny = dy / max;
    const mag = Math.hypot(nx, ny);
    if (mag < 0.12) {
      j.moveX = 0;
      j.moveY = 0;
    } else {
      j.moveX = nx;
      j.moveY = ny;
    }
  }

  _onUp(e) {
    const ptr = this.pointers.get(e.pointerId);
    if (!ptr) return;
    this.pointers.delete(e.pointerId);
    if (ptr.kind === 'button') {
      const stillHeld = [...this.pointers.values()].some(p => p.kind === 'button' && p.buttonId === ptr.buttonId);
      this.heldState.set(ptr.buttonId, stillHeld);
    }
    if (ptr.kind === 'joystick') {
      this.joystick.active = false;
      this.joystick.moveX = 0;
      this.joystick.moveY = 0;
      this.joystick.x = this.joystick.ox = this.joystick.baseX;
      this.joystick.y = this.joystick.oy = this.joystick.baseY;
    }
  }

  held(id) {
    return !!this.heldState.get(id);
  }

  consumePress(id) {
    if (this.pressedState.has(id)) {
      this.pressedState.delete(id);
      return true;
    }
    return false;
  }

  moveVector() {
    return { x: this.joystick.moveX, y: this.joystick.moveY, magnitude: Math.hypot(this.joystick.moveX, this.joystick.moveY) };
  }

  endFrame() {
    this.pressedState.clear();
  }

  draw(ctx, ui, { hasIcon = null } = {}) {
    if (!this.enabled) return;
    const j = this.joystick;
    // joystick base & knob
    ctx.save();
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(j.ox, j.oy, j.radius, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,26,20,0.36)';
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(210,230,190,0.55)';
    ctx.stroke();
    const kx = j.ox + (j.x - j.ox) * 0.85;
    const ky = j.oy + (j.y - j.oy) * 0.85;
    ctx.beginPath();
    ctx.arc(kx, ky, 17, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(160,200,130,0.65)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(245,255,230,0.8)';
    ctx.stroke();
    ctx.restore();
    ui.text('移动', j.ox, j.oy + j.radius + 12, { size: 9, align: 'center', color: 'rgba(230,240,220,0.85)' });

    for (const b of this.buttons) {
      const iconButton = !!(hasIcon && hasIcon(b.id));
      const pressed = !!this.heldState.get(b.id);
      if (!iconButton) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = pressed ? 'rgba(120,160,90,0.40)' : 'rgba(20,26,20,0.42)';
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = pressed ? 'rgba(255,231,163,0.90)' : 'rgba(210,230,190,0.50)';
        ctx.stroke();
        ctx.restore();
        ui.text(b.label, b.x, b.y + 0.5, {
          size: b.r >= 30 ? 13 : 10,
          align: 'center',
          color: pressed ? '#ffe7a3' : '#f4f7ee'
        });
      } else if (pressed) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(255,231,163,0.85)';
        ctx.stroke();
        ctx.restore();
      }
    }
  }
}
