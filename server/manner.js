/* How he talks: not the same words every time, and the user's title now and then, the way a person would. */
import { settings } from "./store.js";

export const dice = { roll: Math.random };
const pick = (l) => l[Math.floor(dice.roll() * l.length)];
/** "Master Prabhat, Sir" as a list. The first one is used most. */
export const titles = () => settings().callMe.split(",").map((x) => x.trim()).filter(Boolean);
export const splitTitles = (t) => String(t).split(/\s*(?:,|\/|\bor\b|\band\b|\bsometimes\b|\bkabhi(?: kabhi)?\b|\bya\b|\baur\b|(?<=\s)(?:या|और|कभी कभी|कभी)(?=\s))\s*/i).map((x) => x.replace(/\b(?:kind of|please|only|also|just|too)\b/gi, "").trim()).filter(Boolean).slice(0, 4);
const title = () => { const l = titles(); return !l.length ? "" : l.length === 1 || dice.roll() < 0.6 ? l[0] : l[1 + Math.floor(dice.roll() * (l.length - 1))]; };
let since = 9;
/** Adds the title to a short line, about every third time and never twice in a row. */
export function addressed(line, often = 0.4) {
  const t = line.trim(); since++;
  if (!titles().length || since < 2 || dice.roll() > often || t.length > 70 || !/^[^.!?।]+[.!?।]$/.test(t) || titles().some((x) => t.toLowerCase().includes(x.toLowerCase()))) return line;
  since = 0; const n = title(); return `${t.slice(0, -1)}, ${/^(?:sir|madam|ma'am|boss)$/i.test(n) ? n.toLowerCase() : n}${t.at(-1)}`;
}
/* The plain line first. A gap ($1) is the app, song or thing he is talking about. */
const WAYS = [
  [/^Opening (.+)\.$/, ["Opening $1.", "Sure, opening $1.", "$1, coming up.", "On it. Opening $1."], ["$1 खोल रहा हूँ।", "ठीक है, $1 खोल दिया।", "जी, $1 खुल रहा है।", "लीजिए, $1।"]],
  [/^Playing something popular\.$/, ["Playing something popular.", "Sure, here's a good one.", "Let me put on something nice."], ["कुछ बढ़िया सुनाता हूँ।", "ठीक है, ये सुनिए।", "लीजिए, एक अच्छा गाना।"]],
  [/^Playing (.+)\.$/, ["Playing $1.", "Sure, here's $1.", "Good choice. Playing $1."], ["$1 चला रहा हूँ।", "ठीक है, $1 लगा दिया।", "अच्छी पसंद है। $1 चला रहा हूँ।"]],
  [/^Done\.$/, ["Done.", "All done.", "There you go.", "That's done."], ["हो गया।", "लीजिए, हो गया।", "कर दिया।", "जी, हो गया।"]],
  [/^Okay, I won't\.$/, ["Okay, I won't.", "No problem, I'll leave it.", "Alright, leaving it."], ["ठीक है, नहीं करता।", "कोई बात नहीं, रहने देते हैं।"]],
  [/^Cancelled\.$/, ["Cancelled.", "Okay, that's cancelled."], ["रद्द कर दिया।", "ठीक है, हटा दिया।"]],
  [/^Any time\.$/, ["Any time.", "Happy to help.", "You're welcome.", "Always."], ["कोई बात नहीं।", "ये तो मेरा काम है।", "जब भी चाहें।"]],
  [/^Hello\. What can I do for you\?$/, ["Hello. What can I do for you?", "Hey, good to hear you. What do you need?", "Hi. What's on your mind?"], ["नमस्ते। बोलिए, क्या करूँ?", "जी, बताइए।", "अरे, बोलिए बोलिए।"]],
  [/^All good here\. What can I do for you\?$/, ["All good here. What can I do for you?", "Doing well, thanks for asking. And you?", "Can't complain. What do you need?"], ["सब बढ़िया। बोलिए, क्या करूँ?", "मैं मज़े में हूँ। आप कैसे हैं?"]],
  [/^Good night\. Sleep well\.$/, ["Good night. Sleep well.", "Good night. I'll keep an eye on things.", "Rest well. See you tomorrow."], ["शुभ रात्रि। अच्छे से सोइए।", "शुभ रात्रि। कल मिलते हैं।"]],
  [/^Call me when you need me\.$/, ["Call me when you need me.", "I'll be right here.", "Okay, I'm around."], ["ज़रूरत हो तो बुला लीजिएगा।", "ठीक है, मैं यहीं हूँ।"]],
  [/^I can't find an app called (.+)\.$/, ["I can't find an app called $1.", "I looked, but there's no app called $1."], ["$1 नाम का ऐप नहीं मिला।", "मैंने देखा, पर $1 नाम का कोई ऐप नहीं है।"]],
  [/^Sorry, I didn't catch that\. Say it again\?$/, ["Sorry, I didn't catch that. Say it again?", "I missed that. One more time?", "Sorry, what was that?"], ["माफ़ कीजिए, समझ नहीं आया। फिर से बोलिए?", "सुन नहीं पाया। एक बार और?"]],
];
/** The same thing in other words. Null when he has only one way to say it. */
export function another(line, lang) { for (const [r, en, hi] of WAYS) { const m = line.match(r); if (m) return pick(lang === "hi" ? hi : en).replace("$1", () => m[1] ?? ""); } return null; }
const HMM = { en: ["Hmm, let me check.", "One moment.", "Let me see."], hi: ["हम्म, देखता हूँ।", "एक मिनट।", "रुकिए, देख रहा हूँ।"] };
export const hmm = (lang) => pick(HMM[lang] || HMM.en);
/** What the brain is told about it. */
export const manner = () => { const l = titles(); return `${l.length ? ` The user likes to be called ${l.map((x) => `"${x}"`).join(" or ")}: use it now and then, at most once in a reply and not in every reply.` : ""} Talk like a person who knows them: contractions, short sentences, no stock phrases such as "How can I assist you". If they only correct or change their last request ("no, the older one", "something slower"), do the changed request with the same tool.`; };
