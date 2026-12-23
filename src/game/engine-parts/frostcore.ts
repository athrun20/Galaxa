import type { Game } from "@/game/engine"
import { drawText } from "@/game/font"
import { W, clamp } from "./shared"
import { paintEdgeFrost } from "@/game/frostworld"
import { THAW } from "./levithaw"

/* World 5's story: cooling the power source.
   The core the ship took from the planet (world 4's end) runs too hot, so
   it came to the Frost Sector. The ship arrives glowing red; stage by stage
   the cold brings the core's heat down and its glow cools to teal. Each
   stage starts with a readout of the core's heat; beating the boss leaves
   it stable but low on power, and it needs heat to charge, which is where
   the Magma Rift comes in. */

// The core's heat at the start of each frost stage (1 is overheating), and
// how much more it cools over a stage.
const HEAT = [1, 0.8, 0.6, 0.4, 0.2]
const COOL = 0.2
const COOL_RATE = 0.005
// How long the heat readout shows at the start of a stage.
export const HEAT_SHOW = 3.2

export const frostCoreMethods = {
  // The heat the core has when a frost stage begins.
  heatFor(this: Game, stage: number): number {
    return HEAT[clamp(stage - 21, 0, 4)] ?? 0
  },

  tickFrostCore(this: Game, dt: number): void {
    if (this.envId !== "frost" || this.reduced) {
      this.coreHeat = -1
      this.heatT = -1
      return
    }
    const start = this.heatFor(this.stage)
    if (this.coreHeat < 0 || this.heatStage !== this.stage) {
      this.coreHeat = start
      this.heatStage = this.stage
    }
    // Stage 25: one last surge as the swarm is beaten, melting the ice the
    // Leviathan is frozen in (levithaw.ts); then it vents through the fight.
    if (this.leviThaws() && this.leviArrive >= 0 && this.leviArrive < THAW.burst) {
      this.coreHeat = Math.min(0.96, this.coreHeat + dt * 1.1)
      return
    }
    // The boss beaten: the core settles, cool.
    const done = this.stage === 25 && this.bossDefeatProcessed
    const floor = done ? 0 : Math.max(0, start - COOL)
    const venting = this.coreHeat > start + 0.01
    const rate = done ? 0.5 : venting ? 0.05 : this.mode === "playing" ? COOL_RATE : 0
    this.coreHeat = Math.max(floor, this.coreHeat - rate * dt)
    if (this.heatT >= 0 && this.mode === "playing") {
      this.heatT += dt
      if (this.heatT > HEAT_SHOW) this.heatT = -1
    }
  },

  // The core's glow round the ship: red and fast while it's hot, calm teal
  // once it's cool.
  drawCoreGlow(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.coreHeat < 0 || !this.player.alive) return
    if (this.mode !== "playing" && this.mode !== "ready" && this.mode !== "finale" && this.mode !== "bonus") return
    const h = this.coreHeat
    const beat = 0.5 + 0.5 * Math.sin(this.time * (2 + h * 8))
    const r = Math.round(255 * h + 120 * (1 - h))
    const g = Math.round(90 * h + 255 * (1 - h))
    const b = Math.round(60 * h + 200 * (1 - h))
    const x = this.player.x
    const y = this.player.y + 2
    const size = 8 + beat * 3 + h * 2
    const glow = ctx.createRadialGradient(x, y, 1, x, y, size)
    glow.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.3 + beat * 0.15 + h * 0.15})`)
    glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
    ctx.fillStyle = glow
    ctx.fillRect(x - size, y - size, size * 2, size * 2)
    // Still hot: steam rising off the ship as the cold hits it.
    if (h > 0.55 && !this.reduced) {
      const strength = (h - 0.55) / 0.45
      for (let i = 0; i < 8; i++) {
        const life = (this.time * 0.9 + i * 0.125) % 1
        const sx = x + Math.sin(i * 2.3 + this.time * 2) * 4 + (i % 2 ? 3 : -3) * life
        const sy = y - 4 - life * 18
        ctx.globalAlpha = (1 - life) * 0.45 * strength
        ctx.fillStyle = "#e4eef6"
        const s = 1 + Math.round(life * 2)
        ctx.fillRect(Math.round(sx), Math.round(sy), s, s)
      }
      ctx.globalAlpha = 1
    }
  },

  /* Frost creeping in on the screen's edges as the core cools: none while
     it's overheating, thick by the boss stage. (Not while the Leviathan is
     here: it brings its own frost and shatters it.) */
  drawEdgeFrost(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.coreHeat < 0 || this.reduced) return
    if (this.stage === 25 && this.wave === "boss") return
    if (this.mode !== "playing" && this.mode !== "ready" && this.mode !== "bonus" && this.mode !== "down") return
    paintEdgeFrost(ctx, clamp((0.95 - this.coreHeat) / 0.75, 0, 1))
  },

  // At the start of a frost stage: the core's heat, as a word and a bar.
  drawHeatReadout(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.heatT < 0 || this.coreHeat < 0) return
    if (this.mode !== "playing") return
    const t = this.heatT
    if (t < 1 && Math.floor(t * 8) % 2 === 1) return
    if (t > HEAT_SHOW - 0.4 && Math.floor(t * 12) % 2 === 1) return
    const h = this.coreHeat
    const hot = h > 0.9
    const blink = Math.floor(this.time * 8) % 2 === 0
    const word = hot ? "CORE OVERHEATING" : h > 0.25 ? "CORE COOLING" : "CORE STABILIZING"
    const color = hot ? (blink ? "#ff4040" : "#a02828") : h > 0.5 ? "#ff9060" : h > 0.25 ? "#ffd060" : "#9affe0"
    drawText(ctx, word, W / 2, 19, color, "center")
    // The bar: red to teal as it cools.
    const x = W / 2 - 20
    ctx.fillStyle = "#10141c"
    ctx.fillRect(x - 1, 26, 42, 5)
    for (let i = 0; i < 40; i++) {
      const f = i / 39
      if (f > h) break
      ctx.fillStyle = f > 0.75 ? "#ff4030" : f > 0.5 ? "#ff9040" : f > 0.25 ? "#ffd060" : "#7ee0ff"
      ctx.fillRect(x + i, 27, 1, 3)
    }
    drawText(ctx, String(Math.round(h * 100)), x + 46, 26, "#d6f4ff", "left")
  },

  // World 5's boss beaten: the story turns toward the Magma Rift.
  drawFrostFinale(this: Game, ctx: CanvasRenderingContext2D): boolean {
    if (this.stage !== 25 || this.reduced || this.envId !== "frost") return false
    const t = this.finaleT
    const blink = Math.floor(this.time * 8) % 2 === 0
    if (t < 1.4) {
      drawText(ctx, "DESTROYED", W / 2, 72, "#f4f4f4", "center")
      this.ink(ctx, `BOSS BONUS +${this.clearBonus}`, W / 2, 84, "#ffb000")
    }
    else if (t < 3.2) {
      this.ink(ctx, "CORE STABLE", W / 2, 108, "#9affe0")
      this.ink(ctx, "COOLING COMPLETE", W / 2, 120, "#d6f4ff")
    } else if (t < 5.2) {
      this.ink(ctx, "WARNING", W / 2, 96, blink ? "#ff4040" : "#6a2020")
      this.ink(ctx, "POWER LOW", W / 2, 108, "#f4f4f4")
      this.ink(ctx, "HEAT SOURCE NEEDED", W / 2, 120, "#ffb060")
    }
    return true
  },
}

export type FrostCoreMethods = typeof frostCoreMethods
