import type { EnvId } from "@/game/sectors"

const W = 160
const H = 192

function sheet() {
  const plate = document.createElement("canvas")
  plate.width = W
  plate.height = H
  const ctx = plate.getContext("2d")
  if (!ctx) return { plate, ctx: null }
  ctx.imageSmoothingEnabled = false
  return { plate, ctx }
}

function blob(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, color: string) {
  ctx.fillStyle = color
  for (let y = -ry; y <= ry; y++) {
    const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry))))
    ctx.fillRect(cx - span, cy + y, span * 2 + 1, 1)
  }
}

function blit(ctx: CanvasRenderingContext2D, rows: string[], x: number, y: number, ink: string) {
  ctx.fillStyle = ink
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r] ?? ""
    for (let c = 0; c < row.length; c++) if (row[c] === "#") ctx.fillRect(x + c, y + r, 1, 1)
  }
}

function stars(ctx: CanvasRenderingContext2D, n: number, color: string, skipLane: boolean) {
  ctx.fillStyle = color
  for (let i = 0; i < n; i++) {
    const x = (i * 47 + 13) % W
    const y = (i * 29 + 7) % H
    if (skipLane && x > 54 && x < 112 && y > 28 && y < 168) continue
    ctx.fillRect(x, y, 1, 1)
  }
}

export function bakeHole() {
  const { plate, ctx } = sheet()
  if (!ctx) return plate
  paintHoleLife(ctx, 0.35, 1)
  return plate
}

export function bakeEntry() {
  const { plate, ctx } = sheet()
  if (!ctx) return plate
  paintDescent(ctx, 0, 0, false)
  return plate
}

const LEFT = [0, 10, 24, 36, 44, 50, 46, 54, 48, 40, 46, 52, 44, 36, 50, 42, 30, 38, 24, 16, 10, 0, 0, 0]
const RIGHT = [0, 0, 14, 26, 38, 46, 42, 50, 54, 40, 32, 44, 48, 36, 30, 46, 52, 34, 22, 16, 8, 0, 0, 0]

export function bakeSurface() {
  const { plate, ctx } = sheet()
  if (!ctx) return plate
  ctx.fillStyle = "#071428"
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = "#0c3050"
  for (let i = 0; i < 8; i++) ctx.fillRect(68 + ((i * 7) % 24), 16 + i * 22, 6, 1)
  for (let i = 0; i < 24; i++) {
    const y = i * 8
    const lw = LEFT[i] ?? 0
    const rw = RIGHT[i] ?? 0
    if (lw > 0) {
      ctx.fillStyle = i % 5 === 0 ? "#1a4030" : "#245c38"
      ctx.fillRect(0, y, lw, 8)
      ctx.fillStyle = i % 3 === 0 ? "#3a7a48" : "#2f6840"
      ctx.fillRect(4, y + 1, Math.max(0, lw - 12), 5)
      ctx.fillStyle = "#1a6878"
      ctx.fillRect(lw, y, 4, 8)
      if (lw > 32) {
        ctx.fillStyle = "#8a7848"
        ctx.fillRect(lw - 14, y + 2, 6, 2)
        if (i % 3 === 0) {
          ctx.fillStyle = "#d8c898"
          ctx.fillRect(lw - 12, y, 3, 2)
        }
      }
    }
    if (rw > 0) {
      ctx.fillStyle = i % 4 === 0 ? "#3a2848" : "#4a3050"
      ctx.fillRect(W - rw, y, rw, 8)
      ctx.fillStyle = i % 2 === 0 ? "#6a4060" : "#5a3858"
      ctx.fillRect(W - rw + 6, y + 1, Math.max(0, rw - 14), 5)
      ctx.fillStyle = "#1a6878"
      ctx.fillRect(W - rw - 4, y, 4, 8)
      if (rw > 30) {
        ctx.fillStyle = "#a08060"
        ctx.fillRect(W - rw + 8, y + 3, 7, 2)
        if (i % 3 === 1) {
          ctx.fillStyle = "#f0d8a8"
          ctx.fillRect(W - rw + 10, y + 1, 3, 2)
        }
      }
    }
  }
  blit(ctx, ["..#..#..", ".##.###.", "########", "#.#.#.#.", "########"], 8, 78, "#163028")
  ctx.fillStyle = "#ffb060"
  ctx.fillRect(10, 80, 1, 1)
  ctx.fillRect(12, 82, 1, 1)
  ctx.fillRect(14, 80, 1, 1)
  ctx.fillStyle = "#7ee0ff"
  ctx.fillRect(11, 81, 1, 1)
  ctx.fillRect(13, 81, 1, 1)
  blit(ctx, [".#", "##", "##", "##", "#."], 142, 96, "#c8b8d0")
  ctx.fillStyle = "#7ee0ff"
  ctx.fillRect(143, 95, 1, 1)
  blit(ctx, ["..##..", ".#..#.", "#....#", ".#..#.", "..##.."], 128, 140, "#d0c0e0")
  ctx.fillStyle = "#0c4060"
  blob(ctx, 78, 168, 7, 4, "#145060")
  blob(ctx, 86, 166, 4, 2, "#1a6870")
  return plate
}

export function bakeWorldPlate(env: EnvId) {
  if (env === "rocks") return bakeHole()
  if (env === "war") return bakeEntry()
  if (env === "grave") return bakeSurface()
  return null
}

function cloudBank(ctx: CanvasRenderingContext2D, y: number, x0: number, x1: number, color: string) {
  if (y < 24 || y > 168) return
  const puff = [0, 1, 3, 2, 0, 2, 4, 1, 0, 3, 1, 2, 0, 1]
  ctx.fillStyle = color
  for (let x = x0; x < x1; x++) {
    const topP = puff[Math.abs(x) % puff.length] ?? 0
    const botP = puff[Math.abs(x + 5) % puff.length] ?? 0
    if (topP === 0 && botP === 0) continue
    const top = y - topP
    const bot = Math.min(170, y + 2 + botP)
    if (bot - top < 2) continue
    ctx.fillRect(x, top, 1, bot - top)
  }
}

function paintDescent(ctx: CanvasRenderingContext2D, tier: number, time: number, moving: boolean) {
  const skies = ["#06060e", "#08101c", "#120c14", "#1a1012", "#102038"]
  ctx.fillStyle = skies[tier] ?? "#06060e"
  ctx.fillRect(0, 0, W, H)
  if (tier < 2) {
    ctx.fillStyle = "#f4f4f4"
    for (let i = 0; i < 18 - tier * 6; i++) {
      const x = (i * 37 + 11) % W
      const y = (i * 19 + 5) % 90
      if (x > 58 && x < 108) continue
      ctx.fillRect(x, y, 1, 1)
    }
  }
  if (tier >= 1) {
    const hot = tier >= 3 ? "#ff4018" : "#ff6020"
    ctx.fillStyle = hot
    const reach = 4 + tier * 2
    for (let y = 0; y < H; y += 2) {
      if (moving && Math.sin(time * 5 + y * 0.25) < -0.35) continue
      const n = 2 + ((y + tier) % 3)
      ctx.fillRect(0, y, n, 1)
      ctx.fillRect(W - n, y, n, 1)
      if (tier >= 2 && y % 6 === 0) {
        ctx.fillStyle = "#ffd080"
        ctx.fillRect(reach, y, 1, 2)
        ctx.fillRect(W - reach - 1, y, 1, 2)
        ctx.fillStyle = hot
      }
    }
  }
  const base = [152, 140, 130, 122, 128][tier] ?? 152
  const bow = [26, 22, 20, 18, 16][tier] ?? 26
  const body = ["#140804", "#1c0c08", "#2a100c", "#3a140c", "#0c2848"][tier] ?? "#140804"
  const glow = tier >= 3 ? "#ff4010" : tier >= 2 ? "#ff6020" : "#ffb060"
  for (let x = 0; x < W; x++) {
    const curve = (x - 80) / 80
    const limb = base - Math.round((1 - curve * curve) * bow)
    const edge = x < 40 || x > 120
    if (edge || tier < 2) {
      ctx.fillStyle = tier >= 2 ? "#ff8040" : "#1a3a78"
      ctx.fillRect(x, limb - (edge ? 6 : 3), 1, edge ? 5 : 2)
    }
    ctx.fillStyle = edge ? glow : "#5a3014"
    ctx.fillRect(x, limb, 1, 2)
    if (tier < 4) {
      ctx.fillStyle = body
      ctx.fillRect(x, limb + 2, 1, H)
    } else {
      const land = x < 48 || x > 112
      ctx.fillStyle = land ? "#1a6878" : "#071830"
      ctx.fillRect(x, limb + 2, 1, 3)
      for (let yy = limb + 5; yy < H; yy += 3) {
        const n = (x + yy) % 7
        ctx.fillStyle = !land ? (n === 0 ? "#071830" : "#0c3058") : n < 2 ? "#347848" : "#1a4e32"
        ctx.fillRect(x, yy, 1, 3)
      }
      if (land && x % 9 === 2) {
        ctx.fillStyle = "#d8c898"
        ctx.fillRect(x, limb + 8, 2, 2)
      }
    }
  }
  const banks = tier === 4 ? 1 : 1 + tier
  const cloudColor = tier === 2 || tier === 3 ? "#ffd0a0" : "#d7e6f4"
  for (let i = 0; i < banks; i++) {
    const speed = moving ? 8 + tier * 5 : 0
    const y = Math.round(((time * speed + i * 46) % (H + 20)) - 6)
    cloudBank(ctx, y, 0, 42, cloudColor)
    cloudBank(ctx, y + 8, 118, W, cloudColor)
  }
  if (tier >= 1 && tier < 4) {
    const speed = moving ? 5 + tier * 2 : 0
    const y = Math.round((time * speed + 18) % (H + 16))
    cloudBank(ctx, y, 0, 50, tier >= 2 ? "#f0d8c0" : "#e4eef8")
    cloudBank(ctx, y, 110, W, tier >= 2 ? "#f0d8c0" : "#e4eef8")
  }
  if (!moving) return
  const streaks = 5 + tier * 4
  for (let i = 0; i < streaks; i++) {
    const side = i % 4 !== 0
    const x = side ? (i % 2 === 0 ? 4 + ((i * 5) % 24) : 132 + ((i * 4) % 22)) : 64 + (i % 4) * 8
    const len = side ? 8 + tier * 3 : 4
    const y = Math.round((time * (48 + tier * 22) + i * 29) % H)
    ctx.fillStyle = tier >= 2 ? "#ff7020" : "#ffe0b0"
    ctx.fillRect(x, y, 1, len)
  }
  if (tier >= 2 && tier < 4) {
    for (let i = 0; i < 4; i++) {
      const x = i < 2 ? 8 + i * 10 : 138 + (i - 2) * 8
      const y = Math.round((time * (64 + tier * 8) + i * 44) % H)
      ctx.fillStyle = "#ffb060"
      ctx.fillRect(x, y, 2, 2)
      ctx.fillStyle = "#ff4010"
      ctx.fillRect(x, y - 3, 1, 3)
    }
  }
}

export const HOLE_X = 80
export const HOLE_Y = 102

function holeSky(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#07041a"
  ctx.fillRect(0, 0, W, H)
  ctx.fillStyle = "#140c28"
  for (let i = 0; i < 28; i++) {
    const x = (i * 19) % 36
    const y = 18 + ((i * 11) % 50)
    ctx.fillRect(x, y, 1, 1)
    ctx.fillRect(W - 8 - x, 120 + (i % 7) * 3, 1, 1)
  }
  ctx.fillStyle = "#1a1848"
  for (let i = 0; i < 16; i++) ctx.fillRect(4 + (i * 3) % 28, 150 + (i % 4), 1, 1)
  stars(ctx, 42, "#f4f4f4", false)
  stars(ctx, 16, "#9ecbff", false)
  stars(ctx, 12, "#c080ff", false)
}

function ringBase(u: number, ang: number, spin: number, x: number, y: number) {
  const dither = ((x + y) & 1) === 0
  const p = u + Math.sin(ang * 2 - spin) * 0.025
  if (p < 0.16) return "#fff6d0"
  if (p < 0.24) return dither ? "#fff6d0" : "#ffb040"
  if (p < 0.38) return "#ffb040"
  if (p < 0.46) return dither ? "#ffb040" : "#ff4018"
  if (p < 0.6) return "#ff4018"
  if (p < 0.68) return dither ? "#ff4018" : "#9a1828"
  if (p < 0.82) return "#9a1828"
  if (p < 0.92) return dither ? "#5a2080" : "#1a2060"
  return Math.cos(ang) < -0.25 && dither ? "#1a2060" : "#12183a"
}

function ringInk(u: number, ang: number, spin: number, x: number, y: number, dist: number) {
  return ringBase(dist <= 18 ? Math.min(u, 0.1) : u, ang, spin, x, y)
}

function holeRing(ctx: CanvasRenderingContext2D, time: number, rush: number, far: boolean) {
  const spin = time * (0.36 + Math.max(0, rush - 1) * 0.2)
  const breath = 1 + 0.01 * Math.sin(spin * 0.5)
  const rx = 56 * breath
  const ry = 38 * breath
  const y0 = Math.max(18, HOLE_Y - 42)
  const y1 = Math.min(H - 18, HOLE_Y + 44)
  for (let y = y0; y <= y1; y++) {
    for (let x = HOLE_X - 64; x <= HOLE_X + 64; x++) {
      if (x < 2 || x > W - 3) continue
      const dx = x - HOLE_X
      const dy = y - HOLE_Y
      const dist2 = dx * dx + dy * dy
      if (dist2 <= 225) continue
      const dist = Math.sqrt(dist2)
      const ang = Math.atan2(dy, dx)
      if (far ? Math.sin(ang) >= 0 : Math.sin(ang) < 0) continue
      if ((dx * dx) / (rx * rx) + (dy * dy) / (ry * ry) > 1) continue
      const outer = Math.hypot(Math.cos(ang) * rx, Math.sin(ang) * ry)
      const u = Math.max(0, Math.min(1, (dist - 15) / Math.max(8, outer - 15)))
      ctx.fillStyle = ringInk(u, ang, spin, x, y, dist)
      ctx.fillRect(x, y, 1, 1)
    }
  }
}

function holeDisk(ctx: CanvasRenderingContext2D, time: number, rush: number) {
  holeRing(ctx, time, rush, true)
  holeBody(ctx)
  holeRing(ctx, time, rush, false)
}

function holeLensing(ctx: CanvasRenderingContext2D, time: number) {
  for (let i = 0; i < 7; i++) {
    const side = i < 4 ? -1 : 1
    const ang = (side < 0 ? Math.PI + 0.35 : -0.55) + (i % 4) * 0.22 + Math.sin(time * 0.4 + i) * 0.08
    const rad = 58 + (i % 3) * 5
    const bend = Math.sin(ang * 2 + time * 0.5) * 4
    for (let k = 0; k < 4; k++) {
      const a = ang + side * k * 0.07
      const x = Math.round(HOLE_X + Math.cos(a) * (rad + bend))
      const y = Math.round(HOLE_Y + Math.sin(a) * (rad * 0.34) - 6)
      if (y < 20 || y > H - 18 || x < 3 || x > W - 4) continue
      if (y < 84 && x > 34 && x < 126) continue
      ctx.fillStyle = k === 0 ? "#fff6d0" : i % 2 === 0 ? "#f4f4f4" : "#9ecbff"
      ctx.fillRect(x, y, 1, 1)
    }
  }
}
function holeBody(ctx: CanvasRenderingContext2D) {
  ctx.fillStyle = "#000000"
  for (let y = -15; y <= 15; y++) {
    const span = Math.round(15 * Math.sqrt(Math.max(0, 1 - (y * y) / 225)))
    ctx.fillRect(HOLE_X - span, HOLE_Y + y, span * 2 + 1, 1)
  }
}

export function coverHoleMouth(ctx: CanvasRenderingContext2D) {
  holeBody(ctx)
}

export function paintHorizonCap(ctx: CanvasRenderingContext2D) {
  holeBody(ctx)
  for (let x = -10; x <= 10; x++) {
    const lip = Math.round(Math.sqrt(Math.max(0, 17 * 17 - x * x)))
    if (lip < 8) continue
    ctx.fillStyle = "#fff6d0"
    ctx.fillRect(HOLE_X + x, HOLE_Y + lip, 1, 1)
    ctx.fillStyle = "#ffb040"
    ctx.fillRect(HOLE_X + x, HOLE_Y + lip + 1, 1, 1)
  }
}

const FALLING = [
  ["..#.", ".##+", "#++#", ".#+."],
  [".#+", "#@#", ".#."],
  ["##+", "+#.", ".#."],
  [".#.", "#+#", "+#."],
  ["#+", ".#"],
]

function stampFall(ctx: CanvasRenderingContext2D, rows: string[], x: number, y: number, rot: number, scale: number) {
  const c = Math.cos(rot)
  const s = Math.sin(rot)
  const h = rows.length
  const w = rows[0]?.length ?? 0
  const ink: Record<string, string> = { "#": "#6a5030", "+": "#e8d0a0", "@": "#fff6d0" }
  for (let row = 0; row < h; row++) {
    const line = rows[row] ?? ""
    for (let col = 0; col < w; col++) {
      const color = ink[line[col] ?? ""]
      if (!color) continue
      const ox = (col - w / 2) * scale
      const oy = (row - h / 2) * scale
      const px = Math.round(x + ox * c - oy * s)
      const py = Math.round(y + ox * s + oy * c)
      if (px < 2 || py < 18 || px > W - 3 || py > H - 16) continue
      const size = scale >= 1.15 ? 2 : 1
      ctx.fillStyle = "#10080c"
      ctx.fillRect(px + 1, py + 1, size, size)
      ctx.fillStyle = color
      ctx.fillRect(px, py, size, size)
    }
  }
}

function holeInfall(ctx: CanvasRenderingContext2D, time: number, rush: number) {
  const pace = Math.max(1, rush)
  for (let i = 0; i < 6; i++) {
    const period = (5.4 + (i % 3) * 0.4) / pace
    const u = ((time * 0.65 + i * 0.83) % period) / period
    const side = i % 2 === 0 ? -1 : 1
    const ang = (side < 0 ? Math.PI : 0) - side * u * 1.15
    const rad = (1 - u) * (68 - (i % 3) * 4) + 5
    const x = HOLE_X + Math.cos(ang) * rad
    const y = HOLE_Y + Math.sin(ang) * rad * 0.55 + side * 6
    if ((x - HOLE_X) ** 2 + (y - HOLE_Y) ** 2 < 16 * 16) continue
    if (y < 76 && x > 36 && x < 124) continue
    if (y > 156 && x > 58 && x < 102) continue
    for (let k = 5; k >= 1; k--) {
      const back = ang + side * k * 0.12
      const br = rad + k * 4
      const tx = Math.round(HOLE_X + Math.cos(back) * br)
      const ty = Math.round(HOLE_Y + Math.sin(back) * br * 0.55 + side * 6)
      if ((tx - HOLE_X) ** 2 + (ty - HOLE_Y) ** 2 < 16 * 16) continue
      ctx.fillStyle = k < 2 ? "#fff6d0" : "#ffb040"
      ctx.fillRect(tx, ty, 1, 1)
    }
    const rows = FALLING[i % FALLING.length] ?? FALLING[0]
    if (!rows) continue
    stampFall(ctx, rows, x, y, ang + u, u < 0.45 ? 1.45 : 1)
  }
}

export function paintHoleLife(ctx: CanvasRenderingContext2D, time: number, rush = 1) {
  const pace = Math.max(1, rush)
  holeSky(ctx)
  holeDisk(ctx, time, pace)
  holeLensing(ctx, time)
  holeInfall(ctx, time, pace)
}

export function paintEntryLife(ctx: CanvasRenderingContext2D, stage: number, time: number) {
  const tier = Math.max(0, Math.min(4, stage - 11))
  const streaks = 3 + tier * 2
  for (let i = 0; i < streaks; i++) {
    const x = i % 2 === 0 ? 6 + ((i * 5) % 22) : 132 + ((i * 4) % 22)
    const len = 6 + tier * 2
    const y = Math.round((time * (36 + tier * 16) + i * 41) % H)
    ctx.fillStyle = tier >= 2 ? "#ff7020" : "#ffe0b0"
    ctx.fillRect(x, y, 1, len)
  }
  if (tier >= 2) {
    ctx.fillStyle = "#ff6020"
    for (let y = 20; y < 170; y += 7) {
      if (Math.sin(time * 5 + y * 0.3) < 0.2) continue
      ctx.fillRect(0, y, 2, 1)
      ctx.fillRect(158, y + 2, 2, 1)
    }
  }
}

export function paintSurfaceLife(ctx: CanvasRenderingContext2D, time: number, boss: boolean) {
  for (let i = 0; i < 4; i++) {
    const x = i % 2 === 0 ? 8 + ((i * 4) % 18) : 138
    const y = Math.round((time * 14 + i * 40) % H)
    ctx.fillStyle = "#e8f4ff"
    ctx.fillRect(x, y, 1, 1)
  }
  if (boss && Math.floor(time * 2) % 5 === 0) {
    ctx.fillStyle = "#fff0a0"
    ctx.fillRect(8, 48, 1, 8)
    ctx.fillRect(150, 72, 1, 6)
  }
}

let magmaFrames: HTMLCanvasElement[] | null = null
let magmaVents: number[][] = []

function lavaPixel(r: number, g: number, b: number) {
  return r >= 150 && r > g + 30 && r > b + 50 && g < 190 && b < 90
}

function bakeMagma(px: Uint8ClampedArray) {
  const frames: HTMLCanvasElement[] = []
  const sheets: ImageData[] = []
  const pens: CanvasRenderingContext2D[] = []
  for (let step = 0; step < 6; step++) {
    const plate = document.createElement("canvas")
    plate.width = W
    plate.height = H
    const pen = plate.getContext("2d")
    if (!pen) return null
    frames.push(plate)
    pens.push(pen)
    sheets.push(pen.createImageData(W, H))
  }
  for (let y = 98; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4
      const r = px[i] ?? 0
      const g = px[i + 1] ?? 0
      const b = px[i + 2] ?? 0
      if (!lavaPixel(r, g, b)) {
        if (r < 48 && g < 36 && (x * 3 + y) % 23 === 0) {
          const n = (y * W + Math.min(W - 1, x + 1)) * 4
          if (lavaPixel(px[n] ?? 0, px[n + 1] ?? 0, px[n + 2] ?? 0)) {
            for (let step = 0; step < 6; step++) {
              const out = sheets[step]!.data
              out[i] = 110
              out[i + 1] = 26
              out[i + 2] = 12
              out[i + 3] = 255
            }
          }
        }
        continue
      }
      const left = x > 0 && lavaPixel(px[i - 4] ?? 0, px[i - 3] ?? 0, px[i - 2] ?? 0)
      const right = x < W - 1 && lavaPixel(px[i + 4] ?? 0, px[i + 5] ?? 0, px[i + 6] ?? 0)
      const wide = left && right
      for (let step = 0; step < 6; step++) {
        const shift = wide ? Math.floor(step / 2) : step
        const wave = (y - shift + (x >> 2) + 6) % 6
        const out = sheets[step]!.data
        if (wave === 0 && (wide || (x + y) % 3 === 0)) {
          out[i] = Math.min(255, r + (wide ? 24 : 48))
          out[i + 1] = Math.min(210, g + (wide ? 16 : 32))
          out[i + 2] = Math.min(80, b + 12)
          out[i + 3] = 255
        }
      }
    }
  }
  const vents: number[][] = []
  const want = [
    [16, 149],
    [88, 162],
    [136, 133],
  ]
  for (const spot of want) {
    const x = spot[0] ?? 0
    const y = spot[1] ?? 0
    const i = (y * W + x) * 4
    const below = ((y + 2) * W + x) * 4
    const on = lavaPixel(px[i] ?? 0, px[i + 1] ?? 0, px[i + 2] ?? 0)
    const deep = lavaPixel(px[below] ?? 0, px[below + 1] ?? 0, px[below + 2] ?? 0)
    if (on && deep) vents.push([x, y])
  }
  magmaVents = vents
  for (let step = 0; step < 6; step++) pens[step]!.putImageData(sheets[step]!, 0, 0)
  return frames
}

function drawPyramids(ctx: CanvasRenderingContext2D, time: number) {
  const body = [
    "....#....",
    "...###...",
    "..#####..",
    ".#######.",
    "#########",
    "#########",
  ]
  const step = [
    ".........",
    "...###...",
    ".........",
    ".#######.",
    ".........",
    ".........",
  ]
  const spots = [
    [16, 118],
    [46, 120],
    [74, 116],
    [132, 118],
  ]
  for (let i = 0; i < spots.length; i++) {
    const spot = spots[i]
    if (!spot) continue
    const x = spot[0] ?? 0
    const y = spot[1] ?? 0
    blit(ctx, body, x, y, "#1c1618")
    blit(ctx, step, x, y, "#3a302c")
    ctx.fillStyle = "#100c0e"
    ctx.fillRect(x + 8, y + 1, 1, 5)
    const warm = Math.floor(time + i) % 8 === 0
    ctx.fillStyle = warm ? "#7a4a28" : "#5a3824"
    ctx.fillRect(x + 4, y + 4, 1, 1)
  }
}

function paintMagmaSparks(ctx: CanvasRenderingContext2D, time: number) {
  for (let i = 0; i < magmaVents.length; i++) {
    const vent = magmaVents[i]
    if (!vent) continue
    const t = (time + i * 1.3) % 4.2
    if (t > 0.55) continue
    const k = t / 0.55
    const x = (vent[0] ?? 0) + (i % 2 === 0 ? 1 : -1) * Math.round(k * 2)
    const y = (vent[1] ?? 0) - Math.round(Math.sin(k * Math.PI) * 4)
    ctx.fillStyle = k < 0.45 ? "#fff1c2" : "#ff6a18"
    ctx.fillRect(x, y, 1, 1)
  }
  const pools = [
    [48, 164],
    [112, 154],
  ]
  for (let i = 0; i < pools.length; i++) {
    const pool = pools[i]
    if (!pool) continue
    const t = (time * 0.6 + i * 1.7) % 3.6
    if (t > 0.45) continue
    const k = t / 0.45
    const x = pool[0] ?? 0
    const y = (pool[1] ?? 0) - Math.round(k * 2)
    const w = 1 + (k > 0.35 ? 2 : k > 0.15 ? 1 : 0)
    ctx.fillStyle = k > 0.7 ? "#fff1c2" : "#ffb024"
    ctx.fillRect(x - (w >> 1), y, w, 1)
  }
}

export function paintMagmaLife(ctx: CanvasRenderingContext2D, time: number) {
  if (!magmaFrames) {
    let frame: ImageData
    try {
      frame = ctx.getImageData(0, 0, W, H)
    } catch {
      return
    }
    const baked = bakeMagma(frame.data)
    if (!baked) return
    magmaFrames = baked
  }
  ctx.drawImage(magmaFrames[Math.floor(time * 5) % 6]!, 0, 0)
  drawPyramids(ctx, time)
  paintMagmaSparks(ctx, time)
  paintMagmaSky(ctx, time)
}

function paintMagmaSky(ctx: CanvasRenderingContext2D, time: number) {
  ctx.fillStyle = "#5a1824"
  ctx.fillRect(18, 97, 2, 1)
  ctx.fillRect(78, 96, 3, 1)
  ctx.fillRect(132, 97, 2, 1)
  const vents = [26, 118]
  for (let i = 0; i < vents.length; i++) {
    const puff = (time + i * 3.4) % 8.5
    if (puff > 0.55) continue
    const k = puff / 0.55
    const x = vents[i] ?? 26
    const y = 94 - Math.round(k * 4)
    ctx.fillStyle = k < 0.4 ? "#fff1c2" : "#ff5a12"
    ctx.fillRect(x, y, 1, 1)
  }
}

export function paintBossCloud(ctx: CanvasRenderingContext2D, time: number, x: number, y: number) {
  const phase = time % 5.5
  if (phase < 2.4 || phase > 4.1) return
  const slide = (phase - 2.4) / 1.7
  const cx = Math.round(x - 14 + slide * 22)
  const cy = Math.round(y - 3)
  ctx.globalAlpha = 0.9
  blit(ctx, ["..##...##.", ".#########", "..#######."], cx, cy, "#e8f2ff")
  ctx.globalAlpha = 1
}
