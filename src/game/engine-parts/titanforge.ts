import type { Game } from "@/game/engine"
import { type Enemy, H, W, clamp } from "./shared"
import { TITAN_CORE, TITAN_TOP } from "./titan"

/* The Molten Titan's fight in its forge (stage 30). Moves that use it:
     pillars: it raises its fists and the forge's floor splits: pillars of
       fire burst up across the ship's row in two waves, every other lane,
       then the lanes between (glowing cracks and a red dotted line warn of
       each first), so the ship must slip into a gap and then across.
     drain: it opens its chest and pulls the heat back out of the ship: a
       stream of fire flows from the ship into its core, the core's charge
       falling and the Titan healing. Hitting its open core (hits count
       double) breaks the stream: it reels, and the charge flows back.
   At each new phase (and when it rages), the forge erupts round it: lava
   spouts burst up from the sea all over, a roar, the ground shaking. */

const LANES = 9
const LANE_W = 17
const WAVE_GAP = 1.35
const DRAIN_ON = 0.2
const DRAIN_OFF = 0.85
const DRAIN_HEAL = 0.03
const DRAIN_BREAK = 0.04
const DRAIN_PULL = 0.16

export type LavaDrop = { x: number; y: number; vx: number; vy: number; t: number }

export const titanForgeMethods = {
  // pillars: two waves of fire pillars across the ship's row.
  runTitanPillars(this: Game, e: Enemy, k: number): void {
    this.bossPose = k < 0.75 ? "attack" : "idle"
    e.open = false
    if (!e.shotA && k > 0.08) {
      e.shotA = true
      this.sfx.titanRoar()
      this.bump(0.5)
      const y = this.player.y + 10
      for (let i = 0; i < LANES; i++) {
        const x = 12 + i * LANE_W
        // Even lanes first, then the odd ones.
        this.geysers.push({ x, y, t: i % 2 === 0 ? 0 : -WAVE_GAP, tall: 70 })
      }
      this.sfx.geyserRumble()
    }
  },

  // drain: pulling the heat back out of the ship into its open core.
  runTitanDrain(this: Game, e: Enemy, k: number): void {
    if (k < DRAIN_ON) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.4)
      e.open = true
      this.forgeDrain = 0
      return
    }
    if (!e.shotB) {
      e.shotB = true
      this.forgeDrainHp = e.hp
      this.forgeDrainTop = e.hp
      this.forgeDrainFrom = this.coreCharge
      this.forgeDrain = 1
      this.sfx.magmaCharge()
    }
    e.open = this.forgeDrain === 1 && k < DRAIN_OFF
    if (this.forgeDrain === 1 && k < DRAIN_OFF) {
      // Broken by enough harm while it pulls.
      if (this.forgeDrainTop - e.hp >= e.hpMax * DRAIN_BREAK) {
        this.forgeDrain = 0
        this.forgeDrainBroke = this.time
        e.open = false
        this.titanRoar = 0.6
        this.bump(0.5)
        this.sfx.magmaBlast()
        this.burst(e.x, TITAN_TOP + TITAN_CORE.y, "#ffd060", 14)
        if (this.coreCharge >= 0) this.coreCharge = Math.max(this.coreCharge, this.forgeDrainFrom)
        return
      }
      const tier = this.bossPhase(e)
      const before = e.hp
      e.hp = Math.min(e.hpMax, this.forgeDrainHp + e.hpMax * 0.06, e.hp + (e.hpMax * DRAIN_HEAL) / 60)
      if (this.bossPhase(e) < tier) e.hp = before
      this.forgeDrainTop = Math.max(this.forgeDrainTop, e.hp)
      if (this.coreCharge >= 0) this.coreCharge = Math.max(this.forgeDrainFrom - DRAIN_PULL, this.coreCharge - 0.12 / 60)
      return
    }
    this.forgeDrain = 0
    this.bossPose = "idle"
  },

  // A new phase, or its rage: the forge erupts all round it.
  eruptForge(this: Game): void {
    this.forgeEruptAt = this.time
    this.sfx.titanRoar()
    this.sfx.magmaBlast()
    this.bump(0.9)
    this.hitstop = Math.max(this.hitstop, 0.12)
    for (let i = 0; i < 46; i++) {
      const left = i % 2 === 0
      const x = left ? 6 + Math.random() * 40 : W - 6 - Math.random() * 40
      const y = 30 + Math.random() * 140
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 1.4
      const s = 60 + Math.random() * 90
      this.lavaDrops.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0 })
    }
  },

  tickTitanForge(this: Game, dt: number): void {
    for (const d of this.lavaDrops) {
      d.t += dt
      d.vy += 170 * dt
      d.x += d.vx * dt
      d.y += d.vy * dt
    }
    this.lavaDrops = this.lavaDrops.filter((d) => d.t < 1.4 && d.y < H + 4)
    const e = this.stage === 30 && this.wave === "boss" && this.eruptPlayed ? this.enemies.find((q) => q.alive && q.kind === "mega" && q.pattern === 7) : undefined
    if (!e || this.reduced) {
      this.forgeTier = 0
      this.forgeRaged = false
      if (!e) this.forgeDrain = 0
      return
    }
    const tier = this.bossPhase(e)
    if ((this.forgeTier > 0 && tier > this.forgeTier) || (this.titanRage && !this.forgeRaged && this.forgeTier > 0)) this.eruptForge()
    this.forgeTier = tier
    this.forgeRaged = this.titanRage
  },

  // The stream of fire from the ship into its core, and the eruptions' lava.
  drawTitanForge(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.envId !== "magma") return
    // Its pillars of fire, in front of it.
    if (this.stage === 30 && this.wave === "boss") this.drawGeysers(ctx)
    const e = this.stage === 30 && this.wave === "boss" ? this.enemies.find((q) => q.alive && q.kind === "mega" && q.pattern === 7) : undefined
    if (e && this.forgeDrain === 1 && this.player.alive) {
      const x0 = this.player.x
      const y0 = this.player.y - 6
      const x1 = e.x
      const y1 = TITAN_TOP + TITAN_CORE.y
      // A thick rope of white-hot fire, dark-edged so it shows on the lava,
      // knots of heat racing up it.
      const steps = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0)))
      for (let i = 0; i <= steps; i++) {
        const p = i / steps
        const wob = Math.sin(p * 10 - this.time * 14) * 2.5 * Math.sin(p * Math.PI)
        const x = Math.round(x0 + (x1 - x0) * p + wob)
        const y = Math.round(y0 + (y1 - y0) * p)
        ctx.fillStyle = "#2a0602"
        ctx.fillRect(x - 3, y, 7, 1)
        ctx.fillStyle = "#ff8a2a"
        ctx.fillRect(x - 2, y, 5, 1)
        ctx.fillStyle = (i + Math.floor(this.time * 50)) % 9 < 3 ? "#ffffff" : "#ffe080"
        ctx.fillRect(x - 1, y, 3, 1)
      }
      // The ship giving it up: its glow pulled thin.
      ctx.fillStyle = "rgba(255, 240, 200, 0.6)"
      ctx.fillRect(Math.round(x0) - 4, Math.round(y0) - 1, 9, 2)
      // The core's charge, falling (up top, clear of its own warnings).
      const blink = Math.floor(this.time * 8) % 2 === 0
      this.ink(ctx, "HEAT DRAIN", W / 2, 24, blink ? "#ff9060" : "#ff4030")
      const bx = W / 2 - 20
      ctx.fillStyle = "#10141c"
      ctx.fillRect(bx - 1, 32, 42, 5)
      ctx.fillStyle = "#ffb030"
      ctx.fillRect(bx, 33, Math.round(clamp(this.coreCharge, 0, 1) * 40), 3)
    } else if (this.time - this.forgeDrainBroke < 0.35 && e) {
      ctx.fillStyle = "#fff4c0"
      for (let i = 0; i < 8; i++) ctx.fillRect(Math.round(e.x + (Math.random() - 0.5) * 30), Math.round(TITAN_TOP + TITAN_CORE.y + (Math.random() - 0.5) * 20), 2, 2)
    }
    for (const d of this.lavaDrops) {
      // Round drops of lava, a short streak behind them.
      ctx.globalAlpha = clamp((1.4 - d.t) / 0.5, 0, 1)
      const c = d.t < 0.3 ? "#fff4c0" : d.t < 0.8 ? "#ff8a2a" : "#7a2a10"
      const x = Math.round(d.x)
      const y = Math.round(d.y)
      ctx.fillStyle = d.t < 0.8 ? "rgba(255, 120, 30, 0.45)" : "rgba(90, 30, 10, 0.4)"
      ctx.fillRect(Math.round(d.x - d.vx * 0.02), Math.round(d.y - d.vy * 0.02), 1, 1)
      ctx.fillStyle = c
      ctx.fillRect(x - 1, y, 3, 1)
      ctx.fillRect(x, y - 1, 1, 3)
    }
    ctx.globalAlpha = 1
    // The eruption's glow up the sides.
    const f = this.time - this.forgeEruptAt
    if (f >= 0 && f < 0.8) {
      for (const side of [0, W - 40]) {
        const g = ctx.createLinearGradient(side === 0 ? 0 : W, 0, side === 0 ? 40 : W - 40, 0)
        g.addColorStop(0, `rgba(255, 160, 40, ${0.45 * (1 - f / 0.8)})`)
        g.addColorStop(1, "rgba(255, 160, 40, 0)")
        ctx.fillStyle = g
        ctx.fillRect(side, 16, 40, H - 32)
      }
    }
  },
}

export type TitanForgeMethods = typeof titanForgeMethods
