import type { Game } from "@/game/engine"
import { H, W, clamp } from "./shared"

/* Stage 25: the Leviathan, frozen.
   All through the stage it lies sealed in an iceberg under the frozen sea,
   still, eyes shut, now and then twitching. When the swarm is beaten the
   power source surges one last time (WARNING / CORE SURGE): the ship glows
   red-hot, steams, and sends out waves of heat. The heat reaches the ice: it
   glows orange, cracks fork up through it, meltwater runs, the eye opens;
   light blazes out through the cracks, and the iceberg explodes, its
   pieces flying out over the screen and tumbling away, as the Leviathan
   roars free. Where it lay, the sea is broken open for a moment: dark water
   with bits of ice bobbing in it, drifting down and fading. (With reduced motion it swims in as
   before.) */

// Its arrival when it thaws, in seconds: the surge, the melt, the light
// blazing through the cracks, the burst.
export const THAW = { melt: 1.4, blaze: 3.8, burst: 4.4, end: 5.8 }
// Where it rests (as in leviathan.ts).
const REST_X = 112
const REST_Y = 48
// The iceberg round it: a rough, cut outline.
const BERG: [number, number][] = [
  [18, 22], [40, 13], [70, 16], [96, 11], [128, 15], [152, 24], [158, 50], [154, 78],
  [146, 100], [118, 106], [86, 102], [58, 107], [30, 100], [12, 82], [8, 52],
]
const BOTTOM = 107
// The middle of the burst (the Leviathan's chest).
const CX = REST_X - 30
const CY = REST_Y + 14
// Its eye, on screen, as it lies there.
const EYE_X = REST_X - 15
const EYE_Y = REST_Y - 5
// Its pieces: how big they are, and how long they fly.
const SHARD = 8
const SHARD_LIFE = 2.2
// How long the open water lasts where it broke out before it's gone.
const HOLE_LIFE = 3.5

export type ThawShard = { sx: number; sy: number; size: number; x: number; y: number; vx: number; vy: number; a: number; spin: number; t: number }

// A fixed random number from 0 to 1 for a pair of numbers.
function pseudo(a: number, b: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
  return v - Math.floor(v)
}

function bergPath(ctx: CanvasRenderingContext2D, scale = 1): void {
  ctx.beginPath()
  BERG.forEach(([x, y], i) => {
    const px = CX + (x - CX) * scale
    const py = CY + (y - CY) * scale
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  })
  ctx.closePath()
}

// It drawn still once, an icy copy of it, and the iceberg as it bursts.
let still: HTMLCanvasElement | null = null
let icy: HTMLCanvasElement | null = null
let burstArt: HTMLCanvasElement | null = null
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
      this.leviFreed = false
    }
    if (crossed(THAW.melt)) this.sfx.leviRumble(THAW.burst - THAW.melt)
    for (const at of [2.1, 2.9, 3.4, 3.9, 4.15]) if (crossed(at)) this.sfx.leviCrackle()
    if (crossed(3.0)) this.sfx.leviGroan()
    if (crossed(THAW.blaze)) this.sfx.charge()
    if (t > THAW.melt && t < THAW.burst) this.bump(0.02 + this.leviMelt() * 0.08 + (t > THAW.blaze ? 0.12 : 0))
    // Meltwater and steam off the iceberg.
    if (t > THAW.melt && t < THAW.burst && Math.random() < dt * 30 * this.leviMelt()) {
      this.mote(24 + Math.random() * 120, BOTTOM - 4, Math.random() < 0.5 ? "#9ee7ff" : "#e4f6ff", 0.6)
    }
    if (crossed(THAW.burst)) this.burstBerg()
  },

  /* The iceberg explodes: it's cut into pieces that fly out from its middle,
     spinning, and tumble away; a white flash, rings of force, a cloud of
     frost, the ground shaking. */
  burstBerg(this: Game): void {
    this.leviFreed = true
    this.thawBurstAt = this.time
    this.sfx.icefallCrash()
    this.sfx.leviShatterSound()
    this.sfx.explode(true)
    this.bump(1)
    this.hitstop = Math.max(this.hitstop, 0.16)
    this.bossFlash = 0.25
    this.thawShards = []
    burstArt = burstArt ?? blank()
    const g = burstArt.getContext("2d")
    if (!g) return
    g.clearRect(0, 0, W, H)
    this.paintBerg(g, 1, 1, 0, true)
    const data = g.getImageData(0, 0, W, H).data
    for (let sy = 8; sy < BOTTOM + 4; sy += SHARD) {
      for (let sx = 0; sx < W; sx += SHARD) {
        let solid = 0
        for (let y = sy; y < sy + SHARD; y += 2) for (let x = sx; x < sx + SHARD; x += 2) if ((data[(y * W + x) * 4 + 3] ?? 0) > 40) solid++
        if (solid < 4) continue
        // Some pieces stay together as bigger chunks.
        const big = pseudo(sx, sy) > 0.8 && sx + SHARD * 2 <= W
        const size = big ? SHARD * 2 : SHARD
        if (big && (sx / SHARD) % 2 === 1) continue
        const mx = sx + size / 2
        const my = sy + size / 2
        const a = Math.atan2(my - CY, mx - CX)
        const d = Math.hypot(mx - CX, my - CY)
        const speed = (60 + Math.random() * 140) * (big ? 0.7 : 1) * (0.6 + Math.min(1, d / 60) * 0.6)
        this.thawShards.push({ sx, sy, size, x: mx, y: my, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed - 40 - Math.random() * 40, a: 0, spin: (Math.random() - 0.5) * (big ? 6 : 14), t: Math.random() * -0.06 })
      }
    }
    for (let i = 0; i < 4; i++) {
      this.burst(CX + (Math.random() - 0.5) * 60, CY + (Math.random() - 0.5) * 40, "#ffffff", 10)
      this.burst(CX + (Math.random() - 0.5) * 80, CY + (Math.random() - 0.5) * 50, "#9ee7ff", 10)
    }
  },

  // The iceberg's pieces flying (every frame, through the fight's start).
  tickThawShards(this: Game, dt: number): void {
    if (!this.thawShards.length) return
    for (const p of this.thawShards) {
      p.t += dt
      if (p.t < 0) continue
      p.vy += 150 * dt
      p.vx *= 1 - dt * 0.6
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.a += p.spin * dt
    }
    this.thawShards = this.thawShards.filter((p) => p.t < SHARD_LIFE && p.y < H + 20)
    if (!this.leviThaws()) this.thawShards = []
  },

  /* The iceberg itself, drawn into `ctx`: the Leviathan inside (icy, dim),
     the ice's tint, cut faces, sheen, trapped bubbles, its edge, and as it
     melts the orange glow, forking cracks and the light blazing through.
     `show`: how strongly (dim under the swarm). */
  paintBerg(this: Game, ctx: CanvasRenderingContext2D, show: number, meltNow: number, jx: number, still_ = false): void {
    let melt = meltNow
    if (!still || !icy) return
    const t = this.leviArrive
    // (`still_`: just the ice, plain, for the pieces it bursts into.)
    if (still_) melt = 0
    const blaze = !still_ && t >= THAW.blaze ? clamp((t - THAW.blaze) / (THAW.burst - THAW.blaze), 0, 1) : 0
    ctx.save()
    ctx.imageSmoothingEnabled = false
    ctx.translate(jx, 0)
    bergPath(ctx)
    ctx.save()
    ctx.clip()
    // Inside: the dark water behind it, then it, frozen.
    if (still_) {
      const ice = ctx.createLinearGradient(0, 10, W, BOTTOM)
      ice.addColorStop(0, "rgba(214, 240, 255, 0.85)")
      ice.addColorStop(0.5, "rgba(120, 186, 236, 0.75)")
      ice.addColorStop(1, "rgba(60, 120, 190, 0.8)")
      ctx.fillStyle = ice
      ctx.fillRect(0, 0, W, BOTTOM + 2)
    } else {
      ctx.fillStyle = `rgba(8, 24, 52, ${0.35 * show})`
      ctx.fillRect(0, 0, W, BOTTOM + 2)
      ctx.globalAlpha = show * (0.45 + melt * 0.55)
      ctx.drawImage(still, 0, 0)
      ctx.globalAlpha = show * (1 - melt * 0.8)
      ctx.drawImage(icy, 0, 0)
      ctx.globalAlpha = 1
      ctx.fillStyle = `rgba(170, 225, 252, ${0.14 * show})`
      ctx.fillRect(0, 0, W, BOTTOM + 2)
    }
    // Cut faces: soft lines from a point inside to each corner, and broad
    // diagonal sheens.
    ctx.strokeStyle = `rgba(230, 248, 255, ${(still_ ? 0.6 : 0.16) * show})`
    for (const [x, y] of BERG) {
      ctx.beginPath()
      ctx.moveTo(CX + 6, CY - 8)
      ctx.lineTo(x, y)
      ctx.stroke()
    }
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = `rgba(240, 250, 255, ${0.09 * show})`
      ctx.beginPath()
      const x = 20 + k * 38
      ctx.moveTo(x, 10)
      ctx.lineTo(x + 10, 10)
      ctx.lineTo(x + 58, BOTTOM)
      ctx.lineTo(x + 48, BOTTOM)
      ctx.closePath()
      ctx.fill()
    }
    // Bubbles trapped in the ice.
    for (let i = 0; i < 26; i++) {
      const bx = 14 + pseudo(i, 1) * 140
      const by = 18 + pseudo(i, 2) * 84
      ctx.fillStyle = `rgba(220, 244, 255, ${0.35 * show})`
      ctx.fillRect(Math.round(bx), Math.round(by), 1, 1)
      if (i % 4 === 0) ctx.fillRect(Math.round(bx) + 1, Math.round(by) - 1, 1, 1)
    }
    if (melt > 0) {
      // The heat glowing up into the ice from below.
      // (Only low down, so the ice stays icy as it cracks.)
      const g = ctx.createLinearGradient(0, BOTTOM, 0, BOTTOM - 40)
      g.addColorStop(0, `rgba(255, 140, 60, ${0.35 * melt * (1 - blaze)})`)
      g.addColorStop(1, "rgba(255, 110, 60, 0)")
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, BOTTOM + 2)
      // Cracks forking up through it, more as it melts; at the end, they
      // race all over it.
      const cracks = 1 + Math.floor(melt * 7) + Math.floor(blaze * 6)
      for (let c = 0; c < cracks; c++) {
        const grow = clamp(melt * 1.5 - c * 0.1, 0, 1) + blaze
        const paths: [number, number, number, number][] = [[18 + ((c * 41) % 128), BOTTOM - 4, -Math.PI / 2 + (pseudo(c, 1) - 0.5) * 0.9, 1]]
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
              if (y < 8) break
              ctx.fillStyle = blaze > 0 ? "#ffffff" : "#e8f8ff"
              ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
              ctx.fillStyle = `rgba(120, 220, 255, ${0.4 + blaze * 0.4})`
              ctx.fillRect(Math.round(x) + 1, Math.round(y), 1, 1)
              if (blaze > 0) ctx.fillRect(Math.round(x) - 1, Math.round(y), 1, 1)
            }
            if (depth < 3 && pseudo(seg + 3, c * depth) > 0.6) paths.push([x, y, a + (pseudo(seg, c) > 0.5 ? 0.9 : -0.9), depth + 1])
          }
        }
      }
      // The light blazing white through it just before it goes.
      if (blaze > 0) {
        ctx.fillStyle = `rgba(226, 246, 255, ${blaze * 0.45})`
        ctx.fillRect(0, 0, W, BOTTOM + 2)
      }
    }
    ctx.restore()
    // Its edge: bright where it faces the light (top left), the bottom glowing
    // orange as it melts.
    for (let i = 0; i < BERG.length; i++) {
      const [ax, ay] = BERG[i]!
      const [bx, by] = BERG[(i + 1) % BERG.length]!
      const nx = by - ay
      const ny = -(bx - ax)
      const lit = (-nx - ny) / Math.hypot(nx, ny)
      const bottom = ay > 80 && by > 80
      ctx.strokeStyle = bottom && melt > 0 ? `rgba(255, ${Math.round(200 - melt * 80)}, 120, ${0.6 + melt * 0.4})` : `rgba(${lit > 0 ? "236, 250, 255" : "120, 180, 225"}, ${(0.45 + Math.max(0, lit) * 0.4) * show})`
      ctx.beginPath()
      ctx.moveTo(ax + 0.5, ay + 0.5)
      ctx.lineTo(bx + 0.5, by + 0.5)
      ctx.stroke()
    }
    if (!still_ && melt > 0) {
      // Drips of meltwater falling from its underside.
      for (let d = 0; d < 10; d++) {
        const p = (this.time * (0.8 + (d % 3) * 0.3) + d * 0.37) % 1
        if (p > melt + 0.2) continue
        ctx.fillStyle = "#9ee7ff"
        ctx.fillRect(30 + d * 12, Math.round(BOTTOM - 2 + p * 30), 1, 2)
      }
    }
    // Its eye: a cold flicker now and then while frozen, opening as it
    // thaws.
    const flicker = t < 0 && this.leviShadowT >= 0 && this.leviShadowT < 0.5 && Math.floor(this.leviShadowT * 14) % 2 === 0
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
  },

  /* Under the swarm: the frozen Leviathan in its iceberg (dim), the surge
     and melt as it thaws; and after it's out, the sea broken open where it
     lay. */
  drawFrozenLevi(this: Game, ctx: CanvasRenderingContext2D): void {
    if (!this.leviathan || !this.leviThaws()) return
    if (!this.leviLocked()) {
      if (this.leviFreed && this.wave === "boss" && this.mode === "playing" && this.thawBurstAt >= 0 && this.time - this.thawBurstAt < HOLE_LIFE) this.drawBrokenSea(ctx)
      return
    }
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
    const show = surging ? 0.75 + melt * 0.25 : 0.55
    const jx = melt > 0.5 ? Math.round(Math.sin(this.time * 50) * (melt - 0.5) * 4) : 0
    this.paintBerg(ctx, show, melt, jx)
    if (surging && t < THAW.burst) this.drawCoreSurge(ctx, t)
  },

  // Where it broke out: dark open water in the ice, broken edges, bits of
  // ice bobbing, light rippling on it.
  drawBrokenSea(this: Game, ctx: CanvasRenderingContext2D): void {
    // It drifts down with the sea and freezes over again, fading.
    const age = this.time - this.thawBurstAt
    ctx.save()
    ctx.globalAlpha = clamp((HOLE_LIFE - age) / 1.5, 0, 1)
    ctx.translate(0, Math.round(age * 5))
    bergPath(ctx, 0.82)
    ctx.clip()
    const g = ctx.createRadialGradient(CX, CY, 6, CX, CY, 80)
    g.addColorStop(0, "rgba(1, 4, 12, 0.85)")
    g.addColorStop(1, "rgba(4, 14, 32, 0.7)")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
    for (let i = 0; i < 8; i++) {
      const y = 20 + i * 11 + Math.sin(this.time * 1.2 + i) * 2
      ctx.fillStyle = "rgba(90, 160, 220, 0.12)"
      ctx.fillRect(Math.round(20 + ((i * 29 + this.time * 6) % 120)), Math.round(y), 10 + (i % 3) * 4, 1)
    }
    for (let i = 0; i < 14; i++) {
      const x = 20 + pseudo(i, 4) * 124 + Math.sin(this.time * 0.7 + i) * 1.5
      const y = 22 + pseudo(i, 5) * 76 + Math.sin(this.time * 1.3 + i * 2) * 1
      const s = 2 + Math.floor(pseudo(i, 6) * 4)
      ctx.fillStyle = "#3a6a9a"
      ctx.fillRect(Math.round(x), Math.round(y) + 1, s, 1)
      ctx.fillStyle = "#a8d8f4"
      ctx.fillRect(Math.round(x), Math.round(y), s, 1)
      ctx.fillStyle = "#e4f6ff"
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
    }
    ctx.restore()
    // The broken edge.
    ctx.save()
    ctx.globalAlpha = clamp((HOLE_LIFE - age) / 1.5, 0, 1)
    ctx.translate(0, Math.round(age * 5))
    bergPath(ctx, 0.82)
    ctx.strokeStyle = "rgba(200, 236, 255, 0.7)"
    ctx.stroke()
    ctx.restore()
  },

  /* In front of everything: the iceberg's pieces flying, the flash, rings of
     force and a cloud of frost. */
  drawThawFx(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.thawBurstAt < 0 || !this.leviThaws()) return
    const f = this.time - this.thawBurstAt
    if (f > SHARD_LIFE + 0.2) return
    // Frost cloud.
    if (f < 1.2) {
      const r = 20 + f * 120
      const g = ctx.createRadialGradient(CX, CY, 4, CX, CY, r)
      g.addColorStop(0, `rgba(240, 250, 255, ${0.5 * (1 - f / 1.2)})`)
      g.addColorStop(1, "rgba(240, 250, 255, 0)")
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, H)
    }
    // Rings of force.
    for (let k = 0; k < 3; k++) {
      const p = f - k * 0.12
      if (p < 0 || p > 0.6) continue
      const r = 10 + p * 260
      ctx.strokeStyle = `rgba(216, 244, 255, ${(1 - p / 0.6) * 0.9})`
      ctx.lineWidth = 3 - k
      ctx.beginPath()
      ctx.ellipse(CX, CY, r, r * 0.7, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.lineWidth = 1
    // The pieces.
    if (burstArt) {
      ctx.save()
      ctx.imageSmoothingEnabled = false
      for (const p of this.thawShards) {
        if (p.t < 0) continue
        ctx.globalAlpha = clamp((SHARD_LIFE - p.t) / 0.6, 0, 1)
        ctx.save()
        ctx.translate(Math.round(p.x), Math.round(p.y))
        ctx.rotate(p.a)
        ctx.drawImage(burstArt, p.sx, p.sy, p.size, p.size, -p.size / 2, -p.size / 2, p.size, p.size)
        // A bright edge on each piece.
        ctx.fillStyle = "rgba(240, 250, 255, 0.8)"
        ctx.fillRect(-p.size / 2, -p.size / 2, p.size, 1)
        ctx.restore()
      }
      ctx.restore()
    }
    // The flash.
    if (f < 0.22) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.75 * (1 - f / 0.22)})`
      ctx.fillRect(0, 16, W, H - 32)
    }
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
          if (yy < BOTTOM) break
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
