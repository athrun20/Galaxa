import type { Game } from "@/game/engine"
import { H, W, clamp, lerp } from "./shared"
import { BEE, BUTTER, PAL, bake } from "@/game/sprites"

// Opening cutscene (about 21 seconds, skippable): the mothership fights off a
// swarm in Earth orbit, the CORE (the stage 5 boss) arrives and destroys it,
// then flies away, and the last fighter rises from the wreckage to start
// stage 1. It's a pure cutscene: nothing here touches gameplay state.

// The mothership: a big three-hull carrier drawn in the classic fighter's colours.
// One big carrier: nose and bridge, wing turrets, swept wings with gun pods
// at the tips, and three engines.
const MOTHER_HALF = [
  "....................R",
  "...................LW",
  "...................LW",
  "..................KLW",
  "..................KLC",
  ".................GKLW",
  ".................GKLW",
  "................GKLLW",
  "................GCCCC",
  "...............GKLLLW",
  "..............GKKLLBW",
  ".............GKLLLLBW",
  "R...........GKLLLLLBW",
  "W..........GKLLWWLLBW",
  "L.........GKLLGKKGLBW",
  "LK.......GKLLLGCCGLBW",
  "LK......GKRLLLGKKGLBW",
  "LKG....GKRRLLLLLLLLBW",
  "LKKG..GKRRMLLLLLLLLBW",
  "LKRRGGKRRMMLLLLGGLLBW",
  "LKRRRRRRMMLLLLGKKGLLW",
  "GKKKKKKMMMLLLLGKKGLLW",
  ".GGKKKKKKKKKKKGKKGGKW",
  "...GGGGGKKKKKGGGGGGKK",
  ".........GGGG.GAAG.GA",
  "..............AYYA..Y",
  "...............YY....",
]
export const MOTHER = MOTHER_HALF.map((half) => half.slice(0, -1) + half.slice(-1) + [...half.slice(0, -1)].reverse().join(""))
export const MOTHER_PAL = { ...PAL, K: "#6e7896", L: "#b8c2d8", G: "#3c4462", M: "#8a95b4" }
export const MOTHER_SCALE = 2

// Captions. `voice` names an optional narration clip in public/voice/ (add the
// file name here once the clip exists, and it plays with the caption).
export const INTRO_LINES: { from: number; to: number; text: string; color: string; voice?: string }[] = [
  { from: 0.4, to: 2.8, text: "EARTH ORBIT  2189", color: "#7ef6ff" },
  { from: 3.4, to: 6.6, text: "THE MOTHERSHIP HOLDS THE LINE", color: "#f4f4f4" },
  { from: 16.9, to: 18.6, text: "THE MOTHERSHIP IS LOST", color: "#ff5a78" },
  { from: 18.8, to: 21.2, text: "LAST FIGHTER  LAUNCH", color: "#ffb000" },
]

export const INTRO_END = 21.4
const WARN_FROM = 8.3
const CORE_IN = 9.2
const DUEL_FROM = 11.0
const BREAK_FROM = 14.6
const GONE_AT = 16.4
const CORE_OUT = 16.6
const FIGHTER_FROM = 18.0

type Foe = { x: number; y: number; sx: number; sy: number; tx: number; ty: number; bee: boolean; alive: boolean; dive: number; delay: number }
type Shot = { x: number; y: number; vx: number; vy: number; big: boolean; alive: boolean }
type Chunk = { x: number; y: number; vx: number; vy: number; size: number; color: string; life: number }
const CORE_HALF = 52

export type IntroState = {
  t: number
  then: "play" | "title"
  foes: Foe[]
  shots: Shot[]
  mother: HTMLCanvasElement
  motherFlash: HTMLCanvasElement
  bee: HTMLCanvasElement
  butter: HTMLCanvasElement
  motherX: number
  motherY: number
  motherAlive: boolean
  hurt: number
  coreX: number
  coreY: number
  coreHurt: number
  fireClock: number
  coreClock: number
  breakClock: number
  debris: Chunk[]
  cues: Set<string>
  voice: HTMLAudioElement | null
}

const ease = (k: number) => 1 - (1 - clamp(k, 0, 1)) ** 3

export const introMethods = {
  startIntro(this: Game, then: "play" | "title"): void {
    const white: Record<string, string> = {}
    for (const key of Object.keys(MOTHER_PAL)) white[key] = "#ffffff"
    const foes: Foe[] = []
    for (let i = 0; i < 12; i++) {
      const col = i % 6
      const row = Math.floor(i / 6)
      const left = col < 3
      foes.push({
        x: left ? -12 : W + 12,
        y: 20 + row * 10,
        sx: left ? -12 : W + 12,
        sy: 20 + row * 10,
        tx: 28 + col * 21,
        ty: 26 + row * 16,
        bee: row === 1,
        alive: true,
        dive: -1,
        delay: 2.2 + (left ? col : 5 - col) * 0.12 + row * 0.25,
      })
    }
    this.intro = {
      t: 0,
      then,
      foes,
      shots: [],
      mother: bake(MOTHER, MOTHER_PAL),
      motherFlash: bake(MOTHER, white),
      bee: bake(BEE),
      butter: bake(BUTTER),
      motherX: W / 2,
      motherY: H + 30,
      motherAlive: true,
      hurt: 0,
      coreX: W / 2,
      coreY: -60,
      coreHurt: 0,
      fireClock: 0,
      coreClock: 0,
      breakClock: 0,
      debris: [],
      cues: new Set(),
      voice: null,
    }
    this.introSeen = true
    this.persist()
    this.skyStage = 1
    this.syncSky()
    for (const p of this.particles) p.alive = false
    this.mode = "intro"
    // Start the sound here: the intro begins from a tap, before launch() would.
    try {
      this.sfx.unlock()
    } catch {
      /* sound must not block the intro */
    }
    this.emit()
  },

  // Runs a one-off action the first time the cutscene passes time `at`.
  introCue(this: Game, name: string, at: number, run: () => void): void {
    const s = this.intro
    if (!s || s.t < at || s.cues.has(name)) return
    s.cues.add(name)
    run()
  },

  // Half the CORE's width, as drawn by drawDreadnought.
  introCoreHalf(this: Game): number {
    return CORE_HALF
  },

  tickIntro(this: Game, dt: number): void {
    const s = this.intro
    if (!s) return
    s.t += dt
    const t = s.t
    s.hurt = Math.max(0, s.hurt - dt)
    s.coreHurt = Math.max(0, s.coreHurt - dt)

    // Mothership drifts up into view, then sways gently.
    if (s.motherAlive) {
      s.motherY = lerp(H + 30, 132, ease((t - 0.5) / 2.6))
      s.motherX = W / 2 + Math.sin(t * 0.7) * 5
    }

    // The swarm flies in, settles, and a few dive at the mothership. When the
    // warning sounds, the rest scatter off the top of the screen.
    for (const f of s.foes) {
      if (!f.alive) continue
      if (f.dive < 0 && f.dive !== -2 && t > WARN_FROM - 0.3) f.dive = -2
      if (f.dive === -2) {
        f.y -= 120 * dt
        if (f.y < -20) f.alive = false
        continue
      }
      const k = (t - f.delay) / 1.3
      if (f.dive < 0) {
        f.x = lerp(f.sx, f.tx, ease(k)) + Math.sin(t * 2 + f.tx) * (k > 1 ? 2 : 0)
        f.y = lerp(f.sy, f.ty, ease(k)) - Math.sin(clamp(k, 0, 1) * Math.PI) * 14
        if (k > 1.6 && t > 5.2 && t < 7.6 && f.bee && Math.random() < dt * 0.35) f.dive = 0
      } else {
        f.dive += dt
        f.y += (40 + f.dive * 90) * dt
        f.x += (s.motherX - f.x) * Math.min(1, dt * 1.6)
        if (s.motherAlive && f.y > s.motherY - 14) {
          f.alive = false
          s.hurt = 0.12
          this.burst(f.x, f.y, "#ffb000", 10)
          this.sfx.explode(false)
        }
      }
    }

    // Mothership guns.
    if (s.motherAlive && t > 3.0 && t < BREAK_FROM) {
      s.fireClock -= dt
      if (s.fireClock <= 0) {
        s.fireClock = t > DUEL_FROM ? 0.22 : 0.16
        // Wingtip pods, wing turrets and the nose gun, as offsets from the centre.
        const guns = [
          [-40, -4],
          [-9, -3],
          [0, -27],
          [9, -3],
          [40, -4],
        ] as const
        const [ox, oy] = guns[Math.floor(t * 9) % guns.length] ?? [0, -27]
        const gx = s.motherX + ox
        const target = t > DUEL_FROM ? { x: s.coreX, y: s.coreY } : s.foes.find((f) => f.alive && f.dive >= -1 && Math.abs(f.x - gx) < 40)
        const vx = target ? clamp((target.x - gx) * 1.4, -60, 60) : 0
        s.shots.push({ x: gx, y: s.motherY + oy, vx, vy: -190, big: false, alive: true })
        this.sfx.shoot()
      }
    }

    // CORE fire during the duel.
    if (t > DUEL_FROM && t < BREAK_FROM + 0.8) {
      s.coreClock -= dt
      if (s.coreClock <= 0) {
        s.coreClock = 0.34
        for (const side of [-1, 1]) {
          const gx = s.coreX + side * this.introCoreHalf() * 0.55
          s.shots.push({ x: gx, y: s.coreY + 16, vx: (s.motherX + side * 10 - gx) * 0.9, vy: 120, big: true, alive: true })
        }
        this.sfx.enemyShot()
      }
    }

    // Shots fly and hit.
    for (const b of s.shots) {
      if (!b.alive) continue
      b.x += b.vx * dt
      b.y += b.vy * dt
      if (b.y < -10 || b.y > H + 10) b.alive = false
      if (!b.big) {
        for (const f of s.foes) {
          if (f.alive && Math.abs(f.x - b.x) < 6 && Math.abs(f.y - b.y) < 6) {
            f.alive = false
            b.alive = false
            this.firework(f.x, f.y, f.bee ? "#f8c820" : "#ff4040", false)
            this.sfx.explode(false)
          }
        }
        if (b.alive && t > DUEL_FROM && Math.abs(b.x - s.coreX) < this.introCoreHalf() * 0.8 && Math.abs(b.y - s.coreY) < 16) {
          b.alive = false
          s.coreHurt = 0.06
          this.burst(b.x, b.y, "#ffb000", 3)
        }
      } else if (s.motherAlive && Math.abs(b.x - s.motherX) < 36 && b.y > s.motherY - 20) {
        b.alive = false
        if (Math.random() < 0.5) s.hurt = 0.04
        this.burst(b.x, b.y, "#ff5a78", 8)
        this.bump(0.25)
        this.sfx.bossHit()
      }
    }
    s.shots = s.shots.filter((b) => b.alive)

    // Warning, the CORE arrives and leaves.
    this.introCue("warn1", WARN_FROM, () => this.sfx.warning())
    this.introCue("warn2", WARN_FROM + 0.9, () => this.sfx.warning())
    if (t >= CORE_IN && t < CORE_OUT) s.coreY = lerp(-60, 46, ease((t - CORE_IN) / 1.8))
    if (t >= CORE_IN) s.coreX = W / 2 + Math.sin(t * 0.9) * 18
    if (t >= CORE_OUT) s.coreY = lerp(46, -90, ease((t - CORE_OUT) / 1.4))

    // The mothership breaks apart.
    if (s.motherAlive && t >= BREAK_FROM) {
      s.breakClock -= dt
      if (s.breakClock <= 0) {
        s.breakClock = 0.11
        const x = s.motherX + (Math.random() - 0.5) * 70
        const y = s.motherY + (Math.random() - 0.5) * 30
        this.firework(x, y, Math.random() < 0.5 ? "#ffb000" : "#f4f4f4", Math.random() < 0.4)
        this.bump(0.3)
        this.sfx.explode(Math.random() < 0.5)
      }
    }
    this.introCue("gone", GONE_AT, () => {
      s.motherAlive = false
      for (let i = 0; i < 7; i++) {
        this.firework(s.motherX + (i - 3) * 11, s.motherY + ((i * 7) % 5) * 4 - 8, i % 2 ? "#ffb000" : "#f4f4f4", true)
      }
      this.burst(s.motherX, s.motherY, "#6e7896", 40)
      // Wreckage: hull pieces that drift apart and fade.
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + Math.random() * 0.3
        const sp = 14 + Math.random() * 40
        s.debris.push({
          x: s.motherX + (Math.random() - 0.5) * 50,
          y: s.motherY + (Math.random() - 0.5) * 18,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp * 0.7,
          size: 1 + Math.floor(Math.random() * 3),
          color: ["#f4f4f4", "#f4f4f4", "#6e7896", "#3ee0ff", "#ff4040", "#ffb000"][i % 6] ?? "#f4f4f4",
          life: 2.4 + Math.random() * 1.8,
        })
      }
      this.bump(1)
      this.sfx.playerDie()
    })
    this.introCue("launch", FIGHTER_FROM + 0.4, () => this.sfx.startJingle())

    for (const c of s.debris) {
      c.x += c.vx * dt
      c.y += c.vy * dt
      c.vx *= 1 - dt * 0.9
      c.vy *= 1 - dt * 0.9
      c.life -= dt
    }
    s.debris = s.debris.filter((c) => c.life > 0)

    // Optional narration clips.
    for (const line of INTRO_LINES) {
      if (!line.voice) continue
      this.introCue(`voice-${line.voice}`, line.from, () => {
        if (!this.sfxOn) return
        try {
          s.voice?.pause()
          s.voice = new Audio(`${import.meta.env.BASE_URL}voice/${line.voice}`)
          void s.voice.play().catch(() => {})
        } catch {
          /* narration is a bonus */
        }
      })
    }

    if (t >= INTRO_END) this.endIntro()
  },

  skipIntro(this: Game): void {
    if (this.mode === "intro") this.endIntro()
  },

  endIntro(this: Game): void {
    const s = this.intro
    s?.voice?.pause()
    this.intro = null
    for (const p of this.particles) p.alive = false
    this.trauma = 0
    if (s?.then === "title") {
      this.mode = "title"
      this.toTitle()
    } else {
      this.mode = "title"
      this.launch()
    }
  },

  drawIntro(this: Game, ctx: CanvasRenderingContext2D): void {
    const s = this.intro
    if (!s) return
    const t = s.t

    for (const f of s.foes) {
      if (!f.alive) continue
      const img = f.bee ? s.bee : s.butter
      ctx.drawImage(img, Math.round(f.x - img.width / 2), Math.round(f.y - img.height / 2))
    }

    // CORE: drawn exactly as in its stage 5 boss fight.
    if (t >= CORE_IN) {
      const firing = t > DUEL_FROM && t < BREAK_FROM + 0.8 && s.coreClock > 0.22
      this.drawDreadnought(ctx, s.coreX, s.coreY, { open: firing, hurt: s.coreHurt > 0, attack: firing, gap: firing ? 1 : 0 })
    }

    // Mothership (with engine glow, hit flashes and flicker while breaking up).
    if (s.motherAlive) {
      const breaking = t >= BREAK_FROM
      if (!breaking || Math.floor(t * 18) % 3 !== 0) {
        const img = s.hurt > 0 ? s.motherFlash : s.mother
        const w = img.width * MOTHER_SCALE
        const h = img.height * MOTHER_SCALE
        const x = Math.round(s.motherX - w / 2)
        const y = Math.round(s.motherY - h / 2)
        ctx.drawImage(img, x, y, w, h)
        ctx.fillStyle = Math.floor(t * 12) % 2 ? "#ffb000" : "#ff5a78"
        const flick = Math.floor(t * 20) % 2
        for (const ex of [-11, 7]) ctx.fillRect(Math.round(s.motherX + ex), y + h, 4, 2 + flick)
        ctx.fillRect(Math.round(s.motherX - 1), y + h - 2, 2, 2 + flick)
      }
    }

    // Wreckage, shockwave and flash when the mothership goes.
    for (const c of s.debris) {
      ctx.globalAlpha = Math.min(1, c.life / 1.2)
      ctx.fillStyle = c.color
      ctx.fillRect(Math.round(c.x), Math.round(c.y), c.size, c.size)
    }
    ctx.globalAlpha = 1
    const since = t - GONE_AT
    if (since >= 0 && since < 0.7) {
      ctx.strokeStyle = since < 0.35 ? "#ffffff" : "#ffb000"
      ctx.globalAlpha = 1 - since / 0.7
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.ellipse(s.motherX, s.motherY, 6 + since * 150, 4 + since * 80, 0, 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = 1
    }
    if (since >= 0 && since < 0.16) {
      ctx.fillStyle = `rgba(255, 255, 255, ${0.75 * (1 - since / 0.16)})`
      ctx.fillRect(0, 0, W, H)
    }

    // A glint in the wreckage, then the last fighter rises out of it and drops into position.
    const glint = t - (FIGHTER_FROM - 0.6)
    if (glint >= 0 && glint < 1.1) {
      const r = 2 + glint * 14
      ctx.globalAlpha = 1 - glint / 1.1
      ctx.strokeStyle = "#3ee0ff"
      ctx.lineWidth = 1
      ctx.beginPath()
      ctx.arc(W / 2, 130, r, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = "#ffffff"
      ctx.fillRect(W / 2 - 4 - r / 2, 129, 9 + r, 1)
      ctx.fillRect(W / 2, 126 - r / 2, 1, 7 + r)
      ctx.globalAlpha = 1
    }
    if (t >= FIGHTER_FROM) {
      const k = (t - FIGHTER_FROM) / 2.4
      const x = W / 2
      const y = lerp(130, 166, ease(k))
      if (k > 0.25 || Math.floor(t * 14) % 2 === 0) {
        const img = this.sprites.player
        ctx.drawImage(img, Math.round(x - img.width / 2), Math.round(y - img.height / 2))
      }
    }

    // Shots
    for (const b of s.shots) {
      if (b.big) {
        ctx.fillStyle = "#ff5a2a"
        ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 3, 3, 6)
        ctx.fillStyle = "#ffe27a"
        ctx.fillRect(Math.round(b.x), Math.round(b.y) - 2, 1, 3)
      } else {
        ctx.fillStyle = "#3ee0ff"
        ctx.fillRect(Math.round(b.x), Math.round(b.y) - 2, 1, 4)
      }
    }

    // Explosions and sparks
    for (const p of this.particles) {
      if (!p.alive) continue
      ctx.globalAlpha = Math.max(0, p.life / p.max)
      ctx.fillStyle = p.color
      ctx.fillRect(p.x | 0, p.y | 0, 1, 1)
      if (p.kind === "spark") {
        ctx.globalAlpha *= 0.7
        ctx.fillRect(((p.x + p.px) / 2) | 0, ((p.y + p.py) / 2) | 0, 1, 1)
      }
    }
    ctx.globalAlpha = 1

    // Captions, warning and skip hint
    for (const line of INTRO_LINES) {
      if (t >= line.from && t < line.to) this.ink(ctx, line.text, W / 2, line.from > 16 ? 88 : 12, line.color)
    }
    if (t >= WARN_FROM && t < CORE_IN + 1 && Math.floor(t * 4) % 2 === 0) {
      ctx.fillStyle = "rgba(255, 30, 60, 0.18)"
      ctx.fillRect(0, 0, W, H)
      this.ink(ctx, "WARNING", W / 2, 78, "#ff4040")
      this.ink(ctx, "CORE APPROACHING", W / 2, 90, "#ffb000")
    }
    if (Math.floor(t * 2) % 2 === 0) this.ink(ctx, "TAP TO SKIP", W - 4, H - 8, "#6c6684", "right")
  },
}

export type IntroMethods = typeof introMethods
