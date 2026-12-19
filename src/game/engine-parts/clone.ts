import type { Game } from "@/game/engine"
import type { Bullet, Enemy } from "./shared"
import { H, W, clamp, lerp } from "./shared"

// The Evil Clone (stage 15): your stolen ship turned against you. Its phase 2
// and 3 attacks, its decoy afterimages, and its battle damage.
// These are methods of Game; engine.ts attaches them to Game.prototype.

export const CLONE_LIFE = 30
// Copycat (phase 2): it trails above you, and fires back each time you fire.
const COPY_LAG = 4.2
const COPY_SPEED = 74
const COPY_GAP = 0.3
const COPY_HIT = 10
// Afterimages (phase 3): three copies spread out; only the one with the red
// eye is real. They fire at these points of the move.
const GHOST_SPOTS = [32, 80, 128]
const GHOST_SPLIT = 0.16
const GHOST_SHOTS = [0.42, 0.66]
const GHOST_MERGE = 0.86
// The ram (phase 3): it takes a top corner, locks a line through you, then
// streaks along it off the screen and drops back in from the top.
const RAM_LOCK = 0.2
const RAM_GO = 0.46
const RAM_GONE = 0.6
const RAM_BACK = 0.78
const RAM_REACH = 320
const RAM_HIT = 10

export const cloneMethods = {
  isClone(this: Game, e: Enemy): boolean {
    return e.kind === "mega" && e.pattern === 6
  },

  cloneWear(this: Game, e: Enemy): number {
    return e.hpMax > 0 ? clamp(1 - e.hp / e.hpMax, 0, 1) : 0
  },

  /* A short rest: it hovers above you, drifting after you slowly, fires its
     stolen gun twice, then its core opens. Its easiest moment to hit. */
  runCloneHover(this: Game, e: Enemy, k: number, dt: number): void {
    const target = clamp(this.player.x + (this.player.x < W / 2 ? 14 : -14), 28, W - 28)
    e.x += clamp(target - e.x, -36 * dt, 36 * dt)
    e.y = lerp(e.y, 38 + Math.sin(this.time * 2) * 3, Math.min(1, dt * 3))
    this.bossPose = k > 0.3 && k < 0.7 ? "attack" : "idle"
    if (!e.shotA && k > 0.3) {
      e.shotA = true
      this.twinFire(e)
    }
    if (!e.shotB && k > 0.55) {
      e.shotB = true
      this.twinFire(e)
    }
    e.open = k > 0.72
  },

  /* Copycat (phase 2): it trails along above you a moment behind, and each
     time you fire it fires straight back down. */
  runCloneCopy(this: Game, e: Enemy, k: number, dt: number): void {
    const target = clamp(this.player.x, 24, W - 24)
    const pull = clamp((target - e.x) * COPY_LAG * dt, -COPY_SPEED * dt, COPY_SPEED * dt)
    e.x += pull
    e.y = lerp(e.y, 40, Math.min(1, dt * 4))
    e.diveSide = pull > 0.2 ? 1 : pull < -0.2 ? -1 : 0
    this.bossPose = "move"
    if (k < 0.1 || k > 0.9 || this.mode !== "playing") return
    if (this.shotAt > this.ccLastCopy && this.time - this.ccLastFire >= COPY_GAP && this.time - this.shotAt < 0.1) {
      this.ccLastCopy = this.shotAt
      this.ccLastFire = this.time
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.15)
      this.armFoe(e.x, e.y + 14, 0, 82, 1, "rapid")
      this.sfx.mirrorShot()
    }
  },

  /* Afterimages (phase 3): it splits into three copies across the top. All
     three fire, but only the one with the burning red eye is real. Shooting
     a fake pops it. They merge back at the end. */
  runCloneGhosts(this: Game, e: Enemy, k: number): void {
    if (k < GHOST_SPLIT) {
      // Shudder in place, about to split.
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      e.y = lerp(e.y, 40, 0.1)
      return
    }
    if (!e.shotA) {
      e.shotA = true
      const spots = [...GHOST_SPOTS]
      // The real one takes a random spot; the fakes take the other two.
      const real = Math.floor(Math.random() * 3)
      this.ccRealSpot = spots[real]!
      this.ccFrom = e.x
      this.ccGhosts = spots.filter((_, i) => i !== real).map((x) => ({ x: e.x, to: x, y: e.y, alive: true }))
      this.sfx.mirrorBeam(false)
      this.bump(0.3)
    }
    const d = clamp((k - GHOST_SPLIT) / 0.14, 0, 1)
    const s = d * d * (3 - 2 * d)
    if (k < GHOST_MERGE) {
      e.x = lerp(this.ccFrom, this.ccRealSpot, s)
      e.y = 40 + Math.sin(this.time * 3) * 2
      for (const g of this.ccGhosts) {
        g.x = lerp(this.ccFrom, g.to, s)
        g.y = 40 + Math.sin(this.time * 3 + g.to) * 2
      }
      this.bossPose = "idle"
      GHOST_SHOTS.forEach((at, i) => {
        if (this.cannonWave > i || k < at || this.mode !== "playing") return
        this.cannonWave = i + 1
        this.bossPose = "attack"
        for (const p of [{ x: e.x, y: e.y }, ...this.ccGhosts.filter((g) => g.alive)]) this.ghostShot(p.x, p.y)
        this.sfx.mirrorShot()
      })
      return
    }
    // Merging: the fakes fly back into it.
    const m = clamp((k - GHOST_MERGE) / (1 - GHOST_MERGE), 0, 1)
    for (const g of this.ccGhosts) g.x = lerp(g.to, e.x, m * m)
    if (m >= 1) this.ccGhosts = []
    e.open = k > 0.9
  },

  // One aimed shot from a copy (real or fake), toward the player.
  ghostShot(this: Game, x: number, y: number): void {
    const dx = this.player.x - x
    const dy = Math.max(40, this.player.y - y)
    const len = Math.hypot(dx, dy) || 1
    this.armFoe(x, y + 12, (dx / len) * 44, (dy / len) * 44, 1, "pulse")
  },

  // A player shot hitting a fake afterimage pops it. Returns true if the
  // shot is used up.
  shootGhost(this: Game, shot: Bullet): boolean {
    for (const g of this.ccGhosts) {
      if (!g.alive) continue
      if (Math.abs(shot.x - g.x) > 14 || Math.abs(shot.y - g.y) > 12) continue
      g.alive = false
      this.burst(g.x, g.y, "#ff40c0", 10)
      this.burst(g.x, g.y, "#6a1848", 8)
      this.popup(g.x, g.y - 14, "FAKE", "#ff80d0")
      this.addScore(100)
      this.sfx.explode(false)
      if (shot.pierce) return false
      shot.alive = false
      return true
    }
    return false
  },

  /* The ram (phase 3): it takes a top corner, a red line locks through you,
     then it streaks along the line and off the screen, and drops back in. */
  runCloneRam(this: Game, e: Enemy, k: number): void {
    const corner = this.player.x < W / 2 ? W - 24 : 24
    this.ccGhosts = []
    if (k < RAM_LOCK) {
      const d = k / RAM_LOCK
      const s = d * d * (3 - 2 * d)
      e.x = lerp(this.bossFromX, corner, s)
      e.y = lerp(this.bossFromY, 30, s)
      this.bossPose = "move"
      this.ccRamFrom = { x: corner, y: 30 }
      return
    }
    if (k < RAM_GO) {
      // Aiming: the line tracks you until just before it goes.
      if (k < RAM_GO - 0.08) {
        const dx = this.player.x - this.ccRamFrom.x
        const dy = this.player.y - this.ccRamFrom.y
        const len = Math.hypot(dx, dy) || 1
        this.ccRamDir = { x: dx / len, y: dy / len }
      }
      e.x = this.ccRamFrom.x + Math.round(Math.sin(this.time * 50) * (k > RAM_GO - 0.1 ? 1 : 0))
      e.y = this.ccRamFrom.y
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.4)
      if (!e.shotA) {
        e.shotA = true
        this.sfx.mirrorBeam(false)
      }
      return
    }
    if (k < RAM_GONE) {
      const d = (k - RAM_GO) / (RAM_GONE - RAM_GO)
      e.x = this.ccRamFrom.x + this.ccRamDir.x * RAM_REACH * d * d
      e.y = this.ccRamFrom.y + this.ccRamDir.y * RAM_REACH * d * d
      e.diveSide = this.ccRamDir.x > 0 ? 1 : -1
      this.bossPose = "move"
      if (!e.shotB) {
        e.shotB = true
        this.sfx.mirrorBeam(true)
        this.bump(0.4)
      }
      if (!this.glazeHit && this.player.alive && Math.hypot(this.player.x - e.x, this.player.y - e.y) < RAM_HIT) {
        this.glazeHit = true
        this.nickFrost()
      }
      if (!this.reduced && Math.random() < 0.8) this.mote(e.x, e.y, Math.random() < 0.5 ? "#ff40c0" : "#ff4040")
      return
    }
    if (k < RAM_BACK) {
      // Off the screen.
      e.x = W / 2
      e.y = -60
      return
    }
    const d = clamp((k - RAM_BACK) / (1 - RAM_BACK - 0.06), 0, 1)
    e.x = W / 2
    e.y = lerp(-60, 38, 1 - (1 - d) * (1 - d))
    this.bossPose = "idle"
    e.open = d >= 1
  },

  // Every frame of its fight: smoke and sparks from its wounds.
  tickClone(this: Game, e: Enemy, dt: number): void {
    const wear = this.cloneWear(e)
    if (this.reduced || e.y < 10) return
    if (wear > 0.3 && Math.random() < dt * 10 * wear) this.mote(e.x + 12 + Math.random() * 4, e.y - 4, Math.random() < 0.7 ? "#5a4a5a" : "#3a2a3a")
    if (wear > 0.5 && Math.random() < dt * 5) this.mote(e.x - 14 + Math.random() * 4, e.y, Math.random() < 0.5 ? "#ffe080" : "#ff8020")
  },

  // The fake afterimages, drawn like it but flickering and see-through,
  // with a dim eye; and the ram's warning line.
  drawCloneAttacks(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.bossPattern !== 6 || this.wave !== "boss" || this.bossFall > 0) return
    const e = this.enemies.find((q) => this.isClone(q) && q.alive)
    if (!e) return
    const t = this.time
    for (const g of this.ccGhosts) {
      if (!g.alive) continue
      ctx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 13 + g.to)
      this.ccFake = true
      this.drawEvilClone(ctx, g.x + (Math.floor(t * 20 + g.to) % 7 === 0 ? 2 : 0), g.y, false, this.bossPose === "attack", 0, this.cloneWear(e))
      this.ccFake = false
      ctx.globalAlpha = 1
    }
    if (this.bossAct === "ram" && this.bossActDur > 0) {
      const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
      if (k >= RAM_LOCK && k < RAM_GO) {
        const near = (k - RAM_LOCK) / (RAM_GO - RAM_LOCK)
        const pulse = 0.5 + 0.5 * Math.sin(t * (12 + near * 26))
        const from = this.ccRamFrom
        const dir = this.ccRamDir
        // A dashed red line from it through where it will strike.
        for (let s = 14; s < 260; s += 2) {
          const x = Math.round(from.x + dir.x * s)
          const y = Math.round(from.y + dir.y * s)
          if (x < 0 || x >= W || y < 16 || y > H - 16) continue
          // A faint solid line, with bright dashes running along it.
          ctx.fillStyle = `rgba(255, 64, 96, ${0.22 + 0.2 * near})`
          ctx.fillRect(x, y, 1, 1)
          if (Math.floor((s - t * 90) / 6) % 2 !== 0) continue
          ctx.fillStyle = `rgba(255, ${120 + Math.round(100 * pulse)}, 150, ${0.6 + 0.4 * pulse * near})`
          ctx.fillRect(x, y, 2, 2)
        }
        // Brackets around the player: you are the target.
        const px = Math.round(this.player.x)
        const py = Math.round(this.player.y)
        ctx.fillStyle = `rgba(255, 64, 96, ${0.5 + 0.5 * pulse})`
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
          ctx.fillRect(px + sx * 9 - (sx < 0 ? 0 : 2), py + sy * 8, 3, 1)
          ctx.fillRect(px + sx * 9 - (sx < 0 ? 0 : 0), py + sy * 8 - (sy < 0 ? 0 : 2), 1, 3)
        }
      }
    }
  },

  // Battle damage over its sprite: a cracked canopy and scorch marks that
  // grow as it weakens.
  drawCloneWounds(this: Game, ctx: CanvasRenderingContext2D, dx: number, dy: number, wear: number): void {
    if (wear < 0.2) return
    const glow = Math.floor(this.time * 8) % 3 === 0
    ctx.fillStyle = "#1a0810"
    // Scorch marks on the wings.
    const scorch: [number, number, number][] = [
      [36, 30, 0.2],
      [12, 28, 0.35],
      [38, 22, 0.55],
      [9, 36, 0.7],
    ]
    for (const [x, y, at] of scorch) {
      if (wear < at) continue
      ctx.fillRect(dx + x, dy + y, 3, 2)
      ctx.fillRect(dx + x + 1, dy + y - 1, 1, 1)
      ctx.fillStyle = glow ? "#ff8020" : "#a02818"
      ctx.fillRect(dx + x + 1, dy + y, 1, 1)
      ctx.fillStyle = "#1a0810"
    }
    // A crack spreading across its canopy.
    if (wear >= 0.45) {
      ctx.fillStyle = "#fff0e0"
      const crack: [number, number][] = [
        [23, 14],
        [24, 15],
        [25, 15],
        [26, 16],
        [25, 17],
        [27, 18],
        [28, 18],
      ]
      const n = Math.min(crack.length, Math.round((wear - 0.45) * 20))
      for (let i = 0; i < n; i++) ctx.fillRect(dx + crack[i]![0], dy + crack[i]![1], 1, 1)
    }
  },
}

export type CloneMethods = typeof cloneMethods
