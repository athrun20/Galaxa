// Galaxa game engine. The Game class is split across files:
//   engine.ts                    core: state, input, main loop, enemies, shots, collisions, scoring, warps, saving
//   engine-parts/shared.ts       types, tuning constants and small helpers
//   engine-parts/waves.ts        enemy formations, entry paths, dance stages
//   engine-parts/boss-ai.ts      boss spawning, movement, attack choice, core/titan attacks
//   engine-parts/boss-ice.ts     leviathan and frost attacks
//   engine-parts/boss-fire.ts    dragon, solar and phoenix attacks
//   engine-parts/boss-void.ts    void, clone, brood queen and voidwing attacks
//   engine-parts/assets.ts       loading boss sprites and world plates
//   engine-parts/draw-*.ts       drawing: world/backgrounds, playfield, bosses, HUD
//   engine-parts/debug-hooks.ts  window.__galaxa test/cheat hooks (dev builds only)

import { BOSS_ART, type BossMove, type BossPoseName, type Bullet, DOWN_WAIT, type Enemy, type EnterStyle, FINALE_CUES, FLASH, FLOW_NEXT, type Flow, GAME_KEYS, GEM_BAG, type Gem, LANCE_BOSS_DAMAGE, LANCE_DAMAGE, type GemKind, H, type Hud, type Mode, PRIZE_WORDS, type Particle, type Popup, SAME_GUN_CHANCE, SAVE_KEY, SHIELD_TIME, SPEED, STEP, type Star, TRACTOR_TIME, W, type Wave, type Weapon, clamp, lerp, weaponTime } from "./engine-parts/shared"
import { TITAN_CORE, TITAN_FALL, TITAN_ROAR, TITAN_TOP, type TitanMethods, titanMethods } from "./engine-parts/titan"
import { type CraterMethods, craterMethods } from "./engine-parts/crater"
import { PHOENIX_BURST, PHOENIX_FALL, PHOENIX_IMPACT, type PhoenixMethods, phoenixMethods } from "./engine-parts/phoenix"
import { type PhoenixSunMethods, phoenixSunMethods } from "./engine-parts/phoenix-sun"
import { type Bed, Sfx } from "@/game/audio"
import { textPixels } from "@/game/font"
import { type Decor, type EnvId, drawDecor as paintDecor, sectorFor, seedDecor, skyColor, starColors, updateDecor as stepDecor } from "@/game/sectors"
import { BEE, BOSS, BUTTER, COMET, CORE, CORE_PAL, DRAGON, DRAGON_LEFT, DRAGON_PAL, DRAGON_RIGHT, FORT, HIVE, LANCE_SHIP, MEGA, MINER, MINER_PAL, CINDER, CINDER_PAL, ORBIT, PAL, PLAYER, POD, RAPID_SHIP, SPREAD_SHIP, bake, corePose, dragonPose, poseRows, type BossPose } from "@/game/sprites"
import { HOLE_X, HOLE_Y } from "@/game/worlds"
import { holeDark } from "@/game/blackhole"
import { ENTRY_EVENTS, lightningStruck } from "@/game/atmosphere"
import { HOLE_EXIT, LAND_FOUND, LAND_STORY, SWALLOW } from "./engine-parts/draw-world"
import { wavesMethods, type WavesMethods } from "./engine-parts/waves"
import { bossAiMethods, type BossAiMethods } from "./engine-parts/boss-ai"
import { bossIceMethods, type BossIceMethods } from "./engine-parts/boss-ice"
import { bossFireMethods, type BossFireMethods } from "./engine-parts/boss-fire"
import { bossVoidMethods, type BossVoidMethods } from "./engine-parts/boss-void"
import { assetsMethods, type AssetsMethods } from "./engine-parts/assets"
import { drawWorldMethods, type DrawWorldMethods } from "./engine-parts/draw-world"
import { drawPlayMethods, type DrawPlayMethods } from "./engine-parts/draw-play"
import { drawFireBossesMethods, type DrawFireBossesMethods } from "./engine-parts/draw-fire-bosses"
import { drawIceVoidBossesMethods, type DrawIceVoidBossesMethods } from "./engine-parts/draw-ice-void-bosses"
import { drawHudMethods, type DrawHudMethods } from "./engine-parts/draw-hud"
import { installDebugHooks } from "./engine-parts/debug-hooks"
import { asset } from "./asset"
import { SHIPS, type ShipId, shipById } from "./ships"
import { type DailyRules, dailyRules, describeDaily, seededRandom, todayKey } from "./daily"
import { type IntroMethods, type IntroState, introMethods } from "./engine-parts/intro"
import { type EndingMethods, type EndingState, endingMethods } from "./engine-parts/ending"
import { type FlybyMethods, type FlybyState, flybyMethods } from "./engine-parts/flyby"
import { VOIDWING_FALL, type VoidwingMethods, voidwingMethods } from "./engine-parts/voidwing"
import { VOID_FALL, type VoidBossMethods, voidBossMethods } from "./engine-parts/voidboss"
import { BROOD_FALL, type BroodMethods, broodMethods } from "./engine-parts/brood"
import { CLONE_FALL, CLONE_LIFE, type CloneMethods, cloneMethods } from "./engine-parts/clone"
import { type FormationMethods, type FormMotion, formationMethods } from "./engine-parts/formations"
import { LEVI_FALL, type LeviathanMethods, leviathanMethods, type Shard } from "./engine-parts/leviathan"
import { horizonAt } from "@/game/solar-scene"
import { type World1Methods, world1Methods } from "./engine-parts/world1"
import { type Cheer, type FirstsMethods, firstsMethods } from "./engine-parts/firsts"
import { type Dust, type GravityMethods, gravityMethods, type Shred, type Sling } from "./engine-parts/gravity"
import { type Dart, type DepthsMethods, depthsMethods, type Rockfall } from "./engine-parts/depths"
import { type EscapeMethods, escapeMethods } from "./engine-parts/escape"
import { type FrostCoreMethods, frostCoreMethods } from "./engine-parts/frostcore"
import { type FrostLifeMethods, type IceCrack, type Icefall, frostLifeMethods } from "./engine-parts/frostlife"
import { type LeviThawMethods, type ThawShard, leviThawMethods } from "./engine-parts/levithaw"
import { type CoreChargeMethods, coreChargeMethods } from "./engine-parts/corecharge"
import { type TitanWakeMethods, titanWakeMethods } from "./engine-parts/titanwake"
import { type Bomb, type FireBird, type Geyser, type MagmaLifeMethods, magmaLifeMethods } from "./engine-parts/magmalife"
import { type LavaDrop, type TitanForgeMethods, titanForgeMethods } from "./engine-parts/titanforge"
import { type PhoenixHeistMethods, phoenixHeistMethods } from "./engine-parts/phoenixheist"
import { startPrewarm } from "./prewarm"
import { type IceChunk, type LeviIceMethods, type LeviSeaMethods, type SeaCrack, leviIceMethods, leviSeaMethods } from "./engine-parts/leviice"
import { type Flare, SUN_DIVE, SUN_DIVE_FROM, type SunfireMethods, sunfireMethods } from "./engine-parts/sunfire"
import { type EventMethods, eventMethods, type Meteor, type RescuePod, type Ufo, type Wingman } from "./engine-parts/events"
import { skinFor } from "./enemy-skins"
import { type EnemyTrickMethods, enemyTrickMethods } from "./engine-parts/enemytricks"
import { type ArsenalMethods, arsenalMethods } from "./engine-parts/arsenal"
import { type TitleCoverMethods, titleCoverMethods } from "./engine-parts/title-cover"
import { type ModeMethods, type RunKind, modeMethods } from "./engine-parts/modes"

export { W, H } from "./engine-parts/shared"
export type { Mode, Hud } from "./engine-parts/shared"

// When one stage flows straight into the next: the pause before the new
// swarm starts flying in, and how long the stage number at the bottom blinks.
const FLOW_BREATH = 0.7
const STAGE_FLASH = 1.2

// How long the depth to the power source shows as a world 4 stage begins.
const DEPTH_SHOW = 3.2

// The longest a cleared stage waits for rocks still flying (seconds).
const CLEAR_HOLD = 3
// How long each gun's shot counts against its on-screen limit at least: about
// the time it takes to fly from the ship to mid-screen (tryFire); for spread,
// the time its slanted side shots take to leave the screen.
const MIN_FLIGHT: Partial<Record<Weapon, number>> = { pulse: 0.67, spread: 1.05, rapid: 0.56, lance: 0.44 }
// The longest a cleared stage waits for a bonus UFO still crossing or a
// rescue pod still drifting down, so they can be shot (events.ts hurries the
// pod along once the stage is clear).
const EVENT_HOLD = 9

// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging
export class Game {
  ctx: CanvasRenderingContext2D
  sfx = new Sfx()
  raf = 0
  dead = false
  acc = 0
  last = 0
  time = 0
  mode: Mode = "title"
  pausedFrom: Mode = "playing"
  score = 0
  high = 0
  runHigh = 0
  lives = 3
  stage = 1
  pickStage = 1
  nextLife = 10000
  firstGemDropped = false
  // Fire without holding a button. Defaults to on for touch screens; saved in Options.
  autoFire = false
  // One-time tips: each shows once, the first time its thing appears, and is remembered.
  tipsSeen: string[] = []
  tip = ""
  tipT = 0
  tipKind: "tip" | "unlock" = "tip"
  // Ship designs: which one you fly, which you've unlocked, and progress toward the rest.
  shipId: ShipId = "classic"
  unlocked: ShipId[] = ["classic"]
  bossesBeaten: number[] = []
  runClears = 0
  runGems: string[] = []
  runScoreBase = 0
  unlockCheckT = 0
  // Daily Challenge: today's rules while a daily run is on (null otherwise), its
  // seeded random numbers for gameplay, and the best daily score for that date.
  daily: DailyRules | null = null
  // Boss Rush and Endless (modes.ts): which kind of run is on, the Endless
  // lap (0 for the first), the rush's clock and bosses beaten, each mode's
  // bests, and the stage picked before a mode started.
  runKind: RunKind = "story"
  // For the later ships' goals: the stage this game started on, whether a
  // gun reached MAX, Novas fired, and which run was just won (if one was).
  runStart = 1
  runMaxed = false
  runNovas = 0
  wonRun: "story" | "rush" | null = null
  lap = 0
  rushClock = 0
  rushBosses = 0
  rushBest = { bosses: 0, time: 0, score: 0 }
  endlessBest = { stage: 0, score: 0 }
  pickBeforeMode = 1
  dailyRandom: (() => number) | null = null
  dailyBest: { date: string; score: number } = { date: "", score: 0 }
  pickBeforeDaily = 1
  // Opening cutscene: plays the first time someone starts a game (Watch Intro replays it).
  intro: IntroState | null = null
  // The ending cutscene, while it plays.
  ending: EndingState | null = null
  // The CORE's flyby on stage 3, while it happens; whether it has happened on
  // this visit to stage 3; and whether the player has met the CORE this run.
  flyby: FlybyState | null = null
  flybyDone = false
  coreMet = false
  introSeen = false
  // Options: screen shake and vibration (vibration only where the device supports it).
  shakeOn = true
  vibrateOn = true
  canVibrate = typeof navigator !== "undefined" && typeof navigator.vibrate === "function"
  // Lifetime stats, kept on this device.
  stats = {
    games: 0,
    playSeconds: 0,
    bestStage: 0,
    enemies: 0,
    shipsLost: 0,
    bossKills: 0,
    gems: {} as Record<string, number>,
    dailies: 0,
  }
  bannerT = 0
  diveClock = 1.4
  enterStyle: EnterStyle = "column"
  reliefSent = false
  swept = false
  fireCd = 0
  muzzle = 0
  hitstop = 0
  trauma = 0
  reduced: boolean
  vx = 0
  sfxOn = true
  musicOn = true
  combo = 0
  comboT = 0
  twin = false
  titleLeft = false
  titleRight = false
  stageClean = true
  bossFought = false
  bossEntered = false
  bossMercy = 0
  voidBirth = false
  broodBirth = false
  voidScale = 1
  voidClock = 0
  bossFall = 0
  titanRocks: { x: number; y: number; vx: number; vy: number; life: number; big: boolean }[] = []
  bossTier = 1
  bossAdds = false
  hyperdriveAuthorized = false
  hyperdriveActive = false
  warpPermit = false
  bossDefeatProcessed = false
  bossWarningShown = false
  bossState = "NO_BOSS"
  hyperdriveCompleted = false
  pendingStage: number | null = null
  flow: Flow = "STAGE_ACTIVE"
  wavesCleared = 0
  armWave = false
  bendFrom: EnvId | null = null
  bendNoted = false
  trace = false
  notes: string[] = []
  bossX = W / 2
  bossY = 40
  bossAct: BossMove = "sweep"
  bossLast: BossMove = "center"
  bossActT = 0
  bossActDur = 2.2
  bossFromX = W / 2
  bossFromY = 34
  bossAimX = W / 2
  meteorAimY = 120
  eruptT = 0
  eruptPlayed = false
  eruptHit = false
  eruptFace = false
  eruptCrown = false
  bossLane = W / 2
  broodPerch = 40
  novaSafe = W / 2
  novaSkip = 2
  riftGap = W / 2
  cannonWave = 0
  overloadLane = W / 2
  coreGap = 0
  iceGap = W / 2
  glazeX = -1
  cloneBeam = -1
  cloneBeamHot = false
  voidGaze = -1
  voidGazeHot = false
  wingBeam = -1
  wingBeamHot = false
  wingBeamHit = false
  // The VOIDWING's weapons: when each wing gun last fired, where each aimed
  // burst is locked, where its lance starts and ends a sweep, when it locked
  // on with missiles and opened its fighter bays, and its smoke timer.
  vwMuzzle: number[] = [-9, -9]
  vwAims: ({ x: number; y: number } | undefined)[] = []
  vwBeamFrom = 0
  vwBeamTo = 0
  vwLockAt = -9
  vwBayAt = -9
  vwSmokeAt = 0
  // Its entrance: seconds into it (-1 once it has arrived), and which way it
  // first roars past.
  vwArrive = -1
  vwArriveDir = 1
  // Which phase its attack list is on, and how far through it.
  vwTier = 0
  vwStep = 0
  // The VOID (stage 10): when each thrown rock grows back, where its gaze is,
  // which rocks it is about to throw and at what, where its tentacles will
  // strike and whether each has hit, and its attack list position.
  vdThrown: number[] = []
  vdGazeX = 80
  vdPicks: number[] = []
  vdAims: { x: number; y: number }[] = []
  vdLash: number[] = []
  vdLashHit: boolean[] = []
  vdTier = 0
  vdStep = 0
  // Its awakening: seconds into it (-1 when not waking), how shut its eyelid
  // is (-1 to blink normally), and where it is looking (null: at the player).
  vdWake = -1
  vdLid = -1
  vdLook: number | null = null
  // Until this time it doesn't blink (it stares after waking).
  vdStare = 0
  // Its roar on entering a new phase, and its last desperate move: seconds
  // into each (-1 when not happening), and whether that move was used.
  vdRage = -1
  vdConsume = -1
  vdConsumed = false
  // Most enemy shots allowed on screen at once (raised briefly by the Void's
  // last desperate move).
  foeCap = 8
  // The Brood Queen: burning acid pools on the floor (where, and when they
  // formed), and the column her dive is locked onto.
  bqPools: { x: number; t: number }[] = []
  // Slime bursting from hatched eggs (brood.ts drawSlime).
  bqSlime: { x: number; y: number; t: number; seed: number }[] = []
  bqDiveX = 80
  // The Brood Queen drawing on the power core: 1 while her link to it holds
  // (healing her), her health when it began, and when it was last broken.
  bqSiphon = 0
  bqSiphonHp = 0
  bqSiphonTop = 0
  // Seconds until a wall egg pushes out of the hive in her fight.
  wallEggNext = 6
  // World 4's end, racing up out of the planet: how far the scenery has
  // rushed by, and when the ground next shakes.
  escPush = 0
  // World 5: the power source's heat as it cools (1 hot, 0 cool; -1 when
  // not in the Frost Sector), and how long its readout has shown.
  coreHeat = -1
  heatStage = -1
  // World 6: the power source's charge as it soaks up the heat (0 to 1; -1
  // when not in the Magma Rift), the stage it was set for, and how long its
  // readout has shown (corecharge.ts).
  coreCharge = -1
  chargeStage = -1
  chargeT = -1
  // Stage 30: how long the ship has been draining the forge's heat before
  // the Titan wakes, and how long the lava's been melting back through the
  // crust in the fight (titanwake.ts).
  titanDrainT = 0
  titanMeltBack = 0
  // World 6's life and dangers (magmalife.ts): volcanic bombs, fire geysers,
  // fire birds, and when each comes next.
  bombs: Bomb[] = []
  bombNext = 3
  geysers: Geyser[] = []
  geyserNext = 3
  fireBirds: FireBird[] = []
  birdNext = 2
  magmaAmb = 1
  // The Titan's fight in its forge (titanforge.ts): its heat drain (1 while
  // the stream holds), its health and the core's charge when it began, when
  // it was last broken; the eruptions' lava, when the last came, and the
  // phase (and rage) it's in.
  forgeDrain = 0
  forgeDrainHp = 0
  forgeDrainTop = 0
  forgeDrainFrom = 0
  forgeDrainBroke = -9
  lavaDrops: LavaDrop[] = []
  forgeEruptAt = -9
  forgeTier = 0
  forgeRaged = false
  // Stage 25: the Leviathan's iceberg bursting (levithaw.ts): its flying
  // pieces, when it burst, and whether it's out (the sea broken open).
  thawShards: ThawShard[] = []
  thawBurstAt = -1
  leviFreed = false
  // The Leviathan's fight in the ice (leviice.ts): how far it's sunk under
  // the floes, where and when it comes up, where and when its tail slammed
  // down, how far the walls of ice have closed in, and its own layer to draw
  // it dimmed under the ice.
  leviUnder = 0
  leviEmergeX = 80
  leviEmergeAt = -9
  leviSlamAt = -9
  leviSlamX = 80
  leviSqueeze = 0
  leviLayer: HTMLCanvasElement | null = null
  // Its sea, alive round it (leviice.ts): flying pieces of ice, the open
  // water it leaves behind, the phase it's in, and the sea's cracks.
  iceChunks: IceChunk[] = []
  leviTrail: { x: number; y: number; t: number }[] = []
  leviTrailNext = 0
  leviLastX = 0
  leviLastY = 0
  leviTier = 0
  seaCracks: SeaCrack[] = []
  seaCrackAt = -9
  // World 5's life and dangers (frostlife.ts): falling ice, cracks racing
  // over the glacier, gusts, the shadow under the sea, shooting stars, and
  // when each comes next.
  icefalls: Icefall[] = []
  iceNext = 3
  iceCracks: IceCrack[] = []
  crackNext = 2
  gustWarned = -1
  leviShadowT = -1
  leviShadowDir = 1
  shadowNext = 4
  starT = -1
  starNext = 2
  starFrom = { x: 0, y: 0 }
  frostAmb = 1
  heatT = -1
  escRumble = 0
  bqSiphonBroke = -9
  // Her arrival (how far her wings have unfolded) and death (torn wings
  // fluttering away, and the fall clock last frame).
  bqUnfold = 1
  bqWings: { x: number; y: number; vx: number; vy: number; a: number; spin: number; big: boolean }[] = []
  bqLastFall = 0
  // How long the stage number at the bottom keeps blinking after one stage
  // flows into the next, and that stage's clear bonus.
  stageFlashT = 0
  stageFlashBonus = 0
  // When the player last fired (the Evil Clone copies it).
  shotAt = -1
  // The Evil Clone: the last shot of yours it copied and when it fired back;
  // its fake afterimages and where the real one went; its ram's start and
  // direction; and whether a fake is being drawn.
  ccLastCopy = -1
  ccLastFire = -1
  ccGhosts: { x: number; to: number; y: number; alive: boolean }[] = []
  ccRealSpot = 80
  ccFrom = 80
  ccRamFrom = { x: 24, y: 30 }
  ccRamDir = { x: 0, y: 1 }
  ccFake = false
  // Its arrival (seconds in, -1 when not arriving) and death (the pieces it
  // breaks into, and the fall clock last frame).
  ccArrive = -1
  ccPieces: { sx: number; sy: number; x: number; y: number; vx: number; vy: number; a: number; spin: number }[] = []
  ccLastFall = 0
  // Whether the Evil Clone has burst down through the clouds on this ram.
  ccDropped = false
  // Mid-stage events: the bonus UFO, the meteor shower (its clock, which
  // way the rocks fly, when the next is marked, and the marks waiting), and
  // what share of the formation must be left for each to start.
  ufo: Ufo | null = null
  // The player's shots fired lately (tryFire's point-blank limit), and a
  // count of every shot armed.
  recentShots: { t: number; lance: boolean }[] = []
  armed = 0
  volleyId = 0
  meteors: Meteor[] = []
  // Solar flares (sunfire.ts): each one's column and time into it, and the
  // time until the next one comes on its own.
  flares: Flare[] = []
  // The solar wind (sunfire.ts): time into the current gust (-1 for none),
  // which way it blows, and the time until the next.
  windT = -1
  // The dive down to the sun after arriving from the magma world (seconds into
  // it, -1 when not happening).
  sunDiveT = -1
  // The first world's journey (world1.ts): how far it has come (0 = stage 1,
  // 4 = stage 5), when it last moved, which stage its clock belongs to, when
  // that stage began, and whether the VOIDWING's distant pass has sounded.
  journey = 0
  journeyAt = 0
  journeyStage = 0
  stageStartAt = 0
  vwPassHeard = false
  vwPassAt = -1
  // Where the Moon is now (world1.ts), and when the VOIDWING's halves hit it.
  moonAt = { x: 36, y: 66, r: 36 }
  vwCraterAt = -99
  // A first being celebrated (firsts.ts), or null.
  cheer: Cheer | null = null
  // The black hole's dangers (gravity.ts): the current surge (seconds into
  // it, -1 for none) and the time until the next; the slingshot rocks and the
  // time until the next.
  surgeT = -1
  surgeNext = 9
  slings: Sling[] = []
  slingNext = 5
  // How big the black hole is drawn (it grows stage by stage) and when that
  // last moved; the torn star (seconds into it, -1 for none), when it comes
  // and from which side; and enemies' wrecks being pulled into the hole.
  holeGrow = 1
  holeShiftX = 0
  // World 4: seconds since the depth to the power source was last shown (-1
  // when not showing).
  depthT = -1
  // World 4's dangers (dart traps, falling rock) and when the next of each,
  // and the next sound of the place, comes.
  darts: Dart[] = []
  rockfalls: Rockfall[] = []
  dartNext = 3
  rockNext = 3
  ambNext = 1
  // The black hole flaring as the Void roars (1 and more: full, fading).
  holeFlare = 0
  // How long the stage has waited, its enemies all gone, for rocks to pass.
  clearHold = 0
  holeShiftY = 0
  holeGrowAt = 0
  tearT = -1
  tearAt = Infinity
  tearSide = 1
  shreds: Shred[] = []
  // Dust drifting into the black hole, and when the next speck comes.
  dust: Dust[] = []
  dustNext = 0
  // The solar storm (sunfire.ts): seconds into it (-1 for none), and the time
  // until it comes (Infinity once it has been).
  stormT = -1
  stormAt = Infinity
  sunDiveFrom = 78
  windDir = 1
  windNext = 8
  flareNext = 3.5
  showerT = -1
  showerDir = 1
  showerNext = 0
  showerMarks: { x: number; at: number }[] = []
  evUfoAt = -1
  evShowerAt = -1
  evTotal = 0
  // How many bonus UFOs in a row have been shot down (missing one resets it).
  ufoStreak = 0
  // The ambush (seconds in, -1 when none, and the squad's enemy ids), the
  // rescue pod and the wingman it frees, and when each of these starts.
  ambushT = -1
  ambushIds: number[] = []
  pod: RescuePod | null = null
  wing: Wingman | null = null
  evAmbushAt = -1
  evRescueAt = -1
  // The stage's moving formation, if any: the marching wall's offset, which
  // way it is going, the time to its next step and which note that plays;
  // and how far round its figure eight the snake has wound.
  formMotion: FormMotion = "none"
  marchX = 0
  marchY = 0
  marchDir = 1
  marchT = 0
  marchNote = 0
  snakeS = 0
  // The leviathan's arrival (seconds in, -1 when not arriving), and its
  // death (the shards it breaks into, and the fall clock last frame).
  leviArrive = -1
  leviShards: Shard[] = []
  leviLastFall = 0
  // Whether the leviathan picture was drawn mirrored last time.
  leviFlipped = false
  wingFrom = W / 2
  wingTo = W / 2
  glazeFrom = 28
  glazeTo = 92
  glazeHit = false
  glacierMask = 0
  frostHit = false
  frostFace = false
  frostFrom = 48
  frostTo = 112
  surgeDir = 1
  swoopHit = false
  swoopBurst = false
  swoopX = 80
  swoopY = 122
  swoopBuf: HTMLCanvasElement | null = null
  swoopPix: ImageData | null = null
  swoopFold: ImageData | null = null
  swoopPts: Float32Array | null = null
  swoopWingIds: number[] = []
  swoopSrcCanvas: HTMLCanvasElement | null = null
  swoopSrcSnap: ImageData | null = null
  kills = 0
  bossesDown = 0
  ruinStep = 0
  bossTick = 0
  bossWind = 0
  bossFlash = 0
  bossPose: BossPoseName = "idle"
  bossArt: { rest: HTMLCanvasElement; idle: HTMLCanvasElement; move: HTMLCanvasElement; attack: HTMLCanvasElement; open: HTMLCanvasElement; die: HTMLCanvasElement[] }[] = []
  nearCd = 0
  clearBonus = 0
  nameOn = false
  name = [0, 0, 0]
  nameAt = 0
  prevLeft = false
  prevRight = false
  prevFire = false
  board: { name: string; score: number }[] = []
  keys = new Set<string>()
  injected: Set<string> | null = null
  steer: number | null = null
  touchL = false
  touchR = false
  touchF = false
  pointerOn = false
  pointerId = -1
  pointerX = W / 2
  pointerGrab = 0
  pointerAnchor = W / 2
  pointerShip = W / 2
  pointerAim = W / 2
  nameStep = 0
  padX = 0
  padFire = false
  padStartWas = false
  // The arsenal (arsenal.ts): the gun's level, the Nova's charge (0 to 1),
  // its blast's ring (-1 none, or how long it's been going) and where it
  // went off, and whether the pad's Nova button was down last frame.
  weaponLv = 1
  lastArmed: Bullet | null = null
  nova = 0
  novaRing = -1
  novaX = 80
  novaY = 166
  padNovaWas = false
  pickUp = false
  pickDown = false
  captureT = 0
  captureId = 0
  captureFromX = 0
  captureFromY = 0
  twinWeapon: Weapon = "pulse"
  twinReward = false
  twinPhase: "off" | "approach" | "grab" | "captured" | "dock" | "active" | "done" | "cancel" = "off"
  twinScripted = false
  twinX = 80
  twinY = 36
  rescue: { x: number; y: number; alive: boolean } | null = null
  gem: Gem | null = null
  weapon: Weapon = "pulse"
  weaponT = 0
  shieldT = 0
  shieldFlash = 0
  tractorT = 0
  wave: Wave = "swarm"
  danceT = 0
  danceAge = 0
  danceFlip = 1
  danceLag = 1
  danceShift = 0
  danceMark = -1
  envId: EnvId | "" = ""
  decor: Decor[] = []
  solarWarn = 0
  heat = 0
  sunClock = 0
  coolant: { x: number; y: number; vy: number; alive: boolean; t: number } | null = null
  bannerTop = "STAGE CLEAR"
  bannerSub = "BONUS 1000"
  revive = false
  finaleT = 0
  // World 6's end (phoenixheist.ts): when the ship broke free of the
  // Phoenix's talons (-1 not yet), how far its struggle has got (0 to 1),
  // whether fire was held last frame, where the ship was when grabbed, and
  // where the Phoenix and the ship were when it broke free.
  heistBreak = -1
  // The Solar Furnace's snipers (enemytricks.ts): the commander taking aim
  // (-1 none), the wait before the next one, the aim left, and its target.
  snipeId = -1
  snipeT = 4
  snipeCharge = 0
  snipeX = 80
  snipeY = 166
  heistMeter = 0
  heistHeld = false
  heistGrabX = 80
  heistFromP = { x: 80, y: 60 }
  heistFromShip = { x: 80, y: 90 }
  finaleN = 0
  finaleMorph = false
  warpT = 0
  warpCue = 0
  warpSeen = false
  warpHeld = false
  landing = false
  descent = false
  shipSpin = 0
  shipScale = 1
  // Falling into the black hole: how stretched the ship is (along the way to
  // the hole) and how red its light has turned.
  shipStretch = 1
  shipRed = 0
  swallowed = false
  // Thrown out into the next world from the far side of the black hole:
  // seconds since (-1 when not).
  holeExitT = -1
  swallowTrail: { x: number; y: number }[] = []
  starPush = 1
  victoryT = 0
  endNext = 0
  endCd = 0
  farewell: { x: number; y: number; vx: number; blue: boolean; alive: boolean }[] = []
  endShots: { x: number; y: number; alive: boolean }[] = []
  skyStage = 1
  plates = new Map<string, HTMLCanvasElement>()
  rings = [0, 0, 0, 0, 0]
  bossPattern = 0
  bossName = "CORE"
  frameFault = ""
  prize: { x: number; y: number; kind: "ship" | "word"; word: string; at: number } | null = null
  enemies: Enemy[] = []
  bullets: Bullet[] = []
  particles: Particle[] = []
  popups: Popup[] = []
  phoenix: HTMLCanvasElement | null = null
  phoenixUp: HTMLCanvasElement | null = null
  phoenixOpen: HTMLCanvasElement | null = null
  phoenixFlash: HTMLCanvasElement | null = null
  leviathan: HTMLCanvasElement | null = null
  titan: HTMLCanvasElement | null = null
  titanFlash: HTMLCanvasElement | null = null
  queen: HTMLCanvasElement | null = null
  queenFlash: HTMLCanvasElement | null = null
  clone: HTMLCanvasElement | null = null
  cloneFlash: HTMLCanvasElement | null = null
  voidCore: HTMLCanvasElement | null = null
  voidFlash: HTMLCanvasElement | null = null
  leviBody: HTMLCanvasElement | null = null
  leviJaw: HTMLCanvasElement | null = null
  phoenixClock = 0
  // The phoenix's rebirth: seconds into it (-1 when not happening), where it
  // started from, and whether it has been reborn.
  phoenixRebirth = -1
  phoenixRebirthFrom = { x: 80, y: 60 }
  // Whether the rebirth's pillar of fire has already hit the player.
  phoenixPillarHit = false
  phoenixReborn = false
  // Seconds into the phoenix's entrance (-1 once it has arrived).
  phoenixArrive = -1
  // When the phoenix was last hit (for its hit flash), and its attacks' state:
  // the swoop's fire trail and embers, and the fire breath's sweep.
  phoenixHitAt = -9
  phoenixTrail: { x: number; y: number; at: number }[] = []
  phoenixEmberAt = 0
  phoenixBreathFrom = 10
  phoenixBreathTo = 150
  phoenixBreathX = 10
  phoenixBreathOn = false
  // The feather rain (reborn only): falling feathers and the safe gap.
  phoenixRain: { x: number; y: number; vy: number; seed: number }[] = []
  phoenixRainAt = 0
  phoenixGap = W / 2
  phoenixGapFrom = 34
  phoenixGapTo = W - 34
  // Its own wing clock (it beats faster in its last stand) and the last stand.
  phoenixWingT = 0
  // The ring attack: where each ring's gap will land, and when the last ring burst out.
  phoenixRingAims: number[] = []
  phoenixRingAt = -9
  // When its open core last took a hard hit (it flinches).
  phoenixFlinchAt = -9
  phoenixLastStand = false
  phoenixShedAt = 0
  // Feathers knocked off by hits, and embers it sheds in its last stand.
  phoenixPlumes: { x: number; y: number; vx: number; vy: number; spin: number; at: number; life: number; ember: boolean }[] = []
  // Whether its wings were up last frame (for the wing-beat sound).
  phoenixFlapUp = false
  // How brightly the sun behind it is flaring, eased frame to frame.
  phoenixSunHeat = 0
  phoenixSunAt = 0
  // Its plunge into the sun (phoenix-sun.ts): whether it is under the
  // surface (and can't be hurt), how far through the move it is, where it
  // dived in and comes out, where its glow swims, and its last splash.
  phoenixUnder = false
  // The sun scene's own clock (see draw-world.ts) and when it last ran.
  solarClock = 0
  solarAt = 0
  solarFuryNow = 0
  phoenixPlungeStep = 0
  phoenixDiveX = W / 2
  phoenixEmergeX = W / 2
  phoenixSwimX = W / 2
  phoenixSplashAt = -9
  phoenixSplashX = W / 2
  phoenixFeathers = new WeakMap<HTMLCanvasElement, { canvas: HTMLCanvasElement; tips: { x: number; y: number; dx: number; dy: number; len: number; hot: boolean; seed: number }[] }>()
  shades = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
  leviClock = 0
  leviJawAnim = 0
  // The leviathan enrages at half health: a roar, a glowing eye, faster attacks.
  leviRage = false
  leviRoar = 0
  leviTink = 0
  // The molten titan enrages at half health too: it roars, its cracks blaze
  // and it starts to crumble.
  titanRage = false
  titanRoar = 0
  titanCrumble = 0
  titanBurst = false
  // Titan attacks: how far each arm is raised (negative) or slammed down,
  // where a slam lands, and where the eye beams meet the floor.
  titanLiftL = 0
  titanLiftR = 0
  titanSlamX = -1
  titanImpact = -1
  titanBeamL = -1
  titanBeamR = -1
  titanBeamOn = false
  leviSway = 0
  leviRows = Array.from({ length: 68 }, () => 0)
  leviPixels: ImageData | null = null
  leviFrame: HTMLCanvasElement | null = null
  leviScratch: ImageData | null = null
  stars: Star[] = []
  player = { x: W / 2, y: 166, alive: true, dual: false, invuln: 0 }
  sprites: {
    player: HTMLCanvasElement
    spread: HTMLCanvasElement
    lance: HTMLCanvasElement
    rapid: HTMLCanvasElement
    bee: HTMLCanvasElement
    miner: HTMLCanvasElement
    cinder: HTMLCanvasElement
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
  lastSig = ""
  onKeyDown: (e: KeyboardEvent) => void
  onKeyUp: (e: KeyboardEvent) => void
  onBlur: () => void
  onPointerEnd: (event: PointerEvent) => void
  onVis: () => void
  onAttract: (event: PointerEvent) => void
  mq: MediaQueryList
  onMq: () => void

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
    this.sfx.warm(asset("music/combat.mp3?v=2"))
    this.sprites = {
      player: bake(PLAYER),
      spread: bake(SPREAD_SHIP),
      lance: bake(LANCE_SHIP),
      rapid: bake(RAPID_SHIP),
      bee: bake(BEE),
      miner: bake(MINER, MINER_PAL),
      cinder: bake(CINDER, CINDER_PAL),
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
    // Paint the slow worlds' scenery ahead of time in the background, so no
    // stage stalls while it's painted (prewarm.ts).
    if (typeof window !== "undefined") window.setTimeout(() => startPrewarm(), 1200)
    this.loadLeviathan()
    this.loadTitan()
    this.loadQueen()
    this.loadClone()
    this.loadVoid()
    this.autoFire = window.matchMedia?.("(pointer: coarse)").matches ?? false
    this.load()
    this.applyShip()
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
      if (this.mode === "intro") {
        this.skipIntro()
        return
      }
      if (this.mode === "ending") {
        this.skipEnding()
        return
      }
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
      if ((e.code === "KeyX" || e.code === "KeyK" || e.code === "ShiftLeft" || e.code === "ShiftRight") && !e.repeat) this.unleashNova()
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
      this.persist()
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
    if (qa) installDebugHooks(this)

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
    if (this.runKind !== "story" && (this.mode === "gameover" || this.mode === "victory")) {
      // Boss Rush and Endless have no continues: Retry starts the mode again.
      if (this.runKind === "rush") this.startRush()
      else this.startEndless()
      return
    }
    if (this.daily && (this.mode === "gameover" || this.mode === "victory")) {
      // A daily run has no continues: Retry starts today's challenge again.
      this.startDaily()
      return
    }
    if (this.mode === "gameover" && this.pickStage === this.stage) {
      this.continueRun()
      return
    }
    // A new game from stage 1 always opens with the intro (tap to skip).
    if (this.mode === "title" && this.pickStage === 1) {
      this.startIntro("play")
      return
    }
    this.launch()
  }

  watchIntro() {
    if (this.mode === "title") this.startIntro("title")
  }

  startDaily() {
    if (this.nameOn) this.commitName()
    if (!this.daily) this.pickBeforeDaily = this.pickStage
    const rules = dailyRules(todayKey())
    this.stats.dailies += 1
    this.daily = rules
    this.dailyRandom = seededRandom(rules.seed)
    this.pickStage = rules.stage
    this.withDailyRandom(() => {
      // Background stars and scenery also draw from the shared random numbers while
      // they move, so they're reset from the day's seed too; otherwise leftovers
      // from the title screen would shift everything after them.
      this.seedStars()
      this.launch()
      if (this.envId) this.decor = seedDecor(this.envId)
    })
    if (rules.perk === "spread" || rules.perk === "rapid" || rules.perk === "lance") {
      this.weapon = rules.perk
      this.weaponT = weaponTime(1)
      this.weaponLv = 1
    } else if (rules.perk === "shield") {
      this.shieldT = SHIELD_TIME
      this.shieldFlash = 0.2
    }
    this.emit()
  }

  // Runs gameplay code with the day's seeded random numbers (when a daily run is on).
  withDailyRandom(run: () => void) {
    if (!this.dailyRandom) {
      run()
      return
    }
    const real = Math.random
    Math.random = this.dailyRandom
    try {
      run()
    } finally {
      Math.random = real
    }
  }

  // Short buzz on phones that support it (most Android phones; iPhones don't).
  buzz(pattern: number | number[]) {
    if (!this.vibrateOn || !this.canVibrate) return
    try {
      navigator.vibrate(pattern)
    } catch {
      /* vibration is a bonus */
    }
  }

  toggleShake() {
    this.shakeOn = !this.shakeOn
    this.emit()
    this.persist()
  }

  toggleVibrate() {
    this.vibrateOn = !this.vibrateOn
    if (this.vibrateOn) this.buzz(40)
    this.emit()
    this.persist()
  }

  // Keeps today's best daily score.
  recordDaily() {
    if (!this.daily) return
    const date = this.daily.date
    if (this.dailyBest.date !== date || this.score > this.dailyBest.score) {
      this.dailyBest = { date, score: this.dailyBest.date === date ? Math.max(this.score, this.dailyBest.score) : this.score }
      this.persist()
    }
  }

  launch() {
    this.coreMet = false
    this.flyby = null
    this.stats.games += 1
    if (this.mode === "victory" && this.nameOn) this.commitName()
    const freshRun = this.mode === "victory"
    if (freshRun && !this.daily && this.runKind === "story") this.pickStage = 1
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
    this.weaponLv = 1
    this.nova = 0
    this.novaRing = -1
    this.shieldT = 0
    this.shieldFlash = 0
    this.tractorT = 0
    this.captureId = 0
    this.twinWeapon = "pulse"
    this.twinReward = false
    this.twinPhase = "off"
    this.twinScripted = false
    this.player = { x: W / 2, y: 166, alive: true, dual: this.twin && !this.daily, invuln: 0 }
    this.score = 0
    this.ufoStreak = 0
    this.wing = null
    this.kills = 0
    this.resetRunProgress()
    this.bossesDown = 0
    this.ruinStep = 0
    this.runHigh = this.high
    this.lives = 3
    this.stage = this.pickStage
    this.runStart = this.stage
    this.pendingStage = null
    this.flow = "STAGE_ACTIVE"
    this.hyperdriveCompleted = false
    this.skyStage = this.pickStage
    this.syncSky()
    this.nextLife = 10000
    this.firstGemDropped = false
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
    this.diveClock = lerp(2.6, 1.35, this.ramp(4, 9))
    this.spawnWave()
    this.resetBossState()
    this.hyperdriveActive = false
    this.say(`[STAGE] Stage ${this.stage} started`)
    this.say(`[BOSS] isBossStage(${this.stage}) = ${this.isBossStage()}`)
    this.sfx.stopTitle()
    this.sfx.startJingle()
    this.emit()
  }

  continueRun() {
    if (this.nameOn) this.commitName()
    // A continue counts as a new game for the one-game ship goals.
    this.resetRunProgress()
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
    this.diveClock = lerp(2.6, 1.35, this.ramp(4, 9))
    this.say(`[CONTINUE] stage=${this.stage} resumed=${living}`)
    this.emit()
  }

  toTitle() {
    if (this.nameOn) this.commitName()
    this.endMode()
    if (this.daily) {
      this.daily = null
      this.dailyRandom = null
      this.pickStage = this.pickBeforeDaily
    }
    this.resetSwallow()
    this.score = 0
    this.ufoStreak = 0
    this.wing = null
    this.kills = 0
    this.resetRunProgress()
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

  showTip(id: string, text: string) {
    if (this.tipsSeen.includes(id) || this.mode === "title") return
    this.tipsSeen.push(id)
    this.tip = text
    this.tipKind = "tip"
    this.tipT = 4.5
    this.emit()
    this.persist()
  }

  // Swaps the player's ship artwork for the chosen design (looks only; the hitbox is unchanged).
  applyShip() {
    const ship = shipById(this.shipId)
    this.sprites.player = bake(ship.base, ship.pal)
    this.sprites.spread = bake(ship.spread, ship.pal)
    this.sprites.lance = bake(ship.lance, ship.pal)
    this.sprites.rapid = bake(ship.rapid, ship.pal)
  }

  selectShip(id: string) {
    const ship = shipById(id)
    if (!this.unlocked.includes(ship.id) || this.mode !== "title") return
    this.shipId = ship.id
    this.applyShip()
    this.emit()
    this.persist()
  }

  resetRunProgress() {
    this.runClears = 0
    this.runGems = []
    this.runScoreBase = this.score
    this.runStart = this.stage
    this.runMaxed = false
    this.runNovas = 0
  }

  checkUnlocks() {
    const fresh: string[] = []
    for (const ship of SHIPS) {
      if (this.unlocked.includes(ship.id)) continue
      const g = ship.goal
      const met =
        g.kind === "start" ||
        (g.kind === "boss" && this.bossesBeaten.length >= g.count) ||
        (g.kind === "score" && this.score - this.runScoreBase >= g.points) ||
        (g.kind === "gems" && this.runGems.length >= g.count) ||
        (g.kind === "clears" && this.runClears >= g.count) ||
        (g.kind === "reach" && this.runStart === 1 && this.runKind !== "rush" && this.stage >= g.stage) ||
        (g.kind === "max" && this.runMaxed) ||
        (g.kind === "novas" && this.runNovas >= g.count) ||
        (g.kind === "ending" && this.wonRun === "story") ||
        (g.kind === "rush" && this.wonRun === "rush") ||
        (g.kind === "endless" && this.runKind === "endless" && this.shownStage() >= g.stage)
      if (!met) continue
      this.unlocked.push(ship.id)
      fresh.push(ship.name.toUpperCase())
    }
    if (!fresh.length) return
    this.tip = `NEW SHIP UNLOCKED: ${fresh.join(" + ")}! Pick it from Ships on the title screen.`
    this.tipKind = "unlock"
    this.tipT = 5
    this.sfx.extra()
    this.emit()
    this.persist()
  }

  toggleAutoFire() {
    this.autoFire = !this.autoFire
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

  tickStage() {
    const up = this.down("ArrowUp") || this.down("KeyW")
    const down = this.down("ArrowDown") || this.down("KeyS")
    if (up && !this.pickUp) this.shiftStage(1)
    else if (down && !this.pickDown) this.shiftStage(-1)
    this.pickUp = up
    this.pickDown = down
  }

  tickShips() {
    const left = this.down("KeyA") || this.down("ArrowLeft") || this.touchL || this.padX < -0.45
    const right = this.down("KeyD") || this.down("ArrowRight") || this.touchR || this.padX > 0.45
    if (left && !this.titleLeft) this.flipShips()
    else if (right && !this.titleRight) this.flipShips()
    this.titleLeft = left
    this.titleRight = right
  }

  flipShips() {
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
    if (on && this.mode === "ending") {
      this.skipEnding()
      return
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

  releaseHolds() {
    this.touchL = false
    this.touchR = false
    this.touchF = false
    this.pointerOn = false
    this.pointerId = -1
  }

  loop = (now: number) => {
    if (this.dead) return
    try {
      const dt = Math.min(0.1, (now - this.last) / 1000)
      this.last = now
      this.acc += dt
      let guard = 0
      while (this.acc >= STEP && guard < 6) {
        // Daily runs use the day's seeded numbers for gameplay; drawing keeps Math.random.
        this.withDailyRandom(() => this.tick(STEP))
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

  /* World 3: how loud the wind roars as the ship dives into the planet:
     loudest in the fire of entry, fading as it gets lower. */
  windRoarLevel(): number {
    if (this.envId !== "war") return 0
    if (this.mode !== "playing" && this.mode !== "ready" && this.mode !== "down" && this.mode !== "bonus") return 0
    return [0.3, 0.38, 0.24, 0.2, 0.12][clamp(this.stage - 11, 0, 4)] ?? 0
  }

  /* World 3's skies: thunder after each lightning flash in the storm (stage
     14), and trails behind diving enemies: fire as they enter the air with
     the ship (11 and 12), white vapour in the open sky (13 and 15), spray in
     the rain (14). */
  tickSkies(dt: number) {
    if (this.envId !== "war") return
    if (this.stage === 14 && (this.mode === "playing" || this.mode === "ready") && !this.reduced && lightningStruck(this.time - dt, this.time)) {
      this.sfx.thunder(Math.random() * 0.6)
    }
    // The other events of the dive, in step with the pictures (ENTRY_EVENTS).
    if ((this.mode === "playing" || this.mode === "ready") && !this.reduced && this.wave !== "boss") {
      const hit = (period: number, at = 0) => {
        const now = (((this.time - at) % period) + period) % period
        const was = (((this.time - dt - at) % period) + period) % period
        return now < was
      }
      if (this.stage === 11 && hit(ENTRY_EVENTS.debris)) this.sfx.burnWhoosh()
      if (this.stage === 12 && hit(ENTRY_EVENTS.sprite)) this.sfx.spriteCrackle()
      if (this.stage === 13 && hit(ENTRY_EVENTS.rays, 1)) this.sfx.rayCall()
      if (this.stage === 14 && lightningStruck(this.time - dt, this.time) && Math.floor(this.time / 5.3) % 3 === 0) this.sfx.beastCall()
      if (this.stage === 15 && hit(ENTRY_EVENTS.birds, 1)) this.sfx.birdCry()
    }
    if (this.mode !== "playing" || this.reduced) return
    const tint =
      this.stage <= 12 ? ["#fff0a0", "#ffb040", "#ff6a20"] : this.stage === 14 ? ["#9ab0d0", "#c8d8f0"] : ["#f4f8ff", "#d8e4f4"]
    for (const e of this.enemies) {
      if (!e.alive || e.state !== "dive" || e.kind === "mega") continue
      this.mote(e.x + (Math.random() - 0.5) * 3, e.y - 4, tint[Math.floor(Math.random() * tint.length)] ?? "#ffffff", 0.45)
    }
  }

  tick(dt: number) {
    // The sun's roar, or the black hole's deep hum (low and dark).
    const hum = this.holeHumLevel()
    const wind = this.windRoarLevel()
    const deep = this.depthsHumLevel()
    const cold = this.frostWindLevel()
    const lava = this.magmaRumbleLevel()
    if (hum > 0) this.sfx.roar(hum, 0)
    else if (wind > 0) this.sfx.roar(wind, 0.55)
    else if (cold > 0) this.sfx.roar(cold, 0.4)
    else if (lava > 0) this.sfx.roar(lava, 0.1)
    else if (deep > 0) this.sfx.roar(deep, 0.2)
    else this.sfx.roar(this.sunRoarLevel(), this.sunRoarHeat())
    this.tickSkies(dt)
    this.tickDepths(dt)
    this.tickFrostCore(dt)
    this.tickMagmaCore(dt)
    this.tickFrostLife(dt)
    this.tickMagmaLife(dt)
    this.tickTitanForge(dt)
    if (this.depthT >= 0) {
      this.depthT += dt
      if (this.depthT > DEPTH_SHOW) this.depthT = -1
    }
    this.tickCheer(dt)
    this.tickModes(dt)
    if (this.mode === "playing") {
      this.stats.playSeconds += dt
      if (this.stage > this.stats.bestStage) this.stats.bestStage = this.stage
    }
    this.unlockCheckT -= dt
    if (this.unlockCheckT <= 0 && this.mode === "playing") {
      this.unlockCheckT = 0.5
      this.checkUnlocks()
    }
    if (this.tipT > 0 && this.mode !== "paused") {
      this.tipT -= dt
      if (this.tipT <= 0) {
        this.tip = ""
        this.emit()
      }
    }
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

    if (this.mode === "intro") {
      this.tickIntro(dt)
      this.emit()
      return
    }
    if (this.mode === "ending") {
      this.tickEndingScene(dt)
      this.emit()
      return
    }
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
      this.phoenixWingT += dt * (this.phoenixLastStand ? 1.7 : 1)
      this.leviClock += dt
      // Leviathan jaw: wide open to attack; otherwise it breathes slowly and
      // every few seconds gapes and snaps shut.
      const chomp = this.leviClock % 4.2
      if (this.leviRoar > 0) this.leviRoar = Math.max(0, this.leviRoar - dt)
      if (this.titanRoar > 0) this.titanRoar = Math.max(0, this.titanRoar - dt)
      if (this.titanRage && this.bossPattern === 7 && this.stage === 30 && this.wave === "boss" && this.mode === "playing") {
        // Enraged, rock chips crumble off its body.
        this.titanCrumble -= dt
        if (this.titanCrumble <= 0) {
          this.titanCrumble = 0.16 + Math.random() * 0.22
          const side = Math.random() < 0.5 ? -1 : 1
          this.mote(this.bossX + side * (8 + Math.random() * 40), TITAN_TOP + 30 + Math.random() * 60, Math.random() < 0.3 ? "#ffb024" : "#5a4a48")
        }
      }
      if (this.leviTink > 0) this.leviTink = Math.max(0, this.leviTink - dt)
      const jawTarget =
        this.leviRoar > 0
          ? 7
          : this.bossPattern === 4 && (this.bossPose === "attack" || this.bossWind > 0 || this.bossAct === "glaze" || this.bossAct === "ice")
          ? 6.5
          : chomp < 0.55
            ? 5
            : (Math.sin(this.leviClock * 1.6) + 1) * 1.2
      const snap = jawTarget < this.leviJawAnim - 1.5 ? 22 : 7
      this.leviJawAnim += (jawTarget - this.leviJawAnim) * Math.min(1, dt * snap)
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
      else if (this.victoryT > 11) {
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
      this.driftLooseRocks(dt)
      this.tickDust(dt)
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
      this.driftLooseRocks(dt)
      this.tickDust(dt)
      if (this.sunDiveT >= 0) this.tickSunDive(dt)
      if (this.holeExitT >= 0) this.tickHoleExit(dt)
      const mega = this.wave === "boss" ? this.enemies.find((e) => e.alive && e.kind === "mega") : undefined
      if (mega) this.updateMega(mega, dt)
      this.bannerT -= dt
      if (this.bannerT <= 0) {
        if (this.armWave) {
          this.armWave = false
          if (this.enemies.some((e) => e.alive && e.kind === "mega")) {
            /* the boss is already here */
          } else if (this.wantsFlyby()) this.startFlyby()
          else this.spawnWave()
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
    this.tickTricks(dt)
    this.updateRescue(dt)
    this.updateGem(dt)
    this.collide()
    if (this.mode !== "playing") {
      this.emit()
      return
    }
    if (this.flyby) this.tickFlyby(dt)
    // Every weapon level runs down; at zero it drops a level (arsenal.ts).
    if (this.weapon !== "pulse") {
      this.weaponT -= dt
      if (this.weaponT <= 0) this.weaponRunsOut()
    }
    this.tickArsenal(dt)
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
    this.tickEvents(dt)
    this.tickSunfire(dt)
    this.tickGravity(dt)
    this.tickFormation(dt)
    this.stageFlashT = Math.max(0, this.stageFlashT - dt)
    if (this.bossFall > 0) {
      this.bossFall -= dt
      if (this.isFinalStage()) this.tickFinalRuin()
      if (!this.isFinalStage()) this.bump(0.04)
      if (this.bossPattern === 7 && this.stage === 30) {
        const fall = TITAN_FALL - this.bossFall
        if (fall < TITAN_ROAR) this.bump(0.07)
        else if (!this.titanBurst) {
          this.titanBurst = true
          this.spawnTitanRocks(this.bossX)
          this.sfx.titanCollapse()
          this.bump(1)
          this.titanCrumble = 0.25
        } else if (fall < TITAN_ROAR + 1.6) {
          // Rocks crumbling off it as it sinks.
          this.titanCrumble -= dt
          if (this.titanCrumble <= 0) {
            this.titanCrumble = 0.14 + Math.random() * 0.2
            this.sfx.crumble()
          }
        }
        for (const rock of this.titanRocks) {
          if (rock.life <= 0) continue
          rock.vy += 36 * dt
          rock.x += rock.vx * dt
          rock.y += rock.vy * dt
          rock.life -= dt
        }
      } else if (this.bossPattern === 7 && this.stage === 5) this.tickVoidwingFall()
      else if (this.bossPattern === 1 && this.stage === 10) this.tickVoidFall()
      else if (this.bossPattern === 3) this.tickBroodFall()
      else if (this.bossPattern === 6) this.tickCloneFall()
      else if (this.bossPattern === 4) this.tickLeviFall()
      else if (Math.random() < 0.55) this.firework(this.bossX + (Math.random() - 0.5) * 24, this.bossY + (Math.random() - 0.5) * 12, "#ffb000", Math.random() < 0.35)
      if (this.bossFall <= 0) {
        this.titanRocks = []
        this.onClear()
      }
    } else if (this.player.alive && this.enemies.length > 0 && this.enemies.every((e) => !e.alive)) {
      // Rocks still flying (a meteor shower, a slingshot rock): the stage
      // waits a little for them, so it doesn't end in the middle of them (no
      // new ones come). Any still flying after that carry on, harmless. A
      // bonus UFO or a rescue pod still on screen is waited for too, so it
      // doesn't vanish: until it's shot or gone, or EVENT_HOLD runs out.
      this.clearHold += dt
      const rocksDone = !this.rocksInFlight() || this.clearHold > CLEAR_HOLD
      const eventsDone = (!this.ufo && !this.pod) || this.clearHold > EVENT_HOLD
      if (rocksDone && eventsDone) {
        this.clearHold = 0
        this.onClear()
      }
    } else this.clearHold = 0
    this.emit()
  }

  steerPlayer(dt: number, canFire: boolean) {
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
    this.player.x += this.windPush(dt) + this.gravityPush(dt)
    const wall = this.leviWall()
    this.player.x = clamp(this.player.x, half + wall, W - half - wall)
    this.vx = (this.player.x - prev) / dt
    if (this.fireCd > 0) this.fireCd -= dt
    const fire = canFire && (this.autoFire || this.down("Space") || this.down("KeyZ") || this.down("KeyJ") || this.touchF || this.padFire)
    if (fire && this.fireCd <= 0 && this.player.alive) this.tryFire()
  }

  tryFire() {
    const weapon = this.weapon
    // The gun's level (arsenal.ts): 1 to 3.
    const lv = this.gunLevel()
    // How many shots count against the gun's on-screen limit: those still
    // flying, or those fired too recently to have flown far, whichever is
    // more. A shot that hits something right in front of the ship (a boss
    // swooping low) still counts for the time it would take to reach
    // mid-screen, so firing point blank is no faster than firing at range.
    const minFlight = MIN_FLIGHT[weapon] ?? 0.6
    this.recentShots = this.recentShots.filter((s) => s.t <= this.time && this.time - s.t < 1.2)
    const recent = (lance: boolean) => this.recentShots.filter((s) => s.lance === lance && this.time - s.t < minFlight).length
    let flying = 0
    for (const b of this.bullets) if (b.alive && b.friendly && !b.pierce) flying++
    const alive = Math.max(flying, recent(false))
    const dual = this.player.dual
    const armedBefore = this.armed
    if (weapon === "lance") {
      let lanceFlying = 0
      for (const b of this.bullets) if (b.alive && b.friendly && b.pierce) lanceFlying++
      const lances = Math.max(lanceFlying, recent(true))
      const dualShot = dual && lances <= 1
      const pair = lv >= 2 && !dual
      if (lances >= (pair ? 4 : 3)) return
      const wide = lv >= 3 ? 1 : 0
      const lance = (x: number) => {
        this.arm(x, this.player.y - 10, 0, -240, "lance", true)
        const b = this.lastShot()
        if (b) b.wide = wide
      }
      if (pair) {
        lance(this.player.x - 3)
        lance(this.player.x + 3)
      } else {
        lance(this.player.x + (dualShot ? -6 : 0))
        if (dualShot) lance(this.player.x + 6)
      }
      // The heavy hitter: slow, but each beam does LANCE_DAMAGE and pierces.
      this.fireCd = lv >= 3 ? 0.34 : 0.42
    } else if (weapon === "spread") {
      const volley = [
        { ox: dual ? -12 : -8, vx: -34, vy: -142 },
        { ox: 0, vx: 0, vy: -160 },
        { ox: dual ? 12 : 8, vx: 34, vy: -142 },
      ]
      if (lv >= 2) volley.push({ ox: dual ? -14 : -9, vx: -70, vy: -122 }, { ox: dual ? 14 : 9, vx: 70, vy: -122 })
      // For crowds: wide but soft, and slower, so it's weak on one target.
      if (alive + volley.length > (lv >= 2 ? 10 : 6)) return
      // One volley's shots share an id, so a boss hit point blank by the whole
      // spray takes only one hit from it (spread is for crowds).
      this.volleyId += 1
      for (const shot of volley) {
        this.arm(this.player.x + shot.ox, this.player.y - 6, shot.vx, shot.vy, "spread")
        const b = this.lastShot()
        if (b) b.volley = this.volleyId
      }
      this.fireCd = lv >= 3 ? 0.26 : lv >= 2 ? 0.34 : 0.32
    } else if (weapon === "rapid") {
      const twin = lv >= 2 && !dual
      const offsets = dual ? [-6, 6] : twin ? [-3, 3] : [0]
      // A steady stream in between: quicker than the plain gun, softer than the lance.
      if (alive + offsets.length > (dual ? 8 : twin ? 8 : 5)) return
      for (const ox of offsets) this.arm(this.player.x + ox, this.player.y - 6, lv >= 3 ? ox * 4 : 0, -190, "rapid")
      this.fireCd = lv >= 3 ? 0.11 : lv >= 2 ? 0.14 : 0.11
    } else {
      const volley = dual ? 2 : 1
      if (alive + volley > (dual ? 4 : 2)) return
      const offsets = dual ? [-7, 7] : [0]
      for (const ox of offsets) this.arm(this.player.x + ox, this.player.y - 6, 0, -158, "pulse")
      this.fireCd = 0.16
    }
    for (let i = this.armed - armedBefore; i > 0; i--) this.recentShots.push({ t: this.time, lance: weapon === "lance" })
    this.muzzle = weapon === "lance" ? 0.09 : 0.07
    this.shotAt = this.time
    this.wingFire()
    if (weapon === "lance") this.sfx.lance()
    else this.sfx.shoot()
  }

  arm(x: number, y: number, vx: number, vy: number, style: Weapon, pierce = false) {
    const b = this.allocBullet()
    this.lastArmed = b ?? null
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
    b.wide = 0
    b.arc = 0
    b.dmg = style === "lance" ? LANCE_DAMAGE : 1
    b.volley = 0
    this.armed++
  }

  // The shot armed last (to adjust it), if any.
  lastShot() {
    return this.lastArmed
  }

  down(code: string) {
    if (this.injected) return this.injected.has(code)
    return this.keys.has(code)
  }

  pollPad() {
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
    const novaBtn = !!(pads[0]?.buttons[1]?.pressed || pads[0]?.buttons[2]?.pressed)
    if (novaBtn && !this.padNovaWas) this.unleashNova()
    this.padNovaWas = novaBtn
    if (start && !this.padStartWas && !this.nameOn) {
      this.sfx.unlock()
      if (this.mode === "title" || (this.mode === "gameover" && this.bannerT <= 0)) this.start()
      else this.togglePause()
    }
    this.padStartWas = start
  }

  say(line: string) {
    this.notes.push(line)
    if (this.notes.length > 200) this.notes.shift()
    if (line.startsWith("[ERROR]") || line.startsWith("[BLOCKED") || line.startsWith("[INVALID")) console.error(line)
    else if (this.trace) console.log(line)
  }

  go(next: Flow) {
    if (!FLOW_NEXT[this.flow].includes(next)) {
      this.say(`[INVALID STATE TRANSITION] ${this.flow} → ${next}`)
      return false
    }
    this.say(`[FLOW] ${this.flow} → ${next}`)
    this.flow = next
    return true
  }

  blockStage(requested: number, reason: string) {
    this.say(`[BLOCKED STAGE CHANGE] oldStage: ${this.stage} requestedStage: ${requested} reason: ${reason} currentState: ${this.flow}`)
  }

  blockHyperdrive(reason: string) {
    this.say(`[BLOCKED HYPERDRIVE] stage: ${this.stage} reason: ${reason}`)
  }

  loadEnvironmentForStage(stage: number) {
    this.skyStage = stage
    this.syncSky()
  }

  fault(msg: string) {
    this.say(`[ERROR] ${msg}`)
  }

  resetBossState() {
    this.bossFought = false
    this.bossFall = 0
    this.titanRocks = []
    this.bossAdds = false
    this.bossEntered = false
    this.bossMercy = 0
    this.voidBirth = false
    this.foeCap = 8
    this.vdConsume = -1
    this.vdRage = -1
    this.bqPools = []
    this.ccArrive = -1
    this.leviArrive = -1
    this.broodBirth = false
    this.voidScale = 1
    this.voidClock = 0
    this.bossTier = 1
    this.leviRage = false
    this.leviRoar = 0
    this.titanRage = false
    this.titanRoar = 0
    this.phoenixRebirth = -1
    this.phoenixReborn = false
    this.phoenixTrail = []
    this.phoenixBreathOn = false
    this.phoenixRain = []
    this.phoenixSunHeat = 0
    this.phoenixLastStand = false
    this.phoenixPlumes = []
    this.phoenixUnder = false
    this.phoenixPlungeStep = 0
    this.phoenixSplashAt = -9
    this.titanLiftL = 0
    this.titanLiftR = 0
    this.titanSlamX = -1
    this.titanImpact = -1
    this.titanBeamL = -1
    this.titanBeamR = -1
    this.titanBeamOn = false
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

  isBossStage(stage = this.stage) {
    return stage > 0 && stage % 5 === 0
  }

  isFinalStage(stage = this.stage) {
    return stage === 35
  }

  beginTwinSnatch() {
    this.showTip("capture", "The captain's blue beam can grab your ship! Shoot the captain carrying it to win it back and fly two ships.")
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

  updateEnemies(dt: number) {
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
          const gap = lerp(3.2, 1.15, this.ramp(4, 20))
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
      if (e.kind === "miner") {
        // Mine layers drop two mines on each dive instead of shooting.
        if (!e.shotA && e.t > 0.3) {
          e.shotA = true
          this.layMine(e)
        }
        if (!e.shotB && e.t > 0.56) {
          e.shotB = true
          this.layMine(e)
        }
        continue
      }
      if (!e.shotA && e.t > (fake ? 0.24 : 0.42)) {
        e.shotA = true
        this.enemyShoot(e)
      }
      if (!fake && !e.shotB && e.t > 0.72) {
        const second = e.kind === "boss" && this.stage >= 9 && !e.capture
        if (second) {
          e.shotB = true
          this.enemyShoot(e)
        }
      }
    }
  }

  enemyShoot(e: Enemy) {
    let count = 0
    for (const b of this.bullets) if (b.alive && !b.friendly) count++
    const cap = 2 + Math.min(2, Math.floor((this.stage - 1) / 6))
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
    const sp = lerp(16, 35, this.ramp(3, 18))
    b.alive = true
    b.friendly = false
    b.pierce = false
    b.style = "pulse"
    b.hits.length = 0
    b.hunt = 0
    b.x = e.x
    b.y = e.y + 5
    b.vx = (dx / len) * sp * (e.kind === "boss" ? 0.35 : 0.45)
    b.vy = Math.max(lerp(16, 34, this.ramp(3, 18)), (dy / len) * sp)
    if (this.envId === "frost") {
      b.style = "ice"
      b.vx *= 0.55
      b.vy = Math.max(22, b.vy * 0.7)
    } else if (this.envId === "magma") {
      b.style = "magma"
      b.vx *= 0.35
      b.vy = Math.max(24, b.vy * 0.78)
    } else if (this.envId === "rocks") {
      // Asteroid-world shots bend toward the ship, gently at first (stage 6) and
      // fully by stage 10.
      b.vx += (b.x < this.player.x ? 1 : -1) * lerp(6, 16, this.ramp(6, 10))
      // Paired shots fade in across the asteroid world: about 1 in 3 shots at
      // stage 8, 2 in 3 at stage 9, every shot from stage 10.
      const mate = this.stage >= 8 && Math.random() < this.ramp(7, 10) ? this.allocBullet() : null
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

  updateBullets(dt: number) {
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
      if (!b.friendly && b.style === "mine") {
        this.tickMine(b)
        if (!b.alive) continue
      }
      if (!b.friendly && b.style === "cinder") this.tickEmber(b, dt)
      if (!b.friendly && b.style === "egg") {
        this.tickEgg(b, dt)
        if (!b.alive) continue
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
      if (!b.friendly && b.style === "acid" && b.wide === 1) {
        this.splashAcid(b)
        if (!b.alive) continue
      }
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
        else if (b.style === "meteor" && b.wide > 0) this.mote(b.x - b.vx * 0.1, b.y - b.vy * 0.1, Math.random() < 0.5 ? "#c060ff" : "#6a5a80")
        else if (b.style === "hunter") this.mote(b.x - b.vx * 0.06, b.y - b.vy * 0.06, "#7a7a88")
      }
      if (b.y < -8 || b.y > H + 8 || b.x < -8 || b.x > W + 8) {
        if (b.style === "acid") this.burst(clamp(b.x, 8, W - 8), clamp(b.y, 24, H - 24), "#7ad028", 8)
        if (b.style === "ice" && b.y > 8) this.iceBreak(clamp(b.x, 4, W - 4), Math.min(b.y, H - 4))
        if (b.style === "meteor") this.burst(clamp(b.x, 8, W - 8), clamp(b.y, 24, H - 24), b.wide > 0 ? "#c060ff" : "#ff5a12", 7)
        if (b.style === "quill" && !this.reduced) {
          this.mote(clamp(b.x, 4, W - 4), clamp(b.y, 8, H - 4), "#ffd24a")
          this.mote(clamp(b.x, 4, W - 4), clamp(b.y, 8, H - 4), "#ff6a18")
        }
        b.alive = false
      }
    }
  }

  updateRescue(dt: number) {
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
      if (!this.cheerFirst("rescue")) this.popup(this.player.x, this.player.y - 16, "DUAL")
      this.bump(0.3)
      return
    }
    if (r.y > H + 10) r.alive = false
  }

  updateGem(dt: number) {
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

  tickHeat(_dt: number) {
    return
  }

  updateCoolant(dt: number) {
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

  takeGem(kind: GemKind) {
    this.stats.gems[kind] = (this.stats.gems[kind] ?? 0) + 1
    if (!this.runGems.includes(kind)) {
      this.runGems.push(kind)
      this.checkUnlocks()
    }
    if (kind !== "tractor") this.tractorT = 0
    if (kind === "spread" || kind === "lance" || kind === "rapid") {
      // The same weapon again levels it up (arsenal.ts).
      const lv = this.levelWeapon(kind)
      if (lv >= 3) this.runMaxed = true
      this.weapon = kind
      // Each level runs on its own timer, started fresh on every catch.
      this.weaponT = weaponTime(lv)
      const label = lv >= 3 ? `${kind.toUpperCase()} MAX` : lv > 1 ? `${kind.toUpperCase()} ${lv}` : kind.toUpperCase()
      if (lv > 1 || !this.cheerFirst("power", kind)) this.popup(this.player.x, this.player.y - 16, label, this.gemColor(kind))
      if (lv === 1) this.showTip("weapontime", "Weapons run on a timer. Grab the same one again to power it up and refill its time!")
      if (lv > 1 && lv < 3) this.showTip("levels", "Level up! Higher levels hit harder but run out sooner. Keep grabbing the same weapon!")
      if (lv >= 3) this.showTip("maxlevel", "MAX level lasts 15 seconds, then drops a level. Grab the same weapon again to keep it charged!")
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

  detonate() {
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

  updateFuses(dt: number) {
    for (const e of this.enemies) {
      if (!e.alive || e.fuse < 0) continue
      e.fuse -= dt
      if (e.fuse > 0) continue
      this.popFused(e)
    }
  }

  popFused(e: Enemy) {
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

  dropGem(x: number, y: number, _force: boolean, pick?: GemKind) {
    if (this.gem?.alive) return
    if (pick) {
      this.firstGemDropped = true
      this.gem = { x, y, vx: 0, vy: 32, kind: pick, alive: true, t: 0 }
      this.showTip("gem", "Catch the falling gem to power up your ship!")
      return
    }
    const bossUp = this.wave === "boss" || this.enemies.some((e) => e.alive && e.kind === "mega")
    const bag = bossUp ? GEM_BAG.filter((item) => item !== "bomb") : GEM_BAG
    let kind = bag[Math.floor(Math.random() * bag.length)] ?? "spread"
    // Holding a gun, a drop leans toward that same gun, so it can be levelled
    // up (or level 3's timer topped up): about half of all drops, counting
    // the ones the bag gives anyway.
    const gun = this.weapon
    if ((gun === "spread" || gun === "lance" || gun === "rapid") && Math.random() < SAME_GUN_CHANCE) kind = gun
    this.gem = { x, y, vx: 0, vy: 32, kind, alive: true, t: 0 }
    this.showTip("gem", "Catch the falling gem to power up your ship!")
  }

  gemColor(kind: GemKind) {
    if (kind === "spread") return "#f8c820"
    if (kind === "lance") return "#3ee0ff"
    if (kind === "rapid") return "#ff4040"
    if (kind === "shield") return "#f4f4f4"
    if (kind === "bomb") return "#ffb000"
    return "#4a74ff"
  }

  // Which way the leviathan picture faces (true: mirrored, head on the left).
  leviFlip(e: Enemy) {
    return this.bossAct === "breath" ? this.frostFace : e.x < W * 0.45
  }

  hitsLeviathan(e: Enemy, x: number, y: number) {
    if (Math.abs(x - e.x) <= 16 && Math.abs(y - e.y) <= 12) return true
    const dir = this.leviFlip(e) ? 1 : -1
    const mouthX = e.x + dir * 14
    return Math.abs(x - mouthX) <= 12 && y >= e.y + 2 && y <= e.y + 30
  }

  /* The leviathan's coils are armor: a shot that hits the body (anywhere the
     picture is solid, away from the head) bounces off without doing damage. */
  hitsLeviathanArmor(e: Enemy, x: number, y: number) {
    const px = this.leviPixels
    if (!px) return false
    const rel = Math.round(x - e.x)
    const ix = (this.leviFlip(e) ? -rel : rel) + 134
    const iy = Math.round(y - e.y) + 34
    if (ix < 0 || iy < 0 || ix >= px.width || iy >= px.height) return false
    return (px.data[(iy * px.width + ix) * 4 + 3] ?? 0) > 20
  }

  armorTink(x: number, y: number, chip = "#d8f4ff", spark = "#ffffff") {
    // A little spray of chips off the armor.
    this.burst(x, y + 2, chip, 3)
    this.mote(x, y, spark)
    if (this.leviTink <= 0) {
      this.leviTink = 0.09
      this.sfx.shieldHit()
    }
  }

  collide() {
    for (const b of this.bullets) {
      if (!b.alive || !b.friendly) continue
      if (!this.player.alive) {
        b.alive = false
        continue
      }
      if (this.shootEgg(b)) continue
      if (this.shootFloe(b)) continue
      if (this.shootEvents(b)) continue
      if (this.shootGhost(b)) continue
      for (const e of this.enemies) {
        if (!e.alive || e.state === "wait" || e.fuse >= 0 || this.trickUntouchable(e)) continue
        if (e.kind === "mega" && !this.bossEntered) continue
        const levi = e.kind === "mega" && e.pattern === 4
        if (e.kind === "mega" && e.pattern === 7 && this.stage === 30) {
          // The molten titan: only its glowing core takes damage; its rock body is armor.
          const zone = this.titanZone(e, b.x, b.y)
          if (zone === "none") continue
          b.alive = false
          if (zone === "core") this.hurtEnemy(e, b.dmg)
          else this.armorTink(b.x, b.y, "#ff8a3a", "#fff6d2")
          break
        }
        const hw = (e.kind === "mega" ? (e.pattern === 7 ? 26 : e.pattern === 5 ? 32 : 16) : e.kind === "boss" || e.kind === "pod" ? 8 : 6) + (b.wide > 0 ? 3 : 0)
        const hh = e.kind === "mega" ? (e.pattern === 7 ? 12 : e.pattern === 5 ? 22 : 10) : b.pierce ? 8 : 5
        const struck = levi ? this.hitsLeviathan(e, b.x, b.y) : Math.abs(b.x - e.x) <= hw && Math.abs(b.y - e.y) <= hh
        if (levi && !struck && !b.pierce && this.bossEntered && this.hitsLeviathanArmor(e, b.x, b.y)) {
          b.alive = false
          this.armorTink(b.x, b.y)
          break
        }
        if (struck) {
          if (this.twinScripted && e.capture) {
            b.alive = !b.pierce
            if (!b.pierce) break
            continue
          }
          if (b.pierce) {
            if (b.hits.includes(e.id)) continue
            b.hits.push(e.id)
            this.hurtEnemy(e, b.dmg)
            if (b.hits.length >= 2 && b.hits.length <= 4) this.popup(b.x, b.y - 8, `PIERCE x${b.hits.length}`, "#3ee0ff")
            continue
          }
          b.alive = false
          if (e.kind === "mega" && b.volley > 0) {
            if (e.lastVolley === b.volley) break
            e.lastVolley = b.volley
          }
          this.hurtEnemy(e, b.dmg)
          break
        }
      }
    }
    if (!this.player.alive || this.player.invuln > 0 || this.mode !== "playing") return
    const phw = this.player.dual ? 11 : 4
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
        if (b.style === "meteor") {
          this.burst(b.x, b.y, b.wide > 0 ? "#c060ff" : "#ffb024", 8)
          if (b.wide > 0) this.burst(b.x, b.y, "#5e4c78", 6)
        }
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
      if (!e.alive || e.fuse >= 0 || e.state !== "dive" || e.diveDelay > 0 || e.y < 130 || this.trickUntouchable(e)) continue
      if (this.twinScripted && e.capture) continue
      const ew = e.kind === "boss" ? 5 : 3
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

  hurtEnemy(e: Enemy, dmg = 1) {
    if (!this.player.alive) return
    // The phoenix can't be hurt while it is being reborn.
    if (e.kind === "mega" && e.pattern === 5 && (this.phoenixRebirth >= 0 || this.phoenixArrive >= 0 || this.phoenixUnder)) return
    if (this.isVoidwing(e) && this.vwArrive >= 0) return
    if (this.isVoid(e) && (this.voidBirth || this.vdWake >= 0)) return
    if (this.isClone(e) && this.ccArrive >= 0) return
    if (e.kind === "mega" && e.hp > 0) {
      if (e.hurt > 0.05) return
      const exposed = e.open && this.bossEntered
      if (e.pattern === 5) {
        this.phoenixHitAt = this.time
        if (this.isFinalStage()) this.phoenixPlume(e)
        if (exposed) this.phoenixFlinchAt = this.time
      }
      e.hp -= (exposed ? 2 : 1) * (dmg > 1 ? LANCE_BOSS_DAMAGE : dmg)
      e.hurt = exposed ? 0.22 : 0.18
      this.chargeNova(true)
      if (e.pattern !== 5) {
        e.y = Math.max(18, e.y - (exposed ? 3 : 1))
        // Hits knock it aside, except the VOIDWING while its lance is on, so
        // the beam stays right under its belly gun.
        if (!(this.isVoidwing(e) && this.wingBeam >= 0)) e.x += this.player.x < e.x ? 2 : -2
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
      if (e.pattern === 4 && !this.leviRage && e.hp > 0 && e.hp <= e.hpMax / 2) this.enrageLeviathan(e)
      if (e.pattern === 7 && this.stage === 30 && !this.titanRage && e.hp > 0 && e.hp <= e.hpMax / 2) this.enrageTitan(e)
      this.hitstop = 0.045
      this.bump(exposed ? 0.34 : 0.12)
      if (tier >= 2 && !this.bossAdds && e.pattern !== 6 && e.pattern !== 7 && !this.isVoid(e) && !this.isBrood(e)) {
        this.bossAdds = true
        this.spawnEscorts()
      }
      if (e.hp > 0) return
      // The first time the phoenix's health runs out, it is reborn instead of dying.
      if (e.pattern === 5 && this.isFinalStage() && !this.phoenixReborn) {
        this.startPhoenixRebirth(e)
        return
      }
      this.killEnemy(e, true)
      return
    }
    // A world's trick taking the hit (the Frost Sector's ice shells).
    if (e.kind !== "mega" && this.trickHit(e)) return
    const hit = e.kind === "mega" && dmg > 1 ? LANCE_BOSS_DAMAGE : dmg
    if (e.hp > hit) {
      e.hp -= hit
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
      if (e.kind === "mega" && e.pattern !== 6 && !this.isVoidwing(e) && !this.isVoid(e) && !this.isBrood(e) && !this.bossAdds && this.notePhase(e) >= 2) {
        this.bossAdds = true
        this.spawnEscorts()
      }
      return
    }
    this.killEnemy(e, true)
  }

  enrageTitan(e: Enemy) {
    this.titanRage = true
    this.titanRoar = 1.2
    this.bossFlash = Math.max(this.bossFlash, 0.5)
    this.hitstop = Math.max(this.hitstop, 0.24)
    this.bump(0.8)
    this.burst(e.x, TITAN_TOP + TITAN_CORE.y, "#ffb024", 16)
    this.sfx.screech()
    this.sfx.magmaBlast()
    this.popup(W / 2, 74, "ENRAGED", "#ffb024")
  }

  enrageLeviathan(e: Enemy) {
    this.leviRage = true
    this.leviRoar = 1.1
    this.bossFlash = Math.max(this.bossFlash, 0.5)
    this.hitstop = Math.max(this.hitstop, 0.22)
    this.bump(0.7)
    this.burst(e.x, e.y, "#9ee7ff", 14)
    this.sfx.screech()
    this.sfx.icePhase()
    this.popup(W / 2, 74, "ENRAGED", "#9ee7ff")
  }

  misstep() {
    if (this.mode !== "playing") return
    this.breakChain()
    this.stageClean = false
    this.player.invuln = 2.2
    this.popup(this.player.x, this.player.y - 12, "LIFE KEPT")
    this.burst(this.player.x, this.player.y, "#f4f4f4", 12)
    this.sfx.playerDie()
    for (const b of this.bullets) b.alive = false
  }

  killEnemy(e: Enemy, scored: boolean) {
    if (!e.alive || e.fuse >= 0) return
    e.alive = false
    if (scored) {
      this.stats.enemies += 1
      const base = this.enemyPoints(e)
      const diving = e.kind !== "mega" && e.kind !== "dancer" && e.state !== "docked"
      const pts = e.holding || e.capture ? base * 4 : diving ? base * 2 : base
      const gained = pts + this.chainBonus()
      this.addScore(gained)
      if (e.kind !== "mega") {
        this.kills += 1
        this.chargeNova(false)
      }
      this.popup(e.x, e.y - 2, String(gained))
      if (e.kind === "cinder") this.burstCinder(e)
      this.trickDeath(e)
      if (e.kind === "butterfly" && !this.firstGemDropped) {
        // The first winged enemy shot down in a run always drops a spread gun,
        // so new players see a power-up early. (If a gem is already falling, the next one does.)
        this.dropGem(e.x, e.y, false, "spread")
      } else if (e.kind === "boss" || e.kind === "mega" || (e.kind === "butterfly" && Math.random() < 0.62)) {
        this.dropGem(e.x, e.y, e.kind === "boss" || e.kind === "mega")
      }
    }
    // Each world's enemies burst in their own colours (enemy-skins.ts).
    const skin = e.kind === "boss" || e.kind === "bee" || e.kind === "butterfly" || e.kind === "dancer" ? skinFor(this.envId) : null
    const color = skin
      ? e.kind === "boss"
        ? skin.burst.boss
        : e.kind === "bee"
          ? skin.burst.bee
          : e.tint === "blue"
            ? skin.burst.blue
            : skin.burst.red
      : e.kind === "pod"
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
    if (skin) this.burst(e.x, e.y, skin.spark, big ? 8 : 4)
    else if (this.envId === "war" && !big) this.burst(e.x, e.y, "#ff8040", 4)
    // Near the black hole, the wreck is pulled in instead of bursting upward.
    if (!this.shredEnemy(e, color)) this.firework(e.x, e.y, color, big)
    if (e.kind === "mega") {
      if (!this.isBossStage() || this.bossDefeatProcessed) {
        this.fault(`Unauthorized boss defeat stage=${this.stage} bossDefeatProcessed=${this.bossDefeatProcessed}`)
        return
      }
      this.bossDefeatProcessed = true
      this.bossesDown += 1
      if (!this.bossesBeaten.includes(this.stage)) this.bossesBeaten.push(this.stage)
      this.stats.bossKills += 1
      this.buzz([60, 40, 60, 40, 220])
      this.runClears += 1
      this.checkUnlocks()
      this.modeBossDown()
      this.pendingStage = this.stageAfterBoss()
      this.bossState = "BOSS_DEFEATED"
      this.say(`[BOSS DEFEATED] stage=${this.stage}`)
      if (this.flow === "STAGE_ACTIVE") this.go("BOSS_WARNING")
      if (this.flow === "BOSS_WARNING") this.go("BOSS_ACTIVE")
      if (this.flow === "BOSS_ACTIVE") this.go("BOSS_DEFEATED")
      this.bossX = e.x
      this.bossY = e.y
      this.ruinStep = 0
      this.bossFall = e.pattern === 7 && this.stage === 30 ? TITAN_FALL : e.pattern === 7 && this.stage === 5 ? VOIDWING_FALL : e.pattern === 1 && this.stage === 10 ? VOID_FALL : e.pattern === 3 ? BROOD_FALL : e.pattern === 6 ? CLONE_FALL : e.pattern === 4 ? LEVI_FALL : this.isFinalStage() ? PHOENIX_FALL : 1.05
      this.bossAct = "center"
      this.bossWind = 0
      this.cannonWave = 0
      for (const b of this.bullets) if (!b.friendly) b.alive = false
      this.say(`[BOSS] Boss defeated`)
      if (e.pattern === 7 && this.stage === 30) {
        // Its last roar; it bursts when the roar ends (see the boss-fall tick).
        this.titanRoar = TITAN_ROAR
        this.titanBurst = false
        this.sfx.titanRoar()
        // Let the roar and the collapse be heard over the music.
        this.sfx.pulseMusic(0.3, TITAN_FALL)
        this.bump(0.8)
      } else if (e.pattern === 1 && this.stage === 10) {
        // It is swallowed by the black hole (see the boss-fall tick).
        this.voidGaze = -1
        this.voidGazeHot = false
        this.sfx.pulseMusic(0.35, VOID_FALL)
      } else if (e.pattern === 4) {
        // It freezes solid and shatters (see the boss-fall tick).
        this.leviShards = []
        this.leviLastFall = 0
        this.sfx.pulseMusic(0.35, LEVI_FALL)
      } else if (e.pattern === 6) {
        // It glitches and breaks apart (see the boss-fall tick).
        this.ccPieces = []
        this.ccLastFall = 0
        this.ccGhosts = []
        this.sfx.pulseMusic(0.35, CLONE_FALL)
      } else if (e.pattern === 3) {
        // She loses her wings and falls (see the boss-fall tick).
        this.bqWings = []
        this.bqLastFall = 0
        this.bqPools = []
        this.sfx.pulseMusic(0.35, BROOD_FALL)
      } else if (e.pattern === 7 && this.stage === 5) {
        // Its death plays out in the boss-fall tick: no fireworks over it.
        this.wingBeam = -1
        this.wingBeamHot = false
        this.sfx.pulseMusic(0.35, VOIDWING_FALL)
      } else {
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
        if (!this.cheerFirst("rescue")) this.popup(this.player.x, this.player.y - 16, "DUAL")
        this.sfx.rescue()
      }
      if (this.isFinalStage()) {
        this.sfx.finalBreak()
        this.sfx.phoenixCry()
      }
      this.sfx.pulseMusic(0.74, 0.7)
    } else if (scored && this.envId === "sun") {
      this.heat = 0
    }
    this.sfx.explode(big)
    this.hitstop = e.kind === "mega" ? 0.12 : e.kind === "boss" || e.kind === "pod" ? 0.06 : 0.03
    this.bump(e.kind === "mega" ? 1 : e.kind === "boss" ? 0.28 : e.kind === "pod" ? 0.12 : 0.05)
    if (e.kind === "pod" && scored) {
      this.showTip("pod", "Gold pods split into two bees that dive past you. Hold still and let them go by!")
      this.splitPod(e)
    }
    if (e.capture && (this.twinPhase === "approach" || this.twinPhase === "grab")) this.twinPhase = "cancel"
    if (e.holding) this.releaseHold(e)
  }

  enemyPoints(e: Enemy) {
    if (e.kind === "mega") return 1000
    if (e.kind === "boss") return 150
    if (e.kind === "pod") return 100
    if (e.kind === "dancer") return 100
    if (e.kind === "butterfly") return 80
    if (e.kind === "miner") return 100
    if (e.kind === "cinder") return 80
    return 50
  }

  splitPod(e: Enemy) {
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
          // Split bees start slow and wide (they used to bracket the ship at full
          // speed and caused most early deaths) and tighten up by stage 14.
          diveDur: Math.max(1.15, 1.6 - Math.min(0.35, this.stage * 0.015)) * lerp(1.8, 1, this.ramp(4, 14)),
          originX: x,
          originY: e.y,
          aimX: clamp(this.player.x + side * lerp(34, 18, this.ramp(4, 14)), 18, W - 18),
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

  releaseHold(e: Enemy) {
    e.holding = false
    if (this.twinPhase === "dock" || this.twinPhase === "captured" || this.twinPhase === "grab") {
      this.cancelTwin()
      return
    }
    this.rescue = { x: e.x, y: e.y + 4, alive: true }
  }

  cancelTwin() {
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

  activateTwin() {
    if (this.twinPhase !== "dock" || this.bossDefeatProcessed) return
    if (this.enemies.some((e) => e.alive && e.kind === "mega")) return
    const x = this.twinX
    const y = this.twinY
    this.twinPhase = "active"
    this.twinReward = true
    this.bossPattern = 6
    this.bossName = "EVIL CLONE"
    this.ccGhosts = []
    // Your captured ship turns into it before the fight (see tickCloneArrive).
    this.ccArrive = 0
    this.vdTier = 0
    this.vdStep = 0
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
        hp: Math.max(CLONE_LIFE, this.bossLife()),
        hpMax: Math.max(CLONE_LIFE, this.bossLife()),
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

  trialStep(step: string) {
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

  pingShield() {
    this.shieldFlash = 0.14
    this.burst(this.player.x, this.player.y - 2, "#3ee0ff", 6)
    this.sfx.shieldHit()
    this.buzz(35)
  }

  killPlayer() {
    if (!this.player.alive || this.player.invuln > 0 || this.mode !== "playing") return
    this.player.alive = false
    this.clearPlayerShots()
    if (this.twinPhase === "dock" || this.twinPhase === "captured" || this.twinPhase === "grab") this.cancelTwin()
    this.player.dual = false
    this.twinReward = false
    // Losing a ship takes you back to the plain gun (arsenal.ts).
    this.loseGun()
    this.shieldT = 0
    this.tractorT = 0
    this.fireCd = 999
    this.breakChain()
    this.stageClean = false
    this.firework(this.player.x, this.player.y, "#f4f4f4", true)
    this.firework(this.player.x - 6, this.player.y + 2, "#ffb000", false)
    this.burst(this.player.x, this.player.y, "#ff4040", 14)
    this.stats.shipsLost += 1
    this.buzz([90, 50, 160])
    this.releaseHolds()
    this.sfx.playerDie()
    this.sfx.pinMusic(0.72)
    this.hitstop = 0.12
    this.bump(1)
    this.lives -= 1
    this.mode = "down"
    this.bannerT = this.lives > 0 ? DOWN_WAIT : 0.85
  }

  beginCapture(boss: Enemy) {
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

  finishCapture() {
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
    this.loseGun()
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

  afterDown() {
    if (this.lives <= 0) {
      this.enterGameOver()
      return
    }
    this.respawn()
    this.revive = true
    this.mode = "ready"
    this.bannerT = 1.45
  }

  clearPlayerShots() {
    for (const b of this.bullets) if (b.friendly) b.alive = false
    this.say(`[GALAXA] PLAYER PROJECTILES CLEARED`)
  }

  notePhase(e: Enemy) {
    const ratio = e.hpMax > 0 ? e.hp / e.hpMax : 1
    const mid = e.pattern === 5 ? 0.65 : 0.6
    const tier = ratio <= 0.3 ? 3 : ratio <= mid ? 2 : 1
    if (tier !== this.bossTier) {
      this.bossTier = tier
      if (this.isVoid(e) && tier >= 2) {
        this.popup(W / 2, 108, tier === 2 ? "GRAVITY RISING" : "IT SEES YOU", tier === 2 ? "#c060ff" : "#ff4a8a")
        // It stops and roars (see tickVoidRage), unless its last move is on.
        if (this.vdConsume < 0) this.vdRage = 0
      }
      if (this.isClone(e) && tier >= 2) {
        // It starts copying you (phase 2), then splits and rams (phase 3).
        this.popup(W / 2, 140, tier === 2 ? "IT'S LEARNING" : "OVERCLOCKED", tier === 2 ? "#ff40c0" : "#ff4040")
        this.bump(0.6)
        this.sfx.ccGlitch(0.5)
      }
      if (this.isBrood(e) && tier >= 2) {
        // Her eggs (phase 2) and her dive (phase 3) are coming.
        this.popup(W / 2, 140, tier === 2 ? "THE HIVE STIRS" : "QUEEN'S FURY", tier === 2 ? "#c6ff48" : "#ff70e0")
        this.bump(0.6)
        this.sfx.bqScreech()
      }
      if (this.isVoidwing(e) && tier >= 2) {
        // Its armour giving way, called out so the player feels the progress.
        this.popup(W / 2, 96, tier === 2 ? "ARMOR BREACHED" : "CRITICAL DAMAGE", tier === 2 ? "#ffb024" : "#ff4040")
        this.burst(e.x, e.y, "#ffb024", 12)
        this.sfx.explode(true)
      }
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

  bossPhase(e: Enemy) {
    const ratio = e.hpMax > 0 ? e.hp / e.hpMax : 1
    const mid = e.pattern === 5 ? 0.65 : 0.6
    return ratio <= 0.3 ? 3 : ratio <= mid ? 2 : 1
  }

  respawn() {
    this.player.x = W / 2
    this.player.alive = true
    this.player.dual = false
    this.player.invuln = 2.15
    this.pointerX = W / 2
    this.fireCd = 0
    for (const b of this.bullets) b.alive = false
  }

  needsBoss() {
    return this.isBossStage()
  }

  enterBoss() {
    this.flyby = null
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

  enterVictory() {
    if (this.mode === "victory") return
    this.addScore(10000)
    this.clearBonus = 10000
    for (const b of this.bullets) b.alive = false
    if (this.gem) this.gem.alive = false
    this.enemies = []
    this.pendingStage = null
    this.hyperdriveAuthorized = false
    this.hyperdriveActive = false
    this.recordDaily()
    if (this.runKind !== "story") this.recordMode(true)
    if (!this.daily && this.runKind !== "endless") {
      this.wonRun = this.runKind === "rush" ? "rush" : "story"
      this.checkUnlocks()
      this.wonRun = null
    }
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
    const fresh = this.score > this.runHigh && this.score > 0
    if (this.score > this.high) this.high = this.score
    this.name = [0, 0, 0]
    this.nameAt = 0
    this.prevLeft = true
    this.prevRight = true
    this.prevFire = true
    this.nameOn = this.runKind === "story" && this.qualifies()
    if (fresh) this.sfx.extra()
    this.persist()
    this.say(`[VICTORY] stage=${this.stage} score=${this.score} kills=${this.kills} bosses=${this.bossesDown}`)
    // The ending cutscene plays first, then the GALAXA COMPLETE screen (a
    // Boss Rush goes straight to its own finishing screen).
    if (this.runKind === "rush") {
      this.sfx.fanfare()
      this.finishEnding()
      this.victoryT = 3.15
    } else this.startEnding()
  }

  tickFinalRuin() {
    const left = this.bossFall
    const cue = (step: number, at: number) => left <= at && this.ruinStep < step
    if (this.bossPattern === 5) {
      // The phoenix: a rumble through its last cry, then it plunges into
      // the sun, and the sun swallows it in a splash of fire.
      if (left > PHOENIX_FALL - PHOENIX_BURST) this.bump(0.05)
      if (cue(1, PHOENIX_FALL - PHOENIX_BURST)) {
        this.ruinStep = 1
        this.phoenixRain = []
        this.flares = []
        this.sfx.phoenixDive()
      }
      if (cue(2, PHOENIX_FALL - PHOENIX_IMPACT)) {
        this.ruinStep = 2
        const sea = horizonAt(this.bossX)
        this.bossFlash = 0.4
        this.burst(this.bossX, sea, "#fff6d2", 16)
        this.burst(this.bossX, sea, "#ffb000", 14)
        this.sfx.phoenixDeath()
        this.sfx.flareBurst()
        this.bump(1)
      }
      return
    }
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

  onClear() {
    this.endEvents()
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
      if (this.endsRun()) {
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
      this.escPush = 0
      this.escRumble = 0
      this.heistBreak = -1
      this.heistMeter = 0
      this.heistHeld = true
      this.mode = "finale"
      this.go("MISSION_COMPLETE")
      this.sfx.explode(true)
      this.sfx.fanfare()
      this.bump(0.8)
      return
    }
    const bonus = dance ? 2000 : this.stageClean ? 2000 : 1200
    if (!dance && this.flowsOn()) {
      this.flowOn(bonus)
      return
    }
    this.clearBonus = bonus
    this.addScore(bonus)
    for (const b of this.bullets) b.alive = false
    if (this.gem) this.gem.alive = false
    const cheered = this.cheerFirst("stage")
    this.bannerTop = dance ? "DANCE CLEAR" : "FORMATION CLEAR"
    this.bannerSub = `+${bonus}`
    this.mode = "bonus"
    this.bannerT = 1.15
    // The first stage a player ever clears is celebrated instead of the
    // banner (with its own jingle), and the break is a little longer.
    if (cheered) {
      this.bannerTop = ""
      this.bannerSub = ""
      this.bannerT = 2.2
    } else this.sfx.fanfare()
  }

  tickFinale(dt: number) {
    // World 4 ends with the escape up out of the planet instead (escape.ts).
    if (this.stage === 20 && this.envId === "grave" && !this.reduced) {
      this.tickEscape(dt)
      return
    }
    // World 6 ends with the Phoenix stealing the hyperdrive (phoenixheist.ts).
    if (this.heistOn()) {
      this.tickHeist(dt)
      return
    }
    // World 5 ends with the core settling and the sea freezing over (leviice.ts).
    if (this.frostEnding()) {
      this.tickFrostEnd(dt)
      return
    }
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

  startHyperdriveAfterBossDefeat() {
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

  beginWarp() {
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

  heldFire() {
    return this.down("Space") || this.down("KeyZ") || this.down("KeyJ") || this.down("Enter") || this.touchF || this.padFire
  }

  tickWarp(dt: number) {
    this.warpT += dt
    this.warpHeld = this.heldFire()
    if (this.reduced) {
      if (this.warpT >= 1.8) this.reachArrival()
      return
    }
    // After the Phoenix, with no hyperdrive: flying to the sun (phoenixheist.ts).
    if (this.sunFlight()) {
      this.tickSunFlight(dt)
      return
    }
    const charge0 = 2
    const oval0 = 2.75
    const bend0 = 3.5
    const done = this.descent ? SWALLOW.out : this.landing ? 4.25 + LAND_STORY : 4.25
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
      // Bound for the sun, the ship stays high: it dives down to the surface
      // once it arrives (see tickSunDive).
      this.player.y = this.sunBound() ? 78 : lerp(78, 166, ease)
      this.trauma = 0.08 * (1 - ease)
    }
    const cues = this.descent
      ? [0.02, 0.55, 1.15, 2.1, SWALLOW.horizon, SWALLOW.burst]
      : this.landing
        ? [0.02, 0.7, 2.2, LAND_FOUND, 3.5 + LAND_STORY, 4.05 + LAND_STORY]
        : [0.02, 0.7, 2, 2.75, 3.5, 4.05]
    while (this.warpCue < cues.length && this.warpT >= (cues[this.warpCue] ?? 99)) {
      if (this.descent) {
        if (this.warpCue === 2) this.sfx.warning()
        else if (this.warpCue === 4) this.sfx.warpJump()
        else if (this.warpCue === 5) this.sfx.arrive()
      } else if (this.warpCue === 1) this.sfx.mission()
      else if (this.warpCue === 2) {
        // Landing: out of energy, the hyperdrive won't start.
        if (this.landing) this.sfx.warning()
        else this.sfx.charge()
      } else if (this.warpCue === 3) {
        // (Landing: the scan finds the power source.)
        this.sfx.hyperReady()
      }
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

  puff() {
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

  reachArrival() {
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
    if (!this.sunBound()) this.player.y = 166
    this.vx = 0
    // Coming out of the black hole: thrown out into the new world (see
    // tickHoleExit).
    this.holeExitT = this.descent && !this.reduced ? 0 : -1
    this.descent = false
    this.swallowed = false
    this.shipScale = 1
    this.shipSpin = 0
    this.shipStretch = 1
    this.shipRed = 0
    this.swallowTrail = []
    for (const p of this.particles) p.alive = false
    this.persist()
    this.hyperdriveCompleted = true
    if (!this.go("ARRIVAL")) return
    this.advanceStageAfterHyperdrive()
  }

  advanceStageAfterHyperdrive() {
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
    // Endless: past the Phoenix, round again on the next lap.
    if (this.runKind === "endless" && newStage < oldStage) {
      this.lap += 1
      this.popup(W / 2, 90, `LAP ${this.lap + 1}`, "#ff6bf0")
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
    // Arriving at the sun from the magma world: the ship dives down through
    // the corona to fly low over the surface (a longer start to the stage).
    if (this.bendFrom === "magma" && this.envId === "sun" && !this.reduced) {
      this.sunDiveT = 0
      this.bannerT = SUN_DIVE
      // It dives from wherever the warp left it.
      this.sunDiveFrom = this.player.y < 160 ? this.player.y : SUN_DIVE_FROM
      this.player.y = this.sunDiveFrom
      this.sfx.sunDive()
    }
    // Thrown out of the black hole: the ship comes out where the white hole
    // opens and glides down into place (a longer start to the stage).
    if (this.holeExitT >= 0) {
      this.bannerT = HOLE_EXIT
      this.player.y = 92
    }
  }

  // The throw out of the black hole into the new world (see drawHoleExit).
  tickHoleExit(dt: number) {
    this.holeExitT += dt
    const k = clamp(this.holeExitT / (HOLE_EXIT * 0.85), 0, 1)
    const ease = 1 - (1 - k) * (1 - k) * (1 - k)
    this.player.x = W / 2
    this.player.y = lerp(92, 166, ease)
    this.trauma = Math.max(this.trauma, 0.12 * (1 - k))
    if (this.holeExitT < 0.5 && !this.reduced && Math.random() < 0.8) this.puff()
    if (this.holeExitT >= HOLE_EXIT) this.holeExitT = -1
  }

  initNextStage() {
    this.blockStage(this.stage + 1, "INIT_NEXT")
  }

  commitArrival() {
    this.blockStage(this.pendingStage ?? this.stage + 1, "TIMER")
  }

  openStage() {
    this.sunDiveT = -1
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
    this.flyby = null
    this.flybyDone = false
    this.mode = "ready"
    this.bannerT = 0.5
    this.diveClock = 1.15
    this.wavesCleared = 0
    this.hyperdriveCompleted = false
    this.pendingStage = null
    this.loadEnvironmentForStage(this.stage)
    if (this.envId === "frost") this.heatT = 0
    if (this.envId === "magma") this.chargeT = 0
  }

  /* Whether the next stage follows straight on, with no stop: every stage
     but a boss stage (which ends in its finale and the jump to the next
     world). Into a boss stage too: its escorts fly in without a stop, and
     the boss's own warning comes when they are cleared. */
  flowsOn() {
    const next = this.stage + 1
    return !this.isBossStage() && next <= 35 && this.player.alive
  }

  /* Goes straight on to the next stage: the bonus is added, the stage
     number at the bottom blinks, and the next swarm starts flying in after a
     short breath. You keep flying and shooting the whole time. */
  flowOn(bonus: number) {
    this.cheerFirst("stage")
    this.clearBonus = bonus
    this.addScore(bonus)
    for (const b of this.bullets) if (!b.friendly) b.alive = false
    this.runClears += 1
    this.checkUnlocks()
    this.stage += 1
    this.flow = "STAGE_ACTIVE"
    this.pendingStage = null
    this.bossDefeatProcessed = false
    this.bossFought = false
    this.bossWarningShown = false
    this.bossState = "NO_BOSS"
    this.hyperdriveCompleted = false
    this.hyperdriveAuthorized = false
    this.resetBossState()
    this.rescue = null
    this.stageClean = true
    this.armWave = false
    this.wave = "swarm"
    this.enemies = []
    this.flyby = null
    this.flybyDone = false
    this.wavesCleared = 0
    this.loadEnvironmentForStage(this.stage)
    this.prize = null
    // World 4: how far down the power source still is (see drawDepth).
    if (this.envId === "grave") this.depthT = 0
    // World 5: how far the power source has cooled (see frostcore.ts).
    if (this.envId === "frost") this.heatT = 0
    if (this.envId === "magma") this.chargeT = 0
    // The CORE's flyby (stage 3) comes first, instead of the swarm.
    if (this.wantsFlyby()) this.startFlyby()
    else this.spawnWave()
    // A short breath before the new swarm comes in.
    for (const e of this.enemies) e.enterDelay += FLOW_BREATH
    this.diveClock = (this.stage <= 4 ? 0.45 : 0.9) + FLOW_BREATH
    this.stageFlashT = STAGE_FLASH
    this.stageFlashBonus = bonus
    this.sfx.rescue()
  }

  beginReady() {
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
    this.runClears += 1
    this.checkUnlocks()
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

  twinFire(e: Enemy) {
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

  armFoe(x: number, y: number, vx: number, vy: number, drag = 1, style: Weapon = "pulse", hunt = 0) {
    let count = 0
    let quills = 0
    for (const b of this.bullets) {
      if (!b.alive || b.friendly) continue
      if (b.style === "quill") quills++
      else count++
    }
    if (style === "quill" ? quills >= 9 : count >= this.foeCap) return
    const b = this.allocBullet()
    if (!b) return
    b.alive = true
    b.friendly = false
    b.pierce = false
    b.style = style
    b.hits.length = 0
    b.hunt = hunt
    // Pooled bullets keep old values: clear the ones some styles use.
    b.arc = 0
    b.wide = 0
    b.x = x
    b.y = y
    b.vx = vx * drag
    b.vy = vy * drag
  }

  scheduleDive() {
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

  maybeRelief() {
    const plain = this.enterStyle === "column" || this.enterStyle === "pincer" || this.enterStyle === "drop" || this.enterStyle === "rise"
    if (this.reliefSent || this.wave !== "swarm" || !plain || this.stage < 7) return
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

  launchDive(e: Enemy, capture: boolean, delay: number, style: number) {
    if (capture) this.showTip("capture", "The captain's blue beam can grab your ship! Shoot the captain carrying it to win it back and fly two ships.")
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
    if (e.kind === "bee" || e.kind === "cinder") e.diveDur = Math.max(1.7, 2.7 - shrink) * calm
    else if (e.kind === "butterfly" || e.kind === "miner") e.diveDur = Math.max(2.5, 3.5 - shrink * 0.5) * calm
    else if (e.kind === "pod") e.diveDur = Math.max(2, 2.9 - shrink) * calm
    else e.diveDur = Math.max(2.4, 3.6 - shrink) * calm
    e.originX = s.x
    e.originY = s.y
    e.aimX = clamp(this.player.x, 18, W - 18)
    e.x = s.x
    e.y = s.y
  }

  // Difficulty ramp: 0 up to stage `from`, 1 from stage `to`, rising evenly in
  // between. Settings below blend between their easy and hard values with it, so
  // the game gets harder a little each stage instead of in big steps.
  ramp(from: number, to: number) {
    return clamp((this.diffStage() - from) / (to - from), 0, 1)
  }

  // Slows dives down (higher = slower).
  calm() {
    return lerp(1.55, 1.06, this.ramp(3, 14))
  }

  diveCap() {
    const s = this.diffStage()
    if (s <= 3) return 1
    if (s <= 8) return 2
    // Endless laps past the first send one more diver at a time (up to 5).
    return 3 + Math.min(2, this.lapHeat())
  }

  diveInterval() {
    const s = this.diffStage()
    if (s <= 2) return 2.5
    if (s <= 3) return 2.3
    return lerp(2.8, 1.7, this.ramp(4, 25)) / (1 + 0.12 * this.lapHeat())
  }

  chainBonus() {
    this.combo = Math.min(9, this.combo + 1)
    this.comboT = 2.2
    const extra = [0, 0, 50, 100, 200, 350, 500, 800, 800, 1000][this.combo] ?? 0
    if (this.combo >= 3) this.sfx.combo(this.combo)
    return extra
  }

  breakChain() {
    this.combo = 0
    this.comboT = 0
  }

  spawnEscorts() {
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

  enterGameOver() {
    this.recordDaily()
    if (this.runKind !== "story") this.recordMode(false)
    this.persist()
    this.mode = "gameover"
    this.bannerT = 0.45
    this.pickStage = this.stage
    if (this.score > this.high) this.high = this.score
    this.nameOn = this.runKind === "story" && this.qualifies()
    this.name = [0, 0, 0]
    this.nameAt = 0
    this.prevLeft = true
    this.prevRight = true
    this.prevFire = true
    this.persist()
    this.sfx.gameOver()
  }

  qualifies() {
    if (this.score <= 0) return false
    if (this.board.length < 8) return true
    return this.score > (this.board[7]?.score ?? 0)
  }

  cycleName(dir: number) {
    const slot = this.nameAt
    const cur = this.name[slot] ?? 0
    this.name[slot] = (cur + (dir < 0 ? 25 : 1)) % 26
    this.emit()
  }

  tickName() {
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

  commitName() {
    const name = this.name.map((n) => String.fromCharCode(65 + n)).join("")
    this.board.push({ name, score: this.score })
    this.board.sort((a, b) => b.score - a.score)
    this.board = this.board.slice(0, 8)
    this.high = Math.max(this.high, this.board[0]?.score ?? 0)
    this.nameOn = false
    this.persist()
    this.sfx.fanfare()
  }

  addScore(n: number) {
    this.score += n
    if (this.score > this.high) this.high = this.score
    while (this.score >= this.nextLife && this.lives < 9) {
      this.lives += 1
      this.nextLife += 20000
      this.sfx.extra()
      this.popup(this.player.x, this.player.y - 18, "1UP")
    }
  }

  popup(x: number, y: number, text: string, color = "#ffb000") {
    const p = this.popups.find((item) => !item.alive)
    if (!p) return
    p.alive = true
    p.x = x
    p.y = y
    p.text = text
    p.color = color
    p.life = 0.7
  }

  mote(x: number, y: number, color: string, life = 0.2) {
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
    p.life = life
    p.max = life
    p.color = color
    p.burst = color
    p.big = false
    p.morph = false
    p.form = 0
    p.tx = 0
    p.ty = 0
  }

  burst(x: number, y: number, color: string, n: number) {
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

  firework(x: number, y: number, color: string, big: boolean) {
    if (this.reduced || y < 18) {
      this.bloom(x, y, color, big)
      return
    }
    const room = Math.max(8, y - 10)
    const rise = Math.min(big ? 34 : 22, room)
    this.armShell(x, y, (Math.random() - 0.5) * 14, -78, rise / 78, color, big, 0, false)
    if (big) this.armShell(x, y, (Math.random() - 0.5) * 22, -58, Math.min(0.42, rise / 58 + 0.08), "#f4f4f4", false, 0, false)
  }

  armShell(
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

  bloom(x: number, y: number, color: string, big: boolean, form = 0) {
    // Only the big fireworks (bosses, celebrations) crackle; an ordinary
    // kill's firework stays silent, so its explosion is the only thing heard.
    if (big) this.sfx.crackle()
    this.fillBurst(x, y, color, big, form)
    if (big && form !== 4) this.fillBurst(x, y, "#f4f4f4", false, form === 2 ? 2 : 1)
  }

  fillBurst(x: number, y: number, color: string, big: boolean, form: number) {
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

  becomePrize(x: number, y: number) {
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

  shipPoints(cx: number, cy: number) {
    const ship = shipById(this.shipId)
    const rows = ship.base
    const h = rows.length
    const w = rows[0]?.length ?? 0
    const colors = ship.pal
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

  bump(amount: number) {
    if (this.reduced) return
    this.trauma = Math.min(1, this.trauma + amount)
  }

  updateParticles(dt: number) {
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
      // Over the black hole, everything drifts in toward it.
      if (this.envId === "rocks" && this.wave !== "boss") {
        const hx = 80 - p.x
        const hy = 102 - p.y
        const hd = Math.max(10, Math.hypot(hx, hy))
        const pull = 2600 / (hd * hd)
        p.vx += (hx / hd) * pull * 60 * dt
        p.vy += (hy / hd) * pull * 60 * dt
      }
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

  updatePopups(dt: number) {
    for (const p of this.popups) {
      if (!p.alive) continue
      p.y -= 14 * dt
      p.life -= dt
      if (p.life <= 0) p.alive = false
    }
  }

  updateStars(dt: number) {
    const push = this.mode === "warp" || this.mode === "victory" || this.mode === "ending" ? this.starPush : 1
    for (const s of this.stars) {
      s.y += s.v * push * dt
      if (s.y >= H) {
        s.y = 0
        s.x = Math.random() * W
      }
    }
  }

  seedStars() {
    this.stars = Array.from({ length: 40 }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      v: 6 + Math.random() * 20,
      c: "#f4f4f4",
      a: 0.28 + Math.random() * 0.55,
    }))
    this.syncSky()
  }

  syncSky() {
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

  updateDecor(dt: number) {
    if (!this.envId || this.envId === "stars") return
    const push = this.mode === "warp" || this.mode === "victory" || this.mode === "ending" ? this.starPush : 1
    stepDecor(this.decor, dt, push)
  }

  blankBullet(): Bullet {
    return { x: 0, y: 0, vx: 0, vy: 0, friendly: false, alive: false, pierce: false, style: "pulse", hits: [], hunt: 0, arc: 0, wide: 0, dmg: 1, volley: 0 }
  }

  blankParticle(): Particle {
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

  allocBullet() {
    return this.bullets.find((b) => !b.alive) ?? null
  }

  allocParticle() {
    return this.particles.find((p) => !p.alive) ?? null
  }

  diveLevels() {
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

  draw() {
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
    ctx.fillStyle = this.envId && this.mode !== "title" && this.mode !== "ending" && this.mode !== "victory" ? skyColor(this.envId) : "#000000"
    ctx.fillRect(0, 0, W, H)
    const mag = this.shakeOn ? this.trauma * this.trauma * 2.4 : 0
    const ox = Math.round(Math.sin(this.time * 91.7) * Math.sin(this.time * 37.2) * mag)
    const oy = Math.round(Math.cos(this.time * 83.1) * Math.sin(this.time * 41.9) * mag)
    ctx.save()
    try {
      ctx.translate(ox, oy)
      const plated = this.mode !== "title" && this.mode !== "victory" && this.mode !== "ending" && this.drawWorldPlate(ctx)
      const skipOval = this.descent || this.landing || this.sunFlight()
      // The hyperdrive's tunnel, then the next world opening over it, both under the ship.
      if (this.mode === "warp" && !skipOval) {
        this.drawTunnel(ctx)
        this.drawBend(ctx)
      }
      if (this.mode === "warp" && this.landing) this.drawLanding(ctx)
      if (!plated || (this.mode === "warp" && !skipOval) || this.mode === "victory") this.drawStars(ctx)
      if (this.mode !== "title" && this.mode !== "ending" && this.envId === "stars" && !plated) paintDecor(ctx, this.decor, this.envId, this.time)
      if (this.mode === "title") this.drawTitleWorld(ctx)
      else if (this.mode === "intro") this.drawIntro(ctx)
      else if (this.mode === "ending") this.drawEndingScene(ctx)
      else if (this.mode === "victory") this.drawEnding(ctx)
      else {
        this.drawPlayWorld(ctx)
        this.drawEdgeFrost(ctx)
      }
      if (this.holeExitT >= 0) this.drawHoleExit(ctx)
    } finally {
      ctx.restore()
    }
    if (this.mode === "warp" && this.descent) this.drawSwallowFade(ctx)
    if (this.mode === "paused" || this.mode === "gameover") {
      ctx.fillStyle = this.mode === "gameover" ? "rgba(0,0,0,0.72)" : "rgba(0,0,0,0.5)"
      ctx.fillRect(0, 0, W, H)
    }
    if (this.mode === "title") this.drawTitleHud(ctx)
    else if (this.mode !== "gameover" && this.mode !== "victory" && this.mode !== "intro" && this.mode !== "ending") this.drawHud(ctx)
    if (this.cheer && this.mode !== "title" && this.mode !== "gameover") this.drawCheer(ctx)
    this.drawBanner(ctx)
  }

  /* Picks the music for the current mode once per frame. Kept out of draw()
     so drawing has no side effects. */
  syncMusic() {
    try {
      this.sfx.setBed(this.musicBed())
      this.sfx.updateMusic()
      if (this.mode === "title") this.sfx.playTitle()
      else this.sfx.stopTitle()
    } catch {
      /* music must not stop the frame */
    }
  }

  tickEntry() {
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
    const dark = holeDark()
    if (t < SWALLOW.horizon) {
      // Pulled in on a tightening spiral, faster and faster, round the hole
      // (against the way the disk turns), stretched longer and thinner the
      // nearer it gets.
      const u = (t - 1.05) / (SWALLOW.horizon - 1.05)
      const e = u * u * (1.4 - 0.4 * u)
      const r = lerp(64, dark + 5, e)
      const a = Math.PI / 2 + e * Math.PI * 1.75
      this.player.x = HOLE_X + Math.cos(a) * r
      this.player.y = HOLE_Y + Math.sin(a) * r * 0.95
      this.shipStretch = 1 + e * e * 2.2
      this.shipRed = e > 0.7 ? (e - 0.7) / 0.3 * 0.5 : 0
      this.shipScale = 1
      this.swallowed = false
      this.trauma = 0.05 + 0.12 * e
    } else if (t < SWALLOW.dark) {
      // Frozen at the edge: the ship hangs there, reddening and fading, as
      // its light struggles out.
      const k = (t - SWALLOW.horizon) / (SWALLOW.dark - SWALLOW.horizon)
      const a = Math.PI / 2 + Math.PI * 1.75 + k * 0.12
      const r = dark + 5 - k * 3
      this.player.x = HOLE_X + Math.cos(a) * r
      this.player.y = HOLE_Y + Math.sin(a) * r * 0.95
      this.shipStretch = 3.2 + k * 1.5
      this.shipRed = 0.5 + 0.5 * k
      this.shipScale = 1 - k
      this.swallowed = k > 0.97
      this.trauma = 0.04
    } else if (t < SWALLOW.tunnel) {
      // Gone: a moment of nothing.
      this.swallowed = true
      this.trauma = 0
    } else {
      // Falling down the tunnel inside, back in one piece.
      const k = Math.min(1, (t - SWALLOW.tunnel) / 0.5)
      this.swallowed = false
      this.shipStretch = 1
      this.shipRed = 0
      this.shipScale = 1
      this.player.x = W / 2 + Math.sin(t * 2.3) * 6
      this.player.y = lerp(196, 150, k * (2 - k))
      this.trauma = 0.06
    }
    this.shipSpin = 0
    const last = this.swallowTrail[this.swallowTrail.length - 1]
    if (t < SWALLOW.horizon && (!last || Math.hypot(last.x - this.player.x, last.y - this.player.y) > 2.4)) {
      this.swallowTrail.push({ x: this.player.x, y: this.player.y })
      if (this.swallowTrail.length > 12) this.swallowTrail.shift()
    }
    if (t >= SWALLOW.horizon && this.swallowTrail.length) this.swallowTrail.shift()
  }

  resetSwallow() {
    this.descent = false
    this.landing = false
    this.shipSpin = 0
    this.shipScale = 1
    this.shipStretch = 1
    this.shipRed = 0
    this.swallowed = false
    this.swallowTrail = []
    this.warpT = 0
  }

  recoverSwallow() {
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

  tripVeil(t: number, rise: number, full: number, hold: number, fall: number) {
    if (t < rise || t > fall) return 0
    if (t < full) return (t - rise) / Math.max(0.05, full - rise)
    if (t < hold) return 1
    return Math.max(0, 1 - (t - hold) / Math.max(0.05, fall - hold))
  }

  musicBed(): Bed {
    if (!this.musicOn) return "off"
    if (this.mode === "victory") return "boss"
    if (this.mode === "ending") {
      // Quiet as the sun calms, the hyperspace theme for the jump, then the
      // game's main theme for the homecoming (an echo of the intro).
      const t = this.ending?.t ?? 0
      return t < 3.4 ? "off" : t < 7.3 ? "hyper" : "intro"
    }
    if (this.mode === "intro") {
      // Battle music for the fight, the boss theme when the CORE arrives, then
      // silence after the mothership falls so the launch jingle stands out.
      const t = this.intro?.t ?? 0
      return t < 8.3 ? "war" : t < 16.6 ? "boss" : "off"
    }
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

  tickEnding(dt: number) {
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

  emit() {
    const boardSig = this.board.map((row) => `${row.name}${row.score}`).join(",")
    const sig = `${this.mode}|${this.score}|${this.high}|${this.lives}|${this.stage}|${this.pickStage}|${this.sfxOn ? 1 : 0}|${this.musicOn ? 1 : 0}|${this.nameOn ? 1 : 0}|${this.twin ? 2 : 1}|${this.autoFire ? 1 : 0}|${this.tip}|${this.tipKind}|${this.shipId}|${this.unlocked.join(",")}|${this.daily?.date ?? ""}|${this.dailyBest.date}:${this.dailyBest.score}|${this.shakeOn ? 1 : 0}${this.vibrateOn ? 1 : 0}|${this.stats.games}|${this.nova >= 1 ? 1 : 0}|${this.runKind}|${this.rushBest.bosses}:${this.rushBest.time}:${this.rushBest.score}|${this.endlessBest.stage}:${this.endlessBest.score}|${boardSig}`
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
      autoFire: this.autoFire,
      tip: this.tip,
      tipKind: this.tipKind,
      ship: this.shipId,
      unlocked: [...this.unlocked],
      daily: !!this.daily,
      dailyDate: todayKey(),
      dailyRules: describeDaily(dailyRules(todayKey())),
      // -1 means today's challenge hasn't been played yet.
      dailyBest: this.dailyBest.date === todayKey() ? this.dailyBest.score : -1,
      shake: this.shakeOn,
      vibrate: this.canVibrate ? this.vibrateOn : null,
      novaReady: this.nova >= 1,
      runKind: this.runKind,
      rushBest: { ...this.rushBest },
      endlessBest: { ...this.endlessBest },
      stats: { ...this.stats, gems: { ...this.stats.gems }, bosses: this.bossesBeaten.length, best: this.high },
      scores: this.board.map((row) => ({ name: row.name, score: row.score })),
    })
  }

  load() {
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
        autoFire?: boolean
        tips?: unknown
        ship?: unknown
        unlocked?: unknown
        bosses?: unknown
        dailyBest?: unknown
        shake?: unknown
        vibrate?: unknown
        stats?: unknown
        introSeen?: unknown
        rushBest?: unknown
        endlessBest?: unknown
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
      if (typeof data.autoFire === "boolean") this.autoFire = data.autoFire
      if (Array.isArray(data.tips)) this.tipsSeen = data.tips.filter((t): t is string => typeof t === "string")
      if (Array.isArray(data.unlocked)) {
        for (const id of data.unlocked) {
          const ship = SHIPS.find((s) => s.id === id)
          if (ship && !this.unlocked.includes(ship.id)) this.unlocked.push(ship.id)
        }
      }
      if (typeof data.introSeen === "boolean") this.introSeen = data.introSeen
      const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0)
      if (data.rushBest && typeof data.rushBest === "object") {
        const r = data.rushBest as Record<string, unknown>
        this.rushBest = { bosses: Math.min(7, Math.floor(num(r.bosses))), time: num(r.time), score: Math.floor(num(r.score)) }
      }
      if (data.endlessBest && typeof data.endlessBest === "object") {
        const r = data.endlessBest as Record<string, unknown>
        this.endlessBest = { stage: Math.floor(num(r.stage)), score: Math.floor(num(r.score)) }
      }
      if (typeof data.shake === "boolean") this.shakeOn = data.shake
      if (typeof data.vibrate === "boolean") this.vibrateOn = data.vibrate
      if (data.stats && typeof data.stats === "object") {
        const saved = data.stats as Record<string, unknown>
        for (const key of ["games", "playSeconds", "bestStage", "enemies", "shipsLost", "bossKills", "dailies"] as const) {
          const v = saved[key]
          if (typeof v === "number" && Number.isFinite(v) && v >= 0) this.stats[key] = v
        }
        if (saved.gems && typeof saved.gems === "object") {
          for (const [k, v] of Object.entries(saved.gems as Record<string, unknown>)) if (typeof v === "number" && v >= 0) this.stats.gems[k] = v
        }
      }
      const best = data.dailyBest as { date?: unknown; score?: unknown } | undefined
      if (best && typeof best.date === "string" && typeof best.score === "number") this.dailyBest = { date: best.date, score: best.score }
      if (Array.isArray(data.bosses)) this.bossesBeaten = data.bosses.filter((n): n is number => typeof n === "number" && n > 0)
      if (typeof data.ship === "string" && this.unlocked.includes(shipById(data.ship).id)) this.shipId = shipById(data.ship).id
      if (typeof data.music === "boolean") {
        this.musicOn = data.music
        this.sfx.setMusic(this.musicOn)
      }
    } catch {
      /* ignore broken saves */
    }
  }

  persist() {
    try {
      localStorage.setItem(
        SAVE_KEY,
        JSON.stringify({ version: 2, high: this.high, board: this.board, twin: this.twin, warpSeen: this.warpSeen, sfx: this.sfxOn, music: this.musicOn, autoFire: this.autoFire, tips: this.tipsSeen, ship: this.shipId, unlocked: this.unlocked, bosses: this.bossesBeaten, dailyBest: this.dailyBest, shake: this.shakeOn, vibrate: this.vibrateOn, stats: this.stats, introSeen: this.introSeen, rushBest: this.rushBest, endlessBest: this.endlessBest }),
      )
    } catch {
      /* private mode */
    }
  }
}

// Game is split across files in ./engine-parts. Each file exports an object
// of methods; they are copied onto Game.prototype here so `this.drawHud()` etc.
// work exactly as if they were written inside the class.
// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging
export interface Game
  extends IntroMethods,
    EndingMethods,
    FlybyMethods,
    VoidwingMethods,
    VoidBossMethods,
    BroodMethods,
    CloneMethods,
    EventMethods,
    SunfireMethods,
    World1Methods,
    FirstsMethods,
    GravityMethods,
    DepthsMethods,
    EscapeMethods,
    FrostCoreMethods,
    FrostLifeMethods,
    LeviThawMethods,
    CoreChargeMethods,
    TitanWakeMethods,
    MagmaLifeMethods,
    TitanForgeMethods,
    PhoenixHeistMethods,
    EnemyTrickMethods,
    ArsenalMethods,
    TitleCoverMethods,
    ModeMethods,
    LeviIceMethods,
    LeviSeaMethods,
    PhoenixSunMethods,
    FormationMethods,
    LeviathanMethods,
    TitanMethods,
    CraterMethods,
    PhoenixMethods,
    WavesMethods,
    BossAiMethods,
    BossIceMethods,
    BossFireMethods,
    BossVoidMethods,
    AssetsMethods,
    DrawWorldMethods,
    DrawPlayMethods,
    DrawFireBossesMethods,
    DrawIceVoidBossesMethods,
    DrawHudMethods {}

Object.assign(Game.prototype, introMethods, endingMethods, flybyMethods, voidwingMethods, voidBossMethods, broodMethods, cloneMethods, eventMethods, sunfireMethods, world1Methods, firstsMethods, gravityMethods, depthsMethods, escapeMethods, frostCoreMethods, coreChargeMethods, titanWakeMethods, magmaLifeMethods, titanForgeMethods, phoenixHeistMethods, enemyTrickMethods, arsenalMethods, titleCoverMethods, modeMethods, frostLifeMethods, leviThawMethods, leviIceMethods, leviSeaMethods, phoenixSunMethods, formationMethods, leviathanMethods, titanMethods, craterMethods, phoenixMethods, wavesMethods, bossAiMethods, bossIceMethods, bossFireMethods, bossVoidMethods, assetsMethods, drawWorldMethods, drawPlayMethods, drawFireBossesMethods, drawIceVoidBossesMethods, drawHudMethods)
