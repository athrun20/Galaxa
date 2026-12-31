import type { Game } from "@/game/engine"
import { CREDIT_LINES } from "./credits"
import { H, W, clamp, lerp } from "./shared"
import { EARTH_R, type EarthMap, type WreckDebris, type WreckPiece, buildEarthRows, buildWreck, newEarthMap, paintEarth } from "./ending-art"

// Ending cutscene (about 28 seconds, skippable), played after the Phoenix
// falls and before the GALAXA COMPLETE screen:
//   1. the giant sun goes quiet as the Phoenix's last embers drift away,
//   2. the last fighter jumps to hyperspace,
//   3. it drops out over Earth and passes the wreck of the mothership,
//   4. a new squadron rises from Earth to meet it, with fireworks,
//   5. they fly down home into the clouds: THE END, THANKS FOR PLAYING,
//   6. and the credits: GALAXA, created by Jimmy Sanchez.
// It's a pure cutscene: the score and high-score entry were settled before it.

export const ENDING_END = 28
// The credits roll in after THE END fades (credits.ts holds the words).
const CREDITS = 21
const JUMP = 3.5
const ARRIVE = 7.3
const SQUAD = 12.6
const HOME = 16.6

export const ENDING_LINES: { from: number; to: number; text: string; color: string; y: number }[] = [
  { from: 0.5, to: 3.2, text: "THE PHOENIX FALLS", color: "#ffb000", y: 24 },
  { from: 1.9, to: 3.4, text: "HYPERDRIVE RECOVERED", color: "#3ee0ff", y: 36 },
  { from: 4.0, to: 6.8, text: "THE SWARM IS BROKEN", color: "#7ef6ff", y: 24 },
  { from: 8.0, to: 11.0, text: "EARTH ORBIT  2189", color: "#7ef6ff", y: 24 },
  { from: 13.0, to: 16.2, text: "THE LAST FIGHTER RETURNS", color: "#f4f4f4", y: 24 },
]

type Ember = { x: number; y: number; vx: number; vy: number; life: number; max: number }
type Wing = { ox: number; oy: number; delay: number }

export type EndingState = {
  t: number
  cues: Set<string>
  embers: Ember[]
  pieces: WreckPiece[]
  debris: WreckDebris[]
  gas: { x: number; y: number; vx: number; vy: number; life: number; max: number }[]
  earth: EarthMap
  globe: HTMLCanvasElement | null
  globeData: ImageData | null
  sparks: { x: number; y: number; life: number }[]
}

const ease = (k: number) => {
  const c = clamp(k, 0, 1)
  return c * c * (3 - 2 * c)
}

export const endingMethods = {
  startEnding(this: Game): void {
    const wreck = buildWreck()
    const embers: Ember[] = []
    for (let i = 0; i < 26; i++)
      embers.push({ x: 30 + Math.random() * 100, y: 30 + Math.random() * 80, vx: (Math.random() - 0.5) * 14, vy: -6 - Math.random() * 14, life: 1.5 + Math.random() * 2, max: 3.5 })
    this.ending = { t: 0, cues: new Set(), embers, pieces: wreck.pieces, debris: wreck.debris, gas: [], earth: newEarthMap(), globe: null, globeData: null, sparks: [] }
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
    this.endingCue("beam", 0.9, () => this.sfx.tractor())
    this.endingCue("caught", 1.8, () => this.sfx.powerup())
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

    // Earth's map is built a few rows at a time, long before it's needed.
    buildEarthRows(s.earth, 6)

    // The wreck: its pieces drift apart, gas vents from the tear, sparks fly.
    if (t > ARRIVE) {
      const c = this.endingWreckAt(t)
      for (const piece of s.pieces) {
        if (Math.random() > dt * 6 || !piece.vents.length) continue
        const v = piece.vents[Math.floor(Math.random() * piece.vents.length)]!
        const tt = t - ARRIVE
        const a = piece.a + piece.va * tt
        const px = c.x + piece.ox + piece.vx * tt
        const py = c.y + piece.oy + piece.vy * tt
        const wx = px + v.x * Math.cos(a) - v.y * Math.sin(a)
        const wy = py + v.x * Math.sin(a) + v.y * Math.cos(a)
        const out = v.dy
        s.gas.push({ x: wx, y: wy, vx: -Math.sin(a) * out * 6 + (Math.random() - 0.5) * 4, vy: Math.cos(a) * out * 6, life: 1.2, max: 1.2 })
        if (Math.random() < 0.35) s.sparks.push({ x: wx, y: wy, life: 0.3 })
      }
    }
    for (const g of s.gas) {
      g.x += g.vx * dt
      g.y += g.vy * dt
      g.life -= dt
    }
    s.gas = s.gas.filter((g) => g.life > 0)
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

  // Where the wreck's centre is: it drifts across from the right, in front of Earth.
  endingWreckAt(this: Game, t: number): { x: number; y: number } {
    const tt = Math.max(0, t - ARRIVE)
    return { x: W + 56 - tt * 27, y: 66 + Math.sin(tt * 0.4) * 3 }
  },

  // Where Earth's centre is: it rises from below as the fighter arrives.
  endingEarthY(this: Game, t: number): number {
    if (t < ARRIVE - 0.2) return H + EARTH_R + 40
    const rise = ease((t - (ARRIVE - 0.2)) / 3.2)
    return lerp(H + EARTH_R + 40, H + EARTH_R - 78, rise)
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
      // The hyperdrive it stole, falling free of its ashes; the ship draws it
      // in on a beam and it's home inside it, glowing.
      if (t < 1.8) {
        const k = ease(t / 1.8)
        const ox = W / 2 + Math.sin(t * 3) * 6 * (1 - k)
        const oy = lerp(48, p.y - 22, k)
        if (t > 0.9) {
          ctx.save()
          ctx.globalCompositeOperation = "lighter"
          ctx.fillStyle = `rgba(120, 220, 255, ${0.35 * clamp((t - 0.9) / 0.3, 0, 1)})`
          ctx.beginPath()
          ctx.moveTo(p.x - 3, p.y - 6)
          ctx.lineTo(p.x + 3, p.y - 6)
          ctx.lineTo(ox + 7, oy)
          ctx.lineTo(ox - 7, oy)
          ctx.closePath()
          ctx.fill()
          ctx.restore()
        }
        this.drawHyperdriveOrb(ctx, ox, oy, 0.8)
      } else if (t < 2.6) {
        this.drawHyperdriveOrb(ctx, p.x, p.y, 1 - (t - 1.8) / 0.8)
      }
    }

    // 3. Earth rises from below, with the mothership's wreck drifting in front.
    const cy = this.endingEarthY(t)
    if (cy - EARTH_R < H) this.drawEarth(ctx, W / 2, cy, t)
    if (t > ARRIVE) this.drawWreck(ctx, t)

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
      const fromY = cy - EARTH_R + 12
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
        y = lerp(ship.y, cy - EARTH_R + 18 + (ship.y - 92) * 0.2, dive)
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
    // THE END and THANKS FOR PLAYING fade out as the credits come in.
    const away = clamp(1 - (t - (CREDITS - 0.8)) / 0.8, 0, 1)
    const theEnd = clamp((t - (HOME + 1.0)) / 0.6, 0, 1) * away
    if (theEnd > 0) {
      ctx.globalAlpha = theEnd
      this.ink(ctx, "THE END", W / 2, 48, "#ffb000")
      ctx.globalAlpha = 1
    }
    const thanks = clamp((t - (HOME + 2.0)) / 0.6, 0, 1) * away
    if (thanks > 0) {
      ctx.globalAlpha = thanks
      this.ink(ctx, "THANKS FOR PLAYING", W / 2, 62, "#f4f4f4")
      ctx.globalAlpha = 1
    }
    // The credits, each line fading in in turn and all of them out at the end.
    if (t >= CREDITS) {
      const out = clamp((ENDING_END - t) / 0.8, 0, 1)
      ctx.fillStyle = `rgba(7, 6, 12, ${0.55 * clamp((t - CREDITS) / 0.6, 0, 1) * out})`
      ctx.fillRect(0, 28, W, 78)
      CREDIT_LINES.forEach((line, i) => {
        const a = clamp((t - CREDITS - i * 0.45) / 0.5, 0, 1) * out
        if (a <= 0) return
        ctx.globalAlpha = a
        this.ink(ctx, line.text, W / 2, line.y, line.color)
        ctx.globalAlpha = 1
      })
    }
    if (Math.floor(t * 2) % 2 === 0) this.ink(ctx, "TAP TO SKIP", W - 4, H - 8, "#6c6684", "right")
  },

  /* The broken mothership: its two halves and the wing pod drifting apart and
     slowly turning, the molten edges of the tear flickering, a red warning
     light still blinking, gas venting from the break, and bits of hull
     tumbling around it. */
  drawWreck(this: Game, ctx: CanvasRenderingContext2D, t: number): void {
    const s = this.ending
    if (!s) return
    const c = this.endingWreckAt(t)
    if (c.x < -90) return
    const tt = t - ARRIVE
    // Gas behind the hull.
    for (const g of s.gas) {
      const k = g.life / g.max
      ctx.globalAlpha = 0.35 * k
      ctx.fillStyle = "#c8d4e8"
      const size = Math.round(1 + (1 - k) * 3)
      ctx.fillRect(Math.round(g.x - size / 2), Math.round(g.y - size / 2), size, size)
    }
    ctx.globalAlpha = 1
    for (const d of s.debris) {
      const x = c.x + d.x + d.vx * tt
      const y = c.y + d.y + d.vy * tt
      const a = d.a + d.va * tt
      ctx.fillStyle = d.color
      ctx.beginPath()
      d.pts.forEach(([px, py], i) => {
        const rx = x + px * Math.cos(a) - py * Math.sin(a)
        const ry = y + px * Math.sin(a) + py * Math.cos(a)
        if (i === 0) ctx.moveTo(rx, ry)
        else ctx.lineTo(rx, ry)
      })
      ctx.closePath()
      ctx.fill()
    }
    for (const piece of s.pieces) {
      const x = c.x + piece.ox + piece.vx * tt
      const y = c.y + piece.oy + piece.vy * tt
      const a = piece.a + piece.va * tt
      ctx.save()
      ctx.translate(Math.round(x), Math.round(y))
      ctx.rotate(a)
      ctx.imageSmoothingEnabled = false
      const hw = piece.art.width / 2
      const hh = piece.art.height / 2
      ctx.drawImage(piece.art, -hw, -hh)
      // The molten edges flicker and glow.
      ctx.globalAlpha = 0.65 + 0.35 * Math.sin(t * 13 + piece.ox)
      ctx.drawImage(piece.glow, -hw, -hh)
      ctx.globalCompositeOperation = "lighter"
      ctx.globalAlpha = 0.35 + 0.2 * Math.sin(t * 9 + piece.oy)
      ctx.drawImage(piece.glow, -hw, -hh - 1)
      ctx.drawImage(piece.glow, -hw, -hh + 1)
      ctx.globalCompositeOperation = "source-over"
      ctx.globalAlpha = 1
      // A warning light, still blinking.
      if (piece.light && Math.floor(t * 2.2) % 2 === 0) {
        ctx.fillStyle = "#ff3030"
        ctx.fillRect(Math.round(piece.light.x - hw), Math.round(piece.light.y - hh), 1, 1)
        this.phoenixGlow(ctx, piece.light.x - hw + 0.5, piece.light.y - hh + 0.5, 3, 0.6)
      }
      ctx.restore()
    }
    for (const k of s.sparks) {
      ctx.fillStyle = k.life > 0.15 ? "#fff3b0" : "#ff6a18"
      ctx.fillRect(Math.round(k.x), Math.round(k.y), 1, 1)
    }
  },

  /* Earth, drawn pixel by pixel (see ending-art), with a soft glow of
     atmosphere around it. */
  drawEarth(this: Game, ctx: CanvasRenderingContext2D, cx: number, cy: number, t: number): void {
    const s = this.ending
    if (!s) return
    if (!s.globe) {
      s.globe = document.createElement("canvas")
      s.globe.width = W
      s.globe.height = H
      s.globeData = s.globe.getContext("2d")?.createImageData(W, H) ?? null
    }
    const g = s.globe.getContext("2d")
    const data = s.globeData
    if (!g || !data) return
    data.data.fill(0)
    paintEarth(data.data, W, H, s.earth, cx, cy, t)
    g.putImageData(data, 0, 0)
    ctx.save()
    const glow = ctx.createRadialGradient(cx, cy, EARTH_R - 2, cx, cy, EARTH_R + 14)
    glow.addColorStop(0, "rgba(110, 180, 255, 0.5)")
    glow.addColorStop(1, "rgba(110, 180, 255, 0)")
    ctx.fillStyle = glow
    ctx.beginPath()
    ctx.arc(cx, cy, EARTH_R + 14, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
    ctx.drawImage(s.globe, 0, 0)
  },
}

export type EndingMethods = typeof endingMethods
