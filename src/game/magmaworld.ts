import { H, W } from "./engine-parts/shared"
import { type RGB, canvas, dither, lazyRecord, fbm, hash, muteLane, noise, put, rgb, scrollStrip } from "./atmosphere"
import { paintMagmaLife } from "./worlds"

/* World 6, MAGMA RIFT (stages 26 to 30): deeper into the heat each stage as
   the power source charges.
     26: the ash storm: the volcanic planet (the world's picture) under
         drifting ash, lit orange from below, lightning flickering in it.
     27: the lava fields: low over a cracked black crust, the cracks glowing,
         rivers of lava winding between the plates, smoking vents.
     28: the rift: down a vast canyon, cliffs on both sides banded in rock,
         lavafalls pouring down them into the lava river below.
     29: the magma chambers: inside the volcano, glossy black obsidian with
         glowing crystal veins, bubbling magma pools, dark but for their light.
     30: the Titan's forge: a molten sea at the planet's heart, plates of
         crust drifting on it.
   Each place is a strip painted once in hard pixels, wrapping top to
   bottom and streaming down past the ship, with live touches over it. Down
   the middle, where the enemies fly, everything is kept dim. */

const STRIP = 192
const wrapY = (y: number) => ((Math.round(y) % STRIP) + STRIP) % STRIP

type Spot = { x: number; y: number; r: number }
type Scene = { strip: HTMLCanvasElement | null; spots: Spot[] }

function make(paint: (img: ImageData, spots: Spot[]) => void, lane: number): Scene {
  const c = canvas(W, STRIP)
  const g = c?.getContext("2d")
  const spots: Spot[] = []
  if (!c || !g) return { strip: null, spots }
  const img = g.createImageData(W, STRIP)
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255
  paint(img, spots)
  if (lane > 0) muteLane(img, lane, 0, STRIP)
  g.putImageData(img, 0, 0)
  return { strip: c, spots }
}

// Picks one of `tones` (dark to light) for a level from 0 to 1, dithered.
function band(tones: RGB[], v: number, x: number, y: number): RGB {
  const f = Math.max(0, Math.min(0.999, v)) * tones.length + dither(((x % 64) + 64) % 64, ((y % 64) + 64) % 64) - 0.5
  return tones[Math.max(0, Math.min(tones.length - 1, Math.floor(f)))] ?? tones[0]!
}

// Glowing lava, from crusted dark red to white-hot yellow.
const LAVA = ["#5a0c04", "#a01e06", "#e04a0a", "#ff8a1a", "#ffd060", "#fff4c0"].map(rgb)
// The dark skin on a molten sea.
const SKIN = ["#2a0604", "#3e0a04", "#561004", "#701806"].map(rgb)
// Black basalt crust.
const CRUST = ["#0e0a0c", "#1a1214", "#2a1e1e", "#3c2c28", "#56403a"].map(rgb)

/* 27: the lava fields: plates of black crust, their edges lit by the glow
   of the cracks between them; rivers of lava winding down; vents. */
function lavaFields(): Scene {
  return make((img, spots) => {
    const pts: [number, number][] = []
    for (let gy = 0; gy < 6; gy++) for (let gx = 0; gx < 6; gx++) pts.push([gx * 30 + hash(gx, gy, 301) * 26, gy * 32 + hash(gx, gy, 302) * 28])
    for (let y = 0; y < STRIP; y++) {
      for (let x = 0; x < W; x++) {
        let d1 = 1e9
        let d2 = 1e9
        for (const [px, py] of pts) {
          for (const off of [-STRIP, 0, STRIP]) {
            const d = Math.hypot(x - px, y - (py + off))
            if (d < d1) {
              d2 = d1
              d1 = d
            } else if (d < d2) d2 = d
          }
        }
        const gap = d2 - d1
        // Two rivers of lava winding down the sides.
        const riverL = Math.abs(x - (30 + Math.sin((y / STRIP) * Math.PI * 2) * 16 + Math.sin((y / STRIP) * Math.PI * 6) * 4))
        const riverR = Math.abs(x - (W - 28 + Math.sin((y / STRIP) * Math.PI * 4 + 1) * 12))
        const river = Math.min(riverL, riverR)
        let c: RGB
        if (river < 5) {
          // The river: hottest in the middle, skins of crust floating on it.
          const skin = fbm(x / 4, y / 6, 303, 40, 32) > 0.62
          c = skin ? CRUST[2]! : band(LAVA, 0.95 - river / 6, x, y)
        } else if (gap < 1.1) c = band(LAVA, 0.7 + fbm(x / 6, y / 6, 304, 27, 32) * 0.35, x, y)
        else if (gap < 2.2) c = band(LAVA, 0.15 + (2.2 - gap) * 0.25, x, y)
        else {
          // The crust: black and rough, its edges warmed by the glow.
          const rough = fbm(x / 5, y / 4, 305, 32, 48)
          const warm = Math.max(0, 1 - (gap - 2.2) / 4) * 0.3 + Math.max(0, 1 - (river - 5) / 5) * 0.25
          c = band(CRUST, rough * 0.45 + warm, x, y)
          if (warm > 0.22 && dither(x % 4, y % 4) < (warm - 0.22) * 0.8) c = rgb("#5a200c")
        }
        put(img, x, y, c)
        if (gap < 1.4 && hash(x, y, 306) > 0.985) spots.push({ x, y, r: 1 })
      }
    }
    // Vents: dark mouths ringed with glowing rock.
    for (let i = 0; i < 6; i++) {
      const cx = i % 2 ? W - 8 - hash(i, 1, 307) * 22 : 8 + hash(i, 1, 307) * 22
      const cy = hash(i, 2, 307) * STRIP
      for (let yy = -4; yy <= 4; yy++) {
        for (let xx = -5; xx <= 5; xx++) {
          const d = Math.hypot(xx, yy * 1.3)
          if (d > 5) continue
          put(img, Math.round(cx + xx), wrapY(cy + yy), d < 2.5 ? rgb("#040202") : d < 3.6 ? rgb("#c03a08") : rgb("#3c2420"))
        }
      }
      spots.push({ x: Math.round(cx), y: Math.round(cy), r: 4 })
    }
  }, 110)
}

/* 28: the rift: cliffs rising on both sides, banded with layers of rock,
   their inner faces lit orange from the lava below; lavafalls pouring down
   them; the canyon floor dark, the lava river glowing down its middle. */
const LEFT_WALL = (y: number) => 40 + Math.sin((y / STRIP) * Math.PI * 2) * 7 + Math.sin((y / STRIP) * Math.PI * 6 + 1) * 3
const RIGHT_WALL = (y: number) => W - 40 + Math.sin((y / STRIP) * Math.PI * 4 + 2) * 7
const FALLS = [14, 64, 118, 170]
function rift(): Scene {
  return make((img, spots) => {
    const rock = ["#1a0e10", "#2c1814", "#44241a", "#62341e", "#8a4a22", "#c06a2a"].map(rgb)
    const floor = ["#040202", "#0a0606", "#160c0a", "#2a140a"].map(rgb)
    const plateau = ["#2a2426", "#3c3434", "#524644", "#6a5a54"].map(rgb)
    for (let y = 0; y < STRIP; y++) {
      const lw = LEFT_WALL(y)
      const rw = RIGHT_WALL(y)
      for (let x = 0; x < W; x++) {
        let c: RGB
        if (x < lw || x > rw) {
          // The plateau above (dark, rough), then the cliff face dropping to
          // the canyon: layers of rock running along it, lit hotter and
          // hotter by the lava toward its foot.
          const inner = x < lw ? lw - x : x - rw
          const FACE = 16
          if (inner > FACE) {
            // The plateau: ashen rock, lit from above.
            c = band(plateau, fbm(x / 6, y / 6, 314, 27, 32) * 0.8, x, y)
            if (inner < FACE + 1.5) c = rgb("#a08070")
          } else {
            const depth = 1 - inner / FACE
            const strata = 0.5 + 0.5 * Math.sin(inner * 1.6 + fbm(x / 10, y / 12, 311, 16, 16) * 4)
            c = band(rock, 0.25 + depth * 0.6 + strata * 0.15, x, y)
            if (Math.floor(inner + fbm(x / 6, y / 4, 315, 27, 48) * 2) % 4 === 0) c = band(rock, 0.15 + depth * 0.4, x, y)
          }
          if (inner < 1.2) c = rgb("#ffb050")
        } else {
          // The canyon floor, and the lava river winding down its middle.
          const mid = (lw + rw) / 2 + Math.sin((y / STRIP) * Math.PI * 2 + 0.5) * 10
          const d = Math.abs(x - mid)
          if (d < 6) c = band(LAVA, 1 - d / 7 - (fbm(x / 4, y / 6, 312, 40, 32) > 0.65 ? 0.4 : 0), x, y)
          else {
            // The canyon floor, deep in shadow, glowing only near the river.
            const glow = Math.max(0, 1 - (d - 6) / 12)
            c = band(floor, fbm(x / 6, y / 6, 313, 27, 32) * 0.3 + glow * 0.75, x, y)
          }
        }
        put(img, x, y, c)
      }
    }
    // Lavafalls: pouring off the cliff tops down their faces into the
    // canyon, widening as they fall, steam at the bottom.
    for (const [i, fy] of FALLS.entries()) {
      const left = i % 2 === 0
      for (let s = 0; s < 22; s++) {
        const y = fy + s
        const edge = left ? LEFT_WALL(y) : RIGHT_WALL(y)
        const w = 1 + Math.floor(s / 7)
        for (let k = -w; k <= w; k++) {
          const x = Math.round((left ? edge - 12 + s * 0.55 : edge + 12 - s * 0.55) + k)
          put(img, x, wrapY(y), band(LAVA, 0.9 - Math.abs(k) * 0.2, x, y))
        }
      }
      spots.push({ x: Math.round(left ? LEFT_WALL(fy) - 12 : RIGHT_WALL(fy) + 12), y: fy, r: 22 })
    }
  }, 110)
}

/* 29: the magma chambers: glossy black obsidian, faceted, with veins of
   glowing crystal running through it; pools of magma, each lighting the
   rock round it; dark beyond their light. */
function chambers(): Scene {
  return make((img, spots) => {
    const obsidian = ["#050308", "#0c0812", "#16101e", "#221a30", "#3a2e4e", "#6a5a8a"].map(rgb)
    const pools = [
      [26, 30, 9],
      [132, 70, 11],
      [36, 112, 8],
      [124, 160, 9],
      [80, 186, 6],
    ]
    const cells: [number, number, number][] = []
    for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 7; gx++) cells.push([gx * 24 + hash(gx, gy, 321) * 20, gy * 24 + hash(gx, gy, 325) * 20, hash(gx, gy, 326)])
    const nearest = (x: number, y: number) => {
      let best = 1e9
      let next = 1e9
      let tone = 0
      for (const [cx, cy, t] of cells) {
        for (const off of [-STRIP, 0, STRIP]) {
          const d = Math.hypot(x - cx, y - (cy + off))
          if (d < best) {
            next = best
            best = d
            tone = t
          } else if (d < next) next = d
        }
      }
      return { gap: next - best, tone }
    }
    for (let y = 0; y < STRIP; y++) {
      for (let x = 0; x < W; x++) {
        // Facets: flat planes of glassy rock, each its own shade, a sharp
        // glint along their edges.
        const { gap, tone } = nearest(x, y)
        const edge = gap < 1
        let v = 0.1 + tone * 0.25
        // Light from the nearest pool.
        let light = 0
        for (const [px = 0, py = 0, pr = 1] of pools) {
          const dy = Math.min(Math.abs(y - py), STRIP - Math.abs(y - py))
          const d = Math.hypot(x - px, dy)
          light = Math.max(light, Math.max(0, 1 - (d - pr) / 30))
        }
        v += light * 0.35
        let c = band(obsidian, v, x, y)
        if (edge) c = light > 0.3 ? rgb("#ff9a4a") : rgb("#6a5a8a")
        if (edge && light < 0.3) c = rgb("#3a2e4e")
        put(img, x, y, c)
      }
    }
    // Veins of glowing crystal, wandering through the rock.
    for (let i = 0; i < 9; i++) {
      let x = i % 2 ? W - 6 - hash(i, 1, 322) * 34 : 6 + hash(i, 1, 322) * 34
      let y = hash(i, 2, 322) * STRIP
      let a = Math.PI / 2 + (hash(i, 3, 322) - 0.5)
      const col = i % 3 === 0 ? rgb("#ff60c0") : rgb("#ffa040")
      for (let s = 0; s < 40; s++) {
        a += (hash(i, s, 323) - 0.5) * 0.7
        x += Math.cos(a)
        y += Math.sin(a)
        put(img, Math.round(x), wrapY(y), col)
        if (s % 5 === 0) spots.push({ x: Math.round(x), y: wrapY(y), r: 1 })
      }
    }
    // The pools: magma, hottest at the heart, a rim of cooled crust.
    for (const [px = 0, py = 0, pr = 1] of pools) {
      for (let yy = -pr - 2; yy <= pr + 2; yy++) {
        for (let xx = -pr - 2; xx <= pr + 2; xx++) {
          const d = Math.hypot(xx, yy * 1.2) / (1 + (fbm(xx / 3 + px, yy / 3, 324, 99, 99) - 0.5) * 0.4)
          if (d > pr + 1.5) continue
          const c = d > pr ? rgb("#2a1210") : band(LAVA, 1 - d / (pr + 2), xx + 40, yy + 40)
          put(img, Math.round(px + xx), wrapY(py + yy), c)
        }
      }
      spots.push({ x: px, y: py, r: pr })
    }
  }, 100)
}

/* 30: the Titan's forge, at the planet's heart: a molten sea between walls
   of basalt columns (their six-sided tops seen from above, each lit on one
   side, molten veins in the cracks between them, shadows thrown on the
   lava), islands of columns standing in it, its dark skin cracked by bright
   currents, plates of crust riding on it, and rings of brighter lava where
   the heat wells up. */
const SHORE_L = (y: number) => 26 + Math.sin((y / STRIP) * Math.PI * 2) * 6 + Math.sin((y / STRIP) * Math.PI * 6 + 2) * 3
const SHORE_R = (y: number) => W - 26 + Math.sin((y / STRIP) * Math.PI * 4 + 1) * 6
// Islands of columns standing in the sea: x, y, size.
const ISLES: [number, number, number][] = [
  [52, 40, 9],
  [112, 118, 11],
  [44, 160, 7],
]
function forge(): Scene {
  return make((img, spots) => {
    // The sea.
    for (let y = 0; y < STRIP; y++) {
      for (let x = 0; x < W; x++) {
        const flow = noise(x / 34, y / 32, 331, 5, 6) * 0.8 + noise(x / 12, y / 12, 337, 14, 16) * 0.2
        const current = Math.abs(Math.sin(flow * 9 + x * 0.02))
        if (current < 0.13) put(img, x, y, band(LAVA, 0.95 - current * 4, x, y))
        else put(img, x, y, band(SKIN, fbm(x / 30, y / 24, 336, 6, 8) * 1.2 - 0.1, x, y))
      }
    }
    // Wells: rings of brighter lava where the heat comes up from below.
    const wells: [number, number][] = [
      [84, 76],
      [70, 150],
      [120, 22],
    ]
    for (const [wx, wy] of wells) {
      for (let yy = -12; yy <= 12; yy++) {
        for (let xx = -16; xx <= 16; xx++) {
          const d = Math.hypot(xx, yy * 1.3)
          if (d > 15) continue
          const ring = Math.abs(Math.sin(d * 0.7))
          if (d < 3) put(img, wx + xx, wrapY(wy + yy), LAVA[5]!)
          else if (ring < 0.25) put(img, wx + xx, wrapY(wy + yy), band(LAVA, 0.85 - d / 30, xx + 40, yy + 40))
        }
      }
      spots.push({ x: wx, y: wy, r: 5 })
    }
    // Crust plates riding on it.
    for (let i = 0; i < 10; i++) {
      const cx = 40 + hash(i, 1, 332) * 80
      const cy = hash(i, 2, 332) * STRIP
      const r = 3 + hash(i, 3, 332) * 6
      for (let yy = -r - 1; yy <= r + 1; yy++) {
        for (let xx = -r - 2; xx <= r + 2; xx++) {
          const a = Math.atan2(yy, xx)
          const e = r * (0.7 + 0.4 * fbm(a + 4, i, 333, 99, 99))
          const d = Math.hypot(xx * 0.8, yy)
          if (d > e + 1) continue
          const c = d > e ? rgb("#ffb040") : band(CRUST, 0.3 + fbm((cx + xx) / 3, (cy + yy) / 3, 334, 99, 99) * 0.6, xx + 40, yy + 40)
          put(img, Math.round(cx + xx), wrapY(cy + yy), c)
        }
      }
    }
    // Basalt columns: six-sided tops packed together, on the shores and the
    // islands. Their shadows first (down and to the right), then the tops.
    const col = ["#120c0e", "#1e1618", "#2c2224", "#3e3232", "#564844"].map(rgb)
    const cols: [number, number, number][] = []
    const R = 7
    for (let gy = 0; gy < STRIP / (R * 1.5); gy++) {
      for (let gx = 0; gx < W / (R * 1.74) + 1; gx++) {
        const x = gx * R * 1.74 + (gy % 2 ? R * 0.87 : 0)
        const y = gy * R * 1.5
        const onShore = x < SHORE_L(y) || x > SHORE_R(y)
        const onIsle = ISLES.some(([ix, iy, ir]) => Math.hypot(x - ix, Math.min(Math.abs(y - iy), STRIP - Math.abs(y - iy))) < ir)
        if (onShore || onIsle) cols.push([x, y, hash(gx, gy, 338)])
      }
    }
    const hexIn = (dx: number, dy: number, r: number) => {
      const ax = Math.abs(dx)
      const ay = Math.abs(dy)
      return ay <= r * 0.87 && ax * 0.87 + ay * 0.5 <= r * 0.87
    }
    for (const [x, y] of cols) {
      for (let yy = -R; yy <= R; yy++) {
        for (let xx = -R; xx <= R; xx++) {
          if (!hexIn(xx, yy, R)) continue
          const px = Math.round(x + xx + 3)
          const py = wrapY(y + yy + 3)
          if (px < 0 || px >= W) continue
          const o = (py * W + px) * 4
          img.data[o] = Math.round((img.data[o] ?? 0) * 0.35)
          img.data[o + 1] = Math.round((img.data[o + 1] ?? 0) * 0.3)
          img.data[o + 2] = Math.round((img.data[o + 2] ?? 0) * 0.3)
        }
      }
    }
    for (const [x, y, h] of cols) {
      // Each column a little higher or lower: its top lighter or darker.
      const lift = 0.1 + h * 0.55
      for (let yy = -R; yy <= R; yy++) {
        for (let xx = -R; xx <= R; xx++) {
          if (!hexIn(xx, yy, R)) continue
          const edge = !hexIn(xx + Math.sign(xx || 1), yy + Math.sign(yy || 1), R) || !hexIn(xx - Math.sign(xx || 1), yy - Math.sign(yy || 1), R)
          let c: RGB
          if (edge) {
            // The crack round each column, molten, glowing.
            // (Dark, but molten in a few.)
            c = h > 0.86 ? rgb("#ff7a20") : h > 0.7 ? rgb("#5a1806") : rgb("#080506")
          } else {
            const lit = (-xx - yy) / (R * 2)
            c = band(col, lift + lit * 0.25, Math.round(x + xx), Math.round(y + yy))
          }
          put(img, Math.round(x + xx), wrapY(y + yy), c)
        }
      }
    }
    // Where the shores meet the sea: a bright line of lava lapping at them.
    for (let y = 0; y < STRIP; y++) {
      put(img, Math.round(SHORE_L(y)) + 1, y, rgb("#ffd060"))
      put(img, Math.round(SHORE_R(y)) - 1, y, rgb("#ffd060"))
    }
    for (let i = 0; i < 30; i++) spots.push({ x: Math.round(hash(i, 4, 335) * W), y: Math.round(hash(i, 5, 335) * STRIP), r: 1 })
  }, 70)
}

/* The forge alive (30): the heart of the planet beating below, a wave of
   brighter heat sweeping over the sea; bubbles of lava swelling and
   bursting; spouts of lava leaping by the shores; heat shimmer. */
function paintForge(ctx: CanvasRenderingContext2D, time: number): void {
  // The heartbeat: a ring of heat spreading out from the middle.
  const beat = (time % 3.2) / 3.2
  const r = 10 + beat * 150
  const g = ctx.createRadialGradient(W / 2, H * 0.55, Math.max(1, r - 18), W / 2, H * 0.55, r)
  g.addColorStop(0, "rgba(255, 140, 40, 0)")
  g.addColorStop(0.7, `rgba(255, 160, 60, ${0.14 * (1 - beat)})`)
  g.addColorStop(1, "rgba(255, 140, 40, 0)")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  // Bubbles swelling and bursting on the sea.
  for (let i = 0; i < 7; i++) {
    const cycle = 2.4 + (i % 3) * 0.6
    const p = ((time + i * 0.71) % cycle) / cycle
    const n = Math.floor((time + i * 0.71) / cycle)
    const x = Math.round(36 + hash(n, i, 371) * 88)
    const y = Math.round(20 + hash(n, i, 372) * 150)
    if (p < 0.7) {
      // A round dome of lava swelling up: dark rim, bright top, a shine.
      const rad = 1.5 + (p / 0.7) * 3
      const R = Math.ceil(rad)
      for (let yy = -R; yy <= R; yy++) {
        const ww = Math.round(Math.sqrt(Math.max(0, rad * rad - yy * yy)))
        if (ww <= 0 && Math.abs(yy) > rad - 0.5) continue
        ctx.fillStyle = "#c03a08"
        ctx.fillRect(x - ww, y + yy, ww * 2 + 1, 1)
        ctx.fillStyle = yy < 0 ? "#ffd060" : "#ff8a2a"
        if (ww > 0) ctx.fillRect(x - ww + 1, y + yy, ww * 2 - 1, 1)
      }
      ctx.fillStyle = "#fff4c0"
      ctx.fillRect(x - Math.floor(rad / 2), y - Math.floor(rad / 2), 1, 1)
    } else {
      const k = (p - 0.7) / 0.3
      ctx.globalAlpha = 1 - k
      ctx.strokeStyle = "#ffb040"
      ctx.beginPath()
      ctx.ellipse(x, y, 3 + k * 8, (3 + k * 8) * 0.6, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = "#fff4c0"
      for (let d = 0; d < 5; d++) {
        const a = d * 1.26 + n
        ctx.fillRect(Math.round(x + Math.cos(a) * (2 + k * 7)), Math.round(y + Math.sin(a) * (2 + k * 7) * 0.6 - k * 5 + k * k * 8), 1, 1)
      }
      ctx.globalAlpha = 1
    }
  }
  // Spouts of lava leaping up by the shores.
  for (let i = 0; i < 2; i++) {
    const cycle = 3.7 + i
    const p = ((time + i * 1.9) % cycle) / cycle
    if (p > 0.35) continue
    const k = p / 0.35
    const n = Math.floor((time + i * 1.9) / cycle)
    const x = i === 0 ? 30 + hash(n, 1, 373) * 6 : W - 30 - hash(n, 1, 373) * 6
    const y = 40 + hash(n, 2, 373) * 110
    for (let d = 0; d < 8; d++) {
      const vx = (d - 3.5) * 5
      const px = x + vx * k
      const py = y - 30 * k + 40 * k * k + (d % 2) * 2
      ctx.fillStyle = d % 3 === 0 ? "#fff4c0" : "#ff8a2a"
      ctx.fillRect(Math.round(px), Math.round(py), 2, 2)
    }
  }
}
type Scenes = Record<27 | 28 | 29 | 30, Scene>
let scenes: Scenes | null = null
function prepare(): Scenes {
  if (!scenes) scenes = lazyRecord<Scenes>({ 27: lavaFields, 28: rift, 29: chambers, 30: forge })
  return scenes
}

// How fast each place streams by (pixels a second).
const SPEED: Record<number, number> = { 27: 14, 28: 20, 29: 10, 30: 6 }

/* The near layer: things passing close, faster than the ground, at the
   sides: plumes of smoke over the lava fields, rock ledges in the rift,
   spikes of obsidian in the chambers, crust plates on the molten sea. */
type Near = { img: HTMLCanvasElement | null; x: number; speed: number; gap: number }
let nears: Record<number, Near[]> | null = null
function sprite(w: number, h: number, paint: (img: ImageData) => void): HTMLCanvasElement | null {
  const c = canvas(w, h)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const img = g.createImageData(w, h)
  paint(img)
  g.putImageData(img, 0, 0)
  return c
}
function blob(w: number, h: number, seed: number, color: (k: number, x: number, y: number) => RGB | null, alpha = 255): HTMLCanvasElement | null {
  return sprite(w, h, (img) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = (x - w / 2) / (w / 2)
        const ny = (y - h / 2) / (h / 2)
        const a = Math.atan2(ny, nx)
        const e = 0.75 + 0.3 * fbm(a + 4, seed, seed, 99, 99)
        const d = Math.hypot(nx, ny)
        if (d > e) continue
        const c = color(d / e, x, y)
        if (!c) continue
        const o = (y * w + x) * 4
        img.data[o] = c[0]
        img.data[o + 1] = c[1]
        img.data[o + 2] = c[2]
        img.data[o + 3] = alpha
      }
    }
  })
}
function nearLayer(n: number): Near[] {
  if (!nears) {
    const smoke = (w: number, seed: number) => blob(w, Math.round(w * 0.7), seed, (k, x, y) => (k > 0.9 || hash(x, y, seed) < k * 0.6 ? null : k < 0.4 ? rgb("#4a3a3a") : rgb("#2e2424")), 150)
    const ledge = (w: number, seed: number) =>
      blob(w, Math.round(w * 0.6), seed, (k, x, y) => (k > 0.85 ? rgb("#ff9040") : band(["#1a0e10", "#2c1814", "#44241a"].map(rgb), 0.8 - k * 0.7 + (hash(x, y, seed) - 0.5) * 0.2, x, y)))
    const spike = (w: number, seed: number) =>
      sprite(w, w * 2, (img) => {
        for (let y = 0; y < w * 2; y++) {
          const half = (w / 2) * (y / (w * 2))
          for (let x = 0; x < w; x++) {
            const dx = x - w / 2
            if (Math.abs(dx) > half) continue
            const c = dx < 0 ? rgb(dx > -1 ? "#8a7aaa" : "#2a2238") : rgb("#0c0812")
            const o = (y * w + x) * 4
            img.data[o] = c[0]
            img.data[o + 1] = c[1]
            img.data[o + 2] = c[2]
            img.data[o + 3] = 255
            void seed
          }
        }
      })
    const plate = (w: number, seed: number) => blob(w, Math.round(w * 0.7), seed, (k, x, y) => (k > 0.85 ? rgb("#ffb040") : band(CRUST, 0.3 + (1 - k) * 0.4 + (hash(x, y, seed) - 0.5) * 0.2, x, y)))
    nears = {
      27: [
        { img: smoke(30, 341), x: -8, speed: 30, gap: 140 },
        { img: smoke(24, 342), x: W - 20, speed: 38, gap: 190 },
      ],
      28: [
        { img: ledge(26, 343), x: -10, speed: 48, gap: 150 },
        { img: ledge(30, 344), x: W - 22, speed: 56, gap: 200 },
        { img: ledge(18, 345), x: -4, speed: 62, gap: 260 },
      ],
      29: [
        { img: spike(10, 346), x: 2, speed: 34, gap: 180 },
        { img: spike(14, 347), x: W - 16, speed: 28, gap: 230 },
      ],
      30: [
        { img: plate(22, 348), x: -4, speed: 16, gap: 200 },
        { img: plate(18, 349), x: W - 18, speed: 13, gap: 240 },
      ],
    }
  }
  return nears[n] ?? []
}

function paintNear(ctx: CanvasRenderingContext2D, n: number, time: number): void {
  const list = nearLayer(n)
  for (let i = 0; i < list.length; i++) {
    const p = list[i]
    if (!p?.img) continue
    const y = ((time * p.speed + i * 97) % (H + p.gap)) - p.img.height
    if (y > H) continue
    ctx.drawImage(p.img, p.x, Math.round(y))
  }
}

// The lava breathing: bright spots on it brightening and fading.
function paintGlow(ctx: CanvasRenderingContext2D, spots: Spot[], off: number, time: number): void {
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i]
    if (!s) continue
    const y = (((s.y + off) % STRIP) + STRIP) % STRIP
    const k = 0.5 + 0.5 * Math.sin(time * (1.5 + (i % 4) * 0.4) + i * 1.3)
    if (s.r <= 1) {
      if (k < 0.6) continue
      ctx.globalAlpha = (k - 0.6) * 2
      ctx.fillStyle = "#fff4c0"
      ctx.fillRect(s.x, Math.round(y), 1, 1)
      continue
    }
    const r = s.r * 2 + 4
    const g = ctx.createRadialGradient(s.x, y, 1, s.x, y, r)
    g.addColorStop(0, `rgba(255, 140, 40, ${0.18 + k * 0.18})`)
    g.addColorStop(1, "rgba(255, 140, 40, 0)")
    ctx.globalAlpha = 1
    ctx.fillStyle = g
    ctx.fillRect(s.x - r, y - r, r * 2, r * 2)
  }
  ctx.globalAlpha = 1
}

// Smoke rising from the vents (27), steam from where lavafalls land (28),
// bubbles bursting on the magma pools (29).
function paintRisers(ctx: CanvasRenderingContext2D, n: number, spots: Spot[], off: number, time: number): void {
  for (let i = 0; i < spots.length; i++) {
    const s = spots[i]
    if (!s) continue
    const y = (((s.y + off) % STRIP) + STRIP) % STRIP
    if (n === 27 && s.r === 4) {
      for (let k = 0; k < 6; k++) {
        const p = (time * 0.5 + k / 6 + i * 0.13) % 1
        puff(ctx, s.x + Math.sin(time + k) * 3 * p, y - p * 26, 2 + p * 6, "90, 74, 74", (1 - p) * 0.45)
      }
    } else if (n === 28 && s.r === 22) {
      // The lavafall shimmering as it pours, and steam where it lands.
      for (let k = 0; k < 22; k += 2) {
        const bright = (k + Math.floor(time * 30)) % 6 < 2
        if (!bright) continue
        ctx.globalAlpha = 0.8
        ctx.fillStyle = "#fff4c0"
        ctx.fillRect(Math.round(s.x + (s.x < W / 2 ? k * 0.55 : -k * 0.55)), Math.round(y + k), 1, 1)
      }
      for (let k = 0; k < 4; k++) {
        const p = (time * 0.7 + k / 4 + i * 0.2) % 1
        puff(ctx, s.x + (s.x < W / 2 ? 12 : -12) + Math.sin(time * 2 + k) * 2, y + 22 - p * 18, 2 + p * 6, "216, 200, 192", (1 - p) * 0.4)
      }
    } else if (n === 29 && s.r >= 6) {
      for (let k = 0; k < 3; k++) {
        const p = (time * 0.8 + k / 3 + i * 0.29) % 1
        const bx = s.x + Math.round(Math.sin(i * 3 + k * 2.1) * s.r * 0.5)
        const by = Math.round(y + Math.cos(i + k * 1.7) * s.r * 0.4)
        ctx.globalAlpha = p < 0.8 ? 0.8 : (1 - p) * 4
        // A bubble swelling (round), then a little ring as it pops.
        ctx.fillStyle = p < 0.8 ? "#ffd060" : "#fff4c0"
        if (p < 0.45) ctx.fillRect(bx, by, 1, 1)
        else if (p < 0.8) {
          ctx.fillRect(bx - 1, by, 3, 1)
          ctx.fillRect(bx, by - 1, 1, 3)
        } else {
          ctx.fillRect(bx - 2, by, 1, 1)
          ctx.fillRect(bx + 2, by, 1, 1)
          ctx.fillRect(bx, by - 2, 1, 1)
          ctx.fillRect(bx, by + 1, 1, 1)
        }
      }
    }
  }
  ctx.globalAlpha = 1
}

// Embers drifting up through every place, and ash drifting down in the storm.
function paintEmbers(ctx: CanvasRenderingContext2D, time: number, count: number, ash: boolean): void {
  for (let i = 0; i < count; i++) {
    const speed = 12 + (i % 5) * 6
    const y = H - ((time * speed + i * 37) % (H + 10))
    const x = (i * 29 + Math.sin(time * 0.8 + i) * 5 + W) % W
    ctx.globalAlpha = 0.5 + (i % 3) * 0.2
    ctx.fillStyle = i % 3 === 0 ? "#fff0a0" : "#ff8a2a"
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
  }
  if (ash) {
    for (let i = 0; i < 40; i++) {
      const y = (time * (14 + (i % 4) * 5) + i * 23) % (H + 4)
      const x = (i * 41 + time * 8 + Math.sin(time + i) * 4) % W
      ctx.globalAlpha = 0.45
      ctx.fillStyle = i % 2 ? "#6a5a58" : "#3a302e"
      ctx.fillRect(Math.round(x), Math.round(y), 1 + (i % 2), 1)
    }
  }
  ctx.globalAlpha = 1
}

/* 26: the ash storm over the planet: banks of ash drifting across, lit
   orange from below, and lightning flickering inside them now and then. */
let ashStrip: HTMLCanvasElement | null | undefined
function paintAshStorm(ctx: CanvasRenderingContext2D, time: number): void {
  if (ashStrip === undefined) {
    const s = make((img) => {
      for (let y = 0; y < STRIP; y++) {
        for (let x = 0; x < W; x++) {
          const n = fbm(x / 26, y / 16, 351, 7, 12)
          const side = Math.min(1, Math.abs(x - W / 2) / 60)
          const v = n + side * 0.25 - 0.55
          const o = (y * W + x) * 4
          if (v < 0) {
            img.data[o + 3] = 0
            continue
          }
          const lit = fbm(x / 26, (y + 3) / 16, 351, 7, 12) + side * 0.25 - 0.55 < v - 0.02
          const c = lit ? rgb("#7a3a20") : v > 0.15 ? rgb("#3a2826") : rgb("#2a1e1e")
          img.data[o] = c[0]
          img.data[o + 1] = c[1]
          img.data[o + 2] = c[2]
          img.data[o + 3] = Math.round(Math.min(1, v * 4) * 200)
        }
      }
    }, 0)
    ashStrip = s.strip
  }
  if (ashStrip) {
    ctx.globalAlpha = 0.85
    scrollStrip(ctx, ashStrip, -time * 9)
    ctx.globalAlpha = 1
  }
  // Lightning in the ash: a flash and a forked bolt, every few seconds.
  const p = time % 4.3
  if (p < 0.18) {
    const n = Math.floor(time / 4.3)
    const x0 = 20 + hash(n, 1, 352) * 120
    ctx.globalAlpha = (0.18 - p) * 2
    ctx.fillStyle = "#ffe0c0"
    ctx.fillRect(0, 0, W, H)
    ctx.globalAlpha = 1
    let x = x0
    let y = 20
    ctx.fillStyle = "#fff4e0"
    for (let s = 0; s < 40; s++) {
      x += (hash(n, s, 353) - 0.5) * 4
      y += 1.5
      ctx.fillRect(Math.round(x), Math.round(y), 1, 2)
    }
  }
}

// The light of each place.
function paintLight(ctx: CanvasRenderingContext2D, n: number): void {
  if (n === 29) {
    // The chambers: dark, closing in.
    const g = ctx.createRadialGradient(W / 2, H / 2, 30, W / 2, H / 2, 120)
    g.addColorStop(0, "rgba(4, 0, 8, 0)")
    g.addColorStop(1, "rgba(4, 0, 8, 0.6)")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  } else if (n === 30) {
    // The forge: a red haze over everything.
    ctx.fillStyle = "rgba(120, 20, 0, 0.12)"
    ctx.fillRect(0, 0, W, H)
  } else if (n === 27 || n === 28) {
    const g = ctx.createLinearGradient(0, 0, 0, H)
    g.addColorStop(0, "rgba(20, 4, 2, 0.3)")
    g.addColorStop(1, "rgba(255, 90, 20, 0.08)")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }
}

/* One magma stage's scene. `plate`: the world's picture (the volcanic
   planet), used for stage 26. */
export function paintMagmaStage(ctx: CanvasRenderingContext2D, stage: number, time: number, calm: boolean, plate: HTMLCanvasElement | HTMLImageElement | null, alpha = 1): void {
  const n = Math.max(26, Math.min(30, stage))
  ctx.imageSmoothingEnabled = false
  ctx.globalAlpha = alpha
  if (n === 26) {
    if (plate) ctx.drawImage(plate, 0, 0)
    else {
      ctx.fillStyle = "#100404"
      ctx.fillRect(0, 0, W, H)
    }
    ctx.globalAlpha = 1
    if (!calm && alpha > 0.5) {
      // (The lava on the picture flowing, as before.)
      paintMagmaLife(ctx, time)
      paintPlanetAlive(ctx, time)
      paintAshStorm(ctx, time)
      paintEmbers(ctx, time, 14, true)
    }
    return
  }
  if (n === 30) {
    // The volcano: one place, still, the crater below (see calderaArt).
    const art = calderaArt(true)
    if (art) {
      if (calm) ctx.drawImage(art, 0, 0)
      else {
        // The heat shimmering everything, row by row.
        for (let y = 0; y < H; y += 3) ctx.drawImage(art, 0, y, W, 3, Math.round(Math.sin(time * 3 + y * 0.15) * 0.8), y, W, 3)
      }
    }
    ctx.globalAlpha = 1
    if (calm || alpha < 0.5) return
    paintVolcano(ctx, time)
    paintEmbers(ctx, time, 22, false)
    return
  }
  const scene = prepare()[n as 27 | 28 | 29 | 30]
  const off = (calm ? 0 : time) * (SPEED[n] ?? 10)
  if (scene.strip && n === 30 && !calm) {
    // The forge: the heat makes everything shimmer, row by row.
    scrollStrip(ctx, scene.strip, -off)
    const o = Math.floor(((-off % STRIP) + STRIP) % STRIP)
    for (let y = 0; y < H; y += 4) {
      const sy = (y + o) % STRIP
      const dx = Math.round(Math.sin(time * 3 + y * 0.15))
      const h = Math.min(4, STRIP - sy)
      ctx.drawImage(scene.strip, 0, sy, W, h, dx, y, W, h)
      if (h < 4) ctx.drawImage(scene.strip, 0, 0, W, 4 - h, dx, y + h, W, 4 - h)
    }
  } else if (scene.strip) scrollStrip(ctx, scene.strip, -off)
  ctx.globalAlpha = 1
  if (calm || alpha < 0.5) {
    paintLight(ctx, n)
    return
  }
  paintGlow(ctx, scene.spots, off, time)
  paintRisers(ctx, n, scene.spots, off, time)
  if (n === 27) paintFieldsAlive(ctx, scene.spots, off, time)
  else if (n === 28) paintRiftAlive(ctx, scene.spots, off, time)
  else if (n === 29) paintChambersAlive(ctx, scene.spots, off, time)
  if (n === 30) paintForge(ctx, time)
  paintLight(ctx, n)
  paintNear(ctx, n, time)
  paintEmbers(ctx, time, n === 30 ? 26 : 16, false)
}

let shown = -1
let fadeFrom = -1
let fadeAt = 0
const FADE = 2.2

// World 6 for this moment, fading from the last place when the ship flows
// from one stage into the next.
export function paintMagma(ctx: CanvasRenderingContext2D, stage: number, time: number, calm: boolean, plate: HTMLCanvasElement | HTMLImageElement | null): void {
  if (stage !== shown) {
    fadeFrom = shown >= 26 && shown < stage && !calm ? shown : -1
    fadeAt = time
    shown = stage
  }
  const fade = fadeFrom >= 0 ? (time - fadeAt) / FADE : 1
  if (fade < 1) {
    paintMagmaStage(ctx, fadeFrom, time, calm, plate, 1)
    paintMagmaStage(ctx, stage, time, calm, plate, Math.max(0, fade))
    ctx.globalAlpha = 1
    return
  }
  fadeFrom = -1
  paintMagmaStage(ctx, stage, time, calm, plate, 1)
}

/* Cooled crust: what the molten sea turns to as the ship soaks up its heat
   (stage 30, before the Titan wakes): black plates, the cracks between them
   still faintly red. Made once. */
let crust: HTMLCanvasElement | null | undefined
export function cooledCrust(): HTMLCanvasElement | null {
  if (crust !== undefined) return crust
  const s = make((img) => {
    const pts: [number, number][] = []
    for (let gy = 0; gy < 8; gy++) for (let gx = 0; gx < 7; gx++) pts.push([gx * 24 + hash(gx, gy, 361) * 22, gy * 24 + hash(gx, gy, 362) * 22])
    for (let y = 0; y < STRIP; y++) {
      for (let x = 0; x < W; x++) {
        let d1 = 1e9
        let d2 = 1e9
        for (const [px, py] of pts) {
          for (const off of [-STRIP, 0, STRIP]) {
            const d = Math.hypot(x - px, y - (py + off))
            if (d < d1) {
              d2 = d1
              d1 = d
            } else if (d < d2) d2 = d
          }
        }
        const gap = d2 - d1
        const c = gap < 1 ? rgb("#8a2008") : gap < 2 ? rgb("#3a1008") : band(CRUST, fbm(x / 5, y / 4, 363, 32, 48) * 0.6, x, y)
        put(img, x, y, c)
      }
    }
  }, 0)
  crust = s.strip
  return crust
}

/* 30, the volcano: the ship comes in over the volcano and looks down into
   its crater. At the top, over the jagged rim, a red sky thick with ash.
   Below the rim, the crater's far wall falls away, ribbed with gullies and
   ledges, dark at the top and lit more and more orange by the lava below;
   rivers of lava run down it and pour off as lavafalls. The side walls slope
   in to the lake of molten rock at the crater's heart (where the Titan
   sleeps). Made once hot, and once cooled (the lake crusted black, the rivers
   and falls gone dark) for when the ship drains its heat. */
const LAKE = { x: 80, y: 141, rx: 78, ry: 30 }
// Where the lake's far shore is, at column x.
const shoreY = (x: number) => {
  const dx = (x - LAKE.x) / LAKE.rx
  return Math.abs(dx) >= 1 ? LAKE.y : LAKE.y - LAKE.ry * Math.sqrt(1 - dx * dx)
}
// The jagged rim, against the sky.
const rimY = (x: number) => 26 + Math.abs(x - 80) * -0.08 + fbm(x / 14, 0, 365, 99, 99) * 12 + noise(x / 4, 0, 366, 99, 99) * 3
// The lava rivers down the far wall: their column, and how they wind.
const RIVERS: [number, number][] = [
  [34, 0.4],
  [61, -0.3],
  [101, 0.5],
  [127, -0.4],
]
const riverX = (x0: number, bend: number, y: number) => x0 + Math.sin(y * 0.09 + x0) * 2.5 + (y - 30) * bend * 0.12
type Calderas = { hot: HTMLCanvasElement | null; cold: HTMLCanvasElement | null }
let calderas: Calderas | null = null
function calderaRecord(): Calderas {
  if (!calderas) calderas = lazyRecord<Calderas>({ hot: () => paintCaldera(true), cold: () => paintCaldera(false) })
  return calderas
}
export function calderaArt(hot: boolean): HTMLCanvasElement | null {
  return hot ? calderaRecord().hot : calderaRecord().cold
}
function paintCaldera(hot: boolean): HTMLCanvasElement | null {
  const c = canvas(W, H)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const img = g.createImageData(W, H)
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255
  const rock = ["#0a0608", "#140e10", "#1e1416", "#2c1e1c", "#3e2a24", "#5a3a2a", "#86502c"].map(rgb)
  const lit = ["#4a2418", "#7a3416", "#b04a14", "#e0701c"].map(rgb)
  const sky = ["#140404", "#240806", "#3a0e08", "#58180a", "#7a280e"].map(rgb)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - LAKE.x) / LAKE.rx
      const dy = (y - LAKE.y) / LAKE.ry
      const lake = Math.hypot(dx, dy)
      const top = rimY(x)
      let col: RGB
      if (y < top) {
        // The sky over the rim, glowing low down, ash drifting across it.
        const ash = fbm(x / 22 + y / 40, y / 9, 367, 99, 99)
        col = band(sky, (y / top) * 0.7 + ash * 0.35 - 0.1, x, y)
        // The rim's edge, lit from inside the crater.
        if (y > top - 1.5) col = rgb(hot ? "#8a3a18" : "#3a1c14")
      } else if (lake < 1) {
        if (hot) {
          // Molten rock, with drifting rafts of dark skin, their edges aglow.
          const raft = noise(x / 11, y / 5, 331, 99, 99) + noise(x / 4, y / 2.5, 332, 99, 99) * 0.25
          const flow = fbm(x / 26, y / 12, 333, 99, 99)
          if (raft > 0.74) col = band(SKIN, (raft - 0.74) * 2 + flow * 0.4, x, y)
          else if (raft > 0.69) col = LAVA[3]!
          else col = band(LAVA, 0.2 + flow * 0.4 + (1 - lake) * 0.12, x, y)
          if (lake > 0.96) col = LAVA[4]!
          else if (lake > 0.92) col = LAVA[2]!
        } else {
          // Crusted over: black plates, faintly red in the cracks between.
          const cell = noise(x / 7, y / 4, 364, 99, 99)
          col = Math.abs(cell - 0.5) < 0.03 ? rgb("#5a1406") : band(CRUST, fbm(x / 5, y / 3, 363, 99, 99) * 0.6, x, y)
          if (lake > 0.96) col = rgb("#3a1408")
        }
      } else {
        // The crater walls. How high up the wall (0 at the lake, 1 at the rim),
        // and the line down it, so gullies run down towards the lake.
        const shore = y < LAKE.y ? shoreY(x) : LAKE.y
        const side = Math.abs(dx) >= 1 || y >= LAKE.y
        const h = side ? Math.min(1, (lake - 1) / 0.5) : Math.max(0, Math.min(1, (shore - y) / (shore - top)))
        const ang = Math.atan2(dy * 0.6, dx)
        const u = ang * 34
        const ridge = fbm(u / 2.2, h * 3, 368, 99, 99)
        const shade = fbm((u + 0.6) / 2.2, h * 3, 368, 99, 99) - fbm((u - 0.6) / 2.2, h * 3, 368, 99, 99)
        const glow = (1 - h) * (1 - h) * (hot ? 1 : 0.2)
        let v = 0.14 + ridge * 0.3 + shade * 2.2 + glow * 0.45 - h * 0.1
        // Ledges across the wall, their lips catching the light.
        const ledge = (h * 3.2 + fbm(u / 6, 0, 369, 99, 99) * 0.5) % 1
        if (ledge < 0.07) v += 0.22
        else if (ledge < 0.16) v -= 0.1
        col = band(rock, v, x, y)
        if (hot && glow > 0.45 && ledge < 0.07) col = band(lit, glow, x, y)
        // Cracks of fire in the low wall.
        const vein = Math.abs(fbm(u / 1.3, h * 6, 370, 99, 99) - 0.5)
        if (vein < 0.012 && h < 0.45) col = hot ? band(LAVA, 0.35 + glow * 0.6, x, y) : rgb("#3a1006")
      }
      put(img, x, y, col)
    }
  }
  // The rivers of lava running down the far wall from the rim to the lake.
  for (const [x0, bend] of RIVERS) {
    const y0 = Math.ceil(rimY(x0)) + 3
    for (let y = y0; y < H; y++) {
      const x = riverX(x0, bend, y)
      if (y >= shoreY(Math.round(x))) break
      const f = (y - y0) / 80
      const w = 0.6 + f * 1.2
      for (let o = -2; o <= 2; o++) {
        const px = Math.round(x + o)
        const e = Math.abs(px - x)
        if (e > w + 0.5) continue
        const edge = e > w - 0.5
        put(img, px, y, hot ? (edge ? LAVA[1]! : band(LAVA, 0.5 + f * 0.25, px, y)) : rgb(edge ? "#100808" : "#2a0e08"))
      }
    }
  }
  g.putImageData(img, 0, 0)
  return c
}

// Where the rivers pour off the wall into the lake (the lavafalls).
export function lavafallSpots(): { x: number; y: number }[] {
  return RIVERS.map(([x0, bend]) => {
    let y = Math.ceil(rimY(x0)) + 3
    while (y < LAKE.y && y < shoreY(Math.round(riverX(x0, bend, y)))) y++
    return { x: Math.round(riverX(x0, bend, y)), y }
  })
}

/* The timings of the volcano's events, so the sounds can keep in step with
   the pictures: lightning in the ash, a rock falling from the rim (and when
   it lands), a lava serpent breaching the lake, and lava spurting up. */
export const VOLCANO = { bolt: 6.7, rock: 7.3, rockLand: 1.7, serpent: 11.9, serpentAt: 4, spurt: 5.3 }

// A round blob of `r` pixels' radius.
function disc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string): void {
  ctx.fillStyle = col
  const R = Math.ceil(r)
  for (let yy = -R; yy <= R; yy++) {
    const w = Math.round(Math.sqrt(Math.max(0, r * r - yy * yy)))
    if (w === 0 && Math.abs(yy) > r - 0.3) continue
    ctx.fillRect(Math.round(x) - w, Math.round(y) + yy, w * 2 + 1, 1)
  }
}

// A soft round puff of smoke or steam.
function puff(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgbText: string, a: number): void {
  if (a <= 0.01 || r <= 0.5) return
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(${rgbText}, ${a})`)
  g.addColorStop(1, `rgba(${rgbText}, 0)`)
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

// A ripple ring spreading on the lake.
function ripple(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, size: number): void {
  if (k < 0 || k > 1) return
  ctx.globalAlpha = (1 - k) * 0.8
  ctx.strokeStyle = "#ffd060"
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.ellipse(x, y, 1 + k * size, (1 + k * size) * 0.4, 0, 0, Math.PI * 2)
  ctx.stroke()
  ctx.globalAlpha = 1
}

// Lava flung up in round globs from (x, y), `e` seconds after, landing back.
function globs(ctx: CanvasRenderingContext2D, x: number, y: number, e: number, n: number, seed: number, count: number, power: number): void {
  for (let d = 0; d < count; d++) {
    const vx = (hash(n, d, seed) - 0.5) * 50 * power
    const vy = -(40 + hash(n, d, seed + 1) * 45) * power
    const t = e
    const px = x + vx * t
    const py = y + vy * t + 70 * t * t
    const land = (-vy / 70) * 1
    if (t > land) {
      ripple(ctx, x + vx * land, y, (t - land) / 0.5, 5)
      continue
    }
    // A short trail behind it, then the glob.
    ctx.fillStyle = "#c03010"
    ctx.fillRect(Math.round(px - vx * 0.03), Math.round(py - (vy + 140 * t) * 0.03), 1, 1)
    disc(ctx, px, py, 1.2, t < 0.4 ? "#ffd060" : "#ff7a1a")
    ctx.fillStyle = "#fff4c0"
    ctx.fillRect(Math.round(px), Math.round(py) - 1, 1, 1)
  }
}

// A small flame from (x, y) upwards, `tall` high: layered red to white.
function flame(ctx: CanvasRenderingContext2D, x: number, y: number, tall: number, wide: number, time: number): void {
  const LAYERS: [string, number][] = [
    ["#b0200a", 1],
    ["#ff6a1a", 0.72],
    ["#ffb030", 0.46],
    ["#fff0b0", 0.22],
  ]
  for (let k = 0; k < tall; k++) {
    const f = 1 - k / tall
    const sway = Math.sin(time * 14 + k * 0.5) * (1 - f) * 1.2
    const half = wide * Math.sqrt(f) * (0.85 + Math.sin(time * 37 + k) * 0.15)
    for (const [col, m] of LAYERS) {
      const h = half * m
      if (h < 0.35) continue
      ctx.fillStyle = col
      ctx.fillRect(Math.round(x + sway - h), y - k, Math.max(1, Math.round(h * 2)), 1)
    }
  }
}

// The vents on the crater walls that steam and now and then spit flame.
const VENTS: [number, number][] = [
  [16, 104],
  [144, 100],
  [44, 76],
  [118, 72],
  [28, 54],
  [134, 50],
]

// The sky above the rim, as a path to clip to.
function skyPath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(W, 0)
  for (let x = W; x >= 0; x -= 4) ctx.lineTo(x, rimY(x))
  ctx.closePath()
}

/* The volcano alive:
   - the sky: ash clouds rolling across it, lit from below, and lightning
     forking through the ash now and then
   - the walls: the lake's glow pulsing on them with its heartbeat; vents
     steaming and spitting flame; a rock breaking off the rim now and then,
     tumbling and bouncing down, kicking up dust, and splashing into the lake
   - the rivers: hot pulses of lava running down them and pouring off the
     last ledge as lavafalls, splashing and steaming
   - the lake: rafts of dark crust slowly turning round it, its heart beating,
     bubbles swelling and bursting, lava spurting up in round globs, and a
     lava serpent breaching out of it and diving back in
   - smoke rising off it all. */
function paintVolcano(ctx: CanvasRenderingContext2D, time: number): void {
  // The sky.
  ctx.save()
  skyPath(ctx)
  ctx.clip()
  for (let i = 0; i < 7; i++) {
    const x = ((time * (3 + (i % 3)) + i * 37) % (W + 60)) - 30
    const y = 8 + (i % 4) * 6 + Math.sin(time * 0.4 + i) * 2
    puff(ctx, x, y, 16 + (i % 3) * 5, "34, 16, 14", 0.75)
    puff(ctx, x + 3, y + 6, 11 + (i % 2) * 4, "170, 70, 32", 0.3)
  }
  const bt = time % VOLCANO.bolt
  if (bt < 0.3) {
    const n = Math.floor(time / VOLCANO.bolt)
    const flash = bt < 0.08 || (bt > 0.14 && bt < 0.2) ? 1 : 0.35
    ctx.fillStyle = `rgba(255, 210, 190, ${0.3 * flash})`
    ctx.fillRect(0, 0, W, 48)
    let x = 20 + hash(n, 1, 391) * 120
    let y = 0
    const end = rimY(Math.round(x)) - 2
    ctx.fillStyle = flash > 0.5 ? "#fff8f0" : "#e0b0ff"
    while (y < end) {
      const nx = x + (hash(n, y, 392) - 0.5) * 6
      for (let k = 0; k < 3; k++) ctx.fillRect(Math.round(x + ((nx - x) * k) / 3), Math.round(y + k), 1, 1)
      // A fork off to one side.
      if (hash(n, y, 393) < 0.12) {
        let fx = nx
        for (let k = 0; k < 6; k++) {
          fx += hash(n, y + k, 394) < 0.5 ? -1 : 1
          ctx.fillRect(Math.round(fx), Math.round(y + 3 + k), 1, 1)
        }
      }
      x = nx
      y += 3
    }
  }
  ctx.restore()

  // The lake's glow pulsing on the walls with its heartbeat.
  const beat = (time % 3.2) / 3.2
  const thump = Math.max(0, 1 - beat * 4)
  ctx.save()
  ctx.globalCompositeOperation = "lighter"
  const wg = ctx.createRadialGradient(LAKE.x, LAKE.y, 20, LAKE.x, LAKE.y - 10, 110)
  wg.addColorStop(0, `rgba(120, 40, 10, ${0.1 + thump * 0.12})`)
  wg.addColorStop(1, "rgba(120, 40, 10, 0)")
  ctx.fillStyle = wg
  ctx.fillRect(0, 16, W, H - 16)
  ctx.restore()

  // Vents steaming, and spitting flame now and then.
  VENTS.forEach(([vx, vy], i) => {
    for (let k = 0; k < 4; k++) {
      const p = (time * 0.35 + k / 4 + i * 0.13) % 1
      puff(ctx, vx + Math.sin(time + k * 2 + i) * 2 + p * 6, vy - 2 - p * 28, 3 + p * 8, "225, 205, 195", (1 - p) * 0.6)
    }
    const cyc = 3.1 + i * 0.6
    const f = (time + i * 1.9) % cyc
    puff(ctx, vx, vy, 5, "255, 120, 30", 0.35 + (f < 0.7 ? 0.4 : 0))
    disc(ctx, vx, vy, 1.4, "#3a0c06")
    ctx.fillStyle = f < 0.7 ? "#fff0b0" : "#ff6a1a"
    ctx.fillRect(vx - 1, vy, 3, 1)
    if (f < 0.7) flame(ctx, vx, vy, Math.round(14 * Math.sin((f / 0.7) * Math.PI)), 3, time)
  })

  // The rivers: hot pulses running down, and the lavafalls at their feet.
  const falls = lavafallSpots()
  RIVERS.forEach(([x0, bend], i) => {
    const y0 = Math.ceil(rimY(x0)) + 3
    const fall = falls[i]
    if (!fall) return
    for (let k = 0; k < 3; k++) {
      const f = (time * 0.22 + k / 3 + i * 0.29) % 1
      const y = y0 + f * (fall.y - 6 - y0)
      const x = riverX(x0, bend, y)
      ctx.fillStyle = "#ffd060"
      ctx.fillRect(Math.round(x), Math.round(y) - 2, 1, 5)
      ctx.fillStyle = "#fff4c0"
      ctx.fillRect(Math.round(x), Math.round(y), 1, 2)
    }
    // The fall: lava pouring off the last ledge, in streaks running down.
    const fx = fall.x
    for (let y = fall.y - 7; y <= fall.y; y++) {
      const hot = (y - Math.floor(time * 30)) % 4
      ctx.fillStyle = hot === 0 ? "#fff4c0" : hot === 1 ? "#ffd060" : "#ff8a1a"
      ctx.fillRect(fx - 1, y, 3, 1)
      ctx.fillStyle = "#c03010"
      ctx.fillRect(fx - 2, y, 1, 1)
      ctx.fillRect(fx + 2, y, 1, 1)
    }
    // Splashing and steaming where it lands.
    const sp = (time * 2.2 + i * 0.37) % 1
    ripple(ctx, fx, fall.y + 1, sp, 6)
    for (let d = 0; d < 3; d++) {
      const e = (time * 1.6 + d / 3 + i * 0.21) % 1
      const vx = (d - 1) * 9
      disc(ctx, fx + vx * e, fall.y - 50 * e * 0.4 + 40 * e * e, 0.7, "#ffb030")
    }
    for (let k = 0; k < 3; k++) {
      const p = (time * 0.5 + k / 3 + i * 0.2) % 1
      puff(ctx, fx + Math.sin(time * 0.7 + k) * 3, fall.y - 2 - p * 26, 3 + p * 7, "210, 190, 180", (1 - p) * 0.3)
    }
  })

  // A rock breaking off the rim, tumbling down the wall into the lake.
  {
    const rt = time % VOLCANO.rock
    const n = Math.floor(time / VOLCANO.rock)
    const x0 = 24 + hash(n, 1, 395) * 112
    const drift = (hash(n, 2, 395) - 0.5) * 24
    const y0 = rimY(Math.round(x0)) + 1
    const land = VOLCANO.rockLand
    const xEnd = x0 + drift
    const yEnd = shoreY(Math.round(xEnd)) + 3
    if (rt < land) {
      const f = rt / land
      const x = x0 + drift * f
      // Falling faster as it goes, hopping off the ledges on the way.
      const hop = Math.abs(Math.sin(f * Math.PI * 4)) * 5 * (1 - f)
      const y = y0 + (yEnd - y0) * f * f - hop
      if (hop < 0.8 && f > 0.1) puff(ctx, x, y + 2, 6, "170, 130, 110", 0.55)
      // A hot boulder, its cracks glowing, turning as it tumbles.
      puff(ctx, x, y, 8, "255, 110, 30", 0.5)
      disc(ctx, x, y, 3.2, "#ff6a1a")
      disc(ctx, x, y, 2.4, "#1a0e0e")
      const spin = Math.floor(time * 10) % 4
      const ox = [1, 0, -1, 0][spin] ?? 0
      const oy = [0, 1, 0, -1][spin] ?? 0
      ctx.fillStyle = "#ff7a1a"
      ctx.fillRect(Math.round(x) - oy, Math.round(y) + ox, 1, 1)
      ctx.fillRect(Math.round(x) + ox, Math.round(y) + oy, 1, 1)
      ctx.fillStyle = "#ffd060"
      ctx.fillRect(Math.round(x) + ox * 2, Math.round(y) + oy * 2, 1, 1)
      ctx.fillStyle = "#5a3a30"
      ctx.fillRect(Math.round(x) - 1, Math.round(y) - 2, 2, 1)
      // Embers and grit trickling after it.
      for (let k = 1; k < 6; k++) {
        const g = Math.max(0, f - k * 0.05)
        ctx.fillStyle = k % 2 ? "#ff8a2a" : "#7a5040"
        ctx.fillRect(Math.round(x0 + drift * g + (hash(n, k, 396) - 0.5) * 4), Math.round(y0 + (yEnd - y0) * g * g - k), 1, 1)
      }
    } else if (rt < land + 1.2) {
      const e = rt - land
      if (e > 0.4) puff(ctx, xEnd, yEnd - 4 - e * 12, 5 + e * 8, "210, 190, 180", (1 - e / 1.2) * 0.4)
      if (e < 0.15) disc(ctx, xEnd, yEnd - 1, 5 - e * 20, "#fff4c0")
      if (e < 0.5) flame(ctx, xEnd, Math.round(yEnd), Math.round(14 * Math.sin((e / 0.5) * Math.PI)), 4, time)
      globs(ctx, xEnd, yEnd, e, n, 397, 6, 0.7)
      ripple(ctx, xEnd, yEnd, e / 0.9, 12)
    }
  }

  // The lake.
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx - 2, LAKE.ry - 1, 0, 0, Math.PI * 2)
  ctx.clip()
  // Its heartbeat.
  const r = 6 + beat * 90
  const g = ctx.createRadialGradient(LAKE.x, LAKE.y, Math.max(1, r - 14), LAKE.x, LAKE.y, r)
  g.addColorStop(0, "rgba(255, 140, 40, 0)")
  g.addColorStop(0.7, `rgba(255, 180, 70, ${0.2 * (1 - beat)})`)
  g.addColorStop(1, "rgba(255, 140, 40, 0)")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  // Rafts of dark crust slowly turning round the lake, their edges aglow.
  for (let i = 0; i < 7; i++) {
    const a = time * (0.06 + (i % 3) * 0.015) + i * 0.9
    const d = 0.3 + (i % 4) * 0.17
    const x = LAKE.x + Math.cos(a) * LAKE.rx * d
    const y = LAKE.y + Math.sin(a) * LAKE.ry * d
    const w = 5 + (i % 3) * 2
    const h = 2 + (i % 2)
    ctx.fillStyle = "#ffb030"
    ctx.beginPath()
    ctx.ellipse(x, y, w + 1, h + 1, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = i % 2 ? "#2a0604" : "#3e0a04"
    ctx.beginPath()
    ctx.ellipse(x - 0.5, y - 0.5, w, h, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = "#701806"
    ctx.fillRect(Math.round(x - w / 2), Math.round(y), Math.round(w / 2), 1)
  }
  // Bubbles swelling and bursting.
  for (let i = 0; i < 6; i++) {
    const cycle = 2.2 + (i % 3) * 0.5
    const p = ((time + i * 0.63) % cycle) / cycle
    const n = Math.floor((time + i * 0.63) / cycle)
    const a = hash(n, i, 381) * Math.PI * 2
    const d = Math.sqrt(hash(n, i, 382)) * 0.8
    const x = Math.round(LAKE.x + Math.cos(a) * LAKE.rx * d)
    const y = Math.round(LAKE.y + Math.sin(a) * LAKE.ry * d)
    if (p < 0.7) {
      const rad = 1 + (p / 0.7) * 2.5
      disc(ctx, x, y, rad, "#ff8a2a")
      disc(ctx, x, y - rad * 0.3, rad * 0.7, "#ffd060")
      ctx.fillStyle = "#fff4c0"
      ctx.fillRect(x - 1, y - Math.floor(rad / 2), 1, 1)
    } else ripple(ctx, x, y, (p - 0.7) / 0.3, 6)
  }
  ctx.restore()

  // Lava spurting up out of the lake every few seconds.
  {
    const e = time % VOLCANO.spurt
    const n = Math.floor(time / VOLCANO.spurt)
    const ex = LAKE.x + (hash(n, 1, 383) - 0.5) * 90
    const ey = LAKE.y + (hash(n, 2, 383) - 0.5) * 20
    if (e < 0.45) flame(ctx, ex, Math.round(ey), Math.round(16 * Math.sin((e / 0.45) * Math.PI)), 3.5, time)
    if (e < 1.6) globs(ctx, ex, ey, e, n, 384, 10, 1)
    ripple(ctx, ex, ey + 1, e / 1.2, 14)
  }

  // A lava serpent breaching: arcing up out of the lake and diving back in.
  {
    const DUR = 2.8
    const st = (time - VOLCANO.serpentAt) % VOLCANO.serpent
    const n = Math.floor((time - VOLCANO.serpentAt) / VOLCANO.serpent)
    if (time > VOLCANO.serpentAt && st < DUR + 0.8) {
      const dir = hash(n, 1, 398) < 0.5 ? -1 : 1
      const cx = 40 + hash(n, 2, 398) * 80
      const base = LAKE.y + (hash(n, 3, 398) - 0.3) * 14
      const SPAN = 32
      const RISE = 26
      const at = (s: number) => ({ x: cx + dir * (s * 2 - 1) * SPAN, y: base - Math.sin(s * Math.PI) * RISE })
      const SEG = 16
      const s0 = st / DUR
      // Splashes where it bursts out and where it dives back in.
      const out = at(0)
      const back = at(1)
      ripple(ctx, out.x, base, s0 / 0.5, 12)
      if (s0 < 0.25) globs(ctx, out.x, base, s0 * DUR, n, 399, 5, 0.6)
      if (s0 > 0.62) {
        ripple(ctx, back.x, base, (s0 - 0.62) / 0.5, 12)
        if (s0 < 1.2) globs(ctx, back.x, base, (s0 - 0.62) * DUR, n, 400, 6, 0.6)
      }
      for (let k = SEG; k >= 0; k--) {
        const s = s0 - k * 0.03
        if (s <= 0 || s >= 1) continue
        const p = at(s)
        const head = k === 0
        const rad = head ? 3.6 : 3.2 - (k / SEG) * 1.8
        // A glowing body of lava, crusted dark along its back.
        // Black crusted scales, glowing between, a bright belly underneath.
        disc(ctx, p.x, p.y, rad + 0.7, "#ffd060")
        disc(ctx, p.x, p.y, rad, "#140606")
        disc(ctx, p.x - 0.5, p.y - 0.6, Math.max(0.5, rad * 0.6), k % 2 ? "#2e1210" : "#3e1a14")
        ctx.fillStyle = k % 3 === 0 ? "#fff4c0" : "#ff7a1a"
        ctx.fillRect(Math.round(p.x - rad * 0.5), Math.round(p.y + rad * 0.6), Math.max(1, Math.round(rad)), 1)
        if (k % 2 === 0) {
          ctx.fillStyle = "#ffd060"
          ctx.fillRect(Math.round(p.x), Math.round(p.y + rad * 0.5), 1, 1)
        }
        if (head) {
          // The head: a glowing eye, a fin, and a lick of flame from its jaws.
          const ahead = at(Math.min(1, s + 0.03))
          const hx = Math.sign(ahead.x - p.x) || dir
          ctx.fillStyle = "#fff4c0"
          ctx.fillRect(Math.round(p.x + hx), Math.round(p.y - 1), 1, 1)
          ctx.fillStyle = "#ffb030"
          ctx.fillRect(Math.round(p.x - hx * 2), Math.round(p.y - 4), 1, 2)
          disc(ctx, p.x + hx * 4, p.y + 1, 1 + Math.sin(time * 30) * 0.4, "#ff6a1a")
        }
      }
    }
  }

  // Smoke rising off the crater, drifting.
  for (let i = 0; i < 6; i++) {
    const p = (time * 0.12 + i / 6) % 1
    const x = LAKE.x - 50 + i * 20 + Math.sin(time * 0.5 + i) * 6 + p * 14
    const y = LAKE.y - 10 - p * 120
    puff(ctx, x, y, 6 + p * 14, "60, 44, 40", (1 - p) * 0.28)
  }
}

/* The timings of the rest of the world's events, so the sounds can keep in
   step with the pictures: a volcano on the horizon erupting (26), a vent
   blowing (27), a rock falling into the rift (28), the chambers shaking (29). */
export const MAGMA_EVENTS = { erupt: 5.9, vent: 4.6, ventAt: 0.4, rock: 4.7, rockLand: 1.5, tremor: 9.7 }

const wrapS = (y: number) => ((y % STRIP) + STRIP) % STRIP

/* 26, the planet: the volcanoes on the horizon taking turns to erupt, with
   a fountain of fire, lava flung up and a column of ash billowing up and
   lighting the clouds; steam rising off the lava down below. */
const HORIZON_VOLCANOES: [number, number][] = [
  [18, 96],
  [78, 95],
  [132, 96],
]
const PLANET_STEAM: [number, number][] = [
  [22, 176],
  [56, 168],
  [118, 158],
  [146, 178],
]
function paintPlanetAlive(ctx: CanvasRenderingContext2D, time: number): void {
  // Earlier eruptions' ash still rising, then the new one.
  for (let back = 2; back >= 0; back--) {
    const n = Math.floor(time / MAGMA_EVENTS.erupt) - back
    if (n < 0) continue
    const e = time - n * MAGMA_EVENTS.erupt
    const [vx, vy] = HORIZON_VOLCANOES[n % 3] ?? [78, 95]
    for (let k = 0; k < 7; k++) {
      const p = (e - k * 0.35) / 9
      if (p < 0 || p > 1) continue
      const x = vx + Math.sin(k * 1.9 + n) * 3 + p * 14
      const y = vy - 2 - p * 56
      puff(ctx, x, y, 4 + p * 16, "46, 30, 30", (1 - p) * 0.9)
      puff(ctx, x - 1, y + 3 + p * 5, 3 + p * 9, "220, 90, 30", (1 - p) * 0.45)
    }
    if (back > 0) continue
    if (e < 1.6) puff(ctx, vx, vy - 16, 28, "255, 100, 30", 0.45 * (1 - e / 1.6))
    if (e < 0.25) disc(ctx, vx, vy, 4 - e * 10, "#fff4c0")
    if (e < 1.1) flame(ctx, vx, vy, Math.round(22 * Math.sin((e / 1.1) * Math.PI)), 2.8, time)
    if (e < 2.4) {
      for (let d = 0; d < 14; d++) {
        const ux = (hash(n, d, 411) - 0.5) * 44
        const uy = -34 - hash(n, d, 412) * 30
        const px = vx + ux * e
        const py = vy + uy * e + 28 * e * e
        if (py > vy + 3) continue
        ctx.fillStyle = e < 0.6 ? "#ffd060" : "#ff6a1a"
        ctx.fillRect(Math.round(px), Math.round(py), 1, 1)
      }
    }
  }
  // Steam off the lava below.
  PLANET_STEAM.forEach(([sx, sy], i) => {
    for (let k = 0; k < 3; k++) {
      const p = (time * 0.3 + k / 3 + i * 0.27) % 1
      puff(ctx, sx + Math.sin(time * 0.6 + k + i) * 3 + p * 6, sy - p * 30, 3 + p * 8, "190, 150, 140", (1 - p) * 0.22)
    }
  })
}

/* 27, the lava fields: the rivers flowing (bright pulses and skins of crust
   riding down them faster than the ground), the cracks breaking open here
   and there with a glowing bubble of lava, and a vent blowing every few
   seconds: a rumbling glow, then a fountain of fire and lava. */
const riverL = (sy: number) => 30 + Math.sin((sy / STRIP) * Math.PI * 2) * 16 + Math.sin((sy / STRIP) * Math.PI * 6) * 4
const riverR = (sy: number) => W - 28 + Math.sin((sy / STRIP) * Math.PI * 4 + 1) * 12
// One of `list` that is well on screen at `off` (scrolled), picked by `n`.
function onScreen(list: Spot[], off: number, n: number, y0: number, y1: number): Spot | null {
  for (let j = 0; j < list.length; j++) {
    const s = list[(n + j) % list.length]
    if (!s) continue
    const y = wrapS(s.y + off)
    if (y >= y0 && y <= y1) return s
  }
  return null
}
function paintFieldsAlive(ctx: CanvasRenderingContext2D, spots: Spot[], off: number, time: number): void {
  // The rivers flowing.
  for (const [r, river] of [riverL, riverR].entries()) {
    for (let k = 0; k < 7; k++) {
      const y = ((time * 34 + k * 29 + r * 14) % (H + 10)) - 5
      const x = river(wrapS(y - off))
      if (k % 3 === 2) {
        // A skin of dark crust riding down.
        ctx.fillStyle = "#2a1e1e"
        ctx.fillRect(Math.round(x) - 1, Math.round(y), 3, 2)
        ctx.fillStyle = "#ffb030"
        ctx.fillRect(Math.round(x) - 1, Math.round(y) + 2, 3, 1)
        continue
      }
      puff(ctx, x, y, 5, "255, 200, 90", 0.35)
      ctx.fillStyle = "#ffd060"
      ctx.fillRect(Math.round(x) - 1, Math.round(y) - 3, 3, 6)
      ctx.fillStyle = "#fff4c0"
      ctx.fillRect(Math.round(x), Math.round(y) - 2, 1, 4)
    }
  }
  // Cracks breaking open.
  const cracks = spots.filter((s) => s.r === 1)
  for (let back = 0; back < 2; back++) {
    const n = Math.floor(time / 1.6) - back
    const e = time - n * 1.6
    if (e > 2.4 || cracks.length === 0) continue
    const s = onScreen(cracks, n * 1.6 * SPEED[27]!, Math.floor(hash(n, 1, 413) * cracks.length), 20, 170)
    if (!s) continue
    const y = wrapS(s.y + off)
    const swell = Math.min(1, e / 0.5)
    const fade = Math.max(0, 1 - (e - 1.2) / 1.2)
    puff(ctx, s.x, y, 12, "255, 120, 30", 0.55 * fade)
    if (e > 0.4 && e < 0.8) flame(ctx, s.x, Math.round(y), Math.round(9 * Math.sin(((e - 0.4) / 0.4) * Math.PI)), 2, time)
    if (fade > 0.3) {
      disc(ctx, s.x, y, 1 + swell * 3, "#ff7a1a")
      disc(ctx, s.x, y - 0.5, swell * 2, "#ffd060")
      ctx.fillStyle = "#fff4c0"
      ctx.fillRect(s.x, Math.round(y) - 1, 1, 1)
    }
    if (e > 0.5) ripple(ctx, s.x, y, (e - 0.5) / 0.8, 7)
  }
  // A vent blowing.
  const vents = spots.filter((s) => s.r === 4)
  const n = Math.floor(time / MAGMA_EVENTS.vent)
  const e = time - n * MAGMA_EVENTS.vent
  const v = onScreen(vents, n * MAGMA_EVENTS.vent * SPEED[27]!, n, 40, 150)
  if (v && e < 3) {
    const y = wrapS(v.y + off)
    const at = MAGMA_EVENTS.ventAt
    if (e < at) {
      // The rumbling glow before it blows.
      puff(ctx, v.x, y, 8 + (e / at) * 8, "255, 120, 30", 0.7 * (e / at))
      disc(ctx, v.x, y, 2.6, Math.floor(time * 20) % 2 ? "#ffd060" : "#ff6a1a")
    } else {
      const b = e - at
      // Smoke first (behind), then the fire.
      for (let k = 0; k < 5; k++) {
        const p = (b - 0.5 - k * 0.15) / 2
        if (p < 0 || p > 1) continue
        puff(ctx, v.x + Math.sin(k * 2.3) * 3 + p * 8, y - 6 - p * 34, 4 + p * 10, "70, 56, 54", (1 - p) * 0.5)
      }
      if (b < 0.8) {
        puff(ctx, v.x, y - 14, 16, "26, 14, 12", 0.6 * (1 - b / 0.8))
        puff(ctx, v.x, y - 10, 24, "255, 110, 30", 0.4 * (1 - b / 0.8))
        flame(ctx, v.x, Math.round(y), Math.round(32 * Math.sin((b / 0.8) * Math.PI)), 5, time)
      }
      globs(ctx, v.x, y, b, n, 414, 12, 1.05)
    }
  }
}

/* 28, the rift: the river flowing and now and then surging, lava splashing
   at the foot of the lavafalls, and a rock breaking off a cliff edge every
   few seconds, tumbling down the face, bouncing onto the canyon floor and
   rolling into the river with a splash of fire. */
const riftMid = (sy: number) => (LEFT_WALL(sy) + RIGHT_WALL(sy)) / 2 + Math.sin((sy / STRIP) * Math.PI * 2 + 0.5) * 10
function paintRiftAlive(ctx: CanvasRenderingContext2D, spots: Spot[], off: number, time: number): void {
  // The river flowing, and a surge rolling down it every few seconds.
  for (let k = 0; k < 9; k++) {
    const y = ((time * 46 + k * 22) % (H + 10)) - 5
    const x = riftMid(wrapS(y - off)) + Math.sin(k * 2.1) * 2
    puff(ctx, x, y, 5, "255, 200, 90", 0.35)
    ctx.fillStyle = "#ffd060"
    ctx.fillRect(Math.round(x) - 1, Math.round(y) - 3, 3, 7)
    ctx.fillStyle = "#fff4c0"
    ctx.fillRect(Math.round(x), Math.round(y) - 2, 1, 4)
  }
  const sw = time % 6.1
  if (sw < 3) {
    const y0 = sw * 80 - 20
    for (let yy = 0; yy < 14; yy++) {
      const y = Math.round(y0 + yy)
      if (y < 0 || y >= H) continue
      const x = riftMid(wrapS(y - off))
      ctx.globalAlpha = 0.8 * Math.sin((yy / 14) * Math.PI)
      ctx.fillStyle = "#fff4c0"
      ctx.fillRect(Math.round(x - 4), y, 9, 1)
    }
    ctx.globalAlpha = 1
  }
  // Lava splashing at the foot of each lavafall.
  for (const [i, s] of spots.filter((s) => s.r === 22).entries()) {
    const y = wrapS(s.y + off) + 22
    const x = s.x + (s.x < W / 2 ? 12 : -12)
    if (y < -10 || y > H + 10) continue
    for (let d = 0; d < 3; d++) {
      const e = (time * 1.7 + d / 3 + i * 0.31) % 1
      disc(ctx, x + (d - 1) * 8 * e, y - 30 * e + 30 * e * e, 0.7, "#ffb030")
    }
    ripple(ctx, x, y, (time * 1.8 + i * 0.4) % 1, 5)
  }
  // A rock falling into the rift.
  const n = Math.floor(time / MAGMA_EVENTS.rock)
  const e = time - n * MAGMA_EVENTS.rock
  if (e < MAGMA_EVENTS.rockLand + 1.2) {
    const left = hash(n, 1, 415) < 0.5
    // It rides down with the ground as it goes.
    const y = 34 + hash(n, 2, 415) * 70 + e * SPEED[28]!
    const sy = wrapS(y - off)
    const wall = left ? LEFT_WALL(sy) : RIGHT_WALL(sy)
    const dir = left ? 1 : -1
    const top = wall - dir * 16
    const mid = riftMid(sy)
    const FALL = 0.75
    const land = MAGMA_EVENTS.rockLand
    if (e < FALL) {
      // Down the face, faster and faster, hopping off the ledges.
      const f = e / FALL
      const x = top + dir * 16 * f * f
      const hop = Math.abs(Math.sin(f * Math.PI * 3)) * 3 * (1 - f)
      if (hop < 0.5 && f > 0.15) puff(ctx, x, y + 2, 5, "170, 130, 110", 0.5)
      rock(ctx, x, y - hop, 3.2 - f * 0.5, time)
      for (let k = 1; k < 5; k++) {
        const g = Math.max(0, f - k * 0.07)
        ctx.fillStyle = k % 2 ? "#ff8a2a" : "#7a5040"
        ctx.fillRect(Math.round(top + dir * 16 * g * g), Math.round(y - k * 0.5 + (hash(n, k, 416) - 0.5) * 3), 1, 1)
      }
    } else if (e < land) {
      // Onto the floor with a puff of dust, rolling to the river.
      const f = (e - FALL) / (land - FALL)
      const x = wall + (mid - 5 * dir - wall) * f
      if (f < 0.3) puff(ctx, wall + dir * 2, y + 1, 4 + f * 20, "150, 110, 90", 0.6 * (1 - f / 0.3))
      rock(ctx, x, y, 2.7, time)
    } else {
      const b = e - land
      const x = mid - 3 * dir
      if (b > 0.4) puff(ctx, x, y - 4 - b * 14, 5 + b * 8, "210, 190, 180", (1 - b / 1.2) * 0.45)
      if (b < 0.6) puff(ctx, x, y - 10, 14, "26, 14, 12", 0.6 * (1 - b / 0.6))
      if (b < 0.12) disc(ctx, x, y, 5 - b * 20, "#fff4c0")
      if (b < 0.6) flame(ctx, x, Math.round(y), Math.round(22 * Math.sin((b / 0.6) * Math.PI)), 4.5, time)
      globs(ctx, x, y, b, n, 417, 10, 0.9)
    }
  }
}
// A hot rock, its cracks glowing, turning as it tumbles.
function rock(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, time: number): void {
  puff(ctx, x, y, r * 3, "255, 110, 30", 0.4)
  disc(ctx, x, y, r + 0.7, "#ff6a1a")
  disc(ctx, x, y, r, "#1a0e0e")
  const spin = Math.floor(time * 10) % 4
  const ox = [1, 0, -1, 0][spin] ?? 0
  const oy = [0, 1, 0, -1][spin] ?? 0
  ctx.fillStyle = "#ff7a1a"
  ctx.fillRect(Math.round(x) + ox, Math.round(y) + oy, 1, 1)
  ctx.fillStyle = "#5a3a30"
  ctx.fillRect(Math.round(x) - oy, Math.round(y) - 1 + ox, 1, 1)
}

/* 29, the chambers: magma moths fluttering round the pools in their glow,
   steam curling off the pools, lava spitting up from them, crystals flaring
   with a sparkle, and the whole chamber shaking now and then, dust sifting
   down and the pools flaring. */
function paintChambersAlive(ctx: CanvasRenderingContext2D, spots: Spot[], off: number, time: number): void {
  const pools = spots.filter((s) => s.r >= 6)
  const tr = time % MAGMA_EVENTS.tremor
  const quake = tr < 1.4 ? Math.sin((tr / 1.4) * Math.PI) : 0
  pools.forEach((p, i) => {
    const y = wrapS(p.y + off)
    if (y < -30 || y > H + 30) return
    // Steam curling off it.
    for (let k = 0; k < 3; k++) {
      const q = (time * 0.4 + k / 3 + i * 0.23) % 1
      puff(ctx, p.x + Math.sin(time + k * 2 + i) * 3, y - 2 - q * 24, 3 + q * 7, "200, 170, 190", (1 - q) * 0.3)
    }
    if (quake > 0) puff(ctx, p.x, y, p.r * 3, "255, 130, 40", 0.5 * quake)
    // Moths fluttering round it, in its glow.
    for (let m = 0; m < 2; m++) {
      const a = time * (0.9 + m * 0.4) * (m ? -1 : 1) + i * 2 + m * 3
      const rr = p.r + 6 + Math.sin(time * 1.3 + m + i) * 4
      const mx = p.x + Math.cos(a) * rr
      const my = y + Math.sin(a) * rr * 0.6 - 4 + Math.sin(time * 5 + m) * 1.5
      puff(ctx, mx, my, 8, "255, 170, 70", 0.45)
      const up = Math.floor(time * 14 + m * 3 + i) % 2 === 0
      ctx.fillStyle = "#ffb040"
      if (up) {
        ctx.fillRect(Math.round(mx) - 3, Math.round(my) - 2, 3, 1)
        ctx.fillRect(Math.round(mx) + 1, Math.round(my) - 2, 3, 1)
        ctx.fillRect(Math.round(mx) - 2, Math.round(my) - 1, 2, 1)
        ctx.fillRect(Math.round(mx) + 1, Math.round(my) - 1, 2, 1)
      } else {
        ctx.fillRect(Math.round(mx) - 3, Math.round(my) + 1, 2, 1)
        ctx.fillRect(Math.round(mx) + 2, Math.round(my) + 1, 2, 1)
        ctx.fillRect(Math.round(mx) - 1, Math.round(my), 1, 1)
        ctx.fillRect(Math.round(mx) + 1, Math.round(my), 1, 1)
      }
      ctx.fillStyle = "#fff4c0"
      ctx.fillRect(Math.round(mx), Math.round(my), 1, 1)
    }
  })
  // Lava spitting up out of a pool.
  {
    const n = Math.floor(time / 2.9)
    const e = time - n * 2.9
    const p = onScreen(pools, n * 2.9 * SPEED[29]!, n, 20, 170)
    if (p && e < 1.6) {
      const y = wrapS(p.y + off)
      if (e < 0.5) flame(ctx, p.x, Math.round(y), Math.round(18 * Math.sin((e / 0.5) * Math.PI)), 3.6, time)
      globs(ctx, p.x, y, e, n, 418, 8, 0.7)
    }
  }
  // Crystals flaring.
  const crystals = spots.filter((s) => s.r === 1)
  for (let back = 0; back < 2; back++) {
    const n = Math.floor(time / 0.9) - back
    const e = time - n * 0.9
    if (e > 0.8 || crystals.length === 0) continue
    const c = onScreen(crystals, n * 0.9 * SPEED[29]!, Math.floor(hash(n, 1, 419) * crystals.length), 16, 176)
    if (!c) continue
    const y = Math.round(wrapS(c.y + off))
    const k = 1 - e / 0.8
    const pink = hash(n, 2, 419) < 0.35
    puff(ctx, c.x, y, 10, pink ? "255, 96, 192" : "255, 170, 70", 0.7 * k)
    const len = Math.round(1 + k * 6)
    ctx.fillStyle = pink ? "#ffb0e8" : "#fff4c0"
    ctx.fillRect(c.x - len, y, len * 2 + 1, 1)
    ctx.fillRect(c.x, y - len, 1, len * 2 + 1)
  }
  // The chamber shaking: dust sifting down.
  if (quake > 0) {
    for (let i = 0; i < 40; i++) {
      const x = (i * 37 + Math.floor(time / MAGMA_EVENTS.tremor) * 13) % W
      const y = ((hash(i, 1, 420) * H + tr * (30 + (i % 4) * 12)) % H) | 0
      ctx.globalAlpha = quake * 0.6
      ctx.fillStyle = i % 2 ? "#8a7aaa" : "#5a4a6a"
      ctx.fillRect(x, y, 1, 1 + (i % 2))
    }
    ctx.globalAlpha = 1
  }
}

// The world's pictures, for painting ahead of time (prewarm.ts).
export function magmaRecords(): Record<string, object> {
  return { scenes: prepare(), caldera: calderaRecord() }
}
