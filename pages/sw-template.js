// Service worker for the GitHub Pages build. scripts/finish-pages-build.mjs fills
// in the version and the list of files, and writes it out as sw.js.
//
// - Game files are stored when the worker installs, so the game opens offline.
// - The page itself is fetched fresh when online (so updates show up), and
//   served from storage when offline.
// - Music is stored track by track the first time each one plays. Audio asks
//   for byte ranges, so stored tracks are sliced to answer those requests.
//   A track is stored under its name and version (the ?v= the game adds), so a
//   replaced track is fetched again and the old copy is thrown away.
const VERSION = "__VERSION__"
const CORE = `galaxa-core-${VERSION}`
// (v1 stored tracks by name only, so replaced music never updated: it's
// cleared on activate.)
const MEDIA = "galaxa-music-v2"
const PRECACHE = __PRECACHE__

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CORE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => (key.startsWith("galaxa-core-") && key !== CORE) || (key.startsWith("galaxa-music-") && key !== MEDIA))
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})

self.addEventListener("fetch", (event) => {
  const request = event.request
  if (request.method !== "GET") return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // The version check always goes to the network (see src/update-check.ts).
  if (url.pathname.endsWith("/version.json")) return

  if (request.mode === "navigate") {
    event.respondWith(
      // (Asking the server whether it's changed, rather than taking the
      // browser's own copy, so an update shows up as soon as it's out.)
      fetch(request.url, { cache: "no-cache", credentials: "same-origin" })
        .then((response) => {
          if (response.ok) {
            const copy = response.clone()
            caches.open(CORE).then((cache) => cache.put(request, copy))
          }
          return response
        })
        .catch(() => caches.match(request, { ignoreSearch: true }).then((hit) => hit || caches.match("./"))),
    )
    return
  }

  if (url.pathname.includes("/music/")) {
    event.respondWith(music(request, url))
    return
  }

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(
      (hit) =>
        hit ||
        fetch(request).then((response) => {
          if (response.ok && response.status === 200) {
            const copy = response.clone()
            caches.open(CORE).then((cache) => cache.put(request, copy))
          }
          return response
        }),
    ),
  )
})

async function music(request, url) {
  const key = url.origin + url.pathname + url.search
  const cache = await caches.open(MEDIA)
  const hit = await cache.match(key)
  if (hit) return slice(hit, request.headers.get("range"))
  // Not stored yet (or a new version): play from the network, store the whole
  // track in the background, and drop any older version of it.
  fetch(key)
    .then(async (full) => {
      if (!full.ok || full.status !== 200) return
      await cache.put(key, full)
      const stale = (await cache.keys()).filter((old) => {
        const u = new URL(old.url)
        return u.pathname === url.pathname && old.url !== key
      })
      await Promise.all(stale.map((old) => cache.delete(old)))
    })
    .catch(() => null)
  return fetch(request)
}

async function slice(response, range) {
  if (!range) return response
  const match = /bytes=(\d*)-(\d*)/.exec(range)
  if (!match) return response
  const body = await response.arrayBuffer()
  const size = body.byteLength
  let start = match[1] === "" ? NaN : Number(match[1])
  let end = match[2] === "" ? NaN : Number(match[2])
  if (Number.isNaN(start)) {
    start = Math.max(0, size - end)
    end = size - 1
  } else if (Number.isNaN(end) || end >= size) {
    end = size - 1
  }
  if (start >= size || start > end) {
    return new Response(null, { status: 416, headers: { "content-range": `bytes */${size}` } })
  }
  return new Response(body.slice(start, end + 1), {
    status: 206,
    headers: {
      "content-type": response.headers.get("content-type") || "audio/mpeg",
      "content-range": `bytes ${start}-${end}/${size}`,
      "content-length": String(end - start + 1),
      "accept-ranges": "bytes",
    },
  })
}
