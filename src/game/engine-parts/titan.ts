import type { Game } from "@/game/engine"
import { type Enemy, H, W, clamp, easeInOut, lerp } from "./shared"

// The molten titan (stage 30): where its parts are in titan.png, how it is
// drawn so it looks alive, and where shots hit it.
// These are methods of Game; engine.ts attaches them to Game.prototype.

// How long its defeat lasts: it sinks into the lava, then the crater cools and fades.
export const TITAN_FALL = 2.2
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

  /* Draws the titan picture one row at a time so it moves without changing
     the artwork: the head turns towards the player, and the arms sway (and
     swing out when it attacks, or tremble when it is enraged). */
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
    const lift = attack ? 3 : 0
    const shake = this.titanRage ? Math.round(Math.sin(t * 31)) : 0
    const swayL = Math.sin(t * 1.1) * 1.6 - lift + shake
    const swayR = Math.sin(t * 1.1 + 2.4) * 1.6 + lift - shake
    const w = spr.width
    // On a hit, a faint warm flash is laid over the normal picture.
    const layers: [HTMLCanvasElement, number][] = [[spr, 1]]
    if (flash && this.titanFlash) layers.push([this.titanFlash, 0.3])
    for (const [src, alpha] of layers) {
      ctx.globalAlpha = alpha
      for (let r = 0; r < spr.height; r++) {
        const sy = y + r
        if (sy >= TITAN_RIM + 2) break
        if (r < SHOULDER) {
          const turn = r < NECK ? Math.round((look * 2 * (NECK - r)) / NECK) : 0
          ctx.drawImage(src, 0, r, w, 1, x + turn, sy, w, 1)
          continue
        }
        const reach = (r - SHOULDER) / 100
        ctx.drawImage(src, ARM_L, r, ARM_R - ARM_L, 1, x + ARM_L, sy, ARM_R - ARM_L, 1)
        // An arm raised for a slam (negative lift) folds up; slammed down, it reaches further.
        const liftL = Math.round(this.titanLiftL * reach * 1.4)
        const liftR = Math.round(this.titanLiftR * reach * 1.4)
        const tallL = this.titanLiftL > 0 ? 2 : 1
        const tallR = this.titanLiftR > 0 ? 2 : 1
        ctx.drawImage(src, 0, r, ARM_L, 1, x + Math.round(swayL * reach * 1.6), sy + liftL, ARM_L, tallL)
        ctx.drawImage(src, ARM_R, r, w - ARM_R, 1, x + ARM_R + Math.round(swayR * reach * 1.6), sy + liftR, w - ARM_R, tallR)
      }
    }
    ctx.globalAlpha = 1
  },

  // The eyes: a steady glow that flares when it attacks and burns white-hot when enraged.
  drawTitanEyes(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, look: number, attack: boolean): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.time * (this.titanRage ? 9 : 2.2))
    const hot = attack || this.titanRage || this.titanRoar > 0
    const turn = Math.round((look * 2 * (NECK - 22)) / NECK)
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
      setLift(-18 * easeInOut(clamp(k / 0.34, 0, 1)))
      return
    }
    if (k < 0.44) {
      setLift(lerp(-18, 5, (k - 0.38) / 0.06))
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
    const erupting = t < (this.titanRage ? 0.5 : 0.35)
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
    const t = this.time
    const blink = Math.floor(t * 12) % 2 === 0
    const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 1
    if (this.bossAct === "slam" && this.titanSlamX >= 0) {
      const x = Math.round(this.titanSlamX)
      const range = this.titanRage ? WAVE_RANGE + 8 : WAVE_RANGE
      if (this.titanImpact < 0) {
        // Where it will land: the whole danger zone glows on the floor, brightest in the middle.
        const c = clamp(k / 0.38, 0, 1)
        ctx.globalAlpha = (0.16 + 0.22 * c) * (blink ? 1 : 0.7)
        ctx.fillStyle = "#ff5a12"
        ctx.fillRect(x - range, FLOOR - 12, range * 2 + 1, 16)
        ctx.globalAlpha = 0.3 + 0.4 * c
        ctx.fillStyle = blink ? "#fff6d2" : "#ffb024"
        ctx.fillRect(x - ERUPT, FLOOR - 12, ERUPT * 2 + 1, 16)
        ctx.globalAlpha = 1
        ctx.fillStyle = "#ffb024"
        for (const s of [-1, 1]) ctx.fillRect(x + s * range, FLOOR - 14, 1, 20)
        return
      }
      const it = this.titanImpact
      // The geyser.
      if (it < (this.titanRage ? 0.5 : 0.35)) {
        for (let y = TITAN_RIM - 6; y < H - 14; y += 1) {
          const wob = Math.round(Math.sin(t * 30 + y * 0.4) * 1.5)
          ctx.fillStyle = "#ff5a12"
          ctx.fillRect(x - ERUPT + 2 + wob, y, ERUPT * 2 - 3, 1)
          ctx.fillStyle = (y + Math.floor(t * 60)) % 6 < 3 ? "#fff6d2" : "#ffb024"
          ctx.fillRect(x - 4 + wob, y, 9, 1)
        }
      }
      // The two waves rolling out along the floor.
      const wave = 10 + it * 95
      if (wave <= range) {
        for (const s of [-1, 1]) {
          const wx = Math.round(x + s * wave)
          for (let i = 0; i < 12; i++) {
            ctx.fillStyle = i < 3 ? "#fff6d2" : i < 7 ? "#ffb024" : "#ff5a12"
            ctx.fillRect(wx - 3 + (i % 2), FLOOR - 8 + i, 7 - (i % 2) * 2, 1)
          }
        }
      }
      return
    }
    if (this.bossAct === "eyes" && this.titanBeamL >= 0) {
      for (const [ex, fx] of this.titanEyeBeams(e)) {
        for (let y = EYE_Y; y <= FLOOR + 4; y++) {
          const x = Math.round(ex + ((fx - ex) * (y - EYE_Y)) / (FLOOR - EYE_Y))
          if (!this.titanBeamOn) {
            // Warning: a dotted line to where the beam will start.
            if ((y + Math.floor(t * 30)) % 6 !== 0) continue
            ctx.fillStyle = blink ? "#fff6d2" : "#ff8a3a"
            ctx.fillRect(x, y, 1, 2)
            continue
          }
          ctx.fillStyle = "#ff5a12"
          ctx.fillRect(x - 2, y, 5, 1)
          ctx.fillStyle = blink ? "#ffffff" : "#fff6d2"
          ctx.fillRect(x - 1, y, 3, 1)
        }
        if (this.titanBeamOn) {
          ctx.fillStyle = "#fff6d2"
          const fxr = Math.round(fx)
          ctx.fillRect(fxr - 3, FLOOR + 2, 7, 2)
          if (blink) ctx.fillRect(fxr - 1, FLOOR - 1, 3, 2)
        }
      }
      return
    }
    if (this.bossAct === "burst" && k < 0.46) {
      // The core gathers heat: embers drawn into it and a growing glow.
      const cx = Math.round(e.x)
      const cy = TITAN_TOP + TITAN_CORE.y
      const c = k / 0.46
      const r = 4 + Math.round(c * 6)
      ctx.fillStyle = "#ffb024"
      ctx.globalAlpha = 0.15 + 0.25 * c
      ctx.fillRect(cx - r, cy - Math.round(r / 2), r * 2 + 1, r + 1)
      ctx.fillRect(cx - Math.round(r / 2), cy - r, r + 1, r * 2 + 1)
      ctx.fillRect(cx - Math.round(r * 0.75), cy - Math.round(r * 0.75), Math.round(r * 1.5) + 1, Math.round(r * 1.5) + 1)
      ctx.globalAlpha = 1
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + t * 2
        const d = (1 - ((c * 2 + i / 8) % 1)) * 22 + r
        ctx.fillStyle = i % 2 ? "#fff6d2" : "#ff8a3a"
        ctx.fillRect(Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d), 1, 1)
      }
    }
  },

  // A glow behind the titan's lava orbs so they read against the lava world.
  drawTitanOrbGlow(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const px = Math.round(x)
    const py = Math.round(y)
    ctx.fillStyle = "#ffb024"
    ctx.globalAlpha = 0.25
    ctx.fillRect(px - 2, py - 5, 5, 9)
    ctx.fillRect(px - 4, py - 3, 9, 5)
    ctx.globalAlpha = 1
  },
}

export type TitanMethods = typeof titanMethods
