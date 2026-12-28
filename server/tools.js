/* Which of his many tools fit this request. Free brains count every word they read, so they only get the likely ones. */
import { norm, sound } from "./match.js";

const ALWAYS = new Set(["look_up", "do_job", "play", "open_app", "open_site", "remind", "whatsapp_send", "read_screen", "find_file", "remember", "draft", "later"]);
/* Words people use for a tool that its description does not have, Hindi ones in English letters. */
const ALSO = {
  open_app: "kholo khol chalu launch start", close_app: "band karo quit exit", play: "gana gane song music sunao bajao chalao video", media: "gana roko agla pause skip", set_volume: "awaz sound tez dhima loud quiet", set_brightness: "roshni dim bright", remind: "yad dilana alarm wake reminder", timer: "timer minute", note: "likh lo note", todo: "kam task list", whatsapp_send: "message msg bhejo bata do tell text", whatsapp_call: "call phone kol lagao milao", whatsapp_open: "chat kholo", email_send: "mail email bhejo", email_check: "mail email inbox", email_read: "mail email", weather: "mausam barish garmi thand rain hot cold", news: "khabar samachar", find_file: "file dhundo", read_file: "file pdf document padho summary", open_file: "file kholo", open_folder: "folder kholo", power: "band shutdown restart", radio: "wifi bluetooth", battery: "battery charge", read_page: "page site website link article", web_search: "google search dhundo", calendar_add: "event meeting schedule", calendar: "event meeting schedule", past_talk: "baat kal yesterday", what_you_know: "yad pata know", forget: "bhool delete", place_window: "window side", convert: "dollar rupees kitna km", focus: "padhai study pomodoro", click: "button dabao press", type_text: "likho type", press_key: "key", ask_ai: "claude chatgpt gemini", open_project: "project code", run_project: "project server", git_status: "git project changes", git_push: "git push github", call_me: "bulao naam", my_name: "naam name", save_contact: "number contact", screenshot: "photo screen", time: "samay baje date day",
};
const FILLER = new Set("the a an and or to of in on for my me i you your is it this that with from can could please want need do does what how when show tell give make get let some any all new use".split(" "));
const words = (t) => norm(t).split(" ").filter((w) => w.length > 2 && !FILLER.has(w));
const bags = new Map();
const bag = (s) => { if (!bags.has(s.name)) bags.set(s.name, { near: new Set(words(`${s.name.replace(/_/g, " ")} ${s.tags || ""} ${ALSO[s.name] || ""}`)), far: new Set(words(`${s.desc} ${Object.entries(s.params).map((x) => x.join(" ")).join(" ")}`)) }); return bags.get(s.name); };
const stem = (w) => w.replace(/(?:ing|ed|es|s)$/, "");
export function pickTools(text, recent = [], skills, most = 26) {
  const now = words(text), before = words((recent || []).slice(-3).map((t) => t.text).join(" ").slice(0, 500)), list = [...skills.values()].filter((s) => !s.hidden);
  const has = (set, w) => set.has(w) || set.has(stem(w)) || [...set].some((x) => stem(x) === stem(w) || (w.length > 4 && sound(w).length > 2 && sound(w) === sound(x)));
  const score = (s) => { const b = bag(s); let n = ALWAYS.has(s.name) ? 0.9 : 0; for (const w of new Set(now)) n += has(b.near, w) ? 3 : has(b.far, w) ? 1 : 0; for (const w of new Set(before)) n += has(b.near, w) ? 0.7 : 0; return n; };
  return list.map((s) => [score(s), s]).filter(([n]) => n > 0.6).sort((a, b) => b[0] - a[0]).slice(0, most).map(([, s]) => s);
}
