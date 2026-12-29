import test, { after } from "node:test"; import assert from "node:assert/strict"; import { mkdtempSync } from "node:fs"; import { tmpdir } from "node:os"; import { join } from "node:path";
process.env.DHRUV_DATA = mkdtempSync(join(tmpdir(), "dhruv-")); const store = await import("../server/store.js"); after(() => store.close());
const { SKILLS } = await import("../server/skills/index.js"), { rename, nameProblem } = await import("../server/name.js"), { wake, commands, isStop, isSleep, called, plainCommand } = await import("../server/intents.js"), { twoTongues } = await import("../server/speech.js"), { convert, last, routine } = await import("../server/skills/extra.js"), { inHindi } = await import("../server/hindi.js");
const is = (t, tool, args) => { const c = commands(t)?.[0]; assert.equal(c?.tool, tool, t); for (const [k, v] of Object.entries(args || {})) assert.equal(c.args[k], v, `${t}: ${k}`); };
test("new commands are understood", () => {
  is("I'll call you Jarvis", "rename_me", { name: "Jarvis" }); is("change your name to Friday", "rename_me", { name: "Friday" }); is("your name is Max", "rename_me", { name: "Max" }); is("main tumhe Arjun bulaunga", "rename_me", { name: "Arjun" }); is("तुम्हारा नाम अर्जुन है", "rename_me", { name: "अर्जुन" });
  is("what is your name", "small_talk"); is("tumhara naam kya hai", "small_talk");
  is("When I say movie time, open YouTube and volume 60", "routine_add", { name: "movie time", steps: "open YouTube and volume 60" }); is("what are my routines", "routines"); is("delete the movie time routine", "routine_remove", { name: "movie time" });
  is("say that again", "say_again"); is("phir se bolo", "say_again"); is("copy that", "copy_answer"); is("read what I copied", "read_copied", { how: "aloud" }); is("translate what I copied to Hindi", "read_copied", { how: "explain" });
  is("put Chrome on the left", "place_window", { name: "Chrome", where: "left" }); is("maximize Spotify", "place_window", { name: "Spotify", where: "full" }); is("minimize everything", "show_desktop"); is("minimize Chrome", "place_window", { where: "minimise" });
  is("100 dollars in rupees", "convert", { amount: "100", from: "dollars", to: "rupees" }); is("convert 5 km to miles", "convert", { from: "km", to: "miles" }); is("how many cm in 6 feet", "convert", { amount: "6", from: "feet", to: "cm" });
  is("focus for 25 minutes", "focus", { length: "25 minutes" }); is("start the stopwatch", "stopwatch", { action: "start" }); is("flip a coin", "chance"); is("pick a number between 1 and 10", "chance", { what: "1 to 10" }); is("choose tea or coffee", "chance", { what: "tea or coffee" });
  is("how much storage is left", "storage"); is("why is my laptop slow", "whats_slow"); is("is the internet working", "internet_check");
});
test("old commands still mean the same", () => { for (const [t, x] of [["open Chrome", "OPEN"], ["move resume.pdf to Documents", "move_file"], ["set a timer for 5 minutes", "timer"], ["remind me to call mom at 6 pm", "remind"], ["play Kesariya", "play"], ["start Spotify", "OPEN"], ["what is 5 times 6", "sum"], ["send a WhatsApp to Rahul saying I am late", "whatsapp_send"], ["make a file called notes", "make_file"], ["call me Boss", "call_me"], ["my name is Prabhat Dubey", "my_name"], ["call Mummy", "whatsapp_call"], ["go on", "go_on"], ["आगे बोलो", "go_on"], ["volume 40", "set_volume"], ["show desktop", "show_desktop"]]) is(t, x); });
test("he wakes to the name he was given, and only that", () => {
  assert.equal(rename("jarvis"), "Jarvis"); assert.equal(store.settings().botName, "Jarvis");
  for (const [t, r] of [["Jarvis, open YouTube.", "open YouTube"], ["Hey Jarvis", ""], ["Wake up Jarvis", ""], ["Jarvis wake up", ""], ["जार्विस क्रोम खोलो", "क्रोम खोलो"], ["Jervis what time is it", "what time is it"], ["open Chrome Jarvis", "open Chrome"], ["Jar vis open Chrome", "open Chrome"]]) assert.equal(wake(t)?.rest, r, t);
  for (const t of ["Dhruv, open YouTube", "just give us a minute", "service is good here", "I drew a picture", "harvest season is here", "jobs are hard to find"]) assert.equal(wake(t), null, t);
  assert.ok(isStop("stop Jarvis")); assert.ok(isSleep("go to sleep Jarvis")); is("hello Jarvis", "small_talk"); is("open Chrome Jarvis", "OPEN", { name: "Chrome" }); assert.equal(called("I met her at the office today"), null);
  assert.equal(rename("अर्जुन"), "अर्जुन"); assert.equal(wake("Arjun open Chrome")?.rest, "open Chrome"); assert.equal(wake("अर्जुन क्रोम खोलो")?.rest, "क्रोम खोलो");
  assert.equal(rename("Dhruv"), "Dhruv"); assert.equal(wake("Dhruv, open YouTube")?.rest, "open YouTube"); assert.equal(wake("Jarvis open YouTube"), null);
});
test("names that can't work are refused, with the reason", () => { for (const n of ["ok", "a", "hello", "one two three four", "chrome"]) assert.ok(nameProblem(n), n); assert.throws(() => rename("yes")); for (const n of ["Jarvis", "Friday", "Max", "Arjun", "Ultron", "Baby Doll", "चिंटू"]) assert.equal(nameProblem(n), null, n); });
test("a routine is learned, found and forgotten, and nonsense is refused", async () => {
  const r = await SKILLS.get("routine_add").run({ name: "movie time", steps: "open YouTube, volume 60 and show subtitles" }); assert.match(r.say, /3 things/); assert.deepEqual(routine("Movie time.")[1], ["open YouTube", "volume 60", "show subtitles"]); assert.ok(routine("work mode"));
  assert.match((await SKILLS.get("routine_add").run({ name: "party", steps: "open YouTube and blorp the wug" })).say, /blorp/); assert.match((await SKILLS.get("routine_add").run({ name: "stop", steps: "open YouTube" })).say, /another name/);
  await SKILLS.get("routine_remove").run({ name: "movie time" }); assert.equal(routine("movie time"), undefined);
});
test("sums of money and units are right", async () => {
  const f = globalThis.fetch; globalThis.fetch = async () => Response.json({ rates: { INR: 90, USD: 1 } }); assert.equal((await convert({ amount: "1 000", from: "dollars", to: "rupees" })).say, "1,000 dollars is about 90,000 rupees."); globalThis.fetch = f;
  for (const [a, x, y, s] of [["5", "km", "miles", "5 km is 3.11 miles."], ["100", "celsius", "fahrenheit", "100 degrees Celsius is 212 degrees Fahrenheit."], ["6", "feet", "cm", "6 feet is 183 cm."], ["2", "kg", "pounds", "2 kg is 4.41 pounds."], ["3", "km", "kg", "I can't change one into the other."]]) assert.equal((await convert({ amount: a, from: x, to: y })).say, s);
});
test("small ones", async () => { last.text = "It is sunny."; assert.equal((await SKILLS.get("say_again").run()).say, "It is sunny."); await SKILLS.get("stopwatch").run({ action: "start" }); assert.match((await SKILLS.get("stopwatch").run({ action: "stop" })).say, /seconds/); for (let i = 0; i < 40; i++) { const n = parseInt((await SKILLS.get("chance").run({ what: "3 to 5" })).say); assert.ok(n >= 3 && n <= 5); } assert.match((await SKILLS.get("chance").run({ what: "tea or coffee" })).say, /tea|coffee/); assert.ok(inHindi("Focus time, 25 minutes. I'll tell you when it's over.").whole); assert.ok(inHindi("Should I answer to Jarvis from now on?").whole); assert.ok(inHindi("I'm Jarvis, your assistant on this laptop.").whole); });

test("a player and a song are one wish, even misheard", () => {
  for (const t of ["open YouTube and play any song", "Open YouTube and play any song.", "open youtube en clay song", "open youtube and place any song", "यूट्यूब खोलो और कोई भी गाना चलाओ", "koi bhi gana chalao", "यार कोई गाना चला दो", "Yaar, koi gaana chala do", "play some music", "ओपन यूट्यूब एंड प्ले एनी सॉन्ग"]) { const c = commands(t); assert.equal(c?.length, 1, t); assert.equal(c[0].tool, "play", t); assert.equal(c[0].args.query, "", t); assert.match(c[0].args.where, /^(?:youtube)?$/, t); }
  is("open Spotify and play Kesariya", "play", { query: "Kesariya", where: "spotify" }); is("youtube kholo aur Arijit Singh ka gana chalao", "play", { where: "youtube" }); is("play Kesariya", "play", { query: "Kesariya" }); is("open YouTube", "OPEN"); assert.equal(commands("open YouTube and volume 40").length, 2);
  for (const t of ["go to slip", "Go to sleep-droof.", "go to sleep dhroue"]) assert.ok(isSleep(t), t); assert.ok(!isSleep("go to sleep mode settings please"));
  for (const t of ["volume 40", "open YouTube", "what time is it"]) assert.ok(plainCommand(t), t); assert.equal(commands("open this fortify")[0].args.name, "Spotify"); for (const t of ["open dhis fortly", "call mummy", "play Kesariya", "what is the capital of Japan"]) assert.ok(!plainCommand(t), t);
});
test("he only ever writes Hindi or English letters", () => {
  assert.ok(isSleep(twoTongues("گوٹو سلپ درؤ")), twoTongues("گوٹو سلپ درؤ")); assert.equal(twoTongues("گانا بند کرو"), "गाना बंद करो"); assert.equal(twoTongues("Open YouTube."), "Open YouTube."); assert.equal(twoTongues("क्रोम खोलो।"), "क्रोम खोलो।");
  for (const t of ["یوটیوب کोلो اور कोئई بھی گانا چلاओ", "ओपन यूोٹूप", "وےکپ", "جگنں بڑی کسے دکھ چک کریں", "یوٹیوب کھولو"]) { const x = twoTongues(t); assert.ok(x && !/[\u0600-\u06FF\u0980-\u0D7F]/.test(x), `${t} -> ${x}`); }
  for (const t of ["tumana imürdene ادا کان", "在للرst的", "அவாத்து в"]) assert.equal(twoTongues(t), null, t);
});

const { addressed, another, titles, splitTitles, dice } = await import("../server/manner.js"), { nameFrom } = await import("../server/intents.js"), { greeting } = await import("../server/skills/daily.js");
test("he uses the titles he was given, now and then", async () => {
  assert.equal(addressed("Done."), "Done."); is("call me Master Prabhat or sometimes sir", "call_me"); is("mujhe boss bulao", "call_me", { names: "boss" });
  const c = commands("Call me master prabhat or sometimes sir")[0]; assert.equal((await SKILLS.get("call_me").run(c.args)).say, "Of course, Master Prabhat."); assert.deepEqual(titles(), ["Master Prabhat", "Sir"]); assert.deepEqual(splitTitles("Boss"), ["Boss"]); assert.deepEqual(splitTitles("Sandor"), ["Sandor"]);
  assert.match(greeting(), /, Master Prabhat\./); assert.equal(nameFrom("you can call me Boss or sometimes Sir"), "Boss Or Sometimes Sir");
  let n = 0, two = 0, before = false; const seen = new Set(); for (let i = 0; i < 400; i++) { const t = addressed("Done."), on = t !== "Done."; if (on) { n++; seen.add(t); if (before) two++; } before = on; } assert.ok(n > 60 && n < 190, String(n)); assert.equal(two, 0); assert.deepEqual([...seen].sort(), ["Done, Master Prabhat.", "Done, sir."]);
  assert.equal(addressed("This is a long line that already says quite enough, so nothing more is added to it."), "This is a long line that already says quite enough, so nothing more is added to it."); store.setSetting("callMe", "");
});
test("he doesn't always use the same words, and never loses what matters", () => { const en = new Set(), hi = new Set(); for (let i = 0; i < 200; i++) { en.add(another("Opening YouTube.", "en")); hi.add(another("Opening YouTube.", "hi")); } assert.ok(en.size >= 3 && hi.size >= 3); for (const t of [...en, ...hi]) assert.match(t, /YouTube/); assert.equal(another("Send this to Rahul?", "en"), null); });
