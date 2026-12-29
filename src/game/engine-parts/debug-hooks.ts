import type { Game } from "@/game/engine"
import { GEMS, SHIELD_TIME, TRACTOR_TIME, W, weaponTime } from "./shared"

declare global {
  interface Window {
    __controlsTest?: {
      getX: () => number
      getYaw: () => number
      getSpeed: () => number
      setKeys: (codes: string[]) => void
      setSteer?: (v: number) => void
    }
    __galaxa?: {
      mode: () => string
      score: () => number
      alive: () => number
      docked: () => number
      pbullets: () => number
      lives: () => number
      stage: () => number
      flow: () => string
      pending: () => number | null
      hyperDone: () => boolean
      dual: () => boolean
      center: () => void
      weapon: () => string
      grant: (kind: string) => void
      shield: () => number
      tractor: () => number
      drop: (kind: string) => void
      wave: () => string
      warp: (stage: number) => void
      boss: () => { x: number; y: number; hp: number; pattern: number; flip: boolean } | null
      banner: () => number
      titan: () => { slam: number; impact: number; beams: number[]; rage: boolean }
      prize: () => string
      smash: () => void
      entry: () => void
      land: () => void
      face: (kind: string) => void
      trial: (step: string) => string
      nick: (n: number) => number
      wipe: () => void
      killme: () => void
      env: () => string
      heat: () => number
      shots: () => string[]
      foes: () => { style: string; x: number; y: number; hunt: number; arc: number; wide: number }[]
      notes: () => string[]
      mix: () => { paused: boolean; time: number; vol: number; bed: string; diveVol: number }
      roster: () => { kind: string; tint: string; hp: number; max: number; open: boolean }[]
      bossAt: () => { x: number; y: number; open: boolean; hp: number } | null
      hit: (kind: string) => number
    }
  }
}

// Test and cheat hooks (window.__galaxa, window.__controlsTest). Only installed in dev builds.
export function installDebugHooks(game: Game): void {
  window.__controlsTest = {
    getX: () => game.player.x,
    getYaw: () => 0,
    getSpeed: () => Math.abs(game.vx),
    setKeys: (codes) => {
      game.injected = new Set(codes)
    },
    setSteer: (v) => {
      game.steer = v
    },
  }
  window.__galaxa = {
    mode: () => game.mode,
    score: () => game.score,
    alive: () => game.enemies.filter((e) => e.alive).length,
    docked: () => game.enemies.filter((e) => e.alive && e.state === "docked").length,
    pbullets: () => game.bullets.filter((b) => b.alive && b.friendly).length,
    lives: () => game.lives,
    stage: () => game.stage,
    flow: () => game.flow,
    pending: () => game.pendingStage,
    hyperDone: () => game.hyperdriveCompleted,
    dual: () => game.player.dual,
    center: () => {
      game.player.x = W / 2
    },
    weapon: () => game.weapon,
    shield: () => game.shieldT,
    tractor: () => game.tractorT,
    drop: (kind: string) => {
      const picked = GEMS.find((item) => item === kind) ?? "shield"
      game.gem = { x: W / 2, y: 64, vx: 0, vy: 20, kind: picked, alive: true, t: 0 }
    },
    wave: () => game.wave,
    boss: () => {
      const e = game.enemies.find((en) => en.alive && en.kind === "mega")
      if (!e) return null
      return { x: Math.round(e.x), y: Math.round(e.y), hp: e.hp, pattern: e.pattern, open: e.open, act: game.bossAct, pose: game.bossPose, flip: e.pattern === 4 ? game.leviFlip(e) : false }
    },
    banner: () => game.bannerT,
    titan: () => ({ slam: game.titanSlamX, impact: game.titanImpact, beams: [game.titanBeamL, game.titanBeamR], rage: game.titanRage }),
    prize: () => game.prize?.word || game.prize?.kind || "",
    smash: () => {
      if (game.mode === "ready") {
        game.mode = "playing"
        game.bannerT = 0
        game.revive = false
      }
      const e = game.enemies.find((en) => en.alive && en.kind === "mega")
      if (!e) return
      e.open = true
      e.hp = 1
      game.hurtEnemy(e)
    },
    entry: () => {
      game.stage = 10
      game.pendingStage = 11
      game.flow = "HYPERDRIVE_START"
      game.bossDefeatProcessed = true
      game.hyperdriveAuthorized = true
      game.hyperdriveActive = true
      game.hyperdriveCompleted = false
      game.warpPermit = true
      game.mode = "playing"
      game.player.alive = true
      game.loadEnvironmentForStage(10)
      game.enemies = []
      game.beginWarp()
    },
    land: () => {
      game.stage = 15
      game.pendingStage = 16
      game.flow = "HYPERDRIVE_START"
      game.bossDefeatProcessed = true
      game.hyperdriveAuthorized = true
      game.hyperdriveActive = true
      game.hyperdriveCompleted = false
      game.warpPermit = true
      game.mode = "playing"
      game.player.alive = true
      game.lives = Math.max(game.lives, 3)
      game.loadEnvironmentForStage(15)
      game.enemies = []
      game.beginWarp()
    },
    face: (kind: string) => {
      game.stage = 15
      game.flow = "STAGE_ACTIVE"
      game.bossDefeatProcessed = false
      game.wave = "swarm"
      game.mode = "playing"
      game.player.alive = true
      game.lives = 3
      game.twinPhase = "dock"
      game.twinReward = false
      game.twinWeapon = kind === "lance" || kind === "spread" || kind === "rapid" ? kind : "pulse"
      game.twinX = W / 2
      game.twinY = 36
      game.activateTwin()
    },
    trial: (step: string) => game.trialStep(step),
    nick: (n: number) => {
      const e = game.enemies.find((en) => en.alive && en.kind === "mega")
      if (!e) return -1
      if (game.mode === "ready") {
        game.mode = "playing"
        game.bannerT = 0
      }
      game.bossEntered = true
      e.open = true
      const hits = Math.max(1, n | 0)
      for (let i = 0; i < hits && e.alive; i++) {
        e.hurt = 0
        game.hurtEnemy(e)
      }
      return e.alive ? e.hp : 0
    },
    wipe: () => {
      if (game.mode === "ready") {
        game.mode = "playing"
        game.bannerT = 0
        game.revive = false
      }
      for (const e of [...game.enemies]) if (e.alive && e.kind !== "mega") game.killEnemy(e, false)
    },
    hit: (kind: string) => {
      const e = game.enemies.find((en) => en.alive && en.kind === kind && en.fuse < 0)
      if (!e) return -1
      if (game.mode === "ready") {
        game.mode = "playing"
        game.bannerT = 0
        game.revive = false
      }
      e.hp = 1
      e.hurt = 0
      game.hurtEnemy(e)
      return game.enemies.filter((en) => en.alive && en.kind === "bee").length
    },
    killme: () => {
      if (game.mode !== "playing") {
        game.mode = "playing"
        game.bannerT = 0
        game.revive = false
      }
      game.player.alive = true
      game.player.invuln = 0
      game.killPlayer()
    },
    env: () => game.envId || "stars",
    heat: () => Math.round(game.heat),
    shots: () => game.bullets.filter((b) => b.alive && !b.friendly).map((b) => b.style),
    foes: () => [
      ...game.bullets.filter((b) => b.alive && !b.friendly).map((b) => ({ style: b.style, x: Math.round(b.x), y: Math.round(b.y), hunt: Math.round(b.hunt), arc: Math.round(b.arc * 100) / 100, wide: b.wide })),
      ...game.meteors.map((r) => ({ style: "rock", x: Math.round(r.x), y: Math.round(r.y), hunt: 0, arc: 0, wide: r.r })),
    ],
    notes: () => game.notes.slice(),
    mix: () => game.sfx.mix(),
    roster: () => game.enemies.filter((e) => e.alive).map((e) => ({ kind: e.kind, tint: e.tint, hp: e.hp, max: e.hpMax, open: e.open, x: Math.round(e.x), y: Math.round(e.y), state: e.state })),
    bossAt: () => {
      const e = game.enemies.find((en) => en.alive && en.kind === "mega")
      return e ? { x: Math.round(e.x), y: Math.round(e.y), open: e.open, hp: e.hp } : null
    },
    warp: (stage: number) => {
      const next = Math.max(1, stage | 0)
      game.say(`[DEBUG SETUP] stage: ${next}`)
      game.stage = next
      game.pendingStage = null
      game.flow = "STAGE_ACTIVE"
      game.hyperdriveCompleted = false
      game.hyperdriveActive = false
      game.hyperdriveAuthorized = false
      game.bossDefeatProcessed = false
      game.bossWarningShown = false
      game.bossFought = false
      game.skyStage = game.stage
      game.syncSky()
      game.player.alive = true
      game.player.x = W / 2
      game.lives = Math.max(game.lives, 3)
      game.mode = "ready"
      game.bannerT = 0.35
      game.armWave = false
      game.enemies = []
      for (const b of game.bullets) b.alive = false
      game.spawnWave()
    },
    grant: (kind: string) => {
      if (kind === "spread" || kind === "lance" || kind === "rapid") {
        game.weapon = kind
        game.weaponT = weaponTime(1)
        game.weaponLv = 1
      } else if (kind === "shield") {
        game.shieldT = SHIELD_TIME
        game.shieldFlash = 0.2
      } else if (kind === "tractor") {
        game.tractorT = TRACTOR_TIME
      } else if (kind === "bomb") {
        if (game.mode === "playing") game.detonate()
      } else {
        game.weapon = "pulse"
        game.weaponT = 0
        game.shieldT = 0
        game.tractorT = 0
      }
    },
  }
}
