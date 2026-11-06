// Saved Molten Core Guardian, the Stage 30 Magma Rift boss.
// This copy is independent of the live boss. Redesign Magma Rift without editing this file.
// To put it on another stage, point that stage's boss pattern at MOLTEN_CORE.pattern
// and draw it with moltenCorePose. The live fight still uses pattern 7.

export type MoltenPose = "idle" | "move" | "attack" | "open" | "die1" | "die2" | "die3"

export const MOLTEN_CORE = {
  id: "molten-core",
  name: "CORE",
  pattern: 7,
  fromStage: 30,
  tint: "red" as const,
  hitbox: { w: 26, h: 12 },
  attacks: ["hover", "cannons", "dive", "barrage", "overload"] as const,
}

export const MOLTEN_PAL: Record<string, string> = {
  W: "#fff6d2",
  Y: "#ffb024",
  A: "#ff5a12",
  R: "#b01624",
  K: "#847e9e",
  E: "#dcd6ea",
  B: "#0c0a14",
  D: "#3e3854",
}

export const MOLTEN_ROWS = [
  "..................W..................",
  ".................EKE.................",
  "..............EKKKKKKKE..............",
  "..........EKDDDDDDDDDDDDDDE..........",
  ".......EKDBDKKBKKKKKKKBKKDBDDE.......",
  ".....EKDDDBDDDBKKKYKKKBDDDBDDDDE.....",
  "..BDDKDDDDDDDDRAYWYARDDDDDDDDDDKDDK..",
  "..BDDDDDDDDDDDDKDYAYDKDDDDDDDDDDDDK..",
  "..BRK.EKDDDDBDDKKKKKKKDDBDDDDDE.BRK..",
  "..BAK....EKDDDKKKKKKKKKDDDDE....BAK..",
  ".....................................",
  "......B....B....B...B....B....B......",
  "......A....A....A...A....A....A......",
  "......Y....Y....Y...Y....Y....Y......",
  "......Y....W....Y...Y....W....Y......",
]

const MOLTEN_OPEN = [
  "..................W..................",
  ".................EKE.................",
  "..............EKKKKKKKE..............",
  "..........EKDDDDDDDDDDDDDDE..........",
  ".......EKDBDKKBKKKKKKKBKKDBDDE.......",
  ".....EKDDDBDDDBK.YWY.KBDDDBDDDDE.....",
  "..BDDKDDDDDDDDDE.WWW.EDDDDDDDDDKDDK..",
  "..BDDDDDDDDDDDDK.YWY.KDDDDDDDDDDDDK..",
  "..BRK.EKDDDDBDDKKKKKKKDDBDDDDDE.BRK..",
  "..BAK....EKDDDKKKKKKKKKDDDDE....BAK..",
  ".....................................",
  "......B....B....B...B....B....B......",
  "......A....A....A...A....A....A......",
  "......Y....Y....Y...Y....Y....Y......",
  "......Y....W....Y...Y....W....Y......",
]

export function moltenCorePose(pose: MoltenPose): readonly string[] {
  if (pose === "open") return MOLTEN_OPEN
  if (pose === "idle") return MOLTEN_ROWS.map((row) => row.replaceAll("Y", "W"))
  if (pose === "attack") return MOLTEN_ROWS.map((row) => row.replaceAll("B", "A").replaceAll("Y", "W"))
  if (pose === "move") return MOLTEN_ROWS.map((row, y) => (y >= 11 ? row.replaceAll("Y", "W").replaceAll("A", "Y") : row))
  if (pose === "die1" || pose === "die2" || pose === "die3") {
    const keep = pose === "die1" ? 16 : pose === "die2" ? 9 : 4
    const cx = Math.floor((MOLTEN_ROWS[0]?.length ?? 1) / 2)
    return MOLTEN_ROWS.map((row, y) =>
      row
        .split("")
        .map((ch, x) => (ch !== "." && Math.abs(x - cx) + Math.abs(y - 6) > keep ? "." : ch))
        .join(""),
    )
  }
  return MOLTEN_ROWS
}
