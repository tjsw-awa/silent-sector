// 缄默地带 | Silent Sector — 美术替换管线人工/自动验证脚本（Playwright）。
// 用法：ART_EXPECT=placeholder|clean ART_TAG=xxx NODE_PATH=... node tests/art-verify.cjs
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const URL = process.env.GAME_URL || 'http://127.0.0.1:8137/index.html';
const EXPECT = process.env.ART_EXPECT || '';
const TAG = process.env.ART_TAG || 'state';
const OUT = path.join(__dirname, 'art-verify');
fs.mkdirSync(OUT, { recursive: true });
const checks = [];
function check(name, ok, extra = '') {
  checks.push({ name, ok: !!ok, extra });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${extra ? '  — ' + extra : ''}`);
}
const sleep = (p, ms) => p.waitForTimeout(ms);

async function canvasColorCounts(page) {
  return page.evaluate(() => {
    const c = document.getElementById('game');
    const d = c.getContext('2d').getImageData(0, 0, 640, 360).data;
    const hits = { floorBlue: 0, wallPurple: 0, playerLime: 0, propCyan: 0, propPink: 0, holder: 0, anyBrightMarker: 0 };
    const near = (r, g, b, tr, tg, tb, tol = 24) =>
      Math.abs(r - tr) <= tol && Math.abs(g - tg) <= tol && Math.abs(b - tb) <= tol;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], g = d[i + 1], b = d[i + 2];
      if (near(r, g, b, 22, 93, 255) || near(r, g, b, 43, 120, 255)) hits.floorBlue++;
      if (near(r, g, b, 106, 44, 255) || near(r, g, b, 154, 108, 255)) hits.wallPurple++;
      if (near(r, g, b, 24, 255, 76)) hits.playerLime++;
      if (near(r, g, b, 0, 229, 255)) hits.propCyan++;
      if (near(r, g, b, 255, 79, 216)) hits.propPink++;
    }
    return hits;
  });
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: '/usr/bin/chromium',
    args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required']
  });
  const errors = [];
  const report = { tag: TAG, expect: EXPECT, checks, screenshots: [] };

  // ---- desktop ----
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text()); });

  await page.goto(URL);
  await page.waitForFunction(() => window.__RAID2D__ && window.__RAID2D__.mapReady, null, { timeout: 15000 });
  await sleep(page, 250);

  const art = await page.evaluate(() => {
    const a = window.__RAID2D__.art;
    return {
      loaded: a ? [...a.loaded] : [],
      rejected: a ? [...a.rejected] : [],
      missing: a ? [...a.missing] : [],
      manifestCount: a ? a.manifestCount : 0,
      touchKeys: Object.keys(window.__RAID2D__.icons || {}).sort(),
      menuItemImgs: document.querySelectorAll('#tab-body .ico-img').length
    };
  });
  console.log('ART STATE:', JSON.stringify(art));
  report.art = art;
  check('boot no JS errors', errors.length === 0, errors.slice(0, 4).join(' | '));

  if (EXPECT === 'clean') {
    check('no external art loaded', art.loaded.length === 0 && art.rejected.length === 0 && art.missing.length === 0, JSON.stringify(art));
  } else if (EXPECT === 'placeholder') {
    check('all 33 placeholder art loaded', art.loaded.length === 33 && art.rejected.length === 0 && art.missing.length === 0, `loaded=${art.loaded.length}`);
    check('art bank has P0 + P1 item keys', ['char_player_walk', 'char_enemy_walk', 'char_elite_walk', 'prop_crate', 'prop_corpse', 'tile_floor', 'tile_wall', 'tile_cover', 'touch_btn_reload', 'touch_btn_pause', 'item_w_pistol', 'item_mat_parts'].every(k => art.loaded.includes(k)));
    check('touch icon map includes 5 new buttons', ['reload', 'switch', 'med', 'bag', 'pause', 'fire', 'interact', 'search'].every(k => art.touchKeys.includes(k)), art.touchKeys.join(','));
  }

  await page.screenshot({ path: path.join(OUT, `menu-${TAG}.png`) });
  report.screenshots.push(path.join(OUT, `menu-${TAG}.png`));

  await page.locator('[data-action="tab"][data-tab="shop"]').click();
  await sleep(page, 150);
  const shopImgs = await page.locator('#tab-body .ico-img').count();
  if (EXPECT === 'placeholder') {
    check('shop shows drawn item icons', shopImgs >= 12, `shopImgs=${shopImgs}`);
    const badgeImgs = await page.locator('.bag-cell .ico-img').count().catch(() => 0);
    report.shopImgs = shopImgs;
    report.badgeImgs = badgeImgs;
  }
  await page.screenshot({ path: path.join(OUT, `shop-${TAG}.png`) });
  report.screenshots.push(path.join(OUT, `shop-${TAG}.png`));

  await page.locator('[data-action="tab"][data-tab="deploy"]').click();
  await page.locator('[data-action="start"]').click();
  await page.waitForFunction(() => window.__RAID2D__.raidActive && !!window.__RAID2D__.raid, null, { timeout: 5000 });
  await sleep(page, 400);
  const startColors = await canvasColorCounts(page);
  console.log('RAID PIXELS:', JSON.stringify(startColors));
  report.raidPixels = startColors;
  if (EXPECT === 'placeholder') {
    check('placeholder tiles drawn in raid', startColors.floorBlue > 15000 && startColors.wallPurple > 2000, JSON.stringify(startColors));
    check('placeholder player drawn in raid', startColors.playerLime > 50, JSON.stringify(startColors));
  } else if (EXPECT === 'clean') {
    check('procedural tiles drawn (no placeholder colors)', startColors.floorBlue === 0 && startColors.playerLime === 0, JSON.stringify(startColors));
  }
  await page.screenshot({ path: path.join(OUT, `raid-start-${TAG}.png`) });
  report.screenshots.push(path.join(OUT, `raid-start-${TAG}.png`));

  // teleport near a crate to show containers (and around a container cluster)
  const crate = await page.evaluate(() => {
    const A = window.__RAID2D__;
    const r = A.raid;
    const c = r.containers.find(x => x.kind === 'crate') || r.containers[0];
    for (let rad = 1.0; rad <= 1.6; rad += 0.1) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
        const x = c.x + Math.cos(a) * rad;
        const y = c.y + Math.sin(a) * rad;
        if (A.collision.circleHitsMap(r.map, x, y, 0.3)) continue;
        if (!A.collision.lineOfSight(r.map, x, y, c.x, c.y)) continue;
        r.teleport(x, y);
        return { ok: true, kind: c.kind, x: c.x, y: c.y };
      }
    }
    return { ok: false };
  });
  await sleep(page, 300);
  const contColors = await canvasColorCounts(page);
  console.log('CONTAINER VIEW:', JSON.stringify({ crate, contColors }));
  report.crate = crate;
  report.containerPixels = contColors;
  if (EXPECT === 'placeholder' && crate.ok) {
    check('placeholder container drawn near crate', contColors.propCyan > 100 || contColors.propPink > 100, JSON.stringify(contColors));
  }
  await page.screenshot({ path: path.join(OUT, `containers-${TAG}.png`) });
  report.screenshots.push(path.join(OUT, `containers-${TAG}.png`));

  // teleport near an elite enemy to show enemy/elite sprites
  const enemySpot = await page.evaluate(() => {
    const A = window.__RAID2D__;
    const r = A.raid;
    const e = r.enemies.find(x => x.state !== 'dead' && x.level >= 2) || r.enemies.find(x => x.state !== 'dead');
    if (!e) return { ok: false };
    for (let d = 2.6; d <= 3.6; d += 0.2) {
      for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
        const x = e.x + Math.cos(a) * d;
        const y = e.y + Math.sin(a) * d;
        if (A.collision.circleHitsMap(r.map, x, y, 0.3)) continue;
        if (!A.collision.lineOfSight(r.map, x, y, e.x, e.y)) continue;
        r.teleport(x, y);
        return { ok: true, id: e.id, level: e.level };
      }
    }
    return { ok: false };
  });
  await sleep(page, 250);
  if (EXPECT === 'placeholder' && enemySpot.ok) {
    const enemyColors = await page.evaluate(() => {
      const c = document.getElementById('game');
      const d = c.getContext('2d').getImageData(0, 0, 640, 360).data;
      let magenta = 0, orange = 0;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        if (Math.abs(r - 255) <= 24 && Math.abs(g - 43) <= 24 && Math.abs(b - 214) <= 24) magenta++;
        if (Math.abs(r - 255) <= 24 && Math.abs(g - 106) <= 24 && Math.abs(b) <= 24) orange++;
      }
      return { magenta, orange };
    });
    report.enemyPixels = enemyColors;
    check('placeholder elite/enemy sprite drawn', enemyColors.magenta > 80 || enemyColors.orange > 80, JSON.stringify(enemyColors));
  }
  await page.screenshot({ path: path.join(OUT, `enemy-${TAG}.png`) });
  report.screenshots.push(path.join(OUT, `enemy-${TAG}.png`));
  check('desktop no JS errors', errors.length === 0, errors.slice(0, 4).join(' | '));
  await ctx.close();

  // ---- touch ----
  const tctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const tpage = await tctx.newPage();
  tpage.on('pageerror', e => errors.push('TOUCH PAGEERROR: ' + e.message));
  tpage.on('console', m => { if (m.type() === 'error') errors.push('TOUCH CONSOLE: ' + m.text()); });
  await tpage.goto(URL + '?touch=1');
  await tpage.waitForFunction(() => window.__RAID2D__ && window.__RAID2D__.mapReady, null, { timeout: 15000 });
  await sleep(tpage, 200);
  await tpage.locator('[data-action="start"]').tap();
  await tpage.waitForFunction(() => window.__RAID2D__.raidActive && !!window.__RAID2D__.raid, null, { timeout: 5000 });
  await sleep(tpage, 350);
  const touchState = await tpage.evaluate(() => {
    const c = document.getElementById('game');
    const d = c.getContext('2d').getImageData(0, 0, 640, 360).data;
    let ink = 0, accent = 0;
    const inRegion = (x0, y0, x1, y1) => (px, py) => px >= x0 && px <= x1 && py >= y0 && py <= y1;
    const regions = [
      inRegion(478, 292, 534, 348), // reload
      inRegion(540, 210, 596, 266), // switch
      inRegion(410, 294, 466, 350), // med
      inRegion(576, 64, 632, 120),  // bag
      inRegion(576, 110, 632, 166)  // pause
    ];
    for (let y = 0; y < 360; y++) {
      for (let x = 0; x < 640; x++) {
        const i = (y * 640 + x) * 4;
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const hit = regions.some(fn => fn(x, y));
        if (hit && r < 40 && g < 40 && b < 40) ink++;
        if (hit && Math.abs(r - 230) <= 30 && Math.abs(g - 57) <= 30 && Math.abs(b - 70) <= 30) accent++;
      }
    }
    return {
      icons: Object.keys(window.__RAID2D__.icons || {}).sort(),
      ink, accent
    };
  });
  console.log('TOUCH STATE:', JSON.stringify(touchState));
  report.touch = touchState;
  if (EXPECT === 'placeholder') {
    check('touch 5 buttons icon loaded', ['reload', 'switch', 'med', 'bag', 'pause'].every(k => touchState.icons.includes(k)), touchState.icons.join(','));
    check('touch placeholder icons drawn on canvas', touchState.ink > 300, JSON.stringify(touchState));
  }
  await tpage.screenshot({ path: path.join(OUT, `touch-${TAG}.png`) });
  report.screenshots.push(path.join(OUT, `touch-${TAG}.png`));
  check('touch no JS errors', errors.length === 0, errors.slice(0, 4).join(' | '));
  await tctx.close();

  await browser.close();
  report.errors = errors;
  const failed = checks.filter(c => !c.ok);
  report.ok = failed.length === 0;
  fs.writeFileSync(path.join(OUT, `verify-${TAG}.json`), JSON.stringify(report, null, 2));
  console.log(`\n==== ${checks.length - failed.length}/${checks.length} art checks passed (${TAG}) ====`);
  if (failed.length) {
    for (const f of failed) console.log('  FAIL ' + f.name + ' :: ' + f.extra);
    process.exit(1);
  }
})().catch(err => {
  console.error('ART VERIFY CRASHED:', err);
  process.exit(2);
});
