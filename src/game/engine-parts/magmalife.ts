import type { Game } from "@/game/engine"
import { H, W, clamp } from "./shared"
import { MAGMA_EVENTS, VOLCANO } from "@/game/magmaworld"

/* World 6's life, dangers and sounds (stages 26 to 30):
     26: thunder rolling after each flash of lightning in the ash.
     27: lava bubbling; fire salamanders scuttling over the crust; and
         volcanic bombs: a shadow grows where one will land, ringed in red, a
         falling whistle, then the glowing rock comes down and bursts there.
     28: the lavafalls' roar; fire birds swooping across, trailing flame;
         and more bombs, flung from the rim of the rift.
     29: crystals humming, magma pools blorping; and fire geysers: a ring of
         glowing cracks opens in the floor near the ship with a rumble, then a
         column of fire blasts up there.
     30: the forge's deep rumble and its bubbling sea.
   The dangers keep away while the boss fights and before the swarm is in. */

export type Bomb = { x: number; y: number; t: number }
export type Geyser = { x: number; y: number; t: number; tall?: number }
export type FireBird = { t: number; y: number; dir: number }

const BOMB_WARN = 1.25
const BOMB_LIE = 0.9
const BOMB_HIT = 8
// The same warning as the bombs: long enough to see the ring and slide away.
const GEYSER_WARN = 1.25
const GEYSER_BLAST = 0.7
const GEYSER_W = 6
const GEYSER_TALL = 46

export const magmaLifeMethods = {
  // The heat's low rumble: louder by the lavafalls and in the forge.
  magmaRumbleLevel(this: Game): number {
    if (this.envId !== "magma") return 0
    if (this.mode !== "playing" && this.mode !== "ready" && this.mode !== "down" && this.mode !== "bonus") return 0
    return [0.07, 0.07, 0.13, 0.08, 0.14][clamp(this.stage - 26, 0, 4)] ?? 0
  },

  tickMagmaLife(this: Game, dt: number): void {
    if (this.envId !== "magma") {
      this.bombs = []
      this.geysers = []
      this.fireBirds = []
      return
    }
    const live = this.mode === "playing"
    const n = this.stage
    // The sounds of the place.
    if (live || this.mode === "ready") {
      // Thunder after the lightning in the ash (it flashes every 4.3 s).
      if (n === 26 && this.time % 4.3 < (this.time - dt) % 4.3) this.sfx.thunder(0.6)
      const hit = (period: number, at = 0) => {
        const now = (((this.time - at) % period) + period) % period
        const was = (((this.time - dt - at) % period) + period) % period
        return now < was
      }
      // The other places' events, in step with the pictures (MAGMA_EVENTS).
      if (!this.reduced) {
        if (n === 26 && hit(MAGMA_EVENTS.erupt)) this.sfx.farBoom()
        if (n === 27 && hit(MAGMA_EVENTS.vent, MAGMA_EVENTS.ventAt)) this.sfx.lavaSpurt()
        if (n === 28 && hit(MAGMA_EVENTS.rock)) this.sfx.rockTumble()
        if (n === 28 && hit(MAGMA_EVENTS.rock, MAGMA_EVENTS.rockLand)) this.sfx.rockSplash()
        if (n === 29 && hit(MAGMA_EVENTS.tremor)) this.sfx.tremor()
      }
      // The volcano's events, in step with the pictures (see VOLCANO).
      if (n === 30 && this.wave !== "boss" && !this.reduced) {
        if (hit(VOLCANO.bolt)) this.sfx.thunder(0.8)
        if (hit(VOLCANO.rock)) this.sfx.rockTumble()
        if (hit(VOLCANO.rock, VOLCANO.rockLand)) this.sfx.rockSplash()
        if (hit(VOLCANO.spurt)) this.sfx.lavaSpurt()
        if (this.time > VOLCANO.serpentAt && hit(VOLCANO.serpent, VOLCANO.serpentAt)) this.sfx.serpentHiss()
      }
      this.magmaAmb -= dt
      if (this.magmaAmb <= 0) {
        if (n === 27 || n === 30) {
          this.sfx.lavaBlorp()
          this.magmaAmb = 0.9 + Math.random() * 1.6
        } else if (n === 29) {
          if (Math.random() < 0.4) this.sfx.crystalHum()
          else this.sfx.lavaBlorp()
          this.magmaAmb = 1.4 + Math.random() * 1.8
        } else this.magmaAmb = 2
      }
    }
    if (this.reduced) {
      this.bombs = []
      this.geysers = []
      this.fireBirds = []
      return
    }
    // Fire birds over the rift.
    if (n === 28) {
      this.birdNext -= dt
      if (this.birdNext <= 0) {
        this.birdNext = 4 + Math.random() * 4
        this.fireBirds.push({ t: 0, y: 30 + Math.random() * 80, dir: Math.random() < 0.5 ? 1 : -1 })
        this.sfx.fireCry()
      }
    }
    for (const b of this.fireBirds) b.t += dt
    this.fireBirds = this.fireBirds.filter((b) => b.t < 3)
    // The dangers.
    const foes = this.enemies.some((e) => e.alive)
    const quiet = live && foes && !this.isBossStage() && this.player.alive
    if ((n === 27 || n === 28) && quiet) {
      this.bombNext -= dt
      if (this.bombNext <= 0) {
        this.bombNext = 3.8 + Math.random() * 2.2
        const x = clamp(this.player.x + (Math.random() - 0.5) * 36, 14, W - 14)
        const y = clamp(this.player.y - 6 - Math.random() * 40, 70, 170)
        this.bombs.push({ x, y, t: 0 })
        this.sfx.bombWhistle()
      }
    }
    for (const b of this.bombs) {
      const before = b.t
      b.t += dt
      if (before < BOMB_WARN && b.t >= BOMB_WARN) {
        this.sfx.bombBlast()
        this.bump(0.3)
        this.burst(b.x, b.y, "#ff8a2a", 10)
        this.burst(b.x, b.y, "#fff4c0", 5)
        if (this.player.alive && Math.hypot(b.x - this.player.x, b.y - this.player.y) < BOMB_HIT) this.hazardHit()
      }
    }
    this.bombs = this.bombs.filter((b) => b.t < BOMB_WARN + BOMB_LIE)
    if (n === 29 && quiet) {
      this.geyserNext -= dt
      if (this.geyserNext <= 0) {
        this.geyserNext = 5 + Math.random() * 2.5
        const x = clamp(this.player.x + (Math.random() - 0.5) * 30, 12, W - 12)
        this.geysers.push({ x, y: this.player.y + 10, t: 0 })
        this.sfx.geyserRumble()
      }
    }
    for (const g of this.geysers) {
      const before = g.t
      g.t += dt
      // (A geyser waiting its turn, as in the Titan's pillars, starts here.)
      if (before < 0 && g.t >= 0) this.sfx.geyserRumble()
      if (before < GEYSER_WARN && g.t >= GEYSER_WARN) {
        this.sfx.geyserBlast()
        this.bump(0.35)
      }
      // The column burns while it blasts.
      if (g.t >= GEYSER_WARN && g.t < GEYSER_WARN + GEYSER_BLAST && this.player.alive) {
        const dy = g.y - this.player.y
        if (Math.abs(this.player.x - g.x) < GEYSER_W && dy > -4 && dy < (g.tall ?? GEYSER_TALL)) this.hazardHit()
      }
    }
    this.geysers = this.geysers.filter((g) => g.t < GEYSER_WARN + GEYSER_BLAST + 0.4)
    if (!live) {
      this.bombNext = Math.max(this.bombNext, 2.5)
      this.geyserNext = Math.max(this.geyserNext, 2.5)
    }
  },

  // Under the enemies and the ship: the life and the dangers.
  drawMagmaLife(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.envId !== "magma" || this.reduced) return
    const n = this.stage
    // Fire salamanders scuttling over the crust at the sides (27).
    if (n === 27) {
      for (let i = 0; i < 4; i++) {
        const left = i % 2 === 0
        const p = (this.time * (0.05 + i * 0.012) + i * 0.27) % 1
        const y = H - p * (H + 20)
        const x = (left ? 10 + i * 6 : W - 12 - i * 5) + Math.sin(this.time * 3 + i) * 3
        const step = Math.floor(this.time * 10 + i) % 2
        ctx.fillStyle = "#ff6a1a"
        ctx.fillRect(Math.round(x) - 1, Math.round(y), 3, 5)
        ctx.fillStyle = "#ffd060"
        ctx.fillRect(Math.round(x), Math.round(y) - 1, 1, 2)
        ctx.fillStyle = "#c03a08"
        ctx.fillRect(Math.round(x) - 2, Math.round(y) + 1 + step, 1, 1)
        ctx.fillRect(Math.round(x) + 2, Math.round(y) + 2 - step, 1, 1)
        ctx.fillRect(Math.round(x), Math.round(y) + 5, 1, 3)
      }
    }
    // Fire birds swooping across the rift, trailing flame (28).
    for (const b of this.fireBirds) {
      const k = b.t / 3
      const x = b.dir > 0 ? -10 + k * (W + 20) : W + 10 - k * (W + 20)
      const y = b.y + Math.sin(k * Math.PI * 2) * 12
      const flap = Math.floor(this.time * 12) % 2
      for (let i = 1; i < 8; i++) {
        ctx.globalAlpha = (1 - i / 8) * 0.7
        ctx.fillStyle = i < 3 ? "#ffd060" : "#ff6a1a"
        ctx.fillRect(Math.round(x - b.dir * i * 2), Math.round(y + Math.sin(i + this.time * 8)), 2, 1)
      }
      ctx.globalAlpha = 1
      ctx.fillStyle = "#fff4c0"
      ctx.fillRect(Math.round(x), Math.round(y), 2, 1)
      ctx.fillStyle = "#ff8a2a"
      ctx.fillRect(Math.round(x) - 2, Math.round(y) - (flap ? 2 : 0), 2, 1)
      ctx.fillRect(Math.round(x) + 2, Math.round(y) - (flap ? 2 : 0), 2, 1)
    }
    for (const b of this.bombs) {
      const x = Math.round(b.x)
      const y = Math.round(b.y)
      if (b.t < BOMB_WARN) {
        // The shadow growing, ringed in red, and the bomb coming down on it.
        const k = b.t / BOMB_WARN
        const rad = 2 + k * 6
        ctx.fillStyle = "rgba(10, 0, 0, 0.5)"
        for (let yy = -Math.ceil(rad * 0.6); yy <= Math.ceil(rad * 0.6); yy++) {
          const w = Math.round(Math.sqrt(Math.max(0, rad * rad - (yy / 0.6) * (yy / 0.6))))
          ctx.fillRect(x - w, y + yy, w * 2 + 1, 1)
        }
        if (Math.floor(b.t * (5 + k * 10)) % 2 === 0) {
          ctx.fillStyle = "#ff4030"
          for (let a = 0; a < 20; a += 2) {
            const ang = (a / 20) * Math.PI * 2
            ctx.fillRect(Math.round(x + Math.cos(ang) * BOMB_HIT), Math.round(y + Math.sin(ang) * BOMB_HIT * 0.6), 1, 1)
          }
        }
        if (k > 0.45) {
          const fy = Math.round(y - (1 - k) * 90)
          const s = 2 + Math.round((k - 0.45) * 5)
          for (let i = 1; i < 10; i++) {
            ctx.globalAlpha = 1 - i / 10
            ctx.fillStyle = i < 3 ? "#ffd060" : "#ff6a1a"
            ctx.fillRect(x - 1, fy - s - i * 2, 2, 2)
          }
          ctx.globalAlpha = 1
          // The bomb: a round, cracked lump of glowing rock.
          for (let yy = -s; yy <= s; yy++) {
            const ww = Math.round(Math.sqrt(Math.max(0, s * s - yy * yy)))
            ctx.fillStyle = "#2a1210"
            ctx.fillRect(x - ww, fy + yy, ww * 2 + 1, 1)
          }
          ctx.fillStyle = "#ff8a2a"
          ctx.fillRect(x - 1, fy - s + 1, 2, 1)
          ctx.fillRect(x, fy - 1, 1, s)
          ctx.fillRect(x - s + 1, fy, 2, 1)
        }
        continue
      }
      // Burst: a splash of lava cooling on the ground.
      const left = 1 - (b.t - BOMB_WARN) / BOMB_LIE
      for (let i = 0; i < 10; i++) {
        const a = i * 0.63 + b.x
        const d = 2 + (i % 3) * 3
        ctx.globalAlpha = left
        ctx.fillStyle = i % 3 === 0 ? "#fff4c0" : left > 0.5 ? "#ff8a2a" : "#7a2a10"
        ctx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.6), 2, 1)
      }
      ctx.globalAlpha = 1
    }
    // (In the Titan's fight they go in front of it: drawTitanForge.)
    if (!(this.stage === 30 && this.wave === "boss")) this.drawGeysers(ctx)
  },

  // Fire geysers: their warning cracks, the column of fire, the smoke after.
  drawGeysers(this: Game, ctx: CanvasRenderingContext2D): void {
    for (const g of this.geysers) {
      if (g.t < 0) continue
      const x = Math.round(g.x)
      const y = Math.round(g.y)
      if (g.t < GEYSER_WARN) {
        // Glowing cracks opening in the floor, a rumble of sparks.
        const k = g.t / GEYSER_WARN
        const blink = Math.floor(g.t * (6 + k * 12)) % 2 === 0
        ctx.fillStyle = blink ? "#ff8a2a" : "#a01e06"
        for (let c = 0; c < 6; c++) {
          const a = (c / 6) * Math.PI * 2
          const len = 2 + k * 6
          for (let i = 0; i < len; i++) ctx.fillRect(Math.round(x + Math.cos(a) * i), Math.round(y + Math.sin(a) * i * 0.5), 1, 1)
        }
        ctx.fillStyle = "#fff4c0"
        ctx.fillRect(x - 1, y, 3, 1)
        // The danger: a dotted red line up the column it will fill.
        if (blink) {
          ctx.fillStyle = "#ff4030"
          for (let i = 4; i < (g.tall ?? GEYSER_TALL); i += 4) {
            ctx.fillRect(x - GEYSER_W, y - i, 1, 1)
            ctx.fillRect(x + GEYSER_W, y - i, 1, 1)
          }
        }
        continue
      }
      const b = g.t - GEYSER_WARN
      if (b < GEYSER_BLAST) {
        // The column of fire: a flame, not a block. It swells out of a glow
        // at its foot, sways and flickers, tapers as it rises, and breaks up
        // into tongues of fire and sparks at its top; red at its edges, then
        // orange, yellow, and white-hot down its heart.
        const full = g.tall ?? GEYSER_TALL
        const tall = Math.round(full * Math.min(1, b / 0.12))
        const fade = b > GEYSER_BLAST - 0.15 ? (GEYSER_BLAST - b) / 0.15 : 1
        const t = this.time
        const glow = ctx.createRadialGradient(x, y, 1, x, y, 12)
        glow.addColorStop(0, `rgba(255, 200, 80, ${0.6 * fade})`)
        glow.addColorStop(1, "rgba(255, 120, 30, 0)")
        ctx.fillStyle = glow
        ctx.fillRect(x - 12, y - 8, 24, 16)
        ctx.globalAlpha = Math.max(0, fade)
        for (let i = 0; i < tall; i++) {
          const yy = y - i
          const f = i / full
          // Wider just above the foot, narrowing to a point.
          const shape = Math.sin(Math.min(1, (f + 0.12) / 0.3) * Math.PI * 0.5) * (1 - f * 0.75)
          const sway = Math.sin(t * 9 + i * 0.18) * f * 3 + Math.sin(t * 23 + i * 0.5) * 0.6
          const flick = Math.sin(t * 37 + i * 0.9) * 0.8 + Math.sin(t * 17 - i * 0.4) * 0.6
          const w = Math.max(0.5, GEYSER_W * 1.35 * shape + flick)
          const cx = x + sway
          const row = (ww: number, c: string) => {
            if (ww <= 0) return
            const l = Math.round(cx - ww)
            ctx.fillStyle = c
            ctx.fillRect(l, yy, Math.max(1, Math.round(cx + ww) - l + 1), 1)
          }
          row(w, "#b0200a")
          row(w * 0.78, "#ff6a1a")
          row(w * 0.52, "#ffb030")
          row(w * 0.28, (i + Math.floor(t * 50)) % 7 < 3 ? "#ffffff" : "#fff0b0")
        }
        // Tongues of fire licking up off its top, and sparks.
        for (let k = 0; k < 4; k++) {
          const life = (t * 3 + k * 0.25) % 1
          const tx = x + Math.sin(t * 7 + k * 2.1) * 4 + Math.sin(k * 3) * 2
          const ty = y - tall - life * 12
          const r = Math.max(0, Math.round(2.5 * (1 - life)))
          ctx.fillStyle = life < 0.5 ? "#ffb030" : "#ff6a1a"
          for (let yy2 = -r; yy2 <= r; yy2++) {
            const ww = Math.round(Math.sqrt(Math.max(0, r * r - yy2 * yy2)))
            ctx.fillRect(Math.round(tx) - ww, Math.round(ty) + yy2, ww * 2 + 1, 1)
          }
        }
        for (let k = 0; k < 6; k++) {
          const life = (t * 1.7 + k / 6) % 1
          ctx.fillStyle = k % 2 ? "#fff4c0" : "#ffd060"
          ctx.fillRect(Math.round(x + Math.sin(k * 2.7 + t * 3) * (3 + life * 8)), Math.round(y - tall * 0.6 - life * 28), 1, 1)
        }
        ctx.globalAlpha = 1
      } else {
        // Smoke after it: soft puffs rising and spreading.
        const k = (b - GEYSER_BLAST) / 0.4
        for (let p = 0; p < 3; p++) {
          const r = 3 + k * 4 + p
          const cy = y - (g.tall ?? GEYSER_TALL) * 0.5 - k * 12 - p * 6
          const g2 = ctx.createRadialGradient(x, cy, 0, x, cy, r)
          g2.addColorStop(0, `rgba(80, 64, 64, ${(1 - k) * 0.45})`)
          g2.addColorStop(1, "rgba(80, 64, 64, 0)")
          ctx.fillStyle = g2
          ctx.fillRect(x - r, cy - r, r * 2, r * 2)
        }
      }
    }
  },
}

export type MagmaLifeMethods = typeof magmaLifeMethods
