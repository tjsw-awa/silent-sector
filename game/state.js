// 缄默地带 | Silent Sector — persistent profile, shop, stash, loadout and raid results.
import {
  itemDef, makeItem, clone, makeGrid, makeEmptyLoadout, makeDefaultState,
  gridAdd, gridCount, gridRemove, gridUsed, stashAddArray, sellPrice,
  collectCarried, carriedValue, DEFAULT_SETTINGS, maxStack
} from './data.js';

export const STORAGE_KEY = 'silent-sector-save-v1';

export class GameState {
  constructor() {
    this.state = this.load();
  }

  load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return makeDefaultState();
      const saved = JSON.parse(raw);
      const base = makeDefaultState();
      const state = {
        ...base,
        ...saved,
        settings: { ...DEFAULT_SETTINGS, ...(saved.settings || {}) },
        stash: Array.isArray(saved.stash) ? saved.stash : base.stash
      };
      if (!state.loadout || typeof state.loadout !== 'object') state.loadout = base.loadout;
      if (!Array.isArray(state.loadout.weapons)) {
        state.loadout.weapons = [state.loadout.primary || null, state.loadout.secondary || null, null, null];
      }
      state.loadout.weapons = [...state.loadout.weapons, null, null, null, null].slice(0, 4);
      if (!state.loadout.backpack?.cells || state.loadout.backpack.cells.length !== 60) {
        state.loadout.backpack = makeGrid(10, 6);
      }
      if (!state.loadout.safe?.cells || state.loadout.safe.cells.length !== 6) {
        state.loadout.safe = makeGrid(3, 2);
      }
      if (!Array.isArray(state.loadout.pockets)) state.loadout.pockets = [null, null, null, null];
      state.loadout.pockets = [...state.loadout.pockets, null, null, null, null].slice(0, 4);
      return state;
    } catch {
      return makeDefaultState();
    }
  }

  save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {}
  }

  reset() {
    this.state = makeDefaultState();
    this.save();
  }

  updateSettings(patch) {
    Object.assign(this.state.settings, patch);
    this.save();
  }

  buy(id, qty = 1) {
    const def = itemDef(id);
    if (!def || qty < 1) return { ok: false, reason: '物品不存在' };
    if (def.kind === 'ammo') {
      // Ammo is bought in packs of 10 rounds; price stays per round.
    }
    const cost = def.price * qty;
    if (this.state.money < cost) return { ok: false, reason: '资金不足' };
    this.state.money -= cost;
    if (def.kind === 'weapon') {
      const slot = this.state.loadout.weapons.findIndex(w => w === null);
      if (slot >= 0) {
        this.state.loadout.weapons[slot] = makeItem(id, 1, true);
      } else {
        stashAddArray(this.state.stash, makeItem(id, 1, true));
      }
    } else if (def.kind === 'armor') {
      if (!this.state.loadout.armor) {
        this.state.loadout.armor = makeItem(id, 1);
        this.state.loadout.armorPoints = def.armor || 0;
      } else {
        stashAddArray(this.state.stash, makeItem(id, 1));
      }
    } else if (def.kind === 'helmet') {
      if (!this.state.loadout.helmet) {
        this.state.loadout.helmet = makeItem(id, 1);
      } else {
        stashAddArray(this.state.stash, makeItem(id, 1));
      }
    } else {
      stashAddArray(this.state.stash, makeItem(id, qty));
    }
    this.save();
    return { ok: true };
  }

  sell(stashUid) {
    const idx = this.state.stash.findIndex(s => s.uid === stashUid);
    if (idx === -1) return { ok: false, reason: '物品不存在' };
    const item = this.state.stash[idx];
    const def = itemDef(item.defId);
    if (!def) return { ok: false, reason: '物品不存在' };
    const gain = sellPrice(def) * item.count;
    this.state.money += gain;
    this.state.stash.splice(idx, 1);
    this.save();
    return { ok: true, gain };
  }

  equipFromStash(uid) {
    const idx = this.state.stash.findIndex(s => s.uid === uid);
    if (idx === -1) return { ok: false, reason: '物品不存在' };
    const item = this.state.stash[idx];
    const def = itemDef(item.defId);
    if (!def) return { ok: false, reason: '物品不存在' };
    const loadout = this.state.loadout;
    if (def.kind === 'weapon') {
      const slot = loadout.weapons.findIndex(w => w === null);
      if (slot < 0) return { ok: false, reason: '武器槽已满（最多 4 把）' };
      if (typeof item.mag !== 'number') item.mag = def.magSize;
      loadout.weapons[slot] = item;
      this.state.stash.splice(idx, 1);
      this.save();
      return { ok: true, slot };
    }
    if (def.kind === 'armor') {
      if (loadout.armor) stashAddArray(this.state.stash, loadout.armor);
      this.state.stash.splice(this.state.stash.findIndex(s => s.uid === uid), 1);
      loadout.armor = item;
      loadout.armorPoints = def.armor || 0;
      this.save();
      return { ok: true };
    }
    if (def.kind === 'helmet') {
      if (loadout.helmet) stashAddArray(this.state.stash, loadout.helmet);
      this.state.stash.splice(this.state.stash.findIndex(s => s.uid === uid), 1);
      loadout.helmet = item;
      this.save();
      return { ok: true };
    }
    return this.moveStashToBackpack(uid);
  }

  equipFromStashToSlot(uid, slot) {
    const idx = this.state.stash.findIndex(s => s.uid === uid);
    if (idx === -1) return { ok: false, reason: '物品不存在' };
    const item = this.state.stash[idx];
    const def = itemDef(item.defId);
    if (!def || def.kind !== 'weapon') return this.equipFromStash(uid);
    if (slot < 0 || slot > 3) return { ok: false, reason: '槽位无效' };
    if (typeof item.mag !== 'number') item.mag = def.magSize;
    const old = this.state.loadout.weapons[slot];
    if (old) stashAddArray(this.state.stash, old);
    const removeIdx = this.state.stash.findIndex(s => s.uid === uid);
    this.state.stash.splice(removeIdx, 1);
    this.state.loadout.weapons[slot] = item;
    this.save();
    return { ok: true };
  }

  unequip(slot) {
    const loadout = this.state.loadout;
    if (slot.startsWith('weapon:')) {
      const i = Number(slot.split(':')[1]);
      const item = loadout.weapons[i];
      if (!item) return { ok: false };
      stashAddArray(this.state.stash, item);
      loadout.weapons[i] = null;
    } else if (slot === 'armor') {
      if (!loadout.armor) return { ok: false };
      stashAddArray(this.state.stash, loadout.armor);
      loadout.armor = null;
      loadout.armorPoints = 0;
    } else if (slot === 'helmet') {
      if (!loadout.helmet) return { ok: false };
      stashAddArray(this.state.stash, loadout.helmet);
      loadout.helmet = null;
    } else {
      return { ok: false };
    }
    this.save();
    return { ok: true };
  }

  moveStashToBackpack(uid) {
    const idx = this.state.stash.findIndex(s => s.uid === uid);
    if (idx === -1) return { ok: false, reason: '物品不存在' };
    const item = this.state.stash[idx];
    const probe = { ...item };
    const res = gridAdd(this.state.loadout.backpack, probe);
    const moved = item.count - res.leftover;
    if (moved <= 0) return { ok: false, reason: '背包已满' };
    if (res.leftover <= 0) this.state.stash.splice(idx, 1);
    else item.count = res.leftover;
    this.save();
    return { ok: true, moved };
  }

  moveBackpackToStash(cellIndex) {
    const cell = this.state.loadout.backpack.cells[cellIndex];
    if (!cell) return { ok: false };
    stashAddArray(this.state.stash, cell);
    this.state.loadout.backpack.cells[cellIndex] = null;
    this.save();
    return { ok: true };
  }

  /** Apply raid result, update stats and reset the loadout (safe box survives). */
  applyRaidResult(result) {
    const state = this.state;
    const safe = result.loadout?.safe || state.loadout.safe;
    if (result.outcome === 'extracted') {
      for (const item of result.broughtOut || []) stashAddArray(state.stash, item);
      state.extracts += 1;
      const value = carriedValue(result.broughtOut || []);
      if (value > state.bestLootValue) state.bestLootValue = value;
    } else {
      state.deaths += 1;
    }
    state.raids += 1;
    state.loadout = makeEmptyLoadout(safe);
    state.loadout.hp = 100;
    state.loadout.armorPoints = 0;
    this.save();
    return state;
  }
}
