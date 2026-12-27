import type { Game } from "@/game/engine"
import { skinFor } from "@/game/enemy-skins"
import { drawText } from "@/game/font"
import type { EnvId } from "@/game/sectors"
import { H, W } from "./shared"

/* The title screen's cover, brought to life:
   - The formation parades the enemies of every world in turn, swapping
     with a warp flicker every few seconds, the world's name under it.
   - Now and then a bee peels out of the formation, loops and dives at the
     ship. The ship slides under some of them and fires; a hit bursts in that
     world's colours and the bee drops back into its place a little later.
   - The GALAXA logo glows softly and a shine sweeps across it.
   - Far off, behind the planet and the moon, the Phoenix's shadow drifts by
     with glowing eyes: a glimpse of what's waiting at the end.
   With reduced motion the formation still changes worlds (without the
   flicker) but nothing dives, fires, shines or drifts. */

const WORLDS: { env: EnvId; title: string }[] = [
  { env: "planets", title: "PLANETARY SYSTEM" },
  { env: "rocks", title: "BLACK HOLE" },
  { env: "war", title: "ATMOSPHERIC ENTRY" },
  { env: "grave", title: "INTO THE PLANET" },
  { env: "frost", title: "FROST SECTOR" },
  { env: "magma", title: "MAGMA RIFT" },
  { env: "sun", title: "SOLAR FURNACE" },
]

const WORLD_TIME = 6
const FLICKER = 0.45
const COLS = 4
const ROW_Y = [42, 54, 65]
const LABEL_Y = 74

// A diving bee's path, in seconds: the loop out of the formation, the dive
// past the ship, then the drop back in from the top.
const LOOP = 0.6
const DIVE = 1.8
const BACK = 0.9
// Where a doomed bee meets the shot, and how fast shots fly.
const MEET_Y = 88
const SHOT_SPEED = 190
const SHIP_REST = 108

// "doomed" divers are the ones the ship will shoot down; the rest get away.
// For those, where (hitX) and when (fireAt) the shot is fired are worked out
// as the dive starts, so the ship can slide over in time.
type Diver = { col: number; t0: number; x0: number; y0: number; side: number; tx: number; doomed: boolean; fired: boolean; hitX: number; fireAt: number }
type Shot = { x: number; y: number; target: Diver | null }
type Spark = { x: number; y: number; vx: number; vy: number; life: number; color: string }

type Cover = {
  last: number
  divers: Diver[]
  gone: Map<number, number>
  shots: Shot[]
  sparks: Spark[]
  nextDive: number
  nextShot: number
  // How far the ship has slid from its resting place to get under a bee.
  shipOff: number
}

const covers = new WeakMap<Game, Cover>()

function cover(g: Game): Cover {
  let c = covers.get(g)
  if (!c) {
    c = { last: g.time, divers: [], gone: new Map(), shots: [], sparks: [], nextDive: g.time + 2.5, nextShot: g.time + 1.5, shipOff: 0 }
    covers.set(g, c)
  }
  return c
}

// ---- The Phoenix's shadow ----

let shadowFrames: HTMLCanvasElement[] | null = null

// A swept-wing bird, worked out pixel by pixel: raised wings with notched
// feather tips, a slim body, a fanned tail, and a lighter rim along the top
// edge as if lit by the distant sun.
function bakeShadow(lift: number): HTMLCanvasElement {
  const wPx = 44
  const hPx = 22
  const c = document.createElement("canvas")
  c.width = wPx
  c.height = hPx
  const g = c.getContext("2d")
  if (!g) return c
  const solid = (x: number, y: number) => {
    const ax = Math.abs(x)
    if (ax <= 21) {
      const k = ax / 21
      const top = 10 - (8 - lift) * k ** 0.8
      const thick = 6 * (1 - k) + 1.5 + (Math.floor(ax / 3) % 2 === 0 && ax > 8 ? 1.5 : 0)
      if (y >= top && y <= top + thick) return true
    }
    if (ax <= 2 && y >= 5 && y <= 16) return true
    if (ax <= 1 && y >= 3 && y <= 5) return true
    if (y >= 15 && y <= 21 && ax <= (y - 14) * 1.3) return true
    return false
  }
  for (let y = 0; y < hPx; y++) {
    for (let x = 0; x < wPx; x++) {
      const bx = x - 22
      if (!solid(bx, y)) continue
      g.fillStyle = solid(bx, y - 1) ? "#10173a" : "#2a3a74"
      g.fillRect(x, y, 1, 1)
    }
  }
  return c
}

// A point on a bee's dive, s from 0 (out of its loop) to 1 (off the bottom).
function divePoint(d: Diver, s: number): { x: number; y: number } {
  const sx = d.x0 + d.side * 20
  return { x: sx + (d.tx - sx) * s + Math.sin(s * Math.PI * 2) * 12 * d.side, y: d.y0 + s * (H + 20 - d.y0) }
}

export const titleCoverMethods = {
  // The far-off Phoenix, drawn before the planet and moon so it passes
  // behind them.
  drawTitleShadow(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.reduced) return
    if (!shadowFrames) shadowFrames = [bakeShadow(0), bakeShadow(2.5)]
    const period = 38
    const u = (this.time % period) / 30
    if (u > 1) return
    const spr = shadowFrames[Math.floor(this.time * 1.6) % 2]
    if (!spr) return
    const scale = 2
    const w = spr.width * scale
    const h = spr.height * scale
    const x = Math.round(W + 40 - u * (W + 80 + w) + w / 2)
    const y = Math.round(100 + Math.sin(this.time * 0.45) * 5)
    ctx.save()
    ctx.imageSmoothingEnabled = false
    ctx.globalAlpha = Math.min(1, u * 6, (1 - u) * 6) * 0.7
    ctx.drawImage(spr, x - w / 2, y - h / 2, w, h)
    // Its eyes, slowly brightening and dimming.
    const glow = 0.55 + 0.45 * Math.sin(this.time * 2.2)
    ctx.globalAlpha *= glow
    ctx.fillStyle = "#ff5a1f"
    ctx.fillRect(x - 3, y - h / 2 + 7, 2, 2)
    ctx.fillRect(x + 1, y - h / 2 + 7, 2, 2)
    ctx.fillStyle = "#ffd27a"
    ctx.fillRect(x - 3, y - h / 2 + 7, 1, 1)
    ctx.fillRect(x + 1, y - h / 2 + 7, 1, 1)
    ctx.restore()
  },

  // Where the ship sits: its resting place, or slid over under a bee it
  // means to shoot down.
  titleShipX(this: Game, rest: number): number {
    const c = cover(this)
    if (this.reduced) return rest
    let want = 0
    const d = c.divers.find((v) => v.doomed && !v.fired)
    if (d) want = d.hitX - rest
    const dt = Math.max(0, Math.min(0.05, this.time - c.last))
    const step = 160 * dt
    c.shipOff += Math.max(-step, Math.min(step, want - c.shipOff))
    return rest + c.shipOff
  },

  // The formation, the divers, the ship's shots and the bursts.
  drawTitleCover(this: Game, ctx: CanvasRenderingContext2D, shipX: number, shipY: number): void {
    const c = cover(this)
    const now = this.time
    const dt = Math.max(0, Math.min(0.05, now - c.last))
    c.last = now

    const cycle = now / WORLD_TIME
    const idx = Math.floor(cycle) % WORLDS.length
    const into = (cycle % 1) * WORLD_TIME
    const world = WORLDS[idx]
    const prev = WORLDS[(idx + WORLDS.length - 1) % WORLDS.length]
    if (!world || !prev) return
    // During the swap, flick between the old and the new world's enemies.
    const flick = !this.reduced && into < FLICKER
    const showEnv = flick && Math.floor(into * 22) % 2 === 0 ? prev.env : world.env
    const skin = skinFor(showEnv)

    const drift = this.reduced ? 0 : Math.sin(now * 0.7) * 8
    const slotX = (col: number, row: number) => 35 + col * 30 + drift * (row === 1 ? -0.55 : 1)
    const frame = (col: number, row: number) => (this.reduced ? 0 : Math.floor(now * 5 + col * 0.6 + row * 0.4) % 2)
    const pick = (frames: HTMLCanvasElement[] | undefined, col: number, row: number) => frames?.[frame(col, row)] ?? frames?.[0]
    const spriteAt = (col: number, row: number): HTMLCanvasElement | undefined => {
      if (row === 0) return pick(skin?.boss, col, row) ?? this.sprites.boss
      if (row === 1) return pick(col % 2 ? skin?.blue : skin?.red, col, row) ?? (col % 2 ? this.sprites.blue : this.sprites.red)
      return pick(skin?.bee, col, row) ?? this.sprites.bee
    }
    const put = (spr: HTMLCanvasElement | undefined, x: number, y: number) => {
      if (!spr) return
      this.stamp(ctx, spr, Math.round(x - spr.width / 2), Math.round(y - spr.height / 2), spr.width, spr.height)
    }

    // New divers, and the ones that finished their run.
    if (!this.reduced && now >= c.nextDive && c.divers.length < 2) {
      const free = [0, 1, 2, 3].filter((col) => !c.divers.some((d) => d.col === col) && !c.gone.has(col))
      const col = free[Math.floor(Math.random() * free.length)]
      if (col !== undefined) {
        const d: Diver = { col, t0: now, x0: slotX(col, 2), y0: ROW_Y[2] ?? 65, side: col < 2 ? -1 : 1, tx: shipX + (Math.random() - 0.5) * 16, doomed: false, fired: false, hitX: 0, fireAt: 0 }
        const s = (MEET_Y - d.y0) / (H + 20 - d.y0)
        d.hitX = divePoint(d, s).x
        d.fireAt = now + LOOP + s * DIVE - (shipY - 12 - MEET_Y) / SHOT_SPEED
        d.doomed = Math.random() < 0.65 && Math.abs(d.hitX - SHIP_REST) < 92
        c.divers.push(d)
      }
      c.nextDive = now + 2.2 + Math.random() * 1.6
    }
    c.divers = c.divers.filter((d) => now - d.t0 < LOOP + DIVE + BACK)
    for (const [col, at] of c.gone) if (now >= at) c.gone.delete(col)

    const diverPos = (d: Diver): { x: number; y: number } => {
      const t = now - d.t0
      if (t < LOOP) {
        const a = Math.PI * (t / LOOP)
        return { x: d.x0 + d.side * (10 - 10 * Math.cos(a)), y: d.y0 - 10 * Math.sin(a) }
      }
      if (t < LOOP + DIVE) return divePoint(d, (t - LOOP) / DIVE)
      const s = (t - LOOP - DIVE) / BACK
      return { x: slotX(d.col, 2), y: -10 + s * ((ROW_Y[2] ?? 65) + 10) }
    }

    // The formation (a diving or shot-down bee leaves its place empty).
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < COLS; col++) {
        if (row === 2 && (c.divers.some((d) => d.col === col) || c.gone.has(col))) continue
        put(spriteAt(col, row), slotX(col, row), ROW_Y[row] ?? 0)
      }
    }
    for (const d of c.divers) {
      const p = diverPos(d)
      put(spriteAt(d.col, 2), p.x, p.y)
    }

    // The ship fires at a bee diving over it, and now and then at nothing.
    if (!this.reduced && now >= c.nextShot) {
      const target = c.divers.find((d) => d.doomed && !d.fired && now >= d.fireAt)
      if (target) {
        target.fired = true
        c.shots.push({ x: shipX, y: shipY - 12, target })
        c.nextShot = now + 0.3
      } else if (Math.random() < 0.012) {
        // Now and then a stray shot, as if the pilot is warming up.
        c.shots.push({ x: shipX, y: shipY - 12, target: null })
        c.nextShot = now + 0.6
      }
    }
    for (const s of c.shots) {
      s.y -= SHOT_SPEED * dt
      // A shot leans toward its bee, so the hit lands (too small to notice).
      if (s.target && c.divers.includes(s.target)) {
        const p = diverPos(s.target)
        const step = 30 * dt
        s.x += Math.max(-step, Math.min(step, p.x - s.x))
      }
    }
    c.shots = c.shots.filter((s) => s.y > -4)
    for (const s of c.shots) {
      const hit = c.divers.find((d) => {
        const p = diverPos(d)
        return now - d.t0 >= LOOP && Math.abs(p.x - s.x) < 7 && Math.abs(p.y - s.y) < 8
      })
      if (!hit) continue
      const p = diverPos(hit)
      const tint = skin?.burst.bee ?? "#ffd23a"
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + Math.random() * 0.4
        const v = 25 + Math.random() * 35
        c.sparks.push({ x: p.x, y: p.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.35 + Math.random() * 0.25, color: i % 3 === 0 ? "#f4fbff" : tint })
      }
      c.divers = c.divers.filter((d) => d !== hit)
      c.gone.set(hit.col, now + 2.5)
      s.y = -10
    }
    for (const s of c.shots) {
      ctx.fillStyle = "#7ef6ff"
      ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 4)
      ctx.fillStyle = "#f4fbff"
      ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1)
    }
    for (const p of c.sparks) {
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.vx *= 0.94
      p.vy *= 0.94
      p.life -= dt
    }
    c.sparks = c.sparks.filter((p) => p.life > 0)
    for (const p of c.sparks) {
      ctx.globalAlpha = Math.min(1, p.life * 4)
      ctx.fillStyle = p.color
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1)
    }
    ctx.globalAlpha = 1

    // The warp line sweeping down the formation as the worlds swap.
    if (flick) {
      const sweep = into / FLICKER
      ctx.fillStyle = "rgba(244, 251, 255, 0.55)"
      ctx.fillRect(0, Math.round(34 + sweep * 40), W, 1)
    }
    // The world's name, faded in after the swap and out before the next.
    const fade = Math.min(1, Math.max(0, (into - FLICKER) / 0.4), Math.max(0, (WORLD_TIME - into) / 0.5))
    if (fade > 0) {
      ctx.globalAlpha = fade * 0.8
      drawText(ctx, world.title, W / 2, LABEL_Y, "#7ef6ff", "center")
      ctx.globalAlpha = 1
    }
  },

  // The logo, with a soft pulsing glow and a shine sweeping across it.
  drawTitleLogo(this: Game, ctx: CanvasRenderingContext2D): void {
    const pulse = this.reduced ? 0.18 : 0.14 + 0.08 * Math.sin(this.time * 1.8)
    ctx.globalAlpha = pulse
    for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1], [-2, 0], [2, 0]] as const) {
      drawText(ctx, "GALAXA", W / 2 + ox, 7 + oy, "#7ef6ff", "center", 4)
    }
    ctx.globalAlpha = 1
    drawText(ctx, "GALAXA", W / 2 + 1, 8, "#ff2bd6", "center", 4)
    drawText(ctx, "GALAXA", W / 2, 7, "#7ef6ff", "center", 4)
    if (this.reduced) return
    const every = 4.5
    const u = (this.time % every) / 0.8
    if (u > 1) return
    const shine = shineCanvas()
    const g = shine.getContext("2d")
    if (!g) return
    g.clearRect(0, 0, shine.width, shine.height)
    g.globalCompositeOperation = "source-over"
    drawText(g, "GALAXA", W / 2, 7, "#f4fbff", "center", 4)
    g.globalCompositeOperation = "destination-in"
    const bx = 20 + u * 130
    g.beginPath()
    g.moveTo(bx, 4)
    g.lineTo(bx + 7, 4)
    g.lineTo(bx - 5, 30)
    g.lineTo(bx - 12, 30)
    g.closePath()
    g.fillStyle = "#fff"
    g.fill()
    g.globalCompositeOperation = "source-over"
    ctx.globalAlpha = 0.85
    ctx.drawImage(shine, 0, 0)
    ctx.globalAlpha = 1
  },
}

let shine: HTMLCanvasElement | null = null
function shineCanvas(): HTMLCanvasElement {
  if (!shine) {
    shine = document.createElement("canvas")
    shine.width = W
    shine.height = 34
  }
  return shine
}

export type TitleCoverMethods = typeof titleCoverMethods
