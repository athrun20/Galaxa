import type { Game } from "@/game/engine"
import { H, W, clamp } from "./shared"

// The molten titan's crater (stage 30): a rock rim lit from below, and a lava
// lake with drifting crust plates, glowing cracks, hot spots, bubbles and
// embers. `heat` runs from 0 (sealed under cooled crust) to 1 (fully molten).
// These are methods of Game; engine.ts attaches them to Game.prototype.

// The lava surface.
export const CRATER = { x: 80, y: 141, rx: 74, ry: 23 }
// The rim: taller at the back, where we see the inside wall of the crater.
const RIM = { y: CRATER.y - 4, rx: CRATER.rx + 5, ry: CRATER.ry + 11 }
const TOP = RIM.y - RIM.ry - 5
const BOTTOM = Math.min(H - 1, CRATER.y + CRATER.ry + 4)
const ROWS = BOTTOM - TOP + 1

// A smooth noise field that tiles, for the crust and the hot spots.
const NW = 128
const NH = 64
let noise: Float32Array | null = null
function noiseField(): Float32Array {
  if (noise) return noise
  const hash = (x: number, y: number, s: number) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 2246822519)
    n = Math.imul(n ^ (n >>> 13), 1274126177)
    return ((n ^ (n >>> 16)) & 1023) / 1023
  }
  const layer = (cell: number, seed: number, out: Float32Array, weight: number) => {
    const gx = NW / cell
    const gy = NH / cell
    for (let y = 0; y < NH; y++) {
      for (let x = 0; x < NW; x++) {
        const fx = x / cell
        const fy = y / cell
        const x0 = Math.floor(fx)
        const y0 = Math.floor(fy)
        const sx = fx - x0
        const sy = fy - y0
        const ux = sx * sx * (3 - 2 * sx)
        const uy = sy * sy * (3 - 2 * sy)
        const a = hash(x0 % gx, y0 % gy, seed)
        const b = hash((x0 + 1) % gx, y0 % gy, seed)
        const c = hash(x0 % gx, (y0 + 1) % gy, seed)
        const d = hash((x0 + 1) % gx, (y0 + 1) % gy, seed)
        out[y * NW + x]! += (a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy) * weight
      }
    }
  }
  const field = new Float32Array(NW * NH)
  layer(16, 1, field, 0.62)
  layer(8, 2, field, 0.28)
  layer(4, 3, field, 0.1)
  noise = field
  return field
}
const sample = (f: Float32Array, x: number, y: number) => f[(((Math.floor(y) % NH) + NH) % NH) * NW + (((Math.floor(x) % NW) + NW) % NW)] ?? 0

// Crags along the back of the rim: [x, height].
const CRAGS: [number, number][] = [
  [14, 3],
  [24, 5],
  [31, 2],
  [47, 4],
  [58, 6],
  [66, 3],
  [93, 4],
  [104, 7],
  [113, 3],
  [128, 5],
  [137, 3],
  [146, 4],
]

let scratch: HTMLCanvasElement | null = null
let pixels: ImageData | null = null

const put = (d: Uint8ClampedArray, i: number, r: number, g: number, b: number) => {
  d[i] = r
  d[i + 1] = g
  d[i + 2] = b
  d[i + 3] = 255
}

export const craterMethods = {
  drawCrater(this: Game, ctx: CanvasRenderingContext2D, heat: number, alpha = 1): void {
    if (typeof document === "undefined") return
    if (!scratch) {
      scratch = document.createElement("canvas")
      scratch.width = W
      scratch.height = ROWS
    }
    const g = scratch.getContext("2d")
    if (!g) return
    if (!pixels) pixels = g.createImageData(W, ROWS)
    const d = pixels.data
    d.fill(0)
    const f = noiseField()
    const t = this.time
    const hot = clamp(heat, 0, 1)
    // Where crust forms: almost everywhere when cool, only in drifting plates when molten.
    const crust = 0.26 + hot * 0.34
    for (let row = 0; row < ROWS; row++) {
      const y = TOP + row
      for (let x = 0; x < W; x++) {
        const i = (row * W + x) * 4
        const lx = (x - CRATER.x) / CRATER.rx
        const ly = (y - CRATER.y) / CRATER.ry
        const e = lx * lx + ly * ly
        if (e <= 1) {
          // The lava lake. Two layers drift in opposite directions, like convection.
          const dist = Math.sqrt(e)
          const a = sample(f, x * 1.8 + t * 6 + y * 0.5, y * 3.4 + t * 1.4)
          const b = sample(f, x * 2.4 - t * 4 + 40, y * 4.2 - t + 17)
          const c = a * 0.62 + b * 0.38
          const edge = dist > 0.8 ? (dist - 0.8) * 1.4 : 0
          const th = crust - edge
          if (c > th + 0.05) {
            const v = sample(f, x * 3, y * 5) > 0.55
            put(d, i, v ? 58 : 40, v ? 28 : 20, v ? 22 : 16)
          } else if (c > th) {
            const glow = (Math.floor(t * 6) + x + y) % 7 === 0
            if (glow || c > th + 0.03) put(d, i, 255, 90, 18)
            else put(d, i, 255, 176, 36)
          } else {
            // Molten lava in streaky bands, hotter towards the middle.
            const band = b + (1 - dist) * 0.35 + Math.sin(x * 0.35 + y * 0.9 + t * 3) * 0.04
            if (band > 1.05 && hot > 0.5) put(d, i, 255, 246, 210)
            else if (band > 0.88) put(d, i, 255, 192, 64)
            else if (band > 0.72) put(d, i, 255, 140, 36)
            else if (band > 0.55) put(d, i, 255, 98, 20)
            else put(d, i, 206, 58, 12)
          }
          // A cooler, darker lake while sealed.
          if (hot < 0.99) {
            const k = 0.35 + 0.65 * hot
            d[i] = Math.round(d[i]! * k)
            d[i + 1] = Math.round(d[i + 1]! * k)
            d[i + 2] = Math.round(d[i + 2]! * k)
          }
          continue
        }
        // The rim.
        const ox = (x - CRATER.x) / RIM.rx
        const oy = (y - RIM.y) / RIM.ry
        const o = ox * ox + oy * oy
        let crag = false
        if (o > 1 && y < RIM.y) {
          for (const [cx, ch] of CRAGS) {
            if (Math.abs(x - cx) <= ch / 2 && o < 1 + (ch * (1 - Math.abs(x - cx) / (ch / 2 + 1))) / 40) crag = true
          }
        }
        if (o > 1 && !crag) continue
        const rock = sample(f, x * 4, y * 4)
        const glow = 0.25 + 0.75 * hot
        if (y < CRATER.y) {
          // Back wall: the inside face of the crater, lit orange by the lava
          // below and fading to dark rock at the top, in layers.
          let lava = y
          while (lava < CRATER.y && ((x - CRATER.x) / CRATER.rx) ** 2 + ((lava - CRATER.y) / CRATER.ry) ** 2 > 1) lava++
          const above = lava - y
          const k = clamp(1 - above / 9, 0, 1) * glow
          const layer = (y + Math.round(rock * 3)) % 4 === 0
          let r = 34 + 160 * k * k
          let gg = 20 + 50 * k * k
          let bb = 16 + 4 * k
          if (layer) {
            r *= 0.7
            gg *= 0.7
            bb *= 0.7
          }
          if (rock > 0.62 && !layer) {
            r += 16
            gg += 10
            bb += 8
          }
          put(d, i, Math.round(r), Math.round(gg), Math.round(bb))
          // The lip catches a little light.
          if (o > 0.9 && o <= 1 && !crag) put(d, i, 86, 52, 42)
        } else {
          // Front rim: dark rock, with a glowing edge where it meets the lava.
          if (e < 1.06) put(d, i, Math.round(130 * glow + 20), Math.round(36 * glow + 10), 8)
          else put(d, i, rock > 0.6 ? 38 : 24, rock > 0.6 ? 22 : 14, rock > 0.6 ? 20 : 12)
        }
      }
    }
    g.putImageData(pixels, 0, 0)
    const was = ctx.globalAlpha
    ctx.globalAlpha = was * alpha
    ctx.drawImage(scratch, 0, TOP)
    ctx.globalAlpha = was
    if (alpha > 0.5) this.drawCraterLife(ctx, hot)
  },

  // Bubbles that swell and pop, and embers rising off the lava.
  drawCraterLife(this: Game, ctx: CanvasRenderingContext2D, heat: number): void {
    const t = this.time
    const was = ctx.globalAlpha
    const bubbles = Math.round(2 + heat * 4)
    for (let i = 0; i < bubbles; i++) {
      const cycle = 1.4 + (i % 3) * 0.3
      const n = Math.floor((t + i * 0.37) / cycle)
      const life = ((t + i * 0.37) % cycle) / cycle
      const a = ((n * 97 + i * 53) % 100) / 100
      const r = ((n * 31 + i * 71) % 100) / 100
      const ang = a * Math.PI * 2
      const x = Math.round(CRATER.x + Math.cos(ang) * r * CRATER.rx * 0.8)
      const y = Math.round(CRATER.y + Math.sin(ang) * r * CRATER.ry * 0.7)
      if (life < 0.75) {
        const s = Math.round((life / 0.75) * 2)
        ctx.fillStyle = "#ffb024"
        ctx.fillRect(x - s, y - s, s * 2 + 1, s + 1)
        ctx.fillStyle = "#fff6d2"
        ctx.fillRect(x - Math.max(0, s - 1), y - s, Math.max(1, s * 2 - 1), 1)
      } else {
        const p = (life - 0.75) / 0.25
        ctx.globalAlpha = was * (1 - p)
        ctx.fillStyle = "#ffb024"
        for (const s of [-1, 1]) ctx.fillRect(x + s * Math.round(1 + p * 4), y - Math.round(Math.sin(p * Math.PI) * 4), 1, 1)
        ctx.fillRect(x, y - Math.round(p * 6), 1, 1)
        ctx.globalAlpha = was
      }
    }
    const embers = Math.round(4 + heat * 8)
    for (let i = 0; i < embers; i++) {
      const life = (t * 0.45 + i * 0.137) % 1
      const n = Math.floor(t * 0.45 + i * 0.137)
      const x = Math.round(CRATER.x + (((n * 37 + i * 61) % 100) / 100 - 0.5) * CRATER.rx * 1.6 + Math.sin(t * 2 + i) * 2)
      const y = Math.round(CRATER.y - 4 - life * 44)
      ctx.globalAlpha = was * (1 - life) * 0.9
      ctx.fillStyle = life < 0.35 ? "#fff6d2" : "#ff8a3a"
      ctx.fillRect(x, y, 1, 1)
    }
    ctx.globalAlpha = was
  },

  // Rings spreading across the lava from (x, y); `age` in seconds.
  drawLavaRipple(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, age: number, strength = 1): void {
    if (age < 0 || age > 1.2) return
    const r = 6 + age * 70
    const was = ctx.globalAlpha
    ctx.globalAlpha = was * (1 - age / 1.2) * strength
    ctx.fillStyle = age < 0.3 ? "#fff6d2" : "#ffb024"
    const steps = Math.round(24 + r)
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2
      const px = x + Math.cos(a) * r
      const py = y + Math.sin(a) * r * 0.3
      const lx = (px - CRATER.x) / CRATER.rx
      const ly = (py - CRATER.y) / CRATER.ry
      if (lx * lx + ly * ly > 0.96) continue
      ctx.fillRect(Math.round(px), Math.round(py), 2, 1)
    }
    ctx.globalAlpha = was
  },
}

export type CraterMethods = typeof craterMethods
