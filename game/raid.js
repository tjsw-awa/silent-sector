// 缄默地带 | Silent Sector — raid simulation + rendering (top-down 2D on BlueSea 2D).
import {
  TileMap, parseAsciiEntities, Camera, CanvasUI, ParticleSystem,
  clamp, lerp, lerpAngle, angleDiff, circleHitsMap, moveCircle, lineOfSight, raycastMap
} from '../engine/index.js';
import {
  itemDef, gridAdd, gridCount, gridRemove, gridUsed, clone,
  rollContainerLoot, rollCorpseLoot, ENEMY_CFG, PLAYER_CONFIG,
  collectCarried, formatDuration
} from './data.js';
import { getCharacterSheet, makeAnimator, drawContainer } from './art.js';

export const VIEW_W = 640;
export const VIEW_H = 360;
const ENEMY_RADIUS = 0.3;
const BULLET_SPEED = 22;
const iconReady = img => !!(img && img.complete && img.naturalWidth > 0);

export class Raid {
  constructor({ mapJson, stateManager, audio = null, input, touch = null, icons = null }) {
    this.stateManager = stateManager;
    this.settings = stateManager.state.settings;
    this.audio = audio;
    this.input = input;
    this.touch = touch;
    this.icons = icons || {};

    this.map = new TileMap(mapJson);
    this.difficulty = this.settings.difficulty === 'easy' ? 'easy' : 'normal';
    this.enemyCfg = ENEMY_CFG[this.difficulty];
    this.loadout = clone(stateManager.state.loadout);

    for (const w of this.loadout.weapons) {
      if (!w) continue;
      const def = itemDef(w.defId);
      if (def && def.kind === 'weapon' && typeof w.mag !== 'number') w.mag = def.magSize;
    }

    const ents = parseAsciiEntities(mapJson);
    this.containers = ents.containers;
    this.extractions = ents.extractions;
    this.spawn = ents.spawn;

    this.px = this.spawn.x;
    this.py = this.spawn.y;
    this.prevPx = this.px;
    this.prevPy = this.py;
    this.angle = this.spawn.angle;

    this.maxHp = PLAYER_CONFIG.maxHp;
    this.hp = Math.min(this.maxHp, this.loadout.hp ?? this.maxHp);
    const armorDef = this.loadout.armor ? itemDef(this.loadout.armor.defId) : null;
    this.armorMax = armorDef ? (armorDef.armor || 0) : 0;
    this.armor = armorDef ? clamp(this.loadout.armorPoints || armorDef.armor, 0, armorDef.armor) : 0;

    this.currentSlot = this.loadout.weapons.findIndex(Boolean);

    this.camera = new Camera({
      viewW: VIEW_W, viewH: VIEW_H, zoom: 32, smoothing: 10,
      bounds: { width: this.map.width, height: this.map.height }
    });
    this.camera.snapTo(this.px, this.py);

    // Weapon / input state
    this.fireCooldown = 0;
    this.reloadTimer = 0;
    this.reloadDuration = 0;
    this.triggerLatch = false;
    this.semiAutoHoldTimer = 0;
    this.recoilOffset = 0;
    this.muzzleTimer = 0;
    this.moveAmount = 0;

    // Raid state
    this.phase = 'playing';
    this.elapsedMs = 0;
    this.kills = 0;
    this.extractionProgress = 0;
    this.activeExtractionId = null;
    this.prompt = null;
    this.touchInteractMode = 'interact';
    this.nearestContainer = null;
    this.nearestExtraction = null;
    this.hurtFlash = 0;
    this.hitMarker = 0;
    this.result = null;
    this.floatId = 1;
    this.floatTexts = [];
    this.projectiles = [];
    this.particles = new ParticleSystem();
    this.paused = false;
    this.interactHeld = false;
    this._prevInteractHeld = false;
    this._lastExtractTick = 0;
    this.aimTarget = null;
    this.playerAnim = makeAnimator('player');

    // Callbacks wired by the app
    this.onResult = null;
    this.onOpenBag = null;
    this.onOpenContainer = null;
    this.onPauseRequest = null;

    // Enemies (difficulty filtering matches the 1.0 spec baseline)
    let spawns = ents.enemySpawns.slice();
    if (this.difficulty === 'easy') {
      spawns = spawns.filter(s => s.level < 2 || s.x < 25);
    } else {
      let elites = 0;
      spawns = spawns.filter(s => s.level < 2 || (elites += 1, elites <= 3));
    }
    const cfg = this.enemyCfg;
    this.enemies = spawns.map((s, i) => ({
      id: i + 1,
      x: s.x,
      y: s.y,
      prevX: s.x,
      prevY: s.y,
      angle: Math.random() * Math.PI * 2,
      hp: s.level >= 2 ? cfg.hp2 : cfg.hp1,
      maxHp: s.level >= 2 ? cfg.hp2 : cfg.hp1,
      state: 'patrol',
      patrolTarget: null,
      lastKnown: null,
      alertTimer: 0,
      fireCooldown: 1 + Math.random() * 2,
      hurtTimer: 0,
      deadAt: null,
      level: s.level,
      repathTimer: 0,
      moveDirX: 0,
      moveDirY: 0,
      muzzleTimer: 0,
      sightTimer: 0,
      firstShot: false
    }));
  }

  get currentWeapon() {
    return this.currentSlot >= 0 ? this.loadout.weapons[this.currentSlot] : null;
  }

  setPaused(paused) {
    this.paused = !!paused;
    if (!paused) {
      this._prevInteractHeld = !!(this.touch && this.touch.enabled && this.touch.held('interact'));
    }
  }

  forceAbort() {
    if (this.phase === 'extracted' || this.phase === 'dead') return;
    this.hp = 0;
    this.handleDeath();
  }

  teleport(x, y) {
    this.px = this.prevPx = x;
    this.py = this.prevPy = y;
    this.camera.snapTo(x, y);
  }

  // ---- Main fixed-step update ----
  update(dt) {
    if (this.paused) return;
    if (this.phase === 'extracted' || this.phase === 'dead') {
      this.updateEffects(dt);
      return;
    }
    this.elapsedMs += dt * 1000;
    this.updateLook(dt);
    this.updateWeaponSwitch();
    this.updateMovement(dt);
    this.updateWeapon(dt);
    this.updateInteractions(dt);
    if (this.paused) return;
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateExtraction(dt);
    this.updateEffects(dt);
    this.camera.updateShake(dt);
    this.camera.follow(this.px, this.py, dt);
  }

  updateLook(dt) {
    const touchMode = !!(this.touch && this.touch.enabled);
    if (touchMode) {
      let target = null;
      if (this.settings.autoAim) {
        let best = null;
        let bestD = 9.5;
        for (const e of this.enemies) {
          if (e.state === 'dead') continue;
          const d = Math.hypot(e.x - this.px, e.y - this.py);
          if (d < bestD && lineOfSight(this.map, this.px, this.py, e.x, e.y)) {
            best = e;
            bestD = d;
          }
        }
        this.aimTarget = best;
        if (best) target = Math.atan2(best.y - this.py, best.x - this.px);
      } else {
        this.aimTarget = null;
      }
      if (target === null) {
        const mv = this.touch.moveVector();
        if (mv.magnitude > 0.15) target = Math.atan2(mv.y, mv.x);
      }
      if (target !== null) {
        this.angle = lerpAngle(this.angle, target, Math.min(1, dt * 12 * (this.settings.touchSens || 0.9)));
      }
    } else {
      this.aimTarget = null;
      if (this.input.mouse.inside) {
        const w = this.camera.screenToWorld(this.input.mouse.x, this.input.mouse.y, 1);
        const target = Math.atan2(w.y - this.py, w.x - this.px);
        const k = 1 - Math.exp(-32 * (this.settings.mouseSens || 1) * dt);
        this.angle = lerpAngle(this.angle, target, k);
      }
    }
    this.recoilOffset = lerp(this.recoilOffset, 0, Math.min(1, dt * 9));
  }

  updateWeaponSwitch() {
    for (let i = 0; i < 4; i++) {
      if (this.input.consumeKey(`Digit${i + 1}`) || this.input.consumeKey(`Numpad${i + 1}`)) {
        this.switchToSlot(i);
        break;
      }
    }
    const wheel = this.input.consumeWheel();
    if (wheel !== 0) this.cycleWeapon(wheel > 0 ? 1 : -1);
    if (this.touch && this.touch.enabled && this.touch.consumePress('switch')) this.cycleWeapon(1);
  }

  switchToSlot(slot) {
    if (slot < 0 || slot > 3 || slot === this.currentSlot) return;
    if (!this.loadout.weapons[slot]) return;
    this.currentSlot = slot;
    this.reloadTimer = 0;
    this.fireCooldown = 0.25;
    this.triggerLatch = false;
    this.semiAutoHoldTimer = 0;
    if (this.audio) this.audio.click();
  }

  cycleWeapon(dir = 1) {
    const slots = [];
    for (let i = 0; i < 4; i++) if (this.loadout.weapons[i]) slots.push(i);
    if (slots.length <= 1) return;
    const pos = slots.indexOf(this.currentSlot);
    const next = slots[(pos + dir + slots.length) % slots.length];
    this.switchToSlot(next);
  }

  updateMovement(dt) {
    this.prevPx = this.px;
    this.prevPy = this.py;
    const w = this.currentWeapon;
    const def = w ? itemDef(w.defId) : null;
    let speed = PLAYER_CONFIG.speed * (def?.kind === 'weapon' ? def.moveMult : 1);

    const touchMode = !!(this.touch && this.touch.enabled);
    let mx = 0;
    let my = 0;
    let sprint = false;
    if (touchMode) {
      const mv = this.touch.moveVector();
      if (mv.magnitude > 0.05) {
        mx = mv.x;
        my = mv.y;
      }
    }
    if (mx === 0 && my === 0) {
      if (this.input.down('KeyD') || this.input.down('ArrowRight')) mx += 1;
      if (this.input.down('KeyA') || this.input.down('ArrowLeft')) mx -= 1;
      if (this.input.down('KeyS') || this.input.down('ArrowDown')) my += 1;
      if (this.input.down('KeyW') || this.input.down('ArrowUp')) my -= 1;
      if (mx !== 0 || my !== 0) {
        const len = Math.hypot(mx, my);
        mx /= len;
        my /= len;
        sprint = this.input.down('ShiftLeft') || this.input.down('ShiftRight');
      }
    }

    const mag = Math.min(1, Math.hypot(mx, my));
    if (mag > 0.01) {
      if (sprint) speed *= PLAYER_CONFIG.sprintMult;
      if (this.reloadTimer > 0) speed *= PLAYER_CONFIG.reloadMoveMult;
      const res = moveCircle(this.map, this.px, this.py, mx * speed * mag * dt, my * speed * mag * dt, PLAYER_CONFIG.radius);
      this.px = res.x;
      this.py = res.y;
      const actual = Math.hypot(this.px - this.prevPx, this.py - this.prevPy);
      this.moveAmount = clamp(actual / Math.max(dt, 1e-4) / PLAYER_CONFIG.speed, 0, 1.6);
    } else {
      this.moveAmount = 0;
    }
    this.playerAnim.playing = this.moveAmount > 0.05;
    if (this.playerAnim.playing) this.playerAnim.update(dt);
  }

  startReload() {
    const w = this.currentWeapon;
    const def = w ? itemDef(w.defId) : null;
    if (!w || !def || def.kind !== 'weapon') return false;
    if (this.reloadTimer > 0 || (w.mag ?? 0) >= def.magSize) return false;
    if (gridCount(this.loadout.backpack, def.ammoType) <= 0) {
      this.addFloat(this.px, this.py, '没有备弹', '#ff8a8a');
      if (this.audio) this.audio.empty();
      return false;
    }
    this.reloadDuration = def.reloadMs / 1000;
    this.reloadTimer = this.reloadDuration;
    if (this.audio) this.audio.reloadStart();
    return true;
  }

  finishReload(w, def) {
    if (!def) return;
    const cur = w.mag ?? 0;
    const need = def.magSize - cur;
    const have = gridCount(this.loadout.backpack, def.ammoType);
    const take = Math.min(need, have);
    if (take > 0) {
      gridRemove(this.loadout.backpack, def.ammoType, take);
      w.mag = cur + take;
    }
    if (this.audio) this.audio.reloadEnd();
  }

  updateWeapon(dt) {
    this.fireCooldown -= dt;
    this.semiAutoHoldTimer = Math.max(0, this.semiAutoHoldTimer - dt);
    this.muzzleTimer = Math.max(0, this.muzzleTimer - dt);
    const w = this.currentWeapon;
    const def = w ? itemDef(w.defId) : null;
    if (!w || !def) {
      this.triggerLatch = false;
      this.semiAutoHoldTimer = 0;
      return;
    }
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        this.reloadTimer = 0;
        this.finishReload(w, def);
      }
    }
    const reloadPressed = this.input.consumeKey('KeyR') || (this.touch && this.touch.enabled && this.touch.consumePress('reload'));
    if (reloadPressed) this.startReload();

    const firing = !!this.input.mouse.left || !!(this.touch && this.touch.enabled && this.touch.held('fire'));
    if (def.automatic) {
      if (firing && this.fireCooldown <= 0 && this.reloadTimer <= 0) this.tryFire(w, def);
    } else if (firing) {
      if (this.reloadTimer <= 0) {
        if (!this.triggerLatch) {
          this.triggerLatch = true;
          this.semiAutoHoldTimer = PLAYER_CONFIG.semiAutoRepeat;
          if (this.fireCooldown <= 0) this.tryFire(w, def);
        } else if (this.semiAutoHoldTimer <= 0 && this.fireCooldown <= 0) {
          this.semiAutoHoldTimer = PLAYER_CONFIG.semiAutoRepeat;
          this.tryFire(w, def);
        }
      }
    } else {
      this.triggerLatch = false;
      this.semiAutoHoldTimer = 0;
    }
  }

  tryFire(w, def) {
    if (!def) return;
    if ((w.mag ?? 0) <= 0) {
      this.fireCooldown = 0.25;
      if (!this.startReload() && this.audio) this.audio.empty();
      return;
    }
    w.mag = (w.mag ?? 1) - 1;
    this.fireCooldown = 60 / def.fireRate;
    this.muzzleTimer = 0.06;
    this.recoilOffset += def.recoil;
    if (this.audio) this.audio.shoot(w.defId);
    if (this.settings.cameraShake) {
      this.camera.shake(w.defId === 'w_shotgun' ? 0.07 : w.defId === 'w_smg' ? 0.025 : 0.04, 0.08);
    }
    const pellets = w.defId === 'w_shotgun' ? 8 : 1;
    for (let i = 0; i < pellets; i++) {
      const spread = (Math.random() - 0.5) * 2 * def.spread * (this.moveAmount > 0.2 ? 1.6 : 1);
      const a = this.angle + this.recoilOffset * 0.3 + spread;
      const dx = Math.cos(a);
      const dy = Math.sin(a);
      this.hitscan(dx, dy, def.range, def.damage);
      this.projectiles.push({
        x: this.px + dx * 0.35,
        y: this.py + dy * 0.35,
        dx, dy,
        life: 0.12,
        fromPlayer: true,
        traveled: 0,
        range: def.range
      });
    }
    this.alertNearby(this.px, this.py, 14);
  }

  hitscan(dx, dy, range, damage) {
    const wallDist = raycastMap(this.map, this.px, this.py, dx, dy, range, 0.15);
    if (wallDist < range - 0.05) {
      const hx = this.px + dx * (wallDist + 0.05);
      const hy = this.py + dy * (wallDist + 0.05);
      this.particles.burst(hx, hy, 4, {
        speed: [0.3, 1.4], life: [0.1, 0.25], size: [0.04, 0.09],
        colors: ['#ffe28a', '#b9b7a0', '#e9e2c4']
      });
    }
    let target = null;
    let best = wallDist;
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const rx = e.x - this.px;
      const ry = e.y - this.py;
      const along = rx * dx + ry * dy;
      if (along < 0 || along > best) continue;
      if (Math.abs(rx * dy - ry * dx) <= 0.4 && along < best) {
        target = e;
        best = along;
      }
    }
    if (target) {
      const crit = Math.random() < PLAYER_CONFIG.critChance;
      const dmg = damage * (crit ? PLAYER_CONFIG.critMult : 1);
      this.damageEnemy(target, dmg, crit);
      this.hitMarker = 1;
      this.spawnBlood(target.x, target.y);
      if (this.audio) {
        if (crit) this.audio.crit();
        else this.audio.hit();
      }
    }
  }

  damageEnemy(e, dmg, crit) {
    if (e.state === 'dead') return;
    e.hp -= dmg;
    e.hurtTimer = 0.12;
    e.state = 'engage';
    e.sightTimer = 99;
    e.firstShot = true;
    e.fireCooldown = Math.max(e.fireCooldown, this.enemyCfg.first[0] * 0.8);
    e.lastKnown = { x: this.px, y: this.py };
    e.alertTimer = 6;
    this.addFloat(e.x, e.y, crit ? `${Math.round(dmg)}!` : `${Math.round(dmg)}`, crit ? '#ffd24a' : '#ffffff');
    if (e.hp <= 0) this.killEnemy(e);
  }

  killEnemy(e) {
    e.state = 'dead';
    e.deadAt = this.elapsedMs;
    this.kills += 1;
    const container = {
      id: 10000 + e.id,
      x: e.x,
      y: e.y,
      kind: 'corpse',
      label: '雇佣兵尸体',
      searched: false,
      loot: rollCorpseLoot(e.level),
      dynamic: true,
      corpseEnemyId: e.id
    };
    this.containers.push(container);
    this.addFloat(e.x, e.y, '击倒', '#7ee08a');
  }

  alertNearby(x, y, radius) {
    for (const e of this.enemies) {
      if (e.state === 'dead' || e.state === 'engage') continue;
      if (Math.hypot(e.x - x, e.y - y) < radius && lineOfSight(this.map, e.x, e.y, x, y)) {
        e.state = 'investigate';
        e.lastKnown = { x, y };
        e.alertTimer = 8;
      }
    }
  }

  canSee(e, dist) {
    if (this.phase !== 'playing') return false;
    const cfg = this.enemyCfg;
    if (!lineOfSight(this.map, e.x, e.y, this.px, this.py)) return false;
    if (dist <= cfg.senseDist) return true;
    if (dist >= cfg.viewDist) return false;
    const diff = angleDiff(e.angle, Math.atan2(this.py - e.y, this.px - e.x));
    return Math.abs(diff) <= cfg.viewHalf;
  }

  pickPatrolPoint(e) {
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = 2 + Math.random() * 4;
      const x = clamp(e.x + Math.cos(a) * d, 1, this.map.width - 2);
      const y = clamp(e.y + Math.sin(a) * d, 1, this.map.height - 2);
      if (!circleHitsMap(this.map, x, y, ENEMY_RADIUS)) return { x, y };
    }
    return null;
  }

  updateEnemies(dt) {
    const cfg = this.enemyCfg;
    for (const e of this.enemies) {
      e.prevX = e.x;
      e.prevY = e.y;
      if (e.state === 'dead') continue;
      e.hurtTimer = Math.max(0, e.hurtTimer - dt);
      e.muzzleTimer = Math.max(0, e.muzzleTimer - dt);
      e.fireCooldown = Math.max(0, e.fireCooldown - dt);
      e.repathTimer -= dt;
      e.alertTimer -= dt;
      const dist = Math.hypot(this.px - e.x, this.py - e.y);
      const sees = this.canSee(e, dist);
      if (sees) {
        if (e.state === 'engage') {
          e.lastKnown = { x: this.px, y: this.py };
          e.alertTimer = 5;
        } else {
          e.sightTimer = (e.sightTimer || 0) + dt;
          const react = e.level >= 2 ? cfg.react2 : cfg.react1;
          if (e.sightTimer >= react) {
            e.state = 'engage';
            e.lastKnown = { x: this.px, y: this.py };
            e.alertTimer = 5;
            e.firstShot = true;
            e.fireCooldown = Math.max(e.fireCooldown, cfg.first[0] + Math.random() * cfg.first[1]);
          }
        }
      } else {
        e.sightTimer = 0;
        if (e.state === 'engage' && e.alertTimer <= 0) {
          e.state = e.lastKnown ? 'investigate' : 'patrol';
        }
      }

      const lookAt = e.state === 'engage' || e.state === 'investigate'
        ? Math.atan2((e.lastKnown?.y ?? this.py) - e.y, (e.lastKnown?.x ?? this.px) - e.x)
        : Math.hypot(e.moveDirX, e.moveDirY) > 0.01 ? Math.atan2(e.moveDirY, e.moveDirX) : e.angle;
      e.angle = lerpAngle(e.angle, lookAt, Math.min(1, dt * (e.state === 'patrol' ? 4 : 6)));

      let ox = 0;
      let oy = 0;
      const speed = e.level >= 2 ? cfg.speed2 : cfg.speed1;

      if (e.state === 'engage') {
        const rx = (e.lastKnown?.x ?? this.px) - e.x;
        const ry = (e.lastKnown?.y ?? this.py) - e.y;
        const d = Math.hypot(rx, ry) || 1;
        const fx = rx / d;
        const fy = ry / d;
        if (d > 6.5) { ox = fx; oy = fy; }
        else if (d < 4.3) { ox = -fx; oy = -fy; }
        else {
          ox = -fy * Math.sin(this.elapsedMs / 700 + e.id);
          oy = fx * Math.sin(this.elapsedMs / 700 + e.id);
        }
        if (sees && e.fireCooldown <= 0 && dist < 12) {
          this.enemyFire(e);
          e.fireCooldown = e.level >= 2
            ? cfg.cd2[0] + Math.random() * (cfg.cd2[1] - cfg.cd2[0])
            : cfg.cd1[0] + Math.random() * (cfg.cd1[1] - cfg.cd1[0]);
        }
      } else if (e.state === 'investigate' && e.lastKnown) {
        const rx = e.lastKnown.x - e.x;
        const ry = e.lastKnown.y - e.y;
        const d = Math.hypot(rx, ry);
        if (d > 0.4) { ox = rx / d; oy = ry / d; }
        else { e.state = 'patrol'; e.lastKnown = null; }
      } else {
        if ((!e.patrolTarget || e.repathTimer <= 0)) {
          e.patrolTarget = this.pickPatrolPoint(e);
          e.repathTimer = 3 + Math.random() * 3;
        }
        if (e.patrolTarget) {
          const rx = e.patrolTarget.x - e.x;
          const ry = e.patrolTarget.y - e.y;
          const d = Math.hypot(rx, ry);
          if (d > 0.3) { ox = rx / d; oy = ry / d; }
          else e.patrolTarget = null;
        }
      }

      const lx = ox * speed * dt;
      const ly = oy * speed * dt;
      const blockedX = lx !== 0 && circleHitsMap(this.map, e.x + lx, e.y, ENEMY_RADIUS);
      const blockedY = ly !== 0 && circleHitsMap(this.map, e.x, e.y + ly, ENEMY_RADIUS);
      if (!blockedX) e.x += lx;
      if (!blockedY) e.y += ly;
      if (blockedX || blockedY) {
        const off = (Math.random() - 0.5) * speed * dt * 2;
        const nx = e.x + (oy === 0 ? 0 : off);
        const ny = e.y + (ox === 0 ? 0 : off);
        if (!circleHitsMap(this.map, nx, ny, ENEMY_RADIUS)) { e.x = nx; e.y = ny; }
      }
      e.moveDirX = ox;
      e.moveDirY = oy;
    }
  }

  enemyFire(e) {
    const cfg = this.enemyCfg;
    const first = !!e.firstShot;
    e.firstShot = false;
    e.muzzleTimer = 0.08;
    const dist = Math.hypot(this.px - e.x, this.py - e.y);
    let hitChance = clamp(cfg.hitBase - dist * cfg.hitDist - this.moveAmount * cfg.hitMove, cfg.hitMin, cfg.hitMax);
    if (e.level >= 2) hitChance += cfg.eliteBonus;
    if (first) hitChance *= 0.5;
    const spread = (Math.random() - 0.5) * ((first ? 0.28 : 0.12) + dist * 0.02);
    const a = Math.atan2(this.py - e.y, this.px - e.x) + spread;
    const dmg = e.level >= 2 ? cfg.dmg2 : cfg.dmg1;
    this.projectiles.push({
      x: e.x,
      y: e.y,
      dx: Math.cos(a),
      dy: Math.sin(a),
      life: 0.25,
      fromPlayer: false,
      traveled: 0,
      range: 16
    });
    if (this.audio) this.audio.enemyShoot();
    if (Math.random() < hitChance) this.damagePlayer(dmg);
  }

  damagePlayer(amount) {
    let t = amount;
    if (this.armor > 0) {
      const absorbed = Math.min(this.armor, t * PLAYER_CONFIG.armorAbsorb);
      this.armor -= absorbed;
      t -= absorbed;
    }
    if (this.loadout.helmet) t *= 1 - PLAYER_CONFIG.helmetReduction;
    this.hp = Math.max(0, this.hp - t);
    this.hurtFlash = 1;
    if (this.settings.cameraShake) this.camera.shake(0.12, 0.2);
    if (this.audio) this.audio.hurt();
    if (this.hp <= 0 && this.phase === 'playing') this.handleDeath();
  }

  countMeds() {
    let n = 0;
    for (const it of [...this.loadout.pockets, ...this.loadout.backpack.cells]) {
      if (it && itemDef(it.defId)?.kind === 'med') n += it.count;
    }
    return n;
  }

  useMed() {
    const candidates = [...this.loadout.pockets, ...this.loadout.backpack.cells];
    const item = candidates.find(it => it && itemDef(it.defId)?.kind === 'med');
    if (!item) {
      this.addFloat(this.px, this.py, '没有药品', '#ff8a8a');
      if (this.audio) this.audio.empty();
      return false;
    }
    if (this.hp >= this.maxHp) return false;
    const heal = itemDef(item.defId)?.heal ?? 0;
    this.hp = Math.min(this.maxHp, this.hp + heal);
    item.count -= 1;
    if (item.count <= 0) {
      const pi = this.loadout.pockets.findIndex(it => it?.uid === item.uid);
      if (pi >= 0) this.loadout.pockets[pi] = null;
      else {
        const bi = this.loadout.backpack.cells.findIndex(it => it?.uid === item.uid);
        if (bi >= 0) this.loadout.backpack.cells[bi] = null;
      }
    }
    this.addFloat(this.px, this.py, `+${heal} 生命`, '#7ee08a');
    if (this.audio) this.audio.pickup();
    return true;
  }

  updateInteractions() {
    const touchMode = !!(this.touch && this.touch.enabled);

    if (this.input.consumeKey('KeyQ') || (touchMode && this.touch.consumePress('med'))) this.useMed();
    if (touchMode && this.touch.consumePress('pause')) {
      this.onPauseRequest?.();
      return;
    }
    const bagPressed = this.input.consumeKey('Tab') || this.input.consumeKey('KeyB') || (touchMode && this.touch.consumePress('bag'));

    let interactPressed = this.input.consumeKey('KeyE') || this.input.consumeKey('KeyF');
    const touchHeld = !!(touchMode && this.touch.held('interact'));
    if (touchHeld && !this._prevInteractHeld) interactPressed = true;
    this._prevInteractHeld = touchHeld;
    this.interactHeld = this.input.down('KeyE') || this.input.down('KeyF') || touchHeld;

    this.nearestContainer = null;
    let bestD = PLAYER_CONFIG.interactDist;
    for (const c of this.containers) {
      const d = Math.hypot(c.x - this.px, c.y - this.py);
      if (d < bestD) {
        bestD = d;
        this.nearestContainer = c;
      }
    }
    this.nearestExtraction = null;
    let bestE = PLAYER_CONFIG.extractionDist;
    for (const ex of this.extractions) {
      if (!ex.active) continue;
      const d = Math.hypot(ex.x - this.px, ex.y - this.py);
      if (d < bestE) {
        bestE = d;
        this.nearestExtraction = ex;
      }
    }

    const wantsSearch = !!(this.nearestContainer && !this.nearestContainer.searched && !this.nearestExtraction);
    this.touchInteractMode = wantsSearch ? 'search' : 'interact';

    const keyName = touchMode ? '交互' : 'E';
    if (this.phase === 'extracting' && this.activeExtractionId) {
      const ex = this.extractions.find(x => x.id === this.activeExtractionId);
      this.prompt = `正在撤离：${ex?.label ?? ''}（保持在区域内）`;
    } else if (this.nearestExtraction) {
      this.prompt = `按住 ${keyName} 撤离 · ${this.nearestExtraction.label}`;
    } else if (this.nearestContainer) {
      this.prompt = this.nearestContainer.searched
        ? `按 ${keyName} 查看 · ${this.nearestContainer.label}`
        : `按 ${keyName} 搜索 · ${this.nearestContainer.label}`;
    } else {
      this.prompt = null;
    }

    if (bagPressed) {
      this.onOpenBag?.();
      return;
    }

    if (interactPressed && this.nearestContainer) {
      const c = this.nearestContainer;
      if (c.searched) {
        this.onOpenContainer?.(c);
      } else {
        const loot = rollContainerLoot(c);
        const leftovers = [];
        for (const item of loot.slice()) {
          const res = gridAdd(this.loadout.backpack, item);
          if (res.ok) {
            const idx = c.loot.findIndex(it => it.uid === item.uid);
            if (idx >= 0) c.loot.splice(idx, 1);
          } else {
            item.count = res.leftover;
            leftovers.push(item);
          }
        }
        if (this.audio) this.audio.pickup();
        if (leftovers.length > 0) {
          this.onOpenContainer?.(c);
        } else {
          this.addFloat(c.x, c.y, `已搜索：${c.label}`, '#9fe8ff');
        }
      }
    }
  }

  takeLootItem(container, uid) {
    if (!container.loot) return false;
    const idx = container.loot.findIndex(it => it.uid === uid);
    if (idx === -1) return false;
    const item = container.loot[idx];
    const res = gridAdd(this.loadout.backpack, { ...item });
    if (res.ok) {
      container.loot.splice(idx, 1);
      if (this.audio) this.audio.pickup();
      return true;
    }
    if (res.leftover < item.count) item.count = res.leftover;
    return false;
  }

  discardBackpackItem(index) {
    if (index < 0 || index >= this.loadout.backpack.cells.length) return false;
    if (!this.loadout.backpack.cells[index]) return false;
    this.loadout.backpack.cells[index] = null;
    return true;
  }

  updateExtraction(dt) {
    const ex = this.nearestExtraction;
    const holding = this.interactHeld;
    if (ex && holding && this.phase === 'playing') {
      this.phase = 'extracting';
      this.activeExtractionId = ex.id;
      this.extractionProgress += dt * 1000 / ex.holdMs;
      if (this.extractionProgress >= 1) {
        this.extractionProgress = 1;
        this.handleExtracted();
        return;
      }
    } else if (this.phase === 'extracting') {
      if (!ex || ex.id !== this.activeExtractionId || !holding) {
        this.extractionProgress = Math.max(0, this.extractionProgress - dt * 0.6);
        if (this.extractionProgress <= 0) {
          this.phase = 'playing';
          this.activeExtractionId = null;
        }
      } else {
        this.extractionProgress = clamp(this.extractionProgress + dt * 1000 / ex.holdMs, 0, 1);
        if (this.extractionProgress >= 1) {
          this.handleExtracted();
          return;
        }
      }
    }
    if (this.phase === 'extracting' && this.extractionProgress > 0) {
      if (this.elapsedMs - this._lastExtractTick > 260) {
        this._lastExtractTick = this.elapsedMs;
        if (this.audio) this.audio.extractTick();
      }
    }
  }

  handleExtracted() {
    if (this.phase === 'extracted' || this.phase === 'dead') return;
    this.phase = 'extracted';
    this.extractionProgress = 1;
    this.result = {
      outcome: 'extracted',
      broughtOut: collectCarried(this.loadout),
      lost: [],
      moneyGained: 0,
      kills: this.kills,
      durationMs: this.elapsedMs,
      loadout: this.loadout
    };
    if (this.audio) this.audio.win();
    this.onResult?.(this.result);
  }

  handleDeath() {
    if (this.phase === 'extracted' || this.phase === 'dead') return;
    this.phase = 'dead';
    this.result = {
      outcome: 'dead',
      broughtOut: [],
      lost: collectCarried(this.loadout),
      moneyGained: 0,
      kills: this.kills,
      durationMs: this.elapsedMs,
      loadout: this.loadout
    };
    if (this.audio) this.audio.lose();
    this.onResult?.(this.result);
  }

  updateProjectiles(dt) {
    for (const p of this.projectiles) {
      const step = Math.hypot(p.dx, p.dy) * BULLET_SPEED * dt;
      p.x += p.dx * step;
      p.y += p.dy * step;
      p.traveled += step;
      p.life -= dt;
      if (p.traveled >= p.range || circleHitsMap(this.map, p.x, p.y, 0.05)) p.life = 0;
    }
    this.projectiles = this.projectiles.filter(p => p.life > 0);
    this.particles.update(dt);
    this.floatTexts = this.floatTexts.filter(f => this.elapsedMs - f.born < 900);
  }

  updateEffects(dt) {
    this.hurtFlash = Math.max(0, this.hurtFlash - dt * 2.2);
    this.hitMarker = Math.max(0, this.hitMarker - dt * 4);
  }

  spawnBlood(x, y) {
    this.particles.burst(x, y, 10, {
      speed: [0.6, 2.0], life: [0.25, 0.6], size: [0.05, 0.13],
      colors: ['#a01818', '#d83a3a', '#7a1212'], drag: 2
    });
  }

  addFloat(x, y, text, color = '#ffffff') {
    this.floatTexts.push({ id: this.floatId++, x, y, text, color, born: this.elapsedMs });
  }

  getHud() {
    const w = this.currentWeapon;
    const def = w ? itemDef(w.defId) : null;
    const ex = this.activeExtractionId
      ? this.extractions.find(e => e.id === this.activeExtractionId)
      : this.nearestExtraction;
    return {
      hp: Math.round(this.hp),
      maxHp: this.maxHp,
      armor: Math.round(this.armor),
      armorMax: this.armorMax,
      helmet: !!this.loadout.helmet,
      weaponName: def?.name ?? '空手',
      mag: w?.mag ?? 0,
      magSize: def?.magSize ?? 0,
      reserveAmmo: def ? gridCount(this.loadout.backpack, def.ammoType) : 0,
      reloading: this.reloadTimer > 0,
      reloadProgress: this.reloadTimer > 0 ? 1 - this.reloadTimer / Math.max(0.001, this.reloadDuration) : 0,
      phase: this.phase,
      extractionLabel: ex?.label ?? null,
      extractionProgress: this.extractionProgress,
      prompt: this.prompt,
      kills: this.kills,
      bagUsed: gridUsed(this.loadout.backpack),
      bagTotal: this.loadout.backpack.cols * this.loadout.backpack.rows,
      elapsedMs: this.elapsedMs,
      weaponSlots: this.loadout.weapons.map((it, i) => it
        ? { index: i, defId: it.defId, name: itemDef(it.defId)?.name ?? it.defId, mag: it.mag ?? 0, active: i === this.currentSlot }
        : null),
      medCount: this.countMeds(),
      enemyAlive: this.enemies.filter(e => e.state !== 'dead').length,
      enemyTotal: this.enemies.length,
      props: {
        px: this.px, py: this.py, angle: this.angle, difficulty: this.difficulty,
        containers: this.containers.length, extractions: this.extractions.length
      }
    };
  }

  // ---- Rendering ----
  render(ctx, alpha = 1, _frameDt = 0) {
    const a = this.paused ? 1 : alpha;
    const ui = new CanvasUI(ctx, VIEW_W, VIEW_H);
    const cam = this.camera;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#161c15';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);

    const pRx = lerp(this.prevPx, this.px, a);
    const pRy = lerp(this.prevPy, this.py, a);
    const bounds = cam.visibleBounds(VIEW_W, VIEW_H, a);
    const t = this.elapsedMs / 1000;

    ctx.save();
    cam.apply(ctx, a);
    this.map.render(ctx, cam, VIEW_W, VIEW_H);

    // extraction zones
    const pulse = 0.5 + 0.5 * Math.sin(this.elapsedMs / 260);
    for (const ex of this.extractions) {
      if (!ex.active) continue;
      ctx.save();
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, ex.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(110, 220, 110, ${0.07 + 0.05 * pulse})`;
      ctx.fill();
      ctx.lineWidth = 0.07;
      ctx.strokeStyle = 'rgba(150, 235, 140, 0.85)';
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ex.x, ex.y, 0.28 + 0.1 * pulse, 0, Math.PI * 2);
      ctx.lineWidth = 0.05;
      ctx.strokeStyle = 'rgba(205, 250, 185, 0.9)';
      ctx.stroke();
      ctx.restore();
    }

    // containers
    const nearId = this.nearestContainer?.id ?? null;
    for (const c of this.containers) {
      if (c.x < bounds.x0 - 1 || c.x > bounds.x1 + 1 || c.y < bounds.y0 - 1 || c.y > bounds.y1 + 1) continue;
      drawContainer(ctx, c, { time: t, near: c.id === nearId });
    }

    // aim ray
    {
      const dx = Math.cos(this.angle);
      const dy = Math.sin(this.angle);
      const len = Math.min(5, raycastMap(this.map, this.px, this.py, dx, dy, 5, 0.1));
      ctx.save();
      ctx.strokeStyle = 'rgba(240,245,225,0.22)';
      ctx.lineWidth = 0.035;
      ctx.setLineDash([0.18, 0.16]);
      ctx.beginPath();
      ctx.moveTo(pRx + dx * 0.5, pRy + dy * 0.5);
      ctx.lineTo(pRx + dx * len, pRy + dy * len);
      ctx.stroke();
      ctx.restore();
    }

    // enemies
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      const ex = lerp(e.prevX, e.x, a);
      const ey = lerp(e.prevY, e.y, a);
      if (ex < bounds.x0 - 1 || ex > bounds.x1 + 1 || ey < bounds.y0 - 1 || ey > bounds.y1 + 1) continue;
      const sheet = getCharacterSheet(e.level >= 2 ? 'elite' : 'enemy');
      const moving = Math.hypot(e.moveDirX, e.moveDirY) > 0.01;
      const frame = moving ? Math.floor(this.elapsedMs / 110 + e.id) % 4 : 0;
      ctx.fillStyle = 'rgba(10,14,10,0.35)';
      ctx.beginPath();
      ctx.ellipse(ex, ey + 0.28, 0.36, 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
      sheet.drawFrame(ctx, frame, ex, ey, { size: 1.05, angle: e.angle });
      if (e.hurtTimer > 0) {
        ctx.save();
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 0.05;
        ctx.beginPath();
        ctx.arc(ex, ey, 0.44, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      if (e.muzzleTimer > 0) {
        ctx.fillStyle = '#ffe28a';
        ctx.beginPath();
        ctx.arc(ex + Math.cos(e.angle) * 0.62, ey + Math.sin(e.angle) * 0.62, 0.13, 0, Math.PI * 2);
        ctx.fill();
      }
      if (e.hp < e.maxHp || e.state === 'engage') {
        const wbar = 0.84;
        const ratio = clamp(e.hp / e.maxHp, 0, 1);
        ctx.fillStyle = 'rgba(10,12,10,0.7)';
        ctx.fillRect(ex - wbar / 2, ey - 0.68, wbar, 0.1);
        ctx.fillStyle = e.level >= 2 ? '#e0a83a' : '#d9534f';
        ctx.fillRect(ex - wbar / 2 + 0.015, ey - 0.665, (wbar - 0.03) * ratio, 0.07);
      }
    }

    // auto-aim marker (touch)
    if (this.aimTarget && this.aimTarget.state !== 'dead') {
      const ax = lerp(this.aimTarget.prevX, this.aimTarget.x, a);
      const ay = lerp(this.aimTarget.prevY, this.aimTarget.y, a);
      const s = 0.5;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,210,74,0.85)';
      ctx.lineWidth = 0.06;
      ctx.beginPath();
      ctx.moveTo(ax - s, ay - s + 0.15); ctx.lineTo(ax - s, ay - s); ctx.lineTo(ax - s + 0.15, ay - s);
      ctx.moveTo(ax + s - 0.15, ay - s); ctx.lineTo(ax + s, ay - s); ctx.lineTo(ax + s, ay - s + 0.15);
      ctx.moveTo(ax + s, ay + s - 0.15); ctx.lineTo(ax + s, ay + s); ctx.lineTo(ax + s - 0.15, ay + s);
      ctx.moveTo(ax - s + 0.15, ay + s); ctx.lineTo(ax - s, ay + s); ctx.lineTo(ax - s, ay + s - 0.15);
      ctx.stroke();
      ctx.restore();
    }

    // player
    ctx.fillStyle = 'rgba(10,14,10,0.4)';
    ctx.beginPath();
    ctx.ellipse(pRx, pRy + 0.3, 0.38, 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    getCharacterSheet('player').drawFrame(ctx, this.playerAnim.frame, pRx, pRy, { size: 1.08, angle: this.angle });
    if (this.muzzleTimer > 0) {
      ctx.fillStyle = '#fff0b0';
      ctx.beginPath();
      ctx.arc(pRx + Math.cos(this.angle) * 0.64, pRy + Math.sin(this.angle) * 0.64, 0.15, 0, Math.PI * 2);
      ctx.fill();
    }
    if (this.reloadTimer > 0) {
      const prog = 1 - this.reloadTimer / Math.max(0.001, this.reloadDuration);
      ctx.save();
      ctx.strokeStyle = '#f0d46a';
      ctx.lineWidth = 0.07;
      ctx.beginPath();
      ctx.arc(pRx, pRy, 0.52, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
      ctx.stroke();
      ctx.restore();
    }

    // projectiles (tracers)
    for (const p of this.projectiles) {
      const tailX = p.x - p.dx * 0.7;
      const tailY = p.y - p.dy * 0.7;
      ctx.save();
      ctx.strokeStyle = p.fromPlayer ? 'rgba(255,232,150,0.85)' : 'rgba(255,120,90,0.85)';
      ctx.lineWidth = 0.045;
      ctx.beginPath();
      ctx.moveTo(tailX, tailY);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      ctx.restore();
    }

    // particles
    ctx.save();
    this.particles.render(ctx);
    ctx.restore();

    ctx.restore();

    // ---- Screen space ----
    if (this.hurtFlash > 0) {
      ctx.fillStyle = `rgba(190, 30, 30, ${Math.min(0.45, this.hurtFlash * 0.32)})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (this.phase === 'playing' && this.hp / this.maxHp < 0.3) {
      const lv = 0.05 + 0.05 * Math.sin(this.elapsedMs / 180);
      ctx.fillStyle = `rgba(160, 20, 20, ${lv})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }

    // extraction labels
    for (const ex of this.extractions) {
      if (!ex.active) continue;
      const s = cam.worldToScreen(ex.x, ex.y, a);
      if (s.x > -40 && s.x < VIEW_W + 40 && s.y > -20 && s.y < VIEW_H + 20) {
        ui.text(ex.label, s.x, s.y - 48, { size: 9, align: 'center', color: 'rgba(180,240,170,0.92)' });
      }
    }

    // floating texts
    for (const f of this.floatTexts) {
      const age = (this.elapsedMs - f.born) / 900;
      const s = cam.worldToScreen(f.x, f.y, a);
      ctx.save();
      ctx.globalAlpha = clamp(1 - age, 0, 1);
      ui.text(f.text, s.x, s.y - 22 - age * 20, { size: 11, align: 'center', color: f.color });
      ctx.restore();
    }

    this.drawHud(ctx, ui, a);
  }

  drawHud(ctx, ui, a) {
    const touchMode = !!(this.touch && this.touch.enabled);
    const weapon = this.currentWeapon;
    const def = weapon ? itemDef(weapon.defId) : null;

    // Health panel
    ui.panel(10, 10, 172, 56, { fill: 'rgba(16,22,16,0.72)' });
    ui.text('生命', 18, 21, { size: 10, color: '#cfe0c0' });
    const hpRatio = this.hp / this.maxHp;
    const hpColor = hpRatio > 0.5 ? '#6fbf5a' : hpRatio > 0.25 ? '#e0a83a' : '#d9534f';
    ui.bar(48, 15, 92, 11, hpRatio, { color: hpColor });
    ui.text(`${Math.ceil(this.hp)}/${this.maxHp}`, 176, 21, { size: 10, align: 'right' });
    ui.text('护甲', 18, 38, { size: 10, color: '#cfe0ee' });
    if (this.armorMax > 0) {
      ui.bar(48, 32, 92, 11, this.armor / this.armorMax, { color: '#4a90d9' });
      ui.text(`${Math.ceil(this.armor)}/${this.armorMax}`, 176, 38, { size: 10, align: 'right' });
    } else {
      ui.bar(48, 32, 92, 11, 0, { color: '#4a90d9' });
      ui.text('无', 176, 38, { size: 10, align: 'right', color: '#8a9382' });
    }
    ui.text(this.loadout.helmet ? '头盔 已装备' : '头盔 无', 18, 55, { size: 9, color: this.loadout.helmet ? '#bfe6a0' : '#87907f' });

    // Weapon panel
    const wx = 10;
    const wy = touchMode ? 70 : 294;
    const ww = 186;
    const wh = 56;
    ui.panel(wx, wy, ww, wh, { fill: 'rgba(16,22,16,0.72)' });
    ui.text(def ? def.name : '空手', wx + 8, wy + 11, { size: 11 });
    const meds = this.countMeds();
    ui.text(`药×${meds}  包${gridUsed(this.loadout.backpack)}/${this.loadout.backpack.cols * this.loadout.backpack.rows}`, wx + ww - 8, wy + 11, {
      size: 9, align: 'right', color: meds > 0 ? '#bfe6a0' : '#7d8676'
    });
    if (def && weapon) {
      const reserve = gridCount(this.loadout.backpack, def.ammoType);
      const low = (weapon.mag ?? 0) <= def.magSize * 0.25;
      ui.text(`${weapon.mag ?? 0}`, wx + 10, wy + 28, { size: 16, color: low ? '#ff8a8a' : '#ffffff' });
      ui.text(`/ ${reserve}`, wx + 48, wy + 29, { size: 11, color: '#c7d2bd' });
      if (this.reloadTimer > 0) {
        ui.text('换弹中', wx + ww - 8, wy + 24, { size: 9, align: 'right', color: '#f0d46a' });
        const prog = 1 - this.reloadTimer / Math.max(0.001, this.reloadDuration);
        ui.bar(wx + 104, wy + 28, ww - 112, 7, prog, { color: '#f0d46a' });
      }
    } else {
      ui.text('未携带武器', wx + 10, wy + 28, { size: 10, color: '#8a9382' });
    }
    for (let i = 0; i < 4; i++) {
      const it = this.loadout.weapons[i];
      const sx = wx + 8 + i * 44;
      const sy = wy + wh - 17;
      const sw = 40;
      const sh = 13;
      const active = i === this.currentSlot;
      ctx.save();
      ctx.fillStyle = active ? 'rgba(110,160,80,0.55)' : it ? 'rgba(60,72,54,0.6)' : 'rgba(30,36,30,0.55)';
      ctx.fillRect(sx, sy, sw, sh);
      ctx.strokeStyle = active ? '#dff0c0' : 'rgba(150,165,135,0.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(sx + 0.5, sy + 0.5, sw - 1, sh - 1);
      ctx.restore();
      const label = it ? `${i + 1} ${(itemDef(it.defId)?.name || '').split(' ')[0]}` : `${i + 1} —`;
      ui.text(label, sx + sw / 2, sy + sh / 2 + 0.5, { size: 8, align: 'center', color: it ? '#eef5df' : '#6e7868', shadow: false });
    }

    // Minimap
    const mw = this.map.width * 3;
    const mh = this.map.height * 3;
    const mx = VIEW_W - 10 - mw;
    const my = 10;
    ui.panel(mx - 3, my - 3, mw + 6, mh + 6, { fill: 'rgba(12,17,12,0.82)', stroke: 'rgba(140,170,120,0.5)', radius: 3 });
    ctx.save();
    ctx.translate(mx, my);
    for (let ty = 0; ty < this.map.height; ty++) {
      for (let tx = 0; tx < this.map.width; tx++) {
        const cfg = this.map.tileConfig(this.map.tileId(tx, ty));
        if (!cfg) continue;
        if (cfg.kind === 'wall') {
          ctx.fillStyle = 'rgba(125,138,116,0.85)';
          ctx.fillRect(tx * 3, ty * 3, 3, 3);
        } else if (cfg.kind === 'cover') {
          ctx.fillStyle = 'rgba(138,116,74,0.9)';
          ctx.fillRect(tx * 3, ty * 3, 3, 3);
        }
      }
    }
    for (const ex of this.extractions) {
      if (!ex.active) continue;
      ctx.fillStyle = '#7fe07a';
      ctx.fillRect(Math.floor(ex.x * 3) - 2, Math.floor(ex.y * 3) - 2, 5, 5);
    }
    for (const c of this.containers) {
      if (c.searched) continue;
      ctx.fillStyle = '#f0d46a';
      ctx.fillRect(Math.floor(c.x * 3) - 1, Math.floor(c.y * 3) - 1, 2, 2);
    }
    for (const e of this.enemies) {
      if (e.state === 'dead') continue;
      ctx.fillStyle = e.state === 'engage' ? '#ff5a4a' : e.level >= 2 ? '#e08a5a' : '#d9534f';
      ctx.fillRect(Math.floor(e.x * 3) - 1, Math.floor(e.y * 3) - 1, 2, 2);
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.floor(this.px * 3) - 1, Math.floor(this.py * 3) - 1, 3, 3);
    ctx.restore();

    // kills / time / bag
    if (touchMode) {
      ui.text(`击杀 ${this.kills} · ${formatDuration(this.elapsedMs)} · 包${gridUsed(this.loadout.backpack)}/${this.loadout.backpack.cols * this.loadout.backpack.rows}`, VIEW_W / 2, 13, {
        size: 9, align: 'center', color: '#e8f0dc'
      });
    } else {
      ui.text(`击杀 ${this.kills}`, VIEW_W - 10, my + mh + 15, { size: 9, align: 'right', color: '#e8f0dc' });
      ui.text(`${formatDuration(this.elapsedMs)} · 包${gridUsed(this.loadout.backpack)}/${this.loadout.backpack.cols * this.loadout.backpack.rows}`, VIEW_W - 10, my + mh + 27, {
        size: 9, align: 'right', color: '#c7d2bd'
      });
    }

    // prompt
    const promptY = touchMode ? 42 : 336;
    if (this.prompt) {
      const tw = ui.textWidth(this.prompt, 11);
      ui.panel(VIEW_W / 2 - tw / 2 - 10, promptY - 10, tw + 20, 20, { fill: 'rgba(14,20,14,0.78)', stroke: 'rgba(190,225,160,0.55)', radius: 4 });
      ui.text(this.prompt, VIEW_W / 2, promptY + 0.5, { size: 11, align: 'center', color: '#f3f7e6' });
    }

    // extraction progress bar
    if (this.phase === 'extracting' || this.extractionProgress > 0) {
      const ebY = touchMode ? 64 : 70;
      const ex = this.activeExtractionId ? this.extractions.find(x => x.id === this.activeExtractionId) : null;
      const label = `${ex?.label ?? '撤离'} ${Math.round(this.extractionProgress * 100)}%`;
      ui.panel(VIEW_W / 2 - 112, ebY - 12, 224, 24, { fill: 'rgba(14,20,14,0.82)', stroke: 'rgba(150,225,140,0.6)', radius: 4 });
      ui.bar(VIEW_W / 2 - 104, ebY - 5, 208, 11, this.extractionProgress, { color: '#76d06a' });
      ui.text(label, VIEW_W / 2, ebY + 0.5, { size: 9, align: 'center', color: '#ffffff' });
    }

    if (!touchMode) {
      ui.text('WASD 移动 · 左键 射击 · R 换弹 · 1-4/滚轮 切枪 · E 交互/撤离 · Q 药品 · Tab 背包 · Esc 暂停', VIEW_W / 2, VIEW_H - 9, {
        size: 8, align: 'center', color: 'rgba(225,235,215,0.6)'
      });
      if (this.input.mouse.inside && this.phase === 'playing') {
        const cx = this.input.mouse.x;
        const cy = this.input.mouse.y;
        ctx.save();
        ctx.strokeStyle = 'rgba(240,246,228,0.9)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(cx - 9, cy); ctx.lineTo(cx - 3, cy);
        ctx.moveTo(cx + 3, cy); ctx.lineTo(cx + 9, cy);
        ctx.moveTo(cx, cy - 9); ctx.lineTo(cx, cy - 3);
        ctx.moveTo(cx, cy + 3); ctx.lineTo(cx, cy + 9);
        ctx.stroke();
        ctx.fillStyle = 'rgba(240,246,228,0.9)';
        ctx.fillRect(cx - 1, cy - 1, 2, 2);
        if (this.hitMarker > 0) {
          const s = 6 + (1 - this.hitMarker) * 4;
          ctx.strokeStyle = `rgba(255,220,90,${this.hitMarker})`;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx - s, cy - s); ctx.lineTo(cx - s / 2, cy - s / 2);
          ctx.moveTo(cx + s, cy - s); ctx.lineTo(cx + s / 2, cy - s / 2);
          ctx.moveTo(cx - s, cy + s); ctx.lineTo(cx - s / 2, cy + s / 2);
          ctx.moveTo(cx + s, cy + s); ctx.lineTo(cx + s / 2, cy + s / 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    } else {
      const icons = this.icons || {};
      const hasIcon = id => id === 'interact'
        ? (iconReady(icons.interact) || iconReady(icons.search))
        : iconReady(icons[id]);
      this.touch.draw(ctx, ui, { hasIcon });
      this.drawTouchIconButtons(ctx);
    }
    void a;
  }

  drawTouchIconButtons(ctx) {
    const icons = this.icons || {};
    const drawArt = (img, sx, sy, sw, sh, dx, dy, dw, dh) => {
      ctx.save();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh);
      ctx.restore();
    };

    for (const b of this.touch.buttons) {
      if (b.id === 'fire') {
        if (!iconReady(icons.fire)) continue;
        const size = (b.r + 1) * 2 * 1.2;
        drawArt(icons.fire, 0, 0, 128, 128, b.x - size / 2, b.y - size / 2, size, size);
      } else if (b.id === 'interact') {
        if (this.touchInteractMode === 'search' && iconReady(icons.search)) {
          const h = b.r * 1.8;
          const w = h * (78 / 94);
          drawArt(icons.search, 14, 20, 78, 94, b.x - w / 2, b.y - h / 2, w, h);
        } else if (iconReady(icons.interact)) {
          const size = (b.r + 1) * 2;
          drawArt(icons.interact, 0, 0, 128, 128, b.x - size / 2, b.y - size / 2, size, size);
        }
      } else if (iconReady(icons[b.id])) {
        const size = (b.r + 1) * 2 * 1.25;
        drawArt(icons[b.id], 0, 0, 128, 128, b.x - size / 2, b.y - size / 2, size, size);
      }
    }
  }
}
