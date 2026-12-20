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
// Its entrance, in seconds: it roars past low over the player, swings back in
// from the top braking hard, then lights up and sounds its horn.
export const VOIDWING_ARRIVE = 3.3
const PASS_TO = 1.15
const DROP_FROM = 1.3
const DROP_TO = 2.45
const HORN = 2.5
// Its death, in seconds: explosions run along its wounds, it snaps in half,
// and the halves fall away to the Moon and crash into it (BURN_UP is when
// they hit).
export const VOIDWING_FALL = 3.4
const SNAP = 1.0
const BURN_UP = 2.9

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
// How close to the screen edge it may go while following a sweeping lance.
export const VOIDWING_SWEEP_EDGE = 36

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
    this.sfx.vwCannon()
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
    // It holds still while it charges, then (in phase 3) slides along with its
    // beam as it sweeps, so the beam always comes out of its belly gun.
    e.y = lerp(e.y, 66, 0.1)
    if (!e.shotB) {
      e.shotB = true
      this.sfx.vwCharge((FIRE_FROM - CHARGE_FROM) * this.bossActDur)
      const from = e.x
      const sweep = this.bossPhase(e) >= 3
      const dir = this.player.x >= e.x ? 1 : -1
      this.vwBeamFrom = from
      this.vwBeamTo = sweep ? clamp(from + dir * SWEEP, VOIDWING_SWEEP_EDGE, W - VOIDWING_SWEEP_EDGE) : from
    }
    if (k < FIRE_FROM) {
      e.x = this.vwBeamFrom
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
        this.sfx.vwBeam((FIRE_TO - FIRE_FROM) * this.bossActDur)
        this.bump(0.3)
      }
      const u = ease((k - FIRE_FROM) / (FIRE_TO - FIRE_FROM) / 0.85)
      this.wingBeam = lerp(this.vwBeamFrom, this.vwBeamTo, u)
      e.x = this.wingBeam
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
        this.sfx.vwLock()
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
      this.sfx.vwAlarm()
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

  // Where each half of the broken ship is, `fall` seconds into its death:
  // drifting apart and turning, then pulled down onto the Moon, shrinking
  // away into the distance until it hits the surface.
  voidwingHalf(this: Game, fall: number, side: number): { x: number; y: number; a: number; s: number } {
    const u = Math.max(0, fall - SNAP)
    const k = clamp(u / (BURN_UP - SNAP), 0, 1)
    const hit = this.voidwingCrater(side)
    const pull = k ** 1.7
    const freeX = this.bossX + side * (u * 16 + u * u * 4)
    const freeY = this.bossY + u * 6 + u * u * 6
    return {
      x: lerp(freeX, hit.x, pull),
      y: lerp(freeY, hit.y, pull),
      a: side * (u * 0.55 + u * u * 0.12),
      s: 1 - k * 0.88,
    }
  },

  // Where each half crashes into the Moon (on its face, as it is now).
  voidwingCrater(this: Game, side: number): { x: number; y: number } {
    const m = this.moonAt
    return { x: m.x + side * m.r * 0.32, y: m.y + (side < 0 ? 0.18 : -0.22) * m.r }
  },

  /* Its death, step by step: a chain of explosions along its wounds while it
     shudders, a huge blast as it snaps in half, then the two halves fall away
     to the Moon trailing fire and smoke, shrinking into the distance, and
     crash into its surface in two bright flashes (the craters glow on while
     the fireworks play; see world1.ts). */
  tickVoidwingFall(this: Game): void {
    const fall = VOIDWING_FALL - this.bossFall
    const cue = (step: number, at: number) => fall >= at && this.ruinStep < step
    const chain = [0.08, 0.28, 0.46, 0.62, 0.76, 0.88]
    chain.forEach((at, i) => {
      if (!cue(i + 1, at)) return
      this.ruinStep = i + 1
      const w = VOIDWING_WOUNDS[i % VOIDWING_WOUNDS.length]!
      this.burst(this.bossX + w.x, this.bossY + w.y, i % 2 ? "#ffb024" : "#fff6d2", 8)
      this.sfx.explode(false)
      this.bump(0.35)
      this.bossFlash = 0.12
    })
    if (fall < SNAP) this.bump(0.05)
    if (cue(10, SNAP)) {
      this.ruinStep = 10
      this.burst(this.bossX, this.bossY, "#fff6d2", 18)
      this.burst(this.bossX, this.bossY, "#ff5a12", 14)
      this.sfx.explode(true)
      this.sfx.titanCollapse()
      this.bump(1)
      this.bossFlash = 0.4
    }
    // Fire and smoke streaming from the falling halves.
    if (fall > SNAP && fall < BURN_UP && !this.reduced) {
      for (const side of [-1, 1]) {
        const h = this.voidwingHalf(fall, side)
        if (Math.random() < 0.5) this.mote(h.x + side * 10 * h.s, h.y - 4 * h.s, Math.random() < 0.5 ? "#ff8a3a" : "#5a5a68")
      }
    }
    if (cue(11, BURN_UP)) {
      this.ruinStep = 11
      for (const side of [-1, 1]) {
        const h = this.voidwingCrater(side)
        this.burst(h.x, h.y, "#fff6d2", 10)
        this.burst(h.x, h.y, "#9a9aa8", 8)
      }
      this.vwCraterAt = this.time
      this.sfx.explode(true)
      this.bump(0.6)
    }
  },

  drawVoidwingDeath(this: Game, ctx: CanvasRenderingContext2D): void {
    const fall = VOIDWING_FALL - this.bossFall
    const x = this.bossX
    const y = this.bossY
    const t = this.time
    if (fall < SNAP) {
      // Shuddering as explosions run along its wounds; sinking a little.
      const jx = Math.round(Math.sin(t * 61) * (1 + fall * 1.5))
      const sink = fall * 4
      this.drawDreadnought(ctx, x + jx, y + sink, { open: true, hurt: Math.floor(t * 14) % 2 === 0, attack: false, gap: 1, wear: 1 })
      const chain = [0.08, 0.28, 0.46, 0.62, 0.76, 0.88]
      chain.forEach((at, i) => {
        const age = fall - at
        if (age < 0 || age > 0.3) return
        const w = VOIDWING_WOUNDS[i % VOIDWING_WOUNDS.length]!
        this.phoenixGlow(ctx, x + w.x + jx, y + w.y + sink, 6 + age * 40, 1 - age / 0.3, true)
      })
      return
    }
    // It snaps in half: each half drawn clipped from the whole ship.
    const burn = clamp((fall - (SNAP + 0.5)) / (BURN_UP - SNAP - 0.5), 0, 1)
    const gone = clamp((fall - BURN_UP) / 0.25, 0, 1)
    for (const side of [-1, 1]) {
      const h = this.voidwingHalf(fall, side)
      ctx.save()
      ctx.globalAlpha = 1 - gone
      ctx.translate(h.x, h.y)
      ctx.rotate(h.a)
      ctx.scale(h.s, h.s)
      ctx.translate(-x, -y)
      ctx.beginPath()
      if (side < 0) ctx.rect(x - 90, y - 40, 90, 90)
      else ctx.rect(x, y - 40, 90, 90)
      ctx.clip()
      this.drawDreadnought(ctx, x, y, { open: true, hurt: false, attack: false, gap: 1, wear: 1 })
      // The torn edge glows where it broke.
      ctx.fillStyle = Math.floor(t * 16) % 2 ? "#ffb024" : "#ff5a12"
      ctx.fillRect(side < 0 ? x - 2 : x, y - 16, 2, 30)
      ctx.restore()
      // Burning as it falls: fire along its torn side, fading as it shrinks away.
      if (gone < 1) {
        this.phoenixGlow(ctx, h.x - side * 4 * h.s, h.y, (8 + burn * 6) * Math.max(0.4, h.s), (0.55 - 0.25 * burn) * (1 - gone), true)
        this.phoenixGlow(ctx, h.x, h.y, 5 * h.s, 0.5 * (1 - gone))
      }
    }
    // The blast as it snaps.
    const snap = fall - SNAP
    if (snap < 0.4) {
      this.phoenixGlow(ctx, x, y, 20 + snap * 160, 1 - snap / 0.4, true)
      ctx.strokeStyle = `rgba(255, 240, 200, ${1 - snap / 0.4})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(x, y, 6 + snap * 180, 0, Math.PI * 2)
      ctx.stroke()
    }
    // The flashes as both halves hit the Moon.
    if (fall > BURN_UP && fall < BURN_UP + 0.45) {
      const k = (fall - BURN_UP) / 0.45
      for (const side of [-1, 1]) {
        const h = this.voidwingCrater(side)
        this.phoenixGlow(ctx, h.x, h.y, 6 + k * 26, 1 - k, true)
      }
    }
  },

  /* Its entrance, step by step (it can't be hurt and doesn't attack until it
     has arrived). */
  tickVoidwingArrive(this: Game, e: Enemy, dt: number): void {
    const before = this.vwArrive
    const t = (this.vwArrive += dt)
    const at = this.voidwingArriveAt(t)
    e.x = at.x
    e.y = at.y
    e.open = false
    this.bossPose = t < PASS_TO ? "move" : "idle"
    this.bossX = e.x
    this.bossY = e.y
    const crossed = (when: number) => before < when && t >= when
    if (crossed(0.02)) this.sfx.vwRoar()
    if (t < PASS_TO && t > 0.3 && t < 0.9) this.bump(0.06)
    if (crossed(DROP_FROM)) this.sfx.vwEngine(DROP_TO - DROP_FROM + 0.2)
    if (crossed(DROP_TO)) this.bump(0.4)
    if (crossed(HORN)) {
      this.sfx.vwHorn()
      this.bump(0.7)
      this.burst(e.x - BAY_X, e.y + BAY_Y, "#ff5a12", 4)
      this.burst(e.x + BAY_X, e.y + BAY_Y, "#ff5a12", 4)
    }
    if (t < VOIDWING_ARRIVE) return
    this.vwArrive = -1
    e.t = 1
  },

  // Where it is during its entrance.
  voidwingArriveAt(this: Game, t: number): { x: number; y: number } {
    const dir = this.vwArriveDir
    if (t < PASS_TO) {
      // Low and fast across the screen, dipping as it passes over the player.
      const k = t / PASS_TO
      return { x: lerp(dir > 0 ? -90 : W + 90, dir > 0 ? W + 90 : -90, k), y: 112 - Math.sin(k * Math.PI) * 12 }
    }
    if (t < DROP_FROM) return { x: W / 2, y: -60 }
    if (t < DROP_TO) {
      const k = (t - DROP_FROM) / (DROP_TO - DROP_FROM)
      return { x: W / 2, y: lerp(-40, 66, 1 - (1 - k) ** 3) }
    }
    // Settling, with a small bounce as it stops.
    const s = t - DROP_TO
    return { x: W / 2, y: 66 + Math.sin(s * 9) * Math.exp(-s * 5) * 3 }
  },

  /* Draws its entrance: speed streaks as it roars past, its engines flaring
     as it brakes, its bays and core lighting up and a shockwave from its horn.
     Its shape is always drawn true, never stretched. */
  drawVoidwingArrive(this: Game, ctx: CanvasRenderingContext2D, e: Enemy): void {
    const t = this.vwArrive
    const dir = this.vwArriveDir
    if (t < PASS_TO) {
      // Speed streaks trailing behind it.
      for (let i = 0; i < 9; i++) {
        const y = e.y - 18 + ((i * 7) % 36)
        const len = 18 + ((i * 13) % 26)
        const x = e.x - dir * (40 + ((i * 11) % 30))
        ctx.fillStyle = i % 3 === 0 ? "rgba(255, 255, 255, 0.55)" : "rgba(126, 246, 255, 0.35)"
        ctx.fillRect(Math.round(dir > 0 ? x - len : x), Math.round(y), len, 1)
      }
      this.drawDreadnought(ctx, e.x, e.y, { open: false, hurt: false, attack: true, gap: 0 })
      return
    }
    if (t < DROP_FROM) return
    const braking = t < DROP_TO + 0.2
    if (braking) this.phoenixGlow(ctx, e.x, e.y - 22, 10 + 8 * clamp((t - DROP_FROM) / 1, 0, 1), 0.7, true)
    const lit = t >= HORN - 0.1 && t < HORN + 0.6 ? 1 : 0
    this.drawDreadnought(ctx, e.x, e.y, { open: lit > 0, hurt: false, attack: braking || lit > 0, gap: lit, bay: lit })
    // The horn's shockwave.
    const h = t - HORN
    if (h >= 0 && h < 0.6) {
      ctx.strokeStyle = `rgba(255, 180, 90, ${0.7 * (1 - h / 0.6)})`
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.ellipse(e.x, e.y, 30 + h * 150, (30 + h * 150) * 0.5, 0, 0, Math.PI * 2)
      ctx.stroke()
    }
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
