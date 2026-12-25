import type { Game } from "@/game/engine"
import { HOLE_EVENTS, diskEnd, heartbeat, holeDark, holeEventOn, holeScale, holeX, holeY, setHoleMotion, setHoleScale } from "@/game/blackhole"
import { type Enemy, H, W, clamp } from "./shared"

// The black hole's dangers (stages 6–9, and in the Void's fight: surges from
// its second phase, rocks too in its third).
// Gravity surges (from stage 7): the ring round the dark pulses as a warning,
// then for a moment the hole pulls, drawing the ship and every shot toward
// it; steer against it. Slingshot rocks: a rock glints at the edge of the disk
// and a dotted line shows where it will go, then it is flung out at the
// ship; dodge it, or shoot it twice for points. Only one at a time, and not
// during meteor showers or ambushes.
// These are methods of Game; engine.ts attaches them to Game.prototype.

// A surge: its warning, the pull, how hard it pulls the ship and bends the
// shots, and the time between surges.
const SURGE_WARN = 1.2
const SURGE_PULL = 1.6
const SURGE_SHIP = 26
const SURGE_SHOTS = 55
const SURGE_FIRST = 9
// How big the hole is drawn on each stage of its world (6 to 10): it grows
// as the ship comes closer, until it nearly fills the screen.
const GROW = [1.3, 1.42, 1.55, 1.7, 1.85]
// A torn star: once a stage, this long after the stage starts (give or take),
// lasting this long.
const TEAR_FROM = 7
const TEAR_SPREAD = 7
const TEAR = 7
// Enemies destroyed this close to the hole (times its size) are pulled in.
const SHRED_NEAR = 55

export type Shred = { x: number; y: number; c: string; t: number }

// A speck of dust or tiny debris drifting into the hole: where it is round
// the hole (angle, distance), and its colour while still far out.
export type Dust = { a: number; r: number; c: string; hot: number }
// At most this many at once, one every so often (seconds).
const DUST_MAX = 10
const DUST_EVERY = 0.45
const DUST_COLOURS = ["#9a8ab8", "#b09080", "#8a9ac0", "#b08aa8"]

// A slingshot rock: its warning, its speed, how hard it is, what it's worth,
// and the time between rocks.
const SLING_WARN = 0.9
const SLING_SPEED = 78
const SLING_HP = 2
const SLING_POINTS = 150
const SLING_FIRST = 5

// (`loose`: left over from a stage that has ended: it flies on, harmless.)
export type Sling = { x: number; y: number; vx: number; vy: number; t: number; hp: number; spin: number; hurt: number; loose?: boolean }

export const gravityMethods = {
  // Whether the black hole's dangers are on: its regular stages.
  gravityOn(this: Game): boolean {
    if (this.envId !== "rocks" || this.mode !== "playing") return false
    return (this.wave === "swarm" && !this.isBossStage()) || this.voidHoleOn()
  },

  /* Whether the black hole is fighting alongside the Void: from its second
     phase, while it is up and fighting (not waking, roaring, making its last
     move, or dying). */
  voidHoleOn(this: Game): boolean {
    if (this.stage !== 10 || this.wave !== "boss" || this.voidBirth || this.vdWake >= 0 || this.vdRage >= 0 || this.vdConsume >= 0) return false
    const e = this.enemies.find((q) => q.alive && this.isVoid(q))
    return !!e && this.bossPhase(e) >= 2
  },

  /* Grows the hole toward its size for this stage, smoothly (snapping when a
     warp jumps several stages, or with reduced motion). Called as it is drawn. */
  growHole(this: Game): void {
    const dt = clamp(this.time - this.holeGrowAt, 0, 0.1)
    this.holeGrowAt = this.time
    const want = GROW[clamp(this.stage - 6, 0, 4)] ?? 1
    if (Math.abs(want - this.holeGrow) > 0.2 || this.reduced) this.holeGrow = want
    else this.holeGrow += clamp(want - this.holeGrow, -dt * 0.04, dt * 0.04)
    setHoleScale(this.holeGrow)
    this.moveHole(dt)
  },

  /* The hole is alive: the dark swells a pixel or two on each heartbeat; on
     its regular stages it sways slowly within its disk, and in a gravity
     surge it lurches toward the ship and settles back. (The disk stays put.)
     Still for the Void's fight, the dive into it, and with reduced motion. */
  moveHole(this: Game, dt: number): void {
    if (this.reduced) {
      this.holeShiftX = 0
      this.holeShiftY = 0
      setHoleMotion(0, 0, 0)
      return
    }
    let tx = 0
    let ty = 0
    const live = this.mode === "playing" || this.mode === "ready" || this.mode === "down" || this.mode === "bonus"
    this.holeFlare = Math.max(0, this.holeFlare - dt * 1.1)
    // (Lively in the Void's fight too, once it is up, but still while it
    // rises out of the hole and when it is dragged back in.)
    const fighting = this.stage === 10 && this.wave === "boss" && !this.voidBirth && this.vdWake < 0 && this.bossFall <= 0 && this.enemies.some((e) => e.alive && this.isVoid(e))
    if (((this.wave === "swarm" && !this.isBossStage()) || fighting) && live) {
      // The slow sway.
      tx = 3 * Math.sin(this.time * 0.48)
      ty = 2 * Math.sin(this.time * 0.7 + 1)
      // The lurch toward the ship in a surge's pull.
      if (this.surgeT >= SURGE_WARN && this.surgeT < SURGE_WARN + SURGE_PULL) {
        const k = Math.sin(((this.surgeT - SURGE_WARN) / SURGE_PULL) * Math.PI)
        const dx = this.player.x - 80
        const dy = this.player.y - 102
        const d = Math.hypot(dx, dy) || 1
        tx += (dx / d) * 7 * k
        ty += (dy / d) * 7 * k
      }
      // Answering the Void's roar: a jolt toward the ship.
      if (this.holeFlare > 0) {
        const dx = this.player.x - 80
        const dy = this.player.y - 102
        const d = Math.hypot(dx, dy) || 1
        const f = Math.sin(Math.min(1, this.holeFlare) * Math.PI)
        tx += (dx / d) * 6 * f
        ty += (dy / d) * 6 * f
      }
    }
    const ease = 1 - Math.exp(-dt * 6)
    this.holeShiftX += (tx - this.holeShiftX) * ease
    this.holeShiftY += (ty - this.holeShiftY) * ease
    const swell = this.mode === "warp" ? 0 : heartbeat(this.time) * 2.4
    setHoleMotion(this.holeShiftX, this.holeShiftY, swell)
  },

  // The torn star: counts down once per regular stage, then plays out.
  tickTear(this: Game, dt: number): void {
    // The sounds of the life round the hole, in step with it (HOLE_EVENTS).
    if (this.envId === "rocks" && (this.mode === "playing" || this.mode === "ready") && !this.reduced && this.wave !== "boss") {
      const hit = (period: number, seed: number, at = 0) => {
        const now = (((this.time - at) % period) + period) % period
        const was = (((this.time - dt - at) % period) + period) % period
        return now < was && holeEventOn(seed, Math.floor((this.time - at) / period))
      }
      if (hit(HOLE_EVENTS.wreck, 801, HOLE_EVENTS.wreckFor)) this.sfx.holeSwallow()
      if (hit(HOLE_EVENTS.ripple, 808)) this.sfx.gravWhum()
      if (hit(HOLE_EVENTS.jet, 807)) this.sfx.burnWhoosh()
      if (hit(HOLE_EVENTS.flare, 805) && Math.floor(this.time / HOLE_EVENTS.flare) % 2 === 0) this.sfx.flareSizzle()
    }
    if (this.tearT >= 0) {
      const before = this.tearT
      this.tearT += dt
      if (before < TEAR * 0.3 && this.tearT >= TEAR * 0.3) this.sfx.starTear()
      if (this.tearT >= TEAR) {
        this.tearT = -1
        this.tearAt = Infinity
      }
      return
    }
    if (this.envId !== "rocks" || this.wave !== "swarm" || this.isBossStage() || this.tearAt === Infinity) return
    this.tearAt -= dt
    if (this.tearAt > 0) return
    this.tearT = 0
    this.tearSide = Math.random() < 0.5 ? -1 : 1
  },

  // The black hole's hum: a deep drone under everything in its world,
  // swelling on each heartbeat. Silent elsewhere and in menus.
  holeHumLevel(this: Game): number {
    if (this.envId !== "rocks") return 0
    if (this.mode !== "playing" && this.mode !== "ready" && this.mode !== "down" && this.mode !== "bonus") return 0
    return 0.24 + 0.16 * heartbeat(this.time)
  },

  // How far the torn star has got (0 to 1), or -1.
  tearPhase(this: Game): number {
    return this.tearT >= 0 && !this.reduced ? this.tearT / TEAR : -1
  },

  /* An enemy destroyed near the hole is pulled in: its wreck stretches into a
     thin streak spiralling into the dark. Returns whether it was. */
  shredEnemy(this: Game, e: Enemy, color: string): boolean {
    if (this.envId !== "rocks" || e.kind === "mega" || this.reduced) return false
    const near = SHRED_NEAR * holeScale()
    if (Math.hypot(e.x - holeX(), e.y - holeY()) > near) return false
    this.shreds.push({ x: e.x, y: e.y, c: color, t: 0 })
    if (this.shreds.length > 10) this.shreds.shift()
    return true
  },

  tickShreds(this: Game, dt: number): void {
    for (const s of this.shreds) s.t += dt
    this.shreds = this.shreds.filter((s) => s.t < 1.2)
    this.tickDust(dt)
  },

  /* The hole is always feeding: specks of dust and tiny debris drift in from
     the edges now and then, slow and dim far out, spiralling faster and
     glowing hotter as they near the dark, where they vanish. (Not with
     reduced motion, and not while the ship falls in.) */
  tickDust(this: Game, dt: number): void {
    const on = this.envId === "rocks" && !this.reduced && (this.mode === "playing" || this.mode === "ready" || this.mode === "bonus" || this.mode === "down")
    if (!on) {
      this.dust = []
      return
    }
    this.dustNext -= dt
    if (this.dustNext <= 0 && this.dust.length < DUST_MAX) {
      this.dustNext = DUST_EVERY * (0.6 + Math.random() * 0.8)
      this.dust.push({ a: Math.random() * Math.PI * 2, r: 68 + Math.random() * 26, c: DUST_COLOURS[Math.floor(Math.random() * DUST_COLOURS.length)] ?? "#5a4a6e", hot: 0 })
    }
    const dark = holeDark()
    for (const d of this.dust) {
      // Faster the nearer it gets, round and in (the way the disk turns).
      d.a -= (0.3 + 20 / d.r) * dt
      d.r -= (8 + 4000 / (d.r * d.r)) * dt
      d.hot = clamp(1 - (d.r - dark) / 40, 0, 1)
    }
    this.dust = this.dust.filter((d) => d.r > dark + 0.5)
  },

  drawDust(this: Game, ctx: CanvasRenderingContext2D): void {
    if (!this.dust.length) return
    for (const d of this.dust) {
      const x = holeX() + Math.cos(d.a) * d.r
      const y = holeY() + Math.sin(d.a) * d.r * 0.78
      if (y < 16 || y > H - 16) continue
      // A speck with a streak behind it along its path: dim far out, longer
      // and glowing hotter near the dark.
      const tail = d.hot > 0.5 ? 4 : d.hot > 0.2 ? 3 : 2
      for (let i = tail; i >= 1; i--) {
        const back = d.a + i * (0.025 + d.hot * 0.03)
        const r = d.r + i * 0.8
        ctx.fillStyle = i === 1 && d.hot > 0.3 ? "#ffb060" : d.hot > 0.4 ? "#a04a3a" : "#4a3a5e"
        ctx.fillRect(Math.round(holeX() + Math.cos(back) * r), Math.round(holeY() + Math.sin(back) * r * 0.78), 1, 1)
      }
      ctx.fillStyle = d.hot > 0.75 ? "#ffffff" : d.hot > 0.45 ? "#ffe0a0" : d.hot > 0.2 ? "#ffb070" : d.c
      ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
    }
  },

  /* The streaks: each a line of bits of the wreck, the front racing ahead,
     winding inward and flattening toward the disk as they near the dark,
     white-hot at the front, the enemy's colour behind, fading as they go. */
  drawShreds(this: Game, ctx: CanvasRenderingContext2D): void {
    const dark = holeDark()
    ctx.save()
    ctx.globalCompositeOperation = "lighter"
    ctx.lineCap = "round"
    for (const s of this.shreds) {
      const dx = s.x - holeX()
      const dy = s.y - holeY()
      const r0 = Math.hypot(dx, dy)
      const a0 = Math.atan2(dy, dx)
      let prev: { x: number; y: number } | null = null
      for (let j = 0; j < 18; j++) {
        const p = clamp(s.t / 0.9 - j * 0.03, 0, 1)
        if (p <= 0 || p >= 1) {
          prev = null
          continue
        }
        const r = (r0 - dark) * Math.pow(1 - p, 1.3) + dark
        if (r <= dark + 0.5) {
          prev = null
          continue
        }
        const a = a0 + p * 2.2
        const pt = { x: holeX() + Math.cos(a) * r, y: holeY() + Math.sin(a) * r * (1 - 0.55 * p) }
        if (prev) {
          const fade = 1 - p
          ctx.strokeStyle = hexA(s.c, 0.55 * fade)
          ctx.lineWidth = 3
          ctx.beginPath()
          ctx.moveTo(prev.x, prev.y)
          ctx.lineTo(pt.x, pt.y)
          ctx.stroke()
          ctx.strokeStyle = j < 6 ? `rgba(255, 255, 255, ${fade})` : hexA(s.c, fade)
          ctx.lineWidth = 1
          ctx.beginPath()
          ctx.moveTo(prev.x, prev.y)
          ctx.lineTo(pt.x, pt.y)
          ctx.stroke()
        }
        prev = pt
      }
    }
    ctx.restore()
  },

  // Clears them (a stage ending or starting).
  endGravity(this: Game): void {
    this.tearT = -1
    this.tearAt = TEAR_FROM + Math.random() * TEAR_SPREAD
    this.shreds = []
    this.surgeT = -1
    this.surgeNext = SURGE_FIRST
    // A rock already flung flies on, harmless; one not yet thrown is dropped.
    this.slings = this.slings.filter((s) => s.t >= SLING_WARN)
    for (const s of this.slings) s.loose = true
    this.slingNext = SLING_FIRST
  },

  tickGravity(this: Game, dt: number): void {
    this.tickShreds(dt)
    if (this.envId === "rocks" && this.mode === "playing") this.tickTear(dt)
    if (!this.gravityOn()) {
      this.surgeT = -1
      // Rocks already flung fly on, harmless (one not yet thrown is dropped).
      this.slings = this.slings.filter((s) => s.loose || s.t >= SLING_WARN)
      for (const s of this.slings) s.loose = true
      for (const s of this.slings) {
        s.x += s.vx * dt
        s.y += s.vy * dt
        s.spin += dt * 5
      }
      this.slings = this.slings.filter((s) => s.y < H + 10 && s.x > -10 && s.x < W + 10)
      return
    }
    // (Nothing new starts once the enemies are all gone.)
    const quiet = this.showerT < 0 && this.ambushT < 0 && this.player.alive && this.enemies.some((e) => e.alive)
    // In the Void's fight: not while it pulls the ship with its own well, nor
    // while it throws its rocks.
    const fight = this.wave === "boss"
    const busy = fight && (this.bossAct === "well" || this.bossAct === "meteor")
    // Surges.
    if (this.surgeT < 0) {
      if (this.stage >= 7 && quiet && this.slings.length === 0 && !busy) {
        this.surgeNext -= dt
        if (this.surgeNext <= 0) {
          this.surgeT = 0
          this.sfx.surgeWarn()
          this.showTip("surge", "Gravity surge! When the ring pulses, the black hole pulls you and every shot toward it. Steer against it!")
          // No rock comes until it has passed.
          this.slingNext = Math.max(this.slingNext, SURGE_WARN + SURGE_PULL + 1)
        }
      }
    } else {
      const before = this.surgeT
      this.surgeT += dt
      if (before < SURGE_WARN && this.surgeT >= SURGE_WARN) this.sfx.surgePull()
      if (this.surgeT >= SURGE_WARN && this.surgeT < SURGE_WARN + SURGE_PULL) {
        const k = Math.sin(((this.surgeT - SURGE_WARN) / SURGE_PULL) * Math.PI)
        // Shots bend toward the hole; any pulled right into the dark are
        // swallowed, with a spark. (Not the player's in the Void's fight: the
        // Void sits over the hole, so they must still reach it.)
        const swallow = holeDark() - 2
        for (const b of this.bullets) {
          if (!b.alive) continue
          const dx = holeX() - b.x
          const dy = holeY() - b.y
          const d = Math.max(12, Math.hypot(dx, dy))
          b.x += (dx / d) * SURGE_SHOTS * k * dt
          b.y += (dy / d) * SURGE_SHOTS * 0.4 * k * dt
          if (k > 0.3 && Math.hypot(dx, dy) < swallow && !(b.friendly && this.wave === "boss")) {
            b.alive = false
            if (!this.reduced) this.mote(b.x, b.y, b.friendly ? "#7ee8ff" : "#c8a8ff")
          }
        }
        if (!this.reduced && Math.random() < 0.6) {
          const a = Math.random() * Math.PI * 2
          this.mote(holeX() + Math.cos(a) * 60, holeY() + Math.sin(a) * 40, Math.random() < 0.5 ? "#c8a8ff" : "#ffb070")
        }
      }
      if (this.surgeT >= SURGE_WARN + SURGE_PULL) {
        this.surgeT = -1
        this.surgeNext = fight ? 9 + Math.random() * 3 : 10 + Math.random() * 4 - clamp(this.stage - 7, 0, 2)
      }
    }
    // Slingshot rocks (in the Void's fight, only in its third phase).
    const voidRocks = !fight || this.enemies.some((e) => e.alive && this.isVoid(e) && this.bossPhase(e) >= 3)
    if (this.slings.length === 0 && this.surgeT < 0 && quiet && voidRocks && !busy) {
      this.slingNext -= dt
      if (this.slingNext <= 0) {
        // From one end of the disk, aimed near the ship.
        const side = Math.random() < 0.5 ? -1 : 1
        const end = diskEnd(side)
        const sx = end.x
        const sy = end.y + (Math.random() - 0.5) * 6
        const tx = this.player.x + (Math.random() - 0.5) * 24
        const ty = this.player.y + 10
        const d = Math.hypot(tx - sx, ty - sy)
        this.slings.push({ x: sx, y: sy, vx: ((tx - sx) / d) * SLING_SPEED, vy: ((ty - sy) / d) * SLING_SPEED, t: 0, hp: SLING_HP, spin: Math.random() * 6, hurt: 0 })
        this.sfx.slingWarn()
        this.showTip("sling", "A rock is being flung out of the disk! The dotted line shows its path. Dodge it or shoot it twice.")
        // Come a little more often on each stage.
        this.slingNext = fight ? 8 + Math.random() * 3 : 7 + Math.random() * 3 - clamp(this.stage - 6, 0, 3) * 0.7
      }
    }
    for (const s of this.slings) {
      const before = s.t
      s.t += dt
      s.hurt = Math.max(0, s.hurt - dt)
      if (s.t < SLING_WARN) continue
      if (before < SLING_WARN) this.sfx.slingThrow()
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.spin += dt * 5
      if (!this.reduced && Math.random() < 0.7) this.mote(s.x - s.vx * 0.04, s.y - s.vy * 0.04, Math.random() < 0.5 ? "#ffb070" : "#8a6a50")
      if (s.loose) continue
      // Shot by the player.
      for (const b of this.bullets) {
        if (!b.alive || !b.friendly) continue
        if (Math.abs(b.x - s.x) < 6 && Math.abs(b.y - s.y) < 7) {
          b.alive = false
          s.hp -= 1
          s.hurt = 0.1
          this.sfx.iceHit()
          if (s.hp <= 0) {
            this.burst(s.x, s.y, "#ffb070", 10)
            this.burst(s.x, s.y, "#8a6a50", 8)
            this.sfx.explode(false)
            this.addScore(SLING_POINTS)
            this.popup(s.x, s.y - 6, `${SLING_POINTS}`)
          }
          break
        }
      }
      if (s.hp <= 0) continue
      // Hitting the ship.
      if (this.player.alive && Math.abs(s.x - this.player.x) < 7 && Math.abs(s.y - this.player.y) < 6) {
        s.hp = 0
        this.burst(s.x, s.y, "#ffb070", 8)
        this.hazardHit()
      }
    }
    this.slings = this.slings.filter((s) => s.hp > 0 && s.y < H + 10 && s.x > -10 && s.x < W + 10)
  },

  /* How far a surge pulls the ship this frame. Like the solar wind, the finger
     steering the ship is pulled along too, so it drifts until you move. */
  gravityPush(this: Game, dt: number): number {
    if (this.surgeT < SURGE_WARN || this.mode !== "playing") return 0
    const k = (this.surgeT - SURGE_WARN) / SURGE_PULL
    if (k >= 1) return 0
    const dx = holeX() - this.player.x
    if (Math.abs(dx) < 2) return 0
    const push = Math.sign(dx) * SURGE_SHIP * Math.sin(k * Math.PI) * Math.min(1, Math.abs(dx) / 30) * dt
    this.pointerAim += push
    this.pointerShip += push
    return push
  },

  // How hard the ring round the dark is pulsing (0 to 1), for the scene.
  surgeGlow(this: Game): number {
    // The hole flaring as the Void roars (see holeFlare).
    if (this.surgeT < 0) return clamp(this.holeFlare, 0, 1)
    if (this.surgeT < SURGE_WARN) {
      const k = this.surgeT / SURGE_WARN
      return (0.5 + 0.5 * Math.sin(this.surgeT * (10 + k * 14))) * (0.4 + 0.6 * k)
    }
    const k = (this.surgeT - SURGE_WARN) / SURGE_PULL
    return k < 1 ? Math.sin(k * Math.PI) : 0
  },

  /* The surge on screen: rings of violet light closing in on the hole while
     it warns, then streaks of light rushing in toward it while it pulls. */
  drawGravitySurge(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.surgeT < 0 || this.reduced) return
    ctx.save()
    if (this.surgeT < SURGE_WARN) {
      const k = this.surgeT / SURGE_WARN
      for (let i = 0; i < 2; i++) {
        const u = (this.surgeT * 1.4 + i * 0.5) % 1
        const r = 70 * (1 - u) + 18
        ctx.strokeStyle = `rgba(200, 170, 255, ${(0.25 + 0.4 * k) * u})`
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.ellipse(holeX(), holeY(), r, r * 0.7, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
    } else {
      const k = (this.surgeT - SURGE_WARN) / SURGE_PULL
      const s = Math.sin(Math.min(1, k) * Math.PI)
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + i * 0.37
        const u = (this.surgeT * 1.8 + i * 0.29) % 1
        const r0 = 90 * (1 - u) + 20
        const r1 = r0 + 6 + 10 * s
        ctx.strokeStyle = `rgba(${i % 3 === 0 ? "255, 200, 140" : "200, 170, 255"}, ${0.55 * s * u})`
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.moveTo(holeX() + Math.cos(a) * r1, holeY() + Math.sin(a) * r1 * 0.75)
        ctx.lineTo(holeX() + Math.cos(a) * r0, holeY() + Math.sin(a) * r0 * 0.75)
        ctx.stroke()
      }
    }
    ctx.restore()
  },

  /* The rocks: while one is about to be flung, a glint where it sits and a
     dotted line along its path; then the rock itself, big and glowing hot
     from the disk (so it can't be mistaken for the harmless rocks drifting
     into the hole), its path still marked ahead of it, flashing white when hit. */
  drawSlings(this: Game, ctx: CanvasRenderingContext2D): void {
    for (const s of this.slings) {
      const len = Math.hypot(s.vx, s.vy)
      const ux = s.vx / len
      const uy = s.vy / len
      const warn = s.t < SLING_WARN
      const k = warn ? s.t / SLING_WARN : 1
      // Its path, dots marching outward (not once it is harmless).
      for (let d = 8; d < 220 && !s.loose; d += 5) {
        const x = s.x + ux * d
        const y = s.y + uy * d
        if (y > H - 16 || x < 0 || x > W) break
        const march = ((d / 5 - this.time * 10) % 3 + 3) % 3
        if (march > 1.2) continue
        const fade = warn ? 0.5 + 0.5 * k : Math.max(0, 0.7 - d / 160)
        ctx.fillStyle = `rgba(255, 150, 70, ${fade})`
        ctx.fillRect(Math.round(x), Math.round(y), 2, 1)
      }
      if (warn) {
        // The glint.
        const g = 2 + Math.round(k * 4)
        ctx.fillStyle = Math.floor(this.time * 12) % 2 ? "#ffffff" : "#ff9040"
        ctx.fillRect(Math.round(s.x) - g, Math.round(s.y), g * 2 + 1, 1)
        ctx.fillRect(Math.round(s.x), Math.round(s.y) - g, 1, g * 2 + 1)
        continue
      }
      const x = Math.round(s.x)
      const y = Math.round(s.y)
      // A hot glow round it.
      ctx.save()
      ctx.globalCompositeOperation = "lighter"
      const glow = ctx.createRadialGradient(x, y, 1, x, y, 9)
      glow.addColorStop(0, "rgba(255, 140, 50, 0.6)")
      glow.addColorStop(1, "rgba(255, 60, 0, 0)")
      ctx.fillStyle = glow
      ctx.fillRect(x - 9, y - 9, 18, 18)
      ctx.restore()
      const rows =
        Math.floor(s.spin) % 2 === 0
          ? ["..##..", ".####.", "######", "######", ".####.", "..##.."]
          : [".###..", "#####.", "######", ".#####", ".####.", "..##.."]
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 6; c++) {
          if (rows[r][c] !== "#") continue
          ctx.fillStyle = "#1a0604"
          ctx.fillRect(x - 3 + c - 1, y - 3 + r, 1, 1)
          ctx.fillRect(x - 3 + c + 1, y - 3 + r, 1, 1)
          ctx.fillRect(x - 3 + c, y - 3 + r + 1, 1, 1)
        }
      }
      for (let r = 0; r < 6; r++) {
        for (let c = 0; c < 6; c++) {
          if (rows[r][c] !== "#") continue
          const core = (r === 2 || r === 3) && c > 1 && c < 4
          ctx.fillStyle = s.hurt > 0 ? "#ffffff" : core ? "#fff0b0" : (r + c) % 2 === 0 ? "#ff8a30" : "#d04a18"
          ctx.fillRect(x - 3 + c, y - 3 + r, 1, 1)
        }
      }
    }
  },
}

// A colour with an alpha, from #rrggbb.
function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1, 7), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${clamp(a, 0, 1)})`
}

export type GravityMethods = typeof gravityMethods
