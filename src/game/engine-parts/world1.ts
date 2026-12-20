import type { Game } from "@/game/engine"
import { bake } from "@/game/sprites"
import { MOTHER, MOTHER_PAL } from "./intro"
import { H, W, clamp } from "./shared"

// The first world (stages 1–5) as a short journey. Stage 1 opens in the
// wreckage of the mothership lost in the intro, burning hulks drifting past.
// Stage by stage the fighter flies away from Earth (shrinking and sinking
// into the corner) toward the Moon (growing). In stage 4 the VOIDWING, the
// carrier that destroyed the mothership, passes across the Moon far away,
// before it attacks for real in stage 5.
// These are methods of Game; engine.ts attaches them to Game.prototype.

// Where Earth (centre and radius, it sits off the right edge) and the Moon
// are on each stage, 1 to 5. Between stages they glide from one to the next.
const EARTH: [number, number, number][] = [
  [187.5, 111.7, 106.2],
  [194, 128, 90],
  [200, 146, 72],
  [204, 164, 56],
  [206, 178, 44],
]
const MOON: [number, number, number][] = [
  [32, 46, 5],
  [34, 50, 10],
  [36, 56, 18],
  [36, 62, 28],
  [36, 66, 36],
]
// How fast the journey moves on (stages a second) when a stage changes.
const GLIDE = 0.22
// The VOIDWING's pass: it starts just after stage 4 begins (a short stage,
// where the enemies only fly through) and carries on across the break into
// stage 5, gone before the boss arrives.
const SHADOW_AT = 0.6
const SHADOW_FOR = 9

type Piece = { canvas: HTMLCanvasElement; burns: [number, number][] }

let earth: HTMLCanvasElement | null = null
let space: HTMLCanvasElement | null = null
let moon: HTMLCanvasElement | null = null
let pieces: Piece[] | null = null
let shadow: HTMLCanvasElement | null = null

function canvas(w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null
  const c = document.createElement("canvas")
  c.width = w
  c.height = h
  return c
}

function seeded(start: number): () => number {
  let seed = start
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

/* Splits the planets picture into Earth (cut out, so it can move and shrink)
   and empty space (Earth painted over with the night sky and its stars). */
function splitPlate(plate: HTMLCanvasElement): void {
  if (earth && space) return
  const g = plate.getContext("2d")
  if (!g) return
  const [cx, cy, r] = EARTH[0]
  const src = g.getImageData(0, 0, W, H)
  // The night sky's colour, from the dark pixels well away from Earth.
  let sr = 0
  let sg = 0
  let sb = 0
  let count = 0
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < 60; x++) {
      const i = (y * W + x) * 4
      const lum = src.data[i] + src.data[i + 1] + src.data[i + 2]
      if (lum < 45) {
        sr += src.data[i]
        sg += src.data[i + 1]
        sb += src.data[i + 2]
        count++
      }
    }
  }
  const sky = [Math.round(sr / Math.max(1, count)), Math.round(sg / Math.max(1, count)), Math.round(sb / Math.max(1, count))]
  // Earth: everything inside its disc, plus its thin glowing rim fading out.
  const size = Math.ceil(r * 2 + 8)
  const e = canvas(size, size)
  const s = canvas(W, H)
  const eg = e?.getContext("2d")
  const sg2 = s?.getContext("2d")
  if (!e || !s || !eg || !sg2) return
  const out = eg.createImageData(size, size)
  const sky2 = sg2.createImageData(W, H)
  sky2.data.set(src.data)
  const ox = cx - size / 2
  const oy = cy - size / 2
  const rnd = seeded(11)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy)
      if (d > r + 4) continue
      const i = (y * W + x) * 4
      const lum = (src.data[i] + src.data[i + 1] + src.data[i + 2]) / 3
      const a = d <= r ? 255 : Math.round(clamp((lum - 12) / 60, 0, 1) * 255 * clamp((r + 4 - d) / 4, 0, 1))
      const ex = Math.floor(x - ox)
      const ey = Math.floor(y - oy)
      if (ex >= 0 && ey >= 0 && ex < size && ey < size) {
        const j = (ey * size + ex) * 4
        out.data[j] = src.data[i]
        out.data[j + 1] = src.data[i + 1]
        out.data[j + 2] = src.data[i + 2]
        out.data[j + 3] = a
      }
      // The sky behind it: night, with a scattering of stars.
      const star = rnd() < 0.005
      const tw = 60 + Math.floor(rnd() * rnd() * 150)
      sky2.data[i] = star ? tw : sky[0]
      sky2.data[i + 1] = star ? tw : sky[1]
      sky2.data[i + 2] = star ? Math.min(255, tw + 30) : sky[2]
      sky2.data[i + 3] = 255
    }
  }
  eg.putImageData(out, 0, 0)
  sg2.putImageData(sky2, 0, 0)
  earth = e
  space = s
}

/* The Moon, painted once large: a grey ball lit from the upper right, with
   dark seas, craters with bright rims, and a dark limb. Drawn smaller as
   needed. */
function paintMoon(): HTMLCanvasElement | null {
  if (moon) return moon
  const R = 48
  const size = R * 2 + 2
  const c = canvas(size, size)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  const img = g.createImageData(size, size)
  const rnd = seeded(23)
  const craters: [number, number, number][] = []
  for (let i = 0; i < 26; i++) craters.push([(rnd() * 2 - 1) * R * 0.85, (rnd() * 2 - 1) * R * 0.85, 2 + rnd() * rnd() * 10])
  const seas: [number, number, number][] = [
    [-14, -10, 16],
    [8, -18, 11],
    [-4, 12, 13],
    [16, 6, 9],
  ]
  const light = [0.55, -0.5, 0.67]
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = x + 0.5 - size / 2
      const py = y + 0.5 - size / 2
      const d = Math.hypot(px, py)
      if (d > R) continue
      const nz = Math.sqrt(Math.max(0, 1 - (d / R) ** 2))
      const nx = px / R
      const ny = py / R
      let shade = clamp(nx * light[0] + ny * light[1] + nz * light[2], 0, 1)
      shade = 0.12 + 0.88 * shade
      let tone = 0.62
      for (const [sx, sy, sr] of seas) {
        const k = Math.hypot(px - sx, py - sy) / sr
        if (k < 1) tone -= 0.16 * (1 - k * k)
      }
      for (const [kx, ky, kr] of craters) {
        const k = Math.hypot(px - kx, py - ky) / kr
        if (k < 0.8) tone -= 0.07
        else if (k < 1.05) tone += (px - kx) * light[0] - (py - ky) * light[1] > 0 ? 0.1 : -0.05
      }
      tone += (rnd() - 0.5) * 0.05
      const v = clamp(tone * shade, 0, 1)
      const i = (y * size + x) * 4
      img.data[i] = Math.round(v * 230 + 10)
      img.data[i + 1] = Math.round(v * 228 + 10)
      img.data[i + 2] = Math.round(v * 236 + 16)
      img.data[i + 3] = d > R - 1 ? 160 : 255
    }
  }
  g.putImageData(img, 0, 0)
  moon = c
  return c
}

/* The mothership's wreckage: its picture cut into four broken chunks (wings,
   bow, stern), charred, with ragged edges where they tore apart. Each keeps a
   few spots along its torn edges that still burn. */
function paintPieces(): Piece[] | null {
  if (pieces) return pieces
  if (typeof document === "undefined") return null
  const whole = bake(MOTHER, MOTHER_PAL)
  const g = whole.getContext("2d")
  if (!g) return null
  const w = whole.width
  const h = whole.height
  const src = g.getImageData(0, 0, w, h)
  const mid = Math.floor(w / 2)
  // Which chunk each pixel went to: by where it sits, with a ragged tear.
  const rnd = seeded(5)
  const jag: number[] = []
  for (let i = 0; i < 64; i++) jag.push(Math.floor(rnd() * 3) - 1)
  const which = (x: number, y: number): number => {
    const cut1 = mid - 6 + jag[y % 64]
    const cut2 = mid + 6 + jag[(y + 17) % 64]
    const cut3 = 13 + jag[(x + 9) % 64]
    if (x < cut1) return 0
    if (x > cut2) return 1
    return y < cut3 ? 2 : 3
  }
  const out: Piece[] = []
  for (let k = 0; k < 4; k++) {
    const c = canvas(w, h)
    const pg = c?.getContext("2d")
    if (!c || !pg) return null
    const img = pg.createImageData(w, h)
    const burns: [number, number][] = []
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        if (src.data[i + 3] === 0 || which(x, y) !== k) continue
        // Torn edges: a pixel next to another chunk is scorched, some burning.
        const edge = [-1, 1].some((d) => (x + d >= 0 && x + d < w && which(x + d, y) !== k && src.data[i + d * 4 + 3] > 0) || (y + d >= 0 && y + d < h && which(x, y + d) !== k && src.data[i + d * w * 4 + 3] > 0))
        const char = edge ? 0.35 : 0.72
        img.data[i] = Math.round(src.data[i] * char)
        img.data[i + 1] = Math.round(src.data[i + 1] * char * 0.95)
        img.data[i + 2] = Math.round(src.data[i + 2] * char * 0.95)
        img.data[i + 3] = 255
        if (edge && rnd() < 0.3) burns.push([x, y])
      }
    }
    pg.putImageData(img, 0, 0)
    out.push({ canvas: c, burns })
  }
  pieces = out
  return out
}

// How each chunk drifts through stage 1: when it appears (seconds into the
// stage), where it enters and leaves, how long it takes, its size and spin.
const DRIFT: { at: number; from: [number, number]; to: [number, number]; for: number; scale: number; spin: number; turn: number }[] = [
  { at: 0, from: [30, 30], to: [-60, 230], for: 34, scale: 2, spin: -0.05, turn: 0.4 },
  { at: 1.5, from: [112, -40], to: [170, 240], for: 42, scale: 2.2, spin: 0.04, turn: -0.3 },
  { at: 9, from: [-50, 70], to: [220, 130], for: 46, scale: 1.6, spin: 0.07, turn: 1.2 },
  { at: 17, from: [215, 20], to: [-60, 160], for: 44, scale: 1.8, spin: -0.06, turn: 2.4 },
]

/* The VOIDWING as a far silhouette: black against the Moon, with a few red
   running lights. Rendered once from its own drawing. */
function paintShadow(game: Game): HTMLCanvasElement | null {
  if (shadow) return shadow
  const c = canvas(W, 80)
  const g = c?.getContext("2d")
  if (!c || !g) return null
  try {
    game.drawDreadnought(g, W / 2, 40, { open: false, hurt: false, attack: false, gap: 0 })
  } catch {
    return null
  }
  g.globalCompositeOperation = "source-in"
  g.fillStyle = "#07060c"
  g.fillRect(0, 0, W, 80)
  shadow = c
  return c
}

export const world1Methods = {
  // Whether the journey's scene is showing: the first world, in play.
  journeyOn(this: Game): boolean {
    const on = this.envId === "planets" && this.mode !== "title" && this.mode !== "intro" && this.mode !== "ending" && this.mode !== "victory"
    if (!on) this.journeyStage = 0
    return on
  },

  /* Draws the first world's scene in place of its still picture: the night
     sky, the Moon and Earth where the journey has reached, the wreckage in
     stage 1, and the VOIDWING's pass in stage 4. Returns false if the
     picture isn't ready yet. */
  drawJourney(this: Game, ctx: CanvasRenderingContext2D, plate: HTMLCanvasElement): boolean {
    splitPlate(plate)
    if (!earth || !space) return false
    // A new stage (or a new game) starts its own clock for the wreckage and
    // the VOIDWING's pass.
    if (this.stage !== this.journeyStage) {
      this.journeyStage = this.stage
      this.stageStartAt = this.time
      if (this.stage === 4) {
        this.vwPassAt = this.time
        this.vwPassHeard = false
      } else if (this.stage !== 5) this.vwPassAt = -1
    }
    // The journey glides on to the current stage.
    const dt = clamp(this.time - this.journeyAt, 0, 0.1)
    this.journeyAt = this.time
    const target = clamp(this.stage - 1, 0, 4)
    if (Math.abs(target - this.journey) > 1.2 || this.reduced) this.journey = target
    else if (this.journey < target) this.journey = Math.min(target, this.journey + dt * GLIDE)
    else if (this.journey > target) this.journey = Math.max(target, this.journey - dt * GLIDE)
    const k = this.journey
    const i = Math.min(3, Math.floor(k))
    const f = k - i
    const ease = f * f * (3 - 2 * f)
    const lerp3 = (a: [number, number, number], b: [number, number, number]) => [a[0] + (b[0] - a[0]) * ease, a[1] + (b[1] - a[1]) * ease, a[2] + (b[2] - a[2]) * ease]
    const [ex, ey, er] = lerp3(EARTH[i], EARTH[i + 1] ?? EARTH[i])
    const [mx, my, mr] = lerp3(MOON[i], MOON[i + 1] ?? MOON[i])
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(space, 0, 0)
    // The Moon.
    const m = paintMoon()
    if (m) {
      ctx.imageSmoothingEnabled = mr < 30
      ctx.drawImage(m, mx - mr, my - mr, mr * 2, mr * 2)
    }
    this.drawVoidwingPass(ctx, mx, my, mr)
    // Earth.
    const size = earth.width * (er / EARTH[0][2])
    ctx.imageSmoothingEnabled = er < EARTH[0][2] - 0.5
    ctx.drawImage(earth, ex - size / 2, ey - size / 2, size, size)
    ctx.imageSmoothingEnabled = false
    this.drawWreckage(ctx)
    return true
  },

  /* Stage 1: the mothership's wreckage drifting slowly through the background,
     charred and turning, fires still burning along its torn edges and
     sparks flying off. Dimmed, so it never looks like something to dodge. */
  drawWreckage(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.stage !== 1 || this.mode === "warp") return
    const set = paintPieces()
    if (!set) return
    const since = this.time - this.stageStartAt
    for (let n = 0; n < DRIFT.length; n++) {
      const d = DRIFT[n]
      const u = (since - d.at) / d.for
      if (u < 0 || u > 1) continue
      const piece = set[n]
      const x = d.from[0] + (d.to[0] - d.from[0]) * u
      const y = d.from[1] + (d.to[1] - d.from[1]) * u
      const a = d.turn + since * d.spin
      ctx.save()
      ctx.translate(Math.round(x), Math.round(y))
      ctx.rotate(a)
      ctx.scale(d.scale, d.scale)
      ctx.globalAlpha = 0.85
      ctx.imageSmoothingEnabled = false
      const w = piece.canvas.width
      const h = piece.canvas.height
      ctx.drawImage(piece.canvas, -w / 2, -h / 2)
      // Fires burning along its torn edges, flickering.
      ctx.globalAlpha = 1
      for (let b = 0; b < piece.burns.length; b++) {
        const [bx, by] = piece.burns[b]
        const flick = Math.sin(this.time * 9 + b * 1.7)
        if (flick < -0.2) continue
        ctx.fillStyle = flick > 0.6 ? "#fff0a0" : flick > 0.2 ? "#ffb020" : "#ff5a12"
        ctx.fillRect(bx - w / 2, by - h / 2, 1, 1)
        if (flick > 0.7) {
          ctx.fillStyle = "rgba(255, 120, 30, 0.5)"
          ctx.fillRect(bx - w / 2, by - h / 2 - 1, 1, 1)
        }
      }
      ctx.restore()
      // Sparks and smoke trailing off it now and then.
      if (!this.reduced && piece.burns.length && Math.random() < 0.12) {
        this.mote(x + (Math.random() - 0.5) * 16 * d.scale, y + (Math.random() - 0.5) * 10 * d.scale, Math.random() < 0.5 ? "#ffb020" : "#ff5a12")
      }
    }
    ctx.globalAlpha = 1
  },

  /* Stage 4: far away, the VOIDWING glides slowly across the face of the
     Moon, a black shape with red running lights, and is gone. It can't be
     fought; it comes for real in stage 5. */
  drawVoidwingPass(this: Game, ctx: CanvasRenderingContext2D, mx: number, my: number, mr: number): void {
    if (this.vwPassAt < 0 || this.mode === "warp" || this.reduced) return
    // Never alongside the real thing.
    if (this.stage === 5 && (this.bossEntered || this.vwArrive >= 0)) return
    const since = this.time - this.vwPassAt - SHADOW_AT
    if (since < 0 || since > SHADOW_FOR) return
    const pic = paintShadow(this)
    if (!pic) return
    if (!this.vwPassHeard) {
      this.vwPassHeard = true
      this.sfx.distantRoar()
    }
    const u = since / SHADOW_FOR
    const scale = 0.32
    const x = mx - mr * 2.4 + u * mr * 4.8
    const y = my - 4 + Math.sin(u * Math.PI) * -3
    const w = pic.width * scale
    const h = pic.height * scale
    ctx.save()
    ctx.imageSmoothingEnabled = true
    // Fading in and out at the ends of its pass.
    ctx.globalAlpha = clamp(Math.min(u, 1 - u) * 8, 0, 1) * 0.95
    ctx.drawImage(pic, x - w / 2, y - h / 2, w, h)
    // Its red running lights, blinking.
    if (Math.floor(this.time * 2) % 2 === 0) {
      ctx.fillStyle = "#ff2030"
      ctx.fillRect(Math.round(x - w * 0.42), Math.round(y), 1, 1)
      ctx.fillRect(Math.round(x + w * 0.42), Math.round(y), 1, 1)
    }
    ctx.fillStyle = "rgba(126, 246, 255, 0.8)"
    ctx.fillRect(Math.round(x), Math.round(y + h * 0.2), 1, 1)
    ctx.restore()
  },
}

export type World1Methods = typeof world1Methods
