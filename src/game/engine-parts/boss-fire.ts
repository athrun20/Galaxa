import type { Game } from "@/game/engine"
import { type Bullet, type Enemy, W, clamp, lerp } from "./shared"

// Dragon, solar and phoenix boss attacks.
// These are methods of Game; engine.ts attaches them to Game.prototype.
export const bossFireMethods = {
  glideCore(this: Game, e: Enemy, k: number, span: number, toX: number, toY: number): void {
    const d = 0.5 - 0.5 * Math.cos(Math.PI * clamp(k / span, 0, 1))
    e.x = lerp(this.bossFromX, toX, d)
    e.y = lerp(this.bossFromY, toY, d) + Math.sin(this.time * 1.15) * (1 - d)
  },

  runDragonHover(this: Game, e: Enemy, k: number): void {
    this.bossPose = "idle"
    const burst = Math.min(1, k / 0.4)
    const d = 0.5 - 0.5 * Math.cos(Math.PI * burst)
    const bob = Math.sin(this.time * 2.2) * 1.2
    e.x = lerp(this.bossFromX, this.bossLane, d)
    e.y = 86 + bob
  },

  runDragonBreath(this: Game, e: Enemy, k: number): void {
    const side = this.phoenixSide()
    e.diveSide = side
    const perch = side > 0 ? W - 58 : 58
    const glide = clamp(k / 0.3, 0, 1)
    const d = 0.5 - 0.5 * Math.cos(Math.PI * glide)
    e.x = lerp(this.bossFromX, perch, d)
    e.y = 86
    if (k < 0.26) {
      this.bossPose = "idle"
      if (!e.shotB) {
        e.shotB = true
        this.sfx.novaCharge()
      }
      return
    }
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.35)
    const step = 1 + Math.floor((k - 0.28) / 0.1)
    if (k > 0.28 && step > this.cannonWave && step <= 4) {
      this.cannonWave = step
      const flame = this.dragonFlame(e, k)
      const lane = clamp(flame.lane, 28, W - 28)
      const left = this.phoenixWing(e, -1)
      const right = this.phoenixWing(e, 1)
      this.launchBreath(left.x, left.y + 4, clamp(lane - 18, 16, W - 16))
      this.launchBreath(right.x, right.y + 4, clamp(lane + 18, 16, W - 16))
      if (step === 1) this.sfx.flame()
    }
    if (k > 0.84) {
      this.bossPose = "idle"
      e.open = true
    }
  },

  runDragonBite(this: Game, e: Enemy, k: number): void {
    if (k < 0.22) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 28, W - 28)
        this.sfx.novaCharge()
      }
      e.y = lerp(this.bossFromY, 36, k / 0.22)
      return
    }
    if (k < 0.46) {
      this.bossPose = "attack"
      const d = (k - 0.22) / 0.24
      e.x = lerp(this.bossFromX, this.bossAimX, d)
      e.y = lerp(36, 54, d)
      return
    }
    e.x = this.bossAimX
    e.y = 50
    this.bossPose = "attack"
    const jaw = this.dragonJaw(e, k)
    if (jaw.reach > 0.9 && Math.abs(this.player.x - jaw.x) <= 8 && this.player.y >= jaw.y - 14) {
      this.nickMaw(this.player.x, 1)
    }
    if (k > 0.72) {
      const back = clamp((k - 0.72) / 0.28, 0, 1)
      e.y = lerp(58, 40, back)
      this.bossPose = "idle"
      e.open = true
    }
  },

  runDragonSolar(this: Game, e: Enemy, k: number): void {
    const from = e.diveSide > 0 ? 58 : W - 58
    const to = clamp(this.bossAimX || this.player.x, 58, W - 58)
    if (k < 0.16) {
      this.bossPose = "idle"
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 58, W - 58)
        this.sfx.novaCharge()
      }
      this.glideCore(e, k, 0.16, from, 28)
      return
    }
    if (k < 0.3) {
      this.bossPose = "idle"
      e.x = from
      e.y = 24
      return
    }
    if (k < 0.68) {
      this.bossPose = "move"
      const d = (k - 0.3) / 0.38
      const exit = from < W / 2 ? W - 58 : 58
      e.x = lerp(from, d < 0.7 ? to : exit, d < 0.7 ? d / 0.7 : (d - 0.7) / 0.3)
      e.y = d < 0.55 ? lerp(24, 118, d / 0.55) : lerp(118, 34, (d - 0.55) / 0.45)
      if (!e.shotA && d > 0.48) {
        e.shotA = true
        this.nickMaw(e.x, 16)
        this.sfx.flame()
      }
      return
    }
    this.bossPose = "idle"
    const back = clamp((k - 0.68) / 0.32, 0, 1)
    e.x = from < W / 2 ? W - 58 : 58
    e.y = lerp(34, 38, back)
    if (k > 0.86) e.open = true
  },

  nickMaw(this: Game, x: number, reach: number): void {
    if (!this.player.alive || this.player.invuln > 0 || this.mode !== "playing") return
    if (Math.abs(this.player.x - x) > reach) return
    if (this.shieldT > 0) {
      this.pingShield()
      return
    }
    this.killPlayer()
  },

  launchBreath(this: Game, x: number, y: number, aimX: number): void {
    const dx = aimX - x
    const dy = 168 - y
    const len = Math.hypot(dx, dy) || 1
    this.armFoe(x, y, (dx / len) * 15, (dy / len) * 66, 1, "orb")
  },

  runDragonBarrage(this: Game, e: Enemy, k: number): void {
    e.x = this.bossFromX
    e.y = 86
    if (k < 0.26) {
      this.bossPose = "idle"
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 28, W - 28)
        this.sfx.novaCharge()
      }
      return
    }
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.3)
    if (!e.shotA) {
      e.shotA = true
      const aim = clamp(this.bossAimX, 28, W - 28)
      const left = this.phoenixWing(e, -1)
      const right = this.phoenixWing(e, 1)
      const mouth = this.dragonMouth(e)
      this.launchBreath(left.x, left.y, aim - 22)
      this.launchBreath(mouth.x, mouth.y + 4, aim)
      this.launchBreath(right.x, right.y, aim + 22)
      this.sfx.flame()
    }
    if (k > 0.82) {
      this.bossPose = "idle"
      e.open = true
    }
  },

  runSolarFeathers(this: Game, e: Enemy, k: number): void {
    e.x = this.bossFromX
    e.y = 86
    if (this.bossFall > 0 || !e.alive || e.hp <= 0) {
      for (const b of this.bullets) if (b.alive && !b.friendly && b.style === "quill") b.alive = false
      return
    }
    if (k < 0.4) {
      this.bossPose = "idle"
      // Aim at the player until the feathers fly; it locks on a moment before.
      if (k < 0.3) this.bossAimX = clamp(this.player.x, 24, W - 24)
      if (!e.shotB) {
        e.shotB = true
        this.sfx.novaCharge()
      }
      return
    }
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.28)
    if (!e.shotA && this.mode === "playing") {
      e.shotA = true
      this.launchSolarFeathers(e)
      this.sfx.flame()
    }
    if (k > 0.78) {
      this.bossPose = "idle"
      e.open = true
    }
  },

  launchSolarFeathers(this: Game, e: Enemy): void {
    for (const q of this.solarFeatherPaths(e, this.bossAimX)) this.armFoe(q.x, q.y, q.vx, q.vy, 1, "quill")
  },

  // Where each of the nine feathers starts, lands and how fast it flies (also used to show the warning).
  solarFeatherPaths(this: Game, e: Enemy, aimX: number): { x: number; y: number; land: number; vx: number; vy: number }[] {
    const tier = this.bossPhase(e)
    const speed = tier >= 3 ? 58 : tier >= 2 ? 52 : 46
    const wide = tier >= 3 ? 1.18 : tier >= 2 ? 1.08 : 1
    const aim = clamp(aimX, 36, W - 36)
    const lane: Record<number, number> = { [-4]: 18, [-3]: 40, [-2]: 58, [-1]: 76, 1: 100, 2: 118, 3: 136, 4: 148 }
    const out: { x: number; y: number; land: number; vx: number; vy: number }[] = []
    for (const slot of [-4, -3, -2, -1, 0, 1, 2, 3, 4]) {
      const mag = Math.abs(slot)
      const side = Math.sign(slot)
      const ox = slot === 0 ? 0 : side * (18 + mag * 8)
      const oy = slot === 0 ? -4 : -40 + (4 - mag) * 8
      const x = clamp(e.x + ox, 10, W - 10)
      const y = e.y + oy
      const spread = slot === 0 ? aim : 80 + (lane[slot]! - 80) * wide
      const land = clamp(spread, 12, W - 12)
      const drop = mag === 0 || mag === 4 ? speed : mag === 2 ? speed * 0.9 : speed * 0.8
      const dx = land - x
      const dy = 172 - y
      const len = Math.hypot(dx, dy) || 1
      const scale = drop / (dy / len)
      out.push({ x, y, land, vx: (dx / len) * scale, vy: (dy / len) * scale })
    }
    return out
  },

  runSolarRings(this: Game, e: Enemy, k: number): void {
    e.x = this.bossFromX
    e.y = 86
    if (this.bossFall > 0 || !e.alive || e.hp <= 0) {
      for (const b of this.bullets) if (b.alive && !b.friendly && b.style === "ring") b.alive = false
      return
    }
    if (k < 0.24) {
      this.bossPose = "idle"
      if (!e.shotB) {
        e.shotB = true
        this.sfx.novaCharge()
        // Plan where each ring's gap will land, so the floor can show it ahead of time.
        this.phoenixRingAims = [0, 1, 2].map((i) => this.solarRingAim(e, i))
      }
      return
    }
    this.bossPose = "idle"
    const marks = [0.24, 0.38, 0.52]
    if (this.mode === "playing" && this.cannonWave < 3 && k >= marks[this.cannonWave]!) {
      this.launchSolarRing(e, this.cannonWave)
      this.cannonWave += 1
      this.phoenixRingAt = this.time
      this.sfx.phoenixRing()
      this.bump(0.18)
    }
    if (k > 0.72) e.open = true
  },

  // Where ring number `index` leaves its gap on the floor.
  solarRingAim(this: Game, e: Enemy, index: number): number {
    const ratio = e.hpMax > 0 ? e.hp / e.hpMax : 1
    const order = ratio <= 0.3 ? [1, 2, 0] : ratio <= 0.5 ? [2, 0, 1] : [0, 1, 2]
    const slot = order[index] ?? 0
    const aims = [clamp(e.x - 32, 28, W - 28), clamp(e.x + 32, 28, W - 28), clamp(e.x, 28, W - 28)]
    return aims[slot] ?? e.x
  },

  launchSolarRing(this: Game, e: Enemy, index: number): void {
    const ratio = e.hpMax > 0 ? e.hp / e.hpMax : 1
    const pace = ratio <= 0.3 ? 1.22 : ratio <= 0.5 ? 1.12 : 1
    const aim = this.phoenixRingAims[index] ?? this.solarRingAim(e, index)
    const y0 = e.y - 2
    const arc = Math.atan2((166 - y0) / 0.92, aim - e.x)
    let rings = 0
    for (const b of this.bullets) if (b.alive && !b.friendly && b.style === "ring") rings++
    if (rings >= 3) return
    const b = this.allocBullet()
    if (!b) return
    b.alive = true
    b.friendly = false
    b.pierce = false
    b.style = "ring"
    b.hits.length = 0
    b.hunt = 14
    b.arc = arc
    b.wide = 0.42
    b.x = e.x
    b.y = y0
    b.vx = 42 * pace
    b.vy = 8 * pace
  },

  ringHitsPlayer(this: Game, b: Bullet, phw: number): boolean {
    const rx = b.hunt
    if (rx < 8) return false
    const samples: [number, number][] = [
      [-phw, 0],
      [0, 0],
      [phw, 0],
      [0, -5],
      [0, 5],
    ]
    for (const [ox, oy] of samples) {
      const dx = this.player.x + ox - b.x
      const sy = (this.player.y + oy - b.y) / 0.92
      const dist = Math.hypot(dx, sy)
      if (Math.abs(dist - rx) > 3.2) continue
      const a = Math.atan2(sy, dx)
      const d = Math.atan2(Math.sin(a - b.arc), Math.cos(a - b.arc))
      if (Math.abs(d) >= b.wide) return true
    }
    return false
  },

  phoenixDiveMarks(this: Game, ratio: number): { commit: number; strike: number; pause: number; unfold: number } {
    return ratio <= 0.25
      ? { commit: 0.18, strike: 0.27, pause: 0.36, unfold: 0.5 }
      : { commit: 0.24, strike: 0.33, pause: 0.42, unfold: 0.56 }
  },

  phoenixDiveFold(this: Game, k: number, marks: { commit: number; pause: number; unfold: number }): number {
    const full = 0.7
    if (k < marks.commit) return (k / Math.max(0.05, marks.commit)) * full
    if (k < marks.pause) return full
    if (k < marks.unfold) return full * (1 - (k - marks.pause) / Math.max(0.04, marks.unfold - marks.pause))
    return 0
  },

  phoenixDiveBank(this: Game, k: number, marks: { commit: number; unfold: number }): number {
    const aim = k < marks.commit ? this.bossAimX : this.swoopX
    let bank = clamp((aim - this.bossFromX) / 78, -0.34, 0.34)
    if (k >= marks.unfold) bank *= 1 - clamp((k - marks.unfold) / 0.16, 0, 1)
    return bank
  },

  phoenixWingAngle(this: Game, x: number, y: number, fold: number): number {
    if (fold < 0.015) return 0
    const vert = clamp((78 - y) / 12, 0, 1)
    if (vert <= 0) return 0
    const v = vert * vert * (3 - 2 * vert)
    const t = x < 60 ? clamp((48 - x) / 32, 0, 1) : clamp((x - 72) / 32, 0, 1)
    if (t <= 0) return 0
    return fold * (t * t * (3 - 2 * t)) * v
  },

  swoopFolded(this: Game, x: number, y: number, fold: number): { x: number; y: number; mag: number } {
    const mag = this.phoenixWingAngle(x, y, fold)
    if (mag <= 0.0008) return { x, y, mag }
    const left = x < 60
    const ox = left ? 50 : 70
    const oy = 50
    const c = Math.cos(mag)
    const s = Math.sin(mag)
    const dx = x - ox
    const dy = y - oy
    if (left) return { x: ox + dx * c - dy * s, y: oy + dx * s + dy * c, mag }
    return { x: ox + dx * c + dy * s, y: oy - dx * s + dy * c, mag }
  },

  swoopForward(this: Game, x: number, y: number, fold: number, bank: number): { x: number; y: number } {
    const folded = this.swoopFolded(x, y, fold)
    let px = folded.x
    let py = folded.y
    if (Math.abs(bank) > 0.01) {
      const c = Math.cos(bank)
      const s = Math.sin(bank)
      const dx = px - 60
      const dy = py - 54
      px = 60 + dx * c - dy * s
      py = 54 + dx * s + dy * c
    }
    return { x: px, y: py }
  },

  swoopBridge(
    this: Game,
    data: Uint8ClampedArray,
    bw: number,
    bh: number,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    si: number,
    src: Uint8ClampedArray,
    pad: number,
  ): void {
    let x = Math.round(x0) + pad
    let y = Math.round(y0) + pad
    const bx = Math.round(x1) + pad
    const by = Math.round(y1) + pad
    const dx = Math.abs(bx - x)
    const dy = Math.abs(by - y)
    const sx = bx >= x ? 1 : -1
    const sy = by >= y ? 1 : -1
    let err = dx - dy
    for (let steps = 0; steps < 6; steps++) {
      if (x >= 0 && y >= 0 && x < bw && y < bh) {
        const di = (y * bw + x) * 4
        if (data[di + 3] < 16) {
          data[di] = src[si]
          data[di + 1] = src[si + 1]
          data[di + 2] = src[si + 2]
          data[di + 3] = src[si + 3]
        }
      }
      if (x === bx && y === by) break
      const e2 = 2 * err
      if (e2 > -dy) {
        err -= dy
        x += sx
      }
      if (e2 < dx) {
        err += dx
        y += sy
      }
    }
  },

  swoopThreat(this: Game, e: Enemy): boolean {
    if (this.bossAct !== "swoop" || this.swoopHit || this.bossFall > 0) return false
    const ratio = e.hpMax > 0 ? e.hp / e.hpMax : 1
    const marks = this.phoenixDiveMarks(ratio)
    const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 0
    if (k < marks.commit || k > marks.pause) return false
    const fold = this.phoenixDiveFold(k, marks)
    const bank = this.phoenixDiveBank(k, marks)
    const phw = this.player.dual ? 13 : 6
    const spots: [number, number, number][] = [
      [60, 98, 8],
      [60, 108, 6],
    ]
    for (const [sx, sy, r] of spots) {
      const p = this.swoopForward(sx, sy, fold, bank)
      const wx = e.x - 60 + p.x
      const wy = e.y - 60 + p.y
      if (Math.abs(wx - this.player.x) <= phw + r && Math.abs(wy - this.player.y) <= 5 + r * 0.4) return true
    }
    return false
  },

  runPhoenixDive(this: Game, e: Enemy, k: number): void {
    const ratio = e.hpMax > 0 ? e.hp / e.hpMax : 1
    const marks = this.phoenixDiveMarks(ratio)
    const homeX = this.bossFromX
    const homeY = 86
    if (this.bossFall > 0 || !e.alive || e.hp <= 0) return
    if (k < marks.commit) {
      this.bossPose = "idle"
      e.x = homeX
      e.y = homeY
      this.bossAimX = clamp(this.player.alive ? this.player.x : this.bossAimX, 28, W - 28)
      if (!e.shotB) {
        e.shotB = true
        this.sfx.novaCharge()
      }
      return
    }
    if (!e.shotA) {
      e.shotA = true
      const aim = clamp(this.player.alive ? this.player.x : this.bossAimX, 28, W - 28)
      this.bossAimX = aim
      this.swoopX = clamp(homeX + clamp(aim - homeX, -58, 58), 50, W - 50)
      this.swoopY = 122
      this.swoopHit = false
      this.sfx.phoenixDive()
      this.bump(0.28)
    }
    if (k < marks.strike) {
      this.bossPose = "attack"
      const u = clamp((k - marks.commit) / Math.max(0.04, marks.strike - marks.commit), 0, 1)
      const ease = 1 - (1 - u) * (1 - u)
      e.x = lerp(homeX, this.swoopX, ease)
      e.y = lerp(homeY, this.swoopY, ease)
      this.phoenixSwoopTrail(e, true)
      return
    }
    if (k < marks.unfold) {
      e.x = this.swoopX
      e.y = this.swoopY
      this.bossPose = "idle"
      if (!this.swoopBurst) {
        this.swoopBurst = true
        this.burst(e.x, e.y + 28, "#ffd24a", 8)
        this.burst(e.x, e.y + 36, "#ff6a18", 6)
      }
      return
    }
    this.bossPose = "move"
    const u = clamp((k - marks.unfold) / Math.max(0.08, 1 - marks.unfold), 0, 1)
    const ease = u * u * (3 - 2 * u)
    e.x = lerp(this.swoopX, homeX, ease)
    e.y = lerp(this.swoopY, homeY, ease)
    if (u < 0.6) this.phoenixSwoopTrail(e, false)
    if (k > 0.86) e.open = true
  },
}

export type BossFireMethods = typeof bossFireMethods
