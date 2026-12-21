// The black hole (world 2, stages 6–10), drawn the way light really behaves
// around one. A thin disk of glowing gas circles it, seen nearly edge on; its
// near side passes in front of the hole, and the hole's gravity bends the
// light from the far side up over the top (and, fainter, under the bottom),
// so the disk seems to wrap round the dark. A thin ring of trapped light
// hugs the edge of the dark. The side of the disk swinging toward you shines
// brighter. Stars behind it are bent too: as they drift past they smear into
// arcs round its edge, with a faint second image on the far side. A wide
// glow surrounds it, rivers of gas are dragged in from deep space, clumps of
// white-hot gas race round its inner edge, and it throbs like a heartbeat.
//
// The disk is drawn pixel by pixel: where each pixel lands on the disk (or
// its bent images) is worked out once; each frame only the swirl of the gas
// is looked up, so it stays cheap.

const W = 160
const H = 192
// Where the hole is and the size of its dark (kept where the Void expects).
const CX = 80
const CY = 102
const DARK = 15
// The ring of trapped light just outside the dark.
const RING = 17.2
// The disk: how flat it looks (how nearly edge on), and its inner and outer
// edges, in pixels.
const TILT = 0.24
const R_IN = 21
const R_OUT = 70
// The bent image of the disk's far side: the arch over the top, and the thin
// one under the bottom.
const ARCH_IN = 17.6
const ARCH_SPAN = 7
const UNDER_IN = 16.8
const UNDER_SPAN = 8
// Bending of starlight: the radius of the ring where a star right behind the
// hole would appear.
const EINSTEIN = 26

// The colours of hot gas, coolest to hottest.
// The colours of hot gas, coolest to hottest: the faint outer gas glows
// purple, then red, orange, gold and white-hot.
const HEAT = ["#1e0a2e", "#3a1048", "#5e1656", "#8a1e4a", "#b42c30", "#da521a", "#f27c18", "#ffa232", "#ffcc66", "#ffedb8", "#ffffff"]
// The whole disk leans, rising to the right (radians).
const LEAN = -0.26
const LC = Math.cos(LEAN)
const LS = Math.sin(LEAN)
// A point in the disk's own frame (x along the disk, y across it), on screen.
function lean(x: number, y: number): { x: number; y: number } {
  return { x: CX + x * LC - y * LS, y: CY + x * LS + y * LC }
}

// Each pixel the disk covers: what it shows (1 near disk, 2 dark, 3 light
// ring, 4 arch, 5 far disk, 6 under image), the radius on the disk (as a row
// of the swirl texture), its angle, how bright it is at rest, and how fast
// the gas there turns.
type Spot = { at: number; kind: number; row: number; ang: number; base: number; spin: number; dark: boolean }

// How big the hole is drawn (1 at stage 6, growing as the ship comes closer;
// see setHoleScale). The pixel map is rebuilt when it changes.
let scale = 1
let spots: Spot[] | null = null
let spotsAt = -1
let swirl: Float32Array | null = null
const SW_ROWS = 64
const SW_COLS = 256
let layer: HTMLCanvasElement | null = null
let layerImg: ImageData | null = null
let layerPx: Uint32Array | null = null
let layerAt = -1
let sky: HTMLCanvasElement | null = null
let palette: Uint32Array | null = null
let black = 0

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

// The colours as packed pixels (for writing straight into the image).
function packed(): Uint32Array {
  if (palette) return palette
  const out = new Uint32Array(HEAT.length)
  const little = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1
  HEAT.forEach((hex, i) => {
    const n = parseInt(hex.slice(1), 16)
    const r = (n >> 16) & 255
    const g = (n >> 8) & 255
    const b = n & 255
    black = little ? 0xff000000 >>> 0 : 0x000000ff
    out[i] = little ? ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0
  })
  palette = out
  return out
}

/* The swirl of the gas: streaks stretched along the orbit (long round the
   disk, short across it), made from smooth noise that wraps round. */
function makeSwirl(): Float32Array {
  if (swirl) return swirl
  const out = new Float32Array(SW_ROWS * SW_COLS)
  const rnd = seeded(41)
  const layers: { rows: number; cols: number; vals: number[] }[] = []
  // Long, thin filaments: fine across the disk, stretched far round it.
  for (const [rows, cols] of [
    [6, 3],
    [12, 5],
    [24, 8],
    [48, 12],
  ]) {
    const vals: number[] = []
    for (let i = 0; i < (rows + 1) * cols; i++) vals.push(rnd())
    layers.push({ rows, cols, vals })
  }
  const smooth = (t: number) => t * t * (3 - 2 * t)
  for (let r = 0; r < SW_ROWS; r++) {
    for (let c = 0; c < SW_COLS; c++) {
      let v = 0
      let wsum = 0
      let amp = 1
      for (const { rows, cols, vals } of layers) {
        const fr = (r / SW_ROWS) * rows
        const fc = (c / SW_COLS) * cols
        const r0 = Math.floor(fr)
        const c0 = Math.floor(fc) % cols
        const c1 = (c0 + 1) % cols
        const tr = smooth(fr - r0)
        const tc = smooth(fc - Math.floor(fc))
        const at = (rr: number, cc: number) => vals[rr * cols + cc]
        const a = at(r0, c0) + (at(r0, c1) - at(r0, c0)) * tc
        const b = at(r0 + 1, c0) + (at(r0 + 1, c1) - at(r0 + 1, c0)) * tc
        v += (a + (b - a) * tr) * amp
        wsum += amp
        amp *= 0.6
      }
      out[r * SW_COLS + c] = v / wsum
    }
  }
  swirl = out
  return out
}

/* Works out, once, what every pixel round the hole shows, nearest first: the
   near side of the disk (in front of everything), the dark, the ring of
   trapped light, the bent arch of the far side over the top, the far side of
   the disk itself, and the faint image under the bottom. */
function mapDisk(): Spot[] {
  if (spots && spotsAt === scale) return spots
  const out: Spot[] = []
  const k = scale
  const DARK_K = DARK * k
  const RING_K = RING * k
  const R_IN_K = R_IN * k
  const R_OUT_K = R_OUT * k
  const ARCH_IN_K = ARCH_IN * k
  const ARCH_SPAN_K = ARCH_SPAN * k
  const UNDER_IN_K = UNDER_IN * k
  const UNDER_SPAN_K = UNDER_SPAN * k
  for (let y = 16; y < H - 16; y++) {
    for (let x = 0; x < W; x++) {
      const sx = x + 0.5 - CX
      const sy = y + 0.5 - CY
      const r = Math.hypot(sx, sy)
      if (r > R_OUT_K + 1) continue
      // Turned into the disk's own (leaning) frame.
      const dx = sx * LC + sy * LS
      const dy = -sx * LS + sy * LC
      // Where this pixel would sit on the flat disk.
      const v = dy / TILT
      const rho = Math.hypot(dx, v)
      const onDisk = rho >= R_IN_K && rho <= R_OUT_K
      const ang = Math.atan2(v, dx)
      // The side swinging toward you (the left) shines brighter.
      const beam = (a: number) => 1 + 0.5 * -Math.cos(a)
      const heat = (p: number) => Math.pow(R_IN_K / p, 0.85) * smoothEdge(p / k)
      const spinAt = (p: number) => 1.6 * Math.pow(R_IN_K / p, 1.5)
      const rowOf = (p: number) => Math.min(SW_ROWS - 1, Math.floor(((p - R_IN_K) / (R_OUT_K - R_IN_K)) * SW_ROWS))
      let s: Spot | null = null
      if (onDisk && v > 0) {
        s = { at: y * W + x, kind: 1, row: rowOf(rho), ang, base: heat(rho) * beam(ang), spin: spinAt(rho), dark: r < DARK_K }
      } else if (r < DARK_K) {
        s = { at: y * W + x, kind: 2, row: 0, ang: 0, base: 0, spin: 0, dark: true }
      } else if (r < RING_K) {
        const a = Math.atan2(dy, dx)
        s = { at: y * W + x, kind: 3, row: 0, ang: a, base: 1 + 0.15 * -Math.cos(a), spin: 2, dark: false }
      } else if (dy < 0) {
        const a = Math.atan2(dy, dx)
        const top = Math.pow(Math.max(0, -Math.sin(a)), 0.55)
        const span = ARCH_SPAN_K * top
        if (r >= ARCH_IN_K && r <= ARCH_IN_K + span && span > 0.8) {
          const p = R_IN_K + ((r - ARCH_IN_K) / ARCH_SPAN_K) * (R_OUT_K - R_IN_K) * 0.75
          s = { at: y * W + x, kind: 4, row: rowOf(p), ang: a, base: 0.95 * heat(p) * beam(a), spin: spinAt(p), dark: false }
        } else if (onDisk) {
          s = { at: y * W + x, kind: 5, row: rowOf(rho), ang, base: 0.8 * heat(rho) * beam(ang), spin: spinAt(rho), dark: r < DARK_K }
        }
      } else {
        const a = Math.atan2(dy, dx)
        const low = Math.pow(Math.max(0, Math.sin(a)), 0.8)
        if (r >= UNDER_IN_K && r <= UNDER_IN_K + UNDER_SPAN_K * low && low > 0.25) {
          const p = R_IN_K + ((r - UNDER_IN_K) / UNDER_SPAN_K) * (R_OUT_K - R_IN_K) * 0.3
          s = { at: y * W + x, kind: 6, row: rowOf(p), ang: -a, base: 0.62 * heat(p) * beam(a), spin: spinAt(p), dark: false }
        }
      }
      if (s) out.push(s)
    }
  }
  spots = out
  spotsAt = scale
  return out
}

// The disk fades out softly toward its outer edge.
function smoothEdge(p: number): number {
  const k = Math.max(0, Math.min(1, (R_OUT - p) / 22))
  return k * k * (3 - 2 * k)
}

// A tiny ordered pattern, so the steps between colours blend like old pixel art.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v / 16 - 0.5) * 0.9)

/* Paints the disk (and the dark and its bent images) into its own layer for
   this moment, and lays it over the sky. `spin` speeds the gas up (the dive
   into the hole); `boost` brightens it (a torn star feeding it). */
function paintDisk(ctx: CanvasRenderingContext2D, time: number, spin: number, glow = 0, boost = 0): void {
  const list = mapDisk()
  const tex = makeSwirl()
  const pal = packed()
  if (!layer) {
    layer = canvas(W, H)
    const g = layer?.getContext("2d")
    if (!layer || !g) return
    layerImg = g.createImageData(W, H)
    layerPx = new Uint32Array(layerImg.data.buffer)
  }
  if (!layer || !layerImg || !layerPx) return
  const px = layerPx
  // A new size: the old picture is cleared before the new one is laid down.
  if (layerAt !== scale) {
    px.fill(0)
    layerAt = scale
  }
  const twoPi = Math.PI * 2
  const top = pal.length - 1
  const shimmer = 0.85 + 0.15 * Math.sin(time * 3)
  for (const s of list) {
    if (s.kind === 2) {
      px[s.at] = black
      continue
    }
    let level: number
    if (s.kind === 3) {
      // The ring of trapped light: thin, steady and nearly white.
      px[s.at] = pal[Math.min(top, Math.round(top * 0.86 * s.base * shimmer * (1 + glow * 0.4) + 0.4))]
      continue
    } else {
      // The gas turns: faster nearer the hole.
      const turned = s.ang - s.spin * time * spin
      const col = Math.floor((((turned / twoPi) % 1) + 1) % 1 * SW_COLS) & (SW_COLS - 1)
      const n = tex[s.row * SW_COLS + col]
      // Strong swirls, and fine rings of brighter and darker gas.
      // The bent images over and under the dark are smooth bands of light;
      // the disk itself has strong swirls and faint rings of gas.
      if (s.kind === 4 || s.kind === 6) level = s.base * (0.8 + 0.45 * n) * (1 + boost * 0.6)
      else level = s.base * (0.5 + 1.35 * n * n) * (0.9 + 0.1 * Math.sin(s.row * 1.3)) * (1 + boost * 0.6)
    }
    const d = BAYER[(s.at % W & 3) + ((Math.floor(s.at / W) & 3) << 2)]
    const q = Math.round(level * top * 0.95 + d)
    if (q <= 0) {
      // Too faint to show: the sky through it, or the dark behind it.
      px[s.at] = s.dark ? black : 0
      continue
    }
    px[s.at] = pal[Math.min(top, q)]
  }
  const g = layer.getContext("2d")
  if (!g) return
  g.putImageData(layerImg, 0, 0)
  ctx.drawImage(layer, 0, 0)
}

/* The far sky, painted once: deep dark space with clouds of violet, magenta
   and blue nebula gathered toward the corners (dark dust winding through
   them), a small spiral galaxy far off in the top left, and a few bright
   blue-white stars with glints. */
function paintSky(): HTMLCanvasElement | null {
  if (sky) return sky
  const c = canvas(W, H)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  g.fillStyle = "#05030c"
  g.fillRect(0, 0, W, H)
  const rnd = seeded(77)
  // The nebula: smooth noise, strongest in the corners, coloured from blue
  // through violet to magenta, with darker dust where the noise dips.
  const noise = cloudNoise(29)
  const img = g.getImageData(0, 0, W, H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // Corners: bottom right strongest, then top right and left.
      const br = Math.exp(-(((x - 150) / 60) ** 2 + ((y - 170) / 50) ** 2))
      const tr = 0.8 * Math.exp(-(((x - 160) / 50) ** 2 + ((y - 30) / 45) ** 2))
      const lf = 0.55 * Math.exp(-(((x - 0) / 40) ** 2 + ((y - 120) / 60) ** 2))
      const where = Math.min(1, br + tr + lf)
      const n = noise(x, y)
      const cloud = Math.max(0, n - 0.42) * 2.4 * where
      const dust = Math.max(0, 0.38 - n) * 1.6 * where
      const hue = noise(x + 300, y + 200)
      const i = (y * W + x) * 4
      const r = 90 + 120 * hue
      const gg = 30 + 40 * (1 - hue)
      const b = 170 + 60 * (1 - hue)
      img.data[i] = Math.min(255, img.data[i] * (1 - dust) + r * cloud * 0.55)
      img.data[i + 1] = Math.min(255, img.data[i + 1] * (1 - dust) + gg * cloud * 0.55)
      img.data[i + 2] = Math.min(255, img.data[i + 2] * (1 - dust) + b * cloud * 0.55)
      // Fine star dust in the bright clouds.
      if (cloud > 0.25 && rnd() < 0.05) {
        img.data[i] = 220
        img.data[i + 1] = 200
        img.data[i + 2] = 255
      }
    }
  }
  g.putImageData(img, 0, 0)
  // The spiral galaxy, far off.
  const gx = 26
  const gy = 40
  g.save()
  g.translate(gx, gy)
  g.rotate(-0.55)
  const core = g.createRadialGradient(0, 0, 0, 0, 0, 6)
  core.addColorStop(0, "rgba(255, 236, 210, 0.9)")
  core.addColorStop(1, "rgba(200, 160, 255, 0)")
  g.fillStyle = core
  g.fillRect(-6, -6, 12, 12)
  for (let arm = 0; arm < 2; arm++) {
    for (let i = 0; i < 70; i++) {
      const t = i / 70
      const a = arm * Math.PI + t * 4.2
      const rr = 2 + t * 14
      const x = Math.cos(a) * rr + (rnd() - 0.5) * 1.5
      const y = (Math.sin(a) * rr + (rnd() - 0.5) * 1.5) * 0.42
      g.fillStyle = `rgba(${Math.round(230 - t * 80)}, ${Math.round(200 - t * 90)}, 255, ${0.75 - t * 0.5})`
      g.fillRect(Math.round(x), Math.round(y), 1, 1)
    }
  }
  g.restore()
  // Bright blue-white stars with glints.
  for (const [x, y] of [
    [58, 26],
    [128, 58],
    [16, 150],
    [100, 168],
    [146, 132],
    [40, 84],
  ]) {
    const glow = g.createRadialGradient(x + 0.5, y + 0.5, 0, x + 0.5, y + 0.5, 4)
    glow.addColorStop(0, "rgba(170, 200, 255, 0.8)")
    glow.addColorStop(1, "rgba(120, 140, 255, 0)")
    g.fillStyle = glow
    g.fillRect(x - 4, y - 4, 9, 9)
    g.fillStyle = "#ffffff"
    g.fillRect(x, y, 1, 1)
    g.fillStyle = "rgba(190, 215, 255, 0.7)"
    g.fillRect(x - 2, y, 5, 1)
    g.fillRect(x, y - 2, 1, 5)
  }
  sky = c
  return c
}

// Smooth noise over the screen (0 to 1), for the nebula.
function cloudNoise(seed: number): (x: number, y: number) => number {
  const rnd = seeded(seed)
  const layers: { cell: number; vals: Map<string, number> }[] = [32, 16, 8, 4].map((cell) => ({ cell, vals: new Map() }))
  const at = (layer: { cell: number; vals: Map<string, number> }, i: number, j: number) => {
    const key = `${i},${j}`
    let v = layer.vals.get(key)
    if (v === undefined) {
      v = rnd()
      layer.vals.set(key, v)
    }
    return v
  }
  const smooth = (t: number) => t * t * (3 - 2 * t)
  return (x: number, y: number) => {
    let sum = 0
    let wsum = 0
    let amp = 1
    for (const layer of layers) {
      const fx = x / layer.cell
      const fy = y / layer.cell
      const i = Math.floor(fx)
      const j = Math.floor(fy)
      const tx = smooth(fx - i)
      const ty = smooth(fy - j)
      const a = at(layer, i, j) + (at(layer, i + 1, j) - at(layer, i, j)) * tx
      const b = at(layer, i, j + 1) + (at(layer, i + 1, j + 1) - at(layer, i, j + 1)) * tx
      sum += (a + (b - a) * ty) * amp
      wsum += amp
      amp *= 0.55
    }
    return sum / wsum
  }
}

// The stars behind the hole: where they are in the far sky, how bright, their colour.
let starList: { x: number; y: number; b: number; c: string }[] | null = null
function theStars() {
  if (starList) return starList
  const rnd = seeded(13)
  const out: { x: number; y: number; b: number; c: string }[] = []
  for (let i = 0; i < 150; i++) {
    const c = rnd() < 0.15 ? "#9ecbff" : rnd() < 0.1 ? "#c080ff" : rnd() < 0.1 ? "#fff0a0" : "#f4f4f4"
    out.push({ x: rnd() * (W + 80) - 40, y: 16 + rnd() * (H - 32), b: 0.35 + rnd() * 0.65, c })
  }
  starList = out
  return out
}

/* The stars, their light bent by the hole: they drift slowly past (as we
   circle it), and near the hole each is pushed out round its edge, brighter,
   stretched into a little arc, with a faint second image on the far side. */
function paintStars(ctx: CanvasRenderingContext2D, time: number, drift: number): void {
  const span = W + 80
  for (const s of theStars()) {
    const x = ((((s.x + 40 - time * drift) % span) + span) % span) - 40
    const y = s.y
    const dx = x - CX
    const dy = y - CY
    const b = Math.hypot(dx, dy) || 0.01
    const ein = EINSTEIN * scale
    const root = Math.sqrt(b * b + 4 * ein * ein)
    const out1 = (b + root) / 2
    const ux = dx / b
    const uy = dy / b
    const x1 = CX + ux * out1
    const y1 = CY + uy * out1
    // Brighter the closer it lines up behind the hole.
    const boost = Math.min(2.5, (out1 * out1) / Math.max(4, b * out1 - 0) * 0.6 + 0.6)
    const a1 = Math.min(1, s.b * boost)
    if (y1 > 16 && y1 < H - 16 && x1 >= 0 && x1 < W) {
      ctx.globalAlpha = a1
      ctx.fillStyle = s.c
      ctx.fillRect(Math.round(x1), Math.round(y1), 1, 1)
      // Close to the ring, it smears into a short arc round the hole.
      if (out1 < ein * 1.6) {
        const a = Math.atan2(uy, ux)
        ctx.globalAlpha = a1 * 0.5
        for (const step of [-1, 1]) {
          ctx.fillRect(Math.round(CX + Math.cos(a + step * 0.05) * out1), Math.round(CY + Math.sin(a + step * 0.05) * out1), 1, 1)
        }
      }
    }
    // The faint second image, on the other side, just outside the dark.
    const out2 = (root - b) / 2
    if (out2 > DARK * scale + 1.5 && b < ein * 2.2) {
      ctx.globalAlpha = s.b * 0.35
      ctx.fillStyle = s.c
      ctx.fillRect(Math.round(CX - ux * out2), Math.round(CY - uy * out2), 1, 1)
    }
  }
  ctx.globalAlpha = 1
}

/* The whole black hole scene for this moment. `rush` (1 normal, more as the
   ship dives in) speeds the gas and the stars. */
export function paintBlackHole(ctx: CanvasRenderingContext2D, time: number, rush = 1, glow = 0, tear = -1, tearSide = 1): void {
  const s = paintSky()
  if (s) ctx.drawImage(s, 0, 0)
  paintStars(ctx, time, 2.2 * rush)
  const beat = heartbeat(time)
  paintHalo(ctx, beat)
  paintStreams(ctx, time * rush)
  // A gravity surge: violet light swelling round the dark (under the disk,
  // so the dark stays black).
  if (glow > 0.02) {
    ctx.save()
    ctx.globalCompositeOperation = "lighter"
    const d = DARK * scale
    const g = ctx.createRadialGradient(CX, CY, d, CX, CY, d + 22)
    g.addColorStop(0, `rgba(190, 150, 255, ${0.55 * glow})`)
    g.addColorStop(1, "rgba(120, 80, 255, 0)")
    ctx.fillStyle = g
    ctx.fillRect(CX - d - 22, CY - d - 22, (d + 22) * 2, (d + 22) * 2)
    ctx.restore()
  }
  // A star being torn apart: the disk flares as its gas pours in, and its
  // ribbon of gas winds in front.
  const boost = tear >= 0 ? tearBoost(tear) : 0
  paintDisk(ctx, time, rush, glow, boost + beat * 0.35)
  paintClumps(ctx, time * rush)
  if (tear >= 0) paintTear(ctx, tear, tearSide)
  paintDread(ctx, beat)
}

/* The heartbeat: a sharp double throb every few seconds (0 at rest, 1 at
   the peak of a beat). */
export function heartbeat(time: number): number {
  const t = time % 4.2
  const pulse = (at: number, w: number) => Math.max(0, 1 - Math.abs(t - at) / w)
  return Math.min(1, pulse(0.25, 0.25) + 0.6 * pulse(0.7, 0.22))
}

/* The glow round the hole: a wide, soft orange light (flattened like the
   disk), so the hole lights up the space round it. Brighter on each beat. */
function paintHalo(ctx: CanvasRenderingContext2D, beat: number): void {
  const s = scale
  ctx.save()
  ctx.globalCompositeOperation = "lighter"
  ctx.translate(CX, CY)
  ctx.rotate(LEAN)
  ctx.scale(1, 0.62)
  const reach = 110 * s
  const g = ctx.createRadialGradient(0, 0, DARK * s, 0, 0, reach)
  g.addColorStop(0, `rgba(255, 150, 70, ${0.3 + 0.12 * beat})`)
  g.addColorStop(0.35, `rgba(220, 70, 40, ${0.14 + 0.06 * beat})`)
  g.addColorStop(1, "rgba(120, 20, 60, 0)")
  ctx.fillStyle = g
  ctx.fillRect(-reach, -reach, reach * 2, reach * 2)
  ctx.restore()
}

/* Rivers of gas dragged in from deep space: four long, glowing streams
   winding in from the edges of the sky and flattening into the disk as they
   near it, dim violet and red far out, hot orange as they arrive, with
   brighter knots flowing along them. */
function paintStreams(ctx: CanvasRenderingContext2D, time: number): void {
  const s = scale
  const near = R_OUT * s * 0.75
  // All winding the same way as the disk turns (so they never cross), from
  // different distances, like a whirlpool.
  const starts = [-2.6, -1.1, 0.5, 2.0]
  const fars = [165, 130, 150, 120]
  ctx.save()
  ctx.globalCompositeOperation = "lighter"
  for (let n = 0; n < starts.length; n++) {
    const a0 = starts[n] + Math.sin(time * 0.05 + n) * 0.1
    const wind = 2.1
    const far = fars[n] * s
    const at = (u: number) => {
      const r = far + (near - far) * Math.pow(u, 0.8)
      const a = a0 + wind * u
      const flat = 0.85 + (TILT * 2.2 - 0.85) * u
      return lean(Math.cos(a) * r, Math.sin(a) * r * flat)
    }
    // The broad, faint river.
    ctx.lineCap = "round"
    for (const [width, alpha] of [
      [6, 0.04],
      [2, 0.08],
    ]) {
      ctx.lineWidth = width * Math.min(1.4, s)
      let prev = at(0)
      for (let i = 1; i <= 40; i++) {
        const u = i / 40
        const p = at(u)
        ctx.strokeStyle = `rgba(${Math.round(150 + 105 * u)}, ${Math.round(50 + 80 * u)}, ${Math.round(170 - 130 * u)}, ${alpha * (0.4 + u)})`
        ctx.beginPath()
        ctx.moveTo(prev.x, prev.y)
        ctx.lineTo(p.x, p.y)
        ctx.stroke()
        prev = p
      }
    }
    // Knots of gas flowing in along it, speeding up as they fall.
    for (let i = 0; i < 16; i++) {
      const u = Math.pow((time * 0.06 + i / 16 + n * 0.13) % 1, 1.4)
      const p = at(u)
      if (p.y < 16 || p.y > H - 16) continue
      ctx.fillStyle = `rgba(255, ${Math.round(160 + 80 * u)}, ${Math.round(140 - 60 * u)}, ${0.25 + 0.6 * u})`
      ctx.fillRect(Math.round(p.x), Math.round(p.y), u > 0.6 ? 2 : 1, 1)
    }
  }
  ctx.restore()
}

/* Clumps of white-hot gas racing round the inner edge of the disk, passing
   in front of the dark on the near side and showing above it on the far. */
function paintClumps(ctx: CanvasRenderingContext2D, time: number): void {
  const s = scale
  const dark = DARK * s
  ctx.save()
  ctx.globalCompositeOperation = "lighter"
  for (let i = 0; i < 6; i++) {
    const rho = R_IN * s * (1.05 + (i % 3) * 0.25)
    const speed = 1.6 * Math.pow(R_IN * s / rho, 1.5)
    const a = time * speed + i * 1.9
    const { x, y } = lean(Math.cos(a) * rho, Math.sin(a) * rho * TILT)
    // Hidden behind the dark on the far side.
    if (Math.sin(a) < 0 && Math.hypot(x - CX, y - CY) < dark + 1) continue
    const bright = 0.55 + 0.45 * -Math.cos(a)
    const g = ctx.createRadialGradient(x, y, 0, x, y, 4)
    g.addColorStop(0, `rgba(255, 250, 220, ${0.9 * bright})`)
    g.addColorStop(1, "rgba(255, 180, 80, 0)")
    ctx.fillStyle = g
    ctx.fillRect(x - 4, y - 4, 8, 8)
  }
  ctx.restore()
}

/* The dread: on each beat, a dark red glow throbs in from the edges of the
   screen. */
function paintDread(ctx: CanvasRenderingContext2D, beat: number): void {
  if (beat <= 0.02) return
  const g = ctx.createRadialGradient(CX, CY, 40, CX, CY, 130)
  g.addColorStop(0, "rgba(90, 0, 10, 0)")
  g.addColorStop(1, `rgba(110, 0, 16, ${0.32 * beat})`)
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
}

// How much the torn star's gas brightens the disk (0 to 0.9).
function tearBoost(k: number): number {
  if (k < 0.45) return 0
  const b = (k - 0.45) / 0.55
  return Math.sin(Math.min(1, b) * Math.PI) * 0.9
}

// Sets how big the hole is drawn (rounded, so the pixel map is rebuilt only
// now and then while it grows).
export function setHoleScale(s: number): void {
  scale = Math.round(s * 50) / 50
}

export function holeScale(): number {
  return scale
}

// Where the outer part of the disk is on one side (-1 left, 1 right), on screen.
export function diskEnd(side: number): { x: number; y: number } {
  return lean(side * 62 * scale, 0)
}

/* A star torn apart by the hole (k from 0 to 1 over its life): it falls in
   from one side, stretching as it comes; past a point the hole's pull tears
   it into a long ribbon of glowing gas that winds round the hole and pours
   into the dark, its head white-hot, its tail cooling to red. Returns how
   much it brightens the disk as the gas pours in. */
function paintTear(ctx: CanvasRenderingContext2D, k: number, side: number): void {
  const s = scale
  const dark = DARK * s
  const start = side < 0 ? -2.5 : -0.64
  const wind = side < 0 ? 1 : -1
  // Where the star is torn apart (outside the bent arch of the disk).
  const peri = 46 * s
  const pa = start + wind * 0.9
  const spot = (r: number, a: number, flat: number) => lean(Math.cos(a) * r, Math.sin(a) * r * flat)
  ctx.save()
  // The star falling in, stretching as it nears.
  if (k < 0.5) {
    const u = Math.min(1, k / 0.3)
    const r = 120 + (peri - 120) * u
    const a = start + wind * 0.9 * u
    const p = spot(r, a, 0.55)
    const fade = k < 0.3 ? 1 : 1 - (k - 0.3) / 0.2
    const stretch = Math.round(1 + u * 3 + Math.max(0, k - 0.3) * 24)
    const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 8)
    glow.addColorStop(0, `rgba(255, 250, 220, ${0.85 * fade})`)
    glow.addColorStop(1, "rgba(255, 220, 140, 0)")
    ctx.fillStyle = glow
    ctx.fillRect(p.x - 8, p.y - 8, 16, 16)
    ctx.fillStyle = `rgba(255, 255, 240, ${fade})`
    const tx = Math.cos(a + (wind * Math.PI) / 2)
    const ty = Math.sin(a + (wind * Math.PI) / 2) * 0.55
    for (let i = -stretch; i <= stretch; i++) ctx.fillRect(Math.round(p.x + tx * i * 0.7), Math.round(p.y + ty * i * 0.7), 2, 1)
  }
  // The ribbon: bits of the star let go one after another, each spiralling
  // in; drawn as one glowing band from the head (white) to the tail (red).
  const count = 90
  const pts: { x: number; y: number; head: number; fade: number }[] = []
  for (let i = 0; i < count; i++) {
    const letGo = 0.3 + (i / count) * 0.3
    const age = (k - letGo) / 0.42
    if (age <= 0 || age >= 1) continue
    const r = peri * Math.pow(1 - age, 0.75) + dark * age
    if (r <= dark + 0.5) continue
    const a = pa + wind * age * (3.4 + i * 0.01)
    const p = spot(r, a, 0.42 + 0.13 * (1 - age))
    pts.push({ x: p.x, y: p.y, head: i / count, fade: Math.pow(1 - age, 0.45) * (k > 0.92 ? (1 - k) / 0.08 : 1) })
  }
  ctx.globalCompositeOperation = "lighter"
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]
    const b = pts[i]
    if (Math.hypot(b.x - a.x, b.y - a.y) > 12) continue
    const h = b.head
    const color = h < 0.25 ? "255, 255, 255" : h < 0.5 ? "255, 236, 170" : h < 0.75 ? "255, 170, 90" : "255, 90, 40"
    ctx.strokeStyle = `rgba(${color}, ${0.35 * b.fade})`
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
    ctx.strokeStyle = `rgba(${color}, ${0.9 * b.fade})`
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(a.x, a.y)
    ctx.lineTo(b.x, b.y)
    ctx.stroke()
  }
  ctx.restore()
}

// Gets the costly parts ready ahead of time (called while the game loads).
export function prepareBlackHole(): void {
  try {
    mapDisk()
    makeSwirl()
    paintSky()
  } catch {
    /* built when first drawn instead */
  }
}
