/* Finding the app, person or file someone meant, in English or Hindi spelling. */
const V = { "अ": "a", "आ": "a", "इ": "i", "ई": "i", "उ": "u", "ऊ": "u", "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au", "ऑ": "o", "ऍ": "e", "ऋ": "ri" };
const M = { "ा": "a", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e", "ृ": "ri", "्": "", "ं": "n", "ँ": "n", "ः": "", "़": "" };
const C = { "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "n", "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "n", "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n", "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n", "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m", "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh", "ष": "sh", "स": "s", "ह": "h" };
// Hindi sometimes comes back in Urdu letters.
const U = Object.fromEntries("آa اa بb پp تt ٹt ثs جj چch حh خkh دd ڈd ذz رr ڑr زz ژz سs شsh صs ضz طt ظz عa غg فf قk کk كk گg لl مm نn ںn وo ہh هh ھh ءy ئy یi يi ےe".split(" ").map((x) => [x[0], x.slice(1)]));
export function latin(t) {
  const s = t.normalize("NFD").replace(/[\u200b-\u200f\u0610-\u061a\u064b-\u065f]/g, "").replace(/[\u0600-\u06ff]/g, (c) => U[c] ?? c);
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (C[c]) { let j = i + 1; if (s[j] === "़") j++; out += C[c] + (s[j] && "ंँः".includes(s[j]) ? "a" : s[j] && s[j] in M ? "" : /[\u0900-\u097F]/.test(s[j] || "") ? "a" : ""); }
    else if (c in M) out += M[c]; else if (c in V) out += V[c];
    else if (c >= "०" && c <= "९") out += c.charCodeAt(0) - 0x966; else out += c;
  }
  return out;
}
export const norm = (t) => latin(String(t)).toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
/** The sound of a word without its vowels: "chrome" and "क्रोम" are both krm. */
export const sound = (t) => norm(t).split(" ").map((w) => w.replace(/ph/g, "f").replace(/chr/g, "kr").replace(/ch/g, "c").replace(/ck|[kq]/g, "k").replace(/c(?=[aour])/g, "k").replace(/sh/g, "s").replace(/z/g, "j").replace(/v/g, "w").replace(/x/g, "ks").replace(/(?<=.)[aeiouyh]/g, "").replace(/(.)\1+/g, "$1")).join("");
export function lev(a, b) {
  let p = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] !== b[j - 1])); p = c; }
  return p[b.length];
}
export function score(want, name) {
  const a = norm(want), b = norm(name);
  if (!a || !b) return 0;
  if (a === b) return 1;
  const aw = a.split(" "), bw = b.split(" ");
  if (aw.every((w) => bw.includes(w))) return 0.9 - Math.min(0.15, (bw.length - aw.length) * 0.03);
  if (a.length > 2 && (b.startsWith(a) || b.replace(/ /g, "") === a.replace(/ /g, ""))) return 0.85;
  const near = 1 - lev(a, b) / Math.max(a.length, b.length);
  const sa = sound(want), sb = sound(name);
  if (sa.length > 1 && sa === sb) return Math.max(0.8, near);
  return near * 0.9;
}
export function best(want, list, name = (x) => x, min = 0.7) {
  let top = null, s = min;
  for (const x of list) { const v = score(want, name(x)); if (v > s || (v === s && !top)) { top = x; s = v; } }
  return top;
}
