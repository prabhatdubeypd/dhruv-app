import { useEffect, useRef, useState } from "react";
import { makeFace } from "./holo.js";
import { useDhruv, shell } from "./useDhruv.js";
import Panel from "./Panel.jsx";
import Welcome from "./Welcome.jsx";

export default function App() {
  const g = useDhruv(), canvas = useRef(null), stage = useRef(null), face = useRef(null), box = useRef(null);
  const [text, setText] = useState(""), [tab, setTab] = useState(null), [mini, setMini] = useState(false), [no3d, setNo3d] = useState(false), [full, setFull] = useState(!shell), [hint, setHint] = useState(!!shell);
  const active = g.awake || g.speaking || g.mode === "thinking" || !!g.ask || (!!shell && (!!g.note || (hint && g.mic))), shown = full || active;
  const { level } = g, [hello, setHello] = useState(false);
  useEffect(() => { shell?.setup().then((s) => setHello(!!s.welcome)); }, []);
  useEffect(() => { try { face.current = makeFace(canvas.current); face.current.state.level = level; } catch { setNo3d(true); } return () => face.current?.stop(); }, [level]);
  useEffect(() => { if (face.current) Object.assign(face.current.state, { awake: g.awake || g.speaking, mode: g.mode === "thinking" ? "thinking" : g.awake && !g.speaking ? "listening" : "idle" }); }, [g.awake, g.speaking, g.mode]);
  const { stop } = g;
  useEffect(() => { const k = (e) => { if (e.key === "Escape") stop(); if (e.key === "/" && !/INPUT|SELECT/.test(e.target.tagName)) { e.preventDefault(); box.current?.focus(); } }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [stop]);
  useEffect(() => { if (face.current) face.current.state.shown = shown; }, [shown, level]);
  /* The background app shows him only while he is needed. */
  useEffect(() => shell?.onFull(setFull), []);
  const { send, info } = g, known = !!info;
  useEffect(() => shell?.onSettings(() => { setTab("settings"); send({ type: "lists" }); }), [send]);
  useEffect(() => { if (known) shell?.ready(!info.secrets.onlineKey); }, [known]);
  useEffect(() => { shell?.active(active); }, [active, full]);
  useEffect(() => { if (!hint || !g.mic) return; const t = setTimeout(() => setHint(false), 6000); return () => clearTimeout(t); }, [hint, g.mic]);
  const { note, clearNote } = g;
  useEffect(() => { if (!shell || full || !note) return; const t = setTimeout(clearNote, 9000); return () => clearTimeout(t); }, [note, full, clearNote]);
  const touch = shell && !full ? { onMouseEnter: () => shell.mouse(true), onMouseLeave: () => shell.mouse(false) } : {};
  useEffect(() => { if (!g.ask) shell?.mouse(false); }, [g.ask]);
  async function float() {
    const w = await documentPictureInPicture.requestWindow({ width: 260, height: 300 });
    w.document.body.style.cssText = "margin:0;background:#05090c;overflow:hidden"; const c = canvas.current;
    w.document.body.append(c); c.style.cssText = "width:100vw;height:100vh;display:block"; face.current.moveTo(w); setMini(true);
    w.addEventListener("pagehide", () => { c.style.cssText = ""; stage.current.prepend(c); face.current.moveTo(window); setMini(false); });
  }
  /* His words stay off the screen unless the user asked for subtitles, or typed instead of speaking. */
  const subs = !!info?.settings.subtitles || (full && g.typed);
  const bot = info?.settings.botName || "Dhruv";
  const status = !g.on ? "Offline" : g.speaking ? "Speaking" : g.mode === "thinking" ? "Thinking" : g.awake ? "Listening" : g.mic ? `Say “${bot}”` : "Microphone is off";
  return (
    <main className={`app${g.awake ? " awake" : ""}${full ? "" : " pop"}${shown ? "" : " away"}${g.mode === "thinking" ? " thinking" : ""}${tab && !hello ? " open" : ""}${hello && full ? " hi" : ""}`}>
      <div className="stage" ref={stage}><canvas ref={canvas} aria-label="Dhruv: an orb of light" role="img" /></div>
      {no3d && <p className="flat">This browser can't show 3D, but Dhruv still works.</p>}
      <header>
        <h1>{bot}</h1>
        <ul className="lights" aria-label="What is on">{[["Mic", g.mic], ["Screen", g.lights.screen]].map(([n, on]) => <li key={n} className={on ? "on" : ""}>{n} {on ? "on" : "off"}</li>)}</ul>
        <div className="tools">{"documentPictureInPicture" in window && !shell && !no3d && !mini && <button type="button" onClick={() => float().catch(() => {})}>Mini</button>}<button type="button" onClick={() => { setTab(tab ? null : "help"); if (!tab) g.send({ type: "lists" }); }}>{tab ? "Close" : "Notebook"}</button>{shell && <button type="button" onClick={() => { setTab(null); shell.close(); }}>Hide</button>}</div>
      </header>
      <section className="talk" hidden={hello && full}>
        <div aria-live="polite" className="words">{subs && g.heard && <p className="heard">{g.heard}</p>}{subs && g.said && !g.ask && <p className="said">{g.said}</p>}</div>
        {g.ask && <div className="ask" {...touch} role="alertdialog" aria-label="Dhruv needs your yes"><p>{g.ask}</p><div><button type="button" className="yes" onClick={() => g.send({ type: "answer", yes: true })}>Yes</button><button type="button" onClick={() => g.send({ type: "answer", yes: false })}>No</button></div></div>}
        {g.note && <p className="note">{g.note}</p>}
        <form className="bar" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { g.say(text.trim()); setText(""); } }}>
          <button type="button" className={`mic${g.mic ? " on" : ""}`} aria-pressed={g.mic} onClick={g.mic ? g.micOff : g.micOn}>{g.mic ? "Mute" : "Start mic"}</button>
          <input ref={box} value={text} onChange={(e) => setText(e.target.value)} placeholder="Or type to him" aria-label="Type to Dhruv" />
          {g.speaking || g.mode === "thinking" || g.ask ? <button type="button" onClick={g.stop}>Stop</button> : <button disabled={!text.trim()}>Send</button>}
        </form>
        <p className="status">{status}</p>
      </section>
      {hello && full && <Welcome g={g} done={() => setHello(false)} />}
      {tab && !hello && <Panel g={{ ...g, fill: (x) => { setText(x); box.current?.focus(); } }} tab={tab} setTab={setTab} close={() => setTab(null)} />}
    </main>
  );
}
