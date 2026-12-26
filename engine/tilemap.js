// BlueSea 2D · JSON tile map. 1 tile = 1 world unit. Supports row/legend ASCII JSON or numeric layers.
export class TileMap {
  constructor(json) {
    this.name = json.name || 'map';
    this.tileSize = json.tileSize || 32;
    this.tilesConfig = json.tiles || {};
    this.tileImages = json.tileImages || null;
    this.width = json.width;
    this.height = json.height;
    this.grid = new Uint8Array(this.width * this.height);
    if (json.rows) {
      const legend = json.legend || {};
      this.height = json.rows.length;
      this.width = Math.max(...json.rows.map(r => r.length));
      this.grid = new Uint8Array(this.width * this.height);
      for (let y = 0; y < this.height; y++) {
        const row = json.rows[y].padEnd(this.width, '#');
        for (let x = 0; x < this.width; x++) {
          const ch = row[x];
          const id = legend[ch] ?? 0;
          this.grid[y * this.width + x] = id;
        }
      }
    } else if (json.layers?.length) {
      const data = json.layers[0].data;
      for (let i = 0; i < this.grid.length; i++) this.grid[i] = data[i] || 0;
    }
    this.rows = json.rows || null;
    this.legend = json.legend || {};
    this._solidCache = new Map();
  }

  tileConfig(id) {
    return this.tilesConfig[String(id)] || this.tilesConfig[id] || null;
  }

  inBounds(tx, ty) {
    return tx >= 0 && ty >= 0 && tx < this.width && ty < this.height;
  }

  tileId(tx, ty) {
    if (!this.inBounds(tx, ty)) return 1;
    return this.grid[ty * this.width + tx];
  }

  tileAt(x, y) {
    return this.tileId(Math.floor(x), Math.floor(y));
  }

  isSolidTile(tx, ty) {
    if (!this.inBounds(tx, ty)) return true;
    const key = ty * this.width + tx;
    let solid = this._solidCache.get(key);
    if (solid === undefined) {
      const cfg = this.tileConfig(this.grid[key]);
      solid = !!(cfg && cfg.solid);
      this._solidCache.set(key, solid);
    }
    return solid;
  }

  isSolidAt(x, y) {
    return this.isSolidTile(Math.floor(x), Math.floor(y));
  }

  hash(tx, ty, salt = 0) {
    let h = (tx * 374761393 + ty * 668265263 + salt * 1442695041) | 0;
    h = (h ^ (h >>> 13)) * 1274126177;
    h = h ^ (h >>> 16);
    return (h >>> 0) / 4294967295;
  }

  /** Draw only the tiles inside the camera view. ctx must already be in world-unit space. */
  render(ctx, camera, viewW, viewH) {
    const bounds = camera.visibleBounds(viewW, viewH);
    const x0 = Math.max(0, Math.floor(bounds.x0));
    const y0 = Math.max(0, Math.floor(bounds.y0));
    const x1 = Math.min(this.width - 1, Math.ceil(bounds.x1));
    const y1 = Math.min(this.height - 1, Math.ceil(bounds.y1));
    for (let ty = y0; ty <= y1; ty++) {
      for (let tx = x0; tx <= x1; tx++) {
        const id = this.tileId(tx, ty);
        const cfg = this.tileConfig(id) || { kind: 'floor', color: '#6f7a66' };
        this.drawTile(ctx, tx, ty, cfg, id);
      }
    }
  }

  drawTile(ctx, tx, ty, cfg, id) {
    const custom = this.tileImages && this.tileImages[cfg.kind];
    if (custom && custom.complete && custom.naturalWidth > 0) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(custom, 0, 0, custom.naturalWidth, custom.naturalHeight, tx, ty, 1.01, 1.01);
      return;
    }
    const h = this.hash(tx, ty, id);
    const h2 = this.hash(tx, ty, id + 7);
    if (cfg.kind === 'wall') {
      ctx.fillStyle = '#343b31';
      ctx.fillRect(tx, ty, 1.02, 1.02);
      ctx.fillStyle = cfg.color || '#4c5447';
      ctx.fillRect(tx + 0.06, ty + 0.06, 0.88, 0.82);
      ctx.fillStyle = 'rgba(255,255,255,0.10)';
      ctx.fillRect(tx + 0.06, ty + 0.06, 0.88, 0.12);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(tx + 0.06, ty + 0.60, 0.88, 0.06);
      ctx.fillRect(tx + (h > 0.5 ? 0.48 : 0.32), ty + 0.18, 0.04, 0.42);
      ctx.fillStyle = 'rgba(255,255,255,0.05)';
      if (h2 > 0.55) ctx.fillRect(tx + 0.2 + h * 0.35, ty + 0.3, 0.12, 0.08);
      return;
    }
    if (cfg.kind === 'cover') {
      ctx.fillStyle = '#3d3427';
      ctx.fillRect(tx + 0.03, ty + 0.03, 0.94, 0.94);
      ctx.fillStyle = cfg.color || '#7a6341';
      ctx.fillRect(tx + 0.08, ty + 0.08, 0.84, 0.82);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(tx + 0.08, ty + 0.08, 0.84, 0.10);
      ctx.strokeStyle = 'rgba(30,22,12,0.55)';
      ctx.lineWidth = 0.045;
      ctx.strokeRect(tx + 0.13, ty + 0.13, 0.74, 0.72);
      ctx.beginPath();
      ctx.moveTo(tx + 0.13, ty + 0.49);
      ctx.lineTo(tx + 0.87, ty + 0.49);
      ctx.stroke();
      return;
    }
    // Floor: muted green-grey with deterministic pixel speckles and grout lines.
    const base = cfg.color || '#76816c';
    ctx.fillStyle = base;
    ctx.fillRect(tx, ty, 1.01, 1.01);
    ctx.fillStyle = h > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(tx, ty, 1, 1);
    ctx.strokeStyle = 'rgba(30,38,29,0.14)';
    ctx.lineWidth = 0.025;
    ctx.strokeRect(tx + 0.01, ty + 0.01, 0.98, 0.98);
    if (h > 0.62) {
      ctx.fillStyle = 'rgba(35,45,32,0.20)';
      ctx.fillRect(tx + 0.18 + h2 * 0.45, ty + 0.22 + h * 0.4, 0.12, 0.08);
    }
    if (h2 > 0.78) {
      ctx.fillStyle = 'rgba(215,225,200,0.10)';
      ctx.fillRect(tx + 0.2 + h * 0.3, ty + 0.6, 0.09, 0.06);
    }
    if (h > 0.93) {
      ctx.fillStyle = 'rgba(25,35,25,0.20)';
      ctx.fillRect(tx + 0.3, ty + 0.46, 0.36, 0.035);
      ctx.fillRect(tx + 0.46, ty + 0.30, 0.035, 0.36);
    }
  }
}

export function parseAsciiEntities(json) {
  const rows = json.rows || [];
  const width = Math.max(...rows.map(r => r.length));
  const entities = {
    spawn: { x: 1.5, y: 1.5, angle: 0 },
    extractions: [],
    containers: [],
    enemySpawns: []
  };
  const containerDefs = {
    C: ['crate', '物资箱'],
    L: ['cabinet', '文件柜'],
    K: ['locker', '武器柜'],
    D: ['corpse', '阵亡士兵尸体'],
    V: ['safe', '加密保险箱']
  };
  let cid = 1;
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < width; x++) {
      const ch = row[x] ?? '#';
      const cx = x + 0.5;
      const cy = y + 0.5;
      if (ch === 'S') entities.spawn = { x: cx, y: cy, angle: 0 };
      else if (ch === 'X') {
        entities.extractions.push({
          id: `ex_${entities.extractions.length + 1}`,
          x: cx,
          y: cy,
          radius: 1.1,
          holdMs: 3500,
          label: entities.extractions.length === 0 ? '北侧撤离点' : '东南撤离点',
          active: true
        });
      } else if (ch === 'E') {
        const level = x / width > 0.55 ? 2 : 1;
        entities.enemySpawns.push({ x: cx, y: cy, level });
      } else if (containerDefs[ch]) {
        const [kind, label] = containerDefs[ch];
        entities.containers.push({
          id: cid++,
          x: cx,
          y: cy,
          kind,
          label,
          searched: false,
          loot: null,
          dynamic: false
        });
      }
    }
  }
  return entities;
}
