import type { Game } from "@/game/engine"
import { drawText } from "@/game/font"
import { H, W, clamp } from "./shared"

/* The ship's arsenal on top of its guns:
   - Weapon levels. Picking up the weapon you already have levels it up, to
     3 at most: spread fans out wider and fires faster, the lance doubles up
     and then hits wider, rapid fire splits into twin streams and then fires
     faster still. Glowing pods on the ship's wings show the level. Picking
     up a different weapon switches to it at level 1. Levels 1 and 2 are
     kept until a ship is lost (which costs one level); level 3 is on a
     timer, dropping back to level 2 when it runs out, unless another of the
     same weapon tops it up.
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
// How long the blast's ring takes to sweep the screen.
const NOVA_RING = 0.7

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
    this.novaX = this.player.x
    this.novaY = this.player.y
    this.sfx.shipNova()
    this.sfx.bomb()
    this.bump(0.9)
    this.buzz([40, 30, 120])
    this.hitstop = 0.06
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
    })
    // A boss loses a chunk of its health (never its last hit: that one's
    // left to the guns, so its death plays out as it should).
    for (const e of this.enemies) {
      if (!e.alive || e.kind !== "mega" || !this.bossEntered) continue
      e.hp = Math.max(1, e.hp - Math.ceil(e.hpMax * NOVA_BOSS_BITE))
      e.hurt = 0.3
      this.burst(e.x, e.y, "#bff4ff", 14)
    }
  },

  tickArsenal(this: Game, dt: number): void {
    if (this.novaRing >= 0) {
      this.novaRing += dt
      if (this.novaRing >= NOVA_RING) this.novaRing = -1
    }
  },

  // Level 3 running out: back to level 2, kept.
  topLevelEnds(this: Game): void {
    if (this.weapon !== "spread" && this.weapon !== "lance" && this.weapon !== "rapid") {
      this.weapon = "pulse"
      this.weaponT = 0
      return
    }
    this.weaponLv = Math.max(1, Math.min(2, this.weaponLv - 1))
    this.weaponT = Number.POSITIVE_INFINITY
    this.popup(this.player.x, this.player.y - 16, `${this.weapon.toUpperCase()} ${this.weaponLv}`, "#a0a8b8")
    this.sfx.powerDown()
  },

  // A ship lost: the gun drops a level (from level 1, back to the plain gun).
  loseGunLevel(this: Game): void {
    if ((this.weapon === "spread" || this.weapon === "lance" || this.weapon === "rapid") && this.weaponLv > 1) {
      this.weaponLv -= 1
      this.weaponT = Number.POSITIVE_INFINITY
      return
    }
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

  // The Nova's blast: a ring of light sweeping out from the ship, and a flash.
  drawNova(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.novaRing < 0) return
    const k = clamp(this.novaRing / NOVA_RING, 0, 1)
    if (k < 0.25) {
      ctx.fillStyle = `rgba(220, 250, 255, ${0.6 * (1 - k / 0.25)})`
      ctx.fillRect(0, 0, W, H)
    }
    const r = 6 + k * 230
    ctx.save()
    ctx.globalCompositeOperation = "lighter"
    ctx.strokeStyle = `rgba(160, 240, 255, ${0.9 * (1 - k)})`
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(this.novaX, this.novaY, r, 0, Math.PI * 2)
    ctx.stroke()
    ctx.strokeStyle = `rgba(255, 255, 255, ${0.8 * (1 - k)})`
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(this.novaX, this.novaY, Math.max(1, r - 6), 0, Math.PI * 2)
    ctx.stroke()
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
