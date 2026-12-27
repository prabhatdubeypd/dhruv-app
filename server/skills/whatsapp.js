import { win, windows, front } from "./laptop.js";
import { ps } from "../ps.js";
import { score, norm, latin } from "../match.js";

/* Works inside the user's own WhatsApp app, the way a person would: search a name, open the chat, press the button.
   The chat's own title is checked again before anything is sent or anyone is called. */
const UIA = `Add-Type -AssemblyName UIAutomationClient,UIAutomationTypes,System.Windows.Forms
$AE=[Windows.Automation.AutomationElement]; $CT=[Windows.Automation.ControlType]; $root=$AE::FromHandle([IntPtr][long]$a.id)
function By($t){ @($root.FindAll('Descendants',(New-Object Windows.Automation.PropertyCondition($AE::ControlTypeProperty,$t)))) }
function Val($e){ $o=$null; if($e.TryGetCurrentPattern([Windows.Automation.TextPattern]::Pattern,[ref]$o)){ $o.DocumentRange.GetText(6000) } elseif($e.TryGetCurrentPattern([Windows.Automation.ValuePattern]::Pattern,[ref]$o)){ $o.Current.Value } }
function Put($e,$v){ $o=$null; [void]$e.TryGetCurrentPattern([Windows.Automation.ValuePattern]::Pattern,[ref]$o); $o.SetValue($v) }
function Press($e){ $o=$null; if($e.TryGetCurrentPattern([Windows.Automation.InvokePattern]::Pattern,[ref]$o)){ $o.Invoke(); $true } else { $false } }
function SearchBox { By $CT::Edit | Where-Object { $_.Current.Name -notmatch '^Type a message' } | Select-Object -First 1 }
function MsgBox { By $CT::Edit | Where-Object { $_.Current.Name -match '^Type a message' } | Select-Object -First 1 }
function Title { $h=By $CT::Button | Where-Object { $_.Current.Name -match '^(Contact|Group|Profile) (info|details) ?' } | Select-Object -First 1; if($h){ ($h.Current.Name -replace '^(Contact|Group|Profile) (info|details) ?','').Trim() } else { $m=MsgBox; if($m){ ($m.Current.Name -replace '^Type a message( to (group )?)?','').Trim() } } }
function InFront { for($z=0;$z -lt 4;$z++){ if(IsFront){ return $true }; [void][GWin]::Front([long]$a.o); Start-Sleep -Milliseconds 150 }; IsFront }
function IsFront { $p=0; [void][GWin]::GetWindowThreadProcessId([GWin]::GetForegroundWindow(),[ref]$p); try { (Get-Process -Id $p).ProcessName -match '^WhatsApp' } catch { $false } }
`;
const TIME = /\s*(?:\d{1,2}:\d{2}(?:\s*[ap]\.?m\.?)?|yesterday|today|(?:mon|tues|wednes|thurs|fri|satur|sun)day|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4})$/i;
export const titleOf = (cell) => cell.replace(/[\u200e\u200f\u202a-\u202e]/g, "").trim().replace(TIME, "").trim();
const FAMILY = [["Mummy", "Mom", "Mumma", "Maa", "Mammi", "Mother", "Mum"], ["Papa", "Dad", "Daddy", "Father", "Pitaji"], ["Bhai", "Bhaiya", "Brother"], ["Didi", "Sister", "Behen", "Di"]];
/** What to look for: the name as said, how it sounds in English letters, and family words that mean the same person. */
export function lookFor(said) {
  const heart = /\b(?:heart|dil)\b|हार्ट|दिल|\u2764/iu.test(said), extra = /[\s,]*(?:with|which has|having)?(?: an?| the)?(?: (?:red|big|blue|black|white|लाल))?[\s,]*(?:heart|dil|हार्ट|दिल)(?: ?(?:emoji|wali|wala|sign|इमोजी|वाली))*\s*$/iu;
  const name = said.replace(/[\u2764\ufe0f]/gu, "").replace(extra, "").replace(/^(?:my|meri|mere|mera|मेरी|मेरे) /iu, "").replace(/ (?:ji|जी)$/iu, "").trim() || said, l = norm(latin(name));
  const kin = FAMILY.find((f) => f.some((w) => norm(w) === l || (l.length > 3 && score(l, w) >= 0.8)));
  return { heart, name, tries: [...new Set([name, ...(kin || []), l].filter(Boolean))].slice(0, 7), kin: kin || [] };
}
/** Picks the chat that was meant. Returns { hit } or { many } when two people fit equally. */
export function choose(want, titles) {
  const l = [...new Set(titles)].map((t) => { const all = norm(latin(want.name)).split(" "), own = norm(t).split(" "), s = Math.max(score(want.name, t), ...want.kin.map((k) => score(k, t) - 0.04)) + (all[0] && all.every((w) => own.includes(w)) ? 0.05 : 0); // "Priya" means Priya Own before Priyanka.
    return { t, s: s + (want.heart && /\p{Extended_Pictographic}/u.test(t) ? 0.15 : 0) }; }).filter((x) => x.s >= 0.75).sort((a, b) => b.s - a.s);
  if (!l.length) return {};
  const same = l.filter((x) => l[0].s - x.s < 0.03);
  return same.length > 1 ? { many: same.map((x) => x.t).slice(0, 4) } : { hit: l[0].t };
}
/** Several people fit. The names go along, so "the first one" or the full name is enough to go on. */
export const unclear = (many) => Object.assign(new Error(`I found ${many.join(" and ")}. Say the full name of the one you want`), { many });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** WhatsApp's window, opened and in front. */
async function app() {
  const seen = async () => { const l = await windows(); return { outer: l.find((x) => /^WhatsApp/i.test(x.app)), inner: l.find((x) => x.app === "msedgewebview2" && /whatsapp/i.test(x.title)) }; };
  let w = await seen();
  if (!w.outer || !w.inner) { await ps("Start-Process 'whatsapp:'").catch(() => { throw new Error("WhatsApp isn't installed on this laptop"); }); for (let i = 0; i < 30 && !(w.outer && w.inner); i++) { await sleep(500); w = await seen(); } }
  if (!w.outer) throw new Error("WhatsApp didn't open"); if (!(await front(w.outer.id))) await front(w.outer.id);
  if (!w.inner) { await sleep(600); w = await seen(); }
  const id = (w.inner || w.outer).id;
  const [ok] = await win(UIA + "for($k=0;$k -lt 40;$k++){ if(SearchBox){ 'ok'; break }; Start-Sleep -Milliseconds 300 }", { id }, 30000);
  if (ok !== "ok") throw new Error("WhatsApp is open, but I can't see its search box. Is it signed in");
  return { id, o: w.outer.id };
}
/** Opens one person's chat by name and returns the exact title WhatsApp shows. */
export async function openChat(said) {
  const want = lookFor(said), { id, o } = await app();
  for (const q of want.tries) {
    const cells = await win(UIA + `$s=SearchBox; Put $s ''; Put $s $a.q; $old=-1; $seen=''
for($k=0;$k -lt 12;$k++){ Start-Sleep -Milliseconds 220; $n=(By $CT::DataItem | ForEach-Object { $_.Current.Name }) -join '|'; if($n -eq $seen -and $k -gt 1){ break }; $seen=$n }
$w=[Windows.Automation.TreeWalker]::ControlViewWalker
By $CT::DataItem | Where-Object { $_.Current.Name -and $_.Current.Name.Length -lt 90 } | ForEach-Object { $_.Current.Name } | Select-Object -Unique -First 60`, { id, q }, 25000);
    const { hit, many } = choose({ ...want, name: q === want.name ? q : want.name, kin: want.kin }, cells.map(titleOf).filter(Boolean));
    if (many) throw unclear(many);
    if (!hit) continue;
    const [t] = await win(UIA + `if(-not (InFront)){ 'behind'; return }
$c=By $CT::DataItem | Where-Object { $_.Current.Name -replace '[\\u200e\\u200f\\u202a-\\u202e]','' | ForEach-Object { $_.StartsWith($a.t) } } | Sort-Object { $_.Current.Name.Length } | Where-Object { -not [double]::IsInfinity($_.Current.BoundingRectangle.X) } | Select-Object -First 1
if(-not $c){ 'none'; return }
$b=$c.Current.BoundingRectangle; $was=[Windows.Forms.Cursor]::Position; [void][GWin]::SetCursorPos([int]($b.X+[Math]::Min(40,$b.Width/2)),[int]($b.Y+$b.Height/2)); [GWin]::mouse_event(2,0,0,0,[UIntPtr]::Zero); [GWin]::mouse_event(4,0,0,0,[UIntPtr]::Zero); Start-Sleep -Milliseconds 120; [void][GWin]::SetCursorPos($was.X,$was.Y)
for($k=0;$k -lt 14;$k++){ Start-Sleep -Milliseconds 250; $t=Title; if($t -and ($t -eq $a.t -or $t.StartsWith($a.t) -or $a.t.StartsWith($t))){ break } }
$s=SearchBox; if($s){ Put $s '' }; "$t"`, { id, o, t: hit }, 20000);
    if (t === "behind") throw new Error("Another window came in front, so I stopped");
    if (t && t !== "none" && norm(t) === norm(hit) && (norm(t) || t === hit)) return { id, o, title: t };
  }
  await win(UIA + "$s=SearchBox; if($s){ Put $s '' }", { id }).catch(() => {});
  throw new Error(`I can't find ${want.name} in your WhatsApp`);
}
/** Writes and sends. Enter is pressed only when the right chat is open and exactly these words are in its box. */
export async function sendIn({ id, o, title }, text, dry = false) {
  const [r] = await win(UIA + `if((Title) -ne $a.t){ 'moved'; return }
$m=MsgBox; if(-not $m){ 'nobox'; return }; $flat={ param($x) ("$x" -replace '[\\s\\u200b\\ufeff\\u00a0]+',' ').Trim() }
$before=& $flat (Val $m); if($before -and $before -notmatch '^Type a message'){ 'draft'; return }
if(-not (InFront)){ 'behind'; return }
$keep=$null; try { $keep=[Windows.Forms.Clipboard]::GetText() } catch {}
$m.SetFocus(); Start-Sleep -Milliseconds 200; [Windows.Forms.Clipboard]::SetText($a.x); [Windows.Forms.SendKeys]::SendWait('^v'); Start-Sleep -Milliseconds 500
if($keep){ [Windows.Forms.Clipboard]::SetText($keep) } else { [Windows.Forms.Clipboard]::Clear() }
$m=MsgBox; if((& $flat (Val $m)) -ne (& $flat $a.x)){ 'different'; return }
if($a.dry){ $m.SetFocus(); [Windows.Forms.SendKeys]::SendWait('^a{BACKSPACE}'); 'typed'; return }
if((Title) -ne $a.t -or -not (InFront)){ 'moved'; return }
$m.SetFocus(); [Windows.Forms.SendKeys]::SendWait('{ENTER}')
for($k=0;$k -lt 10;$k++){ Start-Sleep -Milliseconds 200; $v=& $flat (Val (MsgBox)); if(-not $v -or $v -match '^Type a message'){ 'sent'; return } }; 'unsure'`, { id, o, t: title, x: text, dry }, 20000);
  return r;
}
export async function callIn({ id, title }, video = false) {
  const [r] = await win(UIA + `if((Title) -ne $a.t){ 'moved'; return }
$b=By $CT::Button | Where-Object { $_.Current.Name -match $a.b } | Select-Object -First 1; if(-not $b){ 'nobutton'; return }; if(Press $b){ 'calling' } else { 'nobutton' }`, { id, t: title, b: video ? "^Video call" : "^Voice call" });
  return r;
}
