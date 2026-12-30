import { VOID_EDGE, VOID_LIFE } from "./voidboss"
import { BROOD_LIFE } from "./brood"
import { VOIDWING_LIFE, VOIDWING_SWEEP_EDGE } from "./voidwing"
import type { Game } from "@/game/engine"
import { BOSSES, type BossMove, type Enemy, H, type Tint, W, clamp, easeInOut, lerp } from "./shared"
import { TITAN_TOP } from "./titan"
import { PHOENIX_LIFE } from "./phoenix"
import { PLUNGE } from "./phoenix-sun"
import { HOLE_Y } from "@/game/worlds"
import { DRAIN } from "./titanwake"

// Boss fights shared by every boss: spawning, movement, choosing and running attacks, and the core/titan attacks.
// These are methods of Game; engine.ts attaches them to Game.prototype.
export const bossAiMethods = {
  bossLife(this: Game): number {
    if (this.isFinalStage()) return 40
    if (this.stage >= 30) return 32
    if (this.stage >= 25) return 30
    if (this.stage >= 20) return 28
    if (this.stage >= 15) return 26
    if (this.stage >= 10) return 24
    return 22
  },

  spawnBoss(this: Game): boolean {
    if (!this.isBossStage()) {
      this.say(`[BOSS CREATE FAILED] stage = ${this.stage} reason = not a boss stage`)
      return false
    }
    this.say(`[BOSS CREATE START] stage = ${this.stage}`)
    const roster = this.bossFor(this.stage)
    const pattern = roster.pattern
    this.bossPattern = pattern
    this.bossName = roster.name
    if (this.stage === 30) this.bossName = "MOLTEN TITAN"
    if (this.stage === 10) this.bossName = "VOID DEVOURER"
    if (this.stage === 5) this.bossName = "VOIDWING"
    if (this.stage === 35) this.bossName = "PHOENIX"
    this.bossAdds = false
    // The leviathan has armor on its coils and a rage phase, and twice the health.
    // (Endless laps past the first make every boss tougher: modes.ts.)
    const hp = Math.round((1 + 0.25 * this.lapHeat()) * (pattern === 4 ? 56 : pattern === 7 && this.stage === 30 ? 72 : pattern === 7 && this.stage === 5 ? VOIDWING_LIFE : pattern === 1 && this.stage === 10 ? VOID_LIFE : pattern === 3 ? Math.max(BROOD_LIFE, this.bossLife()) : pattern === 5 && this.isFinalStage() ? PHOENIX_LIFE : this.bossLife()))
    const tint = roster.tint
    this.enemies = [
      this.makeEnemy({
        id: 1,
        kind: "mega",
        tint,
        col: 2,
        row: 0,
        state: "mega",
        x: W / 2,
        y: this.stage === 30 ? -80 : this.stage === 10 ? HOLE_Y - 6 : this.stage === 20 ? -36 : -24,
        hp,
        hpMax: hp,
        pattern,
        originX: -1,
      }),
    ]
    this.bossEntered = false
    this.bossMercy = 0
    this.phoenixArrive = pattern === 5 && this.isFinalStage() ? 0 : -1
    this.vwArrive = pattern === 7 && this.stage === 5 ? 0 : -1
    this.vwArriveDir = this.player.x < W / 2 ? 1 : -1
    this.voidBirth = this.stage === 10
    // The leviathan swims in through creeping frost (see tickLeviArrive).
    this.leviArrive = pattern === 4 ? 0 : -1
    // It rises with its eye shut, and wakes once it is up.
    this.vdWake = -1
    this.vdStare = 0
    this.vdRage = -1
    this.vdConsume = -1
    this.vdConsumed = false
    this.foeCap = 8
    this.bqPools = []
    this.vdLid = this.stage === 10 ? 1 : -1
    this.vdLook = null
    this.broodBirth = this.stage === 20
    this.bqUnfold = this.stage === 20 ? 0 : 1
    this.voidScale = this.stage === 10 ? 0.22 : 1
    this.voidClock = 0
    this.bossFall = 0
    this.titanRocks = []
    this.bossActT = 0
    this.bossLast = "center"
    this.bossAct = "sweep"
    this.bossWind = 0
    this.bossFlash = 0
    this.bossPose = "idle"
    this.bossTick = 0
    this.coreGap = 0
    this.vwTier = 0
    this.vwStep = 0
    this.vdTier = 0
    this.vdStep = 0
    this.vdThrown = []
    this.eruptT = 0
    this.eruptPlayed = false
    this.eruptHit = false
    this.eruptFace = false
    this.eruptCrown = false
    this.titanDrainT = 0
    this.titanMeltBack = 0
    this.clearPlayerShots()
    const boss = this.enemies.find((e) => e.alive && e.kind === "mega")
    if (!boss) {
      this.say(`[BOSS CREATE FAILED] stage = ${this.stage} reason = mega was not added`)
      this.say(`[BOSS SPAWN FAILURE] Stage progression blocked.`)
      return false
    }
    this.say(`[BOSS SPAWN] stage=${this.stage} boss=${roster.name} pattern=${pattern} created=true`)
    this.say(`[BOSS CREATE RESULT] stage = ${this.stage} success = true bossId = ${boss.id}`)
    this.sfx.warning()
    return true
  },

  bossFor(this: Game, stage: number): { pattern: number; name: string; tint: Tint } {
    const n = Math.max(0, Math.floor(stage / 5) - 1)
    return BOSSES[n] ?? BOSSES[0]!
  },

  updateMega(this: Game, e: Enemy, dt: number): void {
    e.t += dt
    this.bossWind = Math.max(0, this.bossWind - dt)
    this.bossFlash = Math.max(0, this.bossFlash - dt)
    if (e.pattern === 5 && this.phoenixRebirth >= 0) {
      this.tickPhoenixRebirth(e, dt)
      return
    }
    this.notePhase(e)
    if (e.pattern === 7) {
      if (e.open) this.coreGap = Math.min(1, this.coreGap + dt * 16)
      else this.coreGap = 0
    }
    if (this.isClone(e) && this.ccArrive >= 0) {
      this.tickCloneArrive(e, dt)
      return
    }
    if (e.pattern === 6 && e.t < 0.45) {
      e.x = this.twinX
      e.y = this.twinY
      this.bossPose = "idle"
      e.open = false
      return
    }
    if (this.isFinalStage() && this.mode !== "playing" && this.bossFall <= 0) {
      if (!this.bossEntered && e.y < 0) {
        e.t = 0
        e.x = W / 2
        e.y = -80
        e.open = false
        this.bossPose = "idle"
        this.bossX = e.x
        this.bossY = e.y
      }
      return
    }
    if (this.voidBirth && e.pattern === 1 && this.stage === 10) {
      this.flyVoidBirth(e, dt)
      this.bossX = e.x
      this.bossY = e.y
      return
    }
    if (this.broodBirth && e.pattern === 3 && this.stage === 20) {
      this.tickBroodArrive(e, dt)
      this.bossX = e.x
      this.bossY = e.y
      return
    }
    // First (on the magma world), the ship drains the forge's heat, and the
    // cooling wakes it (titanwake.ts).
    if (e.pattern === 7 && this.stage === 30 && !this.eruptPlayed && this.titanDrains() && this.titanDrainT < DRAIN) {
      e.x = W / 2
      e.y = -48
      e.open = false
      this.bossPose = "idle"
      this.tickTitanDrain(dt)
      this.bossX = e.x
      this.bossY = e.y
      return
    }
    if (e.pattern === 7 && this.stage === 30 && this.eruptPlayed) this.titanMeltBack += dt
    if (e.pattern === 7 && this.stage === 30 && !this.eruptPlayed) {
      e.x = W / 2
      e.open = false
      this.bossPose = "idle"
      if (this.mode === "ready" || this.mode === "playing") this.eruptT += dt
      const t = this.eruptT
      const pose = this.titanRisePose(t)
      if (t < 1.15) this.trauma = Math.max(this.trauma, (t / 1.15) * (this.reduced ? 0 : 0.22))
      if (!this.eruptHit && t >= 1.15) {
        this.eruptHit = true
        this.trauma = Math.min(1, this.trauma + (this.reduced ? 0.16 : 0.85))
        this.sfx.explode(true)
      }
      if (!this.eruptCrown && pose.head < 140 && pose.u > 0.04) {
        this.eruptCrown = true
        this.trauma = Math.min(1, this.trauma + (this.reduced ? 0.12 : 0.55))
        this.sfx.screech()
      }
      if (!this.reduced && pose.u > 0.15 && pose.u < 0.7) this.trauma = Math.max(this.trauma, 0.28)
      if (pose.clear) {
        if (!this.eruptFace) {
          this.eruptFace = true
          this.trauma = Math.min(1, this.trauma + (this.reduced ? 0.1 : 0.4))
          this.sfx.coreOpen()
          // Risen from the lava, it roars (the music dips so it is heard).
          this.sfx.titanRoar()
          this.sfx.pulseMusic(0.35, 1.2)
        }
        this.bossEntered = true
        e.y = pose.head
      } else e.y = -48
      this.bossX = e.x
      this.bossY = e.y
      if (t < 3.7) return
      this.eruptPlayed = true
      this.bossMercy = 1.7
      e.t = 1
      e.x = W / 2
      e.y = 34
      this.bossEntered = true
    }
    if (e.pattern === 5 && this.phoenixArrive >= 0) {
      this.tickPhoenixArrive(e, dt)
      return
    }
    if (e.pattern === 4 && this.leviArrive >= 0) {
      this.tickLeviArrive(e, dt)
      return
    }
    if (this.isVoid(e) && this.vdWake >= 0) {
      this.tickVoidWake(e, dt)
      return
    }
    if (this.isVoidwing(e) && this.vwArrive >= 0) {
      this.tickVoidwingArrive(e, dt)
      return
    }
    if (e.pattern !== 6 && e.t < 1) {
      const k = easeInOut(e.t)
      const deck = e.pattern === 5 ? 86 : e.pattern === 4 ? 48 : this.stage === 5 && e.pattern === 7 ? 66 : 34
      e.x = W / 2
      e.y = lerp(-28, deck, k)
      this.bossPose = "idle"
      e.open = false
      if (e.pattern === 5 && !e.shotB && e.t > 0.42) {
        e.shotB = true
        this.sfx.phoenixCry()
        this.trauma = Math.min(1, this.trauma + (this.reduced ? 0.06 : 0.42))
        this.say(`[PHOENIX] cry`)
      }
      return
    }
    if (!this.bossEntered) {
      this.bossEntered = true
      e.shotA = false
      e.shotB = false
      this.bossActT = 0
      this.bump(0.55)
      this.bossState = "BOSS_ACTIVE"
      this.say(`[BOSS ACTIVE] stage=${this.stage}`)
      if (this.flow === "BOSS_WARNING") this.go("BOSS_ACTIVE")
      this.say(`[BOSS RENDER] x=${Math.round(e.x)} y=${Math.round(e.y)} visible=${e.y > -8 && e.y < 192} health=${e.hp} active=true`)
      this.say(`[BOSS] Boss active`)
      if (this.isFinalStage()) this.sfx.finalArrive()
    }
    if (e.pattern === 5 && this.isFinalStage()) this.tickPhoenixLife(e, dt)
    if (this.isVoidwing(e)) this.tickVoidwing(e, dt)
    if (this.isVoid(e)) this.tickVoid(e, dt)
    if (this.isBrood(e)) this.tickBrood(e, dt)
    if (this.isClone(e)) this.tickClone(e, dt)
    if (this.isVoid(e) && this.vdRage >= 0) this.tickVoidRage(e, dt)
    else if (this.isVoid(e) && this.vdConsume >= 0) this.tickVoidConsume(e, dt)
    else this.stepBossAct(e, dt)
    // Keep the Void's whole body on screen whatever move it is making.
    if (this.isVoid(e) && !this.voidBirth) e.x = clamp(e.x, VOID_EDGE, W - VOID_EDGE)
    const wing = this.stage === 5 && e.pattern === 7
    if (e.pattern === 1 && this.stage === 10 && this.bossEntered && !this.voidBirth) {
      e.x = clamp(e.x, 36, W - 36)
      e.y = clamp(e.y, 72, 78)
    } else if (!(this.isClone(e) && this.bossAct === "ram") && !(e.pattern === 5 && this.bossAct === "plunge")) {
      // (The clone's ram streaks off the screen and back, and the phoenix
      // plunges into the sun, so they aren't held in.)
      const diving = e.pattern === 5 && this.bossAct === "swoop"
      // The VOIDWING keeps to the middle, except while its lance sweeps: then it
      // follows its beam further out, so the beam never leaves its belly gun.
      const reach = wing && this.bossAct === "beam" && this.wingBeam >= 0 ? VOIDWING_SWEEP_EDGE : 60
      e.x = clamp(e.x, e.pattern === 5 ? (diving ? 48 : 52) : wing ? reach : 18, e.pattern === 5 ? (diving ? W - 48 : W - 52) : wing ? W - reach : W - 18)
      e.y = clamp(e.y, e.pattern === 5 ? (diving ? 76 : 84) : e.pattern === 4 ? 46 : wing ? 56 : 20, e.pattern === 5 ? (diving ? 128 : 88) : 150)
    }
    if (e.pattern === 7 && this.stage === 30 && this.eruptPlayed) {
      // The titan stays planted in its lake and only wades slowly from side to side.
      e.y = TITAN_TOP
      e.x = clamp(e.x, 58, W - 58)
    }
    if (e.pattern === 4) {
      // The head is the leviathan's weak spot: never let it leave the screen.
      e.x = this.leviFlip(e) ? Math.min(e.x, W - 46) : Math.max(e.x, 46)
    }
    this.bossX = e.x
    this.bossY = e.y
  },

  bossPace(this: Game, pattern: number): number {
    if (pattern === 3) return 1.22
    if (pattern === 5) return 0.92
    if (pattern === 7) return 1.06
    if (pattern === 1) return 0.98
    if (pattern === 4) return 1
    if (pattern === 6) return 0.8
    return 1.04
  },

  bossMenu(this: Game, pattern: number, tier: number): BossMove[] {
    if (pattern === 4) {
      const learn: BossMove[] = ["ice", "center", "reposition", "sweep"]
      const mid: BossMove[] = ["ice", "feint", "reposition", "center", "cross", "tailslam"]
      const end: BossMove[] = ["ice", "dive", "feint", "reposition", "center", "submerge", "tailslam"]
      const bag = tier >= 3 ? end : tier === 2 ? mid : learn
      // In its frozen sea it also dives under the floes and bursts up.
      if (this.stage === 25 && tier >= 2) bag.push("submerge")
      return [...bag, "ice", "shard", "glacier", "breath"]
    }
    if (pattern === 6) {
      const learn: BossMove[] = ["center", "sweep", "reposition"]
      const mid: BossMove[] = ["sweep", "feint", "center", "cross"]
      const end: BossMove[] = ["feint", "cross", "sweep", "reposition"]
      return tier >= 3 ? end : tier === 2 ? mid : learn
    }
    if (pattern === 7) {
      const learn: BossMove[] = ["cannons", "barrage", "overload"]
      const mid: BossMove[] = ["cannons", "barrage", "overload", "cannons"]
      const end: BossMove[] = ["overload", "barrage", "cannons", "overload"]
      return tier >= 3 ? end : tier === 2 ? mid : learn
    }
    const learn: BossMove[] = ["center", "reposition", "sweep", "cross"]
    const mid: BossMove[] = ["dive", "cross", "reposition", "feint", "center", "sweep"]
    const end: BossMove[] = ["dive", "cross", "feint", "reposition", "flare", "center"]
    const bag = tier >= 3 ? end : tier === 2 ? mid : learn
    const favor: Record<number, BossMove[]> = {
      2: ["dive", "cross", "feint"],
      1: ["cross", "dive", "reposition"],
      0: ["cross", "sweep", "center"],
      3: ["feint", "reposition", "center"],
      5: ["flare", "cross", "reposition", "dive"],
    }
    const like = favor[pattern] ?? favor[2]!
    const weighted = [...bag]
    for (const move of like) if (bag.includes(move) || move === "flare") weighted.push(move, move)
    if (pattern === 5) weighted.push("flare", "flare")
    if (this.isFinalStage()) weighted.push("nova", "nova")
    return weighted
  },

  bossJitter(this: Game): number {
    const n = this.stage * 17 + this.bossTick * 13 + this.bossPattern * 7
    const x = Math.sin(n * 12.9898) * 43758.5453
    return x - Math.floor(x)
  },

  pickBossAct(this: Game, e: Enemy): void {
    this.bossTick += 1
    let pick: BossMove
    if (e.pattern === 7 && this.stage === 5) {
      const tier = this.bossPhase(e)
      // Each phase brings more weapons, and opens with its new one so the
      // player sees it: the fighter bay (then missiles) from 60% health, the
      // sweeping lance and less rest from 30%.
      const script: BossMove[] =
        tier >= 3
          ? ["beam", "cannons", "meteor", "bay", "cannons", "beam", "meteor"]
          : tier >= 2
            ? ["bay", "cannons", "meteor", "beam", "hover", "cannons"]
            : ["hover", "cannons", "beam", "hover", "cannons"]
      if (tier !== this.vwTier) {
        this.vwTier = tier
        this.vwStep = 0
      }
      pick = script[this.vwStep % script.length] ?? "cannons"
      this.vwStep += 1
    } else if (e.pattern === 7 && this.stage === 30) {
      // The molten titan's own attacks: fist slams, eye beams and core bursts.
      // In its forge it also calls up pillars of fire and drains the ship.
      const forge = this.envId === "magma" && !this.reduced
      const script: BossMove[] = this.titanRage
        ? forge
          ? ["slam", "pillars", "eyes", "burst", "drain", "slam", "hover", "pillars", "eyes", "burst"]
          : ["slam", "eyes", "burst", "slam", "hover", "eyes", "burst"]
        : forge
          ? ["hover", "slam", "eyes", "pillars", "hover", "slam", "burst", "drain"]
          : ["hover", "slam", "eyes", "hover", "slam", "burst"]
      pick = script[this.bossTick % script.length] ?? "hover"
    } else if (e.pattern === 7) {
      const tier = this.bossPhase(e)
      const script: BossMove[] =
        tier >= 2
          ? ["hover", "cannons", "dive", "barrage", "meteor", "overload"]
          : ["hover", "cannons", "dive", "meteor", "overload"]
      pick = script[this.bossTick % script.length] ?? "hover"
    } else if (e.pattern === 5 && this.isFinalStage()) {
      // The phoenix's own attacks: feather storms, fire breath and fire-trail
      // swoops; reborn, it adds the sun rings and rests less.
      const script: BossMove[] = this.phoenixReborn
        ? ["rain", "swoop", "firebreath", "ring", "plunge", "solar", "rain", "swoop", "firebreath", "plunge"]
        : ["hover", "solar", "swoop", "firebreath", "hover", "solar", "swoop", "firebreath"]
      pick = script[this.bossTick % script.length] ?? "hover"
      // In its last stand it plunges into the sun instead of swooping.
      if (this.phoenixLastStand && pick === "swoop") pick = "plunge"
    } else if (e.pattern === 5) {
      const script: BossMove[] = ["hover", "flare", "barrage", "nova", "hover", "solar", "hover", "ring", "hover", "swoop"]
      const ratio = e.hpMax > 0 ? e.hp / e.hpMax : 1
      const hurt = ratio <= 0.3
      pick = script[this.bossTick % script.length] ?? "hover"
      if (hurt && pick === "hover") {
        this.bossTick += 1
        pick = script[this.bossTick % script.length] ?? "flare"
        if (pick === "hover") {
          this.bossTick += 1
          pick = script[this.bossTick % script.length] ?? "flare"
        }
      }
      if (pick === "ring" && ratio > 0.75) pick = hurt ? "flare" : "hover"
      if (pick === "swoop" && ratio > 0.5) pick = hurt ? "nova" : "hover"
    } else if (e.pattern === 6) {
      // Phase 1 has rests between its old moves; phase 2 brings the copycat,
      // phase 3 its afterimages and ram.
      const tier = this.bossPhase(e)
      const script: BossMove[] =
        tier >= 3
          ? ["ghosts", "ram", "copy", "hover", "ram", "beam"]
          : tier >= 2
            ? ["copy", "beam", "hover", "feint", "copy", "cross"]
            : ["beam", "hover", "cross", "sweep", "hover"]
      if (tier !== this.vdTier) {
        this.vdTier = tier
        this.vdStep = 0
      }
      pick = script[this.vdStep % script.length] ?? "sweep"
      this.vdStep += 1
    } else if (e.pattern === 1 && this.stage === 10) {
      // Each phase opens with its new weapon: the gravity well (then rock
      // throws) from 60% health, tentacle slams (and a following gaze) from 30%.
      const tier = this.bossPhase(e)
      const script: BossMove[] =
        tier >= 3
          ? ["lash", "beam", "meteor", "well", "lash", "feint", "beam"]
          : tier >= 2
            ? ["well", "meteor", "sweep", "beam", "meteor", "cross"]
            : ["sweep", "beam", "cross", "feint"]
      if (tier !== this.vdTier) {
        this.vdTier = tier
        this.vdStep = 0
      }
      pick = script[this.vdStep % script.length] ?? "sweep"
      this.vdStep += 1
    } else if (e.pattern === 3) {
      const tier = this.bossPhase(e)
      // Phase 2 brings her eggs and acid pools, phase 3 her dive.
      const script: BossMove[] =
        tier >= 3
          ? ["dive", "acid", "siphon", "lay", "sting", "dive", "swarm"]
          : tier >= 2
            ? ["lay", "acid", "siphon", "sting", "sweep"]
            : ["acid", "sting", "sweep"]
      // Each phase starts its script from the top (the step counters are shared with the Void).
      if (tier !== this.vdTier) {
        this.vdTier = tier
        this.vdStep = 0
      }
      pick = script[this.vdStep % script.length] ?? "acid"
      this.vdStep += 1
    } else {
      const menu = this.bossMenu(e.pattern, this.bossPhase(e))
      let index = Math.floor(this.bossJitter() * menu.length) % menu.length
      pick = menu[index] ?? "sweep"
      if (pick === this.bossLast) {
        index = (index + 1 + Math.floor(this.bossJitter() * 3)) % menu.length
        pick = menu[index] ?? "center"
        if (pick === this.bossLast) pick = menu[(index + 1) % menu.length] ?? "sweep"
      }
    }
    this.bossLast = pick
    this.resetPlunge()
    this.bossAct = pick
    this.bossFromX = e.x
    this.bossFromY = e.y
    this.bossAimX = clamp(this.player.x, 24, W - 24)
    const lanes = [36, 80, 124, 52, 108]
    let lane = lanes[this.bossTick % lanes.length] ?? 80
    if (Math.abs(lane - e.x) < 26) lane = e.x < W / 2 ? 124 : 36
    if (e.pattern === 5) {
      const roomRight = W - 52 - e.x
      const roomLeft = e.x - 52
      const dir = roomRight >= roomLeft ? 1 : -1
      const hop = this.bossPhase(e) >= 3 ? 52 : 36
      if (pick === "hover") lane = clamp(Math.round(e.x + dir * hop), 52, W - 52)
      else if (pick === "cross") lane = e.x < W / 2 ? W - 56 : 56
      else lane = clamp(Math.round(e.x), 52, W - 52)
    }
    if (e.pattern === 7) {
      const roomRight = W - 46 - e.x
      const roomLeft = e.x - 46
      const dir = roomRight >= roomLeft ? 1 : -1
      if (pick === "hover") lane = clamp(Math.round(e.x + dir * (this.bossPhase(e) >= 3 ? 70 : 48)), 42, W - 42)
      else lane = clamp(Math.round(e.x), 42, W - 42)
    }
    this.bossLane = lane
    if (e.pattern === 3) {
      const spots: [number, number][] = [
        [48, 40],
        [96, 48],
        [120, 70],
        [88, 92],
        [48, 78],
        [36, 52],
      ]
      let spot = spots[this.bossTick % spots.length] ?? spots[0]!
      if (Math.hypot(spot[0] - e.x, spot[1] - e.y) < 30) spot = spots[(this.bossTick + 3) % spots.length] ?? spot
      this.bossLane = spot[0]
      this.broodPerch = spot[1]
    }
    if (e.pattern === 6 && pick === "feint") this.bossLane = this.player.x < W / 2 ? W - 36 : 36
    this.glazeX = -1
    this.cloneBeam = -1
    this.cloneBeamHot = false
    this.ccGhosts = []
    this.voidGaze = -1
    this.voidGazeHot = false
    this.wingBeam = -1
    this.wingBeamHot = false
    this.wingBeamHit = false
    this.glazeHit = false
    this.frostHit = false
    this.swoopHit = false
    this.swoopBurst = false
    this.cannonWave = 0
    this.vwAims = []
    this.vdLashHit = []
    this.vdPicks = []
    const goRight = lane > e.x
    e.diveSide = goRight ? 1 : -1
    if (e.pattern === 7 && Math.abs(lane - e.x) < 2) {
      e.diveSide = e.x > W - 56 ? -1 : e.x < 56 ? 1 : this.bossTick % 2 === 0 ? 1 : -1
    }
    e.shotA = false
    e.shotB = false
    e.open = false
  },

  stepBossAct(this: Game, e: Enemy, dt: number): void {
    if (this.bossMercy > 0 && (this.stage === 10 || this.stage === 30)) {
      this.bossMercy = Math.max(0, this.bossMercy - dt)
      this.bossPose = "idle"
      e.open = false
      e.shotA = false
      e.shotB = false
      return
    }
    const wasOpen = e.open
    if (this.bossActT <= 0) {
      this.pickBossAct(e)
      const tier = this.bossPhase(e)
      let pace = this.bossPace(e.pattern) * (tier === 3 ? 0.78 : tier === 2 ? 0.9 : 1)
      if (e.pattern === 4 && this.leviRage) pace *= 0.88
      if (e.pattern === 7 && this.stage === 30 && this.titanRage) pace *= 0.85
      if (e.pattern === 5 && this.phoenixReborn) pace *= this.phoenixLastStand ? 0.72 : 0.85
      if (e.pattern === 5 && tier >= 2) {
        if (this.bossAct === "hover") pace *= tier >= 3 ? 0.35 : 0.5
        else if (this.bossAct === "flare" || this.bossAct === "barrage" || this.bossAct === "nova") pace *= tier >= 3 ? 0.7 : 0.88
      }
      const table: Record<BossMove, number> = { sweep: 2.48, center: 2.38, dive: 2.5, cross: 2.28, reposition: 1.62, feint: 2.38, flare: 2.68, nova: 2.9, ice: 2.72, glaze: 2.8, rift: 2.84, cannons: 2.8, barrage: 2.7, overload: 3.05, hover: 2.7, drones: 2.55, meteor: 2.7, beam: 2.85, acid: 2.45, sting: 2.65, swarm: 2.75, solar: 4.6, ring: 6.4, swoop: 5.2, shard: 3.05, glacier: 4.8, breath: 4.6, surge: 5.4, slam: 3.1, eyes: 3.6, burst: 2.9, firebreath: 4.2, rain: 5.2, bay: 3.0, well: 4.4, lash: 3.4, lay: 3.0, siphon: 3.4, submerge: 4.2, tailslam: 3.4, pillars: 3.8, drain: 3.6, copy: 4.2, ghosts: 4.8, ram: 3.6, plunge: PLUNGE }
      this.bossActDur = table[this.bossAct] * pace
      // The plunge keeps its full length, so each flare keeps its full warning.
      if (this.bossAct === "plunge") this.bossActDur = PLUNGE
      this.bossActT = this.bossActDur
    }
    this.bossActT = Math.max(0, this.bossActT - dt)
    const k = clamp(1 - this.bossActT / this.bossActDur, 0, 1)
    const tier = this.bossPhase(e)
    e.open = false
    if (e.pattern === 6 && this.bossAct === "hover") this.runCloneHover(e, k, dt)
    else if (e.pattern === 6 && this.bossAct === "copy") this.runCloneCopy(e, k, dt)
    else if (e.pattern === 6 && this.bossAct === "ghosts") this.runCloneGhosts(e, k)
    else if (e.pattern === 6 && this.bossAct === "ram") this.runCloneRam(e, k)
    else if (e.pattern === 6 && this.bossAct === "beam") this.runCloneBeam(e, k)
    else if (e.pattern === 6 && this.bossAct === "cross") this.runCloneSlash(e, k)
    else if (e.pattern === 6 && this.bossAct === "feint") this.runCloneMirror(e, k)
    else if (e.pattern === 6 && this.bossAct === "sweep") this.runCloneSweep(e, k)
    else if (e.pattern === 1 && this.stage === 10 && this.bossAct === "beam") this.runVoidGaze2(e, k)
    else if (e.pattern === 1 && this.stage === 10 && this.bossAct === "well") this.runVoidWell(e, k)
    else if (e.pattern === 1 && this.stage === 10 && this.bossAct === "meteor") this.runVoidRocks(e, k)
    else if (e.pattern === 1 && this.stage === 10 && this.bossAct === "lash") this.runVoidLash(e, k)
    else if (e.pattern === 1 && this.stage === 10 && this.bossAct === "cross") this.runVoidFan(e, k)
    else if (e.pattern === 1 && this.stage === 10 && this.bossAct === "feint") this.runVoidBurst(e, k)
    else if (e.pattern === 1 && this.stage === 10 && this.bossAct === "sweep") this.runVoidWalk(e, k)
    else if (e.pattern === 7 && this.stage === 5 && this.bossAct === "cannons") this.runWingCannons(e, k)
    else if (e.pattern === 7 && this.stage === 5 && this.bossAct === "beam") this.runWingLance(e, k)
    else if (e.pattern === 7 && this.stage === 5 && this.bossAct === "meteor") this.runWingMissiles(e, k)
    else if (e.pattern === 7 && this.stage === 5 && this.bossAct === "bay") this.runWingBay(e, k)
    else if (this.bossAct === "slam") this.runTitanSlam(e, k)
    else if (this.bossAct === "eyes") this.runTitanEyes(e, k)
    else if (this.bossAct === "burst") this.runTitanBurst(e, k)
    else if (this.bossAct === "pillars") this.runTitanPillars(e, k)
    else if (this.bossAct === "drain") this.runTitanDrain(e, k)
    else if (e.pattern === 3 && this.bossAct === "acid") this.runBroodAcid(e, k)
    else if (e.pattern === 3 && this.bossAct === "sting") this.runBroodSting(e, k)
    else if (e.pattern === 3 && this.bossAct === "swarm") this.runBroodSwarm(e, k)
    else if (e.pattern === 3 && this.bossAct === "sweep") this.runBroodRest(e, k)
    else if (e.pattern === 3 && this.bossAct === "lay") this.runBroodLay(e, k)
    else if (e.pattern === 3 && this.bossAct === "siphon") this.runBroodSiphon(e, k)
    else if (e.pattern === 3 && this.bossAct === "dive") this.runBroodDive(e, k)
    else if (this.bossAct === "center") this.runCenter(e, k, tier)
    else if (this.bossAct === "dive") {
      if (e.pattern === 7) this.runCoreDive(e, k)
      else if (e.pattern === 5) this.runDragonHover(e, k)
      else this.runDive(e, k, tier)
    } else if (this.bossAct === "drones") this.runDrones(e, k)
    else if (this.bossAct === "cross") {
      if (e.pattern === 5) this.runDragonHover(e, k)
      else this.runCross(e, k, tier)
    } else if (this.bossAct === "reposition") this.runReposition(e, k, tier)
    else if (this.bossAct === "feint") this.runFeint(e, k, tier)
    else if (this.bossAct === "solar" && e.pattern === 5) this.runSolarFeathers(e, k)
    else if (this.bossAct === "ring" && e.pattern === 5) this.runSolarRings(e, k)
    else if (this.bossAct === "swoop" && e.pattern === 5) this.runPhoenixDive(e, k)
    else if (this.bossAct === "firebreath" && e.pattern === 5) this.runPhoenixBreath(e, k)
    else if (this.bossAct === "rain" && e.pattern === 5) this.runPhoenixRain(e, k)
    else if (this.bossAct === "plunge" && e.pattern === 5) this.runPhoenixPlunge(e, k)
    else if (this.bossAct === "flare") this.runFlare(e, k, tier)
    else if (this.bossAct === "nova") this.runNova(e, k, tier)
    else if (this.bossAct === "rift") this.runRift(e, k, tier)
    else if (this.bossAct === "cannons") this.runCannons(e, k)
    else if (this.bossAct === "barrage") this.runBarrage(e, k)
    else if (this.bossAct === "overload") this.runOverload(e, k)
    else if (this.bossAct === "hover") this.runHover(e, k)
    else if (this.bossAct === "meteor") this.runMeteor(e, k)
    else if (this.bossAct === "ice") this.runIce(e, k, tier)
    else if (this.bossAct === "shard" && e.pattern === 4) this.runCrystalVolley(e, k)
    else if (this.bossAct === "glacier" && e.pattern === 4) this.runGlacier(e, k)
    else if (this.bossAct === "breath" && e.pattern === 4) this.runFrostBreath(e, k)
    else if (this.bossAct === "surge" && e.pattern === 4) this.runFrozenSurge(e, k)
    else if (this.bossAct === "submerge" && e.pattern === 4) this.runSubmerge(e, k)
    else if (this.bossAct === "tailslam" && e.pattern === 4) this.runTailSlam(e, k)
    else if (this.bossAct === "glaze") this.runGlaze(e, k)
    else this.runSweep(e, k, tier)
    if (e.pattern === 6 && this.twinWeapon === "lance" && this.bossAct !== "beam" && this.bossAct !== "cross" && this.bossAct !== "feint" && this.bossAct !== "copy" && this.bossAct !== "ghosts" && this.bossAct !== "ram" && this.bossAct !== "hover") {
      if (k > 0.18 && k < 0.66) {
        this.bossWind = Math.max(this.bossWind, 0.2)
        this.bossAimX = e.x
      }
      if (!e.shotB && k > 0.66) {
        e.shotB = true
        this.bossPose = "attack"
        this.armFoe(e.x, e.y + 14, 0, 76, 1, "lance")
        this.sfx.lance()
      }
    }
    const tail = tier === 1 ? 0.78 : tier === 2 ? 0.88 : 0.96
    if (this.bossAct !== "flare" && this.bossAct !== "ice" && this.bossAct !== "glaze" && this.bossAct !== "nova" && this.bossAct !== "rift" && this.bossAct !== "cannons" && this.bossAct !== "barrage" && this.bossAct !== "overload" && this.bossAct !== "hover" && this.bossAct !== "drones" && this.bossAct !== "meteor" && this.bossAct !== "solar" && this.bossAct !== "ring" && this.bossAct !== "swoop" && this.bossAct !== "copy" && this.bossAct !== "ghosts" && this.bossAct !== "ram" && k > tail) e.open = true
    if (e.pattern === 4) e.open = false
    if (e.open && !wasOpen) this.sfx.coreOpen()
  },

  fireBoss(this: Game, e: Enemy, tier: number, heavy: boolean): void {
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.28)
    this.sfx.pulseMusic(0.86, 0.32)
    if (e.pattern === 6) {
      this.twinFire(e)
      return
    }
    if (e.pattern === 4) {
      this.bossIce(e, heavy || tier >= 2)
      return
    }
    if (e.pattern === 7) {
      this.bossShot(e, tier >= 3 && heavy ? "fan" : "single")
      return
    }
    if (e.pattern === 0 && tier >= 2 && heavy) this.bossRing(e, tier)
    else this.bossShot(e, heavy || tier >= 2 ? "fan" : "single")
  },

  runSweep(this: Game, e: Enemy, k: number, tier: number): void {
    this.bossPose = "move"
    const d = easeInOut(k)
    e.x = lerp(this.bossFromX, this.bossLane, d)
    const crest = tier >= 3 ? 82 : tier === 2 ? 64 : 48
    e.y = lerp(Math.min(this.bossFromY, 40), crest, Math.sin(Math.min(1, k) * Math.PI))
    if (k > 0.22 && k < 0.4) this.bossWind = Math.max(this.bossWind, 0.2)
    if (!e.shotA && k > 0.52) {
      e.shotA = true
      this.fireBoss(e, tier, tier >= 3)
    }
  },

  runCenter(this: Game, e: Enemy, k: number, tier: number): void {
    if (k < 0.26) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.26)
      e.x = lerp(this.bossFromX, W / 2, d)
      e.y = lerp(this.bossFromY, 32, d)
      return
    }
    if (k < 0.4) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.18)
      e.x = W / 2
      e.y = 32
      return
    }
    if (k < 0.74) {
      this.bossPose = "idle"
      e.open = true
      e.x = W / 2
      e.y = 32
      if (!e.shotA && k > 0.56) {
        e.shotA = true
        this.fireBoss(e, tier, tier >= 2)
      }
      const open = tier === 1 ? k > 0.42 : tier === 2 ? k > 0.54 && k < 0.74 : k > 0.58 && k < 0.72
      e.open = open
      return
    }
    this.bossPose = "move"
    const d = (k - 0.74) / 0.26
    const away = e.diveSide > 0 ? W - 28 : 28
    e.x = lerp(W / 2, away, d)
    e.y = lerp(32, 46, d)
  },

  runDive(this: Game, e: Enemy, k: number, tier: number): void {
    const side = e.diveSide > 0 ? W - 30 : 30
    if (k < 0.24) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.2)
      this.bossAimX = clamp(this.player.x, 24, W - 24)
      const d = k / 0.24
      e.x = lerp(this.bossFromX, side, d)
      e.y = lerp(this.bossFromY, 28, d)
      return
    }
    if (k < 0.66) {
      this.bossPose = "move"
      const d = easeInOut((k - 0.24) / 0.42)
      e.x = lerp(side, this.bossAimX, d)
      e.y = lerp(28, tier >= 3 ? 132 : 118, d)
      if (!e.shotA && d > 0.46) {
        e.shotA = true
        this.fireBoss(e, tier, false)
      }
      return
    }
    this.bossPose = "move"
    const d = (k - 0.66) / 0.34
    const away = e.diveSide > 0 ? 32 : W - 32
    e.x = lerp(this.bossAimX, away, d)
    e.y = lerp(tier >= 3 ? 132 : 118, 34, easeInOut(d))
    if (tier >= 3 && !e.shotB && d > 0.72) {
      e.shotB = true
      this.bossShot(e, "single")
    }
  },

  runCross(this: Game, e: Enemy, k: number, tier: number): void {
    this.bossPose = "move"
    const x1 = this.bossFromX < W / 2 ? W - 22 : 22
    const y1 = tier >= 3 ? 86 : 68
    if (k < 0.62) {
      const d = easeInOut(k / 0.62)
      e.x = lerp(this.bossFromX, x1, d)
      e.y = lerp(Math.min(this.bossFromY, 40), y1, d)
      if (d > 0.2 && d < 0.36) this.bossWind = Math.max(this.bossWind, 0.16)
      if (!e.shotA && d > 0.58) {
        e.shotA = true
        this.fireBoss(e, tier, tier >= 2)
      }
      return
    }
    const d = (k - 0.62) / 0.38
    const back = x1 < W / 2 ? W - 36 : 36
    e.x = lerp(x1, back, d)
    e.y = lerp(y1, 32, d)
  },

  runReposition(this: Game, e: Enemy, k: number, tier: number): void {
    const spots = [
      { x: 40, y: 28 },
      { x: W - 36, y: 30 },
      { x: W / 2, y: 44 },
      { x: W - 28, y: 58 },
      { x: 34, y: 52 },
      { x: W / 2, y: 28 },
    ]
    const spot = spots[this.bossTick % spots.length] ?? spots[2]!
    if (k < 0.45) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.45)
      e.x = lerp(this.bossFromX, spot.x, d)
      e.y = lerp(this.bossFromY, spot.y, d)
      return
    }
    e.x = spot.x
    e.y = spot.y
    if (k < 0.62) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.16)
      return
    }
    this.bossPose = "idle"
    if (tier === 1 || (tier === 2 && k > 0.76) || (tier === 3 && k > 0.84)) e.open = true
    if (!e.shotA && k > 0.7) {
      e.shotA = true
      this.fireBoss(e, tier, tier >= 3)
    }
  },

  runFeint(this: Game, e: Enemy, k: number, tier: number): void {
    const bait = e.diveSide > 0 ? W - 30 : 30
    const reverse = e.diveSide > 0 ? 32 : W - 32
    if (k < 0.34) {
      this.bossPose = "move"
      const d = k / 0.34
      e.x = lerp(this.bossFromX, bait, d * 0.65)
      e.y = lerp(this.bossFromY, 48, d)
      return
    }
    if (k < 0.5) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.18)
      e.y = 74
      return
    }
    this.bossPose = "move"
    const d = (k - 0.5) / 0.5
    e.x = lerp(bait, reverse, easeInOut(d))
    e.y = d < 0.5 ? lerp(50, tier >= 2 ? 96 : 78, d / 0.5) : lerp(tier >= 2 ? 96 : 78, 32, (d - 0.5) / 0.5)
    if (!e.shotA && d > 0.22) {
      e.shotA = true
      this.fireBoss(e, tier, tier >= 2)
    }
  },

  runFlare(this: Game, e: Enemy, k: number, tier: number): void {
    if (e.pattern === 5) {
      this.runDragonBreath(e, k)
      return
    }
    const lane = clamp(this.bossAimX, 36, W - 36)
    if (k < 0.28) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.28)
      e.x = lerp(this.bossFromX, lane, d)
      e.y = lerp(this.bossFromY, 30, d)
      return
    }
    if (k < 0.56) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      e.x = lane
      e.y = 30
      return
    }
    if (k < 0.7) {
      this.bossPose = "attack"
      e.x = lane
      e.y = 34
      if (!e.shotA) {
        e.shotA = true
        this.sfx.pulseMusic(0.8, 0.4)
        const gap = clamp(this.player.x, 28, W - 28)
        this.armFoe(gap - 16, e.y + 8, -4, 64, 0.9)
        this.armFoe(gap + 16, e.y + 8, 4, 64, 0.9)
        this.sfx.foe("boss")
      }
      return
    }
    if (k < 0.88) {
      this.bossPose = "idle"
      e.open = true
      e.x = lane
      e.y = 32
      return
    }
    this.bossPose = "move"
    const d = (k - 0.88) / 0.12
    const away = lane < W / 2 ? W - 32 : 32
    e.x = lerp(lane, away, d)
    e.y = lerp(32, tier >= 3 ? 48 : 28, d)
    void tier
  },

  runHover(this: Game, e: Enemy, k: number): void {
    if (e.pattern === 5) {
      this.runDragonHover(e, k)
      return
    }
    if (e.pattern === 7 && this.stage === 5) {
      this.flyVoidwing(e, k)
      this.bossPose = "move"
      return
    }
    this.bossPose = "move"
    const burst = Math.min(1, k / 0.46)
    const d = 0.5 - 0.5 * Math.cos(Math.PI * burst)
    const bob = Math.sin(this.time * 1.4) * 1
    const rise = this.bossTick % 2 === 0 ? 28 : 40
    e.x = lerp(this.bossFromX, this.bossLane, d)
    e.y = lerp(this.bossFromY, rise, d) + bob
  },

  runCannons(this: Game, e: Enemy, k: number): void {
    const dir = e.diveSide || 1
    if (k < 0.28) {
      this.bossPose = "move"
      this.glideCore(e, k, 0.28, this.bossLane, 32)
      return
    }
    const slide = k < 0.5 ? 0 : (k - 0.5) * (this.bossPhase(e) >= 3 ? 28 : 16) * dir
    e.x = clamp(this.bossLane + slide, 42, W - 42)
    e.y = 32
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.22)
    if (!e.shotB) {
      e.shotB = true
      this.sfx.magmaCharge()
    }
    if (k >= 0.5 && this.cannonWave < 1) {
      this.cannonWave = 1
      this.armFoe(e.x - 26, e.y + 14, -8, 44, 0.92, "magma")
      this.sfx.magma()
    }
    if (k >= 0.62 && this.cannonWave < 2) {
      this.cannonWave = 2
      this.armFoe(e.x + 26, e.y + 14, 8, 44, 0.92, "magma")
      this.sfx.magma()
    }
    if (this.bossPhase(e) >= 2 && k > 0.9) {
      this.bossPose = "idle"
      e.open = true
    }
  },

  runBarrage(this: Game, e: Enemy, k: number): void {
    if (e.pattern === 5) {
      this.runDragonBarrage(e, k)
      return
    }
    if (k < 0.32) {
      this.bossPose = "move"
      this.glideCore(e, k, 0.32, this.bossLane, 30)
      return
    }
    e.x = this.bossLane
    e.y = 30
    if (k < 0.52) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 24, W - 24)
        this.sfx.magmaCharge()
      }
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.bossPose = "attack"
      const burst = this.bossPhase(e) >= 3
      if (burst) {
        for (const vx of [-22, -8, 8, 22]) {
          if (Math.abs(e.x + vx * 0.4 - this.bossAimX) < 12) continue
          this.armFoe(e.x, e.y + 6, vx, 30, 0.94, "orb")
        }
      } else {
        for (const vx of [-24, -8, 8, 24]) this.armFoe(e.x, e.y + 8, vx, 38, 0.92, "magma")
      }
      this.sfx.magma()
      return
    }
    if (k > 0.82) {
      this.bossPose = "idle"
      e.open = true
    }
  },

  runOverload(this: Game, e: Enemy, k: number): void {
    if (k < 0.34) {
      this.bossPose = "move"
      this.glideCore(e, k, 0.34, this.bossLane, 32)
      return
    }
    e.x = this.bossLane
    e.y = 32
    if (k < 0.58) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.34)
      if (!e.shotB) {
        e.shotB = true
        this.overloadLane = clamp(this.player.x, 28, W - 28)
        this.sfx.magmaCharge()
      }
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.bossPose = "attack"
      this.armFoe(this.overloadLane, e.y + 8, 0, 78, 0.98, "overload")
      this.sfx.magmaBlast()
      return
    }
    this.bossPose = "idle"
    e.open = true
  },

  runMeteor(this: Game, e: Enemy, k: number): void {
    e.x = clamp(this.bossLane, 42, W - 42)
    e.y = 32
    if (k < 0.46) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.3)
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 20, W - 20)
        this.meteorAimY = clamp(this.player.y, 90, H - 28)
        this.sfx.magmaCharge()
      }
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.bossPose = "attack"
      const ox = e.x
      const oy = 80
      const dx = this.bossAimX - ox
      const dy = this.meteorAimY - oy
      const len = Math.hypot(dx, dy) || 1
      const sp = 26
      this.armFoe(ox, oy, (dx / len) * sp, (dy / len) * sp, 1, "meteor")
      this.sfx.magma()
    }
  },

  runCoreDive(this: Game, e: Enemy, k: number): void {
    const floorY = 100
    const homeY = 30
    if (k < 0.18) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.2)
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 36, W - 36)
        this.sfx.magmaCharge()
      }
      return
    }
    if (k < 0.46) {
      this.bossPose = "move"
      this.glideCore(e, (k - 0.18) / 0.28, 1, this.bossAimX, floorY)
      return
    }
    e.x = this.bossAimX
    e.y = floorY
    if (k < 0.64) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.34)
      return
    }
    if (!e.shotA) {
      e.shotA = true
      this.bossPose = "attack"
      this.armFoe(e.x, e.y + 16, 0, 96, 1, "overload")
      this.sfx.magmaBlast()
    }
    if (k < 0.72) return
    this.bossPose = "move"
    const back = clamp((k - 0.72) / 0.28, 0, 1)
    const d = 0.5 - 0.5 * Math.cos(Math.PI * back)
    e.x = lerp(this.bossAimX, this.bossLane, d)
    e.y = lerp(floorY, homeY, d)
  },

  runDrones(this: Game, e: Enemy, k: number): void {
    if (k < 0.28) {
      this.bossPose = "move"
      this.glideCore(e, k, 0.28, this.bossLane, 34)
      return
    }
    e.x = this.bossLane
    e.y = 34
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.18)
    if (!e.shotA && k >= 0.4) {
      e.shotA = true
      this.releaseDrones()
      this.sfx.swarm()
    }
    if (k > 0.82) {
      this.bossPose = "idle"
      e.open = true
    }
  },

  releaseDrones(this: Game): void {
    let alive = 0
    let id = 1
    for (const foe of this.enemies) {
      id = Math.max(id, foe.id + 1)
      if (foe.alive && foe.onePass) alive += 1
    }
    const room = Math.max(0, 2 - alive)
    for (let i = 0; i < room; i++) {
      const fromLeft = i === 0
      const x = clamp(this.bossX + (fromLeft ? -18 : 18), 20, W - 20)
      this.enemies.push(
        this.makeEnemy({
          id: id + i,
          kind: "bee",
          tint: "red",
          col: fromLeft ? 0 : 4,
          row: 4,
          state: "dive",
          x,
          y: this.bossY + 10,
          onePass: true,
          pattern: 1,
          diveSide: fromLeft ? 1 : -1,
          diveDur: 2.6,
          originX: x,
          originY: this.bossY + 10,
          aimX: clamp(this.player.x + (fromLeft ? -18 : 18), 20, W - 20),
        }),
      )
    }
  },

  runRift(this: Game, e: Enemy, k: number, tier: number): void {
    if (k < 0.22) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.22)
      e.x = lerp(this.bossFromX, W / 2, d)
      e.y = lerp(this.bossFromY, 28, d)
      return
    }
    if (k < 0.48) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.28)
      e.x = W / 2
      e.y = 28
      if (!e.shotB) {
        e.shotB = true
        this.riftGap = clamp(this.player.x, 36, W - 36)
      }
      return
    }
    if (k < 0.66) {
      this.bossPose = "attack"
      e.x = W / 2
      e.y = 32
      if (!e.shotA) {
        e.shotA = true
        const cols = [18, 42, 66, 94, 118, 142]
        for (const x of cols) {
          if (Math.abs(x - this.riftGap) < 22) continue
          this.armFoe(x, e.y + 8, 0, tier >= 3 ? 38 : 30, 0.9, "magma")
        }
        this.sfx.magma()
        this.sfx.pulseMusic(0.82, 0.36)
      }
      return
    }
    this.bossPose = "idle"
    e.open = true
    e.x = W / 2
    e.y = 30
  },

  runDragonBeam(this: Game, e: Enemy, k: number): void {
    e.x = this.bossFromX
    e.y = 86
    if (k < 0.28) {
      this.bossPose = "idle"
      if (!e.shotB) {
        e.shotB = true
        this.bossAimX = clamp(this.player.x, 32, W - 32)
        this.armNovaGap()
        this.sfx.novaCharge()
      }
      this.bossWind = Math.max(this.bossWind, 0.25)
      return
    }
    this.bossPose = "attack"
    this.bossWind = Math.max(this.bossWind, 0.4)
    if (!e.shotA) {
      e.shotA = true
      this.sfx.novaBlast()
      const mouth = this.dragonMouth(e)
      const x = this.bossAimX
      this.launchBreath(mouth.x, mouth.y + 4, x)
      this.launchBreath(mouth.x - 4, mouth.y + 8, x - 22)
      this.launchBreath(mouth.x + 4, mouth.y + 8, x + 22)
    }
    if (k > 0.84) {
      this.bossPose = "idle"
      e.open = true
    }
  },

  runNova(this: Game, e: Enemy, k: number, _tier: number): void {
    if (e.pattern === 5) {
      this.runDragonBeam(e, k)
      return
    }
    if (k < 0.22) {
      this.bossPose = "move"
      const d = easeInOut(k / 0.22)
      e.x = lerp(this.bossFromX, W / 2, d)
      e.y = lerp(this.bossFromY, 28, d)
      return
    }
    if (k < 0.4) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.22)
      e.x = W / 2
      e.y = 28
      return
    }
    if (k < 0.58) {
      this.bossPose = "attack"
      this.bossWind = Math.max(this.bossWind, 0.34)
      e.x = W / 2
      e.y = 30
      if (!e.shotB) {
        e.shotB = true
        this.armNovaGap()
        this.sfx.novaCharge()
      }
      return
    }
    if (k < 0.74) {
      this.bossPose = "attack"
      e.x = W / 2
      e.y = 32
      if (!e.shotA) {
        e.shotA = true
        this.fireNova(e)
      }
      return
    }
    this.bossPose = "idle"
    e.open = true
    e.x = W / 2
    e.y = 30
  },

  novaCols(this: Game): number[] {
    return [18, 50, 82, 114, 146]
  },

  armNovaGap(this: Game): void {
    const cols = this.novaCols()
    this.novaSafe = clamp(this.player.x, 24, W - 24)
    let skip = 0
    let best = 999
    cols.forEach((x, i) => {
      const dist = Math.abs(x - this.novaSafe)
      if (dist < best) {
        best = dist
        skip = i
      }
    })
    this.novaSkip = skip
  },

  fireNova(this: Game, e: Enemy): void {
    const cols = this.novaCols()
    cols.forEach((x, i) => {
      if (i === this.novaSkip) return
      this.armFoe(x, e.y + 8, 0, 36, 0.9)
    })
    this.sfx.novaBlast()
    this.sfx.pulseMusic(0.78, 0.45)
  },

  bossShot(this: Game, e: Enemy, kind: "single" | "fan"): void {
    if (kind === "fan") {
      this.bossFan(e)
      return
    }
    const dx = this.player.x - e.x
    const dy = Math.max(24, this.player.y - e.y)
    const len = Math.hypot(dx, dy) || 1
    this.armFoe(e.x, e.y + 8, (dx / len) * 22, Math.max(28, (dy / len) * 34), 0.9)
    this.sfx.foe("boss")
  },

  bossFan(this: Game, e: Enemy): void {
    const fan = [
      { vx: -26, vy: 34 },
      { vx: 0, vy: 40 },
      { vx: 26, vy: 34 },
    ]
    for (const shot of fan) this.armFoe(e.x + shot.vx * 0.15, e.y + 8, shot.vx, shot.vy, 0.9)
    this.sfx.foe("boss")
  },

  bossRain(this: Game, e: Enemy): void {
    for (const ox of [-16, -5, 5, 16]) this.armFoe(e.x + ox, e.y + 8, ox * 0.28, 44, 0.9)
    this.sfx.foe("boss")
  },

  bossRing(this: Game, e: Enemy, step: number): void {
    for (let i = 0; i < 4; i++) {
      const a = Math.PI * 0.2 + (i / 3) * Math.PI * 0.6 + (step % 2) * 0.22
      const sp = 32
      this.armFoe(e.x, e.y + 6, Math.cos(a) * sp, Math.sin(a) * sp, 0.9)
    }
    this.sfx.foe("boss")
  },

  spawnTitanRocks(this: Game, x: number): void {
    const rocks: { x: number; y: number; vx: number; vy: number; life: number; big: boolean }[] = []
    for (let i = 0; i < 14; i++) {
      const a = (Math.PI * 2 * i) / 14 + (i % 2 === 0 ? 0.2 : -0.15)
      const sp = 36 + (i % 4) * 14
      rocks.push({
        x: x + ((i % 5) - 2) * 6,
        y: 72 + (i % 3) * 8,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 28,
        life: 1.15,
        big: i % 3 === 0,
      })
    }
    this.titanRocks = rocks
    this.burst(x, 78, "#ffb024", 10)
  },
}

export type BossAiMethods = typeof bossAiMethods
