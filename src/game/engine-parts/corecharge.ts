import type { Game } from "@/game/engine"
import { drawText } from "@/game/font"
import { W, clamp } from "./shared"

/* World 6's story: charging the power source.
   Cooled and stable after the Frost Sector, the core is low on power, so the
   ship came to the Magma Rift to soak up its heat. The ship arrives with
   POWER LOW blinking; stage by stage the core charges, its readout's bar
   filling from blue to gold and the ship's glow warming from calm teal to a
   blazing orange, sparks of power round it as it fills. Beating the Molten
   Titan fills it to the top, and the hyperdrive is ready to take the ship
   home, until the Phoenix steals it (phoenixheist.ts). */

// The core's charge at the start of each magma stage, and how much more it
// takes in over a stage.
const CHARGE = [0.2, 0.4, 0.6, 0.8, 0.9]
const FILL = 0.18
const FILL_RATE = 0.005
// How long the charge readout shows at the start of a stage.
const CHARGE_SHOW = 3.2

export const coreChargeMethods = {
  chargeFor(this: Game, stage: number): number {
    return CHARGE[clamp(stage - 26, 0, 4)] ?? 0
  },

  tickMagmaCore(this: Game, dt: number): void {
    if (this.envId !== "magma" || this.reduced) {
      this.coreCharge = -1
      this.chargeT = -1
      return
    }
    const start = this.chargeFor(this.stage)
    if (this.coreCharge < 0 || this.chargeStage !== this.stage) {
      this.coreCharge = start
      this.chargeStage = this.stage
    }
    // The Titan beaten: charged to 99.
    const done = this.stage === 30 && this.bossDefeatProcessed
    const top = done ? 0.99 : Math.min(0.97, start + FILL)
    const rate = done ? 0.4 : this.mode === "playing" ? FILL_RATE : 0
    this.coreCharge = Math.min(top, this.coreCharge + rate * dt)
    if (this.chargeT >= 0 && this.mode === "playing") {
      this.chargeT += dt
      if (this.chargeT > CHARGE_SHOW) this.chargeT = -1
    }
  },

  // The core's glow round the ship: calm teal when low, warming to gold and
  // blazing orange as it fills, with sparks of power circling when it's high.
  drawChargeGlow(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.coreCharge < 0 || !this.player.alive) return
    if (this.mode !== "playing" && this.mode !== "ready" && this.mode !== "finale" && this.mode !== "bonus") return
    const c = this.coreCharge
    const beat = 0.5 + 0.5 * Math.sin(this.time * (2 + c * 5))
    const r = Math.round(120 + 135 * c)
    const g = Math.round(255 - 85 * c)
    const b = Math.round(200 - 150 * c)
    const x = this.player.x
    const y = this.player.y + 2
    const size = 8 + beat * 3 + c * 3
    const glow = ctx.createRadialGradient(x, y, 1, x, y, size)
    glow.addColorStop(0, `rgba(${r}, ${g}, ${b}, ${0.3 + beat * 0.15 + c * 0.15})`)
    glow.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`)
    ctx.fillStyle = glow
    ctx.fillRect(x - size, y - size, size * 2, size * 2)
    if (c > 0.55 && !this.reduced) {
      const n = Math.round((c - 0.5) * 10)
      for (let i = 0; i < n; i++) {
        const a = this.time * (3 + i * 0.4) + i * 2.1
        const d = 7 + Math.sin(this.time * 5 + i) * 2
        ctx.fillStyle = i % 2 ? "#ffd060" : "#fff0c0"
        ctx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.7), 1, 1)
      }
    }
  },

  // At the start of a magma stage: the core's charge, as a word and a bar.
  drawChargeReadout(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.chargeT < 0 || this.coreCharge < 0 || this.mode !== "playing") return
    const t = this.chargeT
    if (t < 1 && Math.floor(t * 8) % 2 === 1) return
    if (t > CHARGE_SHOW - 0.4 && Math.floor(t * 12) % 2 === 1) return
    const c = this.coreCharge
    drawText(ctx, c < 0.3 ? "CORE POWER LOW" : "CORE CHARGING", W / 2, 19, c < 0.3 ? "#ff9060" : c < 0.7 ? "#ffd060" : "#ffb030", "center")
    const x = W / 2 - 20
    ctx.fillStyle = "#10141c"
    ctx.fillRect(x - 1, 26, 42, 5)
    for (let i = 0; i < 40; i++) {
      const f = i / 39
      if (f > c) break
      ctx.fillStyle = f > 0.75 ? "#ffb030" : f > 0.5 ? "#ffd060" : f > 0.25 ? "#c0e8a0" : "#7ee0ff"
      ctx.fillRect(x + i, 27, 1, 3)
    }
    drawText(ctx, String(Math.round(c * 100)), x + 46, 26, "#fff0c0", "left")
  },

  // World 6's boss beaten: charged to 99, one push short.
  drawMagmaFinale(this: Game, ctx: CanvasRenderingContext2D): boolean {
    if (this.stage !== 30 || this.reduced || this.envId !== "magma") return false
    const t = this.finaleT
    const blink = Math.floor(this.time * 8) % 2 === 0
    if (t < 1.4) {
      drawText(ctx, "DESTROYED", W / 2, 72, "#f4f4f4", "center")
      this.ink(ctx, `BOSS BONUS +${this.clearBonus}`, W / 2, 84, "#ffb000")
    } else if (t < 3.2) {
      this.ink(ctx, "CORE CHARGED", W / 2, 104, "#ffd060")
      const x = W / 2 - 20
      ctx.fillStyle = "#10141c"
      ctx.fillRect(x - 1, 113, 42, 5)
      const fill = Math.round(clamp(this.coreCharge, 0, 1) * 40)
      ctx.fillStyle = "#ffb030"
      ctx.fillRect(x, 114, fill, 3)
      drawText(ctx, String(Math.round(this.coreCharge * 100)), x + 46, 113, "#fff0c0", "left")
    } else if (t < 5.2) {
      // (With reduced motion the Phoenix's raid is told in words: phoenixheist.ts.)
      this.ink(ctx, "WARNING", W / 2, 96, blink ? "#ff4040" : "#6a2020")
      this.ink(ctx, "PHOENIX ATTACK", W / 2, 108, "#f4f4f4")
      this.ink(ctx, "HYPERDRIVE STOLEN", W / 2, 120, "#ffb060")
    }
    return true
  },
}

export type CoreChargeMethods = typeof coreChargeMethods
