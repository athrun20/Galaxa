import type { Game } from "@/game/engine"
import type { Bullet, Enemy } from "./shared"
import { H, W, clamp, lerp } from "./shared"

// The Brood Queen (stage 20): her phase 2 and 3 attacks, the eggs and acid
// pools they leave behind, and her battle damage.
// These are methods of Game; engine.ts attaches them to Game.prototype.

export const BROOD_LIFE = 48
// Seconds from an egg being laid to it hatching into a drone.
const EGG_HATCH = 3.0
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
      this.sfx.sting()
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
    this.sfx.swarm()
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
    this.sfx.acid()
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
      this.sfx.screech()
      this.bump(0.25)
    }
    e.x = this.bqDiveX + Math.round(Math.sin(this.time * 40) * (k < DIVE_DROP ? 1 : 0))
    if (k < DIVE_DROP) {
      e.y = DIVE_PERCH - Math.sin(((k - DIVE_LOCK) / (DIVE_DROP - DIVE_LOCK)) * Math.PI) * 4
      return
    }
    if (k < DIVE_LOW) {
      const d = (k - DIVE_DROP) / (DIVE_LOW - DIVE_DROP)
      e.y = lerp(DIVE_PERCH, DIVE_DEPTH, Math.min(1, d * d * 1.6))
      if (!e.shotB && d > 0.6) {
        e.shotB = true
        this.bump(0.6)
        this.sfx.magmaBlast()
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
    // Splits in its shell just before it hatches.
    if (left < 0.6) {
      ctx.fillStyle = "#0e2808"
      ctx.fillRect(ox, y - 4, 1, 2)
      ctx.fillRect(ox + 1, y - 2, 1, 1)
      ctx.fillRect(ox - 2, y + 2, 1, 1)
    }
  },

  // Her warnings and the pools: drawn over the playfield.
  drawBroodAttacks(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.wave !== "boss" || this.bossFall > 0) return
    const e = this.enemies.find((q) => this.isBrood(q) && q.alive)
    if (!e) return
    const t = this.time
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
