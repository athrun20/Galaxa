import type { Game } from "@/game/engine"
import { cloudBurst, partClouds } from "@/game/atmosphere"
import type { Bullet, Enemy } from "./shared"
import { H, W, clamp, lerp } from "./shared"

// The Evil Clone (stage 15): your stolen ship turned against you. Its phase 2
// and 3 attacks, its decoy afterimages, and its battle damage.
// These are methods of Game; engine.ts attaches them to Game.prototype.

export const CLONE_LIFE = 30
// Its arrival, in seconds: your captured ship is held in static, then
// glitches and swells into the clone until its eye ignites, then it rises.
const ARRIVE = 2.8
const HELD = 0.5
const IGNITE = 1.7
// Its death, in seconds: it glitches, then breaks into four pieces.
export const CLONE_FALL = 3.0
const BREAK = 0.8
// Copycat (phase 2): it trails above you, and fires back each time you fire.
const COPY_LAG = 4.2
const COPY_SPEED = 74
const COPY_GAP = 0.3
// Afterimages (phase 3): three copies spread out; only the one with the red
// eye is real. They fire at these points of the move.
const GHOST_SPOTS = [32, 80, 128]
const GHOST_SPLIT = 0.16
const GHOST_SHOTS = [0.42, 0.66]
const GHOST_MERGE = 0.86
// The ram (phase 3): it takes a top corner, locks a line through you, then
// streaks along it off the screen and drops back in from the top.
const RAM_LOCK = 0.2
const RAM_GO = 0.46
const RAM_GONE = 0.6
const RAM_BACK = 0.78
const RAM_REACH = 320
const RAM_HIT = 10

export const cloneMethods = {
  isClone(this: Game, e: Enemy): boolean {
    return e.kind === "mega" && e.pattern === 6
  },

  cloneWear(this: Game, e: Enemy): number {
    return e.hpMax > 0 ? clamp(1 - e.hp / e.hpMax, 0, 1) : 0
  },

  /* A short rest: it hovers above you, drifting after you slowly, fires its
     stolen gun twice, then its core opens. Its easiest moment to hit. */
  runCloneHover(this: Game, e: Enemy, k: number, dt: number): void {
    const target = clamp(this.player.x + (this.player.x < W / 2 ? 14 : -14), 28, W - 28)
    e.x += clamp(target - e.x, -36 * dt, 36 * dt)
    e.y = lerp(e.y, 38 + Math.sin(this.time * 2) * 3, Math.min(1, dt * 3))
    this.bossPose = k > 0.3 && k < 0.7 ? "attack" : "idle"
    if (!e.shotA && k > 0.3) {
      e.shotA = true
      this.twinFire(e)
    }
    if (!e.shotB && k > 0.55) {
      e.shotB = true
      this.twinFire(e)
    }
    e.open = k > 0.72
  },

  /* Copycat (phase 2): it trails along above you a moment behind, and each
     time you fire it fires straight back down. */
  runCloneCopy(this: Game, e: Enemy, k: number, dt: number): void {
    const target = clamp(this.player.x, 24, W - 24)
    const pull = clamp((target - e.x) * COPY_LAG * dt, -COPY_SPEED * dt, COPY_SPEED * dt)
    e.x += pull
    e.y = lerp(e.y, 40, Math.min(1, dt * 4))
    e.diveSide = pull > 0.2 ? 1 : pull < -0.2 ? -1 : 0
    this.bossPose = "move"
    if (k < 0.1 || k > 0.9 || this.mode !== "playing") return
    if (this.shotAt > this.ccLastCopy && this.time - this.ccLastFire >= COPY_GAP && this.time - this.shotAt < 0.1) {
      this.ccLastCopy = this.shotAt
      this.ccLastFire = this.time
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.15)
      this.armFoe(e.x, e.y + 14, 0, 82, 1, "rapid")
      this.sfx.ccCopy()
    }
  },

  /* Afterimages (phase 3): it splits into three copies across the top. All
     three fire, but only the one with the burning red eye is real. Shooting
     a fake pops it. They merge back at the end. */
  runCloneGhosts(this: Game, e: Enemy, k: number): void {
    if (k < GHOST_SPLIT) {
      // Shudder in place, about to split.
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      e.y = lerp(e.y, 40, 0.1)
      return
    }
    if (!e.shotA) {
      e.shotA = true
      const spots = [...GHOST_SPOTS]
      // The real one takes a random spot; the fakes take the other two.
      const real = Math.floor(Math.random() * 3)
      this.ccRealSpot = spots[real]!
      this.ccFrom = e.x
      this.ccGhosts = spots.filter((_, i) => i !== real).map((x) => ({ x: e.x, to: x, y: e.y, alive: true }))
      this.sfx.ccSplit()
      this.bump(0.3)
    }
    const d = clamp((k - GHOST_SPLIT) / 0.14, 0, 1)
    const s = d * d * (3 - 2 * d)
    if (k < GHOST_MERGE) {
      e.x = lerp(this.ccFrom, this.ccRealSpot, s)
      e.y = 40 + Math.sin(this.time * 3) * 2
      for (const g of this.ccGhosts) {
        g.x = lerp(this.ccFrom, g.to, s)
        g.y = 40 + Math.sin(this.time * 3 + g.to) * 2
      }
      this.bossPose = "idle"
      GHOST_SHOTS.forEach((at, i) => {
        if (this.cannonWave > i || k < at || this.mode !== "playing") return
        this.cannonWave = i + 1
        this.bossPose = "attack"
        for (const p of [{ x: e.x, y: e.y }, ...this.ccGhosts.filter((g) => g.alive)]) this.ghostShot(p.x, p.y)
        this.sfx.mirrorShot()
      })
      return
    }
    // Merging: the fakes fly back into it.
    const m = clamp((k - GHOST_MERGE) / (1 - GHOST_MERGE), 0, 1)
    for (const g of this.ccGhosts) g.x = lerp(g.to, e.x, m * m)
    if (m >= 1) this.ccGhosts = []
    e.open = k > 0.9
  },

  // One aimed shot from a copy (real or fake), toward the player.
  ghostShot(this: Game, x: number, y: number): void {
    const dx = this.player.x - x
    const dy = Math.max(40, this.player.y - y)
    const len = Math.hypot(dx, dy) || 1
    this.armFoe(x, y + 12, (dx / len) * 44, (dy / len) * 44, 1, "pulse")
  },

  // A player shot hitting a fake afterimage pops it. Returns true if the
  // shot is used up.
  shootGhost(this: Game, shot: Bullet): boolean {
    for (const g of this.ccGhosts) {
      if (!g.alive) continue
      if (Math.abs(shot.x - g.x) > 14 || Math.abs(shot.y - g.y) > 12) continue
      g.alive = false
      this.burst(g.x, g.y, "#ff40c0", 10)
      this.burst(g.x, g.y, "#6a1848", 8)
      this.popup(g.x, g.y - 14, "FAKE", "#ff80d0")
      this.addScore(100)
      this.sfx.explode(false)
      if (shot.pierce) return false
      shot.alive = false
      return true
    }
    return false
  },

  /* The ram (phase 3): it takes a top corner, a red line locks through you,
     then it streaks along the line and off the screen, and drops back in. */
  runCloneRam(this: Game, e: Enemy, k: number): void {
    const corner = this.player.x < W / 2 ? W - 24 : 24
    this.ccGhosts = []
    if (k < RAM_LOCK) {
      const d = k / RAM_LOCK
      const s = d * d * (3 - 2 * d)
      e.x = lerp(this.bossFromX, corner, s)
      e.y = lerp(this.bossFromY, 30, s)
      this.bossPose = "move"
      this.ccRamFrom = { x: corner, y: 30 }
      return
    }
    if (k < RAM_GO) {
      // Aiming: the line tracks you until just before it goes.
      if (k < RAM_GO - 0.08) {
        const dx = this.player.x - this.ccRamFrom.x
        const dy = this.player.y - this.ccRamFrom.y
        const len = Math.hypot(dx, dy) || 1
        this.ccRamDir = { x: dx / len, y: dy / len }
      }
      e.x = this.ccRamFrom.x + Math.round(Math.sin(this.time * 50) * (k > RAM_GO - 0.1 ? 1 : 0))
      e.y = this.ccRamFrom.y
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.4)
      if (!e.shotA) {
        e.shotA = true
        this.sfx.ccRamLock()
      }
      return
    }
    if (k < RAM_GONE) {
      const d = (k - RAM_GO) / (RAM_GONE - RAM_GO)
      e.x = this.ccRamFrom.x + this.ccRamDir.x * RAM_REACH * d * d
      e.y = this.ccRamFrom.y + this.ccRamDir.y * RAM_REACH * d * d
      e.diveSide = this.ccRamDir.x > 0 ? 1 : -1
      this.bossPose = "move"
      if (!e.shotB) {
        e.shotB = true
        this.sfx.ccRam()
        this.bump(0.4)
      }
      if (!this.glazeHit && this.player.alive && Math.hypot(this.player.x - e.x, this.player.y - e.y) < RAM_HIT) {
        this.glazeHit = true
        this.nickFrost()
      }
      if (!this.reduced && Math.random() < 0.8) this.mote(e.x, e.y, Math.random() < 0.5 ? "#ff40c0" : "#ff4040")
      return
    }
    if (k < RAM_BACK) {
      // Off the screen.
      e.x = W / 2
      e.y = -60
      this.ccDropped = false
      return
    }
    const d = clamp((k - RAM_BACK) / (1 - RAM_BACK - 0.06), 0, 1)
    // It drops back in through the clouds overhead, blowing them apart.
    if (!this.ccDropped && d > 0.35) {
      this.ccDropped = true
      if (this.envId === "war") cloudBurst(e.x, this.time)
    }
    e.x = W / 2
    e.y = lerp(-60, 38, 1 - (1 - d) * (1 - d))
    this.bossPose = "idle"
    e.open = d >= 1
  },

  /* Its arrival, step by step: your captured ship hangs in crackling red
     static, glitches and swells into the clone's dark shape, its red eye
     ignites with a shockwave, and it rises into place. */
  tickCloneArrive(this: Game, e: Enemy, dt: number): void {
    if (this.mode === "ready" || this.mode === "playing") this.ccArrive += dt
    const t = this.ccArrive
    const crossed = (at: number) => t - dt < at && t >= at
    e.open = false
    this.bossPose = "idle"
    if (crossed(0.02) || (t > 0 && t <= dt)) this.sfx.ccGlitch(IGNITE - 0.1)
    if (crossed(IGNITE)) {
      this.sfx.ccIgnite()
      this.bump(0.7)
      const c = this.cloneEyeAt(this.twinX, this.twinY)
      this.burst(c.x, c.y, "#ff4040", 12)
      this.burst(c.x, c.y, "#fff0e0", 6)
    }
    if (t < IGNITE) {
      e.x = this.twinX
      e.y = this.twinY
    } else {
      const d = clamp((t - IGNITE) / (ARRIVE - IGNITE - 0.2), 0, 1)
      const s = d * d * (3 - 2 * d)
      e.x = lerp(this.twinX, W / 2, s)
      e.y = lerp(this.twinY, 36, s)
      this.bossPose = d < 1 ? "move" : "idle"
    }
    if (t < ARRIVE) return
    this.ccArrive = -1
    e.t = 1
  },

  // Where its eye is, for a clone drawn at x, y.
  cloneEyeAt(this: Game, x: number, y: number): { x: number; y: number } {
    const w = this.clone?.width ?? 52
    return { x: Math.round(x - w / 2) + 26, y: Math.max(18, Math.round(y - 24)) + 24 }
  },

  /* Draws a sprite scaled into a box, cut into thin strips that jump sideways
     at random: a glitch. `amount` is how much of it jumps. */
  drawGlitch(this: Game, ctx: CanvasRenderingContext2D, spr: HTMLCanvasElement, cx: number, cy: number, w: number, h: number, amount: number): void {
    const x0 = Math.round(cx - w / 2)
    const y0 = Math.round(cy - h / 2)
    const rows = Math.max(1, Math.round(h / 3))
    const frame = Math.floor(this.time * 24)
    for (let i = 0; i < rows; i++) {
      const sy = (i / rows) * spr.height
      const sh = spr.height / rows
      const dy = y0 + Math.round((i / rows) * h)
      const dh = Math.max(1, Math.round(h / rows))
      const r = Math.abs(Math.sin(i * 12.9898 + frame * 78.233) * 43758.5453) % 1
      const shift = r < amount ? Math.round((r / Math.max(0.01, amount) - 0.5) * 8) : 0
      ctx.drawImage(spr, 0, sy, spr.width, sh, x0 + shift, dy, w, dh)
    }
  },

  drawCloneArrive(this: Game, ctx: CanvasRenderingContext2D, e: Enemy): void {
    const t = this.ccArrive
    const clone = this.clone
    const ship = this.sprites.player
    if (!clone) return
    ctx.save()
    ctx.imageSmoothingEnabled = false
    if (t >= IGNITE) {
      this.drawEvilClone(ctx, e.x, e.y, false, t < IGNITE + 0.5, 0, 0)
      // A shockwave from its eye as it ignites.
      const f = t - IGNITE
      if (f < 0.45) {
        const eye = this.cloneEyeAt(e.x, e.y)
        ctx.strokeStyle = `rgba(255, 64, 64, ${1 - f / 0.45})`
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(eye.x, eye.y, 4 + f * 150, 0, Math.PI * 2)
        ctx.stroke()
        ctx.fillStyle = `rgba(255, 240, 224, ${1 - f / 0.45})`
        ctx.fillRect(eye.x - 2, eye.y - 2, 5, 5)
      }
      ctx.restore()
      return
    }
    // The box both sprites fill: from your ship's size to the clone's.
    const g = clamp((t - HELD) / (IGNITE - 0.15 - HELD), 0, 1)
    const s = g * g * (3 - 2 * g)
    const cy = Math.max(18, Math.round(this.twinY - 24)) + clone.height / 2
    const w = Math.round(lerp(ship.width * 2, clone.width, s))
    const h = Math.round(lerp(ship.height * 2, clone.height, s))
    const cx = this.twinX
    // Crackling static holding it.
    const jag = Math.floor(this.time * 30)
    const rad0 = Math.max(w, h) / 2 + 8
    const halo = ctx.createRadialGradient(cx, cy, 2, cx, cy, rad0)
    halo.addColorStop(0, "rgba(255, 64, 140, 0.35)")
    halo.addColorStop(1, "rgba(160, 32, 96, 0)")
    ctx.fillStyle = halo
    ctx.fillRect(cx - rad0, cy - rad0, rad0 * 2, rad0 * 2)
    for (let i = 0; i < 6; i++) {
      const r = Math.abs(Math.sin(i * 7.1 + jag * 3.7) * 9999) % 1
      const a = r * Math.PI * 2
      const rad = Math.max(w, h) / 2 + 3
      let x = cx + Math.cos(a) * rad
      let y = cy + Math.sin(a) * rad * 0.8
      ctx.fillStyle = i % 2 ? "#ff4040" : "#ff80d0"
      for (let k = 0; k < 5; k++) {
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
        x += (Math.abs(Math.sin(i * 3 + k * 5 + jag) * 99) % 1 - 0.5) * 4 - Math.cos(a) * 1.5
        y += (Math.abs(Math.cos(i * 2 + k * 7 + jag) * 99) % 1 - 0.5) * 4 - Math.sin(a) * 1.2
      }
    }
    // Your ship fading out as the clone's shape takes over, both glitching.
    const amount = 0.15 + 0.6 * Math.sin(Math.min(1, g) * Math.PI) + (t < HELD ? 0.1 : 0)
    ctx.globalAlpha = 1 - s
    this.drawGlitch(ctx, ship, cx, cy, w, h, amount)
    ctx.globalAlpha = s
    this.drawGlitch(ctx, clone, cx, cy, w, h, amount)
    ctx.globalAlpha = 1
    ctx.restore()
  },

  /* Its death, step by step: it glitches violently with sparks bursting
     from it, then breaks into four pieces that spin away and fall. */
  tickCloneFall(this: Game): void {
    const fall = CLONE_FALL - this.bossFall
    const dt = Math.max(0, Math.min(0.05, fall - this.ccLastFall))
    this.ccLastFall = fall
    const cue = (step: number, at: number) => fall >= at && this.ruinStep < step
    if (cue(1, 0.02)) {
      this.ruinStep = 1
      this.sfx.ccGlitch(BREAK)
      this.bump(0.5)
    }
    // As it breaks apart, the clouds above part and sunlight pours through.
    if (fall >= BREAK && this.envId === "war") partClouds(this.time)
    ;[0.15, 0.4, 0.62].forEach((at, i) => {
      if (!cue(2 + i, at)) return
      this.ruinStep = 2 + i
      this.burst(this.bossX + (i - 1) * 14, this.bossY + (i % 2 ? -4 : 6), i % 2 ? "#ff40c0" : "#ff8020", 8)
      this.sfx.explode(false)
      this.bump(0.3)
    })
    if (fall < BREAK) this.bump(0.05)
    const clone = this.clone
    if (cue(5, BREAK) && clone) {
      this.ruinStep = 5
      this.sfx.ccDeath()
      this.bump(1)
      this.bossFlash = 0.2
      const hw = clone.width / 2
      const hh = clone.height / 2
      const top = Math.max(18, Math.round(this.bossY - 24))
      const left = Math.round(this.bossX - hw)
      this.ccPieces = [
        [0, 0, -46, -30, -3.2],
        [1, 0, 46, -34, 2.8],
        [0, 1, -32, 6, -2.2],
        [1, 1, 34, 2, 2.6],
      ].map(([qx, qy, vx, vy, spin]) => ({
        sx: qx! * hw,
        sy: qy! * hh,
        x: left + qx! * hw + hw / 2,
        y: top + qy! * hh + hh / 2,
        vx: vx!,
        vy: vy!,
        a: 0,
        spin: spin!,
      }))
      for (const c of ["#ff4040", "#ff40c0", "#fff0e0", "#6a1848"]) this.burst(this.bossX, top + hh, c, 12)
    }
    for (const p of this.ccPieces) {
      p.vy += 70 * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.a += p.spin * dt
      if (!this.reduced && Math.random() < 0.35) this.mote(p.x, p.y, Math.random() < 0.5 ? "#5a4a5a" : "#ff8020")
    }
  },

  drawCloneDeath(this: Game, ctx: CanvasRenderingContext2D): void {
    const fall = CLONE_FALL - this.bossFall
    const clone = this.clone
    if (!clone) return
    ctx.save()
    ctx.imageSmoothingEnabled = false
    if (fall < BREAK) {
      // Glitching harder and harder, flickering white.
      const top = Math.max(18, Math.round(this.bossY - 24))
      const spr = Math.floor(this.time * 14) % 5 === 0 && this.cloneFlash ? this.cloneFlash : clone
      this.drawGlitch(ctx, spr, this.bossX, top + clone.height / 2, clone.width, clone.height, 0.3 + fall)
      ctx.restore()
      return
    }
    const fade = clamp((CLONE_FALL - fall) / 0.8, 0, 1)
    ctx.globalAlpha = fade
    const hw = clone.width / 2
    const hh = clone.height / 2
    for (const p of this.ccPieces) {
      ctx.save()
      ctx.translate(Math.round(p.x), Math.round(p.y))
      ctx.rotate(p.a)
      ctx.drawImage(clone, p.sx, p.sy, hw, hh, -hw / 2, -hh / 2, hw, hh)
      ctx.restore()
    }
    ctx.globalAlpha = 1
    // A flash where it broke.
    const f = fall - BREAK
    if (f < 0.4) {
      const top = Math.max(18, Math.round(this.bossY - 24))
      ctx.strokeStyle = `rgba(255, 64, 160, ${1 - f / 0.4})`
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(this.bossX, top + hh, 6 + f * 140, 0, Math.PI * 2)
      ctx.stroke()
    }
    ctx.restore()
  },

  // Every frame of its fight: smoke and sparks from its wounds.
  tickClone(this: Game, e: Enemy, dt: number): void {
    const wear = this.cloneWear(e)
    if (this.reduced || e.y < 10) return
    if (wear > 0.3 && Math.random() < dt * 10 * wear) this.mote(e.x + 12 + Math.random() * 4, e.y - 4, Math.random() < 0.7 ? "#5a4a5a" : "#3a2a3a")
    if (wear > 0.5 && Math.random() < dt * 5) this.mote(e.x - 14 + Math.random() * 4, e.y, Math.random() < 0.5 ? "#ffe080" : "#ff8020")
  },

  // The fake afterimages, drawn like it but flickering and see-through,
  // with a dim eye; and the ram's warning line.
  drawCloneAttacks(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.bossPattern !== 6 || this.wave !== "boss" || this.bossFall > 0) return
    const e = this.enemies.find((q) => this.isClone(q) && q.alive)
    if (!e) return
    const t = this.time
    for (const g of this.ccGhosts) {
      if (!g.alive) continue
      ctx.globalAlpha = 0.55 + 0.25 * Math.sin(t * 13 + g.to)
      this.ccFake = true
      this.drawEvilClone(ctx, g.x + (Math.floor(t * 20 + g.to) % 7 === 0 ? 2 : 0), g.y, false, this.bossPose === "attack", 0, this.cloneWear(e))
      this.ccFake = false
      ctx.globalAlpha = 1
    }
    if (this.bossAct === "ram" && this.bossActDur > 0) {
      const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
      if (k >= RAM_LOCK && k < RAM_GO) {
        const near = (k - RAM_LOCK) / (RAM_GO - RAM_LOCK)
        const pulse = 0.5 + 0.5 * Math.sin(t * (12 + near * 26))
        const from = this.ccRamFrom
        const dir = this.ccRamDir
        // A dashed red line from it through where it will strike.
        for (let s = 14; s < 260; s += 2) {
          const x = Math.round(from.x + dir.x * s)
          const y = Math.round(from.y + dir.y * s)
          if (x < 0 || x >= W || y < 16 || y > H - 16) continue
          // A faint solid line, with bright dashes running along it.
          ctx.fillStyle = `rgba(255, 64, 96, ${0.22 + 0.2 * near})`
          ctx.fillRect(x, y, 1, 1)
          if (Math.floor((s - t * 90) / 6) % 2 !== 0) continue
          ctx.fillStyle = `rgba(255, ${120 + Math.round(100 * pulse)}, 150, ${0.6 + 0.4 * pulse * near})`
          ctx.fillRect(x, y, 2, 2)
        }
        // Brackets around the player: you are the target.
        const px = Math.round(this.player.x)
        const py = Math.round(this.player.y)
        ctx.fillStyle = `rgba(255, 64, 96, ${0.5 + 0.5 * pulse})`
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
          ctx.fillRect(px + sx * 9 - (sx < 0 ? 0 : 2), py + sy * 8, 3, 1)
          ctx.fillRect(px + sx * 9 - (sx < 0 ? 0 : 0), py + sy * 8 - (sy < 0 ? 0 : 2), 1, 3)
        }
      }
    }
  },

  // Battle damage over its sprite: a cracked canopy and scorch marks that
  // grow as it weakens.
  drawCloneWounds(this: Game, ctx: CanvasRenderingContext2D, dx: number, dy: number, wear: number): void {
    if (wear < 0.2) return
    const glow = Math.floor(this.time * 8) % 3 === 0
    ctx.fillStyle = "#1a0810"
    // Scorch marks on the wings.
    const scorch: [number, number, number][] = [
      [36, 30, 0.2],
      [12, 28, 0.35],
      [38, 22, 0.55],
      [9, 36, 0.7],
    ]
    for (const [x, y, at] of scorch) {
      if (wear < at) continue
      ctx.fillRect(dx + x, dy + y, 3, 2)
      ctx.fillRect(dx + x + 1, dy + y - 1, 1, 1)
      ctx.fillStyle = glow ? "#ff8020" : "#a02818"
      ctx.fillRect(dx + x + 1, dy + y, 1, 1)
      ctx.fillStyle = "#1a0810"
    }
    // A crack spreading across its canopy.
    if (wear >= 0.45) {
      ctx.fillStyle = "#fff0e0"
      const crack: [number, number][] = [
        [23, 14],
        [24, 15],
        [25, 15],
        [26, 16],
        [25, 17],
        [27, 18],
        [28, 18],
      ]
      const n = Math.min(crack.length, Math.round((wear - 0.45) * 20))
      for (let i = 0; i < n; i++) ctx.fillRect(dx + crack[i]![0], dy + crack[i]![1], 1, 1)
    }
  },
}

export type CloneMethods = typeof cloneMethods
