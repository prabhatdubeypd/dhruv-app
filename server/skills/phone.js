import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { getSecret, hasSecret } from "../secrets.js";
import { score } from "../match.js";

/* The owner's own Android phone, over a cable or Wi-Fi, after they tapped Allow on it. */
const ADB = [join(process.env.LOCALAPPDATA || "", "Android/Sdk/platform-tools/adb.exe"), "C:/platform-tools/adb.exe"].find(existsSync);
const adb = (args, input) => new Promise((res, rej) => {
  if (!ADB) return rej(new Error("Google's phone tool isn't on this laptop"));
  const c = spawn(ADB, args, { windowsHide: true }); let o = ""; const t = setTimeout(() => c.kill(), 12000);
  c.stdout.on("data", (d) => (o += d)); c.on("error", rej); c.on("close", () => { clearTimeout(t); res(o.trim()); }); c.stdin.end(input || "");
});
const sh = (cmd) => adb(["shell"], cmd + "\nexit\n");
async function phone() {
  const l = (await adb(["devices"])).split("\n").slice(1).map((x) => x.trim().split(/\s+/)).filter((x) => x[1]);
  if (!l.length) throw new Error("No phone is connected");
  if (l.every((x) => x[1] === "unauthorized")) throw new Error("Tap Allow on your phone first");
  if (!l.some((x) => x[1] === "device")) throw new Error("Your phone isn't answering");
}
const locked = async () => /mDreamingLockscreen=true|isKeyguardShowing=true|mShowingLockscreen=true/.test(await sh("dumpsys window | grep -E 'mDreamingLockscreen|isKeyguardShowing|mShowingLockscreen'"));
let failed = false;
export const phoneReset = () => { failed = false; };
export default [
  { name: "phone_unlock", desc: "Unlock the owner's connected Android phone", params: {}, prepare: async (a) => { if (!hasSecret("phonePin")) throw new Error("Save your phone PIN in Settings first"); if (failed) throw new Error("The last try didn't work, so I stopped to keep your phone from locking. Save the PIN again to retry"); await phone(); return a; }, run: async () => {
    await sh("input keyevent KEYCODE_WAKEUP"); await new Promise((r) => setTimeout(r, 700));
    if (!(await locked())) return { say: "Your phone is already open." };
    const pin = await getSecret("phonePin"); if (!/^\d{4,16}$/.test(pin)) return { say: "The saved PIN must be numbers only." };
    await sh("wm dismiss-keyguard"); await new Promise((r) => setTimeout(r, 900));
    await sh(`input text ${pin}`); await sh("input keyevent KEYCODE_ENTER"); await new Promise((r) => setTimeout(r, 1500));
    if (await locked()) { failed = true; return { say: "Your phone didn't accept it. I tried once and stopped." }; } return { say: "Phone unlocked." }; } },
  { name: "phone_lock", desc: "Lock the phone", params: {}, run: async () => { await phone(); await sh("input keyevent KEYCODE_SLEEP"); return { say: "Phone locked." }; } },
  { name: "phone_open_app", desc: "Open an app on the phone", params: { name: "app" }, run: async ({ name }) => { await phone(); const l = (await sh("cmd package query-activities --brief -a android.intent.action.MAIN -c android.intent.category.LAUNCHER")).split("\n").map((x) => x.trim()).filter((x) => /^[\w.]+\/[\w.$]+$/.test(x)); const hit = l.map((c) => ({ c, s: Math.max(...c.split("/")[0].split(".").map((w) => score(name, w))) })).sort((a, b) => b.s - a.s)[0]; if (!hit || hit.s < 0.75) return { say: `I can't find ${name} on your phone.` }; await sh(`am start -n '${hit.c}'`); return { say: `Opening ${name} on your phone.` }; } },
  { name: "phone_battery", desc: "Phone battery", params: {}, run: async () => { await phone(); const m = (await sh("dumpsys battery")).match(/level: (\d+)/); return { say: m ? `Your phone is at ${m[1]} percent.` : "I can't read it." }; } },
  { name: "phone_find", desc: "Make the phone louder and wake it, to find it", params: {}, run: async () => { await phone(); await sh("input keyevent KEYCODE_WAKEUP; for i in 1 2 3 4 5 6 7 8; do input keyevent KEYCODE_VOLUME_UP; done; am start -a android.intent.action.SHOW_ALARMS"); return { say: "I woke your phone and turned it up." }; } },
];
