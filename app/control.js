/* While he reads the screen or uses the laptop, an orange frame shows it, a box marks what he is about to use, and one click stops him. */
import { BrowserWindow, screen, ipcMain, globalShortcut } from "electron";
import { join } from "node:path";
const KEYS = "Control+Alt+S";
export function makeControl({ root, halt }) {
  let w = null, ready = false, on = false, last = null, off, tooLong;
  const open = () => { w = new BrowserWindow({ show: false, frame: false, transparent: true, backgroundColor: "#00000000", hasShadow: false, resizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, focusable: false, alwaysOnTop: true, title: "Dhruv is working", webPreferences: { preload: join(root, "app/frame.cjs"), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false } });
    w.setContentProtection(true); // He must not read his own frame, and it is not in the user's screenshots either.
    w.setIgnoreMouseEvents(true, { forward: true }); w.webContents.setWindowOpenHandler(() => ({ action: "deny" })); w.webContents.on("will-navigate", (e) => e.preventDefault()); w.webContents.on("did-finish-load", () => { ready = true; if (on) paint(); }); w.on("closed", () => { w = null; ready = false; }); w.loadFile(join(root, "app/frame.html")); };
  const paint = () => { const b = w.getBounds(); let box = null; if (last.box) { const r = screen.screenToDipRect(null, last.box); box = { x: r.x - b.x, y: r.y - b.y, width: r.width, height: r.height }; } w.webContents.send("frame", { text: last.text, reading: last.reading, name: last.name, box }); last.box = null; if (!w.isVisible()) w.showInactive(); w.setAlwaysOnTop(true, "screen-saver", 1); };
  const hide = () => { on = false; clearTimeout(tooLong); globalShortcut.unregister(KEYS); w?.setIgnoreMouseEvents(true, { forward: true }); w?.hide(); };
  const stop = () => { if (!on) return; halt(); hide(); };
  ipcMain.on("frameMouse", (e, v) => { if (e.sender === w?.webContents) w.setIgnoreMouseEvents(!v, { forward: true }); }); ipcMain.on("frameStop", (e) => { if (e.sender === w?.webContents) stop(); });
  const num = (v) => Number.isFinite(v) && Math.abs(v) < 50000;
  return { get on() { return on; }, stop, show(m) {
    clearTimeout(off); if (!m?.on) { off = setTimeout(hide, 450); return; } // A short look is still long enough to be seen.
    const b = m.box && ["x", "y", "width", "height"].every((k) => num(m.box[k])) ? { x: Math.round(m.box.x), y: Math.round(m.box.y), width: Math.round(m.box.width), height: Math.round(m.box.height) } : null; last = { text: String(m.text || "").slice(0, 120), reading: !!m.reading, name: String(m.name || "Dhruv").slice(0, 40), box: b };
    if (!on) { on = true; if (!w) open(); const at = b ? screen.getDisplayNearestPoint(screen.screenToDipPoint({ x: b.x, y: b.y })) : screen.getDisplayNearestPoint(screen.getCursorScreenPoint()); w.setBounds(at.bounds); globalShortcut.register(KEYS, stop); }
    clearTimeout(tooLong); tooLong = setTimeout(hide, 6e5); if (ready) paint(); } };
}
