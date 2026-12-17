// Player ship designs. Every design has the same footprint as the classic ship
// (9x6 base, 11x6 spread, 9x8 lance, 11x6 rapid), so drawing offsets and the
// hitbox are unchanged: a design changes only how the ship looks.
import { LANCE_SHIP, PAL, PLAYER, RAPID_SHIP, SPREAD_SHIP } from "./sprites"

export type ShipId = "classic" | "hornet" | "viper" | "nova" | "phantom" | "royal"

export type Goal =
  | { kind: "start" }
  | { kind: "boss"; count: number } // different boss stages beaten, across all games
  | { kind: "score"; points: number } // in one game
  | { kind: "gems"; count: number } // different power-ups caught in one game
  | { kind: "clears"; count: number } // stages cleared in one game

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
  }
}
