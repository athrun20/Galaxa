// Entry point for the stand-alone build hosted on GitHub Pages (see
// vite.pages.config.ts). It renders only the game, without the Grok app shell.
import { createRoot } from "react-dom/client"
import { GalaxaCabinet } from "@/components/GalaxaCabinet"
import "@/styles.css"
import { startUpdateCheck } from "./update-check"

createRoot(document.getElementById("root")!).render(<GalaxaCabinet privacyHref="privacy.html" />)

// Offline play and home-screen install: register the service worker that the
// Pages build writes as sw.js (see scripts/finish-pages-build.mjs).
if (import.meta.env.PROD && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {
      /* offline play is a bonus; the game works without it */
    })
    // And pick up new versions by itself (see update-check.ts).
    startUpdateCheck()
  })
}
