// Art for the ending: the broken mothership drifting in orbit, and Earth.
// Both are drawn by code. The wreck is built once from the mothership's own
// picture; Earth's map is built a few rows per frame so the game never stalls.
import { bake } from "@/game/sprites"
import { MOTHER, MOTHER_PAL } from "./intro"

const lerp = (a: number, b: number, k: number) => a + (b - a) * k
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const smooth = (a: number, b: number, v: number) => {
  const k = clamp((v - a) / (b - a), 0, 1)
  return k * k * (3 - 2 * k)
}

// A small seeded random, so the wreck and the planet look the same every time.
function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

// ---------------------------------------------------------------- the wreck

export type WreckPiece = {
  art: HTMLCanvasElement
  glow: HTMLCanvasElement
  // Where its centre sits relative to the wreck's centre, and how it drifts.
  ox: number
  oy: number
  vx: number
  vy: number
  a: number
  va: number
  // Points along its torn edge (relative to its centre) where gas vents.
  vents: { x: number; y: number; dx: number; dy: number }[]
  light: { x: number; y: number } | null
}

export type WreckDebris = { pts: [number, number][]; color: string; x: number; y: number; vx: number; vy: number; a: number; va: number }

type Px = { w: number; h: number; d: Uint8ClampedArray }

const SCALE = 2
const PAD = 8

function toCanvas(px: Px): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.width = px.w
  c.height = px.h
  const g = c.getContext("2d")
  if (g) {
    const img = g.createImageData(px.w, px.h)
    img.data.set(px.d)
    g.putImageData(img, 0, 0)
  }
  return c
}

/* Breaks the mothership in two along a jagged tear (nose and bridge from the
   wings and engines), knocks off a wing pod, and adds the damage: panel seams,
   grime, scorch marks, burnt-through holes, charred edges with a molten glow,
   broken girders poking out of the break, dead engines, and a blue rim of
   light from Earth below. */
export function buildWreck(): { pieces: WreckPiece[]; debris: WreckDebris[] } {
  const rnd = seeded(2189)
  const src = bake(MOTHER, MOTHER_PAL)
  const sw = src.width
  const sh = src.height
  const w = sw * SCALE + PAD * 2
  const h = sh * SCALE + PAD * 2
  const g = src.getContext("2d")
  const raw = g?.getImageData(0, 0, sw, sh).data
  const base = new Uint8ClampedArray(w * h * 4)
  if (raw)
    for (let y = 0; y < sh * SCALE; y++)
      for (let x = 0; x < sw * SCALE; x++) {
        const s = (Math.floor(y / SCALE) * sw + Math.floor(x / SCALE)) * 4
        const o = ((y + PAD) * w + x + PAD) * 4
        base[o] = raw[s]!
        base[o + 1] = raw[s + 1]!
        base[o + 2] = raw[s + 2]!
        base[o + 3] = raw[s + 3]!
      }
  const at = (x: number, y: number) => (y * w + x) * 4
  const solid = (d: Uint8ClampedArray, x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && d[at(x, y) + 3]! > 0

  // Old, battered metal: seams, grime, and the engines gone dark.
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = at(x, y)
      if (!base[o + 3]) continue
      let r = base[o]!
      let gg = base[o + 1]!
      let b = base[o + 2]!
      // Engine glow (the yellows and oranges at the back) is out.
      if (y > PAD + (sh - 4) * SCALE && r > 200 && b < 80) {
        r = 70
        gg = 50
        b = 40
      }
      const seam = (x - PAD) % 7 === 0 || (y - PAD) % 6 === 0 ? 0.8 : 1
      const grime = 0.78 + rnd() * 0.16
      base[o] = r * seam * grime
      base[o + 1] = gg * seam * grime
      base[o + 2] = b * seam * grime
    }
  // Scorch marks.
  for (let i = 0; i < 9; i++) {
    const cx = PAD + rnd() * sw * SCALE
    const cy = PAD + rnd() * sh * SCALE
    const r = 3 + rnd() * 6
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        if (!solid(base, x, y)) continue
        const d = Math.hypot(x - cx, y - cy) / r
        if (d > 1) continue
        const k = 0.35 + 0.65 * d
        const o = at(x, y)
        base[o] = base[o]! * k
        base[o + 1] = base[o + 1]! * k * 0.95
        base[o + 2] = base[o + 2]! * k * 0.9
      }
  }

  // The tear: a jagged line across the hull, sloping down to the right.
  const tear: number[] = []
  let walk = 0
  for (let x = 0; x < w; x++) {
    if (x % 2 === 0) walk = clamp(walk + (rnd() - 0.5) * 3.2, -4, 4)
    tear.push(PAD + 19 + (x - PAD) * 0.16 + walk)
  }
  // Which side of the tear a pixel is on (with a ragged, broken margin).
  const ragged = new Float32Array(w * h)
  for (let i = 0; i < ragged.length; i++) ragged[i] = rnd()
  const side = (x: number, y: number) => {
    const d = y - tear[x]!
    if (Math.abs(d) < 1.2) return 0
    if (Math.abs(d) < 3 && ragged[y * w + x]! < 0.42 - Math.abs(d) * 0.12) return 0
    return d < 0 ? -1 : 1
  }

  const glowColors = ["#ffe27a", "#ffb000", "#ff6a18", "#ff3a10"]
  const makePiece = (keep: (x: number, y: number) => boolean, dir: number) => {
    const d = new Uint8ClampedArray(w * h * 4)
    const gl = new Uint8ClampedArray(w * h * 4)
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const o = at(x, y)
        if (!base[o + 3] || !keep(x, y)) continue
        d[o] = base[o]!
        d[o + 1] = base[o + 1]!
        d[o + 2] = base[o + 2]!
        d[o + 3] = 255
      }
    const vents: WreckPiece["vents"] = []
    // Charred, molten torn edge: any pixel next to where the other piece was.
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++) {
        const o = at(x, y)
        if (!d[o + 3]) continue
        let torn = false
        for (const [ax, ay] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const)
          if (solid(base, x + ax, y + ay) && !solid(d, x + ax, y + ay)) torn = true
        if (!torn) continue
        d[o] = 26
        d[o + 1] = 18
        d[o + 2] = 20
        // The molten rim sits just inside the char.
        const ix = x
        const iy = y - dir
        if (solid(d, ix, iy) && rnd() < 0.7) {
          const c = glowColors[Math.floor(rnd() * glowColors.length)]!
          const q = at(ix, iy)
          gl[q] = parseInt(c.slice(1, 3), 16)
          gl[q + 1] = parseInt(c.slice(3, 5), 16)
          gl[q + 2] = parseInt(c.slice(5, 7), 16)
          gl[q + 3] = 255
        }
        if (x % 9 === 0) vents.push({ x, y, dx: 0, dy: dir })
      }
    // Broken girders sticking out of the break into the gap.
    for (let i = 0; i < 6; i++) {
      const gx = Math.floor(PAD + 8 + rnd() * (sw * SCALE - 16))
      const gy0 = Math.round(tear[gx]!) - dir * 2
      if (!solid(d, gx, gy0)) continue
      const len = 3 + Math.floor(rnd() * 5)
      const lean = (rnd() - 0.5) * 0.8
      for (let k = 1; k <= len; k++) {
        const x = Math.round(gx + lean * k)
        const y = gy0 + dir * k
        if (x < 0 || y < 0 || x >= w || y >= h) break
        const o = at(x, y)
        const end = k === len
        d[o] = end ? 40 : 150
        d[o + 1] = end ? 34 : 158
        d[o + 2] = end ? 40 : 178
        d[o + 3] = 255
      }
    }
    return { d, gl, vents }
  }

  const front = makePiece((x, y) => side(x, y) < 0, -1)
  const rear = makePiece((x, y) => side(x, y) > 0, 1)

  // Burnt-through holes in the big rear section, ringed with a dull glow.
  for (let i = 0; i < 4; i++) {
    let hx = 0
    let hy = 0
    for (let tries = 0; tries < 40; tries++) {
      hx = Math.floor(PAD + 6 + rnd() * (sw * SCALE - 12))
      hy = Math.floor(rnd() * h)
      if (solid(rear.d, hx, hy) && hy > tear[hx]! + 6) break
    }
    const r = 1.5 + rnd() * 1.5
    for (let y = Math.floor(hy - r - 1); y <= hy + r + 1; y++)
      for (let x = Math.floor(hx - r - 1); x <= hx + r + 1; x++) {
        if (!solid(rear.d, x, y)) continue
        const dist = Math.hypot(x - hx, y - hy)
        const o = at(x, y)
        if (dist <= r) rear.d[o + 3] = 0
        else if (dist <= r + 1.2 && rnd() < 0.6) {
          rear.gl[o] = 255
          rear.gl[o + 1] = 110
          rear.gl[o + 2] = 30
          rear.gl[o + 3] = 200
        }
      }
  }

  // A wing pod breaks away on its own: the left wingtip of the rear section.
  const podMaxX = PAD + 7
  const pod = { d: new Uint8ClampedArray(w * h * 4), gl: new Uint8ClampedArray(w * h * 4) }
  for (let y = 0; y < h; y++)
    for (let x = 0; x <= podMaxX; x++) {
      const o = at(x, y)
      if (!rear.d[o + 3]) continue
      for (let k = 0; k < 4; k++) {
        pod.d[o + k] = rear.d[o + k]!
        pod.gl[o + k] = rear.gl[o + k]!
        rear.d[o + k] = 0
        rear.gl[o + k] = 0
      }
      // Charred where it snapped off.
      if (x === podMaxX) {
        pod.d[o] = 26
        pod.d[o + 1] = 18
        pod.d[o + 2] = 20
        pod.gl[at(x - 1, y)] = 255
        pod.gl[at(x - 1, y) + 1] = 150
        pod.gl[at(x - 1, y) + 2] = 40
        pod.gl[at(x - 1, y) + 3] = rnd() < 0.6 ? 255 : 0
      }
    }

  // Blue light from Earth below catches the bottom edges.
  const earthLight = (d: Uint8ClampedArray) => {
    for (let y = 0; y < h - 2; y++)
      for (let x = 0; x < w; x++) {
        const o = at(x, y)
        if (!d[o + 3]) continue
        const k = !d[at(x, y + 1) + 3] ? 0.5 : !d[at(x, y + 2) + 3] ? 0.22 : 0
        if (!k) continue
        d[o] = lerp(d[o]!, 120, k)
        d[o + 1] = lerp(d[o + 1]!, 184, k)
        d[o + 2] = lerp(d[o + 2]!, 255, k)
      }
  }
  earthLight(front.d)
  earthLight(rear.d)
  earthLight(pod.d)

  // Each piece is cropped to its own picture, centred on itself.
  const crop = (d: Uint8ClampedArray, gl: Uint8ClampedArray) => {
    let x0 = w
    let y0 = h
    let x1 = -1
    let y1 = -1
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (d[at(x, y) + 3] || gl[at(x, y) + 3]) {
          x0 = Math.min(x0, x)
          y0 = Math.min(y0, y)
          x1 = Math.max(x1, x)
          y1 = Math.max(y1, y)
        }
    const cw = Math.max(1, x1 - x0 + 1)
    const ch = Math.max(1, y1 - y0 + 1)
    const art: Px = { w: cw, h: ch, d: new Uint8ClampedArray(cw * ch * 4) }
    const glow: Px = { w: cw, h: ch, d: new Uint8ClampedArray(cw * ch * 4) }
    for (let y = 0; y < ch; y++)
      for (let x = 0; x < cw; x++) {
        const s = at(x + x0, y + y0)
        const o = (y * cw + x) * 4
        for (let k = 0; k < 4; k++) {
          art.d[o + k] = d[s + k]!
          glow.d[o + k] = gl[s + k]!
        }
      }
    return { art: toCanvas(art), glow: toCanvas(glow), cx: x0 + cw / 2, cy: y0 + ch / 2 }
  }
  const mid = { x: w / 2, y: h / 2 }
  const f = crop(front.d, front.gl)
  const r = crop(rear.d, rear.gl)
  const p = crop(pod.d, pod.gl)
  const pieces: WreckPiece[] = [
    {
      art: r.art,
      glow: r.glow,
      ox: r.cx - mid.x,
      oy: r.cy - mid.y,
      vx: 0.6,
      vy: 1.2,
      a: 0.04,
      va: 0.035,
      vents: rear.vents.map((v) => ({ x: v.x - r.cx, y: v.y - r.cy, dx: v.dx, dy: v.dy })),
      light: { x: Math.round(r.art.width * 0.5), y: Math.round(r.art.height * 0.62) },
    },
    {
      art: f.art,
      glow: f.glow,
      ox: f.cx - mid.x,
      oy: f.cy - mid.y - 3,
      vx: -0.9,
      vy: -1.6,
      a: -0.08,
      va: -0.05,
      vents: front.vents.map((v) => ({ x: v.x - f.cx, y: v.y - f.cy, dx: v.dx, dy: v.dy })),
      light: null,
    },
    { art: p.art, glow: p.glow, ox: p.cx - mid.x - 6, oy: p.cy - mid.y + 4, vx: -2.6, vy: 1.4, a: -0.3, va: -0.5, vents: [], light: null },
  ]

  // Bits of hull plating and girders tumbling around the wreck.
  const grays = ["#8a95b4", "#6e7896", "#3c4462", "#b8c2d8", "#4a4250"]
  const debris: WreckDebris[] = []
  for (let i = 0; i < 14; i++) {
    const n = 3 + Math.floor(rnd() * 3)
    const size = 1.2 + rnd() * 2.6
    const pts: [number, number][] = []
    for (let k = 0; k < n; k++) {
      const a = (Math.PI * 2 * k) / n + rnd() * 0.8
      pts.push([Math.cos(a) * size * (0.6 + rnd() * 0.6), Math.sin(a) * size * (0.6 + rnd() * 0.6)])
    }
    const ang = rnd() * Math.PI * 2
    const dist = 14 + rnd() * 34
    debris.push({
      pts,
      color: grays[Math.floor(rnd() * grays.length)]!,
      x: Math.cos(ang) * dist,
      y: Math.sin(ang) * dist * 0.6,
      vx: Math.cos(ang) * (1 + rnd() * 3),
      vy: Math.sin(ang) * (1 + rnd() * 2),
      a: rnd() * 6,
      va: (rnd() - 0.5) * 3,
    })
  }
  return { pieces, debris }
}

// ---------------------------------------------------------------- Earth

export const EARTH_R = 118
const TEX_W = 512
const TEX_H = 256

// Smooth noise that wraps around the globe from east to west.
function makeNoise(seed: number, sizes: number[]) {
  const rnd = seeded(seed)
  const grids = sizes.map((n) => ({ n, v: Float32Array.from({ length: n * (n / 2 + 1) }, rnd) }))
  return (u: number, v: number) => {
    let sum = 0
    let amp = 1
    let total = 0
    for (const g of grids) {
      const gw = g.n
      const gh = g.n / 2
      const x = u * gw
      const y = v * gh
      const x0 = Math.floor(x)
      const y0 = Math.floor(y)
      const fx = x - x0
      const fy = y - y0
      const sx = fx * fx * (3 - 2 * fx)
      const sy = fy * fy * (3 - 2 * fy)
      const cell = (ix: number, iy: number) => g.v[(((ix % gw) + gw) % gw) + Math.min(gh, Math.max(0, iy)) * gw]!
      sum += lerp(lerp(cell(x0, y0), cell(x0 + 1, y0), sx), lerp(cell(x0, y0 + 1), cell(x0 + 1, y0 + 1), sx), sy) * amp
      total += amp
      amp *= 0.52
    }
    return sum / total
  }
}

export type EarthMap = {
  rows: number
  // Sea level and cloud cover, measured from the map's own noise so the
  // planet always comes out about a third land, with plenty of cloud.
  sea0: number
  land: number
  cloudLo: number
  cloudHi: number
  color: Uint8ClampedArray
  cloud: Float32Array
  city: Float32Array
  sea: Uint8Array
}

export function newEarthMap(): EarthMap {
  return { rows: 0, sea0: 0.5, land: 0.2, cloudLo: 0.55, cloudHi: 0.7, color: new Uint8ClampedArray(TEX_W * TEX_H * 3), cloud: new Float32Array(TEX_W * TEX_H), city: new Float32Array(TEX_W * TEX_H), sea: new Uint8Array(TEX_W * TEX_H) }
}

const landN = makeNoise(7, [6, 12, 24, 48, 96, 192])
const warpA = makeNoise(31, [4, 8, 16])
const warpB = makeNoise(57, [4, 8, 16])
const wetN = makeNoise(13, [8, 16, 32])
const cloudN = makeNoise(91, [8, 16, 32, 64, 128])
const swirlA = makeNoise(203, [4, 8])
const swirlB = makeNoise(307, [4, 8])
const cityN = makeNoise(419, [64, 128, 256])

/* Builds a few more rows of Earth's map: continents with shallow coasts,
   climate zones (rainforest, desert, savanna, forest, taiga, tundra,
   mountains with snow, ice caps), swirling clouds, and where the cities are. */
const height = (u: number, v: number) => {
  const wu = u + (warpA(u, v) - 0.5) * 0.12
  const wv = v + (warpB(u, v) - 0.5) * 0.1
  return landN(wu, wv)
}
const cloudAt = (u: number, v: number) => {
  const cu = u + (swirlA(u, v) - 0.5) * 0.3
  const cv = v + (swirlB(u, v) - 0.5) * 0.18
  return cloudN(cu, cv) + 0.035 * Math.cos((v * 2 - 1) * Math.PI * 3)
}

export function buildEarthRows(map: EarthMap, count: number): boolean {
  if (map.rows === 0) {
    const rnd = seeded(5)
    const hs: number[] = []
    const cs: number[] = []
    for (let i = 0; i < 2500; i++) {
      const u = rnd()
      const v = 0.12 + rnd() * 0.76
      hs.push(height(u, v))
      cs.push(cloudAt(u, v))
    }
    hs.sort((a, b) => a - b)
    cs.sort((a, b) => a - b)
    const q = (list: number[], k: number) => list[Math.floor(k * (list.length - 1))]!
    map.sea0 = q(hs, 0.58)
    map.land = Math.max(0.01, q(hs, 0.995) - map.sea0)
    map.cloudLo = q(cs, 0.55)
    map.cloudHi = q(cs, 0.82)
  }
  const end = Math.min(TEX_H, map.rows + count)
  for (let y = map.rows; y < end; y++) {
    const v = y / TEX_H
    const lat = v * 2 - 1
    const pole = Math.abs(lat)
    for (let x = 0; x < TEX_W; x++) {
      const u = x / TEX_W
      const e = height(u, v)
      const i = y * TEX_W + x
      const sea = e < map.sea0
      let r: number
      let g: number
      let b: number
      if (pole > 0.86 || (pole > 0.8 && !sea)) {
        r = 226
        g = 236
        b = 246
      } else if (sea) {
        const depth = clamp((map.sea0 - e) / (map.land * 0.8), 0, 1)
        if (depth < 0.08) {
          r = 58
          g = 168
          b = 200
        } else {
          r = lerp(30, 10, depth)
          g = lerp(96, 40, depth)
          b = lerp(186, 110, depth)
        }
      } else {
        const hgt = (e - map.sea0) / map.land
        const wet = wetN(u, v)
        if (hgt > 0.62) {
          const snow = hgt > 0.8 || pole > 0.6
          r = snow ? 232 : 124
          g = snow ? 236 : 110
          b = snow ? 240 : 92
        } else if (pole < 0.16) {
          r = 36
          g = 112
          b = 44
        } else if (pole < 0.4) {
          if (wet < 0.52) {
            r = 206
            g = 172
            b = 104
          } else {
            r = 136
            g = 150
            b = 70
          }
        } else if (pole < 0.62) {
          r = 72
          g = 138
          b = 60
        } else {
          r = wet < 0.5 ? 120 : 58
          g = wet < 0.5 ? 132 : 104
          b = wet < 0.5 ? 108 : 70
        }
        // Lowlands near the coast are a touch greener and darker.
        if (hgt < 0.06) {
          r *= 0.9
          g *= 0.95
        }
      }
      map.color[i * 3] = r
      map.color[i * 3 + 1] = g
      map.color[i * 3 + 2] = b
      map.sea[i] = sea && pole < 0.86 ? 1 : 0
      // Clouds swirl: their noise is pushed around by slow currents, and they
      // gather in bands around the equator and the mid-latitudes.
      map.cloud[i] = smooth(map.cloudLo, map.cloudHi, cloudAt(u, v))
      // Cities: on land, not on ice, mountains or deep desert, clustered
      // along coasts.
      const hgt = (e - map.sea0) / map.land
      const coast = !sea && hgt < 0.2 ? 0.12 : 0
      const habitable = !sea && pole < 0.72 && hgt < 0.55 && !(pole > 0.16 && pole < 0.4 && wetN(u, v) < 0.48)
      map.city[i] = habitable ? smooth(0.64, 0.8, cityN(u, v) + coast) : 0
    }
  }
  map.rows = end
  return end >= TEX_H
}

type Sphere = { lon: Float32Array; lat: Float32Array; lam: Float32Array; spec: Float32Array; rim: Float32Array }
let sphere: Sphere | null = null

const TILT = 0.85
// Which side of the planet faces us when it rises.
const SPIN0 = 0.2
// Light comes from the upper right; Earth's left side is in night.
const LIGHT = (() => {
  const l = [0.88, -0.3, 0.36]
  const n = Math.hypot(l[0]!, l[1]!, l[2]!)
  return [l[0]! / n, l[1]! / n, l[2]! / n] as const
})()

function earthSphere(): Sphere {
  if (sphere) return sphere
  const R = EARTH_R
  const size = R * 2
  const lon = new Float32Array(size * size)
  const lat = new Float32Array(size * size)
  const lam = new Float32Array(size * size).fill(-9)
  const spec = new Float32Array(size * size)
  const rim = new Float32Array(size * size)
  const hv = [LIGHT[0], LIGHT[1], LIGHT[2] + 1]
  const hn = Math.hypot(hv[0]!, hv[1]!, hv[2]!)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - R) / R
      const ny = (y + 0.5 - R) / R
      const d2 = nx * nx + ny * ny
      if (d2 > 1) continue
      const nz = Math.sqrt(1 - d2)
      const i = y * size + x
      // The globe is tilted towards us, so the part we see over its top edge
      // is the warm middle of the planet rather than the north pole.
      const ty = ny * Math.cos(TILT) + nz * Math.sin(TILT)
      const tz = -ny * Math.sin(TILT) + nz * Math.cos(TILT)
      lon[i] = Math.atan2(nx, tz) / (Math.PI * 2)
      lat[i] = 0.5 + Math.asin(clamp(ty, -1, 1)) / Math.PI
      lam[i] = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]
      spec[i] = Math.pow(Math.max(0, (nx * hv[0]! + ny * hv[1]! + nz * hv[2]!) / hn), 140)
      rim[i] = Math.pow(1 - nz, 3)
    }
  sphere = { lon, lat, lam, spec, rim }
  return sphere
}

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16)

/* Draws Earth into `px` (the screen's pixels): a day side with sun glint on
   the oceans and clouds casting shadows, an orange band at sunset, a night
   side lit by cities, a blue glow of atmosphere at its edge, and a retro
   dither on the shading. */
export function paintEarth(px: Uint8ClampedArray, sw: number, shh: number, map: EarthMap, cx: number, cy: number, t: number): void {
  const sph = earthSphere()
  const R = EARTH_R
  const size = R * 2
  const left = Math.round(cx - R)
  const top = Math.round(cy - R)
  const spin = SPIN0 + t * 0.01
  const drift = t * 0.016
  const ready = map.rows >= TEX_H
  for (let y = Math.max(0, top); y < Math.min(shh, top + size); y++) {
    const sy = y - top
    for (let x = Math.max(0, left); x < Math.min(sw, left + size); x++) {
      const sx = x - left
      const i = sy * size + sx
      const lam = sph.lam[i]!
      if (lam < -2) continue
      const v = Math.min(TEX_H - 1, Math.floor(sph.lat[i]! * TEX_H))
      const lonU = sph.lon[i]! + spin
      const u = Math.floor((((lonU % 1) + 1) % 1) * TEX_W) % TEX_W
      const k = v * TEX_W + u
      let r = 20
      let g = 60
      let b = 140
      let cloud = 0
      let shadow = 0
      let city = 0
      let sea = 1
      if (ready || v < map.rows) {
        r = map.color[k * 3]!
        g = map.color[k * 3 + 1]!
        b = map.color[k * 3 + 2]!
        sea = map.sea[k]!
        city = map.city[k]!
        const cu = Math.floor(((((lonU + drift) % 1) + 1) % 1) * TEX_W) % TEX_W
        cloud = map.cloud[v * TEX_W + cu]!
        const su = Math.floor(((((lonU + drift - 0.006) % 1) + 1) % 1) * TEX_W) % TEX_W
        const svv = Math.min(TEX_H - 1, v + 2)
        shadow = map.cloud[svv * TEX_W + su]!
      }
      // Day and night, with a dithered, stepped shading.
      const day = smooth(-0.1, 0.18, lam)
      const bayer = BAYER[(y & 3) * 4 + (x & 3)]!
      const shade = Math.floor((0.18 + 0.82 * clamp(lam, 0, 1)) * 6 + bayer) / 6
      // Clouds cast shadows on the ground, then the clouds themselves.
      const dim = 1 - shadow * 0.4 * (1 - cloud)
      r *= dim
      g *= dim
      b *= dim
      r = lerp(r, 246, cloud * 0.95)
      g = lerp(g, 248, cloud * 0.95)
      b = lerp(b, 255, cloud * 0.95)
      let dr = r * shade
      let dg = g * shade
      let db = b * shade
      // Sun glint on open water.
      const glint = sea * (1 - cloud) * sph.spec[i]! * day
      dr += glint * 150
      dg += glint * 140
      db += glint * 120
      // Sunset: an orange band where day turns to night.
      const dusk = Math.exp(-((lam / 0.09) ** 2))
      dr += dusk * 90
      dg += dusk * 34
      // Night: dark land and sea, with the lights of the cities.
      const lit = city * (1 - cloud * 0.8) * (bayer < 0.75 ? 1 : 0.55)
      const nr = sea ? 6 : 10 + lit * 255
      const ng = sea ? 12 : 12 + lit * 190
      const nb = sea ? 30 : 16 + lit * 90
      let fr = lerp(nr, dr, day)
      let fg = lerp(ng, dg, day)
      let fb = lerp(nb, db, day)
      // A glow of atmosphere at the edge, brighter on the day side.
      const rim = sph.rim[i]! * (0.35 + 0.65 * day)
      fr += rim * 90
      fg += rim * 160
      fb += rim * 255
      const o = (y * sw + x) * 4
      px[o] = fr
      px[o + 1] = fg
      px[o + 2] = fb
      px[o + 3] = 255
    }
  }
}
