# 缄默地带 | Silent Sector

> 本项目使用 Qoder AI 制作 · Made with Qoder AI

> 通讯断绝，危机潜伏。潜入缄默地带，搜集物资、击败对手，带着战利品成功撤离。

2D 俯视角搜打撤（extraction shooter）v0.1.7。使用自研零依赖 2D 引擎 **BlueSea 2D**（纯原生 JavaScript ES Modules + HTML5 Canvas）实现，不含 Phaser / Pixi 等任何第三方框架与构建链。除触屏开火/搜索/交互按钮使用手绘线稿图标（`game/icons/*.png`）外，默认美术全部由代码程序化绘制（像素块 + Canvas 几何），并支持把外部 PNG 放进 `assets/art/` 替换角色/敌人/容器/瓦片/触屏按钮/物品图标（缺图自动回退程序绘制）；音效由 WebAudio 实时合成。

- 版本：v0.1.7（`versionName 0.1.7`，`versionCode 8`，安卓包名 `com.tjsw.silentsector`，应用显示名「缄默地带」）
- 引擎：BlueSea 2D 0.1.0（`engine/`，v0.1.2 为瓦片接入外部图补充了 `tileImages` 支持）
- 数值：基于 1.0 规格的调优基线，v0.1.3 按调参建议调整
- 存档：浏览器 `localStorage`，键名 `silent-sector-save-v1`

### v0.1.7 更新

- 引擎展示名改为 **BlueSea 2D**（`ENGINE_NAME = 'BlueSea 2D'`）；源码与对外文档清理第三方名称及本地路径引用；README 增加「本项目使用 Qoder AI 制作 · Made with Qoder AI」署名。
- 版本号升至 v0.1.7（`versionName 0.1.7` / `versionCode 8`），重打 web zip 与 APK。

### v0.1.6 更新

- 触屏按钮可读性与反馈：换弹/切枪/药品/背包/暂停按钮增加暗色半透明圆形底与描边（不使用奶油垫底），按住时高亮描边与文字；开火/交互/搜索图标按下时增加高亮描边；开火图标按命中半径收紧，搜索放大镜放大并居中，减少与切枪区域的视觉挤压。
- 触屏命中判定改为多按钮重叠时取最近中心，修复开火/切枪、开火/换弹、背包/暂停边缘误触；同一按钮被多指按住时，抬起一根手指不再提前松手。
- 画布缩放：`fitCanvas()` 在 1–2 倍之间按比例铺满可用屏幕，≥2 倍仍用整数倍保持像素清晰（844×390 横屏手机由 640×360 提升为 693×390）。
- 触屏弹窗提示改为“点击下方按钮继续/关闭”，桌面端仍显示 Esc/Tab/E 等快捷键；`pointer: coarse` 设备下放大按钮、标签页、分段按钮、背包格与复选框的触控尺寸。
- 版本号升至 v0.1.6（`versionName 0.1.6` / `versionCode 7`），重打 web zip 与 APK；e2e 增加触屏按钮底圈、重叠命中、多指按住、画布铺满与弹窗触屏文案断言（106/106）。

### v0.1.5 更新

- 全局禁止长按选字/长按菜单：`html`/`body`/所有元素禁用 `user-select`、`-webkit-touch-callout`、`-webkit-user-drag`，`html, body` 增加 `touch-action: manipulation`；在捕获阶段拦截 `contextmenu`、`dragstart`、`selectstart`，同时覆盖 Canvas 与 DOM 菜单/弹窗，不再弹出选区手柄或长按菜单。
- 许可证正式命名为 **MITNC-1.0 (MIT + NO CLAUDE License)**，保留 MIT 正文与 No Claude 条款原文；BlueSea 2D 的 LICENSE/README 同步该正式名称。
- 版本号升至 v0.1.5（`versionName 0.1.5` / `versionCode 6`），重打 web zip 与 APK；e2e 增加全局禁选与事件拦截断言。

### v0.1.4 更新

- 移除触屏按钮的奶油色圆底与内圈描边：开火/搜索/交互及外部 `touch_btn_*` 图标均按透明底 PNG 原样叠加，不再用 `fillStyle` 垫底；文字标签只在其按钮没有可用图标时显示，点击命中区域与按键逻辑不变。
- 保持 Canvas 2D 透明通道（不设 `alpha:false`、不整屏/局部填白、不转 JPG）；全项目未发现其他给图片垫白底/奶油底的位置。
- 「搜索容器」仍共用交互按钮：靠近未搜索容器时只裁取 `search.png` 左侧放大镜图标，不再额外叠加“搜索”小字；`fire.png` / `interact.png` / `search.png` 原图均自带透明底且未改动。
- 版本号升至 v0.1.4（`versionName 0.1.4` / `versionCode 5`），重打 web zip 与 APK；e2e 像素断言改为检查无奶油垫底且透明底墨线正常绘制。

### v0.1.3 更新

- 按调参建议完成 8 项数值与文档调整：M9 伤害 26→30、散布 0.012→0.008、射程 18→22，MPX 射程 20→14；M870 散布 0.12→0.10；金条/加密硬盘/古董手表/现金价格分别降至 5000/3500/1200/400，急救包 180→110，轻甲 700→800，头盔 500→300；标准/简单难度敌人伤害、点射间隔与命中率同步上调；README 距离衰减说明与代码行为统一为“射程内无距离伤害衰减、到 range 硬截断”。
- 版本号升至 v0.1.3（`versionName 0.1.3` / `versionCode 4`），重打 web zip 与 APK。

### v0.1.2 更新

- 新增美术替换管线：外部 PNG 按约定文件名放进 `assets/art/`，运行 `python3 tools/check-art.py` 校验尺寸/帧数/透明底并自动生成 `assets/art/manifest.json`；运行时优先加载外部图，缺失或规格不符自动回退程序绘制，不会报错或崩溃。
- 已接入：3 个角色（256×64 横向 4 帧）、5 类容器（128×64 未搜/搜空双帧）、3 张瓦片（64×64）、5 个触屏按钮（128×128）与 17 个物品图标（64×64）。
- 新增《美术导入说明.md》（面向非技术同学）与 `tools/check-art.py`、`tools/art-catalog.json`、`tools/make-placeholders.py`；`assets/art-placeholders/` 仅作自测占位图，运行时不会加载，也不打进发布包。
- 版本号升至 v0.1.2（`versionName 0.1.2` / `versionCode 3`），重打 web zip 与 APK。

### v0.1.1 更新

- 触屏对局按钮接入三张手绘图标：开火（`fire.png`）、搜索容器（`search.png`）、交互（`interact.png`），原透明底 RGBA 线稿未改动。
- 「搜索容器」与「交互」仍共用同一个 `interact` 按钮：靠近未搜索容器且不在撤离点时显示放大镜 + 「搜索」小字，其余情况（无目标 / 查看已搜容器 / 撤离）显示「交互」图标；命中区域与按键逻辑未变（v0.1.4 起不再叠加“搜索”小字）。
- 三枚手绘按钮使用奶油色圆底 + 原始黑墨线稿，保证线稿在深色 HUD 上可读；其余按钮保持原样式（v0.1.4 已移除奶油圆底，按透明底原样绘制）。
- 版本号升至 v0.1.1（`versionName 0.1.1` / `versionCode 2`），重打 web zip 与 APK。

---

## 1. 快速开始（浏览器 / 网页版）

网页版是纯静态文件，**必须通过 HTTP 打开**（ES Modules 在 `file://` 下会被浏览器 CORS 策略拦截）：

```bash
# 在解压后的目录（或项目根目录）执行
python3 -m http.server 8124
# 浏览器打开 http://127.0.0.1:8124/index.html
```

或任意静态服务器（`npx serve`、`nginx` 等）指向该目录即可。无需安装依赖、无需构建。

- 桌面端：键鼠操作，画布内部 640×360；≥2 倍按整数倍放大，1–2 倍按比例铺满可用屏幕。
- 触屏端：自动检测触屏并显示虚拟摇杆/按钮；也可用 `?touch=1` 强制开启、`?touch=0` 强制关闭（桌面调试用）。建议横屏。

入口文件：

```
index.html          页面壳 + 菜单/模态容器 + 画布
styles.css          菜单/仓库/商店/设置/模态的界面样式
engine/             BlueSea 2D 引擎（通用、可复用，见第 5 节 API）
game/
  data.js           物品/武器/敌人/战利品表与 1.0 规格数值
  state.js          存档、仓库、配装、背包/安全箱逻辑
  art.js            程序化像素美术（玩家/敌人/武器/容器等）
  raid.js           对局场景：移动、射击、AI、搜刮、撤离、触屏 HUD（约 1330 行）
  app.js            DOM 菜单、商店/仓库/配装/设置、模态、对局编排
  map.json          30×22 ASCII 瓦片地图（1 格 = 1 世界单位）
  icons/            触屏手绘图标：fire.png / search.png / interact.png（透明底 RGBA 线稿）
tests/e2e.cjs       无头 Chromium 全流程自动化测试（Playwright，可选）
LICENSE             MITNC-1.0 (MIT + NO CLAUDE License)
```

---

## 2. 玩法说明

### 目标

单局 2–5 分钟：从出生点出发，搜刮 9 个容器、击败 7 名雇佣兵（含 3 名精英），在任意撤离点按住交互 3.5 秒完成撤离。阵亡会失去全部随身物资（安全箱除外），撤离成功则整份配装与战利品回到仓库，可在商店出售变现。

### 操作

| 操作 | 键鼠 | 触屏 |
| --- | --- | --- |
| 移动 | `WASD` / 方向键（`Shift` 冲刺） | 左侧虚拟摇杆 |
| 瞄准 | 鼠标 | 自动朝向最近敌人/移动方向（设置可关自动瞄准） |
| 射击 | 鼠标左键（半自动武器按住可连发） | 「开火」按钮（手绘图标，按住） |
| 换弹 | `R` | 「换弹」 |
| 切换武器 | `1`–`4` / 鼠标滚轮 | 「切枪」 |
| 交互 / 搜索容器 / 撤离 | `E`（撤离需按住） | 「交互」按钮：靠近未搜容器时自动切换为「搜索」放大镜图标；撤离需按住 |
| 使用药品 | `Q` | 「药品」 |
| 背包 | `Tab` / `B` | 「背包」 |
| 暂停 | `Esc`（冻结对局） | 「暂停」 |

### 武器（4 把，3 种弹药）

| 武器 | 伤害 | 射速 | 弹匣 | 换弹 | 弹药 | 特点 |
| --- | --- | --- | --- | --- | --- | --- |
| M9 手枪 | 30 | 300/分 | 12 | 1.1s | 9mm | 半自动，射程 22，后坐力小 |
| MPX 冲锋枪 | 20 | 850/分 | 30 | 1.6s | 9mm | 全自动，射程 14，近距离压制 |
| AK-74 突击步枪 | 38 | 600/分 | 30 | 2.0s | 5.45 | 全自动，射程 30 |
| M870 霰弹枪 | 16×8 弹丸 | 70/分 | 6 | 2.4s | 12 号 | 半自动，近距爆发 |

有暴击（18% 概率 ×1.8）、后坐力、移动散布；子弹使用地图射线检测命中与遮挡，射程内无距离伤害衰减、到 range 硬截断。

### 防具与药品

- **护甲**：轻型（50）/ 重型（110）点，每击吸收 65% 伤害，直到耗尽。
- **头盔**：装备后额外减免 15% 生命伤害（简化实现，1.0 规格无实际效果，见第 3 节）。
- **药品**：绷带回 25 点、急救包回 70 点，瞬时生效（沿用 1.0 规格基线），优先消耗背包/口袋中的药品。

### 容器、战利品与难度

- 容器类型：物资箱、文件柜、武器柜、阵亡士兵尸体、加密保险箱（`safe` 高价值），按 1.0 规格权重表掉落（`game/data.js` `LOOT_TABLES`）。搜索为自动拾取（背包满则提示）。
- 击杀敌人会生成可搜索的尸体容器，按 1.0 规格概率掉落现金/弹药/药品/护甲。
- 难度：**简单**（敌人 70/95 HP，伤害 7/9，反应慢、视野 11）与 **标准**（80/110 HP，伤害 9/11，视野 13）。地图上 x 坐标超过 55% 的敌人为 2 级精英（更高 HP/伤害/射速/精度）。
- 敌人 AI（沿用 1.0 规格）：120° 视野锥 + 3.2/3.5 格感知圈、反应延迟、首发射击延迟、命中概率随距离/移动/难度衰减、点射间隔、追击与绕障。

### 撤离与结算

- 地图 2 个撤离点（北侧、东南）。进入范围后按住 `E`/交互 3.5 秒，进度条满即撤离；受击会短暂中断。
- 结算（撤离或阵亡）立即写入存档：
  - 撤离成功：随身武器/护甲/头盔/背包/口袋全部进入仓库，安全箱保留并随结果入仓；现金与统计更新。
  - 阵亡：随身物资全部丢失，安全箱物品保留；配装清空，无武器时「开始行动」禁用。
- 全屏模态结算界面列出击杀、存活时间、带出价值、带出清单。

### 基地界面

- **出发**：难度选择、当前配装与统计、开始行动。
- **配装**：4 个武器槽、护甲/头盔槽、口袋 4 格、安全箱 3×2、背包预览。
- **仓库**：物品列表，可装备到槽位、移入安全箱、出售（60% 价格）。
- **商店**：购买武器/弹药/防具/药品，自动放入仓库或配装。
- **设置**：鼠标灵敏度、触屏灵敏度、难度、音效开关、镜头震动、自动瞄准。

### 存档

`localStorage['silent-sector-save-v1']` 保存资金、仓库、配装（含安全箱）、统计（行动/撤离/阵亡/最高带出价值）与设置。每次购买/出售/装备/移动、结算、关闭模态都会保存；刷新页面后保留。清空浏览器站点数据即重置存档。

---

## 3. 与 1.0 规格基线的对应与简化

v0.1 目标是“能玩通一局”，因此：

1. **引擎与视角**：由 1.0 规格的 2.5D/伪 3D 改为自研 BlueSea 2D 的 2D 俯视角，数值（武器、弹药、护甲、药品、战利品表、敌人 AI、结算规则）沿用 1.0 规格调优基线。
2. **头盔**：1.0 规格中头盔无实际效果；本版给予 15% 生命减伤（并消耗）、仍是单件装备。
3. **武器槽**：固定 4 槽（初始 1 槽 M9 + 背包 48 发 9mm），不再做 1.0 规格的扩展/稀有度成长。
4. **药品**：瞬时回复，无读条动画。
5. **美术/音效**：触屏开火/搜索/交互按钮为手绘线稿图标（`game/icons/*.png`，v0.1.1 接入，v0.1.4 起按透明底直接绘制），其余默认美术与音效为程序化绘制与 WebAudio 合成；v0.1.2 起可用外部 PNG 覆盖（见《美术导入说明.md》）。
6. **地图**：仅 1 张手写 ASCII 地图（`game/map.json`）。
7. **角色成长/任务/改装**：不在 v0.1 范围（枪械零件仅作为可出售材料掉落）。

---

## 4. 打包与 Android APK

- **网页版 zip**：`缄默地带-SilentSector-v0.1.7-web.zip`，解压后按第 1 节起静态服务器即可玩。
- **Android APK**：`缄默地带-SilentSector-v0.1.7-com.tjsw.silentsector-debug.apk`，基于 Capacitor Android WebView 壳（`minSdk 22`，`targetSdk 34`，横屏），把 `index.html / styles.css / engine/ / game/`（含 `game/icons/`）以及 `assets/art/manifest.json` 作为静态资源打包进 `assets/public`。debug 签名（`apksigner` 验证通过），应用显示名「缄默地带」，包名 `com.tjsw.silentsector`，`versionName 0.1.7`、`versionCode 8`。安装需允许“安装未知来源应用”。APK 内为纯本地资源，离线可玩，存档写入 WebView localStorage。两个发布包均不含 `assets/art-placeholders/` 自测占位图。

---

## 5. BlueSea 2D 引擎 API

零依赖 ES Module。统一从 `engine/index.js` 导入：

```js
import { FixedLoop, SceneManager, Input, TouchControls, TileMap, parseAsciiEntities,
         Camera, CanvasUI, AudioManager, ParticleSystem, AssetLoader, SpriteSheet, Animator,
         createSpriteSheet, moveCircle, circleHitsMap, lineOfSight, raycastMap, clamp, lerp } from './engine/index.js';
```

### 5.1 固定步长循环 `FixedLoop`

```js
const loop = new FixedLoop({ update(dt) {}, render(alpha, frameDt) {}, fixedStep: 1/60, maxFrameDt: 0.1, maxSubSteps: 5 });
loop.start();        // requestAnimationFrame 驱动
loop.stop();
loop.setPaused(true);// 暂停时不累积时间；取消暂停自动 resetClock
loop.resetClock();   // 清空 accumulator（从暂停恢复时调用，避免补帧）
loop.step(dt);       // 手动步进（测试/无头截图用）
```

- 累加器 + 固定步长；单帧 `dt` 上限 `maxFrameDt`（默认 0.1s，防切标签页后跳帧）；单帧最多 `maxSubSteps` 步，超出丢弃积压。
- `render(alpha)` 得到 0–1 插值系数，用于位置插值，渲染与逻辑解耦。

### 5.2 场景管理 `SceneManager`

```js
const scenes = new SceneManager();
scenes.add('raid', { enter(data), exit(), update(dt), render(alpha, renderer) });
scenes.switchTo('raid', payload); // 调旧场景 exit，新场景 enter(data)
scenes.update(dt); scenes.render(alpha, renderer, dt);
```

### 5.3 输入 `Input` 与触屏 `TouchControls`

```js
const input = new Input(canvas); input.attach();
input.down('KeyW');                   // 持续按下
input.wasPressed('KeyE');             // 本步内是否按下（不消耗）
input.consumeKey('KeyR');             // 按下并消费（防止重复触发）
input.consumeAnyKey(['Tab', 'KeyB']);
input.wheelDelta / input.consumeWheel();
input.mouse = { x, y, inside, left, right, leftPressed, rightPressed }; // 画布内部像素坐标
input.consumeMousePressed('left');
input.endFrame();                     // 每步末清理一次性别状态（按下/滚轮/边缘）
```

- 自动忽略输入框/下拉框内的按键（`INPUT/TEXTAREA/SELECT`），窗口失焦自动释放按键。
- 鼠标坐标已换算到画布内部分辨率（640×360），与 CSS 缩放无关。

```js
const touch = new TouchControls(canvas, { viewW: 640, viewH: 360, buttons: null });
touch.attach();
touch.setEnabled(true);              // 禁用时 reset()
touch.moveVector();                  // { x, y, magnitude } 归一化摇杆向量
touch.held('fire');                  // 按住型按钮
touch.consumePress('switch');        // 点按型按钮（消费）
touch.endFrame();
touch.draw(ctx, ui, { hasIcon });    // 画摇杆、无图标按钮的暗色圆底与文字；hasIcon(id) 为真时跳过底圈与文字，只在按住时画高亮描边
```

- `DEFAULT_TOUCH_BUTTONS(viewW, viewH)` 给出默认按钮布局（开火/换弹/切枪/交互/药品/背包/暂停）；可传自定义 `buttons: [{ id, label, x, y, r, mode: 'tap'|'hold', color }]`。
- 仅响应 `pointerType` 为 `touch`/`pen` 的指针；左半屏为虚拟摇杆（固定基座附近吸附，否则浮动基座），支持多指同时操作。

### 5.4 资源加载 `AssetLoader`

```js
const assets = new AssetLoader('./'); // 可被文件相对路径自动解析
await assets.loadImage('game/hero.png'); // 返回 HTMLImageElement，缓存去重
```

### 5.5 JSON 瓦片地图 `TileMap` 与 `parseAsciiEntities`

```js
const mapJson = await (await fetch('./game/map.json')).json();
const map = new TileMap(mapJson);        // 支持 rows+legend ASCII，或 layers[0].data 数字层
map.width; map.height;                   // 单位：格；1 格 = 1 世界单位
map.tileId(tx, ty); map.tileAt(x, y);    // 越界返回实心
map.isSolidTile(tx, ty); map.isSolidAt(x, y);
map.hash(tx, ty, salt);                  // 确定性伪随机 [0,1]（供程序化瓦片绘制）
map.render(ctx, camera, viewW, viewH);   // 仅绘制相机可见范围；ctx 需已变换到世界单位空间
const { spawn, extractions, containers, enemySpawns } = parseAsciiEntities(mapJson);
```

`game/map.json` 的 ASCII 图例：`#` 墙、`.` 地面、`=` 掩体、`S` 出生点、`X` 撤离点、`E` 敌人（x>55% 宽度为精英）、`C` 物资箱、`L` 文件柜、`K` 武器柜、`D` 尸体、`V` 加密保险箱。`tiles` 配置支持 `kind: 'floor'|'wall'|'cover'` 与 `color`、`solid`。

### 5.6 碰撞与视线（`collision.js`）

```js
clamp(v, lo, hi); lerp(a, b, t); lerpAngle(a, b, t); angleDiff(a, b);
circleRect(cx, cy, r, rx, ry, rw, rh);          // 圆 vs AABB
circleHitsMap(map, x, y, r);                    // 圆是否碰到实心瓦片
moveCircle(map, x, y, dx, dy, r);               // 分轴移动+滑动，返回 { x, y }
lineOfSight(map, x0, y0, x1, y1, step = 0.15);// 两点间是否无墙（DDA 步进）
raycastMap(map, ox, oy, dx, dy, maxDist, step = 0.08); // 返回 { x, y, dist, hit }
circleOverlap(x1, y1, r1, x2, y2, r2); aabbOverlap(a, b);
```

坐标约定：世界单位 = 地图格（1 格 1 单位），玩家/敌人半径约 0.28–0.35。

### 5.7 相机 `Camera`

```js
const cam = new Camera({ viewW: 640, viewH: 360, zoom: 32, smoothing: 12, bounds: { x0, y0, x1, y1 } });
cam.snapTo(x, y); cam.follow(targetX, targetY, dt); // 阻尼跟随 + 边界夹取
cam.shake(strength, duration); cam.updateShake(dt);
cam.apply(ctx, alpha);          // ctx.setTransform：世界单位 → 画布像素
cam.renderCenter(alpha);        // 返回相机中心（世界坐标）
cam.visibleBounds(); cam.worldToScreen(wx, wy, alpha); cam.screenToWorld(sx, sy, alpha);
```

画布内部 640×360、每格 32 CSS 像素时，可见约 20×11.25 格；缩放由 `app.js` 的 `fitCanvas()` 处理：≥2 倍用整数倍保持像素质感，1–2 倍按比例铺满可用屏幕。

### 5.8 精灵与帧动画 `SpriteSheet / Animator / createSpriteSheet`

```js
const sheet = new SpriteSheet(image, 16, 16, { cols: 4 });
sheet.frameRect(index);
sheet.drawFrame(ctx, index, x, y, { size: 1, angle: 0, flipX: false, alpha: 1 }); // pixelated、支持旋转/翻转
const anim = new Animator([0,1,2,3], { fps: 8, loop: true });
anim.update(dt); anim.frame;
const runtimeSheet = createSpriteSheet(16, 16, 4, 1, (ctx, fw, fh, frame) => { /* 程序化画每一帧 */ });
```

本项目美术不依赖位图，`game/art.js` 用 Canvas 路径直接绘制像素角色；`createSpriteSheet` 用于把程序化绘制结果转为帧表复用。

### 5.9 画布 UI `CanvasUI`

```js
const ui = new CanvasUI(ctx, 640, 360);
ui.text(str, x, y, { size: 12, color, align, baseline, weight, shadow, stroke });
ui.textWidth(str, size);
ui.panel(x, y, w, h, { fill, stroke, radius, lineWidth });
ui.bar(x, y, w, h, ratio, { color, bg, border, label });
ui.button({ x, y, w, h, label, onClick, fill, hover, textColor, disabled, fontSize });
ui.clearButtons(); ui.drawButtons(pointer); // pointer: { x, y, down }
ui.handleClick(x, y);                       // 命中并调用 onClick
```

`CanvasUI` 仅负责画布内 HUD（血条/护甲/武器/提示/小地图/触屏按钮）；菜单、商店、仓库、模态使用 DOM 覆盖层，便于布局、滚动与无障碍（v0.1.5 起全局禁用长按选字与长按菜单）。

### 5.10 音频 `AudioManager`

```js
const audio = new AudioManager();
audio.unlock();                         // 首次用户手势时调用（恢复 AudioContext）
audio.setMuted(true);
audio.tone({ freq, endFreq, duration, type: 'square', gain, delay });
audio.noise({ duration, gain, freq, q, delay });
// 内置事件音：shoot(weaponId) / enemyShoot() / hit() / crit() / hurt() / reloadStart() /
// reloadEnd() / pickup() / click() / empty() / extractTick() / win() / lose()
```

纯 WebAudio 合成（振荡器 + 滤波噪声），无音频文件。

### 5.11 粒子 `ParticleSystem`

```js
const fx = new ParticleSystem();
fx.spawn({ x, y, vx, vy, life, size, color, gravity, drag });
fx.burst(x, y, count, { speed: [0.5, 2], life: [0.25, 0.6], size: [0.05, 0.12], colors: ['#fff'], gravity, drag });
fx.update(dt); fx.render(ctx); fx.clear();
```

用于枪口火花、弹着点、命中血雾、血迹（在地面层持久保留）。

### 5.12 引擎命名

`ENGINE_NAME = 'BlueSea 2D'`，`ENGINE_VERSION = '0.1.0'`。

---

## 6. 自动化验证

`tests/e2e.cjs` 使用 Playwright + 无头 Chromium 跑完整流程（当前 106/106 通过，零 JS 报错）：

```bash
python3 -m http.server 8124 &        # 先起静态服务器
NODE_PATH="$(npm root -g)" node tests/e2e.cjs
# 可用 GAME_URL 覆盖地址
```

覆盖：标题/宣传语/命名、全局禁选（user-select:none 与 contextmenu/selectstart/dragstart 拦截）、商店购买/出售、仓库装备/安全箱、配装、开局、WASD/方向键移动、鼠标瞄准、开火、换弹、1–4/滚轮切枪、容器搜索、暂停冻结时间、背包冻结、护甲减伤、药品、击杀与尸体容器、撤离进度与撤离结算、返回基地、localStorage 持久化与刷新恢复、自定义配装再进局、阵亡结算与安全箱保留、无武器禁用开始、触屏摇杆/开火/换弹/切枪/药品/交互/暂停/背包、触屏手绘图标加载与透明底绘制（Canvas alpha 开启、无奶油垫底 + 墨线像素检查）、触屏按钮暗色底圈、重叠命中取最近按钮、同一按钮多指按住不松手、画布 1–2 倍铺满手机屏幕、触屏弹窗文案、搜索/交互图标按上下文切换与恢复、死亡流程、全程 pageerror/console.error 检查。截图输出在 `tests/shots/`（含 `16-touch-search.png`），结果在 `tests/e2e-report.json`。

---

## 7. 已知限制（v0.1.7）

- 仅 1 张地图、1 个场景；无角色成长、任务、武器改装、交易行。
- 页面全局禁用文本选择与长按菜单（触屏操作需要），不影响按钮点按、摇杆与按住操作。
- 浏览器 `file://` 直接打开不可运行（ES Modules 限制），请起静态服务器或使用 APK。
- 除触屏三枚手绘按钮图标外，无其他外部美术/音频素材，视觉与音效为程序化风格。
- 手绘图标为透明底线稿，按原图直接叠加绘制（v0.1.4 起不垫奶油圆底/白底）；搜索图标原图自带“搜索容器”四字，缩到按钮内不可读，故只裁取左侧放大镜（v0.1.6 起放大并居中显示），不再额外叠加“搜索”小字；原图文件本身未改动。
- 触屏为单指移动 + 其余手指按键；按钮位置基于 640×360 内部坐标固定，暂不支持自定义布局；建议横屏、中等以上屏幕。
- 设置中的“触屏灵敏度”只影响触屏转向跟随速度，不改变摇杆移动速度。
- 画布在 1–2 倍按比例缩放时像素块大小可能略有差异；≥2 倍恢复整数倍像素对齐。
- 存档在浏览器/WebView 本地，清除站点数据会丢失；无云同步（v0.1.7 与 v0.1 存档格式一致）。
- APK 为 debug 签名，仅供测试安装，不用于商店发布；未在真机/模拟器实测，仅做静态校验与解包资源无头复测。

---

## 8. 许可证

MITNC-1.0 (MIT + NO CLAUDE License)，详见 [LICENSE](./LICENSE)。附加条款禁止将本软件及其源码用于 Claude / Anthropic 的任何 AI 模型、产品或服务（包括训练、微调、评估、代码生成、代码补全、代码分析等）。
