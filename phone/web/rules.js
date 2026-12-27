/* Things people say to a phone and not to a laptop. They are tried before the shared list. */
import { addRules } from "../../server/intents.js";
const DO = "(?: (?:do|karo|kar|kardo|dijiye|na|please|zara))*", T = "(?:torch|flash ?light|flash|tarch|torach|phlaish ?lait|phlaish)", P = "(?:phone|phon|fon|mobile|mobail)";
addRules((R) => [
  R(`(?:turn |switch )?(?:on )?(?:the |my )?${T}(?: on| chalu| jalao| jala do| on karo)?${DO}`, "torch", () => ({ on: true })), R(`(?:turn|switch) off (?:the |my )?${T}|${T} (?:off|band|bujhao|bujha do)${DO}`, "torch", () => ({ on: false })),
  R("(?:whats ?app|vhatsaep|vhatsap|vatsaep) (video )?(?:call|kol) (?:to )?(.+)|(video )?call (.+?) on whats ?app|(.+?) ko (?:whats ?app|vhatsaep|vhatsap|vatsaep) (?:par |pe )?(video |vidiyo )?(?:call|kol)" + DO, "whatsapp_call", (g) => ({ to: g(2) || g(4) || g(5), video: !!(g(1) || g(3) || g(6)) })),
  R("(?:please )?(?:call|dial|ring|phone) (?:to )?(.+?)(?: on (?:the )?phone)?", "phone_call", (g) => ({ to: g(1) })), R(`(.+?) ko (?:call|kol|${P})(?: karo| lagao| laga do| kar do| milao)`, "phone_call", (g) => ({ to: g(1) })),
  R("(?:send (?:an? )?)?(?:sms|text message|text) (?:to )?(.+?) (?:saying|that|ki) (.+)", "sms_send", (g) => ({ to: g(1), text: g(2) })),
  R("(?:go )?(?:back|pichhe|piche)(?: jao)?", "press_key", () => ({ key: "back" })), R("(?:go )?(?:to )?(?:the )?home(?: screen| jao)?", "show_desktop"), R("(?:show |open )?(?:recent|recents)(?: apps)?", "press_key", () => ({ key: "recents" })), R("(?:show|open|read)(?: me)?(?: my)? notifications?|notification (?:dikhao|dekho|padho)", "notifications"),
  R("scroll (down|up)|(?:niche|upar) (?:scroll )?(?:karo|jao)", "scroll", (g, l) => ({ way: /up/.test(l(0)) ? "up" : "down" })),
  R("(?:open (?:the )?camera|take (?:a )?(?:photo|picture|selfie)|(?:photo|foto) (?:khincho|lo))" + DO, "camera", () => ({ video: false })), R("(?:record|take|make)(?: a)? video|vidiyo banao", "camera", () => ({ video: true })),
  R("(?:navigate|take me|directions|directions? to|show (?:me )?(?:the )?way) ?(?:to )?(.+)|(.+?) (?:ka )?(?:rasta|raasta) (?:batao|dikhao)", "navigate", (g) => ({ to: g(1) || g(2) })),
  R(`(?:lock|lok)(?: my| the)?(?: ${P}| screen)?${DO}|${P} (?:ko )?(?:lock|lok|band)${DO}`, "lock_laptop"), R(`(?:unlock|open) (?:my )?${P}|(?:mera |mere )?${P} (?:ko )?(?:unlock|ana?lok|kholo|khol)${DO}`, "phone_unlock"),
  R(`(?:whats |what is |check |how much )?(?:the |my )?(?:${P} )?(?:battery|baitri|betri|bait[ae]?ri)(?: level| is left| left| kitni hai| kita?ni(?: bachi)? hai)?`, "battery"),
  R(`(?:shut ?down|turn off|switch off|restart|reboot)(?: the| my)? ?${P}?|${P} (?:band|restart)${DO}`, "power", () => ({ action: "menu" })),
]);
