import type { Game } from "@/game/engine"
import { H, W, clamp, lerp } from "./shared"

// The CORE's flyby on stage 3: before the stage's first wave, the stage 5
// boss sweeps across the top of the screen, fires a few slow, clearly
// telegraphed volleys at the player, and leaves. It can't be hurt. Then the
// stage carries on as normal, and at stage 5 its warning reads IT RETURNS.

export const FLYBY_STAGE = 3
const WARN_TO = 1.3
// It glides in, crosses slowly over the player while it fires, then speeds off.
const SWEEP_FROM = 1.1
const GLIDE_TO = 2.2
const CROSS_TO = 5.7
const GONE_AT = 6.7
const VOLLEYS = [2.8, 4.0, 5.2]
const AIM = 0.6
const WAVE_AT = 7.0
const FLYBY_END = 8.2
const CORE_HALF = 52

export type FlybyState = {
  t: number
  dir: number
  fired: number
  aims: { x: number; y: number }[]
  shrug: number
  hits: number
}

const ease = (k: number) => {
  const c = clamp(k, 0, 1)
  return c * c * (3 - 2 * c)
}

export const flybyMethods = {
  // Stage 3's first wave waits for the CORE to pass.
  wantsFlyby(this: Game): boolean {
    return this.stage === FLYBY_STAGE && this.wave === "swarm" && this.wavesCleared === 0 && !this.flybyDone
  },

  startFlyby(this: Game): void {
    this.flybyDone = true
    this.coreMet = true
    this.flyby = { t: 0, dir: this.player.x > W / 2 ? 1 : -1, fired: 0, aims: [], shrug: -9, hits: 0 }
    try {
      this.sfx.warning()
    } catch {
      /* sound must not stop the flyby */
    }
    this.say(`[FLYBY] The CORE passes over stage ${this.stage}`)
  },

  // Where the CORE is: it glides in, crosses slowly over the player while it
  // fires, then speeds off the other side.
  flybyAt(this: Game, t: number): { x: number; y: number } {
    const s = this.flyby
    const dir = s?.dir ?? 1
    const off = CORE_HALF + 24
    const from = dir > 0 ? -off : W + off
    const near = dir > 0 ? 40 : W - 40
    const far = dir > 0 ? W - 40 : 40
    const to = dir > 0 ? W + off : -off
    let x: number
    if (t < GLIDE_TO) {
      const k = clamp((t - SWEEP_FROM) / (GLIDE_TO - SWEEP_FROM), 0, 1)
      x = lerp(from, near, 1 - (1 - k) * (1 - k))
    } else if (t < CROSS_TO) x = lerp(near, far, (t - GLIDE_TO) / (CROSS_TO - GLIDE_TO))
    else x = lerp(far, to, ease((t - CROSS_TO) / (GONE_AT - CROSS_TO)) ** 1.4)
    return { x, y: 44 + Math.sin(t * 1.6) * 3 }
  },

  tickFlyby(this: Game, dt: number): void {
    const s = this.flyby
    if (!s) return
    const before = s.t
    s.t += dt
    const t = s.t
    const at = this.flybyAt(t)
    if (before < SWEEP_FROM && t >= SWEEP_FROM) this.bump(0.25)
    // A low rumble while it passes overhead.
    if (t > GLIDE_TO && t < CROSS_TO) this.bump(0.03)
    // Each volley: it locks onto where the player is, a warning line shows the
    // aim, then three slow shots fan out along it, wide enough apart that a
    // small sidestep slips between them.
    VOLLEYS.forEach((when, i) => {
      if (before < when - AIM && t >= when - AIM) {
        s.aims[i] = { x: this.player.x, y: this.player.y }
        if (i === 0) this.sfx.coreOpen()
      }
      if (before < when && t >= when && this.mode === "playing") {
        const aim = s.aims[i] ?? { x: this.player.x, y: this.player.y }
        const gx = at.x
        const gy = at.y + 16
        const base = Math.atan2(aim.y - gy, aim.x - gx)
        for (const spread of [-0.3, 0, 0.3]) {
          const a = base + spread
          this.armFoe(gx, gy, Math.cos(a) * 68, Math.sin(a) * 68, 1, "plasma")
        }
        this.sfx.enemyShot()
        this.bump(0.12)
        s.fired = i + 1
      }
    })
    // It can't be hurt: player shots spark off its armour.
    for (const b of this.bullets) {
      if (!b.alive || !b.friendly) continue
      if (Math.abs(b.x - at.x) < CORE_HALF * 0.8 && Math.abs(b.y - at.y) < 16) {
        b.alive = false
        s.hits += 1
        this.burst(b.x, b.y + 2, s.hits % 2 ? "#9ee7ff" : "#f4f4f4", 3)
        if (this.time - s.shrug > 0.12) {
          s.shrug = this.time
          this.sfx.bossTap()
        }
        if (s.hits === 6) this.popup(at.x, at.y + 26, "NO EFFECT", "#9ee7ff")
      }
    }
    if (before < WAVE_AT && t >= WAVE_AT) {
      this.spawnWave()
      this.diveClock = 1.4
    }
    if (t >= FLYBY_END) this.flyby = null
  },

  // The CORE itself and its aim warnings (drawn behind the shots).
  drawFlyby(this: Game, ctx: CanvasRenderingContext2D): void {
    const s = this.flyby
    if (!s) return
    const t = s.t
    // The warning: a red pulse over the playfield.
    if (t < WARN_TO && Math.floor(t * 4) % 2 === 0) {
      ctx.fillStyle = "rgba(255, 30, 60, 0.16)"
      ctx.fillRect(0, 16, W, H - 32)
    }
    const at = this.flybyAt(t)
    if (at.x < -CORE_HALF - 20 || at.x > W + CORE_HALF + 20) return
    // Aim lines before each volley.
    VOLLEYS.forEach((when, i) => {
      const aim = s.aims[i]
      if (!aim || t < when - AIM || t >= when) return
      const gx = at.x
      const gy = at.y + 16
      const dx = aim.x - gx
      const dy = aim.y - gy
      const len = Math.hypot(dx, dy) || 1
      const blink = Math.floor(t * 14) % 2 === 0
      ctx.fillStyle = blink ? "#ff4040" : "#ff9a3a"
      for (let d = 6; d < len; d += 5) ctx.fillRect(Math.round(gx + (dx / len) * d), Math.round(gy + (dy / len) * d), 1, 2)
    })
    const firing = VOLLEYS.some((when) => t > when - AIM && t < when + 0.3)
    this.drawDreadnought(ctx, at.x, at.y, { open: firing, hurt: this.time - s.shrug < 0.05, attack: firing, gap: firing ? 1 : 0 })
  },

  // Its captions, over everything.
  drawFlybyText(this: Game, ctx: CanvasRenderingContext2D): void {
    const s = this.flyby
    if (!s) return
    const t = s.t
    if (t < WARN_TO + 0.6) {
      const blink = Math.floor(t * 8) % 2 === 0
      this.ink(ctx, "WARNING", W / 2, 78, blink ? "#ff4040" : "#6a2020")
      this.ink(ctx, "CORE APPROACHING", W / 2, 90, "#ffb000")
    }
    if (t > 5.6 && t < FLYBY_END) {
      const fade = clamp((t - 5.6) / 0.4, 0, 1) * clamp((FLYBY_END - t) / 0.4, 0, 1)
      ctx.globalAlpha = fade
      this.ink(ctx, "IT WILL BE WAITING", W / 2, 84, "#ff5a78")
      ctx.globalAlpha = 1
    }
  },
}

export type FlybyMethods = typeof flybyMethods
