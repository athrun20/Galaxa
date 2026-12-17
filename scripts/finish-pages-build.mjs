// Removes files from the GitHub Pages build that the game itself doesn't use
// (the Grok app-shell icons and the social share images).
import { rmSync } from "node:fs"

for (const name of ["__grok", "og.jpg", "x-banner.jpg"]) {
  rmSync(new URL(`../dist-pages/${name}`, import.meta.url), { recursive: true, force: true })
}
