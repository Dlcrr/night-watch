import {
    _decorator, Component, Node, resources, Prefab, instantiate, director, Camera, DirectionalLight,
    Color, Vec3, Vec4, view, ResolutionPolicy, UITransform, Label, Layers, MeshRenderer, SkeletalAnimation,
    Material, Texture2D, ImageAsset, SpriteFrame, TTFFont, Graphics, Sprite, UIOpacity,
    input, Input, KeyCode, primitives, utils, Mesh, profiler,
} from 'cc';
import {
    DESIGN_W, DESIGN_H, LANES, SPAWN_Z, DEFENSE_Z, TURRET_Z, TURRET_BASE_Y, COLORS,
    ENEMY_DEFS, EnemyKind, EnemyDef, GameState, WAVES, TURRET, SpawnEvent, buildWaveSchedule,
} from './GameConfig';
import { AudioSys } from './AudioSys';
import {
    hex, rgba, uiNode, makeSpriteFrame, addSprite, addLabel, addGraphics, drawChamfer, addPanel, drawBar,
    drawHexagon, drawDiamond, setUIFonts, UI_FONTS,
} from './UiKit';

const { ccclass } = _decorator;

const TEX_NAMES = ['glow', 'dot', 'shadow', 'vignette', 'grain', 'ground', 'backdrop', 'portal', 'btn_primary', 'emblem', 'beam', 'shaft'];
const MODEL_NAMES = ['cannon', 'teleporter', 'zombie', 'skeleton', 'slime', 'dragon'];
const FONT_NAMES = ['Rajdhani-Bold', 'Rajdhani-SemiBold', 'Rajdhani-Medium', 'ZCOOLQingKeHuangYou-Regular'];

type EnemyState = 'walk' | 'attack' | 'dying';

interface Enemy {
    id: number;
    def: EnemyDef;
    node: Node;
    anim: SkeletalAnimation | null;
    shadow: Node | null;
    mats: { mat: Material; base: Color }[];
    hp: number;
    maxHp: number;
    lane: number;
    x: number;
    y: number;
    z: number;
    stopZ: number;
    state: EnemyState;
    attackT: number;
    swinging: boolean;
    swingT: number;
    swingHit: boolean;
    flashT: number;
    flashing: boolean;
    dyingT: number;
    dead: boolean;
    bob: number;
    speed: number;
    spawnT: number;
}

interface Bullet {
    x: number; y: number; z: number;
    vx: number; vy: number; vz: number;
    dmg: number;
    life: number;
    over: boolean;
    trailT: number;
}

interface Spark {
    x: number; y: number; vx: number; vy: number; g: number;
    life: number; max: number; size: number;
    color: Color; kind: number; // 0 spark line, 1 diamond shard, 2 soft puff
}

interface Ring {
    x: number; y: number; r0: number; r1: number; life: number; max: number;
    color: Color; flat: number; width: number; // flat: vertical squash for ground rings
}

interface Floater {
    node: Node;
    label: Label;
    x: number; y: number; vy: number; life: number; max: number; size: number; active: boolean;
    base: Color;
}

interface SlotDef { color: Color; rough?: number; metal?: number; }
interface PaletteMap { [slot: string]: SlotDef; }

@ccclass('GameRoot')
export class GameRoot extends Component {
    // ---------- assets ----------
    private audio: AudioSys = new AudioSys();
    private tex: Record<string, Texture2D> = {};
    private frames: Record<string, SpriteFrame> = {};
    private prefabs: Record<string, Prefab> = {};
    private fontsLoaded: Record<string, TTFFont> = {};
    private mat: Record<string, Material> = {};
    private meshBox!: Mesh;
    private meshQuad!: Mesh;
    private meshCyl!: Mesh;
    private meshCone!: Mesh;
    private meshSphere!: Mesh;
    private enemyPalette: Record<string, PaletteMap> = {};

    // ---------- viewport / ui ----------
    private visW = DESIGN_W;
    private visH = DESIGN_H;
    private halfW = DESIGN_W / 2;
    private halfH = DESIGN_H / 2;
    private uiRoot!: Node;
    private fxG!: Graphics;
    private floatRoot!: Node;
    private hudRoot!: Node;
    private topBar!: Node;
    private consoleBar!: Node;
    private bannerRoot!: Node;
    private bannerOpacity!: UIOpacity;
    private menuRoot!: Node;
    private endRoot!: Node;
    private endOpacity!: UIOpacity;
    private loadingRoot!: Node;
    private loadingBarG!: Graphics;
    private loadingPct!: Label;
    private loadingStatus!: Label;
    private flashSprite!: Sprite;
    private flashOpacity!: UIOpacity;
    private tealSprite!: Sprite;
    private tealOpacity!: UIOpacity;
    private vignetteSprite!: Sprite;

    // hud widgets
    private scoreLb!: Label;
    private killsLb!: Label;
    private waveNumLb!: Label;
    private waveNameLb!: Label;
    private remainLb!: Label;
    private coreValLb!: Label;
    private coreBarG!: Graphics;
    private chargeBarG!: Graphics;
    private chargeTitleLb!: Label;
    private chargePctLb!: Label;
    private targetLb!: Label;
    private targetTagLb!: Label;
    private odG!: Graphics;
    private odLb!: Label;
    private odSubLb!: Label;
    private muteG!: Graphics;
    private muteLb!: Label;
    private bossRoot!: Node;
    private bossNameLb!: Label;
    private bossG!: Graphics;
    private bossHpLb!: Label;
    private hintLb!: Label;
    private hintOp!: UIOpacity;
    private warnLb!: Label;
    private bannerEn!: Label;
    private bannerCn!: Label;
    private bannerSub!: Label;
    private bannerG!: Graphics;
    private menuStartBtn!: Node;
    private menuStartG!: Graphics;
    private endTagLb!: Label;
    private endTitleLb!: Label;
    private endSubLb!: Label;
    private endScoreLb!: Label;
    private endKillsLb!: Label;
    private endCoreLb!: Label;
    private endWaveLb!: Label;
    private endRatingLb!: Label;
    private endRatingG!: Graphics;
    private endBtnG!: Graphics;
    private endBodyG!: Graphics;

    // layout
    private odBtnX = 430;
    private odBtnY = -840;
    private odBtnR = 64;
    private muteX = 486;
    private muteY = 730;
    private endBtnY = -250;

    // ---------- 3D world ----------
    private camNode!: Node;
    private worldRoot!: Node;
    private enemyRoot!: Node;
    private portalQuads: { node: Node; mat: Material; baseColor: Color; phase: number }[] = [];
    private portalBeams: { mat: Material; base: Color; phase: number }[] = [];
    private energyMats: { mat: Material; base: Color; phase: number }[] = [];
    private portalRoots: Node[] = [];
    private turretRoot!: Node;
    private turretYaw!: Node;
    private turretPitch!: Node;
    private turretGun: Node | null = null;
    private turretBase: Node | null = null;
    private deckLightMats: { mat: Material; base: Color; phase: number }[] = [];
    private menuActors: { node: Node; anim: SkeletalAnimation | null; baseX: number; baseZ: number; baseY: number; phase: number; amp: number; speed: number; shadow: Node | null }[] = [];
    private menuActorRoot: Node | null = null;

    // camera basis (recomputed when camera is built)
    private camEye = new Vec3(0, 27.2, 34);
    private camF = new Vec3(0, -0.58, -0.815);
    private camR = new Vec3(1, 0, 0);
    private camU = new Vec3(0, 0.815, -0.58);
    private tanV = Math.tan((38 * Math.PI) / 360);
    private tanH = 0.19;

    // ---------- game state ----------
    private state: GameState = 'LOADING';
    private clock = 0;
    private runTime = 0;
    private score = 0;
    private kills = 0;
    private coreHp = TURRET.maxCoreHp;
    private charge = TURRET.startCoreCharge;
    private overActive = false;
    private overT = 0;
    private waveIndex = 0;
    private waveT = 0;
    private waveRunning = false;
    private waveGapT = 0;
    private schedule: SpawnEvent[] = [];
    private spawnCursor = 0;
    private pendingResultT = -1;
    private nextId = 1;

    // combat
    private enemies: Enemy[] = [];
    private bullets: Bullet[] = [];
    private sparks: Spark[] = [];
    private rings: Ring[] = [];
    private floaters: Floater[] = [];
    private fireT = 0;
    private muzzleFlashT = 0;
    private recoil = 0;
    private aimYaw = 0;
    private aimPitch = 0.35;
    private curYaw = 0;
    private curPitch = 0.3;
    private targetId = -1;
    private targetEnemy: Enemy | null = null;
    private manualAim = false;
    private manualActive = false;
    private aimPointX = 0;
    private aimPointZ = -8;
    private pointerDown = false;
    private manualX = 0;
    private manualY = 0;
    private pointerDriven = false;
    private animQueue: { anim: SkeletalAnimation; clip: string; loop: boolean; speed: number; startTime: number; tries: number }[] = [];
    private shake = 0;
    private coreFlash = 0;
    private overFlash = 0;
    private hintT = 0;
    private odPulse = 0;
    private lastShotOver = false;
    private finalStats = { score: 0, kills: 0, core: 0, wave: 0, victory: false, rating: 'B', time: 0 };

    // ============================================================
    // lifecycle
    // ============================================================
    onLoad() {
        try { profiler.hideStats(); } catch (_e) { /* stats overlay is optional */ }
        this.audio = new AudioSys();
        this.enemyPalette = this.makeEnemyPalette();
        view.setDesignResolutionSize(DESIGN_W, DESIGN_H, ResolutionPolicy.FIXED_WIDTH);
        const vis = view.getVisibleSize();
        this.visW = vis.width;
        this.visH = vis.height;
        this.halfW = this.visW / 2;
        this.halfH = this.visH / 2;
        this.tanH = this.tanV * (this.visW / this.visH);
        this.odBtnY = -this.halfH + 112;
        this.muteX = this.halfW - 66;
        this.muteY = this.halfH - 226;

        this.uiRoot = uiNode('UIRoot', this.node, this.visW, this.visH, 0, 0);
        this.setDom('data-game-ready', '0');
        this.setDom('data-game-state', 'LOADING');
        this.setDom('data-game-wave', '0');
        this.setDom('data-game-score', '0');
        this.buildLoadingUI();
        this.bindInput();

        this.loadAllAssets()
            .then(() => this.onAssetsReady())
            .catch((err) => {
                console.error('[GAME] asset load failed', err);
                if (this.loadingStatus) this.setLoadingStatus('资源加载失败 · ' + (err && err.message ? err.message : err));
            });
    }

    onDestroy() {
        this.unbindInput();
    }

    private setDom(attr: string, value: string) {
        try {
            document.documentElement.setAttribute(attr, value);
        } catch (_e) { /* not in browser */ }
    }

    // ============================================================
    // loading
    // ============================================================
    private buildLoadingUI() {
        const root = uiNode('Loading', this.uiRoot, this.visW, this.visH, 0, 0);
        this.loadingRoot = root;
        const bg = addGraphics(root, 'bg', this.visW, this.visH, 0, 0);
        bg.fillColor = hex('#050c11');
        bg.rect(-this.halfW, -this.halfH, this.visW, this.visH);
        bg.fill();
        addLabel(root, 'tag', 'S E C T O R  0 7', 0, 120, 34, hex(COLORS.ember), { font: 'semi' });
        addLabel(root, 'name', '废土夜守', 0, 20, 96, hex(COLORS.white), { font: 'cjk' });
        addLabel(root, 'eng', 'N I G H T  W A T C H', 0, -70, 28, hex(COLORS.muted), { font: 'semi' });
        const g = addGraphics(root, 'bar', 520, 16, 0, -170);
        this.loadingBarG = g;
        this.loadingStatus = addLabel(root, 'status', '正在装载防卫系统…', 0, -220, 28, hex(COLORS.muted), { font: 'cjk' });
        this.loadingPct = addLabel(root, 'pct', '0%', 0, -120, 30, hex(COLORS.emberHot), { font: 'bold' });
        this.setLoadingProgress(0, '正在装载防卫系统…');
    }

    private setLoadingStatus(text: string) {
        if (this.loadingStatus) this.loadingStatus.string = text;
    }

    private setLoadingProgress(ratio: number, label: string) {
        if (!this.loadingBarG) return;
        const g = this.loadingBarG;
        g.clear();
        g.fillColor = hex('#0f232b');
        g.rect(-260, -6, 520, 12);
        g.fill();
        g.fillColor = hex(COLORS.ember);
        g.rect(-260, -6, Math.max(8, 520 * Math.min(1, ratio)), 12);
        g.fill();
        if (this.loadingPct) this.loadingPct.string = Math.round(ratio * 100) + '%';
        if (this.loadingStatus && label) this.loadingStatus.string = label;
    }

    private loadAllAssets(): Promise<void> {
        const total = TEX_NAMES.length + MODEL_NAMES.length + FONT_NAMES.length;
        let done = 0;
        let failed = false;
        return new Promise<void>((resolve, reject) => {
            const fail = (what: string, err: any) => {
                if (failed) return;
                failed = true;
                reject(new Error(what + ' ' + (err && err.message ? err.message : err)));
            };
            const step = (label: string) => {
                done++;
                if (!failed) this.setLoadingProgress(done / total, '正在装载 ' + label + '  ' + done + '/' + total);
                if (done >= total && !failed) resolve();
            };
            for (const name of TEX_NAMES) {
                resources.load('textures/' + name, ImageAsset, (err, img) => {
                    if (err || !img) { fail('texture:' + name, err); return; }
                    const t = new Texture2D();
                    t.image = img;
                    this.tex[name] = t;
                    this.frames[name] = makeSpriteFrame(t);
                    step('贴图');
                });
            }
            for (const name of MODEL_NAMES) {
                resources.load('models/' + name + '/' + name, Prefab, (err, prefab) => {
                    if (err || !prefab) { fail('model:' + name, err); return; }
                    this.prefabs[name] = prefab;
                    step('模型');
                });
            }
            for (const name of FONT_NAMES) {
                resources.load('fonts/' + name, TTFFont, (err, font) => {
                    if (err || !font) { fail('font:' + name, err); return; }
                    this.fontsLoaded[name] = font;
                    step('字体');
                });
            }
        });
    }

    // ============================================================
    // asset setup
    // ============================================================
    private initSharedMeshes() {
        this.meshBox = utils.MeshUtils.createMesh(primitives.box({ width: 1, height: 1, length: 1 }));
        this.meshQuad = utils.MeshUtils.createMesh(primitives.quad());
        this.meshCyl = utils.MeshUtils.createMesh(primitives.cylinder(0.5, 0.5, 1, { radialSegments: 18 }));
        this.meshCone = utils.MeshUtils.createMesh(primitives.cylinder(0.03, 0.5, 1, { radialSegments: 16 }));
        this.meshSphere = utils.MeshUtils.createMesh(primitives.sphere(0.5, { segments: 14 }));
    }

    private stdMat(color: Color, roughness = 0.78, metallic = 0.06): Material {
        const m = new Material();
        m.initialize({ effectName: 'builtin-standard' });
        m.setProperty('albedo', color);
        m.setProperty('roughness', roughness);
        m.setProperty('metallic', metallic);
        return m;
    }

    private stdTexMat(map: Texture2D, color: Color, roughness = 0.82, metallic = 0.04): Material {
        const m = new Material();
        m.initialize({ effectName: 'builtin-standard', defines: { USE_ALBEDO_MAP: true } });
        m.setProperty('albedo', color);
        m.setProperty('albedoMap', map);
        m.setProperty('roughness', roughness);
        m.setProperty('metallic', metallic);
        return m;
    }

    private unlitMat(map: Texture2D | null, color: Color, technique = 0): Material {
        const m = new Material();
        const info: any = { effectName: 'builtin-unlit', technique };
        if (map) info.defines = { USE_TEXTURE: true };
        m.initialize(info);
        if (map) m.setProperty('mainTexture', map);
        m.setProperty('mainColor', color);
        return m;
    }

    private initMaterials() {
        const T = this.tex;
        const m = this.mat;
        // lit solids
        m.steel = this.stdMat(new Color(126, 140, 150, 255), 0.52, 0.22);
        m.steelMid = this.stdMat(new Color(158, 170, 176, 255), 0.56, 0.18);
        m.steelDark = this.stdMat(new Color(76, 88, 98, 255), 0.62, 0.2);
        m.steelBlack = this.stdMat(new Color(42, 50, 58, 255), 0.68, 0.14);
        m.concrete = this.stdMat(new Color(140, 146, 142, 255), 0.95, 0.0);
        m.concreteDark = this.stdMat(new Color(84, 94, 98, 255), 0.95, 0.02);
        m.rust = this.stdMat(new Color(154, 88, 54, 255), 0.88, 0.08);
        m.hazard = this.stdMat(new Color(232, 118, 44, 255), 0.72, 0.04);
        m.rubber = this.stdMat(new Color(40, 44, 48, 255), 0.92, 0.0);
        m.deadWood = this.stdMat(new Color(90, 70, 54, 255), 0.95, 0.0);
        m.greenSteel = this.stdMat(new Color(62, 98, 86, 255), 0.72, 0.1);
        // ground & backdrop are unlit so the authored art reads consistently at any light level
        m.ground = this.unlitMat(T.ground, new Color(234, 238, 240, 255), 0);
        // unlit surfaces
        m.outerGround = this.unlitMat(null, new Color(10, 18, 23, 255), 0);
        m.backdrop = this.unlitMat(T.backdrop, new Color(255, 255, 255, 255), 0);
        m.ink = this.unlitMat(null, new Color(5, 11, 15, 255), 0);
        // neon emitters
        m.neonEmber = this.unlitMat(null, new Color(255, 138, 58, 255), 0);
        m.neonEmberHot = this.unlitMat(null, new Color(255, 196, 120, 255), 0);
        m.neonAcid = this.unlitMat(null, new Color(140, 248, 110, 255), 0);
        m.neonTeal = this.unlitMat(null, new Color(104, 222, 212, 255), 0);
        m.neonCold = this.unlitMat(null, new Color(168, 214, 236, 255), 0);
        m.neonRed = this.unlitMat(null, new Color(255, 80, 74, 255), 0);
        m.neonWarm = this.unlitMat(null, new Color(255, 198, 118, 255), 0);
        // textured additive / transparent
        m.shadow = this.unlitMat(T.shadow, new Color(0, 0, 0, 165), 1);
        m.portalQuad = this.unlitMat(T.portal, new Color(196, 255, 206, 235), 2);
        m.glowAcid = this.unlitMat(T.glow, new Color(96, 232, 118, 165), 2);
        m.glowEmber = this.unlitMat(T.glow, new Color(255, 140, 62, 96), 2);
        m.glowTeal = this.unlitMat(T.glow, new Color(86, 214, 206, 125), 2);
        m.glowRed = this.unlitMat(T.glow, new Color(255, 76, 62, 160), 2);
        m.beamEmber = this.unlitMat(T.beam, new Color(255, 166, 86, 235), 2);
        m.beamTeal = this.unlitMat(T.beam, new Color(116, 230, 218, 215), 2);
        m.shaftAcid = this.unlitMat(T.shaft, new Color(122, 238, 118, 76), 2);
        m.shaftTeal = this.unlitMat(T.shaft, new Color(96, 218, 208, 46), 2);
        m.shaftEmber = this.unlitMat(T.shaft, new Color(255, 158, 78, 66), 2);
        m.shaftRed = this.unlitMat(T.shaft, new Color(255, 82, 70, 72), 2);
        // portal / machine materials (shared)
        m.portalDark = this.stdMat(new Color(64, 84, 94, 255), 0.58, 0.16);
        m.portalLight = this.stdMat(new Color(92, 240, 156, 255), 0.45, 0.04);
    }

    private makeEnemyPalette(): Record<string, PaletteMap> {
        return {
            zombie: {
                Texture: { color: new Color(132, 180, 108, 255), rough: 0.88, metal: 0.0 },
            },
            skeleton: {
                Skeleton: { color: new Color(234, 222, 190, 255), rough: 0.82, metal: 0.0 },
            },
            slime: {
                Body: { color: new Color(104, 212, 84, 255), rough: 0.34, metal: 0.02 },
                Eyes: { color: new Color(252, 250, 206, 255), rough: 0.4, metal: 0.0 },
            },
            dragon: {
                Main: { color: new Color(150, 42, 50, 255), rough: 0.62, metal: 0.03 },
                Wings: { color: new Color(106, 30, 42, 255), rough: 0.74, metal: 0.02 },
                Belly: { color: new Color(200, 134, 86, 255), rough: 0.76, metal: 0.02 },
                Claws: { color: new Color(238, 226, 198, 255), rough: 0.55, metal: 0.03 },
            },
        };
    }

    // ============================================================
    // node helpers
    // ============================================================
    private addMesh(parent: Node, name: string, mesh: Mesh, mat: Material, x = 0, y = 0, z = 0, sx = 1, sy = sx, sz = sx, rx = 0, ry = 0, rz = 0): Node {
        const n = new Node(name);
        n.layer = Layers.Enum.DEFAULT;
        parent.addChild(n);
        n.setPosition(x, y, z);
        n.setScale(sx, sy, sz);
        if (rx !== 0 || ry !== 0 || rz !== 0) n.setRotationFromEuler(rx, ry, rz);
        const mr = n.addComponent(MeshRenderer);
        mr.mesh = mesh;
        mr.setSharedMaterial(mat, 0);
        return n;
    }

    private block(parent: Node, name: string, mat: Material, x: number, y: number, z: number, w: number, h: number, d: number, rx = 0, ry = 0, rz = 0): Node {
        return this.addMesh(parent, name, this.meshBox, mat, x, y, z, w, h, d, rx, ry, rz);
    }

    private quad(parent: Node, name: string, mat: Material, x: number, y: number, z: number, w: number, h: number, rx = 0, ry = 0, rz = 0): Node {
        return this.addMesh(parent, name, this.meshQuad, mat, x, y, z, w, h, 1, rx, ry, rz);
    }

    private cylinder(parent: Node, name: string, mat: Material, x: number, y: number, z: number, radius: number, height: number, rx = 0, ry = 0, rz = 0, cone = false): Node {
        return this.addMesh(parent, name, cone ? this.meshCone : this.meshCyl, mat, x, y, z, radius * 2, height, radius * 2, rx, ry, rz);
    }

    private addModel(key: string, parent: Node, x = 0, y = 0, z = 0, scale = 1, rotY = 0): Node {
        const prefab = this.prefabs[key];
        const inst = instantiate(prefab);
        parent.addChild(inst);
        inst.setPosition(x, y, z);
        inst.setScale(scale, scale, scale);
        if (rotY !== 0) inst.setRotationFromEuler(0, rotY, 0);
        inst.walk((n: Node) => { n.layer = Layers.Enum.DEFAULT; }, undefined, true);
        return inst;
    }

    private findChild(root: Node, name: string): Node | null {
        if (root.name === name) return root;
        for (const c of root.children) {
            const f = this.findChild(c, name);
            if (f) return f;
        }
        return null;
    }

    private collectAnims(root: Node): SkeletalAnimation[] {
        return root.getComponentsInChildren(SkeletalAnimation);
    }

    /**
     * 取模型根节点上的骨骼动画组件。
     * 注意：Node.getComponentInChildren 只查子节点、不含自身，而 GLB 预制体的 SkeletalAnimation 挂在根节点上，
     * 只用 getComponentInChildren 会拿到 null，导致所有怪物播放动画时被静默跳过。
     */
    private findAnim(root: Node): SkeletalAnimation | null {
        return root.getComponent(SkeletalAnimation) || root.getComponentInChildren(SkeletalAnimation);
    }

    /**
     * 尝试立即播放。注意：预制体刚实例化时组件还没走 onLoad，内部状态表（_nameToState）尚未建立，
     * 此时 getState() 返回 null，play() 也会因为找不到 state 而静默失效——必须先判空再重试，不能当作失败丢弃。
     */
    private applyAnim(anim: SkeletalAnimation | null, clip: string, loop: boolean, speed: number, startTime: number): boolean {
        if (!anim || !clip || !anim.isValid) return false;
        try {
            const st: any = anim.getState(clip);
            if (!st) return false;
            st.wrapMode = loop ? 2 : 1; // 2 = WrapMode.Loop, 1 = WrapMode.Normal
            st.speed = speed;
            anim.play(clip);
            const cur: any = anim.getState(clip);
            if (cur) {
                cur.speed = speed;
                cur.time = startTime > 0 ? startTime : 0;
            }
            return true;
        } catch (_e) {
            return false;
        }
    }

    private playAnim(anim: SkeletalAnimation | null, clip: string, loop: boolean, speed = 1, startTime = 0): boolean {
        if (!anim || !clip) return false;
        if (this.applyAnim(anim, clip, loop, speed, startTime)) {
            this.animQueue = this.animQueue.filter((q) => q.anim !== anim);
            return true;
        }
        // 片段不存在（拼写错误 / 模型没有该动画）直接判失败，交给调用方走兜底
        const clips = anim.clips || [];
        let hasClip = false;
        for (const c of clips) {
            if (c && c.name === clip) { hasClip = true; break; }
        }
        if (!hasClip) return false;
        // 片段存在但状态尚未建立：排进队列，下一帧起重试
        this.animQueue = this.animQueue.filter((q) => q.anim !== anim);
        this.animQueue.push({ anim, clip, loop, speed, startTime, tries: 24 });
        return true;
    }

    private flushAnimQueue() {
        if (!this.animQueue.length) return;
        const q = this.animQueue;
        this.animQueue = [];
        for (const it of q) {
            if (!it.anim || !it.anim.isValid) continue;
            if (this.applyAnim(it.anim, it.clip, it.loop, it.speed, it.startTime)) continue;
            it.tries -= 1;
            if (it.tries > 0) this.animQueue.push(it);
        }
    }

    private matchSlotKey(palette: PaletteMap, slotName: string): string | null {
        if (!slotName) return null;
        if (palette[slotName]) return slotName;
        const clean = slotName.replace(/\.\d+$/, '').replace(/_\d+$/, '');
        if (palette[clean]) return clean;
        const low = clean.toLowerCase();
        for (const k of Object.keys(palette)) {
            if (k.toLowerCase() === low) return k;
        }
        for (const k of Object.keys(palette)) {
            if (low.indexOf(k.toLowerCase()) >= 0) return k;
        }
        return null;
    }

    private applyModelPalette(root: Node, kind: EnemyKind): { mat: Material; base: Color }[] {
        const palette = this.enemyPalette[kind] || {};
        const out: { mat: Material; base: Color }[] = [];
        const mrs = root.getComponentsInChildren(MeshRenderer);
        for (const mr of mrs) {
            const src = mr.sharedMaterials;
            const count = Math.max(src.length, 1);
            for (let i = 0; i < count; i++) {
                const slotName = src[i] ? src[i]!.name : '';
                const key = this.matchSlotKey(palette, slotName);
                const def = key ? palette[key] : null;
                const base = def ? def.color.clone() : new Color(178, 178, 178, 255);
                const mat = this.stdMat(base, def && def.rough !== undefined ? def.rough : 0.75, def && def.metal !== undefined ? def.metal : 0.08);
                mr.setSharedMaterial(mat, i);
                out.push({ mat, base });
            }
        }
        return out;
    }

    private applySlotMaterials(root: Node, table: { [slot: string]: Material }, fallback: Material): void {
        const mrs = root.getComponentsInChildren(MeshRenderer);
        for (const mr of mrs) {
            const src = mr.sharedMaterials;
            const count = Math.max(src.length, 1);
            for (let i = 0; i < count; i++) {
                const slotName = src[i] ? src[i]!.name : '';
                let picked: Material | null = table[slotName] || null;
                if (!picked) {
                    const clean = slotName.replace(/\.\d+$/, '').replace(/_\d+$/, '');
                    picked = table[clean] || null;
                    if (!picked) {
                        const low = clean.toLowerCase();
                        for (const k of Object.keys(table)) {
                            if (low.indexOf(k.toLowerCase()) >= 0) { picked = table[k]; break; }
                        }
                    }
                }
                mr.setSharedMaterial(picked || fallback, i);
            }
        }
    }

    private setMatColor(mat: Material, prop: string, c: Color) {
        try { mat.setProperty(prop, c); } catch (_e) { /* ignore */ }
    }

    // ============================================================
    // asset ready
    // ============================================================
    private onAssetsReady() {
        setUIFonts({
            bold: this.fontsLoaded['Rajdhani-Bold'] || null,
            semi: this.fontsLoaded['Rajdhani-SemiBold'] || null,
            medium: this.fontsLoaded['Rajdhani-Medium'] || null,
            cjk: this.fontsLoaded['ZCOOLQingKeHuangYou-Regular'] || null,
        });
        this.initSharedMeshes();
        this.initMaterials();

        const scene = director.getScene()!;
        this.applySceneGlobals(scene);
        this.buildCameraAndLights(scene);

        this.worldRoot = new Node('World');
        this.worldRoot.layer = Layers.Enum.DEFAULT;
        scene.addChild(this.worldRoot);
        this.enemyRoot = new Node('Enemies');
        this.enemyRoot.layer = Layers.Enum.DEFAULT;
        scene.addChild(this.enemyRoot);

        this.buildWorld();
        this.buildTurret();
        this.buildMenuActors();

        // UI stack
        this.buildFxLayers();
        this.buildHud();
        this.buildBanner();
        this.buildMenuOverlay();
        this.buildEndOverlay();
        this.buildOverlays();

        // remove loading screen
        if (this.loadingRoot && this.loadingRoot.isValid) this.loadingRoot.destroy();
        this.loadingRoot = null as any;

        this.enterMenu();
        this.setDom('data-game-ready', '1');
        this.exposeDebugApi();
        console.log('[GAME] ready — assets loaded, state =', this.state);
    }

    private applySceneGlobals(scene: any) {
        try {
            const g = scene.globals;
            if (g && g.ambient) {
                g.ambient.skyColor = new Vec4(0.3, 0.38, 0.46, 1);
                g.ambient.skyIllum = 26000;
                g.ambient.groundAlbedo = new Vec4(0.16, 0.19, 0.22, 1);
            }
        } catch (e) {
            console.warn('[GAME] scene globals not applied', e);
        }
    }

    private buildCameraAndLights(scene: any) {
        const camNode = new Node('GameCamera');
        camNode.layer = Layers.Enum.DEFAULT;
        scene.addChild(camNode);
        const cam = camNode.addComponent(Camera);
        cam.projection = Camera.ProjectionType.PERSPECTIVE;
        cam.priority = 0;
        cam.fov = 38;
        cam.near = 0.4;
        cam.far = 180;
        cam.visibility = Layers.Enum.DEFAULT;
        cam.clearFlags = Camera.ClearFlag.SOLID_COLOR;
        cam.clearColor = new Color(4, 10, 15, 255);
        camNode.setPosition(this.camEye.x, this.camEye.y, this.camEye.z);
        camNode.lookAt(new Vec3(0, 1, -2.8));
        this.camNode = camNode;

        // derive basis vectors from eye / look target
        const f = new Vec3(0, 1, -2.8).subtract(this.camEye).normalize();
        const r = new Vec3(0, 1, 0).cross(f).normalize();
        // ensure right points to +X
        if (r.x < 0) r.multiplyScalar(-1);
        const u = r.clone().cross(f).normalize();
        this.camF = f; this.camR = r; this.camU = u;
        this.tanV = Math.tan((cam.fov * Math.PI) / 360);
        this.tanH = this.tanV * (this.visW / this.visH);

        const keyNode = new Node('KeyLight');
        scene.addChild(keyNode);
        const key = keyNode.addComponent(DirectionalLight);
        key.color = new Color(255, 222, 190, 255);
        key.illuminance = 72000;
        keyNode.setRotationFromEuler(-38, 32, 0);

        const fillNode = new Node('FillLight');
        scene.addChild(fillNode);
        const fill = fillNode.addComponent(DirectionalLight);
        fill.color = new Color(96, 176, 224, 255);
        fill.illuminance = 38000;
        fillNode.setRotationFromEuler(-52, -142, 0);
    }

    // ============================================================
    // 3D world
    // ============================================================
    private rngSeed = 20261226;
    private rnd(): number {
        this.rngSeed = (Math.imul(this.rngSeed, 1664525) + 1013904223) >>> 0;
        return this.rngSeed / 4294967296;
    }

    private buildWorld() {
        this.rngSeed = 20261226;
        const W = this.worldRoot;
        const m = this.mat;

        // ---- backdrop & far ground ----
        this.quad(W, 'Backdrop', m.backdrop, 0, 10.5, -39.5, 64, 27, 0, 0, 0);
        this.quad(W, 'OuterGround', m.outerGround, 0, -0.12, -30, 170, 190, -90, 0, 0);
        // faint horizon glow band behind the portals
        this.quad(W, 'HorizonGlow', m.glowAcid, 0, 2.4, -38.8, 42, 7, 0, 0, 0);

        // ---- main road ground ----
        this.quad(W, 'Ground', m.ground, 0, 0, -9.5, 18, 48, -90, 0, 0);

        // ---- sidewalks / curbs ----
        for (const sx of [-1, 1]) {
            this.block(W, 'Curb', m.concreteDark, sx * 9.35, 0.14, -9.2, 0.72, 0.3, 47.5);
            this.block(W, 'CurbTrim', m.steelDark, sx * 9.0, 0.03, -9.2, 0.14, 0.1, 47.5);
        }

        this.buildPortals();
        this.buildProps();
        this.buildDefenseLine();
        this.buildTurretDeck();
    }

    private buildPortals() {
        const W = this.worldRoot;
        const m = this.mat;
        for (let i = 0; i < LANES.length; i++) {
            const lx = LANES[i];
            const pz = SPAWN_Z - 1.7;
            const root = new Node('Portal' + i);
            root.layer = Layers.Enum.DEFAULT;
            W.addChild(root);
            this.portalRoots.push(root);

            // ground glow + energy shaft
            this.quad(root, 'Glow', m.glowAcid, lx, 0.04, pz + 1.6, 8.2, 10.5, -90, 0, 0);
            this.quad(root, 'Shaft', m.shaftAcid, lx, 6.0, pz + 0.2, 4.4, 12.5, 0, 0, 0);

            // teleporter machine
            const model = this.addModel('teleporter', root, lx, 0, pz, 1.72);
            this.applySlotMaterials(model, { Dark: m.portalDark, Light: m.portalLight }, m.portalDark);

            // vortex overlay (faces camera)
            const vortexMat = this.unlitMat(this.tex.portal, new Color(196, 255, 208, 230), 2);
            const vortex = this.quad(root, 'Vortex', vortexMat, lx, 2.48, pz + 0.62, 3.55, 5.1, 0, 0, 0);
            this.portalQuads.push({ node: vortex, mat: vortexMat, baseColor: new Color(196, 255, 208, 230), phase: i * 1.9 });

            // side crystals
            for (const s of [-1, 1]) {
                this.block(root, 'CrystalBase', m.steelDark, lx + s * 1.72, 0.18, pz + 0.25, 0.5, 0.36, 0.5);
                this.block(root, 'Crystal', m.neonAcid, lx + s * 1.72, 0.78, pz + 0.25, 0.26, 0.9, 0.26, 0, 0.4, s * 0.22);
            }
            // warning posts at road edge near portal
            for (const s of [-1, 1]) {
                this.block(root, 'Post', m.steelDark, lx + s * 2.3, 0.55, pz + 1.9, 0.16, 1.1, 0.16);
                this.block(root, 'PostLamp', m.neonAcid, lx + s * 2.3, 1.14, pz + 1.9, 0.2, 0.1, 0.2);
            }
        }
    }

    private buildProps() {
        const W = this.worldRoot;
        const m = this.mat;
        const rnd = () => this.rnd();

        // street lamps (left / right of the road)
        const lampZ = [-23, -14, -5, 3.4];
        for (const z of lampZ) {
            for (const s of [-1, 1]) {
                const px = s * 10.6;
                this.block(W, 'LampPole', m.steelDark, px, 2.3, z, 0.2, 4.6, 0.2);
                this.block(W, 'LampArm', m.steelDark, px - s * 0.6, 4.56, z, 1.3, 0.12, 0.16);
                this.block(W, 'LampHead', m.steelBlack, px - s * 1.15, 4.46, z, 0.5, 0.16, 0.3);
                this.block(W, 'LampCore', m.neonWarm, px - s * 1.15, 4.36, z, 0.38, 0.06, 0.22);
                this.quad(W, 'LampGlow', m.glowEmber, px - s * 2.3, 0.045, z + 1.2, 3.8, 5.0, -90, 0, 0);
                this.quad(W, 'LampHalo', m.glowEmber, px - s * 1.15, 4.36, z + 0.15, 1.1, 1.1, 0, 0, 0);
            }
        }

        // wrecked vehicles on both sides
        const wrecks: [number, number, number][] = [[-12.8, -16.5, 0.22], [13.1, -6.5, -0.3], [-13.4, 1.6, -0.12]];
        for (const [wx, wz, ry] of wrecks) {
            const car = new Node('Wreck');
            car.layer = Layers.Enum.DEFAULT;
            W.addChild(car);
            car.setPosition(wx, 0, wz);
            car.setRotationFromEuler(0, ry * 57.3, 0);
            this.block(car, 'Body', m.rust, 0, 0.58, 0, 2.1, 0.72, 4.4);
            this.block(car, 'Cabin', m.steelDark, 0, 1.14, -0.25, 1.8, 0.62, 2.25);
            this.block(car, 'Roof', m.rust, 0, 1.48, -0.25, 1.6, 0.08, 1.8);
            this.block(car, 'BumperF', m.steelMid, 0, 0.38, 2.24, 2.0, 0.24, 0.16);
            for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
                this.cylinder(car, 'Wheel', m.rubber, sx * 1.02, 0.36, sz * 1.38, 0.36, 0.28, 0, 0, 90);
            }
            // faint warm ember in the wreck
            this.block(car, 'Ember', m.neonEmber, 0.5, 0.74, 1.2, 0.18, 0.12, 0.5);
        }

        // rubble & barriers along the kerbs
        for (let i = 0; i < 16; i++) {
            const s = i % 2 === 0 ? -1 : 1;
            const x = s * (10.6 + rnd() * 4.6);
            const z = -27 + rnd() * 30;
            const w = 0.6 + rnd() * 1.3;
            const h = 0.35 + rnd() * 0.9;
            const d = 0.6 + rnd() * 1.4;
            const mat = rnd() < 0.45 ? m.concreteDark : (rnd() < 0.5 ? m.concrete : m.rust);
            this.block(W, 'Rubble', mat, x, h / 2, z, w, h, d, 0, rnd() * 180, (rnd() - 0.5) * 0.25);
        }

        // dead trees
        for (let i = 0; i < 5; i++) {
            const s = i % 2 === 0 ? -1 : 1;
            const x = s * (12.6 + rnd() * 3.5);
            const z = -24 + i * 6.4 + rnd() * 2;
            this.cylinder(W, 'Trunk', m.deadWood, x, 1.7, z, 0.18, 3.4, 0, 0, (rnd() - 0.5) * 0.16, true);
            this.cylinder(W, 'Branch', m.deadWood, x + s * 0.45, 2.7, z + 0.2, 0.09, 1.6, 20, 0, s * 46, true);
            this.cylinder(W, 'Branch', m.deadWood, x - s * 0.4, 3.0, z - 0.25, 0.08, 1.3, -24, 0, -s * 52, true);
        }

        // oil barrels near the defense line
        const barrels: [number, number][] = [[-8.2, 3.6], [-7.5, 4.3], [8.3, 3.4], [7.6, 4.4], [8.6, 5.2]];
        for (const [bx, bz] of barrels) {
            this.cylinder(W, 'Barrel', m.rust, bx, 0.47, bz, 0.34, 0.94);
            this.cylinder(W, 'BarrelBand', m.hazard, bx, 0.7, bz, 0.355, 0.1);
        }

        // distant ruin silhouettes
        const ruins: [number, number, number, number][] = [
            [-18, -31, 6, 11], [-11.5, -34, 4.5, 7], [17, -32, 6.5, 13], [11, -35, 4, 8.5],
            [-24, -20, 5, 8], [23, -18, 6, 9.5],
        ];
        for (const [rx, rz, rw, rh] of ruins) {
            this.block(W, 'Ruin', m.steelBlack, rx, rh / 2 - 0.5, rz, rw, rh, rw * 0.8);
            // a few lit windows
            const rows = Math.max(2, Math.floor(rh / 2.6));
            for (let r = 0; r < rows; r++) {
                if (rnd() < 0.3) continue;
                this.block(W, 'Win', rnd() < 0.5 ? m.neonWarm : m.neonCold, rx + (rnd() - 0.5) * rw * 0.5, 0.9 + r * 2.2, rz + rw * 0.41, 0.5, 0.7, 0.05);
            }
        }
    }

    private buildDefenseLine() {
        const W = this.worldRoot;
        const m = this.mat;

        // barricade blocks in front of each lane
        for (const lx of LANES) {
            this.block(W, 'Barricade', m.concreteDark, lx, 0.42, 5.86, 2.2, 0.84, 0.66);
            this.block(W, 'BarricadeTop', m.steelDark, lx, 0.9, 5.86, 2.3, 0.14, 0.76, -0.06, 0, 0);
            this.block(W, 'BarricadePlate', m.steel, lx, 0.44, 6.22, 1.7, 0.5, 0.08);
            this.block(W, 'HazardStripe', m.hazard, lx, 0.74, 6.235, 1.7, 0.14, 0.05);
            for (const s of [-1, 1]) {
                this.block(W, 'BarricadeLamp', m.neonEmber, lx + s * 0.74, 0.74, 6.26, 0.16, 0.1, 0.04);
                this.block(W, 'Brace', m.steelDark, lx + s * 0.86, 0.3, 5.5, 0.14, 0.6, 0.8, 0.5, 0, 0);
            }
        }

        // pylons with lamps between the lanes
        const pylons = [-5.78, -1.92, 1.92, 5.78];
        for (const px of pylons) {
            this.block(W, 'Pylon', m.steelDark, px, 0.98, 5.6, 0.32, 1.96, 0.32);
            this.block(W, 'PylonFoot', m.steelBlack, px, 0.12, 5.6, 0.56, 0.24, 0.56);
            this.block(W, 'PylonBand', m.hazard, px, 1.26, 5.6, 0.36, 0.12, 0.36);
            this.block(W, 'PylonLamp', m.neonWarm, px, 2.06, 5.6, 0.38, 0.14, 0.38);
            this.quad(W, 'PylonHalo', m.glowEmber, px, 2.06, 5.82, 1.7, 1.7, 0, 0, 0);
        }

        // energy fence: horizontal beams + soft curtains between pylons
        const segs: [number, number][] = [[-3.85, 3.5], [0, 3.48], [3.85, 3.5], [-7.1, 2.2], [7.1, 2.2]];
        for (const [cx, w] of segs) {
            this.quad(W, 'FenceCurtain', m.shaftTeal, cx, 1.42, 5.72, w, 1.3, 0, 0, 0);
            this.quad(W, 'FenceBeam', m.beamTeal, cx, 1.56, 5.78, w, 0.14, 0, 0, 0);
            this.quad(W, 'FenceBeamLow', m.beamTeal, cx, 1.02, 5.78, w, 0.07, 0, 0, 0);
        }
        // orange danger line on the road in front
        this.quad(W, 'DangerLine', m.beamEmber, 0, 0.028, 6.55, 15.6, 0.26, -90, 0, 0);
        this.quad(W, 'DangerGlow', m.glowEmber, 0, 0.03, 6.4, 15.5, 2.4, -90, 0, 0);
    }

    private buildTurretDeck() {
        const W = this.worldRoot;
        const m = this.mat;
        const dz = 10.9;

        // deck body
        this.block(W, 'DeckBase', m.steelDark, 0, 0.24, dz, 9.1, 0.48, 5.7);
        this.block(W, 'DeckTop', m.steel, 0, 0.53, dz, 8.7, 0.1, 5.3);
        this.block(W, 'DeckFrontBumper', m.concreteDark, 0, 0.36, 7.98, 9.3, 0.62, 0.3);
        this.block(W, 'DeckHazard', m.hazard, 0, 0.56, 7.96, 9.0, 0.16, 0.2);
        this.block(W, 'DeckUnderGlow', m.neonEmber, 0, 0.07, 7.9, 8.8, 0.07, 0.06);

        // deck panels / seams
        for (const px of [-3.0, -1.0, 1.0, 3.0]) {
            this.block(W, 'DeckSeam', m.steelDark, px, 0.585, dz, 0.07, 0.02, 5.0);
        }

        // corner bollards
        for (const sx of [-1, 1]) for (const sz of [8.4, 13.4]) {
            this.block(W, 'Bollard', m.steelDark, sx * 4.3, 0.82, sz, 0.34, 0.5, 0.34);
            this.block(W, 'BollardCap', m.neonTeal, sx * 4.3, 1.1, sz, 0.26, 0.08, 0.26);
            this.quad(W, 'BollardHalo', m.glowTeal, sx * 4.3, 1.1, sz + 0.05, 1.3, 1.3, 0, 0, 0);
        }

        // glow ring below the turret + ember side strips
        this.quad(W, 'DeckRing', m.glowEmber, 0, 0.592, TURRET_Z, 6.6, 6.6, -90, 0, 0);
        for (const sx of [-1, 1]) {
            this.block(W, 'DeckSideStrip', m.neonEmber, sx * 4.56, 0.36, dz, 0.05, 0.08, 4.9);
        }

        // ammo crates
        const crates: [number, number, number, number, number][] = [
            [-3.1, 11.9, 1.05, 0.7, 0.7], [-2.2, 12.5, 0.8, 0.55, 0.7], [-3.0, 12.55, 0.75, 0.5, 0.6],
            [3.15, 12.2, 0.95, 0.65, 0.75], [2.4, 12.7, 0.75, 0.5, 0.6],
        ];
        for (const [cx, cz, cw, ch, cd] of crates) {
            this.block(W, 'Crate', m.rust, cx, 0.58 + ch / 2, cz, cw, ch, cd, 0, cx > 0 ? -0.18 : 0.15, 0);
            this.block(W, 'CrateStrap', m.steelDark, cx, 0.58 + ch / 2, cz, cw * 1.02, ch * 0.16, cd * 1.02, 0, cx > 0 ? -0.18 : 0.15, 0);
        }
    }

    private buildTurret() {
        const root = new Node('TurretRoot');
        root.layer = Layers.Enum.DEFAULT;
        this.worldRoot.addChild(root);
        root.setPosition(0, TURRET_BASE_Y, TURRET_Z);
        this.turretRoot = root;

        const inst = this.addModel('cannon', root, 0, 0, 0, TURRET.modelScale);
        this.turretYaw = inst;

        const baseDark = this.stdMat(new Color(56, 68, 78, 255), 0.62, 0.2);
        const baseLight = this.stdMat(new Color(216, 104, 46, 255), 0.55, 0.1);
        const midDark = this.stdMat(new Color(78, 92, 102, 255), 0.6, 0.22);
        const midLight = this.stdMat(new Color(180, 190, 190, 255), 0.52, 0.16);
        const gunDark = this.stdMat(new Color(100, 116, 128, 255), 0.5, 0.26);
        const gunLight = this.stdMat(new Color(238, 118, 52, 255), 0.5, 0.12);

        const base = this.findChild(inst, 'Cannon_5_Base');
        const mid = this.findChild(inst, 'Cannon_5_Mid');
        const gun = this.findChild(inst, 'Cannon_5_Gun');
        if (base) this.applySlotMaterials(base, { Dark: baseDark, Light: baseLight }, baseDark);
        if (mid) this.applySlotMaterials(mid, { Dark: midDark, Light: midLight }, midDark);
        if (gun) this.applySlotMaterials(gun, { Dark: gunDark, Light: gunLight }, gunDark);

        const pitch = new Node('TurretPitch');
        pitch.layer = Layers.Enum.DEFAULT;
        inst.addChild(pitch);
        pitch.setPosition(0, TURRET.gunHeight, 0);
        if (gun) {
            gun.removeFromParent();
            pitch.addChild(gun);
            gun.setPosition(0, 0, 0);
        }
        this.turretBase = base || null;
        this.turretGun = gun || null;
        this.turretPitch = pitch;

        // small muzzle sensor ring on the barrel tip
        const sensorMat = this.unlitMat(null, new Color(255, 170, 90, 255), 0);
        this.block(pitch, 'MuzzleGlow', sensorMat, 0, 0.09, 0.86, 0.5, 0.12, 0.05);

        // hero pose for the title screen
        this.curYaw = 24;
        this.curPitch = -7;
        this.aimYaw = this.curYaw;
        this.aimPitch = this.curPitch;
        this.applyTurretPose();
    }

    private applyTurretPose() {
        if (this.turretYaw) this.turretYaw.setRotationFromEuler(0, this.curYaw, 0);
        if (this.turretPitch) this.turretPitch.setRotationFromEuler(this.curPitch, 0, 0);
    }

    private buildMenuActors() {
        if (this.menuActorRoot && this.menuActorRoot.isValid) {
            this.menuActorRoot.destroy();
        }
        const scene = director.getScene()!;
        const root = new Node('MenuActors');
        root.layer = Layers.Enum.DEFAULT;
        scene.addChild(root);
        this.menuActorRoot = root;
        this.menuActors = [];

        const specs: { key: EnemyKind; x: number; y: number; z: number; clip: string; scale: number; rotY: number; amp: number; speed: number }[] = [
            { key: 'zombie', x: -4.1, y: 0, z: -3.4, clip: 'ZombieIdle', scale: 0.235, rotY: 18, amp: 0.03, speed: 2.1 },
            { key: 'skeleton', x: 0.2, y: 0, z: -0.8, clip: 'Skeleton_Idle', scale: 0.27, rotY: -10, amp: 0.028, speed: 2.6 },
            { key: 'slime', x: 4.1, y: 0, z: -4.8, clip: 'Slime_Idle', scale: 0.55, rotY: -98, amp: 0.05, speed: 2.4 },
            { key: 'dragon', x: 3.6, y: 2.8, z: -5.4, clip: 'Dragon_Flying', scale: 0.5, rotY: -14, amp: 0.3, speed: 0.55 },
        ];
        for (const sp of specs) {
            const node = this.addModel(sp.key, root, sp.x, sp.y, sp.z, sp.scale, sp.rotY);
            this.applyModelPalette(node, sp.key);
            const anim = this.findAnim(node);
            this.playAnim(anim, sp.clip, true, 1);
            let shadow: Node | null = null;
            if (sp.key !== 'dragon') {
                const rad = ENEMY_DEFS[sp.key].radius * (sp.scale / ENEMY_DEFS[sp.key].scale);
                shadow = this.quad(root, 'ActorShadow', this.mat.shadow, sp.x, 0.028, sp.z, rad * 3.1, rad * 3.1, -90, 0, 0);
            }
            this.menuActors.push({ node, anim, baseX: sp.x, baseZ: sp.z, baseY: sp.y, phase: this.menuActors.length * 1.7, amp: sp.amp, speed: sp.speed, shadow });
        }
    }

    private clearMenuActors() {
        if (this.menuActorRoot && this.menuActorRoot.isValid) {
            this.menuActorRoot.destroy();
        }
        this.menuActorRoot = null;
        this.menuActors = [];
    }

    // ============================================================
    // UI: fx layers
    // ============================================================
    private buildFxLayers() {
        this.vignetteSprite = addSprite(this.uiRoot, 'Vignette', this.frames.vignette, 0, 0, this.visW, this.visH, new Color(255, 255, 255, 240));
        this.fxG = addGraphics(this.uiRoot, 'Fx', this.visW, this.visH, 0, 0);
        this.floatRoot = uiNode('Floaters', this.uiRoot, this.visW, this.visH, 0, 0);
        for (let i = 0; i < 20; i++) {
            const lb = addLabel(this.floatRoot, 'Floater' + i, '', 0, 0, 40, new Color(255, 255, 255, 255), { font: 'bold', align: 'center' });
            lb.node.active = false;
            this.floaters.push({ node: lb.node, label: lb, x: 0, y: 0, vy: 0, life: 0, max: 1, size: 40, active: false, base: new Color(255, 255, 255, 255) });
        }
    }

    private buildOverlays() {
        const tint = addSprite(this.uiRoot, 'TealVignette', this.frames.vignette, 0, 0, this.visW, this.visH, new Color(150, 255, 196, 255));
        this.tealSprite = tint;
        this.tealOpacity = tint.node.addComponent(UIOpacity);
        this.tealOpacity.opacity = 0;
        const flash = addSprite(this.uiRoot, 'HurtVignette', this.frames.vignette, 0, 0, this.visW, this.visH, new Color(255, 72, 54, 255));
        this.flashSprite = flash;
        this.flashOpacity = flash.node.addComponent(UIOpacity);
        this.flashOpacity.opacity = 0;
    }

    // ============================================================
    // UI: HUD
    // ============================================================
    private buildHud() {
        const H = this.halfH;
        const Wd = this.halfW;
        const root = uiNode('Hud', this.uiRoot, this.visW, this.visH, 0, 0);
        this.hudRoot = root;

        // ---------- top bar ----------
        const topY = H - 94;
        const top = uiNode('TopBar', root, 1016, 150, 0, topY);
        this.topBar = top;
        const tbg = addGraphics(top, 'TopBg', 1016, 150, 0, 0);
        drawChamfer(tbg, -508, -75, 1016, 150, [24, 8, 24, 8], hex('#061118', 218), hex('#2f545e', 235), 2);
        tbg.fillColor = hex(COLORS.ember, 240);
        tbg.rect(-484, 68, 620, 3);
        tbg.fill();
        tbg.fillColor = hex(COLORS.ember, 70);
        tbg.rect(-484, 60, 300, 2);
        tbg.fill();

        const L = -480;
        addLabel(top, 'scoreTag', 'SCORE', L + 150, 38, 24, hex(COLORS.muted), { font: 'semi', align: 'left', width: 300 });
        this.scoreLb = addLabel(top, 'scoreVal', '000000', L + 160, -14, 68, hex(COLORS.emberHot), { font: 'bold', align: 'left', width: 320 });
        addLabel(top, 'killTag', '击杀 KILLS', -196 + 90, 38, 22, hex(COLORS.muted), { font: 'cjk', align: 'left', width: 180 });
        this.killsLb = addLabel(top, 'killVal', '0', -196 + 70, -12, 50, hex(COLORS.white), { font: 'bold', align: 'left', width: 140 });

        addLabel(top, 'waveTag', 'W A V E', 0, 48, 24, hex(COLORS.muted), { font: 'semi' });
        this.waveNumLb = addLabel(top, 'waveNum', '01 / 05', 0, 6, 46, hex(COLORS.white), { font: 'bold' });
        this.waveNameLb = addLabel(top, 'waveName', '尸潮初现', 0, -42, 28, hex(COLORS.acid), { font: 'cjk' });

        const R = 480;
        addLabel(top, 'coreTag', '核心 CORE', R - 160, 38, 24, hex(COLORS.muted), { font: 'cjk', align: 'right', width: 320 });
        this.coreValLb = addLabel(top, 'coreVal', '100%', R - 110, -6, 44, hex(COLORS.teal), { font: 'bold', align: 'right', width: 220 });
        this.coreBarG = addGraphics(top, 'CoreBar', 300, 30, 0, 0);

        // remaining enemies under the top bar
        this.remainLb = addLabel(root, 'remain', '残余敌人 0', -508 + 170, H - 202, 28, hex(COLORS.acid), { font: 'cjk', align: 'left', width: 340 });

        // boss bar
        const boss = uiNode('BossBar', root, 860, 100, 0, H - 262);
        this.bossRoot = boss;
        this.bossG = addGraphics(boss, 'bossBar', 860, 100, 0, 0);
        this.bossNameLb = addLabel(boss, 'bossName', '腐化巨龙 · CORRUPTED WYRM', 0, 26, 30, hex('#ffe1d8'), { font: 'cjk' });
        this.bossHpLb = addLabel(boss, 'bossHp', '', 430 - 140, 26, 26, hex('#ffc9bd'), { font: 'bold', align: 'right', width: 280 });
        boss.active = false;

        // ---------- bottom console ----------
        const consY = -H + 112;
        const cons = uiNode('Console', root, 1016, 168, 0, consY);
        this.consoleBar = cons;
        const cbg = addGraphics(cons, 'ConsBg', 1016, 168, 0, 0);
        drawChamfer(cbg, -508, -84, 1016, 168, [8, 24, 8, 24], hex('#061118', 218), hex('#2f545e', 235), 2);
        cbg.fillColor = hex(COLORS.ember, 220);
        cbg.rect(-484, -81, 560, 3);
        cbg.fill();

        addLabel(cons, 'turretTag', 'AUTO-TURRET // MK.V', -480 + 160, 48, 22, hex(COLORS.muted), { font: 'semi', align: 'left', width: 320 });
        this.targetTagLb = addLabel(cons, 'targetTag', '自动索敌', -480 + 80, 8, 26, hex(COLORS.ember), { font: 'cjk', align: 'left', width: 160 });
        this.targetLb = addLabel(cons, 'targetVal', '搜索目标…', -480 + 150, -34, 38, hex(COLORS.white), { font: 'cjk', align: 'left', width: 300 });

        this.chargeTitleLb = addLabel(cons, 'chargeTag', '超载充能 OVERDRIVE', 10, 46, 22, hex(COLORS.muted), { font: 'cjk', align: 'left', width: 300 });
        this.chargeBarG = addGraphics(cons, 'ChargeBar', 300, 40, 0, 0);
        this.chargePctLb = addLabel(cons, 'chargePct', '28%', 0, -38, 30, hex(COLORS.white), { font: 'bold', align: 'left', width: 280 });

        const bxx = 404;
        this.odBtnX = bxx;
        this.odBtnY = consY;
        this.odG = addGraphics(cons, 'OdBtn', 180, 180, bxx, 0);
        this.odLb = addLabel(cons, 'odLb', '超载', bxx, 12, 36, hex(COLORS.ink), { font: 'cjk' });
        this.odSubLb = addLabel(cons, 'odSub', '28%', bxx, -24, 24, hex(COLORS.ink), { font: 'bold' });

        // mute button
        this.muteG = addGraphics(root, 'MuteBtn', 88, 88, this.muteX, this.muteY);
        this.muteLb = addLabel(root, 'muteLb', '声', this.muteX, this.muteY + 1, 32, hex(COLORS.white), { font: 'cjk' });
        this.drawMuteButton();

        // hint & warning
        const hintRoot = uiNode('HintRoot', root, 1000, 46, 0, -H + 228);
        const hbg = addGraphics(hintRoot, 'bg', 1000, 46, 0, 0);
        drawChamfer(hbg, -470, -21, 940, 42, 9, new Color(4, 10, 14, 150), new Color(47, 84, 94, 110), 1.5);
        this.hintLb = addLabel(hintRoot, 'hint', '按住屏幕手动锁定目标 · 蓄满能量后点击右下角释放超载', 0, 1, 26, hex(COLORS.white, 230), { font: 'cjk', width: 900 });
        this.hintOp = hintRoot.addComponent(UIOpacity);
        this.hintOp.opacity = 0;
        this.warnLb = addLabel(root, 'warn', '警告 · 巨型敌对信号接近', 0, H - 332, 34, hex(COLORS.danger), { font: 'cjk' });
        this.warnLb.node.active = false;
    }

    private drawMuteButton() {
        const g = this.muteG;
        if (!g) return;
        g.clear();
        const muted = this.audio.isMuted;
        g.fillColor = hex('#061118', 215);
        g.circle(0, 0, 38);
        g.fill();
        g.strokeColor = muted ? hex(COLORS.danger, 235) : hex('#3c626c', 235);
        g.lineWidth = 3;
        g.circle(0, 0, 38);
        g.stroke();
        if (muted) {
            g.strokeColor = hex(COLORS.danger, 240);
            g.lineWidth = 4;
            g.moveTo(-15, -15);
            g.lineTo(15, 15);
            g.stroke();
        }
        if (this.muteLb) this.muteLb.color = muted ? hex(COLORS.danger) : hex(COLORS.white);
    }

    private fmtScore(n: number): string {
        const s = String(Math.max(0, Math.floor(n)));
        return s.length >= 6 ? s : ('000000' + s).slice(-6);
    }

    private fmtNum(n: number): string {
        const s = String(Math.max(0, Math.floor(n)));
        let out = '';
        for (let i = 0; i < s.length; i++) {
            if (i > 0 && (s.length - i) % 3 === 0) out += ',';
            out += s[i];
        }
        return out;
    }

    private drawCoreBar() {
        const g = this.coreBarG;
        if (!g) return;
        const ratio = Math.max(0, Math.min(1, this.coreHp / TURRET.maxCoreHp));
        const col = ratio > 0.6 ? hex(COLORS.teal) : ratio > 0.3 ? hex(COLORS.ember) : hex(COLORS.danger);
        g.clear();
        drawBar(g, 188, -56, 292, 16, ratio, col, hex('#0d2028'), hex('#35555e'), 10);
    }

    private drawChargeBar() {
        const g = this.chargeBarG;
        if (!g) return;
        const ratio = Math.max(0, Math.min(1, this.charge / 100));
        const ready = ratio >= 0.999 && !this.overActive;
        const col = this.overActive ? hex(COLORS.acid) : ready ? hex(COLORS.emberHot) : hex(COLORS.ember);
        g.clear();
        drawBar(g, -140, -2, 280, 18, ratio, col, hex('#0d2028'), hex('#35555e'), 0);
        if (ready) {
            const a = 0.45 + 0.35 * Math.sin(this.clock * 8);
            g.fillColor = hex(COLORS.emberHot, Math.round(a * 255));
            g.rect(-140, -2, 280, 18);
            g.fill();
        }
    }

    private drawOdButton() {
        const g = this.odG;
        if (!g) return;
        g.clear();
        const ready = this.charge >= 99.5 && !this.overActive;
        const active = this.overActive;
        const R = 62;
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 7.5);
        let fill = hex('#0b1c24', 240);
        let stroke = hex('#3c626c', 240);
        let textCol = hex(COLORS.dim);
        if (active) {
            fill = hex('#2f8f5a', 250);
            stroke = hex(COLORS.acid, 255);
            textCol = hex('#062012');
        } else if (ready) {
            fill = hex(COLORS.ember, 250);
            stroke = hex(COLORS.emberHot, 255);
            textCol = hex('#2b0f02');
        }
        // outer progress arc
        const ratio = active ? Math.max(0, Math.min(1, this.overT / TURRET.overdriveDuration)) : Math.max(0, Math.min(1, this.charge / 100));
        g.lineWidth = 6;
        g.strokeColor = hex('#14323c', 255);
        g.circle(0, 0, 76);
        g.stroke();
        if (ratio > 0.01) {
            g.lineWidth = 6;
            g.strokeColor = active ? hex(COLORS.acid, 255) : ready ? hex(COLORS.emberHot, 255) : hex(COLORS.ember, 245);
            g.arc(0, 0, 76, Math.PI / 2, Math.PI / 2 - Math.PI * 2 * ratio, true);
            g.stroke();
        }
        // glow ring when ready
        if (ready || active) {
            g.lineWidth = 3;
            g.strokeColor = active ? hex(COLORS.acid, Math.round(120 + 100 * pulse)) : hex(COLORS.emberHot, Math.round(100 + 120 * pulse));
            g.circle(0, 0, 86 + pulse * 4);
            g.stroke();
        }
        const rr = R + ((ready || active) ? pulse * 2 : 0);
        drawHexagon(g, 0, 0, rr, Math.PI / 6);
        g.fillColor = fill;
        g.fill();
        drawHexagon(g, 0, 0, rr, Math.PI / 6);
        g.strokeColor = stroke;
        g.lineWidth = 3;
        g.stroke();
        // inner diamond accent
        g.fillColor = active ? hex('#0b3a24', 180) : ready ? hex('#8f3c0c', 170) : hex('#12303b', 200);
        drawDiamond(g, 0, 0, rr - 12, rr - 12);
        g.fill();
        // labels
        this.odLb.color = textCol;
        this.odSubLb.color = textCol;
        if (active) {
            this.odSubLb.string = 'MAX ' + (this.overT > 0 ? this.overT.toFixed(1) : '0');
        } else if (ready) {
            this.odSubLb.string = 'READY';
        } else {
            this.odSubLb.string = Math.floor(this.charge) + '%';
        }
    }

    private updateHud() {
        if (!this.hudRoot) return;
        this.scoreLb.string = this.fmtScore(this.score);
        this.killsLb.string = String(this.kills);
        const totalWaves = WAVES.length;
        this.waveNumLb.string = String(Math.min(totalWaves, this.waveIndex + 1)).padStart(2, '0') + ' / ' + String(totalWaves).padStart(2, '0');
        const wave = WAVES[Math.min(this.waveIndex, totalWaves - 1)];
        this.waveNameLb.string = wave ? wave.title : '';
        this.coreValLb.string = Math.max(0, Math.ceil(this.coreHp)) + '%';
        const ratio = this.coreHp / TURRET.maxCoreHp;
        this.coreValLb.color = ratio > 0.6 ? hex(COLORS.teal) : ratio > 0.3 ? hex(COLORS.emberHot) : hex(COLORS.danger);
        this.drawCoreBar();
        this.drawChargeBar();
        this.drawOdButton();

        this.remainLb.string = '残余敌人 ' + (this.remainingEnemies() < 10 ? '0' : '') + this.remainingEnemies();
        const remCol = this.remainingEnemies() <= 3 ? hex(COLORS.emberHot) : hex(COLORS.acid);
        this.remainLb.color = remCol;

        // target readout
        if (this.manualActive) {
            this.targetTagLb.string = '手动锁定';
            this.targetTagLb.color = hex(COLORS.emberHot);
        } else {
            this.targetTagLb.string = '自动索敌';
            this.targetTagLb.color = hex(COLORS.ember);
        }
        if (this.targetEnemy && this.targetEnemy.state !== 'dying') {
            this.targetLb.string = this.targetEnemy.def.name + ' · ' + this.targetEnemy.def.english;
            this.targetLb.color = hex(COLORS.white);
        } else if (this.waveRunning) {
            this.targetLb.string = '搜索目标…';
            this.targetLb.color = hex(COLORS.dim);
        } else {
            this.targetLb.string = '空域警戒中';
            this.targetLb.color = hex(COLORS.dim);
        }

        this.chargePctLb.string = this.overActive ? '超载运行中' : (this.charge >= 99.5 ? '超载就绪' : Math.floor(this.charge) + '%');
        this.chargePctLb.color = this.overActive ? hex(COLORS.acid) : (this.charge >= 99.5 ? hex(COLORS.emberHot) : hex(COLORS.white));
        this.chargeTitleLb.color = this.charge >= 99.5 && !this.overActive ? hex(COLORS.emberHot) : hex(COLORS.muted);

        // boss bar
        const boss = this.findBoss();
        if (boss) {
            if (!this.bossRoot.active) this.bossRoot.active = true;
            this.bossNameLb.string = boss.def.name + ' · ' + boss.def.english;
            this.bossHpLb.string = Math.max(0, Math.ceil(boss.hp)) + ' / ' + boss.maxHp;
            const bg = this.bossG;
            bg.clear();
            drawChamfer(bg, -404, -34, 808, 78, [18, 6, 18, 6], new Color(5, 11, 16, 200), new Color(110, 42, 42, 220), 1.5);
            drawBar(bg, -380, -24, 760, 15, boss.hp / boss.maxHp, hex('#ff5040'), hex('#1b0c0f'), hex('#7a3030'), 20);
        } else if (this.bossRoot.active) {
            this.bossRoot.active = false;
        }

        // hint fade
        if (this.hintOp) {
            const a = this.hintT > 17 ? Math.max(0, 1 - (this.hintT - 17) / 2.5) : 1;
            this.hintOp.opacity = Math.round(255 * a);
        }
    }

    // ============================================================
    // UI: wave banner
    // ============================================================
    private bannerT = 0;
    private bannerHold = 1.6;
    private bannerActive = false;
    private bannerAccent = '#ff7a2f';

    private buildBanner() {
        const root = uiNode('Banner', this.uiRoot, this.visW, 300, 0, 140);
        this.bannerRoot = root;
        this.bannerOpacity = root.addComponent(UIOpacity);
        this.bannerOpacity.opacity = 0;
        const g = addGraphics(root, 'BannerBg', 1080, 300, 0, 0);
        this.bannerG = g;
        this.bannerEn = addLabel(root, 'bannerEn', 'WAVE 01', 0, 68, 34, hex(COLORS.ember), { font: 'semi' });
        this.bannerCn = addLabel(root, 'bannerCn', '尸潮初现', 0, 8, 100, hex(COLORS.white), { font: 'cjk' });
        this.bannerSub = addLabel(root, 'bannerSub', '', 0, -80, 32, hex(COLORS.muted), { font: 'cjk' });
        this.drawBannerBg();
        root.active = false;
    }

    private drawBannerBg() {
        const g = this.bannerG;
        if (!g) return;
        g.clear();
        g.fillColor = hex('#040b10', 168);
        g.rect(-540, -128, 1080, 256);
        g.fill();
        g.fillColor = hex('#040b10', 80);
        g.rect(-540, 128, 1080, 22);
        g.fill();
        g.rect(-540, -150, 1080, 22);
        g.fill();
        g.fillColor = hex(this.bannerAccent, 245);
        g.rect(-540, 123, 1080, 4);
        g.fill();
        g.fillColor = hex(this.bannerAccent, 110);
        g.rect(-540, -128, 1080, 2);
        g.fill();
    }

    private showBanner(en: string, cn: string, sub: string, accent: string, hold: number) {
        if (!this.bannerRoot) return;
        this.bannerAccent = accent;
        this.bannerEn.string = en;
        this.bannerEn.color = hex(accent);
        this.bannerCn.string = cn;
        this.bannerSub.string = sub;
        this.bannerHold = hold;
        this.bannerT = 0;
        this.bannerActive = true;
        this.bannerRoot.active = true;
        this.bannerRoot.setPosition(0, 150, 0);
        this.bannerOpacity.opacity = 0;
        this.drawBannerBg();
        this.drawBannerAccent();
    }

    private drawBannerAccent() {
        const g = this.bannerG;
        if (!g) return;
        // left / right accent diamonds
        g.fillColor = hex(this.bannerAccent, 255);
        drawDiamond(g, -424, 68, 9, 9);
        g.fill();
        drawDiamond(g, 424, 68, 9, 9);
        g.fill();
        g.fillColor = hex(this.bannerAccent, 150);
        g.rect(-190, 44, 380, 2);
        g.fill();
    }

    private updateBanner(dt: number) {
        if (!this.bannerActive) return;
        this.bannerT += dt;
        const fadeIn = 0.28;
        const fadeOut = 0.5;
        const total = fadeIn + this.bannerHold + fadeOut;
        let a: number;
        if (this.bannerT < fadeIn) a = this.bannerT / fadeIn;
        else if (this.bannerT < fadeIn + this.bannerHold) a = 1;
        else a = Math.max(0, 1 - (this.bannerT - fadeIn - this.bannerHold) / fadeOut);
        this.bannerOpacity.opacity = Math.round(Math.max(0, Math.min(1, a)) * 255);
        const k = Math.min(1, this.bannerT / 0.35);
        this.bannerRoot.setPosition(0, 150 - 18 * (1 - k) * (1 - k), 0);
        const sc = 0.94 + 0.06 * Math.min(1, this.bannerT / 0.3);
        this.bannerCn.node.setScale(sc, sc, 1);
        if (this.bannerT >= total) {
            this.bannerActive = false;
            this.bannerRoot.active = false;
        }
    }

    // ============================================================
    // UI: menu overlay
    // ============================================================
    private buildMenuOverlay() {
        const H = this.halfH;
        const root = uiNode('Menu', this.uiRoot, this.visW, this.visH, 0, 0);
        this.menuRoot = root;

        const dim = addGraphics(root, 'MenuDim', this.visW, this.visH, 0, 0);
        this.drawMenuDim(dim);

        addLabel(root, 'menuTag', 'S E C T O R  0 7   //   O U T P O S T', 0, H - 148, 30, hex(COLORS.ember), { font: 'semi' });

        const titleY = H - 318;
        const ts = addLabel(root, 'titleShadow', '废土夜守', 7, titleY - 9, 178, new Color(110, 38, 8, 220), { font: 'cjk' });
        const tm = addLabel(root, 'title', '废土夜守', 0, titleY, 178, hex('#ffe6c8'), { font: 'cjk' });
        this.menuTitle = tm;

        addLabel(root, 'menuEng', 'N I G H T   W A T C H', 0, H - 438, 54, hex(COLORS.white), { font: 'bold' });

        const lineG = addGraphics(root, 'MenuLine', 600, 40, 0, H - 492);
        lineG.strokeColor = hex(COLORS.ember, 230);
        lineG.lineWidth = 3;
        lineG.moveTo(-300, 0);
        lineG.lineTo(-22, 0);
        lineG.stroke();
        lineG.moveTo(22, 0);
        lineG.lineTo(300, 0);
        lineG.stroke();
        lineG.fillColor = hex(COLORS.emberHot, 255);
        drawDiamond(lineG, 0, 0, 14, 14);
        lineG.fill();

        addLabel(root, 'menuSub', '裂隙已开，怪物正从废土涌来。守住最后一道防线，直到天亮。', 0, H - 542, 34, hex('#d9d3c4'), { font: 'cjk', width: 940 });

        // feature chips
        const chips = ['5 波敌潮', '4 类怪物', '自动炮台'];
        const chipY = 300;
        for (let i = 0; i < chips.length; i++) {
            const cx = (i - 1) * 318;
            const chip = uiNode('Chip' + i, root, 300, 86, cx, chipY);
            const cg = chip.getComponent(UITransform) ? addGraphics(chip, 'g', 300, 86, 0, 0) : null;
            if (cg) {
                drawChamfer(cg, -150, -43, 300, 86, 12, new Color(7, 19, 26, 205), hex('#2f545e', 235), 2);
                cg.fillColor = hex(COLORS.ember, 255);
                drawDiamond(cg, -112, 0, 8, 8);
                cg.fill();
            }
            addLabel(chip, 't', chips[i], 16, 0, 34, hex(COLORS.white), { font: 'cjk' });
        }

        // start button
        const btnY = -H + 560;
        const btn = uiNode('StartBtn', root, 560, 144, 0, btnY);
        this.menuStartBtn = btn;
        const btnSp = addSprite(btn, 'Bg', this.frames.btn_primary, 0, 0, 566, 146);
        btnSp.type = Sprite.Type.SIMPLE;
        addLabel(btn, 'label', '开 始 防 守', 0, 6, 62, hex('#1c0d04'), { font: 'cjk' });
        this.menuStartG = addGraphics(btn, 'g', 600, 1-90, 0, 0);

        this.menuTapLb = addLabel(root, 'menuTap', '点击任意位置开始 · TAP ANYWHERE', 0, -H + 456, 27, hex(COLORS.emberHot), { font: 'cjk', width: 900 });

        addLabel(root, 'credits1', '3D 模型 Quaternius (CC0) · 字体 Rajdhani / 站酷庆科黄油体 (OFL 1.1)', 0, -H + 80, 22, hex(COLORS.dim, 255), { font: 'cjk', width: 1000 });
        addLabel(root, 'credits2', 'Cocos Creator 3.8 · 音效实时合成 · 原型演示', 0, -H + 46, 22, hex(COLORS.dim, 255), { font: 'cjk', width: 1000 });
    }

    private menuTitle: Label | null = null;
    private menuTapLb: Label | null = null;

    private drawMenuDim(g: Graphics) {
        const H = this.halfH;
        const Wd = this.halfW;
        g.clear();
        g.fillColor = new Color(4, 9, 13, 96);
        g.rect(-Wd, -H, this.visW, this.visH);
        g.fill();
        const slices = 7;
        const bh = 520;
        // top gradient (light, keeps the title readable)
        for (let i = 0; i < slices; i++) {
            const a = Math.round(24 + (i / (slices - 1)) * 150);
            g.fillColor = new Color(4, 9, 13, a);
            g.rect(-Wd, H - bh * ((i + 1) / slices), this.visW, bh / slices + 1);
            g.fill();
        }
        // bottom gradient (stronger)
        for (let i = 0; i < slices; i++) {
            const a = Math.round(210 - (i / (slices - 1)) * 190);
            g.fillColor = new Color(4, 9, 13, a);
            g.rect(-Wd, -H + 600 * (i / slices), this.visW, 600 / slices + 1);
            g.fill();
        }
    }

    private updateMenuFx() {
        if (this.state !== 'MENU') return;
        const pulse = 0.5 + 0.5 * Math.sin(this.clock * 3.4);
        if (this.menuStartBtn) {
            const s = 1 + 0.022 * pulse;
            this.menuStartBtn.setScale(s, s, 1);
        }
        if (this.menuStartG) {
            const g = this.menuStartG;
            g.clear();
            g.lineWidth = 4;
            g.strokeColor = hex(COLORS.emberHot, Math.round(70 + 150 * pulse));
            drawChamfer(g, -296 - pulse * 10, -88 - pulse * 8, 592 + pulse * 20, 176 + pulse * 16, 26, new Color(0, 0, 0, 0), hex(COLORS.emberHot, Math.round(70 + 150 * pulse)), 4);
        }
        if (this.menuTapLb) {
            const c = hex(COLORS.emberHot);
            c.a = Math.round(150 + 105 * pulse);
            this.menuTapLb.color = c;
        }
    }

    // ============================================================
    // UI: end overlay
    // ============================================================
    private buildEndOverlay() {
        const H = this.halfH;
        const root = uiNode('End', this.uiRoot, this.visW, this.visH, 0, 0);
        this.endRoot = root;
        this.endOpacity = root.addComponent(UIOpacity);
        this.endOpacity.opacity = 0;
        root.active = false;

        const dim = addGraphics(root, 'EndDim', this.visW, this.visH, 0, 0);
        dim.fillColor = new Color(3, 8, 12, 205);
        dim.rect(-this.halfW, -H, this.visW, this.visH);
        dim.fill();

        const py = 30;
        const panel = addGraphics(root, 'EndPanel', 880, 850, 0, py);
        this.endBodyG = panel;
        drawChamfer(panel, -440, -425, 880, 850, [36, 12, 36, 12], hex('#07131a', 246), hex('#35606b', 240), 2);
        panel.fillColor = hex(COLORS.ember, 240);
        panel.rect(-400, 396, 460, 4);
        panel.fill();
        panel.fillColor = hex('#12303a', 255);
        panel.rect(-360, 292, 720, 2);
        panel.fill();
        panel.rect(-360, -228, 720, 2);
        panel.fill();

        this.endTagLb = addLabel(root, 'endTag', 'M I S S I O N   C O M P L E T E', 0, py + 360, 30, hex(COLORS.acid), { font: 'semi' });
        this.endTitleLb = addLabel(root, 'endTitle', '防线守住了', 0, py + 278, 114, hex('#ffe6c8'), { font: 'cjk' });
        this.endSubLb = addLabel(root, 'endSub', '', 0, py + 200, 30, hex(COLORS.muted), { font: 'cjk', width: 760 });

        // rating badge
        this.endRatingG = addGraphics(root, 'Rating', 220, 220, -292, py + 62);
        this.endRatingLb = addLabel(root, 'RatingTxt', 'A', -292, py + 64, 104, hex('#1c0d04'), { font: 'bold' });

        // stats
        const rows: [string, string][] = [
            ['最终得分', 'endScore'], ['击杀数量', 'endKills'], ['剩余核心', 'endCore'], ['抵御波次', 'endWave'],
        ];
        const rowY = [py + 118, py + 50, py - 18, py - 86];
        const lbCols: Label[] = [];
        for (let i = 0; i < rows.length; i++) {
            addLabel(root, 'lbl' + i, rows[i][0], 34, rowY[i], 30, hex(COLORS.muted), { font: 'cjk', align: 'left', width: 280 });
            const v = addLabel(root, 'val' + i, '0', 410 - 160, rowY[i], 46, hex(COLORS.white), { font: 'bold', align: 'right', width: 320 });
            lbCols.push(v);
        }
        this.endScoreLb = lbCols[0];
        this.endKillsLb = lbCols[1];
        this.endCoreLb = lbCols[2];
        this.endWaveLb = lbCols[3];

        // retry button
        this.endBtnY = py - 296;
        const btn = uiNode('EndBtn', root, 500, 120, 0, this.endBtnY);
        this.endBtnG = addGraphics(btn, 'g', 520, 140, 0, 0);
        this.drawEndButton(1, 1);
        addLabel(btn, 't', '再 次 挑 战', 0, 4, 54, hex('#1c0d04'), { font: 'cjk' });

        addLabel(root, 'endHint', '点击按钮或按 R 重新部署 · 按 M 切换静音', 0, py - 386, 25, hex(COLORS.dim), { font: 'cjk', width: 800 });
    }

    private drawEndButton(scale: number, glow: number) {
        const g = this.endBtnG;
        if (!g) return;
        g.clear();
        const w = 480 * scale;
        const h = 112 * scale;
        drawChamfer(g, -w / 2, -h / 2, w, h, 18, hex(COLORS.ember), hex(COLORS.emberHot, Math.round(180 + 75 * glow)), 3);
        g.fillColor = new Color(255, 235, 200, 70);
        g.rect(-w / 2 + 30, h / 2 - 16, w - 60, 4);
        g.fill();
    }

    // ============================================================
    // input
    // ============================================================
    private manualTargetId = -1;
    private pendingVictory = false;
    private timeScale = 1;
    private endDelay = 0;
    private endShown = false;
    private lastTouchAt = 0;
    private mouseDown = false;

    private bindInput() {
        input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.on(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
        input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
        input.on(Input.EventType.MOUSE_DOWN, this.onMouseDown, this);
        input.on(Input.EventType.MOUSE_MOVE, this.onMouseMove, this);
        input.on(Input.EventType.MOUSE_UP, this.onMouseUp, this);
        input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
    }

    private unbindInput() {
        input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.off(Input.EventType.TOUCH_MOVE, this.onTouchMove, this);
        input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.off(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
        input.off(Input.EventType.MOUSE_DOWN, this.onMouseDown, this);
        input.off(Input.EventType.MOUSE_MOVE, this.onMouseMove, this);
        input.off(Input.EventType.MOUSE_UP, this.onMouseUp, this);
        input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
    }

    private toUi(ev: any): { x: number; y: number } {
        const loc = ev.getUILocation();
        return { x: loc.x - this.visW / 2, y: loc.y - this.visH / 2 };
    }

    private onTouchStart(ev: any) {
        this.lastTouchAt = performance.now();
        const p = this.toUi(ev);
        this.handlePointerDown(p.x, p.y);
    }

    private onTouchMove(ev: any) {
        this.lastTouchAt = performance.now();
        const p = this.toUi(ev);
        this.handlePointerMove(p.x, p.y);
    }

    private onTouchEnd(ev: any) {
        this.lastTouchAt = performance.now();
        this.handlePointerUp();
    }

    private onMouseDown(ev: any) {
        if (performance.now() - this.lastTouchAt < 700) return;
        this.mouseDown = true;
        const p = this.toUi(ev);
        this.handlePointerDown(p.x, p.y);
    }

    private onMouseMove(ev: any) {
        if (!this.mouseDown) return;
        if (performance.now() - this.lastTouchAt < 700) return;
        const p = this.toUi(ev);
        this.handlePointerMove(p.x, p.y);
    }

    private onMouseUp(ev: any) {
        if (performance.now() - this.lastTouchAt < 700) return;
        this.mouseDown = false;
        this.handlePointerUp();
    }

    private onKeyDown(ev: any) {
        const k = ev.keyCode;
        this.audio.unlock();
        if (k === KeyCode.SPACE) {
            if (this.state === 'PLAYING') this.activateOverdrive();
        } else if (k === KeyCode.ENTER || k === KeyCode.KEY_R) {
            if (this.state === 'MENU') this.startRun();
            else if ((this.state === 'VICTORY' || this.state === 'DEFEAT') && this.endShown) this.restartRun();
        } else if (k === KeyCode.KEY_M) {
            this.toggleMute();
        }
    }

    private overdriveHit(x: number, y: number): boolean {
        return Math.hypot(x - this.odBtnX, y - this.odBtnY) <= 90;
    }

    private muteHit(x: number, y: number): boolean {
        return Math.hypot(x - this.muteX, y - this.muteY) <= 48;
    }

    private endBtnHit(x: number, y: number): boolean {
        return Math.abs(x) <= 256 && Math.abs(y - this.endBtnY) <= 66;
    }

    private handlePointerDown(x: number, y: number) {
        this.audio.unlock();
        if (this.state === 'MENU') {
            this.startRun();
        } else if (this.state === 'PLAYING') {
            if (this.muteHit(x, y)) {
                this.toggleMute();
                return;
            }
            if (this.overdriveHit(x, y)) {
                this.activateOverdrive();
                return;
            }
            if (y > this.halfH - 186 || y < -this.halfH + 206) return;
            this.pointerDown = true;
            this.pointerDriven = true;
            this.manualActive = true;
            this.manualX = x;
            this.manualY = y;
            this.updateManualAim(x, y);
        } else if (this.state === 'VICTORY' || this.state === 'DEFEAT') {
            if (this.endShown && this.endBtnHit(x, y)) this.restartRun();
        }
    }

    private handlePointerMove(x: number, y: number) {
        if (this.state === 'PLAYING' && this.manualActive && this.pointerDown) {
            this.manualX = x;
            this.manualY = y;
            this.updateManualAim(x, y);
        }
    }

    private handlePointerUp() {
        this.mouseDown = false;
        this.pointerDown = false;
        this.pointerDriven = false;
        this.manualActive = false;
        this.manualTargetId = -1;
    }

    private toggleMute() {
        this.audio.setMuted(!this.audio.isMuted);
        if (!this.audio.isMuted) this.audio.click();
        this.drawMuteButton();
    }

    private updateManualAim(x: number, y: number) {
        const w = this.rayToGround(x, y);
        const tx = Math.max(-8.2, Math.min(8.2, w.x));
        const tz = Math.max(SPAWN_Z - 1.5, Math.min(4.6, w.z));
        this.aimPointX = tx;
        this.aimPointZ = tz;
        let best: Enemy | null = null;
        let bestScore = Infinity;
        for (const e of this.enemies) {
            if (e.state === 'dying') continue;
            // 1) 屏幕空间拾取：点中怪物身体（含少量容差）即可锁定
            const cy = e.def.baseY + e.def.height * 0.5;
            const pc = this.project(e.x, cy, e.z);
            let score = Infinity;
            if (pc.vis) {
                const pTop = this.project(e.x, e.def.baseY + e.def.height, e.z);
                const pBot = this.project(e.x, e.def.baseY, e.z);
                const halfH = Math.max(8, Math.abs(pTop.y - pBot.y) * 0.5);
                const radius = Math.min(this.halfW * 0.34, Math.max(58, halfH * 1.08 + 22));
                const dpx = Math.hypot(x - pc.x, y - pc.y);
                if (dpx < radius) score = dpx / radius;
            }
            // 2) 地面投影回退：射线落点贴近怪物脚底也视为命中
            const dg = Math.hypot(e.x - tx, e.z - tz);
            const groundLimit = 2.8 + (e.def.boss ? 1.2 : 0);
            if (dg < groundLimit) {
                const gs = 1.15 + (dg / groundLimit) * 0.6;
                if (gs < score) score = gs;
            }
            if (score < bestScore) {
                bestScore = score;
                best = e;
            }
        }
        this.manualTargetId = best ? best.id : -1;
        this.manualActive = true;
    }

    // ============================================================
    // state transitions
    // ============================================================
    private enterMenu() {
        this.state = 'MENU';
        this.clearRunEntities();
        this.hudRoot.active = false;
        this.menuRoot.active = true;
        this.endRoot.active = false;
        this.endOpacity.opacity = 0;
        this.endShown = false;
        this.bannerActive = false;
        this.bannerRoot.active = false;
        this.curYaw = 24;
        this.aimYaw = 24;
        this.curPitch = -7;
        this.aimPitch = -7;
        this.applyTurretPose();
        this.buildMenuActors();
        this.setDom('data-game-state', 'MENU');
        this.setDom('data-game-wave', '0');
        this.setDom('data-game-score', '0');
    }

    private startRun() {
        this.clearRunEntities();
        this.clearMenuActors();
        if (this.menuRoot) this.menuRoot.active = false;
        if (this.endRoot) this.endRoot.active = false;
        if (this.endRoot) this.endOpacity.opacity = 0;
        if (this.hudRoot) this.hudRoot.active = true;
        if (this.bannerRoot) this.bannerRoot.active = false;
        this.bannerActive = false;
        if (this.bossRoot) this.bossRoot.active = false;

        this.state = 'PLAYING';
        this.runTime = 0;
        this.hintT = 0;
        this.score = 0;
        this.kills = 0;
        this.coreHp = TURRET.maxCoreHp;
        this.charge = TURRET.startCoreCharge;
        this.overActive = false;
        this.overT = 0;
        this.pendingResultT = -1;
        this.pendingVictory = false;
        this.waveGapT = 0;
        this.waveRunning = false;
        this.fireT = 0;
        this.recoil = 0;
        this.shake = 0;
        this.coreFlash = 0;
        this.overFlash = 0;
        this.manualActive = false;
        this.manualTargetId = -1;
        this.pointerDown = false;
        this.targetId = -1;
        this.targetEnemy = null;
        this.aimYaw = 180;
        this.aimPitch = 6;
        this.endShown = false;
        this.audio.click();
        this.setDom('data-game-state', 'PLAYING');
        this.setDom('data-game-score', '0');
        this.setDom('data-game-core', '100');
        this.beginWave(0);
        this.updateHud();
    }

    private restartRun() {
        this.audio.click();
        this.startRun();
    }

    private clearRunEntities() {
        for (const e of this.enemies) {
            if (e.node && e.node.isValid) e.node.destroy();
            if (e.shadow && e.shadow.isValid) e.shadow.destroy();
        }
        this.enemies = [];
        this.bullets = [];
        this.sparks = [];
        this.rings = [];
        for (const f of this.floaters) {
            f.active = false;
            f.life = 0;
            f.node.active = false;
        }
        this.targetEnemy = null;
        this.targetId = -1;
        this.manualTargetId = -1;
        this.manualActive = false;
        this.pointerDown = false;
    }

    private beginWave(idx: number) {
        if (idx >= WAVES.length) return;
        this.waveIndex = idx;
        this.schedule = buildWaveSchedule(idx, () => Math.random());
        this.spawnCursor = 0;
        this.waveT = -0.45;
        this.waveRunning = true;
        this.waveGapT = 0;
        const w = WAVES[idx];
        const bossWave = w.groups.some((g) => g.kind === 'dragon');
        if (bossWave) {
            this.showBanner('W A R N I N G', '腐化巨龙', w.subtitle, '#ff5040', 2.0);
            this.audio.portal();
            this.audio.waveStart();
        } else {
            this.showBanner('W A V E  0' + (idx + 1) + '  /  0' + WAVES.length, w.title, w.subtitle, COLORS.ember, 1.45);
            this.audio.waveStart();
        }
        this.setDom('data-game-wave', String(idx + 1));
    }

    private finishRun(victory: boolean) {
        if (this.state !== 'PLAYING') return;
        this.state = victory ? 'VICTORY' : 'DEFEAT';
        if (victory) {
            this.score += 1000 + Math.round(this.coreHp * 10);
            for (let i = 0; i < 4; i++) {
                this.spawnRingWorld(-4 + i * 2.7, 1.2, 0 + i * -3, 0.4, 5.5, 0.8 + i * 0.12, i % 2 === 0 ? hex(COLORS.emberHot) : hex(COLORS.acid), 0.6, 6);
            }
            this.shake = Math.max(this.shake, 0.2);
        }
        const ratio = this.coreHp / TURRET.maxCoreHp;
        const rating = victory
            ? (ratio >= 0.9 ? 'S' : ratio >= 0.65 ? 'A' : ratio >= 0.35 ? 'B' : 'C')
            : (this.waveIndex >= 4 ? 'C' : this.waveIndex >= 2 ? 'D' : 'E');
        this.finalStats = {
            score: this.score, kills: this.kills, core: this.coreHp,
            wave: Math.min(WAVES.length, this.waveIndex + 1), victory, rating, time: this.runTime,
        };
        this.manualActive = false;
        this.pointerDown = false;
        this.manualTargetId = -1;
        this.bullets = [];
        this.pendingResultT = -1;
        if (victory) this.audio.victory();
        else this.audio.defeat();
        this.endDelay = 0.85;
        this.endShown = false;
        this.setDom('data-game-state', this.state);
        this.setDom('data-game-score', String(this.score));
        this.setDom('data-game-core', String(Math.round(this.coreHp)));
    }

    private showEnd() {
        this.endShown = true;
        const v = this.finalStats.victory;
        this.endRoot.active = true;
        this.endOpacity.opacity = 0;
        this.endTagLb.string = v ? 'M I S S I O N   C O M P L E T E' : 'M I S S I O N   F A I L E D';
        this.endTagLb.color = v ? hex(COLORS.acid) : hex(COLORS.danger);
        this.endTitleLb.string = v ? '防线守住了' : '防线失守';
        this.endTitleLb.color = v ? hex('#ffe6c8') : hex('#ffd0c6');
        this.endSubLb.string = v ? '腐化巨龙已被击落，裂隙暂时闭合，天亮之前防线仍在。' : '炮台核心被摧毁，废土吞没了最后一道防线。';
        this.endScoreLb.string = this.fmtNum(this.finalStats.score);
        this.endKillsLb.string = String(this.finalStats.kills);
        this.endCoreLb.string = Math.round(this.finalStats.core) + '%';
        this.endWaveLb.string = this.finalStats.wave + ' / ' + WAVES.length;
        this.endRatingLb.string = this.finalStats.rating;
        this.endRatingLb.color = hex('#1a0c04');
        const g = this.endRatingG;
        g.clear();
        const accent = v ? hex(COLORS.emberHot) : hex(COLORS.danger);
        g.fillColor = accent;
        drawHexagon(g, 0, 0, 92, Math.PI / 6);
        g.fill();
        g.strokeColor = hex('#fff0dc', 230);
        g.lineWidth = 4;
        drawHexagon(g, 0, 0, 92, Math.PI / 6);
        g.stroke();
        g.strokeColor = hex('#7a2c08', 160);
        g.lineWidth = 3;
        drawHexagon(g, 0, 0, 74, Math.PI / 6);
        g.stroke();
        this.drawEndButton(1, 1);
    }

    // ============================================================
    // waves & spawning
    // ============================================================
    private aliveEnemies(): number {
        let n = 0;
        for (const e of this.enemies) if (e.state !== 'dying') n++;
        return n;
    }

    private remainingEnemies(): number {
        let n = 0;
        for (const e of this.enemies) if (e.state !== 'dying') n++;
        if (this.waveRunning) n += Math.max(0, this.schedule.length - this.spawnCursor);
        return n;
    }

    private findBoss(): Enemy | null {
        for (const e of this.enemies) {
            if (e.def.boss && e.state !== 'dying') return e;
        }
        return null;
    }

    private spawnEnemy(kind: EnemyKind, lane: number) {
        const def = ENEMY_DEFS[kind];
        const laneIdx = Math.max(0, Math.min(LANES.length - 1, lane + 1));
        const laneX = LANES[laneIdx];
        const x = def.boss ? 0 : laneX + (Math.random() - 0.5) * 1.25;
        const z = SPAWN_Z - 0.5 + Math.random() * 0.6;
        const stopZ = def.boss ? DEFENSE_Z - 3.2 : DEFENSE_Z - 0.2 - Math.random() * 0.85;
        const y = def.baseY;
        const node = this.addModel(def.model, this.enemyRoot, x, y, z, def.scale * 0.55, def.modelYaw);
        const mats = this.applyModelPalette(node, kind);
        const anim = this.findAnim(node);
        const runSpeed = Math.max(0.8, Math.min(1.7, def.speed / 2.8));
        this.playAnim(anim, def.runClip, true, runSpeed + Math.random() * 0.1);

        let shadow: Node | null = null;
        if (def.boss) {
            shadow = this.quad(this.enemyRoot, 'BossShadow', this.mat.shadow, x, 0.027, z, 5.4, 5.4, -90, 0, 0);
        } else {
            shadow = this.quad(this.enemyRoot, 'EnemyShadow', this.mat.shadow, x, 0.026, z, def.radius * 3.1, def.radius * 3.1, -90, 0, 0);
        }

        const e: Enemy = {
            id: this.nextId++, def, node, anim, shadow, mats,
            hp: def.hp, maxHp: def.hp, lane: laneIdx, x, y, z, stopZ,
            state: 'walk', attackT: 0, swinging: false, swingT: 0, swingHit: false,
            flashT: 0, flashing: false, dyingT: 0, dead: false, bob: Math.random() * 6.28,
            speed: def.speed, spawnT: 0,
        };
        this.enemies.push(e);

        const col = hex(def.barColor);
        this.spawnRingWorld(laneX, 0.08, SPAWN_Z - 0.4, 0.3, def.boss ? 4.5 : 2.4, def.boss ? 0.7 : 0.5, col, 0.42, def.boss ? 6 : 3.5);
        if (def.boss) {
            this.shake = Math.max(this.shake, 0.34);
            this.audio.portal();
            this.spawnFloater('腐化巨龙 降临', 0, 190, '#ff6a5a', 54, 'cjk', 1.8);
        }
    }

    // ============================================================
    // combat
    // ============================================================
    private setEnemyFlash(e: Enemy, on: boolean) {
        e.flashing = on;
        const k = e.def.boss ? 0.26 : 0.44;
        for (const m of e.mats) {
            if (on) {
                this.setMatColor(m.mat, 'albedo', new Color(
                    Math.round(m.base.r + (255 - m.base.r) * k),
                    Math.round(m.base.g + (244 - m.base.g) * k),
                    Math.round(m.base.b + (216 - m.base.b) * k), 255,
                ));
            } else {
                this.setMatColor(m.mat, 'albedo', m.base);
            }
        }
    }

    private damageEnemy(e: Enemy, dmg: number, hx: number, hy: number, hz: number, over: boolean) {
        if (e.state === 'dying') return;
        e.hp -= dmg;
        if (!e.flashing) {
            e.flashing = true;
            e.flashT = e.def.boss ? 0.045 : 0.055;
            this.setEnemyFlash(e, true);
        }
        if (!this.overActive) this.charge = Math.min(100, this.charge + 0.3);
        this.audio.hit();
        const p = this.project(hx, hy, hz);
        if (p.vis) {
            const col = over ? hex('#d8ffb0') : hex('#fff0cc');
            this.spawnSparksAt(p.x, p.y, 3, [col, hex('#ffb15c')], 250 + Math.random() * 120, 0.2, 2.6);
            this.spawnSpark(p.x, p.y, (Math.random() - 0.5) * 160, 60 + Math.random() * 90, -520, 0.22, 2.2, hex('#ffd9a0'), 0);
        }
        if (e.hp <= 0) {
            this.startDeath(e);
        }
    }

    private startDeath(e: Enemy) {
        if (e.state === 'dying') return;
        e.state = 'dying';
        e.dyingT = 0;
        e.hp = 0;
        this.kills++;
        this.score += e.def.score;
        this.audio.kill(!!e.def.boss);
        if (!this.overActive) {
            this.charge = Math.min(100, this.charge + e.def.charge);
        }
        e.flashT = 0;
        if (e.flashing) this.setEnemyFlash(e, false);
        e.node.setScale(e.def.scale, e.def.scale, e.def.scale);
        if (e.def.deathClip) {
            if (!this.playAnim(e.anim, e.def.deathClip, false, 1.0)) {
                this.playAnim(e.anim, e.def.attackClip, false, 0.8);
            }
        } else {
            this.playAnim(e.anim, e.def.attackClip, false, 0.8);
        }
        this.addKillFx(e);
        if (this.targetEnemy === e) {
            this.targetEnemy = null;
            this.targetId = -1;
        }
        if (this.manualTargetId === e.id) this.manualTargetId = -1;
    }

    private enemyStrike(e: Enemy) {
        if (this.state !== 'PLAYING') return;
        const dmg = e.def.damage;
        this.coreHp = Math.max(0, this.coreHp - dmg);
        this.coreFlash = Math.min(1, this.coreFlash + 0.55 + dmg * 0.015);
        this.shake = Math.min(0.5, this.shake + (e.def.boss ? 0.34 : 0.1 + dmg * 0.006));
        this.audio.coreHit();
        const hitX = Math.max(-6.2, Math.min(6.2, e.x));
        const p = this.project(hitX, 1.15, 5.65);
        if (p.vis) {
            this.spawnSparksAt(p.x, p.y, e.def.boss ? 16 : 7, [hex('#ff5a48'), hex('#ffb15c'), hex('#ffe6c0')], 330, 0.42, 3.2);
            this.spawnRingAt(p.x, p.y, 10, e.def.boss ? 120 : 66, 0.36, hex('#ff6a55'), 1, 4);
            this.spawnFloater('-' + dmg, p.x, p.y + 40, '#ff6a5c', e.def.boss ? 52 : 38, 'bold', 0.95);
        }
        this.spawnRingWorld(hitX, 0.06, 5.9, 0.3, 2.2, 0.4, hex('#ff5a48'), 0.42, 3.5);
        if (this.coreHp <= 0) {
            this.finishRun(false);
        }
    }

    private updateTargeting() {
        if (this.manualActive) {
            this.manualAim = true;
            // 按住期间逐帧重算落点：怪物走动或被击杀后，指针下方的新目标能立刻接管锁定
            if (this.pointerDown && this.pointerDriven) this.updateManualAim(this.manualX, this.manualY);
            let m: Enemy | null = null;
            if (this.manualTargetId >= 0) {
                for (const e of this.enemies) {
                    if (e.id === this.manualTargetId && e.state !== 'dying') { m = e; break; }
                }
            }
            this.targetEnemy = m;
            this.targetId = m ? m.id : -1;
            this.manualTargetId = m ? m.id : -1;
        } else {
            this.manualAim = false;
            let best: Enemy | null = null;
            let bestScore = -1e9;
            for (const e of this.enemies) {
                if (e.state === 'dying') continue;
                let s = e.z;
                if (e.state === 'attack') s += 100;
                if (e.def.boss) s += 5;
                s += (1 - e.hp / e.maxHp) * 2.6;
                if (e.z < SPAWN_Z + 1.6) s -= 9;
                if (e.id === this.targetId) s += 2.0;
                if (s > bestScore) { bestScore = s; best = e; }
            }
            this.targetEnemy = best;
            this.targetId = best ? best.id : -1;
        }
    }

    private currentAimPoint(): { x: number; y: number; z: number } | null {
        const e = this.targetEnemy;
        if (e && e.state !== 'dying') {
            const lead = e.state === 'walk' ? 0.13 : 0;
            const bobY = e.def.boss ? Math.sin(this.clock * 2.1 + e.id * 1.7) * 0.14 : 0;
            return { x: e.x, y: e.def.baseY + e.def.height * 0.52 + bobY, z: e.z + e.speed * lead };
        }
        if (this.manualActive && this.pointerDown) {
            return { x: this.aimPointX, y: 0.55, z: this.aimPointZ };
        }
        return null;
    }

    private wrapDeg(a: number): number {
        while (a > 180) a -= 360;
        while (a < -180) a += 360;
        return a;
    }

    private getEyeY(): number {
        return TURRET_BASE_Y + TURRET.gunHeight * TURRET.modelScale;
    }

    private getMuzzlePos(): { x: number; y: number; z: number } {
        const yaw = (this.curYaw * Math.PI) / 180;
        const pitch = ((this.curPitch - this.recoil) * Math.PI) / 180;
        const ly = TURRET.muzzleY;
        const lz = TURRET.muzzleZ;
        const py = ly * Math.cos(pitch) - lz * Math.sin(pitch);
        const pz = ly * Math.sin(pitch) + lz * Math.cos(pitch);
        const s = TURRET.modelScale;
        return {
            x: pz * Math.sin(yaw) * s,
            y: TURRET_BASE_Y + (py + TURRET.gunHeight) * s,
            z: TURRET_Z + pz * Math.cos(yaw) * s,
        };
    }

    private fireBullet() {
        const yaw = (this.curYaw * Math.PI) / 180;
        const pitch = ((this.curPitch - this.recoil) * Math.PI) / 180;
        const cp = Math.cos(pitch);
        const dx = cp * Math.sin(yaw);
        const dy = -Math.sin(pitch);
        const dz = cp * Math.cos(yaw);
        const mz = this.getMuzzlePos();
        const speed = TURRET.bulletSpeed;
        const dmg = TURRET.baseDamage * (this.overActive ? TURRET.overdriveDamageMul : 1);
        this.bullets.push({
            x: mz.x, y: mz.y, z: mz.z,
            vx: dx * speed, vy: dy * speed, vz: dz * speed,
            dmg, life: 1.5, over: this.overActive, trailT: 0,
        });
        this.muzzleFlashT = 0.06;
        this.recoil = Math.min(0.09, this.recoil + 0.045);
        this.audio.shot(this.overActive);
    }

    private updateTurret(d: number) {
        this.updateTargeting();
        const eyeY = this.getEyeY();
        const aim = this.currentAimPoint();
        let wantYaw: number;
        let wantPitch: number;
        if (aim) {
            const dx = aim.x;
            const dy = aim.y - eyeY;
            const dz = aim.z - TURRET_Z;
            const h = Math.max(0.001, Math.hypot(dx, dz));
            wantYaw = (Math.atan2(dx, dz) * 180) / Math.PI;
            wantPitch = (Math.atan2(-dy, h) * 180) / Math.PI;
        } else {
            wantYaw = 180 + Math.sin(this.clock * 0.85) * 34;
            wantPitch = 4;
        }
        wantPitch = Math.max(-58, Math.min(20, wantPitch));

        const ky = 1 - Math.exp(-d * 15);
        const kp = 1 - Math.exp(-d * 12);
        this.curYaw += this.wrapDeg(wantYaw - this.curYaw) * ky;
        this.curPitch += (wantPitch - this.curPitch) * kp;
        this.aimYaw = wantYaw;
        this.aimPitch = wantPitch;
        this.recoil *= Math.exp(-d * 20);
        if (this.recoil < 0.0004) this.recoil = 0;
        this.applyTurretPose();

        const yawErr = Math.abs(this.wrapDeg(wantYaw - this.curYaw));
        const pitchErr = Math.abs(wantPitch - this.curPitch);
        const interval = this.overActive ? TURRET.overdriveFireInterval : TURRET.fireInterval;
        this.fireT -= d;
        if (aim && yawErr < 0.42 && pitchErr < 0.65) {
            if (this.fireT <= 0) {
                this.fireBullet();
                this.fireT = interval;
            }
        } else if (!aim) {
            this.fireT = Math.min(this.fireT, 0);
        }
    }

    private updateBullets(d: number) {
        for (let i = this.bullets.length - 1; i >= 0; i--) {
            const b = this.bullets[i];
            b.life -= d;
            const nx = b.x + b.vx * d;
            const ny = b.y + b.vy * d;
            const nz = b.z + b.vz * d;
            const dx = nx - b.x, dy = ny - b.y, dz = nz - b.z;
            const a = dx * dx + dy * dy + dz * dz;
            let hitEnemy: Enemy | null = null;
            let hitT = 2;
            let hx = nx, hy = ny, hz = nz;
            if (a > 1e-8) {
                for (const e of this.enemies) {
                    if (e.state === 'dying') continue;
                    const cy = e.def.baseY + e.def.height * 0.5 + (e.def.boss ? Math.sin(this.clock * 2.1 + e.id * 1.7) * 0.14 : 0);
                    const fx = b.x - e.x, fy = b.y - cy, fz = b.z - e.z;
                    const r = e.def.radius * 1.12 + 0.22;
                    const bq = 2 * (fx * dx + fy * dy + fz * dz);
                    const cq = fx * fx + fy * fy + fz * fz - r * r;
                    const disc = bq * bq - 4 * a * cq;
                    if (disc < 0) continue;
                    const sq = Math.sqrt(disc);
                    let t = (-bq - sq) / (2 * a);
                    if (t < 0) t = 0;
                    if (t <= 1.02 && t < hitT) {
                        hitT = t;
                        hitEnemy = e;
                        const tt = Math.min(1, t);
                        hx = b.x + dx * tt;
                        hy = b.y + dy * tt;
                        hz = b.z + dz * tt;
                    }
                }
            }
            if (hitEnemy) {
                this.damageEnemy(hitEnemy, b.dmg, hx, hy, hz, b.over);
                this.bullets.splice(i, 1);
                continue;
            }
            b.x = nx; b.y = ny; b.z = nz;
            if (b.life <= 0 || nz > 9.5 || nz < -40 || ny < -1 || ny > 16 || Math.abs(nx) > 16) {
                this.bullets.splice(i, 1);
            }
        }
    }

    private activateOverdrive(): boolean {
        if (this.state !== 'PLAYING') return false;
        if (this.overActive || this.charge < 99.5) return false;
        this.overActive = true;
        this.overT = TURRET.overdriveDuration;
        this.charge = 100;
        this.overFlash = 1;
        this.shake = Math.max(this.shake, 0.22);
        this.audio.overdrive();
        this.spawnRingWorld(0, 2.2, TURRET_Z, 0.6, 6.0, 0.65, hex(COLORS.acid), 0.5, 6);
        this.spawnRingWorld(0, 0.1, TURRET_Z, 1.5, 8.0, 0.55, hex(COLORS.emberHot), 0.42, 5);
        const p = this.project(0, 4.4, TURRET_Z);
        if (p.vis) this.spawnFloater('超 载 启 动', p.x, p.y, COLORS.acid, 64, 'cjk', 1.3);
        this.updateHud();
        return true;
    }

    // ============================================================
    // projection helpers
    // ============================================================
    private project(wx: number, wy: number, wz: number): { x: number; y: number; vis: boolean; depth: number } {
        const vx = wx - this.camEye.x;
        const vy = wy - this.camEye.y;
        const vz = wz - this.camEye.z;
        const depth = vx * this.camF.x + vy * this.camF.y + vz * this.camF.z;
        if (depth < 0.25) return { x: 0, y: 0, vis: false, depth };
        const cx = vx * this.camR.x + vy * this.camR.y + vz * this.camR.z;
        const cy = vx * this.camU.x + vy * this.camU.y + vz * this.camU.z;
        return { x: (cx / depth / this.tanH) * this.halfW, y: (cy / depth / this.tanV) * this.halfH, vis: true, depth };
    }

    private rayToGround(ux: number, uy: number): { x: number; z: number } {
        const nx = (ux / this.halfW) * this.tanH;
        const ny = (uy / this.halfH) * this.tanV;
        const dx = this.camF.x + this.camR.x * nx + this.camU.x * ny;
        const dy = this.camF.y + this.camR.y * nx + this.camU.y * ny;
        const dz = this.camF.z + this.camR.z * nx + this.camU.z * ny;
        if (Math.abs(dy) < 1e-5) return { x: 0, z: 0 };
        const t = -this.camEye.y / dy;
        return { x: this.camEye.x + dx * t, z: this.camEye.z + dz * t };
    }

    // ============================================================
    // main loop
    // ============================================================
    update(dt: number) {
        const d = Math.min(0.05, Math.max(0.001, dt || 0.016)) * this.timeScale;
        this.clock += d;
        this.flushAnimQueue();
        this.updatePortalFx(d);
        if (this.state === 'MENU') {
            this.updateMenu(d);
        } else if (this.state === 'PLAYING') {
            this.updatePlayingLogic(d);
            this.updateEnemies(d);
            this.updateBullets(d);
        } else if (this.state === 'VICTORY' || this.state === 'DEFEAT') {
            this.updateEndOverlay(d);
            this.updateEnemies(d);
        }
        this.updateBanner(d);
        this.updateTimers(d);
        this.drawFx(d);
    }

    private updateMenu(d: number) {
        for (const a of this.menuActors) {
            const t = this.clock * a.speed + a.phase;
            const bx = a.baseX + Math.sin(t * 0.45) * a.amp * 0.7;
            const by = a.baseY + Math.max(0, Math.sin(t * 1.1)) * a.amp;
            a.node.setPosition(bx, by, a.baseZ);
            if (a.baseY > 0) a.node.setRotationFromEuler(0, -12 + Math.sin(t * 0.4) * 18, Math.sin(t * 0.7) * 7);
            if (a.shadow) a.shadow.setPosition(bx, 0.028, a.baseZ);
        }
        this.aimYaw = 24 + Math.sin(this.clock * 0.5) * 22;
        this.aimPitch = -7 + Math.sin(this.clock * 0.8) * 3;
        const k = 1 - Math.exp(-d * 3);
        this.curYaw += (this.aimYaw - this.curYaw) * k;
        this.curPitch += (this.aimPitch - this.curPitch) * k;
        this.applyTurretPose();
        this.updateMenuFx();
    }

    private updatePlayingLogic(d: number) {
        this.runTime += d;
        this.hintT += d;

        if (this.pendingResultT > 0) {
            this.pendingResultT -= d;
            if (this.pendingResultT <= 0) {
                this.finishRun(this.pendingVictory);
                this.updateHud();
                return;
            }
        }

        if (this.waveRunning) {
            this.waveT += d;
            while (this.spawnCursor < this.schedule.length && this.schedule[this.spawnCursor].t <= this.waveT) {
                const ev = this.schedule[this.spawnCursor++];
                this.spawnEnemy(ev.kind, ev.lane);
            }
        } else if (this.waveGapT > 0) {
            this.waveGapT -= d;
            if (this.waveGapT <= 0) {
                if (this.waveIndex + 1 < WAVES.length) this.beginWave(this.waveIndex + 1);
            }
        }

        if (this.waveRunning && this.spawnCursor >= this.schedule.length && this.aliveEnemies() === 0) {
            this.waveRunning = false;
            const bonus = 200 + this.waveIndex * 150;
            this.score += bonus;
            this.spawnFloater('波次肃清  +' + bonus, 0, 40, COLORS.emberHot, 56, 'cjk', 1.5);
            this.audio.click();
            if (this.waveIndex >= WAVES.length - 1) {
                this.pendingResultT = 1.25;
                this.pendingVictory = true;
            } else {
                this.waveGapT = 2.1;
                this.spawnFloater('下一波即将来袭…', 0, -36, COLORS.muted, 34, 'cjk', 1.6);
            }
        }

        if (this.overActive) {
            this.overT -= d;
            this.charge = Math.max(0, Math.min(100, (this.overT / TURRET.overdriveDuration) * 100));
            if (this.overT <= 0) {
                this.overActive = false;
                this.overT = 0;
                this.charge = 0;
                this.overFlash = Math.max(this.overFlash, 0.5);
            }
        }

        this.updateTurret(d);
        this.updateHud();
    }

    private updateEndOverlay(d: number) {
        if (this.endDelay > 0) {
            this.endDelay -= d;
            if (this.endDelay <= 0 && !this.endShown) this.showEnd();
        }
        if (this.endShown && this.endRoot.active) {
            this.endOpacity.opacity = Math.min(255, this.endOpacity.opacity + d * 880);
            this.drawEndButton(1, 0.5 + 0.5 * Math.sin(this.clock * 5));
        }
    }

    private updateEnemies(d: number) {
        const playing = this.state === 'PLAYING';
        for (let i = this.enemies.length - 1; i >= 0; i--) {
            const e = this.enemies[i];
            const def = e.def;

            if (e.state === 'dying') {
                e.dyingT += d;
                if (e.flashT > 0) {
                    e.flashT -= d;
                    if (e.flashT <= 0 && e.flashing) this.setEnemyFlash(e, false);
                }
                const k = Math.min(1, e.dyingT / Math.max(0.2, def.deathTime));
                if (def.boss) {
                    e.node.setPosition(e.x, e.y + Math.sin(this.clock * 2.1 + e.id * 1.7) * 0.1 - k * 1.35, e.z);
                    if (k > 0.55) {
                        const f = Math.max(0.03, 1 - (k - 0.55) / 0.45);
                        const s = def.scale * f;
                        e.node.setScale(s, s, s);
                    }
                } else if (k > 0.3) {
                    const f = Math.max(0.03, 1 - (k - 0.3) / 0.7);
                    const s = def.scale * f;
                    e.node.setScale(s, s, s);
                    e.node.setPosition(e.x, e.y - (1 - f) * 0.4, e.z);
                }
                if (e.shadow) e.shadow.setPosition(e.x, 0.026, e.z);
                if (e.dyingT >= def.deathTime) this.removeEnemyAt(i);
                continue;
            }

            let px = e.x;
            let py = e.y;
            const pz = e.z;
            if (def.boss) {
                px = e.x + Math.sin(this.clock * 0.9 + e.id) * 0.35;
                py = e.y + Math.sin(this.clock * 2.1 + e.id * 1.7) * 0.14;
            }

            if (playing) {
                if (e.state === 'walk') {
                    e.z += e.speed * d;
                    if (e.z >= e.stopZ) {
                        e.z = e.stopZ;
                        e.state = 'attack';
                        e.attackT = 0.34;
                        e.swinging = false;
                    }
                } else if (e.state === 'attack') {
                    if (e.swinging) {
                        e.swingT -= d;
                        if (!e.swingHit && e.swingT <= 0.17) {
                            e.swingHit = true;
                            this.enemyStrike(e);
                            if (this.state !== 'PLAYING') {
                                // defeat triggered; freeze remaining AI this frame
                                e.swinging = false;
                            }
                        }
                        if (e.swinging && e.swingT <= 0) {
                            e.swinging = false;
                            e.attackT = Math.max(0.12, def.attackInterval - 0.46);
                        }
                    } else {
                        e.attackT -= d;
                        if (e.attackT <= 0) {
                            e.swinging = true;
                            e.swingHit = false;
                            e.swingT = 0.46;
                            this.playAnim(e.anim, def.attackClip, false, 1.15);
                        }
                    }
                }
            }

            e.node.setPosition(px, py, e.z);

            if (e.spawnT < 0.45) {
                e.spawnT += d;
                const k = Math.min(1, e.spawnT / 0.45);
                const s = def.scale * (0.55 + 0.45 * (1 - (1 - k) * (1 - k)));
                e.node.setScale(s, s, s);
            }
            if (e.flashT > 0) {
                e.flashT -= d;
                if (e.flashT <= 0 && e.flashing) this.setEnemyFlash(e, false);
            }
            if (e.shadow) e.shadow.setPosition(px, 0.026, e.z);
        }
    }

    private removeEnemyAt(index: number) {
        const e = this.enemies[index];
        if (e.node && e.node.isValid) e.node.destroy();
        if (e.shadow && e.shadow.isValid) e.shadow.destroy();
        this.enemies.splice(index, 1);
        if (this.targetEnemy === e) {
            this.targetEnemy = null;
            this.targetId = -1;
        }
        if (this.manualTargetId === e.id) this.manualTargetId = -1;
    }

    // ============================================================
    // fx spawners
    // ============================================================
    private spawnSpark(x: number, y: number, vx: number, vy: number, grav: number, life: number, size: number, color: Color, kind: number) {
        if (this.sparks.length > 340) this.sparks.splice(0, 30);
        this.sparks.push({
            x, y, vx, vy, g: grav, life, max: life, size,
            color: new Color(color.r, color.g, color.b, 255), kind,
        });
    }

    private spawnSparksAt(x: number, y: number, n: number, colors: Color[], speed: number, life: number, size: number) {
        if (n <= 0) return;
        for (let i = 0; i < n; i++) {
            const ang = Math.random() * Math.PI * 2;
            const sp = speed * (0.3 + Math.random() * 0.8);
            const col = colors.length ? colors[(Math.random() * colors.length) | 0] : new Color(255, 200, 140, 255);
            this.spawnSpark(x, y, Math.cos(ang) * sp, Math.sin(ang) * sp + 30, -560, life * (0.55 + Math.random() * 0.65), size * (0.55 + Math.random() * 0.75), col, 0);
        }
    }

    private spawnRingAt(x: number, y: number, r0: number, r1: number, life: number, color: Color, flat = 1, width = 4) {
        if (this.rings.length > 48) this.rings.shift();
        this.rings.push({
            x, y, r0, r1, life, max: life, flat, width,
            color: new Color(color.r, color.g, color.b, 255),
        });
    }

    private spawnRingWorld(wx: number, wy: number, wz: number, r0m: number, r1m: number, life: number, color: Color, flat = 1, width = 4) {
        const p = this.project(wx, wy, wz);
        if (!p.vis) return;
        const q = this.project(wx + 1, wy, wz);
        const ppm = Math.abs(q.x - p.x);
        if (ppm < 0.001) return;
        this.spawnRingAt(p.x, p.y, r0m * ppm, r1m * ppm, life, color, flat, width);
    }

    private spawnFloater(text: string, x: number, y: number, colorCode: string, size: number, font: 'bold' | 'cjk' = 'bold', life = 1.0) {
        let f: Floater | null = null;
        for (const fl of this.floaters) {
            if (!fl.active) { f = fl; break; }
        }
        if (!f) {
            let low = 1e9;
            for (const fl of this.floaters) {
                if (fl.life < low) { low = fl.life; f = fl; }
            }
        }
        if (!f) return;
        const lb = f.label;
        if (font === 'cjk') {
            lb.useSystemFont = false;
            lb.font = UI_FONTS.cjk;
        } else {
            lb.useSystemFont = false;
            lb.font = UI_FONTS.bold;
        }
        lb.fontSize = size;
        lb.lineHeight = Math.round(size * 1.14);
        const c = hex(colorCode);
        f.base = new Color(c.r, c.g, c.b, 255);
        lb.color = new Color(c.r, c.g, c.b, 255);
        lb.string = text;
        f.active = true;
        f.x = x;
        f.y = y;
        f.vy = 64 + size * 0.45;
        f.life = life;
        f.max = life;
        f.size = size;
        f.node.active = true;
        f.node.setPosition(x, y, 0);
        f.node.setScale(1, 1, 1);
    }

    private addKillFx(e: Enemy) {
        const boss = !!e.def.boss;
        const col = hex(e.def.barColor);
        const p = this.project(e.x, e.def.baseY + e.def.height * 0.5, e.z);
        if (!p.vis) return;
        const cols = [col, hex('#ffd9a0'), hex(COLORS.emberHot)];
        if (boss) {
            this.spawnSparksAt(p.x, p.y, 64, cols, 760, 0.95, 4.4);
            for (let i = 0; i < 24; i++) {
                const a = Math.random() * Math.PI * 2;
                const sp = 120 + Math.random() * 440;
                this.spawnSpark(p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp - 60, 260, 1.0 + Math.random() * 0.5, 6 + Math.random() * 7, hex(COLORS.ember), 1);
                this.spawnSpark(p.x, p.y + 10, (Math.random() - 0.5) * 160, -40 - Math.random() * 80, -80, 1.1 + Math.random() * 0.5, 14 + Math.random() * 14, hex('#5a2a22'), 2);
            }
            this.spawnRingAt(p.x, p.y, 20, 440, 0.85, hex('#ffd08a'), 1, 9);
            this.spawnRingAt(p.x, p.y, 10, 280, 0.62, hex(COLORS.ember), 1, 6);
            this.spawnRingWorld(0, 0.08, e.z, 0.6, 9.5, 0.9, hex('#ffb060'), 0.42, 8);
            this.spawnFloater('+' + e.def.score, p.x, p.y + 30, COLORS.emberHot, 78, 'bold', 2.2);
            this.shake = Math.max(this.shake, 0.5);
        } else {
            this.spawnSparksAt(p.x, p.y, 14, cols, 380, 0.5, 3.0);
            for (let i = 0; i < 5; i++) {
                const a = Math.random() * Math.PI * 2;
                const sp = 80 + Math.random() * 200;
                this.spawnSpark(p.x, p.y, Math.cos(a) * sp, Math.sin(a) * sp - 20, 240, 0.55 + Math.random() * 0.3, 5 + Math.random() * 4, col, 1);
                this.spawnSpark(p.x, p.y + 8, (Math.random() - 0.5) * 90, -30 - Math.random() * 70, -110, 0.6 + Math.random() * 0.3, 8 + Math.random() * 8, col, 2);
            }
            this.spawnRingAt(p.x, p.y, 8, 62 + e.def.height * 12, 0.36, col, 1, 4);
            this.spawnRingWorld(e.x, 0.07, e.z, 0.3, 2.0, 0.4, col, 0.42, 3);
            this.spawnFloater('+' + e.def.score, p.x, p.y + 22, COLORS.emberHot, 38, 'bold', 0.95);
        }
    }

    // ============================================================
    // environment animation
    // ============================================================
    private updatePortalFx(_d: number) {
        const t = this.clock;
        for (const q of this.portalQuads) {
            const ph = t + q.phase;
            q.node.setRotationFromEuler(0, 0, Math.sin(ph * 0.7) * 5 + t * (this.state === 'PLAYING' ? 42 : 22));
            const sx = 1 + Math.sin(ph * 2.1) * 0.035;
            const sy = 1 + Math.cos(ph * 1.7) * 0.03;
            q.node.setScale(sx, sy, 1);
            const pulse = this.state === 'PLAYING' ? 0.78 + 0.22 * Math.sin(ph * 2.4) : 0.64 + 0.2 * Math.sin(ph * 1.6);
            this.setMatColor(q.mat, 'mainColor', new Color(196, 255, 208, Math.round(240 * pulse)));
        }
        const m = this.mat;
        if (!m.shaftAcid) return;
        const boost = this.state === 'PLAYING' ? 1 : 0.72;
        this.setMatColor(m.shaftAcid, 'mainColor', new Color(122, 238, 118, Math.round((68 + 26 * Math.sin(t * 2.2)) * boost)));
        this.setMatColor(m.glowAcid, 'mainColor', new Color(96, 232, 118, Math.round((142 + 30 * Math.sin(t * 1.8)) * boost)));
        this.setMatColor(m.beamTeal, 'mainColor', new Color(116, 230, 218, Math.round(196 + 44 * Math.sin(t * 3.1))));
        this.setMatColor(m.shaftTeal, 'mainColor', new Color(96, 218, 208, Math.round(40 + 15 * Math.sin(t * 3.1 + 1))));
        this.setMatColor(m.glowEmber, 'mainColor', new Color(255, 140, 62, Math.round(92 + 22 * Math.sin(t * 2.6))));
    }

    private updateTimers(d: number) {
        this.shake *= Math.exp(-d * 5.2);
        if (this.shake < 0.002) this.shake = 0;
        if (this.camNode) {
            const sx = (Math.sin(this.clock * 61.3) * 0.55 + Math.sin(this.clock * 23.1) * 0.25) * this.shake;
            const sy = Math.cos(this.clock * 47.7) * 0.5 * this.shake;
            const sz = Math.sin(this.clock * 53.9) * 0.3 * this.shake;
            this.camNode.setPosition(this.camEye.x + sx, this.camEye.y + sy, this.camEye.z + sz);
        }
        if (this.muzzleFlashT > 0) this.muzzleFlashT = Math.max(0, this.muzzleFlashT - d);
        this.coreFlash = Math.max(0, this.coreFlash - d * 2.0);
        this.overFlash = Math.max(0, this.overFlash - d * 1.6);
        if (this.flashOpacity) this.flashOpacity.opacity = Math.round(this.coreFlash * this.coreFlash * 235);
        if (this.tealOpacity) {
            this.tealOpacity.opacity = this.overActive
                ? Math.round(95 + 35 * Math.sin(this.clock * 9))
                : Math.round(this.overFlash * 185);
        }

        for (let i = this.sparks.length - 1; i >= 0; i--) {
            const s = this.sparks[i];
            s.life -= d;
            if (s.life <= 0) {
                this.sparks.splice(i, 1);
                continue;
            }
            s.x += s.vx * d;
            s.y += s.vy * d;
            s.vy += s.g * d;
            s.vx *= 1 - Math.min(0.9, 1.8 * d);
        }
        for (let i = this.rings.length - 1; i >= 0; i--) {
            const r = this.rings[i];
            r.life -= d;
            if (r.life <= 0) this.rings.splice(i, 1);
        }
        for (const f of this.floaters) {
            if (!f.active) continue;
            f.life -= d;
            if (f.life <= 0) {
                f.active = false;
                f.node.active = false;
                continue;
            }
            f.y += f.vy * d;
            f.vy -= 74 * d;
            f.node.setPosition(f.x, f.y, 0);
            const k = Math.min(1, f.life / (f.max * 0.5));
            const c = f.base;
            c.a = Math.round(255 * Math.max(0, Math.min(1, k)));
            f.label.color = c;
            const age = f.max - f.life;
            const pop = age < 0.12 ? 1 + 0.3 * (1 - age / 0.12) : 1;
            f.node.setScale(pop, pop, 1);
        }
    }

    // ============================================================
    // 2D fx rendering (single Graphics pass)
    // ============================================================
    private drawFx(_d: number) {
        const g = this.fxG;
        if (!g) return;
        g.clear();
        if (this.state === 'MENU' || this.state === 'LOADING') return;

        // rings (ground pulses & bursts)
        for (const r of this.rings) {
            const k = 1 - Math.max(0, r.life / r.max);
            const ease = 1 - (1 - k) * (1 - k);
            const rad = r.r0 + (r.r1 - r.r0) * ease;
            const a = Math.max(0, 1 - k);
            g.strokeColor = new Color(r.color.r, r.color.g, r.color.b, Math.round(255 * a));
            g.lineWidth = Math.max(1, r.width * (0.45 + 0.55 * a));
            g.ellipse(r.x, r.y, rad, rad * r.flat);
            g.stroke();
        }

        const combat = this.state === 'PLAYING' || this.state === 'VICTORY' || this.state === 'DEFEAT';

        // enemy health bars
        if (combat) {
            for (const e of this.enemies) {
                if (e.state === 'dying' || e.def.boss) continue;
                if (e.hp >= e.maxHp - 0.01) continue;
                const p = this.project(e.x, e.def.baseY + e.def.height + 0.45, e.z);
                if (!p.vis) continue;
                const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
                const bw = e.def.kind === 'slime' ? 78 : 64;
                const bh = 9;
                const bx = Math.round(p.x - bw / 2);
                const by = Math.round(p.y);
                g.fillColor = new Color(3, 8, 11, 215);
                g.rect(bx - 2, by - 2, bw + 4, bh + 4);
                g.fill();
                g.fillColor = hex(e.def.barColor, 255);
                g.rect(bx, by, Math.max(1, bw * ratio), bh);
                g.fill();
                if (ratio > 0.03) {
                    g.fillColor = new Color(255, 255, 255, 62);
                    g.rect(bx, by + bh - 3, Math.max(1, bw * ratio), 2);
                    g.fill();
                }
                g.strokeColor = new Color(170, 205, 205, 86);
                g.lineWidth = 1.5;
                g.rect(bx - 2, by - 2, bw + 4, bh + 4);
                g.stroke();
            }
        }

        // locked target reticle
        if (this.state === 'PLAYING') {
            const tgt = this.targetEnemy && this.targetEnemy.state !== 'dying' ? this.targetEnemy : null;
            if (tgt) {
                const a = this.project(tgt.x, 0.07, tgt.z);
                const b = this.project(tgt.x + tgt.def.radius * 1.3, 0.07, tgt.z);
                if (a.vis && b.vis) {
                    const rx = Math.max(22, Math.abs(b.x - a.x));
                    const ry = rx * 0.42;
                    g.strokeColor = this.manualActive ? hex(COLORS.emberHot, 215) : hex(COLORS.acid, 195);
                    g.lineWidth = 3;
                    g.ellipse(a.x, a.y, rx, ry);
                    g.stroke();
                    const rot = this.clock * (this.manualActive ? 2.4 : 1.3);
                    g.lineWidth = 3.5;
                    for (let k = 0; k < 4; k++) {
                        const ang = rot + (k * Math.PI) / 2;
                        const c = Math.cos(ang);
                        const s = Math.sin(ang);
                        g.moveTo(a.x + c * rx * 1.12, a.y + s * ry * 1.12);
                        g.lineTo(a.x + c * rx * 1.38, a.y + s * ry * 1.38);
                        g.stroke();
                    }
                    g.fillColor = this.manualActive ? hex(COLORS.emberHot, 235) : hex(COLORS.acid, 220);
                    const py = a.y - ry - 16 - Math.sin(this.clock * 5) * 3;
                    drawDiamond(g, a.x, py, 6, 9);
                    g.fill();
                }
            }
        }

        // bullet tracers
        for (const b of this.bullets) {
            const head = this.project(b.x, b.y, b.z);
            if (!head.vis) continue;
            const sp = Math.hypot(b.vx, b.vy, b.vz) || 1;
            const len = b.over ? 8.4 : 6.6;
            const tail = this.project(b.x - (b.vx / sp) * len, b.y - (b.vy / sp) * len, b.z - (b.vz / sp) * len);
            if (!tail.vis) continue;
            g.strokeColor = b.over ? hex(COLORS.acid, 82) : hex(COLORS.ember, 88);
            g.lineWidth = b.over ? 12 : 10;
            g.moveTo(tail.x, tail.y);
            g.lineTo(head.x, head.y);
            g.stroke();
            g.strokeColor = b.over ? hex('#e8ffc4', 250) : hex('#fff1d6', 250);
            g.lineWidth = 3.6;
            g.moveTo(tail.x, tail.y);
            g.lineTo(head.x, head.y);
            g.stroke();
            g.fillColor = b.over ? hex('#f0ffd8', 255) : hex('#ffe8c2', 255);
            drawDiamond(g, head.x, head.y, 5.5, 10);
            g.fill();
        }

        // muzzle flash
        if (this.state === 'PLAYING' && this.muzzleFlashT > 0) {
            const mp = this.getMuzzlePos();
            const p = this.project(mp.x, mp.y, mp.z);
            if (p.vis) {
                const k = Math.max(0, Math.min(1, this.muzzleFlashT / 0.06));
                const baseCol = this.overActive ? hex('#c8ff9a') : hex('#ffd28a');
                g.fillColor = new Color(baseCol.r, baseCol.g, baseCol.b, Math.round(95 * k));
                g.circle(p.x, p.y, 34 + 26 * k);
                g.fill();
                g.fillColor = new Color(255, 248, 226, Math.round(240 * k));
                g.circle(p.x, p.y, 13 + 6 * k);
                g.fill();
                g.strokeColor = new Color(255, 236, 190, Math.round(230 * k));
                for (let s = 0; s < 4; s++) {
                    const ang = s * (Math.PI / 2) + 0.55 + this.clock * 17 + s * 0.3;
                    const r0 = 20;
                    const r1 = (48 + 26 * k) * (s % 2 === 0 ? 1 : 0.72);
                    g.lineWidth = s % 2 === 0 ? 4 : 3;
                    g.moveTo(p.x + Math.cos(ang) * r0, p.y + Math.sin(ang) * r0);
                    g.lineTo(p.x + Math.cos(ang) * r1, p.y + Math.sin(ang) * r1);
                    g.stroke();
                }
            }
        }

        // sparks / shards / puffs
        for (const s of this.sparks) {
            const k = Math.max(0, s.life / s.max);
            const a = Math.round(255 * Math.min(1, k * 1.4));
            if (s.kind === 0) {
                g.strokeColor = new Color(s.color.r, s.color.g, s.color.b, a);
                g.lineWidth = Math.max(1.2, s.size * (0.5 + 0.5 * k));
                g.moveTo(s.x, s.y);
                g.lineTo(s.x - s.vx * 0.03, s.y - s.vy * 0.03);
                g.stroke();
            } else if (s.kind === 1) {
                g.fillColor = new Color(s.color.r, s.color.g, s.color.b, a);
                drawDiamond(g, s.x, s.y, s.size * 0.8, s.size * 1.4);
                g.fill();
            } else {
                g.fillColor = new Color(s.color.r, s.color.g, s.color.b, Math.round(a * 0.32));
                g.circle(s.x, s.y, s.size * (1.8 - k * 0.8));
                g.fill();
            }
        }
    }

    // ============================================================
    // debug / test hooks
    // ============================================================
    private serializeSnapshot() {
        return {
            state: this.state,
            wave: this.waveIndex + 1,
            waveTitle: WAVES[this.waveIndex] ? WAVES[this.waveIndex].title : '',
            waveRunning: this.waveRunning,
            score: this.score,
            kills: this.kills,
            core: this.coreHp,
            charge: Math.round(this.charge * 10) / 10,
            over: this.overActive,
            overT: this.overT,
            enemies: this.enemies.length,
            alive: this.aliveEnemies(),
            bullets: this.bullets.length,
            remaining: this.remainingEnemies(),
            target: this.targetEnemy ? this.targetEnemy.def.kind : null,
            boss: (() => { const b = this.findBoss(); return b ? { hp: Math.round(b.hp), z: Math.round(b.z * 10) / 10, state: b.state } : null; })(),
            manual: this.manualActive,
            muted: this.audio.isMuted,
            time: Math.round(this.runTime * 10) / 10,
            hintT: Math.round(this.hintT * 10) / 10,
            timeScale: this.timeScale,
            endShown: this.endShown,
            banner: { active: this.bannerActive, t: Math.round(this.bannerT * 100) / 100, opacity: this.bannerOpacity ? this.bannerOpacity.opacity : -1, nodeActive: this.bannerRoot ? this.bannerRoot.active : false, hold: this.bannerHold },
            result: this.endShown ? this.finalStats : null,
        };
    }

    private exposeDebugApi() {
        const self = this;
        (window as any).__game = {
            state: () => self.state,
            snapshot: () => self.serializeSnapshot(),
            start: () => {
                self.audio.unlock();
                if (self.state === 'MENU') self.startRun();
            },
            restart: () => {
                if (self.state === 'VICTORY' || self.state === 'DEFEAT') self.restartRun();
            },
            spawn: (kind: EnemyKind, lane = 0) => {
                if (self.state === 'PLAYING') self.spawnEnemy(kind, lane);
            },
            fillCharge: () => {
                if (self.state === 'PLAYING' && !self.overActive) self.charge = 100;
            },
            overdrive: () => self.activateOverdrive(),
            hurt: (n: number) => {
                if (self.state === 'PLAYING') self.enemyStrikeDamageOnly(n);
            },
            killAll: () => {
                for (const e of self.enemies.slice()) {
                    if (e.state !== 'dying') {
                        e.hp = 0;
                        self.startDeath(e);
                    }
                }
            },
            win: () => {
                if (self.state === 'PLAYING') {
                    self.coreHp = Math.max(1, self.coreHp);
                    self.finishRun(true);
                }
            },
            lose: () => {
                if (self.state === 'PLAYING') {
                    self.coreHp = 0;
                    self.finishRun(false);
                }
            },
            spawnAllNow: () => {
                if (self.state !== 'PLAYING' || !self.waveRunning) return;
                while (self.spawnCursor < self.schedule.length) {
                    const ev = self.schedule[self.spawnCursor++];
                    self.spawnEnemy(ev.kind, ev.lane);
                }
            },
            aimAt: (x: number, z: number) => {
                self.manualActive = true;
                self.pointerDown = true;
                self.pointerDriven = false;
                self.aimPointX = x;
                self.aimPointZ = z;
                let best: Enemy | null = null;
                let bd = 3.2;
                for (const e of self.enemies) {
                    if (e.state === 'dying') continue;
                    const dd = Math.hypot(e.x - x, e.z - z);
                    if (dd < bd) { bd = dd; best = e; }
                }
                self.manualTargetId = best ? best.id : -1;
            },
            releaseAim: () => {
                self.manualActive = false;
                self.pointerDown = false;
                self.pointerDriven = false;
                self.manualTargetId = -1;
            },
            groundAt: (ux: number, uy: number) => self.rayToGround(ux, uy),
            enemiesOnScreen: () => {
                return self.enemies
                    .filter((e) => e.state !== 'dying')
                    .map((e) => {
                        const p = self.project(e.x, e.def.baseY + e.def.height * 0.5, e.z);
                        return { id: e.id, kind: e.def.kind, x: p.x, y: p.y, wx: e.x, wz: e.z, z: e.z, hp: e.hp, state: e.state };
                    })
                    .sort((a, b) => b.z - a.z);
            },
            enemyScreen: () => {
                const es = self.enemies.filter((e) => e.state !== 'dying');
                if (!es.length) return null;
                es.sort((a, b) => b.z - a.z);
                const e = es[0];
                const p = self.project(e.x, e.def.baseY + e.def.height * 0.5, e.z);
                return { x: p.x, y: p.y, kind: e.def.kind, id: e.id, z: e.z, hp: e.hp };
            },
            screenOf: (x: number, y: number, z: number) => self.project(x, y, z),
            buttonPos: () => ({ odX: self.odBtnX, odY: self.odBtnY, muteX: self.muteX, muteY: self.muteY, endBtnY: self.endBtnY }),
            setTimeScale: (n: number) => {
                self.timeScale = Math.max(0.25, Math.min(4, n || 1));
            },
            setMuted: (m: boolean) => {
                self.audio.setMuted(m);
                self.drawMuteButton();
            },
            forceWaveClear: () => {
                if (self.state !== 'PLAYING') return;
                self.spawnCursor = self.schedule.length;
                for (const e of self.enemies.slice()) {
                    if (e.state !== 'dying') { e.hp = 0; self.startDeath(e); }
                }
            },
        };
    }

    /** debug helper: apply core damage using the same code path as a monster strike */
    private enemyStrikeDamageOnly(dmg: number) {
        if (this.state !== 'PLAYING') return;
        this.coreHp = Math.max(0, this.coreHp - dmg);
        this.coreFlash = Math.min(1, this.coreFlash + 0.5);
        this.shake = Math.min(0.5, this.shake + 0.14);
        this.audio.coreHit();
        const p = this.project(0, 1.15, 5.65);
        if (p.vis) {
            this.spawnSparksAt(p.x, p.y, 8, [hex('#ff5a48'), hex('#ffb15c')], 330, 0.4, 3.2);
            this.spawnRingAt(p.x, p.y, 10, 70, 0.36, hex('#ff6a55'), 1, 4);
            this.spawnFloater('-' + dmg, p.x, p.y + 40, '#ff6a5c', 40, 'bold', 0.95);
        }
        if (this.coreHp <= 0) this.finishRun(false);
    }
}
