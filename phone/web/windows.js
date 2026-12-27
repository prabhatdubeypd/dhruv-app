/* What the shared code asks of Windows, done the phone's way. */
import { call } from "./native.js";
import { best } from "../../server/match.js";
export const ps = async (s, a = {}) => { const url = a.u || (a.q ? `spotify:search:${a.q}` : ""); if (!url) throw new Error("I can't do that on the phone"); if (!(await call("url", { url }))) throw new Error("No app here can open that"); return []; };
export const psStop = () => {};
const SAME = { "insta": "Instagram", "fb": "Facebook", "yt": "YouTube", "browser": "Chrome", "mail": "Gmail", "email": "Gmail", "gallery": "Photos", "dialer": "Phone", "dialler": "Phone", "playstore": "Play Store", "x": "X", "twitter": "X" };
export async function findApp(name) { const l = await call("apps"), n = SAME[name.toLowerCase().trim()] || name; return best(n, l, (a) => a.name, 0.78) || best(name, l, (a) => a.name, 0.78); }
export async function openApp(name) { const a = await findApp(name); return a && (await call("launch", { pkg: a.pkg })) ? a.name : null; }
const none = async () => { throw new Error("I can't do that on the phone"); };
export const win = none, windows = async () => [], front = async () => false;
