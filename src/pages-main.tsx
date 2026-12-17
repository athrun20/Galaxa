// Entry point for the stand-alone build hosted on GitHub Pages (see
// vite.pages.config.ts). It renders only the game, without the Grok app shell.
import { createRoot } from "react-dom/client"
import { GalaxaCabinet } from "@/components/GalaxaCabinet"
import "@/styles.css"

createRoot(document.getElementById("root")!).render(<GalaxaCabinet privacyHref="privacy.html" />)
