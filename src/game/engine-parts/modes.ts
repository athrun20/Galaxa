import type { Game } from "@/game/engine"
import { drawText } from "@/game/font"
import { W, pad } from "./shared"

/* Two extra ways to play, besides the story (and the Daily Challenge):
   - Boss Rush: the seven bosses back to back. The run starts at stage 5
     (its escorts, then the boss), and after each boss the hyperdrive goes
     straight to the next boss stage, the Phoenix heist included before the
     last fight. A clock times the whole run. Beating the Phoenix ends it
     with a BOSS RUSH COMPLETE screen (no ending cutscene). Best: the most
     bosses beaten, then the fastest time.
   - Endless: the worlds in order, over and over. Beating the Phoenix loops
     back to stage 1 on the next lap instead of the ending, and every lap is
     harder (more divers at once, sooner, and tougher bosses). The stage
     counter keeps counting up across laps. Best: the furthest stage, and
     the top score.
   Neither has continues: Retry starts the mode again. Their scores are kept
   apart from the story's high score board. */

export type RunKind = "story" | "rush" | "endless"

export const RUSH_STAGES = [5, 10, 15, 20, 25, 30, 35] as const
const LAST = 35

export const modeMethods = {
  startRush(this: Game): void {
    this.beginMode("rush", RUSH_STAGES[0])
  },

  startEndless(this: Game): void {
    this.beginMode("endless", 1)
  },

  beginMode(this: Game, kind: RunKind, stage: number): void {
    if (this.nameOn) this.commitName()
    if (this.runKind === "story") this.pickBeforeMode = this.pickStage
    this.runKind = kind
    this.lap = 0
    this.rushClock = 0
    this.rushBosses = 0
    this.pickStage = stage
    this.launch()
    this.emit()
  },

  // Back to the story when leaving a mode for the title screen.
  endMode(this: Game): void {
    if (this.runKind === "story") return
    this.runKind = "story"
    this.lap = 0
    this.pickStage = this.pickBeforeMode
  },

  // Where the hyperdrive goes after a boss: null when the run is over.
  stageAfterBoss(this: Game): number | null {
    if (this.runKind === "rush") return this.stage >= LAST ? null : this.stage + 5
    if (this.runKind === "endless") return this.stage >= LAST ? 1 : this.stage + 1
    return this.isFinalStage() ? null : this.stage + 1
  },

  // Whether beating this stage's boss ends the run in victory.
  endsRun(this: Game): boolean {
    return this.isFinalStage() && this.runKind !== "endless"
  },

  // The stage number shown: in Endless it counts on across laps.
  shownStage(this: Game): number {
    return this.runKind === "endless" ? this.lap * LAST + this.stage : this.stage
  },

  // The stage the difficulty settings read: from the second lap on, the
  // hardest settings everywhere.
  diffStage(this: Game): number {
    return this.runKind === "endless" && this.lap > 0 ? 99 : this.stage
  },

  // Extra pressure on later laps: 0 on the first.
  lapHeat(this: Game): number {
    return this.runKind === "endless" ? Math.min(3, this.lap) : 0
  },

  tickModes(this: Game, dt: number): void {
    if (this.runKind !== "rush") return
    if (this.mode === "title" || this.mode === "gameover" || this.mode === "victory" || this.mode === "paused" || this.mode === "ending") return
    this.rushClock += dt
  },

  // A boss beaten in a mode.
  modeBossDown(this: Game): void {
    if (this.runKind === "rush") this.rushBosses += 1
  },

  // Keeps the mode's bests (at a game over or a finished rush).
  recordMode(this: Game, finished: boolean): void {
    if (this.runKind === "rush") {
      const b = this.rushBest
      const time = finished ? this.rushClock : 0
      const better = this.rushBosses > b.bosses || (this.rushBosses === b.bosses && finished && (b.time === 0 || time < b.time))
      if (better) this.rushBest = { bosses: this.rushBosses, time, score: Math.max(this.score, b.bosses === this.rushBosses ? b.score : 0) }
      else if (this.rushBosses === b.bosses && this.score > b.score) this.rushBest = { ...b, score: this.score }
    } else if (this.runKind === "endless") {
      const b = this.endlessBest
      this.endlessBest = { stage: Math.max(b.stage, this.shownStage()), score: Math.max(b.score, this.score) }
    }
    this.persist()
  },

  // Over the top of the play screen in a mode: the rush clock (the boss
  // count sits above it, in drawHud), or the Endless lap.
  drawModeHud(this: Game, ctx: CanvasRenderingContext2D): void {
    if (this.runKind === "rush") {
      drawText(ctx, clockText(this.rushClock), W / 2, 10, "#ffb000", "center")
    } else if (this.runKind === "endless" && this.lap > 0) {
      drawText(ctx, `LAP ${this.lap + 1}`, W / 2, 10, "#ff6bf0", "center")
    }
  },

  // The rush's finishing screen, in place of GALAXA COMPLETE.
  drawRushVictory(this: Game, ctx: CanvasRenderingContext2D, fade: number): void {
    ctx.globalAlpha = fade
    ctx.fillStyle = "rgba(7,6,12,0.72)"
    ctx.fillRect(18, 16, W - 36, 104)
    ctx.fillStyle = "#ff5a12"
    ctx.fillRect(28, 22, W - 56, 1)
    drawText(ctx, "BOSS RUSH", W / 2, 30, "#ffb000", "center")
    drawText(ctx, "COMPLETE", W / 2, 42, "#f4f4f4", "center")
    drawText(ctx, "TIME", W / 2, 56, "#ffb000", "center")
    drawText(ctx, clockText(this.rushClock), W / 2, 66, "#f4f4f4", "center", 2)
    const best = this.rushBest.bosses === 7 && Math.abs(this.rushBest.time - this.rushClock) < 0.01
    if (best && Math.floor(this.time * 4) % 2 === 0) drawText(ctx, "NEW BEST TIME", W / 2, 84, "#ffb000", "center")
    drawText(ctx, `SCORE ${pad(this.score)}`, W / 2, 94, "#f4f4f4", "center")
    drawText(ctx, "FIRE PLAYS AGAIN", W / 2, 108, "#9a9078", "center")
    ctx.globalAlpha = 1
  },
}

export function clockText(sec: number): string {
  const s = Math.max(0, sec)
  const m = Math.floor(s / 60)
  const r = Math.floor(s % 60)
  const t = Math.floor((s * 10) % 10)
  return `${m}:${String(r).padStart(2, "0")}.${t}`
}

export type ModeMethods = typeof modeMethods
