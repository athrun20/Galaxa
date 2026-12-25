import type { Game } from "@/game/engine"
import { type Enemy, W, clamp, easeInOut, lerp } from "./shared"
import { PLANET_EVENTS } from "@/game/underworld"

/* World 4's sounds and dangers, down in the planet.
   Sound: a quiet bed for each place (the shared roar, low), and now and
   then a sound of the place: insects and birds in the jungle and ruins,
   water dripping in the tunnels and caves, the hive's slow wet heartbeat
   (louder while the Brood Queen is there).
   Dangers, each with a clear warning first:
     18, the tunnels: dart traps. A slot in a wall glows and ticks, then a
         dart shoots straight across the corridor.
     19, the caves: falling rock. A shadow grows on the floor where it will
         land, ringed in red, then it crashes down there.
   Bugs from the rock: in the caves, half the swarm crawls out of cracks in
   the walls instead of flying in. In the hive, in the Brood Queen's fight
   (phase 2 on), eggs in the walls push out and hatch too. */

export type Dart = { x: number; y: number; dir: number; t: number }
export type Rockfall = { x: number; y: number; t: number }

// The tunnel walls' faces, where the darts come from.
const FACE = 38
// How long a dart's slot glows before it fires, and its speed.
const DART_WARN = 0.9
const DART_SPEED = 150
// How long a falling rock's shadow grows before it lands, and how long the
// rock lies there after.
const ROCK_WARN = 1.3
const ROCK_LIE = 1.2
const ROCK_HIT = 8
// How long a bug's crack glows in the wall before it breaks out, the share
// of its way in spent crawling out of the rock, and the hive's wall eggs.
const CRACK_WARN = 0.8
const CRAWL = 0.22
const WALL_EGG_GAP = [9, 13]

export const depthsMethods = {
  // How loud the quiet bed of sound is in world 4 (the shared roar).
  depthsHumLevel(this: Game): number {
    if (this.envId !== "grave") return 0
    if (this.mode !== "playing" && this.mode !== "ready" && this.mode !== "down" && this.mode !== "bonus") return 0
    return [0.06, 0.12, 0.07, 0.07, 0.1][clamp(this.stage - 16, 0, 4)] ?? 0
  },

  // Whether this bug crawls out of a cave wall to join the swarm.
  crawlsOut(this: Game, e: Enemy): boolean {
    return this.stage === 19 && this.envId === "grave" && e.kind !== "mega" && e.id % 2 === 0 && !e.onePass
  },

  // Where its crack is: low in the wall's rock, on its side of the cave.
  crackAt(this: Game, e: Enemy): { x: number; y: number; dir: number } {
    const dir = e.diveSide < 0 ? -1 : 1
    const y = 34 + ((e.id * 37) % 96)
    return { x: dir < 0 ? 14 : W - 15, y, dir }
  },

  // Its way in: it shoulders out of the rock in jerks, then flies to its spot.
  sampleCrawl(this: Game, e: Enemy, u: number, slotX: number, slotY: number): { x: number; y: number } {
    const c = this.crackAt(e)
    const out = c.x - c.dir * 10
    if (u < CRAWL) {
      const k = u / CRAWL
      const step = Math.floor(k * 4) / 4 + easeInOut((k * 4) % 1) / 4
      return { x: lerp(c.x, out, step), y: c.y + Math.sin(k * 20) * 0.8 }
    }
    const k = easeInOut((u - CRAWL) / (1 - CRAWL))
    const arc = Math.sin(k * Math.PI) * 10
    return { x: lerp(out, slotX, k), y: lerp(c.y, slotY, k) - arc }
  },

  tickDepths(this: Game, dt: number): void {
    if (this.envId !== "grave") {
      this.darts = []
      this.rockfalls = []
      return
    }
    // Rubble as a bug breaks out of the cave wall.
    if (this.stage === 19 && !this.reduced) {
      for (const e of this.enemies) {
        if (!e.alive || e.state !== "enter" || !this.crawlsOut(e) || e.t > CRAWL) continue
        if (Math.random() < 0.35) {
          const c = this.crackAt(e)
          this.mote(c.x - c.dir * 3, c.y + (Math.random() - 0.5) * 6, Math.random() < 0.5 ? "#5a4a5e" : "#8a7a86", 0.35)
        }
      }
    }
    // The hive's wall eggs, pushing out in the Brood Queen's fight.
    if (this.stage === 20 && this.wave === "boss" && this.mode === "playing" && this.bossFall <= 0 && this.player.alive) {
      const q = this.enemies.find((m) => this.isBrood(m) && m.alive)
      if (q && this.bossPhase(q) >= 2) {
        this.wallEggNext -= dt
        if (this.wallEggNext <= 0) {
          const [lo, hi] = WALL_EGG_GAP
          this.wallEggNext = (lo ?? 9) + Math.random() * ((hi ?? 13) - (lo ?? 9))
          const left = Math.random() < 0.5
          const x = left ? 12 : W - 12
          const y = 44 + Math.random() * 60
          const egg = this.armTagged(x, y, left ? 18 : -18, 6, "egg")
          if (egg) {
            egg.arc = this.time + 3.4
            egg.wide = y + 4
          }
          this.burst(x, y, "#e8f0c0", 5)
          this.sfx.bqLay()
        }
      }
    } else {
      this.wallEggNext = 6
    }
    const live = this.mode === "playing"
    // The sounds of the place.
    if (live || this.mode === "ready") {
      this.ambNext -= dt
      if (this.ambNext <= 0) {
        const n = this.stage
        if (n === 16) {
          if (Math.random() < 0.6) this.sfx.chirp()
          else this.sfx.birdCall()
          this.ambNext = 1.2 + Math.random() * 2.2
        } else if (n === 17) {
          if (Math.random() < 0.5) this.sfx.birdCall()
          else this.sfx.chirp()
          this.ambNext = 2 + Math.random() * 3
        } else if (n === 18 || n === 19) {
          this.sfx.drip(n === 19)
          this.ambNext = 1.1 + Math.random() * 2.4
        } else {
          // The hive's heartbeat, louder while the Queen is there.
          const queen = this.enemies.some((e) => e.alive && e.kind === "mega")
          this.sfx.hiveBeat(queen ? 1 : 0.55)
          this.ambNext = queen ? 0.95 : 1.4
        }
      }
    }
    // The places' events, in step with the pictures (PLANET_EVENTS).
    if ((live || this.mode === "ready") && !this.reduced && this.wave !== "boss") {
      const hit = (period: number, at = 0) => {
        const now = (((this.time - at) % period) + period) % period
        const was = (((this.time - dt - at) % period) + period) % period
        return now < was
      }
      const n = this.stage
      if (n === 16 && hit(PLANET_EVENTS.parrots)) this.sfx.parrotSquawk()
      if (n === 17 && hit(PLANET_EVENTS.crumble)) this.sfx.stoneCrumble()
      if (n === 18 && hit(PLANET_EVENTS.eyes)) this.sfx.eyeHum()
      if (n === 18 && hit(PLANET_EVENTS.bats)) this.sfx.batSqueaks()
      if (n === 19 && hit(PLANET_EVENTS.beast)) this.sfx.caveGrowl()
      if (n === 20 && hit(PLANET_EVENTS.eggs, 0.2)) this.sfx.eggSquelch()
    }
    // The dangers (not while the boss fights, not before the swarm is in).
    const foes = this.enemies.some((e) => e.alive)
    const quiet = live && foes && !this.isBossStage() && this.player.alive
    if (this.stage === 18 && quiet) {
      this.dartNext -= dt
      if (this.dartNext <= 0) {
        this.dartNext = 4.5 + Math.random() * 2
        const dir = Math.random() < 0.5 ? 1 : -1
        // Usually level with the ship or a little ahead of it.
        const y = clamp(this.player.y - Math.random() * 60, 60, 170)
        this.darts.push({ x: dir > 0 ? FACE : W - 1 - FACE, y, dir, t: 0 })
        this.sfx.dartArm()
      }
    }
    for (const d of this.darts) {
      const before = d.t
      d.t += dt
      if (before < DART_WARN && d.t >= DART_WARN) this.sfx.dartFire()
      if (d.t < DART_WARN) continue
      d.x += d.dir * DART_SPEED * dt
      if (this.player.alive && Math.abs(d.x - this.player.x) < 5 && Math.abs(d.y - this.player.y) < 4) {
        this.burst(this.player.x, this.player.y - 2, "#c8bca0", 6)
        d.x = d.dir > 0 ? W + 20 : -20
        this.hazardHit()
      }
    }
    this.darts = this.darts.filter((d) => d.x > -12 && d.x < W + 12)
    if (this.stage === 19 && quiet) {
      this.rockNext -= dt
      if (this.rockNext <= 0) {
        this.rockNext = 4 + Math.random() * 2
        // Aimed near the ship, a little ahead of it.
        const x = clamp(this.player.x + (Math.random() - 0.5) * 30, 46, W - 46)
        const y = clamp(this.player.y - 10 - Math.random() * 40, 70, 170)
        this.rockfalls.push({ x, y, t: 0 })
        this.sfx.rockCrack()
      }
    }
    for (const r of this.rockfalls) {
      const before = r.t
      r.t += dt
      if (before < ROCK_WARN && r.t >= ROCK_WARN) {
        this.sfx.rockCrash()
        if (!this.reduced) this.bump(0.25)
        for (let i = 0; i < 8; i++) this.mote(r.x + (Math.random() - 0.5) * 12, r.y + (Math.random() - 0.5) * 6, i % 2 ? "#5a4e6a" : "#8a7a9a", 0.4)
        if (this.player.alive && Math.hypot(r.x - this.player.x, r.y - this.player.y) < ROCK_HIT) this.hazardHit()
      }
    }
    this.rockfalls = this.rockfalls.filter((r) => r.t < ROCK_WARN + ROCK_LIE)
    if (!live) {
      this.dartNext = Math.max(this.dartNext, 2.5)
      this.rockNext = Math.max(this.rockNext, 2.5)
    }
  },

  drawDepths(this: Game, ctx: CanvasRenderingContext2D): void {
    // Cracks in the cave walls glowing just before a bug breaks out.
    if (this.stage === 19 && this.envId === "grave") {
      for (const e of this.enemies) {
        if (!e.alive || !this.crawlsOut(e)) continue
        const soon = e.state === "wait" && e.enterDelay < CRACK_WARN
        const going = e.state === "enter" && e.t < CRAWL
        if (!soon && !going) continue
        const c = this.crackAt(e)
        const g = going ? 1 : 1 - e.enterDelay / CRACK_WARN
        const len = Math.round(2 + g * 6)
        ctx.fillStyle = going ? "#ffb060" : Math.floor(this.time * 10) % 2 === 0 ? "#c86030" : "#6a2a18"
        for (let i = 0; i < len; i++) {
          const zig = (i % 3) - 1
          ctx.fillRect(Math.round(c.x + zig), Math.round(c.y - len / 2 + i), 1, 1)
        }
        if (g > 0.5) {
          ctx.fillStyle = "rgba(255, 150, 70, 0.25)"
          ctx.fillRect(Math.round(c.x - 2), Math.round(c.y - len / 2 - 1), 5, len + 2)
        }
      }
    }
    for (const d of this.darts) {
      if (d.t < DART_WARN) {
        // The slot in the wall, glowing, blinking faster as it's about to
        // fire.
        const blink = Math.floor(d.t * (6 + d.t * 14)) % 2 === 0
        ctx.fillStyle = blink ? "#ff4030" : "#7a1a10"
        ctx.fillRect(Math.round(d.x - (d.dir > 0 ? 2 : 0)), Math.round(d.y - 1), 3, 3)
        if (blink) {
          ctx.fillStyle = "rgba(255, 80, 40, 0.35)"
          ctx.fillRect(Math.round(d.x - 4), Math.round(d.y - 4), 9, 9)
        }
        continue
      }
      // The dart: a shaft with a red tip, a short streak behind.
      const x = Math.round(d.x)
      const y = Math.round(d.y)
      ctx.fillStyle = "#3a2a1a"
      ctx.fillRect(d.dir > 0 ? x - 10 : x + 5, y, 6, 1)
      ctx.fillStyle = "#c8bca0"
      ctx.fillRect(d.dir > 0 ? x - 5 : x, y, 6, 1)
      ctx.fillStyle = "#ff4030"
      ctx.fillRect(d.dir > 0 ? x + 1 : x - 1, y, 1, 1)
      ctx.fillRect(d.dir > 0 ? x : x, y - 1, 1, 3)
    }
    for (const r of this.rockfalls) {
      const x = Math.round(r.x)
      const y = Math.round(r.y)
      if (r.t < ROCK_WARN) {
        // The shadow growing where it will land, ringed in red.
        const k = r.t / ROCK_WARN
        const rad = 2 + k * 7
        ctx.fillStyle = "rgba(0, 0, 0, 0.55)"
        for (let yy = -Math.ceil(rad * 0.6); yy <= Math.ceil(rad * 0.6); yy++) {
          const w = Math.round(Math.sqrt(Math.max(0, rad * rad - (yy / 0.6) * (yy / 0.6))))
          ctx.fillRect(x - w, y + yy, w * 2 + 1, 1)
        }
        const blink = Math.floor(r.t * (5 + k * 10)) % 2 === 0
        if (blink) {
          ctx.fillStyle = "#ff4030"
          for (let a = 0; a < 20; a++) {
            if (a % 2) continue
            const ang = (a / 20) * Math.PI * 2
            ctx.fillRect(Math.round(x + Math.cos(ang) * ROCK_HIT), Math.round(y + Math.sin(ang) * ROCK_HIT * 0.6), 1, 1)
          }
        }
        // The rock itself, just above, falling (small, growing).
        if (k > 0.55) {
          const s = Math.round(1 + (k - 0.55) * 8)
          const fy = Math.round(y - (1 - k) * 60)
          ctx.fillStyle = "#3c3248"
          ctx.fillRect(x - s, fy - s, s * 2, s * 2)
          ctx.fillStyle = "#6a5a80"
          ctx.fillRect(x - s, fy - s, s, 1)
        }
        continue
      }
      // Landed: a broken rock lying there, fading.
      const left = 1 - (r.t - ROCK_WARN) / ROCK_LIE
      if (left < 0.4 && Math.floor(r.t * 10) % 2 === 0) continue
      const rocks: [number, number, number][] = [
        [0, 0, 4],
        [-5, 2, 2],
        [5, 1, 2],
        [2, -3, 2],
      ]
      for (const [ox, oy, s] of rocks) {
        ctx.fillStyle = "#1a1520"
        ctx.fillRect(x + ox - s, y + oy - s + 1, s * 2, s * 2)
        ctx.fillStyle = "#3c3248"
        ctx.fillRect(x + ox - s, y + oy - s, s * 2, s * 2 - 1)
        ctx.fillStyle = "#6a5a80"
        ctx.fillRect(x + ox - s, y + oy - s, s * 2 - 1, 1)
      }
    }
  },
}

export type DepthsMethods = typeof depthsMethods
