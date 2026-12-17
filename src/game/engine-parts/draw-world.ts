import type { Game } from "@/game/engine"
import { H, W } from "./shared"
import { sectorFor } from "@/game/sectors"
import { paintEntryLife, paintHoleLife, paintHorizonCap, paintMagmaLife, paintSurfaceLife } from "@/game/worlds"

// Backgrounds: world plates, stars, the title screen and warp/landing scenery.
// These are methods of Game; engine.ts attaches them to Game.prototype.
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
    if (this.mode !== "warp") {
      const fresh = this.envId === "war" || this.envId === "grave"
      if (fresh || !this.reduced) this.drawPlateLife(ctx, 0, H)
    }
    ctx.globalAlpha = 1
    ctx.imageSmoothingEnabled = false
    return true
  },

  drawBend(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.reduced || this.warpT < 2.75 || this.pendingStage == null) return
    const next = this.plates.get(sectorFor(this.pendingStage).env)
    if (!next) return
    const k = Math.min(1, (this.warpT - 2.75) / 1.5)
    const ease = k * k * (3 - 2 * k)
    const open = Math.round(ease * 96)
    ctx.imageSmoothingEnabled = false
    for (let y = 0; y < H; y += 2) {
      const bell = Math.sin((y / H) * Math.PI)
      const half = Math.max(0, Math.round(open * (0.28 + bell * 0.85)))
      if (half < 1) continue
      const x = Math.max(0, (W / 2 - half) | 0)
      const w = Math.min(W - x, half * 2)
      ctx.drawImage(next, x, y, w, 2, x, y, w, 2)
      if (k < 0.92) {
        ctx.fillStyle = y % 4 === 0 ? "#f4f4f4" : "#3ee0ff"
        ctx.fillRect(x, y, 1, 2)
        ctx.fillRect(x + w - 1, y, 1, 2)
      }
    }
    ctx.imageSmoothingEnabled = false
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

  drawSolarLife(this: Game, ctx: CanvasRenderingContext2D, dy: number, dh: number): void {
    const plate = this.plates.get("sun")
    if (plate) {
      const limb = Math.round(plate.width * 0.46)
      ctx.globalAlpha = 0.35
      for (let y = 0; y < dh; y += 3) {
        const wob = Math.sin(this.time * 2.2 + y * 0.5)
        if (Math.abs(wob) < 0.72) continue
        ctx.drawImage(plate, 0, y, limb, 1, wob > 0 ? 1 : -1, dy + y, limb, 1)
      }
    }
    ctx.globalAlpha = 0.65
    for (let i = 0; i < 4; i++) {
      const phase = this.time * 1.3 + i * 1.3
      const reach = 5 + Math.round((Math.sin(phase) * 0.5 + 0.5) * 8)
      const y0 = dy + 16 + i * Math.round((dh - 28) / 4)
      ctx.fillStyle = i % 2 === 0 ? "#ffd060" : "#ff7020"
      for (let n = 0; n < reach; n++) {
        const bow = Math.round(Math.sin((n / reach) * Math.PI) * (3 + (i % 3)))
        ctx.fillRect(60 + n, y0 + bow, 1, 1)
      }
    }
    for (let i = 0; i < 6; i++) {
      const y = dy + ((this.time * 18 + i * 23) % dh)
      ctx.globalAlpha = 0.7
      ctx.fillStyle = "#ffb020"
      ctx.fillRect(12 + ((i * 11) % 48), y | 0, 1, 1)
    }
    ctx.globalAlpha = 1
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
    const push = this.mode === "warp" || this.mode === "victory" ? this.starPush : 1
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

  drawTunnel(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.reduced || this.warpT < 2 || this.warpT >= 4.05) return
    const fade = this.warpT > 2.75 ? Math.max(0, 1 - (this.warpT - 2.75) / 1.1) : 1
    const cx = W / 2
    const cy = 78
    ctx.globalAlpha = 0.16 * fade
    ctx.fillStyle = "#142850"
    ctx.fillRect(0, 0, W, H)
    ctx.globalAlpha = 0.85 * fade
    for (let i = 0; i < 10; i++) {
      const a = this.time * 0.7 + (i / 10) * Math.PI * 2
      ctx.fillStyle = i % 2 === 0 ? "#3ee0ff" : "#9070d0"
      for (let d = 8; d < 70; d += 4) {
        if ((d + i) % 8 < 3) continue
        ctx.fillRect(Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d * 0.62), 1, 1)
      }
    }
    for (const r of this.rings) {
      ctx.fillStyle = r > 40 ? "#f4f4f4" : "#3ee0ff"
      const n = 16
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n
        ctx.fillRect(Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r * 0.62), 1, 1)
      }
    }
    ctx.globalAlpha = 1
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

  bakeLake(this: Game): void {
    const top = 100
    const height = H - 18 - top
    const frames: HTMLCanvasElement[] = []
    const hash = (x: number, y: number) => {
      let n = Math.imul(x, 374761393) + Math.imul(y, 668265263)
      n = Math.imul(n ^ (n >>> 13), 1274126177)
      return (n ^ (n >>> 16)) & 255
    }
    for (let frame = 0; frame < 4; frame++) {
      const canvas = document.createElement("canvas")
      canvas.width = W
      canvas.height = height
      const c = canvas.getContext("2d")
      if (!c) continue
      const img = c.createImageData(W, height)
      const data = img.data
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < W; x++) {
          const qx = x >> 1
          const qy = y >> 1
          const dx = (x - 80) / 76
          const dy = (y - 40) / 28
          const d = dx * dx + dy * dy + (hash(qx, qy) % 5) * 0.03
          if (d > 1.2) continue
          let r = 22
          let g = 10
          let b = 8
          if (d < 0.72) {
            if (hash(qx, qy + frame) % 5 === 0) {
              r = 255
              g = 120
              b = 24
            } else {
              r = 196
              g = 48
              b = 10
            }
          } else if (d < 0.9) {
            r = 120
            g = 28
            b = 8
          }
          const i = (y * W + x) * 4
          data[i] = r
          data[i + 1] = g
          data[i + 2] = b
          data[i + 3] = 255
        }
      }
      c.putImageData(img, 0, 0)
      frames.push(canvas)
    }
    this.lakeFrames = frames
    this.lakeStamp = 11
  },

  drawMagmaLake(this: Game, ctx: CanvasRenderingContext2D, _anchorX: number, part: "all" | "front" = "all"): void {
    if (!this.lakeFrames || this.lakeStamp !== 11) this.bakeLake()
    const frames = this.lakeFrames
    if (!frames || frames.length === 0) return
    const frame = frames[Math.floor(this.time * 2) % frames.length]!
    const top = 100
    if (part === "front") {
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, top + 32, W, H)
      ctx.clip()
      ctx.drawImage(frame, 0, top)
      ctx.restore()
      return
    }
    ctx.drawImage(frame, 0, top)
  },
}

export type DrawWorldMethods = typeof drawWorldMethods
