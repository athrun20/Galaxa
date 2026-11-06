export type BroodFlags = {
  open: boolean
  hurt: boolean
  attack: boolean
}

const K = "#100814"
const D = "#1c1028"
const P = "#3a204c"
const M = "#5a3468"
const H = "#8a5a90"
const G = "#10241c"
const E = "#1a4838"
const C = "#2c7058"
const T = "#3ec8b0"
const A = "#c8fff2"
const W = "#f6fff8"

export function paintBroodQueen(
  ctx: CanvasRenderingContext2D,
  time: number,
  x: number,
  y: number,
  flags: BroodFlags,
) {
  const hover = Math.round(Math.sin(time * 1.6))
  const ox = Math.round(x)
  const oy = Math.round(y) + hover
  const jaw = (Math.sin(time * 2.1) + 1) * 0.5
  const blink = Math.sin(time * 0.85) > 0.94
  const snap = Math.sin(time * 2.6) > 0.55 || flags.attack
  const pulse = 0.5 + 0.5 * Math.sin(time * 3.2)
  const belly = Math.round(Math.sin(time * 1.35))
  const flash = flags.hurt && Math.floor(time * 16) % 2 === 0
  const plate = flags.open ? 4 : 0
  const px = (dx: number, dy: number, w: number, h: number, color: string) => {
    const yy = oy + dy
    if (yy < 16 || yy > 168 || w <= 0 || h <= 0) return
    ctx.fillStyle = flash ? (color === K ? K : W) : color
    ctx.fillRect(ox + dx, yy, w, h)
  }
  const band = (top: number, half: number, height: number, fill: string) => {
    for (let row = 0; row < height; row++) {
      const inset = row < 2 ? 2 - row : Math.floor((row - 1) / 2)
      const span = Math.max(3, half - inset)
      px(-span - 1, top + row, 2, 1, K)
      px(span - 1, top + row, 2, 1, K)
      px(-span, top + row, span * 2, 1, row === 1 ? H : fill)
    }
  }
  const limb = (x0: number, y0: number, x1: number, y1: number, x2: number, y2: number) => {
    const seg = (ax: number, ay: number, bx: number, by: number) => {
      const steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay), 1)
      for (let i = 0; i <= steps; i++) {
        const t = i / steps
        const sx = Math.round(ax + (bx - ax) * t)
        const sy = Math.round(ay + (by - ay) * t)
        px(sx - 1, sy, 3, 2, K)
        px(sx, sy, 2, 1, E)
      }
    }
    seg(x0, y0, x1, y1)
    seg(x1, y1, x2, y2)
    px(x1 - 1, y1 - 1, 3, 3, C)
    px(x2 - 1, y2, 2, 2, T)
  }
  const step = (phase: number) => Math.round(Math.sin(time * 3.2 + phase))

  const legs: [number, number, number, number, number][] = [
    [-14, 2, -30, 10, 0],
    [-16, 8, -32, 16, 1.5],
    [-12, 12, -26, 22, 2.8],
  ]
  for (const leg of legs) {
    const hipX = leg[0]
    const hipY = leg[1]
    const footX = leg[2]
    const footY = leg[3] + step(leg[4])
    const kneeX = Math.round((hipX + footX) / 2) - 2
    const kneeY = Math.round((hipY + footY) / 2) - 3
    limb(hipX, hipY, kneeX, kneeY, footX, footY)
    limb(-hipX, hipY, -kneeX, kneeY, -footX, footY)
  }

  band(10, 13, 7, P)
  band(15 + belly, 11, 6, D)
  band(20 + belly, 8, 6, P)
  band(25 + belly, 6, 5, M)
  px(-2, 30 + belly, 4, 3, K)
  px(-1, 31 + belly, 2, 3, T)

  for (let row = 0; row < 14; row++) {
    const wide = 16 + Math.round(Math.sin((row / 13) * Math.PI) * 6)
    px(-wide - 1, row - 2, 2, 1, K)
    px(wide - 1, row - 2, 2, 1, K)
    px(-wide, row - 2, wide * 2, 1, row < 3 ? M : D)
    if (row === 2) px(-wide + 3, row - 2, wide * 2 - 6, 1, H)
  }
  px(-18 - plate, 2, 4, 6, P)
  px(14 + plate, 2, 4, 6, P)

  const core = flags.open ? A : pulse > 0.55 ? T : C
  px(-4 - plate, 1, 3, 8, K)
  px(2 + plate, 1, 3, 8, K)
  px(-3, 2, 6, 6, flags.open ? T : G)
  px(-2, 3, 4, 4, core)
  if (flags.open) px(-1, 4, 2, 2, W)

  for (let row = 0; row < 12; row++) {
    const wide = 8 + Math.round(Math.sin((row / 11) * Math.PI) * 8)
    px(-wide - 1, row - 18, 2, 1, K)
    px(wide - 1, row - 18, 2, 1, K)
    px(-wide, row - 18, wide * 2, 1, row < 3 ? H : P)
  }
  px(-4, -19, 8, 2, H)
  px(-2, -20, 4, 2, M)

  const eye = blink ? D : pulse > 0.4 ? A : T
  for (const side of [-1, 1]) {
    const ex = side * 13
    px(ex - 4, -15, 8, 6, K)
    px(ex - 3, -14, 6, 4, eye)
    if (!blink) {
      px(ex - 2, -14, 2, 1, W)
      px(ex + 1, -13, 1, 1, G)
      px(ex - 1, -12, 1, 1, W)
    }
  }

  const gap = 3 + Math.round(jaw * 4)
  for (const side of [-1, 1]) {
    const x0 = side < 0 ? -gap - 3 : gap
    px(x0, -7, 3, 2, K)
    px(x0, -6, 2, 8, C)
    px(x0 + (side < 0 ? -1 : 1), -1, 2, 2, T)
    px(x0 + (side < 0 ? -1 : 1), 1, 2, 1, W)
  }

  for (const side of [-1, 1]) {
    const spread = snap ? 2 : 6
    const root = side * 12
    const tip = side * (18 + spread)
    limb(root, -4, side * 16, 2, tip, 10)
    px(tip - 1, 8, 3, 4, T)
    px(tip + side * 2, 10, 2, 3, A)
  }

  for (const [side, phase] of [[-1, 0], [1, 1.7]] as const) {
    const sway = Math.round(Math.sin(time * 4.2 + phase) * 2)
    const root = side * 6
    const tip = root + side * 14 + sway
    limb(root, -18, root + side * 6, -17, tip, -15)
    px(tip - 1, -16, 3, 2, W)
  }

  if (flags.hurt) {
    const bits: [number, number][] = [
      [-20, 4],
      [18, 2],
      [-6, 22],
      [8, 26],
    ]
    for (let i = 0; i < bits.length; i++) {
      const bit = bits[i]!
      const drift = Math.round(((time * 18 + i * 3) % 5) - 2)
      px(bit[0] + drift, bit[1] - Math.abs(drift), 2, 1, i % 2 === 0 ? T : M)
    }
  }
}
