import type { Game } from "@/game/engine"
import { prepareWorld1 } from "./world1"
import { bakeSolarPlate } from "@/game/solar-scene"
import { H, W } from "./shared"
import { bakeWorldPlate } from "@/game/worlds"
import { asset } from "../asset"

// Loading and preparing the boss sprite images and world plates.
// These are methods of Game; engine.ts attaches them to Game.prototype.
export const assetsMethods = {
  loadLeviathan(this: Game): void {
    const img = new Image()
    img.decoding = "async"
    img.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = img.width
      canvas.height = img.height
      const g = canvas.getContext("2d")
      if (!g) return
      g.imageSmoothingEnabled = false
      g.drawImage(img, 0, 0)
      this.leviathan = canvas
      this.leviPixels = g.getImageData(0, 0, canvas.width, canvas.height)
      const w = canvas.width
      const h = canvas.height
      const body = document.createElement("canvas")
      const jaw = document.createElement("canvas")
      body.width = w
      body.height = h
      jaw.width = w
      jaw.height = h
      const bg = body.getContext("2d")
      const jg = jaw.getContext("2d")
      if (!bg || !jg) return
      bg.imageSmoothingEnabled = false
      jg.imageSmoothingEnabled = false
      bg.drawImage(canvas, 0, 0)
      const src = bg.getImageData(0, 0, w, h)
      const jawData = jg.createImageData(w, h)
      const d = src.data
      const jd = jawData.data
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4
          if (y >= 34 && x >= 112 && (d[i + 3] ?? 0) > 20) {
            jd[i] = d[i] ?? 0
            jd[i + 1] = d[i + 1] ?? 0
            jd[i + 2] = d[i + 2] ?? 0
            jd[i + 3] = d[i + 3] ?? 0
            d[i + 3] = 0
          }
        }
      }
      bg.putImageData(src, 0, 0)
      jg.putImageData(jawData, 0, 0)
      this.leviBody = body
      this.leviJaw = jaw
    }
    img.src = asset("leviathan.png?v=3")
  },

  loadTitan(this: Game): void {
    const img = new Image()
    img.decoding = "async"
    img.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = img.width
      canvas.height = img.height
      const g = canvas.getContext("2d")
      if (!g) return
      g.imageSmoothingEnabled = false
      g.drawImage(img, 0, 0)
      this.sealSprite(g, canvas.width, canvas.height)
      this.titan = canvas
      const flash = document.createElement("canvas")
      flash.width = canvas.width
      flash.height = canvas.height
      const fg = flash.getContext("2d")
      if (!fg) return
      fg.drawImage(canvas, 0, 0)
      fg.globalCompositeOperation = "source-atop"
      fg.fillStyle = "rgba(255,246,210,0.42)"
      fg.fillRect(0, 0, flash.width, flash.height)
      this.titanFlash = flash
    }
    img.src = asset("titan.png?v=1")
  },

  sealSprite(this: Game, g: CanvasRenderingContext2D, w: number, h: number): void {
    const img = g.getImageData(0, 0, w, h)
    const d = img.data
    const solid = (x: number, y: number) => d[(y * w + x) * 4 + 3]! > 16
    const fill = (x: number, y: number) => {
      const i = (y * w + x) * 4
      d[i] = 20
      d[i + 1] = 12
      d[i + 2] = 12
      d[i + 3] = 255
    }
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < h; y++) {
        let last = -1
        for (let x = 0; x <= w; x++) {
          if (x < w && solid(x, y)) {
            if (last >= 0 && x - last - 1 > 0 && x - last - 1 <= 5) {
              for (let k = last + 1; k < x; k++) fill(k, y)
            }
            last = x
          }
        }
      }
      for (let x = 0; x < w; x++) {
        let last = -1
        for (let y = 0; y <= h; y++) {
          if (y < h && solid(x, y)) {
            if (last >= 0 && y - last - 1 > 0 && y - last - 1 <= 5) {
              for (let k = last + 1; k < y; k++) fill(x, k)
            }
            last = y
          }
        }
      }
    }
    g.putImageData(img, 0, 0)
  },

  loadQueen(this: Game): void {
    const img = new Image()
    img.decoding = "async"
    img.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = img.width
      canvas.height = img.height
      const g = canvas.getContext("2d")
      if (!g) return
      g.imageSmoothingEnabled = false
      g.drawImage(img, 0, 0)
      this.queen = canvas
      const flash = document.createElement("canvas")
      flash.width = canvas.width
      flash.height = canvas.height
      const fg = flash.getContext("2d")
      if (!fg) return
      fg.drawImage(canvas, 0, 0)
      fg.globalCompositeOperation = "source-atop"
      fg.fillStyle = "rgba(200,255,242,0.45)"
      fg.fillRect(0, 0, flash.width, flash.height)
      this.queenFlash = flash
    }
    img.src = asset("queen.png?v=1")
  },

  loadClone(this: Game): void {
    const img = new Image()
    img.decoding = "async"
    img.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = img.width
      canvas.height = img.height
      const g = canvas.getContext("2d")
      if (!g) return
      g.imageSmoothingEnabled = false
      g.drawImage(img, 0, 0)
      this.clone = canvas
      const flash = document.createElement("canvas")
      flash.width = canvas.width
      flash.height = canvas.height
      const fg = flash.getContext("2d")
      if (!fg) return
      fg.drawImage(canvas, 0, 0)
      fg.globalCompositeOperation = "source-atop"
      fg.fillStyle = "rgba(255,246,210,0.5)"
      fg.fillRect(0, 0, flash.width, flash.height)
      this.cloneFlash = flash
    }
    img.src = asset("clone.png?v=1")
  },

  loadVoid(this: Game): void {
    const img = new Image()
    img.decoding = "async"
    img.onload = () => {
      const canvas = document.createElement("canvas")
      canvas.width = img.width
      canvas.height = img.height
      const g = canvas.getContext("2d")
      if (!g) return
      g.imageSmoothingEnabled = false
      g.drawImage(img, 0, 0)
      this.voidCore = canvas
      const flash = document.createElement("canvas")
      flash.width = canvas.width
      flash.height = canvas.height
      const fg = flash.getContext("2d")
      if (!fg) return
      fg.drawImage(canvas, 0, 0)
      fg.globalCompositeOperation = "source-atop"
      fg.fillStyle = "rgba(220,210,255,0.55)"
      fg.fillRect(0, 0, flash.width, flash.height)
      this.voidFlash = flash
    }
    img.src = asset("void.png?v=2")
  },

  loadPhoenix(this: Game): void {
    const take = (src: string, into: (canvas: HTMLCanvasElement) => void) => {
      const img = new Image()
      img.decoding = "async"
      img.onload = () => {
        const canvas = document.createElement("canvas")
        canvas.width = img.width
        canvas.height = img.height
        const g = canvas.getContext("2d")
        if (!g) return
        g.imageSmoothingEnabled = false
        g.drawImage(img, 0, 0)
        into(canvas)
      }
      img.src = src
    }
    take(asset("phoenix.png?v=1"), (canvas) => {
      this.phoenix = canvas
      const flash = document.createElement("canvas")
      flash.width = canvas.width
      flash.height = canvas.height
      const g = flash.getContext("2d")
      if (!g) return
      g.drawImage(canvas, 0, 0)
      g.globalCompositeOperation = "source-atop"
      g.fillStyle = "rgba(255,246,210,0.45)"
      g.fillRect(0, 0, flash.width, flash.height)
      this.phoenixFlash = flash
    })
    take(asset("phoenix-up.png?v=3"), (canvas) => {
      this.phoenixUp = canvas
    })
    take(asset("phoenix-open.png?v=1"), (canvas) => {
      this.phoenixOpen = canvas
    })
  },

  loadPlates(this: Game): void {
    const files: [string, string][] = [
      ["planets", asset("plates/planets.png?v=7")],
      ["rocks", asset("plates/rocks.png?v=6")],
      ["war", asset("plates/war.png")],
      ["grave", asset("plates/grave.png")],
      ["frost", asset("plates/frost.png?v=7")],
      ["magma", asset("plates/magma.png?v=6")],
    ]
    // The Solar Furnace is drawn in code (see solar-scene.ts).
    const solar = bakeSolarPlate()
    if (solar) this.plates.set("sun", solar)
    for (const [env, src] of files) {
      if (env === "rocks") {
        const baked = bakeWorldPlate("rocks")
        if (baked) this.plates.set("rocks", baked)
        continue
      }
      const img = new Image()
      img.decoding = "async"
      img.onload = () => {
        try {
          const plate = document.createElement("canvas")
          plate.width = W
          plate.height = H
          const g = plate.getContext("2d", { willReadFrequently: env === "war" })
          if (!g) return
          g.imageSmoothingEnabled = false
          g.drawImage(img, 0, 0, W, H)
          if (env === "war") {
            try {
              this.muteWarLane(g)
            } catch {
              /* a dark lane must not drop the stage plate */
            }
          }
          this.plates.set(env, plate)
          // The first world's moving scene is cut from its picture now, so
          // stage 1 doesn't stutter building it.
          if (env === "planets") window.setTimeout(() => prepareWorld1(plate), 0)
        } catch {
          if (env === "war") this.keepWarPlate()
        }
      }
      img.onerror = () => {
        if (env === "war") this.keepWarPlate()
      }
      img.src = src
    }
  },

  keepWarPlate(this: Game): void {
    if (this.plates.has("war")) return
    const baked = bakeWorldPlate("war")
    if (baked) this.plates.set("war", baked)
  },
}

export type AssetsMethods = typeof assetsMethods
