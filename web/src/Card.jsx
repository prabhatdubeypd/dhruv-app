import { useEffect, useRef, useState } from "react";
import { shell } from "./useDhruv.js";
import { Day, Apps } from "./Board.jsx";

/** A sheet of glass with a longer answer, the day, or his apps. It comes down from the top. */
export function Card({ g, touch, close }) { const c = g.card; return <aside className="card" {...touch} aria-label={c.title}><header><h2>{c.title}</h2><button type="button" className="x" aria-label="Close" onClick={close}>×</button></header>{c.kind === "day" ? <Day list={c.items} now={g.now} /> : c.kind === "apps" ? <Apps list={c.items} send={g.send} /> : c.kind === "job" ? <ol className="steps">{c.items.map((s, i) => <li key={i} className={s.how}><i aria-hidden="true">{{ done: "✓", failed: "!", ask: "?" }[s.how] || ""}</i>{s.text}</li>)}</ol> : <p>{c.text}</p>}{c.from && <small>{c.from}</small>}</aside>; }

/** The whole screen becomes paper for a moment: draw around something, and he looks at only that part. */
export function Circle({ g }) {
  const [pts, set] = useState([]), draw = useRef(null), sent = useRef(false), end = g.endCircle;
  useEffect(() => { shell?.mouse(true); const k = (e) => { if (e.key === "Escape") end(); }, t = setTimeout(end, 40000); addEventListener("keydown", k); return () => { removeEventListener("keydown", k); clearTimeout(t); shell?.mouse(false); }; }, [end]);
  const done = async () => { const p = draw.current; draw.current = null; if (!p || sent.current) return; const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]), x = Math.max(0, Math.min(...xs)), y = Math.max(0, Math.min(...ys)), w = Math.min(innerWidth, Math.max(...xs)) - x, h = Math.min(innerHeight, Math.max(...ys)) - y; if (w < 24 || h < 16) return set([]); sent.current = true; const area = await shell.area({ x, y, width: w, height: h }); g.send({ type: "circled", area, question: g.circle.question }); };
  return <div className="paper" onPointerDown={(e) => { if (e.button) return end(); e.currentTarget.setPointerCapture(e.pointerId); draw.current = [[e.clientX, e.clientY]]; set(draw.current); }} onPointerMove={(e) => { if (!draw.current) return; draw.current = [...draw.current, [e.clientX, e.clientY]]; set(draw.current); }} onPointerUp={done} onContextMenu={(e) => { e.preventDefault(); end(); }}>
    <svg aria-hidden="true"><polyline points={pts.map((p) => p.join()).join(" ")} /></svg>{!pts.length && <p>{g.circle.question ? `Draw around what you mean by “${g.circle.question}”` : "Draw around anything on the screen"}<small>Right-click to cancel</small></p>}</div>;
}
