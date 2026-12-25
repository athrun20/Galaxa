import type { Game } from "@/game/engine"
import { bake } from "@/game/sprites"
import { MOTHER, MOTHER_PAL } from "./intro"
import { H, W, clamp } from "./shared"

// The first world (stages 1–5) as a short journey. Stage 1 opens in the
// wreckage of the mothership lost in the intro, burning hulks drifting past.
// Stage by stage the fighter flies away from Earth (shrinking and sinking
// into the corner) toward the Moon (growing). In stage 4 the VOIDWING, the
// carrier that destroyed the mothership, passes across the Moon far away,
// before it attacks for real in stage 5.
// These are methods of Game; engine.ts attaches them to Game.prototype.

// Where Earth (centre and radius, it sits off the right edge) and the Moon
// are on each stage, 1 to 5. Between stages they glide from one to the next.
const EARTH: [number, number, number][] = [
  [187.5, 111.7, 106.2],
  [194, 128, 90],
  [200, 146, 72],
  [204, 164, 56],
  [206, 178, 44],
]
const MOON: [number, number, number][] = [
  [32, 46, 5],
  [34, 50, 10],
  [36, 56, 18],
  [36, 62, 28],
  [36, 66, 36],
]
// How fast the journey moves on (stages a second) when a stage changes.
const GLIDE = 0.22
// The VOIDWING's pass: it starts just after stage 4 begins (a short stage,
// where the enemies only fly through) and carries on across the break into
// stage 5, gone before the boss arrives.
const SHADOW_AT = 0.6
const SHADOW_FOR = 9

// The cloud layer drifting over Earth: a strip that wraps around the globe.
const CLOUD_W = 256
const CLOUD_H = 128
// How fast the clouds drift (globe turns a second, roughly).
const CLOUD_SPEED = 0.006

type Piece = { canvas: HTMLCanvasElement; burns: [number, number][] }

let earth: HTMLCanvasElement | null = null
let space: HTMLCanvasElement | null = null
let moon: HTMLCanvasElement | null = null
let pieces: Piece[] | null = null
let shadow: HTMLCanvasElement | null = null
let clouds: HTMLCanvasElement | null = null
// City lights on Earth's night side: where they are (relative to its centre,
// in radii) and how each flickers.
let cities: [number, number, number][] | null = null

function canvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  return c
}

function seeded(start: number): () => number {
  let seed = start
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

/* Splits the planets picture into Earth (cut out, so it can move and shrink)
   and empty space (Earth painted over with the night sky and its stars). */
function splitPlate(plate: HTMLCanvasElement): void {
  if (earth && space) return
  const g = plate.getContext("2d")
  if (!g) return
  const [cx, cy, r] = EARTH[0]
  const src = g.getImageData(0, 0, W, H)
  // The night sky's colour, from the dark pixels well away from Earth.
  let sr = 0
  let sg = 0
  let sb = 0
  let count = 0
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < 60; x++) {
      const i = (y * W + x) * 4
      const lum = src.data[i] + src.data[i + 1] + src.data[i + 2]
      if (lum < 45) {
        sr += src.data[i]
        sg += src.data[i + 1]
        sb += src.data[i + 2]
        count++
      }
    }
  }
  const sky = [Math.round(sr / Math.max(1, count)), Math.round(sg / Math.max(1, count)), Math.round(sb / Math.max(1, count))]
  // Earth: everything inside its disc, plus its thin glowing rim fading out.
  const size = Math.ceil(r * 2 + 8)
  const e = canvas(size, size)
  const s = canvas(W, H)
  const eg = e?.getContext("2d")
  const sg2 = s?.getContext("2d")
  if (!e || !s || !eg || !sg2) return
  const out = eg.createImageData(size, size)
  const sky2 = sg2.createImageData(W, H)
  sky2.data.set(src.data)
  const ox = cx - size / 2
  const oy = cy - size / 2
  const rnd = seeded(11)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy)
      if (d > r + 4) continue
      const i = (y * W + x) * 4
      const lum = (src.data[i] + src.data[i + 1] + src.data[i + 2]) / 3
      const a = d <= r ? 255 : Math.round(clamp((lum - 12) / 60, 0, 1) * 255 * clamp((r + 4 - d) / 4, 0, 1))
      const ex = Math.floor(x - ox)
      const ey = Math.floor(y - oy)
      if (ex >= 0 && ey >= 0 && ex < size && ey < size) {
        const j = (ey * size + ex) * 4
        out.data[j] = src.data[i]
        out.data[j + 1] = src.data[i + 1]
        out.data[j + 2] = src.data[i + 2]
        out.data[j + 3] = a
      }
      // The sky behind it: night, with a scattering of stars.
      const star = rnd() < 0.005
      const tw = 60 + Math.floor(rnd() * rnd() * 150)
      sky2.data[i] = star ? tw : sky[0]
      sky2.data[i + 1] = star ? tw : sky[1]
      sky2.data[i + 2] = star ? Math.min(255, tw + 30) : sky[2]
      sky2.data[i + 3] = 255
    }
  }
  eg.putImageData(out, 0, 0)
  sg2.putImageData(sky2, 0, 0)
  earth = e
  space = s
}

/* The Moon, painted once large: a grey ball lit from the upper right, with
   dark seas, craters with bright rims, and a dark limb. Drawn smaller as
   needed. */
function paintMoon(): HTMLCanvasElement | null {
  if (moon) return moon
  const R = 48
  const size = R * 2 + 2
  const c = canvas(size, size)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const img = g.createImageData(size, size)
  const rnd = seeded(23)
  const craters: [number, number, number][] = []
  for (let i = 0; i < 26; i++) craters.push([(rnd() * 2 - 1) * R * 0.85, (rnd() * 2 - 1) * R * 0.85, 2 + rnd() * rnd() * 10])
  const seas: [number, number, number][] = [
    [-14, -10, 16],
    [8, -18, 11],
    [-4, 12, 13],
    [16, 6, 9],
  ]
  const light = [0.55, -0.5, 0.67]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5 - size / 2
      const py = y + 0.5 - size / 2
      const d = Math.hypot(px, py)
      if (d > R) continue
      const nz = Math.sqrt(Math.max(0, 1 - (d / R) ** 2))
      const nx = px / R
      const ny = py / R
      let shade = clamp(nx * light[0] + ny * light[1] + nz * light[2], 0, 1)
      shade = 0.12 + 0.88 * shade
      let tone = 0.62
      for (const [sx, sy, sr] of seas) {
        const k = Math.hypot(px - sx, py - sy) / sr
        if (k < 1) tone -= 0.16 * (1 - k * k)
      }
      for (const [kx, ky, kr] of craters) {
        const k = Math.hypot(px - kx, py - ky) / kr
        if (k < 0.8) tone -= 0.07
        else if (k < 1.05) tone += (px - kx) * light[0] - (py - ky) * light[1] > 0 ? 0.1 : -0.05
      }
      tone += (rnd() - 0.5) * 0.05
      const v = clamp(tone * shade, 0, 1)
      const i = (y * size + x) * 4
      img.data[i] = Math.round(v * 230 + 10)
      img.data[i + 1] = Math.round(v * 228 + 10)
      img.data[i + 2] = Math.round(v * 236 + 16)
      img.data[i + 3] = d > R - 1 ? 160 : 255
    }
  }
  g.putImageData(img, 0, 0)
  moon = c
  return c
}

/* The drifting cloud layer: soft white swirls on a clear background, made
   from smooth noise that wraps left to right. */
function paintClouds(): HTMLCanvasElement | null {
  if (clouds) return clouds
  const c = canvas(CLOUD_W, CLOUD_H)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const rnd = seeded(71)
  const layers: { cells: number; vals: number[] }[] = []
  for (const cells of [4, 8, 16, 32]) {
    const vals: number[] = []
    for (let i = 0; i < cells * (cells / 2 + 1); i++) vals.push(rnd())
    layers.push({ cells, vals })
  }
  const smooth = (t: number) => t * t * (3 - 2 * t)
  const img = g.createImageData(CLOUD_W, CLOUD_H)
  for (let y = 0; y < CLOUD_H; y++) {
    for (let x = 0; x < CLOUD_W; x++) {
      let v = 0
      let wsum = 0
      let amp = 1
      for (const { cells, vals } of layers) {
        const rows = cells / 2
        const fx = (x / CLOUD_W) * cells
        const fy = (y / CLOUD_H) * rows
        const x0 = Math.floor(fx) % cells
        const x1 = (x0 + 1) % cells
        const y0 = Math.floor(fy)
        const y1 = y0 + 1
        const tx = smooth(fx - Math.floor(fx))
        const ty = smooth(fy - y0)
        const at = (cx: number, cy: number) => vals[cy * cells + cx]
        const a = at(x0, y0) + (at(x1, y0) - at(x0, y0)) * tx
        const b = at(x0, y1) + (at(x1, y1) - at(x0, y1)) * tx
        v += (a + (b - a) * ty) * amp
        wsum += amp
        amp *= 0.55
      }
      v /= wsum
      const a = clamp((v - 0.52) / 0.18, 0, 1)
      const i = (y * CLOUD_W + x) * 4
      img.data[i] = 245
      img.data[i + 1] = 248
      img.data[i + 2] = 255
      img.data[i + 3] = Math.round(a * a * 200)
    }
  }
  g.putImageData(img, 0, 0)
  clouds = c
  return c
}

/* Picks the spots for city lights: dark land pixels on Earth's night side
   (the lower left of the disc), so the lights sit on the continents there. */
function pickCities(): [number, number, number][] {
  if (cities) return cities
  const out: [number, number, number][] = []
  const g = earth?.getContext("2d")
  if (!earth || !g) return out
  const img = g.getImageData(0, 0, earth.width, earth.height)
  const c = earth.width / 2
  const r = EARTH[0][2]
  const rnd = seeded(97)
  for (let tries = 0; tries < 6000 && out.length < 40; tries++) {
    const ang = (104 + rnd() * 46) * (Math.PI / 180)
    const d = r * (0.8 + rnd() * 0.19)
    const x = Math.floor(c + Math.cos(ang) * d)
    const y = Math.floor(c + Math.sin(ang) * d)
    const i = (y * earth.width + x) * 4
    if (img.data[i + 3] < 255) continue
    const red = img.data[i]
    const grn = img.data[i + 1]
    const blu = img.data[i + 2]
    // Land, not sea: not much bluer than it is red and green.
    if (blu > (red + grn) * 0.75 + 12) continue
    // Only where it is properly dark: night.
    if (red + grn + blu > 120) continue
    out.push([(x + 0.5 - c) / r, (y + 0.5 - c) / r, rnd() * 6])
  }
  cities = out
  return out
}

/* The mothership's wreckage: its picture cut into four broken chunks (wings,
   bow, stern), charred, with ragged edges where they tore apart. Each keeps a
   few spots along its torn edges that still burn. */
function paintPieces(): Piece[] | null {
  if (pieces) return pieces
  if (typeof document === "undefined") return null
  const whole = bake(MOTHER, MOTHER_PAL)
  const g = whole.getContext("2d")
  if (!g) return null
  const w = whole.width
  const h = whole.height
  const src = g.getImageData(0, 0, w, h)
  const mid = Math.floor(w / 2)
  // Which chunk each pixel went to: by where it sits, with a ragged tear.
  const rnd = seeded(5)
  const jag: number[] = []
  for (let i = 0; i < 64; i++) jag.push(Math.floor(rnd() * 3) - 1)
  const which = (x: number, y: number): number => {
    const cut1 = mid - 6 + jag[y % 64]
    const cut2 = mid + 6 + jag[(y + 17) % 64]
    const cut3 = 13 + jag[(x + 9) % 64]
    if (x < cut1) return 0
    if (x > cut2) return 1
    return y < cut3 ? 2 : 3
  }
  const out: Piece[] = []
  for (let k = 0; k < 4; k++) {
    const c = canvas(w, h)
    const pg = c?.getContext("2d")
    if (!c || !pg) return null
    const img = pg.createImageData(w, h)
    const burns: [number, number][] = []
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        if (src.data[i + 3] === 0 || which(x, y) !== k) continue
        // Torn edges: a pixel next to another chunk is scorched, some burning.
        const edge = [-1, 1].some((d) => (x + d >= 0 && x + d < w && which(x + d, y) !== k && src.data[i + d * 4 + 3] > 0) || (y + d >= 0 && y + d < h && which(x, y + d) !== k && src.data[i + d * w * 4 + 3] > 0))
        const char = edge ? 0.35 : 0.72
        img.data[i] = Math.round(src.data[i] * char)
        img.data[i + 1] = Math.round(src.data[i + 1] * char * 0.95)
        img.data[i + 2] = Math.round(src.data[i + 2] * char * 0.95)
        img.data[i + 3] = 255
        if (edge && rnd() < 0.3) burns.push([x, y])
      }
    }
    pg.putImageData(img, 0, 0)
    out.push({ canvas: c, burns })
  }
  pieces = out
  return out
}

// How each chunk drifts through stage 1: when it appears (seconds into the
// stage), where it enters and leaves, how long it takes, its size and spin.
const DRIFT: { at: number; from: [number, number]; to: [number, number]; for: number; scale: number; spin: number; turn: number }[] = [
  { at: 0, from: [30, 30], to: [-60, 230], for: 34, scale: 2, spin: -0.05, turn: 0.4 },
  { at: 1.5, from: [112, -40], to: [170, 240], for: 42, scale: 2.2, spin: 0.04, turn: -0.3 },
  { at: 9, from: [-50, 70], to: [220, 130], for: 46, scale: 1.6, spin: 0.07, turn: 1.2 },
  { at: 17, from: [215, 20], to: [-60, 160], for: 44, scale: 1.8, spin: -0.06, turn: 2.4 },
]

/* The VOIDWING as a far silhouette: black against the Moon, with a few red
   running lights. Rendered once from its own drawing. */
function paintShadow(game: Game): HTMLCanvasElement | null {
  if (shadow) return shadow
  const c = canvas(W, 80)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  try {
    game.drawDreadnought(g, W / 2, 40, { open: false, hurt: false, attack: false, gap: 0 })
  } catch {
    return null
  }
  g.globalCompositeOperation = "source-in"
  g.fillStyle = "#07060c"
  g.fillRect(0, 0, W, 80)
  shadow = c
  return c
}

// Builds the first world's pictures ahead of time (called once its picture loads).
export function prepareWorld1(plate: HTMLCanvasElement): void {
  try {
    splitPlate(plate)
    paintMoon()
    paintClouds()
    paintPieces()
    pickCities()
  } catch {
    /* they are built when first needed instead */
  }
}

// A repeatable random number from 0 to 1 for (a, b, seed).
function rand(a: number, b: number, seed: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453
  return v - Math.floor(v)
}

// A soft round glow.
function glow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgbText: string, a: number): void {
  if (a <= 0.01 || r <= 0.5) return
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(${rgbText}, ${a})`)
  g.addColorStop(1, `rgba(${rgbText}, 0)`)
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

// A star's sparkle: a point with a little cross of light when bright.
function twinkle(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, col: string): void {
  if (k <= 0.05) return
  ctx.globalAlpha = Math.min(1, k)
  ctx.fillStyle = col
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
  if (k > 0.75) {
    ctx.globalAlpha = (k - 0.75) * 3
    ctx.fillRect(Math.round(x) - 1, Math.round(y), 3, 1)
    ctx.fillRect(Math.round(x), Math.round(y) - 1, 1, 3)
  }
  ctx.globalAlpha = 1
}

/* The timings of the first world's events, so their sounds keep in step:
   a rocket launching from Earth (stages 1 and 2), a comet sailing across
   (stages 3 to 5), and meteorites striking the Moon. */
export const HOME_EVENTS = { rocket: 11, comet: 34, cometFor: 24, impact: 3.7, shoot: 4.3 }
// Which event of each kind has had its sound.
const heard: Record<string, number> = {}

export const world1Methods = {
  // Whether the journey's scene is showing: the first world, in play.
  journeyOn(this: Game): boolean {
    const on = this.envId === "planets" && this.mode !== "title" && this.mode !== "intro" && this.mode !== "ending" && this.mode !== "victory"
    if (!on) this.journeyStage = 0
    return on
  },

  /* Draws the first world's scene in place of its still picture: the night
     sky, the Moon and Earth where the journey has reached, the wreckage in
     stage 1, and the VOIDWING's pass in stage 4. Returns false if the
     picture isn't ready yet. */
  drawJourney(this: Game, ctx: CanvasRenderingContext2D, plate: HTMLCanvasElement): boolean {
    splitPlate(plate)
    if (!earth || !space) return false
    // A new stage (or a new game) starts its own clock for the wreckage and
    // the VOIDWING's pass.
    if (this.stage !== this.journeyStage) {
      this.journeyStage = this.stage
      this.stageStartAt = this.time
      if (this.stage === 4) {
        this.vwPassAt = this.time
        this.vwPassHeard = false
      } else if (this.stage !== 5) this.vwPassAt = -1
    }
    // The journey glides on to the current stage.
    const dt = clamp(this.time - this.journeyAt, 0, 0.1)
    this.journeyAt = this.time
    const target = clamp(this.stage - 1, 0, 4)
    if (Math.abs(target - this.journey) > 1.2 || this.reduced) this.journey = target
    else if (this.journey < target) this.journey = Math.min(target, this.journey + dt * GLIDE)
    else if (this.journey > target) this.journey = Math.max(target, this.journey - dt * GLIDE)
    const k = this.journey
    const i = Math.min(3, Math.floor(k))
    const f = k - i
    const ease = f * f * (3 - 2 * f)
    const lerp3 = (a: [number, number, number], b: [number, number, number]) => [a[0] + (b[0] - a[0]) * ease, a[1] + (b[1] - a[1]) * ease, a[2] + (b[2] - a[2]) * ease]
    const [ex, ey, er] = lerp3(EARTH[i], EARTH[i + 1] ?? EARTH[i])
    const [mx, my, mr] = lerp3(MOON[i], MOON[i + 1] ?? MOON[i])
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(space, 0, 0)
    const lively = !this.reduced && this.mode !== "warp"
    if (lively) this.drawFarSky(ctx)
    // The Moon.
    const m = paintMoon()
    if (m) {
      ctx.imageSmoothingEnabled = mr < 30
      ctx.drawImage(m, mx - mr, my - mr, mr * 2, mr * 2)
    }
    this.moonAt = { x: mx, y: my, r: mr }
    if (lively) this.drawMoonLife(ctx, mx, my, mr)
    this.drawCraters(ctx, mx, my, mr)
    this.drawVoidwingPass(ctx, mx, my, mr)
    // Earth.
    const size = earth.width * (er / EARTH[0][2])
    ctx.imageSmoothingEnabled = er < EARTH[0][2] - 0.5
    ctx.drawImage(earth, ex - size / 2, ey - size / 2, size, size)
    ctx.imageSmoothingEnabled = false
    if (!this.reduced) this.drawLivingEarth(ctx, ex, ey, er)
    if (lively) this.drawEarthMore(ctx, ex, ey, er)
    if (!this.reduced && this.mode !== "warp") this.drawBattle(ctx, ex, ey, er)
    this.drawWreckage(ctx)
    return true
  },

  /* Earth alive: clouds drifting slowly across it (wrapped round the globe,
     bunching up toward its edge), city lights twinkling on its night side,
     a thin blue band of atmosphere round its rim, sunrise glowing where
     night meets day, and satellites crossing in front of it. */
  drawLivingEarth(this: Game, ctx: CanvasRenderingContext2D, ex: number, ey: number, er: number): void {
    const t = this.time
    // The clouds, column by column: each column of the disc shows the slice
    // of the cloud strip at that longitude, so they bunch up at the rim.
    const cl = paintClouds()
    if (cl) {
      const scroll = (t * CLOUD_SPEED * CLOUD_W) % CLOUD_W
      ctx.globalAlpha = 0.42
      const left = Math.max(0, Math.floor(ex - er))
      const right = Math.min(W, Math.ceil(ex + er))
      for (let x = left; x < right; x++) {
        const dx = x + 0.5 - ex
        if (Math.abs(dx) >= er) continue
        const half = Math.sqrt(er * er - dx * dx)
        const lon = Math.asin(dx / er)
        const u = (((lon / Math.PI + 0.5) * (CLOUD_W / 2) + scroll) % CLOUD_W + CLOUD_W) % CLOUD_W
        ctx.drawImage(cl, Math.floor(u), 0, 1, CLOUD_H, x, ey - half, 1, half * 2)
      }
      // Clouds on the night side are in shadow.
      ctx.globalAlpha = 1
      ctx.save()
      ctx.beginPath()
      ctx.arc(ex, ey, er, 0, Math.PI * 2)
      ctx.clip()
      const night = ctx.createLinearGradient(ex + Math.cos(2.2) * er, ey + Math.sin(2.2) * er, ex + Math.cos(-0.94) * er * 0.2, ey + Math.sin(-0.94) * er * 0.2)
      night.addColorStop(0, "rgba(4, 6, 20, 0.55)")
      night.addColorStop(0.45, "rgba(4, 6, 20, 0.15)")
      night.addColorStop(1, "rgba(4, 6, 20, 0)")
      ctx.fillStyle = night
      ctx.fillRect(ex - er, ey - er, er * 2, er * 2)
      ctx.restore()
    }
    // City lights on the night side.
    for (const [cx, cy, ph] of pickCities()) {
      const x = ex + cx * er
      const y = ey + cy * er
      if (x < 0 || x >= W || y < 16 || y >= H - 16) continue
      const tw = Math.sin(t * 1.7 + ph * 3)
      if (tw < -0.6) continue
      ctx.fillStyle = tw > 0.7 ? "#fff2b0" : "#ffb44a"
      ctx.globalAlpha = 0.4 + 0.3 * tw
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
    }
    ctx.globalAlpha = 1
    // The atmosphere: a thin blue band round the rim, breathing gently.
    ctx.save()
    ctx.lineWidth = 2
    ctx.strokeStyle = `rgba(120, 190, 255, ${0.28 + 0.08 * Math.sin(t * 0.8)})`
    ctx.beginPath()
    ctx.arc(ex, ey, er + 1, 0, Math.PI * 2)
    ctx.stroke()
    ctx.lineWidth = 1
    ctx.strokeStyle = "rgba(170, 220, 255, 0.35)"
    ctx.beginPath()
    ctx.arc(ex, ey, er + 2.5, 0, Math.PI * 2)
    ctx.stroke()
    // Sunrise: a golden glow on the rim where night meets day.
    const sun = 2.98
    const glow = 0.55 + 0.25 * Math.sin(t * 0.5)
    for (let i = -6; i <= 6; i++) {
      const a = sun + i * 0.035
      const k = 1 - Math.abs(i) / 7
      ctx.strokeStyle = `rgba(255, ${200 - Math.abs(i) * 8}, 120, ${glow * k})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(ex, ey, er + 1, a - 0.02, a + 0.02)
      ctx.stroke()
    }
    const sx = ex + Math.cos(sun) * (er + 1)
    const sy = ey + Math.sin(sun) * (er + 1)
    const flare = ctx.createRadialGradient(sx, sy, 0, sx, sy, 10)
    flare.addColorStop(0, `rgba(255, 240, 200, ${0.7 * glow})`)
    flare.addColorStop(1, "rgba(255, 180, 90, 0)")
    ctx.fillStyle = flare
    ctx.fillRect(sx - 10, sy - 10, 20, 20)
    ctx.restore()
    // Satellites in orbit, crossing in front of Earth: each a blinking dot,
    // the space station a little bigger with its solar wings.
    const scale = er / EARTH[0][2]
    for (let i = 0; i < 3; i++) {
      const period = [26, 37, 49][i]
      const a = ((t / period + i * 0.37) % 1) * Math.PI * 2
      // Only the half of the orbit in front of Earth.
      const front = Math.cos(a)
      if (front < 0) continue
      const orbit = er * (1.05 + i * 0.05)
      const tilt = [0.35, -0.2, 0.6][i]
      const x = ex - front * orbit * 0.98
      const y = ey + Math.sin(a) * orbit * 0.9 + tilt * (x - ex) * 0.4
      if (x < -2 || x > W + 2) continue
      const blink = Math.floor(t * 3 + i) % 3 === 0
      if (i === 0) {
        // The space station.
        const sz = Math.max(1, Math.round(2 * scale + 0.5))
        ctx.fillStyle = "#c8d4e8"
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
        ctx.fillStyle = "#6a8ac8"
        ctx.fillRect(Math.round(x) - sz, Math.round(y), sz, 1)
        ctx.fillRect(Math.round(x) + 1, Math.round(y), sz, 1)
        if (blink) {
          ctx.fillStyle = "#ffffff"
          ctx.fillRect(Math.round(x), Math.round(y) - 1, 1, 1)
        }
      } else {
        ctx.fillStyle = blink ? "#ffffff" : "#8fa4c8"
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
      }
    }
  },

  /* A battle far away round Earth: tiny defenders (blue) and raiders (red)
     wheeling round each other in dogfights just off its rim, laser flashes
     between them, Earth's orbital guns firing beams up from its edge, and
     now and then a distant explosion. It all stays close to Earth, so as the
     journey leaves Earth behind the battle falls away too; by stage 4 it is
     gone. Thin and small, so none of it looks like a shot at the player. */
  drawBattle(this: Game, ctx: CanvasRenderingContext2D, ex: number, ey: number, er: number): void {
    const fade = clamp(1 - this.journey / 3, 0, 1)
    if (fade <= 0) return
    const t = this.time
    const scale = er / EARTH[0][2]
    // Places just off Earth's rim (angles round it) where the fights are.
    const spots = [3.4, 3.75, 2.75, 4.1]
    ctx.save()
    for (let i = 0; i < spots.length; i++) {
      const a = spots[i] + Math.sin(t * 0.07 + i) * 0.08
      const d = er + (10 + i * 5) * Math.max(0.5, scale)
      const fx = ex + Math.cos(a) * d
      const fy = ey + Math.sin(a) * d
      if (fx < -10 || fx > W + 10 || fy < 18 || fy > H - 18) continue
      // A defender chasing a raider round a little loop.
      const sp = 1.3 + i * 0.25
      const rx = 6 * Math.max(0.5, scale) + 2
      const p = t * sp + i * 1.7
      const raider = { x: fx + Math.cos(p) * rx, y: fy + Math.sin(p * 1.3) * rx * 0.6 }
      const def = { x: fx + Math.cos(p - 0.7) * rx, y: fy + Math.sin((p - 0.7) * 1.3) * rx * 0.6 }
      ctx.globalAlpha = fade * 0.9
      ctx.fillStyle = "#ff5a5a"
      ctx.fillRect(Math.round(raider.x), Math.round(raider.y), 1, 1)
      ctx.fillStyle = "#7ef6ff"
      ctx.fillRect(Math.round(def.x), Math.round(def.y), 1, 1)
      // Tiny trails behind them.
      ctx.globalAlpha = fade * 0.35
      const back = { x: fx + Math.cos(p - 0.12) * rx, y: fy + Math.sin((p - 0.12) * 1.3) * rx * 0.6 }
      ctx.fillStyle = "#ff5a5a"
      ctx.fillRect(Math.round(back.x), Math.round(back.y), 1, 1)
      // The defender fires: a short flash of laser toward the raider.
      if (Math.floor(t * 4 + i * 1.3) % 5 === 0) {
        ctx.globalAlpha = fade * 0.75
        ctx.strokeStyle = "#bff8ff"
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(def.x, def.y)
        ctx.lineTo(def.x + (raider.x - def.x) * 0.7, def.y + (raider.y - def.y) * 0.7)
        ctx.stroke()
      }
    }
    // Earth's guns: now and then a beam shoots up from its rim into space.
    const beamEvery = 3.2
    const beam = t % beamEvery
    if (beam < 0.35) {
      const n = Math.floor(t / beamEvery)
      const a = 2.7 + ((n * 0.61) % 1) * 1.5
      const x0 = ex + Math.cos(a) * er
      const y0 = ey + Math.sin(a) * er
      const len = 40 * Math.max(0.5, scale)
      ctx.globalAlpha = fade * (1 - beam / 0.35) * 0.8
      ctx.strokeStyle = "#9ff4ff"
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.moveTo(x0, y0)
      ctx.lineTo(x0 + Math.cos(a) * len, y0 + Math.sin(a) * len)
      ctx.stroke()
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(Math.round(x0), Math.round(y0), 1, 1)
    }
    // A distant explosion every couple of seconds: a flash, then a ring.
    const boomEvery = 2.3
    const boom = t % boomEvery
    if (boom < 0.7) {
      const n = Math.floor(t / boomEvery)
      const a = 2.6 + ((n * 0.37) % 1) * 1.8
      const d = er + (8 + ((n * 13) % 24)) * Math.max(0.5, scale)
      const x = ex + Math.cos(a) * d
      const y = ey + Math.sin(a) * d
      if (x > 0 && x < W && y > 18 && y < H - 18) {
        const k = boom / 0.7
        if (k < 0.2) {
          ctx.globalAlpha = fade * (1 - k / 0.2)
          ctx.fillStyle = "#fff6d2"
          ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3)
        }
        ctx.globalAlpha = fade * (1 - k) * 0.8
        ctx.strokeStyle = k < 0.4 ? "#ffd040" : "#ff7a30"
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(x, y, 1 + k * 5 * Math.max(0.6, scale), 0, Math.PI * 2)
        ctx.stroke()
      }
    }
    ctx.restore()
    ctx.globalAlpha = 1
  },

  /* Stage 1: the mothership's wreckage drifting slowly through the background,
     charred and turning, fires still burning along its torn edges and
     sparks flying off. Dimmed, so it never looks like something to dodge. */
  drawWreckage(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.stage !== 1 || this.mode === "warp") return
    const set = paintPieces()
    if (!set) return
    const since = this.time - this.stageStartAt
    for (let n = 0; n < DRIFT.length; n++) {
      const d = DRIFT[n]
      const u = (since - d.at) / d.for
      if (u < 0 || u > 1) continue
      const piece = set[n]
      const x = d.from[0] + (d.to[0] - d.from[0]) * u
      const y = d.from[1] + (d.to[1] - d.from[1]) * u
      const a = d.turn + since * d.spin
      ctx.save()
      ctx.translate(Math.round(x), Math.round(y))
      ctx.rotate(a)
      ctx.scale(d.scale, d.scale)
      ctx.globalAlpha = 0.85
      ctx.imageSmoothingEnabled = false
      const w = piece.canvas.width
      const h = piece.canvas.height
      ctx.drawImage(piece.canvas, -w / 2, -h / 2)
      // Fires burning along its torn edges, flickering.
      ctx.globalAlpha = 1
      for (let b = 0; b < piece.burns.length; b++) {
        const [bx, by] = piece.burns[b]
        const flick = Math.sin(this.time * 9 + b * 1.7)
        if (flick < -0.2) continue
        ctx.fillStyle = flick > 0.6 ? "#fff0a0" : flick > 0.2 ? "#ffb020" : "#ff5a12"
        ctx.fillRect(bx - w / 2, by - h / 2, 1, 1)
        if (flick > 0.7) {
          ctx.fillStyle = "rgba(255, 120, 30, 0.5)"
          ctx.fillRect(bx - w / 2, by - h / 2 - 1, 1, 1)
        }
      }
      ctx.restore()
      // Sparks and smoke trailing off it now and then.
      if (!this.reduced && piece.burns.length && Math.random() < 0.12) {
        this.mote(x + (Math.random() - 0.5) * 16 * d.scale, y + (Math.random() - 0.5) * 10 * d.scale, Math.random() < 0.5 ? "#ffb020" : "#ff5a12")
      }
    }
    ctx.globalAlpha = 1
  },

  /* Where the VOIDWING's halves hit the Moon: a white-hot flash, rings of
     dust spreading over its face, and two craters glowing orange, cooling
     over several seconds. Kept to the Moon's disc. */
  drawCraters(this: Game, ctx: CanvasRenderingContext2D, mx: number, my: number, mr: number): void {
    const age = this.time - this.vwCraterAt
    if (this.stage !== 5 || age < 0 || age > 7) return
    ctx.save()
    ctx.beginPath()
    ctx.arc(mx, my, mr, 0, Math.PI * 2)
    ctx.clip()
    for (const side of [-1, 1]) {
      const cx = mx + side * mr * 0.32
      const cy = my + (side < 0 ? 0.18 : -0.22) * mr
      // Dust rings spreading over the surface.
      for (let i = 0; i < 2; i++) {
        const k = (age - i * 0.25) / 2.2
        if (k <= 0 || k >= 1) continue
        ctx.strokeStyle = `rgba(220, 220, 230, ${0.6 * (1 - k)})`
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.ellipse(cx, cy, 2 + k * mr * 0.5, 1 + k * mr * 0.35, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
      // The crater: dark, with a glowing heart cooling from white to red.
      const heat = clamp(1 - age / 6, 0, 1)
      ctx.fillStyle = "rgba(20, 20, 28, 0.7)"
      ctx.beginPath()
      ctx.ellipse(cx, cy, 3.5, 2.5, 0, 0, Math.PI * 2)
      ctx.fill()
      if (heat > 0) {
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, 7)
        g.addColorStop(0, `rgba(255, ${Math.round(140 + 110 * heat)}, ${Math.round(60 + 140 * heat * heat)}, ${heat})`)
        g.addColorStop(0.4, `rgba(255, 90, 20, ${0.6 * heat})`)
        g.addColorStop(1, "rgba(255, 60, 0, 0)")
        ctx.fillStyle = g
        ctx.fillRect(cx - 7, cy - 7, 14, 14)
      }
    }
    ctx.restore()
  },

  /* Stage 4: far away, the VOIDWING glides slowly across the face of the
     Moon, a black shape with red running lights, and is gone. It can't be
     fought; it comes for real in stage 5. */
  drawVoidwingPass(this: Game, ctx: CanvasRenderingContext2D, mx: number, my: number, mr: number): void {
    if (this.vwPassAt < 0 || this.mode === "warp" || this.reduced) return
    // Never alongside the real thing.
    if (this.stage === 5 && (this.bossEntered || this.vwArrive >= 0)) return
    const since = this.time - this.vwPassAt - SHADOW_AT
    if (since < 0 || since > SHADOW_FOR) return
    const pic = paintShadow(this)
    if (!pic) return
    if (!this.vwPassHeard) {
      this.vwPassHeard = true
      this.sfx.distantRoar()
    }
    const u = since / SHADOW_FOR
    const scale = 0.32
    const x = mx - mr * 2.4 + u * mr * 4.8
    const y = my - 4 + Math.sin(u * Math.PI) * -3
    const w = pic.width * scale
    const h = pic.height * scale
    ctx.save()
    ctx.imageSmoothingEnabled = true
    // Fading in and out at the ends of its pass.
    ctx.globalAlpha = clamp(Math.min(u, 1 - u) * 8, 0, 1) * 0.95
    ctx.drawImage(pic, x - w / 2, y - h / 2, w, h)
    // Its red running lights, blinking.
    if (Math.floor(this.time * 2) % 2 === 0) {
      ctx.fillStyle = "#ff2030"
      ctx.fillRect(Math.round(x - w * 0.42), Math.round(y), 1, 1)
      ctx.fillRect(Math.round(x + w * 0.42), Math.round(y), 1, 1)
    }
    ctx.fillStyle = "rgba(126, 246, 255, 0.8)"
    ctx.fillRect(Math.round(x), Math.round(y + h * 0.2), 1, 1)
    ctx.restore()
  },

  /* Far behind everything: stars twinkling, each at its own pace; a
     shooting star now and then; and from stage 3 a comet sailing slowly
     across, its tail streaming away from the sun (off to the left). */
  drawFarSky(this: Game, ctx: CanvasRenderingContext2D): void {
    const t = this.time
    for (let i = 0; i < 26; i++) {
      const x = rand(i, 1, 501) * W
      const y = 18 + rand(i, 2, 501) * (H - 36)
      const k = Math.sin(t * (0.8 + rand(i, 3, 501) * 2.2) + i * 2.3)
      twinkle(ctx, x, y, k > 0.3 ? (k - 0.3) * 1.4 : 0, i % 4 === 0 ? "#ffe8c0" : i % 3 === 0 ? "#c0dcff" : "#ffffff")
    }
    // A shooting star.
    {
      const n = Math.floor(t / HOME_EVENTS.shoot)
      const e = t - n * HOME_EVENTS.shoot
      if (e < 0.5) {
        const x0 = 20 + rand(n, 1, 502) * 120
        const y0 = 20 + rand(n, 2, 502) * 60
        const dir = rand(n, 3, 502) < 0.5 ? -1 : 1
        const k = e / 0.5
        const hx = x0 + dir * k * 50
        const hy = y0 + k * 22
        for (let j = 0; j < 12; j++) {
          ctx.globalAlpha = (1 - j / 12) * (1 - k) * 0.9
          ctx.fillStyle = j < 2 ? "#ffffff" : "#bcd8ff"
          ctx.fillRect(Math.round(hx - dir * j * 1.2), Math.round(hy - j * 0.53), 1, 1)
        }
        ctx.globalAlpha = 1
      }
    }
    // The comet.
    if (this.stage >= 3) {
      const n = Math.floor(t / HOME_EVENTS.comet)
      const e = t - n * HOME_EVENTS.comet
      if (e < HOME_EVENTS.cometFor) {
        if (heard.comet !== n) {
          heard.comet = n
          this.sfx.auroraChime()
        }
        const u = e / HOME_EVENTS.cometFor
        const fade = clamp(Math.min(u, 1 - u) * 6, 0, 1)
        const hx = W + 16 - u * (W + 40)
        const hy = 26 + rand(n, 1, 503) * 20 + u * 26
        // The tail: blue gas streaming straight back, dust curving gold.
        for (let j = 0; j < 44; j++) {
          const f = j / 44
          const spread = 1 + f * 5
          const gx = hx + j * 1.3
          const gy = hy - j * 0.45
          ctx.globalAlpha = (1 - f) * 0.5 * fade
          ctx.fillStyle = j % 3 === 0 ? "#e8f6ff" : "#7ec8ff"
          const w = Math.max(1, Math.round(spread * 0.6))
          ctx.fillRect(Math.round(gx), Math.round(gy - w / 2 + Math.sin(t * 3 + j * 0.5) * 0.5), 1, w)
          if (j % 2 === 0) {
            ctx.globalAlpha = (1 - f) * 0.35 * fade
            ctx.fillStyle = "#ffe0a0"
            ctx.fillRect(Math.round(gx - j * 0.2), Math.round(gy + f * f * 9), 1, 1)
          }
        }
        ctx.globalAlpha = 1
        glow(ctx, hx + 6, hy - 2, 10, "140, 210, 255", 0.25 * fade)
        glow(ctx, hx, hy, 5, "220, 240, 255", 0.7 * fade)
        ctx.globalAlpha = fade
        ctx.fillStyle = "#ffffff"
        ctx.fillRect(Math.round(hx), Math.round(hy), 2, 1)
        ctx.globalAlpha = 1
      }
    }
  },

  /* The Moon: meteorites striking it now and then, a white flash and a ring
     of dust spreading over its face; and on stage 5, close up, a little
     base on it, its dome catching the light and its beacons blinking. */
  drawMoonLife(this: Game, ctx: CanvasRenderingContext2D, mx: number, my: number, mr: number): void {
    const t = this.time
    if (mr >= 12) {
      const n = Math.floor(t / HOME_EVENTS.impact)
      const e = t - n * HOME_EVENTS.impact
      if (e < 1.6) {
        const a = rand(n, 1, 504) * Math.PI * 2
        const d = Math.sqrt(rand(n, 2, 504)) * mr * 0.75
        const x = mx + Math.cos(a) * d
        const y = my + Math.sin(a) * d
        const sc = mr / 36
        ctx.save()
        ctx.beginPath()
        ctx.arc(mx, my, mr, 0, Math.PI * 2)
        ctx.clip()
        if (e < 0.2) glow(ctx, x, y, 5 + 4 * sc, "255, 250, 230", 1 - e / 0.2)
        const k = e / 1.6
        ctx.strokeStyle = `rgba(230, 230, 236, ${0.7 * (1 - k)})`
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.ellipse(x, y, 1 + k * 9 * sc, 0.6 + k * 6 * sc, 0, 0, Math.PI * 2)
        ctx.stroke()
        for (let j = 0; j < 6; j++) {
          const da = (j / 6) * Math.PI * 2 + n
          const r = k * 12 * sc
          ctx.fillStyle = `rgba(220, 220, 228, ${0.8 * (1 - k)})`
          ctx.fillRect(Math.round(x + Math.cos(da) * r), Math.round(y + Math.sin(da) * r * 0.7 - Math.sin(k * Math.PI) * 3 * sc), 1, 1)
        }
        ctx.fillStyle = `rgba(30, 30, 40, ${0.5 * Math.min(1, e * 4) * (1 - k * 0.5)})`
        ctx.fillRect(Math.round(x) - 1, Math.round(y), 2, 1)
        ctx.restore()
      }
    }
    if (this.stage === 5 && mr > 30) {
      // The base: a dome and a mast, low on the Moon's face.
      const bx = Math.round(mx + mr * 0.12)
      const by = Math.round(my + mr * 0.58)
      ctx.fillStyle = "#4a4e5a"
      ctx.fillRect(bx - 3, by, 7, 1)
      ctx.fillStyle = "#b8c0d0"
      ctx.fillRect(bx - 2, by - 1, 4, 1)
      ctx.fillRect(bx - 1, by - 2, 2, 1)
      ctx.fillStyle = "#e8f0ff"
      ctx.fillRect(bx, by - 2, 1, 1)
      ctx.fillStyle = "#6a7080"
      ctx.fillRect(bx + 4, by - 4, 1, 4)
      const blink = Math.floor(t * 2) % 2 === 0
      ctx.fillStyle = blink ? "#ff4040" : "#601818"
      ctx.fillRect(bx + 4, by - 5, 1, 1)
      if (Math.floor(t * 3 + 1) % 3 === 0) {
        ctx.fillStyle = "#ffffff"
        ctx.fillRect(bx - 3, by, 1, 1)
      }
      // Its windows lit.
      ctx.fillStyle = "#ffd070"
      ctx.fillRect(bx - 1, by - 1, 1, 1)
      ctx.fillRect(bx + 1, by - 1, 1, 1)
      if (blink) glow(ctx, bx + 4, by - 5, 3, "255, 80, 80", 0.4)
    }
  },

  /* More life on Earth: lightning flickering in its storms, the sun glinting
     on its oceans, an aurora shimmering over its pole, rockets launching from
     it (stages 1 and 2) and bits of junk tumbling by in orbit. */
  drawEarthMore(this: Game, ctx: CanvasRenderingContext2D, ex: number, ey: number, er: number): void {
    const t = this.time
    const sc = er / EARTH[0][2]
    ctx.save()
    ctx.beginPath()
    ctx.arc(ex, ey, er, 0, Math.PI * 2)
    ctx.clip()
    // Lightning in the storms.
    for (let back = 0; back < 2; back++) {
      const n = Math.floor(t / 0.9) - back
      const e = t - n * 0.9
      if (e > 0.35) continue
      const a = -2.4 + rand(n, 1, 505) * 2.6
      const d = er * (0.3 + rand(n, 2, 505) * 0.6)
      const x = ex + Math.cos(a) * d
      const y = ey + Math.sin(a) * d
      if (x < 0 || x > W || y < 16 || y > H - 16) continue
      const k = e < 0.06 || (e > 0.14 && e < 0.2) ? 1 : 0.3
      glow(ctx, x, y, 3 + 3 * sc, "230, 240, 255", 0.8 * k)
    }
    // The sun glinting on the ocean.
    const gx = ex + Math.cos(-2.6) * er * 0.55
    const gy = ey + Math.sin(-2.6) * er * 0.55
    glow(ctx, gx, gy, 6 + 8 * sc, "255, 250, 230", 0.22 + 0.08 * Math.sin(t * 1.3))
    ctx.restore()
    // The aurora over the pole: curtains of green light rippling off the rim.
    for (let a = -2.25; a < -1.45; a += 0.018) {
      const x0 = ex + Math.cos(a) * (er + 1)
      const y0 = ey + Math.sin(a) * (er + 1)
      if (x0 < 0 || x0 > W || y0 < 16 || y0 > H - 16) continue
      const wave = 0.5 + 0.5 * Math.sin(a * 40 + t * 2.2) * Math.sin(a * 13 - t * 0.9)
      const len = (5 + wave * 10) * Math.max(0.7, sc)
      for (let k = 0; k < len; k++) {
        ctx.globalAlpha = (1 - k / len) * (0.3 + wave * 0.45)
        ctx.fillStyle = k < len * 0.4 ? "#7affb8" : "#6ad0ff"
        ctx.fillRect(Math.round(x0 + Math.cos(a) * k), Math.round(y0 + Math.sin(a) * k), 1, 1)
      }
    }
    ctx.globalAlpha = 1
    // A rocket launching from Earth's edge, climbing and arcing over.
    if (this.stage <= 2) {
      const n = Math.floor(t / HOME_EVENTS.rocket)
      const e = t - n * HOME_EVENTS.rocket
      const DUR = 6
      if (e < DUR) {
        if (heard.rocket !== n) {
          heard.rocket = n
          this.sfx.rocketLaunch()
        }
        const a = 2.85 + rand(n, 1, 506) * 0.6
        const bx = ex + Math.cos(a) * er
        const by = ey + Math.sin(a) * er
        const nx = Math.cos(a)
        const ny = Math.sin(a)
        // Up and away, bending over as it gathers speed.
        const at = (s: number) => {
          const d = 70 * s * s * Math.max(0.6, sc)
          const bend = 30 * s * s * s * Math.max(0.6, sc)
          return { x: bx + nx * d - ny * bend, y: by + ny * d + nx * bend }
        }
        const u = e / DUR
        if (e < 0.8) glow(ctx, bx, by, 8, "255, 200, 120", 0.6 * (1 - e / 0.8))
        // Its trail of exhaust, puffing out and fading.
        for (let j = 1; j < 14; j++) {
          const s = u - j * 0.018
          if (s <= 0) break
          const p = at(s)
          const age = j / 14
          glow(ctx, p.x, p.y, 1.5 + age * 3, "200, 205, 220", (1 - age) * 0.45 * (1 - u * 0.5))
        }
        const h = at(u)
        if (h.x > -4 && h.x < W + 4 && h.y > 16 && h.y < H - 16) {
          glow(ctx, h.x, h.y, 4, "255, 190, 90", 0.6)
          ctx.fillStyle = Math.floor(t * 20) % 2 ? "#ffffff" : "#ffe080"
          ctx.fillRect(Math.round(h.x), Math.round(h.y), 1, 1)
        }
      }
    }
    // Junk tumbling by in orbit, glinting as it turns (near Earth only).
    if (this.journey < 2.5) {
      const fade = clamp(1 - this.journey / 2.5, 0, 1)
      for (let i = 0; i < 4; i++) {
        const span = W + 30
        const x = ((t * (3 + i * 1.3) + i * 53) % span) - 15
        const y = 30 + ((i * 41) % 110) + Math.sin(t * 0.2 + i) * 4
        const spin = Math.floor(t * (2 + i) + i) % 4
        ctx.globalAlpha = 0.75 * fade
        ctx.fillStyle = "#7a8090"
        if (spin % 2 === 0) ctx.fillRect(Math.round(x) - 1, Math.round(y), 3, 1)
        else ctx.fillRect(Math.round(x), Math.round(y) - 1, 1, 3)
        ctx.globalAlpha = 1
        if (spin === 0 && Math.floor(t * (2 + i) + i) % 8 === 0) twinkle(ctx, x, y, fade, "#ffffff")
      }
    }
  },
}

export type World1Methods = typeof world1Methods
