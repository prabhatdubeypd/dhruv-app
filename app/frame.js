/* The page of the orange frame. */
const $ = (id) => document.getElementById(id); let t;
window.frame.on((m) => {
  $("who").textContent = `${m.name} is ${m.reading ? "reading your screen" : "using your laptop"}`; $("what").textContent = m.text || ""; $("tag").textContent = m.name;
  const s = $("spot"); clearTimeout(t); if (!m.box) { s.style.opacity = 0; return; } const b = m.box;
  $("bar").classList.toggle("low", b.y < 76 && b.x < innerWidth / 2 + 380 && b.x + b.width > innerWidth / 2 - 380); // It never lies over the thing he is about to click.
  s.classList.toggle("up", b.y + b.height > innerHeight - 40); Object.assign(s.style, { left: `${b.x - 5}px`, top: `${b.y - 5}px`, width: `${b.width + 10}px`, height: `${b.height + 10}px`, opacity: 1 }); t = setTimeout(() => { s.style.opacity = 0; }, 1600);
});
$("bar").addEventListener("mouseenter", () => window.frame.mouse(true)); $("bar").addEventListener("mouseleave", () => window.frame.mouse(false)); $("stop").addEventListener("click", () => window.frame.stop());
