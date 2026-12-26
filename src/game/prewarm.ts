import { lazyMade, provideLazy } from "./atmosphere"
import { sceneJobIds, sceneJobTarget } from "./scene-jobs"

/* Painting the worlds ahead of time. Some stages' scenery takes a few
   hundred milliseconds to paint on a phone; painted when the stage starts,
   the game froze for a moment between stages. Instead, from the moment the
   game loads, a worker paints them all in the background, one at a time in
   the order the game reaches them, and hands each in as it's done. A stage
   reached before its picture is back still paints it then, as before.
   (Where workers can't draw, nothing changes.) */

let started = false

function unpack(value: unknown): unknown {
  if (typeof ImageBitmap !== "undefined" && value instanceof ImageBitmap) {
    const c = document.createElement("canvas")
    c.width = value.width
    c.height = value.height
    c.getContext("2d")?.drawImage(value, 0, 0)
    value.close()
    return c
  }
  if (Array.isArray(value)) return value.map(unpack)
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[k] = unpack(v)
    return out
  }
  return value
}

export function startPrewarm(): void {
  if (started) return
  started = true
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return
  let worker: Worker
  try {
    worker = new Worker(new URL("./scene-worker.ts", import.meta.url), { type: "module" })
  } catch {
    return
  }
  const queue = sceneJobIds()
  const next = () => {
    // Skip anything the game has already painted for itself.
    while (queue.length) {
      const id = queue[0]
      const target = id ? sceneJobTarget(id) : null
      if (target && !lazyMade(target.record, target.key)) break
      queue.shift()
    }
    const id = queue.shift()
    if (!id) {
      worker.terminate()
      return
    }
    worker.postMessage({ id })
  }
  worker.onmessage = (ev: MessageEvent<{ id: string; ok: boolean; value?: unknown }>) => {
    const { id, ok, value } = ev.data
    const target = sceneJobTarget(id)
    if (ok && target && !lazyMade(target.record, target.key)) {
      try {
        provideLazy(target.record, target.key, unpack(value))
      } catch {
        /* the game paints it itself when it needs it */
      }
    }
    next()
  }
  worker.onerror = () => worker.terminate()
  next()
}
