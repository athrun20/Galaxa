import type { Game } from "@/game/engine"
import { type Bullet, type Enemy, H, type Spot, W, clamp } from "./shared"
import { sectorFor } from "@/game/sectors"
import { SUN_EVENTS } from "@/game/solar-scene"

// The sun scene's clock when its sounds were last checked.
let sunClockSeen = 0

// The Solar Furnace's dangers (stages 31–34): enemies burning as they fly,
// trailing embers when they dive, and solar flares. A flare is a column of
// fire bursting up from the surface: first the surface under it glows and
// the column's edges blink, then the fire shoots up. Move out of the column.
// These are methods of Game; engine.ts attaches them to Game.prototype.

// How long the warning lasts, how long the fire burns, and the column's
// half width (the ship is hit if its middle is within this plus 2).
export const FLARE_WARN = 1.4
export const FLARE_BURN = 0.8
const FLARE_HALF = 7
// The fire's bottom (just above the bottom HUD) and how high it reaches:
// well below the formation, so it only catches ships that dive into it.
const FLARE_BASE = H - 16
const FLARE_TALL = 112
// When the first flare comes after a stage starts.
const FLARE_FIRST = 3.5
// Stronger flares later in the world: on stage 33 some come in pairs (the
// second this far from the first), and on 34 some sweep across, burning
// longer while the column slides along at this speed.
const PAIR_MIN = 34
const PAIR_MAX = 56
const SWEEP_BURN = 1.6
const SWEEP_SPEED = 30

function lerpN(a: number, b: number, k: number): number {
  return a + (b - a) * k
}

// The dive to the sun on arriving from the magma world: how long it takes,
// and where the ship starts (it dives down to its row).
export const SUN_DIVE = 2.1
export const SUN_DIVE_FROM = 64
// The solar storm: once in each regular stage, somewhere in this window after
// it starts, a wave of light rolls across the sky (harmless), for this long.
const STORM_FROM = 9
const STORM_SPREAD = 9
export const STORM = 2.6
const SUN_FLASH = 0.5

export type Flare = { x: number; t: number; vx: number; burn: number }

// Where a flare's column is now: a sweeping one slides while it burns.
function flareX(f: Flare): number {
  return f.x + f.vx * clamp(f.t - FLARE_WARN, 0, f.burn)
}

// Cinders: how many bees in each formation are cinders (more from stage 33),
// and the embers a shot cinder bursts into: how fast they fall, and how
// close above the ship a cinder must be for its embers to be held back (so
// embers never burst out right on top of the ship).
const CINDERS = 2
const EMBER_FALL = 30
const EMBER_SAFE = 26

// The solar wind (from stage 32): the warning, the gust, how hard it pushes
// the ship and the shots (pixels a second), and the time between gusts.
const WIND_WARN = 1.1
const WIND_GUST = 1.3
const WIND_SHIP = 24
const WIND_SHOTS = 34
const WIND_FIRST = 7

// How far up a flare's fire has shot (0 to 1), t seconds into it: fast up,
// then it holds.
function flareRise(t: number): number {
  return clamp((t - FLARE_WARN) / 0.16, 0, 1)
}

/* The heat around a burning enemy: a soft round glow that fades to nothing
   at its edge (a square one looked like a hit box). Painted once. */
const GLOW_R = 9
let glowCanvas: HTMLCanvasElement | null = null

function burnGlow(): HTMLCanvasElement | null {
  if (glowCanvas) return glowCanvas
  if (typeof document === "undefined") return null
  const c = document.createElement("canvas")
  c.width = GLOW_R * 2
  c.height = GLOW_R * 2
  const g = c.getContext("2d")
  if (!g) return null
  const grad = g.createRadialGradient(GLOW_R, GLOW_R, 0, GLOW_R, GLOW_R, GLOW_R)
  grad.addColorStop(0, "rgba(255, 110, 30, 0.38)")
  grad.addColorStop(0.55, "rgba(255, 70, 16, 0.16)")
  grad.addColorStop(1, "rgba(255, 40, 0, 0)")
  g.fillStyle = grad
  g.fillRect(0, 0, GLOW_R * 2, GLOW_R * 2)
  glowCanvas = c
  return c
}

export const sunfireMethods = {
  // Whether flares come on their own and enemies burn: the sun's regular stages.
  sunfireOn(this: Game): boolean {
    return this.envId === "sun" && this.wave === "swarm" && !this.isBossStage()
  },

  // Clears any flares and wind (a stage ending or starting).
  endSunfire(this: Game): void {
    this.flares = []
    this.flareNext = FLARE_FIRST
    this.windT = -1
    this.windNext = WIND_FIRST
    this.stormT = -1
    this.stormAt = STORM_FROM + Math.random() * STORM_SPREAD
  },

  // The storm: counts down once per regular stage, then rolls across.
  tickStorm(this: Game, dt: number): void {
    // The sounds of the sun's life, in step with its scene's clock (SUN_EVENTS).
    {
      const now = this.solarClock
      const was = sunClockSeen
      sunClockSeen = now
      if (this.envId === "sun" && (this.mode === "playing" || this.mode === "ready") && !this.reduced && this.wave !== "boss" && now > was && now - was < 0.5) {
        const hit = (period: number, at = 0) => (((now - at) % period) + period) % period < (((was - at) % period) + period) % period
        if (hit(SUN_EVENTS.cme)) this.sfx.farBoom()
        if (hit(SUN_EVENTS.comet)) this.sfx.burnWhoosh()
        if (hit(SUN_EVENTS.comet, SUN_EVENTS.cometHit)) this.sfx.bombBlast()
        if (hit(SUN_EVENTS.quake)) this.sfx.tremor()
        if (hit(SUN_EVENTS.birds, 0.5)) this.sfx.fireCry()
      }
    }
    if (this.stormT >= 0) {
      this.stormT += dt
      if (this.stormT >= STORM) {
        this.stormT = -1
        this.stormAt = Infinity
      }
      return
    }
    if (!this.sunfireOn() || this.stormAt === Infinity) return
    this.stormAt -= dt
    if (this.stormAt > 0) return
    this.stormT = 0
    this.sfx.solarStorm()
  },

  // How far the storm has rolled (0 to 1), or -1 when there is none.
  stormPhase(this: Game): number {
    return this.stormT >= 0 ? this.stormT / STORM : -1
  },

  // Turns a few bees in each formation into cinders (the sun's regular stages).
  seedCinders(this: Game, spots: Spot[]): Spot[] {
    if (this.stage < 31 || this.stage > 34) return spots
    const bees = spots.filter((s) => s.kind === "bee")
    const count = Math.min(bees.length, CINDERS + (this.stage >= 33 ? 1 : 0))
    for (let i = 0; i < count; i++) {
      const pick = bees.splice(Math.floor(Math.random() * bees.length), 1)[0]
      if (pick) pick.kind = "cinder"
    }
    return spots
  },

  // A cinder shot down bursts into three embers that drift slowly down,
  // unless it was already close above the ship.
  burstCinder(this: Game, e: Enemy): void {
    if (this.mode !== "playing" || e.y > this.player.y - EMBER_SAFE) return
    for (const vx of [-16, 0, 16]) {
      this.armFoe(e.x + vx * 0.2, e.y, vx, EMBER_FALL + Math.random() * 6, 1, "cinder")
      const b = this.bullets.find((q) => q.alive && !q.friendly && q.style === "cinder" && q.arc === 0)
      if (b) b.arc = 0.01 + Math.random() * 6
    }
    this.sfx.flame()
    this.showTip("cinder", "Cinders burst into embers when shot. Hit them early, while they're high up!")
  },

  // Each frame for an ember: it sways and slows sideways as it sinks.
  tickEmber(this: Game, b: Bullet, dt: number): void {
    b.vx *= Math.exp(-dt * 1.2)
    b.x += Math.sin(this.time * 3 + b.arc) * 6 * dt
    if (!this.reduced && Math.random() < 0.25) this.mote(b.x, b.y - 2, Math.random() < 0.5 ? "#ffb020" : "#ff5a12")
  },

  drawEmber(this: Game, ctx: CanvasRenderingContext2D, b: Bullet): void {
    const x = b.x | 0
    const y = b.y | 0
    const flick = Math.floor(this.time * 16 + b.arc * 3) % 3
    ctx.fillStyle = "rgba(255, 80, 10, 0.35)"
    ctx.fillRect(x - 2, y - 2, 5, 5)
    ctx.fillStyle = "#ff5a12"
    ctx.fillRect(x - 1, y - 1, 3, 3)
    ctx.fillStyle = flick === 0 ? "#fff6d2" : "#ffd040"
    ctx.fillRect(x, y, 1, 1)
    // A little flame licking up from it.
    ctx.fillStyle = "#ffb020"
    ctx.fillRect(x + (flick - 1), y - 2 - (flick === 2 ? 1 : 0), 1, 1)
  },

  /* The sun's roar: a low rumble under everything in the Solar Furnace,
     louder while flares burn, gusts blow and the phoenix rages, fading
     after the phoenix dies. Silent everywhere else and in menus. */
  sunRoarLevel(this: Game): number {
    if (this.envId !== "sun") return 0
    if (this.mode !== "playing" && this.mode !== "ready" && this.mode !== "down" && this.mode !== "bonus") return 0
    const level = 0.3 + 0.15 * this.sunRoarHeat()
    return level * (1 - 0.75 * this.solarCalm())
  },

  // How hot the roar sounds (0 to 1): its pitch rises with the sun's anger.
  sunRoarHeat(this: Game): number {
    const burning = this.flares.filter((f) => f.t >= FLARE_WARN).length
    const gust = this.windT >= WIND_WARN && this.windT < WIND_WARN + WIND_GUST ? 1 : 0
    return clamp(this.solarFuryNow / 2 + burning * 0.4 + gust * 0.5 + (this.sunDiveT >= 0 ? 0.6 : 0), 0, 1)
  },

  // The dive: the ship drops to its row, glowing as it falls.
  tickSunDive(this: Game, dt: number): void {
    this.sunDiveT += dt
    const k = clamp(this.sunDiveT / SUN_DIVE, 0, 1)
    const ease = 1 - (1 - k) ** 3
    this.player.y = this.sunDiveFrom + (166 - this.sunDiveFrom) * ease
    if (!this.reduced && k < 0.8 && Math.random() < 0.9) this.mote(this.player.x + (Math.random() - 0.5) * 6, this.player.y - 6, Math.random() < 0.5 ? "#fff0a0" : "#ff8a20")
    if (k >= 1) {
      this.sunDiveT = -1
      this.player.y = 166
    }
  },

  // How far down the sun scene is pushed during the dive (it rises into place).
  sunDiveDrop(this: Game): number {
    if (this.sunDiveT < 0) return 0
    const k = clamp(this.sunDiveT / SUN_DIVE, 0, 1)
    return 62 * (1 - k) ** 1.6
  },

  // Whether the warp now under way ends at the sun, coming from the magma
  // world (the ship then stays high, ready to dive).
  sunBound(this: Game): boolean {
    if (this.reduced || this.bendFrom !== "magma" || this.pendingStage == null) return false
    return sectorFor(this.pendingStage).env === "sun"
  },

  /* Over the scene during the dive: a blinding flash of the corona at first,
     streaks rushing up past as the ship falls, and heat glowing on the ship. */
  drawSunDive(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.sunDiveT < 0) return
    const k = clamp(this.sunDiveT / SUN_DIVE, 0, 1)
    // The corona's flash: blinding white-gold at the ship, burning out quickly.
    const flash = clamp(1 - this.sunDiveT / SUN_FLASH, 0, 1) ** 1.5
    if (flash > 0) {
      const g = ctx.createRadialGradient(this.player.x, this.player.y, 4, this.player.x, this.player.y, 150)
      g.addColorStop(0, `rgba(255, 250, 220, ${flash})`)
      g.addColorStop(0.4, `rgba(255, 190, 90, ${flash * 0.95})`)
      g.addColorStop(1, `rgba(230, 80, 20, ${flash * 0.85})`)
      ctx.fillStyle = g
      ctx.fillRect(0, 16, W, H - 32)
    }
    const rush = clamp(1 - k * 1.2, 0, 1)
    for (let i = 0; i < 22; i++) {
      const speed = 260 + (i % 4) * 60
      const span = H + 40
      const y = H - ((this.sunDiveT * speed + i * 41) % span)
      const x = (i * 29 + 7) % W
      ctx.globalAlpha = rush * (i % 3 === 0 ? 0.8 : 0.45)
      ctx.fillStyle = i % 3 === 0 ? "#fff0c0" : "#ff9a40"
      ctx.fillRect(x, Math.round(y), 1, 10 + (i % 3) * 6)
    }
    ctx.globalAlpha = 1
    // Re-entry glow around the ship as it falls.
    const heat = clamp(1 - k * 1.3, 0, 1)
    if (heat > 0) {
      const x = this.player.x
      const y = this.player.y
      const g = ctx.createRadialGradient(x, y - 2, 1, x, y - 2, 14)
      g.addColorStop(0, `rgba(255, 240, 180, ${0.7 * heat})`)
      g.addColorStop(0.5, `rgba(255, 120, 30, ${0.35 * heat})`)
      g.addColorStop(1, "rgba(255, 60, 0, 0)")
      ctx.fillStyle = g
      ctx.fillRect(x - 14, y - 16, 28, 28)
    }
  },

  /* How far the solar wind pushes the ship this frame (pixels). The finger
     steering the ship is pushed along with it, so on a phone the ship drifts
     until you move your finger. */
  windPush(this: Game, dt: number): number {
    if (this.windT < WIND_WARN || this.mode !== "playing") return 0
    const k = (this.windT - WIND_WARN) / WIND_GUST
    if (k >= 1) return 0
    // It builds up and dies away smoothly.
    const push = this.windDir * WIND_SHIP * Math.sin(k * Math.PI) * dt
    this.pointerAim += push
    this.pointerShip += push
    return push
  },

  tickWind(this: Game, dt: number): void {
    if (this.stage < 32 || !this.sunfireOn()) {
      this.windT = -1
      return
    }
    if (this.windT < 0) {
      // Never while a flare is going, so it can never push the ship into one.
      if (this.flares.length || this.showerT >= 0 || this.ambushT >= 0 || !this.player.alive) return
      this.windNext -= dt
      if (this.windNext > 0) return
      this.windT = 0
      this.windDir = this.player.x < W / 2 ? 1 : -1
      if (Math.random() < 0.35) this.windDir = -this.windDir
      // And no flare starts until it has passed.
      this.flareNext = Math.max(this.flareNext, WIND_WARN + WIND_GUST + 0.6)
      this.sfx.windWarn()
      this.showTip("wind", "Solar wind! When the streaks blow across, a gust pushes you and your shots sideways. Steer against it!")
      return
    }
    const before = this.windT
    this.windT += dt
    if (before < WIND_WARN && this.windT >= WIND_WARN) this.sfx.windGust()
    if (this.windT >= WIND_WARN && this.windT < WIND_WARN + WIND_GUST) {
      const k = (this.windT - WIND_WARN) / WIND_GUST
      const push = this.windDir * WIND_SHOTS * Math.sin(k * Math.PI) * dt
      for (const b of this.bullets) if (b.alive) b.x += push
    }
    if (this.windT >= WIND_WARN + WIND_GUST) {
      this.windT = -1
      this.windNext = 9 + Math.random() * 4
      this.flareNext = Math.max(this.flareNext, 1.5)
    }
  },

  /* The wind's streaks: a few thin, fast streaks blowing across as warning,
     then many during the gust, with embers swept along. */
  drawWind(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.windT < 0 || this.reduced) return
    const gust = this.windT >= WIND_WARN
    const k = gust ? (this.windT - WIND_WARN) / WIND_GUST : this.windT / WIND_WARN
    const strength = gust ? Math.sin(k * Math.PI) : 0.25 + 0.35 * k
    const count = Math.round(gust ? 10 + strength * 24 : 4 + k * 6)
    const t = this.windT
    for (let i = 0; i < count; i++) {
      const speed = 200 + (i % 5) * 40
      const len = 8 + (i % 4) * 6 + strength * 10
      const span = W + len + 20
      let x = ((t * speed + i * 53) % span) - len - 10
      if (this.windDir < 0) x = W - x - len
      const y = 22 + ((i * 37 + Math.floor((t * speed + i * 53) / span) * 29) % (H - 50))
      ctx.globalAlpha = (gust ? 0.45 + strength * 0.45 : 0.5) * (i % 3 === 0 ? 1 : 0.7)
      ctx.fillStyle = i % 4 === 0 ? "#fff4d8" : i % 2 ? "#ffc070" : "#ff9a40"
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(len), 1)
      if (gust && i % 3 === 0) {
        ctx.fillStyle = "#ffd040"
        ctx.fillRect(Math.round(this.windDir > 0 ? x + len + 2 : x - 3), Math.round(y), 1, 1)
      }
    }
    ctx.globalAlpha = 1
  },

  // Starts a flare: the surface under column x starts to glow. A sweeping
  // one (vx, pixels a second) slides along while it burns, for `burn` seconds.
  startFlare(this: Game, x: number, vx = 0, burn = FLARE_BURN): void {
    const edge = FLARE_HALF + 2
    const sx = clamp(x, edge, W - edge)
    // A sweep never runs off the screen.
    const end = clamp(sx + vx * burn, edge, W - edge)
    this.flares.push({ x: sx, t: 0, vx: burn > 0 ? (end - sx) / burn : 0, burn })
    this.sfx.flareWarn()
  },

  /* Starts the next flare of a regular stage: on 31–32 a single column, on 33
     often a pair with a gap between, and on 34 sometimes a pair and sometimes
     one that sweeps toward the middle (so it never corners the ship). */
  startStageFlare(this: Game): void {
    const near = Math.random() < 0.6
    const x = near ? this.player.x + (Math.random() - 0.5) * 16 : 14 + Math.random() * (W - 28)
    const roll = Math.random()
    if (this.stage >= 34 && roll < 0.4) {
      const dir = x < W / 2 ? 1 : -1
      this.startFlare(x - dir * 10, dir * SWEEP_SPEED, SWEEP_BURN)
      this.showTip("sweep", "This flare sweeps! The glowing path shows where the fire will slide. Get behind it.")
      return
    }
    this.startFlare(x)
    if ((this.stage === 33 && roll < 0.5) || (this.stage >= 34 && roll < 0.7)) {
      const gap = PAIR_MIN + Math.random() * (PAIR_MAX - PAIR_MIN)
      const side = x + gap < W - 12 && (x - gap < 12 || Math.random() < 0.5) ? 1 : -1
      this.flares.push({ x: clamp(x + side * gap, FLARE_HALF + 2, W - FLARE_HALF - 2), t: 0, vx: 0, burn: FLARE_BURN })
    }
  },

  tickSunfire(this: Game, dt: number): void {
    if (this.mode !== "playing" || this.envId !== "sun") {
      this.flares = []
      return
    }
    const swarm = this.sunfireOn()
    this.tickWind(dt)
    this.tickStorm(dt)
    // Diving enemies leave a trail of embers.
    if (swarm && !this.reduced) {
      for (const e of this.enemies) {
        if (!e.alive || e.kind === "mega" || e.state !== "dive") continue
        if (Math.random() < 0.55) this.mote(e.x + (Math.random() - 0.5) * 6, e.y - 3, Math.random() < 0.35 ? "#fff0a0" : Math.random() < 0.5 ? "#ffb020" : "#ff5a12")
      }
    }
    // On the regular stages, one flare at a time, and not while a meteor
    // shower or an ambush is going on, so there is one thing to dodge at a time.
    if (swarm && this.flares.length === 0 && this.windT < 0 && this.showerT < 0 && this.ambushT < 0 && this.player.alive) {
      this.flareNext -= dt
      if (this.flareNext <= 0) {
        // Often right under the ship, so it has to move.
        this.startStageFlare()
        this.showTip("flare", "Solar flare! When the surface glows and a column blinks, fire bursts up there. Move out of the way!")
        // Flares come a little more often on each stage of the world.
        const step = clamp(this.stage - 31, 0, 3)
        this.flareNext = 5.5 - step * 0.6 + Math.random() * 3 + FLARE_WARN + FLARE_BURN
      }
    }
    for (const f of this.flares) {
      const before = f.t
      f.t += dt
      if (before < FLARE_WARN && f.t >= FLARE_WARN) {
        this.sfx.flareBurst()
        if (!this.reduced) this.trauma = Math.max(this.trauma, 0.35)
        this.burst(f.x, FLARE_BASE - 4, "#ffd040", 10)
      }
      if (f.t < FLARE_WARN || f.t >= FLARE_WARN + f.burn) continue
      const top = FLARE_BASE - FLARE_TALL * flareRise(f.t)
      const fx = flareX(f)
      if (this.player.alive && Math.abs(this.player.x - fx) < FLARE_HALF + 2 && this.player.y > top) this.hazardHit()
      // It burns up any enemy that flies into it too, for points.
      for (const e of this.enemies) {
        if (!e.alive || e.kind === "mega" || e.state === "wait") continue
        if (Math.abs(e.x - fx) < FLARE_HALF + 3 && e.y > top && e.y < FLARE_BASE) this.killEnemy(e, true)
      }
      if (!this.reduced && Math.random() < 0.8) this.mote(fx + (Math.random() - 0.5) * 12, top + Math.random() * 10, Math.random() < 0.5 ? "#fff0a0" : "#ff8a20")
    }
    this.flares = this.flares.filter((f) => f.t < FLARE_WARN + f.burn)
  },

  // Flames licking up from each enemy, drawn behind them, so they look on fire.
  drawBurningEnemies(this: Game, ctx: CanvasRenderingContext2D): void {
    if (!this.sunfireOn()) return
    const t = this.time
    const glow = burnGlow()
    for (const e of this.enemies) {
      if (!e.alive || e.kind === "mega" || e.state === "wait") continue
      if (e.y < -10 || e.y > H + 10) continue
      const x = Math.round(e.x)
      const y = Math.round(e.y)
      if (glow) ctx.drawImage(glow, x - GLOW_R, y - GLOW_R - 1)
      // Diving: the flames stream back longer.
      const stream = e.state === "dive" ? 3 : 0
      for (let i = -1; i <= 1; i++) {
        const flick = Math.floor(t * 14 + e.id * 3 + i * 5) % 3
        const tall = 2 + flick + stream - Math.abs(i)
        const fx = x + i * 3
        for (let n = 0; n < tall; n++) {
          ctx.fillStyle = n === 0 ? "#ffd040" : n < tall - 1 ? "#ff8a20" : "#ff4010"
          ctx.fillRect(fx, y - 5 - n, 1, 1)
        }
      }
    }
  },

  // The flare: its warning, then the column of fire.
  drawFlares(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.envId !== "sun") return
    for (const f of this.flares) this.drawFlareColumn(ctx, f)
  },

  drawFlareColumn(this: Game, ctx: CanvasRenderingContext2D, f: Flare): void {
    const t = this.time
    const x = Math.round(flareX(f))
    if (f.t < FLARE_WARN) {
      const k = f.t / FLARE_WARN
      const blink = Math.floor(t * (8 + k * 10)) % 2 === 0
      // A sweeping flare also shows the whole path it will slide along, with
      // arrows running the way it will go.
      if (f.vx !== 0) {
        const end = f.x + f.vx * f.burn
        const left = Math.round(Math.min(f.x, end) - FLARE_HALF)
        const right = Math.round(Math.max(f.x, end) + FLARE_HALF)
        ctx.fillStyle = `rgba(255, 200, 100, ${0.05 + k * 0.08})`
        ctx.fillRect(left, FLARE_BASE - FLARE_TALL, right - left + 1, FLARE_TALL)
        const dir = Math.sign(f.vx)
        for (let i = 0; i < 6; i++) {
          const u = (((t * 1.2 + i / 3) % 1) + 1) % 1
          const ax = Math.round(lerpN(f.x, end, u))
          const ay = FLARE_BASE - 24 - (i % 3) * 32
          const a = (0.55 + k * 0.45) * Math.sin(u * Math.PI)
          // A bold chevron: dark outline, bright core, pointing the way it goes.
          for (let n = 0; n < 6; n++) {
            ctx.fillStyle = `rgba(58, 4, 2, ${a})`
            ctx.fillRect(ax - dir * n - 1, ay - n - 1, 3, 3)
            ctx.fillRect(ax - dir * n - 1, ay + n - 1, 3, 3)
          }
          for (let n = 0; n < 6; n++) {
            ctx.fillStyle = `rgba(255, 240, 170, ${a})`
            ctx.fillRect(ax - dir * n, ay - n, 2, 1)
            ctx.fillRect(ax - dir * n, ay + n, 2, 1)
          }
        }
      }
      // The surface boils white-hot under the column.
      const gy = FLARE_BASE - 6
      const glow = ctx.createRadialGradient(x, gy, 1, x, gy, 12 + k * 8)
      glow.addColorStop(0, `rgba(255, 255, 230, ${0.6 + k * 0.4})`)
      glow.addColorStop(0.45, `rgba(255, 220, 100, ${0.4 + k * 0.4})`)
      glow.addColorStop(1, "rgba(255, 120, 20, 0)")
      ctx.fillStyle = glow
      ctx.fillRect(x - 22, gy - 22, 44, 28)
      // A faint wash inside the column marks where the fire will be.
      ctx.fillStyle = `rgba(255, 240, 160, ${(blink ? 0.1 : 0.05) + k * 0.1})`
      ctx.fillRect(x - FLARE_HALF, FLARE_BASE - FLARE_TALL, FLARE_HALF * 2 + 1, FLARE_TALL)
      // The column's edges blink, dark lines so they show over the bright sea.
      if (blink) {
        const top = FLARE_BASE - FLARE_TALL
        for (let y = FLARE_BASE; y > top; y -= 4) {
          ctx.fillStyle = "#3a0402"
          ctx.fillRect(x - FLARE_HALF - 1, y - 2, 1, 2)
          ctx.fillRect(x + FLARE_HALF + 1, y - 2, 1, 2)
          ctx.fillStyle = "#ffe060"
          ctx.fillRect(x - FLARE_HALF, y - 2, 1, 2)
          ctx.fillRect(x + FLARE_HALF, y - 2, 1, 2)
        }
      }
      // Sparks spitting up from the spot.
      for (let i = 0; i < 6; i++) {
        const a = (t * 2 + i * 0.37) % 1
        const sx = x + Math.round(Math.sin(i * 2.1 + t * 3) * 5)
        const sy = Math.round(FLARE_BASE - a * (8 + k * 22))
        ctx.fillStyle = i % 2 ? "#fff0a0" : "#ffb020"
        ctx.fillRect(sx, sy, 1, 1)
      }
      return
    }
    const burn = f.t - FLARE_WARN
    const fade = clamp((f.burn - burn) / 0.2, 0, 1)
    const top = Math.round(FLARE_BASE - FLARE_TALL * flareRise(f.t))
    ctx.globalAlpha = fade
    for (let y = top; y < FLARE_BASE + 4; y++) {
      const wob = Math.round(Math.sin(y * 0.35 + t * 18) * 1.5)
      // It narrows a little toward the top.
      const near = clamp((y - top) / 20, 0.4, 1)
      const half = Math.round(FLARE_HALF * near)
      ctx.fillStyle = "#c81e08"
      ctx.fillRect(x - half - 1 + wob, y, half * 2 + 3, 1)
      ctx.fillStyle = "#ff8a20"
      ctx.fillRect(x - half + 1 + wob, y, half * 2 - 1, 1)
      ctx.fillStyle = "#ffe060"
      ctx.fillRect(x - Math.round(half / 2) + wob, y, Math.round(half / 2) * 2 + 1, 1)
      ctx.fillStyle = "#fffbe8"
      ctx.fillRect(x - 1 + wob, y, 3, 1)
    }
    // A flickering crown of fire at the top.
    for (let i = -3; i <= 3; i++) {
      const tall = 2 + (Math.floor(t * 20 + i * 7) % 4)
      ctx.fillStyle = i === 0 ? "#fff0a0" : "#ff8a20"
      ctx.fillRect(x + i * 2, top - tall, 1, tall)
    }
    ctx.globalAlpha = 1
  },
}

export type SunfireMethods = typeof sunfireMethods
