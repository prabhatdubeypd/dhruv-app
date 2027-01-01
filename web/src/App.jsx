import { useEffect, useRef, useState } from "react";
import { makeFace } from "./holo.js";
import { watchHands } from "./hands.js";
import { musicBeat } from "./sounds.js";
import { useDhruv, shell } from "./useDhruv.js";
import Panel from "./Panel.jsx";
import Board from "./Board.jsx";
import { Card, Circle } from "./Card.jsx";
import Welcome from "./Welcome.jsx";
import Wall from "./Wall.jsx";

/** What he heard. In the open window it can be put right, and he learns from that. */
function Heard({ text, fix }) {
  const [v, set] = useState(null);
  if (v === null) return <p className="heard">{text}{fix && <button type="button" onClick={() => set(text)}>Fix</button>}</p>;
  return <form className="heard" onSubmit={(e) => { e.preventDefault(); if (v.trim() && v.trim() !== text) fix(text, v.trim()); set(null); }}><input autoFocus aria-label="What you really said" value={v} onChange={(e) => set(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); set(null); } }} /><button>That's right</button></form>;
}
export default function App() {
  const g = useDhruv(), canvas = useRef(null), stage = useRef(null), face = useRef(null), box = useRef(null);
  const [text, setText] = useState(""), [tab, setTab] = useState(null), [mini, setMini] = useState(false), [no3d, setNo3d] = useState(false), [full, setFull] = useState(!shell), [hint, setHint] = useState(!!shell);
  const active = g.awake || !!g.card || !!g.wall || !!g.circle || g.dancing || !!g.tape || g.speaking || g.mode === "thinking" || !!g.ask || (!!shell && (!!g.note || (hint && g.mic))), shown = full || active;
  const { level, bars, sound } = g, [hello, setHello] = useState(false);
  useEffect(() => { shell?.setup().then((s) => setHello(!!s.welcome)); }, []);
  useEffect(() => { try { face.current = makeFace(canvas.current, { play: true }); Object.assign(face.current.state, { level, bars, sound }); } catch { setNo3d(true); } return () => face.current?.stop(); }, [level, bars, sound]);
  useEffect(() => { if (face.current) Object.assign(face.current.state, { awake: g.awake || g.speaking || g.dancing, mode: g.mode === "thinking" ? "thinking" : g.awake && !g.speaking ? "listening" : "idle" }); }, [g.awake, g.speaking, g.dancing, g.mode]);
  const { look, shape, motion } = g.info?.settings || {};
  useEffect(() => { if (face.current) Object.assign(face.current.state, { color: look || "gold", shape: shape || "rings", motion: motion || 0.55, clear: !!shell && !full, tall: shell && !full ? 520 : 0 }); face.current?.fit(); }, [look, shape, motion, full, level]);
  /* Over his body, the pop-up takes the mouse after a short rest, so he can be turned and zoomed. Elsewhere, clicks go to whatever is behind him. */
  useEffect(() => {
    if (!shell || full || !active) return; let mine = false, t = 0; const give = () => { clearTimeout(t); t = 0; if (mine) { mine = false; shell.mouse(false); } };
    const move = (e) => { if (g.circle || e.target.closest?.(".ask, .card, .win")) { clearTimeout(t); t = 0; mine = false; return; } const p = face.current?.spot || { x: innerWidth / 2, y: innerHeight / 2, r: 190 }, over = Math.hypot(e.clientX - p.x, e.clientY - p.y) < Math.max(50, Math.min(p.r, innerHeight * 0.36)); // Even when he is huge, the edges of the screen stay free for other clicks.
      if (over && !mine && !t) t = setTimeout(() => { t = 0; mine = true; shell.mouse(true); }, 350); else if (!over && !face.current?.held) give(); else if (mine && face.current?.held) g.send({ type: "stay" }); };
    addEventListener("mousemove", move); return () => { removeEventListener("mousemove", move); give(); };
  }, [full, active, g.send, g.circle]);
  const now = useRef(g); now.current = g;
  /* His screens. He makes himself small and steps into the corner, and comes back when they are closed. */
  const wall = useRef(null), [onWall, holdWall] = useState(false), walls = !!g.wall && !g.circle && !(tab && full);
  /* The camera follows both hands, only if it was turned on. With "Wake him with your hand" it also looks while he sleeps, a few times a second. */
  const [locked, setLocked] = useState(false), [eyes, setEyes] = useState(0); useEffect(() => shell?.onLocked(setLocked), []);
  const signs = !!g.info?.settings.handSigns, handWake = !!g.info?.settings.handWake, hands = !locked && !!g.info?.handsReady && ((signs && shown) || handWake), asked = useRef({}); asked.current = { asking: !!g.ask, up: active, play: signs && shown, handWake };
  useEffect(() => {
    if (!hands) return; let off, gone = false, stayed = 0; shell?.camera(true); g.seen(true);
    let retry = 0; const lost = () => { off = null; if (gone) return; g.seen(false); shell?.camera(false); retry = setTimeout(() => setEyes((n) => n + 1), 30000); }; // Another app may be using it. He tries again later.
    watchHands({ zoom: () => wall.current?.zoomed() || face.current?.zoom || 1, mine: () => now.current.info?.settings.mySigns || [], onRaw: (h) => now.current.study.current?.(h), mode: () => asked.current, onLost: lost, onMove: (m) => { if (m.sign === "wake") return asked.current.handWake && g.send({ type: "wake", by: "hand" }); if (m.sign === "sleep") { now.current.setDust(false); now.current.stop(); now.current.closeCard(); now.current.closeWall(); now.current.clearNote(); return g.send({ type: "rest" }); }
      if (wall.current && asked.current.play) { const w = wall.current; w.point(m.at, m.pinch); if (m.zoom) { w.zoom(m.zoom); m = { ...m, zoom: 0, pull: null, slide: null }; } if (m.turn) m = { ...m, turn: null }; if (m.sign === "next" || m.sign === "previous") { w.next(m.sign === "next" ? 1 : -1); m = { ...m, sign: "" }; } if ((m.at || m.busy) && Date.now() - stayed > 2000) { stayed = Date.now(); g.send({ type: "stay" }); } }
      const f = face.current; if (!f || !asked.current.play) return; if (m.zoom) f.zoomTo(m.zoom); if (m.pull != null) f.pullApart(m.pull); if (m.turn) f.turnBy(...m.turn); if (m.slide) f.slide(...m.slide); if (m.busy && Date.now() - stayed > 2000) { stayed = Date.now(); g.send({ type: "stay" }); } if (m.sign === "stop") g.stop(); else if (m.sign === "dust" || m.sign === "whole") g.setDust(m.sign === "dust"); else if (m.sign === "shape" || m.sign === "colour") { const [k, l] = m.sign === "shape" ? ["shape", ["rings", "globe", "cube", "face", "armour"]] : ["look", ["gold", "blue", "green", "red", "violet", "white"]]; g.send({ type: "setting", key: k, value: l[(l.indexOf(now.current.info.settings[k]) + 1) % l.length] }); } else if (m.sign === "yes" || m.sign === "no") { if (asked.current.asking) g.send({ type: "answer", yes: m.sign === "yes" }); } else if (m.sign?.startsWith("my:")) g.send({ type: "mySign", name: m.sign.slice(3) }); else if (m.sign) g.send({ type: "sign", what: m.sign }); } })
      .then((f) => { if (gone) return f(); off = f; g.send({ type: "camera", why: "" }); }).catch((e) => { if (gone) return; lost(); g.send({ type: "camera", why: `${e.name}: ${e.message}` }); if (!eyes) { g.tell(e.name === "NotAllowedError" ? "Windows is blocking the camera. Allow it in Settings, Privacy, Camera." : "I can't use the camera right now."); } });
    return () => { gone = true; clearTimeout(retry); off?.(); g.seen(false); shell?.camera(false); };
  }, [hands, eyes, g.send, g.stop, g.seen, g.tell, g.setDust]);
  useEffect(() => { if (!hands) setEyes(0); }, [hands]); useEffect(() => shell?.onNoCamera(() => { for (const key of ["handSigns", "handWake"]) g.send({ type: "setting", key, value: false }); }), [g.send]);
  /* He comes back where he was left. In the open window he always starts in the middle. */
  useEffect(() => {
    const f = face.current; if (!f) return; f.state.moved = null; if (!shown) return; const pop = shell && !full; let p = null; if (pop) try { p = JSON.parse(localStorage.getItem("place")); } catch { /* never moved */ }
    f.reset(); f.goTo({ x: 0, y: 0, size: 1, ...(p ? { ...p, size: Math.min(2.2, Math.max(0.3, p.size)) } : {}) }, true); if (pop) f.state.moved = () => { try { localStorage.setItem("place", JSON.stringify(f.place)); } catch { /* only for now, then */ } };
    return () => { f.state.moved = null; };
  }, [shown, full, level]);
  useEffect(() => { const f = face.current, p = g.place; if (!f || !p) return; const z = f.place.size, X = { left: -0.33, right: 0.33 }[p.x] ?? 0, Y = { top: -0.27, bottom: 0.24 }[p.y] ?? 0; f.goTo({ ...(p.move ? { x: X, y: Y } : {}), size: { bigger: z * 1.7, smaller: z / 1.7, normal: 1, inside: 9, tiny: 0.3 }[p.size] }); f.state.moved?.(); }, [g.place]);
  /* He moves to the laptop's music, if that was turned on and he is on the screen. */
  const dance = g.dancing || (!!g.info?.settings.dance && shown);
  useEffect(() => { if (face.current) face.current.state.dance = g.dancing; }, [g.dancing, level]);
  useEffect(() => { if (!dance) return; let m, gone = false; shell?.dance(true); musicBeat().then((x) => { if (gone) return x.stop(); m = x; if (face.current) face.current.state.tune = x.sound; }).catch(() => {});
    /* When the sound ends, so does the dance. A song may need a moment to start, and there are short gaps between songs. */
    let had = 0, hush = 0; const ear = setInterval(() => { if (!m || !now.current.dancing) { had = hush = 0; return; } if (now.current.speaking) return; if (m.loud()) { had++; hush = 0; } else if (++hush >= (had > 4 ? 12 : 60)) { had = hush = 0; now.current.send({ type: "danceOff" }); } }, 500);
    return () => { clearInterval(ear); gone = true; if (face.current) face.current.state.tune = null; m?.stop(); shell?.dance(false); }; }, [dance]);
  useEffect(() => { if (g.tab) { setTab(g.tab.name); if (!g.tab.name) return; shell?.open(); g.send({ type: "lists" }); } }, [g.tab, g.send]);
  useEffect(() => shell?.onType(() => setTimeout(() => box.current?.focus(), 80)), []);
  const { stop } = g;
  useEffect(() => { const k = (e) => { if (e.key === "Escape") { stop(); now.current.closeCard(); now.current.closeWall(); } if (e.key === "/" && !/INPUT|SELECT/.test(e.target.tagName)) { e.preventDefault(); box.current?.focus(); } }; addEventListener("keydown", k); return () => removeEventListener("keydown", k); }, [stop]);
  useEffect(() => { if (face.current) face.current.state.shown = shown; }, [shown, level]);
  useEffect(() => { const f = face.current; if (!f || !walls) return; const was = { ...f.place }, moved = f.state.moved; f.state.moved = null; f.goTo({ x: 0.41, y: 0.37, size: 0.34 }); return () => { f.goTo({ x: was.x, y: was.y, size: was.size }); f.state.moved = moved; }; }, [walls, shown, full, level]);
  const { dust, setDust, card, closeCard, closeWall, circle, speaking, awake } = g;
  useEffect(() => { if (!walls || onWall || speaking || awake || !shell || full) return; const t = setTimeout(closeWall, 20000); return () => clearTimeout(t); }, [walls, onWall, speaking, awake, full, closeWall]); useEffect(() => { if (!walls) holdWall(false); }, [walls]);
  useEffect(() => { if (face.current) face.current.state.dust = dust; }, [dust, level]); useEffect(() => { if (!shown) setDust(false); }, [shown, setDust]);
  /* On the pop-up, the glass goes away by itself a while after he has read it out. */
  const [held, hold] = useState(false); useEffect(() => { if (!card || held || speaking || awake || !shell || full) return; const t = setTimeout(closeCard, 12000); return () => clearTimeout(t); }, [card, held, speaking, awake, full, closeCard]);
  useEffect(() => { if (!card) hold(false); }, [card]); const onBoard = full && !hello && tab === "board"; useEffect(() => { if (onBoard) face.current?.goTo({ x: 0, y: 0, size: 1 }); }, [onBoard]);
  /* The background app shows him only while he is needed. */
  useEffect(() => shell?.onFull(setFull), []);
  const { send, info } = g, known = !!info;
  useEffect(() => shell?.onSettings(() => { setTab("settings"); send({ type: "lists" }); }), [send]);
  useEffect(() => { if (known) shell?.ready(!info.online); }, [known]);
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
  /* When he has finished speaking, his words go too. What he only wrote stays long enough to read. */
  const spoke = useRef(false), { said, mode, clearSaid } = g, stays = full && g.typed;
  useEffect(() => { if (speaking) { spoke.current = true; return; } if (!said || mode === "thinking" || stays) return; const t = setTimeout(() => { spoke.current = false; clearSaid(); }, spoke.current ? 1500 : Math.min(15000, 4000 + said.length * 60)); return () => clearTimeout(t); }, [said, speaking, mode, stays, clearSaid]);
  /* His words stay off the screen unless the user asked for subtitles, or typed instead of speaking. */
  const subs = !!info?.settings.subtitles || (full && g.typed) || g.forced;
  const bot = info?.settings.botName || "Dhruv";
  const { subSize, subPlace, guest } = info?.settings || {};
  const status = !g.on ? "Offline" : g.tape === "type" ? "Typing what you say. Say “stop dictation”" : g.tape ? "Writing notes. Say “stop the notes”" : g.dancing && !g.speaking && g.mode !== "thinking" ? "Dancing. Say “stop dancing”" : g.speaking ? "Speaking" : g.mode === "thinking" ? "Thinking" : g.awake ? "Listening" : g.mic ? `Say “${bot}”` : "Microphone is off";
  return (
    <main className={`app${g.awake ? " awake" : ""}${full ? "" : " pop"}${shown ? "" : " away"}${g.mode === "thinking" ? " thinking" : ""}${onBoard ? " on-board" : tab && !hello ? " open" : ""}${circle ? " drawing" : ""}${walls ? " walls" : ""}${hello && full ? " hi" : ""}${subSize && subSize !== "normal" ? ` sub-${subSize}` : ""}${subPlace === "top" ? " sub-top" : ""}`}>
      <div className="stage" ref={stage}><canvas ref={canvas} aria-label={`${bot}: an orb of light`} role="img" /></div>
      {no3d && <p className="flat">This browser can't show 3D, but Dhruv still works.</p>}
      <header>
        <h1>{bot}</h1>
        <ul className="lights" aria-label="What is on">{[["Mic", g.mic], ["Camera", g.lights.camera], ["Screen", g.lights.screen], ...(guest ? [["Guest mode", true]] : [])].map(([n, on]) => <li key={n} className={on ? "on" : ""}>{n} {on ? "on" : "off"}</li>)}</ul>
        <div className="tools">{"documentPictureInPicture" in window && !shell && !no3d && !mini && <button type="button" onClick={() => float().catch(() => {})}>Mini</button>}<button type="button" aria-pressed={onBoard} onClick={() => setTab(onBoard ? null : "board")}>Dashboard</button><button type="button" aria-pressed={!!tab && !onBoard} onClick={() => { setTab(tab && !onBoard ? null : "help"); g.send({ type: "lists" }); }}>Notebook</button>{shell && <button type="button" onClick={() => { setTab(null); shell.close(); }}>Hide</button>}</div>
      </header>
      <section className="talk" hidden={hello && full}>
        <div aria-live="polite" className="words">{(subs || full) && g.heard && <Heard key={g.heard} text={g.heard} fix={full && !guest ? g.fix : null} />}{subs && g.said && !g.ask && <p className="said">{g.said}</p>}</div>
        {g.ask && <div className="ask" {...touch} role="alertdialog" aria-label={`${bot} needs your yes`}><p>{g.ask}</p><div><button type="button" className="yes" onClick={() => g.send({ type: "answer", yes: true })}>Yes</button><button type="button" onClick={() => g.send({ type: "answer", yes: false })}>No</button></div></div>}
        {g.tape && !full && <p className="note">{status}</p>}
        {g.note && <p className="note">{g.note}</p>}
        <form className="bar" onSubmit={(e) => { e.preventDefault(); if (text.trim()) { g.say(text.trim()); setText(""); } }}>
          <button type="button" className={`mic${g.mic ? " on" : ""}`} aria-pressed={g.mic} onClick={g.mic ? g.micOff : g.micOn}>{g.mic ? "Mute" : "Start mic"}</button>
          <input ref={box} value={text} onChange={(e) => setText(e.target.value)} placeholder="Or type to him" aria-label={`Type to ${bot}`} />
          {g.tape ? <button type="button" onClick={() => g.send({ type: "tapeOff" })}>Finish</button> : g.speaking || g.mode === "thinking" || g.ask ? <button type="button" onClick={g.stop}>Stop</button> : <button disabled={!text.trim()}>Send</button>}
        </form>
        <p className="status">{status}</p>
      </section>
      {hello && full && <Welcome g={g} done={() => setHello(false)} />}
      {onBoard && info && <Board g={{ ...g, fill: (x) => { setText(x); box.current?.focus(); } }} settings={() => { setTab("settings"); g.send({ type: "lists" }); }} />}
      {card && !circle && <Card g={g} close={closeCard} touch={shell && !full ? { onMouseEnter: () => { hold(true); shell.mouse(true); }, onMouseLeave: () => { hold(false); shell.mouse(false); } } : {}} />}
      {walls && !hello && !(tab && full) && <Wall g={{ ...g, full, hold: holdWall }} hand={wall} small={full} />}
      {circle && !full && <Circle g={g} />}
      {tab && !onBoard && !hello && <Panel g={{ ...g, fill: (x) => { setText(x); box.current?.focus(); } }} tab={tab} setTab={setTab} close={() => setTab(null)} />}
    </main>
  );
}
