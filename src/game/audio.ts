import { asset } from "./asset"

type Theme = "ode" | "reef" | "swing" | "grand" | "minuet" | "off"

export type Bed = "off" | "intro" | "combat" | "rocks" | "war" | "frost" | "grave" | "sun" | "magma" | "boss" | "phoenix" | "hyper"

const BEDS: Record<Exclude<Bed, "off">, { src: string; loop: boolean; level: number }> = {
  intro: { src: asset("music/intro.mp3"), loop: true, level: 1 },
  combat: { src: asset("music/combat.mp3?v=3"), loop: true, level: 0.48 },
  rocks: { src: asset("music/event-horizon.mp3"), loop: true, level: 0.48 },
  war: { src: asset("music/atmospheric-descent.mp3"), loop: true, level: 0.48 },
  frost: { src: asset("music/frost.mp3?v=3"), loop: true, level: 0.48 },
  grave: { src: asset("music/worlds-below.mp3"), loop: true, level: 0.48 },
  sun: { src: asset("music/solar-furnace.mp3?v=3"), loop: true, level: 0.48 },
  magma: { src: asset("music/magma-rift.mp3?v=4"), loop: true, level: 0.48 },
  boss: { src: asset("music/boss-assault.mp3?v=2"), loop: true, level: 0.48 },
  phoenix: { src: asset("music/phoenix.mp3?v=3"), loop: true, level: 0.48 },
  hyper: { src: asset("music/hyper.mp3"), loop: false, level: 1 },
}

const NOTE: Record<string, number> = {
  C2: 36,
  D2: 38,
  E2: 40,
  F2: 41,
  G2: 43,
  A2: 45,
  Bb2: 46,
  B2: 47,
  C3: 48,
  D3: 50,
  E3: 52,
  F3: 53,
  Fs3: 54,
  G3: 55,
  A3: 57,
  Bb3: 58,
  B3: 59,
  C4: 60,
  Cs4: 61,
  D4: 62,
  Eb4: 63,
  E4: 64,
  F4: 65,
  Fs4: 66,
  G4: 67,
  A4: 69,
  Bb4: 70,
  B4: 71,
  C5: 72,
  D5: 74,
  E5: 76,
  F5: 77,
  Fs5: 78,
  G5: 79,
  A5: 81,
}

function tune(spec: string) {
  const out: number[] = []
  for (const tok of spec.split(/\s+/)) {
    if (!tok || tok === "|") continue
    out.push(tok === "." ? 0 : (NOTE[tok] ?? 0))
  }
  return out
}

function midi(n: number) {
  return 440 * 2 ** ((n - 69) / 12)
}

type Song = {
  step: number
  hold: number
  echo: boolean
  fifths: boolean
  lead: number[]
  bass: number[]
}

const SONGS: Record<Exclude<Theme, "off">, Song> = {
  reef: {
    step: 0.28,
    hold: 1.35,
    echo: true,
    fifths: false,
    lead: tune(`
      A4 . C5 . | D5 E5 D5 C5 | A4 . G4 . | E4 . . .
      A4 . C5 . | D5 . E5 G4 | A4 C5 D5 C5 | A4 . . .
      E5 . D5 C5 | D5 . A4 . | C5 D5 E5 G5 | E5 D5 C5 .
      C5 . A4 G4 | A4 C5 D5 E5 | D5 C5 A4 G4 | A4 . . .
      A4 . E5 . | D5 C5 A4 G4 | A4 . C5 D5 | E5 . . .
      G4 . A4 C5 | D5 E5 D5 C5 | A4 G4 E4 D4 | A4 . . .
    `),
    bass: tune(`
      A2 . E3 . | A2 . E3 . | A2 . E3 . | A2 . E3 .
      A2 . E3 . | A2 . G3 . | D2 . A2 . | A2 . E3 .
      F2 . C3 . | G2 . D3 . | A2 . E3 . | A2 . E3 .
      D2 . A2 . | F2 . C3 . | G2 . D3 . | A2 . E2 .
      A2 . E3 . | F2 . C3 . | G2 . D3 . | A2 . E3 .
      D2 . A2 . | E2 . A2 . | G2 . D3 . | A2 . . .
    `),
  },
  ode: {
    step: 0.24,
    hold: 0.92,
    echo: false,
    fifths: false,
    lead: tune(`
      Fs4 Fs4 G4 A4 | A4 G4 Fs4 E4 | D4 D4 E4 Fs4 | Fs4 E4 E4 .
      Fs4 Fs4 G4 A4 | A4 G4 Fs4 E4 | D4 D4 E4 Fs4 | E4 D4 D4 .
      E4 E4 Fs4 G4 | G4 Fs4 E4 D4 | Cs4 Cs4 D4 E4 | D4 Cs4 Cs4 .
      E4 E4 Fs4 G4 | G4 Fs4 E4 D4 | Cs4 Cs4 D4 E4 | D4 Cs4 Cs4 D4
      A4 A4 B4 A4 | A4 G4 Fs4 E4 | Fs4 G4 A4 Fs4 | E4 D4 D4 .
      Fs4 G4 A4 A4 | G4 Fs4 E4 D4 | E4 Fs4 G4 E4 | D4 D4 D4 .
    `),
    bass: tune(`
      D3 D3 D3 D3 | A2 A2 A2 A2 | D3 D3 D3 D3 | A2 A2 A2 A2
      G2 G2 G2 G2 | D3 D3 D3 D3 | A2 A2 A2 A2 | D3 D3 D3 D3
      A2 A2 A2 A2 | D3 D3 D3 D3 | A2 A2 A2 A2 | E3 E3 A2 A2
      A2 A2 A2 A2 | D3 D3 D3 D3 | A2 A2 E3 E3 | A2 A2 D3 D3
      D3 D3 G2 G2 | D3 D3 A2 A2 | D3 D3 G2 G2 | A2 A2 D3 D3
      G2 G2 D3 D3 | A2 A2 D3 D3 | G2 A2 A2 A2 | D3 D3 D3 D3
    `),
  },
  swing: {
    step: 0.17,
    hold: 0.72,
    echo: true,
    fifths: false,
    lead: tune(`
      D5 . B4 G4 | D5 . . B4 | E5 D5 B4 G4 | A4 . G4 .
      D5 . E5 G5 | D5 B4 . G4 | A4 . B4 D5 | C5 . B4 A4
      B4 . G4 . | A4 B4 D5 . | G4 . A4 B4 | A4 G4 . .
      D5 G5 . E5 | D5 B4 G4 . | A4 B4 A4 G4 | G4 . . .
      B4 D5 G5 . | E5 D5 B4 G4 | A4 . G4 E4 | D4 . G4 .
      B4 . D5 E5 | D5 B4 A4 G4 | A4 B4 G4 A4 | G4 . . .
    `),
    bass: tune(`
      G2 G2 D3 D3 | G2 G2 D3 . | G2 D3 G2 D3 | C3 . G2 .
      G2 G2 D3 D3 | G2 B2 D3 . | C3 . G2 . | D3 . G2 .
      G2 . D3 . | G2 G2 D3 D3 | E3 . C3 . | D3 D3 G2 .
      G2 G2 D3 B2 | C3 . D3 . | G2 D3 B2 G2 | G2 . . .
      G2 D3 G2 D3 | E3 . B2 . | C3 C3 G2 . | D3 . G2 .
      G2 G2 D3 D3 | G2 B2 D3 . | C3 D3 G2 D3 | G2 . . .
    `),
  },
  grand: {
    step: 0.23,
    hold: 1.25,
    echo: true,
    fifths: true,
    lead: tune(`
      D4 . A4 . | D5 . . . | C5 . A4 . | F4 . . .
      D4 F4 A4 D5 | C5 . A4 F4 | E4 F4 E4 D4 | D4 . . .
      A4 . D5 F5 | E5 D5 A4 F4 | G4 A4 C5 D5 | A4 . . .
      F4 . A4 C5 | D5 . C5 A4 | F4 G4 A4 F4 | E4 D4 . .
      D4 . . A4 | D5 F5 E5 D5 | C5 A4 F4 E4 | D4 . A4 .
      F5 E5 D5 A4 | C5 D5 A4 F4 | G4 . E4 . | D4 . . .
    `),
    bass: tune(`
      D2 . A2 . | D2 . A2 . | F2 . C3 . | D2 . A2 .
      D2 . A2 . | Bb2 . F2 . | C3 . G2 . | D2 . A2 .
      D2 . A2 . | F2 . C3 . | G2 . D3 . | A2 . E2 .
      D2 . A2 . | F2 . C3 . | Bb2 . A2 . | D2 . . .
      D2 A2 D3 A2 | D2 . A2 . | F2 C3 F2 C3 | D2 A2 D2 .
      D2 . A2 . | F2 . C3 . | G2 . A2 . | D2 . . .
    `),
  },
  minuet: {
    step: 0.19,
    hold: 0.88,
    echo: false,
    fifths: false,
    lead: tune(`
      D5 B4 G4 | A4 D4 Fs4 | G4 B4 D5 | A4 Fs4 D4
      D5 B4 G4 | A4 D5 Fs4 | G4 A4 Fs4 | G4 G4 G4
      B4 G4 D5 | C5 A4 Fs4 | G4 B4 A4 | G4 Fs4 G4
      A4 Fs4 D5 | B4 G4 D4 | E4 Fs4 D4 | G4 G4 G4
      D5 . B4 | C5 A4 Fs4 | G4 A4 B4 | A4 Fs4 D4
      G4 B4 D5 | A4 Fs4 G4 | Fs4 E4 D4 | G4 G4 G4
    `),
    bass: tune(`
      G2 D3 D3 | D2 A2 A2 | G2 D3 D3 | D2 A2 A2
      G2 D3 D3 | D2 A2 A2 | D2 A2 A2 | G2 D3 G2
      G2 D3 D3 | A2 E3 E3 | G2 D3 A2 | G2 D3 G2
      D2 A2 A2 | G2 D3 D3 | A2 D3 A2 | G2 D3 G2
      G2 D3 B2 | A2 E3 A2 | G2 D3 G2 | D2 A2 D3
      G2 D3 G2 | D2 A2 D3 | A2 D3 Fs3 | G2 D3 G2
    `),
  },
}

export class Sfx {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private music: GainNode | null = null
  private sfx: GainNode | null = null
  private noiseBuf: AudioBuffer | null = null
  // A second of steady noise, for long rumbles (made the first time it's needed).
  private rumbleBuf: AudioBuffer | null = null
  // The sun's roar (see roar()): its volume and filter while it plays, how to
  // stop it, and how many frames it has been silent.
  private roarGain: GainNode | null = null
  private roarFilter: BiquadFilterNode | null = null
  private roarStop: (() => void) | null = null
  private roarQuiet = 0
  private nextNote = 0
  private step = 0
  private theme: Theme = "off"
  private voices = new Map<string, AudioBuffer>()
  private voicePromise: Promise<void> | null = null
  private shotGate = 0
  private iceEar = 0
  private bed: Bed = "off"
  private loadedBed: Bed = "off"
  /* Tracks that failed to load. They are not requested again this session, so a
     missing or blocked file cannot make the player refetch it every frame. */
  private failedBeds = new Set<Bed>()
  private player: HTMLAudioElement | null = null
  private heard = false
  private nextKick = 0
  sfxOn = true
  musicOn = true

  unlock() {
    try {
      if (!this.ctx) {
        const ctx = new AudioContext({ latencyHint: "interactive" })
        const master = ctx.createGain()
        const music = ctx.createGain()
        const sfx = ctx.createGain()
        master.gain.value = 0.9
        music.gain.value = 0.68
        sfx.gain.value = 1.35
        music.connect(master)
        sfx.connect(master)
        master.connect(ctx.destination)
        const len = Math.floor(ctx.sampleRate * 0.25)
        const buf = ctx.createBuffer(1, len, ctx.sampleRate)
        const data = buf.getChannelData(0)
        for (let i = 0; i < len; i++) {
          const env = 1 - i / len
          data[i] = (Math.random() * 2 - 1) * env * env
        }
        this.ctx = ctx
        this.master = master
        this.music = music
        this.sfx = sfx
        this.noiseBuf = buf
      }
      if (this.ctx.state === "suspended") void this.ctx.resume()
      this.heard = true
      this.applyBed()
      window.setTimeout(() => this.loadVoices(), 700)
    } catch {
      this.heard = true
    }
  }

  resume() {
    if (this.ctx && this.ctx.state === "suspended") void this.ctx.resume()
    this.kick()
  }

  /* Silence everything while the page is hidden. The frame loop stops in a
     background tab, so music would otherwise keep playing on its own. */
  suspend() {
    this.player?.pause()
    this.titleAudio?.pause()
    if (this.ctx && this.ctx.state === "running") void this.ctx.suspend()
  }

  prime(next: Bed) {
    this.bed = next
  }

  private titleAudio: HTMLAudioElement | null = null
  private titleKick = 0

  playTitle() {
    if (!this.musicOn) {
      this.stopTitle()
      return
    }
    if (!this.titleAudio) {
      const audio = new Audio()
      audio.preload = "auto"
      audio.loop = true
      audio.src = asset("music/intro.mp3")
      audio.volume = 0.62
      this.titleAudio = audio
    }
    const audio = this.titleAudio
    if (!audio.paused) return
    const now = performance.now()
    if (now < this.titleKick) return
    this.titleKick = now + 700
    const pending = audio.play()
    if (pending && typeof pending.catch === "function") void pending.catch(() => {})
  }

  stopTitle() {
    const audio = this.titleAudio
    if (!audio || audio.paused) return
    audio.pause()
  }

  warm(src: string) {
    try {
      const audio = this.ensurePlayer()
      if (audio.getAttribute("src")) return
      audio.preload = "auto"
      audio.src = src
    } catch {
      /* a preload must not stop the game */
    }
  }

  setSfx(on: boolean) {
    this.sfxOn = on
    if (!this.ctx || !this.sfx) return
    this.sfx.gain.setTargetAtTime(on ? 1.35 : 0, this.ctx.currentTime, 0.02)
  }

  private dip = 1
  private dipClock = 0
  private waitingBed: Bed | null = null

  setMusic(on: boolean) {
    this.musicOn = on
    this.applyBed()
  }

  setBed(wanted: Bed) {
    const next: Bed = this.failedBeds.has(wanted) ? (this.failedBeds.has("combat") ? "off" : "combat") : wanted
    if (next === this.bed && !this.waitingBed) return
    if (this.waitingBed === next) return
    const from = this.bed
    this.bed = next
    const playing = !!(this.player && this.heard && this.musicOn && !this.player.paused && this.player.src !== "")
    if (playing && from !== "off" && next !== "off") {
      this.waitingBed = next
      return
    }
    this.waitingBed = null
    if (next !== "off") this.dip = 0
    this.applyBed()
    this.setMusicLevel(0)
  }

  private ensurePlayer() {
    if (this.player) return this.player
    const audio = new Audio()
    audio.preload = "auto"
    audio.volume = 1
    audio.addEventListener("error", () => {
      const err = audio.error
      if (!err || err.code === 1) return
      const failed = this.bed
      if (failed === "off" || failed === "combat") return
      const info = BEDS[failed]
      if (!info) return
      const src = audio.currentSrc || audio.src || ""
      if (!src.includes(info.src)) return
      this.failedBeds.add(failed)
      this.loadedBed = "off"
      this.bed = "combat"
      this.applyBed()
    })
    this.player = audio
    return audio
  }

  private liveBed(): Exclude<Bed, "off"> | "off" {
    return this.waitingBed ? this.loadedBed : this.bed
  }

  private setMusicLevel(amount: number) {
    if (!this.player || !this.musicOn) return
    this.player.volume = Math.max(0, Math.min(1, amount))
  }

  private applyBed() {
    let audio: HTMLAudioElement
    try {
      audio = this.ensurePlayer()
    } catch {
      return
    }
    try {
      if (audio.playbackRate !== 1) audio.playbackRate = 1
    } catch {
      /* a track that is not ready yet still plays at normal speed */
    }
    if (!this.musicOn || !this.heard || this.bed === "off") {
      audio.pause()
      return
    }
    const info = BEDS[this.bed]
    if (!info) return
    if (this.loadedBed !== this.bed) {
      const nextSrc = info.src
      const already = audio.src.endsWith(nextSrc)
      if (!already) {
        audio.pause()
        audio.src = nextSrc
      }
      audio.loop = info.loop
      this.loadedBed = this.bed
      if (this.bed === "hyper" || this.bed === "boss" || this.bed === "phoenix") {
        try {
          audio.currentTime = 0
        } catch {
          /* the file may not be seekable yet */
        }
      }
    }
    this.playNow()
  }

  private playNow() {
    const audio = this.player
    if (!audio || audio.src === "") return
    try {
      const pending = audio.play()
      if (pending && typeof pending.catch === "function") {
        void pending.catch(() => {
          this.nextKick = performance.now() + 450
        })
      }
    } catch {
      this.nextKick = performance.now() + 450
    }
  }

  private kick() {
    if (this.waitingBed) return
    const audio = this.player
    if (!audio || !this.musicOn || !this.heard || this.bed === "off" || !audio.paused) return
    const now = performance.now()
    if (now < this.nextKick) return
    this.nextKick = now + 700
    this.playNow()
  }

  close() {
    this.stopTitle()
    if (this.titleAudio) {
      this.titleAudio.src = ""
      this.titleAudio = null
    }
    if (this.player) {
      this.player.pause()
      this.player.src = ""
      this.player = null
    }
    const ctx = this.ctx
    this.ctx = null
    if (ctx) void ctx.close()
  }

  private musicBase = 0.68
  private musicLevel = 1
  private musicGoal = 1
  private duckUntil = 0
  private duckPin = 1
  private shotEar = 0
  private liveNotes = 0
  private coreGate = 0
  private jet: {
    osc: OscillatorNode
    flutter: OscillatorNode
    lfo: OscillatorNode
    gain: GainNode
    depth: GainNode
  }[] = []
  private pendingSay: string | null = null

  pinMusic(level: number) {
    this.duckPin = level
  }

  releaseMusic() {
    this.duckPin = 1
  }

  pulseMusic(level: number, seconds: number) {
    this.musicGoal = Math.min(this.musicGoal, level)
    const until = (this.ctx?.currentTime ?? 0) + seconds
    if (until > this.duckUntil) this.duckUntil = until
  }

  mix() {
    const audio = this.player
    return {
      paused: audio ? audio.paused : true,
      time: audio ? audio.currentTime : 0,
      vol: audio ? audio.volume : 0,
      bed: this.bed,
      diveVol: this.jet[0]?.gain.gain.value ?? 0,
    }
  }

  private blip(
    freq: number,
    when: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    bus: GainNode,
    slide?: number,
  ) {
    if (!this.ctx || !this.sfxOn || this.liveNotes > 32) return
    if (!Number.isFinite(freq) || freq <= 0 || !Number.isFinite(when) || !Number.isFinite(dur) || dur <= 0) return
    try {
      const t0 = Math.max(when, this.ctx.currentTime)
      const o = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      o.type = type
      o.frequency.setValueAtTime(Math.max(1, freq), t0)
      if (slide && slide > 0) o.frequency.exponentialRampToValueAtTime(Math.max(1, slide), t0 + dur)
      g.gain.setValueAtTime(Math.max(0.0001, vol), t0)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
      o.connect(g)
      g.connect(bus)
      o.start(t0)
      o.stop(t0 + dur + 0.02)
      this.liveNotes += 1
      o.onended = () => {
        this.liveNotes = Math.max(0, this.liveNotes - 1)
        o.disconnect()
        g.disconnect()
      }
    } catch {
      this.liveNotes = Math.max(0, this.liveNotes - 1)
    }
  }

  private now() {
    return this.ctx?.currentTime ?? 0
  }

  shoot() {
    if (!this.sfx || !this.ctx) return
    const t = this.ctx.currentTime
    if (t < this.shotEar) return
    this.shotEar = t + 0.045
    const f = 1180 + Math.random() * 160
    this.blip(f, t, 0.032, "square", 0.16, this.sfx, f * 0.45)
    this.pulseMusic(0.76, 0.14)
  }

  lance() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(220, t, 0.09, "sawtooth", 0.04, this.sfx, 90)
    this.blip(880, t, 0.06, "square", 0.05, this.sfx, 1760)
    this.pulseMusic(0.78, 0.16)
  }

  enemyShot() {
    this.foe("bee")
  }

  foe(kind: "bee" | "bug" | "armor" | "elite" | "boss") {
    if (!this.sfx || !this.ctx) return
    const t = this.ctx.currentTime
    if (kind !== "boss" && t < this.shotGate) return
    this.shotGate = t + (kind === "boss" ? 0.12 : 0.08)
    if (kind === "bee") this.blip(980, t, 0.035, "square", 0.09, this.sfx, 640)
    else if (kind === "bug") this.blip(220, t, 0.07, "square", 0.11, this.sfx, 80)
    else if (kind === "armor") {
      this.blip(130, t, 0.05, "square", 0.12, this.sfx, 70)
      this.blip(460, t + 0.03, 0.04, "square", 0.08, this.sfx, 160)
    } else if (kind === "elite") this.blip(720, t, 0.045, "square", 0.11, this.sfx, 1440)
    else {
      this.blip(160, t, 0.08, "sawtooth", 0.12, this.sfx, 70)
      this.blip(540, t + 0.05, 0.06, "square", 0.1, this.sfx, 120)
    }
  }

  acid() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(220, t, 0.14, "sawtooth", 0.16, this.sfx, 110)
    this.blip(440, t + 0.03, 0.1, "square", 0.1, this.sfx, 180)
  }

  sting() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(1480, t, 0.07, "square", 0.14, this.sfx, 520)
  }

  swarm() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(520, t, 0.08, "square", 0.12, this.sfx, 780)
    this.blip(760, t + 0.04, 0.07, "square", 0.1, this.sfx, 1040)
  }

  flame() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(180, t, 0.28, "sawtooth", 0.14, this.sfx, 90)
    this.blip(420, t + 0.02, 0.16, "square", 0.1, this.sfx, 220)
    this.hiss(t, 0.34, 0.12, 1.6)
  }

  magma() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(140, t, 0.16, "sawtooth", 0.16, this.sfx, 70)
    this.blip(320, t + 0.02, 0.1, "square", 0.12, this.sfx, 140)
  }

  cannon() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(240, t, 0.08, "square", 0.16, this.sfx, 90)
    this.blip(620, t + 0.02, 0.05, "square", 0.1, this.sfx, 240)
  }

  mirrorBeam(hot = false) {
    if (!this.sfx) return
    const t = this.now()
    if (!hot) {
      this.blip(740, t, 0.16, "square", 0.12, this.sfx, 1400)
      this.blip(1180, t + 0.04, 0.08, "square", 0.08, this.sfx, 1800)
      return
    }
    this.blip(980, t, 0.12, "square", 0.16, this.sfx, 360)
    this.blip(280, t, 0.14, "sawtooth", 0.1, this.sfx, 120)
  }

  mirrorShot() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(880, t, 0.06, "square", 0.14, this.sfx, 480)
  }

  wingLance(hot = false) {
    if (!this.sfx) return
    const t = this.now()
    if (!hot) {
      this.blip(180, t, 0.16, "square", 0.14, this.sfx, 320)
      this.blip(420, t + 0.03, 0.1, "square", 0.1, this.sfx, 160)
      return
    }
    this.blip(160, t, 0.18, "sawtooth", 0.16, this.sfx, 70)
    this.blip(480, t, 0.08, "square", 0.12, this.sfx, 180)
  }

  wingShot() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(720, t, 0.08, "square", 0.14, this.sfx, 280)
  }

  magmaCharge() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(160, t, 0.24, "sawtooth", 0.14, this.sfx, 280)
  }

  magmaBlast() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(120, t, 0.2, "sawtooth", 0.18, this.sfx, 60)
    this.blip(280, t + 0.03, 0.12, "square", 0.12, this.sfx, 120)
  }

  voidShot() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(320, t, 0.08, "square", 0.14, this.sfx, 160)
    this.blip(640, t + 0.03, 0.06, "square", 0.1, this.sfx, 320)
  }

  ice() {
    if (!this.sfx || !this.ctx) return
    const t = this.ctx.currentTime
    if (t < this.shotGate) return
    this.shotGate = t + 0.1
    this.blip(1560, t, 0.06, "square", 0.12, this.sfx, 880)
    this.blip(1040, t + 0.03, 0.07, "triangle", 0.08, this.sfx, 520)
  }

  iceCharge() {
    if (!this.sfx || !this.ctx) return
    const t = this.ctx.currentTime
    this.blip(520, t, 0.1, "square", 0.1, this.sfx, 1100)
  }

  iceWarn() {
    if (!this.sfx || !this.ctx) return
    const t = this.ctx.currentTime
    this.blip(740, t, 0.05, "square", 0.045, this.sfx, 980)
    this.blip(980, t + 0.08, 0.05, "square", 0.04, this.sfx, 1320)
  }

  iceHit() {
    if (!this.sfx || !this.ctx) return
    const t = this.ctx.currentTime
    if (t < this.iceEar) return
    this.iceEar = t + 0.06
    this.blip(1680, t, 0.03, "square", 0.05, this.sfx, 720)
  }

  iceShatter() {
    if (!this.sfx || !this.ctx) return
    const t = this.ctx.currentTime
    if (t < this.iceEar) return
    this.iceEar = t + 0.09
    this.blip(1420, t, 0.03, "square", 0.035, this.sfx, 640)
  }

  icePhase() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(880, t, 0.06, "square", 0.045, this.sfx, 660)
    this.blip(1170, t + 0.07, 0.06, "square", 0.04, this.sfx)
    this.blip(1560, t + 0.13, 0.05, "triangle", 0.03, this.sfx)
  }

  bossHit() {
    if (!this.ctx || !this.sfx || !this.noiseBuf || !this.sfxOn) return
    const t = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuf
    src.playbackRate.value = 0.5
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.28, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18)
    src.connect(g)
    g.connect(this.sfx)
    src.start(t)
    src.stop(t + 0.18)
    src.onended = () => {
      src.disconnect()
      g.disconnect()
    }
    this.blip(160, t, 0.12, "square", 0.12, this.sfx, 60)
    this.blip(720, t + 0.02, 0.07, "square", 0.08, this.sfx, 180)
  }

  bossTap() {
    if (!this.sfx) return
    this.blip(280, this.now(), 0.04, "square", 0.08, this.sfx, 140)
  }

  phase() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(196, t, 0.1, "square", 0.1, this.sfx, 520)
    this.blip(392, t + 0.08, 0.14, "square", 0.09, this.sfx, 784)
  }

  screech() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const o = this.ctx.createOscillator()
    o.type = "sawtooth"
    o.frequency.setValueAtTime(1760, t)
    o.frequency.exponentialRampToValueAtTime(210, t + 0.46)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.06, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48)
    o.connect(g)
    g.connect(this.sfx)
    o.start(t)
    o.stop(t + 0.5)
    o.onended = () => {
      o.disconnect()
      g.disconnect()
    }
    const o2 = this.ctx.createOscillator()
    o2.type = "square"
    o2.frequency.setValueAtTime(1320, t)
    o2.frequency.exponentialRampToValueAtTime(280, t + 0.34)
    const g2 = this.ctx.createGain()
    g2.gain.setValueAtTime(0.035, t)
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.36)
    o2.connect(g2)
    g2.connect(this.sfx)
    o2.start(t)
    o2.stop(t + 0.38)
    o2.onended = () => {
      o2.disconnect()
      g2.disconnect()
    }
  }

  phoenixCry() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const voice = (type: OscillatorType, from: number, to: number, dur: number, vol: number) => {
      const o = this.ctx!.createOscillator()
      o.type = type
      o.frequency.setValueAtTime(from, t)
      o.frequency.exponentialRampToValueAtTime(Math.max(40, to), t + dur)
      const g = this.ctx!.createGain()
      g.gain.setValueAtTime(vol, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      o.connect(g)
      g.connect(this.sfx!)
      o.start(t)
      o.stop(t + dur + 0.02)
      o.onended = () => {
        o.disconnect()
        g.disconnect()
      }
    }
    voice("sawtooth", 980, 160, 0.7, 0.085)
    voice("square", 740, 210, 0.52, 0.04)
    voice("sawtooth", 92, 46, 0.78, 0.065)
    this.hiss(t, 0.55, 0.09, 0.55)
  }

  // A short whoosh as the phoenix beats its wings down.
  phoenixFlap() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const ctx = this.ctx
    const t = ctx.currentTime
    try {
      const air = this.rumbleNoise()
      if (!air) return
      const n = ctx.createBufferSource()
      n.buffer = air
      n.loop = true
      n.playbackRate.value = 0.8
      const bp = ctx.createBiquadFilter()
      bp.type = "bandpass"
      bp.Q.value = 1.4
      bp.frequency.setValueAtTime(260, t)
      bp.frequency.exponentialRampToValueAtTime(700, t + 0.12)
      bp.frequency.exponentialRampToValueAtTime(220, t + 0.3)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(0.34, t + 0.08)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32)
      n.connect(bp)
      bp.connect(g)
      g.connect(this.sfx)
      n.start(t)
      n.stop(t + 0.34)
      n.onended = () => {
        n.disconnect()
        bp.disconnect()
        g.disconnect()
      }
    } catch {
      /* sound must never break the game */
    }
  }

  // The fire breath: a roaring hiss with crackles, lasting as long as the stream.
  phoenixBreath(seconds: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const dur = Math.max(0.3, Math.min(4, seconds))
    try {
      const roar = this.rumbleNoise()
      if (roar) {
        const n = ctx.createBufferSource()
        n.buffer = roar
        n.loop = true
        n.playbackRate.value = 0.7
        const lp = ctx.createBiquadFilter()
        lp.type = "lowpass"
        lp.frequency.setValueAtTime(500, t)
        lp.frequency.linearRampToValueAtTime(1500, t + 0.2)
        lp.frequency.linearRampToValueAtTime(1100, t + dur)
        const g = ctx.createGain()
        g.gain.setValueAtTime(0.0001, t)
        g.gain.linearRampToValueAtTime(0.26, t + 0.12)
        g.gain.setValueAtTime(0.22, t + dur - 0.15)
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.2)
        n.connect(lp)
        lp.connect(g)
        g.connect(this.sfx)
        n.start(t)
        n.stop(t + dur + 0.25)
        n.onended = () => {
          n.disconnect()
          lp.disconnect()
          g.disconnect()
        }
      }
      const growl = ctx.createOscillator()
      growl.type = "sawtooth"
      growl.frequency.setValueAtTime(70, t)
      growl.frequency.linearRampToValueAtTime(58, t + dur)
      const gg = ctx.createGain()
      gg.gain.setValueAtTime(0.0001, t)
      gg.gain.linearRampToValueAtTime(0.05, t + 0.1)
      gg.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15)
      growl.connect(gg)
      gg.connect(this.sfx)
      growl.start(t)
      growl.stop(t + dur + 0.2)
      growl.onended = () => {
        growl.disconnect()
        gg.disconnect()
      }
      for (let i = 0; i < Math.round(dur * 9); i++) this.hiss(t + Math.random() * dur, 0.05, 0.08, 1.8)
    } catch {
      /* sound must never break the game */
    }
  }

  // A ring of fire bursting out: a deep whoomp with a rush of flame.
  phoenixRing() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const ctx = this.ctx
    const t = ctx.currentTime
    try {
      const o = ctx.createOscillator()
      o.type = "sine"
      o.frequency.setValueAtTime(150, t)
      o.frequency.exponentialRampToValueAtTime(42, t + 0.45)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(0.27, t + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5)
      o.connect(g)
      g.connect(this.sfx)
      o.start(t)
      o.stop(t + 0.52)
      o.onended = () => {
        o.disconnect()
        g.disconnect()
      }
      const air = this.rumbleNoise()
      if (air) {
        const n = ctx.createBufferSource()
        n.buffer = air
        n.loop = true
        const bp = ctx.createBiquadFilter()
        bp.type = "bandpass"
        bp.Q.value = 0.9
        bp.frequency.setValueAtTime(1800, t)
        bp.frequency.exponentialRampToValueAtTime(300, t + 0.6)
        const ng = ctx.createGain()
        ng.gain.setValueAtTime(0.0001, t)
        ng.gain.linearRampToValueAtTime(0.24, t + 0.03)
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.65)
        n.connect(bp)
        bp.connect(ng)
        ng.connect(this.sfx)
        n.start(t)
        n.stop(t + 0.7)
        n.onended = () => {
          n.disconnect()
          bp.disconnect()
          ng.disconnect()
        }
      }
      for (let i = 0; i < 4; i++) this.hiss(t + 0.05 + Math.random() * 0.4, 0.05, 0.06, 1.5 + Math.random())
    } catch {
      /* sound must never break the game */
    }
  }

  // A tone that slides from f0 to f1, with a quick attack and a fade.
  private voice(type: OscillatorType, f0: number, f1: number, when: number, dur: number, vol: number, attack = 0.02) {
    if (!this.ctx || !this.sfx) return
    const ctx = this.ctx
    const o = ctx.createOscillator()
    o.type = type
    o.frequency.setValueAtTime(f0, when)
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), when + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, when)
    g.gain.linearRampToValueAtTime(vol, when + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur)
    o.connect(g)
    g.connect(this.sfx)
    o.start(when)
    o.stop(when + dur + 0.02)
    o.onended = () => {
      o.disconnect()
      g.disconnect()
    }
  }

  // Filtered noise whose pitch slides from f0 to f1 (a roar, a rush, a hiss).
  private noiseBand(when: number, dur: number, vol: number, f0: number, f1: number, q = 1, type: BiquadFilterType = "bandpass", attack = 0.04) {
    if (!this.ctx || !this.sfx) return
    const ctx = this.ctx
    const buf = this.rumbleNoise()
    if (!buf) return
    const n = ctx.createBufferSource()
    n.buffer = buf
    n.loop = true
    const f = ctx.createBiquadFilter()
    f.type = type
    f.Q.value = q
    f.frequency.setValueAtTime(f0, when)
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), when + dur)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, when)
    g.gain.linearRampToValueAtTime(vol, when + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur)
    n.connect(f)
    f.connect(g)
    g.connect(this.sfx)
    n.start(when)
    n.stop(when + dur + 0.05)
    n.onended = () => {
      n.disconnect()
      f.disconnect()
      g.disconnect()
    }
  }

  // VOIDWING: it roars past overhead, rising then falling in pitch as it goes.
  vwRoar() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.6, 0.32, 300, 1400, 0.9, "bandpass", 0.5)
      this.noiseBand(t + 0.55, 0.8, 0.32, 1400, 180, 0.9, "bandpass", 0.03)
      this.voice("sawtooth", 70, 110, t, 0.6, 0.08, 0.5)
      this.voice("sawtooth", 110, 42, t + 0.55, 0.8, 0.1, 0.03)
    } catch {
      /* sound must never break the game */
    }
  }

  // VOIDWING: its engines braking hard as it drops into place.
  vwEngine(seconds: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const d = Math.max(0.4, Math.min(3, seconds))
    try {
      this.noiseBand(t, d, 0.26, 900, 220, 0.7, "lowpass", 0.15)
      this.voice("sawtooth", 62, 38, t, d, 0.1, 0.2)
      this.voice("square", 93, 57, t, d, 0.04, 0.2)
    } catch {
      /* sound must never break the game */
    }
  }

  // VOIDWING: a deep, two-note horn blast as it arrives.
  vwHorn() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      for (const [f, v] of [
        [55, 0.16],
        [55.6, 0.12],
        [82.5, 0.1],
        [110, 0.05],
      ] as const) {
        this.voice("sawtooth", f, f * 0.97, t, 1.5, v, 0.08)
      }
      this.voice("sine", 41, 36, t, 1.6, 0.3, 0.06)
      this.noiseBand(t, 1.2, 0.12, 400, 150, 0.6, "lowpass", 0.05)
    } catch {
      /* sound must never break the game */
    }
  }

  // VOIDWING: a deep cannon boom from a wing gun.
  vwCannon() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sine", 140, 38, t, 0.28, 0.22, 0.005)
      this.voice("square", 90, 45, t, 0.12, 0.06, 0.005)
      this.noiseBand(t, 0.2, 0.22, 1600, 300, 0.8, "bandpass", 0.005)
    } catch {
      /* sound must never break the game */
    }
  }

  // VOIDWING: the lance charging, a whine that rises over `seconds`.
  vwCharge(seconds: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const d = Math.max(0.3, Math.min(2, seconds))
    try {
      const o = ctx.createOscillator()
      o.type = "sawtooth"
      o.frequency.setValueAtTime(220, t)
      o.frequency.exponentialRampToValueAtTime(1500, t + d)
      const trem = ctx.createOscillator()
      trem.frequency.setValueAtTime(8, t)
      trem.frequency.linearRampToValueAtTime(26, t + d)
      const tg = ctx.createGain()
      tg.gain.value = 0.05
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(0.1, t + d * 0.9)
      g.gain.linearRampToValueAtTime(0.0001, t + d + 0.02)
      trem.connect(tg)
      tg.connect(g.gain)
      o.connect(g)
      g.connect(this.sfx)
      o.start(t)
      trem.start(t)
      o.stop(t + d + 0.05)
      trem.stop(t + d + 0.05)
      o.onended = () => {
        o.disconnect()
        trem.disconnect()
        tg.disconnect()
        g.disconnect()
      }
    } catch {
      /* sound must never break the game */
    }
  }

  // VOIDWING: the lance firing, a heavy crackling buzz for `seconds`.
  vwBeam(seconds: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const d = Math.max(0.3, Math.min(2.5, seconds))
    try {
      this.voice("sawtooth", 72, 64, t, d, 0.12, 0.02)
      this.voice("square", 145, 128, t, d, 0.04, 0.02)
      this.noiseBand(t, d, 0.18, 2200, 1400, 0.7, "bandpass", 0.02)
      this.voice("sine", 300, 60, t, 0.25, 0.2, 0.005)
    } catch {
      /* sound must never break the game */
    }
  }

  // VOIDWING: a quick rising double beep as its missiles lock on.
  vwLock() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    for (let i = 0; i < 3; i++) this.voice("square", 880 + i * 220, 880 + i * 220, t + i * 0.13, 0.08, 0.11, 0.005)
  }

  // VOIDWING: the fighter bay alarm, a two-tone klaxon.
  vwAlarm() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    for (let i = 0; i < 3; i++) {
      this.voice("square", 440, 440, t + i * 0.28, 0.13, 0.1, 0.01)
      this.voice("square", 330, 330, t + i * 0.28 + 0.14, 0.13, 0.1, 0.01)
    }
  }

  // LEVIATHAN: a deep rumble building as it approaches, for `seconds`.
  leviRumble(seconds: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const d = Math.max(0.5, Math.min(4, seconds))
    try {
      this.voice("sine", 38, 52, t, d, 0.3, d * 0.8)
      this.voice("triangle", 57, 76, t, d, 0.08, d * 0.8)
      this.noiseBand(t, d, 0.16, 180, 320, 1, "lowpass", d * 0.8)
      this.noiseBand(t + d * 0.4, d * 0.6, 0.05, 4000, 7000, 3, "bandpass", d * 0.4)
    } catch {
      /* sound must never break the game */
    }
  }

  // LEVIATHAN: its roar, a huge, cold bellow with a hiss of frost.
  leviRoar() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sawtooth", 150, 70, t, 1.1, 0.16, 0.04)
      this.voice("sawtooth", 157, 74, t + 0.02, 1.1, 0.12, 0.04)
      this.voice("square", 300, 120, t, 0.9, 0.05, 0.04)
      this.noiseBand(t, 1.1, 0.3, 900, 300, 1.2, "bandpass", 0.04)
      this.noiseBand(t + 0.1, 1.2, 0.12, 6000, 3000, 2, "highpass", 0.1)
      this.voice("sine", 60, 30, t, 1.2, 0.35, 0.01)
    } catch {
      /* sound must never break the game */
    }
  }

  // LEVIATHAN: ice creaking and cracking as it freezes.
  leviCrackle() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      for (let i = 0; i < 4; i++) this.noiseBand(t + i * 0.04 + Math.random() * 0.02, 0.04, 0.45, 5000, 3000, 3, "bandpass", 0.001)
      this.voice("triangle", 2200, 1700, t, 0.12, 0.12, 0.002)
    } catch {
      /* sound must never break the game */
    }
  }

  // LEVIATHAN: shattering into ice, a burst of glassy crashes and chimes.
  leviShatterSound() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.6, 0.35, 6000, 2000, 1, "highpass", 0.002)
      this.noiseBand(t, 0.4, 0.25, 1200, 300, 1, "bandpass", 0.002)
      for (let i = 0; i < 10; i++) {
        const f = 1800 + Math.random() * 2600
        this.voice("triangle", f, f * 0.98, t + 0.05 + i * 0.07 + Math.random() * 0.04, 0.35, 0.05, 0.003)
      }
    } catch {
      /* sound must never break the game */
    }
  }

  // A mine dropping from a mine layer: a soft metallic clunk.
  minePlop() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("triangle", 420, 180, t, 0.1, 0.08, 0.003)
      this.voice("square", 1300, 1300, t, 0.03, 0.03, 0.002)
    } catch {
      /* sound must never break the game */
    }
  }

  // A mine bursting into shrapnel: a sharp crack.
  mineBurst() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.18, 0.22, 3000, 600, 1, "bandpass", 0.002)
      this.voice("square", 600, 90, t, 0.16, 0.08, 0.002)
    } catch {
      /* sound must never break the game */
    }
  }

  // The bonus UFO crossing: the classic warbling siren, for `seconds`.
  ufo(seconds: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const d = Math.max(0.5, Math.min(6, seconds))
    try {
      const o = ctx.createOscillator()
      o.type = "square"
      o.frequency.value = 700
      const wob = ctx.createOscillator()
      wob.frequency.value = 7
      const wg = ctx.createGain()
      wg.gain.value = 180
      const lp = ctx.createBiquadFilter()
      lp.type = "lowpass"
      lp.frequency.value = 2200
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(0.05, t + 0.15)
      g.gain.setValueAtTime(0.05, t + d - 0.3)
      g.gain.linearRampToValueAtTime(0.0001, t + d)
      wob.connect(wg)
      wg.connect(o.frequency)
      o.connect(lp)
      lp.connect(g)
      g.connect(this.sfx)
      o.start(t)
      wob.start(t)
      o.stop(t + d + 0.05)
      wob.stop(t + d + 0.05)
      o.onended = () => {
        o.disconnect()
        wob.disconnect()
        wg.disconnect()
        lp.disconnect()
        g.disconnect()
      }
    } catch {
      /* sound must never break the game */
    }
  }

  // The marching wall's step: one of four falling bass notes, round and round.
  marchStep(note: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const f = [98, 87, 78, 73][note % 4]!
    try {
      this.voice("square", f, f * 0.96, t, 0.09, 0.07, 0.003)
      this.voice("triangle", f * 2, f * 1.9, t, 0.06, 0.04, 0.003)
    } catch {
      /* sound must never break the game */
    }
  }

  // The ambush warning: two quick rising whoops.
  ambushWarn() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      for (const at of [0, 0.3]) {
        this.voice("sawtooth", 300, 1100, t + at, 0.24, 0.08, 0.005)
        this.voice("square", 302, 1110, t + at, 0.24, 0.04, 0.005)
      }
    } catch {
      /* sound must never break the game */
    }
  }

  // The rescue pod appearing: a hopeful little distress beacon.
  podCall() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      ;[0, 0.16, 0.32].forEach((at, i) => this.voice("triangle", [880, 1175, 1568][i]!, [880, 1175, 1568][i]!, t + at, 0.12, 0.1, 0.004))
    } catch {
      /* sound must never break the game */
    }
  }

  // A star torn apart: a long rising tearing hiss over a deep groan.
  starTear() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 2.4, 0.16, 400, 3200, 3, "bandpass", 0.6)
      this.voice("sawtooth", 90, 40, t, 2.6, 0.04, 0.8)
      this.noiseBand(t + 1.2, 2.2, 0.14, 220, 90, 1, "lowpass", 0.8)
    } catch {
      /* sound must never break the game */
    }
  }

  // A gravity surge's warning: a deep throb rising, like something drawing breath.
  surgeWarn() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sine", 50, 90, t, 1.2, 0.08, 0.5)
      this.voice("triangle", 100, 180, t + 0.1, 1.1, 0.03, 0.6)
      this.noiseBand(t, 1.2, 0.1, 300, 900, 4, "bandpass", 0.9)
    } catch {
      /* sound must never break the game */
    }
  }

  // The pull itself: a long, falling, sucking whoosh.
  surgePull() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 1.6, 0.24, 1800, 160, 1.4, "bandpass", 0.2)
      this.voice("sine", 140, 45, t, 1.6, 0.07, 0.1)
    } catch {
      /* sound must never break the game */
    }
  }

  // A rock about to be flung: a bright, rising ping.
  slingWarn() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("square", 880, 1320, t, 0.25, 0.03, 0.01)
      this.voice("square", 880, 1320, t + 0.35, 0.25, 0.03, 0.01)
    } catch {
      /* sound must never break the game */
    }
  }

  // The rock flung out: a whipping swoosh.
  slingThrow() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.45, 0.22, 600, 3000, 2, "bandpass", 0.02)
    } catch {
      /* sound must never break the game */
    }
  }

  // Something huge passing far away: a low, slow drone that swells and fades.
  distantRoar() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 6, 0.22, 180, 120, 1.2, "lowpass", 2.5)
      this.voice("sawtooth", 55, 49, t + 0.5, 5, 0.035, 2)
      this.voice("sine", 82, 78, t + 1, 4.5, 0.03, 1.8)
    } catch {
      /* sound must never break the game */
    }
  }

  // World 4's sounds of the places. An insect's quick chirps (jungle).
  chirp() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const f = 3200 + Math.random() * 1600
    try {
      for (let i = 0; i < 3 + Math.floor(Math.random() * 3); i++) this.voice("square", f, f * 0.96, t + i * 0.07, 0.035, 0.012, 0.004)
    } catch {
      /* sound must never break the game */
    }
  }

  // A bird calling somewhere in the trees: two falling whistles.
  birdCall() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const f = 1500 + Math.random() * 900
    try {
      this.voice("sine", f * 1.3, f, t, 0.16, 0.03, 0.01)
      this.voice("sine", f * 1.2, f * 0.85, t + 0.2, 0.2, 0.025, 0.01)
    } catch {
      /* sound must never break the game */
    }
  }

  // A drop of water falling into a pool, echoing (more in the caves).
  drip(cave = false) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const f = 900 + Math.random() * 700
    try {
      this.voice("sine", f * 1.8, f, t, 0.08, 0.05, 0.002)
      this.voice("sine", f * 1.8, f, t + 0.18, 0.08, 0.018, 0.002)
      if (cave) this.voice("sine", f * 1.8, f, t + 0.38, 0.08, 0.008, 0.002)
    } catch {
      /* sound must never break the game */
    }
  }

  // World 6's sounds. Lava: a thick, low bubbling blorp.
  lavaBlorp() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const f = 70 + Math.random() * 50
    try {
      this.voice("sine", f, f * 2.2, t, 0.14, 0.06, 0.01)
      this.voice("sine", f * 1.4, f * 2.6, t + 0.09, 0.1, 0.035, 0.01)
      this.noiseBand(t + 0.08, 0.08, 0.03, 900, 400, 2, "bandpass", 0.005)
    } catch {
      /* sound must never break the game */
    }
  }

  // A weapon's top level running out: a short falling tone.
  powerDown() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("triangle", 880, 330, t, 0.25, 0.03, 0.01)
    } catch {
      /* sound must never break the game */
    }
  }

  // The Nova charged: a bright rising chime.
  novaReady() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      for (let i = 0; i < 4; i++) this.voice("triangle", 660 * Math.pow(1.26, i), 660 * Math.pow(1.26, i), t + i * 0.07, 0.16, 0.035, 0.005)
    } catch {
      /* sound must never break the game */
    }
  }

  // The Nova going off: a deep whoomph and a shimmering sweep.
  shipNova() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sine", 120, 30, t, 0.8, 0.12, 0.005)
      this.noiseBand(t, 0.9, 0.08, 6000, 800, 1, "lowpass", 0.01)
      this.voice("sawtooth", 200, 1600, t, 0.5, 0.03, 0.01)
    } catch {
      /* sound must never break the game */
    }
  }

  // A drone sidestepping a shot: a quick thruster zip.
  dodgeZip() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("square", 900, 1600, t, 0.07, 0.018, 0.002)
      this.noiseBand(t, 0.08, 0.02, 2400, 3600, 2, "bandpass", 0.002)
    } catch {
      /* sound must never break the game */
    }
  }

  // A wisp blinking out of sight: a falling, warbling zap.
  blinkZap() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sine", 1400, 300, t, 0.18, 0.03, 0.005)
      this.voice("triangle", 700, 1500, t + 0.3, 0.12, 0.02, 0.005)
    } catch {
      /* sound must never break the game */
    }
  }

  // A sniper taking aim: a rising whine.
  snipeCharge() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sawtooth", 300, 1400, t, 0.8, 0.018, 0.1)
    } catch {
      /* sound must never break the game */
    }
  }

  // The sniper's bolt: a sharp crack.
  snipeFire() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("square", 1800, 200, t, 0.12, 0.04, 0.002)
      this.noiseBand(t, 0.1, 0.05, 3000, 1200, 1, "bandpass", 0.002)
    } catch {
      /* sound must never break the game */
    }
  }

  // Wreckage swallowed by the black hole: a deep, stretched-out thud.
  holeSwallow() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sine", 90, 30, t, 0.9, 0.07, 0.01)
      this.noiseBand(t, 0.7, 0.04, 400, 80, 1, "lowpass", 0.02)
    } catch {
      /* sound must never break the game */
    }
  }

  // A ripple of gravity rolling out: a slow, deep "whum".
  gravWhum() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sine", 42, 60, t, 0.5, 0.09, 0.15)
      this.voice("sine", 60, 36, t + 0.4, 1.2, 0.06, 0.1)
    } catch {
      /* sound must never break the game */
    }
  }

  // A magnetic flare on the disk: a short electric sizzle.
  flareSizzle() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.35, 0.025, 4000, 2400, 2, "bandpass", 0.01)
      for (let i = 0; i < 4; i++) this.noiseBand(t + i * 0.06, 0.02, 0.02, 6000, 5000, 3, "bandpass", 0.001)
    } catch {
      /* sound must never break the game */
    }
  }

  // Parrots bursting out of the trees: a few harsh squawks.
  parrotSquawk() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      for (let i = 0; i < 4; i++) {
        const at = t + i * 0.13 + Math.random() * 0.05
        this.voice("sawtooth", 1300 + Math.random() * 500, 900, at, 0.11, 0.018, 0.005)
      }
    } catch {
      /* sound must never break the game */
    }
  }

  // Stone crumbling off the ruins: a rattle of falling pieces.
  stoneCrumble() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.5, 0.05, 500, 200, 1, "lowpass", 0.02)
      for (let i = 0; i < 5; i++) this.noiseBand(t + 0.08 + i * 0.11, 0.05, 0.03, 1400 - i * 120, 700, 2, "bandpass", 0.002)
    } catch {
      /* sound must never break the game */
    }
  }

  // A cloud of bats: a flutter of wings and thin squeaks.
  batSqueaks() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 1.4, 0.03, 900, 1200, 2, "bandpass", 0.3)
      for (let i = 0; i < 6; i++) this.voice("sine", 4200 + Math.random() * 1200, 3600, t + i * 0.2 + Math.random() * 0.1, 0.05, 0.012, 0.002)
    } catch {
      /* sound must never break the game */
    }
  }

  // The carved Queens' eyes glowing: a low, eerie hum.
  eyeHum() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sine", 110, 104, t, 2, 0.03, 0.6)
      this.voice("sine", 166, 158, t + 0.1, 1.8, 0.02, 0.6)
    } catch {
      /* sound must never break the game */
    }
  }

  // Something huge in the cave wall: a slow, deep growl.
  caveGrowl() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sawtooth", 48, 40, t, 1.6, 0.035, 0.4)
      this.noiseBand(t, 1.6, 0.04, 220, 120, 2, "bandpass", 0.4)
    } catch {
      /* sound must never break the game */
    }
  }

  // An egg twitching in the hive: a small wet squelch.
  eggSquelch() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sine", 220, 90, t, 0.15, 0.03, 0.005)
      this.noiseBand(t, 0.12, 0.02, 700, 300, 2, "bandpass", 0.004)
    } catch {
      /* sound must never break the game */
    }
  }

  // Debris burning up as it falls past: a rushing, crackling roar.
  burnWhoosh() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 1.6, 0.05, 600, 1800, 1.2, "bandpass", 0.5)
      for (let i = 0; i < 5; i++) this.noiseBand(t + 0.2 + i * 0.2, 0.04, 0.02, 3000, 2000, 2, "bandpass", 0.002)
    } catch {
      /* sound must never break the game */
    }
  }

  // A red sprite flashing high over a storm: a faint electric crackle.
  spriteCrackle() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      for (let i = 0; i < 6; i++) this.noiseBand(t + i * 0.045, 0.03, 0.025, 5000, 3000, 3, "bandpass", 0.001)
      this.voice("square", 180, 90, t, 0.25, 0.008, 0.01)
    } catch {
      /* sound must never break the game */
    }
  }

  // Sky rays calling to each other over the clouds: soft, low, hollow notes.
  rayCall() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sine", 330, 260, t, 1.1, 0.025, 0.3)
      this.voice("sine", 392, 330, t + 0.7, 1, 0.02, 0.3)
    } catch {
      /* sound must never break the game */
    }
  }

  // A rocket lifting off far away: a low, swelling roar fading as it climbs.
  rocketLaunch() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 3.2, 0.06, 220, 520, 1, "lowpass", 0.9)
      this.voice("sawtooth", 46, 62, t, 3, 0.02, 1.2)
    } catch {
      /* sound must never break the game */
    }
  }

  // A volcano erupting far off: a deep, distant boom and a long rumble.
  farBoom() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sine", 58, 34, t, 1.2, 0.08, 0.02)
      this.noiseBand(t, 2.2, 0.1, 260, 70, 1, "lowpass", 0.06)
    } catch {
      /* sound must never break the game */
    }
  }

  // The magma chambers shaking: a low grinding rumble and falling grit.
  tremor() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 1.5, 0.1, 160, 60, 1, "lowpass", 0.3)
      this.voice("sawtooth", 38, 30, t, 1.4, 0.025, 0.4)
      for (let i = 0; i < 5; i++) this.noiseBand(t + 0.2 + i * 0.22, 0.05, 0.02, 2400, 1600, 2, "bandpass", 0.003)
    } catch {
      /* sound must never break the game */
    }
  }

  // A rock tumbling down the crater wall: a rattle of knocks, then the splash.
  rockTumble() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      for (let i = 0; i < 6; i++) {
        const at = t + i * 0.22 + Math.random() * 0.06
        this.noiseBand(at, 0.07, 0.035 + i * 0.006, 700 - i * 60, 300, 2, "bandpass", 0.003)
      }
      this.noiseBand(t, 1.4, 0.02, 400, 200, 1, "lowpass", 0.4)
    } catch {
      /* sound must never break the game */
    }
  }

  rockSplash() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.35, 0.07, 800, 150, 0.8, "lowpass", 0.005)
      this.voice("sine", 110, 50, t, 0.3, 0.05, 0.005)
      this.noiseBand(t + 0.08, 0.9, 0.025, 3000, 1800, 1, "highpass", 0.2)
    } catch {
      /* sound must never break the game */
    }
  }

  // A lava serpent breaching: a deep, rasping growl and a hiss.
  serpentHiss() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sawtooth", 70, 46, t, 1.1, 0.035, 0.25)
      this.voice("square", 52, 38, t + 0.1, 0.9, 0.018, 0.3)
      this.noiseBand(t + 0.15, 1.2, 0.04, 2600, 1400, 3, "bandpass", 0.4)
    } catch {
      /* sound must never break the game */
    }
  }

  // Lava spurting up out of the lake: a gloopy whoosh.
  lavaSpurt() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.45, 0.05, 500, 1400, 2, "bandpass", 0.05)
      this.voice("sine", 90, 180, t, 0.2, 0.04, 0.01)
    } catch {
      /* sound must never break the game */
    }
  }

  // A volcanic bomb coming down: a falling whistle; and its landing.
  bombWhistle() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sine", 1400, 420, t, 1.1, 0.025, 0.1)
      this.noiseBand(t, 1.1, 0.03, 2000, 600, 6, "bandpass", 0.3)
    } catch {
      /* sound must never break the game */
    }
  }

  bombBlast() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.4, 0.14, 900, 120, 0.7, "lowpass", 0.004)
      this.voice("sine", 90, 40, t, 0.4, 0.09, 0.005)
      this.noiseBand(t + 0.05, 0.6, 0.04, 3000, 1500, 1, "highpass", 0.05)
    } catch {
      /* sound must never break the game */
    }
  }

  // A fire geyser: a rising hiss and rumble under the floor, then the blast.
  geyserRumble() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 1.0, 0.06, 200, 700, 3, "bandpass", 0.6)
      this.voice("sawtooth", 50, 80, t, 1.0, 0.03, 0.5)
    } catch {
      /* sound must never break the game */
    }
  }

  geyserBlast() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.7, 0.13, 1200, 300, 0.8, "bandpass", 0.01)
      this.noiseBand(t, 0.5, 0.06, 4000, 2000, 1, "highpass", 0.01)
    } catch {
      /* sound must never break the game */
    }
  }

  // Crystal humming in the magma chambers: a low glassy tone.
  crystalHum() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const f = [392, 466, 523, 587][Math.floor(Math.random() * 4)] ?? 466
    try {
      this.voice("triangle", f, f, t, 1.6, 0.014, 0.6)
      this.voice("sine", f * 2.01, f * 2.01, t + 0.05, 1.3, 0.008, 0.5)
    } catch {
      /* sound must never break the game */
    }
  }

  // A fire bird's cry.
  fireCry() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("square", 1500, 2400, t, 0.08, 0.012, 0.005)
      this.voice("square", 2200, 1300, t + 0.1, 0.14, 0.012, 0.005)
    } catch {
      /* sound must never break the game */
    }
  }

  // World 5's sounds. The aurora: a soft, high, glassy chord.
  auroraChime() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const base = [1318, 1568, 1976, 2349][Math.floor(Math.random() * 4)] ?? 1568
    try {
      this.voice("sine", base, base, t, 1.4, 0.018, 0.4)
      this.voice("sine", base * 1.5, base * 1.5, t + 0.15, 1.2, 0.012, 0.4)
      this.voice("triangle", base * 2, base * 2, t + 0.3, 0.9, 0.006, 0.3)
    } catch {
      /* sound must never break the game */
    }
  }

  // Chunks of ice knocking together in the rings: a bright clink or two.
  iceClink() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const f = 2200 + Math.random() * 1400
    try {
      this.voice("triangle", f, f * 0.96, t, 0.12, 0.03, 0.002)
      if (Math.random() < 0.6) this.voice("triangle", f * 1.27, f * 1.2, t + 0.07 + Math.random() * 0.08, 0.1, 0.02, 0.002)
    } catch {
      /* sound must never break the game */
    }
  }

  // An ice geyser erupting off the planet: a soft rushing hiss and glitter.
  iceHiss() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 1.6, 0.04, 3000, 6000, 1.5, "bandpass", 0.3)
      for (let i = 0; i < 4; i++) this.voice("triangle", 3200 + i * 420, 3000 + i * 400, t + 0.3 + i * 0.18, 0.15, 0.012, 0.003)
    } catch {
      /* sound must never break the game */
    }
  }

  // Two chunks of ice smashing together: a knock and a shower of tinkles.
  iceSmash() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.16, 0.08, 1800, 600, 1, "bandpass", 0.003)
      for (let i = 0; i < 7; i++) {
        const f = 2400 + Math.random() * 2400
        this.voice("triangle", f, f * 0.95, t + 0.04 + i * 0.05 + Math.random() * 0.04, 0.1, 0.018, 0.002)
      }
    } catch {
      /* sound must never break the game */
    }
  }

  // Snow birds calling as they cross: a few thin, falling chirps.
  birdCry() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      for (let i = 0; i < 3; i++) {
        const at = t + i * 0.28 + Math.random() * 0.1
        this.voice("sine", 2600 + Math.random() * 300, 1700, at, 0.12, 0.022, 0.01)
      }
    } catch {
      /* sound must never break the game */
    }
  }

  // A giant beast far off in the blizzard: a long, deep, mournful call.
  beastCall() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sawtooth", 92, 70, t, 2.2, 0.03, 0.6)
      this.voice("sine", 138, 104, t + 0.1, 2, 0.03, 0.6)
      this.noiseBand(t, 2, 0.02, 400, 250, 2, "bandpass", 0.6)
    } catch {
      /* sound must never break the game */
    }
  }

  // The glacier creaking as it splits: a groaning grind and a crack.
  iceCreak() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sawtooth", 70 + Math.random() * 30, 48, t, 0.5, 0.025, 0.1)
      this.noiseBand(t, 0.45, 0.04, 380, 160, 6, "bandpass", 0.08)
      this.noiseBand(t + 0.42, 0.06, 0.07, 3000, 1500, 1, "highpass", 0.002)
    } catch {
      /* sound must never break the game */
    }
  }

  // A blizzard gust coming: a rising whistle of wind.
  gustWhistle() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 1.6, 0.09, 500, 1600, 8, "bandpass", 0.5)
      this.noiseBand(t + 0.2, 1.4, 0.05, 900, 2400, 12, "bandpass", 0.5)
    } catch {
      /* sound must never break the game */
    }
  }

  // Ice cracking overhead before it falls: a sharp splitting crack.
  iceSplit() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.05, 0.08, 4000, 2000, 1, "highpass", 0.001)
      this.noiseBand(t + 0.09, 0.04, 0.05, 3500, 1800, 1, "highpass", 0.001)
      this.voice("square", 1800, 600, t, 0.06, 0.012, 0.001)
    } catch {
      /* sound must never break the game */
    }
  }

  // Falling ice shattering: a crash and a scatter of tinkling bits.
  icefallCrash() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.22, 0.12, 5000, 1500, 0.8, "highpass", 0.002)
      for (let i = 0; i < 5; i++) {
        const f = 2400 + Math.random() * 2600
        this.voice("triangle", f, f * 0.9, t + 0.04 + i * 0.05 + Math.random() * 0.03, 0.08, 0.018, 0.002)
      }
    } catch {
      /* sound must never break the game */
    }
  }

  // Something huge under the frozen sea: a long, deep groan.
  leviGroan() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sawtooth", 62, 38, t, 2.2, 0.05, 0.6)
      this.voice("sine", 46, 30, t + 0.3, 2.0, 0.07, 0.5)
      this.noiseBand(t, 2.0, 0.03, 220, 90, 3, "lowpass", 0.6)
    } catch {
      /* sound must never break the game */
    }
  }

  // The hive's heartbeat: a low, wet double thump. `level` 0 to 1.
  hiveBeat(level = 1) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sine", 90, 52, t, 0.18, 0.09 * level, 0.01)
      this.noiseBand(t, 0.12, 0.05 * level, 260, 140, 1, "lowpass", 0.01)
      this.voice("sine", 80, 46, t + 0.22, 0.16, 0.07 * level, 0.01)
    } catch {
      /* sound must never break the game */
    }
  }

  // A dart trap arming: a dry tick-tick.
  dartArm() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      for (let i = 0; i < 3; i++) this.noiseBand(t + i * 0.18, 0.02, 0.07, 3000, 2600, 2, "bandpass", 0.002)
    } catch {
      /* sound must never break the game */
    }
  }

  // A dart shooting out: a sharp whoosh.
  dartFire() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.18, 0.12, 1800, 4200, 1.4, "bandpass", 0.005)
      this.voice("square", 420, 180, t, 0.06, 0.02, 0.002)
    } catch {
      /* sound must never break the game */
    }
  }

  // Rock cracking loose overhead (a falling rock's warning).
  rockCrack() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.25, 0.1, 900, 400, 1.2, "bandpass", 0.005)
      this.noiseBand(t + 0.3, 0.2, 0.06, 1200, 500, 1.2, "bandpass", 0.005)
    } catch {
      /* sound must never break the game */
    }
  }

  // The rock crashing down.
  rockCrash() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.5, 0.3, 500, 90, 1, "lowpass", 0.005)
      this.voice("sine", 120, 50, t, 0.3, 0.1, 0.005)
    } catch {
      /* sound must never break the game */
    }
  }

  // Thunder after a lightning flash in the storm (world 3): a sharp crack,
  // then a long rumble rolling away. `far` (0 to 1) makes it softer and
  // later, as from further off.
  thunder(far = 0) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime + 0.25 + far * 0.5
    const v = 1 - far * 0.5
    try {
      this.noiseBand(t, 0.18, 0.22 * v, 2400, 900, 0.8, "bandpass", 0.005)
      this.noiseBand(t + 0.05, 2.8, 0.36 * v, 300, 80, 1, "lowpass", 0.15)
      this.noiseBand(t + 0.5, 2, 0.16 * v, 520, 220, 1.2, "bandpass", 0.6)
      this.voice("sine", 64, 44, t, 2, 0.07 * v, 0.2)
    } catch {
      /* sound must never break the game */
    }
  }

  // A solar storm rolling across the sky: a deep, rolling boom like distant
  // thunder, with a hiss of wind riding over it.
  solarStorm() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 2.6, 0.34, 260, 70, 1, "lowpass", 0.5)
      this.noiseBand(t + 0.2, 2.2, 0.12, 1400, 500, 1.5, "bandpass", 0.9)
      this.voice("sine", 70, 46, t, 2.2, 0.08, 0.4)
    } catch {
      /* sound must never break the game */
    }
  }

  // Diving down to the sun: a long falling roar of wind and fire.
  sunDive() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 2.0, 0.3, 2800, 240, 0.9, "bandpass", 0.05)
      this.noiseBand(t + 0.3, 1.6, 0.18, 220, 90, 1, "lowpass", 0.4)
      this.voice("sawtooth", 620, 110, t, 1.8, 0.05, 0.02)
    } catch {
      /* sound must never break the game */
    }
  }

  // The solar wind's warning: a rising, hollow whistle of wind.
  windWarn() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 1.2, 0.12, 500, 1600, 6, "bandpass", 0.9)
      this.voice("sine", 380, 640, t + 0.2, 0.9, 0.025, 0.6)
    } catch {
      /* sound must never break the game */
    }
  }

  // The gust itself: a deep rush of hot wind.
  windGust() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 1.3, 0.26, 900, 260, 1.2, "bandpass", 0.25)
      this.noiseBand(t, 1.1, 0.14, 2400, 900, 2, "bandpass", 0.3)
    } catch {
      /* sound must never break the game */
    }
  }

  // A solar flare's warning: a rumble welling up from below and a rising whine.
  flareWarn() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 1.4, 0.16, 120, 600, 1.2, "bandpass", 1.1)
      this.voice("sawtooth", 140, 520, t, 1.35, 0.05, 0.9)
      this.voice("square", 280, 1040, t + 0.6, 0.75, 0.035, 0.5)
    } catch {
      /* sound must never break the game */
    }
  }

  // The flare bursting up: a roaring whoosh of fire.
  flareBurst() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.9, 0.36, 2400, 300, 0.8, "bandpass", 0.01)
      this.noiseBand(t, 0.5, 0.25, 160, 80, 1, "lowpass", 0.005)
      this.voice("sawtooth", 220, 60, t, 0.5, 0.08, 0.005)
    } catch {
      /* sound must never break the game */
    }
  }

  // The meteor shower's warning: two falling alarm tones.
  meteorWarn() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      for (const at of [0, 0.4]) {
        this.voice("square", 980, 520, t + at, 0.32, 0.08, 0.005)
        this.voice("sawtooth", 990, 525, t + at, 0.32, 0.04, 0.005)
      }
      this.noiseBand(t + 0.8, 0.6, 0.12, 400, 1800, 1, "bandpass", 0.2)
    } catch {
      /* sound must never break the game */
    }
  }

  // EVIL CLONE: digital glitching for `seconds`, a stutter of random blips.
  ccGlitch(seconds: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const d = Math.max(0.1, Math.min(2, seconds))
    try {
      const steps = Math.floor(d / 0.04)
      for (let i = 0; i < steps; i++) {
        if (Math.random() < 0.25) continue
        const f = 180 * Math.pow(2, Math.floor(Math.random() * 30) / 6)
        this.voice("square", f, f * (0.6 + Math.random() * 0.8), t + i * 0.04, 0.035, 0.09, 0.002)
      }
      this.noiseBand(t, d, 0.09, 3000, 1200, 2, "bandpass", 0.05)
    } catch {
      /* sound must never break the game */
    }
  }

  // EVIL CLONE: its red eye igniting, a distorted zap and a boom.
  ccIgnite() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sawtooth", 1800, 120, t, 0.45, 0.14, 0.004)
      this.voice("square", 1200, 90, t + 0.02, 0.4, 0.06, 0.004)
      this.voice("sine", 90, 34, t + 0.05, 0.7, 0.4, 0.005)
      this.noiseBand(t + 0.05, 0.5, 0.2, 1500, 120, 0.8, "lowpass", 0.005)
    } catch {
      /* sound must never break the game */
    }
  }

  // EVIL CLONE: a copy of your shot, pitched down and detuned.
  ccCopy() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("square", 660, 260, t, 0.09, 0.09, 0.003)
      this.voice("sawtooth", 690, 240, t, 0.09, 0.06, 0.003)
    } catch {
      /* sound must never break the game */
    }
  }

  // EVIL CLONE: splitting into afterimages, three chirps and a whoosh.
  ccSplit() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      ;[0, 0.06, 0.12].forEach((at, i) => this.voice("square", 500 + i * 260, 1400 + i * 300, t + at, 0.12, 0.11, 0.004))
      this.noiseBand(t, 0.45, 0.22, 800, 4000, 1.5, "bandpass", 0.02)
    } catch {
      /* sound must never break the game */
    }
  }

  // EVIL CLONE: its ram locking on, three quick rising beeps.
  ccRamLock() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      ;[0, 0.13, 0.26].forEach((at, i) => this.voice("square", 1100 + i * 220, 1100 + i * 220, t + at, 0.08, 0.12, 0.003))
    } catch {
      /* sound must never break the game */
    }
  }

  // EVIL CLONE: the ram itself, a screaming jet streak.
  ccRam() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.5, 0.3, 6000, 500, 1.2, "bandpass", 0.01)
      this.voice("sawtooth", 1600, 200, t, 0.5, 0.09, 0.01)
      this.voice("sine", 120, 40, t + 0.05, 0.4, 0.25, 0.005)
    } catch {
      /* sound must never break the game */
    }
  }

  // EVIL CLONE: breaking apart, a burst of glitch and a crash.
  ccDeath() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      for (let i = 0; i < 14; i++) {
        const f = 2400 / (1 + i * 0.4)
        this.voice("square", f, f * 0.5, t + i * 0.025, 0.04, 0.05, 0.002)
      }
      this.voice("sine", 110, 28, t + 0.3, 1.0, 0.45, 0.005)
      this.noiseBand(t + 0.3, 0.9, 0.32, 3000, 90, 0.8, "lowpass", 0.005)
      this.voice("sawtooth", 900, 60, t + 0.3, 0.8, 0.06, 0.01)
    } catch {
      /* sound must never break the game */
    }
  }

  // BROOD QUEEN: a shrill insect shriek, rasping and warbling.
  bqScreech() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      // Several detuned voices beating against each other give the rasp.
      this.voice("sawtooth", 880, 1320, t, 0.22, 0.14, 0.01)
      this.voice("sawtooth", 940, 1250, t + 0.02, 0.7, 0.12, 0.02)
      this.voice("square", 1880, 1500, t + 0.05, 0.6, 0.05, 0.02)
      this.voice("sawtooth", 1200, 700, t + 0.22, 0.5, 0.12, 0.02)
      this.noiseBand(t, 0.75, 0.22, 5200, 2600, 4, "bandpass", 0.01)
      for (let i = 0; i < 6; i++) this.noiseBand(t + i * 0.09, 0.05, 0.14, 7000, 4000, 6, "bandpass", 0.002)
    } catch {
      /* sound must never break the game */
    }
  }

  // BROOD QUEEN: the cocoon's heartbeat, a soft wet double thump.
  bqThrob(strength = 1) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const v = Math.max(0.2, Math.min(1.5, strength))
    try {
      this.voice("sine", 70, 38, t, 0.22, 0.32 * v, 0.005)
      this.voice("sine", 64, 34, t + 0.16, 0.2, 0.22 * v, 0.005)
      this.noiseBand(t, 0.18, 0.06 * v, 400, 120, 1, "lowpass", 0.005)
    } catch {
      /* sound must never break the game */
    }
  }

  // BROOD QUEEN: a shell cracking open, with a wet squelch.
  bqHatch(big = false) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const v = big ? 1 : 0.4
    try {
      this.noiseBand(t, 0.08, 0.3 * v, 6000, 2500, 0.7, "highpass", 0.002)
      this.noiseBand(t + 0.04, big ? 0.5 : 0.22, 0.22 * v, 900, 200, 2, "bandpass", 0.01)
      this.voice("sine", big ? 180 : 420, big ? 50 : 160, t + 0.03, big ? 0.4 : 0.15, 0.25 * v, 0.005)
      if (big) this.voice("triangle", 1500, 2400, t + 0.1, 0.18, 0.05, 0.01)
    } catch {
      /* sound must never break the game */
    }
  }

  // BROOD QUEEN: her wings buzzing for `seconds`, a fast, rough drone.
  bqBuzz(seconds: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const d = Math.max(0.3, Math.min(3, seconds))
    try {
      const o = ctx.createOscillator()
      o.type = "sawtooth"
      o.frequency.setValueAtTime(96, t)
      o.frequency.linearRampToValueAtTime(128, t + d * 0.4)
      o.frequency.linearRampToValueAtTime(116, t + d)
      const lp = ctx.createBiquadFilter()
      lp.type = "lowpass"
      lp.frequency.value = 900
      // A fast flutter on the volume: the wingbeats.
      const flap = ctx.createOscillator()
      flap.frequency.value = 26
      const fg = ctx.createGain()
      fg.gain.value = 0.05
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(0.09, t + 0.12)
      g.gain.setValueAtTime(0.09, t + d * 0.75)
      g.gain.linearRampToValueAtTime(0.0001, t + d)
      flap.connect(fg)
      fg.connect(g.gain)
      o.connect(lp)
      lp.connect(g)
      g.connect(this.sfx)
      o.start(t)
      flap.start(t)
      o.stop(t + d + 0.05)
      flap.stop(t + d + 0.05)
      o.onended = () => {
        o.disconnect()
        lp.disconnect()
        flap.disconnect()
        fg.disconnect()
        g.disconnect()
      }
    } catch {
      /* sound must never break the game */
    }
  }

  // BROOD QUEEN: an egg dropping from her, a wet plop.
  bqLay() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.voice("sine", 520, 90, t, 0.16, 0.18, 0.004)
      this.noiseBand(t, 0.12, 0.06, 1200, 300, 2, "bandpass", 0.004)
    } catch {
      /* sound must never break the game */
    }
  }

  // BROOD QUEEN: acid hitting the floor and fizzing.
  bqSizzle() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.06, 0.18, 1500, 600, 1.5, "bandpass", 0.003)
      this.noiseBand(t + 0.02, 0.55, 0.13, 5000, 7000, 0.8, "highpass", 0.02)
    } catch {
      /* sound must never break the game */
    }
  }

  // BROOD QUEEN: her dive, a falling whoosh that ends in a thud.
  bqDive(seconds: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const d = Math.max(0.15, Math.min(1, seconds))
    try {
      this.noiseBand(t, d, 0.2, 2400, 400, 1.2, "bandpass", d * 0.6)
      this.voice("sawtooth", 700, 160, t, d, 0.05, d * 0.5)
      this.voice("sine", 110, 32, t + d, 0.45, 0.4, 0.005)
      this.noiseBand(t + d, 0.35, 0.22, 900, 120, 0.8, "lowpass", 0.005)
    } catch {
      /* sound must never break the game */
    }
  }

  // BROOD QUEEN: her death, a long screech falling away, then a wet crash.
  bqDeath(seconds: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const d = Math.max(0.6, Math.min(3, seconds))
    try {
      this.voice("sawtooth", 1300, 180, t, d, 0.15, 0.02)
      this.voice("sawtooth", 1380, 200, t + 0.03, d, 0.11, 0.02)
      this.voice("square", 2600, 360, t, d * 0.8, 0.04, 0.02)
      this.noiseBand(t, d, 0.18, 5000, 600, 3, "bandpass", 0.02)
      this.voice("sine", 90, 26, t + d, 0.9, 0.42, 0.005)
      this.noiseBand(t + d, 0.6, 0.28, 1400, 100, 0.8, "lowpass", 0.005)
      this.noiseBand(t + d + 0.05, 0.5, 0.1, 3000, 800, 2, "bandpass", 0.01)
    } catch {
      /* sound must never break the game */
    }
  }

  // VOID: a deep, uneasy drone as it wakes.
  vdDrone(seconds: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const d = Math.max(0.5, Math.min(4, seconds))
    try {
      this.voice("sine", 46, 44, t, d, 0.22, 0.4)
      this.voice("sine", 69.5, 67, t, d, 0.1, 0.5)
      this.voice("triangle", 92, 98, t, d, 0.05, 0.6)
      this.noiseBand(t, d, 0.08, 300, 180, 2, "bandpass", 0.5)
    } catch {
      /* sound must never break the game */
    }
  }

  // VOID: its gaze charging, a rising shimmer over `seconds`.
  vdCharge(seconds: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const d = Math.max(0.3, Math.min(2, seconds))
    try {
      this.voice("triangle", 260, 1300, t, d, 0.08, d * 0.8)
      this.voice("sine", 390, 1950, t, d, 0.05, d * 0.8)
      this.noiseBand(t, d, 0.06, 2000, 6000, 3, "bandpass", d * 0.8)
    } catch {
      /* sound must never break the game */
    }
  }

  // VOID: its gaze beam firing, a hollow, ringing roar for `seconds`.
  vdBeam(seconds: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const d = Math.max(0.3, Math.min(2.5, seconds))
    try {
      this.voice("sawtooth", 98, 92, t, d, 0.08, 0.02)
      this.voice("sine", 196, 184, t, d, 0.1, 0.02)
      this.voice("triangle", 588, 552, t, d, 0.04, 0.02)
      this.noiseBand(t, d, 0.14, 900, 700, 1.5, "bandpass", 0.02)
      this.voice("sine", 400, 80, t, 0.3, 0.2, 0.005)
    } catch {
      /* sound must never break the game */
    }
  }

  // VOID: the gravity well, a low hum that swells and wavers for `seconds`.
  vdHum(seconds: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const d = Math.max(0.5, Math.min(4, seconds))
    try {
      const o = ctx.createOscillator()
      o.type = "sawtooth"
      o.frequency.setValueAtTime(55, t)
      o.frequency.linearRampToValueAtTime(41, t + d)
      const lp = ctx.createBiquadFilter()
      lp.type = "lowpass"
      lp.frequency.value = 240
      const wob = ctx.createOscillator()
      wob.frequency.value = 3.5
      const wg = ctx.createGain()
      wg.gain.value = 0.05
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.linearRampToValueAtTime(0.16, t + d * 0.3)
      g.gain.setValueAtTime(0.16, t + d * 0.8)
      g.gain.linearRampToValueAtTime(0.0001, t + d)
      wob.connect(wg)
      wg.connect(g.gain)
      o.connect(lp)
      lp.connect(g)
      g.connect(this.sfx)
      o.start(t)
      wob.start(t)
      o.stop(t + d + 0.05)
      wob.stop(t + d + 0.05)
      o.onended = () => {
        o.disconnect()
        lp.disconnect()
        wob.disconnect()
        wg.disconnect()
        g.disconnect()
      }
      this.noiseBand(t, d, 0.1, 600, 120, 1, "lowpass", d * 0.3)
    } catch {
      /* sound must never break the game */
    }
  }

  // VOID: a tentacle cracking down onto the floor.
  vdLash() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      this.noiseBand(t, 0.12, 0.3, 4000, 900, 0.8, "bandpass", 0.003)
      this.voice("sine", 120, 40, t + 0.02, 0.3, 0.25, 0.005)
    } catch {
      /* sound must never break the game */
    }
  }

  // VOID: its death, sucked down into the black hole, ending in a deep boom.
  vdImplode(seconds: number) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const d = Math.max(0.8, Math.min(3, seconds))
    try {
      this.noiseBand(t, d, 0.3, 3000, 90, 1.2, "bandpass", d * 0.6)
      this.voice("sawtooth", 220, 30, t, d, 0.08, d * 0.6)
      this.voice("sine", 70, 24, t + d - 0.05, 1.4, 0.4, 0.01)
      this.noiseBand(t + d - 0.05, 0.8, 0.3, 1200, 100, 0.7, "lowpass", 0.01)
    } catch {
      /* sound must never break the game */
    }
  }

  // The swoop: a falling screech with a rushing whoosh.
  phoenixDive() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    this.blip(1500, t, 0.45, "sawtooth", 0.09, this.sfx, 420)
    this.blip(1120, t + 0.02, 0.4, "square", 0.03, this.sfx, 300)
    this.hiss(t, 0.5, 0.12, 0.7)
  }

  // A falling burning feather: a soft, quick tick of flame.
  phoenixFeather() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    this.hiss(t, 0.09, 0.09, 1.3 + Math.random() * 0.6)
  }

  // Its death: a boom, a long shriek that fades and falls, and fire crackling out.
  phoenixDeath() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const ctx = this.ctx
    const t = ctx.currentTime
    try {
      const shriek = ctx.createOscillator()
      shriek.type = "sawtooth"
      shriek.frequency.setValueAtTime(1250, t)
      shriek.frequency.exponentialRampToValueAtTime(140, t + 2.2)
      const wob = ctx.createOscillator()
      wob.frequency.value = 9
      const wg = ctx.createGain()
      wg.gain.value = 40
      wob.connect(wg)
      wg.connect(shriek.frequency)
      const sg = ctx.createGain()
      sg.gain.setValueAtTime(0.09, t)
      sg.gain.exponentialRampToValueAtTime(0.0001, t + 2.3)
      shriek.connect(sg)
      sg.connect(this.sfx)
      shriek.start(t)
      wob.start(t)
      shriek.stop(t + 2.35)
      wob.stop(t + 2.35)
      shriek.onended = () => {
        shriek.disconnect()
        wob.disconnect()
        wg.disconnect()
        sg.disconnect()
      }
      const boom = ctx.createOscillator()
      boom.type = "sine"
      boom.frequency.setValueAtTime(90, t)
      boom.frequency.exponentialRampToValueAtTime(30, t + 1)
      const bg = ctx.createGain()
      bg.gain.setValueAtTime(0.4, t)
      bg.gain.exponentialRampToValueAtTime(0.0001, t + 1.1)
      boom.connect(bg)
      bg.connect(this.sfx)
      boom.start(t)
      boom.stop(t + 1.15)
      boom.onended = () => {
        boom.disconnect()
        bg.disconnect()
      }
      for (let i = 0; i < 22; i++) {
        const at = t + 0.2 + Math.pow(Math.random(), 1.5) * 2.4
        this.hiss(at, 0.04 + Math.random() * 0.05, 0.1 * (1 - (at - t) / 2.8), 1.2 + Math.random())
      }
    } catch {
      /* sound must never break the game */
    }
    this.explode(true)
  }

  say(name: string) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    if (!this.voices.has(name)) {
      this.pendingSay = name
      this.loadVoices()
      return
    }
    this.playVoice(name)
  }

  private playVoice(name: string) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const buf = this.voices.get(name)
    if (!buf) return
    try {
      const src = this.ctx.createBufferSource()
      src.buffer = buf
      const g = this.ctx.createGain()
      g.gain.value = 1
      src.connect(g)
      g.connect(this.sfx)
      src.start()
      src.onended = () => {
        src.disconnect()
        g.disconnect()
      }
      this.pulseMusic(0.28, Math.min(1.4, buf.duration + 0.15))
    } catch {
      /* a missing voice must not stop the pickup */
    }
  }

  private loadVoices() {
    if (!this.ctx || this.voicePromise) return
    const ctx = this.ctx
    const names = ["rapid", "spread", "lance", "shield", "bomb", "tractor"]
    this.voicePromise = (async () => {
      for (const name of names) {
        if (this.voices.has(name)) continue
        try {
          const res = await fetch(asset(`voice/${name}.mp3`))
          if (!res.ok) continue
          const raw = await res.arrayBuffer()
          const buf = await ctx.decodeAudioData(raw.slice(0))
          this.voices.set(name, buf)
        } catch {
          /* try the next word */
        }
      }
      const pending = this.pendingSay
      if (pending && this.voices.has(pending)) {
        this.pendingSay = null
        this.playVoice(pending)
      }
      if (this.voices.size === 0) this.voicePromise = null
    })()
  }

  explode(big: boolean) {
    if (!this.ctx || !this.sfx || !this.noiseBuf || !this.sfxOn) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuf
    src.playbackRate.value = (big ? 0.7 : 1) + Math.random() * 0.25
    const g = this.ctx.createGain()
    const t = this.ctx.currentTime
    const dur = big ? 0.28 : 0.14
    g.gain.setValueAtTime(big ? 0.26 : 0.16, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    src.connect(g)
    g.connect(this.sfx)
    src.start(t)
    src.stop(t + dur)
    src.onended = () => {
      src.disconnect()
      g.disconnect()
    }
    this.blip(big ? 90 : 140, t, dur, "triangle", big ? 0.12 : 0.07, this.sfx, 40)
  }

  playerDie() {
    this.explode(true)
    if (!this.sfx) return
    this.blip(420, this.now(), 0.45, "square", 0.14, this.sfx, 55)
  }

  dive() {
    this.syncDives([0.35])
  }

  coreOpen() {
    if (!this.sfx || !this.ctx) return
    const t = this.ctx.currentTime
    if (t < this.coreGate) return
    this.coreGate = t + 0.4
    this.blip(740, t, 0.05, "square", 0.06, this.sfx, 1180)
  }

  syncDives(levels: number[]) {
    try {
      this.mixDives(levels)
    } catch {
      this.jet.length = 0
    }
  }

  private mixDives(levels: number[]) {
    if (!this.ctx || !this.sfx) return
    if (!this.sfxOn || !this.heard || levels.length === 0) {
      this.muteJets()
      return
    }
    const heard = levels.filter((n) => n > 0.02).slice(0, 2)
    if (!heard.length) {
      this.muteJets()
      return
    }
    this.ensureJets(heard.length)
    const now = this.ctx.currentTime
    for (let i = 0; i < this.jet.length; i++) {
      const voice = this.jet[i]
      if (!voice) continue
      const level = heard[i] ?? 0
      if (level <= 0.02) {
        voice.gain.gain.setTargetAtTime(0.0001, now, 0.04)
        voice.depth.gain.setTargetAtTime(0.0001, now, 0.04)
        continue
      }
      const rank = i === 0 ? 1 : 0.55
      // A soft, rounded whistle: lower and narrower in pitch than it was,
      // with a gentle wobble instead of a hard on/off chop.
      const vol = (0.035 + level * 0.05) * rank
      const pitch = 380 + level * 560
      voice.osc.frequency.setTargetAtTime(pitch, now, 0.04)
      voice.flutter.frequency.setTargetAtTime(7 + level * 5, now, 0.08)
      voice.lfo.frequency.setTargetAtTime(6 + level * 6, now, 0.05)
      voice.gain.gain.setTargetAtTime(vol, now, 0.03)
      voice.depth.gain.setTargetAtTime(vol * 0.35, now, 0.03)
    }
  }

  private muteJets() {
    if (!this.ctx) return
    const now = this.ctx.currentTime
    for (const voice of this.jet) {
      voice.gain.gain.setTargetAtTime(0.0001, now, 0.05)
      voice.depth.gain.setTargetAtTime(0.0001, now, 0.05)
    }
  }

  private ensureJets(count: number) {
    if (!this.ctx || !this.sfx) return
    while (this.jet.length < count && this.jet.length < 2) {
      try {
        const osc = this.ctx.createOscillator()
        const flutter = this.ctx.createOscillator()
        const flutterDepth = this.ctx.createGain()
        const lfo = this.ctx.createOscillator()
        const depth = this.ctx.createGain()
        const gain = this.ctx.createGain()
        // The dive whistle: a triangle wave through a low-pass filter (a
        // square wave buzzed), wobbled by a smooth sine rather than chopped.
        osc.type = "triangle"
        osc.frequency.value = 520
        flutter.type = "sine"
        flutter.frequency.value = 8
        flutterDepth.gain.value = 40
        lfo.type = "sine"
        lfo.frequency.value = 7
        const soften = this.ctx.createBiquadFilter()
        soften.type = "lowpass"
        soften.frequency.value = 1600
        soften.Q.value = 0.5
        depth.gain.value = 0.0001
        gain.gain.value = 0.0001
        flutter.connect(flutterDepth)
        flutterDepth.connect(osc.frequency)
        lfo.connect(depth)
        depth.connect(gain.gain)
        osc.connect(soften)
        soften.connect(gain)
        gain.connect(this.sfx)
        const t = this.ctx.currentTime
        osc.start(t)
        flutter.start(t)
        lfo.start(t)
        this.jet.push({ osc, flutter, lfo, gain, depth })
      } catch {
        break
      }
    }
  }

  capture() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(660, t, 0.12, "square", 0.05, this.sfx)
    this.blip(440, t + 0.12, 0.12, "square", 0.05, this.sfx)
    this.blip(660, t + 0.24, 0.16, "square", 0.05, this.sfx, 220)
  }

  powerup() {
    const bus = this.sfx
    if (!bus) return
    const t = this.now()
    ;[660, 880, 1175, 1320].forEach((f, i) => this.blip(f, t + i * 0.055, 0.08, "square", 0.09, bus))
  }

  shield() {
    const bus = this.sfx
    if (!bus) return
    const t = this.now()
    ;[784, 988, 1318].forEach((f, i) => this.blip(f, t + i * 0.05, 0.09, "square", 0.045, bus))
  }

  shieldHit() {
    if (!this.sfx) return
    this.blip(1480, this.now(), 0.05, "square", 0.03, this.sfx, 620)
  }

  tractor() {
    const bus = this.sfx
    if (!bus) return
    const t = this.now()
    this.blip(330, t, 0.12, "square", 0.05, bus, 660)
    this.blip(660, t + 0.1, 0.14, "square", 0.04, bus, 440)
  }

  crackle() {
    if (!this.sfx) return
    const f = 880 + Math.random() * 980
    this.blip(f, this.now(), 0.045, "square", 0.022, this.sfx, f * 0.35)
  }

  bomb() {
    if (!this.ctx || !this.sfx || !this.noiseBuf || !this.sfxOn) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuf
    src.playbackRate.value = 0.42
    const g = this.ctx.createGain()
    const t = this.ctx.currentTime
    g.gain.setValueAtTime(0.2, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.48)
    src.connect(g)
    g.connect(this.sfx)
    src.start(t)
    src.stop(t + 0.48)
    src.onended = () => {
      src.disconnect()
      g.disconnect()
    }
    this.blip(150, t, 0.36, "triangle", 0.08, this.sfx, 36)
    this.blip(520, t + 0.06, 0.14, "square", 0.04, this.sfx, 1040)
  }

  rescue() {
    const bus = this.sfx
    if (!bus) return
    const t = this.now()
    ;[523, 659, 784, 1046].forEach((f, i) => this.blip(f, t + i * 0.07, 0.1, "square", 0.05, bus))
  }

  extra() {
    const bus = this.sfx
    if (!bus) return
    const t = this.now()
    ;[392, 523, 659, 784].forEach((f, i) => this.blip(f, t + i * 0.08, 0.1, "square", 0.05, bus))
  }

  fanfare() {
    const bus = this.sfx
    if (!bus) return
    const t = this.now()
    ;[262, 330, 392, 523].forEach((f, i) => this.blip(f, t + i * 0.11, 0.14, "square", 0.05, bus))
  }

  // A milestone: a bright rising arpeggio with a sparkle on top and a
  // ringing chord to finish.
  milestone() {
    const bus = this.sfx
    if (!bus || !this.sfxOn) return
    const t = this.now()
    ;[523, 659, 784, 1046, 1318].forEach((f, i) => this.blip(f, t + i * 0.075, 0.14, "square", 0.05, bus))
    ;[1568, 2093, 2637].forEach((f, i) => this.blip(f, t + 0.42 + i * 0.05, 0.1, "triangle", 0.035, bus))
    ;[523, 659, 784, 1046].forEach((f) => this.blip(f, t + 0.6, 0.7, "triangle", 0.03, bus))
  }

  mission() {
    const bus = this.sfx
    if (!bus) return
    const t = this.now()
    ;[523, 659, 784, 1046].forEach((f, i) => this.blip(f, t + i * 0.08, 0.12, "square", 0.045, bus))
  }

  charge() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    const o = this.ctx.createOscillator()
    o.type = "sawtooth"
    o.frequency.setValueAtTime(180, t)
    o.frequency.exponentialRampToValueAtTime(980, t + 1.45)
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.012, t)
    g.gain.linearRampToValueAtTime(0.045, t + 1.2)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.55)
    o.connect(g)
    g.connect(this.sfx)
    o.start(t)
    o.stop(t + 1.58)
    o.onended = () => {
      o.disconnect()
      g.disconnect()
    }
  }

  hyperReady() {
    const bus = this.sfx
    if (!bus) return
    const t = this.now()
    this.blip(880, t, 0.08, "square", 0.05, bus)
    this.blip(1320, t + 0.08, 0.12, "square", 0.05, bus)
  }

  warpJump() {
    if (!this.ctx || !this.sfx || !this.noiseBuf || !this.sfxOn) return
    const t = this.ctx.currentTime
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuf
    src.playbackRate.value = 1.4
    const g = this.ctx.createGain()
    g.gain.setValueAtTime(0.12, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55)
    src.connect(g)
    g.connect(this.sfx)
    src.start(t)
    src.stop(t + 0.55)
    src.onended = () => {
      src.disconnect()
      g.disconnect()
    }
    const o = this.ctx.createOscillator()
    o.type = "square"
    o.frequency.setValueAtTime(1400, t)
    o.frequency.exponentialRampToValueAtTime(180, t + 0.42)
    const g2 = this.ctx.createGain()
    g2.gain.setValueAtTime(0.04, t)
    g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.45)
    o.connect(g2)
    g2.connect(this.sfx)
    o.start(t)
    o.stop(t + 0.46)
    o.onended = () => {
      o.disconnect()
      g2.disconnect()
    }
  }

  arrive() {
    const bus = this.sfx
    if (!bus || !this.ctx) return
    const t = this.now()
    this.blip(110, t, 0.22, "triangle", 0.07, bus, 55)
    this.blip(660, t + 0.08, 0.16, "square", 0.03, bus)
  }

  startJingle() {
    const bus = this.sfx
    if (!bus) return
    const t = this.now()
    ;[220, 277, 330, 440].forEach((f, i) => this.blip(f, t + i * 0.09, 0.12, "square", 0.05, bus))
  }

  gameOver() {
    const bus = this.sfx
    if (!bus) return
    const t = this.now()
    ;[392, 330, 262, 196, 130].forEach((f, i) => this.blip(f, t + i * 0.14, 0.16, "square", 0.05, bus))
  }

  combo(step: number) {
    if (!this.sfx) return
    this.blip(480 + step * 55, this.now(), 0.07, "square", 0.04, this.sfx)
  }

  warning() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(523, t, 0.1, "square", 0.05, this.sfx)
    this.blip(392, t + 0.14, 0.14, "square", 0.05, this.sfx)
    this.blip(523, t + 0.32, 0.12, "square", 0.045, this.sfx)
  }

  finalWarn() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(110, t, 0.22, "square", 0.06, this.sfx, 70)
    this.blip(164, t + 0.24, 0.2, "square", 0.05, this.sfx, 110)
    this.blip(220, t + 0.5, 0.28, "sawtooth", 0.04, this.sfx, 90)
  }

  finalArrive() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(90, t, 0.18, "square", 0.07, this.sfx, 55)
    this.blip(440, t + 0.08, 0.1, "square", 0.04, this.sfx, 220)
  }

  novaCharge() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(180, t, 0.4, "sawtooth", 0.1, this.sfx, 80)
    this.hiss(t, 0.55, 0.16, 1.7)
    this.hiss(t + 0.08, 0.3, 0.08, 2.4)
  }

  novaBlast() {
    if (!this.sfx) return
    const t = this.now()
    this.blip(140, t, 0.28, "sawtooth", 0.14, this.sfx, 70)
    this.hiss(t, 0.42, 0.18, 1.2)
    this.hiss(t + 0.03, 0.18, 0.1, 2.2)
  }

  private hiss(when: number, dur: number, vol: number, rate: number) {
    if (!this.ctx || !this.sfx || !this.noiseBuf || !this.sfxOn) return
    if (!Number.isFinite(dur) || dur <= 0) return
    const src = this.ctx.createBufferSource()
    src.buffer = this.noiseBuf
    src.loop = true
    src.playbackRate.value = rate
    const filter = this.ctx.createBiquadFilter()
    filter.type = "highpass"
    filter.frequency.value = 1200
    const g = this.ctx.createGain()
    const t0 = Math.max(when, this.ctx.currentTime)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.05, dur * 0.25))
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    src.connect(filter)
    filter.connect(g)
    g.connect(this.sfx)
    src.start(t0)
    src.stop(t0 + dur)
    src.onended = () => {
      src.disconnect()
      filter.disconnect()
      g.disconnect()
    }
  }

  voidBeam(hot = false) {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const t = this.ctx.currentTime
    try {
      const o = this.ctx.createOscillator()
      const g = this.ctx.createGain()
      o.connect(g)
      g.connect(this.sfx)
      if (!hot) {
        o.type = "sawtooth"
        o.frequency.setValueAtTime(140, t)
        o.frequency.exponentialRampToValueAtTime(640, t + 0.7)
        g.gain.setValueAtTime(0.04, t)
        g.gain.linearRampToValueAtTime(0.16, t + 0.48)
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.74)
        o.start(t)
        o.stop(t + 0.76)
      } else {
        o.type = "sawtooth"
        o.frequency.setValueAtTime(220, t)
        o.frequency.exponentialRampToValueAtTime(90, t + 0.42)
        g.gain.setValueAtTime(0.18, t)
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.46)
        o.start(t)
        o.stop(t + 0.48)
        const high = this.ctx.createOscillator()
        const hg = this.ctx.createGain()
        high.type = "square"
        high.frequency.setValueAtTime(920, t)
        high.frequency.exponentialRampToValueAtTime(220, t + 0.26)
        hg.gain.setValueAtTime(0.1, t)
        hg.gain.exponentialRampToValueAtTime(0.0001, t + 0.28)
        high.connect(hg)
        hg.connect(this.sfx)
        high.start(t)
        high.stop(t + 0.3)
        high.onended = () => {
          high.disconnect()
          hg.disconnect()
        }
      }
      o.onended = () => {
        o.disconnect()
        g.disconnect()
      }
    } catch {
      /* a missing voice must not stop the fight */
    }
  }

  finalHit() {
    if (!this.sfx) return
    this.blip(96, this.now(), 0.07, "square", 0.06, this.sfx, 60)
  }

  critical() {
    if (!this.sfx) return
    const t = this.now()
    ;[0, 0.28, 0.56, 0.84].forEach((at) => this.blip(740, t + at, 0.06, "square", 0.035, this.sfx!, 520))
  }

  /* The sun's roar: a steady deep rumble that slowly breathes, set every
     frame. `level` is its loudness (0 fades it out, and once silent it
     stops); `heat` (0 to 1) opens it up, brighter and more ragged. */
  roar(level: number, heat: number) {
    if (!this.ctx || !this.sfx) return
    const want = this.sfxOn ? level : 0
    if (want <= 0.001 && !this.roarGain) return
    const ctx = this.ctx
    const t = ctx.currentTime
    try {
      if (!this.roarGain) {
        const buf = this.rumbleNoise()
        if (!buf) return
        const src = ctx.createBufferSource()
        src.buffer = buf
        src.loop = true
        const low = ctx.createBiquadFilter()
        low.type = "lowpass"
        low.frequency.value = 220
        low.Q.value = 0.9
        // A slow swell, like breathing fire.
        const lfo = ctx.createOscillator()
        lfo.frequency.value = 0.18
        const depth = ctx.createGain()
        depth.gain.value = 45
        lfo.connect(depth)
        depth.connect(low.frequency)
        const g = ctx.createGain()
        g.gain.value = 0
        src.connect(low)
        low.connect(g)
        g.connect(this.sfx)
        src.start()
        lfo.start()
        this.roarGain = g
        this.roarFilter = low
        this.roarStop = () => {
          src.stop()
          lfo.stop()
          src.disconnect()
          lfo.disconnect()
          depth.disconnect()
          low.disconnect()
          g.disconnect()
        }
        this.roarQuiet = 0
      }
      this.roarGain.gain.setTargetAtTime(want, t, 0.35)
      // (Kept above about 200 Hz so phone speakers can play it.)
      if (this.roarFilter) this.roarFilter.frequency.setTargetAtTime(220 + heat * 300, t, 0.4)
      // Silent for a few seconds: stop it.
      this.roarQuiet = want <= 0.001 ? this.roarQuiet + 1 : 0
      if (this.roarQuiet > 240) {
        this.roarStop?.()
        this.roarGain = null
        this.roarFilter = null
        this.roarStop = null
      }
    } catch {
      /* sound must never break the game */
    }
  }

  private rumbleNoise(): AudioBuffer | null {
    if (!this.ctx) return null
    if (!this.rumbleBuf) {
      const len = this.ctx.sampleRate
      const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate)
      const data = buf.getChannelData(0)
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1
      this.rumbleBuf = buf
    }
    return this.rumbleBuf
  }

  // The molten titan's last roar: a deep, wavering growl that swells and fades.
  titanRoar() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const ctx = this.ctx
    const t = ctx.currentTime
    const dur = 1.05
    try {
      const lp = ctx.createBiquadFilter()
      lp.type = "lowpass"
      lp.frequency.setValueAtTime(380, t)
      lp.frequency.linearRampToValueAtTime(1100, t + 0.45)
      lp.frequency.linearRampToValueAtTime(320, t + dur)
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.0001, t)
      g.gain.exponentialRampToValueAtTime(0.24, t + 0.16)
      g.gain.setValueAtTime(0.24, t + 0.72)
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
      lp.connect(g)
      g.connect(this.sfx)
      // A fast wobble in pitch makes it growl.
      const lfo = ctx.createOscillator()
      lfo.frequency.value = 11
      const depth = ctx.createGain()
      depth.gain.value = 8
      lfo.connect(depth)
      const voices: [number, number, OscillatorType][] = [
        [92, 62, "sawtooth"],
        [97, 66, "sawtooth"],
        [46, 31, "square"],
      ]
      const oscs = voices.map(([from, to, type]) => {
        const o = ctx.createOscillator()
        o.type = type
        o.frequency.setValueAtTime(from, t)
        o.frequency.exponentialRampToValueAtTime(to, t + dur)
        depth.connect(o.frequency)
        o.connect(lp)
        o.start(t)
        o.stop(t + dur + 0.05)
        return o
      })
      lfo.start(t)
      lfo.stop(t + dur + 0.05)
      // Breath: rushing noise behind the growl.
      const rumble = this.rumbleNoise()
      if (rumble) {
        const n = ctx.createBufferSource()
        n.buffer = rumble
        n.loop = true
        n.playbackRate.value = 0.6
        const bp = ctx.createBiquadFilter()
        bp.type = "bandpass"
        bp.frequency.value = 520
        bp.Q.value = 0.7
        const ng = ctx.createGain()
        ng.gain.setValueAtTime(0.0001, t)
        ng.gain.exponentialRampToValueAtTime(0.12, t + 0.2)
        ng.gain.exponentialRampToValueAtTime(0.0001, t + dur)
        n.connect(bp)
        bp.connect(ng)
        ng.connect(this.sfx)
        n.start(t)
        n.stop(t + dur + 0.05)
        n.onended = () => {
          n.disconnect()
          bp.disconnect()
          ng.disconnect()
        }
      }
      oscs[0]!.onended = () => {
        for (const o of oscs) o.disconnect()
        lfo.disconnect()
        depth.disconnect()
        lp.disconnect()
        g.disconnect()
      }
    } catch {
      /* sound must never break the game */
    }
  }

  // The molten titan bursting apart: a long, low explosion with a deep rumble.
  titanCollapse() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const ctx = this.ctx
    const t = ctx.currentTime
    try {
      const rumble = this.rumbleNoise()
      if (rumble) {
        const n = ctx.createBufferSource()
        n.buffer = rumble
        n.loop = true
        n.playbackRate.value = 0.45
        const lp = ctx.createBiquadFilter()
        lp.type = "lowpass"
        lp.frequency.setValueAtTime(1400, t)
        lp.frequency.exponentialRampToValueAtTime(140, t + 1.6)
        const ng = ctx.createGain()
        ng.gain.setValueAtTime(0.34, t)
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 1.8)
        n.connect(lp)
        lp.connect(ng)
        ng.connect(this.sfx)
        n.start(t)
        n.stop(t + 1.85)
        n.onended = () => {
          n.disconnect()
          lp.disconnect()
          ng.disconnect()
        }
      }
      const boom = ctx.createOscillator()
      boom.type = "sine"
      boom.frequency.setValueAtTime(78, t)
      boom.frequency.exponentialRampToValueAtTime(26, t + 1.3)
      const bg = ctx.createGain()
      bg.gain.setValueAtTime(0.38, t)
      bg.gain.exponentialRampToValueAtTime(0.0001, t + 1.4)
      boom.connect(bg)
      bg.connect(this.sfx)
      boom.start(t)
      boom.stop(t + 1.45)
      boom.onended = () => {
        boom.disconnect()
        bg.disconnect()
      }
    } catch {
      /* sound must never break the game */
    }
    this.explode(true)
  }

  // The molten titan's fist slamming into the lava: a short, deep thud that
  // shakes the ground, with a burst of low rumble.
  titanThud() {
    if (!this.ctx || !this.sfx || !this.sfxOn) return
    const ctx = this.ctx
    const t = ctx.currentTime
    try {
      const boom = ctx.createOscillator()
      boom.type = "sine"
      boom.frequency.setValueAtTime(95, t)
      boom.frequency.exponentialRampToValueAtTime(34, t + 0.45)
      const bg = ctx.createGain()
      bg.gain.setValueAtTime(0.42, t)
      bg.gain.exponentialRampToValueAtTime(0.0001, t + 0.5)
      boom.connect(bg)
      bg.connect(this.sfx)
      boom.start(t)
      boom.stop(t + 0.55)
      boom.onended = () => {
        boom.disconnect()
        bg.disconnect()
      }
      const rumble = this.rumbleNoise()
      if (rumble) {
        const n = ctx.createBufferSource()
        n.buffer = rumble
        n.loop = true
        n.playbackRate.value = 0.5
        const lp = ctx.createBiquadFilter()
        lp.type = "lowpass"
        lp.frequency.setValueAtTime(900, t)
        lp.frequency.exponentialRampToValueAtTime(160, t + 0.6)
        const ng = ctx.createGain()
        ng.gain.setValueAtTime(0.3, t)
        ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.65)
        n.connect(lp)
        lp.connect(ng)
        ng.connect(this.sfx)
        n.start(t)
        n.stop(t + 0.7)
        n.onended = () => {
          n.disconnect()
          lp.disconnect()
          ng.disconnect()
        }
      }
    } catch {
      /* sound must never break the game */
    }
  }

  // A rock crumbling off the sinking titan.
  crumble() {
    if (!this.ctx || !this.sfx || !this.noiseBuf || !this.sfxOn) return
    const ctx = this.ctx
    const t = ctx.currentTime
    try {
      const n = ctx.createBufferSource()
      n.buffer = this.noiseBuf
      n.playbackRate.value = 0.5 + Math.random() * 0.4
      const bp = ctx.createBiquadFilter()
      bp.type = "bandpass"
      bp.frequency.value = 300 + Math.random() * 500
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.32, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18)
      n.connect(bp)
      bp.connect(g)
      g.connect(this.sfx)
      n.start(t)
      n.stop(t + 0.18)
      n.onended = () => {
        n.disconnect()
        bp.disconnect()
        g.disconnect()
      }
    } catch {
      /* sound must never break the game */
    }
  }

  finalBreak() {
    if (!this.sfx) return
    const t = this.now()
    ;[220, 164, 110, 82].forEach((f, i) => this.blip(f, t + i * 0.28, 0.16, "square", 0.05, this.sfx!, 60))
    this.explode(true)
  }

  setTheme(theme: Theme) {
    if (theme === this.theme) return
    this.theme = theme
    this.step = 0
    this.nextNote = 0
  }

  updateMusic() {
    const now = this.ctx?.currentTime ?? 0
    if (this.ctx && this.ctx.state === "suspended" && this.heard) void this.ctx.resume()
    if (now >= this.duckUntil) this.musicGoal = 1
    const pulse = now < this.duckUntil ? this.musicGoal : 1
    const target = Math.min(this.duckPin, pulse)
    this.musicLevel += (target - this.musicLevel) * 0.14
    const level = Math.max(0, Math.min(1, this.musicBase * this.musicLevel * this.bedLevel()))
    const clock = performance.now() / 1000
    const dt = this.dipClock ? Math.min(0.05, clock - this.dipClock) : 0.016
    this.dipClock = clock
    if (this.waitingBed) {
      this.dip = Math.max(0, this.dip - dt / 0.72)
      this.setMusicLevel(level * this.dip)
      if (this.dip <= 0) {
        this.setMusicLevel(0)
        this.waitingBed = null
        this.applyBed()
      }
      return
    }
    if (this.dip < 1) this.dip = Math.min(1, this.dip + dt / 0.95)
    this.setMusicLevel(level * this.dip)
    if (this.sfx && this.sfxOn && this.sfx.gain.value < 1.3) this.sfx.gain.value = 1.35
    this.kick()
  }

  private bedLevel() {
    const live = this.liveBed()
    if (live === "off") return 1
    return BEDS[live]?.level ?? 1
  }
}
