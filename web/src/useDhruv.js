import { useCallback, useEffect, useRef, useState } from "react";
import { openMic, micNow, oneMic, passOver, forgive, pickMic, choose, findChosen, useSpeaker } from "./mic.js";
import { listenTo } from "./rhythm.js";
import { playSound, stopSound, lowerSound } from "./sounds.js";

export const shell = window.dhruvApp;
const KEY = document.querySelector('meta[name="dhruv-key"]').content;
/** The line to Dhruv on this laptop: words, microphone and voice. */
export function useDhruv() {
  const [s, set] = useState({ on: false, awake: false, mode: "idle", said: "", heard: "", ask: null, info: null, lists: null, mic: false, speaking: false, lights: {}, note: "", typed: false, tape: "", health: null, tab: null, place: null, board: null, unsaved: null, card: null, circle: null, dust: false, now: "", dancing: false, forced: false, wall: null });
  const up = useCallback((x) => set((o) => ({ ...o, ...(typeof x === "function" ? x(o) : x) })), []);
  const ws = useRef(null), mic = useRef(null), out = useRef(null);
  const send = useCallback((m) => { if (ws.current?.readyState === 1) ws.current.send(m instanceof ArrayBuffer ? m : JSON.stringify(m)); }, []);

  const audio = useCallback(() => {
    if (out.current) return out.current;
    // A warm, close voice: a little body below, the sharp edge taken off above, a trace of room, and no hard peaks.
    const c = new AudioContext(), a = c.createAnalyser(), inn = c.createGain(), low = c.createBiquadFilter(), ess = c.createBiquadFilter(), top = c.createBiquadFilter(), comp = c.createDynamicsCompressor(), room = c.createConvolver(), wet = c.createGain(), end = c.createGain();
    low.type = "lowshelf"; low.frequency.value = 190; low.gain.value = 2.5; ess.type = "peaking"; ess.frequency.value = 3600; ess.Q.value = 0.8; ess.gain.value = -4.5; top.type = "lowpass"; top.frequency.value = 7200; top.Q.value = 0.5;
    comp.threshold.value = -22; comp.ratio.value = 2.2; comp.knee.value = 24; comp.attack.value = 0.012; comp.release.value = 0.2; wet.gain.value = 0.1; end.gain.value = 0.75; a.fftSize = 512;
    const n = Math.floor(c.sampleRate * 0.5), ir = c.createBuffer(2, n, c.sampleRate); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let y = 0; for (let i = 0; i < n; i++) { y += 0.18 * (Math.random() * 2 - 1 - y); d[i] = y * (1 - i / n) ** 4; } } room.buffer = ir;
    inn.connect(low); low.connect(ess); ess.connect(top); top.connect(comp); top.connect(room); room.connect(wet); comp.connect(end); wet.connect(end); end.connect(a); a.connect(c.destination); useSpeaker(c);
    return (out.current = { c, a, inn, next: 0, live: new Set(), done: true, buf: new Uint8Array(512) });
  }, []);
  const word = useRef("");
  const speaking = useCallback((on) => { up((o) => (o.speaking === on ? {} : { speaking: on, ...(on ? {} : { now: "" }) })); send({ type: "speaking", on }); }, [send, up]);
  const quiet = useCallback(() => { const o = out.current; if (!o) return; o.live.forEach((n) => { n.onended = null; n.stop(); }); o.inn.gain.setValueAtTime(1, o.c.currentTime + 0.05); o.live.clear(); o.next = 0; o.done = true; speaking(false); }, [speaking]);
  const play = useCallback((b) => {
    const o = audio(), rate = new DataView(b).getUint32(0, true), pcm = new Int16Array(b.slice(4)), buf = o.c.createBuffer(1, pcm.length || 1, rate), d = buf.getChannelData(0);
    for (let i = 0, e = Math.min(300, pcm.length / 2); i < pcm.length; i++) d[i] = (pcm[i] / 32768) * Math.min(1, i / e, (pcm.length - 1 - i) / e); // Soft edges, so there are no clicks.
    o.c.resume();
    const n = o.c.createBufferSource(); n.buffer = buf; n.playbackRate.value = 0.95; n.connect(o.inn);
    const at = Math.max(o.c.currentTime + 0.03, o.next); n.start(at); { const t = word.current; word.current = ""; setTimeout(() => o.live.has(n) && up({ now: t }), (at - o.c.currentTime) * 1000); } o.next = at + buf.duration / 0.95 + 0.09;
    if (!o.live.size) speaking(true);
    o.live.add(n); o.done = false;
    n.onended = () => { o.live.delete(n); if (!o.live.size && o.done) speaking(false); else if (!o.live.size) setTimeout(() => { if (!o.live.size) speaking(false); }, 1500); };
  }, [audio, speaking, up]);
  const level = useCallback(() => { const o = out.current; if (!o || !o.live.size) return 0; o.a.getByteTimeDomainData(o.buf); let m = 0; for (const v of o.buf) m += ((v - 128) / 128) ** 2; return Math.min(1, Math.sqrt(m / o.buf.length) * 5.5); }, []);

  /** How loud each part of his voice is, low to high, for the way he moves. */
  const sound = useCallback(() => { const o = out.current; if (!o) return null; if (!o.hear) { o.b = o.c.createAnalyser(); o.a.connect(o.b); o.hear = listenTo(o.b); } return o.hear(); }, []);
  const bars = useCallback(() => { const o = out.current; if (!o || !o.live.size) return null; o.freq ??= new Uint8Array(o.a.frequencyBinCount); o.a.getByteFrequencyData(o.freq); return Array.from({ length: 32 }, (_, i) => { const at = 1 + i * 1.6, v = (o.freq[Math.floor(at)] + o.freq[Math.ceil(at)]) / 510; return Math.max(0, Math.min(1, (v - 0.32) * 1.9)); }); }, []);

  /** A soft rising note, so you know he heard you before he speaks. */
  const chime = useCallback(() => { const o = audio(), t = o.c.currentTime; o.c.resume(); const soft = o.c.createBiquadFilter(); soft.type = "lowpass"; soft.frequency.value = 1400; soft.connect(o.c.destination); for (const [f, at, v] of [[294, 0, 0.035], [440, 0.09, 0.03], [587, 0.18, 0.018]]) { const n = o.c.createOscillator(), g = o.c.createGain(); n.frequency.value = f; g.gain.setValueAtTime(0, t + at); g.gain.linearRampToValueAtTime(v, t + at + 0.09); g.gain.setTargetAtTime(0, t + at + 0.12, 0.22); n.connect(g); g.connect(soft); n.start(t + at); n.stop(t + at + 1.4); } }, [audio]);

  const study = useRef(null), stopNow = useRef(() => {}), again = useRef(null), flow = useRef(0);
  const micOff = useCallback(() => { mic.current?.off(); send({ type: "mic", on: false }); up({ mic: false }); }, [send, up]);
  const micOn = useCallback(async () => {
    mic.current ??= oneMic(async () => {
      const { stream, now } = await openMic();
      try {
        const c = new AudioContext({ sampleRate: 16000 }); await c.audioWorklet.addModule("/mic.js");
        const n = new AudioWorkletNode(c, "mic"); flow.current = Date.now(); n.port.onmessage = (e) => { flow.current = Date.now(); again.current?.send(e.data); }; c.createMediaStreamSource(stream).connect(n);
        stream.getTracks()[0].onended = () => { again.current?.off(); setTimeout(() => again.current?.on(), 1200); }; // Earphones pulled out: carry on with the next microphone.
        return { stream, c, n, now };
      } catch (e) { stream.getTracks().forEach((t) => t.stop()); throw e; }
    }, (m) => { m.n.port.onmessage = null; m.stream.getTracks().forEach((t) => t.stop()); m.c.close(); });
    if (mic.current.now) return;
    try {
      await mic.current.on(); if (!mic.current.now) return;
      audio().c.resume();
      try { localStorage.setItem("mic", "1"); } catch { /* he asks again next time */ }
      up({ mic: true, note: "" });
    } catch (e) { up({ note: e.name === "NotAllowedError" ? shell ? "Windows is blocking the microphone. Allow it for desktop apps in Settings, Privacy, Microphone." : "The microphone is blocked. Click the icon in the address bar to allow it, or type to me." : "I can't find a microphone. You can type to me." }); }
  }, [audio, up]);

  useEffect(() => {
    let dead = false, timer;
    const open = () => {
      const w = new WebSocket(`ws://${location.host}/?key=${KEY}`); w.binaryType = "arraybuffer"; ws.current = w;
      w.onopen = () => up({ on: true, note: "", moved: false });
      w.onclose = (e) => { if (dead || ws.current !== w) return; quiet(); shell?.control?.({ on: false }); up((o) => ({ on: false, awake: false, dancing: false, ask: null, lights: {}, note: o.moved ? o.note : "Dhruv isn't running. Start him again from the desktop." })); if (w.moved) { if (shell) timer = setTimeout(take, 2000); } else if (e) timer = setTimeout(() => (location.protocol === "http:" ? fetch("/", { signal: AbortSignal.timeout(4000) }).then((r) => r.ok && location.reload()).catch(open) : open()), 2500); };
      w.onmessage = ({ data }) => {
        if (data instanceof ArrayBuffer) return play(data);
        const m = JSON.parse(data);
        if (m.type === "hello") up({ info: m });
        else if (m.type === "lists") up((o) => ({ lists: m, info: o.info && { ...o.info, spent: m.spent } }));
        else if (m.type === "awake") { if (m.on) chime(); lowerSound(m.on); up({ awake: m.on, ...(m.on ? {} : { heard: "", said: "", mode: "idle" }) }); }
        else if (m.type === "teach") up({ teach: m });
        else if (m.type === "health") up({ health: m.list });
        else if (m.type === "place") up({ place: m });
        else if (m.type === "piece") word.current = m.text;
        else if (m.type === "board") up({ board: m });
        else if (m.type === "unsaved") up({ unsaved: m.list });
        else if (m.type === "card") up({ card: { ...m.card, id: Date.now() } });
        else if (m.type === "wall") up({ wall: m.wall && { ...m.wall, id: Date.now() } });
        else if (m.type === "wallAdd") up((o) => ({ wall: o.wall && { ...o.wall, list: m.item.top ? [o.wall.list[0], m.item, ...o.wall.list.slice(1)] : [...o.wall.list, m.item] } }));
        else if (m.type === "control") shell?.control?.(m);
        else if (m.type === "circle") { if (shell?.area) { shell.close(); up({ circle: { question: m.question }, card: null }); } else up({ note: "This works in the Dhruv app, not in a browser." }); }
        else if (m.type === "captured") { shell?.area(null); up({ circle: null }); }
        else if (m.type === "unseen") shell?.unseen?.(m.on);
        else if (m.type === "dust") up({ dust: m.on });
        else if (m.type === "shut") up({ tab: { name: null, at: Date.now() } });
        else if (m.type === "dance") up({ dancing: m.on });
        else if (m.type === "tape") up({ tape: m.on });
        else if (m.type === "quietly") up({ forced: true }); // Quiet hours: he shows his words instead.
        else if (m.type === "open") up({ tab: { name: m.tab, at: Date.now() } });
        else if (m.type === "noise") { if (!m.sound || m.sound === "stop") stopSound(); else playSound(audio().c, m.sound, m.minutes); }
        else if (m.type === "nextMic") { const t = mic.current?.now?.stream.getAudioTracks()[0]; if (t) navigator.mediaDevices.enumerateDevices().then((l) => { if (findChosen(l, "audioinput")) return; passOver(t.label.replace(/^(?:Default|Communications) - /, "")); if (pickMic(l)) { micOff(); micOn(); } }).catch(() => {}); }
        else if (m.type === "state") up({ mode: m.state });
        else if (m.type === "heard") up({ heard: m.text, said: "", typed: false, forced: false });
        else if (m.type === "say") up({ said: m.text, mode: "idle" });
        else if (m.type === "ask") up({ ask: m.ask });
        else if (m.type === "said") { if (out.current) { out.current.done = true; if (!out.current.live.size) speaking(false); } }
        else if (m.type === "quiet") quiet();
        else if (m.type === "duck") { const o = out.current; if (o) { o.inn.gain.cancelScheduledValues(0); o.inn.gain.setTargetAtTime(m.on ? 0.08 : 1, o.c.currentTime, 0.04); } } // You started talking, so he drops his voice.
        else if (m.type === "light") up((o) => ({ lights: { ...o.lights, [m.what]: m.on } }));
        else if (m.type === "moved") { w.moved = true; micOff(); up({ note: "Dhruv is open in another window.", moved: true }); }
        else if (m.type === "error") { up({ note: m.text }); }
      };
    };
    /* Another window took the line. His own app always takes it back; a browser page does when you come back to it. Without this he stayed Offline until a restart. */
    const take = () => { if (dead || ws.current?.readyState < 2) return; clearTimeout(timer); open(); };
    addEventListener("focus", take); open();
    return () => { dead = true; removeEventListener("focus", take); clearTimeout(timer); ws.current?.close(); };
  }, [audio, chime, micOff, micOn, play, quiet, speaking, up]);
  useEffect(() => { let was; try { was = localStorage.getItem("mic"); } catch { /* first visit */ } if (s.on && was && !mic.current?.now) navigator.permissions?.query({ name: "microphone" }).then((p) => p.state === "granted" && micOn()).catch(() => {}); }, [s.on, micOn]);
  /* In the background app: listen from the start, and obey the tray. */
  useEffect(() => { if (shell && s.on) shell.setup().then((x) => x.welcome || micOn()); }, [s.on, micOn]); // Before the welcome is finished, the microphone stays off.
  again.current = { on: micOn, off: micOff, send };
  /* The line to a microphone can die without a word, for example when Bluetooth earphones connect. No sound for a while means: open it again. */
  useEffect(() => { let tries = 0; const t = setInterval(() => { const m = mic.current?.now; if (!m) return; const quiet = Date.now() - flow.current; if (quiet < 3000) { tries = 0; return; } if (quiet < 6000 * Math.min(10, 1 + tries)) return; tries++; micOff(); micOn(); }, 2000); return () => clearInterval(t); }, [micOn, micOff]);
  /* Earphones came or went: move to the microphone Windows now uses. */
  useEffect(() => { const md = navigator.mediaDevices; if (!md?.addEventListener) return; let t, outs = null; const plugged = async () => { const l = (await md.enumerateDevices().catch(() => [])).filter((d) => d.kind === "audiooutput" && !["default", "communications"].includes(d.deviceId)).map((d) => d.label); if (outs && l.some((x) => !outs.includes(x))) send({ type: "plugged" }); outs = l; }; plugged(); const look = () => { clearTimeout(t); t = setTimeout(async () => { plugged(); forgive(); useSpeaker(out.current?.c); const m = mic.current?.now; if (!m) return; const now = micNow(await md.enumerateDevices().catch(() => [])); if (now && now !== m.now && mic.current.now === m) { micOff(); micOn(); } }, 1200); }; md.addEventListener("devicechange", look); return () => { clearTimeout(t); md.removeEventListener("devicechange", look); }; }, [micOn, micOff, send]);
  useEffect(() => { shell?.mic(s.mic); }, [s.mic]);
  useEffect(() => { if (!shell) return; const off = [shell.onMic((on) => (on ? micOn() : micOff())), shell.onWake(() => { micOn(); send({ type: "wake" }); }), shell.onHalt?.(() => stopNow.current()) || (() => {}), shell.onAgain(() => { if (mic.current?.now) { micOff(); micOn(); } })]; /* The laptop woke up: its old sound line may be dead. */ return () => off.forEach((f) => f()); }, [micOn, micOff, send]);
  /** Chosen in Settings: move over at once. */
  const useDevice = useCallback(async (kind, d) => { choose(kind, d); if (kind === "audiooutput") { await useSpeaker(audio().c); chime(); } else if (mic.current?.now) { micOff(); micOn(); } }, [audio, chime, micOff, micOn]);
  const clearNote = useCallback(() => up({ note: "" }), [up]), clearSaid = useCallback(() => up({ said: "", heard: "", forced: false }), [up]);
  const endCircle = useCallback(() => up({ circle: null }), [up]), closeCard = useCallback(() => up({ card: null }), [up]), closeWall = useCallback(() => up({ wall: null }), [up]), setDust = useCallback((dust) => up({ dust }), [up]);
  const tell = useCallback((note) => up({ note }), [up]), seen = useCallback((on) => up((o) => ({ lights: { ...o.lights, camera: on } })), [up]);
  const say = useCallback((text) => { audio().c.resume(); up({ heard: text, said: "", note: "", typed: true }); send({ type: "text", text }); }, [audio, send, up]);
  const stop = useCallback(() => { quiet(); send({ type: "stop" }); up({ ask: null, mode: "idle" }); }, [quiet, send, up]);
  stopNow.current = stop;
  const fix = useCallback((was, now) => { up({ heard: now, said: "", typed: true }); send({ type: "fix", was, now }); }, [send, up]);
  return { ...s, study, useDevice, fix, send, say, stop, micOn, micOff, level, bars, sound, clearNote, clearSaid, tell, seen, endCircle, closeCard, closeWall, setDust };
}
