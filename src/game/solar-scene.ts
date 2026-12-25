// The Solar Furnace scene (stages 31–35): flying low over the sun's surface.
// A dark, smoke-choked sky lit red from below, a blazing horizon, a boiling
// sea of plasma rushing toward you with dark sunspots drifting through it,
// arches of fire rising off the horizon, and now and then a colossal
// prominence that climbs high into the sky. Drawn in code, so it moves and
// can grow angrier (the Phoenix's fight).

const W = 160
const H = 192
// The horizon: its height at the middle, and how much lower it sits at the
// sides (the sun's surface curves away).
export const SOLAR_HORIZON = 122
const CURVE = 12
// The plasma texture: one square tile of boiling cells that repeats.
const TILE = 128
const STRIP = TILE * 6
// The smoke band: wider than the screen so it can drift sideways and wrap.
const SMOKE_W = W * 2
const SMOKE_H = 64
const SMOKE_Y = 34

let sky: HTMLCanvasElement | null = null
let strip: HTMLCanvasElement | null = null
let veins: HTMLCanvasElement | null = null
let shade: HTMLCanvasElement | null = null
let smoke: HTMLCanvasElement | null = null

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v))
}

export function horizonAt(x: number): number {
  const k = (x - W / 2) / (W / 2)
  return SOLAR_HORIZON + k * k * CURVE
}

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

// The sky, painted once: near black at the top, through blood red, to a
// thin band of blazing orange right at the horizon.
function paintSky(): HTMLCanvasElement | null {
  if (sky) return sky
  const c = canvas(W, H)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const grad = g.createLinearGradient(0, 16, 0, SOLAR_HORIZON + CURVE)
  grad.addColorStop(0, "#030001")
  grad.addColorStop(0.45, "#120103")
  grad.addColorStop(0.7, "#2e0404")
  grad.addColorStop(0.86, "#6a0c06")
  grad.addColorStop(0.95, "#c8340a")
  grad.addColorStop(1, "#ff9a30")
  g.fillStyle = grad
  g.fillRect(0, 0, W, H)
  // The corona: a glow hugging the curve of the sun, not much higher.
  const corona = g.createRadialGradient(W / 2, SOLAR_HORIZON + 200, 196, W / 2, SOLAR_HORIZON + 200, 236)
  corona.addColorStop(0, "rgba(255, 140, 40, 0.5)")
  corona.addColorStop(0.35, "rgba(220, 50, 10, 0.22)")
  corona.addColorStop(1, "rgba(160, 20, 0, 0)")
  g.fillStyle = corona
  g.fillRect(0, 0, W, H)
  const rnd = seeded(31)
  for (let i = 0; i < 26; i++) {
    const x = Math.floor(rnd() * W)
    const y = 18 + Math.floor(rnd() * 40)
    g.fillStyle = i % 5 === 0 ? "rgba(255, 210, 190, 0.6)" : "rgba(255, 120, 100, 0.3)"
    g.fillRect(x, y, 1, 1)
  }
  sky = c
  return c
}

/* A band of heavy smoke drifting across the sky: dark billows lit red from
   the fire below. Painted once, twice the screen's width so it wraps. */
function paintSmoke(): HTMLCanvasElement | null {
  if (smoke) return smoke
  const c = canvas(SMOKE_W, SMOKE_H)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const rnd = seeded(97)
  const blobs: [number, number, number][] = []
  // Billows gather in clumps, so the smoke forms clouds with gaps between.
  for (let c = 0; c < 9; c++) {
    const cx = (c / 9) * SMOKE_W + rnd() * 20
    const cy = 22 + rnd() * (SMOKE_H - 40)
    const wide = 16 + rnd() * 22
    for (let i = 0; i < 14; i++) {
      const x = cx + (rnd() - 0.5) * wide * 2
      const y = cy + (rnd() - 0.5) * 12 + Math.abs(x - cx) * 0.12
      const r = 3 + rnd() * 7 * (1 - Math.abs(x - cx) / (wide * 1.4))
      blobs.push([x, y, Math.max(2.5, r)])
    }
  }
  const disc = (x: number, y: number, r: number) => {
    // Drawn at x and at x ± the width, so the band wraps without a seam.
    for (const ox of [-SMOKE_W, 0, SMOKE_W]) {
      g.beginPath()
      g.arc(Math.round(x + ox), Math.round(y), r, 0, Math.PI * 2)
      g.fill()
    }
  }
  // The red-lit undersides first, then the dark smoke over them, a little
  // higher, so only a rim of red shows underneath each billow.
  g.fillStyle = "#7a1206"
  for (const [x, y, r] of blobs) disc(x, y + 1.5, r)
  g.fillStyle = "#3a0604"
  for (const [x, y, r] of blobs) disc(x, y + 0.75, r)
  g.fillStyle = "#160304"
  for (const [x, y, r] of blobs) disc(x, y - 0.5, r - 0.5)
  // A few darker cores.
  g.fillStyle = "#0c0102"
  for (const [x, y, r] of blobs) if (r > 6) disc(x, y - 1.5, r * 0.6)
  smoke = c
  return c
}

/* Tileable noise for the plasma: smooth random values on a grid that wraps
   every `period` cells, blended between, summed over a few sizes. */
function noiseField(size: number, seed: number) {
  const rnd = seeded(seed)
  const lattices: { period: number; vals: Float32Array }[] = []
  for (const period of [4, 8, 16, 32]) {
    const vals = new Float32Array(period * period)
    for (let n = 0; n < vals.length; n++) vals[n] = rnd()
    lattices.push({ period, vals })
  }
  const smooth = (t: number) => t * t * (3 - 2 * t)
  // Fractal noise at (x, y) in pixels, wrapping every `size` pixels. 0 to 1.
  return (x: number, y: number): number => {
    let sum = 0
    let weight = 0
    let amp = 1
    for (const { period, vals } of lattices) {
      const fx = (((x / size) * period) % period + period) % period
      const fy = (((y / size) * period) % period + period) % period
      const x0 = Math.floor(fx)
      const y0 = Math.floor(fy)
      const x1 = (x0 + 1) % period
      const y1 = (y0 + 1) % period
      const tx = smooth(fx - x0)
      const ty = smooth(fy - y0)
      const a = vals[y0 * period + x0] + (vals[y0 * period + x1] - vals[y0 * period + x0]) * tx
      const b = vals[y1 * period + x0] + (vals[y1 * period + x1] - vals[y1 * period + x0]) * tx
      sum += (a + (b - a) * ty) * amp
      weight += amp
      amp *= 0.55
    }
    return sum / weight
  }
}

// From cool to white-hot, for the plasma's glow.
const HEAT: [number, number, number, number][] = [
  [0, 52, 4, 2],
  [0.3, 128, 18, 4],
  [0.45, 198, 52, 10],
  [0.58, 240, 104, 20],
  [0.7, 255, 156, 40],
  [0.82, 255, 206, 90],
  [0.93, 255, 244, 190],
]

function heatColor(v: number): [number, number, number] {
  for (let n = 1; n < HEAT.length; n++) {
    if (v <= HEAT[n][0]) {
      const [a0, r0, g0, b0] = HEAT[n - 1]
      const [a1, r1, g1, b1] = HEAT[n]
      const k = Math.max(0, (v - a0) / (a1 - a0))
      return [r0 + (r1 - r0) * k, g0 + (g1 - g0) * k, b0 + (b1 - b0) * k]
    }
  }
  const last = HEAT[HEAT.length - 1]
  return [last[1], last[2], last[3]]
}

/* The plasma's base: big swirling currents of fire, the noise bent by
   itself so it flows instead of forming cells. Wraps on all sides. */
function paintBase(): HTMLCanvasElement | null {
  const c = canvas(TILE, TILE)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const n1 = noiseField(TILE, 7)
  const n2 = noiseField(TILE, 41)
  const n3 = noiseField(TILE, 83)
  const img = g.createImageData(TILE, TILE)
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const wx = x + (n2(x, y) - 0.5) * 70
      const wy = y + (n3(x, y) - 0.5) * 70
      let v = n1(wx, wy)
      // Stretch the contrast: deep red troughs, blazing crests.
      v = Math.min(1, Math.max(0, (v - 0.5) * 2.4 + 0.55))
      const [r, gg, b] = heatColor(v)
      const i = (y * TILE + x) * 4
      img.data[i] = r
      img.data[i + 1] = gg
      img.data[i + 2] = b
      img.data[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  return c
}

/* Thin bright veins of fire, on a clear background. Laid over the base and
   moving at a different speed, so the two never line up the same way twice. */
function paintVeins(): HTMLCanvasElement | null {
  const c = canvas(TILE, TILE)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const n1 = noiseField(TILE, 13)
  const n2 = noiseField(TILE, 59)
  const img = g.createImageData(TILE, TILE)
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const wx = x + (n2(x, y) - 0.5) * 50
      // Where the noise crosses its middle: a thin, winding ridge.
      const ridge = 1 - Math.abs(n1(wx, y) - 0.5) * 2
      const a = Math.pow(Math.max(0, ridge), 10)
      const i = (y * TILE + x) * 4
      img.data[i] = 255
      img.data[i + 1] = 196 + 50 * a
      img.data[i + 2] = 60 + 110 * a
      img.data[i + 3] = Math.round(Math.min(1, a * 1.3) * 230)
    }
  }
  g.putImageData(img, 0, 0)
  return c
}

// A tile repeated in a long strip (each row of the surface draws a slice of it).
function stripOf(tile: HTMLCanvasElement | null): HTMLCanvasElement | null {
  const c = canvas(STRIP, TILE)
  const g = c?.getContext("2d")
  if (!c || !g || !tile) return null
  for (let x = 0; x < STRIP; x += TILE) g.drawImage(tile, x, 0)
  return c
}

function paintStrip(): HTMLCanvasElement | null {
  if (!strip) strip = stripOf(paintBase())
  return strip
}

function paintVeinStrip(): HTMLCanvasElement | null {
  if (!veins) veins = stripOf(paintVeins())
  return veins
}

// Haze over the surface: blinding along the horizon, falling into deep red
// shadow close to you (so shots and ships stand out down there).
function paintShade(): HTMLCanvasElement | null {
  if (shade) return shade
  const c = canvas(W, H)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const grad = g.createLinearGradient(0, SOLAR_HORIZON - 4, 0, H)
  grad.addColorStop(0, "rgba(255, 230, 160, 0.55)")
  grad.addColorStop(0.12, "rgba(255, 140, 50, 0.12)")
  grad.addColorStop(0.4, "rgba(60, 0, 0, 0.3)")
  grad.addColorStop(1, "rgba(24, 0, 0, 0.62)")
  g.fillStyle = grad
  // Only over the surface: above its start the gradient would wash the sky.
  g.fillRect(0, SOLAR_HORIZON - 4, W, H - (SOLAR_HORIZON - 4))
  shade = c
  return c
}

/* The whole scene at a moment in time. `fury` (0 calm, up to 2) makes the
   arches taller and more of them and the sky redder; `calm` (0 to 1, after
   the phoenix dies) stills the fire and dims the surface. `time` is the
   scene's own clock, which the game runs faster when the sun is angry (so
   changing the anger never makes anything jump). */
export function paintSolarScene(ctx: CanvasRenderingContext2D, time: number, fury = 0, calm = 0, storm = -1, speed = true, alive = false): void {
  const skyC = paintSky()
  const stripC = paintStrip()
  const veinC = paintVeinStrip()
  const shadeC = paintShade()
  const smokeC = paintSmoke()
  ctx.imageSmoothingEnabled = false
  if (skyC) ctx.drawImage(skyC, 0, 0)
  // A solar storm (storm 0 to 1 while it passes): a wave of light rolling
  // across the sky behind the smoke, and every light in the sky flaring.
  const surge = storm >= 0 && storm <= 1 ? Math.sin(storm * Math.PI) : 0
  paintLoops(ctx, time, fury, calm, surge)
  paintGiant(ctx, time, fury, calm)
  // Light rays from the horizon, drawn before the smoke so they shine
  // through the gaps between the clouds.
  paintRays(ctx, time, fury, calm, surge)
  if (alive) paintSunSky(ctx, time)
  if (surge > 0) paintStormWave(ctx, storm, surge)
  // The smoke drifts slowly left, the far band slower than the near one.
  if (smokeC) {
    const drift = (time * 3) % SMOKE_W
    ctx.globalAlpha = 0.9
    ctx.drawImage(smokeC, -drift, SMOKE_Y)
    ctx.drawImage(smokeC, SMOKE_W - drift, SMOKE_Y)
    ctx.globalAlpha = 1
  }
  paintArches(ctx, time, fury, calm, true)
  // The surface, row by row, in perspective: far rows near the horizon are
  // squeezed small, near rows big, and it all rushes toward you. Each row
  // wavers sideways a little, so the whole sea seems to boil.
  if (stripC) {
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(0, H)
    for (let x = 0; x <= W; x += 8) ctx.lineTo(x, horizonAt(x))
    ctx.lineTo(W, H)
    ctx.closePath()
    ctx.clip()
    const top = SOLAR_HORIZON - 1
    for (let y = top; y < H; y++) {
      const v = (y - (SOLAR_HORIZON - 6)) / (H - (SOLAR_HORIZON - 6))
      const scale = 0.25 + 2.2 * v * v
      const depth = 26 / (v + 0.06)
      const speed = 12
      const row = Math.floor((((depth + time * speed) % TILE) + TILE) % TILE)
      const span = Math.min(STRIP - 40, W / scale)
      const boil = Math.sin(depth * 0.5 + time * 3) * 2
      const sx = (STRIP - span) / 2 + boil
      ctx.drawImage(stripC, sx, row, span, 1, 0, y, W, 1)
      // The veins race ahead faster and slide sideways, so the pattern keeps
      // changing; they fade out toward the horizon.
      if (veinC) {
        const vrow = Math.floor((((depth * 1.3 + time * speed * 1.7 + 40) % TILE) + TILE) % TILE)
        const slide = (Math.sin(time * 0.3) * 14 + 14)
        ctx.globalAlpha = Math.min(1, 0.25 + v * 1.1)
        ctx.drawImage(veinC, (STRIP - span) / 2 - boil + slide, vrow, span, 1, 0, y, W, 1)
        ctx.globalAlpha = 1
      }
    }
    paintSunspots(ctx, time, fury)
    if (alive) paintSunSurface(ctx, time)
    // The haze stays inside the surface's curve.
    if (shadeC) ctx.drawImage(shadeC, 0, 0)
    // Gone quiet: the surface dims to a dull glow.
    if (calm > 0) {
      ctx.fillStyle = `rgba(30, 0, 0, ${0.4 * calm})`
      ctx.fillRect(0, SOLAR_HORIZON - 4, W, H)
    }
    ctx.restore()
  }
  // The blazing rim of the horizon.
  for (let x = 0; x < W; x++) {
    const y = Math.round(horizonAt(x))
    const flicker = Math.sin(x * 0.7 + time * 5) > 0.5
    ctx.fillStyle = flicker ? "#ffffff" : "#fff0a0"
    ctx.fillRect(x, y - 1, 1, 1)
    ctx.fillStyle = "rgba(255, 190, 80, 0.6)"
    ctx.fillRect(x, y - 2, 1, 1)
    ctx.fillStyle = "rgba(255, 120, 30, 0.35)"
    ctx.fillRect(x, y - 3, 1, 1)
  }
  if (calm < 1) paintSpicules(ctx, time, fury * (1 - calm))
  paintArches(ctx, time, fury, calm, false)
  if (alive) paintFireBirds(ctx, time)
  if (speed) paintRush(ctx, time, calm)
  // The storm's peak: a warm flash over everything.
  if (surge > 0.5) {
    ctx.fillStyle = `rgba(255, 200, 120, ${(surge - 0.5) * 0.16})`
    ctx.fillRect(0, 0, W, H)
  }
  // When the sun is angry, the sky above fills with a red glare.
  if (fury > 0) {
    const glare = ctx.createLinearGradient(0, 16, 0, SOLAR_HORIZON)
    glare.addColorStop(0, "rgba(120, 0, 0, 0)")
    glare.addColorStop(1, `rgba(255, 40, 0, ${0.08 * fury + 0.04 * Math.sin(time * 4)})`)
    ctx.fillStyle = glare
    ctx.fillRect(0, 16, W, SOLAR_HORIZON - 16)
  }
}

/* Shafts of light rising from the blazing horizon and fanning out across the
   sky, each slowly brightening and fading and swaying a little. */
function paintRays(ctx: CanvasRenderingContext2D, time: number, fury: number, calm: number, surge = 0): void {
  const oy = SOLAR_HORIZON + 4
  ctx.save()
  ctx.globalCompositeOperation = "lighter"
  const grad = ctx.createLinearGradient(0, oy, 0, 12)
  grad.addColorStop(0, "rgba(255, 190, 100, 0.3)")
  grad.addColorStop(0.35, "rgba(255, 140, 50, 0.14)")
  grad.addColorStop(1, "rgba(255, 90, 20, 0)")
  ctx.fillStyle = grad
  const rays = 7
  for (let i = 0; i < rays; i++) {
    const ox = 14 + (i * (W - 28)) / (rays - 1) + Math.sin(time * 0.2 + i * 1.3) * 6
    // They fan out from the middle of the horizon.
    const lean = ((ox - W / 2) / (W / 2)) * 0.45 + Math.sin(time * 0.13 + i * 1.7) * 0.07
    const a = -Math.PI / 2 + lean
    const w = 0.045 + 0.03 * (0.5 + 0.5 * Math.sin(i * 2.3))
    const glow = 0.5 + 0.5 * Math.sin(time * 0.37 + i * 2.1)
    ctx.globalAlpha = Math.min(1, glow * (0.7 + fury * 0.2) + surge * 1.2) * (1 - calm * 0.6)
    const reach = 190
    ctx.beginPath()
    ctx.moveTo(ox - 2, oy)
    ctx.lineTo(ox + Math.cos(a - w) * reach, oy + Math.sin(a - w) * reach)
    ctx.lineTo(ox + Math.cos(a + w) * reach, oy + Math.sin(a + w) * reach)
    ctx.lineTo(ox + 2, oy)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}

/* The sun's magnetic loops: vast, faint arcs of glowing gas stretched high
   across the sky between points on the horizon, each made of a few thin
   strands, slowly pulsing, with brighter knots of plasma flowing along them.
   Behind everything else in the sky. */
// Each loop's strands, drawn into its own cached picture a few times a second
// (they move slowly), then laid over the sky every frame.
const loopCache: { canvas: HTMLCanvasElement | null; at: number }[] = [
  { canvas: null, at: -1 },
  { canvas: null, at: -1 },
  { canvas: null, at: -1 },
]
const LOOPS: [number, number, number, number][] = [
  // middle, half width, height, phase
  [44, 46, 92, 0],
  [118, 58, 78, 2.1],
  [84, 74, 104, 4.2],
]

function loopPicture(index: number, time: number): HTMLCanvasElement | null {
  const slot = loopCache[index]
  const stamp = Math.floor(time * 6)
  if (slot.canvas && slot.at === stamp) return slot.canvas
  const c = slot.canvas ?? canvas(W, H)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  slot.canvas = c
  slot.at = stamp
  g.clearRect(0, 0, W, H)
  const [mx, half, tall, ph] = LOOPS[index]
  const t = stamp / 6
  const cx = mx + Math.sin(t * 0.05 + ph) * 8
  g.lineWidth = 1
  for (let s = 0; s < 3; s++) {
    const k = 0.86 + s * 0.08
    const rx = half * k
    const ry = tall * k * (1 + Math.sin(t * 0.3 + ph + s) * 0.03)
    // Drawn in pieces, fading out toward the feet, so each loop seems to rise
    // out of the glow at the horizon.
    const pieces = 8
    for (let p = 0; p < pieces; p++) {
      const mid = Math.sin(((p + 0.5) / pieces) * Math.PI)
      g.strokeStyle = `rgba(255, ${175 + s * 18}, ${120 + s * 24}, ${(s === 1 ? 1 : 0.7) * mid * mid})`
      g.beginPath()
      for (let n = 0; n <= 5; n++) {
        const a = ((p + n / 5) / pieces) * Math.PI
        const x = cx - Math.cos(a) * rx
        const y = SOLAR_HORIZON + 2 - Math.sin(a) * ry + Math.sin(a * 3 + t * 0.8 + s) * 1.2
        if (n === 0) g.moveTo(x, y)
        else g.lineTo(x, y)
      }
      g.stroke()
    }
  }
  return c
}

/* The sun's magnetic loops: vast, faint arcs of glowing gas stretched high
   across the sky between points on the horizon, each made of a few thin
   strands, slowly pulsing, with brighter knots of plasma flowing along them.
   Behind everything else in the sky. */
function paintLoops(ctx: CanvasRenderingContext2D, time: number, fury: number, calm: number, surge: number): void {
  ctx.save()
  ctx.globalCompositeOperation = "lighter"
  for (let i = 0; i < LOOPS.length; i++) {
    const [mx, half, tall, ph] = LOOPS[i]
    const pulse = 0.6 + 0.4 * Math.sin(time * 0.45 + ph)
    const bright = (0.06 + 0.05 * pulse + fury * 0.02 + surge * 0.2) * (1 - calm * 0.7)
    const pic = loopPicture(i, time)
    if (pic) {
      ctx.globalAlpha = Math.min(1, bright * 1.4)
      ctx.drawImage(pic, 0, 0)
    }
    // Knots of plasma sliding along the strands.
    ctx.globalAlpha = 1
    ctx.fillStyle = `rgba(255, 230, 170, ${Math.min(1, bright * 3.5)})`
    const cx = mx + Math.sin(time * 0.05 + ph) * 8
    for (let s = 0; s < 3; s++) {
      const k = 0.86 + s * 0.08
      const a = ((time * 0.07 + s * 0.29 + ph) % 1) * Math.PI
      ctx.fillRect(Math.round(cx - Math.cos(a) * half * k), Math.round(SOLAR_HORIZON + 2 - Math.sin(a) * tall * k), 1, 1)
    }
  }
  ctx.restore()
}

/* The solar storm's wave: a broad band of light sweeping across the sky from
   one side to the other, brightest low down, so the smoke stands out black
   against it, lit from behind. */
function paintStormWave(ctx: CanvasRenderingContext2D, storm: number, surge: number): void {
  const x = -70 + storm * (W + 140)
  ctx.save()
  ctx.globalCompositeOperation = "lighter"
  const band = ctx.createLinearGradient(x - 60, 0, x + 60, 0)
  band.addColorStop(0, "rgba(255, 140, 50, 0)")
  band.addColorStop(0.5, `rgba(255, 210, 140, ${0.55 * surge})`)
  band.addColorStop(1, "rgba(255, 140, 50, 0)")
  ctx.fillStyle = band
  ctx.fillRect(x - 60, 16, 120, SOLAR_HORIZON - 14)
  // And a general glow over the whole sky.
  const sky = ctx.createLinearGradient(0, 16, 0, SOLAR_HORIZON)
  sky.addColorStop(0, `rgba(255, 120, 40, ${0.03 * surge})`)
  sky.addColorStop(1, `rgba(255, 170, 80, ${0.14 * surge})`)
  ctx.fillStyle = sky
  ctx.fillRect(0, 16, W, SOLAR_HORIZON - 16)
  ctx.restore()
}

// A soft round glow (painted once), for the rushing embers.
let ember: HTMLCanvasElement | null = null
function emberGlow(): HTMLCanvasElement | null {
  if (ember) return ember
  const c = canvas(16, 16)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const grad = g.createRadialGradient(8, 8, 0, 8, 8, 8)
  grad.addColorStop(0, "rgba(255, 150, 50, 0.6)")
  grad.addColorStop(0.5, "rgba(255, 100, 20, 0.25)")
  grad.addColorStop(1, "rgba(255, 60, 0, 0)")
  g.fillStyle = grad
  g.fillRect(0, 0, 16, 16)
  ember = c
  return c
}

/* The rush of speed: burning embers and wisps of flame flung past close to
   you, out at the far edges of the view, sweeping outward and down as you
   fly over them, with long trails. Kept to the edges and soft, so nothing
   there looks like a danger. */
function paintRush(ctx: CanvasRenderingContext2D, time: number, calm: number): void {
  const count = 8
  for (let i = 0; i < count; i++) {
    const period = 0.9 + (i % 3) * 0.25
    const u = ((time + i * 0.37) % period) / period
    const cycle = Math.floor((time + i * 0.37) / period)
    const side = i % 2 === 0 ? -1 : 1
    // Each starts a little in from the edge, low down, and flies out of view.
    const start = 50 + ((cycle * 13 + i * 7) % 14)
    const fly = u * u
    const x = W / 2 + side * (start + fly * 60)
    const y = 140 + ((i * 11 + cycle * 5) % 16) + fly * 60
    const size = 1.5 + fly * 4
    const px = W / 2 + side * (start + Math.max(0, u - 0.15) ** 2 * 60)
    const py = 140 + ((i * 11 + cycle * 5) % 16) + Math.max(0, u - 0.15) ** 2 * 60
    const a = (1 - calm) * Math.sin(u * Math.PI) * 0.9
    if (a <= 0.02) continue
    // A soft glow, a white-hot streak (in pixel steps), then the ember itself.
    const glow = size * 2.2
    const soft = emberGlow()
    if (soft) {
      ctx.globalAlpha = a * 0.6
      ctx.drawImage(soft, x - glow, y - glow, glow * 2, glow * 2)
      ctx.globalAlpha = 1
    }
    ctx.fillStyle = `rgba(255, 230, 160, ${a * 0.7})`
    const steps = 6
    const thick = Math.max(1, Math.round(size * 0.6))
    for (let n = 0; n < steps; n++) {
      const k = n / steps
      ctx.fillRect(Math.round(px + (x - px) * k), Math.round(py + (y - py) * k), thick, thick)
    }
    ctx.fillStyle = `rgba(255, 250, 225, ${a})`
    ctx.fillRect(Math.round(x - size / 2), Math.round(y - size / 2), Math.ceil(size), Math.ceil(size))
  }
  // Tongues of flame licking up at the bottom corners, as if the surface
  // were just below, tallest right in the corner.
  for (const side of [-1, 1]) {
    for (let i = 0; i < 6; i++) {
      const x = side < 0 ? 1 + i * 3 : W - 4 - i * 3
      const tall = Math.round(Math.max(0, (14 - i * 2.2) * (0.55 + 0.45 * Math.sin(time * 8 + i * 1.9 + side))) * (1 - calm))
      for (let n = 0; n < tall; n++) {
        const tip = n >= tall - 2
        ctx.fillStyle = tip ? "rgba(255, 245, 200, 0.85)" : n > tall / 2 ? "rgba(255, 170, 50, 0.75)" : "rgba(230, 70, 15, 0.75)"
        ctx.fillRect(x, H - 17 - n, tip ? 2 : 3, 1)
      }
    }
  }
}

/* Dark sunspots: cool black-red blotches in the plasma, drifting toward you
   with the surface, growing as they come near. */
function paintSunspots(ctx: CanvasRenderingContext2D, time: number, _fury: number): void {
  const count = 3
  for (let i = 0; i < count; i++) {
    const period = 9 + i * 2.3
    const age = ((time + i * 3.7) % period) / period
    const cycle = Math.floor((time + i * 3.7) / period)
    // From the horizon toward the bottom, faster as it gets near.
    const v = age * age
    const y = SOLAR_HORIZON + 2 + v * (H - SOLAR_HORIZON + 20)
    const lane = (((i * 0.37 + cycle * 0.61) % 1) - 0.5) * 1.6
    const scale = 0.25 + 2.2 * v
    const x = W / 2 + lane * 60 * scale
    const rx = 5 * scale
    const ry = Math.max(1, 1.6 * scale)
    ctx.fillStyle = "rgba(150, 30, 4, 0.7)"
    ctx.beginPath()
    ctx.ellipse(x, y, rx * 1.6, ry * 1.6, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "rgba(20, 0, 0, 0.85)"
    ctx.beginPath()
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2)
    ctx.fill()
  }
}

// Little jets of plasma flicking up off the surface.
function paintSpicules(ctx: CanvasRenderingContext2D, time: number, fury: number): void {
  const count = 16 + Math.round(fury * 8)
  for (let i = 0; i < count; i++) {
    const period = 1.3 + (i % 4) * 0.35
    const age = (time + i * 0.47) % period
    if (age > 0.6) continue
    const cycle = Math.floor((time + i * 0.47) / period)
    const x = (i * 37 + cycle * 61) % W
    const base = horizonAt(x) + 2 + ((i * 13 + cycle * 7) % 40)
    const v = (base - SOLAR_HORIZON) / (H - SOLAR_HORIZON)
    const tall = Math.round((2 + (i % 3) * 2) * (0.5 + v) * Math.sin((age / 0.6) * Math.PI))
    for (let n = 0; n < tall; n++) {
      ctx.fillStyle = n === tall - 1 ? "#fff0b0" : "#ffb030"
      ctx.fillRect(x, Math.round(base - n), 1, 1)
    }
  }
}

/* Arches of fire rising from the horizon: each grows, flows with bright
   knots of plasma running along it, then sinks away, one after another.
   Drawn in two parts so the far side passes behind the surface. */
function paintArches(ctx: CanvasRenderingContext2D, time: number, fury: number, calm: number, back: boolean): void {
  // Five arches take turns; the last two only show when the sun is angry.
  const arches = 5
  const life = 7
  for (let i = 0; i < arches; i++) {
    const age = (time + i * (life / arches) + 1.3) % life
    const cycle = Math.floor((time + i * (life / arches) + 1.3) / life)
    const shown = (i < 3 ? 1 : clamp01(fury - (i - 3))) * (1 - calm)
    if (shown <= 0) continue
    const rise = Math.sin(Math.min(1, age / life) * Math.PI) * shown
    if (rise <= 0.02) continue
    const foot = 14 + ((i * 47 + cycle * 53) % (W - 28))
    const span = 18 + ((i * 11 + cycle * 7) % 16)
    const tall = (26 + ((i * 17 + cycle * 13) % 22)) * (1 + fury * 0.35) * rise
    const x0 = foot - span / 2
    const steps = 48
    for (let n = 0; n <= steps; n++) {
      const u = n / steps
      if (back !== u < 0.5) continue
      const a = u * Math.PI
      const x = x0 + span * u
      const y = horizonAt(x) - Math.sin(a) * tall
      const knot = Math.abs(((((u - time * 0.35 - i * 0.2) % 0.25) + 0.25) % 0.25) - 0.12) < 0.02
      ctx.globalAlpha = 0.9 * rise
      ctx.fillStyle = "rgba(255, 60, 10, 0.4)"
      ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 4, 4)
      ctx.fillStyle = knot ? "#ffffff" : n % 2 ? "#ffc040" : "#ff6018"
      ctx.fillRect(Math.round(x), Math.round(y), 2, 2)
    }
    ctx.globalAlpha = 1
  }
}

/* The colossal prominence: every so often a vast, twisting loop of fire
   heaves up from the horizon, climbing high into the sky behind the smoke,
   hangs there writhing, then collapses, raining plasma back down. It is
   far away, behind everything, and harmless. */
function paintGiant(ctx: CanvasRenderingContext2D, time: number, fury: number, calm: number): void {
  if (calm >= 1) return
  const life = 14
  const age = (time + 4) % life
  const cycle = Math.floor((time + 4) / life)
  const k = age / life
  // Climbs for the first third, holds, then falls away.
  const rise = k < 0.35 ? Math.sin((k / 0.35) * (Math.PI / 2)) : k < 0.75 ? 1 : 1 - (k - 0.75) / 0.25
  if (rise <= 0.02) return
  const side = cycle % 2 === 0 ? 1 : -1
  const foot = W / 2 + side * (18 + ((cycle * 23) % 26))
  const span = 56 + ((cycle * 17) % 30)
  const tall = (70 + ((cycle * 13) % 20) + fury * 10) * Math.min(1, rise * 1.1)
  const x0 = foot - span / 2
  const steps = 140
  // The arc leans to one side as it climbs.
  const lean = side * 14
  ctx.globalAlpha = Math.min(1, rise * 1.4) * (1 - calm)
  for (let pass = 0; pass < 3; pass++) {
    for (let n = 0; n <= steps; n++) {
      const u = n / steps
      const a = u * Math.PI
      const lift = Math.sin(a)
      const twist = Math.sin(u * 14 - time * 3) * 2.5 * lift
      const x = x0 + span * u + lean * lift * lift + twist
      const y = horizonAt(Math.max(0, Math.min(W - 1, x0 + span * u))) - lift * tall
      // Thicker at the top of the loop, where the plasma bunches up.
      const thick = 3 + lift * 3
      if (pass === 0) {
        if (n % 2) continue
        ctx.fillStyle = "rgba(140, 16, 4, 0.5)"
        ctx.beginPath()
        ctx.arc(x, y, thick, 0, Math.PI * 2)
        ctx.fill()
      } else if (pass === 1) {
        ctx.fillStyle = n % 3 === 0 ? "#ff7020" : "#e8400c"
        ctx.beginPath()
        ctx.arc(x, y, thick / 2, 0, Math.PI * 2)
        ctx.fill()
      } else {
        const flow = (((u * 6 - time * 0.9) % 1) + 1) % 1
        if (flow < 0.18) {
          ctx.fillStyle = flow < 0.06 ? "#ffffff" : "#ffd060"
          ctx.beginPath()
          ctx.arc(x, y, 1.2, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    }
  }
  // Plasma raining back down from the loop as it collapses.
  if (k > 0.55) {
    for (let i = 0; i < 18; i++) {
      const u = 0.15 + ((i * 0.37) % 0.7)
      const lift = Math.sin(u * Math.PI)
      const sx = x0 + span * u + lean * lift * lift
      const sy = horizonAt(Math.max(0, Math.min(W - 1, x0 + span * u))) - lift * tall
      const fall = (((time * 0.8 + i * 0.13) % 1) * (horizonAt(sx) - sy)) | 0
      ctx.fillStyle = i % 3 === 0 ? "#ffd060" : "#ff6018"
      ctx.fillRect(Math.round(sx), Math.round(sy + fall), 1, 2)
    }
  }
  ctx.globalAlpha = 1
}

// A still frame of the scene, used wherever a fixed picture of the world is
// needed (coming out of hyperspace, the ending).
export function bakeSolarPlate(): HTMLCanvasElement | null {
  const c = canvas(W, H)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  paintSolarScene(g, 7, 0)
  return c
}

/* The timings of the sun's events, on the scene's own clock, so the sounds
   keep in step with the pictures: a coronal mass ejection, a comet diving
   into the sun (and when it hits), a sunquake, a flock of fire birds. */
export const SUN_EVENTS = { cme: 19, comet: 14, cometHit: 2.6, quake: 8.3, birds: 11 }

function rnd(a: number, b: number, seed: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453
  return v - Math.floor(v)
}

function glowAt(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgbText: string, a: number): void {
  if (a <= 0.01 || r <= 0.5) return
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(${rgbText}, ${a})`)
  g.addColorStop(1, `rgba(${rgbText}, 0)`)
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

/* In the sky, behind the smoke:
   - a coronal mass ejection now and then: a vast bubble of glowing plasma
     bursting off the horizon and swelling out into the sky as it fades;
   - two magnetic tornadoes twisting up off the horizon, far off;
   - a comet diving at the sun, its tail streaming, and bursting in a flash
     on the horizon. */
function paintSunSky(ctx: CanvasRenderingContext2D, time: number): void {
  ctx.save()
  ctx.globalCompositeOperation = "lighter"
  // The ejection.
  {
    const n = Math.floor(time / SUN_EVENTS.cme)
    const e = time - n * SUN_EVENTS.cme
    if (e < 5) {
      const k = e / 5
      const fx = 30 + rnd(n, 1, 901) * 100
      const fy = horizonAt(fx)
      const r = 8 + k * 70
      const cy = fy - r * 0.8
      const a = (1 - k) * 0.5
      ctx.strokeStyle = `rgba(255, 200, 120, ${a})`
      ctx.lineWidth = 3
      ctx.beginPath()
      ctx.ellipse(fx, cy, r, r * 0.85, 0, Math.PI * 0.95, Math.PI * 2.05)
      ctx.stroke()
      ctx.strokeStyle = `rgba(255, 120, 40, ${a * 0.7})`
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.ellipse(fx, cy + 3, r * 0.7, r * 0.6, 0, Math.PI, Math.PI * 2)
      ctx.stroke()
      // Its core of bright plasma, and streamers trailing back down.
      glowAt(ctx, fx, cy - r * 0.3, 6 + k * 14, "255, 230, 180", a * 0.8)
      for (let j = 0; j < 10; j++) {
        const sx = fx + (j - 4.5) * r * 0.16
        ctx.fillStyle = `rgba(255, 150, 60, ${a * 0.6})`
        for (let yy = 0; yy < 8; yy++) ctx.fillRect(Math.round(sx + Math.sin(yy * 0.8 + time * 3 + j) * 1.5), Math.round(cy + r * 0.3 + yy * 2), 1, 1)
      }
      if (e < 0.3) glowAt(ctx, fx, fy, 22, "255, 240, 200", 0.7 * (1 - e / 0.3))
    }
  }
  // The tornadoes.
  for (let i = 0; i < 2; i++) {
    const x0 = i === 0 ? 22 + Math.sin(time * 0.1) * 6 : W - 24 + Math.sin(time * 0.13 + 2) * 6
    const base = horizonAt(x0)
    const tall = 34 + Math.sin(time * 0.4 + i * 2) * 6
    for (let k = 0; k < tall; k += 1) {
      const f = k / tall
      const w = 2 + f * 6
      const a1 = time * 6 + k * 0.35 + i
      const x = x0 + Math.sin(f * 3 + time * 0.8 + i) * 4 * f
      ctx.fillStyle = `rgba(255, ${Math.round(200 - f * 120)}, 60, ${0.35 * (1 - f * 0.6)})`
      ctx.fillRect(Math.round(x + Math.cos(a1) * w), Math.round(base - k), 1, 1)
      ctx.fillRect(Math.round(x - Math.cos(a1) * w), Math.round(base - k), 1, 1)
      if (k % 3 === 0) {
        ctx.fillStyle = `rgba(255, 240, 200, ${0.25 * (1 - f)})`
        ctx.fillRect(Math.round(x), Math.round(base - k), 1, 1)
      }
    }
    glowAt(ctx, x0, base - 4, 8, "255, 180, 80", 0.3)
  }
  // The comet.
  {
    const n = Math.floor(time / SUN_EVENTS.comet)
    const e = time - n * SUN_EVENTS.comet
    const hit = SUN_EVENTS.cometHit
    const fromLeft = n % 2 === 0
    const tx = 30 + rnd(n, 1, 902) * 100
    const ty = horizonAt(tx) - 1
    const sx = fromLeft ? -20 : W + 20
    const sy = 20 + rnd(n, 2, 902) * 20
    if (e < hit) {
      const f = e / hit
      const ff = f * f
      const x = sx + (tx - sx) * ff
      const y = sy + (ty - sy) * ff
      const dx = tx - sx
      const dy = ty - sy
      const len = Math.hypot(dx, dy) || 1
      for (let j = 0; j < 26; j++) {
        ctx.fillStyle = `rgba(${j < 5 ? "255, 255, 255" : "150, 220, 255"}, ${(1 - j / 26) * 0.7})`
        ctx.fillRect(Math.round(x - (dx / len) * j * 1.3), Math.round(y - (dy / len) * j * 1.3 + Math.sin(j + time * 5) * 0.4), 1, 1)
      }
      glowAt(ctx, x, y, 5 + f * 4, "210, 240, 255", 0.7)
    } else if (e < hit + 1.2) {
      const b = e - hit
      glowAt(ctx, tx, ty, 10 + b * 30, "255, 240, 210", 0.8 * (1 - b / 1.2))
      for (let j = 0; j < 10; j++) {
        const a = Math.PI + (j / 9) * Math.PI
        const d = b * (30 + (j % 3) * 10)
        ctx.fillStyle = `rgba(255, 220, 150, ${1 - b / 1.2})`
        ctx.fillRect(Math.round(tx + Math.cos(a) * d), Math.round(ty + Math.sin(a) * d * 0.6 + 30 * b * b), 1, 1)
      }
    }
  }
  ctx.restore()
}

/* On the surface (inside its curve): sunquakes, rings of light rolling out
   across the plasma from where something struck; and little explosions of
   brightness bursting here and there in the boiling cells. */
function paintSunSurface(ctx: CanvasRenderingContext2D, time: number): void {
  ctx.save()
  ctx.globalCompositeOperation = "lighter"
  {
    const n = Math.floor(time / SUN_EVENTS.quake)
    const e = time - n * SUN_EVENTS.quake
    if (e < 3) {
      const x = 30 + rnd(n, 1, 903) * 100
      const y = SOLAR_HORIZON + 14 + rnd(n, 2, 903) * 24
      const flat = 0.18 + (y - SOLAR_HORIZON) * 0.006
      for (let r = 0; r < 3; r++) {
        const k = (e - r * 0.35) / 2.4
        if (k <= 0 || k >= 1) continue
        const rr = 4 + k * 90
        ctx.strokeStyle = `rgba(255, 230, 160, ${0.55 * (1 - k)})`
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.ellipse(x, y, rr, rr * flat, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
      if (e < 0.4) glowAt(ctx, x, y, 12, "255, 250, 220", 0.8 * (1 - e / 0.4))
    }
  }
  for (let back = 0; back < 3; back++) {
    const n = Math.floor(time / 0.7) - back
    const e = time - n * 0.7
    if (e > 1) continue
    const x = 8 + rnd(n, 1, 904) * 144
    const y = SOLAR_HORIZON + 8 + rnd(n, 2, 904) * 60
    // Riding toward you with the rushing surface.
    const yy = y + e * 14 * ((y - SOLAR_HORIZON) / 40 + 0.3)
    const k = e < 0.15 ? e / 0.15 : 1 - (e - 0.15) / 0.85
    glowAt(ctx, x, yy, 3 + (yy - SOLAR_HORIZON) * 0.08, "255, 240, 190", 0.55 * k)
  }
  ctx.restore()
}

/* Fire birds: a flock of small birds of flame flying low over the horizon
   in a V, wings beating, sparks trailing off them (low and far, well away
   from where the enemies fly). */
function paintFireBirds(ctx: CanvasRenderingContext2D, time: number): void {
  const n = Math.floor(time / SUN_EVENTS.birds)
  const e = time - n * SUN_EVENTS.birds
  const DUR = 6
  if (e > DUR) return
  const f = e / DUR
  const ltr = n % 2 === 0
  const y0 = 100 + rnd(n, 1, 905) * 12
  for (let b = 0; b < 5; b++) {
    const rank = Math.ceil(b / 2)
    const side = b % 2 ? -1 : 1
    const x = (ltr ? -16 : W + 16) + (ltr ? 1 : -1) * (f * (W + 32) - rank * 6)
    const y = y0 + rank * 3 * side + Math.sin(time * 2 + b) * 2
    const up = Math.floor(time * 9 + b * 1.4) % 2 === 0
    const back = ltr ? -1 : 1
    // A trail of sparks.
    for (let s = 1; s < 5; s++) {
      ctx.fillStyle = s < 3 ? "#ffd060" : "#ff6018"
      ctx.globalAlpha = 1 - s / 5
      ctx.fillRect(Math.round(x + back * (s * 2 + 1)), Math.round(y + Math.sin(time * 9 + s + b)), 1, 1)
    }
    ctx.globalAlpha = 1
    glowAt(ctx, x, y, 5, "255, 150, 50", 0.35)
    ctx.fillStyle = "#ff5a14"
    ctx.fillRect(Math.round(x) - 1, Math.round(y), 3, 1)
    ctx.fillRect(Math.round(x) - 3, Math.round(y) + (up ? -2 : 1), 2, 1)
    ctx.fillRect(Math.round(x) + 2, Math.round(y) + (up ? -2 : 1), 2, 1)
    ctx.fillRect(Math.round(x) - 2, Math.round(y) + (up ? -1 : 0), 1, 1)
    ctx.fillRect(Math.round(x) + 2, Math.round(y) + (up ? -1 : 0), 1, 1)
    ctx.fillStyle = "#fff0b0"
    ctx.fillRect(Math.round(x) - back, Math.round(y), 1, 1)
  }
}
