export const SW = 160
export const SH = 192

export type EnvId = "stars" | "rocks" | "planets" | "sun" | "war" | "frost" | "grave" | "magma"

export type Decor = {
  kind: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  s: number
  c: number
  t: number
  life: number
}

const BLOCKS: { title: string; env: EnvId }[] = [
  { title: "PLANETARY SYSTEM", env: "planets" },
  { title: "BLACK HOLE", env: "rocks" },
  { title: "ATMOSPHERIC ENTRY", env: "war" },
  { title: "INTO THE PLANET", env: "grave" },
  { title: "FROST SECTOR", env: "frost" },
  { title: "MAGMA RIFT", env: "magma" },
  { title: "SOLAR FURNACE", env: "sun" },
]

export function sectorFor(stage: number) {
  const n = Math.max(1, Math.floor(Number.isFinite(stage) ? stage : 1))
  const known = BLOCKS[Math.floor((n - 1) / 5)]
  if (!known) return { n, title: "UNKNOWN", env: "stars" as const }
  return { n, title: known.title, env: known.env }
}

export function skyColor(env: EnvId) {
  if (env === "sun") return "#140604"
  if (env === "planets") return "#02040c"
  if (env === "war") return "#07060e"
  if (env === "rocks") return "#04010c"
  if (env === "frost") return "#040814"
  if (env === "grave") return "#061018"
  if (env === "magma") return "#070610"
  return "#000000"
}

export function starColors(env: EnvId) {
  if (env === "rocks") return ["#f4f4f4", "#9ecbff", "#c080ff", "#fff0a0"]
  if (env === "planets") return ["#f4f4f4", "#9ecbff", "#d6e6ff", "#7aa0d0"]
  if (env === "sun") return ["#ffb060", "#ff7040", "#ffe080", "#ff4040"]
  if (env === "war") return ["#ffb060", "#ff8040", "#f4f4f4", "#ffd0a0"]
  if (env === "frost") return ["#d6f4ff", "#8ecfff", "#f4f4f4", "#6a9ec8"]
  if (env === "grave") return ["#d7e4f4", "#f4f4f4", "#9ecbff", "#cfe8ff"]
  if (env === "magma") return ["#c8b0e0", "#6a78b0", "#ffb060", "#ff5a18"]
  return ["#f4f4f4", "#f4f4f4", "#9bb0ff", "#ff9090"]
}

function roll(a: number, b: number) {
  return a + Math.random() * (b - a)
}

export function seedDecor(env: EnvId): Decor[] {
  if (env === "rocks") return seedRocks()
  if (env === "planets") return seedPlanets()
  if (env === "sun") return seedSun()
  if (env === "war") return seedWar()
  if (env === "frost") return seedFrost()
  if (env === "grave") return seedGrave()
  if (env === "magma") return seedMagma()
  return []
}

function rock(z: number, s: number): Decor {
  const lateral = Math.random() < 0.55
  return {
    kind: 0,
    x: roll(0, SW),
    y: roll(0, SH),
    z,
    vx: lateral ? roll(-18, 18) * (0.4 + z) : roll(-6, 6),
    vy: roll(8, 16) * (0.45 + z),
    s,
    c: Math.floor(Math.random() * 8),
    t: Math.random() * 6,
    life: 1,
  }
}

function seedRocks() {
  const list: Decor[] = []
  for (let i = 0; i < 8; i++) list.push(rock(0.22, 1))
  for (let i = 0; i < 4; i++) list.push(rock(0.55, 2))
  for (let i = 0; i < 2; i++) list.push(rock(1, 3))
  return list
}

function seedPlanets() {
  const big: Decor = { kind: 1, x: -16, y: 42, z: 0.1, vx: 0.22, vy: 0.7, s: 20, c: 0, t: 0, life: 1 }
  const far: Decor = { kind: 1, x: 124, y: 24, z: 0.08, vx: -0.5, vy: 0.9, s: 4, c: 1, t: 0, life: 1 }
  const far2: Decor = { kind: 1, x: 36, y: 150, z: 0.1, vx: 0.3, vy: 1.1, s: 4, c: 2, t: 1, life: 1 }
  const moon = (parent: number, r: number, speed: number): Decor => ({
    kind: 2,
    x: 0,
    y: 0,
    z: 0.2,
    vx: speed,
    vy: 0,
    s: r,
    c: parent,
    t: Math.random() * 6,
    life: 1,
  })
  return [big, far, far2, moon(0, 16, 0.7), moon(0, 24, -0.45)]
}

function seedSun() {
  const sun: Decor = { kind: 3, x: 0, y: 0, z: 0, vx: 0, vy: 0, s: 0, c: 0, t: 0, life: 1 }
  const motes: Decor[] = []
  for (let i = 0; i < 8; i++) {
    motes.push({
      kind: 4,
      x: roll(6, 62),
      y: roll(40, 150),
      z: 0.4,
      vx: roll(-3, 6),
      vy: roll(-16, -6),
      s: 1,
      c: i % 2,
      t: 0,
      life: roll(0.4, 1),
    })
  }
  return [sun, ...motes]
}

function seedWar() {
  const list: Decor[] = []
  for (let i = 0; i < 3; i++) {
    list.push({
      kind: 5,
      x: -20 - i * 14,
      y: 36 + i * 10,
      z: 0.45,
      vx: 28,
      vy: 1,
      s: 2,
      c: 0,
      t: i * 0.2,
      life: 1,
    })
  }
  for (let i = 0; i < 3; i++) {
    list.push({
      kind: 5,
      x: SW + 16 + i * 12,
      y: 78 + i * 8,
      z: 0.75,
      vx: -34,
      vy: -1,
      s: 3,
      c: 1,
      t: i * 0.15,
      life: 1,
    })
  }
  list.push({ kind: 6, x: -30, y: 118, z: 0.15, vx: 7, vy: 0.4, s: 16, c: 0, t: 0, life: 1 })
  for (let i = 0; i < 4; i++) {
    list.push({ kind: 7, x: 0, y: -20, z: 1, vx: 0, vy: 0, s: 1, c: 0, t: 0, life: 0 })
  }
  list.push({ kind: 13, x: 0, y: 0, z: 1, vx: 0, vy: 0, s: 1, c: 0, t: 0, life: 0 })
  return list
}

function seedFrost() {
  const planet: Decor = { kind: 1, x: -18, y: 36, z: 0.1, vx: 0.16, vy: 0.5, s: 20, c: 3, t: 0, life: 1 }
  const moon: Decor = { kind: 2, x: 0, y: 0, z: 0.2, vx: 0.45, vy: 0, s: 22, c: 0, t: 1, life: 1 }
  const list: Decor[] = [planet, moon]
  for (let i = 0; i < 5; i++) {
    list.push({
      kind: 8,
      x: roll(10, SW - 10),
      y: roll(0, SH),
      z: i < 2 ? 0.25 : 0.6,
      vx: roll(-4, 4),
      vy: roll(6, 14),
      s: i < 2 ? 1 : 2,
      c: i % 3,
      t: roll(0, 4),
      life: 1,
    })
  }
  for (let i = 0; i < 10; i++) {
    list.push({
      kind: 4,
      x: roll(0, SW),
      y: roll(0, SH),
      z: 0.3,
      vx: roll(-3, 3),
      vy: roll(8, 16),
      s: 1,
      c: 2,
      t: 0,
      life: roll(0.4, 1),
    })
  }
  return list
}

function seedMagma() {
  const list: Decor[] = []
  for (let i = 0; i < 5; i++) {
    const left = i % 2 === 0
    list.push({
      kind: 14,
      x: left ? roll(2, 16) : roll(SW - 20, SW - 6),
      y: roll(18, SH - 24),
      z: 0.4 + (i % 3) * 0.15,
      vx: left ? roll(2, 6) : roll(-6, -2),
      vy: roll(8, 16),
      s: i % 3 === 0 ? 3 : 2,
      c: i % 2,
      t: roll(0, 4),
      life: 1,
    })
  }
  return list
}

function seedGrave() {
  const list: Decor[] = [
    { kind: 10, x: -28, y: 28, z: 0.12, vx: 3.5, vy: 0.6, s: 0, c: 0, t: 0, life: 1 },
    { kind: 10, x: 108, y: 96, z: 0.2, vx: -4.5, vy: 0.8, s: 1, c: 1, t: 0.4, life: 1 },
    { kind: 11, x: 40, y: 150, z: 0.55, vx: 10, vy: 8, s: 0, c: 0, t: 0, life: 1 },
    { kind: 11, x: 90, y: 40, z: 0.7, vx: -12, vy: 10, s: 1, c: 1, t: 1.2, life: 1 },
    { kind: 11, x: 20, y: 80, z: 0.35, vx: 6, vy: 6, s: 2, c: 0, t: 0.6, life: 1 },
  ]
  for (let i = 0; i < 6; i++) {
    list.push({
      kind: 4,
      x: roll(8, SW - 8),
      y: roll(0, SH),
      z: 0.5,
      vx: roll(-2, 2),
      vy: roll(-8, -2),
      s: 1,
      c: i % 2,
      t: 0,
      life: roll(0.3, 0.9),
    })
  }
  return list
}

function wrap(d: Decor) {
  if (d.y > SH + 16) d.y = -12
  if (d.y < -20) d.y = SH + 8
  if (d.x > SW + 18) d.x = -14
  if (d.x < -18) d.x = SW + 10
}

export function updateDecor(list: Decor[], dt: number, push: number) {
  const speed = push > 1 ? push : 1
  for (const d of list) {
    d.t += dt
    if (d.kind === 2) {
      const parent = list[d.c]
      if (!parent) continue
      d.x = parent.x + Math.cos(d.t * d.vx) * d.s
      d.y = parent.y + Math.sin(d.t * d.vx) * d.s * 0.55
      continue
    }
    if (d.kind === 3) {
      d.t += dt
      continue
    }
    if (d.kind === 13) {
      if (d.life > 0) d.life -= dt
      continue
    }
    if (d.kind === 4) {
      d.x += d.vx * dt
      d.y += d.vy * dt * speed
      d.life -= dt * 0.35
      if (d.life <= 0 || d.y < -4 || d.y > SH + 6) {
        d.x = roll(8, SW - 8)
        d.y = d.vy > 0 ? -4 : SH - 4
        d.life = roll(0.5, 1)
      }
      continue
    }
    if (d.kind === 7) {
      if (d.life <= 0) continue
      d.x += d.vx * dt
      d.y += d.vy * dt
      d.life -= dt
      continue
    }
    d.x += d.vx * dt
    d.y += d.vy * dt * speed
    wrap(d)
    if (d.kind === 5 && d.t > 6.5) {
      d.t = 0
      const boom = list.find((item) => item.kind === 13)
      if (boom && boom.life <= 0 && Math.random() < 0.45) {
        boom.x = d.x
        boom.y = d.y
        boom.life = 0.35
      }
      const bolt = list.find((item) => item.kind === 7 && item.life <= 0)
      if (bolt) {
        bolt.x = d.x
        bolt.y = d.y
        bolt.vx = d.vx > 0 ? 80 : -80
        bolt.vy = (d.c === 0 ? 8 : -8)
        bolt.life = 0.4
        bolt.c = d.c
      }
      d.x = d.vx > 0 ? -24 : SW + 20
      d.y = d.c === 0 ? 32 + (d.s % 3) * 12 : 70 + (d.s % 3) * 10
    }
  }
}

const ROCKS = [
  ["..##+.", ".#++#.", "#+..+#", ".#++#.", "..##.."],
  [".##+.", "#+@+#", "#+.+#", ".#@#.", "..#.."],
  ["...#..", ".###+.", "##+@##", ".#++#.", "..##.."],
  [".#++#.", "#+..+#", "#++#+.", ".##.#.", "..#..."],
  ["..#...", ".##+#.", "#++@#.", ".#+##.", "...#.."],
  ["##+.", "#+@#", "+#.#", ".##."],
  [".##+##.", "#+...+#", "#++@++#", ".#+#+#.", "..###.."],
  ["...#.", ".##+#", "#+@+#", "#++#.", ".##.."],
]
const ROCK_INK: Record<string, string> = { "#": "#3a342c", "+": "#8a7a64", "@": "#1a1612" }

const PLANET = [
  "..........OOOOOOOOOO............",
  ".......OOOOOllllllOOOOO.........",
  ".....OOOOlllLLLLLLllOOOO........",
  "....OOOOlllLLLLLLLLllOOOOO......",
  "...OOOOllLLLLLLLLLLLllOOOOO.....",
  "..OOOOOllLLLLLLLLLLLSSSSOOOO....",
  ".OOOOOOllLLLLLLLSSSSSSSsOOOO....",
  "OOOOOOOllLLLLSSSSSSSssssOOOO....",
  "OOOOOOlllLLLSSSSSSssssssSOOO....",
  "OOOOOOllLLLSSSSSssssssssSOOO....",
  "OOOOOOOLLLSSSSSsssssssssSOOO....",
  ".OOOOOOLLLSSSSssssssssSSOOOO....",
  "..OOOOOOLLLSSssssssOOOOOOO......",
  "...OOOOOOOLLLLLLOOOOOOO.........",
  ".....OOOOOOOOOOOOOOO............",
  ".......OOOOOOOOOOO..............",
]
const ICE = [
  ".........WWWWWWWWW..........",
  "......WWWccccccccWWW........",
  "....WWcccIIIIIIIIccWWW......",
  "...WWccIIIIIIccccccWWWW.....",
  "..WWWccIIIIIcccccBBBBBWW....",
  ".WWWWccIIIIcccBBBBBBBbWW....",
  "WWWWcccIIIccBBBBBBBbbbWW....",
  "WWWcccIIIccBBBBBbbbbbbWW....",
  "WWWccIIIccBBBBbbbbbbbbWW....",
  ".WWWccIIccBBBbbbbbbbWWW.....",
  "..WWWWccccBBBbbbbWWWWW......",
  "....WWWWWWWWWWWWWWW.........",
  "......WWWWWWWWWWW...........",
]
const PLANET_INK: Record<string, string> = {
  O: "#1a4a86",
  L: "#2f6a34",
  l: "#7aa04a",
  S: "#102848",
  s: "#e6d070",
  W: "#d7f6ff",
  c: "#8fd0ea",
  I: "#f4f4f4",
  B: "#16324a",
  b: "#9ee7ff",
}
const FAR_PLANET = ["..OO..", ".OLLO.", "OLLSSO", ".OSSO.", "..OO.."]

const FIGHTER = ["..#....", ".####..", "##.#.##", "#.###.#", ".#...#."]
const MEDIUM = ["...##....", ".######..", "###.#.###", "#.#####.#", ".###.###."]
const BATTLE = [
  "......####......",
  "...##########...",
  ".##############.",
  "###...#..#...###",
  ".##############.",
  "...###....###...",
  ".....#....#.....",
]

function blit(ctx: CanvasRenderingContext2D, rows: string[], x: number, y: number, ink: Record<string, string>, alpha: number, flip = false) {
  ctx.globalAlpha = alpha
  const h = rows.length
  const w = rows[0]?.length ?? 0
  for (let r = 0; r < h; r++) {
    const row = rows[r] ?? ""
    for (let c = 0; c < row.length; c++) {
      const ch = row[flip ? w - 1 - c : c] ?? "."
      const color = ink[ch]
      if (!color) continue
      ctx.fillStyle = color
      ctx.fillRect((x + c) | 0, (y + r) | 0, 1, 1)
    }
  }
}

function drawRock(ctx: CanvasRenderingContext2D, d: Decor) {
  const rows = ROCKS[d.c % ROCKS.length] ?? ROCKS[0]
  const alpha = d.z < 0.4 ? 0.45 : d.z < 0.8 ? 0.7 : 0.5
  if (!rows) return
  blit(ctx, rows, d.x, d.y, ROCK_INK, alpha)
}

function drawPlanet(ctx: CanvasRenderingContext2D, d: Decor, time: number) {
  if (d.s > 8) {
    const rows = d.c === 3 ? ICE : PLANET
    const drift = Math.sin(time * 0.12 + d.c) * 2
    blit(ctx, rows, d.x + drift, d.y, PLANET_INK, 0.92)
    ctx.globalAlpha = 0.4
    ctx.fillStyle = d.c === 3 ? "#d7f6ff" : "#9fd4ff"
    for (let r = 2; r < rows.length - 2; r += 2) {
      const row = rows[r] ?? ""
      let left = 0
      while (left < row.length && row[left] === ".") left++
      if (left >= row.length) continue
      ctx.fillRect((d.x + drift + left) | 0, (d.y + r) | 0, 1, 1)
    }
  } else {
    blit(ctx, FAR_PLANET, d.x, d.y, PLANET_INK, 0.75)
  }
}

function drawMoon(ctx: CanvasRenderingContext2D, d: Decor) {
  blit(ctx, ["#++#", "+@+#", "#++#", ".#+."], d.x, d.y, ROCK_INK, 0.8)
}

function drawSun(_ctx: CanvasRenderingContext2D, _d: Decor, _time: number) {}

function drawFighter(ctx: CanvasRenderingContext2D, d: Decor) {
  const rows = d.z > 0.6 ? MEDIUM : FIGHTER
  const ink = { "#": d.c ? "#d0e4ff" : "#f0d0ff", ".": "" }
  blit(ctx, rows, d.x, d.y, ink, d.z > 0.6 ? 0.8 : 0.55, d.vx < 0)
  if (Math.floor(d.t * 8) % 4 === 0) {
    ctx.globalAlpha = 0.7
    ctx.fillStyle = "#ffb060"
    const tail = d.vx >= 0 ? -2 : rows[0]!.length
    ctx.fillRect((d.x + tail) | 0, (d.y + 2) | 0, 2, 1)
  }
}

function drawCruiser(ctx: CanvasRenderingContext2D, d: Decor, time: number) {
  const ink = { "#": d.c ? "#9eb0d8" : "#c8a090", ".": "" }
  blit(ctx, BATTLE, d.x, d.y, ink, 0.55, d.vx < 0)
  if (Math.floor(time * 6 + d.t) % 4 === 0) {
    ctx.globalAlpha = 0.8
    ctx.fillStyle = "#ff8040"
    ctx.fillRect((d.x + 4) | 0, (d.y + 3) | 0, 2, 1)
    ctx.fillRect((d.x + 10) | 0, (d.y + 3) | 0, 2, 1)
  }
}

function drawBolt(ctx: CanvasRenderingContext2D, d: Decor) {
  ctx.globalAlpha = 0.9
  ctx.fillStyle = d.c ? "#ff90c8" : "#b8f4ff"
  const x = d.x | 0
  const y = d.y | 0
  if (Math.abs(d.vx) > Math.abs(d.vy)) ctx.fillRect(x, y, 6, 1)
  else ctx.fillRect(x, y, 1, 6)
}

const CRYSTAL = ["..#..", ".#+#.", "#+@+#", ".#+#.", "..#.."]
const WRECK_A = [
  "..##....####....",
  "####..######.#..",
  "#..##########...",
  ".##...####..##..",
  "....##....##....",
]
const WRECK_B = [
  "....######......",
  "..##......##....",
  "####..##..####..",
  "..#...##...#....",
  "....##..##......",
]
const CHUNK = ["##+.", ".#+#", "#@##"]

function drawCrystal(ctx: CanvasRenderingContext2D, d: Decor) {
  blit(ctx, CRYSTAL, d.x, d.y, { "#": "#d7f6ff", "+": "#7ec8ea", "@": "#f4f4f4", ".": "" }, d.z < 0.4 ? 0.45 : 0.8)
}

function drawWreck(ctx: CanvasRenderingContext2D, d: Decor, time: number) {
  const rows = d.c ? WRECK_B : WRECK_A
  blit(ctx, rows, d.x, d.y, { "#": "#6a6460", ".": "" }, 0.55)
  if (Math.floor(time * 3 + d.t) % 5 === 0) {
    ctx.globalAlpha = 0.9
    ctx.fillStyle = "#ff4040"
    ctx.fillRect((d.x + 4) | 0, (d.y + 1) | 0, 1, 1)
    ctx.fillStyle = "#ffb000"
    ctx.fillRect((d.x + 10) | 0, (d.y + 2) | 0, 1, 1)
  }
}

function drawChunk(ctx: CanvasRenderingContext2D, d: Decor) {
  blit(ctx, CHUNK, d.x, d.y, ROCK_INK, 0.6)
}

function drawBoom(ctx: CanvasRenderingContext2D, d: Decor) {
  ctx.globalAlpha = Math.max(0, d.life * 2)
  ctx.fillStyle = "#ffb060"
  ctx.fillRect((d.x - 1) | 0, d.y | 0, 3, 1)
  ctx.fillRect(d.x | 0, (d.y - 1) | 0, 1, 3)
  ctx.fillStyle = "#f4f4f4"
  ctx.fillRect(d.x | 0, d.y | 0, 1, 1)
}

export function drawDecor(ctx: CanvasRenderingContext2D, list: Decor[], env: EnvId, time: number) {
  if (env === "stars" || !list.length) return
  for (const d of list) {
    if (d.kind === 0) drawRock(ctx, d)
    else if (d.kind === 1) drawPlanet(ctx, d, time)
    else if (d.kind === 2) drawMoon(ctx, d)
    else if (d.kind === 3) drawSun(ctx, d, time)
    else if (d.kind === 4) drawMote(ctx, d)
    else if (d.kind === 5) drawFighter(ctx, d)
    else if (d.kind === 6) drawCruiser(ctx, d, time)
    else if (d.kind === 7 && d.life > 0) drawBolt(ctx, d)
    else if (d.kind === 8) drawCrystal(ctx, d)
    else if (d.kind === 10) drawWreck(ctx, d, time)
    else if (d.kind === 11) drawChunk(ctx, d)
    else if (d.kind === 14) drawMagma(ctx, d)
    else if (d.kind === 13 && d.life > 0) drawBoom(ctx, d)
  }
  ctx.globalAlpha = 1
}

function drawMagma(ctx: CanvasRenderingContext2D, d: Decor) {
  const x = d.x | 0
  const y = d.y | 0
  const s = d.s
  ctx.globalAlpha = 0.9
  ctx.fillStyle = "#2a100c"
  ctx.fillRect(x, y, s, s - 1)
  ctx.fillStyle = d.c ? "#ffb030" : "#ff5a18"
  ctx.fillRect(x + 1, y, 1, 1)
  ctx.globalAlpha = 1
}

function drawMote(ctx: CanvasRenderingContext2D, d: Decor) {
  ctx.globalAlpha = Math.max(0, d.life)
  ctx.fillStyle = d.c === 2 ? "#d7f6ff" : d.c ? "#ffb020" : "#ff6030"
  ctx.fillRect(d.x | 0, d.y | 0, 1, 1)
}
