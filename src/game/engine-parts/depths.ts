import type { Game } from "@/game/engine"
import { W, clamp } from "./shared"

/* World 4's sounds and dangers, down in the planet.
   Sound: a quiet bed for each place (the shared roar, low), and now and
   then a sound of the place: insects and birds in the jungle and ruins,
   water dripping in the tunnels and caves, the hive's slow wet heartbeat
   (louder while the Brood Queen is there).
   Dangers, each with a clear warning first:
     18, the tunnels: dart traps. A slot in a wall glows and ticks, then a
         dart shoots straight across the corridor.
     19, the caves: falling rock. A shadow grows on the floor where it will
         land, ringed in red, then it crashes down there. */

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

export const depthsMethods = {
  // How loud the quiet bed of sound is in world 4 (the shared roar).
  depthsHumLevel(this: Game): number {
    if (this.envId !== "grave") return 0
    if (this.mode !== "playing" && this.mode !== "ready" && this.mode !== "down" && this.mode !== "bonus") return 0
    return [0.06, 0.12, 0.07, 0.07, 0.1][clamp(this.stage - 16, 0, 4)] ?? 0
  },

  tickDepths(this: Game, dt: number): void {
    if (this.envId !== "grave") {
      this.darts = []
      this.rockfalls = []
      return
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
