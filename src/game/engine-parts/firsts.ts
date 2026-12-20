import type { Game } from "@/game/engine"
import { drawText } from "@/game/font"
import { W, clamp } from "./shared"

// Celebrating a new player's big firsts: the first stage they ever clear,
// the first weapon power-up they grab, and the first time they win back a
// second ship. Each happens once ever (remembered with the tips), with its
// own jingle, a burst of light and a big message. Play carries on underneath.
// These are methods of Game; engine.ts attaches them to Game.prototype.

export type CheerKind = "stage" | "power" | "rescue"
export type Cheer = { kind: CheerKind; title: string; sub: string; color: string; t: number; fired: number }

// How long a celebration lasts, and when its fireworks go off.
const CHEER = 2.8
const BURSTS = [0, 0.25, 0.5, 0.8, 1.1]

// What each power-up does, in a few words (the pixel font has no commas or colons).
const POWER_SAYS: Record<string, string> = {
  spread: "SPREAD SHOT - A WIDE FAN OF FIRE",
  lance: "LANCE - A PIERCING BEAM",
  rapid: "RAPID FIRE - DOUBLE THE SHOTS",
}

export const firstsMethods = {
  /* Starts the celebration for a first, if this player has never had it.
     Returns whether it started. */
  cheerFirst(this: Game, kind: CheerKind, detail = ""): boolean {
    const id = `first-${kind}`
    if (this.tipsSeen.includes(id) || this.mode === "title") return false
    this.tipsSeen.push(id)
    this.persist()
    const text =
      kind === "stage"
        ? { title: "STAGE CLEAR!", sub: "NICE SHOOTING PILOT!", color: "#ffd040" }
        : kind === "power"
          ? { title: "POWER UP!", sub: POWER_SAYS[detail] ?? "YOUR GUN GOT STRONGER", color: this.gemColor(detail as never) }
          : { title: "SHIP RESCUED!", sub: "TWO SHIPS - DOUBLE FIREPOWER", color: "#3ee0ff" }
    this.cheer = { kind, ...text, t: 0, fired: 0 }
    this.sfx.milestone()
    this.buzz([30, 40, 30, 40, 80])
    return true
  },

  tickCheer(this: Game, dt: number): void {
    const c = this.cheer
    if (!c) return
    if (this.mode === "paused") return
    c.t += dt
    // Its fireworks: across the top for a stage, round the ship otherwise.
    while (c.fired < BURSTS.length && c.t >= BURSTS[c.fired]) {
      const i = c.fired
      c.fired += 1
      if (this.reduced) continue
      if (c.kind === "stage") {
        const x = 24 + ((i * 53) % (W - 48))
        const y = 40 + ((i * 29) % 40)
        this.firework(x, y, ["#ffd040", "#ff5a78", "#3ee0ff", "#f4f4f4", "#ffb000"][i], i % 2 === 0)
      } else {
        const a = (i / BURSTS.length) * Math.PI * 2
        this.firework(this.player.x + Math.cos(a) * 18, this.player.y - 10 + Math.sin(a) * 12, i % 2 ? c.color : "#f4f4f4", false)
      }
    }
    if (c.t >= CHEER) this.cheer = null
  },

  /* The celebration on screen: rays of light turning behind the message, or
     round the ship for a power-up or a rescue; a ring of light bursting out;
     and the message, popping in big and settling, then fading away. */
  drawCheer(this: Game, ctx: CanvasRenderingContext2D): void {
    const c = this.cheer
    if (!c) return
    const t = c.t
    const fade = clamp((CHEER - t) / 0.5, 0, 1) * clamp(t / 0.08, 0, 1)
    const atShip = c.kind !== "stage"
    const cx = atShip ? this.player.x : W / 2
    const cy = atShip ? this.player.y - 2 : 104
    ctx.save()
    if (!this.reduced) {
      // Rays of light, slowly turning.
      ctx.globalCompositeOperation = "lighter"
      const rays = 12
      const reach = atShip ? 46 : 90
      for (let i = 0; i < rays; i++) {
        const a = (i / rays) * Math.PI * 2 + t * 0.6
        const w = 0.09
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, reach)
        g.addColorStop(0, hexA(c.color, 0.35 * fade))
        g.addColorStop(1, hexA(c.color, 0))
        ctx.fillStyle = g
        ctx.beginPath()
        ctx.moveTo(cx, cy)
        ctx.lineTo(cx + Math.cos(a - w) * reach, cy + Math.sin(a - w) * reach)
        ctx.lineTo(cx + Math.cos(a + w) * reach, cy + Math.sin(a + w) * reach)
        ctx.closePath()
        ctx.fill()
      }
      // A ring of light bursting out at the start.
      if (t < 0.6) {
        const k = t / 0.6
        ctx.strokeStyle = hexA("#ffffff", 0.8 * (1 - k))
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.arc(cx, cy, 6 + k * (atShip ? 40 : 80), 0, Math.PI * 2)
        ctx.stroke()
      }
      // Sparkles twinkling round the ship (or the message).
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + t * 1.6
        const r = (atShip ? 14 : 44) + Math.sin(t * 5 + i) * 4
        if (Math.sin(t * 12 + i * 2) < 0) continue
        ctx.fillStyle = hexA(i % 2 ? c.color : "#ffffff", fade)
        const x = Math.round(cx + Math.cos(a) * r)
        const y = Math.round(cy + Math.sin(a) * r * (atShip ? 0.8 : 0.35))
        ctx.fillRect(x, y - 1, 1, 3)
        ctx.fillRect(x - 1, y, 3, 1)
      }
      ctx.globalCompositeOperation = "source-over"
    }
    // The message: popping in big, then settling, with a dark outline.
    const ty = atShip ? 84 : 92
    const scale = t < 0.1 ? 3 : 2
    ctx.globalAlpha = fade
    for (const [ox, oy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
      [1, 1],
    ]) {
      drawText(ctx, c.title, W / 2 + ox, ty + oy - (scale - 2) * 3, "#000000", "center", scale)
    }
    drawText(ctx, c.title, W / 2, ty - (scale - 2) * 3, c.color, "center", scale)
    if (t > 0.35) {
      const sub = clamp((t - 0.35) / 0.2, 0, 1) * fade
      ctx.globalAlpha = sub
      for (const [ox, oy] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        drawText(ctx, c.sub, W / 2 + ox, ty + 14 + oy, "#000000", "center")
      }
      drawText(ctx, c.sub, W / 2, ty + 14, "#f4f4f4", "center")
    }
    ctx.restore()
    ctx.globalAlpha = 1
  },
}

// A colour with an alpha, from #rrggbb.
function hexA(hex: string, a: number): string {
  const n = parseInt(hex.slice(1, 7), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${clamp(a, 0, 1)})`
}

export type FirstsMethods = typeof firstsMethods
