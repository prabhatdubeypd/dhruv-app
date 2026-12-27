import { useEffect, useState } from "react";
import { shell } from "./useDhruv.js";

const time = (t) => new Date(t).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const BRAINS = {
  claude: ["Claude Haiku 5.5", "https://api.anthropic.com/v1", "claude-haiku-5-5", "Quick and smart. A normal day is about 4 cents. You buy credit from Anthropic, $5 minimum."],
  groq: ["Groq, fastest", "https://api.groq.com/openai/v1", "openai/gpt-oss-120b", "Very fast, and it can hear for him too. Free for about 100 questions a day. After that a question costs about a tenth of a cent, if you add a card there."],
  gemini: ["Google Gemini", "https://generativelanguage.googleapis.com/v1beta/openai", "gemini-3.5-flash-lite", "Has a free plan with a daily limit. On the free plan, Google may use what you say to improve its products."],
};
const HELP = [["Laptop", "Open Chrome · Close Spotify · Volume 40 · Brightness down · Take a screenshot"], ["Messages", "Message Rahul that I'm late · Check my email · Email Asha saying it's ready"], ["Files", "Find my resume file · Open downloads folder · Read notes.txt"], ["Every day", "Remind me to call mom at 6 pm · Set a 5 minute timer · Good morning"], ["Work", "Ask Claude to make a landing page · Open portfolio project · What changed in portfolio react"], ["Screen", "Read my screen · Click Save · Type hello"], ["Memory", "Remember that Rahul is my brother · What did we talk about yesterday · Forget Rahul"], ["हिन्दी", "क्रोम खोलो · आवाज़ कम करो · कितने बजे हैं · राहुल को व्हाट्सएप करो कि मैं लेट हूं"]];

function Row({ children, sub, onErase }) { return <li><div><span>{children}</span>{sub && <small>{sub}</small>}</div>{onErase && <button type="button" className="x" aria-label="Erase" onClick={onErase}>×</button>}</li>; }
function Secret({ label, name, has, send, hint, ...p }) {
  const [v, set] = useState("");
  return <form className="field" onSubmit={(e) => { e.preventDefault(); if (v) { send({ type: "secret", name, value: v }); set(""); } }}><label>{label}<input type="password" autoComplete="off" value={v} placeholder={has ? "Saved and locked" : ""} onChange={(e) => set(e.target.value)} {...p} /></label><button disabled={!v}>Save</button>{has && <button type="button" onClick={() => send({ type: "secret", name, value: "" })}>Remove</button>}{hint && <small>{hint}</small>}</form>;
}
function Text({ label, k, info, send, hint, ...p }) {
  const [v, set] = useState(String(info.settings[k]));
  const num = typeof info.settings[k] === "number";
  return <form className="field" onSubmit={(e) => { e.preventDefault(); send({ type: "setting", key: k, value: num ? Number(v) : v.trim() }); }}><label>{label}<input value={v} onChange={(e) => set(e.target.value)} {...p} /></label><button disabled={v === String(info.settings[k])}>Save</button>{hint && <small>{hint}</small>}</form>;
}
function Tick({ label, k, info, send, hint }) { return <label className="tick"><input type="checkbox" checked={info.settings[k]} onChange={(e) => send({ type: "setting", key: k, value: e.target.checked })} /><span>{label}{hint && <small>{hint}</small>}</span></label>; }

function Login() { const [on, set] = useState(false); useEffect(() => { shell.login().then(set); }, []); return <label className="tick"><input type="checkbox" checked={on} onChange={(e) => shell.login(e.target.checked).then(set)} /><span>Start with Windows<small>He waits near the clock, ready for his name.</small></span></label>; }

export default function Panel({ g, tab, setTab, close }) {
  const { lists: l, info, send } = g, [p, setP] = useState({ name: "", phone: "", email: "" });
  const erase = (what, id) => () => send({ type: "erase", what, id });
  if (!l || !info) return null;
  const pick = (k) => { const b = BRAINS[k]; send({ type: "setting", key: "onlineUrl", value: b ? b[1] : "" }); send({ type: "setting", key: "onlineModel", value: b ? b[2] : "" }); };
  const cur = Object.keys(BRAINS).find((k) => BRAINS[k][1] === info.settings.onlineUrl) || "";
  return (
    <aside className="panel" aria-label="Dhruv's notebook">
      <nav>{[["help", "Say"], ["plans", "Plans"], ["memory", "Memory"], ["people", "People"], ["done", "Done"], ["settings", "Settings"]].map(([k, n]) => <button type="button" key={k} aria-pressed={tab === k} onClick={() => setTab(k)}>{n}</button>)}<button type="button" className="x" aria-label="Close" onClick={close}>×</button></nav>
      <div className="scroll">
        {tab === "help" && <><p className="lead">Say “Dhruv” or “Wake up Dhruv”, then ask. In Hindi, “उठो ध्रुव”. Say “stop” to quiet him.</p><dl>{HELP.map(([a, b]) => <div key={a}><dt>{a}</dt><dd>{b.split(" · ").map((x) => <button type="button" key={x} onClick={() => g.fill(x)}>{x}</button>)}</dd></div>)}</dl></>}
        {tab === "plans" && [["reminder", "Reminders"], ["timer", "Timers"], ["event", "Calendar"], ["todo", "To do"], ["note", "Notes"]].map(([k, n]) => { const x = l.items.filter((i) => i.kind === k); return x.length > 0 && <section key={k}><h2>{n}</h2><ul>{x.map((i) => <Row key={i.id} sub={i.due && `${time(i.due)}${i.repeat ? ", every day" : ""}`} onErase={erase("item", i.id)}>{i.text}</Row>)}</ul></section>; })}
        {tab === "plans" && !l.items.length && <p className="lead">Nothing planned. Try “Remind me to drink water in 20 minutes”.</p>}
        {tab === "memory" && <><section><h2>About you</h2>{l.facts.length ? <ul>{l.facts.map((f) => <li key={f.id}><input aria-label="Edit this fact" defaultValue={f.text} onBlur={(e) => e.target.value !== f.text && send({ type: "edit", what: "fact", id: f.id, text: e.target.value })} /><button type="button" className="x" aria-label="Erase" onClick={erase("fact", f.id)}>×</button></li>)}</ul> : <p className="lead">Nothing yet. Say “Remember that…”</p>}</section>
          <section><h2>Past talks</h2><Tick {...{ info, send }} k="saveTalk" label="Remember our talks" />{l.talk.length > 0 && <button type="button" className="line" onClick={() => confirm("Erase all past talks? This can't be undone.") && send({ type: "eraseTalk" })}>Erase all talks</button>}<ul>{l.talk.slice(0, 60).map((t) => <Row key={t.id} sub={`${t.who === "you" ? "You" : "Dhruv"}, ${time(t.at)}`} onErase={erase("talk", t.id)}>{t.text}</Row>)}</ul></section></>}
        {tab === "people" && <><form className="stack" onSubmit={(e) => { e.preventDefault(); if (p.name.trim()) { send({ type: "person", ...p }); setP({ name: "", phone: "", email: "" }); } }}><label>Name<input value={p.name} onChange={(e) => setP({ ...p, name: e.target.value })} /></label><label>WhatsApp number, with country code<input inputMode="tel" value={p.phone} onChange={(e) => setP({ ...p, phone: e.target.value })} /></label><label>Email<input type="email" value={p.email} onChange={(e) => setP({ ...p, email: e.target.value })} /></label><button disabled={!p.name.trim()}>Save person</button></form><ul>{l.people.map((c) => <Row key={c.id} sub={[c.phone && `+${c.phone}`, c.email].filter(Boolean).join(", ")} onErase={erase("person", c.id)}>{c.name}</Row>)}</ul></>}
        {tab === "done" && (l.log.length ? <ul>{l.log.map((x) => <Row key={x.id} sub={`${time(x.at)}, ${x.action.replace(/_/g, " ").toLowerCase()}`}>{x.result}</Row>)}</ul> : <p className="lead">Everything he does will be listed here.</p>)}
        {tab === "settings" && <>
          <section><h2>His name in your voice</h2>{g.teach?.left > 0 ? <><p className="teach">Say “Dhruv”. {g.teach.left} more.</p>{g.teach.note && <p className="lead">{g.teach.note}</p>}<button type="button" className="line" onClick={() => send({ type: "teach", on: false })}>Cancel</button></> : <><p className="lead">{info.settings.nameHeard.length ? "He has learned how you say his name." : "Say his name five times, the way you normally would, and he will catch it more often."} Only the spelling he heard is kept, never your voice.</p><div className="row"><button type="button" disabled={!g.mic} onClick={() => send({ type: "teach", on: true })}>{g.mic ? "Teach him my voice" : "Turn on the mic first"}</button>{info.settings.nameHeard.length > 0 && <button type="button" onClick={() => send({ type: "forgetName" })}>Start over</button>}</div></>}</section>
          <section><h2>Smart brain</h2><p className="lead">Commands never need it. Without it, questions go to the free brain on this laptop{info.local ? "" : ", which is still being set up"}.</p>
            <label className="field">Service<select value={cur} onChange={(e) => pick(e.target.value)}><option value="">None, stay free</option>{Object.entries(BRAINS).map(([k, b]) => <option key={k} value={k}>{b[0]}</option>)}</select></label>
            {cur && <><p className="lead">{BRAINS[cur][3]} Your questions are sent to that company.</p><Secret label="Your key" name="onlineKey" has={info.secrets.onlineKey} send={send} />
              <Text key={"l" + info.settings.monthlyLimit} label="Monthly limit in dollars" k="monthlyLimit" inputMode="decimal" {...{ info, send }} hint={`Used about $${info.spent.usd.toFixed(3)} this month, in ${info.spent.asks} questions. At the limit he goes back to the free brain.`} /><Tick {...{ info, send }} k="onlineReadsPrivate" label="Let it read my files, email and screen" hint="Off: those stay on this laptop." /></>}
            {cur === "groq" && <label className="tick"><input type="checkbox" checked={info.settings.hearing === "online"} onChange={(e) => send({ type: "setting", key: "hearing", value: e.target.checked ? "online" : "laptop" })} /><span>Exact hearing<small>After you say his name, your voice goes to Groq until he goes quiet. His name is always heard on this laptop.</small></span></label>}
            <Text key={"o" + info.settings.ollamaModel} label="Ollama model, if you use Ollama" k="ollamaModel" {...{ info, send }} /></section>
          <section><h2>Home</h2>{shell && <Login />}<Tick {...{ info, send }} k="subtitles" label="Subtitles" hint="Or say “show subtitles” and “hide subtitles”." /><label className="field">Voice<select value={info.settings.voice} onChange={(e) => send({ type: "setting", key: "voice", value: e.target.value })}><option value="natural">Natural</option><option value="quick">Quick, a bit robotic</option></select></label><Text key={"c" + info.settings.city} label="Your city, for weather" k="city" {...{ info, send }} /><label className="field">Browser<select value={info.settings.browser} onChange={(e) => send({ type: "setting", key: "browser", value: e.target.value })}><option value="">Windows default</option><option value="chrome">Chrome</option><option value="brave">Brave</option><option value="edge">Edge</option></select></label></section>
          <section><h2>Email</h2><p className="lead">Without this he opens Gmail with the message written, and you press Send.</p><Text key={"e" + info.settings.emailUser} label="Your email address" k="emailUser" type="email" {...{ info, send }} /><Secret label="App password" name="emailPassword" has={info.secrets.emailPassword} send={send} hint="Make one in your Google account's security page. Don't use your normal password." /></section>
          <section><h2>Your Android phone</h2><Secret label="Phone PIN" name="phonePin" has={info.secrets.phonePin} send={send} inputMode="numeric" pattern="[0-9]{4,16}" hint="Locked with your Windows account, on this laptop only. Anyone he hears saying “unlock my phone” can open it while it's connected. He tries once and stops if it's wrong." /></section>
        </>}
      </div>
    </aside>
  );
}
