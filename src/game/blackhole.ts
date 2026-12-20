// The black hole (world 2, stages 6–10), drawn the way light really behaves
// around one. A thin disk of glowing gas circles it, seen nearly edge on; its
// near side passes in front of the hole, and the hole's gravity bends the
// light from the far side up over the top (and, fainter, under the bottom),
// so the disk seems to wrap round the dark. A thin ring of trapped light
// hugs the edge of the dark. The side of the disk swinging toward you shines
// brighter. Stars behind it are bent too: as they drift past they smear into
// arcs round its edge, with a faint second image on the far side. Faint jets
// stream from its poles.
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
const TILT = 0.14
const R_IN = 21
const R_OUT = 70
// The bent image of the disk's far side: the arch over the top, and the thin
// one under the bottom.
const ARCH_IN = 17.6
const ARCH_SPAN = 8
const UNDER_IN = 16.8
const UNDER_SPAN = 4
// Bending of starlight: the radius of the ring where a star right behind the
// hole would appear.
const EINSTEIN = 26

// The colours of hot gas, coolest to hottest.
const HEAT = ["#2a060c", "#4e0c12", "#7a1614", "#a8280e", "#d0480c", "#ee7416", "#ffa232", "#ffcc66", "#ffedb8", "#ffffff"]

// Each pixel the disk covers: what it shows (1 near disk, 2 dark, 3 light
// ring, 4 arch, 5 far disk, 6 under image), the radius on the disk (as a row
// of the swirl texture), its angle, how bright it is at rest, and how fast
// the gas there turns.
type Spot = { at: number; kind: number; row: number; ang: number; base: number; spin: number; dark: boolean }

let spots: Spot[] | null = null
let swirl: Float32Array | null = null
const SW_ROWS = 64
const SW_COLS = 256
let layer: HTMLCanvasElement | null = null
let layerImg: ImageData | null = null
let layerPx: Uint32Array | null = null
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
  for (const [rows, cols] of [
    [4, 6],
    [8, 12],
    [16, 24],
    [32, 40],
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
  if (spots) return spots
  const out: Spot[] = []
  const y0 = CY - 34
  const y1 = CY + 26
  for (let y = y0; y <= y1; y++) {
    for (let x = 0; x < W; x++) {
      const dx = x + 0.5 - CX
      const dy = y + 0.5 - CY
      const r = Math.hypot(dx, dy)
      // Where this pixel would sit on the flat disk.
      const v = dy / TILT
      const rho = Math.hypot(dx, v)
      const onDisk = rho >= R_IN && rho <= R_OUT
      const ang = Math.atan2(v, dx)
      // The side swinging toward you (the left) shines brighter.
      const beam = (a: number) => 1 + 0.5 * -Math.cos(a)
      const heat = (p: number) => Math.pow(R_IN / p, 0.85) * smoothEdge(p)
      const spinAt = (p: number) => 1.6 * Math.pow(R_IN / p, 1.5)
      const rowOf = (p: number) => Math.min(SW_ROWS - 1, Math.floor(((p - R_IN) / (R_OUT - R_IN)) * SW_ROWS))
      let s: Spot | null = null
      if (onDisk && v > 0) {
        s = { at: y * W + x, kind: 1, row: rowOf(rho), ang, base: heat(rho) * beam(ang), spin: spinAt(rho), dark: r < DARK }
      } else if (r < DARK) {
        s = { at: y * W + x, kind: 2, row: 0, ang: 0, base: 0, spin: 0, dark: true }
      } else if (r < RING) {
        const a = Math.atan2(dy, dx)
        s = { at: y * W + x, kind: 3, row: 0, ang: a, base: 1 + 0.15 * -Math.cos(a), spin: 2, dark: false }
      } else if (dy < 0) {
        const a = Math.atan2(dy, dx)
        const top = Math.pow(Math.max(0, -Math.sin(a)), 0.55)
        const span = ARCH_SPAN * top
        if (r >= ARCH_IN && r <= ARCH_IN + span && span > 0.8) {
          const p = R_IN + ((r - ARCH_IN) / ARCH_SPAN) * (R_OUT - R_IN) * 0.75
          s = { at: y * W + x, kind: 4, row: rowOf(p), ang: a, base: 0.95 * heat(p) * beam(a), spin: spinAt(p), dark: false }
        } else if (onDisk) {
          s = { at: y * W + x, kind: 5, row: rowOf(rho), ang, base: 0.8 * heat(rho) * beam(ang), spin: spinAt(rho), dark: r < DARK }
        }
      } else {
        const a = Math.atan2(dy, dx)
        const low = Math.pow(Math.max(0, Math.sin(a)), 0.8)
        if (r >= UNDER_IN && r <= UNDER_IN + UNDER_SPAN * low && low > 0.25) {
          const p = R_IN + ((r - UNDER_IN) / UNDER_SPAN) * (R_OUT - R_IN) * 0.3
          s = { at: y * W + x, kind: 6, row: rowOf(p), ang: -a, base: 0.38 * heat(p) * beam(a), spin: spinAt(p), dark: false }
        }
      }
      if (s) out.push(s)
    }
  }
  spots = out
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
   into the hole). */
function paintDisk(ctx: CanvasRenderingContext2D, time: number, spin: number, glow = 0): void {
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
      level = s.base * (0.45 + 0.9 * n * n + 0.15)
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

// The far sky: very dark, with a faint violet haze of dust. Painted once.
function paintSky(): HTMLCanvasElement | null {
  if (sky) return sky
  const c = canvas(W, H)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  g.fillStyle = "#040210"
  g.fillRect(0, 0, W, H)
  const rnd = seeded(77)
  for (let i = 0; i < 40; i++) {
    const x = rnd() * W
    const y = 16 + rnd() * (H - 32)
    const r = 8 + rnd() * 24
    const haze = g.createRadialGradient(x, y, 0, x, y, r)
    haze.addColorStop(0, `rgba(${60 + Math.round(rnd() * 40)}, 30, ${110 + Math.round(rnd() * 60)}, 0.05)`)
    haze.addColorStop(1, "rgba(40, 20, 90, 0)")
    g.fillStyle = haze
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  sky = c
  return c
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
    const root = Math.sqrt(b * b + 4 * EINSTEIN * EINSTEIN)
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
      if (out1 < EINSTEIN * 1.6) {
        const a = Math.atan2(uy, ux)
        ctx.globalAlpha = a1 * 0.5
        for (const step of [-1, 1]) {
          ctx.fillRect(Math.round(CX + Math.cos(a + step * 0.05) * out1), Math.round(CY + Math.sin(a + step * 0.05) * out1), 1, 1)
        }
      }
    }
    // The faint second image, on the other side, just outside the dark.
    const out2 = (root - b) / 2
    if (out2 > DARK + 1.5 && b < EINSTEIN * 2.2) {
      ctx.globalAlpha = s.b * 0.35
      ctx.fillStyle = s.c
      ctx.fillRect(Math.round(CX - ux * out2), Math.round(CY - uy * out2), 1, 1)
    }
  }
  ctx.globalAlpha = 1
}

/* The jets: specks of violet light shooting out of the hole's poles. */
function paintJets(ctx: CanvasRenderingContext2D, time: number): void {
  ctx.save()
  ctx.globalCompositeOperation = "lighter"
  for (const dir of [-1, 1]) {
    const len = dir < 0 ? 72 : 56
    // Specks of glowing gas shot out of the pole, spreading a little and
    // fading as they go.
    for (let k = 0; k < 9; k++) {
      const u = (time * 0.55 + k / 9) % 1
      const y = Math.round(CY + dir * (DARK + 4 + u * len))
      const spread = Math.round(Math.sin(k * 2.3) * u * 3)
      const a = (1 - u) * 0.8
      ctx.fillStyle = `rgba(170, 130, 255, ${a * 0.4})`
      ctx.fillRect(CX - 1 + spread, y - 1, 3, 3)
      ctx.fillStyle = `rgba(230, 215, 255, ${a})`
      ctx.fillRect(CX + spread, y, 1, 1)
    }
  }
  ctx.restore()
}

/* The whole black hole scene for this moment. `rush` (1 normal, more as the
   ship dives in) speeds the gas and the stars. */
export function paintBlackHole(ctx: CanvasRenderingContext2D, time: number, rush = 1, glow = 0): void {
  const s = paintSky()
  if (s) ctx.drawImage(s, 0, 0)
  paintStars(ctx, time, 2.2 * rush)
  paintJets(ctx, time)
  // A gravity surge: violet light swelling round the dark (under the disk,
  // so the dark stays black).
  if (glow > 0.02) {
    ctx.save()
    ctx.globalCompositeOperation = "lighter"
    const g = ctx.createRadialGradient(CX, CY, DARK, CX, CY, DARK + 22)
    g.addColorStop(0, `rgba(190, 150, 255, ${0.55 * glow})`)
    g.addColorStop(1, "rgba(120, 80, 255, 0)")
    ctx.fillStyle = g
    ctx.fillRect(CX - DARK - 22, CY - DARK - 22, (DARK + 22) * 2, (DARK + 22) * 2)
    ctx.restore()
  }
  paintDisk(ctx, time, rush, glow)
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
