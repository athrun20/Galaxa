// The Solar Furnace scene (stages 31–35): flying low over the sun's surface.
// A sky that burns from black at the top to orange at a curved horizon, a
// boiling sea of plasma cells rushing toward you below it, and huge arches
// of fire rising from the horizon and falling back. Drawn in code, so it
// moves and can grow angrier (the Phoenix's fight).

const W = 160
const H = 192
// The horizon: its height at the middle, and how much lower it sits at the
// sides (the sun's surface curves away).
export const SOLAR_HORIZON = 122
const CURVE = 12
// The plasma texture: one square tile of boiling cells that repeats.
const TILE = 64
const STRIP = TILE * 10

let sky: HTMLCanvasElement | null = null
let strip: HTMLCanvasElement | null = null
let shade: HTMLCanvasElement | null = null

export function horizonAt(x: number): number {
  const k = (x - W / 2) / (W / 2)
  return SOLAR_HORIZON + k * k * CURVE
}

function canvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  return c
}

// The sky, painted once: black at the top through deep red to a hot orange
// glow along the horizon, with a few faint stars high up.
function paintSky(): HTMLCanvasElement | null {
  if (sky) return sky
  const c = canvas(W, H)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const grad = g.createLinearGradient(0, 16, 0, SOLAR_HORIZON + CURVE)
  grad.addColorStop(0, "#050104")
  grad.addColorStop(0.5, "#160306")
  grad.addColorStop(0.78, "#420a06")
  grad.addColorStop(0.93, "#a02c0a")
  grad.addColorStop(1, "#ff8a20")
  g.fillStyle = grad
  g.fillRect(0, 0, W, H)
  // The corona: a great glow rising off the curve of the sun below.
  const corona = g.createRadialGradient(W / 2, SOLAR_HORIZON + 170, 160, W / 2, SOLAR_HORIZON + 170, 235)
  corona.addColorStop(0, "rgba(255, 170, 60, 0.6)")
  corona.addColorStop(0.25, "rgba(255, 90, 20, 0.28)")
  corona.addColorStop(1, "rgba(255, 60, 10, 0)")
  g.fillStyle = corona
  g.fillRect(0, 0, W, H)
  for (let i = 0; i < 34; i++) {
    const x = (i * 53 + 17) % W
    const y = 18 + ((i * 89) % 58)
    g.fillStyle = i % 6 === 0 ? "rgba(255, 230, 200, 0.75)" : "rgba(255, 170, 140, 0.35)"
    g.fillRect(x, y, 1, 1)
  }
  sky = c
  return c
}

// One tile of boiling plasma: rounded cells, bright at their hearts, split by
// dark lanes. It wraps, so it repeats without seams.
function paintTile(): HTMLCanvasElement | null {
  const c = canvas(TILE, TILE)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const grid = 6
  const cell = TILE / grid
  let seed = 7
  const rnd = () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
  const pts: [number, number][] = []
  for (let gy = 0; gy < grid; gy++) for (let gx = 0; gx < grid; gx++) pts.push([(gx + 0.15 + rnd() * 0.7) * cell, (gy + 0.15 + rnd() * 0.7) * cell])
  const img = g.createImageData(TILE, TILE)
  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      let d1 = 1e9
      let d2 = 1e9
      for (const [px, py] of pts) {
        let dx = Math.abs(x - px)
        let dy = Math.abs(y - py)
        if (dx > TILE / 2) dx = TILE - dx
        if (dy > TILE / 2) dy = TILE - dy
        const d = dx * dx + dy * dy
        if (d < d1) {
          d2 = d1
          d1 = d
        } else if (d < d2) d2 = d
      }
      const lane = Math.sqrt(d2) - Math.sqrt(d1)
      const heart = Math.sqrt(d1) / (cell * 0.7)
      let r: number, gg: number, b: number
      if (lane < 1.2) [r, gg, b] = [120, 22, 4]
      else if (lane < 2.2) [r, gg, b] = [196, 60, 10]
      else if (heart < 0.3) [r, gg, b] = [255, 200, 90]
      else if (heart < 0.6) [r, gg, b] = [255, 150, 44]
      else [r, gg, b] = [236, 104, 24]
      const i = (y * TILE + x) * 4
      img.data[i] = r
      img.data[i + 1] = gg
      img.data[i + 2] = b
      img.data[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  return c
}

// The tile repeated in a long strip (each row of the surface draws a slice of it).
function paintStrip(): HTMLCanvasElement | null {
  if (strip) return strip
  const tile = paintTile()
  const c = canvas(STRIP, TILE)
  const g = c?.getContext("2d")
  if (!c || !g || !tile) return null
  for (let x = 0; x < STRIP; x += TILE) g.drawImage(tile, x, 0)
  strip = c
  return c
}

// Haze over the surface: hot and bright near the horizon, darker close to
// you (so shots and ships stand out down there).
function paintShade(): HTMLCanvasElement | null {
  if (shade) return shade
  const c = canvas(W, H)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const grad = g.createLinearGradient(0, SOLAR_HORIZON - 4, 0, H)
  grad.addColorStop(0, "rgba(255, 220, 140, 0.6)")
  grad.addColorStop(0.15, "rgba(255, 150, 60, 0.2)")
  grad.addColorStop(0.45, "rgba(90, 8, 0, 0.2)")
  grad.addColorStop(1, "rgba(50, 0, 0, 0.45)")
  g.fillStyle = grad
  g.fillRect(0, 0, W, H)
  shade = c
  return c
}

/* The whole scene at a moment in time. `fury` (0 calm, up to 2) makes the
   arches taller and quicker and the surface hotter. */
export function paintSolarScene(ctx: CanvasRenderingContext2D, time: number, fury = 0): void {
  const skyC = paintSky()
  const stripC = paintStrip()
  const shadeC = paintShade()
  ctx.imageSmoothingEnabled = false
  if (skyC) ctx.drawImage(skyC, 0, 0)
  paintArches(ctx, time, fury, true)
  // The surface, row by row, in perspective: far rows near the horizon are
  // squeezed small, near rows big, and it all rushes toward you.
  if (stripC) {
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(0, H)
    for (let x = 0; x <= W; x += 8) ctx.lineTo(x, horizonAt(x))
    ctx.lineTo(W, H)
    ctx.closePath()
    ctx.clip()
    const top = SOLAR_HORIZON - 1
    for (let y = top; y < H; y++) {
      const v = (y - (SOLAR_HORIZON - 6)) / (H - (SOLAR_HORIZON - 6))
      const scale = 0.25 + 2.2 * v * v
      const depth = 26 / (v + 0.06)
      const row = Math.floor((((depth + time * (10 + fury * 5)) % TILE) + TILE) % TILE)
      const span = Math.min(STRIP, W / scale)
      const sx = (STRIP - span) / 2
      ctx.drawImage(stripC, sx, row, span, 1, 0, y, W, 1)
    }
    ctx.restore()
  }
  if (shadeC) ctx.drawImage(shadeC, 0, 0)
  // The bright rim of the horizon.
  for (let x = 0; x < W; x++) {
    const y = Math.round(horizonAt(x))
    const flicker = Math.sin(x * 0.7 + time * 5) > 0.6
    ctx.fillStyle = flicker ? "#fff4c0" : "#ffd070"
    ctx.fillRect(x, y - 1, 1, 1)
    ctx.fillStyle = "rgba(255, 200, 100, 0.5)"
    ctx.fillRect(x, y - 2, 1, 1)
  }
  paintSpicules(ctx, time, fury)
  paintArches(ctx, time, fury, false)
}

// Little jets of plasma flicking up off the surface.
function paintSpicules(ctx: CanvasRenderingContext2D, time: number, fury: number): void {
  const count = 14 + Math.round(fury * 8)
  for (let i = 0; i < count; i++) {
    const period = 1.3 + (i % 4) * 0.35
    const age = (time + i * 0.47) % period
    if (age > 0.6) continue
    const cycle = Math.floor((time + i * 0.47) / period)
    const x = (i * 37 + cycle * 61) % W
    const base = horizonAt(x) + 2 + ((i * 13 + cycle * 7) % 40)
    const v = (base - SOLAR_HORIZON) / (H - SOLAR_HORIZON)
    const tall = Math.round((2 + (i % 3) * 2) * (0.5 + v) * Math.sin((age / 0.6) * Math.PI))
    for (let n = 0; n < tall; n++) {
      ctx.fillStyle = n === tall - 1 ? "#fff0b0" : "#ffb030"
      ctx.fillRect(x, Math.round(base - n), 1, 1)
    }
  }
}

/* Huge arches of fire rising from the horizon: each grows, flows with
   bright knots of plasma running along it, then sinks away, one after
   another. Drawn in two parts so the far side passes behind the surface. */
function paintArches(ctx: CanvasRenderingContext2D, time: number, fury: number, back: boolean): void {
  const arches = 3 + Math.round(fury)
  for (let i = 0; i < arches; i++) {
    const life = 7 - fury * 1.5
    const age = (time + i * (life / arches) * 1.0 + 1.3) % life
    const cycle = Math.floor((time + i * (life / arches) + 1.3) / life)
    const rise = Math.sin(Math.min(1, age / life) * Math.PI)
    if (rise <= 0.02) continue
    const foot = 14 + ((i * 47 + cycle * 53) % (W - 28))
    const span = 18 + ((i * 11 + cycle * 7) % 16)
    const tall = (26 + ((i * 17 + cycle * 13) % 22)) * (1 + fury * 0.35) * rise
    const x0 = foot - span / 2
    const steps = 48
    for (let n = 0; n <= steps; n++) {
      const u = n / steps
      // The far half is drawn behind the surface, the near half in front.
      if (back !== u < 0.5) continue
      const a = u * Math.PI
      const x = x0 + span * u
      const y = horizonAt(x) - Math.sin(a) * tall
      const knot = Math.abs(((u - time * 0.35 - i * 0.2) % 0.25 + 0.25) % 0.25 - 0.12) < 0.02
      ctx.globalAlpha = 0.85 * rise
      ctx.fillStyle = "rgba(255, 90, 20, 0.35)"
      ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3)
      ctx.fillStyle = knot ? "#fff4c0" : n % 2 ? "#ffb030" : "#ff7020"
      ctx.fillRect(Math.round(x), Math.round(y), 2, 2)
    }
    ctx.globalAlpha = 1
  }
}

// A still frame of the scene, used wherever a fixed picture of the world is
// needed (coming out of hyperspace, the ending).
export function bakeSolarPlate(): HTMLCanvasElement | null {
  const c = canvas(W, H)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  paintSolarScene(g, 2.5, 0)
  return c
}
