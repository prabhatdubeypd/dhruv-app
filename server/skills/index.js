import laptop, { openApp } from "./laptop.js";
import web, { openUrl, siteFor, news } from "./web.js";
import { webFacts } from "../brain.js";
import daily from "./daily.js";
import files, { find, search } from "./files.js";
import messages from "./messages.js";
import work from "./work.js";
import screen from "./screen.js";
import extra from "./extra.js";
import life from "./life.js";
import studio from "./studio.js";
import desk from "./desk.js";
import mind from "./mind.js";

export const SKILLS = new Map([...laptop, ...web, ...daily, ...files, ...messages, ...work, ...screen, ...extra, ...life, ...studio, ...desk, ...mind].map((s) => [s.name, s]));
SKILLS.set("look_up", { name: "look_up", desc: "Look up live facts on the web and read the answer yourself", params: { question: "what to find out" }, run: async ({ question }) => {
  const t = (await webFacts(question).catch(() => null)) || (await news(question).catch(() => [])).join(". ");
  return t ? { data: t, outside: true, think: true } : { say: "I couldn't look that up right now." };
} });
SKILLS.set("do_job", { name: "do_job", desc: "Do a longer job with several steps on your own, where later steps need earlier results", params: { goal: "the whole request, with every detail the user gave" }, run: async () => ({ say: "Working on it. I'll tell you when it's ready." }) });
/** "Open X" can mean an app, a website, or a file. Tried in that order. */
SKILLS.set("OPEN", { name: "OPEN", hidden: true, params: { name: "" }, run: async ({ name, play }) => {
  const app = await openApp(name);
  if (app) return { say: `Opening ${app}.` };
  if (siteFor(name)) { await openUrl(siteFor(name)); return { say: `Opening ${name}.` }; }
  if (/\.(com|in|org|net|dev|io|ai|co|app)$/i.test(name.replace(/ dot /g, "."))) { await openUrl(name.replace(/ dot /g, ".").replace(/\s/g, "")); return { say: `Opening ${name}.` }; }
  const hit = (await search(name, { limit: 1 }))[0];
  if (hit && hit.s >= 0.85) return SKILLS.get("open_file").run({ name: hit.path });
  if (play) return SKILLS.get("play").run({ query: name });
  return { say: `I can't find ${name} on this laptop.`, ok: false };
} });
export { find };
