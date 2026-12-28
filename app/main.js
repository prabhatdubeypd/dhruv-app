/* Dhruv in the background: a tray icon, a listening ear, and a hologram that pops up when he is called. */
import { app, BrowserWindow, Tray, Menu, nativeImage, screen, session, ipcMain, globalShortcut, shell } from "electron";
import { spawn } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), DATA = process.env.DHRUV_DATA || (app.isPackaged ? join(app.getPath("appData"), "Dhruv") : join(ROOT, "data"));
const MODELS = process.env.DHRUV_MODELS || (app.isPackaged ? join(process.env.LOCALAPPDATA, "Dhruv", "models") : join(ROOT, "models"));
const PORT = process.env.DHRUV_PORT || "4777", HOME = `http://localhost:${PORT}`;
mkdirSync(DATA, { recursive: true });
app.setPath("userData", join(DATA, "window"));
app.setAppUserModelId("com.dhruv.assistant");
app.commandLine.appendSwitch("autoplay-policy", "no-user-gesture-required");
app.commandLine.appendSwitch("disable-features", "CalculateNativeWinOcclusion,WebRtcAllowInputVolumeAdjustment"); // He must keep hearing while other windows cover him, and must never turn down the Windows microphone volume.

let win, tray, brain, full = false, mic = false, quitting = false, falls = 0, hideTimer, greeted = false;

/* ---- the server that hears, thinks and acts ---- */
function start() {
  const log = createWriteStream(join(DATA, "dhruv.log"));
  brain = spawn(process.execPath, ["--no-warnings", join(ROOT, "server/index.js"), "--no-window", "--with-parent"], { cwd: ROOT, stdio: ["pipe", "pipe", "pipe"], windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", DHRUV_MODELS: MODELS, DHRUV_PORT: PORT, DHRUV_DATA: DATA, DHRUV_GREET: !greeted && process.argv.includes("--quiet") ? "1" : "" } });
  brain.stdout.pipe(log); brain.stderr.pipe(log);
  brain.on("error", () => { tray?.setToolTip("Dhruv can't start. Install him again."); });
  greeted = true; const born = Date.now();
  brain.on("exit", () => { if (quitting) return; falls = Date.now() - born > 60000 ? 1 : falls + 1; if (falls < 5) setTimeout(() => { start(); load(); }, 1500); });
}
async function load() {
  for (let i = 0; i < 120 && !quitting; i++) {
    try { if ((await fetch(HOME)).ok) return win.loadURL(HOME); } catch { /* still waking up */ }
    await new Promise((r) => setTimeout(r, 250));
  }
}

/* ---- the hologram ---- */
/* In the exact middle of the screen he is being used on. */
const popup = () => { const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).bounds, w = Math.min(900, a.width), h = Math.min(640, a.height); return { x: Math.round(a.x + (a.width - w) / 2), y: Math.round(a.y + (a.height - h) / 2), width: w, height: h }; };
const large = () => { const a = screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea, w = Math.min(1120, a.width - 60), h = Math.min(740, a.height - 60); return { x: Math.round(a.x + (a.width - w) / 2), y: Math.round(a.y + (a.height - h) / 2), width: w, height: h }; };
function look(on, settings) {
  full = on; clearTimeout(hideTimer);
  win.setBounds(on ? large() : popup());
  win.setFocusable(on); win.setSkipTaskbar(!on); win.setIgnoreMouseEvents(!on, { forward: true });
  win.setAlwaysOnTop(!on, "screen-saver");
  win.webContents.send("full", on);
  if (settings) win.webContents.send("settings");
  if (on) { win.show(); win.focus(); } else win.hide();
}
function make() {
  win = new BrowserWindow({ ...popup(), show: false, frame: false, transparent: true, backgroundColor: "#00000000", hasShadow: false, resizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, alwaysOnTop: true, title: "Dhruv", icon: join(ROOT, "brand/dhruv.ico"),
    webPreferences: { preload: join(ROOT, "app/preload.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
  win.setAlwaysOnTop(true, "screen-saver"); win.setIgnoreMouseEvents(true, { forward: true });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (new URL(url).origin !== HOME) e.preventDefault(); });
  win.webContents.on("render-process-gone", () => !quitting && setTimeout(load, 800));
  win.on("close", (e) => { if (!quitting) { e.preventDefault(); look(false); } });
}

/* ---- the tray ---- */
function menu() {
  if (!tray) return;
  tray.setToolTip(mic ? "Dhruv: the mic is on, waiting for his name" : "Dhruv: the mic is off");
  tray.setImage(icon(mic));
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: "Open Dhruv", click: () => look(true) },
    { label: "Settings", click: () => look(true, true) },
    { label: "Talk to him now", accelerator: "Ctrl+Alt+G", click: () => win.webContents.send("wake") },
    { type: "separator" },
    { label: "Microphone", type: "checkbox", checked: mic, click: () => win.webContents.send("mic", !mic) },
    { label: "Start with Windows", type: "checkbox", checked: wanted(), click: (i) => { atLogin(i.checked); menu(); } },
    { type: "separator" },
    { label: "Restart Dhruv", click: () => { app.relaunch(); app.quit(); } },
    { label: "Quit Dhruv", click: () => app.quit() },
  ]));
}
/* Whether he starts with Windows. His own note is the truth, and Windows is brought in line with it each time he opens. */
const NOTE = join(DATA, "app.json");
const note = () => { try { return JSON.parse(readFileSync(NOTE, "utf8")); } catch { return {}; } }, keep = (x) => writeFileSync(NOTE, JSON.stringify({ ...note(), ...x }));
const wanted = () => note().startWithWindows === true;
const setLogin = (on) => app.setLoginItemSettings(app.isPackaged ? { path: process.execPath, args: ["--quiet"], name: "Dhruv", openAtLogin: on } : { path: join(process.env.SystemRoot || "C:\\Windows", "System32", "wscript.exe"), args: [join(ROOT, "Dhruv.vbs"), "quiet"], name: "Dhruv", openAtLogin: on });
const atLogin = (on) => { keep({ startWithWindows: on }); setLogin(on); };
/** His mark near the clock. Grey when the microphone is off. */
const icon = (on) => nativeImage.createFromPath(join(ROOT, `brand/tray-${on ? "on" : "off"}.png`));

ipcMain.on("active", (e, on) => {
  if (e.sender !== win?.webContents || full) return;
  clearTimeout(hideTimer);
  if (on) { if (!win.isVisible()) win.setBounds(popup()); win.showInactive(); win.setAlwaysOnTop(true, "screen-saver"); }
  else hideTimer = setTimeout(() => !full && win.hide(), 650); // Time for him to fold away.
});
ipcMain.on("mouse", (e, on) => { if (e.sender === win?.webContents && !full) win.setIgnoreMouseEvents(!on, { forward: true }); });
ipcMain.on("mic", (e, on) => { mic = !!on; menu(); });
/* Opened by hand, he shows himself first. Started with Windows, he only listens. */
let first = !process.argv.includes("--quiet");
ipcMain.on("ready", (e, needsKey) => { if (e.sender !== win?.webContents) return; if (full) win.webContents.send("full", true); /* the page was loaded again while open */ if (first) { first = false; look(true, (needsKey && !missing() && !app.isPackaged) || process.argv.includes("--settings")); } });
ipcMain.on("close", () => look(false));

/* ---- the first start: his ears and voice come down once, with a small welcome ---- */
const NEED = ["silero_vad.onnx", "sherpa-onnx-whisper-base", "sherpa-onnx-kws-zipformer-zh-en-3M-2025-12-20", "sherpa-onnx-supertonic-3-tts-int8-2026-05-11"];
const missing = () => NEED.some((f) => !existsSync(join(MODELS, f)));
let setup = null, step = { state: "ready" };
const tellSetup = (x) => { step = { ...step, ...x }; win?.webContents.send("setup", step); };
function getParts(which, done) {
  let err = "", buf = ""; setup = spawn(process.execPath, [join(ROOT, "scripts/setup.js"), which, "--json"], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1", DHRUV_MODELS: MODELS } });
  setup.stdout.on("data", (d) => { buf += d; const l = buf.split("\n"); buf = l.pop(); try { const x = JSON.parse(l.at(-1)); if (which === "--first") tellSetup({ state: "getting", ...x }); } catch { /* half a line */ } });
  setup.stderr.on("data", (d) => { err += d; }); setup.on("exit", (code) => { setup = null; if (!quitting) done(code, err.replace(/✗/g, "").trim().split("\n")[0]); });
}
const more = () => getParts("--more", () => {});
function firstTime() {
  if (!missing()) return app.isPackaged && setTimeout(more, 60000);
  tellSetup({ state: "getting", got: 0, total: 0, error: "" });
  getParts("--first", (code, err) => { if (missing()) return tellSetup({ state: "failed", error: err || "The download stopped" }); tellSetup({ state: "ready" }); brain?.stdin.end(); setTimeout(more, 30000); });
}
ipcMain.handle("setup", () => ({ ...step, welcome: app.isPackaged ? !note().welcomed : !!process.env.DHRUV_WELCOME && !note().welcomed }));
ipcMain.on("retry", () => { if (!setup) firstTime(); });
ipcMain.on("welcomed", () => keep({ welcomed: true }));
ipcMain.handle("login", (e, on) => { if (typeof on === "boolean") { atLogin(on); menu(); } return wanted(); });

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", (e, argv) => { if (win && !argv.includes("--quiet")) look(true, argv.includes("--settings")); });
  app.whenReady().then(() => {
    // Only his own page may use the microphone, and nothing else is allowed.
    const mine = (u) => { try { return new URL(u).origin === HOME; } catch { return false; } };
    session.defaultSession.setPermissionRequestHandler((w, what, done, d) => done(what === "media" && mine(d.requestingUrl || w.getURL()) && !(d.mediaTypes || []).includes("video")));
    session.defaultSession.setPermissionCheckHandler((w, what, origin) => what === "media" && mine(origin));
    if (wanted()) setLogin(true);
    start(); make();
    tray = new Tray(icon(false)); tray.on("click", () => look(true)); menu();
    globalShortcut.register("Control+Alt+G", () => win.webContents.send("wake"));
    load(); firstTime();
  });
  app.on("window-all-closed", () => {});
  app.on("before-quit", () => { quitting = true; setup?.kill(); brain?.stdin.end(); });
}
