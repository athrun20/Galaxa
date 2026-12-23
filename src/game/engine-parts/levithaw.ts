import type { Game } from "@/game/engine"
import { H, W, clamp } from "./shared"

/* Stage 25: the Leviathan, frozen.
   All through the stage it lies sealed in a huge block of ice under the
   frozen sea, still, eyes shut, now and then twitching. When the swarm is
   beaten the power source surges one last time (WARNING / CORE SURGE): the
   ship glows red-hot, steams, and sends out waves of heat. The heat reaches
   the ice: it glows orange, cracks spread, meltwater runs, the eye opens,
   and the ice bursts as it roars free and the fight begins. (With reduced
   motion it swims in as before.) */

// Its arrival when it thaws, in seconds: the surge, the melt, the burst.
export const THAW = { melt: 1.4, burst: 4.4, end: 5.6 }
// Where it rests (as in leviathan.ts), and the block of ice round it.
const REST_X = 112
const REST_Y = 48
const BLOCK = { x0: 14, y0: 16, x1: W - 2, y1: 104 }
// Its eye, on screen, as it lies there.
const EYE_X = REST_X - 15
const EYE_Y = REST_Y - 5

// A fixed random number from 0 to 1 for a pair of numbers.
function pseudo(a: number, b: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}

// It drawn still once, and an icy copy of it.
let still: HTMLCanvasElement | null = null
let icy: HTMLCanvasElement | null = null
function blank(): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.width = W
  c.height = H
  return c
}

export const leviThawMethods = {
  // Whether this Leviathan thaws out of the ice (rather than swimming in).
  leviThaws(this: Game): boolean {
    return this.stage === 25 && this.envId === "frost" && !this.reduced
  },

  // Whether it's still locked in the ice (so the live one isn't drawn).
  leviLocked(this: Game): boolean {
    if (!this.leviThaws()) return false
    if (this.leviArrive >= 0) return this.leviArrive < THAW.burst
    return this.wave !== "boss"
  },

  // How far the melt has gone (0 frozen hard, 1 about to burst).
  leviMelt(this: Game): number {
    if (this.leviArrive < 0) return 0
    return clamp((this.leviArrive - THAW.melt) / (THAW.burst - THAW.melt), 0, 1)
  },

  // Every frame of its thawing arrival (tickLeviArrive calls this).
  tickLeviThaw(this: Game, dt: number): void {
    const t = this.leviArrive
    const crossed = (at: number) => t - dt < at && t >= at
    if (crossed(0.02) || (t > 0 && t <= dt)) {
      this.sfx.warning()
      this.sfx.charge()
    }
    if (crossed(THAW.melt)) this.sfx.leviRumble(THAW.burst - THAW.melt)
    for (const at of [2.1, 2.9, 3.6, 4.1]) if (crossed(at)) this.sfx.leviCrackle()
    if (crossed(3.2)) this.sfx.leviGroan()
    if (t > THAW.melt && t < THAW.burst) this.bump(0.02 + this.leviMelt() * 0.06)
    // Meltwater and steam off the block.
    if (t > THAW.melt && t < THAW.burst && Math.random() < dt * 30 * this.leviMelt()) {
      this.mote(BLOCK.x0 + 20 + Math.random() * (BLOCK.x1 - BLOCK.x0 - 30), BLOCK.y1 - 2, Math.random() < 0.5 ? "#9ee7ff" : "#e4f6ff", 0.6)
    }
    if (crossed(THAW.burst)) {
      // The ice bursts.
      this.sfx.icefallCrash()
      this.bossFlash = 0.2
      for (let i = 0; i < 26; i++) {
        const x = BLOCK.x0 + Math.random() * (BLOCK.x1 - BLOCK.x0)
        const y = BLOCK.y0 + Math.random() * (BLOCK.y1 - BLOCK.y0)
        this.burst(x, y, i % 3 ? "#d8f4ff" : "#ffffff", 4)
      }
    }
  },

  /* The frozen Leviathan in its block of ice, under the swarm (dim), and
     the surge and melt over it as it thaws. */
  drawFrozenLevi(this: Game, ctx: CanvasRenderingContext2D): void {
    if (!this.leviLocked() || !this.leviathan) return
    if (!still || !icy) {
      still = blank()
      icy = blank()
      const g = still.getContext("2d")
      const ig = icy.getContext("2d")
      if (!g || !ig) return
      const keep = this.leviArrive
      this.leviArrive = 0
      this.drawLeviathan(g, REST_X, REST_Y, { hurt: false, open: false, jaw: false, cracks: false, shatter: 0.001 })
      this.leviArrive = keep
      ig.drawImage(still, 0, 0)
      ig.globalCompositeOperation = "source-atop"
      ig.fillStyle = "rgba(150, 210, 250, 0.62)"
      ig.fillRect(0, 0, W, H)
      ig.globalCompositeOperation = "source-over"
    }
    const melt = this.leviMelt()
    const t = this.leviArrive
    const surging = t >= 0
    // Dim under the swarm; clearer as the fight comes.
    const show = surging ? 0.75 + melt * 0.25 : 0.5
    ctx.save()
    ctx.imageSmoothingEnabled = false
    const jx = melt > 0.6 ? Math.round(Math.sin(this.time * 50) * (melt - 0.6) * 4) : 0
    ctx.globalAlpha = show * (0.45 + melt * 0.55)
    ctx.drawImage(still, jx, 0)
    ctx.globalAlpha = show * (1 - melt * 0.8)
    ctx.drawImage(icy, jx, 0)
    ctx.globalAlpha = 1
    // The block: a pale, faceted edge, sheen streaks, its underside lit
    // orange by the heat as it melts.
    const { x0, y0, x1, y1 } = BLOCK
    const a = show * (1 - melt * 0.4)
    ctx.fillStyle = `rgba(170, 220, 250, ${0.1 * a})`
    ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
    for (let x = x0; x < x1; x++) {
      const top = y0 + Math.round(Math.abs(Math.sin(x * 0.21)) * 3)
      const bottom = y1 - Math.round(Math.abs(Math.sin(x * 0.17 + 1)) * 4) - (melt > 0 ? Math.round(Math.abs(Math.sin(x * 0.6 + this.time)) * melt * 3) : 0)
      ctx.fillStyle = `rgba(230, 248, 255, ${0.55 * a})`
      ctx.fillRect(x, top, 1, 1)
      ctx.fillStyle = melt > 0 ? `rgba(255, ${Math.round(200 - melt * 80)}, 120, ${0.5 + melt * 0.4})` : `rgba(140, 200, 240, ${0.45 * a})`
      ctx.fillRect(x, bottom, 1, 1)
    }
    for (let y = y0; y < y1; y++) {
      const l = x0 + Math.round(Math.abs(Math.sin(y * 0.23)) * 3)
      ctx.fillStyle = `rgba(230, 248, 255, ${0.45 * a})`
      ctx.fillRect(l, y, 1, 1)
    }
    for (let s = 0; s < 4; s++) {
      ctx.fillStyle = `rgba(240, 250, 255, ${0.12 * a})`
      for (let k = 0; k < 40; k++) ctx.fillRect(x0 + 10 + s * 34 + k, y0 + 4 + k * 1.6, 2, 1)
    }
    if (melt > 0) {
      // The heat glowing up into the ice from below.
      const g = ctx.createLinearGradient(0, y1, 0, y0)
      g.addColorStop(0, `rgba(255, 140, 60, ${0.45 * melt})`)
      g.addColorStop(0.6, `rgba(255, 110, 60, ${0.12 * melt})`)
      g.addColorStop(1, "rgba(255, 110, 60, 0)")
      ctx.fillStyle = g
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0)
      // Cracks spreading up through the ice from below: jagged runs that
      // fork as they go, longer as it melts.
      const cracks = 1 + Math.floor(melt * 7)
      for (let c = 0; c < cracks; c++) {
        const grow = clamp(melt * 1.5 - c * 0.1, 0, 1)
        const paths: [number, number, number, number][] = [[x0 + 14 + ((c * 41) % (x1 - x0 - 28)), y1 - 2, -Math.PI / 2 + (pseudo(c, 1) - 0.5) * 0.8, 1]]
        let budget = Math.round(grow * 70)
        while (paths.length && budget > 0) {
          const [sx, sy, ang, depth] = paths.shift()!
          let x = sx
          let y = sy
          let a = ang
          for (let seg = 0; seg < 6 && budget > 0; seg++) {
            a += (pseudo(c * 7 + seg, depth) - 0.5) * 1.1
            const len = 3 + Math.floor(pseudo(seg, c + depth) * 5)
            for (let i = 0; i < len && budget > 0; i++, budget--) {
              x += Math.cos(a)
              y += Math.sin(a)
              if (y < y0 || x < x0 || x > x1) break
              ctx.fillStyle = "rgba(255, 210, 150, 0.9)"
              ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
              ctx.fillStyle = "rgba(255, 150, 80, 0.35)"
              ctx.fillRect(Math.round(x) + 1, Math.round(y), 1, 1)
            }
            if (depth < 3 && pseudo(seg + 3, c * depth) > 0.6) paths.push([x, y, a + (pseudo(seg, c) > 0.5 ? 0.9 : -0.9), depth + 1])
          }
        }
      }
      // Drips of meltwater falling from its edge.
      for (let d = 0; d < 10; d++) {
        const p = (this.time * (0.8 + (d % 3) * 0.3) + d * 0.37) % 1
        if (p > melt + 0.2) continue
        ctx.fillStyle = "#9ee7ff"
        ctx.fillRect(x0 + 8 + d * 14, Math.round(y1 + p * 30), 1, 2)
      }
    }
    // Its eye: shut, a cold flicker now and then while frozen, opening as
    // it thaws.
    const flicker = !surging && this.leviShadowT >= 0 && this.leviShadowT < 0.5 && Math.floor(this.leviShadowT * 14) % 2 === 0
    if (melt > 0.75 || flicker) {
      const glow = melt > 0.75 ? clamp((melt - 0.75) / 0.25, 0, 1) : 0.5
      ctx.globalAlpha = glow
      ctx.fillStyle = "#9ee7ff"
      ctx.fillRect(EYE_X - 2, EYE_Y - 1, 6, 4)
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(EYE_X, EYE_Y, 2, 2)
      ctx.globalAlpha = 1
    }
    ctx.restore()
    if (surging && t < THAW.burst) this.drawCoreSurge(ctx, t)
  },

  // The surge: the ship red-hot, heat rippling out from it and rising to
  // the ice, and the warning.
  drawCoreSurge(this: Game, ctx: CanvasRenderingContext2D, t: number): void {
    const x = this.player.x
    const y = this.player.y
    if (this.player.alive) {
      for (let r = 0; r < 3; r++) {
        const p = (t * 1.6 + r / 3) % 1
        const rad = 6 + p * 46
        ctx.strokeStyle = `rgba(255, 140, 70, ${(1 - p) * 0.45})`
        ctx.beginPath()
        ctx.ellipse(x, y, rad, rad * 0.6, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
      // Shimmering heat rising toward the ice.
      for (let s = 0; s < 3; s++) {
        const sx = x + (s - 1) * 6
        for (let k = 0; k < 60; k += 2) {
          const yy = y - 10 - k
          if (yy < BLOCK.y1) break
          ctx.fillStyle = `rgba(255, 170, 90, ${0.28 * (1 - k / 60)})`
          ctx.fillRect(Math.round(sx + Math.sin(this.time * 9 + k * 0.3 + s) * 2), Math.round(yy), 1, 1)
        }
      }
    }
    const blink = Math.floor(this.time * 8) % 2 === 0
    this.ink(ctx, "WARNING", W / 2, 120, blink ? "#ff4040" : "#6a2020")
    this.ink(ctx, "CORE SURGE", W / 2, 132, "#ff9060")
    // The heat bar, back in the red.
    const h = clamp(this.coreHeat, 0, 1)
    const bx = W / 2 - 20
    ctx.fillStyle = "#10141c"
    ctx.fillRect(bx - 1, 140, 42, 5)
    for (let i = 0; i < 40; i++) {
      if (i / 39 > h) break
      ctx.fillStyle = i > 29 ? "#ff4030" : i > 19 ? "#ff9040" : i > 9 ? "#ffd060" : "#7ee0ff"
      ctx.fillRect(bx + i, 141, 1, 3)
    }
  },
}

export type LeviThawMethods = typeof leviThawMethods
