// URL for a file in public/. Using Vite's base URL lets the game run from a
// sub-folder address too (GitHub Pages serves it at /Galaxa/). In the main app
// the base is "/", so these are the same paths as before.
export const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`
