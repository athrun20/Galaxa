import type { Game } from "@/game/engine"
import type { Enemy } from "./shared"
import { H, W, clamp, lerp } from "./shared"

// The VOIDWING (stage 5): the carrier that destroyed the mothership in the
// intro. Its weapons grow with each phase:
//   phase 1: paired wing cannons, and the lance beam straight down;
//   phase 2 (60% health): aimed cannon bursts, the fighter bay, homing missiles;
//   phase 3 (30% health): the lance sweeps across, and everything comes faster.
// Every attack is announced first: aim lines, a charging beam with the floor
// it will cover marked, a lock-on around the ship, or the bay doors opening.

export const VOIDWING_LIFE = 44

// Where its wing guns are, relative to its centre.
const GUN_X = 30
const GUN_Y = 3
// Where its two fighter bays are, either side of its core.
export const BAY_X = 15
export const BAY_Y = 4
// Where the lance comes out, relative to its centre.
const LANCE_Y = 18
const CHARGE_FROM = 0.14
const FIRE_FROM = 0.42
const FIRE_TO = 0.84
const SWEEP = 44

const ease = (k: number) => {
  const c = clamp(k, 0, 1)
  return c * c * (3 - 2 * c)
}

export const voidwingMethods = {
  isVoidwing(this: Game, e: Enemy): boolean {
    return e.kind === "mega" && e.pattern === 7 && this.stage === 5
  },

  /* Wing cannons. Phase 1: three paired shots from both wings at once, which
     frame the player with a safe gap between them. Phase 2 and up: aimed
     bursts from one wing gun then the other, each announced by an aim line to
     where the player was, then two shots along it (four bursts in phase 3, a
     little faster). Alternating guns keeps the shots from piling up. */
  runWingCannons(this: Game, e: Enemy, k: number): void {
    this.flyVoidwing(e, k)
    this.bossPose = k < 0.2 ? "move" : "attack"
    this.bossWind = Math.max(this.bossWind, 0.2)
    const tier = this.bossPhase(e)
    const aimed = tier >= 2
    const marks = tier >= 3 ? [0.3, 0.46, 0.62, 0.78] : aimed ? [0.32, 0.52, 0.72] : [0.3, 0.48, 0.66]
    const n = this.cannonWave
    const next = marks[n]
    if (next == null) return
    // Lock on just before each aimed burst.
    if (aimed && k >= next - 0.16 && !this.vwAims[n]) this.vwAims[n] = { x: this.player.x, y: this.player.y }
    if (k < next || this.mode !== "playing") return
    this.cannonWave = n + 1
    const gy = e.y + GUN_Y
    const sides = aimed ? [n % 2 === 0 ? -1 : 1] : [-1, 1]
    for (const side of sides) {
      const gx = e.x + side * GUN_X
      if (aimed) {
        const aim = this.vwAims[n] ?? { x: this.player.x, y: this.player.y }
        const a = Math.atan2(aim.y - gy, aim.x - gx)
        const speed = tier >= 3 ? 52 : 46
        for (const off of [0, side * 0.14]) this.armFoe(gx, gy, Math.cos(a + off) * speed, Math.sin(a + off) * speed, 1, "plasma")
      } else {
        const lean = clamp((this.player.x - gx) * 0.1, -8, 8)
        this.armFoe(gx, gy, lean, 46, 1, "plasma")
      }
      this.vwMuzzle[side < 0 ? 0 : 1] = this.time
    }
    this.sfx.cannon()
    this.bump(0.08)
  },

  /* The lance. It stops, its belly gun charges (energy streams into it and a
     dotted line shows where it will fire), then a thick beam fires down. When
     the beam ends its core is left exposed for a moment, the time to strike.
     In phase 3 the beam sweeps sideways towards the player: the floor it will
     cover glows red while it charges. */
  runWingLance(this: Game, e: Enemy, k: number): void {
    if (k < CHARGE_FROM) {
      this.flyVoidwing(e, k)
      this.bossPose = "move"
      this.wingBeam = -1
      this.wingBeamHot = false
      this.wingBeamHit = false
      return
    }
    // Hold still while it charges and fires.
    e.y = lerp(e.y, 66, 0.1)
    if (!e.shotB) {
      e.shotB = true
      this.sfx.wingLance(false)
      const from = e.x
      const sweep = this.bossPhase(e) >= 3
      const dir = this.player.x >= e.x ? 1 : -1
      this.vwBeamFrom = from
      this.vwBeamTo = sweep ? clamp(from + dir * SWEEP, 10, W - 10) : from
    }
    if (k < FIRE_FROM) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      this.wingBeam = this.vwBeamFrom
      this.wingBeamHot = false
      return
    }
    if (k < FIRE_TO) {
      this.bossPose = "attack"
      if (!e.shotA) {
        e.shotA = true
        this.sfx.wingLance(true)
        this.bump(0.3)
      }
      const u = ease((k - FIRE_FROM) / (FIRE_TO - FIRE_FROM) / 0.85)
      this.wingBeam = lerp(this.vwBeamFrom, this.vwBeamTo, u)
      this.wingBeamHot = true
      if (this.bossPhase(e) >= 3 || k > FIRE_FROM + 0.02) this.bump(0.04)
      this.touchWingBeam()
      return
    }
    this.wingBeam = -1
    this.wingBeamHot = false
    this.bossPose = "idle"
    e.open = true
  },

  /* Homing missiles. A lock-on closes in around the player's ship with a
     warning beep, then missiles launch from its wingtips (and belly in phase
     3), trailing smoke as they curve in. They only steer for a moment, so a
     late sidestep beats them. */
  runWingMissiles(this: Game, e: Enemy, k: number): void {
    this.flyVoidwing(e, k)
    if (k < 0.2) {
      this.bossPose = "move"
      return
    }
    if (k < 0.48) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.28)
      if (!e.shotB) {
        e.shotB = true
        this.vwLockAt = this.time
        this.sfx.iceWarn()
      }
      return
    }
    if (!e.shotA && this.mode === "playing") {
      e.shotA = true
      this.bossPose = "attack"
      const tips = this.bossPhase(e) >= 3 ? [-46, 0, 46] : [-46, 46]
      for (const ox of tips) {
        const x = clamp(e.x + ox, 14, W - 14)
        this.armFoe(x, e.y + (ox === 0 ? 14 : 2), ox * 0.12, 26, 1, "hunter", 0.32)
      }
      this.sfx.wingShot()
    }
  },

  /* The fighter bay. Its belly doors open with a red warning light, then it
     launches small fighters one after another that swoop down at the player
     and fly off. */
  runWingBay(this: Game, e: Enemy, k: number): void {
    this.flyVoidwing(e, k)
    this.bossPose = k < 0.2 ? "move" : "attack"
    if (k >= 0.2 && !e.shotB) {
      e.shotB = true
      this.vwBayAt = this.time
      this.sfx.coreOpen()
    }
    const count = this.bossPhase(e) >= 3 ? 3 : 2
    const marks = [0.42, 0.56, 0.7].slice(0, count)
    const n = this.cannonWave
    const next = marks[n]
    if (next == null || k < next || this.mode !== "playing") return
    this.cannonWave = n + 1
    let id = 1
    for (const q of this.enemies) id = Math.max(id, q.id + 1)
    const side = n % 2 === 0 ? -1 : 1
    const x = e.x + side * BAY_X
    const y = e.y + BAY_Y + 4
    this.enemies.push(
      this.makeEnemy({
        id,
        kind: n % 2 === 0 ? "bee" : "butterfly",
        tint: "red",
        col: 2,
        row: 4,
        state: "dive",
        x,
        y,
        onePass: true,
        pattern: 1,
        diveSide: side,
        diveDur: 2.2,
        originX: x,
        originY: y,
        aimX: clamp(this.player.x + side * 10, 20, W - 20),
      }),
    )
    this.burst(x, y + 2, "#ff5a12", 4)
    this.sfx.dive()
  },

  /* Every frame of the fight: smoke and sparks pour from its wounds, more as
     it gets weaker. */
  tickVoidwing(this: Game, e: Enemy, dt: number): void {
    const wear = this.voidwingWear(e)
    if (wear <= 0.2 || this.reduced) return
    this.vwSmokeAt -= dt
    if (this.vwSmokeAt > 0) return
    this.vwSmokeAt = lerp(0.22, 0.06, wear)
    const spots = VOIDWING_WOUNDS.filter((w) => wear >= w.at)
    const spot = spots[Math.floor(Math.random() * spots.length)]
    if (!spot) return
    this.mote(e.x + spot.x, e.y + spot.y - 2, Math.random() < 0.3 ? "#ff8a3a" : "#5a5a68")
    if (Math.random() < 0.25) this.burst(e.x + spot.x, e.y + spot.y, "#ffb024", 2)
  },

  // How battered it is, 0 (fresh) to 1 (nearly dead).
  voidwingWear(this: Game, e: Enemy): number {
    return e.hpMax > 0 ? clamp(1 - e.hp / e.hpMax, 0, 1) : 0
  },

  /* Its weapons' warnings and effects, drawn over the playfield: aim lines,
     muzzle flashes, the charging lance and the floor a sweeping lance will
     cover, and the lock-on around the player's ship. */
  drawVoidwingAttacks(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.stage !== 5 || this.wave !== "boss" || this.bossFall > 0) return
    const e = this.enemies.find((q) => this.isVoidwing(q) && q.alive)
    if (!e) return
    const t = this.time
    const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 1
    const gy = e.y + GUN_Y
    // Cannon aim lines.
    if (this.bossAct === "cannons") {
      const tier = this.bossPhase(e)
      const marks = tier >= 3 ? [0.3, 0.46, 0.62, 0.78] : [0.32, 0.52, 0.72]
      const n = this.cannonWave
      const aim = this.vwAims[n]
      const next = marks[n]
      if (aim && next != null && k < next) {
        const blink = Math.floor(t * 16) % 2 === 0
        ctx.fillStyle = blink ? "#ff4040" : "#ff9a3a"
        for (const side of [n % 2 === 0 ? -1 : 1]) {
          const gx = e.x + side * GUN_X
          const dx = aim.x - gx
          const dy = aim.y - gy
          const len = Math.hypot(dx, dy) || 1
          for (let d = 5; d < len; d += 5) ctx.fillRect(Math.round(gx + (dx / len) * d), Math.round(gy + (dy / len) * d), 1, 2)
        }
      }
    }
    // Muzzle flashes.
    for (const side of [-1, 1]) {
      const age = t - this.vwMuzzle[side < 0 ? 0 : 1]!
      if (age < 0 || age > 0.12) continue
      const gx = e.x + side * GUN_X
      this.phoenixGlow(ctx, gx, gy + 2, 7 - age * 30, 0.9, true)
      ctx.fillStyle = "#fff6d2"
      ctx.fillRect(Math.round(gx) - 1, Math.round(gy) + 1, 3, 3)
    }
    // The lance charging: energy streams into the belly gun.
    if (this.bossAct === "beam" && k >= CHARGE_FROM && k < FIRE_FROM) {
      const c = (k - CHARGE_FROM) / (FIRE_FROM - CHARGE_FROM)
      const lx = e.x
      const ly = e.y + LANCE_Y
      for (let i = 0; i < 10; i++) {
        const f = (t * 2.2 + i / 10) % 1
        const a = (Math.PI * 2 * i) / 10 + t * 3
        const d = (1 - f) * 22 + 2
        ctx.fillStyle = f > 0.7 ? "#fff6d2" : "#ffb024"
        ctx.fillRect(Math.round(lx + Math.cos(a) * d), Math.round(ly + Math.sin(a) * d * 0.6), 1, 1)
      }
      this.phoenixGlow(ctx, lx, ly, 3 + c * 7, 0.5 + 0.5 * c, true)
      // A sweeping lance marks the floor it will cover.
      if (this.vwBeamTo !== this.vwBeamFrom) {
        const x0 = Math.min(this.vwBeamFrom, this.vwBeamTo) - 4
        const x1 = Math.max(this.vwBeamFrom, this.vwBeamTo) + 4
        const pulse = 0.5 + 0.5 * Math.sin(t * (10 + c * 16))
        const floor = H - 18
        const g = ctx.createLinearGradient(0, floor - 26, 0, floor)
        g.addColorStop(0, "rgba(255, 60, 20, 0)")
        g.addColorStop(1, `rgba(255, 60, 20, ${0.3 + 0.35 * pulse})`)
        ctx.fillStyle = g
        ctx.fillRect(Math.round(x0), floor - 26, Math.round(x1 - x0), 26)
        ctx.fillStyle = `rgba(255, 200, 120, ${0.5 + 0.5 * pulse})`
        ctx.fillRect(Math.round(x0), floor - 1, Math.round(x1 - x0), 1)
        // An arrow of dots along the floor showing which way it sweeps.
        const dir = this.vwBeamTo > this.vwBeamFrom ? 1 : -1
        for (let i = 0; i < 4; i++) {
          const ax = this.vwBeamFrom + dir * (8 + ((t * 40 + i * 10) % SWEEP))
          ctx.fillRect(Math.round(ax), floor - 4, 2, 1)
        }
      }
    }
    // Lock-on: brackets close in around the player's ship and blink.
    if (this.bossAct === "meteor" && k >= 0.2 && k < 0.5 && this.player.alive) {
      const c = clamp((t - this.vwLockAt) / 0.5, 0, 1)
      const r = Math.round(lerp(18, 8, c))
      const x = Math.round(this.player.x)
      const y = Math.round(this.player.y)
      const on = c < 1 || Math.floor(t * 10) % 2 === 0
      if (on) {
        ctx.fillStyle = c < 1 ? "#ffb024" : "#ff4040"
        for (const [sx, sy] of [
          [-1, -1],
          [1, -1],
          [-1, 1],
          [1, 1],
        ] as const) {
          ctx.fillRect(x + sx * r - (sx > 0 ? 2 : 0), y + sy * r, 3, 1)
          ctx.fillRect(x + sx * r, y + sy * r - (sy > 0 ? 2 : 0), 1, 3)
        }
        if (c >= 1) this.ink(ctx, "LOCK", x, y - r - 9, "#ff4040")
      }
    }
  },
}

// Where its wounds open up, relative to its centre, and at how much damage.
export const VOIDWING_WOUNDS: { x: number; y: number; at: number }[] = [
  { x: -22, y: -4, at: 0.22 },
  { x: 18, y: 2, at: 0.38 },
  { x: -40, y: -6, at: 0.52 },
  { x: 8, y: -8, at: 0.62 },
  { x: 38, y: -4, at: 0.72 },
  { x: -10, y: 6, at: 0.82 },
]

export type VoidwingMethods = typeof voidwingMethods
