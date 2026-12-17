import type { Game } from "@/game/engine"
import { type Enemy, W, clamp, easeInOut, lerp } from "./shared"
import { HOLE_X, HOLE_Y } from "@/game/worlds"

// Void, clone, brood queen and voidwing boss attacks.
// These are methods of Game; engine.ts attaches them to Game.prototype.
export const bossVoidMethods = {
  broodMouth(this: Game, e: Enemy): number {
    return Math.max(22, e.y - 18) + 28
  },

  flyBrood(this: Game, e: Enemy, k: number, hold: number): void {
    const u = clamp(k / Math.max(0.25, hold), 0, 1)
    const ease = 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, u))
    const traveling = u < 1
    const fromX = this.bossFromX
    const fromY = clamp(this.bossFromY, 30, 100)
    const toX = this.bossLane
    const toY = this.broodPerch
    const dx = toX - fromX
    const dy = toY - fromY
    const len = Math.hypot(dx, dy) || 1
    const bulge = Math.sin(ease * Math.PI) * 6
    const baseX = lerp(fromX, toX, ease) + (-dy / len) * bulge
    const baseY = lerp(fromY, toY, ease) + (dx / len) * bulge * 0.35
    const wing = this.time * (traveling ? 3.2 : 5)
    const sway = traveling ? 2 : 2
    const bob = traveling ? 2 : 2
    e.x = clamp(baseX + Math.sin(wing) * sway, 28, W - 28)
    e.y = clamp(baseY + Math.cos(wing * 1.3) * bob, 32, 100)
  },

  runBroodRest(this: Game, e: Enemy, k: number): void {
    this.bossPose = "move"
    this.flyBrood(e, k, 1)
  },

  runBroodAcid(this: Game, e: Enemy, k: number): void {
    this.flyBrood(e, Math.min(k, 0.34), 0.34)
    if (k < 0.42) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.45)
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.bossPose = "attack"
      const y = this.broodMouth(e)
      for (const vx of [-24, 0, 24]) this.armFoe(e.x, y, vx, 32, 1, "acid")
      this.burst(e.x, y, "#c6ff48", 6)
      this.burst(e.x, y + 4, "#3a7818", 4)
      this.sfx.acid()
    }
  },

  runBroodSting(this: Game, e: Enemy, k: number): void {
    this.flyBrood(e, Math.min(k, 0.3), 0.3)
    if (k < 0.36) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.4)
      return
    }
    const marks = [0.38, 0.54, 0.7]
    const want = marks.filter((mark) => k >= mark).length
    if (this.cannonWave < want) {
      this.cannonWave += 1
      this.bossPose = "attack"
      const y = Math.max(22, e.y - 18) + 70
      const dx = this.player.x - e.x
      const dy = Math.max(36, this.player.y - y)
      const len = Math.hypot(dx, dy) || 1
      const sp = 44
      const ox = (this.cannonWave - 2) * 5
      this.armFoe(e.x + ox, y, (dx / len) * sp * 0.32, Math.max(30, (dy / len) * sp), 1, "stinger")
      this.burst(e.x + ox, y, "#ff70e0", 4)
      this.sfx.sting()
    }
  },

  runBroodSwarm(this: Game, e: Enemy, k: number): void {
    this.flyBrood(e, Math.min(k, 0.32), 0.32)
    if (k < 0.4) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.42)
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.bossPose = "attack"
      const y = Math.max(22, e.y - 18) + 66
      const fan = [-22, -8, 8, 22]
      for (const vx of fan) this.armFoe(e.x, y, vx, 14, 1, "drone", 0.46)
      this.burst(e.x, y, "#7ee8d8", 6)
      this.sfx.swarm()
    }
  },

  flyVoidBirth(this: Game, e: Enemy, dt: number): void {
    const rise = 2.15
    this.voidClock = Math.min(rise, this.voidClock + Math.min(dt, 0.034))
    const k = this.voidClock / rise
    const u = k
    this.bossPose = "idle"
    e.open = false
    e.x = HOLE_X
    this.voidScale = lerp(0.22, 1, u)
    e.y = lerp(HOLE_Y - 4, 74, u)
    if (!this.bossEntered && u > 0.82) this.markVoidClear()
    if (k >= 1) {
      this.voidBirth = false
      this.voidScale = 1
      e.x = HOLE_X
      e.y = 74
      e.t = 1
      this.bossMercy = 1.7
    }
  },

  flyBroodBirth(this: Game, e: Enemy): void {
    const rise = 1.05
    const k = clamp(e.t / rise, 0, 1)
    this.bossPose = "idle"
    e.open = false
    const u = easeInOut(k)
    e.x = W / 2 + Math.sin(u * Math.PI) * 10
    e.y = lerp(-8, 40, u)
    if (k >= 1) {
      this.broodBirth = false
      e.x = W / 2
      e.y = 40
      e.t = 1
      if (!this.bossEntered) {
        this.bossEntered = true
        this.bump(0.45)
        this.sfx.swarm()
        this.sfx.screech()
        this.bossState = "BOSS_ACTIVE"
      }
    }
  },

  markVoidClear(this: Game): void {
    this.bossEntered = true
    this.bump(0.45)
    this.sfx.screech()
    this.bossState = "BOSS_ACTIVE"
  },

  runVoidWalk(this: Game, e: Enemy, k: number): void {
    const left = 40
    const right = W - 40
    const from = clamp(this.bossFromX, left, right)
    const far = from < W / 2 ? right : left
    const lane = clamp(this.bossLane, left, right)
    const dest = Math.abs(lane - from) < 28 ? far : lane
    const d = easeInOut(clamp(k, 0, 1))
    this.bossPose = "move"
    e.x = lerp(from, dest, d)
    e.y = 74 + Math.sin(d * Math.PI) * 2
    this.voidGaze = -1
    this.voidGazeHot = false
    if (k > 0.34 && k < 0.52) this.bossWind = Math.max(this.bossWind, 0.2)
    if (!e.shotA && k > 0.5) {
      e.shotA = true
      this.armFoe(e.x - 12, e.y + 16, -16, 42, 1, "pulse")
      this.armFoe(e.x + 12, e.y + 16, 16, 42, 1, "pulse")
      this.sfx.voidShot()
    }
  },

  runVoidGaze(this: Game, e: Enemy, k: number): void {
    const lock = clamp(this.bossAimX, 40, W - 40)
    const rim = 74
    if (k < 0.22) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.22)
      e.x = lerp(this.bossFromX, lock, d)
      e.y = rim
      this.voidGaze = -1
      this.voidGazeHot = false
      return
    }
    e.x = lock
    e.y = rim
    if (!e.shotA) {
      e.shotA = true
      this.sfx.voidBeam(false)
    }
    if (k < 0.5) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.35)
      this.voidGaze = lock
      this.voidGazeHot = false
      return
    }
    if (k < 0.78) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.45)
      this.voidGaze = lock
      this.voidGazeHot = true
      if (!e.shotB) {
        e.shotB = true
        this.sfx.voidBeam(true)
      }
      if (!this.glazeHit && Math.abs(this.player.x - lock) < 13 && this.player.y > 70) {
        this.glazeHit = true
        this.nickFrost()
      }
      return
    }
    this.voidGaze = k < 0.96 ? lock : -1
    this.voidGazeHot = false
    this.bossPose = "idle"
    e.open = true
  },

  runVoidFan(this: Game, e: Enemy, k: number): void {
    if (k < 0.28) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.28)
      e.x = lerp(this.bossFromX, W / 2, d)
      e.y = 74
      return
    }
    e.x = W / 2
    e.y = 74
    if (k < 0.44) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.armFoe(e.x - 26, e.y + 18, -16, 38, 1, "pulse")
      this.armFoe(e.x + 26, e.y + 18, 16, 38, 1, "pulse")
      this.sfx.voidShot()
    }
    if (!e.shotB && k > 0.62) {
      e.shotB = true
      this.armFoe(e.x - 8, e.y + 20, -6, 46, 1, "pulse")
      this.armFoe(e.x + 8, e.y + 20, 6, 46, 1, "pulse")
    }
  },

  runVoidBurst(this: Game, e: Enemy, k: number): void {
    const lock = clamp(this.bossAimX, 40, W - 40)
    if (k < 0.3) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.3)
      e.x = lerp(this.bossFromX, lock, d)
      e.y = 74
      return
    }
    e.x = lock
    e.y = 74
    if (k < 0.46) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.32)
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.armFoe(e.x, e.y + 20, 0, 34, 1, "pulse")
      this.sfx.voidShot()
    }
    if (!e.shotB && k > 0.64) {
      e.shotB = true
      this.armFoe(e.x - 18, e.y + 20, 0, 42, 1, "pulse")
      this.armFoe(e.x + 18, e.y + 20, 0, 42, 1, "pulse")
    }
  },

  runCloneBeam(this: Game, e: Enemy, k: number): void {
    const lock = clamp(this.bossAimX, 28, W - 28)
    const dir = this.bossFromX <= lock ? 1 : -1
    if (k < 0.16) {
      this.bossPose = "move"
      const d = k / 0.16
      e.x = lerp(this.bossFromX, lock, d)
      e.y = lerp(this.bossFromY, 36, d)
      this.cloneBeam = -1
      this.cloneBeamHot = false
      return
    }
    const travel = (k - 0.16) / 0.84
    e.x = clamp(lock + dir * 34 * travel, 24, W - 24)
    e.y = 36 + Math.sin(travel * Math.PI) * 5
    this.cloneBeam = e.x
    if (k < 0.4) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.35)
      this.cloneBeamHot = false
      if (!e.shotB) {
        e.shotB = true
        this.sfx.mirrorBeam(false)
      }
      return
    }
    if (k < 0.78) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.45)
      this.cloneBeamHot = true
      if (!e.shotA) {
        e.shotA = true
        this.sfx.mirrorBeam(true)
      }
      if (!this.glazeHit && Math.abs(this.player.x - e.x) < 8 && this.player.y > 40) {
        this.glazeHit = true
        this.nickFrost()
      }
      return
    }
    this.cloneBeam = -1
    this.cloneBeamHot = false
    this.bossPose = "idle"
    e.open = true
  },

  runCloneSlash(this: Game, e: Enemy, k: number): void {
    const from = this.bossFromX < W / 2 ? 28 : W - 28
    const to = this.bossFromX < W / 2 ? W - 28 : 28
    if (k < 0.14) {
      this.bossPose = "move"
      const d = k / 0.14
      e.x = lerp(this.bossFromX, from, d)
      e.y = lerp(this.bossFromY, 34, d)
      return
    }
    this.bossPose = "attack"
    const d = (k - 0.14) / 0.86
    e.x = lerp(from, to, d)
    e.y = 34 + Math.sin(d * Math.PI) * 10
    if (!e.shotA && d > 0.28) {
      e.shotA = true
      this.armFoe(e.x - 10, e.y + 10, -8, 46, 1, "rapid")
      this.armFoe(e.x + 10, e.y + 10, 8, 46, 1, "rapid")
      this.sfx.mirrorShot()
    }
    if (!e.shotB && d > 0.62) {
      e.shotB = true
      this.armFoe(e.x, e.y + 12, 0, 52, 1, "pulse")
      this.sfx.mirrorShot()
    }
  },

  runCloneMirror(this: Game, e: Enemy, k: number): void {
    const side = this.bossLane
    const back = clamp(this.bossAimX, 28, W - 28)
    if (k < 0.2) {
      this.bossPose = "move"
      const d = k / 0.2
      e.x = lerp(this.bossFromX, side, d)
      e.y = lerp(this.bossFromY, 32, d)
      return
    }
    this.bossPose = "attack"
    const d = (k - 0.2) / 0.8
    e.x = lerp(side, back, d)
    e.y = 32 + Math.sin(d * Math.PI) * 8
    if (!e.shotA && d > 0.22) {
      e.shotA = true
      this.armFoe(e.x, e.y + 12, 0, 40, 1, "pulse")
      this.sfx.mirrorShot()
    }
    if (!e.shotB && d > 0.55) {
      e.shotB = true
      this.armFoe(e.x - 12, e.y + 12, 0, 46, 1, "rapid")
      this.armFoe(e.x + 12, e.y + 12, 0, 46, 1, "rapid")
    }
  },

  runCloneSweep(this: Game, e: Enemy, k: number): void {
    this.bossPose = "move"
    e.x = lerp(this.bossFromX, this.bossLane, k)
    e.y = 34 + Math.sin(k * Math.PI) * 16
    if (!e.shotA && k > 0.42) {
      e.shotA = true
      this.fireBoss(e, this.bossPhase(e), false)
    }
  },

  flyVoidwing(this: Game, e: Enemy, k: number): void {
    const roof = 66
    const left = 62
    const right = 98
    const from = clamp(this.bossFromX, left, right)
    const prefer = this.bossTick % 2 === 0 ? right : left
    const dest = Math.abs(from - prefer) < 10 ? (from < W / 2 ? right : left) : prefer
    const glide = 0.5 - 0.5 * Math.cos(Math.PI * clamp(k, 0, 1))
    e.x = clamp(lerp(from, dest, glide) + Math.sin(this.time * 1.7) * 2.5, left, right)
    e.y = roof + Math.sin(this.time * 1.15) * 5 + Math.sin(glide * Math.PI) * 4
    e.diveSide = dest >= from ? 1 : -1
  },

  runVoidwingCannons(this: Game, e: Enemy, k: number): void {
    this.flyVoidwing(e, k)
    this.bossPose = k < 0.2 ? "move" : "attack"
    this.bossWind = Math.max(this.bossWind, 0.2)
    const y = e.y + 6
    const left = e.x - 34
    const right = e.x + 34
    const spread = this.bossPhase(e) >= 2
    if (k >= 0.34 && this.cannonWave < 1) {
      this.cannonWave = 1
      this.armFoe(left, y, -6, 42, 1, "plasma")
      this.sfx.cannon()
    }
    if (k >= 0.46 && this.cannonWave < 2) {
      this.cannonWave = 2
      this.armFoe(right, y, 6, 42, 1, "plasma")
      this.sfx.cannon()
    }
    if (k >= 0.62 && this.cannonWave < 3) {
      this.cannonWave = 3
      if (spread) {
        this.armFoe(left, y, -16, 36, 1, "plasma")
        this.armFoe(left, y, 0, 40, 1, "plasma")
        this.armFoe(left, y, 16, 36, 1, "plasma")
      } else this.armFoe(left, y, -4, 44, 1, "plasma")
      this.sfx.cannon()
    }
    if (k >= 0.74 && this.cannonWave < 4) {
      this.cannonWave = 4
      this.armFoe(right, y, 4, 44, 1, "plasma")
      this.sfx.cannon()
    }
  },

  runVoidwingLance(this: Game, e: Enemy, k: number): void {
    this.flyVoidwing(e, k)
    if (k < 0.22) {
      this.bossPose = "move"
      this.wingBeam = -1
      this.wingBeamHot = false
      return
    }
    if (k < 0.84) {
      this.bossPose = "attack"
      e.open = true
      this.wingBeam = e.x
      this.wingBeamHot = k >= 0.4
      if (!e.shotB && k >= 0.28) {
        e.shotB = true
        this.sfx.wingLance(false)
      }
      if (!e.shotA && k >= 0.4) {
        e.shotA = true
        this.sfx.wingLance(true)
      }
      if (this.wingBeamHot) this.touchWingBeam()
      return
    }
    this.wingBeam = -1
    this.wingBeamHot = false
    this.bossPose = "idle"
    e.open = true
  },

  touchWingBeam(this: Game): void {
    if (!this.wingBeamHot || this.wingBeamHit) return
    if (!this.player.alive || this.player.invuln > 0 || this.mode !== "playing") return
    if (Math.abs(this.player.x - this.wingBeam) >= 6 || this.player.y < 48) return
    this.wingBeamHit = true
    if (this.shieldT > 0) {
      this.pingShield()
      return
    }
    this.killPlayer()
  },

  runVoidwingMissiles(this: Game, e: Enemy, k: number): void {
    this.flyVoidwing(e, k)
    if (k < 0.26) {
      this.bossPose = "move"
      return
    }
    if (k < 0.5) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.28)
      if (!e.shotB) {
        e.shotB = true
        this.sfx.wingLance(false)
      }
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.bossPose = "attack"
      const tips = this.bossTick % 2 === 0 ? [-50, 50] : [-50, 0, 50]
      for (const ox of tips) {
        const x = clamp(e.x + ox, 18, W - 18)
        this.armFoe(x, e.y + (ox === 0 ? 12 : 2), ox * 0.12, 26, 1, "hunter", 0.38)
      }
      this.sfx.wingShot()
    }
  },
}

export type BossVoidMethods = typeof bossVoidMethods
