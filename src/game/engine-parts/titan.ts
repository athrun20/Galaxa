import type { Game } from "@/game/engine"
import { type Bullet, type Enemy, H, W, clamp, easeInOut, lerp } from "./shared"

// The molten titan (stage 30): where its parts are in titan.png, how it is
// drawn so it looks alive, and where shots hit it.
// These are methods of Game; engine.ts attaches them to Game.prototype.

// Its defeat: a last roar, then it bursts, sinks into the lava, and the
// crater cools and fades.
export const TITAN_ROAR = 0.95
export const TITAN_FALL = TITAN_ROAR + 2.2
// Screen y of the top of the picture while it stands in the lake.
export const TITAN_TOP = 30
// The surface of the lava lake: the body is hidden below this line.
export const TITAN_RIM = 130
// The glowing core in the chest: its weak spot.
export const TITAN_CORE = { x: 54, y: 57, r: 9 }
// The eyes.
const EYES: [number, number][] = [
  [46, 21],
  [59, 21],
]
// Rows above this are the head; below SHOULDER the arms hang free of the body.
const NECK = 32
const SHOULDER = 46
// The head turns above HEAD_END, easing to nothing by NECK. The arms bend
// through the shoulder between SHOULDER_TOP and SHOULDER_END.
const HEAD_END = 20
const SHOULDER_TOP = 38
const SHOULDER_END = 58
const ARM_L = 26
const ARM_R = 82
// Below the core, shots fly past its legs (which stand in the lake); from the
// core up, its chest, shoulders, arms and head are armor.
const ARMOR_BOTTOM = TITAN_CORE.y + TITAN_CORE.r


// Attacks. The floor row the player flies along, how far the arms reach out
// from the titan's centre, and the slam's danger zone.
const FLOOR = H - 18
const ARM_REACH = 42
const ERUPT = 13
const WAVE_RANGE = 46
const EYE_Y = TITAN_TOP + 22
// The row the slam's target, pillar and waves sit on: the player's own row.
const SLAM_Y = H - 25

// Eased arm swing and head turn, kept between frames.
const pose = { out: 0, look: 0, turn: 0, dxL: 0, dyL: 0, dxR: 0, dyR: 0 }

// The lava veins in the picture, each pixel with its distance from the core
// (made once), for the heartbeat that pulses out through them.
let veinsOf: HTMLCanvasElement | null = null
let veins: { x: number; y: number; d: number; hot: boolean }[] = []

// Where the eyes and mouth are in the picture.
const EYE_BOXES: [number, number, number, number][] = [
  [45, 21, 5, 4],
  [57, 21, 5, 4],
]
const MOUTH = { x: 54, y: 31 }

// How far a pixel of the picture is moved by the head turn and the arm poses.
function titanShift(px: number, py: number): [number, number] {
  if (py < NECK) {
    const k = py < HEAD_END ? 1 : (NECK - py) / (NECK - HEAD_END)
    return [Math.round(pose.turn * k), 0]
  }
  if (py < SHOULDER_TOP || (px >= ARM_L && px < ARM_R)) return [0, 0]
  const k = clamp((py - SHOULDER_TOP) / (SHOULDER_END - SHOULDER_TOP), 0, 1)
  return px < ARM_L ? [Math.round(pose.dxL * k), Math.round(pose.dyL * k)] : [Math.round(pose.dxR * k), Math.round(pose.dyR * k)]
}

// The scratch canvas the titan is built in each frame, with room around the
// picture for its arms to move.
let bodyCanvas: HTMLCanvasElement | null = null
const PAD_X = 8
const PAD_TOP = 18
const PAD_BOTTOM = 10

let pixelsOf: HTMLCanvasElement | null = null
let pixels: ImageData | null = null
function titanPixels(spr: HTMLCanvasElement): ImageData | null {
  if (pixelsOf === spr) return pixels
  pixelsOf = spr
  pixels = spr.getContext("2d")?.getImageData(0, 0, spr.width, spr.height) ?? null
  return pixels
}

export const titanMethods = {
  /* Where a shot at (x, y) hits the titan: its core (damage), its rock body
     (armor: the shot bounces off), or nothing. */
  titanZone(this: Game, e: Enemy, x: number, y: number): "core" | "armor" | "none" {
    const spr = this.titan
    if (!spr || !this.eruptPlayed) return "none"
    const left = Math.round(e.x - spr.width / 2)
    const px = Math.round(x) - left
    const py = Math.round(y) - TITAN_TOP
    if (Math.abs(px - TITAN_CORE.x) <= TITAN_CORE.r && Math.abs(py - TITAN_CORE.y) <= TITAN_CORE.r) return "core"
    if (py < 0 || py >= ARMOR_BOTTOM || px < 0 || px >= spr.width) return "none"
    const data = titanPixels(spr)
    if (!data) return "none"
    return (data.data[(py * data.width + px) * 4 + 3] ?? 0) > 20 ? "armor" : "none"
  },

  /* Draws the titan so it moves without changing the artwork: the head turns
     a little towards the player, and each arm moves as one solid piece. They
     sway gently, swing out when it attacks, rise and fall for a fist slam,
     and only tremble while it roars. */
  drawTitanRows(
    this: Game,
    ctx: CanvasRenderingContext2D,
    spr: HTMLCanvasElement,
    x: number,
    y: number,
    look: number,
    attack: boolean,
    flash: boolean,
  ): void {
    const t = this.time
    // Eased, so the arms and head glide instead of snapping.
    pose.out += ((attack ? 2 : 0) - pose.out) * 0.12
    // Its gaze follows the player, drifting a little on its own.
    pose.look += (look + Math.sin(t * 0.37) * 0.5 - pose.look) * 0.08
    const roar = this.titanRoar > 0 ? Math.round(Math.sin(t * 31)) : 0
    const out = Math.round(pose.out)
    const dxL = -out + Math.round(Math.sin(t * 0.9) * 0.8) + roar
    const dxR = out + Math.round(Math.sin(t * 0.9 + 2.4) * 0.8) - roar
    // Now and then it clenches a fist, lifting that arm a little.
    const flex = (u: number) => (u > 0 && u < 1 ? Math.sin(u * Math.PI) : 0)
    const cycle = (t % 6.3) / 6.3
    const flexL = attack || this.titanLiftL !== 0 ? 0 : flex((cycle - 0.12) / 0.07)
    const flexR = attack || this.titanLiftR !== 0 ? 0 : flex((cycle - 0.61) / 0.07)
    const dyL = Math.round(this.titanLiftL - flexL * 2)
    const dyR = Math.round(this.titanLiftR - flexR * 2)
    pose.turn = clamp(Math.round(pose.look * 1.4), -1, 1)
    pose.dxL = dxL
    pose.dyL = dyL
    pose.dxR = dxR
    pose.dyR = dyR
    const w = spr.width
    const h = spr.height
    // Built in a scratch canvas first, so the pieces join cleanly and a hit
    // flash tints the whole titan once.
    if (!bodyCanvas) bodyCanvas = document.createElement("canvas")
    const bw = w + PAD_X * 2
    const bh = h + PAD_TOP + PAD_BOTTOM
    if (bodyCanvas.width !== bw || bodyCanvas.height !== bh) {
      bodyCanvas.width = bw
      bodyCanvas.height = bh
    }
    const g = bodyCanvas.getContext("2d")
    if (!g) return
    g.imageSmoothingEnabled = false
    g.globalCompositeOperation = "source-over"
    g.clearRect(0, 0, bw, bh)
    const ox0 = PAD_X
    const oy0 = PAD_TOP
    // Head: turns a little, eased into the neck so nothing tears.
    for (let r = 0; r < SHOULDER_TOP; r++) {
      const [ox] = titanShift(50, r)
      g.drawImage(spr, 0, r, w, 1, ox0 + ox, oy0 + r, w, 1)
    }
    // Shoulders and arms: each arm bends gradually through the shoulder, so it
    // stays attached at the top and moves fully further down. A row that moved
    // down is stretched over the space it left, and any gap at the joint is
    // filled with the arm's own edge.
    const prev = [0, 0]
    for (let r = SHOULDER_TOP; r < h; r++) {
      g.drawImage(spr, ARM_L, r, ARM_R - ARM_L, 1, ox0 + ARM_L, oy0 + r, ARM_R - ARM_L, 1)
      ;[
        [0, ARM_L, ARM_L - 1],
        [ARM_R, w - ARM_R, ARM_R],
      ].forEach(([sx, sw, edge], side) => {
        const [ox, oy] = titanShift(sx!, r)
        const last = prev[side]!
        const top = oy > last ? r + last : r + oy
        const tall = r + oy - top + 1
        prev[side] = oy
        g.drawImage(spr, sx!, r, sw!, 1, ox0 + sx! + ox, oy0 + top, sw!, tall)
        if (side === 0 && ox < 0) g.drawImage(spr, edge!, r, 1, 1, ox0 + ARM_L + ox, oy0 + top, -ox, tall)
        if (side === 1 && ox > 0) g.drawImage(spr, edge!, r, 1, 1, ox0 + ARM_R, oy0 + top, ox, tall)
      })
    }
    if (flash) {
      // On a hit, a faint warm flash over the whole titan.
      g.globalCompositeOperation = "source-atop"
      g.fillStyle = "rgba(255, 236, 200, 0.3)"
      g.fillRect(0, 0, bw, bh)
      g.globalCompositeOperation = "source-over"
    }
    ctx.drawImage(bodyCanvas, x - ox0, y - oy0)
    ctx.globalAlpha = 1
  },

  // The eyes: a steady glow that flares when it attacks and burns white-hot when enraged.
  drawTitanEyes(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, look: number, attack: boolean): void {
    if (this.titanBlinking()) return
    const pulse = 0.5 + 0.5 * Math.sin(this.time * (this.titanRage ? 9 : 2.2))
    const hot = attack || this.titanRage || this.titanRoar > 0
    const turn = titanShift(50, 22)[0]
    for (const [ex, ey] of EYES) {
      const cx = x + ex + turn
      const cy = y + ey
      ctx.globalAlpha = hot ? 0.35 + 0.35 * pulse : 0.18 + 0.15 * pulse
      ctx.fillStyle = this.titanRage ? "#ffe08a" : "#ff8a3a"
      ctx.fillRect(cx - 2, cy - 1, 6, 4)
      ctx.globalAlpha = 1
      ctx.fillStyle = hot && pulse > 0.4 ? "#ffffff" : "#fff6d2"
      ctx.fillRect(cx, cy, 2, 2)
    }
  },

  // The lava surface where the titan stands: a rippling, bubbling edge that hides the cut.
  drawTitanWaterline(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, spr: HTMLCanvasElement): void {
    const data = titanPixels(spr)
    const row = TITAN_RIM - y
    if (!data || row < 0 || row >= data.height) return
    const t = this.time
    for (let px = -3; px < data.width + 3; px++) {
      const cx = Math.min(data.width - 1, Math.max(0, px))
      let near = false
      for (let d = -3; d <= 3 && !near; d++) {
        const q = cx + d
        if (q >= 0 && q < data.width && (data.data[(row * data.width + q) * 4 + 3] ?? 0) > 20) near = true
      }
      if (!near) continue
      const sx = x + px
      if (sx < 0 || sx >= W) continue
      // Lava lapping against its body: a wavy surface with bright crests.
      const wave = Math.sin(t * 5 + px * 0.55) + Math.sin(t * 3.1 - px * 0.23) * 0.8 + Math.sin(px * 1.7) * 0.3
      const top = TITAN_RIM - 1 - Math.round((wave + 2) * 0.9)
      ctx.fillStyle = "#c43a0a"
      ctx.fillRect(sx, TITAN_RIM, 1, 2)
      ctx.fillStyle = "#ff5a12"
      ctx.fillRect(sx, top + 1, 1, TITAN_RIM - top)
      ctx.fillStyle = wave > 1.25 ? "#fff6d2" : wave > 0.2 ? "#ffb024" : "#ff7a1a"
      ctx.fillRect(sx, top, 1, 1)
      if ((px + Math.floor(t * 3)) % 17 === 0) {
        // A scrap of dark crust bobbing on the surface.
        ctx.fillStyle = "#2a1410"
        ctx.fillRect(sx, top + 1, 2, 1)
      }
    }
    // Bubbles and splashes along the waterline.
    for (let i = 0; i < 4; i++) {
      const life = (t * 0.9 + i * 0.27) % 1
      const bx = x + 8 + ((i * 37 + Math.floor(t * 0.9 + i * 0.27) * 23) % (data.width - 16))
      const by = TITAN_RIM - 2 - Math.round(Math.sin(life * Math.PI) * 5)
      ctx.globalAlpha = 1 - life * 0.6
      ctx.fillStyle = life < 0.5 ? "#fff6d2" : "#ff8a3a"
      ctx.fillRect(bx, by, 1, 1)
      ctx.globalAlpha = 1
    }
  },

  /* Fist slam: it wades until one arm hangs over the player and raises it
     (the floor glows where it will land), then smashes it into the lava: a
     geyser erupts there and two lava waves roll out along the floor. */
  runTitanSlam(this: Game, e: Enemy, k: number): void {
    const dur = this.bossActDur
    if (!e.shotB) {
      // Pick the arm on the player's side, and wade so it hangs over them.
      e.shotB = true
      const s = this.player.x < e.x ? -1 : 1
      this.bossLane = clamp(this.player.x - s * ARM_REACH, 58, W - 58)
      this.titanSlamX = e.x + s * ARM_REACH
      this.titanImpact = -1
      this.sfx.magmaCharge()
    }
    const arm = this.titanSlamX < e.x ? -1 : 1
    const setLift = (v: number) => {
      if (arm < 0) this.titanLiftL = v
      else this.titanLiftR = v
    }
    if (k < 0.38) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      const d = easeInOut(clamp(k / 0.3, 0, 1))
      e.x = lerp(this.bossFromX, this.bossLane, d)
      this.titanSlamX = clamp(e.x + arm * ARM_REACH, 6, W - 6)
      setLift(-14 * easeInOut(clamp(k / 0.34, 0, 1)))
      return
    }
    if (k < 0.44) {
      setLift(lerp(-14, 5, (k - 0.38) / 0.06))
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.titanImpact = 0
      this.sfx.magmaBlast()
      this.sfx.explode(true)
      this.bump(0.7)
      this.burst(this.titanSlamX, TITAN_RIM, "#ffb024", 12)
      this.burst(this.titanSlamX, TITAN_RIM, "#fff6d2", 6)
    }
    this.titanImpact = (k - 0.44) * dur
    setLift(lerp(5, 0, clamp((k - 0.5) / 0.3, 0, 1)))
    this.bossPose = k < 0.7 ? "attack" : "idle"
    const t = this.titanImpact
    const dx = Math.abs(this.player.x - this.titanSlamX)
    const range = this.titanRage ? WAVE_RANGE + 8 : WAVE_RANGE
    // The pillar bursts up from the floor a moment after the fist lands.
    const erupting = t > 0.04 && t < (this.titanRage ? 0.5 : 0.38)
    const wave = 10 + t * 95
    const hit = (erupting && dx <= ERUPT) || (wave <= range && Math.abs(dx - wave) <= 4)
    if (hit && this.player.y > FLOOR - 26) this.nickFrost()
  },

  /* Eye beams: the eyes charge while dotted lines show where two beams will
     start, out at the sides; then the beams sweep in towards its centre and
     stop just short of each other (and sweep back out when enraged). */
  runTitanEyes(this: Game, e: Enemy, k: number): void {
    const near = (side: number) => clamp(e.x + side * 9, 4, W - 4)
    const far = (side: number) => clamp(e.x + side * 66, 4, W - 4)
    if (k < 0.04) {
      this.titanBeamOn = false
      this.sfx.magmaCharge()
    }
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.3)
    if (k < 0.3) {
      this.titanBeamL = far(-1)
      this.titanBeamR = far(1)
      return
    }
    const end = this.titanRage ? 0.88 : 0.8
    if (k >= end) {
      this.titanBeamOn = false
      this.titanBeamL = -1
      this.titanBeamR = -1
      this.bossPose = "idle"
      return
    }
    if (!this.titanBeamOn) {
      this.titanBeamOn = true
      this.sfx.wingLance(true)
    }
    const u = (k - 0.3) / (end - 0.3)
    const d = easeInOut(this.titanRage ? (u < 0.5 ? u * 2 : 2 - u * 2) : clamp(u / 0.8, 0, 1))
    this.titanBeamL = lerp(far(-1), near(-1), d)
    this.titanBeamR = lerp(far(1), near(1), d)
    for (const [ex, fx] of this.titanEyeBeams(e)) {
      const at = ex + ((fx - ex) * (this.player.y - EYE_Y)) / (FLOOR - EYE_Y)
      if (Math.abs(this.player.x - at) <= 3) this.nickFrost()
    }
  },

  // Each eye beam as [eye x, floor x].
  titanEyeBeams(this: Game, e: Enemy): [number, number][] {
    const left = Math.round(e.x - (this.titan?.width ?? 109) / 2)
    return [
      [left + EYES[0]![0] + 1, this.titanBeamL],
      [left + EYES[1]![0] + 1, this.titanBeamR],
    ]
  },

  /* Core overload: the core glows and opens (it takes double damage while
     open), then fires a fan of lava orbs downwards with gaps between them;
     enraged, it fires a second fan in between. */
  runTitanBurst(this: Game, e: Enemy, k: number): void {
    if (k < 0.04) this.sfx.magmaCharge()
    if (k < 0.46) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      e.open = true
      return
    }
    const cx = e.x
    const cy = TITAN_TOP + TITAN_CORE.y
    const fan = (offset: number) => {
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * (0.12 + (0.76 * (i + offset)) / 8)
        this.armTitanOrb(cx, cy + 4, Math.cos(a) * 44, Math.sin(a) * 44)
      }
      this.sfx.magmaBlast()
      this.bump(0.3)
    }
    if (!e.shotA) {
      e.shotA = true
      fan(0)
    }
    if (this.titanRage && !e.shotB && k > 0.64) {
      e.shotB = true
      fan(0.5)
    }
    this.bossPose = k < 0.7 ? "attack" : "idle"
  },

  // A lava orb from the core burst (its own cap, so a full fan always fires).
  armTitanOrb(this: Game, x: number, y: number, vx: number, vy: number): void {
    let orbs = 0
    for (const b of this.bullets) if (b.alive && !b.friendly && b.style === "magma") orbs++
    if (orbs >= 20) return
    const b = this.allocBullet()
    if (!b) return
    b.alive = true
    b.friendly = false
    b.pierce = false
    b.style = "magma"
    b.hits.length = 0
    b.hunt = 0
    b.arc = 0
    b.wide = 0
    b.x = x
    b.y = y
    b.vx = vx
    b.vy = vy
  },

  // Warnings and effects for the titan's attacks, drawn over everything else.
  drawTitanAttacks(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.bossPattern !== 7 || this.stage !== 30 || this.wave !== "boss") return
    const e = this.enemies.find((q) => q.alive && q.kind === "mega")
    if (!e) return
    const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 1
    if (this.bossAct === "slam" && this.titanSlamX >= 0) {
      const range = this.titanRage ? WAVE_RANGE + 8 : WAVE_RANGE
      if (this.titanImpact < 0) this.drawSlamWarning(ctx, this.titanSlamX, range, clamp(k / 0.38, 0, 1))
      else this.drawSlamImpact(ctx, this.titanSlamX, range, this.titanImpact)
      return
    }
    if (this.bossAct === "eyes" && this.titanBeamL >= 0) {
      this.drawTitanBeams(ctx, e, k)
      return
    }
    if (this.bossAct === "burst") this.drawCoreBurst(ctx, e, k)
  },

  /* Eye beams: while the eyes charge, dashed lines show where the beams will
     start; then each beam is a soft orange haze around a fiery body and a
     flickering white-hot core, flaring at the eye and throwing sparks where it
     scorches the floor. */
  drawTitanBeams(this: Game, ctx: CanvasRenderingContext2D, e: Enemy, k: number): void {
    const t = this.time
    const beams = this.titanEyeBeams(e)
    ctx.save()
    ctx.lineCap = "round"
    for (const [ex, fx] of beams) {
      const floor = FLOOR + 2
      if (!this.titanBeamOn) {
        const c = clamp(k / 0.3, 0, 1)
        ctx.setLineDash([3, 4])
        ctx.lineDashOffset = -t * 30
        ctx.lineWidth = 1
        ctx.strokeStyle = `rgba(255, 214, 140, ${0.35 + 0.5 * c})`
        ctx.beginPath()
        ctx.moveTo(ex, EYE_Y + 2)
        ctx.lineTo(fx, floor)
        ctx.stroke()
        ctx.setLineDash([])
        this.glowAt(ctx, ex, EYE_Y, 2 + c * 5, 0.4 + 0.5 * c)
        this.glowAt(ctx, fx, floor, 3 + c * 4, 0.25 + 0.35 * c, 0.3)
        continue
      }
      const flick = 0.85 + 0.15 * Math.sin(t * 50 + ex)
      for (const [width, color] of [
        [8, "rgba(255, 90, 18, 0.28)"],
        [4.5, "rgba(255, 120, 26, 0.85)"],
        [2.6, "rgba(255, 196, 70, 0.95)"],
        [1.2, `rgba(255, 255, 240, ${flick})`],
      ] as [number, string][]) {
        ctx.lineWidth = width
        ctx.strokeStyle = color
        ctx.beginPath()
        ctx.moveTo(ex, EYE_Y + 1)
        ctx.lineTo(fx, floor)
        ctx.stroke()
      }
      // Heat running down the beam.
      for (let i = 0; i < 4; i++) {
        const f = (t * 2.2 + i / 4) % 1
        ctx.fillStyle = `rgba(255, 255, 240, ${0.8 * (1 - f)})`
        ctx.beginPath()
        ctx.arc(ex + (fx - ex) * f, EYE_Y + (floor - EYE_Y) * f, 1.4, 0, Math.PI * 2)
        ctx.fill()
      }
      this.glowAt(ctx, ex, EYE_Y, 6, 0.9)
      // Where it scorches the floor: a glow and sparks.
      this.glowAt(ctx, fx, floor, 9, 0.8, 0.35)
      for (let i = 0; i < 6; i++) {
        const f = (t * 3 + i / 6) % 1
        const dir = i % 2 ? 1 : -1
        ctx.fillStyle = `rgba(255, 214, 120, ${1 - f})`
        ctx.beginPath()
        ctx.arc(fx + dir * f * (6 + (i % 3) * 4), floor - Math.sin(f * Math.PI) * (5 + (i % 3) * 2), 0.9, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    ctx.restore()
  },

  /* Core burst: a glow swells in the chest with embers spiralling in; when it
     fires, a shockwave ring bursts out of the core. */
  drawCoreBurst(this: Game, ctx: CanvasRenderingContext2D, e: Enemy, k: number): void {
    const t = this.time
    const cx = e.x
    const cy = TITAN_TOP + TITAN_CORE.y
    if (k < 0.46) {
      const c = k / 0.46
      this.glowAt(ctx, cx, cy, 6 + c * 12 + Math.sin(t * 20) * c, 0.35 + 0.55 * c)
      for (let i = 0; i < 10; i++) {
        const f = (c * 2.5 + i / 10) % 1
        const a = (Math.PI * 2 * i) / 10 + t * 2.5 + f * 2
        const d = (1 - f) * 26 + 4
        ctx.fillStyle = i % 2 ? `rgba(255, 246, 210, ${0.4 + 0.6 * f})` : `rgba(255, 138, 58, ${0.4 + 0.6 * f})`
        ctx.beginPath()
        ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, 1, 0, Math.PI * 2)
        ctx.fill()
      }
      return
    }
    const age = (k - 0.46) * this.bossActDur
    if (age < 0.45) {
      const r = 6 + age * 120
      ctx.lineWidth = 2
      ctx.strokeStyle = `rgba(255, 220, 140, ${0.8 * (1 - age / 0.45)})`
      ctx.beginPath()
      ctx.arc(cx, cy + 4, r, 0, Math.PI * 2)
      ctx.stroke()
      this.glowAt(ctx, cx, cy, 14 * (1 - age / 0.45) + 4, 0.9 * (1 - age / 0.45))
    }
  },

  // A soft round glow: white-hot in the middle, fading through orange. `squash` flattens it.
  glowAt(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, r: number, a: number, squash = 1): void {
    if (r <= 0 || a <= 0) return
    ctx.save()
    ctx.translate(x, y)
    ctx.scale(1, squash)
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r)
    g.addColorStop(0, `rgba(255, 255, 235, ${a})`)
    g.addColorStop(0.35, `rgba(255, 190, 60, ${a * 0.75})`)
    g.addColorStop(1, "rgba(255, 90, 18, 0)")
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(0, 0, r, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  },

  // A lava orb from the core burst: a round, glowing orb with a short fiery trail.
  drawTitanOrb(this: Game, ctx: CanvasRenderingContext2D, b: Bullet): void {
    const sp = Math.hypot(b.vx, b.vy) || 1
    const tx = b.x - (b.vx / sp) * 9
    const ty = b.y - (b.vy / sp) * 9
    ctx.save()
    ctx.lineCap = "round"
    const trail = ctx.createLinearGradient(tx, ty, b.x, b.y)
    trail.addColorStop(0, "rgba(255, 90, 18, 0)")
    trail.addColorStop(1, "rgba(255, 150, 40, 0.85)")
    ctx.strokeStyle = trail
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(tx, ty)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
    ctx.restore()
    this.glowAt(ctx, b.x, b.y, 5.5, 0.55)
    const body = ctx.createRadialGradient(b.x - 0.6, b.y - 0.6, 0, b.x, b.y, 3)
    body.addColorStop(0, "#ffffff")
    body.addColorStop(0.4, "#ffd27a")
    body.addColorStop(0.8, "#ff6a14")
    body.addColorStop(1, "#b02808")
    ctx.fillStyle = body
    ctx.beginPath()
    ctx.arc(b.x, b.y, 3, 0, Math.PI * 2)
    ctx.fill()
  },

  /* The slam's warning: a glowing target on the floor with a ring closing in
     on it, heat rising from it, and the raised fist glowing. */
  drawSlamWarning(this: Game, ctx: CanvasRenderingContext2D, x: number, range: number, c: number): void {
    const t = this.time
    const fy = SLAM_Y
    const pulse = 0.75 + 0.25 * Math.sin(t * 16)
    ctx.save()
    ctx.translate(x, fy)
    ctx.scale(1, 0.24)
    const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, range)
    glow.addColorStop(0, `rgba(255, 250, 225, ${(0.45 + 0.5 * c) * pulse})`)
    glow.addColorStop(ERUPT / range, `rgba(255, 196, 60, ${(0.35 + 0.45 * c) * pulse})`)
    glow.addColorStop(0.8, `rgba(255, 110, 30, ${(0.2 + 0.3 * c) * pulse})`)
    glow.addColorStop(1, "rgba(255, 90, 18, 0)")
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(0, 0, range, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    // The edge of the danger zone, and a ring closing in on where the pillar will burst up.
    ctx.lineWidth = 1.5
    ctx.strokeStyle = `rgba(255, 196, 60, ${0.55 + 0.35 * c * pulse})`
    ctx.beginPath()
    ctx.ellipse(x, fy, range, range * 0.24, 0, 0, Math.PI * 2)
    ctx.stroke()
    const ring = lerp(range, ERUPT, easeInOut(c))
    ctx.lineWidth = 2
    ctx.strokeStyle = `rgba(255, 255, 240, ${0.6 + 0.4 * c})`
    ctx.beginPath()
    ctx.ellipse(x, fy, ring, ring * 0.24, 0, 0, Math.PI * 2)
    ctx.stroke()
    // A faint ghost of the pillar that is coming.
    const ghost = ctx.createLinearGradient(0, fy - 60, 0, fy)
    ghost.addColorStop(0, "rgba(255, 176, 36, 0)")
    ghost.addColorStop(1, `rgba(255, 196, 60, ${0.3 * c * pulse})`)
    ctx.fillStyle = ghost
    ctx.beginPath()
    ctx.moveTo(x - ERUPT, fy)
    ctx.quadraticCurveTo(x, fy - 70 * c, x + ERUPT, fy)
    ctx.closePath()
    ctx.fill()
    // Heat shimmering up from the target.
    for (let i = 0; i < 6; i++) {
      const life = (t * 1.6 + i / 6) % 1
      const px = x + Math.sin(i * 2.3 + t) * ERUPT * 0.9
      const py = fy - life * 16
      ctx.fillStyle = `rgba(255, 224, 140, ${(1 - life) * (0.4 + 0.5 * c)})`
      ctx.beginPath()
      ctx.arc(px, py, 0.8, 0, Math.PI * 2)
      ctx.fill()
    }
    // The fist, raised over the lava, glows hotter as it gathers strength.
    const fist = ctx.createRadialGradient(x, TITAN_RIM - 4, 0, x, TITAN_RIM - 4, 6 + c * 8)
    fist.addColorStop(0, `rgba(255, 246, 210, ${0.35 + 0.5 * c})`)
    fist.addColorStop(0.5, `rgba(255, 138, 36, ${0.25 + 0.35 * c})`)
    fist.addColorStop(1, "rgba(255, 90, 18, 0)")
    ctx.fillStyle = fist
    ctx.beginPath()
    ctx.arc(x, TITAN_RIM - 4, 6 + c * 8, 0, Math.PI * 2)
    ctx.fill()
  },

  /* The slam landing: a flash and a crown of splashing lava where the fist
     strikes, a glowing crack racing to the target, a pillar of lava bursting
     up from the floor there, and two curling waves with a shockwave ring. */
  drawSlamImpact(this: Game, ctx: CanvasRenderingContext2D, x: number, range: number, it: number): void {
    const t = this.time
    const fy = SLAM_Y
    const end = this.titanRage ? 0.5 : 0.38
    // Flash where the fist hits the lava.
    if (it < 0.22) {
      const r = 10 + it * 90
      const flash = ctx.createRadialGradient(x, TITAN_RIM, 0, x, TITAN_RIM, r)
      flash.addColorStop(0, `rgba(255, 255, 240, ${0.85 * (1 - it / 0.22)})`)
      flash.addColorStop(0.4, `rgba(255, 176, 36, ${0.5 * (1 - it / 0.22)})`)
      flash.addColorStop(1, "rgba(255, 90, 18, 0)")
      ctx.fillStyle = flash
      ctx.beginPath()
      ctx.arc(x, TITAN_RIM, r, 0, Math.PI * 2)
      ctx.fill()
    }
    // A crown of lava splashing up where the fist landed.
    if (it < 0.7) {
      for (let i = 0; i < 12; i++) {
        const a = Math.PI * (1.08 + (0.84 * i) / 11)
        const sp = 46 + (i % 3) * 16
        const px = x + Math.cos(a) * sp * it
        const py = TITAN_RIM + Math.sin(a) * sp * it + 150 * it * it
        if (py > TITAN_RIM + 2) continue
        ctx.fillStyle = i % 3 === 0 ? "#fff6d2" : "#ffb024"
        ctx.beginPath()
        ctx.arc(px, py, 1.3 - it, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    // A glowing crack racing through the ground to the target.
    if (it < end + 0.1) {
      const p = clamp(it / 0.05, 0, 1)
      const crack = ctx.createLinearGradient(0, TITAN_RIM, 0, fy)
      const fade = 1 - clamp((it - end) / 0.1, 0, 1)
      crack.addColorStop(0, `rgba(255, 176, 36, ${0.9 * fade})`)
      crack.addColorStop(1, `rgba(255, 246, 210, ${0.9 * fade})`)
      ctx.strokeStyle = crack
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(x, TITAN_RIM + 1)
      for (let yy = TITAN_RIM + 1; yy <= TITAN_RIM + (fy - TITAN_RIM) * p; yy += 4) ctx.lineTo(x + Math.sin(yy * 0.9) * 1.5, yy)
      ctx.stroke()
    }
    // The pillar of lava bursting up from the floor.
    if (it > 0.04 && it < end + 0.12) {
      const life = (it - 0.04) / (end - 0.04)
      const rise = clamp(life / 0.2, 0, 1)
      const sink = clamp((it - end) / 0.12, 0, 1)
      const tall = 74 * (1 - (1 - rise) * (1 - rise)) * (1 - sink)
      const base = fy + 4
      const top = base - tall
      const half = (yy: number) => {
        const u = (base - yy) / Math.max(1, tall)
        return (ERUPT - u * (ERUPT - 3)) * (1 - sink * 0.5) + Math.sin(t * 26 + yy * 0.35) * 1.2
      }
      const body = ctx.createLinearGradient(0, top, 0, base)
      body.addColorStop(0, "rgba(255, 90, 18, 0.9)")
      body.addColorStop(0.35, "rgba(255, 150, 30, 0.95)")
      body.addColorStop(1, "rgba(255, 236, 170, 1)")
      ctx.fillStyle = body
      ctx.beginPath()
      ctx.moveTo(x - half(base), base)
      for (let yy = base; yy >= top; yy -= 3) ctx.lineTo(x - half(yy), yy)
      ctx.quadraticCurveTo(x, top - 6, x + half(top), top)
      for (let yy = top; yy <= base; yy += 3) ctx.lineTo(x + half(yy), yy)
      ctx.closePath()
      ctx.fill()
      // The white-hot core.
      const core = ctx.createLinearGradient(0, top, 0, base)
      core.addColorStop(0, "rgba(255, 246, 210, 0)")
      core.addColorStop(0.3, "rgba(255, 246, 210, 0.85)")
      core.addColorStop(1, "rgba(255, 255, 255, 0.95)")
      ctx.fillStyle = core
      ctx.beginPath()
      ctx.moveTo(x - half(base) * 0.4, base)
      ctx.quadraticCurveTo(x, top - 2, x + half(base) * 0.4, base)
      ctx.closePath()
      ctx.fill()
      // Spray off the top.
      for (let i = 0; i < 8; i++) {
        const f = (t * 2.4 + i / 8) % 1
        const dir = i % 2 ? 1 : -1
        const px = x + dir * (2 + f * (8 + (i % 4) * 3))
        const py = top - 2 - Math.sin(f * Math.PI) * 10
        ctx.fillStyle = `rgba(255, 214, 120, ${(1 - f) * (1 - sink)})`
        ctx.beginPath()
        ctx.arc(px, py, 1, 0, Math.PI * 2)
        ctx.fill()
      }
    }
    // Two lava waves curling outwards along the floor, with a shockwave ring.
    const wave = 10 + it * 95
    if (wave <= range + 4) {
      const fade = 1 - clamp((wave - range * 0.7) / (range * 0.3 + 4), 0, 1)
      ctx.strokeStyle = `rgba(255, 246, 210, ${0.6 * fade})`
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.ellipse(x, fy + 2, wave + 3, (wave + 3) * 0.24, 0, 0, Math.PI * 2)
      ctx.stroke()
      for (const s of [-1, 1]) {
        const wx = x + s * wave
        const crest = ctx.createLinearGradient(0, fy - 10, 0, fy + 5)
        crest.addColorStop(0, `rgba(255, 246, 210, ${fade})`)
        crest.addColorStop(0.45, `rgba(255, 150, 30, ${0.95 * fade})`)
        crest.addColorStop(1, "rgba(255, 90, 18, 0)")
        ctx.fillStyle = crest
        ctx.beginPath()
        ctx.moveTo(wx - s * 11, fy + 5)
        ctx.quadraticCurveTo(wx - s * 3, fy - 11, wx + s * 4, fy - 7)
        ctx.quadraticCurveTo(wx + s * 1, fy - 3, wx + s * 5, fy + 5)
        ctx.closePath()
        ctx.fill()
        // Foam left behind the wave.
        for (let i = 1; i <= 3; i++) {
          ctx.fillStyle = `rgba(255, 176, 36, ${(0.6 - i * 0.15) * fade})`
          ctx.beginPath()
          ctx.arc(wx - s * (4 + i * 5), fy + 2 - (i % 2), 1, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
  },

  /* Its last roar (p from 0 to 1): rays of light burst from the core, the
     eyes blaze, shockwaves ripple out from its head, and it ends in a flash. */
  drawTitanRoar(this: Game, ctx: CanvasRenderingContext2D, cx: number, p: number): void {
    const t = this.time
    const left = Math.round(cx - (this.titan?.width ?? 109) / 2)
    const top = TITAN_TOP - Math.round(p * 2)
    const core = { x: left + TITAN_CORE.x, y: top + TITAN_CORE.y }
    // Rays from the core, growing as the roar builds.
    ctx.save()
    ctx.lineCap = "round"
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI * 2 * i) / 10 + t * 0.8 + (i % 2) * 0.2
      const len = (18 + (i % 3) * 10) * (0.3 + p * 1.2)
      const ray = ctx.createLinearGradient(core.x, core.y, core.x + Math.cos(a) * len, core.y + Math.sin(a) * len)
      ray.addColorStop(0, `rgba(255, 250, 225, ${0.4 + 0.5 * p})`)
      ray.addColorStop(1, "rgba(255, 150, 40, 0)")
      ctx.strokeStyle = ray
      ctx.lineWidth = 1.5 + p * 2
      ctx.beginPath()
      ctx.moveTo(core.x, core.y)
      ctx.lineTo(core.x + Math.cos(a) * len, core.y + Math.sin(a) * len)
      ctx.stroke()
    }
    ctx.restore()
    this.glowAt(ctx, core.x, core.y, 8 + p * 16, 0.6 + 0.4 * p)
    for (const [ex, ey] of EYES) this.glowAt(ctx, left + ex + 1, top + ey + 1, 4 + p * 4, 0.9)
    // Roar shockwaves rippling out from its head.
    const head = { x: left + 54, y: top + 26 }
    for (let i = 0; i < 3; i++) {
      const age = (t * 1.8 + i / 3) % 1
      ctx.lineWidth = 1.5
      ctx.strokeStyle = `rgba(255, 220, 150, ${(1 - age) * 0.6})`
      ctx.beginPath()
      ctx.ellipse(head.x, head.y, 8 + age * 60, (8 + age * 60) * 0.7, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
    // It ends in a flash as it bursts.
    if (p > 0.75) {
      const f = (p - 0.75) / 0.25
      this.glowAt(ctx, core.x, core.y, 20 + f * 70, 0.85 * f)
    }
  },

  /* The titan's living details, drawn over its body: a heartbeat that pulses
     out from the core through every lava vein, blinking eyes, the core
     flaring when it is hit, and smoke from its mouth and shoulders. */
  drawTitanLife(this: Game, ctx: CanvasRenderingContext2D, spr: HTMLCanvasElement, x: number, y: number, hurt: boolean): void {
    const t = this.time
    if (veinsOf !== spr) {
      veinsOf = spr
      veins = []
      const data = spr.getContext("2d")?.getImageData(0, 0, spr.width, spr.height)
      if (data) {
        for (let py = 0; py < spr.height; py++) {
          for (let px = 0; px < spr.width; px++) {
            const i = (py * spr.width + px) * 4
            const r = data.data[i] ?? 0
            const g = data.data[i + 1] ?? 0
            const b = data.data[i + 2] ?? 0
            if ((data.data[i + 3] ?? 0) > 20 && r > 180 && g > 60 && b < 90) {
              veins.push({ x: px, y: py, d: Math.hypot(px - TITAN_CORE.x, (py - TITAN_CORE.y) * 1.1), hot: g > 170 })
            }
          }
        }
      }
    }
    const offset = titanShift
    // Heartbeat: a double beat ("lub-dub"), faster when enraged.
    const period = this.titanRage ? 0.95 : 1.6
    const beat = t % period
    for (const delay of [0, 0.2]) {
      const age = beat - delay
      if (age < 0 || age > 1.3) continue
      const front = age * 85
      const fade = 1 - age / 1.3
      // The whole network lights up for a moment on each thump...
      const thump = age < 0.35 ? (1 - age / 0.35) * (delay ? 0.25 : 0.4) : 0
      for (const v of veins) {
        const gap = Math.abs(v.d - front)
        // ...and a bright wave runs out from the core.
        const wave = gap < 5 ? (1 - gap / 5) * fade * (delay ? 0.75 : 1) : 0
        const a = Math.max(wave, thump)
        if (a <= 0.02) continue
        const [ox, oy] = offset(v.x, v.y)
        ctx.globalAlpha = a
        ctx.fillStyle = v.hot || gap < 2 ? "#ffffff" : "#ffe08a"
        ctx.fillRect(x + v.x + ox, y + v.y + oy, 1, 1)
      }
      if (age < 0.25) this.glowAt(ctx, x + TITAN_CORE.x, y + TITAN_CORE.y, 7 + (1 - age / 0.25) * 6, (delay ? 0.45 : 0.7) * (1 - age / 0.25))
    }
    ctx.globalAlpha = 1
    // Hit: the core flares.
    if (hurt) this.glowAt(ctx, x + TITAN_CORE.x, y + TITAN_CORE.y, 12, 0.8)
    // Blink: the eyes shut briefly every few seconds (not while it roars or attacks).
    if (this.titanBlinking()) {
      for (const [ex, ey, w, h] of EYE_BOXES) {
        ctx.fillStyle = "#241c22"
        const [ox] = titanShift(ex, ey)
        ctx.fillRect(x + ex + ox, y + ey, w, h)
        ctx.fillStyle = "#4a3a3e"
        ctx.fillRect(x + ex + ox, y + ey + h - 1, w, 1)
      }
    }
    // Smoke from its mouth as it breathes out, and heat steaming off its shoulders.
    const breath = Math.sin(t * 1.15)
    const puffs: [number, number, number, number][] = [
      [MOUTH.x + titanShift(MOUTH.x, MOUTH.y)[0], MOUTH.y, 0, breath < -0.2 ? 1 : 0.25],
      [20 + titanShift(20, SHOULDER - 8)[0], SHOULDER - 8, -1, 0.55],
      [88 + titanShift(88, SHOULDER - 8)[0], SHOULDER - 8, 1, 0.55],
    ]
    puffs.forEach(([px, py, drift, strength], n) => {
      for (let i = 0; i < 4; i++) {
        const life = (t * 0.55 + i / 4 + n * 0.13) % 1
        const r = 1.2 + life * 4
        const sx = x + px + drift * life * 6 + Math.sin(t * 1.7 + i + n) * life * 2
        const sy = y + py - life * 22
        const a = (1 - life) * 0.32 * strength
        if (a <= 0.01) continue
        ctx.fillStyle = `rgba(${life < 0.3 ? "200, 150, 120" : "170, 156, 160"}, ${a * 1.3})`
        ctx.beginPath()
        ctx.arc(sx, sy, r, 0, Math.PI * 2)
        ctx.fill()
      }
    })
  },

  // Whether its eyes are shut for a blink right now.
  titanBlinking(this: Game): boolean {
    if (this.titanRoar > 0 || this.bossPose === "attack" || this.bossWind > 0) return false
    const p = this.time % 3.7
    return p < 0.13 || (Math.floor(this.time / 3.7) % 3 === 1 && p > 0.3 && p < 0.42)
  },
}

export type TitanMethods = typeof titanMethods
