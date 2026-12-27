import test from "node:test";
import assert from "node:assert/strict";
import { maybeHindi, called, learn, nameLike, commands, wake, isYes, isNo, isStop, isSleep } from "../server/intents.js";
import { when } from "../server/skills/daily.js";
import { allowed } from "../server/skills/files.js";
import { safeUrl } from "../server/skills/web.js";

const T = [
  ["open chrome", "OPEN", { name: "chrome" }], ["Open WhatsApp.", "OPEN", { name: "WhatsApp" }], ["क्रोम खोलो", "OPEN", { name: "क्रोम" }], ["chrome kholo", "OPEN", { name: "chrome" }], ["व्हाट्सएप खोल दो", "OPEN", { name: "व्हाट्सएप" }],
  ["close spotify", "close_app", { name: "spotify" }], ["क्रोम बंद करो", "close_app", { name: "क्रोम" }], ["set the volume to 40%", "set_volume", { level: "40" }], ["volume 30", "set_volume", { level: "30" }], ["आवाज़ कम करो", "set_volume", { level: "-10" }], ["awaz badhao", "set_volume", { level: "+10" }],
  ["increase brightness", "set_brightness", { level: "+15" }], ["take a screenshot", "screenshot", {}], ["lock my laptop", "lock_laptop", {}], ["shut down", "power", { action: "shutdown" }], ["turn off bluetooth", "radio", { which: "bluetooth", on: false }],
  ["unlock my phone", "phone_unlock", {}], ["मेरा फोन अनलॉक करो", "phone_unlock", {}], ["message Rahul that I'm late", "whatsapp_send", { to: "Rahul", text: "I'm late" }], ["send a WhatsApp to Rahul saying I am late", "whatsapp_send", { to: "Rahul", text: "I am late" }], ["राहुल को व्हाट्सएप करो कि मैं लेट हूं", "whatsapp_send", { to: "राहुल", text: "मैं लेट हूं" }],
  ["send an email to Asha about the logo saying it is ready", "email_send", { to: "Asha", subject: "the logo", text: "it is ready" }], ["check my email", "email_check", {}], ["remind me to call mom in 10 minutes", "remind", { text: "call mom", when: "in 10 minutes" }], ["remind me at 6 pm to drink water", "remind", { when: "at 6 pm", text: "drink water" }],
  ["set a 5 minute timer", "timer", { length: "5 minute" }], ["what time is it", "time", {}], ["कितने बजे हैं", "time", {}], ["केतने बाजे हैं", "time", {}], ["کتنے بجے ہیں", "time", {}], ["आँज का मौसम कैसा है", "weather", { city: "" }], ["what's the weather in Delhi", "weather", { city: "Delhi" }], ["आज का मौसम कैसा है", "weather", { city: "" }], ["play Kesariya on YouTube", "play", { query: "Kesariya", where: "youtube" }], ["pause the music", "media", { action: "pause" }],
  ["ask Claude to make a landing page for a café", "ask_ai", { ai: "Claude", request: "make a landing page for a café" }], ["open claude", "ask_ai", { ai: "claude" }], ["remember that Rahul is my brother", "remember", { fact: "Rahul is my brother" }], ["what did we talk about yesterday", "past_talk", { about: "yesterday" }],
  ["open my downloads folder", "open_folder", { name: "downloads" }], ["delete the old resume file", "delete_file", { name: "old resume" }], ["run the portfolio react project", "run_project", { name: "portfolio react" }], ["click the Save button", "click", { name: "Save" }], ["press enter", "press_key", { key: "enter" }], ["click Sign in", "click", { name: "Sign in" }], ["search for red shoes", "web_search", { query: "red shoes" }],
  ["why is the sky blue", null], ["who is the prime minister of india", null],
];
for (const [say, tool, args] of T) test(say, () => { const c = commands(say); if (!tool) return assert.equal(c, null); assert.equal(c?.[0].tool, tool); assert.deepEqual(c[0].args, args); });
test("two commands at once", () => assert.deepEqual(commands("open chrome and set volume to 20").map((c) => c.tool), ["OPEN", "set_volume"]));
test("wake words", () => {
  for (const t of ["Dhruv", "Wake up, Dhruv!", "Hey Dhruv.", "उठो ध्रुव", "ध्रुव उठो", "जागो ध्रुव", "Dhruv.", "Droof", "Droov", "Wake up, groove!", "Wake up D8 Trub", "Hey Dhruv", "ओठ धरो", "अठधर", "ओठोधरो"]) assert.equal(wake(t)?.rest, "", t);
  assert.equal(wake("Dhruv, open Chrome").rest, "open Chrome"); assert.equal(wake("ध्रुव क्रोम खोलो").rest, "क्रोम खोलो"); assert.equal(wake("open chrome Dhruv").rest, "open chrome");
  assert.equal(wake("Drew, open Chrome").rest, "open Chrome"); assert.equal(wake("सुनोधरो आवाज़ कम करो").rest, "आवाज़ कम करो");
  assert.equal(called("The H-Truv, what time is it?").rest, "what time is it"); assert.equal(called("She drew a picture of the river."), null); assert.equal(called("They moved to a new house."), null);
  learn([nameLike("Hey, the ruff.")]); assert.equal(wake("The ruff").rest, ""); assert.equal(wake("The ruff open Chrome").rest, "open Chrome"); assert.equal(wake("The roof is high"), null); assert.equal(nameLike("yes"), null); learn([]);
  for (const t of ["open chrome", "I met Dhruv yesterday", "She drew a picture", "Drew went home early.", "He drove to the station", "Truth is stranger than fiction", "Do review the page", "मैं दूर जा रहा हूँ", "दरवाज़ा बंद करो", "wake up", "thank you", "Gordon is a nice man", "I got him a gift", "wake up early tomorrow", "good morning everyone", "garden flowers look nice", "Good."]) assert.equal(wake(t), null, t);
});
test("yes, no, stop, sleep", () => { for (const t of ["yes", "haan", "हाँ", "Yes, send it.", "ok"]) assert.ok(isYes(t), t); for (const t of ["no", "नहीं", "cancel", "don't send it"]) assert.ok(isNo(t) && !isYes(t), t); for (const t of ["stop", "Dhruv stop", "चुप"]) assert.ok(isStop(t), t); assert.ok(isSleep("go to sleep Dhruv")); for (const t of ["yes but change it", "yesterday"]) assert.ok(!isYes(t), t); });
test("times", () => { const n = new Date(2026, 11, 27, 15, 0); assert.equal(when("in 5 minutes", n) - n, 3e5); assert.equal(when("at 6:30 pm", n).getHours(), 18); assert.equal(when("tomorrow at 9 am", n).getDate(), 28); assert.equal(when("at 5", n).getHours(), 17); assert.equal(when("buy 3 apples", n), null); });
test("he stays out of private places", () => { for (const p of ["C:/Windows/win.ini", `${process.env.USERPROFILE}/x/.env`, `${process.env.USERPROFILE}/.ssh/id_rsa`, `${process.env.USERPROFILE}/AppData/x`]) assert.throws(() => allowed(p), p); for (const u of ["file:///c:/x", "javascript:alert(1)", "https://a:b@c.com"]) assert.throws(() => safeUrl(u), u); });
test("sister scripts turn into Hindi", async () => { const { toHindi } = await import("../server/speech.js"); assert.equal(toHindi("ଉଠ ଗତାମ"), "उठ गताम"); assert.equal(commands(toHindi("ആवास कम करो"))[0].tool, "set_volume"); });
test("messages keep their own punctuation", () => {
  assert.equal(commands("message Rahul that I'm late, are you at 50%?")[0].args.text, "I'm late, are you at 50%?");
  assert.equal(commands("type two shirts (large) + 50%")[0].args.text, "two shirts (large) + 50%");
  assert.equal(commands("राहुल को व्हाट्सएप करो कि मैं लेट हूं।")[0].args.to, "राहुल"); assert.equal(commands("Remember that Rahul's number ends in 7, okay?")[0].args.fact, "Rahul's number ends in 7, okay?");
});
test("his name joined to hey, and when to listen again in Hindi", () => { assert.equal(wake("हेदरूफ टाइम क्या हुआ है")?.rest, "टाइम क्या हुआ है"); for (const t of ["Draw a Youtube Colour", "Drift YouTube Color"]) assert.ok(maybeHindi(t)); for (const t of ["Open the door", "What a day"]) assert.ok(!maybeHindi(t)); for (const t of ["he drew a picture", "he drove home early today"]) assert.equal(wake(t), null); });
test("everyday words close to his name don't wake him", () => { for (const t of ["Drop the file there", "True story my friend", "Drupal is a website tool", "Trophy winners arrive today"]) assert.equal(wake(t), null, t); });
test("everyday talk works without a key, in both languages", () => { for (const [t, tool, args] of [["मेरा नाम क्या है", "small_talk", { about: "me" }], ["mera naam kya hai", "small_talk", { about: "me" }], ["mera naam Asha hai", "my_name", { name: "Asha" }], ["my name is Asha", "my_name", { name: "Asha" }], ["अभी समय क्या हुआ है", "time"], ["20 मिनट में पानी पीने की याद दिलाना", "remind", { when: "20 minutes men", text: "पानी पीने" }], ["शाम 5 बजे दवाई लेने की याद दिलाना", "remind", { when: "sham 5 baje", text: "दवाई लेने" }], ["5 मिनट का टाइमर लगाओ", "timer", { length: "5 minutes" }], ["केसरिया गाना चलाओ", "play", { query: "केसरिया", where: "youtube" }], ["गाना रोको", "media", { action: "pause" }], ["अगला गाना", "media", { action: "next" }], ["पिछला गाना", "media", { action: "previous" }], ["वाईफाई बंद करो", "radio", { which: "wifi", on: false }], ["वाई-फाई चालू करो", "radio", { which: "wifi", on: true }], ["what is 25 times 4", "sum", { a: "25", op: "times", b: "4" }]]) { const c = commands(t); assert.equal(c?.[0].tool, tool, t); if (args) assert.deepEqual(c[0].args, args, t); }
  const now = new Date(2026, 0, 5, 10, 0); assert.equal(+when("20 minutes men", now), +now + 12e5); assert.equal(when("sham 5 baje", now).getHours(), 17); });
test("small talk nearby doesn't wake him", () => { for (const t of ["draw hello", "the help", "drew thank you"]) assert.ok(!wake(t)?.rest, t); });

test("a pause after 'and' is one request", async () => {
  const { unfinished, joined, trimmed, commands } = await import("../server/intents.js");
  for (const t of ["Open WhatsApp and", "Open WhatsApp and.", "व्हाट्सएप खोलो और", "whatsapp kholo aur phir"]) assert.ok(unfinished(t), t);
  for (const t of ["Open WhatsApp", "Rock and roll", "And", "Play sand"]) assert.ok(!unfinished(t), t);
  for (const t of ["call Priya", "Khol Priya"]) assert.deepEqual(commands(joined("Open WhatsApp and.", t)).map((c) => [c.tool, c.args.to]), [["whatsapp_call", "Priya"]]);
  assert.equal(trimmed("Open WhatsApp and."), "Open WhatsApp");
  for (const t of ["Open WhatsApp and call Priya on.", "call Priya now", "Call Priya on WhatsApp"]) assert.equal(commands(t)[0].args.to, "Priya", t);
});
