import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
const pub = import.meta.url.includes("/phone-public/");
const here = (f) => fileURLToPath(new URL(`web/${f}`, import.meta.url)).replace(/\\/g, "/");
/* The laptop's own brain is built into the phone app. Only the parts that touch Windows are swapped for phone ones. */
const SWAP = [[/server\/ps\.js$/, "windows.js"], [/server\/skills\/laptop\.js$/, "windows.js"], [/server\/secrets\.js$/, "secrets.js"], [/server\/paths\.js$/, "node.js"], [/server\/skills\/index\.js$/, "skills.js"], [/web\/src\/useDhruv\.js$/, "useDhruv.js"]];
const swap = { name: "phone-parts", enforce: "pre", async resolveId(id, from) {
  if (/^node:|^node-llama-cpp$/.test(id)) return here("node.js");
  if (!from || !id.startsWith(".")) return null;
  const r = await this.resolve(id, from, { skipSelf: true }), p = r?.id.replace(/\\/g, "/"); if (!p || /\/phone(?:-public)?\/web\//.test(p)) return null;
  const s = SWAP.find(([re]) => re.test(p)); return s ? here(s[1]) : null; } };
export default defineConfig({ root: here(""), base: "./", publicDir: false, define: { "process.env.DHRUV_DATA": '"phone"', "process.env.DHRUV_NO_BRAIN": '"1"', "process.env.DHRUV_GPU": '""', "process.env.DHRUV_QUICK": '""' }, plugins: [swap, react()], build: { outDir: `../../data/phone-build${pub ? "-public" : ""}/root/assets/web`, emptyOutDir: true, chunkSizeWarningLimit: 1500, target: "chrome100", modulePreload: false } });
