import { useEffect, useState } from "react";
import { shell } from "./useDhruv.js";

const mb = (n) => Math.round(n / 1e6);
/** The first minute: his ears and voice arrive, then he learns the user's name. */
export default function Welcome({ g, done }) {
  const [s, set] = useState({ state: "getting" }), [name, setName] = useState(""), [bot, setBot] = useState("Dhruv"), [login, setLogin] = useState(true);
  useEffect(() => { shell.setup().then(set); return shell.onSetup(set); }, []);
  const ready = s.state === "ready" && g.info?.ears, pc = s.total ? Math.min(100, Math.round((s.got / s.total) * 100)) : 0;
  const go = (e) => { e.preventDefault(); shell.login(login); shell.welcomed(); if (!g.mic) g.micOn(); if (bot.trim() && bot.trim() !== "Dhruv") g.send({ type: "rename", name: bot }); if (name.trim()) g.send({ type: "callMe", name: name.trim(), say: true }); else g.send({ type: "askName" }); done(); };
  return (
    <form className="welcome" onSubmit={go}>
      <h2>Hello, I’m Dhruv</h2>
      {s.state === "failed" ? <><p role="alert">{s.error}. Check your internet, then try again. It carries on where it stopped.</p><button type="button" onClick={() => shell.retry()}>Try again</button></>
        : !ready ? <><p>Getting my ears and voice. This happens once, and then I work on your own laptop.</p><progress max="100" value={pc} aria-label="Download" /><small>{s.total && s.got >= s.total ? "Unpacking. About a minute more." : s.total ? `${mb(s.got)} of ${mb(s.total)} MB` : "Starting…"}</small></>
        : <><label>What should I call you?<input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} /><small>Any name you like. Leave it empty and I’ll ask you out loud.</small></label>
          <label>What do you want to call me?<input value={bot} onChange={(e) => setBot(e.target.value)} maxLength={24} /><small>Keep Dhruv, or give me any name.</small></label>
          <label className="tick"><input type="checkbox" checked={login} onChange={(e) => setLogin(e.target.checked)} /><span>Greet me when the laptop starts</span></label>
          <p>Then just say “{bot.trim() || "Dhruv"}”, in English or Hindi, clap twice, or whistle. I use the microphone to listen for my name, and drop everything else.</p><button className="yes">Start</button></>}
    </form>
  );
}
