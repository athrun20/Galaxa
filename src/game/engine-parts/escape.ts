import type { Game } from "@/game/engine"
import { paintCoreAt, paintUnderworldStage, setCoreTaken } from "@/game/underworld"
import { canvas, dither, fbm } from "@/game/atmosphere"
import { H, W, clamp, lerp } from "./shared"

/* The end of world 4, once the Brood Queen falls (stage 20):
   the ship pulls the power source down a beam into itself and glows with
   it; the hive starts to fall in, so it races back up the way it came
   (hive, caves, tunnels, ruins, jungle) as rocks fall and the depth counts
   back up; it bursts out through the sky into space and looks back at the
   planet, cracked with the core's light where it was torn out. Then the
   story: the core is running too hot, it must be cooled, and the coldest
   place near is the Frost Sector, where the hyperdrive takes us. */

// The timeline, in seconds from the Queen's death.
export const ESC = {
  beam: 0.9, // the ship's beam reaches up to the core
  grab: 2.0, // the core comes loose and slides down the beam
  home: 2.6, // it's in the ship
  climb: 3.2, // the hive falls in, and the race up begins
  scene: 1.05, // seconds in each place on the way up
  sky: 8.45, // out through the sky
  space: 9.65, // in space, looking back
  overheat: 11.05,
  frost: 12.45,
  end: 13.85,
}
// The places on the way up, deepest first.
const CLIMB = [20, 19, 18, 17, 16]
const DEPTH_KM = 5

const PLANET_R = 150

/* The planet seen from space, drawn once: green land and blue sea under
   drifting cloud, the light from the top left, darker toward its edge. */
let planet: HTMLCanvasElement | null | undefined
function planetImage(): HTMLCanvasElement | null {
  if (planet !== undefined) return planet
  const r = PLANET_R
  const size = r * 2
  planet = canvas(size, size)
  const g = planet?.getContext("2d")
  if (!planet || !g) return planet ?? null
  const img = g.createImageData(size, size)
  // Only the top of it is ever seen.
  for (let y = 0; y < 90; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - r
      const dy = y - r
      const d = Math.hypot(dx, dy) / r
      if (d > 1) continue
      const land = fbm(x / 34, y / 22, 301, 64, 64)
      const cloud = fbm(x / 20, y / 9, 307, 64, 64)
      const th = dither(x, y)
      let c: [number, number, number]
      if (land > 0.53) c = land > 0.62 ? [96, 120, 60] : land + th * 0.04 > 0.57 ? [62, 112, 52] : [44, 90, 46]
      else c = land + th * 0.04 > 0.5 ? [40, 92, 120] : [24, 60, 100]
      if (cloud + th * 0.06 > 0.6) c = [220, 232, 244]
      // Lit from the top left, dark at the rim.
      const lit = Math.max(0.25, 1 - Math.max(0, d - 0.55) * 1.6) * (1 - Math.max(0, dx / r) * 0.35)
      const i = (y * size + x) * 4
      img.data[i] = c[0] * lit
      img.data[i + 1] = c[1] * lit
      img.data[i + 2] = c[2] * lit
      img.data[i + 3] = 255
    }
  }
  g.putImageData(img, 0, 0)
  return planet
}

export const escapeMethods = {
  // Whether the end-of-world-4 escape is playing (not with reduced motion).
  escaping(this: Game): boolean {
    return this.mode === "finale" && this.stage === 20 && this.envId === "grave" && !this.reduced
  },

  // Whether the ship has the power source on board (world 4's end).
  coreOnBoard(this: Game): boolean {
    if (this.stage !== 20 || this.reduced) return false
    if (this.mode === "warp") return true
    return this.mode === "finale" && this.finaleT >= ESC.grab
  },

  tickEscape(this: Game, dt: number): void {
    const was = this.finaleT
    this.finaleT += dt
    const t = this.finaleT
    const past = (at: number) => was < at && t >= at
    // The ship drifts to the middle and holds there.
    this.player.x += (W / 2 - this.player.x) * Math.min(1, dt * 2)
    this.player.y = 166
    if (past(ESC.beam)) this.sfx.tractor()
    if (past(ESC.grab)) this.sfx.charge()
    if (past(ESC.home)) {
      this.sfx.powerup()
      this.bump(0.35)
    }
    if (past(ESC.climb)) {
      this.sfx.crumble()
      this.sfx.rockCrash()
      this.bump(0.7)
    }
    // Racing up: faster and faster, the ground shaking, rocks crashing.
    const rush = t < ESC.climb ? 0 : t < ESC.sky ? clamp((t - ESC.climb) / 1.2, 0, 1) : 0
    this.escPush += dt * (40 + rush * 260)
    if (t > ESC.climb && t < ESC.sky) {
      this.escRumble -= dt
      if (this.escRumble <= 0) {
        this.escRumble = 0.35 + Math.random() * 0.35
        this.bump(0.18 + Math.random() * 0.15)
        if (Math.random() < 0.5) this.sfx.rockCrash()
      }
    }
    if (past(ESC.sky)) this.sfx.windGust()
    if (past(ESC.space)) this.sfx.mission()
    if (past(ESC.overheat)) this.sfx.warning()
    if (past(ESC.frost)) this.sfx.hyperReady()
    if (t >= ESC.end) this.startHyperdriveAfterBossDefeat()
  },

  // The world behind it all while escaping (and the view back at the planet
  // as the hyperdrive charges). Returns false when it isn't showing.
  drawEscapeWorld(this: Game, ctx: CanvasRenderingContext2D): boolean {
    const inWarp = this.mode === "warp" && this.skyStage === 20 && !this.reduced
    if (!this.escaping() && !inWarp) {
      setCoreTaken(false)
      return false
    }
    const t = inWarp ? ESC.end + this.warpT : this.finaleT
    setCoreTaken(t >= ESC.grab)
    if (t < ESC.sky + 0.3) {
      // Down in the planet: the hive, then each place on the way up.
      const ship = this.player.alive ? this.player : null
      const k = Math.max(0, (t - ESC.climb) / ESC.scene)
      const i = Math.min(CLIMB.length - 1, Math.floor(k))
      const here = CLIMB[i] ?? 20
      const next = CLIMB[i + 1]
      const flare = t < ESC.grab ? 1 : 0
      paintUnderworldStage(ctx, here, this.time, false, 1, ship, flare, 0, this.escPush)
      const blend = k - Math.floor(k)
      if (next !== undefined && t >= ESC.climb && blend > 0.7) paintUnderworldStage(ctx, next, this.time, false, (blend - 0.7) / 0.3, ship, 0, 0, this.escPush)
      ctx.globalAlpha = 1
      if (t >= ESC.climb) this.drawCollapse(ctx, t)
    }
    if (t >= ESC.sky) this.drawSkyToSpace(ctx, t)
    if (t < ESC.home + 0.4) this.drawCorePull(ctx, t)
    this.drawShipCore(ctx, t)
    if (!inWarp) this.drawEscapeText(ctx, t)
    return true
  },

  // The ship's beam reaching up to the core, and the core sliding down it.
  drawCorePull(this: Game, ctx: CanvasRenderingContext2D, t: number): void {
    if (t < ESC.beam) return
    const sx = this.player.x
    const sy = this.player.y - 6
    const cx = W / 2
    const cy = 34
    const reach = clamp((t - ESC.beam) / 0.5, 0, 1)
    const slide = clamp((t - ESC.grab) / (ESC.home - ESC.grab), 0, 1)
    const ease = slide * slide
    const coreX = lerp(cx, sx, ease)
    const coreY = lerp(cy, sy, ease)
    const topY = lerp(sy, cy, reach)
    if (t < ESC.home) {
      // The beam: a wide soft shaft, a bright core line, rings riding up it.
      const n = Math.max(1, Math.round(sy - topY))
      for (let i = 0; i <= n; i++) {
        const y = sy - i
        const f = i / Math.max(1, sy - cy)
        const x = Math.round(lerp(sx, cx, f))
        const w = 3 + Math.round(f * 6)
        ctx.fillStyle = "rgba(62, 224, 255, 0.18)"
        ctx.fillRect(x - w, y, w * 2 + 1, 1)
        ctx.fillStyle = (i + Math.floor(this.time * 50)) % 8 < 2 ? "#ffffff" : "#3ee0ff"
        ctx.fillRect(x, y, 1, 1)
        if ((i + Math.floor(this.time * 60)) % 14 === 0) {
          ctx.fillStyle = "rgba(154, 255, 224, 0.7)"
          ctx.fillRect(x - w + 1, y, w * 2 - 1, 1)
        }
      }
    }
    if (t >= ESC.grab && t < ESC.home) {
      // Loose: shaking, then sliding down the beam, smaller as it goes in.
      const shake = slide < 0.1 ? Math.sin(this.time * 60) : 0
      paintCoreAt(ctx, coreX + shake, coreY, lerp(1, 0.35, ease), this.time, 1 - ease)
    }
    // In: a flash round the ship.
    const flash = t - ESC.home
    if (flash >= 0 && flash < 0.4) {
      const r = Math.round(4 + flash * 60)
      ctx.globalAlpha = 1 - flash / 0.4
      ctx.fillStyle = "#e8fff8"
      for (let a = 0; a < 32; a++) ctx.fillRect(Math.round(sx + Math.cos((a / 32) * Math.PI * 2) * r), Math.round(sy + 6 + Math.sin((a / 32) * Math.PI * 2) * r * 0.8), 2, 2)
      ctx.fillRect(sx - 20, sy + 5, 41, 1)
      ctx.globalAlpha = 1
    }
  },

  // The core aboard: the ship glows with its teal light (pulsing faster
  // and redder as it overheats).
  drawShipCore(this: Game, ctx: CanvasRenderingContext2D, t: number): void {
    if (t < ESC.home) return
    const hot = t >= ESC.overheat ? clamp((t - ESC.overheat) / 1.2, 0, 1) : 0
    const beat = 0.5 + 0.5 * Math.sin(this.time * (3 + hot * 9))
    const x = this.player.x
    const y = this.player.y + 2
    const r = 9 + beat * 3
    const g = ctx.createRadialGradient(x, y, 1, x, y, r)
    const c = hot > 0.5 && beat > 0.6 ? "255, 120, 80" : "120, 255, 200"
    g.addColorStop(0, `rgba(${c}, ${0.55 + beat * 0.2})`)
    g.addColorStop(1, `rgba(${c}, 0)`)
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
  },

  // The hive falling in on the way up: rocks crashing down past the ship,
  // dust, and a dark edge closing at the bottom.
  drawCollapse(this: Game, ctx: CanvasRenderingContext2D, t: number): void {
    if (t >= ESC.sky) return
    const fall = this.escPush * 1.4
    for (let i = 0; i < 14; i++) {
      const x = Math.round(((i * 53) % 150) + 5 + Math.sin(i * 7.1) * 4)
      const y = Math.round(((fall * (0.7 + (i % 4) * 0.15) + i * 41) % (H + 30)) - 15)
      const s = 2 + (i % 3)
      ctx.fillStyle = i % 3 === 0 ? "#3a3036" : "#5a4a50"
      ctx.fillRect(x, y, s + 1, s)
      ctx.fillStyle = "#8a7a80"
      ctx.fillRect(x, y, s, 1)
      // A streak above it, it's falling so fast.
      ctx.fillStyle = "rgba(90, 74, 80, 0.35)"
      ctx.fillRect(x + 1, y - 6, 1, 6)
    }
    for (let i = 0; i < 26; i++) {
      const x = Math.round((i * 37) % W)
      const y = Math.round((fall * 2 + i * 29) % H)
      ctx.fillStyle = "rgba(200, 180, 170, 0.35)"
      ctx.fillRect(x, y, 1, 2)
    }
    // The cave-in behind: darkness rising from below.
    const dark = ctx.createLinearGradient(0, H - 40, 0, H)
    dark.addColorStop(0, "rgba(0, 0, 0, 0)")
    dark.addColorStop(1, "rgba(0, 0, 0, 0.7)")
    ctx.fillStyle = dark
    ctx.fillRect(0, H - 40, W, 40)
  },

  // Out through the sky (blue to black, clouds rushing past), then space,
  // the planet below with the core's light leaking from its cracks.
  drawSkyToSpace(this: Game, ctx: CanvasRenderingContext2D, t: number): void {
    const up = clamp((t - ESC.sky) / (ESC.space - ESC.sky), 0, 1)
    const fadeIn = clamp((t - ESC.sky) / 0.3, 0, 1)
    ctx.globalAlpha = fadeIn
    const sky = ctx.createLinearGradient(0, 0, 0, H)
    const top = [lerp(80, 2, up), lerp(150, 4, up), lerp(220, 14, up)].map(Math.round)
    const low = [lerp(200, 4, up), lerp(220, 8, up), lerp(240, 24, up)].map(Math.round)
    sky.addColorStop(0, `rgb(${top.join(",")})`)
    sky.addColorStop(1, `rgb(${low.join(",")})`)
    ctx.fillStyle = sky
    ctx.fillRect(0, 0, W, H)
    // Stars coming out.
    for (let i = 0; i < 60; i++) {
      ctx.globalAlpha = fadeIn * clamp(up * 1.6 - 0.4, 0, 1) * (0.5 + (i % 3) * 0.25)
      ctx.fillStyle = i % 7 === 0 ? "#9ecbff" : "#f4f4f4"
      ctx.fillRect((i * 67) % W, (i * 89 + Math.floor(i / 3)) % (H - 30), 1, 1)
    }
    ctx.globalAlpha = 1
    // The planet, growing as we pull away from it and settling below.
    if (up > 0.35) this.drawCrackedPlanet(ctx, t, clamp((up - 0.35) / 0.65, 0, 1))
    // Clouds rushing down past the ship on the way out.
    if (up < 0.7) {
      ctx.globalAlpha = 1 - up / 0.7
      for (let i = 0; i < 5; i++) {
        const y = Math.round(((t - ESC.sky) * 260 + i * 47) % (H + 30)) - 15
        this.entryCloud(ctx, (i * 41) % 130, y)
      }
      ctx.globalAlpha = 1
    }
  },

  drawCrackedPlanet(this: Game, ctx: CanvasRenderingContext2D, t: number, k: number): void {
    const cx = W / 2
    const r = PLANET_R
    const cy = Math.round(lerp(H + r + 10, H + r - 70, 1 - Math.pow(1 - k, 2)))
    const img = planetImage()
    if (img) ctx.drawImage(img, cx - r, cy - r)
    ctx.save()
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.clip()
    // The core's light leaking out of cracks round where it was torn out.
    const hx = cx - 38
    const hy = cy - r + 40
    const pulse = 0.6 + 0.4 * Math.sin(this.time * 4)
    const hole = ctx.createRadialGradient(hx, hy, 1, hx, hy, 26)
    hole.addColorStop(0, `rgba(154, 255, 224, ${0.7 * pulse})`)
    hole.addColorStop(1, "rgba(154, 255, 224, 0)")
    ctx.fillStyle = hole
    ctx.fillRect(hx - 26, hy - 26, 52, 52)
    for (let c = 0; c < 7; c++) {
      let x = hx
      let y = hy
      let a = (c / 7) * Math.PI * 2 + 0.3
      const len = 14 + ((c * 5) % 12)
      for (let d = 0; d < len; d++) {
        a += Math.sin(c * 3 + d * 0.9) * 0.35
        x += Math.cos(a)
        y += Math.sin(a) * 0.6
        ctx.fillStyle = d < len * 0.4 ? "#e8fff8" : `rgba(58, 200, 160, ${1 - d / len})`
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
      }
    }
    ctx.restore()
    // The thin bright rim of its air.
    ctx.strokeStyle = "rgba(140, 200, 255, 0.6)"
    ctx.beginPath()
    ctx.arc(cx, cy, r + 1, Math.PI * 1.1, Math.PI * 1.9)
    ctx.stroke()
  },

  // Words along the way: what happened, how deep, and where we go next.
  drawEscapeText(this: Game, ctx: CanvasRenderingContext2D, t: number): void {
    const blink = Math.floor(this.time * 8) % 2 === 0
    if (t >= ESC.beam && t < ESC.home + 0.6) {
      this.ink(ctx, "POWER SOURCE", W / 2, 60, "#ffd060")
      this.ink(ctx, t < ESC.home ? "ACQUIRING" : "ACQUIRED", W / 2, 72, "#9affe0")
    } else if (t >= ESC.climb && t < ESC.climb + 1.4) {
      this.ink(ctx, "WARNING", W / 2, 24, blink ? "#ff4040" : "#6a2020")
      this.ink(ctx, "HIVE COLLAPSING", W / 2, 36, "#f4f4f4")
    }
    if (t >= ESC.climb && t < ESC.sky + 0.6) {
      const km = DEPTH_KM * (1 - clamp((t - ESC.climb) / (ESC.sky - ESC.climb), 0, 1))
      const label = t >= ESC.sky ? "SURFACE" : `DEPTH ${km.toFixed(1)} KM`
      this.ink(ctx, label, W / 2, 150, t >= ESC.sky ? "#ffd060" : "#7ee0ff")
    }
    if (t >= ESC.space && t < ESC.overheat) {
      this.ink(ctx, "MISSION COMPLETE", W / 2, 36, "#f4f4f4")
      this.ink(ctx, `BOSS BONUS +${this.clearBonus}`, W / 2, 48, "#ffb000")
    } else if (t >= ESC.overheat && t < ESC.frost) {
      this.ink(ctx, "WARNING", W / 2, 24, blink ? "#ff4040" : "#6a2020")
      this.ink(ctx, "CORE OVERHEATING", W / 2, 36, "#ff9060")
      this.ink(ctx, "COOLING REQUIRED", W / 2, 48, "#f4f4f4")
    } else if (t >= ESC.frost && t < ESC.end) {
      this.ink(ctx, "SCANNING", W / 2, 24, "#3ee0ff")
      this.ink(ctx, "FROST SECTOR", W / 2, 36, "#d6f4ff")
      this.ink(ctx, "LOCATED", W / 2, 48, "#9affe0")
    }
  },
}

export type EscapeMethods = typeof escapeMethods
