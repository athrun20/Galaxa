import { H, W } from "./engine-parts/shared"
import { type RGB, canvas, dither, lazyRecord, fbm, hash, muteLane, put, rgb, scrollStrip } from "./atmosphere"

/* World 5, FROST SECTOR (stages 21 to 25): the ship goes deeper into the
   cold to cool the power source, a different place each stage.
     21: the approach: the ice planet ahead (the world's picture), with an
         aurora rippling over it and glints on its ice.
     22: the ice rings: flying along the planet's frozen rings, boulders of
         ice on both sides, the planet's edge beside them.
     23: skimming the surface: low over a glacier at sunrise, gold and blue
         snow, crevasses, frozen lakes mirroring the sky, ridges of rock.
     24: the blizzard: snow blowing sideways over a dim ice field, spires of
         ice, and the ghosts of huge dead things showing between gusts.
     25: the Leviathan's lair: a frozen sea broken into floes, black water
         between them, something huge under the ice.
   Each place is a strip painted once in hard pixels that wraps top to
   bottom, streaming down past the ship; live touches go over it. Down the
   middle, where the enemies fly, everything is kept dim. */

const STRIP = 192
const wrapY = (y: number) => ((Math.round(y) % STRIP) + STRIP) % STRIP

type Glint = { x: number; y: number }
type Scene = { strip: HTMLCanvasElement | null; back: HTMLCanvasElement | null; glints: Glint[]; ghost: HTMLCanvasElement | null }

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

// A chunk of ice (or frozen rock) with flat, cut faces: a few corners at
// random distances, each face shaded by which way it turns to the light
// (from the top left), a flat top, a bright edge where it catches the
// light, a dark one where it turns away.
function facetRock(img: ImageData, cx: number, cy: number, r: number, seed: number, wrap = true, rock = false): void {
  const tones = rock ? ["#121016", "#26222c", "#423c48", "#66606c", "#8e8894"].map(rgb) : ["#0c2244", "#1c4478", "#3874ac", "#78b4e0", "#d4f0ff"].map(rgb)
  const cap = ["#9ac8e8", "#d4f0ff"].map(rgb)
  const corners = 5 + Math.floor(hash(seed, 1, 281) * 4)
  const rad = Array.from({ length: corners }, (_, k) => r * (0.62 + hash(seed, k, 282) * 0.5))
  const spin = hash(seed, 2, 283) * Math.PI * 2
  const edgeAt = (a: number) => {
    const f = (((a - spin) / (Math.PI * 2)) % 1 + 1) % 1 * corners
    const k0 = Math.floor(f) % corners
    const k1 = (k0 + 1) % corners
    return (rad[k0] ?? r) + ((rad[k1] ?? r) - (rad[k0] ?? r)) * (f - Math.floor(f))
  }
  const inside = (x: number, y: number) => Math.hypot(x, y) <= edgeAt(Math.atan2(y, x))
  const R = Math.ceil(r * 1.2)
  for (let y = -R; y <= R; y++) {
    for (let x = -R; x <= R; x++) {
      if (!inside(x, y)) continue
      const a = Math.atan2(y, x)
      const d = Math.hypot(x, y) / edgeAt(a)
      // Which face: its middle direction against the light.
      const f = Math.floor((((a - spin) / (Math.PI * 2)) % 1 + 1) % 1 * corners)
      const mid = spin + ((f + 0.5) / corners) * Math.PI * 2
      const lit = -(Math.cos(mid) * 0.7 + Math.sin(mid) * 0.7)
      const v = d < 0.42 ? 0.68 : 0.45 + lit * 0.4
      let c = band(tones, v, x + 64 + seed, y + 64)
      if (rock && d < 0.5 && fbm((x + seed) / 2, y / 2, 284, 99, 99) > 0.45) c = band(cap, 0.3 + lit * 0.4, x, y)
      if (!inside(x + 1, y + 1)) c = tones[0]!
      else if (!inside(x - 1, y - 1)) c = rock ? tones[4]! : rgb("#ffffff")
      const py = wrap ? wrapY(cy + y) : Math.round(cy + y)
      put(img, Math.round(cx + x), py, c)
    }
  }
}

// A crevasse: a crack in the ice, widest in the middle and closing to a
// point at each end. Inside, layers of blue: a sunlit lip and pale wall on
// one side, deepening to navy, the far wall in shadow.
function crevasse(img: ImageData, x0: number, y0: number, len: number, angle: number, w: number, seed: number): void {
  const layers = ["#f6d8bc", "#a8d8f4", "#5c9ad0", "#2a5c9c", "#123468", "#06142e"].map(rgb)
  const shade = rgb("#1c3062")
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
    put(img, xi - 1, yi, layers[0]!)
    for (let k = 0; k < width; k++) {
      const depth = width === 1 ? 4 : Math.min(5, 1 + Math.round((k / (width - 1)) * 4))
      put(img, xi + k, yi, layers[depth]!)
    }
    put(img, xi + width, yi, shade)
    put(img, xi + width + 1, yi, mix(shade, rgb("#5a6aa0"), 0.5))
  }
}

/* 22: the ice rings. A fixed back (space and the planet, banded, with a
   bright rim) and a strip of the rings over it: lanes of dust in blue,
   gold and lilac, brighter on the sunlit side, and cut chunks of ice and
   frozen rock, thick at the sides, thin in the gap down the middle. */
function rings(): Scene {
  const back = canvas(W, H)
  const bg = back?.getContext("2d")
  if (back && bg) {
    const img = bg.createImageData(W, H)
    const sky = rgb("#030816")
    const body = ["#081630", "#14305a", "#265684", "#4a86b4", "#8ac0e0", "#d0ecfa"].map(rgb)
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let c = sky
        if (hash(x, y, 221) > 0.994) c = hash(x, y, 222) > 0.5 ? rgb("#d6f4ff") : rgb("#6a90c0")
        // The planet, off to the right, lit from the left: bands of cloud,
        // swirls of storm, a soft edge of air.
        const dx = x - (W + 56)
        const dy = y - 70
        const d = Math.hypot(dx, dy) / 122
        if (d < 1) {
          const lit = Math.max(0, -dx / 122) * Math.sqrt(1 - d * d) + 0.1
          const bands = 0.5 + 0.5 * Math.sin(y * 0.22 + fbm(x / 20, y / 10, 223, 99, 99) * 4)
          const storm = fbm(x / 8, y / 5, 224, 99, 99)
          let v = lit * 0.75 + bands * 0.18
          if (storm > 0.62) v += 0.22
          c = band(body, v, x, y)
          if (d > 0.975) c = mix(c, rgb("#a8e0ff"), 0.7)
        } else if (d < 1.03) c = mix(sky, rgb("#4a8ac0"), (1.03 - d) / 0.03 * 0.6)
        put(img, x, y, c)
      }
    }
    bg.putImageData(img, 0, 0)
  }
  const { strip, glints } = make(
    (img, glints) => {
      const lanes = [
        ["#16263e", "#28446a", "#426896", "#7096c0"],
        ["#2a2620", "#4a4232", "#766a4c", "#a89a72"],
        ["#221c32", "#3a3054", "#5c5080", "#8a7cb0"],
      ].map((l) => l.map(rgb))
      for (let y = 0; y < STRIP; y++) {
        for (let x = 0; x < W; x++) {
          const side = Math.min(1, Math.abs(x - W / 2) / 70)
          const wav = x + fbm(x / 7, y / 24, 224, 23, 8) * 8
          const lane = Math.floor(wav / 7)
          const ringlet = 0.5 + 0.5 * Math.sin(wav * 0.9)
          const dens = side * side * (0.35 + 0.45 * ringlet) + fbm(x / 3, y / 8, 225, 54, 24) * 0.3
          if (dens + dither(x, y) * 0.3 < 0.5) continue
          const tones = lanes[((lane % 3) + 3) % 3]!
          // The sun's side (left) brighter.
          const sun = x < W / 2 ? 0.18 : -0.05
          put(img, x, y, band(tones, (dens - 0.45) * 1.6 + sun, x, y))
        }
      }
      for (let i = 0; i < 40; i++) {
        const left = i % 2 === 0
        const x = left ? 4 + hash(i, 1, 226) * 38 : W - 4 - hash(i, 1, 226) * 38
        const y = hash(i, 2, 226) * STRIP
        const r = 2 + hash(i, 3, 226) * (i % 5 === 0 ? 7 : 4)
        facetRock(img, x, y, r, i + 1, true, i % 4 === 1)
        if (r > 4 && i % 4 !== 1) glints.push({ x: Math.round(x - r * 0.4), y: wrapY(y - r * 0.4) })
      }
      for (let i = 0; i < 5; i++) facetRock(img, 50 + hash(i, 4, 227) * 60, hash(i, 5, 227) * STRIP, 1.5 + hash(i, 6, 227), i + 60)
    },
    120,
    false,
  )
  return { strip, back, glints, ghost: null }
}

/* 23: skimming a glacier at sunrise: the sun low on the left, so every
   rise in the snow is gold on one side and blue on the other, wind ripples,
   crevasses with layered blue walls, frozen lakes mirroring the pink sky,
   and ridges of dark rock casting long shadows. */
function glacier(): Scene {
  const { strip, glints } = make((img, glints) => {
    const snow = ["#1a2c5c", "#2c4480", "#4a62a0", "#7a84b8", "#b2a4c4", "#e2bab4", "#f8d6b4"].map(rgb)
    const hgt = (x: number, y: number) => fbm(x / 30, y / 24, 231, 99, 8) * 1.2 + fbm(x / 12, y / 12, 232, 99, 16) * 0.15
    const shade = new Float32Array(W * STRIP)
    for (let y = 0; y < STRIP; y++) {
      for (let x = 0; x < W; x++) {
        // Light from the low sun on the left: slopes facing it glow.
        const slope = hgt(x - 1, y - 0.5) - hgt(x + 1, y + 0.5)
        const ripple = Math.sin(x * 0.45 + y * 0.8 + fbm(x / 14, y / 16, 233, 99, 12) * 6) * 0.04
        const v = 0.42 + slope * 2.4 + ripple + (1 - x / W) * 0.14
        shade[y * W + x] = v
        put(img, x, y, band(snow, v, x, y))
      }
    }
    // Rock ridges: their long shadows first (down and to the right, away
    // from the sun), then the rock: dark, its sunlit edge warm.
    const rocks: [number, number, number][] = []
    for (let i = 0; i < 5; i++) {
      const left = i % 2 === 0
      const x0 = left ? 6 + hash(i, 1, 239) * 18 : W - 26 + hash(i, 1, 239) * 18
      const y0 = hash(i, 2, 239) * STRIP
      const n = 3 + Math.floor(hash(i, 3, 239) * 4)
      for (let k = 0; k < n; k++) rocks.push([x0 + (hash(i, k, 250) - 0.5) * 8, y0 + k * 3.5 + hash(i, k, 251) * 3, 1.5 + hash(i, k, 240) * 3.5])
    }
    for (const [cx, cy, r] of rocks) {
      for (let s = 1; s < 9; s++) {
        for (let yy = -r; yy <= r; yy++) {
          for (let xx = -r; xx <= r; xx++) {
            if (xx * xx + yy * yy > r * r) continue
            const px = Math.round(cx + xx + s * 1.2)
            const py = wrapY(cy + yy + s * 0.7)
            if (px < 0 || px >= W) continue
            put(img, px, py, band(snow, (shade[py * W + px] ?? 0.5) - 0.32, px, py))
          }
        }
      }
    }
    for (const [cx, cy, r] of rocks) {
      for (let yy = -r; yy <= r; yy++) {
        for (let xx = -r; xx <= r; xx++) {
          const e = r * (0.75 + 0.35 * hash(Math.round(xx + cx), Math.round(yy), 241))
          if (Math.hypot(xx, yy) > e) continue
          let c = rgb(xx + yy < -r * 0.6 ? "#c89070" : xx + yy < 0 ? "#4a3a44" : "#221a24")
          if (yy < -r * 0.4 && hash(Math.round(cx + xx), Math.round(cy + yy), 242) > 0.5) c = rgb("#f0d0c0")
          put(img, Math.round(cx + xx), wrapY(cy + yy), c)
        }
      }
    }
    // Frozen lakes, mirroring the dawn: pink at the top to violet to deep
    // blue, a streak of sun across them, cracks, a sunlit snowy rim.
    const lakes = [
      [24, 44, 18, 11],
      [134, 124, 18, 13],
      [30, 160, 12, 8],
    ]
    const sky = ["#1c2a5a", "#3a3a7a", "#6a4a8a", "#a46a96", "#d89aa4", "#f4c4b0"].map(rgb)
    for (const [cx = 0, cy = 0, rx = 1, ry = 1] of lakes) {
      for (let y = -ry - 2; y <= ry + 2; y++) {
        for (let x = -rx - 2; x <= rx + 2; x++) {
          const a = Math.atan2(y, x)
          const shore = 1 + (fbm(a * 1.5 + 9, cx, 259, 99, 99) - 0.5) * 0.6
          const d = ((x * x) / (rx * rx) + (y * y) / (ry * ry)) / (shore * shore)
          if (d > 1.3) continue
          const py = wrapY(cy + y)
          if (d > 1) {
            put(img, cx + x, py, rgb(x < 0 ? "#f6d4bc" : "#6a7ab0"))
            continue
          }
          let c = band(sky, 0.85 - (y + ry) / (ry * 2) * 0.9, x + 99, y + 99)
          if (Math.abs(y + ry * 0.15) < 1 && Math.abs(x) < rx * 0.7) c = rgb("#fff0d8")
          put(img, cx + x, py, c)
        }
      }
      for (let k = 0; k < 4; k++) {
        let x = cx + (hash(k, cx, 233) - 0.5) * rx
        let y = cy + (hash(k, cy, 234) - 0.5) * ry
        let a = hash(k, 7, 235) * Math.PI * 2
        for (let s = 0; s < 14; s++) {
          a += (hash(k, s, 236) - 0.5) * 0.9
          x += Math.cos(a)
          y += Math.sin(a)
          if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 > 0.92) break
          put(img, Math.round(x), wrapY(y), rgb("#e8d8f0"))
        }
      }
      glints.push({ x: cx - Math.round(rx * 0.3), y: wrapY(cy - ry * 0.15) })
    }
    for (let i = 0; i < 18; i++) {
      const left = i % 2 === 0
      const x = left ? 4 + hash(i, 1, 238) * 40 : W - 4 - hash(i, 1, 238) * 40
      crevasse(img, x, hash(i, 2, 238) * STRIP, 16 + hash(i, 3, 238) * 38, (left ? 1 : -1) * (0.25 + hash(i, 4, 238) * 0.5), i % 4 === 0 ? 5 : i % 2 ? 3 : 4, i + 1)
    }
    for (let i = 0; i < 26; i++) {
      const x = Math.round(hash(i, 8, 240) * W)
      const y = Math.round(hash(i, 9, 240) * STRIP)
      if ((shade[y * W + x] ?? 0) > 0.55) glints.push({ x, y })
    }
  }, 120)
  return { strip, back: null, glints, ghost: null }
}

/* 24: the blizzard: a dim ice field with spires of ice standing up out of
   it, leaning away, lit on one face, shadowed on the other, their shadows
   streaking off. Behind the snow, a ghost layer: the ribs of something huge
   and long dead, and broken frozen pillars, that show only between gusts. */
function blizzard(): Scene {
  const { strip, glints } = make((img, glints) => {
    const field = ["#141e30", "#1c2a40", "#263a52", "#324a64", "#405a76"].map(rgb)
    for (let y = 0; y < STRIP; y++) {
      for (let x = 0; x < W; x++) {
        const v = fbm(x / 20, y / 16, 241, 99, 12) * 0.8 + fbm(x / 4, y / 8, 242, 40, 24) * 0.25 + Math.sin(x * 0.4 + y * 1.1) * 0.04
        put(img, x, y, band(field, v, x, y))
      }
    }
    const lit = ["#46688e", "#6a8eb4", "#98bad8"].map(rgb)
    const dark = ["#18283e", "#24385a", "#34507a"].map(rgb)
    const spires: [number, number, number, number][] = []
    for (let i = 0; i < 10; i++) {
      const left = i % 2 === 0
      const cx = left ? 8 + hash(i, 1, 243) * 26 : W - 8 - hash(i, 1, 243) * 26
      const cy = hash(i, 2, 243) * STRIP
      const n = 1 + Math.floor(hash(i, 3, 243) * 3)
      for (let k = 0; k < n; k++) spires.push([cx + (k - 1) * 8 + hash(i, k, 244) * 3, cy + k * 6, 18 + hash(i, k, 245) * 18, 4 + hash(i, k, 246) * 4])
    }
    // Shadows, then the spires (lower ones in front).
    for (const [cx, cy, h, w] of spires) {
      for (let s = 0; s < h * 0.9; s++) {
        const k = 1 - s / (h * 0.9)
        const half = Math.max(0, Math.round(w * k))
        for (let x = -half; x <= half; x++) put(img, Math.round(cx + x + s * 0.8), wrapY(cy + s * 0.5 + 1), rgb("#0c1422"))
      }
    }
    spires.sort((a, b) => a[1] - b[1])
    for (const [cx, cy, h, w] of spires) {
      // From its base up to its tip, leaning up and a little left.
      for (let s = 0; s < h; s++) {
        const k = 1 - s / h
        const half = Math.max(0, w * k)
        const mx = cx - s * 0.18
        const y = wrapY(cy - s)
        for (let x = -Math.ceil(half); x <= Math.ceil(half); x++) {
          if (Math.abs(x) > half + 0.3) continue
          const leftFace = x < 0
          const t = (Math.abs(x) / Math.max(1, half)) * 0.6 + (s / h) * 0.4
          let c = leftFace ? band(lit, 0.9 - t * 0.6, x + 40, s) : band(dark, 0.3 + (1 - t) * 0.4, x + 40, s)
          if (x === 0 || x === -1) c = leftFace ? lit[2]! : c
          put(img, Math.round(mx + x), y, c)
        }
      }
      put(img, Math.round(cx - h * 0.18), wrapY(cy - h), rgb("#eaf6ff"))
    }
    for (let i = 0; i < 12; i++) glints.push({ x: Math.round(hash(i, 5, 247) * W), y: Math.round(hash(i, 6, 247) * STRIP) })
  }, 90)
  // The ghost layer, on its own so it can come and go with the storm.
  const { strip: ghost } = make(
    (img) => {
      const bone = ["#0e1824", "#1a2838", "#2a3e54"].map(rgb)
      // Ribs: long curved arcs reaching in from the left, one after another.
      for (let i = 0; i < 6; i++) {
        const y0 = i * 32 + 6
        for (let s = 0; s < 70; s++) {
          const x = -6 + s
          const y = y0 + Math.sin((s / 70) * Math.PI) * -14 + s * 0.15
          const thick = 3 - s / 35
          for (let k = -Math.ceil(thick); k <= Math.ceil(thick); k++) put(img, x, wrapY(y + k), bone[k < 0 ? 2 : k === 0 ? 1 : 0]!)
        }
      }
      // Broken frozen pillars on the right.
      for (let i = 0; i < 4; i++) {
        const cx = W - 16 - hash(i, 1, 248) * 18
        const cy = i * 48 + 10 + hash(i, 2, 248) * 20
        const h = 18 + hash(i, 3, 248) * 14
        for (let y = 0; y < h; y++) {
          const broken = y > h - 4 && hash(i, y, 249) > 0.5
          if (broken) continue
          for (let x = -4; x <= 4; x++) put(img, Math.round(cx + x), wrapY(cy + y), bone[x < -2 ? 2 : x > 2 ? 0 : 1]!)
        }
      }
    },
    0,
    false,
  )
  return { strip, back: null, glints, ghost }
}

/* 25: the frozen sea: floes of dark ice with frosted, broken edges, black
   water between them, frozen bubbles, and a huge dark shape under the ice.
   Live over it: shafts of light and glowing things drifting in the deep. */
function frozenSea(): Scene {
  const { strip, glints } = make((img, glints) => {
    const pts: [number, number, number][] = []
    for (let gy = 0; gy < 6; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        pts.push([gx * 36 + 6 + hash(gx, gy, 251) * 26, gy * 32 + 4 + hash(gx, gy, 252) * 24, hash(gx, gy, 253)])
      }
    }
    const ice = ["#0a1830", "#12264a", "#1a3662", "#26487a", "#34608e"].map(rgb)
    const water = rgb("#02050c")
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
        const body = Math.abs(x - (W / 2 + Math.sin((y / STRIP) * Math.PI * 2) * 34)) < 12 + Math.sin((y / STRIP) * Math.PI * 4) * 3
        let c: RGB
        if (gap < 1.6) c = water
        else if (gap < 2.6) c = hash(x, y, 257) > 0.55 ? rgb("#e4f6ff") : rgb("#7ab4e0")
        else if (gap < 4) c = band(ice, 0.75, x, y)
        else {
          const v = 0.2 + tone * 0.45 + fbm(x / 9, y / 8, 254, 18, 24) * 0.4
          c = band(ice, v, x, y)
          if (body) c = mix(c, rgb("#02060e"), 0.55)
        }
        put(img, x, y, c)
        if (gap < 1.6 && hash(x, y, 255) > 0.93) glints.push({ x, y })
      }
    }
    for (let i = 0; i < 70; i++) {
      const x = Math.round(hash(i, 1, 256) * W)
      const y = Math.round(hash(i, 2, 256) * STRIP)
      put(img, x, y, rgb("#5a8ab8"))
      if (i % 3 === 0) put(img, x + 1, y, rgb("#3a6a98"))
    }
  }, 100)
  return { strip, back: null, glints: glints.filter((_, i) => i % 3 === 0).slice(0, 60), ghost: null }
}

type Scenes = Record<22 | 23 | 24 | 25, Scene>
let scenes: Scenes | null = null
function prepare(): Scenes {
  if (!scenes) scenes = lazyRecord<Scenes>({ 22: rings, 23: glacier, 24: blizzard, 25: frozenSea })
  return scenes
}

// How fast each place streams by (pixels a second).
const SPEED: Record<number, number> = { 22: 16, 23: 14, 24: 22, 25: 5 }

/* The near layer: things passing close to the ship, faster than the
   ground, at the sides: chunks of ice and rock in the rings, wisps of
   snow blown off the glacier, shards of floating ice over the sea. Made
   once. */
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
function nearLayer(n: number): Near[] {
  if (!nears) {
    const chunk = (r: number, seed: number, rock: boolean) => sprite(r * 3, r * 3, (img) => facetRock(img, r * 1.5, r * 1.5, r, seed, false, rock))
    const wisp = (w: number, seed: number) =>
      sprite(w, 10, (img) => {
        for (let y = 0; y < 10; y++) {
          for (let x = 0; x < w; x++) {
            const k = Math.sin((x / w) * Math.PI) * (1 - Math.abs(y - 5) / 5)
            if (k + (hash(x, y, seed) - 0.5) * 0.5 < 0.35) continue
            const o = (y * w + x) * 4
            img.data[o] = 240
            img.data[o + 1] = 230
            img.data[o + 2] = 236
            img.data[o + 3] = Math.round(80 + k * 120)
          }
        }
      })
    nears = {
      22: [
        { img: chunk(9, 91, false), x: -8, speed: 46, gap: 150 },
        { img: chunk(13, 92, true), x: W - 28, speed: 58, gap: 210 },
        { img: chunk(7, 93, false), x: 4, speed: 64, gap: 260 },
        { img: chunk(11, 94, false), x: W - 22, speed: 40, gap: 180 },
      ],
      23: [
        { img: wisp(34, 95), x: -6, speed: 44, gap: 160 },
        { img: wisp(28, 96), x: W - 26, speed: 52, gap: 200 },
      ],
      25: [
        { img: chunk(6, 97, false), x: 2, speed: 18, gap: 220 },
        { img: chunk(8, 98, false), x: W - 22, speed: 14, gap: 260 },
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
    const span = H + p.gap
    const y = ((time * p.speed + i * 97) % span) - p.img.height
    if (y > H) continue
    ctx.drawImage(p.img, p.x, Math.round(y))
  }
}

/* The light of each place: cold starlight in the rings, the low sun over
   the glacier (warm from the top left), the whiteout's flat glare in the
   blizzard, deep blue closing in over the sea. */
function paintLight(ctx: CanvasRenderingContext2D, n: number, time: number): void {
  if (n === 22) {
    const g = ctx.createLinearGradient(0, 0, W, 0)
    g.addColorStop(0, "rgba(255, 236, 200, 0.08)")
    g.addColorStop(0.5, "rgba(255, 236, 200, 0)")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  } else if (n === 23) {
    const g = ctx.createRadialGradient(-10, 10, 4, -10, 10, 190)
    g.addColorStop(0, "rgba(255, 196, 140, 0.3)")
    g.addColorStop(0.5, "rgba(255, 160, 130, 0.08)")
    g.addColorStop(1, "rgba(255, 160, 130, 0)")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  } else if (n === 24) {
    ctx.fillStyle = `rgba(214, 228, 242, ${0.06 + blizzardGust(time) * 0.08})`
    ctx.fillRect(0, 0, W, H)
  } else if (n === 25) {
    const g = ctx.createRadialGradient(W / 2, H / 2, 40, W / 2, H / 2, 130)
    g.addColorStop(0, "rgba(2, 8, 24, 0)")
    g.addColorStop(1, "rgba(2, 8, 24, 0.5)")
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }
}

// Under the frozen sea (25): slow shafts of light slanting down through the
// ice, and soft glowing things drifting in the deep.
let glowDot: HTMLCanvasElement | null | undefined
function paintDeep(ctx: CanvasRenderingContext2D, time: number): void {
  for (let i = 0; i < 3; i++) {
    const x = ((time * 4 + i * 60) % (W + 80)) - 40
    ctx.globalAlpha = 0.05 + 0.03 * Math.sin(time * 0.7 + i)
    ctx.fillStyle = "#7ac8ff"
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x + 14, 0)
    ctx.lineTo(x + 54, H)
    ctx.lineTo(x + 30, H)
    ctx.closePath()
    ctx.fill()
  }
  if (glowDot === undefined) {
    glowDot = canvas(9, 9)
    const g = glowDot?.getContext("2d")
    if (g) {
      const r = g.createRadialGradient(4.5, 4.5, 0, 4.5, 4.5, 4.5)
      r.addColorStop(0, "rgba(150, 255, 230, 0.9)")
      r.addColorStop(0.4, "rgba(80, 220, 210, 0.35)")
      r.addColorStop(1, "rgba(80, 220, 210, 0)")
      g.fillStyle = r
      g.fillRect(0, 0, 9, 9)
    }
  }
  if (!glowDot) return
  for (let i = 0; i < 9; i++) {
    const x = (i * 41 + Math.sin(time * 0.3 + i * 1.7) * 14 + 400) % W
    const y = (i * 53 + time * (3 + (i % 3)) + Math.cos(time * 0.4 + i) * 6) % H
    ctx.globalAlpha = 0.35 + 0.3 * Math.sin(time * 1.6 + i * 2.1)
    ctx.drawImage(glowDot, Math.round(x) - 4, Math.round(y) - 4)
  }
  ctx.globalAlpha = 1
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
export function paintAurora(ctx: CanvasRenderingContext2D, time: number, strength = 1): void {
  for (let r = 0; r < 3; r++) {
    const baseY = 26 + r * 14
    for (let x = 0; x < W; x += 2) {
      const y = baseY + Math.sin(x * 0.045 + time * 0.6 + r * 1.7) * 6 + Math.sin(x * 0.11 - time * 0.9 + r) * 2
      const glow = 0.5 + 0.5 * Math.sin(x * 0.07 + time * 1.3 + r * 2.1)
      const len = 6 + Math.round(glow * 10)
      for (let k = 0; k < len; k++) {
        ctx.globalAlpha = Math.min(1, (1 - k / len) * (0.14 + glow * 0.22) * strength)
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
      paintApproachAlive(ctx, time)
      paintSnow(ctx, time, 12, 0)
    }
    ctx.globalAlpha = 1
    return
  }
  const scene = prepare()[n as 22 | 23 | 24 | 25]
  const t = calm ? 0 : time
  const off = t * (SPEED[n] ?? 10)
  if (scene.back) ctx.drawImage(scene.back, 0, 0)
  if (n === 22 && !calm && alpha >= 0.5) paintPlanetStorms(ctx, time)
  if (scene.strip) scrollStrip(ctx, scene.strip, -off)
  else {
    ctx.fillStyle = "#040814"
    ctx.fillRect(0, 0, W, H)
  }
  ctx.globalAlpha = 1
  if (calm || alpha < 0.5) {
    paintLight(ctx, n, time)
    return
  }
  if (n === 25) paintDeep(ctx, time)
  paintGlints(ctx, scene.glints, off, time)
  // The ghosts in the storm show only between gusts.
  if (scene.ghost) {
    ctx.globalAlpha = Math.min(1, 0.25 + (1 - blizzardGust(time)) * 0.45 + thundersnow(time) * 0.5)
    scrollStrip(ctx, scene.ghost, -off)
    ctx.globalAlpha = 1
  }
  if (n === 24) paintBeast(ctx, time)
  if (n === 25) paintSeaAlive(ctx, scene.glints, off, time)
  paintLight(ctx, n, time)
  paintNear(ctx, n, time)
  if (n === 22) paintRingsAlive(ctx, time)
  if (n === 23) {
    paintGlacierAlive(ctx, time)
    paintSnow(ctx, time, 10, 6)
  }
  if (n === 24) {
    paintStorm(ctx, time)
    paintFlash(ctx, time)
  }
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

/* The timings of the world's events, so the sounds can keep in step with
   the pictures: an ice geyser on the planet (21), two chunks of ice
   smashing together in the rings (22), a flock of snow birds crossing the
   glacier (23), thundersnow lighting the blizzard and a giant shape walking
   through it (24), and a crack racing across the frozen sea (25). */
export const FROST_EVENTS = { plume: 5.3, smash: 4.1, flock: 9, flash: 8.3, beast: 13, beastAt: 5, crack: 6.1 }

// A soft round puff (mist, snow, frost breath).
function haze(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgbText: string, a: number): void {
  if (a <= 0.01 || r <= 0.5) return
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(${rgbText}, ${a})`)
  g.addColorStop(1, `rgba(${rgbText}, 0)`)
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}

// A round blob of `r` pixels' radius.
function dot(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, col: string): void {
  ctx.fillStyle = col
  const R = Math.ceil(r)
  for (let yy = -R; yy <= R; yy++) {
    const w = Math.round(Math.sqrt(Math.max(0, r * r - yy * yy)))
    if (w === 0 && Math.abs(yy) > r - 0.3) continue
    ctx.fillRect(Math.round(x) - w, Math.round(y) + yy, w * 2 + 1, 1)
  }
}

// A sparkle: a bright point with a cross of light, `k` from 0 to 1.
function sparkle(ctx: CanvasRenderingContext2D, x: number, y: number, k: number, col = "#ffffff"): void {
  if (k <= 0) return
  ctx.globalAlpha = Math.min(1, k)
  ctx.fillStyle = col
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
  if (k > 0.5) {
    const len = k > 0.85 ? 2 : 1
    ctx.fillStyle = "#c8ecff"
    ctx.fillRect(Math.round(x) - len, Math.round(y), len * 2 + 1, 1)
    ctx.fillRect(Math.round(x), Math.round(y) - len, 1, len * 2 + 1)
  }
  ctx.globalAlpha = 1
}

/* 21, the approach: geysers of ice erupting off the planet's edge, plumes
   of glittering crystals fanning out into space and drifting; and motes of
   ice drifting past, catching the light. */
const PLANET = { x: 170, y: 105, r: 70 }
const PLUME_ANGLES = [Math.PI * 0.86, Math.PI * 1.04, Math.PI * 1.2, Math.PI * 0.72]
function paintApproachAlive(ctx: CanvasRenderingContext2D, time: number): void {
  for (let back = 2; back >= 0; back--) {
    const n = Math.floor(time / FROST_EVENTS.plume) - back
    if (n < 0) continue
    const e = time - n * FROST_EVENTS.plume
    const a = PLUME_ANGLES[n % PLUME_ANGLES.length] ?? Math.PI
    const bx = PLANET.x + Math.cos(a) * PLANET.r
    const by = PLANET.y + Math.sin(a) * PLANET.r
    // Out from the edge, fanning, slowing, drifting away.
    for (let i = 0; i < 40; i++) {
      const born = hash(n, i, 431) * 1.6
      const age = e - born
      if (age < 0 || age > 9) continue
      const spread = (hash(n, i, 432) - 0.5) * 0.8
      const sp = 18 + hash(n, i, 433) * 30
      const dist = sp * (1 - Math.exp(-age * 0.6)) / 0.6
      const x = bx + Math.cos(a + spread) * dist
      const y = by + Math.sin(a + spread) * dist + age * 1.5
      const fade = 1 - age / 9
      if (i % 3 === 0) haze(ctx, x, y, 4 + age * 2, "190, 230, 255", 0.35 * fade)
      const tw = 0.5 + 0.5 * Math.sin(time * 6 + i * 2.3)
      sparkle(ctx, x, y, fade * (0.4 + tw * 0.6), i % 3 ? "#e8f8ff" : "#9ad8ff")
    }
    if (back === 0 && e < 1.2) {
      // The burst at its foot.
      haze(ctx, bx, by, 14 + e * 10, "200, 240, 255", 0.75 * (1 - e / 1.2))
      for (let k = 0; k < 10; k++) {
        const d = e * 30 * (0.4 + (k % 4) * 0.2)
        const ang = a + (k - 4.5) * 0.06
        ctx.fillStyle = "#ffffff"
        ctx.fillRect(Math.round(bx + Math.cos(ang) * d), Math.round(by + Math.sin(ang) * d), 1, 1)
      }
    }
  }
  // Motes of ice drifting past.
  for (let i = 0; i < 10; i++) {
    const x = (i * 47 + time * (5 + (i % 3) * 3)) % (W + 10) - 5
    const y = (i * 31 + Math.sin(time * 0.4 + i) * 10 + 20) % H
    const k = (Math.sin(time * 2.2 + i * 1.9) + 1) / 2
    sparkle(ctx, x, y, k * k, "#dff4ff")
  }
}

/* 22, the rings: lightning flickering in the storms down on the planet
   (under the rings), glittering dust streaming along the lanes, and every
   few seconds two chunks of ice drifting together and smashing apart in a
   burst of shards. */
const STORMS: [number, number][] = [
  [128, 48],
  [114, 104],
  [140, 150],
  [104, 74],
]
function paintPlanetStorms(ctx: CanvasRenderingContext2D, time: number): void {
  STORMS.forEach(([x, y], i) => {
    const p = (time + i * 1.7) % (3.1 + i * 0.5)
    if (p > 0.35) return
    const k = p < 0.08 || (p > 0.16 && p < 0.22) ? 1 : 0.4
    haze(ctx, x, y, 12, "200, 230, 255", 0.45 * k)
    haze(ctx, x, y, 4, "255, 255, 255", 0.6 * k)
  })
}
function chunk(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, spin: number): void {
  // A faceted lump of ice: lit faces up-left, dark down-right, turning.
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(spin)
  const pts = 6
  const corner = (k: number) => {
    const a = (k / pts) * Math.PI * 2
    const rr = r * (0.75 + 0.35 * hash(k, Math.round(r * 10), 434))
    return [Math.cos(a) * rr, Math.sin(a) * rr] as const
  }
  for (let k = 0; k < pts; k++) {
    const [ax, ay] = corner(k)
    const [bx, by] = corner(k + 1)
    const face = Math.cos(((k + 0.5) / pts) * Math.PI * 2 + spin + Math.PI * 0.75)
    ctx.fillStyle = face > 0.4 ? "#c8e8ff" : face > -0.2 ? "#6a9ac8" : "#24406a"
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(ax, ay)
    ctx.lineTo(bx, by)
    ctx.closePath()
    ctx.fill()
  }
  ctx.restore()
}
function paintRingsAlive(ctx: CanvasRenderingContext2D, time: number): void {
  // Dust glittering along the lanes.
  for (let i = 0; i < 22; i++) {
    const left = i % 2 === 0
    const x = left ? 6 + (i * 7) % 40 : W - 6 - (i * 7) % 40
    const y = (i * 37 + time * (24 + (i % 4) * 6)) % (H + 6) - 3
    const k = (Math.sin(time * 3 + i * 2.7) + 1) / 2
    sparkle(ctx, x, y, k > 0.7 ? (k - 0.7) * 3 : 0, i % 3 ? "#ffffff" : "#ffe8b0")
  }
  // Two chunks meeting and smashing.
  const n = Math.floor(time / FROST_EVENTS.smash)
  const e = time - n * FROST_EVENTS.smash
  const left = n % 2 === 0
  const cx = left ? 20 + hash(n, 1, 435) * 18 : W - 20 - hash(n, 1, 435) * 18
  const cy = 40 + hash(n, 2, 435) * 90 + e * 16
  const MEET = 1.4
  if (e < MEET) {
    const f = e / MEET
    const gap = (1 - f) * 22 + 3
    chunk(ctx, cx - gap, cy - gap * 0.6, 5.5, time * 0.8)
    chunk(ctx, cx + gap, cy + gap * 0.5, 4.5, -time * 1.1 + 1)
  } else if (e < MEET + 2.2) {
    const b = e - MEET
    if (b < 0.25) haze(ctx, cx, cy, 16, "230, 245, 255", 1 - b / 0.25)
    haze(ctx, cx, cy, 8 + b * 14, "200, 230, 255", 0.45 * (1 - b / 2.2))
    for (let k = 0; k < 18; k++) {
      const a = hash(n, k, 436) * Math.PI * 2
      const sp = 10 + hash(n, k, 437) * 18
      const x = cx + Math.cos(a) * sp * b
      const y = cy + Math.sin(a) * sp * b
      const fade = 1 - b / 2.2
      if (k % 3 === 0) chunk(ctx, x, y, 2.2, b * 6 + k)
      else sparkle(ctx, x, y, fade * (0.5 + 0.5 * Math.sin(time * 9 + k)), "#e8f8ff")
    }
  }
}

/* 23, the glacier at sunrise: diamond dust glittering gold and pink in the
   low sun, snow devils spinning across the snow, streamers of snow blowing
   over it, and a flock of snow birds crossing with their shadows racing
   over the ice below them. */
function paintGlacierAlive(ctx: CanvasRenderingContext2D, time: number): void {
  // Streamers of blowing snow.
  for (let i = 0; i < 8; i++) {
    const y = (i * 29 + time * 14) % H
    const x = ((time * (40 + (i % 3) * 14) + i * 61) % (W + 60)) - 30
    ctx.globalAlpha = 0.16
    ctx.fillStyle = "#fff4ec"
    ctx.fillRect(Math.round(x), Math.round(y), 14 + (i % 3) * 6, 1)
    ctx.fillRect(Math.round(x) + 6, Math.round(y) + 1, 8, 1)
  }
  ctx.globalAlpha = 1
  // Snow devils: a spinning column of snow sweeping across a side.
  for (let i = 0; i < 2; i++) {
    const p = ((time * 0.07 + i * 0.5) % 1)
    const x = i === 0 ? 12 + p * 34 : W - 12 - p * 34
    const y = 20 + ((time * 14 + i * 96) % (H - 20))
    const fade = Math.sin(p * Math.PI)
    haze(ctx, x, y - 4, 10, "255, 244, 236", 0.45 * fade)
    for (let k = 0; k < 16; k++) {
      const a = time * 7 + k * 0.63
      const rr = 2 + (k % 6) * 1.2
      ctx.globalAlpha = 0.8 * fade
      ctx.fillStyle = k % 2 ? "#ffffff" : "#ffe0cc"
      ctx.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(y + Math.sin(a) * rr * 0.45 - k * 0.8), 1, 1)
    }
    ctx.globalAlpha = 1
  }
  // Diamond dust in the low sun.
  for (let i = 0; i < 16; i++) {
    const x = (i * 41 + time * 6 + Math.sin(time * 0.5 + i) * 6) % W
    const y = (i * 53 + time * 9) % H
    const k = (Math.sin(time * 2.6 + i * 2.1) + 1) / 2
    sparkle(ctx, x, y, k > 0.6 ? (k - 0.6) * 2.5 : 0, i % 2 ? "#ffe0b0" : "#ffd0e0")
  }
  // A flock of snow birds crossing, their shadows on the ice.
  const n = Math.floor(time / FROST_EVENTS.flock)
  const e = time - n * FROST_EVENTS.flock
  const DUR = 5
  if (e < DUR) {
    const f = e / DUR
    const ltr = hash(n, 1, 438) < 0.5
    const x0 = ltr ? -20 : W + 20
    const x1 = ltr ? W + 20 : -20
    const y0 = 150 - hash(n, 2, 438) * 30
    const y1 = 30 + hash(n, 3, 438) * 30
    for (let b = 0; b < 7; b++) {
      // A V: the leader in front, the rest trailing out to both sides.
      const rank = Math.ceil(b / 2)
      const side = b % 2 ? -1 : 1
      const dx = (ltr ? -1 : 1) * rank * 6
      const dy = rank * 4 * side
      const x = x0 + (x1 - x0) * f + dx
      const y = y0 + (y1 - y0) * f + dy
      const flap = Math.floor(time * 8 + b * 1.7) % 2 === 0
      // The shadow, lower and off to the right (the sun is low on the left).
      ctx.fillStyle = "rgba(26, 36, 80, 0.5)"
      ctx.fillRect(Math.round(x + 12) - 3, Math.round(y + 16), 7, 1)
      ctx.fillRect(Math.round(x + 12), Math.round(y + 17), 1, 1)
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(Math.round(x), Math.round(y), 1, 2)
      ctx.fillStyle = "#ffe4d0"
      if (flap) {
        ctx.fillRect(Math.round(x) - 3, Math.round(y) - 2, 2, 1)
        ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 1, 1)
        ctx.fillRect(Math.round(x) + 2, Math.round(y) - 2, 2, 1)
        ctx.fillRect(Math.round(x) + 1, Math.round(y) - 1, 1, 1)
      } else {
        ctx.fillRect(Math.round(x) - 3, Math.round(y) + 1, 3, 1)
        ctx.fillRect(Math.round(x) + 1, Math.round(y) + 1, 3, 1)
      }
    }
  }
}

/* 24, the blizzard: thundersnow lighting it up every few seconds (and
   showing the ghosts in it plainly for a moment), and now and then a giant
   shape trudging through the storm far off, two pale eyes in it. */
export function thundersnow(time: number): number {
  const p = time % FROST_EVENTS.flash
  if (p > 0.5) return 0
  return p < 0.1 || (p > 0.2 && p < 0.3) ? 1 : 0.35 * (1 - p / 0.5)
}
function paintBeast(ctx: CanvasRenderingContext2D, time: number): void {
  const st = (time - FROST_EVENTS.beastAt) % FROST_EVENTS.beast
  const n = Math.floor((time - FROST_EVENTS.beastAt) / FROST_EVENTS.beast)
  const DUR = 9
  if (time < FROST_EVENTS.beastAt || st > DUR) return
  const f = st / DUR
  const ltr = hash(n, 1, 439) < 0.5
  const x = ltr ? -40 + f * (W + 80) : W + 40 - f * (W + 80)
  const y = 60 + hash(n, 2, 439) * 60
  const face = ltr ? 1 : -1
  const fade = Math.min(1, st / 1.5, (DUR - st) / 1.5)
  const a = (0.45 + thundersnow(time) * 0.4 + (1 - blizzardGust(time)) * 0.15) * fade
  ctx.save()
  ctx.globalAlpha = a
  const step = Math.sin(time * 3)
  // Legs, swinging as it walks.
  ctx.fillStyle = "#0a1220"
  for (let l = 0; l < 4; l++) {
    const lx = x + (l - 1.5) * 9 * face
    const swing = (l % 2 ? step : -step) * 3
    ctx.fillRect(Math.round(lx + swing), Math.round(y + 8), 5, 15)
  }
  // A great shaggy body, a hump, a heavy head with long tusks.
  dot(ctx, x, y, 16, "#060c18")
  dot(ctx, x - face * 5, y - 9, 11, "#060c18")
  dot(ctx, x + face * 18, y + 4, 8, "#060c18")
  ctx.fillStyle = "#060c18"
  ctx.fillRect(Math.round(x + face * 22), Math.round(y + 10), face * 12, 2)
  ctx.fillRect(Math.round(x + face * 32), Math.round(y + 7), face * 2, 3)
  ctx.globalAlpha = Math.min(1, a * 3)
  ctx.fillStyle = "#bff0ff"
  ctx.fillRect(Math.round(x + face * 20), Math.round(y + 1), 1, 1)
  ctx.fillRect(Math.round(x + face * 23), Math.round(y + 1), 1, 1)
  ctx.restore()
}
function paintFlash(ctx: CanvasRenderingContext2D, time: number): void {
  const k = thundersnow(time)
  if (k <= 0) return
  ctx.fillStyle = `rgba(220, 236, 255, ${0.3 * k})`
  ctx.fillRect(0, 0, W, H)
  const n = Math.floor(time / FROST_EVENTS.flash)
  if (k < 1) return
  // A fork of light glimpsed through the snow.
  let x = 20 + hash(n, 1, 440) * 120
  ctx.globalAlpha = 0.7
  ctx.fillStyle = "#f4faff"
  for (let y = 0; y < 70; y += 2) {
    x += (hash(n, y, 441) - 0.5) * 5
    ctx.fillRect(Math.round(x), y, 1, 2)
  }
  ctx.globalAlpha = 1
}

/* 25, the frozen sea: sea smoke rising off the black water between the
   floes, schools of glowing fish winding under the ice, bubbles rising and
   bursting in the gaps, and every few seconds a crack racing across a floe
   with a sharp white line. */
function paintSeaAlive(ctx: CanvasRenderingContext2D, glints: Glint[], off: number, time: number): void {
  // Fish under the ice: dim, winding.
  for (let s = 0; s < 3; s++) {
    const cx = 30 + s * 50
    for (let k = 0; k < 7; k++) {
      const t = time * 0.5 + s * 2 - k * 0.08
      const x = (cx + Math.sin(t * 0.9) * 30 + (time * 6 + s * 40) % W) % W
      const y = (s * 60 + t * 18 + Math.cos(t * 1.3) * 10) % H
      ctx.globalAlpha = 0.9 * (1 - k / 8)
      ctx.fillStyle = k === 0 ? "#bfffee" : "#5ae0d0"
      ctx.fillRect(Math.round(x), Math.round(y), k === 0 ? 2 : 1, 1)
    }
  }
  ctx.globalAlpha = 1
  // Sea smoke and bubbles in the gaps.
  for (let i = 0; i < glints.length; i += 2) {
    const gl = glints[i]
    if (!gl) continue
    const y = ((gl.y + off) % STRIP + STRIP) % STRIP
    const p = (time * 0.3 + i * 0.17) % 1
    haze(ctx, gl.x + Math.sin(time + i) * 2 + p * 4, y - p * 16, 2 + p * 6, "200, 225, 245", (1 - p) * 0.28)
    if (i % 6 === 0) {
      const b = (time * 0.9 + i * 0.31) % 1
      if (b < 0.7) {
        ctx.globalAlpha = 0.8
        ctx.strokeStyle = "#a8e0ff"
        ctx.beginPath()
        ctx.arc(gl.x, y, 0.5 + b * 1.6, 0, Math.PI * 2)
        ctx.stroke()
        ctx.globalAlpha = 1
      } else sparkle(ctx, gl.x, y, (1 - b) * 3, "#ffffff")
    }
  }
  // A crack racing across a floe.
  const n = Math.floor(time / FROST_EVENTS.crack)
  const e = time - n * FROST_EVENTS.crack
  if (e < 1.6) {
    const left = n % 2 === 0
    let x = left ? 8 + hash(n, 1, 442) * 30 : W - 8 - hash(n, 1, 442) * 30
    let y = 30 + hash(n, 2, 442) * 120 + e * SPEED[25]!
    let a = (left ? 0 : Math.PI) + (hash(n, 3, 442) - 0.5) * 0.8
    const len = Math.min(1, e / 0.3) * 56
    const fade = e < 0.6 ? 1 : 1 - (e - 0.6)
    ctx.globalAlpha = Math.max(0, fade)
    for (let s = 0; s < len; s++) {
      a += (hash(n, s, 443) - 0.5) * 0.6
      x += Math.cos(a)
      y += Math.sin(a) * 0.7
      ctx.fillStyle = s > len - 3 ? "#ffffff" : "#bfe8ff"
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
      ctx.fillStyle = "#4a8ac0"
      ctx.fillRect(Math.round(x), Math.round(y) + 1, 1, 1)
      if (s % 9 === 4) {
        // A short branch off it.
        ctx.fillStyle = "#bfe8ff"
        for (let b = 1; b < 5; b++) ctx.fillRect(Math.round(x + b * 0.6), Math.round(y) - b, 1, 1)
      }
    }
    ctx.globalAlpha = 1
    if (e < 0.3) haze(ctx, x, y, 6, "220, 245, 255", 0.6 * (1 - e / 0.3))
  }
}

// The world's pictures, for painting ahead of time (prewarm.ts).
export function frostRecords(): Record<string, object> {
  return { scenes: prepare() }
}
