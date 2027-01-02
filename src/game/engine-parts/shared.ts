import { COMET, CORE, DRAGON, FORT, HIVE, MEGA, ORBIT } from "@/game/sprites"

// Types, tuning constants and small helpers shared by the engine files.
export const W = 160
export const H = 192

export const STEP = 1 / 60
export const SPEED = 96
export const SAVE_KEY = "galaxa.save.v1"
export const FLASH: Record<string, string> = {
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
  | "intro"
  | "ending"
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
  autoFire: boolean
  tip: string
  tipKind: "tip" | "unlock"
  ship: string
  unlocked: string[]
  daily: boolean
  dailyDate: string
  dailyRules: string
  dailyBest: number
  shake: boolean
  vibrate: boolean | null // null where the device can't vibrate
  novaReady: boolean // the Nova is charged (arsenal.ts)
  // Boss Rush / Endless (modes.ts): the kind of run on, and each mode's bests.
  runKind: "story" | "rush" | "endless"
  rushBest: { bosses: number; time: number; score: number }
  endlessBest: { stage: number; score: number }
  stats: {
    games: number
    playSeconds: number
    bestStage: number
    enemies: number
    shipsLost: number
    bossKills: number
    gems: Record<string, number>
    dailies: number
    bosses: number
    best: number
  }
  scores: { name: string; score: number }[]
}

export type Kind = "bee" | "butterfly" | "boss" | "mega" | "dancer" | "pod" | "miner" | "cinder"
export type EnterStyle =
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
export type Spot = { col: number; row: number; kind: Kind; x?: number; y?: number; side?: number }
export type BossMove = "sweep" | "center" | "dive" | "cross" | "reposition" | "feint" | "flare" | "nova" | "ice" | "glaze" | "rift" | "cannons" | "barrage" | "overload" | "hover" | "drones" | "meteor" | "beam" | "acid" | "sting" | "swarm" | "solar" | "ring" | "swoop" | "shard" | "glacier" | "breath" | "surge" | "slam" | "eyes" | "burst" | "firebreath" | "rain" | "bay" | "well" | "lash" | "lay" | "copy" | "ghosts" | "ram" | "plunge" | "siphon" | "submerge" | "tailslam" | "pillars" | "drain"
export type BossPoseName = "idle" | "move" | "attack"
export type Tint = "gold" | "red" | "blue" | "cyan"
export type Wave = "swarm" | "boss" | "dance"

export type Enemy = {
  id: number
  // The last spread volley that hurt it (a boss takes one hit per volley).
  lastVolley?: number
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

export type Weapon = "pulse" | "spread" | "lance" | "rapid" | "ice" | "magma" | "overload" | "orb" | "meteor" | "plasma" | "hunter" | "acid" | "stinger" | "drone" | "quill" | "ring" | "shard" | "glacier" | "surge" | "egg" | "mine" | "cinder"
export type GemKind = "spread" | "lance" | "rapid" | "shield" | "bomb" | "tractor"
export type Bullet = {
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
  // How much a hit takes off (the lance's beams hit hardest: LANCE_DAMAGE).
  dmg: number
  // The spread volley it belongs to (0 if none): one volley hurts a boss once.
  volley: number
}
// Each gun has its job: the lance is the heavy hitter (slow, but every beam
// does this much and pierces), spread covers a crowd but hits softly, and
// rapid is a steady stream in between.
export const LANCE_DAMAGE = 4
// Against a boss a beam does less, or the lance would finish one in about
// 5 seconds; at this it's still the quickest gun on a boss (about 7 to 8 s,
// against about 12 for rapid and 14 for the plain gun).
export const LANCE_BOSS_DAMAGE = 2.5
export type Gem = { x: number; y: number; vx: number; vy: number; kind: GemKind; alive: boolean; t: number }
export type PKind = "ember" | "shell" | "spark" | "mote"

export const GEMS: GemKind[] = ["spread", "lance", "rapid", "shield", "bomb", "tractor"]
// The chance a gem is the gun you're already holding, before the bag's own
// pick (which can land on it too): about half of all drops end up a match.
export const SAME_GUN_CHANCE = 0.33
export const GEM_BAG: GemKind[] = [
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
// How long each weapon level lasts, in seconds, before it drops a level
// (level 1 drops back to the plain gun). Catching the same weapon again
// levels it up and starts the new level's time; the stronger the level, the
// shorter it lasts. Level 1's time leaves room for two or three more drops,
// so there's usually a chance to level up: arsenal.ts.
export const WEAPON_TIMES = [0, 30, 25, 15] as const
export function weaponTime(lv: number): number {
  return WEAPON_TIMES[Math.max(1, Math.min(3, Math.floor(lv)))] ?? 15
}
export const SHIELD_TIME = 6
export const TRACTOR_TIME = 12
export const DOWN_WAIT = 2.5
export const BOSSES: { pattern: number; name: string; tint: Tint }[] = [
  { pattern: 7, name: "CORE", tint: "red" },
  { pattern: 1, name: "DART", tint: "gold" },
  { pattern: 0, name: "RAM", tint: "blue" },
  { pattern: 3, name: "BROOD QUEEN", tint: "gold" },
  { pattern: 4, name: "LEVIATHAN", tint: "blue" },
  { pattern: 7, name: "CORE", tint: "red" },
  { pattern: 5, name: "PHOENIX", tint: "red" },
]
export const BOSS_ART = [MEGA, COMET, HIVE, ORBIT, FORT, DRAGON, MEGA, CORE] as const
export const DANCE: { dur: number }[] = [
  { dur: 3.1 },
  { dur: 2.8 },
  { dur: 3.2 },
  { dur: 3.0 },
  { dur: 2.8 },
  { dur: 3.8 },
  { dur: 3.2 },
]
export const DANCE_TOTAL = DANCE.reduce((sum, step) => sum + step.dur, 0)
export const DANCERS = 8
export const PRIZE_WORDS = ["GREAT", "NICE", "BRAVO", "SUPER"]
export const FINALE_CUES: { t: number; x: number; y: number; c: string; form: number; big: boolean }[] = [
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
export type Particle = {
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
export type Popup = { x: number; y: number; life: number; text: string; color: string; alive: boolean }
export type Star = { x: number; y: number; v: number; c: string; a: number }

export const GAME_KEYS = new Set([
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

export function clamp(v: number, a: number, b: number) {
  return Math.max(a, Math.min(b, v))
}

export function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t
}

export function easeInOut(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - ((-2 * t + 2) ** 2) / 2
}

export function gemMark(kind: GemKind) {
  if (kind === "rapid") return "R"
  if (kind === "spread") return "S"
  if (kind === "lance") return "L"
  if (kind === "shield") return "H"
  if (kind === "bomb") return "B"
  return "T"
}

export function pad(n: number) {
  return String(Math.min(999999, Math.max(0, Math.floor(n)))).padStart(6, "0")
}


export type Flow =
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

export const FLOW_NEXT: Record<Flow, Flow[]> = {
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
