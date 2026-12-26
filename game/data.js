// 缄默地带 | Silent Sector — data tables based on the 1.0 spec tuned baseline.

export const RARITY_COLORS = {
  common: '#6c7462',
  uncommon: '#2b9b4c',
  rare: '#2b78d8',
  epic: '#a044e0'
};

const WEAPONS = {
  w_pistol: {
    id: 'w_pistol', name: 'M9 手枪', kind: 'weapon', rarity: 'common', price: 400,
    damage: 30, fireRate: 300, magSize: 12, reloadMs: 1100, spread: 0.008, automatic: false,
    range: 22, recoil: 0.028, moveMult: 1, ammoType: 'a_9mm', stack: 1,
    desc: '可靠的制式手枪，单发伤害高、后坐力小。'
  },
  w_smg: {
    id: 'w_smg', name: 'MPX 冲锋枪', kind: 'weapon', rarity: 'uncommon', price: 1200,
    damage: 20, fireRate: 850, magSize: 30, reloadMs: 1600, spread: 0.03, automatic: true,
    range: 14, recoil: 0.016, moveMult: 0.96, ammoType: 'a_9mm', stack: 1,
    desc: '高射速冲锋枪，近距离火力压制，与手枪共用 9mm 弹药。'
  },
  w_rifle: {
    id: 'w_rifle', name: 'AK-74 突击步枪', kind: 'weapon', rarity: 'rare', price: 2800,
    damage: 38, fireRate: 600, magSize: 30, reloadMs: 2000, spread: 0.02, automatic: true,
    range: 30, recoil: 0.03, moveMult: 0.9, ammoType: 'a_545', stack: 1,
    desc: '中远距离主力步枪，单发伤害最高，使用 5.45 步枪弹。'
  },
  w_shotgun: {
    id: 'w_shotgun', name: 'M870 霰弹枪', kind: 'weapon', rarity: 'uncommon', price: 1600,
    damage: 16, pellets: 8, fireRate: 70, magSize: 6, reloadMs: 2400, spread: 0.1, automatic: false,
    range: 12, recoil: 0.07, moveMult: 0.92, ammoType: 'a_12g', stack: 1,
    desc: '每枪 8 颗弹丸，近距离毁灭性火力，使用 12 号霰弹。'
  }
};

const ITEMS = {
  a_9mm: {
    id: 'a_9mm', name: '9mm 子弹', kind: 'ammo', rarity: 'common', price: 3, stack: 60,
    ammoType: 'a_9mm', icon: '9', desc: '手枪与冲锋枪通用弹药。'
  },
  a_545: {
    id: 'a_545', name: '5.45 步枪弹', kind: 'ammo', rarity: 'uncommon', price: 6, stack: 60,
    ammoType: 'a_545', icon: '5', desc: '突击步枪弹药，穿透力较强。'
  },
  a_12g: {
    id: 'a_12g', name: '12号霰弹', kind: 'ammo', rarity: 'common', price: 6, stack: 30,
    ammoType: 'a_12g', icon: '12', desc: '霰弹枪弹药，近距离毁灭性火力。'
  },
  armor_light: {
    id: 'armor_light', name: '轻型防弹衣', kind: 'armor', rarity: 'uncommon', price: 800, stack: 1,
    armor: 50, icon: '甲', desc: '提供 50 点护甲，每击吸收 65% 伤害直到耗尽。'
  },
  armor_heavy: {
    id: 'armor_heavy', name: '重型防弹衣', kind: 'armor', rarity: 'rare', price: 1800, stack: 1,
    armor: 110, icon: '甲', desc: '提供 110 点护甲，大幅提高生存能力。'
  },
  helmet_basic: {
    id: 'helmet_basic', name: '战术头盔', kind: 'helmet', rarity: 'uncommon', price: 300, stack: 1,
    armor: 30, icon: '盔', desc: '装备后额外减免 15% 生命伤害。'
  },
  med_bandage: {
    id: 'med_bandage', name: '绷带', kind: 'med', rarity: 'common', price: 40, stack: 5,
    heal: 25, icon: '绷', desc: '回复 25 点生命，使用快捷（Q）。'
  },
  med_kit: {
    id: 'med_kit', name: '急救包', kind: 'med', rarity: 'rare', price: 110, stack: 3,
    heal: 70, icon: '急', desc: '回复 70 点生命，使用快捷（Q）。'
  },
  val_goldbar: {
    id: 'val_goldbar', name: '金条', kind: 'valuable', rarity: 'epic', price: 5000, stack: 1,
    icon: '金', desc: '硬通货，撤离后可卖高价。'
  },
  val_watch: {
    id: 'val_watch', name: '古董手表', kind: 'valuable', rarity: 'rare', price: 1200, stack: 1,
    icon: '表', desc: '值钱的旧时代手表。'
  },
  val_drive: {
    id: 'val_drive', name: '加密硬盘', kind: 'valuable', rarity: 'epic', price: 3500, stack: 1,
    icon: '盘', desc: '存有机密数据，黑市买家出价很高。'
  },
  val_cash: {
    id: 'val_cash', name: '成捆现金', kind: 'valuable', rarity: 'uncommon', price: 400, stack: 5,
    icon: '₽', desc: '旧货币，仍有人收。'
  },
  mat_parts: {
    id: 'mat_parts', name: '枪械零件', kind: 'material', rarity: 'common', price: 180, stack: 10,
    icon: '件', desc: '可出售，后续版本用于改装。'
  }
};

export const ALL_ITEMS = { ...WEAPONS, ...ITEMS };

export function itemDef(id) {
  return ALL_ITEMS[id] || null;
}

export function maxStack(def) {
  if (!def) return 1;
  if (typeof def.stack === 'number') return def.stack;
  return def.kind === 'weapon' || def.kind === 'armor' || def.kind === 'helmet' ? 1 : 99;
}

let uidCounter = 0;
export function newUid(prefix = 'i') {
  uidCounter += 1;
  return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function makeItem(defId, count = 1, fullMag = false) {
  const def = itemDef(defId);
  if (!def) throw new Error(`Unknown item: ${defId}`);
  const stack = maxStack(def);
  const item = { uid: newUid(), defId, count: Math.max(1, Math.min(count, stack)) };
  if (fullMag && def.kind === 'weapon') item.mag = def.magSize;
  return item;
}

export function clone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function makeGrid(cols, rows) {
  return { cols, rows, cells: new Array(cols * rows).fill(null) };
}

/** Insert a stack into a grid using stack merging (1 stack = 1 cell, like the 1.0 spec baseline). */
export function gridAdd(grid, item) {
  const def = itemDef(item.defId);
  if (!def) return { ok: false, leftover: item.count };
  const stack = maxStack(def);
  let remaining = item.count;
  if (stack > 1) {
    for (let i = 0; i < grid.cells.length && remaining > 0; i++) {
      const cell = grid.cells[i];
      if (!cell || cell.defId !== item.defId) continue;
      const room = stack - cell.count;
      if (room <= 0) continue;
      const add = Math.min(room, remaining);
      cell.count += add;
      remaining -= add;
    }
  }
  while (remaining > 0) {
    const idx = grid.cells.findIndex(c => c === null);
    if (idx === -1) break;
    const add = Math.min(stack, remaining);
    grid.cells[idx] = { ...item, count: add };
    remaining -= add;
    if (stack <= 1) break;
  }
  return { ok: remaining === 0, leftover: remaining };
}

export function gridCount(grid, defId) {
  return grid.cells.reduce((n, cell) => n + (cell && cell.defId === defId ? cell.count : 0), 0);
}

export function gridRemove(grid, defId, count) {
  let remaining = count;
  for (let i = 0; i < grid.cells.length && remaining > 0; i++) {
    const cell = grid.cells[i];
    if (!cell || cell.defId !== defId) continue;
    const take = Math.min(cell.count, remaining);
    cell.count -= take;
    remaining -= take;
    if (cell.count <= 0) grid.cells[i] = null;
  }
  return count - remaining;
}

export function gridUsed(grid) {
  return grid.cells.filter(Boolean).length;
}

/** Insert into unlimited stash array (merging stacks first). */
export function stashAddArray(stash, item) {
  const def = itemDef(item.defId);
  if (!def) return { ok: false, leftover: item.count };
  const stack = maxStack(def);
  let remaining = item.count;
  if (stack > 1) {
    for (const st of stash) {
      if (st.defId !== item.defId) continue;
      const room = stack - st.count;
      if (room <= 0) continue;
      const add = Math.min(room, remaining);
      st.count += add;
      remaining -= add;
      if (remaining <= 0) break;
    }
  }
  while (remaining > 0) {
    const add = Math.min(stack, remaining);
    stash.push({ ...item, uid: newUid('s'), count: add });
    remaining -= add;
    if (stack <= 1) break;
  }
  return { ok: remaining === 0, leftover: remaining };
}

export function stashAdd(state, item) {
  return stashAddArray(state.stash, item);
}

export function sellPrice(def) {
  return Math.max(1, Math.round(def.price * 0.6));
}

export function formatMoney(n) {
  return '₽' + Math.round(n).toLocaleString('en-US');
}

export function formatDuration(ms) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  const ss = String(s % 60).padStart(2, '0');
  return `${m}:${ss}`;
}

export function itemLabel(stack) {
  const def = itemDef(stack.defId);
  return def ? def.name : stack.defId;
}

export function itemIcon(stack) {
  const def = itemDef(stack.defId);
  if (!def) return '?';
  if (def.icon) return def.icon;
  return '枪';
}

// ---- Loot tables (1.0 spec tuned weights / amounts) ----
export const CONTAINER_LABELS = {
  crate: '物资箱',
  cabinet: '文件柜',
  locker: '武器柜',
  corpse: '阵亡士兵尸体',
  safe: '加密保险箱'
};

export const LOOT_TABLES = {
  crate: [
    { defId: 'mat_parts', weight: 22, min: 1, max: 2 },
    { defId: 'a_9mm', weight: 28, min: 12, max: 30 },
    { defId: 'a_12g', weight: 16, min: 6, max: 16 },
    { defId: 'med_bandage', weight: 20, min: 1, max: 3 },
    { defId: 'val_cash', weight: 10, min: 1, max: 2 },
    { defId: 'val_watch', weight: 4, min: 1, max: 1 },
    { defId: 'a_545', weight: 12, min: 12, max: 30 }
  ],
  cabinet: [
    { defId: 'val_cash', weight: 24, min: 1, max: 3 },
    { defId: 'val_watch', weight: 14, min: 1, max: 1 },
    { defId: 'val_drive', weight: 6, min: 1, max: 1 },
    { defId: 'med_kit', weight: 18, min: 1, max: 2 },
    { defId: 'med_bandage', weight: 24, min: 1, max: 3 },
    { defId: 'mat_parts', weight: 14, min: 1, max: 2 }
  ],
  locker: [
    { defId: 'w_smg', weight: 16, min: 1, max: 1 },
    { defId: 'w_shotgun', weight: 12, min: 1, max: 1 },
    { defId: 'w_rifle', weight: 6, min: 1, max: 1 },
    { defId: 'armor_light', weight: 14, min: 1, max: 1 },
    { defId: 'helmet_basic', weight: 14, min: 1, max: 1 },
    { defId: 'a_545', weight: 20, min: 20, max: 40 },
    { defId: 'a_9mm', weight: 22, min: 20, max: 40 }
  ],
  corpse: [
    { defId: 'a_9mm', weight: 28, min: 10, max: 24 },
    { defId: 'a_545', weight: 20, min: 12, max: 28 },
    { defId: 'med_bandage', weight: 22, min: 1, max: 3 },
    { defId: 'val_cash', weight: 16, min: 1, max: 2 },
    { defId: 'w_pistol', weight: 14, min: 1, max: 1 },
    { defId: 'armor_light', weight: 10, min: 1, max: 1 },
    { defId: 'mat_parts', weight: 10, min: 1, max: 1 }
  ],
  safe: [
    { defId: 'val_goldbar', weight: 30, min: 1, max: 1 },
    { defId: 'val_drive', weight: 34, min: 1, max: 1 },
    { defId: 'val_watch', weight: 36, min: 1, max: 2 }
  ]
};

export function randInt(min, max, rand = Math.random) {
  return min + Math.floor(rand() * (max - min + 1));
}

export function weightedPick(table, rand = Math.random) {
  const total = table.reduce((s, e) => s + e.weight, 0);
  let roll = rand() * total;
  for (const entry of table) {
    roll -= entry.weight;
    if (roll <= 0) return entry;
  }
  return table[table.length - 1];
}

export function rollContainerLoot(container, rand = Math.random) {
  if (container.loot) return container.loot;
  const table = LOOT_TABLES[container.kind] || LOOT_TABLES.crate;
  const rolls = container.kind === 'safe' ? randInt(1, 2, rand)
    : container.kind === 'locker' ? randInt(1, 3, rand)
      : randInt(3, 4, rand);
  const loot = [];
  for (let i = 0; i < rolls; i++) {
    const entry = weightedPick(table, rand);
    const def = itemDef(entry.defId);
    const count = randInt(entry.min, entry.max, rand);
    const item = makeItem(entry.defId, count, def?.kind === 'weapon');
    loot.push(item);
  }
  container.loot = loot;
  container.searched = true;
  return loot;
}

/** Kill drop table (1.0 spec tuned). */
export function rollCorpseLoot(level, rand = Math.random) {
  const loot = [];
  loot.push(makeItem('val_cash', randInt(1, level >= 2 ? 3 : 2, rand)));
  if (rand() < 0.9) loot.push(makeItem(level >= 2 ? 'a_545' : 'a_9mm', randInt(12, 24, rand)));
  if (rand() < 0.35) loot.push(makeItem('med_bandage', randInt(1, 2, rand)));
  if (rand() < 0.15) loot.push(makeItem('med_kit', 1));
  if (level >= 2 && rand() < 0.18) loot.push(makeItem('armor_light', 1));
  return loot;
}

// ---- Enemy config (1.0 spec tuned baseline) ----
export const ENEMY_CFG = {
  easy: {
    hp1: 70, hp2: 95,
    dmg1: 7, dmg2: 9,
    cd1: [1.3, 2], cd2: [1, 1.5],
    hitBase: 0.56, hitDist: 0.05, hitMove: 0.15, hitMin: 0.08, hitMax: 0.5, eliteBonus: 0.05,
    react1: 0.8, react2: 0.7,
    first: [0.7, 0.4],
    speed1: 1.5, speed2: 1.75,
    viewDist: 11, senseDist: 3.2, viewHalf: Math.PI / 3
  },
  normal: {
    hp1: 80, hp2: 110,
    dmg1: 9, dmg2: 11,
    cd1: [0.9, 1.5], cd2: [0.65, 1.0],
    hitBase: 0.66, hitDist: 0.045, hitMove: 0.15, hitMin: 0.1, hitMax: 0.6, eliteBonus: 0.05,
    react1: 0.55, react2: 0.5,
    first: [0.45, 0.35],
    speed1: 1.7, speed2: 2,
    viewDist: 13, senseDist: 3.5, viewHalf: Math.PI / 3
  }
};

export const PLAYER_CONFIG = {
  maxHp: 100,
  speed: 3.1,
  sprintMult: 1.55,
  reloadMoveMult: 0.85,
  radius: 0.28,
  critChance: 0.18,
  critMult: 1.8,
  interactDist: 1.5,
  extractionDist: 2.0,
  armorAbsorb: 0.65,
  helmetReduction: 0.15,
  semiAutoRepeat: 0.22
};

export const DEFAULT_SETTINGS = {
  mouseSens: 1,
  touchSens: 0.9,
  difficulty: 'normal',
  sfx: true,
  cameraShake: false,
  autoAim: true
};

export function makeDefaultLoadout() {
  const loadout = {
    weapons: [makeItem('w_pistol', 1, true), null, null, null],
    armor: null,
    helmet: null,
    backpack: makeGrid(10, 6),
    pockets: [makeItem('med_bandage', 3), null, null, null],
    safe: makeGrid(3, 2),
    hp: 100,
    armorPoints: 0
  };
  gridAdd(loadout.backpack, makeItem('a_9mm', 48));
  return loadout;
}

export function makeEmptyLoadout(safeGrid = null) {
  return {
    weapons: [null, null, null, null],
    armor: null,
    helmet: null,
    backpack: makeGrid(10, 6),
    pockets: [null, null, null, null],
    safe: safeGrid || makeGrid(3, 2),
    hp: 100,
    armorPoints: 0
  };
}

export function makeDefaultState() {
  const stash = [];
  stashAddArray(stash, makeItem('med_bandage', 3));
  stashAddArray(stash, makeItem('a_9mm', 60));
  stashAddArray(stash, makeItem('med_kit', 1));
  return {
    version: 1,
    money: 1800,
    stash,
    loadout: makeDefaultLoadout(),
    raids: 0,
    extracts: 0,
    deaths: 0,
    bestLootValue: 0,
    settings: { ...DEFAULT_SETTINGS }
  };
}

/** All carried items (weapons, armor, helmet, backpack cells, pockets) — baseline order. */
export function collectCarried(loadout) {
  const out = [];
  for (const w of loadout.weapons) if (w) out.push(w);
  if (loadout.armor) out.push(loadout.armor);
  if (loadout.helmet) out.push(loadout.helmet);
  out.push(...loadout.backpack.cells.filter(Boolean));
  out.push(...loadout.pockets.filter(Boolean));
  return out;
}

export function carriedValue(items) {
  return items.reduce((sum, it) => {
    const def = itemDef(it.defId);
    return sum + (def ? def.price * it.count : 0);
  }, 0);
}

export function findItemDefName(defId) {
  return itemDef(defId)?.name || defId;
}
