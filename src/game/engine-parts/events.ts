import type { Game } from "@/game/engine"
import type { Bullet, Enemy, Spot } from "./shared"
import { H, W, clamp, lerp } from "./shared"
import { drawText } from "@/game/font"
import { sectorFor } from "@/game/sectors"

// Regular-stage extras: the mine layer enemy, and the surprise events that
// can happen mid-stage (a bonus UFO, a meteor shower, an ambush from below,
// and a rescue pod that gives you a wingman).
// These are methods of Game; engine.ts attaches them to Game.prototype.

// Mines: how fast they sink, how high above the player's row they burst,
// and how fast their shrapnel flies.
const MINE_FALL = 22
const MINE_BURST = 42
const SHRAPNEL = 38
// How far above the player's row a mine layer must be to drop a mine.
const MINE_HIGH = 80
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
// The ambush: warning time, how many come (more from stage 12), the
// enemies' climb time, and the bonus for shooting them all.
const AMBUSH_WARN = 1.4
const AMBUSH_CLIMB = 3.2
const AMBUSH_BONUS = 500
// The rescue pod: how fast it drifts down, how many hits free it, and how
// long the freed wingman flies with you.
const POD_FALL = 15
const POD_LIFE = 4
const WING_LIFE = 15

export type Ufo = { x: number; y: number; dir: number; hp: number; hurt: number; t: number }
// (`loose`: left over from a stage that has ended: it flies on, harmless, until it is off screen.)
export type Meteor = { x: number; y: number; vx: number; vy: number; r: number; hp: number; a: number; spin: number; loose?: boolean }
export type RescuePod = { x: number; y: number; hp: number; hurt: number; t: number }
export type Wingman = { x: number; y: number; t: number; leaving: boolean; side: number; join: number }

const CYAN = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>()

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

  // A mine dropped from a diving mine layer. Only while it is still well
  // above the player, so a mine never bursts right beside the ship.
  layMine(this: Game, e: Enemy): void {
    if (this.mode !== "playing" || e.y > this.player.y - MINE_HIGH) return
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

  // A mine bursting: into three pieces of shrapnel fanning downward, or
  // harmlessly when it is shot.
  popMine(this: Game, b: Bullet, shrapnel: boolean): void {
    b.alive = false
    this.burst(b.x, b.y, "#ff4040", 6)
    this.burst(b.x, b.y, "#6ec828", 4)
    if (!shrapnel) return
    this.sfx.mineBurst()
    for (const a of [Math.PI * 0.28, Math.PI * 0.5, Math.PI * 0.72]) {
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
    // Each event rolls its own chance; at most two happen in one stage.
    const rolled: ("ufo" | "shower" | "ambush" | "rescue")[] = []
    if (this.stage >= 3 && Math.random() < 0.45) rolled.push("ufo")
    // (No meteor showers in worlds 3 to 6: the ship is in the planet's air,
    // then down inside it, then in the Frost Sector's and the Magma Rift's
    // own places, which have their own dangers.)
    const env = sectorFor(this.stage).env
    if (this.stage >= 5 && env !== "war" && env !== "grave" && env !== "frost" && env !== "magma" && Math.random() < 0.5) rolled.push("shower")
    if (this.stage >= 6 && Math.random() < 0.3) rolled.push("ambush")
    if (this.stage >= 4 && Math.random() < 0.3) rolled.push("rescue")
    while (rolled.length > 2) rolled.splice(Math.floor(Math.random() * rolled.length), 1)
    // The first starts earlier in the stage than the second.
    const marks = rolled.length > 1 ? [0.78, 0.45] : [0.6]
    rolled.forEach((ev, i) => {
      const at = marks[i] ?? 0.5
      if (ev === "ufo") this.evUfoAt = at
      else if (ev === "shower") this.evShowerAt = at
      else if (ev === "ambush") this.evAmbushAt = at
      else this.evRescueAt = at
    })
  },

  // Ends any events (a stage ending, or a bonus or boss stage starting).
  // Meteors already flying carry on, harmless, until they leave the screen.
  endEvents(this: Game): void {
    this.ufo = null
    for (const r of this.meteors) r.loose = true
    this.showerT = -1
    this.showerMarks = []
    this.evUfoAt = -1
    this.evShowerAt = -1
    this.evAmbushAt = -1
    this.evRescueAt = -1
    this.ambushT = -1
    this.ambushIds = []
    this.pod = null
    this.evTotal = 0
    this.endSunfire()
    this.endGravity()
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
    if (this.wave === "swarm" && this.evTotal > 0) {
      const left = this.enemies.filter((e) => e.alive && e.kind !== "mega").length / this.evTotal
      if (this.evAmbushAt >= 0 && left <= this.evAmbushAt && this.showerT < 0) {
        this.evAmbushAt = -1
        this.ambushT = 0
        this.sfx.ambushWarn()
        this.showTip("ambush", "Ambush! Enemies are coming up from behind you. The arrows at the bottom show where.")
      }
      if (this.evRescueAt >= 0 && left <= this.evRescueAt && !this.pod) {
        this.evRescueAt = -1
        this.pod = { x: 30 + Math.random() * (W - 60), y: 8, hp: POD_LIFE, hurt: 0, t: 0 }
        this.sfx.podCall()
        this.showTip("rescue", "A ship is trapped in that cage! Shoot the cage to free it, and it will fly with you for a while.")
      }
    }
    this.tickUfo(dt)
    this.tickShower(dt)
    this.tickAmbush(dt)
    this.tickPod(dt)
  },

  /* The ambush: a warning, then a squad climbs up the screen's sides from
     below, past the player, curving in toward the top and away. Shooting
     every one of them earns a bonus. */
  tickAmbush(this: Game, dt: number): void {
    if (this.ambushT < 0) return
    const before = this.ambushT
    this.ambushT += dt
    if (before < AMBUSH_WARN && this.ambushT >= AMBUSH_WARN) {
      let id = 1
      for (const e of this.enemies) id = Math.max(id, e.id + 1)
      const size = this.stage >= 12 ? 6 : 4
      this.ambushIds = []
      const calm = this.calm()
      for (let i = 0; i < size; i++) {
        const side = i % 2 === 0 ? -1 : 1
        const lane = side < 0 ? 22 + Math.floor(i / 2) * 9 : W - 22 - Math.floor(i / 2) * 9
        const tough = this.stage >= 10 && i < 2
        const e = this.makeEnemy({
          id: id + i,
          kind: tough ? "butterfly" : "bee",
          tint: "red",
          col: Math.floor(i / 2),
          row: 4,
          state: "dive",
          x: lane,
          y: H + 14,
          diveDelay: Math.floor(i / 2) * 0.3,
          diveSide: side,
          diveDur: AMBUSH_CLIMB * calm,
          originX: lane,
          originY: H + 14,
          onePass: true,
          pattern: 9,
          hp: tough ? 2 : 1,
          hpMax: tough ? 2 : 1,
        })
        this.enemies.push(e)
        this.ambushIds.push(e.id)
      }
      this.sfx.swarm()
    }
    if (this.ambushT < AMBUSH_WARN) return
    // Once they are all gone: a bonus if every one was shot down.
    const squad = this.enemies.filter((e) => this.ambushIds.includes(e.id))
    if (squad.some((e) => e.alive)) return
    if (squad.length && squad.every((e) => e.t < 1)) {
      this.addScore(AMBUSH_BONUS)
      this.popup(W / 2, 110, `AMBUSH CLEARED +${AMBUSH_BONUS}`, "#ff8080")
      this.sfx.rescue()
    }
    this.ambushT = -1
    this.ambushIds = []
  },

  // An ambusher's path: straight up its lane at the side, then a curve in
  // toward the top of the screen and off it.
  sampleAmbush(this: Game, e: Enemy, u: number): { x: number; y: number } {
    const lane = e.originX
    if (u < 0.45) {
      const k = u / 0.45
      return { x: lane + Math.sin(k * Math.PI * 2) * 3, y: lerp(H + 14, 72, 1 - (1 - k) * (1 - k)) }
    }
    const k = (u - 0.45) / 0.55
    const s = k * k * (3 - 2 * k)
    return { x: lerp(lane, W / 2 - e.diveSide * 24, s), y: lerp(72, -24, k * k) + Math.sin(k * Math.PI) * 10 }
  },

  /* The rescue pod: a caged ship drifting down. Shooting the cage open frees
     it, and it flies beside you as a wingman for a while, firing when you
     fire, until it is hit or its time runs out. */
  tickPod(this: Game, dt: number): void {
    const p = this.pod
    if (p) {
      p.t += dt
      p.hurt = Math.max(0, p.hurt - dt)
      // Once the stage is clear the cage drops faster, so the wait is short.
      const clear = this.wave === "swarm" && !this.enemies.some((e) => e.alive)
      p.y += (clear ? POD_FALL * 3 : POD_FALL) * dt
      p.x += Math.sin(p.t * 1.3) * 8 * dt
      if (p.y > H + 16) this.pod = null
    }
    const w = this.wing
    if (!w) return
    if (w.leaving || !this.player.alive) {
      w.leaving = true
      w.y -= 120 * dt
      if (w.y < -12) this.wing = null
      return
    }
    w.t -= dt
    if (w.t <= 0) {
      w.leaving = true
      this.popup(w.x, w.y - 10, "SEE YA!", "#3ee0ff")
      return
    }
    // It flies tight beside you, wing to wing, and only swaps sides when
    // you get too close to the edge on its side.
    const ship = this.sprites.player.width
    const reach = (this.player.dual ? (ship > 9 ? 8 : 7) : 0) + ship + 1
    if (this.player.x + w.side * reach > W - 6 || this.player.x + w.side * reach < 6) w.side *= -1
    const tx = this.player.x + w.side * reach
    const join = w.join < 1
    w.join = Math.min(1, w.join + dt * 2.5)
    w.x = join ? w.x + (tx - w.x) * Math.min(1, dt * 9) : tx
    w.y = join ? w.y + (this.player.y - w.y) * Math.min(1, dt * 9) : this.player.y
    // Enemy shots can knock it out (it saves you a life, in a way).
    for (const b of this.bullets) {
      if (!b.alive || b.friendly) continue
      if (Math.abs(b.x - w.x) > 4 || Math.abs(b.y - w.y) > 5) continue
      b.alive = false
      this.burst(w.x, w.y, "#f4f4f4", 10)
      this.burst(w.x, w.y, "#3ee0ff", 6)
      this.popup(w.x, w.y - 10, "WINGMAN DOWN", "#ff8080")
      this.sfx.explode(false)
      this.wing = null
      return
    }
  },

  // A cyan silhouette of a ship sprite (made once per sprite).
  cyanShip(this: Game, ship: HTMLCanvasElement): HTMLCanvasElement {
    const cached = CYAN.get(ship)
    if (cached) return cached
    const c = document.createElement("canvas")
    c.width = ship.width
    c.height = ship.height
    const g = c.getContext("2d")
    if (g) {
      g.drawImage(ship, 0, 0)
      g.globalCompositeOperation = "source-in"
      g.fillStyle = "#3ee0ff"
      g.fillRect(0, 0, c.width, c.height)
    }
    CYAN.set(ship, c)
    return c
  },

  // The wingman's shot, fired whenever the player fires.
  wingFire(this: Game): void {
    const w = this.wing
    if (!w || w.leaving) return
    this.arm(w.x, w.y - 6, 0, -158, "pulse")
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
      // (No new rocks once the enemies are all gone.)
      const foes = this.enemies.some((e) => e.alive)
      if (foes && this.showerT >= this.showerNext && this.showerT < SHOWER_WARN + SHOWER_LEN - ROCK_MARK) {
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
      if (!r.loose && this.player.alive && Math.hypot(r.x - this.player.x, r.y - this.player.y) < r.r + 3) {
        r.hp = 0
        r.y = H + 40
        this.burst(this.player.x, this.player.y - 4, "#ffb024", 8)
        this.hazardHit()
      }
    }
    this.meteors = this.meteors.filter((r) => r.hp > 0 && r.y < H + 12 && r.x > -16 && r.x < W + 16)
  },

  // Whether any dangerous rocks are still on their way: meteors (or ones
  // marked to come) and slingshot rocks.
  rocksInFlight(this: Game): boolean {
    return this.meteors.some((r) => !r.loose) || this.showerMarks.length > 0 || this.slings.some((s) => !s.loose)
  },

  /* Rocks left over from a stage that has ended (meteors, slingshot rocks):
     between stages they fly on, harmless, until they leave the screen, rather
     than vanishing. */
  driftLooseRocks(this: Game, dt: number): void {
    for (const r of this.meteors) {
      r.x += r.vx * dt
      r.y += r.vy * dt
      r.a += r.spin * dt
    }
    this.meteors = this.meteors.filter((r) => r.y < H + 12 && r.x > -16 && r.x < W + 16)
    for (const s of this.slings) {
      s.t += dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      s.spin += dt * 5
    }
    this.slings = this.slings.filter((s) => s.y < H + 10 && s.x > -10 && s.x < W + 10)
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
    if (u && Math.abs(shot.x - u.x) < 13 && Math.abs(shot.y - u.y) < 7) {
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
    const p = this.pod
    if (p && Math.abs(shot.x - p.x) < 8 && Math.abs(shot.y - p.y) < 8) {
      p.hp -= 1
      p.hurt = 0.1
      if (p.hp <= 0) {
        this.burst(p.x, p.y, "#ff4040", 10)
        this.burst(p.x, p.y, "#3ee0ff", 8)
        this.popup(p.x, p.y - 12, "RESCUED!", "#3ee0ff")
        this.sfx.rescue()
        this.wing = { x: p.x, y: p.y, t: WING_LIFE, leaving: false, side: this.player.x < W / 2 ? 1 : -1, join: 0 }
        this.pod = null
      } else this.sfx.shieldHit()
      return this.spendShot(shot)
    }
    for (const r of this.meteors) {
      if (r.loose || Math.hypot(shot.x - r.x, shot.y - r.y) > r.r + 2) continue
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

  /* The bonus UFO: a gold flying saucer with a glass dome (its alien pilot
     peering out), a rim of chasing lights, glowing thrusters underneath and
     a soft halo. It smokes and tilts once it is damaged. */
  drawUfo(this: Game, ctx: CanvasRenderingContext2D, u: Ufo): void {
    const t = this.time
    const hurt = u.hurt > 0
    const hit = UFO_LIFE - u.hp
    const x = Math.round(u.x + (hit >= 2 ? Math.sin(t * 40) : 0))
    const y = Math.round(u.y)
    const tilt = hit > 0 ? Math.sin(t * 6) * 0.08 * hit : 0
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(tilt)
    // Its halo.
    const halo = ctx.createRadialGradient(0, 2, 2, 0, 2, 20)
    halo.addColorStop(0, `rgba(62, 224, 255, ${0.25 + 0.1 * Math.sin(t * 8)})`)
    halo.addColorStop(1, "rgba(62, 224, 255, 0)")
    ctx.fillStyle = halo
    ctx.fillRect(-20, -18, 40, 40)
    const px = (c: string, dx: number, dy: number, w = 1, h = 1) => {
      ctx.fillStyle = hurt ? "#ffffff" : c
      ctx.fillRect(dx, dy, w, h)
    }
    // The glass dome, with its pilot.
    const dome = [3, 5, 7, 7]
    dome.forEach((w, r) => px("#0a1a2a", -Math.floor(w / 2) - 1, -9 + r, w + 2, 1))
    dome.forEach((w, r) => px(r < 1 ? "#c8f8ff" : "#3ec8e0", -Math.floor(w / 2), -9 + r, w, 1))
    px("#5ae05a", -2, -7, 5, 3)
    px("#2a8a2a", -2, -5, 5, 1)
    const blink = Math.floor(t * 3) % 7 === 0
    px(blink ? "#5ae05a" : "#101010", -1, -6, 1, 1)
    px(blink ? "#5ae05a" : "#101010", 1, -6, 1, 1)
    px("#f4ffff", -2, -9, 1, 2)
    // The upper hull: a gold band with panel seams.
    px("#3a2a10", -9, -5, 19, 1)
    px("#3a2a10", -11, -4, 23, 3)
    px("#ffe890", -8, -5, 17, 1)
    px("#f8c820", -10, -4, 21, 2)
    for (const s of [-6, -2, 2, 6]) px("#a07010", s, -4, 1, 2)
    // The rim: wide, with chasing lights in three colours.
    px("#3a2a10", -14, -2, 29, 4)
    px("#d8a018", -13, -2, 27, 1)
    px("#a07010", -13, -1, 27, 2)
    const colours = ["#ff4040", "#ffe040", "#3ee0ff"]
    for (let i = 0; i < 7; i++) {
      const lit = (Math.floor(t * 12) + i) % 7
      const c = lit < 3 ? colours[(Math.floor(t * 2) + i) % 3]! : "#4a3410"
      px(c, -12 + i * 4, -1, 2, 1)
    }
    // The underside and its thrusters.
    px("#3a2a10", -9, 2, 19, 2)
    px("#6a4a10", -8, 2, 17, 1)
    const glow = Math.floor(t * 14) % 2 === 0
    for (const s of [-6, 0, 6]) {
      px(glow ? "#c8f8ff" : "#3ee0ff", s - 1, 3, 3, 1)
      if (!hurt) {
        ctx.fillStyle = "rgba(62, 224, 255, 0.35)"
        ctx.fillRect(s - 1, 4, 3, 2 + (glow ? 1 : 0))
      }
    }
    ctx.restore()
    // Smoke and sparks once it has taken hits.
    if (hit > 0 && !this.reduced && Math.random() < 0.3 * hit) this.mote(x + (Math.random() - 0.5) * 16, y - 2, hit >= 2 && Math.random() < 0.4 ? "#ffb024" : "#5a5a5a")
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
    if (u) this.drawUfo(ctx, u)
    // The ambush warning: arrows at the bottom of each side, pointing up,
    // and a banner.
    if (this.ambushT >= 0 && this.ambushT < AMBUSH_WARN + 0.5) {
      const on = Math.floor(t * 10) % 2 === 0
      if (this.ambushT < AMBUSH_WARN + 0.3 && on) {
        for (const x of [24, W - 24]) {
          ctx.fillStyle = "#ff4040"
          for (let r = 0; r < 4; r++) ctx.fillRect(x - r, H - 26 + r, r * 2 + 1, 1)
          ctx.fillRect(x - 1, H - 22, 3, 4)
        }
      }
      const fade = clamp((AMBUSH_WARN + 0.5 - this.ambushT) / 0.3, 0, 1)
      ctx.globalAlpha = fade
      ctx.fillStyle = "rgba(14, 2, 2, 0.75)"
      ctx.fillRect(0, 118, W, 14)
      ctx.fillStyle = "#ff4040"
      ctx.fillRect(0, 118, W, 1)
      ctx.fillRect(0, 131, W, 1)
      const word = "BEHIND YOU!"
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) drawText(ctx, word, W / 2 + ox, 122 + oy, "#2a0404", "center")
      drawText(ctx, word, W / 2, 122, on ? "#ffb0b0" : "#ff4040", "center")
      ctx.globalAlpha = 1
    }
    // The rescue pod: a trapped ship behind red energy bars, which break
    // away one by one as it is shot.
    const p = this.pod
    if (p) {
      const x = Math.round(p.x)
      const y = Math.round(p.y)
      const ship = this.sprites.player
      ctx.fillStyle = "rgba(62, 224, 255, 0.15)"
      ctx.fillRect(x - 8, y - 7, 17, 15)
      ctx.drawImage(ship, x - Math.floor(ship.width / 2), y - Math.floor(ship.height / 2))
      const bars = p.hp
      const flick = Math.floor(t * 20) % 3
      ctx.fillStyle = p.hurt > 0 ? "#ffffff" : flick === 0 ? "#ff8080" : "#ff4040"
      ctx.fillRect(x - 8, y - 8, 17, 1)
      ctx.fillRect(x - 8, y + 8, 17, 1)
      const spots = [-8, -3, 3, 8]
      for (let i = 0; i < bars; i++) ctx.fillRect(x + spots[i]!, y - 8, 1, 17)
      // A blinking beacon on top.
      if (Math.floor(t * 4) % 2 === 0) {
        ctx.fillStyle = "#3ee0ff"
        ctx.fillRect(x, y - 10, 1, 2)
      }
    }
    // The wingman, outlined in cyan; it blinks in its last seconds.
    const w = this.wing
    if (w && (w.leaving || w.t > 3 || Math.floor(t * 8) % 2 === 0)) {
      const ship = this.sprites.player
      const px = Math.round(w.x - ship.width / 2)
      const py = Math.round(w.y - ship.height / 2)
      // A cyan outline: its silhouette drawn around it, then the ship.
      const glow = this.cyanShip(ship)
      for (const [ox, oy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) ctx.drawImage(glow, px + ox, py + oy)
      this.stamp(ctx, ship, px, py, ship.width, ship.height)
      ctx.fillStyle = Math.floor(t * 16) % 2 ? "#ffb000" : "#f4f4f4"
      ctx.fillRect(px + Math.floor(ship.width / 2), py + ship.height - 1, 1, 2)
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
