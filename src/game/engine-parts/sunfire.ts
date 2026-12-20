import type { Game } from "@/game/engine"
import { H, W, clamp } from "./shared"

// The Solar Furnace's dangers (stages 31–34): enemies burning as they fly,
// trailing embers when they dive, and solar flares. A flare is a column of
// fire bursting up from the surface: first the surface under it glows and
// the column's edges blink, then the fire shoots up. Move out of the column.
// These are methods of Game; engine.ts attaches them to Game.prototype.

// How long the warning lasts, how long the fire burns, and the column's
// half width (the ship is hit if its middle is within this plus 2).
export const FLARE_WARN = 1.4
export const FLARE_BURN = 0.8
const FLARE_HALF = 7
// The fire's bottom (just above the bottom HUD) and how high it reaches:
// well below the formation, so it only catches ships that dive into it.
const FLARE_BASE = H - 16
const FLARE_TALL = 112
// When the first flare comes after a stage starts.
const FLARE_FIRST = 3.5

// How far up a flare's fire has shot (0 to 1), t seconds into it: fast up,
// then it holds.
function flareRise(t: number): number {
  return clamp((t - FLARE_WARN) / 0.16, 0, 1)
}

/* The heat around a burning enemy: a soft round glow that fades to nothing
   at its edge (a square one looked like a hit box). Painted once. */
const GLOW_R = 9
let glowCanvas: HTMLCanvasElement | null = null

function burnGlow(): HTMLCanvasElement | null {
  if (glowCanvas) return glowCanvas
  if (typeof document === "undefined") return null
  const c = document.createElement("canvas")
  c.width = GLOW_R * 2
  c.height = GLOW_R * 2
  const g = c.getContext("2d")
  if (!g) return null
  const grad = g.createRadialGradient(GLOW_R, GLOW_R, 0, GLOW_R, GLOW_R, GLOW_R)
  grad.addColorStop(0, "rgba(255, 110, 30, 0.38)")
  grad.addColorStop(0.55, "rgba(255, 70, 16, 0.16)")
  grad.addColorStop(1, "rgba(255, 40, 0, 0)")
  g.fillStyle = grad
  g.fillRect(0, 0, GLOW_R * 2, GLOW_R * 2)
  glowCanvas = c
  return c
}

export const sunfireMethods = {
  // Whether flares come on their own and enemies burn: the sun's regular stages.
  sunfireOn(this: Game): boolean {
    return this.envId === "sun" && this.wave === "swarm" && !this.isBossStage()
  },

  // Clears any flares (a stage ending or starting).
  endSunfire(this: Game): void {
    this.flares = []
    this.flareNext = FLARE_FIRST
  },

  // Starts a flare: the surface under column x starts to glow.
  startFlare(this: Game, x: number): void {
    this.flares.push({ x: clamp(x, FLARE_HALF + 2, W - FLARE_HALF - 2), t: 0 })
    this.sfx.flareWarn()
  },

  tickSunfire(this: Game, dt: number): void {
    if (this.mode !== "playing" || this.envId !== "sun") {
      this.flares = []
      return
    }
    const swarm = this.sunfireOn()
    // Diving enemies leave a trail of embers.
    if (swarm && !this.reduced) {
      for (const e of this.enemies) {
        if (!e.alive || e.kind === "mega" || e.state !== "dive") continue
        if (Math.random() < 0.55) this.mote(e.x + (Math.random() - 0.5) * 6, e.y - 3, Math.random() < 0.35 ? "#fff0a0" : Math.random() < 0.5 ? "#ffb020" : "#ff5a12")
      }
    }
    // On the regular stages, one flare at a time, and not while a meteor
    // shower or an ambush is going on, so there is one thing to dodge at a time.
    if (swarm && this.flares.length === 0 && this.showerT < 0 && this.ambushT < 0 && this.player.alive) {
      this.flareNext -= dt
      if (this.flareNext <= 0) {
        // Often right under the ship, so it has to move.
        const near = Math.random() < 0.6
        this.startFlare(near ? this.player.x + (Math.random() - 0.5) * 16 : 14 + Math.random() * (W - 28))
        this.showTip("flare", "Solar flare! When the surface glows and a column blinks, fire bursts up there. Move out of the way!")
        // Flares come a little more often on each stage of the world.
        const step = clamp(this.stage - 31, 0, 3)
        this.flareNext = 5.5 - step * 0.6 + Math.random() * 3 + FLARE_WARN + FLARE_BURN
      }
    }
    for (const f of this.flares) {
      const before = f.t
      f.t += dt
      if (before < FLARE_WARN && f.t >= FLARE_WARN) {
        this.sfx.flareBurst()
        if (!this.reduced) this.trauma = Math.max(this.trauma, 0.35)
        this.burst(f.x, FLARE_BASE - 4, "#ffd040", 10)
      }
      if (f.t < FLARE_WARN || f.t >= FLARE_WARN + FLARE_BURN) continue
      const top = FLARE_BASE - FLARE_TALL * flareRise(f.t)
      if (this.player.alive && Math.abs(this.player.x - f.x) < FLARE_HALF + 2 && this.player.y > top) this.hazardHit()
      // It burns up any enemy that flies into it too, for points.
      for (const e of this.enemies) {
        if (!e.alive || e.kind === "mega" || e.state === "wait") continue
        if (Math.abs(e.x - f.x) < FLARE_HALF + 3 && e.y > top && e.y < FLARE_BASE) this.killEnemy(e, true)
      }
      if (!this.reduced && Math.random() < 0.8) this.mote(f.x + (Math.random() - 0.5) * 12, top + Math.random() * 10, Math.random() < 0.5 ? "#fff0a0" : "#ff8a20")
    }
    this.flares = this.flares.filter((f) => f.t < FLARE_WARN + FLARE_BURN)
  },

  // Flames licking up from each enemy, drawn behind them, so they look on fire.
  drawBurningEnemies(this: Game, ctx: CanvasRenderingContext2D): void {
    if (!this.sunfireOn()) return
    const t = this.time
    const glow = burnGlow()
    for (const e of this.enemies) {
      if (!e.alive || e.kind === "mega" || e.state === "wait") continue
      if (e.y < -10 || e.y > H + 10) continue
      const x = Math.round(e.x)
      const y = Math.round(e.y)
      if (glow) ctx.drawImage(glow, x - GLOW_R, y - GLOW_R - 1)
      // Diving: the flames stream back longer.
      const stream = e.state === "dive" ? 3 : 0
      for (let i = -1; i <= 1; i++) {
        const flick = Math.floor(t * 14 + e.id * 3 + i * 5) % 3
        const tall = 2 + flick + stream - Math.abs(i)
        const fx = x + i * 3
        for (let n = 0; n < tall; n++) {
          ctx.fillStyle = n === 0 ? "#ffd040" : n < tall - 1 ? "#ff8a20" : "#ff4010"
          ctx.fillRect(fx, y - 5 - n, 1, 1)
        }
      }
    }
  },

  // The flare: its warning, then the column of fire.
  drawFlares(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.envId !== "sun") return
    for (const f of this.flares) this.drawFlareColumn(ctx, f)
  },

  drawFlareColumn(this: Game, ctx: CanvasRenderingContext2D, f: { x: number; t: number }): void {
    const t = this.time
    const x = Math.round(f.x)
    if (f.t < FLARE_WARN) {
      const k = f.t / FLARE_WARN
      const blink = Math.floor(t * (8 + k * 10)) % 2 === 0
      // The surface boils white-hot under the column.
      const gy = FLARE_BASE - 6
      const glow = ctx.createRadialGradient(x, gy, 1, x, gy, 12 + k * 8)
      glow.addColorStop(0, `rgba(255, 255, 230, ${0.6 + k * 0.4})`)
      glow.addColorStop(0.45, `rgba(255, 220, 100, ${0.4 + k * 0.4})`)
      glow.addColorStop(1, "rgba(255, 120, 20, 0)")
      ctx.fillStyle = glow
      ctx.fillRect(x - 22, gy - 22, 44, 28)
      // A faint wash inside the column marks where the fire will be.
      ctx.fillStyle = `rgba(255, 240, 160, ${(blink ? 0.1 : 0.05) + k * 0.1})`
      ctx.fillRect(x - FLARE_HALF, FLARE_BASE - FLARE_TALL, FLARE_HALF * 2 + 1, FLARE_TALL)
      // The column's edges blink, dark lines so they show over the bright sea.
      if (blink) {
        const top = FLARE_BASE - FLARE_TALL
        for (let y = FLARE_BASE; y > top; y -= 4) {
          ctx.fillStyle = "#3a0402"
          ctx.fillRect(x - FLARE_HALF - 1, y - 2, 1, 2)
          ctx.fillRect(x + FLARE_HALF + 1, y - 2, 1, 2)
          ctx.fillStyle = "#ffe060"
          ctx.fillRect(x - FLARE_HALF, y - 2, 1, 2)
          ctx.fillRect(x + FLARE_HALF, y - 2, 1, 2)
        }
      }
      // Sparks spitting up from the spot.
      for (let i = 0; i < 6; i++) {
        const a = (t * 2 + i * 0.37) % 1
        const sx = x + Math.round(Math.sin(i * 2.1 + t * 3) * 5)
        const sy = Math.round(FLARE_BASE - a * (8 + k * 22))
        ctx.fillStyle = i % 2 ? "#fff0a0" : "#ffb020"
        ctx.fillRect(sx, sy, 1, 1)
      }
      return
    }
    const burn = f.t - FLARE_WARN
    const fade = clamp((FLARE_BURN - burn) / 0.2, 0, 1)
    const top = Math.round(FLARE_BASE - FLARE_TALL * flareRise(f.t))
    ctx.globalAlpha = fade
    for (let y = top; y < FLARE_BASE + 4; y++) {
      const wob = Math.round(Math.sin(y * 0.35 + t * 18) * 1.5)
      // It narrows a little toward the top.
      const near = clamp((y - top) / 20, 0.4, 1)
      const half = Math.round(FLARE_HALF * near)
      ctx.fillStyle = "#c81e08"
      ctx.fillRect(x - half - 1 + wob, y, half * 2 + 3, 1)
      ctx.fillStyle = "#ff8a20"
      ctx.fillRect(x - half + 1 + wob, y, half * 2 - 1, 1)
      ctx.fillStyle = "#ffe060"
      ctx.fillRect(x - Math.round(half / 2) + wob, y, Math.round(half / 2) * 2 + 1, 1)
      ctx.fillStyle = "#fffbe8"
      ctx.fillRect(x - 1 + wob, y, 3, 1)
    }
    // A flickering crown of fire at the top.
    for (let i = -3; i <= 3; i++) {
      const tall = 2 + (Math.floor(t * 20 + i * 7) % 4)
      ctx.fillStyle = i === 0 ? "#fff0a0" : "#ff8a20"
      ctx.fillRect(x + i * 2, top - tall, 1, tall)
    }
    ctx.globalAlpha = 1
  },
}

export type SunfireMethods = typeof sunfireMethods
