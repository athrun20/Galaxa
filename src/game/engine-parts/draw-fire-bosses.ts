import type { Game } from "@/game/engine"
import { type Bullet, type Enemy, H, W, clamp, lerp } from "./shared"
import { TITAN_RIM } from "./titan"
import { CRATER } from "./crater"

// Drawing the phoenix, dragon, solar, core and titan bosses and their attacks.
// These are methods of Game; engine.ts attaches them to Game.prototype.
export const drawFireBossesMethods = {
  drawPhoenixStoop(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, k: number, hurt: boolean): void {
    const base = this.phoenix
    if (!base) return
    const e = this.enemies.find((en) => en.alive && en.pattern === 5)
    const ratio = e && e.hpMax > 0 ? e.hp / e.hpMax : 1
    const marks = this.phoenixDiveMarks(ratio)
    const fold = this.phoenixDiveFold(k, marks)
    const bank = this.phoenixDiveBank(k, marks)
    const sheet = this.trimPhoenixSkirt(base)
    const src = sheet.canvas
    const sw = src.width
    const sh = src.height
    const pad = 16
    const bw = sw + pad * 2
    const bh = sh + pad * 2
    if (!this.swoopBuf || this.swoopBuf.width !== bw || !this.swoopPix) {
      const buf = document.createElement("canvas")
      buf.width = bw
      buf.height = bh
      this.swoopBuf = buf
      const g = buf.getContext("2d")
      this.swoopPix = g ? g.createImageData(bw, bh) : null
    }
    const buf = this.swoopBuf
    const pix = this.swoopPix
    const sg = src.getContext("2d")
    const bg = buf?.getContext("2d")
    if (!buf || !pix || !sg || !bg) {
      ctx.drawImage(src, Math.round(x), Math.round(y))
      return
    }
    if (this.swoopSrcCanvas !== src || !this.swoopSrcSnap || this.swoopSrcSnap.width !== sw || this.swoopSrcSnap.height !== sh) {
      this.swoopSrcCanvas = src
      this.swoopSrcSnap = sg.getImageData(0, 0, sw, sh)
    }
    const s = this.swoopSrcSnap.data
    const d = pix.data
    if (!this.swoopFold || this.swoopFold.width !== bw || this.swoopFold.height !== bh) this.swoopFold = bg.createImageData(bw, bh)
    const fd = this.swoopFold.data
    fd.fill(0)
    const need = sw * sh * 2
    if (!this.swoopPts || this.swoopPts.length !== need) this.swoopPts = new Float32Array(need)
    const pts = this.swoopPts
    const wings = this.swoopWingIds
    wings.length = 0
    const plot = (ix: number, iy: number, si: number) => {
      if (ix < 0 || iy < 0 || ix >= bw || iy >= bh) return
      const di = (iy * bw + ix) * 4
      fd[di] = s[si]
      fd[di + 1] = s[si + 1]
      fd[di + 2] = s[si + 2]
      fd[di + 3] = s[si + 3]
    }
    for (let sy = 0; sy < sh; sy++) {
      for (let sx = 0; sx < sw; sx++) {
        const id = sy * sw + sx
        const si = id * 4
        if (s[si + 3] < 16) {
          pts[id * 2] = Number.NaN
          continue
        }
        const folded = this.swoopFolded(sx, sy, fold)
        pts[id * 2] = folded.x
        pts[id * 2 + 1] = folded.y
        if (folded.mag > 0.0008) wings.push(id)
        else plot(Math.round(folded.x) + pad, Math.round(folded.y) + pad, si)
      }
    }
    for (const id of wings) plot(Math.round(pts[id * 2]) + pad, Math.round(pts[id * 2 + 1]) + pad, id * 4)
    for (let sy = 0; sy < sh; sy++) {
      for (let sx = 0; sx < sw; sx++) {
        const id = sy * sw + sx
        const px = pts[id * 2]
        if (Number.isNaN(px)) continue
        const py = pts[id * 2 + 1]
        const si = id * 4
        if (sx + 1 < sw) {
          const nx = pts[(id + 1) * 2]
          if (!Number.isNaN(nx)) {
            const ny = pts[(id + 1) * 2 + 1]
            if ((px - nx) * (px - nx) + (py - ny) * (py - ny) > 1.82) this.swoopBridge(fd, bw, bh, px, py, nx, ny, si, s, pad)
          }
        }
        if (sy + 1 < sh) {
          const nx = pts[(id + sw) * 2]
          if (!Number.isNaN(nx)) {
            const ny = pts[(id + sw) * 2 + 1]
            if ((px - nx) * (px - nx) + (py - ny) * (py - ny) > 1.82) this.swoopBridge(fd, bw, bh, px, py, nx, ny, si, s, pad)
          }
        }
      }
    }
    d.fill(0)
    const bankOn = Math.abs(bank) > 0.01
    const bc = Math.cos(-bank)
    const bs = Math.sin(-bank)
    for (let py = 0; py < bh; py++) {
      for (let px = 0; px < bw; px++) {
        let lx = px - pad
        let ly = py - pad
        if (bankOn) {
          const dx = lx - 60
          const dy = ly - 54
          lx = 60 + dx * bc - dy * bs
          ly = 54 + dx * bs + dy * bc
        }
        const ix = Math.round(lx) + pad
        const iy = Math.round(ly) + pad
        if (ix < 0 || iy < 0 || ix >= bw || iy >= bh) continue
        const si = (iy * bw + ix) * 4
        if (fd[si + 3] < 16) continue
        const di = (py * bw + px) * 4
        d[di] = fd[si]
        d[di + 1] = fd[si + 1]
        d[di + 2] = fd[si + 2]
        d[di + 3] = fd[si + 3]
      }
    }
    bg.putImageData(pix, 0, 0)
    const ox = Math.round(x - pad)
    const oy = Math.round(y - pad)
    ctx.save()
    ctx.imageSmoothingEnabled = false
    if (hurt) ctx.filter = "brightness(1.7)"
    ctx.drawImage(buf, ox, oy)
    ctx.filter = "none"
    ctx.restore()
    const world = (sx: number, sy: number) => {
      const p = this.swoopForward(sx, sy, fold, bank)
      return { x: Math.round(x + p.x), y: Math.round(y + p.y) }
    }
    for (const tip of sheet.tips) {
      const p = world(tip.x, tip.y)
      const on = Math.sin(this.time * 9 + tip.seed) > 0.1
      ctx.fillStyle = tip.hot ? "#fffef2" : "#ffe566"
      ctx.fillRect(p.x, p.y, 1, 1)
      if (tip.hot && on) {
        ctx.fillStyle = "#ffd24a"
        ctx.fillRect(p.x + tip.dx, p.y + tip.dy, 1, 1)
      }
      if (k >= marks.unfold && tip.hot && on) {
        ctx.fillStyle = "#fffef2"
        ctx.fillRect(p.x + tip.dx * 2, p.y + tip.dy * 2, 1, 1)
      }
    }
    const eyes = [
      [42, 39],
      [77, 39],
    ]
    const glow = k < marks.unfold
    for (const eye of eyes) {
      const p = world(eye[0], eye[1])
      ctx.fillStyle = glow ? "#fffef2" : "#ffd24a"
      ctx.fillRect(p.x, p.y, 2, 1)
      if (glow) {
        ctx.fillStyle = "#ffe566"
        ctx.fillRect(p.x - 1, p.y, 1, 1)
        ctx.fillRect(p.x + 2, p.y, 1, 1)
      }
    }
    const chest = world(60, 54)
    const flash = k > marks.commit - 0.045 && k < marks.commit + 0.02
    ctx.fillStyle = flash ? "#fffef2" : k < marks.unfold ? "#ffe566" : "#ffc040"
    ctx.fillRect(chest.x - 1, chest.y, 3, 2)
    ctx.fillStyle = "#ff9a1e"
    ctx.fillRect(chest.x - 2, chest.y + 1, 5, 1)
    if (flash) {
      ctx.fillStyle = "#fff6c8"
      ctx.fillRect(chest.x - 7, chest.y, 3, 1)
      ctx.fillRect(chest.x + 5, chest.y, 3, 1)
      ctx.fillRect(chest.x, chest.y - 6, 1, 3)
      ctx.fillRect(chest.x, chest.y + 4, 1, 3)
    }
    this.drawPhoenixDiveFx(ctx, x, y, k, marks, fold, bank)
    if (k >= marks.strike && k < marks.strike + 0.07) {
      const nose = world(60, 108)
      const age = (k - marks.strike) / 0.07
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2
        const rad = 3 + age * 8
        ctx.fillStyle = i % 3 === 0 ? "#fffef2" : i % 3 === 1 ? "#ffd24a" : "#ff9a1e"
        ctx.fillRect(Math.round(nose.x + Math.cos(a) * rad), Math.round(nose.y + Math.sin(a) * rad * 0.72), 1, 1)
      }
    }
  },

  drawPhoenixDiveFx(
    this: Game,
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    k: number,
    marks: { commit: number; strike: number; pause: number },
    fold: number,
    bank: number,
  ): void {
    const world = (sx: number, sy: number) => {
      const p = this.swoopForward(sx, sy, fold, bank)
      return { x: x + p.x, y: y + p.y }
    }
    if (k < marks.commit) {
      const chest = world(60, 54)
      const aimX = this.bossAimX - (x + 60) + chest.x
      const aimY = chest.y + 36
      for (let i = 2; i <= 6; i++) {
        if ((i + Math.floor(this.time * 12)) % 2 === 0) continue
        const t = i / 8
        ctx.fillStyle = i % 2 === 0 ? "#fff6c8" : "#ffd24a"
        ctx.fillRect(Math.round(chest.x + (aimX - chest.x) * t), Math.round(chest.y + (aimY - chest.y) * t), 1, 1)
      }
      return
    }
    if (k > marks.pause + 0.04) return
    const crown = world(60, 14)
    const left = world(16, 28)
    const right = world(104, 28)
    const dx = this.swoopX - this.bossFromX
    const dy = this.swoopY - 86
    const len = Math.hypot(dx, dy) || 1
    const ux = dx / len
    const uy = dy / len
    const px = -uy
    const py = ux
    const tick = Math.floor(this.time * 16)
    const wake = (sx: number, sy: number, out: number) => {
      const streak = [4, 6, 8]
      for (const i of streak) {
        ctx.fillStyle = i < 5 ? "#fffef2" : i < 7 ? "#ffe566" : "#ffd24a"
        ctx.fillRect(Math.round(sx - ux * i + px * out), Math.round(sy - uy * i + py * out), 1, 1)
      }
      const along = 5 + ((tick + Math.abs(out)) % 4)
      const side = out === 0 ? (tick % 2 === 0 ? 2 : -2) : out * 2
      ctx.fillStyle = tick % 3 === 0 ? "#fffef2" : tick % 3 === 1 ? "#ffd24a" : "#ff9a1e"
      ctx.fillRect(Math.round(sx - ux * along + px * side), Math.round(sy - uy * along + py * side), 1, 1)
    }
    wake(crown.x, crown.y, 0)
    wake(left.x, left.y, -2)
    wake(right.x, right.y, 2)
    if (tick % 3 === 0) {
      ctx.fillStyle = "#fffef2"
      ctx.fillRect(Math.round(crown.x - ux * 6 + px * 3), Math.round(crown.y - uy * 6 + py * 3), 1, 1)
      ctx.fillStyle = "#ffe566"
      ctx.fillRect(Math.round(crown.x - ux * 7 + px * 4), Math.round(crown.y - uy * 7 + py * 4), 1, 1)
      ctx.fillStyle = "#fffef2"
      ctx.fillRect(Math.round(crown.x - ux * 7 + px * 3), Math.round(crown.y - uy * 7 + py * 3), 1, 1)
    }
    const ghost = (sx: number, sy: number, back: number, out: number, hot: string) => {
      const gx = sx - ux * back + px * out
      const gy = sy - uy * back + py * out
      ctx.fillStyle = hot
      ctx.fillRect(Math.round(gx), Math.round(gy), 1, 1)
      ctx.fillStyle = "#ffd24a"
      ctx.fillRect(Math.round(gx - ux + px), Math.round(gy - uy + py), 1, 1)
      ctx.fillRect(Math.round(gx - ux - px), Math.round(gy - uy - py), 1, 1)
      ctx.fillStyle = "#ff9a1e"
      ctx.fillRect(Math.round(gx - ux * 2), Math.round(gy - uy * 2), 1, 1)
    }
    ghost(left.x, left.y, 9, -5, "#fffef2")
    ghost(right.x, right.y, 9, 5, "#fffef2")
    if (k < marks.strike) {
      ghost(left.x, left.y, 13, -6, "#ffe566")
      ghost(right.x, right.y, 13, 6, "#ffe566")
    }
  },

  drawPhoenix(
    this: Game,
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    pose: { open: boolean; hurt: boolean; act: string; k: number; defeat: boolean },
  ): void {
    const base = this.phoenix
    if (!base) return
    const up = this.phoenixUp ?? base
    let spr = base
    const charging = (pose.act === "flare" && pose.k < 0.4) || (pose.act === "nova" && pose.k < 0.4) || (pose.act === "barrage" && pose.k < 0.34)
    const calm = this.mode === "down" || this.mode === "ready" || this.mode === "paused"
    const solar = pose.act === "solar" && !pose.defeat && !calm
    const ring = pose.act === "ring" && !pose.defeat && !calm
    const swoop = pose.act === "swoop" && !pose.defeat && !calm
    if (swoop) {
      try {
        this.drawPhoenixStoop(ctx, x, y, pose.k, pose.hurt)
      } catch {
        ctx.drawImage(base, Math.round(x), Math.round(y))
      }
      return
    }
    // Its wingbeat: the wings rise and fall, and its body lifts on each downstroke.
    const flap = this.phoenixFlap()
    if (!pose.defeat && !calm) y += flap.bob
    // Each ring bursting out of its chest makes it recoil.
    const burst = this.time - this.phoenixRingAt
    if (ring && burst < 0.2) y += Math.round(2 * (1 - burst / 0.2))
    // A hard hit on its open core makes it flinch.
    const flinch = this.time - this.phoenixFlinchAt
    if (flinch < 0.16 && !pose.defeat) y -= Math.round(2 * (1 - flinch / 0.16))
    if (pose.defeat || calm) spr = base
    else if (solar && pose.k < 0.34) spr = base
    else if (solar) spr = up
    else if (ring && pose.k < 0.88) spr = base
    else if (charging || pose.act === "flare" || pose.act === "nova" || flap.up) spr = up
    else if (pose.act === "barrage") spr = base
    const sheet = this.trimPhoenixSkirt(spr)
    const rx = Math.round(x)
    const ry = Math.round(y)
    // The wings beat, except while it holds them out to launch its solar
    // feathers (so they leave from the wingtips) or when it is still.
    const lift = pose.defeat || calm || solar ? 0 : flap.lift
    const tips = lift
      ? sheet.tips.map((tip) => {
          const tx = Math.round(this.phoenixWingX(tip.x, lift))
          return { ...tip, x: tx, y: tip.y + Math.round(this.phoenixWingDy(tx, lift)) }
        })
      : sheet.tips
    ctx.save()
    ctx.imageSmoothingEnabled = false
    const alive = this.isFinalStage() && !pose.defeat
    if (alive) this.drawPhoenixHalo(ctx, rx, ry)
    this.drawPhoenixBody(ctx, sheet.canvas, rx, ry, pose.hurt, 1, lift)
    this.flickerFeatherTips(ctx, rx, ry, tips, spr === up)
    if (!pose.defeat) this.drawPhoenixFlames(ctx, rx, ry, tips)
    if (alive) this.drawPhoenixLife(ctx, rx, ry, tips, charging || (solar && pose.k < 0.34) || (pose.act === "firebreath" && pose.k < 0.3) || (pose.act === "rain" && pose.k < 0.22))
    if (solar && pose.k < 0.48) this.drawSolarCharge(ctx, rx, ry, pose.k, tips)
    if (ring && pose.k < 0.3) this.drawSolarCore(ctx, rx, ry, pose.k)
    if (ring && pose.k < 0.24) {
      // Embers swirl into its chest as it gathers the fire.
      for (let i = 0; i < 10; i++) {
        const f = (this.time * 1.8 + i / 10) % 1
        const a = (Math.PI * 2 * i) / 10 + this.time * 4 + f * 2.5
        const d = (1 - f) * 30 + 3
        ctx.fillStyle = f > 0.7 ? "#fffef2" : "#ffb000"
        ctx.fillRect(Math.round(rx + 60 + Math.cos(a) * d), Math.round(ry + 54 + Math.sin(a) * d * 0.8), 1, 1)
      }
    }
    if (ring && burst < 0.3) this.phoenixGlow(ctx, rx + 60, ry + 54, 10 + burst * 70, 0.9 * (1 - burst / 0.3), true)
    const open = pose.open || pose.defeat
    const pulse = this.isFinalStage() ? 0.2 + 0.8 * this.phoenixHeart() : 0.45 + 0.55 * Math.sin(this.phoenixClock * 5)
    const heart = open ? 1 : pulse
    ctx.globalAlpha = 0.35 + heart * 0.45
    ctx.fillStyle = heart > 0.75 ? "#fff6d2" : "#ffc040"
    const hx = Math.round(x + 58)
    const hy = Math.round(y + 52)
    ctx.fillRect(hx, hy, 4, 3)
    ctx.fillStyle = "#ff9a1e"
    ctx.fillRect(hx - 1, hy + 1, 6, 2)
    ctx.globalAlpha = 1
    if (pose.hurt) {
      ctx.fillStyle = "#fff6d2"
      ctx.fillRect(hx - 4, hy - 2, 2, 1)
      ctx.fillRect(hx + 6, hy + 1, 1, 2)
      ctx.fillStyle = "#ff6a18"
      ctx.fillRect(hx - 6, hy + 3, 1, 1)
    }
    const sparks = pose.hurt ? 5 : charging ? 4 : 3
    const beat = Math.floor(this.phoenixClock * 9)
    for (let i = 0; i < sparks; i++) {
      if ((beat + i) % 3 === 0) continue
      const side = i % 2 === 0 ? -1 : 1
      const along = 30 + ((i * 13) % 16)
      const ex = Math.round(x + 60 + side * along)
      const ey = Math.round(y + 44 - ((beat + i) % 4))
      ctx.fillStyle = i % 3 === 0 ? "#fffef2" : i % 3 === 1 ? "#ffd24a" : "#ff9a1e"
      ctx.fillRect(ex, ey, 1, 1)
    }
    if (spr === up && beat % 2 === 0) {
      ctx.fillStyle = "#fffef2"
      ctx.fillRect(Math.round(x + 18), Math.round(y + 36), 1, 1)
      ctx.fillRect(Math.round(x + 102), Math.round(y + 36), 1, 1)
      ctx.fillStyle = "#ffd24a"
      ctx.fillRect(Math.round(x + 16), Math.round(y + 34), 1, 1)
      ctx.fillRect(Math.round(x + 104), Math.round(y + 34), 1, 1)
    }
    ctx.restore()
  },

  drawTitanGlow(
    this: Game,
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    flags: { open: boolean; hurt: boolean; attack: boolean },
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 2.4)
    const core = flags.open ? "#fff6d2" : pulse > 0.62 || flags.attack ? "#fff6d2" : "#ffb024"
    ctx.fillStyle = core
    ctx.fillRect(x + 52, y + 60, 4, 2)
    ctx.fillStyle = flags.open ? "#fff6d2" : "#ff5a12"
    ctx.fillRect(x + 53, y + 60, 2, 2)
    const cracks: [number, number, number][] = [
      [46, 48, 0],
      [64, 52, 1.4],
      [38, 72, 2.2],
      [72, 78, 0.8],
      [54, 86, 1.8],
    ]
    for (const crack of cracks) {
      const glow = 0.5 + 0.5 * Math.sin(this.time * 2.1 + crack[2])
      if (glow < 0.45 && !flags.hurt && !this.titanRage) continue
      ctx.fillStyle = glow > 0.75 || flags.hurt || this.titanRage ? "#fff6d2" : "#ffb024"
      ctx.fillRect(x + crack[0], y + crack[1], 2, 1)
    }
    if (flags.hurt) {
      ctx.fillStyle = "#fff6d2"
      ctx.fillRect(x + 40, y + 50, 2, 2)
      ctx.fillRect(x + 70, y + 66, 2, 2)
      ctx.fillRect(x + 54, y + 44, 1, 1)
    }
    for (let i = 0; i < 4; i++) {
      const life = (this.time * 0.35 + i * 0.23) % 1
      const ex = x + [28, 78, 48, 64][i]! + Math.round(Math.sin(this.time + i) )
      const ey = y + 40 - Math.floor(life * 18)
      if (ey < 16) continue
      ctx.globalAlpha = 1 - life
      ctx.fillStyle = life < 0.4 ? "#fff6d2" : "#ff5a12"
      ctx.fillRect(ex, ey, 1, 1)
      ctx.globalAlpha = 1
    }
  },

  drawTitanDrips(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const streams = [
      [x + 16, y + 96],
      [x + 90, y + 100],
      [x + 54, y + 88],
    ]
    const lake = 130
    for (let i = 0; i < streams.length; i++) {
      const stream = streams[i]!
      const fall = (this.time * 18 + i * 7) % 28
      const dy = stream[1] + fall
      if (dy < lake) {
        ctx.fillStyle = fall % 5 === 0 ? "#fff6d2" : "#ff5a12"
        ctx.fillRect(stream[0], dy, 2, 2)
      } else {
        const splash = (this.time * 3 + i) % 1
        if (splash < 0.35) {
          ctx.fillStyle = "#fff6d2"
          ctx.fillRect(stream[0] - 1, lake, 4, 1)
          ctx.fillRect(stream[0], lake - 1, 1, 1)
        }
      }
    }
  },

  drawTitanBody(
    this: Game,
    ctx: CanvasRenderingContext2D,
    anchorX: number,
    head: number,
    flags: { look: number; face: number; open: boolean; hurt: boolean; attack: boolean; crust: number; lakeHeat?: number },
  ): void {
    const spr = this.titan
    if (spr) {
      const breath = Math.round(Math.sin(this.time * 1.15))
      const y = Math.round(head) + breath
      const x = Math.round(anchorX - spr.width / 2)
      const rim = TITAN_RIM
      this.drawCrater(ctx, flags.lakeHeat ?? 1)
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 16, W, rim - 16)
      ctx.clip()
      ctx.imageSmoothingEnabled = false
      this.drawTitanRows(ctx, spr, x, y, flags.look, flags.attack, flags.hurt)
      this.drawTitanGlow(ctx, x, y, flags)
      this.drawTitanLife(ctx, spr, x, y, flags.hurt)
      this.drawTitanEyes(ctx, x, y, flags.look, flags.attack)
      ctx.restore()
      this.drawTitanWaterline(ctx, x, y, spr)
      this.drawLavaRipple(ctx, anchorX, rim + 3, this.time % 1.6, 0.6)
      this.drawTitanDrips(ctx, x, y)
      return
    }
    const ox = Math.round(anchorX) - 80
    const crust = flags.crust
    const px = (x: number, y: number, w: number, h: number, color: string) => {
      if (y > 168 || y < 16 || w <= 0 || h <= 0) return
      ctx.fillStyle = color
      ctx.fillRect(x + ox, y, w, h)
    }
    const boulder = (x: number, y: number, w: number, h: number) => {
      const top = Math.max(y, 18)
      const bot = Math.min(y + h, crust)
      if (bot - top < 3 || w < 4) return
      const stone = flags.hurt && Math.floor(this.time * 16) % 2 === 0 ? "#4a2820" : "#140c0c"
      px(x, top, w, bot - top, stone)
      px(x, top, w, 1, "#ffb024")
      px(x, top, 1, bot - top, "#ff5a12")
      px(x + w - 1, top, 1, bot - top, "#ff5a12")
      px(x + 1, bot - 1, w - 2, 1, "#ffb024")
      px(x + 2, top + 1, Math.max(1, w - 4), 1, "#3a241c")
    }
    const flow = (x: number, y: number, h: number, phase: number, wide = 4) => {
      const shift = Math.floor(this.time * 8 + phase) % 6
      for (let i = 0; i < h; i++) {
        const y0 = y + i
        if (y0 >= Math.min(crust, 166)) break
        const hot = (i + shift) % 5 === 0
        px(x - 1, y0, wide + 2, 1, "#6a1408")
        px(x, y0, wide, 1, "#ff5a12")
        px(x + 1, y0, Math.max(2, wide - 2), 1, hot ? "#fff6d2" : "#ffb024")
      }
    }
    const look = flags.look
    boulder(2, head + 46, 22, 16)
    boulder(6, head + 58, 20, 16)
    boulder(0, head + 70, 24, 16)
    boulder(8, head + 82, 18, 18)
    boulder(136, head + 46, 22, 16)
    boulder(134, head + 58, 20, 16)
    boulder(136, head + 70, 24, 16)
    boulder(132, head + 82, 18, 18)
    boulder(16, head + 32, 28, 18)
    boulder(116, head + 32, 28, 18)
    boulder(36, head + 36, 26, 18)
    boulder(98, head + 36, 26, 18)
    boulder(54, head + 34, 52, 22)
    boulder(42, head + 52, 28, 20)
    boulder(90, head + 52, 28, 20)
    boulder(60, head + 48, 40, 26)
    boulder(48, head + 70, 22, 22)
    boulder(90, head + 72, 22, 20)
    boulder(64, head + 72, 32, 24)
    boulder(58, head + 92, 20, 16)
    boulder(82, head + 94, 18, 14)
    boulder(56 + look, head + 2, 14, 16)
    boulder(90 + look, head + 2, 14, 16)
    boulder(64 + look, head + 12, 32, 20)
    boulder(68 + look, head + 24, 24, 8)
    const glow = 0.5 + 0.5 * Math.sin(this.time * 7)
    const core = flags.open || (flags.attack && glow > 0.35) ? "#fff6d2" : "#ffb024"
    px(70, head + 56, 20, 16, "#ff5a12")
    px(73, head + 59, 14, 10, core)
    px(77, head + 61, 6, 6, "#fff6d2")
    if (flags.face > 0.15) {
      const eye = flags.face > 0.4 ? "#fff6d2" : "#ff5a12"
      px(72 + look * 2, head + 18, 5, 3, eye)
      px(86 + look * 2, head + 18, 5, 3, eye)
    }
    const pour = flags.attack || flags.open || flags.face > 0.5
    px(74 + look, head + 26, 12, pour ? 6 : 3, "#ff5a12")
    if (pour) px(76 + look, head + 27, 8, 3, "#fff6d2")
    flow(76, head + 30, 26, 0, 6)
    flow(75, head + 72, 42, 1, 6)
    flow(22, head + 34, 52, 2, 4)
    flow(128, head + 34, 52, 3, 4)
    flow(6, head + 50, 46, 1, 4)
    flow(146, head + 50, 46, 4, 4)
    flow(12, head + 90, 20, 2, 5)
    flow(138, head + 90, 20, 0, 5)
    flow(58, head + 6, 12, 2, 3)
    flow(98, head + 6, 12, 4, 3)
    if (flags.hurt) {
      px(66, head + 20, 2, 2, "#fff6d2")
      px(98, head + 40, 2, 2, "#ffb024")
    }
  },

  titanRisePose(this: Game, t: number): { head: number; mask: number; clear: boolean; u: number } {
    const u = clamp((t - 1.15) / 2.45, 0, 1)
    const climb = u < 0.72 ? Math.pow(u / 0.72, 1.35) * 0.78 : 0.78 + (1 - Math.pow(1 - (u - 0.72) / 0.28, 2)) * 0.22
    const head = Math.round(lerp(162, 30, climb))
    return { head, mask: 0, clear: head <= 90 && u > 0.22, u }
  },

  /* The titan's entrance: the crater fades in sealed under dark crust with
     glowing cracks, which spread and melt as the ground shakes; it erupts (a
     fountain, a shockwave across the lake, a flash and arcing lava), and the
     titan rises through a bulge of lava with lava pouring off it. */
  drawMoltenRise(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.stage !== 30 || this.wave !== "boss" || this.eruptPlayed || this.eruptT <= 0) return
    const t = this.eruptT
    const wake = clamp(t / 1.15, 0, 1)
    const blasted = t >= 1.15
    const age = t - 1.15
    const pose = this.titanRisePose(t)
    const heat = blasted ? 0.7 + 0.3 * clamp(age / 0.8, 0, 1) : 0.05 + wake * wake * 0.55
    this.drawCrater(ctx, heat, clamp(t / 0.35, 0, 1))
    const cx = CRATER.x
    const cy = CRATER.y - 2
    if (!blasted) {
      // Lava pushing up under the crust: a growing, pulsing glow in the middle.
      const r = 3 + wake * 16 + Math.sin(this.time * 18) * wake * 2
      const rows = Math.max(1, Math.round(r * 0.32))
      for (let dy = -rows; dy <= rows; dy++) {
        const half = Math.round(r * Math.sqrt(1 - (dy / (rows + 0.5)) ** 2))
        ctx.globalAlpha = 0.3 + wake * 0.5
        ctx.fillStyle = "#ffb024"
        ctx.fillRect(cx - half, cy + dy, half * 2 + 1, 1)
        if (Math.abs(dy) <= rows / 2) {
          ctx.fillStyle = "#fff6d2"
          ctx.fillRect(cx - Math.round(half / 2), cy + dy, Math.round(half / 2) * 2 + 1, 1)
        }
      }
      ctx.globalAlpha = 1
      return
    }
    // The eruption: a lava fountain, a shockwave across the lake and arcing lava.
    if (age < 0.75) {
      const tall = Math.round(70 * (1 - age / 0.75) * Math.min(1, age / 0.08))
      // A flame: swelling from the crater, swaying and flickering, rounding
      // off to a point, with layers from red to white-hot down its heart.
      const LAYERS: [string, number][] = [
        ["#b0200a", 1],
        ["#ff5a12", 0.78],
        ["#ffb024", 0.52],
        ["#fff6d2", 0.26],
      ]
      for (let y = cy - tall; y <= cy; y++) {
        const f = tall > 0 ? (y - (cy - tall)) / tall : 1
        const sway = Math.sin(this.time * 9 + y * 0.12) * 2 * (1 - f) + Math.sin(this.time * 31 + y * 0.6) * 0.6
        const flick = Math.sin(this.time * 40 + y * 0.9) * 0.7
        // Round at the tip, widest low down, pinched a little at the foot.
        const shape = Math.sqrt(Math.min(1, f * 3)) * (1 - Math.max(0, f - 0.85) * 1.5)
        const base = (6 + f * 6) * shape + flick
        for (const [col, k] of LAYERS) {
          const half = base * k
          if (half < 0.4) continue
          ctx.fillStyle = col
          ctx.fillRect(Math.round(cx + sway - half), y, Math.max(1, Math.round(half * 2)), 1)
        }
      }
      // Tongues of fire licking up off the tip.
      for (let i = 0; i < 5; i++) {
        const p = (this.time * 2.4 + i / 5) % 1
        const x = cx + Math.sin(i * 2.1 + this.time * 5) * 4
        const y = cy - tall - p * 14
        const r = (1 - p) * 2.4
        ctx.globalAlpha = 1 - p
        ctx.fillStyle = p < 0.4 ? "#ffb024" : "#ff5a12"
        ctx.beginPath()
        ctx.arc(x, y, Math.max(0.6, r), 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    this.drawLavaRipple(ctx, cx, cy + 2, age * 0.8, 1.4)
    this.drawLavaRipple(ctx, cx, cy + 2, age * 0.8 - 0.25, 1)
    if (age < 1.6) {
      for (let i = 0; i < 16; i++) {
        const dir = i % 2 === 0 ? -1 : 1
        const vx = dir * (18 + ((i * 7) % 9) * 9)
        const vy = -70 - ((i * 5) % 6) * 14
        const x = Math.round(cx + vx * age)
        const y = Math.round(cy - 6 + vy * age + 120 * age * age)
        if (y > H - 14 || x < 1 || x > W - 2) continue
        // A round blob of lava with a short trail.
        ctx.fillStyle = "#ff5a12"
        ctx.fillRect(x, y - 2, 1, 1)
        ctx.fillRect(x - 1, y, 3, 1)
        ctx.fillRect(x, y - 1, 1, 3)
        ctx.fillStyle = i % 3 === 0 ? "#fff6d2" : "#ffb024"
        ctx.fillRect(x, y, 1, 1)
      }
      for (let i = 0; i < 6; i++) {
        const dir = i % 2 === 0 ? -1 : 1
        const x = Math.round(cx + dir * (26 + (i % 3) * 18) * age)
        const y = Math.round(cy - 4 + (-46 - (i % 3) * 12) * age + 80 * age * age)
        if (y > H - 14 || x < 2 || x > W - 4) continue
        // A lump of rock, rounded, glowing on top.
        ctx.fillStyle = i % 2 === 0 ? "#140c0c" : "#3a2018"
        ctx.fillRect(x + 1, y, 2, 1)
        ctx.fillRect(x, y + 1, 4, 1)
        ctx.fillRect(x + 1, y + 2, 2, 1)
        ctx.fillStyle = "#ff5a12"
        ctx.fillRect(x + 1, y, 1, 1)
      }
    }
    if (!this.reduced && age < 0.25) {
      ctx.globalAlpha = (1 - age / 0.25) * 0.32
      ctx.fillStyle = "#fff6d2"
      ctx.fillRect(0, 16, W, H - 32)
      ctx.globalAlpha = 1
    }
    if (t < 1.2) return
    const spr = this.titan
    const head = pose.head
    const flags = { open: pose.clear, hurt: false, attack: pose.clear }
    const rim = TITAN_RIM
    if (!spr) {
      this.drawTitanBody(ctx, 80, head, { look: 0, face: pose.clear ? 1 : 0, ...flags, crust: rim })
      return
    }
    const y = head
    const x = Math.round(80 - spr.width / 2)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, 16, W, rim - 16)
    ctx.clip()
    ctx.imageSmoothingEnabled = false
    this.drawTitanRows(ctx, spr, x, y, 0, false, false)
    this.drawTitanGlow(ctx, x, y, flags)
    if (pose.clear) this.drawTitanEyes(ctx, x, y, 0, true)
    // Lava dripping off its horns, shoulders and arms as it rises, easing off as it drains.
    const pour = 1 - clamp((pose.u - 0.6) / 0.4, 0, 1)
    if (pour > 0) {
      const spots: [number, number][] = [
        [6, 56],
        [17, 46],
        [31, 34],
        [36, 6],
        [72, 6],
        [77, 34],
        [91, 46],
        [102, 56],
      ]
      spots.forEach(([px, py], n) => {
        const fall = ((this.time * 1.7 + n * 0.29) % 1) * 22
        const sx = x + px
        const sy = Math.round(y + py + fall)
        if (sy >= rim || (n * 37) % 100 > pour * 100) return
        ctx.fillStyle = "#ff5a12"
        ctx.fillRect(sx, sy - 3, 1, 3)
        ctx.fillStyle = "#fff6d2"
        ctx.fillRect(sx, sy, 1, 2)
      })
    }
    ctx.restore()
    if (y < rim && y + spr.height > rim) {
      // A bulge of lava where it breaks the surface, settling as it finishes rising.
      const push = Math.sin(Math.min(1, pose.u) * Math.PI) * 0.8 + 0.2 * (1 - pose.u)
      const half = spr.width / 2 + 6
      for (let i = -half; i <= half; i++) {
        const k = 1 - (i / half) * (i / half)
        const h = Math.round(push * 6 * k + (Math.sin(this.time * 9 + i * 0.5) + 1) * 0.6)
        if (h <= 0) continue
        const sx = Math.round(80 + i)
        ctx.fillStyle = "#ff5a12"
        ctx.fillRect(sx, rim - h + 1, 1, h)
        ctx.fillStyle = h > 4 ? "#fff6d2" : "#ffb024"
        ctx.fillRect(sx, rim - h, 1, 1)
      }
      this.drawTitanWaterline(ctx, x, y, spr)
    }
    this.drawLavaRipple(ctx, 80, rim + 3, (t * 1.6) % 0.9, 1)
    this.drawLavaRipple(ctx, 80, rim + 3, ((t * 1.6) % 0.9) + 0.45, 0.8)
    this.drawTitanDrips(ctx, x, y)
  },

  phoenixSide(this: Game): number {
    return this.bossAimX >= W / 2 ? 1 : -1
  },

  phoenixWing(this: Game, e: Enemy, side: number): { x: number; y: number } {
    return { x: e.x + side * 46, y: e.y - 18 }
  },

  dragonMouth(this: Game, e: Enemy): { x: number; y: number; aim: number } {
    if (this.phoenix) {
      const chest = this.bossAct === "nova" || this.bossAct === "barrage"
      const head = chest ? 58 : 60
      const sy = chest ? 54 : 40
      return { x: e.x + head - 60, y: e.y + sy - 60, aim: 0 }
    }
    const chest = this.bossAct === "nova"
    const head = chest ? 38 : 37
    const sy = chest ? 26 : 14
    const dw = 76 * 2
    const dh = 52 * 2
    return { x: e.x + head * 2 + 1 - dw / 2, y: e.y + sy * 2 + 1 - dh / 2, aim: 0 }
  },

  dragonFlame(this: Game, e: Enemy, k: number): { lane: number; half: number; y0: number; y1: number; depth: number; dir: number; safe: number } {
    const side = this.phoenixSide()
    const tip = this.phoenixWing(e, side)
    const sweep = k < 0.32 ? 0 : clamp((k - 0.32) / 0.42, 0, 1)
    const lane = lerp(tip.x + side * 10, clamp(this.bossAimX, 18, W - 18), 0.35 + sweep * 0.65)
    return { lane, half: 8, y0: tip.y, y1: 176, depth: sweep, dir: side, safe: side > 0 ? 24 : W - 24 }
  },

  trimPhoenixSkirt(this: Game, spr: HTMLCanvasElement): { canvas: HTMLCanvasElement; tips: { x: number; y: number; dx: number; dy: number; len: number; hot: boolean; seed: number }[] } {
    const hit = this.phoenixFeathers.get(spr)
    if (hit) return hit
    const w = spr.width
    const h = spr.height
    const g = spr.getContext("2d")
    const blank = { canvas: spr, tips: [] as { x: number; y: number; dx: number; dy: number; len: number; hot: boolean; seed: number }[] }
    if (!g || w < 8) {
      this.phoenixFeathers.set(spr, blank)
      return blank
    }
    const src = g.getImageData(0, 0, w, h)
    const data = src.data
    const opaque = (x: number, y: number) => data[(y * w + x) * 4 + 3] > 20
    const raised = spr === this.phoenixUp
    const ycut = raised ? 68 : 72
    const yskirt = raised ? 74 : 76
    const tailLo = 44
    const tailHi = 75
    const lows: number[] = []
    for (let x = 0; x < w; x++) {
      let last = 0
      for (let y = 0; y < ycut; y++) if (opaque(x, y)) last = y
      lows.push(last)
    }
    const hem = lows.slice()
    for (let x = 0; x < w; x++) {
      const window: number[] = []
      for (let i = Math.max(0, x - 2); i < Math.min(w, x + 3); i++) window.push(lows[i])
      window.sort((a, b) => a - b)
      hem[x] = window[window.length >> 1]
    }
    const out = document.createElement("canvas")
    out.width = w
    out.height = h
    const og = out.getContext("2d")
    if (!og) return blank
    og.imageSmoothingEnabled = false
    const img = og.createImageData(w, h)
    const dst = img.data
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        if (data[i + 3] < 16) continue
        if (y >= ycut - 6 && y < yskirt && (x < tailLo - 4 || x > tailHi + 4) && y > hem[x] + 1) continue
        dst[i] = data[i]
        dst[i + 1] = data[i + 1]
        dst[i + 2] = data[i + 2]
        dst[i + 3] = data[i + 3]
      }
    }
    const raw: { x: number; y: number }[] = []
    for (let x = 2; x < w - 2; x++) {
      if (x >= 40 && x <= 80) continue
      const y = hem[x]
      if (y < hem[x - 1] || y < hem[x + 1] || y <= hem[x - 2] || y < hem[x + 2] - 1) continue
      raw.push({ x, y })
    }
    const tips: { x: number; y: number; dx: number; dy: number; len: number; hot: boolean; seed: number }[] = []
    for (const point of raw) {
      const prev = tips[tips.length - 1]
      if (prev && Math.abs(prev.x - point.x) < 4) {
        if (point.y > prev.y) tips[tips.length - 1] = { ...prev, x: point.x, y: point.y }
        continue
      }
      const side = point.x < 60 ? -1 : 1
      const outward = hem[Math.min(w - 1, Math.max(0, point.x + side * 2))]
      const dy = outward < point.y - 1 ? -1 : outward > point.y + 1 ? 1 : 0
      const hot = Math.abs(point.x - 60) > 36
      tips.push({ x: point.x, y: point.y, dx: side, dy, len: 1, hot, seed: point.x * 0.17 + point.y * 0.05 })
    }
    og.putImageData(img, 0, 0)
    const packed = { canvas: out, tips }
    this.phoenixFeathers.set(spr, packed)
    return packed
  },

  drawSolarCharge(
    this: Game,
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    k: number,
    tips: { x: number; y: number; dx: number; dy: number; seed: number }[],
  ): void {
    const glow = k / 0.4
    for (const tip of tips) {
      const hot = Math.floor(this.time * 14 + tip.seed) % 2 === 0
      ctx.fillStyle = hot ? "#fffef2" : "#ffe566"
      ctx.fillRect(x + tip.x, y + tip.y, 1, 1)
      ctx.fillRect(x + tip.x + Math.round(tip.dx * 2), y + tip.y + Math.round(tip.dy * 2), 1, 1)
      ctx.fillStyle = "#ff9a1e"
      ctx.fillRect(x + tip.x + Math.round(tip.dx), y + tip.y + Math.round(tip.dy), 1, 1)
    }
    for (let i = 0; i < 7; i++) {
      for (const side of [-1, 1]) {
        const tipX = x + 60 + side * 46
        const tipY = y + 42
        const ang = i * 1.35 + side
        const rad = (1 - Math.min(1, glow)) * (8 + (i % 3) * 5)
        const ex = Math.round(tipX + Math.cos(ang + this.time * 2) * rad)
        const ey = Math.round(tipY + Math.sin(ang) * rad * 0.55 + (1 - glow) * 8)
        ctx.globalAlpha = 0.35 + glow * 0.65
        ctx.fillStyle = i % 2 === 0 ? "#fff3b0" : "#ff9a1e"
        ctx.fillRect(ex, ey, 1, 1)
      }
    }
    ctx.globalAlpha = 1
  },

  drawSolarBolt(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, vx: number, vy: number): void {
    const len = Math.hypot(vx, vy) || 1
    const ux = vx / len
    const uy = vy / len
    const px = -uy
    const py = ux
    const fx = Math.round(x)
    const fy = Math.round(y)
    const put = (s: number, o: number, color: string) => {
      ctx.fillStyle = color
      ctx.fillRect(fx + Math.round(ux * s + px * o), fy + Math.round(uy * s + py * o), 1, 1)
    }
    put(-5, 0, "#9a1810")
    put(-4, 0, "#ff6a18")
    put(-3, -1, "#ff9a1e")
    put(-3, 0, "#ffd24a")
    put(-3, 1, "#ff9a1e")
    put(-2, -2, "#c42812")
    put(-2, -1, "#ffd24a")
    put(-2, 0, "#ffe566")
    put(-2, 1, "#ffd24a")
    put(-2, 2, "#c42812")
    put(-1, -2, "#ff9a1e")
    put(-1, -1, "#ffe566")
    put(-1, 0, "#fffef2")
    put(-1, 1, "#ffe566")
    put(-1, 2, "#ff9a1e")
    put(0, -3, "#ff6a18")
    put(0, -2, "#ffd24a")
    put(0, -1, "#fffef2")
    put(0, 0, "#fffef2")
    put(0, 1, "#fffef2")
    put(0, 2, "#ffd24a")
    put(0, 3, "#ff6a18")
    put(1, -2, "#ff9a1e")
    put(1, -1, "#ffe566")
    put(1, 0, "#fffef2")
    put(1, 1, "#ffe566")
    put(1, 2, "#ff9a1e")
    put(2, -1, "#ffd24a")
    put(2, 0, "#ffe566")
    put(2, 1, "#ffd24a")
    put(3, 0, "#fffef2")
  },

  drawQuill(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, vx: number, vy: number): void {
    const len = Math.hypot(vx, vy) || 1
    const ux = vx / len
    const uy = vy / len
    const px = -uy
    const py = ux
    const fx = Math.round(x)
    const fy = Math.round(y)
    const flick = Math.floor(this.time * 12 + fx) % 2
    const put = (s: number, o: number, color: string) => {
      ctx.fillStyle = color
      ctx.fillRect(fx + Math.round(ux * s + px * o), fy + Math.round(uy * s + py * o), 1, 1)
    }
    put(-7, 0, flick ? "#6a100c" : "#3a0808")
    put(-6, 0, "#9a1810")
    put(-5, flick ? 1 : -1, "#c42812")
    put(-4, 0, "#ff6a18")
    put(-3, 0, "#9a1810")
    put(-2, -1, "#c42812")
    put(-2, 0, "#ff6a18")
    put(-2, 1, "#c42812")
    put(-1, -1, "#ff6a18")
    put(-1, 0, "#ff9a1e")
    put(-1, 1, "#ff6a18")
    put(0, -2, "#9a1810")
    put(0, -1, "#ff6a18")
    put(0, 0, "#ffd24a")
    put(0, 1, "#ff6a18")
    put(0, 2, "#9a1810")
    put(1, -2, "#c42812")
    put(1, -1, "#ff9a1e")
    put(1, 0, "#fff3b0")
    put(1, 1, "#ff9a1e")
    put(1, 2, "#c42812")
    put(2, -2, "#9a1810")
    put(2, -1, "#ff6a18")
    put(2, 0, "#ffd24a")
    put(2, 1, "#ff6a18")
    put(2, 2, "#9a1810")
    put(3, -1, "#ff9a1e")
    put(3, 0, "#fff6c8")
    put(3, 1, "#ff9a1e")
    put(4, 0, "#fff3b0")
    put(5, 0, "#fffef2")
    if (flick) put(-6, 2, "#ffc83a")
  },

  drawSolarCore(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, k: number): void {
    const grow = clamp(k / 0.2, 0, 1)
    const flash = k > 0.16
    const cx = x + 60
    const cy = y + 58
    const rings = [8, 12, 16]
    for (const rad of rings) {
      if (grow < (rad - 6) / 12) continue
      const n = rad * 2
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + this.time * 1.6
        if (i % 2 === 0) continue
        ctx.fillStyle = i % 4 === 1 ? "#fff6c8" : "#ffc83a"
        ctx.fillRect(Math.round(cx + Math.cos(a) * rad), Math.round(cy + Math.sin(a) * rad * 0.72), 1, 1)
      }
    }
    const rad = 3 + Math.round(grow * 3)
    for (let oy = -rad; oy <= rad; oy++) {
      for (let ox = -rad; ox <= rad; ox++) {
        const d = Math.hypot(ox, oy)
        if (d > rad) continue
        ctx.fillStyle = flash || d < 1.4 ? "#fffef2" : d < rad * 0.65 ? "#ffe566" : "#ff9a1e"
        ctx.fillRect(cx + ox, cy + oy, 1, 1)
      }
    }
    if (flash) {
      ctx.fillStyle = "#fffef2"
      ctx.fillRect(cx - 8, cy, 3, 1)
      ctx.fillRect(cx + 6, cy, 3, 1)
      ctx.fillRect(cx, cy - 7, 1, 3)
      ctx.fillRect(cx, cy + 5, 1, 3)
      ctx.fillStyle = "#fff6c8"
      ctx.fillRect(cx - 2, cy - 1, 5, 3)
    }
  },

  /* A ring of fire: a burning band with a dark edge (so it shows against the
     sun and the bird), a hot white core, flames licking off it, and a bright
     gate on each side of its gap. It fades in as it bursts out of the bird's
     chest so it doesn't hide the bird. The deadly part is just the band. */
  drawSolarRing(this: Game, ctx: CanvasRenderingContext2D, b: Bullet): void {
    const rx = b.hunt
    if (rx < 4) return
    const scale = 0.92
    const from = b.arc + b.wide
    const to = b.arc + Math.PI * 2 - b.wide
    const born = clamp((rx - 10) / 36, 0.25, 1)
    const band = (width: number, color: string) => {
      ctx.lineWidth = width
      ctx.strokeStyle = color
      ctx.beginPath()
      ctx.ellipse(b.x, b.y, rx, rx * scale, 0, from, to)
      ctx.stroke()
    }
    ctx.save()
    ctx.lineCap = "round"
    ctx.globalAlpha = born
    // A soft heat glow around it.
    ctx.globalCompositeOperation = "lighter"
    band(9, "rgba(255, 110, 30, 0.16)")
    ctx.globalCompositeOperation = "source-over"
    // Dark edge, burning band, hot core.
    band(5, "rgba(40, 6, 2, 0.6)")
    band(3.5, "#e8380e")
    band(2, "#ffa024")
    band(0.9, "#fff3c0")
    // Flames licking off the band.
    const circ = Math.max(24, Math.ceil(rx * 1.6))
    const t = this.time
    for (let i = 0; i < circ; i++) {
      const a = from + ((to - from) * (i + 0.5)) / circ
      const lick = Math.sin(t * 13 + i * 2.7) * 0.5 + 0.5
      if (lick < 0.35) continue
      const c = Math.cos(a)
      const sn = Math.sin(a)
      const out = rx + 2 + lick * 2.5
      ctx.fillStyle = lick > 0.8 ? "#fff0b0" : lick > 0.55 ? "#ffb000" : "#ff5a12"
      ctx.fillRect(Math.round(b.x + c * out), Math.round(b.y + sn * out * scale), 1, 1)
    }
    // The gates: a bright post of fire on each side of the gap.
    for (const a of [from, to]) {
      const gx = b.x + Math.cos(a) * rx
      const gy = b.y + Math.sin(a) * rx * scale
      ctx.globalCompositeOperation = "lighter"
      const g = ctx.createRadialGradient(gx, gy, 0, gx, gy, 7)
      g.addColorStop(0, "rgba(255, 240, 180, 0.8)")
      g.addColorStop(1, "rgba(255, 140, 30, 0)")
      ctx.fillStyle = g
      ctx.fillRect(gx - 7, gy - 7, 14, 14)
      ctx.globalCompositeOperation = "source-over"
      ctx.fillStyle = "#fffef2"
      ctx.fillRect(Math.round(gx) - 1, Math.round(gy) - 1, 2, 2)
    }
    ctx.restore()
  },

  /* Before and while the rings fly, gold markers on the floor show where each
     ring's gap will pass: the next one glows bright, later ones are dim
     outlines, and each goes out once its ring has passed. */
  drawRingGates(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.wave !== "boss" || this.bossPattern !== 5 || this.bossFall > 0) return
    const gates: number[] = []
    for (const b of this.bullets) {
      if (!b.alive || b.friendly || b.style !== "ring") continue
      const sn = Math.sin(b.arc)
      if (sn < 0.2) continue
      const reach = (166 - b.y) / (0.92 * sn)
      if (b.hunt > reach + 6) continue
      gates.push(b.x + Math.cos(b.arc) * reach)
    }
    if (this.bossAct === "ring") gates.push(...this.phoenixRingAims.slice(this.cannonWave))
    gates.forEach((gx, i) => {
      const next = i === 0
      const x = Math.round(gx)
      const floor = H - 18
      ctx.save()
      if (next) {
        // A shaft of gold light rising from the safe spot.
        const a = 0.3 + 0.15 * Math.sin(this.time * 10)
        ctx.globalCompositeOperation = "lighter"
        const shaft = ctx.createLinearGradient(0, floor - 40, 0, floor)
        shaft.addColorStop(0, "rgba(255, 190, 60, 0)")
        shaft.addColorStop(1, `rgba(255, 190, 60, ${a})`)
        ctx.fillStyle = shaft
        ctx.fillRect(x - 7, floor - 40, 14, 40)
        ctx.fillStyle = `rgba(255, 220, 120, ${a * 0.6})`
        ctx.fillRect(x - 3, floor - 40, 6, 40)
        ctx.globalCompositeOperation = "source-over"
      }
      ctx.globalAlpha = next ? 1 : 0.45
      ctx.fillStyle = next ? "#fff0b0" : "#ffb000"
      // Corner brackets on the floor marking the safe spot.
      ctx.fillRect(x - 10, floor - 2, 3, 1)
      ctx.fillRect(x - 10, floor - 4, 1, 2)
      ctx.fillRect(x + 8, floor - 2, 3, 1)
      ctx.fillRect(x + 10, floor - 4, 1, 2)
      // Pips show the order: one for the next ring, two for the one after...
      for (let p = 0; p <= i; p++) ctx.fillRect(x - i * 2 + p * 4, floor + 1, 2, 1)
      ctx.restore()
    })
  },

  flickerFeatherTips(
    this: Game,
    ctx: CanvasRenderingContext2D,
    ox: number,
    oy: number,
    tips: { x: number; y: number; dx: number; dy: number; len: number; hot: boolean; seed: number }[],
    spread: boolean,
  ): void {
    const tick = Math.floor(this.time * 10)
    for (const tip of tips) {
      const on = Math.sin(this.time * 9 + tip.seed) > 0.05
      if (!on && !tip.hot) continue
      const x = Math.round(ox + tip.x)
      const y = Math.round(oy + tip.y)
      ctx.fillStyle = tip.hot ? "#fffef2" : "#ffe566"
      ctx.fillRect(x, y, 1, 1)
      if (tip.hot && on) {
        ctx.fillStyle = "#ffd24a"
        ctx.fillRect(x + tip.dx, y + tip.dy, 1, 1)
      }
      if (!spread || !tip.hot || tick % 3 !== Math.abs(Math.round(tip.seed * 2)) % 3) continue
      ctx.fillStyle = tick % 2 === 0 ? "#fffef2" : "#ff9a1e"
      ctx.fillRect(x + tip.dx * 2, y + tip.dy * 2, 1, 1)
    }
  },

  phoenixBeak(this: Game, e: Enemy): { x: number; y: number } {
    return { x: e.x, y: e.y - 12 }
  },

  paintBeakWarn(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, k: number): void {
    const ix = Math.round(x)
    const iy = Math.round(y)
    const tick = Math.floor(this.time * 18)
    const tip = 2 + (k > 0.18 ? 1 : 0)
    ctx.fillStyle = "#fffef2"
    ctx.fillRect(ix, iy, 1, 1)
    ctx.fillStyle = "#ffe566"
    ctx.fillRect(ix - 1, iy + 1, 1, 1)
    ctx.fillRect(ix + 1, iy + 1, 1, 1)
    ctx.fillStyle = "#ffd24a"
    ctx.fillRect(ix, iy + 1, 1, 1)
    ctx.fillStyle = tick % 2 === 0 ? "#fffef2" : "#ff9a1e"
    ctx.fillRect(ix, iy + tip, 1, 1)
    if (tick % 3 !== 0) return
    ctx.fillStyle = "#ffd24a"
    ctx.fillRect(ix - 2, iy, 1, 1)
    ctx.fillRect(ix + 2, iy, 1, 1)
  },

  drawPhoenixBreath(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.bossPattern !== 5 || this.wave !== "boss") return
    const e = this.enemies.find((en) => en.alive && en.pattern === 5)
    const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 0
    if (!e || this.mode !== "playing" || this.bossActDur <= 0 || this.bossFall > 0) return
    const charging =
      (this.bossAct === "flare" && k > 0.08 && k < 0.28) ||
      (this.bossAct === "nova" && k > 0.08 && k < 0.28) ||
      (this.bossAct === "barrage" && k > 0.08 && k < 0.26)
    if (!charging) return
    if (this.bossAct === "flare") {
      this.paintWingSolar(ctx, e, -1)
      this.paintWingSolar(ctx, e, 1)
      return
    }
    this.paintBeakWarn(ctx, this.phoenixBeak(e).x, this.phoenixBeak(e).y, k)
    if (this.bossAct !== "barrage") return
    this.paintWingSolar(ctx, e, -1)
    this.paintWingSolar(ctx, e, 1)
  },

  paintWingSolar(this: Game, ctx: CanvasRenderingContext2D, e: Enemy, side: number): void {
    const tip = this.phoenixWing(e, side)
    const tick = Math.floor(this.time * 14)
    const x = Math.round(tip.x)
    const y = Math.round(tip.y)
    ctx.fillStyle = "#fffef2"
    ctx.fillRect(x, y, 1, 1)
    ctx.fillStyle = "#ffd24a"
    ctx.fillRect(x + side, y + 1, 1, 1)
    if (tick % 2 === 0) {
      ctx.fillStyle = "#ffe566"
      ctx.fillRect(x + side * 2, y, 1, 1)
    }
    if (tick % 4 !== 0) return
    ctx.fillStyle = "#fffef2"
    ctx.fillRect(x + side, y - 2, 1, 1)
    ctx.fillStyle = "#ff9a1e"
    ctx.fillRect(x - side, y + 2, 1, 1)
  },

  dragonJaw(this: Game, e: Enemy, k: number): { x: number; y: number; reach: number; mouthX: number; mouthY: number } {
    const reach = k < 0.4 ? 0 : k < 0.58 ? (k - 0.4) / 0.18 : k < 0.76 ? 1 - (k - 0.58) / 0.18 : 0
    const mouth = this.dragonMouth(e)
    return {
      x: lerp(mouth.x, this.bossAimX, clamp(reach, 0, 1)),
      y: lerp(mouth.y, 158, clamp(reach, 0, 1)),
      reach: clamp(reach, 0, 1),
      mouthX: mouth.x,
      mouthY: mouth.y,
    }
  },

  drawDragonTell(this: Game, _ctx: CanvasRenderingContext2D): void {
    return
  },

  drawFlare(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.bossPattern === 5) return
    if (this.wave !== "boss" || this.bossAct !== "flare" || this.bossActDur <= 0) return
    const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
    const solar = this.bossPattern === 5
    const x = Math.round(solar ? this.bossLane : this.bossAimX)
    if (k < 0.56) {
      const on = Math.floor(this.time * 14) % 2 === 0
      ctx.fillStyle = on ? "#ffb000" : "#6a3010"
      if (solar) {
        ctx.fillRect(x - 8, 18, 1, 148)
        ctx.fillRect(x + 8, 18, 1, 148)
      } else {
        ctx.fillRect(x - 20, 148, 3, 3)
        ctx.fillRect(x + 16, 148, 3, 3)
      }
      return
    }
    if (k < 0.7 && solar) {
      ctx.fillStyle = Math.floor(this.time * 20) % 2 === 0 ? "#ff8040" : "#fff0a0"
      ctx.fillRect(x - 6, 22, 12, 146)
    }
  },

  drawCoreFire(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.bossPattern !== 7 || this.wave !== "boss" || this.bossFall > 0 || this.mode !== "playing") return
    const act = this.bossAct
    if (act !== "cannons" && act !== "barrage" && act !== "overload" && act !== "dive" && act !== "meteor") return
    if (this.bossActDur <= 0) return
    const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
    const blink = Math.floor(this.time * 12) % 2 === 0
    if (act === "cannons" && k < 0.28) return
    if (act === "cannons" && k < 0.5) {
      const x = Math.round(this.bossX)
      ctx.fillStyle = blink ? "#fff6d2" : "#ff5a12"
      ctx.fillRect(x - 28, Math.round(this.bossY) + 10, 3, 2)
      ctx.fillRect(x + 24, Math.round(this.bossY) + 10, 3, 2)
      return
    }
    if (act === "cannons") {
      const x = Math.round(this.bossX)
      ctx.fillStyle = "#fff6d2"
      if (k < 0.62) ctx.fillRect(x - 28, Math.round(this.bossY) + 12, 2, 3)
      else ctx.fillRect(x + 24, Math.round(this.bossY) + 12, 2, 3)
      return
    }
    if (act === "barrage" && k >= 0.32 && k < 0.52) {
      const x = Math.round(this.bossX)
      const y = Math.round(this.bossY) + 8
      const phase = this.enemies.find((e) => e.alive && e.kind === "mega")
      const radial = !!phase && phase.hpMax > 0 && phase.hp / phase.hpMax <= 0.3
      const charge = clamp((k - 0.32) / 0.2, 0, 1)
      const w = 2 + Math.round(charge * (radial ? 6 : 3))
      ctx.fillStyle = blink ? "#fff6d2" : "#ff5a12"
      ctx.fillRect(x - (w >> 1), y - 6, w, 3)
      ctx.fillStyle = blink ? "#ffb024" : "#3a1408"
      const marks = radial ? [-22, -8, 8, 22] : [-24, -8, 8, 24]
      for (const dx of marks) ctx.fillRect(x + Math.round(dx * 0.25), y, 2, 2)
      ctx.fillStyle = "#7ee0ff"
      ctx.fillRect(x - 3, 154, 6, 2)
      return
    }
    if (act === "overload" && k >= 0.34 && k < 0.58) {
      const lane = Math.round(this.overloadLane)
      const charge = clamp((k - 0.34) / 0.24, 0, 1)
      ctx.fillStyle = blink ? "#ffb024" : "#3a1408"
      for (let y = 44; y < 148; y += 6) ctx.fillRect(lane, y, 1, 1)
      ctx.fillStyle = "#7ee0ff"
      ctx.fillRect(lane - 6, 150, 2, 3)
      ctx.fillRect(lane + 4, 150, 2, 3)
      const w = 2 + Math.round(charge * 4)
      ctx.fillStyle = blink ? "#fff6d2" : "#ff5a12"
      ctx.fillRect(Math.round(this.bossX) - (w >> 1), Math.round(this.bossY) - 2, w, 3)
    }
    if (act === "dive" && k < 0.64) {
      const locked = Math.round(this.bossAimX)
      const x = k < 0.46 ? locked : Math.round(this.bossX)
      const charging = k >= 0.46
      ctx.fillStyle = blink ? (charging ? "#fff6d2" : "#ffb024") : "#3a1408"
      const top = charging ? Math.round(this.bossY) + 16 : 42
      for (let y = top; y < 150; y += charging ? 4 : 6) ctx.fillRect(x, y, 1, charging ? 2 : 1)
      ctx.fillStyle = "#7ee0ff"
      ctx.fillRect(x - 6, 98, 2, 2)
      ctx.fillRect(x + 4, 98, 2, 2)
      if (charging) {
        ctx.fillStyle = blink ? "#fff6d2" : "#ff5a12"
        ctx.fillRect(x - 1, Math.round(this.bossY) + 12, 3, 3)
      }
    }
    if (act === "meteor" && k < 0.46) {
      const x = Math.round(this.bossX)
      const y = 90
      const charge = clamp(k / 0.46, 0, 1)
      const w = 2 + Math.round(charge * 4)
      ctx.fillStyle = blink ? "#fff6d2" : "#ff5a12"
      ctx.fillRect(x - (w >> 1), y, w, 3)
      ctx.fillStyle = "#ffb024"
      const spin = Math.floor(this.time * 8) % 4
      const bits = [
        [x - 4, y - 2],
        [x + 3, y - 1],
        [x - 3, y + 3],
        [x + 2, y + 3],
      ]
      const bit = bits[spin]!
      ctx.fillRect(bit[0], bit[1], 2, 2)
    }
  },

  drawRift(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.bossPattern !== 7 || this.wave !== "boss" || this.bossAct !== "rift" || this.bossActDur <= 0) return
    const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
    if (k < 0.22 || k > 0.7) return
    const cols = [18, 42, 66, 94, 118, 142]
    if (k < 0.48) {
      const blink = Math.floor(this.time * 10) % 2 === 0
      cols.forEach((x) => {
        if (Math.abs(x - this.riftGap) < 22) return
        ctx.fillStyle = blink ? "#ffb024" : "#4a2010"
        for (let y = 148; y < 166; y += 4) ctx.fillRect(x, y, 1, 2)
      })
      ctx.fillStyle = "#7ee0ff"
      ctx.fillRect(Math.round(this.riftGap) - 1, 162, 3, 2)
      return
    }
    ctx.fillStyle = "#fff6d2"
    cols.forEach((x) => {
      if (Math.abs(x - this.riftGap) < 22) return
      ctx.fillRect(x, 36, 1, 2)
    })
  },

  drawMeteor(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, vx: number, vy: number): void {
    const px = x | 0
    const py = y | 0
    const len = Math.hypot(vx, vy) || 1
    const tx = Math.round((-vx / len) * 10)
    const ty = Math.round((-vy / len) * 10)
    ctx.fillStyle = "#6a1408"
    ctx.fillRect(px + (tx >> 1), py + (ty >> 1), 2, 2)
    ctx.fillStyle = "#ffb024"
    ctx.fillRect(px + tx, py + ty, 2, 2)
    ctx.fillStyle = "#050308"
    ctx.fillRect(px - 8, py - 6, 16, 12)
    ctx.fillRect(px - 6, py - 9, 12, 4)
    ctx.fillRect(px - 5, py + 5, 11, 4)
    ctx.fillStyle = "#1a0c0a"
    ctx.fillRect(px - 7, py - 5, 14, 10)
    ctx.fillRect(px - 5, py - 8, 10, 3)
    ctx.fillRect(px - 4, py + 5, 9, 3)
    ctx.fillStyle = "#3a2018"
    ctx.fillRect(px - 6, py - 6, 3, 2)
    ctx.fillRect(px + 3, py + 4, 3, 2)
    ctx.fillStyle = "#ff5a12"
    ctx.fillRect(px - 2, py - 4, 2, 8)
    ctx.fillRect(px - 1, py - 1, 4, 2)
    ctx.fillStyle = "#ffb024"
    ctx.fillRect(px - 1, py - 2, 3, 4)
    ctx.fillStyle = "#fff6d2"
    ctx.fillRect(px, py - 1, 2, 2)
  },

  drawTitanRocks(this: Game, ctx: CanvasRenderingContext2D): void {
    for (const rock of this.titanRocks) {
      if (rock.life <= 0) continue
      const x = rock.x | 0
      const y = rock.y | 0
      const s = rock.big ? 6 : 4
      ctx.globalAlpha = Math.min(1, rock.life * 1.6)
      ctx.fillStyle = "#140c0c"
      ctx.fillRect(x, y, s, s)
      ctx.fillStyle = "#ff5a12"
      ctx.fillRect(x + 1, y + 1, s - 2, s - 2)
      ctx.fillStyle = "#fff1c2"
      ctx.fillRect(x + (s >> 1) - 1, y + (s >> 1) - 1, 2, 2)
    }
    ctx.globalAlpha = 1
  },
}

export type DrawFireBossesMethods = typeof drawFireBossesMethods
