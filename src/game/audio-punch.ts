/* The everyday arcade sounds: shots, hits, explosions, pickups, jingles, the
   Nova and the shield. They are built like an old arcade sound chip would
   make them (pulse waves of a few widths, a triangle for weight and two kinds
   of chip noise) but stacked in layers, so each one has a sharp click at the
   front, a body in the middle and a tail.

   The explosions, hits and the player's death play recorded sci-fi sounds
   (public/sfx, made with ElevenLabs) once they have loaded, a little higher
   or lower each time so repeats don't sound the same. Until then, or if a
   file can't load, the built-in versions below play instead.

   Every sound here starts at once and cleans up its own nodes when it ends.
   A cap on how many notes play together keeps a busy screen from piling up. */

export type Gun = "pulse" | "spread" | "lance" | "rapid"
export type Boom = "small" | "mid" | "big"

type Wave = OscillatorType | number

type NoteSpec = {
  f: number
  to?: number
  t: number
  d: number
  v: number
  // An oscillator type, or a pulse width (0.125, 0.25 or 0.5).
  wave?: Wave
  // Attack time; 0 starts at full volume (a hard, clicky start).
  a?: number
  // Vibrato depth in cents.
  vib?: number
}

type NoiseSpec = {
  t: number
  d: number
  v: number
  // Playback speed of the noise (its pitch), and where it slides to.
  rate: number
  rateTo?: number
  // The short-loop "metal" noise instead of the plain hiss.
  metal?: boolean
  // Smooth noise (like air or a rush), for explosions and hits.
  soft?: boolean
  filter?: BiquadFilterType
  freq?: number
  freqTo?: number
  q?: number
}

const MAX_NOTES = 48

// The recorded sounds, how loud each plays, and how many of each may
// overlap at once.
const SAMPLES = {
  "boom-small": { gain: 0.25, max: 4 },
  "boom-mid": { gain: 0.25, max: 3 },
  "boom-big": { gain: 0.42, max: 2 },
  hit: { gain: 0.12, max: 3 },
  "boss-hit": { gain: 0.18, max: 2 },
  "player-die": { gain: 0.75, max: 1 },
} as const
type SampleName = keyof typeof SAMPLES

export class PunchKit {
  private waves = new Map<number, PeriodicWave>()
  private hissBuf: AudioBuffer
  private metalBuf: AudioBuffer
  private softBuf: AudioBuffer
  private live = 0
  private gunEar = 0
  private flip = false
  private samples = new Map<SampleName, AudioBuffer>()
  private playing = new Map<SampleName, number>()
  private lastSample = new Map<SampleName, number>()
  private loading = false

  constructor(
    private ctx: BaseAudioContext,
    private bus: AudioNode,
    private on: () => boolean,
  ) {
    this.hissBuf = this.chipNoise(false)
    this.metalBuf = this.chipNoise(true)
    this.softBuf = this.smoothNoise()
  }

  // Plain random noise with the harshest top end rounded off.
  private smoothNoise(): AudioBuffer {
    const rate = this.ctx.sampleRate
    const len = rate
    const buf = this.ctx.createBuffer(1, len, rate)
    const data = buf.getChannelData(0)
    let last = 0
    for (let i = 0; i < len; i++) {
      last = last * 0.35 + (Math.random() * 2 - 1) * 0.65
      data[i] = last
    }
    return buf
  }

  // Fetches and decodes the recorded sounds; safe to call more than once.
  loadSamples(url: (name: string) => string) {
    if (this.loading) return
    this.loading = true
    void (async () => {
      for (const name of Object.keys(SAMPLES) as SampleName[]) {
        try {
          const res = await fetch(url(`sfx/${name}.mp3`))
          if (!res.ok) continue
          const raw = await res.arrayBuffer()
          this.samples.set(name, await this.ctx.decodeAudioData(raw))
        } catch {
          /* this one keeps its built-in sound */
        }
      }
    })()
  }

  // Plays a recorded sound, slightly re-pitched. False if it isn't loaded,
  // so the caller can play the built-in version instead.
  private sample(name: SampleName, vary = 0.06): boolean {
    const buf = this.samples.get(name)
    if (!buf) return false
    if (!this.on()) return true
    const t = this.now
    const count = this.playing.get(name) ?? 0
    // Too many of the same sound at once, or two in the same instant, just
    // make it louder and muddier; skip the extra one.
    if (count >= SAMPLES[name].max || t - (this.lastSample.get(name) ?? -1) < 0.03) return true
    try {
      const src = this.ctx.createBufferSource()
      src.buffer = buf
      src.playbackRate.value = 1 + (Math.random() * 2 - 1) * vary
      const g = this.ctx.createGain()
      g.gain.value = SAMPLES[name].gain
      src.connect(g)
      g.connect(this.bus)
      src.start(t)
      this.playing.set(name, count + 1)
      this.lastSample.set(name, t)
      src.onended = () => {
        this.playing.set(name, Math.max(0, (this.playing.get(name) ?? 1) - 1))
        src.disconnect()
        g.disconnect()
      }
    } catch {
      /* sound must never break the game */
    }
    return true
  }

  // ---- Building blocks ----

  // Chip noise from a 15-bit shift register, like old sound chips. The
  // short mode repeats every 93 steps, which gives a metallic ring.
  private chipNoise(short: boolean): AudioBuffer {
    const rate = this.ctx.sampleRate
    const len = Math.floor(rate * (short ? 0.5 : 1))
    const buf = this.ctx.createBuffer(1, len, rate)
    const data = buf.getChannelData(0)
    let reg = 1
    const hold = 2
    let out = 1
    for (let i = 0; i < len; i++) {
      if (i % hold === 0) {
        const bit = (reg ^ (reg >> (short ? 6 : 1))) & 1
        reg = (reg >> 1) | (bit << 14)
        out = reg & 1 ? 1 : -1
      }
      data[i] = out * 0.8
    }
    return buf
  }

  // A pulse wave of the given width (0.5 is a square).
  private pulse(duty: number): PeriodicWave {
    let w = this.waves.get(duty)
    if (!w) {
      const n = 40
      const re = new Float32Array(n)
      const im = new Float32Array(n)
      for (let k = 1; k < n; k++) {
        re[k] = Math.sin(2 * Math.PI * k * duty) / (k * Math.PI)
        im[k] = (1 - Math.cos(2 * Math.PI * k * duty)) / (k * Math.PI)
      }
      w = this.ctx.createPeriodicWave(re, im)
      this.waves.set(duty, w)
    }
    return w
  }

  private room(): boolean {
    return this.on() && this.live < MAX_NOTES
  }

  private get now() {
    return this.ctx.currentTime
  }

  private note(s: NoteSpec) {
    if (!this.room()) return
    if (!Number.isFinite(s.f) || s.f <= 0 || !(s.d > 0)) return
    try {
      const ctx = this.ctx
      const t0 = Math.max(s.t, ctx.currentTime)
      const o = ctx.createOscillator()
      const wave = s.wave ?? 0.25
      if (typeof wave === "number") o.setPeriodicWave(this.pulse(wave))
      else o.type = wave
      o.frequency.setValueAtTime(s.f, t0)
      if (s.to && s.to !== s.f) o.frequency.exponentialRampToValueAtTime(Math.max(20, s.to), t0 + s.d)
      const g = ctx.createGain()
      const a = s.a ?? 0.002
      g.gain.setValueAtTime(a > 0 ? 0.0001 : s.v, t0)
      if (a > 0) g.gain.linearRampToValueAtTime(s.v, t0 + a)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + s.d)
      let lfo: OscillatorNode | null = null
      let depth: GainNode | null = null
      if (s.vib) {
        lfo = ctx.createOscillator()
        lfo.frequency.value = 7
        depth = ctx.createGain()
        depth.gain.value = s.vib
        lfo.connect(depth)
        depth.connect(o.detune)
        lfo.start(t0)
        lfo.stop(t0 + s.d + 0.02)
      }
      o.connect(g)
      g.connect(this.bus)
      o.start(t0)
      o.stop(t0 + s.d + 0.02)
      this.live++
      o.onended = () => {
        this.live = Math.max(0, this.live - 1)
        o.disconnect()
        g.disconnect()
        lfo?.disconnect()
        depth?.disconnect()
      }
    } catch {
      /* sound must never break the game */
    }
  }

  private noise(s: NoiseSpec) {
    if (!this.room() || !(s.d > 0)) return
    try {
      const ctx = this.ctx
      const t0 = Math.max(s.t, ctx.currentTime)
      const src = ctx.createBufferSource()
      src.buffer = s.soft ? this.softBuf : s.metal ? this.metalBuf : this.hissBuf
      src.loop = true
      src.playbackRate.setValueAtTime(s.rate, t0)
      if (s.rateTo && s.rateTo !== s.rate) src.playbackRate.exponentialRampToValueAtTime(Math.max(0.02, s.rateTo), t0 + s.d)
      const g = ctx.createGain()
      g.gain.setValueAtTime(s.v, t0)
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + s.d)
      let f: BiquadFilterNode | null = null
      if (s.filter) {
        f = ctx.createBiquadFilter()
        f.type = s.filter
        f.Q.value = s.q ?? 0.8
        f.frequency.setValueAtTime(s.freq ?? 2000, t0)
        if (s.freqTo) f.frequency.exponentialRampToValueAtTime(Math.max(30, s.freqTo), t0 + s.d)
        src.connect(f)
        f.connect(g)
      } else src.connect(g)
      g.connect(this.bus)
      src.start(t0, Math.random() * 0.3)
      src.stop(t0 + s.d + 0.02)
      this.live++
      src.onended = () => {
        this.live = Math.max(0, this.live - 1)
        src.disconnect()
        f?.disconnect()
        g.disconnect()
      }
    } catch {
      /* sound must never break the game */
    }
  }

  // A run of notes with a quieter echo behind it, and an optional bass note
  // under each one.
  private arp(notes: number[], t: number, step: number, d: number, v: number, wave: Wave = 0.25, bass = false) {
    notes.forEach((f, i) => {
      const at = t + i * step
      this.note({ f, t: at, d, v, wave })
      this.note({ f, t: at + 0.09, d, v: v * 0.3, wave: 0.125 })
      if (bass) this.note({ f: f / 4, t: at, d: d * 1.2, v: v * 1.1, wave: "triangle" })
    })
  }

  private wiggle(f: number, amount = 0.04) {
    return f * (1 + (Math.random() * 2 - 1) * amount)
  }

  // ---- Shots ----

  shot(gun: Gun, lv: number) {
    const t = this.now
    if (t < this.gunEar) return
    this.gunEar = t + (gun === "rapid" ? 0.04 : 0.045)
    if (gun === "spread") this.spreadShot(t, lv)
    else if (gun === "lance") this.lanceShot(t, lv)
    else if (gun === "rapid") this.rapidShot(t, lv)
    else this.pulseShot(t)
  }

  // The plain gun: a bright chirp with a little weight under it.
  private pulseShot(t: number) {
    const f = this.wiggle(1500)
    this.note({ f, to: f * 0.34, t, d: 0.055, v: 0.1, wave: 0.25, a: 0 })
    this.note({ f: f / 2, to: f * 0.16, t, d: 0.05, v: 0.08, wave: "triangle", a: 0 })
    this.noise({ t, d: 0.018, v: 0.05, rate: 1.6, filter: "highpass", freq: 3500 })
  }

  // Spread: a wide, chunky "chk" made of detuned pulses.
  private spreadShot(t: number, lv: number) {
    const f = this.wiggle(980, 0.03)
    const d = lv >= 3 ? 0.06 : 0.075
    this.note({ f, to: f * 0.33, t, d, v: 0.08, wave: 0.125, a: 0 })
    this.note({ f: f * 1.008, to: f * 0.34, t, d, v: 0.06, wave: 0.25, a: 0 })
    this.noise({ t, d: 0.06, v: 0.08, rate: 1.2, filter: "bandpass", freq: 2600, freqTo: 900, q: 1.2 })
    if (lv >= 2) this.note({ f: f * 1.26, to: f * 0.42, t, d, v: 0.05, wave: 0.25, a: 0 })
    if (lv >= 3) this.note({ f: 190, to: 70, t, d: 0.07, v: 0.1, wave: "triangle", a: 0 })
  }

  // Lance: a laser zap with a thump, heavier at each level.
  private lanceShot(t: number, lv: number) {
    const d = lv >= 3 ? 0.16 : 0.11
    this.note({ f: 2200, to: 180, t, d, v: 0.055, wave: "sawtooth", a: 0 })
    this.note({ f: 120, to: 50, t, d: 0.12, v: 0.12, wave: "triangle", a: 0 })
    this.note({ f: 1760, to: 3520, t, d: 0.05, v: 0.035, wave: 0.5, a: 0 })
    if (lv >= 2) this.note({ f: 3300, to: 270, t, d, v: 0.035, wave: "sawtooth", a: 0 })
    if (lv >= 3) this.noise({ t, d: 0.15, v: 0.06, rate: 0.8, filter: "bandpass", freq: 1400, freqTo: 500, q: 2 })
  }

  // Rapid fire: short ticks that swap pitch shot to shot, so a stream of
  // them rattles instead of buzzing.
  private rapidShot(t: number, lv: number) {
    this.flip = !this.flip
    const f = this.flip ? 1900 : 1650
    this.note({ f, to: f * 0.5, t, d: 0.032, v: 0.08, wave: 0.125, a: 0 })
    if (lv >= 2) this.note({ f: f / 2, to: f * 0.25, t, d: 0.03, v: 0.04, wave: 0.25, a: 0 })
    if (lv >= 3) this.noise({ t, d: 0.015, v: 0.05, rate: 2, filter: "highpass", freq: 4000 })
  }

  // ---- Hits and explosions ----
  // These use the soft noise and low sine thumps rather than the metallic
  // chip noise, so they boom and thud instead of clanging.

  // A shot hitting an armoured enemy without killing it: a short, dull thud
  // with a little tick on top.
  clank() {
    if (this.sample("hit", 0.08)) return
    const t = this.now
    this.note({ f: 420, to: 160, t, d: 0.06, v: 0.11, wave: "sine", a: 0 })
    this.note({ f: 900, to: 500, t, d: 0.025, v: 0.035, wave: "triangle", a: 0 })
    this.noise({ t, d: 0.05, v: 0.07, rate: 1, soft: true, filter: "lowpass", freq: 2200, freqTo: 600 })
  }

  // A boss shrugging off a hit on its armour: a low knock.
  tap() {
    const t = this.now
    this.note({ f: 230, to: 110, t, d: 0.07, v: 0.12, wave: "sine", a: 0 })
    this.noise({ t, d: 0.05, v: 0.06, rate: 1, soft: true, filter: "lowpass", freq: 1500, freqTo: 400 })
  }

  // A boss taking real damage: a heavy thump.
  bossHit() {
    if (this.sample("boss-hit")) return
    const t = this.now
    this.note({ f: 150, to: 45, t, d: 0.18, v: 0.24, wave: "sine", a: 0.002 })
    this.noise({ t, d: 0.18, v: 0.14, rate: 1, soft: true, filter: "lowpass", freq: 2600, freqTo: 300 })
    this.note({ f: 520, to: 160, t, d: 0.07, v: 0.05, wave: "triangle", a: 0 })
  }

  // An explosion: a soft crack, a rush of noise that darkens as it fades,
  // and a deep thump; big ones add a rumble and a few muffled pops.
  boom(size: Boom) {
    if (this.sample(size === "small" ? "boom-small" : size === "mid" ? "boom-mid" : "boom-big", size === "big" ? 0.04 : 0.07)) return
    const t = this.now
    const k = this.wiggle(1, 0.08)
    if (size === "small") {
      this.noise({ t, d: 0.02, v: 0.035, rate: 1, soft: true, filter: "highpass", freq: 2500 })
      this.noise({ t, d: 0.26, v: 0.2, rate: 1, soft: true, filter: "lowpass", freq: 1700 * k, freqTo: 200, q: 0.6 })
      this.note({ f: 175 * k, to: 42, t, d: 0.2, v: 0.17, wave: "sine", a: 0.003 })
      return
    }
    if (size === "mid") {
      this.noise({ t, d: 0.025, v: 0.04, rate: 1, soft: true, filter: "highpass", freq: 2200 })
      this.noise({ t, d: 0.4, v: 0.22, rate: 1, soft: true, filter: "lowpass", freq: 1400 * k, freqTo: 150, q: 0.6 })
      this.note({ f: 145 * k, to: 34, t, d: 0.3, v: 0.2, wave: "sine", a: 0.003 })
      this.noise({ t: t + 0.06, d: 0.12, v: 0.06, rate: 1, soft: true, filter: "bandpass", freq: 700, q: 0.8 })
      return
    }
    this.noise({ t, d: 0.03, v: 0.045, rate: 1, soft: true, filter: "highpass", freq: 2000 })
    this.noise({ t, d: 0.8, v: 0.25, rate: 1, soft: true, filter: "lowpass", freq: 1200 * k, freqTo: 100, q: 0.6 })
    this.note({ f: 115 * k, to: 26, t, d: 0.65, v: 0.27, wave: "sine", a: 0.004 })
    this.noise({ t: t + 0.05, d: 1.0, v: 0.12, rate: 1, soft: true, filter: "lowpass", freq: 380, freqTo: 90, q: 0.7 })
    this.pops(t + 0.12, 4, 0.5)
  }

  // A few muffled pops scattered after an explosion.
  private pops(t: number, n: number, spread: number) {
    for (let i = 0; i < n; i++) {
      const at = t + Math.random() * spread
      this.noise({ t: at, d: 0.07, v: 0.06, rate: 1, soft: true, filter: "lowpass", freq: 900 + Math.random() * 600, freqTo: 200 })
      this.note({ f: 150 + Math.random() * 60, to: 50, t: at, d: 0.07, v: 0.05, wave: "sine", a: 0.002 })
    }
  }

  // The player's ship blowing up: a big explosion and one long falling
  // tone, like the ship's power draining away (soft waves only, no buzz).
  playerDie() {
    if (this.sample("player-die", 0.02)) return
    const t = this.now
    this.boom("big")
    this.note({ f: 600, to: 60, t: t + 0.04, d: 1.0, v: 0.09, wave: "triangle", vib: 35, a: 0.01 })
    this.note({ f: 300, to: 30, t: t + 0.04, d: 1.0, v: 0.08, wave: "sine", a: 0.01 })
    this.noise({ t: t + 0.1, d: 1.2, v: 0.09, rate: 1, soft: true, filter: "lowpass", freq: 900, freqTo: 80 })
  }

  bomb() {
    const t = this.now
    this.boom("big")
    this.note({ f: 260, to: 1300, t, d: 0.2, v: 0.04, wave: 0.125 })
    this.noise({ t: t + 0.05, d: 0.5, v: 0.08, rate: 2, rateTo: 0.4, filter: "bandpass", freq: 3000, freqTo: 600 })
  }

  // ---- Pickups and jingles ----

  // A weapon pickup. Each level starts higher, and the top level adds a
  // sparkle and a ringing chord.
  powerup(lv = 1) {
    const t = this.now
    const up = 2 ** (((lv - 1) * 3) / 12)
    this.arp([660, 880, 1175, 1320].map((f) => f * up), t, 0.05, 0.08, 0.075)
    this.note({ f: 330 * up, to: 660 * up, t, d: 0.2, v: 0.08, wave: "triangle" })
    if (lv >= 3) {
      ;[2637, 3136, 3951].forEach((f, i) => this.note({ f, t: t + 0.22 + i * 0.045, d: 0.12, v: 0.03, wave: "triangle" }))
      ;[880, 1109, 1320].forEach((f) => this.note({ f: f * up, t: t + 0.24, d: 0.5, v: 0.025, wave: 0.5, vib: 18, a: 0.02 }))
    }
  }

  // A pickup that isn't a weapon (cooling drops and the like).
  pickup() {
    const t = this.now
    this.arp([784, 1046, 1318], t, 0.045, 0.07, 0.06)
  }

  // Level 3 running out: three falling notes.
  powerDown() {
    const t = this.now
    ;[880, 660, 440].forEach((f, i) => this.note({ f, to: f * 0.85, t: t + i * 0.08, d: 0.1, v: 0.06, wave: 0.25 }))
  }

  // A firework bursting: a soft, high shimmer (no buzzy pulse waves).
  sparkle() {
    const t = this.now
    const f = 2200 + Math.random() * 900
    this.note({ f, to: f * 1.1, t, d: 0.09, v: 0.018, wave: "triangle", a: 0.004 })
    this.note({ f: f * 1.5, t: t + 0.03, d: 0.08, v: 0.012, wave: "triangle", a: 0.004 })
    this.noise({ t, d: 0.12, v: 0.015, rate: 1, soft: true, filter: "highpass", freq: 6000 })
  }

  // The chain counter ticking up as kills link together: a soft rising
  // two-note chime.
  combo(step: number) {
    const t = this.now
    const f = 520 * 2 ** (Math.min(step, 18) / 12)
    this.note({ f, t, d: 0.06, v: 0.05, wave: "triangle", a: 0.003 })
    this.note({ f: f * 1.5, t: t + 0.045, d: 0.09, v: 0.045, wave: "triangle", a: 0.003 })
    if (step >= 10) this.note({ f: f * 3, t: t + 0.09, d: 0.08, v: 0.025, wave: "triangle" })
  }

  extra() {
    const t = this.now
    this.arp([523, 659, 784, 1046], t, 0.07, 0.09, 0.06, 0.25, true)
    this.note({ f: 784, t: t + 0.3, d: 0.1, v: 0.06, wave: 0.25 })
    this.note({ f: 1046, t: t + 0.38, d: 0.45, v: 0.06, wave: 0.25, vib: 20 })
    this.note({ f: 262, t: t + 0.38, d: 0.45, v: 0.07, wave: "triangle" })
  }

  rescue() {
    const t = this.now
    this.arp([523, 659, 784, 1046, 1318], t, 0.06, 0.1, 0.055)
  }

  fanfare() {
    const t = this.now
    const lead = [392, 523, 659, 784]
    lead.forEach((f, i) => {
      const at = t + i * 0.12
      const last = i === lead.length - 1
      this.note({ f, t: at, d: last ? 0.7 : 0.13, v: 0.06, wave: 0.25, vib: last ? 20 : 0 })
      this.note({ f: f * 0.8, t: at, d: last ? 0.7 : 0.13, v: 0.035, wave: 0.5, vib: last ? 20 : 0 })
    })
    ;[131, 196, 262].forEach((f, i) => this.note({ f, t: t + i * 0.12, d: i === 2 ? 0.8 : 0.13, v: 0.09, wave: "triangle" }))
  }

  milestone() {
    const t = this.now
    this.arp([523, 659, 784, 1046, 1318], t, 0.075, 0.14, 0.05)
    ;[1568, 2093, 2637].forEach((f, i) => this.note({ f, t: t + 0.42 + i * 0.05, d: 0.1, v: 0.035, wave: "triangle" }))
    ;[523, 659, 784, 1046].forEach((f) => this.note({ f, t: t + 0.6, d: 0.7, v: 0.025, wave: 0.5, vib: 15, a: 0.02 }))
    this.note({ f: 131, t: t + 0.6, d: 0.8, v: 0.08, wave: "triangle" })
  }

  startJingle() {
    const t = this.now
    const lead = [220, 277, 330, 440]
    lead.forEach((f, i) => {
      const last = i === lead.length - 1
      this.note({ f, t: t + i * 0.09, d: last ? 0.4 : 0.1, v: 0.06, wave: 0.25, vib: last ? 18 : 0 })
      this.note({ f: f / 2, t: t + i * 0.09, d: last ? 0.45 : 0.1, v: 0.08, wave: "triangle" })
    })
    this.note({ f: 880, t: t + 0.27, d: 0.35, v: 0.03, wave: 0.125, vib: 18 })
  }

  gameOver() {
    const t = this.now
    ;[392, 311, 262, 196].forEach((f, i) => {
      this.note({ f, t: t + i * 0.16, d: 0.17, v: 0.06, wave: 0.25 })
      this.note({ f: f / 2, t: t + i * 0.16, d: 0.17, v: 0.08, wave: "triangle" })
    })
    this.note({ f: 131, to: 123, t: t + 0.66, d: 0.9, v: 0.06, wave: 0.25, vib: 25 })
    this.note({ f: 65, t: t + 0.66, d: 0.9, v: 0.1, wave: "triangle" })
  }

  // ---- Nova and shield ----

  novaReady() {
    const t = this.now
    this.arp([784, 988, 1175, 1568], t, 0.06, 0.12, 0.045, "triangle")
    this.note({ f: 1568, t: t + 0.18, d: 0.35, v: 0.025, wave: 0.125, vib: 25, a: 0.02 })
    this.noise({ t: t + 0.05, d: 0.3, v: 0.025, rate: 2, filter: "highpass", freq: 6000 })
  }

  // The Nova going off: a crack, a deep boom, a rising sweep and sparkles.
  nova() {
    const t = this.now
    this.note({ f: 2000, to: 60, t, d: 0.05, v: 0.12, wave: 0.5, a: 0 })
    this.note({ f: 140, to: 28, t, d: 1.0, v: 0.3, wave: "sine", a: 0 })
    this.noise({ t, d: 1.1, v: 0.24, rate: 1.2, rateTo: 0.2, filter: "lowpass", freq: 8000, freqTo: 250 })
    this.note({ f: 200, to: 2400, t, d: 0.35, v: 0.04, wave: 0.125 })
    ;[1568, 2093, 2637, 3136].forEach((f, i) => this.note({ f, t: t + 0.15 + i * 0.06, d: 0.2, v: 0.03, wave: "triangle" }))
    this.pops(t + 0.2, 4, 0.6)
  }

  shieldOn() {
    const t = this.now
    this.note({ f: 300, to: 1200, t, d: 0.22, v: 0.08, wave: 0.25, vib: 30 })
    this.arp([784, 988, 1318], t + 0.08, 0.05, 0.1, 0.04, "triangle")
  }

  shieldHit() {
    const t = this.now
    this.noise({ t, d: 0.04, v: 0.06, rate: 1, soft: true, filter: "bandpass", freq: 3500, q: 1 })
    this.note({ f: 1760, to: 880, t, d: 0.09, v: 0.05, wave: "triangle", a: 0 })
    this.note({ f: 120, to: 60, t, d: 0.08, v: 0.1, wave: "sine", a: 0 })
  }

  shieldOff() {
    const t = this.now
    this.note({ f: 1200, to: 300, t, d: 0.28, v: 0.05, wave: 0.25, vib: 30 })
  }
}
