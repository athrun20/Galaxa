import type { Game } from "@/game/engine"
import type { Bullet, Enemy } from "./shared"
import { H, W, clamp, lerp } from "./shared"

// The Brood Queen (stage 20): her phase 2 and 3 attacks, the eggs and acid
// pools they leave behind, and her battle damage.
// These are methods of Game; engine.ts attaches them to Game.prototype.

export const BROOD_LIFE = 48
// Her arrival, in seconds: a cocoon lowers on silk threads, throbs as cracks
// spread over it, then bursts and she unfolds her wings.
const ARRIVE = 3.0
const DESCEND = 1.1
const BURST = 2.0
const UNFOLD = 0.8
const THROBS = [1.15, 1.5, 1.8]
const COCOON_Y = 60
// Her death, in seconds: she convulses, her wings tear off and flutter away,
// and she falls off the bottom of the screen and bursts.
export const BROOD_FALL = 3.2
const TEAR = 0.9
const FALL_PULL = 120
// Her siphon (phase 2+): when the link to the power core takes hold and
// lets go, how fast it heals her (a share of her life a second), how much
// she may heal at most in one go, and how much harm breaks the link.
const SIPHON_ON = 0.22
const SIPHON_OFF = 0.9
const SIPHON_HEAL = 0.035
const SIPHON_MOST = 0.08
const SIPHON_BREAK = 0.05
// Where the power core is (see underworld.ts).
const CORE_X = W / 2
const CORE_Y = 34
// Where she hangs while she drinks, low enough that the link shows.
const SIPHON_Y = 90

// Seconds from an egg being laid to it hatching into a drone.
const EGG_HATCH = 3.0
// Slime from a hatched egg: how long it lasts, and how many globs fly.
const SLIME_LIFE = 2.6
const SLIME_GLOBS = 6
// Acid pools on the floor: how long they last, how long before they burn
// (so you can see them form), and their half-width.
const POOL_LIFE = 2.6
const POOL_ARM = 0.3
const POOL_HALF = 8
// Her dive (phase 3): when it locks on, drops, hits bottom and climbs back.
const DIVE_LOCK = 0.26
const DIVE_DROP = 0.44
const DIVE_LOW = 0.56
const DIVE_BACK = 0.78
const DIVE_PERCH = 40
const DIVE_DEPTH = 108
// Glowing cracks across her shell, in sprite coordinates; more show as she weakens.
const CRACKS: [number, number][][] = [
  [[30, 20], [33, 24], [31, 28]],
  [[42, 22], [40, 26], [43, 30]],
  [[34, 42], [37, 46], [35, 50]],
  [[38, 54], [35, 58], [38, 62]],
  [[27, 34], [24, 38], [25, 41]],
  [[45, 36], [48, 40], [47, 43]],
]

export const broodMethods = {
  isBrood(this: Game, e: Enemy): boolean {
    return e.kind === "mega" && e.pattern === 3
  },

  broodWear(this: Game, e: Enemy): number {
    return e.hpMax > 0 ? clamp(1 - e.hp / e.hpMax, 0, 1) : 0
  },

  // Fires an enemy shot and returns it, so it can be tagged.
  armTagged(this: Game, x: number, y: number, vx: number, vy: number, style: Bullet["style"], hunt = 0): Bullet | null {
    this.armFoe(x, y, vx, vy, 1, style, hunt)
    return this.bullets.find((q) => q.alive && !q.friendly && q.style === style && q.x === x && q.y === y && q.vx === vx && q.wide === 0) ?? null
  },

  /* Egg laying (phase 2+): she perches, her abdomen pulses, then she lays
     three eggs (four in phase 3) that drift down and stop. Each hatches
     into a drone unless it is shot first. */
  runBroodLay(this: Game, e: Enemy, k: number): void {
    this.flyBrood(e, Math.min(k, 0.3), 0.3)
    this.bossPose = "attack"
    if (k < 0.4) {
      this.bossWind = Math.max(this.bossWind, 0.45)
      return
    }
    const tier = this.bossPhase(e)
    const marks = tier >= 3 ? [0.42, 0.5, 0.58, 0.66] : [0.44, 0.54, 0.64]
    marks.forEach((at, i) => {
      if (this.cannonWave > i || k < at || this.mode !== "playing") return
      this.cannonWave = i + 1
      const tipY = e.y + 58
      const spread = (i - (marks.length - 1) / 2) * 16
      const egg = this.armTagged(e.x + spread * 0.2, tipY, spread * 0.9 + (Math.random() - 0.5) * 6, 34, "egg")
      if (egg) {
        egg.arc = this.time + EGG_HATCH
        egg.wide = clamp(tipY + 14 + Math.random() * 20, 84, 112)
      }
      this.burst(e.x, tipY, "#e8f0c0", 4)
      this.sfx.bqLay()
    })
  },

  // Each frame for an egg: it drifts down to a stop, wobbles faster as it
  // nears hatching, then bursts into a drone.
  tickEgg(this: Game, b: Bullet, dt: number): void {
    if (b.y >= b.wide) {
      b.vx = 0
      b.vy = 0
    } else {
      b.vx *= Math.max(0, 1 - dt * 2.5)
    }
    if (this.time < b.arc || this.mode !== "playing") return
    b.alive = false
    this.burst(b.x, b.y, "#c6ff48", 6)
    this.burst(b.x, b.y, "#7ee8d8", 4)
    this.armFoe(b.x, b.y, (Math.random() - 0.5) * 20, 10, 1, "drone", 0.75)
    this.sfx.bqHatch(true)
    // Slime bursting out of it (drawn by drawSlime; harmless).
    this.bqSlime.push({ x: b.x, y: b.y, t: this.time, seed: Math.random() * 99 })
    if (this.bqSlime.length > 8) this.bqSlime.shift()
  },

  /* Slime from a hatched egg: globs of it flung out, arcing and splatting
     down; the two halves of the shell falling apart, strings of goo
     stretching between them and snapping; and a wet puddle left behind,
     dripping, that soaks away. All harmless. */
  drawSlime(this: Game, ctx: CanvasRenderingContext2D): void {
    this.bqSlime = this.bqSlime.filter((s) => this.time - s.t < SLIME_LIFE)
    for (const s of this.bqSlime) {
      const t = this.time - s.t
      const fade = t > SLIME_LIFE - 0.8 ? (SLIME_LIFE - t) / 0.8 : 1
      const x = Math.round(s.x)
      const y = Math.round(s.y)
      ctx.globalAlpha = fade
      // The splat: a ragged blob of slime with streaks thrown out round it,
      // spreading fast, then slowly soaking away.
      const spread = Math.min(1, t / 0.22)
      const soak = 1 - Math.max(0, t - 1.2) * 0.25
      const R = (3 + spread * 4) * soak
      for (let yy = -9; yy <= 9; yy++) {
        for (let xx = -11; xx <= 11; xx++) {
          const ang = Math.atan2(yy, xx)
          const edge = R * (0.75 + 0.35 * Math.sin(ang * 3 + s.seed) + 0.2 * Math.sin(ang * 7 + s.seed * 2))
          const d = Math.hypot(xx, yy * 1.3)
          if (d > edge) continue
          ctx.fillStyle = d > edge - 1 ? "#2e6a10" : xx + yy < -edge * 0.5 ? "#9ee040" : "#5aaa20"
          ctx.fillRect(x + xx, y + 2 + yy, 1, 1)
        }
      }
      // Streaks of it flung out in a ring, each ending in a drop.
      for (let k = 0; k < 7; k++) {
        const ang = (k / 7) * Math.PI * 2 + s.seed
        const len = (R + 2 + ((k * 5 + Math.floor(s.seed)) % 4)) * spread
        for (let i = Math.floor(R * 0.7); i < len; i++) {
          ctx.fillStyle = "#3a8018"
          ctx.fillRect(Math.round(x + Math.cos(ang) * i), Math.round(y + 2 + Math.sin(ang) * i * 0.77), 1, 1)
        }
        ctx.fillStyle = "#9ee040"
        ctx.fillRect(Math.round(x + Math.cos(ang) * len), Math.round(y + 2 + Math.sin(ang) * len * 0.77), 1, 1)
      }
      // A glossy shine on it.
      if (R > 4) {
        ctx.fillStyle = "#e0ffa0"
        ctx.fillRect(x - 2, y, 2, 1)
        ctx.fillRect(x + 2, y + 3, 1, 1)
      }
      // The shell's halves falling apart, goo stretching between them.
      if (t < 0.9) {
        const open = Math.min(1, t / 0.5)
        const lx = Math.round(x - 2 - open * 5)
        const rxx = Math.round(x + 1 + open * 5)
        const sy = Math.round(y - 1 + t * t * 20)
        ctx.fillStyle = "#b4c884"
        ctx.fillRect(lx, sy, 3, 4)
        ctx.fillRect(rxx, sy, 3, 4)
        ctx.fillStyle = "#e0ecb0"
        ctx.fillRect(lx, sy, 3, 1)
        ctx.fillRect(rxx, sy, 3, 1)
        ctx.fillStyle = "#0e2808"
        ctx.fillRect(lx + 2, sy + 1, 1, 3)
        ctx.fillRect(rxx, sy + 1, 1, 3)
        if (t < 0.45) {
          // Strings of goo, sagging, about to snap.
          const sag = Math.round(open * 3)
          ctx.fillStyle = "#9ee040"
          for (let i = lx + 3; i < rxx; i++) {
            const f = (i - lx - 3) / Math.max(1, rxx - lx - 3)
            ctx.fillRect(i, sy + 2 + Math.round(Math.sin(f * Math.PI) * sag), 1, 1)
          }
        }
      }
      // Globs flung out, arcing down and splatting.
      for (let i = 0; i < SLIME_GLOBS; i++) {
        const a = -Math.PI / 2 + (i - (SLIME_GLOBS - 1) / 2) * 0.55 + Math.sin(s.seed + i) * 0.2
        const sp = 34 + ((i * 13 + Math.floor(s.seed)) % 5) * 6
        const land = 6 + (i % 3) * 5
        let gx = x + Math.cos(a) * sp * t
        let gy = y + Math.sin(a) * sp * t + 90 * t * t
        let landed = false
        // Where it comes down past its landing height, it lies there.
        if (gy > y + land && t > 0.1) {
          const tl = (-Math.sin(a) * sp + Math.sqrt(Math.max(0, (Math.sin(a) * sp) ** 2 + 4 * 45 * land))) / 90
          gx = x + Math.cos(a) * sp * tl
          gy = y + land
          landed = true
        }
        if (landed) {
          ctx.fillStyle = "#3a8018"
          ctx.fillRect(Math.round(gx) - 1, Math.round(gy), 3, 1)
          ctx.fillStyle = "#9ee040"
          ctx.fillRect(Math.round(gx), Math.round(gy), 1, 1)
        } else {
          ctx.fillStyle = "#5aaa20"
          ctx.fillRect(Math.round(gx) - 1, Math.round(gy) - 1, 2, 2)
          ctx.fillStyle = "#c6ff48"
          ctx.fillRect(Math.round(gx) - 1, Math.round(gy) - 1, 1, 1)
          // A little trail.
          ctx.fillStyle = "rgba(90, 170, 32, 0.6)"
          ctx.fillRect(Math.round(gx - Math.cos(a) * 2), Math.round(gy - Math.sin(a) * 2 + 2), 1, 1)
        }
      }
      ctx.globalAlpha = 1
    }
  },

  // A player shot hitting an egg pops it. Returns true if the shot is used up.
  shootEgg(this: Game, shot: Bullet): boolean {
    for (const egg of this.bullets) {
      if (!egg.alive || egg.friendly || egg.style !== "egg") continue
      if (Math.abs(shot.x - egg.x) > 4 || Math.abs(shot.y - egg.y) > 6) continue
      egg.alive = false
      this.burst(egg.x, egg.y, "#e8f0c0", 6)
      this.burst(egg.x, egg.y, "#5aaa20", 5)
      this.addScore(50)
      this.popup(egg.x, egg.y - 8, "50", "#c6ff48")
      this.sfx.explode(false)
      if (shot.pierce) return false
      shot.alive = false
      return true
    }
    return false
  },

  // An acid glob from phase 2 on splashes into a burning pool where it lands.
  splashAcid(this: Game, b: Bullet): void {
    if (b.style !== "acid" || b.wide !== 1 || b.y < this.player.y) return
    b.alive = false
    this.bqPools.push({ x: clamp(b.x, 8, W - 8), t: this.time })
    this.burst(b.x, this.player.y, "#c6ff48", 6)
    this.sfx.bqSizzle()
  },

  /* Her dive (phase 3): she flies over the player, a warning column glows,
     then she drops with her stinger down to the floor and climbs back up,
     her core left open for a moment. */
  runBroodDive(this: Game, e: Enemy, k: number): void {
    this.bossPose = "attack"
    if (k < DIVE_LOCK) {
      const d = k / DIVE_LOCK
      const s = d * d * (3 - 2 * d)
      this.bqDiveX = clamp(this.player.x, 30, W - 30)
      e.x = lerp(this.bossFromX, this.bqDiveX, s)
      e.y = lerp(clamp(this.bossFromY, 32, 100), DIVE_PERCH, s)
      this.bossWind = Math.max(this.bossWind, 0.4)
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.sfx.bqScreech()
      this.bump(0.25)
    }
    e.x = this.bqDiveX + Math.round(Math.sin(this.time * 40) * (k < DIVE_DROP ? 1 : 0))
    if (k < DIVE_DROP) {
      e.y = DIVE_PERCH - Math.sin(((k - DIVE_LOCK) / (DIVE_DROP - DIVE_LOCK)) * Math.PI) * 4
      return
    }
    if (k < DIVE_LOW) {
      const d = (k - DIVE_DROP) / (DIVE_LOW - DIVE_DROP)
      if (this.cannonWave < 1) {
        this.cannonWave = 1
        this.sfx.bqDive((DIVE_LOW - DIVE_DROP) * this.bossActDur * 0.6)
      }
      e.y = lerp(DIVE_PERCH, DIVE_DEPTH, Math.min(1, d * d * 1.6))
      if (!e.shotB && d > 0.6) {
        e.shotB = true
        this.bump(0.6)
        this.burst(e.x, H - 20, "#ff70e0", 8)
        this.burst(e.x, H - 20, "#c6ff48", 6)
      }
      if (!this.glazeHit && d > 0.55 && Math.abs(this.player.x - e.x) < 12) {
        this.glazeHit = true
        this.nickFrost()
      }
      return
    }
    const d = clamp((k - DIVE_LOW) / (DIVE_BACK - DIVE_LOW), 0, 1)
    e.y = lerp(DIVE_DEPTH, 60, d * (2 - d))
    e.open = k > 0.66
  },

  /* The siphon (phase 2+): she flies up beneath the power core and reaches
     a link of its light down into herself, healing while it holds. Enough
     damage while it holds breaks it: it snaps, she reels, and the core
     flares free. */
  runBroodSiphon(this: Game, e: Enemy, k: number): void {
    this.bossPose = "attack"
    if (k < SIPHON_ON) {
      const d = k / SIPHON_ON
      const s = d * d * (3 - 2 * d)
      e.x = lerp(this.bossFromX, CORE_X, s)
      e.y = lerp(clamp(this.bossFromY, 32, 100), SIPHON_Y, s)
      this.bossWind = Math.max(this.bossWind, 0.5)
      this.bqSiphon = 0
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.bqSiphonHp = e.hp
      this.bqSiphonTop = e.hp
      this.bqSiphon = 1
      this.sfx.bqScreech()
    }
    e.x = CORE_X + Math.sin(this.time * 3) * 2
    e.y = SIPHON_Y + Math.sin(this.time * 5) * 1.5
    // Open to harm while she drinks (hits count double).
    e.open = this.bqSiphon === 1 && k < SIPHON_OFF
    if (this.bqSiphon === 1 && k < SIPHON_OFF) {
      // Broken by enough harm while it holds.
      if (this.bqSiphonTop - e.hp >= e.hpMax * SIPHON_BREAK) {
        this.bqSiphon = 0
        this.bqSiphonBroke = this.time
        e.open = false
        this.sfx.ccGlitch(0.4)
        this.bump(0.45)
        this.burst(e.x, e.y - 16, "#9affe0", 10)
        this.burst(CORE_X, CORE_Y, "#e8fff8", 8)
        return
      }
      // Healing, at most so much in one go (and never past her phase).
      const cap = Math.min(e.hpMax, this.bqSiphonHp + e.hpMax * SIPHON_MOST)
      const tier = this.bossPhase(e)
      const before = e.hp
      e.hp = Math.min(cap, e.hp + (e.hpMax * SIPHON_HEAL) / 60)
      if (this.bossPhase(e) < tier) e.hp = before
      this.bqSiphonTop = Math.max(this.bqSiphonTop, e.hp)
      if (!this.reduced && Math.random() < 0.6) this.mote(e.x + (Math.random() - 0.5) * 24, e.y - 10 + (Math.random() - 0.5) * 20, Math.random() < 0.5 ? "#9affe0" : "#3ac8a0")
      return
    }
    // Let go (or broken): she drops back, shaking off the light.
    this.bqSiphon = 0
    if (this.time - this.bqSiphonBroke < 1) e.x += Math.sin(this.time * 40) * 1.5
  },

  // Every frame of her fight: acid pools burning out or burning the player,
  // and ichor dripping from her wounds.
  tickBrood(this: Game, e: Enemy, dt: number): void {
    this.bqPools = this.bqPools.filter((p) => this.time - p.t < POOL_LIFE)
    if (this.player.alive && this.mode === "playing") {
      for (const p of this.bqPools) {
        const age = this.time - p.t
        if (age < POOL_ARM) continue
        if (Math.abs(this.player.x - p.x) < POOL_HALF + 2) {
          this.nickFrost()
          break
        }
      }
    }
    const wear = this.broodWear(e)
    if (wear > 0.3 && !this.reduced && Math.random() < dt * 6 * wear) {
      const crack = CRACKS[Math.floor(Math.random() * Math.min(CRACKS.length, 1 + Math.floor(wear * 6)))]!
      const top = Math.max(22, Math.round(e.y - 18))
      const p = crack[crack.length - 1]!
      this.mote(Math.round(e.x - 36) + p[0], top + p[1], Math.random() < 0.6 ? "#c6ff48" : "#5aaa20")
    }
  },

  drawEgg(this: Game, ctx: CanvasRenderingContext2D, b: Bullet): void {
    const x = Math.round(b.x)
    const y = Math.round(b.y)
    const left = b.arc - this.time
    // It wobbles faster and its larva glows brighter as it nears hatching.
    const shake = left < 1 ? Math.round(Math.sin(this.time * (left < 0.4 ? 60 : 30))) : 0
    const ripe = clamp(1 - left / EGG_HATCH, 0, 1)
    const ox = x + shake
    // A slimy oval sac: outline, membrane, shading and a glossy highlight.
    const rows = [2, 4, 6, 6, 6, 6, 4, 2]
    rows.forEach((w, r) => {
      const py = y - 4 + r
      ctx.fillStyle = "#0e2808"
      ctx.fillRect(ox - w / 2 - 1, py, w + 2, 1)
    })
    ctx.fillRect(ox - 1, y - 5, 2, 1)
    ctx.fillRect(ox - 1, y + 4, 2, 1)
    rows.forEach((w, r) => {
      const py = y - 4 + r
      ctx.fillStyle = r < 2 ? "#e0ecb0" : r > 5 ? "#7a9a48" : "#b4c884"
      ctx.fillRect(ox - w / 2, py, w, 1)
      ctx.fillStyle = "#7a9a48"
      if (w > 2) ctx.fillRect(ox + w / 2 - 1, py, 1, 1)
    })
    // The larva inside, a curled shape that grows and starts to glow.
    const glow = ripe > 0.6 && Math.floor(this.time * (left < 0.6 ? 16 : 8)) % 2 === 0
    ctx.fillStyle = glow ? "#7ee8d8" : "#3a7818"
    ctx.fillRect(ox - 1, y - 1, 2, 2)
    if (ripe > 0.35) ctx.fillRect(ox + 1, y, 1, 2)
    if (ripe > 0.7) ctx.fillRect(ox - 2, y + 1, 1, 1)
    ctx.fillStyle = "#f6fff0"
    ctx.fillRect(ox - 2, y - 3, 1, 2)
    // Splits in its shell just before it hatches, slime oozing out of them
    // and running down.
    if (left < 0.6) {
      ctx.fillStyle = "#0e2808"
      ctx.fillRect(ox, y - 4, 1, 2)
      ctx.fillRect(ox + 1, y - 2, 1, 1)
      ctx.fillRect(ox - 2, y + 2, 1, 1)
      const ooze = Math.min(5, Math.round((0.6 - left) * 10))
      ctx.fillStyle = "#5aaa20"
      ctx.fillRect(ox + 1, y - 1, 1, ooze)
      ctx.fillRect(ox - 2, y + 3, 1, Math.max(1, ooze - 2))
      ctx.fillStyle = "#c6ff48"
      ctx.fillRect(ox + 1, y - 1 + ooze, 1, 1)
      if (ooze > 2) ctx.fillRect(ox - 2, y + 1 + ooze, 1, 1)
    }
  },

  // Her warnings and the pools: drawn over the playfield.
  drawBroodAttacks(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.wave !== "boss" || this.bossFall > 0) return
    const e = this.enemies.find((q) => this.isBrood(q) && q.alive)
    if (!e) return
    const t = this.time
    // The siphon: a crackling link of the core's light reaching down into
    // her, motes of it running along it.
    if (this.bqSiphon === 1) {
      const x0 = CORE_X
      const y0 = CORE_Y + 9
      const x1 = e.x
      const y1 = e.y - 16
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0)))
      for (let i = 0; i <= n; i++) {
        const f = i / n
        const wob = Math.sin(f * 9 + t * 30) * 1.5 * Math.sin(f * Math.PI)
        const x = Math.round(x0 + (x1 - x0) * f + wob)
        const y = Math.round(y0 + (y1 - y0) * f)
        ctx.fillStyle = "rgba(90, 255, 200, 0.22)"
        ctx.fillRect(x - 3, y, 7, 1)
        ctx.fillStyle = "#3ac8a0"
        ctx.fillRect(x - 1, y, 3, 1)
        ctx.fillStyle = (i + Math.floor(t * 40)) % 6 < 2 ? "#ffffff" : "#9affe0"
        ctx.fillRect(x, y, 1, 1)
      }
      // Where it pours into her: a bright, flickering knot of light.
      const r = 2 + (Math.floor(t * 20) % 2)
      ctx.fillStyle = "rgba(154, 255, 224, 0.4)"
      ctx.fillRect(Math.round(x1) - r - 1, Math.round(y1) - r - 1, r * 2 + 3, r * 2 + 3)
      ctx.fillStyle = "#e8fff8"
      ctx.fillRect(Math.round(x1) - 1, Math.round(y1) - 1, 3, 3)
    } else if (t - this.bqSiphonBroke < 0.3) {
      // Just snapped: broken ends flicking away.
      ctx.fillStyle = "#e8fff8"
      const spread = (t - this.bqSiphonBroke) * 60
      for (let i = 0; i < 10; i++) {
        const f = i / 9
        ctx.fillRect(Math.round(CORE_X + (Math.random() - 0.5) * (4 + spread)), Math.round(CORE_Y + 10 + f * (e.y - 26 - CORE_Y)), 1, 2)
      }
    }
    const floor = Math.round(this.player.y) + 2
    // Acid pools: a bubbling green puddle on the floor, faint while it
    // forms, with fumes curling up off it once it burns.
    for (const p of this.bqPools) {
      const age = t - p.t
      const fade = clamp((POOL_LIFE - age) / 0.4, 0, 1)
      const armed = age >= POOL_ARM
      const x = Math.round(p.x)
      const grow = clamp(age / POOL_ARM, 0.4, 1)
      const half = Math.round(POOL_HALF * grow)
      ctx.globalAlpha = (armed ? 1 : 0.55) * fade
      // Rows from the top: narrower at the top so it reads as a puddle.
      const rows: [number, string][] = [
        [half - 4, "#0e2808"],
        [half - 2, "#6ec828"],
        [half - 1, "#c6ff48"],
        [half, "#6ec828"],
        [half, "#3a7818"],
        [half - 1, "#2a5a10"],
        [half - 3, "#0e2808"],
      ]
      rows.forEach(([w, color], r) => {
        if (w <= 0) return
        ctx.fillStyle = color
        ctx.fillRect(x - w, floor - 2 + r, w * 2 + 1, 1)
      })
      ctx.fillStyle = "#0e2808"
      ctx.fillRect(x - half - 1, floor, 1, 3)
      ctx.fillRect(x + half + 1, floor, 1, 3)
      ctx.fillStyle = "#f0ffc0"
      ctx.fillRect(x - half + 3, floor - 1, Math.max(1, Math.floor(half / 2)), 1)
      if (armed) {
        // Bubbles popping on its surface.
        for (let i = 0; i < 3; i++) {
          const phase = (t * 2.2 + i * 0.37 + p.x * 0.01) % 1
          const bx = x - half + 2 + ((i * 7 + Math.floor(p.x)) % Math.max(1, half * 2 - 3))
          ctx.fillStyle = phase < 0.7 ? "#c6ff48" : "#f0ffc0"
          ctx.fillRect(bx, floor - 1 - Math.floor(phase * 2), phase < 0.7 ? 1 : 2, 1)
        }
        // Wisps of fume drifting up and wavering.
        for (let i = 0; i < 4; i++) {
          const phase = (t * 0.9 + i * 0.25) % 1
          const wx = x - half + 2 + i * Math.max(1, Math.floor((half * 2 - 3) / 3)) + Math.round(Math.sin(t * 5 + i * 2) * 1.5)
          const wy = floor - 3 - Math.floor(phase * 12)
          ctx.globalAlpha = (1 - phase) * 0.7 * fade
          ctx.fillStyle = i % 2 ? "#c6ff48" : "#6ec828"
          ctx.fillRect(wx, wy, 1, 2)
        }
      }
      ctx.globalAlpha = 1
    }
    // Her dive: a warning column under her, pulsing faster as she drops.
    if (this.bossAct === "dive") {
      const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 1
      if (k >= 0.1 && k < DIVE_LOW) {
        const near = clamp((k - 0.1) / (DIVE_DROP - 0.1), 0, 1)
        const pulse = 0.5 + 0.5 * Math.sin(t * (10 + near * 24))
        const x = Math.round(k < DIVE_LOCK ? clamp(this.player.x, 30, W - 30) : this.bqDiveX)
        const g = ctx.createLinearGradient(0, 70, 0, floor)
        g.addColorStop(0, "rgba(255, 112, 224, 0)")
        g.addColorStop(1, `rgba(255, 112, 224, ${0.2 + 0.4 * pulse * near})`)
        ctx.fillStyle = g
        ctx.fillRect(x - 12, 70, 25, floor - 70)
        ctx.fillStyle = `rgba(255, 210, 244, ${0.5 + 0.5 * pulse})`
        ctx.fillRect(x - 12, floor, 25, 1)
      }
    }
  },

  /* Her arrival, step by step: a cocoon lowers on silk threads, throbs like
     a heart as glowing cracks spread over it, bursts, and she unfolds. */
  tickBroodArrive(this: Game, e: Enemy, dt: number): void {
    const t = e.t
    const crossed = (at: number) => t - dt < at && t >= at
    e.x = W / 2
    e.y = 40
    e.open = false
    this.bossPose = "idle"
    THROBS.forEach((at, i) => {
      if (!crossed(at)) return
      this.sfx.bqThrob(0.7 + i * 0.3)
      this.bump(0.1 + i * 0.08)
    })
    if (crossed(BURST)) {
      this.sfx.bqHatch(true)
      this.sfx.bqScreech()
      this.bump(0.8)
      this.bossFlash = 0.12
      this.burst(e.x, COCOON_Y, "#56682c", 14)
      this.burst(e.x, COCOON_Y, "#c6ff48", 12)
      this.burst(e.x - 8, COCOON_Y + 6, "#e8f0c0", 8)
      this.burst(e.x + 8, COCOON_Y - 6, "#3a4a20", 10)
    }
    if (crossed(BURST + 0.1)) this.sfx.bqBuzz(ARRIVE - BURST)
    this.bqUnfold = t < BURST ? 0 : clamp((t - BURST) / UNFOLD, 0, 1)
    if (t > BURST && t < ARRIVE && !this.reduced && Math.random() < dt * 14) {
      // Slime dripping off her as she shakes it off.
      this.mote(e.x - 20 + Math.random() * 40, e.y + 10 + Math.random() * 30, Math.random() < 0.5 ? "#c6ff48" : "#6ec828")
    }
    if (t < ARRIVE) return
    this.broodBirth = false
    this.bqUnfold = 1
    e.t = 1
    if (!this.bossEntered) {
      this.bossEntered = true
      this.bossState = "BOSS_ACTIVE"
    }
  },

  drawBroodArrive(this: Game, ctx: CanvasRenderingContext2D, e: Enemy): void {
    const t = e.t
    const cx = Math.round(e.x)
    if (t >= BURST) {
      // Snapped threads springing back up.
      const snap = t - BURST
      if (snap < 0.4) {
        ctx.globalAlpha = 1 - snap / 0.4
        ctx.fillStyle = "#c8d0b8"
        for (const ox of [-6, 0, 6]) ctx.fillRect(cx + ox, 16, 1, Math.max(0, Math.round(20 - snap * 60)))
        ctx.globalAlpha = 1
      }
      this.drawBroodQueen(ctx, e.x, e.y, false, this.bossFlash > 0, snap < 0.5, 0)
      return
    }
    const d = clamp(t / DESCEND, 0, 1)
    const cy = Math.round(lerp(-34, COCOON_Y, 1 - (1 - d) * (1 - d)))
    // How hard it is throbbing: a beat at each heartbeat, getting stronger.
    let beat = 0
    THROBS.forEach((at, i) => {
      const since = t - at
      if (since >= 0 && since < 0.3) beat = Math.max(beat, (1 - since / 0.3) * (0.6 + i * 0.2))
    })
    const strain = clamp((t - DESCEND) / (BURST - DESCEND), 0, 1)
    const jx = strain > 0.3 ? Math.round(Math.sin(t * 50) * strain * 1.5) : 0
    const rx = 17 + Math.round(beat * 2)
    const ry = 25 + Math.round(beat * 1)
    // Silk threads holding it.
    ctx.fillStyle = "rgba(200, 208, 184, 0.6)"
    for (const ox of [-6, 0, 6]) {
      const top = cy - ry + 2
      if (top > 16) ctx.fillRect(cx + ox + Math.round(ox * 0.3) + jx, 16, 1, top - 16)
    }
    // The husk, lit from the top left, veined, with a glow inside.
    for (let dy = -ry; dy <= ry; dy++) {
      for (let dx = -rx; dx <= rx; dx++) {
        const nx = dx / rx
        const ny = dy / ry
        const r = nx * nx + ny * ny
        if (r > 1) continue
        const py = cy + dy
        if (py < 16) continue
        const lit = -(nx * 0.6 + ny * 0.8)
        let c = r > 0.86 ? "#141a0c" : lit > 0.45 ? "#7a8a40" : lit > 0 ? "#56682c" : lit > -0.45 ? "#3a4a20" : "#2a3418"
        const vein = Math.abs(Math.sin(dx * 0.7 + Math.sin(dy * 0.35) * 2.2))
        if (r <= 0.86 && vein < 0.12) c = "#1a2010"
        // The queen curled up inside shows through as a glow.
        const inner = (dx / 8) * (dx / 8) + ((dy + 4) / 14) * ((dy + 4) / 14)
        if (inner < 1 && r <= 0.86 && vein >= 0.12) {
          const glow = 0.25 + beat * 0.6 + strain * 0.25
          if (inner < glow * 0.45 && beat > 0.2) c = "#7ee8d8"
          else if (inner < glow * 0.7) c = lit > 0 ? "#3e8a70" : "#2a6a58"
          else if (inner < glow) c = lit > 0 ? "#4a6a34" : "#2f4a2a"
        }
        ctx.fillStyle = c
        ctx.fillRect(cx + dx + jx, py, 1, 1)
      }
    }
    // Glowing cracks spreading over it as it strains to burst.
    const cracks = Math.floor(strain * 5)
    const lines: [number, number, number, number][] = [
      [-5, -19, 3, -6],
      [7, -13, 1, 3],
      [-11, 0, -3, 11],
      [9, 5, 3, 17],
      [-4, 13, 4, 21],
    ]
    for (let i = 0; i < cracks; i++) {
      const [x0, y0, x1, y1] = lines[i]!
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))
      for (let s = 0; s <= steps; s++) {
        const px = cx + jx + Math.round(lerp(x0, x1, s / steps) + Math.sin(s * 1.7 + i) * 1)
        const py = cy + Math.round(lerp(y0, y1, s / steps))
        ctx.fillStyle = beat > 0.3 ? "#f0ffc0" : "#c6ff48"
        ctx.fillRect(px, py, 1, 1)
      }
    }
  },

  /* Her death, step by step: she convulses with bursts of ichor, her wings
     tear off and flutter away, and she falls off the bottom of the screen
     and bursts there. */
  tickBroodFall(this: Game): void {
    const fall = BROOD_FALL - this.bossFall
    const dt = Math.max(0, Math.min(0.05, fall - this.bqLastFall))
    this.bqLastFall = fall
    const cue = (step: number, at: number) => fall >= at && this.ruinStep < step
    if (cue(1, 0.02)) {
      this.ruinStep = 1
      this.sfx.bqScreech()
      this.bump(0.5)
    }
    ;[0.2, 0.45, 0.7].forEach((at, i) => {
      if (!cue(2 + i, at)) return
      this.ruinStep = 2 + i
      const crack = CRACKS[i * 2]!
      const p = crack[1]!
      const top = Math.max(22, Math.round(this.bossY - 18))
      this.burst(Math.round(this.bossX - 36) + p[0], top + p[1], "#c6ff48", 8)
      this.burst(Math.round(this.bossX - 36) + p[0], top + p[1], "#3a7818", 5)
      this.sfx.explode(false)
      this.bump(0.3)
    })
    if (fall < TEAR) this.bump(0.04)
    if (cue(5, TEAR)) {
      this.ruinStep = 5
      // Her wings tear away.
      const y = Math.max(22, Math.round(this.bossY - 18)) + 34
      this.bqWings = [
        { x: this.bossX - 30, y: y - 4, vx: -34, vy: -26, a: 0, spin: -2.4, big: true },
        { x: this.bossX + 30, y: y - 4, vx: 34, vy: -22, a: 0, spin: 2.2, big: true },
        { x: this.bossX - 22, y: y + 8, vx: -22, vy: -14, a: 0.4, spin: -3.1, big: false },
        { x: this.bossX + 22, y: y + 8, vx: 24, vy: -16, a: -0.4, spin: 3.3, big: false },
      ]
      this.sfx.bqHatch(true)
      this.sfx.bqDeath(this.broodFallTime())
      this.bump(0.5)
    }
    for (const w of this.bqWings) {
      w.vx *= Math.max(0, 1 - dt * 1.2)
      w.vy += (16 - w.vy) * Math.min(1, dt * 2)
      w.x += (w.vx + Math.sin(fall * 6 + w.spin) * 14) * dt
      w.y += w.vy * dt
      w.a += w.spin * dt
    }
    if (fall > TEAR && this.ruinStep < 6) {
      if (!this.reduced && Math.random() < 0.6) this.mote(this.bossX + (Math.random() - 0.5) * 16, this.broodFallY() - 10, Math.random() < 0.6 ? "#c6ff48" : "#3a7818")
      if (this.broodFallY() > H - 14) {
        this.ruinStep = 6
        this.bump(1)
        this.sfx.explode(true)
        this.bossFlash = 0.3
        for (const [ox, c] of [[-14, "#c6ff48"], [0, "#6ec828"], [14, "#c6ff48"], [0, "#f0ffc0"]] as [number, string][]) this.burst(this.bossX + ox, H - 18, c, 12)
      }
    }
  },

  // Seconds from her wings tearing to her body reaching the bottom of the screen.
  broodFallTime(this: Game): number {
    const drop = Math.max(20, H - 14 - (this.bossY + 40))
    return Math.sqrt((2 * drop) / FALL_PULL)
  },

  // Where her body is while she falls.
  broodFallY(this: Game): number {
    const fall = BROOD_FALL - this.bossFall
    const s = Math.max(0, fall - TEAR)
    return this.bossY + 0.5 * FALL_PULL * s * s + 40
  },

  drawBroodDeath(this: Game, ctx: CanvasRenderingContext2D): void {
    const fall = BROOD_FALL - this.bossFall
    const t = this.time
    // Her torn wings fluttering down.
    for (const w of this.bqWings) {
      const fade = clamp((BROOD_FALL - fall) / 0.6, 0, 1)
      ctx.save()
      ctx.globalAlpha = fade
      ctx.translate(Math.round(w.x), Math.round(w.y))
      ctx.rotate(w.a)
      const len = w.big ? 24 : 14
      const half = w.big ? 5 : 3
      for (let i = 0; i <= len; i++) {
        const u = i / len
        const h = Math.max(1, Math.round(half * Math.sin(Math.min(1, u / 0.8) * Math.PI)))
        for (let y = -h; y <= h; y++) {
          if ((i * 7 + y * 13 + 400) % 9 === 0 && i > 3) continue
          const edge = y === -h || y === h
          ctx.fillStyle = edge ? (y === -h ? "#7a5098" : "#100814") : (i + y) % 4 === 0 ? "#1a1028" : "#3a2060"
          ctx.fillRect(i - len / 2, y, 1, 1)
        }
        if (i % 6 === 0) {
          ctx.fillStyle = "#140c22"
          ctx.fillRect(i - len / 2, -h, 1, h * 2 + 1)
        }
      }
      ctx.restore()
    }
    ctx.globalAlpha = 1
    if (fall < TEAR) {
      const jx = Math.round(Math.sin(t * 57) * (1 + fall * 2))
      this.drawBroodQueen(ctx, this.bossX + jx, this.bossY, true, Math.floor(t * 12) % 4 === 0, true, 1)
      return
    }
    if (this.ruinStep >= 6) return
    // Falling, wingless, tumbling as she goes.
    const y = this.broodFallY() - 40
    const s = fall - TEAR
    ctx.save()
    ctx.translate(this.bossX, y + 24)
    ctx.rotate(Math.sin(s * 5) * 0.25 + s * 0.6)
    ctx.translate(-this.bossX, -(y + 24))
    const unfold = this.bqUnfold
    this.bqUnfold = 0
    this.drawBroodQueen(ctx, this.bossX, y, true, Math.floor(t * 10) % 5 === 0, true, 1)
    this.bqUnfold = unfold
    ctx.restore()
  },

  // Battle damage over her sprite: glowing cracks that spread as she weakens.
  drawBroodWounds(this: Game, ctx: CanvasRenderingContext2D, dx: number, dy: number, wear: number): void {
    const count = Math.min(CRACKS.length, Math.floor(wear * 7))
    const glow = 0.5 + 0.5 * Math.sin(this.time * 6)
    for (let i = 0; i < count; i++) {
      const crack = CRACKS[i]!
      for (let j = 0; j < crack.length - 1; j++) {
        const a = crack[j]!
        const b = crack[j + 1]!
        const steps = Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]))
        for (let s = 0; s <= steps; s++) {
          const px = dx + Math.round(lerp(a[0], b[0], s / steps))
          const py = dy + Math.round(lerp(a[1], b[1], s / steps))
          ctx.fillStyle = "#0e2808"
          ctx.fillRect(px + 1, py, 1, 1)
          ctx.fillStyle = glow > 0.5 || wear > 0.7 ? "#c6ff48" : "#6ec828"
          ctx.fillRect(px, py, 1, 1)
        }
      }
    }
  },
}

export type BroodMethods = typeof broodMethods
