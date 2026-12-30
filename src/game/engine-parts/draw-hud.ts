import type { Game } from "@/game/engine"
import { LAND_FOUND, LAND_STORY } from "./draw-world"
import { H, SHIELD_TIME, W, clamp, pad, weaponTime } from "./shared"
import { drawText } from "@/game/font"
import { sectorFor } from "@/game/sectors"

// Score bar, banners, the warp card, game over and ending screens.
// These are methods of Game; engine.ts attaches them to Game.prototype.
// How far down the power source is on each stage of world 4.
const DEPTH_KM: Record<number, string> = { 16: "5.0", 17: "3.8", 18: "2.5", 19: "1.2", 20: "0" }

export const drawHudMethods = {
  drawTitleHud(this: Game, ctx: CanvasRenderingContext2D): void {
    this.drawTitleLogo(ctx)
    drawText(ctx, "SPACE ATTACK", W / 2, 30, "#ffb000", "center")
  },

  /* World 4: as each stage flows in, how far down the power source still
     is, shrinking to nothing in the hive. Small, under the score bar,
     blinking at first. */
  drawDepth(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.depthT < 0 || this.mode !== "playing") return
    const km = DEPTH_KM[this.stage]
    if (km === undefined) return
    if (this.depthT < 1 && Math.floor(this.depthT * 8) % 2 === 1) return
    if (this.depthT > 2.8 && Math.floor(this.depthT * 12) % 2 === 1) return
    drawText(ctx, km === "0" ? "POWER SOURCE REACHED" : "POWER SOURCE", W / 2, 19, "#ffd060", "center")
    drawText(ctx, `DEPTH ${km} KM`, W / 2, 27, "#7ee0ff", "center")
  },

  drawHud(this: Game, ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = "#07080e"
    ctx.fillRect(0, 0, W, 16)
    ctx.fillRect(0, H - 16, W, 16)
    ctx.fillStyle = "#3ee0ff"
    ctx.fillRect(0, 15, W, 1)
    ctx.fillRect(0, H - 16, W, 1)
    drawText(ctx, "1UP", 4, 2, "#ffb000")
    drawText(ctx, pad(this.score), 4, 10, "#f4f4f4")
    drawText(ctx, "HI", W - 4, 3, "#ffb000", "right")
    drawText(ctx, pad(this.high), W - 4, 10, "#f4f4f4", "right")
    const ships = Math.max(0, Math.min(6, this.lives))
    for (let i = 0; i < ships; i++) {
      ctx.drawImage(this.sprites.player, 4 + i * 10, 180, 8, 5)
    }
    this.drawNovaMeter(ctx)
    this.drawDepth(ctx)
    this.drawHeatReadout(ctx)
    this.drawChargeReadout(ctx)
    // The stage number blinks for a moment when one stage flows into the next.
    const blink = this.stageFlashT > 0 && Math.floor(this.stageFlashT * 8) % 2 === 0
    drawText(ctx, `STAGE ${String(this.shownStage()).padStart(2, "0")}`, W - 2, 182, blink ? "#3ee0ff" : "#f4f4f4", "right")
    if (this.combo >= 2 && this.comboT > 0) {
      drawText(ctx, `X${this.combo}`, W / 2, 3, "#ffb000", "center")
    } else if (this.runKind === "rush" && this.mode !== "title") {
      drawText(ctx, `BOSS ${Math.min(7, this.rushBosses + 1)}/7`, W / 2, 3, "#9a9078", "center")
    }
    if (this.mode !== "title") this.drawModeHud(ctx)
    const meter = (color: string, amount: number, y: number) => {
      const x = (W / 2 - 12) | 0
      ctx.fillStyle = "#10141c"
      ctx.fillRect(x, y, 24, 2)
      ctx.fillStyle = color
      ctx.fillRect(x, y, Math.max(1, Math.round(24 * amount)), 2)
    }
    if (this.weapon !== "pulse" && this.weapon !== "ice" && this.weapon !== "magma" && this.weapon !== "overload" && this.weapon !== "orb" && this.weapon !== "meteor" && this.weapon !== "plasma" && this.weapon !== "hunter" && this.weapon !== "acid" && this.weapon !== "stinger" && this.weapon !== "drone" && this.weapon !== "quill" && this.weapon !== "ring" && this.weapon !== "shard" && this.weapon !== "glacier" && this.weapon !== "surge" && this.weapon !== "egg" && this.weapon !== "mine" && this.weapon !== "cinder" && this.weaponT > 0) {
      const lv = this.gunLevel()
      const label = (this.weapon === "spread" ? "SPR" : this.weapon === "lance" ? "LNC" : "RPD") + (lv > 1 ? String(lv) : "")
      const color = this.gemColor(this.weapon)
      // The level's time left, the label flashing in its last 3 seconds.
      const timed = Number.isFinite(this.weaponT)
      const ending = timed && this.weaponT < 3 && Math.floor(this.time * 8) % 2 === 0
      drawText(ctx, label, W / 2, 182, ending ? "#f4f4f4" : color, "center")
      if (timed) meter(color, clamp(this.weaponT / weaponTime(lv), 0, 1), 178)
    } else if (this.shieldT > 0) {
      drawText(ctx, "SHD", W / 2, 182, "#3ee0ff", "center")
    } else if (this.tractorT > 0) {
      drawText(ctx, "TRC", W / 2, 182, "#4a74ff", "center")
    }
    if (this.shieldT > 0) {
      const onWeapon = this.weapon !== "pulse" && this.weapon !== "ice" && this.weapon !== "magma" && this.weapon !== "overload" && this.weapon !== "orb" && this.weapon !== "meteor" && this.weapon !== "plasma" && this.weapon !== "hunter" && this.weapon !== "acid" && this.weapon !== "stinger" && this.weapon !== "drone" && this.weapon !== "quill" && this.weapon !== "ring" && this.weapon !== "shard" && this.weapon !== "glacier" && this.weapon !== "surge" && this.weaponT > 0
      meter(this.shieldFlash > 0 ? "#f4f4f4" : "#7ee8ff", this.shieldT / SHIELD_TIME, onWeapon ? 173 : 178)
    }
  },

  drawBanner(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.flyby) this.drawFlybyText(ctx)
    if (this.mode === "ready") {
      // (Not while the white of the burst out of the black hole is fading.)
      if (this.holeExitT >= 0 && this.holeExitT < 0.5) return
      if (this.revive) {
        drawText(ctx, "READY", W / 2, 28, "#ffb000", "center", 2)
      } else {
        const bossHere = this.enemies.some((e) => e.alive && e.kind === "mega")
        if (this.wave === "boss" && bossHere && this.bannerT > 1.05) {
          const blink = Math.floor(this.time * 8) % 2 === 0
          // If the player saw the CORE fly over on stage 3, it's a rematch.
          const rematch = this.coreMet && this.stage === 5
          drawText(ctx, "WARNING", W / 2, 24, blink ? "#ff4040" : "#6a2020", "center")
          drawText(ctx, rematch ? "IT RETURNS" : "BOSS INCOMING", W / 2, 36, rematch ? "#ff5a78" : "#f4f4f4", "center")
        } else if (this.wave === "boss" && bossHere) {
          drawText(ctx, "BOSS INCOMING", W / 2, 24, "#f4f4f4", "center")
          if (this.bossPattern !== 6) drawText(ctx, this.bossName, W / 2, 36, "#ffb000", "center")
        } else {
          const top = this.wave === "dance" ? "BONUS" : `STAGE ${String(this.shownStage()).padStart(2, "0")}`
          const sub = this.wave === "dance" ? "DANCE" : "READY"
          this.ink(ctx, top, W / 2, 24, "#f4f4f4")
          this.ink(ctx, sub, W / 2, 36, "#ffb000")
          // Arriving at the sun, after the Phoenix.
          if (this.stage === 31 && this.wave !== "dance" && !this.reduced) this.ink(ctx, "FIND THE PHOENIX", W / 2, 48, "#ff9030")
        }
      }
    } else if (this.mode === "down" && this.lives > 0 && this.bannerT < 1.85) {
      drawText(ctx, "READY", W / 2, 28, "#ffb000", "center", 2)
    } else if (this.mode === "bonus") {
      drawText(ctx, this.bannerTop, W / 2, 86, "#f4f4f4", "center")
      drawText(ctx, this.bannerSub, W / 2, 98, "#ffb000", "center")
    } else if (this.mode === "capture") {
      drawText(ctx, "CAPTURED", W / 2, 92, "#ff4040", "center")
    } else if (this.mode === "paused") {
      drawText(ctx, "PAUSED", W / 2, 92, "#ffb000", "center")
    } else if (this.mode === "arrive") {
      const info = sectorFor(this.stage + 1)
      drawText(ctx, "ARRIVED", W / 2, 78, "#f4f4f4", "center")
      drawText(ctx, info.title, W / 2, 92, "#3ee0ff", "center")
      // Into the cold with the power source still overheating.
      if (this.stage === 20 && !this.reduced) {
        const blink = Math.floor(this.time * 8) % 2 === 0
        this.ink(ctx, "CORE OVERHEATING", W / 2, 112, blink ? "#ff4040" : "#a02828")
      }
      // Into the heat, cooled but drained.
      if (this.stage === 25 && !this.reduced) {
        const blink = Math.floor(this.time * 8) % 2 === 0
        this.ink(ctx, "CORE POWER LOW", W / 2, 112, blink ? "#ff9060" : "#804020")
      }
    } else if (this.mode === "playing" && this.wave === "boss") {
      const mega = this.enemies.find((e) => e.alive && e.kind === "mega" && e.open && e.pattern !== 4 && e.pattern !== 3 && !(e.pattern === 1 && this.stage === 10))
      if (mega) this.ink(ctx, "CORE EXPOSED", W / 2, mega.pattern === 7 ? 124 : 150, "#ffb000")
    } else if (this.mode === "victory") {
      this.drawVictory(ctx)
    } else if (this.mode === "finale" && this.drawHeist(ctx)) {
      /* world 6's end: the Phoenix steals the hyperdrive (phoenixheist.ts) */
    } else if (this.mode === "finale" && this.drawMagmaFinale(ctx)) {
      /* world 6's end with reduced motion (corecharge.ts) */
    } else if (this.mode === "finale" && this.drawFrostFinale(ctx)) {
      /* world 5's end (frostcore.ts) */
    } else if (this.mode === "finale" && this.finaleT < (this.escaping() ? 0.9 : 1.4)) {
      drawText(ctx, "DESTROYED", W / 2, 72, "#f4f4f4", "center")
    } else if (this.mode === "warp") {
      this.drawWarpCard(ctx)
    } else if (this.mode === "gameover") {
      this.drawGameOver(ctx)
    }
  },

  drawEnding(this: Game, ctx: CanvasRenderingContext2D): void {
    const x = this.player.x
    const y = this.player.y
    if (this.starPush > 2) {
      const trail = Math.min(16, Math.round(this.starPush))
      ctx.fillStyle = "#3ee0ff"
      ctx.fillRect(Math.round(x) - 1, Math.round(y) + 4, 2, trail)
      ctx.fillStyle = "#f4f4f4"
      ctx.fillRect(Math.round(x), Math.round(y) + 4, 1, Math.max(2, trail - 4))
    }
    for (const foe of this.farewell) {
      if (!foe.alive) continue
      const spr = foe.blue ? this.sprites.blue : this.sprites.red
      this.stamp(ctx, spr, Math.round(foe.x - spr.width / 2), Math.round(foe.y - spr.height / 2), spr.width, spr.height)
    }
    for (const shot of this.endShots) {
      if (!shot.alive) continue
      ctx.fillStyle = "#3ee0ff"
      ctx.fillRect(Math.round(shot.x) - 1, Math.round(shot.y) - 4, 2, 6)
      ctx.fillStyle = "#f4f4f4"
      ctx.fillRect(Math.round(shot.x), Math.round(shot.y) - 3, 1, 3)
    }
    this.drawShip(ctx, x, y, false, "pulse")
    for (const p of this.particles) {
      if (!p.alive || p.kind === "shell" || p.kind === "mote") continue
      ctx.globalAlpha = Math.max(0, p.life / p.max)
      ctx.fillStyle = p.color
      ctx.fillRect(p.x | 0, p.y | 0, 1, 1)
    }
    ctx.globalAlpha = 1
  },

  drawVictory(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.victoryT < 3.15) return
    const fade = clamp((this.victoryT - 3.15) / 0.4, 0, 1)
    if (this.runKind === "rush") {
      this.drawRushVictory(ctx, fade)
      return
    }
    ctx.globalAlpha = fade
    ctx.fillStyle = "rgba(7,6,12,0.72)"
    ctx.fillRect(18, 16, W - 36, this.nameOn ? 118 : 104)
    ctx.fillStyle = "#ff5a12"
    ctx.fillRect(28, 22, W - 56, 1)
    drawText(ctx, "GALAXA", W / 2, 30, "#ffb000", "center")
    drawText(ctx, "COMPLETE", W / 2, 42, "#f4f4f4", "center")
    drawText(ctx, "SCORE", W / 2, 56, "#ffb000", "center")
    drawText(ctx, pad(this.score), W / 2, 68, "#f4f4f4", "center", 2)
    if (this.score > this.runHigh && this.score > 0) {
      const blink = Math.floor(this.time * 4) % 2 === 0
      drawText(ctx, "NEW HIGH", W / 2, 86, blink ? "#ffb000" : "#f4f4f4", "center")
    }
    if (this.nameOn) {
      const letters = [0, 1, 2].map((i) => String.fromCharCode(65 + (this.name[i] ?? 0)))
      letters.forEach((ch, i) => {
        const on = i === this.nameAt
        drawText(ctx, ch, W / 2 - 16 + i * 16, 100, on ? "#ffb000" : "#f4f4f4", "center", 2)
      })
      drawText(ctx, "FIRE LOCKS", W / 2, 120, "#9a9078", "center")
      ctx.globalAlpha = 1
      return
    }
    drawText(ctx, "FIRE PLAYS AGAIN", W / 2, 102, "#f4f4f4", "center")
    ctx.globalAlpha = 1
  },

  ink(
    this: Game,
    ctx: CanvasRenderingContext2D,
    text: string,
    x: number,
    y: number,
    color: string,
    align: "left" | "center" | "right" = "center",
  ): void {
    const w = text.length * 4 + 4
    const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x - 2
    ctx.fillStyle = "#0a0614"
    ctx.fillRect(left | 0, y - 1, w, 7)
    drawText(ctx, text, x, y, color, align)
  },

  drawWarpCard(this: Game, ctx: CanvasRenderingContext2D): void {
    const t = this.warpT
    const bonus = `+${this.clearBonus}`
    if (!this.bossDefeatProcessed) {
      if (t < 1.6) {
        this.ink(ctx, this.bannerTop || "CLEAR", W / 2, 40, "#f4f4f4")
        this.ink(ctx, bonus, W / 2, 52, "#ffb000")
      } else if (t < 2.75) {
        this.drawCharge(ctx, t)
      } else {
        this.ink(ctx, "TRAVELING", 8, 168, "#3ee0ff", "left")
      }
      return
    }
    if (this.landing && this.bossDefeatProcessed) {
      if (t < 1.1) {
        this.ink(ctx, "BOSS DESTROYED", W / 2, 40, "#f4f4f4")
        this.ink(ctx, bonus, W / 2, 52, "#ffb000")
      } else if (t < 2.2) {
        this.ink(ctx, "MISSION COMPLETE", W / 2, 36, "#f4f4f4")
        this.ink(ctx, bonus, W / 2, 52, "#ffb000")
      } else if (t < 3.4) {
        // Out of energy: the hyperdrive won't start.
        const blink = Math.floor(this.time * 8) % 2 === 0
        this.ink(ctx, "WARNING", W / 2, 24, blink ? "#ff4040" : "#6a2020")
        this.ink(ctx, "ENERGY LOW", W / 2, 36, "#f4f4f4")
        this.ink(ctx, "HYPERDRIVE OFFLINE", W / 2, 48, "#ffb000")
      } else if (t < LAND_FOUND) {
        this.ink(ctx, "SCANNING PLANET", W / 2, 36, "#3ee0ff")
        this.ink(ctx, ".".repeat(1 + (Math.floor(this.time * 4) % 3)), W / 2, 48, "#3ee0ff")
      } else if (t < LAND_STORY + 2.3) {
        this.ink(ctx, "POWER SOURCE FOUND", W / 2, 36, "#ffd060")
        this.ink(ctx, "DEEP UNDERGROUND", W / 2, 48, "#f4f4f4")
      } else if (t < LAND_STORY + 3.5) {
        this.ink(ctx, "DESCENT", W / 2, 36, "#ffb060")
        this.ink(ctx, "INTO THE PLANET", W / 2, 48, "#f4f4f4")
      } else {
        this.ink(ctx, "POWER SOURCE", W / 2, 36, "#ffd060")
        this.ink(ctx, `DEPTH ${DEPTH_KM[16]} KM`, W / 2, 48, "#7ee0ff")
      }
      return
    }
    if (this.descent && this.bossDefeatProcessed) {
      const blink = Math.floor(this.time * 8) % 2 === 0
      if (t < 0.85) {
        this.ink(ctx, "BOSS DESTROYED", W / 2, 40, "#f4f4f4")
        this.ink(ctx, bonus, W / 2, 52, "#ffb000")
      } else if (t < 2.4) {
        this.ink(ctx, "WARNING", W / 2, 24, blink ? "#ff4040" : "#6a2020")
        this.ink(ctx, "LOST CONTROL", W / 2, 36, "#f4f4f4")
        this.ink(ctx, "SUCKED IN", W / 2, 48, "#ffb000")
      }
      return
    }
    // Leaving the planet with the core, for the Frost Sector to cool it.
    // And from the Frost Sector, cooled but low on power, to the Magma Rift.
    // And from the Magma Rift, one push short, to the sun itself.
    // After the Phoenix, flying to the sun (no hyperdrive).
    if (this.sunFlight()) {
      if (t > 0.4 && t < 3) {
        this.ink(ctx, "PURSUIT", W / 2, 120, "#ff7040")
        this.ink(ctx, "FOLLOW ITS FIRE TRAIL", W / 2, 132, "#ffd060")
      } else if (t >= 3.4 && t < 4.8 && this.pendingStage != null) {
        const fade = clamp(Math.min((t - 3.4) / 0.3, (4.8 - t) / 0.3), 0, 1)
        ctx.globalAlpha = fade
        this.ink(ctx, sectorFor(this.pendingStage).title, W / 2, 132, "#ff9030")
        ctx.globalAlpha = 1
      }
      return
    }
    if ((this.stage === 20 || this.stage === 25 || this.stage === 30) && !this.reduced) {
      if (t < 1.6) {
        if (this.stage === 30) {
          this.ink(ctx, "PURSUIT", W / 2, 24, "#ff7040")
          this.ink(ctx, "RIDING ITS FIRE TRAIL", W / 2, 36, "#ffd060")
          this.ink(ctx, "SOLAR FURNACE", W / 2, 48, "#ff9030")
        } else if (this.stage === 25) {
          this.ink(ctx, "SCANNING", W / 2, 24, "#3ee0ff")
          this.ink(ctx, "HEAT SOURCE FOUND", W / 2, 36, "#ffb060")
          this.ink(ctx, "MAGMA RIFT", W / 2, 48, "#ff7040")
        } else {
          this.ink(ctx, "HYPERDRIVE ONLINE", W / 2, 36, "#3ee0ff")
          this.ink(ctx, "COURSE SET", W / 2, 48, "#f4f4f4")
        }
      } else if (t < 2) {
        // (No hyperdrive to charge from the Magma Rift: the Phoenix has it.)
        if (this.stage !== 30) this.drawCharge(ctx, t)
      } else if (t >= 2.9 && t < 4.25 && this.pendingStage != null) {
        const fade = clamp(Math.min((t - 2.9) / 0.3, (4.25 - t) / 0.3), 0, 1)
        ctx.globalAlpha = fade
        this.ink(ctx, sectorFor(this.pendingStage).title, W / 2, 132, "#3ee0ff")
        ctx.globalAlpha = 1
      }
      return
    }
    if (t < 1.4) {
      this.ink(ctx, "MISSION COMPLETE", W / 2, 36, "#f4f4f4")
      this.ink(ctx, `BOSS BONUS ${bonus}`, W / 2, 48, "#ffb000")
      // Out of the hive with the power source: the ship can jump again.
      if (this.stage === 20) {
        this.ink(ctx, "POWER RESTORED", W / 2, 64, "#9aff60")
        this.ink(ctx, "HYPERDRIVE ONLINE", W / 2, 76, "#3ee0ff")
      }
    } else if (t < 2) {
      this.drawCharge(ctx, t)
    } else if (t >= 2.9 && t < 4.25 && this.pendingStage != null) {
      // Where we're headed, as it opens up ahead.
      const fade = clamp(Math.min((t - 2.9) / 0.3, (4.25 - t) / 0.3), 0, 1)
      ctx.globalAlpha = fade
      this.ink(ctx, sectorFor(this.pendingStage).title, W / 2, 132, "#3ee0ff")
      ctx.globalAlpha = 1
    }
  },

  drawGameOver(this: Game, ctx: CanvasRenderingContext2D): void {
    drawText(ctx, "GAME OVER", W / 2, 28, "#ff4040", "center")
    drawText(ctx, "SCORE", W / 2, 42, "#ffb000", "center")
    drawText(ctx, pad(this.score), W / 2, 52, "#f4f4f4", "center")
    if (this.nameOn) {
      const fresh = this.score > this.runHigh && this.score > 0
      drawText(ctx, fresh ? "NEW HIGH" : "ENTER NAME", W / 2, 66, "#ffb000", "center")
      const blink = Math.floor(this.time * 4) % 2 === 0
      const letters = [0, 1, 2].map((i) => String.fromCharCode(65 + (this.name[i] ?? 0)))
      letters.forEach((ch, i) => {
        const on = i === this.nameAt
        const x = W / 2 - 14 + i * 14
        drawText(ctx, ch, x, 82, on ? "#ffb000" : "#f4f4f4", "center", 2)
        if (on && blink) {
          ctx.fillStyle = "#ffb000"
          ctx.fillRect(x - 4, 94, 8, 1)
        }
      })
      drawText(ctx, "SLIDE MOVE", W / 2, 108, "#f4f4f4", "center")
      drawText(ctx, "FIRE LOCKS", W / 2, 118, "#9a9078", "center")
      return
    }
    if (this.score > this.runHigh && this.score > 0) drawText(ctx, "NEW HIGH", W / 2, 66, "#ffb000", "center")
    drawText(ctx, "HIGH SCORES", W / 2, 80, "#ffb000", "center")
    const rows = this.board.slice(0, 5)
    if (!rows.length) drawText(ctx, "NONE YET", W / 2, 94, "#9a9078", "center")
    rows.forEach((row, i) => {
      drawText(ctx, `${i + 1} ${row.name} ${pad(row.score)}`, W / 2, 94 + i * 8, "#f4f4f4", "center")
    })
    if (this.bannerT <= 0) {
      const dim = Math.floor(this.time * 2) % 2 === 0
      drawText(ctx, `CONTINUE ${String(this.stage).padStart(2, "0")}`, W / 2, 148, "#ffb000", "center")
      drawText(ctx, "TAP CONTINUE", W / 2, 160, dim ? "#f4f4f4" : "#6e5a32", "center")
    }
  },
}

export type DrawHudMethods = typeof drawHudMethods
