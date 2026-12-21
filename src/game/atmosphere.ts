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
   Everything moves upward, because the ship is sinking. Each scene's still
   part is painted once, in hard pixels; the clouds are strips that wrap as
   they scroll. Bright parts down the middle are toned down, so enemies and
   shots stay easy to see. */

function canvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  return c
}

// Value noise that wraps every `px` by `py` lattice cells, so strips tile.
function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b9)
  h ^= h >>> 15
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return (h >>> 0) / 4294967295
}
function noise(x: number, y: number, seed: number, px: number, py: number): number {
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
function fbm(x: number, y: number, seed: number, px: number, py: number): number {
  return (noise(x, y, seed, px, py) * 4 + noise(x * 2, y * 2, seed + 7, px * 2, py * 2) * 2 + noise(x * 4, y * 4, seed + 13, px * 4, py * 4)) / 7
}

// 4x4 ordered dither, for stepping between two colours in pixel art.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
function dither(x: number, y: number): number {
  return ((BAYER[(y % 4) * 4 + (x % 4)] ?? 0) + 0.5) / 16
}

type RGB = [number, number, number]
function rgb(hex: string): RGB {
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

function put(img: ImageData, x: number, y: number, c: RGB): void {
  if (x < 0 || x >= img.width || y < 0 || y >= img.height) return
  const o = (y * img.width + x) * 4
  img.data[o] = c[0]
  img.data[o + 1] = c[1]
  img.data[o + 2] = c[2]
  img.data[o + 3] = 255
}

/* Tones down bright pixels down the middle of the screen, where the enemies
   fly, so they and their shots stand out. */
function muteLane(img: ImageData, cap = 150, y0 = 18, y1 = H - 16): void {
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
function scrollStrip(ctx: CanvasRenderingContext2D, strip: HTMLCanvasElement, off: number, y0 = 0): void {
  const h = strip.height
  const o = Math.floor(((off % h) + h) % h)
  ctx.drawImage(strip, 0, y0 - o)
  ctx.drawImage(strip, 0, y0 - o + h)
  if (y0 - o + 2 * h < H) ctx.drawImage(strip, 0, y0 - o + 2 * h)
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
  const sea = ["#071a40", "#0c2858", "#123a78"].map(rgb) as RGB[]
  const cloud = ["#e8eef8", "#aab8d0", "#6a7a98"].map(rgb) as RGB[]
  const land = ["#2a5a38", "#3a6a40", "#6a5a38"].map(rgb) as RGB[]
  for (let x = 0; x < W; x++) {
    const hz = horizon(x)
    // The glowing air: a halo above the curve, then bright bands along it.
    for (let k = 1; k <= 6; k++) if (dither(x, hz - k) < (7 - k) / 8) put(img, x, hz - k, k > 3 ? rgb("#1e4aa0") : (glow[0] as RGB))
    put(img, x, hz, glow[1] as RGB)
    put(img, x, hz + 1, glow[3] as RGB)
    put(img, x, hz + 2, glow[2] as RGB)
    for (let y = hz + 3; y < H; y++) {
      // Foreshortened toward the horizon.
      const depth = (y - hz) / (H - hz)
      const nx = (x - 80) / (5 + depth * 13)
      const ny = (y - hz) / (1.6 + depth * 6.5)
      const n = fbm(nx + 40, ny + 9, 31, 256, 256)
      const m = fbm(nx * 0.35 + 5, ny * 0.35 + 2, 77, 256, 256)
      let col = sea[n < 0.44 ? 0 : n < 0.54 ? 1 : 2] as RGB
      // Continents (more toward the sides), then cloud swirls over all.
      const shore = m + Math.abs(x - 80) / 400
      if (shore > 0.6) col = land[shore > 0.7 ? 2 : shore > 0.64 ? 1 : 0] as RGB
      if (n > 0.6 + dither(x, y) * 0.05) col = cloud[n > 0.69 ? 0 : n > 0.64 ? 1 : 2] as RGB
      // Haze near the horizon.
      if (depth < 0.14 && dither(x, y) < 0.6 - depth * 4.2) col = rgb("#3a5ab0")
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
   hazy with distance: sea, shallows, beaches, grassland, forest and snowy
   peaks. A strip that wraps top to bottom, so it can scroll as the ship
   flies on over it. */
function paintGround(): HTMLCanvasElement | null {
  const h = 192
  const c = canvas(W, h)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const img = g.createImageData(W, h)
  const haze = rgb("#3e5474")
  const tones: [number, string][] = [
    [0.4, "#0c2a4c"],
    [0.47, "#14406a"],
    [0.5, "#2a6a8a"],
    [0.52, "#a89870"],
    [0.6, "#3a6a3c"],
    [0.7, "#2a5230"],
    [0.78, "#5a5a50"],
    [2, "#c8d0d8"],
  ]
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < W; x++) {
      // Land more toward the sides, sea down the middle.
      const n = fbm(x / 30, y / 30, 87, Math.round(W / 30) || 1, Math.round(h / 30)) + Math.abs(x - W / 2) / 260 - 0.05
      const d = n + (dither(x, y) - 0.5) * 0.02
      let col = rgb(tones.find(([at]) => d < at)?.[1] ?? "#c8d0d8")
      // Distance haze.
      col = col.map((v, k) => v + ((haze[k] ?? 0) - v) * 0.38) as RGB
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
}
let scenes: Scenes | null = null

// Every scene's still parts and cloud strips, made the first time this world
// is drawn.
function prepare(): Scenes {
  if (scenes) return scenes
  scenes = {
    upper: paintUpper(),
    mid: paintMid(),
    storm: paintStorm(),
    ground: paintGround(),
    // Thin high wisps over the upper atmosphere.
    wisps: cloudStrip(192, 5, 0.18, ["#c8d4ec", "#8a9cc0", "#5a6a98"], 26, true),
    // The sea of clouds under stage 13's sky (a wide band, lit from above).
    sea: cloudStrip(96, 9, 0.62, ["#c8d4ea", "#8e9cbc", "#5e6c92"], 20, true),
    // Puffs of cloud rising past at the sides.
    puffs: cloudStrip(192, 21, 0.28, ["#c8d4ea", "#8e9cbc", "#5a6890"], 16, true),
    // Inside the storm: far, dim cloud, and near, darker masses at the sides.
    stormFar: cloudStrip(192, 33, 0.42, ["#4e5a74", "#3a465e", "#2a3448"], 22, true),
    stormNear: cloudStrip(192, 44, 0.3, ["#7a86a0", "#505c74", "#323c52"], 14, true),
    // Below the clouds: their dark underside overhead, and shreds rising past.
    // (Lit enough that the dark Evil Clone, fought under it, stands out.)
    ceiling: cloudStrip(64, 52, 0.7, ["#a4b0c8", "#7c88a2", "#5a6680"], 18, false),
    shreds: cloudStrip(192, 61, 0.2, ["#a8b4cc", "#6e7a96", "#4a5670"], 12, true),
  }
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
      const n = noise((y + time * 140) * 0.11, side ? 3 : 9, 17, 1 << 20, 64)
      const m = noise((y + time * 90) * 0.035, side ? 5 : 1, 23, 1 << 20, 64)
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
    const y = H - Math.round(((time * speed + i * 61) % (H + len * 2)))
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
    paintStreaks(ctx, t, 8, 7, 120, "#ffd0a0")
    paintFire(ctx, t, 0.7)
    return
  }
  if (stage === 12) {
    if (s.upper) ctx.drawImage(s.upper, 0, 0)
    if (s.wisps) scrollStrip(ctx, s.wisps, t * 10)
    paintStreaks(ctx, t, 12, 9, 150, "#ffe0b0")
    paintFire(ctx, t, 1)
    return
  }
  if (stage === 13) {
    if (s.mid) ctx.drawImage(s.mid, 0, 0)
    // The sea of clouds below rises toward the ship through the stage.
    const rise = Math.min(46, into * 0.9)
    const top = Math.round(140 - rise)
    ctx.fillStyle = "#5e6c92"
    ctx.fillRect(0, top + 40, W, H)
    if (s.sea) {
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, top, W, H - top)
      ctx.clip()
      scrollStrip(ctx, s.sea, t * 6, top)
      ctx.restore()
    }
    if (s.puffs) scrollStrip(ctx, s.puffs, t * 34)
    paintStreaks(ctx, t, 10, 7, 130, "#d8e4ff")
    paintFire(ctx, t, 0.35)
    return
  }
  if (stage === 14) {
    if (s.storm) ctx.drawImage(s.storm, 0, 0)
    // Lightning somewhere in the cloud now and then: the murk lights up.
    const flash = calm ? 0 : lightning(time)
    if (flash > 0) {
      ctx.globalAlpha = flash * 0.5
      ctx.fillStyle = "#b8c8f0"
      ctx.fillRect(0, 16, W, H - 32)
      ctx.globalAlpha = 1
      paintBolt(ctx, time)
    }
    if (s.stormFar) scrollStrip(ctx, s.stormFar, t * 28)
    if (s.stormNear) scrollStrip(ctx, s.stormNear, t * 70)
    // Rain, slanting past.
    ctx.fillStyle = "#6a7a98"
    for (let i = 0; i < 26; i++) {
      const x = Math.round((i * 37 + t * 30) % W)
      const y = H - Math.round((t * 260 + i * 53) % (H + 10))
      ctx.fillRect(x, y, 1, 3)
      ctx.fillRect(x + 1, y + 3, 1, 2)
    }
    return
  }
  // Below the clouds: the land far below, passing slowly.
  if (s.ground) scrollStrip(ctx, s.ground, t * 7)
  // Once the Evil Clone is destroyed, the clouds overhead part from the
  // middle and sunlight pours through.
  const gap = partAt >= 0 ? Math.min(96, Math.max(0, time - partAt) * 34) : 0
  if (gap > 0) paintSunlight(ctx, time, gap)
  if (s.ceiling) {
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 0, Math.max(0, W / 2 - gap), 44)
    ctx.rect(W / 2 + gap, 0, Math.max(0, W / 2 - gap), 44)
    ctx.clip()
    scrollStrip(ctx, s.ceiling, t * 8, 0)
    ctx.restore()
    // The underside's ragged edge.
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 44, Math.max(0, W / 2 - gap), 8)
    ctx.rect(W / 2 + gap, 44, Math.max(0, W / 2 - gap), 8)
    ctx.clip()
    ctx.fillStyle = "#5a6680"
    for (let x = 0; x < W; x++) {
      const d = Math.round(noise(x * 0.15 + t * 0.4, 2, 71, 4096, 64) * 6)
      ctx.fillRect(x, 44, 1, d)
    }
    ctx.restore()
  }
  paintBursts(ctx, time)
  if (s.shreds) scrollStrip(ctx, s.shreds, t * 46)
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
  const x0 = Math.round(W / 2 - gap)
  const x1 = Math.round(W / 2 + gap)
  // The sky above, bright near the top, dithered down to haze.
  for (let y = 0; y < 50; y++) {
    const k = y / 50
    for (let x = x0; x < x1; x++) {
      ctx.fillStyle = dither(x & 1023, y) < 1 - k ? "#fff4d0" : "#c8ccc0"
      ctx.fillRect(x, y, 1, 1)
    }
  }
  // Three shafts of light slanting down, thinning as they go.
  ctx.fillStyle = "#f4e8b8"
  for (let i = 0; i < 3; i++) {
    const cx = W / 2 + (i - 1) * gap * 0.55
    const wobble = Math.sin(time * 0.7 + i) * 2
    for (let y = 44; y < H - 16; y++) {
      const spread = 2 + (y - 44) * 0.05
      const density = 0.34 - (y - 44) / 300
      if (density <= 0) break
      const mid = cx + (y - 44) * 0.16 + wobble
      for (let x = Math.round(mid - spread); x <= Math.round(mid + spread); x++) {
        if (dither(x & 1023, y) < density) ctx.fillRect(x, y, 1, 1)
      }
    }
  }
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
