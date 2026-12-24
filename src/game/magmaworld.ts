import { H, W } from "./engine-parts/shared"
import { type RGB, canvas, dither, fbm, hash, muteLane, noise, put, rgb, scrollStrip } from "./atmosphere"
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
  if (!scenes) scenes = { 27: lavaFields(), 28: rift(), 29: chambers(), 30: forge() }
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
        ctx.globalAlpha = (1 - p) * 0.35
        ctx.fillStyle = "#5a4a4a"
        const r = 2 + p * 5
        ctx.fillRect(Math.round(s.x + Math.sin(time + k) * 3 * p - r / 2), Math.round(y - p * 26 - r / 2), Math.round(r), Math.round(r))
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
        ctx.globalAlpha = (1 - p) * 0.3
        ctx.fillStyle = "#d8c8c0"
        ctx.fillRect(Math.round(s.x + (s.x < W / 2 ? 12 : -12) + Math.sin(time * 2 + k) * 2), Math.round(y + 22 - p * 14), 3, 2)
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
const calderas: { hot?: HTMLCanvasElement | null; cold?: HTMLCanvasElement | null } = {}
export function calderaArt(hot: boolean): HTMLCanvasElement | null {
  const key = hot ? "hot" : "cold"
  if (calderas[key] !== undefined) return calderas[key] ?? null
  const c = canvas(W, H)
  const g = c?.getContext("2d")
  if (!c || !g) return (calderas[key] = null)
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
        if (hot && glow > 0.3 && (ledge < 0.07 || shade > 0.14)) col = band(lit, glow, x, y)
        // Cracks of fire in the low wall.
        const vein = Math.abs(fbm(u / 1.3, h * 6, 370, 99, 99) - 0.5)
        if (vein < 0.018 && h < 0.6) col = hot ? band(LAVA, 0.35 + glow * 0.6, x, y) : rgb("#3a1006")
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
  calderas[key] = c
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

/* The volcano alive: lavafalls shimmering where the rivers pour into the
   lake, the lake's heart beating, bubbles on it, smoke rising off it, and
   now and then a small eruption flinging lava up from it. */
function paintVolcano(ctx: CanvasRenderingContext2D, time: number): void {
  for (const p of lavafallSpots()) {
    for (let k = 0; k < 8; k++) {
      const bright = (k + Math.floor(time * 24)) % 4 < 2
      ctx.fillStyle = bright ? "#fff4c0" : "#ffb030"
      ctx.fillRect(p.x, p.y + k - 4, 1, 1)
    }
    const s = (time * 0.8 + p.x * 0.01) % 1
    ctx.globalAlpha = (1 - s) * 0.35
    ctx.fillStyle = "#d8c0b0"
    ctx.fillRect(p.x - 1, Math.round(p.y + 4 - s * 10), 3, 2)
    ctx.globalAlpha = 1
  }
  // The lake's heartbeat.
  const beat = (time % 3.2) / 3.2
  ctx.save()
  ctx.beginPath()
  ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 0, 0, Math.PI * 2)
  ctx.clip()
  const r = 6 + beat * 90
  const g = ctx.createRadialGradient(LAKE.x, LAKE.y, Math.max(1, r - 14), LAKE.x, LAKE.y, r)
  g.addColorStop(0, "rgba(255, 140, 40, 0)")
  g.addColorStop(0.7, `rgba(255, 180, 70, ${0.2 * (1 - beat)})`)
  g.addColorStop(1, "rgba(255, 140, 40, 0)")
  ctx.fillStyle = g
  ctx.fillRect(0, 0, W, H)
  // Round bubbles swelling and bursting on the lake.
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
      const R = Math.ceil(rad)
      for (let yy = -R; yy <= R; yy++) {
        const ww = Math.round(Math.sqrt(Math.max(0, rad * rad - yy * yy)))
        ctx.fillStyle = yy < 0 ? "#ffd060" : "#ff8a2a"
        ctx.fillRect(x - ww, y + yy, ww * 2 + 1, 1)
      }
      ctx.fillStyle = "#fff4c0"
      ctx.fillRect(x - 1, y - Math.floor(rad / 2), 1, 1)
    } else {
      const k = (p - 0.7) / 0.3
      ctx.globalAlpha = 1 - k
      ctx.strokeStyle = "#ffb040"
      ctx.beginPath()
      ctx.ellipse(x, y, 2 + k * 6, (2 + k * 6) * 0.5, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = 1
    }
  }
  ctx.restore()
  // Smoke rising off the crater, drifting.
  for (let i = 0; i < 6; i++) {
    const p = (time * 0.12 + i / 6) % 1
    const x = LAKE.x - 50 + i * 20 + Math.sin(time * 0.5 + i) * 6 + p * 14
    const y = LAKE.y - 10 - p * 120
    const rr = 6 + p * 14
    const sg = ctx.createRadialGradient(x, y, 0, x, y, rr)
    sg.addColorStop(0, `rgba(60, 44, 40, ${(1 - p) * 0.28})`)
    sg.addColorStop(1, "rgba(60, 44, 40, 0)")
    ctx.fillStyle = sg
    ctx.fillRect(x - rr, y - rr, rr * 2, rr * 2)
  }
  // A small eruption every few seconds: lava flung up out of the lake.
  const e = time % 5.3
  if (e < 1.2) {
    const n = Math.floor(time / 5.3)
    const ex = LAKE.x + (hash(n, 1, 383) - 0.5) * 80
    const ey = LAKE.y + (hash(n, 2, 383) - 0.5) * 20
    for (let d = 0; d < 12; d++) {
      const vx = (hash(n, d, 384) - 0.5) * 60
      const vy = -50 - hash(n, d, 385) * 50
      const px = ex + vx * e
      const py = ey + vy * e + 60 * e * e
      if (py > ey + 4) continue
      ctx.fillStyle = e < 0.5 ? "#fff4c0" : "#ff8a2a"
      ctx.fillRect(Math.round(px) - 1, Math.round(py), 3, 1)
      ctx.fillRect(Math.round(px), Math.round(py) - 1, 1, 3)
    }
  }
}
