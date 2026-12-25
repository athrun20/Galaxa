import type { Game } from "@/game/engine"
import { H, W, clamp } from "./shared"
import { sectorFor } from "@/game/sectors"
import { paintSolarScene } from "@/game/solar-scene"
import { paintAtmosphere } from "@/game/atmosphere"
import { paintUnderworld, paintUnderworldStage } from "@/game/underworld"
import { paintFrost } from "@/game/frostworld"
import { paintMagma } from "@/game/magmaworld"
import { paintEntryLife, paintHoleLife, paintMagmaLife, paintSurfaceLife } from "@/game/worlds"

// Backgrounds: world plates, stars, the title screen and warp/landing scenery.
// These are methods of Game; engine.ts attaches them to Game.prototype.

// The hyperdrive's vanishing point (where the tunnel's stars stream from).
const HYPER_X = W / 2
const HYPER_Y = 74

// The scratch canvas the sun scene is painted on before the shimmer bends it.
let heat: HTMLCanvasElement | null = null
function heatCanvas(): HTMLCanvasElement | null {
  if (heat) return heat
  if (typeof document === "undefined") return null
  heat = document.createElement("canvas")
  heat.width = W
  heat.height = H
  return heat
}

// The warm light thrown up by the sun onto sprites (see litOf, heatOf).
const lit = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()
const rim = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()

/* The fall into the black hole after the Void, in seconds of the warp:
   spiralling in until the ship reaches the edge (`horizon`), frozen there
   fading red until it is gone (`dark`), a moment of nothing, the tunnel
   inside (`tunnel`), the white burst out of the far side (`burst`), and the
   new world (`out`). */
export const SWALLOW = { horizon: 3.4, dark: 3.95, tunnel: 4.15, burst: 5.45, out: 5.95 }
/* After the Evil Clone (world 3's boss), the landing on the planet first
   tells why: the ship is out of energy and can't make the jump; it scans the
   planet and finds a power source deep underground. These are the extra
   seconds that takes, before the dive down, and when the scan finds it. */
export const LAND_STORY = 2.6
export const LAND_FOUND = 4.1
const LAND_SCAN = 3.4

// How long the throw out into the new world lasts.
export const HOLE_EXIT = 1.25
// Where the white hole opens in the new world.
const EXIT_X = W / 2
const EXIT_Y = 92
// The far end of the tunnel inside the black hole.
const TUNNEL_Y = 80
// Where the black hole is (for the flash at its edge).
const HOLE_EXIT_HOLE = { x: 80, y: 102 }

// The tunnel's colours, outer ring first: the hole's own fire giving way to
// violet and blue, then white near its end.
const TUNNEL = ["#5e1656", "#b42c30", "#f27c18", "#ffcc66", "#7a4cff", "#3ee0ff", "#c8f4ff"]

/* An outline of an ellipse in whole pixels (two thick if `thick` is 2);
   with `sparse`, every other pixel only (a faint ring, in pixel art). */
function pixelRing(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, sparse: boolean, thick: number): void {
  const steps = Math.max(12, Math.ceil(Math.PI * (rx + ry) * 1.1))
  let lx = Number.NaN
  let ly = Number.NaN
  let n = 0
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2
    const x = Math.round(cx + Math.cos(a) * rx)
    const y = Math.round(cy + Math.sin(a) * ry)
    if (x === lx && y === ly) continue
    lx = x
    ly = y
    n++
    if (sparse && n % 2 === 1) continue
    if (x < -2 || x > W + 1 || y < -2 || y > H + 1) continue
    ctx.fillRect(x, y, 1, 1)
    // The second pixel of a thick ring, on its inner side.
    if (thick > 1) ctx.fillRect(x - Math.sign(Math.round(Math.cos(a) * 2)), y - Math.sign(Math.round(Math.sin(a) * 2)), 1, 1)
  }
}

export const drawWorldMethods = {
  muteWarLane(this: Game, g: CanvasRenderingContext2D): void {
    const img = g.getImageData(0, 0, W, H)
    const d = img.data
    for (let y = 20; y < H - 18; y++) {
      for (let x = 34; x < W - 34; x++) {
        const i = (y * W + x) * 4
        const r = d[i] ?? 0
        const gc = d[i + 1] ?? 0
        const b = d[i + 2] ?? 0
        const lum = 0.3 * r + 0.59 * gc + 0.11 * b
        if (lum < 150) continue
        const k = Math.min(0.62, (lum - 150) / 140)
        d[i] = Math.round(r * (1 - k) + 92 * k)
        d[i + 1] = Math.round(gc * (1 - k) + 40 * k)
        d[i + 2] = Math.round(b * (1 - k) + 18 * k)
      }
    }
    g.putImageData(img, 0, 0)
  },

  drawWorldPlate(this: Game, ctx: CanvasRenderingContext2D): boolean {
    if (!this.envId) return false
    if (this.envId === "rocks") {
      if (this.mode === "warp" && this.descent && this.warpT >= SWALLOW.dark) {
        ctx.fillStyle = "#000000"
        ctx.fillRect(0, 0, W, H)
        if (this.warpT >= SWALLOW.tunnel) this.drawHoleTunnel(ctx)
        return true
      }
      // The disk spins faster as the ship falls in, and while the Void makes
      // its last move (the hole pulling harder than ever).
      const rush = this.mode === "warp" && this.descent ? 1 + Math.min(2.4, this.warpT * 0.85) : this.vdConsume >= 0 ? 2.2 : 1
      this.growHole()
      // (The extra life round it: not with reduced motion, nor in the dive or
      // while the Void fights.)
      const alive = !this.reduced && this.mode !== "warp" && this.wave !== "boss" && this.vdConsume < 0
      paintHoleLife(ctx, this.time, rush, this.surgeGlow(), this.tearPhase(), this.tearSide, alive)
      return true
    }
    if (this.envId === "war" && !this.plates.get("war")) this.keepWarPlate()
    // World 4: down into the planet, deeper each stage (see underworld.ts).
    if (this.envId === "grave") {
      // World 4's end: racing up and out of the planet (escape.ts).
      if (this.drawEscapeWorld(ctx)) return true
      // (The power source blazes once the Brood Queen is beaten.)
      // (and flares a moment when you break her link to it).
      const won = this.stage === 20 && (this.mode === "finale" || this.mode === "warp")
      const snapped = this.time - this.bqSiphonBroke < 0.6 ? 0.6 * (1 - (this.time - this.bqSiphonBroke) / 0.6) : 0
      paintUnderworld(ctx, this.stage, this.time, this.reduced, this.player.alive ? this.player : null, won ? 1 : snapped, this.bqSiphon)
      return true
    }
    // World 6: deeper into the heat each stage (see magmaworld.ts).
    if (this.envId === "magma") {
      paintMagma(ctx, this.stage, this.time, this.reduced, this.plates.get("magma") ?? null)
      return true
    }
    // World 5: deeper into the cold each stage (see frostworld.ts).
    if (this.envId === "frost") {
      paintFrost(ctx, this.stage, this.time, this.reduced, this.plates.get("frost") ?? null)
      return true
    }
    // World 3: the dive into the planet, deeper each stage (see atmosphere.ts).
    if (this.envId === "war") {
      paintAtmosphere(ctx, this.stage, this.time, this.plates.get("war") ?? null, this.reduced)
      return true
    }
    if (this.envId === "sun") {
      // Drawn live, so it moves (still when motion is reduced).
      const calm = this.solarCalm()
      // The scene's own clock runs faster when the sun is angry, slower as it
      // calms; the anger itself eases in and out, so nothing pops.
      const dt = clamp(this.time - this.solarAt, 0, 0.1)
      this.solarAt = this.time
      const want = this.mode === "warp" ? 0 : this.solarFury()
      this.solarFuryNow += (want - this.solarFuryNow) * Math.min(1, dt * 3)
      const fury = this.solarFuryNow
      this.solarClock += dt * (1 + fury * 0.45) * (1 - calm * 0.6)
      // The scene is painted off screen first, so the heat shimmer can bend it.
      const sc = heatCanvas()
      const g = sc?.getContext("2d")
      if (!sc || !g) {
        paintSolarScene(ctx, this.reduced ? 2.5 : this.solarClock, fury, calm)
      } else {
        g.clearRect(0, 0, W, H)
        // Arriving from the magma world, the scene rises into place as the ship dives.
        const drop = this.sunDiveDrop()
        g.save()
        if (drop > 0) {
          g.fillStyle = "#050104"
          g.fillRect(0, 0, W, Math.ceil(drop) + 1)
          g.translate(0, Math.round(drop))
        }
        paintSolarScene(g, this.reduced ? 2.5 : this.solarClock, fury, calm, this.reduced ? -1 : this.stormPhase(), !this.reduced && this.mode !== "warp", !this.reduced && this.mode !== "warp" && this.wave !== "boss")
        g.restore()
        ctx.imageSmoothingEnabled = false
        ctx.drawImage(sc, 0, 0)
        if (!this.reduced && this.mode !== "warp") this.drawHeatShimmer(ctx, sc, calm)
      }
      if (this.mode !== "warp" && !this.reduced) this.drawSolarLife(ctx, 0, H)
      ctx.globalAlpha = 1
      return true
    }
    const plate = this.plates.get(this.envId)
    if (!plate) return false
    ctx.imageSmoothingEnabled = false
    // The first world is a journey: Earth and the Moon move stage by stage.
    if (this.journeyOn() && this.drawJourney(ctx, plate)) {
      if (this.mode !== "warp" && !this.reduced) this.drawPlateLife(ctx, 0, H)
      ctx.globalAlpha = 1
      return true
    }
    ctx.drawImage(plate, 0, 0)
    if (this.mode !== "warp" && !this.reduced) this.drawPlateLife(ctx, 0, H)
    ctx.globalAlpha = 1
    ctx.imageSmoothingEnabled = false
    return true
  },

  /* Coming out of hyperspace: the next world appears in a bright circle
     that opens from the vanishing point and spreads over the screen, with a
     glowing rim. */
  drawBend(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.reduced || this.warpT < 2.75 || this.pendingStage == null) return
    const next = this.plates.get(sectorFor(this.pendingStage).env)
    if (!next) return
    const k = Math.min(1, (this.warpT - 2.75) / 1.5)
    const ease = k * k * (3 - 2 * k)
    const r = ease * 150
    if (r < 1) return
    ctx.save()
    ctx.imageSmoothingEnabled = false
    ctx.beginPath()
    ctx.arc(HYPER_X, HYPER_Y, r, 0, Math.PI * 2)
    ctx.clip()
    ctx.drawImage(next, 0, 0)
    ctx.restore()
    if (k < 0.95) {
      // Its rim: a bright ring with a softer halo.
      const fade = 1 - k
      ctx.strokeStyle = `rgba(62, 224, 255, ${0.5 * fade})`
      ctx.lineWidth = 6
      ctx.beginPath()
      ctx.arc(HYPER_X, HYPER_Y, r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = `rgba(244, 252, 255, ${0.9 * fade})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(HYPER_X, HYPER_Y, r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.lineWidth = 1
    }
  },

  inkOf(this: Game, spr: HTMLCanvasElement): HTMLCanvasElement {
    const hit = this.shades.get(spr)
    if (hit) return hit
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, spr.width)
    canvas.height = Math.max(1, spr.height)
    const g = canvas.getContext("2d")
    if (!g) return spr
    g.imageSmoothingEnabled = false
    g.filter = "brightness(0)"
    g.drawImage(spr, 0, 0)
    this.shades.set(spr, canvas)
    return canvas
  },

  stamp(this: Game, ctx: CanvasRenderingContext2D, spr: HTMLCanvasElement, x: number, y: number, w: number, h: number): void {
    const ink = this.inkOf(spr)
    ctx.save()
    ctx.globalCompositeOperation = "source-over"
    ctx.globalAlpha = 1
    ctx.drawImage(ink, x - 1, y - 1, w, h)
    ctx.drawImage(ink, x + 1, y - 1, w, h)
    ctx.drawImage(ink, x - 1, y + 1, w, h)
    ctx.drawImage(ink, x + 1, y + 1, w, h)
    ctx.drawImage(ink, x - 1, y, w, h)
    ctx.drawImage(ink, x + 1, y, w, h)
    ctx.drawImage(ink, x, y - 1, w, h)
    ctx.drawImage(ink, x, y + 1, w, h)
    if (this.sunLit()) {
      // Over the sun: its fire lights the underside, a glowing edge below and
      // a warm wash over the lower part, stronger the lower it flies.
      const near = clamp((y - 30) / 120, 0.35, 1)
      ctx.globalAlpha = near
      ctx.drawImage(this.heatOf(spr), x, y + 1, w, h)
      ctx.globalAlpha = 1
      ctx.drawImage(spr, x, y, w, h)
      ctx.globalAlpha = near
      ctx.drawImage(this.litOf(spr), x, y, w, h)
    } else ctx.drawImage(spr, x, y, w, h)
    ctx.restore()
  },

  // Whether sprites are lit by the sun from below (the Solar Furnace, in play).
  sunLit(this: Game): boolean {
    return this.envId === "sun" && this.mode !== "title" && this.mode !== "ending" && this.mode !== "victory" && this.mode !== "warp"
  },

  // A sprite's silhouette in the orange of firelight (its glowing lower edge).
  heatOf(this: Game, spr: HTMLCanvasElement): HTMLCanvasElement {
    const hit = rim.get(spr)
    if (hit) return hit
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, spr.width)
    canvas.height = Math.max(1, spr.height)
    const g = canvas.getContext("2d")
    if (!g) return spr
    g.drawImage(spr, 0, 0)
    g.globalCompositeOperation = "source-in"
    g.fillStyle = "#ff9a3a"
    g.fillRect(0, 0, canvas.width, canvas.height)
    rim.set(spr, canvas)
    return canvas
  },

  // A sprite's lower part washed with warm light (drawn over the sprite).
  litOf(this: Game, spr: HTMLCanvasElement): HTMLCanvasElement {
    const hit = lit.get(spr)
    if (hit) return hit
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, spr.width)
    canvas.height = Math.max(1, spr.height)
    const g = canvas.getContext("2d")
    if (!g) return spr
    g.drawImage(spr, 0, 0)
    g.globalCompositeOperation = "source-in"
    const grad = g.createLinearGradient(0, 0, 0, canvas.height)
    grad.addColorStop(0, "rgba(255, 150, 60, 0)")
    grad.addColorStop(0.45, "rgba(255, 150, 60, 0)")
    grad.addColorStop(1, "rgba(255, 140, 50, 0.5)")
    g.fillStyle = grad
    g.fillRect(0, 0, canvas.width, canvas.height)
    lit.set(spr, canvas)
    return canvas
  },

  /* The heat shimmer: the air over the sun wavers, rows of the scene sliding
     a pixel or two side to side, strongest along the horizon, gentle over the
     surface and fading out high in the sky. Only the scene wavers, never the
     ships or shots. */
  drawHeatShimmer(this: Game, ctx: CanvasRenderingContext2D, sc: HTMLCanvasElement, calm: number): void {
    const t = this.time
    const top = 56
    const bottom = H - 16
    const strength = 1 - calm * 0.5
    for (let y = top; y < bottom; y++) {
      const d = y - 122
      // Peak at the horizon, gentler over the surface, fading up into the sky.
      const amp = (d > 0 ? 0.7 + 0.6 * Math.exp(-((d / 12) ** 2)) : 1.2 * Math.exp(-((d / 18) ** 2))) * strength
      const off = Math.round(Math.sin(y * 0.55 + t * 6.5) * amp + Math.sin(y * 0.19 - t * 3.3) * amp * 0.6)
      if (off !== 0) ctx.drawImage(sc, 0, y, W, 1, off, y, W, 1)
    }
  },

  shot(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
    ctx.fillStyle = "#120814"
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2)
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  },

  drawPlateLife(this: Game, ctx: CanvasRenderingContext2D, dy: number, dh: number): void {
    if (this.envId === "rocks") paintHoleLife(ctx, this.time)
    else if (this.envId === "frost") this.drawFrostLife(ctx, dy, dh)
    else if (this.envId === "grave") paintSurfaceLife(ctx, this.time, this.stage === 20 && this.wave === "boss")
    else if (this.envId === "planets") this.drawPlanetLife(ctx, dy, dh)
    else if (this.envId === "war") paintEntryLife(ctx, this.stage, this.time)
    else if (this.envId === "magma") paintMagmaLife(ctx, this.time)
  },

  /* The Solar Furnace's extras over the scene: embers rising across the
     screen, and now and then a streak of plasma blowing across the sky.
     On the Phoenix's stage, a red heat haze as she rages. All harmless. */
  drawSolarLife(this: Game, ctx: CanvasRenderingContext2D, dy: number, dh: number): void {
    const t = this.time
    const fury = this.solarFuryNow
    for (let i = 0; i < 26; i++) {
      const speed = 8 + (i % 5) * 5
      const y = dy + dh - ((t * speed + i * 37) % dh)
      const x = (i * 23 + Math.sin(t * 0.8 + i) * 6 + 400) % W
      ctx.globalAlpha = 0.35 + (i % 3) * 0.2
      ctx.fillStyle = i % 4 === 0 ? "#fff0a0" : i % 2 ? "#ffb020" : "#ff6018"
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
    }
    ctx.globalAlpha = 1
    const gust = (t + 3) % 9
    if (gust < 1.1) {
      const k = gust / 1.1
      const y = dy + 30 + ((Math.floor((t + 3) / 9) * 47) % 70)
      const head = -40 + k * (W + 80)
      for (let n = 0; n < 40; n++) {
        const x = head - n * 2
        if (x < 0 || x >= W) continue
        ctx.globalAlpha = (1 - n / 40) * 0.5
        ctx.fillStyle = n < 6 ? "#fff0a0" : "#ff8030"
        ctx.fillRect(Math.round(x), Math.round(y + Math.sin(n * 0.3 + t * 6) * 1.5), 2, 1)
      }
      ctx.globalAlpha = 1
    }
    if (fury > 1) {
      ctx.fillStyle = `rgba(255, 40, 10, ${0.05 + 0.05 * Math.sin(t * 3) + (fury - 1) * 0.06})`
      ctx.fillRect(0, dy, W, dh)
    }
  },

  // How fierce the sun is: calm on most stages, stirred on the Phoenix's
  // stage, and angrier as her health drops (0 to 2).
  solarFury(this: Game): number {
    if (this.stage !== 35) return 0
    if (this.wave !== "boss") return 0.6
    // As it dies the sun rages, then falls quiet.
    if (this.bossFall > 0) return 2 * (1 - this.solarCalm())
    // While it is under the surface, the sun seethes.
    if (this.phoenixUnder) return 2
    const e = this.enemies.find((q) => q.alive && q.kind === "mega")
    if (!e || e.hpMax <= 0) return 1
    return 1 + clamp(1 - e.hp / e.hpMax, 0, 1)
  },

  drawFrostLife(this: Game, ctx: CanvasRenderingContext2D, dy: number, dh: number): void {
    for (let i = 0; i < 10; i++) {
      const speed = i < 4 ? 6 : i < 8 ? 14 : 24
      const y = ((this.time * speed + i * 19) % (dh + 6)) - 3
      const x = i < 7 ? 8 + ((i * 17) % 70) : 100 + ((i * 9) % 40)
      ctx.globalAlpha = i < 4 ? 0.35 : 0.7
      ctx.fillStyle = "#d7f6ff"
      ctx.fillRect(x, (dy + y) | 0, 1, 1)
    }
    ctx.globalAlpha = 1
  },

  drawPlanetLife(this: Game, ctx: CanvasRenderingContext2D, dy: number, dh: number): void {
    for (let i = 0; i < 6; i++) {
      const tw = Math.sin(this.time * 2 + i) > 0.4
      if (!tw) continue
      ctx.globalAlpha = 0.8
      ctx.fillStyle = "#f4f4f4"
      ctx.fillRect(10 + i * 12, dy + 12 + ((i * 17) % Math.max(1, dh - 24)), 1, 1)
    }
    // Faint streaks over Earth's face, while it is still where the picture has it.
    if (this.journey < 0.05) {
      const drift = Math.floor(this.time * 2) % 5
      ctx.globalAlpha = 0.22
      ctx.fillStyle = "#f4f4f4"
      ctx.fillRect(128 + drift, dy + 24, 4, 1)
      ctx.fillRect(136, dy + 48 + drift, 5, 1)
    }
    ctx.globalAlpha = 1
  },

  drawStars(this: Game, ctx: CanvasRenderingContext2D): void {
    // In hyperspace the tunnel draws its own star streaks.
    if (this.mode === "warp" && !this.descent && !this.landing && !this.reduced && !this.sunFlight() && this.warpT >= 2 && this.warpT < 4.25) return
    const push = this.mode === "warp" || this.mode === "victory" || this.mode === "ending" ? this.starPush : 1
    const len = Math.min(16, Math.max(1, Math.round(push * 0.7)))
    const heat = this.envId === "sun" && this.mode !== "warp" && !this.reduced
    for (const s of this.stars) {
      ctx.globalAlpha = Math.min(1, s.a + (push > 2 ? 0.15 : 0))
      ctx.fillStyle = s.c
      let x = s.x
      if (heat) {
        const edge = s.x < 16 || s.x > W - 16
        x += Math.sin(this.time * 3 + s.y * 0.22) * (edge ? 1.4 : 0.35)
      }
      if (len <= 1) ctx.fillRect(x | 0, s.y | 0, 1, 1)
      else ctx.fillRect(x | 0, (s.y - len) | 0, 1, len)
    }
    ctx.globalAlpha = 1
  },

  /* Over everything during the fall: the flash as the ship reaches the edge,
     the dark closing in, the tunnel opening, and the white burst out. */
  drawSwallowFade(this: Game, ctx: CanvasRenderingContext2D): void {
    const t = this.warpT
    // The edge: a ring of light rushing out from the hole, once.
    if (t >= SWALLOW.horizon && t < SWALLOW.horizon + 0.45) {
      const k = (t - SWALLOW.horizon) / 0.45
      ctx.fillStyle = "#fff6d0"
      pixelRing(ctx, HOLE_EXIT_HOLE.x, HOLE_EXIT_HOLE.y, 40 + k * 110, (40 + k * 110) * 0.7, k > 0.55, 2)
    }
    // The dark closing in over everything, then lifting off the tunnel.
    let veil = 0
    if (t >= SWALLOW.horizon + 0.2 && t < SWALLOW.dark) veil = (t - SWALLOW.horizon - 0.2) / (SWALLOW.dark - SWALLOW.horizon - 0.2)
    else if (t >= SWALLOW.dark && t < SWALLOW.tunnel + 0.35) veil = t < SWALLOW.tunnel ? 1 : 1 - (t - SWALLOW.tunnel) / 0.35
    if (veil > 0) {
      ctx.globalAlpha = clamp(veil, 0, 1)
      ctx.fillStyle = "#000000"
      ctx.fillRect(0, 0, W, H)
      ctx.globalAlpha = 1
    }
    // The far side: a white point at the tunnel's end swells over everything.
    if (t >= SWALLOW.burst) {
      const k = clamp((t - SWALLOW.burst) / (SWALLOW.out - SWALLOW.burst), 0, 1)
      const r = 2 + k * k * 150
      ctx.fillStyle = "#ffffff"
      ctx.beginPath()
      ctx.arc(W / 2, TUNNEL_Y, r, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = k * k
      ctx.fillRect(0, 0, W, H)
      ctx.globalAlpha = 1
    }
  },

  /* Inside the black hole: rings of light rush out of a far point and past
     the ship, twisting, their colours running from the hole's fire to violet
     and blue; streaks of light stream by. Near the end a white point (the
     way out) brightens at the far end. */
  drawHoleTunnel(this: Game, ctx: CanvasRenderingContext2D): void {
    const t = this.warpT - SWALLOW.tunnel
    const n = 11
    for (let i = n - 1; i >= 0; i--) {
      const z = (((i / n + t * 0.85) % 1) + 1) % 1
      const r = 2 + 150 * Math.pow(z, 2.3)
      const twist = Math.sin(t * 1.9 + z * 4) * 9 * (1 - z)
      const cx = W / 2 + twist
      const cy = TUNNEL_Y + Math.cos(t * 1.4 + z * 3) * 4 * (1 - z)
      // Later in the fall the colours run cooler.
      const step = Math.floor(z * 4 + t * 1.6 + (i % 2)) % TUNNEL.length
      // Drawn in hard pixels like everything else: faint rings (far away,
      // or just appearing) are drawn every other pixel instead of see-through.
      const fade = Math.min(1, z * 2.4)
      ctx.fillStyle = TUNNEL[step] ?? "#ffffff"
      pixelRing(ctx, cx, cy, r, r * 0.78, fade < 0.55, z > 0.6 ? 2 : 1)
    }
    // Streaks of light flying past.
    for (let i = 0; i < 22; i++) {
      const a = i * 2.39996 + t * 0.6
      const z = (((i * 0.137 + t * 1.3) % 1) + 1) % 1
      const d0 = 4 + 120 * z * z
      const d1 = d0 + 4 + 30 * z
      ctx.fillStyle = i % 3 === 0 ? "#3ee0ff" : i % 3 === 1 ? "#ffcc66" : "#f4f4f4"
      const gap = z < 0.4 ? 2 : 1
      for (let d = d0; d < d1; d += gap) ctx.fillRect(Math.round(W / 2 + Math.cos(a) * d), Math.round(TUNNEL_Y + Math.sin(a) * d * 0.78), 1, 1)
    }
    // The way out, brightening at the far end: a pixel star of light in
    // stepped rings, white in the middle.
    const glow = clamp((this.warpT - (SWALLOW.burst - 1.1)) / 1.1, 0, 1)
    const out = ["#3ee0ff", "#9ef0ff", "#e8fbff", "#ffffff"]
    for (let i = 0; i < out.length; i++) {
      const r = Math.round((2 + glow * 16) * (1 - i * 0.24))
      if (r < 1) continue
      ctx.fillStyle = out[i] ?? "#ffffff"
      for (let y = -r; y <= r; y++) {
        const w = Math.round(Math.sqrt(r * r - y * y) * 1.15)
        ctx.fillRect(W / 2 - w, TUNNEL_Y + y, w * 2 + 1, 1)
      }
    }
  },

  /* Out of the far side into the new world: the white of the burst fades,
     rings of light spread from where the ship came out, and sparks fly. */
  drawHoleExit(this: Game, ctx: CanvasRenderingContext2D): void {
    const t = this.holeExitT
    if (t < 0 || t >= HOLE_EXIT) return
    for (let i = 0; i < 3; i++) {
      const k = (t - i * 0.14) / 0.9
      if (k <= 0 || k >= 1) continue
      ctx.fillStyle = i === 1 ? "#3ee0ff" : "#fff6d0"
      pixelRing(ctx, EXIT_X, EXIT_Y, 4 + k * 120, (4 + k * 120) * 0.8, k > 0.5, i === 0 ? 2 : 1)
    }
    // The white of the burst, fading off the new world.
    const white = clamp(1 - t / 0.55, 0, 1)
    if (white > 0) {
      ctx.globalAlpha = white
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(0, 0, W, H)
    }
    ctx.globalAlpha = 1
  },

  entryCloud(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number): void {
    if (y < 8 || y > H - 8) return
    ctx.fillStyle = "#d5e4f4"
    ctx.fillRect(x + 3, y, 9, 3)
    ctx.fillRect(x, y + 2, 16, 4)
    ctx.fillRect(x + 10, y + 1, 12, 4)
    ctx.fillStyle = "#f4f4f4"
    ctx.fillRect(x + 5, y + 2, 5, 2)
    ctx.fillRect(x + 12, y + 3, 4, 2)
  },

  drawLanding(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.warpT >= LAND_SCAN && this.warpT < LAND_STORY + 2.3) this.drawPlanetScan(ctx)
    const t = this.warpT - LAND_STORY
    const ground = this.pendingStage != null ? this.plates.get(sectorFor(this.pendingStage).env) : undefined
    if (t > 2.15 && t < 3.45) {
      for (let i = 0; i < 3; i++) {
        const y = Math.round((this.time * 34 + i * 48) % (H + 24)) - 12
        this.entryCloud(ctx, i === 1 ? 62 : i === 0 ? 8 : 104, y)
      }
      ctx.globalAlpha = Math.min(0.4, (t - 2.1) / 1.4)
      ctx.fillStyle = "#102038"
      ctx.fillRect(0, 0, W, H)
      ctx.globalAlpha = 1
      for (let i = 0; i < 6; i++) {
        const x = 12 + ((i * 23) % 136)
        const y = Math.round((this.time * 88 + i * 29) % H)
        ctx.fillStyle = "#ffb060"
        ctx.fillRect(x, y, 1, 6)
      }
    }
    if (t >= 3.2 && this.pendingStage != null && sectorFor(this.pendingStage).env === "grave") {
      // Down into the jungle the ship lands in (world 4's first scene).
      paintUnderworldStage(ctx, 16, this.time, this.reduced, Math.min(1, (t - 3.2) / 0.35))
    } else if (ground && t >= 3.2) {
      ctx.globalAlpha = Math.min(1, (t - 3.2) / 0.35)
      ctx.drawImage(ground, 0, 0)
      ctx.globalAlpha = 1
    }
    const veil = this.tripVeil(t, 2.75, 3.15, 3.4, 4.05)
    if (veil > 0) {
      ctx.globalAlpha = veil
      ctx.fillStyle = "#02040c"
      ctx.fillRect(0, 0, W, H)
      ctx.globalAlpha = 1
    }
  },

  /* The ship scanning the planet below for power: a grid over the land and
     a line sweeping down it; then a target locks on, rings pulsing round it,
     deep under the surface. */
  drawPlanetScan(this: Game, ctx: CanvasRenderingContext2D): void {
    const t = this.warpT - LAND_SCAN
    ctx.fillStyle = "#3ee0ff"
    // The grid, dotted.
    for (let y = 24; y < H - 20; y += 16) for (let x = 4; x < W; x += 4) ctx.fillRect(x, y, 1, 1)
    for (let x = 8; x < W; x += 16) for (let y = 24; y < H - 20; y += 4) ctx.fillRect(x, y, 1, 1)
    // The sweep, with a fading wake.
    const sweep = 20 + ((t / 0.7) % 1) * 150
    for (let k = 0; k < 6; k++) {
      ctx.globalAlpha = 1 - k / 6
      ctx.fillRect(0, Math.round(sweep - k * 2), W, 1)
    }
    ctx.globalAlpha = 1
    if (this.warpT < LAND_FOUND) return
    // Found: a target locks on, pulsing.
    const f = this.warpT - LAND_FOUND
    const x = W / 2
    const y = 122
    const blink = Math.floor(f * 6) % 2 === 0
    ctx.fillStyle = blink ? "#ffd060" : "#ff9030"
    for (const r of [3, 7 + ((f * 14) % 10), 14 + ((f * 14) % 10)]) {
      for (let a = 0; a < 24; a++) ctx.fillRect(Math.round(x + Math.cos((a / 24) * Math.PI * 2) * r), Math.round(y + Math.sin((a / 24) * Math.PI * 2) * r * 0.7), 1, 1)
    }
    ctx.fillRect(x - 12, y, 6, 1)
    ctx.fillRect(x + 7, y, 6, 1)
    ctx.fillRect(x, y - 9, 1, 5)
    ctx.fillRect(x, y + 5, 1, 5)
  },

  /* The hyperdrive, over the world:
     charging, sparks of energy stream into the ship's engines and the screen's
     edges glow blue; at the jump, a white flash and a shockwave; in
     hyperspace, stars streak out from a vanishing point down a swirling blue
     and violet tunnel that rings rush through; then it slows as the next
     world opens around you. */
  drawTunnel(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.reduced) return
    const t = this.warpT
    const now = this.time
    const sx = this.player.x
    const sy = this.player.y
    // Charging: sparks pulled into the engines, and a glow growing round it.
    if (t > 1.1 && t < 2.1) {
      const k = clamp((t - 1.1) / 0.9, 0, 1)
      const edge = ctx.createRadialGradient(W / 2, H / 2, 60, W / 2, H / 2, 130)
      edge.addColorStop(0, "rgba(62, 224, 255, 0)")
      edge.addColorStop(1, `rgba(62, 224, 255, ${0.25 * k})`)
      ctx.fillStyle = edge
      ctx.fillRect(0, 0, W, H)
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + i * 0.7
        const f = (now * (1.4 + (i % 3) * 0.3) + i * 0.37) % 1
        const d = (1 - f) * (40 + (i % 5) * 12)
        const x = sx + Math.cos(a) * d
        const y = sy + 3 + Math.sin(a) * d * 0.7
        ctx.globalAlpha = f * k
        ctx.fillStyle = i % 3 === 0 ? "#f4f4f4" : "#3ee0ff"
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
        ctx.fillRect(Math.round(x + Math.cos(a) * 2), Math.round(y + Math.sin(a) * 1.4), 1, 1)
      }
      ctx.globalAlpha = 1
      const glow = ctx.createRadialGradient(sx, sy + 3, 1, sx, sy + 3, 6 + k * 12)
      glow.addColorStop(0, `rgba(244, 252, 255, ${0.8 * k})`)
      glow.addColorStop(0.4, `rgba(62, 224, 255, ${0.5 * k})`)
      glow.addColorStop(1, "rgba(62, 224, 255, 0)")
      ctx.fillStyle = glow
      ctx.fillRect(sx - 20, sy - 17, 40, 40)
    }
    if (t < 2 || t >= 4.25) return
    // Hyperspace: how fast we're going (up quickly, down again as we arrive).
    const speed = t < 2.75 ? clamp((t - 2) / 0.4, 0, 1) : t < 3.5 ? 1 : clamp(1 - (t - 3.5) / 0.75, 0, 1)
    const tint = t < 3.5 ? clamp((t - 2) / 0.3, 0, 1) : clamp(1 - (t - 3.5) / 0.5, 0, 1)
    // The tunnel: dark blue at its heart, violet at its walls, with faint
    // spiral arms turning.
    if (tint > 0) {
      const tube = ctx.createRadialGradient(HYPER_X, HYPER_Y, 4, HYPER_X, HYPER_Y, 120)
      tube.addColorStop(0, `rgba(2, 4, 20, ${0.97 * tint})`)
      tube.addColorStop(0.55, `rgba(14, 26, 80, ${0.92 * tint})`)
      tube.addColorStop(1, `rgba(70, 30, 130, ${0.9 * tint})`)
      ctx.fillStyle = tube
      ctx.fillRect(0, 0, W, H)
      for (let arm = 0; arm < 4; arm++) {
        for (let d = 10; d < 110; d += 3) {
          const a = arm * (Math.PI / 2) + d * 0.045 - now * 2.2
          ctx.globalAlpha = 0.35 * tint * (d / 110)
          ctx.fillStyle = arm % 2 ? "#9070d0" : "#3ee0ff"
          ctx.fillRect(Math.round(HYPER_X + Math.cos(a) * d), Math.round(HYPER_Y + Math.sin(a) * d * 0.8), 2, 1)
        }
      }
      ctx.globalAlpha = 1
    }
    // Star streaks flying out from the vanishing point, longer the faster we go.
    for (let i = 0; i < 80; i++) {
      const a = (i * 2.399) % (Math.PI * 2)
      const f = (now * (0.5 + speed * 1.6) * (0.7 + (i % 7) * 0.08) + i * 0.137) % 1
      const d0 = 4 + f * f * 130
      const len = 1 + speed * (4 + f * f * 40)
      const ca = Math.cos(a)
      const sa = Math.sin(a) * 0.85
      ctx.strokeStyle = i % 5 === 0 ? "#3ee0ff" : i % 7 === 0 ? "#c0a0ff" : "#f4fcff"
      ctx.globalAlpha = Math.min(1, 0.25 + f) * (0.4 + 0.6 * Math.max(speed, 0.3))
      ctx.beginPath()
      ctx.moveTo(HYPER_X + ca * d0, HYPER_Y + sa * d0)
      ctx.lineTo(HYPER_X + ca * (d0 + len), HYPER_Y + sa * (d0 + len))
      ctx.stroke()
    }
    ctx.globalAlpha = 1
    // Rings of light rushing out through the tunnel.
    if (t >= 2.4 && t < 3.6) {
      for (const r of this.rings) {
        if (r < 6) continue
        ctx.strokeStyle = `rgba(${r > 40 ? "244, 252, 255" : "62, 224, 255"}, ${0.7 * (1 - r / 90)})`
        ctx.lineWidth = 1 + r / 40
        ctx.beginPath()
        ctx.ellipse(HYPER_X, HYPER_Y, r * 1.4, r, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
      ctx.lineWidth = 1
    }
    // The jump: a white flash and a shockwave from the ship.
    const jump = t - 2
    if (jump >= 0 && jump < 0.35) {
      ctx.fillStyle = `rgba(244, 252, 255, ${0.75 * (1 - jump / 0.35)})`
      ctx.fillRect(0, 0, W, H)
      ctx.strokeStyle = `rgba(62, 224, 255, ${1 - jump / 0.35})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(sx, sy, 6 + jump * 300, (6 + jump * 300) * 0.6, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.lineWidth = 1
    }
    // Dropping out: a smaller flash as we arrive.
    const out = t - 3.5
    if (out >= 0 && out < 0.25) {
      ctx.fillStyle = `rgba(244, 252, 255, ${0.5 * (1 - out / 0.25)})`
      ctx.fillRect(0, 0, W, H)
    }
  },

  drawTitleWorld(this: Game, ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = "#02030c"
    ctx.fillRect(0, 0, W, H)
    for (let layer = 0; layer < 3; layer++) {
      const speed = 3 + layer * 5
      for (let i = 0; i < 18; i++) {
        const n = layer * 40 + i
        const x = Math.floor((n * 37 + this.time * speed) % W)
        const y = 36 + ((n * 19) % 148)
        ctx.fillStyle = layer === 2 ? "#f4fbff" : layer === 1 ? "#7ef6ff" : "#243456"
        const s = layer === 2 && i % 5 === 0 ? 2 : 1
        ctx.fillRect(x, y, s, s)
      }
    }
    const bolt = (this.time * 0.16) % 1
    if (bolt < 0.18) {
      const sx = Math.round(148 - bolt * 90)
      const sy = Math.round(74 + bolt * 8)
      ctx.fillStyle = "#7ef6ff"
      ctx.fillRect(sx + 2, sy, 5, 1)
      ctx.fillStyle = "#f4fbff"
      ctx.fillRect(sx, sy, 2, 1)
    }
    this.drawTitlePlanet(ctx)
    this.drawTitleMoon(ctx)
    const drift = Math.sin(this.time * 0.7) * 8
    const kinds = [this.sprites.boss, this.sprites.bee] as const
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 4; col++) {
        const spr = kinds[row]
        if (!spr) continue
        const x = Math.round(20 + col * 30 + drift * (row === 0 ? 1 : -0.55) - spr.width / 2)
        const y = Math.round(44 + row * 15 - spr.height / 2)
        if (x > -8 && x < W) this.stamp(ctx, spr, x, y, spr.width, spr.height)
      }
    }
    const bob = Math.sin(this.time * 1.7) * 1.2
    const sway = Math.sin(this.time * 0.9) * 1.5
    this.drawTitleShip(ctx, 108 + sway, 124 + bob, this.twin)
  },

  drawTitleMoon(this: Game, ctx: CanvasRenderingContext2D): void {
    const cx = 128
    const cy = 90
    const r = 11
    const rock = ["#141820", "#3c4458", "#7d879c", "#d5dbe8"]
    for (let y = -r - 1; y <= r + 1; y++) {
      for (let x = -r - 1; x <= r + 1; x++) {
        const dist = Math.sqrt(x * x + y * y)
        const px = cx + x
        const py = cy + y
        if (px < 0 || py < 0 || px >= W || py >= H || dist > r) continue
        const nx = x / r
        const ny = y / r
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
        const lit = Math.max(0, nx * -0.62 + ny * -0.48 + nz * 0.55)
        let shade = lit > 0.68 ? 3 : lit > 0.42 ? 2 : lit > 0.2 ? 1 : 0
        const crater = (x + 3) * (x + 3) + (y + 1) * (y + 1) < 6 || (x - 3) * (x - 3) + (y - 3) * (y - 3) < 4
        if (crater) shade = Math.max(0, shade - 1)
        ctx.fillStyle = nz < 0.22 && lit > 0.25 ? "#f4fbff" : rock[shade]
        ctx.fillRect(px, py, 1, 1)
      }
    }
  },

  drawTitlePlanet(this: Game, ctx: CanvasRenderingContext2D): void {
    const map = [
      "                    ",
      "      XXXX          ",
      "    XXXXXXX         ",
      "   XXXX  XXX        ",
      "   XXX    XX   X    ",
      "    XX    XXX XX    ",
      "     XXXXXXX  XX    ",
      "       XXXX    X    ",
      "        XX          ",
      "   XX    X          ",
      "  XXXX              ",
      " XXXXXX             ",
      "  XXXX      XXX     ",
      "   XX      XXXXX    ",
      "          XXXX X    ",
      "           XXX      ",
      "                    ",
      "                    ",
    ]
    const cx = 56
    const cy = 136
    const r = 50
    const oceans = ["#071428", "#12346e", "#1f5cb8", "#4a96ea"]
    const lands = ["#0c2414", "#1c4a22", "#3d8a32", "#8ed45a"]
    for (let y = -r - 2; y <= r + 2; y++) {
      for (let x = -r - 2; x <= r + 2; x++) {
        const dist = Math.sqrt(x * x + y * y)
        const px = cx + x
        const py = cy + y
        if (px < 0 || py < 0 || px >= W || py >= H) continue
        if (dist > r) {
          if (dist < r + 2.4 && x < 6) {
            ctx.fillStyle = dist < r + 1.2 ? "#d8fbff" : "#3ec8ea"
            if (((x + y) & 1) === 0) ctx.fillRect(px, py, 1, 1)
          }
          continue
        }
        const nx = x / r
        const ny = y / r
        const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))
        const lit = Math.max(0, nx * -0.62 + ny * -0.48 + nz * 0.55)
        const u = Math.min(map[0].length - 1, Math.max(0, Math.floor(((x / r + 1) / 2) * map[0].length)))
        const v = Math.min(map.length - 1, Math.max(0, Math.floor(((y / r + 1) / 2) * map.length)))
        const land = map[v][u] === "X"
        const steps = [0.22, 0.46, 0.7]
        let shade = lit > steps[2] ? 3 : lit > steps[1] ? 2 : lit > steps[0] ? 1 : 0
        const edge = steps.some((step) => Math.abs(lit - step) < 0.05)
        if (edge && ((x ^ y) & 1) === 0) shade = Math.min(3, shade + 1)
        let color = land ? lands[shade] : oceans[shade]
        if (nz < 0.18) color = lit > 0.2 ? "#f4fbff" : "#16325c"
        else if (ny < -0.78 + (((x * 3) & 3) - 1) * 0.02 && nz > 0.35) color = lit > 0.45 ? "#f4fbff" : lit > 0.22 ? "#c5d7ea" : "#6e86a4"
        else if (lit < 0.16 && land && (((x * 13) ^ (y * 17)) & 31) === 0) color = "#ffb000"
        ctx.fillStyle = color
        ctx.fillRect(px, py, 1, 1)
      }
    }
  },

  drawTitleShip(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, dual: boolean): void {
    const spr = this.sprites.player
    const scale = dual ? 2 : 3
    const draw = (gx: number) => {
      const w = spr.width * scale
      const h = spr.height * scale
      const px = Math.round(gx - w / 2)
      const py = Math.round(y - h / 2)
      ctx.save()
      ctx.imageSmoothingEnabled = false
      ctx.filter = "brightness(0)"
      ctx.drawImage(spr, px - 1, py, w, h)
      ctx.drawImage(spr, px + 1, py, w, h)
      ctx.drawImage(spr, px, py - 1, w, h)
      ctx.drawImage(spr, px, py + 1, w, h)
      ctx.filter = "none"
      ctx.drawImage(spr, px, py, w, h)
      ctx.restore()
      const flick = Math.floor(this.time * 12) % 3
      const flameX = px + Math.floor(spr.width / 2) * scale
      ctx.fillStyle = "#ffb000"
      ctx.fillRect(flameX, py + h, scale, 2 + flick)
      ctx.fillStyle = "#f4fbff"
      ctx.fillRect(flameX + Math.floor((scale - 1) / 2), py + h, 1, 1)
    }
    if (dual) {
      draw(x - 12)
      draw(x + 12)
    } else {
      draw(x)
    }
  },

}

export type DrawWorldMethods = typeof drawWorldMethods
