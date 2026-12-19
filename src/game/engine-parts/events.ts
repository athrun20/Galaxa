import type { Game } from "@/game/engine"
import type { Bullet, Enemy, Spot } from "./shared"
import { H, W, clamp } from "./shared"
import { drawText } from "@/game/font"

// Regular-stage extras: the mine layer enemy, and the surprise events that
// can happen mid-stage (a bonus UFO and a meteor shower).
// These are methods of Game; engine.ts attaches them to Game.prototype.

// Mines: how fast they sink, how high above the player's row they burst,
// and how fast their shrapnel flies.
const MINE_FALL = 22
const MINE_BURST = 42
const SHRAPNEL = 38
// The bonus UFO: speed across the top, its health, and its prize, which
// grows with each one shot down in a row, up to a cap.
const UFO_SPEED = 40
const UFO_LIFE = 3
const UFO_PRIZE = 500
const UFO_PRIZE_MAX = 3000
// The meteor shower: warning time, how long rocks keep coming, the gap
// between rocks, and how early each rock's entry point is marked.
const SHOWER_WARN = 1.3
const SHOWER_LEN = 4.2
const SHOWER_GAP = 0.36
const ROCK_MARK = 0.6

export type Ufo = { x: number; y: number; dir: number; hp: number; hurt: number; t: number }
export type Meteor = { x: number; y: number; vx: number; vy: number; r: number; hp: number; a: number; spin: number }

export const eventMethods = {
  /* Turns one or two butterflies in a formation into mine layers (from
     stage 4, two from stage 12). */
  seedMiners(this: Game, spots: Spot[]): Spot[] {
    if (this.stage < 4 || this.isBossStage()) return spots
    const butterflies = spots.filter((s) => s.kind === "butterfly")
    const count = Math.min(butterflies.length, this.stage >= 12 ? 2 : 1)
    for (let i = 0; i < count; i++) {
      const pick = butterflies.splice(Math.floor(Math.random() * butterflies.length), 1)[0]
      if (pick) pick.kind = "miner"
    }
    return spots
  },

  // A mine dropped from a diving mine layer.
  layMine(this: Game, e: Enemy): void {
    if (this.mode !== "playing") return
    this.armFoe(e.x, e.y + 5, e.diveSide * 4, MINE_FALL, 1, "mine")
    const mine = this.bullets.find((q) => q.alive && !q.friendly && q.style === "mine" && q.x === e.x && q.y === e.y + 5)
    if (mine) mine.arc = Math.random() * Math.PI * 2
    this.sfx.minePlop()
    this.showTip("mine", "Mine layers drop mines that burst into shrapnel. Shoot the mines before they reach you!")
  },

  // Each frame for a mine: it sinks with a slight sway, then bursts into
  // shrapnel once it nears the player's row.
  tickMine(this: Game, b: Bullet): void {
    b.vx = Math.sin(this.time * 2 + b.arc) * 6
    if (b.y < this.player.y - MINE_BURST || this.mode !== "playing") return
    this.popMine(b, true)
  },

  // A mine bursting: into shrapnel (left, right and three downward), or
  // harmlessly when it is shot.
  popMine(this: Game, b: Bullet, shrapnel: boolean): void {
    b.alive = false
    this.burst(b.x, b.y, "#ff4040", 6)
    this.burst(b.x, b.y, "#6ec828", 4)
    if (!shrapnel) return
    this.sfx.mineBurst()
    for (const a of [0, Math.PI * 0.25, Math.PI * 0.5, Math.PI * 0.75, Math.PI]) {
      this.armFoe(b.x, b.y, Math.cos(a) * SHRAPNEL, Math.sin(a) * SHRAPNEL, 1, "pulse")
    }
  },

  /* Picks this stage's surprise events, if any: a bonus UFO from stage 3 and
     a meteor shower from stage 5, each by chance, triggered once enough of
     the formation has been shot down. */
  planEvents(this: Game): void {
    this.endEvents()
    this.evTotal = this.enemies.filter((e) => e.alive && e.kind !== "mega").length
    if (this.isBossStage() || this.wave !== "swarm" || this.evTotal < 4) return
    const ufo = this.stage >= 3 && Math.random() < 0.45
    const shower = this.stage >= 5 && Math.random() < 0.38
    if (ufo) this.evUfoAt = shower ? 0.75 : 0.6
    if (shower) this.evShowerAt = ufo ? 0.42 : 0.55
  },

  // Ends any events (a stage ending, or a bonus or boss stage starting).
  endEvents(this: Game): void {
    this.ufo = null
    this.meteors = []
    this.showerT = -1
    this.showerMarks = []
    this.evUfoAt = -1
    this.evShowerAt = -1
    this.evTotal = 0
  },

  // Starts any event whose moment has come, and runs the ones going on.
  tickEvents(this: Game, dt: number): void {
    if (this.mode !== "playing") return
    if (this.wave === "swarm" && this.evTotal > 0) {
      const left = this.enemies.filter((e) => e.alive && e.kind !== "mega").length / this.evTotal
      if (this.evUfoAt >= 0 && left <= this.evUfoAt) {
        this.evUfoAt = -1
        const dir = Math.random() < 0.5 ? 1 : -1
        this.ufo = { x: dir > 0 ? -14 : W + 14, y: 26, dir, hp: UFO_LIFE, hurt: 0, t: 0 }
        this.sfx.ufo(W / UFO_SPEED + 0.6)
        this.showTip("ufo", "Bonus UFO! Shoot it 3 times for a prize. Down one on every stage to make the prize grow!")
      }
      if (this.evShowerAt >= 0 && left <= this.evShowerAt && !this.ufo) {
        this.evShowerAt = -1
        this.showerT = 0
        this.showerDir = Math.random() < 0.5 ? 1 : -1
        this.showerNext = SHOWER_WARN - ROCK_MARK
        this.sfx.meteorWarn()
        this.showTip("meteor", "Meteor shower! The arrows at the top show where rocks come in. Dodge them or shoot them for points.")
      }
    }
    this.tickUfo(dt)
    this.tickShower(dt)
  },

  tickUfo(this: Game, dt: number): void {
    const u = this.ufo
    if (!u) return
    u.t += dt
    u.hurt = Math.max(0, u.hurt - dt)
    u.x += u.dir * UFO_SPEED * dt
    u.y = 26 + Math.sin(u.t * 3) * 3
    if (u.x < -20 || u.x > W + 20) {
      // It got away: the streak is over.
      this.ufo = null
      this.ufoStreak = 0
    }
  },

  tickShower(this: Game, dt: number): void {
    if (this.showerT >= 0) {
      this.showerT += dt
      // Mark where each rock will come in, then send it a moment later.
      if (this.showerT >= this.showerNext && this.showerT < SHOWER_WARN + SHOWER_LEN - ROCK_MARK) {
        this.showerNext += SHOWER_GAP * (0.7 + Math.random() * 0.6)
        const lead = this.showerDir > 0 ? -30 : 30
        this.showerMarks.push({ x: clamp(10 + Math.random() * (W - 20) + lead * 0.5, 6, W - 6), at: this.showerT + ROCK_MARK })
      }
      if (this.showerT > SHOWER_WARN + SHOWER_LEN + 1) this.showerT = -1
    }
    for (const m of this.showerMarks) {
      if (this.showerT < m.at) continue
      m.at = Infinity
      const big = Math.random() < 0.3
      const speed = 52 + Math.random() * 16
      this.meteors.push({
        x: m.x,
        y: 10,
        vx: this.showerDir * (24 + Math.random() * 10),
        vy: speed,
        r: big ? 5 : 3,
        hp: big ? 2 : 1,
        a: Math.random() * Math.PI * 2,
        spin: (Math.random() - 0.5) * 6,
      })
    }
    this.showerMarks = this.showerMarks.filter((m) => m.at !== Infinity)
    for (const r of this.meteors) {
      r.x += r.vx * dt
      r.y += r.vy * dt
      r.a += r.spin * dt
      if (!this.reduced && Math.random() < 0.5) this.mote(r.x - r.vx * 0.06, r.y - r.vy * 0.06, Math.random() < 0.5 ? "#ffb024" : "#ff5a12")
      if (this.player.alive && Math.hypot(r.x - this.player.x, r.y - this.player.y) < r.r + 3) {
        r.hp = 0
        r.y = H + 40
        this.burst(this.player.x, this.player.y - 4, "#ffb024", 8)
        this.hazardHit()
      }
    }
    this.meteors = this.meteors.filter((r) => r.hp > 0 && r.y < H + 12 && r.x > -16 && r.x < W + 16)
  },

  // Something other than a bullet hitting the player: the shield takes it
  // if it is up, otherwise the ship is lost.
  hazardHit(this: Game): void {
    if (!this.player.alive || this.player.invuln > 0 || this.mode !== "playing") return
    if (this.shieldT > 0) {
      this.pingShield()
      return
    }
    this.killPlayer()
  },

  /* A player shot hitting a mine, the UFO or a meteor. Returns true if the
     shot is used up. */
  shootEvents(this: Game, shot: Bullet): boolean {
    for (const mine of this.bullets) {
      if (!mine.alive || mine.friendly || mine.style !== "mine") continue
      if (Math.abs(shot.x - mine.x) > 4 || Math.abs(shot.y - mine.y) > 5) continue
      this.popMine(mine, false)
      this.addScore(30)
      this.popup(mine.x, mine.y - 8, "30", "#6ec828")
      this.sfx.explode(false)
      return this.spendShot(shot)
    }
    const u = this.ufo
    if (u && Math.abs(shot.x - u.x) < 10 && Math.abs(shot.y - u.y) < 6) {
      u.hp -= 1
      u.hurt = 0.1
      if (u.hp <= 0) {
        this.ufoStreak += 1
        const prize = Math.min(UFO_PRIZE_MAX, UFO_PRIZE * this.ufoStreak)
        this.addScore(prize)
        this.popup(u.x, u.y + 10, String(prize), "#f8c820")
        if (this.ufoStreak >= 2) this.popup(u.x, u.y + 20, `STREAK X${this.ufoStreak}`, "#3ee0ff")
        this.burst(u.x, u.y, "#f8c820", 12)
        this.burst(u.x, u.y, "#3ee0ff", 8)
        this.dropGem(u.x, u.y, true)
        this.sfx.explode(true)
        this.sfx.rescue()
        this.ufo = null
      } else this.sfx.shieldHit()
      return this.spendShot(shot)
    }
    for (const r of this.meteors) {
      if (Math.hypot(shot.x - r.x, shot.y - r.y) > r.r + 2) continue
      r.hp -= 1
      if (r.hp <= 0) {
        const pts = r.r > 4 ? 50 : 20
        this.addScore(pts)
        this.popup(r.x, r.y - 8, String(pts), "#ffb024")
        this.burst(r.x, r.y, "#8a6a4a", r.r > 4 ? 10 : 6)
        this.burst(r.x, r.y, "#ffb024", 4)
        this.sfx.explode(false)
      } else this.burst(r.x, r.y, "#ffb024", 3)
      return this.spendShot(shot)
    }
    return false
  },

  spendShot(this: Game, shot: Bullet): boolean {
    if (shot.pierce) return false
    shot.alive = false
    return true
  },

  drawMine(this: Game, ctx: CanvasRenderingContext2D, b: Bullet): void {
    const x = Math.round(b.x)
    const y = Math.round(b.y)
    // A spiked green ball whose light blinks faster as it nears its burst.
    const near = clamp(1 - (this.player.y - MINE_BURST - b.y) / 100, 0, 1)
    const on = Math.floor(this.time * (4 + near * 14)) % 2 === 0
    ctx.fillStyle = "#1e3a10"
    ctx.fillRect(x - 3, y - 2, 7, 5)
    ctx.fillRect(x - 2, y - 3, 5, 7)
    ctx.fillStyle = "#6ec828"
    ctx.fillRect(x - 2, y - 2, 5, 5)
    ctx.fillStyle = "#b6ff3a"
    ctx.fillRect(x - 2, y - 2, 2, 1)
    // Spikes.
    ctx.fillStyle = "#1e3a10"
    ctx.fillRect(x, y - 5, 1, 2)
    ctx.fillRect(x, y + 4, 1, 2)
    ctx.fillRect(x - 5, y, 2, 1)
    ctx.fillRect(x + 4, y, 2, 1)
    ctx.fillStyle = on ? "#ff4040" : "#601818"
    ctx.fillRect(x, y, 1, 1)
    if (on && near > 0.5) {
      ctx.fillStyle = "rgba(255, 64, 64, 0.35)"
      ctx.fillRect(x - 4, y - 4, 9, 9)
    }
  },

  // The UFO, the meteors and their entry marks: drawn over the playfield.
  drawEvents(this: Game, ctx: CanvasRenderingContext2D): void {
    const t = this.time
    const u = this.ufo
    if (u) {
      const x = Math.round(u.x)
      const y = Math.round(u.y)
      const hurt = u.hurt > 0
      // Its dome.
      ctx.fillStyle = hurt ? "#ffffff" : "#3ee0ff"
      ctx.fillRect(x - 3, y - 5, 7, 3)
      ctx.fillStyle = hurt ? "#ffffff" : "#c8f8ff"
      ctx.fillRect(x - 2, y - 5, 2, 1)
      // Its saucer body.
      ctx.fillStyle = "#3a2a10"
      ctx.fillRect(x - 10, y - 2, 21, 5)
      ctx.fillStyle = hurt ? "#ffffff" : "#f8c820"
      ctx.fillRect(x - 9, y - 2, 19, 3)
      ctx.fillStyle = hurt ? "#ffffff" : "#ffe890"
      ctx.fillRect(x - 8, y - 2, 17, 1)
      ctx.fillStyle = hurt ? "#ffffff" : "#a07010"
      ctx.fillRect(x - 6, y + 1, 13, 2)
      // Running lights chasing around its rim.
      for (let i = 0; i < 5; i++) {
        const lit = (Math.floor(t * 10) + i) % 5 === 0
        ctx.fillStyle = lit ? "#ff4040" : "#601818"
        ctx.fillRect(x - 8 + i * 4, y, 1, 1)
      }
      // A beam of light flickering under it.
      if (Math.floor(t * 6) % 2 === 0) {
        ctx.fillStyle = "rgba(62, 224, 255, 0.18)"
        ctx.fillRect(x - 3, y + 3, 7, 8)
      }
    }
    // Where meteors are about to come in: blinking warning chevrons.
    for (const m of this.showerMarks) {
      if (Math.floor(t * 12) % 2) continue
      const x = Math.round(m.x)
      ctx.fillStyle = "#ffb024"
      ctx.fillRect(x - 2, 18, 5, 1)
      ctx.fillRect(x - 1, 19, 3, 1)
      ctx.fillRect(x, 20, 1, 1)
    }
    // The shower's warning: the top edge flashing amber, and a banner.
    if (this.showerT >= 0 && this.showerT < SHOWER_WARN + 0.6) {
      const a = Math.floor(t * 8) % 2 ? 0.35 : 0.1
      if (this.showerT < SHOWER_WARN) {
        ctx.fillStyle = `rgba(255, 176, 36, ${a})`
        ctx.fillRect(0, 16, W, 3)
      }
      const fade = clamp((SHOWER_WARN + 0.6 - this.showerT) / 0.3, 0, 1)
      ctx.globalAlpha = fade
      ctx.fillStyle = "rgba(10, 4, 2, 0.75)"
      ctx.fillRect(0, 92, W, 14)
      ctx.fillStyle = "#ffb024"
      ctx.fillRect(0, 92, W, 1)
      ctx.fillRect(0, 105, W, 1)
      const word = "METEOR SHOWER"
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) drawText(ctx, word, W / 2 + ox, 96 + oy, "#2a1004", "center")
      drawText(ctx, word, W / 2, 96, Math.floor(t * 8) % 2 ? "#ffe080" : "#ffb024", "center")
      ctx.globalAlpha = 1
    }
    for (const r of this.meteors) {
      const x = Math.round(r.x)
      const y = Math.round(r.y)
      // A fiery tail behind it.
      const len = Math.hypot(r.vx, r.vy) || 1
      for (let i = 1; i <= 6; i++) {
        const tx = Math.round(x - (r.vx / len) * i * 2)
        const ty = Math.round(y - (r.vy / len) * i * 2)
        ctx.fillStyle = i < 3 ? "#ffe080" : i < 5 ? "#ffb024" : "#ff5a12"
        ctx.globalAlpha = 1 - i / 7
        ctx.fillRect(tx, ty, i < 3 ? 2 : 1, i < 3 ? 2 : 1)
      }
      ctx.globalAlpha = 1
      // The rock: lumpy, lit from the top left, turning.
      for (let dy = -r.r - 1; dy <= r.r + 1; dy++) {
        for (let dx = -r.r - 1; dx <= r.r + 1; dx++) {
          const d = Math.hypot(dx, dy)
          const th = Math.atan2(dy, dx) - r.a
          const edge = r.r + Math.sin(th * 3) * 0.7
          if (d > edge + 0.5) continue
          const lit = d < 0.5 ? 0 : -(dx * 0.6 + dy * 0.8) / d
          ctx.fillStyle = d > edge - 0.6 ? "#2a1a10" : lit > 0.4 ? "#b08a60" : lit > -0.2 ? "#7a5a3a" : "#4a3420"
          ctx.fillRect(x + dx, y + dy, 1, 1)
        }
      }
    }
  },
}

export type EventMethods = typeof eventMethods
