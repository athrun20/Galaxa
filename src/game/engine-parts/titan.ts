import type { Game } from "@/game/engine"
import { type Enemy, W } from "./shared"

// The molten titan (stage 30): where its parts are in titan.png, how it is
// drawn so it looks alive, and where shots hit it.
// These are methods of Game; engine.ts attaches them to Game.prototype.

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
    if (flash && this.titanFlash) layers.push([this.titanFlash, 0.45])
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
        ctx.drawImage(src, 0, r, ARM_L, 1, x + Math.round(swayL * reach * 1.6), sy, ARM_L, 1)
        ctx.drawImage(src, ARM_R, r, w - ARM_R, 1, x + ARM_R + Math.round(swayR * reach * 1.6), sy, w - ARM_R, 1)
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
      const wave = Math.sin(t * 5 + px * 0.6) + Math.sin(t * 3.1 - px * 0.27)
      const top = TITAN_RIM - 2 + (wave > 0.6 ? -1 : 0)
      ctx.fillStyle = "#6a1408"
      ctx.fillRect(sx, TITAN_RIM + 1, 1, 1)
      ctx.fillStyle = "#ff5a12"
      ctx.fillRect(sx, top + 1, 1, TITAN_RIM - top)
      ctx.fillStyle = wave > 1.1 ? "#fff6d2" : "#ffb024"
      ctx.fillRect(sx, top, 1, 1)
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
}

export type TitanMethods = typeof titanMethods
