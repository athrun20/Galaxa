// The black hole (world 2, stages 6–10), drawn the way light really behaves
// around one. A thin disk of glowing gas circles it, seen nearly edge on; its
// near side passes in front of the hole, and the hole's gravity bends the
// light from the far side up over the top (and, fainter, under the bottom),
// so the disk seems to wrap round the dark. A thin ring of trapped light
// hugs the edge of the dark. The side of the disk swinging toward you shines
// brighter. Stars behind it are bent too: as they drift past they smear into
// arcs round its edge, with a faint second image on the far side. A wide
// glow surrounds it, clumps of white-hot gas race round its inner edge, and
// it throbs like a heartbeat.
//
// The disk is drawn pixel by pixel: where each pixel lands on the disk (or
// its bent images) is worked out once; each frame only the swirl of the gas
// is looked up, so it stays cheap.

const W = 160
const H = 192
// Where the hole is and the size of its dark (kept where the Void expects).
const CX = 80
const CY = 102
const DARK = 20
// The ring of trapped light just outside the dark.
// The disk: how flat it looks (how nearly edge on), and its inner and outer
// edges, in pixels.
const TILT = 0.24
const R_IN = 21
const R_OUT = 70
// The bent image of the disk's far side: the arch over the top, and the thin
// one under the bottom.
// Bending of starlight: the radius of the ring where a star right behind the
// hole would appear.
const EINSTEIN = 32

// The colours of hot gas, coolest to hottest: the faint outer gas glows
// purple, then red, orange, gold and white-hot.
const HEAT = ["#1e0a2e", "#3a1048", "#5e1656", "#8a1e4a", "#b42c30", "#da521a", "#f27c18", "#ffa232", "#ffcc66", "#ffedb8", "#ffffff"]
// The side of the disk swinging toward you (the left) shines hotter: white
// and gold.
const TOWARD = ["#2a1040", "#4e1a54", "#7e2a5a", "#b04446", "#e06e2a", "#f89a34", "#ffbe4c", "#ffd87e", "#ffeeb4", "#fff9e6", "#ffffff"]
// The side swinging away (the right) is dimmer and redder: crimson, with
// magenta at its edge.
const AWAY = ["#1a0628", "#360a40", "#580c4c", "#7c0e42", "#a01432", "#c22224", "#de3e1c", "#f0662a", "#ff9a5a", "#ffd2a8", "#ffffff"]
// How many shades between the two sides.
const SIDES = 7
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
type Spot = { at: number; kind: number; idx: number; ang: number; spin: number; seed: number; row: number }

// How big the hole is drawn (1 at stage 6, growing as the ship comes closer;
// see setHoleScale). The pixel map is rebuilt when it changes.
let scale = 1
// The pixel maps for this size, one for each swell of the dark (its
// heartbeat), made as they are needed.
const maps = new Map<number, Spot[]>()
let mapsAt = -1
let disks: { near: Spot[]; far: Spot[] } | null = null
// How many pixels the dark swells on a heartbeat, and how far the whole hole
// is shifted (its slow drift and its lurch in a surge), in whole pixels.
let swell = 0
let shiftX = 0
let shiftY = 0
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
// One row of colours per shade from the hot side (row 0) to the red side
// (the last row), with the plain colours in the middle.
function packed(): Uint32Array {
  if (palette) return palette
  const n = HEAT.length
  const out = new Uint32Array(n * SIDES)
  const little = new Uint8Array(new Uint32Array([1]).buffer)[0] === 1
  black = little ? 0xff000000 >>> 0 : 0x000000ff
  const rgb = (hex: string) => {
    const v = parseInt(hex.slice(1), 16)
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255]
  }
  for (let row = 0; row < SIDES; row++) {
    const t = (row / (SIDES - 1)) * 2 - 1
    for (let i = 0; i < n; i++) {
      const mid = rgb(HEAT[i])
      const end = rgb(t < 0 ? TOWARD[i] : AWAY[i])
      const f = Math.abs(t)
      const [r, g, b] = mid.map((c, j) => Math.round(c + (end[j] - c) * f))
      out[row * n + i] = little ? ((255 << 24) | (b << 16) | (g << 8) | r) >>> 0 : ((r << 24) | (g << 16) | (b << 8) | 255) >>> 0
    }
  }
  palette = out
  return out
}

// Which shade row a point gets, from how far left (-1) or right (1) of the
// hole it is, on the disk.
function sideRow(c: number): number {
  return Math.max(0, Math.min(SIDES - 1, Math.round(((c + 1) / 2) * (SIDES - 1))))
}

/* Works out, once for each size, what every pixel of the disk shows: its
   near side (in front of the hole) and its far side (behind it). Each gets
   a clean band of colour, in pixel-art steps (no blending). The disk stays
   put; the hole itself (see mapSphere) moves on its own. */
function mapDisk(): { near: Spot[]; far: Spot[] } {
  if (mapsAt !== scale) {
    maps.clear()
    disks = null
    mapsAt = scale
  }
  if (disks) return disks
  const near: Spot[] = []
  const far: Spot[] = []
  const k = scale
  const dark = DARK * k
  const rin = R_IN * k
  const rout = R_OUT * k
  for (let y = 16; y < H - 16; y++) {
    for (let x = 0; x < W; x++) {
      const sx = x + 0.5 - CX
      const sy = y + 0.5 - CY
      if (Math.hypot(sx, sy) > rout + 1) continue
      // Turned into the disk's own (leaning) frame.
      const dx = sx * LC + sy * LS
      const dy = -sx * LS + sy * LC
      // Where this pixel would sit on the flat disk.
      const v = dy / TILT
      const rho = Math.hypot(dx, v)
      // (The disk's white-hot inner edge reaches right to the dark, so there
      // are no gaps beside it.)
      if (rho < dark * 1.02 || rho > rout) continue
      const ang = Math.atan2(v, dx)
      // The disk's colour at a radius: white-hot inside, through gold,
      // orange and red to purple at its edge, the bands gently wavy; the
      // side swinging toward you (the left) a step brighter.
      const band = (shift: number) => {
        const f = (rho - rin) / (rout - rin) + 0.035 * Math.sin(ang * 3 + rho * 0.2)
        let idx = f < 0.07 ? 9 : f < 0.16 ? 8 : f < 0.28 ? 7 : f < 0.42 ? 6 : f < 0.56 ? 5 : f < 0.68 ? 4 : f < 0.79 ? 3 : f < 0.88 ? 2 : f < 0.95 ? 1 : 0
        if (idx > 0) idx += (Math.cos(ang) < -0.35 ? 1 : Math.cos(ang) > 0.55 ? -1 : 0) + shift
        return Math.max(0, Math.min(10, idx))
      }
      const spin = 1.6 * Math.pow(rin / Math.max(rin, rho), 1.5)
      const at = y * W + x
      const row = sideRow(Math.cos(ang))
      if (v > 0) near.push({ at, kind: 1, idx: band(0), ang, spin, seed: rho * 0.37, row })
      else far.push({ at, kind: 5, idx: band(-1), ang, spin, seed: rho * 0.37, row })
    }
  }
  disks = { near, far }
  return disks
}

/* The hole itself, for this size and swell, centred on its place: the dark,
   the thin white ring hugging it, and the ring of bent light round it (thick
   over the top, thinner underneath). It moves and swells as one piece. */
function mapSphere(): Spot[] {
  mapDisk()
  const have = maps.get(swell)
  if (have) return have
  const out: Spot[] = []
  const k = scale
  const dark = DARK * k + swell
  const edge = dark + 1.3 * k
  const reach = Math.ceil(edge + 5 * k + 1)
  for (let y = CY - reach; y <= CY + reach; y++) {
    for (let x = CX - reach; x <= CX + reach; x++) {
      const sx = x + 0.5 - CX
      const sy = y + 0.5 - CY
      const r = Math.hypot(sx, sy)
      const at = y * W + x
      if (r < dark) {
        out.push({ at, kind: 2, idx: 0, ang: 0, spin: 0, seed: 0, row: 0 })
      } else if (r < edge) {
        out.push({ at, kind: 3, idx: 10, ang: 0, spin: 0, seed: 0, row: 3 })
      } else {
        // The ring of bent light: one continuous band round the dark.
        const dx = sx * LC + sy * LS
        const dy = -sx * LS + sy * LC
        const a = Math.atan2(dy, dx)
        const top = Math.max(0, -Math.sin(a))
        // (Thin underneath, where the near side of the disk covers it.)
        const thick = k * (1.5 + 3.5 * Math.pow(top, 1.3))
        const g = (r - edge) / thick
        if (g >= 1) continue
        let idx = g < 0.18 ? 10 : g < 0.38 ? 9 : g < 0.58 ? 8 : g < 0.78 ? 7 : 6
        if (Math.cos(a) > 0.55) idx -= 1
        out.push({ at, kind: 4, idx, ang: a, spin: 1.8, seed: g * 2, row: sideRow(Math.cos(a)) })
      }
    }
  }
  maps.set(swell, out)
  return out
}

/* Paints the disk and the hole into their own layer for this moment, and
   lays it over the sky: the far side of the disk, then the hole (shifted to
   where it is now), then the near side of the disk in front. Bright streaks
   flow round the disk and the ring (faster nearer the hole); `spin` speeds
   them up (the dive into the hole); `boost` (a torn star feeding it, a
   heartbeat) and `glow` (a gravity surge) brighten it a step. */
function paintDisk(ctx: CanvasRenderingContext2D, time: number, spin: number, glow = 0, boost = 0): void {
  const { near, far } = mapDisk()
  const sphere = mapSphere()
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
  px.fill(0)
  const twoPi = Math.PI * 2
  const top = HEAT.length - 1
  const lift = boost > 0.3 ? 1 : 0
  const surge = glow > 0.5 ? 1 : 0
  const colour = (s: Spot): number => {
    if (s.kind === 2) return black
    let idx = s.idx
    if (idx > 0 && s.kind !== 3) {
      // Streaks of brighter gas flowing round.
      const count = s.kind === 4 ? 5 : 7
      const phase = ((s.ang - s.spin * time * spin) / twoPi) * count + s.seed
      if ((((phase % 1) + 1) % 1) < 0.12) idx += 1
      idx += lift
      if (s.kind === 4) idx += surge
    }
    // Nothing there: whatever is behind shows through.
    if (idx <= 0) return 0
    return pal[s.row * HEAT.length + Math.min(top, idx)]
  }
  for (const s of far) {
    const c = colour(s)
    if (c) px[s.at] = c
  }
  const move = shiftY * W + shiftX
  for (const s of sphere) {
    const x = (s.at % W) + shiftX
    const y = ((s.at / W) | 0) + shiftY
    if (x < 0 || x >= W || y < 16 || y >= H - 16) continue
    const c = colour(s)
    if (c) px[s.at + move] = c
  }
  for (const s of near) {
    const c = colour(s)
    if (c) px[s.at] = c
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
      const cloud = Math.max(0, n - 0.38) * 2.6 * where
      const dust = Math.max(0, 0.38 - n) * 1.6 * where
      const hue = noise(x + 300, y + 200)
      const i = (y * W + x) * 4
      // Here and there the clouds turn teal, the opposite of the disk's
      // orange, so its glow stands out.
      const tealN = noise(x + 700, y + 90)
      const teal = Math.max(0, Math.min(1, (tealN - 0.46) * 5))
      const r = (90 + 120 * hue) * (1 - teal) + 30 * teal
      const gg = (30 + 40 * (1 - hue)) * (1 - teal) + 170 * teal
      const b = (170 + 60 * (1 - hue)) * (1 - teal) + 190 * teal
      img.data[i] = Math.min(255, img.data[i] * (1 - dust) + r * cloud * 0.85)
      img.data[i + 1] = Math.min(255, img.data[i + 1] * (1 - dust) + gg * cloud * 0.85)
      img.data[i + 2] = Math.min(255, img.data[i + 2] * (1 - dust) + b * cloud * 0.85)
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
    const c = rnd() < 0.3 ? "#9ecbff" : rnd() < 0.12 ? "#8ff0f0" : rnd() < 0.1 ? "#c080ff" : rnd() < 0.08 ? "#fff0a0" : "#f4f4f4"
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
    if (out2 > holeDark() + 1.5 && b < ein * 2.2) {
      ctx.globalAlpha = s.b * 0.35
      ctx.fillStyle = s.c
      ctx.fillRect(Math.round(CX - ux * out2), Math.round(CY - uy * out2), 1, 1)
    }
  }
  ctx.globalAlpha = 1
}

/* The whole black hole scene for this moment. `rush` (1 normal, more as the
   ship dives in) speeds the gas and the stars. */
export function paintBlackHole(ctx: CanvasRenderingContext2D, time: number, rush = 1, glow = 0, tear = -1, tearSide = 1, alive = false): void {
  const s = paintSky()
  if (s) ctx.drawImage(s, 0, 0)
  const beat = heartbeat(time)
  // The stars' light bends round the hole wherever it is now, and the glows
  // round the dark move with it; the disk and its wide glow stay put.
  ctx.save()
  ctx.translate(shiftX, shiftY)
  paintStars(ctx, time, 2.2 * rush)
  ctx.restore()
  if (alive) paintHoleBehind(ctx, time)
  paintHalo(ctx, beat)
  ctx.save()
  ctx.translate(shiftX, shiftY)
  paintRingGlow(ctx, beat)
  // A gravity surge: violet light swelling round the dark (under the disk,
  // so the dark stays black).
  if (glow > 0.02) {
    ctx.globalCompositeOperation = "lighter"
    const d = holeDark()
    const g = ctx.createRadialGradient(CX, CY, d, CX, CY, d + 22)
    g.addColorStop(0, `rgba(190, 150, 255, ${0.55 * glow})`)
    g.addColorStop(1, "rgba(120, 80, 255, 0)")
    ctx.fillStyle = g
    ctx.fillRect(CX - d - 22, CY - d - 22, (d + 22) * 2, (d + 22) * 2)
  }
  ctx.restore()
  // A star being torn apart: the disk flares as its gas pours in, and its
  // ribbon of gas winds in front.
  const boost = tear >= 0 ? tearBoost(tear) : 0
  paintDisk(ctx, time, rush, glow, boost + beat * 0.35)
  if (tear >= 0) paintTear(ctx, tear, tearSide)
  if (alive) paintHoleFront(ctx, time)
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
  const g = ctx.createRadialGradient(0, 0, holeDark(), 0, 0, reach)
  g.addColorStop(0, `rgba(255, 150, 70, ${0.18 + 0.1 * beat})`)
  g.addColorStop(0.35, `rgba(220, 70, 40, ${0.07 + 0.05 * beat})`)
  g.addColorStop(1, "rgba(120, 20, 60, 0)")
  ctx.fillStyle = g
  ctx.fillRect(-reach, -reach, reach * 2, reach * 2)
  ctx.restore()
}

/* A soft warm glow just outside the ring of light round the dark, so the
   ring seems to shine. (The dark and the disk are drawn over its middle.) */
function paintRingGlow(ctx: CanvasRenderingContext2D, beat: number): void {
  const d = holeDark()
  const reach = d + 16 * scale
  ctx.save()
  ctx.globalCompositeOperation = "lighter"
  const g = ctx.createRadialGradient(CX, CY, d, CX, CY, reach)
  g.addColorStop(0, `rgba(255, 200, 120, ${0.32 + 0.1 * beat})`)
  g.addColorStop(0.35, `rgba(255, 140, 60, ${0.14 + 0.05 * beat})`)
  g.addColorStop(1, "rgba(255, 90, 30, 0)")
  ctx.fillStyle = g
  ctx.fillRect(CX - reach, CY - reach, reach * 2, reach * 2)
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

// The radius of the dark, as it is drawn now (with its heartbeat swell).
export function holeDark(): number {
  return DARK * scale + swell
}

/* Sets how the hole moves this moment: how many pixels the dark swells, and
   how far the whole hole is shifted from its place. */
export function setHoleMotion(dx: number, dy: number, grow: number): void {
  shiftX = Math.round(dx)
  shiftY = Math.round(dy)
  swell = Math.max(0, Math.round(grow))
}

// Where the middle of the hole is on screen now.
export function holeX(): number {
  return CX + shiftX
}
export function holeY(): number {
  return CY + shiftY
}

// Where the outer part of the disk is on one side (-1 left, 1 right), on
// screen. (Once the hole has grown, its disk runs off the screen's sides:
// then the point is kept just inside the edge.)
export function diskEnd(side: number): { x: number; y: number } {
  return lean(side * Math.min(62 * scale, 66), 0)
}

/* A star torn apart by the hole (k from 0 to 1 over its life): it falls in
   from one side, stretching as it comes; past a point the hole's pull tears
   it into a long ribbon of glowing gas that winds round the hole and pours
   into the dark, its head white-hot, its tail cooling to red. Returns how
   much it brightens the disk as the gas pours in. */
function paintTear(ctx: CanvasRenderingContext2D, k: number, side: number): void {
  const s = scale
  const dark = holeDark()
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
    paintSky()
  } catch {
    /* built when first drawn instead */
  }
}

/* The timings of the black hole's events, so the sounds keep in step with
   the pictures: wreckage swallowed, a comet slingshotting round, a ripple of
   gravity, a jet firing, a flare on the disk. Not every one happens: the
   closer the ship has fallen (the bigger the hole), the more of them do. */
export const HOLE_EVENTS = { wreck: 6, wreckFor: 5, comet: 15, cometFor: 6, ripple: 12.7, jet: 9.3, flare: 2.3 }

// How hard the hole pulls now: 0 on stage 6, 1 on stage 10.
export function holePull(): number {
  return Math.max(0, Math.min(1, (scale - 1.3) / 0.55))
}

// A repeatable random number from 0 to 1.
function rnd(a: number, b: number, seed: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7 + seed * 74.7) * 43758.5453
  return v - Math.floor(v)
}

// Whether event number `n` of a kind happens (more often the harder it pulls).
export function holeEventOn(seed: number, n: number): boolean {
  return rnd(n, 7, seed) < 0.45 + 0.55 * holePull()
}

function glowAt(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgbText: string, a: number): void {
  if (a <= 0.01 || r <= 0.5) return
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(${rgbText}, ${a})`)
  g.addColorStop(1, `rgba(${rgbText}, 0)`)
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

// The companion star, off in the corner, and the gas pulled off it.
const STAR = { x: 146, y: 24 }

/* Behind the disk (the dark and the disk's near side pass in front):
   - the companion star, its gas pulled off in a glowing stream that curls
     round into the disk, nearer and brighter the closer the ship falls;
   - wreckage (broken hulls and rocks) spiralling in, faster and faster,
     stretching out long and thin, glowing red then white-hot, and gone
     into the dark in a flash;
   - now and then a comet swinging round the hole and slingshotting away. */
function paintHoleBehind(ctx: CanvasRenderingContext2D, time: number): void {
  const s = scale
  const pull = holePull()
  const hx = CX + shiftX
  const hy = CY + shiftY
  // The companion star.
  {
    const sx = STAR.x - pull * 6
    const sy = STAR.y + pull * 4
    const r = 3 + pull * 2
    glowAt(ctx, sx, sy, 14 + pull * 6, "140, 190, 255", 0.35 + pull * 0.2)
    glowAt(ctx, sx, sy, r + 1, "230, 240, 255", 0.9)
    // Its gas, streaming off towards the hole and curling into the disk.
    const end = lean(Math.cos(-0.7) * R_OUT * s * 0.8, Math.sin(-0.7) * R_OUT * s * 0.8 * TILT)
    const cx1 = (sx + end.x) / 2 + 6
    const cy1 = Math.min(sy, end.y) + 30
    ctx.save()
    ctx.globalCompositeOperation = "lighter"
    for (let j = 0; j < 50; j++) {
      const f = (j / 50 + time * 0.07) % 1
      const u = 1 - f
      const x = u * u * sx + 2 * u * f * cx1 + f * f * end.x
      const y = u * u * sy + 2 * u * f * cy1 + f * f * end.y
      ctx.globalAlpha = 0.55 * (0.6 + 0.4 * Math.sin(j * 1.3 + time * 3)) * Math.min(1, f * 8)
      ctx.fillStyle = f < 0.5 ? "#9ac8ff" : "#ffb070"
      ctx.fillRect(Math.round(x), Math.round(y), 2, 1)
      ctx.fillRect(Math.round(x), Math.round(y) + 1, 1, 1)
    }
    ctx.restore()
    ctx.globalAlpha = 1
  }
  // Wreckage spiralling in.
  for (let back = 0; back < 2; back++) {
    const n = Math.floor(time / HOLE_EVENTS.wreck) - back
    const e = time - n * HOLE_EVENTS.wreck
    if (e > HOLE_EVENTS.wreckFor || !holeEventOn(801, n)) continue
    const f = e / HOLE_EVENTS.wreckFor
    // In from far out, faster as it falls (its angle sweeps quicker near).
    const r = (100 - 82 * f * f) * s
    const a0 = rnd(n, 1, 802) * Math.PI * 2
    const a = a0 + (f * 2 + f * f * f * 6) * (rnd(n, 2, 802) < 0.5 ? 1 : -1)
    const p = lean(Math.cos(a) * r, Math.sin(a) * r * 0.5)
    const x = p.x + shiftX * f
    const y = p.y + shiftY * f
    if (r < holeDark() + 3) continue
    // Stretched along its path, more and more as it nears.
    const stretch = 1 + f * f * 9
    const da = 0.05
    const q = lean(Math.cos(a - da) * r, Math.sin(a - da) * r * 0.5)
    const dx = x - q.x
    const dy = y - q.y
    const len = Math.hypot(dx, dy) || 1
    const ux = dx / len
    const uy = dy / len
    const hot = Math.max(0, f - 0.45) / 0.55
    const ship = n % 2 === 0
    for (let k = 0; k < Math.round(3 * stretch); k++) {
      const t = k / (3 * stretch)
      ctx.fillStyle = hot > 0.6 ? (t < 0.3 ? "#ffffff" : "#ffd080") : hot > 0.2 ? (t < 0.4 ? "#ff9a40" : "#a03020") : ship ? "#8a94a8" : "#6a5a50"
      const thick = hot > 0.5 ? 1 : 2
      ctx.fillRect(Math.round(x - ux * k), Math.round(y - uy * k), thick, thick)
    }
    if (hot > 0) glowAt(ctx, x, y, 3 + hot * 4, "255, 160, 80", 0.5 * hot)
    if (ship && hot < 0.3) {
      // A glint off the hull, and a blinking light still on it.
      if (Math.floor(time * 3) % 2 === 0) {
        ctx.fillStyle = "#ff4040"
        ctx.fillRect(Math.round(x + uy), Math.round(y - ux), 1, 1)
      }
    }
  }
  // A flash as wreckage crosses into the dark.
  for (let back = 0; back < 2; back++) {
    const n = Math.floor(time / HOLE_EVENTS.wreck) - back
    const e = time - n * HOLE_EVENTS.wreck - HOLE_EVENTS.wreckFor
    if (e < 0 || e > 0.4 || !holeEventOn(801, n)) continue
    glowAt(ctx, hx, hy, holeDark() + 10, "255, 230, 200", 0.5 * (1 - e / 0.4))
  }
  // A comet slingshotting round.
  {
    const n = Math.floor(time / HOLE_EVENTS.comet)
    const e = time - n * HOLE_EVENTS.comet
    if (e < HOLE_EVENTS.cometFor && holeEventOn(803, n)) {
      const f = e / HOLE_EVENTS.cometFor
      const side = n % 2 === 0 ? 1 : -1
      // Round the hole on a wide swing: far, close past it, far again.
      const th = (f - 0.5) * 4.4 * side
      const peri = (34 + rnd(n, 1, 804) * 14) * s
      const r = (peri * 2) / (1 + 1.25 * Math.cos(th))
      const base = -Math.PI / 2 + rnd(n, 2, 804) * 0.6
      const x = hx + Math.cos(base + th) * r
      const y = hy + Math.sin(base + th) * r * 0.8
      if (x > -20 && x < W + 20 && y > -20 && y < H + 20) {
        // Its tail streams away from the hole.
        const ox = x - hx
        const oy = y - hy
        const ol = Math.hypot(ox, oy) || 1
        for (let k = 0; k < 22; k++) {
          ctx.globalAlpha = (1 - k / 22) * 0.6
          ctx.fillStyle = k < 4 ? "#ffffff" : "#8ad8ff"
          ctx.fillRect(Math.round(x + (ox / ol) * k * 1.2 + Math.sin(k + time * 4) * 0.4), Math.round(y + (oy / ol) * k * 1.2), 1, 1)
        }
        ctx.globalAlpha = 1
        glowAt(ctx, x, y, 5, "200, 240, 255", 0.7)
      }
    }
  }
}

/* In front of the disk:
   - flares: bright magnetic arcs crackling up off the swirling gas;
   - a jet: a short burst of plasma shooting out from the hole's poles, up
     and down, faint and quick;
   - a ripple of gravity rolling out from the hole across the stars. */
function paintHoleFront(ctx: CanvasRenderingContext2D, time: number): void {
  const s = scale
  const hx = CX + shiftX
  const hy = CY + shiftY
  ctx.save()
  ctx.globalCompositeOperation = "lighter"
  // Flares.
  for (let back = 0; back < 2; back++) {
    const n = Math.floor(time / HOLE_EVENTS.flare) - back
    const e = time - n * HOLE_EVENTS.flare
    if (e > 0.6 || !holeEventOn(805, n)) continue
    const a = rnd(n, 1, 806) * Math.PI * 2
    const r = (R_IN + 6 + rnd(n, 2, 806) * (R_OUT - R_IN - 20)) * s
    const p = lean(Math.cos(a) * r, Math.sin(a) * r * TILT)
    const k = e < 0.1 ? 1 : 1 - (e - 0.1) / 0.5
    glowAt(ctx, p.x, p.y, 8, "255, 220, 160", 0.5 * k)
    // A looping arc of light rising off the gas and back down.
    ctx.strokeStyle = `rgba(255, 240, 210, ${0.8 * k})`
    ctx.lineWidth = 1
    ctx.beginPath()
    const w = 5 + rnd(n, 3, 806) * 5
    ctx.moveTo(p.x - w, p.y)
    ctx.quadraticCurveTo(p.x, p.y - 6 - w * 0.6 - (1 - k) * 4, p.x + w, p.y)
    ctx.stroke()
  }
  // A jet.
  {
    const n = Math.floor(time / HOLE_EVENTS.jet)
    const e = time - n * HOLE_EVENTS.jet
    if (e < 0.9 && holeEventOn(807, n)) {
      const k = Math.sin((e / 0.9) * Math.PI)
      const len = (14 + 16 * k) * s
      for (const dir of [-1, 1]) {
        // Soft puffs of plasma, blue-white near the hole, fading out.
        for (let j = 0; j < len; j += 3) {
          const f = j / len
          const p = lean(0, dir * (holeDark() + j))
          const wob = Math.sin(j * 0.5 - time * 30) * f * 1.5
          glowAt(ctx, p.x + shiftX + wob, p.y + shiftY, 3 + f * 5, f < 0.3 ? "220, 230, 255" : "130, 150, 255", (1 - f) * 0.5 * k)
        }
      }
    }
  }
  // A ripple of gravity.
  {
    const n = Math.floor(time / HOLE_EVENTS.ripple)
    const e = time - n * HOLE_EVENTS.ripple
    if (e < 2.2 && holeEventOn(808, n)) {
      const k = e / 2.2
      const r = holeDark() + k * 130
      ctx.strokeStyle = `rgba(200, 180, 255, ${0.3 * (1 - k)})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(hx, hy, r, r * 0.8, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.2 * (1 - k)})`
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.ellipse(hx, hy, r - 3, (r - 3) * 0.8, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
  ctx.restore()
}
