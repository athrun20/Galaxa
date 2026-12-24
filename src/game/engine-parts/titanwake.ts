import type { Game } from "@/game/engine"
import { calderaArt } from "@/game/magmaworld"
import { H, W, clamp } from "./shared"

/* Stage 30: the ship soaks up the forge's heat, and wakes the Titan.
   When the swarm is beaten, the core drinks in the molten sea's heat:
   streams of fire flow from all over the sea into the ship, its charge
   climbing, and the sea cools and hardens into black crust, spreading out
   from the ship until it's all gone dark. Then the ground starts to shake
   (WARNING / SOMETHING STIRS), and the Titan's own entrance follows: the
   crater sealed under the crust cracks, erupts, and it rises. Through the
   fight, the lava breaks back through the crust bit by bit. (With reduced
   motion it rises as before.) */

// How long the drain lasts before the Titan's entrance, and when the
// warning comes in it.
export const DRAIN = 3.2
const STIR = 2.1
// How long the lava takes to break back through the crust in the fight.
const MELT_BACK = 10

export const titanWakeMethods = {
  // Whether this Titan is woken by the drain (rather than just rising).
  titanDrains(this: Game): boolean {
    return this.stage === 30 && this.envId === "magma" && !this.reduced
  },

  // Every frame of the drain (boss-ai calls this before the entrance).
  tickTitanDrain(this: Game, dt: number): void {
    const was = this.titanDrainT
    if (this.mode === "ready" || this.mode === "playing") this.titanDrainT += dt
    const t = this.titanDrainT
    const past = (at: number) => was < at && t >= at
    if (past(0.02) || (was <= 0 && t > 0)) {
      this.sfx.charge()
      this.sfx.powerup()
    }
    if (past(1.0)) this.sfx.charge()
    if (past(STIR)) {
      this.sfx.warning()
      this.sfx.leviRumble(DRAIN - STIR + 1.2)
    }
    if (t > STIR) this.bump(0.05 + (t - STIR) * 0.1)
    // The core climbing with the heat.
    if (this.coreCharge >= 0) this.coreCharge = Math.min(0.97, this.coreCharge + dt * 0.03)
  },

  /* Under everything: the sea cooled to crust, spreading out from the ship
     as it drains it, and (in the fight) the lava breaking back through;
     the streams of heat flowing in, and the words. */
  drawTitanDrain(this: Game, ctx: CanvasRenderingContext2D): void {
    if (!this.titanDrains() || this.wave !== "boss" || this.titanDrainT <= 0) return
    const crust = calderaArt(false)
    const t = this.titanDrainT
    const draining = t < DRAIN
    // How much of the sea has cooled: spreading out from the ship, then
    // (once the Titan's up) melting back.
    const cool = draining ? clamp(t / (DRAIN - 0.6), 0, 1) : 1
    const back = this.eruptPlayed ? clamp(this.titanMeltBack / MELT_BACK, 0, 1) : 0
    if (crust) {
      ctx.save()
      ctx.beginPath()
      const r = 10 + cool * 230
      ctx.ellipse(this.player.x, this.player.y, r, r * 0.9, 0, 0, Math.PI * 2)
      ctx.clip()
      ctx.globalAlpha = 0.92 * (1 - back * 0.7)
      ctx.imageSmoothingEnabled = false
      ctx.drawImage(crust, 0, 0)
      ctx.restore()
      ctx.globalAlpha = 1
      // The cooling edge: a ring of dull red where it's just hardening.
      if (draining && cool < 1) {
        ctx.strokeStyle = "rgba(255, 90, 20, 0.5)"
        ctx.beginPath()
        ctx.ellipse(this.player.x, this.player.y, r, r * 0.9, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
    }
    if (!draining) return
    // Streams of heat flowing from the sea into the ship.
    const sx = this.player.x
    const sy = this.player.y
    for (let i = 0; i < 36; i++) {
      const p = (t * 0.9 + i / 36) % 1
      const a = i * 2.39
      const d = (1 - p) * (70 + (i % 5) * 18)
      const curl = Math.sin(p * 6 + i) * 8 * (1 - p)
      const x = sx + Math.cos(a) * d + Math.cos(a + 1.57) * curl
      const y = sy + Math.sin(a) * d * 0.8 + Math.sin(a + 1.57) * curl
      if (y < 16 || y > H - 16) continue
      ctx.globalAlpha = Math.min(1, p * 2.5) * 0.9
      ctx.fillStyle = p > 0.7 ? "#fff4c0" : i % 2 ? "#ffb030" : "#ff6a1a"
      ctx.fillRect(Math.round(x), Math.round(y), p > 0.5 ? 2 : 1, 1)
    }
    ctx.globalAlpha = 1
    const blink = Math.floor(this.time * 8) % 2 === 0
    if (t < STIR) {
      this.ink(ctx, "ABSORBING HEAT", W / 2, 120, "#ffb060")
      const x = W / 2 - 20
      ctx.fillStyle = "#10141c"
      ctx.fillRect(x - 1, 128, 42, 5)
      ctx.fillStyle = "#ffb030"
      ctx.fillRect(x, 129, Math.round(clamp(this.coreCharge, 0, 1) * 40), 3)
    } else {
      this.ink(ctx, "WARNING", W / 2, 112, blink ? "#ff4040" : "#6a2020")
      this.ink(ctx, "THE VOLCANO IS COOLING", W / 2, 124, "#f4f4f4")
      this.ink(ctx, "SOMETHING STIRS", W / 2, 136, "#ff9030")
    }
  },
}

export type TitanWakeMethods = typeof titanWakeMethods
