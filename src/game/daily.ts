// Daily Challenge: one set of rules per calendar day, the same for everyone.
// The day's date picks the starting world and a starting power-up, and seeds
// the game's randomness so the waves and drops start out the same for every
// player (they drift apart as players play differently).

export type DailyPerk = "none" | "spread" | "rapid" | "lance" | "shield"

export type DailyRules = {
  date: string // YYYY-MM-DD, the player's local date
  seed: number
  stage: number
  perk: DailyPerk
}

const STARTS = [1, 1, 6, 6, 11] // world starts; stage 1 and 6 come up most often
const PERKS: DailyPerk[] = ["none", "spread", "rapid", "lance", "shield"]

export function todayKey(now = new Date()): string {
  const m = String(now.getMonth() + 1).padStart(2, "0")
  const d = String(now.getDate()).padStart(2, "0")
  return `${now.getFullYear()}-${m}-${d}`
}

// FNV-1a string hash, mixed so neighbouring dates give unrelated rules.
function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  h ^= h >>> 15
  h = Math.imul(h, 0x2c1b3c6d)
  h ^= h >>> 12
  return h >>> 0
}

export function dailyRules(date: string): DailyRules {
  const seed = hash(`galaxa-daily-${date}`)
  return {
    date,
    seed,
    stage: STARTS[seed % STARTS.length] ?? 1,
    perk: PERKS[(seed >>> 8) % PERKS.length] ?? "none",
  }
}

// Mulberry32: small, fast seeded random numbers in [0, 1).
export function seededRandom(seed: number): () => number {
  let s = seed | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PERK_TEXT: Record<DailyPerk, string> = {
  none: "no power-up",
  spread: "a spread gun",
  rapid: "rapid fire",
  lance: "a lance",
  shield: "a shield",
}

export function describeDaily(rules: DailyRules): string {
  return `Start at stage ${rules.stage} with ${PERK_TEXT[rules.perk]}. One ship, no continues.`
}

export function dateLabel(date: string): string {
  const [y, m, d] = date.split("-").map(Number)
  if (!y || !m || !d) return date
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric" })
}
