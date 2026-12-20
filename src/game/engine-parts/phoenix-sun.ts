import type { Game } from "@/game/engine"
import { horizonAt } from "@/game/solar-scene"
import { PHOENIX_FALL, PHOENIX_IMPACT } from "./phoenix"
import { type Enemy, W, clamp, easeInOut, lerp } from "./shared"
import { FLARE_WARN } from "./sunfire"

// The phoenix and the sun (the final fight, stage 35). In its second life
// it plunges into the sun: it rears up, dives into the sea of plasma and is
// gone, a glow swimming under the surface. Flares erupt under the ship one
// after another, and it bursts back out of the last one. While it's under,
// it can't be hurt.
// These are methods of Game; engine.ts attaches them to Game.prototype.

// The plunge, in seconds (its length is fixed, not sped up by its rage, so
// each flare keeps its full warning).
export const PLUNGE = 5.6
const REAR = 0.5
const DIVE = 0.95
// When each flare starts; the last is the one it comes out of.
const FLARE_AT = [1.15, 1.85, 2.55]
const EMERGE = FLARE_AT[2] + FLARE_WARN
const RISEN = EMERGE + 0.45
// Where it waits under the surface (well below the screen's floor).
const DEEP = 210
// Its hover height.
const DECK = 86

export const phoenixSunMethods = {
  // Starting the plunge (or any other move): it is back above the surface.
  resetPlunge(this: Game): void {
    this.phoenixUnder = false
    this.phoenixPlungeStep = 0
  },

  runPhoenixPlunge(this: Game, e: Enemy, k: number): void {
    const s = k * this.bossActDur
    this.bossPose = s < DIVE ? "attack" : "idle"
    if (this.phoenixPlungeStep === 0) {
      this.phoenixPlungeStep = 1
      this.phoenixDiveX = e.x
      this.phoenixSwimX = e.x
      this.sfx.phoenixCry()
    }
    if (s < REAR) {
      // It rears up, wings high.
      e.x = this.phoenixDiveX
      e.y = lerp(this.bossFromY, this.bossFromY - 10, easeInOut(s / REAR))
      return
    }
    if (s < DIVE) {
      // Then dives, faster and faster, into the sun.
      const u = (s - REAR) / (DIVE - REAR)
      e.x = this.phoenixDiveX
      e.y = lerp(this.bossFromY - 10, DEEP, u * u)
      const sea = horizonAt(e.x)
      if (this.phoenixPlungeStep === 1 && e.y > sea) {
        this.phoenixPlungeStep = 2
        this.phoenixUnder = true
        this.phoenixSplashAt = this.time
        this.phoenixSplashX = e.x
        this.sfx.phoenixDive()
        this.sfx.flareBurst()
        if (!this.reduced) this.trauma = Math.max(this.trauma, 0.5)
        this.burst(e.x, sea, "#ffd040", 14)
        this.burst(e.x, sea, "#ff6018", 10)
      }
      if (this.phoenixPlungeStep === 1 && u > 0.6) this.phoenixSwoopTrail(e, true)
      return
    }
    this.phoenixUnder = s < RISEN
    // Under the surface: flares erupt under the ship, one after another. The
    // last is clamped so the bird fits on screen when it comes out there.
    for (let i = 0; i < FLARE_AT.length; i++) {
      if (this.phoenixPlungeStep !== 2 + i || s < FLARE_AT[i]) continue
      this.phoenixPlungeStep += 1
      const last = i === FLARE_AT.length - 1
      const x = last ? clamp(this.player.x, 52, W - 52) : this.player.x
      if (last) this.phoenixEmergeX = x
      this.startFlare(x)
    }
    if (s < EMERGE) {
      e.x = this.phoenixDiveX
      e.y = DEEP
      // Its glow swims under the surface toward the newest flare.
      const target = this.flares.length ? this.flares[this.flares.length - 1].x : this.phoenixDiveX
      this.phoenixSwimX = lerp(this.phoenixSwimX, target, 0.08)
      return
    }
    // It bursts up out of the last flare's fire.
    if (this.phoenixPlungeStep === 2 + FLARE_AT.length) {
      this.phoenixPlungeStep += 1
      this.phoenixSplashAt = this.time
      this.phoenixSplashX = this.phoenixEmergeX
      this.sfx.phoenixCry()
      this.bossFlash = 0.25
    }
    e.x = this.phoenixEmergeX
    e.y = lerp(DEEP, DECK, easeInOut(clamp((s - EMERGE) / (RISEN - EMERGE), 0, 1)))
  },

  /* Draws the bird during the plunge, cut off at the sun's surface, so it
     sinks into the plasma and rises out of it. */
  drawPhoenixSunken(this: Game, ctx: CanvasRenderingContext2D, draw: () => void): void {
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(W, 0)
    for (let x = W; x >= 0; x -= 8) ctx.lineTo(x, horizonAt(x) - 1)
    ctx.closePath()
    ctx.clip()
    draw()
    ctx.restore()
  },

  /* The plunge's light and splash: where it hits the sea, a burst of fire and
     a ring spreading over the surface; under the surface, a glow swimming
     toward the flares. Drawn behind the bird. */
  drawPhoenixPlunge(this: Game, ctx: CanvasRenderingContext2D): void {
    if (!this.isFinalStage() || this.wave !== "boss") return
    const age = this.time - this.phoenixSplashAt
    if (age >= 0 && age < 1.1) this.drawSunSplash(ctx, this.phoenixSplashX, age, 0.7)
    if (this.bossAct !== "plunge" || !this.phoenixUnder) return
    const x = this.phoenixSwimX
    const y = horizonAt(x) + 5
    const beat = 0.75 + 0.25 * Math.sin(this.time * 10)
    this.phoenixGlow(ctx, x, y, 14 * beat, 0.7)
    this.phoenixGlow(ctx, x, y, 5, 0.9, true)
    // Ripples running out from it across the surface.
    for (let i = 0; i < 2; i++) {
      const r = ((this.time * 1.4 + i * 0.5) % 1) * 22
      ctx.strokeStyle = `rgba(255, 236, 160, ${0.5 * (1 - r / 22)})`
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.ellipse(x, y, r, r * 0.18, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
  },

  /* A splash of fire where something breaks the sun's surface: a flash, a
     fountain of fire, drops of plasma arcing out and falling back, and rings
     spreading over the surface. `size` scales it (1 for the phoenix's death). */
  drawSunSplash(this: Game, ctx: CanvasRenderingContext2D, x: number, age: number, size: number): void {
    const sea = horizonAt(x)
    if (age < 0.5) this.phoenixGlow(ctx, x, sea - 6, (20 + age * 90) * size, 0.9 * (1 - age / 0.5), true)
    // The fountain: up fast, then sinking back.
    const up = age < 0.25 ? age / 0.25 : Math.max(0, 1 - (age - 0.25) / (0.9 * size + 0.3))
    if (up > 0) {
      const tall = 90 * size * up
      const half = Math.round(9 * size)
      for (let y = Math.round(sea - tall); y < sea; y++) {
        const wob = Math.round(Math.sin(y * 0.4 + this.time * 20) * 1.5)
        const near = clamp((y - (sea - tall)) / 18, 0.3, 1)
        const w = Math.max(1, Math.round(half * near))
        ctx.globalAlpha = 0.9 * Math.min(1, up * 2)
        ctx.fillStyle = "#d02a08"
        ctx.fillRect(x - w - 1 + wob, y, w * 2 + 3, 1)
        ctx.fillStyle = "#ff9a28"
        ctx.fillRect(x - w + 1 + wob, y, w * 2 - 1, 1)
        ctx.fillStyle = "#fff4c0"
        ctx.fillRect(x - Math.max(1, Math.round(w / 3)) + wob, y, Math.max(1, Math.round(w / 3)) * 2 + 1, 1)
      }
      ctx.globalAlpha = 1
    }
    // Drops of plasma flung out in arcs, falling back into the sea.
    const drops = Math.round(28 * size)
    for (let i = 0; i < drops; i++) {
      const a = -Math.PI / 2 + ((i / drops) - 0.5) * 2.4
      const sp = (60 + ((i * 37) % 50)) * (0.6 + size * 0.5)
      const dx = x + Math.cos(a) * sp * age
      const dy = sea + Math.sin(a) * sp * age + 120 * age * age
      if (dy > horizonAt(clamp(dx, 0, W)) || dx < 0 || dx > W) continue
      ctx.fillStyle = i % 3 === 0 ? "#fff0a0" : i % 3 === 1 ? "#ffb020" : "#ff5a12"
      ctx.fillRect(Math.round(dx), Math.round(dy), 2, 2)
    }
    // Rings spreading over the surface (flattened, since the surface lies flat).
    for (let i = 0; i < 2; i++) {
      const ra = age - i * 0.22
      if (ra <= 0) continue
      const r = ra * 120 * size
      const fade = clamp(1 - ra / 1.1, 0, 1)
      if (fade <= 0) continue
      ctx.strokeStyle = `rgba(255, 240, 170, ${0.8 * fade})`
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.ellipse(x, sea + 3 + ra * 8, r, r * 0.16, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
  },

  /* The sun's glow rising behind the phoenix when it gathers its power:
     the horizon blazes brighter. (h, 0 to 1.) */
  drawHorizonBlaze(this: Game, ctx: CanvasRenderingContext2D, h: number): void {
    if (h <= 0.02) return
    ctx.save()
    ctx.globalCompositeOperation = "lighter"
    // Brightest right at the horizon, fading away above and below it.
    const top = 60
    const bottom = 156
    const g = ctx.createLinearGradient(0, top, 0, bottom)
    g.addColorStop(0, "rgba(255, 80, 10, 0)")
    g.addColorStop(0.45, `rgba(255, 120, 30, ${0.25 * h})`)
    g.addColorStop(0.66, `rgba(255, 210, 120, ${0.5 * h})`)
    g.addColorStop(1, "rgba(255, 120, 30, 0)")
    ctx.fillStyle = g
    ctx.fillRect(0, top, W, bottom - top)
    ctx.restore()
  },

  // How quiet the sun has gone after the phoenix's death (0 to 1).
  solarCalm(this: Game): number {
    if (!this.isFinalStage() || this.bossPattern !== 5 || this.bossFall <= 0) return 0
    const fall = PHOENIX_FALL - this.bossFall
    return clamp((fall - PHOENIX_IMPACT - 0.3) / 1.4, 0, 1)
  },
}

export type PhoenixSunMethods = typeof phoenixSunMethods
