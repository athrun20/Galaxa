import type { EnvId } from "./sectors"
import { SKIN_DATA } from "./enemy-skin-data"
import { bake } from "./sprites"

/* Each world's own look for the regular enemies: the same three kinds (the
   small diver, the winged one in its red and blue colours, and the commander
   that takes two hits), drawn to belong where the ship is, each with two
   frames so it flaps, spins or flickers:
     Planetary System  robot drones
     Black Hole        void wisps
     Atmospheric Entry burning raiders
     Into the Planet   insects
     Frost Sector      ice crystals
     Magma Rift        lava bats
     Solar Furnace     fire spirits
   The commander also has a damaged look once it's been hit. Each skin has
   its own colours for the bursts when they're shot down. Sizes match the
   classic sprites exactly, so nothing about playing changes. */

export type Skin = {
  bee: HTMLCanvasElement[]
  red: HTMLCanvasElement[]
  blue: HTMLCanvasElement[]
  boss: HTMLCanvasElement[]
  bossHurt: HTMLCanvasElement[]
  burst: { bee: string; red: string; blue: string; boss: string }
  spark: string
}

// A colour darkened and reddened, for the commander once it's damaged.
function scorch(hex: string): string {
  const n = Number.parseInt(hex.slice(1), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  const mix = (v: number, to: number) => Math.round(v * 0.5 + to * 0.5)
  return `#${[mix(r, 120), mix(g, 30), mix(b, 24)].map((v) => v.toString(16).padStart(2, "0")).join("")}`
}

// A dark outline round a sprite, for worlds bright enough to swallow pale
// enemies (the snowfields of the Frost Sector).
function outlined(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement("canvas")
  c.width = src.width + 2
  c.height = src.height + 2
  const g = c.getContext("2d")
  if (!g) return src
  const dark = document.createElement("canvas")
  dark.width = src.width
  dark.height = src.height
  const d = dark.getContext("2d")
  if (!d) return src
  d.drawImage(src, 0, 0)
  d.globalCompositeOperation = "source-in"
  d.fillStyle = "#0a1428"
  d.fillRect(0, 0, dark.width, dark.height)
  for (const [ox, oy] of [[0, 1], [2, 1], [1, 0], [1, 2]]) g.drawImage(dark, ox ?? 0, oy ?? 0)
  g.drawImage(src, 1, 1)
  return c
}

const skins = new Map<string, Skin | null>()

export function skinFor(env: EnvId | ""): Skin | null {
  if (!env || typeof document === "undefined") return null
  if (skins.has(env)) return skins.get(env) ?? null
  const d = SKIN_DATA[env]
  if (!d) {
    skins.set(env, null)
    return null
  }
  const hurtPal: Record<string, string> = {}
  for (const [k, v] of Object.entries(d.pal)) hurtPal[k] = scorch(v)
  // A few pixels left bright on the damaged one: sparks where it was hit.
  const sparked = (rows: string[]) => rows.map((row, y) => (y === 2 ? row.replace(/^(.{3})[^.]/, "$1S") : row))
  const skin: Skin = {
    bee: d.bee.map((rows) => bake(rows, d.pal)),
    red: d.wing.map((rows) => bake(rows, { ...d.pal, R: d.red })),
    blue: d.wing.map((rows) => bake(rows, { ...d.pal, R: d.blue })),
    boss: d.boss.map((rows) => bake(rows, d.pal)),
    bossHurt: d.boss.map((rows) => bake(sparked(rows), { ...hurtPal, S: "#fff0a0" })),
    burst: d.burst,
    spark: d.spark,
  }
  if (env === "frost") {
    for (const key of ["bee", "red", "blue", "boss", "bossHurt"] as const) skin[key] = skin[key].map(outlined)
  }
  skins.set(env, skin)
  return skin
}
