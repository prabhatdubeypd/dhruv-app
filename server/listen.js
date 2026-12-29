/* Taking turns, the way people do: he waits until you finish, goes quiet when you start, and carries on if you only said "hmm". */
import { wake, called, onlyName, lookalike, maybeHindi, nameLike, commands, isStop, isSleep, isYes, isNo, noNoise, unfinished, trailing, joined, trimmed, phantom, isHmm, sounds, nameFrom } from "./intents.js";
import { langOf } from "./hindi.js";
import { LONG } from "./rules.js";
import { makeClaps, makeWhistle } from "./clap.js";

/* How long he waits after you stop, in milliseconds. `settle` counts from your last sound. */
export const WAIT = { settle: 1150, trailing: 2600, unfinished: 4000 };
const FREE = { test: (t) => /send|remind|email|note|todo|search|write|type|event|job|ask_|routine_add/.test(t) || LONG.test(t) }; // These end in the user's own words, so more may follow.
/** Whispers and far voices are brought up to a normal level before the ears hear them. */
export function louder(f) { let top = 0; for (const x of f) { const a = Math.abs(x); if (a > top) top = a; } if (top > 0.25 || top < 0.0015) return f; const g = Math.min(14, 0.5 / top); return f.map((x) => x * g); }
/** Turns up a quiet room a little at a time, so a far voice still counts as talk. */
export function makeGain() { let peak = 0.05; return (f) => { let top = 0; for (const x of f) top = Math.max(top, Math.abs(x)); peak = Math.max(top, peak * 0.99, 0.002); const g = peak < 0.04 ? Math.min(6, 0.04 / peak) : 1; return g > 1.05 ? f.map((x) => x * g) : f; }; }
const letters = (t) => (t.match(/\p{L}/gu) || []).length;

export function makeListener({ send, agent, makeCutter, hear, hearHindi, hearQuick = async () => null, plain = () => false, named, hearOnline, aloud, hushVoice, greet, bye, lesson, onName, tape = () => null, onTape = async () => {}, isMe = () => true, moving = () => false, fix = (t) => t, clapOn = () => true, whistleOn = () => true, soundIs = () => null, why = () => {}, now = Date.now, wait = WAIT }) {
  let awake = false, sleepAt = 0, speaking = false, naming = false, teaching = () => false, saying = "";
  let half = null, last = null, waiting = 0, run = 0, low = false, cut = false, sorry = false, deaf = 0, queue = Promise.resolve(), busy = Promise.resolve();
  const stay = (ms = 14000) => { if (!awake) send({ type: "awake", on: true }); awake = true; sleepAt = Math.max(now() + ms, 0); };
  const rest = () => { if (awake) send({ type: "awake", on: false }); awake = naming = false; };
  const duck = (on) => { if (low !== on) { low = on; send({ type: "duck", on }); } };
  const cutter = makeCutter?.(); // He stays closed until the words are surely for him.
  /** Two claps or a whistle: he wakes, or goes back to sleep. The sound itself is not a request, so it is not listened to. */
  const signal = (on, what, kind) => (sound, sure) => { if (!on() || teaching() || !(soundIs(sound, kind) ?? sure)) return; deaf = now() + 700; if (awake || speaking) { drop(); if (speaking) hushVoice(); if (agent.waiting || agent.thinking) agent.halt(); rest(); } else { why(what); greet(); } };
  const gain = makeGain(), claps = makeClaps(signal(clapOn, "two claps", "clap")), whistle = makeWhistle(signal(whistleOn, "a whistle", "whistle"));
  const drop = () => { if (half) { clearTimeout(half.timer); half = null; } };
  const hush = () => { drop(); agent.halt(); };

  /** Hands the finished sentence over. Actions run one after another, but a thought he is still having makes room at once. */
  function go(text, sure = true) {
    if (!sure && !sorry && !agent.waiting && !commands(text)) { sorry = true; send({ type: "heard", text }); stay(); return aloud("Sorry, I didn't catch that. Say it again?", true); }
    sorry = false; send({ type: "heard", text }); stay(); last = { text, at: now() }; hushVoice();
    if (agent.thinking) agent.forget();
    busy = busy.then(() => agent.handle(text)).catch((e) => console.error("answer:", e.message)).then(() => { if (awake) stay(agent.waiting ? 60000 : 14000); });
  }
  const finish = () => { if (!half) return; if (cutter?.talking || waiting) { half.timer = setTimeout(finish, 200); return; } const h = half; half = null; go(trimmed(h.text) || h.text, h.sure); };
  /** Decides whether the sentence is over. A clear command is done at once. */
  const reply = (t) => (agent.answers ? agent.answers(t) : isYes(t) || isNo(t));
  function settle(text, sure, at) {
    const alone = commands(text);
    if (half) { clearTimeout(half.timer); text = joined(half.text, text); sure &&= half.sure; half = null; }
    else if (agent.thinking && last && now() - last.at < 9000 && !alone) { text = joined(last.text, text); agent.forget(); }
    const cmd = commands(text), more = !agent.waiting && unfinished(text), hang = !agent.waiting && !cmd && trailing(text);
    if (agent.waiting || (cmd && !more && !cmd.some((c) => FREE.test(c.tool)))) return go(text, sure);
    const ms = more ? wait.unfinished : hang ? wait.trailing : Math.max(0, wait.settle - (now() - at));
    half = { text, sure, timer: setTimeout(finish, ms) }; stay();
    if (more || hang) send({ type: "heard", text: `${text.replace(/[\s.]+$/, "")}…` });
  }

  let wrongName = { n: 0, at: 0 };
  async function heard(samples, o) {
    if (samples.length < 16000 * 0.25) return;
    if (teaching()) return lesson(samples);
    samples = louder(samples);
    if (tape()) return onTape(samples);
    if (!isMe(samples)) return; // Someone else, or the TV.
    const wasAwake = awake, over = o.over && !o.cut; // `over`: a short word said while he was talking.
    const byName = !wasAwake && !over && named(samples); // His name was heard as a sound.
    if (byName && samples.length < 20000) { const q = await hearQuick(samples), other = lookalike(q); if (onlyName(q, !other) || onlyName(await hearHindi(samples), !other)) { why("his name"); return greet(); } if (other) return; } // Only his name. The words must agree, because "true" and "Drew" sound close.
    // The laptop listens first. A plain command, "hmm" or his own echo never needs the online ears, which are limited each day.
    let first = wasAwake && samples.length < 16000 * 5 ? await hearQuick(samples) : null, hindi = false;
    if (first === null && wasAwake && samples.length < 16000 * 5) { const h = await hearHindi(samples); if (h && (plain(h) || isStop(h) || (agent.waiting && reply(h)))) { first = h; hindi = true; } }
    if (first && o.over && (isStop(first) || (!agent.waiting && isHmm(first)) || sounds(first, saying))) { if (isStop(first)) { hush(); agent.callOff?.(); stay(8000); } return; }
    const clear = first && !half && (plain(first) || isStop(first) || isSleep(first) || (agent.waiting && reply(first)));
    const out = clear ? { text: first, sure: true } : first === "" || !wasAwake ? null : await hearOnline(samples); // Faint noise, and everything before he is called, stay with the laptop's own ears. The exact ones are limited each day.
    let { text, lang, sure = true } = out ? { text: out.text, lang: hindi ? "hi" : "", sure: out.sure } : await hear(samples);
    if (!text && !out && !sure && wasAwake && !over && !sorry) { sorry = true; stay(); return aloud("Sorry, I didn't catch that. Say it again?", true); }
    text = noNoise(text);
    if (!text || /^[\s([♪*]/.test(text) || phantom(text)) return;
    text = fix(text);
    if (moving() && !wasAwake && commands(text)?.[0].tool === "dance") return hush(); // "Stop dancing" needs no name.
    if (isStop(text)) { if (moving() && !wasAwake) return hush(); if (o.over || speaking || wasAwake) { hush(); agent.callOff?.(); stay(8000); } return; }
    let again = null, w = wake(text) || (byName ? called(text) : null);
    if (byName && !w && samples.length < 16000 * 8 && (wrongName.n < 2 || now() - wrongName.at > 18e5)) { const o2 = again = await hearOnline(samples), t = o2?.text && fix(o2.text), x = t && (wake(t) || called(t)); if (x) { w = x; text = t; sure = o2.sure; } } // He heard his name as a sound, but wrote something else. The exact ears may look twice in half an hour.
    if (byName) wrongName = w ? { n: 0, at: 0 } : { n: wrongName.n + 1, at: now() };
    if (over) {
      // His own voice can reach the microphone, and "hmm" only means go on.
      if (sounds(text, saying) || (isHmm(text) && !agent.waiting)) return;
      if (!wasAwake && !w) return;
      if (!w && !commands(text) && !(agent.waiting && reply(text)) && text.trim().split(/\s+/).length < 2) return;
      hushVoice();
    }
    if (!w && !wasAwake && lang === "en" && maybeHindi(text)) { const h = await hearHindi(samples), x = h && wake(h); if (x) { w = x; text = h; lang = "hi"; } }
    if (!wasAwake) {
      if (!w) return; // Not for him: the words are dropped here, never saved or sent.
      why(byName ? "his name in a sentence" : "his name in the words"); stay();
      if (!w.rest) return greet(lang === "hi" ? text : "");
      const better = out || again || (await hearOnline(samples)); // He was called with a request: hear the request exactly.
      text = (better?.text && (wake(better.text)?.rest || better.text)) || w.rest; if (better?.text) { lang = ""; sure = better.sure; }
    } else if (w) { if (!w.rest) return greet(lang === "hi" ? text : ""); text = w.rest; }
    if (naming) { naming = false; const n = nameFrom(text); if (n === "") { stay(); return aloud("No problem. You can tell me any time.", true); } if (n) { stay(); return onName(n); } }
    // A clear command is done at once. Anything longer in English is heard again, carefully.
    if (lang === "en" && !agent.waiting && !commands(text) && !isSleep(text)) { const again = (await hear(samples, true)).text; text = wake(again)?.rest || again || text; }
    if (letters(text) < 3 && !agent.waiting) return;
    if (isSleep(text) && !agent.waiting) { drop(); agent.lang = langOf(text, agent.lang); bye(); return rest(); }
    if (agent.waiting && !reply(text) && text.split(" ").length < 2) return agent.unclear?.();
    settle(text, sure, o.at);
  }

  return {
    push(f) {
      if (!cutter) return;
      claps.push(f); whistle.push(f);
      const out = cutter.push(gain(f));
      if (cutter.talking && (speaking || run)) {
        if (speaking) run += f.length / 16;
        if (speaking && run >= 200) duck(true); // He lowers his voice as soon as you start, and listens.
        // Still talking though he is nearly silent: it is a person, not his own echo.
        if (speaking && run >= 1000 && !cut && awake) { cut = true; hushVoice(); }
      }
      const o = { over: run > 0, cut, at: now() - 450 };
      if (out.length || !cutter.talking) { run = 0; cut = false; }
      if (!out.length && !cutter.talking && !waiting) duck(false);
      for (const s of out) { if ((waiting > 2 && !tape()) || now() < deaf) continue; waiting++; queue = queue.then(() => heard(s, o)).catch((e) => console.error("hearing:", e.message)).finally(() => { waiting--; if (!waiting) duck(false); }); }
    },
    set speaking(on) { speaking = on; if (!on) { duck(false); if (awake) stay(agent.waiting || naming ? 60000 : 14000); } }, get speaking() { return speaking; },
    /** You are talking, or he is still working out what you said. His answer waits. */
    get holding() { return awake && !speaking && (!!cutter?.talking || waiting > 0 || !!half); },
    get awake() { return awake; }, get ready() { return !!cutter; }, get talking() { return !!cutter?.talking; },
    set saying(t) { saying = t; }, set teaching(f) { teaching = f; },
    askName() { naming = true; stay(60000); },
    /** Sent away by a hand sign. */
    away() { drop(); if (speaking) hushVoice(); if (agent.waiting || agent.thinking) agent.halt(); rest(); },
    stay, rest, hush, drop, reset: () => cutter?.reset(), tick() { if (awake && now() > sleepAt && !speaking && !cutter?.talking && !half && !waiting) rest(); },
    idle: () => queue.then(() => busy),
  };
}
