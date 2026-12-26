// 缄默地带 | Silent Sector — headless Chromium end-to-end verification.
// Run: NODE_PATH=/usr/local/node/lib/node_modules node tests/e2e.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL = process.env.GAME_URL || 'http://127.0.0.1:8124/index.html';
const OUT = path.join(__dirname, 'shots');
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function check(name, ok, extra = '') {
  results.push({ name, ok: !!ok, extra });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
}
const sleep = (p, ms) => p.waitForTimeout(ms);

async function canvasPoint(page, ix, iy) {
  const rect = await page.locator('#game').boundingBox();
  return { x: rect.x + (ix / 640) * rect.width, y: rect.y + (iy / 360) * rect.height };
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: '/usr/bin/chromium',
    args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required']
  });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

  // ================= boot & menu =================
  await page.goto(URL);
  await page.waitForFunction(() => window.__RAID2D__ && window.__RAID2D__.mapReady, null, { timeout: 15000 });
  await sleep(page, 200);

  check('page title', (await page.title()) === '缄默地带 | Silent Sector', await page.title());
  const h1 = (await page.locator('.brand h1').innerText()).replace(/\s+/g, ' ').trim();
  check('title text 缄默地带 | Silent Sector', h1.includes('缄默地带') && h1.includes('Silent Sector'), h1);
  const tagline = (await page.locator('.tagline').innerText()).trim();
  check('tagline exact', tagline === '通讯断绝，危机潜伏。潜入缄默地带，搜集物资、击败对手，带着战利品成功撤离。', tagline);
  const tabs = (await page.locator('.tab').allInnerTexts()).join('/');
  check('menu tabs', tabs === '出发/配装/仓库/商店/设置', tabs);
  check('engine Durian2D', await page.evaluate(() => window.__RAID2D__.engine.name === 'Durian2D' && window.__RAID2D__.engine.version === '0.1.0'));
  const footerText = await page.locator('.footer').innerText();
  check('footer version v0.1.6', footerText.includes('v0.1.6'), footerText.split('\n')[0]);
  const guardStyle = await page.evaluate(() => {
    const pick = el => {
      const s = getComputedStyle(el);
      return [s.userSelect || s.webkitUserSelect, s.touchAction];
    };
    const allNone = [...document.querySelectorAll('*')].every(el => {
      const s = getComputedStyle(el);
      return (s.userSelect || s.webkitUserSelect) === 'none';
    });
    return {
      html: pick(document.documentElement),
      body: pick(document.body),
      canvas: pick(document.getElementById('game')),
      tab: pick(document.querySelector('.tab')),
      allNone
    };
  });
  check('global user-select none (html/body/canvas/menu)', guardStyle.allNone &&
    guardStyle.html[0] === 'none' && guardStyle.body[0] === 'none' &&
    guardStyle.canvas[0] === 'none' && guardStyle.tab[0] === 'none' &&
    guardStyle.body[1] === 'manipulation' && guardStyle.canvas[1] === 'none', JSON.stringify(guardStyle));
  const guardEvents = await page.evaluate(() => {
    const fire = (target, type) => {
      const ev = new Event(type, { bubbles: true, cancelable: true });
      target.dispatchEvent(ev);
      return ev.defaultPrevented;
    };
    const canvas = document.getElementById('game');
    const menu = document.querySelector('.tab');
    return {
      canvasContext: fire(canvas, 'contextmenu'),
      menuContext: fire(menu, 'contextmenu'),
      selectstart: fire(menu, 'selectstart'),
      dragstart: fire(canvas, 'dragstart')
    };
  });
  check('contextmenu/dragstart/selectstart prevented (canvas & DOM menu)',
    guardEvents.canvasContext && guardEvents.menuContext && guardEvents.selectstart && guardEvents.dragstart, JSON.stringify(guardEvents));
  check('initial money 1800', (await page.locator('#money-display').innerText()).includes('1,800'), await page.locator('#money-display').innerText());
  await page.screenshot({ path: path.join(OUT, '01-menu-deploy.png') });

  // ================= shop =================
  await page.locator('[data-action="tab"][data-tab="shop"]').click();
  await page.locator('[data-action="buy"][data-id="armor_light"]').click();
  let st = await page.evaluate(() => JSON.parse(JSON.stringify(window.__RAID2D__.state)));
  check('shop buy armor_light (800)', st.money === 1000 && st.loadout.armor && st.loadout.armor.defId === 'armor_light' && st.loadout.armorPoints === 50, `money=${st.money}`);

  // test-only funds so we can exercise multiple weapon slots & the helmet
  await page.evaluate(() => { window.__RAID2D__.state.money += 20000; window.__RAID2D__.renderMenu(); });
  await page.locator('[data-action="buy"][data-id="w_smg"]').click();
  await page.locator('[data-action="buy"][data-id="w_shotgun"]').click();
  await page.locator('[data-action="buy"][data-id="a_12g"]').click();
  await page.locator('[data-action="buy"][data-id="helmet_basic"]').click();
  st = await page.evaluate(() => JSON.parse(JSON.stringify(window.__RAID2D__.state)));
  check('buy weapons fill slots', st.loadout.weapons[0]?.defId === 'w_pistol' && st.loadout.weapons[1]?.defId === 'w_smg' && st.loadout.weapons[2]?.defId === 'w_shotgun' && st.loadout.weapons[3] === null,
    st.loadout.weapons.map(w => w && w.defId).join(','));
  check('buy helmet auto-equip', st.loadout.helmet && st.loadout.helmet.defId === 'helmet_basic');
  check('buy ammo 10 rounds', st.stash.some(i => i.defId === 'a_12g' && i.count === 10));
  check('money after purchases', st.money === 1000 + 20000 - 1200 - 1600 - 60 - 300, String(st.money));
  await page.screenshot({ path: path.join(OUT, '02-shop.png') });

  // ================= settings =================
  await page.locator('[data-action="tab"][data-tab="settings"]').click();
  await page.locator('#set-mouse').evaluate((el) => { el.value = '1.5'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.locator('#set-shake').check();
  st = await page.evaluate(() => JSON.parse(JSON.stringify(window.__RAID2D__.state)));
  check('settings mouseSens updated', st.settings.mouseSens === 1.5, String(st.settings.mouseSens));
  check('settings cameraShake toggled', st.settings.cameraShake === true);
  check('settings label updated', (await page.locator('#mouse-val').innerText()) === '1.50');
  await page.screenshot({ path: path.join(OUT, '03-settings.png') });

  // ================= stash =================
  await page.locator('[data-action="tab"][data-tab="stash"]').click();
  const bandageRow = page.locator('.item-row', { hasText: '绷带' });
  check('stash shows bandage', (await bandageRow.count()) === 1);
  await bandageRow.locator('[data-action="sell"]').click();
  const kitRow = page.locator('.item-row', { hasText: '急救包' });
  await kitRow.locator('[data-action="equip"]').click();
  st = await page.evaluate(() => JSON.parse(JSON.stringify(window.__RAID2D__.state)));
  check('sell adds 60% money', st.money === 1000 + 20000 - 3160 + 72, String(st.money));
  check('stash bandage sold', !st.stash.some(i => i.defId === 'med_bandage'));
  check('med_kit moved to backpack', st.loadout.backpack.cells.some(c => c && c.defId === 'med_kit') && !st.stash.some(i => i.defId === 'med_kit'));
  await page.screenshot({ path: path.join(OUT, '04-stash.png') });

  await page.locator('[data-action="tab"][data-tab="loadout"]').click();
  await page.screenshot({ path: path.join(OUT, '05-loadout.png') });

  // ================= start raid =================
  await page.locator('[data-action="tab"][data-tab="deploy"]').click();
  await page.screenshot({ path: path.join(OUT, '06-deploy.png') });
  await page.locator('[data-action="start"]').click();
  await page.waitForFunction(() => window.__RAID2D__.raidActive && !!window.__RAID2D__.raid, null, { timeout: 5000 });
  await sleep(page, 250);

  let info = await page.evaluate(() => {
    const r = window.__RAID2D__.raid;
    return {
      px: r.px, py: r.py, enemies: r.enemies.length, elites: r.enemies.filter(e => e.level >= 2).length,
      containers: r.containers.length, extractions: r.extractions.length,
      hp: r.hp, armor: r.armor, armorMax: r.armorMax, helmet: !!r.loadout.helmet,
      slot: r.currentSlot, el: r.elapsedMs, difficulty: r.difficulty,
      menuHidden: document.getElementById('menu').classList.contains('hidden')
    };
  });
  check('raid started, menu hidden', info.menuHidden);
  check('spawn at map S', Math.abs(info.px - 3.5) < 0.01 && Math.abs(info.py - 3.5) < 0.01, `${info.px},${info.py}`);
  check('normal difficulty: 7 enemies / 3 elites', info.enemies === 7 && info.elites === 3, `${info.enemies}/${info.elites}`);
  check('map has 9 containers + 2 extractions', info.containers === 9 && info.extractions === 2);
  check('loadout applied (hp/armor/helmet/M9)', info.hp === 100 && info.armor === 50 && info.armorMax === 50 && info.helmet && info.slot === 0, JSON.stringify(info));
  await page.screenshot({ path: path.join(OUT, '07-raid-start.png') });

  // ================= movement =================
  const pos0 = await page.evaluate(() => ({ x: __RAID2D__.raid.px, y: __RAID2D__.raid.py, el: __RAID2D__.raid.elapsedMs }));
  await page.keyboard.down('KeyD');
  await sleep(page, 450);
  await page.keyboard.up('KeyD');
  const pos1 = await page.evaluate(() => ({ x: __RAID2D__.raid.px, y: __RAID2D__.raid.py, el: __RAID2D__.raid.elapsedMs, anim: __RAID2D__.raid.playerAnim.frame }));
  check('WASD move right (D)', pos1.x > pos0.x + 0.5, `${pos0.x.toFixed(2)} -> ${pos1.x.toFixed(2)}`);
  check('clock advances', pos1.el > pos0.el + 200, `${pos0.el.toFixed(0)} -> ${pos1.el.toFixed(0)}`);
  await page.keyboard.down('KeyS');
  await sleep(page, 350);
  await page.keyboard.up('KeyS');
  const pos2 = await page.evaluate(() => ({ x: __RAID2D__.raid.px, y: __RAID2D__.raid.py }));
  check('WASD move down (S)', pos2.y > pos1.y + 0.3, `${pos1.y.toFixed(2)} -> ${pos2.y.toFixed(2)}`);
  await page.keyboard.down('ArrowLeft');
  await sleep(page, 250);
  await page.keyboard.up('ArrowLeft');
  const pos3 = await page.evaluate(() => ({ x: __RAID2D__.raid.px }));
  check('arrow keys move', pos3.x < pos2.x - 0.2, `${pos2.x.toFixed(2)} -> ${pos3.x.toFixed(2)}`);

  // ================= mouse aim + shoot + reload =================
  const aimPt = await canvasPoint(page, 320 + 90, 180);
  await page.mouse.move(aimPt.x, aimPt.y);
  await sleep(page, 200);
  const aimed = await page.evaluate(() => ({ angle: __RAID2D__.raid.angle, inside: __RAID2D__.input.mouse.inside }));
  check('mouse aim updates angle', aimed.inside && Math.abs(aimed.angle) < 0.25, `angle=${aimed.angle.toFixed(3)}`);
  await page.mouse.down();
  await sleep(page, 320);
  await page.mouse.up();
  await sleep(page, 120);
  const afterShots = await page.evaluate(() => {
    const r = __RAID2D__.raid;
    const w = r.loadout.weapons[0];
    const reserve = r.loadout.backpack.cells.filter(c => c && c.defId === 'a_9mm').reduce((n, c) => n + c.count, 0);
    return { mag: w.mag, reserve, projectiles: r.projectiles.length, muzzle: r.muzzleTimer, floatTexts: r.floatTexts.length };
  });
  check('left click fires M9', afterShots.mag < 12 && afterShots.mag >= 10, `mag=${afterShots.mag}`);
  const shotsFired = 12 - afterShots.mag;

  await page.keyboard.press('KeyR');
  await sleep(page, 180);
  const reloading = await page.evaluate(() => ({ reloading: __RAID2D__.raid.reloadTimer > 0, hudReloading: __RAID2D__.raid.getHud().reloading }));
  check('R starts reload', reloading.reloading && reloading.hudReloading);
  await page.waitForFunction(() => window.__RAID2D__.raid.reloadTimer === 0, null, { timeout: 4000 });
  const afterReload = await page.evaluate(() => {
    const r = __RAID2D__.raid;
    const w = r.loadout.weapons[0];
    const reserve = r.loadout.backpack.cells.filter(c => c && c.defId === 'a_9mm').reduce((n, c) => n + c.count, 0);
    return { mag: w.mag, reserve };
  });
  check('reload refills mag from backpack', afterReload.mag === 12 && afterReload.reserve === 48 - shotsFired, `mag=${afterReload.mag}, reserve=${afterReload.reserve}`);

  // ================= weapon switching =================
  await page.keyboard.press('Digit2');
  await sleep(page, 120);
  check('key 2 switches to MPX', (await page.evaluate(() => __RAID2D__.raid.currentSlot)) === 1);
  const wp = await canvasPoint(page, 400, 180);
  await page.mouse.move(wp.x, wp.y);
  await page.mouse.wheel(0, 120);
  await sleep(page, 150);
  check('wheel cycles to M870', (await page.evaluate(() => __RAID2D__.raid.currentSlot)) === 2);
  await page.keyboard.press('Digit4');
  await sleep(page, 100);
  check('empty slot 4 ignored', (await page.evaluate(() => __RAID2D__.raid.currentSlot)) === 2);
  await page.keyboard.press('Digit1');
  await sleep(page, 120);
  check('key 1 back to M9', (await page.evaluate(() => __RAID2D__.raid.currentSlot)) === 0);

  // ================= container search =================
  const contSetup = await page.evaluate(() => {
    const A = window.__RAID2D__;
    const r = A.raid;
    const c = r.containers[0];
    for (let rad = 1.0; rad <= 1.6; rad += 0.1) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
        const x = c.x + Math.cos(a) * rad;
        const y = c.y + Math.sin(a) * rad;
        if (A.collision.circleHitsMap(r.map, x, y, 0.3)) continue;
        if (!A.collision.lineOfSight(r.map, x, y, c.x, c.y)) continue;
        r.teleport(x, y);
        return { ok: true, id: c.id, label: c.label, kind: c.kind };
      }
    }
    return { ok: false };
  });
  check('teleport next to container', contSetup.ok, JSON.stringify(contSetup));
  await sleep(page, 150);
  const beforeLoot = await page.evaluate(() => {
    const r = __RAID2D__.raid;
    const cells = r.loadout.backpack.cells.filter(Boolean);
    return { used: cells.length, total: cells.reduce((n, c) => n + c.count, 0), prompt: r.prompt, nearest: r.nearestContainer?.id ?? null };
  });
  check('container prompt shown', (beforeLoot.prompt || '').includes('搜索') && beforeLoot.nearest === contSetup.id, beforeLoot.prompt || 'null');
  await page.keyboard.press('KeyE');
  await sleep(page, 200);
  const contAfter = await page.evaluate(() => {
    const r = __RAID2D__.raid;
    const c = r.containers[0];
    const cells = r.loadout.backpack.cells.filter(Boolean);
    return {
      searched: c.searched, lootLeft: c.loot ? c.loot.length : -1, used: cells.length,
      total: cells.reduce((n, x) => n + x.count, 0), modal: __RAID2D__.modalKind
    };
  });
  let modalAfterSearch = contAfter.modal;
  if (modalAfterSearch === 'container') {
    await page.screenshot({ path: path.join(OUT, '08-container-modal.png') });
    const takeAll = page.locator('[data-action="take-all"]');
    if (await takeAll.count() && await takeAll.isEnabled()) await takeAll.click();
    await page.locator('#modal [data-action="close-modal"]').click();
    await sleep(page, 150);
    modalAfterSearch = await page.evaluate(() => __RAID2D__.modalKind);
  }
  const contFinal = await page.evaluate(() => {
    const r = __RAID2D__.raid;
    const c = r.containers[0];
    const cells = r.loadout.backpack.cells.filter(Boolean);
    return { searched: c.searched, lootLeft: c.loot ? c.loot.length : -1, used: cells.length, total: cells.reduce((n, x) => n + x.count, 0), modal: __RAID2D__.modalKind };
  });
  check('E searches container (auto loot)', contFinal.searched && contFinal.modal === null, `${contSetup.label} searched=${contFinal.searched}`);
  check('backpack gained loot', contFinal.total > beforeLoot.total && contFinal.lootLeft === 0, `items ${beforeLoot.total} -> ${contFinal.total}, leftover=${contFinal.lootLeft}`);

  // ================= pause freeze =================
  await page.keyboard.press('Escape');
  await sleep(page, 180);
  const pauseInfo = await page.evaluate(() => ({
    modal: __RAID2D__.modalKind, loopPaused: __RAID2D__.loop.paused, raidPaused: __RAID2D__.raid.paused,
    el: __RAID2D__.raid.elapsedMs, px: __RAID2D__.raid.px, enemies: __RAID2D__.raid.enemies.map(e => [e.x, e.y])
  }));
  check('Esc opens pause & freezes loop', pauseInfo.modal === 'pause' && pauseInfo.loopPaused && pauseInfo.raidPaused, JSON.stringify({ modal: pauseInfo.modal, loopPaused: pauseInfo.loopPaused }));
  await page.screenshot({ path: path.join(OUT, '09-pause.png') });
  await sleep(page, 600);
  const pauseAfter = await page.evaluate(() => ({
    el: __RAID2D__.raid.elapsedMs, px: __RAID2D__.raid.px, enemies: __RAID2D__.raid.enemies.map(e => [e.x, e.y])
  }));
  check('pause freezes time & enemies', pauseAfter.el === pauseInfo.el && pauseAfter.px === pauseInfo.px &&
    JSON.stringify(pauseAfter.enemies) === JSON.stringify(pauseInfo.enemies), `el ${pauseInfo.el.toFixed(0)} -> ${pauseAfter.el.toFixed(0)}`);
  await page.keyboard.press('Escape');
  await sleep(page, 300);
  const resumed = await page.evaluate(() => ({ modal: __RAID2D__.modalKind, loopPaused: __RAID2D__.loop.paused, el: __RAID2D__.raid.elapsedMs }));
  check('Esc resumes raid', resumed.modal === null && !resumed.loopPaused && resumed.el > pauseInfo.el + 100, `el=${resumed.el.toFixed(0)}`);

  // ================= bag modal freeze =================
  await page.keyboard.press('Tab');
  await sleep(page, 180);
  const bagInfo = await page.evaluate(() => ({ modal: __RAID2D__.modalKind, loopPaused: __RAID2D__.loop.paused, el: __RAID2D__.raid.elapsedMs }));
  check('Tab opens bag & freezes', bagInfo.modal === 'bag' && bagInfo.loopPaused);
  await page.screenshot({ path: path.join(OUT, '10-bag.png') });
  await sleep(page, 400);
  const bagFrozen = await page.evaluate(() => __RAID2D__.raid.elapsedMs);
  check('bag freezes time', bagFrozen === bagInfo.el);
  await page.keyboard.press('Tab');
  await sleep(page, 250);
  const bagClosed = await page.evaluate(() => ({ modal: __RAID2D__.modalKind, el: __RAID2D__.raid.elapsedMs }));
  check('Tab closes bag', bagClosed.modal === null && bagClosed.el > bagInfo.el + 50);

  // ================= damage / armor / helmet / med =================
  const dmg = await page.evaluate(() => {
    const r = __RAID2D__.raid;
    r.damagePlayer(10);
    return { hp: r.hp, armor: r.armor, flash: r.hurtFlash };
  });
  const expArmor = 50 - 6.5;
  const expHp = 100 - (10 - 6.5) * 0.85;
  check('damage absorbed by armor (65%) + helmet (15%)', Math.abs(dmg.armor - expArmor) < 1e-6 && Math.abs(dmg.hp - expHp) < 1e-6 && dmg.flash === 1,
    `hp=${dmg.hp.toFixed(3)} armor=${dmg.armor.toFixed(3)}`);
  await sleep(page, 120);
  const hurtState = await page.evaluate(() => ({ flash: __RAID2D__.raid.hurtFlash, hp: __RAID2D__.raid.hp }));
  check('hurt flash decays', hurtState.flash < 1 && hurtState.flash > 0, hurtState.flash.toFixed(2));

  // med (Q): lower hp, use bandage from pockets
  await page.evaluate(() => { __RAID2D__.raid.hp = 50; });
  const medBefore = await page.evaluate(() => {
    const p = __RAID2D__.raid.loadout.pockets[0];
    return { defId: p?.defId, count: p?.count ?? 0 };
  });
  await page.keyboard.press('KeyQ');
  await sleep(page, 120);
  const medAfter = await page.evaluate(() => {
    const r = __RAID2D__.raid;
    const p = r.loadout.pockets[0];
    return { hp: r.hp, count: p?.count ?? 0, meds: r.countMeds() };
  });
  check('Q uses bandage (+25 hp)', medAfter.hp === 75 && medBefore.defId === 'med_bandage' && medAfter.count === medBefore.count - 1, `hp=${medAfter.hp} bandage ${medBefore.count}->${medAfter.count}`);

  // ================= kill an enemy =================
  const killSetup = await page.evaluate(() => {
    const A = window.__RAID2D__;
    const r = A.raid;
    for (const e of r.enemies) {
      if (e.state === 'dead') continue;
      for (let d = 3.0; d <= 3.8; d += 0.2) {
        for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
          const x = e.x + Math.cos(a) * d;
          const y = e.y + Math.sin(a) * d;
          if (A.collision.circleHitsMap(r.map, x, y, 0.3)) continue;
          if (!A.collision.lineOfSight(r.map, x, y, e.x, e.y)) continue;
          r.teleport(x, y);
          return { ok: true, enemyId: e.id, level: e.level, ex: e.x, ey: e.y };
        }
      }
    }
    return { ok: false };
  });
  check('teleport to LoS position near enemy', killSetup.ok, JSON.stringify(killSetup));
  await sleep(page, 160);
  const rect = await page.locator('#game').boundingBox();
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
  await page.mouse.down();
  let killed = false;
  for (let i = 0; i < 90; i++) {
    const s = await page.evaluate((eid) => {
      const r = __RAID2D__.raid;
      const e = r.enemies.find(x => x.id === eid);
      const sp = e ? r.camera.worldToScreen(e.x, e.y, 1) : null;
      return { dead: !e || e.state === 'dead', sx: sp?.x, sy: sp?.y, kills: r.kills, phase: r.phase, hp: r.hp, armor: r.armor };
    }, killSetup.enemyId);
    if (s.dead) { killed = true; break; }
    if (s.phase !== 'playing') break;
    const cx = rect.x + (s.sx / 640) * rect.width;
    const cy = rect.y + (s.sy / 360) * rect.height;
    await page.mouse.move(cx, cy);
    await sleep(page, 70);
  }
  await page.mouse.up();
  await sleep(page, 200);
  await page.screenshot({ path: path.join(OUT, '11-raid-combat.png') });
  const killRes = await page.evaluate((eid) => {
    const r = __RAID2D__.raid;
    const e = r.enemies.find(x => x.id === eid);
    const corpse = r.containers.find(c => c.corpseEnemyId === eid);
    return {
      dead: e?.state === 'dead', kills: r.kills, phase: r.phase, hp: r.hp, armor: r.armor,
      corpse: corpse ? { kind: corpse.kind, dynamic: corpse.dynamic, lootCount: corpse.loot?.length ?? 0 } : null,
      engaged: r.enemies.filter(x => x.state === 'engage' || x.state === 'investigate').length,
      hitMarker: r.hitMarker
    };
  }, killSetup.enemyId);
  check('enemy killed by player fire', killed && killRes.dead && killRes.kills === 1 && killRes.phase === 'playing', JSON.stringify(killRes));
  check('corpse container spawned with loot', killRes.corpse && killRes.corpse.kind === 'corpse' && killRes.corpse.dynamic && killRes.corpse.lootCount >= 1, JSON.stringify(killRes.corpse));

  // ================= extraction =================
  const exSetup = await page.evaluate(() => {
    const A = window.__RAID2D__;
    const r = A.raid;
    const ex = r.extractions[0];
    for (let rad = 1.0; rad <= 1.9; rad += 0.1) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
        const x = ex.x + Math.cos(a) * rad;
        const y = ex.y + Math.sin(a) * rad;
        if (A.collision.circleHitsMap(r.map, x, y, 0.3)) continue;
        r.teleport(x, y);
        return { ok: true, label: ex.label, id: ex.id };
      }
    }
    return { ok: false };
  });
  check('teleport into extraction zone', exSetup.ok, JSON.stringify(exSetup));
  await sleep(page, 150);
  const exPrompt = await page.evaluate(() => ({ prompt: __RAID2D__.raid.prompt, nearest: __RAID2D__.raid.nearestExtraction?.id ?? null, hp: __RAID2D__.raid.hp }));
  check('extraction prompt shown', (exPrompt.prompt || '').includes('按住') && (exPrompt.prompt || '').includes('撤离'), exPrompt.prompt || 'null');
  await page.keyboard.down('KeyE');
  await sleep(page, 1500);
  const mid = await page.evaluate(() => ({ phase: __RAID2D__.raid.phase, prog: __RAID2D__.raid.extractionProgress, modal: __RAID2D__.modalKind }));
  check('holding E progresses extraction', mid.phase === 'extracting' && mid.prog > 0.2 && mid.prog < 0.95, JSON.stringify(mid));
  await page.waitForFunction(() => window.__RAID2D__.modalKind === 'result', null, { timeout: 8000 });
  await page.keyboard.up('KeyE');
  await sleep(page, 200);
  const exResult = await page.evaluate(() => {
    const A = window.__RAID2D__;
    const r = A.raid;
    const s = A.state;
    return {
      modal: A.modalKind, outcome: r.result?.outcome, kills: r.result?.kills, brought: r.result?.broughtOut?.length ?? 0,
      extracts: s.extracts, raids: s.raids, deaths: s.deaths, money: s.money,
      stashDefs: s.stash.map(i => i.defId),
      loadoutWeapons: s.loadout.weapons.map(w => w && w.defId),
      modalText: document.getElementById('modal').innerText.slice(0, 120)
    };
  });
  check('extraction result modal', exResult.modal === 'result' && exResult.outcome === 'extracted' && exResult.modalText.includes('撤离成功'), exResult.outcome);
  check('stats updated on extract', exResult.extracts === 1 && exResult.raids === 1 && exResult.deaths === 0 && exResult.kills === 1, JSON.stringify({ e: exResult.extracts, r: exResult.raids, k: exResult.kills }));
  check('brought-out gear back to stash', ['w_pistol', 'w_smg', 'w_shotgun', 'armor_light', 'helmet_basic'].every(d => exResult.stashDefs.includes(d)), exResult.stashDefs.join(','));
  check('loadout emptied after raid', exResult.loadoutWeapons.every(w => !w), JSON.stringify(exResult.loadoutWeapons));
  await page.screenshot({ path: path.join(OUT, '12-result-extracted.png') });

  await page.locator('[data-action="result-close"]').click();
  await sleep(page, 250);
  const backMenu = await page.evaluate(() => ({
    menuHidden: document.getElementById('menu').classList.contains('hidden'),
    raidActive: __RAID2D__.raidActive, modal: __RAID2D__.modalKind,
    saved: JSON.parse(localStorage.getItem('silent-sector-save-v1') || 'null')
  }));
  check('back to base menu', !backMenu.menuHidden && !backMenu.raidActive && backMenu.modal === null);
  check('localStorage saved after extract', backMenu.saved && backMenu.saved.extracts === 1 && backMenu.saved.raids === 1 && backMenu.saved.settings.mouseSens === 1.5 && backMenu.saved.loadout.weapons.every(w => w === null));

  // ================= reload / persistence =================
  await page.reload();
  await page.waitForFunction(() => window.__RAID2D__ && window.__RAID2D__.mapReady, null, { timeout: 15000 });
  await sleep(page, 200);
  const persisted = await page.evaluate(() => {
    const s = window.__RAID2D__.state;
    return {
      money: s.money, extracts: s.extracts, raids: s.raids, deaths: s.deaths,
      stashDefs: s.stash.map(i => i.defId), sens: s.settings.mouseSens, shake: s.settings.cameraShake,
      weapons: s.loadout.weapons, moneyText: document.getElementById('money-display').innerText,
      statsText: document.getElementById('wallet-stats').innerText
    };
  });
  check('reload keeps money/stats', persisted.extracts === 1 && persisted.raids === 1 && persisted.deaths === 0 && persisted.money === exResult.money && persisted.money > 0, `money=${persisted.money}`);
  check('reload keeps stash & settings', persisted.stashDefs.includes('w_pistol') && persisted.stashDefs.includes('w_smg') && persisted.sens === 1.5 && persisted.shake === true, persisted.stashDefs.join(','));
  check('reload menu reflects save', persisted.moneyText.includes(persisted.money.toLocaleString('en-US')) && persisted.statsText.includes('撤离 1'), `${persisted.moneyText} | ${persisted.statsText}`);

  // ================= second raid: equip via stash UI, safe box, death =================
  await page.locator('[data-action="tab"][data-tab="stash"]').click();
  const smgRow = page.locator('.item-row', { hasText: 'MPX 冲锋枪' });
  check('stash shows extracted MPX', (await smgRow.count()) === 1);
  await smgRow.locator('[data-action="equip-slot"][data-slot="0"]').click();
  const mp5St = await page.evaluate(() => __RAID2D__.state.loadout.weapons[0]?.defId);
  check('equip weapon from stash to slot 1', mp5St === 'w_smg', String(mp5St));
  // move armor into the safe box (tests safe persistence on death)
  const armorRow = page.locator('.item-row', { hasText: '轻型防弹衣' });
  await armorRow.locator('[data-action="stash-to-safe"]').click();
  const safeSt = await page.evaluate(() => __RAID2D__.state.loadout.safe.cells.filter(Boolean).map(c => c.defId));
  check('stash item moved into safe box', safeSt.includes('armor_light'), JSON.stringify(safeSt));

  await page.locator('[data-action="tab"][data-tab="deploy"]').click();
  await page.locator('[data-action="start"]').click();
  await page.waitForFunction(() => window.__RAID2D__.raidActive && !!window.__RAID2D__.raid, null, { timeout: 5000 });
  await sleep(page, 200);
  const secondRaid = await page.evaluate(() => {
    const r = __RAID2D__.raid;
    return { slot: r.currentSlot, weapon: r.currentWeapon?.defId, armorMax: r.armorMax, enemies: r.enemies.length, extractions: r.extractions.length };
  });
  check('second raid uses equipped MPX, no armor', secondRaid.slot === 0 && secondRaid.weapon === 'w_smg' && secondRaid.armorMax === 0, JSON.stringify(secondRaid));

  await page.evaluate(() => window.__RAID2D__.raid.forceAbort());
  await sleep(page, 250);
  const deadRes = await page.evaluate(() => {
    const A = window.__RAID2D__;
    const s = A.state;
    return {
      modal: A.modalKind, outcome: A.raid?.result?.outcome, text: document.getElementById('modal').innerText.slice(0, 100),
      deaths: s.deaths, raids: s.raids, extracts: s.extracts,
      safe: s.loadout.safe.cells.filter(Boolean).map(c => c.defId),
      weapons: s.loadout.weapons.map(w => w && w.defId),
      saved: JSON.parse(localStorage.getItem('silent-sector-save-v1') || 'null')
    };
  });
  check('death result modal', deadRes.modal === 'result' && deadRes.outcome === 'dead' && deadRes.text.includes('行动失败'), deadRes.outcome);
  check('death stats + loadout wiped, safe kept', deadRes.deaths === 1 && deadRes.raids === 2 && deadRes.weapons.every(w => !w) && deadRes.safe.includes('armor_light'), JSON.stringify({ d: deadRes.deaths, r: deadRes.raids, safe: deadRes.safe }));
  check('death saved to localStorage', deadRes.saved && deadRes.saved.deaths === 1 && deadRes.saved.loadout.safe.cells.some(c => c && c.defId === 'armor_light'));
  await page.screenshot({ path: path.join(OUT, '13-result-dead.png') });
  await page.locator('[data-action="result-close"]').click();
  await sleep(page, 200);
  const afterDead = await page.evaluate(() => ({
    menuHidden: document.getElementById('menu').classList.contains('hidden'),
    startDisabled: document.querySelector('[data-action="start"]').disabled,
    statsText: document.getElementById('wallet-stats').innerText
  }));
  check('menu after death: start disabled (no weapon)', !afterDead.menuHidden && afterDead.startDisabled && afterDead.statsText.includes('阵亡 1'), JSON.stringify(afterDead));

  await ctx.close();

  // ================= touch controls (mobile emulation) =================
  const tctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const tpage = await tctx.newPage();
  tpage.on('pageerror', e => errors.push('TOUCH PAGEERROR: ' + e.message));
  tpage.on('console', m => { if (m.type() === 'error') errors.push('TOUCH CONSOLE: ' + m.text()); });
  await tpage.goto(URL + '?touch=1');
  await tpage.waitForFunction(() => window.__RAID2D__ && window.__RAID2D__.mapReady, null, { timeout: 15000 });
  await sleep(tpage, 200);
  check('touch mode detected', await tpage.evaluate(() => __RAID2D__.isTouch === true && __RAID2D__.touch.enabled === true));

  const tIcons = await tpage.evaluate(() => {
    const i = window.__RAID2D__.icons || {};
    const pick = img => img ? [img.complete, img.naturalWidth, img.naturalHeight] : null;
    const c = document.getElementById('game').getContext('2d');
    return { fire: pick(i.fire), search: pick(i.search), interact: pick(i.interact), alpha: c.getContextAttributes().alpha };
  });
  check('touch icons loaded', JSON.stringify(tIcons) === JSON.stringify({ fire: [true, 128, 128], search: [true, 256, 128], interact: [true, 128, 128], alpha: true }), JSON.stringify(tIcons));

  const tDraw = await tpage.evaluate(() => {
    const tt = __RAID2D__.touch;
    const arcs = [], fills = [], strokes = [];
    const fakeCtx = {
      fillStyle: '', strokeStyle: '', lineWidth: 0, globalAlpha: 1,
      save() {}, restore() {}, beginPath() {},
      arc(x, y, r) { arcs.push([x, y, r]); },
      fill() { fills.push(this.fillStyle); },
      stroke() { strokes.push(this.strokeStyle); }
    };
    const fakeUi = { text() {} };
    const iconIds = new Set(['fire', 'interact']);
    tt.draw(fakeCtx, fakeUi, { hasIcon: id => iconIds.has(id) });
    const buttonFills = fills.filter(c => c === 'rgba(20,26,20,0.42)').length;
    const buttonStrokes = strokes.filter(c => c === 'rgba(210,230,190,0.50)').length;
    const iconArcs = arcs.length;
    arcs.length = 0; fills.length = 0; strokes.length = 0;
    tt.draw(fakeCtx, fakeUi, { hasIcon: () => true });
    return { iconArcs, noBaseArcs: arcs.length, buttonFills, buttonStrokes };
  });
  check('touch text buttons draw dark discs (no cream backing)', tDraw.iconArcs === 7 && tDraw.buttonFills === 5 && tDraw.buttonStrokes === 5 && tDraw.noBaseArcs === 2, JSON.stringify(tDraw));

  const tHit = await tpage.evaluate(() => {
    const t = __RAID2D__.touch;
    const idAt = (x, y) => t._hitButton(x, y)?.id ?? null;
    return {
      centers: [idAt(574, 306), idAt(506, 320), idAt(568, 238), idAt(500, 254), idAt(438, 322), idAt(612, 100), idAt(612, 146)].join(','),
      edges: [idAt(531, 315), idAt(612, 125)].join(',')
    };
  });
  check('touch hit test picks nearest button in overlap', tHit.centers === 'fire,reload,switch,interact,med,bag,pause' && tHit.edges === 'reload,pause', JSON.stringify(tHit));

  // buy an MPX for switching test
  await tpage.evaluate(() => { window.__RAID2D__.state.money += 5000; window.__RAID2D__.renderMenu(); });
  await tpage.locator('[data-action="tab"][data-tab="shop"]').tap();
  await tpage.locator('[data-action="buy"][data-id="w_smg"]').tap();
  await tpage.locator('[data-action="tab"][data-tab="deploy"]').tap();
  await tpage.locator('[data-action="start"]').tap();
  await tpage.waitForFunction(() => window.__RAID2D__.raidActive && !!window.__RAID2D__.raid, null, { timeout: 5000 });
  await sleep(tpage, 250);
  const tRect = await tpage.locator('#game').boundingBox();
  check('canvas fits mobile viewport', Math.abs(tRect.width / tRect.height - 640 / 360) < 0.01 && tRect.width <= 844 && tRect.height <= 390, `${tRect.width}x${tRect.height}`);
  check('canvas fills mobile height (1-2x fractional scale)', tRect.height >= 389 && tRect.width > 640 && tRect.width <= 844, `${tRect.width}x${tRect.height}`);
  check('touch idle interact mode', (await tpage.evaluate(() => __RAID2D__.raid.touchInteractMode)) === 'interact');
  const firePix = await buttonPixels(tpage, 574, 306, 38);
  const interIdlePix = await buttonPixels(tpage, 500, 254, 26);
  check('hand-drawn fire button drawn (no cream fill + ink)', firePix.cream === 0 && firePix.ink > 20, JSON.stringify(firePix));
  check('hand-drawn interact button drawn (no cream fill + ink)', interIdlePix.cream === 0 && interIdlePix.ink > 20, JSON.stringify(interIdlePix));

  async function tpointer(tpage, type, ix, iy, id = 1) {
    await tpage.evaluate(([type, ix, iy, id]) => {
      const c = document.getElementById('game');
      const rect = c.getBoundingClientRect();
      const clientX = rect.left + (ix / 640) * rect.width;
      const clientY = rect.top + (iy / 360) * rect.height;
      const target = type === 'pointerdown' ? c : window;
      target.dispatchEvent(new PointerEvent(type, {
        bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch',
        isPrimary: id === 1, clientX, clientY, button: 0, buttons: type === 'pointerup' ? 0 : 1
      }));
    }, [type, ix, iy, id]);
  }

  async function buttonPixels(tpage, cx, cy, r) {
    return tpage.evaluate(([cx, cy, r]) => {
      const c = document.getElementById('game').getContext('2d');
      const size = Math.ceil(r * 2) + 2;
      const x0 = Math.round(cx - r);
      const y0 = Math.round(cy - r);
      const d = c.getImageData(x0, y0, size, size).data;
      let cream = 0, ink = 0;
      const lim = r * r;
      for (let yy = 0; yy < size; yy++) {
        for (let xx = 0; xx < size; xx++) {
          const dx = x0 + xx - cx;
          const dy = y0 + yy - cy;
          if (dx * dx + dy * dy > lim) continue;
          const i = (yy * size + xx) * 4;
          const R = d[i], G = d[i + 1], B = d[i + 2];
          if (Math.abs(R - 233) <= 14 && Math.abs(G - 225) <= 14 && Math.abs(B - 200) <= 14) cream++;
          if (Math.max(R, G, B) < 80) ink++;
        }
      }
      return { cream, ink };
    }, [cx, cy, r]);
  }

  // joystick move
  const tp0 = await tpage.evaluate(() => ({ x: __RAID2D__.raid.px, y: __RAID2D__.raid.py }));
  await tpointer(tpage, 'pointerdown', 84, 282, 1);
  await tpointer(tpage, 'pointermove', 126, 282, 1);
  await sleep(tpage, 450);
  const tp1 = await tpage.evaluate(() => ({ x: __RAID2D__.raid.px, jx: __RAID2D__.touch.joystick.moveX, active: __RAID2D__.touch.joystick.active }));
  await tpointer(tpage, 'pointerup', 126, 282, 1);
  await sleep(tpage, 120);
  const tp2 = await tpage.evaluate(() => ({ jx: __RAID2D__.touch.joystick.moveX, active: __RAID2D__.touch.joystick.active }));
  check('touch joystick moves player', tp1.x > tp0.x + 0.5 && tp1.jx > 0.5 && tp1.active, `px ${tp0.x.toFixed(2)} -> ${tp1.x.toFixed(2)} (jx=${tp1.jx.toFixed(2)})`);
  check('touch joystick releases', tp2.jx === 0 && !tp2.active);

  // fire button (hold)
  await tpointer(tpage, 'pointerdown', 574, 306, 2);
  await sleep(tpage, 420);
  await tpointer(tpage, 'pointerup', 574, 306, 2);
  await sleep(tpage, 120);
  const tfired = await tpage.evaluate(() => ({ mag: __RAID2D__.raid.loadout.weapons[0].mag, slot: __RAID2D__.raid.currentSlot }));
  check('touch fire button shoots M9', tfired.mag < 12 && tfired.slot === 0, `mag=${tfired.mag}`);

  await tpointer(tpage, 'pointerdown', 574, 306, 21);
  await tpointer(tpage, 'pointerdown', 574, 306, 22);
  await tpointer(tpage, 'pointerup', 574, 306, 22);
  const heldAfterSecondUp = await tpage.evaluate(() => __RAID2D__.touch.held('fire'));
  await tpointer(tpage, 'pointerup', 574, 306, 21);
  const heldAfterAllUp = await tpage.evaluate(() => __RAID2D__.touch.held('fire'));
  check('touch hold survives second finger release', heldAfterSecondUp === true && heldAfterAllUp === false, JSON.stringify({ heldAfterSecondUp, heldAfterAllUp }));

  // switch button tap -> MPX
  await tpointer(tpage, 'pointerdown', 568, 238, 3);
  await sleep(tpage, 60);
  await tpointer(tpage, 'pointerup', 568, 238, 3);
  await sleep(tpage, 160);
  const tsw = await tpage.evaluate(() => ({ slot: __RAID2D__.raid.currentSlot, weapon: __RAID2D__.raid.currentWeapon?.defId }));
  check('touch switch button cycles weapon', tsw.slot === 1 && tsw.weapon === 'w_smg', JSON.stringify(tsw));

  // fire MPX (auto) + reload button
  await tpointer(tpage, 'pointerdown', 574, 306, 4);
  await sleep(tpage, 450);
  await tpointer(tpage, 'pointerup', 574, 306, 4);
  await sleep(tpage, 120);
  const tmp5 = await tpage.evaluate(() => ({ mag: __RAID2D__.raid.loadout.weapons[1].mag }));
  check('touch auto fire with MPX', tmp5.mag < 30 && tmp5.mag > 20, `mag=${tmp5.mag}`);
  await tpointer(tpage, 'pointerdown', 506, 320, 5);
  await sleep(tpage, 60);
  await tpointer(tpage, 'pointerup', 506, 320, 5);
  await sleep(tpage, 200);
  const trel = await tpage.evaluate(() => ({ reloading: __RAID2D__.raid.reloadTimer > 0 }));
  check('touch reload button starts reload', trel.reloading);
  await tpage.waitForFunction(() => window.__RAID2D__.raid.reloadTimer === 0, null, { timeout: 4000 });
  const trelDone = await tpage.evaluate(() => ({ mag: __RAID2D__.raid.loadout.weapons[1].mag }));
  check('touch reload finishes', trelDone.mag === 30, `mag=${trelDone.mag}`);
  await tpage.screenshot({ path: path.join(OUT, '14-touch-raid.png') });

  // touch med button
  await tpage.evaluate(() => { __RAID2D__.raid.hp = 50; });
  await tpointer(tpage, 'pointerdown', 438, 322, 6);
  await sleep(tpage, 60);
  await tpointer(tpage, 'pointerup', 438, 322, 6);
  await sleep(tpage, 160);
  const tmed = await tpage.evaluate(() => ({ hp: __RAID2D__.raid.hp }));
  check('touch med button heals', tmed.hp === 75, `hp=${tmed.hp}`);

  // touch interact/search near container
  const tcont = await tpage.evaluate(() => {
    const A = window.__RAID2D__;
    const r = A.raid;
    const c = r.containers[0];
    for (let rad = 1.0; rad <= 1.6; rad += 0.1) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
        const x = c.x + Math.cos(a) * rad;
        const y = c.y + Math.sin(a) * rad;
        if (A.collision.circleHitsMap(r.map, x, y, 0.3)) continue;
        if (!A.collision.lineOfSight(r.map, x, y, c.x, c.y)) continue;
        r.teleport(x, y);
        return { ok: true };
      }
    }
    return { ok: false };
  });
  await sleep(tpage, 150);
  const tSearchMode = await tpage.evaluate(() => ({ mode: __RAID2D__.raid.touchInteractMode, prompt: __RAID2D__.raid.prompt }));
  check('touch interact icon switches to search near unsearched container', tSearchMode.mode === 'search' && (tSearchMode.prompt || '').includes('搜索'), JSON.stringify(tSearchMode));
  const searchPix = await buttonPixels(tpage, 500, 254, 26);
  check('search container icon drawn (no cream fill + ink)', searchPix.cream === 0 && searchPix.ink > 20, JSON.stringify(searchPix));
  await tpage.screenshot({ path: path.join(OUT, '16-touch-search.png') });
  await tpointer(tpage, 'pointerdown', 500, 254, 7);
  await sleep(tpage, 220);
  await tpointer(tpage, 'pointerup', 500, 254, 7);
  await sleep(tpage, 200);
  const tcontRes = await tpage.evaluate(() => ({ searched: __RAID2D__.raid.containers[0].searched, modal: __RAID2D__.modalKind }));
  let tModal = tcontRes.modal;
  if (tModal === 'container') {
    const takeAll = tpage.locator('[data-action="take-all"]');
    if (await takeAll.count() && await takeAll.isEnabled()) await takeAll.tap();
    await tpage.locator('#modal [data-action="close-modal"]').tap();
    await sleep(tpage, 150);
    tModal = await tpage.evaluate(() => __RAID2D__.modalKind);
  }
  check('touch interact searches container', tcont.ok && tcontRes.searched && tModal === null, JSON.stringify({ ok: tcont.ok, searched: tcontRes.searched, modal: tModal }));
  await sleep(tpage, 150);
  const tAfterSearch = await tpage.evaluate(() => ({ mode: __RAID2D__.raid.touchInteractMode, searched: __RAID2D__.raid.containers[0].searched }));
  check('touch interact icon reverts to interact after searching', tAfterSearch.searched && tAfterSearch.mode === 'interact', JSON.stringify(tAfterSearch));

  await tpointer(tpage, 'pointerdown', 500, 254, 71);
  await sleep(tpage, 60);
  await tpointer(tpage, 'pointerup', 500, 254, 71);
  await sleep(tpage, 200);
  const tContHint = await tpage.evaluate(() => ({ modal: __RAID2D__.modalKind, text: document.getElementById('modal').innerText }));
  check('touch container modal uses touch hint', tContHint.modal === 'container' && tContHint.text.includes('点击下方按钮') && !tContHint.text.includes('E / Esc'), JSON.stringify({ modal: tContHint.modal }));
  await tpage.locator('#modal [data-action="close-modal"]').tap();
  await sleep(tpage, 180);

  // touch pause button
  await tpointer(tpage, 'pointerdown', 612, 146, 8);
  await sleep(tpage, 60);
  await tpointer(tpage, 'pointerup', 612, 146, 8);
  await sleep(tpage, 200);
  const tpause = await tpage.evaluate(() => ({ modal: __RAID2D__.modalKind, loopPaused: __RAID2D__.loop.paused, el: __RAID2D__.raid.elapsedMs }));
  check('touch pause button opens pause & freezes', tpause.modal === 'pause' && tpause.loopPaused);
  const tPauseText = await tpage.locator('#modal').innerText();
  check('touch pause modal uses touch hint', tPauseText.includes('点击下方按钮') && !tPauseText.includes('Esc / P'), tPauseText.slice(0, 60));
  await sleep(tpage, 400);
  const tpause2 = await tpage.evaluate(() => __RAID2D__.raid.elapsedMs);
  check('touch pause freezes time', tpause2 === tpause.el);
  await tpage.screenshot({ path: path.join(OUT, '15-touch-pause.png') });
  await tpage.locator('#modal [data-action="close-modal"]').tap();
  await sleep(tpage, 250);
  const tresumed = await tpage.evaluate(() => ({ modal: __RAID2D__.modalKind, el: __RAID2D__.raid.elapsedMs }));
  check('touch pause resume', tresumed.modal === null && tresumed.el > tpause.el + 50);

  // touch bag button
  await tpointer(tpage, 'pointerdown', 612, 100, 9);
  await sleep(tpage, 60);
  await tpointer(tpage, 'pointerup', 612, 100, 9);
  await sleep(tpage, 200);
  check('touch bag button opens backpack', (await tpage.evaluate(() => __RAID2D__.modalKind)) === 'bag');
  const tBagText = await tpage.locator('#modal').innerText();
  check('touch bag modal uses touch hint', tBagText.includes('点击下方按钮') && !tBagText.includes('Tab / B'), tBagText.slice(0, 60));
  await tpage.locator('#modal [data-action="close-modal"]').tap();
  await sleep(tpage, 180);

  // touch death flow: quick abort -> result -> back to base
  await tpage.evaluate(() => __RAID2D__.raid.forceAbort());
  await sleep(tpage, 250);
  check('touch death shows result modal', (await tpage.evaluate(() => __RAID2D__.modalKind)) === 'result' && (await tpage.locator('#modal').innerText()).includes('行动失败'));
  await tpage.locator('[data-action="result-close"]').tap();
  await sleep(tpage, 250);
  check('touch back to base', await tpage.evaluate(() => !__RAID2D__.raidActive && !document.getElementById('menu').classList.contains('hidden')));
  await tctx.close();

  await browser.close();

  // ================= summary =================
  check('no JS errors (pageerror/console.error)', errors.length === 0, errors.slice(0, 8).join(' | '));
  const failed = results.filter(r => !r.ok);
  console.log(`\n==== ${results.length - failed.length}/${results.length} checks passed ====`);
  if (failed.length) {
    console.log('FAILED:');
    for (const f of failed) console.log('  - ' + f.name + ' :: ' + f.extra);
  }
  if (errors.length) console.log('ERRORS:\n' + errors.join('\n'));
  fs.writeFileSync(path.join(__dirname, 'e2e-report.json'), JSON.stringify({ results, errors }, null, 2));
  process.exit(failed.length ? 1 : 0);
})().catch(err => {
  console.error('E2E CRASHED:', err);
  process.exit(2);
});
