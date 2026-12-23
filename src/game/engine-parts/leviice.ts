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
    } else if (!levi || this.mode !== "playing") this.leviSqueeze = Math.max(0, this.leviSqueeze - dt * 0.8)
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
    ctx.globalAlpha = 1 - this.leviUnder * 0.6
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
