import type { Game } from "@/game/engine"
import { type Enemy, H, W, clamp, easeInOut, lerp } from "./shared"

// The phoenix (the final boss, stage 35): how it is drawn so it looks alive,
// and its rebirth: the first time its health runs out it burns, collapses
// into an ember egg and is reborn white-gold for a second, fiercer phase.
// These are methods of Game; engine.ts attaches them to Game.prototype.

// Its health in each life.
export const PHOENIX_LIFE = 44
// The rebirth, in seconds: it burns, collapses into an egg, the egg beats
// and cracks, and it bursts out reborn.
const BURN = 0.9
const COLLAPSE = 1.4
const CRACK = 2.8
export const REBIRTH = 3.6
// Where the egg forms.
const NEST = { x: W / 2, y: 82 }
// One flap of its wings, in seconds.
const FLAP = 0.95
// Its flame tail starts at this row of the picture.
const TAIL = 76

// Scratch canvases: the bird as drawn this frame, and its silhouette.
let art: HTMLCanvasElement | null = null
let sil: HTMLCanvasElement | null = null
const PAD = 4
function scratch(c: HTMLCanvasElement | null, w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null
  const canvas = c ?? document.createElement("canvas")
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  return canvas
}

export const phoenixMethods = {
  // Where it is in its wingbeat (0..1), and how far its body rises with it.
  phoenixFlap(this: Game): { phase: number; up: boolean; bob: number } {
    const phase = (this.phoenixClock % FLAP) / FLAP
    return { phase, up: phase >= 0.45 && phase < 0.8, bob: Math.round(Math.sin(phase * Math.PI * 2) * 2) }
  },

  /* Draws the phoenix picture so it stands out and looks alive: its flame tail
     ripples, a dark outline keeps it clear of the sun behind it, a hit gives a
     brief warm flash, and once reborn it burns white-gold. */
  drawPhoenixBody(
    this: Game,
    ctx: CanvasRenderingContext2D,
    spr: HTMLCanvasElement,
    x: number,
    y: number,
    flash: boolean,
    alpha = 1,
  ): void {
    const w = spr.width + PAD * 2
    const h = spr.height + PAD * 2
    art = scratch(art, w, h)
    sil = scratch(sil, w, h)
    const a = art?.getContext("2d")
    const s = sil?.getContext("2d")
    if (!art || !sil || !a || !s) {
      ctx.drawImage(spr, x, y)
      return
    }
    a.imageSmoothingEnabled = false
    a.globalCompositeOperation = "source-over"
    a.clearRect(0, 0, w, h)
    const t = this.phoenixClock
    for (let r = 0; r < spr.height; r++) {
      // The tail feathers ripple like flames, more towards their tips.
      const reach = r < TAIL ? 0 : (r - TAIL) / (spr.height - TAIL)
      const dx = Math.round(Math.sin(t * 5 - r * 0.28) * reach * 1.8)
      a.drawImage(spr, 0, r, spr.width, 1, PAD + dx, PAD + r, spr.width, 1)
    }
    if (this.phoenixReborn) {
      // Reborn: its fire burns hotter, shifting from red towards gold.
      a.globalCompositeOperation = "source-atop"
      a.fillStyle = "rgba(255, 200, 60, 0.32)"
      a.fillRect(0, 0, w, h)
      a.globalCompositeOperation = "source-over"
    }
    if (flash) {
      a.globalCompositeOperation = "source-atop"
      a.fillStyle = "rgba(255, 236, 170, 0.22)"
      a.fillRect(0, 0, w, h)
      a.globalCompositeOperation = "source-over"
    }
    s.globalCompositeOperation = "copy"
    s.drawImage(art, 0, 0)
    s.globalCompositeOperation = "source-in"
    s.fillStyle = this.phoenixReborn ? "#3a1a04" : "#1a0402"
    s.fillRect(0, 0, w, h)
    s.globalCompositeOperation = "source-over"
    const was = ctx.globalAlpha
    if (this.phoenixReborn) {
      const pulse = 0.8 + 0.2 * Math.sin(t * 6)
      this.phoenixGlow(ctx, x + spr.width / 2, y + spr.height * 0.42, 60, 0.26 * alpha * pulse, true)
    }
    ctx.globalAlpha = was * alpha * 0.5
    for (const [ox, oy] of [
      [-2, 0],
      [2, 0],
      [0, -2],
      [0, 2],
    ])
      ctx.drawImage(sil, x - PAD + ox!, y - PAD + oy!)
    ctx.globalAlpha = was * alpha
    for (const [ox, oy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ])
      ctx.drawImage(sil, x - PAD + ox!, y - PAD + oy!)
    ctx.drawImage(art, x - PAD, y - PAD)
    ctx.globalAlpha = was
  },

  /* Flames licking up off its feather tips, and embers drifting down from its
     tail. */
  drawPhoenixFlames(
    this: Game,
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    tips: { x: number; y: number; dx: number; dy: number; len: number; hot: boolean; seed: number }[],
  ): void {
    const t = this.phoenixClock
    const reborn = this.phoenixReborn
    tips.forEach((tip, i) => {
      if (i % 3 !== 0 && !tip.hot) return
      const life = (t * 1.8 + tip.seed) % 1
      const px = x + tip.x + tip.dx * life * 4 + Math.sin(t * 9 + tip.seed * 7) * 0.8
      const py = y + tip.y + tip.dy * life * 4 - life * 6
      const r = (1 - life) * (tip.hot ? 2.6 : 1.8)
      if (r <= 0.3) return
      this.phoenixGlow(ctx, px, py, r * 2.2, (1 - life) * 0.8, reborn)
    })
    for (let i = 0; i < 10; i++) {
      const life = (t * 0.6 + i * 0.097) % 1
      const n = Math.floor(t * 0.6 + i * 0.097)
      const ex = x + 60 + (((n * 37 + i * 53) % 100) / 100 - 0.5) * 44 + Math.sin(t * 2 + i) * 3
      const ey = y + 96 + life * 46
      if (ey > H - 20) continue
      ctx.globalAlpha = (1 - life) * 0.9
      ctx.fillStyle = reborn ? (life < 0.4 ? "#ffffff" : "#ffe9a0") : life < 0.4 ? "#ffd24a" : "#ff6a18"
      ctx.fillRect(Math.round(ex), Math.round(ey), 1, 1)
    }
    ctx.globalAlpha = 1
  },

  // A soft round glow: gold-white at its heart fading out through flame (white-gold once reborn).
  phoenixGlow(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, white = false): void {
    if (r <= 0 || a <= 0) return
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, `rgba(255, 255, 240, ${a})`)
    g.addColorStop(0.35, white ? `rgba(255, 236, 160, ${a * 0.8})` : `rgba(255, 196, 64, ${a * 0.8})`)
    g.addColorStop(1, white ? "rgba(255, 210, 120, 0)" : "rgba(255, 90, 20, 0)")
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(x, y, r, 0, Math.PI * 2)
    ctx.fill()
  },

  // Its health has run out for the first time: it begins to burn.
  startPhoenixRebirth(this: Game, e: Enemy): void {
    this.phoenixRebirth = 0
    this.phoenixRebirthFrom = { x: e.x, y: e.y }
    e.hp = 0
    e.hurt = 0
    e.open = false
    for (const b of this.bullets) if (!b.friendly) b.alive = false
    this.bossFlash = Math.max(this.bossFlash, 0.4)
    this.hitstop = Math.max(this.hitstop, 0.2)
    this.bump(0.8)
    this.sfx.screech()
    this.sfx.finalHit()
    this.sfx.pulseMusic(0.35, REBIRTH)
    this.say(`[BOSS] Phoenix rebirth`)
  },

  /* The rebirth, step by step. It drifts to the middle while it burns, sits
     there as an egg, and is reborn with full health, fiercer than before. */
  tickPhoenixRebirth(this: Game, e: Enemy, dt: number): void {
    const before = this.phoenixRebirth
    const t = (this.phoenixRebirth += dt)
    const from = this.phoenixRebirthFrom
    const d = easeInOut(clamp(t / COLLAPSE, 0, 1))
    e.x = lerp(from.x, NEST.x, d)
    e.y = lerp(from.y, NEST.y, d)
    e.hurt = 0
    e.open = false
    this.bossPose = "idle"
    this.bossX = e.x
    this.bossY = e.y
    const crossed = (at: number) => before < at && t >= at
    if (crossed(BURN)) {
      this.sfx.explode(true)
      this.burst(e.x, e.y, "#ffb000", 12)
      this.bump(0.5)
    }
    if (t > COLLAPSE && t < CRACK && Math.floor(t / 0.55) !== Math.floor(before / 0.55)) this.sfx.finalHit()
    if (crossed(CRACK)) {
      this.sfx.finalArrive()
      this.bump(1)
      this.bossFlash = 0.5
      this.burst(e.x, e.y, "#fff6d2", 16)
    }
    if (t < REBIRTH) return
    this.phoenixRebirth = -1
    this.phoenixReborn = true
    e.hp = e.hpMax
    e.x = NEST.x
    e.y = NEST.y
    this.bossTier = 1
    this.bossAct = "center"
    this.bossActT = 0.6
    this.bossActDur = 0.6
    this.sfx.screech()
    this.popup(W / 2, 64, "REBORN", "#fff6d2")
    this.say(`[BOSS] Phoenix reborn`)
  },

  /* Draws the rebirth: the bird burning away, an egg of embers forming and
     beating like a heart as cracks of light spread over it, then bursting. */
  drawPhoenixRebirth(this: Game, ctx: CanvasRenderingContext2D, e: Enemy): void {
    const t = this.phoenixRebirth
    const base = this.phoenix
    const clock = this.phoenixClock
    // The bird, burning away.
    if (base && t < COLLAPSE) {
      const sheet = this.trimPhoenixSkirt(base)
      const fade = 1 - clamp((t - BURN * 0.6) / (COLLAPSE - BURN * 0.6), 0, 1)
      const x = Math.round(e.x - base.width / 2)
      const y = Math.round(e.y - base.height / 2)
      this.drawPhoenixBody(ctx, sheet.canvas, x, y, false, fade)
      // Flames engulf it.
      const fire = clamp(t / BURN, 0, 1)
      for (let i = 0; i < 26; i++) {
        const life = (clock * 2.2 + i * 0.137) % 1
        const px = e.x + Math.sin(i * 2.4) * 50 * (1 - life * 0.3) * (0.4 + fire * 0.6)
        const py = e.y + 30 - ((i * 7) % 60) - life * 26
        this.phoenixGlow(ctx, px, py, (1 - life) * 7 * fire + 1, (1 - life) * 0.85 * fire)
      }
    }
    // The egg of embers.
    const grow = clamp((t - BURN) / (COLLAPSE - BURN), 0, 1)
    if (grow <= 0) return
    const burst = clamp((t - CRACK) / (REBIRTH - CRACK), 0, 1)
    const beat = t > COLLAPSE && t < CRACK ? Math.max(0, Math.sin(((t - COLLAPSE) / 0.55) * Math.PI * 2)) : 0
    const rx = 9 * easeInOut(grow) + beat * 1.2
    const ry = 12 * easeInOut(grow) + beat * 1.5
    if (burst < 1) {
      ctx.save()
      ctx.globalAlpha = 1 - burst
      this.phoenixGlow(ctx, e.x, e.y, ry * 2.6 + beat * 6, 0.5 + beat * 0.3)
      const shell = ctx.createRadialGradient(e.x - rx * 0.3, e.y - ry * 0.4, 1, e.x, e.y, ry)
      shell.addColorStop(0, "#ffe9a0")
      shell.addColorStop(0.45, "#ff8a2a")
      shell.addColorStop(1, "#7a1a06")
      ctx.fillStyle = shell
      ctx.beginPath()
      ctx.ellipse(e.x, e.y, rx, ry, 0, 0, Math.PI * 2)
      ctx.fill()
      // Cracks of light spreading over the shell as it gets ready to hatch.
      const cracks = clamp((t - COLLAPSE) / (CRACK - COLLAPSE), 0, 1)
      if (cracks > 0) {
        ctx.strokeStyle = `rgba(255, 255, 235, ${0.5 + 0.5 * cracks})`
        ctx.lineWidth = 1
        ctx.beginPath()
        for (let i = 0; i < 5; i++) {
          const a = (Math.PI * 2 * i) / 5 + 0.4
          ctx.moveTo(e.x, e.y)
          let px = e.x
          let py = e.y
          for (let j = 1; j <= 3; j++) {
            if (j / 3 > cracks) break
            px = e.x + Math.cos(a + (j % 2 ? 0.35 : -0.3)) * rx * (j / 3)
            py = e.y + Math.sin(a + (j % 2 ? 0.35 : -0.3)) * ry * (j / 3)
            ctx.lineTo(px, py)
          }
        }
        ctx.stroke()
      }
      ctx.restore()
    }
    // Embers spiralling in while it forms and beats.
    if (t < CRACK) {
      for (let i = 0; i < 12; i++) {
        const f = (clock * 1.4 + i / 12) % 1
        const a = (Math.PI * 2 * i) / 12 + clock * 2 + f * 2.5
        const d = (1 - f) * 40 + ry
        ctx.fillStyle = `rgba(255, ${i % 2 ? 214 : 150}, 80, ${0.3 + 0.7 * f})`
        ctx.fillRect(Math.round(e.x + Math.cos(a) * d), Math.round(e.y + Math.sin(a) * d * 0.8), 1, 1)
      }
    }
    // It hatches: a flash, a ring of fire, and the reborn phoenix unfurling.
    if (burst > 0) {
      this.phoenixGlow(ctx, e.x, e.y, 20 + burst * 90, 0.9 * (1 - burst), true)
      ctx.strokeStyle = `rgba(255, 246, 210, ${0.9 * (1 - burst)})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(e.x, e.y, 8 + burst * 70, 0, Math.PI * 2)
      ctx.stroke()
      const up = this.phoenixUp ?? base
      if (up) {
        const sheet = this.trimPhoenixSkirt(up)
        const scale = 0.55 + 0.45 * easeInOut(burst)
        const was = this.phoenixReborn
        this.phoenixReborn = true
        ctx.save()
        ctx.translate(e.x, e.y)
        ctx.scale(scale, scale)
        this.drawPhoenixBody(ctx, sheet.canvas, -up.width / 2, -up.height / 2, false, burst)
        ctx.restore()
        this.phoenixReborn = was
      }
    }
  },

  // A dim veil over the giant sun while the phoenix fights, so the bird stands out.
  drawPhoenixVeil(this: Game, ctx: CanvasRenderingContext2D): void {
    if (!this.isFinalStage() || this.wave !== "boss") return
    const on = this.bossEntered ? 1 : 0
    if (!on) return
    ctx.fillStyle = "rgba(14, 2, 0, 0.38)"
    ctx.fillRect(0, 16, W, H - 32)
  },
}

export type PhoenixMethods = typeof phoenixMethods
