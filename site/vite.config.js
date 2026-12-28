import { defineConfig } from "vite"; import { fileURLToPath } from "node:url";
const page = (p) => fileURLToPath(new URL(p, import.meta.url));
export default defineConfig({ base: "./", build: { outDir: "../site-dist", emptyOutDir: true, rollupOptions: { input: { main: page("index.html"), get: page("get/index.html") } } } });
