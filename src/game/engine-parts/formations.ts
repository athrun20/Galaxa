import type { Game } from "@/game/engine"
import type { Enemy, Kind, Spot } from "./shared"
import { W, clamp } from "./shared"

// Moving formations for the regular stages: a wall that marches side to
// side and steps down, a double ring that spins, and a snake that winds
// around a figure eight. Enemies still dive out of them as usual.
// These are methods of Game; engine.ts attaches them to Game.prototype.

export type FormMotion = "none" | "march" | "spin" | "snake"

// The march: each step's size, how far down it steps at each edge and the
// lowest it may go, and the time between steps (full formation, and with
// one left; it speeds up as you thin it out).
const MARCH_STEP = 4
const MARCH_DROP = 4
const MARCH_LOW = 24
const MARCH_SLOW = 0.6
const MARCH_FAST = 0.16
// The spinning rings: their centre, sizes and turning speeds (the inner one
// turns the other way).
const SPIN_X = W / 2
const SPIN_Y = 58
const SPIN_OUTER = [40, 26]
const SPIN_INNER = [17, 11]
const SPIN_SPEED = 0.55
// The snake: its figure eight's centre and size, its speed, and the gap
// between links.
const SNAKE_X = W / 2
const SNAKE_Y = 60
const SNAKE_A = 58
const SNAKE_B = 26
const SNAKE_SPEED = 0.42
const SNAKE_GAP = 0.27

export const formationMethods = {
  // Which moving formation a stage gets, if any (from stage 6).
  motionFor(this: Game, stage: number): FormMotion {
    if (stage < 6) return "none"
    const sector = Math.floor(stage / 5)
    const beat = stage % 5
    if (beat === 1 && sector % 2 === 1) return "march"
    if (beat === 3 && sector % 3 === 1) return "spin"
    if (beat === 3 && sector % 3 === 2) return "snake"
    return "none"
  },

  // The marching wall: six columns of three rows, like the old invaders.
  marchSpots(this: Game): Spot[] {
    const spots: Spot[] = []
    for (let row = 0; row < 3; row++) {
      for (let col = 0; col < 6; col++) {
        const kind: Kind = row === 0 ? (col === 2 || col === 3 ? "boss" : "butterfly") : row === 1 ? "butterfly" : "bee"
        spots.push({ col, row, kind, x: 35 + col * 18, y: 26 + row * 13 })
      }
    }
    return spots
  },

  // The spinning rings: eight round the outside, four inside.
  spinSpots(this: Game): Spot[] {
    const spots: Spot[] = []
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      spots.push({ col: i % 4, row: i < 4 ? 2 : 3, kind: i % 2 ? "bee" : "butterfly", x: SPIN_X + Math.cos(a) * SPIN_OUTER[0]!, y: SPIN_Y + Math.sin(a) * SPIN_OUTER[1]! })
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4
      spots.push({ col: i, row: i < 2 ? 0 : 1, kind: i % 2 ? "butterfly" : "boss", x: SPIN_X + Math.cos(a) * SPIN_INNER[0]!, y: SPIN_Y + Math.sin(a) * SPIN_INNER[1]! })
    }
    return spots
  },

  // The snake: a boss at its head, then butterflies, then bees. Each link's
  // place along the snake is its column.
  snakeSpots(this: Game): Spot[] {
    const spots: Spot[] = []
    for (let i = 0; i < 14; i++) {
      const kind: Kind = i === 0 ? "boss" : i < 5 ? "butterfly" : "bee"
      const p = this.snakeAt(i)
      spots.push({ col: i, row: i < 5 ? 1 : 2, kind, x: p.x, y: p.y })
    }
    return spots
  },

  snakeAt(this: Game, link: number): { x: number; y: number } {
    const s = this.snakeS - link * SNAKE_GAP
    return { x: SNAKE_X + Math.sin(s) * SNAKE_A, y: SNAKE_Y + Math.sin(s * 2) * SNAKE_B * 0.5 }
  },

  // Where a docked enemy sits in a moving formation (null if the stage's
  // formation doesn't move).
  movingSlot(this: Game, e: Enemy): { x: number; y: number } | null {
    if (this.formMotion === "none" || e.markX < 0) return null
    if (this.formMotion === "march") return { x: e.markX + this.marchX, y: e.markY + this.marchY }
    if (this.formMotion === "snake") return this.snakeAt(e.col)
    // Spinning: each ring turns about the centre, the inner one backwards.
    const dx = e.markX - SPIN_X
    const dy = (e.markY - SPIN_Y) * (SPIN_OUTER[0]! / SPIN_OUTER[1]!)
    const inner = Math.hypot(dx, dy) < 28
    const a = Math.atan2(dy, dx) + this.time * SPIN_SPEED * (inner ? -1.4 : 1)
    const r = inner ? SPIN_INNER : SPIN_OUTER
    return { x: SPIN_X + Math.cos(a) * r[0]!, y: SPIN_Y + Math.sin(a) * r[1]! }
  },

  startFormation(this: Game, motion: FormMotion): void {
    this.formMotion = motion
    this.marchX = 0
    this.marchY = 0
    this.marchDir = 1
    this.marchT = 0
    this.marchNote = 0
    this.snakeS = 0
  },

  /* Each frame: the snake winds on; the wall takes its next step when it is
     due, turning and stepping down at the edges, faster as it thins out. */
  tickFormation(this: Game, dt: number): void {
    if (this.formMotion === "snake") this.snakeS += SNAKE_SPEED * dt
    if (this.formMotion !== "march" || this.mode !== "playing") return
    const rows = this.enemies.filter((e) => e.alive && e.markX >= 0 && e.kind !== "mega")
    if (!rows.length) return
    const share = rows.length / 18
    this.marchT -= dt
    if (this.marchT > 0) return
    this.marchT = MARCH_FAST + (MARCH_SLOW - MARCH_FAST) * clamp(share, 0, 1)
    // Only the ones still in the wall decide where its edges are.
    const docked = rows.filter((e) => e.state === "docked")
    const minX = Math.min(...(docked.length ? docked : rows).map((e) => e.markX))
    const maxX = Math.max(...(docked.length ? docked : rows).map((e) => e.markX))
    const next = this.marchX + this.marchDir * MARCH_STEP
    if (minX + next < 14 || maxX + next > W - 14) {
      this.marchDir *= -1
      this.marchY = Math.min(MARCH_LOW, this.marchY + MARCH_DROP)
    } else this.marchX = next
    this.sfx.marchStep(this.marchNote)
    this.marchNote = (this.marchNote + 1) % 4
  },
}

export type FormationMethods = typeof formationMethods
