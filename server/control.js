/* Shows on the screen that he is at work there: an orange frame, what he is doing, and a box on the thing he is about to use. */
import { live } from "./live.js";
import { settings } from "./store.js";
/* The user may have given him another name, and the frame says that one. */
const name = () => settings().botName;
let long = false;
/** `reading`: he only looks. */
export const showWork = (text, reading = false) => live.page({ type: "control", on: true, name: name(), text, reading });
/** Marks one thing, in real screen points, and leaves a moment to see it. */
export async function mark(b, text = "") { if (!b || !(b.w > 0) || !(b.h > 0)) return; live.page({ type: "control", on: true, name: name(), text, box: { x: b.x, y: b.y, width: b.w, height: b.h } }); await new Promise((r) => setTimeout(r, process.env.DHRUV_QUIET ? 0 : 260)); }
/** During a long job the frame stays between two steps. */
export const keepFrame = (on) => { long = on; if (!on) live.page({ type: "control", on: false }); };
export const endWork = () => { if (!long) live.page({ type: "control", on: false }); };
