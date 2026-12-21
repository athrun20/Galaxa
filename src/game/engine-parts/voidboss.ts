import type { Game } from "@/game/engine"
import type { Bullet, Enemy } from "./shared"
import { H, W, clamp, lerp } from "./shared"
import { HOLE_X, HOLE_Y } from "@/game/worlds"
import { drawText } from "@/game/font"

// The VOID (stage 10): a giant eye risen from the black hole. Its weapons
// grow with each phase:
//   phase 1: void orbs and its gaze beam;
//   phase 2 (60% health): the gravity well (it pulls the player towards it
//            while firing a ring of orbs) and hurling its orbiting rocks;
//   phase 3 (30% health): its gaze follows the player, and tentacles slam
//            down from it.
// Every attack is announced first: the gaze charges, the well's pull swirls
// in, thrown rocks glow red with an aim line, and the floor glows where a
// tentacle will strike.

export const VOID_LIFE = 48
// How far its centre stays from the screen's sides, so its body never
// slides off the edge (its sprite is about 84 wide).
export const VOID_EDGE = 44
// Its roar when it enters a new phase, in seconds: it stops, shrieks, its eye
// flares and a shockwave rolls out.
const RAGE = 1.1
// Its last desperate move, once it drops to this share of its health: the
// black hole pulls harder while it hurls rocks and rings of orbs.
const CONSUME_AT = 0.15
const CONSUME = 5.6
const CONSUME_ROAR = 1.0
const CONSUME_ROCKS = [1.5, 2.6, 3.7]
const CONSUME_RINGS = [2.0, 3.2]
const CONSUME_PULL = 1.35
const CONSUME_SHOTS = 15
// How long its "IT HUNGERS" banner stays up, in seconds.
const HUNGER_TEXT = 2.2
// Its awakening after it rises from the black hole, in seconds: its eyelid
// opens, it looks left, then right, then fixes on the player with a shriek.
export const VOID_WAKE = 2.0
const LID_FROM = 0.25
const LID_TO = 0.95
const LOOK_L = 1.0
const LOOK_R = 1.3
const FIX = 1.6
// Its death, in seconds: it spasms, is dragged down into the black hole
// spiralling and shrinking, and the hole collapses in a blinding flash.
export const VOID_FALL = 3.2
const SPASM = 0.8
const SWALLOWED = 2.5
// How strongly the gravity well drags the player's ship (it moves at 96).
const PULL = 26
// The gaze in phase 3 follows the player this fast.
const GAZE_FOLLOW = 22
// The rocks orbiting it: start angle, distance, orbit speed, shape.
export const VOID_ROCKS = [
  { a: 0.4, r: 52, sp: 0.42, k: 0 },
  { a: 1.7, r: 56, sp: 0.28, k: 1 },
  { a: 2.9, r: 48, sp: 0.5, k: 2 },
  { a: 4.1, r: 54, sp: 0.24, k: 0 },
  { a: 5.2, r: 46, sp: 0.36, k: 1 },
]
// As it weakens, its rocks crumble away one by one (the share of damage at
// which each rock goes).
const ROCK_CRUMBLE = [0.92, 0.55, 2, 0.75, 2]
// When each tentacle strikes in the lash attack, and how long it lingers.
const LASHES = [0.5, 0.64]
const LASH_HOLD = 0.32

export const voidBossMethods = {
  isVoid(this: Game, e: Enemy): boolean {
    return e.kind === "mega" && e.pattern === 1 && this.stage === 10
  },

  voidWear(this: Game, e: Enemy): number {
    return e.hpMax > 0 ? clamp(1 - e.hp / e.hpMax, 0, 1) : 0
  },

  // Where rock `i` is now (it orbits the eye), or null if it is gone.
  voidRockAt(this: Game, i: number, ox: number, oy: number): { x: number; y: number; k: number; fade: number } | null {
    const bit = VOID_ROCKS[i]
    if (!bit) return null
    const e = this.enemies.find((q) => this.isVoid(q))
    if (e && this.voidWear(e) >= (ROCK_CRUMBLE[i] ?? 2)) return null
    const back = this.vdThrown[i] ?? 0
    let fade = 1
    if (this.time < back) {
      const left = back - this.time
      if (left > 1) return null
      fade = 1 - left
    }
    const ang = bit.a + this.time * bit.sp
    return { x: ox + Math.cos(ang) * bit.r, y: oy + Math.sin(ang) * bit.r * 0.78, k: bit.k, fade }
  },

  // The eye's centre as drawn (it bobs).
  voidCentre(this: Game, e: Enemy): { x: number; y: number } {
    return { x: Math.round(e.x), y: Math.max(74, Math.round(e.y) + Math.round(Math.sin(this.time * 1.3))) }
  },

  /* Void orbs, fired by its walk, fan and burst attacks in place of plain
     shots: slow, dark purple orbs with a glowing rim. */
  voidOrb(this: Game, x: number, y: number, vx: number, vy: number): void {
    this.armFoe(x, y, vx, vy, 1, "orb")
  },

  drawVoidOrb(this: Game, ctx: CanvasRenderingContext2D, b: Bullet): void {
    const x = Math.round(b.x)
    const y = Math.round(b.y)
    this.phoenixGlow(ctx, x, y, 5, 0.35)
    ctx.fillStyle = "#c060ff"
    ctx.fillRect(x - 2, y - 1, 5, 3)
    ctx.fillRect(x - 1, y - 2, 3, 5)
    ctx.fillStyle = "#1a0630"
    ctx.fillRect(x - 1, y - 1, 3, 3)
    ctx.fillStyle = Math.floor(this.time * 10) % 2 ? "#ff7ac4" : "#7af6ff"
    ctx.fillRect(x, y, 1, 1)
    ctx.fillStyle = "#f4e8ff"
    ctx.fillRect(x - 1, y - 2, 1, 1)
  },

  /* A rock it has thrown: a tumbling chunk of dark stone, lit from the top
     left, split by glowing void cracks, in a purple haze with a trail of
     fading afterimages and dust. */
  drawVoidRock(this: Game, ctx: CanvasRenderingContext2D, b: Bullet): void {
    const x = Math.round(b.x)
    const y = Math.round(b.y)
    const seed = b.wide * 1.7
    const spin = b.arc + this.time * (b.wide % 2 ? 3.2 : -2.6)
    const len = Math.hypot(b.vx, b.vy) || 1
    const ux = -b.vx / len
    const uy = -b.vy / len
    // Its trail: afterimages fading behind it, and specks of dust.
    for (let i = 3; i >= 1; i--) {
      const gx = x + Math.round(ux * i * 5)
      const gy = y + Math.round(uy * i * 5)
      const r = 6 - i
      ctx.fillStyle = `rgba(120, 48, 200, ${0.32 - i * 0.08})`
      ctx.fillRect(gx - r, gy - r + 1, r * 2, r * 2 - 2)
      ctx.fillRect(gx - r + 1, gy - r, r * 2 - 2, r * 2)
    }
    for (let i = 0; i < 6; i++) {
      const d = 8 + ((this.time * 40 + i * 7) % 18)
      const side = Math.sin(i * 2.3 + seed) * 3
      ctx.fillStyle = i % 2 ? "#c060ff" : "#7a5a98"
      ctx.fillRect(Math.round(x + ux * d - uy * side), Math.round(y + uy * d + ux * side), 1, 1)
    }
    // Its haze.
    const g = ctx.createRadialGradient(x, y, 4, x, y, 13)
    g.addColorStop(0, "rgba(200, 80, 255, 0.6)")
    g.addColorStop(1, "rgba(192, 96, 255, 0)")
    ctx.fillStyle = g
    ctx.fillRect(x - 13, y - 13, 26, 26)
    // The rock itself, drawn pixel by pixel as it tumbles.
    const cs = Math.cos(spin)
    const sn = Math.sin(spin)
    const glow = 0.5 + 0.5 * Math.sin(this.time * 9 + seed)
    const shape = (dx: number, dy: number) => {
      const u = dx * cs + dy * sn
      const v = -dx * sn + dy * cs
      const th = Math.atan2(v, u)
      const edge = 6.2 + 1.3 * Math.sin(3 * th + seed) + 0.7 * Math.sin(5 * th + seed * 2.3)
      return { u, v, edge, d: Math.hypot(dx, dy) }
    }
    // A dark outline first, so it stands out against the bright disc.
    ctx.fillStyle = "#08030e"
    for (let dy = -9; dy <= 9; dy++) {
      for (let dx = -9; dx <= 9; dx++) {
        const p = shape(dx, dy)
        if (p.d <= p.edge + 1.1) ctx.fillRect(x + dx, y + dy, 1, 1)
      }
    }
    for (let dy = -8; dy <= 8; dy++) {
      for (let dx = -8; dx <= 8; dx++) {
        const { u, v, edge, d } = shape(dx, dy)
        if (d > edge) continue
        // Light from the top left of the screen.
        const lit = d < 0.5 ? 0.2 : -(dx * 0.6 + dy * 0.8) / d
        const depth = d / edge
        const l = lit * (0.4 + depth)
        let c = l > 0.6 ? "#b4a4d8" : l > 0.25 ? "#7c6aa4" : l > -0.1 ? "#4e3e74" : l > -0.5 ? "#30224c" : "#1c1230"
        // A purple rim light on its shadow side, from the void behind it.
        if (depth > 0.8 && lit < -0.35) c = "#b048f0"
        // Craters.
        const c1 = Math.hypot(u - 2, v + 1.5)
        const c2 = Math.hypot(u + 2.5, v - 2)
        if (c1 < 1.5 || c2 < 1.1) c = "#1c1030"
        else if ((c1 < 2.3 && u - 2 + v + 1.5 > 0) || (c2 < 1.9 && u + 2.5 + v - 2 > 0)) c = "#9484bc"
        // Glowing void cracks through it.
        const crackA = Math.abs(u * 0.7 - v + Math.sin(u * 1.3 + seed) * 1.6 + 1)
        const crackB = Math.abs(v * 0.5 + u + 2.5 + Math.sin(v * 1.7 + seed) * 1.2)
        const crack = Math.min(crackA, v > -1 ? crackB : 9)
        if (depth < 0.9 && crack < 0.55) c = glow > 0.5 ? "#fff0ff" : "#ff9aee"
        else if (depth < 0.9 && crack < 1.2) c = "#d42cc0"
        ctx.fillStyle = c
        ctx.fillRect(x + dx, y + dy, 1, 1)
      }
    }
  },

  /* Its gaze: it glides over the player and its eye charges (the pupil
     glows), then a beam fires straight down. In phase 3 the beam slowly
     follows the player, and the eye moves with it. */
  runVoidGaze2(this: Game, e: Enemy, k: number): void {
    const rim = 74
    if (k < 0.22) {
      this.bossPose = "move"
      const lock = clamp(this.bossAimX, VOID_EDGE, W - VOID_EDGE)
      const d = k / 0.22
      const s = d * d * (3 - 2 * d)
      e.x = lerp(this.bossFromX, lock, s)
      e.y = rim
      this.vdGazeX = lock
      this.voidGaze = -1
      this.voidGazeHot = false
      return
    }
    e.x = this.vdGazeX
    e.y = rim
    if (!e.shotA) {
      e.shotA = true
      this.sfx.vdCharge((0.5 - 0.22) * this.bossActDur)
    }
    if (k < 0.5) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.35)
      this.voidGaze = this.vdGazeX
      this.voidGazeHot = false
      return
    }
    if (k < 0.8) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.45)
      this.voidGaze = this.vdGazeX
      this.voidGazeHot = true
      if (!e.shotB) {
        e.shotB = true
        this.sfx.vdBeam((0.8 - 0.5) * this.bossActDur)
        this.bump(0.3)
      }
      const pupil = this.eyePupil(this.voidCentre(e).x, this.voidCentre(e).y)
      if (!this.glazeHit && Math.abs(this.player.x - pupil.x) < 11 && this.player.y > 70) {
        this.glazeHit = true
        this.nickFrost()
      }
      return
    }
    this.voidGaze = k < 0.96 ? this.vdGazeX : -1
    this.voidGazeHot = false
    this.bossPose = "idle"
    e.open = true
  },

  /* The gravity well: it moves to the middle and the black hole's pull
     swirls in, dragging the player's ship towards it, while it fires a ring
     of void orbs (two rings in phase 3). The pull is always much weaker than
     the ship's engines. */
  runVoidWell(this: Game, e: Enemy, k: number): void {
    if (k < 0.18) {
      this.bossPose = "move"
      const d = k / 0.18
      e.x = lerp(this.bossFromX, W / 2, d * d * (3 - 2 * d))
      e.y = 74
      return
    }
    e.x = W / 2
    e.y = 74
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.25)
    if (!e.shotB) {
      e.shotB = true
      this.sfx.vdHum((0.88 - 0.18) * this.bossActDur)
    }
    const rings = this.bossPhase(e) >= 3 ? [0.4, 0.64] : [0.5]
    rings.forEach((at, i) => {
      if (this.cannonWave > i || k < at || this.mode !== "playing") return
      this.cannonWave = i + 1
      this.voidRing(e, i % 2 === 1)
    })
    if (k > 0.88) e.open = true
  },

  /* Rock throw: it picks two (three in phase 3) of the rocks orbiting it;
     they glow red with an aim line to where the player is, then it hurls
     them one after another. Thrown rocks grow back after a while. */
  runVoidRocks(this: Game, e: Enemy, k: number): void {
    this.bossPose = k < 0.2 ? "move" : "attack"
    const c = this.voidCentre(e)
    if (k < 0.2) {
      e.x = lerp(e.x, clamp(this.bossLane, VOID_EDGE, W - VOID_EDGE), 0.05)
      e.y = 74
    }
    if (!e.shotB && k >= 0.22) {
      e.shotB = true
      const count = this.bossPhase(e) >= 3 ? 3 : 2
      const ready = VOID_ROCKS.map((_, i) => i).filter((i) => {
        const at = this.voidRockAt(i, c.x, c.y)
        return at && at.fade >= 1
      })
      // Prefer the rocks nearest the player's side.
      ready.sort((a, b) => {
        const pa = this.voidRockAt(a, c.x, c.y)!
        const pb = this.voidRockAt(b, c.x, c.y)!
        return Math.abs(pa.x - this.player.x) - Math.abs(pb.x - this.player.x)
      })
      this.vdPicks = ready.slice(0, count)
      this.vdAims = this.vdPicks.map(() => ({ x: this.player.x, y: this.player.y }))
      this.sfx.coreOpen()
    }
    const launches = [0.56, 0.66, 0.76]
    this.vdPicks.forEach((rock, i) => {
      const at = launches[i] ?? 0.8
      if (this.cannonWave > i || k < at || this.mode !== "playing") return
      this.cannonWave = i + 1
      // Each later rock re-aims at where the player is now.
      const aim = i === 0 ? (this.vdAims[0] ?? this.player) : { x: this.player.x, y: this.player.y }
      this.hurlVoidRock(e, rock, aim)
    })
  },

  // Throws one of its orbiting rocks (or a fresh one from its body) at `aim`.
  hurlVoidRock(this: Game, e: Enemy, rock: number, aim: { x: number; y: number }): void {
    const c = this.voidCentre(e)
    const p = this.voidRockAt(rock, c.x, c.y)
    const from = p ?? { x: c.x, y: c.y + 12 }
    const a = Math.atan2(aim.y - from.y, aim.x - from.x)
    this.armFoe(from.x, from.y, Math.cos(a) * 56, Math.sin(a) * 56, 1, "meteor")
    // Mark it as one of its rocks (its shape and tumble) for drawing.
    const thrown = this.bullets.find((q) => q.alive && q.style === "meteor" && q.x === from.x && q.y === from.y && q.wide === 0)
    if (thrown) {
      thrown.wide = rock + 1
      thrown.arc = Math.random() * Math.PI * 2
    }
    this.vdThrown[rock] = this.time + 7
    this.sfx.wingShot()
    this.bump(0.15)
  },

  // A ring of seven orbs spraying down and out from under its eye.
  voidRing(this: Game, e: Enemy, twist: boolean, n = 7): void {
    const c = this.voidCentre(e)
    for (let j = 0; j < n; j++) {
      const a = lerp(0.3, Math.PI - 0.3, j / (n - 1)) + (twist ? 0.12 : 0)
      this.voidOrb(c.x + Math.cos(a) * 10, c.y + 10 + Math.sin(a) * 6, Math.cos(a) * 30, Math.sin(a) * 30)
    }
    this.sfx.voidShot()
  },

  // Stops whatever it was doing (its warnings and beam go away).
  voidInterrupt(this: Game): void {
    this.voidGaze = -1
    this.voidGazeHot = false
    this.vdLash = []
    this.vdPicks = []
    this.cannonWave = 9
  },

  /* Entering a new phase: it stops, shrieks, its eye flares and a shockwave
     rolls out, then it picks a fresh attack for the new phase. */
  tickVoidRage(this: Game, e: Enemy, dt: number): void {
    const before = this.vdRage
    const t = (this.vdRage += dt)
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.5)
    e.open = false
    if (before <= 0) {
      this.voidInterrupt()
      this.sfx.screech()
      this.sfx.vdDrone(1)
      this.bump(0.8)
      this.bossFlash = 0.15
    }
    if (before < 0.25 && t >= 0.25) {
      this.bump(0.5)
      // The black hole answers its roar: it flares and lurches, and soon
      // after it pulls (from the second phase on, see voidHoleOn).
      this.holeFlare = 1.4
      this.surgeNext = Math.min(this.surgeNext, 2.5)
      if (this.bossPhase(e) >= 3) this.slingNext = Math.min(this.slingNext, 2)
    }
    if (t < RAGE) return
    this.vdRage = -1
    this.bossActT = 0
  },

  /* Its last desperate move at low health: it roars, moves to the middle and
     the black hole pulls harder than ever while it hurls rocks and rings of
     orbs. Its eye opens up at the end; if it survives, it fights on. */
  tickVoidConsume(this: Game, e: Enemy, dt: number): void {
    const before = this.vdConsume
    const t = (this.vdConsume += dt)
    const crossed = (at: number) => before < at && t >= at
    // It drives the well's pull and haze through the "well" act's clock.
    this.bossAct = "well"
    this.bossActDur = CONSUME
    this.bossActT = Math.max(0, CONSUME - t)
    e.y = 74
    if (before <= 0) {
      this.voidInterrupt()
      this.holeFlare = 1.4
      // Room on screen for its rings and rocks together, for this move only.
      this.foeCap = CONSUME_SHOTS
      this.bossFromX = e.x
      this.sfx.screech()
      this.sfx.vdDrone(1.2)
      this.bump(0.9)
      this.bossFlash = 0.2
    }
    if (t < CONSUME_ROAR) {
      const d = t / CONSUME_ROAR
      e.x = lerp(this.bossFromX, W / 2, d * d * (3 - 2 * d))
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.5)
      if (crossed(0.25)) this.bump(0.5)
      return
    }
    e.x = W / 2
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.3)
    if (crossed(CONSUME_ROAR)) this.sfx.vdHum(CONSUME * 0.88 - CONSUME_ROAR)
    if (this.mode === "playing") {
      CONSUME_ROCKS.forEach((at) => {
        if (!crossed(at)) return
        const c = this.voidCentre(e)
        const ready = VOID_ROCKS.map((_, i) => i).filter((i) => this.voidRockAt(i, c.x, c.y)?.fade === 1)
        ready.sort((a, b) => Math.abs(this.voidRockAt(a, c.x, c.y)!.x - this.player.x) - Math.abs(this.voidRockAt(b, c.x, c.y)!.x - this.player.x))
        this.hurlVoidRock(e, ready[0] ?? Math.floor(Math.random() * VOID_ROCKS.length), { x: this.player.x, y: this.player.y })
      })
      CONSUME_RINGS.forEach((at, i) => {
        if (crossed(at)) this.voidRing(e, i % 2 === 1, 6)
      })
    }
    // Spent, its eye hangs open for a moment: the time to strike.
    e.open = t > CONSUME * 0.88
    if (t < CONSUME) return
    this.vdConsume = -1
    this.foeCap = 8
    this.bossActT = 0
    e.open = false
  },

  /* Tentacle slams (phase 3): the floor glows where each tentacle will
     strike, then they lash down from the eye one after the other, linger a
     moment and pull back. */
  runVoidLash(this: Game, e: Enemy, k: number): void {
    this.bossPose = k < 0.15 ? "move" : "attack"
    e.y = 74
    if (!e.shotB && k >= 0.15) {
      e.shotB = true
      const first = clamp(this.player.x, 14, W - 14)
      const side = first < W / 2 ? 1 : -1
      this.vdLash = [first, clamp(first + side * 38, 14, W - 14)]
      this.sfx.iceWarn()
    }
    LASHES.forEach((at, i) => {
      const x = this.vdLash[i]
      if (x == null || k < at) return
      if (this.cannonWave <= i) {
        this.cannonWave = i + 1
        this.sfx.vdLash()
        this.bump(0.35)
        this.burst(x, H - 20, "#c060ff", 6)
      }
      const strike = (k - at) * this.bossActDur
      if (strike < LASH_HOLD && this.player.alive && Math.abs(this.player.x - x) < 7 && !this.vdLashHit[i]) {
        this.vdLashHit[i] = true
        this.nickFrost()
      }
    })
    if (k > 0.9) e.open = true
  },

  // Every frame of the fight: the well's pull, the gaze following the player,
  // and motes drifting off its wounds.
  tickVoid(this: Game, e: Enemy, dt: number): void {
    const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 1
    if (this.bossAct === "well" && this.vdRage < 0 && k > 0.2 && k < 0.88 && this.player.alive && this.mode === "playing") {
      const dx = e.x - this.player.x
      const pull = PULL * (this.vdConsume >= 0 ? CONSUME_PULL : 1)
      if (Math.abs(dx) > 2) this.player.x += Math.sign(dx) * pull * dt
    }
    // Its last desperate move, once, when it is nearly dead.
    if (!this.vdConsumed && this.vdRage < 0 && e.hpMax > 0 && e.hp / e.hpMax <= CONSUME_AT && this.mode === "playing") {
      this.vdConsumed = true
      this.vdConsume = 0
    }
    if (this.bossAct === "beam" && this.voidGazeHot && this.bossPhase(e) >= 3) {
      const dx = this.player.x - this.vdGazeX
      this.vdGazeX = clamp(this.vdGazeX + clamp(dx, -1, 1) * Math.min(Math.abs(dx), GAZE_FOLLOW * dt), VOID_EDGE, W - VOID_EDGE)
    }
    const wear = this.voidWear(e)
    if (wear > 0.3 && !this.reduced && Math.random() < dt * 8 * wear) {
      const c = this.voidCentre(e)
      const a = Math.random() * Math.PI * 2
      this.mote(c.x - 4 + Math.cos(a) * 20, c.y - 12 + Math.sin(a) * 18, Math.random() < 0.5 ? "#c060ff" : "#ff4a8a")
    }
  },

  /* Its awakening, step by step (it can't be hurt or attack until it ends). */
  tickVoidWake(this: Game, e: Enemy, dt: number): void {
    const before = this.vdWake
    const t = (this.vdWake += dt)
    const crossed = (at: number) => before < at && t >= at
    this.bossPose = "idle"
    e.open = false
    this.bossX = e.x
    this.bossY = e.y
    if (crossed(0.02)) this.sfx.vdDrone(VOID_WAKE + 0.4)
    // The eyelid: shut, then slowly opening.
    const lid = clamp((t - LID_FROM) / (LID_TO - LID_FROM), 0, 1)
    this.vdLid = t < LID_TO ? 1 - lid * lid * (3 - 2 * lid) : -1
    // It looks one way, then the other, then fixes on the player.
    if (t < LOOK_L) this.vdLook = 0
    else if (t < LOOK_R) this.vdLook = -3
    else if (t < FIX) this.vdLook = 3
    else this.vdLook = null
    if (crossed(FIX)) {
      this.sfx.screech()
      this.bump(0.6)
      this.bossFlash = 0.15
    }
    if (t < VOID_WAKE) return
    // It stares at the player for a while before its first blink.
    this.vdStare = this.time + 3
    this.vdWake = -1
    this.vdLid = -1
    this.vdLook = null
  },

  // A shockwave from its eye as it fixes on the player.
  drawVoidWake(this: Game, ctx: CanvasRenderingContext2D, e: Enemy): void {
    if (this.vdWake < FIX) return
    const f = this.vdWake - FIX
    if (f > 0.4) return
    const c = this.voidCentre(e)
    const pupil = this.eyePupil(c.x, c.y)
    this.phoenixGlow(ctx, pupil.x, pupil.y, 6 + f * 40, 1 - f / 0.4, true)
    ctx.strokeStyle = `rgba(232, 168, 255, ${1 - f / 0.4})`
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.ellipse(pupil.x, pupil.y, 6 + f * 160, (6 + f * 160) * 0.6, 0, 0, Math.PI * 2)
    ctx.stroke()
  },

  /* Its death, step by step: spasms with bursts from its cracks, then it is
     dragged into the black hole, which collapses in a blinding flash. */
  tickVoidFall(this: Game): void {
    this.foeCap = 8
    this.vdConsume = -1
    this.vdRage = -1
    const fall = VOID_FALL - this.bossFall
    const cue = (step: number, at: number) => fall >= at && this.ruinStep < step
    if (cue(1, 0.02)) {
      this.ruinStep = 1
      this.sfx.screech()
    }
    ;[0.2, 0.42, 0.62].forEach((at, i) => {
      if (!cue(2 + i, at)) return
      this.ruinStep = 2 + i
      this.burst(this.bossX - 4 + (i - 1) * 12, this.bossY - 12 + (i % 2) * 8, i % 2 ? "#ff4a8a" : "#c060ff", 8)
      this.sfx.explode(false)
      this.bump(0.35)
    })
    if (fall < SPASM) this.bump(0.05)
    if (cue(6, SPASM)) {
      this.ruinStep = 6
      this.sfx.vdImplode(SWALLOWED - SPASM)
      this.bump(0.4)
    }
    if (fall > SPASM && fall < SWALLOWED) {
      this.bump(0.04 + 0.1 * ((fall - SPASM) / (SWALLOWED - SPASM)))
      if (!this.reduced && Math.random() < 0.5) {
        const a = Math.random() * Math.PI * 2
        this.mote(HOLE_X + Math.cos(a) * 30, HOLE_Y + Math.sin(a) * 14, Math.random() < 0.5 ? "#c060ff" : "#e8a8ff")
      }
    }
    if (cue(7, SWALLOWED)) {
      this.ruinStep = 7
      this.sfx.explode(true)
      this.bump(1)
      this.bossFlash = 0.5
      this.burst(HOLE_X, HOLE_Y, "#ffffff", 16)
      this.burst(HOLE_X, HOLE_Y, "#c060ff", 14)
    }
  },

  drawVoidDeath(this: Game, ctx: CanvasRenderingContext2D): void {
    const fall = VOID_FALL - this.bossFall
    const x = this.bossX
    const y = this.bossY
    const t = this.time
    if (fall < SPASM) {
      // Spasms: it shudders and its eye flutters shut and open.
      const jx = Math.round(Math.sin(t * 57) * (1 + fall * 2))
      this.vdLid = Math.floor(t * 14) % 3 === 0 ? 0.6 : 0
      this.drawVoid(ctx, x + jx, y, true, Math.floor(t * 12) % 4 === 0, false, false, 1)
      this.vdLid = -1
      return
    }
    if (fall < SWALLOWED) {
      // Dragged into the hole: spiralling, shrinking, pulled down into it.
      const u = (fall - SPASM) / (SWALLOWED - SPASM)
      const pull = u * u
      const px = lerp(x, HOLE_X, pull)
      const py = lerp(y, HOLE_Y, pull)
      const s = Math.max(0.04, 1 - pull)
      // Light and debris streaming into the hole.
      for (let i = 0; i < 30; i++) {
        const f = (t * 1.2 + i / 30) % 1
        const a = (i * 2.399) % (Math.PI * 2) + f * 4
        const r = (1 - f) * 90 + 4
        ctx.globalAlpha = 0.3 + 0.6 * f
        ctx.fillStyle = i % 3 ? "#c060ff" : "#ffffff"
        ctx.fillRect(Math.round(HOLE_X + Math.cos(a) * r), Math.round(HOLE_Y + Math.sin(a) * r * 0.45), 1, 1)
      }
      ctx.globalAlpha = 1
      ctx.save()
      ctx.translate(px, py)
      ctx.rotate(pull * 5)
      ctx.scale(s, s)
      ctx.translate(-x, -y)
      this.drawVoid(ctx, x, y, true, false, false, false, 1)
      ctx.restore()
      this.phoenixGlow(ctx, HOLE_X, HOLE_Y, 10 + u * 30, 0.3 + 0.5 * u, true)
      return
    }
    // The hole collapses in a blinding flash and a shockwave.
    const f = fall - SWALLOWED
    const k = clamp(f / 0.7, 0, 1)
    this.phoenixGlow(ctx, HOLE_X, HOLE_Y, 20 + k * 120, 1 - k, true)
    ctx.strokeStyle = `rgba(232, 168, 255, ${1 - k})`
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.ellipse(HOLE_X, HOLE_Y, 8 + k * 150, (8 + k * 150) * 0.5, 0, 0, Math.PI * 2)
    ctx.stroke()
    if (f < 0.12) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.7 * (1 - f / 0.12)})`
      ctx.fillRect(0, 16, W, H - 32)
    }
  },

  /* Warnings and effects drawn over the playfield: the well's pull swirling
     in, rocks about to be thrown glowing with their aim lines, and the
     tentacle strikes with their floor warnings. */
  drawVoidAttacks(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.stage !== 10 || this.wave !== "boss" || this.bossFall > 0) return
    const e = this.enemies.find((q) => this.isVoid(q) && q.alive)
    if (!e) return
    const t = this.time
    const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 1
    const c = this.voidCentre(e)
    // Its roar (a new phase, or its last move): the eye flares and a
    // shockwave rolls out, with the screen's edges flushing red.
    const roar = this.vdRage >= 0 ? this.vdRage : this.vdConsume >= 0 && this.vdConsume < CONSUME_ROAR ? this.vdConsume : -1
    if (roar >= 0) {
      const pupil = this.eyePupil(c.x, c.y)
      const flare = Math.sin(clamp(roar / 0.9, 0, 1) * Math.PI)
      this.phoenixGlow(ctx, pupil.x, pupil.y, 8 + flare * 16, 0.8 * flare, true)
      const f = roar - 0.2
      if (f > 0 && f < 0.6) {
        const r = 8 + f * 220
        ctx.strokeStyle = `rgba(255, 106, 200, ${1 - f / 0.6})`
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.ellipse(pupil.x, pupil.y, r, r * 0.6, 0, 0, Math.PI * 2)
        ctx.stroke()
        ctx.strokeStyle = `rgba(192, 96, 255, ${0.6 * (1 - f / 0.6)})`
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.ellipse(pupil.x, pupil.y, r * 0.7, r * 0.42, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.lineWidth = 1
    }
    // During its last move the screen's edges throb red.
    if (roar >= 0 || this.vdConsume >= 0) {
      const a = (roar >= 0 ? 0.35 : 0.18) * (0.6 + 0.4 * Math.sin(t * 9))
      const v = ctx.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, 130)
      v.addColorStop(0, "rgba(255, 40, 120, 0)")
      v.addColorStop(1, `rgba(255, 40, 120, ${a})`)
      ctx.fillStyle = v
      ctx.fillRect(0, 16, W, H - 32)
    }
    if (this.vdRage >= 0) return
    // "IT HUNGERS": big, outlined and shaking, on a dark band below the
    // black hole, so it reads over everything.
    if (this.vdConsume >= 0 && this.vdConsume < HUNGER_TEXT) {
      const f = this.vdConsume
      const fade = clamp((HUNGER_TEXT - f) / 0.35, 0, 1) * clamp(f / 0.08, 0, 1)
      const grow = f < 0.12 ? 3 : 2
      const y = 138
      const jx = f < 0.8 ? Math.round(Math.sin(t * 61) * 1) : 0
      ctx.globalAlpha = fade
      ctx.fillStyle = "rgba(10, 2, 14, 0.75)"
      ctx.fillRect(0, y - 4, W, 5 * grow + 8)
      ctx.fillStyle = "#ff4a8a"
      ctx.fillRect(0, y - 4, W, 1)
      ctx.fillRect(0, y + 5 * grow + 3, W, 1)
      const word = "IT HUNGERS"
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [1, 1]]) drawText(ctx, word, W / 2 + jx + ox!, y + oy!, "#1a0410", "center", grow)
      drawText(ctx, word, W / 2 + jx, y, Math.floor(t * 10) % 2 === 0 ? "#ff6aa8" : "#ffe0f0", "center", grow)
      ctx.globalAlpha = 1
    }
    // The gravity well: streaks spiralling in towards the eye.
    if (this.bossAct === "well" && k < 0.92) {
      const strength = clamp((k - 0.05) / 0.2, 0, 1) * clamp((0.92 - k) / 0.1, 0, 1)
      // A faint purple haze drawing in towards it.
      ctx.save()
      const haze = ctx.createRadialGradient(c.x, c.y, 10, c.x, c.y, 150)
      haze.addColorStop(0, `rgba(160, 64, 255, ${0.22 * strength})`)
      haze.addColorStop(1, "rgba(160, 64, 255, 0)")
      ctx.fillStyle = haze
      ctx.fillRect(0, 16, W, H - 32)
      ctx.restore()
      for (let i = 0; i < 40; i++) {
        const f = (t * 0.8 + i / 40) % 1
        const a = (i * 2.399) % (Math.PI * 2) + f * 2.6
        const r = (1 - f) * 130 + 10
        const x = c.x + Math.cos(a) * r
        const y = c.y + Math.sin(a) * r * 0.7
        if (y < 18 || y > H - 18) continue
        ctx.globalAlpha = strength * (0.4 + 0.6 * f)
        ctx.fillStyle = i % 4 === 0 ? "#ffffff" : i % 2 ? "#c060ff" : "#e8a8ff"
        // A short streak along its spiral path, inwards and round.
        for (let s = 0; s < 4; s++) {
          const back = (1 - f) + s * 0.012
          const ba = a - s * 0.06
          const br = back * 130 + 10
          ctx.fillRect(Math.round(c.x + Math.cos(ba) * br), Math.round(c.y + Math.sin(ba) * br * 0.7), 1, 1)
        }
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
      }
      ctx.globalAlpha = 1
      // The player's ship straining against the pull.
      if (this.player.alive && strength > 0.3) {
        const dir = Math.sign(c.x - this.player.x)
        ctx.fillStyle = "rgba(232, 168, 255, 0.6)"
        for (let i = 0; i < 3; i++) ctx.fillRect(Math.round(this.player.x - dir * (8 + i * 3)), Math.round(this.player.y - 2 + i * 2), 3, 1)
      }
    }
    // Rocks about to be thrown: glowing red, with an aim line.
    if (this.bossAct === "meteor" && k >= 0.22) {
      const launches = [0.56, 0.66, 0.76]
      this.vdPicks.forEach((rock, i) => {
        if (this.cannonWave > i || k >= (launches[i] ?? 1)) return
        const p = this.voidRockAt(rock, c.x, c.y)
        if (!p) return
        const blink = Math.floor(t * 12) % 2 === 0
        this.phoenixGlow(ctx, p.x + 2, p.y + 2, 6, 0.8)
        if (i === 0) {
          const aim = this.vdAims[0] ?? this.player
          const dx = aim.x - p.x
          const dy = aim.y - p.y
          const len = Math.hypot(dx, dy) || 1
          ctx.fillStyle = blink ? "#ff4040" : "#ff9a3a"
          for (let d = 8; d < len; d += 5) ctx.fillRect(Math.round(p.x + (dx / len) * d), Math.round(p.y + (dy / len) * d), 1, 2)
        }
      })
    }
    // Its gaze: the floor glows where the beam will land while its eye charges.
    if (this.bossAct === "beam" && k >= 0.08 && k < 0.5) {
      const floor = H - 18
      const pupil = this.eyePupil(c.x, c.y)
      const near = clamp((k - 0.08) / 0.42, 0, 1)
      const pulse = 0.5 + 0.5 * Math.sin(t * (10 + near * 20))
      const x = Math.round(pupil.x)
      const g = ctx.createLinearGradient(0, floor - 46, 0, floor)
      g.addColorStop(0, "rgba(192, 96, 255, 0)")
      g.addColorStop(1, `rgba(192, 96, 255, ${0.2 + 0.35 * pulse * near})`)
      ctx.fillStyle = g
      ctx.fillRect(x - 10, floor - 46, 21, 46)
      ctx.fillStyle = `rgba(232, 200, 255, ${0.45 + 0.5 * pulse})`
      ctx.fillRect(x - 10, floor - 1, 21, 1)
      // A faint dashed line down from its eye to where it will hit.
      ctx.fillStyle = `rgba(192, 96, 255, ${0.25 + 0.35 * near})`
      for (let y = Math.round(pupil.y) + 8 + Math.floor(t * 30) % 6; y < floor - 2; y += 6) ctx.fillRect(x, y, 1, 3)
    }
    // Tentacle slams.
    if (this.bossAct === "lash" && k >= 0.15) {
      const floor = H - 18
      LASHES.forEach((at, i) => {
        const x = this.vdLash[i]
        if (x == null) return
        if (k < at) {
          // The floor glows where it will strike, pulsing faster as it nears.
          const near = clamp((k - 0.15) / (at - 0.15), 0, 1)
          const pulse = 0.5 + 0.5 * Math.sin(t * (10 + near * 20))
          const g = ctx.createLinearGradient(0, floor - 40, 0, floor)
          g.addColorStop(0, "rgba(192, 96, 255, 0)")
          g.addColorStop(1, `rgba(255, 74, 138, ${0.25 + 0.4 * pulse * near})`)
          ctx.fillStyle = g
          ctx.fillRect(Math.round(x - 8), floor - 40, 16, 40)
          ctx.fillStyle = `rgba(255, 200, 230, ${0.5 + 0.5 * pulse})`
          ctx.fillRect(Math.round(x - 8), floor - 1, 16, 1)
          return
        }
        const strike = (k - at) * this.bossActDur
        if (strike > LASH_HOLD + 0.25) return
        // The tentacle: lashing out from the eye's underside to the floor.
        const reach = strike < 0.08 ? strike / 0.08 : strike < LASH_HOLD ? 1 : 1 - (strike - LASH_HOLD) / 0.25
        const sx = c.x + (x < c.x ? -16 : 16)
        const sy = c.y + 18
        const ex = lerp(sx, x, reach)
        const ey = lerp(sy, floor, reach)
        for (let s = 0; s <= 24; s++) {
          const u = s / 24
          const wob = Math.sin(u * Math.PI * 3 + t * 20) * 3 * (1 - u)
          const px = lerp(sx, ex, u) + wob
          const py = lerp(sy, ey, u)
          const thick = Math.round(lerp(4, 2, u))
          ctx.fillStyle = "#240818"
          ctx.fillRect(Math.round(px) - thick, Math.round(py), thick * 2 + 1, 3)
          ctx.fillStyle = s % 4 === 0 ? "#ff7ac4" : "#6a1048"
          ctx.fillRect(Math.round(px) - thick + 1, Math.round(py), thick * 2 - 1, 2)
        }
        if (reach >= 1 && strike < LASH_HOLD) {
          this.phoenixGlow(ctx, x, floor, 10, 0.6)
          ctx.fillStyle = "#ffd0f4"
          ctx.fillRect(Math.round(x) - 5, floor - 1, 11, 2)
        }
      })
    }
  },
}

export type VoidBossMethods = typeof voidBossMethods
