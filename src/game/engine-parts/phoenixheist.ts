import type { Game } from "@/game/engine"
import { drawText } from "@/game/font"
import { H, W, clamp, lerp } from "./shared"

/* The end of world 6, once the Titan falls (stage 30):
   the core is charged at last, the hyperdrive is ready, course set for
   home. It starts to spin up, and then, with a screech, the Phoenix dives
   out of the sky and snatches the ship in its talons. It carries it off,
   the ship struggling (tapping fire helps it break free sooner). The ship
   breaks loose, but the Phoenix has torn the glowing hyperdrive out of it,
   and it flies off with it into the sun. Without it there is no way home:
   the ship must follow it to the sun and win it back.
   These are methods of Game; engine.ts attaches them to Game.prototype. */

// The timeline, in seconds from the Titan's death.
export const HEIST = {
  charged: 1.4, // CORE CHARGED, the bar filling to 100
  ready: 3.0, // HYPERDRIVE READY, COURSE: HOME
  spin: 4.4, // it starts to spin up
  screech: 5.6, // the Phoenix dives in
  grab: 6.3, // it has the ship
  breakMin: 7.6, // the soonest the ship can break free
  breakMax: 10.2, // it breaks free by itself by now
}
// After breaking free (seconds from then).
const AFTER = {
  drop: 0.9, // the ship falls back to its row
  flee: 1.3, // the Phoenix makes for the sun
  gone: 4.2, // it's gone into it
  end: 6.4, // and away after it
}
// How fast the struggle fills by itself, and how much each tap adds.
const STRUGGLE_RATE = 0.27
const STRUGGLE_TAP = 0.11
// How long the flight after it to the sun takes.
export const SUN_FLY = 6.4
// Where the ship waits, and where the sun is in the sky.
const ROW_Y = 150
const SUN = { x: W / 2, y: 6 }

const ease = (k: number) => {
  const c = clamp(k, 0, 1)
  return c * c * (3 - 2 * c)
}

export const phoenixHeistMethods = {
  // World 6's end, in place of the fireworks (not with reduced motion).
  heistOn(this: Game): boolean {
    return this.stage === 30 && this.envId === "magma" && !this.reduced && this.mode === "finale"
  },

  // Seconds since the ship broke free (or -1 while it hasn't).
  heistFree(this: Game): number {
    return this.heistBreak < 0 ? -1 : this.finaleT - this.heistBreak
  },

  // Where the Phoenix's middle is now, and how big it is (1 = full size).
  heistPhoenix(this: Game): { x: number; y: number; s: number; on: boolean } {
    const t = this.finaleT
    const free = this.heistFree()
    if (t < HEIST.screech) return { x: W / 2, y: -80, s: 1, on: false }
    if (t < HEIST.grab) {
      // Diving out of the sky at the ship.
      const k = ease((t - HEIST.screech) / (HEIST.grab - HEIST.screech))
      return { x: lerp(W / 2 + 40, this.heistGrabX, k), y: lerp(-70, ROW_Y - 26, k), s: 1, on: true }
    }
    if (free < 0) {
      // Carrying it off, swinging up and round.
      const u = t - HEIST.grab
      const up = ease(u / 1.2)
      return { x: lerp(this.heistGrabX, W / 2 + Math.sin(u * 1.6) * 34, up), y: lerp(ROW_Y - 26, 62 + Math.cos(u * 1.25) * 12, up), s: 1, on: true }
    }
    // Free: it reels, then flies off up into the sun, shrinking away.
    const from = this.heistFromP
    if (free < AFTER.flee) {
      const k = free / AFTER.flee
      return { x: from.x + Math.sin(k * 9) * 3 * (1 - k), y: from.y - 10 * ease(k), s: 1, on: true }
    }
    const k = ease((free - AFTER.flee) / (AFTER.gone - AFTER.flee))
    if (k >= 1) return { x: SUN.x, y: SUN.y, s: 0, on: false }
    return { x: lerp(from.x, SUN.x, k), y: lerp(from.y - 10, SUN.y + 4, k), s: lerp(1, 0.08, k), on: true }
  },

  tickHeist(this: Game, dt: number): void {
    const was = this.finaleT
    this.finaleT += dt
    const t = this.finaleT
    const past = (at: number) => was < at && t >= at
    const p = this.player
    // The fire button, as taps (each press counts once).
    const held = this.autoFireOffHeld()
    const tapped = held && !this.heistHeld
    this.heistHeld = held
    if (past(HEIST.charged)) this.sfx.powerup()
    if (past(HEIST.ready)) this.sfx.hyperReady()
    if (past(HEIST.spin)) this.sfx.charge()
    if (past(HEIST.screech)) {
      this.sfx.screech()
      this.sfx.phoenixCry()
      this.sfx.warning()
    }
    if (past(HEIST.grab)) {
      this.sfx.explode(false)
      this.sfx.phoenixFlap()
      this.bump(0.6)
    }
    const free = this.heistFree()
    if (t < HEIST.grab) {
      // The ship slides to the middle to make the jump.
      p.x += (W / 2 - p.x) * Math.min(1, dt * 3)
      p.y += (ROW_Y - p.y) * Math.min(1, dt * 3)
      this.heistGrabX = p.x
      return
    }
    const ph = this.heistPhoenix()
    if (free < 0) {
      // In its talons, struggling.
      this.heistMeter += dt * STRUGGLE_RATE + (tapped ? STRUGGLE_TAP : 0)
      if (tapped) {
        this.bump(0.12)
        this.sfx.shoot()
      }
      if (Math.random() < dt * 3) this.sfx.phoenixFlap()
      const jit = Math.sin(this.time * 40) * (tapped ? 2 : 0.8)
      p.x = ph.x + jit
      p.y = ph.y + 22
      if ((this.heistMeter >= 1 && t >= HEIST.breakMin) || t >= HEIST.breakMax) {
        // Free! A burst of fire from the ship, and it drops away.
        this.heistBreak = t
        this.heistFromP = { x: ph.x, y: ph.y }
        this.heistFromShip = { x: p.x, y: p.y }
        this.sfx.explode(true)
        this.sfx.phoenixCry()
        this.bump(0.8)
        for (let i = 0; i < 14; i++) this.mote(p.x + (Math.random() - 0.5) * 16, p.y - 6 - Math.random() * 10, i % 2 ? "#ffd060" : "#fff6d2")
      }
      return
    }
    // Free: drop back to the row, then wait while the Phoenix flies off.
    const k = ease(free / AFTER.drop)
    p.x = lerp(this.heistFromShip.x, W / 2, k) + (free < AFTER.drop ? Math.sin(free * 30) * 2 * (1 - k) : 0)
    p.y = lerp(this.heistFromShip.y, ROW_Y, k)
    const fw = was - this.heistBreak
    const passed = (at: number) => fw < at && free >= at
    if (passed(AFTER.drop)) this.sfx.warning()
    if (passed(AFTER.flee)) this.sfx.phoenixDive()
    if (passed(AFTER.gone)) this.sfx.flareBurst()
    // Embers falling off the Phoenix as it goes.
    if (ph.on && Math.random() < dt * 30) this.mote(ph.x + (Math.random() - 0.5) * 30 * ph.s, ph.y + (Math.random() - 0.3) * 30 * ph.s, Math.random() < 0.5 ? "#ffb024" : "#ff5a12")
    if (free >= AFTER.end) this.startHyperdriveAfterBossDefeat()
  },

  // Whether the fire button (key, touch or pad) is down right now.
  autoFireOffHeld(this: Game): boolean {
    return this.down("Space") || this.down("KeyZ") || this.down("KeyJ") || this.touchF || this.padFire
  },

  /* Everything of the heist drawn over the scene: the hyperdrive spinning up
     round the ship, the sun's glare in the sky, the Phoenix (and the ship
     again in front of its tail feathers while it's held), the hyperdrive
     glowing in its talons once stolen, and the words. Returns false when it
     isn't world 6's end. */
  drawHeist(this: Game, ctx: CanvasRenderingContext2D): boolean {
    if (!this.heistOn()) return false
    const t = this.finaleT
    const free = this.heistFree()
    const p = this.player
    const blink = Math.floor(this.time * 8) % 2 === 0
    // The hyperdrive spinning up: rings of blue light closing in on the ship,
    // light streaking past.
    if (t >= HEIST.spin && t < HEIST.grab) {
      const k = clamp((t - HEIST.spin) / (HEIST.screech - HEIST.spin), 0, 1)
      ctx.save()
      ctx.globalCompositeOperation = "lighter"
      for (let r = 0; r < 3; r++) {
        const q = (this.time * 1.6 + r / 3) % 1
        const rad = 26 * (1 - q) + 4
        ctx.strokeStyle = `rgba(110, 220, 255, ${0.6 * q * k})`
        ctx.beginPath()
        ctx.ellipse(p.x, p.y, rad, rad * 0.6, 0, 0, Math.PI * 2)
        ctx.stroke()
      }
      for (let i = 0; i < 14; i++) {
        const x = (i * 23 + 7) % W
        const len = 4 + k * 20
        const y = ((this.time * 260 * k + i * 41) % 200) - 10
        ctx.fillStyle = `rgba(190, 240, 255, ${0.5 * k})`
        ctx.fillRect(x, Math.round(y), 1, Math.round(len))
      }
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 14)
      g.addColorStop(0, `rgba(160, 235, 255, ${0.7 * k})`)
      g.addColorStop(1, "rgba(160, 235, 255, 0)")
      ctx.fillStyle = g
      ctx.fillRect(p.x - 14, p.y - 14, 28, 28)
      ctx.restore()
    }
    // The sun's glare breaking through the sky as the Phoenix makes for it.
    if (free >= AFTER.flee - 0.4) {
      const k = clamp((free - (AFTER.flee - 0.4)) / 1, 0, 1) * (free > AFTER.end - 0.6 ? clamp((AFTER.end - free) / 0.6, 0.4, 1) : 1)
      const pulse = free >= AFTER.gone && free < AFTER.gone + 0.5 ? 1 - (free - AFTER.gone) / 0.5 : 0
      ctx.save()
      ctx.globalCompositeOperation = "lighter"
      const g = ctx.createRadialGradient(SUN.x, SUN.y, 2, SUN.x, SUN.y, 70 + pulse * 40)
      g.addColorStop(0, `rgba(255, 250, 220, ${0.9 * k})`)
      g.addColorStop(0.3, `rgba(255, 200, 90, ${0.5 * k + pulse * 0.4})`)
      g.addColorStop(1, "rgba(255, 120, 30, 0)")
      ctx.fillStyle = g
      ctx.fillRect(0, 0, W, 120)
      ctx.restore()
    }
    // The Phoenix.
    const ph = this.heistPhoenix()
    if (ph.on && this.phoenix && ph.s > 0.02) {
      const pw = this.phoenix.width
      const phh = this.phoenix.height
      ctx.save()
      ctx.translate(Math.round(ph.x), Math.round(ph.y))
      ctx.scale(ph.s, ph.s)
      // Diving in, it shows its stoop; otherwise it beats its wings.
      const diving = t < HEIST.grab
      this.drawPhoenix(ctx, -pw / 2, -phh / 2, { open: false, hurt: free >= 0 && free < 0.3 && blink, act: diving ? "attack" : "hover", k: 0, defeat: false })
      ctx.restore()
      // Held: the ship again, in front of its tail, the talons gripping it.
      if (t >= HEIST.grab && free < 0) {
        this.drawShip(ctx, p.x, p.y, false)
        ctx.fillStyle = "#ffd060"
        for (const dx of [-5, 4]) {
          ctx.fillRect(Math.round(p.x + dx), Math.round(p.y - 7), 2, 3)
          ctx.fillRect(Math.round(p.x + dx + (dx < 0 ? -1 : 2)), Math.round(p.y - 5), 1, 2)
        }
      }
      // Once stolen, the hyperdrive glows in its talons.
      if (free >= 0) this.drawHyperdriveOrb(ctx, ph.x, ph.y + 18 * ph.s, Math.max(0.35, ph.s))
    }
    // The fire trail it leaves to the sun: the way to follow.
    if (free >= AFTER.flee) {
      const from = this.heistFromP
      const k = clamp((free - AFTER.flee) / (AFTER.gone - AFTER.flee), 0, 1)
      for (let i = 0; i < 40; i++) {
        const f = (i / 40) * ease(k)
        const x = lerp(from.x, SUN.x, f) + Math.sin(f * 12 + this.time * 3) * 2
        const y = lerp(from.y - 10, SUN.y + 4, f)
        ctx.globalAlpha = 0.5 * (0.6 + 0.4 * Math.sin(i + this.time * 8))
        ctx.fillStyle = i % 3 === 0 ? "#ffd060" : "#ff6a1a"
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
      }
      ctx.globalAlpha = 1
    }
    // The words.
    if (t < HEIST.charged) {
      drawText(ctx, "DESTROYED", W / 2, 72, "#f4f4f4", "center")
      this.ink(ctx, `BOSS BONUS +${this.clearBonus}`, W / 2, 84, "#ffb000")
    } else if (t < HEIST.ready) {
      this.ink(ctx, "CORE CHARGED", W / 2, 96, "#ffd060")
      const x = W / 2 - 20
      ctx.fillStyle = "#10141c"
      ctx.fillRect(x - 1, 105, 42, 5)
      const fill = clamp(lerp(this.coreCharge, 1, ease((t - HEIST.charged) / 1)), 0, 1)
      ctx.fillStyle = fill >= 1 ? (blink ? "#fff0c0" : "#ffb030") : "#ffb030"
      ctx.fillRect(x, 106, Math.round(fill * 40), 3)
      drawText(ctx, String(Math.round(fill * 100)), x + 46, 105, "#fff0c0", "left")
    } else if (t < HEIST.spin) {
      this.ink(ctx, "HYPERDRIVE READY", W / 2, 96, "#3ee0ff")
      this.ink(ctx, "COURSE  HOME", W / 2, 108, "#f4f4f4")
    } else if (t < HEIST.screech) {
      this.ink(ctx, "HYPERDRIVE CHARGING", W / 2, 96, "#3ee0ff")
      this.ink(ctx, ".".repeat(1 + (Math.floor(this.time * 4) % 3)), W / 2, 108, "#3ee0ff")
    } else if (t < HEIST.grab + 0.3) {
      this.ink(ctx, "WARNING", W / 2, 110, blink ? "#ff4040" : "#6a2020")
    } else if (free < 0) {
      this.ink(ctx, "CAUGHT", W / 2, 120, blink ? "#ff5040" : "#ffb000")
      this.ink(ctx, "TAP FIRE TO BREAK FREE", W / 2, 132, "#f4f4f4")
      const x = W / 2 - 24
      ctx.fillStyle = "#10141c"
      ctx.fillRect(x - 1, 139, 50, 5)
      ctx.fillStyle = "#ff9030"
      ctx.fillRect(x, 140, Math.round(clamp(this.heistMeter, 0, 1) * 48), 3)
    } else if (free < AFTER.drop + 0.3) {
      this.ink(ctx, "BROKE FREE", W / 2, 110, "#7dff6a")
    } else if (free < AFTER.gone - 0.6) {
      this.ink(ctx, "WARNING", W / 2, 104, blink ? "#ff4040" : "#6a2020")
      this.ink(ctx, "HYPERDRIVE STOLEN", W / 2, 116, "#f4f4f4")
    } else if (free < AFTER.gone + 0.8) {
      this.ink(ctx, "IT FLED", W / 2, 104, "#ffb060")
      this.ink(ctx, "INTO THE SUN", W / 2, 116, "#ffd060")
    } else {
      this.ink(ctx, "NO WAY HOME", W / 2, 98, "#f4f4f4")
      this.ink(ctx, "FIND THE PHOENIX", W / 2, 110, "#ffb000")
      this.ink(ctx, "TAKE IT BACK", W / 2, 122, "#ff7040")
    }
    return true
  },

  /* No hyperdrive, so no jump: the ship flies after the Phoenix to the sun
     under its own power, along the fire trail it left. It climbs up out of
     the crater, the Magma Rift falls away behind into space, and the sun
     grows ahead, from a bright spark to a blazing wall filling the sky, the
     trail of fire leading into it and the Phoenix a glint far ahead. Then
     the heat swallows everything and the ship dives in (tickSunDive). */
  sunFlight(this: Game): boolean {
    return this.mode === "warp" && this.sunBound()
  },

  tickSunFlight(this: Game, dt: number): void {
    const was = this.warpT - dt
    const t = this.warpT
    const past = (at: number) => was < at && t >= at
    const k = ease(t / (SUN_FLY - 0.6))
    this.player.x = W / 2 + Math.sin(t * 1.1) * 4 * (1 - k)
    this.player.y = lerp(166, 78, k)
    this.vx = 0
    this.starPush = 1 + clamp((t - 1) / 2, 0, 1) * 0.35
    this.trauma = t > SUN_FLY - 1.4 ? 0.12 * clamp((t - (SUN_FLY - 1.4)) / 1.2, 0, 1) : 0
    if (past(0.05)) this.sfx.burnWhoosh()
    if (past(2.2)) this.sfx.phoenixCry()
    if (past(SUN_FLY - 1.6)) this.sfx.distantRoar()
    if (past(SUN_FLY - 0.3)) this.sfx.arrive()
    // Embers from the engines.
    if (Math.random() < dt * 24) this.mote(this.player.x + (Math.random() - 0.5) * 4, this.player.y + 7, Math.random() < 0.5 ? "#ffd060" : "#ff7a1a")
    if (this.flow === "HYPERDRIVE_START" && t >= 1) this.go("HYPERDRIVE_TRAVEL")
    if (this.flow === "HYPERDRIVE_TRAVEL" && t >= 2) this.go("DESTINATION_REVEAL")
    if (t >= SUN_FLY) this.reachArrival()
  },

  drawSunFlight(this: Game, ctx: CanvasRenderingContext2D): void {
    const t = this.warpT
    const p = this.player
    // The crater falling away: space closing in over it from the top.
    const space = clamp((t - 0.3) / 1.4, 0, 1)
    if (space > 0) {
      ctx.fillStyle = `rgba(4, 2, 8, ${space})`
      ctx.fillRect(0, 0, W, H)
      if (space < 1) {
        // The rim of the volcano sinking away below.
        ctx.fillStyle = `rgba(255, 110, 30, ${0.5 * (1 - space)})`
        ctx.fillRect(0, Math.round(H - 30 + space * 60), W, 2)
      }
      ctx.globalAlpha = space
      this.drawStars(ctx)
      ctx.globalAlpha = 1
    }
    // The sun ahead: a spark at first, growing into a blazing wall.
    const g = clamp((t - 0.8) / (SUN_FLY - 0.8), 0, 1)
    const r = 4 + g * g * 150
    const cx = W / 2
    const cy = 22 - g * g * 60
    ctx.save()
    ctx.globalCompositeOperation = "lighter"
    const halo = ctx.createRadialGradient(cx, cy, r * 0.6, cx, cy, r * 1.9 + 20)
    halo.addColorStop(0, `rgba(255, 170, 60, ${0.55 * space})`)
    halo.addColorStop(1, "rgba(255, 80, 10, 0)")
    ctx.fillStyle = halo
    ctx.fillRect(0, 0, W, H)
    ctx.restore()
    ctx.globalAlpha = space
    const disc = ctx.createRadialGradient(cx, cy + r * 0.2, 0, cx, cy, r)
    disc.addColorStop(0, "#fff8e0")
    disc.addColorStop(0.55, "#ffd070")
    disc.addColorStop(0.9, "#ff8a20")
    disc.addColorStop(1, "#e04a10")
    ctx.fillStyle = disc
    ctx.beginPath()
    ctx.arc(cx, cy, r, 0, Math.PI * 2)
    ctx.fill()
    // Loops of fire arching up off its rim, bigger as it nears.
    if (r > 20) {
      for (let i = 0; i < 6; i++) {
        const a = Math.PI * (0.18 + i * 0.13) + Math.sin(this.time * 0.5 + i) * 0.03
        const span = 0.05 + (i % 3) * 0.02
        const h = (5 + (i % 3) * 4) * (r / 60) * (0.85 + 0.15 * Math.sin(this.time * 1.3 + i))
        const ax = cx + Math.cos(a - span) * r
        const ay = cy + Math.sin(a - span) * r
        const bx = cx + Math.cos(a + span) * r
        const by = cy + Math.sin(a + span) * r
        const qx = cx + Math.cos(a) * (r + h * 2)
        const qy = cy + Math.sin(a) * (r + h * 2)
        ctx.strokeStyle = i % 2 ? "#ff7a1a" : "#ffb040"
        ctx.lineWidth = Math.max(1, r / 45)
        ctx.beginPath()
        ctx.moveTo(ax, ay)
        ctx.quadraticCurveTo(qx, qy, bx, by)
        ctx.stroke()
      }
      ctx.lineWidth = 1
    }
    ctx.globalAlpha = 1
    // The Phoenix's fire trail, from the ship up into the sun.
    if (space > 0.3) {
      const top = cy + r * 0.9
      for (let i = 0; i < 46; i++) {
        const f = ((i / 46 + t * 0.35) % 1)
        const x = lerp(p.x, cx, f) + Math.sin(f * 14 + this.time * 2) * 3 * (1 - f)
        const y = lerp(p.y - 10, top, f)
        ctx.globalAlpha = (0.35 + 0.35 * Math.sin(i * 1.7 + this.time * 6)) * space
        ctx.fillStyle = i % 3 === 0 ? "#ffd060" : "#ff6a1a"
        ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
      }
      ctx.globalAlpha = 1
      // The Phoenix, a burning glint far ahead, nearly at the sun.
      if (g < 0.75) {
        const f = 0.82 + g * 0.2
        const fx = lerp(p.x, cx, f) + Math.sin(this.time * 2) * 2
        const fy = lerp(p.y - 10, top, f)
        const flap = Math.floor(this.time * 6) % 2 === 0
        ctx.fillStyle = "#fff0b0"
        ctx.fillRect(Math.round(fx), Math.round(fy), 1, 1)
        ctx.fillStyle = "#ff8a20"
        ctx.fillRect(Math.round(fx) - 2, Math.round(fy) + (flap ? -1 : 1), 2, 1)
        ctx.fillRect(Math.round(fx) + 1, Math.round(fy) + (flap ? -1 : 1), 2, 1)
        ctx.fillRect(Math.round(fx), Math.round(fy) + 1, 1, 2)
      }
    }
    // The ship's engines burning: an orange flame behind it, not the
    // hyperdrive's blue.
    const fl = 5 + Math.sin(this.time * 30) * 1.5
    ctx.fillStyle = "#ff7a1a"
    ctx.fillRect(Math.round(p.x) - 1, Math.round(p.y) + 5, 3, Math.round(fl))
    ctx.fillStyle = "#fff0b0"
    ctx.fillRect(Math.round(p.x), Math.round(p.y) + 5, 1, Math.round(fl * 0.6))
    // The heat swallowing everything as it reaches the sun.
    const heat = clamp((t - (SUN_FLY - 1.2)) / 1.2, 0, 1)
    if (heat > 0) {
      ctx.fillStyle = `rgba(255, 210, 140, ${heat * heat * 0.95})`
      ctx.fillRect(0, 0, W, H)
    }
  },

  // The stolen hyperdrive: a blue-white orb of light, crackling.
  drawHyperdriveOrb(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, s = 1): void {
    ctx.save()
    ctx.globalCompositeOperation = "lighter"
    const r = 9 * s
    const g = ctx.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, "rgba(240, 252, 255, 0.95)")
    g.addColorStop(0.35, "rgba(120, 220, 255, 0.7)")
    g.addColorStop(1, "rgba(60, 140, 255, 0)")
    ctx.fillStyle = g
    ctx.fillRect(x - r, y - r, r * 2, r * 2)
    // Little arcs crackling off it.
    ctx.strokeStyle = "rgba(200, 245, 255, 0.8)"
    ctx.lineWidth = 1
    for (let i = 0; i < 3; i++) {
      const a = this.time * 7 + i * 2.1
      ctx.beginPath()
      ctx.moveTo(x + Math.cos(a) * 2 * s, y + Math.sin(a) * 2 * s)
      ctx.lineTo(x + Math.cos(a + 0.4) * 5 * s, y + Math.sin(a + 0.4) * 5 * s)
      ctx.lineTo(x + Math.cos(a) * 7 * s, y + Math.sin(a) * 7 * s)
      ctx.stroke()
    }
    ctx.restore()
    ctx.fillStyle = "#ffffff"
    ctx.fillRect(Math.round(x), Math.round(y), 1, 1)
  },
}

export type PhoenixHeistMethods = typeof phoenixHeistMethods
