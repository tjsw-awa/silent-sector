// 缄默地带 | Silent Sector — DOM shell, menus, modals and raid orchestration.
import {
  FixedLoop, Input, TouchControls, AudioManager, AssetLoader, ENGINE_NAME, ENGINE_VERSION,
  lineOfSight, circleHitsMap, raycastMap
} from '../engine/index.js';
import {
  itemDef, itemIcon, formatMoney, formatDuration, sellPrice, gridUsed, gridAdd, stashAddArray
} from './data.js';
import { GameState } from './state.js';
import { Raid, VIEW_W, VIEW_H } from './raid.js';
import { loadArtBank, setArtBank, getArtBank, getItemIconUrl } from './artAssets.js';

const $ = id => document.getElementById(id);
const canvas = $('game');

for (const type of ['contextmenu', 'dragstart', 'selectstart']) {
  document.addEventListener(type, e => e.preventDefault(), { capture: true, passive: false });
}

const ctx = canvas.getContext('2d');
const stage = $('stage');
const menuEl = $('menu');
const tabsEl = $('tabs');
const tabBodyEl = $('tab-body');
const moneyEl = $('money-display');
const walletStatsEl = $('wallet-stats');
const layerEl = $('modal-layer');
const modalEl = $('modal');
const toastEl = $('toast');

const params = new URLSearchParams(location.search);
const coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
const hasTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
const isTouch = params.get('touch') === '1' || (params.get('touch') !== '0' && hasTouch && coarse);

const stateManager = new GameState();
const audio = new AudioManager();
const input = new Input(canvas);
const touch = new TouchControls(canvas, { viewW: VIEW_W, viewH: VIEW_H });
input.attach();
touch.attach();
touch.setEnabled(isTouch);

const TABS = [
  { id: 'deploy', label: '出发' },
  { id: 'loadout', label: '配装' },
  { id: 'stash', label: '仓库' },
  { id: 'shop', label: '商店' },
  { id: 'settings', label: '设置' }
];

const SHOP = [
  { id: 'w_pistol', qty: 1 }, { id: 'w_smg', qty: 1 }, { id: 'w_rifle', qty: 1 }, { id: 'w_shotgun', qty: 1 },
  { id: 'armor_light', qty: 1 }, { id: 'armor_heavy', qty: 1 }, { id: 'helmet_basic', qty: 1 },
  { id: 'med_bandage', qty: 1 }, { id: 'med_kit', qty: 1 },
  { id: 'a_9mm', qty: 10 }, { id: 'a_545', qty: 10 }, { id: 'a_12g', qty: 10 }
];

let mapData = null;
let touchIcons = null;
let artBank = null;
let raid = null;
let raidActive = false;
let currentTab = 'deploy';
let modalKind = null;
let currentContainer = null;
let currentResult = null;
let confirmAbort = false;
let confirmReset = false;
let abortTimer = 0;
let resetTimer = 0;
let toastTimer = 0;

// ---------- helpers ----------
function toast(msg, ms = 2200) {
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), ms);
}

function applyAudio() {
  audio.setMuted(!stateManager.state.settings.sfx);
}
function unlockAudio() {
  audio.unlock();
  applyAudio();
}
function clickSound() {
  unlockAudio();
  if (stateManager.state.settings.sfx) audio.click();
}

function rarityColor(r) {
  return r === 'epic' ? '#c98cf5' : r === 'rare' ? '#77b5f2' : r === 'uncommon' ? '#6fd08c' : '#c3ccb6';
}

function itemIconMarkup(stack) {
  const url = stack ? getItemIconUrl(stack.defId) : null;
  if (url) return `<img class="ico-img" src="${url}" alt="">`;
  return itemIcon(stack);
}

function countMedItems(l) {
  let n = 0;
  for (const it of [...l.pockets, ...l.backpack.cells]) {
    if (it && itemDef(it.defId)?.kind === 'med') n += it.count;
  }
  return n;
}

function bagCells(grid, action) {
  return grid.cells.map((cell, i) => {
    if (!cell) return '<div class="bag-cell empty" aria-hidden="true"></div>';
    const def = itemDef(cell.defId);
    return `<button class="bag-cell" data-action="${action}" data-index="${i}" title="${def?.name ?? cell.defId} ×${cell.count}">`
      + `<span class="ico" style="color:${rarityColor(def?.rarity)}">${itemIconMarkup(cell)}</span>`
      + `<span class="cnt">${cell.count > 1 ? '×' + cell.count : ''}</span></button>`;
  }).join('');
}

function pocketToStash(index) {
  const l = stateManager.state.loadout;
  const it = l.pockets[index];
  if (!it) return;
  stashAddArray(stateManager.state.stash, it);
  l.pockets[index] = null;
  stateManager.save();
}

function safeToStash(index) {
  const l = stateManager.state.loadout;
  const it = l.safe.cells[index];
  if (!it) return;
  stashAddArray(stateManager.state.stash, it);
  l.safe.cells[index] = null;
  stateManager.save();
}

function stashToSafe(uid) {
  const s = stateManager.state;
  const idx = s.stash.findIndex(x => x.uid === uid);
  if (idx < 0) return;
  const item = s.stash[idx];
  const res = gridAdd(s.loadout.safe, { ...item });
  const moved = item.count - res.leftover;
  if (moved <= 0) {
    toast('安全箱已满');
    return;
  }
  if (res.leftover <= 0) s.stash.splice(idx, 1);
  else item.count = res.leftover;
  stateManager.save();
  toast('已存入安全箱');
}

// ---------- canvas fit ----------
function fitCanvas() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const fit = Math.min(vw / VIEW_W, vh / VIEW_H);
  let scale = fit;
  if (fit >= 2) scale = Math.floor(fit);
  if (scale <= 0) scale = fit;
  const cw = Math.max(1, Math.round(VIEW_W * scale));
  const ch = Math.max(1, Math.round(VIEW_H * scale));
  stage.style.width = cw + 'px';
  stage.style.height = ch + 'px';
  canvas.style.width = cw + 'px';
  canvas.style.height = ch + 'px';
}
window.addEventListener('resize', fitCanvas);

// ---------- loop ----------
const loop = new FixedLoop({
  update: (dt) => {
    if (!raidActive || !raid) return;
    raid.update(dt);
    input.endFrame();
    touch.endFrame();
  },
  render: (alpha, frameDt) => {
    if (raidActive && raid) {
      raid.render(ctx, alpha, frameDt);
    } else {
      ctx.fillStyle = '#0e130e';
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }
});
loop.paused = true;

// ---------- menu renderers ----------
function deployHtml(s) {
  const diff = s.settings.difficulty;
  const l = s.loadout;
  const hasWeapon = l.weapons.some(Boolean);
  const weapons = l.weapons.map((w, i) => (w ? `${i + 1}. ${itemDef(w.defId).name}` : null)).filter(Boolean);
  const armorDef = l.armor ? itemDef(l.armor.defId) : null;
  return `
    <div class="card">
      <div class="card-title">行动简报 · 废弃补给站</div>
      <p class="muted">单局 2–5 分钟：搜刮容器、击倒雇佣兵，在任一撤离点按住交互 3.5 秒完成撤离。阵亡会失去全部随身物资（安全箱除外）。</p>
      <div class="row">
        <span class="label">难度</span>
        <div class="seg">
          <button class="seg-btn ${diff === 'easy' ? 'active' : ''}" data-action="diff" data-diff="easy">简单</button>
          <button class="seg-btn ${diff === 'normal' ? 'active' : ''}" data-action="diff" data-diff="normal">标准</button>
        </div>
        <span class="muted small">${diff === 'easy' ? '6 名敌人（含 2 名精英），伤害与命中更低' : '7 名敌人（含 3 名精英），1.0.1 标准数值基线'}</span>
      </div>
    </div>
    <div class="grid-2">
      <div class="card">
        <div class="card-title">携带配装</div>
        <div class="kv"><span>武器</span><b>${weapons.length ? weapons.join(' / ') : '未携带'}</b></div>
        <div class="kv"><span>护甲</span><b>${armorDef ? `${armorDef.name}（${l.armorPoints}/${armorDef.armor}）` : '无'}</b></div>
        <div class="kv"><span>头盔</span><b>${l.helmet ? itemDef(l.helmet.defId).name : '无'}</b></div>
        <div class="kv"><span>药品</span><b>${countMedItems(l)}</b></div>
        <div class="kv"><span>背包</span><b>${gridUsed(l.backpack)} / ${l.backpack.cols * l.backpack.rows}</b></div>
        <div class="kv"><span>安全箱</span><b>${gridUsed(l.safe)} / ${l.safe.cols * l.safe.rows}</b></div>
      </div>
      <div class="card">
        <div class="card-title">行动统计</div>
        <div class="kv"><span>总行动</span><b>${s.raids}</b></div>
        <div class="kv"><span>成功撤离</span><b>${s.extracts}</b></div>
        <div class="kv"><span>阵亡</span><b>${s.deaths}</b></div>
        <div class="kv"><span>最高带出价值</span><b>${formatMoney(s.bestLootValue)}</b></div>
        <div class="kv"><span>当前资金</span><b>${formatMoney(s.money)}</b></div>
      </div>
    </div>
    <div class="actions">
      <button class="btn primary big" data-action="start" ${hasWeapon ? '' : 'disabled'}>开始行动</button>
      <span class="muted small">${hasWeapon
        ? (isTouch ? '左摇杆移动 · 右侧按钮开火/换弹/切枪/交互 · 自动瞄准辅助' : 'WASD 移动 · 鼠标瞄准 · 左键射击 · R 换弹 · 1–4/滚轮切枪 · E 交互 · Q 药品 · Tab 背包 · Esc 暂停')
        : '未携带武器：请先在商店购买或在仓库装备'}</span>
    </div>`;
}

function loadoutHtml(s) {
  const l = s.loadout;
  const slots = l.weapons.map((w, i) => {
    const def = w ? itemDef(w.defId) : null;
    return `<div class="slot-row">
      <span class="slot-key">${i + 1}</span>
      <span class="slot-item">${def ? `${def.name} <span class="muted small">· 弹匣 ${w.mag ?? def.magSize}/${def.magSize} · ${def.ammoType === 'a_9mm' ? '9mm' : def.ammoType === 'a_545' ? '5.45' : '12号'}</span>` : '<span class="muted">空槽位</span>'}</span>
      ${def ? `<button class="btn small" data-action="unequip" data-slot="weapon:${i}">卸下</button>` : ''}
    </div>`;
  }).join('');
  const armorDef = l.armor ? itemDef(l.armor.defId) : null;
  const helmetDef = l.helmet ? itemDef(l.helmet.defId) : null;
  const pockets = l.pockets.map((it, i) => (it
    ? `<div class="slot-row"><span class="slot-key">${i + 1}</span><span class="slot-item">${itemDef(it.defId).name} <span class="muted small">×${it.count}</span></span><button class="btn small" data-action="pocket-to-stash" data-index="${i}">移至仓库</button></div>`
    : `<div class="slot-row"><span class="slot-key">${i + 1}</span><span class="slot-item muted">空</span></div>`)).join('');
  return `
    <div class="card">
      <div class="card-title">武器槽（1–4 键 / 滚轮切换）</div>
      <div class="slot-list">${slots}</div>
    </div>
    <div class="grid-2">
      <div class="card">
        <div class="card-title">护具</div>
        <div class="slot-row">
          <span class="slot-key">甲</span>
          <span class="slot-item">${armorDef ? `${armorDef.name} <span class="muted small">· 护甲 ${l.armorPoints}/${armorDef.armor} · 每击吸收 65% 伤害</span>` : '<span class="muted">未装备护甲</span>'}</span>
          ${armorDef ? '<button class="btn small" data-action="unequip" data-slot="armor">卸下</button>' : ''}
        </div>
        <div class="slot-row">
          <span class="slot-key">盔</span>
          <span class="slot-item">${helmetDef ? `${helmetDef.name} <span class="muted small">· 额外减免 15% 生命伤害</span>` : '<span class="muted">未装备头盔</span>'}</span>
          ${helmetDef ? '<button class="btn small" data-action="unequip" data-slot="helmet">卸下</button>' : ''}
        </div>
      </div>
      <div class="card">
        <div class="card-title">口袋（Q 键用药，阵亡会丢失）</div>
        <div class="slot-list">${pockets}</div>
      </div>
    </div>
    <div class="card">
      <div class="card-title">背包 ${gridUsed(l.backpack)} / ${l.backpack.cols * l.backpack.rows}（点击物品移回仓库）</div>
      <div class="bag-grid">${bagCells(l.backpack, 'bag-to-stash')}</div>
    </div>
    <div class="card">
      <div class="card-title">安全箱 ${gridUsed(l.safe)} / ${l.safe.cols * l.safe.rows}（撤离或阵亡后保留）</div>
      <div class="bag-grid safe-grid">${bagCells(l.safe, 'safe-to-stash')}</div>
      <p class="muted small">可在仓库把物品「存入安全箱」；安全箱里的物品不会因阵亡丢失，但局内不可使用。</p>
    </div>`;
}

function stashHtml(s) {
  const rows = s.stash.map(it => {
    const def = itemDef(it.defId);
    if (!def) return '';
    const gear = def.kind === 'weapon' || def.kind === 'armor' || def.kind === 'helmet';
    let actions;
    if (def.kind === 'weapon') {
      actions = `<span class="mini-set">${[1, 2, 3, 4].map(n => `<button class="btn mini" data-action="equip-slot" data-uid="${it.uid}" data-slot="${n - 1}" title="装备到武器槽 ${n}">槽${n}</button>`).join('')}</span>`
        + `<button class="btn small" data-action="sell" data-uid="${it.uid}">出售 +${formatMoney(sellPrice(def) * it.count)}</button>`
        + `<button class="btn small" data-action="stash-to-safe" data-uid="${it.uid}">存入安全箱</button>`;
    } else {
      actions = `<button class="btn small primary" data-action="equip" data-uid="${it.uid}">${gear ? '装备' : '放入背包'}</button>`
        + `<button class="btn small" data-action="sell" data-uid="${it.uid}">出售 +${formatMoney(sellPrice(def) * it.count)}</button>`
        + `<button class="btn small" data-action="stash-to-safe" data-uid="${it.uid}">存入安全箱</button>`;
    }
    const mag = def.kind === 'weapon' ? ` · 弹匣 ${it.mag ?? def.magSize}/${def.magSize}` : '';
    return `<div class="item-row rar-${def.rarity}">
      <span class="item-ico">${itemIconMarkup(it)}</span>
      <div class="item-main">
        <div class="item-name">${def.name} <span class="muted small">×${it.count}${mag}</span></div>
        <div class="item-desc">${def.desc || ''}</div>
      </div>
      <div class="item-actions">${actions}</div>
    </div>`;
  }).join('');
  return `<div class="card">
    <div class="card-title">仓库（${s.stash.length} 组）· 出售价为原价 60%</div>
    ${rows ? `<div class="list">${rows}</div>` : '<p class="muted">仓库空空如也。去行动里搜刮物资，或在商店购入装备。</p>'}
  </div>`;
}

function shopHtml(s) {
  const rows = SHOP.map(({ id, qty }) => {
    const def = itemDef(id);
    const cost = def.price * qty;
    const afford = s.money >= cost;
    const extra = def.kind === 'weapon'
      ? ` ${def.damage}${def.pellets ? `×${def.pellets}` : ''} 伤害 · ${def.fireRate} 射速 · ${def.magSize} 弹匣`
      : '';
    return `<div class="item-row rar-${def.rarity}">
      <span class="item-ico">${itemIconMarkup({ defId: id })}</span>
      <div class="item-main">
        <div class="item-name">${def.name}${qty > 1 ? ` ×${qty}` : ''} <span class="muted small">${formatMoney(cost)}</span></div>
        <div class="item-desc">${def.desc}${extra}</div>
      </div>
      <div class="item-actions">
        <button class="btn small ${afford ? 'primary' : ''}" data-action="buy" data-id="${id}" data-qty="${qty}" ${afford ? '' : 'disabled'}>购买</button>
      </div>
    </div>`;
  }).join('');
  return `<div class="card">
    <div class="card-title">商店 · 当前资金 ${formatMoney(s.money)}</div>
    <p class="muted small">武器购买后自动装入空武器槽（满则进仓库），护具直接穿戴（已穿戴则进仓库）；弹药每次购买 10 发。</p>
    <div class="list">${rows}</div>
  </div>`;
}

function settingsHtml(s) {
  const st = s.settings;
  return `<div class="card">
    <div class="card-title">操作与手感</div>
    <div class="setting-row"><label for="set-mouse">鼠标灵敏度</label><input type="range" id="set-mouse" min="0.2" max="2.5" step="0.05" value="${st.mouseSens}"><span class="val" id="mouse-val">${Number(st.mouseSens).toFixed(2)}</span></div>
    <div class="setting-row"><label for="set-touch">触屏灵敏度</label><input type="range" id="set-touch" min="0.2" max="2" step="0.05" value="${st.touchSens}"><span class="val" id="touch-val">${Number(st.touchSens).toFixed(2)}</span></div>
    <div class="setting-row"><label for="set-diff">默认难度</label><select id="set-diff"><option value="easy" ${st.difficulty === 'easy' ? 'selected' : ''}>简单</option><option value="normal" ${st.difficulty === 'normal' ? 'selected' : ''}>标准</option></select></div>
    <div class="setting-row"><label for="set-sfx">音效</label><input type="checkbox" id="set-sfx" ${st.sfx ? 'checked' : ''}></div>
    <div class="setting-row"><label for="set-shake">镜头震动</label><input type="checkbox" id="set-shake" ${st.cameraShake ? 'checked' : ''}></div>
    <div class="setting-row"><label for="set-auto">触屏自动瞄准</label><input type="checkbox" id="set-auto" ${st.autoAim ? 'checked' : ''}></div>
  </div>
  <div class="grid-2">
    <div class="card">
      <div class="card-title">键鼠操作</div>
      <div class="kv"><span>移动</span><b>W A S D / 方向键</b></div>
      <div class="kv"><span>冲刺</span><b>Shift</b></div>
      <div class="kv"><span>瞄准 / 射击</span><b>鼠标 / 左键</b></div>
      <div class="kv"><span>换弹</span><b>R</b></div>
      <div class="kv"><span>切枪</span><b>1–4 / 滚轮</b></div>
      <div class="kv"><span>交互 / 撤离</span><b>E 或 F（撤离需按住）</b></div>
      <div class="kv"><span>用药</span><b>Q</b></div>
      <div class="kv"><span>背包 / 暂停</span><b>Tab 或 B / Esc 或 P</b></div>
    </div>
    <div class="card">
      <div class="card-title">触屏操作</div>
      <div class="kv"><span>移动</span><b>左半屏虚拟摇杆</b></div>
      <div class="kv"><span>开火</span><b>右下「开火」按住</b></div>
      <div class="kv"><span>换弹 / 切枪</span><b>「换弹」「切枪」按钮</b></div>
      <div class="kv"><span>交互 / 撤离</span><b>「交互」按住</b></div>
      <div class="kv"><span>药品 / 背包 / 暂停</span><b>对应圆形按钮</b></div>
      <div class="kv"><span>瞄准</span><b>自动锁定最近可见敌人</b></div>
    </div>
  </div>
  <div class="card danger-card">
    <div class="card-title">存档</div>
    <p class="muted small">进度自动保存在浏览器 localStorage（键名 <code>silent-sector-save-v1</code>），刷新页面后仍在。</p>
    <button class="btn danger" data-action="reset-save">${confirmReset ? '再次点击确认重置全部存档' : '重置存档'}</button>
  </div>`;
}

function renderMenu() {
  const s = stateManager.state;
  moneyEl.textContent = formatMoney(s.money);
  walletStatsEl.textContent = `行动 ${s.raids} · 撤离 ${s.extracts} · 阵亡 ${s.deaths}`;
  tabsEl.innerHTML = TABS.map(t => `<button class="tab ${t.id === currentTab ? 'active' : ''}" data-action="tab" data-tab="${t.id}">${t.label}</button>`).join('');
  tabBodyEl.innerHTML = currentTab === 'deploy' ? deployHtml(s)
    : currentTab === 'loadout' ? loadoutHtml(s)
      : currentTab === 'stash' ? stashHtml(s)
        : currentTab === 'shop' ? shopHtml(s)
          : settingsHtml(s);
}

menuEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn || btn.disabled) return;
  const action = btn.dataset.action;
  if (action === 'start') unlockAudio();
  else clickSound();
  switch (action) {
    case 'tab':
      currentTab = btn.dataset.tab;
      confirmReset = false;
      renderMenu();
      menuEl.scrollTo(0, 0);
      break;
    case 'diff':
      stateManager.updateSettings({ difficulty: btn.dataset.diff });
      renderMenu();
      break;
    case 'start':
      startRaid();
      break;
    case 'buy': {
      const qty = Number(btn.dataset.qty || 1);
      const res = stateManager.buy(btn.dataset.id, qty);
      if (!res.ok) toast(res.reason || '购买失败');
      else {
        toast(`已购买 ${itemDef(btn.dataset.id).name}${qty > 1 ? ` ×${qty}` : ''}`);
        audio.pickup();
      }
      renderMenu();
      break;
    }
    case 'sell': {
      const res = stateManager.sell(btn.dataset.uid);
      if (!res.ok) toast(res.reason || '出售失败');
      else {
        toast(`出售成功 +${formatMoney(res.gain)}`);
        audio.pickup();
      }
      renderMenu();
      break;
    }
    case 'equip': {
      const uid = btn.dataset.uid;
      const def = itemDef(stateManager.state.stash.find(x => x.uid === uid)?.defId);
      const res = stateManager.equipFromStash(uid);
      if (!res.ok) toast(res.reason || '无法装备');
      else toast(def && (def.kind === 'weapon' || def.kind === 'armor' || def.kind === 'helmet') ? '已装备' : '已放入背包');
      renderMenu();
      break;
    }
    case 'equip-slot': {
      const res = stateManager.equipFromStashToSlot(btn.dataset.uid, Number(btn.dataset.slot));
      if (!res.ok) toast(res.reason || '无法装备');
      else toast('已装备');
      renderMenu();
      break;
    }
    case 'unequip':
      stateManager.unequip(btn.dataset.slot);
      renderMenu();
      break;
    case 'bag-to-stash':
      stateManager.moveBackpackToStash(Number(btn.dataset.index));
      renderMenu();
      break;
    case 'pocket-to-stash':
      pocketToStash(Number(btn.dataset.index));
      renderMenu();
      break;
    case 'safe-to-stash':
      safeToStash(Number(btn.dataset.index));
      renderMenu();
      break;
    case 'stash-to-safe':
      stashToSafe(btn.dataset.uid);
      renderMenu();
      break;
    case 'reset-save':
      if (!confirmReset) {
        confirmReset = true;
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => { confirmReset = false; if (currentTab === 'settings') renderMenu(); }, 3500);
        renderMenu();
      } else {
        confirmReset = false;
        clearTimeout(resetTimer);
        stateManager.reset();
        applyAudio();
        toast('存档已重置');
        renderMenu();
      }
      break;
  }
});

tabBodyEl.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'set-mouse') {
    const v = Number(t.value);
    stateManager.updateSettings({ mouseSens: v });
    const lbl = $('mouse-val');
    if (lbl) lbl.textContent = v.toFixed(2);
  } else if (t.id === 'set-touch') {
    const v = Number(t.value);
    stateManager.updateSettings({ touchSens: v });
    const lbl = $('touch-val');
    if (lbl) lbl.textContent = v.toFixed(2);
  }
});

tabBodyEl.addEventListener('change', (e) => {
  const t = e.target;
  if (t.id === 'set-sfx') {
    stateManager.updateSettings({ sfx: t.checked });
    applyAudio();
  } else if (t.id === 'set-shake') {
    stateManager.updateSettings({ cameraShake: t.checked });
  } else if (t.id === 'set-auto') {
    stateManager.updateSettings({ autoAim: t.checked });
  } else if (t.id === 'set-diff') {
    stateManager.updateSettings({ difficulty: t.value });
  }
});

// ---------- modal renderers ----------
function pauseHtml() {
  const h = raid ? raid.getHud() : null;
  return `<div class="modal-head"><h2>暂停</h2><span class="muted small">${isTouch ? '行动已冻结 · 点击下方按钮继续' : '行动已冻结 · Esc / P 继续'}</span></div>
    ${h ? `<div class="stats-grid">
      <div class="stat"><b>${h.hp}/${h.maxHp}</b><span>生命</span></div>
      <div class="stat"><b>${h.armorMax ? `${h.armor}/${h.armorMax}` : '—'}</b><span>护甲</span></div>
      <div class="stat"><b>${h.kills}</b><span>击杀</span></div>
      <div class="stat"><b>${formatDuration(h.elapsedMs)}</b><span>行动时间</span></div>
    </div>` : ''}
    <p class="muted small">暂停期间世界完全冻结：敌人、子弹、计时与撤离进度都会停止。</p>
    <div class="modal-foot">
      <button class="btn danger" data-action="abort-confirm">${confirmAbort ? '确认放弃行动？（将判定为阵亡）' : '放弃行动'}</button>
      <button class="btn primary" data-action="close-modal">继续行动</button>
    </div>`;
}

function containerHtml() {
  const c = currentContainer;
  if (!c) return '';
  const loot = c.loot || [];
  const rows = loot.map(it => {
    const def = itemDef(it.defId);
    return `<div class="item-row rar-${def?.rarity ?? 'common'}">
      <span class="item-ico">${itemIconMarkup(it)}</span>
      <div class="item-main">
        <div class="item-name">${def?.name ?? it.defId} <span class="muted small">×${it.count}</span></div>
        <div class="item-desc">${def?.desc ?? ''}</div>
      </div>
      <div class="item-actions"><button class="btn small primary" data-action="take-loot" data-uid="${it.uid}">拾取</button></div>
    </div>`;
  }).join('');
  const bag = raid ? raid.loadout.backpack : null;
  const free = bag ? bag.cells.filter(x => !x).length : 0;
  return `<div class="modal-head"><h2>${c.label}</h2><span class="muted small">${isTouch ? '点击下方按钮关闭 · 行动已冻结' : 'E / Esc 关闭 · 行动已冻结'}</span></div>
    ${rows ? `<div class="list modal-scroll">${rows}</div>` : '<p class="muted">空空如也。</p>'}
    <div class="modal-foot">
      <span class="muted small">背包空位 ${free} · 物品会先自动拾取，装不下的留在这里</span>
      <div class="row-tight">
        <button class="btn small" data-action="take-all" ${rows ? '' : 'disabled'}>全部拾取</button>
        <button class="btn primary" data-action="close-modal">关闭</button>
      </div>
    </div>`;
}

function bagHtml() {
  const l = raid ? raid.loadout : null;
  if (!l) return '';
  const grid = l.backpack;
  const cells = grid.cells.map((cell, i) => {
    if (!cell) return '<div class="bag-cell empty" aria-hidden="true"></div>';
    const def = itemDef(cell.defId);
    return `<button class="bag-cell" data-action="discard" data-index="${i}" title="点击丢弃：${def?.name ?? cell.defId} ×${cell.count}">`
      + `<span class="ico" style="color:${rarityColor(def?.rarity)}">${itemIconMarkup(cell)}</span>`
      + `<span class="cnt">${cell.count > 1 ? '×' + cell.count : ''}</span></button>`;
  }).join('');
  return `<div class="modal-head"><h2>背包 ${gridUsed(grid)} / ${grid.cols * grid.rows}</h2><span class="muted small">${isTouch ? '点击下方按钮关闭 · 行动已冻结' : 'Tab / B / Esc 关闭 · 行动已冻结'}</span></div>
    <div class="bag-grid modal-grid">${cells}</div>
    <div class="modal-foot">
      <span class="muted small">点击物品格可将其丢弃（不可撤回）。阵亡会失去背包内全部物资。</span>
      <button class="btn primary" data-action="close-modal">关闭</button>
    </div>`;
}

function resultHtml() {
  const r = currentResult;
  if (!r) return '';
  const ok = r.outcome === 'extracted';
  const list = ok ? r.broughtOut : r.lost;
  const value = list.reduce((sum, it) => sum + (itemDef(it.defId)?.price ?? 0) * it.count, 0);
  const rows = list.map(it => {
    const def = itemDef(it.defId);
    return `<div class="item-row rar-${def?.rarity ?? 'common'}">
      <span class="item-ico">${itemIconMarkup(it)}</span>
      <div class="item-main"><div class="item-name">${def?.name ?? it.defId} <span class="muted small">×${it.count}</span></div></div>
      <div class="item-actions"><span class="muted small">${formatMoney((def?.price ?? 0) * it.count)}</span></div>
    </div>`;
  }).join('');
  return `<div class="modal-head"><h2 class="${ok ? 'win' : 'lose'}">${ok ? '撤离成功' : '行动失败'}</h2><span class="muted small">${ok ? '战利品已存入仓库' : '已自动存档'}</span></div>
    <p class="muted">${ok ? '你带着战利品离开了缄默地带。带出的物资已进入仓库，安全箱物品保留。' : '你倒在了缄默地带。随身物资全部遗失（安全箱物品保留）。'}</p>
    <div class="stats-grid">
      <div class="stat"><b>${r.kills}</b><span>击杀</span></div>
      <div class="stat"><b>${formatDuration(r.durationMs)}</b><span>存活时间</span></div>
      <div class="stat"><b>${formatMoney(value)}</b><span>${ok ? '带出价值' : '损失价值'}</span></div>
      <div class="stat"><b>${list.length}</b><span>物品组</span></div>
    </div>
    <div class="card">
      <div class="card-title">${ok ? '带出清单' : '损失清单'}</div>
      ${rows ? `<div class="list modal-scroll">${rows}</div>` : '<p class="muted">无</p>'}
    </div>
    <div class="modal-foot">
      <span class="muted small">${ok ? '已计入撤离统计' : '已计入阵亡统计'} · 配装已清空，现金与仓库保留</span>
      <button class="btn primary" data-action="result-close">返回基地</button>
    </div>`;
}

function renderModal() {
  if (!modalKind) {
    layerEl.classList.add('hidden');
    modalEl.innerHTML = '';
    return;
  }
  layerEl.classList.remove('hidden');
  let html = '';
  if (modalKind === 'pause') html = pauseHtml();
  else if (modalKind === 'bag') html = bagHtml();
  else if (modalKind === 'container') html = containerHtml();
  else if (modalKind === 'result') html = resultHtml();
  modalEl.innerHTML = html;
}

function clearInputState() {
  input.keys.clear();
  input.pressedKeys.clear();
  input.wheelDelta = 0;
  input.mouse.left = false;
  input.mouse.leftPressed = false;
  input.mouse.right = false;
  input.mouse.rightPressed = false;
  touch.reset();
}

function openModal(kind) {
  modalKind = kind;
  confirmAbort = false;
  if (raid) raid.setPaused(true);
  loop.setPaused(true);
  clearInputState();
  renderModal();
}

function closeModal() {
  if (!modalKind) return;
  const kind = modalKind;
  modalKind = null;
  layerEl.classList.add('hidden');
  modalEl.innerHTML = '';
  confirmAbort = false;
  clearTimeout(abortTimer);
  clearInputState();
  if (kind === 'result') {
    endRaid();
    loop.setPaused(true);
    currentResult = null;
    currentContainer = null;
    showMenu();
    return;
  }
  if (raid && raidActive) {
    raid.setPaused(false);
    loop.setPaused(false);
    loop.resetClock();
  }
}

layerEl.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn || btn.disabled) return;
  const action = btn.dataset.action;
  if (action === 'close-modal' || action === 'result-close') {
    clickSound();
    closeModal();
    return;
  }
  clickSound();
  if (action === 'abort-confirm') {
    if (!confirmAbort) {
      confirmAbort = true;
      renderModal();
      clearTimeout(abortTimer);
      abortTimer = setTimeout(() => { confirmAbort = false; if (modalKind === 'pause') renderModal(); }, 4000);
    } else {
      confirmAbort = false;
      clearTimeout(abortTimer);
      if (raid) raid.forceAbort();
      renderModal();
    }
    return;
  }
  if (action === 'take-loot') {
    if (raid && currentContainer) raid.takeLootItem(currentContainer, btn.dataset.uid);
    renderModal();
    return;
  }
  if (action === 'take-all') {
    if (raid && currentContainer) {
      for (const it of (currentContainer.loot || []).slice()) raid.takeLootItem(currentContainer, it.uid);
    }
    renderModal();
    return;
  }
  if (action === 'discard') {
    if (raid) raid.discardBackpackItem(Number(btn.dataset.index));
    renderModal();
  }
});

// ---------- raid lifecycle ----------
function hideMenu() {
  menuEl.classList.add('hidden');
}

function showMenu() {
  renderMenu();
  menuEl.classList.remove('hidden');
}

function startRaid() {
  if (!mapData) {
    toast('地图尚未加载完成');
    return;
  }
  if (raidActive) return;
  if (!stateManager.state.loadout.weapons.some(Boolean)) {
    toast('请先装备至少一把武器');
    currentTab = 'loadout';
    renderMenu();
    return;
  }
  unlockAudio();
  hideMenu();
  clearInputState();
  currentContainer = null;
  currentResult = null;
  raid = new Raid({ mapJson: mapData, stateManager, audio, input, touch, icons: touchIcons });
  raid.onResult = handleRaidResult;
  raid.onOpenBag = () => openModal('bag');
  raid.onOpenContainer = (container) => {
    currentContainer = container;
    openModal('container');
  };
  raid.onPauseRequest = () => openModal('pause');
  raidActive = true;
  loop.setPaused(false);
  loop.resetClock();
}

function handleRaidResult(result) {
  stateManager.applyRaidResult(result);
  currentResult = result;
  openModal('result');
}

function endRaid() {
  raidActive = false;
  raid = null;
  clearInputState();
}

// ---------- keyboard for modal / pause ----------
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (!raidActive && !modalKind) return;
  if (e.code === 'Tab') e.preventDefault();
  if (!modalKind) {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      openModal('pause');
    }
    return;
  }
  if (modalKind === 'result') {
    if (e.code === 'Escape' || e.code === 'Enter') {
      e.preventDefault();
      closeModal();
    }
    return;
  }
  if (modalKind === 'pause') {
    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      closeModal();
    }
    return;
  }
  if (modalKind === 'bag') {
    if (e.code === 'Escape' || e.code === 'Tab' || e.code === 'KeyB') {
      e.preventDefault();
      closeModal();
    }
    return;
  }
  if (modalKind === 'container') {
    if (e.code === 'Escape' || e.code === 'KeyE' || e.code === 'KeyF') {
      e.preventDefault();
      closeModal();
    }
  }
});

window.addEventListener('pointerdown', () => { unlockAudio(); }, { passive: true });
window.addEventListener('keydown', () => { unlockAudio(); }, { passive: true });

// ---------- debug / automation hooks ----------
window.__RAID2D__ = {
  engine: { name: ENGINE_NAME, version: ENGINE_VERSION },
  stateManager,
  get state() { return stateManager.state; },
  loop,
  input,
  touch,
  audio,
  isTouch,
  TABS,
  get raid() { return raid; },
  get raidActive() { return raidActive; },
  get modalKind() { return modalKind; },
  get currentTab() { return currentTab; },
  get mapReady() { return !!mapData; },
  get icons() { return touchIcons; },
  get art() { return artBank; },
  startRaid,
  closeModal,
  openModal,
  renderMenu,
  setTab(tab) { currentTab = tab; renderMenu(); },
  collision: { lineOfSight, circleHitsMap, raycastMap }
};

// ---------- boot ----------
async function boot() {
  fitCanvas();
  applyAudio();
  renderMenu();
  try {
    const loader = new AssetLoader('./');
    const [map, bundled, bank] = await Promise.all([
      loader.loadJSON('game/map.json'),
      loader.loadAll({
        images: {
          fire: 'game/icons/fire.png',
          search: 'game/icons/search.png',
          interact: 'game/icons/interact.png'
        }
      }),
      loadArtBank(loader)
    ]);
    artBank = bank;
    setArtBank(bank);
    mapData = map;
    mapData.tileImages = bank.tileImages();
    touchIcons = { ...bundled.images, ...bank.touchIcons() };
    renderMenu();
  } catch (err) {
    console.error(err);
    tabBodyEl.innerHTML = `<div class="card"><div class="card-title">加载失败</div>
      <p>无法读取 <code>game/map.json</code> 或 <code>game/icons/*.png</code>。请使用静态服务器打开：在项目目录运行 <code>python3 -m http.server 8000</code>，然后访问 <code>http://localhost:8000</code>，不要直接以 <code>file://</code> 打开 index.html（ES modules 与 fetch 需要 HTTP）。</p></div>`;
    return;
  }
  loop.start();
}

boot();
