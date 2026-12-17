import { type Bed, Sfx } from "@/game/audio"
import { type Decor, type EnvId, drawDecor as paintDecor, sectorFor, seedDecor, skyColor, starColors, updateDecor as stepDecor } from "@/game/sectors"
import { paintBroodQueen } from "@/game/brood"
import { bakeWorldPlate, HOLE_X, HOLE_Y, coverHoleMouth, paintBossCloud, paintEntryLife, paintHoleLife, paintHorizonCap, paintMagmaLife, paintSurfaceLife } from "@/game/worlds"
import { drawText, textPixels } from "@/game/font"
import { BEE, BOSS, BUTTER, COMET, CORE, CORE_PAL, DRAGON, DRAGON_LEFT, DRAGON_PAL, DRAGON_RIGHT, FORT, HIVE, LANCE_SHIP, MEGA, ORBIT, PAL, PLAYER, POD, RAPID_SHIP, SPREAD_SHIP, bake, corePose, dragonPose, poseRows, type BossPose } from "@/game/sprites"

export const W = 160
export const H = 192

const STEP = 1 / 60
const SPEED = 96
const SAVE_KEY = "galaxa.save.v1"
const FLASH: Record<string, string> = {
  C: "#f4f4f4",
  W: "#f4f4f4",
  A: "#f4f4f4",
  Y: "#f4f4f4",
  R: "#f4f4f4",
  B: "#f4f4f4",
  E: "#f4f4f4",
  K: "#f4f4f4",
  D: "#f4f4f4",
}

export type Mode =
  | "title"
  | "ready"
  | "playing"
  | "down"
  | "capture"
  | "bonus"
  | "finale"
  | "warp"
  | "arrive"
  | "victory"
  | "paused"
  | "gameover"

export type Hud = {
  mode: Mode
  score: number
  high: number
  lives: number
  stage: number
  pick: number
  sfx: boolean
  music: boolean
  naming: boolean
  ships: number
  scores: { name: string; score: number }[]
}

type Kind = "bee" | "butterfly" | "boss" | "mega" | "dancer" | "pod"
type EnterStyle =
  | "column"
  | "pincer"
  | "drop"
  | "pass"
  | "rise"
  | "vee"
  | "cross"
  | "ring"
  | "spiral"
  | "arrow"
  | "twin"
  | "arc"
  | "diamond"
  | "stair"
  | "wall"
  | "claw"
  | "burst"
  | "file"
  | "lift"
  | "loop"
type Spot = { col: number; row: number; kind: Kind; x?: number; y?: number; side?: number }
type BossMove = "sweep" | "center" | "dive" | "cross" | "reposition" | "feint" | "flare" | "nova" | "ice" | "glaze" | "rift" | "cannons" | "barrage" | "overload" | "hover" | "drones" | "meteor" | "beam" | "acid" | "sting" | "swarm" | "solar" | "ring" | "swoop" | "shard" | "glacier" | "breath" | "surge"
type BossPoseName = "idle" | "move" | "attack"
type Tint = "gold" | "red" | "blue" | "cyan"
type Wave = "swarm" | "boss" | "dance"

type Enemy = {
  id: number
  kind: Kind
  tint: Tint
  col: number
  row: number
  state: "wait" | "enter" | "docked" | "dive" | "dance" | "mega"
  x: number
  y: number
  t: number
  alive: boolean
  enterDelay: number
  diveDelay: number
  diveSide: number
  diveDur: number
  originX: number
  originY: number
  aimX: number
  shotA: boolean
  shotB: boolean
  capture: boolean
  holding: boolean
  fuse: number
  hp: number
  hpMax: number
  hurt: number
  pattern: number
  onePass: boolean
  core: number
  open: boolean
  markX: number
  markY: number
}

type Weapon = "pulse" | "spread" | "lance" | "rapid" | "ice" | "magma" | "overload" | "orb" | "meteor" | "plasma" | "hunter" | "acid" | "stinger" | "drone" | "quill" | "ring" | "shard" | "glacier" | "surge"
type GemKind = "spread" | "lance" | "rapid" | "shield" | "bomb" | "tractor"
type Bullet = {
  x: number
  y: number
  vx: number
  vy: number
  friendly: boolean
  alive: boolean
  pierce: boolean
  style: Weapon
  hits: number[]
  hunt: number
  arc: number
  wide: number
}
type Gem = { x: number; y: number; vx: number; vy: number; kind: GemKind; alive: boolean; t: number }
type PKind = "ember" | "shell" | "spark" | "mote"

const GEMS: GemKind[] = ["spread", "lance", "rapid", "shield", "bomb", "tractor"]
const GEM_BAG: GemKind[] = [
  "spread",
  "spread",
  "lance",
  "lance",
  "rapid",
  "rapid",
  "shield",
  "tractor",
  "shield",
  "tractor",
  "spread",
  "lance",
  "rapid",
  "bomb",
]
const WEAPON_TIME = 14
const SHIELD_TIME = 6
const TRACTOR_TIME = 12
const DOWN_WAIT = 2.5
const BOSSES: { pattern: number; name: string; tint: Tint }[] = [
  { pattern: 7, name: "CORE", tint: "red" },
  { pattern: 1, name: "DART", tint: "gold" },
  { pattern: 0, name: "RAM", tint: "blue" },
  { pattern: 3, name: "BROOD QUEEN", tint: "gold" },
  { pattern: 4, name: "LEVIATHAN", tint: "blue" },
  { pattern: 7, name: "CORE", tint: "red" },
  { pattern: 5, name: "PHOENIX", tint: "red" },
]
const BOSS_ART = [MEGA, COMET, HIVE, ORBIT, FORT, DRAGON, MEGA, CORE] as const
const DANCE: { dur: number }[] = [
  { dur: 3.1 },
  { dur: 2.8 },
  { dur: 3.2 },
  { dur: 3.0 },
  { dur: 2.8 },
  { dur: 3.8 },
  { dur: 3.2 },
]
const DANCE_TOTAL = DANCE.reduce((sum, step) => sum + step.dur, 0)
const DANCERS = 8
const PRIZE_WORDS = ["GREAT", "NICE", "BRAVO", "SUPER"]
const FINALE_CUES: { t: number; x: number; y: number; c: string; form: number; big: boolean }[] = [
  { t: 0.12, x: 32, y: 38, c: "#f8c820", form: 3, big: true },
  { t: 0.28, x: 128, y: 34, c: "#3ee0ff", form: 1, big: true },
  { t: 0.55, x: 80, y: 28, c: "#ff4040", form: 2, big: true },
  { t: 0.82, x: 46, y: 52, c: "#4a74ff", form: 1, big: false },
  { t: 0.94, x: 114, y: 48, c: "#ffb000", form: 3, big: true },
  { t: 1.28, x: 80, y: 40, c: "#f4f4f4", form: 0, big: true },
  { t: 1.55, x: 26, y: 44, c: "#f8c820", form: 0, big: true },
  { t: 1.62, x: 134, y: 42, c: "#ff4040", form: 1, big: true },
  { t: 1.95, x: 62, y: 30, c: "#3ee0ff", form: 2, big: true },
  { t: 2.12, x: 98, y: 36, c: "#ffb000", form: 0, big: true },
]
type Particle = {
  x: number
  y: number
  px: number
  py: number
  vx: number
  vy: number
  life: number
  max: number
  color: string
  alive: boolean
  kind: PKind
  burst: string
  big: boolean
  morph: boolean
  form: number
  tx: number
  ty: number
}
type Popup = { x: number; y: number; life: number; text: string; color: string; alive: boolean }
type Star = { x: number; y: number; v: number; c: string; a: number }

const GAME_KEYS = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Space",
  "KeyA",
  "KeyD",
  "KeyZ",
  "KeyJ",
  "KeyP",
  "Escape",
  "Enter",
])

function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v))
}

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

function easeInOut(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2
}

function gemMark(kind: GemKind) {
  if (kind === "rapid") return "R"
  if (kind === "spread") return "S"
  if (kind === "lance") return "L"
  if (kind === "shield") return "H"
  if (kind === "bomb") return "B"
  return "T"
}

function pad(n: number) {
  return String(Math.min(999999, Math.max(0, Math.floor(n)))).padStart(6, "0")
}

declare global {
  interface Window {
    __controlsTest?: {
      getX: () => number
      getYaw: () => number
      getSpeed: () => number
      setKeys: (codes: string[]) => void
      setSteer?: (v: number) => void
    }
    __galaxa?: {
      mode: () => string
      score: () => number
      alive: () => number
      docked: () => number
      pbullets: () => number
      lives: () => number
      stage: () => number
      flow: () => string
      pending: () => number | null
      hyperDone: () => boolean
      dual: () => boolean
      center: () => void
      weapon: () => string
      grant: (kind: string) => void
      shield: () => number
      tractor: () => number
      drop: (kind: string) => void
      wave: () => string
      warp: (stage: number) => void
      boss: () => { x: number; y: number; hp: number; pattern: number } | null
      banner: () => number
      prize: () => string
      smash: () => void
      entry: () => void
      land: () => void
      face: (kind: string) => void
      trial: (step: string) => string
      nick: (n: number) => number
      wipe: () => void
      killme: () => void
      env: () => string
      heat: () => number
      shots: () => string[]
      foes: () => { style: string; x: number; y: number; hunt: number; arc: number; wide: number }[]
      notes: () => string[]
      mix: () => { paused: boolean; time: number; vol: number; bed: string; diveVol: number }
      roster: () => { kind: string; tint: string; hp: number; max: number; open: boolean }[]
      bossAt: () => { x: number; y: number; open: boolean; hp: number } | null
      hit: (kind: string) => number
    }
  }
}

type Flow =
  | "STAGE_ACTIVE"
  | "BOSS_WARNING"
  | "BOSS_ACTIVE"
  | "BOSS_DEFEATED"
  | "MISSION_COMPLETE"
  | "HYPERDRIVE_START"
  | "HYPERDRIVE_TRAVEL"
  | "DESTINATION_REVEAL"
  | "ARRIVAL"
  | "STAGE_INITIALIZING"

const FLOW_NEXT: Record<Flow, Flow[]> = {
  STAGE_ACTIVE: ["BOSS_WARNING"],
  BOSS_WARNING: ["BOSS_ACTIVE"],
  BOSS_ACTIVE: ["BOSS_DEFEATED"],
  BOSS_DEFEATED: ["MISSION_COMPLETE"],
  MISSION_COMPLETE: ["HYPERDRIVE_START"],
  HYPERDRIVE_START: ["HYPERDRIVE_TRAVEL"],
  HYPERDRIVE_TRAVEL: ["DESTINATION_REVEAL"],
  DESTINATION_REVEAL: ["ARRIVAL"],
  ARRIVAL: ["STAGE_INITIALIZING"],
  STAGE_INITIALIZING: ["STAGE_ACTIVE"],
}

export class Game {
  private ctx: CanvasRenderingContext2D
  private sfx = new Sfx()
  private raf = 0
  private dead = false
  private acc = 0
  private last = 0
  private time = 0
  private mode: Mode = "title"
  private pausedFrom: Mode = "playing"
  private score = 0
  private high = 0
  private runHigh = 0
  private lives = 3
  private stage = 1
  private pickStage = 1
  private nextLife = 20000
  private bannerT = 0
  private diveClock = 1.4
  private enterStyle: EnterStyle = "column"
  private reliefSent = false
  private swept = false
  private fireCd = 0
  private muzzle = 0
  private hitstop = 0
  private trauma = 0
  private reduced: boolean
  private vx = 0
  private sfxOn = true
  private musicOn = true
  private combo = 0
  private comboT = 0
  private twin = false
  private titleLeft = false
  private titleRight = false
  private stageClean = true
  private bossFought = false
  private bossEntered = false
  private bossMercy = 0
  private voidBirth = false
  private broodBirth = false
  private voidScale = 1
  private voidClock = 0
  private bossFall = 0
  private titanRocks: { x: number; y: number; vx: number; vy: number; life: number; big: boolean }[] = []
  private bossTier = 1
  private bossAdds = false
  private hyperdriveAuthorized = false
  private hyperdriveActive = false
  private warpPermit = false
  private bossDefeatProcessed = false
  private bossWarningShown = false
  private bossState = "NO_BOSS"
  private hyperdriveCompleted = false
  private pendingStage: number | null = null
  private flow: Flow = "STAGE_ACTIVE"
  private wavesCleared = 0
  private armWave = false
  private bendFrom: EnvId | null = null
  private bendNoted = false
  private trace = false
  private notes: string[] = []
  private bossX = W / 2
  private bossY = 40
  private bossAct: BossMove = "sweep"
  private bossLast: BossMove = "center"
  private bossActT = 0
  private bossActDur = 2.2
  private bossFromX = W / 2
  private bossFromY = 34
  private bossAimX = W / 2
  private meteorAimY = 120
  private eruptT = 0
  private eruptPlayed = false
  private eruptHit = false
  private eruptFace = false
  private eruptCrown = false
  private bossLane = W / 2
  private broodPerch = 40
  private novaSafe = W / 2
  private novaSkip = 2
  private riftGap = W / 2
  private cannonWave = 0
  private overloadLane = W / 2
  private coreGap = 0
  private iceGap = W / 2
  private glazeX = -1
  private cloneBeam = -1
  private cloneBeamHot = false
  private voidGaze = -1
  private voidGazeHot = false
  private wingBeam = -1
  private wingBeamHot = false
  private wingBeamHit = false
  private wingFrom = W / 2
  private wingTo = W / 2
  private glazeFrom = 28
  private glazeTo = 92
  private glazeHit = false
  private glacierMask = 0
  private frostHit = false
  private frostFace = false
  private frostFrom = 48
  private frostTo = 112
  private surgeDir = 1
  private swoopHit = false
  private swoopBurst = false
  private swoopX = 80
  private swoopY = 122
  private swoopBuf: HTMLCanvasElement | null = null
  private swoopPix: ImageData | null = null
  private swoopFold: ImageData | null = null
  private swoopPts: Float32Array | null = null
  private swoopWingIds: number[] = []
  private swoopSrcCanvas: HTMLCanvasElement | null = null
  private swoopSrcSnap: ImageData | null = null
  private kills = 0
  private bossesDown = 0
  private ruinStep = 0
  private bossTick = 0
  private bossWind = 0
  private bossFlash = 0
  private bossPose: BossPoseName = "idle"
  private bossArt: { rest: HTMLCanvasElement; idle: HTMLCanvasElement; move: HTMLCanvasElement; attack: HTMLCanvasElement; open: HTMLCanvasElement; die: HTMLCanvasElement[] }[] = []
  private nearCd = 0
  private clearBonus = 0
  private nameOn = false
  private name = [0, 0, 0]
  private nameAt = 0
  private prevLeft = false
  private prevRight = false
  private prevFire = false
  private board: { name: string; score: number }[] = []
  private keys = new Set<string>()
  private injected: Set<string> | null = null
  private steer: number | null = null
  private touchL = false
  private touchR = false
  private touchF = false
  private pointerOn = false
  private pointerId = -1
  private pointerX = W / 2
  private pointerGrab = 0
  private pointerAnchor = W / 2
  private pointerShip = W / 2
  private pointerAim = W / 2
  private nameStep = 0
  private padX = 0
  private padFire = false
  private padStartWas = false
  private pickUp = false
  private pickDown = false
  private captureT = 0
  private captureId = 0
  private captureFromX = 0
  private captureFromY = 0
  private twinWeapon: Weapon = "pulse"
  private twinReward = false
  private twinPhase: "off" | "approach" | "grab" | "captured" | "dock" | "active" | "done" | "cancel" = "off"
  private twinScripted = false
  private twinX = 80
  private twinY = 36
  private rescue: { x: number; y: number; alive: boolean } | null = null
  private gem: Gem | null = null
  private weapon: Weapon = "pulse"
  private weaponT = 0
  private shieldT = 0
  private shieldFlash = 0
  private tractorT = 0
  private wave: Wave = "swarm"
  private danceT = 0
  private danceAge = 0
  private danceFlip = 1
  private danceLag = 1
  private danceShift = 0
  private danceMark = -1
  private envId: EnvId | "" = ""
  private decor: Decor[] = []
  private solarWarn = 0
  private heat = 0
  private sunClock = 0
  private coolant: { x: number; y: number; vy: number; alive: boolean; t: number } | null = null
  private bannerTop = "STAGE CLEAR"
  private bannerSub = "BONUS 1000"
  private revive = false
  private finaleT = 0
  private finaleN = 0
  private finaleMorph = false
  private warpT = 0
  private warpCue = 0
  private warpSeen = false
  private warpHeld = false
  private landing = false
  private descent = false
  private shipSpin = 0
  private shipScale = 1
  private swallowed = false
  private swallowTrail: { x: number; y: number }[] = []
  private starPush = 1
  private victoryT = 0
  private endNext = 0
  private endCd = 0
  private farewell: { x: number; y: number; vx: number; blue: boolean; alive: boolean }[] = []
  private endShots: { x: number; y: number; alive: boolean }[] = []
  private skyStage = 1
  private plates = new Map<string, HTMLCanvasElement>()
  private rings = [0, 0, 0, 0, 0]
  private bossPattern = 0
  private bossName = "CORE"
  private frameFault = ""
  private prize: { x: number; y: number; kind: "ship" | "word"; word: string; at: number } | null = null
  private enemies: Enemy[] = []
  private bullets: Bullet[] = []
  private particles: Particle[] = []
  private popups: Popup[] = []
  private phoenix: HTMLCanvasElement | null = null
  private phoenixUp: HTMLCanvasElement | null = null
  private phoenixOpen: HTMLCanvasElement | null = null
  private phoenixFlash: HTMLCanvasElement | null = null
  private leviathan: HTMLCanvasElement | null = null
  private titan: HTMLCanvasElement | null = null
  private titanFlash: HTMLCanvasElement | null = null
  private queen: HTMLCanvasElement | null = null
  private queenFlash: HTMLCanvasElement | null = null
  private clone: HTMLCanvasElement | null = null
  private cloneFlash: HTMLCanvasElement | null = null
  private voidCore: HTMLCanvasElement | null = null
  private voidFlash: HTMLCanvasElement | null = null
  private lakeFrames: HTMLCanvasElement[] | null = null
  private lakeStamp = 0
  private leviBody: HTMLCanvasElement | null = null
  private leviJaw: HTMLCanvasElement | null = null
  private phoenixClock = 0
  private phoenixFeathers = new WeakMap<HTMLCanvasElement, { canvas: HTMLCanvasElement; tips: { x: number; y: number; dx: number; dy: number; len: number; hot: boolean; seed: number }[] }>()
  private shades = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
  private leviClock = 0
  private leviJawAnim = 0
  private leviSway = 0
  private leviRows = Array.from({ length: 68 }, () => 0)
  private leviPixels: ImageData | null = null
  private leviFrame: HTMLCanvasElement | null = null
  private leviScratch: ImageData | null = null
  private stars: Star[] = []
  private player = { x: W / 2, y: 166, alive: true, dual: false, invuln: 0 }
  private sprites: {
    player: HTMLCanvasElement
    spread: HTMLCanvasElement
    lance: HTMLCanvasElement
    rapid: HTMLCanvasElement
    bee: HTMLCanvasElement
    red: HTMLCanvasElement
    blue: HTMLCanvasElement
    boss: HTMLCanvasElement
    pod: HTMLCanvasElement
    mega: HTMLCanvasElement
    megaFlash: HTMLCanvasElement
    comet: HTMLCanvasElement
    cometFlash: HTMLCanvasElement
    hive: HTMLCanvasElement
    hiveFlash: HTMLCanvasElement
    orbit: HTMLCanvasElement
    orbitFlash: HTMLCanvasElement
    fort: HTMLCanvasElement
    fortFlash: HTMLCanvasElement
    spear: HTMLCanvasElement
    spearFlash: HTMLCanvasElement
    dragonLeft: HTMLCanvasElement
    dragonRight: HTMLCanvasElement
    core: HTMLCanvasElement
    coreFlash: HTMLCanvasElement
    twin: HTMLCanvasElement
    twinFlash: HTMLCanvasElement
    twinSet: Record<"pulse" | "spread" | "lance" | "rapid", HTMLCanvasElement>
    twinFlashSet: Record<"pulse" | "spread" | "lance" | "rapid", HTMLCanvasElement>
  }
  private lastSig = ""
  private onKeyDown: (e: KeyboardEvent) => void
  private onKeyUp: (e: KeyboardEvent) => void
  private onBlur: () => void
  private onPointerEnd: (event: PointerEvent) => void
  private onVis: () => void
  private onAttract: (event: PointerEvent) => void
  private mq: MediaQueryList
  private onMq: () => void

  constructor(
    private canvas: HTMLCanvasElement,
    private hooks: { onHud: (hud: Hud) => void },
  ) {
    canvas.width = W
    canvas.height = H
    const ctx = canvas.getContext("2d", { alpha: false }) ?? canvas.getContext("2d")
    if (!ctx) throw new Error("Canvas 2D unavailable")
    this.ctx = ctx
    ctx.imageSmoothingEnabled = false
    this.sfx.warm("/music/combat.mp3?v=2")
    this.sprites = {
      player: bake(PLAYER),
      spread: bake(SPREAD_SHIP),
      lance: bake(LANCE_SHIP),
      rapid: bake(RAPID_SHIP),
      bee: bake(BEE),
      red: bake(BUTTER),
      blue: bake(BUTTER, { ...PAL, R: PAL.B ?? "#4a74ff" }),
      boss: bake(BOSS),
      pod: bake(POD),
      mega: bake(MEGA),
      megaFlash: bake(MEGA, FLASH),
      comet: bake(COMET),
      cometFlash: bake(COMET, FLASH),
      hive: bake(HIVE),
      hiveFlash: bake(HIVE, FLASH),
      orbit: bake(ORBIT),
      orbitFlash: bake(ORBIT, FLASH),
      fort: bake(FORT),
      fortFlash: bake(FORT, FLASH),
      spear: bake(DRAGON, DRAGON_PAL),
      spearFlash: bake(DRAGON, { ...DRAGON_PAL, S: "#fff6d2", D: "#ffb024", M: "#ff6a18" }),
      dragonLeft: bake(DRAGON_LEFT, DRAGON_PAL),
      dragonRight: bake(DRAGON_RIGHT, DRAGON_PAL),
      core: bake(CORE, CORE_PAL),
      coreFlash: bake(CORE, FLASH),
      ...(() => {
        const rows = {
          pulse: ["E.M.M.M.E", "EMMMMMMME", ".EMMKMME.", "..EMMME..", "...MRM...", "....R...."],
          spread: ["Y.M.M.M.Y", "EMMMMMMME", ".EMMKMME.", "..EMMME..", "...MRM...", "....R...."],
          lance: ["E.M.K.M.E", "EMMMKMMME", ".EMMKMME.", "..EMKME..", "...MKM...", "....K...."],
          rapid: ["R.M.M.M.R", "EMMMMMMME", ".RMMKMMR.", "..EMMME..", "...MRM...", "....R...."],
        } as const
        const rest = { E: "#ff4a9a", M: "#5c2040", K: "#ffe0f0", R: "#ff2040", Y: "#ffb040" }
        const hit = { E: "#fff6d0", M: "#f4c0d0", K: "#ffffff", R: "#ff4060", Y: "#fff6d0" }
        const twinSet = {
          pulse: bake(rows.pulse, rest),
          spread: bake(rows.spread, rest),
          lance: bake(rows.lance, rest),
          rapid: bake(rows.rapid, rest),
        }
        const twinFlashSet = {
          pulse: bake(rows.pulse, hit),
          spread: bake(rows.spread, hit),
          lance: bake(rows.lance, hit),
          rapid: bake(rows.rapid, hit),
        }
        return { twin: twinSet.pulse, twinFlash: twinFlashSet.pulse, twinSet, twinFlashSet }
      })(),
    }
    this.bossArt = BOSS_ART.map((rows) => {
      const magma = rows === CORE
      const dragon = rows === DRAGON
      const pal = dragon ? DRAGON_PAL : magma ? CORE_PAL : undefined
      const posed = (pose: BossPose) => (dragon ? dragonPose(pose) : magma ? corePose(pose) : poseRows(rows, pose))
      return {
        rest: bake(dragon ? DRAGON : magma ? CORE : rows, pal),
        idle: bake(posed("idle"), pal),
        move: bake(posed("move"), pal),
        attack: bake(posed("attack"), pal),
        open: bake(posed("open"), pal),
        die: [bake(posed("die1"), pal), bake(posed("die2"), pal), bake(posed("die3"), pal)],
      }
    })
    for (let i = 0; i < 48; i++) this.bullets.push(this.blankBullet())
    for (let i = 0; i < 360; i++) this.particles.push(this.blankParticle())
    for (let i = 0; i < 28; i++) this.popups.push({ x: 0, y: 0, life: 0, text: "", color: "#ffb000", alive: false })
    this.seedStars()
    this.loadPlates()
    this.loadPhoenix()
    this.loadLeviathan()
    this.loadTitan()
    this.loadQueen()
    this.loadClone()
    this.loadVoid()
    this.load()
    this.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    this.mq = window.matchMedia("(prefers-reduced-motion: reduce)")
    this.onMq = () => {
      this.reduced = this.mq.matches
    }
    this.mq.addEventListener("change", this.onMq)

    this.onKeyDown = (e) => {
      const target = e.target
      const onButton = target instanceof HTMLElement && !!target.closest("button, a, input, textarea")
      const activate = e.code === "Space" || e.code === "Enter"
      if (onButton && activate) return
      if (GAME_KEYS.has(e.code)) e.preventDefault()
      this.keys.add(e.code)
      if (e.repeat) return
      try {
        this.sfx.unlock()
      } catch {
        /* sound must not eat the key */
      }
      if (e.code === "Enter" || e.code === "Space") {
        if (this.nameOn) return
        if (this.mode === "title" || this.mode === "victory" || (this.mode === "gameover" && this.bannerT <= 0)) {
          this.start()
          return
        }
      }
      if (e.code === "KeyP" || e.code === "Escape") {
        this.togglePause()
      }
    }
    this.onKeyUp = (e) => {
      this.keys.delete(e.code)
    }
    this.onBlur = () => {
      this.keys.clear()
      this.releaseHolds()
    }
    this.onPointerEnd = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return
      if (event.buttons !== 0) return
      this.releaseHolds()
    }
    this.onVis = () => {
      if (!document.hidden) {
        this.sfx.resume()
        return
      }
      this.keys.clear()
      this.releaseHolds()
      if (this.mode === "playing" || this.mode === "ready" || this.mode === "bonus" || this.mode === "down") {
        this.togglePause()
        try {
          this.sfx.setBed(this.musicBed())
        } catch {
          /* music must not block the pause */
        }
      }
      this.sfx.suspend()
    }
    window.addEventListener("keydown", this.onKeyDown)
    window.addEventListener("keyup", this.onKeyUp)
    window.addEventListener("blur", this.onBlur)
    window.addEventListener("pointerup", this.onPointerEnd)
    window.addEventListener("pointercancel", this.onPointerEnd)
    document.addEventListener("visibilitychange", this.onVis)
    this.onAttract = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof HTMLElement) {
        const button = target.closest("button")
        if (button && /start|again/i.test(button.textContent || "")) return
      }
      this.attract()
    }
    window.addEventListener("pointerdown", this.onAttract)

    // The test/cheat hooks below only exist in dev builds, never on the live site.
    const qa = import.meta.env.DEV
    this.trace = qa
    if (qa) {
      window.__controlsTest = {
        getX: () => this.player.x,
        getYaw: () => 0,
        getSpeed: () => Math.abs(this.vx),
        setKeys: (codes) => {
          this.injected = new Set(codes)
        },
        setSteer: (v) => {
          this.steer = v
        },
      }
      window.__galaxa = {
        mode: () => this.mode,
        score: () => this.score,
        alive: () => this.enemies.filter((e) => e.alive).length,
        docked: () => this.enemies.filter((e) => e.alive && e.state === "docked").length,
        pbullets: () => this.bullets.filter((b) => b.alive && b.friendly).length,
        lives: () => this.lives,
        stage: () => this.stage,
        flow: () => this.flow,
        pending: () => this.pendingStage,
        hyperDone: () => this.hyperdriveCompleted,
        dual: () => this.player.dual,
        center: () => {
          this.player.x = W / 2
        },
        weapon: () => this.weapon,
        shield: () => this.shieldT,
        tractor: () => this.tractorT,
        drop: (kind: string) => {
          const picked = GEMS.find((item) => item === kind) ?? "shield"
          this.gem = { x: W / 2, y: 64, vx: 0, vy: 20, kind: picked, alive: true, t: 0 }
        },
        wave: () => this.wave,
        boss: () => {
          const e = this.enemies.find((en) => en.alive && en.kind === "mega")
          if (!e) return null
          return { x: Math.round(e.x), y: Math.round(e.y), hp: e.hp, pattern: e.pattern, open: e.open, act: this.bossAct, pose: this.bossPose }
        },
        banner: () => this.bannerT,
        prize: () => this.prize?.word || this.prize?.kind || "",
        smash: () => {
          if (this.mode === "ready") {
            this.mode = "playing"
            this.bannerT = 0
            this.revive = false
          }
          const e = this.enemies.find((en) => en.alive && en.kind === "mega")
          if (!e) return
          e.open = true
          e.hp = 1
          this.hurtEnemy(e)
        },
        entry: () => {
          this.stage = 10
          this.pendingStage = 11
          this.flow = "HYPERDRIVE_START"
          this.bossDefeatProcessed = true
          this.hyperdriveAuthorized = true
          this.hyperdriveActive = true
          this.hyperdriveCompleted = false
          this.warpPermit = true
          this.mode = "playing"
          this.player.alive = true
          this.loadEnvironmentForStage(10)
          this.enemies = []
          this.beginWarp()
        },
        land: () => {
          this.stage = 15
          this.pendingStage = 16
          this.flow = "HYPERDRIVE_START"
          this.bossDefeatProcessed = true
          this.hyperdriveAuthorized = true
          this.hyperdriveActive = true
          this.hyperdriveCompleted = false
          this.warpPermit = true
          this.mode = "playing"
          this.player.alive = true
          this.lives = Math.max(this.lives, 3)
          this.loadEnvironmentForStage(15)
          this.enemies = []
          this.beginWarp()
        },
        face: (kind: string) => {
          this.stage = 15
          this.flow = "STAGE_ACTIVE"
          this.bossDefeatProcessed = false
          this.wave = "swarm"
          this.mode = "playing"
          this.player.alive = true
          this.lives = 3
          this.twinPhase = "dock"
          this.twinReward = false
          this.twinWeapon = kind === "lance" || kind === "spread" || kind === "rapid" ? kind : "pulse"
          this.twinX = W / 2
          this.twinY = 36
          this.activateTwin()
        },
        trial: (step: string) => this.trialStep(step),
        nick: (n: number) => {
          const e = this.enemies.find((en) => en.alive && en.kind === "mega")
          if (!e) return -1
          if (this.mode === "ready") {
            this.mode = "playing"
            this.bannerT = 0
          }
          this.bossEntered = true
          e.open = true
          const hits = Math.max(1, n | 0)
          for (let i = 0; i < hits && e.alive; i++) {
            e.hurt = 0
            this.hurtEnemy(e)
          }
          return e.alive ? e.hp : 0
        },
        wipe: () => {
          if (this.mode === "ready") {
            this.mode = "playing"
            this.bannerT = 0
            this.revive = false
          }
          for (const e of [...this.enemies]) if (e.alive && e.kind !== "mega") this.killEnemy(e, false)
        },
        hit: (kind: string) => {
          const e = this.enemies.find((en) => en.alive && en.kind === kind && en.fuse < 0)
          if (!e) return -1
          if (this.mode === "ready") {
            this.mode = "playing"
            this.bannerT = 0
            this.revive = false
          }
          e.hp = 1
          e.hurt = 0
          this.hurtEnemy(e)
          return this.enemies.filter((en) => en.alive && en.kind === "bee").length
        },
        killme: () => {
          if (this.mode !== "playing") {
            this.mode = "playing"
            this.bannerT = 0
            this.revive = false
          }
          this.player.alive = true
          this.player.invuln = 0
          this.killPlayer()
        },
        env: () => this.envId || "stars",
        heat: () => Math.round(this.heat),
        shots: () => this.bullets.filter((b) => b.alive && !b.friendly).map((b) => b.style),
        foes: () => this.bullets.filter((b) => b.alive && !b.friendly).map((b) => ({ style: b.style, x: Math.round(b.x), y: Math.round(b.y), hunt: Math.round(b.hunt), arc: Math.round(b.arc * 100) / 100, wide: b.wide })),
        notes: () => this.notes.slice(),
        mix: () => this.sfx.mix(),
        roster: () => this.enemies.filter((e) => e.alive).map((e) => ({ kind: e.kind, tint: e.tint, hp: e.hp, max: e.hpMax, open: e.open, x: Math.round(e.x), y: Math.round(e.y), state: e.state })),
        bossAt: () => {
          const e = this.enemies.find((en) => en.alive && en.kind === "mega")
          return e ? { x: Math.round(e.x), y: Math.round(e.y), open: e.open, hp: e.hp } : null
        },
        warp: (stage: number) => {
          const next = Math.max(1, stage | 0)
          this.say(`[DEBUG SETUP] stage: ${next}`)
          this.stage = next
          this.pendingStage = null
          this.flow = "STAGE_ACTIVE"
          this.hyperdriveCompleted = false
          this.hyperdriveActive = false
          this.hyperdriveAuthorized = false
          this.bossDefeatProcessed = false
          this.bossWarningShown = false
          this.bossFought = false
          this.skyStage = this.stage
          this.syncSky()
          this.player.alive = true
          this.player.x = W / 2
          this.lives = Math.max(this.lives, 3)
          this.mode = "ready"
          this.bannerT = 0.35
          this.armWave = false
          this.enemies = []
          for (const b of this.bullets) b.alive = false
          this.spawnWave()
        },
        grant: (kind: string) => {
          if (kind === "spread" || kind === "lance" || kind === "rapid") {
            this.weapon = kind
            this.weaponT = WEAPON_TIME
          } else if (kind === "shield") {
            this.shieldT = SHIELD_TIME
            this.shieldFlash = 0.2
          } else if (kind === "tractor") {
            this.tractorT = TRACTOR_TIME
          } else if (kind === "bomb") {
            if (this.mode === "playing") this.detonate()
          } else {
            this.weapon = "pulse"
            this.weaponT = 0
            this.shieldT = 0
            this.tractorT = 0
          }
        },
      }
    }

    try {
      this.draw()
    } catch (err) {
      this.fault(err instanceof Error ? err.message : "draw failed")
    }
    this.emit()
    this.last = performance.now()
    this.raf = requestAnimationFrame(this.loop)
  }

  destroy() {
    this.dead = true
    cancelAnimationFrame(this.raf)
    this.persist()
    this.hooks.onHud = () => {}
    window.removeEventListener("keydown", this.onKeyDown)
    window.removeEventListener("keyup", this.onKeyUp)
    window.removeEventListener("blur", this.onBlur)
    window.removeEventListener("pointerup", this.onPointerEnd)
    window.removeEventListener("pointercancel", this.onPointerEnd)
    document.removeEventListener("visibilitychange", this.onVis)
    window.removeEventListener("pointerdown", this.onAttract)
    this.mq.removeEventListener("change", this.onMq)
    this.sfx.close()
    if (window.__controlsTest) delete window.__controlsTest
    if (window.__galaxa) delete window.__galaxa
  }

  start() {
    if (this.mode === "gameover" && this.pickStage === this.stage) {
      this.continueRun()
      return
    }
    if (this.mode === "victory" && this.nameOn) this.commitName()
    const freshRun = this.mode === "victory"
    if (freshRun) this.pickStage = 1
    this.resetSwallow()
    for (const b of this.bullets) b.alive = false
    for (const p of this.particles) p.alive = false
    for (const p of this.popups) p.alive = false
    this.rescue = null
    this.gem = null
    this.prize = null
    this.finaleMorph = false
    this.revive = false
    this.weapon = "pulse"
    this.weaponT = 0
    this.shieldT = 0
    this.shieldFlash = 0
    this.tractorT = 0
    this.captureId = 0
    this.twinWeapon = "pulse"
    this.twinReward = false
    this.twinPhase = "off"
    this.twinScripted = false
    this.player = { x: W / 2, y: 166, alive: true, dual: this.twin, invuln: 0 }
    this.score = 0
    this.kills = 0
    this.bossesDown = 0
    this.ruinStep = 0
    this.runHigh = this.high
    this.lives = 3
    this.stage = this.pickStage
    this.pendingStage = null
    this.flow = "STAGE_ACTIVE"
    this.hyperdriveCompleted = false
    this.skyStage = this.pickStage
    this.syncSky()
    this.nextLife = 20000
    this.fireCd = 0
    this.muzzle = 0
    this.hitstop = 0
    this.trauma = 0
    this.combo = 0
    this.comboT = 0
    this.stageClean = true
    this.bossFought = false
    this.bossFall = 0
    this.titanRocks = []
    this.nameOn = false
    this.mode = "ready"
    this.bannerT = 1.12
    this.sfx.releaseMusic()
    this.sfx.prime(this.musicBed())
    try {
      this.sfx.unlock()
    } catch {
      /* sound must not block a new game */
    }
    this.diveClock = this.stage <= 4 ? 2.6 : 1.35
    this.spawnWave()
    this.resetBossState()
    this.hyperdriveActive = false
    this.say(`[STAGE] Stage ${this.stage} started`)
    this.say(`[BOSS] isBossStage(${this.stage}) = ${this.isBossStage()}`)
    this.sfx.stopTitle()
    this.sfx.startJingle()
    this.emit()
  }

  private continueRun() {
    if (this.nameOn) this.commitName()
    this.lives = 3
    this.player.alive = true
    this.player.dual = false
    this.player.x = W / 2
    this.player.y = 166
    this.player.invuln = 2.2
    this.pointerX = W / 2
    this.weapon = "pulse"
    this.weaponT = 0
    this.shieldT = 0
    this.tractorT = 0
    this.fireCd = 0
    for (const b of this.bullets) b.alive = false
    const living = this.enemies.some((e) => e.alive)
    this.armWave = !living
    this.mode = "ready"
    this.bannerT = 1.05
    this.revive = true
    this.diveClock = this.stage <= 4 ? 2.6 : 1.35
    this.say(`[CONTINUE] stage=${this.stage} resumed=${living}`)
    this.emit()
  }

  toTitle() {
    if (this.nameOn) this.commitName()
    this.resetSwallow()
    this.score = 0
    this.kills = 0
    this.bossesDown = 0
    this.stage = 1
    this.lives = 3
    this.pendingStage = null
    this.flow = "STAGE_ACTIVE"
    this.hyperdriveActive = false
    this.hyperdriveAuthorized = false
    this.hyperdriveCompleted = false
    this.enemies = []
    for (const b of this.bullets) b.alive = false
    for (const p of this.particles) p.alive = false
    this.resetBossState()
    this.bossFall = 0
    this.titanRocks = []
    this.ruinStep = 0
    this.nameOn = false
    this.wave = "swarm"
    this.skyStage = 1
    this.syncSky()
    this.player.alive = true
    this.player.x = W / 2
    this.mode = "title"
    this.sfx.releaseMusic()
    this.emit()
  }

  toggleShips() {
    if (this.nameOn || this.mode !== "title") return
    this.flipShips()
    this.emit()
  }

  shiftStage(dir: number) {
    if (this.nameOn) return
    if (this.mode !== "title" && this.mode !== "gameover" && this.mode !== "victory") return
    const next = clamp(this.pickStage + Math.sign(dir), 1, 35)
    if (next === this.pickStage) return
    this.pickStage = next
    try {
      this.sfx.unlock()
      this.sfx.shoot()
    } catch {
      /* a click must not block the picker */
    }
    this.emit()
  }

  attract() {
    if (this.mode !== "title") return
    try {
      this.sfx.unlock()
      this.sfx.playTitle()
    } catch {
      /* title music must not stop the screen */
    }
  }

  togglePause() {
    this.releaseHolds()
    const active = document.activeElement
    if (active instanceof HTMLElement) active.blur()
    if (this.mode === "victory") {
      this.toTitle()
      return
    }
    if (this.mode === "paused") {
      this.mode = this.pausedFrom
    } else if (this.mode === "playing" || this.mode === "ready" || this.mode === "bonus" || this.mode === "down") {
      this.pausedFrom = this.mode
      this.mode = "paused"
    }
    this.emit()
  }

  toggleSfx() {
    this.sfx.unlock()
    this.sfxOn = !this.sfxOn
    this.sfx.setSfx(this.sfxOn)
    this.emit()
    this.persist()
  }

  toggleMusic() {
    this.sfx.unlock()
    this.musicOn = !this.musicOn
    this.sfx.setMusic(this.musicOn)
    this.emit()
    this.persist()
  }

  private tickStage() {
    const up = this.down("ArrowUp") || this.down("KeyW")
    const down = this.down("ArrowDown") || this.down("KeyS")
    if (up && !this.pickUp) this.shiftStage(1)
    else if (down && !this.pickDown) this.shiftStage(-1)
    this.pickUp = up
    this.pickDown = down
  }

  private tickShips() {
    const left = this.down("KeyA") || this.down("ArrowLeft") || this.touchL || this.padX < -0.45
    const right = this.down("KeyD") || this.down("ArrowRight") || this.touchR || this.padX > 0.45
    if (left && !this.titleLeft) this.flipShips()
    else if (right && !this.titleRight) this.flipShips()
    this.titleLeft = left
    this.titleRight = right
  }

  private flipShips() {
    this.twin = !this.twin
    this.sfx.unlock()
    this.sfx.shoot()
    this.persist()
  }

  setHold(which: "left" | "right" | "fire", on: boolean) {
    try {
      this.sfx.unlock()
    } catch {
      /* sound must not block input */
    }
    if (on && which === "fire" && !this.nameOn && (this.mode === "title" || this.mode === "victory" || (this.mode === "gameover" && this.bannerT <= 0))) {
      this.start()
      return
    }
    if (which === "left") this.touchL = on
    if (which === "right") this.touchR = on
    if (which === "fire") this.touchF = on
  }

  tap() {
    try {
      this.sfx.unlock()
    } catch {
      /* sound must not block the start */
    }
    if (this.mode === "title" || (this.mode === "gameover" && this.bannerT <= 0)) this.start()
  }

  lockLetter() {
    if (!this.nameOn) return
    try {
      this.sfx.unlock()
      this.sfx.shoot()
    } catch {
      /* a tap must still lock the letter */
    }
    this.nameAt += 1
    if (this.nameAt >= 3) this.commitName()
    this.emit()
  }

  pointerDown(x: number, id = 1) {
    try {
      this.sfx.unlock()
    } catch {
      /* sound must not block the start */
    }
    if (this.nameOn) {
      this.pointerOn = true
      this.pointerId = id
      this.pointerAnchor = x
      this.nameStep = 0
      return
    }
    if (this.mode === "title" || (this.mode === "gameover" && this.bannerT <= 0)) {
      this.start()
    }
    if (this.mode === "playing" || this.mode === "ready") {
      this.pointerOn = true
      this.pointerId = id
      this.pointerAnchor = x
      this.pointerShip = this.player.x
      this.pointerAim = this.player.x
      this.pointerX = x
      this.pointerGrab = 0
    }
  }

  pointerGrabStick(x: number, id = 1) {
    this.pointerOn = true
    this.pointerId = id
    this.pointerAnchor = x
    this.pointerShip = this.player.x
    this.pointerAim = this.player.x
    this.pointerX = x
    this.pointerGrab = this.time
  }

  pointerPlace(x: number, id = 1) {
    if (this.nameOn) return
    if (this.mode !== "playing" && this.mode !== "ready") return
    try {
      this.sfx.unlock()
    } catch {
      /* sound must not block steering */
    }
    if (!this.pointerOn || this.pointerId !== id) {
      this.pointerGrabStick(x, id)
      return
    }
    let dx = x - this.pointerAnchor
    if (this.time - this.pointerGrab < 0.05 && Math.abs(dx) > 10) {
      this.pointerAnchor = x
      this.pointerAim = this.pointerShip
      return
    }
    if (Math.abs(dx) <= 6) dx = 0
    const half = this.player.dual ? 18 : 8
    this.pointerAim = clamp(this.pointerShip + dx * 1.12, half, W - half)
  }

  pointerMove(x: number, id = 1) {
    if (!this.pointerOn || id !== this.pointerId) return
    if (this.nameOn) {
      const step = Math.trunc((x - this.pointerAnchor) / 14)
      while (this.nameStep < step) {
        this.nameStep += 1
        this.cycleName(1)
      }
      while (this.nameStep > step) {
        this.nameStep -= 1
        this.cycleName(-1)
      }
      return
    }
    this.pointerX = x
    let dx = x - this.pointerAnchor
    const dead = 8
    if (Math.abs(dx) <= dead) dx = 0
    else dx -= Math.sign(dx) * dead
    this.pointerAim = this.pointerShip + dx * 0.75
  }

  pointerUp(id = 1) {
    if (id !== this.pointerId) return
    this.pointerOn = false
    this.pointerId = -1
  }

  private releaseHolds() {
    this.touchL = false
    this.touchR = false
    this.touchF = false
    this.pointerOn = false
    this.pointerId = -1
  }

  private loop = (now: number) => {
    if (this.dead) return
    try {
      const dt = Math.min(0.1, (now - this.last) / 1000)
      this.last = now
      this.acc += dt
      let guard = 0
      while (this.acc >= STEP && guard < 6) {
        this.tick(STEP)
        this.acc -= STEP
        guard++
      }
      this.syncMusic()
      this.draw()
    } catch (err) {
      const msg = err instanceof Error ? err.message : "frame failed"
      if (msg !== this.frameFault) {
        this.frameFault = msg
        this.fault(msg)
      }
    }
    this.raf = requestAnimationFrame(this.loop)
  }

  private tick(dt: number) {
    this.time += dt
    this.trauma = this.reduced ? 0 : Math.max(0, this.trauma - dt * 1.7)
    if (this.solarWarn > 0) this.solarWarn = Math.max(0, this.solarWarn - dt)
    this.pollPad()

    if (this.hitstop > 0 && (this.mode === "playing" || this.mode === "down")) {
      this.hitstop -= dt
      this.updateParticles(dt * 0.15)
      this.updatePopups(dt)
      this.emit()
      return
    }

    this.updateStars(dt)
    if (this.mode !== "title") this.updateDecor(dt)
    this.updateParticles(dt)
    this.updatePopups(dt)
    if (this.muzzle > 0) this.muzzle = Math.max(0, this.muzzle - dt)

    if (this.mode === "title" || this.mode === "paused") {
      if (this.mode === "title") {
        this.tickShips()
        this.tickStage()
      }
      this.emit()
      return
    }
    if (this.mode === "playing" || this.mode === "ready" || this.mode === "finale" || this.mode === "down") {
      this.phoenixClock += dt
      this.leviClock += dt
      const jawTarget =
        this.bossPattern === 4 && (this.bossPose === "attack" || this.bossWind > 0 || this.bossAct === "glaze" || this.bossAct === "ice")
          ? 3
          : (Math.sin(this.leviClock * 1.2) + 1) * 1.1
      this.leviJawAnim += (jawTarget - this.leviJawAnim) * Math.min(1, dt * 7)
      this.leviSway += (Math.sin(this.leviClock * 0.45) - this.leviSway) * Math.min(1, dt * 1.4)
      for (let row = 0; row < this.leviRows.length; row++) {
        const along = row / (this.leviRows.length - 1)
        const target = Math.sin(this.leviClock * 0.5 - along * 2.2) * (0.3 + along * 0.85) + this.leviSway * along * 0.7
        const prev = this.leviRows[row] ?? 0
        this.leviRows[row] = prev + (target - prev) * Math.min(1, dt * 1.8)
      }
    }
    if (this.mode === "gameover") {
      this.bannerT = Math.max(0, this.bannerT - dt)
      if (this.nameOn) this.tickName()
      else this.tickStage()
      this.emit()
      return
    }
    if (this.mode === "victory") {
      this.tickEnding(dt)
      if (this.nameOn) this.tickName()
      else if (this.victoryT > 8) {
        this.pickStage = 1
        this.start()
        return
      }
      this.emit()
      return
    }
    if (this.mode === "capture") {
      this.captureT += dt
      if (this.twinScripted) {
        const boss = this.enemies.find((e) => e.id === this.captureId)
        if (boss) {
          boss.y = Math.max(34, boss.y - 130 * dt)
          boss.x += (W / 2 - boss.x) * Math.min(1, dt * 4)
        }
      }
      if (this.captureT >= 0.9) this.finishCapture()
      this.emit()
      return
    }
    if (this.mode === "down") {
      this.bannerT -= dt
      if (this.bannerT <= 0) this.afterDown()
      this.emit()
      return
    }
    if (this.mode === "bonus") {
      this.bannerT -= dt
      if (this.bannerT <= 0) this.beginReady()
      this.emit()
      return
    }
    if (this.mode === "arrive") {
      this.bannerT -= dt
      if (this.bannerT <= 0) this.commitArrival()
      this.emit()
      return
    }
    if (this.mode === "finale") {
      this.tickFinale(dt)
      this.emit()
      return
    }
    if (this.mode === "warp") {
      this.tickWarp(dt)
      this.emit()
      return
    }

    this.steerPlayer(dt, this.mode === "playing")

    if (this.mode === "ready") {
      const mega = this.wave === "boss" ? this.enemies.find((e) => e.alive && e.kind === "mega") : undefined
      if (mega) this.updateMega(mega, dt)
      this.bannerT -= dt
      if (this.bannerT <= 0) {
        if (this.armWave) {
          this.armWave = false
          if (!this.enemies.some((e) => e.alive && e.kind === "mega")) this.spawnWave()
          if (this.flow === "STAGE_INITIALIZING") this.go("STAGE_ACTIVE")
        }
        const mega = this.enemies.find((e) => e.alive && e.kind === "mega")
        if (mega && this.bossState === "BOSS_WARNING") this.bossState = "BOSS_INTRO"
        if (this.wave === "boss") this.clearPlayerShots()
        this.mode = "playing"
        if (this.revive) this.sfx.releaseMusic()
        this.revive = false
        this.diveClock = this.stage <= 4 ? 0.45 : 0.9
      }
      this.emit()
      return
    }

    this.updateBullets(dt)
    this.updateFuses(dt)
    this.updateEnemies(dt)
    this.updateRescue(dt)
    this.updateGem(dt)
    this.collide()
    if (this.mode !== "playing") {
      this.emit()
      return
    }
    if (this.weapon !== "pulse") {
      this.weaponT -= dt
      if (this.weaponT <= 0) {
        this.weapon = "pulse"
        this.weaponT = 0
      }
    }
    if (this.shieldT > 0) this.shieldT = Math.max(0, this.shieldT - dt)
    if (this.shieldFlash > 0) this.shieldFlash = Math.max(0, this.shieldFlash - dt)
    if (this.tractorT > 0 && !this.gem?.alive) this.tractorT = Math.max(0, this.tractorT - dt)
    this.tickHeat(dt)
    this.updateCoolant(dt)
    if (this.player.invuln > 0) this.player.invuln -= dt
    if (this.nearCd > 0) this.nearCd -= dt
    if (this.comboT > 0) {
      this.comboT -= dt
      if (this.comboT <= 0) this.combo = 0
    }
    if (this.wave === "dance") {
      this.danceT -= dt
      this.danceAge += dt
      if (this.danceT <= 0) {
        this.onClear()
        this.emit()
        return
      }
    } else if (this.wave !== "boss") {
      this.diveClock -= dt
      if (this.diveClock <= 0) {
        const launched = this.scheduleDive()
        this.diveClock = launched ? this.diveInterval() : 0.35
      }
      this.maybeRelief()
    }
    if (this.bossFall > 0) {
      this.bossFall -= dt
      if (this.isFinalStage()) this.tickFinalRuin()
      if (!this.isFinalStage()) this.bump(0.04)
      if (this.bossPattern === 7 && this.stage === 30) {
        for (const rock of this.titanRocks) {
          if (rock.life <= 0) continue
          rock.vy += 36 * dt
          rock.x += rock.vx * dt
          rock.y += rock.vy * dt
          rock.life -= dt
        }
      } else if (Math.random() < 0.55) this.firework(this.bossX + (Math.random() - 0.5) * 24, this.bossY + (Math.random() - 0.5) * 12, "#ffb000", Math.random() < 0.35)
      if (this.bossFall <= 0) {
        this.titanRocks = []
        this.onClear()
      }
    } else if (this.player.alive && this.enemies.length > 0 && this.enemies.every((e) => !e.alive)) {
      this.onClear()
    }
    this.emit()
  }

  private steerPlayer(dt: number, canFire: boolean) {
    const prev = this.player.x
    let move = 0
    if (this.steer !== null) {
      move = clamp(-this.steer, -1, 1)
    } else {
      if (this.down("KeyA") || this.down("ArrowLeft") || this.touchL) move -= 1
      if (this.down("KeyD") || this.down("ArrowRight") || this.touchR) move += 1
      if (this.padX < -0.2) move -= 1
      else if (this.padX > 0.2) move += 1
      move = clamp(move, -1, 1)
    }
    if (move !== 0) {
      this.player.x += move * SPEED * dt
    } else if (this.pointerOn && this.steer === null && !this.injected) {
      const err = this.pointerAim - this.player.x
      const rate = 42 + Math.min(90, Math.abs(err) * 3)
      const k = 1 - Math.exp(-dt * rate)
      const next = this.player.x + err * k
      this.player.x = Math.abs(err) < 0.4 ? this.pointerAim : next
    }
    const half = this.player.dual ? 18 : this.weapon === "pulse" || this.weapon === "lance" ? 8 : 10
    this.player.x = clamp(this.player.x, half, W - half)
    this.vx = (this.player.x - prev) / dt
    if (this.fireCd > 0) this.fireCd -= dt
    const fire = canFire && (this.down("Space") || this.down("KeyZ") || this.down("KeyJ") || this.touchF || this.padFire)
    if (fire && this.fireCd <= 0 && this.player.alive) this.tryFire()
  }

  private tryFire() {
    const weapon = this.weapon
    let alive = 0
    for (const b of this.bullets) if (b.alive && b.friendly) alive++
    const dual = this.player.dual
    if (weapon === "lance") {
      let lances = 0
      for (const b of this.bullets) if (b.alive && b.friendly && b.pierce) lances++
      const dualShot = dual && lances <= 1
      if (lances >= 3) return
      this.arm(this.player.x + (dualShot ? -6 : 0), this.player.y - 10, 0, -240, "lance", true)
      if (dualShot) this.arm(this.player.x + 6, this.player.y - 10, 0, -240, "lance", true)
      this.fireCd = 0.38
    } else if (weapon === "spread") {
      const volley = [
        { ox: dual ? -12 : -8, vx: -34, vy: -142 },
        { ox: 0, vx: 0, vy: -160 },
        { ox: dual ? 12 : 8, vx: 34, vy: -142 },
      ]
      if (alive + volley.length > 6) return
      for (const shot of volley) this.arm(this.player.x + shot.ox, this.player.y - 6, shot.vx, shot.vy, "spread")
      this.fireCd = 0.26
    } else if (weapon === "rapid") {
      const volley = dual ? 2 : 1
      if (alive + volley > (dual ? 8 : 5)) return
      const offsets = dual ? [-6, 6] : [0]
      for (const ox of offsets) this.arm(this.player.x + ox, this.player.y - 6, 0, -190, "rapid")
      this.fireCd = 0.07
    } else {
      const volley = dual ? 2 : 1
      if (alive + volley > (dual ? 4 : 2)) return
      const offsets = dual ? [-7, 7] : [0]
      for (const ox of offsets) this.arm(this.player.x + ox, this.player.y - 6, 0, -158, "pulse")
      this.fireCd = 0.16
    }
    this.muzzle = weapon === "lance" ? 0.09 : 0.07
    if (weapon === "lance") this.sfx.lance()
    else this.sfx.shoot()
  }

  private arm(x: number, y: number, vx: number, vy: number, style: Weapon, pierce = false) {
    const b = this.allocBullet()
    if (!b) return
    b.alive = true
    b.friendly = true
    b.x = x
    b.y = y
    b.vx = vx
    b.vy = vy
    b.pierce = pierce
    b.style = style
    b.hits.length = 0
    b.hunt = 0
  }

  private down(code: string) {
    if (this.injected) return this.injected.has(code)
    return this.keys.has(code)
  }

  private pollPad() {
    const pads = navigator.getGamepads?.()
    if (!pads) return
    let ax = 0
    let fire = false
    let start = false
    let left = false
    let right = false
    let found = false
    for (const pad of pads) {
      if (!pad) continue
      found = true
      ax = pad.axes[0] ?? 0
      fire = !!(pad.buttons[0]?.pressed || pad.buttons[7]?.pressed)
      start = !!pad.buttons[9]?.pressed
      left = !!pad.buttons[14]?.pressed
      right = !!pad.buttons[15]?.pressed
      break
    }
    if (!found) {
      this.padX = 0
      this.padFire = false
      return
    }
    if (Math.abs(ax) < 0.2) ax = 0
    if (left) ax = -1
    if (right) ax = 1
    this.padX = ax
    this.padFire = fire
    if (start && !this.padStartWas && !this.nameOn) {
      this.sfx.unlock()
      if (this.mode === "title" || (this.mode === "gameover" && this.bannerT <= 0)) this.start()
      else this.togglePause()
    }
    this.padStartWas = start
  }

  private say(line: string) {
    this.notes.push(line)
    if (this.notes.length > 200) this.notes.shift()
    if (line.startsWith("[ERROR]") || line.startsWith("[BLOCKED") || line.startsWith("[INVALID")) console.error(line)
    else if (this.trace) console.log(line)
  }

  private go(next: Flow) {
    if (!FLOW_NEXT[this.flow].includes(next)) {
      this.say(`[INVALID STATE TRANSITION] ${this.flow} → ${next}`)
      return false
    }
    this.say(`[FLOW] ${this.flow} → ${next}`)
    this.flow = next
    return true
  }

  private blockStage(requested: number, reason: string) {
    this.say(`[BLOCKED STAGE CHANGE] oldStage: ${this.stage} requestedStage: ${requested} reason: ${reason} currentState: ${this.flow}`)
  }

  private blockHyperdrive(reason: string) {
    this.say(`[BLOCKED HYPERDRIVE] stage: ${this.stage} reason: ${reason}`)
  }

  private loadEnvironmentForStage(stage: number) {
    this.skyStage = stage
    this.syncSky()
  }

  private fault(msg: string) {
    this.say(`[ERROR] ${msg}`)
  }

  private resetBossState() {
    this.bossFought = false
    this.bossFall = 0
    this.titanRocks = []
    this.bossAdds = false
    this.bossEntered = false
    this.bossMercy = 0
    this.voidBirth = false
    this.broodBirth = false
    this.voidScale = 1
    this.voidClock = 0
    this.bossTier = 1
    this.bossDefeatProcessed = false
    this.bossWarningShown = false
    this.bossState = "NO_BOSS"
    this.eruptT = 0
    this.eruptPlayed = false
    this.eruptHit = false
    this.eruptFace = false
    this.eruptCrown = false
    this.hyperdriveAuthorized = false
    this.warpPermit = false
    this.twinPhase = "off"
    this.twinScripted = false
    this.twinReward = false
  }

  private spawnWave() {
    if (this.enemies.some((e) => e.alive && e.kind === "mega")) {
      this.say(`[BOSS SPAWN FAILURE] stage ${this.stage} kept, clearEnemies refused`)
      return
    }
    if (this.mode === "warp" || this.mode === "arrive" || this.mode === "finale" || this.mode === "bonus") {
      this.say(`[GALAXA] ERROR spawn refused during ${this.mode} while stage ${this.stage} is still current`)
      return
    }
    this.wave = "swarm"
    this.reliefSent = false
    this.swept = false
    const pace = this.stage <= 3 ? 1.25 : this.stage <= 6 ? 1.35 : this.stage <= 10 ? 1.25 : Math.max(0.72, 1.08 - (this.stage - 5) * 0.03)
    const calm = this.calm()
    const plan = this.wavePlan()
    const shaped = plan.style !== "column" && plan.style !== "pincer" && plan.style !== "drop" && plan.style !== "rise" && plan.style !== "pass"
    if (!plan.pass && !shaped) plan.spots = this.seedPods(plan.spots)
    this.enterStyle = plan.style
    const list: Enemy[] = []
    plan.spots.forEach((spot, index) => {
      const shapedX = spot.x
      const fromLeft = shapedX !== undefined ? shapedX < W / 2 : spot.col < 2
      const passFromLeft = index % 2 === 0
      const order =
        plan.style === "vee"
          ? spot.row * 2 + ((shapedX ?? 0) > W / 2 ? 0.7 : 0)
          : plan.style === "cross"
            ? spot.kind === "boss"
              ? 2.4
              : spot.row
            : plan.style === "drop"
              ? Math.floor(index / 2)
              : plan.style === "pincer"
                ? fromLeft
                  ? spot.row
                  : 6 + spot.row
                : index
      list.push(
        this.makeEnemy({
          id: index + 1,
          kind: spot.kind,
          tint:
            spot.kind === "boss"
              ? "cyan"
              : spot.kind === "pod" || spot.kind === "bee"
                ? "gold"
                : spot.side
                  ? spot.side > 0
                    ? "red"
                    : "blue"
                  : spot.row % 2 === 0
                    ? "red"
                    : "blue",
          col: spot.col,
          row: spot.row,
          state: plan.pass ? "dive" : "wait",
          x: plan.pass ? (passFromLeft ? -16 : W + 16) : fromLeft ? -16 : W + 16,
          y: plan.pass ? 30 + spot.row * 18 : -16,
          enterDelay: order * 0.18 * pace,
          diveDelay: plan.pass ? index * 0.22 * pace : 0,
          diveSide: spot.side ?? (plan.pass ? (passFromLeft ? 1 : -1) : fromLeft ? -1 : 1),
          diveDur: 2.6 * calm,
          originX: plan.pass ? (passFromLeft ? -16 : W + 16) : 0,
          originY: plan.pass ? 30 + spot.row * 18 : 0,
          onePass: plan.pass,
          pattern: plan.pass ? 4 : 0,
          markX: shapedX ?? -1,
          markY: spot.y ?? -1,
          hp: this.durability(spot.kind, "gold", spot.row, spot.col),
          hpMax: this.durability(spot.kind, "gold", spot.row, spot.col),
        }),
      )
    })
    this.enemies = list
    this.bossState = "NO_BOSS"
    this.say(`[STAGE] ${this.stage} bossStage=${this.isBossStage()}`)
    this.say(`[STAGE START] currentStage = ${this.stage} isBossStage = ${this.isBossStage()}`)
    this.say(`[BOSS CHECK] stage=${this.stage} bossStage=${this.isBossStage()}`)
  }

  private wavePlan(): { spots: Spot[]; pass: boolean; style: EnterStyle } {
    const env = sectorFor(this.stage).env
    const beat = this.stage % 5
    if (beat === 0) return { style: this.guardStyle(env), pass: false, spots: this.guardSpots(env) }
    if (beat === 2 || beat === 3) return { style: this.shapeStyle(env, beat), pass: false, spots: this.shapeSpots(env, beat) }
    const pass = beat === 4 && env !== "sun" && env !== "magma"
    const style: EnterStyle = pass ? "pass" : env === "magma" ? "rise" : env === "sun" ? "loop" : env === "rocks" || env === "frost" || env === "war" ? "pincer" : "column"
    const spot = (col: number, row: number, kind: Kind) => ({ col, row, kind })
    if (env === "magma" && beat === 1) {
      return {
        style,
        pass: false,
        spots: [
          spot(1, 0, "boss"),
          spot(2, 0, "boss"),
          spot(0, 1, "butterfly"),
          spot(1, 1, "bee"),
          spot(2, 1, "bee"),
          spot(3, 1, "butterfly"),
          spot(0, 2, "bee"),
          spot(3, 2, "bee"),
        ],
      }
    }
    if (env === "magma" && beat === 4) {
      const spots = []
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 4; col++) {
          if (row === 2 && (col === 0 || col === 3)) continue
          spots.push(spot(col, row, row === 0 ? "butterfly" : row === 1 && (col === 1 || col === 2) ? "boss" : "bee"))
        }
      }
      return { spots, pass: false, style }
    }
    if (pass) {
      return {
        style,
        pass: true,
        spots: [0, 1, 2, 3, 4, 5].map((i) => spot(i % 3, Math.floor(i / 3), i < 2 ? "butterfly" : "bee")),
      }
    }
    if (beat === 1) {
      const spots = []
      for (let col = 0; col < 4; col++) {
        spots.push(spot(col, 0, col === 1 || col === 2 ? "boss" : "butterfly"))
        spots.push(spot(col, 1, "bee"))
      }
      return { spots, pass: false, style }
    }
    const spots = []
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) spots.push(spot(col, row, row === 0 ? "boss" : row === 1 ? "butterfly" : "bee"))
    }
    return { spots, pass: false, style }
  }

  private shapeStyle(env: EnvId, beat: number): EnterStyle {
    if (env === "planets") return beat === 2 ? "vee" : "cross"
    if (env === "rocks") return beat === 2 ? "ring" : "spiral"
    if (env === "war") return beat === 2 ? "arrow" : "twin"
    if (env === "grave") return beat === 2 ? "arc" : "diamond"
    if (env === "frost") return beat === 2 ? "stair" : "wall"
    if (env === "magma") return beat === 2 ? "lift" : "claw"
    return beat === 2 ? "burst" : "file"
  }

  private guardStyle(env: EnvId): EnterStyle {
    if (env === "planets") return "vee"
    if (env === "rocks") return "ring"
    if (env === "war") return "arrow"
    if (env === "grave") return "arc"
    if (env === "frost") return "wall"
    if (env === "magma") return "claw"
    return "file"
  }

  private shapeSpots(env: EnvId, beat: number) {
    const style = this.shapeStyle(env, beat)
    if (style === "vee" || style === "lift") return this.veeSpots()
    if (style === "cross") return this.crossSpots()
    if (style === "ring") return this.ringSpots(false)
    if (style === "spiral") return this.spiralSpots()
    if (style === "arrow") return this.arrowSpots(false)
    if (style === "twin") return this.twinSpots()
    if (style === "arc") return this.arcSpots(false)
    if (style === "diamond") return this.diamondSpots()
    if (style === "stair") return this.stairSpots()
    if (style === "wall") return this.wallSpots(false)
    if (style === "claw") return this.clawSpots(false)
    if (style === "burst") return this.burstSpots()
    return this.fileSpots(false)
  }

  private guardSpots(env: EnvId) {
    const style = this.guardStyle(env)
    if (style === "vee") return this.veeSpots().slice(0, 5)
    if (style === "ring") return this.ringSpots(true)
    if (style === "arrow") return this.arrowSpots(true)
    if (style === "arc") return this.arcSpots(true)
    if (style === "wall") return this.wallSpots(true)
    if (style === "claw") return this.clawSpots(true)
    return this.fileSpots(true)
  }

  private mark(col: number, row: number, kind: Kind, x: number, y: number, side = 0): Spot {
    return { col, row, kind, x: Math.round(x), y: Math.round(y), side }
  }

  private veeSpots() {
    const at = (col: number, row: number, kind: Kind, x: number, y: number, side = 0) => ({ col, row, kind, x, y, side })
    return [
      at(3, 0, "boss", 80, 26),
      at(2, 1, "butterfly", 58, 40, -1),
      at(4, 1, "butterfly", 102, 40, 1),
      at(1, 2, "bee", 36, 54),
      at(5, 2, "bee", 124, 54),
      at(0, 3, "pod", 16, 70),
      at(6, 3, "pod", 144, 70),
    ]
  }

  private crossSpots() {
    const at = (col: number, row: number, kind: Kind, x: number, y: number, side = 0) => ({ col, row, kind, x, y, side })
    return [
      at(3, 0, "boss", 80, 34),
      at(0, 1, "bee", 22, 28, 1),
      at(6, 1, "bee", 138, 28, -1),
      at(1, 2, "butterfly", 56, 44, 1),
      at(5, 2, "butterfly", 104, 44, -1),
      at(2, 3, "butterfly", 104, 62, 1),
      at(4, 3, "butterfly", 56, 62, -1),
      at(3, 4, "pod", 142, 80, 1),
      at(0, 4, "pod", 18, 80, -1),
    ]
  }

  private ringSpots(guard: boolean) {
    const spots = [this.mark(2, 2, "boss", 80, 34, 0)]
    const n = guard ? 5 : 6
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2
      const x = 80 + Math.cos(a) * 36
      const y = 42 + Math.sin(a) * 20
      const kind: Kind = !guard && i === n - 1 ? "pod" : i % 2 === 0 ? "butterfly" : "bee"
      const front = Math.sin(a) > 0.35
      spots.push(this.mark(i, front ? 0 : 1, kind, clamp(x, 18, 142), clamp(y, 22, 74), x < 80 ? -1 : 1))
    }
    return spots
  }

  private spiralSpots() {
    const spots: Spot[] = []
    for (let i = 0; i < 7; i++) {
      const t = i / 6
      const a = t * Math.PI * 2.2
      const r = 48 - t * 32
      const x = 80 + Math.cos(a) * r
      const y = 36 + Math.sin(a) * r * 0.5
      const kind: Kind = i === 3 ? "boss" : i === 6 ? "pod" : i % 2 ? "bee" : "butterfly"
      spots.push(this.mark(i, i, kind, clamp(x, 18, 142), clamp(y, 22, 76), x < 80 ? -1 : 1))
    }
    return spots
  }

  private arrowSpots(guard: boolean) {
    const full = [
      this.mark(2, 0, "boss", 80, 72, 0),
      this.mark(1, 1, "butterfly", 58, 54, -1),
      this.mark(3, 1, "butterfly", 102, 54, 1),
      this.mark(0, 2, "bee", 38, 38, -1),
      this.mark(4, 2, "bee", 122, 38, 1),
      this.mark(0, 3, "pod", 20, 24, -1),
      this.mark(4, 3, "pod", 140, 24, 1),
    ]
    return guard ? full.slice(0, 5) : full
  }

  private twinSpots() {
    const kinds: Kind[] = ["boss", "butterfly", "bee", "pod"]
    const spots: Spot[] = []
    kinds.forEach((kind, row) => {
      const y = 24 + row * 14
      spots.push(this.mark(0, row, kind, 36, y, -1))
      spots.push(this.mark(3, row, kind, 124, y, 1))
    })
    return spots
  }

  private arcSpots(guard: boolean) {
    const xs = guard ? [28, 56, 80, 104, 132] : [18, 42, 66, 94, 118, 142]
    const kinds: Kind[] = guard
      ? ["bee", "butterfly", "boss", "butterfly", "bee"]
      : ["pod", "bee", "butterfly", "boss", "butterfly", "pod"]
    return xs.map((x, i) => {
      const t = i / (xs.length - 1)
      const y = 66 - Math.sin(t * Math.PI) * 34
      return this.mark(i, y > 52 ? 0 : 1, kinds[i] ?? "bee", x, y, x < 80 ? -1 : 1)
    })
  }

  private diamondSpots() {
    return [
      this.mark(2, 1, "boss", 80, 46, 0),
      this.mark(2, 0, "pod", 80, 22, 0),
      this.mark(0, 0, "pod", 36, 46, -1),
      this.mark(4, 0, "pod", 124, 46, 1),
      this.mark(2, 0, "pod", 80, 70, 0),
      this.mark(1, 1, "butterfly", 58, 34, -1),
      this.mark(3, 1, "butterfly", 102, 34, 1),
      this.mark(1, 2, "bee", 58, 58, -1),
      this.mark(3, 2, "bee", 102, 58, 1),
    ]
  }

  private stairSpots() {
    const kinds: Kind[] = ["butterfly", "bee", "boss", "bee", "butterfly", "pod"]
    return kinds.map((kind, i) => this.mark(i, 5 - i, kind, 22 + i * 22, 22 + i * 10, i % 2 === 0 ? -1 : 1))
  }

  private wallSpots(guard: boolean) {
    const xs = guard ? [24, 52, 108, 136] : [16, 40, 64, 96, 120, 144]
    const spots = xs.map((x, i) =>
      this.mark(i, i === 0 || i === xs.length - 1 ? 0 : 1, i % 2 ? "bee" : "butterfly", x, 44, x < 80 ? -1 : 1),
    )
    spots.push(this.mark(2, 2, "boss", 80, 26, 0))
    return spots
  }

  private clawSpots(guard: boolean) {
    const left = [
      [20, 24],
      [40, 42],
      [58, 58],
      [72, 72],
    ]
    const right = [
      [140, 24],
      [120, 42],
      [102, 58],
      [88, 72],
    ]
    const kinds: Kind[] = ["butterfly", "bee", "bee", "pod"]
    const spots = [this.mark(2, 2, "boss", 80, 28, 0)]
    const n = guard ? 2 : 4
    for (let i = 0; i < n; i++) {
      const L = left[i] ?? [20, 24]
      const R = right[i] ?? [140, 24]
      const row = i === n - 1 ? 0 : 1
      spots.push(this.mark(0, row, kinds[i] ?? "bee", L[0], L[1], -1))
      spots.push(this.mark(4, row, kinds[i] ?? "bee", R[0], R[1], 1))
    }
    return spots
  }

  private burstSpots() {
    const spots = [this.mark(2, 2, "boss", 80, 40, 0)]
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i / 6) * Math.PI * 2
      const x = 80 + Math.cos(a) * 40
      const y = 42 + Math.sin(a) * 22
      const kind: Kind = i === 2 || i === 5 ? "pod" : i % 2 ? "bee" : "butterfly"
      spots.push(this.mark(i, 0, kind, clamp(x, 18, 142), clamp(y, 20, 74), x < 80 ? -1 : 1))
    }
    return spots
  }

  private fileSpots(guard: boolean) {
    const kinds: Kind[] = guard ? ["butterfly", "boss", "bee", "pod"] : ["butterfly", "bee", "boss", "bee", "butterfly", "pod"]
    return kinds.map((kind, i) => this.mark(2, i === 0 ? 0 : i, kind, 80, 22 + i * 12, i % 2 === 0 ? -1 : 1))
  }

  private seedPods(spots: { col: number; row: number; kind: Kind }[]) {
    if (this.stage < 2) return spots
    const next = spots.map((spot) => ({ ...spot }))
    const bees = next.filter((spot) => spot.kind === "bee").sort((a, b) => b.row - a.row || a.col - b.col)
    const left = bees.find((spot) => spot.col <= 1)
    const right = bees.find((spot) => spot.col >= 2 && spot !== left)
    if (left) left.kind = "pod"
    if (right) right.kind = "pod"
    else if (!left && bees[0]) bees[0].kind = "pod"
    return next
  }

  private durability(kind: Kind, tint: Tint, row: number, col: number) {
    if (kind === "pod") return 1
    const elite = (this.stage >= 6 && row === 2 && col === 2) || (this.stage >= 11 && row === 1 && col === 2)
    if (elite) return 3
    if (kind === "boss") return this.stage < 6 ? 2 : 3
    if (kind === "butterfly") return 2
    return 1
  }

  private isBossStage(stage = this.stage) {
    return stage > 0 && stage % 5 === 0
  }

  private isFinalStage(stage = this.stage) {
    return stage === 35
  }

  private bossLife() {
    if (this.isFinalStage()) return 40
    if (this.stage >= 30) return 32
    if (this.stage >= 25) return 30
    if (this.stage >= 20) return 28
    if (this.stage >= 15) return 26
    if (this.stage >= 10) return 24
    return 22
  }

  private spawnBoss() {
    if (!this.isBossStage()) {
      this.say(`[BOSS CREATE FAILED] stage = ${this.stage} reason = not a boss stage`)
      return false
    }
    this.say(`[BOSS CREATE START] stage = ${this.stage}`)
    const roster = this.bossFor(this.stage)
    const pattern = roster.pattern
    this.bossPattern = pattern
    this.bossName = roster.name
    if (this.stage === 30) this.bossName = "MOLTEN TITAN"
    if (this.stage === 10) this.bossName = "VOID DEVOURER"
    if (this.stage === 5) this.bossName = "VOIDWING"
    if (this.stage === 35) this.bossName = "PHOENIX"
    this.bossAdds = false
    const hp = this.bossLife()
    const tint = roster.tint
    this.enemies = [
      this.makeEnemy({
        id: 1,
        kind: "mega",
        tint,
        col: 2,
        row: 0,
        state: "mega",
        x: W / 2,
        y: this.stage === 30 ? -80 : this.stage === 10 ? HOLE_Y - 6 : this.stage === 20 ? -36 : -24,
        hp,
        hpMax: hp,
        pattern,
        originX: -1,
      }),
    ]
    this.bossEntered = false
    this.bossMercy = 0
    this.voidBirth = this.stage === 10
    this.broodBirth = this.stage === 20
    this.voidScale = this.stage === 10 ? 0.22 : 1
    this.voidClock = 0
    this.bossFall = 0
    this.titanRocks = []
    this.bossActT = 0
    this.bossLast = "center"
    this.bossAct = "sweep"
    this.bossWind = 0
    this.bossFlash = 0
    this.bossPose = "idle"
    this.bossTick = 0
    this.coreGap = 0
    this.eruptT = 0
    this.eruptPlayed = false
    this.eruptHit = false
    this.eruptFace = false
    this.eruptCrown = false
    this.clearPlayerShots()
    const boss = this.enemies.find((e) => e.alive && e.kind === "mega")
    if (!boss) {
      this.say(`[BOSS CREATE FAILED] stage = ${this.stage} reason = mega was not added`)
      this.say(`[BOSS SPAWN FAILURE] Stage progression blocked.`)
      return false
    }
    this.say(`[BOSS SPAWN] stage=${this.stage} boss=${roster.name} pattern=${pattern} created=true`)
    this.say(`[BOSS CREATE RESULT] stage = ${this.stage} success = true bossId = ${boss.id}`)
    this.sfx.warning()
    return true
  }

  private beginTwinSnatch() {
    this.twinScripted = true
    this.twinPhase = "approach"
    this.twinReward = false
    for (const b of this.bullets) b.alive = false
    this.armWave = false
    this.wave = "swarm"
    this.mode = "playing"
    this.bannerT = 0
    this.revive = false
    this.player.alive = true
    this.player.invuln = 0
    const x = clamp(this.player.x, 28, W - 28)
    this.enemies = [
      this.makeEnemy({
        id: 90,
        kind: "boss",
        tint: "cyan",
        col: 2,
        row: 0,
        state: "dive",
        x,
        y: 20,
        capture: true,
        t: 0.45,
        diveDur: 4,
        diveDelay: 0,
        originX: x,
        originY: 20,
        aimX: x,
        hp: 8,
        hpMax: 8,
      }),
    ]
    this.say(`[TWIN] boss snatch stage=${this.stage}`)
  }

  private bossFor(stage: number) {
    const n = Math.max(0, Math.floor(stage / 5) - 1)
    return BOSSES[n] ?? BOSSES[0]!
  }

  private spawnDance() {
    this.danceFlip = Math.random() < 0.5 ? -1 : 1
    this.danceLag = 0.92 + Math.random() * 0.16
    this.danceShift = Math.round((Math.random() - 0.5) * 8)
    this.danceAge = 0
    this.danceMark = -1
    this.danceT = DANCE_TOTAL / this.danceLag
    const list: Enemy[] = []
    for (let i = 0; i < DANCERS; i++) {
      const fromLeft = i % 2 === 0
      list.push(
        this.makeEnemy({
          id: i + 1,
          kind: "dancer",
          tint: i % 2 === 0 ? "red" : "blue",
          col: i,
          row: 0,
          state: "dance",
          x: fromLeft ? -16 : W + 16,
          y: 18 + (i % 4) * 16,
          originX: fromLeft ? -16 : W + 16,
          originY: 18 + (i % 4) * 16,
        }),
      )
    }
    this.enemies = list
  }

  private makeEnemy(
    partial: Pick<Enemy, "id" | "kind" | "tint" | "col" | "row" | "state" | "x" | "y"> & Partial<Enemy>,
  ): Enemy {
    return {
      t: 0,
      alive: true,
      enterDelay: 0,
      diveDelay: 0,
      diveSide: 1,
      diveDur: 3,
      originX: 0,
      originY: 0,
      aimX: W / 2,
      shotA: false,
      shotB: false,
      capture: false,
      holding: false,
      fuse: -1,
      hp: 1,
      hpMax: 1,
      hurt: 0,
      pattern: 0,
      onePass: false,
      core: 0,
      open: false,
      markX: -1,
      markY: -1,
      ...partial,
    }
  }

  private slot(e: Enemy) {
    if (e.markX >= 0) {
      const sway = Math.sin(this.time * 0.85) * 1.4
      return { x: clamp(e.markX + sway, 12, W - 12), y: e.markY }
    }
    const env = this.envId || sectorFor(this.stage).env
    const amp = Math.min(7, 3 + this.stage * 0.3)
    const breathe = Math.sin(this.time * 0.9 - e.row * 0.5) * amp
    let x = 32 + e.col * 24
    let y = 28 + e.row * 13
    if (env === "rocks") {
      x = 28 + e.col * 26
      y = 26 + e.row * 12 + Math.abs(e.col - 1.5) * 5
    } else if (env === "war") {
      x = 26 + e.col * 22 + e.row * 7
      y = 28 + e.row * 12
    } else if (env === "grave") {
      x = 30 + e.col * 24
      y = 24 + e.row * 12 + Math.abs(e.col - 1.5) * 6
    } else if (env === "frost") {
      x = 40 + e.col * 18
      y = 24 + e.row * 11
    } else if (env === "magma") {
      x = 24 + e.col * 30
      y = 22 + e.row * 12
    } else if (env === "sun") {
      x = 22 + e.col * 28
      y = 34 + e.row * 10
    } else if (e.col === 1 || e.col === 2) {
      y -= 4
    }
    return { x: clamp(x + breathe, 18, W - 18), y }
  }

  private sampleEnter(e: Enemy, u: number, slotX: number, slotY: number) {
    if (this.enterStyle === "vee") return this.sampleVee(e, u, slotX, slotY)
    if (this.enterStyle === "cross") return this.sampleCross(e, u, slotX, slotY)
    if (this.enterStyle === "pincer") return this.samplePincer(e, u, slotX, slotY)
    if (this.enterStyle === "drop") return this.sampleDrop(u, slotX, slotY, e.col)
    if (this.enterStyle === "rise") return this.sampleRise(u, slotX, slotY, e.col)
    if (this.enterStyle === "column") return this.sampleColumn(e, u, slotX, slotY)
    return this.sampleLoop(e, u, slotX, slotY)
  }

  private sampleLoop(e: Enemy, u: number, slotX: number, slotY: number) {
    const style = this.enterStyle
    const spin = e.diveSide < 0 ? 1 : -1
    let fromX = e.diveSide < 0 ? -22 : W + 22
    let fromY = slotY
    const turns = style === "spiral" ? 2 : 1
    if (e.diveSide === 0) {
      fromX = slotX
      fromY = -24
    } else if (style === "ring" || style === "burst") {
      fromX = slotX + (e.diveSide < 0 ? -40 : 40)
      fromY = -18
    } else if (style === "lift") {
      fromY = 156
    } else if (style === "arrow" || style === "file") {
      fromY = -18
    } else if (style === "claw" || style === "arc" || style === "stair") {
      fromY = Math.max(8, slotY - 24)
    }
    if (u < 0.72) {
      const k = u / 0.72
      const baseX = lerp(fromX, slotX, easeInOut(k))
      const baseY = lerp(fromY, slotY, style === "lift" ? k * k : k)
      const rad = Math.sin(k * Math.PI) * (turns === 2 ? 18 : 14)
      const ang = k * Math.PI * 2 * turns * spin
      return { x: baseX + Math.cos(ang) * rad, y: baseY + Math.sin(ang) * rad * 0.75 }
    }
    const k = easeInOut((u - 0.72) / 0.28)
    return { x: slotX, y: lerp(slotY + 4, slotY, k) }
  }

  private sampleVee(e: Enemy, u: number, slotX: number, slotY: number) {
    const center = e.kind === "boss"
    const left = slotX < W / 2
    const fromX = center ? W / 2 : left ? -18 : W + 18
    const fromY = center ? -20 : slotY + 28
    if (u < 0.62) {
      const k = easeInOut(u / 0.62)
      const bow = center ? 0 : Math.sin(k * Math.PI) * (left ? -16 : 16)
      return { x: lerp(fromX, slotX, k) + bow, y: lerp(fromY, slotY + 8, k) }
    }
    const k = easeInOut((u - 0.62) / 0.38)
    return { x: slotX, y: lerp(slotY + 8, slotY, k) }
  }

  private sampleCross(e: Enemy, u: number, slotX: number, slotY: number) {
    const fromX = e.diveSide > 0 ? -18 : e.diveSide < 0 ? W + 18 : W / 2
    const fromY = e.diveSide === 0 ? -22 : -14
    const k = easeInOut(Math.min(1, u))
    const bow = Math.sin(k * Math.PI) * 10 * (e.diveSide > 0 ? -1 : e.diveSide < 0 ? 1 : 0)
    return { x: lerp(fromX, slotX, k) + bow, y: lerp(fromY, slotY, k) }
  }

  private sampleColumn(e: Enemy, u: number, slotX: number, slotY: number) {
    const left = e.diveSide < 0
    const fromX = left ? -22 : W + 22
    const spin = left ? 1 : -1
    if (u < 0.7) {
      const k = u / 0.7
      const baseX = lerp(fromX, slotX, easeInOut(k))
      const baseY = lerp(slotY + 8, slotY, k)
      const rad = Math.sin(k * Math.PI) * 16
      const ang = k * Math.PI * 2 * spin
      return { x: baseX + Math.cos(ang) * rad, y: baseY + Math.sin(ang) * rad * 0.7 }
    }
    const k = easeInOut((u - 0.7) / 0.3)
    return { x: slotX, y: lerp(slotY + 4, slotY, k) }
  }

  private samplePincer(e: Enemy, u: number, slotX: number, slotY: number) {
    const left = e.diveSide < 0
    const sx = left ? -14 : W + 14
    const mid = W / 2 + (left ? -10 : 10)
    if (u < 0.42) {
      const k = u / 0.42
      return { x: lerp(sx, mid, k) + Math.sin(k * Math.PI * 2) * 12, y: lerp(-12, 72, k) }
    }
    const k = easeInOut((u - 0.42) / 0.58)
    return { x: lerp(mid, slotX, k), y: lerp(72, slotY, k) - Math.sin(k * Math.PI) * 8 }
  }

  private sampleDrop(u: number, slotX: number, slotY: number, _col: number) {
    if (u < 0.64) {
      const k = u / 0.64
      return { x: slotX + Math.sin(k * Math.PI * 2) * 16, y: lerp(-18, slotY + 14, k * k) }
    }
    const k = easeInOut((u - 0.64) / 0.36)
    return { x: slotX, y: lerp(slotY + 14, slotY, k) }
  }

  private sampleRise(u: number, slotX: number, slotY: number, col: number) {
    const vent = clamp(24 + col * 36, 22, W - 22)
    const sway = (col % 2 === 0 ? 1 : -1) * 8
    if (u < 0.7) {
      const k = u / 0.7
      const climb = k * k
      return {
        x: lerp(vent, slotX, climb) + Math.sin(k * Math.PI) * sway,
        y: lerp(152, slotY + 6, climb),
      }
    }
    const k = easeInOut((u - 0.7) / 0.3)
    return { x: slotX, y: lerp(slotY + 6, slotY, k) }
  }

  private sampleDive(e: Enemy, u: number) {
    if (e.pattern === 4) return this.samplePass(e, u)
    if (e.kind === "butterfly") return this.sampleWide(e, u)
    if (e.pattern === 1) return this.sampleCurve(e, u)
    if (e.pattern === 2) return this.sampleFake(e, u)
    const side = e.diveSide
    const amp = e.pattern === 3 ? 1.5 : 1
    const slot = this.slot(e)
    if (u < 0.22) {
      const k = u / 0.22
      return {
        x: e.originX + Math.sin(k * Math.PI) * 22 * side * amp,
        y: e.originY + k * k * 32,
      }
    }
    if (u < 0.74) {
      const k = (u - 0.22) / 0.52
      const y0 = e.originY + 32
      return {
        x: lerp(e.originX, e.aimX, k) + Math.sin(k * Math.PI) * 28 * side * amp,
        y: y0 + k * (H + 12 - y0),
      }
    }
    if (e.onePass) return { x: e.aimX, y: H + 28 }
    const k = clamp((u - 0.74) / 0.26, 0, 1)
    const eased = 1 - (1 - k) * (1 - k)
    return {
      x: lerp(e.aimX, slot.x, eased),
      y: lerp(-14, slot.y, eased),
    }
  }

  private samplePass(e: Enemy, u: number) {
    const fromLeft = e.diveSide > 0
    const line = 36 + e.row * 16
    return {
      x: lerp(fromLeft ? -18 : W + 18, fromLeft ? W + 22 : -22, u),
      y: line + Math.sin(u * Math.PI * 2) * 18,
    }
  }

  private sampleWide(e: Enemy, u: number) {
    const side = e.diveSide < 0 ? -1 : 1
    const slot = this.slot(e)
    if (u < 0.16) {
      const k = u / 0.16
      return {
        x: e.originX + Math.sin(k * Math.PI) * 12 * side,
        y: e.originY + k * k * 20,
      }
    }
    if (u < 0.76) {
      const k = (u - 0.16) / 0.6
      return {
        x: clamp(lerp(e.originX, e.aimX, k) + Math.sin(k * Math.PI * 2) * 48 * side, 8, W - 8),
        y: lerp(e.originY + 20, H + 6, k),
      }
    }
    const k = easeInOut(clamp((u - 0.76) / 0.24, 0, 1))
    return {
      x: lerp(clamp(e.aimX, 8, W - 8), slot.x, k),
      y: lerp(-16, slot.y, k),
    }
  }

  private sampleCurve(e: Enemy, u: number) {
    const side = e.diveSide
    const slot = this.slot(e)
    if (u < 0.72) {
      const k = u / 0.72
      return {
        x: clamp(e.originX + Math.sin(k * Math.PI * 2) * 30 * side, 12, W - 12),
        y: lerp(e.originY, H + 10, k),
      }
    }
    const k = easeInOut(clamp((u - 0.72) / 0.28, 0, 1))
    return {
      x: lerp(clamp(e.originX, 12, W - 12), slot.x, k),
      y: lerp(-14, slot.y, k),
    }
  }

  private sampleFake(e: Enemy, u: number) {
    const side = e.diveSide
    const slot = this.slot(e)
    const dip = Math.min(e.originY + 64, 108)
    if (u < 0.4) {
      const k = easeInOut(u / 0.4)
      return {
        x: e.originX + Math.sin(k * Math.PI) * 16 * side,
        y: lerp(e.originY, dip, k),
      }
    }
    const k = easeInOut(clamp((u - 0.4) / 0.6, 0, 1))
    return {
      x: lerp(e.originX + 14 * side, slot.x, k),
      y: lerp(dip, slot.y, k),
    }
  }

  private updateEnemies(dt: number) {
    const enterDur = this.stage <= 3 ? 1.45 : this.stage <= 6 ? 1.65 : Math.max(0.9, 1.55 - this.stage * 0.035)
    for (const e of this.enemies) {
      if (!e.alive || e.fuse >= 0) continue
      if (this.twinPhase === "dock" && e.holding) {
        const s = this.slot(e)
        const step = Math.min(1, dt * 1.7)
        e.state = "dive"
        e.x = lerp(e.x, s.x, step)
        e.y = lerp(e.y, s.y, step)
        if (Math.hypot(e.x - s.x, e.y - s.y) < 2.5) {
          this.twinX = s.x
          this.twinY = Math.max(28, s.y)
          this.activateTwin()
        }
        continue
      }
      if (this.twinScripted && e.capture && (this.twinPhase === "approach" || this.twinPhase === "grab")) {
        e.state = "dive"
        e.diveDelay = 0
        e.t = 0.45
        e.x += clamp((this.player.x - e.x) * 4, -140, 140) * dt
        e.y += 110 * dt
        if (Math.abs(e.x - this.player.x) < 10 && e.y > this.player.y - 30) {
          e.x = this.player.x
          e.y = Math.max(36, this.player.y - 16)
          this.twinPhase = "grab"
          this.beginCapture(e)
        }
        continue
      }
      if (e.hurt > 0) e.hurt -= dt
      if (e.kind === "mega") {
        this.updateMega(e, dt)
        continue
      }
      if (e.state === "dance") {
        this.updateDance(e, dt)
        continue
      }
      if (e.state === "wait") {
        e.enterDelay -= dt
        if (e.enterDelay <= 0) {
          e.state = "enter"
          e.t = 0
        }
        continue
      }
      if (e.state === "enter") {
        e.t += dt / enterDur
        const s = this.slot(e)
        const p = this.sampleEnter(e, Math.min(1, e.t), s.x, s.y)
        e.x = p.x
        e.y = p.y
        if (e.t >= 1) {
          e.state = "docked"
          e.x = s.x
          e.y = s.y
          if (e.kind === "boss") e.t = e.col * 0.42
        }
        continue
      }
      if (e.state === "docked") {
        const s = this.slot(e)
        e.x = s.x
        e.y = s.y
        if (e.kind === "boss" && !e.holding && !e.capture && this.player.alive && this.mode === "playing") {
          e.t += dt
          const gap = this.stage <= 4 ? 3.2 : Math.max(1.15, 1.95 - this.stage * 0.035)
          if (e.t >= gap) {
            e.t = 0
            this.enemyShoot(e)
          }
        }
        continue
      }
      if (e.diveDelay > 0) {
        e.diveDelay -= dt
        if (!e.onePass) {
          const s = this.slot(e)
          e.x = s.x
          e.y = s.y
        }
        if (e.diveDelay <= 0) {
          e.originX = e.x
          e.originY = e.y
          e.aimX = clamp(this.player.x, 18, W - 18)
          e.t = 0
          e.shotA = false
          e.shotB = false
        }
        continue
      }
      e.t += dt / e.diveDur
      if (e.t >= 1) {
        if (e.onePass) {
          e.alive = false
          continue
        }
        if (e.capture && (this.twinPhase === "approach" || this.twinPhase === "grab")) this.twinPhase = "off"
        e.state = "docked"
        e.capture = false
        const s = this.slot(e)
        e.x = s.x
        e.y = s.y
        if (e.kind === "boss") e.t = 0.5
        continue
      }
      const p = this.sampleDive(e, e.t)
      e.x = p.x
      e.y = p.y
      if (e.y > 132) e.x = clamp(e.x, 22, W - 22)
      const fake = e.pattern === 2
      if (!e.shotA && e.t > (fake ? 0.24 : 0.42)) {
        e.shotA = true
        this.enemyShoot(e)
      }
      if (!fake && !e.shotB && e.t > 0.72) {
        const second = e.kind === "boss" && this.stage >= 6 && !e.capture
        if (second) {
          e.shotB = true
          this.enemyShoot(e)
        }
      }
    }
  }

  private enemyShoot(e: Enemy) {
    let count = 0
    for (const b of this.bullets) if (b.alive && !b.friendly) count++
    const cap = 2 + Math.min(2, Math.floor(this.stage / 5))
    const dockedGun = e.kind === "boss" && e.state === "docked"
    if (count >= cap + (dockedGun ? 1 : 0)) return
    const b = this.allocBullet()
    if (!b) return
    let aim = this.player.x
    if (aim < 22) aim = 22
    else if (aim > W - 22) aim = W - 22
    const dx = aim - e.x
    const dy = Math.max(20, this.player.y - e.y)
    const len = Math.hypot(dx, dy) || 1
    const sp = this.stage <= 3 ? 16 : this.stage <= 6 ? 20 : this.stage <= 10 ? 26 : 30 + Math.min(5, Math.floor(this.stage / 2))
    b.alive = true
    b.friendly = false
    b.pierce = false
    b.style = "pulse"
    b.hits.length = 0
    b.hunt = 0
    b.x = e.x
    b.y = e.y + 5
    b.vx = (dx / len) * sp * (e.kind === "boss" ? 0.35 : 0.45)
    b.vy = Math.max(this.stage <= 3 ? 16 : this.stage <= 6 ? 22 : this.stage <= 10 ? 28 : 34, (dy / len) * sp)
    if (this.envId === "frost") {
      b.style = "ice"
      b.vx *= 0.55
      b.vy = Math.max(22, b.vy * 0.7)
    } else if (this.envId === "magma") {
      b.style = "magma"
      b.vx *= 0.35
      b.vy = Math.max(24, b.vy * 0.78)
    } else if (this.envId === "rocks") {
      b.vx += b.x < this.player.x ? 16 : -16
      const mate = this.allocBullet()
      if (mate) {
        mate.alive = true
        mate.friendly = false
        mate.pierce = false
        mate.style = "pulse"
        mate.hits.length = 0
        mate.hunt = 0
        mate.x = b.x
        mate.y = b.y
        mate.vx = -b.vx
        mate.vy = b.vy
      }
    }
    const voice = e.hpMax >= 5 ? "elite" : e.kind === "boss" ? "armor" : e.tint === "blue" ? "bug" : "bee"
    this.sfx.foe(voice)
  }

  private updateBullets(dt: number) {
    for (const b of this.bullets) {
      if (!b.alive) continue
      if (b.friendly && !this.player.alive) {
        b.alive = false
        continue
      }
      if (!b.friendly && b.style === "ring") {
        b.hunt += b.vx * dt
        b.y += b.vy * dt
        const ry = b.hunt * 0.92
        if (b.hunt > 118 || b.y + ry > H + 36) {
          if (!this.reduced) {
            const rim = Math.min(b.hunt, 72)
            for (let i = 0; i < 7; i++) {
              const a = b.arc + 0.7 + i * 0.78
              this.mote(
                clamp(b.x + Math.cos(a) * rim, 6, W - 6),
                clamp(b.y + Math.sin(a) * rim * 0.92, 6, H - 4),
                i % 2 === 0 ? "#ffd24a" : "#ff6a18",
              )
            }
          }
          b.alive = false
        }
        continue
      }
      if (!b.friendly && b.style === "drone" && b.hunt > 0) {
        b.hunt -= dt
        if (b.hunt <= 0 && this.player.alive) {
          const dx = this.player.x - b.x
          const dy = Math.max(24, this.player.y - b.y)
          const len = Math.hypot(dx, dy) || 1
          const sp = 52
          b.vx = (dx / len) * sp
          b.vy = Math.max(36, (dy / len) * sp)
          this.burst(b.x, b.y, "#ff78e4", 4)
        }
      }
      if (!b.friendly && b.style === "hunter" && b.hunt > 0 && this.player.alive) {
        b.hunt -= dt
        const dx = this.player.x - b.x
        const dy = Math.max(16, this.player.y - b.y)
        const len = Math.hypot(dx, dy) || 1
        const sp = 32
        b.vx += ((dx / len) * sp - b.vx) * 0.16
        b.vy += ((dy / len) * sp - b.vy) * 0.16
        if (b.hunt <= 0) {
          const lock = Math.hypot(b.vx, b.vy) || 1
          b.vx = (b.vx / lock) * sp
          b.vy = Math.max(24, (b.vy / lock) * sp)
        }
      }
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (!b.friendly && b.vy > 0 && (b.style === "pulse" || b.style === "ice" || b.style === "magma") && b.y > 136) {
        const edge = 18
        if (b.x < edge) b.x += (edge - b.x) * Math.min(1, dt * 8)
        else if (b.x > W - edge) b.x -= (b.x - (W - edge)) * Math.min(1, dt * 8)
      }
      if (!b.friendly && b.style === "glacier" && b.y >= H - 16) {
        this.glacierImpact(b.x, H - 18)
        b.alive = false
        continue
      }
      if (!b.friendly && b.style === "surge") {
        const clear = b.vx > 0 ? b.x - 46 > W : b.x + 46 < 0
        if (clear) b.alive = false
        else if (!this.reduced && Math.floor(this.time * 12) !== Math.floor((this.time - dt) * 12)) {
          const back = b.x + (b.vx > 0 ? -24 : 24)
          this.mote(back, b.y - 4 - (Math.floor(this.time * 12) % 6), "#d8f4ff")
        }
        continue
      }
      if (!b.friendly && !this.reduced && Math.floor(this.time * 14) !== Math.floor((this.time - dt) * 14)) {
        if (b.style === "acid") this.mote(b.x, b.y - 2, (Math.floor(this.time * 14) % 2 === 0) ? "#c6ff48" : "#3a7818")
        else if (b.style === "stinger") this.mote(b.x, b.y - 3, "#ff70e0")
        else if (b.style === "drone") this.mote(b.x, b.y, b.hunt > 0 ? "#7ee8d8" : "#ff78e4")
      }
      if (b.y < -8 || b.y > H + 8 || b.x < -8 || b.x > W + 8) {
        if (b.style === "acid") this.burst(clamp(b.x, 8, W - 8), clamp(b.y, 24, H - 24), "#7ad028", 8)
        if (b.style === "ice" && b.y > 8) this.iceBreak(clamp(b.x, 4, W - 4), Math.min(b.y, H - 4))
        if (b.style === "meteor") this.burst(clamp(b.x, 8, W - 8), clamp(b.y, 24, H - 24), "#ff5a12", 7)
        if (b.style === "quill" && !this.reduced) {
          this.mote(clamp(b.x, 4, W - 4), clamp(b.y, 8, H - 4), "#ffd24a")
          this.mote(clamp(b.x, 4, W - 4), clamp(b.y, 8, H - 4), "#ff6a18")
        }
        b.alive = false
      }
    }
  }

  private updateRescue(dt: number) {
    const r = this.rescue
    if (!r?.alive) return
    r.x += clamp(this.player.x - r.x, -40, 40) * dt
    r.y += 48 * dt
    if (
      this.player.alive &&
      Math.abs(r.x - this.player.x) < (this.player.dual ? 16 : 12) &&
      Math.abs(r.y - this.player.y) < 10
    ) {
      r.alive = false
      this.player.dual = true
      this.sfx.rescue()
      this.popup(this.player.x, this.player.y - 16, "DUAL")
      this.bump(0.3)
      return
    }
    if (r.y > H + 10) r.alive = false
  }

  private updateGem(dt: number) {
    const gem = this.gem
    if (!gem?.alive) return
    if (gem.kind === "bomb" && (this.wave === "boss" || this.enemies.some((e) => e.alive && e.kind === "mega"))) {
      gem.alive = false
      return
    }
    gem.t += dt
    if (this.tractorT > 0 && this.player.alive) {
      const dx = this.player.x - gem.x
      const dy = this.player.y - 6 - gem.y
      const len = Math.hypot(dx, dy) || 1
      const pull = 92
      gem.vx += ((dx / len) * pull - gem.vx) * Math.min(1, dt * 7)
      gem.vy += ((dy / len) * pull + 16 - gem.vy) * Math.min(1, dt * 7)
      gem.x += gem.vx * dt
      gem.y += gem.vy * dt
    } else {
      gem.vy = 32
      gem.y += gem.vy * dt
      gem.x += Math.sin(gem.t * 4) * 18 * dt
    }
    gem.x = clamp(gem.x, 8, W - 8)
    const reach = this.player.dual ? 16 : 11
    if (this.player.alive && Math.abs(gem.x - this.player.x) < reach && Math.abs(gem.y - this.player.y) < 10) {
      gem.alive = false
      this.takeGem(gem.kind)
      return
    }
    if (gem.y > H + 8) gem.alive = false
  }

  private tickHeat(_dt: number) {
    return
  }

  private updateCoolant(dt: number) {
    const drop = this.coolant
    if (!drop?.alive) return
    drop.t += dt
    drop.y += 26 * dt
    drop.x += Math.sin(drop.t * 3) * 14 * dt
    drop.x = clamp(drop.x, 8, W - 8)
    const reach = this.player.dual ? 16 : 11
    if (this.player.alive && Math.abs(drop.x - this.player.x) < reach && Math.abs(drop.y - this.player.y) < 10) {
      drop.alive = false
      this.heat = Math.max(0, this.heat - 38)
      this.popup(drop.x, drop.y - 8, "COOL", "#7ee0ff")
      this.sfx.powerup()
      return
    }
    if (drop.y > H + 8) drop.alive = false
  }

  private takeGem(kind: GemKind) {
    if (kind !== "tractor") this.tractorT = 0
    if (kind === "spread" || kind === "lance" || kind === "rapid") {
      this.weapon = kind
      this.weaponT = WEAPON_TIME
      this.popup(this.player.x, this.player.y - 16, kind.toUpperCase(), this.gemColor(kind))
      this.sfx.powerup()
      this.sfx.say(kind)
    } else if (kind === "shield") {
      this.shieldT = SHIELD_TIME
      this.shieldFlash = 0.22
      this.popup(this.player.x, this.player.y - 16, "SHIELD", "#f4f4f4")
      this.sfx.shield()
      this.sfx.say("shield")
    } else if (kind === "bomb") {
      if (this.wave === "boss" || this.enemies.some((e) => e.alive && e.kind === "mega")) return
      this.popup(this.player.x, this.player.y - 16, "BOMB", "#ffb000")
      this.sfx.bomb()
      this.sfx.say("bomb")
      this.detonate()
    } else {
      this.tractorT = TRACTOR_TIME
      this.popup(this.player.x, this.player.y - 16, "PULL", "#4a74ff")
      this.sfx.tractor()
      this.sfx.say("tractor")
    }
    this.bump(0.28)
  }

  private detonate() {
    if (this.wave === "boss" || this.enemies.some((e) => e.alive && e.kind === "mega")) return
    const targets = this.enemies.filter(
      (e) => e.alive && e.fuse < 0 && e.kind !== "mega" && e.state !== "wait" && e.y > -4 && e.y < H + 8 && !(this.twinScripted && e.capture),
    )
    targets.forEach((e, i) => {
      e.fuse = i * 0.042
    })
    for (const b of this.bullets) if (!b.friendly) b.alive = false
    if (!targets.length) this.firework(this.player.x, this.player.y - 28, "#ffb000", true)
    this.bump(0.7)
  }

  private updateFuses(dt: number) {
    for (const e of this.enemies) {
      if (!e.alive || e.fuse < 0) continue
      e.fuse -= dt
      if (e.fuse > 0) continue
      this.popFused(e)
    }
  }

  private popFused(e: Enemy) {
    if (e.kind === "mega") {
      e.fuse = -1
      if (e.alive) this.killEnemy(e, true)
      return
    }
    e.alive = false
    e.fuse = -1
    const base = this.enemyPoints(e)
    const color = e.kind === "pod" ? "#ffb000" : e.kind === "boss" ? "#3ee0ff" : e.tint === "blue" ? "#4a74ff" : e.tint === "red" ? "#ff4040" : "#f8c820"
    const gained = base + this.chainBonus()
    this.addScore(gained)
    this.popup(e.x, e.y - 2, String(gained), color)
    this.firework(e.x, e.y, color, e.kind === "boss")
    if (e.holding) this.releaseHold(e)
  }

  private dropGem(x: number, y: number, _force: boolean) {
    if (this.gem?.alive) return
    const bossUp = this.wave === "boss" || this.enemies.some((e) => e.alive && e.kind === "mega")
    const bag = bossUp ? GEM_BAG.filter((item) => item !== "bomb") : GEM_BAG
    let kind = bag[Math.floor(Math.random() * bag.length)] ?? "spread"
    if (kind === this.weapon) {
      const others = bag.filter((item) => item !== this.weapon)
      kind = others[Math.floor(Math.random() * others.length)] ?? "lance"
    }
    this.gem = { x, y, vx: 0, vy: 32, kind, alive: true, t: 0 }
  }

  private gemColor(kind: GemKind) {
    if (kind === "spread") return "#f8c820"
    if (kind === "lance") return "#3ee0ff"
    if (kind === "rapid") return "#ff4040"
    if (kind === "shield") return "#f4f4f4"
    if (kind === "bomb") return "#ffb000"
    return "#4a74ff"
  }

  private hitsLeviathan(e: Enemy, x: number, y: number) {
    if (Math.abs(x - e.x) <= 16 && Math.abs(y - e.y) <= 12) return true
    const dir = e.x < W * 0.45 ? 1 : -1
    const mouthX = e.x + dir * 14
    return Math.abs(x - mouthX) <= 12 && y >= e.y + 2 && y <= e.y + 30
  }

  private collide() {
    for (const b of this.bullets) {
      if (!b.alive || !b.friendly) continue
      if (!this.player.alive) {
        b.alive = false
        continue
      }
      for (const e of this.enemies) {
        if (!e.alive || e.state === "wait" || e.fuse >= 0) continue
        if (e.kind === "mega" && !this.bossEntered) continue
        const levi = e.kind === "mega" && e.pattern === 4
        const hw = e.kind === "mega" ? (e.pattern === 7 ? 26 : e.pattern === 5 ? 32 : 16) : e.kind === "boss" || e.kind === "pod" ? 8 : 6
        const hh = e.kind === "mega" ? (e.pattern === 7 ? 12 : e.pattern === 5 ? 22 : 10) : b.pierce ? 8 : 5
        const struck = levi ? this.hitsLeviathan(e, b.x, b.y) : Math.abs(b.x - e.x) <= hw && Math.abs(b.y - e.y) <= hh
        if (struck) {
          if (this.twinScripted && e.capture) {
            b.alive = !b.pierce
            if (!b.pierce) break
            continue
          }
          if (b.pierce) {
            if (b.hits.includes(e.id)) continue
            b.hits.push(e.id)
            this.hurtEnemy(e)
            if (b.hits.length >= 2 && b.hits.length <= 4) this.popup(b.x, b.y - 8, `PIERCE x${b.hits.length}`, "#3ee0ff")
            continue
          }
          b.alive = false
          this.hurtEnemy(e)
          break
        }
      }
    }
    if (!this.player.alive || this.player.invuln > 0 || this.mode !== "playing") return
    const phw = this.player.dual ? 13 : 6
    const shielded = this.shieldT > 0
    for (const b of this.bullets) {
      if (!b.alive || b.friendly) continue
      const feather = b.style === "orb" && this.bossPattern === 5
      const reachX = b.style === "meteor" ? 8 : b.style === "drone" ? 4 : 0
      const reachY = b.style === "meteor" ? 7 : b.style === "drone" ? 3 : 0
      let quillHit = false
      if (b.style === "quill") {
        const len = Math.hypot(b.vx, b.vy) || 1
        const ux = b.vx / len
        const uy = b.vy / len
        for (const s of [-1, 2, 4]) {
          if (Math.abs(b.x + ux * s - this.player.x) < phw + 1 && Math.abs(b.y + uy * s - this.player.y) < 5) quillHit = true
        }
      }
      let shardHit = false
      if (b.style === "shard") {
        const spin = b.arc + this.time * 0.9
        const c = Math.cos(spin)
        const s = Math.sin(spin)
        for (const ly of [-3, -1, 1, 3]) {
          const x = b.x - ly * s
          const y = b.y + ly * c
          if (Math.abs(x - this.player.x) < phw && Math.abs(y - this.player.y) < 5) shardHit = true
        }
      }
      let glacierHit = false
      if (b.style === "glacier") {
        const rock = Math.sin(this.time * 1.4 + b.arc) * 0.18
        const c = Math.cos(rock)
        const s = Math.sin(rock)
        for (const ly of [-6, -2, 2, 6]) {
          for (const lx of [-2, 0, 2]) {
            const x = b.x + lx * c - ly * s
            const y = b.y + lx * s + ly * c
            if (Math.abs(x - this.player.x) < phw && Math.abs(y - this.player.y) < 5) glacierHit = true
          }
        }
      }
      let surgeHit = false
      if (b.style === "surge") {
        for (const col of this.surgeCols(b)) {
          if (Math.abs(col.x - this.player.x) < phw + 1 && this.player.y + 4 > col.top && this.player.y - 4 < col.base) surgeHit = true
        }
      }
      if (b.style === "ring") {
        if (this.ringHitsPlayer(b, phw)) {
          b.alive = false
          if (shielded) {
            this.pingShield()
            continue
          }
          if (this.wave === "dance") {
            this.misstep()
            return
          }
          this.killPlayer()
          return
        }
        continue
      }
      const struck = b.style === "quill"
        ? quillHit
        : b.style === "shard"
          ? shardHit
          : b.style === "glacier"
            ? glacierHit
            : b.style === "surge"
              ? surgeHit
              : feather
          ? Math.abs(b.x - this.player.x) < 8 && Math.abs(b.y - this.player.y) < 8
          : Math.abs(b.x - this.player.x) < phw + reachX && Math.abs(b.y - this.player.y) < 6 + reachY
      if (struck) {
        if (b.style === "acid") this.burst(b.x, b.y, "#b6ff3a", 8)
        if (b.style === "ice" || b.style === "shard") this.iceBreak(b.x, b.y)
        if (b.style === "glacier") this.glacierImpact(b.x, b.y)
        if (b.style === "surge") this.iceBreak(b.x, b.y)
        if (b.style === "meteor") this.burst(b.x, b.y, "#ffb024", 8)
        b.alive = false
        if (shielded) {
          this.pingShield()
          continue
        }
        if (this.wave === "dance") {
          this.misstep()
          return
        }
        this.killPlayer()
        return
      }
      if (
        this.nearCd <= 0 &&
        !b.hits.length &&
        b.vy > 0 &&
        Math.abs(b.x - this.player.x) < phw + 8 &&
        Math.abs(b.x - this.player.x) >= phw &&
        Math.abs(b.y - this.player.y) < 5
      ) {
        b.hits.push(0)
        this.nearCd = 1.15
        this.addScore(100)
        this.popup(this.player.x, this.player.y - 14, "NEAR MISS")
      }
    }
    if (this.wave === "dance") {
      for (const e of this.enemies) {
        if (!e.alive || e.kind !== "dancer") continue
        if (Math.abs(e.x - this.player.x) < phw + 6 && Math.abs(e.y - this.player.y) < 8) {
          if (shielded) return
          this.misstep()
          return
        }
      }
      return
    }
    for (const e of this.enemies) {
      if (!e.alive || e.fuse >= 0 || e.state !== "dive" || e.diveDelay > 0 || e.y < 130) continue
      if (this.twinScripted && e.capture) continue
      const ew = e.kind === "boss" ? 7 : 5
      if (Math.abs(e.x - this.player.x) < phw + ew && Math.abs(e.y - this.player.y) < 8) {
        this.killEnemy(e, shielded)
        if (shielded) {
          this.pingShield()
          return
        }
        this.killPlayer()
        return
      }
    }
    for (const e of this.enemies) {
      if (!e.alive || e.kind !== "mega" || e.fuse >= 0) continue
      if (e.pattern !== 0 && e.pattern !== 1) continue
      if (e.y < 136) continue
      const ew = e.pattern === 1 ? 8 : 12
      if (Math.abs(e.x - this.player.x) < phw + ew && Math.abs(e.y - this.player.y) < 12) {
        if (shielded) {
          if (this.shieldFlash <= 0) this.pingShield()
          continue
        }
        this.killPlayer()
        return
      }
    }
    const phoenix = this.enemies.find((en) => en.alive && en.kind === "mega" && en.pattern === 5)
    if (phoenix && this.swoopThreat(phoenix)) {
      this.swoopHit = true
      if (shielded) {
        if (this.shieldFlash <= 0) this.pingShield()
      } else {
        this.killPlayer()
        return
      }
    }
    if (this.player.dual || shielded) return
    const held = this.enemies.some((e) => e.alive && e.holding) || !!this.rescue?.alive
    if (held) return
    for (const e of this.enemies) {
      if (!e.alive || e.fuse >= 0 || !e.capture || e.state !== "dive" || e.diveDelay > 0) continue
      if (e.t < 0.38 || e.t > 0.52) continue
      if (this.stage === 15 && (this.twinPhase === "approach" || this.twinPhase === "off")) this.twinPhase = "grab"
      if (Math.abs(this.player.x - e.x) < 7 && this.player.y > e.y + 2 && this.player.y < e.y + 58) {
        this.beginCapture(e)
        return
      }
    }
  }

  private hurtEnemy(e: Enemy) {
    if (!this.player.alive) return
    if (e.kind === "mega" && e.hp > 0) {
      if (e.hurt > 0.05) return
      const exposed = e.open && this.bossEntered
      e.hp -= exposed ? 2 : 1
      e.hurt = exposed ? 0.22 : 0.18
      if (e.pattern !== 5) {
        e.y = Math.max(18, e.y - (exposed ? 3 : 1))
        e.x += this.player.x < e.x ? 2 : -2
      }
      this.burst(e.x, e.y - 2, e.pattern === 7 ? "#ffb040" : e.pattern === 4 ? "#9ee7ff" : exposed ? "#fff0a0" : "#f4f4f4", exposed ? 10 : 4)
      if (exposed) {
        this.sfx.bossHit()
        if (e.pattern === 4) this.sfx.iceHit()
        if (this.isFinalStage()) this.sfx.finalHit()
        this.sfx.pulseMusic(0.82, 0.28)
      } else if (e.pattern === 4) this.sfx.iceHit()
      else this.sfx.bossTap()
      const tier = this.notePhase(e)
      this.hitstop = 0.045
      this.bump(exposed ? 0.34 : 0.12)
      if (tier >= 2 && !this.bossAdds && e.pattern !== 6 && e.pattern !== 7) {
        this.bossAdds = true
        this.spawnEscorts()
      }
      if (e.hp > 0) return
      this.killEnemy(e, true)
      return
    }
    if (e.hp > 1) {
      e.hp -= 1
      e.hurt = 0.16
      this.burst(e.x, e.y - 2, "#f4f4f4", e.kind === "mega" ? 8 : 5)
      if (e.kind === "mega") {
        this.sfx.bossHit()
        if (e.hp <= 2) this.sfx.screech()
      } else {
        this.sfx.explode(false)
      }
      this.hitstop = e.kind === "mega" ? 0.045 : 0.02
      this.bump(e.kind === "mega" ? 0.34 : 0.08)
      if (e.kind === "mega" && e.pattern !== 6 && !this.bossAdds && this.notePhase(e) >= 2) {
        this.bossAdds = true
        this.spawnEscorts()
      }
      return
    }
    this.killEnemy(e, true)
  }

  private misstep() {
    if (this.mode !== "playing") return
    this.breakChain()
    this.stageClean = false
    this.player.invuln = 2.2
    this.popup(this.player.x, this.player.y - 12, "LIFE KEPT")
    this.burst(this.player.x, this.player.y, "#f4f4f4", 12)
    this.sfx.playerDie()
    for (const b of this.bullets) b.alive = false
  }

  private killEnemy(e: Enemy, scored: boolean) {
    if (!e.alive || e.fuse >= 0) return
    e.alive = false
    if (scored) {
      const base = this.enemyPoints(e)
      const diving = e.kind !== "mega" && e.kind !== "dancer" && e.state !== "docked"
      const pts = e.holding || e.capture ? base * 4 : diving ? base * 2 : base
      const gained = pts + this.chainBonus()
      this.addScore(gained)
      if (e.kind !== "mega") this.kills += 1
      this.popup(e.x, e.y - 2, String(gained))
      if (e.kind === "boss" || e.kind === "mega" || (e.kind === "butterfly" && Math.random() < 0.62)) {
        this.dropGem(e.x, e.y, e.kind === "boss" || e.kind === "mega")
      }
    }
    const color =
      e.kind === "pod"
        ? "#ffb000"
        : e.kind === "boss" || e.kind === "mega"
          ? "#3ee0ff"
          : e.tint === "blue"
            ? "#4a74ff"
            : e.tint === "red"
              ? "#ff4040"
              : "#f8c820"
    const big = e.kind === "boss" || e.kind === "mega"
    this.burst(e.x, e.y, "#f4f4f4", big ? 12 : e.kind === "pod" ? 9 : e.kind === "butterfly" || e.kind === "dancer" ? 7 : 5)
    if (this.envId === "war" && !big) this.burst(e.x, e.y, "#ff8040", 4)
    this.firework(e.x, e.y, color, big)
    if (e.kind === "mega") {
      if (!this.isBossStage() || this.bossDefeatProcessed) {
        this.fault(`Unauthorized boss defeat stage=${this.stage} bossDefeatProcessed=${this.bossDefeatProcessed}`)
        return
      }
      this.bossDefeatProcessed = true
      this.bossesDown += 1
      this.pendingStage = this.isFinalStage() ? null : this.stage + 1
      this.bossState = "BOSS_DEFEATED"
      this.say(`[BOSS DEFEATED] stage=${this.stage}`)
      if (this.flow === "STAGE_ACTIVE") this.go("BOSS_WARNING")
      if (this.flow === "BOSS_WARNING") this.go("BOSS_ACTIVE")
      if (this.flow === "BOSS_ACTIVE") this.go("BOSS_DEFEATED")
      this.bossX = e.x
      this.bossY = e.y
      this.ruinStep = 0
      this.bossFall = e.pattern === 7 && this.stage === 30 ? 1.45 : this.isFinalStage() ? 3.2 : 1.05
      this.bossAct = "center"
      this.bossWind = 0
      this.cannonWave = 0
      for (const b of this.bullets) if (!b.friendly) b.alive = false
      this.say(`[BOSS] Boss defeated`)
      if (e.pattern === 7 && this.stage === 30) this.spawnTitanRocks(e.x)
      else {
        this.firework(e.x - 10, e.y + 2, "#ffb000", true)
        this.firework(e.x + 8, e.y - 2, "#ff4040", false)
        if (e.pattern === 7) {
          this.firework(e.x, e.y + 6, "#ffb024", true)
          this.firework(e.x - 16, e.y - 4, "#ff5a12", false)
        }
      }
      for (const other of this.enemies) if (other.onePass) other.alive = false
      this.sfx.bossHit()
      this.sfx.screech()
      if (e.pattern === 6) this.twinPhase = "done"
      if (e.pattern === 6) {
        this.cloneBeam = -1
        this.cloneBeamHot = false
      }
      if (e.pattern === 1) {
        this.voidGaze = -1
        this.voidGazeHot = false
      }
      if (e.pattern === 6 && this.twinReward && this.player.alive) {
        this.player.dual = true
        this.twinReward = false
        this.popup(this.player.x, this.player.y - 16, "DUAL")
        this.sfx.rescue()
      }
      if (this.isFinalStage()) this.sfx.finalBreak()
      this.sfx.pulseMusic(0.74, 0.7)
    } else if (scored && this.envId === "sun") {
      this.heat = 0
    }
    this.sfx.explode(big)
    this.hitstop = e.kind === "mega" ? 0.12 : e.kind === "boss" || e.kind === "pod" ? 0.06 : 0.03
    this.bump(e.kind === "mega" ? 1 : e.kind === "boss" ? 0.28 : e.kind === "pod" ? 0.12 : 0.05)
    if (e.kind === "pod" && scored) this.splitPod(e)
    if (e.capture && (this.twinPhase === "approach" || this.twinPhase === "grab")) this.twinPhase = "cancel"
    if (e.holding) this.releaseHold(e)
  }

  private enemyPoints(e: Enemy) {
    if (e.kind === "mega") return 1000
    if (e.kind === "boss") return 150
    if (e.kind === "pod") return 100
    if (e.kind === "dancer") return 100
    if (e.kind === "butterfly") return 80
    return 50
  }

  private splitPod(e: Enemy) {
    let id = e.id + 1
    for (const other of this.enemies) id = Math.max(id, other.id + 1)
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1
      const x = clamp(e.x + side * 10, 12, W - 12)
      this.enemies.push(
        this.makeEnemy({
          id: id + i,
          kind: "bee",
          tint: "gold",
          col: e.col,
          row: e.row,
          state: "dive",
          x,
          y: e.y,
          diveDelay: 0,
          diveSide: side,
          diveDur: Math.max(1.15, 1.6 - Math.min(0.35, this.stage * 0.015)),
          originX: x,
          originY: e.y,
          aimX: clamp(this.player.x + side * 18, 18, W - 18),
          pattern: 0,
          onePass: true,
          hp: 1,
          hpMax: 1,
          t: 0,
        }),
      )
    }
    this.burst(e.x - 6, e.y, "#ffb000", 6)
    this.burst(e.x + 6, e.y, "#fff6d2", 5)
  }

  private releaseHold(e: Enemy) {
    e.holding = false
    if (this.twinPhase === "dock" || this.twinPhase === "captured" || this.twinPhase === "grab") {
      this.cancelTwin()
      return
    }
    this.rescue = { x: e.x, y: e.y + 4, alive: true }
  }

  private cancelTwin() {
    if (this.twinPhase === "active" || this.twinPhase === "done" || this.twinPhase === "cancel") return
    const was = this.twinPhase
    this.twinPhase = "cancel"
    this.say(`[TWIN] cancelled from ${was}`)
    if (was === "captured" && this.mode === "capture") {
      this.mode = "playing"
      this.player.alive = true
      this.player.invuln = 1.4
      this.captureT = 0
    }
  }

  private activateTwin() {
    if (this.twinPhase !== "dock" || this.bossDefeatProcessed) return
    if (this.enemies.some((e) => e.alive && e.kind === "mega")) return
    const x = this.twinX
    const y = this.twinY
    this.twinPhase = "active"
    this.twinReward = true
    this.bossPattern = 6
    this.bossName = "EVIL CLONE"
    this.bossAdds = false
    this.bossTier = 1
    this.enemies = [
      this.makeEnemy({
        id: 1,
        kind: "mega",
        tint: "red",
        col: 2,
        row: 0,
        state: "mega",
        x,
        y,
        hp: this.bossLife(),
        hpMax: this.bossLife(),
        pattern: 6,
        t: 0,
      }),
    ]
    this.bossEntered = false
    this.bossMercy = 0
    this.bossFall = 0
    this.titanRocks = []
    this.bossActT = 0
    this.bossLast = "center"
    this.bossAct = "sweep"
    this.bossWind = 0
    this.bossFlash = 0.45
    this.bossPose = "idle"
    this.bossTick = 0
    this.wave = "boss"
    this.bossFought = true
    this.bossWarningShown = true
    this.bossState = "BOSS_WARNING"
    this.mode = "ready"
    this.bannerT = 1.2
    for (const b of this.bullets) if (!b.friendly) b.alive = false
    if (this.flow === "STAGE_ACTIVE") this.go("BOSS_WARNING")
    this.say(`[TWIN] active stage=${this.stage} weapon=${this.twinWeapon}`)
  }

  private trialStep(step: string) {
    const snap = () => {
      const mega = this.enemies.filter((e) => e.alive && e.kind === "mega")
      return JSON.stringify({
        step,
        phase: this.twinPhase,
        megas: mega.length,
        pattern: mega[0]?.pattern ?? null,
        weapon: this.twinWeapon,
        alive: this.player.alive,
        mode: this.mode,
        name: this.bossName,
      })
    }
    if (step === "boss" && this.isBossStage()) {
      this.spawnBoss()
      this.wave = "boss"
      this.mode = "playing"
      this.bannerT = 0
      return snap()
    }
    this.stage = 15
    this.flow = "STAGE_ACTIVE"
    this.bossDefeatProcessed = false
    this.bossFought = false
    this.wave = "swarm"
    this.mode = "playing"
    this.player.alive = true
    this.player.dual = false
    this.lives = 3
    this.twinPhase = "off"
    this.twinScripted = false
    this.twinReward = false
    this.twinWeapon = "pulse"
    this.enemies = []
    const bug = () =>
      this.makeEnemy({
        id: 7,
        kind: "boss",
        tint: "cyan",
        col: 2,
        row: 0,
        state: "dive",
        x: 70,
        y: 120,
        capture: true,
        t: 0.99,
        diveDur: 0.05,
        diveDelay: 0,
      })
    if (step === "miss") {
      this.enemies = [bug()]
      this.twinPhase = "grab"
      this.updateEnemies(0.2)
      return snap()
    }
    if (step === "killgrab") {
      const e = bug()
      this.enemies = [e]
      this.twinPhase = "grab"
      this.killEnemy(e, true)
      return snap()
    }
    if (step === "interrupt") {
      this.twinPhase = "captured"
      this.mode = "capture"
      this.player.alive = false
      this.cancelTwin()
      return snap()
    }
    if (step === "capture") {
      const e = bug()
      this.enemies = [e]
      this.twinPhase = "grab"
      this.weapon = "lance"
      this.beginCapture(e)
      return snap()
    }
    if (step === "dock" || step === "double") {
      const e = bug()
      this.enemies = [e]
      this.captureId = e.id
      this.twinPhase = "captured"
      this.twinWeapon = "spread"
      this.finishCapture()
      for (let i = 0; i < 80 && String(this.twinPhase) === "dock"; i++) this.updateEnemies(0.1)
      if (step === "double") {
        this.activateTwin()
        this.activateTwin()
      }
      return snap()
    }
    if (step === "preempt") {
      const e = bug()
      e.holding = true
      e.capture = false
      this.enemies = [e]
      this.twinPhase = "dock"
      this.killEnemy(e, true)
      return snap()
    }
    if (step === "boss") {
      this.spawnBoss()
      return snap()
    }
    if (step === "land") {
      this.stage = 15
      this.pendingStage = 16
      this.flow = "HYPERDRIVE_START"
      this.bossDefeatProcessed = true
      this.hyperdriveAuthorized = true
      this.hyperdriveActive = true
      this.hyperdriveCompleted = false
      this.warpPermit = true
      this.player.alive = true
      this.loadEnvironmentForStage(15)
      this.enemies = []
      this.beginWarp()
      return "land-started"
    }
    return snap()
  }

  private pingShield() {
    this.shieldFlash = 0.14
    this.burst(this.player.x, this.player.y - 2, "#3ee0ff", 6)
    this.sfx.shieldHit()
  }

  private killPlayer() {
    if (!this.player.alive || this.player.invuln > 0 || this.mode !== "playing") return
    this.player.alive = false
    this.clearPlayerShots()
    if (this.twinPhase === "dock" || this.twinPhase === "captured" || this.twinPhase === "grab") this.cancelTwin()
    this.player.dual = false
    this.twinReward = false
    this.weapon = "pulse"
    this.weaponT = 0
    this.shieldT = 0
    this.tractorT = 0
    this.fireCd = 999
    this.breakChain()
    this.stageClean = false
    this.firework(this.player.x, this.player.y, "#f4f4f4", true)
    this.firework(this.player.x - 6, this.player.y + 2, "#ffb000", false)
    this.burst(this.player.x, this.player.y, "#ff4040", 14)
    this.releaseHolds()
    this.sfx.playerDie()
    this.sfx.pinMusic(0.72)
    this.hitstop = 0.12
    this.bump(1)
    this.lives -= 1
    this.mode = "down"
    this.bannerT = this.lives > 0 ? DOWN_WAIT : 0.85
  }

  private beginCapture(boss: Enemy) {
    const twinGrab = this.stage === 15 && (this.twinPhase === "approach" || this.twinPhase === "grab")
    boss.capture = false
    this.mode = "capture"
    this.breakChain()
    this.stageClean = false
    this.captureT = 0
    this.captureId = boss.id
    this.captureFromX = this.player.x
    this.captureFromY = this.player.y
    if (twinGrab) {
      this.twinPhase = "captured"
      this.twinWeapon = this.weapon === "ice" ? "pulse" : this.weapon
      this.say(`[TWIN] captured weapon=${this.twinWeapon}`)
    }
    this.player.alive = false
    this.clearPlayerShots()
    this.sfx.capture()
    this.bump(0.35)
  }

  private finishCapture() {
    const boss = this.enemies.find((e) => e.id === this.captureId)
    if (this.twinPhase === "captured" && boss?.alive && this.stage === 15 && !this.bossDefeatProcessed) {
      const scripted = this.twinScripted
      boss.holding = true
      boss.capture = false
      boss.state = "dive"
      this.twinPhase = "dock"
      const s = this.slot(boss)
      this.twinX = scripted ? boss.x : s.x
      this.twinY = scripted ? Math.max(28, Math.min(48, boss.y)) : s.y
      if (!scripted) this.lives -= 1
      this.player.dual = false
      this.weapon = "pulse"
      this.weaponT = 0
      this.shieldT = 0
      this.tractorT = 0
      this.say(`[TWIN] docking${scripted ? " scripted" : ""}`)
      if (!scripted && this.lives <= 0) {
        this.twinPhase = "cancel"
        this.twinScripted = false
        this.enterGameOver()
        return
      }
      this.player.alive = true
      this.player.x = W / 2
      this.player.y = 166
      this.player.invuln = scripted ? 1.6 : 1.5
      this.mode = "playing"
      this.fireCd = 0.15
      if (scripted) {
        this.twinScripted = false
        this.activateTwin()
      }
      return
    }
    if (boss?.alive) {
      boss.holding = true
      boss.capture = false
      boss.state = "docked"
      const s = this.slot(boss)
      boss.x = s.x
      boss.y = s.y
    }
    this.lives -= 1
    this.player.dual = false
    this.weapon = "pulse"
    this.weaponT = 0
    this.shieldT = 0
    this.tractorT = 0
    if (this.lives <= 0) {
      this.enterGameOver()
      return
    }
    this.player.alive = false
    this.player.x = W / 2
    this.mode = "down"
    this.bannerT = this.lives > 0 ? DOWN_WAIT : 0.85
  }

  private afterDown() {
    if (this.lives <= 0) {
      this.enterGameOver()
      return
    }
    this.respawn()
    this.revive = true
    this.mode = "ready"
    this.bannerT = 1.45
  }

  private clearPlayerShots() {
    for (const b of this.bullets) if (b.friendly) b.alive = false
    this.say(`[GALAXA] PLAYER PROJECTILES CLEARED`)
  }

  private notePhase(e: Enemy) {
    const ratio = e.hpMax > 0 ? e.hp / e.hpMax : 1
    const mid = e.pattern === 5 ? 0.65 : 0.6
    const tier = ratio <= 0.3 ? 3 : ratio <= mid ? 2 : 1
    if (tier !== this.bossTier) {
      this.bossTier = tier
      if (tier === 2) {
        this.bossState = "BOSS_PHASE_2"
        this.bossFlash = 0.45
        this.hitstop = 0.2
        this.say(`[GALAXA] BOSS PHASE 2`)
        this.burst(e.x, e.y, e.pattern === 4 ? "#9ee7ff" : "#ffb000", e.pattern === 4 ? 8 : 12)
        if (e.pattern === 4) this.sfx.icePhase()
        else this.sfx.phase()
        this.sfx.pulseMusic(0.78, 0.45)
        this.bump(0.45)
      }
      if (tier === 3) {
        this.bossState = "BOSS_PHASE_3"
        this.bossFlash = 0.55
        this.hitstop = 0.24
        this.say(`[GALAXA] BOSS PHASE 3`)
        this.burst(e.x, e.y, e.pattern === 4 ? "#d8f4ff" : "#ff4040", e.pattern === 4 ? 8 : 14)
        this.firework(e.x, e.y, e.pattern === 4 ? "#9ee7ff" : "#ff4040", false)
        if (e.pattern === 4) this.sfx.icePhase()
        else this.sfx.phase()
        this.sfx.screech()
        if (this.isFinalStage()) this.sfx.critical()
        this.sfx.pulseMusic(0.74, 0.55)
        this.bump(0.7)
      }
    }
    return tier
  }

  private bossPhase(e: Enemy) {
    const ratio = e.hpMax > 0 ? e.hp / e.hpMax : 1
    const mid = e.pattern === 5 ? 0.65 : 0.6
    return ratio <= 0.3 ? 3 : ratio <= mid ? 2 : 1
  }

  private respawn() {
    this.player.x = W / 2
    this.player.alive = true
    this.player.dual = false
    this.player.invuln = 2.15
    this.pointerX = W / 2
    this.fireCd = 0
    for (const b of this.bullets) b.alive = false
  }

  private needsBoss() {
    return this.isBossStage()
  }

  private enterBoss() {
    this.say(`[BOSS ENCOUNTER] enterBoss()`)
    this.say(`[BOSS CHECK] stage=${this.stage} bossStage=${this.isBossStage()}`)
    if (this.gem?.kind === "bomb") this.gem.alive = false
    if (!this.isBossStage()) {
      this.say(`[BOSS CREATE FAILED] stage = ${this.stage} reason = not a boss stage`)
      return false
    }
    if (this.enemies.some((e) => e.alive && e.kind === "mega")) {
      this.wave = "boss"
      this.bossState = this.bossState === "NO_BOSS" ? "BOSS_WARNING" : this.bossState
      return true
    }
    if (this.stage === 15 && this.twinPhase !== "active" && this.twinPhase !== "done") {
      if (this.twinPhase === "off" || this.twinPhase === "cancel") this.beginTwinSnatch()
      this.bossFought = true
      return true
    }
    for (const b of this.bullets) if (!b.friendly) b.alive = false
    this.clearPlayerShots()
    this.armWave = false
    this.bossTier = 1
    if (this.flow !== "STAGE_ACTIVE" && this.flow !== "BOSS_WARNING") this.flow = "STAGE_ACTIVE"
    const born = this.spawnBoss()
    const boss = this.enemies.find((e) => e.alive && e.kind === "mega")
    if (!born || !boss) {
      this.wave = "swarm"
      this.bossState = "NO_BOSS"
      this.say(`[BOSS SPAWN FAILURE] Stage progression blocked.`)
      return false
    }
    this.wave = "boss"
    this.bossWarningShown = true
    this.bossState = "BOSS_WARNING"
    this.mode = "ready"
    this.bannerT = this.isFinalStage() ? 3.3 : this.stage === 10 || this.stage === 30 ? 1.15 : this.stage === 20 ? 0.75 : 2.2
    this.bossEntered = false
    this.bossMercy = 0
    this.bossFall = 0
    this.titanRocks = []
    if (this.isFinalStage()) this.sfx.finalWarn()
    if (this.flow === "STAGE_ACTIVE") this.go("BOSS_WARNING")
    this.say(`[BOSS] Boss warning started`)
    this.say(`[BOSS] Boss intro`)
    return true
  }

  private enterVictory() {
    if (this.mode === "victory") return
    this.addScore(10000)
    this.clearBonus = 10000
    for (const b of this.bullets) b.alive = false
    if (this.gem) this.gem.alive = false
    this.enemies = []
    this.pendingStage = null
    this.hyperdriveAuthorized = false
    this.hyperdriveActive = false
    this.mode = "victory"
    this.victoryT = 0
    this.endNext = 0
    this.endCd = 0
    this.farewell = []
    this.endShots = []
    this.starPush = 2
    this.player.alive = true
    this.player.x = W / 2
    this.player.y = 166
    this.shipScale = 1
    this.shipSpin = 0
    this.vx = 0
    this.sfx.pulseMusic(0.62, 3.2)
    this.sfx.mission()
    this.sfx.fanfare()
    const fresh = this.score > this.runHigh && this.score > 0
    if (this.score > this.high) this.high = this.score
    this.name = [0, 0, 0]
    this.nameAt = 0
    this.prevLeft = true
    this.prevRight = true
    this.prevFire = true
    this.nameOn = this.qualifies()
    if (fresh) this.sfx.extra()
    this.persist()
    this.say(`[VICTORY] stage=${this.stage} score=${this.score} kills=${this.kills} bosses=${this.bossesDown}`)
  }

  private tickFinalRuin() {
    const left = this.bossFall
    const cue = (step: number, at: number) => left <= at && this.ruinStep < step
    if (cue(1, 2.6)) {
      this.ruinStep = 1
      this.bossFlash = 0.25
      this.burst(this.bossX, this.bossY, "#ffb000", 6)
      this.sfx.explode(false)
    } else if (cue(2, 1.9)) {
      this.ruinStep = 2
      this.firework(this.bossX - 8, this.bossY, "#ff4040", false)
      this.firework(this.bossX + 8, this.bossY - 4, "#ffb000", false)
      this.sfx.explode(false)
    } else if (cue(3, 1.15)) {
      this.ruinStep = 3
      this.burst(this.bossX, this.bossY, "#f4f4f4", 12)
      this.firework(this.bossX, this.bossY, "#ff8040", true)
      this.sfx.explode(true)
      this.bump(0.35)
    } else if (cue(4, 0.4)) {
      this.ruinStep = 4
      this.firework(this.bossX, this.bossY, "#f4f4f4", true)
      this.firework(this.bossX - 12, this.bossY + 4, "#ffb000", true)
      this.firework(this.bossX + 12, this.bossY - 2, "#ff4040", true)
      this.sfx.explode(true)
      this.bump(0.6)
    }
  }

  private onClear() {
    if (this.hyperdriveActive || this.mode === "warp" || this.mode === "finale" || this.mode === "arrive") return
    const bossWave = this.wave === "boss"
    const dance = this.wave === "dance"
    const bossStage = this.isBossStage()
    if (bossStage && !this.bossDefeatProcessed && !bossWave) {
      this.say(`[BOSS GATE] stage=${this.stage} formationCleared=true bossFought=${this.bossFought} action=ENTER_BOSS`)
      const bonus = this.stageClean ? 2000 : 1200
      this.addScore(bonus)
      this.popup(W / 2, 70, `+${bonus}`)
      this.bossFought = true
      if (!this.enterBoss()) {
        this.bossFought = false
        this.say(`[BLOCKED] Cannot advance boss stage before boss defeat stage=${this.stage}`)
      }
      return
    }
    if (bossWave || (bossStage && this.bossDefeatProcessed)) {
      if (this.isFinalStage()) {
        this.enterVictory()
        return
      }
      if (!bossStage || !this.bossDefeatProcessed || this.flow !== "BOSS_DEFEATED" || this.pendingStage == null) {
        this.blockHyperdrive("NO_BOSS_DEFEAT")
        this.say(`[BLOCKED] Cannot advance boss stage before boss defeat stage=${this.stage}`)
        return
      }
      const bonus = 10000
      this.clearBonus = bonus
      this.addScore(bonus)
      for (const b of this.bullets) b.alive = false
      if (this.gem) this.gem.alive = false
      this.hyperdriveAuthorized = true
      this.finaleT = 0
      this.finaleN = 0
      this.finaleMorph = false
      this.prize = null
      this.mode = "finale"
      this.go("MISSION_COMPLETE")
      this.sfx.explode(true)
      this.sfx.fanfare()
      this.bump(0.8)
      return
    }
    const bonus = dance ? 2000 : this.stageClean ? 2000 : 1200
    this.clearBonus = bonus
    this.addScore(bonus)
    for (const b of this.bullets) b.alive = false
    if (this.gem) this.gem.alive = false
    this.bannerTop = dance ? "DANCE CLEAR" : "FORMATION CLEAR"
    this.bannerSub = `+${bonus}`
    this.mode = "bonus"
    this.bannerT = 1.15
    this.sfx.fanfare()
  }

  private tickFinale(dt: number) {
    this.finaleT += dt
    if (this.reduced) {
      if (!this.prize && this.finaleT > 0.3) this.becomePrize(W / 2, 56)
      if (this.finaleT >= 2.2) this.startHyperdriveAfterBossDefeat()
      return
    }
    while (this.finaleN < FINALE_CUES.length && this.finaleT >= (FINALE_CUES[this.finaleN]?.t ?? 99)) {
      const cue = FINALE_CUES[this.finaleN]
      if (cue) {
        const rise = cue.big ? 42 : 30
        this.armShell(cue.x, Math.min(148, cue.y + rise), (Math.random() - 0.5) * 10, -76, rise / 76, cue.c, cue.big, cue.form, false)
        if (cue.big) this.bump(0.16)
      }
      this.finaleN += 1
    }
    if (!this.finaleMorph && this.finaleT >= 2.7) {
      this.finaleMorph = true
      this.armShell(W / 2, 138, 0, -80, 0.95, "#ffb000", true, 0, true)
    }
    if (this.finaleT >= 5.2) this.startHyperdriveAfterBossDefeat()
  }

  private startHyperdriveAfterBossDefeat() {
    if (this.mode === "warp" || this.hyperdriveActive) return
    if (this.flow !== "MISSION_COMPLETE" || !this.hyperdriveAuthorized || !this.bossDefeatProcessed || !this.isBossStage() || this.pendingStage == null) {
      this.blockHyperdrive("NO_BOSS_DEFEAT")
      return
    }
    this.hyperdriveAuthorized = false
    this.hyperdriveActive = true
    this.hyperdriveCompleted = false
    this.warpPermit = true
    if (!this.go("HYPERDRIVE_START")) {
      this.hyperdriveActive = false
      this.blockHyperdrive("NO_BOSS_DEFEAT")
      return
    }
    this.say(`[HYPERDRIVE] authorizedByBossDefeat=true stage=${this.stage}`)
    this.beginWarp()
  }

  private beginWarp() {
    if (!this.warpPermit || this.mode === "warp" || this.flow !== "HYPERDRIVE_START") {
      this.blockHyperdrive("NO_BOSS_DEFEAT")
      return
    }
    this.warpPermit = false
    this.mode = "warp"
    this.warpT = 0
    this.warpCue = 0
    this.warpHeld = this.heldFire()
    this.starPush = 1
    this.bendFrom = this.envId || null
    this.bendNoted = false
    const nextEnv = this.pendingStage != null ? sectorFor(this.pendingStage).env : ""
    this.descent = this.envId === "rocks" && nextEnv === "war"
    this.landing = !this.descent && this.envId === "war" && nextEnv === "grave"
    this.shipSpin = 0
    this.shipScale = 1
    this.swallowed = false
    this.swallowTrail = []
    if (this.landing) this.say(`[LANDING] ${this.stage} -> ${this.pendingStage}`)
    if (this.descent) {
      this.say(`[DESCENT] ${this.stage} -> ${this.pendingStage}`)
      this.say(`[HOLE CAPTURE] stage=${this.stage}`)
    }
    this.skyStage = this.stage
    this.armWave = false
    this.rings = [0, 0, 0, 0, 0]
    this.prize = null
    this.player.alive = true
    this.player.invuln = 0
    this.player.y = 166
    for (const b of this.bullets) b.alive = false
    for (const p of this.particles) if (p.kind === "mote" || p.kind === "shell") p.alive = false
    this.enemies = []
  }

  private heldFire() {
    return this.down("Space") || this.down("KeyZ") || this.down("KeyJ") || this.down("Enter") || this.touchF || this.padFire
  }

  private tickWarp(dt: number) {
    this.warpT += dt
    this.warpHeld = this.heldFire()
    if (this.reduced) {
      if (this.warpT >= 1.8) this.reachArrival()
      return
    }
    const charge0 = 2
    const oval0 = 2.75
    const bend0 = 3.5
    const done = this.descent ? 5.05 : 4.25
    if (this.landing) {
      this.player.x = W / 2
      this.player.y = 166
      this.vx = 0
      this.starPush = 1
    } else if (this.descent) {
      this.tickEntry()
    } else if (this.warpT < charge0) {
      this.player.x = lerp(this.player.x, W / 2, 0.08)
      this.player.y = 166
      this.starPush = 1 + (this.warpT / charge0) * 4
    } else if (this.warpT < oval0) {
      const k = (this.warpT - charge0) / (oval0 - charge0)
      this.player.x = W / 2
      this.player.y = lerp(166, 108, k)
      this.starPush = 5 + k * 8
      this.trauma = 0.16
      if (Math.floor(this.warpT * 12) !== Math.floor((this.warpT - dt) * 12)) this.puff()
    } else if (this.warpT < bend0) {
      const k = (this.warpT - oval0) / (bend0 - oval0)
      this.starPush = 14
      this.player.x = W / 2
      this.player.y = lerp(108, 78, k)
      this.trauma = 0.1
      this.rings = this.rings.map((r, i) => {
        const n = r + dt * (36 + i * 4)
        return n > 78 ? 6 : n
      })
    } else {
      const k = Math.min(1, (this.warpT - bend0) / (done - bend0))
      const ease = k * k * (3 - 2 * k)
      this.starPush = lerp(8, 1, ease)
      this.player.x = W / 2
      this.player.y = lerp(78, 166, ease)
      this.trauma = 0.08 * (1 - ease)
    }
    const cues = this.descent ? [0.02, 0.55, 1.15, 2.1, 3.4, 4.7] : [0.02, 0.7, 2, 2.75, 3.5, 4.05]
    while (this.warpCue < cues.length && this.warpT >= (cues[this.warpCue] ?? 99)) {
      if (this.descent) {
        if (this.warpCue === 2) this.sfx.warning()
        else if (this.warpCue === 5) this.sfx.arrive()
      } else if (this.warpCue === 1) this.sfx.mission()
      else if (this.warpCue === 2) this.sfx.charge()
      else if (this.warpCue === 3 && !this.landing) this.sfx.hyperReady()
      else if (this.warpCue === 4) {
        if (this.landing) this.sfx.charge()
        else this.sfx.warpJump()
      } else if (this.warpCue === 5) this.sfx.arrive()
      this.warpCue += 1
    }
    if (this.flow === "HYPERDRIVE_START" && this.warpT >= charge0) this.go("HYPERDRIVE_TRAVEL")
    if (this.flow === "HYPERDRIVE_TRAVEL" && this.warpT >= oval0) this.go("DESTINATION_REVEAL")
    if (this.warpT >= done) this.reachArrival()
    if (this.descent && this.mode === "warp" && this.warpT > done + 1.4) this.recoverSwallow()
  }

  private puff() {
    const p = this.allocParticle()
    if (!p) return
    const a = Math.random() * Math.PI * 2
    const sp = 10 + Math.random() * 16
    p.x = this.player.x + Math.cos(a) * 5
    p.y = this.player.y + 3
    p.px = p.x
    p.py = p.y
    p.vx = Math.cos(a) * sp * 0.35
    p.vy = 18 + Math.random() * 28
    p.life = 0.28 + Math.random() * 0.2
    p.max = p.life
    p.color = this.landing || (this.descent && this.warpT >= 4.25)
      ? Math.random() < 0.65
        ? "#ff8040"
        : "#fff0a0"
      : Math.random() < 0.55
        ? "#3ee0ff"
        : "#f4f4f4"
    p.burst = p.color
    p.alive = true
    p.kind = "ember"
    p.big = false
    p.morph = false
    p.form = 0
  }

  private reachArrival() {
    if (this.flow === "HYPERDRIVE_START") this.go("HYPERDRIVE_TRAVEL")
    if (this.flow === "HYPERDRIVE_TRAVEL") this.go("DESTINATION_REVEAL")
    if (this.flow !== "DESTINATION_REVEAL" || this.pendingStage == null) {
      this.blockHyperdrive("NO_ARRIVAL")
      return
    }
    if (this.isBossStage() && !this.bossDefeatProcessed) {
      this.blockHyperdrive("NO_BOSS_DEFEAT")
      return
    }
    this.warpSeen = true
    this.starPush = 1
    this.trauma = 0
    this.player.x = W / 2
    this.player.y = 166
    this.vx = 0
    this.descent = false
    this.swallowed = false
    this.shipScale = 1
    this.shipSpin = 0
    this.swallowTrail = []
    for (const p of this.particles) p.alive = false
    this.persist()
    this.hyperdriveCompleted = true
    if (!this.go("ARRIVAL")) return
    this.advanceStageAfterHyperdrive()
  }

  private advanceStageAfterHyperdrive() {
    if (this.flow !== "ARRIVAL" || !this.hyperdriveCompleted || this.pendingStage == null) {
      this.blockStage(this.pendingStage ?? this.stage + 1, "NOT_ARRIVAL")
      return
    }
    const oldStage = this.stage
    const newStage = this.pendingStage
    if (newStage > 35) {
      this.enterVictory()
      return
    }
    this.say(`[ARRIVAL] ${oldStage} -> ${newStage}`)
    this.say(`[STAGE CHANGE] oldStage: ${oldStage} newStage: ${newStage} reason: HYPERDRIVE_ARRIVAL hyperdriveCompleted: true`)
    this.stage = newStage
    this.pendingStage = null
    this.hyperdriveActive = false
    this.bossDefeatProcessed = false
    this.wavesCleared = 0
    this.go("STAGE_INITIALIZING")
    this.loadEnvironmentForStage(this.stage)
    this.hyperdriveCompleted = false
    this.openStage()
  }

  private initNextStage() {
    this.blockStage(this.stage + 1, "INIT_NEXT")
  }

  private commitArrival() {
    this.blockStage(this.pendingStage ?? this.stage + 1, "TIMER")
  }

  private openStage() {
    this.resetBossState()
    for (const b of this.bullets) b.alive = false
    this.rescue = null
    this.revive = false
    this.prize = null
    this.finaleMorph = false
    for (const p of this.particles) if (p.kind === "mote") p.alive = false
    this.player.x = W / 2
    this.player.alive = true
    this.player.invuln = 0.4
    this.stageClean = true
    this.combo = 0
    this.comboT = 0
    this.armWave = true
    this.wave = "swarm"
    this.enemies = []
    this.mode = "ready"
    this.bannerT = 0.5
    this.diveClock = 1.15
    this.wavesCleared = 0
    this.hyperdriveCompleted = false
    this.pendingStage = null
    this.loadEnvironmentForStage(this.stage)
  }

  private beginReady() {
    if (this.hyperdriveActive || this.mode === "warp" || this.mode === "finale") return
    const old = this.stage
    if (this.isBossStage(old) && !this.bossDefeatProcessed) {
      this.say(`[BLOCKED] Cannot advance boss stage before boss defeat stage=${old}`)
      if (!this.enemies.some((e) => e.alive && e.kind === "mega")) {
        this.bossFought = false
        this.bossWarningShown = false
        this.enterBoss()
      }
      return
    }
    if (this.isBossStage(old)) return
    if (old >= 35) return
    this.stage = old + 1
    this.flow = "STAGE_ACTIVE"
    this.pendingStage = null
    this.bossDefeatProcessed = false
    this.bossFought = false
    this.bossWarningShown = false
    this.bossState = "NO_BOSS"
    this.hyperdriveCompleted = false
    this.hyperdriveAuthorized = false
    this.openStage()
  }

  private updateMega(e: Enemy, dt: number) {
    e.t += dt
    this.bossWind = Math.max(0, this.bossWind - dt)
    this.bossFlash = Math.max(0, this.bossFlash - dt)
    this.notePhase(e)
    if (e.pattern === 7) {
      if (e.open) this.coreGap = Math.min(1, this.coreGap + dt * 16)
      else this.coreGap = 0
    }
    if (e.pattern === 6 && e.t < 0.45) {
      e.x = this.twinX
      e.y = this.twinY
      this.bossPose = "idle"
      e.open = false
      return
    }
    if (this.isFinalStage() && this.mode !== "playing" && this.bossFall <= 0) {
      if (!this.bossEntered && e.y < 0) {
        e.t = 0
        e.x = W / 2
        e.y = -80
        e.open = false
        this.bossPose = "idle"
        this.bossX = e.x
        this.bossY = e.y
      }
      return
    }
    if (this.voidBirth && e.pattern === 1 && this.stage === 10) {
      this.flyVoidBirth(e, dt)
      this.bossX = e.x
      this.bossY = e.y
      return
    }
    if (this.broodBirth && e.pattern === 3 && this.stage === 20) {
      this.flyBroodBirth(e)
      this.bossX = e.x
      this.bossY = e.y
      return
    }
    if (e.pattern === 7 && this.stage === 30 && !this.eruptPlayed) {
      e.x = W / 2
      e.open = false
      this.bossPose = "idle"
      if (this.mode === "ready" || this.mode === "playing") this.eruptT += dt
      const t = this.eruptT
      const pose = this.titanRisePose(t)
      if (t < 1.15) this.trauma = Math.max(this.trauma, (t / 1.15) * (this.reduced ? 0 : 0.22))
      if (!this.eruptHit && t >= 1.15) {
        this.eruptHit = true
        this.trauma = Math.min(1, this.trauma + (this.reduced ? 0.16 : 0.85))
        this.sfx.explode(true)
      }
      if (!this.eruptCrown && pose.head < 140 && pose.u > 0.04) {
        this.eruptCrown = true
        this.trauma = Math.min(1, this.trauma + (this.reduced ? 0.12 : 0.55))
        this.sfx.screech()
      }
      if (!this.reduced && pose.u > 0.15 && pose.u < 0.7) this.trauma = Math.max(this.trauma, 0.28)
      if (pose.clear) {
        if (!this.eruptFace) {
          this.eruptFace = true
          this.trauma = Math.min(1, this.trauma + (this.reduced ? 0.1 : 0.4))
          this.sfx.coreOpen()
          this.sfx.explode(false)
        }
        this.bossEntered = true
        e.y = pose.head
      } else e.y = -48
      this.bossX = e.x
      this.bossY = e.y
      if (t < 3.7) return
      this.eruptPlayed = true
      this.bossMercy = 1.7
      e.t = 1
      e.x = W / 2
      e.y = 34
      this.bossEntered = true
    }
    if (e.pattern !== 6 && e.t < 1) {
      const k = easeInOut(e.t)
      const deck = e.pattern === 5 ? 86 : e.pattern === 4 ? 48 : this.stage === 5 && e.pattern === 7 ? 66 : 34
      e.x = W / 2
      e.y = lerp(-28, deck, k)
      this.bossPose = "idle"
      e.open = false
      if (e.pattern === 5 && !e.shotB && e.t > 0.42) {
        e.shotB = true
        this.sfx.phoenixCry()
        this.trauma = Math.min(1, this.trauma + (this.reduced ? 0.06 : 0.42))
        this.say(`[PHOENIX] cry`)
      }
      return
    }
    if (!this.bossEntered) {
      this.bossEntered = true
      e.shotA = false
      e.shotB = false
      this.bossActT = 0
      this.bump(0.55)
      this.bossState = "BOSS_ACTIVE"
      this.say(`[BOSS ACTIVE] stage=${this.stage}`)
      if (this.flow === "BOSS_WARNING") this.go("BOSS_ACTIVE")
      this.say(`[BOSS RENDER] x=${Math.round(e.x)} y=${Math.round(e.y)} visible=${e.y > -8 && e.y < 192} health=${e.hp} active=true`)
      this.say(`[BOSS] Boss active`)
      if (this.isFinalStage()) this.sfx.finalArrive()
    }
    this.stepBossAct(e, dt)
    const wing = this.stage === 5 && e.pattern === 7
    if (e.pattern === 1 && this.stage === 10 && this.bossEntered && !this.voidBirth) {
      e.x = clamp(e.x, 36, W - 36)
      e.y = clamp(e.y, 72, 78)
    } else {
      const diving = e.pattern === 5 && this.bossAct === "swoop"
      e.x = clamp(e.x, e.pattern === 5 ? (diving ? 48 : 52) : wing ? 60 : 18, e.pattern === 5 ? (diving ? W - 48 : W - 52) : wing ? W - 60 : W - 18)
      e.y = clamp(e.y, e.pattern === 5 ? (diving ? 76 : 84) : e.pattern === 4 ? 46 : wing ? 56 : 20, e.pattern === 5 ? (diving ? 128 : 88) : 150)
    }
    this.bossX = e.x
    this.bossY = e.y
  }

  private bossPace(pattern: number) {
    if (pattern === 3) return 1.22
    if (pattern === 5) return 0.92
    if (pattern === 7) return 1.06
    if (pattern === 1) return 0.98
    if (pattern === 4) return 1
    if (pattern === 6) return 0.8
    return 1.04
  }

  private bossMenu(pattern: number, tier: number): BossMove[] {
    if (pattern === 4) {
      const learn: BossMove[] = ["ice", "center", "reposition", "sweep"]
      const mid: BossMove[] = ["ice", "feint", "reposition", "center", "cross"]
      const end: BossMove[] = ["ice", "dive", "feint", "reposition", "center"]
      const bag = tier >= 3 ? end : tier === 2 ? mid : learn
      return [...bag, "ice", "shard", "glacier", "breath"]
    }
    if (pattern === 6) {
      const learn: BossMove[] = ["center", "sweep", "reposition"]
      const mid: BossMove[] = ["sweep", "feint", "center", "cross"]
      const end: BossMove[] = ["feint", "cross", "sweep", "reposition"]
      return tier >= 3 ? end : tier === 2 ? mid : learn
    }
    if (pattern === 7) {
      const learn: BossMove[] = ["cannons", "barrage", "overload"]
      const mid: BossMove[] = ["cannons", "barrage", "overload", "cannons"]
      const end: BossMove[] = ["overload", "barrage", "cannons", "overload"]
      return tier >= 3 ? end : tier === 2 ? mid : learn
    }
    const learn: BossMove[] = ["center", "reposition", "sweep", "cross"]
    const mid: BossMove[] = ["dive", "cross", "reposition", "feint", "center", "sweep"]
    const end: BossMove[] = ["dive", "cross", "feint", "reposition", "flare", "center"]
    const bag = tier >= 3 ? end : tier === 2 ? mid : learn
    const favor: Record<number, BossMove[]> = {
      2: ["dive", "cross", "feint"],
      1: ["cross", "dive", "reposition"],
      0: ["cross", "sweep", "center"],
      3: ["feint", "reposition", "center"],
      5: ["flare", "cross", "reposition", "dive"],
    }
    const like = favor[pattern] ?? favor[2]!
    const weighted = [...bag]
    for (const move of like) if (bag.includes(move) || move === "flare") weighted.push(move, move)
    if (pattern === 5) weighted.push("flare", "flare")
    if (this.isFinalStage()) weighted.push("nova", "nova")
    return weighted
  }

  private bossJitter() {
    const n = this.stage * 17 + this.bossTick * 13 + this.bossPattern * 7
    const x = Math.sin(n * 12.9898) * 43758.5453
    return x - Math.floor(x)
  }

  private pickBossAct(e: Enemy) {
    this.bossTick += 1
    let pick: BossMove
    if (e.pattern === 7 && this.stage === 5) {
      const tier = this.bossPhase(e)
      const script: BossMove[] =
        tier >= 3 ? ["cannons", "beam", "meteor"] : tier >= 2 ? ["hover", "cannons", "beam"] : ["hover", "cannons"]
      pick = script[this.bossTick % script.length] ?? "cannons"
    } else if (e.pattern === 7) {
      const tier = this.bossPhase(e)
      const script: BossMove[] =
        tier >= 2
          ? ["hover", "cannons", "dive", "barrage", "meteor", "overload"]
          : ["hover", "cannons", "dive", "meteor", "overload"]
      pick = script[this.bossTick % script.length] ?? "hover"
    } else if (e.pattern === 5) {
      const script: BossMove[] = ["hover", "flare", "barrage", "nova", "hover", "solar", "hover", "ring", "hover", "swoop"]
      const ratio = e.hpMax > 0 ? e.hp / e.hpMax : 1
      const hurt = ratio <= 0.3
      pick = script[this.bossTick % script.length] ?? "hover"
      if (hurt && pick === "hover") {
        this.bossTick += 1
        pick = script[this.bossTick % script.length] ?? "flare"
        if (pick === "hover") {
          this.bossTick += 1
          pick = script[this.bossTick % script.length] ?? "flare"
        }
      }
      if (pick === "ring" && ratio > 0.75) pick = hurt ? "flare" : "hover"
      if (pick === "swoop" && ratio > 0.5) pick = hurt ? "nova" : "hover"
    } else if (e.pattern === 6) {
      const script: BossMove[] = ["sweep", "beam", "cross", "feint"]
      pick = script[this.bossTick % script.length] ?? "sweep"
    } else if (e.pattern === 1 && this.stage === 10) {
      const script: BossMove[] = ["sweep", "beam", "cross", "feint"]
      pick = script[this.bossTick % script.length] ?? "sweep"
    } else if (e.pattern === 3) {
      const tier = this.bossPhase(e)
      const script: BossMove[] = tier >= 3 ? ["acid", "sting", "swarm"] : tier >= 2 ? ["acid", "sting", "sweep"] : ["acid", "sweep"]
      pick = script[this.bossTick % script.length] ?? "acid"
    } else {
      const menu = this.bossMenu(e.pattern, this.bossPhase(e))
      let index = Math.floor(this.bossJitter() * menu.length) % menu.length
      pick = menu[index] ?? "sweep"
      if (pick === this.bossLast) {
        index = (index + 1 + Math.floor(this.bossJitter() * 3)) % menu.length
        pick = menu[index] ?? "center"
        if (pick === this.bossLast) pick = menu[(index + 1) % menu.length] ?? "sweep"
      }
    }
    this.bossLast = pick
    this.bossAct = pick
    this.bossFromX = e.x
    this.bossFromY = e.y
    this.bossAimX = clamp(this.player.x, 24, W - 24)
    const lanes = [36, 80, 124, 52, 108]
    let lane = lanes[this.bossTick % lanes.length] ?? 80
    if (Math.abs(lane - e.x) < 26) lane = e.x < W / 2 ? 124 : 36
    if (e.pattern === 5) {
      const roomRight = W - 52 - e.x
      const roomLeft = e.x - 52
      const dir = roomRight >= roomLeft ? 1 : -1
      const hop = this.bossPhase(e) >= 3 ? 52 : 36
      if (pick === "hover") lane = clamp(Math.round(e.x + dir * hop), 52, W - 52)
      else if (pick === "cross") lane = e.x < W / 2 ? W - 56 : 56
      else lane = clamp(Math.round(e.x), 52, W - 52)
    }
    if (e.pattern === 7) {
      const roomRight = W - 46 - e.x
      const roomLeft = e.x - 46
      const dir = roomRight >= roomLeft ? 1 : -1
      if (pick === "hover") lane = clamp(Math.round(e.x + dir * (this.bossPhase(e) >= 3 ? 70 : 48)), 42, W - 42)
      else lane = clamp(Math.round(e.x), 42, W - 42)
    }
    this.bossLane = lane
    if (e.pattern === 3) {
      const spots: [number, number][] = [
        [48, 40],
        [96, 48],
        [120, 70],
        [88, 92],
        [48, 78],
        [36, 52],
      ]
      let spot = spots[this.bossTick % spots.length] ?? spots[0]!
      if (Math.hypot(spot[0] - e.x, spot[1] - e.y) < 30) spot = spots[(this.bossTick + 3) % spots.length] ?? spot
      this.bossLane = spot[0]
      this.broodPerch = spot[1]
    }
    if (e.pattern === 6 && pick === "feint") this.bossLane = this.player.x < W / 2 ? W - 36 : 36
    this.glazeX = -1
    this.cloneBeam = -1
    this.cloneBeamHot = false
    this.voidGaze = -1
    this.voidGazeHot = false
    this.wingBeam = -1
    this.wingBeamHot = false
    this.wingBeamHit = false
    this.glazeHit = false
    this.frostHit = false
    this.swoopHit = false
    this.swoopBurst = false
    this.cannonWave = 0
    const goRight = lane > e.x
    e.diveSide = goRight ? 1 : -1
    if (e.pattern === 7 && Math.abs(lane - e.x) < 2) {
      e.diveSide = e.x > W - 56 ? -1 : e.x < 56 ? 1 : this.bossTick % 2 === 0 ? 1 : -1
    }
    e.shotA = false
    e.shotB = false
    e.open = false
  }

  private stepBossAct(e: Enemy, dt: number) {
    if (this.bossMercy > 0 && (this.stage === 10 || this.stage === 30)) {
      this.bossMercy = Math.max(0, this.bossMercy - dt)
      this.bossPose = "idle"
      e.open = false
      e.shotA = false
      e.shotB = false
      return
    }
    const wasOpen = e.open
    if (this.bossActT <= 0) {
      this.pickBossAct(e)
      const tier = this.bossPhase(e)
      let pace = this.bossPace(e.pattern) * (tier === 3 ? 0.78 : tier === 2 ? 0.9 : 1)
      if (e.pattern === 5 && tier >= 2) {
        if (this.bossAct === "hover") pace *= tier >= 3 ? 0.35 : 0.5
        else if (this.bossAct === "flare" || this.bossAct === "barrage" || this.bossAct === "nova") pace *= tier >= 3 ? 0.7 : 0.88
      }
      const table: Record<BossMove, number> = { sweep: 2.48, center: 2.38, dive: 2.5, cross: 2.28, reposition: 1.62, feint: 2.38, flare: 2.68, nova: 2.9, ice: 2.72, glaze: 2.8, rift: 2.84, cannons: 2.8, barrage: 2.7, overload: 3.05, hover: 2.7, drones: 2.55, meteor: 2.7, beam: 2.85, acid: 2.45, sting: 2.65, swarm: 2.75, solar: 4.6, ring: 6.4, swoop: 5.2, shard: 3.05, glacier: 4.8, breath: 4.6, surge: 5.4 }
      this.bossActDur = table[this.bossAct] * pace
      this.bossActT = this.bossActDur
    }
    this.bossActT = Math.max(0, this.bossActT - dt)
    const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
    const tier = this.bossPhase(e)
    e.open = false
    if (e.pattern === 6 && this.bossAct === "beam") this.runCloneBeam(e, k)
    else if (e.pattern === 6 && this.bossAct === "cross") this.runCloneSlash(e, k)
    else if (e.pattern === 6 && this.bossAct === "feint") this.runCloneMirror(e, k)
    else if (e.pattern === 6 && this.bossAct === "sweep") this.runCloneSweep(e, k)
    else if (e.pattern === 1 && this.stage === 10 && this.bossAct === "beam") this.runVoidGaze(e, k)
    else if (e.pattern === 1 && this.stage === 10 && this.bossAct === "cross") this.runVoidFan(e, k)
    else if (e.pattern === 1 && this.stage === 10 && this.bossAct === "feint") this.runVoidBurst(e, k)
    else if (e.pattern === 1 && this.stage === 10 && this.bossAct === "sweep") this.runVoidWalk(e, k)
    else if (e.pattern === 7 && this.stage === 5 && this.bossAct === "cannons") this.runVoidwingCannons(e, k)
    else if (e.pattern === 7 && this.stage === 5 && this.bossAct === "beam") this.runVoidwingLance(e, k)
    else if (e.pattern === 7 && this.stage === 5 && this.bossAct === "meteor") this.runVoidwingMissiles(e, k)
    else if (e.pattern === 3 && this.bossAct === "acid") this.runBroodAcid(e, k)
    else if (e.pattern === 3 && this.bossAct === "sting") this.runBroodSting(e, k)
    else if (e.pattern === 3 && this.bossAct === "swarm") this.runBroodSwarm(e, k)
    else if (e.pattern === 3 && this.bossAct === "sweep") this.runBroodRest(e, k)
    else if (this.bossAct === "center") this.runCenter(e, k, tier)
    else if (this.bossAct === "dive") {
      if (e.pattern === 7) this.runCoreDive(e, k)
      else if (e.pattern === 5) this.runDragonHover(e, k)
      else this.runDive(e, k, tier)
    } else if (this.bossAct === "drones") this.runDrones(e, k)
    else if (this.bossAct === "cross") {
      if (e.pattern === 5) this.runDragonHover(e, k)
      else this.runCross(e, k, tier)
    } else if (this.bossAct === "reposition") this.runReposition(e, k, tier)
    else if (this.bossAct === "feint") this.runFeint(e, k, tier)
    else if (this.bossAct === "solar" && e.pattern === 5) this.runSolarFeathers(e, k)
    else if (this.bossAct === "ring" && e.pattern === 5) this.runSolarRings(e, k)
    else if (this.bossAct === "swoop" && e.pattern === 5) this.runPhoenixDive(e, k)
    else if (this.bossAct === "flare") this.runFlare(e, k, tier)
    else if (this.bossAct === "nova") this.runNova(e, k, tier)
    else if (this.bossAct === "rift") this.runRift(e, k, tier)
    else if (this.bossAct === "cannons") this.runCannons(e, k)
    else if (this.bossAct === "barrage") this.runBarrage(e, k)
    else if (this.bossAct === "overload") this.runOverload(e, k)
    else if (this.bossAct === "hover") this.runHover(e, k)
    else if (this.bossAct === "meteor") this.runMeteor(e, k)
    else if (this.bossAct === "ice") this.runIce(e, k, tier)
    else if (this.bossAct === "shard" && e.pattern === 4) this.runCrystalVolley(e, k)
    else if (this.bossAct === "glacier" && e.pattern === 4) this.runGlacier(e, k)
    else if (this.bossAct === "breath" && e.pattern === 4) this.runFrostBreath(e, k)
    else if (this.bossAct === "surge" && e.pattern === 4) this.runFrozenSurge(e, k)
    else if (this.bossAct === "glaze") this.runGlaze(e, k)
    else this.runSweep(e, k, tier)
    if (e.pattern === 6 && this.twinWeapon === "lance" && this.bossAct !== "beam" && this.bossAct !== "cross" && this.bossAct !== "feint") {
      if (k > 0.18 && k < 0.66) {
        this.bossWind = Math.max(this.bossWind, 0.2)
        this.bossAimX = e.x
      }
      if (!e.shotB && k > 0.66) {
        e.shotB = true
        this.bossPose = "attack"
        this.armFoe(e.x, e.y + 14, 0, 76, 1, "lance")
        this.sfx.lance()
      }
    }
    const tail = tier === 1 ? 0.78 : tier === 2 ? 0.88 : 0.96
    if (this.bossAct !== "flare" && this.bossAct !== "ice" && this.bossAct !== "glaze" && this.bossAct !== "nova" && this.bossAct !== "rift" && this.bossAct !== "cannons" && this.bossAct !== "barrage" && this.bossAct !== "overload" && this.bossAct !== "hover" && this.bossAct !== "drones" && this.bossAct !== "meteor" && this.bossAct !== "solar" && this.bossAct !== "ring" && this.bossAct !== "swoop" && k > tail) e.open = true
    if (e.pattern === 4) e.open = false
    if (e.open && !wasOpen) this.sfx.coreOpen()
  }

  private broodMouth(e: Enemy) {
    return Math.max(22, e.y - 18) + 28
  }

  private flyBrood(e: Enemy, k: number, hold: number) {
    const u = clamp(k / Math.max(0.25, hold), 0, 1)
    const ease = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, u))
    const traveling = u < 1
    const fromX = this.bossFromX
    const fromY = clamp(this.bossFromY, 30, 100)
    const toX = this.bossLane
    const toY = this.broodPerch
    const dx = toX - fromX
    const dy = toY - fromY
    const len = Math.hypot(dx, dy) || 1
    const bulge = Math.sin(ease * Math.PI) * 6
    const baseX = lerp(fromX, toX, ease) + (-dy / len) * bulge
    const baseY = lerp(fromY, toY, ease) + (dx / len) * bulge * 0.35
    const wing = this.time * (traveling ? 3.2 : 5)
    const sway = traveling ? 2 : 2
    const bob = traveling ? 2 : 2
    e.x = clamp(baseX + Math.sin(wing) * sway, 28, W - 28)
    e.y = clamp(baseY + Math.cos(wing * 1.3) * bob, 32, 100)
  }

  private runBroodRest(e: Enemy, k: number) {
    this.bossPose = "move"
    this.flyBrood(e, k, 1)
  }

  private runBroodAcid(e: Enemy, k: number) {
    this.flyBrood(e, Math.min(k, 0.34), 0.34)
    if (k < 0.42) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.45)
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.bossPose = "attack"
      const y = this.broodMouth(e)
      for (const vx of [-24, 0, 24]) this.armFoe(e.x, y, vx, 32, 1, "acid")
      this.burst(e.x, y, "#c6ff48", 6)
      this.burst(e.x, y + 4, "#3a7818", 4)
      this.sfx.acid()
    }
  }

  private runBroodSting(e: Enemy, k: number) {
    this.flyBrood(e, Math.min(k, 0.3), 0.3)
    if (k < 0.36) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.4)
      return
    }
    const marks = [0.38, 0.54, 0.7]
    const want = marks.filter((mark) => k >= mark).length
    if (this.cannonWave < want) {
      this.cannonWave += 1
      this.bossPose = "attack"
      const y = Math.max(22, e.y - 18) + 70
      const dx = this.player.x - e.x
      const dy = Math.max(36, this.player.y - y)
      const len = Math.hypot(dx, dy) || 1
      const sp = 44
      const ox = (this.cannonWave - 2) * 5
      this.armFoe(e.x + ox, y, (dx / len) * sp * 0.32, Math.max(30, (dy / len) * sp), 1, "stinger")
      this.burst(e.x + ox, y, "#ff70e0", 4)
      this.sfx.sting()
    }
  }

  private runBroodSwarm(e: Enemy, k: number) {
    this.flyBrood(e, Math.min(k, 0.32), 0.32)
    if (k < 0.4) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.42)
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.bossPose = "attack"
      const y = Math.max(22, e.y - 18) + 66
      const fan = [-22, -8, 8, 22]
      for (const vx of fan) this.armFoe(e.x, y, vx, 14, 1, "drone", 0.46)
      this.burst(e.x, y, "#7ee8d8", 6)
      this.sfx.swarm()
    }
  }

  private fireBoss(e: Enemy, tier: number, heavy: boolean) {
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.28)
    this.sfx.pulseMusic(0.86, 0.32)
    if (e.pattern === 6) {
      this.twinFire(e)
      return
    }
    if (e.pattern === 4) {
      this.bossIce(e, heavy || tier >= 2)
      return
    }
    if (e.pattern === 7) {
      this.bossShot(e, tier >= 3 && heavy ? "fan" : "single")
      return
    }
    if (e.pattern === 0 && tier >= 2 && heavy) this.bossRing(e, tier)
    else this.bossShot(e, heavy || tier >= 2 ? "fan" : "single")
  }

  private twinFire(e: Enemy) {
    this.bossPose = "attack"
    this.sfx.foe("boss")
    const gun = this.twinWeapon
    if (gun === "lance") return
    if (gun === "spread") {
      for (const vx of [-22, 0, 22]) this.armFoe(e.x, e.y + 12, vx, 34, 1, "spread")
      return
    }
    if (gun === "rapid") {
      for (const vx of [-10, 0, 10]) this.armFoe(e.x, e.y + 10, vx, 52, 1, "rapid")
      return
    }
    for (const lane of [this.player.x - 18, this.player.x + 18]) {
      const dx = lane - e.x
      const dy = 90
      const len = Math.hypot(dx, dy) || 1
      this.armFoe(e.x, e.y + 10, (dx / len) * 26, (dy / len) * 26, 1, "pulse")
    }
  }

  private flyVoidBirth(e: Enemy, dt: number) {
    const rise = 2.15
    this.voidClock = Math.min(rise, this.voidClock + Math.min(dt, 0.034))
    const k = this.voidClock / rise
    const u = k
    this.bossPose = "idle"
    e.open = false
    e.x = HOLE_X
    this.voidScale = lerp(0.22, 1, u)
    e.y = lerp(HOLE_Y - 4, 74, u)
    if (!this.bossEntered && u > 0.82) this.markVoidClear()
    if (k >= 1) {
      this.voidBirth = false
      this.voidScale = 1
      e.x = HOLE_X
      e.y = 74
      e.t = 1
      this.bossMercy = 1.7
    }
  }

  private flyBroodBirth(e: Enemy) {
    const rise = 1.05
    const k = clamp(e.t / rise, 0, 1)
    this.bossPose = "idle"
    e.open = false
    const u = easeInOut(k)
    e.x = W / 2 + Math.sin(u * Math.PI) * 10
    e.y = lerp(-8, 40, u)
    if (k >= 1) {
      this.broodBirth = false
      e.x = W / 2
      e.y = 40
      e.t = 1
      if (!this.bossEntered) {
        this.bossEntered = true
        this.bump(0.45)
        this.sfx.swarm()
        this.sfx.screech()
        this.bossState = "BOSS_ACTIVE"
      }
    }
  }

  private markVoidClear() {
    this.bossEntered = true
    this.bump(0.45)
    this.sfx.screech()
    this.bossState = "BOSS_ACTIVE"
  }

  private drawVoidBorn(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
    const s = clamp(scale, 0.12, 1)
    const ox = Math.round(x)
    const oy = Math.round(y)
    const spr = this.voidCore
    ctx.save()
    ctx.imageSmoothingEnabled = false
    if (spr) {
      const w = Math.max(2, Math.round(spr.width * s))
      const h = Math.max(2, Math.round(spr.height * s))
      ctx.drawImage(spr, ox - Math.round(w / 2), oy - Math.round(h / 2), w, h)
    }
    ctx.restore()
  }

  private runVoidWalk(e: Enemy, k: number) {
    const left = 40
    const right = W - 40
    const from = clamp(this.bossFromX, left, right)
    const far = from < W / 2 ? right : left
    const lane = clamp(this.bossLane, left, right)
    const dest = Math.abs(lane - from) < 28 ? far : lane
    const d = easeInOut(clamp(k, 0, 1))
    this.bossPose = "move"
    e.x = lerp(from, dest, d)
    e.y = 74 + Math.sin(d * Math.PI) * 2
    this.voidGaze = -1
    this.voidGazeHot = false
    if (k > 0.34 && k < 0.52) this.bossWind = Math.max(this.bossWind, 0.2)
    if (!e.shotA && k > 0.5) {
      e.shotA = true
      this.armFoe(e.x - 12, e.y + 16, -16, 42, 1, "pulse")
      this.armFoe(e.x + 12, e.y + 16, 16, 42, 1, "pulse")
      this.sfx.voidShot()
    }
  }

  private runVoidGaze(e: Enemy, k: number) {
    const lock = clamp(this.bossAimX, 40, W - 40)
    const rim = 74
    if (k < 0.22) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.22)
      e.x = lerp(this.bossFromX, lock, d)
      e.y = rim
      this.voidGaze = -1
      this.voidGazeHot = false
      return
    }
    e.x = lock
    e.y = rim
    if (!e.shotA) {
      e.shotA = true
      this.sfx.voidBeam(false)
    }
    if (k < 0.5) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.35)
      this.voidGaze = lock
      this.voidGazeHot = false
      return
    }
    if (k < 0.78) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.45)
      this.voidGaze = lock
      this.voidGazeHot = true
      if (!e.shotB) {
        e.shotB = true
        this.sfx.voidBeam(true)
      }
      if (!this.glazeHit && Math.abs(this.player.x - lock) < 13 && this.player.y > 70) {
        this.glazeHit = true
        this.nickFrost()
      }
      return
    }
    this.voidGaze = k < 0.96 ? lock : -1
    this.voidGazeHot = false
    this.bossPose = "idle"
    e.open = true
  }

  private runVoidFan(e: Enemy, k: number) {
    if (k < 0.28) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.28)
      e.x = lerp(this.bossFromX, W / 2, d)
      e.y = 74
      return
    }
    e.x = W / 2
    e.y = 74
    if (k < 0.44) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.armFoe(e.x - 26, e.y + 18, -16, 38, 1, "pulse")
      this.armFoe(e.x + 26, e.y + 18, 16, 38, 1, "pulse")
      this.sfx.voidShot()
    }
    if (!e.shotB && k > 0.62) {
      e.shotB = true
      this.armFoe(e.x - 8, e.y + 20, -6, 46, 1, "pulse")
      this.armFoe(e.x + 8, e.y + 20, 6, 46, 1, "pulse")
    }
  }

  private runVoidBurst(e: Enemy, k: number) {
    const lock = clamp(this.bossAimX, 40, W - 40)
    if (k < 0.3) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.3)
      e.x = lerp(this.bossFromX, lock, d)
      e.y = 74
      return
    }
    e.x = lock
    e.y = 74
    if (k < 0.46) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.32)
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.armFoe(e.x, e.y + 20, 0, 34, 1, "pulse")
      this.sfx.voidShot()
    }
    if (!e.shotB && k > 0.64) {
      e.shotB = true
      this.armFoe(e.x - 18, e.y + 20, 0, 42, 1, "pulse")
      this.armFoe(e.x + 18, e.y + 20, 0, 42, 1, "pulse")
    }
  }

  private runCloneBeam(e: Enemy, k: number) {
    const lock = clamp(this.bossAimX, 28, W - 28)
    const dir = this.bossFromX <= lock ? 1 : -1
    if (k < 0.16) {
      this.bossPose = "move"
      const d = k / 0.16
      e.x = lerp(this.bossFromX, lock, d)
      e.y = lerp(this.bossFromY, 36, d)
      this.cloneBeam = -1
      this.cloneBeamHot = false
      return
    }
    const travel = (k - 0.16) / 0.84
    e.x = clamp(lock + dir * 34 * travel, 24, W - 24)
    e.y = 36 + Math.sin(travel * Math.PI) * 5
    this.cloneBeam = e.x
    if (k < 0.4) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.35)
      this.cloneBeamHot = false
      if (!e.shotB) {
        e.shotB = true
        this.sfx.mirrorBeam(false)
      }
      return
    }
    if (k < 0.78) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.45)
      this.cloneBeamHot = true
      if (!e.shotA) {
        e.shotA = true
        this.sfx.mirrorBeam(true)
      }
      if (!this.glazeHit && Math.abs(this.player.x - e.x) < 8 && this.player.y > 40) {
        this.glazeHit = true
        this.nickFrost()
      }
      return
    }
    this.cloneBeam = -1
    this.cloneBeamHot = false
    this.bossPose = "idle"
    e.open = true
  }

  private runCloneSlash(e: Enemy, k: number) {
    const from = this.bossFromX < W / 2 ? 28 : W - 28
    const to = this.bossFromX < W / 2 ? W - 28 : 28
    if (k < 0.14) {
      this.bossPose = "move"
      const d = k / 0.14
      e.x = lerp(this.bossFromX, from, d)
      e.y = lerp(this.bossFromY, 34, d)
      return
    }
    this.bossPose = "attack"
    const d = (k - 0.14) / 0.86
    e.x = lerp(from, to, d)
    e.y = 34 + Math.sin(d * Math.PI) * 10
    if (!e.shotA && d > 0.28) {
      e.shotA = true
      this.armFoe(e.x - 10, e.y + 10, -8, 46, 1, "rapid")
      this.armFoe(e.x + 10, e.y + 10, 8, 46, 1, "rapid")
      this.sfx.mirrorShot()
    }
    if (!e.shotB && d > 0.62) {
      e.shotB = true
      this.armFoe(e.x, e.y + 12, 0, 52, 1, "pulse")
      this.sfx.mirrorShot()
    }
  }

  private runCloneMirror(e: Enemy, k: number) {
    const side = this.bossLane
    const back = clamp(this.bossAimX, 28, W - 28)
    if (k < 0.2) {
      this.bossPose = "move"
      const d = k / 0.2
      e.x = lerp(this.bossFromX, side, d)
      e.y = lerp(this.bossFromY, 32, d)
      return
    }
    this.bossPose = "attack"
    const d = (k - 0.2) / 0.8
    e.x = lerp(side, back, d)
    e.y = 32 + Math.sin(d * Math.PI) * 8
    if (!e.shotA && d > 0.22) {
      e.shotA = true
      this.armFoe(e.x, e.y + 12, 0, 40, 1, "pulse")
      this.sfx.mirrorShot()
    }
    if (!e.shotB && d > 0.55) {
      e.shotB = true
      this.armFoe(e.x - 12, e.y + 12, 0, 46, 1, "rapid")
      this.armFoe(e.x + 12, e.y + 12, 0, 46, 1, "rapid")
    }
  }

  private runCloneSweep(e: Enemy, k: number) {
    this.bossPose = "move"
    e.x = lerp(this.bossFromX, this.bossLane, k)
    e.y = 34 + Math.sin(k * Math.PI) * 16
    if (!e.shotA && k > 0.42) {
      e.shotA = true
      this.fireBoss(e, this.bossPhase(e), false)
    }
  }

  private drawCloneBeam(ctx: CanvasRenderingContext2D) {
    if (this.bossPattern !== 6 || this.wave !== "boss" || this.cloneBeam < 0) return
    const x = Math.round(this.cloneBeam)
    const hover = Math.round(Math.sin(this.time * 1.7))
    let nose = Math.round(this.bossY - 24) + hover
    if (nose < 18) nose = 18
    nose += (this.clone?.height ?? 54) - 8
    const top = clamp(nose + 1, 28, H - 24)
    const h = H - 18 - top
    if (h <= 0) return
    const blink = Math.floor(this.time * 16) % 2 === 0
    if (!this.cloneBeamHot) {
      ctx.fillStyle = blink ? "#ff2040" : "#3a0814"
      ctx.fillRect(x - 1, top, 3, h)
      return
    }
    ctx.fillStyle = "#3a0814"
    ctx.fillRect(x - 6, top, 13, h)
    ctx.fillStyle = "#ff1830"
    ctx.fillRect(x - 3, top, 7, h)
    ctx.fillStyle = blink ? "#fff0e0" : "#ff4060"
    ctx.fillRect(x - 1, top, 3, h)
  }

  private runSweep(e: Enemy, k: number, tier: number) {
    this.bossPose = "move"
    const d = easeInOut(k)
    e.x = lerp(this.bossFromX, this.bossLane, d)
    const crest = tier >= 3 ? 82 : tier === 2 ? 64 : 48
    e.y = lerp(Math.min(this.bossFromY, 40), crest, Math.sin(Math.min(1, k) * Math.PI))
    if (k > 0.22 && k < 0.4) this.bossWind = Math.max(this.bossWind, 0.2)
    if (!e.shotA && k > 0.52) {
      e.shotA = true
      this.fireBoss(e, tier, tier >= 3)
    }
  }

  private runCenter(e: Enemy, k: number, tier: number) {
    if (k < 0.26) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.26)
      e.x = lerp(this.bossFromX, W / 2, d)
      e.y = lerp(this.bossFromY, 32, d)
      return
    }
    if (k < 0.4) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.18)
      e.x = W / 2
      e.y = 32
      return
    }
    if (k < 0.74) {
      this.bossPose = "idle"
      e.open = true
      e.x = W / 2
      e.y = 32
      if (!e.shotA && k > 0.56) {
        e.shotA = true
        this.fireBoss(e, tier, tier >= 2)
      }
      const open = tier === 1 ? k > 0.42 : tier === 2 ? k > 0.54 && k < 0.74 : k > 0.58 && k < 0.72
      e.open = open
      return
    }
    this.bossPose = "move"
    const d = (k - 0.74) / 0.26
    const away = e.diveSide > 0 ? W - 28 : 28
    e.x = lerp(W / 2, away, d)
    e.y = lerp(32, 46, d)
  }

  private runDive(e: Enemy, k: number, tier: number) {
    const side = e.diveSide > 0 ? W - 30 : 30
    if (k < 0.24) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.2)
      this.bossAimX = clamp(this.player.x, 24, W - 24)
      const d = k / 0.24
      e.x = lerp(this.bossFromX, side, d)
      e.y = lerp(this.bossFromY, 28, d)
      return
    }
    if (k < 0.66) {
      this.bossPose = "move"
      const d = easeInOut((k - 0.24) / 0.42)
      e.x = lerp(side, this.bossAimX, d)
      e.y = lerp(28, tier >= 3 ? 132 : 118, d)
      if (!e.shotA && d > 0.46) {
        e.shotA = true
        this.fireBoss(e, tier, false)
      }
      return
    }
    this.bossPose = "move"
    const d = (k - 0.66) / 0.34
    const away = e.diveSide > 0 ? 32 : W - 32
    e.x = lerp(this.bossAimX, away, d)
    e.y = lerp(tier >= 3 ? 132 : 118, 34, easeInOut(d))
    if (tier >= 3 && !e.shotB && d > 0.72) {
      e.shotB = true
      this.bossShot(e, "single")
    }
  }

  private runCross(e: Enemy, k: number, tier: number) {
    this.bossPose = "move"
    const x1 = this.bossFromX < W / 2 ? W - 22 : 22
    const y1 = tier >= 3 ? 86 : 68
    if (k < 0.62) {
      const d = easeInOut(k / 0.62)
      e.x = lerp(this.bossFromX, x1, d)
      e.y = lerp(Math.min(this.bossFromY, 40), y1, d)
      if (d > 0.2 && d < 0.36) this.bossWind = Math.max(this.bossWind, 0.16)
      if (!e.shotA && d > 0.58) {
        e.shotA = true
        this.fireBoss(e, tier, tier >= 2)
      }
      return
    }
    const d = (k - 0.62) / 0.38
    const back = x1 < W / 2 ? W - 36 : 36
    e.x = lerp(x1, back, d)
    e.y = lerp(y1, 32, d)
  }

  private runReposition(e: Enemy, k: number, tier: number) {
    const spots = [
      { x: 40, y: 28 },
      { x: W - 36, y: 30 },
      { x: W / 2, y: 44 },
      { x: W - 28, y: 58 },
      { x: 34, y: 52 },
      { x: W / 2, y: 28 },
    ]
    const spot = spots[this.bossTick % spots.length] ?? spots[2]!
    if (k < 0.45) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.45)
      e.x = lerp(this.bossFromX, spot.x, d)
      e.y = lerp(this.bossFromY, spot.y, d)
      return
    }
    e.x = spot.x
    e.y = spot.y
    if (k < 0.62) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.16)
      return
    }
    this.bossPose = "idle"
    if (tier === 1 || (tier === 2 && k > 0.76) || (tier === 3 && k > 0.84)) e.open = true
    if (!e.shotA && k > 0.7) {
      e.shotA = true
      this.fireBoss(e, tier, tier >= 3)
    }
  }

  private runFeint(e: Enemy, k: number, tier: number) {
    const bait = e.diveSide > 0 ? W - 30 : 30
    const reverse = e.diveSide > 0 ? 32 : W - 32
    if (k < 0.34) {
      this.bossPose = "move"
      const d = k / 0.34
      e.x = lerp(this.bossFromX, bait, d * 0.65)
      e.y = lerp(this.bossFromY, 48, d)
      return
    }
    if (k < 0.5) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.18)
      e.y = 74
      return
    }
    this.bossPose = "move"
    const d = (k - 0.5) / 0.5
    e.x = lerp(bait, reverse, easeInOut(d))
    e.y = d < 0.5 ? lerp(50, tier >= 2 ? 96 : 78, d / 0.5) : lerp(tier >= 2 ? 96 : 78, 32, (d - 0.5) / 0.5)
    if (!e.shotA && d > 0.22) {
      e.shotA = true
      this.fireBoss(e, tier, tier >= 2)
    }
  }

  private runFlare(e: Enemy, k: number, tier: number) {
    if (e.pattern === 5) {
      this.runDragonBreath(e, k)
      return
    }
    const lane = clamp(this.bossAimX, 36, W - 36)
    if (k < 0.28) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.28)
      e.x = lerp(this.bossFromX, lane, d)
      e.y = lerp(this.bossFromY, 30, d)
      return
    }
    if (k < 0.56) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      e.x = lane
      e.y = 30
      return
    }
    if (k < 0.7) {
      this.bossPose = "attack"
      e.x = lane
      e.y = 34
      if (!e.shotA) {
        e.shotA = true
        this.sfx.pulseMusic(0.8, 0.4)
        const gap = clamp(this.player.x, 28, W - 28)
        this.armFoe(gap - 16, e.y + 8, -4, 64, 0.9)
        this.armFoe(gap + 16, e.y + 8, 4, 64, 0.9)
        this.sfx.foe("boss")
      }
      return
    }
    if (k < 0.88) {
      this.bossPose = "idle"
      e.open = true
      e.x = lane
      e.y = 32
      return
    }
    this.bossPose = "move"
    const d = (k - 0.88) / 0.12
    const away = lane < W / 2 ? W - 32 : 32
    e.x = lerp(lane, away, d)
    e.y = lerp(32, tier >= 3 ? 48 : 28, d)
    void tier
  }

  private runIce(e: Enemy, k: number, tier: number) {
    if (k < 0.24) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.24)
      e.x = lerp(this.bossFromX, W / 2, d)
      e.y = lerp(this.bossFromY, 28, d)
      return
    }
    if (k < 0.46) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.28)
      e.x = W / 2
      e.y = 28
      if (!e.shotB) {
        e.shotB = true
        this.iceGap = clamp(this.player.x, 28, W - 28)
        this.sfx.iceCharge()
      }
      return
    }
    if (k < 0.62) {
      this.bossPose = "attack"
      e.x = W / 2
      e.y = 30
      if (!e.shotA) {
        e.shotA = true
        const drop = tier >= 3 ? 28 : 22
        for (const x of this.iceCols()) {
          if (Math.abs(x - this.iceGap) < 20) continue
          this.armFoe(x, e.y + 8, 0, drop, 0.9, "ice")
        }
        this.sfx.ice()
        this.sfx.pulseMusic(0.82, 0.36)
      }
      return
    }
    this.bossPose = "idle"
    e.open = true
    e.x = W / 2
    e.y = 30
  }

  private leviMouth(x: number, y: number) {
    const flipped = this.bossAct === "breath" ? this.frostFace : x < W * 0.45
    return { x: x + (flipped ? 16 : -16), y: y + 20 }
  }

  private frostMouth(x = this.bossX, y = this.bossY) {
    const flipped = this.frostFace
    return { x: x + (flipped ? 2 : -2), y: y + 13 }
  }

  private breathCone(mouthX: number, mouthY: number, y: number) {
    const reach = Math.max(28, H - 18 - mouthY)
    const t = clamp((y - mouthY) / reach, 0, 1)
    const half = 2 + Math.round(t * 14)
    const wobble = Math.round(Math.sin(this.time * 8 + (y - mouthY) * 0.31) * (1 + t))
    return { half, cx: mouthX + wobble, t }
  }

  private runFrostBreath(e: Enemy, k: number) {
    if (k < 0.06) {
      this.frostHit = false
      this.frostFace = e.x < W * 0.45
      const goRight = e.x < W / 2
      this.frostFrom = goRight ? 40 : 120
      this.frostTo = goRight ? 120 : 40
    }
    const y = Math.max(this.bossFromY, 46)
    if (k < 0.26) {
      const d = easeInOut(clamp(k / 0.2, 0, 1))
      e.x = lerp(this.bossFromX, this.frostFrom, d)
      e.y = y
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.4)
      if (!e.shotB) {
        e.shotB = true
        this.sfx.iceCharge()
      }
      return
    }
    if (k < 0.78) {
      const d = (k - 0.26) / 0.52
      const eased = d * d * (3 - 2 * d)
      e.x = lerp(this.frostFrom, this.frostTo, eased)
      e.y = y
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.45)
      if (!e.shotA) {
        e.shotA = true
        this.sfx.ice()
      }
      const mouth = this.frostMouth(e.x, e.y)
      const cone = this.breathCone(mouth.x, mouth.y, this.player.y)
      const touching = this.player.y > mouth.y + 10 && Math.abs(this.player.x - cone.cx) <= cone.half
      if (touching) {
        if (!this.frostHit) {
          this.frostHit = true
          this.nickFrost()
        }
      } else this.frostHit = false
      if (!this.reduced && Math.floor(this.time * 14) % 2 === 0) {
        const fall = 18 + (Math.floor(this.time * 14) % 5) * 16
        const at = this.breathCone(mouth.x, mouth.y, mouth.y + fall)
        this.mote(at.cx + (Math.floor(this.time * 9) % 2 === 0 ? at.half : -at.half), mouth.y + fall, "#d8f4ff")
      }
      return
    }
    this.frostHit = false
    this.bossPose = "idle"
    e.x = this.frostTo
    e.y = y
  }

  private runCrystalVolley(e: Enemy, k: number) {
    e.x = this.bossFromX
    e.y = this.bossFromY
    if (k < 0.16) {
      this.bossPose = "idle"
      return
    }
    if (k < 0.42) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.36)
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 18, W - 18)
        this.sfx.iceCharge()
      }
      if (!this.reduced && Math.floor(this.time * 16) % 2 === 0) {
        const mouth = this.leviMouth(e.x, e.y)
        const side = (Math.floor(this.time * 16) % 5) - 2
        this.mote(mouth.x + side * 2, mouth.y + 3, side % 2 === 0 ? "#d8f4ff" : "#7ee8ff")
      }
      return
    }
    this.bossPose = "attack"
    if (!e.shotA) {
      e.shotA = true
      this.fireCrystalVolley(e)
      this.sfx.ice()
    }
  }

  private fireCrystalVolley(e: Enemy) {
    const mouth = this.leviMouth(e.x, e.y)
    const dy = 166 - mouth.y
    const base = Math.atan2(dy, this.bossAimX - mouth.x)
    const spread = [-0.7, -0.46, -0.23, 0, 0.23, 0.46, 0.7]
    const speed = 46
    for (let i = 0; i < spread.length; i++) {
      const a = base + (spread[i] ?? 0)
      this.armShard(mouth.x, mouth.y + 2, Math.cos(a) * speed, Math.sin(a) * speed, a, i)
    }
  }

  private armShard(x: number, y: number, vx: number, vy: number, spin: number, kind: number) {
    let shards = 0
    for (const b of this.bullets) if (b.alive && !b.friendly && b.style === "shard") shards++
    if (shards >= 7) return
    const b = this.allocBullet()
    if (!b) return
    b.alive = true
    b.friendly = false
    b.pierce = false
    b.style = "shard"
    b.hits.length = 0
    b.hunt = 0
    b.arc = spin
    b.wide = kind
    b.x = x
    b.y = y
    b.vx = vx
    b.vy = vy
  }

  private runGlaze(e: Enemy, k: number) {
    if (k < 0.2) {
      this.bossPose = "move"
      const goRight = e.diveSide > 0
      this.glazeFrom = goRight ? 28 : 96
      this.glazeTo = goRight ? 96 : 28
      const d = easeInOut(k / 0.2)
      e.x = lerp(this.bossFromX, goRight ? 36 : W - 36, d)
      e.y = lerp(this.bossFromY, 26, d)
      this.glazeX = -1
      return
    }
    if (k < 0.44) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      e.x = this.glazeFrom < this.glazeTo ? 36 : W - 36
      e.y = 26
      this.glazeX = -1
      if (!e.shotB) {
        e.shotB = true
        this.sfx.iceWarn()
      }
      return
    }
    if (k < 0.8) {
      this.bossPose = "attack"
      const d = (k - 0.44) / 0.36
      this.glazeX = lerp(this.glazeFrom, this.glazeTo, d)
      e.x = clamp(this.glazeX, 24, W - 24)
      e.y = 28
      if (!e.shotA) {
        e.shotA = true
        this.sfx.iceCharge()
      }
      if (!this.glazeHit && Math.abs(this.player.x - this.glazeX) < 4 && this.player.y > 36) {
        this.glazeHit = true
        this.nickFrost()
      }
      return
    }
    if (this.glazeX >= 0) {
      this.iceBreak(this.glazeX, 72)
      this.glazeX = -1
    }
    this.bossPose = "idle"
    e.open = true
    e.y = 30
  }

  private surgeCrests() {
    return [4, 8, 13, 7, 17, 11, 21, 9, 16, 23, 12, 19, 8, 15, 22, 10, 6, 14, 5, 3]
  }

  private surgeCols(b: Bullet) {
    const crests = this.surgeCrests()
    const dir = b.vx < 0 ? -1 : 1
    const base = Math.round(b.y)
    const origin = Math.round(b.x)
    const n = crests.length
    return crests.map((h, i) => {
      const x = origin + (dir > 0 ? i - (n - 1) : n - 1 - i) * 2
      return { x, top: base - h, base }
    })
  }

  private runFrozenSurge(e: Enemy, k: number) {
    if (k < 0.06) this.surgeDir = e.x < W / 2 ? 1 : -1
    const dip = k < 0.36 ? clamp(k / 0.2, 0, 1) : clamp((0.92 - k) / 0.28, 0, 1)
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * dip)
    e.x = this.bossFromX
    e.y = lerp(this.bossFromY, Math.min(this.bossFromY + 18, 56), eased)
    if (k < 0.36) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.32)
      if (!e.shotB) {
        e.shotB = true
        this.sfx.iceCharge()
      }
      return
    }
    this.bossPose = "attack"
    const laneBusy = this.bullets.some((b) => b.alive && !b.friendly && (b.style === "ice" || b.style === "shard" || b.style === "glacier"))
    if (!e.shotA && laneBusy) {
      this.bossActT = Math.max(this.bossActT, this.bossActDur * 0.66)
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.armSurge(this.surgeDir)
      this.sfx.ice()
    }
    if (k > 0.78) this.bossPose = "idle"
    if (this.bullets.some((b) => b.alive && !b.friendly && b.style === "surge") && this.bossActT < 0.5) this.bossActT = 0.5
  }

  private armSurge(dir: number) {
    for (const b of this.bullets) if (b.alive && !b.friendly && b.style === "surge") return
    const b = this.allocBullet()
    if (!b) return
    b.alive = true
    b.friendly = false
    b.pierce = false
    b.style = "surge"
    b.hits.length = 0
    b.hunt = 0
    b.arc = dir
    b.wide = 0
    b.x = dir > 0 ? -16 : W + 16
    b.y = 168
    b.vx = dir * 44
    b.vy = 0
  }

  private iceCols() {
    return [22, 54, 86, 118, 146]
  }

  private glacierLanes() {
    return [22, 50, 80, 110, 138]
  }

  private runGlacier(e: Enemy, k: number) {
    e.x = this.bossFromX
    e.y = this.bossFromY
    if (k < 0.08) {
      this.glacierMask = 0
      this.bossPose = "idle"
      return
    }
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.28)
    if (!e.shotB) {
      e.shotB = true
      this.sfx.iceCharge()
    }
    if (k < 0.36) return
    const born = Math.min(5, Math.floor((k - 0.36) / 0.07) + 1)
    const lanes = this.glacierLanes()
    for (let i = 0; i < born; i++) {
      if (this.glacierMask & (1 << i)) continue
      this.glacierMask |= 1 << i
      const x = lanes[i] ?? 80
      this.armGlacier(x, i)
    }
  }

  private armGlacier(x: number, kind: number) {
    let n = 0
    for (const b of this.bullets) if (b.alive && !b.friendly && b.style === "glacier") n++
    if (n >= 5) return
    const b = this.allocBullet()
    if (!b) return
    b.alive = true
    b.friendly = false
    b.pierce = false
    b.style = "glacier"
    b.hits.length = 0
    b.hunt = 0
    b.arc = kind * 1.3
    b.wide = kind
    b.x = x
    b.y = 4
    b.vx = 0
    b.vy = 70
  }

  private glacierImpact(x: number, y: number) {
    const colors = ["#f4fcff", "#d8f4ff", "#7ee8ff", "#2f5fd0", "#16306a"]
    for (let i = 0; i < 7; i++) {
      const p = this.allocParticle()
      if (!p) break
      const a = (Math.PI * 2 * i) / 7
      const sp = 18 + (i % 3) * 10
      p.alive = true
      p.kind = i === 0 ? "spark" : "ember"
      p.x = x
      p.y = y
      p.px = x
      p.py = y
      p.vx = Math.cos(a) * sp
      p.vy = Math.sin(a) * sp * 0.65 - 8
      p.life = 0.28 + (i % 3) * 0.06
      p.max = p.life
      p.color = colors[i % colors.length] ?? "#d8f4ff"
      p.burst = p.color
      p.big = i < 2
      p.morph = false
      p.form = 0
      p.tx = 0
      p.ty = 0
    }
    this.sfx.iceShatter()
  }

  private nickFrost() {
    if (!this.player.alive || this.player.invuln > 0 || this.mode !== "playing") return
    if (this.shieldT > 0) {
      this.pingShield()
      return
    }
    this.killPlayer()
  }

  private iceBreak(x: number, y: number) {
    const colors = ["#f4f4f4", "#9ee7ff", "#2f5fd0", "#16306a"]
    for (let i = 0; i < 4; i++) {
      const p = this.allocParticle()
      if (!p) break
      const a = (Math.PI * 2 * i) / 4 + 0.4
      p.alive = true
      p.kind = "ember"
      p.x = x
      p.y = y
      p.px = x
      p.py = y
      p.vx = Math.cos(a) * 28
      p.vy = Math.sin(a) * 28
      p.life = 0.16
      p.max = 0.16
      p.color = colors[i] ?? "#9ee7ff"
      p.burst = p.color
      p.big = false
      p.morph = false
      p.form = 0
    }
    this.sfx.iceShatter()
  }

  private bossIce(e: Enemy, heavy: boolean) {
    if (heavy) {
      const fan = [
        { vx: -10, vy: 24 },
        { vx: 0, vy: 28 },
        { vx: 10, vy: 24 },
      ]
      for (const shot of fan) this.armFoe(e.x + shot.vx * 0.2, e.y + 8, shot.vx, shot.vy, 0.9, "ice")
    } else {
      const dx = clamp((this.player.x - e.x) * 0.12, -12, 12)
      this.armFoe(e.x, e.y + 8, dx, 26, 0.9, "ice")
    }
    this.sfx.ice()
  }

  private glideCore(e: Enemy, k: number, span: number, toX: number, toY: number) {
    const d = 0.5 - 0.5 * Math.cos(Math.PI * clamp(k / span, 0, 1))
    e.x = lerp(this.bossFromX, toX, d)
    e.y = lerp(this.bossFromY, toY, d) + Math.sin(this.time * 1.15) * (1 - d)
  }

  private runDragonHover(e: Enemy, k: number) {
    this.bossPose = "idle"
    const burst = Math.min(1, k / 0.4)
    const d = 0.5 - 0.5 * Math.cos(Math.PI * burst)
    const bob = Math.sin(this.time * 2.2) * 1.2
    e.x = lerp(this.bossFromX, this.bossLane, d)
    e.y = 86 + bob
  }

  private runDragonBreath(e: Enemy, k: number) {
    const side = this.phoenixSide()
    e.diveSide = side
    const perch = side > 0 ? W - 58 : 58
    const glide = clamp(k / 0.3, 0, 1)
    const d = 0.5 - 0.5 * Math.cos(Math.PI * glide)
    e.x = lerp(this.bossFromX, perch, d)
    e.y = 86
    if (k < 0.26) {
      this.bossPose = "idle"
      if (!e.shotB) {
        e.shotB = true
        this.sfx.novaCharge()
      }
      return
    }
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.35)
    const step = 1 + Math.floor((k - 0.28) / 0.1)
    if (k > 0.28 && step > this.cannonWave && step <= 4) {
      this.cannonWave = step
      const flame = this.dragonFlame(e, k)
      const lane = clamp(flame.lane, 28, W - 28)
      const left = this.phoenixWing(e, -1)
      const right = this.phoenixWing(e, 1)
      this.launchBreath(left.x, left.y + 4, clamp(lane - 18, 16, W - 16))
      this.launchBreath(right.x, right.y + 4, clamp(lane + 18, 16, W - 16))
      if (step === 1) this.sfx.flame()
    }
    if (k > 0.84) {
      this.bossPose = "idle"
      e.open = true
    }
  }

  private runDragonBite(e: Enemy, k: number) {
    if (k < 0.22) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 28, W - 28)
        this.sfx.novaCharge()
      }
      e.y = lerp(this.bossFromY, 36, k / 0.22)
      return
    }
    if (k < 0.46) {
      this.bossPose = "attack"
      const d = (k - 0.22) / 0.24
      e.x = lerp(this.bossFromX, this.bossAimX, d)
      e.y = lerp(36, 54, d)
      return
    }
    e.x = this.bossAimX
    e.y = 50
    this.bossPose = "attack"
    const jaw = this.dragonJaw(e, k)
    if (jaw.reach > 0.9 && Math.abs(this.player.x - jaw.x) <= 8 && this.player.y >= jaw.y - 14) {
      this.nickMaw(this.player.x, 1)
    }
    if (k > 0.72) {
      const back = clamp((k - 0.72) / 0.28, 0, 1)
      e.y = lerp(58, 40, back)
      this.bossPose = "idle"
      e.open = true
    }
  }

  private runDragonSolar(e: Enemy, k: number) {
    const from = e.diveSide > 0 ? 58 : W - 58
    const to = clamp(this.bossAimX || this.player.x, 58, W - 58)
    if (k < 0.16) {
      this.bossPose = "idle"
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 58, W - 58)
        this.sfx.novaCharge()
      }
      this.glideCore(e, k, 0.16, from, 28)
      return
    }
    if (k < 0.3) {
      this.bossPose = "idle"
      e.x = from
      e.y = 24
      return
    }
    if (k < 0.68) {
      this.bossPose = "move"
      const d = (k - 0.3) / 0.38
      const exit = from < W / 2 ? W - 58 : 58
      e.x = lerp(from, d < 0.7 ? to : exit, d < 0.7 ? d / 0.7 : (d - 0.7) / 0.3)
      e.y = d < 0.55 ? lerp(24, 118, d / 0.55) : lerp(118, 34, (d - 0.55) / 0.45)
      if (!e.shotA && d > 0.48) {
        e.shotA = true
        this.nickMaw(e.x, 16)
        this.sfx.flame()
      }
      return
    }
    this.bossPose = "idle"
    const back = clamp((k - 0.68) / 0.32, 0, 1)
    e.x = from < W / 2 ? W - 58 : 58
    e.y = lerp(34, 38, back)
    if (k > 0.86) e.open = true
  }

  private nickMaw(x: number, reach: number) {
    if (!this.player.alive || this.player.invuln > 0 || this.mode !== "playing") return
    if (Math.abs(this.player.x - x) > reach) return
    if (this.shieldT > 0) {
      this.pingShield()
      return
    }
    this.killPlayer()
  }

  private launchBreath(x: number, y: number, aimX: number) {
    const dx = aimX - x
    const dy = 168 - y
    const len = Math.hypot(dx, dy) || 1
    this.armFoe(x, y, (dx / len) * 15, (dy / len) * 66, 1, "orb")
  }

  private runDragonBarrage(e: Enemy, k: number) {
    e.x = this.bossFromX
    e.y = 86
    if (k < 0.26) {
      this.bossPose = "idle"
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 28, W - 28)
        this.sfx.novaCharge()
      }
      return
    }
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.3)
    if (!e.shotA) {
      e.shotA = true
      const aim = clamp(this.bossAimX, 28, W - 28)
      const left = this.phoenixWing(e, -1)
      const right = this.phoenixWing(e, 1)
      const mouth = this.dragonMouth(e)
      this.launchBreath(left.x, left.y, aim - 22)
      this.launchBreath(mouth.x, mouth.y + 4, aim)
      this.launchBreath(right.x, right.y, aim + 22)
      this.sfx.flame()
    }
    if (k > 0.82) {
      this.bossPose = "idle"
      e.open = true
    }
  }

  private runSolarFeathers(e: Enemy, k: number) {
    e.x = this.bossFromX
    e.y = 86
    if (this.bossFall > 0 || !e.alive || e.hp <= 0) {
      for (const b of this.bullets) if (b.alive && !b.friendly && b.style === "quill") b.alive = false
      return
    }
    if (k < 0.4) {
      this.bossPose = "idle"
      if (!e.shotB) {
        e.shotB = true
        this.sfx.novaCharge()
      }
      return
    }
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.28)
    if (!e.shotA && this.mode === "playing") {
      e.shotA = true
      this.bossAimX = clamp(this.player.x, 24, W - 24)
      this.launchSolarFeathers(e)
      this.sfx.flame()
    }
    if (k > 0.78) {
      this.bossPose = "idle"
      e.open = true
    }
  }

  private launchSolarFeathers(e: Enemy) {
    const tier = this.bossPhase(e)
    const speed = tier >= 3 ? 58 : tier >= 2 ? 52 : 46
    const wide = tier >= 3 ? 1.18 : tier >= 2 ? 1.08 : 1
    const aim = clamp(this.bossAimX, 36, W - 36)
    const lane: Record<number, number> = { [-4]: 18, [-3]: 40, [-2]: 58, [-1]: 76, 1: 100, 2: 118, 3: 136, 4: 148 }
    for (const slot of [-4, -3, -2, -1, 0, 1, 2, 3, 4]) {
      const mag = Math.abs(slot)
      const side = Math.sign(slot)
      const ox = slot === 0 ? 0 : side * (18 + mag * 8)
      const oy = slot === 0 ? -4 : -40 + (4 - mag) * 8
      const x = clamp(e.x + ox, 10, W - 10)
      const y = e.y + oy
      const spread = slot === 0 ? aim : 80 + (lane[slot]! - 80) * wide
      const land = clamp(spread, 12, W - 12)
      const drop = mag === 0 || mag === 4 ? speed : mag === 2 ? speed * 0.9 : speed * 0.8
      const dx = land - x
      const dy = 172 - y
      const len = Math.hypot(dx, dy) || 1
      const scale = drop / (dy / len)
      this.armFoe(x, y, (dx / len) * scale, (dy / len) * scale, 1, "quill")
    }
  }

  private runSolarRings(e: Enemy, k: number) {
    e.x = this.bossFromX
    e.y = 86
    if (this.bossFall > 0 || !e.alive || e.hp <= 0) {
      for (const b of this.bullets) if (b.alive && !b.friendly && b.style === "ring") b.alive = false
      return
    }
    if (k < 0.24) {
      this.bossPose = "idle"
      if (!e.shotB) {
        e.shotB = true
        this.sfx.novaCharge()
      }
      return
    }
    this.bossPose = "idle"
    const marks = [0.24, 0.38, 0.52]
    if (this.mode === "playing" && this.cannonWave < 3 && k >= marks[this.cannonWave]!) {
      this.launchSolarRing(e, this.cannonWave)
      this.cannonWave += 1
      this.sfx.flame()
    }
    if (k > 0.72) e.open = true
  }

  private launchSolarRing(e: Enemy, index: number) {
    const ratio = e.hpMax > 0 ? e.hp / e.hpMax : 1
    const pace = ratio <= 0.3 ? 1.22 : ratio <= 0.5 ? 1.12 : 1
    const order = ratio <= 0.3 ? [1, 2, 0] : ratio <= 0.5 ? [2, 0, 1] : [0, 1, 2]
    const slot = order[index] ?? 0
    const aims = [clamp(e.x - 32, 28, W - 28), clamp(e.x + 32, 28, W - 28), clamp(e.x, 28, W - 28)]
    const aim = aims[slot] ?? e.x
    const y0 = e.y - 2
    const arc = Math.atan2((166 - y0) / 0.92, aim - e.x)
    let rings = 0
    for (const b of this.bullets) if (b.alive && !b.friendly && b.style === "ring") rings++
    if (rings >= 3) return
    const b = this.allocBullet()
    if (!b) return
    b.alive = true
    b.friendly = false
    b.pierce = false
    b.style = "ring"
    b.hits.length = 0
    b.hunt = 14
    b.arc = arc
    b.wide = 0.42
    b.x = e.x
    b.y = y0
    b.vx = 42 * pace
    b.vy = 8 * pace
  }

  private ringHitsPlayer(b: Bullet, phw: number) {
    const rx = b.hunt
    if (rx < 8) return false
    const samples: [number, number][] = [
      [-phw, 0],
      [0, 0],
      [phw, 0],
      [0, -5],
      [0, 5],
    ]
    for (const [ox, oy] of samples) {
      const dx = this.player.x + ox - b.x
      const sy = (this.player.y + oy - b.y) / 0.92
      const dist = Math.hypot(dx, sy)
      if (Math.abs(dist - rx) > 3.2) continue
      const a = Math.atan2(sy, dx)
      const d = Math.atan2(Math.sin(a - b.arc), Math.cos(a - b.arc))
      if (Math.abs(d) >= b.wide) return true
    }
    return false
  }

  private phoenixDiveMarks(ratio: number) {
    return ratio <= 0.25
      ? { commit: 0.18, strike: 0.27, pause: 0.36, unfold: 0.5 }
      : { commit: 0.24, strike: 0.33, pause: 0.42, unfold: 0.56 }
  }

  private phoenixDiveFold(k: number, marks: { commit: number; pause: number; unfold: number }) {
    const full = 0.7
    if (k < marks.commit) return (k / Math.max(0.05, marks.commit)) * full
    if (k < marks.pause) return full
    if (k < marks.unfold) return full * (1 - (k - marks.pause) / Math.max(0.04, marks.unfold - marks.pause))
    return 0
  }

  private phoenixDiveBank(k: number, marks: { commit: number; unfold: number }) {
    const aim = k < marks.commit ? this.bossAimX : this.swoopX
    let bank = clamp((aim - this.bossFromX) / 78, -0.34, 0.34)
    if (k >= marks.unfold) bank *= 1 - clamp((k - marks.unfold) / 0.16, 0, 1)
    return bank
  }

  private phoenixWingAngle(x: number, y: number, fold: number) {
    if (fold < 0.015) return 0
    const vert = clamp((78 - y) / 12, 0, 1)
    if (vert <= 0) return 0
    const v = vert * vert * (3 - 2 * vert)
    const t = x < 60 ? clamp((48 - x) / 32, 0, 1) : clamp((x - 72) / 32, 0, 1)
    if (t <= 0) return 0
    return fold * (t * t * (3 - 2 * t)) * v
  }

  private swoopFolded(x: number, y: number, fold: number) {
    const mag = this.phoenixWingAngle(x, y, fold)
    if (mag <= 0.0008) return { x, y, mag }
    const left = x < 60
    const ox = left ? 50 : 70
    const oy = 50
    const c = Math.cos(mag)
    const s = Math.sin(mag)
    const dx = x - ox
    const dy = y - oy
    if (left) return { x: ox + dx * c - dy * s, y: oy + dx * s + dy * c, mag }
    return { x: ox + dx * c + dy * s, y: oy - dx * s + dy * c, mag }
  }

  private swoopForward(x: number, y: number, fold: number, bank: number) {
    const folded = this.swoopFolded(x, y, fold)
    let px = folded.x
    let py = folded.y
    if (Math.abs(bank) > 0.01) {
      const c = Math.cos(bank)
      const s = Math.sin(bank)
      const dx = px - 60
      const dy = py - 54
      px = 60 + dx * c - dy * s
      py = 54 + dx * s + dy * c
    }
    return { x: px, y: py }
  }

  private swoopBridge(
    data: Uint8ClampedArray,
    bw: number,
    bh: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    si: number,
    src: Uint8ClampedArray,
    pad: number,
  ) {
    let x = Math.round(x0) + pad
    let y = Math.round(y0) + pad
    const bx = Math.round(x1) + pad
    const by = Math.round(y1) + pad
    const dx = Math.abs(bx - x)
    const dy = Math.abs(by - y)
    const sx = bx >= x ? 1 : -1
    const sy = by >= y ? 1 : -1
    let err = dx - dy
    for (let steps = 0; steps < 6; steps++) {
      if (x >= 0 && y >= 0 && x < bw && y < bh) {
        const di = (y * bw + x) * 4
        if (data[di + 3] < 16) {
          data[di] = src[si]
          data[di + 1] = src[si + 1]
          data[di + 2] = src[si + 2]
          data[di + 3] = src[si + 3]
        }
      }
      if (x === bx && y === by) break
      const e2 = 2 * err
      if (e2 > -dy) {
        err -= dy
        x += sx
      }
      if (e2 < dx) {
        err += dx
        y += sy
      }
    }
  }

  private swoopThreat(e: Enemy) {
    if (this.bossAct !== "swoop" || this.swoopHit || this.bossFall > 0) return false
    const ratio = e.hpMax > 0 ? e.hp / e.hpMax : 1
    const marks = this.phoenixDiveMarks(ratio)
    const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 0
    if (k < marks.commit || k > marks.pause) return false
    const fold = this.phoenixDiveFold(k, marks)
    const bank = this.phoenixDiveBank(k, marks)
    const phw = this.player.dual ? 13 : 6
    const spots: [number, number, number][] = [
      [60, 98, 8],
      [60, 108, 6],
    ]
    for (const [sx, sy, r] of spots) {
      const p = this.swoopForward(sx, sy, fold, bank)
      const wx = e.x - 60 + p.x
      const wy = e.y - 60 + p.y
      if (Math.abs(wx - this.player.x) <= phw + r && Math.abs(wy - this.player.y) <= 5 + r * 0.4) return true
    }
    return false
  }

  private runPhoenixDive(e: Enemy, k: number) {
    const ratio = e.hpMax > 0 ? e.hp / e.hpMax : 1
    const marks = this.phoenixDiveMarks(ratio)
    const homeX = this.bossFromX
    const homeY = 86
    if (this.bossFall > 0 || !e.alive || e.hp <= 0) return
    if (k < marks.commit) {
      this.bossPose = "idle"
      e.x = homeX
      e.y = homeY
      this.bossAimX = clamp(this.player.alive ? this.player.x : this.bossAimX, 28, W - 28)
      if (!e.shotB) {
        e.shotB = true
        this.sfx.novaCharge()
      }
      return
    }
    if (!e.shotA) {
      e.shotA = true
      const aim = clamp(this.player.alive ? this.player.x : this.bossAimX, 28, W - 28)
      this.bossAimX = aim
      this.swoopX = clamp(homeX + clamp(aim - homeX, -58, 58), 50, W - 50)
      this.swoopY = 122
      this.swoopHit = false
      this.sfx.flame()
      this.bump(0.28)
    }
    if (k < marks.strike) {
      this.bossPose = "attack"
      const u = clamp((k - marks.commit) / Math.max(0.04, marks.strike - marks.commit), 0, 1)
      const ease = 1 - (1 - u) * (1 - u)
      e.x = lerp(homeX, this.swoopX, ease)
      e.y = lerp(homeY, this.swoopY, ease)
      return
    }
    if (k < marks.unfold) {
      e.x = this.swoopX
      e.y = this.swoopY
      this.bossPose = "idle"
      if (!this.swoopBurst) {
        this.swoopBurst = true
        this.burst(e.x, e.y + 28, "#ffd24a", 8)
        this.burst(e.x, e.y + 36, "#ff6a18", 6)
      }
      return
    }
    this.bossPose = "move"
    const u = clamp((k - marks.unfold) / Math.max(0.08, 1 - marks.unfold), 0, 1)
    const ease = u * u * (3 - 2 * u)
    e.x = lerp(this.swoopX, homeX, ease)
    e.y = lerp(this.swoopY, homeY, ease)
    if (k > 0.86) e.open = true
  }

  private drawPhoenixStoop(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, hurt: boolean) {
    const base = this.phoenix
    if (!base) return
    const e = this.enemies.find((en) => en.alive && en.pattern === 5)
    const ratio = e && e.hpMax > 0 ? e.hp / e.hpMax : 1
    const marks = this.phoenixDiveMarks(ratio)
    const fold = this.phoenixDiveFold(k, marks)
    const bank = this.phoenixDiveBank(k, marks)
    const sheet = this.trimPhoenixSkirt(base)
    const src = sheet.canvas
    const sw = src.width
    const sh = src.height
    const pad = 16
    const bw = sw + pad * 2
    const bh = sh + pad * 2
    if (!this.swoopBuf || this.swoopBuf.width !== bw || !this.swoopPix) {
      const buf = document.createElement("canvas")
      buf.width = bw
      buf.height = bh
      this.swoopBuf = buf
      const g = buf.getContext("2d")
      this.swoopPix = g ? g.createImageData(bw, bh) : null
    }
    const buf = this.swoopBuf
    const pix = this.swoopPix
    const sg = src.getContext("2d")
    const bg = buf?.getContext("2d")
    if (!buf || !pix || !sg || !bg) {
      ctx.drawImage(src, Math.round(x), Math.round(y))
      return
    }
    if (this.swoopSrcCanvas !== src || !this.swoopSrcSnap || this.swoopSrcSnap.width !== sw || this.swoopSrcSnap.height !== sh) {
      this.swoopSrcCanvas = src
      this.swoopSrcSnap = sg.getImageData(0, 0, sw, sh)
    }
    const s = this.swoopSrcSnap.data
    const d = pix.data
    if (!this.swoopFold || this.swoopFold.width !== bw || this.swoopFold.height !== bh) this.swoopFold = bg.createImageData(bw, bh)
    const fd = this.swoopFold.data
    fd.fill(0)
    const need = sw * sh * 2
    if (!this.swoopPts || this.swoopPts.length !== need) this.swoopPts = new Float32Array(need)
    const pts = this.swoopPts
    const wings = this.swoopWingIds
    wings.length = 0
    const plot = (ix: number, iy: number, si: number) => {
      if (ix < 0 || iy < 0 || ix >= bw || iy >= bh) return
      const di = (iy * bw + ix) * 4
      fd[di] = s[si]
      fd[di + 1] = s[si + 1]
      fd[di + 2] = s[si + 2]
      fd[di + 3] = s[si + 3]
    }
    for (let sy = 0; sy < sh; sy++) {
      for (let sx = 0; sx < sw; sx++) {
        const id = sy * sw + sx
        const si = id * 4
        if (s[si + 3] < 16) {
          pts[id * 2] = Number.NaN
          continue
        }
        const folded = this.swoopFolded(sx, sy, fold)
        pts[id * 2] = folded.x
        pts[id * 2 + 1] = folded.y
        if (folded.mag > 0.0008) wings.push(id)
        else plot(Math.round(folded.x) + pad, Math.round(folded.y) + pad, si)
      }
    }
    for (const id of wings) plot(Math.round(pts[id * 2]) + pad, Math.round(pts[id * 2 + 1]) + pad, id * 4)
    for (let sy = 0; sy < sh; sy++) {
      for (let sx = 0; sx < sw; sx++) {
        const id = sy * sw + sx
        const px = pts[id * 2]
        if (Number.isNaN(px)) continue
        const py = pts[id * 2 + 1]
        const si = id * 4
        if (sx + 1 < sw) {
          const nx = pts[(id + 1) * 2]
          if (!Number.isNaN(nx)) {
            const ny = pts[(id + 1) * 2 + 1]
            if ((px - nx) * (px - nx) + (py - ny) * (py - ny) > 1.82) this.swoopBridge(fd, bw, bh, px, py, nx, ny, si, s, pad)
          }
        }
        if (sy + 1 < sh) {
          const nx = pts[(id + sw) * 2]
          if (!Number.isNaN(nx)) {
            const ny = pts[(id + sw) * 2 + 1]
            if ((px - nx) * (px - nx) + (py - ny) * (py - ny) > 1.82) this.swoopBridge(fd, bw, bh, px, py, nx, ny, si, s, pad)
          }
        }
      }
    }
    d.fill(0)
    const bankOn = Math.abs(bank) > 0.01
    const bc = Math.cos(-bank)
    const bs = Math.sin(-bank)
    for (let py = 0; py < bh; py++) {
      for (let px = 0; px < bw; px++) {
        let lx = px - pad
        let ly = py - pad
        if (bankOn) {
          const dx = lx - 60
          const dy = ly - 54
          lx = 60 + dx * bc - dy * bs
          ly = 54 + dx * bs + dy * bc
        }
        const ix = Math.round(lx) + pad
        const iy = Math.round(ly) + pad
        if (ix < 0 || iy < 0 || ix >= bw || iy >= bh) continue
        const si = (iy * bw + ix) * 4
        if (fd[si + 3] < 16) continue
        const di = (py * bw + px) * 4
        d[di] = fd[si]
        d[di + 1] = fd[si + 1]
        d[di + 2] = fd[si + 2]
        d[di + 3] = fd[si + 3]
      }
    }
    bg.putImageData(pix, 0, 0)
    const ox = Math.round(x - pad)
    const oy = Math.round(y - pad)
    ctx.save()
    ctx.imageSmoothingEnabled = false
    if (hurt) ctx.filter = "brightness(1.7)"
    ctx.drawImage(buf, ox, oy)
    ctx.filter = "none"
    ctx.restore()
    const world = (sx: number, sy: number) => {
      const p = this.swoopForward(sx, sy, fold, bank)
      return { x: Math.round(x + p.x), y: Math.round(y + p.y) }
    }
    for (const tip of sheet.tips) {
      const p = world(tip.x, tip.y)
      const on = Math.sin(this.time * 9 + tip.seed) > 0.1
      ctx.fillStyle = tip.hot ? "#fffef2" : "#ffe566"
      ctx.fillRect(p.x, p.y, 1, 1)
      if (tip.hot && on) {
        ctx.fillStyle = "#ffd24a"
        ctx.fillRect(p.x + tip.dx, p.y + tip.dy, 1, 1)
      }
      if (k >= marks.unfold && tip.hot && on) {
        ctx.fillStyle = "#fffef2"
        ctx.fillRect(p.x + tip.dx * 2, p.y + tip.dy * 2, 1, 1)
      }
    }
    const eyes = [
      [42, 39],
      [77, 39],
    ]
    const glow = k < marks.unfold
    for (const eye of eyes) {
      const p = world(eye[0], eye[1])
      ctx.fillStyle = glow ? "#fffef2" : "#ffd24a"
      ctx.fillRect(p.x, p.y, 2, 1)
      if (glow) {
        ctx.fillStyle = "#ffe566"
        ctx.fillRect(p.x - 1, p.y, 1, 1)
        ctx.fillRect(p.x + 2, p.y, 1, 1)
      }
    }
    const chest = world(60, 54)
    const flash = k > marks.commit - 0.045 && k < marks.commit + 0.02
    ctx.fillStyle = flash ? "#fffef2" : k < marks.unfold ? "#ffe566" : "#ffc040"
    ctx.fillRect(chest.x - 1, chest.y, 3, 2)
    ctx.fillStyle = "#ff9a1e"
    ctx.fillRect(chest.x - 2, chest.y + 1, 5, 1)
    if (flash) {
      ctx.fillStyle = "#fff6c8"
      ctx.fillRect(chest.x - 7, chest.y, 3, 1)
      ctx.fillRect(chest.x + 5, chest.y, 3, 1)
      ctx.fillRect(chest.x, chest.y - 6, 1, 3)
      ctx.fillRect(chest.x, chest.y + 4, 1, 3)
    }
    this.drawPhoenixDiveFx(ctx, x, y, k, marks, fold, bank)
    if (k >= marks.strike && k < marks.strike + 0.07) {
      const nose = world(60, 108)
      const age = (k - marks.strike) / 0.07
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2
        const rad = 3 + age * 8
        ctx.fillStyle = i % 3 === 0 ? "#fffef2" : i % 3 === 1 ? "#ffd24a" : "#ff9a1e"
        ctx.fillRect(Math.round(nose.x + Math.cos(a) * rad), Math.round(nose.y + Math.sin(a) * rad * 0.72), 1, 1)
      }
    }
  }

  private drawPhoenixDiveFx(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    k: number,
    marks: { commit: number; strike: number; pause: number },
    fold: number,
    bank: number,
  ) {
    const world = (sx: number, sy: number) => {
      const p = this.swoopForward(sx, sy, fold, bank)
      return { x: x + p.x, y: y + p.y }
    }
    if (k < marks.commit) {
      const chest = world(60, 54)
      const aimX = this.bossAimX - (x + 60) + chest.x
      const aimY = chest.y + 36
      for (let i = 2; i <= 6; i++) {
        if ((i + Math.floor(this.time * 12)) % 2 === 0) continue
        const t = i / 8
        ctx.fillStyle = i % 2 === 0 ? "#fff6c8" : "#ffd24a"
        ctx.fillRect(Math.round(chest.x + (aimX - chest.x) * t), Math.round(chest.y + (aimY - chest.y) * t), 1, 1)
      }
      return
    }
    if (k > marks.pause + 0.04) return
    const crown = world(60, 14)
    const left = world(16, 28)
    const right = world(104, 28)
    const dx = this.swoopX - this.bossFromX
    const dy = this.swoopY - 86
    const len = Math.hypot(dx, dy) || 1
    const ux = dx / len
    const uy = dy / len
    const px = -uy
    const py = ux
    const tick = Math.floor(this.time * 16)
    const wake = (sx: number, sy: number, out: number) => {
      const streak = [4, 6, 8]
      for (const i of streak) {
        ctx.fillStyle = i < 5 ? "#fffef2" : i < 7 ? "#ffe566" : "#ffd24a"
        ctx.fillRect(Math.round(sx - ux * i + px * out), Math.round(sy - uy * i + py * out), 1, 1)
      }
      const along = 5 + ((tick + Math.abs(out)) % 4)
      const side = out === 0 ? (tick % 2 === 0 ? 2 : -2) : out * 2
      ctx.fillStyle = tick % 3 === 0 ? "#fffef2" : tick % 3 === 1 ? "#ffd24a" : "#ff9a1e"
      ctx.fillRect(Math.round(sx - ux * along + px * side), Math.round(sy - uy * along + py * side), 1, 1)
    }
    wake(crown.x, crown.y, 0)
    wake(left.x, left.y, -2)
    wake(right.x, right.y, 2)
    if (tick % 3 === 0) {
      ctx.fillStyle = "#fffef2"
      ctx.fillRect(Math.round(crown.x - ux * 6 + px * 3), Math.round(crown.y - uy * 6 + py * 3), 1, 1)
      ctx.fillStyle = "#ffe566"
      ctx.fillRect(Math.round(crown.x - ux * 7 + px * 4), Math.round(crown.y - uy * 7 + py * 4), 1, 1)
      ctx.fillStyle = "#fffef2"
      ctx.fillRect(Math.round(crown.x - ux * 7 + px * 3), Math.round(crown.y - uy * 7 + py * 3), 1, 1)
    }
    const ghost = (sx: number, sy: number, back: number, out: number, hot: string) => {
      const gx = sx - ux * back + px * out
      const gy = sy - uy * back + py * out
      ctx.fillStyle = hot
      ctx.fillRect(Math.round(gx), Math.round(gy), 1, 1)
      ctx.fillStyle = "#ffd24a"
      ctx.fillRect(Math.round(gx - ux + px), Math.round(gy - uy + py), 1, 1)
      ctx.fillRect(Math.round(gx - ux - px), Math.round(gy - uy - py), 1, 1)
      ctx.fillStyle = "#ff9a1e"
      ctx.fillRect(Math.round(gx - ux * 2), Math.round(gy - uy * 2), 1, 1)
    }
    ghost(left.x, left.y, 9, -5, "#fffef2")
    ghost(right.x, right.y, 9, 5, "#fffef2")
    if (k < marks.strike) {
      ghost(left.x, left.y, 13, -6, "#ffe566")
      ghost(right.x, right.y, 13, 6, "#ffe566")
    }
  }

  private runHover(e: Enemy, k: number) {
    if (e.pattern === 5) {
      this.runDragonHover(e, k)
      return
    }
    if (e.pattern === 7 && this.stage === 5) {
      this.flyVoidwing(e, k)
      this.bossPose = "move"
      return
    }
    this.bossPose = "move"
    const burst = Math.min(1, k / 0.46)
    const d = 0.5 - 0.5 * Math.cos(Math.PI * burst)
    const bob = Math.sin(this.time * 1.4) * 1
    const rise = this.bossTick % 2 === 0 ? 28 : 40
    e.x = lerp(this.bossFromX, this.bossLane, d)
    e.y = lerp(this.bossFromY, rise, d) + bob
  }

  private runCannons(e: Enemy, k: number) {
    const dir = e.diveSide || 1
    if (k < 0.28) {
      this.bossPose = "move"
      this.glideCore(e, k, 0.28, this.bossLane, 32)
      return
    }
    const slide = k < 0.5 ? 0 : (k - 0.5) * (this.bossPhase(e) >= 3 ? 28 : 16) * dir
    e.x = clamp(this.bossLane + slide, 42, W - 42)
    e.y = 32
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.22)
    if (!e.shotB) {
      e.shotB = true
      this.sfx.magmaCharge()
    }
    if (k >= 0.5 && this.cannonWave < 1) {
      this.cannonWave = 1
      this.armFoe(e.x - 26, e.y + 14, -8, 44, 0.92, "magma")
      this.sfx.magma()
    }
    if (k >= 0.62 && this.cannonWave < 2) {
      this.cannonWave = 2
      this.armFoe(e.x + 26, e.y + 14, 8, 44, 0.92, "magma")
      this.sfx.magma()
    }
    if (this.bossPhase(e) >= 2 && k > 0.9) {
      this.bossPose = "idle"
      e.open = true
    }
  }

  private runBarrage(e: Enemy, k: number) {
    if (e.pattern === 5) {
      this.runDragonBarrage(e, k)
      return
    }
    if (k < 0.32) {
      this.bossPose = "move"
      this.glideCore(e, k, 0.32, this.bossLane, 30)
      return
    }
    e.x = this.bossLane
    e.y = 30
    if (k < 0.52) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 24, W - 24)
        this.sfx.magmaCharge()
      }
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.bossPose = "attack"
      const burst = this.bossPhase(e) >= 3
      if (burst) {
        for (const vx of [-22, -8, 8, 22]) {
          if (Math.abs(e.x + vx * 0.4 - this.bossAimX) < 12) continue
          this.armFoe(e.x, e.y + 6, vx, 30, 0.94, "orb")
        }
      } else {
        for (const vx of [-24, -8, 8, 24]) this.armFoe(e.x, e.y + 8, vx, 38, 0.92, "magma")
      }
      this.sfx.magma()
      return
    }
    if (k > 0.82) {
      this.bossPose = "idle"
      e.open = true
    }
  }

  private runOverload(e: Enemy, k: number) {
    if (k < 0.34) {
      this.bossPose = "move"
      this.glideCore(e, k, 0.34, this.bossLane, 32)
      return
    }
    e.x = this.bossLane
    e.y = 32
    if (k < 0.58) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.34)
      if (!e.shotB) {
        e.shotB = true
        this.overloadLane = clamp(this.player.x, 28, W - 28)
        this.sfx.magmaCharge()
      }
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.bossPose = "attack"
      this.armFoe(this.overloadLane, e.y + 8, 0, 78, 0.98, "overload")
      this.sfx.magmaBlast()
      return
    }
    this.bossPose = "idle"
    e.open = true
  }

  private runMeteor(e: Enemy, k: number) {
    e.x = clamp(this.bossLane, 42, W - 42)
    e.y = 32
    if (k < 0.46) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 20, W - 20)
        this.meteorAimY = clamp(this.player.y, 90, H - 28)
        this.sfx.magmaCharge()
      }
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.bossPose = "attack"
      const ox = e.x
      const oy = 80
      const dx = this.bossAimX - ox
      const dy = this.meteorAimY - oy
      const len = Math.hypot(dx, dy) || 1
      const sp = 26
      this.armFoe(ox, oy, (dx / len) * sp, (dy / len) * sp, 1, "meteor")
      this.sfx.magma()
    }
  }

  private runCoreDive(e: Enemy, k: number) {
    const floorY = 100
    const homeY = 30
    if (k < 0.18) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.2)
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 36, W - 36)
        this.sfx.magmaCharge()
      }
      return
    }
    if (k < 0.46) {
      this.bossPose = "move"
      this.glideCore(e, (k - 0.18) / 0.28, 1, this.bossAimX, floorY)
      return
    }
    e.x = this.bossAimX
    e.y = floorY
    if (k < 0.64) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.34)
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.bossPose = "attack"
      this.armFoe(e.x, e.y + 16, 0, 96, 1, "overload")
      this.sfx.magmaBlast()
    }
    if (k < 0.72) return
    this.bossPose = "move"
    const back = clamp((k - 0.72) / 0.28, 0, 1)
    const d = 0.5 - 0.5 * Math.cos(Math.PI * back)
    e.x = lerp(this.bossAimX, this.bossLane, d)
    e.y = lerp(floorY, homeY, d)
  }

  private runDrones(e: Enemy, k: number) {
    if (k < 0.28) {
      this.bossPose = "move"
      this.glideCore(e, k, 0.28, this.bossLane, 34)
      return
    }
    e.x = this.bossLane
    e.y = 34
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.18)
    if (!e.shotA && k >= 0.4) {
      e.shotA = true
      this.releaseDrones()
      this.sfx.swarm()
    }
    if (k > 0.82) {
      this.bossPose = "idle"
      e.open = true
    }
  }

  private releaseDrones() {
    let alive = 0
    let id = 1
    for (const foe of this.enemies) {
      id = Math.max(id, foe.id + 1)
      if (foe.alive && foe.onePass) alive += 1
    }
    const room = Math.max(0, 2 - alive)
    for (let i = 0; i < room; i++) {
      const fromLeft = i === 0
      const x = clamp(this.bossX + (fromLeft ? -18 : 18), 20, W - 20)
      this.enemies.push(
        this.makeEnemy({
          id: id + i,
          kind: "bee",
          tint: "red",
          col: fromLeft ? 0 : 4,
          row: 4,
          state: "dive",
          x,
          y: this.bossY + 10,
          onePass: true,
          pattern: 1,
          diveSide: fromLeft ? 1 : -1,
          diveDur: 2.6,
          originX: x,
          originY: this.bossY + 10,
          aimX: clamp(this.player.x + (fromLeft ? -18 : 18), 20, W - 20),
        }),
      )
    }
  }

  private runRift(e: Enemy, k: number, tier: number) {
    if (k < 0.22) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.22)
      e.x = lerp(this.bossFromX, W / 2, d)
      e.y = lerp(this.bossFromY, 28, d)
      return
    }
    if (k < 0.48) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.28)
      e.x = W / 2
      e.y = 28
      if (!e.shotB) {
        e.shotB = true
        this.riftGap = clamp(this.player.x, 36, W - 36)
      }
      return
    }
    if (k < 0.66) {
      this.bossPose = "attack"
      e.x = W / 2
      e.y = 32
      if (!e.shotA) {
        e.shotA = true
        const cols = [18, 42, 66, 94, 118, 142]
        for (const x of cols) {
          if (Math.abs(x - this.riftGap) < 22) continue
          this.armFoe(x, e.y + 8, 0, tier >= 3 ? 38 : 30, 0.9, "magma")
        }
        this.sfx.magma()
        this.sfx.pulseMusic(0.82, 0.36)
      }
      return
    }
    this.bossPose = "idle"
    e.open = true
    e.x = W / 2
    e.y = 30
  }

  private runDragonBeam(e: Enemy, k: number) {
    e.x = this.bossFromX
    e.y = 86
    if (k < 0.28) {
      this.bossPose = "idle"
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 32, W - 32)
        this.armNovaGap()
        this.sfx.novaCharge()
      }
      this.bossWind = Math.max(this.bossWind, 0.25)
      return
    }
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.4)
    if (!e.shotA) {
      e.shotA = true
      this.sfx.novaBlast()
      const mouth = this.dragonMouth(e)
      const x = this.bossAimX
      this.launchBreath(mouth.x, mouth.y + 4, x)
      this.launchBreath(mouth.x - 4, mouth.y + 8, x - 22)
      this.launchBreath(mouth.x + 4, mouth.y + 8, x + 22)
    }
    if (k > 0.84) {
      this.bossPose = "idle"
      e.open = true
    }
  }

  private runNova(e: Enemy, k: number, _tier: number) {
    if (e.pattern === 5) {
      this.runDragonBeam(e, k)
      return
    }
    if (k < 0.22) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.22)
      e.x = lerp(this.bossFromX, W / 2, d)
      e.y = lerp(this.bossFromY, 28, d)
      return
    }
    if (k < 0.4) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.22)
      e.x = W / 2
      e.y = 28
      return
    }
    if (k < 0.58) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.34)
      e.x = W / 2
      e.y = 30
      if (!e.shotB) {
        e.shotB = true
        this.armNovaGap()
        this.sfx.novaCharge()
      }
      return
    }
    if (k < 0.74) {
      this.bossPose = "attack"
      e.x = W / 2
      e.y = 32
      if (!e.shotA) {
        e.shotA = true
        this.fireNova(e)
      }
      return
    }
    this.bossPose = "idle"
    e.open = true
    e.x = W / 2
    e.y = 30
  }

  private novaCols() {
    return [18, 50, 82, 114, 146]
  }

  private armNovaGap() {
    const cols = this.novaCols()
    this.novaSafe = clamp(this.player.x, 24, W - 24)
    let skip = 0
    let best = 999
    cols.forEach((x, i) => {
      const dist = Math.abs(x - this.novaSafe)
      if (dist < best) {
        best = dist
        skip = i
      }
    })
    this.novaSkip = skip
  }

  private fireNova(e: Enemy) {
    const cols = this.novaCols()
    cols.forEach((x, i) => {
      if (i === this.novaSkip) return
      this.armFoe(x, e.y + 8, 0, 36, 0.9)
    })
    this.sfx.novaBlast()
    this.sfx.pulseMusic(0.78, 0.45)
  }

  private bossShot(e: Enemy, kind: "single" | "fan") {
    if (kind === "fan") {
      this.bossFan(e)
      return
    }
    const dx = this.player.x - e.x
    const dy = Math.max(24, this.player.y - e.y)
    const len = Math.hypot(dx, dy) || 1
    this.armFoe(e.x, e.y + 8, (dx / len) * 22, Math.max(28, (dy / len) * 34), 0.9)
    this.sfx.foe("boss")
  }

  private bossFan(e: Enemy) {
    const fan = [
      { vx: -26, vy: 34 },
      { vx: 0, vy: 40 },
      { vx: 26, vy: 34 },
    ]
    for (const shot of fan) this.armFoe(e.x + shot.vx * 0.15, e.y + 8, shot.vx, shot.vy, 0.9)
    this.sfx.foe("boss")
  }

  private bossRain(e: Enemy) {
    for (const ox of [-16, -5, 5, 16]) this.armFoe(e.x + ox, e.y + 8, ox * 0.28, 44, 0.9)
    this.sfx.foe("boss")
  }

  private bossRing(e: Enemy, step: number) {
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * 0.2 + (i / 3) * Math.PI * 0.6 + (step % 2) * 0.22
      const sp = 32
      this.armFoe(e.x, e.y + 6, Math.cos(a) * sp, Math.sin(a) * sp, 0.9)
    }
    this.sfx.foe("boss")
  }

  private flyVoidwing(e: Enemy, k: number) {
    const roof = 66
    const left = 62
    const right = 98
    const from = clamp(this.bossFromX, left, right)
    const prefer = this.bossTick % 2 === 0 ? right : left
    const dest = Math.abs(from - prefer) < 10 ? (from < W / 2 ? right : left) : prefer
    const glide = 0.5 - 0.5 * Math.cos(Math.PI * clamp(k, 0, 1))
    e.x = clamp(lerp(from, dest, glide) + Math.sin(this.time * 1.7) * 2.5, left, right)
    e.y = roof + Math.sin(this.time * 1.15) * 5 + Math.sin(glide * Math.PI) * 4
    e.diveSide = dest >= from ? 1 : -1
  }

  private runVoidwingCannons(e: Enemy, k: number) {
    this.flyVoidwing(e, k)
    this.bossPose = k < 0.2 ? "move" : "attack"
    this.bossWind = Math.max(this.bossWind, 0.2)
    const y = e.y + 6
    const left = e.x - 34
    const right = e.x + 34
    const spread = this.bossPhase(e) >= 2
    if (k >= 0.34 && this.cannonWave < 1) {
      this.cannonWave = 1
      this.armFoe(left, y, -6, 42, 1, "plasma")
      this.sfx.cannon()
    }
    if (k >= 0.46 && this.cannonWave < 2) {
      this.cannonWave = 2
      this.armFoe(right, y, 6, 42, 1, "plasma")
      this.sfx.cannon()
    }
    if (k >= 0.62 && this.cannonWave < 3) {
      this.cannonWave = 3
      if (spread) {
        this.armFoe(left, y, -16, 36, 1, "plasma")
        this.armFoe(left, y, 0, 40, 1, "plasma")
        this.armFoe(left, y, 16, 36, 1, "plasma")
      } else this.armFoe(left, y, -4, 44, 1, "plasma")
      this.sfx.cannon()
    }
    if (k >= 0.74 && this.cannonWave < 4) {
      this.cannonWave = 4
      this.armFoe(right, y, 4, 44, 1, "plasma")
      this.sfx.cannon()
    }
  }

  private runVoidwingLance(e: Enemy, k: number) {
    this.flyVoidwing(e, k)
    if (k < 0.22) {
      this.bossPose = "move"
      this.wingBeam = -1
      this.wingBeamHot = false
      return
    }
    if (k < 0.84) {
      this.bossPose = "attack"
      e.open = true
      this.wingBeam = e.x
      this.wingBeamHot = k >= 0.4
      if (!e.shotB && k >= 0.28) {
        e.shotB = true
        this.sfx.wingLance(false)
      }
      if (!e.shotA && k >= 0.4) {
        e.shotA = true
        this.sfx.wingLance(true)
      }
      if (this.wingBeamHot) this.touchWingBeam()
      return
    }
    this.wingBeam = -1
    this.wingBeamHot = false
    this.bossPose = "idle"
    e.open = true
  }

  private touchWingBeam() {
    if (!this.wingBeamHot || this.wingBeamHit) return
    if (!this.player.alive || this.player.invuln > 0 || this.mode !== "playing") return
    if (Math.abs(this.player.x - this.wingBeam) >= 6 || this.player.y < 48) return
    this.wingBeamHit = true
    if (this.shieldT > 0) {
      this.pingShield()
      return
    }
    this.killPlayer()
  }

  private runVoidwingMissiles(e: Enemy, k: number) {
    this.flyVoidwing(e, k)
    if (k < 0.26) {
      this.bossPose = "move"
      return
    }
    if (k < 0.5) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.28)
      if (!e.shotB) {
        e.shotB = true
        this.sfx.wingLance(false)
      }
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.bossPose = "attack"
      const tips = this.bossTick % 2 === 0 ? [-50, 50] : [-50, 0, 50]
      for (const ox of tips) {
        const x = clamp(e.x + ox, 18, W - 18)
        this.armFoe(x, e.y + (ox === 0 ? 12 : 2), ox * 0.12, 26, 1, "hunter", 0.38)
      }
      this.sfx.wingShot()
    }
  }

  private armFoe(x: number, y: number, vx: number, vy: number, drag = 1, style: Weapon = "pulse", hunt = 0) {
    let count = 0
    let quills = 0
    for (const b of this.bullets) {
      if (!b.alive || b.friendly) continue
      if (b.style === "quill") quills++
      else count++
    }
    if (style === "quill" ? quills >= 9 : count >= 8) return
    const b = this.allocBullet()
    if (!b) return
    b.alive = true
    b.friendly = false
    b.pierce = false
    b.style = style
    b.hits.length = 0
    b.hunt = hunt
    b.x = x
    b.y = y
    b.vx = vx * drag
    b.vy = vy * drag
  }

  private updateDance(e: Enemy, dt: number) {
    const prevX = e.x
    const prevY = e.y
    const p = this.danceAt(e.col, this.danceAge * this.danceLag)
    if (this.danceAge < 0.45) {
      const u = easeInOut(this.danceAge / 0.45)
      e.x = lerp(e.originX, p.x, u)
      e.y = lerp(e.originY, p.y, u)
    } else {
      e.x = p.x
      e.y = p.y
      e.originX = prevX
      e.originY = prevY
    }
    const step = this.danceIndex(this.danceAge * this.danceLag)
    if (e.col === 0 && step !== this.danceMark) {
      this.danceMark = step
      this.burst(W / 2, 58, "#f4f4f4", 5)
    }
    void dt
  }

  private danceIndex(age: number) {
    let t = age
    for (let i = 0; i < DANCE.length; i++) {
      const dur = DANCE[i]?.dur ?? 1
      if (t <= dur || i === DANCE.length - 1) return i
      t -= dur
    }
    return 0
  }

  private danceAt(i: number, age: number) {
    let t = age
    let idx = 0
    for (const step of DANCE) {
      if (t <= step.dur || idx === DANCE.length - 1) {
        const u = clamp(t / step.dur, 0, 1)
        const cur = this.danceShape(idx, i, u)
        if (idx > 0 && t < 0.32) {
          const prev = this.danceShape(idx - 1, i, 1)
          const k = easeInOut(t / 0.32)
          return { x: lerp(prev.x, cur.x, k), y: lerp(prev.y, cur.y, k) }
        }
        return cur
      }
      t -= step.dur
      idx += 1
    }
    return { x: W / 2, y: 40 }
  }

  private danceShape(step: number, i: number, u: number) {
    const n = DANCERS
    const flip = this.danceFlip
    const shift = this.danceShift
    const slot = (i - (n - 1) / 2)
    if (step === 0) {
      const ang = u * Math.PI * 3.2 * flip + (i / n) * Math.PI * 2
      const rad = 8 + Math.sin(u * Math.PI) * 34
      const leave = u > 0.82 ? (u - 0.82) * 70 : 0
      return {
        x: clamp(W / 2 + shift + Math.cos(ang) * rad, 10, W - 10),
        y: 70 + Math.sin(ang) * rad * 0.48 - leave,
      }
    }
    if (step === 1) {
      const across = u < 0.5 ? u / 0.5 : 1 - (u - 0.5) / 0.5
      const travel = flip > 0 ? across : 1 - across
      const base = lerp(36, W - 36, travel)
      return {
        x: clamp(base + Math.sin(across * Math.PI * 2 + i * 0.7) * 16, 10, W - 10),
        y: 28 + (i / (n - 1)) * 62 + Math.sin(across * Math.PI * 2 + i) * 6,
      }
    }
    if (step === 2) {
      const group = i < n / 2 ? 0 : 1
      const j = i % (n / 2)
      const phase = group * Math.PI + j * 0.55
      const th = u * Math.PI * 2 * flip + phase
      const s = Math.sin(th)
      const c = Math.cos(th)
      const den = 1 + s * s
      return {
        x: clamp(W / 2 + shift * 0.3 + (42 * c) / den, 12, W - 12),
        y: 62 + (26 * s * c) / den,
      }
    }
    if (step === 3) {
      const half = n / 2
      const side = i < half ? -1 : 1
      const j = i % half
      const spread = j - (half - 1) / 2
      if (u < 0.16) return { x: W / 2 + slot * 8, y: 52 }
      if (u < 0.72) {
        const k = (u - 0.16) / 0.56
        const ang = k * Math.PI
        const reach = 30 + j * 9
        return {
          x: clamp(W / 2 + Math.sin(ang) * reach * side * flip, 10, W - 10),
          y: 40 + spread * 9 + (1 - Math.cos(ang)) * 20,
        }
      }
      const k = (u - 0.72) / 0.28
      return {
        x: lerp(W / 2 + 56 * side * flip, W / 2 + slot * 8, k),
        y: lerp(40 + spread * 9 + 18, 50, k),
      }
    }
    if (step === 4) {
      const ang = (i / n) * Math.PI * 2 + u * 0.8 * flip
      const breathe = 0.28 + 0.72 * Math.abs(Math.sin(u * Math.PI * 1.5))
      const rad = 8 + breathe * 30
      return {
        x: clamp(W / 2 + Math.cos(ang) * rad, 10, W - 10),
        y: 66 + Math.sin(ang) * rad * 0.58,
      }
    }
    if (step === 5) {
      const start = 0.08 + (i / n) * 0.62
      const local = (u - start) / 0.3
      const homeX = 16 + (i / (n - 1)) * (W - 32)
      const homeY = 32
      if (local <= 0) return { x: homeX, y: homeY }
      const side = (i % 2 === 0 ? 1 : -1) * flip
      const loops = 1 + (i % 3)
      if (local < 1) {
        const depth = 128 + (i % 4) * 12
        return {
          x: clamp(lerp(homeX, W / 2 + side * (16 + (i % 4) * 10), local) + Math.sin(local * Math.PI * loops) * 16 * side, 8, W - 8),
          y: lerp(homeY, depth, Math.sin(local * Math.PI * 0.92)),
        }
      }
      const k = Math.min(1, (local - 1) / 0.45)
      const endX = clamp(W / 2 + side * (16 + (i % 4) * 10), 8, W - 8)
      return { x: lerp(endX, homeX, k), y: lerp(118, -12, k) }
    }
    const formX = W / 2 + slot * 14
    const formY = 44 + Math.abs(slot) * 7
    const fromX = i % 2 === 0 ? -12 : W + 12
    const fromY = 24 + (i % 4) * 22
    if (u < 0.34) {
      const k = easeInOut(u / 0.34)
      return { x: lerp(fromX, formX, k), y: lerp(fromY, formY, k) }
    }
    if (u < 0.68) return { x: formX, y: formY }
    const k = (u - 0.68) / 0.32
    return {
      x: clamp(formX + slot * 10 * k, -8, W + 8),
      y: formY - k * 70,
    }
  }

  private scheduleDive() {
    if (this.wave !== "swarm") return false
    let diving = 0
    for (const e of this.enemies) if (e.alive && e.state === "dive") diving++
    if (diving >= this.diveCap()) return false
    const docked = this.enemies.filter((e) => e.alive && e.state === "docked" && e.fuse < 0)
    if (!docked.length) return false
    const bosses = docked.filter((e) => e.kind === "boss")
    const grunts = docked.filter((e) => e.kind !== "boss")
    const crowd = this.enemies.some((e) => e.alive && e.fuse < 0 && e.kind !== "boss" && e.kind !== "mega")
    const scripted = this.stage === 15 && this.twinPhase === "off"
    const wantBoss = bosses.length > 0 && (scripted || !crowd || Math.random() < 0.5)
    if (wantBoss) {
      const boss = bosses[Math.floor(Math.random() * bosses.length)]
      if (!boss) return false
      const held = this.enemies.some((e) => e.alive && e.holding) || !!this.rescue?.alive
      const capture = this.stage >= 8 && !this.player.dual && !held && !boss.holding && (scripted || Math.random() < 0.6)
      if (capture && scripted) this.twinPhase = "approach"
      this.launchDive(boss, capture, 0, 0)
      const escorts = this.stage <= 4 ? [] : [...grunts].sort(() => Math.random() - 0.5).slice(0, Math.min(this.stage <= 8 ? 1 : 2, this.diveCap() - diving - 1))
      escorts.forEach((e, i) => this.launchDive(e, false, 0.22 + i * 0.16, 0))
      return true
    }
    if (!grunts.length) return false
    const room = this.diveCap() - diving
    const settling = this.enemies.some((e) => e.alive && (e.state === "wait" || e.state === "enter"))
    if (this.stage >= 8 && !this.swept && !settling && room >= 3 && grunts.length >= 3) {
      const frontRow = Math.min(...grunts.map((g) => g.row))
      const front = grunts.filter((e) => e.row === frontRow).slice(0, 3)
      if (front.length >= 2) {
        this.swept = true
        front.forEach((e, i) => {
          this.launchDive(e, false, i * 0.08, 0)
          e.diveSide = i % 2 === 0 ? -1 : 1
        })
        return true
      }
    }
    if (this.stage >= 4 && room >= 2 && grunts.length >= 2) {
      const sorted = [...grunts].sort((a, b) => a.col - b.col || a.row - b.row)
      const left = sorted[0]
      const right = sorted[sorted.length - 1]
      if (left && right && left !== right) {
        const style = Math.random() < 0.5 ? 0 : 1
        this.launchDive(left, false, 0, style)
        this.launchDive(right, false, 0.12, style)
        left.diveSide = -1
        right.diveSide = 1
        return true
      }
    }
    const lone = grunts[Math.floor(Math.random() * grunts.length)]
    if (lone) this.launchDive(lone, false, 0, 1)
    return true
  }

  private maybeRelief() {
    const plain = this.enterStyle === "column" || this.enterStyle === "pincer" || this.enterStyle === "drop" || this.enterStyle === "rise"
    if (this.reliefSent || this.wave !== "swarm" || !plain || this.stage < 6) return
    const alive = this.enemies.filter((e) => e.alive && e.kind !== "mega")
    const diving = alive.filter((e) => e.state === "dive").length
    const holding = alive.filter((e) => e.state === "wait" || e.state === "enter" || e.state === "docked").length
    if (diving < 1 || holding > 2 || alive.length > 6) return
    this.reliefSent = true
    let id = 1
    for (const e of this.enemies) id = Math.max(id, e.id + 1)
    for (let i = 0; i < 4; i++) {
      const col = i < 2 ? 0 : 3
      const row = 2 + (i % 2)
      this.enemies.push(
        this.makeEnemy({
          id: id + i,
          kind: "bee",
          tint: "gold",
          col,
          row,
          state: "wait",
          x: col < 2 ? -16 : W + 16,
          y: -16,
          enterDelay: i * 0.16,
          diveSide: col < 2 ? -1 : 1,
        }),
      )
    }
  }

  private launchDive(e: Enemy, capture: boolean, delay: number, style: number) {
    const s = this.slot(e)
    e.state = "dive"
    e.diveDelay = delay
    e.capture = capture
    e.pattern = style
    e.t = 0
    e.shotA = false
    e.shotB = false
    e.diveSide = e.x < this.player.x ? 1 : -1
    const shrink = Math.min(0.55, Math.max(0, this.stage - 1) * 0.05)
    const calm = this.calm()
    if (e.kind === "bee") e.diveDur = Math.max(1.7, 2.7 - shrink) * calm
    else if (e.kind === "butterfly") e.diveDur = Math.max(2.5, 3.5 - shrink * 0.5) * calm
    else if (e.kind === "pod") e.diveDur = Math.max(2, 2.9 - shrink) * calm
    else e.diveDur = Math.max(2.4, 3.6 - shrink) * calm
    e.originX = s.x
    e.originY = s.y
    e.aimX = clamp(this.player.x, 18, W - 18)
    e.x = s.x
    e.y = s.y
  }

  private calm() {
    if (this.stage <= 3) return 1.55
    if (this.stage <= 6) return 1.3
    if (this.stage <= 10) return 1.14
    return 1.06
  }

  private diveCap() {
    if (this.stage <= 3) return 1
    if (this.stage <= 7) return 2
    return 3
  }

  private diveInterval() {
    if (this.stage <= 2) return 2.5
    if (this.stage <= 4) return 2.3
    if (this.stage <= 8) return 2.8
    return Math.max(1.7, 2.7 - (this.stage - 5) * 0.05)
  }

  private chainBonus() {
    this.combo = Math.min(9, this.combo + 1)
    this.comboT = 2.2
    const extra = [0, 0, 50, 100, 200, 350, 500, 800, 800, 1000][this.combo] ?? 0
    if (this.combo >= 3) this.sfx.combo(this.combo)
    return extra
  }

  private breakChain() {
    this.combo = 0
    this.comboT = 0
  }

  private spawnEscorts() {
    let id = 1
    for (const e of this.enemies) id = Math.max(id, e.id + 1)
    for (let i = 0; i < 2; i++) {
      const fromLeft = i === 0
      this.enemies.push(
        this.makeEnemy({
          id: id + i,
          kind: "bee",
          tint: "gold",
          col: fromLeft ? 0 : 4,
          row: 4,
          state: "dive",
          x: fromLeft ? 22 : W - 22,
          y: 18,
          onePass: true,
          pattern: 1,
          diveSide: fromLeft ? 1 : -1,
          diveDur: 2.3,
          originX: fromLeft ? 22 : W - 22,
          originY: 18,
          aimX: clamp(this.player.x, 20, W - 20),
        }),
      )
    }
  }

  private enterGameOver() {
    this.mode = "gameover"
    this.bannerT = 0.45
    this.pickStage = this.stage
    if (this.score > this.high) this.high = this.score
    this.nameOn = this.qualifies()
    this.name = [0, 0, 0]
    this.nameAt = 0
    this.prevLeft = true
    this.prevRight = true
    this.prevFire = true
    this.persist()
    this.sfx.gameOver()
  }

  private qualifies() {
    if (this.score <= 0) return false
    if (this.board.length < 8) return true
    return this.score > (this.board[7]?.score ?? 0)
  }

  private cycleName(dir: number) {
    const slot = this.nameAt
    const cur = this.name[slot] ?? 0
    this.name[slot] = (cur + (dir < 0 ? 25 : 1)) % 26
    this.emit()
  }

  private tickName() {
    const left = this.down("KeyA") || this.down("ArrowLeft") || this.touchL || this.padX < -0.45
    const right = this.down("KeyD") || this.down("ArrowRight") || this.touchR || this.padX > 0.45
    const fire = this.down("Space") || this.down("Enter") || this.down("KeyZ") || this.touchF || this.padFire
    const slot = this.nameAt
    if (left && !this.prevLeft) this.name[slot] = ((this.name[slot] ?? 0) + 25) % 26
    if (right && !this.prevRight) this.name[slot] = ((this.name[slot] ?? 0) + 1) % 26
    if (fire && !this.prevFire) {
      this.sfx.shoot()
      this.nameAt += 1
      if (this.nameAt >= 3) this.commitName()
    }
    this.prevLeft = left
    this.prevRight = right
    this.prevFire = fire
  }

  private commitName() {
    const name = this.name.map((n) => String.fromCharCode(65 + n)).join("")
    this.board.push({ name, score: this.score })
    this.board.sort((a, b) => b.score - a.score)
    this.board = this.board.slice(0, 8)
    this.high = Math.max(this.high, this.board[0]?.score ?? 0)
    this.nameOn = false
    this.persist()
    this.sfx.fanfare()
  }

  private addScore(n: number) {
    this.score += n
    if (this.score > this.high) this.high = this.score
    while (this.score >= this.nextLife && this.lives < 9) {
      this.lives += 1
      this.nextLife += 20000
      this.sfx.extra()
      this.popup(this.player.x, this.player.y - 18, "1UP")
    }
  }

  private popup(x: number, y: number, text: string, color = "#ffb000") {
    const p = this.popups.find((item) => !item.alive)
    if (!p) return
    p.alive = true
    p.x = x
    p.y = y
    p.text = text
    p.color = color
    p.life = 0.7
  }

  private mote(x: number, y: number, color: string) {
    const p = this.allocParticle()
    if (!p) return
    p.alive = true
    p.kind = "spark"
    p.x = x
    p.y = y
    p.px = x
    p.py = y
    p.vx = (Math.random() - 0.5) * 10
    p.vy = -8
    p.life = 0.2
    p.max = 0.2
    p.color = color
    p.burst = color
    p.big = false
    p.morph = false
    p.form = 0
    p.tx = 0
    p.ty = 0
  }

  private burst(x: number, y: number, color: string, n: number) {
    for (let i = 0; i < n; i++) {
      const p = this.allocParticle()
      if (!p) return
      const a = (Math.PI * 2 * i) / n + Math.random() * 0.35
      const sp = 16 + Math.random() * 48
      p.alive = true
      p.kind = "ember"
      p.x = x
      p.y = y
      p.px = x
      p.py = y
      p.vx = Math.cos(a) * sp
      p.vy = Math.sin(a) * sp
      p.life = 0.25 + Math.random() * 0.28
      p.max = p.life
      p.color = color
      p.burst = color
      p.big = false
      p.morph = false
      p.form = 0
    }
  }

  private firework(x: number, y: number, color: string, big: boolean) {
    if (this.reduced || y < 18) {
      this.bloom(x, y, color, big)
      return
    }
    const room = Math.max(8, y - 10)
    const rise = Math.min(big ? 34 : 22, room)
    this.armShell(x, y, (Math.random() - 0.5) * 14, -78, rise / 78, color, big, 0, false)
    if (big) this.armShell(x, y, (Math.random() - 0.5) * 22, -58, Math.min(0.42, rise / 58 + 0.08), "#f4f4f4", false, 0, false)
  }

  private armShell(
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    color: string,
    big: boolean,
    form = 0,
    morph = false,
  ) {
    const p = this.allocParticle()
    if (!p) {
      if (morph) this.becomePrize(x, Math.max(36, y - 48))
      else this.bloom(x, y, color, big, form)
      return
    }
    p.alive = true
    p.kind = "shell"
    p.x = x
    p.y = y
    p.px = x
    p.py = y
    p.vx = vx
    p.vy = vy
    p.life = life
    p.max = life
    p.color = "#f4f4f4"
    p.burst = color
    p.big = big
    p.morph = morph
    p.form = form
    p.tx = 0
    p.ty = 0
  }

  private bloom(x: number, y: number, color: string, big: boolean, form = 0) {
    this.sfx.crackle()
    this.fillBurst(x, y, color, big, form)
    if (big && form !== 4) this.fillBurst(x, y, "#f4f4f4", false, form === 2 ? 2 : 1)
  }

  private fillBurst(x: number, y: number, color: string, big: boolean, form: number) {
    const n = form === 4 ? 8 : form === 2 ? 16 : big ? 22 : 12
    for (let i = 0; i < n; i++) {
      const p = this.allocParticle()
      if (!p) return
      let a = (Math.PI * 2 * i) / n
      let sp = (big ? 34 : 22) + (i % 3) * 8
      let bias = big ? -12 : -6
      let life = 0.48 + (i % 4) * 0.06
      if (form === 1) {
        sp = big ? 40 : 28
        bias = 0
        life = 0.5
      } else if (form === 2) {
        a = -Math.PI / 2 + (i / Math.max(1, n - 1) - 0.5) * 1.35
        sp = 22 + (i % 4) * 7
        bias = -6
        life = 0.82
      } else if (form === 3) {
        a = -Math.PI / 2 + (i / Math.max(1, n - 1) - 0.5) * 2.15
        sp = 30 + (i % 3) * 12
        bias = -4
        life = 0.62
      } else if (form === 0 && big && i % 2 === 0) {
        sp *= 0.55
      } else if (form === 4) {
        sp = 18 + (i % 3) * 6
        life = 0.22
        bias = -4
      }
      p.alive = true
      p.kind = "spark"
      p.x = x
      p.y = y
      p.px = x
      p.py = y
      p.vx = Math.cos(a) * sp
      p.vy = Math.sin(a) * sp + bias
      p.life = life
      p.max = life
      p.color = i % 3 === 0 ? "#f4f4f4" : color
      p.burst = color
      p.big = big
      p.morph = false
      p.form = form
      p.tx = 0
      p.ty = 0
    }
  }

  private becomePrize(x: number, y: number) {
    if (this.prize) return
    const word = PRIZE_WORDS[Math.floor(this.stage / 3) % PRIZE_WORDS.length] ?? "GREAT"
    const kind = this.bossPattern % 2 === 0 ? "ship" : "word"
    const cx = clamp(x, 36, W - 36)
    const cy = clamp(y, 40, 72)
    this.prize = { x: cx, y: cy, kind, word, at: this.finaleT }
    const pts = kind === "ship" ? this.shipPoints(cx, cy) : textPixels(word, cx, cy - 6, 2).map((pt, i) => ({
      ...pt,
      color: i % 4 === 0 ? "#f4f4f4" : "#ffb000",
    }))
    pts.forEach((pt, i) => {
      const p = this.allocParticle()
      if (!p) return
      const a = (Math.PI * 2 * i) / Math.max(1, pts.length)
      const sp = 28 + (i % 5) * 8
      p.alive = true
      p.kind = "mote"
      p.x = cx
      p.y = cy
      p.px = cx
      p.py = cy
      p.vx = Math.cos(a) * sp
      p.vy = Math.sin(a) * sp
      p.life = 2.5
      p.max = 2.5
      p.color = pt.color
      p.burst = pt.color
      p.big = true
      p.morph = false
      p.form = 0
      p.tx = pt.x
      p.ty = pt.y
    })
    this.sfx.powerup()
  }

  private shipPoints(cx: number, cy: number) {
    const rows = PLAYER
    const h = rows.length
    const w = rows[0]?.length ?? 0
    const colors: Record<string, string> = {
      R: "#ff4040",
      W: "#f4f4f4",
      C: "#3ee0ff",
      Y: "#f8c820",
      A: "#ffb000",
    }
    const pts: { x: number; y: number; color: string }[] = []
    for (let r = 0; r < h; r++) {
      const row = rows[r] ?? ""
      for (let c = 0; c < row.length; c++) {
        const ch = row[c] ?? "."
        if (ch === ".") continue
        pts.push({
          x: Math.round(cx + (c - (w - 1) / 2) * 2),
          y: Math.round(cy + (r - (h - 1) / 2) * 2),
          color: colors[ch] ?? "#f4f4f4",
        })
      }
    }
    return pts
  }

  private bump(amount: number) {
    if (this.reduced) return
    this.trauma = Math.min(1, this.trauma + amount)
  }

  private updateParticles(dt: number) {
    for (const p of this.particles) {
      if (!p.alive) continue
      if (p.kind === "mote") {
        const dx = p.tx - p.x
        const dy = p.ty - p.y
        const dist = Math.hypot(dx, dy)
        if (dist < 0.75) {
          p.x = p.tx
          p.y = p.ty
          p.vx = 0
          p.vy = 0
        } else {
          const nudge = dist < 12 ? 14 : 9
          p.vx = p.vx * 0.84 + (dx / dist) * nudge
          p.vy = p.vy * 0.84 + (dy / dist) * nudge
          p.x += p.vx * dt
          p.y += p.vy * dt
        }
        p.life -= dt
        if (p.life <= 0) p.alive = false
        continue
      }
      p.px = p.x
      p.py = p.y
      p.x += p.vx * dt
      p.y += p.vy * dt
      if (p.kind === "spark") p.vy += (p.form === 2 ? 96 : p.form === 1 ? 18 : 52) * dt
      else if (p.kind === "ember") p.vy += 18 * dt
      p.life -= dt
      if (p.life > 0) continue
      const shell = p.kind === "shell"
      const x = p.x
      const y = p.y
      const color = p.burst
      const big = p.big
      const form = p.form
      const morph = p.morph
      p.alive = false
      if (!shell) continue
      if (morph) {
        this.bloom(x, y, color, false, 4)
        this.becomePrize(x, y)
      } else {
        this.bloom(x, y, color, big, form)
      }
    }
  }

  private updatePopups(dt: number) {
    for (const p of this.popups) {
      if (!p.alive) continue
      p.y -= 14 * dt
      p.life -= dt
      if (p.life <= 0) p.alive = false
    }
  }

  private updateStars(dt: number) {
    const push = this.mode === "warp" || this.mode === "victory" ? this.starPush : 1
    for (const s of this.stars) {
      s.y += s.v * push * dt
      if (s.y >= H) {
        s.y = 0
        s.x = Math.random() * W
      }
    }
  }

  private seedStars() {
    this.stars = Array.from({ length: 40 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      v: 6 + Math.random() * 20,
      c: "#f4f4f4",
      a: 0.28 + Math.random() * 0.55,
    }))
    this.syncSky()
  }

  private syncSky() {
    const info = sectorFor(this.skyStage)
    if (info.env !== this.envId) {
      this.envId = info.env
      this.decor = seedDecor(info.env)
      this.heat = 0
      this.sunClock = 0
      this.coolant = null
      if (info.env === "sun") this.solarWarn = 2.2
    }
    const colors = starColors(info.env)
    this.stars.forEach((s, i) => {
      s.c = colors[i % colors.length] ?? "#f4f4f4"
    })
  }

  private updateDecor(dt: number) {
    if (!this.envId || this.envId === "stars") return
    const push = this.mode === "warp" || this.mode === "victory" ? this.starPush : 1
    stepDecor(this.decor, dt, push)
  }

  private blankBullet(): Bullet {
    return { x: 0, y: 0, vx: 0, vy: 0, friendly: false, alive: false, pierce: false, style: "pulse", hits: [], hunt: 0, arc: 0, wide: 0 }
  }

  private blankParticle(): Particle {
    return {
      x: 0,
      y: 0,
      px: 0,
      py: 0,
      vx: 0,
      vy: 0,
      life: 0,
      max: 1,
      color: "#fff",
      alive: false,
      kind: "ember",
      burst: "#fff",
      big: false,
      morph: false,
      form: 0,
      tx: 0,
      ty: 0,
    }
  }

  private allocBullet() {
    return this.bullets.find((b) => !b.alive) ?? null
  }

  private allocParticle() {
    return this.particles.find((p) => !p.alive) ?? null
  }

  private diveLevels() {
    const levels: number[] = []
    const py = this.player.y
    for (const e of this.enemies) {
      if (!e.alive || e.kind === "mega" || e.state !== "dive" || e.diveDelay > 0) continue
      const inbound = e.y <= py + 8
      const near = inbound
        ? clamp((e.y - 16) / Math.max(48, py - 16), 0, 1)
        : clamp(1 - (e.y - py) / 72, 0, 0.3)
      levels.push(near)
    }
    levels.sort((a, b) => b - a)
    return levels
  }

  private draw() {
    try {
      this.sfx.syncDives(this.mode === "playing" ? this.diveLevels() : [])
    } catch {
      /* a dive voice must never stop the frame */
    }
    const ctx = this.ctx
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.globalAlpha = 1
    ctx.globalCompositeOperation = "source-over"
    ctx.filter = "none"
    ctx.imageSmoothingEnabled = false
    ctx.fillStyle = this.envId && this.mode !== "title" ? skyColor(this.envId) : "#000000"
    ctx.fillRect(0, 0, W, H)
    const mag = this.trauma * this.trauma * 2.4
    const ox = Math.round(Math.sin(this.time * 91.7) * Math.sin(this.time * 37.2) * mag)
    const oy = Math.round(Math.cos(this.time * 83.1) * Math.sin(this.time * 41.9) * mag)
    ctx.save()
    try {
      ctx.translate(ox, oy)
      const plated = this.mode !== "title" && this.mode !== "victory" && this.drawWorldPlate(ctx)
      const skipOval = this.descent || this.landing
      if (this.mode === "warp" && !skipOval) this.drawBend(ctx)
      if (this.mode === "warp" && this.landing) this.drawLanding(ctx)
      if (!plated || (this.mode === "warp" && !skipOval) || this.mode === "victory") this.drawStars(ctx)
      if (this.mode !== "title" && this.envId === "stars" && !plated) paintDecor(ctx, this.decor, this.envId, this.time)
      if (this.mode === "title") this.drawTitleWorld(ctx)
      else if (this.mode === "victory") this.drawEnding(ctx)
      else this.drawPlayWorld(ctx)
      if (this.mode === "warp" && this.descent) this.drawSwallowFront(ctx)
      if (this.mode === "warp" && !this.descent && !this.landing) this.drawTunnel(ctx)
    } finally {
      ctx.restore()
    }
    if (this.mode === "warp" && this.descent) this.drawSwallowFade(ctx)
    if (this.mode === "paused" || this.mode === "gameover") {
      ctx.fillStyle = this.mode === "gameover" ? "rgba(0,0,0,0.72)" : "rgba(0,0,0,0.5)"
      ctx.fillRect(0, 0, W, H)
    }
    if (this.mode === "title") this.drawTitleHud(ctx)
    else if (this.mode !== "gameover" && this.mode !== "victory") this.drawHud(ctx)
    this.drawBanner(ctx)
  }

  /* Picks the music for the current mode once per frame. Kept out of draw()
     so drawing has no side effects. */
  private syncMusic() {
    try {
      this.sfx.setBed(this.musicBed())
      this.sfx.updateMusic()
      if (this.mode === "title") this.sfx.playTitle()
      else this.sfx.stopTitle()
    } catch {
      /* music must not stop the frame */
    }
  }

  private muteWarLane(g: CanvasRenderingContext2D) {
    const img = g.getImageData(0, 0, W, H)
    const d = img.data
    for (let y = 20; y < H - 18; y++) {
      for (let x = 34; x < W - 34; x++) {
        const i = (y * W + x) * 4
        const r = d[i] ?? 0
        const gc = d[i + 1] ?? 0
        const b = d[i + 2] ?? 0
        const lum = 0.3 * r + 0.59 * gc + 0.11 * b
        if (lum < 150) continue
        const k = Math.min(0.62, (lum - 150) / 140)
        d[i] = Math.round(r * (1 - k) + 92 * k)
        d[i + 1] = Math.round(gc * (1 - k) + 40 * k)
        d[i + 2] = Math.round(b * (1 - k) + 18 * k)
      }
    }
    g.putImageData(img, 0, 0)
  }

  private loadLeviathan() {
    const img = new Image()
    img.decoding = "async"
    img.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = img.width
      canvas.height = img.height
      const g = canvas.getContext("2d")
      if (!g) return
      g.imageSmoothingEnabled = false
      g.drawImage(img, 0, 0)
      this.leviathan = canvas
      this.leviPixels = g.getImageData(0, 0, canvas.width, canvas.height)
      const w = canvas.width
      const h = canvas.height
      const body = document.createElement("canvas")
      const jaw = document.createElement("canvas")
      body.width = w
      body.height = h
      jaw.width = w
      jaw.height = h
      const bg = body.getContext("2d")
      const jg = jaw.getContext("2d")
      if (!bg || !jg) return
      bg.imageSmoothingEnabled = false
      jg.imageSmoothingEnabled = false
      bg.drawImage(canvas, 0, 0)
      const src = bg.getImageData(0, 0, w, h)
      const jawData = jg.createImageData(w, h)
      const d = src.data
      const jd = jawData.data
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4
          if (y >= 34 && x >= 112 && (d[i + 3] ?? 0) > 20) {
            jd[i] = d[i] ?? 0
            jd[i + 1] = d[i + 1] ?? 0
            jd[i + 2] = d[i + 2] ?? 0
            jd[i + 3] = d[i + 3] ?? 0
            d[i + 3] = 0
          }
        }
      }
      bg.putImageData(src, 0, 0)
      jg.putImageData(jawData, 0, 0)
      this.leviBody = body
      this.leviJaw = jaw
    }
    img.src = "/leviathan.png?v=3"
  }

  private loadTitan() {
    const img = new Image()
    img.decoding = "async"
    img.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = img.width
      canvas.height = img.height
      const g = canvas.getContext("2d")
      if (!g) return
      g.imageSmoothingEnabled = false
      g.drawImage(img, 0, 0)
      this.sealSprite(g, canvas.width, canvas.height)
      this.titan = canvas
      const flash = document.createElement("canvas")
      flash.width = canvas.width
      flash.height = canvas.height
      const fg = flash.getContext("2d")
      if (!fg) return
      fg.drawImage(canvas, 0, 0)
      fg.globalCompositeOperation = "source-atop"
      fg.fillStyle = "rgba(255,246,210,0.42)"
      fg.fillRect(0, 0, flash.width, flash.height)
      this.titanFlash = flash
    }
    img.src = "/titan.png?v=1"
  }

  private sealSprite(g: CanvasRenderingContext2D, w: number, h: number) {
    const img = g.getImageData(0, 0, w, h)
    const d = img.data
    const solid = (x: number, y: number) => d[(y * w + x) * 4 + 3]! > 16
    const fill = (x: number, y: number) => {
      const i = (y * w + x) * 4
      d[i] = 20
      d[i + 1] = 12
      d[i + 2] = 12
      d[i + 3] = 255
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < h; y++) {
        let last = -1
        for (let x = 0; x <= w; x++) {
          if (x < w && solid(x, y)) {
            if (last >= 0 && x - last - 1 > 0 && x - last - 1 <= 5) {
              for (let k = last + 1; k < x; k++) fill(k, y)
            }
            last = x
          }
        }
      }
      for (let x = 0; x < w; x++) {
        let last = -1
        for (let y = 0; y <= h; y++) {
          if (y < h && solid(x, y)) {
            if (last >= 0 && y - last - 1 > 0 && y - last - 1 <= 5) {
              for (let k = last + 1; k < y; k++) fill(x, k)
            }
            last = y
          }
        }
      }
    }
    g.putImageData(img, 0, 0)
  }

  private loadQueen() {
    const img = new Image()
    img.decoding = "async"
    img.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = img.width
      canvas.height = img.height
      const g = canvas.getContext("2d")
      if (!g) return
      g.imageSmoothingEnabled = false
      g.drawImage(img, 0, 0)
      this.queen = canvas
      const flash = document.createElement("canvas")
      flash.width = canvas.width
      flash.height = canvas.height
      const fg = flash.getContext("2d")
      if (!fg) return
      fg.drawImage(canvas, 0, 0)
      fg.globalCompositeOperation = "source-atop"
      fg.fillStyle = "rgba(200,255,242,0.45)"
      fg.fillRect(0, 0, flash.width, flash.height)
      this.queenFlash = flash
    }
    img.src = "/queen.png?v=1"
  }

  private loadClone() {
    const img = new Image()
    img.decoding = "async"
    img.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = img.width
      canvas.height = img.height
      const g = canvas.getContext("2d")
      if (!g) return
      g.imageSmoothingEnabled = false
      g.drawImage(img, 0, 0)
      this.clone = canvas
      const flash = document.createElement("canvas")
      flash.width = canvas.width
      flash.height = canvas.height
      const fg = flash.getContext("2d")
      if (!fg) return
      fg.drawImage(canvas, 0, 0)
      fg.globalCompositeOperation = "source-atop"
      fg.fillStyle = "rgba(255,246,210,0.5)"
      fg.fillRect(0, 0, flash.width, flash.height)
      this.cloneFlash = flash
    }
    img.src = "/clone.png?v=1"
  }

  private loadVoid() {
    const img = new Image()
    img.decoding = "async"
    img.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = img.width
      canvas.height = img.height
      const g = canvas.getContext("2d")
      if (!g) return
      g.imageSmoothingEnabled = false
      g.drawImage(img, 0, 0)
      this.voidCore = canvas
      const flash = document.createElement("canvas")
      flash.width = canvas.width
      flash.height = canvas.height
      const fg = flash.getContext("2d")
      if (!fg) return
      fg.drawImage(canvas, 0, 0)
      fg.globalCompositeOperation = "source-atop"
      fg.fillStyle = "rgba(220,210,255,0.55)"
      fg.fillRect(0, 0, flash.width, flash.height)
      this.voidFlash = flash
    }
    img.src = "/void.png?v=2"
  }

  private loadPhoenix() {
    const take = (src: string, into: (canvas: HTMLCanvasElement) => void) => {
      const img = new Image()
      img.decoding = "async"
      img.onload = () => {
        const canvas = document.createElement("canvas")
        canvas.width = img.width
        canvas.height = img.height
        const g = canvas.getContext("2d")
        if (!g) return
        g.imageSmoothingEnabled = false
        g.drawImage(img, 0, 0)
        into(canvas)
      }
      img.src = src
    }
    take("/phoenix.png?v=1", (canvas) => {
      this.phoenix = canvas
      const flash = document.createElement("canvas")
      flash.width = canvas.width
      flash.height = canvas.height
      const g = flash.getContext("2d")
      if (!g) return
      g.drawImage(canvas, 0, 0)
      g.globalCompositeOperation = "source-atop"
      g.fillStyle = "rgba(255,246,210,0.45)"
      g.fillRect(0, 0, flash.width, flash.height)
      this.phoenixFlash = flash
    })
    take("/phoenix-up.png?v=3", (canvas) => {
      this.phoenixUp = canvas
    })
    take("/phoenix-open.png?v=1", (canvas) => {
      this.phoenixOpen = canvas
    })
  }

  private drawPhoenix(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    pose: { open: boolean; hurt: boolean; act: string; k: number; defeat: boolean },
  ) {
    const base = this.phoenix
    if (!base) return
    const phase = (this.phoenixClock % 2.6) / 2.6
    const up = this.phoenixUp ?? base
    let spr = base
    const charging = (pose.act === "flare" && pose.k < 0.4) || (pose.act === "nova" && pose.k < 0.4) || (pose.act === "barrage" && pose.k < 0.34)
    const calm = this.mode === "down" || this.mode === "ready" || this.mode === "paused"
    const solar = pose.act === "solar" && !pose.defeat && !calm
    const ring = pose.act === "ring" && !pose.defeat && !calm
    const swoop = pose.act === "swoop" && !pose.defeat && !calm
    if (swoop) {
      try {
        this.drawPhoenixStoop(ctx, x, y, pose.k, pose.hurt)
      } catch {
        ctx.drawImage(base, Math.round(x), Math.round(y))
      }
      return
    }
    if (pose.defeat || calm) spr = base
    else if (solar && pose.k < 0.34) spr = base
    else if (solar) spr = up
    else if (ring && pose.k < 0.88) spr = base
    else if (charging || pose.act === "flare" || pose.act === "nova" || (phase >= 0.4 && phase < 0.68)) spr = up
    else if (pose.act === "barrage") spr = base
    const sheet = this.trimPhoenixSkirt(spr)
    const rx = Math.round(x)
    const ry = Math.round(y)
    ctx.save()
    ctx.imageSmoothingEnabled = false
    if (pose.hurt) ctx.filter = "brightness(1.7)"
    ctx.drawImage(sheet.canvas, rx, ry)
    ctx.filter = "none"
    this.flickerFeatherTips(ctx, rx, ry, sheet.tips, spr === up)
    if (solar && pose.k < 0.48) this.drawSolarCharge(ctx, rx, ry, pose.k, sheet.tips)
    if (ring && pose.k < 0.3) this.drawSolarCore(ctx, rx, ry, pose.k)
    const open = pose.open || pose.defeat
    const pulse = 0.45 + 0.55 * Math.sin(this.phoenixClock * 5)
    const heart = open ? 1 : pulse
    ctx.globalAlpha = 0.35 + heart * 0.45
    ctx.fillStyle = heart > 0.75 ? "#fff6d2" : "#ffc040"
    const hx = Math.round(x + 58)
    const hy = Math.round(y + 52)
    ctx.fillRect(hx, hy, 4, 3)
    ctx.fillStyle = "#ff9a1e"
    ctx.fillRect(hx - 1, hy + 1, 6, 2)
    ctx.globalAlpha = 1
    if (pose.hurt) {
      ctx.fillStyle = "#fff6d2"
      ctx.fillRect(hx - 4, hy - 2, 2, 1)
      ctx.fillRect(hx + 6, hy + 1, 1, 2)
      ctx.fillStyle = "#ff6a18"
      ctx.fillRect(hx - 6, hy + 3, 1, 1)
    }
    const sparks = pose.hurt ? 5 : charging ? 4 : 3
    const beat = Math.floor(this.phoenixClock * 9)
    for (let i = 0; i < sparks; i++) {
      if ((beat + i) % 3 === 0) continue
      const side = i % 2 === 0 ? -1 : 1
      const along = 30 + ((i * 13) % 16)
      const ex = Math.round(x + 60 + side * along)
      const ey = Math.round(y + 44 - ((beat + i) % 4))
      ctx.fillStyle = i % 3 === 0 ? "#fffef2" : i % 3 === 1 ? "#ffd24a" : "#ff9a1e"
      ctx.fillRect(ex, ey, 1, 1)
    }
    if (spr === up && beat % 2 === 0) {
      ctx.fillStyle = "#fffef2"
      ctx.fillRect(Math.round(x + 18), Math.round(y + 36), 1, 1)
      ctx.fillRect(Math.round(x + 102), Math.round(y + 36), 1, 1)
      ctx.fillStyle = "#ffd24a"
      ctx.fillRect(Math.round(x + 16), Math.round(y + 34), 1, 1)
      ctx.fillRect(Math.round(x + 104), Math.round(y + 34), 1, 1)
    }
    ctx.restore()
  }

  private loadPlates() {
    const files: [string, string][] = [
      ["planets", "/plates/planets.png?v=7"],
      ["rocks", "/plates/rocks.png?v=6"],
      ["war", "/plates/war.png"],
      ["grave", "/plates/grave.png"],
      ["frost", "/plates/frost.png?v=7"],
      ["sun", "/plates/sun.png?v=7"],
      ["magma", "/plates/magma.png?v=6"],
    ]
    for (const [env, src] of files) {
      if (env === "rocks") {
        const baked = bakeWorldPlate("rocks")
        if (baked) this.plates.set("rocks", baked)
        continue
      }
      const img = new Image()
      img.decoding = "async"
      img.onload = () => {
        try {
          const plate = document.createElement("canvas")
          plate.width = W
          plate.height = H
          const g = plate.getContext("2d", { willReadFrequently: env === "war" })
          if (!g) return
          g.imageSmoothingEnabled = false
          g.drawImage(img, 0, 0, W, H)
          if (env === "war") {
            try {
              this.muteWarLane(g)
            } catch {
              /* a dark lane must not drop the stage plate */
            }
          }
          this.plates.set(env, plate)
        } catch {
          if (env === "war") this.keepWarPlate()
        }
      }
      img.onerror = () => {
        if (env === "war") this.keepWarPlate()
      }
      img.src = src
    }
  }

  private keepWarPlate() {
    if (this.plates.has("war")) return
    const baked = bakeWorldPlate("war")
    if (baked) this.plates.set("war", baked)
  }

  private drawWorldPlate(ctx: CanvasRenderingContext2D) {
    if (!this.envId) return false
    if (this.envId === "rocks") {
      if (this.mode === "warp" && this.descent && this.warpT >= 3.7) {
        ctx.fillStyle = "#000000"
        ctx.fillRect(0, 0, W, H)
        return true
      }
      const rush = this.mode === "warp" && this.descent ? 1 + Math.min(2.4, this.warpT * 0.85) : 1
      paintHoleLife(ctx, this.time, rush)
      return true
    }
    if (this.envId === "war" && !this.plates.get("war")) this.keepWarPlate()
    const plate = this.plates.get(this.envId)
    if (!plate) return false
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(plate, 0, 0)
    if (this.mode !== "warp") {
      const fresh = this.envId === "war" || this.envId === "grave"
      if (fresh || !this.reduced) this.drawPlateLife(ctx, 0, H)
    }
    ctx.globalAlpha = 1
    ctx.imageSmoothingEnabled = false
    return true
  }

  private drawBend(ctx: CanvasRenderingContext2D) {
    if (this.reduced || this.warpT < 2.75 || this.pendingStage == null) return
    const next = this.plates.get(sectorFor(this.pendingStage).env)
    if (!next) return
    const k = Math.min(1, (this.warpT - 2.75) / 1.5)
    const ease = k * k * (3 - 2 * k)
    const open = Math.round(ease * 96)
    ctx.imageSmoothingEnabled = false
    for (let y = 0; y < H; y += 2) {
      const bell = Math.sin((y / H) * Math.PI)
      const half = Math.max(0, Math.round(open * (0.28 + bell * 0.85)))
      if (half < 1) continue
      const x = Math.max(0, (W / 2 - half) | 0)
      const w = Math.min(W - x, half * 2)
      ctx.drawImage(next, x, y, w, 2, x, y, w, 2)
      if (k < 0.92) {
        ctx.fillStyle = y % 4 === 0 ? "#f4f4f4" : "#3ee0ff"
        ctx.fillRect(x, y, 1, 2)
        ctx.fillRect(x + w - 1, y, 1, 2)
      }
    }
    ctx.imageSmoothingEnabled = false
  }

  private inkOf(spr: HTMLCanvasElement) {
    const hit = this.shades.get(spr)
    if (hit) return hit
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, spr.width)
    canvas.height = Math.max(1, spr.height)
    const g = canvas.getContext("2d")
    if (!g) return spr
    g.imageSmoothingEnabled = false
    g.filter = "brightness(0)"
    g.drawImage(spr, 0, 0)
    this.shades.set(spr, canvas)
    return canvas
  }

  private stamp(ctx: CanvasRenderingContext2D, spr: HTMLCanvasElement, x: number, y: number, w: number, h: number) {
    const ink = this.inkOf(spr)
    ctx.save()
    ctx.globalCompositeOperation = "source-over"
    ctx.globalAlpha = 1
    ctx.drawImage(ink, x - 1, y - 1, w, h)
    ctx.drawImage(ink, x + 1, y - 1, w, h)
    ctx.drawImage(ink, x - 1, y + 1, w, h)
    ctx.drawImage(ink, x + 1, y + 1, w, h)
    ctx.drawImage(ink, x - 1, y, w, h)
    ctx.drawImage(ink, x + 1, y, w, h)
    ctx.drawImage(ink, x, y - 1, w, h)
    ctx.drawImage(ink, x, y + 1, w, h)
    ctx.drawImage(spr, x, y, w, h)
    ctx.restore()
  }

  private shot(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string) {
    ctx.fillStyle = "#120814"
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2)
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }

  private drawPlateLife(ctx: CanvasRenderingContext2D, dy: number, dh: number) {
    if (this.envId === "sun") this.drawSolarLife(ctx, dy, dh)
    else if (this.envId === "rocks") paintHoleLife(ctx, this.time)
    else if (this.envId === "frost") this.drawFrostLife(ctx, dy, dh)
    else if (this.envId === "grave") paintSurfaceLife(ctx, this.time, this.stage === 20 && this.wave === "boss")
    else if (this.envId === "planets") this.drawPlanetLife(ctx, dy, dh)
    else if (this.envId === "war") paintEntryLife(ctx, this.stage, this.time)
    else if (this.envId === "magma") paintMagmaLife(ctx, this.time)
  }

  private drawSolarLife(ctx: CanvasRenderingContext2D, dy: number, dh: number) {
    const plate = this.plates.get("sun")
    if (plate) {
      const limb = Math.round(plate.width * 0.46)
      ctx.globalAlpha = 0.35
      for (let y = 0; y < dh; y += 3) {
        const wob = Math.sin(this.time * 2.2 + y * 0.5)
        if (Math.abs(wob) < 0.72) continue
        ctx.drawImage(plate, 0, y, limb, 1, wob > 0 ? 1 : -1, dy + y, limb, 1)
      }
    }
    ctx.globalAlpha = 0.65
    for (let i = 0; i < 4; i++) {
      const phase = this.time * 1.3 + i * 1.3
      const reach = 5 + Math.round((Math.sin(phase) * 0.5 + 0.5) * 8)
      const y0 = dy + 16 + i * Math.round((dh - 28) / 4)
      ctx.fillStyle = i % 2 === 0 ? "#ffd060" : "#ff7020"
      for (let n = 0; n < reach; n++) {
        const bow = Math.round(Math.sin((n / reach) * Math.PI) * (3 + (i % 3)))
        ctx.fillRect(60 + n, y0 + bow, 1, 1)
      }
    }
    for (let i = 0; i < 6; i++) {
      const y = dy + ((this.time * 18 + i * 23) % dh)
      ctx.globalAlpha = 0.7
      ctx.fillStyle = "#ffb020"
      ctx.fillRect(12 + ((i * 11) % 48), y | 0, 1, 1)
    }
    ctx.globalAlpha = 1
  }

  private drawFrostLife(ctx: CanvasRenderingContext2D, dy: number, dh: number) {
    for (let i = 0; i < 10; i++) {
      const speed = i < 4 ? 6 : i < 8 ? 14 : 24
      const y = ((this.time * speed + i * 19) % (dh + 6)) - 3
      const x = i < 7 ? 8 + ((i * 17) % 70) : 100 + ((i * 9) % 40)
      ctx.globalAlpha = i < 4 ? 0.35 : 0.7
      ctx.fillStyle = "#d7f6ff"
      ctx.fillRect(x, (dy + y) | 0, 1, 1)
    }
    ctx.globalAlpha = 1
  }

  private drawPlanetLife(ctx: CanvasRenderingContext2D, dy: number, dh: number) {
    for (let i = 0; i < 6; i++) {
      const tw = Math.sin(this.time * 2 + i) > 0.4
      if (!tw) continue
      ctx.globalAlpha = 0.8
      ctx.fillStyle = "#f4f4f4"
      ctx.fillRect(10 + i * 12, dy + 12 + ((i * 17) % Math.max(1, dh - 24)), 1, 1)
    }
    const drift = Math.floor(this.time * 2) % 5
    ctx.globalAlpha = 0.22
    ctx.fillStyle = "#f4f4f4"
    ctx.fillRect(128 + drift, dy + 24, 4, 1)
    ctx.fillRect(136, dy + 48 + drift, 5, 1)
    ctx.globalAlpha = 1
  }

  private drawStars(ctx: CanvasRenderingContext2D) {
    const push = this.mode === "warp" || this.mode === "victory" ? this.starPush : 1
    const len = Math.min(16, Math.max(1, Math.round(push * 0.7)))
    const heat = this.envId === "sun" && this.mode !== "warp" && !this.reduced
    for (const s of this.stars) {
      ctx.globalAlpha = Math.min(1, s.a + (push > 2 ? 0.15 : 0))
      ctx.fillStyle = s.c
      let x = s.x
      if (heat) {
        const edge = s.x < 16 || s.x > W - 16
        x += Math.sin(this.time * 3 + s.y * 0.22) * (edge ? 1.4 : 0.35)
      }
      if (len <= 1) ctx.fillRect(x | 0, s.y | 0, 1, 1)
      else ctx.fillRect(x | 0, (s.y - len) | 0, 1, len)
    }
    ctx.globalAlpha = 1
  }

  private tickEntry() {
    const t = this.warpT
    this.starPush = 1
    this.vx = 0
    if (t < 1.05) {
      const k = t / 1.05
      const wob = Math.sin(t * 7) * (1.5 + k * 4)
      this.player.x = lerp(this.player.x, W / 2 + wob, 0.14)
      this.player.y = lerp(166, 156, k)
      this.shipSpin = Math.sin(t * 5) * 0.22 * k
      this.shipScale = 1
      this.swallowed = false
      this.trauma = 0.05 * k
      return
    }
    const u = Math.min(1, (t - 1.05) / 2.45)
    const e = u * u
    const sx = W / 2
    const sy = 156
    const cpx = 30
    const cpy = 146
    const omt = 1 - e
    this.player.x = omt * omt * sx + 2 * omt * e * cpx + e * e * HOLE_X
    this.player.y = omt * omt * sy + 2 * omt * e * cpy + e * e * HOLE_Y
    this.shipSpin = -e * 1.35
    this.shipScale = e > 0.93 ? 0 : e < 0.5 ? 1 : Math.max(0.22, 1 - (e - 0.5) * 1.55)
    this.swallowed = e > 0.9
    this.trauma = 0.07 * (1 - e)
    const last = this.swallowTrail[this.swallowTrail.length - 1]
    if (!last || Math.hypot(last.x - this.player.x, last.y - this.player.y) > 2.4) {
      this.swallowTrail.push({ x: this.player.x, y: this.player.y })
      if (this.swallowTrail.length > 9) this.swallowTrail.shift()
    }
  }

  private resetSwallow() {
    this.descent = false
    this.landing = false
    this.shipSpin = 0
    this.shipScale = 1
    this.swallowed = false
    this.swallowTrail = []
    this.warpT = 0
  }

  private recoverSwallow() {
    this.reachArrival()
    if (this.mode !== "warp") return
    this.say(`[WARP RECOVER] capture released stage=${this.stage}`)
    this.resetSwallow()
    this.hyperdriveActive = false
    this.hyperdriveAuthorized = false
    this.player.alive = true
    this.player.x = W / 2
    this.player.y = 166
    this.vx = 0
    this.mode = "ready"
    this.bannerT = 0.7
    this.loadEnvironmentForStage(this.stage)
  }

  private drawSwallowFront(ctx: CanvasRenderingContext2D) {
    paintHorizonCap(ctx)
  }

  private drawSwallowFade(ctx: CanvasRenderingContext2D) {
    const t = this.warpT
    const rise = 3.55
    const full = 4.15
    if (t < rise) return
    const veil = t >= full ? 1 : (t - rise) / (full - rise)
    ctx.globalAlpha = veil
    ctx.fillStyle = "#000000"
    ctx.fillRect(0, 0, W, H)
    ctx.globalAlpha = 1
  }

  private tripVeil(t: number, rise: number, full: number, hold: number, fall: number) {
    if (t < rise || t > fall) return 0
    if (t < full) return (t - rise) / Math.max(0.05, full - rise)
    if (t < hold) return 1
    return Math.max(0, 1 - (t - hold) / Math.max(0.05, fall - hold))
  }

  private entryCloud(ctx: CanvasRenderingContext2D, x: number, y: number) {
    if (y < 8 || y > H - 8) return
    ctx.fillStyle = "#d5e4f4"
    ctx.fillRect(x + 3, y, 9, 3)
    ctx.fillRect(x, y + 2, 16, 4)
    ctx.fillRect(x + 10, y + 1, 12, 4)
    ctx.fillStyle = "#f4f4f4"
    ctx.fillRect(x + 5, y + 2, 5, 2)
    ctx.fillRect(x + 12, y + 3, 4, 2)
  }

  private drawLanding(ctx: CanvasRenderingContext2D) {
    const t = this.warpT
    const ground = this.pendingStage != null ? this.plates.get(sectorFor(this.pendingStage).env) : undefined
    if (t > 2.15 && t < 3.45) {
      for (let i = 0; i < 3; i++) {
        const y = Math.round((this.time * 34 + i * 48) % (H + 24)) - 12
        this.entryCloud(ctx, i === 1 ? 62 : i === 0 ? 8 : 104, y)
      }
      ctx.globalAlpha = Math.min(0.4, (t - 2.1) / 1.4)
      ctx.fillStyle = "#102038"
      ctx.fillRect(0, 0, W, H)
      ctx.globalAlpha = 1
      for (let i = 0; i < 6; i++) {
        const x = 12 + ((i * 23) % 136)
        const y = Math.round((this.time * 88 + i * 29) % H)
        ctx.fillStyle = "#ffb060"
        ctx.fillRect(x, y, 1, 6)
      }
    }
    if (ground && t >= 3.2) {
      ctx.globalAlpha = Math.min(1, (t - 3.2) / 0.35)
      ctx.drawImage(ground, 0, 0)
      ctx.globalAlpha = 1
    }
    const veil = this.tripVeil(t, 2.75, 3.15, 3.4, 4.05)
    if (veil > 0) {
      ctx.globalAlpha = veil
      ctx.fillStyle = "#02040c"
      ctx.fillRect(0, 0, W, H)
      ctx.globalAlpha = 1
    }
  }

  private drawTunnel(ctx: CanvasRenderingContext2D) {
    if (this.reduced || this.warpT < 2 || this.warpT >= 4.05) return
    const fade = this.warpT > 2.75 ? Math.max(0, 1 - (this.warpT - 2.75) / 1.1) : 1
    const cx = W / 2
    const cy = 78
    ctx.globalAlpha = 0.16 * fade
    ctx.fillStyle = "#142850"
    ctx.fillRect(0, 0, W, H)
    ctx.globalAlpha = 0.85 * fade
    for (let i = 0; i < 10; i++) {
      const a = this.time * 0.7 + (i / 10) * Math.PI * 2
      ctx.fillStyle = i % 2 === 0 ? "#3ee0ff" : "#9070d0"
      for (let d = 8; d < 70; d += 4) {
        if ((d + i) % 8 < 3) continue
        ctx.fillRect(Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d * 0.62), 1, 1)
      }
    }
    for (const r of this.rings) {
      ctx.fillStyle = r > 40 ? "#f4f4f4" : "#3ee0ff"
      const n = 16
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n
        ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.62), 1, 1)
      }
    }
    ctx.globalAlpha = 1
  }

  private drawTitleWorld(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = "#02030c"
    ctx.fillRect(0, 0, W, H)
    for (let layer = 0; layer < 3; layer++) {
      const speed = 3 + layer * 5
      for (let i = 0; i < 18; i++) {
        const n = layer * 40 + i
        const x = Math.floor((n * 37 + this.time * speed) % W)
        const y = 36 + ((n * 19) % 148)
        ctx.fillStyle = layer === 2 ? "#f4fbff" : layer === 1 ? "#7ef6ff" : "#243456"
        const s = layer === 2 && i % 5 === 0 ? 2 : 1
        ctx.fillRect(x, y, s, s)
      }
    }
    const bolt = (this.time * 0.16) % 1
    if (bolt < 0.18) {
      const sx = Math.round(148 - bolt * 90)
      const sy = Math.round(74 + bolt * 8)
      ctx.fillStyle = "#7ef6ff"
      ctx.fillRect(sx + 2, sy, 5, 1)
      ctx.fillStyle = "#f4fbff"
      ctx.fillRect(sx, sy, 2, 1)
    }
    this.drawTitlePlanet(ctx)
    this.drawTitleMoon(ctx)
    const drift = Math.sin(this.time * 0.7) * 8
    const kinds = [this.sprites.boss, this.sprites.bee] as const
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        const spr = kinds[row]
        if (!spr) continue
        const x = Math.round(20 + col * 30 + drift * (row === 0 ? 1 : -0.55) - spr.width / 2)
        const y = Math.round(44 + row * 15 - spr.height / 2)
        if (x > -8 && x < W) this.stamp(ctx, spr, x, y, spr.width, spr.height)
      }
    }
    const bob = Math.sin(this.time * 1.7) * 1.2
    const sway = Math.sin(this.time * 0.9) * 1.5
    this.drawTitleShip(ctx, 108 + sway, 124 + bob, this.twin)
  }

  private drawTitleMoon(ctx: CanvasRenderingContext2D) {
    const cx = 128
    const cy = 90
    const r = 11
    const rock = ["#141820", "#3c4458", "#7d879c", "#d5dbe8"]
    for (let y = -r - 1; y <= r + 1; y++) {
      for (let x = -r - 1; x <= r + 1; x++) {
        const dist = Math.sqrt(x * x + y * y)
        const px = cx + x
        const py = cy + y
        if (px < 0 || py < 0 || px >= W || py >= H || dist > r) continue
        const nx = x / r
        const ny = y / r
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
        const lit = Math.max(0, nx * -0.62 + ny * -0.48 + nz * 0.55)
        let shade = lit > 0.68 ? 3 : lit > 0.42 ? 2 : lit > 0.2 ? 1 : 0
        const crater = (x + 3) * (x + 3) + (y + 1) * (y + 1) < 6 || (x - 3) * (x - 3) + (y - 3) * (y - 3) < 4
        if (crater) shade = Math.max(0, shade - 1)
        ctx.fillStyle = nz < 0.22 && lit > 0.25 ? "#f4fbff" : rock[shade]
        ctx.fillRect(px, py, 1, 1)
      }
    }
  }

  private drawTitlePlanet(ctx: CanvasRenderingContext2D) {
    const map = [
      "                    ",
      "      XXXX          ",
      "    XXXXXXX         ",
      "   XXXX  XXX        ",
      "   XXX    XX   X    ",
      "    XX    XXX XX    ",
      "     XXXXXXX  XX    ",
      "       XXXX    X    ",
      "        XX          ",
      "   XX    X          ",
      "  XXXX              ",
      " XXXXXX             ",
      "  XXXX      XXX     ",
      "   XX      XXXXX    ",
      "          XXXX X    ",
      "           XXX      ",
      "                    ",
      "                    ",
    ]
    const cx = 56
    const cy = 136
    const r = 50
    const oceans = ["#071428", "#12346e", "#1f5cb8", "#4a96ea"]
    const lands = ["#0c2414", "#1c4a22", "#3d8a32", "#8ed45a"]
    for (let y = -r - 2; y <= r + 2; y++) {
      for (let x = -r - 2; x <= r + 2; x++) {
        const dist = Math.sqrt(x * x + y * y)
        const px = cx + x
        const py = cy + y
        if (px < 0 || py < 0 || px >= W || py >= H) continue
        if (dist > r) {
          if (dist < r + 2.4 && x < 6) {
            ctx.fillStyle = dist < r + 1.2 ? "#d8fbff" : "#3ec8ea"
            if (((x + y) & 1) === 0) ctx.fillRect(px, py, 1, 1)
          }
          continue
        }
        const nx = x / r
        const ny = y / r
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
        const lit = Math.max(0, nx * -0.62 + ny * -0.48 + nz * 0.55)
        const u = Math.min(map[0].length - 1, Math.max(0, Math.floor(((x / r + 1) / 2) * map[0].length)))
        const v = Math.min(map.length - 1, Math.max(0, Math.floor(((y / r + 1) / 2) * map.length)))
        const land = map[v][u] === "X"
        const steps = [0.22, 0.46, 0.7]
        let shade = lit > steps[2] ? 3 : lit > steps[1] ? 2 : lit > steps[0] ? 1 : 0
        const edge = steps.some((step) => Math.abs(lit - step) < 0.05)
        if (edge && ((x ^ y) & 1) === 0) shade = Math.min(3, shade + 1)
        let color = land ? lands[shade] : oceans[shade]
        if (nz < 0.18) color = lit > 0.2 ? "#f4fbff" : "#16325c"
        else if (ny < -0.78 + (((x * 3) & 3) - 1) * 0.02 && nz > 0.35) color = lit > 0.45 ? "#f4fbff" : lit > 0.22 ? "#c5d7ea" : "#6e86a4"
        else if (lit < 0.16 && land && (((x * 13) ^ (y * 17)) & 31) === 0) color = "#ffb000"
        ctx.fillStyle = color
        ctx.fillRect(px, py, 1, 1)
      }
    }
  }

  private drawTitleShip(ctx: CanvasRenderingContext2D, x: number, y: number, dual: boolean) {
    const spr = this.sprites.player
    const scale = dual ? 2 : 3
    const draw = (gx: number) => {
      const w = spr.width * scale
      const h = spr.height * scale
      const px = Math.round(gx - w / 2)
      const py = Math.round(y - h / 2)
      ctx.save()
      ctx.imageSmoothingEnabled = false
      ctx.filter = "brightness(0)"
      ctx.drawImage(spr, px - 1, py, w, h)
      ctx.drawImage(spr, px + 1, py, w, h)
      ctx.drawImage(spr, px, py - 1, w, h)
      ctx.drawImage(spr, px, py + 1, w, h)
      ctx.filter = "none"
      ctx.drawImage(spr, px, py, w, h)
      ctx.restore()
      const flick = Math.floor(this.time * 12) % 3
      const flameX = px + Math.floor(spr.width / 2) * scale
      ctx.fillStyle = "#ffb000"
      ctx.fillRect(flameX, py + h, scale, 2 + flick)
      ctx.fillStyle = "#f4fbff"
      ctx.fillRect(flameX + Math.floor((scale - 1) / 2), py + h, 1, 1)
    }
    if (dual) {
      draw(x - 12)
      draw(x + 12)
    } else {
      draw(x)
    }
  }

  private drawTitleHud(ctx: CanvasRenderingContext2D) {
    drawText(ctx, "GALAXA", W / 2 + 1, 8, "#ff2bd6", "center", 4)
    drawText(ctx, "GALAXA", W / 2, 7, "#7ef6ff", "center", 4)
    drawText(ctx, "SPACE ATTACK", W / 2, 30, "#ffb000", "center")
  }

  private bakeLake() {
    const top = 100
    const height = H - 18 - top
    const frames: HTMLCanvasElement[] = []
    const hash = (x: number, y: number) => {
      let n = Math.imul(x, 374761393) + Math.imul(y, 668265263)
      n = Math.imul(n ^ (n >>> 13), 1274126177)
      return (n ^ (n >>> 16)) & 255
    }
    for (let frame = 0; frame < 4; frame++) {
      const canvas = document.createElement("canvas")
      canvas.width = W
      canvas.height = height
      const c = canvas.getContext("2d")
      if (!c) continue
      const img = c.createImageData(W, height)
      const data = img.data
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < W; x++) {
          const qx = x >> 1
          const qy = y >> 1
          const dx = (x - 80) / 76
          const dy = (y - 40) / 28
          const d = dx * dx + dy * dy + (hash(qx, qy) % 5) * 0.03
          if (d > 1.2) continue
          let r = 22
          let g = 10
          let b = 8
          if (d < 0.72) {
            if (hash(qx, qy + frame) % 5 === 0) {
              r = 255
              g = 120
              b = 24
            } else {
              r = 196
              g = 48
              b = 10
            }
          } else if (d < 0.9) {
            r = 120
            g = 28
            b = 8
          }
          const i = (y * W + x) * 4
          data[i] = r
          data[i + 1] = g
          data[i + 2] = b
          data[i + 3] = 255
        }
      }
      c.putImageData(img, 0, 0)
      frames.push(canvas)
    }
    this.lakeFrames = frames
    this.lakeStamp = 11
  }

  private drawMagmaLake(ctx: CanvasRenderingContext2D, _anchorX: number, part: "all" | "front" = "all") {
    if (!this.lakeFrames || this.lakeStamp !== 11) this.bakeLake()
    const frames = this.lakeFrames
    if (!frames || frames.length === 0) return
    const frame = frames[Math.floor(this.time * 2) % frames.length]!
    const top = 100
    if (part === "front") {
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, top + 32, W, H)
      ctx.clip()
      ctx.drawImage(frame, 0, top)
      ctx.restore()
      return
    }
    ctx.drawImage(frame, 0, top)
  }

  private drawTitanGlow(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    flags: { open: boolean; hurt: boolean; attack: boolean },
  ) {
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 2.4)
    const core = flags.open ? "#fff6d2" : pulse > 0.62 || flags.attack ? "#fff6d2" : "#ffb024"
    ctx.fillStyle = core
    ctx.fillRect(x + 52, y + 60, 4, 2)
    ctx.fillStyle = flags.open ? "#fff6d2" : "#ff5a12"
    ctx.fillRect(x + 53, y + 60, 2, 2)
    const cracks: [number, number, number][] = [
      [46, 48, 0],
      [64, 52, 1.4],
      [38, 72, 2.2],
      [72, 78, 0.8],
      [54, 86, 1.8],
    ]
    for (const crack of cracks) {
      const glow = 0.5 + 0.5 * Math.sin(this.time * 2.1 + crack[2])
      if (glow < 0.45 && !flags.hurt) continue
      ctx.fillStyle = glow > 0.75 || flags.hurt ? "#fff6d2" : "#ffb024"
      ctx.fillRect(x + crack[0], y + crack[1], 2, 1)
    }
    const eyes = 0.5 + 0.5 * Math.sin(this.time * 1.6)
    ctx.fillStyle = eyes > 0.35 ? "#fff6d2" : "#ff5a12"
    ctx.fillRect(x + 44, y + 34, 2, 1)
    ctx.fillRect(x + 62, y + 34, 2, 1)
    if (flags.hurt) {
      ctx.fillStyle = "#fff6d2"
      ctx.fillRect(x + 40, y + 50, 2, 2)
      ctx.fillRect(x + 70, y + 66, 2, 2)
      ctx.fillRect(x + 54, y + 44, 1, 1)
    }
    for (let i = 0; i < 4; i++) {
      const life = (this.time * 0.35 + i * 0.23) % 1
      const ex = x + [28, 78, 48, 64][i]! + Math.round(Math.sin(this.time + i) )
      const ey = y + 40 - Math.floor(life * 18)
      if (ey < 16) continue
      ctx.globalAlpha = 1 - life
      ctx.fillStyle = life < 0.4 ? "#fff6d2" : "#ff5a12"
      ctx.fillRect(ex, ey, 1, 1)
      ctx.globalAlpha = 1
    }
  }

  private drawTitanDrips(ctx: CanvasRenderingContext2D, x: number, y: number) {
    const streams = [
      [x + 16, y + 96],
      [x + 90, y + 100],
      [x + 54, y + 88],
    ]
    const lake = 130
    for (let i = 0; i < streams.length; i++) {
      const stream = streams[i]!
      const fall = (this.time * 18 + i * 7) % 28
      const dy = stream[1] + fall
      if (dy < lake) {
        ctx.fillStyle = fall % 5 === 0 ? "#fff6d2" : "#ff5a12"
        ctx.fillRect(stream[0], dy, 2, 2)
      } else {
        const splash = (this.time * 3 + i) % 1
        if (splash < 0.35) {
          ctx.fillStyle = "#fff6d2"
          ctx.fillRect(stream[0] - 1, lake, 4, 1)
          ctx.fillRect(stream[0], lake - 1, 1, 1)
        }
      }
    }
  }

  private drawTitanBody(
    ctx: CanvasRenderingContext2D,
    anchorX: number,
    head: number,
    flags: { look: number; face: number; open: boolean; hurt: boolean; attack: boolean; crust: number },
  ) {
    const spr = this.titan
    if (spr) {
      const breath = Math.round(Math.sin(this.time * 1.15))
      const y = Math.round(head) + breath
      const x = Math.round(anchorX - spr.width / 2)
      const rim = 130
      this.drawMagmaLake(ctx, anchorX)
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 16, W, rim - 16)
      ctx.clip()
      ctx.drawImage(spr, x, y)
      this.drawTitanGlow(ctx, x, y, flags)
      ctx.restore()
      this.drawTitanDrips(ctx, x, y)
      return
    }
    const ox = Math.round(anchorX) - 80
    const crust = flags.crust
    const px = (x: number, y: number, w: number, h: number, color: string) => {
      if (y > 168 || y < 16 || w <= 0 || h <= 0) return
      ctx.fillStyle = color
      ctx.fillRect(x + ox, y, w, h)
    }
    const boulder = (x: number, y: number, w: number, h: number) => {
      const top = Math.max(y, 18)
      const bot = Math.min(y + h, crust)
      if (bot - top < 3 || w < 4) return
      const stone = flags.hurt && Math.floor(this.time * 16) % 2 === 0 ? "#4a2820" : "#140c0c"
      px(x, top, w, bot - top, stone)
      px(x, top, w, 1, "#ffb024")
      px(x, top, 1, bot - top, "#ff5a12")
      px(x + w - 1, top, 1, bot - top, "#ff5a12")
      px(x + 1, bot - 1, w - 2, 1, "#ffb024")
      px(x + 2, top + 1, Math.max(1, w - 4), 1, "#3a241c")
    }
    const flow = (x: number, y: number, h: number, phase: number, wide = 4) => {
      const shift = Math.floor(this.time * 8 + phase) % 6
      for (let i = 0; i < h; i++) {
        const y0 = y + i
        if (y0 >= Math.min(crust, 166)) break
        const hot = (i + shift) % 5 === 0
        px(x - 1, y0, wide + 2, 1, "#6a1408")
        px(x, y0, wide, 1, "#ff5a12")
        px(x + 1, y0, Math.max(2, wide - 2), 1, hot ? "#fff6d2" : "#ffb024")
      }
    }
    const look = flags.look
    boulder(2, head + 46, 22, 16)
    boulder(6, head + 58, 20, 16)
    boulder(0, head + 70, 24, 16)
    boulder(8, head + 82, 18, 18)
    boulder(136, head + 46, 22, 16)
    boulder(134, head + 58, 20, 16)
    boulder(136, head + 70, 24, 16)
    boulder(132, head + 82, 18, 18)
    boulder(16, head + 32, 28, 18)
    boulder(116, head + 32, 28, 18)
    boulder(36, head + 36, 26, 18)
    boulder(98, head + 36, 26, 18)
    boulder(54, head + 34, 52, 22)
    boulder(42, head + 52, 28, 20)
    boulder(90, head + 52, 28, 20)
    boulder(60, head + 48, 40, 26)
    boulder(48, head + 70, 22, 22)
    boulder(90, head + 72, 22, 20)
    boulder(64, head + 72, 32, 24)
    boulder(58, head + 92, 20, 16)
    boulder(82, head + 94, 18, 14)
    boulder(56 + look, head + 2, 14, 16)
    boulder(90 + look, head + 2, 14, 16)
    boulder(64 + look, head + 12, 32, 20)
    boulder(68 + look, head + 24, 24, 8)
    const glow = 0.5 + 0.5 * Math.sin(this.time * 7)
    const core = flags.open || (flags.attack && glow > 0.35) ? "#fff6d2" : "#ffb024"
    px(70, head + 56, 20, 16, "#ff5a12")
    px(73, head + 59, 14, 10, core)
    px(77, head + 61, 6, 6, "#fff6d2")
    if (flags.face > 0.15) {
      const eye = flags.face > 0.4 ? "#fff6d2" : "#ff5a12"
      px(72 + look * 2, head + 18, 5, 3, eye)
      px(86 + look * 2, head + 18, 5, 3, eye)
    }
    const pour = flags.attack || flags.open || flags.face > 0.5
    px(74 + look, head + 26, 12, pour ? 6 : 3, "#ff5a12")
    if (pour) px(76 + look, head + 27, 8, 3, "#fff6d2")
    flow(76, head + 30, 26, 0, 6)
    flow(75, head + 72, 42, 1, 6)
    flow(22, head + 34, 52, 2, 4)
    flow(128, head + 34, 52, 3, 4)
    flow(6, head + 50, 46, 1, 4)
    flow(146, head + 50, 46, 4, 4)
    flow(12, head + 90, 20, 2, 5)
    flow(138, head + 90, 20, 0, 5)
    flow(58, head + 6, 12, 2, 3)
    flow(98, head + 6, 12, 4, 3)
    if (flags.hurt) {
      px(66, head + 20, 2, 2, "#fff6d2")
      px(98, head + 40, 2, 2, "#ffb024")
    }
  }

  private titanRisePose(t: number) {
    const u = clamp((t - 1.15) / 2.45, 0, 1)
    const climb = u < 0.72 ? Math.pow(u / 0.72, 1.35) * 0.78 : 0.78 + (1 - Math.pow(1 - (u - 0.72) / 0.28, 2)) * 0.22
    const head = Math.round(lerp(162, 30, climb))
    return { head, mask: 0, clear: head <= 90 && u > 0.22, u }
  }

  private drawMoltenRise(ctx: CanvasRenderingContext2D) {
    if (this.stage !== 30 || this.wave !== "boss" || this.eruptPlayed || this.eruptT <= 0) return
    const t = this.eruptT
    const wake = clamp(t / 1.15, 0, 1)
    const blasted = t >= 1.15
    const pose = this.titanRisePose(t)
    const shake = this.reduced ? 0 : Math.round(Math.sin(this.time * (blasted ? 30 : 42)) * wake)
    if (wake > 0.2) this.drawMagmaLake(ctx, 80)
    const seams: { x: number; y: number; dx: number; len: number }[] = [
      { x: 34, y: 134, dx: 1, len: 36 },
      { x: 126, y: 136, dx: -1, len: 36 },
      { x: 42, y: 146, dx: 1, len: 28 },
      { x: 118, y: 148, dx: -1, len: 28 },
      { x: 50, y: 126, dx: 1, len: 20 },
      { x: 110, y: 128, dx: -1, len: 20 },
    ]
    seams.forEach((seam, n) => {
      const local = clamp((wake - n * 0.06) / 0.7, 0, 1)
      const shown = Math.round(seam.len * local)
      for (let i = 0; i < shown; i++) {
        const x = seam.x + seam.dx * i
        const y = seam.y + Math.floor(i / 12) + shake
        if (blasted) {
          const dx = (x - 80) / 56
          const dy = (y - 126) / 20
          if (dx * dx + dy * dy < 1) continue
        }
        ctx.fillStyle = "#1a0808"
        ctx.fillRect(x, y, 2, 1)
        if (i % 6 === 0) {
          ctx.fillStyle = "#ff5a12"
          ctx.fillRect(x, y - 1, 1, 1)
        }
      }
    })
    if (blasted) {
      const age = t - 1.15
      if (age < 0.4) {
        const ring = age / 0.4
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * Math.PI * 2
          ctx.fillStyle = ring < 0.4 ? "#ffb024" : "#ff5a12"
          ctx.fillRect(Math.round(80 + Math.cos(a) * (16 + ring * 36)), Math.round(136 + Math.sin(a) * (6 + ring * 12)), 2, 1)
        }
      }
      if (age < 1.1) {
        for (let i = 0; i < 8; i++) {
          const dir = i % 2 === 0 ? -1 : 1
          const vx = dir * (30 + (i % 4) * 16)
          const vy = -36 - (i % 3) * 10
          const x = Math.round(80 + vx * age)
          const y = Math.round(128 + vy * age + 46 * age * age)
          if (y > 168 || x < 2 || x > 156) continue
          ctx.fillStyle = i % 2 === 0 ? "#140c0c" : "#3a2018"
          ctx.fillRect(x, y, 4, 3)
          ctx.fillStyle = "#ff5a12"
          ctx.fillRect(x + 1, y, 2, 1)
        }
      }
    }
    if (t < 1.2) return
    const spr = this.titan
    const head = pose.head
    const flags = { open: pose.clear, hurt: false, attack: pose.clear }
    const lip = 132
    if (!spr) {
      this.drawTitanBody(ctx, 80, head, { look: 0, face: pose.clear ? 1 : 0, ...flags, crust: lip })
      this.drawMagmaLake(ctx, 80, "front")
      return
    }
    const y = head
    const x = Math.round(80 - spr.width / 2)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 16, W, lip - 16)
    ctx.clip()
    ctx.drawImage(spr, x, y)
    this.drawTitanGlow(ctx, x, y, flags)
    ctx.restore()
    if (y < lip && y + spr.height > lip) {
      const push = Math.sin(Math.min(1, pose.u) * Math.PI)
      const left = x + 14
      const right = x + spr.width - 14
      for (let i = left; i < right; i += 6) {
        const h = 2 + Math.round(push * 4) + ((i + Math.floor(this.time * 14)) % 3)
        ctx.fillStyle = (i / 6) % 2 === 0 ? "#ffb024" : "#ff5a12"
        ctx.fillRect(i, lip - h, 2, h)
      }
    }
    this.drawTitanDrips(ctx, x, y)
    this.drawMagmaLake(ctx, 80, "front")
  }

  private drawPlayWorld(ctx: CanvasRenderingContext2D) {
    this.drawMoltenRise(ctx)
    this.drawBeams(ctx)
    this.drawBossDeath(ctx)
    this.drawFlare(ctx)
    this.drawDragonTell(ctx)
    this.drawRift(ctx)
    this.drawCoreFire(ctx)
    this.drawFrostAim(ctx)
    for (const e of this.enemies) {
      if (!e.alive || e.state === "wait") continue
      const broodDrop = e.kind === "mega" && e.pattern === 3 && this.broodBirth
      if (!broodDrop && (e.y < -40 || e.y > H + 24)) continue
      if (e.kind === "dancer") {
        ctx.globalAlpha = 0.4
        ctx.fillStyle = e.tint === "red" ? "#ff4040" : "#4a74ff"
        ctx.fillRect(((e.originX + e.x) / 2) | 0, ((e.originY + e.y) / 2) | 0, 1, 1)
        ctx.globalAlpha = 1
      }
      const twin = e.kind === "mega" && e.pattern === 6
      const spr = twin ? this.twinSprite(e.hurt > 0 || this.bossFlash > 0) : e.kind === "mega" ? this.bossFrame(e) : this.spriteFor(e)
      const hop = e.kind === "dancer" ? Math.round(Math.sin(this.time * 8 + e.col * 1.4) * 2) : e.kind === "pod" ? Math.round(Math.sin(this.time * 5 + e.col) * 1) : e.kind === "mega" && !(e.pattern === 5 && this.phoenix) ? Math.round(Math.sin(this.time * 7 + e.pattern) * 1) : 0
      const scale = twin ? 4 : e.kind === "mega" && e.pattern === 5 && this.phoenix ? 1 : e.kind === "mega" ? 2 : 1
      const dw = spr.width * scale
      const dh = spr.height * scale
      let recoil = 0
      let shake = 0
      if (e.kind === "mega" && e.pattern === 7 && (this.bossAct === "cannons" || this.bossAct === "overload") && this.bossActDur > 0) {
        const fire = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
        const cannonKick = this.bossAct === "cannons" && ((fire >= 0.48 && fire < 0.54) || (fire >= 0.66 && fire < 0.72) || (fire >= 0.82 && fire < 0.88))
        const beamKick = this.bossAct === "overload" && fire >= 0.58 && fire < 0.66
        if (cannonKick || beamKick) recoil = 1
      }
      if (e.kind === "mega" && e.pattern === 7 && e.hurt > 0) shake = Math.floor(this.time * 24) % 2 === 0 ? 1 : -1
      const dx = Math.round(e.x - dw / 2) + shake
      const dy = Math.round(e.y - dh / 2) + hop - recoil
      if (e.kind === "mega" && !twin && e.pattern !== 7 && e.pattern !== 5 && e.pattern !== 4 && e.pattern !== 3 && e.pattern !== 1) {
        const kick = this.bossPose === "move" ? 3 : Math.floor(this.time * 8) % 2
        ctx.fillStyle = e.pattern === 2 || e.pattern === 5 ? "#ff6040" : e.pattern === 1 || e.pattern === 3 ? "#ffb000" : e.pattern === 4 ? "#4a74ff" : "#3ee0ff"
        ctx.fillRect(dx + dw / 2 - 2, dy + dh - 1, 2, 4 + kick)
        ctx.fillRect(dx + 4, dy + dh - 1, 2, 2 + (kick % 2))
        ctx.fillRect(dx + dw - 6, dy + dh - 1, 2, 2 + (kick % 2))
        if (this.bossWind > 0) {
          const icy = e.pattern === 4
          ctx.fillStyle = Math.floor(this.time * 16) % 2 === 0 ? (icy ? "#9ee7ff" : "#ff4040") : "#fff0a0"
          ctx.fillRect(Math.round(this.bossAimX) - 1, 148, 3, 2)
          const ex = Math.round(e.x)
          ctx.fillRect(ex - 1, dy - 3, 2, 2)
          if (icy) {
            ctx.fillStyle = "#16306a"
            ctx.fillRect(ex - 6, dy + dh, 1, 3)
            ctx.fillRect(ex + 5, dy + dh, 1, 3)
            ctx.fillStyle = "#9ee7ff"
            ctx.fillRect(ex, dy + dh, 1, 4)
            ctx.fillStyle = "#f4f4f4"
            ctx.fillRect(ex, dy + dh, 1, 1)
          }
        }
      }
      if (twin && this.twinWeapon === "lance" && this.bossWind > 0) {
        const flick = Math.floor(this.time * 16) % 2 === 0
        ctx.fillStyle = flick ? "#ff40c0" : "#2a0814"
        const ex = Math.round(e.x)
        for (let y = dy + dh; y < H - 18; y += 4) ctx.fillRect(ex, y, 1, 2)
      }
      const dragonHide =
        this.mode === "playing" &&
        e.kind === "mega" &&
        e.pattern === 5 &&
        this.bossAct === "cross" &&
        this.bossActDur > 0 &&
        (() => {
          const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
          return k >= 0.16 && k < 0.32
        })()
      const aim = 0
      const face = 1
      const titanFight = e.kind === "mega" && e.pattern === 7 && this.stage === 30
      const titanEntrance = titanFight && !this.eruptPlayed
      if (!dragonHide && !titanEntrance) {
        if (titanFight) {
          const look = Math.round(clamp((this.player.x - e.x) / 28, -1, 1))
          this.drawTitanBody(ctx, e.x, 30, {
            look,
            face: 1,
            open: e.open,
            hurt: e.hurt > 0 || this.bossFlash > 0,
            attack: this.bossPose === "attack" || this.bossWind > 0,
            crust: 160,
          })
        } else if (e.kind === "mega" && e.pattern === 7 && this.stage === 5) {
          this.drawDreadnought(ctx, e.x, e.y, {
            open: e.open,
            hurt: e.hurt > 0 || this.bossFlash > 0,
            attack: this.bossPose === "attack" || this.bossWind > 0,
            gap: this.coreGap,
          })
        } else if (e.kind === "mega" && e.pattern === 1 && this.stage === 10) {
          const born = this.voidBirth
          if (born) {
            const s = clamp(this.voidScale, 0.16, 1)
            const ox = Math.round(e.x)
            const oy = Math.round(e.y)
            ctx.save()
            ctx.imageSmoothingEnabled = false
            ctx.translate(ox, oy)
            ctx.scale(s, s)
            ctx.translate(-ox, -oy)
            this.drawVoid(ctx, e.x, e.y, false, e.hurt > 0 || this.bossFlash > 0, false, true)
            ctx.restore()
          } else {
            this.drawVoid(ctx, e.x, e.y, e.open, e.hurt > 0 || this.bossFlash > 0, this.bossPose === "attack" || this.bossWind > 0)
          }
        } else if (e.kind === "mega" && e.pattern === 6) {
          this.drawCloneBeam(ctx)
          this.drawEvilClone(ctx, e.x, e.y, e.hurt > 0 || this.bossFlash > 0, this.bossPose === "attack" || this.bossWind > 0, e.diveSide)
        } else if (e.kind === "mega" && e.pattern === 3) {
          this.drawBroodQueen(ctx, e.x, e.y, e.open, e.hurt > 0 || this.bossFlash > 0, this.bossPose === "attack" || this.bossWind > 0)
        } else if (e.kind === "mega" && e.pattern === 4) {
          const ratio = e.hpMax > 0 ? e.hp / e.hpMax : 1
          this.drawLeviathan(ctx, e.x, e.y, {
            hurt: e.hurt > 0 || this.bossFlash > 0,
            open: e.open,
            jaw: this.bossPose === "attack" || this.bossWind > 0,
            cracks: ratio <= 0.3,
            shatter: 0,
          })
        } else if (e.kind === "mega" && e.pattern === 5 && this.phoenix) {
          const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 0
          const pw = this.phoenix.width
          const ph = this.phoenix.height
          this.drawPhoenix(ctx, Math.round(e.x - pw / 2), Math.round(e.y - ph / 2), { open: e.open, hurt: e.hurt > 0 || this.bossFlash > 0, act: this.bossAct, k, defeat: false })
        } else if (e.kind === "mega" && e.pattern === 5) this.stampFacing(ctx, spr, dx, dy, dw, dh, face, aim)
        else this.stamp(ctx, spr, dx, dy, dw, dh)
      } else {
        ctx.fillStyle = Math.floor(this.time * 12) % 2 === 0 ? "#fff6d2" : "#ff6a18"
        ctx.fillRect(Math.round(e.x) - 8, 12, 16, 3)
      }
      if (e.kind === "mega" && e.pattern === 5 && !dragonHide) {
        if (e.hurt > 0) {
          ctx.fillStyle = "#fff6d2"
          ctx.fillRect(Math.round(e.x) + face * 10, Math.round(e.y) - 4, 1, 1)
          ctx.fillRect(Math.round(e.x) - face * 8, Math.round(e.y) + 2, 1, 1)
        }
      }
      if (e.kind === "mega" && e.pattern === 7 && this.stage !== 30 && this.stage !== 5) {
        const fire = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 0
        const hurtKick = e.hurt > 0 ? 1 : 0
        const leftKick = (this.bossAct === "cannons" && fire >= 0.5 && fire < 0.58 ? 2 : 0) + hurtKick
        const rightKick = (this.bossAct === "cannons" && fire >= 0.62 && fire < 0.7 ? 2 : 0) + hurtKick
        const muzzle = (x: number, kick: number, hot: boolean) => {
          ctx.fillStyle = hot ? "#fff6d2" : "#ff5a12"
          ctx.fillRect(x, dy + 18 + kick, 2, 2)
          if (hot) {
            ctx.fillStyle = "#ffb024"
            ctx.fillRect(x, dy + 20 + kick, 2, 2)
          }
        }
        const leftHot = this.bossAct === "cannons" && fire >= 0.5 && fire < 0.68
        const rightHot = this.bossAct === "cannons" && fire >= 0.62 && fire < 0.78
        muzzle(dx + 4, leftKick, leftHot)
        muzzle(dx + dw - 8, rightKick, rightHot)
        const jets = [6, 11, 16, 20, 25, 30]
        const thrust = this.bossPose === "move" ? 3 : this.bossPose === "attack" ? 2 : 1
        for (let i = 0; i < jets.length; i++) {
          const col = jets[i] ?? 0
          const flick = Math.floor(this.time * 12 + i * 1.7) % 3
          const len = thrust + (flick === 0 ? 1 : 0)
          ctx.fillStyle = flick === 0 ? "#fff6d2" : flick === 1 ? "#ffb024" : "#ff5a12"
          ctx.fillRect(dx + col * 2, dy + dh - 4, 2, len)
        }
        if (this.coreGap > 0.04) {
          const slide = Math.round(this.coreGap * 7)
          const coreW = 2 + Math.round(this.coreGap * 6)
          ctx.fillStyle = this.coreGap > 0.55 ? "#fff6d2" : "#ffb024"
          ctx.fillRect(Math.round(e.x) - (coreW >> 1), Math.round(e.y) - 2, coreW, 4)
          ctx.fillStyle = "#ff5a12"
          ctx.fillRect(Math.round(e.x) - (coreW >> 1) - 1, Math.round(e.y) - 1, 1, 2)
          ctx.fillRect(Math.round(e.x) + (coreW >> 1), Math.round(e.y) - 1, 1, 2)
          if (this.coreGap < 0.45) {
            ctx.fillStyle = "#fff6d2"
            ctx.fillRect(Math.round(e.x) - 6, Math.round(e.y) - 3, 1, 1)
            ctx.fillRect(Math.round(e.x) + 5, Math.round(e.y) + 2, 1, 1)
          }
          ctx.fillStyle = "#3e3854"
          ctx.fillRect(Math.round(e.x) - 8 - slide, Math.round(e.y) - 3, 4, 4)
          ctx.fillRect(Math.round(e.x) + 4 + slide, Math.round(e.y) - 3, 4, 4)
          ctx.fillStyle = "#dcd6ea"
          ctx.fillRect(Math.round(e.x) - 8 - slide, Math.round(e.y) - 3, 4, 1)
          ctx.fillRect(Math.round(e.x) + 4 + slide, Math.round(e.y) - 3, 4, 1)
        }
        if (this.bossAct === "overload" && this.bossWind > 0 && !e.open) {
          const pulse = Math.floor(this.time * 12) % 2 === 0
          const w = pulse ? 8 : 4
          ctx.fillStyle = pulse ? "#fff6d2" : "#ff5a12"
          ctx.fillRect(Math.round(e.x) - (w >> 1), Math.round(e.y) - 2, w, 3)
        }
        if (e.hurt > 0) {
          const spit = Math.floor(this.time * 20) % 2
          ctx.fillStyle = "#f4f4f4"
          ctx.fillRect(dx + 12 + spit, dy + 4, 1, 1)
          ctx.fillRect(dx + dw - 14 - spit, dy + 6, 1, 1)
          ctx.fillStyle = "#ffb024"
          ctx.fillRect(Math.round(e.x) + 3, dy + 3 + spit, 1, 1)
          ctx.fillRect(Math.round(e.x) - 4, dy + 7, 1, 1)
        }
        if (e.hp <= 6) {
          ctx.fillStyle = "#0c0a14"
          ctx.fillRect(dx + 18, dy + 6, 1, 3)
          ctx.fillRect(dx + dw - 20, dy + 6, 1, 3)
        }
        if (e.hp <= 3) {
          const flick = Math.floor(this.time * 10) % 2 === 0
          ctx.fillStyle = flick ? "#fff6d2" : "#ff5a12"
          ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 1, 3, 2)
          if (flick) ctx.fillRect(dx + 8, dy + 3, 1, 1)
        }
        if (this.bossAct === "drones" && fire > 0.28 && fire < 0.55) {
          ctx.fillStyle = "#ffb024"
          ctx.fillRect(dx + 14, dy + dh - 6, 3, 2)
          ctx.fillRect(dx + dw - 18, dy + dh - 6, 3, 2)
        }
      }
      if (twin && this.bossWind > 0) {
        const flick = Math.floor(this.time * 16) % 2 === 0
        ctx.fillStyle = flick ? "#fff6d0" : "#ff2a6a"
        ctx.fillRect(Math.round(e.x) - 1, dy + dh - 2, 2, 2)
      }
      if (twin && e.hurt > 0) {
        ctx.fillStyle = "#fff6d0"
        ctx.fillRect(dx + 4, dy + 6, 2, 1)
        ctx.fillRect(dx + dw - 6, dy + 6, 2, 1)
      }
      if (this.envId === "war" && e.kind !== "mega" && e.kind !== "dancer" && this.stage >= 12) {
        const low = this.stage >= 14
        ctx.fillStyle = low ? "#ff8040" : "#ffb060"
        ctx.fillRect(dx + 2, dy - 2, 1, 1)
        if (low) ctx.fillRect(dx + dw - 3, dy - 3, 1, 1)
        if (this.stage >= 13 && Math.floor(this.time * 8 + e.id) % 5 === 0) {
          ctx.fillStyle = "#ffd080"
          ctx.fillRect(dx + (dw >> 1), dy - 4, 1, 1)
        }
      }
      if (e.hurt > 0 && e.kind !== "mega") {
        ctx.fillStyle = "#f4f4f4"
        ctx.fillRect(dx + 2, dy + 2, 2, 1)
        ctx.fillRect(dx + dw - 4, dy + 3, 2, 1)
      }
      if (e.kind === "mega" && e.pattern === 4 && e.hurt > 0) {
        ctx.fillStyle = "#f4f4f4"
        ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 2, 2, 1)
        ctx.fillStyle = "#9ee7ff"
        ctx.fillRect(Math.round(e.x) - 3, Math.round(e.y), 1, 1)
        ctx.fillRect(Math.round(e.x) + 2, Math.round(e.y) + 1, 1, 1)
      }
      if (e.kind === "mega" && e.open && e.pattern === 5) {
        ctx.fillStyle = "#fff6d2"
        ctx.fillRect(Math.round(e.x) - 3, Math.round(e.y) - 1, 6, 3)
        ctx.fillStyle = "#ff5a12"
        ctx.fillRect(Math.round(e.x) - 5, Math.round(e.y), 2, 2)
        ctx.fillRect(Math.round(e.x) + 3, Math.round(e.y), 2, 2)
      } else if (e.kind === "mega" && e.open && e.pattern !== 7 && e.pattern !== 4 && e.pattern !== 3 && e.pattern !== 6 && e.pattern !== 1) {
        ctx.fillStyle = e.pattern === 6 ? "#ff40c0" : "#fff0a0"
        ctx.fillRect(Math.round(e.x) - 2, Math.round(e.y) - 1, 4, 2)
      }
      if (e.kind === "mega" && e.hpMax > 1) {
        const bw = Math.min(48, e.hpMax * 4)
        const x0 = Math.round(e.x - bw / 2)
        const queenTop = Math.max(22, Math.round(e.y - 18))
        const y0 = e.pattern === 3 ? Math.max(16, queenTop - 4) : e.pattern === 5 && this.phoenix ? 16 : e.pattern === 4 || e.pattern === 6 || e.pattern === 1 || (e.pattern === 7 && (this.stage === 30 || this.stage === 5)) ? 18 : dy - 5
        ctx.fillStyle = "#301018"
        ctx.fillRect(x0, y0, bw, 3)
        ctx.fillStyle =
          e.pattern === 6
            ? e.hp <= 2
              ? "#ff1830"
              : e.open
                ? "#ff80c0"
                : "#ff4060"
            : e.hp <= 2
              ? "#ff4040"
              : e.open
                ? "#fff0a0"
                : e.pattern === 5
              ? "#ff5a12"
            : e.pattern === 1
                  ? "#f8c820"
                  : e.pattern === 2
                    ? "#ff4040"
                    : e.pattern === 3
                      ? "#3ec8b0"
                      : "#3ee0ff"
        ctx.fillRect(x0, y0, Math.max(0, Math.round((bw * e.hp) / e.hpMax)), 3)
      }
      if (e.holding) {
        this.stamp(ctx, this.sprites.player, Math.round(e.x - 4), Math.round(e.y + 5), 8, 5)
      }
    }
    this.drawGlazeBeam(ctx)
    this.drawFrostBreath(ctx)
    this.drawWingBeam(ctx)
    if (this.stage === 20 && this.envId === "grave" && this.wave === "boss") {
      const mega = this.enemies.find((e) => e.alive && e.kind === "mega")
      if (mega) paintBossCloud(ctx, this.time, mega.x, mega.y)
    }
    for (const b of this.bullets) {
      if (!b.alive) continue
      if (b.friendly) {
        if (b.pierce) {
          this.shot(ctx, (b.x - 1) | 0, (b.y - 7) | 0, 3, 14, "#3ee0ff")
          ctx.fillStyle = "#f4f4f4"
          ctx.fillRect(b.x | 0, (b.y - 6) | 0, 1, 12)
        } else if (b.style === "spread") {
          this.shot(ctx, (b.x - 1) | 0, (b.y - 2) | 0, 2, 4, "#f8c820")
        } else if (b.style === "rapid") {
          this.shot(ctx, (b.x - 1) | 0, (b.y - 2) | 0, 2, 4, "#ff4040")
          ctx.fillStyle = "#fff0a0"
          ctx.fillRect(b.x | 0, (b.y - 1) | 0, 1, 2)
        } else {
          this.shot(ctx, (b.x | 0) - 1, (b.y - 5) | 0, 2, 6, "#3ee0ff")
          ctx.fillStyle = "#f4f4f4"
          ctx.fillRect(b.x | 0, (b.y - 4) | 0, 1, 4)
        }
      } else if (b.style === "ice") {
        this.drawIceShard(ctx, b.x, b.y, b.vx)
      } else if (b.style === "shard") {
        this.drawCrystalShard(ctx, b)
      } else if (b.style === "glacier") {
        this.drawGlacierSpike(ctx, b)
      } else if (b.style === "surge") {
        this.drawSurge(ctx, b)
      } else if (b.style === "lance") {
        const twinShot = this.wave === "boss" && this.bossPattern === 6
        this.shot(ctx, (b.x - 1) | 0, b.y | 0, 3, 10, twinShot ? "#ff2a6a" : "#3ee0ff")
        ctx.fillStyle = twinShot ? "#fff6d0" : "#f4f4f4"
        ctx.fillRect(b.x | 0, b.y | 0, 1, 8)
      } else if (b.style === "spread") {
        const twinShot = this.wave === "boss" && this.bossPattern === 6
        this.shot(ctx, (b.x - 1) | 0, b.y | 0, 2, 3, twinShot ? "#ff2a6a" : "#f8c820")
      } else if (b.style === "rapid") {
        const twinShot = this.wave === "boss" && this.bossPattern === 6
        this.shot(ctx, b.x | 0, b.y | 0, 2, 3, twinShot ? "#6a1028" : "#ff4040")
        if (twinShot) {
          ctx.fillStyle = "#ff40c0"
          ctx.fillRect(b.x | 0, b.y | 0, 1, 2)
        }
      } else if (b.style === "overload") {
        this.shot(ctx, (b.x - 2) | 0, (b.y - 8) | 0, 5, 16, "#ff4a10")
        ctx.fillStyle = "#fff6d2"
        ctx.fillRect((b.x - 1) | 0, (b.y - 7) | 0, 3, 10)
        ctx.fillStyle = "#ffb024"
        ctx.fillRect(b.x | 0, (b.y - 4) | 0, 1, 8)
      } else if (b.style === "orb" && this.wave === "boss" && this.bossPattern === 5) {
        this.drawSolarBolt(ctx, b.x, b.y, b.vx, b.vy)
      } else if (b.style === "quill") {
        this.drawQuill(ctx, b.x, b.y, b.vx, b.vy)
      } else if (b.style === "ring") {
        this.drawSolarRing(ctx, b)
      } else if (b.style === "orb") {
        ctx.fillStyle = "#1a0c08"
        ctx.fillRect((b.x - 3) | 0, (b.y - 3) | 0, 7, 7)
        this.shot(ctx, (b.x - 2) | 0, (b.y - 2) | 0, 5, 5, "#ff5a12")
        ctx.fillStyle = "#ffb024"
        ctx.fillRect((b.x - 1) | 0, (b.y - 1) | 0, 3, 3)
        ctx.fillStyle = "#fff6d2"
        ctx.fillRect(b.x | 0, b.y | 0, 1, 1)
      } else if (b.style === "magma") {
        ctx.fillStyle = "#1a0c08"
        ctx.fillRect((b.x - 2) | 0, (b.y - 4) | 0, 5, 7)
        this.shot(ctx, (b.x - 1) | 0, (b.y - 3) | 0, 3, 5, "#ff4a10")
        ctx.fillStyle = "#fff6d2"
        ctx.fillRect(b.x | 0, (b.y - 3) | 0, 1, 2)
        ctx.fillStyle = "#ffb024"
        ctx.fillRect(b.x | 0, (b.y - 1) | 0, 1, 2)
      } else if (b.style === "meteor") {
        this.drawMeteor(ctx, b.x, b.y, b.vx, b.vy)
      } else if (b.style === "plasma") {
        ctx.fillStyle = "#ff7a18"
        ctx.fillRect((b.x - 1) | 0, (b.y - 6) | 0, 2, 3)
        this.shot(ctx, (b.x - 1) | 0, (b.y - 3) | 0, 3, 6, "#ff5a12")
        ctx.fillStyle = "#fff6d2"
        ctx.fillRect(b.x | 0, (b.y - 2) | 0, 1, 4)
      } else if (b.style === "hunter") {
        const len = Math.hypot(b.vx, b.vy) || 1
        const tx = Math.round((-b.vx / len) * 5)
        const ty = Math.round((-b.vy / len) * 5)
        ctx.fillStyle = "#6a5848"
        ctx.fillRect((b.x + tx) | 0, (b.y + ty) | 0, 2, 2)
        ctx.fillStyle = "#ff7a18"
        ctx.fillRect((b.x + (tx >> 1)) | 0, (b.y + (ty >> 1)) | 0, 2, 2)
        this.shot(ctx, (b.x - 1) | 0, (b.y - 2) | 0, 3, 5, "#ff5a12")
        ctx.fillStyle = "#fff6d2"
        ctx.fillRect(b.x | 0, (b.y - 1) | 0, 1, 2)
      } else if (b.style === "acid") {
        const px = b.x | 0
        const py = b.y | 0
        const len = Math.hypot(b.vx, b.vy) || 1
        const ux = b.vx / len
        const uy = b.vy / len
        const wob = Math.floor(this.time * 9 + px) % 3
        ctx.fillStyle = "#0e2808"
        ctx.fillRect(px - 2, py - 1 + (wob === 0 ? 1 : 0), 5, 3)
        ctx.fillRect(px - 1, py - 2, 3, 5)
        ctx.fillRect(px - 3, py, 1, 2)
        ctx.fillRect(px + 3, py + (wob === 2 ? 1 : 0), 1, 2)
        ctx.fillStyle = "#5aaa20"
        ctx.fillRect(px - 1, py - 1, 3, 3)
        ctx.fillStyle = "#c6ff48"
        ctx.fillRect(px, py, 2, 1)
        ctx.fillStyle = "#f4ffb0"
        if (wob !== 1) ctx.fillRect(px + (wob === 0 ? -1 : 1), py - 1, 1, 1)
        ctx.fillStyle = "#2f6414"
        for (let i = 1; i <= 4; i++) ctx.fillRect(Math.round(px - ux * i * 3), Math.round(py - uy * i * 3), i > 2 ? 1 : 2, i === 4 ? 1 : 2)
      } else if (b.style === "stinger") {
        const len = Math.hypot(b.vx, b.vy) || 1
        const ux = b.vx / len
        const uy = b.vy / len
        const px = b.x | 0
        const py = b.y | 0
        const at = (s: number) => [px + Math.round(ux * s), py + Math.round(uy * s)] as const
        const tail = at(-4)
        const mid = at(-1)
        const tip = at(3)
        ctx.fillStyle = "#401050"
        ctx.fillRect(tail[0], tail[1], 1, 1)
        ctx.fillStyle = "#1a0624"
        ctx.fillRect(mid[0] - 1, mid[1], 3, 2)
        ctx.fillStyle = "#8a18a8"
        ctx.fillRect(px, py, 2, 2)
        ctx.fillStyle = "#ff70e0"
        ctx.fillRect(tip[0], tip[1], 1, 2)
        ctx.fillStyle = "#ffd0f4"
        ctx.fillRect(tip[0], tip[1] + 1, 1, 1)
        ctx.fillStyle = "#ff78e4"
        ctx.fillRect(tail[0] - Math.round(ux), tail[1] - Math.round(uy), 1, 1)
      } else if (b.style === "drone") {
        const px = b.x | 0
        const py = b.y | 0
        const flap = Math.round(Math.sin(this.time * 22 + px) * 2)
        const dive = b.hunt <= 0
        ctx.fillStyle = "#100814"
        ctx.fillRect(px - 5, py + flap, 4, 1)
        ctx.fillRect(px + 2, py - flap, 4, 1)
        ctx.fillRect(px - 3, py - flap, 2, 1)
        ctx.fillRect(px + 2, py + flap, 2, 1)
        ctx.fillStyle = dive ? "#ff78e4" : "#7ee8d8"
        ctx.fillRect(px - 4, py + flap, 1, 1)
        ctx.fillRect(px + 4, py - flap, 1, 1)
        ctx.fillStyle = "#241430"
        ctx.fillRect(px - 1, py - 1, 3, 4)
        ctx.fillStyle = "#4a2870"
        ctx.fillRect(px, py, 2, 2)
        ctx.fillStyle = "#d8fff6"
        ctx.fillRect(px, py, 1, 1)
        ctx.fillRect(px + 1, py + 1, 1, 1)
        ctx.fillStyle = "#3ec8b0"
        ctx.fillRect(px, py + 2, 2, 1)
      } else if (this.wave === "boss" && this.bossPattern === 6 && b.style === "pulse") {
        this.shot(ctx, (b.x - 1) | 0, b.y | 0, 2, 5, "#ff2a6a")
        ctx.fillStyle = "#fff6d0"
        ctx.fillRect(b.x | 0, (b.y + 1) | 0, 1, 2)
      } else {
        this.shot(ctx, (b.x - 1) | 0, (b.y - 3) | 0, 3, 6, "#ff4040")
        ctx.fillStyle = "#fff0a0"
        ctx.fillRect(b.x | 0, (b.y - 3) | 0, 1, 2)
      }
    }
    if (this.rescue?.alive) {
      this.stamp(ctx, this.sprites.player, Math.round(this.rescue.x - 4), Math.round(this.rescue.y - 3), 8, 6)
    }
    this.drawGem(ctx)
    this.drawCoolant(ctx)
    this.drawTractor(ctx)
    if (this.mode === "capture") {
      const boss = this.enemies.find((e) => e.id === this.captureId)
      if (boss) {
        const k = Math.min(1, this.captureT / 0.9)
        const ee = k * k
        this.drawShip(ctx, lerp(this.captureFromX, boss.x, ee), lerp(this.captureFromY, boss.y + 6, ee), false, "pulse")
      }
    } else if (this.mode !== "victory" && this.player.alive && (this.mode === "ready" || this.mode === "warp" || this.mode === "arrive" || this.player.invuln <= 0 || Math.floor(this.time * 16) % 2 === 0)) {
      let sx = this.player.x
      let sy = this.player.y
      if (this.mode === "warp" && !this.landing && !this.descent && this.warpT > 1.75 && this.warpT < 3.45) {
        const k = (this.warpT - 1.75) / 1.7
        sx += Math.sin(this.time * 64) * k
        sy += Math.cos(this.time * 51) * k * 0.5
      }
      this.drawShip(ctx, sx, sy, this.player.dual, this.weapon)
    }
    if (this.player.alive && this.mode !== "capture" && this.mode !== "victory") this.drawShield(ctx, this.player.x, this.player.y)
    this.drawPhoenixBreath(ctx)
    for (const p of this.particles) {
      if (!p.alive) continue
      if (p.kind === "shell") {
        ctx.globalAlpha = 1
        ctx.fillStyle = p.morph ? "#ffb000" : "#f4f4f4"
        ctx.fillRect(p.x | 0, p.y | 0, 1, p.big ? 3 : 2)
        ctx.fillStyle = p.burst
        ctx.fillRect(p.x | 0, (p.y + 2) | 0, 1, 1)
        continue
      }
      if (p.kind === "mote") {
        const settled = Math.hypot(p.tx - p.x, p.ty - p.y) < 1.2
        if (settled && this.prize && this.finaleT - this.prize.at > 1.15) continue
        ctx.globalAlpha = 1
        ctx.fillStyle = p.color
        const s = p.big ? 2 : 1
        ctx.fillRect(p.x | 0, p.y | 0, s, s)
        continue
      }
      ctx.globalAlpha = Math.max(0, p.life / p.max)
      ctx.fillStyle = p.color
      ctx.fillRect(p.x | 0, p.y | 0, 1, 1)
      if (p.kind === "spark") {
        ctx.globalAlpha *= 0.7
        ctx.fillRect(((p.x + p.px) / 2) | 0, ((p.y + p.py) / 2) | 0, 1, 1)
      }
    }
    ctx.globalAlpha = 1
    for (const p of this.popups) {
      if (!p.alive) continue
      ctx.globalAlpha = Math.min(1, p.life * 2)
      drawText(ctx, p.text, p.x, p.y, p.color, "center")
    }
    ctx.globalAlpha = 1
    this.drawPrize(ctx)
  }

  private drawPrize(ctx: CanvasRenderingContext2D) {
    const prize = this.prize
    if (!prize || this.mode !== "finale") return
    const age = this.finaleT - prize.at
    if (age < 0.85) return
    const k = clamp((age - 0.85) / 0.3, 0, 1)
    ctx.globalAlpha = k
    if (prize.kind === "ship") {
      const spr = this.sprites.player
      ctx.drawImage(
        spr,
        Math.round(prize.x - spr.width),
        Math.round(prize.y - spr.height + Math.sin(this.time * 3)),
        spr.width * 2,
        spr.height * 2,
      )
    } else {
      drawText(ctx, prize.word, prize.x, prize.y - 6, "#ffb000", "center", 2)
    }
    ctx.globalAlpha = 1
  }

  private drawBeams(ctx: CanvasRenderingContext2D) {
    for (const e of this.enemies) {
      if (!e.alive || !e.capture || e.state !== "dive" || e.diveDelay > 0) continue
      if (e.t < 0.36 || e.t > 0.54) continue
      const flick = Math.floor(this.time * 28) % 2 === 0
      ctx.globalAlpha = 0.35
      ctx.fillStyle = "#3ee0ff"
      ctx.fillRect(Math.round(e.x) - 4, Math.round(e.y) + 4, 8, 54)
      ctx.globalAlpha = 0.95
      ctx.fillStyle = flick ? "#f4f4f4" : "#3ee0ff"
      ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y) + 4, 2, 54)
    }
    ctx.globalAlpha = 1
  }

  private drawGem(ctx: CanvasRenderingContext2D) {
    const gem = this.gem
    if (!gem?.alive) return
    const bob = Math.sin(gem.t * 3.2) * 1.4
    const x = Math.round(gem.x)
    const y = Math.round(gem.y + bob)
    const color = this.gemColor(gem.kind)
    const pulse = 5.5 + Math.sin(this.time * 5) * 1.1
    ctx.globalAlpha = 0.35
    ctx.fillStyle = color
    ctx.fillRect(x - 4, y - 4, 9, 8)
    ctx.globalAlpha = 0.9
    const n = 12
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + this.time * 1.4
      ctx.fillRect(Math.round(x + Math.cos(a) * pulse), Math.round(y + Math.sin(a) * (pulse * 0.82)), 1, 1)
    }
    ctx.globalAlpha = 0.45
    ctx.fillRect(x - 3, y - 3, 7, 6)
    ctx.globalAlpha = 1
    ctx.fillStyle = "#120814"
    ctx.fillRect(x - 4, y - 4, 8, 7)
    drawText(ctx, gemMark(gem.kind), x + 1, y - 2, "#f4f4f4", "center")
  }

  private drawCoolant(ctx: CanvasRenderingContext2D) {
    const drop = this.coolant
    if (!drop?.alive) return
    const x = Math.round(drop.x)
    const y = Math.round(drop.y + Math.sin(drop.t * 5) * 1)
    ctx.fillStyle = "#1a4060"
    ctx.fillRect(x - 3, y - 2, 7, 5)
    ctx.fillStyle = "#7ee0ff"
    ctx.fillRect(x - 1, y - 1, 3, 3)
    drawText(ctx, "C", x + 1, y - 2, "#f4f4f4", "center")
  }

  private drawShield(ctx: CanvasRenderingContext2D, x: number, y: number) {
    if (this.shieldT <= 0) return
    if (this.shieldT < 1.4 && this.shieldFlash <= 0 && Math.floor(this.time * 14) % 2 === 0) return
    const rx = this.player.dual ? 18 : 12
    const ry = 9
    ctx.fillStyle = this.shieldFlash > 0 ? "#f4f4f4" : "#3ee0ff"
    const n = 14
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + this.time * 1.7
      ctx.fillRect(Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * ry), 1, 1)
    }
    if (this.tractorT > 0) this.drawDish(ctx, x, y)
  }

  private drawTractor(ctx: CanvasRenderingContext2D) {
    if (this.tractorT <= 0 || !this.player.alive || this.mode === "capture") return
    if (this.shieldT <= 0) this.drawDish(ctx, this.player.x, this.player.y)
    const gem = this.gem
    if (!gem?.alive) return
    ctx.fillStyle = Math.floor(this.time * 14) % 2 === 0 ? "#4a74ff" : "#3ee0ff"
    const steps = 7
    for (let i = 1; i < steps; i++) {
      if (i % 2 === 0) continue
      const t = i / steps
      ctx.fillRect(Math.round(lerp(this.player.x, gem.x, t)), Math.round(lerp(this.player.y - 8, gem.y, t)), 1, 1)
    }
  }

  private drawDish(ctx: CanvasRenderingContext2D, x: number, y: number) {
    const tip = Math.round(y) - 8
    ctx.fillStyle = "#4a74ff"
    ctx.fillRect(Math.round(x) - 3, tip, 1, 1)
    ctx.fillRect(Math.round(x) + 2, tip, 1, 1)
    ctx.fillStyle = "#3ee0ff"
    ctx.fillRect(Math.round(x) - 1, tip - 1, 2, 1)
  }

  private drawSinkShip(ctx: CanvasRenderingContext2D, x: number, y: number) {
    const trail = this.swallowTrail
    for (let i = 0; i < trail.length; i++) {
      const p = trail[i]
      if (!p) continue
      ctx.globalAlpha = (i + 1) / (trail.length + 1)
      ctx.fillStyle = i % 2 === 0 ? "#fff6d0" : "#ffb040"
      ctx.fillRect((p.x - 1) | 0, p.y | 0, i > trail.length - 4 ? 3 : 2, 1)
      if (i > trail.length - 3) ctx.fillRect(p.x | 0, (p.y + 1) | 0, 1, 2)
    }
    ctx.globalAlpha = 1
    if (this.swallowed || this.shipScale < 0.12) return
    const spr = this.sprites.player
    const w = Math.max(1, Math.round(spr.width * this.shipScale))
    const h = Math.max(1, Math.round(spr.height * this.shipScale))
    ctx.save()
    ctx.translate(Math.round(x), Math.round(y))
    ctx.rotate(this.shipSpin)
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(spr, -Math.round(w / 2), -Math.round(h / 2), w, h)
    ctx.fillStyle = "#f4f4f4"
    ctx.fillRect(-1, -Math.round(h / 2) - 2, 2, 1)
    if (this.shipScale > 0.55) {
      ctx.fillStyle = "#ffb040"
      ctx.fillRect(-1, Math.round(h / 2) - 1, 2, 2)
    }
    ctx.restore()
  }

  private drawShip(ctx: CanvasRenderingContext2D, x: number, y: number, dual: boolean, weapon: Weapon = "pulse") {
    if (this.mode === "warp" && this.descent) {
      this.drawSinkShip(ctx, x, y)
      return
    }
    const spr =
      weapon === "spread" ? this.sprites.spread : weapon === "lance" ? this.sprites.lance : weapon === "rapid" ? this.sprites.rapid : this.sprites.player
    const flick = Math.floor(this.time * 16) % 3
    const flame = weapon === "spread" ? "#f8c820" : weapon === "lance" ? "#3ee0ff" : weapon === "rapid" ? "#ff4040" : "#ffb000"
    const lean = this.reduced ? 0 : clamp(Math.round(this.vx / 80), -1, 1)
    const drawOne = (cx: number) => {
      const px = Math.round(cx + lean - spr.width / 2)
      const py = Math.round(y - spr.height / 2)
      const ink = this.inkOf(spr)
      ctx.drawImage(ink, px, py - 2, spr.width, spr.height)
      ctx.drawImage(ink, px, py + 2, spr.width, spr.height)
      ctx.drawImage(ink, px - 2, py, spr.width, spr.height)
      ctx.drawImage(ink, px + 2, py, spr.width, spr.height)
      this.stamp(ctx, spr, px, py, spr.width, spr.height)
      if (!this.reduced) {
        const len = 1 + flick
        const mid = px + Math.floor(spr.width / 2)
        ctx.fillStyle = flame
        ctx.fillRect(mid, py + spr.height - 1, 1, len)
        ctx.fillStyle = "#f4f4f4"
        ctx.fillRect(mid, py + spr.height - 1, 1, 1)
      }
    }
    const gap = spr.width > 9 ? 8 : 7
    if (dual) {
      drawOne(x - gap)
      drawOne(x + gap)
    } else {
      drawOne(x)
    }
    if (this.mode === "warp" && this.starPush > 1.4 && this.player.alive) {
      const trail = Math.min(22, Math.round(this.starPush * 1.2))
      const guns = dual ? [x - gap, x + gap] : [x]
      for (const gx of guns) {
        ctx.fillStyle = "#3ee0ff"
        ctx.fillRect(Math.round(gx) - 1, Math.round(y) + 2, 2, trail)
        ctx.fillStyle = "#f4f4f4"
        ctx.fillRect(Math.round(gx), Math.round(y) + 2, 1, Math.max(2, trail - 3))
      }
    }
    if (this.muzzle > 0 && this.player.alive && weapon === this.weapon) {
      ctx.fillStyle = "#f4f4f4"
      const nose = Math.round(y - spr.height / 2) - 3
      const guns = dual ? [x - gap, x + gap] : [x]
      for (const gx of guns) {
        ctx.fillRect(Math.round(gx) - 1, nose, 2, 2)
        ctx.fillStyle = flame
        ctx.fillRect(Math.round(gx), nose - 1, 1, 1)
        ctx.fillStyle = "#f4f4f4"
      }
    }
  }

  private stampFacing(ctx: CanvasRenderingContext2D, spr: HTMLCanvasElement, x: number, y: number, w: number, h: number, face: number, aim = 0) {
    const ink = this.inkOf(spr)
    ctx.save()
    ctx.imageSmoothingEnabled = false
    ctx.translate(x + w / 2, y + h / 2)
    if (face < 0) ctx.scale(-1, 1)
    if (aim) ctx.rotate(aim)
    ctx.translate(-w / 2, -h / 2)
    x = 0
    y = 0
    ctx.drawImage(ink, x - 1, y - 1, w, h)
    ctx.drawImage(ink, x + 1, y - 1, w, h)
    ctx.drawImage(ink, x - 1, y + 1, w, h)
    ctx.drawImage(ink, x + 1, y + 1, w, h)
    ctx.drawImage(spr, x, y, w, h)
    ctx.restore()
  }

  private phoenixSide() {
    return this.bossAimX >= W / 2 ? 1 : -1
  }

  private phoenixWing(e: Enemy, side: number) {
    return { x: e.x + side * 46, y: e.y - 18 }
  }

  private dragonMouth(e: Enemy) {
    if (this.phoenix) {
      const chest = this.bossAct === "nova" || this.bossAct === "barrage"
      const head = chest ? 58 : 60
      const sy = chest ? 54 : 40
      return { x: e.x + head - 60, y: e.y + sy - 60, aim: 0 }
    }
    const chest = this.bossAct === "nova"
    const head = chest ? 38 : 37
    const sy = chest ? 26 : 14
    const dw = 76 * 2
    const dh = 52 * 2
    return { x: e.x + head * 2 + 1 - dw / 2, y: e.y + sy * 2 + 1 - dh / 2, aim: 0 }
  }

  private dragonFlame(e: Enemy, k: number) {
    const side = this.phoenixSide()
    const tip = this.phoenixWing(e, side)
    const sweep = k < 0.32 ? 0 : clamp((k - 0.32) / 0.42, 0, 1)
    const lane = lerp(tip.x + side * 10, clamp(this.bossAimX, 18, W - 18), 0.35 + sweep * 0.65)
    return { lane, half: 8, y0: tip.y, y1: 176, depth: sweep, dir: side, safe: side > 0 ? 24 : W - 24 }
  }

  private trimPhoenixSkirt(spr: HTMLCanvasElement) {
    const hit = this.phoenixFeathers.get(spr)
    if (hit) return hit
    const w = spr.width
    const h = spr.height
    const g = spr.getContext("2d")
    const blank = { canvas: spr, tips: [] as { x: number; y: number; dx: number; dy: number; len: number; hot: boolean; seed: number }[] }
    if (!g || w < 8) {
      this.phoenixFeathers.set(spr, blank)
      return blank
    }
    const src = g.getImageData(0, 0, w, h)
    const data = src.data
    const opaque = (x: number, y: number) => data[(y * w + x) * 4 + 3] > 20
    const raised = spr === this.phoenixUp
    const ycut = raised ? 68 : 72
    const yskirt = raised ? 74 : 76
    const tailLo = 44
    const tailHi = 75
    const lows: number[] = []
    for (let x = 0; x < w; x++) {
      let last = 0
      for (let y = 0; y < ycut; y++) if (opaque(x, y)) last = y
      lows.push(last)
    }
    const hem = lows.slice()
    for (let x = 0; x < w; x++) {
      const window: number[] = []
      for (let i = Math.max(0, x - 2); i < Math.min(w, x + 3); i++) window.push(lows[i])
      window.sort((a, b) => a - b)
      hem[x] = window[window.length >> 1]
    }
    const out = document.createElement("canvas")
    out.width = w
    out.height = h
    const og = out.getContext("2d")
    if (!og) return blank
    og.imageSmoothingEnabled = false
    const img = og.createImageData(w, h)
    const dst = img.data
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        if (data[i + 3] < 16) continue
        if (y >= ycut - 6 && y < yskirt && (x < tailLo - 4 || x > tailHi + 4) && y > hem[x] + 1) continue
        dst[i] = data[i]
        dst[i + 1] = data[i + 1]
        dst[i + 2] = data[i + 2]
        dst[i + 3] = data[i + 3]
      }
    }
    const raw: { x: number; y: number }[] = []
    for (let x = 2; x < w - 2; x++) {
      if (x >= 40 && x <= 80) continue
      const y = hem[x]
      if (y < hem[x - 1] || y < hem[x + 1] || y <= hem[x - 2] || y < hem[x + 2] - 1) continue
      raw.push({ x, y })
    }
    const tips: { x: number; y: number; dx: number; dy: number; len: number; hot: boolean; seed: number }[] = []
    for (const point of raw) {
      const prev = tips[tips.length - 1]
      if (prev && Math.abs(prev.x - point.x) < 4) {
        if (point.y > prev.y) tips[tips.length - 1] = { ...prev, x: point.x, y: point.y }
        continue
      }
      const side = point.x < 60 ? -1 : 1
      const outward = hem[Math.min(w - 1, Math.max(0, point.x + side * 2))]
      const dy = outward < point.y - 1 ? -1 : outward > point.y + 1 ? 1 : 0
      const hot = Math.abs(point.x - 60) > 36
      tips.push({ x: point.x, y: point.y, dx: side, dy, len: 1, hot, seed: point.x * 0.17 + point.y * 0.05 })
    }
    og.putImageData(img, 0, 0)
    const packed = { canvas: out, tips }
    this.phoenixFeathers.set(spr, packed)
    return packed
  }

  private drawSolarCharge(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    k: number,
    tips: { x: number; y: number; dx: number; dy: number; seed: number }[],
  ) {
    const glow = k / 0.4
    for (const tip of tips) {
      const hot = Math.floor(this.time * 14 + tip.seed) % 2 === 0
      ctx.fillStyle = hot ? "#fffef2" : "#ffe566"
      ctx.fillRect(x + tip.x, y + tip.y, 1, 1)
      ctx.fillRect(x + tip.x + Math.round(tip.dx * 2), y + tip.y + Math.round(tip.dy * 2), 1, 1)
      ctx.fillStyle = "#ff9a1e"
      ctx.fillRect(x + tip.x + Math.round(tip.dx), y + tip.y + Math.round(tip.dy), 1, 1)
    }
    for (let i = 0; i < 7; i++) {
      for (const side of [-1, 1]) {
        const tipX = x + 60 + side * 46
        const tipY = y + 42
        const ang = i * 1.35 + side
        const rad = (1 - Math.min(1, glow)) * (8 + (i % 3) * 5)
        const ex = Math.round(tipX + Math.cos(ang + this.time * 2) * rad)
        const ey = Math.round(tipY + Math.sin(ang) * rad * 0.55 + (1 - glow) * 8)
        ctx.globalAlpha = 0.35 + glow * 0.65
        ctx.fillStyle = i % 2 === 0 ? "#fff3b0" : "#ff9a1e"
        ctx.fillRect(ex, ey, 1, 1)
      }
    }
    ctx.globalAlpha = 1
  }

  private drawSolarBolt(ctx: CanvasRenderingContext2D, x: number, y: number, vx: number, vy: number) {
    const len = Math.hypot(vx, vy) || 1
    const ux = vx / len
    const uy = vy / len
    const px = -uy
    const py = ux
    const fx = Math.round(x)
    const fy = Math.round(y)
    const put = (s: number, o: number, color: string) => {
      ctx.fillStyle = color
      ctx.fillRect(fx + Math.round(ux * s + px * o), fy + Math.round(uy * s + py * o), 1, 1)
    }
    put(-5, 0, "#9a1810")
    put(-4, 0, "#ff6a18")
    put(-3, -1, "#ff9a1e")
    put(-3, 0, "#ffd24a")
    put(-3, 1, "#ff9a1e")
    put(-2, -2, "#c42812")
    put(-2, -1, "#ffd24a")
    put(-2, 0, "#ffe566")
    put(-2, 1, "#ffd24a")
    put(-2, 2, "#c42812")
    put(-1, -2, "#ff9a1e")
    put(-1, -1, "#ffe566")
    put(-1, 0, "#fffef2")
    put(-1, 1, "#ffe566")
    put(-1, 2, "#ff9a1e")
    put(0, -3, "#ff6a18")
    put(0, -2, "#ffd24a")
    put(0, -1, "#fffef2")
    put(0, 0, "#fffef2")
    put(0, 1, "#fffef2")
    put(0, 2, "#ffd24a")
    put(0, 3, "#ff6a18")
    put(1, -2, "#ff9a1e")
    put(1, -1, "#ffe566")
    put(1, 0, "#fffef2")
    put(1, 1, "#ffe566")
    put(1, 2, "#ff9a1e")
    put(2, -1, "#ffd24a")
    put(2, 0, "#ffe566")
    put(2, 1, "#ffd24a")
    put(3, 0, "#fffef2")
  }

  private drawQuill(ctx: CanvasRenderingContext2D, x: number, y: number, vx: number, vy: number) {
    const len = Math.hypot(vx, vy) || 1
    const ux = vx / len
    const uy = vy / len
    const px = -uy
    const py = ux
    const fx = Math.round(x)
    const fy = Math.round(y)
    const flick = Math.floor(this.time * 12 + fx) % 2
    const put = (s: number, o: number, color: string) => {
      ctx.fillStyle = color
      ctx.fillRect(fx + Math.round(ux * s + px * o), fy + Math.round(uy * s + py * o), 1, 1)
    }
    put(-7, 0, flick ? "#6a100c" : "#3a0808")
    put(-6, 0, "#9a1810")
    put(-5, flick ? 1 : -1, "#c42812")
    put(-4, 0, "#ff6a18")
    put(-3, 0, "#9a1810")
    put(-2, -1, "#c42812")
    put(-2, 0, "#ff6a18")
    put(-2, 1, "#c42812")
    put(-1, -1, "#ff6a18")
    put(-1, 0, "#ff9a1e")
    put(-1, 1, "#ff6a18")
    put(0, -2, "#9a1810")
    put(0, -1, "#ff6a18")
    put(0, 0, "#ffd24a")
    put(0, 1, "#ff6a18")
    put(0, 2, "#9a1810")
    put(1, -2, "#c42812")
    put(1, -1, "#ff9a1e")
    put(1, 0, "#fff3b0")
    put(1, 1, "#ff9a1e")
    put(1, 2, "#c42812")
    put(2, -2, "#9a1810")
    put(2, -1, "#ff6a18")
    put(2, 0, "#ffd24a")
    put(2, 1, "#ff6a18")
    put(2, 2, "#9a1810")
    put(3, -1, "#ff9a1e")
    put(3, 0, "#fff6c8")
    put(3, 1, "#ff9a1e")
    put(4, 0, "#fff3b0")
    put(5, 0, "#fffef2")
    if (flick) put(-6, 2, "#ffc83a")
  }

  private drawSolarCore(ctx: CanvasRenderingContext2D, x: number, y: number, k: number) {
    const grow = clamp(k / 0.2, 0, 1)
    const flash = k > 0.16
    const cx = x + 60
    const cy = y + 58
    const rings = [8, 12, 16]
    for (const rad of rings) {
      if (grow < (rad - 6) / 12) continue
      const n = rad * 2
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + this.time * 1.6
        if (i % 2 === 0) continue
        ctx.fillStyle = i % 4 === 1 ? "#fff6c8" : "#ffc83a"
        ctx.fillRect(Math.round(cx + Math.cos(a) * rad), Math.round(cy + Math.sin(a) * rad * 0.72), 1, 1)
      }
    }
    const rad = 3 + Math.round(grow * 3)
    for (let oy = -rad; oy <= rad; oy++) {
      for (let ox = -rad; ox <= rad; ox++) {
        const d = Math.hypot(ox, oy)
        if (d > rad) continue
        ctx.fillStyle = flash || d < 1.4 ? "#fffef2" : d < rad * 0.65 ? "#ffe566" : "#ff9a1e"
        ctx.fillRect(cx + ox, cy + oy, 1, 1)
      }
    }
    if (flash) {
      ctx.fillStyle = "#fffef2"
      ctx.fillRect(cx - 8, cy, 3, 1)
      ctx.fillRect(cx + 6, cy, 3, 1)
      ctx.fillRect(cx, cy - 7, 1, 3)
      ctx.fillRect(cx, cy + 5, 1, 3)
      ctx.fillStyle = "#fff6c8"
      ctx.fillRect(cx - 2, cy - 1, 5, 3)
    }
  }

  private drawSolarRing(ctx: CanvasRenderingContext2D, b: Bullet) {
    const rx = b.hunt
    if (rx < 4) return
    const scale = 0.92
    const circ = Math.max(48, Math.ceil(Math.PI * 2 * rx))
    const tick = Math.floor(this.time * 9)
    for (let i = 0; i < circ; i++) {
      const a = (i / circ) * Math.PI * 2
      const d = Math.atan2(Math.sin(a - b.arc), Math.cos(a - b.arc))
      const ad = Math.abs(d)
      if (ad < b.wide) continue
      const lip = ad < b.wide + 0.12
      const c = Math.cos(a)
      const s = Math.sin(a)
      const n = (i * 17 + tick * 3) % 7
      const put = (rad: number, color: string) => {
        ctx.fillStyle = color
        ctx.fillRect(Math.round(b.x + c * rad), Math.round(b.y + s * rad * scale), 1, 1)
      }
      if (lip) {
        put(rx - 2, "#fffef2")
        put(rx - 1, "#fff6c8")
        put(rx, "#fffef2")
        put(rx + 1, "#ffe566")
        put(rx + 2, "#fff6c8")
        continue
      }
      put(rx - 2, n === 0 ? "#fffef2" : "#ffe566")
      put(rx - 1, "#ffd24a")
      put(rx, n % 2 === 0 ? "#ff9a1e" : "#ff6a18")
      put(rx + 1, "#c42812")
      if (n !== 1 && n !== 4) put(rx + 2, n > 4 ? "#ff6a18" : "#9a1810")
      if (n === 2) put(rx + 4, "#fff3b0")
    }
  }

  private flickerFeatherTips(
    ctx: CanvasRenderingContext2D,
    ox: number,
    oy: number,
    tips: { x: number; y: number; dx: number; dy: number; len: number; hot: boolean; seed: number }[],
    spread: boolean,
  ) {
    const tick = Math.floor(this.time * 10)
    for (const tip of tips) {
      const on = Math.sin(this.time * 9 + tip.seed) > 0.05
      if (!on && !tip.hot) continue
      const x = Math.round(ox + tip.x)
      const y = Math.round(oy + tip.y)
      ctx.fillStyle = tip.hot ? "#fffef2" : "#ffe566"
      ctx.fillRect(x, y, 1, 1)
      if (tip.hot && on) {
        ctx.fillStyle = "#ffd24a"
        ctx.fillRect(x + tip.dx, y + tip.dy, 1, 1)
      }
      if (!spread || !tip.hot || tick % 3 !== Math.abs(Math.round(tip.seed * 2)) % 3) continue
      ctx.fillStyle = tick % 2 === 0 ? "#fffef2" : "#ff9a1e"
      ctx.fillRect(x + tip.dx * 2, y + tip.dy * 2, 1, 1)
    }
  }

  private phoenixBeak(e: Enemy) {
    return { x: e.x, y: e.y - 12 }
  }

  private paintBeakWarn(ctx: CanvasRenderingContext2D, x: number, y: number, k: number) {
    const ix = Math.round(x)
    const iy = Math.round(y)
    const tick = Math.floor(this.time * 18)
    const tip = 2 + (k > 0.18 ? 1 : 0)
    ctx.fillStyle = "#fffef2"
    ctx.fillRect(ix, iy, 1, 1)
    ctx.fillStyle = "#ffe566"
    ctx.fillRect(ix - 1, iy + 1, 1, 1)
    ctx.fillRect(ix + 1, iy + 1, 1, 1)
    ctx.fillStyle = "#ffd24a"
    ctx.fillRect(ix, iy + 1, 1, 1)
    ctx.fillStyle = tick % 2 === 0 ? "#fffef2" : "#ff9a1e"
    ctx.fillRect(ix, iy + tip, 1, 1)
    if (tick % 3 !== 0) return
    ctx.fillStyle = "#ffd24a"
    ctx.fillRect(ix - 2, iy, 1, 1)
    ctx.fillRect(ix + 2, iy, 1, 1)
  }

  private drawPhoenixBreath(ctx: CanvasRenderingContext2D) {
    if (this.bossPattern !== 5 || this.wave !== "boss") return
    const e = this.enemies.find((en) => en.alive && en.pattern === 5)
    const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 0
    if (!e || this.mode !== "playing" || this.bossActDur <= 0 || this.bossFall > 0) return
    const charging =
      (this.bossAct === "flare" && k > 0.08 && k < 0.28) ||
      (this.bossAct === "nova" && k > 0.08 && k < 0.28) ||
      (this.bossAct === "barrage" && k > 0.08 && k < 0.26)
    if (!charging) return
    if (this.bossAct === "flare") {
      this.paintWingSolar(ctx, e, -1)
      this.paintWingSolar(ctx, e, 1)
      return
    }
    this.paintBeakWarn(ctx, this.phoenixBeak(e).x, this.phoenixBeak(e).y, k)
    if (this.bossAct !== "barrage") return
    this.paintWingSolar(ctx, e, -1)
    this.paintWingSolar(ctx, e, 1)
  }

  private paintWingSolar(ctx: CanvasRenderingContext2D, e: Enemy, side: number) {
    const tip = this.phoenixWing(e, side)
    const tick = Math.floor(this.time * 14)
    const x = Math.round(tip.x)
    const y = Math.round(tip.y)
    ctx.fillStyle = "#fffef2"
    ctx.fillRect(x, y, 1, 1)
    ctx.fillStyle = "#ffd24a"
    ctx.fillRect(x + side, y + 1, 1, 1)
    if (tick % 2 === 0) {
      ctx.fillStyle = "#ffe566"
      ctx.fillRect(x + side * 2, y, 1, 1)
    }
    if (tick % 4 !== 0) return
    ctx.fillStyle = "#fffef2"
    ctx.fillRect(x + side, y - 2, 1, 1)
    ctx.fillStyle = "#ff9a1e"
    ctx.fillRect(x - side, y + 2, 1, 1)
  }

  private dragonJaw(e: Enemy, k: number) {
    const reach = k < 0.4 ? 0 : k < 0.58 ? (k - 0.4) / 0.18 : k < 0.76 ? 1 - (k - 0.58) / 0.18 : 0
    const mouth = this.dragonMouth(e)
    return {
      x: lerp(mouth.x, this.bossAimX, clamp(reach, 0, 1)),
      y: lerp(mouth.y, 158, clamp(reach, 0, 1)),
      reach: clamp(reach, 0, 1),
      mouthX: mouth.x,
      mouthY: mouth.y,
    }
  }

  private drawDragonTell(_ctx: CanvasRenderingContext2D) {
    return
  }

  private drawFlare(ctx: CanvasRenderingContext2D) {
    if (this.bossPattern === 5) return
    if (this.wave !== "boss" || this.bossAct !== "flare" || this.bossActDur <= 0) return
    const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
    const solar = this.bossPattern === 5
    const x = Math.round(solar ? this.bossLane : this.bossAimX)
    if (k < 0.56) {
      const on = Math.floor(this.time * 14) % 2 === 0
      ctx.fillStyle = on ? "#ffb000" : "#6a3010"
      if (solar) {
        ctx.fillRect(x - 8, 18, 1, 148)
        ctx.fillRect(x + 8, 18, 1, 148)
      } else {
        ctx.fillRect(x - 20, 148, 3, 3)
        ctx.fillRect(x + 16, 148, 3, 3)
      }
      return
    }
    if (k < 0.7 && solar) {
      ctx.fillStyle = Math.floor(this.time * 20) % 2 === 0 ? "#ff8040" : "#fff0a0"
      ctx.fillRect(x - 6, 22, 12, 146)
    }
  }

  private drawCoreFire(ctx: CanvasRenderingContext2D) {
    if (this.bossPattern !== 7 || this.wave !== "boss" || this.bossFall > 0 || this.mode !== "playing") return
    const act = this.bossAct
    if (act !== "cannons" && act !== "barrage" && act !== "overload" && act !== "dive" && act !== "meteor") return
    if (this.bossActDur <= 0) return
    const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
    const blink = Math.floor(this.time * 12) % 2 === 0
    if (act === "cannons" && k < 0.28) return
    if (act === "cannons" && k < 0.5) {
      const x = Math.round(this.bossX)
      ctx.fillStyle = blink ? "#fff6d2" : "#ff5a12"
      ctx.fillRect(x - 28, Math.round(this.bossY) + 10, 3, 2)
      ctx.fillRect(x + 24, Math.round(this.bossY) + 10, 3, 2)
      return
    }
    if (act === "cannons") {
      const x = Math.round(this.bossX)
      ctx.fillStyle = "#fff6d2"
      if (k < 0.62) ctx.fillRect(x - 28, Math.round(this.bossY) + 12, 2, 3)
      else ctx.fillRect(x + 24, Math.round(this.bossY) + 12, 2, 3)
      return
    }
    if (act === "barrage" && k >= 0.32 && k < 0.52) {
      const x = Math.round(this.bossX)
      const y = Math.round(this.bossY) + 8
      const phase = this.enemies.find((e) => e.alive && e.kind === "mega")
      const radial = !!phase && phase.hpMax > 0 && phase.hp / phase.hpMax <= 0.3
      const charge = clamp((k - 0.32) / 0.2, 0, 1)
      const w = 2 + Math.round(charge * (radial ? 6 : 3))
      ctx.fillStyle = blink ? "#fff6d2" : "#ff5a12"
      ctx.fillRect(x - (w >> 1), y - 6, w, 3)
      ctx.fillStyle = blink ? "#ffb024" : "#3a1408"
      const marks = radial ? [-22, -8, 8, 22] : [-24, -8, 8, 24]
      for (const dx of marks) ctx.fillRect(x + Math.round(dx * 0.25), y, 2, 2)
      ctx.fillStyle = "#7ee0ff"
      ctx.fillRect(x - 3, 154, 6, 2)
      return
    }
    if (act === "overload" && k >= 0.34 && k < 0.58) {
      const lane = Math.round(this.overloadLane)
      const charge = clamp((k - 0.34) / 0.24, 0, 1)
      ctx.fillStyle = blink ? "#ffb024" : "#3a1408"
      for (let y = 44; y < 148; y += 6) ctx.fillRect(lane, y, 1, 1)
      ctx.fillStyle = "#7ee0ff"
      ctx.fillRect(lane - 6, 150, 2, 3)
      ctx.fillRect(lane + 4, 150, 2, 3)
      const w = 2 + Math.round(charge * 4)
      ctx.fillStyle = blink ? "#fff6d2" : "#ff5a12"
      ctx.fillRect(Math.round(this.bossX) - (w >> 1), Math.round(this.bossY) - 2, w, 3)
    }
    if (act === "dive" && k < 0.64) {
      const locked = Math.round(this.bossAimX)
      const x = k < 0.46 ? locked : Math.round(this.bossX)
      const charging = k >= 0.46
      ctx.fillStyle = blink ? (charging ? "#fff6d2" : "#ffb024") : "#3a1408"
      const top = charging ? Math.round(this.bossY) + 16 : 42
      for (let y = top; y < 150; y += charging ? 4 : 6) ctx.fillRect(x, y, 1, charging ? 2 : 1)
      ctx.fillStyle = "#7ee0ff"
      ctx.fillRect(x - 6, 98, 2, 2)
      ctx.fillRect(x + 4, 98, 2, 2)
      if (charging) {
        ctx.fillStyle = blink ? "#fff6d2" : "#ff5a12"
        ctx.fillRect(x - 1, Math.round(this.bossY) + 12, 3, 3)
      }
    }
    if (act === "meteor" && k < 0.46) {
      const x = Math.round(this.bossX)
      const y = 90
      const charge = clamp(k / 0.46, 0, 1)
      const w = 2 + Math.round(charge * 4)
      ctx.fillStyle = blink ? "#fff6d2" : "#ff5a12"
      ctx.fillRect(x - (w >> 1), y, w, 3)
      ctx.fillStyle = "#ffb024"
      const spin = Math.floor(this.time * 8) % 4
      const bits = [
        [x - 4, y - 2],
        [x + 3, y - 1],
        [x - 3, y + 3],
        [x + 2, y + 3],
      ]
      const bit = bits[spin]!
      ctx.fillRect(bit[0], bit[1], 2, 2)
    }
  }

  private drawRift(ctx: CanvasRenderingContext2D) {
    if (this.bossPattern !== 7 || this.wave !== "boss" || this.bossAct !== "rift" || this.bossActDur <= 0) return
    const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
    if (k < 0.22 || k > 0.7) return
    const cols = [18, 42, 66, 94, 118, 142]
    if (k < 0.48) {
      const blink = Math.floor(this.time * 10) % 2 === 0
      cols.forEach((x) => {
        if (Math.abs(x - this.riftGap) < 22) return
        ctx.fillStyle = blink ? "#ffb024" : "#4a2010"
        for (let y = 148; y < 166; y += 4) ctx.fillRect(x, y, 1, 2)
      })
      ctx.fillStyle = "#7ee0ff"
      ctx.fillRect(Math.round(this.riftGap) - 1, 162, 3, 2)
      return
    }
    ctx.fillStyle = "#fff6d2"
    cols.forEach((x) => {
      if (Math.abs(x - this.riftGap) < 22) return
      ctx.fillRect(x, 36, 1, 2)
    })
  }

  private drawLeviathan(
    ctx: CanvasRenderingContext2D,
    hx: number,
    hy: number,
    flags: { hurt: boolean; open: boolean; jaw: boolean; cracks: boolean; shatter: number },
  ) {
    const spr = this.leviathan
    if (spr) {
      const headX = 134
      const headY = 34
      const shatter = flags.shatter
      const live = shatter <= 0
      const bob = live ? Math.round(Math.sin(this.leviClock * 1.05)) : Math.round(shatter * 6)
      const sway = live ? Math.round(Math.sin(this.leviClock * 0.62)) : 0
      const y0 = Math.round(hy) - headY + bob
      const x0 = -headX + sway
      ctx.save()
      ctx.imageSmoothingEnabled = false
      if (flags.hurt && live) ctx.globalAlpha = 0.92
      if (shatter > 0.72) ctx.globalAlpha = 0.35
      ctx.translate(Math.round(hx), 0)
      const flip = this.bossAct === "breath" ? this.frostFace : hx < W * 0.45
      if (flip) ctx.scale(-1, 1)
      ctx.drawImage(spr, x0, y0)
      if (live && flags.jaw) {
        ctx.fillStyle = "#d8f4ff"
        ctx.fillRect(x0 + 122, y0 + 46, 2, 2)
        ctx.fillStyle = "#7ee8ff"
        ctx.fillRect(x0 + 121, y0 + 48, 1, 1)
        ctx.fillRect(x0 + 124, y0 + 48, 1, 1)
      }
      const ex = x0 + 119
      const ey = y0 + 29
      if (live && this.leviClock % 4.6 < 0.1) {
        ctx.fillStyle = "#8fb4cc"
        ctx.fillRect(ex, ey, 3, 2)
      } else if (live) {
        const pulse = 0.5 + 0.5 * Math.sin(this.leviClock * 2.2)
        const charging = (this.bossAct === "shard" || this.bossAct === "glacier" || this.bossAct === "breath" || this.bossAct === "surge") && this.bossPose === "attack"
        ctx.fillStyle = charging || pulse > 0.72 ? "#f4fcff" : "#3ad4ff"
        ctx.fillRect(ex, ey, charging ? 3 : 2, 2)
        if (charging) {
          ctx.fillStyle = "#7ee8ff"
          ctx.fillRect(ex - 1, ey + 2, 4, 1)
        }
      }
      const glints: [number, number][] = [
        [36, 18],
        [70, 19],
        [10, 16],
        [62, 27],
      ]
      if (live) {
        for (let i = 0; i < glints.length; i++) {
          if (Math.floor(this.leviClock * 1.6 + i * 1.7) % 7 !== 0) continue
          const spot = glints[i]!
          ctx.fillStyle = "#f4fcff"
          ctx.fillRect(x0 + spot[0], y0 + spot[1], 1, 1)
        }
      }
      if (flags.hurt && live) {
        ctx.fillStyle = "#f4fcff"
        ctx.fillRect(x0 + 104, y0 + 32, 1, 2)
        ctx.fillRect(x0 + 96, y0 + 38, 2, 1)
      }
      ctx.restore()
      if (shatter > 0.15) {
        const bits = ["#f4fcff", "#9ee7ff", "#2f5fd0", "#16306a"]
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8 + this.leviClock
          ctx.fillStyle = bits[i % bits.length] ?? "#9ee7ff"
          ctx.fillRect(Math.round(hx + Math.cos(a) * (8 + shatter * 18)), Math.round(hy + Math.sin(a) * (6 + shatter * 14)), 2, 2)
        }
      }
      return
    }
    const phase = this.leviClock * 1.15
    const dir = hx < W * 0.45 ? 1 : -1
    const reach = Math.min(88, dir < 0 ? hx - 14 : W - 14 - hx)
    const samples = 34
    const pts: { x: number; y: number }[] = []
    for (let i = 0; i <= samples; i++) {
      const t = i / samples
      const along = 1 - t
      const x = hx + dir * (6 + along * Math.max(28, reach))
      const y = hy + 10 + Math.sin(phase * 0.75 + along * 5.2) * (10 + along * 14) + along * 4
      pts.push({ x: clamp(x, 8, W - 8), y: clamp(y, 20, 122) })
    }
    const shatter = flags.shatter
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!
      const b = pts[i + 1]!
      const ang = Math.atan2(b.y - a.y, b.x - a.x)
      let nx = Math.cos(ang - Math.PI / 2)
      let ny = Math.sin(ang - Math.PI / 2)
      if (ny > 0) {
        nx = -nx
        ny = -ny
      }
      const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y)))
      const t = i / (pts.length - 1)
      if (shatter > 0.72 && i % 2 === 0) continue
      const burst = shatter * (3 + (i % 3) * 2)
      const radius = 5 + t * 8
      for (let s = 0; s <= steps; s++) {
        const u = s / steps
        const x = a.x + (b.x - a.x) * u + nx * burst
        const y = a.y + (b.y - a.y) * u + shatter * (1 + (i % 3))
        const rr = Math.round(radius)
        for (let o = -rr; o <= rr; o++) {
          const wx = Math.round(x + nx * o)
          const wy = Math.round(y + ny * o)
          if (wy < 17 || wy > H - 17 || wx < 1 || wx >= W - 1) continue
          const edge = Math.abs(o) >= rr - 1
          let col = "#041018"
          if (!edge) {
            if (flags.cracks && i % 6 === 2 && Math.abs(o) <= 1) col = "#041018"
            else if (o < -rr * 0.45) col = o < -rr * 0.72 ? "#f4fcff" : "#c5e9f8"
            else if (o > rr * 0.38) col = "#071428"
            else col = ((wx + o) & 1) === 0 ? "#1a628f" : "#3c96c4"
          }
          ctx.fillStyle = col
          ctx.fillRect(wx, wy, 1, 1)
        }
      }
      if (i % 4 === 1 && shatter < 0.5) {
        const tx = Math.cos(ang)
        const ty = Math.sin(ang)
        const rr = Math.round(radius)
        ctx.fillStyle = "#041018"
        for (let o = -rr + 2; o <= rr - 2; o++) {
          const kick = o < 0 ? 2 : -1
          ctx.fillRect(Math.round(a.x + nx * o + tx * kick), Math.round(a.y + ny * o + ty * kick), 1, 1)
        }
      }
      if (i % 5 === 1 && shatter < 0.45) {
        const hgt = t > 0.72 ? 10 : 6 + (i % 4)
        const tx = Math.cos(ang)
        const ty = Math.sin(ang)
        const glint = Math.floor(this.leviClock * 4) % 5 === i % 5
        for (let k = 0; k < hgt; k++) {
          const span = k < 2 ? 2 : k < hgt - 2 ? 1 : 0
          for (let s = -span; s <= span; s++) {
            const edge = span > 0 && Math.abs(s) === span
            ctx.fillStyle = edge ? "#041018" : glint && k === hgt - 1 ? "#f4fcff" : k > hgt / 2 ? "#d8f4ff" : "#6eb8dc"
            ctx.fillRect(Math.round(a.x - nx * (radius + 1 + k) + tx * s), Math.round(a.y - ny * (radius + 1 + k) + ty * s), 1, 1)
          }
        }
      }
    }
    const nod = Math.round(Math.sin(phase * 1.35))
    const headY = hy + nod + Math.round(shatter * 6)
    this.leviHead(ctx, hx, headY, flags, dir)
    if (flags.hurt && shatter <= 0) {
      ctx.fillStyle = "#041018"
      const cx = Math.round(hx)
      const cy = Math.round(headY)
      ctx.fillRect(cx + dir * 2, cy + 8, 1, 3)
      ctx.fillRect(cx + dir * 4, cy + 12, 2, 1)
      ctx.fillStyle = "#d8f4ff"
      ctx.fillRect(cx - dir * 6, cy - 2, 1, 1)
    }
    if (shatter > 0.15) {
      const bits = ["#f4fcff", "#9ee7ff", "#2f5fd0", "#16306a"]
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + phase
        ctx.fillStyle = bits[i % bits.length] ?? "#9ee7ff"
        ctx.fillRect(Math.round(hx + Math.cos(a) * (8 + shatter * 18)), Math.round(hy - 6 + Math.sin(a) * (6 + shatter * 14)), 2, 2)
      }
    }
  }

  private leviHead(
    ctx: CanvasRenderingContext2D,
    hx: number,
    hy: number,
    flags: { hurt: boolean; open: boolean; jaw: boolean; shatter: number },
    dir: number,
  ) {
    const rows = [
      "..........h..h............",
      ".........hkhh.kh..........",
      "........hk.ssss.kh........",
      ".......hk.ppppppp.k.......",
      ".......k.ppewwwepp.sk.....",
      "......k.pppeeeeeippp.k....",
      ".....k.ppppiiiiipppppk....",
      "....k.pppppibbbbbppppk....",
      "...k.ppppibbbbbbbbbppk....",
      "..k.pppibbbbbbbbbbbbpk....",
      ".kt.t.bbbt.tt.t.tt.t.bk...",
      ".k.gmmmmmmmmmmmmmmmmgk....",
      "..kgmmmmmmmmmmmmmmmmgk....",
      "...gmmmmmmmmmmmmmmmmmgk...",
      "....mmmmmmmmmmmmmmmmm.k...",
      "..kt.t.t.tt.t.tt.t.t.tk...",
      ".jk.bbbbbbbbbbbbbbbbbkj...",
      "jk..bbbbbbbbbbbbbbbbb.kj..",
      ".k..bbbbbbbbbbbbbbbbbbk...",
      "..k.bbbbbbbbbbbbbbbbbk....",
      "...kkkkkkkkkkkkkkkkkkk....",
    ]
    const pal: Record<string, string> = {
      h: "#f4fcff",
      k: "#041018",
      p: "#c5e9f8",
      i: "#3c96c4",
      e: "#3ad4ff",
      w: "#f4fcff",
      b: "#14507c",
      t: "#f4fcff",
      j: "#8ec8e4",
      m: "#241448",
      s: "#f4fcff",
      g: "#3ad4ff",
    }
    const oy = Math.round(hy) - 4
    const drop = flags.jaw ? 4 : 0
    for (let ry = 0; ry < rows.length; ry++) {
      const row = rows[ry] ?? ""
      const fall = ry >= 15 ? drop : 0
      for (let rx = 0; rx < row.length; rx++) {
        const ch = row[rx] ?? "."
        if (ch === ".") continue
        if (flags.shatter > 0.8 && (rx + ry) % 3 === 0) continue
        const x = dir < 0 ? Math.round(hx) - 26 + rx * 2 : Math.round(hx) + 24 - rx * 2
        const y = oy + ry * 2 + fall
        if (y < 16 || y > H - 18 || x < 0 || x >= W - 1) continue
        const cracked = flags.hurt && ch === "k" && (rx + ry) % 4 === 0
        ctx.fillStyle = cracked ? "#d8f4ff" : (pal[ch] ?? "#3c96c4")
        ctx.fillRect(x, y, 2, 2)
      }
    }
    if (flags.open && flags.shatter <= 0) {
      const ex = dir < 0 ? Math.round(hx) - 4 : Math.round(hx) + 2
      ctx.fillStyle = "#f4fcff"
      ctx.fillRect(ex, oy + 10, 4, 2)
      ctx.fillStyle = "#3ad4ff"
      ctx.fillRect(ex - dir, oy + 12, 2, 2)
    }
  }

  private drawFrostAim(ctx: CanvasRenderingContext2D) {
    if (this.bossPattern !== 4 || this.wave !== "boss" || this.bossActDur <= 0) return
    const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
    const blink = Math.floor(this.time * 12) % 2 === 0
    if (this.bossAct === "ice" && k >= 0.24 && k < 0.46) {
      ctx.fillStyle = blink ? "#f4f4f4" : "#9ee7ff"
      ctx.fillRect(Math.round(this.bossX) - 1, 22, 3, 2)
      for (const x of this.iceCols()) {
        if (Math.abs(x - this.iceGap) < 20) continue
        this.drawIceShard(ctx, x, 48, 0)
      }
      return
    }
    if (this.bossAct === "shard" && k >= 0.16 && k < 0.42) {
      const mouth = this.leviMouth(this.bossX, this.bossY)
      const mx = Math.round(mouth.x)
      const my = Math.round(mouth.y)
      ctx.fillStyle = blink ? "#f4fcff" : "#d8f4ff"
      ctx.fillRect(mx, my, 1, 1)
      ctx.fillStyle = "#7ee8ff"
      ctx.fillRect(mx - 1, my + 1, 3, 1)
      ctx.fillStyle = blink ? "#7ee8ff" : "#2f5fd0"
      ctx.fillRect(mx - 2, my + 2, 1, 1)
      ctx.fillRect(mx + 2, my + 2, 1, 1)
      ctx.fillRect(mx, my + 3, 1, 1)
      return
    }
    if (this.bossAct === "glacier") {
      const lanes = this.glacierLanes()
      ctx.fillStyle = blink ? "#f4fcff" : "#d8f4ff"
      for (let i = 0; i < lanes.length; i++) {
        if (this.glacierMask & (1 << i)) continue
        const x = lanes[i] ?? 80
        ctx.fillRect(x - 2, 16, 5, 1)
        ctx.fillRect(x, 17, 1, 3)
        ctx.fillStyle = "#2f5fd0"
        ctx.fillRect(x - 1, 18, 1, 1)
        ctx.fillRect(x + 1, 18, 1, 1)
        ctx.fillStyle = blink ? "#f4fcff" : "#d8f4ff"
      }
      return
    }
    if (this.bossAct === "surge" && k < 0.36) {
      const mouth = this.leviMouth(this.bossX, this.bossY)
      ctx.fillStyle = blink ? "#f4fcff" : "#7ee8ff"
      ctx.fillRect(Math.round(mouth.x), Math.round(mouth.y), 2, 1)
      ctx.fillStyle = "#d8f4ff"
      ctx.fillRect(Math.round(mouth.x) - 2, Math.round(mouth.y) + 1, 5, 1)
      const side = this.surgeDir
      const floor = H - 24
      ctx.fillStyle = blink ? "#f4fcff" : "#2f5fd0"
      for (let i = 0; i < 5; i++) {
        const x = side > 0 ? 10 + i * 5 : W - 12 - i * 5
        ctx.fillRect(x, floor - (i % 2), 2, 1)
        ctx.fillRect(x + 1, floor - 2 - (i % 3), 1, 1)
      }
      return
    }
    if (this.bossAct !== "glaze") return
    const x0 = Math.round(Math.min(this.glazeFrom, this.glazeTo))
    const x1 = Math.round(Math.max(this.glazeFrom, this.glazeTo))
    if (k >= 0.2 && k < 0.44) {
      ctx.fillStyle = blink ? "#f4fcff" : "#7ee8ff"
      ctx.fillRect(x0, 44, 2, 10)
      ctx.fillRect(x1, 44, 2, 10)
      ctx.fillStyle = "#f4f4f4"
      ctx.fillRect(Math.round(this.bossX) - 1, 22, 2, 2)
      return
    }
    if (this.glazeX < 0) return
  }

  private drawFrostBreath(ctx: CanvasRenderingContext2D) {
    if (this.bossPattern !== 4 || this.wave !== "boss" || this.bossAct !== "breath" || this.bossActDur <= 0) return
    const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
    const mouth = this.frostMouth()
    const mx = Math.round(mouth.x)
    const my = Math.round(mouth.y)
    const tick = Math.floor(this.time * 12)
    if (k < 0.26) {
      const grow = 1 + Math.round(clamp(k / 0.26, 0, 1) * 3)
      ctx.fillStyle = tick % 2 === 0 ? "#f4fcff" : "#d8f4ff"
      ctx.fillRect(mx, my, 1, 1)
      ctx.fillStyle = "#7ee8ff"
      ctx.fillRect(mx - grow, my + 1, grow * 2 + 1, 1)
      ctx.fillStyle = "#2f5fd0"
      ctx.fillRect(mx - 1, my + 2, 1, 1)
      ctx.fillRect(mx + 1, my + 2, 1, 1)
      if (tick % 2 === 0) {
        ctx.fillStyle = "#f4fcff"
        ctx.fillRect(mx - 3, my - 1, 1, 1)
        ctx.fillRect(mx + 3, my, 1, 1)
      }
      return
    }
    if (k >= 0.78) return
    const reach = Math.max(28, H - 18 - my)
    for (let i = 0; i <= reach; i++) {
      const y = my + i
      const cone = this.breathCone(mx, my, y)
      for (let o = -cone.half; o <= cone.half; o++) {
        const band = Math.abs(o) / Math.max(1, cone.half)
        const edge = Math.abs(o) >= cone.half - 1
        const body = band < 0.62 && (i + Math.abs(o)) % 2 === 0
        const flake = (i * 3 + o * 5 + tick) % 5 === 0
        if (!edge && !body && !flake) continue
        ctx.fillStyle = edge ? (tick % 2 === 0 ? "#9ee7ff" : "#1d4e9c") : band < 0.25 && i % 3 === 0 ? "#f4fcff" : "#7ee8ff"
        ctx.fillRect(cone.cx + o, y, 1, 1)
      }
    }
  }

  private drawGlazeBeam(ctx: CanvasRenderingContext2D) {
    if (this.bossPattern !== 4 || this.wave !== "boss" || this.bossAct !== "glaze" || this.glazeX < 0) return
    const mouth = Math.round(this.bossY) + 14
    const top = clamp(mouth, 28, 90)
    const x = Math.round(this.glazeX)
    const blink = Math.floor(this.time * 12) % 2 === 0
    ctx.fillStyle = "#061018"
    ctx.fillRect(x - 3, top, 7, H - 18 - top)
    ctx.fillStyle = "#3ad4ff"
    ctx.fillRect(x - 2, top, 5, H - 18 - top)
    ctx.fillStyle = blink ? "#f4fcff" : "#d8f4ff"
    ctx.fillRect(x - 1, top, 3, H - 18 - top)
  }

  private drawWingBeam(ctx: CanvasRenderingContext2D) {
    if (this.stage !== 5 || this.wave !== "boss" || this.bossAct !== "beam" || this.wingBeam < 0) return
    const top = Math.round(this.bossY) + 22
    const x = Math.round(this.wingBeam)
    const tall = H - 22 - top
    if (!this.wingBeamHot) {
      const dash = Math.floor(this.time * 10) % 2 === 0
      ctx.fillStyle = dash ? "#ffb024" : "#6a2808"
      for (let y = top; y < top + tall; y += 4) ctx.fillRect(x, y, 1, 2)
      return
    }
    ctx.fillStyle = "#6a1808"
    ctx.fillRect(x - 2, top, 5, tall)
    ctx.fillStyle = "#ff5a12"
    ctx.fillRect(x - 1, top, 3, tall)
    ctx.fillStyle = Math.floor(this.time * 16) % 2 === 0 ? "#fff6d2" : "#ffb024"
    ctx.fillRect(x, top, 1, tall)
  }

  private drawMeteor(ctx: CanvasRenderingContext2D, x: number, y: number, vx: number, vy: number) {
    const px = x | 0
    const py = y | 0
    const len = Math.hypot(vx, vy) || 1
    const tx = Math.round((-vx / len) * 10)
    const ty = Math.round((-vy / len) * 10)
    ctx.fillStyle = "#6a1408"
    ctx.fillRect(px + (tx >> 1), py + (ty >> 1), 2, 2)
    ctx.fillStyle = "#ffb024"
    ctx.fillRect(px + tx, py + ty, 2, 2)
    ctx.fillStyle = "#050308"
    ctx.fillRect(px - 8, py - 6, 16, 12)
    ctx.fillRect(px - 6, py - 9, 12, 4)
    ctx.fillRect(px - 5, py + 5, 11, 4)
    ctx.fillStyle = "#1a0c0a"
    ctx.fillRect(px - 7, py - 5, 14, 10)
    ctx.fillRect(px - 5, py - 8, 10, 3)
    ctx.fillRect(px - 4, py + 5, 9, 3)
    ctx.fillStyle = "#3a2018"
    ctx.fillRect(px - 6, py - 6, 3, 2)
    ctx.fillRect(px + 3, py + 4, 3, 2)
    ctx.fillStyle = "#ff5a12"
    ctx.fillRect(px - 2, py - 4, 2, 8)
    ctx.fillRect(px - 1, py - 1, 4, 2)
    ctx.fillStyle = "#ffb024"
    ctx.fillRect(px - 1, py - 2, 3, 4)
    ctx.fillStyle = "#fff6d2"
    ctx.fillRect(px, py - 1, 2, 2)
  }

  private drawIceShard(ctx: CanvasRenderingContext2D, x: number, y: number, vx: number) {
    const px = Math.round(x)
    const py = Math.round(y)
    const lean = vx < -6 ? -1 : vx > 6 ? 1 : 0
    const ox = px + lean
    const bits: [number, number, string][] = [
      [0, -5, "#f4fcff"],
      [-1, -4, "#1d4e9c"],
      [0, -4, "#d8f4ff"],
      [1, -4, "#7ee8ff"],
      [-1, -3, "#16306a"],
      [0, -3, "#f4fcff"],
      [1, -3, "#d8f4ff"],
      [-2, -2, "#1d4e9c"],
      [-1, -2, "#7ee8ff"],
      [0, -2, "#d8f4ff"],
      [1, -2, "#f4fcff"],
      [-1, -1, "#16306a"],
      [0, -1, "#f4fcff"],
      [1, -1, "#7ee8ff"],
      [-1, 0, "#7ee8ff"],
      [0, 0, "#d8f4ff"],
      [1, 0, "#1d4e9c"],
      [0, 1, "#d8f4ff"],
      [1, 1, "#16306a"],
      [-1, 2, "#1d4e9c"],
      [0, 2, "#7ee8ff"],
      [0, 3, "#d8f4ff"],
      [0, 4, "#f4fcff"],
    ]
    for (const [dx, dy, color] of bits) {
      ctx.fillStyle = color
      ctx.fillRect(ox + dx, py + dy, 1, 1)
    }
  }

  private drawCrystalShard(ctx: CanvasRenderingContext2D, b: Bullet) {
    const spin = b.arc + this.time * 0.9
    const c = Math.cos(spin)
    const s = Math.sin(spin)
    const hot = "#f4fcff"
    const pale = "#d8f4ff"
    const ice = "#7ee8ff"
    const edge = "#1d4e9c"
    const deep = "#16306a"
    const shapes: [number, number, string][][] = [
      [
        [0, -4, hot],
        [0, -3, pale],
        [-1, -2, edge],
        [0, -2, hot],
        [1, -2, ice],
        [-1, -1, deep],
        [0, -1, pale],
        [1, 0, edge],
        [0, 0, ice],
        [-1, 1, pale],
        [0, 1, hot],
        [1, 2, deep],
        [0, 2, ice],
        [-1, 3, edge],
        [0, 4, pale],
      ],
      [
        [0, -4, pale],
        [1, -3, hot],
        [0, -3, ice],
        [-1, -2, deep],
        [0, -2, pale],
        [1, -1, ice],
        [0, -1, hot],
        [-1, 0, edge],
        [0, 0, pale],
        [1, 1, deep],
        [0, 1, ice],
        [-1, 2, ice],
        [0, 3, pale],
        [1, 3, edge],
        [0, 4, deep],
      ],
      [
        [-1, -3, edge],
        [0, -4, hot],
        [0, -3, pale],
        [1, -2, ice],
        [0, -2, hot],
        [-1, -1, deep],
        [0, -1, ice],
        [1, 0, pale],
        [0, 0, pale],
        [-1, 1, edge],
        [0, 2, ice],
        [1, 2, deep],
        [0, 3, pale],
        [-1, 4, edge],
      ],
    ]
    const shape = shapes[Math.abs(b.wide) % shapes.length] ?? shapes[0]!
    for (const [lx, ly, color] of shape) {
      const rx = Math.round(b.x + lx * c - ly * s)
      const ry = Math.round(b.y + lx * s + ly * c)
      ctx.fillStyle = color
      ctx.fillRect(rx, ry, 1, 1)
    }
    if (Math.floor(this.time * 12 + b.wide) % 2 === 0) {
      const rx = Math.round(b.x + 2 * c)
      const ry = Math.round(b.y + 2 * s)
      ctx.fillStyle = "#d8f4ff"
      ctx.fillRect(rx, ry, 1, 1)
    }
  }

  private drawSurge(ctx: CanvasRenderingContext2D, b: Bullet) {
    const dir = b.vx < 0 ? -1 : 1
    const tick = Math.floor(this.time * 10)
    const cols = this.surgeCols(b)
    cols.forEach((col, i) => {
      const h = col.base - col.top
      const along = i / Math.max(1, cols.length - 1)
      ctx.fillStyle = "#16306a"
      ctx.fillRect(col.x, col.top + 2, 2, Math.max(1, h - 2))
      ctx.fillStyle = along > 0.5 ? "#2f5fd0" : "#1d4e9c"
      ctx.fillRect(col.x, col.top + 1, 1, Math.max(1, h - 1))
      ctx.fillStyle = "#7ee8ff"
      ctx.fillRect(col.x, col.top, 1, Math.max(2, h >> 1))
      if (h >= 12) {
        ctx.fillStyle = "#f4fcff"
        ctx.fillRect(col.x, col.top, 1, 2)
        ctx.fillRect(col.x + dir, col.top + 1, 1, 1)
      } else if (h >= 8) {
        ctx.fillStyle = "#d8f4ff"
        ctx.fillRect(col.x, col.top, 1, 1)
      }
      if (i % 3 === 1) {
        ctx.fillStyle = "#041028"
        ctx.fillRect(col.x, col.top + 3, 1, 1)
      }
    })
    const lead = cols[cols.length - 1]
    const tail = cols[0]
    if (lead && tail) {
      ctx.fillStyle = tick % 2 === 0 ? "#d8f4ff" : "#7ee8ff"
      ctx.fillRect(tail.x - dir * 3, tail.base - 3, 1, 1)
      ctx.fillRect(tail.x - dir * 5, tail.base - 7, 1, 1)
      ctx.fillStyle = "#2f5fd0"
      ctx.fillRect(tail.x - dir * 2, tail.base - 1, 1, 2)
      ctx.fillStyle = "#f4fcff"
      ctx.fillRect(lead.x + dir, lead.top + 2, 1, 1)
    }
  }

  private drawGlacierSpike(ctx: CanvasRenderingContext2D, b: Bullet) {
    const rock = Math.sin(this.time * 1.4 + b.arc) * 0.18
    const c = Math.cos(rock)
    const s = Math.sin(rock)
    const hot = "#f4fcff"
    const pale = "#d8f4ff"
    const ice = "#7ee8ff"
    const edge = "#1d4e9c"
    const deep = "#16306a"
    const shapes: [number, number, string][][] = [
      [
        [0, -6, pale],
        [-1, -5, edge],
        [0, -5, hot],
        [1, -5, ice],
        [-2, -3, deep],
        [-1, -3, ice],
        [0, -3, pale],
        [1, -3, hot],
        [2, -3, edge],
        [-2, -1, edge],
        [0, -1, hot],
        [1, -1, pale],
        [2, 0, deep],
        [-1, 1, ice],
        [0, 1, pale],
        [1, 2, edge],
        [-1, 3, deep],
        [0, 4, ice],
        [0, 6, hot],
        [0, 8, pale],
      ],
      [
        [0, -6, hot],
        [1, -5, pale],
        [0, -4, ice],
        [-1, -4, deep],
        [-2, -2, edge],
        [-1, -2, pale],
        [0, -2, hot],
        [1, -2, ice],
        [2, -1, deep],
        [-1, 0, edge],
        [0, 0, pale],
        [1, 1, ice],
        [-2, 2, deep],
        [0, 3, hot],
        [1, 4, edge],
        [0, 6, ice],
        [-1, 7, deep],
        [0, 8, pale],
      ],
    ]
    const shape = shapes[Math.abs(b.wide) % shapes.length] ?? shapes[0]!
    for (const [lx, ly, color] of shape) {
      const rx = Math.round(b.x + lx * c - ly * s)
      const ry = Math.round(b.y + lx * s + ly * c)
      ctx.fillStyle = color
      ctx.fillRect(rx, ry, 1, 1)
    }
  }

  private spawnTitanRocks(x: number) {
    const rocks: { x: number; y: number; vx: number; vy: number; life: number; big: boolean }[] = []
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14 + (i % 2 === 0 ? 0.2 : -0.15)
      const sp = 36 + (i % 4) * 14
      rocks.push({
        x: x + ((i % 5) - 2) * 6,
        y: 72 + (i % 3) * 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 28,
        life: 1.15,
        big: i % 3 === 0,
      })
    }
    this.titanRocks = rocks
    this.burst(x, 78, "#ffb024", 10)
  }

  private drawDreadnought(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    o: { open: boolean; hurt: boolean; attack: boolean; gap: number; shatter?: number },
  ) {
    const t = this.time
    const shatter = o.shatter ?? 0
    const flex = Math.round(Math.sin(t * 1.3) * (shatter > 0 ? 0 : 1))
    const turretL = Math.round(Math.sin(t * 2.2))
    const pulse = 0.5 + 0.5 * Math.sin(t * (o.attack ? 9 : 3.4))
    const hot = o.attack || o.gap > 0.35 || pulse > 0.7
    const cx = Math.round(x)
    const cy = Math.round(y)
    const split = Math.round(shatter * 16)
    const px = (dx: number, dy: number, w: number, h: number, color: string) => {
      if (w <= 0 || h <= 0) return
      const py = cy + dy
      if (py + h < 16 || py > H - 8) return
      const top = Math.max(py, 16)
      const cut = top - py
      ctx.fillStyle = color
      ctx.fillRect(cx + dx, top, w, h - cut)
    }
    const hull = "#1a2230"
    const plate = "#2c3848"
    const edge = "#8e98a8"
    const belly = "#10141c"
    const flickL = Math.floor(t * 13) % 3
    const flickR = Math.floor(t * 17 + 1) % 3
    const flameL = 3 + (flickL === 0 ? 2 : 0) + (o.attack ? 1 : 0)
    const flameR = 3 + (flickR === 0 ? 2 : 0) + (o.attack ? 1 : 0)
    px(-8, -22 - flameL, 5, flameL, flickL === 0 ? "#fff6d2" : "#ff7a18")
    px(3, -22 - flameR, 5, flameR, flickR === 0 ? "#fff6d2" : "#ff5a12")
    px(-8, -20, 5, 4, "#0c1016")
    px(3, -20, 5, 4, "#0c1016")
    px(-7, -20, 3, 2, o.attack || hot ? "#fff6d2" : "#ff5a12")
    px(4, -20, 3, 2, o.attack || hot ? "#fff6d2" : "#ffb024")

    const profile: Array<[number, number]> = [
      [-16, 7],
      [-14, 14],
      [-12, 24],
      [-10, 36],
      [-8, 48],
      [-6, 54],
      [-4, 46],
      [-2, 36],
      [0, 28],
      [2, 22],
      [4, 16],
      [6, 12],
      [8, 9],
      [10, 7],
      [12, 5],
      [14, 3],
      [16, 2],
    ]
    for (const [dy0, half] of profile) {
      const outer = half > 28
      const dy = dy0
      const reach = half + (outer ? split : 0)
      const hooked = half >= 46
      const body = hooked ? reach - 8 : reach
      px(-body, dy, body * 2, 3, outer ? hull : plate)
      const inner = Math.max(3, body - 5)
      px(-inner, dy, inner * 2, 2, belly)
      px(-body, dy + 1, 3, 1, edge)
      px(body - 3, dy + 1, 3, 1, edge)
      if (hooked) {
        px(-(reach + 4), dy - 3, 8, 3, hull)
        px(reach - 4, dy - 3, 8, 3, hull)
        px(-(reach + 4), dy - 3, 2, 2, "#8a2030")
        px(reach + 2, dy - 3, 2, 2, "#8a2030")
      }
    }
    px(-1, -8, 2, 18, "#0c1016")
    px(-4, 12, 8, 3, plate)
    px(-2, 14, 4, 3, hull)
    px(-1, 16, 2, 3, o.attack || hot ? "#fff6d2" : "#ff5a12")

    const slide = Math.round((o.open ? Math.max(o.gap, 0.35) : o.gap) * 6)
    const core = o.gap > 0.5 || o.open ? "#fff6d2" : hot ? "#ffb024" : "#ff5a12"
    px(-6, -3, 12, 10, "#07090c")
    px(-4, -1, 8, 6, "#c04018")
    px(-3, 0, 6, 4, core)
    px(-1, 1, 2, 2, "#fff6d2")
    if (slide < 6) {
      px(-10 - slide, -4, 5, 11, plate)
      px(-10 - slide, -4, 5, 1, edge)
      px(5 + slide, -4, 5, 11, plate)
      px(5 + slide, -4, 5, 1, edge)
    }

    const aim = o.attack ? turretL : 0
    px(-3, 6, 6, 4, plate)
    px(-1 + aim, 9, 2, 4, hot ? "#fff6d2" : "#8a2030")
    px(-34 - split, -5 + flex, 8, 4, plate)
    px(-32 - split + aim, -2 + flex, 3, 5, hot ? "#fff6d2" : "#8a2030")
    px(26 + split, -5 + flex, 8, 4, plate)
    px(29 + split - aim, -2 + flex, 3, 5, hot ? "#fff6d2" : "#8a2030")

    if (o.hurt) {
      const s = Math.floor(t * 18) % 2
      px(-8 + s, -2, 2, 2, "#f4f4f4")
      px(6, 2 + s, 2, 2, "#fff6d2")
      px(-40 - s, -8, 2, 2, "#ffb024")
      px(38, -8, 2, 2, "#ff5a12")
    }
    if (shatter > 0.2) {
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + t * 2
        const dist = 12 + shatter * 30
        ctx.fillStyle = i % 2 === 0 ? "#ffb024" : "#fff6d2"
        ctx.fillRect(cx + Math.round(Math.cos(ang) * dist), cy + Math.round(Math.sin(ang) * dist * 0.45), 2, 2)
      }
      if (shatter > 0.6) {
        ctx.fillStyle = Math.floor(t * 14) % 2 === 0 ? "#fff6d2" : "#ff5a12"
        ctx.fillRect(cx - 6, cy - 2, 12, 8)
      }
    }
  }

  private drawVoid(ctx: CanvasRenderingContext2D, x: number, y: number, open: boolean, hurt: boolean, attack: boolean, emerge = false) {
    const spr = hurt && this.voidFlash ? this.voidFlash : this.voidCore
    const hover = emerge ? 0 : Math.round(Math.sin(this.time * 1.3))
    const ox = Math.round(x)
    const oy = emerge ? Math.round(y) : Math.max(74, Math.round(y) + hover)
    const t = this.time
    const jitter = hurt ? (Math.floor(t * 24) % 2 === 0 ? 2 : -2) : 0
    const put = (px: number, py: number, color: string) => {
      if (py < 17 || py > 168 || px < 2 || px > 157) return
      ctx.fillStyle = color
      ctx.fillRect(px, py, 1, 1)
    }
    const rock = (px: number, py: number, kind: number) => {
      const body = "#1a1024"
      const edge = "#3a2850"
      const chip = kind === 1 ? "#4a6080" : "#2a1840"
      if (kind === 0) {
        put(px + 1, py, edge); put(px + 2, py, body); put(px + 3, py, body); put(px + 4, py, edge)
        put(px, py + 1, edge); put(px + 1, py + 1, body); put(px + 2, py + 1, chip); put(px + 3, py + 1, body); put(px + 4, py + 1, body); put(px + 5, py + 1, edge)
        put(px + 1, py + 2, body); put(px + 2, py + 2, body); put(px + 3, py + 2, edge); put(px + 4, py + 2, body)
        put(px + 2, py + 3, edge); put(px + 3, py + 3, body)
      } else if (kind === 1) {
        put(px + 2, py, edge); put(px + 3, py, body)
        put(px + 1, py + 1, body); put(px + 2, py + 1, body); put(px + 3, py + 1, chip); put(px + 4, py + 1, edge)
        put(px, py + 2, edge); put(px + 1, py + 2, body); put(px + 2, py + 2, body); put(px + 3, py + 2, body)
        put(px + 1, py + 3, edge); put(px + 2, py + 3, body); put(px + 3, py + 3, edge)
      } else {
        put(px, py, edge); put(px + 1, py, body); put(px + 2, py, body); put(px + 3, py, chip); put(px + 4, py, body); put(px + 5, py, edge)
        put(px + 1, py + 1, edge); put(px + 2, py + 1, body); put(px + 3, py + 1, body); put(px + 4, py + 1, edge)
        put(px + 2, py + 2, body); put(px + 3, py + 2, edge)
      }
    }
    for (let n = 0; n < 4; n++) {
      const base = n * 1.55 + 0.4
      const reach = (attack ? 8 : 6) - (hurt ? 2 : 0)
      let px = ox + Math.round(Math.cos(base) * 30)
      let py = oy + Math.round(Math.sin(base) * 24)
      for (let i = 0; i < reach; i++) {
        const wag = Math.round(Math.sin(t * 1.35 + n * 1.2 + i * 0.5) * (hurt ? 1 : 3))
        px += Math.round(Math.cos(base) * 4) + wag
        py += Math.round(Math.sin(base) * 3) + (n % 2 === 0 ? 1 : 0)
        const span = i < 3 ? 3 : i < 6 ? 2 : 1
        for (let w = 0; w < span; w++) {
          put(px + w, py, "#240818")
          put(px + w, py + 1, "#6a1048")
        }
        put(px, py, i > reach - 3 ? "#6a2860" : "#3a1840")
        put(px + span, py, "#4a2050")
      }
    }
    for (let i = 0; i < 16; i++) {
      if (i % 4 === 0) continue
      const ang = (i / 16) * Math.PI * 2 + t * 0.18
      const rr = 50 + Math.round(Math.sin(ang * 2 + t) * 2)
      put(Math.round(ox + Math.cos(ang) * rr), Math.round(oy + Math.sin(ang) * rr * 0.72), i % 2 === 0 ? "#2a1840" : "#243048")
    }
    const chunks = [
      { a: 0.4, r: 52, sp: 0.42, k: 0 },
      { a: 1.7, r: 56, sp: 0.28, k: 1 },
      { a: 2.9, r: 48, sp: 0.5, k: 2 },
      { a: 4.1, r: 54, sp: 0.24, k: 0 },
      { a: 5.2, r: 46, sp: 0.36, k: 1 },
    ]
    for (const bit of chunks) {
      const ang = bit.a + t * bit.sp
      rock(Math.round(ox + Math.cos(ang) * bit.r) + jitter, Math.round(oy + Math.sin(ang) * bit.r * 0.78), bit.k)
    }
    ctx.save()
    ctx.imageSmoothingEnabled = false
    if (spr) ctx.drawImage(spr, ox - Math.round(spr.width / 2), oy - Math.round(spr.height / 2))
    const glance = this.voidGaze >= 0 ? 0 : this.player.x < x - 10 ? -3 : this.player.x > x + 10 ? 3 : 0
    const ex = ox - 4
    const ey = oy - 12
    const cycle = t % 3.1
    let closed = 0
    if (this.voidGaze < 0 && cycle > 2.35) {
      const u = (cycle - 2.35) / 0.75
      const ease = (p: number) => p * p * (3 - 2 * p)
      if (u < 0.34) closed = ease(u / 0.34)
      else if (u < 0.52) closed = 1
      else closed = 1 - ease((u - 0.52) / 0.48)
    }
    if (closed > 0.02) {
      const rx = 22
      const ry = 20
      const drop = closed * (ry * 2 + 2)
      for (let dy = -ry; dy <= ry; dy++) {
        for (let dx = -rx; dx <= rx; dx++) {
          const nx = dx / rx
          const ny = dy / ry
          if (nx * nx + ny * ny > 1) continue
          const topEdge = -ry + drop + 3 * (1 - nx * nx)
          const botEdge = ry - drop * 0.22 - 2 * (1 - nx * nx)
          if (dy <= topEdge) {
            const dist = topEdge - dy
            ctx.fillStyle = dist < 1.1 ? "#1a0814" : dist < 2.2 ? "#ff7ac4" : dy < -4 ? "#d090e4" : "#e8a8e4"
          } else if (closed > 0.2 && dy >= botEdge) {
            ctx.fillStyle = dy - botEdge < 1.2 ? "#ff6ab8" : "#c04098"
          } else continue
          const px = ex + dx
          const py = ey + dy
          if (py < 17 || py > 168 || px < 2 || px > 157) continue
          ctx.fillRect(px, py, 1, 1)
        }
      }
    }
    if (open && closed < 0.4) {
      const pulse = Math.floor(t * 8) % 2 === 0
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2
        put(ex + Math.round(Math.cos(ang) * 4), ey + Math.round(Math.sin(ang) * 3), pulse ? "#f4ffff" : "#9af6ff")
        put(ex + Math.round(Math.cos(ang) * 7), ey + Math.round(Math.sin(ang) * 5), "#3ad4ff")
      }
    }
    if (closed < 0.42) {
      ctx.fillStyle = "#5a38c8"
      ctx.fillRect(ox - 7, oy - 16, 6, 5)
      ctx.fillStyle = "#3ad4ff"
      ctx.fillRect(ox - 6, oy - 15, 4, 3)
      const px = ox - 4 + glance
      const py = oy - 14
      ctx.fillStyle = "#080414"
      ctx.fillRect(px - 1, py - 1, 3, 4)
      ctx.fillStyle = open || this.voidGazeHot ? "#f4f8ff" : "#d8f4ff"
      ctx.fillRect(px - 1, py - 1, 1, 1)
    }
    if (this.voidGaze >= 0) this.drawEyeLaser(ctx, ox, oy)
    ctx.restore()
  }

  private eyePupil(ox: number, oy: number) {
    const spr = this.voidCore
    const left = ox - Math.round((spr?.width ?? 84) / 2)
    const top = oy - Math.round((spr?.height ?? 85) / 2)
    return { x: left + 39, y: top + 35 }
  }

  private drawEyeLaser(ctx: CanvasRenderingContext2D, ox: number, oy: number) {
    if (this.voidGaze < 0 || this.bossActDur <= 0) return
    const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
    const phase = this.voidGazeHot ? "fire" : k >= 0.78 ? "collapse" : "charge"
    const pupil = this.eyePupil(ox, oy)
    const t = this.time
    const charge = phase === "charge" ? clamp((k - 0.22) / 0.28, 0, 1) : 1
    const fade = phase === "collapse" ? clamp(1 - (k - 0.78) / 0.18, 0, 1) : 1
    const pix = (x: number, y: number, color: string) => {
      const px = Math.round(x)
      const py = Math.round(y)
      if (py < 16 || py > H - 12 || px < 2 || px > W - 3) return
      ctx.fillStyle = color
      ctx.fillRect(px, py, 1, 1)
    }
    const glow = phase === "fire" ? 8 : 3 + Math.round(charge * 3)
    for (let dy = -glow; dy <= glow; dy++) {
      const span = Math.round(Math.sqrt(Math.max(0, glow * glow - dy * dy)))
      if (span < 2) continue
      pix(pupil.x - span, pupil.y + dy, dy % 2 === 0 ? "#7af6ff" : "#c060ff")
      pix(pupil.x + span, pupil.y + dy, dy % 2 === 0 ? "#f4ffff" : "#3ad4ff")
    }
    for (let i = 0; i < 5; i++) {
      const a = t * (phase === "fire" ? 12 : 7) + i
      const rad = 2 + (i % 2) + charge
      pix(pupil.x + Math.cos(a) * rad, pupil.y + Math.sin(a) * rad, i % 2 === 0 ? "#ffffff" : "#e8a8ff")
    }
    pix(pupil.x, pupil.y, "#ffffff")
    pix(pupil.x - 1, pupil.y, "#f4ffff")
    pix(pupil.x + 1, pupil.y, "#f4ffff")
    if (phase === "charge") return
    const y0 = pupil.y
    const y1 = H - 18
    const span = Math.max(1, y1 - y0)
    const yEnd = Math.round(y0 + span * fade)
    const x = Math.round(pupil.x)
    const pulse = Math.floor(t * 24)
    for (let y = y0; y <= yEnd; y++) {
      const hot = (y + pulse) % 10 < 3
      ctx.fillStyle = (y + pulse) % 3 === 0 ? "#1a3058" : "#100820"
      ctx.fillRect(x - 7, y, 1, 1)
      ctx.fillRect(x + 7, y, 1, 1)
      ctx.fillStyle = hot ? "#7af6ff" : "#143050"
      ctx.fillRect(x - 6, y, 1, 1)
      ctx.fillRect(x + 6, y, 1, 1)
      ctx.fillStyle = hot ? "#e8a8ff" : "#4a1870"
      ctx.fillRect(x - 5, y, 1, 1)
      ctx.fillRect(x + 5, y, 1, 1)
      ctx.fillStyle = hot ? "#ffffff" : "#7af6ff"
      ctx.fillRect(x - 4, y, 2, 1)
      ctx.fillRect(x + 3, y, 2, 1)
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(x - 2, y, 5, 1)
      if ((y + pulse) % 11 === 0) {
        let ax = x + 6
        let bx = x - 6
        for (let s = 0; s < 5; s++) {
          const jag = s % 2 === 0 ? 1 : 0
          pix(ax + jag, y + s, s < 2 ? "#ffffff" : "#7af6ff")
          pix(bx - jag, y + s, s < 2 ? "#e8a8ff" : "#c060ff")
          ax += 1
          bx -= 1
        }
      }
    }
    if (phase === "fire") {
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(x - 4, y1 - 2, 9, 3)
      ctx.fillStyle = "#7af6ff"
      ctx.fillRect(x - 8, y1 + 1, 17, 1)
      ctx.fillStyle = "#c060ff"
      ctx.fillRect(x - 12, y1 + 2, 5, 1)
      ctx.fillRect(x + 8, y1 + 2, 5, 1)
      pix(x - 10, y1 - 4, "#ffffff")
      pix(x + 10, y1 - 3, "#7af6ff")
      pix(x - 6, y1 - 6, "#e8a8ff")
      pix(x + 7, y1 - 5, "#ffffff")
    }
  }

  private drawEvilClone(ctx: CanvasRenderingContext2D, x: number, y: number, hurt: boolean, attack: boolean, side: number) {
    const spr = hurt && this.cloneFlash ? this.cloneFlash : this.clone
    const hover = Math.round(Math.sin(this.time * 1.7))
    const mirror = clamp(-this.vx / 160, -1, 1)
    const tilt = clamp(side * (this.bossPose === "move" ? 1 : 0.25) + mirror * 0.45, -1, 1)
    const flick = Math.floor(this.time * 14) % 3
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 4)
    if (!spr) return
    const dx = Math.round(x - spr.width / 2 + tilt * 2)
    let dy = Math.round(y - 24) + hover
    if (dy < 18) dy = 18
    ctx.save()
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(spr, dx, dy)
    const eye = attack || pulse > 0.6 ? "#fff0e0" : "#ff4040"
    ctx.fillStyle = eye
    ctx.fillRect(dx + 26, dy + 24, 1, 1)
    if (attack) ctx.fillRect(dx + 25, dy + 25, 2, 1)
    for (const ex of [dx + 16, dx + 32]) {
      const len = 2 + flick + (this.bossPose === "move" ? 2 : 0)
      ctx.fillStyle = "#ff3818"
      ctx.fillRect(ex, dy + 4 - len, 3, len)
      ctx.fillStyle = flick === 0 ? "#fff0e0" : "#ffb020"
      ctx.fillRect(ex + 1, dy + 4 - len, 1, Math.max(1, len - 1))
    }
    if (hurt) {
      ctx.fillStyle = "#fff0e0"
      ctx.fillRect(dx + 8, dy + 16, 2, 1)
      ctx.fillRect(dx + 40, dy + 18, 2, 1)
      ctx.fillRect(dx + 24, dy + 36, 1, 1)
    }
    ctx.restore()
  }

  private drawBroodQueen(ctx: CanvasRenderingContext2D, x: number, y: number, open: boolean, hurt: boolean, attack: boolean) {
    const spr = hurt && this.queenFlash ? this.queenFlash : this.queen
    if (!spr) {
      paintBroodQueen(ctx, this.time, x, y, { open, hurt, attack })
      return
    }
    const hover = this.broodBirth ? 0 : Math.round(Math.sin(this.time * 1.6))
    const dx = Math.round(x - spr.width / 2)
    let dy = Math.round(y - 18) + hover
    if (!this.broodBirth && dy < 22) dy = 22
    const beat = this.time * (attack ? 5.5 : 2.6)
    const lift = Math.round(Math.sin(beat) * 9)
    const hind = Math.round(Math.sin(beat - 0.5) * 6)
    ctx.save()
    ctx.imageSmoothingEnabled = false
    const wing = (side: number, rootX: number, rootY: number, reach: number, tipLift: number, chord: number) => {
      for (let i = 0; i <= reach; i++) {
        const t = i / reach
        const wx = rootX + side * i
        if (wx < 4 || wx > 155) continue
        const width = Math.sin(Math.min(1, t / 0.8) * Math.PI)
        const half = t < 0.06 ? 1 : Math.max(2, Math.round(chord * width))
        const axis = rootY - Math.round(tipLift * t)
        const top = Math.max(16, axis - half)
        const bot = axis + half
        if (bot < 16) continue
        for (let yy = top; yy <= bot; yy++) {
          const edge = yy === top || yy === bot
          ctx.fillStyle = edge ? (yy === top ? "#7a5098" : "#100814") : (i + yy) % 4 === 0 ? "#1a1028" : "#3a2060"
          ctx.fillRect(wx, yy, 1, 1)
        }
        if (i % 9 === 0) {
          ctx.fillStyle = "#140c22"
          ctx.fillRect(wx, top, 1, bot - top + 1)
        }
      }
    }
    wing(-1, dx + 22, dy + 34, 46, 6 + lift, 5)
    wing(1, dx + 50, dy + 34, 46, 6 + lift, 5)
    wing(-1, dx + 26, dy + 44, 28, 1 + hind, 3)
    wing(1, dx + 46, dy + 44, 28, 1 + hind, 3)
    ctx.drawImage(spr, dx, dy)
    ctx.fillStyle = "#3ec8b0"
    ctx.fillRect(dx + 18, dy + 32, 3, 3)
    ctx.fillRect(dx + 51, dy + 32, 3, 3)
    const blinkAt = this.time % 3.6
    const lid = blinkAt > 3.42 ? 3 : blinkAt > 3.28 ? 1 : 0
    const glance = this.player.x < x - 10 ? -1 : this.player.x > x + 10 ? 1 : 0
    const eyes: [number, number][] = [
      [dx + 22, dy + 15],
      [dx + 45, dy + 15],
    ]
    for (const eye of eyes) {
      const ex = eye[0]
      const ey = eye[1]
      if (lid === 0) {
        ctx.fillStyle = "#f6fff8"
        ctx.fillRect(ex + 2 + glance, ey + 1, 1, 1)
      } else {
        ctx.fillStyle = "#241430"
        ctx.fillRect(ex + 1, ey, 4, lid)
      }
    }
    const chew = attack ? 2 : Math.round((Math.sin(this.time * 2.2) + 1) * 0.5)
    ctx.fillStyle = "#1a4838"
    ctx.fillRect(dx + 27, dy + 22, 2, 3 + chew)
    ctx.fillRect(dx + 43, dy + 22, 2, 3 + chew)
    ctx.fillStyle = "#3ec8b0"
    ctx.fillRect(dx + 26, dy + 24 + chew, 2, 2)
    ctx.fillRect(dx + 44, dy + 24 + chew, 2, 2)
    if (open) {
      const cx = dx + 36
      const cy = dy + 40
      ctx.fillStyle = "#c8fff2"
      ctx.fillRect(cx - 3, cy - 2, 6, 5)
      ctx.fillStyle = "#f6fff8"
      ctx.fillRect(cx - 1, cy - 1, 2, 3)
    }
    if (this.bossAct === "acid" && this.bossWind > 0) {
      const swell = 1 + Math.floor((Math.sin(this.time * 12) + 1) * 2)
      ctx.fillStyle = "#14380c"
      ctx.fillRect(dx + 33, dy + 25, 6, swell + 2)
      ctx.fillStyle = "#6ec828"
      ctx.fillRect(dx + 34, dy + 26, 4, swell)
      ctx.fillStyle = "#d6ff62"
      ctx.fillRect(dx + 35, dy + 26, 2, 1)
      const drip = Math.floor(this.time * 16) % 8
      ctx.fillStyle = "#6ec828"
      ctx.fillRect(dx + 34, dy + 28 + drip, 1, 1)
      ctx.fillRect(dx + 37, dy + 28 + ((drip + 4) % 8), 1, 1)
    } else if (this.bossAct === "sting" && this.bossWind > 0) {
      const pull = Math.round(Math.sin(this.time * 14) * 2)
      ctx.fillStyle = "#2a0838"
      ctx.fillRect(dx + 30 + pull, dy + 70, 3, 2)
      ctx.fillRect(dx + 39 - pull, dy + 70, 3, 2)
      ctx.fillStyle = "#ff78e4"
      ctx.fillRect(dx + 35, dy + 74, 2, 4)
      ctx.fillStyle = "#ffd0f4"
      ctx.fillRect(dx + 35, dy + 77, 2, 1)
    } else if (this.bossAct === "swarm" && this.bossWind > 0) {
      const openP = 1 + Math.round(Math.sin(this.time * 8) + 1)
      ctx.fillStyle = "#1a1028"
      ctx.fillRect(dx + 30 - openP, dy + 62, 3, 4)
      ctx.fillRect(dx + 39 + openP, dy + 62, 3, 4)
      ctx.fillStyle = "#7ee8d8"
      ctx.fillRect(dx + 31 - openP, dy + 63, 1, 1)
      ctx.fillRect(dx + 40 + openP, dy + 63, 1, 1)
    }
    ctx.restore()
  }

  private drawTitanRocks(ctx: CanvasRenderingContext2D) {
    for (const rock of this.titanRocks) {
      if (rock.life <= 0) continue
      const x = rock.x | 0
      const y = rock.y | 0
      const s = rock.big ? 6 : 4
      ctx.globalAlpha = Math.min(1, rock.life * 1.6)
      ctx.fillStyle = "#140c0c"
      ctx.fillRect(x, y, s, s)
      ctx.fillStyle = "#ff5a12"
      ctx.fillRect(x + 1, y + 1, s - 2, s - 2)
      ctx.fillStyle = "#fff1c2"
      ctx.fillRect(x + (s >> 1) - 1, y + (s >> 1) - 1, 2, 2)
    }
    ctx.globalAlpha = 1
  }

  private drawBossDeath(ctx: CanvasRenderingContext2D) {
    if (this.bossFall <= 0 || this.mode === "finale" || this.mode === "warp") return
    if (this.bossPattern === 5 && this.phoenix) {
      this.drawPhoenix(ctx, Math.round(this.bossX - this.phoenix.width / 2), Math.round(this.bossY - this.phoenix.height / 2), {
        open: true,
        hurt: Math.floor(this.time * 16) % 2 === 0,
        act: "hover",
        k: 0,
        defeat: true,
      })
      return
    }
    if (this.bossPattern === 3) {
      const shatter = clamp(1 - this.bossFall / 1.05, 0, 1)
      this.drawBroodQueen(ctx, this.bossX, this.bossY, true, shatter > 0.15, false)
      return
    }
    if (this.bossPattern === 4) {
      const shatter = clamp(1 - this.bossFall / 1.05, 0, 1)
      this.drawLeviathan(ctx, this.bossX, this.bossY, { hurt: shatter > 0.2, open: false, jaw: true, cracks: true, shatter })
      return
    }
    if (this.bossPattern === 1 && this.stage === 10) {
      this.drawVoid(ctx, this.bossX, this.bossY, true, true, false)
      return
    }
    if (this.bossPattern === 7 && this.stage === 5) {
      const broke = clamp(1 - this.bossFall / 1.05, 0, 1)
      this.drawDreadnought(ctx, this.bossX, this.bossY, { open: true, hurt: true, attack: false, gap: 1, shatter: 1 - broke })
      return
    }
    if (this.bossPattern === 6) {
      const shatter = clamp(1 - this.bossFall / 1.05, 0, 1)
      this.drawEvilClone(ctx, this.bossX, this.bossY, true, false, 0)
      for (let i = 0; i < 8; i++) {
        const ang = i / 8 * Math.PI * 2 + this.time
        const dist = 6 + shatter * 18
        ctx.fillStyle = i % 2 === 0 ? "#ff2040" : "#6a1848"
        ctx.fillRect(Math.round(this.bossX + Math.cos(ang) * dist), Math.round(this.bossY + Math.sin(ang) * dist), 2, 2)
      }
      return
    }
    if (this.bossPattern === 7 && this.stage === 30) {
      this.drawMagmaLake(ctx, this.bossX)
      if (this.bossFall > 1.2) {
        this.drawTitanBody(ctx, this.bossX, 30, {
          look: 0,
          face: 1,
          open: true,
          hurt: true,
          attack: false,
          crust: 160,
        })
      }
      this.drawTitanRocks(ctx)
      return
    }
    const art = this.bossArt[this.bossPattern]
    const spr = this.isFinalStage()
      ? art?.die[this.bossFall > 2.1 ? 0 : this.bossFall > 1 ? 1 : 2]
      : art?.die[this.bossFall > 0.7 ? 0 : this.bossFall > 0.35 ? 1 : 2]
    if (!spr) return
    const dw = spr.width * 2
    const dh = spr.height * 2
    this.stamp(ctx, spr, Math.round(this.bossX - dw / 2), Math.round(this.bossY - dh / 2), dw, dh)
    if (this.bossPattern === 7) {
      const n = Math.floor(this.time * 12) % 4
      ctx.fillStyle = n % 2 === 0 ? "#fff6d2" : "#ff5a12"
      ctx.fillRect(Math.round(this.bossX) - 8 + n * 4, Math.round(this.bossY) - 4, 2, 2)
      ctx.fillRect(Math.round(this.bossX) + 6 - n * 3, Math.round(this.bossY) + 2, 1, 1)
    }
  }

  private bossFrame(e: Enemy) {
    if (e.pattern === 5 && this.phoenix) return this.phoenix
    const art = this.bossArt[e.pattern] ?? this.bossArt[0]
    const base = this.spriteFor(e)
    if (!art) return base
    if (e.hurt > 0 || this.bossFlash > 0) return this.flashFor(e) || base
    if (e.pattern === 5 && this.phoenix) {
      if (e.hurt > 0 || this.bossFlash > 0) return this.phoenixFlash || this.phoenix
      if (e.open && this.phoenixOpen) return this.phoenixOpen
      return this.phoenix
    }
    if (e.pattern === 5 && e.hurt <= 0 && this.bossFlash <= 0) {
      if (e.open) return art.open
      if (this.bossPose === "move") return art.move
      if (this.bossWind > 0 || this.bossPose === "attack") {
        if (this.bossAct === "flare") return art.attack
        if (this.bossAct === "barrage") return this.sprites.dragonLeft
        if (this.bossAct === "nova") return art.idle
        return art.attack
      }
      return Math.floor(this.time * 5) % 2 === 0 ? art.idle : art.rest
    }
    const pick = e.open
      ? art.open
      : this.bossWind > 0 || this.bossPose === "attack"
        ? art.attack
        : this.bossPose === "move"
          ? art.move
          : Math.floor(this.time * 5) % 2 === 0
            ? art.idle
            : art.rest
    return pick && pick.width > 0 ? pick : base
  }

  private twinSprite(flash: boolean) {
    const gun = this.twinWeapon === "spread" || this.twinWeapon === "lance" || this.twinWeapon === "rapid" ? this.twinWeapon : "pulse"
    return flash ? this.sprites.twinFlashSet[gun] : this.sprites.twinSet[gun]
  }

  private spriteFor(e: Enemy) {
    if (e.kind === "mega") {
      if (e.pattern === 1) return this.sprites.comet
      if (e.pattern === 2) return this.sprites.hive
      if (e.pattern === 3) return this.sprites.orbit
      if (e.pattern === 4) return this.sprites.fort
      if (e.pattern === 5) return this.sprites.spear
      if (e.pattern === 7) return this.sprites.core
      return this.sprites.mega
    }
    if (e.kind === "boss") return this.sprites.boss
    if (e.kind === "pod") return this.sprites.pod
    if (e.kind === "bee") return this.sprites.bee
    return e.tint === "blue" ? this.sprites.blue : this.sprites.red
  }

  private flashFor(e: Enemy) {
    if (e.pattern === 1) return this.sprites.cometFlash
    if (e.pattern === 2) return this.sprites.hiveFlash
    if (e.pattern === 3) return this.sprites.orbitFlash
    if (e.pattern === 4) return this.sprites.fortFlash
    if (e.pattern === 5) return this.sprites.spearFlash
    if (e.pattern === 7) return this.sprites.coreFlash
    return this.sprites.megaFlash
  }

  private musicBed(): Bed {
    if (!this.musicOn) return "off"
    if (this.mode === "victory") return "boss"
    if (this.mode === "paused" || this.mode === "gameover" || this.mode === "capture") return "off"
    if (this.stage === 15 && this.bossDefeatProcessed && this.pendingStage === 16) return "grave"
    if (this.mode === "warp") return this.landing ? "grave" : "hyper"
    if (this.wave === "boss" && (this.mode === "playing" || this.mode === "ready" || this.mode === "finale" || this.mode === "down")) {
      return this.isFinalStage() ? "phoenix" : "boss"
    }
    if (this.mode === "title") return "off"
    if (this.envId === "rocks") return "rocks"
    if (this.envId === "war") return "war"
    if (this.envId === "frost") return "frost"
    if (this.envId === "grave") return "grave"
    if (this.envId === "sun") return "sun"
    if (this.envId === "magma") return "magma"
    return "combat"
  }

  private drawHud(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = "#07080e"
    ctx.fillRect(0, 0, W, 16)
    ctx.fillRect(0, H - 16, W, 16)
    ctx.fillStyle = "#3ee0ff"
    ctx.fillRect(0, 15, W, 1)
    ctx.fillRect(0, H - 16, W, 1)
    drawText(ctx, "1UP", 4, 2, "#ffb000")
    drawText(ctx, pad(this.score), 4, 10, "#f4f4f4")
    drawText(ctx, "HI", W - 4, 3, "#ffb000", "right")
    drawText(ctx, pad(this.high), W - 4, 10, "#f4f4f4", "right")
    const ships = Math.max(0, Math.min(6, this.lives))
    for (let i = 0; i < ships; i++) {
      ctx.drawImage(this.sprites.player, 4 + i * 10, 180, 8, 5)
    }
    drawText(ctx, `STAGE ${String(this.stage).padStart(2, "0")}`, W - 2, 182, "#f4f4f4", "right")
    if (this.combo >= 2 && this.comboT > 0) {
      drawText(ctx, `X${this.combo}`, W / 2, 4, "#ffb000", "center")
    }
    const meter = (color: string, amount: number, y: number) => {
      const x = (W / 2 - 12) | 0
      ctx.fillStyle = "#10141c"
      ctx.fillRect(x, y, 24, 2)
      ctx.fillStyle = color
      ctx.fillRect(x, y, Math.max(1, Math.round(24 * amount)), 2)
    }
    if (this.weapon !== "pulse" && this.weapon !== "ice" && this.weapon !== "magma" && this.weapon !== "overload" && this.weapon !== "orb" && this.weapon !== "meteor" && this.weapon !== "plasma" && this.weapon !== "hunter" && this.weapon !== "acid" && this.weapon !== "stinger" && this.weapon !== "drone" && this.weapon !== "quill" && this.weapon !== "ring" && this.weapon !== "shard" && this.weapon !== "glacier" && this.weapon !== "surge" && this.weaponT > 0) {
      const label = this.weapon === "spread" ? "SPR" : this.weapon === "lance" ? "LNC" : "RPD"
      const color = this.gemColor(this.weapon)
      drawText(ctx, label, W / 2, 182, color, "center")
      meter(color, this.weaponT / WEAPON_TIME, 178)
    } else if (this.shieldT > 0) {
      drawText(ctx, "SHD", W / 2, 182, "#3ee0ff", "center")
    } else if (this.tractorT > 0) {
      drawText(ctx, "TRC", W / 2, 182, "#4a74ff", "center")
    }
    if (this.shieldT > 0) {
      const onWeapon = this.weapon !== "pulse" && this.weapon !== "ice" && this.weapon !== "magma" && this.weapon !== "overload" && this.weapon !== "orb" && this.weapon !== "meteor" && this.weapon !== "plasma" && this.weapon !== "hunter" && this.weapon !== "acid" && this.weapon !== "stinger" && this.weapon !== "drone" && this.weapon !== "quill" && this.weapon !== "ring" && this.weapon !== "shard" && this.weapon !== "glacier" && this.weapon !== "surge" && this.weaponT > 0
      meter(this.shieldFlash > 0 ? "#f4f4f4" : "#7ee8ff", this.shieldT / SHIELD_TIME, onWeapon ? 173 : 178)
    }
  }

  private drawBanner(ctx: CanvasRenderingContext2D) {
    if (this.mode === "ready") {
      if (this.revive) {
        drawText(ctx, "READY", W / 2, 28, "#ffb000", "center", 2)
      } else {
        const bossHere = this.enemies.some((e) => e.alive && e.kind === "mega")
        if (this.wave === "boss" && bossHere && this.bannerT > 1.05) {
          const blink = Math.floor(this.time * 8) % 2 === 0
          drawText(ctx, "WARNING", W / 2, 24, blink ? "#ff4040" : "#6a2020", "center")
          drawText(ctx, "BOSS INCOMING", W / 2, 36, "#f4f4f4", "center")
        } else if (this.wave === "boss" && bossHere) {
          drawText(ctx, "BOSS INCOMING", W / 2, 24, "#f4f4f4", "center")
          if (this.bossPattern !== 6) drawText(ctx, this.bossName, W / 2, 36, "#ffb000", "center")
        } else {
          const top = this.wave === "dance" ? "BONUS" : `STAGE ${String(this.stage).padStart(2, "0")}`
          const sub = this.wave === "dance" ? "DANCE" : "READY"
          this.ink(ctx, top, W / 2, 24, "#f4f4f4")
          this.ink(ctx, sub, W / 2, 36, "#ffb000")
        }
      }
    } else if (this.mode === "down" && this.lives > 0 && this.bannerT < 1.85) {
      drawText(ctx, "READY", W / 2, 28, "#ffb000", "center", 2)
    } else if (this.mode === "bonus") {
      drawText(ctx, this.bannerTop, W / 2, 86, "#f4f4f4", "center")
      drawText(ctx, this.bannerSub, W / 2, 98, "#ffb000", "center")
    } else if (this.mode === "capture") {
      drawText(ctx, "CAPTURED", W / 2, 92, "#ff4040", "center")
    } else if (this.mode === "paused") {
      drawText(ctx, "PAUSED", W / 2, 92, "#ffb000", "center")
    } else if (this.mode === "arrive") {
      const info = sectorFor(this.stage + 1)
      drawText(ctx, "ARRIVED", W / 2, 78, "#f4f4f4", "center")
      drawText(ctx, info.title, W / 2, 92, "#3ee0ff", "center")
    } else if (this.mode === "playing" && this.wave === "boss") {
      const mega = this.enemies.find((e) => e.alive && e.kind === "mega" && e.open && e.pattern !== 4 && e.pattern !== 3 && !(e.pattern === 1 && this.stage === 10))
      if (mega) this.ink(ctx, "CORE EXPOSED", W / 2, mega.pattern === 7 ? 124 : 150, "#ffb000")
    } else if (this.mode === "victory") {
      this.drawVictory(ctx)
    } else if (this.mode === "finale" && this.finaleT < 1.4) {
      drawText(ctx, "DESTROYED", W / 2, 72, "#f4f4f4", "center")
    } else if (this.mode === "warp") {
      this.drawWarpCard(ctx)
    } else if (this.mode === "gameover") {
      this.drawGameOver(ctx)
    }
  }

  private tickEnding(dt: number) {
    this.victoryT += dt
    const t = this.victoryT
    if (t < 0.5) this.starPush = lerp(2, 11, t / 0.5)
    else if (t < 3.5) this.starPush = 11
    else this.starPush = lerp(11, 4, clamp((t - 3.5) / 1.1, 0, 1))
    const weave = Math.sin(t * 1.7) * 22
    this.player.x = W / 2 + weave
    this.player.y = t < 0.45 ? lerp(166, 148, t / 0.45) : 148
    this.vx = Math.cos(t * 1.7) * 40
    const passes = [
      { at: 0.45, x: -14, y: 34, vx: 62, blue: false },
      { at: 0.95, x: W + 14, y: 48, vx: -70, blue: true },
      { at: 1.4, x: -14, y: 28, vx: 74, blue: true },
      { at: 1.55, x: W + 14, y: 62, vx: -66, blue: false },
      { at: 2.15, x: -16, y: 40, vx: 80, blue: false },
      { at: 2.55, x: W + 16, y: 30, vx: -76, blue: true },
    ]
    while (this.endNext < passes.length && t >= (passes[this.endNext]?.at ?? 99)) {
      const pass = passes[this.endNext]
      if (pass) this.farewell.push({ x: pass.x, y: pass.y, vx: pass.vx, blue: pass.blue, alive: true })
      this.endNext += 1
    }
    for (const foe of this.farewell) {
      if (!foe.alive) continue
      foe.x += foe.vx * dt
      if (foe.x < -28 || foe.x > W + 28) foe.alive = false
    }
    this.endCd -= dt
    if (t > 0.35 && t < 3.3 && this.endCd <= 0) {
      this.endCd = 0.22
      this.endShots.push({ x: this.player.x, y: this.player.y - 8, alive: true })
      this.muzzle = 0.08
      try {
        this.sfx.shoot()
      } catch {
        /* a shot sound must not stop the ending */
      }
    }
    for (const shot of this.endShots) {
      if (!shot.alive) continue
      shot.y -= 150 * dt
      if (shot.y < 10) {
        shot.alive = false
        continue
      }
      for (const foe of this.farewell) {
        if (!foe.alive) continue
        if (Math.abs(shot.x - foe.x) < 9 && Math.abs(shot.y - foe.y) < 8) {
          shot.alive = false
          foe.alive = false
          this.burst(foe.x, foe.y, foe.blue ? "#4a74ff" : "#ff4040", 7)
          try {
            this.sfx.explode(false)
          } catch {
            /* an explosion must not stop the ending */
          }
          break
        }
      }
    }
  }

  private drawEnding(ctx: CanvasRenderingContext2D) {
    const x = this.player.x
    const y = this.player.y
    if (this.starPush > 2) {
      const trail = Math.min(16, Math.round(this.starPush))
      ctx.fillStyle = "#3ee0ff"
      ctx.fillRect(Math.round(x) - 1, Math.round(y) + 4, 2, trail)
      ctx.fillStyle = "#f4f4f4"
      ctx.fillRect(Math.round(x), Math.round(y) + 4, 1, Math.max(2, trail - 4))
    }
    for (const foe of this.farewell) {
      if (!foe.alive) continue
      const spr = foe.blue ? this.sprites.blue : this.sprites.red
      this.stamp(ctx, spr, Math.round(foe.x - spr.width / 2), Math.round(foe.y - spr.height / 2), spr.width, spr.height)
    }
    for (const shot of this.endShots) {
      if (!shot.alive) continue
      ctx.fillStyle = "#3ee0ff"
      ctx.fillRect(Math.round(shot.x) - 1, Math.round(shot.y) - 4, 2, 6)
      ctx.fillStyle = "#f4f4f4"
      ctx.fillRect(Math.round(shot.x), Math.round(shot.y) - 3, 1, 3)
    }
    this.drawShip(ctx, x, y, false, "pulse")
    for (const p of this.particles) {
      if (!p.alive || p.kind === "shell" || p.kind === "mote") continue
      ctx.globalAlpha = Math.max(0, p.life / p.max)
      ctx.fillStyle = p.color
      ctx.fillRect(p.x | 0, p.y | 0, 1, 1)
    }
    ctx.globalAlpha = 1
  }

  private drawVictory(ctx: CanvasRenderingContext2D) {
    if (this.victoryT < 3.15) return
    const fade = clamp((this.victoryT - 3.15) / 0.4, 0, 1)
    ctx.globalAlpha = fade
    ctx.fillStyle = "rgba(7,6,12,0.72)"
    ctx.fillRect(18, 16, W - 36, this.nameOn ? 118 : 104)
    ctx.fillStyle = "#ff5a12"
    ctx.fillRect(28, 22, W - 56, 1)
    drawText(ctx, "GALAXA", W / 2, 30, "#ffb000", "center")
    drawText(ctx, "COMPLETE", W / 2, 42, "#f4f4f4", "center")
    drawText(ctx, "SCORE", W / 2, 56, "#ffb000", "center")
    drawText(ctx, pad(this.score), W / 2, 68, "#f4f4f4", "center", 2)
    if (this.score > this.runHigh && this.score > 0) {
      const blink = Math.floor(this.time * 4) % 2 === 0
      drawText(ctx, "NEW HIGH", W / 2, 86, blink ? "#ffb000" : "#f4f4f4", "center")
    }
    if (this.nameOn) {
      const letters = [0, 1, 2].map((i) => String.fromCharCode(65 + (this.name[i] ?? 0)))
      letters.forEach((ch, i) => {
        const on = i === this.nameAt
        drawText(ctx, ch, W / 2 - 16 + i * 16, 100, on ? "#ffb000" : "#f4f4f4", "center", 2)
      })
      drawText(ctx, "FIRE LOCKS", W / 2, 120, "#9a9078", "center")
      ctx.globalAlpha = 1
      return
    }
    drawText(ctx, "FIRE PLAYS AGAIN", W / 2, 102, "#f4f4f4", "center")
    ctx.globalAlpha = 1
  }

  private ink(
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    color: string,
    align: "left" | "center" | "right" = "center",
  ) {
    const w = text.length * 4 + 4
    const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x - 2
    ctx.fillStyle = "#0a0614"
    ctx.fillRect(left | 0, y - 1, w, 7)
    drawText(ctx, text, x, y, color, align)
  }

  private drawWarpCard(ctx: CanvasRenderingContext2D) {
    const t = this.warpT
    const bonus = `+${this.clearBonus}`
    if (!this.bossDefeatProcessed) {
      if (t < 1.6) {
        this.ink(ctx, this.bannerTop || "CLEAR", W / 2, 40, "#f4f4f4")
        this.ink(ctx, bonus, W / 2, 52, "#ffb000")
      } else if (t < 2.75) {
        this.drawCharge(ctx, t)
      } else {
        this.ink(ctx, "TRAVELING", 8, 168, "#3ee0ff", "left")
      }
      return
    }
    if (this.landing && this.bossDefeatProcessed) {
      if (t < 1.1) {
        this.ink(ctx, "BOSS DESTROYED", W / 2, 40, "#f4f4f4")
        this.ink(ctx, bonus, W / 2, 52, "#ffb000")
      } else if (t < 2.2) {
        this.ink(ctx, "MISSION COMPLETE", W / 2, 36, "#f4f4f4")
        this.ink(ctx, bonus, W / 2, 52, "#ffb000")
      } else if (t < 3.5) {
        this.ink(ctx, "DESCENT", W / 2, 36, "#ffb060")
        this.ink(ctx, "PLANET AHEAD", W / 2, 48, "#f4f4f4")
      } else {
        this.ink(ctx, "TOUCHDOWN", W / 2, 36, "#f4f4f4")
        this.ink(ctx, "PLANET SURFACE", W / 2, 48, "#7ee0ff")
      }
      return
    }
    if (this.descent && this.bossDefeatProcessed) {
      const blink = Math.floor(this.time * 8) % 2 === 0
      if (t < 0.85) {
        this.ink(ctx, "BOSS DESTROYED", W / 2, 40, "#f4f4f4")
        this.ink(ctx, bonus, W / 2, 52, "#ffb000")
      } else if (t < 3.5) {
        this.ink(ctx, "WARNING", W / 2, 36, blink ? "#ff4040" : "#6a2020")
        this.ink(ctx, "LOST CONTROL", W / 2, 48, "#f4f4f4")
        this.ink(ctx, "SUCKED IN", W / 2, 60, "#ffb000")
      }
      return
    }
    if (t < 1.1) {
      this.ink(ctx, "BOSS DESTROYED", W / 2, 40, "#f4f4f4")
      this.ink(ctx, bonus, W / 2, 52, "#ffb000")
    } else if (t < 2.2) {
      this.ink(ctx, "MISSION COMPLETE", W / 2, 36, "#f4f4f4")
      this.ink(ctx, "BOSS BONUS", W / 2, 48, "#ffb000")
      this.ink(ctx, bonus, W / 2, 60, "#f4f4f4")
    } else if (t < 2.75) {
      this.drawCharge(ctx, t)
    } else {
      this.ink(ctx, "TRAVELING", 8, 168, "#3ee0ff", "left")
    }
  }

  private drawCharge(ctx: CanvasRenderingContext2D, t: number) {
    const k = Math.min(1, Math.max(0, (t - 1.6) / 1.15))
    this.ink(ctx, "HYPERDRIVE", W / 2, 36, "#3ee0ff")
    this.ink(ctx, "CHARGING", W / 2, 48, "#f4f4f4")
    const slots = 10
    const filled = Math.round(k * slots)
    for (let i = 0; i < slots; i++) {
      ctx.fillStyle = i < filled ? "#3ee0ff" : "#1a3048"
      ctx.fillRect(W / 2 - 24 + i * 5, 60, 3, 5)
    }
  }

  private drawGameOver(ctx: CanvasRenderingContext2D) {
    drawText(ctx, "GAME OVER", W / 2, 28, "#ff4040", "center")
    drawText(ctx, "SCORE", W / 2, 42, "#ffb000", "center")
    drawText(ctx, pad(this.score), W / 2, 52, "#f4f4f4", "center")
    if (this.nameOn) {
      const fresh = this.score > this.runHigh && this.score > 0
      drawText(ctx, fresh ? "NEW HIGH" : "ENTER NAME", W / 2, 66, "#ffb000", "center")
      const blink = Math.floor(this.time * 4) % 2 === 0
      const letters = [0, 1, 2].map((i) => String.fromCharCode(65 + (this.name[i] ?? 0)))
      letters.forEach((ch, i) => {
        const on = i === this.nameAt
        const x = W / 2 - 14 + i * 14
        drawText(ctx, ch, x, 82, on ? "#ffb000" : "#f4f4f4", "center", 2)
        if (on && blink) {
          ctx.fillStyle = "#ffb000"
          ctx.fillRect(x - 4, 94, 8, 1)
        }
      })
      drawText(ctx, "SLIDE MOVE", W / 2, 108, "#f4f4f4", "center")
      drawText(ctx, "FIRE LOCKS", W / 2, 118, "#9a9078", "center")
      return
    }
    if (this.score > this.runHigh && this.score > 0) drawText(ctx, "NEW HIGH", W / 2, 66, "#ffb000", "center")
    drawText(ctx, "HIGH SCORES", W / 2, 80, "#ffb000", "center")
    const rows = this.board.slice(0, 5)
    if (!rows.length) drawText(ctx, "NONE YET", W / 2, 94, "#9a9078", "center")
    rows.forEach((row, i) => {
      drawText(ctx, `${i + 1} ${row.name} ${pad(row.score)}`, W / 2, 94 + i * 8, "#f4f4f4", "center")
    })
    if (this.bannerT <= 0) {
      const dim = Math.floor(this.time * 2) % 2 === 0
      drawText(ctx, `CONTINUE ${String(this.stage).padStart(2, "0")}`, W / 2, 148, "#ffb000", "center")
      drawText(ctx, "TAP CONTINUE", W / 2, 160, dim ? "#f4f4f4" : "#6e5a32", "center")
    }
  }

  private emit() {
    const boardSig = this.board.map((row) => `${row.name}${row.score}`).join(",")
    const sig = `${this.mode}|${this.score}|${this.high}|${this.lives}|${this.stage}|${this.pickStage}|${this.sfxOn ? 1 : 0}|${this.musicOn ? 1 : 0}|${this.nameOn ? 1 : 0}|${this.twin ? 2 : 1}|${boardSig}`
    if (sig === this.lastSig) return
    this.lastSig = sig
    this.hooks.onHud({
      mode: this.mode,
      score: this.score,
      high: this.high,
      lives: this.lives,
      stage: this.stage,
      pick: this.pickStage,
      sfx: this.sfxOn,
      music: this.musicOn,
      naming: this.nameOn,
      ships: this.twin ? 2 : 1,
      scores: this.board.map((row) => ({ name: row.name, score: row.score })),
    })
  }

  private load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY)
      if (!raw) return
      const data = JSON.parse(raw) as {
        version?: number
        high?: number
        board?: { name?: string; score?: number }[]
        twin?: boolean
        warpSeen?: boolean
        sfx?: boolean
        music?: boolean
      }
      if (typeof data.high === "number" && Number.isFinite(data.high)) {
        this.high = Math.max(0, Math.floor(data.high))
        this.runHigh = this.high
      }
      if (Array.isArray(data.board)) {
        this.board = data.board
          .filter((row) => row && typeof row.score === "number" && Number.isFinite(row.score))
          .map((row) => ({
            name: String(row.name ?? "GAL")
              .toUpperCase()
              .replace(/[^A-Z]/g, "")
              .padEnd(3, "A")
              .slice(0, 3),
            score: Math.max(0, Math.floor(row.score ?? 0)),
          }))
          .sort((a, b) => b.score - a.score)
          .slice(0, 8)
      } else if (this.high > 0) {
        this.board = [{ name: "GAL", score: this.high }]
      }
      this.high = Math.max(this.high, this.board[0]?.score ?? 0)
      this.runHigh = this.high
      if (typeof data.twin === "boolean") this.twin = data.twin
      if (typeof data.warpSeen === "boolean") this.warpSeen = data.warpSeen
      if (typeof data.sfx === "boolean") {
        this.sfxOn = data.sfx
        this.sfx.setSfx(this.sfxOn)
      }
      if (typeof data.music === "boolean") {
        this.musicOn = data.music
        this.sfx.setMusic(this.musicOn)
      }
    } catch {
      /* ignore broken saves */
    }
  }

  private persist() {
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({ version: 2, high: this.high, board: this.board, twin: this.twin, warpSeen: this.warpSeen, sfx: this.sfxOn, music: this.musicOn }),
      )
    } catch {
      /* private mode */
    }
  }
}
