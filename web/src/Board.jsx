import { useEffect, useMemo, useRef, useState } from "react";

/* The dashboard. In the middle, a map of everything he knows and can reach. Beside it: him, his switches, and the day. */
const HUE = { memory: "#3987e5", people: "#d95926", plans: "#199e70", work: "#c98500", projects: "#d55181", files: "#008300", apps: "#9085e9", talks: "#8a8f94", skills: "#5a6b75" };
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const seed = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296; };
/** A place in space for every point: each kind has its own cloud, and the same thing always lands in the same place. */
export function layout(groups, nodes) {
  const hubs = new Map(), at = new Map(); groups.forEach((g, i) => { const y = groups.length > 1 ? 0.62 - (1.24 * i) / (groups.length - 1) : 0, a = i * 2.39996, r = Math.sqrt(1 - y * y); hubs.set(g.id, [Math.cos(a) * r * 1.12, y * 1.05, Math.sin(a) * r * 1.12]); });
  for (const n of nodes) { const h = hubs.get(n.g); if (!h) continue; const r = seed(n.g + n.text), size = 0.16 + 0.05 * Math.cbrt(groups.find((g) => g.id === n.g).n), z = r() * 2 - 1, a = r() * Math.PI * 2, q = Math.sqrt(1 - z * z), d = size * (0.45 + 0.75 * r()); at.set(n.id, [h[0] + Math.cos(a) * q * d, h[1] + z * d, h[2] + Math.sin(a) * q * d]); }
  return { hubs, at };
}
function Map3({ data, only, hits, picked, pick }) {
  const box = useRef(null), now = useRef({}), [tip, setTip] = useState(null); now.current = { only, hits, picked };
  const place = useMemo(() => layout(data.groups, data.nodes), [data]);
  useEffect(() => {
    const c = box.current, x = c.getContext("2d"), v = { a: 0.4, b: -0.12, z: 1, toZ: 1, px: 0, py: 0, sp: 0.06 }; let W = 0, H = 0, id = 0, last = 0, drag = null, over = null, seen = [], grown = calm ? 1 : 0;
    const fit = () => { const d = Math.min(devicePixelRatio || 1, 2); W = c.clientWidth; H = c.clientHeight; c.width = W * d; c.height = H * d; x.setTransform(d, 0, 0, d, 0, 0); }, ro = new ResizeObserver(fit); ro.observe(c); fit();
    const by = new Map(data.nodes.map((n) => [n.id, n])), near = new Map(); for (const [a, b] of data.links) { near.set(a, [...(near.get(a) || []), b]); near.set(b, [...(near.get(b) || []), a]); }
    const draw = (t) => {
      id = requestAnimationFrame(draw); if (t - last < 24) return; const dt = Math.min(0.1, (t - last) / 1000); last = t; const o = now.current; grown = Math.min(1, grown + dt * 0.9); v.z += (v.toZ - v.z) * 0.18; if (!drag && !over && !calm && !o.picked) v.a += dt * v.sp;
      const ca = Math.cos(v.a), sa = Math.sin(v.a), cb = Math.cos(v.b), sb = Math.sin(v.b), R = Math.min(W * 0.8, H) * 0.39 * v.z, ease = 1 - (1 - grown) ** 3;
      const to = (p) => { const X = p[0] * ease, Y = p[1] * ease, Z = p[2] * ease, x1 = X * ca + Z * sa, z1 = Z * ca - X * sa, y1 = Y * cb - z1 * sb, z2 = z1 * cb + Y * sb, k = 3.4 / (3.4 - z2); return [W / 2 + v.px + x1 * R * k, H / 2 + v.py - y1 * R * k, k, z2]; };
      x.clearRect(0, 0, W, H); const mid = to([0, 0, 0]), hub = new Map([...place.hubs].map(([g, p]) => [g, to(p)])), pt = new Map([...place.at].map(([i, p]) => [i, to(p)])), dim = (n) => (o.only && n.g !== o.only) || (o.hits && !o.hits.has(n.id));
      const act = o.picked || over, close = act ? new Set([act, ...(near.get(act) || [])]) : null;
      x.lineWidth = 1; for (const g of data.groups) { const h = hub.get(g.id); x.globalAlpha = o.only && o.only !== g.id ? 0.05 : 0.3; x.strokeStyle = HUE[g.id]; x.beginPath(); x.moveTo(mid[0], mid[1]); x.lineTo(h[0], h[1]); x.stroke(); x.globalAlpha = o.only && o.only !== g.id ? 0.03 : 0.17; x.beginPath(); for (const n of data.nodes) if (n.g === g.id && !(o.hits && !o.hits.has(n.id))) { const p = pt.get(n.id); x.moveTo(h[0], h[1]); x.lineTo(p[0], p[1]); } x.stroke(); }
      for (const [a, b] of data.links) { const p = pt.get(a), q = pt.get(b), hot = act && (a === act || b === act); if (!p || !q) continue; x.globalAlpha = hot ? 0.9 : o.only || o.hits ? 0.06 : 0.22; x.strokeStyle = hot ? "#ffe9b0" : "#d8b26a"; x.beginPath(); x.moveTo(p[0], p[1]); x.quadraticCurveTo((p[0] + q[0]) / 2 + (mid[0] - (p[0] + q[0]) / 2) * 0.3, (p[1] + q[1]) / 2 + (mid[1] - (p[1] + q[1]) / 2) * 0.3, q[0], q[1]); x.stroke(); }
      seen = []; for (const n of [...data.nodes].sort((a, b) => pt.get(a.id)[3] - pt.get(b.id)[3])) { const p = pt.get(n.id), off = dim(n) || (close && !close.has(n.id)), r = (n.g === "skills" ? 2.3 : 3.6) * p[2] * Math.sqrt(v.z) * (n.id === act ? 1.7 : 1); x.globalAlpha = off ? 0.12 : Math.max(0.35, Math.min(1, 0.62 + p[3] * 0.4)); x.fillStyle = "#05090c"; x.beginPath(); x.arc(p[0], p[1], r + 1.5, 0, 7); x.fill(); x.fillStyle = HUE[n.g]; x.beginPath(); x.arc(p[0], p[1], r, 0, 7); x.fill(); if (!dim(n)) seen.push([p[0], p[1], r, n.id]); }
      const g = x.createRadialGradient(mid[0], mid[1], 0, mid[0], mid[1], 26); g.addColorStop(0, "#ffe9b0"); g.addColorStop(0.25, "#ffa412cc"); g.addColorStop(1, "#ffa41200"); x.globalAlpha = 1; x.fillStyle = g; x.beginPath(); x.arc(mid[0], mid[1], 26, 0, 7); x.fill();
      x.font = "600 12px Bahnschrift, 'Segoe UI', sans-serif"; x.textAlign = "center"; const put = (t, X, Y, a = 1) => { x.globalAlpha = a; x.lineWidth = 3; x.strokeStyle = "#05090c"; x.strokeText(t, X, Y); x.fillStyle = "#e6f1f5"; x.fillText(t, X, Y); };
      const used = []; for (const s of [...data.groups].sort((a, b) => hub.get(b.id)[3] - hub.get(a.id)[3])) { const h = hub.get(s.id); let Y = h[1] - 6; while (used.some((u) => Math.abs(u[0] - h[0]) < 110 && Math.abs(u[1] - Y) < 15)) Y -= 15; used.push([h[0], Y]); put(s.name, h[0], Y, o.only && o.only !== s.id ? 0.2 : Math.max(0.45, Math.min(1, 0.75 + h[3] * 0.35))); }
      const name = (i) => { const p = pt.get(i), t = by.get(i).text.slice(0, 34), w = x.measureText(t).width; if (used.some((u) => Math.abs(u[0] - p[0]) < ((u[2] || 60) + w) / 2 + 6 && Math.abs(u[1] - p[1] + 9) < 14)) return; used.push([p[0], p[1] - 9, w]); put(t, p[0], p[1] - 9); };
      x.font = "12px Bahnschrift, 'Segoe UI', 'Nirmala UI', sans-serif"; if (close && close.size > 1) for (const i of close) if (i !== act && by.has(i)) name(i); if (o.hits && o.hits.size < 13) for (const i of o.hits) if (i !== act && by.has(i)) name(i);
      if (o.picked && by.has(o.picked)) { const p = pt.get(o.picked); put(by.get(o.picked).text.slice(0, 44), p[0], p[1] - 12); }
    };
    id = requestAnimationFrame(draw);
    const find = (e) => { const b = c.getBoundingClientRect(), X = e.clientX - b.x, Y = e.clientY - b.y; let best = null, d = 13; for (const s of seen) { const q = Math.hypot(s[0] - X, s[1] - Y) - s[2]; if (q <= d) { d = q; best = s[3]; } } return [best, X, Y]; };
    const down = (e) => { c.setPointerCapture(e.pointerId); drag = [e.clientX, e.clientY, 0]; }, move = (e) => { if (drag) { const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; if (e.buttons === 2 || e.shiftKey) { v.px += dx; v.py += dy; } else { v.a += dx * 0.006; v.b = Math.max(-1.2, Math.min(1.2, v.b + dy * 0.005)); } drag = [e.clientX, e.clientY, drag[2] + Math.abs(dx) + Math.abs(dy)]; setTip(null); return; } const [n, X, Y] = find(e); over = n; c.style.cursor = n ? "pointer" : "grab"; setTip(n ? { n: by.get(n), X, Y, right: X > W - 260 } : null); };
    const up = (e) => { if (drag && drag[2] < 5) pick(find(e)[0]); drag = null; }, out = () => { over = null; setTip(null); }, wheel = (e) => { e.preventDefault(); v.toZ = Math.max(0.5, Math.min(7, v.toZ * Math.exp(-e.deltaY * 0.0014))); }, menu = (e) => e.preventDefault(), reset = () => { v.toZ = 1; v.px = v.py = 0; };
    c.addEventListener("pointerdown", down); c.addEventListener("pointermove", move); c.addEventListener("pointerup", up); c.addEventListener("pointerleave", out); c.addEventListener("wheel", wheel, { passive: false }); c.addEventListener("contextmenu", menu); c.addEventListener("dblclick", reset);
    return () => { cancelAnimationFrame(id); ro.disconnect(); for (const [k, h] of [["pointerdown", down], ["pointermove", move], ["pointerup", up], ["pointerleave", out], ["wheel", wheel], ["contextmenu", menu], ["dblclick", reset]]) c.removeEventListener(k, h); };
  }, [data, place, pick]);
  return <div className="map"><canvas ref={box} role="img" aria-label={`A map of ${data.nodes.length} things he knows. The list beside it has the same names.`} />{tip && <p className="tip" style={{ top: tip.Y + 14, ...(tip.right ? { right: `calc(100% - ${tip.X - 8}px)` } : { left: tip.X + 12 }) }}><b>{tip.n.text}</b>{tip.n.sub && <small>{tip.n.sub}</small>}</p>}</div>;
}
const clock = (t) => new Date(t).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }), same = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
function Switch({ on, set, name, sub, off }) { return <button type="button" className="switch" role="switch" aria-checked={on} disabled={off} onClick={() => set(!on)}><span>{name}{sub && <small>{sub}</small>}</span><i /></button>; }
export function Day({ list, now }) { return <ul className="day">{list.map((e, i) => <li key={i} className={`${now && now.includes(e.text) ? "said" : ""}${!e.day && e.end < Date.now() ? " past" : ""}`}><time>{e.day ? "All day" : clock(e.at)}</time><span>{e.text}{e.where && <small>{e.where}</small>}</span></li>)}</ul>; }
export function Apps({ list, send }) { return <div className="apps">{list.map((a) => <Switch key={a.id} on={a.on} name={a.name} sub={!a.on ? "He won't use it" : a.miss || a.what} set={(v) => send({ type: "text", text: `turn ${v ? "on" : "off"} ${a.id === "home" ? "smart home" : a.id} access` })} />)}</div>; }

const SHAPES = [["rings", "Rings"], ["globe", "Globe"], ["cube", "Cube"], ["face", "Face"], ["armour", "Armour"], ["light", "Light"]];
export default function Board({ g, settings }) {
  const { board: d, info, send } = g, s = info.settings, [only, setOnly] = useState(""), [q, setQ] = useState(""), [picked, setPicked] = useState(null), [side, setSide] = useState("day"), set = (key, value) => send({ type: "setting", key, value });
  useEffect(() => { if (!g.on) return; send({ type: "board" }); const t = setInterval(() => document.hidden || send({ type: "board" }), 12e4); return () => clearInterval(t); }, [send, g.on, info.settings.off, info.settings.guest, info.settings.sites]);
  /* The map is drawn again only when something in it changed, so it doesn't jump. */
  const kept = useRef(null), key = d && JSON.stringify([d.nodes, d.links]); if (d && kept.current?.key !== key) kept.current = { key, data: { groups: d.groups, nodes: d.nodes, links: d.links } }; const data = kept.current?.data;
  const word = q.trim().toLowerCase(), hits = useMemo(() => (word && data ? new Set(data.nodes.filter((n) => `${n.text} ${n.sub || ""}`.toLowerCase().includes(word)).map((n) => n.id)) : null), [word, data]);
  if (!d) return <section className="board wait"><p className="lead">{g.on ? "Looking at everything…" : "Connecting to him again…"}</p></section>;
  if (d.guest) return <section className="board wait"><p className="lead">Guest mode is on, so the dashboard is hidden.</p></section>;
  const n = data.nodes.find((x) => x.id === picked), list = hits || only ? data.nodes.filter((x) => (!only || x.g === only) && (!hits || hits.has(x.id))).slice(0, 80) : null, today = d.today.filter((e) => same(e.at, Date.now()) || (e.day && e.at <= Date.now())), next = d.today.filter((e) => !today.includes(e)), online = s.brain !== "local" && info.online;
  return (
    <section className="board" aria-label="Dashboard">
      <Map3 data={data} only={only} hits={hits} picked={picked} pick={setPicked} />
      <div className="find">
        <input type="search" value={q} onChange={(e) => { setQ(e.target.value); setOnly(""); }} placeholder="Find anything" aria-label="Find anything he knows" onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); setQ(""); } }} />
        <ul className="legend">{data.groups.map((x) => <li key={x.id}><button type="button" aria-pressed={only === x.id} onClick={() => { setOnly(only === x.id ? "" : x.id); setPicked(null); }}><i style={{ background: HUE[x.id] }} />{x.name}<b>{x.n}</b></button></li>)}</ul>
        {list && <ul className="names">{list.length ? list.map((x) => <li key={x.id}><button type="button" aria-pressed={picked === x.id} onClick={() => setPicked(x.id)}>{x.text}</button></li>) : <li className="lead">Nothing with that name.</li>}</ul>}
      </div>
      {n && <div className="point"><b>{n.text}</b><small>{[data.groups.find((x) => x.id === n.g)?.name, n.sub].filter(Boolean).join(" · ")}</small><div className="row">{n.can && <button type="button" className="yes" onClick={() => (n.g === "people" ? g.fill(`Message ${n.text} that `) : send({ type: "openPoint", id: n.id }))}>{n.can}</button>}{n.g === "talks" && <button type="button" onClick={() => g.fill(n.text)}>Ask it again</button>}{n.g === "projects" && <button type="button" onClick={() => g.say(`what changed in ${n.text} project`)}>What changed</button>}<button type="button" onClick={() => setPicked(null)}>Close</button></div></div>}
      <div className="side">
        <p className="brain"><i className={online ? "on" : ""} />{info.brain.name}<small>{online ? "Online brain" : info.brain.where === "laptop" ? "On this laptop, free" : ""}{online && d.spent ? `, $${d.spent.usd.toFixed(2)} this month` : ""}</small></p>
        <div className="shapes" role="group" aria-label="His shape">{SHAPES.map(([k, t]) => <button type="button" key={k} aria-pressed={s.shape === k && !g.dust} onClick={() => { g.setDust(false); set("shape", k); }}>{t}</button>)}<button type="button" aria-pressed={g.dust} onClick={() => g.setDust(!g.dust)}>Dust</button></div>
        <nav>{[["day", "Today"], ["work", "Work"], ["apps", "Apps"], ["switch", "Switches"]].map(([k, t]) => <button type="button" key={k} aria-pressed={side === k} onClick={() => setSide(k)}>{t}</button>)}</nav>
        <div className="pane">
          {side === "day" && <>{d.calendarNote && <p className="note">{d.calendarNote}.</p>}{today.length ? <Day list={today} now={g.now} /> : <p className="lead">Nothing planned today.</p>}{next.length > 0 && <><h2>Tomorrow</h2><Day list={next} now={g.now} /></>}<div className="row"><button type="button" onClick={() => g.say("what's on my calendar today")}>Read it to me</button>{!info.secrets.calendarUrl && <button type="button" onClick={settings}>Add my calendar</button>}</div></>}
          {side === "work" && <><h2>Clients due next</h2>{d.work.length ? <ul className="plain">{d.work.map((c, i) => <li key={i}><span>{c.name}<small>{c.work}</small></span><small className={c.due < Date.now() - 864e5 ? "late" : ""}>{c.due < Date.now() - 864e5 ? "Late, " : ""}{new Date(c.due).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</small></li>)}</ul> : <p className="lead">No client has a date. Say “New client Asha, website, 20,000 rupees, due Friday”.</p>}<h2>Projects not saved in Git</h2>{!g.unsaved ? <p className="lead">Checking…</p> : g.unsaved.length ? <ul className="plain">{g.unsaved.map((p) => <li key={p.name}><span>{p.name}</span><small>{[p.files && `${p.files} changed`, p.ahead && `${p.ahead} to push`].filter(Boolean).join(", ")}</small></li>)}</ul> : <p className="lead">Everything is saved.</p>}</>}
          {side === "apps" && <Apps list={d.apps} send={send} />}
          {side === "switch" && <div className="apps">
            <Switch name="Cloud brain" sub={s.brain === "local" ? "Off. He thinks and hears on this laptop only" : info.online ? "On. Questions may go to your AI service" : "Allowed, but no key yet"} on={s.brain !== "local"} set={(v) => g.say(v ? "go online" : "go offline")} />
            <Switch name="Eyes" sub="Looks at your screen, only when you ask" on={!s.off.includes("screen")} set={(v) => g.say(`turn ${v ? "on" : "off"} screen access`)} />
            <Switch name="Hands" sub="Camera follows your hands while he is on the screen" on={s.handSigns} set={(v) => set("handSigns", v)} />
            <Switch name="Hand wake" sub="Fist, then open: he comes. The camera stays on" on={s.handWake} set={(v) => set("handWake", v)} />
            <Switch name="Rhythm" sub="Moves to music" on={s.dance} set={(v) => set("dance", v)} />
            <Switch name="Only my voice" sub={info.knowsVoice ? "Ignores other people and the TV" : "Teach him your voice in Settings first"} off={!info.knowsVoice} on={s.onlyMe} set={(v) => set("onlyMe", v)} />
            <Switch name="Subtitles" sub="Shows his words" on={s.subtitles} set={(v) => set("subtitles", v)} />
            {d.left?.length > 0 && <><h2>Free questions left today</h2><ul className="plain">{d.left.map((x) => <li key={x.name}><span>{x.name}</span><small>{x.left} of {x.all}</small></li>)}</ul></>}</div>}
        </div>
      </div>
    </section>
  );
}
