/* What he is called. Anyone can give him another name, and he wakes to that one. */
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { MODELS } from "./paths.js";
import { settings, setSetting } from "./store.js";
import { nameIs, learn } from "./intents.js";
import { listenFor } from "./speech.js";
import { norm } from "./match.js";

let book;
const dictionary = () => { if (book) return book; book = new Map(); const f = join(MODELS, "sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20", "en.phone"); if (existsSync(f)) for (const l of readFileSync(f, "utf8").split(/\r?\n/)) { const [w, ...p] = l.trim().split(/\s+/); if (w && !book.has(w)) book.set(w, p.join(" ")); } return book; };
/* For names no dictionary knows, the letters are read the way Indian and English names usually sound. */
const LETTERS = [["chh", "CH"], ["sh", "SH"], ["ch", "CH"], ["th", "TH"], ["dh", "D"], ["bh", "B"], ["gh", "G"], ["kh", "K"], ["jh", "JH"], ["ph", "F"], ["ck", "K"], ["oo", "UW1"], ["ee", "IY1"], ["ai", "EY1"], ["ay", "EY1"], ["au", "AO1"], ["aa", "AA1"], ["a", "AA1"], ["e", "EH1"], ["i", "IY1"], ["o", "OW1"], ["u", "UW1"], ["b", "B"], ["c", "K"], ["d", "D"], ["f", "F"], ["g", "G"], ["h", "HH"], ["j", "JH"], ["k", "K"], ["l", "L"], ["m", "M"], ["n", "N"], ["p", "P"], ["q", "K"], ["r", "R"], ["s", "S"], ["t", "T"], ["v", "V"], ["w", "W"], ["x", "K S"], ["y", "Y"], ["z", "Z"]];
const guess = (w) => { const out = []; let s = w.replace(/(.)\1+(?=[^aeiou]|$)/g, "$1"); while (s) { const l = LETTERS.find(([k]) => s.startsWith(k)); if (l) out.push(l[1]); s = s.slice(l ? l[0].length : 1); } return out.join(" "); };
/** The name as sounds, in a few likely ways of saying it. */
export function soundsOf(name) {
  const each = norm(name).split(" ").filter(Boolean).map((w) => { const d = dictionary().get(w.toUpperCase()), g = guess(w), e = g.replace(/^UW1(?= [^AEIOU])/, "AH1").replace(/OW1 N$/, "AA0 N"); return [...new Set([d, e, g, g.replace(/ AA1$/, " AH0"), g.replace(/(?<=\S )AA1(?= \S+$)/, "AH0")].filter(Boolean))]; });
  return each.length === 1 ? each[0].slice(0, 5) : [0, 1].map((i) => each.map((v) => v[Math.min(i, v.length - 1)]).join(" ")).filter((x, i, l) => l.indexOf(x) === i);
}
const COMMON = new Set("the and you yes yeah okay hello hey stop open close call play time what who how when where why this that they there here have good nice thank thanks please sorry chrome google whatsapp youtube music volume haan nahi kya hai aap tum main mein bhai yaar suno bolo accha theek".split(" "));
/** Null when the name will work, or the reason it won't. */
export function nameProblem(name) {
  const n = norm(name), w = n.split(" ").filter(Boolean);
  if (n.replace(/ /g, "").length < 3) return "That name is too short for me to hear. Pick a longer one.";
  if (w.length > 3 || n.length > 24) return "That name is too long. Pick one or two words.";
  if (w.every((x) => COMMON.has(x))) return "You say that word all the time, so I would keep waking up. Pick another name.";
  return null;
}
export const tidy = (name) => String(name).replace(/[^\p{L}\p{M}\p{N} '-]/gu, " ").replace(/\s+/g, " ").trim().replace(/(^|\s)([a-z])/g, (_, a, b) => a + b.toUpperCase());
const use = () => { const n = settings().botName; nameIs(n); learn(settings().nameHeard); listenFor(n === "Dhruv" ? null : soundsOf(n)); };
export function rename(name) {
  const n = tidy(name), bad = nameProblem(n); if (bad) throw new Error(bad);
  if (n !== settings().botName) setSetting("nameHeard", []); // What he learned belonged to the old name.
  setSetting("botName", n); use(); return n;
}
use();
