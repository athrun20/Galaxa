// Finishes the GitHub Pages build (dist-pages):
// 1. removes files the game itself doesn't use (Grok app-shell icons, share images)
// 2. adds the app icons, a web app manifest and a service worker, so the game can
//    be installed to a phone's home screen and played offline
// 3. links the manifest and icons from index.html
import { copyFileSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import { createHash } from "node:crypto"
import { join, relative } from "node:path"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
const out = join(root, "dist-pages")

for (const name of ["__grok", "og.jpg", "x-banner.jpg"]) {
  rmSync(join(out, name), { recursive: true, force: true })
}

// Icons
mkdirSync(join(out, "pwa"), { recursive: true })
for (const name of readdirSync(join(root, "pages/pwa"))) {
  copyFileSync(join(root, "pages/pwa", name), join(out, "pwa", name))
}

// Manifest (paths are relative to the site folder, /Galaxa/)
const manifest = {
  name: "GALAXA",
  short_name: "GALAXA",
  description: "Retro arcade space shooter: blast alien swarms, grab power-ups, beat the bosses.",
  start_url: "./",
  scope: "./",
  display: "standalone",
  orientation: "portrait",
  background_color: "#05030c",
  theme_color: "#05030c",
  icons: [
    { src: "pwa/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "pwa/icon-512.png", sizes: "512x512", type: "image/png" },
    { src: "pwa/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
  ],
}
writeFileSync(join(out, "manifest.webmanifest"), JSON.stringify(manifest, null, 2))

// Head tags
const indexPath = join(out, "index.html")
const tags = [
  '<link rel="manifest" href="./manifest.webmanifest" />',
  '<link rel="apple-touch-icon" href="./pwa/apple-touch-icon.png" />',
  '<meta name="apple-mobile-web-app-capable" content="yes" />',
  '<meta name="mobile-web-app-capable" content="yes" />',
  '<meta name="apple-mobile-web-app-status-bar-style" content="black" />',
  '<meta name="apple-mobile-web-app-title" content="GALAXA" />',
].join("\n    ")
writeFileSync(indexPath, readFileSync(indexPath, "utf8").replace("</head>", `    ${tags}\n  </head>`))

// Service worker. Everything except music is stored on install so the game works
// offline. Music (21 MB) is stored track by track as it's played.
function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? walk(path) : [path]
  })
}
const files = walk(out)
  .map((path) => relative(out, path).split("\\").join("/"))
  .filter((path) => path !== "sw.js" && path !== "version.json" && !path.startsWith("music/"))
  .sort()
const hash = createHash("sha256")
for (const path of files) hash.update(path).update(readFileSync(join(out, path)))
const version = hash.digest("hex").slice(0, 12)
const precache = ["./", ...files.filter((path) => path !== "index.html").map((path) => `./${path}`)]
const template = readFileSync(join(root, "pages/sw-template.js"), "utf8")
writeFileSync(
  join(out, "sw.js"),
  template.replace("__VERSION__", version).replace("__PRECACHE__", JSON.stringify(precache, null, 2)),
)
// The version, for the game to check for updates by itself (src/update-check.ts):
// in the page, and in version.json, which is always fetched fresh.
writeFileSync(join(out, "version.json"), JSON.stringify({ version }))
writeFileSync(indexPath, readFileSync(indexPath, "utf8").replace("</head>", `    <meta name="galaxa-version" content="${version}" />\n  </head>`))
console.log(`pages build: ${precache.length} files precached, service worker version ${version}`)
