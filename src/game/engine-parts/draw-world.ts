import type { Game } from "@/game/engine"
import { H, W, clamp } from "./shared"
import { sectorFor } from "@/game/sectors"
import { paintEntryLife, paintHoleLife, paintHorizonCap, paintMagmaLife, paintSurfaceLife } from "@/game/worlds"

// Backgrounds: world plates, stars, the title screen and warp/landing scenery.
// These are methods of Game; engine.ts attaches them to Game.prototype.

// The hyperdrive's vanishing point (where the tunnel's stars stream from).
const HYPER_X = W / 2
const HYPER_Y = 74

/* The Solar Furnace's nebula, painted once: hot red, orange and violet
   clouds filling the side of the screen away from the sun. */
let nebula: HTMLCanvasElement | null = null
function solarNebula(): HTMLCanvasElement | null {
  if (nebula) return nebula
  if (typeof document === "undefined") return null
  const c = document.createElement("canvas")
  c.width = W + 12
  c.height = H
  const g = c.getContext("2d")
  if (!g) return null
  const clouds: [number, number, number, string][] = [
    [120, 70, 60, "rgba(180, 30, 20, 0.35)"],
    [150, 130, 50, "rgba(120, 20, 70, 0.32)"],
    [100, 150, 40, "rgba(220, 90, 20, 0.22)"],
    [140, 30, 34, "rgba(255, 120, 40, 0.18)"],
    [90, 100, 30, "rgba(90, 20, 90, 0.25)"],
    [160, 170, 40, "rgba(200, 50, 20, 0.25)"],
  ]
  for (const [x, y, r, color] of clouds) {
    const grad = g.createRadialGradient(x, y, 2, x, y, r)
    grad.addColorStop(0, color)
    grad.addColorStop(1, "rgba(0, 0, 0, 0)")
    g.fillStyle = grad
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // A dusting of faint stars through it.
  for (let i = 0; i < 40; i++) {
    const x = 70 + ((i * 53) % 100)
    const y = 18 + ((i * 97) % 156)
    g.fillStyle = i % 5 === 0 ? "rgba(255, 220, 180, 0.7)" : "rgba(255, 160, 120, 0.35)"
    g.fillRect(x, y, 1, 1)
  }
  nebula = c
  return c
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
      if (this.mode === "warp" && this.descent && this.warpT >= 3.7) {
        ctx.fillStyle = "#000000"
        ctx.fillRect(0, 0, W, H)
        return true
      }
      const rush = this.mode === "warp" && this.descent ? 1 + Math.min(2.4, this.warpT * 0.85) : 1
      paintHoleLife(ctx, this.time, rush)
      return true
    }
    if (this.envId === "war" && !this.plates.get("war")) this.keepWarPlate()
    const plate = this.plates.get(this.envId)
    if (!plate) return false
    ctx.imageSmoothingEnabled = false
    ctx.drawImage(plate, 0, 0)
    if (this.envId === "sun") this.drawSolarBase(ctx)
    if (this.mode !== "warp") {
      const fresh = this.envId === "war" || this.envId === "grave"
      if (fresh || !this.reduced) this.drawPlateLife(ctx, 0, H)
    }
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
    ctx.drawImage(spr, x, y, w, h)
    ctx.restore()
  },

  shot(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
    ctx.fillStyle = "#120814"
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2)
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  },

  drawPlateLife(this: Game, ctx: CanvasRenderingContext2D, dy: number, dh: number): void {
    if (this.envId === "sun") this.drawSolarLife(ctx, dy, dh)
    else if (this.envId === "rocks") paintHoleLife(ctx, this.time)
    else if (this.envId === "frost") this.drawFrostLife(ctx, dy, dh)
    else if (this.envId === "grave") paintSurfaceLife(ctx, this.time, this.stage === 20 && this.wave === "boss")
    else if (this.envId === "planets") this.drawPlanetLife(ctx, dy, dh)
    else if (this.envId === "war") paintEntryLife(ctx, this.stage, this.time)
    else if (this.envId === "magma") paintMagmaLife(ctx, this.time)
  },

  /* The Solar Furnace's still layer, drawn even with reduced motion: the
     sun dimmed so enemies and shots stand out against it, and the empty
     side filled with a hot red and violet nebula and a small distant star. */
  drawSolarBase(this: Game, ctx: CanvasRenderingContext2D): void {
    const neb = solarNebula()
    if (neb) {
      // It drifts very slowly.
      const drift = this.reduced ? 0 : Math.round(Math.sin(this.time * 0.05) * 6)
      ctx.drawImage(neb, drift, 0)
    }
    // Dim the sun's bright face behind the action.
    const shade = ctx.createLinearGradient(0, 0, 90, 0)
    shade.addColorStop(0, "rgba(16, 2, 0, 0.42)")
    shade.addColorStop(0.7, "rgba(16, 2, 0, 0.3)")
    shade.addColorStop(1, "rgba(16, 2, 0, 0)")
    ctx.fillStyle = shade
    ctx.fillRect(0, 16, 90, H - 32)
    // A small far-off star with a soft corona.
    const sx = 128
    const sy = 44
    const pulse = this.reduced ? 0.5 : 0.5 + 0.5 * Math.sin(this.time * 1.7)
    const halo = ctx.createRadialGradient(sx, sy, 1, sx, sy, 16 + pulse * 3)
    halo.addColorStop(0, "rgba(255, 240, 200, 0.9)")
    halo.addColorStop(0.25, "rgba(255, 176, 64, 0.45)")
    halo.addColorStop(1, "rgba(255, 80, 20, 0)")
    ctx.fillStyle = halo
    ctx.fillRect(sx - 20, sy - 20, 40, 40)
    ctx.fillStyle = "#fff4d0"
    ctx.fillRect(sx - 1, sy - 1, 3, 3)
    ctx.fillStyle = "rgba(255, 224, 160, 0.6)"
    ctx.fillRect(sx - 5, sy, 11, 1)
    ctx.fillRect(sx, sy - 5, 1, 11)
  },

  /* The Solar Furnace, alive: the sun breathes and its face shimmers,
     sunspots drift across it, flares loop out from its edge and fall back,
     embers rise across the whole screen, and now and then a streak of plasma
     blows across the background. All harmless. On the Phoenix's stage the
     sun grows angrier as the fight goes on. */
  drawSolarLife(this: Game, ctx: CanvasRenderingContext2D, dy: number, dh: number): void {
    const t = this.time
    const plate = this.plates.get("sun")
    const fury = this.stage === 35 ? (this.wave === "boss" ? 1 + this.solarAnger() : 0.6) : 0
    // The sun breathing: a warm glow over its side that swells and fades.
    const breath = 0.5 + 0.5 * Math.sin(t * (0.9 + fury * 0.6))
    const warm = ctx.createRadialGradient(-30, H / 2, 20, -30, H / 2, 120)
    warm.addColorStop(0, `rgba(255, 140, 40, ${0.1 + breath * 0.1 + fury * 0.08})`)
    warm.addColorStop(1, "rgba(255, 80, 20, 0)")
    ctx.fillStyle = warm
    ctx.fillRect(0, dy, 110, dh)
    if (plate) {
      // Heat shimmer on its face.
      const limb = Math.round(plate.width * 0.46)
      ctx.globalAlpha = 0.3
      for (let y = 0; y < dh; y += 3) {
        const wob = Math.sin(t * 2.2 + y * 0.5)
        if (Math.abs(wob) < 0.72) continue
        ctx.drawImage(plate, 0, y, limb, 1, wob > 0 ? 1 : -1, dy + y, limb, 1)
      }
      ctx.globalAlpha = 1
    }
    // Sunspots drifting slowly down its face.
    for (let i = 0; i < 3; i++) {
      const y = dy + 16 + ((t * (2 + i) + i * 61) % (dh - 32))
      const x = 14 + i * 13 + Math.round(Math.sin(t * 0.3 + i) * 3)
      const r = 2 + (i % 2)
      ctx.fillStyle = "rgba(40, 6, 0, 0.55)"
      ctx.fillRect(x - r, y - r + 1, r * 2 + 1, r * 2 - 1)
      ctx.fillRect(x - r + 1, y - r, r * 2 - 1, r * 2 + 1)
      ctx.fillStyle = "rgba(90, 20, 0, 0.5)"
      ctx.fillRect(x - r - 1, y, 1, 1)
      ctx.fillRect(x + r + 1, y, 1, 1)
    }
    // Flares: an arc of fire loops out from the sun's edge and falls back.
    const flares = fury > 0 ? 3 : 2
    for (let i = 0; i < flares; i++) {
      const period = (6.5 - fury * 1.6) + i * 1.3
      const age = (t + i * 2.7) % period
      const life = 2.4
      if (age > life) continue
      const grow = Math.min(1, age / (life * 0.55))
      const fade = age < life * 0.6 ? 1 : 1 - (age - life * 0.6) / (life * 0.4)
      const base = dy + 30 + ((i * 53 + Math.floor((t + i * 2.7) / period) * 37) % (dh - 70))
      const span = 18 + (i % 2) * 8
      const lift = (16 + (i % 3) * 6) * (1 + fury * 0.3)
      const edge = this.solarEdge(base + span / 2)
      const steps = 26
      for (let n = 0; n <= steps * grow; n++) {
        const u = n / steps
        const x = edge + Math.sin(u * Math.PI) * lift
        const y = base + u * span
        ctx.globalAlpha = fade * (0.55 + 0.45 * Math.sin(u * Math.PI))
        ctx.fillStyle = n % 3 === 0 ? "#fff0a0" : n % 2 ? "#ffb020" : "#ff6018"
        ctx.fillRect(Math.round(x), Math.round(y), 2, 1)
        ctx.fillStyle = "rgba(255, 90, 20, 0.35)"
        ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 4, 3)
      }
      ctx.globalAlpha = 1
    }
    // Embers rising across the whole screen.
    for (let i = 0; i < 26; i++) {
      const speed = 8 + (i % 5) * 5 + fury * 6
      const y = dy + dh - ((t * speed + i * 37) % dh)
      const x = (i * 23 + Math.sin(t * 0.8 + i) * 6 + 400) % W
      ctx.globalAlpha = 0.35 + (i % 3) * 0.2
      ctx.fillStyle = i % 4 === 0 ? "#fff0a0" : i % 2 ? "#ffb020" : "#ff6018"
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
    }
    ctx.globalAlpha = 1
    // A streak of plasma blowing across the background now and then.
    const gust = (t + 3) % (9 - fury * 2)
    if (gust < 1.1) {
      const k = gust / 1.1
      const y = dy + 40 + ((Math.floor((t + 3) / (9 - fury * 2)) * 47) % (dh - 80))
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
    // On the Phoenix's stage, a red heat haze over everything as it rages.
    if (fury > 1) {
      ctx.fillStyle = `rgba(255, 40, 10, ${0.05 + 0.05 * Math.sin(t * 3) + (fury - 1) * 0.06})`
      ctx.fillRect(0, dy, W, dh)
    }
  },

  // Where the sun's glowing edge is at a given height (it bulges out at the middle).
  solarEdge(this: Game, y: number): number {
    const k = (y - H / 2) / (H / 2)
    return Math.round(36 - k * k * 16)
  },

  // How angry the sun is during the Phoenix's fight: 0 when it starts, 1 near its end.
  solarAnger(this: Game): number {
    const e = this.enemies.find((q) => q.alive && q.kind === "mega")
    if (!e || e.hpMax <= 0) return 0
    return clamp(1 - e.hp / e.hpMax, 0, 1)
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
    const drift = Math.floor(this.time * 2) % 5
    ctx.globalAlpha = 0.22
    ctx.fillStyle = "#f4f4f4"
    ctx.fillRect(128 + drift, dy + 24, 4, 1)
    ctx.fillRect(136, dy + 48 + drift, 5, 1)
    ctx.globalAlpha = 1
  },

  drawStars(this: Game, ctx: CanvasRenderingContext2D): void {
    // In hyperspace the tunnel draws its own star streaks.
    if (this.mode === "warp" && !this.descent && !this.landing && !this.reduced && this.warpT >= 2 && this.warpT < 4.25) return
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

  drawSwallowFront(this: Game, ctx: CanvasRenderingContext2D): void {
    paintHorizonCap(ctx)
  },

  drawSwallowFade(this: Game, ctx: CanvasRenderingContext2D): void {
    const t = this.warpT
    const rise = 3.55
    const full = 4.15
    if (t < rise) return
    const veil = t >= full ? 1 : (t - rise) / (full - rise)
    ctx.globalAlpha = veil
    ctx.fillStyle = "#000000"
    ctx.fillRect(0, 0, W, H)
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
    const t = this.warpT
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
    if (ground && t >= 3.2) {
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
