import type { Game } from "@/game/engine"
import { FROST_EVENTS, GUST_EVERY, blizzardGust, gustDir } from "@/game/frostworld"
import { H, W, clamp } from "./shared"

/* World 5's life, weather, dangers and sounds (stages 21 to 25):
     21: shooting stars through the aurora, and its soft chimes.
     22: chunks of ice clinking together in the rings.
     23: the glacier splitting: cracks race across the ice with a groan and
         a crack, and icicles break off the ice cliffs and fall: a shadow
         grows where one will land, ringed in red, then it shatters there.
     24: the blizzard: the wind howls, and before each gust a whistle rises
         and arrows show which way it will blow; then it shoves the ship
         sideways for a moment.
     25: something huge passes under the frozen sea: a vast shadow gliding
         by beneath the ice, a long groan, the ice cracking over it.
   The dangers keep away while the boss fights and before the swarm is in. */

export type Icefall = { x: number; y: number; t: number }
export type IceCrack = { x: number; y: number; t: number; dir: number; seed: number }

const ICE_WARN = 1.25
const ICE_LIE = 1.1
const ICE_HIT = 7
// A gust's push at its strongest (pixels a second), and how long before it
// comes the warning starts.
const GUST_PUSH = 34
const GUST_WARN = 1.1
// How fast the glacier streams by (as in frostworld.ts), so its cracks stay
// on the ice.
const GLACIER_SPEED = 14
const SHADOW_TIME = 7

export const frostLifeMethods = {
  /* World 5's wind: a cold hush on the approach and in the rings, louder
     over the glacier, howling in the blizzard (loudest in its gusts), low
     over the frozen sea. */
  frostWindLevel(this: Game): number {
    if (this.envId !== "frost") return 0
    if (this.mode !== "playing" && this.mode !== "ready" && this.mode !== "down" && this.mode !== "bonus") return 0
    const n = clamp(this.stage - 21, 0, 4)
    if (n === 3) return 0.22 + blizzardGust(this.time) * 0.25
    return [0.05, 0.04, 0.1, 0.22, 0.07][n] ?? 0
  },

  tickFrostLife(this: Game, dt: number): void {
    this.tickThawShards(dt)
    this.tickLeviIce(dt)
    this.tickLeviSea(dt)
    if (this.envId !== "frost") {
      this.icefalls = []
      this.iceCracks = []
      this.leviShadowT = -1
      return
    }
    const live = this.mode === "playing"
    const n = this.stage
    // The sounds of the place.
    if (live || this.mode === "ready") {
      this.frostAmb -= dt
      if (this.frostAmb <= 0) {
        if (n === 21) {
          this.sfx.auroraChime()
          this.frostAmb = 2.8 + Math.random() * 2.5
        } else if (n === 22) {
          this.sfx.iceClink()
          this.frostAmb = 1.2 + Math.random() * 2.2
        } else this.frostAmb = 2
      }
    }
    if (this.reduced) {
      this.icefalls = []
      this.iceCracks = []
      return
    }
    // The places' events, in step with the pictures (FROST_EVENTS).
    if ((live || this.mode === "ready") && this.wave !== "boss") {
      const hit = (period: number, at = 0) => {
        const now = (((this.time - at) % period) + period) % period
        const was = (((this.time - dt - at) % period) + period) % period
        return now < was
      }
      if (n === 21 && hit(FROST_EVENTS.plume)) this.sfx.iceHiss()
      if (n === 22 && hit(FROST_EVENTS.smash, 1.4)) this.sfx.iceSmash()
      if (n === 23 && hit(FROST_EVENTS.flock, 1)) this.sfx.birdCry()
      if (n === 24 && hit(FROST_EVENTS.flash)) this.sfx.thunder(0.5)
      if (n === 24 && this.time > FROST_EVENTS.beastAt && hit(FROST_EVENTS.beast, FROST_EVENTS.beastAt + 2)) this.sfx.beastCall()
      if (n === 25 && hit(FROST_EVENTS.crack)) this.sfx.iceCreak()
    }
    // Shooting stars over the approach.
    if (n === 21) {
      if (this.starT >= 0) {
        this.starT += dt
        if (this.starT > 0.7) this.starT = -1
      } else {
        this.starNext -= dt
        if (this.starNext <= 0) {
          this.starNext = 3.5 + Math.random() * 4
          this.starT = 0
          this.starFrom = { x: 20 + Math.random() * 100, y: 18 + Math.random() * 40 }
        }
      }
    }
    // The glacier splitting.
    if (n === 23 && (live || this.mode === "ready")) {
      this.crackNext -= dt
      if (this.crackNext <= 0) {
        this.crackNext = 3 + Math.random() * 3
        const left = Math.random() < 0.5
        this.iceCracks.push({ x: left ? 2 : W - 3, y: 30 + Math.random() * 110, t: 0, dir: left ? 1 : -1, seed: Math.floor(Math.random() * 999) })
        this.sfx.iceCreak()
      }
    }
    for (const c of this.iceCracks) {
      c.t += dt
      c.y += GLACIER_SPEED * dt
    }
    this.iceCracks = this.iceCracks.filter((c) => c.t < 3 && c.y < H)
    // The Leviathan frozen in the ice (before the boss comes): now and then
    // it twitches, an eye flickers, a faint groan (levithaw.ts draws it).
    if (n === 25 && live && !this.enemies.some((e) => e.alive && e.kind === "mega")) {
      if (this.leviShadowT >= 0) {
        this.leviShadowT += dt
        if (this.leviShadowT > 0.6) this.leviShadowT = -1
      } else {
        this.shadowNext -= dt
        if (this.shadowNext <= 0) {
          this.shadowNext = 6 + Math.random() * 5
          this.leviShadowT = 0
          this.sfx.leviGroan()
          this.bump(0.12)
        }
      }
    } else if (n !== 25) {
      this.leviShadowT = -1
      this.shadowNext = 4
    }
    // The dangers.
    const foes = this.enemies.some((e) => e.alive)
    const quiet = live && foes && !this.isBossStage() && this.player.alive
    if (n === 23 && quiet) {
      this.iceNext -= dt
      if (this.iceNext <= 0) {
        this.iceNext = 3.8 + Math.random() * 2
        const x = clamp(this.player.x + (Math.random() - 0.5) * 34, 14, W - 14)
        const y = clamp(this.player.y - 8 - Math.random() * 40, 70, 170)
        this.icefalls.push({ x, y, t: 0 })
        this.sfx.iceSplit()
      }
    }
    for (const f of this.icefalls) {
      const before = f.t
      f.t += dt
      if (before < ICE_WARN && f.t >= ICE_WARN) {
        this.sfx.icefallCrash()
        this.bump(0.2)
        for (let i = 0; i < 10; i++) this.mote(f.x + (Math.random() - 0.5) * 14, f.y + (Math.random() - 0.5) * 6, i % 3 ? "#c8ecff" : "#ffffff", 0.45)
        if (this.player.alive && Math.hypot(f.x - this.player.x, f.y - this.player.y) < ICE_HIT) this.hazardHit()
      }
    }
    this.icefalls = this.icefalls.filter((f) => f.t < ICE_WARN + ICE_LIE)
    // The blizzard's gusts: a whistle and arrows, then the shove.
    if (n === 24 && quiet) {
      const cycle = Math.floor(this.time / GUST_EVERY)
      const into = this.time % GUST_EVERY
      if (into > GUST_EVERY - GUST_WARN && this.gustWarned !== cycle + 1) {
        this.gustWarned = cycle + 1
        this.sfx.gustWhistle()
      }
      const push = blizzardGust(this.time) * GUST_PUSH * gustDir(this.time)
      if (push !== 0) {
        this.player.x = clamp(this.player.x + push * dt, 7, W - 7)
        if (Math.random() < Math.abs(push) / GUST_PUSH) this.mote(this.player.x - Math.sign(push) * 6, this.player.y + (Math.random() - 0.5) * 6, "#eaf6ff", 0.25)
      }
    }
    if (!live) this.iceNext = Math.max(this.iceNext, 2.5)
  },

  // Under the enemies and the ship: the life and the dangers' warnings.
  drawColdLife(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.envId !== "frost" || this.reduced) return
    const n = this.stage
    if (n === 21 && this.starT >= 0) {
      // A shooting star: a bright head and a fading tail.
      const k = this.starT / 0.7
      const hx = this.starFrom.x + k * 60
      const hy = this.starFrom.y + k * 22
      for (let i = 0; i < 14; i++) {
        ctx.globalAlpha = (1 - i / 14) * (1 - k * 0.6)
        ctx.fillStyle = i < 2 ? "#ffffff" : "#bfe8ff"
        ctx.fillRect(Math.round(hx - i * 1.8), Math.round(hy - i * 0.66), 1, 1)
      }
      ctx.globalAlpha = 1
    }
    for (const c of this.iceCracks) {
      // The crack racing in from the edge, then fading.
      const grow = clamp(c.t / 0.5, 0, 1)
      const fade = c.t > 1.6 ? 1 - (c.t - 1.6) / 1.4 : 1
      const len = Math.round(grow * 46)
      let x = c.x
      let y = c.y
      ctx.globalAlpha = Math.max(0, fade)
      for (let i = 0; i < len; i++) {
        const r = Math.sin(c.seed + i * 1.7) + Math.sin(c.seed * 0.3 + i * 0.6)
        x += c.dir * (0.8 + Math.abs(r) * 0.3)
        y += r * 0.6
        ctx.fillStyle = i > len - 3 && grow < 1 ? "#ffffff" : "#0c2040"
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
        ctx.fillStyle = "#c8e8fa"
        ctx.fillRect(Math.round(x), Math.round(y) - 1, 1, 1)
        // Branches.
        if (i % 9 === 5) {
          for (let b = 1; b < 6; b++) {
            ctx.fillStyle = "#123060"
            ctx.fillRect(Math.round(x + c.dir * b * 0.6), Math.round(y + (i % 2 ? b : -b)), 1, 1)
          }
        }
      }
      ctx.globalAlpha = 1
    }
    if (n === 25 && this.leviShadowT >= 0 && !this.leviThaws()) {
      // A vast shape gliding under the ice: a long body in segments, a fin.
      const k = this.leviShadowT / SHADOW_TIME
      const head = this.leviShadowDir > 0 ? -60 + k * (W + 180) : W + 60 - k * (W + 180)
      const fade = Math.sin(k * Math.PI)
      for (let i = 0; i < 26; i++) {
        const x = head - this.leviShadowDir * i * 6
        const y = 100 + Math.sin(this.time * 1.4 - i * 0.35) * 14 + Math.sin(i * 0.2) * 10
        const r = (i < 3 ? 9 + i * 2 : 15 - i * 0.45) * 1
        if (r <= 1) continue
        ctx.globalAlpha = 0.4 * fade
        ctx.fillStyle = "#01040a"
        ctx.beginPath()
        ctx.ellipse(x, y, r, r * 0.7, 0, 0, Math.PI * 2)
        ctx.fill()
      }
      ctx.globalAlpha = 1
    }
    for (const f of this.icefalls) {
      const x = Math.round(f.x)
      const y = Math.round(f.y)
      if (f.t < ICE_WARN) {
        // The shadow growing, ringed in red, and the icicle dropping on it,
        // point first.
        const k = f.t / ICE_WARN
        const rad = 2 + k * 6
        ctx.fillStyle = "rgba(0, 10, 30, 0.5)"
        for (let yy = -Math.ceil(rad * 0.6); yy <= Math.ceil(rad * 0.6); yy++) {
          const w = Math.round(Math.sqrt(Math.max(0, rad * rad - (yy / 0.6) * (yy / 0.6))))
          ctx.fillRect(x - w, y + yy, w * 2 + 1, 1)
        }
        if (Math.floor(f.t * (5 + k * 10)) % 2 === 0) {
          ctx.fillStyle = "#ff4030"
          for (let a = 0; a < 20; a += 2) {
            const ang = (a / 20) * Math.PI * 2
            ctx.fillRect(Math.round(x + Math.cos(ang) * ICE_HIT), Math.round(y + Math.sin(ang) * ICE_HIT * 0.6), 1, 1)
          }
        }
        if (k > 0.5) {
          const s = Math.round(2 + (k - 0.5) * 10)
          const fy = Math.round(y - (1 - k) * 70)
          for (let i = 0; i < s * 2; i++) {
            const w = Math.max(0, Math.round((s * (i + 1)) / (s * 2)))
            ctx.fillStyle = i === s * 2 - 1 ? "#ffffff" : "#8ac8f0"
            ctx.fillRect(x - Math.floor(w / 2), fy - s * 2 + i, Math.max(1, w), 1)
            ctx.fillStyle = "#e4f6ff"
            ctx.fillRect(x - Math.floor(w / 2), fy - s * 2 + i, 1, 1)
          }
        }
        continue
      }
      // Shattered: shards scattered, fading.
      const left = 1 - (f.t - ICE_WARN) / ICE_LIE
      if (left < 0.4 && Math.floor(f.t * 10) % 2 === 0) continue
      for (let i = 0; i < 9; i++) {
        const a = i * 0.7 + f.x
        const d = 2 + (i % 3) * 3
        ctx.fillStyle = i % 3 === 0 ? "#ffffff" : "#8ac8f0"
        ctx.fillRect(Math.round(x + Math.cos(a) * d), Math.round(y + Math.sin(a) * d * 0.6), i % 2 ? 2 : 1, 1)
      }
    }
    // A gust coming: arrows streaming across the ship's row the way it will
    // blow.
    if (n === 24 && this.mode === "playing" && !this.isBossStage()) {
      const into = this.time % GUST_EVERY
      if (into > GUST_EVERY - GUST_WARN) {
        const dir = gustDir(this.time + GUST_WARN)
        const blink = Math.floor(this.time * 8) % 2 === 0
        ctx.fillStyle = blink ? "#ffffff" : "#8ac8f0"
        for (const y of [Math.round(this.player.y - 22), Math.round(this.player.y + 2)]) {
          for (let i = 0; i < 3; i++) {
            const ax = Math.round((dir > 0 ? 12 : W - 13) + dir * (i * 9 + ((this.time * 36) % 9)))
            for (let k = 0; k < 4; k++) {
              ctx.fillRect(ax - dir * k - (dir > 0 ? 1 : 0), y - k, 2, 1)
              ctx.fillRect(ax - dir * k - (dir > 0 ? 1 : 0), y + k, 2, 1)
            }
          }
        }
      }
    }
  },
}

export type FrostLifeMethods = typeof frostLifeMethods
