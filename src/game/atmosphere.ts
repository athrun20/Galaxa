import { H, W } from "./engine-parts/shared"

/* World 3, ATMOSPHERIC ENTRY (stages 11 to 15): the ship dives into the
   planet, a little deeper each stage.
     11: the edge of space, the planet below (its picture, war.png), the
         ship wrapped in the fire of entry.
     12: the upper atmosphere: the horizon flatter and higher, the sky
         turning deep blue, the fire still burning.
     13: inside the sky: no more space above, a sea of clouds below,
         rising as the ship sinks toward it; the fire dying away.
     14: through the clouds: grey cloud rushing up past, rain, lightning.
     15: below the clouds (the boss): their dark underside above, the
         surface far below, coming closer.
   Everything streams down past the ship as it flies on. Each scene's still
   part is painted once, in hard pixels; the clouds are strips that wrap as
   they scroll. Bright parts down the middle are toned down, so enemies and
   shots stay easy to see. */

export function canvas(w: number, h: number): HTMLCanvasElement | null {
  // (In the worker that paints the worlds ahead of time, prewarm.ts, an
  // offscreen canvas stands in; it's sent back as a picture.)
  if (typeof document === "undefined") {
    if (typeof OffscreenCanvas === "undefined") return null
    return new OffscreenCanvas(w, h) as unknown as HTMLCanvasElement
  }
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  return c
}

// Value noise that wraps every `px` by `py` lattice cells, so strips tile.
export function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b9)
  h ^= h >>> 15
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 4294967295
}
export function noise(x: number, y: number, seed: number, px: number, py: number): number {
  const x0 = Math.floor(x)
  const y0 = Math.floor(y)
  const fx = x - x0
  const fy = y - y0
  const sx = fx * fx * (3 - 2 * fx)
  const sy = fy * fy * (3 - 2 * fy)
  const wx = (v: number) => ((v % px) + px) % px
  const wy = (v: number) => ((v % py) + py) % py
  const a = hash(wx(x0), wy(y0), seed)
  const b = hash(wx(x0 + 1), wy(y0), seed)
  const c = hash(wx(x0), wy(y0 + 1), seed)
  const d = hash(wx(x0 + 1), wy(y0 + 1), seed)
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy
}
// Three octaves, wrapping over the cell counts given for the first.
export function fbm(x: number, y: number, seed: number, px: number, py: number): number {
  return (noise(x, y, seed, px, py) * 4 + noise(x * 2, y * 2, seed + 7, px * 2, py * 2) * 2 + noise(x * 4, y * 4, seed + 13, px * 4, py * 4)) / 7
}

// 4x4 ordered dither, for stepping between two colours in pixel art.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
export function dither(x: number, y: number): number {
  return ((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16
}

export type RGB = [number, number, number]
export function rgb(hex: string): RGB {
  const n = parseInt(hex.slice(1), 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/* A sky in stepped, dithered bands: `stops` are [y, colour] from top to
   bottom. */
function paintSky(img: ImageData, stops: [number, string][]): void {
  const d = img.data
  const cols = stops.map(([y, c]) => [y, rgb(c)] as [number, RGB])
  for (let y = 0; y < H; y++) {
    let i = 0
    while (i < cols.length - 2 && y > (cols[i + 1]?.[0] ?? 0)) i++
    const [y0, c0] = cols[i] ?? [0, [0, 0, 0] as RGB]
    const [y1, c1] = cols[i + 1] ?? [H, c0]
    const t = Math.max(0, Math.min(1, (y - y0) / Math.max(1, y1 - y0)))
    // Four steps between each pair of colours, dithered between steps.
    const steps = 4
    for (let x = 0; x < W; x++) {
      const s = Math.min(steps, Math.floor(t * steps + dither(x, y)))
      const f = s / steps
      const o = (y * W + x) * 4
      d[o] = c0[0] + (c1[0] - c0[0]) * f
      d[o + 1] = c0[1] + (c1[1] - c0[1]) * f
      d[o + 2] = c0[2] + (c1[2] - c0[2]) * f
      d[o + 3] = 255
    }
  }
}

export function put(img: ImageData, x: number, y: number, c: RGB): void {
  if (x < 0 || x >= img.width || y < 0 || y >= img.height) return
  const o = (y * img.width + x) * 4
  img.data[o] = c[0]
  img.data[o + 1] = c[1]
  img.data[o + 2] = c[2]
  img.data[o + 3] = 255
}

/* Tones down bright pixels down the middle of the screen, where the enemies
   fly, so they and their shots stand out. */
export function muteLane(img: ImageData, cap = 150, y0 = 18, y1 = H - 16): void {
  const d = img.data
  for (let y = y0; y < Math.min(y1, img.height); y++) {
    for (let x = 30; x < W - 30; x++) {
      const o = (y * W + x) * 4
      if ((d[o + 3] ?? 0) === 0) continue
      const r = d[o] ?? 0
      const g = d[o + 1] ?? 0
      const b = d[o + 2] ?? 0
      const lum = 0.3 * r + 0.59 * g + 0.11 * b
      if (lum <= cap) continue
      // Softer the nearer the side.
      const edge = Math.min(x - 30, W - 30 - x)
      const k = Math.min(1, edge / 16) * Math.min(0.5, (lum - cap) / 160)
      d[o] = r * (1 - k)
      d[o + 1] = g * (1 - k)
      d[o + 2] = b * (1 - k)
    }
  }
}

/* A strip of cloud, `h` tall and wrapping top to bottom (to scroll up):
   lit on top, shadowed underneath, in three tones. `cover` is how much sky
   it fills (0 to 1); `lane` thins it down the middle. */
function cloudStrip(h: number, seed: number, cover: number, tones: [string, string, string], scale: number, lane: boolean): HTMLCanvasElement | null {
  const c = canvas(W, h)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const img = g.createImageData(W, h)
  const [lit, body, shade] = tones.map(rgb) as [RGB, RGB, RGB]
  const px = Math.max(1, Math.round(W / scale))
  const py = Math.max(1, Math.round(h / (scale * 0.6)))
  const at = (x: number, y: number) => fbm(x / scale, (((y % h) + h) % h) / (scale * 0.6), seed, px, py)
  const cut = 1 - cover
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < W; x++) {
      let n = at(x, y)
      if (lane) {
        const mid = 1 - Math.min(1, Math.abs(x - W / 2) / 52)
        n -= mid * 0.22
      }
      if (n < cut) continue
      const above = at(x, y - 2) - (lane ? (1 - Math.min(1, Math.abs(x - W / 2) / 52)) * 0.22 : 0)
      const below = at(x, y + 2) - (lane ? (1 - Math.min(1, Math.abs(x - W / 2) / 52)) * 0.22 : 0)
      const tone = above < cut ? lit : below < cut ? shade : n - cut < 0.03 + dither(x, y) * 0.03 ? shade : body
      put(img, x, y, tone)
    }
  }
  if (lane) muteLane(img, 120, 0, h)
  g.putImageData(img, 0, 0)
  return c
}

// Draws a strip scrolled up by `off` pixels, wrapping, between y0 and y1.
export function scrollStrip(ctx: CanvasRenderingContext2D, strip: HTMLCanvasElement, off: number, y0 = 0): void {
  const h = strip.height
  const o = Math.floor(((off % h) + h) % h)
  ctx.drawImage(strip, 0, y0 - o)
  ctx.drawImage(strip, 0, y0 - o + h)
  if (y0 - o + 2 * h < H) ctx.drawImage(strip, 0, y0 - o + 2 * h)
}

/* Puffy pixel-art clouds (cumulus): each cloud a cluster of round puffs on
   a flat base, the higher ones behind, each puff lit from the top left with
   five tones, from its dark lower rim to a bright highlight. `tones`: deep,
   shadow, body, light, highlight. */
export type Tones = [string, string, string, string, string]
export function puffCloud(img: ImageData, cx: number, base: number, width: number, seed: number, tones: Tones, wrap: boolean): void {
  const pal = tones.map(rgb) as RGB[]
  const n = 3 + Math.floor(hash(seed, 1, 3) * 4 + width / 14)
  const puffs: { x: number; y: number; r: number }[] = []
  for (let i = 0; i < n; i++) {
    const f = n === 1 ? 0.5 : i / (n - 1)
    // Bigger and higher in the middle of the cloud.
    const hump = Math.sin(f * Math.PI)
    const r = width * (0.16 + 0.14 * hump) * (0.8 + hash(seed, i, 5) * 0.4)
    const x = cx + (f - 0.5) * width * 0.78 + (hash(seed, i, 7) - 0.5) * 4
    const y = base - r * 0.55 - hump * width * 0.12 - hash(seed, i, 9) * 3
    puffs.push({ x, y, r })
  }
  // Higher puffs first, so the lower ones overlap them.
  puffs.sort((a, b) => a.y - b.y)
  const h = img.height
  for (const pf of puffs) {
    const r = pf.r
    for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
      const y = Math.round(pf.y + dy)
      // The flat base.
      if (y > base) continue
      for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
        const d = Math.hypot(dx, dy)
        if (d > r) continue
        const nx = dx / r
        const ny = dy / r
        const l = -0.45 * nx - 0.85 * ny
        let tone = l > 0.62 ? 4 : l > 0.2 ? 3 : l > -0.3 ? 2 : l > -0.7 ? 1 : 0
        // A darker rim round the lower half, so each puff reads.
        if (d > r - 1.2 && ny > 0.15) tone = Math.min(tone, 1)
        // Shade along the base.
        if (y > base - 2) tone = Math.min(tone, 1)
        if (tone === 3 && dither(Math.abs(Math.round(pf.x + dx)) & 1023, Math.abs(y)) < (l - 0.2) * 0.4) tone = 4
        const yy = wrap ? ((y % h) + h) % h : y
        put(img, Math.round(pf.x + dx), yy, pal[tone] as RGB)
      }
    }
  }
}

/* A tall strip of puffy clouds that wraps top to bottom (to scroll up):
   `count` clouds from `small` to `big` wide; with `lane`, they keep to the
   sides of the screen. */
function puffStrip(h: number, seed: number, count: number, small: number, big: number, tones: Tones, lane: boolean): HTMLCanvasElement | null {
  const c = canvas(W, h)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const img = g.createImageData(W, h)
  for (let i = 0; i < count; i++) {
    const width = small + hash(seed, i, 11) * (big - small)
    let x = hash(seed, i, 13) * W
    if (lane) {
      // Off to one side or the other, poking only a little into the middle.
      const side = i % 2 === 0 ? -1 : 1
      x = W / 2 + side * (W / 2 - width * 0.15 - hash(seed, i, 17) * 22)
    }
    const base = ((i + hash(seed, i, 19) * 0.8) / count) * h
    puffCloud(img, x, base, width, seed * 31 + i, tones, true)
  }
  if (lane) muteLane(img, 120, 0, h)
  g.putImageData(img, 0, 0)
  return c
}

/* The still part of stage 12: the planet's curve now flatter and higher, a
   thick band of glowing air along it, deep blue sky above with the last
   stars, and the surface below: ocean, swirls of cloud, land at the sides. */
function paintUpper(): HTMLCanvasElement | null {
  const c = canvas(W, H)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const img = g.createImageData(W, H)
  paintSky(img, [
    [0, "#02030c"],
    [50, "#060a28"],
    [92, "#10206a"],
    [112, "#2a4aa8"],
  ])
  const horizon = (x: number) => 104 + Math.round(((x - 80) * (x - 80)) / 1100)
  const glow = ["#7ee0ff", "#3e9ae0", "#ff9a50", "#ffd080"].map(rgb)
  for (let x = 0; x < W; x++) {
    const hz = horizon(x)
    // The glowing air: a halo above the curve, then bright bands along it.
    for (let k = 1; k <= 6; k++) if (dither(x, hz - k) < (7 - k) / 8) put(img, x, hz - k, k > 3 ? rgb("#1e4aa0") : (glow[0] as RGB))
    put(img, x, hz, glow[1] as RGB)
    put(img, x, hz + 1, glow[3] as RGB)
    put(img, x, hz + 2, glow[2] as RGB)
    for (let y = hz + 3; y < H; y++) {
      // Seen from high above: features squashed toward the horizon, bigger
      // nearer the bottom of the screen.
      const depth = (y - hz) / (H - hz)
      const u = (x - 80) / (22 + depth * 40)
      const v = 1.6 / (0.14 + depth)
      const e = fbm(u + 50, v, 31, 1 << 16, 1 << 16)
      let col: RGB
      if (e < 0.44) col = rgb("#0a2450")
      else if (e < 0.5) col = rgb(dither(x, y) < (e - 0.44) * 12 ? "#1a4c8a" : "#12387a")
      else if (e < 0.52) col = rgb("#c0b080")
      else if (e < 0.6) col = rgb("#3e7a44")
      else if (e < 0.67) col = rgb("#2a5a30")
      else if (e < 0.73) col = rgb("#8a7a4c")
      else col = rgb(e < 0.78 ? "#8a8a80" : "#d8dce4")
      // Swirls of cloud over it all, streaked sideways by the winds.
      const cl = fbm(u * 1.4 + 9, v * 2.6, 61, 1 << 16, 1 << 16)
      if (cl > 0.6) col = rgb(cl > 0.66 ? "#f0f4fc" : "#c8d4ec")
      else if (cl > 0.57 && dither(x, y) < (cl - 0.57) * 30) col = rgb("#c8d4ec")
      // Haze, thick near the horizon.
      if (dither(x, y) < 0.7 - depth * 3.2) col = rgb(depth < 0.08 ? "#5a7ac8" : "#3a5ab0")
      put(img, x, y, col)
    }
  }
  // The last stars, high up.
  for (let i = 0; i < 16; i++) {
    const x = (i * 53 + 17) % W
    const y = 18 + ((i * 29) % 40)
    put(img, x, y, rgb(i % 3 === 0 ? "#9ecbff" : "#c8d0e8"))
  }
  muteLane(img)
  g.putImageData(img, 0, 0)
  return c
}

/* Stage 13: a deep blue sky with no stars, the horizon a flat line of haze
   far off, and a sea of clouds below it (drawn live, rising). */
function paintMid(): HTMLCanvasElement | null {
  const c = canvas(W, H)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const img = g.createImageData(W, H)
  paintSky(img, [
    [0, "#060c30"],
    [60, "#0e2060"],
    [110, "#1e4090"],
    [150, "#3a64b0"],
    [H, "#5a80c0"],
  ])
  muteLane(img)
  g.putImageData(img, 0, 0)
  return c
}

/* Soft clouds, for the low ones drifting by under the ship on stage 15:
   clusters of round puffs drawn as smooth glows rather than hard pixels,
   white on top and grey beneath. With `shade`, the same clouds as their soft
   shadow on the land instead. A strip that wraps top to bottom. */
function softStrip(h: number, seed: number, count: number, small: number, big: number, shade: boolean): HTMLCanvasElement | null {
  const c = canvas(W, h)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  for (let i = 0; i < count; i++) {
    const width = small + hash(seed, i, 11) * (big - small)
    const side = i % 2 === 0 ? -1 : 1
    const cx = W / 2 + side * (W / 2 - width * 0.2 - hash(seed, i, 17) * 22)
    const base = ((i + hash(seed, i, 19) * 0.8) / count) * h
    const n = 4 + Math.floor(hash(seed, i, 3) * 3)
    for (const dy of [-h, 0, h]) {
      for (let k = 0; k < n; k++) {
        const f = k / (n - 1)
        const hump = Math.sin(f * Math.PI)
        const r = width * (0.2 + 0.16 * hump) * (0.85 + hash(seed * 7 + i, k, 5) * 0.3)
        const x = cx + (f - 0.5) * width * 0.8
        const y = base + dy - r * 0.35 - hump * width * 0.1
        if (shade) {
          const gr = g.createRadialGradient(x, y, 0, x, y, r * 1.1)
          gr.addColorStop(0, "rgba(8, 18, 40, 0.3)")
          gr.addColorStop(1, "rgba(8, 18, 40, 0)")
          g.fillStyle = gr
          g.fillRect(x - r * 1.2, y - r * 1.2, r * 2.4, r * 2.4)
          continue
        }
        // Grey underside, then the white body over it, a little higher.
        const under = g.createRadialGradient(x, y + r * 0.35, 0, x, y + r * 0.35, r)
        under.addColorStop(0, "rgba(140, 154, 184, 0.75)")
        under.addColorStop(0.7, "rgba(140, 154, 184, 0.45)")
        under.addColorStop(1, "rgba(140, 154, 184, 0)")
        g.fillStyle = under
        g.fillRect(x - r, y - r * 0.65, r * 2, r * 2)
        const body = g.createRadialGradient(x - r * 0.2, y - r * 0.25, 0, x, y, r)
        body.addColorStop(0, "rgba(255, 255, 255, 0.95)")
        body.addColorStop(0.55, "rgba(232, 238, 250, 0.8)")
        body.addColorStop(1, "rgba(214, 224, 244, 0)")
        g.fillStyle = body
        g.fillRect(x - r, y - r, r * 2, r * 2)
      }
    }
  }
  return c
}

/* Stage 13's sea of clouds: rows of puffy clouds from the far horizon
   (small, packed close, hazy) to right below the ship (big), over a deep
   shadowed floor. Drawn into a canvas taller than the screen, so it can rise
   through the stage. */
function paintCloudSea(): HTMLCanvasElement | null {
  const h = 150
  const c = canvas(W, h)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const img = g.createImageData(W, h)
  // The floor between the clouds: deep shade, lighter far off.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < W; x++) put(img, x, y, rgb(y < 10 ? (dither(x, y) < 0.5 ? "#5a6c9c" : "#4a5a8a") : "#3a4878"))
  }
  const far: Tones = ["#4a5a8a", "#5e70a0", "#7486b4", "#8c9ec8", "#a4b4d8"]
  const near: Tones = ["#3a4676", "#56669a", "#7a8cbc", "#a4b4dc", "#d4def4"]
  let y = 6
  let row = 0
  while (y < h + 20) {
    const k = Math.min(1, y / h)
    const width = 10 + k * 46
    const step = width * 0.62
    const tones = k < 0.35 ? far : near
    for (let x = -width / 2 + ((row * 17) % Math.round(step)); x < W + width / 2; x += step) {
      puffCloud(img, x + (hash(row, Math.round(x), 3) - 0.5) * step * 0.4, y, width * (0.8 + hash(row, Math.round(x), 5) * 0.4), row * 97 + Math.round(x), tones, false)
    }
    y += 3 + k * 16
    row++
  }
  muteLane(img, 175, 0, h)
  g.putImageData(img, 0, 0)
  return c
}

/* Stage 15's ceiling: the underside of the cloud layer overhead, its lower
   edge hanging in rounded lumps. Wraps side to side, so it can drift. */
function paintCeiling(): HTMLCanvasElement | null {
  const h = 66
  const c = canvas(W, h)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  // Lumps drawn as puffy clouds the right way up, then flipped over.
  const up = g.createImageData(W, h)
  const tones: Tones = ["#4a5670", "#66728e", "#8490aa", "#a0acc4", "#b4c0d6"]
  for (let i = 0; i < 9; i++) {
    const width = 22 + hash(i, 2, 71) * 18
    const x = (i / 9) * W + hash(i, 4, 71) * 8
    // Draw each lump at both ends too, so the edge wraps.
    for (const shift of [-W, 0, W]) puffCloud(up, x + shift, h - 30 + Math.round(hash(i, 6, 71) * 6), width, 700 + i, tones, false)
  }
  const img = g.createImageData(W, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < W; x++) {
      const o = ((h - 1 - y) * W + x) * 4
      if ((up.data[o + 3] ?? 0) > 0) put(img, x, y, [up.data[o] ?? 0, up.data[o + 1] ?? 0, up.data[o + 2] ?? 0])
      else if (y < 36) put(img, x, y, rgb(y < 30 || dither(x, y) < 0.5 ? "#8490aa" : "#7a86a0"))
    }
  }
  g.putImageData(img, 0, 0)
  return c
}

/* Stage 14: inside the clouds, a dim grey-blue murk (cloud masses, rain and
   lightning are drawn live over it). */
function paintStorm(): HTMLCanvasElement | null {
  const c = canvas(W, H)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const img = g.createImageData(W, H)
  paintSky(img, [
    [0, "#121a2c"],
    [90, "#1a2438"],
    [H, "#283448"],
  ])
  g.putImageData(img, 0, 0)
  return c
}

/* Stage 15: below the clouds, looking straight down at the land far below,
   hazy with distance. A height map gives sea, shallows, beaches, farmland
   in a patchwork of fields, forest, rock and snowy peaks, lit from the top
   left by its slopes; rivers wind down to the sea. A strip that wraps top to
   bottom, so it can scroll as the ship flies on over it. */
function paintGround(): HTMLCanvasElement | null {
  const h = 192
  const c = canvas(W, h)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const img = g.createImageData(W, h)
  const haze = rgb("#3e5474")
  const cx = Math.round(W / 28) || 1
  const cy = Math.round(h / 28)
  // Land more toward the sides, sea down the middle.
  const height = (x: number, y: number) => fbm(x / 28, y / 28, 87, cx, cy) * 0.8 + fbm(x / 9, y / 9, 41, cx * 3, cy * 3) * 0.2 + Math.abs(x - W / 2) / 240 - 0.06
  const hex = (v: string) => rgb(v)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < W; x++) {
      const e = height(x, y)
      // The slope toward the light: brighter facing up-left.
      const slope = (height(x - 1, y - 1) - e) * 40
      const river = Math.abs(fbm(x / 22, y / 22, 13, Math.round(W / 22) || 1, Math.round(h / 22)) - 0.5) < 0.016
      let col: RGB
      if (e < 0.4) col = hex(dither(x, y) < (e - 0.33) * 8 ? "#14406a" : "#0c2a4c")
      else if (e < 0.47) col = hex(dither(x, y) < (e - 0.4) * 10 ? "#2a6a8a" : "#14406a")
      else if (e < 0.5) col = hex("#2a6a8a")
      else if (e < 0.52) col = hex("#b0a078")
      else if (river && e < 0.72) col = hex("#2a6a8a")
      else if (e < 0.57) {
        // Farmland: a patchwork of fields with hedges between.
        const fx = Math.floor(x / 10)
        const fy = Math.floor(y / 7)
        const edge = (x % 10 === 0 || y % 7 === 0) && dither(x, y) < 0.6
        const shade = hash(fx, fy, 29)
        col = edge ? hex("#3e6a3c") : hex(shade < 0.4 ? "#4a7a40" : shade < 0.75 ? "#548444" : "#6e8a4c")
      } else if (e < 0.7) {
        // Forest: dark green, dotted with tree tops.
        col = hex(dither(x, y) < 0.3 ? "#3a6a38" : (x + y * 3) % 5 === 0 ? "#18361e" : "#244a28")
      } else if (e < 0.8) col = hex(slope > 0.3 ? "#8a8a80" : slope < -0.3 ? "#4a4a48" : "#6a6a62")
      else col = hex(slope < -0.3 ? "#a8b0bc" : "#e4e8f0")
      // Slopes catch the light or fall into shade (on land).
      if (e >= 0.52 && e < 0.8) {
        const k = slope > 0.4 ? 1.14 : slope < -0.4 ? 0.82 : 1
        col = col.map((v) => Math.min(255, v * k)) as RGB
      }
      // Distance haze.
      col = col.map((v, k) => v + ((haze[k] ?? 0) - v) * 0.32) as RGB
      put(img, x, y, col)
    }
  }
  muteLane(img, 110, 0, h)
  g.putImageData(img, 0, 0)
  return c
}

type Scenes = {
  upper: HTMLCanvasElement | null
  mid: HTMLCanvasElement | null
  storm: HTMLCanvasElement | null
  ground: HTMLCanvasElement | null
  wisps: HTMLCanvasElement | null
  sea: HTMLCanvasElement | null
  puffs: HTMLCanvasElement | null
  stormFar: HTMLCanvasElement | null
  stormNear: HTMLCanvasElement | null
  ceiling: HTMLCanvasElement | null
  shreds: HTMLCanvasElement | null
  cloudSea: HTMLCanvasElement | null
  stormLit: HTMLCanvasElement | null
  lowShade: HTMLCanvasElement | null
}
let scenes: Scenes | null = null

/* A record whose values are each made the first time they're asked for
   (and kept), so a world's pictures are painted a piece at a time as they're
   needed, or ahead of time by prewarm.ts, not all at once. */
type LazyState = { made: Set<PropertyKey>; values: Map<PropertyKey, unknown> }
const lazyStates = new WeakMap<object, LazyState>()
export function lazyRecord<T extends object>(builders: { [K in keyof T]: () => T[K] }): T {
  const out = {} as T
  const state: LazyState = { made: new Set(), values: new Map() }
  lazyStates.set(out, state)
  for (const key of Object.keys(builders) as (keyof T & string)[]) {
    Object.defineProperty(out, key, {
      enumerable: true,
      get: () => {
        if (!state.made.has(key)) {
          state.values.set(key, builders[key]())
          state.made.add(key)
        }
        return state.values.get(key)
      },
    })
  }
  return out
}
// Whether a value of a lazy record has been made yet.
export function lazyMade(record: object, key: string): boolean {
  return lazyStates.get(record)?.made.has(key) ?? true
}
// Hand a lazy record a value made elsewhere (if it hasn't made its own yet).
export function provideLazy(record: object, key: string, value: unknown): void {
  const state = lazyStates.get(record)
  if (!state || state.made.has(key)) return
  state.values.set(key, value)
  state.made.add(key)
}

// Every scene's still parts and cloud strips, made the first time this world
// is drawn.
function prepare(): Scenes {
  if (scenes) return scenes
  const storm: Tones = ["#141a2a", "#1e2638", "#2c3650", "#3c4864", "#505e7e"]
  const stormLit: Tones = ["#2a3450", "#4a5880", "#7a8cbc", "#b4c4ec", "#eef4ff"]
  scenes = lazyRecord<Scenes>({
    upper: () => paintUpper(),
    mid: () => paintMid(),
    storm: () => paintStorm(),
    ground: () => paintGround(),
    // Thin high wisps over the upper atmosphere.
    wisps: () => cloudStrip(192, 5, 0.18, ["#c8d4ec", "#8a9cc0", "#5a6a98"], 26, true),
    sea: () => null,
    // The sea of clouds under stage 13's sky, rising toward the ship.
    cloudSea: () => paintCloudSea(),
    // Puffy clouds rising past at the sides.
    puffs: () => puffStrip(192, 21, 5, 22, 40, ["#56669a", "#7a8cbc", "#a4b4dc", "#ccd8f0", "#f4f8ff"], true),
    // Inside the storm: towering dark clouds at the sides (and the same
    // clouds lit by lightning), and nearer cloud rushing past.
    stormFar: () => puffStrip(192, 33, 5, 52, 84, storm, true),
    stormLit: () => puffStrip(192, 33, 5, 52, 84, stormLit, true),
    stormNear: () => puffStrip(192, 44, 6, 22, 40, ["#1a2234", "#283248", "#3a4660", "#4e5c7a", "#64749a"], true),
    // Below the clouds: their underside overhead (lit enough that the dark
    // Evil Clone, fought under it, stands out), low clouds passing below the
    // ship with their shadows on the land, and shreds rising past.
    ceiling: () => paintCeiling(),
    shreds: () => softStrip(192, 61, 5, 22, 38, false),
    lowShade: () => softStrip(192, 61, 5, 22, 38, true),
  })
  return scenes
}

/* The fire of entry, licking up both sides of the screen: brightest at 1,
   gone at 0. */
// The fire's pixels: a strip as wide as it can reach, for each side.
const FIRE_W = 12
let fireLayer: { c: HTMLCanvasElement; img: ImageData; px: Uint32Array } | null = null
let fireTones: Uint32Array | null = null

function paintFire(ctx: CanvasRenderingContext2D, time: number, heat: number): void {
  if (heat <= 0.02) return
  // Hottest at the screen's edge, cooling inward; tongues of it flicker and
  // race upward (the ship is falling through it). Painted into a small
  // pixel buffer, then laid down on both sides at once.
  if (!fireLayer) {
    const c = canvas(FIRE_W * 2, H)
    const g = c?.getContext("2d")
    if (!c || !g) return
    const img = g.createImageData(FIRE_W * 2, H)
    fireLayer = { c, img, px: new Uint32Array(img.data.buffer) }
    const little = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1
    fireTones = new Uint32Array(["#fff4c0", "#ffd060", "#ff9030", "#ff5018", "#a82410"].map((hex) => {
      const [r, gg, b] = rgb(hex)
      return little ? ((255 << 24) | (b << 16) | (gg << 8) | r) >>> 0 : ((r << 24) | (gg << 16) | (b << 8) | 255) >>> 0
    }))
  }
  const { c, img, px } = fireLayer
  const tones = fireTones
  if (!tones) return
  px.fill(0)
  const w = FIRE_W * 2
  for (let y = 16; y < H - 16; y++) {
    for (let side = 0; side < 2; side++) {
      const n = noise((y - time * 140 + 1e5) * 0.11, side ? 3 : 9, 17, 1 << 20, 64)
      const m = noise((y - time * 90 + 1e5) * 0.035, side ? 5 : 1, 23, 1 << 20, 64)
      const reach = Math.min(FIRE_W, Math.round(heat * (Math.max(0, n * 1.6 - 0.55) * 7 + m * 3)))
      for (let i = 0; i < reach; i++) {
        const f = i / reach
        // Ragged tips: the last pixels only every other row.
        if (f > 0.7 && (y + i) % 2 === 0) continue
        const tone = tones[Math.min(4, Math.floor(f * 4.5 + (1 - heat) * 1.5))] ?? 0
        px[y * w + (side ? w - 1 - i : i)] = tone
      }
    }
  }
  c.getContext("2d")?.putImageData(img, 0, 0)
  ctx.drawImage(c, 0, 0, FIRE_W, H, 0, 0, FIRE_W, H)
  ctx.drawImage(c, FIRE_W, 0, FIRE_W, H, W - FIRE_W, 0, FIRE_W, H)
}

/* Streaks of air rushing up past the ship: how many, how long and how fast,
   and their colour. */
function paintStreaks(ctx: CanvasRenderingContext2D, time: number, count: number, len: number, speed: number, colour: string): void {
  ctx.fillStyle = colour
  for (let i = 0; i < count; i++) {
    const x = (i * 47 + 13) % W
    const lane = x > 34 && x < W - 34
    if (lane && i % 3 !== 0) continue
    const y = Math.round((time * speed + i * 61) % (H + len * 2)) - len
    ctx.fillRect(x, y, 1, len)
  }
}

// When the current stage of this world started, for things that move
// through a stage (the clouds rising toward the ship).
let shownStage = -1
let stageFrom = 0
let lastStage = -1
let fadeFrom = -1
let fadeAt = 0
const FADE = 2.2

/* Paints one stage's scene at a moment. `into` is how far through the stage
   the ship is (seconds since it began). */
function paintStage(ctx: CanvasRenderingContext2D, stage: number, time: number, into: number, orbit: HTMLCanvasElement | null, calm: boolean): void {
  const s = prepare()
  const t = calm ? 0 : time
  if (stage <= 11) {
    if (orbit) ctx.drawImage(orbit, 0, 0)
    else {
      ctx.fillStyle = "#07060e"
      ctx.fillRect(0, 0, W, H)
    }
    if (!calm) paintEdgeAlive(ctx, t)
    paintStreaks(ctx, t, 8, 7, 120, "#ffd0a0")
    paintFire(ctx, t, 0.7)
    return
  }
  if (stage === 12) {
    if (s.upper) ctx.drawImage(s.upper, 0, 0)
    if (!calm) paintUpperAlive(ctx, t)
    if (s.wisps) scrollStrip(ctx, s.wisps, -t * 10)
    paintStreaks(ctx, t, 12, 9, 150, "#ffe0b0")
    paintFire(ctx, t, 1)
    return
  }
  if (stage === 13) {
    if (s.mid) ctx.drawImage(s.mid, 0, 0)
    // The sea of clouds below rises toward the ship through the stage.
    const rise = Math.min(46, into * 0.9)
    const top = Math.round(132 - rise)
    if (s.cloudSea) ctx.drawImage(s.cloudSea, 0, top)
    if (!calm) paintCloudSeaAlive(ctx, t, top)
    if (s.puffs) scrollStrip(ctx, s.puffs, -t * 34)
    paintStreaks(ctx, t, 10, 7, 130, "#d8e4ff")
    paintFire(ctx, t, 0.35)
    return
  }
  if (stage === 14) {
    if (s.storm) ctx.drawImage(s.storm, 0, 0)
    // Lightning somewhere in the cloud now and then: the murk lights up.
    const flash = calm ? 0 : lightning(time)
    if (flash > 0) {
      ctx.globalAlpha = flash * 0.35
      ctx.fillStyle = "#8898c8"
      ctx.fillRect(0, 16, W, H - 32)
      ctx.globalAlpha = 1
      paintBolt(ctx, time)
    }
    if (s.stormFar) scrollStrip(ctx, s.stormFar, -t * 18)
    // The towering clouds light up in a flash.
    if (flash > 0 && s.stormLit) {
      ctx.globalAlpha = flash
      scrollStrip(ctx, s.stormLit, -t * 18)
      ctx.globalAlpha = 1
    }
    if (!calm) paintStormAlive(ctx, t, flash)
    if (s.stormNear) scrollStrip(ctx, s.stormNear, -t * 70)
    // Rain, slanting past.
    ctx.fillStyle = "#6a7a98"
    for (let i = 0; i < 26; i++) {
      const x = Math.round((i * 37 + t * 30) % W)
      const y = Math.round((t * 260 + i * 53) % (H + 10)) - 5
      ctx.fillRect(x, y, 1, 3)
      ctx.fillRect(x + 1, y + 3, 1, 2)
    }
    return
  }
  // Below the clouds: the land far below, passing slowly, with the shadows
  // of the low clouds passing over it.
  if (s.ground) scrollStrip(ctx, s.ground, -t * 7)
  if (!calm) paintLandAlive(ctx, t)
  if (s.lowShade) {
    ctx.save()
    ctx.translate(9, 0)
    scrollStrip(ctx, s.lowShade, -t * 30 - 14)
    ctx.restore()
  }
  // Once the Evil Clone is destroyed, the clouds overhead part from the
  // middle and sunlight pours through.
  const gap = partAt >= 0 ? Math.min(96, Math.max(0, time - partAt) * 34) : 0
  if (gap > 0) paintSunlight(ctx, time, gap)
  if (s.ceiling) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, Math.max(0, W / 2 - gap), 66)
    ctx.rect(W / 2 + gap, 0, Math.max(0, W / 2 - gap), 66)
    ctx.clip()
    // Drifting slowly sideways.
    const drift = Math.floor((t * 4) % W)
    ctx.drawImage(s.ceiling, -drift, 0)
    ctx.drawImage(s.ceiling, W - drift, 0)
    ctx.restore()
  }
  paintBursts(ctx, time)
  if (s.shreds) scrollStrip(ctx, s.shreds, -t * 30)
  paintStreaks(ctx, t, 6, 6, 110, "#8a9ab8")
}

// When the clouds over stage 15 began to part (-1: not yet).
let partAt = -1
// Clouds bursting where the Evil Clone drops down through them.
const bursts: { x: number; at: number }[] = []

/* The Evil Clone bursting down through the clouds at `x`: puffs of cloud
   blown out and down around where it comes through. */
export function cloudBurst(x: number, time: number): void {
  bursts.push({ x, at: time })
  if (bursts.length > 3) bursts.shift()
}

// The clouds over stage 15 parting (the Evil Clone is destroyed).
export function partClouds(time: number): void {
  if (partAt < 0) partAt = time
}

function paintBursts(ctx: CanvasRenderingContext2D, time: number): void {
  for (const b of bursts) {
    const t = time - b.at
    if (t < 0 || t > 1.4) continue
    const k = t / 1.4
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI + Math.PI * 0.03 + hash(i, 3, 9) * 0.2
      const dist = 8 + k * (24 + hash(i, 5, 9) * 28)
      const x = Math.round(b.x + Math.cos(a) * dist * 1.4)
      const y = Math.round(40 + Math.sin(a) * dist * 0.7)
      // Each puff swells, then thins away (every other pixel) and shrinks.
      const r = Math.max(1, Math.round((4 + hash(i, 7, 9) * 4) * (k < 0.25 ? k / 0.25 : 1 - (k - 0.25) * 0.8)))
      const thin = k > 0.6
      for (let yy = -r; yy <= r; yy++) {
        const w = Math.round(Math.sqrt(r * r - yy * yy))
        for (let xx = -w; xx <= w; xx++) {
          if (thin && (xx + yy + x) % 2 === 0) continue
          ctx.fillStyle = yy < -r / 3 ? "#f0f4fc" : yy > r / 3 ? "#8e9ab4" : "#c4cee0"
          ctx.fillRect(x + xx, y + yy, 1, 1)
        }
      }
    }
  }
}

/* Sunlight through the parted clouds: pale gold sky in the gap, and shafts
   of light reaching down over the land, in dithered pixels. */
function paintSunlight(ctx: CanvasRenderingContext2D, time: number, gap: number): void {
  const x0 = W / 2 - gap
  const x1 = W / 2 + gap
  // Bright sky in the gap, glowing down into the haze.
  const sky = ctx.createLinearGradient(0, 0, 0, 60)
  sky.addColorStop(0, "rgb(255, 248, 224)")
  sky.addColorStop(0.6, "rgb(236, 230, 206)")
  sky.addColorStop(1, "rgba(200, 210, 210, 0)")
  ctx.fillStyle = sky
  ctx.fillRect(x0, 0, x1 - x0, 60)
  // Three soft shafts of light slanting down, fading as they go.
  ctx.save()
  ctx.globalCompositeOperation = "lighter"
  for (let i = 0; i < 3; i++) {
    const cx = W / 2 + (i - 1) * gap * 0.55 + Math.sin(time * 0.7 + i) * 2
    const top = 3 + gap * 0.05
    const g = ctx.createLinearGradient(0, 30, 0, H - 20)
    g.addColorStop(0, "rgba(255, 236, 180, 0)")
    g.addColorStop(0.12, "rgba(255, 236, 180, 0.3)")
    g.addColorStop(1, "rgba(255, 236, 180, 0)")
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(cx - top, 30)
    ctx.lineTo(cx + top, 30)
    ctx.lineTo(cx + top + 26, H - 20)
    ctx.lineTo(cx - top + 8, H - 20)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

// Whether a lightning flash began between two moments (for its thunder).
export function lightningStruck(before: number, now: number): boolean {
  const cycle = 5.3
  return Math.floor(now / cycle) !== Math.floor(before / cycle)
}

// How bright a lightning flash is now (0 most of the time).
function lightning(time: number): number {
  const cycle = 5.3
  const k = time % cycle
  if (k < 0.08) return 1
  if (k > 0.14 && k < 0.2) return 0.7
  return 0
}

// A jagged bolt in the distance, during a flash.
function paintBolt(ctx: CanvasRenderingContext2D, time: number): void {
  const n = Math.floor(time / 5.3)
  let x = 20 + ((n * 67) % 120)
  ctx.fillStyle = "#f4f8ff"
  for (let y = 18; y < 96; y += 3) {
    x += Math.round((hash(n, y, 5) - 0.5) * 6)
    ctx.fillRect(x, y, 1, 3)
    if (hash(n, y, 9) > 0.86) ctx.fillRect(x + 1, y + 2, 2, 1)
  }
}

/* Paints world 3 for this moment: the stage's own scene, fading from the
   last stage's when the ship flows from one into the next. `calm`: reduced
   motion (everything holds still). */
export function paintAtmosphere(ctx: CanvasRenderingContext2D, stage: number, time: number, orbit: HTMLCanvasElement | null, calm: boolean): void {
  if (stage !== shownStage) {
    if (shownStage >= 11 && shownStage < stage && !calm) {
      fadeFrom = shownStage
      fadeAt = time
    } else fadeFrom = -1
    lastStage = shownStage
    shownStage = stage
    stageFrom = time
    partAt = -1
    bursts.length = 0
  }
  const into = Math.max(0, time - stageFrom)
  ctx.imageSmoothingEnabled = false
  const fade = fadeFrom >= 0 ? (time - fadeAt) / FADE : 1
  if (fade < 1 && fadeFrom >= 0 && lastStage === fadeFrom) {
    paintStage(ctx, fadeFrom, time, into + 60, orbit, calm)
    ctx.globalAlpha = Math.max(0, fade)
    paintStage(ctx, stage, time, into, orbit, calm)
    ctx.globalAlpha = 1
    return
  }
  fadeFrom = -1
  paintStage(ctx, stage, time, into, orbit, calm)
}

/* The timings of world 3's events, so the sounds keep in step with the
   pictures: a piece of debris burning up beside the ship (11), red sprites
   flashing over the storms far below (12), a flock of sky rays gliding over
   the sea of clouds (13), the great shape glimpsed in the storm's lightning
   (14), and a flock of birds crossing the land below (15). */
export const ENTRY_EVENTS = { debris: 3.4, sprite: 4.7, rays: 12, raysFor: 9, birds: 10 }

// A soft round glow.
function glowAt(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgbText: string, a: number): void {
  if (a <= 0.01 || r <= 0.5) return
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(${rgbText}, ${a})`)
  g.addColorStop(1, `rgba(${rgbText}, 0)`)
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

// 11's planet below: where its edge (the horizon) is at column x.
const limbY = (x: number) => 309 - Math.sqrt(187 * 187 - (x - 80) * (x - 80))

/* 11, the edge of space: an aurora shimmering along the planet's rim,
   lightning flickering in the storms on its face, and pieces of debris
   falling in with the ship, burning up in streaks of fire. */
function paintEdgeAlive(ctx: CanvasRenderingContext2D, t: number): void {
  // The aurora: green and violet curtains rippling up off the rim.
  for (let x = 0; x < W; x += 2) {
    const y0 = limbY(x) - 2
    const wave = 0.5 + 0.5 * Math.sin(x * 0.09 + t * 1.4) * Math.sin(x * 0.031 - t * 0.6)
    const len = 4 + wave * 12
    for (let k = 0; k < len; k++) {
      ctx.globalAlpha = (1 - k / len) * (0.12 + wave * 0.3)
      ctx.fillStyle = k < len * 0.5 ? "#6affb0" : "#b080ff"
      ctx.fillRect(x, Math.round(y0 - k), 2, 1)
    }
  }
  ctx.globalAlpha = 1
  // Lightning in the storms on the planet below.
  for (let back = 0; back < 2; back++) {
    const n = Math.floor(t / 1.1) - back
    const e = t - n * 1.1
    if (e > 0.3) continue
    const x = 10 + hash(n, 1, 601) * 140
    const y = limbY(x) + 12 + hash(n, 2, 601) * 40
    if (y > H - 18) continue
    const k = e < 0.05 || (e > 0.12 && e < 0.17) ? 1 : 0.3
    glowAt(ctx, x, y, 5, "220, 230, 255", 0.7 * k)
  }
  // Debris burning up, falling in with the ship: a white-hot head, a long
  // tail of fire, sparks breaking off.
  for (let back = 0; back < 2; back++) {
    const n = Math.floor(t / ENTRY_EVENTS.debris) - back
    const e = t - n * ENTRY_EVENTS.debris
    const DUR = 2.6
    if (e > DUR) continue
    const left = n % 2 === 0
    const x0 = left ? 14 + hash(n, 1, 602) * 22 : W - 14 - hash(n, 1, 602) * 22
    const drift = (left ? 1 : -1) * (6 + hash(n, 2, 602) * 10)
    const f = e / DUR
    const hx = x0 + drift * f
    const hy = -10 + f * 150
    for (let j = 0; j < 18; j++) {
      const k = j / 18
      ctx.globalAlpha = (1 - k) * 0.85
      ctx.fillStyle = j < 2 ? "#ffffff" : j < 6 ? "#ffd060" : j < 12 ? "#ff8a2a" : "#c03010"
      const w = j < 8 ? 2 : 1
      ctx.fillRect(Math.round(hx - drift * k * 0.12) - (w > 1 ? 1 : 0), Math.round(hy - j * 1.6), w, 2)
    }
    ctx.globalAlpha = 1
    glowAt(ctx, hx, hy, 6, "255, 170, 80", 0.5)
    for (let s = 0; s < 4; s++) {
      const age = (e * 3 + s / 4) % 1
      ctx.globalAlpha = 1 - age
      ctx.fillStyle = "#ffb040"
      ctx.fillRect(Math.round(hx + (hash(n, s, 603) - 0.5) * 10 * age), Math.round(hy - 6 - age * 14), 1, 1)
    }
    ctx.globalAlpha = 1
  }
}

/* 12, the upper air: storms flashing far below over the land, with red
   sprites leaping up out of the tops of them now and then, meteors
   streaking through the deep blue, and thin high clouds glittering. */
function paintUpperAlive(ctx: CanvasRenderingContext2D, t: number): void {
  // Flashes in the storms below the horizon.
  for (let back = 0; back < 2; back++) {
    const n = Math.floor(t / 0.8) - back
    const e = t - n * 0.8
    if (e > 0.25) continue
    const x = 10 + hash(n, 1, 604) * 140
    const y = 108 + hash(n, 2, 604) * 70
    const k = e < 0.05 || (e > 0.1 && e < 0.15) ? 1 : 0.3
    glowAt(ctx, x, y, 4 + (y - 100) * 0.06, "230, 236, 255", 0.6 * k)
  }
  // Red sprites: a flash high over a storm, red tendrils reaching down.
  {
    const n = Math.floor(t / ENTRY_EVENTS.sprite)
    const e = t - n * ENTRY_EVENTS.sprite
    if (e < 0.45) {
      const x = 22 + hash(n, 1, 605) * 116
      const top = 56 + hash(n, 2, 605) * 20
      const k = e < 0.12 ? 1 : 1 - (e - 0.12) / 0.33
      glowAt(ctx, x, top + 6, 14, "255, 60, 110", 0.4 * k)
      for (let j = 0; j < 7; j++) {
        let px = x + (j - 3) * 2
        ctx.globalAlpha = 0.75 * k
        for (let y = top; y < top + 16 + (j % 3) * 4; y++) {
          px += (hash(n, j * 40 + y, 606) - 0.5) * 1.4
          ctx.fillStyle = y < top + 4 ? "#ffb0c8" : "#ff3060"
          ctx.fillRect(Math.round(px), y, 1, 1)
        }
      }
      ctx.globalAlpha = 1
      glowAt(ctx, x, top + 24, 8, "220, 230, 255", 0.6 * k)
    }
  }
  // Meteors in the deep blue.
  {
    const n = Math.floor(t / 2.9)
    const e = t - n * 2.9
    if (e < 0.4) {
      const x0 = 10 + hash(n, 1, 607) * 140
      const y0 = 20 + hash(n, 2, 607) * 40
      const dir = hash(n, 3, 607) < 0.5 ? -1 : 1
      const k = e / 0.4
      for (let j = 0; j < 10; j++) {
        ctx.globalAlpha = (1 - j / 10) * (1 - k)
        ctx.fillStyle = j < 2 ? "#ffffff" : "#ffd8a0"
        ctx.fillRect(Math.round(x0 + dir * (k * 40 - j * 1.3)), Math.round(y0 + k * 18 - j * 0.6), 1, 1)
      }
      ctx.globalAlpha = 1
    }
  }
  // High clouds glittering.
  for (let i = 0; i < 12; i++) {
    const x = (i * 43 + t * 4) % W
    const y = 70 + ((i * 17) % 28)
    const k = Math.sin(t * 2.4 + i * 2.1)
    if (k < 0.75) continue
    ctx.globalAlpha = (k - 0.75) * 4
    ctx.fillStyle = "#e8f4ff"
    ctx.fillRect(Math.round(x), y, 1, 1)
  }
  ctx.globalAlpha = 1
}

/* 13, over the sea of clouds: thunderheads glowing from within, and every
   so often a flock of great sky rays gliding over the clouds, wings rippling
   slowly, their shadows on the cloud tops. */
function paintCloudSeaAlive(ctx: CanvasRenderingContext2D, t: number, top: number): void {
  for (let back = 0; back < 2; back++) {
    const n = Math.floor(t / 1.7) - back
    const e = t - n * 1.7
    if (e > 0.35) continue
    const x = 10 + hash(n, 1, 608) * 140
    const y = top + 14 + hash(n, 2, 608) * 40
    const k = e < 0.06 || (e > 0.15 && e < 0.21) ? 1 : 0.3
    glowAt(ctx, x, y, 12, "210, 220, 255", 0.45 * k)
  }
  const n = Math.floor(t / ENTRY_EVENTS.rays)
  const e = t - n * ENTRY_EVENTS.rays
  if (e > ENTRY_EVENTS.raysFor) return
  const f = e / ENTRY_EVENTS.raysFor
  const ltr = hash(n, 1, 609) < 0.5
  const fade = Math.min(1, f * 6, (1 - f) * 6)
  for (let r = 0; r < 3; r++) {
    const x = (ltr ? -30 : W + 30) + (ltr ? 1 : -1) * f * (W + 60) - (ltr ? 1 : -1) * r * 16
    const y = top - 18 + r * 9 + Math.sin(t * 0.8 + r) * 3
    const flap = Math.sin(t * 2.2 + r * 1.3)
    const span = 15
    // The shadow on the cloud tops.
    ctx.globalAlpha = 0.25 * fade
    ctx.fillStyle = "#3a4a7a"
    ctx.beginPath()
    ctx.ellipse(x + 4, top + 14 + r * 4, span, 2, 0, 0, Math.PI * 2)
    ctx.fill()
    // The ray: a wide, dark diamond of a body, wingtips rising and falling,
    // a long thin tail, a pale glow along its leading edge.
    ctx.globalAlpha = 0.9 * fade
    ctx.fillStyle = "#34467e"
    ctx.beginPath()
    ctx.moveTo(x + (ltr ? 6 : -6), y)
    ctx.lineTo(x, y - 3 + flap * 2)
    ctx.lineTo(x - span, y - 1 - flap * 4)
    ctx.lineTo(x - (ltr ? 6 : -6), y + 3)
    ctx.lineTo(x + span, y - 1 - flap * 4)
    ctx.lineTo(x, y - 3 + flap * 2)
    ctx.closePath()
    ctx.fill()
    ctx.strokeStyle = "#a8c0f4"
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(x - span, y - 1.5 - flap * 4)
    ctx.lineTo(x, y - 3.5 + flap * 2)
    ctx.lineTo(x + span, y - 1.5 - flap * 4)
    ctx.stroke()
    ctx.fillStyle = "#d8e8ff"
    ctx.fillRect(Math.round(x - span), Math.round(y - 1 - flap * 4), 3, 1)
    ctx.fillRect(Math.round(x + span) - 2, Math.round(y - 1 - flap * 4), 3, 1)
    ctx.fillStyle = "#34467e"
    for (let k = 1; k < 14; k++) ctx.fillRect(Math.round(x - (ltr ? 1 : -1) * (6 + k)), Math.round(y + 1 + Math.sin(t * 3 + k * 0.6) * 0.8), 1, 1)
    ctx.fillStyle = "#c8e0ff"
    ctx.fillRect(Math.round(x + (ltr ? 3 : -4)), Math.round(y), 1, 1)
  }
  ctx.globalAlpha = 1
}

/* 14, inside the storm: a huge shape gliding through the clouds, seen only
   when the lightning lights them; rain mist blowing past in gusts. */
function paintStormAlive(ctx: CanvasRenderingContext2D, t: number, flash: number): void {
  for (let i = 0; i < 5; i++) {
    const p = (t * 0.9 + i / 5) % 1
    const x = W - ((p * (W + 60) + i * 37) % (W + 60)) + 30
    const y = 30 + ((i * 41 + t * 20) % 130)
    glowAt(ctx, x, y, 10 + i * 2, "120, 136, 170", 0.18)
  }
  if (flash <= 0) return
  const n = Math.floor(t / 5.3)
  const ltr = n % 2 === 0
  const u = ((t % 5.3) / 5.3)
  const x = ltr ? 20 + u * 40 + hash(n, 1, 610) * 30 : W - 20 - u * 40 - hash(n, 1, 610) * 30
  const y = 40 + hash(n, 2, 610) * 70
  const face = ltr ? 1 : -1
  ctx.save()
  ctx.globalAlpha = 0.55 * flash
  ctx.fillStyle = "#0e1424"
  // A long body like a whale's, a great fin, a tail fluke.
  ctx.beginPath()
  ctx.ellipse(x, y, 30, 8, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(x - face * 4, y - 6)
  ctx.lineTo(x - face * 14, y - 16)
  ctx.lineTo(x - face * 16, y - 6)
  ctx.closePath()
  ctx.fill()
  ctx.beginPath()
  ctx.moveTo(x - face * 28, y)
  ctx.lineTo(x - face * 40, y - 8)
  ctx.lineTo(x - face * 38, y)
  ctx.lineTo(x - face * 40, y + 8)
  ctx.closePath()
  ctx.fill()
  ctx.globalAlpha = Math.min(1, flash)
  ctx.fillStyle = "#e0f0ff"
  ctx.fillRect(Math.round(x + face * 22), Math.round(y - 2), 1, 1)
  ctx.restore()
}

/* 15, below the clouds: boats crossing the sea below, their wakes spreading
   behind them, the sun glinting on the water, and every so often a flock of
   birds crossing over the land, their shadows racing beneath them. */
// The land's pixels, to tell water from land (boats keep to the water).
let groundPx: Uint8ClampedArray | null | undefined
function isWater(x: number, sy: number): boolean {
  if (groundPx === undefined) {
    const gc = prepare().ground
    try {
      groundPx = gc?.getContext("2d")?.getImageData(0, 0, W, gc.height).data ?? null
    } catch {
      groundPx = null
    }
  }
  if (!groundPx) return true
  const row = ((Math.round(sy) % 192) + 192) % 192
  const o = (row * W + Math.max(0, Math.min(W - 1, Math.round(x)))) * 4
  const r = groundPx[o] ?? 0
  const b = groundPx[o + 2] ?? 0
  return b > r + 40
}
function paintLandAlive(ctx: CanvasRenderingContext2D, t: number): void {
  for (let i = 0; i < 3; i++) {
    const span = H + 40
    const y = ((i * 71 + t * (7 - 4 - i * 0.6)) % span + span) % span - 20
    const x = 58 + i * 20 + Math.sin(t * 0.1 + i) * 4
    if (!isWater(x, y - t * 7) || !isWater(x, y - t * 7 - 3)) continue
    for (let k = 1; k < 14; k++) {
      ctx.globalAlpha = 0.8 * (1 - k / 14)
      ctx.fillStyle = "#e0ecf4"
      ctx.fillRect(Math.round(x - k * 0.7), Math.round(y + k), 1, 1)
      ctx.fillRect(Math.round(x + k * 0.7), Math.round(y + k), 1, 1)
      if (k < 6) ctx.fillRect(Math.round(x), Math.round(y + k + 1), 1, 1)
    }
    ctx.globalAlpha = 1
    ctx.fillStyle = "#f8f4e8"
    ctx.fillRect(Math.round(x), Math.round(y) - 2, 1, 3)
    ctx.fillStyle = "#8a5a3a"
    ctx.fillRect(Math.round(x), Math.round(y) + 1, 1, 1)
  }
  for (let i = 0; i < 6; i++) {
    const x = 40 + ((i * 29) % 80)
    const y = (i * 53 + t * 7) % H
    const k = Math.sin(t * 2 + i * 1.7)
    if (k < 0.8) continue
    ctx.globalAlpha = (k - 0.8) * 5
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
  }
  ctx.globalAlpha = 1
  const n = Math.floor(t / ENTRY_EVENTS.birds)
  const e = t - n * ENTRY_EVENTS.birds
  const DUR = 6
  if (e > DUR) return
  const f = e / DUR
  const ltr = hash(n, 1, 611) < 0.5
  const y0 = 170 - hash(n, 2, 611) * 30
  const y1 = 80 + hash(n, 3, 611) * 30
  for (let b = 0; b < 7; b++) {
    const rank = Math.ceil(b / 2)
    const side = b % 2 ? -1 : 1
    const x = (ltr ? -20 : W + 20) + (ltr ? 1 : -1) * f * (W + 40) - (ltr ? 1 : -1) * rank * 5
    const y = y0 + (y1 - y0) * f + rank * 3 * side
    const flap = Math.floor(t * 7 + b * 1.3) % 2 === 0
    ctx.fillStyle = "rgba(10, 20, 30, 0.5)"
    ctx.fillRect(Math.round(x + 8) - 2, Math.round(y + 12), 5, 1)
    ctx.fillStyle = "#f4f6fa"
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
    if (flap) {
      ctx.fillRect(Math.round(x) - 2, Math.round(y) - 1, 2, 1)
      ctx.fillRect(Math.round(x) + 1, Math.round(y) - 1, 2, 1)
    } else {
      ctx.fillRect(Math.round(x) - 2, Math.round(y) + 1, 2, 1)
      ctx.fillRect(Math.round(x) + 1, Math.round(y) + 1, 2, 1)
    }
  }
}

// The world's pictures, for painting ahead of time (prewarm.ts).
export function entryRecords(): Record<string, object> {
  return { scenes: prepare() }
}
