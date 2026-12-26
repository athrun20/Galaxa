import { H, W } from "./engine-parts/shared"
import { type RGB, type Tones, canvas, dither, lazyRecord, fbm, hash, muteLane, puffCloud, put, rgb, scrollStrip } from "./atmosphere"

/* World 4, INTO THE PLANET (stages 16 to 20): from the jungle the ship lands
   in, down through ruins, temple tunnels and caves into the Brood Queen's
   hive, a little deeper each stage, with more signs of her the deeper it
   goes.
     16: the jungle canopy: tree tops, a river winding through, mist,
         fireflies, an empty cocoon or two.
     17: ancient ruins in the jungle: a stone causeway between overgrown
         temple platforms and pillars; webs, claw marks on the stone.
     18: the temple's tunnels: carved stone corridors lit by flickering
         torches; carvings of the Queen on the walls.
     19: deep caves: rock walls, glowing crystals and fungus, still pools;
         clusters of eggs, webs.
     20: the hive (the Brood Queen's stage): living, veined walls that
         pulse, rows of eggs, slime.
   Seen from above, streaming down past the ship as it flies on. Each scene is a
   strip painted once in hard pixels that wraps top to bottom; small lights
   (torches, crystals, fireflies) are drawn live over it. Down the middle,
   where the enemies fly, everything is kept dark. */

type Light = { x: number; y: number; kind: "torch" | "crystal" | "fungus" | "fly" | "pool" | "egg" }
type Scene = { strip: HTMLCanvasElement | null; lights: Light[]; lit?: HTMLCanvasElement | null }

const STRIP = 192

function make(paint: (img: ImageData, lights: Light[]) => void, lane = 130): Scene {
  const c = canvas(W, STRIP)
  const g = c?.getContext("2d")
  const lights: Light[] = []
  if (!c || !g) return { strip: null, lights }
  const img = g.createImageData(W, STRIP)
  paint(img, lights)
  if (lane > 0) muteLane(img, lane, 0, STRIP)
  g.putImageData(img, 0, 0)
  return { strip: c, lights }
}

const wrapY = (y: number) => ((Math.round(y) % STRIP) + STRIP) % STRIP

// A filled ellipse of one colour.
function blob(img: ImageData, cx: number, cy: number, rx: number, ry: number, c: RGB): void {
  for (let y = -Math.ceil(ry); y <= Math.ceil(ry); y++) {
    for (let x = -Math.ceil(rx); x <= Math.ceil(rx); x++) {
      if ((x * x) / (rx * rx) + (y * y) / (ry * ry) > 1) continue
      put(img, Math.round(cx + x), wrapY(cy + y), c)
    }
  }
}

// An egg (or a cocoon): an upright oval, lit from the top left, with a
// dark rim.
function egg(img: ImageData, cx: number, cy: number, rx: number, ry: number, tones: [string, string, string, string]): void {
  const [rim, shade, body, light] = tones.map(rgb) as [RGB, RGB, RGB, RGB]
  for (let y = -Math.ceil(ry); y <= Math.ceil(ry); y++) {
    for (let x = -Math.ceil(rx); x <= Math.ceil(rx); x++) {
      const d = (x * x) / (rx * rx) + (y * y) / (ry * ry)
      if (d > 1) continue
      const l = (-0.5 * x) / rx - (0.8 * y) / ry
      const c = d > 0.72 && l < 0.2 ? rim : l > 0.45 ? light : l > -0.25 ? body : shade
      put(img, Math.round(cx + x), wrapY(cy + y), c)
    }
  }
}

// A line of single pixels (webs, cracks, claw marks, veins).
function line(img: ImageData, x0: number, y0: number, x1: number, y1: number, c: RGB, gaps = false): void {
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))))
  for (let i = 0; i <= n; i++) {
    if (gaps && i % 2 === 1) continue
    put(img, Math.round(x0 + ((x1 - x0) * i) / n), wrapY(y0 + ((y1 - y0) * i) / n), c)
  }
}

// A spider web: spokes from a centre and a few rings.
function web(img: ImageData, cx: number, cy: number, r: number): void {
  const c = rgb("#b8bcc8")
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.3
    line(img, cx, cy, cx + Math.cos(a) * r, cy + Math.sin(a) * r, c)
  }
  for (const f of [0.4, 0.75]) {
    for (let k = 0; k < 7; k++) {
      const a0 = (k / 7) * Math.PI * 2 + 0.3
      const a1 = ((k + 1) / 7) * Math.PI * 2 + 0.3
      line(img, cx + Math.cos(a0) * r * f, cy + Math.sin(a0) * r * f, cx + Math.cos(a1) * r * f, cy + Math.sin(a1) * r * f, c, true)
    }
  }
}

// A cluster of eggs stuck together.
function eggs(img: ImageData, cx: number, cy: number, n: number, seed: number): void {
  for (let i = 0; i < n; i++) {
    const a = hash(seed, i, 3) * Math.PI * 2
    const d = i === 0 ? 0 : 3 + hash(seed, i, 5) * 4
    egg(img, cx + Math.cos(a) * d, cy + Math.sin(a) * d * 0.8, 2.5, 3.2, ["#3a3a1c", "#8a8a50", "#c8c890", "#eeeec8"])
  }
}

// Darkens (k < 1) or lightens (k > 1) the pixel already there.
function tone(img: ImageData, x: number, y: number, k: number): void {
  const xx = Math.round(x)
  if (xx < 0 || xx >= W) return
  const o = (wrapY(y) * W + xx) * 4
  for (let c = 0; c < 3; c++) img.data[o + c] = Math.min(255, (img.data[o + c] ?? 0) * k)
}

// A soft shadow on the ground: an ellipse darkened, its edge dithered.
function shadow(img: ImageData, cx: number, cy: number, rx: number, ry: number, k = 0.55): void {
  for (let y = -Math.ceil(ry); y <= Math.ceil(ry); y++) {
    for (let x = -Math.ceil(rx); x <= Math.ceil(rx); x++) {
      const d = (x * x) / (rx * rx) + (y * y) / (ry * ry)
      if (d > 1 || (d > 0.7 && dither(Math.abs(Math.round(cx + x)) & 1023, Math.abs(Math.round(cy + y))) < (d - 0.7) / 0.3)) continue
      tone(img, cx + x, cy + y, k)
    }
  }
}

// Speckles of leaf texture over a tree crown: lit clumps and dark gaps.
function leafy(img: ImageData, cx: number, cy: number, r: number, seed: number, lit: RGB, dark: RGB): void {
  for (let i = 0; i < r * 2.2; i++) {
    const a = hash(seed, i, 41) * Math.PI * 2
    const d = Math.sqrt(hash(seed, i, 43)) * r * 0.85
    const x = Math.round(cx + Math.cos(a) * d)
    const y = Math.round(cy + Math.sin(a) * d * 0.9)
    // Lit clumps toward the top left, dark gaps toward the bottom right.
    const litSide = Math.cos(a) * -0.5 + Math.sin(a) * -0.85 > 0
    const c = litSide ? lit : dark
    put(img, x, wrapY(y), c)
    if (hash(seed, i, 47) > 0.5) put(img, x + 1, wrapY(y), c)
  }
}

// A palm seen from above: fronds fanning out from the crown, lit on one
// side.
function palm(img: ImageData, cx: number, cy: number, r: number, seed: number): void {
  shadow(img, cx + 4, cy + 5, r * 0.9, r * 0.7)
  const n = 7
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2 + hash(seed, k, 3) * 0.4
    for (let d = 1; d < r; d++) {
      const bend = Math.sin((d / r) * 2.2) * 2
      const x = cx + Math.cos(a) * d - Math.sin(a) * bend
      const y = cy + Math.sin(a) * d + Math.cos(a) * bend
      const lit = Math.cos(a) * -0.5 + Math.sin(a) * -0.85 > 0
      put(img, Math.round(x), wrapY(y), rgb(d > r - 3 ? "#2e5a26" : lit ? "#6aa040" : "#3e7a30"))
      // Leaflets either side of the stem.
      if (d % 2 === 0 && d > 2 && d < r - 1) {
        put(img, Math.round(x + Math.cos(a + 1.6) * 1.5), wrapY(y + Math.sin(a + 1.6) * 1.5), rgb(lit ? "#4e8a34" : "#2a5222"))
        put(img, Math.round(x + Math.cos(a - 1.6) * 1.5), wrapY(y + Math.sin(a - 1.6) * 1.5), rgb(lit ? "#4e8a34" : "#2a5222"))
      }
    }
  }
  blob(img, cx, cy, 1.5, 1.5, rgb("#7a5a30"))
}

/* 16: the jungle canopy: a river winding down the middle between crowded
   trees (round crowns and palms) casting shadows on the undergrowth; muddy
   banks, rocks with foam, lily pads. */
const riverX = (y: number) => W / 2 + Math.sin((y / STRIP) * Math.PI * 2) * 14 + Math.sin((y / STRIP) * Math.PI * 6) * 4

function jungle(): Scene {
  return make((img, lights) => {
    const water = ["#0a1e2e", "#0e2a3e", "#143850", "#1e4c66"].map(rgb) as RGB[]
    for (let y = 0; y < STRIP; y++) {
      const rx = riverX(y)
      for (let x = 0; x < W; x++) {
        const d = Math.abs(x - rx)
        const n = fbm(x / 6, y / 6, 101, 27, 32)
        if (d < 13) {
          // Deeper in the middle; lines of current.
          let c = water[d < 4 ? 1 : d < 9 ? 1 : 0] as RGB
          if (d > 9) c = water[2] as RGB
          if ((y + Math.round(x * 0.3)) % 9 === 0 && d < 9 && dither(x, y) < 0.5) c = water[3] as RGB
          put(img, x, y, c)
        } else if (d < 16) {
          // The muddy bank, sand where the water laps.
          put(img, x, y, rgb(d < 14 ? (dither(x, y) < 0.5 ? "#6a5a3a" : "#5a4a30") : "#3a2e1e"))
        } else {
          // Undergrowth: ferns and dark leaves.
          const c = n > 0.62 ? "#1e3a1a" : n > 0.5 ? "#16301a" : n > 0.38 ? "#102614" : "#0a1c10"
          put(img, x, y, rgb(c))
          if (n > 0.56 && dither(x, y) < 0.18) put(img, x, y, rgb("#2e5226"))
        }
      }
    }
    // Rocks in the river, with foam on their upstream side.
    for (let i = 0; i < 5; i++) {
      const y = 18 + i * 38 + hash(i, 1, 103) * 10
      const x = riverX(y) + (hash(i, 2, 103) - 0.5) * 14
      egg(img, x, y, 2.5 + hash(i, 3, 103), 2, ["#1a1e22", "#3a4248", "#5a646a", "#8a949a"])
      for (let k = -2; k <= 2; k++) put(img, Math.round(x + k), wrapY(y - 3 - Math.abs(k) * 0.5), rgb("#c8e0f0"))
    }
    // Lily pads near the banks.
    for (let i = 0; i < 10; i++) {
      const y = hash(i, 1, 107) * STRIP
      const side = i % 2 === 0 ? -1 : 1
      const x = riverX(y) + side * (8 + hash(i, 2, 107) * 3)
      blob(img, x, y, 2, 1.5, rgb("#2e6a2a"))
      put(img, Math.round(x), wrapY(y - 1), rgb("#4e8a3a"))
      if (i % 3 === 0) put(img, Math.round(x + 1), wrapY(y), rgb("#f0b0d0"))
    }
    // A fallen log reaching out over the water.
    for (let d = 0; d < 16; d++) {
      const y = 96 + d * 0.4
      const x = riverX(96) - 22 + d
      put(img, x, wrapY(y), rgb("#5a3e24"))
      put(img, x, wrapY(y + 1), rgb("#3a2614"))
      if (d % 4 === 1) put(img, x, wrapY(y - 1), rgb("#4e8a3a"))
    }
    // Trees: their shadows first, then the crowns, round ones and palms.
    const greens: Tones = ["#06140a", "#12301a", "#1e4a24", "#30682e", "#4e8a3a"]
    const olive: Tones = ["#0c1408", "#22341a", "#3a5226", "#5a7230", "#82963e"]
    const deep: Tones = ["#041008", "#0c2412", "#163a1c", "#245428", "#3a7030"]
    const trees: { x: number; y: number; w: number; i: number; palm: boolean }[] = []
    for (let i = 0; i < 52; i++) {
      const side = i % 2 === 0 ? -1 : 1
      const y = (i / 52) * STRIP + hash(i, 1, 16) * 10
      const width = 18 + hash(i, 2, 16) * 24
      const x = riverX(y) + side * (20 + width * 0.35 + hash(i, 3, 16) * 42)
      trees.push({ x, y, w: width, i, palm: i % 6 === 4 })
    }
    for (const t of trees) if (!t.palm) shadow(img, t.x + 5, t.y + t.w * 0.3 + 4, t.w * 0.48, t.w * 0.3)
    for (const t of trees) {
      if (t.palm) {
        palm(img, t.x, t.y, 9 + t.w * 0.15, 1600 + t.i)
        continue
      }
      const tones = t.i % 5 === 0 ? olive : t.i % 3 === 0 ? deep : greens
      puffCloud(img, t.x, t.y + t.w * 0.3, t.w, 1600 + t.i, tones, true)
      leafy(img, t.x, t.y, t.w * 0.36, 1600 + t.i, rgb(tones[4]), rgb(tones[1]))
      // Flowers on a few.
      if (t.i % 7 === 3) for (let k = 0; k < 5; k++) put(img, Math.round(t.x + (hash(t.i, k, 7) - 0.5) * t.w * 0.5), wrapY(t.y + (hash(t.i, k, 9) - 0.5) * 8), rgb(k % 2 ? "#e85a8a" : "#f0c040"))
    }
    // Vines hanging across the edge of the water.
    for (let i = 0; i < 4; i++) {
      const y0 = 20 + i * 48
      const side = i % 2 === 0 ? -1 : 1
      const x0 = riverX(y0) + side * 18
      for (let d = 0; d < 10; d++) {
        const x = x0 - side * d * 0.7
        const y = y0 + Math.sin(d * 0.6) * 2 + d * 0.3
        put(img, Math.round(x), wrapY(y), rgb("#2e5a26"))
        if (d % 3 === 2) put(img, Math.round(x), wrapY(y + 1), rgb("#4e8a3a"))
      }
    }
    // Empty cocoons hanging by the river.
    for (const [y, side] of [
      [40, -1],
      [130, 1],
    ] as const) {
      const x = riverX(y) + side * 19
      line(img, x, y - 8, x, y - 4, rgb("#c8c0a0"))
      egg(img, x, y, 2.5, 4, ["#4a4230", "#8a8060", "#c0b490", "#e8e0c0"])
      put(img, Math.round(x), wrapY(y - 1), rgb("#2a2418"))
      put(img, Math.round(x), wrapY(y), rgb("#2a2418"))
    }
    for (let i = 0; i < 9; i++) lights.push({ x: 10 + hash(i, 1, 66) * 140, y: hash(i, 2, 66) * STRIP, kind: "fly" })
  }, 150)
}

// A carved stone: a block with a lit top-left edge and a dark bottom-right
// one; `moss` greens some of it.
function stoneBlock(img: ImageData, x0: number, y0: number, w: number, h: number, tones: [string, string, string, string], moss: number, seed: number): void {
  const [dark, mid, face, lit] = tones.map(rgb) as [RGB, RGB, RGB, RGB]
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let c = y === 0 || x === 0 ? lit : y === h - 1 || x === w - 1 ? dark : hash(seed, Math.floor(x / 3) + Math.floor(y / 3) * 31, 5) > 0.7 ? mid : face
      if (moss > 0 && fbm((x0 + x) / 5, (y0 + y) / 5, seed, 64, 64) > 0.68 - moss * 0.2) c = rgb(dither(x0 + x, y0 + y) < 0.5 ? "#3a5a2c" : "#4a6a30")
      put(img, x0 + x, wrapY(y0 + y), c)
    }
  }
}

/* 17: ruins in the jungle: a carved causeway with the Queen's emblem set in
   it, stepped temple pyramids with stairs and dark shrines, standing and
   fallen pillars, bug-idol statues, roots and vines over the stone. */
function ruins(): Scene {
  return make((img, lights) => {
    // The jungle floor.
    for (let y = 0; y < STRIP; y++) {
      for (let x = 0; x < W; x++) {
        const n = fbm(x / 6, y / 6, 109, 27, 32)
        put(img, x, y, rgb(n > 0.6 ? "#1a321a" : n > 0.46 ? "#122614" : "#0c1a0e"))
      }
    }
    // Trees between the ruins (further down, darker), with shadows.
    const greens: Tones = ["#06120a", "#0e2614", "#183c1e", "#265426", "#3a7030"]
    for (let i = 0; i < 16; i++) {
      const side = i % 2 === 0 ? -1 : 1
      const x = W / 2 + side * (58 + hash(i, 1, 17) * 26)
      const y = (i / 16) * STRIP + 8
      const w = 16 + hash(i, 2, 17) * 14
      shadow(img, x + 4, y + w * 0.3 + 3, w * 0.45, w * 0.28)
      puffCloud(img, x, y + w * 0.3, w, 1700 + i, greens, true)
      leafy(img, x, y, w * 0.34, 1700 + i, rgb(greens[4]), rgb(greens[1]))
    }
    // The causeway: worn flagstones, a carved border each side.
    const stone = ["#3a3832", "#43403a", "#4c483f"].map(rgb) as RGB[]
    for (let y = 0; y < STRIP; y++) {
      for (let x = 50; x < 110; x++) {
        const row = Math.floor(y / 12)
        const fx = Math.floor((x - 50 + (row % 2) * 6) / 12)
        const joint = (x - 50 + (row % 2) * 6) % 12 === 0 || y % 12 === 0
        let c = joint ? rgb(dither(x, y) < 0.5 ? "#1e3418" : "#22241e") : (stone[Math.floor(hash(fx, row, 23) * 3)] as RGB)
        if (!joint && fbm(x / 8, y / 8, 29, 20, 24) > 0.64) c = rgb(dither(x, y) < 0.5 ? "#2e4a26" : "#3a5a2c")
        put(img, x, y, c)
      }
      // Borders: a raised band with a carved notch every few pixels.
      for (const [bx, dir] of [
        [50, 1],
        [109, -1],
      ] as const) {
        put(img, bx, y, rgb("#6a6252"))
        put(img, bx + dir, y, rgb(y % 6 === 0 ? "#2a2620" : "#58524a"))
        put(img, bx + dir * 2, y, rgb("#2a2620"))
        put(img, bx - dir, y, rgb("#1a1a16"))
      }
    }
    // The Queen's emblem set into the causeway: a carved bug in a ring.
    for (const cy of [48, 144]) {
      const cx = W / 2
      for (let a = 0; a < 40; a++) {
        const ang = (a / 40) * Math.PI * 2
        put(img, Math.round(cx + Math.cos(ang) * 13), wrapY(cy + Math.sin(ang) * 13), rgb(Math.sin(ang) < 0 ? "#6a6252" : "#24221c"))
        put(img, Math.round(cx + Math.cos(ang) * 12), wrapY(cy + Math.sin(ang) * 12), rgb("#2a2620"))
      }
      const carve = rgb("#5e5848")
      blob(img, cx, cy + 2, 3, 5, carve)
      blob(img, cx, cy - 5, 2, 2, carve)
      for (let k = -1; k <= 1; k++) {
        line(img, cx - 2, cy + k * 3, cx - 7, cy + k * 3 - 2, carve)
        line(img, cx + 2, cy + k * 3, cx + 7, cy + k * 3 - 2, carve)
      }
    }
    // Cracks, and roots creeping over the stones.
    for (let i = 0; i < 8; i++) {
      let x = 54 + hash(i, 1, 31) * 52
      let y = hash(i, 2, 31) * STRIP
      const root = i % 3 === 0
      for (let k = 0; k < 12; k++) {
        const nx = x + (hash(i, k, 33) - 0.5) * 6
        const ny = y + 2 + hash(i, k, 35) * 3
        line(img, x, y, nx, ny, rgb(root ? "#4a3420" : "#1e1c18"))
        if (root) line(img, x + 1, y, nx + 1, ny, rgb("#2a1e12"))
        x = nx
        y = ny
      }
    }
    // Temple pyramids: stepped, stairs facing the causeway, a dark shrine on
    // top, moss creeping up.
    const steps: [string, string, string, string][] = [
      ["#2a2620", "#4e483e", "#5a544a", "#6e6858"],
      ["#2a2620", "#5a544a", "#66604f", "#7a7262"],
      ["#2a2620", "#66604f", "#726a58", "#8a8270"],
      ["#2a2620", "#726a58", "#7e7664", "#9a9280"],
    ]
    for (const [cx, cy, size, side] of [
      [21, 34, 36, 1],
      [139, 96, 38, -1],
      [20, 150, 32, 1],
    ] as const) {
      for (let k = 0; k < 4; k++) {
        const half = Math.round(size / 2 - k * 4)
        stoneBlock(img, cx - half, cy - half, half * 2, half * 2, steps[k] ?? steps[0], 0.3 - k * 0.08, 900 + k + cx)
      }
      // The stairs, down the side that faces the causeway.
      for (let s2 = 0; s2 < 9; s2++) {
        const x = cx + side * (size / 2 - s2 * 2)
        for (let y = -3; y <= 3; y++) put(img, Math.round(x), wrapY(cy + y), rgb(s2 % 2 ? "#8a8270" : "#4e483e"))
      }
      // The shrine on top: a dark doorway.
      stoneBlock(img, cx - 3, cy - 3, 7, 6, ["#1a1812", "#3a362e", "#3a362e", "#5a544a"], 0, 7)
      blob(img, cx, cy, 1.5, 1.5, rgb("#050403"))
      // Claw marks across a step.
      for (let k = 0; k < 3; k++) line(img, cx - 9 + k * 3, cy - 12, cx - 5 + k * 3, cy - 6, rgb("#1e1a16"))
    }
    // Bug-idol statues on plinths, with braziers burning beside them.
    for (const [cx, cy] of [
      [142, 30],
      [140, 160],
    ] as const) {
      stoneBlock(img, cx - 7, cy - 7, 14, 14, ["#24221c", "#4e483e", "#5a544a", "#7a7262"], 0.2, cx + cy)
      const st: [string, string, string, string] = ["#1e1c18", "#5a5850", "#7a786c", "#a8a494"]
      egg(img, cx, cy + 1, 3, 4, st)
      egg(img, cx, cy - 4, 2, 2, st)
      for (let k = -1; k <= 1; k++) {
        line(img, cx - 3, cy + k * 2, cx - 6, cy + k * 2 - 1, rgb(st[2]))
        line(img, cx + 3, cy + k * 2, cx + 6, cy + k * 2 - 1, rgb(st[2]))
      }
      blob(img, cx - 9, cy + 9, 2, 2, rgb("#2a2018"))
      lights.push({ x: cx - 9, y: cy + 8, kind: "torch" })
    }
    // Pillars along the causeway: round tops with a carved ring; some
    // broken, lying in rubble.
    for (let i = 0; i < 8; i++) {
      const y = (i / 8) * STRIP + 6
      for (const x of [43, 117]) {
        if ((i + (x > 80 ? 1 : 0)) % 5 === 3) {
          // Fallen: a drum on its side, and rubble.
          for (let d = -6; d <= 6; d++) for (let w = -2; w <= 2; w++) put(img, x + d, wrapY(y + w), rgb(w < 0 ? "#8a8270" : w > 1 ? "#3a362e" : "#6a6456"))
          for (let k = 0; k < 4; k++) blob(img, x + (hash(i, k, 37) - 0.5) * 14, y + 4 + hash(i, k, 39) * 4, 1, 1, rgb("#5a544a"))
          continue
        }
        shadow(img, x + 3, y + 3, 5, 4)
        egg(img, x, y, 4.5, 4.5, ["#24221e", "#5a544a", "#7a7262", "#a49a84"])
        for (let a = 0; a < 20; a++) put(img, Math.round(x + Math.cos((a / 20) * Math.PI * 2) * 2.6), wrapY(y + Math.sin((a / 20) * Math.PI * 2) * 2.6), rgb("#5a544a"))
        // Vines wound round a few.
        if (i % 3 === 1) for (let a = 0; a < 6; a++) put(img, Math.round(x - 4 + a * 1.4), wrapY(y + Math.sin(a) * 3), rgb("#3a6a30"))
      }
    }
    // Webs strung between some pillars.
    web(img, 43, 54, 9)
    web(img, 117, 126, 9)
    web(img, 30, 100, 7)
  }, 120)
}

/* 18: the temple's tunnels, going ever down: walls of big dressed blocks
   with a carved frieze along their edge, panels of the Queen (gold in her
   eyes) and niches holding urns; inner faces dropping into shadow, with
   carved pilasters, roots hanging down them and torches on them; square
   pillars with capitals; a floor of worn flagstones of every size, a runner
   of dim gold diamonds, flights of steps down across the corridor, a pit
   where the floor has fallen in; bones, rubble, broken pots and webs. */
function tunnels(): Scene {
  return make((img, lights) => {
    const TOP = 28
    const FACE = 38
    const STAIRS = [62, 158]
    const stairAt = (y: number) => STAIRS.find((s0) => y >= s0 && y < s0 + 14)
    // Each row of flagstones split at its own places.
    const flag = (x: number, y: number) => {
      const row = Math.floor(y / 10)
      let edge = FACE
      let k = 0
      while (edge <= x) {
        edge += 12 + Math.floor(hash(row, k, 131) * 12)
        k++
      }
      const start = edge - (12 + Math.floor(hash(row, k - 1, 131) * 12))
      return { id: k + row * 17, left: x === Math.max(FACE, start), right: x === edge - 1, top: y % 10 === 0, bottom: y % 10 === 9 }
    }
    for (let y = 0; y < STRIP; y++) {
      for (let x = 0; x < W; x++) {
        const d = Math.min(x, W - 1 - x)
        if (d < TOP) {
          // The wall's top: big blocks, each bevelled.
          const row = Math.floor(y / 10)
          const bx = Math.floor((d + (row % 2) * 7) / 14)
          const ix = (d + (row % 2) * 7) % 14
          const iy = y % 10
          const shade = hash(bx + (x > 80 ? 50 : 0), row, 51)
          let c = shade < 0.33 ? "#3a3028" : shade < 0.66 ? "#42362c" : "#4a3e32"
          if (iy === 0 || ix === 0) c = "#5a4a3a"
          if (iy === 9 || ix === 13) c = "#1a140e"
          if (shade > 0.9 && dither(x, y) < 0.45) c = "#2e4a26"
          // The frieze along the edge: a band of carved zigzag, gold-dim.
          if (d >= TOP - 6 && d < TOP - 1) {
            const z = (y + (d - (TOP - 6)) * 2) % 8
            c = d === TOP - 6 || d === TOP - 2 ? "#5a4a3a" : z === 0 || z === 4 ? "#8a6a30" : "#2a2018"
          }
          if (d === TOP - 1) c = "#7a644c"
          put(img, x, y, rgb(c))
        } else if (d < FACE) {
          // The inner face, dropping into shadow, courses of stone, a carved
          // pilaster every so often.
          const k = d - TOP
          let c = ["#5e4c3a", "#524232", "#46382a", "#3c3024", "#32281e", "#2a2018", "#221a12", "#1c150e", "#16100a", "#120c08"][k] ?? "#120c08"
          const pil = ((y + (x > 80 ? 12 : 0)) % 24) < 3
          if (pil && k < 7) c = k < 2 ? "#7a644c" : "#4a3e30"
          if (y % 7 === 0 && !pil) c = "#140e08"
          put(img, x, y, rgb(c))
        } else {
          const st = stairAt(y)
          if (st !== undefined) {
            // A flight of steps down: each lit along its edge, its riser in
            // shadow.
            const k = (y - st) % 3
            put(img, x, y, rgb(k === 0 ? "#5a4632" : k === 1 ? "#2e241a" : "#120e0a"))
            continue
          }
          const f = flag(x, y)
          const n = hash(f.id, 7, 133)
          let c = n < 0.3 ? "#1a1510" : n < 0.7 ? "#1e1812" : "#221b14"
          if (f.top || f.left) c = "#2a2118"
          if (f.bottom || f.right) c = "#0a0806"
          // Worn smooth down the middle; dust in the corners.
          if (!f.top && !f.left && !f.bottom && !f.right && dither(x, y) < 0.06) c = "#2e2418"
          // The runner of gold diamonds.
          const mid = Math.abs(x - W / 2)
          const dy = ((y % 16) + 16) % 16
          const dd = mid + Math.abs(dy - 8)
          if (dd <= 4 && dd >= 3) c = "#4a3618"
          if (dd === 0) c = "#8a6a30"
          put(img, x, y, rgb(c))
        }
      }
    }
    // Shadow at the foot of each face, and under each step's edge.
    for (let y = 0; y < STRIP; y++) {
      for (let k = 0; k < 4; k++) {
        if (dither(k, y) < 0.8 - k * 0.2) {
          tone(img, FACE + k, y, 0.45)
          tone(img, W - 1 - FACE - k, y, 0.45)
        }
      }
    }
    // A pit where the floor has given way: blackness, broken stone at its
    // rim, cracks running out.
    const pit = { x: 54, y: 112 }
    for (let yy = -6; yy <= 6; yy++) {
      for (let xx = -9; xx <= 9; xx++) {
        const r = Math.hypot(xx / 9, yy / 6) + (hash(xx, yy, 137) - 0.5) * 0.25
        if (r < 0.75) put(img, pit.x + xx, wrapY(pit.y + yy), rgb("#000000"))
        else if (r < 0.95) put(img, pit.x + xx, wrapY(pit.y + yy), rgb(yy < 0 ? "#120c08" : "#3a2e22"))
      }
    }
    for (let k = 0; k < 4; k++) {
      let x = pit.x + (k - 1.5) * 6
      let y = pit.y + (k < 2 ? -6 : 6)
      for (let m = 0; m < 6; m++) {
        const nx = x + (hash(k, m, 139) - 0.5) * 4
        const ny = y + (k < 2 ? -2 : 2)
        line(img, x, y, nx, ny, rgb("#0a0806"))
        x = nx
        y = ny
      }
    }
    // Square pillars with capitals, standing out from the faces.
    for (let i = 0; i < 4; i++) {
      for (const [x0, y0] of [
        [TOP + 2, 6 + i * 48],
        [W - TOP - 14, 30 + i * 48],
      ] as const) {
        if (stairAt(y0) !== undefined || stairAt(y0 + 12) !== undefined) continue
        stoneBlock(img, x0, y0, 12, 12, ["#1e160e", "#4a3e32", "#56483a", "#8a7258"], 0, x0 + y0)
        stoneBlock(img, x0 + 3, y0 + 3, 6, 6, ["#2a2018", "#5a4a3a", "#66543e", "#9a8264"], 0, x0 + y0 + 1)
        for (let k = 0; k < 4; k++) for (let y = 0; y < 12; y++) if (dither(k, y) < 0.8 - k * 0.2) tone(img, x0 < 80 ? x0 + 12 + k : x0 - 1 - k, y0 + y + 2, 0.5)
      }
    }
    // On the wall tops: panels of the Queen and her brood (her eyes set with
    // gold), and niches holding urns.
    const carve = rgb("#6e5a44")
    const deep = rgb("#1e160e")
    for (let i = 0; i < 4; i++) {
      const y = 20 + i * 48
      for (const [x0, flip] of [
        [2, i % 2],
        [W - 24, (i + 1) % 2],
      ] as const) {
        if (flip) {
          // A niche: a dark recess with an urn, a glint of gold beside it.
          for (let yy = 0; yy < 16; yy++) for (let xx = 0; xx < 18; xx++) put(img, x0 + xx + 2, wrapY(y + yy + 3), rgb(yy === 0 || xx === 0 ? "#0a0604" : yy === 15 || xx === 17 ? "#6e5a44" : "#140e08"))
          egg(img, x0 + 11, y + 11, 3.5, 4, ["#1e120a", "#6a3a1e", "#9a5a2c", "#c88a4a"])
          blob(img, x0 + 11, y + 6, 1.5, 0.8, rgb("#3a2010"))
          put(img, x0 + 5, wrapY(y + 15), rgb("#f0c040"))
          put(img, x0 + 6, wrapY(y + 15), rgb("#a07a20"))
          continue
        }
        for (let yy = 0; yy < 22; yy++) for (let xx = 0; xx < 22; xx++) put(img, x0 + xx, wrapY(y + yy), yy === 0 || xx === 0 ? deep : xx === 21 || yy === 21 ? carve : rgb("#2e2418"))
        const cx = x0 + 11
        const cy = y + 11
        blob(img, cx, cy + 2, 4, 6, carve)
        blob(img, cx, cy - 6, 2, 2, carve)
        for (let k = -1; k <= 1; k++) {
          line(img, cx - 2, cy + k * 3, cx - 8, cy + k * 3 - 2, carve)
          line(img, cx + 2, cy + k * 3, cx + 8, cy + k * 3 - 2, carve)
        }
        line(img, cx - 1, cy - 8, cx - 4, cy - 10, carve)
        line(img, cx + 1, cy - 8, cx + 4, cy - 10, carve)
        put(img, cx - 1, wrapY(cy - 6), rgb("#f0c040"))
        put(img, cx + 1, wrapY(cy - 6), rgb("#f0c040"))
      }
    }
    // Roots hanging down the faces from cracks above.
    for (let i = 0; i < 5; i++) {
      const y0 = 10 + i * 38
      const left = i % 2 === 0
      let x = left ? TOP - 1 : W - TOP
      let y = y0
      for (let m = 0; m < 9; m++) {
        put(img, Math.round(x), wrapY(y), rgb(m % 3 === 2 ? "#5a3e24" : "#3a2614"))
        x += left ? 1 : -1
        y += hash(i, m, 141) > 0.5 ? 1 : 0
      }
    }
    // Doorways: gaps in the wall into darkness, steps leading in.
    for (const [x0, y0] of [
      [0, 2],
      [W - TOP, 98],
    ] as const) {
      for (let yy = 0; yy < 14; yy++) {
        for (let xx = 0; xx < TOP; xx++) {
          const into = x0 === 0 ? TOP - xx : xx
          put(img, x0 + xx, wrapY(y0 + yy), rgb(yy === 0 ? "#7a644c" : into < 6 && into % 2 === 0 ? "#2e241a" : "#050302"))
        }
      }
    }
    // Bones, rubble and broken pots by the walls; webs in the corners.
    const bone = rgb("#c8bca0")
    for (let i = 0; i < 6; i++) {
      const y = 12 + i * 32 + hash(i, 1, 57) * 10
      if (stairAt(y) !== undefined) continue
      const x = i % 2 === 0 ? 44 + hash(i, 2, 57) * 6 : W - 48 - hash(i, 2, 57) * 6
      if (i % 3 === 0) {
        blob(img, x, y, 2, 2, bone)
        put(img, Math.round(x - 1), wrapY(y), rgb("#2a2018"))
        put(img, Math.round(x + 1), wrapY(y), rgb("#2a2018"))
        line(img, x + 3, y + 3, x + 7, y + 1, bone)
        line(img, x + 2, y + 5, x + 5, y + 6, bone)
      } else if (i % 3 === 1) {
        for (let k = 0; k < 6; k++) blob(img, x + (hash(i, k, 59) - 0.5) * 9, y + (hash(i, k, 61) - 0.5) * 6, 1, 1, rgb(k % 2 ? "#4a3e32" : "#2e261e"))
      } else {
        egg(img, x, y, 2.5, 2.5, ["#1e120a", "#6a3a1e", "#8a5028", "#b06a34"])
        put(img, Math.round(x + 3), wrapY(y + 2), rgb("#8a5028"))
        put(img, Math.round(x + 4), wrapY(y + 3), rgb("#6a3a1e"))
      }
    }
    web(img, FACE + 2, 20, 6)
    web(img, W - FACE - 3, 140, 6)
    // Torches on the faces.
    for (let i = 0; i < 4; i++) {
      lights.push({ x: 34, y: 44 + i * 48, kind: "torch" })
      lights.push({ x: W - 35, y: 20 + i * 48, kind: "torch" })
    }
    for (const l of lights) {
      blob(img, l.x, l.y + 2, 1.5, 2, rgb("#3a2a1a"))
      put(img, l.x, wrapY(l.y + 4), rgb("#6a5a40"))
    }
  }, 0)
}

/* 19: deep caves: rock walls in layers of stone, lit along their faces and
   casting shadow on the floor; glowing crystals, big glowing mushrooms and
   moss; rock mounds and pebbles; still pools; eggs and webs. */
function caves(): Scene {
  return make((img, lights) => {
    const left = (y: number) => 26 + fbm(y / 22, 1, 61, 1, Math.round(STRIP / 22)) * 26
    const right = (y: number) => W - 26 - fbm(y / 22, 5, 63, 1, Math.round(STRIP / 22)) * 26
    const layers = ["#1a1520", "#221c2a", "#2a2232", "#1e1826", "#2e2638"].map(rgb) as RGB[]
    for (let y = 0; y < STRIP; y++) {
      const l = left(y)
      const r = right(y)
      for (let x = 0; x < W; x++) {
        if (x < l || x > r) {
          const edge = x < l ? l - x : x - r
          // Layers of stone, wavy, broken by cracks.
          const band = Math.floor((x * 0.35 + y + fbm(x / 9, y / 9, 65, 18, Math.round(STRIP / 9)) * 14) / 5) % layers.length
          let c = layers[band] as RGB
          if (fbm(x / 4, y / 4, 67, 40, STRIP / 4) > 0.66) c = rgb("#3a3046")
          // The face along the cave, lit, with a dark lip below it.
          if (edge < 1.5) c = rgb("#6a5a80")
          else if (edge < 3) c = rgb("#4a3e5a")
          put(img, x, y, c)
        } else {
          const n = fbm(x / 5, y / 5, 69, 32, Math.round(STRIP / 5))
          put(img, x, y, rgb(n > 0.62 ? "#181420" : n > 0.45 ? "#100c16" : "#0a080e"))
          // Shadow cast by the walls on the floor nearest them.
          const near = Math.min(x - l, r - x)
          if (near < 4 && dither(x, y) < 0.8 - near * 0.2) put(img, x, y, rgb("#050308"))
          if (dither(x, y) < 0.02) put(img, x, y, rgb("#3a3046"))
        }
      }
    }
    // Glowing moss on the walls.
    for (let i = 0; i < 40; i++) {
      const y = hash(i, 1, 71) * STRIP
      const side = i % 2 === 0
      const x = side ? left(y) - 2 - hash(i, 2, 71) * 6 : right(y) + 2 + hash(i, 2, 71) * 6
      put(img, Math.round(x), wrapY(y), rgb(i % 3 ? "#3a8a5a" : "#6ae0a0"))
    }
    // Rock mounds rising from the floor, lit from the top left.
    for (let i = 0; i < 9; i++) {
      const y = (i / 9) * STRIP + hash(i, 1, 79) * 12
      const near = i % 2 === 0 ? left(y) + 6 + hash(i, 2, 79) * 8 : right(y) - 6 - hash(i, 2, 79) * 8
      const r = 3 + hash(i, 3, 79) * 2
      shadow(img, near + 2, y + 2, r, r * 0.8, 0.4)
      egg(img, near, y, r, r, ["#0a080e", "#221c2a", "#3c3248", "#5a4e6a"])
    }
    // Still pools.
    for (const [cx, cy] of [
      [64, 60],
      [96, 150],
    ] as const) {
      blob(img, cx, cy, 11, 5.5, rgb("#1a1624"))
      blob(img, cx, cy, 10, 5, rgb("#0a1a2a"))
      blob(img, cx - 2, cy - 1, 6, 2, rgb("#10283c"))
      put(img, cx - 4, wrapY(cy - 2), rgb("#4a7aa0"))
      put(img, cx + 3, wrapY(cy + 1), rgb("#2a4a6a"))
      lights.push({ x: cx, y: cy, kind: "pool" })
    }
    // Crystals growing out of the walls.
    for (let i = 0; i < 7; i++) {
      const y = (i / 7) * STRIP + 10
      const side = i % 2 === 0
      const x = side ? left(y) - 2 : right(y) + 2
      const hue = i % 3 === 0 ? ["#3ee0ff", "#c8f8ff", "#1a7a9a"] : ["#b070ff", "#f0dcff", "#5a2a9a"]
      for (let k = 0; k < 5; k++) {
        const len = 7 + (k % 2) * 5 + hash(i, k, 77) * 4
        const a = (side ? 0 : Math.PI) + (k - 2) * 0.38
        for (let d = 0; d < len; d++) {
          const px = Math.round(x + Math.cos(a) * d)
          const py = Math.round(y + Math.sin(a) * d)
          const tip = d > len - 2
          put(img, px, wrapY(py), rgb(hue[d < 2 ? 2 : 0] ?? "#3ee0ff"))
          if (!tip) put(img, px, wrapY(py - 1), rgb(hue[1] ?? "#9ef0ff"))
          if (!tip && d < len - 4) put(img, px, wrapY(py + 1), rgb(hue[2] ?? "#1a7a9a"))
        }
      }
      lights.push({ x, y, kind: "crystal" })
    }
    // Big glowing mushrooms in clusters at the cave's edges: round caps
    // with pale spots, seen from above.
    for (let i = 0; i < 6; i++) {
      const y = (i / 6) * STRIP + 34
      const side = i % 2 === 1
      const x = side ? left(y) + 4 : right(y) - 4
      const caps: [string, string, string, string] = i % 2 ? ["#1a3a2a", "#2a8a5a", "#4ad08a", "#9affc8"] : ["#2a1a3a", "#6a3aa0", "#a060e0", "#e0b0ff"]
      for (let k = 0; k < 3; k++) {
        const cx = x + (hash(i, k, 73) - 0.5) * 8
        const cy = y + (hash(i, k, 75) - 0.5) * 10
        const r = 2 + hash(i, k, 81) * 2.5
        egg(img, cx, cy, r, r * 0.9, caps)
        if (r > 3) put(img, Math.round(cx + 1), wrapY(cy + 1), rgb(caps[3]))
      }
      lights.push({ x, y, kind: "fungus" })
    }
    // Eggs stuck to the walls, and webs across the gaps.
    eggs(img, left(90) - 3, 90, 5, 91)
    eggs(img, right(20) + 3, 20, 4, 92)
    eggs(img, right(170) + 2, 170, 6, 93)
    lights.push({ x: left(90) - 3, y: 90, kind: "egg" }, { x: right(20) + 3, y: 20, kind: "egg" }, { x: right(170) + 2, y: 170, kind: "egg" })
    web(img, left(130) + 4, 130, 8)
    web(img, right(64) - 4, 64, 7)
  }, 0)
}

/* 20: the Brood Queen's hive: walls of honeycomb, its cells holding glowing
   honey, pale larvae or nothing; a band of living, veined flesh where they
   meet the floor; ribs of old chitin; rows of eggs; a floor of membrane
   with veins and pools of slime. A second copy has its veins lit, laid over
   in time with the hive's pulse. */
function hive(): Scene {
  const left = (y: number) => 30 + Math.sin((y / STRIP) * Math.PI * 4) * 6 + fbm(y / 16, 1, 81, 1, Math.round(STRIP / 16)) * 10
  const right = (y: number) => W - 30 - Math.sin((y / STRIP) * Math.PI * 4 + 1) * 6 - fbm(y / 16, 3, 83, 1, Math.round(STRIP / 16)) * 10
  const vein = (x: number, y: number) => Math.abs(fbm(x / 10, y / 10, 85, 16, Math.round(STRIP / 10)) - 0.5) < 0.03
  const lights: Light[] = []
  for (let i = 0; i < 6; i++) {
    const y = 14 + i * 32
    lights.push({ x: left(y) - 6, y, kind: "egg" }, { x: right(y + 16) + 6, y: y + 16, kind: "egg" })
  }
  const paint = (lit: boolean) =>
    make((img) => {
      const flesh = ["#200c16", "#2e1220", "#3e1a2a", "#522436"].map(rgb) as RGB[]
      for (let y = 0; y < STRIP; y++) {
        const l = left(y)
        const r = right(y)
        for (let x = 0; x < W; x++) {
          if (x < l || x > r) {
            const edge = x < l ? l - x : x - r
            let c: RGB
            if (edge > 9) {
              // Honeycomb: six-sided cells (the nearest of a staggered grid
              // of centres, with a wall where two are nearly as near).
              const row0 = Math.floor(y / 7)
              let best = 1e9
              let next = 1e9
              let bc = 0
              let br = 0
              let bx = 0
              let by = 0
              for (let rr = row0 - 1; rr <= row0 + 1; rr++) {
                const off = (((rr % 2) + 2) % 2) * 4
                const c0 = Math.floor((x - off) / 8)
                for (let cc = c0 - 1; cc <= c0 + 1; cc++) {
                  const cx = cc * 8 + off + 4
                  const cy = rr * 7 + 3.5
                  const d = Math.hypot(x + 0.5 - cx, (y + 0.5 - cy) * 1.1)
                  if (d < best) {
                    next = best
                    best = d
                    bc = cc
                    br = rr
                    bx = x + 0.5 - cx
                    by = y + 0.5 - cy
                  } else if (d < next) next = d
                }
              }
              const kind = hash(bc, ((br % 28) + 28) % 28, 87)
              const litSide = bx + by < -1
              if (next - best < 1.1) c = rgb("#2a1406")
              else if (kind < 0.45) c = rgb(litSide ? (lit ? "#f0a838" : "#c07a1c") : lit ? "#b06818" : "#7a4810")
              else if (kind < 0.68) c = rgb(litSide ? "#c8bc98" : "#8a7e60")
              else c = rgb("#120604")
                        } else {
              const n = fbm(x / 7, y / 7, 87, 23, Math.round(STRIP / 7))
              c = flesh[edge < 2 ? 3 : n > 0.58 ? 2 : n > 0.42 ? 1 : 0] as RGB
              if (vein(x, y)) c = rgb(lit ? "#c84070" : "#5a1c30")
              if (edge >= 2 && n > 0.7 && dither(x, y) < 0.3) c = rgb("#7ab05a")
            }
            put(img, x, y, c)
          } else {
            // The floor: membrane, veined, darker toward the middle.
            const near = Math.min(x - l, r - x)
            let c = rgb(near < 3 ? "#1e0a12" : "#14060c")
            if (vein(x + 40, y)) c = rgb(lit ? "#802848" : "#2e0c1a")
            if (fbm(x / 6, y / 6, 89, 27, 32) > 0.72) c = rgb(dither(x, y) < 0.5 ? "#1e2a14" : "#2a3e1c")
            put(img, x, y, c)
          }
        }
      }
      // Ribs of old chitin arching out from the walls.
      for (let i = 0; i < 4; i++) {
        const y = 30 + i * 48
        for (const side of [-1, 1]) {
          const x0 = side < 0 ? left(y) : right(y)
          for (let d = 0; d < 9; d++) {
            const x = x0 - side * d
            const yy = y + Math.sin((d / 9) * Math.PI) * -4
            put(img, Math.round(x), wrapY(yy), rgb("#c8b890"))
            put(img, Math.round(x), wrapY(yy + 1), rgb("#6a5a40"))
          }
        }
      }
      // Rows of eggs in hollows along both walls.
      for (let i = 0; i < 6; i++) {
        const y = 14 + i * 32
        shadow(img, left(y) - 4, y + 3, 7, 5, 0.5)
        shadow(img, right(y + 16) + 8, y + 19, 7, 5, 0.5)
        eggs(img, left(y) - 6, y, 5, 200 + i)
        eggs(img, right(y + 16) + 6, y + 16, 5, 300 + i)
      }
    }, 0).strip
  return { strip: paint(false), lit: paint(true), lights }
}

/* The near layer for each stage: things passing between the ship and the
   scenery, faster than the ground, mostly at the sides: big leaves and vines
   over the jungle, overhanging branches in the ruins, hanging roots and
   chains in the tunnels, rock spires tipped with crystal in the caves,
   strands of slime in the hive. Drawn dark, as close things against the
   light, so they never hide the play. A strip that wraps top to bottom. */
function nearLayer(n: number): HTMLCanvasElement | null {
  const c = canvas(W, STRIP)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const img = g.createImageData(W, STRIP)
  const edgeX = (i: number, reach: number) => (i % 2 === 0 ? hash(i, 5, n) * reach : W - 1 - hash(i, 5, n) * reach)
  if (n === 16 || n === 17) {
    // Big leaves: a stem with a broad blade, dark with a lit midrib.
    const dark = rgb(n === 16 ? "#04100a" : "#040c08")
    const mid = rgb(n === 16 ? "#0c2412" : "#0a1c0e")
    const rib = rgb(n === 16 ? "#2e5a26" : "#24461e")
    for (let i = 0; i < 7; i++) {
      const y0 = (i / 7) * STRIP + hash(i, 1, n) * 14
      const left = i % 2 === 0
      const a = (left ? 0.2 : Math.PI - 0.2) + (hash(i, 2, n) - 0.5) * 0.8
      const len = 22 + hash(i, 3, n) * 14
      const x0 = left ? -4 : W + 3
      for (let d = 0; d < len; d++) {
        const f = d / len
        const w = Math.sin(f * Math.PI) * (5 + hash(i, 4, n) * 3)
        const cx = x0 + Math.cos(a) * d
        const cy = y0 + Math.sin(a) * d
        for (let k = -Math.ceil(w); k <= Math.ceil(w); k++) {
          const px = Math.round(cx - Math.sin(a) * k)
          const py = Math.round(cy + Math.cos(a) * k)
          put(img, px, wrapY(py), Math.abs(k) > w - 1.2 ? dark : mid)
        }
        put(img, Math.round(cx), wrapY(cy), rib)
      }
    }
    // Vines trailing down from the top.
    for (let i = 0; i < 4; i++) {
      const x0 = i % 2 === 0 ? 6 + i * 3 : W - 7 - i * 3
      const y0 = (i / 4) * STRIP
      for (let d = 0; d < 30; d++) {
        const x = x0 + Math.sin(d * 0.3 + i) * 2
        put(img, Math.round(x), wrapY(y0 + d), mid)
        if (d % 5 === 2) {
          put(img, Math.round(x + 1), wrapY(y0 + d), rib)
          put(img, Math.round(x + 2), wrapY(y0 + d + 1), mid)
        }
      }
    }
  } else if (n === 18) {
    // Hanging roots and old chains.
    for (let i = 0; i < 6; i++) {
      const y0 = (i / 6) * STRIP
      const x0 = edgeX(i, 14)
      const chain = i % 3 === 1
      for (let d = 0; d < 26; d++) {
        const x = x0 + (chain ? 0 : Math.sin(d * 0.4 + i) * 2)
        if (chain) put(img, Math.round(x), wrapY(y0 + d), rgb(d % 3 === 0 ? "#3a342e" : d % 3 === 1 ? "#1a1612" : "#2a2420"))
        else {
          put(img, Math.round(x), wrapY(y0 + d), rgb("#1a0e06"))
          if (d % 6 === 3) put(img, Math.round(x + (i % 2 ? -1 : 1)), wrapY(y0 + d + 1), rgb("#1a0e06"))
        }
      }
    }
  } else if (n === 19) {
    // Spires of rock at the sides, their tips crystal.
    for (let i = 0; i < 6; i++) {
      const y0 = (i / 6) * STRIP + hash(i, 1, n) * 16
      const left = i % 2 === 0
      const len = 18 + hash(i, 2, n) * 12
      const base = 7 + hash(i, 3, n) * 4
      for (let d = 0; d < len; d++) {
        const w = base * (1 - d / len)
        for (let k = -Math.ceil(w); k <= Math.ceil(w); k++) {
          const x = left ? d - 2 : W + 1 - d
          const tip = d > len - 5
          const c = tip ? (k < 0 ? (i % 3 === 0 ? "#c8f8ff" : "#f0dcff") : i % 3 === 0 ? "#3ee0ff" : "#b070ff") : k < -w + 1.5 ? "#5a4e6a" : k > w - 1.5 ? "#140f1a" : "#2a2234"
          put(img, x, wrapY(y0 + k), rgb(c))
        }
      }
    }
  } else {
    // Strands of slime hanging from the hive, glistening.
    for (let i = 0; i < 8; i++) {
      const y0 = (i / 8) * STRIP
      const x0 = edgeX(i, 18)
      const len = 12 + hash(i, 2, n) * 18
      for (let d = 0; d < len; d++) {
        put(img, Math.round(x0 + Math.sin(d * 0.2) * 1), wrapY(y0 + d), rgb(d % 7 === 2 ? "#9ad07a" : "#2a3a1a"))
      }
      blob(img, x0, y0 + len, 1.5, 2, rgb("#3a5a24"))
      put(img, Math.round(x0), wrapY(y0 + len - 1), rgb("#c8f0a0"))
    }
  }
  g.putImageData(img, 0, 0)
  return c
}

type Scenes = { 16: Scene; 17: Scene; 18: Scene; 19: Scene; 20: Scene }
let scenes: Scenes | null = null
let near: Record<number, HTMLCanvasElement | null> | null = null
function prepare(): Scenes {
  if (!scenes) scenes = lazyRecord<Scenes>({ 16: jungle, 17: ruins, 18: tunnels, 19: caves, 20: hive })
  if (!near) near = lazyRecord<Record<number, HTMLCanvasElement | null>>({ 16: () => nearLayer(16), 17: () => nearLayer(17), 18: () => nearLayer(18), 19: () => nearLayer(19), 20: () => nearLayer(20) })
  return scenes
}

// How fast each stage's scene scrolls (pixels a second).
const SPEED: Record<number, number> = { 16: 14, 17: 12, 18: 16, 19: 11, 20: 6 }

// Soft round glows, made once and reused (drawn with a changing strength).
const glows = new Map<string, HTMLCanvasElement | null>()
function glow(colour: string, r: number): HTMLCanvasElement | null {
  const key = `${colour}|${r}`
  if (glows.has(key)) return glows.get(key) ?? null
  const c = canvas(r * 2, r * 2)
  const g = c?.getContext("2d")
  if (c && g) {
    const gr = g.createRadialGradient(r, r, 0, r, r, r)
    gr.addColorStop(0, `rgba(${colour}, 1)`)
    gr.addColorStop(1, `rgba(${colour}, 0)`)
    g.fillStyle = gr
    g.fillRect(0, 0, r * 2, r * 2)
  }
  glows.set(key, c)
  return c
}

// The live lights over a scene scrolled down by `off`.
function paintLights(ctx: CanvasRenderingContext2D, lights: Light[], off: number, time: number, calm: boolean): void {
  const base = ctx.globalAlpha
  for (const l of lights) {
    for (const wrap of [0, -STRIP]) {
      const y = Math.round(l.y + (((off % STRIP) + STRIP) % STRIP) + wrap)
      if (y < -20 || y > H + 20) continue
      if (l.kind === "torch") {
        // A flame and a warm, flickering pool of light.
        const f = calm ? 0.5 : 0.5 + 0.25 * Math.sin(time * 13 + l.y) + 0.25 * Math.sin(time * 7.3 + l.x)
        const halo = glow("255, 150, 60", 20)
        if (halo) {
          ctx.globalAlpha = base * (0.35 + f * 0.15)
          const r = 16 + f * 4
          ctx.drawImage(halo, l.x - r, y - r, r * 2, r * 2)
          ctx.globalAlpha = base
        }
        ctx.fillStyle = "#ffd060"
        ctx.fillRect(l.x, y - 1 - Math.round(f), 1, 2 + Math.round(f))
        ctx.fillStyle = "#ff8020"
        ctx.fillRect(l.x - 1, y, 3, 1)
      } else if (l.kind === "crystal" || l.kind === "fungus") {
        const f = calm ? 0.5 : 0.5 + 0.5 * Math.sin(time * 1.6 + l.y * 0.1)
        const crystal = l.kind === "crystal"
        const halo = crystal ? glow("120, 220, 255", 18) : glow("150, 255, 90", 10)
        if (halo) {
          ctx.globalAlpha = base * (crystal ? 0.16 + f * 0.14 : 0.12 + f * 0.1)
          ctx.drawImage(halo, l.x - halo.width / 2, y - halo.height / 2)
          ctx.globalAlpha = base
        }
      } else if (l.kind === "pool") {
        // Drips from the roof land in the pool: a ring spreads and fades.
        if (calm) continue
        const k = (time * 0.55 + l.x * 0.01) % 1
        const r = 1 + k * 8
        ctx.fillStyle = k < 0.5 ? "#6a9ac0" : "#3a5a7a"
        for (let a = 0; a < 16; a++) {
          if (k > 0.6 && a % 2 === 0) continue
          ctx.fillRect(Math.round(l.x + Math.cos((a / 16) * Math.PI * 2) * r), Math.round(y + Math.sin((a / 16) * Math.PI * 2) * r * 0.5), 1, 1)
        }
        // The drop falling into it, just before.
        if (k > 0.9) {
          ctx.fillStyle = "#9ac8e8"
          ctx.fillRect(Math.round(l.x), Math.round(y - (1 - k) * 60), 1, 2)
        }
      } else if (l.kind === "egg") {
        // Something stirs inside: the eggs glow, each in its own time.
        const f = calm ? 0.3 : Math.pow(0.5 + 0.5 * Math.sin(time * 1.3 + l.y * 0.37 + l.x), 4)
        const halo = glow("200, 230, 120", 9)
        if (halo && f > 0.05) {
          ctx.globalAlpha = base * f * 0.55
          ctx.drawImage(halo, l.x - 9, y - 9)
          ctx.globalAlpha = base
        }
      } else if (!calm) {
        // A firefly, wandering, blinking.
        const x = Math.round(l.x + Math.sin(time * 0.9 + l.y) * 8)
        const yy = Math.round(y + Math.cos(time * 0.7 + l.x) * 6)
        if (Math.sin(time * 3 + l.x) > -0.3) {
          ctx.fillStyle = "#e8ff80"
          ctx.fillRect(x, yy, 1, 1)
        }
      }
    }
  }
}

/* The life of each place, drawn live: birds, butterflies and falling leaves
   over the jungle and ruins; dust in the air, embers off the torches and
   bats in the tunnels; spores and bats in the caves; things crawling on the
   walls and slime dripping in the hive. Worked out from the time alone (no
   state), so it costs almost nothing. `off`: how far the scene has
   scrolled, for things that sit on the ground. */
function paintLife(ctx: CanvasRenderingContext2D, n: number, time: number, off: number): void {
  const px = (x: number, y: number, c: string, w = 1, h = 1) => {
    ctx.fillStyle = c
    ctx.fillRect(Math.round(x), Math.round(y), w, h)
  }
  const ground = (y: number) => (((y + off) % STRIP) + STRIP) % STRIP
  // Birds: a small flock crossing now and then, wings beating.
  const birds = (colour: string) => {
    const cycle = 11
    const k = (time % cycle) / cycle
    if (k > 0.55) return
    const run = Math.floor(time / cycle)
    const dir = run % 2 === 0 ? 1 : -1
    const x0 = dir > 0 ? -20 + k * 380 : W + 20 - k * 380
    const y0 = 30 + (run * 37) % 90 + k * 30
    for (let i = 0; i < 5; i++) {
      const x = x0 - dir * (i % 2 === 0 ? i * 5 : i * 4)
      const y = y0 + (i % 2 === 0 ? i * 3 : -i * 2)
      const up = Math.floor(time * 9 + i) % 2 === 0
      px(x - 2, y + (up ? -1 : 1), colour)
      px(x - 1, y, colour)
      px(x, y + 1, colour)
      px(x + 1, y, colour)
      px(x + 2, y + (up ? -1 : 1), colour)
    }
  }
  // Leaves (or dust, or spores) drifting down and side to side.
  const drift = (count: number, colours: string[], speed: number, seed: number) => {
    for (let i = 0; i < count; i++) {
      const x = (i * 53 + seed * 17) % W + Math.sin(time * 1.3 + i) * 6
      const y = (time * speed * (0.7 + (i % 3) * 0.2) + i * 41) % (H + 10) - 5
      px(x, y, colours[i % colours.length] ?? "#ffffff")
    }
  }
  // Crawlers: little bugs creeping up and down the sides (they sit on the
  // ground, so they scroll with it).
  const crawlers = (count: number, colour: string, edge: (y: number) => number) => {
    for (let i = 0; i < count; i++) {
      const side = i % 2 === 0 ? -1 : 1
      const sy = (i * 61 + Math.sin(time * 0.4 + i) * 12 + 1000) % STRIP
      const y = ground(sy)
      const x = W / 2 + side * edge(sy) + Math.sin(time * 1.7 + i * 2) * 2
      const step = Math.floor(time * 8 + i) % 2
      px(x - 1, y, colour, 3, 2)
      px(x - 2 + step, y - 1, colour)
      px(x + 2 - step, y - 1, colour)
      px(x - 2 + (1 - step), y + 2, colour)
      px(x + 2 - (1 - step), y + 2, colour)
    }
  }
  // Bats: dark shapes flitting across, wings flapping.
  const bats = (count: number) => {
    for (let i = 0; i < count; i++) {
      const cycle = 6 + i * 2.3
      const k = ((time + i * 2.1) % cycle) / cycle
      if (k > 0.45) continue
      const dir = i % 2 === 0 ? 1 : -1
      const x = dir > 0 ? -10 + k * 400 : W + 10 - k * 400
      const y = 40 + i * 37 + Math.sin(time * 6 + i) * 4
      const up = Math.floor(time * 12 + i) % 2 === 0
      px(x - 1, y, "#140c18", 3, 2)
      px(x - 3, y + (up ? -1 : 1), "#140c18", 2, 1)
      px(x + 2, y + (up ? -1 : 1), "#140c18", 2, 1)
    }
  }
  if (n === 16) {
    // The river flowing: glints of light running down it.
    for (let i = 0; i < 12; i++) {
      const sy = (((i * 16 - time * 12) % STRIP) + STRIP) % STRIP
      const x = riverX(sy) + ((i * 7) % 11) - 5
      px(x, ground(sy), i % 3 === 0 ? "#6aa8d0" : "#2a5a7a", 2, 1)
    }
    birds("#0a1a0c")
    drift(6, ["#5a9a3a", "#c8b040", "#8aba48"], 12, 1)
    // Butterflies near the flowers, wings opening and closing.
    for (let i = 0; i < 4; i++) {
      const x = (i % 2 ? 26 : W - 26) + Math.sin(time * 0.8 + i * 3) * 14
      const y = ground(30 + i * 47) + Math.cos(time * 1.1 + i) * 8
      const open = Math.floor(time * 7 + i) % 2 === 0
      const c = i % 2 ? "#f0c040" : "#e85a8a"
      px(x, y, c, open ? 1 : 1, 1)
      if (open) {
        px(x - 1, y - 1, c)
        px(x + 1, y - 1, c)
      }
    }
  } else if (n === 17) {
    birds("#081408")
    drift(5, ["#6a8a3a", "#b0a050"], 10, 2)
    crawlers(4, "#1a1410", (y) => 22 + (y % 30))
  } else if (n === 18) {
    // Dust hanging in the torchlight, embers rising off the torches.
    drift(8, ["#5a4a38", "#7a6a50"], 4, 3)
    for (let i = 0; i < 8; i++) {
      const k = (time * 0.9 + i * 0.37) % 1
      const side = i % 2 === 0
      const sy = side ? 44 + (i >> 1) * 48 : 20 + (i >> 1) * 48
      const y = ground(sy) - k * 12
      const x = (side ? 34 : W - 35) + Math.sin(time * 3 + i) * 2
      if (k < 0.8) px(x, y, k < 0.4 ? "#ffd060" : "#ff7020")
    }
    bats(2)
    crawlers(3, "#120c08", () => 42)
  } else if (n === 19) {
    // Spores glowing as they float.
    for (let i = 0; i < 10; i++) {
      const x = (i * 37 + 11) % W + Math.sin(time * 0.6 + i) * 8
      const y = (H + 10) - ((time * 5 + i * 31) % (H + 20))
      px(x, y, i % 3 === 0 ? "#9ef0ff" : "#9aff60")
    }
    bats(3)
    crawlers(4, "#2a2232", (y) => 30 + Math.sin(y * 0.05) * 8)
  } else if (n === 20) {
    // Larvae crawling on the hive walls, slime dripping, spores.
    crawlers(8, "#c8c890", (y) => 46 + Math.sin(y * 0.06) * 6)
    for (let i = 0; i < 6; i++) {
      const k = (time * 0.5 + i * 0.29) % 1
      const side = i % 2 === 0 ? -1 : 1
      const x = W / 2 + side * (44 + (i % 3) * 3)
      const y = ground(20 + i * 31) + k * 14
      px(x, y, "#7ab05a", 1, k < 0.85 ? 2 : 1)
    }
    for (let i = 0; i < 6; i++) {
      const x = (i * 29 + 7) % W + Math.sin(time * 0.8 + i) * 6
      const y = (H + 10) - ((time * 4 + i * 37) % (H + 20))
      px(x, y, "#ff8ab0")
    }
  }
}

/* Soft mist drifting over the jungle, slower than the trees. */
function paintMist(ctx: CanvasRenderingContext2D, time: number): void {
  for (let i = 0; i < 4; i++) {
    const x = (i % 2 ? 24 : W - 24) + Math.sin(time * 0.2 + i) * 10
    const y = ((time * 8 + i * 60) % (H + 80)) - 40
    const r = 30 + i * 4
    const mist = glow("200, 230, 210", 42)
    if (!mist) return
    const base = ctx.globalAlpha
    ctx.globalAlpha = base * 0.16
    ctx.drawImage(mist, x - r, y - r, r * 2, r * 2)
    ctx.globalAlpha = base
  }
}

/* Paints one stage's scene at a moment. */
export function paintUnderworldStage(ctx: CanvasRenderingContext2D, stage: number, time: number, calm: boolean, alpha = 1, ship: { x: number; y: number } | null = null, flare = 0, drain = 0, push = 0): void {
  const s = prepare()
  const n = Math.max(16, Math.min(20, stage)) as 16 | 17 | 18 | 19 | 20
  const scene = s[n]
  const t = calm ? 0 : time
  // (`push`: extra distance, the ship racing back up through it.)
  const off = t * (SPEED[n] ?? 10) + push
  ctx.imageSmoothingEnabled = false
  ctx.globalAlpha = alpha
  if (!scene.strip) {
    ctx.fillStyle = "#061018"
    ctx.fillRect(0, 0, W, H)
    return
  }
  scrollStrip(ctx, scene.strip, -off)
  // The hive breathes: its veins glow in a slow pulse.
  if (n === 20 && scene.lit) {
    const pulse = calm ? 0.3 : Math.pow(0.5 + 0.5 * Math.sin(time * 2.1), 3)
    ctx.globalAlpha = alpha * pulse * 0.6
    scrollStrip(ctx, scene.lit, -off)
    ctx.globalAlpha = alpha
  }
  paintLights(ctx, scene.lights, off, time, calm)
  if (!calm) paintLife(ctx, n, time, off)
  if (!calm) paintPlanetAlive(ctx, n, time, off, scene.lights)
  if (n === 16 && !calm) paintMist(ctx, time)
  // The hive's heart: the power source, deep inside (stage 20).
  if (n === 20 && !coreTaken) paintCore(ctx, time, calm, flare, drain)
  // Underground (tunnels and caves), darkness closes in: only what is near
  // the ship, a torch or a glowing crystal can be seen.
  if (n === 18 || n === 19) paintDark(ctx, n, scene.lights, off, time, calm, ship)
  if (!calm) paintAfterDark(ctx, n, time, off, scene.lights)
  // The near layer, passing faster than the ground.
  const fore = near?.[n]
  if (fore) scrollStrip(ctx, fore, -off * 1.9)
  // Darker the deeper it goes.
  const dark = [0, 0.08, 0.06, 0.08, 0.18][n - 16] ?? 0
  if (dark > 0) {
    const g = ctx.createRadialGradient(W / 2, H * 0.62, 40, W / 2, H * 0.55, 140)
    g.addColorStop(0, "rgba(0, 0, 0, 0)")
    g.addColorStop(1, `rgba(0, 0, 0, ${dark * 2.2})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }
  ctx.globalAlpha = 1
}

// The darkness over the tunnels and caves, made fresh each frame with holes
// of light cut into it.
let darkLayer: HTMLCanvasElement | null = null
function paintDark(ctx: CanvasRenderingContext2D, n: number, lights: Light[], off: number, time: number, calm: boolean, ship: { x: number; y: number } | null): void {
  if (!darkLayer) darkLayer = canvas(W, H)
  const g = darkLayer?.getContext("2d")
  const hole = glow("0, 0, 0", 32)
  if (!darkLayer || !g || !hole) return
  g.globalCompositeOperation = "source-over"
  g.clearRect(0, 0, W, H)
  g.fillStyle = n === 18 ? "rgba(4, 2, 1, 0.62)" : "rgba(2, 1, 6, 0.7)"
  g.fillRect(0, 0, W, H)
  g.globalCompositeOperation = "destination-out"
  const cut = (x: number, y: number, r: number, k: number) => {
    g.globalAlpha = k
    g.drawImage(hole, x - r, y - r, r * 2, r * 2)
  }
  // The ship's own light, a little ahead of it.
  const sx = ship?.x ?? W / 2
  const sy = ship?.y ?? H - 26
  const breathe = calm ? 1 : 1 + Math.sin(time * 3) * 0.03
  cut(sx, sy - 10, 54 * breathe, 1)
  cut(sx, sy - 40, 40, 0.7)
  // Torches, crystals and glowing fungus light their own patches.
  const o = ((off % STRIP) + STRIP) % STRIP
  for (const l of lights) {
    if (l.kind !== "torch" && l.kind !== "crystal" && l.kind !== "fungus") continue
    for (const wrap of [0, -STRIP]) {
      const y = l.y + o + wrap
      if (y < -40 || y > H + 40) continue
      const flick = l.kind === "torch" && !calm ? 0.9 + 0.1 * Math.sin(time * 13 + l.y) : 1
      cut(l.x, y, l.kind === "torch" ? 30 * flick : l.kind === "crystal" ? 24 : 16, l.kind === "torch" ? 0.95 : 0.75)
    }
  }
  // The middle, where the enemies come from, never quite goes black.
  cut(W / 2, 40, 60, 0.45)
  g.globalAlpha = 1
  g.globalCompositeOperation = "source-over"
  ctx.drawImage(darkLayer, 0, 0)
}

/* The power source: a great crystal at the hive's heart, deep inside,
   pulsing with light, veins of its glow reaching out. `flare` (0 to 1): the
   Brood Queen beaten, its power free, it blazes. `drain`: the Queen is
   drawing on it, and it dims and flickers. */
function paintCore(ctx: CanvasRenderingContext2D, time: number, calm: boolean, flare: number, drain = 0, x = W / 2, y = 34, size = 1): void {
  const flicker = drain > 0 && !calm ? (Math.sin(time * 37) > 0.3 ? 0.15 : 0.45) : 1
  const pulse = (calm ? 0.5 : 0.5 + 0.5 * Math.sin(time * 2.1)) * (drain > 0 ? flicker : 1)
  const base = ctx.globalAlpha
  const halo = glow("120, 255, 200", 40)
  if (halo) {
    ctx.globalAlpha = base * (0.35 + pulse * 0.25 + flare * 0.4)
    const r = (30 + pulse * 6 + flare * 30) * size
    ctx.drawImage(halo, x - r, y - r, r * 2, r * 2)
    ctx.globalAlpha = base
  }
  // Rays of its light, turning slowly.
  ctx.fillStyle = flare > 0 ? "#e8fff4" : "#7affc8"
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + (calm ? 0 : time * 0.3)
    const len = (14 + pulse * 6 + flare * 30) * size
    for (let d = 8 * size; d < len; d += 2) {
      if ((d + k) % 4 === 0) continue
      ctx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.8), 1, 1)
    }
  }
  // The crystal itself: a tall diamond, its facets lit from the top left.
  const faces = ["#1a6a5a", "#3ac8a0", "#9affe0", "#e8fff8"]
  const tall = Math.max(1, Math.round(9 * size))
  for (let yy = -tall; yy <= tall; yy++) {
    const w = Math.round(5 * size * (1 - Math.abs(yy) / (tall + 0.5)))
    for (let xx = -w; xx <= w; xx++) {
      const f = xx < 0 ? (yy < 0 ? 3 : 1) : yy < 0 ? 2 : 0
      ctx.fillStyle = faces[Math.min(3, f + (pulse > 0.8 || flare > 0 ? 1 : 0))] ?? "#e8fff8"
      ctx.fillRect(Math.round(x + xx), Math.round(y + yy), 1, 1)
    }
  }
  ctx.fillStyle = "#ffffff"
  ctx.fillRect(Math.round(x - 2 * size), Math.round(y - 5 * size), 1, 2)
}

// The power source anywhere, at any size (the ship pulling it in).
export function paintCoreAt(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, time: number, flare: number): void {
  paintCore(ctx, time, false, flare, 0, x, y, size)
}

// Once the ship has taken the power source, the hive's heart is empty.
let coreTaken = false
export function setCoreTaken(taken: boolean): void {
  coreTaken = taken
}

let shownStage = -1
let fadeFrom = -1
let fadeAt = 0
const FADE = 2.2

/* Paints world 4 for this moment: the stage's own scene, fading from the
   last stage's when the ship flows from one into the next. */
export function paintUnderworld(ctx: CanvasRenderingContext2D, stage: number, time: number, calm: boolean, ship: { x: number; y: number } | null = null, flare = 0, drain = 0): void {
  if (stage !== shownStage) {
    fadeFrom = shownStage >= 16 && shownStage < stage && !calm ? shownStage : -1
    fadeAt = time
    shownStage = stage
  }
  const fade = fadeFrom >= 0 ? (time - fadeAt) / FADE : 1
  if (fade < 1) {
    paintUnderworldStage(ctx, fadeFrom, time, calm, 1, ship, flare, drain)
    paintUnderworldStage(ctx, stage, time, calm, Math.max(0, fade), ship, flare, drain)
    return
  }
  fadeFrom = -1
  paintUnderworldStage(ctx, stage, time, calm, 1, ship, flare, drain)
}

/* The timings of world 4's events, so the sounds keep in step with the
   pictures: parrots bursting out of the jungle (16), stone crumbling off the
   ruins (17), the carvings' eyes glowing and a cloud of bats (18), the eyes
   of something huge opening in the cave wall (19), and eggs twitching in the
   hive (20). */
export const PLANET_EVENTS = { parrots: 9, rain: 17, rainFor: 7, crumble: 6.3, snake: 13, eyes: 7.7, bats: 10.1, beast: 11, beastFor: 4, eggs: 3.1 }

// A soft round glow.
function glowAt(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, rgbText: string, a: number): void {
  if (a <= 0.01 || r <= 0.5) return
  const g = ctx.createRadialGradient(x, y, 0, x, y, r)
  g.addColorStop(0, `rgba(${rgbText}, ${a})`)
  g.addColorStop(1, `rgba(${rgbText}, 0)`)
  ctx.fillStyle = g
  ctx.fillRect(x - r, y - r, r * 2, r * 2)
}
const onGround = (sy: number, off: number) => (((sy + off) % STRIP) + STRIP) % STRIP

/* Under the dark (it covers the tunnels and caves):
   16: parrots bursting up out of the treetops in a flurry of colour, monkeys
       swinging through the trees at the sides and shaking the leaves, and a
       rain shower passing over now and then, rippling the river.
   17: stones crumbling off the ruins in a puff of dust, a great snake
       winding through the vines, sunbeams slanting through the trees with
       butterflies dancing in them.
   18: a cloud of bats swirling down the corridor.
   20: the hive's veins carrying pulses of light along them, larvae
       scurrying in streams along the walls, eggs twitching and wobbling. */
function paintPlanetAlive(ctx: CanvasRenderingContext2D, n: number, time: number, off: number, lights: Light[]): void {
  const px = (x: number, y: number, c: string, w = 1, h = 1) => {
    ctx.fillStyle = c
    ctx.fillRect(Math.round(x), Math.round(y), w, h)
  }
  if (n === 16) {
    // Parrots.
    {
      const k = Math.floor(time / PLANET_EVENTS.parrots)
      const e = time - k * PLANET_EVENTS.parrots
      const DUR = 3.2
      if (e < DUR) {
        const left = k % 2 === 0
        const ox = left ? 18 + hash(k, 1, 701) * 20 : W - 18 - hash(k, 1, 701) * 20
        const oy = 40 + hash(k, 2, 701) * 90 + e * 14
        if (e < 0.5) {
          // The leaves bursting where they fly up.
          for (let j = 0; j < 8; j++) {
            const a = (j / 8) * Math.PI * 2
            px(ox + Math.cos(a) * e * 18, oy + Math.sin(a) * e * 12, j % 2 ? "#4e8a3a" : "#82963e")
          }
        }
        const cols = ["#e83a2a", "#2a9ae8", "#f0c030", "#3ac860", "#e83a2a", "#2a9ae8", "#f0c030", "#e83a2a"]
        for (let b = 0; b < 8; b++) {
          const dir = (left ? 1 : -1) * (0.6 + hash(k, b, 702) * 0.6)
          const x = ox + dir * e * 40 + Math.sin(e * 3 + b) * 4
          const y = oy - e * (18 + hash(k, b, 703) * 22)
          const up = Math.floor(time * 10 + b * 1.7) % 2 === 0
          const c = cols[b] ?? "#e83a2a"
          px(x - 1, y, c, 3, 1)
          px(x - 2, y + (up ? -1 : 1), c)
          px(x + 2, y + (up ? -1 : 1), c)
          px(x + (dir > 0 ? 2 : -2), y, "#f0e0a0")
          px(x - (dir > 0 ? 2 : -2), y + 1, c)
        }
      }
    }
    // Monkeys swinging through the trees at the sides.
    for (let m = 0; m < 2; m++) {
      const cyc = 7 + m * 2.3
      const e = (time + m * 3.1) % cyc
      if (e > 3) continue
      const side = m % 2 === 0 ? -1 : 1
      const sy = 20 + ((Math.floor((time + m * 3.1) / cyc) * 53 + m * 70) % 150)
      const y0 = onGround(sy, off)
      const swing = Math.sin(e * 3.2)
      const x = W / 2 + side * (54 + swing * 8)
      const y = y0 + e * 10 + Math.abs(swing) * -3
      // Its arm reaching up to a branch, its body, its curling tail.
      px(x, y - 3, "#3a2414", 1, 3)
      px(x - 1, y, "#5a3820", 3, 3)
      px(x, y - 1, "#c8a070")
      px(x + side, y + 3, "#3a2414")
      px(x + side * 2, y + 4, "#3a2414")
      if (Math.abs(swing) > 0.9) glowAt(ctx, x, y - 4, 4, "130, 170, 70", 0.4)
    }
    // A rain shower passing over, rippling the river.
    {
      const k = Math.floor(time / PLANET_EVENTS.rain)
      const e = time - k * PLANET_EVENTS.rain
      if (e < PLANET_EVENTS.rainFor) {
        const fade = Math.min(1, e, PLANET_EVENTS.rainFor - e)
        ctx.fillStyle = `rgba(30, 50, 70, ${0.18 * fade})`
        ctx.fillRect(0, 0, W, H)
        ctx.globalAlpha = 0.6 * fade
        for (let i = 0; i < 40; i++) {
          const x = (i * 37 + time * 20) % W
          const y = ((time * 220 + i * 53) % (H + 10)) - 5
          px(x, y, "#a8c8e0", 1, 3)
        }
        ctx.globalAlpha = 1
        for (let i = 0; i < 8; i++) {
          const sy = (i * 24 + Math.floor(time * 3 + i) * 7) % STRIP
          const y = onGround(sy, off)
          const x = riverX(sy) + ((i * 5) % 11) - 5
          const r = ((time * 3 + i * 0.37) % 1)
          ctx.globalAlpha = (1 - r) * fade
          ctx.strokeStyle = "#8ac0e0"
          ctx.beginPath()
          ctx.ellipse(x, y, 1 + r * 3, 0.5 + r * 1.5, 0, 0, Math.PI * 2)
          ctx.stroke()
        }
        ctx.globalAlpha = 1
      }
    }
  } else if (n === 17) {
    // Sunbeams slanting through the trees, butterflies in them.
    ctx.save()
    ctx.globalCompositeOperation = "lighter"
    for (let i = 0; i < 3; i++) {
      const x = ((i * 63 + time * 3) % (W + 60)) - 30
      const k = 0.06 + 0.03 * Math.sin(time * 0.6 + i * 2)
      const g = ctx.createLinearGradient(x, 0, x + 40, H)
      g.addColorStop(0, `rgba(255, 236, 170, ${k})`)
      g.addColorStop(1, "rgba(255, 236, 170, 0)")
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.moveTo(x, 0)
      ctx.lineTo(x + 12, 0)
      ctx.lineTo(x + 52, H)
      ctx.lineTo(x + 34, H)
      ctx.closePath()
      ctx.fill()
    }
    ctx.restore()
    for (let i = 0; i < 5; i++) {
      const bx = ((i * 63 + time * 3) % (W + 60)) - 24 + 20 + Math.sin(time * 1.3 + i) * 6
      const by = 30 + ((i * 37) % 120) + Math.cos(time * 1.7 + i) * 5
      const open = Math.floor(time * 8 + i) % 2 === 0
      const c = i % 2 ? "#a0e8ff" : "#ffe070"
      px(bx, by, c)
      if (open) {
        px(bx - 1, by - 1, c)
        px(bx + 1, by - 1, c)
      }
    }
    // Stone crumbling off a ruin.
    {
      const torches = lights.filter((l) => l.kind === "torch")
      const k = Math.floor(time / PLANET_EVENTS.crumble)
      const e = time - k * PLANET_EVENTS.crumble
      const tt = torches[k % Math.max(1, torches.length)]
      if (tt && e < 1.8) {
        const x = tt.x + 9
        const y = onGround(tt.y - 8, off)
        if (y > 10 && y < H - 10) {
          for (let j = 0; j < 7; j++) {
            const vx = (hash(k, j, 704) - 0.5) * 24
            const vy = -10 - hash(k, j, 705) * 14
            const py = y + vy * e + 40 * e * e
            if (py > y + 10) continue
            px(x + vx * e, py, j % 2 ? "#7a786c" : "#5a5850", j % 3 === 0 ? 2 : 1, j % 3 === 0 ? 2 : 1)
          }
          glowAt(ctx, x, y + 4 - e * 6, 5 + e * 8, "150, 140, 120", 0.45 * (1 - e / 1.8))
        }
      }
    }
    // A great snake winding through the vines at one side.
    {
      const k = Math.floor(time / PLANET_EVENTS.snake)
      const e = time - k * PLANET_EVENTS.snake
      const DUR = 8
      if (e < DUR) {
        const side = k % 2 === 0 ? -1 : 1
        const baseX = W / 2 + side * (60 + hash(k, 1, 706) * 10)
        const headY = -10 + (e / DUR) * (H + 40)
        const fade = Math.min(1, e, DUR - e)
        for (let j = 0; j < 30; j++) {
          const y = headY - j * 1.4
          const x = baseX + Math.sin(y * 0.15 - time * 2) * 4
          ctx.globalAlpha = fade
          px(x - 1, y, j % 4 < 2 ? "#3a6a1e" : "#c8b040", j < 3 ? 3 : 2, 2)
        }
        ctx.globalAlpha = fade
        const hx = baseX + Math.sin(headY * 0.15 - time * 2) * 4
        px(hx - 1, headY + 1, "#2a5016", 3, 2)
        px(hx - 1, headY + 1, "#ff3020")
        px(hx + 1, headY + 1, "#ff3020")
        if (Math.floor(time * 4) % 2 === 0) px(hx, headY + 3, "#e83a5a", 1, 2)
        ctx.globalAlpha = 1
      }
    }
  } else if (n === 20) {
    // Larvae streaming along the walls.
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? -1 : 1
      for (let j = 0; j < 9; j++) {
        const sy = (((j * 5 + s * 90 + time * (18 + s * 4)) % STRIP) + STRIP) % STRIP
        const y = onGround(sy, off)
        const x = W / 2 + side * (44 + Math.sin(sy * 0.06) * 6) + Math.sin(time * 6 + j) * 1
        px(x, y, "#e8e0a0", 1, 2)
        if (j % 3 === 0) px(x, y - 1, "#7a7040")
      }
    }
    // Eggs twitching and wobbling.
    const eggsList = lights.filter((l) => l.kind === "egg")
    for (let i = 0; i < eggsList.length; i++) {
      const l = eggsList[i]
      if (!l) continue
      const y = onGround(l.y, off)
      if (y < -10 || y > H + 10) continue
      const k = Math.floor((time + i * 0.7) / PLANET_EVENTS.eggs)
      const e = time + i * 0.7 - k * PLANET_EVENTS.eggs
      if (e > 0.8 || hash(k, i, 708) > 0.45) continue
      const wob = Math.sin(e * 30) * (1 - e / 0.8) * 2.2
      glowAt(ctx, l.x, y, 9, "255, 140, 190", 0.7 * (1 - e / 0.8))
      px(l.x + wob - 1, y - 2, "#f0d8c0", 2, 1)
      px(l.x + wob, y, "#ff8ab0")
      px(l.x - wob, y + 2, "#c8a080")
    }
  }
}

/* Over the dark (lights that shine through it):
   18: the torches flaring and guttering in a draught; and now and then the
       carved Queens' gold eyes glowing red, as if she is watching.
   19: the crystals pulsing in waves, drips falling into the pools and
       rippling them, and now and then a pair of great eyes opening in the
       dark of the cave wall, blinking, and closing again. */
function paintAfterDark(ctx: CanvasRenderingContext2D, n: number, time: number, off: number, lights: Light[]): void {
  if (n === 18) {
    // A cloud of bats swirling down the corridor, their eyes catching the
    // light.
    {
      const k = Math.floor(time / PLANET_EVENTS.bats)
      const e = time - k * PLANET_EVENTS.bats
      const DUR = 3
      if (e < DUR) {
        const f = e / DUR
        for (let b = 0; b < 16; b++) {
          const a = time * 5 + b * 0.8
          const r = 8 + (b % 5) * 4
          const x = Math.round(W / 2 + Math.sin(a) * r * 1.6 + (hash(k, 1, 707) - 0.5) * 40)
          const y = Math.round(-20 + f * (H + 40) + Math.cos(a * 1.3) * r * 0.6 + b * 2)
          const up = Math.floor(time * 14 + b) % 2 === 0
          ctx.fillStyle = "#2a1c24"
          ctx.fillRect(x - 1, y, 3, 2)
          ctx.fillStyle = "#4a3438"
          ctx.fillRect(x - 3, y + (up ? -1 : 1), 2, 1)
          ctx.fillRect(x + 2, y + (up ? -1 : 1), 2, 1)
          ctx.fillStyle = "#ff5040"
          ctx.fillRect(x, y, 1, 1)
        }
      }
    }
    for (const l of lights) {
      if (l.kind !== "torch") continue
      const y = onGround(l.y, off)
      if (y < -10 || y > H + 10) continue
      const gust = Math.max(0, Math.sin(time * 0.9 + l.y * 0.07))
      const flare = Math.pow(gust, 6)
      glowAt(ctx, l.x, y - 2, 6 + flare * 10, "255, 170, 70", 0.15 + flare * 0.4)
    }
    const k = Math.floor(time / PLANET_EVENTS.eyes)
    const e = time - k * PLANET_EVENTS.eyes
    if (e < 2.4) {
      const fade = Math.min(1, e / 0.5, (2.4 - e) / 0.6)
      for (let i = 0; i < 4; i++) {
        const left = i % 2 === 0
        const x0 = left ? 2 : W - 24
        const y = onGround(20 + i * 48 + 5, off)
        if (y < 0 || y > H) continue
        for (const ex of [x0 + 10, x0 + 12]) {
          glowAt(ctx, ex, y, 4, "255, 40, 30", 0.6 * fade)
          ctx.globalAlpha = fade
          ctx.fillStyle = "#ff4030"
          ctx.fillRect(ex, Math.round(y), 1, 1)
          ctx.globalAlpha = 1
        }
      }
    }
  } else if (n === 19) {
    let i = 0
    for (const l of lights) {
      const y = onGround(l.y, off)
      if (y < -10 || y > H + 10) {
        i++
        continue
      }
      if (l.kind === "crystal") {
        const wave = Math.pow(0.5 + 0.5 * Math.sin(time * 2 - y * 0.05), 4)
        glowAt(ctx, l.x, y, 8 + wave * 6, "120, 230, 255", 0.1 + wave * 0.45)
      } else if (l.kind === "pool") {
        const r = (time * 0.6 + i * 0.31) % 1
        ctx.globalAlpha = (1 - r) * 0.8
        ctx.strokeStyle = "#9ef0ff"
        ctx.beginPath()
        ctx.ellipse(l.x, y, 1 + r * 5, 0.6 + r * 2.5, 0, 0, Math.PI * 2)
        ctx.stroke()
        ctx.globalAlpha = 1
        if (r < 0.15) {
          ctx.fillStyle = "#e0faff"
          ctx.fillRect(Math.round(l.x), Math.round(y - 4 + r * 26), 1, 2)
        }
      }
      i++
    }
    const k = Math.floor(time / PLANET_EVENTS.beast)
    const e = time - k * PLANET_EVENTS.beast
    if (e < PLANET_EVENTS.beastFor) {
      const left = k % 2 === 0
      const x = left ? 10 + hash(k, 1, 709) * 6 : W - 10 - hash(k, 1, 709) * 6
      const y = 50 + hash(k, 2, 709) * 80
      // Opening, a slow blink partway, then closing.
      const open = e < 0.6 ? e / 0.6 : e > PLANET_EVENTS.beastFor - 0.6 ? (PLANET_EVENTS.beastFor - e) / 0.6 : Math.abs(e - 2) < 0.12 ? 0.1 : 1
      glowAt(ctx, x, y + 3, 14, "255, 200, 60", 0.2 * open)
      for (const dy of [0, 7]) {
        const h = Math.max(0, Math.round(2 * open))
        if (h <= 0) continue
        ctx.fillStyle = "#ffd040"
        ctx.fillRect(Math.round(x - 2), Math.round(y + dy - h / 2), 5, h)
        ctx.fillStyle = "#1a0800"
        ctx.fillRect(Math.round(x), Math.round(y + dy - h / 2), 1, h)
      }
    }
  }
}

// The world's pictures, for painting ahead of time (prewarm.ts).
export function planetRecords(): Record<string, object> {
  const s = prepare()
  return { scenes: s, near: near ?? {} }
}
