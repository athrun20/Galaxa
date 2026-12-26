import { skinFor } from "@/game/enemy-skins"
import type { Game } from "@/game/engine"
import { type Bullet, type Enemy, H, W, type Weapon, clamp, gemMark, lerp } from "./shared"
import { TITAN_FALL, TITAN_ROAR } from "./titan"
import { drawText } from "@/game/font"
import { HOLE_X, HOLE_Y, paintBossCloud } from "@/game/worlds"

// The eight ways a pixel out, for outlines.
const OUTLINE = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
]

// A scratch picture of the ship turning red as it falls into the black hole.
let redLayer: HTMLCanvasElement | null = null

// Two scratch layers for outlining enemy shots (see the black hole world).
let shotLayer: { layer: HTMLCanvasElement; g: CanvasRenderingContext2D; dark: HTMLCanvasElement; d: CanvasRenderingContext2D } | null = null

// Drawing the playfield: enemies, the player ship, shots, gems, shields and boss death.
// These are methods of Game; engine.ts attaches them to Game.prototype.
export const drawPlayMethods = {
  // The scratch layers for outlining enemy shots, made once.
  shotLayers(this: Game): { layer: HTMLCanvasElement; g: CanvasRenderingContext2D; dark: HTMLCanvasElement; d: CanvasRenderingContext2D } | null {
    if (shotLayer) return shotLayer
    if (typeof document === "undefined") return null
    const layer = document.createElement("canvas")
    const dark = document.createElement("canvas")
    layer.width = dark.width = W
    layer.height = dark.height = H
    const g = layer.getContext("2d")
    const d = dark.getContext("2d")
    if (!g || !d) return null
    shotLayer = { layer, g, dark, d }
    return shotLayer
  },

  drawPlayWorld(this: Game, ctx: CanvasRenderingContext2D): void {
    // (The cooled crust goes under the Titan's crater and entrance.)
    this.drawTitanDrain(ctx)
    this.drawMoltenRise(ctx)
    this.drawPhoenixVeil(ctx)
    this.drawFlyby(ctx)
    this.drawBeams(ctx)
    this.drawBossDeath(ctx)
    this.drawFlare(ctx)
    this.drawDragonTell(ctx)
    this.drawRift(ctx)
    this.drawCoreFire(ctx)
    this.drawFlares(ctx)
    this.drawWind(ctx)
    this.drawSunDive(ctx)
    this.drawDust(ctx)
    this.drawDepths(ctx)
    this.drawColdLife(ctx)
    this.drawMagmaLife(ctx)
    this.drawFrozenLevi(ctx)
    this.drawLeviSea(ctx)
    this.drawLeviIce(ctx)
    this.drawFrostEnd(ctx)
    this.drawCoreGlow(ctx)
    this.drawChargeGlow(ctx)
    this.drawGravitySurge(ctx)
    this.drawShreds(ctx)
    this.drawSlings(ctx)
    this.drawBurningEnemies(ctx)
    for (const e of this.enemies) {
      if (!e.alive || e.state === "wait") continue
      const broodDrop = e.kind === "mega" && e.pattern === 3 && this.broodBirth
      if (!broodDrop && (e.y < -40 || e.y > H + 24)) continue
      if (e.kind === "dancer") {
        ctx.globalAlpha = 0.4
        ctx.fillStyle = e.tint === "red" ? "#ff4040" : "#4a74ff"
        ctx.fillRect(((e.originX + e.x) / 2) | 0, ((e.originY + e.y) / 2) | 0, 1, 1)
        ctx.globalAlpha = 1
      }
      const twin = e.kind === "mega" && e.pattern === 6
      const spr = twin ? this.twinSprite(e.hurt > 0 || this.bossFlash > 0) : e.kind === "mega" ? this.bossFrame(e) : this.spriteFor(e)
      const hop = e.kind === "dancer" ? Math.round(Math.sin(this.time * 8 + e.col * 1.4) * 2) : e.kind === "pod" ? Math.round(Math.sin(this.time * 5 + e.col) * 1) : e.kind === "mega" && !(e.pattern === 5 && this.phoenix) ? Math.round(Math.sin(this.time * 7 + e.pattern) * 1) : 0
      const scale = twin ? 4 : e.kind === "mega" && e.pattern === 5 && this.phoenix ? 1 : e.kind === "mega" ? 2 : 1
      const dw = spr.width * scale
      const dh = spr.height * scale
      let recoil = 0
      let shake = 0
      if (e.kind === "mega" && e.pattern === 7 && (this.bossAct === "cannons" || this.bossAct === "overload") && this.bossActDur > 0) {
        const fire = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
        const cannonKick = this.bossAct === "cannons" && ((fire >= 0.48 && fire < 0.54) || (fire >= 0.66 && fire < 0.72) || (fire >= 0.82 && fire < 0.88))
        const beamKick = this.bossAct === "overload" && fire >= 0.58 && fire < 0.66
        if (cannonKick || beamKick) recoil = 1
      }
      if (e.kind === "mega" && e.pattern === 7 && e.hurt > 0) shake = Math.floor(this.time * 24) % 2 === 0 ? 1 : -1
      const dx = Math.round(e.x - dw / 2) + shake
      const dy = Math.round(e.y - dh / 2) + hop - recoil
      if (e.kind === "mega" && !twin && e.pattern !== 7 && e.pattern !== 5 && e.pattern !== 4 && e.pattern !== 3 && e.pattern !== 1) {
        const kick = this.bossPose === "move" ? 3 : Math.floor(this.time * 8) % 2
        ctx.fillStyle = e.pattern === 2 || e.pattern === 5 ? "#ff6040" : e.pattern === 1 || e.pattern === 3 ? "#ffb000" : e.pattern === 4 ? "#4a74ff" : "#3ee0ff"
        ctx.fillRect(dx + dw / 2 - 2, dy + dh - 1, 2, 4 + kick)
        ctx.fillRect(dx + 4, dy + dh - 1, 2, 2 + (kick % 2))
        ctx.fillRect(dx + dw - 6, dy + dh - 1, 2, 2 + (kick % 2))
        if (this.bossWind > 0) {
          const icy = e.pattern === 4
          ctx.fillStyle = Math.floor(this.time * 16) % 2 === 0 ? (icy ? "#9ee7ff" : "#ff4040") : "#fff0a0"
          ctx.fillRect(Math.round(this.bossAimX) - 1, 148, 3, 2)
          const ex = Math.round(e.x)
          ctx.fillRect(ex - 1, dy - 3, 2, 2)
          if (icy) {
            ctx.fillStyle = "#16306a"
            ctx.fillRect(ex - 6, dy + dh, 1, 3)
            ctx.fillRect(ex + 5, dy + dh, 1, 3)
            ctx.fillStyle = "#9ee7ff"
            ctx.fillRect(ex, dy + dh, 1, 4)
            ctx.fillStyle = "#f4f4f4"
            ctx.fillRect(ex, dy + dh, 1, 1)
          }
        }
      }
      if (twin && this.twinWeapon === "lance" && this.bossWind > 0) {
        const flick = Math.floor(this.time * 16) % 2 === 0
        ctx.fillStyle = flick ? "#ff40c0" : "#2a0814"
        const ex = Math.round(e.x)
        for (let y = dy + dh; y < H - 18; y += 4) ctx.fillRect(ex, y, 1, 2)
      }
      const dragonHide =
        this.mode === "playing" &&
        e.kind === "mega" &&
        e.pattern === 5 &&
        this.bossAct === "cross" &&
        this.bossActDur > 0 &&
        (() => {
          const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
          return k >= 0.16 && k < 0.32
        })()
      const aim = 0
      const face = 1
      const titanFight = e.kind === "mega" && e.pattern === 7 && this.stage === 30
      const titanEntrance = titanFight && !this.eruptPlayed
      if (!dragonHide && !titanEntrance) {
        if (titanFight) {
          const look = Math.round(clamp((this.player.x - e.x) / 28, -1, 1))
          this.drawTitanBody(ctx, e.x, 30, {
            look,
            face: 1,
            open: e.open,
            // Only the first moment of each hit flashes, so steady fire doesn't strobe.
            hurt: e.hurt > 0.15 || this.bossFlash > 0,
            attack: this.bossPose === "attack" || this.bossWind > 0 || this.titanRoar > 0,
            crust: 160,
          })
        } else if (e.kind === "mega" && e.pattern === 7 && this.stage === 5 && this.vwArrive >= 0) {
          this.drawVoidwingArrive(ctx, e)
        } else if (e.kind === "mega" && e.pattern === 7 && this.stage === 5) {
          this.drawDreadnought(ctx, e.x, e.y, {
            open: e.open,
            hurt: e.hurt > 0 || this.bossFlash > 0,
            attack: this.bossPose === "attack" || this.bossWind > 0,
            gap: this.coreGap,
            wear: this.voidwingWear(e),
            bay: this.bossAct === "bay" ? clamp((this.time - this.vwBayAt) / 0.3, 0, 1) * clamp(this.bossActT / 0.4, 0, 1) : 0,
          })
        } else if (e.kind === "mega" && e.pattern === 1 && this.stage === 10) {
          const born = this.voidBirth
          if (born) {
            const s = clamp(this.voidScale, 0.16, 1)
            const ox = Math.round(e.x)
            const oy = Math.round(e.y)
            ctx.save()
            ctx.imageSmoothingEnabled = false
            ctx.translate(ox, oy)
            ctx.scale(s, s)
            ctx.translate(-ox, -oy)
            this.drawVoid(ctx, e.x, e.y, false, e.hurt > 0 || this.bossFlash > 0, false, true)
            ctx.restore()
          } else {
            this.drawVoid(ctx, e.x, e.y, e.open, e.hurt > 0.14 || this.bossFlash > 0, this.bossPose === "attack" || this.bossWind > 0, false, this.voidWear(e))
            if (this.vdWake >= 0) this.drawVoidWake(ctx, e)
          }
        } else if (e.kind === "mega" && e.pattern === 6 && this.ccArrive >= 0) {
          this.drawCloneArrive(ctx, e)
        } else if (e.kind === "mega" && e.pattern === 6) {
          this.drawCloneBeam(ctx)
          this.drawEvilClone(ctx, e.x, e.y, e.hurt > 0.12 || this.bossFlash > 0, this.bossPose === "attack" || this.bossWind > 0, e.diveSide, this.cloneWear(e))
        } else if (e.kind === "mega" && e.pattern === 3 && this.broodBirth) {
          this.drawBroodArrive(ctx, e)
        } else if (e.kind === "mega" && e.pattern === 3) {
          this.drawBroodQueen(ctx, e.x, e.y, e.open, e.hurt > 0.14 || this.bossFlash > 0, this.bossPose === "attack" || this.bossWind > 0, this.broodWear(e))
        } else if (e.kind === "mega" && e.pattern === 4 && this.leviLocked()) {
          /* still in the ice (drawn under the swarm, levithaw.ts) */
        } else if (e.kind === "mega" && e.pattern === 4) {
          const ratio = e.hpMax > 0 ? e.hp / e.hpMax : 1
          const flags = {
            // Only the first moment of each hit flashes, so steady fire doesn't strobe.
            hurt: e.hurt > 0.15 || this.bossFlash > 0,
            open: e.open,
            jaw: this.bossPose === "attack" || this.bossWind > 0,
            cracks: ratio <= 0.3,
            shatter: 0,
          }
          // (Under the ice, it's drawn dimmed: leviice.ts.)
          if (!this.drawLeviSubmerged(ctx, e, flags)) this.drawLeviathan(ctx, e.x, e.y, flags)
        } else if (e.kind === "mega" && e.pattern === 5 && this.phoenix) {
          const k = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 0
          const pw = this.phoenix.width
          const ph = this.phoenix.height
          if (this.phoenixArrive >= 0) this.drawPhoenixArrive(ctx, e)
          else if (this.phoenixRebirth >= 0) this.drawPhoenixRebirth(ctx, e)
          // Only the first moment of each hit flashes, so steady fire doesn't strobe.
          else {
            const pose = { open: e.open, hurt: this.time - this.phoenixHitAt < 0.025, act: this.bossAct, k, defeat: false }
            const draw = () => this.drawPhoenix(ctx, Math.round(e.x - pw / 2), Math.round(e.y - ph / 2), pose)
            // Plunging into the sun, it is cut off at the surface.
            if (this.bossAct === "plunge" && this.envId === "sun") this.drawPhoenixSunken(ctx, draw)
            else {
              draw()
              // The hyperdrive it stole, glowing in its talons.
              if (this.isFinalStage() && this.bossAct !== "swoop" && !this.reduced) this.drawHyperdriveOrb(ctx, e.x, e.y + 16 + this.phoenixFlap().bob, 0.55)
            }
          }
        } else if (e.kind === "mega" && e.pattern === 5) this.stampFacing(ctx, spr, dx, dy, dw, dh, face, aim)
        else {
          // (A wisp fading as it blinks out: enemytricks.ts.)
          const fade = e.kind === "mega" ? 1 : this.trickAlpha(e)
          if (fade < 1) ctx.globalAlpha = fade
          if (fade > 0) this.stamp(ctx, spr, dx, dy, dw, dh)
          ctx.globalAlpha = 1
        }
      } else {
        ctx.fillStyle = Math.floor(this.time * 12) % 2 === 0 ? "#fff6d2" : "#ff6a18"
        ctx.fillRect(Math.round(e.x) - 8, 12, 16, 3)
      }
      if (e.kind === "mega" && e.pattern === 5 && !dragonHide) {
        if (e.hurt > 0) {
          ctx.fillStyle = "#fff6d2"
          ctx.fillRect(Math.round(e.x) + face * 10, Math.round(e.y) - 4, 1, 1)
          ctx.fillRect(Math.round(e.x) - face * 8, Math.round(e.y) + 2, 1, 1)
        }
      }
      if (e.kind === "mega" && e.pattern === 7 && this.stage !== 30 && this.stage !== 5) {
        const fire = this.bossActDur > 0 ? clamp(1 - this.bossActT / this.bossActDur, 0, 1) : 0
        const hurtKick = e.hurt > 0 ? 1 : 0
        const leftKick = (this.bossAct === "cannons" && fire >= 0.5 && fire < 0.58 ? 2 : 0) + hurtKick
        const rightKick = (this.bossAct === "cannons" && fire >= 0.62 && fire < 0.7 ? 2 : 0) + hurtKick
        const muzzle = (x: number, kick: number, hot: boolean) => {
          ctx.fillStyle = hot ? "#fff6d2" : "#ff5a12"
          ctx.fillRect(x, dy + 18 + kick, 2, 2)
          if (hot) {
            ctx.fillStyle = "#ffb024"
            ctx.fillRect(x, dy + 20 + kick, 2, 2)
          }
        }
        const leftHot = this.bossAct === "cannons" && fire >= 0.5 && fire < 0.68
        const rightHot = this.bossAct === "cannons" && fire >= 0.62 && fire < 0.78
        muzzle(dx + 4, leftKick, leftHot)
        muzzle(dx + dw - 8, rightKick, rightHot)
        const jets = [6, 11, 16, 20, 25, 30]
        const thrust = this.bossPose === "move" ? 3 : this.bossPose === "attack" ? 2 : 1
        for (let i = 0; i < jets.length; i++) {
          const col = jets[i] ?? 0
          const flick = Math.floor(this.time * 12 + i * 1.7) % 3
          const len = thrust + (flick === 0 ? 1 : 0)
          ctx.fillStyle = flick === 0 ? "#fff6d2" : flick === 1 ? "#ffb024" : "#ff5a12"
          ctx.fillRect(dx + col * 2, dy + dh - 4, 2, len)
        }
        if (this.coreGap > 0.04) {
          const slide = Math.round(this.coreGap * 7)
          const coreW = 2 + Math.round(this.coreGap * 6)
          ctx.fillStyle = this.coreGap > 0.55 ? "#fff6d2" : "#ffb024"
          ctx.fillRect(Math.round(e.x) - (coreW >> 1), Math.round(e.y) - 2, coreW, 4)
          ctx.fillStyle = "#ff5a12"
          ctx.fillRect(Math.round(e.x) - (coreW >> 1) - 1, Math.round(e.y) - 1, 1, 2)
          ctx.fillRect(Math.round(e.x) + (coreW >> 1), Math.round(e.y) - 1, 1, 2)
          if (this.coreGap < 0.45) {
            ctx.fillStyle = "#fff6d2"
            ctx.fillRect(Math.round(e.x) - 6, Math.round(e.y) - 3, 1, 1)
            ctx.fillRect(Math.round(e.x) + 5, Math.round(e.y) + 2, 1, 1)
          }
          ctx.fillStyle = "#3e3854"
          ctx.fillRect(Math.round(e.x) - 8 - slide, Math.round(e.y) - 3, 4, 4)
          ctx.fillRect(Math.round(e.x) + 4 + slide, Math.round(e.y) - 3, 4, 4)
          ctx.fillStyle = "#dcd6ea"
          ctx.fillRect(Math.round(e.x) - 8 - slide, Math.round(e.y) - 3, 4, 1)
          ctx.fillRect(Math.round(e.x) + 4 + slide, Math.round(e.y) - 3, 4, 1)
        }
        if (this.bossAct === "overload" && this.bossWind > 0 && !e.open) {
          const pulse = Math.floor(this.time * 12) % 2 === 0
          const w = pulse ? 8 : 4
          ctx.fillStyle = pulse ? "#fff6d2" : "#ff5a12"
          ctx.fillRect(Math.round(e.x) - (w >> 1), Math.round(e.y) - 2, w, 3)
        }
        if (e.hurt > 0) {
          const spit = Math.floor(this.time * 20) % 2
          ctx.fillStyle = "#f4f4f4"
          ctx.fillRect(dx + 12 + spit, dy + 4, 1, 1)
          ctx.fillRect(dx + dw - 14 - spit, dy + 6, 1, 1)
          ctx.fillStyle = "#ffb024"
          ctx.fillRect(Math.round(e.x) + 3, dy + 3 + spit, 1, 1)
          ctx.fillRect(Math.round(e.x) - 4, dy + 7, 1, 1)
        }
        if (e.hp <= 6) {
          ctx.fillStyle = "#0c0a14"
          ctx.fillRect(dx + 18, dy + 6, 1, 3)
          ctx.fillRect(dx + dw - 20, dy + 6, 1, 3)
        }
        if (e.hp <= 3) {
          const flick = Math.floor(this.time * 10) % 2 === 0
          ctx.fillStyle = flick ? "#fff6d2" : "#ff5a12"
          ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 1, 3, 2)
          if (flick) ctx.fillRect(dx + 8, dy + 3, 1, 1)
        }
        if (this.bossAct === "drones" && fire > 0.28 && fire < 0.55) {
          ctx.fillStyle = "#ffb024"
          ctx.fillRect(dx + 14, dy + dh - 6, 3, 2)
          ctx.fillRect(dx + dw - 18, dy + dh - 6, 3, 2)
        }
      }
      if (twin && this.bossWind > 0) {
        const flick = Math.floor(this.time * 16) % 2 === 0
        ctx.fillStyle = flick ? "#fff6d0" : "#ff2a6a"
        ctx.fillRect(Math.round(e.x) - 1, dy + dh - 2, 2, 2)
      }
      if (twin && e.hurt > 0) {
        ctx.fillStyle = "#fff6d0"
        ctx.fillRect(dx + 4, dy + 6, 2, 1)
        ctx.fillRect(dx + dw - 6, dy + 6, 2, 1)
      }
      if (this.envId === "war" && e.kind !== "mega" && e.kind !== "dancer" && this.stage >= 12) {
        const low = this.stage >= 14
        ctx.fillStyle = low ? "#ff8040" : "#ffb060"
        ctx.fillRect(dx + 2, dy - 2, 1, 1)
        if (low) ctx.fillRect(dx + dw - 3, dy - 3, 1, 1)
        if (this.stage >= 13 && Math.floor(this.time * 8 + e.id) % 5 === 0) {
          ctx.fillStyle = "#ffd080"
          ctx.fillRect(dx + (dw >> 1), dy - 4, 1, 1)
        }
      }
      if (e.hurt > 0 && e.kind !== "mega") {
        ctx.fillStyle = "#f4f4f4"
        ctx.fillRect(dx + 2, dy + 2, 2, 1)
        ctx.fillRect(dx + dw - 4, dy + 3, 2, 1)
      }
      if (e.kind === "mega" && e.pattern === 4 && e.hurt > 0) {
        ctx.fillStyle = "#f4f4f4"
        ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y) - 2, 2, 1)
        ctx.fillStyle = "#9ee7ff"
        ctx.fillRect(Math.round(e.x) - 3, Math.round(e.y), 1, 1)
        ctx.fillRect(Math.round(e.x) + 2, Math.round(e.y) + 1, 1, 1)
      }
      if (e.kind === "mega" && e.open && e.pattern === 5) {
        ctx.fillStyle = "#fff6d2"
        ctx.fillRect(Math.round(e.x) - 3, Math.round(e.y) - 1, 6, 3)
        ctx.fillStyle = "#ff5a12"
        ctx.fillRect(Math.round(e.x) - 5, Math.round(e.y), 2, 2)
        ctx.fillRect(Math.round(e.x) + 3, Math.round(e.y), 2, 2)
      } else if (e.kind === "mega" && e.open && e.pattern !== 7 && e.pattern !== 4 && e.pattern !== 3 && e.pattern !== 6 && e.pattern !== 1) {
        ctx.fillStyle = e.pattern === 6 ? "#ff40c0" : "#fff0a0"
        ctx.fillRect(Math.round(e.x) - 2, Math.round(e.y) - 1, 4, 2)
      }
      if (e.kind === "mega" && e.hpMax > 1) {
        const bw = Math.min(48, e.hpMax * 4)
        const x0 = Math.round(e.x - bw / 2)
        const queenTop = Math.max(22, Math.round(e.y - 18))
        const y0 = e.pattern === 3 ? Math.max(16, queenTop - 4) : e.pattern === 5 && this.phoenix ? 16 : e.pattern === 4 || e.pattern === 6 || e.pattern === 1 || (e.pattern === 7 && (this.stage === 30 || this.stage === 5)) ? 18 : dy - 5
        ctx.fillStyle = "#301018"
        ctx.fillRect(x0, y0, bw, 3)
        ctx.fillStyle =
          e.pattern === 6
            ? e.hp <= 2
              ? "#ff1830"
              : e.open
                ? "#ff80c0"
                : "#ff4060"
            : e.hp <= 2
              ? "#ff4040"
              : e.open
                ? "#fff0a0"
                : e.pattern === 5
              ? "#ff5a12"
            : e.pattern === 1
                  ? "#f8c820"
                  : e.pattern === 2
                    ? "#ff4040"
                    : e.pattern === 3
                      ? "#3ec8b0"
                      : "#3ee0ff"
        const finalPhoenix = e.pattern === 5 && this.isFinalStage()
        if (finalPhoenix && (this.phoenixReborn || this.phoenixRebirth >= 0)) ctx.fillStyle = this.phoenixLastStand && Math.sin(this.time * 12) > 0 ? "#fff6d2" : "#ffd24a"
        const fill = finalPhoenix ? this.phoenixBarFill(e) : e.hp / e.hpMax
        ctx.fillRect(x0, y0, Math.max(0, Math.round(bw * fill)), 3)
        if (finalPhoenix) this.drawPhoenixLifeIcon(ctx, x0 + bw + 3, y0 + 1)
      }
      if (e.holding) {
        this.stamp(ctx, this.sprites.player, Math.round(e.x - 4), Math.round(e.y + 5), 8, 5)
      }
    }
    this.drawGlazeBeam(ctx)
    // Leviathan warnings are drawn over the dragon so they are never hidden by it.
    this.drawFrostAim(ctx)
    this.drawTitanAttacks(ctx)
    this.drawPhoenixAttacks(ctx)
    this.drawPhoenixPlumes(ctx)
    this.drawRingGates(ctx)
    this.drawFrostBreath(ctx)
    this.drawWingBeam(ctx)
    this.drawVoidwingAttacks(ctx)
    this.drawVoidAttacks(ctx)
    this.drawBroodAttacks(ctx)
    this.drawSlime(ctx)
    this.drawCloneAttacks(ctx)
    this.drawEvents(ctx)
    this.drawLeviArrive(ctx)
    this.drawThawFx(ctx)
    this.drawIceChunks(ctx)
    this.drawTitanForge(ctx)
    if (this.stage === 20 && this.envId === "grave" && this.wave === "boss") {
      const mega = this.enemies.find((e) => e.alive && e.kind === "mega")
      if (mega) paintBossCloud(ctx, this.time, mega.x, mega.y)
    }
    // Each shot, drawn onto `ctx`.
    const drawOne = (ctx: CanvasRenderingContext2D, b: Bullet): void => {
      if (b.friendly) {
        if (b.pierce) {
          // (A level 3 lance is a wider beam.)
          if (b.wide > 0) this.shot(ctx, (b.x - 2) | 0, (b.y - 8) | 0, 5, 16, "#1a8ab0")
          this.shot(ctx, (b.x - 1) | 0, (b.y - 7) | 0, 3, 14, "#3ee0ff")
          ctx.fillStyle = "#f4f4f4"
          ctx.fillRect(b.x | 0, (b.y - 6) | 0, 1, 12)
        } else if (b.style === "spread") {
          this.shot(ctx, (b.x - 1) | 0, (b.y - 2) | 0, 2, 4, "#f8c820")
        } else if (b.style === "rapid") {
          this.shot(ctx, (b.x - 1) | 0, (b.y - 2) | 0, 2, 4, "#ff4040")
          ctx.fillStyle = "#fff0a0"
          ctx.fillRect(b.x | 0, (b.y - 1) | 0, 1, 2)
        } else {
          this.shot(ctx, (b.x | 0) - 1, (b.y - 5) | 0, 2, 6, "#3ee0ff")
          ctx.fillStyle = "#f4f4f4"
          ctx.fillRect(b.x | 0, (b.y - 4) | 0, 1, 4)
        }
      } else if (b.style === "ice") {
        this.drawIceGlow(ctx, b, 4)
        this.drawIceShard(ctx, b.x, b.y, b.vx)
      } else if (b.style === "shard") {
        this.drawIceGlow(ctx, b, 4)
        this.drawCrystalShard(ctx, b)
      } else if (b.style === "glacier") {
        this.drawIceGlow(ctx, b, 6)
        this.drawGlacierSpike(ctx, b)
      } else if (b.style === "surge") {
        this.drawSurge(ctx, b)
      } else if (b.style === "lance") {
        const twinShot = this.wave === "boss" && this.bossPattern === 6
        this.shot(ctx, (b.x - 1) | 0, b.y | 0, 3, 10, twinShot ? "#ff2a6a" : "#3ee0ff")
        ctx.fillStyle = twinShot ? "#fff6d0" : "#f4f4f4"
        ctx.fillRect(b.x | 0, b.y | 0, 1, 8)
      } else if (b.style === "spread") {
        const twinShot = this.wave === "boss" && this.bossPattern === 6
        this.shot(ctx, (b.x - 1) | 0, b.y | 0, 2, 3, twinShot ? "#ff2a6a" : "#f8c820")
      } else if (b.style === "rapid") {
        const twinShot = this.wave === "boss" && this.bossPattern === 6
        this.shot(ctx, b.x | 0, b.y | 0, 2, 3, twinShot ? "#6a1028" : "#ff4040")
        if (twinShot) {
          ctx.fillStyle = "#ff40c0"
          ctx.fillRect(b.x | 0, b.y | 0, 1, 2)
        }
      } else if (b.style === "overload") {
        this.shot(ctx, (b.x - 2) | 0, (b.y - 8) | 0, 5, 16, "#ff4a10")
        ctx.fillStyle = "#fff6d2"
        ctx.fillRect((b.x - 1) | 0, (b.y - 7) | 0, 3, 10)
        ctx.fillStyle = "#ffb024"
        ctx.fillRect(b.x | 0, (b.y - 4) | 0, 1, 8)
      } else if (b.style === "orb" && this.wave === "boss" && this.bossPattern === 5) {
        this.drawSolarBolt(ctx, b.x, b.y, b.vx, b.vy)
      } else if (b.style === "quill") {
        if (this.isFinalStage()) this.drawQuillGlow(ctx, b)
        this.drawQuill(ctx, b.x, b.y, b.vx, b.vy)
      } else if (b.style === "ring") {
        this.drawSolarRing(ctx, b)
      } else if (b.style === "orb" && this.stage === 10 && this.wave === "boss") {
        this.drawVoidOrb(ctx, b)
      } else if (b.style === "orb") {
        // A round ball of fire: dark rim, orange, a yellow heart, a white spark.
        const ox = b.x | 0
        const oy = b.y | 0
        ctx.fillStyle = "#1a0c08"
        ctx.fillRect(ox - 1, oy - 3, 3, 7)
        ctx.fillRect(ox - 2, oy - 2, 5, 5)
        ctx.fillRect(ox - 3, oy - 1, 7, 3)
        ctx.fillStyle = "#ff5a12"
        ctx.fillRect(ox - 1, oy - 2, 3, 5)
        ctx.fillRect(ox - 2, oy - 1, 5, 3)
        ctx.fillStyle = "#ffb024"
        ctx.fillRect(ox - 1, oy - 1, 2, 2)
        ctx.fillRect(ox, oy, 1, 1)
        ctx.fillStyle = "#fff6d2"
        ctx.fillRect(ox - 1, oy - 1, 1, 1)
      } else if (b.style === "magma" && this.bossPattern === 7 && this.stage === 30 && this.wave === "boss") {
        this.drawTitanOrb(ctx, b)
      } else if (b.style === "magma" && this.isFinalStage() && this.wave === "boss") {
        this.drawPhoenixEmber(ctx, b)
      } else if (b.style === "magma") {
        // A drop of lava: round at the front, tapering to a tail behind.
        const mx = b.x | 0
        const my = b.y | 0
        ctx.fillStyle = "#1a0c08"
        ctx.fillRect(mx - 1, my - 4, 3, 7)
        ctx.fillRect(mx - 2, my - 1, 5, 3)
        ctx.fillStyle = "#ff4a10"
        ctx.fillRect(mx, my - 4, 1, 2)
        ctx.fillRect(mx - 1, my - 2, 3, 4)
        ctx.fillStyle = "#ffb024"
        ctx.fillRect(mx, my - 1, 1, 2)
        ctx.fillStyle = "#fff6d2"
        ctx.fillRect(mx, my, 1, 1)
      } else if (b.style === "meteor" && b.wide > 0 && this.stage === 10) {
        this.drawVoidRock(ctx, b)
      } else if (b.style === "meteor") {
        this.drawMeteor(ctx, b.x, b.y, b.vx, b.vy)
      } else if (b.style === "plasma") {
        ctx.fillStyle = "#ff7a18"
        ctx.fillRect((b.x - 1) | 0, (b.y - 6) | 0, 2, 3)
        this.shot(ctx, (b.x - 1) | 0, (b.y - 3) | 0, 3, 6, "#ff5a12")
        ctx.fillStyle = "#fff6d2"
        ctx.fillRect(b.x | 0, (b.y - 2) | 0, 1, 4)
      } else if (b.style === "hunter") {
        const len = Math.hypot(b.vx, b.vy) || 1
        const tx = Math.round((-b.vx / len) * 5)
        const ty = Math.round((-b.vy / len) * 5)
        ctx.fillStyle = "#6a5848"
        ctx.fillRect((b.x + tx) | 0, (b.y + ty) | 0, 2, 2)
        ctx.fillStyle = "#ff7a18"
        ctx.fillRect((b.x + (tx >> 1)) | 0, (b.y + (ty >> 1)) | 0, 2, 2)
        this.shot(ctx, (b.x - 1) | 0, (b.y - 2) | 0, 3, 5, "#ff5a12")
        ctx.fillStyle = "#fff6d2"
        ctx.fillRect(b.x | 0, (b.y - 1) | 0, 1, 2)
      } else if (b.style === "mine") {
        this.drawMine(ctx, b)
      } else if (b.style === "cinder") {
        this.drawEmber(ctx, b)
      } else if (b.style === "egg") {
        this.drawEgg(ctx, b)
      } else if (b.style === "acid") {
        const px = b.x | 0
        const py = b.y | 0
        const len = Math.hypot(b.vx, b.vy) || 1
        const ux = b.vx / len
        const uy = b.vy / len
        const wob = Math.floor(this.time * 9 + px) % 3
        ctx.fillStyle = "#0e2808"
        ctx.fillRect(px - 2, py - 1 + (wob === 0 ? 1 : 0), 5, 3)
        ctx.fillRect(px - 1, py - 2, 3, 5)
        ctx.fillRect(px - 3, py, 1, 2)
        ctx.fillRect(px + 3, py + (wob === 2 ? 1 : 0), 1, 2)
        ctx.fillStyle = "#5aaa20"
        ctx.fillRect(px - 1, py - 1, 3, 3)
        ctx.fillStyle = "#c6ff48"
        ctx.fillRect(px, py, 2, 1)
        ctx.fillStyle = "#f4ffb0"
        if (wob !== 1) ctx.fillRect(px + (wob === 0 ? -1 : 1), py - 1, 1, 1)
        ctx.fillStyle = "#2f6414"
        for (let i = 1; i <= 4; i++) ctx.fillRect(Math.round(px - ux * i * 3), Math.round(py - uy * i * 3), i > 2 ? 1 : 2, i === 4 ? 1 : 2)
      } else if (b.style === "stinger") {
        const len = Math.hypot(b.vx, b.vy) || 1
        const ux = b.vx / len
        const uy = b.vy / len
        const px = b.x | 0
        const py = b.y | 0
        const at = (s: number) => [px + Math.round(ux * s), py + Math.round(uy * s)] as const
        const tail = at(-4)
        const mid = at(-1)
        const tip = at(3)
        ctx.fillStyle = "#401050"
        ctx.fillRect(tail[0], tail[1], 1, 1)
        ctx.fillStyle = "#1a0624"
        ctx.fillRect(mid[0] - 1, mid[1], 3, 2)
        ctx.fillStyle = "#8a18a8"
        ctx.fillRect(px, py, 2, 2)
        ctx.fillStyle = "#ff70e0"
        ctx.fillRect(tip[0], tip[1], 1, 2)
        ctx.fillStyle = "#ffd0f4"
        ctx.fillRect(tip[0], tip[1] + 1, 1, 1)
        ctx.fillStyle = "#ff78e4"
        ctx.fillRect(tail[0] - Math.round(ux), tail[1] - Math.round(uy), 1, 1)
      } else if (b.style === "drone") {
        const px = b.x | 0
        const py = b.y | 0
        const flap = Math.round(Math.sin(this.time * 22 + px) * 2)
        const dive = b.hunt <= 0
        ctx.fillStyle = "#100814"
        ctx.fillRect(px - 5, py + flap, 4, 1)
        ctx.fillRect(px + 2, py - flap, 4, 1)
        ctx.fillRect(px - 3, py - flap, 2, 1)
        ctx.fillRect(px + 2, py + flap, 2, 1)
        ctx.fillStyle = dive ? "#ff78e4" : "#7ee8d8"
        ctx.fillRect(px - 4, py + flap, 1, 1)
        ctx.fillRect(px + 4, py - flap, 1, 1)
        ctx.fillStyle = "#241430"
        ctx.fillRect(px - 1, py - 1, 3, 4)
        ctx.fillStyle = "#4a2870"
        ctx.fillRect(px, py, 2, 2)
        ctx.fillStyle = "#d8fff6"
        ctx.fillRect(px, py, 1, 1)
        ctx.fillRect(px + 1, py + 1, 1, 1)
        ctx.fillStyle = "#3ec8b0"
        ctx.fillRect(px, py + 2, 2, 1)
      } else if (this.wave === "boss" && this.bossPattern === 6 && b.style === "pulse") {
        this.shot(ctx, (b.x - 1) | 0, b.y | 0, 2, 5, "#ff2a6a")
        ctx.fillStyle = "#fff6d0"
        ctx.fillRect(b.x | 0, (b.y + 1) | 0, 1, 2)
      } else {
        // The plain enemy shot: a small red bolt with a hot tip.
        this.shot(ctx, (b.x - 1) | 0, (b.y - 2) | 0, 2, 4, "#ff4040")
        ctx.fillStyle = "#fff0a0"
        ctx.fillRect((b.x - 1) | 0, (b.y - 2) | 0, 1, 1)
      }
    }
    // Over the black hole's bright disk, enemy shots that have no dark edge of
    // their own (orbs, rocks and the like) get one, so they always stand out
    // (drawn on their own layer first, then its dark silhouette laid down a
    // pixel out on every side). Plain bolts already have a dark edge.
    const outlined = this.envId === "rocks" ? this.shotLayers() : null
    const edged = (b: Bullet) => b.style === "pulse" || b.style === "spread" || b.style === "rapid" || b.style === "lance"
    for (const b of this.bullets) {
      if (!b.alive) continue
      if (outlined && !b.friendly && !edged(b)) continue
      drawOne(ctx, b)
    }
    if (outlined) {
      const { layer, g, dark, d } = outlined
      g.clearRect(0, 0, W, H)
      let any = false
      for (const b of this.bullets) {
        if (!b.alive || b.friendly || edged(b)) continue
        drawOne(g, b)
        any = true
      }
      if (any) {
        d.clearRect(0, 0, W, H)
        d.drawImage(layer, 0, 0)
        d.globalCompositeOperation = "source-in"
        d.fillStyle = "#07020c"
        d.fillRect(0, 0, W, H)
        d.globalCompositeOperation = "source-over"
        for (const [ox, oy] of OUTLINE) ctx.drawImage(dark, ox, oy)
        ctx.drawImage(layer, 0, 0)
      }
    }
    if (this.rescue?.alive) {
      this.stamp(ctx, this.sprites.player, Math.round(this.rescue.x - 4), Math.round(this.rescue.y - 3), 8, 6)
    }
    this.drawTricks(ctx)
    this.drawNova(ctx)
    this.drawGem(ctx)
    this.drawCoolant(ctx)
    this.drawTractor(ctx)
    // Flying to the sun after the Phoenix: over the whole scene, under the ship.
    if (this.sunFlight()) this.drawSunFlight(ctx)
    if (this.mode === "capture") {
      const boss = this.enemies.find((e) => e.id === this.captureId)
      if (boss) {
        const k = Math.min(1, this.captureT / 0.9)
        const ee = k * k
        this.drawShip(ctx, lerp(this.captureFromX, boss.x, ee), lerp(this.captureFromY, boss.y + 6, ee), false, "pulse")
      }
    } else if (this.mode !== "victory" && this.player.alive && (this.mode === "ready" || this.mode === "warp" || this.mode === "arrive" || this.player.invuln <= 0 || Math.floor(this.time * 16) % 2 === 0)) {
      let sx = this.player.x
      let sy = this.player.y
      if (this.mode === "warp" && !this.landing && !this.descent && !this.sunFlight() && this.warpT > 1.75 && this.warpT < 3.45) {
        const k = (this.warpT - 1.75) / 1.7
        sx += Math.sin(this.time * 64) * k
        sy += Math.cos(this.time * 51) * k * 0.5
      }
      this.drawShip(ctx, sx, sy, this.player.dual, this.weapon)
      // Glowing wing pods for the gun's level (arsenal.ts).
      if (this.mode === "playing" || this.mode === "ready") this.drawGunPods(ctx, sx, sy)
    }
    if (this.player.alive && this.mode !== "capture" && this.mode !== "victory") this.drawShield(ctx, this.player.x, this.player.y)
    this.drawPhoenixBreath(ctx)
    for (const p of this.particles) {
      if (!p.alive) continue
      if (p.kind === "shell") {
        ctx.globalAlpha = 1
        ctx.fillStyle = p.morph ? "#ffb000" : "#f4f4f4"
        ctx.fillRect(p.x | 0, p.y | 0, 1, p.big ? 3 : 2)
        ctx.fillStyle = p.burst
        ctx.fillRect(p.x | 0, (p.y + 2) | 0, 1, 1)
        continue
      }
      if (p.kind === "mote") {
        const settled = Math.hypot(p.tx - p.x, p.ty - p.y) < 1.2
        if (settled && this.prize && this.finaleT - this.prize.at > 1.15) continue
        ctx.globalAlpha = 1
        ctx.fillStyle = p.color
        const s = p.big ? 2 : 1
        ctx.fillRect(p.x | 0, p.y | 0, s, s)
        continue
      }
      ctx.globalAlpha = Math.max(0, p.life / p.max)
      ctx.fillStyle = p.color
      ctx.fillRect(p.x | 0, p.y | 0, 1, 1)
      if (p.kind === "spark") {
        ctx.globalAlpha *= 0.7
        ctx.fillRect(((p.x + p.px) / 2) | 0, ((p.y + p.py) / 2) | 0, 1, 1)
      }
    }
    ctx.globalAlpha = 1
    for (const p of this.popups) {
      if (!p.alive) continue
      ctx.globalAlpha = Math.min(1, p.life * 2)
      drawText(ctx, p.text, p.x, p.y, p.color, "center")
    }
    ctx.globalAlpha = 1
    this.drawPrize(ctx)
  },

  drawPrize(this: Game, ctx: CanvasRenderingContext2D): void {
    const prize = this.prize
    if (!prize || this.mode !== "finale") return
    const age = this.finaleT - prize.at
    if (age < 0.85) return
    const k = clamp((age - 0.85) / 0.3, 0, 1)
    ctx.globalAlpha = k
    if (prize.kind === "ship") {
      const spr = this.sprites.player
      ctx.drawImage(
        spr,
        Math.round(prize.x - spr.width),
        Math.round(prize.y - spr.height + Math.sin(this.time * 3)),
        spr.width * 2,
        spr.height * 2,
      )
    } else {
      drawText(ctx, prize.word, prize.x, prize.y - 6, "#ffb000", "center", 2)
    }
    ctx.globalAlpha = 1
  },

  drawBeams(this: Game, ctx: CanvasRenderingContext2D): void {
    for (const e of this.enemies) {
      if (!e.alive || !e.capture || e.state !== "dive" || e.diveDelay > 0) continue
      if (e.t < 0.36 || e.t > 0.54) continue
      const flick = Math.floor(this.time * 28) % 2 === 0
      ctx.globalAlpha = 0.35
      ctx.fillStyle = "#3ee0ff"
      ctx.fillRect(Math.round(e.x) - 4, Math.round(e.y) + 4, 8, 54)
      ctx.globalAlpha = 0.95
      ctx.fillStyle = flick ? "#f4f4f4" : "#3ee0ff"
      ctx.fillRect(Math.round(e.x) - 1, Math.round(e.y) + 4, 2, 54)
    }
    ctx.globalAlpha = 1
  },

  drawGem(this: Game, ctx: CanvasRenderingContext2D): void {
    const gem = this.gem
    if (!gem?.alive) return
    const bob = Math.sin(gem.t * 3.2) * 1.4
    const x = Math.round(gem.x)
    const y = Math.round(gem.y + bob)
    const color = this.gemColor(gem.kind)
    const pulse = 5.5 + Math.sin(this.time * 5) * 1.1
    ctx.globalAlpha = 0.35
    ctx.fillStyle = color
    ctx.fillRect(x - 4, y - 4, 9, 8)
    ctx.globalAlpha = 0.9
    const n = 12
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + this.time * 1.4
      ctx.fillRect(Math.round(x + Math.cos(a) * pulse), Math.round(y + Math.sin(a) * (pulse * 0.82)), 1, 1)
    }
    ctx.globalAlpha = 0.45
    ctx.fillRect(x - 3, y - 3, 7, 6)
    ctx.globalAlpha = 1
    ctx.fillStyle = "#120814"
    ctx.fillRect(x - 4, y - 4, 8, 7)
    drawText(ctx, gemMark(gem.kind), x + 1, y - 2, "#f4f4f4", "center")
  },

  drawCoolant(this: Game, ctx: CanvasRenderingContext2D): void {
    const drop = this.coolant
    if (!drop?.alive) return
    const x = Math.round(drop.x)
    const y = Math.round(drop.y + Math.sin(drop.t * 5) * 1)
    ctx.fillStyle = "#1a4060"
    ctx.fillRect(x - 3, y - 2, 7, 5)
    ctx.fillStyle = "#7ee0ff"
    ctx.fillRect(x - 1, y - 1, 3, 3)
    drawText(ctx, "C", x + 1, y - 2, "#f4f4f4", "center")
  },

  drawShield(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number): void {
    if (this.shieldT <= 0) return
    if (this.shieldT < 1.4 && this.shieldFlash <= 0 && Math.floor(this.time * 14) % 2 === 0) return
    const rx = this.player.dual ? 18 : 12
    const ry = 9
    ctx.fillStyle = this.shieldFlash > 0 ? "#f4f4f4" : "#3ee0ff"
    const n = 14
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n + this.time * 1.7
      ctx.fillRect(Math.round(x + Math.cos(a) * rx), Math.round(y + Math.sin(a) * ry), 1, 1)
    }
    if (this.tractorT > 0) this.drawDish(ctx, x, y)
  },

  drawTractor(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.tractorT <= 0 || !this.player.alive || this.mode === "capture") return
    if (this.shieldT <= 0) this.drawDish(ctx, this.player.x, this.player.y)
    const gem = this.gem
    if (!gem?.alive) return
    ctx.fillStyle = Math.floor(this.time * 14) % 2 === 0 ? "#4a74ff" : "#3ee0ff"
    const steps = 7
    for (let i = 1; i < steps; i++) {
      if (i % 2 === 0) continue
      const t = i / steps
      ctx.fillRect(Math.round(lerp(this.player.x, gem.x, t)), Math.round(lerp(this.player.y - 8, gem.y, t)), 1, 1)
    }
  },

  drawDish(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number): void {
    const tip = Math.round(y) - 8
    ctx.fillStyle = "#4a74ff"
    ctx.fillRect(Math.round(x) - 3, tip, 1, 1)
    ctx.fillRect(Math.round(x) + 2, tip, 1, 1)
    ctx.fillStyle = "#3ee0ff"
    ctx.fillRect(Math.round(x) - 1, tip - 1, 2, 1)
  },

  // The ship's picture turning red (its light stretched as it falls in).
  redShip(this: Game, spr: HTMLCanvasElement, red: number): HTMLCanvasElement {
    if (red <= 0.02 || typeof document === "undefined") return spr
    if (!redLayer) redLayer = document.createElement("canvas")
    redLayer.width = spr.width
    redLayer.height = spr.height
    const g = redLayer.getContext("2d")
    if (!g) return spr
    g.drawImage(spr, 0, 0)
    g.globalCompositeOperation = "source-atop"
    g.fillStyle = `rgba(255, 40, 20, ${Math.min(0.85, red)})`
    g.fillRect(0, 0, spr.width, spr.height)
    g.globalCompositeOperation = "source-over"
    return redLayer
  },

  drawSinkShip(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number): void {
    // Its glowing trail: a line of light along the way it has spiralled.
    const trail = this.swallowTrail
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1]
      const b = trail[i]
      if (!a || !b) continue
      ctx.globalAlpha = (i / trail.length) * 0.9
      ctx.fillStyle = i > trail.length - 4 ? "#f4f4f4" : i % 2 === 0 ? "#3ee0ff" : "#7ee8ff"
      const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)))
      for (let s = 0; s < steps; s++) {
        const f = s / steps
        ctx.fillRect(Math.round(a.x + (b.x - a.x) * f), Math.round(a.y + (b.y - a.y) * f), 1, 1)
      }
    }
    ctx.globalAlpha = 1
    if (this.swallowed || this.shipScale < 0.12) return
    const spr = this.redShip(this.sprites.player, this.shipRed)
    const w = Math.max(1, Math.round(spr.width * this.shipScale))
    const h = Math.max(1, Math.round(spr.height * this.shipScale))
    ctx.save()
    ctx.translate(Math.round(x), Math.round(y))
    ctx.rotate(this.shipSpin)
    // Stretched toward the hole, longer and thinner, nose first.
    if (this.shipStretch > 1.01) {
      ctx.rotate(Math.atan2(HOLE_Y - y, HOLE_X - x) + Math.PI / 2)
      ctx.scale(1 / Math.sqrt(this.shipStretch), this.shipStretch)
    }
    ctx.imageSmoothingEnabled = false
    if (this.shipScale < 1) ctx.globalAlpha = 0.35 + 0.65 * this.shipScale
    // A dark outline round it, so it shows over the bright disk.
    const ink = this.inkOf(this.sprites.player)
    for (const [ox, oy] of OUTLINE.slice(0, 4)) ctx.drawImage(ink, -Math.round(w / 2) + ox, -Math.round(h / 2) + oy, w, h)
    ctx.drawImage(spr, -Math.round(w / 2), -Math.round(h / 2), w, h)
    ctx.globalAlpha = 1
    ctx.fillStyle = "#f4f4f4"
    ctx.fillRect(-1, -Math.round(h / 2) - 2, 2, 1)
    if (this.shipScale > 0.55) {
      ctx.fillStyle = "#ffb040"
      ctx.fillRect(-1, Math.round(h / 2) - 1, 2, 2)
    }
    ctx.restore()
  },

  drawShip(this: Game, ctx: CanvasRenderingContext2D, x: number, y: number, dual: boolean, weapon: Weapon = "pulse"): void {
    if (this.mode === "warp" && this.descent) {
      this.drawSinkShip(ctx, x, y)
      return
    }
    const spr =
      weapon === "spread" ? this.sprites.spread : weapon === "lance" ? this.sprites.lance : weapon === "rapid" ? this.sprites.rapid : this.sprites.player
    const flick = Math.floor(this.time * 16) % 3
    const flame = weapon === "spread" ? "#f8c820" : weapon === "lance" ? "#3ee0ff" : weapon === "rapid" ? "#ff4040" : "#ffb000"
    const lean = this.reduced ? 0 : clamp(Math.round(this.vx / 80), -1, 1)
    const drawOne = (cx: number) => {
      const px = Math.round(cx + lean - spr.width / 2)
      const py = Math.round(y - spr.height / 2)
      const ink = this.inkOf(spr)
      ctx.drawImage(ink, px, py - 2, spr.width, spr.height)
      ctx.drawImage(ink, px, py + 2, spr.width, spr.height)
      ctx.drawImage(ink, px - 2, py, spr.width, spr.height)
      ctx.drawImage(ink, px + 2, py, spr.width, spr.height)
      this.stamp(ctx, spr, px, py, spr.width, spr.height)
      if (!this.reduced) {
        const len = 1 + flick
        const mid = px + Math.floor(spr.width / 2)
        ctx.fillStyle = flame
        ctx.fillRect(mid, py + spr.height - 1, 1, len)
        ctx.fillStyle = "#f4f4f4"
        ctx.fillRect(mid, py + spr.height - 1, 1, 1)
      }
    }
    const gap = spr.width > 9 ? 8 : 7
    if (dual) {
      drawOne(x - gap)
      drawOne(x + gap)
    } else {
      drawOne(x)
    }
    if (this.mode === "warp" && this.starPush > 1.4 && this.player.alive) {
      const trail = Math.min(22, Math.round(this.starPush * 1.2))
      const guns = dual ? [x - gap, x + gap] : [x]
      for (const gx of guns) {
        ctx.fillStyle = "#3ee0ff"
        ctx.fillRect(Math.round(gx) - 1, Math.round(y) + 2, 2, trail)
        ctx.fillStyle = "#f4f4f4"
        ctx.fillRect(Math.round(gx), Math.round(y) + 2, 1, Math.max(2, trail - 3))
      }
    }
    if (this.muzzle > 0 && this.player.alive && weapon === this.weapon) {
      ctx.fillStyle = "#f4f4f4"
      const nose = Math.round(y - spr.height / 2) - 3
      const guns = dual ? [x - gap, x + gap] : [x]
      for (const gx of guns) {
        ctx.fillRect(Math.round(gx) - 1, nose, 2, 2)
        ctx.fillStyle = flame
        ctx.fillRect(Math.round(gx), nose - 1, 1, 1)
        ctx.fillStyle = "#f4f4f4"
      }
    }
  },

  stampFacing(this: Game, ctx: CanvasRenderingContext2D, spr: HTMLCanvasElement, x: number, y: number, w: number, h: number, face: number, aim = 0): void {
    const ink = this.inkOf(spr)
    ctx.save()
    ctx.imageSmoothingEnabled = false
    ctx.translate(x + w / 2, y + h / 2)
    if (face < 0) ctx.scale(-1, 1)
    if (aim) ctx.rotate(aim)
    ctx.translate(-w / 2, -h / 2)
    x = 0
    y = 0
    ctx.drawImage(ink, x - 1, y - 1, w, h)
    ctx.drawImage(ink, x + 1, y - 1, w, h)
    ctx.drawImage(ink, x - 1, y + 1, w, h)
    ctx.drawImage(ink, x + 1, y + 1, w, h)
    ctx.drawImage(spr, x, y, w, h)
    ctx.restore()
  },

  drawBossDeath(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.bossFall <= 0 || this.mode === "finale" || this.mode === "warp") return
    if (this.bossPattern === 5 && this.phoenix) {
      if (this.isFinalStage()) this.drawPhoenixDeath(ctx)
      else
        this.drawPhoenix(ctx, Math.round(this.bossX - this.phoenix.width / 2), Math.round(this.bossY - this.phoenix.height / 2), {
          open: true,
          hurt: Math.floor(this.time * 16) % 2 === 0,
          act: "hover",
          k: 0,
          defeat: true,
        })
      return
    }
    if (this.bossPattern === 3) {
      this.drawBroodDeath(ctx)
      return
    }
    if (this.bossPattern === 4) {
      this.drawLeviDeath(ctx)
      return
    }
    if (this.bossPattern === 1 && this.stage === 10) {
      this.drawVoidDeath(ctx)
      return
    }
    if (this.bossPattern === 7 && this.stage === 5) {
      this.drawVoidwingDeath(ctx)
      return
    }
    if (this.bossPattern === 6) {
      this.drawCloneDeath(ctx)
      return
    }
    if (this.bossPattern === 7 && this.stage === 30) {
      // Defeated, the titan sinks into its lava, flickering; then the lava
      // crusts over and the crater fades away.
      const fall0 = TITAN_FALL - this.bossFall
      if (fall0 < TITAN_ROAR) {
        // Its last roar: standing tall, arms trembling, eyes and core blazing.
        const p = fall0 / TITAN_ROAR
        this.drawTitanBody(ctx, this.bossX, 30 - Math.round(p * 2), {
          look: 0,
          face: 1,
          open: true,
          hurt: p > 0.7 && Math.floor(this.time * 16) % 2 === 0,
          attack: true,
          crust: 160,
        })
        this.drawTitanRoar(ctx, this.bossX, p)
        return
      }
      const fall = fall0 - TITAN_ROAR
      const heat = 1 - clamp((fall - 1) / 1, 0, 1) * 0.85
      const fade = 1 - clamp((fall - 1.7) / 0.5, 0, 1)
      const sink = clamp(fall / 1.6, 0, 1)
      if (sink < 1) {
        this.drawTitanBody(ctx, this.bossX, 30 + Math.round(sink * sink * 104), {
          look: 0,
          face: 1,
          open: true,
          hurt: Math.floor(this.time * 12) % 2 === 0,
          attack: false,
          crust: 160,
          lakeHeat: heat,
        })
      } else this.drawCrater(ctx, heat, fade)
      if (fall < 1.8) this.drawLavaRipple(ctx, this.bossX, 133, (fall * 1.4) % 1.1, 1.2)
      this.drawTitanRocks(ctx)
      return
    }
    const art = this.bossArt[this.bossPattern]
    const spr = this.isFinalStage()
      ? art?.die[this.bossFall > 2.1 ? 0 : this.bossFall > 1 ? 1 : 2]
      : art?.die[this.bossFall > 0.7 ? 0 : this.bossFall > 0.35 ? 1 : 2]
    if (!spr) return
    const dw = spr.width * 2
    const dh = spr.height * 2
    this.stamp(ctx, spr, Math.round(this.bossX - dw / 2), Math.round(this.bossY - dh / 2), dw, dh)
    if (this.bossPattern === 7) {
      const n = Math.floor(this.time * 12) % 4
      ctx.fillStyle = n % 2 === 0 ? "#fff6d2" : "#ff5a12"
      ctx.fillRect(Math.round(this.bossX) - 8 + n * 4, Math.round(this.bossY) - 4, 2, 2)
      ctx.fillRect(Math.round(this.bossX) + 6 - n * 3, Math.round(this.bossY) + 2, 1, 1)
    }
  },

  bossFrame(this: Game, e: Enemy): HTMLCanvasElement {
    if (e.pattern === 5 && this.phoenix) return this.phoenix
    const art = this.bossArt[e.pattern] ?? this.bossArt[0]
    const base = this.spriteFor(e)
    if (!art) return base
    if (e.hurt > 0 || this.bossFlash > 0) return this.flashFor(e) || base
    if (e.pattern === 5 && this.phoenix) {
      if (e.hurt > 0 || this.bossFlash > 0) return this.phoenixFlash || this.phoenix
      if (e.open && this.phoenixOpen) return this.phoenixOpen
      return this.phoenix
    }
    if (e.pattern === 5 && e.hurt <= 0 && this.bossFlash <= 0) {
      if (e.open) return art.open
      if (this.bossPose === "move") return art.move
      if (this.bossWind > 0 || this.bossPose === "attack") {
        if (this.bossAct === "flare") return art.attack
        if (this.bossAct === "barrage") return this.sprites.dragonLeft
        if (this.bossAct === "nova") return art.idle
        return art.attack
      }
      return Math.floor(this.time * 5) % 2 === 0 ? art.idle : art.rest
    }
    const pick = e.open
      ? art.open
      : this.bossWind > 0 || this.bossPose === "attack"
        ? art.attack
        : this.bossPose === "move"
          ? art.move
          : Math.floor(this.time * 5) % 2 === 0
            ? art.idle
            : art.rest
    return pick && pick.width > 0 ? pick : base
  },

  twinSprite(this: Game, flash: boolean): HTMLCanvasElement {
    const gun = this.twinWeapon === "spread" || this.twinWeapon === "lance" || this.twinWeapon === "rapid" ? this.twinWeapon : "pulse"
    return flash ? this.sprites.twinFlashSet[gun] : this.sprites.twinSet[gun]
  },

  spriteFor(this: Game, e: Enemy): HTMLCanvasElement {
    if (e.kind === "mega") {
      if (e.pattern === 1) return this.sprites.comet
      if (e.pattern === 2) return this.sprites.hive
      if (e.pattern === 3) return this.sprites.orbit
      if (e.pattern === 4) return this.sprites.fort
      if (e.pattern === 5) return this.sprites.spear
      if (e.pattern === 7) return this.sprites.core
      return this.sprites.mega
    }
    // Each world's own look for the regular enemies, flapping (enemy-skins.ts).
    const skin = e.kind === "boss" || e.kind === "bee" || e.kind === "butterfly" || e.kind === "dancer" ? skinFor(this.envId) : null
    if (skin) {
      const f = this.reduced ? 0 : Math.floor(this.time * 5 + e.col * 0.6 + e.row * 0.4) % 2
      const pick = (frames: HTMLCanvasElement[]) => frames[f] ?? frames[0]
      if (e.kind === "boss") return pick(e.hp <= 1 ? skin.bossHurt : skin.boss) ?? this.sprites.boss
      if (e.kind === "bee") return pick(skin.bee) ?? this.sprites.bee
      return pick(e.tint === "blue" ? skin.blue : skin.red) ?? this.sprites.red
    }
    if (e.kind === "boss") return this.sprites.boss
    if (e.kind === "pod") return this.sprites.pod
    if (e.kind === "bee") return this.sprites.bee
    if (e.kind === "miner") return this.sprites.miner
    if (e.kind === "cinder") return this.sprites.cinder
    return e.tint === "blue" ? this.sprites.blue : this.sprites.red
  },

  flashFor(this: Game, e: Enemy): HTMLCanvasElement {
    if (e.pattern === 1) return this.sprites.cometFlash
    if (e.pattern === 2) return this.sprites.hiveFlash
    if (e.pattern === 3) return this.sprites.orbitFlash
    if (e.pattern === 4) return this.sprites.fortFlash
    if (e.pattern === 5) return this.sprites.spearFlash
    if (e.pattern === 7) return this.sprites.coreFlash
    return this.sprites.megaFlash
  },

  // The hyperdrive charging: its name and a bar that fills, the last
  // segment flickering white.
  drawCharge(this: Game, ctx: CanvasRenderingContext2D, t: number): void {
    const k = Math.min(1, Math.max(0, (t - 1.4) / 0.6))
    this.ink(ctx, "HYPERDRIVE", W / 2, 36, "#3ee0ff")
    const slots = 12
    const filled = Math.round(k * slots)
    ctx.fillStyle = "#0a0614"
    ctx.fillRect(W / 2 - 31, 46, 62, 7)
    for (let i = 0; i < slots; i++) {
      const lit = i < filled
      const tip = i === filled - 1 && Math.floor(this.time * 20) % 2 === 0
      ctx.fillStyle = tip ? "#f4fcff" : lit ? "#3ee0ff" : "#1a3048"
      ctx.fillRect(W / 2 - 30 + i * 5, 47, 4, 5)
    }
  },
}

export type DrawPlayMethods = typeof drawPlayMethods
