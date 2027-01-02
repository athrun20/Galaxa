import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { Link } from "@tanstack/react-router"
import "@fontsource/press-start-2p/latin-400.css"
import { Game, H, W, type Hud } from "@/game/engine"
import { sectorFor } from "@/game/sectors"
import { dateLabel } from "@/game/daily"
import { COPYRIGHT_YEAR, CREATOR } from "@/game/engine-parts/credits"
import { clockText } from "@/game/engine-parts/modes"
import { SHIPS, goalText } from "@/game/ships"
import { bake } from "@/game/sprites"
import { noteGameMode } from "@/update-check"

// Opens the device's share menu with the score and a link to the game.
// Falls back to copying the message where sharing isn't available.
async function shareScore(hud: Hud): Promise<"shared" | "copied" | "failed" | "cancelled"> {
  const url = window.location.origin + window.location.pathname
  const points = hud.score.toLocaleString("en-US")
  const text = hud.daily
    ? `GALAXA Daily Challenge, ${dateLabel(hud.dailyDate)}: I scored ${points}. Can you beat me?`
    : hud.mode === "victory"
      ? `I beat GALAXA with ${points} points. Can you?`
      : `I reached stage ${hud.stage} in GALAXA with ${points} points. Can you beat me?`
  if (typeof navigator.share === "function") {
    try {
      await navigator.share({ title: "GALAXA", text, url })
      return "shared"
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") return "cancelled"
    }
  }
  try {
    await navigator.clipboard.writeText(`${text} ${url}`)
    return "copied"
  } catch {
    return "failed"
  }
}

const INITIAL: Hud = {
  mode: "title",
  score: 0,
  high: 0,
  lives: 3,
  stage: 1,
  pick: 1,
  sfx: true,
  music: true,
  naming: false,
  ships: 1,
  autoFire: false,
  tip: "",
  tipKind: "tip",
  ship: "classic",
  unlocked: ["classic"],
  daily: false,
  dailyDate: "",
  dailyRules: "",
  dailyBest: -1,
  shake: true,
  vibrate: null,
  novaReady: false,
  runKind: "story",
  rushBest: { bosses: 0, time: 0, score: 0 },
  endlessBest: { stage: 0, score: 0 },
  stats: { games: 0, playSeconds: 0, bestStage: 0, enemies: 0, shipsLost: 0, bossKills: 0, gems: {}, dailies: 0, bosses: 0, best: 0 },
  scores: [],
}

type Panel = "menu" | "daily" | "rush" | "endless" | "credits" | "ships" | "stats" | "stages" | "scores" | "help" | "options"

const GEM_NAMES: Record<string, string> = { spread: "Spread", lance: "Lance", rapid: "Rapid", shield: "Shield", tractor: "Tractor", bomb: "Bomb" }

function playTime(seconds: number) {
  const mins = Math.floor(seconds / 60)
  if (mins < 60) return `${mins} min`
  return `${Math.floor(mins / 60)} h ${mins % 60} min`
}

function statRows(hud: Hud): [string, string][] {
  const st = hud.stats
  const n = (v: number) => Math.round(v).toLocaleString("en-US")
  const gemTotal = Object.values(st.gems).reduce((a, b) => a + b, 0)
  const fav = Object.entries(st.gems).sort((a, b) => b[1] - a[1])[0]
  return [
    ["Games played", n(st.games)],
    ["Time played", playTime(st.playSeconds)],
    ["High score", n(st.best)],
    ["Furthest stage", st.bestStage ? String(st.bestStage) : "-"],
    ["Bosses beaten", `${n(st.bossKills)} (${st.bosses} different)`],
    ["Enemies destroyed", n(st.enemies)],
    ["Ships lost", n(st.shipsLost)],
    ["Power-ups caught", n(gemTotal)],
    ["Favourite power-up", fav ? (GEM_NAMES[fav[0]] ?? fav[0]) : "-"],
    ["Daily challenges", n(st.dailies)],
    ["Ships unlocked", `${hud.unlocked.length} of ${SHIPS.length}`],
  ]
}

// Picture of each ship, plus an all-grey silhouette for locked ones. Built in the
// browser after the page loads (the canvas isn't available during server rendering).
function useShipPictures() {
  const [pics, setPics] = useState<Record<string, { color: string; shadow: string }>>({})
  useEffect(() => {
    const out: Record<string, { color: string; shadow: string }> = {}
    for (const ship of SHIPS) {
      const shadow: Record<string, string> = {}
      for (const key of Object.keys(ship.pal)) shadow[key] = "#3a3550"
      out[ship.id] = { color: bake(ship.base, ship.pal).toDataURL(), shadow: bake(ship.base, shadow).toDataURL() }
    }
    setPics(out)
  }, [])
  return pics
}

function statusLine(hud: Hud) {
  if (hud.mode === "title") return `Title screen. Start on stage ${hud.pick}.`
  if (hud.mode === "intro") return "Intro playing. Tap or press any key to skip."
  if (hud.mode === "ending") return "Ending playing. Tap or press any key to skip."
  if (hud.naming) return "New high score. Slide Move to change the letter. Fire locks it."
  if (hud.mode === "paused") return "Paused."
  if (hud.mode === "gameover" && hud.daily) return `Game over. Daily Challenge score ${hud.score}.`
  if (hud.mode === "gameover" && hud.runKind === "rush") return `Game over. Boss Rush score ${hud.score}.`
  if (hud.mode === "gameover" && hud.runKind === "endless") return `Game over. Endless reached stage ${hud.stage}. Score ${hud.score}.`
  if (hud.mode === "gameover") return `Game over. Continue on stage ${hud.stage}. Score ${hud.score}.`
  if (hud.mode === "victory") return "Mission complete."
  if (hud.mode === "ready") return `Stage ${hud.stage}. Ready.`
  // No score here: it changes on every hit and would make screen readers talk nonstop.
  return `Stage ${hud.stage}. ${hud.lives} ships left.`
}

// privacyHref: plain link to a privacy page, for builds without the app router
// (the GitHub Pages build). Without it, the in-app /privacy route is used.
export function GalaxaCabinet({ privacyHref }: { privacyHref?: string } = {}) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const glassRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<HTMLDivElement>(null)
  const gameRef = useRef<Game | null>(null)
  const cabRef = useRef<HTMLDivElement>(null)
  const movePtr = useRef<number | null>(null)
  const firePtr = useRef<number | null>(null)
  const namingGesture = useRef(false)
  const swallowStart = useRef(false)
  const fitRef = useRef<() => void>(() => {})
  const [hud, setHud] = useState<Hud>(INITIAL)
  const [panel, setPanel] = useState<Panel>("menu")
  const [shareNote, setShareNote] = useState("")
  const shipPics = useShipPictures()

  useLayoutEffect(() => {
    const canvas = canvasRef.current
    const cab = cabRef.current
    if (!canvas || !cab) return
    const fit = () => {
      const seen = window.visualViewport?.height || window.innerHeight
      const page = cab.parentElement
      if (page && seen > 0) page.style.height = `${Math.round(seen)}px`
      const rect = cab.getBoundingClientRect()
      const style = getComputedStyle(cab)
      const inner = cab.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)
      const marquee = cab.querySelector(".marquee")?.getBoundingClientRect().height ?? 0
      const menu = cab.querySelector(".menu")?.getBoundingClientRect().height ?? 0
      const dock = cab.querySelector(".dock")
      let dockHold = 0
      if (dock) {
        const dockStyle = getComputedStyle(dock)
        dockHold = (parseFloat(dockStyle.minHeight) || 0) + (parseFloat(dockStyle.paddingTop) || 0) + (parseFloat(dockStyle.paddingBottom) || 0)
      }
      // Sideways touch screens put the controls and menus beside the screen
      // (see the landscape block in styles.css), so the screen gets the full
      // height and the width left between the two side columns.
      const sideways = getComputedStyle(cab).display === "grid"
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
      const sideMin = Math.min(15 * rem, Math.max(9.5 * rem, window.innerWidth * 0.22))
      const stageEl = cab.querySelector(".stage")
      const stagePad = stageEl ? parseFloat(getComputedStyle(stageEl).paddingTop) + parseFloat(getComputedStyle(stageEl).paddingBottom) : 0
      const room = sideways ? Math.max(96, rect.height - marquee - stagePad - parseFloat(style.paddingBottom || "0")) : Math.max(96, rect.height - marquee - menu - dockHold)
      const across = sideways ? Math.max(96, inner - 2 * sideMin) : inner
      const scale = Math.min(across / W, room / H)
      const next = Number.isFinite(scale) && scale > 0 ? scale : 1
      canvas.style.width = `${Math.max(1, Math.floor(W * next))}px`
      canvas.style.height = `${Math.max(1, Math.floor(H * next))}px`
    }
    fitRef.current = fit
    fit()
    const game = new Game(canvas, { onHud: setHud })
    gameRef.current = game
    const observer = new ResizeObserver(fit)
    observer.observe(cab)
    const view = window.visualViewport
    view?.addEventListener("resize", fit)
    window.addEventListener("resize", fit)
    const blockTouch = (event: TouchEvent) => {
      const target = event.target
      if (target instanceof Element && target.closest(".menu")) return
      if (event.cancelable) event.preventDefault()
    }
    document.addEventListener("touchmove", blockTouch, { passive: false })
    return () => {
      view?.removeEventListener("resize", fit)
      window.removeEventListener("resize", fit)
      document.removeEventListener("touchmove", blockTouch)
      observer.disconnect()
      game.destroy()
      gameRef.current = null
    }
  }, [])

  useLayoutEffect(() => {
    fitRef.current()
  }, [hud.mode, panel])

  useEffect(() => {
    if (hud.mode === "title") setPanel("menu")
  }, [hud.mode])

  // A waiting update goes in when the game is somewhere safe (update-check.ts).
  useEffect(() => {
    noteGameMode(hud.mode)
  }, [hud.mode])

  const toGame = (clientX: number) => {
    const rect = canvasRef.current?.getBoundingClientRect()
    if (!rect || rect.width <= 0) return W / 2
    return ((clientX - rect.left) / rect.width) * W
  }

  const toStick = (clientX: number) => {
    const pad = document.querySelector(".dock-move")?.getBoundingClientRect()
    if (pad && pad.width > 0) {
      const t = Math.min(1, Math.max(0, (clientX - pad.left) / pad.width))
      return t * W
    }
    return toGame(clientX)
  }

  const stickRef = useRef<(clientX: number) => number>(() => W / 2)
  stickRef.current = toStick

  useEffect(() => {
    const moveShip = (event: PointerEvent) => {
      if (movePtr.current === null || event.pointerId !== movePtr.current) return
      const x = stickRef.current(event.clientX)
      if (namingGesture.current) gameRef.current?.pointerMove(x, event.pointerId)
      else gameRef.current?.pointerPlace(x, event.pointerId)
    }
    const endShip = (event: PointerEvent) => {
      if (movePtr.current === null || event.pointerId !== movePtr.current) return
      movePtr.current = null
      gameRef.current?.pointerUp(event.pointerId)
    }
    const endFire = (event: PointerEvent) => {
      if (firePtr.current === null || event.pointerId !== firePtr.current) return
      firePtr.current = null
      gameRef.current?.setHold("fire", false)
    }
    window.addEventListener("pointermove", moveShip)
    window.addEventListener("pointerup", endShip)
    window.addEventListener("pointercancel", endShip)
    window.addEventListener("pointerup", endFire)
    window.addEventListener("pointercancel", endFire)
    return () => {
      window.removeEventListener("pointermove", moveShip)
      window.removeEventListener("pointerup", endShip)
      window.removeEventListener("pointercancel", endShip)
      window.removeEventListener("pointerup", endFire)
      window.removeEventListener("pointercancel", endFire)
    }
  }, [])

  const armMove = (event: React.PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || movePtr.current !== null) return
    const target = event.target
    if (target instanceof HTMLElement && target.closest("button")) return
    event.preventDefault()
    const pad = event.currentTarget
    if (pad.setPointerCapture) pad.setPointerCapture(event.pointerId)
    const active = document.activeElement
    if (active instanceof HTMLElement) active.blur()
    namingGesture.current = hud.naming
    movePtr.current = event.pointerId
    if (hud.naming) gameRef.current?.pointerDown(toStick(event.clientX), event.pointerId)
    else gameRef.current?.pointerGrabStick(toStick(event.clientX), event.pointerId)
  }

  const inRun = hud.mode !== "title" && hud.mode !== "gameover" && hud.mode !== "victory" && hud.mode !== "intro" && hud.mode !== "ending"
  const canPause = hud.mode === "playing" || hud.mode === "ready" || hud.mode === "bonus" || hud.mode === "down" || hud.mode === "paused"
  const sector = sectorFor(hud.mode === "title" ? hud.pick : hud.stage)
  const ended = hud.mode === "gameover" || hud.mode === "victory"

  return (
    <main className="page">
      <div className="cab" ref={cabRef}>
        <header className="marquee">
          {inRun ? (
            <button
              type="button"
              className="chip"
              disabled={!canPause}
              onPointerDown={(event) => {
                if (event.button !== 0) return
                event.preventDefault()
                event.stopPropagation()
                event.currentTarget.blur()
                gameRef.current?.togglePause()
              }}
              onKeyDown={(event) => {
                if (event.key !== "Enter" && event.key !== " ") return
                event.preventDefault()
                event.currentTarget.blur()
                gameRef.current?.togglePause()
              }}
              onClick={(event) => event.preventDefault()}
            >
              {hud.mode === "paused" ? "Play" : "Pause"}
            </button>
          ) : ended ? (
            <button type="button" className="chip" onClick={() => gameRef.current?.toTitle()}>
              Title
            </button>
          ) : (
            <span className="lamps" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
          )}
          <span className="marquee-title">{hud.daily ? "DAILY" : hud.runKind === "rush" ? "BOSS RUSH" : hud.runKind === "endless" ? "ENDLESS" : "GALAXA"}</span>
          {ended && !hud.naming ? (
            <button
              type="button"
              className="chip"
              onClick={async () => {
                const result = await shareScore(hud)
                if (result === "copied") setShareNote("Copied!")
                else if (result === "failed") setShareNote("Can't share")
                else return
                window.setTimeout(() => setShareNote(""), 2200)
              }}
            >
              {shareNote || "Share"}
            </button>
          ) : (
            <span className="lamps" aria-hidden="true">
              <i />
              <i />
              <i />
              <i />
            </span>
          )}
        </header>
        <div className="stage" ref={stageRef}>
          <div
            className="glass"
            ref={glassRef}
            onPointerDown={() => {
              if (hud.mode === "intro") gameRef.current?.skipIntro()
              else if (hud.mode === "ending") gameRef.current?.skipEnding()
              else if (hud.mode === "title" && panel === "menu") gameRef.current?.tap()
            }}
            onContextMenu={(event) => event.preventDefault()}
          >
            <canvas ref={canvasRef} width={W} height={H} aria-label="Galaxa playfield" />
            <div className="scan" />
            <div className="vignette" />
            {hud.tip ? (
              <p className={hud.tipKind === "unlock" ? "tip tip-unlock" : "tip"} role="status">
                {hud.tip}
              </p>
            ) : null}
          </div>
        </div>

        {hud.mode === "title" && (
          <section className="menu" aria-label="Main menu">
            {panel === "menu" && (
              <>
                <button type="button" className="pxbtn pxbtn-start" onClick={() => gameRef.current?.start()}>
                  Start Game
                </button>
                <button type="button" className="pxbtn pxbtn-daily" onClick={() => setPanel("daily")}>
                  Daily Challenge
                </button>
                <div className="menu-grid">
                  <button type="button" className="pxbtn" onClick={() => setPanel("rush")}>
                    Boss Rush
                  </button>
                  <button type="button" className="pxbtn" onClick={() => setPanel("endless")}>
                    Endless
                  </button>
                  <button type="button" className="pxbtn" onClick={() => setPanel("stages")}>
                    Stage Select
                  </button>
                  <button type="button" className="pxbtn" onClick={() => setPanel("scores")}>
                    High Scores
                  </button>
                  <button type="button" className="pxbtn" onClick={() => setPanel("help")}>
                    How to Play
                  </button>
                  <button type="button" className="pxbtn" onClick={() => setPanel("options")}>
                    Options
                  </button>
                  <button type="button" className="pxbtn" onClick={() => setPanel("ships")}>
                    Ships {hud.unlocked.length}/{SHIPS.length}
                  </button>
                  <button type="button" className="pxbtn" onClick={() => setPanel("stats")}>
                    Stats
                  </button>
                </div>
                <button type="button" className="pxbtn pxbtn-side" onClick={() => setPanel("credits")}>
                  Credits
                </button>
                <ul className="menu-hints">
                  <li>{hud.autoFire ? "Slide on Move. Your ship fires by itself." : "Slide on Move. Hold Fire."}</li>
                  <li>Red wings drop gems. Sealed bees split.</li>
                  <li>Every 5th stage is a boss.</li>
                </ul>
              </>
            )}
            {panel === "daily" && (
              <>
                <p className="panel-kicker">Daily Challenge · {dateLabel(hud.dailyDate)}</p>
                <p className="daily-rules">{hud.dailyRules}</p>
                <p className="daily-rules">Everyone gets the same challenge today. A new one starts at midnight.</p>
                <p className="daily-best">
                  Today&apos;s best: <strong>{hud.dailyBest >= 0 ? hud.dailyBest.toLocaleString("en-US") : "not played yet"}</strong>
                </p>
                <button
                  type="button"
                  className="pxbtn pxbtn-start"
                  onClick={() => {
                    setPanel("menu")
                    gameRef.current?.startDaily()
                  }}
                >
                  Play Today&apos;s Challenge
                </button>
                <button type="button" className="pxbtn pxbtn-side" onClick={() => setPanel("menu")}>
                  Back
                </button>
              </>
            )}
            {panel === "rush" && (
              <>
                <p className="panel-kicker">Boss Rush</p>
                <p className="daily-rules">All seven bosses, back to back, from the Voidwing to the Phoenix. Three ships, no continues, and a clock running the whole way.</p>
                <p className="daily-best">
                  Best:{" "}
                  <strong>
                    {hud.rushBest.bosses === 0
                      ? "not played yet"
                      : hud.rushBest.bosses === 7
                        ? `all 7 bosses in ${clockText(hud.rushBest.time)}`
                        : `${hud.rushBest.bosses} of 7 bosses`}
                  </strong>
                </p>
                <button
                  type="button"
                  className="pxbtn pxbtn-start"
                  onClick={() => {
                    setPanel("menu")
                    gameRef.current?.startRush()
                  }}
                >
                  Start Boss Rush
                </button>
                <button type="button" className="pxbtn pxbtn-side" onClick={() => setPanel("menu")}>
                  Back
                </button>
              </>
            )}
            {panel === "endless" && (
              <>
                <p className="panel-kicker">Endless</p>
                <p className="daily-rules">Every world, over and over. Beat the Phoenix and it all starts again on the next lap, harder each time. No continues. How far can you go?</p>
                <p className="daily-best">
                  Best:{" "}
                  <strong>
                    {hud.endlessBest.stage === 0 ? "not played yet" : `stage ${hud.endlessBest.stage}, ${hud.endlessBest.score.toLocaleString("en-US")} points`}
                  </strong>
                </p>
                <button
                  type="button"
                  className="pxbtn pxbtn-start"
                  onClick={() => {
                    setPanel("menu")
                    gameRef.current?.startEndless()
                  }}
                >
                  Start Endless
                </button>
                <button type="button" className="pxbtn pxbtn-side" onClick={() => setPanel("menu")}>
                  Back
                </button>
              </>
            )}
            {panel === "credits" && (
              <>
                <p className="panel-kicker">Credits</p>
                <ul className="help-list credits-list">
                  <li>
                    <strong>GALAXA: Space Attack</strong>
                  </li>
                  <li>
                    Created by <strong>{CREATOR}</strong>
                  </li>
                  <li>
                    © {COPYRIGHT_YEAR} {CREATOR}. All rights reserved.
                  </li>
                  <li>Thanks for playing!</li>
                </ul>
                <button type="button" className="pxbtn pxbtn-side" onClick={() => setPanel("menu")}>
                  Back
                </button>
              </>
            )}
            {panel === "stats" && (
              <>
                <p className="panel-kicker">Stats</p>
                <dl className="stats">
                  {statRows(hud).map(([label, value]) => (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
                <button type="button" className="pxbtn pxbtn-side" onClick={() => setPanel("menu")}>
                  Back
                </button>
              </>
            )}
            {panel === "ships" && (
              <>
                <p className="panel-kicker">Ships</p>
                <div className="hangar">
                  {SHIPS.map((ship) => {
                    const open = hud.unlocked.includes(ship.id)
                    const flying = hud.ship === ship.id
                    const pic = shipPics[ship.id]
                    return (
                      <button
                        key={ship.id}
                        type="button"
                        className={`bay${flying ? " bay-on" : ""}`}
                        disabled={!open}
                        aria-pressed={flying}
                        onClick={() => gameRef.current?.selectShip(ship.id)}
                      >
                        {pic ? <img src={open ? pic.color : pic.shadow} alt="" width={36} height={24} /> : <span className="bay-pic" />}
                        <span className="bay-name">{open ? ship.name : "???"}</span>
                        <span className="bay-goal">{flying ? "Flying" : open ? "Tap to fly" : goalText(ship.goal)}</span>
                      </button>
                    )
                  })}
                </div>
                <button type="button" className="pxbtn pxbtn-side" onClick={() => setPanel("menu")}>
                  Back
                </button>
              </>
            )}
            {panel === "stages" && (
              <>
                <p className="panel-kicker">Stage Select</p>
                <p className="panel-stage">{String(hud.pick).padStart(2, "0")}</p>
                <p className="panel-name">{sector.title}</p>
                {hud.pick % 5 === 0 && <p className="panel-note">Boss stage</p>}
                <div className="panel-row">
                  <button type="button" className="pxbtn" onClick={() => gameRef.current?.shiftStage(-1)}>
                    Prev
                  </button>
                  <button type="button" className="pxbtn" onClick={() => gameRef.current?.shiftStage(1)}>
                    Next
                  </button>
                </div>
                <button type="button" className="pxbtn pxbtn-start" onClick={() => gameRef.current?.start()}>
                  Launch
                </button>
                <button type="button" className="pxbtn pxbtn-side" onClick={() => setPanel("menu")}>
                  Back
                </button>
              </>
            )}
            {panel === "scores" && (
              <>
                <p className="panel-kicker">High Scores</p>
                <ol className="board">
                  {hud.scores.length === 0 && <li>None yet</li>}
                  {hud.scores.slice(0, 8).map((row, i) => (
                    <li key={`${row.name}-${i}`}>
                      <span>{String(i + 1).padStart(2, "0")}</span>
                      <span>{row.name}</span>
                      <span>{String(row.score).padStart(6, "0")}</span>
                    </li>
                  ))}
                </ol>
                <button type="button" className="pxbtn pxbtn-side" onClick={() => setPanel("menu")}>
                  Back
                </button>
              </>
            )}
            {panel === "help" && (
              <>
                <p className="panel-kicker">How to Play</p>
                <ul className="help-list">
                  <li>Slide on Move. The ship glides with your thumb and does not jump.</li>
                  <li>
                    {hud.autoFire
                      ? "Auto Fire is on, so your ship shoots by itself. Turn it off in Options to fire with the Fire button."
                      : "Hold Fire with your right thumb. You can steer while you shoot. Turn on Auto Fire in Options to shoot by itself."}
                  </li>
                  <li>Grab falling gems. Spread covers a crowd, Lance hits hardest and shoots through enemies, and Rapid fires a steady stream. Shield blocks hits, Bomb clears the swarm, and Tractor pulls the next gem to you.</li>
                  <li>Grab the same gun again to power it up, up to MAX. Each level runs on a timer (the bar under its name) and drops a level when time runs out. Losing a ship puts you back on the basic gun.</li>
                  <li>Shooting enemies charges the Nova. When the Nova button glows, tap it to blast every enemy on the screen and hurt a boss.</li>
                  <li>Red wings loop wide and drop gems. Cyan ships shoot from the line, then dive to take you. The sealed bee splits into two bees.</li>
                  <li>Each world brings new enemies with tricks of their own. Every 5th stage is a boss.</li>
                  <li>Pause is at the top left. Sound and music are in Options.</li>
                  <li>On a keyboard, A and D or the arrow keys move. Space fires, X fires the Nova, and P or Esc pauses.</li>
                </ul>
                <button type="button" className="pxbtn" onClick={() => gameRef.current?.watchIntro()}>
                  Watch Intro
                </button>
                <button type="button" className="pxbtn pxbtn-side" onClick={() => setPanel("menu")}>
                  Back
                </button>
              </>
            )}
            {panel === "options" && (
              <>
                <p className="panel-kicker">Options</p>
                <div className="menu-grid">
                  <button type="button" className="pxbtn" aria-pressed={hud.sfx} onClick={() => gameRef.current?.toggleSfx()}>
                    Sound {hud.sfx ? "On" : "Off"}
                  </button>
                  <button type="button" className="pxbtn" aria-pressed={hud.music} onClick={() => gameRef.current?.toggleMusic()}>
                    Music {hud.music ? "On" : "Off"}
                  </button>
                  <button type="button" className="pxbtn" aria-pressed={hud.autoFire} onClick={() => gameRef.current?.toggleAutoFire()}>
                    Auto Fire {hud.autoFire ? "On" : "Off"}
                  </button>
                  <button type="button" className="pxbtn" onClick={() => gameRef.current?.toggleShips()}>
                    {hud.ships === 2 ? "2 Ships" : "1 Ship"}
                  </button>
                  <button type="button" className="pxbtn" aria-pressed={hud.shake} onClick={() => gameRef.current?.toggleShake()}>
                    Shake {hud.shake ? "On" : "Off"}
                  </button>
                  {hud.vibrate !== null && (
                    <button type="button" className="pxbtn" aria-pressed={hud.vibrate} onClick={() => gameRef.current?.toggleVibrate()}>
                      Vibration {hud.vibrate ? "On" : "Off"}
                    </button>
                  )}
                </div>
                {privacyHref ? (
                  <a href={privacyHref} className="pxbtn pxbtn-side">
                    Privacy
                  </a>
                ) : (
                  <Link to="/privacy" className="pxbtn pxbtn-side">
                    Privacy
                  </Link>
                )}
                <button type="button" className="pxbtn pxbtn-side" onClick={() => setPanel("menu")}>
                  Back
                </button>
              </>
            )}
          </section>
        )}

        {hud.mode === "intro" && (
          <div className="dock">
            <button type="button" className="pxbtn dock-skip" onClick={() => gameRef.current?.skipIntro()}>
              Skip Intro
            </button>
          </div>
        )}

        {hud.mode === "ending" && (
          <div className="dock">
            <button type="button" className="pxbtn dock-skip" onClick={() => gameRef.current?.skipEnding()}>
              Skip Ending
            </button>
          </div>
        )}

        {(inRun || ended) && (
          <div className="dock">
            <div
              className="dock-move"
              onPointerDown={inRun || hud.naming ? armMove : undefined}
              onContextMenu={(event) => event.preventDefault()}
            >
              <span className="move-well">
                <span className="finger-hint">Move</span>
                <span className="key-hint">
                  {hud.naming
                    ? "A / D pick a letter · Space locks it"
                    : ended
                      ? "Enter to play again"
                      : hud.autoFire
                        ? "A / D or ← → move · auto fire on · X nova · P pauses"
                        : "A / D or ← → move · Space fires · X nova · P pauses"}
                </span>
              </span>
            </div>
            {inRun && !hud.naming && (
              <button
                type="button"
                className={`nova${hud.novaReady ? " ready" : ""}`}
                aria-disabled={!hud.novaReady}
                aria-label={hud.novaReady ? "Nova ready: blast every enemy on screen" : "Nova charging"}
                onPointerDown={(event) => {
                  if (event.button !== 0) return
                  event.preventDefault()
                  event.stopPropagation()
                  gameRef.current?.unleashNova()
                }}
                onContextMenu={(event) => event.preventDefault()}
              >
                Nova
              </button>
            )}
            {hud.naming ? (
              <button
                type="button"
                className="fire"
                onPointerDown={(event) => {
                  if (event.button !== 0) return
                  event.preventDefault()
                  event.stopPropagation()
                  swallowStart.current = true
                  window.setTimeout(() => {
                    swallowStart.current = false
                  }, 400)
                  gameRef.current?.lockLetter()
                }}
                onContextMenu={(event) => event.preventDefault()}
              >
                Fire
              </button>
            ) : inRun && hud.autoFire ? null : inRun ? (
              <button
                type="button"
                className="fire"
                onPointerDown={(event) => {
                  if (event.button !== 0) return
                  event.preventDefault()
                  event.stopPropagation()
                  const button = event.currentTarget
                  if (button.setPointerCapture) button.setPointerCapture(event.pointerId)
                  const active = document.activeElement
                  if (active instanceof HTMLElement) active.blur()
                  firePtr.current = event.pointerId
                  gameRef.current?.setHold("fire", true)
                }}
                onContextMenu={(event) => event.preventDefault()}
              >
                Fire
              </button>
            ) : (
              <button
                type="button"
                className="fire"
                onClick={(event) => {
                  if (swallowStart.current) {
                    swallowStart.current = false
                    event.preventDefault()
                    return
                  }
                  gameRef.current?.start()
                }}
              >
                {hud.daily || hud.runKind !== "story" ? "Retry" : hud.mode === "gameover" ? "Continue" : "Again"}
              </button>
            )}
          </div>
        )}

        <p className="sr-only" aria-live="polite">
          {statusLine(hud)}
        </p>
      </div>
    </main>
  )
}
