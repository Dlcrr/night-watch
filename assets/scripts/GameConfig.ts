export type EnemyKind = 'zombie' | 'skeleton' | 'slime' | 'dragon';
export type LaneIndex = -1 | 0 | 1;
export type GameState = 'LOADING' | 'MENU' | 'PLAYING' | 'VICTORY' | 'DEFEAT';

export const DESIGN_W = 1080;
export const DESIGN_H = 1920;

/** x positions of the three road lanes */
export const LANES = [-3.8, 0, 3.8];
/** enemies appear here (far side, top of screen) */
export const SPAWN_Z = -27.4;
/** enemies stop and attack the barricade here */
export const DEFENSE_Z = 5.15;
/** turret deck center */
export const TURRET_Z = 11.0;
export const TURRET_BASE_Y = 0.64;

export const COLORS = {
    ember: '#ff7a2f',
    emberHot: '#ffb15c',
    emberPale: '#ffe0bd',
    acid: '#86f56a',
    acidDim: '#3fae72',
    teal: '#62d8ce',
    danger: '#ff4545',
    white: '#f4f1e8',
    muted: '#8ca6ad',
    dim: '#55727b',
    panel: '#08151ce8',
    panelSolid: '#0a1820',
    line: '#2b4a53',
    ink: '#04090d',
} as const;

export interface EnemyDef {
    kind: EnemyKind;
    name: string;
    english: string;
    model: string;
    scale: number;
    hp: number;
    speed: number;
    damage: number;
    attackInterval: number;
    score: number;
    charge: number;
    deathTime: number;
    height: number;
    baseY: number;
    radius: number;
    /** 模型自带前向修正（度）。Quaternius 史莱姆的正面朝本地 -X（+90° 方向），需绕 Y 转 -90° 才面向防线 */
    modelYaw: number;
    runClip: string;
    attackClip: string;
    deathClip: string;
    boss?: boolean;
    barColor: string;
    floatScale: number;
}

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
    zombie: {
        kind: 'zombie', name: '行尸', english: 'WALKER', model: 'zombie',
        scale: 0.37, hp: 84, speed: 2.6, damage: 6, attackInterval: 1.25,
        score: 100, charge: 11, deathTime: 0.85, height: 2.95, baseY: 0, radius: 0.62, modelYaw: 0,
        runClip: 'ZombieRun', attackClip: 'ZombieAttack', deathClip: '',
        barColor: '#ff7a2f', floatScale: 1.0,
    },
    skeleton: {
        kind: 'skeleton', name: '骸骨', english: 'RUNNER', model: 'skeleton',
        scale: 0.42, hp: 46, speed: 4.3, damage: 5, attackInterval: 1.0,
        score: 140, charge: 12, deathTime: 0.8, height: 2.15, baseY: 0, radius: 0.6, modelYaw: 0,
        runClip: 'Skeleton_Running', attackClip: 'Skeleton_Attack', deathClip: 'Skeleton_Death',
        barColor: '#ffe0b3', floatScale: 1.0,
    },
    slime: {
        kind: 'slime', name: '酸液怪', english: 'ACID BLOB', model: 'slime',
        scale: 0.82, hp: 150, speed: 1.55, damage: 9, attackInterval: 1.3,
        score: 180, charge: 15, deathTime: 0.85, height: 1.6, baseY: 0, radius: 0.95, modelYaw: -90,
        runClip: 'Slime_Walk', attackClip: 'Slime_Attack', deathClip: 'Slime_Death',
        barColor: '#9bff6f', floatScale: 1.0,
    },
    dragon: {
        kind: 'dragon', name: '腐化巨龙', english: 'CORRUPTED WYRM', model: 'dragon',
        scale: 1.18, hp: 1100, speed: 1.08, damage: 16, attackInterval: 1.55,
        score: 2500, charge: 100, deathTime: 1.8, height: 4.5, baseY: 1.5, radius: 2.05, modelYaw: 0,
        runClip: 'Dragon_Flying', attackClip: 'Dragon_Attack', deathClip: 'Dragon_Death',
        boss: true, barColor: '#ff4d4d', floatScale: 1.45,
    },
};

export interface SpawnGroup {
    kind: EnemyKind;
    count: number;
    interval: number;
    delay: number;
    lanes: LaneIndex[];
}

export interface WaveDef {
    title: string;
    subtitle: string;
    groups: SpawnGroup[];
}

export const WAVES: WaveDef[] = [
    {
        title: '尸潮初现', subtitle: '裂隙开启，行尸从废土涌来',
        groups: [
            { kind: 'zombie', count: 8, interval: 0.72, delay: 0.35, lanes: [0, 1, -1, 0, 1, -1, 0, 1] },
        ],
    },
    {
        title: '白骨疾行', subtitle: '骸骨的奔跑速度远超行尸',
        groups: [
            { kind: 'skeleton', count: 5, interval: 0.55, delay: 0.3, lanes: [1, -1, 0, 1, -1] },
            { kind: 'zombie', count: 6, interval: 0.78, delay: 2.5, lanes: [0, 1, -1, 1, 0, -1] },
        ],
    },
    {
        title: '酸液蔓延', subtitle: '酸液怪皮糙肉厚，优先集火',
        groups: [
            { kind: 'slime', count: 3, interval: 1.15, delay: 0.4, lanes: [-1, 1, 0] },
            { kind: 'skeleton', count: 6, interval: 0.5, delay: 1.7, lanes: [1, -1, 0, -1, 1, 0] },
            { kind: 'zombie', count: 5, interval: 0.68, delay: 4.8, lanes: [0, 1, -1, 0, 1] },
        ],
    },
    {
        title: '全面压境', subtitle: '三路同时告急，守住防线',
        groups: [
            { kind: 'zombie', count: 5, interval: 0.56, delay: 0.2, lanes: [-1, 1, 0, 1, -1] },
            { kind: 'skeleton', count: 5, interval: 0.46, delay: 1.2, lanes: [1, -1, 0, 1, -1] },
            { kind: 'slime', count: 3, interval: 0.88, delay: 3.1, lanes: [-1, 1, 0] },
            { kind: 'zombie', count: 4, interval: 0.5, delay: 5.8, lanes: [0, -1, 1, 0] },
        ],
    },
    {
        title: '腐化巨龙', subtitle: '最终守夜 · 击落裂隙的主宰',
        groups: [
            { kind: 'dragon', count: 1, interval: 1, delay: 0.7, lanes: [0] },
            { kind: 'skeleton', count: 4, interval: 0.62, delay: 4.2, lanes: [-1, 1, 0, -1] },
            { kind: 'zombie', count: 4, interval: 0.66, delay: 7.2, lanes: [1, -1, 0, 1] },
            { kind: 'slime', count: 1, interval: 0.95, delay: 9.6, lanes: [-1] },
        ],
    },
];

export interface SpawnEvent {
    t: number;
    kind: EnemyKind;
    lane: LaneIndex;
}

export function buildWaveSchedule(waveIndex: number, rand: () => number): SpawnEvent[] {
    const wave = WAVES[waveIndex];
    const events: SpawnEvent[] = [];
    if (!wave) return events;
    for (const g of wave.groups) {
        for (let i = 0; i < g.count; i++) {
            events.push({
                t: g.delay + i * g.interval + (rand() - 0.5) * 0.12,
                kind: g.kind,
                lane: g.lanes[i % g.lanes.length],
            });
        }
    }
    events.sort((a, b) => a.t - b.t);
    return events;
}

export const TURRET = {
    modelScale: 1.42,
    baseDamage: 11,
    fireInterval: 0.132,
    overdriveFireInterval: 0.078,
    bulletSpeed: 68,
    overdriveDuration: 6.5,
    overdriveDamageMul: 1.45,
    overdriveChargeMul: 1.35,
    maxCoreHp: 100,
    startCoreCharge: 28,
    gunHeight: 1.426,
    muzzleX: 0.99,
    muzzleY: 0.08,
    muzzleZ: 0.83,
};
