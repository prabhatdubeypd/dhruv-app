import { makeFace } from "../web/src/holo.js";

/* The same orb the app uses. Press it to see him listen, then think. */
const canvas = document.querySelector("canvas"), line = document.querySelector(".orb p");
try {
  const f = makeFace(canvas); let step = 0, t;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  Object.assign(f.state, { shown: true, awake: true, mode: "idle", level: () => (calm ? 0 : 0.12 + 0.1 * Math.sin(performance.now() / 420)) });
  canvas.parentElement.addEventListener("click", () => {
    clearTimeout(t); step = 1; f.state.mode = "listening"; line.textContent = "Gold: he is listening.";
    t = setTimeout(() => { f.state.mode = "thinking"; line.textContent = "Blue: he is thinking."; t = setTimeout(() => { f.state.mode = "idle"; line.textContent = "Press him"; step = 0; }, 2600); }, 1800);
  });
  new IntersectionObserver(([e]) => { f.state.shown = e.isIntersecting; }).observe(canvas);
} catch { canvas.parentElement.classList.add("flat"); }

/* The size and version come from the newest release, so the page never says something old. */
fetch("https://api.github.com/repos/prabhatdubeypd/dhruv-app/releases/latest").then((r) => (r.ok ? r.json() : null)).then((r) => {
  const a = r?.assets?.find((x) => x.name === "Dhruv-Setup.exe"); if (!a) return;
  document.querySelector(".size").textContent = `Version ${r.tag_name.replace(/^v/, "")}, ${Math.round(a.size / 1e6)} MB. Free.`;
}).catch(() => {});
