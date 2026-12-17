// Stand-alone build of the game for GitHub Pages: `npm run build:pages`.
// The site is served from https://athrun20.github.io/Galaxa/, hence the base.
import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"
import viteReact from "@vitejs/plugin-react"
import tailwindcss from "@tailwindcss/vite"

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  root: here("./pages"),
  base: "/Galaxa/",
  publicDir: here("./public"),
  plugins: [viteReact(), tailwindcss()],
  resolve: { alias: { "@": here("./src") } },
  build: {
    outDir: here("./dist-pages"),
    emptyOutDir: true,
    rollupOptions: { input: { main: here("./pages/index.html"), privacy: here("./pages/privacy.html") } },
  },
})
