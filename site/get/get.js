import { makeFace } from "../../web/src/holo.js";
const $ = (q) => document.querySelector(q), FILE = $("a.get").href, LINK = "https://dhruv.prabhatdubey.com/get";
try { const face = makeFace($("#orb")); Object.assign(face.state, { shown: true, awake: true }); } catch { $("#orb").remove(); }

const windows = /Windows NT/.test(navigator.userAgent), small = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
if (small) {
  $("#laptop").hidden = true; $("#phone").hidden = false;
  $("#send").addEventListener("click", async () => {
    try { if (navigator.share) { await navigator.share({ title: "Dhruv for Windows 11", url: LINK }); return; } } catch (e) { if (e.name === "AbortError") return; }
    try { await navigator.clipboard.writeText(LINK); $("#sent").textContent = "Copied. Paste it in a message to yourself."; } catch { $("#sent").textContent = `On your laptop, open ${LINK.slice(8)}`; }
  });
} else if (windows && !/[?&]stay/.test(location.search)) {
  // On a Windows computer the file comes by itself, once in each visit.
  let had = false; try { had = sessionStorage.got === "1"; sessionStorage.got = "1"; } catch { /* private window */ }
  if (!had) setTimeout(() => { location.href = FILE; $("#status").textContent = "Your download is starting. If it doesn’t, press the button."; }, 900);
} else if (!windows) $("#status").textContent = "Dhruv works on Windows 11 only, so open this page on a Windows laptop.";

fetch("https://api.github.com/repos/prabhatdubeypd/dhruv-app/releases/latest").then((r) => (r.ok ? r.json() : null)).then((r) => { const a = r?.assets?.find((x) => x.name === "Dhruv-Setup.exe"); if (a) $("#ver").textContent = `Version ${r.tag_name.replace(/^v/, "")}, ${Math.round(a.size / 1e6)} MB`; }).catch(() => {});
