import { H, W } from "./engine-parts/shared"
import { type RGB, type Tones, canvas, dither, fbm, hash, muteLane, puffCloud, put, rgb, scrollStrip } from "./atmosphere"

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

/* 16: the jungle canopy, with a river winding down the middle. */
const riverX = (y: number) => W / 2 + Math.sin((y / STRIP) * Math.PI * 2) * 14 + Math.sin((y / STRIP) * Math.PI * 6) * 4

function jungle(): Scene {
  return make((img, lights) => {
    const floor = rgb("#0a1c10")
    const water = ["#0a2030", "#0e2c40", "#163c54"].map(rgb) as RGB[]
    const bank = rgb("#3a3020")
    for (let y = 0; y < STRIP; y++) {
      const rx = riverX(y)
      for (let x = 0; x < W; x++) {
        const d = Math.abs(x - rx)
        if (d < 15) put(img, x, y, water[d < 5 ? (dither(x, y) < 0.3 ? 2 : 1) : d < 11 ? 1 : 0] as RGB)
        else if (d < 17) put(img, x, y, bank)
        else put(img, x, y, floor)
      }
    }
    // Tree tops, crowding both banks (a few reach over the water).
    const greens: Tones = ["#06140a", "#12301a", "#1e4a24", "#30682e", "#4e8a3a"]
    const olive: Tones = ["#0c1408", "#22341a", "#3a5226", "#5a7230", "#82963e"]
    for (let i = 0; i < 46; i++) {
      const side = i % 2 === 0 ? -1 : 1
      const y = (i / 46) * STRIP + hash(i, 1, 16) * 10
      const width = 20 + hash(i, 2, 16) * 22
      const x = riverX(y) + side * (20 + width * 0.35 + hash(i, 3, 16) * 40)
      puffCloud(img, x, y + width * 0.3, width, 1600 + i, i % 5 === 0 ? olive : greens, true)
      // Flowers on a few.
      if (i % 7 === 3) for (let k = 0; k < 4; k++) put(img, Math.round(x + (hash(i, k, 7) - 0.5) * width * 0.5), wrapY(y + (hash(i, k, 9) - 0.5) * 8), rgb(k % 2 ? "#e85a8a" : "#f0c040"))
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

/* 17: ruins in the jungle: a stone causeway, temple platforms and pillars
   on both sides, overgrown; webs and claw marks. */
function ruins(): Scene {
  return make((img) => {
    const floor = rgb("#0c1a0e")
    for (let y = 0; y < STRIP; y++) for (let x = 0; x < W; x++) put(img, x, y, floor)
    // Trees between the ruins (darker, further down).
    const greens: Tones = ["#06120a", "#0e2614", "#183c1e", "#265426", "#3a7030"]
    for (let i = 0; i < 18; i++) {
      const side = i % 2 === 0 ? -1 : 1
      puffCloud(img, W / 2 + side * (52 + hash(i, 1, 17) * 30), (i / 18) * STRIP + 8, 18 + hash(i, 2, 17) * 14, 1700 + i, greens, true)
    }
    // The causeway: big worn flagstones, cracked, moss in the joints.
    const stone = ["#3a3832", "#45423a", "#4e4a40"].map(rgb) as RGB[]
    for (let y = 0; y < STRIP; y++) {
      for (let x = 50; x < 110; x++) {
        const fx = Math.floor((x - 50 + (Math.floor(y / 12) % 2) * 6) / 12)
        const fy = Math.floor(y / 12)
        const joint = (x - 50 + (Math.floor(y / 12) % 2) * 6) % 12 === 0 || y % 12 === 0
        let c = joint ? rgb(dither(x, y) < 0.5 ? "#1e3418" : "#22241e") : (stone[Math.floor(hash(fx, fy, 23) * 3)] as RGB)
        if (!joint && fbm(x / 8, y / 8, 29, 20, 24) > 0.62) c = rgb(dither(x, y) < 0.5 ? "#2e4a26" : "#3a5a2c")
        put(img, x, y, c)
      }
      // The causeway's edges.
      put(img, 49, y, rgb("#1a1a16"))
      put(img, 110, y, rgb("#1a1a16"))
    }
    // Cracks.
    for (let i = 0; i < 6; i++) {
      let x = 56 + hash(i, 1, 31) * 48
      let y = hash(i, 2, 31) * STRIP
      for (let k = 0; k < 10; k++) {
        const nx = x + (hash(i, k, 33) - 0.5) * 6
        const ny = y + 2 + hash(i, k, 35) * 3
        line(img, x, y, nx, ny, rgb("#1e1c18"))
        x = nx
        y = ny
      }
    }
    // Temple platforms: stepped squares, lit from the top left, mossy.
    const steps = ["#5a544a", "#6a6456", "#7a7262", "#8a8270"].map(rgb) as RGB[]
    for (const [cx, cy, size] of [
      [22, 30, 34],
      [140, 90, 36],
      [18, 140, 30],
      [142, 178, 28],
    ] as const) {
      for (let k = 0; k < 4; k++) {
        const half = size / 2 - k * 4
        for (let y = -half; y <= half; y++) {
          for (let x = -half; x <= half; x++) {
            const edgeLit = y === -half || x === -half
            const edgeDark = y === half || x === half
            let c = edgeLit ? (steps[Math.min(3, k + 1)] as RGB) : edgeDark ? rgb("#2e2a24") : (steps[k] as RGB)
            if (!edgeLit && !edgeDark && fbm((cx + x) / 6, (cy + y) / 6, 41, 32, 32) > 0.6) c = rgb(dither(x & 255, y & 255) < 0.5 ? "#3a5a2c" : "#4a6a30")
            put(img, Math.round(cx + x), wrapY(cy + y), c)
          }
        }
      }
      // Claw marks: three scratches across a step.
      for (let k = 0; k < 3; k++) line(img, cx - 6 + k * 3, cy - 8, cx - 2 + k * 3, cy - 2, rgb("#1e1a16"))
    }
    // Pillars along the causeway: round tops, lit from the top left.
    for (let i = 0; i < 8; i++) {
      const y = (i / 8) * STRIP + 6
      for (const x of [43, 117]) egg(img, x, y, 4.5, 4.5, ["#24221e", "#5a544a", "#7a7262", "#a49a84"])
    }
    // Webs strung between some pillars.
    web(img, 43, 54, 9)
    web(img, 117, 126, 9)
    web(img, 30, 100, 7)
  }, 120)
}

/* 18: the temple's tunnels: block walls with carved panels and torches, a
   dark tiled floor between them, and doorways into darkness. */
function tunnels(): Scene {
  return make((img, lights) => {
    const block = ["#3a3028", "#42362c", "#4a3e32"].map(rgb) as RGB[]
    const mortar = rgb("#1a140e")
    const wall = (x: number) => (x < 36 ? 36 - x : x > W - 37 ? x - (W - 37) : -1)
    for (let y = 0; y < STRIP; y++) {
      for (let x = 0; x < W; x++) {
        const inWall = wall(x)
        if (inWall >= 0) {
          const bx = Math.floor((x + (Math.floor(y / 8) % 2) * 6) / 12)
          const by = Math.floor(y / 8)
          const m = (x + (Math.floor(y / 8) % 2) * 6) % 12 === 0 || y % 8 === 0
          let c = m ? mortar : (block[Math.floor(hash(bx, by, 51) * 3)] as RGB)
          // The wall's top edge catches the torchlight.
          if (inWall < 2) c = rgb(inWall === 0 ? "#6a5440" : "#54442e")
          put(img, x, y, c)
        } else {
          // The floor: dark worn tiles.
          const t = (x - 36) % 10 === 0 || y % 10 === 0
          put(img, x, y, rgb(t ? "#0e0a08" : dither(x, y) < 0.15 ? "#1e1812" : "#181410"))
        }
      }
    }
    // Shadow along the foot of each wall.
    for (let y = 0; y < STRIP; y++) {
      for (let k = 0; k < 3; k++) {
        if (dither(k, y) < 0.7 - k * 0.2) {
          put(img, 37 + k, y, rgb("#060404"))
          put(img, W - 38 - k, y, rgb("#060404"))
        }
      }
    }
    // Carved panels: the Queen and her brood, worn into the stone.
    const carve = rgb("#6e5a44")
    const deep = rgb("#1e160e")
    for (let i = 0; i < 4; i++) {
      const y = 20 + i * 48
      for (const x0 of [6, W - 30]) {
        for (let yy = 0; yy < 22; yy++) for (let xx = 0; xx < 24; xx++) put(img, x0 + xx, wrapY(y + yy), yy === 0 || xx === 0 ? deep : xx === 23 || yy === 21 ? carve : rgb("#2e2418"))
        // A bug: body, head, legs (bigger for the Queen on every other).
        const big = i % 2 === 0
        const cx = x0 + 12
        const cy = y + 11
        blob(img, cx, cy + 2, big ? 4 : 3, big ? 6 : 4, carve)
        blob(img, cx, cy - (big ? 6 : 4), 2, 2, carve)
        for (let k = -1; k <= 1; k++) {
          line(img, cx - 2, cy + k * 3, cx - 8, cy + k * 3 - 2, carve)
          line(img, cx + 2, cy + k * 3, cx + 8, cy + k * 3 - 2, carve)
        }
        if (big) {
          line(img, cx - 1, cy - 8, cx - 4, cy - 10, carve)
          line(img, cx + 1, cy - 8, cx + 4, cy - 10, carve)
        }
      }
    }
    // Doorways: gaps in the wall into darkness.
    for (const [x0, y0] of [
      [0, 2],
      [W - 36, 98],
    ] as const) {
      for (let yy = 0; yy < 14; yy++) for (let xx = 4; xx < 32; xx++) put(img, x0 + xx, wrapY(y0 + yy), rgb(yy === 0 ? "#6a5440" : "#050302"))
    }
    // Torches on the walls' inner faces.
    for (let i = 0; i < 4; i++) {
      lights.push({ x: 34, y: 44 + i * 48, kind: "torch" })
      lights.push({ x: W - 35, y: 20 + i * 48, kind: "torch" })
    }
    for (const l of lights) {
      blob(img, l.x, l.y + 2, 1.5, 2, rgb("#3a2a1a"))
    }
  }, 0)
}

/* 19: deep caves: rough rock walls closing in, glowing crystals and fungus,
   still pools, eggs and webs. */
function caves(): Scene {
  return make((img, lights) => {
    const left = (y: number) => 26 + fbm(y / 22, 1, 61, 1, Math.round(STRIP / 22)) * 26
    const right = (y: number) => W - 26 - fbm(y / 22, 5, 63, 1, Math.round(STRIP / 22)) * 26
    const rock = ["#16121c", "#221c2a", "#2e2638", "#3c3248"].map(rgb) as RGB[]
    for (let y = 0; y < STRIP; y++) {
      const l = left(y)
      const r = right(y)
      for (let x = 0; x < W; x++) {
        if (x < l || x > r) {
          // Rock: lighter at its edge (the face), rough everywhere.
          const edge = x < l ? l - x : x - r
          const n = fbm(x / 5, y / 5, 67, 32, Math.round(STRIP / 5))
          const k = edge < 2 ? 3 : n > 0.6 ? 2 : n > 0.42 ? 1 : 0
          put(img, x, y, rock[k] as RGB)
        } else {
          put(img, x, y, rgb(dither(x, y) < 0.08 ? "#14101a" : "#0a080e"))
        }
      }
    }
    // Rock mounds rising from the floor, lit from the top left.
    for (let i = 0; i < 9; i++) {
      const y = (i / 9) * STRIP + hash(i, 1, 79) * 12
      const near = i % 2 === 0 ? left(y) + 6 + hash(i, 2, 79) * 8 : right(y) - 6 - hash(i, 2, 79) * 8
      egg(img, near, y, 3 + hash(i, 3, 79) * 2, 3 + hash(i, 3, 79) * 2, ["#0a080e", "#221c2a", "#3c3248", "#5a4e6a"])
    }
    // Still pools on the floor.
    for (const [cx, cy] of [
      [64, 60],
      [96, 150],
    ] as const) {
      blob(img, cx, cy, 10, 5, rgb("#0a1a2a"))
      blob(img, cx - 2, cy - 1, 6, 2, rgb("#10283c"))
      put(img, cx - 4, wrapY(cy - 2), rgb("#4a7aa0"))
      lights.push({ x: cx, y: cy, kind: "pool" })
    }
    // Crystals growing out of the walls.
    for (let i = 0; i < 7; i++) {
      const y = (i / 7) * STRIP + 10
      const side = i % 2 === 0
      const x = side ? left(y) - 2 : right(y) + 2
      const hue = i % 3 === 0 ? ["#3ee0ff", "#9ef0ff", "#1a7a9a"] : ["#b070ff", "#e0c0ff", "#5a2a9a"]
      // A cluster of prisms fanning out of the rock: each two pixels wide,
      // its upper face bright, tapering to a point.
      for (let k = 0; k < 4; k++) {
        const len = 7 + (k % 2) * 4 + hash(i, k, 77) * 3
        const a = (side ? 0 : Math.PI) + (k - 1.5) * 0.45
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
    // Glowing fungus in patches along the walls.
    for (let i = 0; i < 6; i++) {
      const y = (i / 6) * STRIP + 34
      const side = i % 2 === 1
      const x = side ? left(y) + 1 : right(y) - 1
      for (let k = 0; k < 5; k++) blob(img, x + (hash(i, k, 71) - 0.5) * 6, y + (hash(i, k, 73) - 0.5) * 8, 1, 1, rgb(k % 2 ? "#9aff60" : "#5ac030"))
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

/* 20: the Brood Queen's hive: living walls of veined flesh, rows of eggs
   in their hollows, a floor of old wax cells, slime. A second copy has its
   veins lit, laid over in time with the hive's pulse. */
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
            const n = fbm(x / 7, y / 7, 87, 23, Math.round(STRIP / 7))
            let c = flesh[edge < 2 ? 3 : n > 0.58 ? 2 : n > 0.42 ? 1 : 0] as RGB
            if (vein(x, y)) c = rgb(lit ? "#c84070" : "#5a1c30")
            // Slime catching the light.
            if (edge >= 2 && n > 0.7 && dither(x, y) < 0.3) c = rgb("#7ab05a")
            put(img, x, y, c)
          } else {
            // Old wax cells on the floor, dim.
            const row = Math.floor(y / 7)
            const cx = (x + (row % 2) * 4) % 8
            const wall = cx === 0 || y % 7 === 0
            put(img, x, y, rgb(wall ? "#1e1010" : "#120808"))
          }
        }
      }
      // Rows of eggs in hollows along both walls.
      for (let i = 0; i < 6; i++) {
        const y = 14 + i * 32
        eggs(img, left(y) - 6, y, 4, 200 + i)
        eggs(img, right(y + 16) + 6, y + 16, 4, 300 + i)
      }
    }, 0).strip
  return { strip: paint(false), lit: paint(true), lights }
}

type Scenes = { 16: Scene; 17: Scene; 18: Scene; 19: Scene; 20: Scene }
let scenes: Scenes | null = null
function prepare(): Scenes {
  if (!scenes) scenes = { 16: jungle(), 17: ruins(), 18: tunnels(), 19: caves(), 20: hive() }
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
export function paintUnderworldStage(ctx: CanvasRenderingContext2D, stage: number, time: number, calm: boolean, alpha = 1): void {
  const s = prepare()
  const n = Math.max(16, Math.min(20, stage)) as 16 | 17 | 18 | 19 | 20
  const scene = s[n]
  const t = calm ? 0 : time
  const off = t * (SPEED[n] ?? 10)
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
  if (n === 16 && !calm) paintMist(ctx, time)
  // Darker the deeper it goes.
  const dark = [0, 0.08, 0.16, 0.22, 0.18][n - 16] ?? 0
  if (dark > 0) {
    const g = ctx.createRadialGradient(W / 2, H * 0.62, 40, W / 2, H * 0.55, 140)
    g.addColorStop(0, "rgba(0, 0, 0, 0)")
    g.addColorStop(1, `rgba(0, 0, 0, ${dark * 2.2})`)
    ctx.fillStyle = g
    ctx.fillRect(0, 0, W, H)
  }
  ctx.globalAlpha = 1
}

let shownStage = -1
let fadeFrom = -1
let fadeAt = 0
const FADE = 2.2

/* Paints world 4 for this moment: the stage's own scene, fading from the
   last stage's when the ship flows from one into the next. */
export function paintUnderworld(ctx: CanvasRenderingContext2D, stage: number, time: number, calm: boolean): void {
  if (stage !== shownStage) {
    fadeFrom = shownStage >= 16 && shownStage < stage && !calm ? shownStage : -1
    fadeAt = time
    shownStage = stage
  }
  const fade = fadeFrom >= 0 ? (time - fadeAt) / FADE : 1
  if (fade < 1) {
    paintUnderworldStage(ctx, fadeFrom, time, calm)
    paintUnderworldStage(ctx, stage, time, calm, Math.max(0, fade))
    return
  }
  fadeFrom = -1
  paintUnderworldStage(ctx, stage, time, calm)
}
