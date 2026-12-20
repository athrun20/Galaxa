import type { Game } from "@/game/engine"
import { SOLAR_HORIZON, horizonAt } from "@/game/solar-scene"
import { type Bullet, type Enemy, H, W, clamp, easeInOut, lerp } from "./shared"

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
export const REBIRTH = 4.2
// The deadly part of the pillar, as a share of its full width (its soft,
// flickering edges are safe).
const PILLAR_HIT = 0.82
// When, after the egg cracks, the reborn bird spreads its wings and cries.
const SPREAD = 0.42
// Its entrance: the sun's surface boils under its nest, a pillar of fire
// erupts, an ember rides up inside it and swells, and ignites into the
// phoenix, which spreads its wings with a cry.
export const PHOENIX_ARRIVE = 3.5
const BOIL = 1.0
const EMBER_UP = 1.5
const IGNITE = 1.9
const FORMED = 2.95
// Its final defeat: a last cry, then it plunges into the sun and is
// swallowed in a great splash of fire, the sun goes quiet, and the screen
// fades out into the victory scene.
export const PHOENIX_FALL = 4.6
export const PHOENIX_BURST = 0.9
export const PHOENIX_IMPACT = 1.75
// Below this share of its health in its second life, it makes its last stand.
const LAST_STAND = 0.3
// The feather rain: when in its act it falls, and half the safe gap's width.
const RAIN_START = 0.22
const RAIN_END = 0.84
const RAIN_GAP = 15
// Where the egg forms.
const NEST = { x: W / 2, y: 82 }
// The floor row the player flies along.
const FLOOR = H - 18
// The fire breath: how wide the stream is at the beak and at the floor.
const BREATH_NEAR = 3
const BREATH_FAR = 12
// One flap of its wings, in seconds.
const FLAP = 0.95
// Its flame tail starts at this row of the picture.
const TAIL = 76

// How far its wingtips sweep up and down in a wingbeat, and how wide its
// body is (the part that doesn't bend), in pixels.
const WING_SWEEP = 14
const SHOULDER = 13

// Scratch canvases: the bird as drawn this frame (before and after its wings
// bend), and its silhouette.
let rip: HTMLCanvasElement | null = null
let art: HTMLCanvasElement | null = null
let sil: HTMLCanvasElement | null = null
const PAD = 13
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
  // `lift` runs from 1 (wings raised high) to -1 (wings swept down): a quick,
  // strong downstroke, then a slower recovery back up.
  phoenixFlap(this: Game): { phase: number; up: boolean; bob: number; lift: number } {
    const phase = (this.phoenixWingT % FLAP) / FLAP
    const lift = phase < 0.38 ? Math.cos((Math.PI * phase) / 0.38) : -Math.cos((Math.PI * (phase - 0.38)) / 0.62)
    // The downstroke lifts its body; it sinks a little as the wings rise again.
    return { phase, up: lift > 0.55, bob: Math.round(lift * 3), lift }
  },

  // Where a column of the picture ends up across as the wings spread and fold.
  phoenixWingX(this: Game, col: number, lift: number): number {
    const off = col - 60
    if (Math.abs(off) <= SHOULDER) return col
    return 60 + Math.sign(off) * (SHOULDER + (Math.abs(off) - SHOULDER) * (1 + 0.07 * lift))
  },

  // How far a column of the picture moves up (negative) or down as the wings
  // bend from the shoulder: nothing at the body, most at the wingtips.
  phoenixWingDy(this: Game, col: number, lift: number): number {
    if (!lift) return 0
    const d = Math.abs(col + 0.5 - 60) - SHOULDER
    if (d <= 0) return 0
    return -lift * WING_SWEEP * Math.pow(Math.min(1, d / (60 - SHOULDER)), 1.35)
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
    lift = 0,
  ): void {
    const w = spr.width + PAD * 2
    const h = spr.height + PAD * 2
    rip = scratch(rip, w, h)
    art = scratch(art, w, h)
    sil = scratch(sil, w, h)
    const q = rip?.getContext("2d")
    const a = art?.getContext("2d")
    const s = sil?.getContext("2d")
    if (!rip || !art || !sil || !q || !a || !s) {
      ctx.drawImage(spr, x, y)
      return
    }
    q.imageSmoothingEnabled = false
    q.clearRect(0, 0, w, h)
    a.imageSmoothingEnabled = false
    a.globalCompositeOperation = "source-over"
    a.clearRect(0, 0, w, h)
    const t = this.phoenixClock
    const rows = lift ? q : a
    for (let r = 0; r < spr.height; r++) {
      // The tail feathers ripple like flames, more towards their tips.
      const reach = r < TAIL ? 0 : (r - TAIL) / (spr.height - TAIL)
      const dx = Math.round(Math.sin(t * 5 - r * 0.28) * reach * 1.8)
      rows.drawImage(spr, 0, r, spr.width, 1, PAD + dx, PAD + r, spr.width, 1)
    }
    if (lift) {
      // The wings beat: each column bends up or down from the shoulder, and the
      // wings spread wide at the top of the beat and fold in a little at the bottom.
      const spread = 1 + 0.07 * lift
      const mid = PAD + 60
      for (let c = 0; c < w; c++) {
        const off = c + 0.5 - mid
        const src = Math.abs(off) <= SHOULDER ? c : Math.round(mid + Math.sign(off) * (SHOULDER + (Math.abs(off) - SHOULDER) / spread) - 0.5)
        if (src < 0 || src >= w) continue
        const dy = Math.round(this.phoenixWingDy(c - PAD, lift))
        a.drawImage(rip, src, 0, 1, h, c, dy, 1, h)
      }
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
      a.fillStyle = "rgba(255, 236, 170, 0.16)"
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
      const pulse = this.phoenixLastStand ? 0.85 + 0.35 * Math.sin(t * 11) : 0.8 + 0.2 * Math.sin(t * 6)
      this.phoenixGlow(ctx, x + spr.width / 2, y + spr.height * 0.42, this.phoenixLastStand ? 72 : 60, (this.phoenixLastStand ? 0.36 : 0.26) * alpha * pulse, true)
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
    this.phoenixPillarHit = false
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
      // The egg shatters and a pillar of fire erupts from the floor.
      this.sfx.finalArrive()
      this.sfx.phoenixBreath(1.1)
      this.bump(1)
      this.bossFlash = 0.5
      this.burst(e.x, e.y, "#fff6d2", 16)
    }
    // The pillar burns anything standing in it while it's at full strength.
    if (t > CRACK + 0.05 && t < CRACK + 0.95 && !this.phoenixPillarHit && this.player.alive) {
      const half = this.phoenixPillarHalf(this.player.y) * PILLAR_HIT
      if (Math.abs(this.player.x - e.x) < half) {
        this.phoenixPillarHit = true
        this.nickFrost()
      }
    }
    if (crossed(CRACK + SPREAD)) {
      // The reborn phoenix spreads its wings inside the flame and cries out.
      this.sfx.phoenixCry()
      this.bump(0.6)
      for (const side of [-1, 1])
        for (let i = 0; i < 7; i++)
          this.phoenixPlumes.push({
            x: e.x + side * (30 + Math.random() * 28),
            y: e.y - 20 + Math.random() * 24,
            vx: side * (20 + Math.random() * 40),
            vy: -20 - Math.random() * 30,
            spin: (Math.random() - 0.5) * 8,
            at: this.time,
            life: 0.7 + Math.random() * 0.6,
            ember: i % 2 === 0,
          })
    }
    if (crossed(CRACK + 0.95)) {
      // The pillar breaks apart into embers.
      for (let i = 0; i < 16; i++)
        this.phoenixPlumes.push({
          x: e.x + (Math.random() - 0.5) * 30,
          y: 30 + Math.random() * (H - 60),
          vx: (Math.random() - 0.5) * 80,
          vy: -10 - Math.random() * 20,
          spin: 0,
          at: this.time,
          life: 0.6 + Math.random() * 0.6,
          ember: true,
        })
    }
    if (t < REBIRTH) return
    // Start its wingbeat at the top of a stroke, so the wings carry straight on.
    this.phoenixWingT = 0
    this.phoenixRebirth = -1
    this.phoenixReborn = true
    e.hp = e.hpMax
    e.x = NEST.x
    e.y = NEST.y
    this.bossTier = 1
    // Reborn, it opens with its new attack, the feather rain.
    this.bossTick = -1
    this.bossAct = "center"
    this.bossActT = 0.6
    this.bossActDur = 0.6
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
    this.drawPhoenixPillarWarning(ctx, e, t)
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
    // It hatches: a pillar of fire erupts from the floor to the sky, and the
    // reborn phoenix rises out of it, spreading its wings in one huge stroke.
    if (t >= CRACK) this.drawPhoenixPillar(ctx, e, t - CRACK)
  },

  // Half the width of the pillar of fire at height y: narrower at the top,
  // widest at the floor.
  phoenixPillarHalf(this: Game, y: number): number {
    const low = clamp((y - 16) / (H - 34), 0, 1)
    return 20 + 16 * low
  },

  /* The floor warns where the pillar will erupt: it glows red under the egg,
     faint lines rise along the pillar's edges, and it pulses faster as the
     egg is about to crack. */
  drawPhoenixPillarWarning(this: Game, ctx: CanvasRenderingContext2D, e: Enemy, t: number): void {
    const start = COLLAPSE + 0.2
    if (t < start || t >= CRACK) return
    const k = (t - start) / (CRACK - start)
    const floor = H - 18
    const half = this.phoenixPillarHalf(floor) * PILLAR_HIT
    const pulse = 0.5 + 0.5 * Math.sin((t - start) * (8 + k * 22))
    ctx.save()
    const g = ctx.createLinearGradient(0, floor - 30, 0, floor)
    g.addColorStop(0, "rgba(255, 60, 20, 0)")
    g.addColorStop(1, `rgba(255, 60, 20, ${(0.4 + 0.4 * pulse) * Math.min(1, k * 3)})`)
    ctx.fillStyle = g
    ctx.fillRect(Math.round(e.x - half), floor - 30, Math.round(half * 2), 30)
    ctx.fillStyle = `rgba(255, 200, 120, ${0.5 + 0.5 * pulse})`
    ctx.fillRect(Math.round(e.x - half), floor - 30, 1, 30)
    ctx.fillRect(Math.round(e.x + half), floor - 30, 1, 30)
    ctx.fillStyle = `rgba(255, 200, 120, ${0.5 + 0.5 * pulse})`
    ctx.fillRect(Math.round(e.x - half), floor - 1, Math.round(half * 2), 1)
    // Dashed lines rising along where the pillar's edges will be.
    ctx.globalAlpha = (0.45 + 0.45 * pulse) * Math.min(1, k * 2)
    ctx.fillStyle = "#ffa04a"
    for (let y = floor - 2; y > 20; y -= 6) {
      const hw = this.phoenixPillarHalf(y) * PILLAR_HIT
      ctx.fillRect(Math.round(e.x - hw), y, 1, 3)
      ctx.fillRect(Math.round(e.x + hw), y, 1, 3)
    }
    ctx.restore()
  },

  drawPhoenixPillar(this: Game, ctx: CanvasRenderingContext2D, e: Enemy, u: number): void {
    const span = REBIRTH - CRACK
    const clock = this.phoenixClock
    const floor = H - 18
    const top = 16
    // It shoots up fast, burns at full strength, then breaks apart.
    const rise = easeInOut(clamp(u / 0.2, 0, 1))
    const fade = 1 - clamp((u - 0.95) / (span - 0.95), 0, 1)
    const thin = 0.55 + 0.45 * fade
    const tip = floor - (floor - top + 20) * rise
    const edge = (y: number, scale: number) => {
      let hw = this.phoenixPillarHalf(y) * thin
      // Flickering, licking edges, rising up the column like real flame.
      hw += Math.sin(clock * 17 + y * 0.31) * 2 + Math.sin(clock * 11 - y * 0.13) * 1.6 + Math.sin(clock * 29 + y * 0.7) * 1.1
      if (y - tip < 22) hw *= clamp((y - tip) / 22, 0, 1)
      return Math.max(0, hw * scale)
    }
    const column = (scale: number, color: string | CanvasGradient, alpha: number) => {
      ctx.globalAlpha = alpha
      ctx.fillStyle = color
      ctx.beginPath()
      const y0 = Math.max(top, Math.floor(tip))
      for (let y = y0; y <= floor; y += 2) ctx.lineTo(e.x - edge(y, scale), y)
      for (let y = floor; y >= y0; y -= 2) ctx.lineTo(e.x + edge(y, scale), y)
      ctx.closePath()
      ctx.fill()
    }
    // A flash as the egg shatters.
    if (u < 0.25) this.phoenixGlow(ctx, e.x, e.y, 30 + u * 260, 0.95 * (1 - u / 0.25), true)
    ctx.save()
    // Its light floods the floor and the air around it.
    this.phoenixGlow(ctx, e.x, floor, 70, 0.6 * fade * rise, true)
    this.phoenixGlow(ctx, e.x, e.y, 64, 0.45 * fade * rise, true)
    // The pillar, behind the bird: hottest at its base, deep red at its edges.
    const shade = (a: string, b: string, c: string) => {
      const g = ctx.createLinearGradient(0, top, 0, floor)
      g.addColorStop(0, a)
      g.addColorStop(0.55, b)
      g.addColorStop(1, c)
      return g
    }
    ctx.globalCompositeOperation = "lighter"
    column(1.45, "rgba(255, 70, 10, 0.45)", fade)
    ctx.globalCompositeOperation = "source-over"
    column(1, shade("rgba(170, 20, 6, 0.75)", "#d8300c", "#ff5a12"), 0.95 * fade)
    column(0.66, shade("rgba(255, 120, 30, 0.8)", "#ff9a1e", "#ffc040"), 0.95 * fade)
    column(0.34, shade("rgba(255, 220, 120, 0.7)", "#ffe27a", "#fff6d2"), 0.9 * fade)
    // Tongues of flame breaking off its edges and rising.
    for (let i = 0; i < 18; i++) {
      const f = (clock * 2.4 + i * 0.29) % 1
      const sy = floor - f * (floor - Math.max(top, tip)) - 4
      const side = i % 2 ? 1 : -1
      const sx = e.x + side * (edge(sy, 1) + 1 + f * 4)
      ctx.globalAlpha = fade * (1 - f)
      ctx.fillStyle = f < 0.3 ? "#ffd24a" : "#ff6a18"
      ctx.fillRect(Math.round(sx), Math.round(sy), 1, 2)
    }
    // Burning feathers and sparks swept up inside it.
    for (let i = 0; i < 22; i++) {
      const f = (clock * 1.6 + i * 0.173) % 1
      const sy = floor - f * (floor - Math.max(top, tip))
      const sx = e.x + Math.sin(clock * 6 + i * 1.9 + f * 5) * edge(sy, 0.7)
      ctx.globalAlpha = fade * (0.6 + 0.4 * (1 - f))
      ctx.fillStyle = i % 3 === 0 ? "#fffef2" : i % 3 === 1 ? "#ffd24a" : "#ff6a18"
      if (i % 4 === 0) ctx.fillRect(Math.round(sx) - 1, Math.round(sy) - 2, 2, 4)
      else ctx.fillRect(Math.round(sx), Math.round(sy), 1, 1)
    }
    ctx.restore()
    // The reborn phoenix rises out of the flame: wings folded down at first,
    // then one huge stroke up and out, ending raised so its wingbeat carries on.
    const base = this.phoenix
    if (base && u > 0.12) {
      const emerge = easeInOut(clamp((u - 0.12) / 0.5, 0, 1))
      const sheet = this.trimPhoenixSkirt(base)
      const lift = u < SPREAD - 0.08 ? -0.8 : -0.8 + 1.8 * easeInOut(clamp((u - (SPREAD - 0.08)) / 0.34, 0, 1))
      const scale = 0.7 + 0.3 * emerge
      const rise = (1 - easeInOut(clamp((u - 0.12) / 0.9, 0, 1))) * 26
      const was = this.phoenixReborn
      this.phoenixReborn = true
      ctx.save()
      ctx.translate(e.x, e.y + rise)
      ctx.scale(scale, scale)
      ctx.imageSmoothingEnabled = false
      this.drawPhoenixBody(ctx, sheet.canvas, -base.width / 2, -base.height / 2, false, clamp(emerge * 1.6, 0, 1), lift)
      ctx.restore()
      this.phoenixReborn = was
    }
    // The white-hot heart of the pillar, in front, thinning away as the bird emerges.
    const veil = 1 - clamp((u - 0.12) / 0.4, 0, 1)
    if (veil > 0) {
      ctx.save()
      column(0.3, "#fff3c0", 0.9 * veil * fade)
      ctx.restore()
    }
  },

  // A dim veil over the giant sun while the phoenix fights, so the bird stands out.
  drawPhoenixVeil(this: Game, ctx: CanvasRenderingContext2D): void {
    if (!this.isFinalStage() || this.wave !== "boss") return
    const on = this.bossEntered ? 1 : 0
    if (!on) return
    ctx.fillStyle = "rgba(14, 2, 0, 0.22)"
    ctx.fillRect(0, 16, W, H - 32)
    this.drawPhoenixSun(ctx)
    this.drawPhoenixFloorLight(ctx)
    this.drawPhoenixPlunge(ctx)
  },

  /* Fire breath: a glow builds at its beak while the floor it will sweep
     glows and a dotted line shows where the stream will start, out at the far
     side from the player; then it sweeps a cone of fire about 60% of the way
     across (and, reborn, back again). The player's side stays safe. */
  runPhoenixBreath(this: Game, e: Enemy, k: number): void {
    e.x = this.bossFromX
    e.y = lerp(e.y, 74, 0.08)
    if (this.bossFall > 0 || !e.alive || e.hp <= 0) {
      this.phoenixBreathOn = false
      return
    }
    if (!e.shotB) {
      e.shotB = true
      const fromLeft = this.player.x > W / 2
      this.phoenixBreathFrom = fromLeft ? 10 : W - 10
      this.phoenixBreathTo = fromLeft ? Math.round(W * 0.6) : Math.round(W * 0.4)
      this.phoenixBreathX = this.phoenixBreathFrom
      this.phoenixBreathOn = false
      this.sfx.novaCharge()
    }
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.3)
    if (k < 0.3) return
    const end = this.phoenixReborn ? 0.9 : 0.82
    if (k >= end) {
      this.phoenixBreathOn = false
      this.bossPose = "idle"
      if (k > 0.9) e.open = true
      return
    }
    if (!this.phoenixBreathOn) {
      this.phoenixBreathOn = true
      this.sfx.phoenixBreath((end - k) * this.bossActDur)
    }
    const u = (k - 0.3) / (end - 0.3)
    const d = easeInOut(this.phoenixReborn ? (u < 0.5 ? u * 2 : 2 - u * 2) : u)
    this.phoenixBreathX = lerp(this.phoenixBreathFrom, this.phoenixBreathTo, d)
    const beak = this.phoenixBeak(e)
    const along = (this.player.y - beak.y) / (FLOOR - beak.y)
    if (along > 0) {
      const at = beak.x + (this.phoenixBreathX - beak.x) * along
      const half = BREATH_NEAR + (BREATH_FAR - BREATH_NEAR) * along
      if (Math.abs(this.player.x - at) <= half) this.nickFrost()
    }
  },

  /* The swoop's fire trail: it leaves burning afterglow along its path and,
     on the way down, sheds embers that rain onto the player's row. */
  phoenixSwoopTrail(this: Game, e: Enemy, diving: boolean): void {
    this.phoenixTrail.push({ x: e.x, y: e.y + 6, at: this.time })
    while (this.phoenixTrail.length && this.time - this.phoenixTrail[0]!.at > 1.1) this.phoenixTrail.shift()
    if (!diving || this.time - this.phoenixEmberAt < 0.09) return
    this.phoenixEmberAt = this.time
    this.armFoe(e.x + (Math.random() - 0.5) * 30, e.y + 18, (Math.random() - 0.5) * 16, 74 + Math.random() * 20, 1, "magma")
  },

  // Warnings and effects for the phoenix's own attacks, drawn over everything else.
  drawPhoenixAttacks(this: Game, ctx: CanvasRenderingContext2D): void {
    if (!this.isFinalStage() || this.wave !== "boss" || this.bossPattern !== 5 || this.bossFall > 0) return
    const e = this.enemies.find((q) => q.alive && q.kind === "mega")
    if (!e || this.phoenixRebirth >= 0) return
    const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 1
    const t = this.time
    this.drawPhoenixRain(ctx, k)
    // The swoop's burning trail fades behind it.
    for (const p of this.phoenixTrail) {
      const age = t - p.at
      if (age > 1.1) continue
      this.phoenixGlow(ctx, p.x, p.y, 7 * (1 - age / 1.1) + 2, 0.5 * (1 - age / 1.1), this.phoenixReborn)
    }
    if (this.bossAct === "swoop" && !e.shotA) {
      // Before it dives: a glowing dashed path to where it will strike, and where its embers will fall.
      const marks = this.phoenixDiveMarks(e.hpMax > 0 ? e.hp / e.hpMax : 1)
      const c = clamp(k / marks.commit, 0, 1)
      const tx = clamp(this.bossFromX + clamp(this.bossAimX - this.bossFromX, -58, 58), 50, W - 50)
      const ty = 122
      ctx.save()
      ctx.setLineDash([4, 4])
      ctx.lineDashOffset = -t * 40
      ctx.lineWidth = 1.5
      ctx.strokeStyle = `rgba(255, 214, 120, ${0.35 + 0.55 * c})`
      ctx.beginPath()
      ctx.moveTo(e.x, e.y + 10)
      ctx.quadraticCurveTo(e.x, ty, tx, ty)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.restore()
      ctx.lineWidth = 1
      ctx.strokeStyle = `rgba(255, 250, 225, ${0.5 + 0.4 * c})`
      ctx.beginPath()
      ctx.arc(tx, ty, 10 - c * 4, 0, Math.PI * 2)
      ctx.stroke()
      ctx.save()
      ctx.translate(tx, FLOOR - 2)
      ctx.scale(1, 0.25)
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 22)
      g.addColorStop(0, `rgba(255, 196, 64, ${0.45 * c})`)
      g.addColorStop(1, "rgba(255, 90, 20, 0)")
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(0, 0, 22, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    if (this.bossAct === "solar" && k < 0.4 && e.shotB) {
      // Before the feathers fly: faint lines show where each one will land.
      const c = clamp(k / 0.4, 0, 1)
      ctx.save()
      ctx.setLineDash([2, 4])
      ctx.lineDashOffset = -t * 24
      ctx.lineWidth = 1
      ctx.strokeStyle = `rgba(255, 220, 140, ${0.2 + 0.45 * c})`
      for (const q of this.solarFeatherPaths(e, this.bossAimX)) {
        ctx.beginPath()
        ctx.moveTo(q.x, q.y)
        ctx.lineTo(q.land, FLOOR + 2)
        ctx.stroke()
        this.phoenixGlow(ctx, q.x, q.y, 2 + c * 3, 0.5 + 0.4 * c)
      }
      ctx.restore()
    }
    if (this.bossAct === "firebreath") this.drawPhoenixBreathFire(ctx, e, k)
  },

  drawPhoenixBreathFire(this: Game, ctx: CanvasRenderingContext2D, e: Enemy, k: number): void {
    const t = this.time
    const beak = this.phoenixBeak(e)
    if (!this.phoenixBreathOn) {
      if (k >= 0.3) return
      const c = clamp(k / 0.3, 0, 1)
      // The floor it will sweep glows, with a bright edge where it will stop.
      const lo = Math.min(this.phoenixBreathFrom, this.phoenixBreathTo) - BREATH_FAR
      const hi = Math.max(this.phoenixBreathFrom, this.phoenixBreathTo) + BREATH_FAR
      const band = ctx.createLinearGradient(0, FLOOR - 14, 0, FLOOR + 4)
      band.addColorStop(0, "rgba(255, 90, 20, 0)")
      band.addColorStop(1, `rgba(255, 120, 30, ${(0.2 + 0.3 * c) * (0.8 + 0.2 * Math.sin(t * 16))})`)
      ctx.fillStyle = band
      ctx.fillRect(lo, FLOOR - 14, hi - lo, 18)
      const stop = this.phoenixBreathTo + (this.phoenixBreathTo > this.phoenixBreathFrom ? BREATH_FAR : -BREATH_FAR)
      ctx.fillStyle = `rgba(255, 230, 160, ${0.5 + 0.4 * c})`
      ctx.fillRect(Math.round(stop), FLOOR - 16, 1, 20)
      this.phoenixGlow(ctx, beak.x, beak.y, 3 + c * 7, 0.5 + 0.45 * c, this.phoenixReborn)
      ctx.save()
      ctx.setLineDash([3, 4])
      ctx.lineDashOffset = -t * 30
      ctx.lineWidth = 1
      ctx.strokeStyle = `rgba(255, 220, 140, ${0.35 + 0.55 * c})`
      ctx.beginPath()
      ctx.moveTo(beak.x, beak.y + 3)
      ctx.lineTo(this.phoenixBreathFrom, FLOOR + 2)
      ctx.stroke()
      ctx.restore()
      return
    }
    const fx = this.phoenixBreathX
    const len = FLOOR + 2 - beak.y
    const wob = (along: number) => Math.sin(t * 30 + along * 14) * along * 1.4
    // The cone of fire, wider towards the floor, with flickering edges.
    const edge = (side: number) => {
      const pts: [number, number][] = []
      for (let i = 0; i <= 12; i++) {
        const along = i / 12
        const cx = beak.x + (fx - beak.x) * along
        const cy = beak.y + len * along
        const half = BREATH_NEAR + (BREATH_FAR - BREATH_NEAR) * along + wob(along) * side
        // The same half-width the hit test uses.
        pts.push([cx + side * half, cy])
      }
      return pts
    }
    const left = edge(-1)
    const right = edge(1)
    const body = ctx.createLinearGradient(beak.x, beak.y, fx, FLOOR)
    const reborn = this.phoenixReborn
    body.addColorStop(0, "rgba(255, 255, 240, 0.95)")
    body.addColorStop(0.25, reborn ? "rgba(255, 230, 140, 0.9)" : "rgba(255, 196, 64, 0.9)")
    body.addColorStop(1, reborn ? "rgba(255, 170, 60, 0.75)" : "rgba(255, 90, 20, 0.75)")
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.moveTo(left[0]![0], left[0]![1])
    for (const [x, y] of left) ctx.lineTo(x, y)
    for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i]![0], right[i]![1])
    ctx.closePath()
    ctx.fill()
    // The white-hot core.
    ctx.strokeStyle = "rgba(255, 255, 235, 0.85)"
    ctx.lineWidth = 2
    ctx.lineCap = "round"
    ctx.beginPath()
    ctx.moveTo(beak.x, beak.y)
    ctx.lineTo(beak.x + (fx - beak.x) * 0.7, beak.y + len * 0.7)
    ctx.stroke()
    this.phoenixGlow(ctx, beak.x, beak.y, 8, 0.9, reborn)
    // Flames and sparks where it scorches the floor.
    this.phoenixGlow(ctx, fx, FLOOR, 14, 0.75, reborn)
    for (let i = 0; i < 8; i++) {
      const f = (t * 3 + i / 8) % 1
      const dir = i % 2 ? 1 : -1
      ctx.fillStyle = `rgba(255, 214, 120, ${1 - f})`
      ctx.beginPath()
      ctx.arc(fx + dir * f * (8 + (i % 3) * 5), FLOOR - Math.sin(f * Math.PI) * (6 + (i % 3) * 3), 1, 0, Math.PI * 2)
      ctx.fill()
    }
  },

  // An ember shed by the swooping phoenix: a glowing drop with a short tail.
  drawPhoenixEmber(this: Game, ctx: CanvasRenderingContext2D, b: Bullet): void {
    const sp = Math.hypot(b.vx, b.vy) || 1
    const tx = b.x - (b.vx / sp) * 8
    const ty = b.y - (b.vy / sp) * 8
    const trail = ctx.createLinearGradient(tx, ty, b.x, b.y)
    trail.addColorStop(0, "rgba(255, 90, 20, 0)")
    trail.addColorStop(1, this.phoenixReborn ? "rgba(255, 230, 150, 0.9)" : "rgba(255, 170, 50, 0.9)")
    ctx.strokeStyle = trail
    ctx.lineWidth = 2.5
    ctx.lineCap = "round"
    ctx.beginPath()
    ctx.moveTo(tx, ty)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
    this.phoenixGlow(ctx, b.x, b.y, 4.5, 0.9, this.phoenixReborn)
  },

  // A soft glow behind each burning feather.
  drawQuillGlow(this: Game, ctx: CanvasRenderingContext2D, b: Bullet): void {
    this.phoenixGlow(ctx, b.x, b.y, 6, 0.45, this.phoenixReborn)
  },

  // The entrance, step by step (the bird can't be hit or attack until it ends).
  tickPhoenixArrive(this: Game, e: Enemy, dt: number): void {
    const before = this.phoenixArrive
    const t = (this.phoenixArrive += dt)
    e.x = NEST.x
    e.y = 86
    e.open = false
    this.bossPose = "idle"
    this.bossX = e.x
    this.bossY = e.y
    if (before <= 0.05 && t > 0.05) this.sfx.flareWarn()
    if (t < BOIL && !this.reduced) this.trauma = Math.max(this.trauma, 0.12 * (t / BOIL))
    if (before < BOIL && t >= BOIL) {
      this.sfx.flareBurst()
      this.sfx.flame()
      this.trauma = Math.min(1, this.trauma + (this.reduced ? 0.05 : 0.4))
      this.burst(e.x, SOLAR_HORIZON, "#ffd040", 14)
    }
    if (before < IGNITE && t >= IGNITE) {
      this.sfx.phoenixCry()
      this.trauma = Math.min(1, this.trauma + (this.reduced ? 0.06 : 0.45))
      this.burst(e.x, e.y, "#ffd24a", 14)
      this.bossFlash = 0.3
    }
    if (t < PHOENIX_ARRIVE) return
    this.phoenixArrive = -1
    e.t = 1
  },

  /* Draws the entrance: an ember streaking down from the sun with a fiery
     tail, swelling as flames swirl into it, igniting in a flash and a ring of
     fire, and the phoenix unfolding out of the blaze. */
  drawPhoenixArrive(this: Game, ctx: CanvasRenderingContext2D, e: Enemy): void {
    const t = this.phoenixArrive
    const clock = this.phoenixClock
    const sea = horizonAt(e.x)
    if (t < BOIL) {
      // The surface boils under its nest: a growing white-hot glow, sparks
      // spitting up.
      const k = t / BOIL
      this.phoenixGlow(ctx, e.x, sea - 2, 4 + k * 18 + Math.sin(clock * 24) * 2 * k, 0.4 + 0.6 * k, k > 0.6)
      for (let i = 0; i < 10; i++) {
        const a = (clock * 1.6 + i * 0.29) % 1
        const sx = e.x + Math.sin(i * 2.3 + clock * 2) * (4 + k * 8)
        ctx.fillStyle = i % 2 ? "#fff0a0" : "#ffb020"
        ctx.fillRect(Math.round(sx), Math.round(sea - a * (6 + k * 30)), 1, 1)
      }
      return
    }
    // The pillar of fire it rides up in, fading once it ignites.
    const pill = t - BOIL
    const shoot = clamp(pill / 0.18, 0, 1)
    const fadeOut = clamp(1 - (t - IGNITE) / 0.5, 0, 1)
    if (fadeOut > 0) {
      const top = Math.round(sea - (sea - 20) * shoot)
      ctx.globalAlpha = fadeOut
      for (let y = top; y < sea + 2; y++) {
        const wob = Math.round(Math.sin(y * 0.35 + clock * 18) * 1.5)
        const near = clamp((y - top) / 24, 0.4, 1)
        const half = Math.round(11 * near)
        ctx.fillStyle = "#c81e08"
        ctx.fillRect(e.x - half - 1 + wob, y, half * 2 + 3, 1)
        ctx.fillStyle = "#ff8a20"
        ctx.fillRect(e.x - half + 1 + wob, y, half * 2 - 1, 1)
        ctx.fillStyle = "#ffe060"
        ctx.fillRect(e.x - Math.round(half / 2) + wob, y, Math.round(half / 2) * 2 + 1, 1)
      }
      ctx.globalAlpha = 1
    }
    // The ember rides up inside it.
    if (t < EMBER_UP) {
      const u = easeInOut(clamp(pill / (EMBER_UP - BOIL), 0, 1))
      const y = lerp(sea, e.y, u)
      for (let i = 6; i >= 0; i--) this.phoenixGlow(ctx, e.x, y + i * 5, 2 + (6 - i) * 0.6, ((6 - i) / 6) * 0.7, true)
      this.phoenixGlow(ctx, e.x, y, 6, 1, true)
      return
    }
    // At the top it swells as flames swirl into it.
    const swell = clamp((t - EMBER_UP) / (IGNITE - EMBER_UP), 0, 1)
    if (t < IGNITE + 0.3) {
      this.phoenixGlow(ctx, e.x, e.y, 6 + swell * 14 + Math.sin(clock * 30) * swell * 2, 1)
      for (let i = 0; i < 12; i++) {
        const f = (clock * 2 + i / 12) % 1
        const a = (Math.PI * 2 * i) / 12 + clock * 3 + f * 3
        const d = (1 - f) * 34 + 4
        this.phoenixGlow(ctx, e.x + Math.cos(a) * d, e.y + Math.sin(a) * d * 0.8, 1.6, 0.4 + 0.6 * f)
      }
    }
    if (t < IGNITE) return
    // Ignition: a flash and a ring of fire, and the phoenix unfolding from the blaze.
    const lit = t - IGNITE
    if (lit < 0.45) {
      this.phoenixGlow(ctx, e.x, e.y, 20 + lit * 160, 0.95 * (1 - lit / 0.45))
      ctx.strokeStyle = `rgba(255, 220, 140, ${0.9 * (1 - lit / 0.45)})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(e.x, e.y, 6 + lit * 150, 0, Math.PI * 2)
      ctx.stroke()
    }
    const grow = easeInOut(clamp(lit / (FORMED - IGNITE), 0, 1))
    const spr = grow < 0.85 ? (this.phoenixUp ?? this.phoenix) : this.phoenix
    if (!spr) return
    const sheet = this.trimPhoenixSkirt(spr)
    const scale = 0.35 + 0.65 * grow
    ctx.save()
    ctx.translate(e.x, e.y)
    ctx.scale(scale, scale)
    ctx.imageSmoothingEnabled = false
    this.drawPhoenixBody(ctx, sheet.canvas, -spr.width / 2, -spr.height / 2, false, clamp(0.25 + grow, 0, 1))
    this.drawPhoenixFlames(ctx, -spr.width / 2, -spr.height / 2, sheet.tips)
    ctx.restore()
  },

  /* Draws its final defeat: a last cry (rearing up, flames roaring, a glow
     building), then an explosion of flame, then ash and burning feathers
     drifting down and fading, and the screen fading out. */
  drawPhoenixDeath(this: Game, ctx: CanvasRenderingContext2D): void {
    const fall = PHOENIX_FALL - this.bossFall
    const x = this.bossX
    const y = this.bossY
    const clock = this.phoenixClock
    if (fall < PHOENIX_BURST) {
      const p = fall / PHOENIX_BURST
      const spr = this.phoenixUp ?? this.phoenix
      if (spr) {
        const sheet = this.trimPhoenixSkirt(spr)
        const jitter = Math.round(Math.sin(clock * 47) * p * 1.5)
        this.phoenixGlow(ctx, x, y, 30 + p * 40, 0.35 + 0.45 * p, this.phoenixReborn)
        this.drawPhoenixBody(ctx, sheet.canvas, Math.round(x - spr.width / 2) + jitter, Math.round(y - spr.height / 2) - Math.round(p * 3), false)
        this.drawPhoenixFlames(ctx, Math.round(x - spr.width / 2) + jitter, Math.round(y - spr.height / 2), sheet.tips)
        if (p > 0.6) this.phoenixGlow(ctx, x, y, 10 + (p - 0.6) * 160, (p - 0.6) * 2.2, true)
      }
      return
    }
    // It plunges into the sun, faster and faster, tipping head first and
    // shrinking as it falls away from you, cut off at the surface.
    if (fall < PHOENIX_IMPACT) {
      const u = (fall - PHOENIX_BURST) / (PHOENIX_IMPACT - PHOENIX_BURST)
      const spr = this.phoenixUp ?? this.phoenix
      if (!spr) return
      const sheet = this.trimPhoenixSkirt(spr)
      const sea = horizonAt(x)
      const py = lerp(y - 3, sea + 34, u * u)
      const scale = 1 - 0.45 * u
      // A trail of fire left in the sky behind it.
      for (let i = 0; i < 8; i++) {
        const back = lerp(y - 3, sea + 34, Math.max(0, u - i * 0.06) ** 2)
        this.phoenixGlow(ctx, x, back - 6, 10 - i, 0.5 * (1 - i / 8), this.phoenixReborn)
      }
      this.drawPhoenixSunken(ctx, () => {
        ctx.save()
        ctx.translate(x, py)
        ctx.rotate(u * 0.5)
        ctx.scale(scale, scale)
        ctx.imageSmoothingEnabled = false
        this.phoenixGlow(ctx, 0, 0, 34, 0.5, this.phoenixReborn)
        this.drawPhoenixBody(ctx, sheet.canvas, -spr.width / 2, -spr.height / 2, false)
        this.drawPhoenixFlames(ctx, -spr.width / 2, -spr.height / 2, sheet.tips)
        ctx.restore()
      })
      return
    }
    const age = fall - PHOENIX_IMPACT
    // The sun swallows it in a great splash of fire.
    this.drawSunSplash(ctx, x, age, 1.25)
    const span = PHOENIX_FALL - PHOENIX_IMPACT
    const fade = 1 - clamp((age - (span - 1.2)) / 1.2, 0, 1)
    // A few of its burning feathers left floating in the air, cooling and falling.
    for (let i = 0; i < 16; i++) {
      const a = (i * 2.399) % (Math.PI * 2)
      const fx = x + Math.cos(a) * (20 + ((i * 37) % 40)) + Math.sin(clock * 1.6 + i) * 4
      const fy = y - 10 + Math.sin(a) * 18 + 14 * age
      if (fy > horizonAt(clamp(fx, 0, W))) continue
      const heat = clamp(1 - age / 2, 0, 1)
      ctx.save()
      ctx.translate(fx, fy)
      ctx.rotate(a + clock * (i % 2 ? 1.5 : -1.2))
      ctx.globalAlpha = fade * 0.85
      ctx.fillStyle = `rgb(${Math.round(140 + 115 * heat)}, ${Math.round(110 + 100 * heat * heat)}, ${Math.round(100 - 60 * heat)})`
      ctx.beginPath()
      ctx.ellipse(0, 0, 1, 3, 0, 0, Math.PI * 2)
      ctx.fill()
      ctx.restore()
    }
    // Ash drifting slowly down.
    for (let i = 0; i < 40; i++) {
      const sx = x + (((i * 53) % 100) / 100 - 0.5) * 120
      const sy = y - 20 + ((i * 29) % 60) + age * (10 + (i % 5) * 4)
      ctx.globalAlpha = fade * 0.6 * clamp(age * 2, 0, 1)
      ctx.fillStyle = i % 4 === 0 ? "#ff9a4a" : "#8a7c78"
      ctx.fillRect(Math.round(sx + Math.sin(clock + i) * 3), Math.round(sy), 1, 1)
    }
    ctx.globalAlpha = 1
    // The screen fades out, ready for the victory scene.
    const dark = clamp((age - (span - 0.7)) / 0.7, 0, 1)
    if (dark > 0) {
      ctx.fillStyle = `rgba(0, 0, 0, ${dark})`
      ctx.fillRect(0, 16, W, H - 32)
    }
  },

  /* Every frame of the final fight: a wing-beat whoosh on each downstroke,
     and the burning feathers of its rain falling (they keep falling after
     the attack ends). */
  tickPhoenixLife(this: Game, e: Enemy, dt: number): void {
    const up = this.phoenixFlap().up
    if (this.phoenixFlapUp && !up && this.bossAct !== "swoop" && this.bossAct !== "firebreath") this.sfx.phoenixFlap()
    this.phoenixFlapUp = up
    const keep: typeof this.phoenixRain = []
    for (const f of this.phoenixRain) {
      f.y += f.vy * dt
      f.x += Math.sin(this.time * 3 + f.seed) * 6 * dt
      if (f.y > H - 14) continue
      if (this.player.alive && Math.abs(f.x - this.player.x) < 4 && Math.abs(f.y - this.player.y) < 5) {
        this.nickFrost()
        continue
      }
      keep.push(f)
    }
    this.phoenixRain = keep
    // Its last stand: near death in its second life it cries out, its wings
    // beat faster, it sheds embers, and it attacks with shorter pauses.
    if (this.phoenixReborn && !this.phoenixLastStand && e.hpMax > 0 && e.hp / e.hpMax <= LAST_STAND) {
      this.phoenixLastStand = true
      this.sfx.phoenixCry()
      this.sfx.pulseMusic(0.4, 1.2)
      this.bossFlash = 0.3
      this.trauma = Math.min(1, this.trauma + (this.reduced ? 0.06 : 0.5))
      this.burst(e.x, e.y, "#fff6d2", 10)
      this.popup(W / 2, 64, "FINAL FLAME", "#ffd24a")
    }
    if (this.phoenixLastStand && this.time - this.phoenixShedAt > 0.08) {
      this.phoenixShedAt = this.time
      const side = Math.random() < 0.5 ? -1 : 1
      this.phoenixPlumes.push({
        x: e.x + side * (8 + Math.random() * 30),
        y: e.y - 6 + Math.random() * 20,
        vx: side * (4 + Math.random() * 8),
        vy: 10 + Math.random() * 14,
        spin: (Math.random() - 0.5) * 6,
        at: this.time,
        life: 1 + Math.random() * 0.6,
        ember: Math.random() < 0.6,
      })
    }
  },

  /* A hit knocks a burning feather or two off where the shot landed. */
  phoenixPlume(this: Game, e: Enemy): void {
    if (this.phoenixPlumes.length > 36) return
    const x = clamp(this.player.x, e.x - 26, e.x + 26) + (Math.random() - 0.5) * 6
    const y = e.y + 6 + Math.random() * 14
    for (let i = 0; i < (Math.random() < 0.5 ? 1 : 2); i++)
      this.phoenixPlumes.push({
        x,
        y,
        vx: (Math.random() < 0.5 ? -1 : 1) * (30 + Math.random() * 60),
        vy: -22 - Math.random() * 26,
        spin: (Math.random() - 0.5) * 10,
        at: this.time,
        life: 0.8 + Math.random() * 0.4,
        ember: false,
      })
  },

  /* Draws the loose feathers and embers: they flutter, fall, sway, cool from
     flame to grey and fade. */
  drawPhoenixPlumes(this: Game, ctx: CanvasRenderingContext2D): void {
    if (!this.phoenixPlumes.length) return
    this.phoenixPlumes = this.phoenixPlumes.filter((p) => this.time - p.at < p.life)
    for (const p of this.phoenixPlumes) {
      const age = this.time - p.at
      const u = age / p.life
      const x = p.x + p.vx * age + Math.sin(age * 7 + p.spin) * 3 * age
      const y = p.y + p.vy * age + 34 * age * age
      if (p.ember) {
        this.phoenixGlow(ctx, x, y, 2.5, 0.8 * (1 - u), this.phoenixReborn)
        continue
      }
      const heat = 1 - u
      if (heat > 0.4) this.phoenixGlow(ctx, x, y, 4, 0.5 * heat, this.phoenixReborn)
      ctx.save()
      ctx.translate(Math.round(x), Math.round(y))
      ctx.rotate(p.spin * age + Math.sin(age * 9) * 0.6)
      ctx.globalAlpha = Math.min(1, 1.6 * (1 - u))
      ctx.fillStyle = "#2a0a02"
      ctx.fillRect(-2, -4, 4, 9)
      ctx.fillStyle = heat > 0.5 ? (this.phoenixReborn ? "#ffd24a" : "#ff8a20") : "#b0705a"
      ctx.fillRect(-1, -3, 2, 7)
      ctx.fillStyle = heat > 0.6 ? "#fff0b0" : "#ff6a18"
      ctx.fillRect(-1, 2, 2, 2)
      ctx.restore()
    }
    ctx.globalAlpha = 1
  },

  /* A little flame next to its health bar shows it has a life to spare: it
     burns out during the rebirth while the bar refills, and once reborn the
     bar burns gold. */
  phoenixBarFill(this: Game, e: Enemy): number {
    if (this.phoenixRebirth >= 0) return clamp((this.phoenixRebirth - COLLAPSE) / (REBIRTH - COLLAPSE), 0, 1)
    return e.hpMax > 0 ? e.hp / e.hpMax : 0
  },

  drawPhoenixLifeIcon(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const out = this.phoenixReborn ? 1 : this.phoenixRebirth >= 0 ? clamp(this.phoenixRebirth / BURN, 0, 1) : 0
    const flick = Math.sin(this.time * 17) > 0 ? 1 : 0
    if (out >= 1) {
      // A burnt-out wisp.
      ctx.fillStyle = "#4a3a36"
      ctx.fillRect(x + 1, y + 3, 2, 2)
      return
    }
    const h = Math.max(1, Math.round(6 * (1 - out)))
    this.phoenixGlow(ctx, x + 2, y + 4, 4, 0.6 * (1 - out))
    ctx.fillStyle = "#2a0a02"
    ctx.fillRect(x - 1, y + 5 - h, 6, h + 2)
    ctx.fillStyle = "#ff5a12"
    ctx.fillRect(x, y + 6 - h, 4, h)
    ctx.fillStyle = "#ffd24a"
    ctx.fillRect(x + 1, y + 7 - Math.max(1, h - 2) - flick, 2, Math.max(1, h - 2))
  },

  /* Its reborn-only attack, a rain of burning feathers: it rears up and the
     top of the screen catches fire, then feathers fall everywhere except one
     safe gap (marked by a gold lane on the floor) that slowly drifts across
     the screen, so the player has to follow it. */
  runPhoenixRain(this: Game, e: Enemy, k: number): void {
    if (!e.shotB) {
      e.shotB = true
      this.phoenixGapFrom = this.player.x < W / 2 ? 34 : W - 34
      this.phoenixGapTo = W - this.phoenixGapFrom
      this.phoenixGap = this.phoenixGapFrom
      this.phoenixRainAt = 0
      this.sfx.phoenixCry()
      this.bump(0.3)
    }
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.2)
    const u = clamp((k - RAIN_START) / (RAIN_END - RAIN_START), 0, 1)
    this.phoenixGap = lerp(this.phoenixGapFrom, this.phoenixGapTo, easeInOut(u))
    if (k < RAIN_START || k > RAIN_END) {
      if (k > 0.92) e.open = true
      return
    }
    if (this.time - this.phoenixRainAt < 0.045) return
    this.phoenixRainAt = this.time
    let x = 6 + Math.random() * (W - 12)
    for (let tries = 0; tries < 6 && Math.abs(x - this.phoenixGap) < RAIN_GAP; tries++) x = 6 + Math.random() * (W - 12)
    if (Math.abs(x - this.phoenixGap) < RAIN_GAP) return
    this.phoenixRain.push({ x, y: 18, vy: 78 + Math.random() * 26, seed: Math.random() * 6 })
    if (Math.random() < 0.25) this.sfx.phoenixFeather()
  },

  drawPhoenixRain(this: Game, ctx: CanvasRenderingContext2D, k: number): void {
    const raining = this.bossAct === "rain" && this.bossFall <= 0
    if (raining && k < RAIN_END + 0.04) {
      // The sky catches fire along the top while it rears up.
      const heat = clamp(k / RAIN_START, 0, 1)
      const g = ctx.createLinearGradient(0, 16, 0, 40)
      g.addColorStop(0, `rgba(255, 150, 40, ${0.45 * heat})`)
      g.addColorStop(1, "rgba(255, 90, 20, 0)")
      ctx.fillStyle = g
      ctx.fillRect(0, 16, W, 24)
      // The safe lane, glowing gold on the floor, with a light shaft above it.
      const gx = this.phoenixGap
      const a = 0.25 + 0.15 * Math.sin(this.time * 8)
      const shaft = ctx.createLinearGradient(0, H - 70, 0, H - 18)
      shaft.addColorStop(0, "rgba(255, 236, 150, 0)")
      shaft.addColorStop(1, `rgba(255, 236, 150, ${a * heat})`)
      ctx.fillStyle = shaft
      ctx.fillRect(Math.round(gx - RAIN_GAP + 4), H - 70, (RAIN_GAP - 4) * 2, 52)
      ctx.fillStyle = `rgba(255, 240, 170, ${0.8 * heat})`
      ctx.fillRect(Math.round(gx - RAIN_GAP + 4), H - 19, 2, 2)
      ctx.fillRect(Math.round(gx + RAIN_GAP - 6), H - 19, 2, 2)
    }
    for (const f of this.phoenixRain) {
      this.phoenixGlow(ctx, f.x, f.y, 4, 0.55, this.phoenixReborn)
      ctx.save()
      ctx.translate(Math.round(f.x), Math.round(f.y))
      ctx.rotate(Math.sin(this.time * 5 + f.seed) * 0.5)
      ctx.fillStyle = "#2a0a02"
      ctx.fillRect(-2, -4, 4, 8)
      ctx.fillStyle = "#ff8a20"
      ctx.fillRect(-1, -3, 2, 6)
      ctx.fillStyle = "#fff0b0"
      ctx.fillRect(-1, 1, 2, 2)
      ctx.restore()
    }
  },

  /* The giant sun reacts to the fight: it flares as the phoenix charges an
     attack, pulses with the egg's heartbeat during the rebirth, flashes when
     the phoenix explodes, and then slowly goes dark. */
  drawPhoenixSun(this: Game, ctx: CanvasRenderingContext2D): void {
    if (!this.isFinalStage() || this.wave !== "boss" || this.reduced) return
    let heat = 0
    const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 1
    if (this.bossFall > 0 && this.bossPattern === 5) {
      const fall = PHOENIX_FALL - this.bossFall
      heat = fall < PHOENIX_BURST ? fall / PHOENIX_BURST : fall < PHOENIX_IMPACT + 0.3 ? 1 : Math.max(0, 1 - (fall - PHOENIX_IMPACT - 0.3) / 0.6)
    } else if (this.phoenixRebirth >= 0) {
      heat = this.phoenixRebirth >= CRACK ? 1 : 0.35 + 0.35 * Math.max(0, Math.sin(this.phoenixRebirth * 11.4))
    } else if (this.phoenixArrive >= 0) {
      heat = Math.max(0, 1 - this.phoenixArrive / 0.6)
    } else if (this.bossEntered) {
      const charging =
        (this.bossAct === "firebreath" && k < 0.3) ||
        (this.bossAct === "solar" && k < 0.3) ||
        (this.bossAct === "rain" && k < RAIN_START) ||
        (this.bossAct === "plunge" && (k < 0.17 || this.phoenixUnder)) ||
        (this.bossAct === "swoop" && !this.enemies.some((q) => q.alive && q.kind === "mega" && q.shotA))
      heat = charging ? 0.6 + 0.4 * Math.sin(this.time * 14) * 0.5 : this.bossAct === "rain" ? 0.35 : 0
      if (this.phoenixLastStand) heat = Math.max(heat, 0.35 + 0.15 * Math.sin(this.time * 9))
    }
    const dt = clamp(this.time - this.phoenixSunAt, 0, 0.1)
    this.phoenixSunAt = this.time
    this.phoenixSunHeat += (heat - this.phoenixSunHeat) * Math.min(1, dt * 6)
    // The horizon blazes as it gathers its power.
    this.drawHorizonBlaze(ctx, this.phoenixSunHeat)
  },

  /* Its heartbeat, 0 to 1: a strong beat and a softer one after it, like a
     real heart. It quickens once reborn and races in its last stand. */
  phoenixHeart(this: Game): number {
    const period = this.phoenixLastStand ? 0.55 : this.phoenixReborn ? 0.8 : 1.05
    const ph = (this.phoenixClock % period) / period
    const lub = Math.exp(-((ph / 0.07) ** 2)) + Math.exp(-(((ph - 1) / 0.07) ** 2))
    const dub = 0.65 * Math.exp(-(((ph - 0.22) / 0.07) ** 2))
    return Math.min(1, lub + dub)
  },

  /* A halo of fire behind its head: a thin ring of flame with sparks running
     round it, brighter on each heartbeat. Reborn, it burns gold. */
  drawPhoenixHalo(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, alpha = 1): void {
    const cx = x + 60
    const cy = y + 33
    const beat = this.phoenixHeart()
    const r = 21 + beat * 1.2
    const gold = this.phoenixReborn
    ctx.save()
    this.phoenixGlow(ctx, cx, cy, r + 8, (0.24 + 0.16 * beat) * alpha, gold)
    ctx.globalAlpha = (0.65 + 0.35 * beat) * alpha
    ctx.strokeStyle = gold ? "#ffe27a" : "#ff9a2a"
    ctx.lineWidth = 1.5
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.stroke()
    // Little flames licking outward from the ring.
    const t = this.phoenixClock
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14 + t * 0.6
      const lick = 1.5 + 2.5 * (0.5 + 0.5 * Math.sin(t * 9 + i * 2.1))
      ctx.strokeStyle = i % 2 ? (gold ? "#fff0b0" : "#ffb000") : gold ? "#ffd24a" : "#ff5a12"
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r)
      ctx.lineTo(cx + Math.cos(a + 0.08) * (r + lick), cy + Math.sin(a + 0.08) * (r + lick))
      ctx.stroke()
    }
    // Two sparks chasing each other round it.
    for (let i = 0; i < 2; i++) {
      const a = t * 2.2 + i * Math.PI
      ctx.globalAlpha = alpha
      ctx.fillStyle = "#fffef2"
      ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r), 1, 1)
    }
    ctx.restore()
  },

  /* Its face and fire, drawn over the body: eyes that glow, glance towards
     the player's ship and blink now and then (and blaze white while it
     charges an attack), a heart that beats, and sparks rising off its
     feathers the whole time. */
  drawPhoenixLife(
    this: Game,
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    tips: { x: number; y: number; hot: boolean; seed: number }[],
    charging: boolean,
  ): void {
    const t = this.phoenixClock
    // Eyes.
    const cx = x + 60
    const look = this.player.alive ? (this.player.x < cx - 12 ? -1 : this.player.x > cx + 12 ? 1 : 0) : 0
    const cycle = t % 4.3
    const blink = cycle < 0.11 || (Math.floor(t / 4.3) % 3 === 1 && cycle > 0.22 && cycle < 0.32)
    // The eyes are the two slits just above the beak, under its brows.
    for (const ex of [x + 55, x + 63]) {
      if (blink) {
        ctx.fillStyle = "#6a0c04"
        ctx.fillRect(ex, y + 34, 2, 1)
        continue
      }
      this.phoenixGlow(ctx, ex + 1, y + 34.5, charging ? 5 : 3, charging ? 0.9 : 0.5, charging || this.phoenixReborn)
      ctx.fillStyle = charging ? "#ffffff" : "#ffd24a"
      ctx.fillRect(ex, y + 34, 2, 1)
      ctx.fillStyle = "#fffef2"
      ctx.fillRect(ex + (look < 0 ? 0 : look > 0 ? 1 : Math.floor(t * 0.7) % 2), y + 34, 1, 1)
    }
    // Heart.
    const beat = this.phoenixHeart()
    if (beat > 0.05) this.phoenixGlow(ctx, x + 60, y + 54, 6 + beat * 8, 0.55 * beat, this.phoenixReborn)
    // Sparks rising off its feathers: fire rises.
    if (tips.length) {
      for (let i = 0; i < 12; i++) {
        const tip = tips[(i * 7 + 3) % tips.length]
        if (!tip) continue
        const life = 1.1 + (i % 4) * 0.25
        const u = ((t + i * 0.37) % life) / life
        const sx = x + tip.x + Math.sin(t * 3 + i) * 2 * u
        const sy = y + tip.y - u * (14 + (i % 3) * 6)
        ctx.globalAlpha = (1 - u) * 0.9
        ctx.fillStyle = u < 0.3 ? "#fffef2" : u < 0.65 ? "#ffd24a" : "#ff6a18"
        ctx.fillRect(Math.round(sx), Math.round(sy), 1, 1)
      }
      ctx.globalAlpha = 1
    }
  },

  /* Its warm light on the floor below it, pulsing with its heartbeat. */
  drawPhoenixFloorLight(this: Game, ctx: CanvasRenderingContext2D): void {
    if (!this.isFinalStage() || this.wave !== "boss" || this.bossPattern !== 5 || this.bossFall > 0) return
    const e = this.enemies.find((q) => q.alive && q.kind === "mega")
    if (!e || this.phoenixArrive >= 0) return
    const beat = this.phoenixHeart()
    const near = clamp(1 - (H - 18 - e.y) / 140, 0.35, 1)
    ctx.save()
    ctx.translate(e.x, H - 20)
    ctx.scale(1, 0.28)
    this.phoenixGlow(ctx, 0, 0, 54, (0.22 + 0.1 * beat) * near, this.phoenixReborn)
    ctx.restore()
  },
}

export type PhoenixMethods = typeof phoenixMethods
