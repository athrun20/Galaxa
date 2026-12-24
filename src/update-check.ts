/* Keeping the installed game up to date.
   The home-screen app can sit in the background for days, still running the
   copy it opened with. So the page notes the version it was built as (a
   meta tag the Pages build writes), and checks the site's version.json when
   it opens, whenever it comes back to the front, and every few minutes. If
   there's a newer version, it reloads to pick it up: straight away if the
   game is on the title screen, game over or the ending, or out of sight;
   otherwise as soon as it gets back to one of those, so a run is never cut
   short. */

const SAFE = new Set(["title", "gameover", "victory"])
const EVERY = 3 * 60 * 1000

let mine: string | null = null
let pending = false
let mode = "title"

// (If a reload for a version didn't bring it in, the site may still be
// handing out the old page for a few minutes: don't try again for that
// version for a while, so it can never keep reloading.)
const TRIED = "galaxa-update-tried"
const RETRY = 10 * 60 * 1000
let target = ""

function reloadIfSafe(): void {
  if (!pending) return
  if (SAFE.has(mode) || document.visibilityState === "hidden") {
    pending = false
    try {
      sessionStorage.setItem(TRIED, JSON.stringify({ version: target, at: Date.now() }))
    } catch {
      /* storage may be off */
    }
    window.location.reload()
  }
}

function triedLately(version: string): boolean {
  try {
    const tried = JSON.parse(sessionStorage.getItem(TRIED) ?? "null") as { version?: string; at?: number } | null
    return tried?.version === version && Date.now() - (tried.at ?? 0) < RETRY
  } catch {
    return false
  }
}

async function check(): Promise<void> {
  if (!mine || pending || !navigator.onLine) return
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}version.json?t=${Date.now()}`, { cache: "no-store" })
    if (!res.ok) return
    const { version } = (await res.json()) as { version?: string }
    if (version && version !== mine && !triedLately(version)) {
      target = version
      pending = true
      // (The page itself always comes fresh from the network, and the new
      // files have new names, so a reload is enough; nudge the service
      // worker to update too, without waiting for it.)
      navigator.serviceWorker
        ?.getRegistration()
        .then((reg) => reg?.update())
        .catch(() => undefined)
      reloadIfSafe()
    }
  } catch {
    /* offline or the check failed: try again later */
  }
}

export function startUpdateCheck(): void {
  mine = document.querySelector('meta[name="galaxa-version"]')?.getAttribute("content") ?? null
  if (!mine) return
  void check()
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") void check()
    else reloadIfSafe()
  })
  window.addEventListener("online", () => void check())
  window.setInterval(() => void check(), EVERY)
}

// The game tells us where it is (title, playing...), so a waiting update can
// go in at a safe moment.
export function noteGameMode(next: string): void {
  mode = next
  reloadIfSafe()
}
