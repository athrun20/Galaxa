import type { Game } from "@/game/engine"
import type { Enemy } from "./shared"
import { H, W, clamp, lerp } from "./shared"
import { THAW } from "./levithaw"

// The Leviathan (stage 25): its arrival and its death.
// These are methods of Game; engine.ts attaches them to Game.prototype.

// Its arrival, in seconds: frost creeps in from the screen's edges while a
// rumble builds, it swims in head first from the left, then roars and the
// frost shatters.
const ARRIVE = 3.6
const SWIM_FROM = 0.8
const ROAR = 2.5
const REST_X = 112
const REST_Y = 48
// Its death, in seconds: it thrashes in pain as ice bursts from it, then
// freezes solid, white creeping over it, and shatters into falling shards.
export const LEVI_FALL = 3.6
const PAIN = 1.0
const SHATTER = 2.4
const SHARD = 8

export type Shard = { sx: number; sy: number; x: number; y: number; vx: number; vy: number; a: number; spin: number }

// Scratch canvases: the dying leviathan drawn on its own, a white copy for
// the freeze, and the frozen picture that breaks into shards.
let scratch: HTMLCanvasElement | null = null
let frost: HTMLCanvasElement | null = null
let frozen: HTMLCanvasElement | null = null
function canvas(): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.width = W
  c.height = H
  return c
}

export const leviathanMethods = {
  /* Its arrival, step by step (it can't be hurt until it ends). */
  tickLeviArrive(this: Game, e: Enemy, dt: number): void {
    if (this.mode === "ready" || this.mode === "playing") this.leviArrive += dt
    const t = this.leviArrive
    const crossed = (at: number) => t - dt < at && t >= at
    e.open = false
    this.bossPose = "idle"
    // On the frost world it thaws out of the ice instead (levithaw.ts).
    const thaw = this.leviThaws()
    const roarAt = thaw ? THAW.burst : ROAR
    const arriveEnd = thaw ? THAW.end : ARRIVE
    if (thaw) {
      this.tickLeviThaw(dt)
      e.x = REST_X
      e.y = REST_Y
    } else if (crossed(0.05) || (t > 0 && t <= dt)) this.sfx.leviRumble(ROAR)
    if (thaw) {
      /* resting in the ice */
    } else if (t < SWIM_FROM) {
      e.x = -70
      e.y = 70
    } else if (t < ROAR) {
      // Swimming in head first, its body weaving behind it.
      const d = (t - SWIM_FROM) / (ROAR - SWIM_FROM)
      const s = 1 - (1 - d) * (1 - d)
      e.x = lerp(-70, REST_X, s)
      e.y = lerp(70, REST_Y, s) + Math.sin(d * Math.PI * 2) * 8 * (1 - d)
      if (!this.reduced && Math.random() < dt * 20) this.mote(e.x - 30 - Math.random() * 60, e.y + 10 + Math.random() * 30, Math.random() < 0.5 ? "#d8f4ff" : "#9ee7ff")
    } else {
      e.x = REST_X
      e.y = REST_Y
    }
    if (crossed(roarAt)) {
      // The roar: jaw wide, a blast of frost, and the frost on the screen shatters.
      this.leviRoar = 1.2
      this.bump(0.9)
      this.hitstop = Math.max(this.hitstop, 0.12)
      this.sfx.leviRoar()
      this.burst(e.x + 6, e.y + 12, "#d8f4ff", 14)
      this.burst(e.x + 6, e.y + 12, "#9ee7ff", 10)
      for (let i = 0; i < 16; i++) {
        const side = i % 4
        const along = Math.random()
        const x = side === 0 ? 4 : side === 1 ? W - 4 : along * W
        const y = side === 2 ? 20 : side === 3 ? H - 20 : 20 + along * (H - 40)
        this.burst(x, y, "#d8f4ff", 3)
      }
    }
    this.bossX = e.x
    this.bossY = e.y
    if (t < arriveEnd) return
    this.leviArrive = -1
    e.t = 1
    this.bossMercy = Math.max(this.bossMercy, 1.2)
    if (!this.bossEntered) {
      this.bossEntered = true
      this.bossState = "BOSS_ACTIVE"
    }
  },

  // Frost creeping in from the edges during its arrival, and the roar's
  // shockwave.
  drawLeviArrive(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.leviArrive < 0) return
    const t = this.leviArrive
    const thaw = this.leviThaws()
    const roarAt = thaw ? THAW.burst : ROAR
    // (No frost creeping in while it thaws: the heat is melting it.)
    const grow = !thaw && t < ROAR ? clamp(t / ROAR, 0, 1) : 0
    if (grow > 0) {
      // Jagged crystal growth along each edge, deeper in some places.
      const top = 16
      const bottom = H - 16
      for (let y = top; y < bottom; y += 2) {
        const n = Math.abs(Math.sin(y * 0.37) * 0.6 + Math.sin(y * 1.13) * 0.4)
        const depth = Math.round(grow * (6 + n * 14))
        for (const left of [true, false]) {
          for (let d = 0; d < depth; d++) {
            const x = left ? d : W - 1 - d
            const edge = d === depth - 1
            ctx.fillStyle = edge ? "rgba(244, 252, 255, 0.9)" : d % 3 === 0 ? "rgba(158, 231, 255, 0.5)" : "rgba(216, 244, 255, 0.35)"
            ctx.fillRect(x, y, 1, 2)
          }
        }
      }
      for (let x = 0; x < W; x += 2) {
        const n = Math.abs(Math.sin(x * 0.41) * 0.6 + Math.sin(x * 0.97) * 0.4)
        const depth = Math.round(grow * (4 + n * 9))
        for (let d = 0; d < depth; d++) {
          const edge = d === depth - 1
          ctx.fillStyle = edge ? "rgba(244, 252, 255, 0.9)" : "rgba(216, 244, 255, 0.35)"
          ctx.fillRect(x, top + d, 2, 1)
          ctx.fillRect(x, bottom - 1 - d, 2, 1)
        }
      }
    }
    // The roar's shockwave from its mouth.
    const f = t - roarAt
    if (f >= 0 && f < 0.5) {
      const r = 6 + f * 220
      ctx.strokeStyle = `rgba(216, 244, 255, ${1 - f / 0.5})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(this.bossX + 6, this.bossY + 12, r, r * 0.7, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.lineWidth = 1
    }
  },

  /* Its death, step by step: thrashing, then freezing white, then shattering
     into shards that tumble and fall. */
  tickLeviFall(this: Game): void {
    const fall = LEVI_FALL - this.bossFall
    const dt = Math.max(0, Math.min(0.05, fall - this.leviLastFall))
    this.leviLastFall = fall
    const cue = (step: number, at: number) => fall >= at && this.ruinStep < step
    if (cue(1, 0.02)) {
      this.ruinStep = 1
      this.leviRoar = PAIN + 0.2
      this.sfx.screech()
      this.sfx.icePhase()
      this.bump(0.6)
    }
    ;[0.2, 0.48, 0.76].forEach((at, i) => {
      if (!cue(2 + i, at)) return
      this.ruinStep = 2 + i
      const x = this.bossX - 20 - i * 26 + (this.leviFlipped ? 40 + i * 52 : 0)
      this.burst(x, this.bossY + 14 + (i % 2) * 10, "#d8f4ff", 10)
      this.burst(x, this.bossY + 14 + (i % 2) * 10, "#2f5fd0", 6)
      this.sfx.iceHit()
      this.bump(0.35)
    })
    if (fall < PAIN) this.bump(0.05)
    // Freezing: ice creaking as it goes white.
    ;[1.2, 1.55, 1.85, 2.1].forEach((at, i) => {
      if (!cue(5 + i, at)) return
      this.ruinStep = 5 + i
      this.sfx.leviCrackle()
    })
    if (fall > 1.9 && fall < SHATTER) this.bump(0.03)
    if (cue(9, SHATTER)) {
      this.ruinStep = 9
      this.leviShatter()
    }
    for (const s of this.leviShards) {
      s.vy += 110 * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.a += s.spin * dt
    }
    if (fall > SHATTER && !this.reduced && Math.random() < 0.5) this.mote(Math.random() * W, 20 + Math.random() * 100, "#f4fcff")
  },

  // Breaks the frozen leviathan into shards flying out from its middle.
  leviShatter(this: Game): void {
    this.sfx.leviShatterSound()
    this.sfx.explode(true)
    this.bump(1)
    this.hitstop = Math.max(this.hitstop, 0.1)
    this.bossFlash = 0.25
    this.leviShards = []
    if (!frozen) return
    const g = frozen.getContext("2d")
    if (!g) return
    const data = g.getImageData(0, 0, W, H).data
    const cx = this.bossX
    const cy = this.bossY + 20
    for (let sy = 16; sy < H - 16; sy += SHARD) {
      for (let sx = 0; sx < W; sx += SHARD) {
        // Only blocks that have some of it in them.
        let solid = 0
        for (let y = sy; y < sy + SHARD; y += 2) for (let x = sx; x < sx + SHARD; x += 2) if ((data[(y * W + x) * 4 + 3] ?? 0) > 0) solid++
        if (solid < 3) continue
        const mx = sx + SHARD / 2
        const my = sy + SHARD / 2
        const a = Math.atan2(my - cy, mx - cx)
        const speed = 30 + Math.random() * 60
        this.leviShards.push({ sx, sy, x: mx, y: my, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 30, a: 0, spin: (Math.random() - 0.5) * 8 })
      }
    }
    for (const c of ["#f4fcff", "#9ee7ff", "#d8f4ff"]) this.burst(cx, cy, c, 14)
  },

  drawLeviDeath(this: Game, ctx: CanvasRenderingContext2D): void {
    const fall = LEVI_FALL - this.bossFall
    if (fall >= SHATTER) {
      // Shards tumbling and falling, fading out.
      if (!frozen) return
      const fade = clamp((LEVI_FALL - fall) / 0.6, 0, 1)
      ctx.save()
      ctx.imageSmoothingEnabled = false
      ctx.globalAlpha = fade
      for (const s of this.leviShards) {
        ctx.save()
        ctx.translate(Math.round(s.x), Math.round(s.y))
        ctx.rotate(s.a)
        ctx.drawImage(frozen, s.sx, s.sy, SHARD, SHARD, -SHARD / 2, -SHARD / 2, SHARD, SHARD)
        ctx.restore()
      }
      ctx.restore()
      // A white flash where it burst.
      const f = fall - SHATTER
      if (f < 0.15) {
        ctx.fillStyle = `rgba(244, 252, 255, ${0.6 * (1 - f / 0.15)})`
        ctx.fillRect(0, 16, W, H - 32)
      }
      return
    }
    // Draw it on its own first, so it can be frosted over and kept for the shatter.
    scratch = scratch ?? canvas()
    frost = frost ?? canvas()
    frozen = frozen ?? canvas()
    const g = scratch.getContext("2d")
    const fg = frost.getContext("2d")
    const zg = frozen.getContext("2d")
    if (!g || !fg || !zg) return
    g.clearRect(0, 0, W, H)
    const pain = fall < PAIN
    const freeze = clamp((fall - PAIN) / (SHATTER - PAIN - 0.2), 0, 1)
    const jx = pain ? Math.round(Math.sin(this.time * 47) * 2) : fall > 1.9 ? Math.round(Math.sin(this.time * 60)) : 0
    this.drawLeviathan(g, this.bossX + jx, this.bossY, {
      hurt: pain && Math.floor(this.time * 12) % 4 === 0,
      open: false,
      jaw: pain,
      cracks: true,
      // Once it starts freezing it stops moving.
      shatter: pain ? 0 : 0.001,
    })
    // The frost: a pale copy laid over it, thicker as it freezes.
    fg.clearRect(0, 0, W, H)
    fg.globalCompositeOperation = "source-over"
    fg.drawImage(scratch, 0, 0)
    fg.globalCompositeOperation = "source-in"
    fg.fillStyle = "#e8f8ff"
    fg.fillRect(0, 0, W, H)
    fg.globalCompositeOperation = "source-over"
    zg.clearRect(0, 0, W, H)
    zg.drawImage(scratch, 0, 0)
    zg.globalAlpha = freeze * 0.6
    zg.drawImage(frost, 0, 0)
    zg.globalAlpha = 1
    // Frost sparkles over it as it freezes.
    if (freeze > 0) {
      zg.globalCompositeOperation = "source-atop"
      for (let i = 0; i < 40 * freeze; i++) {
        const x = Math.floor(Math.abs(Math.sin(i * 12.9898 + Math.floor(this.time * 6) * 4.1) * 43758) % W)
        const y = 16 + Math.floor(Math.abs(Math.sin(i * 78.233) * 12345) % 110)
        zg.fillStyle = "#ffffff"
        zg.fillRect(x, y, 1, 1)
      }
      zg.globalCompositeOperation = "source-over"
    }
    ctx.drawImage(frozen, 0, 0)
  },
}

export type LeviathanMethods = typeof leviathanMethods
