import type { Game } from "@/game/engine"
import { type Bullet, H, W, clamp } from "./shared"
import { paintBroodQueen } from "@/game/brood"
import { BAY_X, BAY_Y, VOIDWING_WOUNDS } from "./voidwing"
import { VOID_ROCKS } from "./voidboss"

/* The leviathan picture split along its mouth: the lower jaw (jawline, lower
   teeth and tongue), the rest of the picture, and a dark copy of the jaw's
   shape that shows as the inside of the mouth when the jaw drops. */
const JAW_HINGE = 106
const JAW_TOP = 39
const isJaw = (x: number, y: number) => x >= JAW_HINGE && y >= JAW_TOP && y - x > -79
type LeviParts = { head: HTMLCanvasElement; jaw: HTMLCanvasElement; mouth: HTMLCanvasElement }
let leviPartsSrc: HTMLCanvasElement | null = null
let leviParts: LeviParts | null = null
function splitLeviathan(src: HTMLCanvasElement): LeviParts | null {
  if (leviPartsSrc === src) return leviParts
  leviPartsSrc = src
  leviParts = null
  const w = src.width
  const h = src.height
  const make = () => {
    const c = document.createElement("canvas")
    c.width = w
    c.height = h
    return c
  }
  const head = make()
  const jaw = make()
  const mouth = make()
  const sg = src.getContext("2d")
  const hg = head.getContext("2d")
  const jg = jaw.getContext("2d")
  const mg = mouth.getContext("2d")
  if (!sg || !hg || !jg || !mg) return null
  const all = sg.getImageData(0, 0, w, h)
  const headData = hg.createImageData(w, h)
  const jawData = jg.createImageData(w, h)
  const mouthData = mg.createImageData(w, h)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4
      const a = all.data[i + 3] ?? 0
      if (a === 0) continue
      const out = isJaw(x, y) ? jawData.data : headData.data
      out[i] = all.data[i] ?? 0
      out[i + 1] = all.data[i + 1] ?? 0
      out[i + 2] = all.data[i + 2] ?? 0
      out[i + 3] = a
      if (isJaw(x, y)) {
        mouthData.data[i] = 0x1c
        mouthData.data[i + 1] = 0x0c
        mouthData.data[i + 2] = 0x30
        mouthData.data[i + 3] = 255
      }
    }
  }
  hg.putImageData(headData, 0, 0)
  jg.putImageData(jawData, 0, 0)
  mg.putImageData(mouthData, 0, 0)
  leviParts = { head, jaw, mouth }
  return leviParts
}

// Scratch canvases for drawing the leviathan with an outline.
const LEVI_PAD = 6
const LEVI_PAD_BOTTOM = 14
const LEVI_COMP = 0
const LEVI_SIL = 1
const leviScratch: (HTMLCanvasElement | null)[] = [null, null]
function leviCanvas(slot: number, w: number, h: number): HTMLCanvasElement | null {
  if (typeof document === "undefined") return null
  let c = leviScratch[slot] ?? null
  if (!c) {
    c = document.createElement("canvas")
    leviScratch[slot] = c
  }
  if (c.width !== w || c.height !== h) {
    c.width = w
    c.height = h
  }
  return c
}
const RING1: [number, number][] = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
]
const RING2: [number, number][] = [
  [-2, 0],
  [2, 0],
  [0, -2],
  [0, 2],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
]

// The eye in the leviathan picture, and how shut the eyelid is right now (0-1).
export const LEVI_EYE = { x: 116, y: 27, w: 7, h: 5 }
export function leviLid(t: number, hurt: boolean): number {
  if (hurt) return 0.6
  const cycle = 3.6
  const n = Math.floor(t / cycle)
  const p = t - n * cycle
  const blink = (at: number) => {
    const d = p - at
    return d < 0 || d > 0.18 ? 0 : 1 - Math.abs(d - 0.09) / 0.09
  }
  // Every third blink is a quick double blink.
  return Math.max(blink(0), n % 3 === 2 ? blink(0.3) : 0)
}

// A white silhouette of the leviathan, for the hit flash.
let leviWhiteSrc: HTMLCanvasElement | null = null
let leviWhiteImg: HTMLCanvasElement | null = null
function leviWhite(src: HTMLCanvasElement): HTMLCanvasElement | null {
  if (leviWhiteSrc === src) return leviWhiteImg
  const c = document.createElement("canvas")
  c.width = src.width
  c.height = src.height
  const g = c.getContext("2d")
  if (!g) return null
  g.drawImage(src, 0, 0)
  g.globalCompositeOperation = "source-in"
  g.fillStyle = "#ffffff"
  g.fillRect(0, 0, c.width, c.height)
  leviWhiteSrc = src
  leviWhiteImg = c
  return c
}

// Drawing the leviathan, frost, dreadnought, void, clone and brood bosses and their attacks.
// These are methods of Game; engine.ts attaches them to Game.prototype.
export const drawIceVoidBossesMethods = {
  drawVoidBorn(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
    const s = clamp(scale, 0.12, 1)
    const ox = Math.round(x)
    const oy = Math.round(y)
    const spr = this.voidCore
    ctx.save()
    ctx.imageSmoothingEnabled = false
    if (spr) {
      const w = Math.max(2, Math.round(spr.width * s))
      const h = Math.max(2, Math.round(spr.height * s))
      ctx.drawImage(spr, ox - Math.round(w / 2), oy - Math.round(h / 2), w, h)
    }
    ctx.restore()
  },

  drawCloneBeam(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.bossPattern !== 6 || this.wave !== "boss" || this.cloneBeam < 0) return
    const x = Math.round(this.cloneBeam)
    const hover = Math.round(Math.sin(this.time * 1.7))
    let nose = Math.round(this.bossY - 24) + hover
    if (nose < 18) nose = 18
    nose += (this.clone?.height ?? 54) - 8
    const top = clamp(nose + 1, 28, H - 24)
    const h = H - 18 - top
    if (h <= 0) return
    const blink = Math.floor(this.time * 16) % 2 === 0
    if (!this.cloneBeamHot) {
      ctx.fillStyle = blink ? "#ff2040" : "#3a0814"
      ctx.fillRect(x - 1, top, 3, h)
      return
    }
    ctx.fillStyle = "#3a0814"
    ctx.fillRect(x - 6, top, 13, h)
    ctx.fillStyle = "#ff1830"
    ctx.fillRect(x - 3, top, 7, h)
    ctx.fillStyle = blink ? "#fff0e0" : "#ff4060"
    ctx.fillRect(x - 1, top, 3, h)
  },

  /* Draws the leviathan picture one pixel column at a time so it looks alive
     without changing the artwork: a wave runs down the body (the head stays
     steady, the coils ripple more towards the tail), the lower jaw hinges open
     to breathe and wider to attack, and it flashes white when hit. */
  drawLeviathanBody(
    this: Game,
    ctx: CanvasRenderingContext2D,
    spr: HTMLCanvasElement,
    x0: number,
    y0: number,
    live: boolean,
    hurt: boolean,
  ): void {
    const parts = splitLeviathan(spr)
    if (!live || !parts) {
      ctx.drawImage(spr, x0, y0)
      return
    }
    const w = spr.width
    const h = spr.height
    const t = this.leviClock
    const open = clamp(this.leviJawAnim, 0, 7)
    const art = leviCanvas(LEVI_COMP, w + LEVI_PAD * 2, h + LEVI_PAD + LEVI_PAD_BOTTOM)
    const ag = art?.getContext("2d")
    // Draw the moving dragon into its own canvas first, so an outline can be put round it.
    const out = ag ?? ctx
    const ox = ag ? LEVI_PAD : x0
    const oy = ag ? LEVI_PAD : y0
    if (ag && art) {
      ag.imageSmoothingEnabled = false
      ag.clearRect(0, 0, art.width, art.height)
    }
    for (let x = 0; x < w; x++) {
      // 0 at the tail end of the picture, 1 at the neck; the head (x >= 104) stays still.
      const tail = clamp((104 - x) / 104, 0, 1)
      const amp = tail * tail * 3 + tail * 0.6
      const dy = Math.round(Math.sin(t * 2.3 + x * 0.085) * amp)
      out.drawImage(parts.head, x, 0, 1, h, ox + x, oy + dy, 1, h)
      if (x < JAW_HINGE) continue
      // The lower jaw swings down from its hinge: columns further out drop further.
      const drop = Math.round((open * (x - JAW_HINGE)) / 30)
      if (drop > 0) out.drawImage(parts.mouth, x, 0, 1, h, ox + x, oy + dy, 1, h)
      out.drawImage(parts.jaw, x, 0, 1, h, ox + x, oy + dy + drop, 1, h)
    }
    // Eyelid: the scales just above the eye slide down over it.
    const lid = Math.round(leviLid(t, hurt) * LEVI_EYE.h)
    if (lid > 0) {
      out.drawImage(parts.head, LEVI_EYE.x, LEVI_EYE.y - 1, LEVI_EYE.w, 1, ox + LEVI_EYE.x, oy + LEVI_EYE.y, LEVI_EYE.w, lid)
      out.fillStyle = "#0c1a36"
      out.fillRect(ox + LEVI_EYE.x, oy + LEVI_EYE.y + lid - 1, LEVI_EYE.w, 1)
    }
    if (ag && art) {
      const sil = leviCanvas(LEVI_SIL, art.width, art.height)
      const sg = sil?.getContext("2d")
      const ax = x0 - LEVI_PAD
      const ay = y0 - LEVI_PAD
      if (sil && sg) {
        // A dark outline (and a softer second ring) so it stands out from the blue sky.
        sg.globalCompositeOperation = "copy"
        sg.drawImage(art, 0, 0)
        sg.globalCompositeOperation = "source-in"
        sg.fillStyle = "#020814"
        sg.fillRect(0, 0, sil.width, sil.height)
        sg.globalCompositeOperation = "source-over"
        ctx.globalAlpha = 0.45
        for (const [dx, dy] of RING2) ctx.drawImage(sil, ax + dx, ay + dy)
        ctx.globalAlpha = 1
        for (const [dx, dy] of RING1) ctx.drawImage(sil, ax + dx, ay + dy)
      }
      ctx.drawImage(art, ax, ay)
      if (hurt && sil && sg) {
        sg.globalCompositeOperation = "source-in"
        sg.fillStyle = "#ffffff"
        sg.fillRect(0, 0, sil.width, sil.height)
        sg.globalCompositeOperation = "source-over"
        ctx.globalAlpha = 0.3
        ctx.drawImage(sil, ax, ay)
        ctx.globalAlpha = 1
      }
    } else if (hurt) {
      const white = leviWhite(spr)
      if (white) {
        ctx.globalAlpha = 0.4
        ctx.drawImage(white, x0, y0)
        ctx.globalAlpha = 1
      }
    }
    // Frost mist drifting from the mouth.
    for (let i = 0; i < 5; i++) {
      const life = (t * 0.7 + i / 5) % 1
      const mx = x0 + 136 + life * 9 + Math.sin(t * 3 + i) * 1.5
      const my = y0 + 44 + open * 0.8 + life * 10
      ctx.globalAlpha = (1 - life) * 0.75
      ctx.fillStyle = i % 2 ? "#d8f4ff" : "#9ee7ff"
      ctx.fillRect(Math.round(mx), Math.round(my), life < 0.4 ? 1 : 2, 1)
    }
    ctx.globalAlpha = 1
  },

  drawLeviathan(
    this: Game,
    ctx: CanvasRenderingContext2D,
    hx: number,
    hy: number,
    flags: { hurt: boolean; open: boolean; jaw: boolean; cracks: boolean; shatter: number },
  ): void {
    const spr = this.leviathan
    if (spr) {
      const headX = 134
      const headY = 34
      const shatter = flags.shatter
      const live = shatter <= 0
      const bob = live ? Math.round(Math.sin(this.leviClock * 1.05)) : Math.round(shatter * 6)
      const sway = live ? Math.round(Math.sin(this.leviClock * 0.62)) : 0
      const y0 = Math.round(hy) - headY + bob
      const x0 = -headX + sway
      ctx.save()
      ctx.imageSmoothingEnabled = false
      if (flags.hurt && live) ctx.globalAlpha = 0.92
      if (shatter > 0.72) ctx.globalAlpha = 0.35
      ctx.translate(Math.round(hx), 0)
      // It swims in head first from the left, so it isn't mirrored then.
      const flip = this.leviArrive >= 0 ? false : this.bossAct === "breath" ? this.frostFace : hx < W * 0.45
      if (live) this.leviFlipped = flip
      if (flip) ctx.scale(-1, 1)
      this.drawLeviathanBody(ctx, spr, x0, y0, live, flags.hurt)
      if (live && flags.jaw) {
        // A frost glint on the lower jaw, moving with it.
        const jy = y0 + 46 + Math.round((clamp(this.leviJawAnim, 0, 7) * (122 - 106)) / 30)
        ctx.fillStyle = "#d8f4ff"
        ctx.fillRect(x0 + 122, jy, 2, 2)
        ctx.fillStyle = "#7ee8ff"
        ctx.fillRect(x0 + 121, jy + 2, 1, 1)
        ctx.fillRect(x0 + 124, jy + 2, 1, 1)
      }
      const ex = x0 + 119
      const ey = y0 + 29
      if (live && leviLid(this.leviClock, flags.hurt) > 0.4) {
        // Eye shut: the eyelid is drawn by drawLeviathanBody.
      } else if (live) {
        const pulse = 0.5 + 0.5 * Math.sin(this.leviClock * 2.2)
        const charging = (this.bossAct === "shard" || this.bossAct === "glacier" || this.bossAct === "breath" || this.bossAct === "surge") && this.bossPose === "attack"
        if (this.leviRage) {
          // Enraged: the eye burns with a pulsing glow.
          ctx.globalAlpha = 0.35 + 0.3 * pulse
          ctx.fillStyle = "#9ee7ff"
          ctx.fillRect(ex - 3, ey - 2, 9, 6)
          ctx.globalAlpha = 0.6 + 0.3 * pulse
          ctx.fillStyle = "#d8f4ff"
          ctx.fillRect(ex - 1, ey - 1, 5, 4)
          ctx.globalAlpha = 1
          ctx.fillStyle = "#ffffff"
          ctx.fillRect(ex, ey, 3, 2)
        } else {
          ctx.fillStyle = charging || pulse > 0.72 ? "#f4fcff" : "#3ad4ff"
          ctx.fillRect(ex, ey, charging ? 3 : 2, 2)
        }
        if (charging) {
          ctx.fillStyle = "#7ee8ff"
          ctx.fillRect(ex - 1, ey + 2, 4, 1)
        }
      }
      const glints: [number, number][] = [
        [36, 18],
        [70, 19],
        [10, 16],
        [62, 27],
      ]
      if (live) {
        for (let i = 0; i < glints.length; i++) {
          if (Math.floor(this.leviClock * 1.6 + i * 1.7) % 7 !== 0) continue
          const spot = glints[i]!
          ctx.fillStyle = "#f4fcff"
          ctx.fillRect(x0 + spot[0], y0 + spot[1], 1, 1)
        }
      }
      if (flags.hurt && live) {
        ctx.fillStyle = "#f4fcff"
        ctx.fillRect(x0 + 104, y0 + 32, 1, 2)
        ctx.fillRect(x0 + 96, y0 + 38, 2, 1)
      }
      ctx.restore()
      if (shatter > 0.15) {
        const bits = ["#f4fcff", "#9ee7ff", "#2f5fd0", "#16306a"]
        for (let i = 0; i < 8; i++) {
          const a = (Math.PI * 2 * i) / 8 + this.leviClock
          ctx.fillStyle = bits[i % bits.length] ?? "#9ee7ff"
          ctx.fillRect(Math.round(hx + Math.cos(a) * (8 + shatter * 18)), Math.round(hy + Math.sin(a) * (6 + shatter * 14)), 2, 2)
        }
      }
      return
    }
    const phase = this.leviClock * 1.15
    const dir = hx < W * 0.45 ? 1 : -1
    const reach = Math.min(88, dir < 0 ? hx - 14 : W - 14 - hx)
    const samples = 34
    const pts: { x: number; y: number }[] = []
    for (let i = 0; i <= samples; i++) {
      const t = i / samples
      const along = 1 - t
      const x = hx + dir * (6 + along * Math.max(28, reach))
      const y = hy + 10 + Math.sin(phase * 0.75 + along * 5.2) * (10 + along * 14) + along * 4
      pts.push({ x: clamp(x, 8, W - 8), y: clamp(y, 20, 122) })
    }
    const shatter = flags.shatter
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i]!
      const b = pts[i + 1]!
      const ang = Math.atan2(b.y - a.y, b.x - a.x)
      let nx = Math.cos(ang - Math.PI / 2)
      let ny = Math.sin(ang - Math.PI / 2)
      if (ny > 0) {
        nx = -nx
        ny = -ny
      }
      const steps = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.y - a.y)))
      const t = i / (pts.length - 1)
      if (shatter > 0.72 && i % 2 === 0) continue
      const burst = shatter * (3 + (i % 3) * 2)
      const radius = 5 + t * 8
      for (let s = 0; s <= steps; s++) {
        const u = s / steps
        const x = a.x + (b.x - a.x) * u + nx * burst
        const y = a.y + (b.y - a.y) * u + shatter * (1 + (i % 3))
        const rr = Math.round(radius)
        for (let o = -rr; o <= rr; o++) {
          const wx = Math.round(x + nx * o)
          const wy = Math.round(y + ny * o)
          if (wy < 17 || wy > H - 17 || wx < 1 || wx >= W - 1) continue
          const edge = Math.abs(o) >= rr - 1
          let col = "#041018"
          if (!edge) {
            if (flags.cracks && i % 6 === 2 && Math.abs(o) <= 1) col = "#041018"
            else if (o < -rr * 0.45) col = o < -rr * 0.72 ? "#f4fcff" : "#c5e9f8"
            else if (o > rr * 0.38) col = "#071428"
            else col = ((wx + o) & 1) === 0 ? "#1a628f" : "#3c96c4"
          }
          ctx.fillStyle = col
          ctx.fillRect(wx, wy, 1, 1)
        }
      }
      if (i % 4 === 1 && shatter < 0.5) {
        const tx = Math.cos(ang)
        const ty = Math.sin(ang)
        const rr = Math.round(radius)
        ctx.fillStyle = "#041018"
        for (let o = -rr + 2; o <= rr - 2; o++) {
          const kick = o < 0 ? 2 : -1
          ctx.fillRect(Math.round(a.x + nx * o + tx * kick), Math.round(a.y + ny * o + ty * kick), 1, 1)
        }
      }
      if (i % 5 === 1 && shatter < 0.45) {
        const hgt = t > 0.72 ? 10 : 6 + (i % 4)
        const tx = Math.cos(ang)
        const ty = Math.sin(ang)
        const glint = Math.floor(this.leviClock * 4) % 5 === i % 5
        for (let k = 0; k < hgt; k++) {
          const span = k < 2 ? 2 : k < hgt - 2 ? 1 : 0
          for (let s = -span; s <= span; s++) {
            const edge = span > 0 && Math.abs(s) === span
            ctx.fillStyle = edge ? "#041018" : glint && k === hgt - 1 ? "#f4fcff" : k > hgt / 2 ? "#d8f4ff" : "#6eb8dc"
            ctx.fillRect(Math.round(a.x - nx * (radius + 1 + k) + tx * s), Math.round(a.y - ny * (radius + 1 + k) + ty * s), 1, 1)
          }
        }
      }
    }
    const nod = Math.round(Math.sin(phase * 1.35))
    const headY = hy + nod + Math.round(shatter * 6)
    this.leviHead(ctx, hx, headY, flags, dir)
    if (flags.hurt && shatter <= 0) {
      ctx.fillStyle = "#041018"
      const cx = Math.round(hx)
      const cy = Math.round(headY)
      ctx.fillRect(cx + dir * 2, cy + 8, 1, 3)
      ctx.fillRect(cx + dir * 4, cy + 12, 2, 1)
      ctx.fillStyle = "#d8f4ff"
      ctx.fillRect(cx - dir * 6, cy - 2, 1, 1)
    }
    if (shatter > 0.15) {
      const bits = ["#f4fcff", "#9ee7ff", "#2f5fd0", "#16306a"]
      for (let i = 0; i < 8; i++) {
        const a = (Math.PI * 2 * i) / 8 + phase
        ctx.fillStyle = bits[i % bits.length] ?? "#9ee7ff"
        ctx.fillRect(Math.round(hx + Math.cos(a) * (8 + shatter * 18)), Math.round(hy - 6 + Math.sin(a) * (6 + shatter * 14)), 2, 2)
      }
    }
  },

  leviHead(
    this: Game,
    ctx: CanvasRenderingContext2D,
    hx: number,
    hy: number,
    flags: { hurt: boolean; open: boolean; jaw: boolean; shatter: number },
    dir: number,
  ): void {
    const rows = [
      "..........h..h............",
      ".........hkhh.kh..........",
      "........hk.ssss.kh........",
      ".......hk.ppppppp.k.......",
      ".......k.ppewwwepp.sk.....",
      "......k.pppeeeeeippp.k....",
      ".....k.ppppiiiiipppppk....",
      "....k.pppppibbbbbppppk....",
      "...k.ppppibbbbbbbbbppk....",
      "..k.pppibbbbbbbbbbbbpk....",
      ".kt.t.bbbt.tt.t.tt.t.bk...",
      ".k.gmmmmmmmmmmmmmmmmgk....",
      "..kgmmmmmmmmmmmmmmmmgk....",
      "...gmmmmmmmmmmmmmmmmmgk...",
      "....mmmmmmmmmmmmmmmmm.k...",
      "..kt.t.t.tt.t.tt.t.t.tk...",
      ".jk.bbbbbbbbbbbbbbbbbkj...",
      "jk..bbbbbbbbbbbbbbbbb.kj..",
      ".k..bbbbbbbbbbbbbbbbbbk...",
      "..k.bbbbbbbbbbbbbbbbbk....",
      "...kkkkkkkkkkkkkkkkkkk....",
    ]
    const pal: Record<string, string> = {
      h: "#f4fcff",
      k: "#041018",
      p: "#c5e9f8",
      i: "#3c96c4",
      e: "#3ad4ff",
      w: "#f4fcff",
      b: "#14507c",
      t: "#f4fcff",
      j: "#8ec8e4",
      m: "#241448",
      s: "#f4fcff",
      g: "#3ad4ff",
    }
    const oy = Math.round(hy) - 4
    const drop = flags.jaw ? 4 : 0
    for (let ry = 0; ry < rows.length; ry++) {
      const row = rows[ry] ?? ""
      const fall = ry >= 15 ? drop : 0
      for (let rx = 0; rx < row.length; rx++) {
        const ch = row[rx] ?? "."
        if (ch === ".") continue
        if (flags.shatter > 0.8 && (rx + ry) % 3 === 0) continue
        const x = dir < 0 ? Math.round(hx) - 26 + rx * 2 : Math.round(hx) + 24 - rx * 2
        const y = oy + ry * 2 + fall
        if (y < 16 || y > H - 18 || x < 0 || x >= W - 1) continue
        const cracked = flags.hurt && ch === "k" && (rx + ry) % 4 === 0
        ctx.fillStyle = cracked ? "#d8f4ff" : (pal[ch] ?? "#3c96c4")
        ctx.fillRect(x, y, 2, 2)
      }
    }
    if (flags.open && flags.shatter <= 0) {
      const ex = dir < 0 ? Math.round(hx) - 4 : Math.round(hx) + 2
      ctx.fillStyle = "#f4fcff"
      ctx.fillRect(ex, oy + 10, 4, 2)
      ctx.fillStyle = "#3ad4ff"
      ctx.fillRect(ex - dir, oy + 12, 2, 2)
    }
  },

  drawFrostAim(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.bossPattern !== 4 || this.wave !== "boss" || this.bossActDur <= 0) return
    const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
    const blink = Math.floor(this.time * 12) % 2 === 0
    if (this.bossAct === "ice" && k >= 0.24 && k < 0.46) {
      // Icicles form where they will fall, with dashed lines down their columns.
      const c = (k - 0.24) / 0.22
      const crawl = Math.floor(this.time * 40) % 8
      for (const x of this.iceCols()) {
        if (Math.abs(x - this.iceGap) < 20) continue
        ctx.globalAlpha = 0.3 + 0.4 * c
        ctx.fillStyle = blink ? "#ffffff" : "#9ee7ff"
        for (let y = 58 + crawl; y < H - 20; y += 8) ctx.fillRect(x, y, 1, 4)
        ctx.globalAlpha = 1
        const shake = blink ? 1 : 0
        this.drawIceShard(ctx, x + shake, 48, 0)
      }
      return
    }
    if (this.bossAct === "shard" && k >= 0.16 && k < 0.42) {
      const mouth = this.leviMouth(this.bossX, this.bossY)
      const mx = Math.round(mouth.x)
      const my = Math.round(mouth.y)
      // A glow builds in the mouth and faint lines show the fan of shards to come.
      const c = (k - 0.16) / 0.26
      const r = 2 + Math.round(c * 3)
      ctx.globalAlpha = 0.35 + 0.3 * c
      ctx.fillStyle = "#9ee7ff"
      ctx.fillRect(mx - r, my - r + 1, r * 2 + 1, r * 2 + 1)
      ctx.globalAlpha = 1
      const base = Math.atan2(166 - my, this.bossAimX - mx)
      ctx.fillStyle = blink ? "#ffffff" : "#9ee7ff"
      ctx.globalAlpha = 0.25 + 0.45 * c
      for (const off of [-0.7, -0.46, -0.23, 0, 0.23, 0.46, 0.7]) {
        const a = base + off
        for (let d = 10; d < 10 + c * 38; d += 5) ctx.fillRect(Math.round(mx + Math.cos(a) * d), Math.round(my + 2 + Math.sin(a) * d), 1, 1)
      }
      ctx.globalAlpha = 1
      ctx.fillStyle = blink ? "#f4fcff" : "#d8f4ff"
      ctx.fillRect(mx, my, 1, 1)
      ctx.fillStyle = "#7ee8ff"
      ctx.fillRect(mx - 1, my + 1, 3, 1)
      ctx.fillStyle = blink ? "#7ee8ff" : "#2f5fd0"
      ctx.fillRect(mx - 2, my + 2, 1, 1)
      ctx.fillRect(mx + 2, my + 2, 1, 1)
      ctx.fillRect(mx, my + 3, 1, 1)
      return
    }
    if (this.bossAct === "glacier") {
      const lanes = this.glacierLanes()
      ctx.fillStyle = blink ? "#f4fcff" : "#d8f4ff"
      for (let i = 0; i < lanes.length; i++) {
        if (this.glacierMask & (1 << i)) continue
        const x = lanes[i] ?? 80
        ctx.fillRect(x - 2, 16, 5, 1)
        ctx.fillRect(x, 17, 1, 3)
        ctx.globalAlpha = 0.45
        for (let y = 24 + (Math.floor(this.time * 40) % 8); y < H - 20; y += 8) ctx.fillRect(x, y, 1, 4)
        ctx.globalAlpha = 1
        ctx.fillStyle = "#2f5fd0"
        ctx.fillRect(x - 1, 18, 1, 1)
        ctx.fillRect(x + 1, 18, 1, 1)
        ctx.fillStyle = blink ? "#f4fcff" : "#d8f4ff"
      }
      return
    }
    if (this.bossAct === "surge" && k < 0.36) {
      const mouth = this.leviMouth(this.bossX, this.bossY)
      ctx.fillStyle = blink ? "#f4fcff" : "#7ee8ff"
      ctx.fillRect(Math.round(mouth.x), Math.round(mouth.y), 2, 1)
      ctx.fillStyle = "#d8f4ff"
      ctx.fillRect(Math.round(mouth.x) - 2, Math.round(mouth.y) + 1, 5, 1)
      const side = this.surgeDir
      const floor = H - 24
      ctx.fillStyle = blink ? "#f4fcff" : "#2f5fd0"
      for (let i = 0; i < 5; i++) {
        const x = side > 0 ? 10 + i * 5 : W - 12 - i * 5
        ctx.fillRect(x, floor - (i % 2), 2, 1)
        ctx.fillRect(x + 1, floor - 2 - (i % 3), 1, 1)
      }
      return
    }
    if (this.bossAct !== "glaze") return
    const x0 = Math.round(Math.min(this.glazeFrom, this.glazeTo))
    const x1 = Math.round(Math.max(this.glazeFrom, this.glazeTo))
    if (k >= 0.2 && k < 0.44) {
      ctx.fillStyle = blink ? "#f4fcff" : "#7ee8ff"
      ctx.fillRect(x0, 44, 2, 10)
      ctx.fillRect(x1, 44, 2, 10)
      ctx.fillStyle = "#f4f4f4"
      ctx.fillRect(Math.round(this.bossX) - 1, 22, 2, 2)
      return
    }
    if (this.glazeX < 0) return
  },

  /* The leviathan's frost breath: a charging orb with an aim line, then a
     solid stream (white core, cyan body, blue glow) that shoots out from the
     mouth, flows downward with swirling flakes, and splashes into ice where
     it lands. Uses breathCone, so it covers exactly the area that hurts. */
  // A bright halo and a short trail behind the leviathan's ice projectiles,
  // so they read clearly against the blue planet. Hitboxes are unchanged.
  drawIceGlow(this: Game, ctx: CanvasRenderingContext2D, b: Bullet, r: number): void {
    const x = Math.round(b.x)
    const y = Math.round(b.y)
    const sp = Math.hypot(b.vx, b.vy) || 1
    const tx = -b.vx / sp
    const ty = -b.vy / sp
    // Three overlapping bars make a soft, rounded glow that is brightest in the middle.
    ctx.fillStyle = "#9ee7ff"
    ctx.globalAlpha = 0.2
    ctx.fillRect(x - 1, y - r - 2, 3, r * 2 + 5)
    ctx.fillRect(x - 2, y - r, 5, r * 2 + 1)
    ctx.fillRect(x - 3, y - r + 2, 7, Math.max(1, r * 2 - 3))
    for (let i = 1; i <= 3; i++) {
      ctx.globalAlpha = 0.5 - i * 0.13
      ctx.fillStyle = "#d8f4ff"
      ctx.fillRect(Math.round(x + tx * (r + i * 2)), Math.round(y + ty * (r + i * 2)), 1, 1)
    }
    ctx.globalAlpha = 1
  },

  drawFrostBreath(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.bossPattern !== 4 || this.wave !== "boss" || this.bossAct !== "breath" || this.bossActDur <= 0) return
    const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
    const mouth = this.frostMouth()
    const mx = Math.round(mouth.x)
    const my = Math.round(mouth.y)
    const t = this.time
    const tick = Math.floor(t * 12)
    const floor = H - 18
    if (k < 0.26) {
      // Charging: an orb swells in the mouth and sparkles are drawn into it.
      const c = clamp(k / 0.26, 0, 1)
      const r = 1 + Math.round(c * 3)
      ctx.globalAlpha = 0.45
      ctx.fillStyle = "#3ad4ff"
      ctx.fillRect(mx - r - 1, my - r + 1, r * 2 + 3, r * 2 + 1)
      ctx.globalAlpha = 1
      ctx.fillStyle = "#7ee8ff"
      ctx.fillRect(mx - r, my - r + 1, r * 2 + 1, r * 2 - 1)
      ctx.fillStyle = tick % 2 === 0 ? "#ffffff" : "#d8f4ff"
      ctx.fillRect(mx - Math.max(0, r - 2), my - Math.max(0, r - 2) + 1, Math.max(1, r * 2 - 3), Math.max(1, r * 2 - 3))
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI * 2 * i) / 6 + t * 3
        const d = (1 - ((c * 3 + i / 6) % 1)) * 12 + r
        ctx.fillStyle = i % 2 ? "#f4fcff" : "#9ee7ff"
        ctx.fillRect(Math.round(mx + Math.cos(a) * d), Math.round(my + 1 + Math.sin(a) * d * 0.7), 1, 1)
      }
      // Where the stream will start: a faint dotted line straight down.
      if (c > 0.35) {
        ctx.globalAlpha = 0.45 + 0.45 * c
        ctx.fillStyle = tick % 2 === 0 ? "#ffffff" : "#9ee7ff"
        const step = Math.floor(t * 30) % 6
        for (let y = my + 6 + step; y < floor; y += 6) ctx.fillRect(mx, y, 1, 3)
        ctx.globalAlpha = 1
      }
      return
    }
    if (k >= 0.78) return
    const reach = this.breathReach(my, k)
    const full = Math.max(28, floor - my)
    for (let i = 0; i <= reach; i++) {
      const y = my + i
      const cone = this.breathCone(mx, my, y)
      const half = cone.half
      const cx = cone.cx
      // Soft outer glow.
      ctx.globalAlpha = 0.35
      ctx.fillStyle = "#1d4e9c"
      ctx.fillRect(cx - half - 1, y, half * 2 + 3, 1)
      ctx.globalAlpha = 1
      // Cyan body, with bright pulses flowing down it.
      const pulse = (i - Math.floor(t * 140)) % 9 === 0 || (i - Math.floor(t * 140)) % 9 === 1
      const body = Math.max(1, Math.round(half * 0.78))
      ctx.fillStyle = pulse ? "#9ee7ff" : "#3ad4ff"
      ctx.fillRect(cx - body, y, body * 2 + 1, 1)
      // White-hot core.
      const core = Math.max(0, Math.round(half * 0.32) - (tick % 3 === 0 ? 1 : 0))
      ctx.fillStyle = pulse ? "#ffffff" : "#d8f4ff"
      ctx.fillRect(cx - core, y, core * 2 + 1, 1)
      // Frost crust on the edges.
      if ((i + tick) % 3 !== 0) {
        ctx.fillStyle = "#f4fcff"
        ctx.fillRect(cx - body - 1, y, 1, 1)
        ctx.fillRect(cx + body + 1, y, 1, 1)
      }
    }
    // Snowflakes swirling around the stream.
    for (let i = 0; i < 10; i++) {
      const f = (t * 1.6 + i / 10) % 1
      const y = my + Math.round(f * full)
      if (y > my + reach) continue
      const cone = this.breathCone(mx, my, y)
      const side = Math.sin(t * 5 + i * 2.1)
      ctx.fillStyle = i % 3 === 0 ? "#ffffff" : "#d8f4ff"
      ctx.fillRect(Math.round(cone.cx + side * (cone.half + 2)), y, 1, 1)
    }
    // A flaring cap at the mouth.
    ctx.fillStyle = tick % 2 === 0 ? "#ffffff" : "#d8f4ff"
    ctx.fillRect(mx - 2, my - 1, 5, 2)
    ctx.fillStyle = "#7ee8ff"
    ctx.fillRect(mx - 3, my, 1, 1)
    ctx.fillRect(mx + 3, my, 1, 1)
    // Where it lands: an icy splash.
    if (my + reach >= floor - 1) {
      const end = this.breathCone(mx, my, floor)
      const spread = end.half + 4
      ctx.globalAlpha = 0.5
      ctx.fillStyle = "#9ee7ff"
      ctx.fillRect(end.cx - spread, floor - 2, spread * 2 + 1, 2)
      ctx.globalAlpha = 1
      for (let i = 0; i < 7; i++) {
        const sx = end.cx + Math.round(((i / 6) * 2 - 1) * spread)
        const tall = 2 + ((i * 7 + tick) % 4)
        ctx.fillStyle = i % 2 ? "#f4fcff" : "#7ee8ff"
        ctx.fillRect(sx, floor - tall, 1, tall)
      }
      for (let i = 0; i < 5; i++) {
        const f = (t * 2.2 + i / 5) % 1
        const dir = i % 2 ? 1 : -1
        ctx.fillStyle = "#d8f4ff"
        ctx.fillRect(Math.round(end.cx + dir * (end.half + f * 12)), Math.round(floor - 2 - Math.sin(f * Math.PI) * 8), 1, 1)
      }
    }
  },

  drawGlazeBeam(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.bossPattern !== 4 || this.wave !== "boss" || this.bossAct !== "glaze" || this.glazeX < 0) return
    const mouth = Math.round(this.bossY) + 14
    const top = clamp(mouth, 28, 90)
    const x = Math.round(this.glazeX)
    const blink = Math.floor(this.time * 12) % 2 === 0
    ctx.fillStyle = "#061018"
    ctx.fillRect(x - 3, top, 7, H - 18 - top)
    ctx.fillStyle = "#3ad4ff"
    ctx.fillRect(x - 2, top, 5, H - 18 - top)
    ctx.fillStyle = blink ? "#f4fcff" : "#d8f4ff"
    ctx.fillRect(x - 1, top, 3, H - 18 - top)
  },

  drawWingBeam(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.stage !== 5 || this.wave !== "boss" || this.bossAct !== "beam" || this.wingBeam < 0) return
    const top = Math.round(this.bossY) + 22
    const x = Math.round(this.wingBeam)
    const tall = H - 22 - top
    if (!this.wingBeamHot) {
      // While it charges: a dotted line where it will fire, flickering faster.
      const dash = Math.floor(this.time * 14) % 2 === 0
      ctx.fillStyle = dash ? "#ffb024" : "#6a2808"
      for (let y = top; y < top + tall; y += 4) ctx.fillRect(x, y, 1, 2)
      return
    }
    // The lance: a thick beam with a soft glow, a dark edge, a hot core, and
    // a splash of sparks where it strikes the floor.
    const wob = Math.floor(this.time * 20) % 2
    ctx.save()
    ctx.globalCompositeOperation = "lighter"
    ctx.fillStyle = "rgba(255, 90, 20, 0.25)"
    ctx.fillRect(x - 6, top, 13, tall)
    ctx.restore()
    ctx.fillStyle = "#6a1808"
    ctx.fillRect(x - 3 - wob, top, 7 + wob * 2, tall)
    ctx.fillStyle = "#ff5a12"
    ctx.fillRect(x - 2, top, 5, tall)
    ctx.fillStyle = "#ffb024"
    ctx.fillRect(x - 1, top, 3, tall)
    ctx.fillStyle = Math.floor(this.time * 16) % 2 === 0 ? "#fff6d2" : "#ffe27a"
    ctx.fillRect(x, top, 1, tall)
    const floor = top + tall
    this.phoenixGlow(ctx, x, floor, 10, 0.7, true)
    for (let i = 0; i < 6; i++) {
      const a = Math.PI + (i / 5) * Math.PI + Math.sin(this.time * 30 + i) * 0.2
      const d = 3 + ((this.time * 40 + i * 7) % 6)
      ctx.fillStyle = i % 2 ? "#fff6d2" : "#ffb024"
      ctx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(floor + Math.sin(a) * d * 0.5), 1, 1)
    }
  },

  drawIceShard(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, vx: number): void {
    const px = Math.round(x)
    const py = Math.round(y)
    const lean = vx < -6 ? -1 : vx > 6 ? 1 : 0
    const ox = px + lean
    const bits: [number, number, string][] = [
      [0, -5, "#f4fcff"],
      [-1, -4, "#1d4e9c"],
      [0, -4, "#d8f4ff"],
      [1, -4, "#7ee8ff"],
      [-1, -3, "#16306a"],
      [0, -3, "#f4fcff"],
      [1, -3, "#d8f4ff"],
      [-2, -2, "#1d4e9c"],
      [-1, -2, "#7ee8ff"],
      [0, -2, "#d8f4ff"],
      [1, -2, "#f4fcff"],
      [-1, -1, "#16306a"],
      [0, -1, "#f4fcff"],
      [1, -1, "#7ee8ff"],
      [-1, 0, "#7ee8ff"],
      [0, 0, "#d8f4ff"],
      [1, 0, "#1d4e9c"],
      [0, 1, "#d8f4ff"],
      [1, 1, "#16306a"],
      [-1, 2, "#1d4e9c"],
      [0, 2, "#7ee8ff"],
      [0, 3, "#d8f4ff"],
      [0, 4, "#f4fcff"],
    ]
    for (const [dx, dy, color] of bits) {
      ctx.fillStyle = color
      ctx.fillRect(ox + dx, py + dy, 1, 1)
    }
  },

  drawCrystalShard(this: Game, ctx: CanvasRenderingContext2D, b: Bullet): void {
    const spin = b.arc + this.time * 0.9
    const c = Math.cos(spin)
    const s = Math.sin(spin)
    const hot = "#f4fcff"
    const pale = "#d8f4ff"
    const ice = "#7ee8ff"
    const edge = "#1d4e9c"
    const deep = "#16306a"
    const shapes: [number, number, string][][] = [
      [
        [0, -4, hot],
        [0, -3, pale],
        [-1, -2, edge],
        [0, -2, hot],
        [1, -2, ice],
        [-1, -1, deep],
        [0, -1, pale],
        [1, 0, edge],
        [0, 0, ice],
        [-1, 1, pale],
        [0, 1, hot],
        [1, 2, deep],
        [0, 2, ice],
        [-1, 3, edge],
        [0, 4, pale],
      ],
      [
        [0, -4, pale],
        [1, -3, hot],
        [0, -3, ice],
        [-1, -2, deep],
        [0, -2, pale],
        [1, -1, ice],
        [0, -1, hot],
        [-1, 0, edge],
        [0, 0, pale],
        [1, 1, deep],
        [0, 1, ice],
        [-1, 2, ice],
        [0, 3, pale],
        [1, 3, edge],
        [0, 4, deep],
      ],
      [
        [-1, -3, edge],
        [0, -4, hot],
        [0, -3, pale],
        [1, -2, ice],
        [0, -2, hot],
        [-1, -1, deep],
        [0, -1, ice],
        [1, 0, pale],
        [0, 0, pale],
        [-1, 1, edge],
        [0, 2, ice],
        [1, 2, deep],
        [0, 3, pale],
        [-1, 4, edge],
      ],
    ]
    const shape = shapes[Math.abs(b.wide) % shapes.length] ?? shapes[0]!
    for (const [lx, ly, color] of shape) {
      const rx = Math.round(b.x + lx * c - ly * s)
      const ry = Math.round(b.y + lx * s + ly * c)
      ctx.fillStyle = color
      ctx.fillRect(rx, ry, 1, 1)
    }
    if (Math.floor(this.time * 12 + b.wide) % 2 === 0) {
      const rx = Math.round(b.x + 2 * c)
      const ry = Math.round(b.y + 2 * s)
      ctx.fillStyle = "#d8f4ff"
      ctx.fillRect(rx, ry, 1, 1)
    }
  },

  drawSurge(this: Game, ctx: CanvasRenderingContext2D, b: Bullet): void {
    const dir = b.vx < 0 ? -1 : 1
    const tick = Math.floor(this.time * 10)
    const cols = this.surgeCols(b)
    cols.forEach((col, i) => {
      const h = col.base - col.top
      const along = i / Math.max(1, cols.length - 1)
      ctx.fillStyle = "#16306a"
      ctx.fillRect(col.x, col.top + 2, 2, Math.max(1, h - 2))
      ctx.fillStyle = along > 0.5 ? "#2f5fd0" : "#1d4e9c"
      ctx.fillRect(col.x, col.top + 1, 1, Math.max(1, h - 1))
      ctx.fillStyle = "#7ee8ff"
      ctx.fillRect(col.x, col.top, 1, Math.max(2, h >> 1))
      if (h >= 12) {
        ctx.fillStyle = "#f4fcff"
        ctx.fillRect(col.x, col.top, 1, 2)
        ctx.fillRect(col.x + dir, col.top + 1, 1, 1)
      } else if (h >= 8) {
        ctx.fillStyle = "#d8f4ff"
        ctx.fillRect(col.x, col.top, 1, 1)
      }
      if (i % 3 === 1) {
        ctx.fillStyle = "#041028"
        ctx.fillRect(col.x, col.top + 3, 1, 1)
      }
    })
    const lead = cols[cols.length - 1]
    const tail = cols[0]
    if (lead && tail) {
      ctx.fillStyle = tick % 2 === 0 ? "#d8f4ff" : "#7ee8ff"
      ctx.fillRect(tail.x - dir * 3, tail.base - 3, 1, 1)
      ctx.fillRect(tail.x - dir * 5, tail.base - 7, 1, 1)
      ctx.fillStyle = "#2f5fd0"
      ctx.fillRect(tail.x - dir * 2, tail.base - 1, 1, 2)
      ctx.fillStyle = "#f4fcff"
      ctx.fillRect(lead.x + dir, lead.top + 2, 1, 1)
    }
  },

  drawGlacierSpike(this: Game, ctx: CanvasRenderingContext2D, b: Bullet): void {
    const rock = Math.sin(this.time * 1.4 + b.arc) * 0.18
    const c = Math.cos(rock)
    const s = Math.sin(rock)
    const hot = "#f4fcff"
    const pale = "#d8f4ff"
    const ice = "#7ee8ff"
    const edge = "#1d4e9c"
    const deep = "#16306a"
    const shapes: [number, number, string][][] = [
      [
        [0, -6, pale],
        [-1, -5, edge],
        [0, -5, hot],
        [1, -5, ice],
        [-2, -3, deep],
        [-1, -3, ice],
        [0, -3, pale],
        [1, -3, hot],
        [2, -3, edge],
        [-2, -1, edge],
        [0, -1, hot],
        [1, -1, pale],
        [2, 0, deep],
        [-1, 1, ice],
        [0, 1, pale],
        [1, 2, edge],
        [-1, 3, deep],
        [0, 4, ice],
        [0, 6, hot],
        [0, 8, pale],
      ],
      [
        [0, -6, hot],
        [1, -5, pale],
        [0, -4, ice],
        [-1, -4, deep],
        [-2, -2, edge],
        [-1, -2, pale],
        [0, -2, hot],
        [1, -2, ice],
        [2, -1, deep],
        [-1, 0, edge],
        [0, 0, pale],
        [1, 1, ice],
        [-2, 2, deep],
        [0, 3, hot],
        [1, 4, edge],
        [0, 6, ice],
        [-1, 7, deep],
        [0, 8, pale],
      ],
    ]
    const shape = shapes[Math.abs(b.wide) % shapes.length] ?? shapes[0]!
    for (const [lx, ly, color] of shape) {
      const rx = Math.round(b.x + lx * c - ly * s)
      const ry = Math.round(b.y + lx * s + ly * c)
      ctx.fillStyle = color
      ctx.fillRect(rx, ry, 1, 1)
    }
  },

  drawDreadnought(
    this: Game,
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    o: { open: boolean; hurt: boolean; attack: boolean; gap: number; shatter?: number; wear?: number; bay?: number },
  ): void {
    const t = this.time
    const shatter = o.shatter ?? 0
    const wear = o.wear ?? 0
    const bay = o.bay ?? 0
    const flex = Math.round(Math.sin(t * 1.3) * (shatter > 0 ? 0 : 1))
    const turretL = Math.round(Math.sin(t * 2.2))
    const pulse = 0.5 + 0.5 * Math.sin(t * (o.attack ? 9 : 3.4))
    const hot = o.attack || o.gap > 0.35 || pulse > 0.7
    const cx = Math.round(x)
    const cy = Math.round(y)
    const split = Math.round(shatter * 16)
    const px = (dx: number, dy: number, w: number, h: number, color: string) => {
      if (w <= 0 || h <= 0) return
      const py = cy + dy
      if (py + h < 16 || py > H - 8) return
      const top = Math.max(py, 16)
      const cut = top - py
      ctx.fillStyle = color
      ctx.fillRect(cx + dx, top, w, h - cut)
    }
    const hull = "#1a2230"
    const plate = "#2c3848"
    const edge = "#8e98a8"
    const belly = "#10141c"
    const flickL = Math.floor(t * 13) % 3
    const flickR = Math.floor(t * 17 + 1) % 3
    const flameL = 3 + (flickL === 0 ? 2 : 0) + (o.attack ? 1 : 0)
    const flameR = 3 + (flickR === 0 ? 2 : 0) + (o.attack ? 1 : 0)
    px(-8, -22 - flameL, 5, flameL, flickL === 0 ? "#fff6d2" : "#ff7a18")
    px(3, -22 - flameR, 5, flameR, flickR === 0 ? "#fff6d2" : "#ff5a12")
    px(-8, -20, 5, 4, "#0c1016")
    px(3, -20, 5, 4, "#0c1016")
    px(-7, -20, 3, 2, o.attack || hot ? "#fff6d2" : "#ff5a12")
    px(4, -20, 3, 2, o.attack || hot ? "#fff6d2" : "#ffb024")

    const profile: Array<[number, number]> = [
      [-16, 7],
      [-14, 14],
      [-12, 24],
      [-10, 36],
      [-8, 48],
      [-6, 54],
      [-4, 46],
      [-2, 36],
      [0, 28],
      [2, 22],
      [4, 16],
      [6, 12],
      [8, 9],
      [10, 7],
      [12, 5],
      [14, 3],
      [16, 2],
    ]
    for (const [dy0, half] of profile) {
      const outer = half > 28
      const dy = dy0
      const reach = half + (outer ? split : 0)
      const hooked = half >= 46
      const body = hooked ? reach - 8 : reach
      px(-body, dy, body * 2, 3, outer ? hull : plate)
      const inner = Math.max(3, body - 5)
      px(-inner, dy, inner * 2, 2, belly)
      px(-body, dy + 1, 3, 1, edge)
      px(body - 3, dy + 1, 3, 1, edge)
      if (hooked) {
        px(-(reach + 4), dy - 3, 8, 3, hull)
        px(reach - 4, dy - 3, 8, 3, hull)
        px(-(reach + 4), dy - 3, 2, 2, "#8a2030")
        px(reach + 2, dy - 3, 2, 2, "#8a2030")
      }
    }
    px(-1, -8, 2, 18, "#0c1016")
    px(-4, 12, 8, 3, plate)
    px(-2, 14, 4, 3, hull)
    px(-1, 16, 2, 3, o.attack || hot ? "#fff6d2" : "#ff5a12")

    const slide = Math.round((o.open ? Math.max(o.gap, 0.35) : o.gap) * 6)
    const core = o.gap > 0.5 || o.open ? "#fff6d2" : hot ? "#ffb024" : "#ff5a12"
    px(-6, -3, 12, 10, "#07090c")
    px(-4, -1, 8, 6, "#c04018")
    px(-3, 0, 6, 4, core)
    px(-1, 1, 2, 2, "#fff6d2")
    if (slide < 6) {
      px(-10 - slide, -4, 5, 11, plate)
      px(-10 - slide, -4, 5, 1, edge)
      px(5 + slide, -4, 5, 11, plate)
      px(5 + slide, -4, 5, 1, edge)
    }

    const aim = o.attack ? turretL : 0
    px(-3, 6, 6, 4, plate)
    px(-1 + aim, 9, 2, 4, hot ? "#fff6d2" : "#8a2030")
    px(-34 - split, -5 + flex, 8, 4, plate)
    px(-32 - split + aim, -2 + flex, 3, 5, hot ? "#fff6d2" : "#8a2030")
    px(26 + split, -5 + flex, 8, 4, plate)
    px(29 + split - aim, -2 + flex, 3, 5, hot ? "#fff6d2" : "#8a2030")

    // The fighter bays, either side of the core: doors slide apart to show a
    // glowing hangar, with a red warning light blinking.
    for (const side of [-1, 1]) {
      const bx = side * BAY_X - 4
      const open = Math.round(bay * 3)
      px(bx, BAY_Y, 8, 4, "#07090c")
      if (open > 0) {
        px(bx + 1, BAY_Y + 1, 6, 2, Math.floor(t * 12) % 2 ? "#ff5a12" : "#ffb024")
        px(bx + 3, BAY_Y + 1, 2, 1, "#fff6d2")
      }
      px(bx - open, BAY_Y, 4, 4, plate)
      px(bx + 4 + open, BAY_Y, 4, 4, plate)
      px(bx - open, BAY_Y, 4, 1, edge)
      px(bx + 4 + open, BAY_Y, 4, 1, edge)
      if (bay > 0 && Math.floor(t * 6) % 2 === 0) px(bx + 3, BAY_Y - 2, 2, 1, "#ff3030")
    }

    // Battle damage: as it weakens, cracks open in its hull, glowing inside,
    // with flames licking out of them and sparks spitting.
    for (const w of VOIDWING_WOUNDS) {
      if (wear < w.at) continue
      const flick = Math.floor(t * 14 + w.x) % 3
      px(w.x - 3, w.y, 2, 1, "#05060a")
      px(w.x - 1, w.y + 1, 2, 1, "#05060a")
      px(w.x + 1, w.y, 2, 1, "#05060a")
      px(w.x + 3, w.y - 1, 2, 1, "#05060a")
      px(w.x - 1, w.y, 2, 1, flick === 0 ? "#fff6d2" : "#ff7a18")
      px(w.x + 2, w.y - 1, 1, 1, "#ffb024")
      const lick = 1 + ((Math.floor(t * 10 + w.y) % 3) === 0 ? 2 : 1)
      px(w.x, w.y - lick, 1, lick, flick === 1 ? "#ffd24a" : "#ff5a12")
      if (Math.floor(t * 9 + w.x * 0.3) % 5 === 0) px(w.x + 2 + flick, w.y - 2 - flick, 1, 1, "#fff6d2")
    }

    if (o.hurt) {
      const s = Math.floor(t * 18) % 2
      px(-8 + s, -2, 2, 2, "#f4f4f4")
      px(6, 2 + s, 2, 2, "#fff6d2")
      px(-40 - s, -8, 2, 2, "#ffb024")
      px(38, -8, 2, 2, "#ff5a12")
    }
    if (shatter > 0.2) {
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2 + t * 2
        const dist = 12 + shatter * 30
        ctx.fillStyle = i % 2 === 0 ? "#ffb024" : "#fff6d2"
        ctx.fillRect(cx + Math.round(Math.cos(ang) * dist), cy + Math.round(Math.sin(ang) * dist * 0.45), 2, 2)
      }
      if (shatter > 0.6) {
        ctx.fillStyle = Math.floor(t * 14) % 2 === 0 ? "#fff6d2" : "#ff5a12"
        ctx.fillRect(cx - 6, cy - 2, 12, 8)
      }
    }
  },

  drawVoid(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, open: boolean, hurt: boolean, attack: boolean, emerge = false, wear = 0): void {
    const spr = hurt && this.voidFlash ? this.voidFlash : this.voidCore
    const hover = emerge ? 0 : Math.round(Math.sin(this.time * 1.3))
    const ox = Math.round(x)
    const oy = emerge ? Math.round(y) : Math.max(74, Math.round(y) + hover)
    const t = this.time
    const jitter = hurt ? (Math.floor(t * 24) % 2 === 0 ? 2 : -2) : 0
    const put = (px: number, py: number, color: string) => {
      if (py < 17 || py > 168 || px < 2 || px > 157) return
      ctx.fillStyle = color
      ctx.fillRect(px, py, 1, 1)
    }
    const rock = (px: number, py: number, kind: number) => {
      const body = "#1a1024"
      const edge = "#3a2850"
      const chip = kind === 1 ? "#4a6080" : "#2a1840"
      if (kind === 0) {
        put(px + 1, py, edge); put(px + 2, py, body); put(px + 3, py, body); put(px + 4, py, edge)
        put(px, py + 1, edge); put(px + 1, py + 1, body); put(px + 2, py + 1, chip); put(px + 3, py + 1, body); put(px + 4, py + 1, body); put(px + 5, py + 1, edge)
        put(px + 1, py + 2, body); put(px + 2, py + 2, body); put(px + 3, py + 2, edge); put(px + 4, py + 2, body)
        put(px + 2, py + 3, edge); put(px + 3, py + 3, body)
      } else if (kind === 1) {
        put(px + 2, py, edge); put(px + 3, py, body)
        put(px + 1, py + 1, body); put(px + 2, py + 1, body); put(px + 3, py + 1, chip); put(px + 4, py + 1, edge)
        put(px, py + 2, edge); put(px + 1, py + 2, body); put(px + 2, py + 2, body); put(px + 3, py + 2, body)
        put(px + 1, py + 3, edge); put(px + 2, py + 3, body); put(px + 3, py + 3, edge)
      } else {
        put(px, py, edge); put(px + 1, py, body); put(px + 2, py, body); put(px + 3, py, chip); put(px + 4, py, body); put(px + 5, py, edge)
        put(px + 1, py + 1, edge); put(px + 2, py + 1, body); put(px + 3, py + 1, body); put(px + 4, py + 1, edge)
        put(px + 2, py + 2, body); put(px + 3, py + 2, edge)
      }
    }
    for (let n = 0; n < 4; n++) {
      const base = n * 1.55 + 0.4
      // Its tentacles wither as it weakens.
      const reach = (attack ? 8 : 6) - (hurt ? 2 : 0) - Math.round(wear * 3)
      let px = ox + Math.round(Math.cos(base) * 30)
      let py = oy + Math.round(Math.sin(base) * 24)
      for (let i = 0; i < reach; i++) {
        const wag = Math.round(Math.sin(t * 1.35 + n * 1.2 + i * 0.5) * (hurt ? 1 : 3))
        px += Math.round(Math.cos(base) * 4) + wag
        py += Math.round(Math.sin(base) * 3) + (n % 2 === 0 ? 1 : 0)
        const span = i < 3 ? 3 : i < 6 ? 2 : 1
        for (let w = 0; w < span; w++) {
          put(px + w, py, "#240818")
          put(px + w, py + 1, "#6a1048")
        }
        put(px, py, i > reach - 3 ? "#6a2860" : "#3a1840")
        put(px + span, py, "#4a2050")
      }
    }
    for (let i = 0; i < 16; i++) {
      if (i % 4 === 0) continue
      const ang = (i / 16) * Math.PI * 2 + t * 0.18
      const rr = 50 + Math.round(Math.sin(ang * 2 + t) * 2)
      put(Math.round(ox + Math.cos(ang) * rr), Math.round(oy + Math.sin(ang) * rr * 0.72), i % 2 === 0 ? "#2a1840" : "#243048")
    }
    // Its orbiting rocks: thrown ones are gone for a while and fade back in,
    // and they crumble away one by one as it weakens.
    for (let i = 0; i < VOID_ROCKS.length; i++) {
      const p = this.voidRockAt(i, ox, oy)
      if (!p) continue
      if (p.fade < 1 && Math.floor(t * 12) % 2 === 0 && p.fade < 0.6) continue
      rock(Math.round(p.x) + jitter, Math.round(p.y), p.k)
    }
    ctx.save()
    ctx.imageSmoothingEnabled = false
    if (spr) ctx.drawImage(spr, ox - Math.round(spr.width / 2), oy - Math.round(spr.height / 2))
    const glance = this.vdLook ?? (this.voidGaze >= 0 ? 0 : this.player.x < x - 10 ? -3 : this.player.x > x + 10 ? 3 : 0)
    const ex = ox - 4
    const ey = oy - 12
    const cycle = t % 3.1
    let closed = 0
    if (this.vdLid >= 0) closed = this.vdLid
    else if (this.voidGaze < 0 && cycle > 2.35 && this.time > this.vdStare && this.vdRage < 0 && this.vdConsume < 0) {
      const u = (cycle - 2.35) / 0.75
      const ease = (p: number) => p * p * (3 - 2 * p)
      if (u < 0.34) closed = ease(u / 0.34)
      else if (u < 0.52) closed = 1
      else closed = 1 - ease((u - 0.52) / 0.48)
    }
    const sleepy = this.vdLid >= 0
    if (closed > 0.02) {
      const rx = 22
      const ry = 20
      const drop = closed * (ry * 2 + 2)
      for (let dy = -ry; dy <= ry; dy++) {
        for (let dx = -rx; dx <= rx; dx++) {
          const nx = dx / rx
          const ny = dy / ry
          if (nx * nx + ny * ny > 1) continue
          const topEdge = -ry + drop + 3 * (1 - nx * nx)
          const botEdge = ry - drop * 0.22 - 2 * (1 - nx * nx)
          if (dy <= topEdge) {
            const dist = topEdge - dy
            // Asleep (before it wakes) its lid is dark and veined; a blink is pale.
            if (sleepy) ctx.fillStyle = dist < 1.1 ? "#0a0410" : dist < 2.2 ? "#c03a8a" : (dx * 3 + dy * 5) % 11 === 0 ? "#7a2468" : dy < -4 ? "#3a1848" : "#4a2058"
            else ctx.fillStyle = dist < 1.1 ? "#1a0814" : dist < 2.2 ? "#ff7ac4" : dy < -4 ? "#d090e4" : "#e8a8e4"
          } else if (closed > 0.2 && dy >= botEdge) {
            ctx.fillStyle = dy - botEdge < 1.2 ? "#ff6ab8" : "#c04098"
          } else continue
          const px = ex + dx
          const py = ey + dy
          if (py < 17 || py > 168 || px < 2 || px > 157) continue
          // While it rises it is drawn shrunk, so overlap the pixels to leave no gaps.
          ctx.fillRect(px, py, emerge ? 2 : 1, emerge ? 2 : 1)
        }
      }
    }
    if (open && closed < 0.4) {
      const pulse = Math.floor(t * 8) % 2 === 0
      for (let i = 0; i < 12; i++) {
        const ang = (i / 12) * Math.PI * 2
        put(ex + Math.round(Math.cos(ang) * 4), ey + Math.round(Math.sin(ang) * 3), pulse ? "#f4ffff" : "#9af6ff")
        put(ex + Math.round(Math.cos(ang) * 7), ey + Math.round(Math.sin(ang) * 5), "#3ad4ff")
      }
    }
    if (closed < 0.42) {
      ctx.fillStyle = "#5a38c8"
      ctx.fillRect(ox - 7, oy - 16, 6, 5)
      ctx.fillStyle = "#3ad4ff"
      ctx.fillRect(ox - 6, oy - 15, 4, 3)
      const px = ox - 4 + glance
      const py = oy - 14
      ctx.fillStyle = "#080414"
      ctx.fillRect(px - 1, py - 1, 3, 4)
      ctx.fillStyle = open || this.voidGazeHot ? "#f4f8ff" : "#d8f4ff"
      ctx.fillRect(px - 1, py - 1, 1, 1)
    }
    // Battle damage: the eye turns bloodshot, and cracks open across it.
    if (wear > 0.12 && !emerge) {
      const veins = Math.min(9, Math.floor(wear * 10))
      for (let v = 0; v < veins; v++) {
        const a = v * 2.2 + 0.6
        let vx = ex + Math.cos(a) * 20
        let vy = ey + Math.sin(a) * 18
        for (let s = 0; s < 7; s++) {
          vx += -Math.cos(a) * 1.6 + Math.sin(s * 1.7 + v) * 0.9
          vy += -Math.sin(a) * 1.5 + Math.cos(s * 1.3 + v) * 0.9
          put(Math.round(vx), Math.round(vy), s < 3 ? "#801028" : "#c02040")
        }
      }
      if (wear > 0.5) {
        const glow = Math.floor(t * 10) % 2 ? "#ff7ac4" : "#7af6ff"
        const cracks: [number, number][][] = [
          [[-14, -9], [-11, -7], [-9, -8], [-6, -5]],
          [[12, 6], [9, 4], [8, 7], [5, 5]],
          [[8, -13], [6, -10], [7, -8]],
        ]
        cracks.slice(0, wear > 0.75 ? 3 : 2).forEach((line) => {
          for (const [cx, cy] of line) {
            put(ex + cx, ey + cy, "#0a0410")
            put(ex + cx + 1, ey + cy, glow)
          }
        })
      }
    }
    if (this.voidGaze >= 0) this.drawEyeLaser(ctx, ox, oy)
    ctx.restore()
  },

  eyePupil(this: Game, ox: number, oy: number): { x: number; y: number } {
    const spr = this.voidCore
    const left = ox - Math.round((spr?.width ?? 84) / 2)
    const top = oy - Math.round((spr?.height ?? 85) / 2)
    return { x: left + 39, y: top + 35 }
  },

  drawEyeLaser(this: Game, ctx: CanvasRenderingContext2D, ox: number, oy: number): void {
    if (this.voidGaze < 0 || this.bossActDur <= 0) return
    const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
    const phase = this.voidGazeHot ? "fire" : k >= 0.78 ? "collapse" : "charge"
    const pupil = this.eyePupil(ox, oy)
    const t = this.time
    const charge = phase === "charge" ? clamp((k - 0.22) / 0.28, 0, 1) : 1
    const fade = phase === "collapse" ? clamp(1 - (k - 0.78) / 0.18, 0, 1) : 1
    const pix = (x: number, y: number, color: string) => {
      const px = Math.round(x)
      const py = Math.round(y)
      if (py < 16 || py > H - 12 || px < 2 || px > W - 3) return
      ctx.fillStyle = color
      ctx.fillRect(px, py, 1, 1)
    }
    const glow = phase === "fire" ? 8 : 3 + Math.round(charge * 3)
    for (let dy = -glow; dy <= glow; dy++) {
      const span = Math.round(Math.sqrt(Math.max(0, glow * glow - dy * dy)))
      if (span < 2) continue
      pix(pupil.x - span, pupil.y + dy, dy % 2 === 0 ? "#d070ff" : "#c060ff")
      pix(pupil.x + span, pupil.y + dy, dy % 2 === 0 ? "#f4ffff" : "#a040ff")
    }
    for (let i = 0; i < 5; i++) {
      const a = t * (phase === "fire" ? 12 : 7) + i
      const rad = 2 + (i % 2) + charge
      pix(pupil.x + Math.cos(a) * rad, pupil.y + Math.sin(a) * rad, i % 2 === 0 ? "#ffffff" : "#e8a8ff")
    }
    pix(pupil.x, pupil.y, "#ffffff")
    pix(pupil.x - 1, pupil.y, "#f4ffff")
    pix(pupil.x + 1, pupil.y, "#f4ffff")
    if (phase === "charge") return
    const y0 = pupil.y
    const y1 = H - 18
    const span = Math.max(1, y1 - y0)
    const yEnd = Math.round(y0 + span * fade)
    const x = Math.round(pupil.x)
    const pulse = Math.floor(t * 24)
    for (let y = y0; y <= yEnd; y++) {
      const hot = (y + pulse) % 10 < 3
      ctx.fillStyle = (y + pulse) % 3 === 0 ? "#2a0848" : "#100820"
      ctx.fillRect(x - 7, y, 1, 1)
      ctx.fillRect(x + 7, y, 1, 1)
      ctx.fillStyle = hot ? "#d070ff" : "#3a1060"
      ctx.fillRect(x - 6, y, 1, 1)
      ctx.fillRect(x + 6, y, 1, 1)
      ctx.fillStyle = hot ? "#e8a8ff" : "#4a1870"
      ctx.fillRect(x - 5, y, 1, 1)
      ctx.fillRect(x + 5, y, 1, 1)
      ctx.fillStyle = hot ? "#ffffff" : "#d070ff"
      ctx.fillRect(x - 4, y, 2, 1)
      ctx.fillRect(x + 3, y, 2, 1)
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(x - 2, y, 5, 1)
      if ((y + pulse) % 11 === 0) {
        let ax = x + 6
        let bx = x - 6
        for (let s = 0; s < 5; s++) {
          const jag = s % 2 === 0 ? 1 : 0
          pix(ax + jag, y + s, s < 2 ? "#ffffff" : "#d070ff")
          pix(bx - jag, y + s, s < 2 ? "#e8a8ff" : "#c060ff")
          ax += 1
          bx -= 1
        }
      }
    }
    if (phase === "fire") {
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(x - 4, y1 - 2, 9, 3)
      ctx.fillStyle = "#d070ff"
      ctx.fillRect(x - 8, y1 + 1, 17, 1)
      ctx.fillStyle = "#c060ff"
      ctx.fillRect(x - 12, y1 + 2, 5, 1)
      ctx.fillRect(x + 8, y1 + 2, 5, 1)
      pix(x - 10, y1 - 4, "#ffffff")
      pix(x + 10, y1 - 3, "#d070ff")
      pix(x - 6, y1 - 6, "#e8a8ff")
      pix(x + 7, y1 - 5, "#ffffff")
    }
  },

  drawEvilClone(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, hurt: boolean, attack: boolean, side: number, wear = 0): void {
    const spr = hurt && this.cloneFlash ? this.cloneFlash : this.clone
    const hover = Math.round(Math.sin(this.time * 1.7))
    const mirror = clamp(-this.vx / 160, -1, 1)
    const tilt = clamp(side * (this.bossPose === "move" ? 1 : 0.25) + mirror * 0.45, -1, 1)
    const flick = Math.floor(this.time * 14) % 3
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 4)
    if (!spr) return
    const dx = Math.round(x - spr.width / 2 + tilt * 2)
    let dy = Math.round(y - 24) + hover
    if (dy < 18) dy = 18
    ctx.save()
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(spr, dx, dy)
    if (!hurt && !this.ccFake) this.drawCloneWounds(ctx, dx, dy, wear)
    // Its eye: the real one burns red with a glow; a fake's is dull.
    if (this.ccFake) {
      ctx.fillStyle = "#6a3040"
      ctx.fillRect(dx + 26, dy + 24, 1, 1)
    } else {
      const eye = attack || pulse > 0.6 ? "#fff0e0" : "#ff4040"
      ctx.fillStyle = "rgba(255, 64, 64, 0.35)"
      ctx.fillRect(dx + 24, dy + 22, 5, 5)
      ctx.fillStyle = eye
      ctx.fillRect(dx + 26, dy + 24, 1, 1)
      if (attack) ctx.fillRect(dx + 25, dy + 25, 2, 1)
    }
    // Its engines; as it weakens the left one sputters.
    const sputter = wear > 0.6 && Math.floor(this.time * 9) % 3 !== 0
    for (const ex of [dx + 16, dx + 32]) {
      if (sputter && ex === dx + 16) continue
      const len = 2 + flick + (this.bossPose === "move" ? 2 : 0)
      ctx.fillStyle = "#ff3818"
      ctx.fillRect(ex, dy + 4 - len, 3, len)
      ctx.fillStyle = flick === 0 ? "#fff0e0" : "#ffb020"
      ctx.fillRect(ex + 1, dy + 4 - len, 1, Math.max(1, len - 1))
    }
    if (hurt) {
      ctx.fillStyle = "#fff0e0"
      ctx.fillRect(dx + 8, dy + 16, 2, 1)
      ctx.fillRect(dx + 40, dy + 18, 2, 1)
      ctx.fillRect(dx + 24, dy + 36, 1, 1)
    }
    ctx.restore()
  },

  drawBroodQueen(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, open: boolean, hurt: boolean, attack: boolean, wear = 0): void {
    const spr = hurt && this.queenFlash ? this.queenFlash : this.queen
    if (!spr) {
      paintBroodQueen(ctx, this.time, x, y, { open, hurt, attack })
      return
    }
    const hover = this.broodBirth ? 0 : Math.round(Math.sin(this.time * 1.6))
    const dx = Math.round(x - spr.width / 2)
    let dy = Math.round(y - 18) + hover
    if (!this.broodBirth && dy < 22) dy = 22
    const beat = this.time * (attack ? 5.5 : 2.6)
    const lift = Math.round(Math.sin(beat) * 9)
    const hind = Math.round(Math.sin(beat - 0.5) * 6)
    ctx.save()
    ctx.imageSmoothingEnabled = false
    const wing = (side: number, rootX: number, rootY: number, fullReach: number, tipLift: number, chord: number) => {
      // Her wings fray and tear as she weakens: shorter, with holes.
      const reach = Math.round((fullReach - Math.round(wear * fullReach * 0.18)) * this.bqUnfold)
      if (reach < 2) return
      for (let i = 0; i <= reach; i++) {
        const t = i / reach
        const wx = rootX + side * i
        if (wx < 4 || wx > 155) continue
        const width = Math.sin(Math.min(1, t / 0.8) * Math.PI)
        const half = t < 0.06 ? 1 : Math.max(2, Math.round(chord * width))
        const axis = rootY - Math.round(tipLift * t)
        const top = Math.max(16, axis - half)
        const bot = axis + half
        if (bot < 16) continue
        for (let yy = top; yy <= bot; yy++) {
          const edge = yy === top || yy === bot
          if (!edge && wear > 0.15 && ((i * 7 + yy * 13 + side * 5 + 400) % 29) < wear * 7 && i > 4) continue
          if (edge && i > reach - 3 && wear > 0.4 && (i + yy) % 2 === 0) continue
          ctx.fillStyle = edge ? (yy === top ? "#7a5098" : "#100814") : (i + yy) % 4 === 0 ? "#1a1028" : "#3a2060"
          ctx.fillRect(wx, yy, 1, 1)
        }
        if (i % 9 === 0) {
          ctx.fillStyle = "#140c22"
          ctx.fillRect(wx, top, 1, bot - top + 1)
        }
      }
    }
    wing(-1, dx + 22, dy + 34, 46, 6 + lift, 5)
    wing(1, dx + 50, dy + 34, 46, 6 + lift, 5)
    wing(-1, dx + 26, dy + 44, 28, 1 + hind, 3)
    wing(1, dx + 46, dy + 44, 28, 1 + hind, 3)
    ctx.drawImage(spr, dx, dy)
    if (!hurt) this.drawBroodWounds(ctx, dx, dy, wear)
    ctx.fillStyle = "#3ec8b0"
    ctx.fillRect(dx + 18, dy + 32, 3, 3)
    ctx.fillRect(dx + 51, dy + 32, 3, 3)
    const blinkAt = this.time % 3.6
    const lid = blinkAt > 3.42 ? 3 : blinkAt > 3.28 ? 1 : 0
    const glance = this.player.x < x - 10 ? -1 : this.player.x > x + 10 ? 1 : 0
    const eyes: [number, number][] = [
      [dx + 22, dy + 15],
      [dx + 45, dy + 15],
    ]
    for (const eye of eyes) {
      const ex = eye[0]
      const ey = eye[1]
      if (lid === 0) {
        // In her last phase her eyes burn red.
        const fury = wear >= 0.7
        ctx.fillStyle = fury ? (Math.floor(this.time * 8) % 2 === 0 ? "#ff4a6a" : "#ff9ab0") : "#f6fff8"
        ctx.fillRect(ex + 2 + glance, ey + 1, 1, 1)
        if (fury) {
          ctx.fillStyle = "#c02040"
          ctx.fillRect(ex + 1 + glance, ey + 1, 1, 1)
          ctx.fillRect(ex + 3 + glance, ey + 1, 1, 1)
        }
      } else {
        ctx.fillStyle = "#241430"
        ctx.fillRect(ex + 1, ey, 4, lid)
      }
    }
    const chew = attack ? 2 : Math.round((Math.sin(this.time * 2.2) + 1) * 0.5)
    ctx.fillStyle = "#1a4838"
    ctx.fillRect(dx + 27, dy + 22, 2, 3 + chew)
    ctx.fillRect(dx + 43, dy + 22, 2, 3 + chew)
    ctx.fillStyle = "#3ec8b0"
    ctx.fillRect(dx + 26, dy + 24 + chew, 2, 2)
    ctx.fillRect(dx + 44, dy + 24 + chew, 2, 2)
    if (open) {
      const cx = dx + 36
      const cy = dy + 40
      ctx.fillStyle = "#c8fff2"
      ctx.fillRect(cx - 3, cy - 2, 6, 5)
      ctx.fillStyle = "#f6fff8"
      ctx.fillRect(cx - 1, cy - 1, 2, 3)
    }
    if (this.bossAct === "acid" && this.bossWind > 0) {
      const swell = 1 + Math.floor((Math.sin(this.time * 12) + 1) * 2)
      ctx.fillStyle = "#14380c"
      ctx.fillRect(dx + 33, dy + 25, 6, swell + 2)
      ctx.fillStyle = "#6ec828"
      ctx.fillRect(dx + 34, dy + 26, 4, swell)
      ctx.fillStyle = "#d6ff62"
      ctx.fillRect(dx + 35, dy + 26, 2, 1)
      const drip = Math.floor(this.time * 16) % 8
      ctx.fillStyle = "#6ec828"
      ctx.fillRect(dx + 34, dy + 28 + drip, 1, 1)
      ctx.fillRect(dx + 37, dy + 28 + ((drip + 4) % 8), 1, 1)
    } else if (this.bossAct === "lay" && this.bossWind > 0) {
      // Her abdomen swells and an egg shows at its tip.
      const swell = Math.round((Math.sin(this.time * 10) + 1) * 1.5)
      ctx.fillStyle = "#0e2808"
      ctx.fillRect(dx + 32 - swell, dy + 70, 8 + swell * 2, 6)
      ctx.fillStyle = "#c8d8a0"
      ctx.fillRect(dx + 33 - swell, dy + 71, 6 + swell * 2, 4)
      ctx.fillStyle = "#e8f0c0"
      ctx.fillRect(dx + 34, dy + 71, 2, 2)
    } else if ((this.bossAct === "sting" || this.bossAct === "dive") && this.bossWind > 0) {
      const pull = Math.round(Math.sin(this.time * 14) * 2)
      ctx.fillStyle = "#2a0838"
      ctx.fillRect(dx + 30 + pull, dy + 70, 3, 2)
      ctx.fillRect(dx + 39 - pull, dy + 70, 3, 2)
      ctx.fillStyle = "#ff78e4"
      ctx.fillRect(dx + 35, dy + 74, 2, 4)
      ctx.fillStyle = "#ffd0f4"
      ctx.fillRect(dx + 35, dy + 77, 2, 1)
    } else if (this.bossAct === "swarm" && this.bossWind > 0) {
      const openP = 1 + Math.round(Math.sin(this.time * 8) + 1)
      ctx.fillStyle = "#1a1028"
      ctx.fillRect(dx + 30 - openP, dy + 62, 3, 4)
      ctx.fillRect(dx + 39 + openP, dy + 62, 3, 4)
      ctx.fillStyle = "#7ee8d8"
      ctx.fillRect(dx + 31 - openP, dy + 63, 1, 1)
      ctx.fillRect(dx + 40 + openP, dy + 63, 1, 1)
    }
    ctx.restore()
  },
}

export type DrawIceVoidBossesMethods = typeof drawIceVoidBossesMethods
