import type { Game } from "@/game/engine"
import { type Enemy, W, clamp } from "./shared"

/* Each world's regular enemies have a trick of their own (their looks are in
   enemy-skins.ts), so each world plays differently, not just looks different:
     Planetary System  drones sidestep a shot coming at them, once a dive
     Black Hole        wisps blink out partway through a dive and reappear a
                       little way off (untouchable while they're gone)
     Atmospheric Entry raiders drop burning embers behind them as they dive
     Into the Planet   beetles burst when shot, spraying two blobs of acid
     Frost Sector      winged ice moths wear a shell of ice: the first hit
                       shatters it, the second brings them down
     Magma Rift        winged lava bats drip lava as they swoop
     Solar Furnace     now and then a commander takes aim: a line flickers
                       from it to where the ship is, then a fast bolt flies
                       down it
   Only the swarm's divers do these (never bosses or fly-bys).
   These are methods of Game; engine.ts attaches them to Game.prototype. */

// The per-enemy state the tricks keep (on the enemy, all optional).
export type TrickState = {
  trickX?: number // how far a trick has moved it off its dive path
  dodged?: boolean
  dodgeV?: number
  blinkT?: number // -1 or how long it's been gone
  blinkOff?: number
  blinkDone?: boolean
  armor?: number // 0 once its ice shell is gone
  dropA?: boolean
  dropB?: boolean
}
type Trickster = Enemy & TrickState

// The wisps' blink: how long they're gone, and how far they reappear.
const BLINK = 0.38
const BLINK_HOP = 22
// The sun's snipers: the warning before the bolt, and the bolt's speed.
const SNIPE_AIM = 0.8
const SNIPE_SPEED = 118

export const enemyTrickMethods = {
  // Whether the enemy can't be touched right now (a wisp mid-blink).
  trickUntouchable(this: Game, e: Enemy): boolean {
    const t = e as Trickster
    return t.blinkT !== undefined && t.blinkT >= 0
  },

  tickTricks(this: Game, dt: number): void {
    const env = this.envId
    const swarm = this.wave === "swarm" && this.mode === "playing"
    for (const raw of this.enemies) {
      const e = raw as Trickster
      if (!e.alive || e.kind === "mega" || e.onePass) continue
      if (e.state !== "dive" || e.diveDelay > 0) {
        // Back in formation: everything resets for its next dive.
        e.trickX = 0
        e.dodged = false
        e.dodgeV = 0
        e.blinkT = -1
        e.blinkDone = false
        e.dropA = false
        e.dropB = false
        continue
      }
      if (!swarm) continue
      e.trickX ??= 0
      if (env === "planets" && e.kind === "bee" && this.stage >= 2) this.trickDodge(e, dt)
      else if (env === "rocks" && (e.kind === "bee" || e.kind === "butterfly")) this.trickBlink(e, dt)
      else if (env === "war" && e.kind === "bee") this.trickDrop(e, "cinder")
      else if (env === "magma" && e.kind === "butterfly") this.trickDrop(e, "magma")
      // Keep it off its dive path by however far its trick has moved it.
      if (e.trickX) e.x = clamp(e.x + e.trickX, 10, W - 10)
    }
    if (env === "sun") this.tickSniper(dt, swarm)
    else this.snipeId = -1
  },

  // A drone sees a shot coming and slips aside (once a dive).
  trickDodge(this: Game, e: Trickster, dt: number): void {
    if (!e.dodged && e.t > 0.12 && e.t < 0.85) {
      for (const b of this.bullets) {
        if (!b.alive || !b.friendly) continue
        if (Math.abs(b.x - e.x) < 7 && b.y < e.y + 2 && b.y > e.y - 30) {
          e.dodged = true
          let dir = b.x < e.x ? 1 : -1
          if (e.x + dir * 14 > W - 12 || e.x + dir * 14 < 12) dir = -dir
          e.dodgeV = dir * 130
          this.sfx.dodgeZip()
          for (let i = 0; i < 4; i++) this.mote(e.x - dir * (3 + i * 2), e.y + (i % 2), i % 2 ? "#3ee0ff" : "#f4f4f4")
          break
        }
      }
    }
    if (e.dodgeV) {
      e.trickX = (e.trickX ?? 0) + e.dodgeV * dt
      e.dodgeV *= Math.exp(-dt * 11)
      if (Math.abs(e.dodgeV) < 4) e.dodgeV = 0
    }
  },

  // A wisp blinks out and reappears a little way along (toward the ship).
  trickBlink(this: Game, e: Trickster, dt: number): void {
    if (!e.blinkDone && (e.blinkT ?? -1) < 0 && e.t > 0.3 && e.t < 0.6) {
      e.blinkT = 0
      const dir = this.player.x > e.x ? 1 : -1
      const to = clamp(e.x + dir * BLINK_HOP, 14, W - 14)
      e.blinkOff = to - e.x
      this.sfx.blinkZap()
      this.burst(e.x, e.y, "#a070f0", 5)
    }
    if (e.blinkT !== undefined && e.blinkT >= 0) {
      e.blinkT += dt
      if (e.blinkT >= BLINK) {
        e.blinkT = -1
        e.blinkDone = true
        e.trickX = (e.trickX ?? 0) + (e.blinkOff ?? 0)
        this.burst(e.x + (e.blinkOff ?? 0), e.y, "#f0e8ff", 6)
      }
    }
  },

  // Raiders drop embers behind them, lava bats drip lava: twice a dive.
  trickDrop(this: Game, e: Trickster, style: "cinder" | "magma"): void {
    const drop = () => {
      if (style === "cinder") {
        this.armFoe(e.x, e.y + 3, (Math.random() - 0.5) * 10, 18, 1, "cinder")
      } else {
        this.armFoe(e.x, e.y + 4, 0, 30, 1, "magma")
        this.sfx.lavaBlorp()
      }
    }
    if (!e.dropA && e.t > 0.36) {
      e.dropA = true
      drop()
    }
    if (!e.dropB && e.t > 0.6) {
      e.dropB = true
      drop()
    }
  },

  /* A shot that hits an enemy with a trick for it. Returns true if the trick
     took the hit instead (the ice shell breaking). */
  trickHit(this: Game, raw: Enemy): boolean {
    const e = raw as Trickster
    if (this.envId === "frost" && this.wave === "swarm" && (e.kind === "butterfly" || e.kind === "dancer") && e.armor !== 0) {
      e.armor = 0
      e.hurt = 0.16
      this.sfx.iceHit()
      this.burst(e.x, e.y, "#ffffff", 6)
      this.burst(e.x, e.y, "#9ee7ff", 5)
      this.hitstop = 0.02
      return true
    }
    return false
  },

  // An enemy shot down with a trick for it (the beetles' acid). Only a
  // diving beetle sprays it, like every other trick: one shot down while it
  // still sits in the formation just bursts (so clearing the top rows
  // doesn't fill the screen with slow acid).
  trickDeath(this: Game, e: Enemy): void {
    if (this.envId === "grave" && e.kind === "butterfly" && this.wave === "swarm" && e.state === "dive") {
      this.armFoe(e.x - 2, e.y + 2, -18, 26, 1, "acid")
      this.armFoe(e.x + 2, e.y + 2, 18, 26, 1, "acid")
    }
  },

  // The sun's snipers: one commander at a time takes aim, then fires.
  tickSniper(this: Game, dt: number, swarm: boolean): void {
    const shooter = this.snipeId >= 0 ? this.enemies.find((e) => e.id === this.snipeId && e.alive) : undefined
    if (this.snipeId >= 0 && (!shooter || !swarm)) this.snipeId = -1
    if (!swarm) return
    if (this.snipeId < 0) {
      this.snipeT -= dt
      if (this.snipeT > 0 || !this.player.alive) return
      const ready = this.enemies.filter((e) => e.alive && e.kind === "boss" && e.state === "docked")
      const pick = ready[Math.floor(Math.random() * ready.length)]
      this.snipeT = 4.5 + Math.random() * 2.5
      if (!pick) return
      this.snipeId = pick.id
      this.snipeCharge = SNIPE_AIM
      this.snipeX = this.player.x
      this.snipeY = this.player.y
      this.sfx.snipeCharge()
      return
    }
    if (!shooter) return
    this.snipeCharge -= dt
    if (this.snipeCharge > 0) return
    const dx = this.snipeX - shooter.x
    const dy = Math.max(30, this.snipeY - shooter.y)
    const len = Math.hypot(dx, dy) || 1
    this.armFoe(shooter.x, shooter.y + 4, (dx / len) * SNIPE_SPEED, (dy / len) * SNIPE_SPEED, 1, "plasma")
    this.sfx.snipeFire()
    this.burst(shooter.x, shooter.y + 4, "#ffe070", 5)
    this.snipeId = -1
  },

  // The tricks' warnings and looks, drawn over the enemies.
  drawTricks(this: Game, ctx: CanvasRenderingContext2D): void {
    // A wisp's sparkle where it's about to reappear.
    for (const raw of this.enemies) {
      const e = raw as Trickster
      if (!e.alive || e.blinkT === undefined || e.blinkT < 0) continue
      const k = e.blinkT / BLINK
      const x = Math.round(e.x + (e.blinkOff ?? 0))
      const y = Math.round(e.y)
      const r = Math.round(1 + k * 3)
      ctx.fillStyle = Math.floor(this.time * 20) % 2 ? "#f0e8ff" : "#a070f0"
      ctx.fillRect(x - r, y, r * 2 + 1, 1)
      ctx.fillRect(x, y - r, 1, r * 2 + 1)
    }
    // The ice moths' shells: a frame of ice round each, glinting.
    if (this.envId === "frost" && this.wave === "swarm") {
      for (const raw of this.enemies) {
        const e = raw as Trickster
        if (!e.alive || e.armor === 0 || (e.kind !== "butterfly" && e.kind !== "dancer") || e.state === "wait") continue
        const x = Math.round(e.x)
        const y = Math.round(e.y)
        ctx.fillStyle = "rgba(200, 240, 255, 0.85)"
        ctx.fillRect(x - 6, y - 5, 2, 1)
        ctx.fillRect(x - 6, y - 5, 1, 2)
        ctx.fillRect(x + 5, y - 5, 2, 1)
        ctx.fillRect(x + 6, y - 5, 1, 2)
        ctx.fillRect(x - 6, y + 4, 2, 1)
        ctx.fillRect(x - 6, y + 3, 1, 2)
        ctx.fillRect(x + 5, y + 4, 2, 1)
        ctx.fillRect(x + 6, y + 3, 1, 2)
        if (Math.floor(this.time * 3 + e.col) % 6 === 0) {
          ctx.fillStyle = "#ffffff"
          ctx.fillRect(x - 6, y - 5, 1, 1)
        }
      }
    }
    // The sniper's aim: a flickering line from it to the ship's spot,
    // brighter and steadier just before it fires.
    if (this.snipeId >= 0) {
      const e = this.enemies.find((o) => o.id === this.snipeId && o.alive)
      if (e) {
        const k = 1 - clamp(this.snipeCharge / SNIPE_AIM, 0, 1)
        const dx = this.snipeX - e.x
        const dy = Math.max(30, this.snipeY - e.y)
        const len = Math.hypot(dx, dy) || 1
        const on = k > 0.75 || Math.floor(this.time * 16) % 2 === 0
        if (on) {
          ctx.fillStyle = k > 0.75 ? "#fff0a0" : "#ff6a1a"
          for (let s = 6; s < len + 20; s += k > 0.75 ? 2 : 4) {
            const x = e.x + (dx / len) * s
            const y = e.y + (dy / len) * s
            if (y > 178) break
            ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
          }
        }
        // Its gun glowing as it charges.
        ctx.fillStyle = k > 0.75 ? "#ffffff" : "#ffe070"
        ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y) + 3, 3, 2)
      }
    }
  },

  // How see-through an enemy is now (a wisp fading as it blinks out).
  trickAlpha(this: Game, e: Enemy): number {
    const t = e as Trickster
    if (t.blinkT === undefined || t.blinkT < 0) return 1
    const k = t.blinkT / BLINK
    return k < 0.3 ? 1 - k / 0.3 : 0
  },
}

export type EnemyTrickMethods = typeof enemyTrickMethods
