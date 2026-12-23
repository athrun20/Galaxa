import { H, W } from "./engine-parts/shared"
import { type RGB, canvas, dither, fbm, hash, muteLane, put, rgb, scrollStrip } from "./atmosphere"

/* World 5, FROST SECTOR (stages 21 to 25): the ship goes deeper into the
   cold to cool the power source, a different place each stage.
     21: the approach: the ice planet ahead (the world's picture), with an
         aurora rippling over it and glints on its ice.
     22: the ice rings: flying along the planet's frozen rings, boulders of
         ice on both sides, the planet's edge beside them.
     23: skimming the surface: low over a glacier at dusk, blue crevasses,
         frozen lakes, ridges and rocks.
     24: the blizzard: snow blowing sideways over a dim ice field, seracs
         looming out of the white, gusts thickening it.
     25: the Leviathan's lair: a frozen sea broken into floes, black water
         between them, something huge under the ice.
   Each place is a strip painted once in hard pixels that wraps top to
   bottom, streaming down past the ship; live touches go over it. Down the
   middle, where the enemies fly, everything is kept dim. */

const STRIP = 192
const wrapY = (y: number) => ((Math.round(y) % STRIP) + STRIP) % STRIP

type Glint = { x: number; y: number }
type Scene = { strip: HTMLCanvasElement | null; back: HTMLCanvasElement | null; glints: Glint[] }

function make(paint: (img: ImageData, glints: Glint[]) => void, lane: number, opaque = true): { strip: HTMLCanvasElement | null; glints: Glint[] } {
  const c = canvas(W, STRIP)
  const g = c?.getContext("2d")
  const glints: Glint[] = []
  if (!c || !g) return { strip: null, glints }
  const img = g.createImageData(W, STRIP)
  if (opaque) for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255
  paint(img, glints)
  if (lane > 0) muteLane(img, lane, 0, STRIP)
  g.putImageData(img, 0, 0)
  return { strip: c, glints }
}

const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]

// Picks one of `tones` (dark to light) for a level from 0 to 1, dithered.
function band(tones: RGB[], v: number, x: number, y: number): RGB {
  const f = Math.max(0, Math.min(0.999, v)) * tones.length + dither(x, y) - 0.5
  return tones[Math.max(0, Math.min(tones.length - 1, Math.floor(f)))] ?? tones[0]!
}

// A boulder of ice: a lumpy round shape lit from the top left, dark rim,
// bright highlight.
function iceRock(img: ImageData, cx: number, cy: number, r: number, seed: number, wrap = true): void {
  const tones = ["#0e2446", "#1e4a80", "#3a78b0", "#7ab4e0", "#c8ecff"].map(rgb)
  const R = Math.ceil(r * 1.3)
  for (let y = -R; y <= R; y++) {
    for (let x = -R; x <= R; x++) {
      const a = Math.atan2(y, x)
      const edge = r * (0.8 + 0.35 * fbm((a + Math.PI) * 1.3, seed * 0.37, seed, 9, 99))
      const d = Math.hypot(x, y)
      if (d > edge) continue
      const lit = (-0.6 * x - 0.8 * y) / edge
      const facet = Math.floor((a + Math.PI) / 1.1 + seed) % 2 === 0 ? 0.12 : 0
      let v = 0.45 + lit * 0.45 + facet
      if (d > edge - 1.2) v = 0.05
      const py = wrap ? wrapY(cy + y) : Math.round(cy + y)
      put(img, Math.round(cx + x), py, band(tones, v, x + 64, y + 64))
    }
  }
}

// A crevasse: a crack in the ice, widest in the middle and closing to a
// point at each end, a snowy lip on its lit side, deep blue inside.
function crevasse(img: ImageData, x0: number, y0: number, len: number, angle: number, w: number, seed: number, deep: RGB, wall: RGB, lip: RGB): void {
  let x = x0
  let y = y0
  let a = angle
  for (let i = 0; i < len; i++) {
    a += (hash(i, seed, 237) - 0.5) * 0.25
    x += Math.sin(a)
    y += Math.cos(a)
    const width = Math.round(w * Math.sin((i / len) * Math.PI) + 0.4)
    if (width <= 0) continue
    const xi = Math.round(x)
    const yi = wrapY(y)
    put(img, xi - 1, yi, lip)
    for (let k = 0; k < width; k++) put(img, xi + k, yi, k === 0 && width > 1 ? wall : k === width - 1 && width > 2 ? wall : deep)
    put(img, xi + width, yi, mix(wall, lip, 0.35))
  }
}

/* 22: the ice rings. A fixed back (space and the planet's edge) and a
   strip of the rings over it: dust bands and boulders of ice, thick at the
   sides, thin in the gap down the middle. */
function rings(): Scene {
  const back = canvas(W, H)
  const bg = back?.getContext("2d")
  if (back && bg) {
    const img = bg.createImageData(W, H)
    const sky = rgb("#030816")
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let c = sky
        if (hash(x, y, 221) > 0.994) c = hash(x, y, 222) > 0.5 ? rgb("#d6f4ff") : rgb("#6a90c0")
        // The planet's edge, off to the right, lit from the left.
        const dx = x - (W + 60)
        const dy = y - 70
        const d = Math.hypot(dx, dy)
        if (d < 120) {
          const lit = Math.max(0, -dx / 120)
          const bands = fbm(x / 60, y / 9, 223, 8, 99)
          const tones = ["#0a1a33", "#1a3a66", "#3a6a9a", "#7aa8d0", "#c0e0f4"].map(rgb)
          c = band(tones, lit * 0.8 + bands * 0.3 - (d > 117 ? 0.2 : 0), x, y)
          if (d > 118) c = rgb("#8ac8f0")
        }
        put(img, x, y, c)
      }
    }
    bg.putImageData(img, 0, 0)
  }
  const { strip, glints } = make(
    (img, glints) => {
      const dust = ["#1a3050", "#2e4e78", "#4a74a0", "#7aa0c8"].map(rgb)
      for (let y = 0; y < STRIP; y++) {
        for (let x = 0; x < W; x++) {
          // Thick at the sides, a gap down the middle; bands along the rings.
          const side = Math.min(1, Math.abs(x - W / 2) / 70)
          // Ringlets: lanes of dust along the rings, some thick, some faint.
          const lanes = 0.5 + 0.5 * Math.sin(x * 0.8 + fbm(x / 7, 0, 224, 23, 1) * 9)
          const dens = side * side * (0.35 + 0.45 * lanes) + fbm(x / 3, y / 10, 225, 54, 19) * 0.3
          if (dens + dither(x, y) * 0.3 < 0.5) continue
          put(img, x, y, band(dust, (dens - 0.45) * 1.6, x, y))
        }
      }
      for (let i = 0; i < 46; i++) {
        const left = i % 2 === 0
        const x = left ? 4 + hash(i, 1, 226) * 38 : W - 4 - hash(i, 1, 226) * 38
        const y = hash(i, 2, 226) * STRIP
        const r = 2 + hash(i, 3, 226) * (i % 5 === 0 ? 7 : 4)
        iceRock(img, x, y, r, i + 1)
        if (r > 4) glints.push({ x: Math.round(x - r * 0.3), y: wrapY(y - r * 0.4) })
      }
      for (let i = 0; i < 5; i++) iceRock(img, 50 + hash(i, 4, 227) * 60, hash(i, 5, 227) * STRIP, 1 + hash(i, 6, 227), i + 60)
    },
    120,
    false,
  )
  return { strip, back, glints }
}

/* 23: skimming a glacier at dusk: snow in blue shade, crevasses, frozen
   lakes, ridges and dark rocks poking through. */
function glacier(): Scene {
  const { strip, glints } = make((img, glints) => {
    const snow = ["#2a4a70", "#3e6890", "#5a86ac", "#7aa4c8", "#a0c4e0"].map(rgb)
    for (let y = 0; y < STRIP; y++) {
      for (let x = 0; x < W; x++) {
        const drift = fbm(x / 26, y / 18, 231, 7, 11)
        const ripple = fbm(x / 6, y / 3, 232, 27, 64) * 0.2
        put(img, x, y, band(snow, drift * 0.85 + ripple, x, y))
      }
    }
    // Frozen lakes: smooth dark ice, cracked, with a snowy rim.
    const lakes = [
      [24, 40, 14, 22],
      [130, 120, 16, 26],
      [36, 160, 10, 14],
    ]
    const lakeTones = ["#0e2a4a", "#16385e", "#1e4a76", "#2e6090"].map(rgb)
    for (const [cx, cy, rx, ry] of lakes) {
      for (let y = -ry - 2; y <= ry + 2; y++) {
        for (let x = -rx - 2; x <= rx + 2; x++) {
          const d = (x * x) / (rx * rx) + (y * y) / (ry * ry)
          if (d > 1.25) continue
          const py = wrapY((cy ?? 0) + y)
          if (d > 1) put(img, (cx ?? 0) + x, py, rgb("#b0d4ec"))
          else put(img, (cx ?? 0) + x, py, band(lakeTones, 0.9 - d * 0.6 + (x < 0 && y < 0 ? 0.15 : 0), x + 99, y + 99))
        }
      }
      for (let k = 0; k < 5; k++) {
        let x = (cx ?? 0) + (hash(k, cx ?? 0, 233) - 0.5) * (rx ?? 0)
        let y = (cy ?? 0) + (hash(k, cy ?? 0, 234) - 0.5) * (ry ?? 0)
        let a = hash(k, 7, 235) * Math.PI * 2
        for (let s = 0; s < 14; s++) {
          a += (hash(k, s, 236) - 0.5) * 0.9
          x += Math.cos(a)
          y += Math.sin(a)
          const d = ((x - (cx ?? 0)) / (rx ?? 1)) ** 2 + ((y - (cy ?? 0)) / (ry ?? 1)) ** 2
          if (d > 0.95) break
          put(img, Math.round(x), wrapY(y), rgb("#6aa0cc"))
        }
      }
      glints.push({ x: (cx ?? 0) - Math.round((rx ?? 0) * 0.4), y: wrapY((cy ?? 0) - (ry ?? 0) * 0.5) })
    }
    // Crevasses, deep blue, running with the ice.
    const deep = rgb("#040c1c")
    const wall = rgb("#12306a")
    const lip = rgb("#c4e2f6")
    for (let i = 0; i < 22; i++) {
      const left = i % 2 === 0
      const x = left ? 4 + hash(i, 1, 238) * 40 : W - 4 - hash(i, 1, 238) * 40
      const y = hash(i, 2, 238) * STRIP
      const len = 16 + hash(i, 3, 238) * 40
      const angle = (left ? 1 : -1) * (0.25 + hash(i, 4, 238) * 0.5)
      crevasse(img, x, y, len, angle, i % 4 === 0 ? 4 : i % 2 ? 2 : 3, i + 1, deep, wall, lip)
    }
    // Pressure ridges: short rows of bumps, lit on top, shaded under.
    for (let i = 0; i < 18; i++) {
      const x0 = hash(i, 1, 238) * W
      const y0 = hash(i, 2, 238) * STRIP
      for (let k = 0; k < 6; k++) {
        const x = Math.round(x0 + k * 3)
        put(img, x, wrapY(y0 + k * 0.5), rgb("#b8dcf0"))
        put(img, x + 1, wrapY(y0 + k * 0.5), rgb("#b8dcf0"))
        put(img, x, wrapY(y0 + 1 + k * 0.5), rgb("#2a4a70"))
        put(img, x + 1, wrapY(y0 + 1 + k * 0.5), rgb("#2a4a70"))
      }
    }
    // Dark rocks poking through the ice, with snow on top.
    for (let i = 0; i < 6; i++) {
      const cx = i % 2 === 0 ? 6 + hash(i, 3, 239) * 22 : W - 6 - hash(i, 3, 239) * 22
      const cy = hash(i, 4, 239) * STRIP
      const r = 4 + hash(i, 5, 239) * 4
      for (let yy = -r * 1.4; yy <= r * 1.4; yy++) {
        for (let xx = -r; xx <= r; xx++) {
          const edge = r * (0.6 + 0.5 * fbm(xx / 3, yy / 3, 300 + i, 9, 9))
          if (Math.hypot(xx, yy / 1.4) > edge) continue
          const snowy = fbm((cx + xx) / 3, (cy + yy) / 3, 310 + i, 60, 70) > 0.55 && yy < 0
          const c = snowy ? rgb("#c8e4f4") : xx + yy * 0.5 > 0 ? rgb("#161a24") : rgb("#3a404e")
          put(img, Math.round(cx + xx), wrapY(cy + yy), c)
        }
      }
    }
    for (let i = 0; i < 20; i++) glints.push({ x: Math.round(hash(i, 8, 240) * W), y: Math.round(hash(i, 9, 240) * STRIP) })
  }, 110)
  return { strip, back: null, glints }
}

/* 24: the blizzard: a dim, grey-blue ice field with seracs (jagged blocks
   of ice) standing up out of it, their shadows to the lower right. The
   snow and fog go over it live. */
function blizzard(): Scene {
  const { strip, glints } = make((img) => {
    const field = ["#1a2a3e", "#24384e", "#30465e", "#3e5670", "#4e6882"].map(rgb)
    for (let y = 0; y < STRIP; y++) {
      for (let x = 0; x < W; x++) {
        const v = fbm(x / 20, y / 14, 241, 8, 14) * 0.8 + fbm(x / 4, y / 9, 242, 40, 22) * 0.25
        put(img, x, y, band(field, v, x, y))
      }
    }
    const tones = ["#14243a", "#2a4466", "#4a6e94", "#7aa0c4", "#b0d0e8"].map(rgb)
    for (let i = 0; i < 18; i++) {
      const left = i % 2 === 0
      const cx = left ? 6 + hash(i, 1, 243) * 34 : W - 6 - hash(i, 1, 243) * 34
      const cy = hash(i, 2, 243) * STRIP
      const r = 5 + hash(i, 3, 243) * 6
      // A jagged outline: a few corners at random distances.
      const corners = 6 + Math.floor(hash(i, 4, 243) * 3)
      const rad = Array.from({ length: corners }, (_, k) => r * (0.55 + hash(i, k, 244) * 0.6))
      const inside = (x: number, y: number) => {
        const a = (Math.atan2(y, x) + Math.PI * 2) % (Math.PI * 2)
        const f = (a / (Math.PI * 2)) * corners
        const k0 = Math.floor(f) % corners
        const k1 = (k0 + 1) % corners
        const e = (rad[k0] ?? r) + ((rad[k1] ?? r) - (rad[k0] ?? r)) * (f - Math.floor(f))
        return Math.hypot(x, y * 0.8) <= e
      }
      const R = Math.ceil(r * 1.6)
      for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) if (inside(x, y)) put(img, Math.round(cx + x + 4), wrapY(cy + y + 5), rgb("#0e1622"))
      for (let y = -R; y <= R; y++) {
        for (let x = -R; x <= R; x++) {
          if (!inside(x, y)) continue
          // Faces by direction: lit to the top left, dark to the lower right,
          // a bright ridge where they meet.
          const a = Math.atan2(y, x)
          const face = Math.floor(((a + Math.PI) / (Math.PI * 2)) * corners + i) % corners
          const lit = -Math.cos(a + 0.8)
          let v = 0.45 + lit * 0.35 + (face % 2 ? 0.08 : -0.04)
          if (!inside(x + 1, y + 1)) v = 0.1
          if (!inside(x - 1, y - 1)) v = 0.95
          put(img, Math.round(cx + x), wrapY(cy + y), band(tones, v, x + 40, y + 40))
        }
      }
    }
  }, 90)
  return { strip, back: null, glints }
}

/* 25: the frozen sea: floes of dark ice with bright broken edges, black
   water between them, frozen bubbles, and a huge dark shape under the ice. */
function frozenSea(): Scene {
  const { strip, glints } = make((img, glints) => {
    // Floe centres on a jittered grid that wraps top to bottom.
    const pts: [number, number, number][] = []
    for (let gy = 0; gy < 6; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        pts.push([gx * 36 + 6 + hash(gx, gy, 251) * 26, gy * 32 + 4 + hash(gx, gy, 252) * 24, hash(gx, gy, 253)])
      }
    }
    const ice = ["#0a1830", "#12264a", "#1a3662", "#26487a"].map(rgb)
    const water = rgb("#02050c")
    const rim = rgb("#7ab4e0")
    for (let y = 0; y < STRIP; y++) {
      for (let x = 0; x < W; x++) {
        let d1 = 1e9
        let d2 = 1e9
        let tone = 0
        for (const [px, py, t] of pts) {
          for (const off of [-STRIP, 0, STRIP]) {
            const d = Math.hypot(x - px, y - (py + off))
            if (d < d1) {
              d2 = d1
              d1 = d
              tone = t
            } else if (d < d2) d2 = d
          }
        }
        const gap = d2 - d1
        // Something huge under the ice: a long dark body winding down.
        const body = Math.abs(x - (W / 2 + Math.sin((y / STRIP) * Math.PI * 2) * 34)) < 12 + Math.sin((y / STRIP) * Math.PI * 4) * 3
        let c: RGB
        if (gap < 1.6) c = water
        else if (gap < 2.6) c = rim
        else {
          const v = 0.2 + tone * 0.5 + fbm(x / 9, y / 9, 254, 18, 21) * 0.4
          c = band(ice, v, x, y)
          if (body) c = mix(c, rgb("#02060e"), 0.55)
        }
        put(img, x, y, c)
        if (gap < 1.6 && hash(x, y, 255) > 0.93) glints.push({ x, y })
      }
    }
    // Frozen bubbles and fine cracks in the floes.
    for (let i = 0; i < 70; i++) {
      const x = Math.round(hash(i, 1, 256) * W)
      const y = Math.round(hash(i, 2, 256) * STRIP)
      put(img, x, y, rgb("#5a8ab8"))
      if (i % 3 === 0) put(img, x + 1, y, rgb("#3a6a98"))
    }
  }, 100)
  return { strip, back: null, glints: glints.filter((_, i) => i % 3 === 0).slice(0, 60) }
}

type Scenes = Record<22 | 23 | 24 | 25, Scene>
let scenes: Scenes | null = null
function prepare(): Scenes {
  if (!scenes) scenes = { 22: rings(), 23: glacier(), 24: blizzard(), 25: frozenSea() }
  return scenes
}

// How fast each place streams by (pixels a second).
const SPEED: Record<number, number> = { 22: 16, 23: 14, 24: 22, 25: 5 }

// Big chunks of ice passing close by in the rings (stage 22), made once.
let chunks: (HTMLCanvasElement | null)[] | null = null
function chunkSprites(): (HTMLCanvasElement | null)[] {
  if (chunks) return chunks
  chunks = [7, 9, 12].map((r, i) => {
    const s = r * 3
    const c = canvas(s, s)
    const g = c?.getContext("2d")
    if (!c || !g) return null
    const img = g.createImageData(s, s)
    iceRock(img, s / 2, s / 2, r, 80 + i, false)
    g.putImageData(img, 0, 0)
    return c
  })
  return chunks
}

// Glints: tiny sparkles on the ice, each catching the light now and then.
function paintGlints(ctx: CanvasRenderingContext2D, glints: Glint[], off: number, time: number): void {
  for (let i = 0; i < glints.length; i++) {
    const gl = glints[i]
    if (!gl) continue
    const phase = (time * 0.7 + i * 0.37) % 2.4
    if (phase > 0.35) continue
    const y = Math.round(((gl.y + off) % STRIP + STRIP) % STRIP)
    const k = phase < 0.17 ? phase / 0.17 : (0.35 - phase) / 0.18
    ctx.globalAlpha = Math.max(0, k)
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(gl.x, y, 1, 1)
    if (k > 0.6) {
      ctx.fillStyle = "#c8ecff"
      ctx.fillRect(gl.x - 1, y, 3, 1)
      ctx.fillRect(gl.x, y - 1, 1, 3)
    }
  }
  ctx.globalAlpha = 1
}

// 21: the aurora rippling over the ice planet, in curtains of green and
// teal, and a little snow.
function paintAurora(ctx: CanvasRenderingContext2D, time: number): void {
  for (let r = 0; r < 3; r++) {
    const baseY = 26 + r * 14
    for (let x = 0; x < W; x += 2) {
      const y = baseY + Math.sin(x * 0.045 + time * 0.6 + r * 1.7) * 6 + Math.sin(x * 0.11 - time * 0.9 + r) * 2
      const glow = 0.5 + 0.5 * Math.sin(x * 0.07 + time * 1.3 + r * 2.1)
      const len = 6 + Math.round(glow * 10)
      for (let k = 0; k < len; k++) {
        ctx.globalAlpha = (1 - k / len) * (0.14 + glow * 0.22)
        ctx.fillStyle = r === 1 ? "#7ae8ff" : "#6affb0"
        ctx.fillRect(x, Math.round(y + k), 2, 1)
      }
    }
  }
  ctx.globalAlpha = 1
}

// Snow falling (light, as the ship flies down through it).
function paintSnow(ctx: CanvasRenderingContext2D, time: number, count: number, drift: number): void {
  for (let i = 0; i < count; i++) {
    const speed = 10 + (i % 4) * 8
    const y = (time * speed + i * 31) % (H + 4)
    const x = (i * 23 + Math.sin(time * 0.9 + i) * 4 + time * drift * (0.5 + (i % 3) * 0.3)) % W
    ctx.globalAlpha = 0.35 + (i % 3) * 0.2
    ctx.fillStyle = "#e4f6ff"
    ctx.fillRect(Math.round((x + W) % W), Math.round(y) - 2, 1, 1)
  }
  ctx.globalAlpha = 1
}

/* 24's storm: sheets of snow driven sideways, fog drifting in bands, and a
   gust every few seconds when it thickens and races. */
export const GUST_EVERY = 7
export function blizzardGust(time: number): number {
  const p = time % GUST_EVERY
  return p < 1.6 ? Math.sin((p / 1.6) * Math.PI) : 0
}

// Which way the wind blows in each gust (1 to the right, -1 to the left).
export function gustDir(time: number): number {
  const n = Math.floor(time / GUST_EVERY)
  return hash(n, 3, 271) < 0.5 ? -1 : 1
}

function paintStorm(ctx: CanvasRenderingContext2D, time: number): void {
  const gust = blizzardGust(time)
  for (let b = 0; b < 3; b++) {
    const y = ((time * (6 + b * 3) + b * 70) % (H + 80)) - 40
    const fog = ctx.createLinearGradient(0, y - 30, 0, y + 30)
    const a = 0.1 + gust * 0.16 + b * 0.02
    fog.addColorStop(0, "rgba(200, 220, 236, 0)")
    fog.addColorStop(0.5, `rgba(200, 220, 236, ${a})`)
    fog.addColorStop(1, "rgba(200, 220, 236, 0)")
    ctx.fillStyle = fog
    ctx.fillRect(0, y - 30, W, 60)
  }
  const n = 46 + Math.round(gust * 30)
  for (let i = 0; i < n; i++) {
    const speed = 90 + (i % 5) * 30 + gust * 120
    const run = ((time * speed + i * 53) % (W + 30)) - 15
    const x = gustDir(time) > 0 ? run : W - run
    const y = (i * 37 + time * (14 + (i % 3) * 6)) % H
    const len = 2 + (i % 3) + Math.round(gust * 4)
    ctx.globalAlpha = 0.35 + (i % 4) * 0.15
    ctx.fillStyle = "#eaf6ff"
    ctx.fillRect(Math.round(x), Math.round(y), len, 1)
  }
  ctx.globalAlpha = 1
}

// Water stirring in the gaps between the floes (25): faint ripples.
function paintFloes(ctx: CanvasRenderingContext2D, time: number): void {
  const p = (time % 5) / 5
  ctx.globalAlpha = 0.12 * Math.sin(p * Math.PI)
  ctx.fillStyle = "#1a3a66"
  ctx.fillRect(0, 0, W, H)
  ctx.globalAlpha = 1
}

/* One frost stage's scene. `plate`: the world's picture (the ice planet),
   used for stage 21. */
export function paintFrostStage(ctx: CanvasRenderingContext2D, stage: number, time: number, calm: boolean, plate: HTMLCanvasElement | HTMLImageElement | null, alpha = 1): void {
  const n = Math.max(21, Math.min(25, stage))
  ctx.imageSmoothingEnabled = false
  ctx.globalAlpha = alpha
  if (n === 21) {
    if (plate) ctx.drawImage(plate, 0, 0)
    else {
      ctx.fillStyle = "#040814"
      ctx.fillRect(0, 0, W, H)
    }
    if (!calm && alpha > 0.5) {
      paintAurora(ctx, time)
      paintSnow(ctx, time, 12, 0)
    }
    ctx.globalAlpha = 1
    return
  }
  const scene = prepare()[n as 22 | 23 | 24 | 25]
  const t = calm ? 0 : time
  const off = t * (SPEED[n] ?? 10)
  if (scene.back) ctx.drawImage(scene.back, 0, 0)
  if (scene.strip) scrollStrip(ctx, scene.strip, -off)
  else {
    ctx.fillStyle = "#040814"
    ctx.fillRect(0, 0, W, H)
  }
  ctx.globalAlpha = 1
  if (calm || alpha < 0.5) return
  paintGlints(ctx, scene.glints, off, time)
  if (n === 22) {
    // Big chunks close by, passing faster.
    const sprites = chunkSprites()
    for (let i = 0; i < 4; i++) {
      const s = sprites[i % sprites.length]
      if (!s) continue
      const y = ((time * (40 + i * 9) + i * 70) % (H + 60)) - 40
      const x = i % 2 === 0 ? -10 + i * 3 : W - s.width + 10 - i * 3
      ctx.drawImage(s, x, Math.round(y))
    }
  }
  if (n === 23) paintSnow(ctx, time, 10, 6)
  if (n === 24) paintStorm(ctx, time)
  if (n === 25) {
    paintFloes(ctx, time)
    paintSnow(ctx, time, 8, 0)
  }
}

let shown = -1
let fadeFrom = -1
let fadeAt = 0
const FADE = 2.2

// World 5 for this moment, fading from the last place when the ship flows
// from one stage into the next.
export function paintFrost(ctx: CanvasRenderingContext2D, stage: number, time: number, calm: boolean, plate: HTMLCanvasElement | HTMLImageElement | null): void {
  if (stage !== shown) {
    fadeFrom = shown >= 21 && shown < stage && !calm ? shown : -1
    fadeAt = time
    shown = stage
  }
  const fade = fadeFrom >= 0 ? (time - fadeAt) / FADE : 1
  if (fade < 1) {
    paintFrostStage(ctx, fadeFrom, time, calm, plate, 1)
    paintFrostStage(ctx, stage, time, calm, plate, Math.max(0, fade))
    ctx.globalAlpha = 1
    return
  }
  fadeFrom = -1
  paintFrostStage(ctx, stage, time, calm, plate, 1)
}

/* Frost on the screen's edges, growing as the core cools (0 none, 1 full):
   white crystals creeping in from the sides and corners, with fern-like
   strands reaching further. Made once for each of a few levels. */
const FROST_LEVELS = 6
const edgeFrost: (HTMLCanvasElement | null)[] = []
function frostLevel(level: number): HTMLCanvasElement | null {
  if (edgeFrost[level] !== undefined) return edgeFrost[level] ?? null
  const c = canvas(W, H)
  const g = c?.getContext("2d")
  if (!c || !g) {
    edgeFrost[level] = null
    return null
  }
  const reach = (level / (FROST_LEVELS - 1)) * 11
  const img = g.createImageData(W, H)
  const top = 16
  const bottom = H - 16
  const tones = ["#7ab0d8", "#a8d4f0", "#d8f0ff", "#ffffff"].map(rgb)
  const set = (x: number, y: number, c: RGB, a: number) => {
    if (x < 0 || x >= W || y < top || y >= bottom) return
    const o = (y * W + x) * 4
    img.data[o] = c[0]
    img.data[o + 1] = c[1]
    img.data[o + 2] = c[2]
    img.data[o + 3] = Math.max(img.data[o + 3] ?? 0, a)
  }
  for (let y = top; y < bottom; y++) {
    for (let x = 0; x < W; x++) {
      const dx = Math.min(x, W - 1 - x)
      const dy = Math.min(y - top, bottom - 1 - y)
      // Thicker in the corners, ragged.
      const d = Math.min(dx, dy * 1.4, Math.hypot(dx, dy) * 0.6) + (0.5 - fbm(x / 6, y / 6, 261, 27, 32)) * 8
      if (d > reach) continue
      const k = 1 - d / Math.max(1, reach)
      if (k < 0.35 && hash(x, y, 264) > k * 2.2) continue
      set(x, y, band(tones, k * 0.9 + (hash(x, y, 262) - 0.5) * 0.3, x, y), Math.round(70 + k * 140))
    }
  }
  // Fern strands reaching in.
  const strands = Math.round(level * 5)
  for (let i = 0; i < strands; i++) {
    const side = i % 4
    let x = side === 0 ? 0 : side === 1 ? W - 1 : hash(i, 1, 263) * W
    let y = side < 2 ? top + hash(i, 2, 263) * (bottom - top) : side === 2 ? top : bottom - 1
    let a = side === 0 ? 0 : side === 1 ? Math.PI : side === 2 ? Math.PI / 2 : -Math.PI / 2
    a += (hash(i, 3, 263) - 0.5) * 1.2
    const len = reach + 4 + hash(i, 4, 263) * 10
    for (let s = 0; s < len; s++) {
      x += Math.cos(a)
      y += Math.sin(a)
      set(Math.round(x), Math.round(y), tones[3]!, 200)
      if (s % 3 === 0) {
        set(Math.round(x + Math.cos(a + 1) * 2), Math.round(y + Math.sin(a + 1) * 2), tones[2]!, 170)
        set(Math.round(x + Math.cos(a - 1) * 2), Math.round(y + Math.sin(a - 1) * 2), tones[2]!, 170)
      }
    }
  }
  g.putImageData(img, 0, 0)
  edgeFrost[level] = c
  return c
}

export function paintEdgeFrost(ctx: CanvasRenderingContext2D, amount: number, alpha = 1): void {
  const level = Math.round(Math.max(0, Math.min(1, amount)) * (FROST_LEVELS - 1))
  if (level <= 0) return
  const img = frostLevel(level)
  if (!img) return
  ctx.globalAlpha = alpha
  ctx.drawImage(img, 0, 0)
  ctx.globalAlpha = 1
}
