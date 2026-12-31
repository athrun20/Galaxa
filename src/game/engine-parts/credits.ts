/* Who made the game, shown in the Credits panel on the title menu and rolled
   at the end of the ending cutscene. Galaxa is created and owned by Jimmy
   Sanchez; all rights reserved (see LICENSE). */

export const CREATOR = "Jimmy Sanchez"
export const COPYRIGHT_YEAR = 2026

// The ending's credits, in the pixel font (capitals only).
export const CREDIT_LINES: { text: string; color: string; y: number }[] = [
  { text: "GALAXA", color: "#3ee0ff", y: 36 },
  { text: "CREATED BY", color: "#ffb000", y: 52 },
  { text: CREATOR.toUpperCase(), color: "#f4f4f4", y: 62 },
  { text: `COPYRIGHT ${COPYRIGHT_YEAR} ${CREATOR.toUpperCase()}`, color: "#9a9078", y: 82 },
  { text: "ALL RIGHTS RESERVED", color: "#9a9078", y: 92 },
]
