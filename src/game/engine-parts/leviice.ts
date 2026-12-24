import type { Game } from "@/game/engine"
import { paintAurora, paintEdgeFrost } from "@/game/frostworld"
import { type Bullet, type Enemy, H, W, clamp, easeInOut, lerp } from "./shared"

/* The Leviathan's fight in its frozen sea (stage 25), and the world's end.
   Moves that use the ice:
     submerge: it sinks under the floes (dim, dark, still hittable), and
       glides beneath them; cracks glow where it will come up, then it bursts
       up through the ice there, flinging shards of it down at the ship.
     tailslam: it rears and brings its tail down on the sea; the floes break
       and chunks of ice come tumbling down the screen. They can be shot
       (two hits) or dodged.
   Badly hurt (under 30%), the sea starts to freeze over round it: walls of
   ice grow in from both sides, squeezing the space the ship can fly in,
   until it's beaten.
   The end: it shatters; the core settles (a calm blue ring of light from
   the ship, CORE STABLE), the aurora blazes across the sky and the sea
   freezes over again, before POWER LOW / HEAT SOURCE NEEDED and the jump to
   the Magma Rift. */

// How wide the walls of ice grow at most (each side), and how fast.
const WALL_MAX = 26
const WALL_GROW = 1 / 7
const SQUEEZE_AT = 0.3
// Floe chunks: hits to break one.
const FLOE_HITS = 2

export const leviIceMethods = {
  // How far the walls of ice have closed in (pixels each side).
  leviWall(this: Game): number {
    return Math.round(this.leviSqueeze * WALL_MAX)
  },

  /* submerge: sink, glide under the ice to above the ship, then burst up
     through it. */
  runSubmerge(this: Game, e: Enemy, k: number): void {
    if (!e.shotB) {
      e.shotB = true
      this.leviEmergeX = clamp(this.player.x + (Math.random() - 0.5) * 30, 46, W - 46)
      this.sfx.leviGroan()
      for (let i = 0; i < 8; i++) this.mote(e.x + (Math.random() - 0.5) * 50, e.y + 20 + Math.random() * 20, i % 2 ? "#9ee7ff" : "#e4f6ff", 0.5)
    }
    if (k < 0.18) {
      this.bossPose = "move"
      this.leviUnder = easeInOut(k / 0.18)
      e.x = this.bossFromX
      e.y = lerp(this.bossFromY, Math.min(this.bossFromY + 8, 60), this.leviUnder)
      return
    }
    if (k < 0.56) {
      this.bossPose = "move"
      this.leviUnder = 1
      const d = easeInOut((k - 0.18) / 0.38)
      e.x = lerp(this.bossFromX, this.leviEmergeX, d)
      e.y = lerp(Math.min(this.bossFromY + 8, 60), 50, d)
      for (const at of [0.3, 0.42, 0.5]) {
        if (this.cannonWave < at * 10 && k >= at) {
          this.cannonWave = at * 10
          this.sfx.leviCrackle()
        }
      }
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.leviEmergeAt = this.time
      this.bossPose = "attack"
      this.bump(0.6)
      this.hitstop = Math.max(this.hitstop, 0.06)
      this.sfx.icefallCrash()
      this.sfx.leviRoar()
      const y = e.y + 20
      for (let i = 0; i < 4; i++) this.burst(e.x + (Math.random() - 0.5) * 50, y + (Math.random() - 0.5) * 20, i % 2 ? "#ffffff" : "#9ee7ff", 6)
      // The ice it broke through, thrown up in pieces.
      this.throwIce(e.x, y - 6, 18, 110)
      this.throwIce(this.leviBodyAt(e).x, y, 8, 80)
      // Shards of the broken ice, flung down in a fan.
      const tier = this.bossPhase(e)
      const n = tier >= 3 ? 7 : 5
      for (let i = 0; i < n; i++) {
        const a = Math.PI / 2 + (i - (n - 1) / 2) * 0.32
        this.armShard(e.x, y, Math.cos(a) * 52, Math.sin(a) * 52, a, i)
      }
    }
    this.leviUnder = Math.max(0, 1 - (this.time - this.leviEmergeAt) / 0.12)
    this.bossPose = k > 0.8 ? "idle" : "attack"
  },

  /* tailslam: rear up, slam the tail down on the sea, chunks of floe come
     tumbling down. */
  runTailSlam(this: Game, e: Enemy, k: number): void {
    e.x = this.bossFromX
    if (k < 0.3) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.4)
      e.y = lerp(this.bossFromY, Math.max(46, this.bossFromY - 6), easeInOut(k / 0.3))
      if (!e.shotB) {
        e.shotB = true
        this.sfx.iceCharge()
      }
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.leviSlamAt = this.time
      // The tail lies away from the head.
      this.leviSlamX = this.leviFlip(e) ? clamp(e.x - 60, 16, W - 16) : clamp(e.x + 60, 16, W - 16)
      this.bump(0.8)
      this.hitstop = Math.max(this.hitstop, 0.08)
      this.sfx.icefallCrash()
      this.sfx.explode(true)
      for (let i = 0; i < 5; i++) this.burst(this.leviSlamX + (Math.random() - 0.5) * 30, 70 + Math.random() * 20, i % 2 ? "#ffffff" : "#9ee7ff", 5)
      const tier = this.bossPhase(e)
      const lanes = this.glacierLanes().filter((x) => Math.abs(x - this.player.x) > 16)
      const count = Math.min(lanes.length, tier >= 2 ? 4 : 3)
      for (let i = 0; i < count; i++) {
        const pick = lanes.splice(Math.floor(Math.random() * lanes.length), 1)[0] ?? 80
        this.armFloe(pick, i)
      }
    }
    e.y = lerp(e.y, this.bossFromY, 0.1)
    this.bossPose = k > 0.7 ? "idle" : "attack"
  },

  // A chunk of broken floe, tumbling down (a glacier piece that can be shot).
  armFloe(this: Game, x: number, i: number): void {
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
    // (hunt < 0 marks it as a floe chunk; its size counts the hits left.)
    b.hunt = -FLOE_HITS
    b.arc = i * 1.7
    b.wide = i % 5
    b.x = x
    b.y = 40 - i * 14
    b.vx = (Math.random() - 0.5) * 10
    b.vy = 62 + i * 4
  },

  // A shot hitting a floe chunk: two hits break it.
  shootFloe(this: Game, shot: Bullet): boolean {
    for (const b of this.bullets) {
      if (!b.alive || b.friendly || b.style !== "glacier" || b.hunt >= 0) continue
      if (Math.abs(shot.x - b.x) > 6 || Math.abs(shot.y - b.y) > 8) continue
      b.hunt += 1
      this.burst(shot.x, shot.y, "#d8f4ff", 3)
      if (b.hunt >= 0) {
        b.alive = false
        this.glacierImpact(b.x, b.y)
        this.addScore(30)
        this.popup(b.x, b.y - 8, "30", "#9ee7ff")
      }
      if (shot.pierce) return false
      shot.alive = false
      return true
    }
    return false
  },

  // Every frame of its fight: coming back up after other moves, and the sea
  // freezing over round it when it's badly hurt.
  tickLeviIce(this: Game, dt: number): void {
    const levi = this.stage === 25 && this.wave === "boss" ? this.enemies.find((e) => e.alive && e.kind === "mega" && e.pattern === 4) : undefined
    if (this.bossAct !== "submerge" || !levi) this.leviUnder = Math.max(0, this.leviUnder - dt * 4)
    const hurt = levi && levi.hp > 0 && levi.hp <= levi.hpMax * SQUEEZE_AT && this.leviArrive < 0 && this.mode === "playing"
    if (hurt) {
      const before = this.leviSqueeze
      this.leviSqueeze = Math.min(1, this.leviSqueeze + dt * WALL_GROW)
      if (before === 0) {
        this.sfx.icePhase()
        this.popup(W / 2, 96, "THE SEA IS FREEZING", "#9ee7ff")
      }
      if (Math.floor(before * 12) !== Math.floor(this.leviSqueeze * 12)) this.sfx.leviCrackle()
    } else if (!levi) this.leviSqueeze = Math.max(0, this.leviSqueeze - dt * 0.8)
    // (While the ship is down, respawning or continuing, the walls hold
    // where they were; they only melt away once it's beaten.)
  },

  /* Drawn under the enemies: the cracks glowing where it will come up, the
     ice breaking where its tail came down, and the walls of ice. */
  drawLeviIce(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.stage !== 25 || this.envId !== "frost") return
    const levi = this.enemies.find((e) => e.alive && e.kind === "mega" && e.pattern === 4)
    if (levi && this.bossAct === "submerge" && this.leviUnder > 0.5) {
      // Cracks glowing in the ice where it will burst up, wider as it nears.
      const k = this.bossActDur > 0 ? 1 - this.bossActT / this.bossActDur : 0
      const g = clamp((k - 0.2) / 0.36, 0, 1)
      const x = this.leviEmergeX
      const y = 70
      const blink = Math.floor(this.time * 10) % 2 === 0
      ctx.globalAlpha = 0.4 + g * 0.6
      for (let c = 0; c < 6; c++) {
        let px = x
        let py = y
        let a = (c / 6) * Math.PI * 2 + 0.4
        const len = 4 + g * 22
        for (let i = 0; i < len; i++) {
          a += Math.sin(c * 3 + i * 0.8) * 0.3
          px += Math.cos(a)
          py += Math.sin(a) * 0.65
          ctx.fillStyle = i < 3 || blink ? "#ffffff" : "#7ee8ff"
          ctx.fillRect(Math.round(px), Math.round(py), 1, 1)
        }
      }
      const r = 3 + g * 8
      const glow = ctx.createRadialGradient(x, y, 1, x, y, r * 2)
      glow.addColorStop(0, `rgba(158, 231, 255, ${0.5 + g * 0.3})`)
      glow.addColorStop(1, "rgba(158, 231, 255, 0)")
      ctx.fillStyle = glow
      ctx.fillRect(x - r * 2, y - r * 2, r * 4, r * 4)
      ctx.globalAlpha = 1
    }
    // Where the tail came down: broken ice, a ring spreading out.
    const s = this.time - this.leviSlamAt
    if (s >= 0 && s < 0.7) {
      const x = this.leviSlamX
      const y = 78
      ctx.strokeStyle = `rgba(216, 244, 255, ${1 - s / 0.7})`
      ctx.beginPath()
      ctx.ellipse(x, y, 6 + s * 90, (6 + s * 90) * 0.5, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = `rgba(1, 4, 12, ${0.7 * (1 - s / 0.7)})`
      ctx.beginPath()
      ctx.ellipse(x, y, 14, 7, 0, 0, Math.PI * 2)
      ctx.fill()
    }
    const wall = this.leviWall()
    if (wall > 0) {
      // The walls of ice: jagged inner edges, frost, a bright rim.
      for (const side of [-1, 1]) {
        for (let y = 16; y < H - 16; y++) {
          const jag = Math.round(Math.abs(Math.sin(y * 0.37 + side)) * 4 + Math.sin(y * 0.11 + this.time * 0.5) * 2)
          const w = Math.max(0, wall + jag - 3)
          if (w <= 0) continue
          const x0 = side < 0 ? 0 : W - w
          ctx.fillStyle = "rgba(120, 180, 230, 0.78)"
          ctx.fillRect(x0, y, w, 1)
          ctx.fillStyle = "rgba(220, 244, 255, 0.5)"
          ctx.fillRect(side < 0 ? x0 + Math.round(w * 0.4) : x0 + Math.round(w * 0.3), y, 2, 1)
          ctx.fillStyle = "#e8f8ff"
          ctx.fillRect(side < 0 ? w - 1 : x0, y, 1, 1)
        }
      }
      paintEdgeFrost(ctx, this.leviSqueeze, 0.8)
    }
  },

  /* The Leviathan under the ice: drawn as normal into its own layer, then
     laid down dim and darkened, so it reads as deep below the floes. */
  drawLeviSubmerged(this: Game, ctx: CanvasRenderingContext2D, e: Enemy, flags: { hurt: boolean; open: boolean; jaw: boolean; cracks: boolean; shatter: number }): boolean {
    if (this.leviUnder <= 0.02) return false
    if (!this.leviLayer) {
      this.leviLayer = document.createElement("canvas")
      this.leviLayer.width = W
      this.leviLayer.height = H
    }
    const g = this.leviLayer.getContext("2d")
    if (!g) return false
    g.clearRect(0, 0, W, H)
    g.imageSmoothingEnabled = false
    this.drawLeviathan(g, e.x, e.y, flags)
    g.globalCompositeOperation = "source-atop"
    g.fillStyle = `rgba(4, 16, 40, ${0.7 * this.leviUnder})`
    g.fillRect(0, 0, W, H)
    g.globalCompositeOperation = "source-over"
    // (Only its shadow really shows under the ice: drawLeviSea.)
    ctx.globalAlpha = 1 - this.leviUnder * 0.88
    ctx.drawImage(this.leviLayer, 0, 0)
    ctx.globalAlpha = 1
    return true
  },

  // World 5's end, in place of the fireworks (not with reduced motion).
  frostEnding(this: Game): boolean {
    return this.stage === 25 && this.envId === "frost" && !this.reduced && this.mode === "finale"
  },

  tickFrostEnd(this: Game, dt: number): void {
    const was = this.finaleT
    this.finaleT += dt
    const t = this.finaleT
    const past = (at: number) => was < at && t >= at
    if (past(1.4)) {
      this.sfx.auroraChime()
      this.sfx.powerup()
    }
    if (past(2.0)) this.sfx.auroraChime()
    if (past(2.8)) this.sfx.auroraChime()
    if (past(3.2)) this.sfx.warning()
    // The sea freezing over: frost spreading as it goes.
    if (t > 1.6 && Math.random() < dt * 20) this.mote(Math.random() * W, 20 + Math.random() * 150, "#e4f6ff", 0.6)
    if (t >= 5.2) this.startHyperdriveAfterBossDefeat()
  },

  // The core settling, the aurora blazing, the sea freezing over.
  drawFrostEnd(this: Game, ctx: CanvasRenderingContext2D): void {
    if (!this.frostEnding()) return
    const t = this.finaleT
    // Aurora, brighter and brighter.
    const a = clamp((t - 1.2) / 1.6, 0, 1)
    if (a > 0) {
      for (let i = 0; i < 2; i++) paintAurora(ctx, this.time * 1.4 + i * 3, a)
    }
    // Frost spreading in from the edges until the sea is white with it.
    const f = clamp((t - 1.6) / 3, 0, 1)
    if (f > 0) {
      paintEdgeFrost(ctx, f)
      ctx.fillStyle = `rgba(220, 240, 255, ${f * 0.22})`
      ctx.fillRect(0, 16, W, H - 32)
    }
    // The core settling: a calm blue ring from the ship.
    const r = t - 1.4
    if (r >= 0 && r < 1.2 && this.player.alive) {
      for (let k = 0; k < 2; k++) {
        const p = r - k * 0.25
        if (p < 0) continue
        const rad = 6 + p * 90
        ctx.strokeStyle = `rgba(126, 224, 255, ${Math.max(0, 1 - p / 1.2) * 0.8})`
        ctx.beginPath()
        ctx.ellipse(this.player.x, this.player.y, rad, rad * 0.7, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
  },
}

export type LeviIceMethods = typeof leviIceMethods

/* Its sea, alive round it (stage 25's fight):
   In the water: the ice is broken open round its body (dark water, a
   broken white rim, bits of ice bobbing), ripples spread from it, splashes
   fly when it moves fast, and where it's been the water stays open a while,
   freezing over again. Under the ice (submerge) the water closes over it
   and only its dark shadow shows, gliding; it bursts up throwing pieces of
   ice. At each new phase, with a roar, the whole sea cracks apart: long
   cracks race across it and open into channels of black water, pieces of ice
   flying. */
export type IceChunk = { x: number; y: number; vx: number; vy: number; a: number; spin: number; size: number; t: number; seed: number }
export type SeaCrack = { pts: [number, number][] }
const CHUNK_LIFE = 1.8
const TRAIL_LIFE = 3
const CRACK_LIFE = 4.5
// How fast the frozen sea streams by (as in frostworld.ts).
const SEA_SPEED = 5


// The hole in the ice round the Leviathan, made once: its size, how its
// edge wanders, and the bits of ice floating in it.
const HOLE_W = 184
const HOLE_H = 76
const HOLE_RX = 86
const HOLE_RY = 31
// How far out the edge is at an angle (1 is the plain oval).
function holeEdge(a: number): number {
  return 1 + 0.1 * Math.sin(a * 3 + 0.7) + 0.06 * Math.sin(a * 7 + 2.1) + 0.04 * Math.sin(a * 13 + 0.3)
}
// Bits of ice in it: x, y (in the hole), size, and a phase for bobbing.
const BITS: [number, number, number, number][] = [
  [30, 40, 3, 0], [48, 50, 4, 1.3], [64, 58, 3, 2.2], [82, 62, 4, 3.1], [100, 56, 3, 4],
  [118, 60, 5, 5.2], [134, 52, 3, 0.8], [150, 44, 4, 1.9], [160, 34, 3, 2.7], [40, 30, 2, 3.6],
  [92, 46, 2, 4.4], [126, 40, 2, 1.1],
]
const holeCache: { big?: HTMLCanvasElement | null; small?: HTMLCanvasElement | null } = {}
function holeArt(small: boolean): HTMLCanvasElement | null {
  const key = small ? "small" : "big"
  if (holeCache[key] !== undefined) return holeCache[key] ?? null
  const c = document.createElement("canvas")
  c.width = HOLE_W
  c.height = HOLE_H
  const g = c.getContext("2d")
  if (!g) return (holeCache[key] = null)
  const img = g.createImageData(HOLE_W, HOLE_H)
  const put = (x: number, y: number, rgb: [number, number, number], a = 255) => {
    if (x < 0 || y < 0 || x >= HOLE_W || y >= HOLE_H) return
    const o = (y * HOLE_W + x) * 4
    img.data[o] = rgb[0]
    img.data[o + 1] = rgb[1]
    img.data[o + 2] = rgb[2]
    img.data[o + 3] = a
  }
  const cx = HOLE_W / 2
  const cy = HOLE_H / 2
  const dither = (x: number, y: number) => ((x * 7 + y * 13) % 4) / 4
  for (let y = 0; y < HOLE_H; y++) {
    for (let x = 0; x < HOLE_W; x++) {
      const dx = (x - cx) / HOLE_RX
      const dy = (y - cy) / HOLE_RY
      const a = Math.atan2(dy, dx)
      const d = Math.hypot(dx, dy) / holeEdge(a)
      if (d > 1.12) continue
      if (d > 1) {
        // The broken shelf round it: lit white on its upper side, blue in
        // shadow below, ragged.
        const ragged = Math.sin(a * 23 + 1) * 0.5 + Math.sin(a * 41) * 0.5
        if (d > 1.04 + ragged * 0.05) continue
        const top = Math.sin(a) < 0.1
        put(x, y, top ? (dither(x, y) > 0.5 ? [255, 255, 255] : [214, 240, 255]) : [110, 160, 210])
        continue
      }
      // The water: dark, deepest in the middle, a lighter band just inside
      // the edge where the ice's underside shows through.
      let c: [number, number, number] = [6, 18, 38]
      if (d > 0.9) c = [26, 58, 98]
      else if (d > 0.8 && dither(x, y) > 0.5) c = [14, 34, 64]
      else if (d < 0.45) c = [2, 8, 20]
      put(x, y, c, small ? 230 : 215)
    }
  }
  g.putImageData(img, 0, 0)
  holeCache[key] = c
  return c
}

export const leviSeaMethods = {
  // Where its body lies in the water (its head is at e.x, its body trails
  // behind, away from the way it faces).
  leviBodyAt(this: Game, e: Enemy): { x: number; y: number } {
    return { x: e.x + (this.leviFlipped ? 52 : -52), y: e.y + 12 }
  },

  // Pieces of ice thrown out from a point.
  throwIce(this: Game, x: number, y: number, n: number, speed: number): void {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 1.6
      const s = speed * (0.5 + Math.random() * 0.7)
      this.iceChunks.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, a: Math.random() * 6, spin: (Math.random() - 0.5) * 12, size: 2 + Math.floor(Math.random() * 4), t: 0, seed: Math.random() * 99 })
    }
    if (this.iceChunks.length > 80) this.iceChunks.splice(0, this.iceChunks.length - 80)
  },

  tickLeviSea(this: Game, dt: number): void {
    for (const c of this.iceChunks) {
      c.t += dt
      c.vy += 160 * dt
      c.x += c.vx * dt
      c.y += c.vy * dt
      c.a += c.spin * dt
    }
    this.iceChunks = this.iceChunks.filter((c) => c.t < CHUNK_LIFE && c.y < H + 10)
    for (const w of this.leviTrail) w.y += SEA_SPEED * dt
    this.leviTrail = this.leviTrail.filter((w) => this.time - w.t < TRAIL_LIFE)
    for (const c of this.seaCracks) for (const p of c.pts) p[1] += SEA_SPEED * dt
    if (this.time - this.seaCrackAt > CRACK_LIFE) this.seaCracks = []
    const e = this.stage === 25 && this.wave === "boss" && this.leviArrive < 0 ? this.enemies.find((q) => q.alive && q.kind === "mega" && q.pattern === 4) : undefined
    if (!e) {
      this.leviTier = 0
      return
    }
    // A new phase: the sea cracks apart.
    const tier = this.bossPhase(e)
    if (this.leviTier > 0 && tier > this.leviTier) this.crackSea()
    this.leviTier = tier
    // Moving through the water: open water left behind, splashes.
    const body = this.leviBodyAt(e)
    const moved = Math.hypot(e.x - this.leviLastX, e.y - this.leviLastY)
    const speed = moved / Math.max(dt, 1e-3)
    this.leviLastX = e.x
    this.leviLastY = e.y
    if (this.leviUnder < 0.5) {
      this.leviTrailNext -= dt
      if (this.leviTrailNext <= 0 && moved > 0.2) {
        this.leviTrailNext = 0.18
        this.leviTrail.push({ x: body.x, y: body.y, t: this.time })
        if (this.leviTrail.length > 24) this.leviTrail.shift()
      }
      if (speed > 30 && !this.reduced && Math.random() < dt * 30) {
        const hx = e.x + (Math.random() - 0.5) * 20
        this.mote(hx, e.y + 16 + Math.random() * 6, Math.random() < 0.5 ? "#e4f6ff" : "#9ee7ff", 0.35)
      }
    }
  },

  // The whole sea cracking apart (a new phase).
  crackSea(this: Game): void {
    this.seaCrackAt = this.time
    this.seaCracks = []
    this.sfx.leviRoar()
    this.sfx.icefallCrash()
    this.sfx.leviCrackle()
    this.bump(0.9)
    this.hitstop = Math.max(this.hitstop, 0.12)
    for (let c = 0; c < 3; c++) {
      const pts: [number, number][] = []
      const fromLeft = c % 2 === 0
      let x = fromLeft ? -4 : W + 4
      let y = 36 + c * 42 + Math.random() * 16
      let a = (fromLeft ? 0 : Math.PI) + (Math.random() - 0.5) * 0.5
      while (x >= -6 && x <= W + 6 && pts.length < 260) {
        pts.push([x, y])
        a += (Math.random() - 0.5) * 0.5
        a = fromLeft ? clamp(a, -0.7, 0.7) : Math.PI + clamp(a - Math.PI, -0.7, 0.7)
        x += Math.cos(a) * 1.5
        y += Math.sin(a) * 1.5
      }
      this.seaCracks.push({ pts })
      for (let i = 0; i < 4; i++) {
        const p = pts[Math.floor((i + 0.5) * (pts.length / 4))]
        if (p) this.throwIce(p[0], p[1], 3, 70)
      }
    }
  },

  /* Under the Leviathan: open water round it, the trail it leaves, ripples,
     its shadow under the ice when it dives, and the sea's cracks. */
  drawLeviSea(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.stage !== 25 || this.envId !== "frost" || this.reduced) return
    // The sea's cracks: racing across, then opening into black channels.
    const ca = this.time - this.seaCrackAt
    if (this.seaCracks.length && ca < CRACK_LIFE) {
      const grow = clamp(ca / 0.45, 0, 1)
      const open = clamp((ca - 0.3) / 0.6, 0, 1)
      const fade = ca > CRACK_LIFE - 1.2 ? (CRACK_LIFE - ca) / 1.2 : 1
      ctx.globalAlpha = fade
      const trace = (pts: [number, number][], n: number, dy: number) => {
        ctx.beginPath()
        for (let i = 0; i < n; i++) {
          const p = pts[i]
          if (!p) continue
          if (i === 0) ctx.moveTo(p[0], p[1] + dy)
          else ctx.lineTo(p[0], p[1] + dy)
        }
        ctx.stroke()
      }
      for (const c of this.seaCracks) {
        const n = Math.floor(c.pts.length * grow)
        if (n < 2) continue
        const w = open * 3
        if (w > 0.5) {
          // Opened into a channel: black water, a bright broken edge above,
          // a blue one below.
          ctx.lineWidth = w + 2
          ctx.strokeStyle = "#d8f4ff"
          trace(c.pts, n, -1)
          ctx.strokeStyle = "#5a8ab8"
          trace(c.pts, n, 1)
          ctx.lineWidth = w
          ctx.strokeStyle = "#01040c"
          trace(c.pts, n, 0)
        }
        // The crack itself, racing ahead, bright at its tip.
        ctx.lineWidth = 1
        ctx.strokeStyle = open > 0.3 ? "rgba(1, 4, 12, 0)" : "#c8ecff"
        trace(c.pts, n, 0)
        const tip = c.pts[n - 1]
        if (tip && grow < 1) {
          ctx.fillStyle = "#ffffff"
          ctx.fillRect(Math.round(tip[0]) - 1, Math.round(tip[1]) - 1, 3, 3)
        }
      }
      ctx.lineWidth = 1
      ctx.globalAlpha = 1
    }
    const e = this.wave === "boss" && this.leviArrive < 0 ? this.enemies.find((q) => q.alive && q.kind === "mega" && q.pattern === 4) : undefined
    if (!e) return
    const body = this.leviBodyAt(e)
    // Where it's been: small pools of open water freezing over again.
    const pool = holeArt(true)
    for (const w of this.leviTrail) {
      const age = (this.time - w.t) / TRAIL_LIFE
      const k = 1 - age
      if (k < 0.2 || !pool) continue
      ctx.globalAlpha = 0.75 * k
      const pw = Math.round(pool.width * (0.45 + k * 0.3))
      const ph = Math.round(pool.height * (0.45 + k * 0.3))
      ctx.drawImage(pool, Math.round(w.x - pw / 2), Math.round(w.y - ph / 2), pw, ph)
    }
    ctx.globalAlpha = 1
    const open = 1 - this.leviUnder
    const hole = holeArt(false)
    if (open > 0.05 && hole) {
      // The hole in the ice round its body (ragged, a broken shelf of ice
      // round it, deeper and darker in the middle), mirrored with it.
      // (Set a little low, so the water shows under its body.)
      const hx = Math.round(body.x - HOLE_W / 2)
      const hy = Math.round(body.y + 10 - HOLE_H / 2)
      ctx.save()
      ctx.globalAlpha = open
      ctx.imageSmoothingEnabled = false
      if (this.leviFlipped) {
        ctx.translate(hx + HOLE_W, hy)
        ctx.scale(-1, 1)
      } else ctx.translate(hx, hy)
      ctx.drawImage(hole, 0, 0)
      // Ripples: rings in the water the shape of the hole, spreading out
      // from its body and dying away before they reach the ice.
      for (let k = 0; k < 3; k++) {
        const p = (this.time * 0.45 + k / 3) % 1
        const sc = 0.25 + p * 0.62
        ctx.fillStyle = `rgba(122, 186, 236, ${(1 - p) * 0.55})`
        for (let i = 0; i < 90; i++) {
          if ((i + k) % 3 === 0) continue
          const ang = (i / 90) * Math.PI * 2
          const r = holeEdge(ang) * sc
          ctx.fillRect(Math.round(HOLE_W / 2 + Math.cos(ang) * r * HOLE_RX), Math.round(HOLE_H / 2 + Math.sin(ang) * r * HOLE_RY), 1, 1)
        }
      }
      // Bits of broken ice floating in it, bobbing, each with a lit top, a
      // shaded underside and a thin ring of water round it.
      for (const [bx, by, sz, ph] of BITS) {
        const bob = Math.round(Math.sin(this.time * 1.8 + ph) * 0.8)
        const drift = Math.sin(this.time * 0.4 + ph) * 2
        const x = Math.round(bx + drift)
        const y = Math.round(by + bob)
        ctx.fillStyle = "rgba(122, 186, 236, 0.35)"
        ctx.fillRect(x - 1, y + sz, sz + 2, 1)
        ctx.fillStyle = "#2e5a8a"
        ctx.fillRect(x, y + 1, sz, Math.max(1, sz - 1))
        ctx.fillStyle = "#7ab4e0"
        ctx.fillRect(x, y + 1, sz - 1, 1)
        ctx.fillStyle = "#d4f0ff"
        ctx.fillRect(x, y, sz, 1)
        ctx.fillStyle = "#ffffff"
        ctx.fillRect(x, y, 1, 1)
      }
      ctx.restore()
    }
    if (this.leviUnder > 0.05) {
      // Under the ice: its long dark shadow gliding, the head leading.
      const dir = this.leviFlipped ? 1 : -1
      for (let i = 0; i < 24; i++) {
        const x = e.x + dir * i * 6
        const y = e.y + 8 + Math.sin(this.time * 2 - i * 0.4) * 4
        const r = i < 3 ? 10 + i * 2 : 15 - i * 0.5
        if (r <= 1) continue
        ctx.globalAlpha = 0.5 * this.leviUnder
        ctx.fillStyle = "#01040a"
        ctx.beginPath()
        ctx.ellipse(x, y, r, r * 0.7, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      // Its eyes, faint through the ice.
      ctx.globalAlpha = this.leviUnder * (0.5 + 0.5 * Math.sin(this.time * 6))
      ctx.fillStyle = "#7ee8ff"
      ctx.fillRect(Math.round(e.x - dir * 4), Math.round(e.y + 4), 2, 1)
      ctx.globalAlpha = 1
    }
  },

  // In front of it: pieces of ice flying.
  drawIceChunks(this: Game, ctx: CanvasRenderingContext2D): void {
    for (const c of this.iceChunks) {
      ctx.globalAlpha = clamp((CHUNK_LIFE - c.t) / 0.5, 0, 1)
      ctx.save()
      ctx.translate(Math.round(c.x), Math.round(c.y))
      ctx.rotate(c.a)
      const s = c.size
      ctx.fillStyle = "#1e4a80"
      ctx.fillRect(-s, -s + 1, s * 2, s * 2 - 1)
      ctx.fillStyle = "#78b4e0"
      ctx.fillRect(-s, -s, s * 2 - 1, s)
      ctx.fillStyle = "#d4f0ff"
      ctx.fillRect(-s, -s, s, 1)
      ctx.restore()
    }
    ctx.globalAlpha = 1
  },
}

export type LeviSeaMethods = typeof leviSeaMethods
