import type { Game } from "@/game/engine"
import { drawText } from "@/game/font"
import { type Enemy, H, W, clamp, weaponTime } from "./shared"

/* The ship's arsenal on top of its guns:
   - Weapon levels. Picking up the weapon you already have levels it up, to
     3 at most: spread fans out wider and fires faster, the lance doubles up
     and then hits wider, rapid fire splits into twin streams and then fires
     faster still. Glowing pods on the ship's wings show the level. Picking
     up a different weapon switches to it at level 1. Every level runs on a
     timer (30, 25 and 15 seconds: shared.ts); when it runs out the weapon
     drops a level, and level 1 drops back to the plain gun. Catching the
     same weapon levels it up and starts the new level's time. Losing a ship
     takes you straight back to the plain gun.
   - The Nova. Every enemy shot down charges a meter; when it's full, the
     Nova button (or X / Shift / K, or a pad's B button) unleashes a blast of
     light from the ship that destroys every regular enemy on screen, wipes
     out every enemy shot and takes a chunk out of a boss.
   These are methods of Game; engine.ts attaches them to Game.prototype. */

// How much each kill charges the Nova (a full meter is 1).
const NOVA_PER_KILL = 0.045
const NOVA_PER_BOSS_HIT = 0.006
// How much of a boss's health a Nova takes.
const NOVA_BOSS_BITE = 0.1
// How long the blast's show lasts (flash, shockwaves, rays, lightning).
const NOVA_RING = 1.25

/* The Nova's show, kept beside the game rather than on it: a lightning arc
   to each enemy it destroys (drawn from the moment that enemy goes up), and
   the sparks thrown out from the ship. */
type Bolt = { e: Enemy; at: number; x: number; y: number; seed: number }
type Spark = { x: number; y: number; vx: number; vy: number; life: number; max: number; color: string }
type NovaShow = { bolts: Bolt[]; sparks: Spark[]; spin: number }
const shows = new WeakMap<Game, NovaShow>()
function show(g: Game): NovaShow {
  let s = shows.get(g)
  if (!s) {
    s = { bolts: [], sparks: [], spin: 0 }
    shows.set(g, s)
  }
  return s
}
const SPARK_COLORS = ["#ffffff", "#bff4ff", "#3ee0ff", "#ff6bf0", "#ffd23a"]

export const MAX_LEVEL = 3

export const arsenalMethods = {
  // The level of the gun now in use (the plain gun is always 1).
  gunLevel(this: Game): number {
    return this.weapon === "spread" || this.weapon === "lance" || this.weapon === "rapid" ? this.weaponLv : 1
  },

  // Charging the Nova: a kill, or a hit on a boss.
  chargeNova(this: Game, bossHit: boolean): void {
    if (this.nova >= 1) return
    this.nova = Math.min(1, this.nova + (bossHit ? NOVA_PER_BOSS_HIT : NOVA_PER_KILL))
    if (this.nova >= 1) {
      this.popup(this.player.x, this.player.y - 22, "NOVA READY", "#3ee0ff")
      this.sfx.novaReady()
      this.showTip("nova", "Your NOVA is charged! Tap NOVA (or press X) to blast every enemy on screen.")
    }
  },

  // Whether the Nova can go off now.
  novaUsable(this: Game): boolean {
    return this.nova >= 1 && this.mode === "playing" && this.player.alive && !this.twinScripted && this.novaRing < 0
  },

  // Unleash the Nova.
  unleashNova(this: Game): void {
    if (!this.novaUsable()) return
    this.nova = 0
    this.novaRing = 0
    this.runNovas += 1
    this.checkUnlocks()
    this.novaX = this.player.x
    this.novaY = this.player.y
    this.sfx.shipNova()
    this.sfx.bomb()
    this.bump(1)
    this.buzz([60, 30, 160])
    this.hitstop = 0.06
    this.popup(this.player.x, this.player.y - 24, "NOVA!", "#ffffff")
    const fx = show(this)
    fx.bolts = []
    fx.spin = Math.random() * Math.PI
    fx.sparks = []
    for (let i = 0; i < (this.reduced ? 18 : 48); i++) {
      const a = Math.random() * Math.PI * 2
      const v = 40 + Math.random() * 110
      const life = 0.4 + Math.random() * 0.6
      fx.sparks.push({ x: this.novaX, y: this.novaY, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life, max: life, color: SPARK_COLORS[i % SPARK_COLORS.length] ?? "#ffffff" })
    }
    // Every enemy shot goes.
    for (const b of this.bullets) {
      if (!b.alive || b.friendly) continue
      b.alive = false
      this.mote(b.x, b.y, "#bff4ff")
    }
    // Every regular enemy on screen goes, in a quick chain out from the ship.
    const targets = this.enemies.filter(
      (e) => e.alive && e.fuse < 0 && e.kind !== "mega" && e.state !== "wait" && e.y > -4 && e.y < H + 8 && !(this.twinScripted && e.capture),
    )
    targets.sort((a, b) => Math.hypot(a.x - this.novaX, a.y - this.novaY) - Math.hypot(b.x - this.novaX, b.y - this.novaY))
    targets.forEach((e, i) => {
      e.fuse = 0.05 + i * 0.03
      fx.bolts.push({ e, at: e.fuse, x: e.x, y: e.y, seed: Math.random() * 1000 })
    })
    // A boss loses a chunk of its health (never its last hit: that one's
    // left to the guns, so its death plays out as it should).
    for (const e of this.enemies) {
      if (!e.alive || e.kind !== "mega" || !this.bossEntered) continue
      e.hp = Math.max(1, e.hp - Math.ceil(e.hpMax * NOVA_BOSS_BITE))
      e.hurt = 0.3
      this.burst(e.x, e.y, "#bff4ff", 14)
      fx.bolts.push({ e, at: 0.02, x: e.x, y: e.y, seed: Math.random() * 1000 })
    }
  },

  tickArsenal(this: Game, dt: number): void {
    if (this.novaRing >= 0) {
      this.novaRing += dt
      if (this.novaRing >= NOVA_RING) this.novaRing = -1
      const fx = show(this)
      for (const b of fx.bolts) {
        // Follow the enemy until it's gone, then stay where it went up.
        if (b.e.alive) {
          b.x = b.e.x
          b.y = b.e.y
        }
      }
      for (const p of fx.sparks) {
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.vx *= 0.95
        p.vy *= 0.95
        p.life -= dt
      }
      fx.sparks = fx.sparks.filter((p) => p.life > 0)
    }
  },

  // A weapon level's time running out: down a level, or off at level 1.
  weaponRunsOut(this: Game): void {
    if (this.weapon !== "spread" && this.weapon !== "lance" && this.weapon !== "rapid") {
      this.weapon = "pulse"
      this.weaponT = 0
      return
    }
    const name = this.weapon.toUpperCase()
    if (this.weaponLv > 1) {
      // Down a level, with that level's full time.
      this.weaponLv = Math.min(2, this.weaponLv - 1)
      this.weaponT = weaponTime(this.weaponLv)
      this.popup(this.player.x, this.player.y - 16, this.weaponLv > 1 ? `${name} ${this.weaponLv}` : name, "#a0a8b8")
    } else {
      // Level 1 used up: back to the plain gun.
      this.weapon = "pulse"
      this.weaponT = 0
      this.weaponLv = 1
      this.popup(this.player.x, this.player.y - 16, `${name} OFF`, "#a0a8b8")
    }
    this.sfx.powerDown()
  },

  // A ship lost: back to the plain gun, at level 1.
  loseGun(this: Game): void {
    this.weapon = "pulse"
    this.weaponT = 0
    this.weaponLv = 1
  },

  // Picking up a weapon: the same one levels it up.
  levelWeapon(this: Game, kind: "spread" | "lance" | "rapid"): number {
    const same = this.weapon === kind && this.weaponT > 0
    this.weaponLv = same ? Math.min(MAX_LEVEL, this.weaponLv + 1) : 1
    return this.weaponLv
  },

  /* The ship's wing pods for the gun's level: one glowing pod each side at
     level 2, two at level 3, in the gun's colour. */
  drawGunPods(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const lv = this.gunLevel()
    if (lv < 2 || this.player.dual) return
    const color = this.gemColor(this.weapon as "spread" | "lance" | "rapid")
    const glow = Math.floor(this.time * 10) % 2 === 0
    for (const side of [-1, 1]) {
      for (let i = 0; i < lv - 1; i++) {
        const px = Math.round(x + side * (7 + i * 3))
        const py = Math.round(y + 1 + i)
        ctx.fillStyle = color
        ctx.fillRect(px - (side < 0 ? 1 : 0), py, 2, 2)
        if (glow) {
          ctx.fillStyle = "#ffffff"
          ctx.fillRect(px, py, 1, 1)
        }
      }
    }
  },

  /* The Nova's blast:
     - a white flash that fades through a cyan and magenta shimmer,
     - a glowing core at the ship and a spinning sunburst of light rays,
     - three shockwaves, cyan, magenta and gold, one after another,
     - a jagged lightning arc from the ship to each enemy as it goes up,
     - and sparks thrown out in every direction.
     With reduced motion the flash is softer and nothing strobes or spins. */
  drawNova(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.novaRing < 0) return
    const t = this.novaRing
    const k = clamp(t / NOVA_RING, 0, 1)
    const fx = show(this)
    const cx = this.novaX
    const cy = this.novaY
    const calm = this.reduced

    // The flash: a blink of white, then a wash of colour sliding smoothly
    // from cyan to magenta as it fades. (One flash, never a strobe: rapid
    // full-screen flicker can be harmful to some players.)
    if (t < 0.45) {
      if (t < 0.035) {
        ctx.fillStyle = `rgba(255, 255, 255, ${calm ? 0.35 : 0.7})`
      } else {
        const u = (t - 0.035) / 0.415
        const f = (1 - u) * (1 - u)
        const r = Math.round(170 + 85 * u)
        const g = Math.round(240 - 90 * u)
        ctx.fillStyle = `rgba(${r}, ${g}, 255, ${(calm ? 0.25 : 0.5) * f})`
      }
      ctx.fillRect(0, 0, W, H)
    }

    ctx.save()
    ctx.globalCompositeOperation = "lighter"

    // The sunburst: long rays turning slowly around the ship.
    const rays = 12
    const rayFade = clamp(1 - k * 1.3, 0, 1)
    if (rayFade > 0) {
      const turn = fx.spin + (calm ? 0 : t * 1.4)
      for (let i = 0; i < rays; i++) {
        const a = turn + (i / rays) * Math.PI * 2
        const spread = 0.07
        const len = 40 + k * 260
        ctx.fillStyle = i % 2 ? `rgba(120, 230, 255, ${0.22 * rayFade})` : `rgba(255, 140, 240, ${0.16 * rayFade})`
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx + Math.cos(a - spread) * len, cy + Math.sin(a - spread) * len)
        ctx.lineTo(cx + Math.cos(a + spread) * len, cy + Math.sin(a + spread) * len)
        ctx.closePath()
        ctx.fill()
      }
    }

    // The core: a bright ball of light at the ship, swelling then fading.
    const coreFade = clamp(1 - t / 0.6, 0, 1)
    if (coreFade > 0) {
      const cr = 6 + Math.sin(Math.min(1, t / 0.6) * Math.PI) * 18
      const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, cr)
      g.addColorStop(0, `rgba(255, 255, 255, ${coreFade})`)
      g.addColorStop(0.45, `rgba(150, 240, 255, ${0.7 * coreFade})`)
      g.addColorStop(1, "rgba(60, 120, 255, 0)")
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(cx, cy, cr, 0, Math.PI * 2)
      ctx.fill()
    }

    // Three shockwaves, each a thick glowing band with a white edge.
    const waves = [
      { start: 0, speed: 300, color: "140, 235, 255", width: 7 },
      { start: 0.1, speed: 250, color: "255, 110, 235", width: 5 },
      { start: 0.22, speed: 210, color: "255, 210, 80", width: 4 },
    ]
    for (const w of waves) {
      const wt = t - w.start
      if (wt <= 0) continue
      const r = 4 + wt * w.speed
      const fade = clamp(1 - wt / (NOVA_RING - w.start), 0, 1)
      if (fade <= 0) continue
      ctx.strokeStyle = `rgba(${w.color}, ${0.35 * fade})`
      ctx.lineWidth = w.width + 6
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = `rgba(${w.color}, ${0.9 * fade})`
      ctx.lineWidth = w.width
      ctx.beginPath()
      ctx.arc(cx, cy, r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.8 * fade})`
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(cx, cy, Math.max(1, r - w.width / 2), 0, Math.PI * 2)
      ctx.stroke()
    }

    // Lightning: from the ship to each enemy, for a moment as it goes up.
    for (const b of fx.bolts) {
      const age = t - b.at
      if (age < -0.04 || age > 0.22) continue
      const fade = clamp(1 - age / 0.22, 0, 1)
      // Re-jag every few frames so the arc crackles.
      const jag = calm ? 0 : Math.floor(t * 40)
      const pts = boltPath(cx, cy, b.x, b.y, b.seed + jag)
      for (const [width, color] of [
        [3, `rgba(120, 220, 255, ${0.45 * fade})`],
        [1, `rgba(255, 255, 255, ${fade})`],
      ] as const) {
        ctx.strokeStyle = color
        ctx.lineWidth = width
        ctx.beginPath()
        pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
        ctx.stroke()
      }
      // A flare where it strikes.
      ctx.fillStyle = `rgba(255, 255, 255, ${0.8 * fade})`
      ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 1, 3, 3)
    }

    // Sparks.
    for (const p of fx.sparks) {
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1)
      ctx.fillStyle = p.color
      ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1)
    }
    ctx.globalAlpha = 1
    ctx.restore()
    ctx.lineWidth = 1
  },

  /* The Nova's meter in the bottom bar, under the ships: filling cyan, and
     flashing with NOVA over it once full. */
  drawNovaMeter(this: Game, ctx: CanvasRenderingContext2D): void {
    const x = 4
    const y = 187
    ctx.fillStyle = "#10141c"
    ctx.fillRect(x, y, 40, 2)
    const full = this.nova >= 1
    const blink = Math.floor(this.time * 6) % 2 === 0
    ctx.fillStyle = full ? (blink ? "#ffffff" : "#3ee0ff") : "#2a8aa8"
    ctx.fillRect(x, y, Math.max(this.nova > 0 ? 1 : 0, Math.round(40 * this.nova)), 2)
    if (full && this.mode === "playing") drawText(ctx, "NOVA", 102, 182, blink ? "#3ee0ff" : "#f4f4f4", "center")
  },
}

export type ArsenalMethods = typeof arsenalMethods

// A jagged lightning path between two points, the same for the same seed.
function boltPath(x0: number, y0: number, x1: number, y1: number, seed: number): [number, number][] {
  const steps = Math.max(3, Math.round(Math.hypot(x1 - x0, y1 - y0) / 9))
  const nx = -(y1 - y0)
  const ny = x1 - x0
  const len = Math.hypot(nx, ny) || 1
  const pts: [number, number][] = [[x0, y0]]
  let r = seed
  for (let i = 1; i < steps; i++) {
    r = (r * 9301 + 49297) % 233280
    const off = (r / 233280 - 0.5) * 10
    const u = i / steps
    pts.push([x0 + (x1 - x0) * u + (nx / len) * off, y0 + (y1 - y0) * u + (ny / len) * off])
  }
  pts.push([x1, y1])
  return pts
}
