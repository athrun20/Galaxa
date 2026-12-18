import type { Game } from "@/game/engine"
import { type Bullet, type Enemy, H, W, clamp, easeInOut, lerp } from "./shared"

// Leviathan and frost boss attacks.
// These are methods of Game; engine.ts attaches them to Game.prototype.
export const bossIceMethods = {
  runIce(this: Game, e: Enemy, k: number, tier: number): void {
    if (k < 0.24) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.24)
      e.x = lerp(this.bossFromX, W / 2, d)
      e.y = lerp(this.bossFromY, 28, d)
      return
    }
    if (k < 0.46) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.28)
      e.x = W / 2
      e.y = 28
      if (!e.shotB) {
        e.shotB = true
        this.iceGap = clamp(this.player.x, 28, W - 28)
        this.sfx.iceCharge()
      }
      return
    }
    if (k < 0.62) {
      this.bossPose = "attack"
      e.x = W / 2
      e.y = 30
      if (!e.shotA) {
        e.shotA = true
        const drop = tier >= 3 ? 28 : 22
        for (const x of this.iceCols()) {
          if (Math.abs(x - this.iceGap) < 20) continue
          this.armFoe(x, e.y + 8, 0, drop, 0.9, "ice")
        }
        this.sfx.ice()
        this.sfx.pulseMusic(0.82, 0.36)
      }
      return
    }
    this.bossPose = "idle"
    e.open = true
    e.x = W / 2
    e.y = 30
  },

  leviMouth(this: Game, x: number, y: number): { x: number; y: number } {
    const flipped = this.bossAct === "breath" ? this.frostFace : x < W * 0.45
    return { x: x + (flipped ? 16 : -16), y: y + 20 }
  },

  frostMouth(this: Game, mx?: number, my?: number): { x: number; y: number } {
    // Defaults are applied here, not in the parameter list, so TypeScript can
    // read this method's type without first resolving Game (avoids a type cycle).
    const x = mx ?? this.bossX
    const y = my ?? this.bossY
    const flipped = this.frostFace
    return { x: x + (flipped ? 2 : -2), y: y + 13 }
  },

  breathCone(this: Game, mouthX: number, mouthY: number, y: number): { half: number; cx: number; t: number } {
    const reach = Math.max(28, H - 18 - mouthY)
    const t = clamp((y - mouthY) / reach, 0, 1)
    const half = 2 + Math.round(t * 14)
    const wobble = Math.round(Math.sin(this.time * 8 + (y - mouthY) * 0.31) * (1 + t))
    return { half, cx: mouthX + wobble, t }
  },

  // How far the frost breath reaches below the mouth: it shoots out over the
  // first moment of the attack and draws back at the end.
  breathReach(this: Game, mouthY: number, k: number): number {
    const full = Math.max(28, H - 18 - mouthY)
    const grow = clamp((k - 0.26) / 0.05, 0, 1)
    const fade = clamp((0.78 - k) / 0.04, 0, 1)
    return Math.round(full * Math.min(grow, fade))
  },

  runFrostBreath(this: Game, e: Enemy, k: number): void {
    if (k < 0.06) {
      this.frostHit = false
      this.frostFace = e.x < W * 0.45
      const goRight = e.x < W / 2
      // Keep the whole head on screen at both ends of the sweep.
      const [lo, hi] = this.frostFace ? [34, 114] : [46, 126]
      this.frostFrom = goRight ? lo : hi
      this.frostTo = goRight ? hi : lo
    }
    const y = Math.max(this.bossFromY, 46)
    if (k < 0.26) {
      const d = easeInOut(clamp(k / 0.2, 0, 1))
      e.x = lerp(this.bossFromX, this.frostFrom, d)
      e.y = y
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.4)
      if (!e.shotB) {
        e.shotB = true
        this.sfx.iceCharge()
      }
      return
    }
    if (k < 0.78) {
      // Enraged, it sweeps across and back again in the same time.
      const d0 = (k - 0.26) / 0.52
      const d = this.leviRage ? (d0 < 0.5 ? d0 * 2 : 2 - d0 * 2) : d0
      const eased = d * d * (3 - 2 * d)
      e.x = lerp(this.frostFrom, this.frostTo, eased)
      e.y = y
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.45)
      if (!e.shotA) {
        e.shotA = true
        this.sfx.ice()
      }
      const mouth = this.frostMouth(e.x, e.y)
      const cone = this.breathCone(mouth.x, mouth.y, this.player.y)
      const reach = this.breathReach(mouth.y, k)
      const touching =
        this.player.y > mouth.y + 10 && this.player.y <= mouth.y + reach && Math.abs(this.player.x - cone.cx) <= cone.half
      if (touching) {
        if (!this.frostHit) {
          this.frostHit = true
          this.nickFrost()
        }
      } else this.frostHit = false
      if (!this.reduced && Math.floor(this.time * 14) % 2 === 0) {
        const fall = 18 + (Math.floor(this.time * 14) % 5) * 16
        const at = this.breathCone(mouth.x, mouth.y, mouth.y + fall)
        this.mote(at.cx + (Math.floor(this.time * 9) % 2 === 0 ? at.half : -at.half), mouth.y + fall, "#d8f4ff")
      }
      return
    }
    this.frostHit = false
    this.bossPose = "idle"
    e.x = this.leviRage ? this.frostFrom : this.frostTo
    e.y = y
  },

  runCrystalVolley(this: Game, e: Enemy, k: number): void {
    e.x = this.bossFromX
    e.y = this.bossFromY
    if (k < 0.16) {
      this.bossPose = "idle"
      return
    }
    if (k < 0.42) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.36)
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 18, W - 18)
        this.sfx.iceCharge()
      }
      if (!this.reduced && Math.floor(this.time * 16) % 2 === 0) {
        const mouth = this.leviMouth(e.x, e.y)
        const side = (Math.floor(this.time * 16) % 5) - 2
        this.mote(mouth.x + side * 2, mouth.y + 3, side % 2 === 0 ? "#d8f4ff" : "#7ee8ff")
      }
      return
    }
    this.bossPose = "attack"
    if (!e.shotA) {
      e.shotA = true
      this.fireCrystalVolley(e)
      this.sfx.ice()
    }
  },

  fireCrystalVolley(this: Game, e: Enemy): void {
    const mouth = this.leviMouth(e.x, e.y)
    const dy = 166 - mouth.y
    const base = Math.atan2(dy, this.bossAimX - mouth.x)
    const spread = [-0.7, -0.46, -0.23, 0, 0.23, 0.46, 0.7]
    const speed = 46
    for (let i = 0; i < spread.length; i++) {
      const a = base + (spread[i] ?? 0)
      this.armShard(mouth.x, mouth.y + 2, Math.cos(a) * speed, Math.sin(a) * speed, a, i)
    }
  },

  armShard(this: Game, x: number, y: number, vx: number, vy: number, spin: number, kind: number): void {
    let shards = 0
    for (const b of this.bullets) if (b.alive && !b.friendly && b.style === "shard") shards++
    if (shards >= 7) return
    const b = this.allocBullet()
    if (!b) return
    b.alive = true
    b.friendly = false
    b.pierce = false
    b.style = "shard"
    b.hits.length = 0
    b.hunt = 0
    b.arc = spin
    b.wide = kind
    b.x = x
    b.y = y
    b.vx = vx
    b.vy = vy
  },

  runGlaze(this: Game, e: Enemy, k: number): void {
    if (k < 0.2) {
      this.bossPose = "move"
      const goRight = e.diveSide > 0
      this.glazeFrom = goRight ? 28 : 96
      this.glazeTo = goRight ? 96 : 28
      const d = easeInOut(k / 0.2)
      e.x = lerp(this.bossFromX, goRight ? 36 : W - 36, d)
      e.y = lerp(this.bossFromY, 26, d)
      this.glazeX = -1
      return
    }
    if (k < 0.44) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      e.x = this.glazeFrom < this.glazeTo ? 36 : W - 36
      e.y = 26
      this.glazeX = -1
      if (!e.shotB) {
        e.shotB = true
        this.sfx.iceWarn()
      }
      return
    }
    if (k < 0.8) {
      this.bossPose = "attack"
      const d = (k - 0.44) / 0.36
      this.glazeX = lerp(this.glazeFrom, this.glazeTo, d)
      e.x = clamp(this.glazeX, 24, W - 24)
      e.y = 28
      if (!e.shotA) {
        e.shotA = true
        this.sfx.iceCharge()
      }
      if (!this.glazeHit && Math.abs(this.player.x - this.glazeX) < 4 && this.player.y > 36) {
        this.glazeHit = true
        this.nickFrost()
      }
      return
    }
    if (this.glazeX >= 0) {
      this.iceBreak(this.glazeX, 72)
      this.glazeX = -1
    }
    this.bossPose = "idle"
    e.open = true
    e.y = 30
  },

  surgeCrests(this: Game): number[] {
    return [4, 8, 13, 7, 17, 11, 21, 9, 16, 23, 12, 19, 8, 15, 22, 10, 6, 14, 5, 3]
  },

  surgeCols(this: Game, b: Bullet): { x: number; top: number; base: number }[] {
    const crests = this.surgeCrests()
    const dir = b.vx < 0 ? -1 : 1
    const base = Math.round(b.y)
    const origin = Math.round(b.x)
    const n = crests.length
    return crests.map((h, i) => {
      const x = origin + (dir > 0 ? i - (n - 1) : n - 1 - i) * 2
      return { x, top: base - h, base }
    })
  },

  runFrozenSurge(this: Game, e: Enemy, k: number): void {
    if (k < 0.06) this.surgeDir = e.x < W / 2 ? 1 : -1
    const dip = k < 0.36 ? clamp(k / 0.2, 0, 1) : clamp((0.92 - k) / 0.28, 0, 1)
    const eased = 0.5 - 0.5 * Math.cos(Math.PI * dip)
    e.x = this.bossFromX
    e.y = lerp(this.bossFromY, Math.min(this.bossFromY + 18, 56), eased)
    if (k < 0.36) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.32)
      if (!e.shotB) {
        e.shotB = true
        this.sfx.iceCharge()
      }
      return
    }
    this.bossPose = "attack"
    const laneBusy = this.bullets.some((b) => b.alive && !b.friendly && (b.style === "ice" || b.style === "shard" || b.style === "glacier"))
    if (!e.shotA && laneBusy) {
      this.bossActT = Math.max(this.bossActT, this.bossActDur * 0.66)
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.armSurge(this.surgeDir)
      this.sfx.ice()
    }
    if (k > 0.78) this.bossPose = "idle"
    if (this.bullets.some((b) => b.alive && !b.friendly && b.style === "surge") && this.bossActT < 0.5) this.bossActT = 0.5
  },

  armSurge(this: Game, dir: number): void {
    for (const b of this.bullets) if (b.alive && !b.friendly && b.style === "surge") return
    const b = this.allocBullet()
    if (!b) return
    b.alive = true
    b.friendly = false
    b.pierce = false
    b.style = "surge"
    b.hits.length = 0
    b.hunt = 0
    b.arc = dir
    b.wide = 0
    b.x = dir > 0 ? -16 : W + 16
    b.y = 168
    b.vx = dir * 44
    b.vy = 0
  },

  iceCols(this: Game): number[] {
    return [22, 54, 86, 118, 146]
  },

  glacierLanes(this: Game): number[] {
    return [22, 50, 80, 110, 138]
  },

  runGlacier(this: Game, e: Enemy, k: number): void {
    e.x = this.bossFromX
    e.y = this.bossFromY
    if (k < 0.08) {
      this.glacierMask = 0
      this.bossPose = "idle"
      return
    }
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.28)
    if (!e.shotB) {
      e.shotB = true
      this.sfx.iceCharge()
    }
    if (k < 0.36) return
    const born = Math.min(5, Math.floor((k - 0.36) / 0.07) + 1)
    const lanes = this.glacierLanes()
    for (let i = 0; i < born; i++) {
      if (this.glacierMask & (1 << i)) continue
      this.glacierMask |= 1 << i
      const x = lanes[i] ?? 80
      this.armGlacier(x, i)
    }
  },

  armGlacier(this: Game, x: number, kind: number): void {
    let n = 0
    for (const b of this.bullets) if (b.alive && !b.friendly && b.style === "glacier") n++
    if (n >= 5) return
    const b = this.allocBullet()
    if (!b) return
    b.alive = true
    b.friendly = false
    b.pierce = false
    b.style = "glacier"
    b.hits.length = 0
    b.hunt = 0
    b.arc = kind * 1.3
    b.wide = kind
    b.x = x
    b.y = 4
    b.vx = 0
    b.vy = 70
  },

  glacierImpact(this: Game, x: number, y: number): void {
    const colors = ["#f4fcff", "#d8f4ff", "#7ee8ff", "#2f5fd0", "#16306a"]
    for (let i = 0; i < 7; i++) {
      const p = this.allocParticle()
      if (!p) break
      const a = (Math.PI * 2 * i) / 7
      const sp = 18 + (i % 3) * 10
      p.alive = true
      p.kind = i === 0 ? "spark" : "ember"
      p.x = x
      p.y = y
      p.px = x
      p.py = y
      p.vx = Math.cos(a) * sp
      p.vy = Math.sin(a) * sp * 0.65 - 8
      p.life = 0.28 + (i % 3) * 0.06
      p.max = p.life
      p.color = colors[i % colors.length] ?? "#d8f4ff"
      p.burst = p.color
      p.big = i < 2
      p.morph = false
      p.form = 0
      p.tx = 0
      p.ty = 0
    }
    this.sfx.iceShatter()
  },

  nickFrost(this: Game): void {
    if (!this.player.alive || this.player.invuln > 0 || this.mode !== "playing") return
    if (this.shieldT > 0) {
      this.pingShield()
      return
    }
    this.killPlayer()
  },

  iceBreak(this: Game, x: number, y: number): void {
    const colors = ["#f4f4f4", "#9ee7ff", "#2f5fd0", "#16306a"]
    for (let i = 0; i < 4; i++) {
      const p = this.allocParticle()
      if (!p) break
      const a = (Math.PI * 2 * i) / 4 + 0.4
      p.alive = true
      p.kind = "ember"
      p.x = x
      p.y = y
      p.px = x
      p.py = y
      p.vx = Math.cos(a) * 28
      p.vy = Math.sin(a) * 28
      p.life = 0.16
      p.max = 0.16
      p.color = colors[i] ?? "#9ee7ff"
      p.burst = p.color
      p.big = false
      p.morph = false
      p.form = 0
    }
    this.sfx.iceShatter()
  },

  bossIce(this: Game, e: Enemy, heavy: boolean): void {
    if (heavy) {
      const fan = [
        { vx: -10, vy: 24 },
        { vx: 0, vy: 28 },
        { vx: 10, vy: 24 },
      ]
      for (const shot of fan) this.armFoe(e.x + shot.vx * 0.2, e.y + 8, shot.vx, shot.vy, 0.9, "ice")
    } else {
      const dx = clamp((this.player.x - e.x) * 0.12, -12, 12)
      this.armFoe(e.x, e.y + 8, dx, 26, 0.9, "ice")
    }
    this.sfx.ice()
  },
}

export type BossIceMethods = typeof bossIceMethods
