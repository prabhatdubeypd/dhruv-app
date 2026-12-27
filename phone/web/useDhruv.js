import { useCallback, useEffect, useRef, useState } from "react";
import { call, now } from "./native.js";
import { connect, earsLang } from "./server.js";

const HELP = [["Phone", "Open YouTube · Volume 40 · Turn on the torch · Take a screenshot · Go home"], ["Messages", "WhatsApp Rahul that I'm late · Call Mummy · Call Rahul on WhatsApp · Check my email"], ["Files", "Find my resume file · Open downloads folder · Read notes.txt"], ["Every day", "Remind me to call mom at 6 pm · Set a 5 minute timer · Take me to the railway station"], ["Screen", "Read my screen · Click Save · Type hello · Scroll down"], ["Memory", "Remember that Rahul is my brother · What did we talk about yesterday · Forget Rahul"], ["हिन्दी", "यूट्यूब खोलो · आवाज़ कम करो · कितने बजे हैं · मम्मी को कॉल करो"]];
/** What the laptop's background app does for his window, done by the phone app. */
export const shell = {
  phone: true, help: HELP, ears: earsLang, phoneSetup: () => call("setup"),
  setup: async () => ({ welcome: false }), onSettings: () => () => {}, ready() {}, mouse() {}, login: async () => false,
  onFull(f) { window.__full = f; call("place"); return () => { window.__full = null; }; },
  active: (on) => call("active", { on }).catch(() => {}), close: () => call("close"),
};
export function useDhruv() {
  const [s, set] = useState({ on: true, awake: false, mode: "idle", said: "", heard: "", ask: null, info: null, lists: null, mic: now("mic") === true, speaking: false, lights: {}, note: "", typed: false });
  const up = useCallback((x) => set((o) => ({ ...o, ...(typeof x === "function" ? x(o) : x) })), []), line = useRef(null), loud = useRef(0);
  const send = useCallback((m) => line.current?.(m), []), level = useCallback(() => loud.current, []);
  useEffect(() => {
    window.__level = (x) => { loud.current = x; }; window.__mic = (mic) => up({ mic });
    line.current = connect((m) => {
      if (m.type === "hello") up({ info: m });
      else if (m.type === "lists") up((o) => ({ lists: m, info: o.info && { ...o.info, spent: m.spent } }));
      else if (m.type === "awake") up({ awake: m.on, ...(m.on ? {} : { heard: "", said: "", mode: "idle" }) });
      else if (m.type === "speaking") up({ speaking: m.on });
      else if (m.type === "state") up({ mode: m.state });
      else if (m.type === "heard") up({ heard: m.text, said: "", typed: false });
      else if (m.type === "say") up({ said: m.text, mode: "idle" });
      else if (m.type === "ask") up({ ask: m.ask });
      else if (m.type === "light") up((o) => ({ lights: { ...o.lights, [m.what]: m.on } }));
      else if (m.type === "error") up({ note: m.text });
    });
  }, [up]);
  const say = useCallback((text) => { up({ heard: text, said: "", note: "", typed: true }); send({ type: "text", text }); }, [send, up]);
  const stop = useCallback(() => { send({ type: "stop" }); up({ ask: null, mode: "idle" }); }, [send, up]);
  const micOn = useCallback(() => call("mic", { on: true }), []), micOff = useCallback(() => call("mic", { on: false }), []), clearNote = useCallback(() => up({ note: "" }), [up]);
  return { ...s, send, say, stop, micOn, micOff, level, clearNote };
}
