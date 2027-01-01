/* What he may use. Each one can be switched off, and then he refuses everything that belongs to it. */
import { settings } from "./store.js";
import { hasSecret } from "./secrets.js";
import { appList } from "./skills/laptop.js";
export const APPS = [
  { id: "whatsapp", name: "WhatsApp", what: "Messages and calls, after your yes", tools: /^(?:whatsapp_\w+|shopping_send|reply_send)$/, words: /whats ?app|messages?/ },
  { id: "email", name: "Email", what: "Reads and writes mail, sends after your yes", tools: /^email_/, words: /e?mail|gmail/ },
  { id: "calendar", name: "Calendar", what: "His own, and your Google or Outlook one", tools: /^calendar/, words: /calendar|calender/ },
  { id: "files", name: "Files", what: "Finds, reads and tidies your files", tools: /^(?:(?:find|open|read|make|delete|rename|move)_file|open_folder|search_inside|open_found|tidy|big_files|duplicates\w*)$/, words: /files?|folders?/ },
  { id: "screen", name: "Screen", what: "Looks at the screen when you ask", tools: /^(?:read_screen|see_screen|ask_screen|look_window|use_item|type_into|choose_file|scroll|click|type_text|press_key|circle|form_fill)$/, words: /screen/ },
  { id: "projects", name: "Code projects", what: "Opens, checks and pushes your projects", tools: /^(?:projects|open_project|run_project|git_\w+|new_project|build_project)$/, words: /projects?|code|git ?hub/ },
  { id: "music", name: "Music and video", what: "YouTube, Spotify and what is playing", tools: /^(?:play|play_result|media|video|music_app)$/, words: /music|you ?tube|spotify|video/ },
  { id: "web", name: "The web", what: "Searches, reads pages and watches prices", tools: /^(?:web_search|search_here|read_page|look_up|show_about|news|price_watch|open_site)$/, words: /web|internet|browser/ },
  { id: "home", name: "Smart home", what: "Lights and plugs, through Home Assistant", tools: /^smart_home$/, words: /smart home|lights|home/ },
];
export const refused = (tool) => { const off = settings().off, a = off.length && APPS.find((x) => off.includes(x.id) && x.tools.test(tool)); return a || null; };
export const appNamed = (t) => APPS.find((a) => a.words.test(String(t).toLowerCase()));
export async function appStates() {
  const s = settings(), have = (n) => list.some((a) => n.test(a.name)), list = s.off.includes("whatsapp") ? [] : await appList().catch(() => []);
  const need = { whatsapp: () => (have(/^whatsapp/i) ? "" : "Install WhatsApp from the Microsoft Store"), email: () => (s.emailUser && hasSecret("emailPassword") ? "" : "Opens Gmail with the message written. To read mail, add an app password"), calendar: () => (hasSecret("calendarUrl") ? "" : "Only his own so far. Add yours in Settings"), home: () => (s.homeUrl && hasSecret("homeKey") ? "" : "Add its address in Settings") };
  return APPS.map(({ id, name, what }) => { const on = !s.off.includes(id), miss = on ? need[id]?.() || "" : ""; return { id, name, what, on, ready: on && !miss, miss }; });
}
