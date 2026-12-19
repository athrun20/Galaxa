import type { Game } from "@/game/engine"
import type { Bullet, Enemy } from "./shared"
import { H, W, clamp, lerp } from "./shared"

// The VOID (stage 10): a giant eye risen from the black hole. Its weapons
// grow with each phase:
//   phase 1: void orbs and its gaze beam;
//   phase 2 (60% health): the gravity well (it pulls the player towards it
//            while firing a ring of orbs) and hurling its orbiting rocks;
//   phase 3 (30% health): its gaze follows the player, and tentacles slam
//            down from it.
// Every attack is announced first: the gaze charges, the well's pull swirls
// in, thrown rocks glow red with an aim line, and the floor glows where a
// tentacle will strike.

export const VOID_LIFE = 48
// How strongly the gravity well drags the player's ship (it moves at 96).
const PULL = 26
// The gaze in phase 3 follows the player this fast.
const GAZE_FOLLOW = 22
// The rocks orbiting it: start angle, distance, orbit speed, shape.
export const VOID_ROCKS = [
  { a: 0.4, r: 52, sp: 0.42, k: 0 },
  { a: 1.7, r: 56, sp: 0.28, k: 1 },
  { a: 2.9, r: 48, sp: 0.5, k: 2 },
  { a: 4.1, r: 54, sp: 0.24, k: 0 },
  { a: 5.2, r: 46, sp: 0.36, k: 1 },
]
// As it weakens, its rocks crumble away one by one (the share of damage at
// which each rock goes).
const ROCK_CRUMBLE = [0.92, 0.55, 2, 0.75, 2]
// When each tentacle strikes in the lash attack, and how long it lingers.
const LASHES = [0.5, 0.64]
const LASH_HOLD = 0.32

export const voidBossMethods = {
  isVoid(this: Game, e: Enemy): boolean {
    return e.kind === "mega" && e.pattern === 1 && this.stage === 10
  },

  voidWear(this: Game, e: Enemy): number {
    return e.hpMax > 0 ? clamp(1 - e.hp / e.hpMax, 0, 1) : 0
  },

  // Where rock `i` is now (it orbits the eye), or null if it is gone.
  voidRockAt(this: Game, i: number, ox: number, oy: number): { x: number; y: number; k: number; fade: number } | null {
    const bit = VOID_ROCKS[i]
    if (!bit) return null
    const e = this.enemies.find((q) => this.isVoid(q))
    if (e && this.voidWear(e) >= (ROCK_CRUMBLE[i] ?? 2)) return null
    const back = this.vdThrown[i] ?? 0
    let fade = 1
    if (this.time < back) {
      const left = back - this.time
      if (left > 1) return null
      fade = 1 - left
    }
    const ang = bit.a + this.time * bit.sp
    return { x: ox + Math.cos(ang) * bit.r, y: oy + Math.sin(ang) * bit.r * 0.78, k: bit.k, fade }
  },

  // The eye's centre as drawn (it bobs).
  voidCentre(this: Game, e: Enemy): { x: number; y: number } {
    return { x: Math.round(e.x), y: Math.max(74, Math.round(e.y) + Math.round(Math.sin(this.time * 1.3))) }
  },

  /* Void orbs, fired by its walk, fan and burst attacks in place of plain
     shots: slow, dark purple orbs with a glowing rim. */
  voidOrb(this: Game, x: number, y: number, vx: number, vy: number): void {
    this.armFoe(x, y, vx, vy, 1, "orb")
  },

  drawVoidOrb(this: Game, ctx: CanvasRenderingContext2D, b: Bullet): void {
    const x = Math.round(b.x)
    const y = Math.round(b.y)
    this.phoenixGlow(ctx, x, y, 5, 0.35)
    ctx.fillStyle = "#c060ff"
    ctx.fillRect(x - 2, y - 1, 5, 3)
    ctx.fillRect(x - 1, y - 2, 3, 5)
    ctx.fillStyle = "#1a0630"
    ctx.fillRect(x - 1, y - 1, 3, 3)
    ctx.fillStyle = Math.floor(this.time * 10) % 2 ? "#ff7ac4" : "#7af6ff"
    ctx.fillRect(x, y, 1, 1)
    ctx.fillStyle = "#f4e8ff"
    ctx.fillRect(x - 1, y - 2, 1, 1)
  },

  /* Its gaze: it glides over the player and its eye charges (the pupil
     glows), then a beam fires straight down. In phase 3 the beam slowly
     follows the player, and the eye moves with it. */
  runVoidGaze2(this: Game, e: Enemy, k: number): void {
    const rim = 74
    if (k < 0.22) {
      this.bossPose = "move"
      const lock = clamp(this.bossAimX, 40, W - 40)
      const d = k / 0.22
      const s = d * d * (3 - 2 * d)
      e.x = lerp(this.bossFromX, lock, s)
      e.y = rim
      this.vdGazeX = lock
      this.voidGaze = -1
      this.voidGazeHot = false
      return
    }
    e.x = this.vdGazeX
    e.y = rim
    if (!e.shotA) {
      e.shotA = true
      this.sfx.voidBeam(false)
    }
    if (k < 0.5) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.35)
      this.voidGaze = this.vdGazeX
      this.voidGazeHot = false
      return
    }
    if (k < 0.8) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.45)
      this.voidGaze = this.vdGazeX
      this.voidGazeHot = true
      if (!e.shotB) {
        e.shotB = true
        this.sfx.voidBeam(true)
        this.bump(0.3)
      }
      const pupil = this.eyePupil(this.voidCentre(e).x, this.voidCentre(e).y)
      if (!this.glazeHit && Math.abs(this.player.x - pupil.x) < 11 && this.player.y > 70) {
        this.glazeHit = true
        this.nickFrost()
      }
      return
    }
    this.voidGaze = k < 0.96 ? this.vdGazeX : -1
    this.voidGazeHot = false
    this.bossPose = "idle"
    e.open = true
  },

  /* The gravity well: it moves to the middle and the black hole's pull
     swirls in, dragging the player's ship towards it, while it fires a ring
     of void orbs (two rings in phase 3). The pull is always much weaker than
     the ship's engines. */
  runVoidWell(this: Game, e: Enemy, k: number): void {
    if (k < 0.18) {
      this.bossPose = "move"
      const d = k / 0.18
      e.x = lerp(this.bossFromX, W / 2, d * d * (3 - 2 * d))
      e.y = 74
      return
    }
    e.x = W / 2
    e.y = 74
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.25)
    if (!e.shotB) {
      e.shotB = true
      this.sfx.iceWarn()
    }
    const rings = this.bossPhase(e) >= 3 ? [0.4, 0.64] : [0.5]
    rings.forEach((at, i) => {
      if (this.cannonWave > i || k < at || this.mode !== "playing") return
      this.cannonWave = i + 1
      const c = this.voidCentre(e)
      const n = 7
      for (let j = 0; j < n; j++) {
        const a = lerp(0.3, Math.PI - 0.3, j / (n - 1)) + (i % 2 ? 0.12 : 0)
        this.voidOrb(c.x + Math.cos(a) * 10, c.y + 10 + Math.sin(a) * 6, Math.cos(a) * 30, Math.sin(a) * 30)
      }
      this.sfx.voidShot()
    })
    if (k > 0.88) e.open = true
  },

  /* Rock throw: it picks two (three in phase 3) of the rocks orbiting it;
     they glow red with an aim line to where the player is, then it hurls
     them one after another. Thrown rocks grow back after a while. */
  runVoidRocks(this: Game, e: Enemy, k: number): void {
    this.bossPose = k < 0.2 ? "move" : "attack"
    const c = this.voidCentre(e)
    if (k < 0.2) {
      e.x = lerp(e.x, clamp(this.bossLane, 40, W - 40), 0.05)
      e.y = 74
    }
    if (!e.shotB && k >= 0.22) {
      e.shotB = true
      const count = this.bossPhase(e) >= 3 ? 3 : 2
      const ready = VOID_ROCKS.map((_, i) => i).filter((i) => {
        const at = this.voidRockAt(i, c.x, c.y)
        return at && at.fade >= 1
      })
      // Prefer the rocks nearest the player's side.
      ready.sort((a, b) => {
        const pa = this.voidRockAt(a, c.x, c.y)!
        const pb = this.voidRockAt(b, c.x, c.y)!
        return Math.abs(pa.x - this.player.x) - Math.abs(pb.x - this.player.x)
      })
      this.vdPicks = ready.slice(0, count)
      this.vdAims = this.vdPicks.map(() => ({ x: this.player.x, y: this.player.y }))
      this.sfx.coreOpen()
    }
    const launches = [0.56, 0.66, 0.76]
    this.vdPicks.forEach((rock, i) => {
      const at = launches[i] ?? 0.8
      if (this.cannonWave > i || k < at || this.mode !== "playing") return
      this.cannonWave = i + 1
      const p = this.voidRockAt(rock, c.x, c.y)
      const from = p ?? { x: c.x, y: c.y + 12 }
      // Each later rock re-aims at where the player is now.
      const aim = i === 0 ? (this.vdAims[0] ?? this.player) : { x: this.player.x, y: this.player.y }
      const a = Math.atan2(aim.y - from.y, aim.x - from.x)
      this.armFoe(from.x, from.y, Math.cos(a) * 56, Math.sin(a) * 56, 1, "meteor")
      this.vdThrown[rock] = this.time + 7
      this.sfx.wingShot()
      this.bump(0.15)
    })
  },

  /* Tentacle slams (phase 3): the floor glows where each tentacle will
     strike, then they lash down from the eye one after the other, linger a
     moment and pull back. */
  runVoidLash(this: Game, e: Enemy, k: number): void {
    this.bossPose = k < 0.15 ? "move" : "attack"
    e.y = 74
    if (!e.shotB && k >= 0.15) {
      e.shotB = true
      const first = clamp(this.player.x, 14, W - 14)
      const side = first < W / 2 ? 1 : -1
      this.vdLash = [first, clamp(first + side * 38, 14, W - 14)]
      this.sfx.iceWarn()
    }
    LASHES.forEach((at, i) => {
      const x = this.vdLash[i]
      if (x == null || k < at) return
      if (this.cannonWave <= i) {
        this.cannonWave = i + 1
        this.sfx.magmaBlast()
        this.bump(0.35)
        this.burst(x, H - 20, "#c060ff", 6)
      }
      const strike = (k - at) * this.bossActDur
      if (strike < LASH_HOLD && this.player.alive && Math.abs(this.player.x - x) < 7 && !this.vdLashHit[i]) {
        this.vdLashHit[i] = true
        this.nickFrost()
      }
    })
    if (k > 0.9) e.open = true
  },

  // Every frame of the fight: the well's pull, the gaze following the player,
  // and motes drifting off its wounds.
  tickVoid(this: Game, e: Enemy, dt: number): void {
    const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 1
    if (this.bossAct === "well" && k > 0.2 && k < 0.88 && this.player.alive && this.mode === "playing") {
      const dx = e.x - this.player.x
      if (Math.abs(dx) > 2) this.player.x += Math.sign(dx) * PULL * dt
    }
    if (this.bossAct === "beam" && this.voidGazeHot && this.bossPhase(e) >= 3) {
      const dx = this.player.x - this.vdGazeX
      this.vdGazeX = clamp(this.vdGazeX + clamp(dx, -1, 1) * Math.min(Math.abs(dx), GAZE_FOLLOW * dt), 40, W - 40)
    }
    const wear = this.voidWear(e)
    if (wear > 0.3 && !this.reduced && Math.random() < dt * 8 * wear) {
      const c = this.voidCentre(e)
      const a = Math.random() * Math.PI * 2
      this.mote(c.x - 4 + Math.cos(a) * 20, c.y - 12 + Math.sin(a) * 18, Math.random() < 0.5 ? "#c060ff" : "#ff4a8a")
    }
  },

  /* Warnings and effects drawn over the playfield: the well's pull swirling
     in, rocks about to be thrown glowing with their aim lines, and the
     tentacle strikes with their floor warnings. */
  drawVoidAttacks(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.stage !== 10 || this.wave !== "boss" || this.bossFall > 0) return
    const e = this.enemies.find((q) => this.isVoid(q) && q.alive)
    if (!e) return
    const t = this.time
    const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 1
    const c = this.voidCentre(e)
    // The gravity well: streaks spiralling in towards the eye.
    if (this.bossAct === "well" && k < 0.92) {
      const strength = clamp((k - 0.05) / 0.2, 0, 1) * clamp((0.92 - k) / 0.1, 0, 1)
      // A faint purple haze drawing in towards it.
      ctx.save()
      const haze = ctx.createRadialGradient(c.x, c.y, 10, c.x, c.y, 150)
      haze.addColorStop(0, `rgba(160, 64, 255, ${0.22 * strength})`)
      haze.addColorStop(1, "rgba(160, 64, 255, 0)")
      ctx.fillStyle = haze
      ctx.fillRect(0, 16, W, H - 32)
      ctx.restore()
      for (let i = 0; i < 40; i++) {
        const f = (t * 0.8 + i / 40) % 1
        const a = (i * 2.399) % (Math.PI * 2) + f * 2.6
        const r = (1 - f) * 130 + 10
        const x = c.x + Math.cos(a) * r
        const y = c.y + Math.sin(a) * r * 0.7
        if (y < 18 || y > H - 18) continue
        ctx.globalAlpha = strength * (0.4 + 0.6 * f)
        ctx.fillStyle = i % 4 === 0 ? "#ffffff" : i % 2 ? "#c060ff" : "#e8a8ff"
        // A short streak along its spiral path, inwards and round.
        for (let s = 0; s < 4; s++) {
          const back = (1 - f) + s * 0.012
          const ba = a - s * 0.06
          const br = back * 130 + 10
          ctx.fillRect(Math.round(c.x + Math.cos(ba) * br), Math.round(c.y + Math.sin(ba) * br * 0.7), 1, 1)
        }
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
      }
      ctx.globalAlpha = 1
      // The player's ship straining against the pull.
      if (this.player.alive && strength > 0.3) {
        const dir = Math.sign(c.x - this.player.x)
        ctx.fillStyle = "rgba(232, 168, 255, 0.6)"
        for (let i = 0; i < 3; i++) ctx.fillRect(Math.round(this.player.x - dir * (8 + i * 3)), Math.round(this.player.y - 2 + i * 2), 3, 1)
      }
    }
    // Rocks about to be thrown: glowing red, with an aim line.
    if (this.bossAct === "meteor" && k >= 0.22) {
      const launches = [0.56, 0.66, 0.76]
      this.vdPicks.forEach((rock, i) => {
        if (this.cannonWave > i || k >= (launches[i] ?? 1)) return
        const p = this.voidRockAt(rock, c.x, c.y)
        if (!p) return
        const blink = Math.floor(t * 12) % 2 === 0
        this.phoenixGlow(ctx, p.x + 2, p.y + 2, 6, 0.8)
        if (i === 0) {
          const aim = this.vdAims[0] ?? this.player
          const dx = aim.x - p.x
          const dy = aim.y - p.y
          const len = Math.hypot(dx, dy) || 1
          ctx.fillStyle = blink ? "#ff4040" : "#ff9a3a"
          for (let d = 8; d < len; d += 5) ctx.fillRect(Math.round(p.x + (dx / len) * d), Math.round(p.y + (dy / len) * d), 1, 2)
        }
      })
    }
    // Tentacle slams.
    if (this.bossAct === "lash" && k >= 0.15) {
      const floor = H - 18
      LASHES.forEach((at, i) => {
        const x = this.vdLash[i]
        if (x == null) return
        if (k < at) {
          // The floor glows where it will strike, pulsing faster as it nears.
          const near = clamp((k - 0.15) / (at - 0.15), 0, 1)
          const pulse = 0.5 + 0.5 * Math.sin(t * (10 + near * 20))
          const g = ctx.createLinearGradient(0, floor - 40, 0, floor)
          g.addColorStop(0, "rgba(192, 96, 255, 0)")
          g.addColorStop(1, `rgba(255, 74, 138, ${0.25 + 0.4 * pulse * near})`)
          ctx.fillStyle = g
          ctx.fillRect(Math.round(x - 8), floor - 40, 16, 40)
          ctx.fillStyle = `rgba(255, 200, 230, ${0.5 + 0.5 * pulse})`
          ctx.fillRect(Math.round(x - 8), floor - 1, 16, 1)
          return
        }
        const strike = (k - at) * this.bossActDur
        if (strike > LASH_HOLD + 0.25) return
        // The tentacle: lashing out from the eye's underside to the floor.
        const reach = strike < 0.08 ? strike / 0.08 : strike < LASH_HOLD ? 1 : 1 - (strike - LASH_HOLD) / 0.25
        const sx = c.x + (x < c.x ? -16 : 16)
        const sy = c.y + 18
        const ex = lerp(sx, x, reach)
        const ey = lerp(sy, floor, reach)
        for (let s = 0; s <= 24; s++) {
          const u = s / 24
          const wob = Math.sin(u * Math.PI * 3 + t * 20) * 3 * (1 - u)
          const px = lerp(sx, ex, u) + wob
          const py = lerp(sy, ey, u)
          const thick = Math.round(lerp(4, 2, u))
          ctx.fillStyle = "#240818"
          ctx.fillRect(Math.round(px) - thick, Math.round(py), thick * 2 + 1, 3)
          ctx.fillStyle = s % 4 === 0 ? "#ff7ac4" : "#6a1048"
          ctx.fillRect(Math.round(px) - thick + 1, Math.round(py), thick * 2 - 1, 2)
        }
        if (reach >= 1 && strike < LASH_HOLD) {
          this.phoenixGlow(ctx, x, floor, 10, 0.6)
          ctx.fillStyle = "#ffd0f4"
          ctx.fillRect(Math.round(x) - 5, floor - 1, 11, 2)
        }
      })
    }
  },
}

export type VoidBossMethods = typeof voidBossMethods
