import type { Game } from "@/game/engine"
import { DANCE, DANCERS, DANCE_TOTAL, type Enemy, type EnterStyle, H, type Kind, type Spot, type Tint, W, clamp, easeInOut, lerp } from "./shared"
import { type EnvId, sectorFor } from "@/game/sectors"

// Enemy waves: formations, entry paths and the dance stages.
// These are methods of Game; engine.ts attaches them to Game.prototype.
export const wavesMethods = {
  spawnWave(this: Game): void {
    if (this.enemies.some((e) => e.alive && e.kind === "mega")) {
      this.say(`[BOSS SPAWN FAILURE] stage ${this.stage} kept, clearEnemies refused`)
      return
    }
    if (this.mode === "warp" || this.mode === "arrive" || this.mode === "finale" || this.mode === "bonus") {
      this.say(`[GALAXA] ERROR spawn refused during ${this.mode} while stage ${this.stage} is still current`)
      return
    }
    this.wave = "swarm"
    this.reliefSent = false
    this.swept = false
    const pace = this.stage <= 3 ? 1.25 : this.stage <= 6 ? 1.35 : this.stage <= 10 ? 1.25 : Math.max(0.72, 1.08 - (this.stage - 5) * 0.03)
    const calm = this.calm()
    this.startFormation(this.isBossStage() ? "none" : this.motionFor(this.stage))
    const plan = this.wavePlan()
    const shaped = plan.style !== "column" && plan.style !== "pincer" && plan.style !== "drop" && plan.style !== "rise" && plan.style !== "pass"
    if (!plan.pass && !shaped) plan.spots = this.seedPods(plan.spots)
    if (!plan.pass) plan.spots = this.seedMiners(plan.spots)
    if (!plan.pass) plan.spots = this.seedCinders(plan.spots)
    this.enterStyle = plan.style
    const list: Enemy[] = []
    plan.spots.forEach((spot, index) => {
      const shapedX = spot.x
      const fromLeft = shapedX !== undefined ? shapedX < W / 2 : spot.col < 2
      const passFromLeft = index % 2 === 0
      const order =
        plan.style === "vee"
          ? spot.row * 2 + ((shapedX ?? 0) > W / 2 ? 0.7 : 0)
          : plan.style === "cross"
            ? spot.kind === "boss"
              ? 2.4
              : spot.row
            : plan.style === "drop"
              ? Math.floor(index / 2)
              : plan.style === "pincer"
                ? fromLeft
                  ? spot.row
                  : 6 + spot.row
                : index
      list.push(
        this.makeEnemy({
          id: index + 1,
          kind: spot.kind,
          tint:
            spot.kind === "boss"
              ? "cyan"
              : spot.kind === "cinder"
                ? "red"
                : spot.kind === "pod" || spot.kind === "bee"
                ? "gold"
                : spot.side
                  ? spot.side > 0
                    ? "red"
                    : "blue"
                  : spot.row % 2 === 0
                    ? "red"
                    : "blue",
          col: spot.col,
          row: spot.row,
          state: plan.pass ? "dive" : "wait",
          x: plan.pass ? (passFromLeft ? -16 : W + 16) : fromLeft ? -16 : W + 16,
          y: plan.pass ? 30 + spot.row * 18 : -16,
          enterDelay: order * 0.18 * pace,
          diveDelay: plan.pass ? index * 0.22 * pace : 0,
          diveSide: spot.side ?? (plan.pass ? (passFromLeft ? 1 : -1) : fromLeft ? -1 : 1),
          diveDur: 2.6 * calm,
          originX: plan.pass ? (passFromLeft ? -16 : W + 16) : 0,
          originY: plan.pass ? 30 + spot.row * 18 : 0,
          onePass: plan.pass,
          pattern: plan.pass ? 4 : 0,
          markX: shapedX ?? -1,
          markY: spot.y ?? -1,
          hp: this.durability(spot.kind, "gold", spot.row, spot.col),
          hpMax: this.durability(spot.kind, "gold", spot.row, spot.col),
        }),
      )
    })
    this.enemies = list
    this.bossState = "NO_BOSS"
    this.planEvents()
    this.say(`[STAGE] ${this.stage} bossStage=${this.isBossStage()}`)
    this.say(`[STAGE START] currentStage = ${this.stage} isBossStage = ${this.isBossStage()}`)
    this.say(`[BOSS CHECK] stage=${this.stage} bossStage=${this.isBossStage()}`)
  },

  wavePlan(this: Game): { spots: Spot[]; pass: boolean; style: EnterStyle } {
    const env = sectorFor(this.stage).env
    const beat = this.stage % 5
    // Some stages get a moving formation instead (see formations.ts).
    const motion = this.motionFor(this.stage)
    if (motion === "march") return { style: "file", pass: false, spots: this.marchSpots() }
    if (motion === "spin") return { style: "ring", pass: false, spots: this.spinSpots() }
    if (motion === "snake") return { style: "spiral", pass: false, spots: this.snakeSpots() }
    if (beat === 0) return { style: this.guardStyle(env), pass: false, spots: this.guardSpots(env) }
    if (beat === 2 || beat === 3) return { style: this.shapeStyle(env, beat), pass: false, spots: this.shapeSpots(env, beat) }
    // (Worlds 3, 4 and 5: the last stage before the boss is a full
    // formation, not a fly-by: it runs straight into the boss stage, and the
    // blizzard needs time to blow.)
    const pass = beat === 4 && env !== "sun" && env !== "magma" && env !== "war" && env !== "grave" && env !== "frost"
    const style: EnterStyle = pass ? "pass" : env === "magma" ? "rise" : env === "sun" ? "loop" : env === "rocks" || env === "frost" || env === "war" ? "pincer" : "column"
    const spot = (col: number, row: number, kind: Kind) => ({ col, row, kind })
    if (env === "magma" && beat === 1) {
      return {
        style,
        pass: false,
        spots: [
          spot(1, 0, "boss"),
          spot(2, 0, "boss"),
          spot(0, 1, "butterfly"),
          spot(1, 1, "bee"),
          spot(2, 1, "bee"),
          spot(3, 1, "butterfly"),
          spot(0, 2, "bee"),
          spot(3, 2, "bee"),
        ],
      }
    }
    if (env === "magma" && beat === 4) {
      const spots = []
      for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 4; col++) {
          if (row === 2 && (col === 0 || col === 3)) continue
          spots.push(spot(col, row, row === 0 ? "butterfly" : row === 1 && (col === 1 || col === 2) ? "boss" : "bee"))
        }
      }
      return { spots, pass: false, style }
    }
    if (pass) {
      return {
        style,
        pass: true,
        spots: [0, 1, 2, 3, 4, 5].map((i) => spot(i % 3, Math.floor(i / 3), i < 2 ? "butterfly" : "bee")),
      }
    }
    if (beat === 1) {
      const spots = []
      for (let col = 0; col < 4; col++) {
        spots.push(spot(col, 0, col === 1 || col === 2 ? "boss" : "butterfly"))
        spots.push(spot(col, 1, "bee"))
      }
      return { spots, pass: false, style }
    }
    const spots = []
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) spots.push(spot(col, row, row === 0 ? "boss" : row === 1 ? "butterfly" : "bee"))
    }
    return { spots, pass: false, style }
  },

  shapeStyle(this: Game, env: EnvId, beat: number): EnterStyle {
    if (env === "planets") return beat === 2 ? "vee" : "cross"
    if (env === "rocks") return beat === 2 ? "ring" : "spiral"
    if (env === "war") return beat === 2 ? "arrow" : "twin"
    if (env === "grave") return beat === 2 ? "arc" : "diamond"
    if (env === "frost") return beat === 2 ? "stair" : "wall"
    if (env === "magma") return beat === 2 ? "lift" : "claw"
    return beat === 2 ? "burst" : "file"
  },

  guardStyle(this: Game, env: EnvId): EnterStyle {
    if (env === "planets") return "vee"
    if (env === "rocks") return "ring"
    if (env === "war") return "arrow"
    if (env === "grave") return "arc"
    if (env === "frost") return "wall"
    if (env === "magma") return "claw"
    return "file"
  },

  shapeSpots(this: Game, env: EnvId, beat: number): Spot[] {
    const style = this.shapeStyle(env, beat)
    if (style === "vee" || style === "lift") return this.veeSpots()
    if (style === "cross") return this.crossSpots()
    if (style === "ring") return this.ringSpots(false)
    if (style === "spiral") return this.spiralSpots()
    if (style === "arrow") return this.arrowSpots(false)
    if (style === "twin") return this.twinSpots()
    if (style === "arc") return this.arcSpots(false)
    if (style === "diamond") return this.diamondSpots()
    if (style === "stair") return this.stairSpots()
    if (style === "wall") return this.wallSpots(false)
    if (style === "claw") return this.clawSpots(false)
    if (style === "burst") return this.burstSpots()
    return this.fileSpots(false)
  },

  guardSpots(this: Game, env: EnvId): Spot[] {
    const style = this.guardStyle(env)
    if (style === "vee") return this.veeSpots().slice(0, 5)
    if (style === "ring") return this.ringSpots(true)
    if (style === "arrow") return this.arrowSpots(true)
    if (style === "arc") return this.arcSpots(true)
    if (style === "wall") return this.wallSpots(true)
    if (style === "claw") return this.clawSpots(true)
    return this.fileSpots(true)
  },

  mark(this: Game, col: number, row: number, kind: Kind, x: number, y: number, side = 0): Spot {
    return { col, row, kind, x: Math.round(x), y: Math.round(y), side }
  },

  veeSpots(this: Game): { col: number; row: number; kind: Kind; x: number; y: number; side: number }[] {
    const at = (col: number, row: number, kind: Kind, x: number, y: number, side = 0) => ({ col, row, kind, x, y, side })
    return [
      at(3, 0, "boss", 80, 26),
      at(2, 1, "butterfly", 58, 40, -1),
      at(4, 1, "butterfly", 102, 40, 1),
      at(1, 2, "bee", 36, 54),
      at(5, 2, "bee", 124, 54),
      at(0, 3, "pod", 16, 70),
      at(6, 3, "pod", 144, 70),
    ]
  },

  crossSpots(this: Game): { col: number; row: number; kind: Kind; x: number; y: number; side: number }[] {
    const at = (col: number, row: number, kind: Kind, x: number, y: number, side = 0) => ({ col, row, kind, x, y, side })
    return [
      at(3, 0, "boss", 80, 34),
      at(0, 1, "bee", 22, 28, 1),
      at(6, 1, "bee", 138, 28, -1),
      at(1, 2, "butterfly", 56, 44, 1),
      at(5, 2, "butterfly", 104, 44, -1),
      at(2, 3, "butterfly", 104, 62, 1),
      at(4, 3, "butterfly", 56, 62, -1),
      at(3, 4, "pod", 142, 80, 1),
      at(0, 4, "pod", 18, 80, -1),
    ]
  },

  ringSpots(this: Game, guard: boolean): Spot[] {
    const spots = [this.mark(2, 2, "boss", 80, 34, 0)]
    const n = guard ? 5 : 6
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + (i / n) * Math.PI * 2
      const x = 80 + Math.cos(a) * 36
      const y = 42 + Math.sin(a) * 20
      const kind: Kind = !guard && i === n - 1 ? "pod" : i % 2 === 0 ? "butterfly" : "bee"
      const front = Math.sin(a) > 0.35
      spots.push(this.mark(i, front ? 0 : 1, kind, clamp(x, 18, 142), clamp(y, 22, 74), x < 80 ? -1 : 1))
    }
    return spots
  },

  spiralSpots(this: Game): Spot[] {
    const spots: Spot[] = []
    for (let i = 0; i < 7; i++) {
      const t = i / 6
      const a = t * Math.PI * 2.2
      const r = 48 - t * 32
      const x = 80 + Math.cos(a) * r
      const y = 36 + Math.sin(a) * r * 0.5
      const kind: Kind = i === 3 ? "boss" : i === 6 ? "pod" : i % 2 ? "bee" : "butterfly"
      spots.push(this.mark(i, i, kind, clamp(x, 18, 142), clamp(y, 22, 76), x < 80 ? -1 : 1))
    }
    return spots
  },

  arrowSpots(this: Game, guard: boolean): Spot[] {
    const full = [
      this.mark(2, 0, "boss", 80, 72, 0),
      this.mark(1, 1, "butterfly", 58, 54, -1),
      this.mark(3, 1, "butterfly", 102, 54, 1),
      this.mark(0, 2, "bee", 38, 38, -1),
      this.mark(4, 2, "bee", 122, 38, 1),
      this.mark(0, 3, "pod", 20, 24, -1),
      this.mark(4, 3, "pod", 140, 24, 1),
    ]
    return guard ? full.slice(0, 5) : full
  },

  twinSpots(this: Game): Spot[] {
    const kinds: Kind[] = ["boss", "butterfly", "bee", "pod"]
    const spots: Spot[] = []
    kinds.forEach((kind, row) => {
      const y = 24 + row * 14
      spots.push(this.mark(0, row, kind, 36, y, -1))
      spots.push(this.mark(3, row, kind, 124, y, 1))
    })
    return spots
  },

  arcSpots(this: Game, guard: boolean): Spot[] {
    const xs = guard ? [28, 56, 80, 104, 132] : [18, 42, 66, 94, 118, 142]
    const kinds: Kind[] = guard
      ? ["bee", "butterfly", "boss", "butterfly", "bee"]
      : ["pod", "bee", "butterfly", "boss", "butterfly", "pod"]
    return xs.map((x, i) => {
      const t = i / (xs.length - 1)
      const y = 66 - Math.sin(t * Math.PI) * 34
      return this.mark(i, y > 52 ? 0 : 1, kinds[i] ?? "bee", x, y, x < 80 ? -1 : 1)
    })
  },

  diamondSpots(this: Game): Spot[] {
    return [
      this.mark(2, 1, "boss", 80, 46, 0),
      this.mark(2, 0, "pod", 80, 22, 0),
      this.mark(0, 0, "pod", 36, 46, -1),
      this.mark(4, 0, "pod", 124, 46, 1),
      this.mark(2, 0, "pod", 80, 70, 0),
      this.mark(1, 1, "butterfly", 58, 34, -1),
      this.mark(3, 1, "butterfly", 102, 34, 1),
      this.mark(1, 2, "bee", 58, 58, -1),
      this.mark(3, 2, "bee", 102, 58, 1),
    ]
  },

  stairSpots(this: Game): Spot[] {
    const kinds: Kind[] = ["butterfly", "bee", "boss", "bee", "butterfly", "pod"]
    return kinds.map((kind, i) => this.mark(i, 5 - i, kind, 22 + i * 22, 22 + i * 10, i % 2 === 0 ? -1 : 1))
  },

  wallSpots(this: Game, guard: boolean): Spot[] {
    const xs = guard ? [24, 52, 108, 136] : [16, 40, 64, 96, 120, 144]
    const spots = xs.map((x, i) =>
      this.mark(i, i === 0 || i === xs.length - 1 ? 0 : 1, i % 2 ? "bee" : "butterfly", x, 44, x < 80 ? -1 : 1),
    )
    spots.push(this.mark(2, 2, "boss", 80, 26, 0))
    return spots
  },

  clawSpots(this: Game, guard: boolean): Spot[] {
    const left = [
      [20, 24],
      [40, 42],
      [58, 58],
      [72, 72],
    ]
    const right = [
      [140, 24],
      [120, 42],
      [102, 58],
      [88, 72],
    ]
    const kinds: Kind[] = ["butterfly", "bee", "bee", "pod"]
    const spots = [this.mark(2, 2, "boss", 80, 28, 0)]
    const n = guard ? 2 : 4
    for (let i = 0; i < n; i++) {
      const L = left[i] ?? [20, 24]
      const R = right[i] ?? [140, 24]
      const row = i === n - 1 ? 0 : 1
      spots.push(this.mark(0, row, kinds[i] ?? "bee", L[0], L[1], -1))
      spots.push(this.mark(4, row, kinds[i] ?? "bee", R[0], R[1], 1))
    }
    return spots
  },

  burstSpots(this: Game): Spot[] {
    const spots = [this.mark(2, 2, "boss", 80, 40, 0)]
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + (i / 6) * Math.PI * 2
      const x = 80 + Math.cos(a) * 40
      const y = 42 + Math.sin(a) * 22
      const kind: Kind = i === 2 || i === 5 ? "pod" : i % 2 ? "bee" : "butterfly"
      spots.push(this.mark(i, 0, kind, clamp(x, 18, 142), clamp(y, 20, 74), x < 80 ? -1 : 1))
    }
    return spots
  },

  fileSpots(this: Game, guard: boolean): Spot[] {
    const kinds: Kind[] = guard ? ["butterfly", "boss", "bee", "pod"] : ["butterfly", "bee", "boss", "bee", "butterfly", "pod"]
    return kinds.map((kind, i) => this.mark(2, i === 0 ? 0 : i, kind, 80, 22 + i * 12, i % 2 === 0 ? -1 : 1))
  },

  seedPods(this: Game, spots: { col: number; row: number; kind: Kind }[]): { col: number; row: number; kind: Kind }[] {
    if (this.stage < 2) return spots
    const next = spots.map((spot) => ({ ...spot }))
    const bees = next.filter((spot) => spot.kind === "bee").sort((a, b) => b.row - a.row || a.col - b.col)
    const left = bees.find((spot) => spot.col <= 1)
    const right = bees.find((spot) => spot.col >= 2 && spot !== left)
    if (left) left.kind = "pod"
    if (right) right.kind = "pod"
    else if (!left && bees[0]) bees[0].kind = "pod"
    return next
  },

  durability(this: Game, kind: Kind, tint: Tint, row: number, col: number): number {
    if (kind === "pod") return 1
    const elite = (this.stage >= 6 && row === 2 && col === 2) || (this.stage >= 11 && row === 1 && col === 2)
    if (elite) return 3
    if (kind === "boss") return this.stage < 6 ? 2 : 3
    if (kind === "butterfly" || kind === "miner") return 2
    return 1
  },

  spawnDance(this: Game): void {
    this.ufo = null
    this.meteors = []
    this.showerT = -1
    this.showerMarks = []
    this.evUfoAt = -1
    this.evShowerAt = -1
    this.danceFlip = Math.random() < 0.5 ? -1 : 1
    this.danceLag = 0.92 + Math.random() * 0.16
    this.danceShift = Math.round((Math.random() - 0.5) * 8)
    this.danceAge = 0
    this.danceMark = -1
    this.danceT = DANCE_TOTAL / this.danceLag
    const list: Enemy[] = []
    for (let i = 0; i < DANCERS; i++) {
      const fromLeft = i % 2 === 0
      list.push(
        this.makeEnemy({
          id: i + 1,
          kind: "dancer",
          tint: i % 2 === 0 ? "red" : "blue",
          col: i,
          row: 0,
          state: "dance",
          x: fromLeft ? -16 : W + 16,
          y: 18 + (i % 4) * 16,
          originX: fromLeft ? -16 : W + 16,
          originY: 18 + (i % 4) * 16,
        }),
      )
    }
    this.enemies = list
  },

  makeEnemy(
    this: Game,
    partial: Pick<Enemy, "id" | "kind" | "tint" | "col" | "row" | "state" | "x" | "y"> & Partial<Enemy>,
  ): Enemy {
    return {
      t: 0,
      alive: true,
      enterDelay: 0,
      diveDelay: 0,
      diveSide: 1,
      diveDur: 3,
      originX: 0,
      originY: 0,
      aimX: W / 2,
      shotA: false,
      shotB: false,
      capture: false,
      holding: false,
      fuse: -1,
      hp: 1,
      hpMax: 1,
      hurt: 0,
      pattern: 0,
      onePass: false,
      core: 0,
      open: false,
      markX: -1,
      markY: -1,
      ...partial,
    }
  },

  slot(this: Game, e: Enemy): { x: number; y: number } {
    const moving = this.movingSlot(e)
    if (moving) return moving
    if (e.markX >= 0) {
      const sway = Math.sin(this.time * 0.85) * 1.4
      return { x: clamp(e.markX + sway, 12, W - 12), y: e.markY }
    }
    const env = this.envId || sectorFor(this.stage).env
    const amp = Math.min(7, 3 + this.stage * 0.3)
    const breathe = Math.sin(this.time * 0.9 - e.row * 0.5) * amp
    let x = 32 + e.col * 24
    let y = 28 + e.row * 13
    if (env === "rocks") {
      x = 28 + e.col * 26
      y = 26 + e.row * 12 + Math.abs(e.col - 1.5) * 5
    } else if (env === "war") {
      x = 26 + e.col * 22 + e.row * 7
      y = 28 + e.row * 12
    } else if (env === "grave") {
      x = 30 + e.col * 24
      y = 24 + e.row * 12 + Math.abs(e.col - 1.5) * 6
    } else if (env === "frost") {
      x = 40 + e.col * 18
      y = 24 + e.row * 11
    } else if (env === "magma") {
      x = 24 + e.col * 30
      y = 22 + e.row * 12
    } else if (env === "sun") {
      x = 22 + e.col * 28
      y = 34 + e.row * 10
    } else if (e.col === 1 || e.col === 2) {
      y -= 4
    }
    return { x: clamp(x + breathe, 18, W - 18), y }
  },

  sampleEnter(this: Game, e: Enemy, u: number, slotX: number, slotY: number): { x: number; y: number } {
    if (this.crawlsOut(e)) return this.sampleCrawl(e, u, slotX, slotY)
    if (this.enterStyle === "vee") return this.sampleVee(e, u, slotX, slotY)
    if (this.enterStyle === "cross") return this.sampleCross(e, u, slotX, slotY)
    if (this.enterStyle === "pincer") return this.samplePincer(e, u, slotX, slotY)
    if (this.enterStyle === "drop") return this.sampleDrop(u, slotX, slotY, e.col)
    if (this.enterStyle === "rise") return this.sampleRise(u, slotX, slotY, e.col)
    if (this.enterStyle === "column") return this.sampleColumn(e, u, slotX, slotY)
    return this.sampleLoop(e, u, slotX, slotY)
  },

  sampleLoop(this: Game, e: Enemy, u: number, slotX: number, slotY: number): { x: number; y: number } {
    const style = this.enterStyle
    const spin = e.diveSide < 0 ? 1 : -1
    let fromX = e.diveSide < 0 ? -22 : W + 22
    let fromY = slotY
    const turns = style === "spiral" ? 2 : 1
    if (e.diveSide === 0) {
      fromX = slotX
      fromY = -24
    } else if (style === "ring" || style === "burst") {
      fromX = slotX + (e.diveSide < 0 ? -40 : 40)
      fromY = -18
    } else if (style === "lift") {
      fromY = 156
    } else if (style === "arrow" || style === "file") {
      fromY = -18
    } else if (style === "claw" || style === "arc" || style === "stair") {
      fromY = Math.max(8, slotY - 24)
    }
    if (u < 0.72) {
      const k = u / 0.72
      const baseX = lerp(fromX, slotX, easeInOut(k))
      const baseY = lerp(fromY, slotY, style === "lift" ? k * k : k)
      const rad = Math.sin(k * Math.PI) * (turns === 2 ? 18 : 14)
      const ang = k * Math.PI * 2 * turns * spin
      return { x: baseX + Math.cos(ang) * rad, y: baseY + Math.sin(ang) * rad * 0.75 }
    }
    const k = easeInOut((u - 0.72) / 0.28)
    return { x: slotX, y: lerp(slotY + 4, slotY, k) }
  },

  sampleVee(this: Game, e: Enemy, u: number, slotX: number, slotY: number): { x: number; y: number } {
    const center = e.kind === "boss"
    const left = slotX < W / 2
    const fromX = center ? W / 2 : left ? -18 : W + 18
    const fromY = center ? -20 : slotY + 28
    if (u < 0.62) {
      const k = easeInOut(u / 0.62)
      const bow = center ? 0 : Math.sin(k * Math.PI) * (left ? -16 : 16)
      return { x: lerp(fromX, slotX, k) + bow, y: lerp(fromY, slotY + 8, k) }
    }
    const k = easeInOut((u - 0.62) / 0.38)
    return { x: slotX, y: lerp(slotY + 8, slotY, k) }
  },

  sampleCross(this: Game, e: Enemy, u: number, slotX: number, slotY: number): { x: number; y: number } {
    const fromX = e.diveSide > 0 ? -18 : e.diveSide < 0 ? W + 18 : W / 2
    const fromY = e.diveSide === 0 ? -22 : -14
    const k = easeInOut(Math.min(1, u))
    const bow = Math.sin(k * Math.PI) * 10 * (e.diveSide > 0 ? -1 : e.diveSide < 0 ? 1 : 0)
    return { x: lerp(fromX, slotX, k) + bow, y: lerp(fromY, slotY, k) }
  },

  sampleColumn(this: Game, e: Enemy, u: number, slotX: number, slotY: number): { x: number; y: number } {
    const left = e.diveSide < 0
    const fromX = left ? -22 : W + 22
    const spin = left ? 1 : -1
    if (u < 0.7) {
      const k = u / 0.7
      const baseX = lerp(fromX, slotX, easeInOut(k))
      const baseY = lerp(slotY + 8, slotY, k)
      const rad = Math.sin(k * Math.PI) * 16
      const ang = k * Math.PI * 2 * spin
      return { x: baseX + Math.cos(ang) * rad, y: baseY + Math.sin(ang) * rad * 0.7 }
    }
    const k = easeInOut((u - 0.7) / 0.3)
    return { x: slotX, y: lerp(slotY + 4, slotY, k) }
  },

  samplePincer(this: Game, e: Enemy, u: number, slotX: number, slotY: number): { x: number; y: number } {
    const left = e.diveSide < 0
    const sx = left ? -14 : W + 14
    const mid = W / 2 + (left ? -10 : 10)
    if (u < 0.42) {
      const k = u / 0.42
      return { x: lerp(sx, mid, k) + Math.sin(k * Math.PI * 2) * 12, y: lerp(-12, 72, k) }
    }
    const k = easeInOut((u - 0.42) / 0.58)
    return { x: lerp(mid, slotX, k), y: lerp(72, slotY, k) - Math.sin(k * Math.PI) * 8 }
  },

  sampleDrop(this: Game, u: number, slotX: number, slotY: number, _col: number): { x: number; y: number } {
    if (u < 0.64) {
      const k = u / 0.64
      return { x: slotX + Math.sin(k * Math.PI * 2) * 16, y: lerp(-18, slotY + 14, k * k) }
    }
    const k = easeInOut((u - 0.64) / 0.36)
    return { x: slotX, y: lerp(slotY + 14, slotY, k) }
  },

  sampleRise(this: Game, u: number, slotX: number, slotY: number, col: number): { x: number; y: number } {
    const vent = clamp(24 + col * 36, 22, W - 22)
    const sway = (col % 2 === 0 ? 1 : -1) * 8
    if (u < 0.7) {
      const k = u / 0.7
      const climb = k * k
      return {
        x: lerp(vent, slotX, climb) + Math.sin(k * Math.PI) * sway,
        y: lerp(152, slotY + 6, climb),
      }
    }
    const k = easeInOut((u - 0.7) / 0.3)
    return { x: slotX, y: lerp(slotY + 6, slotY, k) }
  },

  sampleDive(this: Game, e: Enemy, u: number): { x: number; y: number } {
    if (e.pattern === 4) return this.samplePass(e, u)
    if (e.pattern === 9) return this.sampleAmbush(e, u)
    if (e.kind === "butterfly") return this.sampleWide(e, u)
    if (e.pattern === 1) return this.sampleCurve(e, u)
    if (e.pattern === 2) return this.sampleFake(e, u)
    const side = e.diveSide
    const amp = e.pattern === 3 ? 1.5 : 1
    const slot = this.slot(e)
    if (u < 0.22) {
      const k = u / 0.22
      return {
        x: e.originX + Math.sin(k * Math.PI) * 22 * side * amp,
        y: e.originY + k * k * 32,
      }
    }
    if (u < 0.74) {
      const k = (u - 0.22) / 0.52
      const y0 = e.originY + 32
      return {
        x: lerp(e.originX, e.aimX, k) + Math.sin(k * Math.PI) * 28 * side * amp,
        y: y0 + k * (H + 12 - y0),
      }
    }
    if (e.onePass) return { x: e.aimX, y: H + 28 }
    const k = clamp((u - 0.74) / 0.26, 0, 1)
    const eased = 1 - (1 - k) * (1 - k)
    return {
      x: lerp(e.aimX, slot.x, eased),
      y: lerp(-14, slot.y, eased),
    }
  },

  samplePass(this: Game, e: Enemy, u: number): { x: number; y: number } {
    const fromLeft = e.diveSide > 0
    const line = 36 + e.row * 16
    return {
      x: lerp(fromLeft ? -18 : W + 18, fromLeft ? W + 22 : -22, u),
      y: line + Math.sin(u * Math.PI * 2) * 18,
    }
  },

  sampleWide(this: Game, e: Enemy, u: number): { x: number; y: number } {
    const side = e.diveSide < 0 ? -1 : 1
    const slot = this.slot(e)
    if (u < 0.16) {
      const k = u / 0.16
      return {
        x: e.originX + Math.sin(k * Math.PI) * 12 * side,
        y: e.originY + k * k * 20,
      }
    }
    if (u < 0.76) {
      const k = (u - 0.16) / 0.6
      return {
        x: clamp(lerp(e.originX, e.aimX, k) + Math.sin(k * Math.PI * 2) * 48 * side, 8, W - 8),
        y: lerp(e.originY + 20, H + 6, k),
      }
    }
    const k = easeInOut(clamp((u - 0.76) / 0.24, 0, 1))
    return {
      x: lerp(clamp(e.aimX, 8, W - 8), slot.x, k),
      y: lerp(-16, slot.y, k),
    }
  },

  sampleCurve(this: Game, e: Enemy, u: number): { x: number; y: number } {
    const side = e.diveSide
    const slot = this.slot(e)
    if (u < 0.72) {
      const k = u / 0.72
      return {
        x: clamp(e.originX + Math.sin(k * Math.PI * 2) * 30 * side, 12, W - 12),
        y: lerp(e.originY, H + 10, k),
      }
    }
    const k = easeInOut(clamp((u - 0.72) / 0.28, 0, 1))
    return {
      x: lerp(clamp(e.originX, 12, W - 12), slot.x, k),
      y: lerp(-14, slot.y, k),
    }
  },

  sampleFake(this: Game, e: Enemy, u: number): { x: number; y: number } {
    const side = e.diveSide
    const slot = this.slot(e)
    const dip = Math.min(e.originY + 64, 108)
    if (u < 0.4) {
      const k = easeInOut(u / 0.4)
      return {
        x: e.originX + Math.sin(k * Math.PI) * 16 * side,
        y: lerp(e.originY, dip, k),
      }
    }
    const k = easeInOut(clamp((u - 0.4) / 0.6, 0, 1))
    return {
      x: lerp(e.originX + 14 * side, slot.x, k),
      y: lerp(dip, slot.y, k),
    }
  },

  updateDance(this: Game, e: Enemy, dt: number): void {
    const prevX = e.x
    const prevY = e.y
    const p = this.danceAt(e.col, this.danceAge * this.danceLag)
    if (this.danceAge < 0.45) {
      const u = easeInOut(this.danceAge / 0.45)
      e.x = lerp(e.originX, p.x, u)
      e.y = lerp(e.originY, p.y, u)
    } else {
      e.x = p.x
      e.y = p.y
      e.originX = prevX
      e.originY = prevY
    }
    const step = this.danceIndex(this.danceAge * this.danceLag)
    if (e.col === 0 && step !== this.danceMark) {
      this.danceMark = step
      this.burst(W / 2, 58, "#f4f4f4", 5)
    }
    void dt
  },

  danceIndex(this: Game, age: number): number {
    let t = age
    for (let i = 0; i < DANCE.length; i++) {
      const dur = DANCE[i]?.dur ?? 1
      if (t <= dur || i === DANCE.length - 1) return i
      t -= dur
    }
    return 0
  },

  danceAt(this: Game, i: number, age: number): { x: number; y: number } {
    let t = age
    let idx = 0
    for (const step of DANCE) {
      if (t <= step.dur || idx === DANCE.length - 1) {
        const u = clamp(t / step.dur, 0, 1)
        const cur = this.danceShape(idx, i, u)
        if (idx > 0 && t < 0.32) {
          const prev = this.danceShape(idx - 1, i, 1)
          const k = easeInOut(t / 0.32)
          return { x: lerp(prev.x, cur.x, k), y: lerp(prev.y, cur.y, k) }
        }
        return cur
      }
      t -= step.dur
      idx += 1
    }
    return { x: W / 2, y: 40 }
  },

  danceShape(this: Game, step: number, i: number, u: number): { x: number; y: number } {
    const n = DANCERS
    const flip = this.danceFlip
    const shift = this.danceShift
    const slot = (i - (n - 1) / 2)
    if (step === 0) {
      const ang = u * Math.PI * 3.2 * flip + (i / n) * Math.PI * 2
      const rad = 8 + Math.sin(u * Math.PI) * 34
      const leave = u > 0.82 ? (u - 0.82) * 70 : 0
      return {
        x: clamp(W / 2 + shift + Math.cos(ang) * rad, 10, W - 10),
        y: 70 + Math.sin(ang) * rad * 0.48 - leave,
      }
    }
    if (step === 1) {
      const across = u < 0.5 ? u / 0.5 : 1 - (u - 0.5) / 0.5
      const travel = flip > 0 ? across : 1 - across
      const base = lerp(36, W - 36, travel)
      return {
        x: clamp(base + Math.sin(across * Math.PI * 2 + i * 0.7) * 16, 10, W - 10),
        y: 28 + (i / (n - 1)) * 62 + Math.sin(across * Math.PI * 2 + i) * 6,
      }
    }
    if (step === 2) {
      const group = i < n / 2 ? 0 : 1
      const j = i % (n / 2)
      const phase = group * Math.PI + j * 0.55
      const th = u * Math.PI * 2 * flip + phase
      const s = Math.sin(th)
      const c = Math.cos(th)
      const den = 1 + s * s
      return {
        x: clamp(W / 2 + shift * 0.3 + (42 * c) / den, 12, W - 12),
        y: 62 + (26 * s * c) / den,
      }
    }
    if (step === 3) {
      const half = n / 2
      const side = i < half ? -1 : 1
      const j = i % half
      const spread = j - (half - 1) / 2
      if (u < 0.16) return { x: W / 2 + slot * 8, y: 52 }
      if (u < 0.72) {
        const k = (u - 0.16) / 0.56
        const ang = k * Math.PI
        const reach = 30 + j * 9
        return {
          x: clamp(W / 2 + Math.sin(ang) * reach * side * flip, 10, W - 10),
          y: 40 + spread * 9 + (1 - Math.cos(ang)) * 20,
        }
      }
      const k = (u - 0.72) / 0.28
      return {
        x: lerp(W / 2 + 56 * side * flip, W / 2 + slot * 8, k),
        y: lerp(40 + spread * 9 + 18, 50, k),
      }
    }
    if (step === 4) {
      const ang = (i / n) * Math.PI * 2 + u * 0.8 * flip
      const breathe = 0.28 + 0.72 * Math.abs(Math.sin(u * Math.PI * 1.5))
      const rad = 8 + breathe * 30
      return {
        x: clamp(W / 2 + Math.cos(ang) * rad, 10, W - 10),
        y: 66 + Math.sin(ang) * rad * 0.58,
      }
    }
    if (step === 5) {
      const start = 0.08 + (i / n) * 0.62
      const local = (u - start) / 0.3
      const homeX = 16 + (i / (n - 1)) * (W - 32)
      const homeY = 32
      if (local <= 0) return { x: homeX, y: homeY }
      const side = (i % 2 === 0 ? 1 : -1) * flip
      const loops = 1 + (i % 3)
      if (local < 1) {
        const depth = 128 + (i % 4) * 12
        return {
          x: clamp(lerp(homeX, W / 2 + side * (16 + (i % 4) * 10), local) + Math.sin(local * Math.PI * loops) * 16 * side, 8, W - 8),
          y: lerp(homeY, depth, Math.sin(local * Math.PI * 0.92)),
        }
      }
      const k = Math.min(1, (local - 1) / 0.45)
      const endX = clamp(W / 2 + side * (16 + (i % 4) * 10), 8, W - 8)
      return { x: lerp(endX, homeX, k), y: lerp(118, -12, k) }
    }
    const formX = W / 2 + slot * 14
    const formY = 44 + Math.abs(slot) * 7
    const fromX = i % 2 === 0 ? -12 : W + 12
    const fromY = 24 + (i % 4) * 22
    if (u < 0.34) {
      const k = easeInOut(u / 0.34)
      return { x: lerp(fromX, formX, k), y: lerp(fromY, formY, k) }
    }
    if (u < 0.68) return { x: formX, y: formY }
    const k = (u - 0.68) / 0.32
    return {
      x: clamp(formX + slot * 10 * k, -8, W + 8),
      y: formY - k * 70,
    }
  },
}

export type WavesMethods = typeof wavesMethods
