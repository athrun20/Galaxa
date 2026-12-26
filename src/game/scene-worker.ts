/// <reference lib="webworker" />
import { sceneJobTarget } from "./scene-jobs"

/* Paints the worlds' slow pictures off the main thread, so a new stage never
   stalls the game while its scenery is painted (prewarm.ts asks for them in
   turn). Each picture comes back as an ImageBitmap, everything else as is. */

function pack(value: unknown, transfer: Transferable[]): unknown {
  if (typeof OffscreenCanvas !== "undefined" && value instanceof OffscreenCanvas) {
    const bmp = value.transferToImageBitmap()
    transfer.push(bmp)
    return bmp
  }
  if (Array.isArray(value)) return value.map((v) => pack(v, transfer))
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) out[k] = pack(v, transfer)
    return out
  }
  return value
}

self.onmessage = (ev: MessageEvent<{ id: string }>) => {
  const id = ev.data.id
  try {
    const target = sceneJobTarget(id)
    if (!target) {
      self.postMessage({ id, ok: false })
      return
    }
    const value = (target.record as Record<string, unknown>)[target.key]
    const transfer: Transferable[] = []
    const packed = pack(value, transfer)
    self.postMessage({ id, ok: true, value: packed }, transfer)
  } catch {
    self.postMessage({ id, ok: false })
  }
}
