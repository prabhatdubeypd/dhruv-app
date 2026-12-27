/* The line between his brain and the phone. */
const N = window.DhruvNative, open = new Map(); let id = 0;
window.__done = (i, err, val) => { const p = open.get(i); open.delete(i); if (p) err == null ? p.ok(val) : p.no(new Error(err)); };
export const call = (what, args = {}) => new Promise((ok, no) => { open.set(++id, { ok, no }); N.call(id, what, JSON.stringify(args)); });
export function now(what, args = {}) { const r = JSON.parse(N.now(what, JSON.stringify(args))); if (r && r.error) throw new Error(r.error); return r; }
export const sleep = (ms) => call("sleep", { ms }); // The page's own clock slows down when it is hidden; the phone's doesn't.
export const locked = () => now("locked") === true;
const b64 = (u) => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
export const bytes = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

/* The internet goes through the phone, which allows only safe addresses. */
window.fetch = async (url, o = {}) => {
  const headers = { ...(o.headers || {}) }; let body; if (o.body != null) { const r = new Response(o.body), t = r.headers.get("content-type"); if (t && !Object.keys(headers).some((k) => /^content-type$/i.test(k))) headers["content-type"] = t; body = b64(new Uint8Array(await r.arrayBuffer())); }
  if (o.signal?.aborted) throw o.signal.reason;
  const go = call("http", { url: String(url), method: o.method || "GET", headers, ...(body ? { b64: body } : {}), ms: 60000 });
  const r = await (o.signal ? Promise.race([go, new Promise((_, no) => o.signal.addEventListener("abort", () => no(o.signal.reason), { once: true }))]) : go);
  return new Response(r.status === 204 || r.status === 304 ? null : bytes(r.b64), { status: r.status, headers: r.headers });
};
/* Just enough of Node's Buffer for the sound file sent to the online ears. */
class Buf extends Uint8Array { get v() { return (this._v ??= new DataView(this.buffer)); } write(s, at = 0) { for (let i = 0; i < s.length; i++) this[at + i] = s.charCodeAt(i); } writeUInt32LE(x, at) { this.v.setUint32(at, x, true); } writeUInt16LE(x, at) { this.v.setUint16(at, x, true); } writeInt16LE(x, at) { this.v.setInt16(at, x, true); } }
window.Buffer = { alloc: (n) => new Buf(n) };
window.process ??= { env: {} };
