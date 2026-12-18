import type { Game } from "@/game/engine"
import { H, W, clamp, lerp } from "./shared"
import { bake } from "@/game/sprites"
import { MOTHER, MOTHER_PAL, MOTHER_SCALE } from "./intro"

// Ending cutscene (about 21 seconds, skippable), played after the Phoenix
// falls and before the GALAXA COMPLETE screen:
//   1. the giant sun goes quiet as the Phoenix's last embers drift away,
//   2. the last fighter jumps to hyperspace,
//   3. it drops out over Earth and passes the wreck of the mothership,
//   4. a new squadron rises from Earth to meet it, with fireworks,
//   5. they fly down home into the clouds: THE END, THANKS FOR PLAYING.
// It's a pure cutscene: the score and high-score entry were settled before it.

export const ENDING_END = 21
// The wreck is far off, so it's drawn smaller than the mothership was.
const WRECK_SIZE = 0.65
const JUMP = 3.5
const ARRIVE = 7.3
const SQUAD = 12.6
const HOME = 16.6

export const ENDING_LINES: { from: number; to: number; text: string; color: string; y: number }[] = [
  { from: 0.5, to: 3.2, text: "THE PHOENIX FALLS", color: "#ffb000", y: 24 },
  { from: 4.0, to: 6.8, text: "THE SWARM IS BROKEN", color: "#7ef6ff", y: 24 },
  { from: 8.0, to: 11.0, text: "EARTH ORBIT  2189", color: "#7ef6ff", y: 24 },
  { from: 13.0, to: 16.2, text: "THE LAST FIGHTER RETURNS", color: "#f4f4f4", y: 24 },
]

// Earth: a big globe that rises from the bottom of the screen.
const R = 118
const TEX_W = 256
const TEX_H = 128

type Ember = { x: number; y: number; vx: number; vy: number; life: number; max: number }
type Wreck = { sx: number; sw: number; x: number; y: number; vx: number; vy: number; a: number; va: number }
type Wing = { ox: number; oy: number; delay: number }

export type EndingState = {
  t: number
  cues: Set<string>
  embers: Ember[]
  wreck: HTMLCanvasElement
  pieces: Wreck[]
  globe: HTMLCanvasElement | null
  globeData: ImageData | null
  sparks: { x: number; y: number; life: number }[]
}

// Smooth noise that wraps around the globe, for continents and clouds.
function makeNoise(seed: number) {
  let s = seed
  const rand = () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
  const grids = [12, 24, 48, 96].map((n) => ({ n, v: Array.from({ length: n * (n / 2 + 1) }, rand) }))
  return (u: number, v: number) => {
    let sum = 0
    let amp = 1
    let total = 0
    for (const g of grids) {
      const gw = g.n
      const gh = g.n / 2
      const x = u * gw
      const y = v * gh
      const x0 = Math.floor(x)
      const y0 = Math.floor(y)
      const fx = x - x0
      const fy = y - y0
      const sx = fx * fx * (3 - 2 * fx)
      const sy = fy * fy * (3 - 2 * fy)
      const at = (ix: number, iy: number) => g.v[(((ix % gw) + gw) % gw) + Math.min(gh, Math.max(0, iy)) * gw] ?? 0
      const top = lerp(at(x0, y0), at(x0 + 1, y0), sx)
      const bottom = lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), sx)
      sum += lerp(top, bottom, sy) * amp
      total += amp
      amp *= 0.5
    }
    return sum / total
  }
}

let texture: { land: Float32Array; cloud: Float32Array } | null = null
let sphere: { lon: Float32Array; lat: Float32Array; lit: Float32Array; rim: Float32Array } | null = null

function earthTexture() {
  if (texture) return texture
  const landNoise = makeNoise(7)
  const cloudNoise = makeNoise(91)
  const land = new Float32Array(TEX_W * TEX_H)
  const cloud = new Float32Array(TEX_W * TEX_H)
  for (let y = 0; y < TEX_H; y++)
    for (let x = 0; x < TEX_W; x++) {
      land[y * TEX_W + x] = landNoise(x / TEX_W, y / TEX_H)
      cloud[y * TEX_W + x] = cloudNoise(x / TEX_W, y / TEX_H)
    }
  texture = { land, cloud }
  return texture
}

// For every pixel of the globe: where it lands on the map, and how lit it is.
function earthSphere() {
  if (sphere) return sphere
  const size = R * 2
  const lon = new Float32Array(size * size)
  const lat = new Float32Array(size * size)
  const lit = new Float32Array(size * size)
  const rim = new Float32Array(size * size)
  const L = [-0.55, -0.55, 0.63]
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5 - R) / R
      const ny = (y + 0.5 - R) / R
      const d2 = nx * nx + ny * ny
      const i = y * size + x
      if (d2 > 1) {
        lit[i] = -1
        continue
      }
      const nz = Math.sqrt(1 - d2)
      lon[i] = Math.atan2(nx, nz) / (Math.PI * 2)
      lat[i] = 0.5 + Math.asin(ny) / Math.PI
      lit[i] = Math.max(0, nx * L[0]! + ny * L[1]! + nz * L[2]!)
      rim[i] = Math.pow(1 - nz, 2.5)
    }
  sphere = { lon, lat, lit, rim }
  return sphere
}

const ease = (k: number) => {
  const c = clamp(k, 0, 1)
  return c * c * (3 - 2 * c)
}

export const endingMethods = {
  startEnding(this: Game): void {
    const mother = bake(MOTHER, MOTHER_PAL)
    // The mothership's wreck: its picture, darkened and scorched.
    const wreck = document.createElement("canvas")
    wreck.width = mother.width
    wreck.height = mother.height
    const w = wreck.getContext("2d")
    if (w) {
      w.drawImage(mother, 0, 0)
      w.globalCompositeOperation = "source-atop"
      w.fillStyle = "rgba(24, 20, 30, 0.55)"
      w.fillRect(0, 0, wreck.width, wreck.height)
    }
    // Three broken pieces of the hull, drifting and turning slowly.
    const third = Math.floor(mother.width / 3)
    const pieces: Wreck[] = [
      { sx: 0, sw: third, x: W + 20, y: 62, vx: -24, vy: 1.5, a: -0.3, va: -0.06 },
      { sx: third, sw: mother.width - third * 2, x: W + 40, y: 74, vx: -21, vy: 0.6, a: 0.1, va: 0.03 },
      { sx: mother.width - third, sw: third, x: W + 62, y: 56, vx: -25, vy: -0.8, a: 0.45, va: 0.07 },
    ]
    const embers: Ember[] = []
    for (let i = 0; i < 26; i++)
      embers.push({ x: 30 + Math.random() * 100, y: 30 + Math.random() * 80, vx: (Math.random() - 0.5) * 14, vy: -6 - Math.random() * 14, life: 1.5 + Math.random() * 2, max: 3.5 })
    this.ending = { t: 0, cues: new Set(), embers, wreck, pieces, globe: null, globeData: null, sparks: [] }
    for (const p of this.particles) p.alive = false
    this.starPush = 1
    this.player.alive = true
    this.player.x = W / 2
    this.player.y = 166
    this.vx = 0
    this.mode = "ending"
  },

  // Runs a one-off action the first time the cutscene passes time `at`.
  endingCue(this: Game, name: string, at: number, run: () => void): void {
    const s = this.ending
    if (!s || s.t < at || s.cues.has(name)) return
    s.cues.add(name)
    try {
      run()
    } catch {
      /* a sound must never stop the ending */
    }
  },

  tickEndingScene(this: Game, dt: number): void {
    const s = this.ending
    if (!s) return
    s.t += dt
    const t = s.t
    // Sounds and fireworks.
    this.endingCue("mission", 0.3, () => this.sfx.mission())
    this.endingCue("charge", 2.5, () => this.sfx.charge())
    this.endingCue("jump", JUMP, () => {
      this.sfx.warpJump()
      this.bump(0.4)
    })
    this.endingCue("arrive", ARRIVE - 0.1, () => this.sfx.arrive())
    this.endingCue("fanfare", SQUAD + 0.6, () => this.sfx.fanfare())
    this.endingCue("end", HOME + 1.0, () => this.sfx.extra())
    const shows = [13.2, 13.6, 13.9, 14.3, 14.6, 15.0, 15.3, 15.7, 16.0, 16.4, 17.0, 17.6, 18.3, 19.0]
    shows.forEach((at, i) => {
      this.endingCue(`fw${i}`, at, () => {
        const colors = ["#ffb000", "#7ef6ff", "#ff5a78", "#f4f4f4", "#4a74ff", "#7dff6a"]
        const x = 20 + ((i * 47) % 120)
        const y = 60 + ((i * 13) % 30)
        this.firework(x, y, colors[i % colors.length]!, true)
        if (i % 2 === 0) this.firework(W - x, y + 6, colors[(i + 2) % colors.length]!, false)
        this.sfx.explode(false)
      })
    })

    // The fighter: lifts away from the sun, rides the jump, then glides over Earth.
    const p = this.player
    if (t < JUMP) {
      p.x = W / 2 + Math.sin(t * 1.3) * 4
      p.y = lerp(166, 138, ease(t / 2.6))
    } else if (t < ARRIVE) {
      p.x = W / 2 + Math.sin(t * 5) * 1.5
      p.y = lerp(p.y, 132, 0.1)
    } else if (t < SQUAD) {
      // Over Earth it drifts past the wreck, slowing as it goes by.
      const k = (t - ARRIVE) / (SQUAD - ARRIVE)
      p.x = W / 2 + Math.sin(k * Math.PI) * -14
      p.y = lerp(132, 96, ease(k))
    } else if (t < HOME) {
      p.x = lerp(p.x, W / 2, 0.06)
      p.y = lerp(p.y, 92, 0.06)
    } else {
      p.x = W / 2
      p.y = 92
    }

    // Hyperspace: the stars stretch into streaks, then snap back.
    if (t < JUMP - 0.4) this.starPush = 1
    else if (t < JUMP) this.starPush = lerp(1, 4, (t - (JUMP - 0.4)) / 0.4)
    else if (t < JUMP + 0.5) this.starPush = lerp(4, 13, (t - JUMP) / 0.5)
    else if (t < ARRIVE - 0.5) this.starPush = 13
    else if (t < ARRIVE) this.starPush = lerp(13, 1, (t - (ARRIVE - 0.5)) / 0.5)
    else this.starPush = 0.5

    // The Phoenix's last embers drift up and fade.
    for (const e of s.embers) {
      e.x += e.vx * dt
      e.y += e.vy * dt
      e.life -= dt
    }
    s.embers = s.embers.filter((e) => e.life > 0)

    // The wreck drifts across in front of Earth.
    if (t > ARRIVE) for (const piece of s.pieces) {
      piece.x += piece.vx * dt
      piece.y += piece.vy * dt
      piece.a += piece.va * dt
    }
    // Little sparks still flicker on the wreck.
    if (t > ARRIVE && t < SQUAD + 2 && Math.random() < dt * 12) {
      const piece = s.pieces[Math.floor(Math.random() * s.pieces.length)]
      if (piece) s.sparks.push({ x: piece.x + (Math.random() - 0.5) * 20, y: piece.y + (Math.random() - 0.5) * 10, life: 0.25 })
    }
    for (const k of s.sparks) k.life -= dt
    s.sparks = s.sparks.filter((k) => k.life > 0)

    if (t >= ENDING_END) this.finishEnding()
  },

  skipEnding(this: Game): void {
    if (this.mode === "ending") this.finishEnding()
  },

  // Hands over to the GALAXA COMPLETE screen (score and name entry).
  finishEnding(this: Game): void {
    this.ending = null
    for (const p of this.particles) p.alive = false
    this.mode = "victory"
    this.victoryT = 3.15
    this.endNext = 99
    this.endShots = []
    this.farewell = []
    this.starPush = 4
    this.player.x = W / 2
    this.player.y = 148
    this.trauma = 0
    this.prevFire = true
    this.prevLeft = true
    this.prevRight = true
    try {
      this.sfx.fanfare()
    } catch {
      /* sound must not block the score screen */
    }
  },

  // Where Earth's centre is: it rises from below as the fighter arrives.
  endingEarthY(this: Game, t: number): number {
    if (t < ARRIVE - 0.2) return H + R + 40
    const rise = ease((t - (ARRIVE - 0.2)) / 3.2)
    return lerp(H + R + 40, H + R - 78, rise)
  },

  drawEndingScene(this: Game, ctx: CanvasRenderingContext2D): void {
    const s = this.ending
    if (!s) return
    const t = s.t
    const p = this.player

    // 1. The sun goes quiet. (Stars are already drawn behind.)
    if (t < JUMP + 0.3) {
      const plate = this.plates.get("sun")
      const out = t < JUMP ? 1 : 1 - (t - JUMP) / 0.3
      if (plate) {
        ctx.globalAlpha = out
        ctx.drawImage(plate, 0, 0)
        ctx.globalAlpha = 1
      }
      // A last flare, then it dims and calms.
      const calm = clamp(t / 2.8, 0, 1)
      ctx.fillStyle = `rgba(10, 2, 0, ${(0.15 + 0.5 * calm) * out})`
      ctx.fillRect(0, 0, W, H)
      if (t < 1.2) {
        ctx.save()
        ctx.globalCompositeOperation = "lighter"
        const g = ctx.createRadialGradient(-30, 104, 10, -30, 104, 120)
        g.addColorStop(0, `rgba(255, 200, 90, ${0.5 * (1 - t / 1.2)})`)
        g.addColorStop(1, "rgba(255, 80, 10, 0)")
        ctx.fillStyle = g
        ctx.fillRect(0, 0, W, H)
        ctx.restore()
      }
      for (const e of s.embers) {
        const k = e.life / e.max
        this.phoenixGlow(ctx, e.x, e.y, 2 + 2 * k, 0.8 * k * out)
      }
    }

    // 3. Earth rises from below, with the mothership's wreck drifting in front.
    const cy = this.endingEarthY(t)
    if (cy - R < H) this.drawEarth(ctx, W / 2, cy, t)
    if (t > ARRIVE) {
      for (const piece of s.pieces) {
        if (piece.x < -60) continue
        const sw = piece.sw * MOTHER_SCALE * WRECK_SIZE
        const sh = s.wreck.height * MOTHER_SCALE * WRECK_SIZE
        ctx.save()
        ctx.translate(Math.round(piece.x), Math.round(piece.y))
        ctx.rotate(piece.a)
        ctx.imageSmoothingEnabled = false
        ctx.drawImage(s.wreck, piece.sx, 0, piece.sw, s.wreck.height, -sw / 2, -sh / 2, sw, sh)
        ctx.restore()
      }
      for (const k of s.sparks) {
        ctx.fillStyle = k.life > 0.12 ? "#fff3b0" : "#ff6a18"
        ctx.fillRect(Math.round(k.x), Math.round(k.y), 1, 1)
      }
    }

    // 4. The squadron rises from Earth and forms up behind the fighter.
    const wings: Wing[] = [
      { ox: -14, oy: 11, delay: 0 },
      { ox: 14, oy: 11, delay: 0.15 },
      { ox: -28, oy: 22, delay: 0.35 },
      { ox: 28, oy: 22, delay: 0.5 },
      { ox: -42, oy: 33, delay: 0.7 },
      { ox: 42, oy: 33, delay: 0.85 },
    ]
    const ships: { x: number; y: number; scale: number; alpha: number; hero: boolean }[] = []
    for (const wing of wings) {
      const k = ease((t - SQUAD - wing.delay) / 2.2)
      if (k <= 0) continue
      const fromY = cy - R + 12
      ships.push({ x: lerp(W / 2 + wing.ox * 0.4, p.x + wing.ox, k), y: lerp(fromY, p.y + wing.oy, k), scale: lerp(0.35, 0.85, k), alpha: 1, hero: false })
    }
    ships.push({ x: p.x, y: p.y, scale: 1, alpha: 1, hero: true })

    // 5. They turn and fly down home, shrinking into the clouds.
    const turn = ease((t - HOME) / 0.5)
    const dive = ease((t - HOME - 0.5) / 2.4)
    for (const ship of ships) {
      let x = ship.x
      let y = ship.y
      let scale = ship.scale
      let alpha = ship.alpha
      if (t > HOME) {
        y = lerp(ship.y, cy - R + 18 + (ship.y - 92) * 0.2, dive)
        x = lerp(ship.x, W / 2 + (ship.x - W / 2) * 0.35, dive)
        scale *= lerp(1, 0.25, dive)
        alpha = 1 - clamp((dive - 0.75) / 0.25, 0, 1)
      }
      if (alpha <= 0) continue
      ctx.save()
      ctx.globalAlpha = alpha
      ctx.translate(Math.round(x), Math.round(y))
      if (turn > 0) ctx.rotate(Math.PI * turn)
      ctx.scale(scale, scale)
      // Engine glow, longer while it's in hyperspace.
      const trail = t > JUMP && t < ARRIVE ? 10 : 3
      ctx.fillStyle = "#3ee0ff"
      ctx.fillRect(-1, 5, 2, trail)
      ctx.fillStyle = "#f4f4f4"
      ctx.fillRect(0, 5, 1, Math.max(2, trail - 3))
      this.drawShip(ctx, 0, 0, false, "pulse")
      ctx.restore()
    }

    // Flashes for the jump and the arrival.
    for (const at of [JUMP, ARRIVE]) {
      const k = t - at
      if (k >= 0 && k < 0.35) {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.8 * (1 - k / 0.35)})`
        ctx.fillRect(0, 0, W, H)
      }
    }

    // Fireworks.
    for (const q of this.particles) {
      if (!q.alive || q.kind === "mote") continue
      ctx.globalAlpha = Math.max(0, q.life / q.max)
      ctx.fillStyle = q.color
      ctx.fillRect(q.x | 0, q.y | 0, q.kind === "shell" ? 2 : 1, q.kind === "shell" ? 2 : 1)
    }
    ctx.globalAlpha = 1

    // Captions, and the closing titles.
    for (const line of ENDING_LINES) {
      if (t >= line.from && t < line.to) this.ink(ctx, line.text, W / 2, line.y, line.color)
    }
    const theEnd = clamp((t - (HOME + 1.0)) / 0.6, 0, 1)
    if (theEnd > 0) {
      ctx.globalAlpha = theEnd
      this.ink(ctx, "THE END", W / 2, 48, "#ffb000")
      ctx.globalAlpha = 1
    }
    const thanks = clamp((t - (HOME + 2.0)) / 0.6, 0, 1)
    if (thanks > 0) {
      ctx.globalAlpha = thanks
      this.ink(ctx, "THANKS FOR PLAYING", W / 2, 62, "#f4f4f4")
      ctx.globalAlpha = 1
    }
    if (Math.floor(t * 2) % 2 === 0) this.ink(ctx, "TAP TO SKIP", W - 4, H - 8, "#6c6684", "right")
  },

  /* Earth: oceans, continents with deserts and mountains, drifting clouds, a
     day side and a night side, and a thin blue glow of atmosphere. */
  drawEarth(this: Game, ctx: CanvasRenderingContext2D, cx: number, cy: number, t: number): void {
    const s = this.ending
    if (!s) return
    const tex = earthTexture()
    const sph = earthSphere()
    const size = R * 2
    if (!s.globe) {
      s.globe = document.createElement("canvas")
      s.globe.width = W
      s.globe.height = H
      s.globeData = s.globe.getContext("2d")?.createImageData(W, H) ?? null
    }
    const g = s.globe.getContext("2d")
    const data = s.globeData
    if (!g || !data) return
    const px = data.data
    px.fill(0)
    const left = Math.round(cx - R)
    const top = Math.round(cy - R)
    const spin = t * 0.012
    const drift = t * 0.02
    for (let y = Math.max(0, top); y < Math.min(H, top + size); y++) {
      const sy = y - top
      for (let x = Math.max(0, left); x < Math.min(W, left + size); x++) {
        const sx = x - left
        const i = sy * size + sx
        const lit = sph.lit[i]!
        if (lit < 0) continue
        const v = Math.min(TEX_H - 1, Math.floor(sph.lat[i]! * TEX_H))
        const u = Math.floor((((sph.lon[i]! + spin) % 1) + 1) % 1 * TEX_W) % TEX_W
        const uc = Math.floor((((sph.lon[i]! + spin + drift) % 1) + 1) % 1 * TEX_W) % TEX_W
        const h = tex.land[v * TEX_W + u]!
        const c = tex.cloud[v * TEX_W + uc]!
        const polar = Math.abs(sph.lat[i]! - 0.5) * 2
        let r: number
        let gg: number
        let b: number
        if (polar > 0.86) {
          r = 230
          gg = 240
          b = 250
        } else if (h < 0.54) {
          // Ocean, deeper further from the coast, with a pale shallow edge.
          const deep = clamp((0.54 - h) / 0.14, 0, 1)
          r = 34 - deep * 22
          gg = 110 - deep * 62
          b = 205 - deep * 60
        } else if (h > 0.66) {
          r = 112
          gg = 98
          b = 72
        } else if (polar < 0.28 && h > 0.6) {
          r = 190
          gg = 164
          b = 104
        } else {
          r = 52 + (h - 0.54) * 60
          gg = 140 - (h - 0.54) * 140
          b = 62
        }
        if (c > 0.52) {
          const k = clamp((c - 0.52) / 0.1, 0, 1) * 0.92
          r = lerp(r, 245, k)
          gg = lerp(gg, 248, k)
          b = lerp(b, 255, k)
        }
        const shade = 0.12 + 0.88 * lit
        const rim = sph.rim[i]!
        const o = (y * W + x) * 4
        px[o] = Math.min(255, r * shade + 60 * rim)
        px[o + 1] = Math.min(255, gg * shade + 120 * rim)
        px[o + 2] = Math.min(255, b * shade + 255 * rim)
        px[o + 3] = 255
      }
    }
    g.putImageData(data, 0, 0)
    // The atmosphere's glow around the edge.
    ctx.save()
    const glow = ctx.createRadialGradient(cx, cy, R - 4, cx, cy, R + 12)
    glow.addColorStop(0, "rgba(90, 170, 255, 0.55)")
    glow.addColorStop(1, "rgba(90, 170, 255, 0)")
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(cx, cy, R + 12, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    ctx.drawImage(s.globe, 0, 0)
  },
}

export type EndingMethods = typeof endingMethods
