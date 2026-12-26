// 缄默地带 | Silent Sector — optional external PNG art bank (assets/art + manifest).
// Everything here is best-effort: missing or invalid files silently fall back to procedural art.
import { SpriteSheet } from '../engine/index.js';

export const ART_SPECS = {
  char_player_walk: { w: 256, h: 64, fw: 64, fh: 64, cols: 4, rows: 1 },
  char_enemy_walk: { w: 256, h: 64, fw: 64, fh: 64, cols: 4, rows: 1 },
  char_elite_walk: { w: 256, h: 64, fw: 64, fh: 64, cols: 4, rows: 1 },
  prop_crate: { w: 128, h: 64, fw: 64, fh: 64, cols: 2, rows: 1 },
  prop_cabinet: { w: 128, h: 64, fw: 64, fh: 64, cols: 2, rows: 1 },
  prop_locker: { w: 128, h: 64, fw: 64, fh: 64, cols: 2, rows: 1 },
  prop_safe: { w: 128, h: 64, fw: 64, fh: 64, cols: 2, rows: 1 },
  prop_corpse: { w: 128, h: 64, fw: 64, fh: 64, cols: 2, rows: 1 },
  tile_floor: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  tile_wall: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  tile_cover: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  touch_btn_reload: { w: 128, h: 128, fw: 128, fh: 128, cols: 1, rows: 1 },
  touch_btn_switch: { w: 128, h: 128, fw: 128, fh: 128, cols: 1, rows: 1 },
  touch_btn_med: { w: 128, h: 128, fw: 128, fh: 128, cols: 1, rows: 1 },
  touch_btn_bag: { w: 128, h: 128, fw: 128, fh: 128, cols: 1, rows: 1 },
  touch_btn_pause: { w: 128, h: 128, fw: 128, fh: 128, cols: 1, rows: 1 },
  touch_btn_fire: { w: 128, h: 128, fw: 128, fh: 128, cols: 1, rows: 1 },
  touch_btn_interact: { w: 128, h: 128, fw: 128, fh: 128, cols: 1, rows: 1 },
  touch_btn_search: { w: 256, h: 128, fw: 256, fh: 128, cols: 1, rows: 1 },
  item_w_pistol: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_w_smg: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_w_rifle: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_w_shotgun: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_a_9mm: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_a_545: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_a_12g: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_armor_light: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_armor_heavy: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_helmet_basic: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_med_bandage: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_med_kit: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_val_goldbar: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_val_watch: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_val_drive: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_val_cash: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 },
  item_mat_parts: { w: 64, h: 64, fw: 64, fh: 64, cols: 1, rows: 1 }
};

const TOUCH_KEYS = {
  touch_btn_fire: 'fire',
  touch_btn_interact: 'interact',
  touch_btn_search: 'search',
  touch_btn_reload: 'reload',
  touch_btn_switch: 'switch',
  touch_btn_med: 'med',
  touch_btn_bag: 'bag',
  touch_btn_pause: 'pause'
};

export class ArtBank {
  constructor() {
    this.images = new Map();
    this.urls = new Map();
    this.sheets = new Map();
    this.loaded = [];
    this.rejected = [];
    this.missing = [];
    this.manifestCount = 0;
  }

  ready(key) {
    const img = this.images.get(key);
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  url(key) {
    return this.ready(key) ? this.urls.get(key) || null : null;
  }

  accept(key, img, file) {
    const spec = ART_SPECS[key];
    if (!spec) return false;
    if (!img || !img.complete || img.naturalWidth !== spec.w || img.naturalHeight !== spec.h) return false;
    this.images.set(key, img);
    this.urls.set(key, `assets/art/${file}`);
    return true;
  }

  sheet(key) {
    const img = this.ready(key);
    const spec = ART_SPECS[key];
    if (!img || !spec) return null;
    if (!this.sheets.has(key)) {
      this.sheets.set(key, new SpriteSheet(img, spec.fw, spec.fh, { cols: spec.cols, rows: spec.rows }));
    }
    return this.sheets.get(key);
  }

  touchIcons() {
    const out = {};
    for (const [key, id] of Object.entries(TOUCH_KEYS)) {
      const img = this.ready(key);
      if (img) out[id] = img;
    }
    return out;
  }

  tileImages() {
    const out = {};
    for (const kind of ['floor', 'wall', 'cover']) {
      const img = this.ready(`tile_${kind}`);
      if (img) out[kind] = img;
    }
    return out;
  }
}

let activeBank = null;

export function getArtBank() {
  return activeBank;
}

export function setArtBank(bank) {
  activeBank = bank || new ArtBank();
}

export function getArtUrl(key) {
  return activeBank ? activeBank.url(key) : null;
}

export function getItemIconUrl(defId) {
  return getArtUrl(`item_${defId}`);
}

/** Load only files declared in assets/art/manifest.json; never throws. */
export async function loadArtBank(loader) {
  const bank = new ArtBank();
  let manifest = null;
  try {
    manifest = await loader.loadJSON('assets/art/manifest.json');
  } catch {
    return bank;
  }
  const files = manifest && manifest.files && typeof manifest.files === 'object' ? manifest.files : {};
  const entries = Object.entries(files).filter(([key, file]) => ART_SPECS[key] && typeof file === 'string' && file);
  bank.manifestCount = entries.length;
  await Promise.all(entries.map(async ([key, file]) => {
    try {
      const img = await loader.loadImage(`assets/art/${file}`);
      if (bank.accept(key, img, file)) bank.loaded.push(key);
      else bank.rejected.push(key);
    } catch {
      bank.missing.push(key);
    }
  }));
  bank.loaded.sort();
  bank.rejected.sort();
  bank.missing.sort();
  return bank;
}
