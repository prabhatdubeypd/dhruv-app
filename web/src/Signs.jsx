import { useEffect, useState } from "react";
import { shapeOf, learnSign, gapOf } from "./signs.js";

const KNOWN = [["Closed_Fist", "Fist"], ["Open_Palm", "Open hand"], ["Thumb_Up", "Thumb up"], ["Thumb_Down", "Thumb down"], ["Victory", "Two fingers"], ["Three", "Three fingers"], ["Pointing_Up", "One finger"], ["ILoveYou", "Rock sign"], ["Call", "Call me sign"]];
/** Teach him a sign of your own, or show him how you make one he already knows. Only numbers about the shape are kept. */
export default function Signs({ g }) {
  const mine = g.info.settings.mySigns, on = g.info.settings.handSigns && g.lights.camera, [what, setWhat] = useState(""), [as, setAs] = useState(""), [step, go] = useState(null), [note, tell] = useState("");
  const save = (l) => g.send({ type: "setting", key: "mySigns", value: l }), nameOf = (x) => (x.as ? `${KNOWN.find(([k]) => k === x.as)?.[1]}, the way you make it` : x.name);
  const { study } = g;
  useEffect(() => {
    if (!step) return; let t, looks = []; const end = () => { study.current = null; clearTimeout(t); };
    if (step.left) { t = setTimeout(() => go({ ...step, left: step.left - 1 }), 1000); return end; }
    study.current = (hands) => { if (hands.length === 1) looks.push(shapeOf(hands[0])); };
    t = setTimeout(() => { end(); const s = learnSign(looks); go(null); if (!s) return tell(looks.length < 12 ? "I couldn't see one hand clearly. More light helps. Try again." : "Your hand changed while I looked. Hold it still and try again."); const near = mine.find((x) => x.looks.some((q) => gapOf(q, s.looks[0]) < 0.12) && !(step.as && x.as === step.as)); if (near) return tell(`That looks the same as “${nameOf(near)}”. Use a different sign.`); save([...mine.filter((x) => (step.as ? x.as !== step.as : x.as || x.name !== step.name)), { name: step.name, as: step.as, ...s }].slice(-24)); tell(step.as ? "Learned. I'll know it better now." : `Learned. Show it for a moment, and I'll do “${step.name}”.`); setWhat(""); }, 2600); return end;
  }, [step]); // eslint-disable-line
  const ready = as || what.trim();
  return <div className="stack"><h3>Teach him a sign</h3><p className="lead">{on ? "Make any sign you like and say what it does. Or show him how you make one he already knows, so he sees yours better." : g.info.settings.handSigns ? "Waiting for the camera. Another app may be using it." : "Turn on hand control first."}</p>
    {on && <><label>Which sign<select value={as} disabled={!!step} onChange={(e) => setAs(e.target.value)}><option value="">A new one of mine</option>{KNOWN.map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></label>{!as && <label>What should he do<input value={what} disabled={!!step} maxLength={120} placeholder="open YouTube" onChange={(e) => setWhat(e.target.value)} /></label>}
      <button type="button" disabled={!ready || !!step} onClick={() => { tell(""); go({ left: 3, as, name: as || what.trim() }); }}>Show him</button></>}
    <p aria-live="polite" className={step ? "teach" : "note"}>{step ? (step.left ? `Make the sign… ${step.left}` : "Hold it. Move a little nearer and back.") : note}</p>
    {!!mine.length && <ul>{mine.map((x, i) => <li key={`${x.as}${x.name}`}><div>{nameOf(x)}</div><button type="button" className="x" aria-label={`Forget ${nameOf(x)}`} onClick={() => save(mine.filter((_, k) => k !== i))}>×</button></li>)}</ul>}</div>;
}
