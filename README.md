# 废土夜守 / NIGHT WATCH · SECTOR 07

一个用 **Cocos Creator 3.8.8** 制作的 3D 竖屏防守射击原型：屏幕上方三条废土车道不断涌出带骨骼动画的丧尸与怪物，屏幕下方的自动炮台持续瞄准、开火拦截；怪物突破防线就会啃噬核心，核心归零即失守。

- 设计分辨率：`1080 × 1920` 竖屏（等比缩放，`FIXED_WIDTH`）
- 构建目标：`web-mobile`
- 全部 3D 模型来自 **Quaternius CC0** 素材，字体为 **OFL 1.1**，其余贴图 / 特效 / 音效均为原创或程序生成（详见下文「素材来源与许可」）

| 主菜单 | 战斗 | 超载 |
| --- | --- | --- |
| ![menu](docs/screenshots/01-menu.png) | ![combat](docs/screenshots/02-combat.png) | ![overdrive](docs/screenshots/03-overdrive.png) |

| Boss 腐化巨龙 | 胜利结算 | 失败结算 |
| --- | --- | --- |
| ![boss](docs/screenshots/04-boss.png) | ![victory](docs/screenshots/05-victory.png) | ![defeat](docs/screenshots/06-defeat.png) |

---

## 快速体验

### 方式一：直接运行已构建的 Web 版本

仓库内的 `build/web-mobile/` 是最近一次构建产物（`build/` 被 `.gitignore` 忽略，若不存在请用方式三重新构建）。任意静态服务器即可运行，例如在项目根目录执行：

```bash
python -m http.server 8090 -d build/web-mobile
# 浏览器打开 http://127.0.0.1:8090/ （建议用开发者工具切到手机竖屏尺寸）
```

> 不能直接双击 `index.html` 用 `file://` 打开，Cocos 的资源加载需要 HTTP 服务。

### 方式二：在 Cocos Creator 中预览

1. 用 **Cocos Creator 3.8.8** 打开本项目根目录；
2. 打开 `assets/scenes/main.scene`；
3. 点击顶部「预览」，浏览器中选择竖屏尺寸即可。

### 方式三：命令行重新构建（Windows）

```bash
env -u ELECTRON_RUN_AS_NODE "/d/cocos/Creator/3.8.8/CocosCreator.exe" \
  --project "I:/Games/Game-1" \
  --build "platform=web-mobile;debug=true;md5Cache=false;buildPath=I:/Games/Game-1/build"
```

构建成功退出码为 `36`（Cocos CLI 约定），TypeScript 编译错误时为 `34`。日志中 `window.json / layout.json Unexpected end of JSON input`、OTA 登录失败等属于编辑器无关噪声。

---

## 玩法与操作

- **三路推进**：怪物从远处三座绿色传送门（左 / 中 / 右三条车道）成批走出，沿车道向防线前进；抵达防线后停下攻击路障，每次命中扣减核心耐久。
- **自动炮台**：炮台自动选择目标（优先攻击防线中的怪物、其次 Boss、再按距离与残血加权）并带提前量射击；炮口有转向平滑与后坐力。
- **手动锁定**：战斗中**按住屏幕**任意位置即进入手动瞄准，炮台立刻锁定指针下 / 落点附近的怪物并持续跟枪；拖动可切换目标，松开手指恢复自动索敌。锁定中的目标死亡后，若指针下仍有其它怪物会自动接管。
- **超载（Overdrive）**：命中与击杀会为能量条充能（初始 28%），满 100% 后点击右下角六边形按钮（或按空格）释放 6.5 秒超载——射速、伤害大幅提升，弹道变为绿色高亮。
- **五波敌潮**：尸潮初现 → 白骨疾行 → 酸液蔓延 → 全面压境 → 腐化巨龙（Boss 波，屏幕提示 `WARNING` 并出现 Boss 血条）。Boss 为飞行巨龙，血量远高于普通怪，抵达防线后攻击频率低但单击很痛。
- **结算评级**：通关按剩余核心耐久与表现给出 S / A / B / C，失败为 D / E；可点击「再次挑战」或按 `R` / `Enter` 重开。

| 操作 | 触屏 / 鼠标 | 键盘 |
| --- | --- | --- |
| 开始游戏 | 点击菜单任意处 / 「开始防守」 | `Enter` |
| 手动锁定 / 跟枪 | 按住屏幕并拖动，松手恢复自动 | — |
| 释放超载 | 点击右下角六边形按钮 | `Space` |
| 静音 / 取消静音 | 点击右上角圆形按钮 | `M` |
| 重新挑战 | 结算面板「再次挑战」 | `R` / `Enter` |

### 怪物

| 怪物 | 特点 | 血量 | 速度 | 单次伤害 / 间隔 | 击杀得分 | 击破时间 |
| --- | --- | --- | --- | --- | --- | --- |
| 行尸 WALKER | 基础近战，数量多 | 84 | 2.6 | 6 / 1.25s | 100 | 12.2s |
| 骸骨 RUNNER | 高速突进，血薄 | 46 | 4.3 | 5 / 1.0s | 140 | 7.4s |
| 酸液怪 ACID BLOB | 血厚、移速慢、攻高 | 150 | 1.55 | 9 / 1.3s | 180 | 20.5s |
| 腐化巨龙 CORRUPTED WYRM | Boss，飞行，血条独立显示 | 1100 | 1.08 | 16 / 1.55s | 2500 | 约 27s（止步于防线前约 3 单位） |

「击破时间」指从传送门（z = -27.4）走到停步位置的用时：普通怪约 31.7 个世界单位，Boss 停得更靠前（约 29.3 单位）。

### 关卡波次

| 波次 | 标题 | 组成（行尸 / 骸骨 / 酸液怪 / 巨龙） |
| --- | --- | --- |
| 1 | 尸潮初现 | 8 / 0 / 0 / 0 |
| 2 | 白骨疾行 | 6 / 5 / 0 / 0 |
| 3 | 酸液蔓延 | 5 / 6 / 3 / 0 |
| 4 | 全面压境 | 9 / 5 / 3 / 0 |
| 5 | 腐化巨龙 | 4 / 4 / 1 / 1（Boss） |

### 炮台与核心

| 参数 | 数值 |
| --- | --- |
| 基础伤害 / 射击间隔 | 11 / 0.132s（约 83 DPS） |
| 超载：伤害倍率 / 射击间隔 / 持续 | ×1.45 / 0.078s（约 205 DPS） / 6.5s |
| 弹速 | 68 |
| 核心耐久 | 100（界面显示为百分比） |
| 初始能量 | 28%，每次命中 +0.3，击杀按怪物 +11 ~ +15，Boss +100 |
| 通关奖励分 | 1000 + 剩余核心 × 10 |

所有数值集中在 `assets/scripts/GameConfig.ts`，改一处即可重新调平衡。

---

## 技术实现

- **单场景运行时搭建**：`assets/scenes/main.scene` 里只有 `Canvas`、`UI Camera` 和挂着 `GameRoot` 组件的节点。3D 世界（地面、背景、车道、传送门、防线、炮台平台、灯光、相机）、模型实例、全部 HUD / 按钮 / 结算面板 / 粒子与特效，都在 `GameRoot.ts` 运行时用代码创建，方便单文件迭代且不依赖预制体。
- **模型与动画**：6 个 GLB（`zombie / skeleton / slime / dragon / cannon / teleporter`）作为 `Prefab` 从 `resources/models/<name>/<name>` 加载；角色动画通过 `SkeletalAnimation.getState(clip)` 播放，行走 / 攻击 / 死亡 / 待机片段名见 `GameConfig.ts`。炮台模型由 `Base / Mid / Gun` 三个插槽组成，运行时重新着色并把 `Gun` 挂到俯仰节点 `TurretPitch` 下，实现独立旋转与俯仰。
- **骨骼动画**：每个 GLB 预制体的 `SkeletalAnimation` 挂在根节点上（`getComponentInChildren` 只查子节点、不含自身，必须用 `getComponent` 取根节点组件，否则会拿到 `null` 导致动画被静默跳过）；刚实例化的那一帧组件状态表可能尚未建立，此时 `getState(clip)` 返回 `null`，`playAnim` 会把请求排进 `animQueue`，在后续帧重试直到真正开播。菜单待机演员与战斗中的行走 / 攻击 / 死亡动画共用这一套逻辑。
- **模型朝向**：Quaternius 史莱姆模型自带前向朝本地 -X，直接摆放会侧面朝镜头；`ENEMY_DEFS.slime.modelYaw = -90` 在 `spawnEnemy` 与菜单演员处统一绕 Y 轴旋转修正，其余模型（行尸、骸骨、巨龙、炮台）原始前向即 +Z，`modelYaw = 0`。
- **材质与光照**：`builtin-standard`（角色、炮台、场景）按插槽配色并降低金属度；地面与背景使用 `builtin-unlit`；受击白闪通过临时 `setProperty('albedo', ...)` 再复原实现；灯光为暖色主光 + 冷色补光 + 天光环境。
- **2D 表现**：血条、锁定框、弹道线、枪口焰、火花、波纹、环形冲击、菱形指针、超载能量环等均由 `Graphics` 每帧重绘；字体为 `TTFFont`；飘字用 20 个对象池；提示、横幅、结算面板、受伤红晕 / 超载绿晕用 `UIOpacity` 淡入淡出。
- **音效**：`AudioSys.ts` 用 WebAudio 实时合成（射击、命中、击杀、核心受击、传送门、波次开始、超载、点击、胜利、失败），不依赖任何音频文件；首次交互后解锁 AudioContext。
- **自写投影**：相机基向量与 `tanV / tanH` 在运行时算出，`project(x,y,z)` 把世界坐标映射到 UI 坐标（血条、飘字、锁定框），`rayToGround(ux,uy)` 把屏幕点反投到地面（手动瞄准落点）。

### 代码结构

```
assets/
  scenes/main.scene            单场景：Canvas + UI Camera + GameRoot
  scripts/
    GameConfig.ts              全部数值：怪物、波次、炮台、颜色、常量
    GameRoot.ts                主逻辑：资源加载、场景搭建、战斗、UI、特效、输入、调试接口
    UiKit.ts                   UI 工具：字体、Label、Sprite、Graphics 绘制（切角、进度条、六边形…）
    AudioSys.ts                WebAudio 合成音效
  resources/
    models/                    6 个 GLB 模型（Prefab）
    textures/                  12 张程序化生成的 2D 贴图
    fonts/                     4 个字体文件（Rajdhani ×3 + 站酷庆科黄油体）
  THIRD_PARTY_LICENSES/        第三方素材许可全文
tools/
  build_assets.py              用 Pillow + NumPy 重新生成 resources/textures 下全部贴图
  build_scene.py               生成 / 校正 main.scene
docs/screenshots/              README 使用的验收截图
build/web-mobile/              构建产物（.gitignore 忽略）
```

### 状态机与流程

`LOADING → MENU →（点击）→ PLAYING →（5 波清完 / 核心归零）→ VICTORY / DEFEAT →（重开）→ PLAYING`

每次波次清空后自动进入下一波并播放中英文横幅；Boss 波额外显示 `WARNING` 红色横幅；`finishRun` 后延迟 0.85s 弹出结算面板。

---

## 素材来源与许可

### 3D 模型（CC0 1.0）

- 作者：**Quaternius** — <https://quaternius.com>
- 整理分发：**CodePawl「Quaternius CC0 Packs GLB」** — <https://huggingface.co/datasets/codepawl/quaternius-glb>
- 许可：**CC0 1.0 Universal**（公共领域贡献，可商用、可修改、无需署名；仍在此致谢作者）
- 使用文件（`assets/resources/models/`）：`zombie.glb`、`skeleton.glb`、`slime.glb`、`dragon.glb`、`cannon.glb`、`teleporter.glb`
- 许可与来源说明原文：`assets/THIRD_PARTY_LICENSES/Quaternius-CC0-LICENSES.md`、`assets/THIRD_PARTY_LICENSES/CodePawl-Quaternius-GLB-README.md`

### 字体（SIL Open Font License 1.1）

- **Rajdhani**（Bold / SemiBold / Medium）— Indian Type Foundry，OFL 1.1，许可全文 `assets/THIRD_PARTY_LICENSES/OFL-rajdhani.txt`
- **站酷庆科黄油体 ZCOOL QingKe HuangYou** — OFL 1.1，许可全文 `assets/THIRD_PARTY_LICENSES/OFL-zcoolqingkehuangyou.txt`

### 原创与程序生成内容

- `assets/resources/textures/` 下 12 张贴图（地面、远景、传送门、光晕、光束、按钮、徽章、暗角、噪点等）由 `tools/build_assets.py` 用代码生成，无第三方素材。
- 界面布局、图标、粒子与特效、全部音效均为本项目原创 / 运行时合成。

---

## 调试接口（仅用于自动化测试）

加载完成后页面会挂载 `window.__game`，并在 `<html>` 上写入 `data-game-ready / data-game-state / data-game-wave / data-game-score / data-game-core` 属性。常用方法：

| 方法 | 说明 |
| --- | --- |
| `snapshot()` | 返回当前状态：`state / wave / waveTitle / score / kills / core / charge / over / overT / enemies / boss / target / manual / banner / endShown / result` 等 |
| `start()` / `restart()` | 开始 / 重开 |
| `spawn(kind, lane)` / `spawnAllNow()` | 手动生成指定怪物（`zombie/skeleton/slime/dragon`，`lane ∈ -1,0,1`） |
| `fillCharge()` / `overdrive()` / `releaseAim()` / `aimAt(x, z)` | 充能、释放超载、解除 / 指定手动锁定 |
| `enemyScreen()` / `enemiesOnScreen()` / `screenOf(x,y,z)` / `groundAt(ux,uy)` | 世界 ↔ 屏幕坐标查询 |
| `hurt(n)` / `killAll()` / `win()` / `lose()` / `forceWaveClear()` | 强制扣血、清怪、胜负、清空当前波 |
| `setTimeScale(n)` / `setMuted(m)` | 测试加速（0.25 ~ 4）与静音 |

这些接口不参与正常玩法，交付时可按需删除 `exposeDebugApi()` 一处即可。

---

## 已完成的验证（无头 Chromium + SwiftShader，540×960 竖屏）

- **流程**：菜单 → 开始 → 五波自然推进 → Boss 波 → 结算 → 重开，全程无控制台报错。
- **交互**：点击开始、按住怪物屏幕位置手动锁定、松手恢复自动、点击超载按钮、点击静音 / 取消静音、`M` 键静音、`Space` 超载、`R` / `Enter` 重开、点击按钮外区域不误触，共 15 项断言全部通过，错误数 0。
- **难度对照**（`timeScale=2.5` 自动运行）：
  - 完全挂机不操作：第 3~4 波核心耗尽，评级 D；
  - 自动索敌 + 能量满即放超载（不使用手动锁定）：可完整通关，剩余核心约 22% ~ 100%，评级 C ~ S；
  - 说明自动索敌能保证基本体验，超载与手动集火是玩家提升上限的手段。

## 已知限制与可扩展方向

- 原型只做了单个关卡与 5 波敌潮，没有存档、商店、炮台升级或更多场景。
- 仅提供 `web-mobile` 构建验证；未在真机 iOS / Android 或微信小游戏上打包实测。
- 模型使用 Quaternius 低模并做了运行时重新着色，未替换为独立贴图；龙只有飞行 / 攻击 / 死亡片段，没有落地行走动画。
- 音效为 WebAudio 合成，不包含背景音乐；首次点击后才会出声。
- 可扩展：更多波次与 Boss 技能、炮台分支升级、核心修复道具、排行榜、本地存档（`sys.localStorage`）。
