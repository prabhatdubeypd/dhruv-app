import { live } from "../live.js";
import { ps } from "../ps.js";
import { best } from "../match.js";
import { settings } from "../store.js";

const WIN = `
if (-not ('GWin' -as [type])) { Add-Type -TypeDefinition @'
using System; using System.Text; using System.Collections.Generic; using System.Runtime.InteropServices;
public static class GWin {
  delegate bool CB(IntPtr h, IntPtr l);
  [DllImport("user32.dll")] static extern bool EnumWindows(CB c, IntPtr l);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint p);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int c);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern IntPtr FindWindow(string c, string t);
  [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint m, IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern void keybd_event(byte k, byte s, uint f, UIntPtr e);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, UIntPtr e);
  [DllImport("user32.dll")] public static extern bool LockWorkStation();
  [DllImport("dwmapi.dll")] static extern int DwmGetWindowAttribute(IntPtr h, int a, out int v, int s);
  public static List<object[]> All() { var r = new List<object[]>(); EnumWindows((h, l) => {
    int cloak; DwmGetWindowAttribute(h, 14, out cloak, 4);
    if (IsWindowVisible(h) && cloak == 0) { var s = new StringBuilder(400); GetWindowText(h, s, 400); uint p; GetWindowThreadProcessId(h, out p); if (s.Length > 0) r.Add(new object[]{ h.ToInt64(), s.ToString(), (int)p }); }
    return true; }, IntPtr.Zero); return r; }
  public static bool Front(long id) { var h = new IntPtr(id); if (IsIconic(h)) ShowWindow(h, 9); keybd_event(0x12,0,0,UIntPtr.Zero); SetForegroundWindow(h); keybd_event(0x12,0,2,UIntPtr.Zero); System.Threading.Thread.Sleep(150); return GetForegroundWindow() == h; }
}
'@ }
`;
export const win = (script, args, t) => ps(WIN + script, args, t);

/** Open windows, front first. Dhruv's own window is left out. */
export async function windows() {
  const r = await win(`[GWin]::All() | ForEach-Object { $n=''; try { $n=(Get-Process -Id $_[2]).ProcessName } catch {}; [pscustomobject]@{ id=$_[0]; title=$_[1]; app=$n } }`);
  return r.filter((w) => !/^Dhruv( |$)/.test(w.title) && !/^(Program Manager|Windows Input Experience|Settings Host)$/.test(w.title) && !/^(?:TextInputHost|seelen-ui|slu-service|TranslucentTB|MyDockFinder|NexusDock|RocketDock)$/i.test(w.app)); // Docks and bars are always in front, and nobody means them.
}
export const front = async (id) => (await win("[GWin]::Front($a.id)", { id }))[0];

let apps = null, at = 0, asking = null;
/** Windows takes seconds to list the apps, so the last list is used at once and a new one is fetched behind it. */
export async function appList(fresh = false) {
  if (!apps || fresh || Date.now() - at > 600000) asking ??= ps("Get-StartApps | ForEach-Object { [pscustomobject]@{ name=$_.Name; id=$_.AppID } }", {}, 30000).then((l) => { apps = l; at = Date.now(); return l; }).finally(() => { asking = null; });
  if (!apps || fresh) return asking; asking?.catch(() => {}); return apps;
}
const BROWSERS = /^(?:brave|chrome|msedge|firefox|opera|vivaldi|arc)$/i;
/** The windows somebody means by "Brave and Chrome", "all browsers" or one name. */
export function meant(name, list) {
  const one = (n) => { const k = best(n, Object.keys(ALIAS), (x) => x, 0.78), t = k ? ALIAS[k] : n, w = pickWindow(t, list) || (k && pickWindow(n, list)); return !w ? [] : BROWSERS.test(w.app) ? list.filter((x) => x.app === w.app) : [w]; };
  if (/^(?:this|the|current|ye|yeh|is)(?: (?:window|app|one|ko))*$/i.test(name.trim())) return { found: list.slice(0, 1), missing: list.length ? [] : ["anything"] };
  if (/^(?:(?:all|every|my|the|sab|sare|both|open|web) )*(?:browsers?|brauz?jh?ar)$/i.test(name.trim())) return { found: list.filter((w) => BROWSERS.test(w.app)), missing: [] };
  const whole = one(name); if (whole.length) return { found: whole, missing: [] };
  const parts = name.split(/\s*,\s*|\s+(?:and|aur|or|&)\s+/i).map((x) => x.replace(/^(?:and|aur) /i, "").trim()).filter(Boolean); if (parts.length < 2) return { found: [], missing: [name] };
  const got = parts.map((p) => [p, one(p)]); return { found: [...new Set(got.flatMap(([, w]) => w))], missing: got.filter(([, w]) => !w.length).map(([p]) => p) };
}
const ALIAS = { "vs code": "Visual Studio Code", vscode: "Visual Studio Code", code: "Visual Studio Code", chrome: "Google Chrome", kron: "Google Chrome", crone: "Google Chrome", krome: "Google Chrome", crome: "Google Chrome", karon: "Google Chrome", edge: "Microsoft Edge", explorer: "File Explorer", files: "File Explorer", "file manager": "File Explorer", calc: "Calculator" };
export async function findApp(name) { const k = best(name, Object.keys(ALIAS), (x) => x, 0.78), n = k ? ALIAS[k] : name; const found = best(n, await appList(), (x) => x.name, 0.72); return found || Date.now() - at < 60000 ? found : best(n, await appList(true).catch(() => []), (x) => x.name, 0.72); } // Perhaps it was installed just now.
export async function openApp(name) {
  const a = await findApp(name);
  if (!a) return null;
  await ps(`Start-Process explorer.exe ("shell:AppsFolder\\" + $a.id)`, { id: a.id });
  return a.name;
}
const findWindow = async (name) => pickWindow(name, await windows());
const pickWindow = (name, l) => { return best(name, l, (w) => w.title.split(/ [-–—|] /).pop(), 0.75) || best(name, l, (w) => w.app, 0.75) || l.find((w) => w.title.toLowerCase().includes(name.toLowerCase())); };

const AUDIO = `
if (-not ('GVol' -as [type])) { Add-Type -TypeDefinition @'
using System; using System.Runtime.InteropServices;
[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IVol { int a(); int b(); int c(); int d(); int SetMasterVolumeLevelScalar(float f, ref Guid g); int e(); int GetMasterVolumeLevelScalar(out float f); int h(); int i(); int j(); int k(); int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid g); int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m); }
[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IDev { int Activate(ref Guid i, int c, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object o); }
[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)] interface IEnum { int x(); int GetDefaultAudioEndpoint(int f, int r, out IDev d); }
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumr {}
public static class GVol {
  static IVol V() { IDev d; ((IEnum)new Enumr()).GetDefaultAudioEndpoint(0, 1, out d); var i = typeof(IVol).GUID; object o; d.Activate(ref i, 23, IntPtr.Zero, out o); return (IVol)o; }
  public static int Get() { float f; V().GetMasterVolumeLevelScalar(out f); return (int)Math.Round(f*100); }
  public static void Set(int p) { var g = Guid.Empty; V().SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(100, p))/100f, ref g); }
  public static bool Muted() { bool m; V().GetMute(out m); return m; }
  public static void Mute(bool m) { var g = Guid.Empty; V().SetMute(m, ref g); }
}
'@ }
`;
const num = (v) => { const n = parseInt(v, 10); if (!Number.isFinite(n)) throw new Error("I need a number"); return Math.max(0, Math.min(100, n)); };
const KEY = { play: 0xb3, pause: 0xb3, next: 0xb0, previous: 0xb1, stop: 0xb2 };

export default [
  { name: "open_app", desc: "Open an app on the laptop", params: { name: "app name" }, run: async ({ name }) => { const n = await openApp(name); if (!n) { const { siteFor, openUrl } = await import("./web.js"), u = siteFor(name); if (u) { await openUrl(u); return { say: `Opening ${name}.` }; } } return { say: n ? `Opening ${n}.` : `I can't find an app called ${name}.`, ok: !!n }; } },
  { name: "close_app", desc: "Close an app's window", params: { name: "app or window name" }, run: async ({ name }) => { const { found, missing } = meant(name, await windows()); if (!found.length) return { say: /browser/i.test(name) ? "No browser is open." : `${name} isn't open.`, ok: false }; for (const w of found) await win("[void][GWin]::PostMessage([IntPtr][long]$a.id, 0x10, [IntPtr]::Zero, [IntPtr]::Zero)", { id: w.id }); const names = [...new Set(found.map((w) => (BROWSERS.test(w.app) ? { msedge: "Edge" }[w.app.toLowerCase()] || w.app.replace(/^./, (c) => c.toUpperCase()) : "")))].filter(Boolean); return { say: `Closing ${names.length ? names.join(" and ") : name}.${missing.length ? ` ${missing.join(" and ")} isn't open.` : ""}`, ...(found.length > 1 ? { ok: false } : {}) }; } },
  { name: "switch_app", desc: "Bring an open window to the front", params: { name: "app or window name" }, run: async ({ name }) => { const w = await findWindow(name); if (!w) return { say: `${name} isn't open.` }; await front(w.id); return { say: `Here is ${name}.` }; } },
  { name: "list_windows", desc: "List the open windows", params: {}, run: async () => { const l = await windows(); return { say: l.length ? `You have ${l.length} windows open: ${l.slice(0, 6).map((w) => w.title.split(/ [-–—|] /).pop()).join(", ")}.` : "Nothing is open.", data: l.map((w) => w.title), private: true }; } },
  { name: "show_desktop", desc: "Minimise all windows", params: {}, run: async () => { await ps("(New-Object -ComObject Shell.Application).MinimizeAll()"); return { say: "Done." }; } },
  { name: "set_volume", desc: "Set the volume, 0 to 100, or change it with +10 or -10", params: { level: "number, +number or -number" }, run: async ({ level }) => {
    const s = String(level).trim(); const [now] = await ps(AUDIO + "[GVol]::Get()"); const v = /^[+-]/.test(s) ? num(now + parseInt(s, 10)) : num(s);
    await ps(AUDIO + "[GVol]::Mute($false); [GVol]::Set($a.v)", { v }); return { say: `Volume is ${v} percent.` }; } },
  { name: "get_volume", desc: "Tell the current volume", params: {}, run: async () => { const [v] = await ps(AUDIO + "[GVol]::Get()"); return { say: `Volume is ${v} percent.` }; } },
  { name: "mute", desc: "Mute or unmute the speakers", params: { on: "true to mute, false to unmute" }, run: async ({ on }) => { const m = String(on) !== "false"; await ps(AUDIO + "[GVol]::Mute([bool]$a.m)", { m }); return { say: m ? "Muted." : "Sound is on." }; } },
  { name: "set_brightness", desc: "Set screen brightness, 0 to 100, or +10 or -10", params: { level: "number, +number or -number" }, run: async ({ level }) => {
    const s = String(level).trim(); let v;
    if (/^[+-]/.test(s)) { const [now] = await ps("(Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightness | Select-Object -First 1).CurrentBrightness"); v = num(now + parseInt(s, 10)); } else v = num(s);
    v = Math.max(5, v);
    await ps("$m = Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightnessMethods | Select-Object -First 1; [void](Invoke-CimMethod -InputObject $m -MethodName WmiSetBrightness -Arguments @{ Timeout = [uint32]1; Brightness = [byte]$a.v })", { v }); return { say: `Brightness is ${v} percent.` }; } },
  { name: "battery", desc: "Battery level", params: {}, run: async () => { const [b] = await ps("Add-Type -AssemblyName System.Windows.Forms; $p=[Windows.Forms.SystemInformation]::PowerStatus; [pscustomobject]@{ p=[int]($p.BatteryLifePercent*100); on=\"$($p.PowerLineStatus)\" }"); return { say: b.p > 100 ? "I can't read the battery." : `Battery is ${b.p} percent${b.on === "Online" ? ", plugged in" : ""}.` }; } },
  { name: "screenshot", desc: "Take a screenshot and save it in Pictures", params: {}, run: async () => { const [f] = await ps(`Add-Type -AssemblyName System.Windows.Forms,System.Drawing
$b=[Windows.Forms.SystemInformation]::VirtualScreen; $i=New-Object Drawing.Bitmap $b.Width,$b.Height; $g=[Drawing.Graphics]::FromImage($i); $g.CopyFromScreen($b.Location,[Drawing.Point]::Empty,$b.Size)
$d=Join-Path ([Environment]::GetFolderPath('MyPictures')) 'Dhruv'; [void](New-Item -ItemType Directory -Force $d); $f=Join-Path $d ("screen-" + (Get-Date -Format 'yyyy-MM-dd-HHmmss') + '.png'); $i.Save($f); $g.Dispose(); $i.Dispose(); $f`); return { say: "Screenshot saved in Pictures, in the Dhruv folder.", path: f, light: "screen" }; } },
  { name: "media", desc: "Control music or video that is playing", params: { action: "play, pause, next, previous or stop" }, run: async ({ action }) => { const k = KEY[action]; if (!k) return { say: "I can play, pause, or skip." }; await win("[GWin]::keybd_event([byte]$a.k,0,0,[UIntPtr]::Zero); [GWin]::keybd_event([byte]$a.k,0,2,[UIntPtr]::Zero)", { k }); return { say: "Okay." }; } },
  { name: "lock_laptop", desc: "Lock the laptop", params: {}, run: async () => { await win("[void][GWin]::LockWorkStation()"); return { say: "Locked." }; } },
  { name: "radio", ask: true, desc: "Turn Wi-Fi or Bluetooth on or off", params: { which: "wifi or bluetooth", on: "true or false" }, confirm: (a) => `Turn ${/blue/i.test(a.which) ? "Bluetooth" : "Wi-Fi"} ${String(a.on) === "false" ? "off" : "on"}?`, run: async ({ which, on }) => {
    const kind = /blue/i.test(which) ? "Bluetooth" : "WiFi", state = String(on) === "false" ? "Off" : "On";
    const [r] = await ps(`Add-Type -AssemblyName System.Runtime.WindowsRuntime
$as=([WindowsRuntimeSystemExtensions].GetMethods() | Where-Object { $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation\`1' })[0]
function Wait-Op($o,$t){ $k=$as.MakeGenericMethod($t).Invoke($null,@($o)); [void]$k.Wait(8000); $k.Result }
[void][Windows.Devices.Radios.Radio,Windows.System.Devices,ContentType=WindowsRuntime]; [void][Windows.Devices.Radios.RadioAccessStatus,Windows.System.Devices,ContentType=WindowsRuntime]
[void](Wait-Op ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus]))
$r=(Wait-Op ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])) | Where-Object { "$($_.Kind)" -eq $a.kind } | Select-Object -First 1
if (-not $r) { 'none' } else { "$(Wait-Op ($r.SetStateAsync($a.state)) ([Windows.Devices.Radios.RadioAccessStatus]))" }`, { kind, state });
    return { say: r === "Allowed" ? `${kind === "WiFi" ? "Wi-Fi" : kind} is ${state.toLowerCase()}.` : "Windows didn't let me change that." }; } },
  { name: "power", ask: true, desc: "Shut down, restart or sleep the laptop", params: { action: "shutdown, restart or sleep" }, confirm: (a) => `${{ shutdown: "Shut down", restart: "Restart", sleep: "Put to sleep" }[a.action] || a.action} the laptop? Save your work first.`, run: async ({ action }) => {
    if (action === "sleep") { setTimeout(() => ps("Add-Type -AssemblyName System.Windows.Forms; [void][Windows.Forms.Application]::SetSuspendState('Suspend',$false,$false)").catch(() => {}), 3000); return { say: "Good night." }; }
    if (!["shutdown", "restart"].includes(action)) return { say: "I can shut down, restart or sleep." };
    await ps("shutdown.exe $a.f /t 15", { f: action === "restart" ? "/r" : "/s" }); live.offAt = Date.now() + 14000; return { say: "In fifteen seconds. Say cancel shutdown to stop it." }; } },
  { name: "hang_up", hidden: true, desc: "End a call", params: {}, run: async () => ({ say: "I can't end a call for you yet. Press the red button in WhatsApp.", hi: "कॉल मैं अभी नहीं काट सकता। WhatsApp में लाल बटन दबाइए।" }) },
  { name: "cancel_power", desc: "Cancel a shutdown or restart", params: {}, run: async () => { await ps("shutdown.exe /a"); return { say: "Cancelled." }; } },
  { name: "settings_page", desc: "Open a Windows settings page", params: { page: "display, sound, wifi, bluetooth, apps, update, battery or empty" }, run: async ({ page = "" }) => { const p = { display: "display", sound: "sound", wifi: "network-wifi", bluetooth: "bluetooth", apps: "appsfeatures", update: "windowsupdate", battery: "batterysaver" }[page] || ""; await ps("Start-Process ('ms-settings:' + $a.p)", { p }); return { say: "Opening settings." }; } },
  { name: "install_app", ask: true, desc: "Install an app with Windows' own installer", params: { name: "app name" }, confirm: (a) => `Install ${a.name} from the Windows app list?`, run: async ({ name }) => { await ps("Start-Process powershell.exe -ArgumentList '-NoExit','-NoProfile','-EncodedCommand',([Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes((\"winget install --name '\" + ($a.n -replace \"'\",\"''\") + \"' --interactive\"))))", { n: name.replace(/[^\p{L}\p{N} .+_-]/gu, "") }); return { say: `I started the installer for ${name}. Check its window.` }; } },
  { name: "remove_app", desc: "Open the page for removing apps", params: {}, run: async () => { await ps("Start-Process 'ms-settings:appsfeatures'"); return { say: "Here is your app list. Pick the one to remove." }; } },
];
export { settings };
