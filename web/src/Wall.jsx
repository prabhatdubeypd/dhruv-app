import { useEffect, useRef, useState } from "react";
import { shell } from "./useDhruv.js";

/* His own screens: sheets of light around him. The one he is talking about comes forward, the others step back. */
const SLOTS = [[29, 33, 0, 1], [72, 27, -10, 0.9], [72, 66, -10, 0.86], [13, 70, 14, 0.78], [40, 73, 4, 0.84], [90, 46, -18, 0.72], [54, 20, 0, 0.72], [8.5, 30, 16, 0.7], [57, 50, -4, 0.68], [91, 18, -16, 0.66], [25, 89, 8, 0.6], [57, 85, -4, 0.6]];
const words = (t) => new Set((String(t).toLowerCase().match(/[\p{L}\p{M}\p{N}]{4,}/gu) || []).filter((w) => !/^(?:that|this|with|from|have|were|been|which|their|they|also|into|than|more|most|some|such|other|when|after|about|under|over)$/.test(w)));
/** Which window a spoken sentence belongs to. -1 when none fits. */
export function about(now, list) { const a = words(now); let best = 0.18, at = -1; if (!a.size) return -1; list.forEach((x, i) => { const b = words(`${x.title} ${x.text}`); let n = 0; for (const w of a) if (b.has(w)) n++; const s = n / a.size - (x.img ? 0.12 : 0); if (n > 1 && s > best) { best = s; at = i; } }); return at; }
function Clock() { const [t, set] = useState(new Date()); useEffect(() => { const k = setInterval(() => set(new Date()), 1000); return () => clearInterval(k); }, []); return <p className="clock">{t.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" })}</p>; }
/** `hand`: a place to leave the functions that hands in front of the camera use. */
export default function Wall({ g, hand, small }) {
  const list = g.wall.list, [on, setOn] = useState(0), [moved, move] = useState({}), [gone, drop] = useState([]), box = useRef(null), held = useRef(null), dot = useRef(null), at = useRef({}); at.current = { on, moved, list, gone };
  useEffect(() => { setOn(0); move({}); drop([]); }, [g.wall.id]);
  useEffect(() => { if (!g.now) return; const i = about(g.now, list); if (i >= 0) setOn(i); }, [g.now, list]);
  /* When he speaks another language than the windows, they take turns. */
  useEffect(() => { if (!g.speaking || !g.wall.title) return; const t = setInterval(() => { if (about(g.now, list) < 0) setOn((i) => (i + 1) % list.length); }, 6500); return () => clearInterval(t); }, [g.speaking, g.now, g.wall.title, list]);
  const over = (on) => { shell && !g.full && shell.mouse(on); g.hold(on); }, next = (d) => setOn((i) => { const l = at.current.list, n = l.length; for (let k = 1; k <= n; k++) { const j = (i + d * k + n * k) % n; if (!at.current.gone.includes(l[j].id)) return j; } return i; });
  const place = (id, f) => move((m) => ({ ...m, [id]: { x: 0, y: 0, z: 1, ...m[id], ...f({ x: 0, y: 0, z: 1, ...m[id] }) } }));
  const near = (x, y) => { let best = null, d = 1e9; for (const e of box.current?.children || []) { if (!e.dataset.id) continue; const r = e.getBoundingClientRect(), dx = Math.max(r.left - x, 0, x - r.right), dy = Math.max(r.top - y, 0, y - r.bottom), k = Math.hypot(dx, dy) + (e.classList.contains("on") ? -30 : 0); if (k < d) { d = k; best = e.dataset.id; } } return d < 70 ? best : null; };
  useEffect(() => {
    hand.current = { next, zoom: (k) => { const x = at.current.list[at.current.on]; if (x) place(x.id, () => ({ z: Math.max(0.5, Math.min(2.4, k)) })); }, zoomed: () => at.current.moved[at.current.list[at.current.on]?.id]?.z || 1,
      /* The hand as a pointer: a small part of the camera picture reaches the whole screen. A pinch takes the window under it. */
      point: (p, pinch) => { const d = dot.current; if (!p) { held.current = null; if (d) d.style.opacity = 0; return; } const x = Math.max(0, Math.min(1, (p.x - 0.15) / 0.7)) * innerWidth, y = Math.max(0, Math.min(1, (p.y - 0.15) / 0.65)) * innerHeight; if (d) { d.style.opacity = 1; d.style.transform = `translate(${x}px,${y}px) scale(${pinch ? 0.6 : 1})`; }
        if (!pinch) { held.current = null; return; } const h = held.current; if (!h) { const id = near(x, y); held.current = { id, x, y }; if (id) setOn(at.current.list.findIndex((q) => q.id === id)); return; } if (h.id) { const dx = x - h.x, dy = y - h.y; h.x = x; h.y = y; place(h.id, (m) => ({ x: m.x + dx, y: m.y + dy })); } } };
    return () => { hand.current = null; };
  }, [hand]); // eslint-disable-line
  const drag = (e, id, i) => { if (e.button || e.target.closest("button")) return; setOn(i); const el = e.currentTarget; el.setPointerCapture(e.pointerId); let x = e.clientX, y = e.clientY; const go = (q) => { const dx = q.clientX - x, dy = q.clientY - y; x = q.clientX; y = q.clientY; place(id, (m) => ({ x: m.x + dx, y: m.y + dy })); }, end = () => { el.removeEventListener("pointermove", go); }; el.addEventListener("pointermove", go); el.addEventListener("pointerup", end, { once: true }); el.addEventListener("pointercancel", end, { once: true }); };
  const shown = list.filter((x) => !gone.includes(x.id)); useEffect(() => { if (list.length && !shown.length) g.closeWall(); }, [shown.length]); // eslint-disable-line
  return <section className={`wall${small ? " small" : ""}`} ref={box} aria-label={g.wall.title ? `About ${g.wall.title}` : `${g.info?.settings.botName || "Dhruv"}'s screens`} data-now={g.now}>
    {list.map((x, i) => { if (gone.includes(x.id)) return null; const s = SLOTS[i % SLOTS.length], m = moved[x.id] || { x: 0, y: 0, z: 1 }, me = i === on; return <article key={x.id} data-id={x.id} className={`win${me ? " on" : ""}${x.img ? " pic" : ""}${x.id === "main" ? " main" : ""}`} style={{ left: `${s[0]}%`, top: `${s[1]}%`, zIndex: me ? 20 : 10 - Math.min(9, i), "--r": `${me ? 0 : s[2]}deg`, "--s": (me ? Math.max(1, s[3]) : s[3]) * m.z, "--x": `${m.x}px`, "--y": `${m.y}px`, "--d": `${Math.min(i, 8) * 0.07}s` }}
      onMouseEnter={() => over(true)} onMouseLeave={() => over(false)} onPointerDown={(e) => drag(e, x.id, i)} onWheel={(e) => place(x.id, (q) => ({ z: Math.max(0.5, Math.min(2.4, q.z * (e.deltaY < 0 ? 1.08 : 0.926))) }))}>
      <header><h2>{x.title}</h2><button type="button" className="x" aria-label="Close this window" onClick={() => { over(false); drop((l) => [...l, x.id]); }}>×</button></header>
      {x.sub && <small>{x.sub}</small>}{x.kind === "clock" && <Clock />}{x.img && <img src={x.img} alt={x.text || g.wall.title} draggable="false" />}{x.text && <p>{x.text}</p>}{i === 0 && g.wall.from && <small>From {g.wall.from}</small>}</article>; })}
    <i className="hand" ref={dot} aria-hidden="true" />
  </section>;
}
