import { entryRecords } from "./atmosphere"
import { frostRecords } from "./frostworld"
import { magmaRecords } from "./magmaworld"
import { planetRecords } from "./underworld"

/* The worlds' pictures that are slow to paint (a few hundred milliseconds
   each on a phone), listed in the order the game reaches them. Each is one
   value of a lazy record (see lazyRecord in atmosphere.ts): painted the first
   time it's asked for, or ahead of time in a worker (prewarm.ts) and handed
   in. A job's id is "world.record.key". */
const WORLDS: Record<string, () => Record<string, object>> = {
  entry: entryRecords,
  planet: planetRecords,
  frost: frostRecords,
  magma: magmaRecords,
}

export function sceneJobIds(): string[] {
  const ids: string[] = []
  for (const [world, records] of Object.entries(WORLDS)) {
    const recs = records()
    // Interleave a world's records stage by stage (16's scene, then its near
    // layer, then 17's...), so the next stage is always ready first.
    const lists = Object.entries(recs).map(([name, rec]) => Object.keys(rec).map((key) => `${world}.${name}.${key}`))
    const longest = Math.max(...lists.map((l) => l.length))
    for (let i = 0; i < longest; i++) for (const l of lists) if (l[i]) ids.push(l[i])
  }
  return ids
}

// The lazy record a job belongs to, and its key in it.
export function sceneJobTarget(id: string): { record: object; key: string } | null {
  const [world, name, key] = id.split(".")
  const records = world ? WORLDS[world] : undefined
  const record = records && name ? records()[name] : undefined
  if (!record || !key) return null
  return { record, key }
}
