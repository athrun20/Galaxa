// Player ship designs. Every design has the same footprint as the classic ship
// (9x6 base, 11x6 spread, 9x8 lance, 11x6 rapid), so drawing offsets and the
// hitbox are unchanged: a design changes only how the ship looks.
import { LANCE_SHIP, PAL, PLAYER, RAPID_SHIP, SPREAD_SHIP } from "./sprites"

export type ShipId = "classic" | "hornet" | "viper" | "nova" | "phantom" | "royal" | "comet" | "ember" | "storm" | "phoenix" | "gauntlet" | "infinity"

export type Goal =
  | { kind: "start" }
  | { kind: "boss"; count: number } // different boss stages beaten, across all games
  | { kind: "score"; points: number } // in one game
  | { kind: "gems"; count: number } // different power-ups caught in one game
  | { kind: "clears"; count: number } // stages cleared in one game
  | { kind: "reach"; stage: number } // reach a stage in one game started from stage 1
  | { kind: "max" } // power a gun up to MAX (level 3)
  | { kind: "novas"; count: number } // fire the Nova this many times in one game
  | { kind: "ending" } // finish the story (beat the Phoenix)
  | { kind: "rush" } // clear the Boss Rush
  | { kind: "endless"; stage: number } // reach this stage in Endless

export type ShipDesign = {
  id: ShipId
  name: string
  goal: Goal
  pal: Record<string, string>
  base: readonly string[]
  spread: readonly string[]
  lance: readonly string[]
  rapid: readonly string[]
}

// Weapon parts are added in the weapon's own colour (spread Y, lance C,
// rapid R) so a power-up reads the same whichever ship you fly.
function pad(rows: readonly string[]) {
  return rows.map((r) => `.${r}.`)
}

function put(rows: string[], marks: [number, number][], ch: string) {
  for (const [y, x] of marks) {
    const row = rows[y]
    if (row === undefined) continue
    rows[y] = row.slice(0, x) + ch + row.slice(x + 1)
  }
  return rows
}

function spreadOf(base: readonly string[]) {
  return put(
    pad(base),
    [
      [0, 0],
      [0, 10],
      [1, 1],
      [1, 9],
      [2, 0],
      [2, 1],
      [2, 9],
      [2, 10],
      [5, 0],
      [5, 10],
    ],
    "Y",
  )
}

function lanceOf(base: readonly string[]) {
  const body = put([...base], [[0, 4]], "C")
  return ["....C....", "....C....", ...body]
}

function rapidOf(base: readonly string[]) {
  return put(
    pad(base),
    [
      [0, 0],
      [0, 10],
      [1, 1],
      [1, 2],
      [1, 8],
      [1, 9],
      [2, 1],
      [2, 9],
      [3, 0],
      [3, 1],
      [3, 9],
      [3, 10],
      [5, 0],
      [5, 10],
    ],
    "R",
  )
}

function design(id: ShipId, name: string, goal: Goal, pal: Record<string, string>, base: readonly string[]): ShipDesign {
  return { id, name, goal, pal: { ...PAL, ...pal }, base, spread: spreadOf(base), lance: lanceOf(base), rapid: rapidOf(base) }
}

export const SHIPS: readonly ShipDesign[] = [
  { id: "classic", name: "Classic", goal: { kind: "start" }, pal: PAL, base: PLAYER, spread: SPREAD_SHIP, lance: LANCE_SHIP, rapid: RAPID_SHIP },
  design("hornet", "Hornet", { kind: "boss", count: 1 }, { K: "#5a4a18" }, ["....Y....", "...AYA...", "..AKAKA..", ".AAACAAA.", "AKAKAKAKA", "A...A...A"]),
  design("viper", "Viper", { kind: "score", points: 30000 }, {}, ["....C....", "....W....", "...CWC...", "..BCWCB..", ".BBCWCBB.", "B..B.B..B"]),
  design("nova", "Nova", { kind: "gems", count: 3 }, { N: "#4fe08a" }, ["....N....", "...NWN...", ".N.NWN.N.", "NN.NCN.NN", "NNNNNNNNN", "N..N.N..N"]),
  design("phantom", "Phantom", { kind: "clears", count: 10 }, { V: "#a46cff", P: "#e2c8ff" }, ["....P....", "...VPV...", "..VVPVV..", ".VVVCVVV.", "VV.VVV.VV", "V...V...V"]),
  design("royal", "Royal", { kind: "boss", count: 3 }, { M: "#ff5ac8" }, ["....Y....", "...MYM...", "M.MMWMM.M", "MMMMCMMMM", ".MMYMYMM.", ".Y.M.M.Y."]),
  // The later ships, for the later worlds and the extra modes.
  design("comet", "Comet", { kind: "reach", stage: 21 }, { I: "#9ee7ff" }, ["....W....", "...IWI...", "..IIWII..", ".IIICIII.", "III.I.III", "I...I...I"]),
  design("ember", "Ember", { kind: "max" }, { O: "#ff7a1a" }, ["....Y....", "...OYO...", "..OOROO..", ".OOOCOOO.", "OO.ORO.OO", "R..R.R..R"]),
  design("storm", "Storm", { kind: "novas", count: 3 }, { S: "#8a6cff" }, ["....C....", "..S.C.S..", ".SSWCWSS.", "SSSSCSSSS", "S.SSSSS.S", "..S...S.."]),
  design("phoenix", "Phoenix", { kind: "ending" }, { F: "#ffd23a" }, ["....R....", "...FRF...", "F.FFWFF.F", "FFFFCFFFF", ".FFRFRFF.", "R..F.F..R"]),
  design("gauntlet", "Gauntlet", { kind: "rush" }, { G: "#9aa2b8" }, ["....R....", "...GRG...", "..GGGGG..", "GGGGCGGGG", "G.GGRGG.G", "G..G.G..G"]),
  design("infinity", "Infinity", { kind: "endless", stage: 40 }, { T: "#30e0b0", M: "#ff6bf0" }, ["....M....", "...TWT...", "..TTWTT..", ".TTMCMTT.", "TTTTTTTTT", "T.M.T.M.T"]),
]

export function shipById(id: string): ShipDesign {
  return SHIPS.find((s) => s.id === id) ?? (SHIPS[0] as ShipDesign)
}

export function goalText(goal: Goal): string {
  switch (goal.kind) {
    case "start":
      return "Ready to fly"
    case "boss":
      return goal.count === 1 ? "Beat a boss" : `Beat ${goal.count} different bosses`
    case "score":
      return `Score ${goal.points.toLocaleString("en-US")} in one game`
    case "gems":
      return `Catch ${goal.count} different power-ups in one game`
    case "clears":
      return `Clear ${goal.count} stages in one game`
    case "reach":
      return goal.stage === 21 ? "Reach the Frost Sector in one game" : `Reach stage ${goal.stage} in one game`
    case "max":
      return "Power a gun up to MAX"
    case "novas":
      return `Fire the Nova ${goal.count} times in one game`
    case "ending":
      return "Beat the Phoenix and finish the story"
    case "rush":
      return "Clear the Boss Rush"
    case "endless":
      return `Reach stage ${goal.stage} in Endless`
  }
}
