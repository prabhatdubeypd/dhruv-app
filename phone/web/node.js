/* Stands in for the parts of Node his shared code mentions. His memory is the phone's own database. */
import { now } from "./native.js";
export const mkdirSync = () => {}, renameSync = () => {}, existsSync = () => false, readdirSync = () => [], writeFileSync = () => {}, fileURLToPath = () => "", join = (...a) => a.join("/"), MODELS = "", basename = (p) => String(p).split("/").pop();
const fix = (q) => q.replace("ON t.id=f.rowid", "ON t.id=f.docid").replace("ORDER BY rank", "ORDER BY t.id DESC");
export class DatabaseSync {
  exec() {} close() {}
  prepare(sql) { const q = fix(sql), run = (a) => now("sql", { q, a: a.map((x) => (x === undefined ? null : x)) }); return { all: (...a) => run(a), get: (...a) => run(a)[0], run: (...a) => { run(a); return {}; } }; }
}
export const getLlama = null, LlamaChatSession = null;
export default {};
