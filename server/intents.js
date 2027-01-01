import { latin, score, lev, sound, norm } from "./match.js";
import { rules, WHOLE } from "./rules.js";

/* Everyday commands, understood without any AI. English, Hindi and Hinglish.
   Hindi is matched by its sound in English letters, then the person's own words are put back. */
const W = "(?:app|application|ap)";
const OPEN = "(?:kholo|khol|kholiye|kholna|kholdo|chalu|chalao|start|open)", DO = "(?: (?:do|karo|kar|kardo|dijiye|na|please|zara))*";
const VOL = "(?:volume|valyum|volyum|vol|sound|awaz|awaaz|avaj|avaz|avas|avaja)", BRI = "(?:brightness|braitnes|braitanes|roshni|screen light)";
const UP = "(?:up|louder|increase|raise|badhao|badha|badhav|tez|tej|jyada|zyada|upar)", DOWN = "(?:down|quieter|lower|decrease|reduce|kam|ghatao|dhima|dhire|niche)";
const R = (s, tool, args = () => ({})) => [new RegExp(`^(?:${s.replace(/aa/g, "a")})$`, "id"), tool, args];
/** "5 मिनट" as his clock reads it: "5 minutes". */
const span = (t) => t.replace(/\bmin[aiu]?t(?:e|on)?\b/g, "minutes").replace(/\bghant[ae]\b/g, "hours").replace(/\bsekand\b/g, "seconds");
const HAI = "(?: hai| hain)?", TELL = "(?: batao| bata do| sunao| suna do)?", TALK = (s, about) => R(s, "small_talk", () => ({ about }));
const SAY_ME = "(?:tumhen?|tumko|tujhe|apko|aapko)";
const LAP = "(?:laptop|la[iy]?patop|computer|kampyutar)";
/* "Shut down", the way the ears write it when it is said fast or in Hindi. He always asks first, so a wrong guess costs nothing. */
const SHUT = "(?:sh[ua]t|sh[ai]rt|short|sert|surt|sart|sara?|sata?|shata)[ -]?(?:down|daun|doun|dawn|dan|taun|town)";
const RULES = [
  R("(?:please )?(?:you )?(?:(?:are |re )?mov(?:e|ing)|spin|spinning)(?: is)? (?:too |very |so )?(slow|slower|slowly|fast|faster)(?: please)?|(slow|calm) down your (?:movement|moving|motion|spin)|(dhire|dheere|jaldi|tez) (?:hilo|ghumo|ghum)", "talk_style", (g, l) => ({ how: /too|very|so fast/.test(l(0)) ? (/fast/.test(l(0)) ? "move slower" : "move faster") : /slow|calm|dhire|dheere/.test(l(0)) ? "move slower" : "move faster" })),
  R("send (hi|hello|hey|good morning|good night|thank you|thanks|happy birthday) to (.+?)(?: on whats ?app)?", "whatsapp_send", (g) => ({ to: g(2), text: g(1) })),
  R("(?:add|schedule|set)(?: a| an| my)? (meeting|class|call|appointment|event|interview)(?: with (.+?))? ((?:on |at |today|tomorrow|kal|aj|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next ).+)", "calendar_add", (g) => ({ text: g(1) + (g(2) ? ` with ${g(2)}` : ""), when: g(3) })),
  /* Found in real talks: each of these used to do the wrong thing. */
  R("(?:please )?(?:(?:cut|end|kat|kat do|hang up|disconnect|drop)(?: the| this| my)? (?:call|kol|phone)|hang up|(?:call|kol|phone)(?: ko)? (?:kat|kaat|cut|end|band)(?: kar)?(?: do| de| karo| dijiye)?)(?: now)?", "hang_up"),
  R("(?:what )?time (?:it is|is it|it was)(?: now)?|what time it is(?: now)?|(?:kya|kitna) (?:time|samay) (?:hua|ho raha)(?: hai)?", "time"),
  R("(?:a(?:a|n)?j|abhi|kal) (?:ka |ki )?(?:weather|mausam|mosam|temperature)(?: kaisa| kya)?(?: hai| hoga| rahega)?(?: batao)?|(?:will|is) it (?:going to )?(?:rain|raining|be (?:hot|cold|sunny))(?: today| tomorrow| now)?|(?:a(?:a|n)?j |kal )?(?:barish|baarish) (?:hogi|ho rahi)(?: hai)?(?: kya)?|(?:whats |what is )?(?:the )?temperature(?: outside| now| today)*", "weather", () => ({ city: "" })),
  R("([a-z ]+?) (?:vs|versus) ([a-z ]+?) (?:ka )?(?:live )?score", "cricket", (g) => ({ team: g(1) })),
  R("(?:stop|end|band karo)(?: the| this)? (?:music|song|songs|gana|gane|sound|audio)|(?:music|song) (?:stop|band)" + DO, "media", () => ({ action: "pause" })),
  R("(?:screen|skrin)(?: ki| ka)? (?:roshni|light|brightness) (?:kam|ghatao|down|low)" + DO, "set_brightness", () => ({ level: "-15" })), R("(?:screen|skrin)(?: ki| ka)? (?:roshni|light|brightness) (?:badhao|barhao|jyada|zyada|tez|up|high)" + DO, "set_brightness", () => ({ level: "+15" })),
  R("(?:laptop|computer|system|pc)(?: ko)? (?:restart|reboot|ristart)" + DO, "power", () => ({ action: "restart" })),
  R("(?:subah|sham|sam|rat|raat|dopahar)? ?(\\d{1,2}(?::\\d{2})?) (?:baje|bje)(?: ka| ke liye)? alarm(?: lagao| laga do| set karo| set kar do)?", "remind", (g, l) => ({ text: "Wake up", when: `at ${l(0).match(/\d{1,2}(?::\d{2})?/)[0]} ${/sham|sam|rat|raat|dopahar/.test(l(0)) ? "pm" : "am"}` })),
  R("(?:read|show|open)(?: me)?(?: my| the)? (?:last|latest|newest|recent) (?:e ?)?mails?|do i have (?:any |a )?(?:new )?(?:e ?)?mails?|(?:koi )?(?:naya|nayi) (?:mail|email) (?:aya|aayi|ayi)(?: hai)?(?: kya)?", "email_check"),
  R("(?:check|test|whats|what is|kitni hai)?(?: my| the)? ?(?:internet|net|wifi) (?:speed|status)(?: check| test)?(?: karo| kya hai| kitni hai)?", "internet_check"),
  R("(?:go to|open|show)(?: the| your)? settings", "settings_page", () => ({ page: "" })),
  R("add (.+?) (?:to|in|on) (?:my |the )?(?:to ?do|task)s?(?: list)?", "todo", (g) => ({ text: g(1) })),
  R("(?:hey |hi )?(?:whats up|wassup|sup|how is it going|hows it going|how are you doing|kya hal(?: chal)?(?: hai)?|kya chal raha(?: hai)?)", "small_talk", () => ({ about: "how" })),
  R("(?:search|google)(?: for)?(?: on| in)? google(?: for)? (.+)|google (?:pe|par) (?:search|sarch)(?: karo| kar do)? (.+)", "web_search", (g) => ({ query: g(1) || g(2) })), R("(?:search|look) (?:for )?(.+?) for me", "web_search", (g) => ({ query: g(1) })),
  R("(?:(?:whats|what is|calculate|how much is) )?(\\d+(?:\\.\\d+)?) ?([+*/×÷-]) ?(\\d+(?:\\.\\d+)?)", "sum", (g, l) => ({ a: l(1), op: l(2), b: l(3) })),
  ...rules(R, { DO, TELL, HAI }),
  R(`(?:from now on )?(?:i(?:'ll| will| want to| would like to|'d like to)|can i|let me) (?:call|name) you (.+?)(?: from now on)?|(?:change|set) your name to (.+)|(?:your (?:new )?name is(?: now)?|call yourself|rename yourself(?: to)?|you are now) (?!what\\b)(.+)|main? ${SAY_ME} (.+?) (?:bulaunga|bulaungi|bulaoonga|kahunga|kahungi|bolunga|bolungi)|(?:tumhara|apka|aapka|tera) (?:naya )?na+m (?:ab se |ab |aj se )?(?!kya\\b)(.+?) (?:hai|hoga|rahega|rakh(?:ta|ti)? ?(?:do|raha|rahi|hun|hoon|dete hain)?.*)`, "rename_me", (g) => ({ name: (g(1) || g(2) || g(3) || g(4) || g(5)).replace(/(?: (?:from|now|on|today|onwards?))+$/i, "") })),
  R("(?:please |from now on |you can |just )*(?:call|address) me (?:as )?(?!when|later|back|if|at\\b|in\\b|on\\b|a\\b|an\\b|tomorrow|now)(.{2,60})|(?:ap |tum |tu )?(?:mujhe|mujhko) (.{2,60}?) (?:bulao|bulaya karo|bulaiye|kaho|kaha karo|kah kar bulao|keh kar bulao)", "call_me", (g) => ({ names: g(1) || g(2) })),
  R("(?:go on|carry on|continue|keep going|and then what)|(?:haan |ha )?(?:age|aage) (?:bolo|batao|bolte raho|bataiye|boliye)|(?:bolte raho|jari rakho)", "go_on"),
  R("(?:when|whenever|if) i say (.+?),? (?:then |you should |you |please )*((?:open|close|play|set|turn|start|mute|unmute|take|show|tell|read|put|volume|brightness|lock|pause|focus|remind|minimi[sz]e|maximi[sz]e|check|good|whats|what|how) ?.*)|(?:jab )?main? (.+?) (?:bolun|bolu|kahun|kahu) (?:to|tab) (.+)", "routine_add", (g) => ({ name: g(1) || g(3), steps: g(2) || g(4) })),
  R("(?:make|create|add)(?: a| new)* routine (?:called |named )?(.+?) (?:to|that|which|with) (.+)", "routine_add", (g) => ({ name: g(1), steps: g(2) })),
  R("(?:whats|what are|list|show|tell me)(?: me)?(?: my| the| your)* routines|(?:mere )?routines? (?:batao|dikhao)", "routines"),
  R("(?:delete|remove|forget)(?: the| my)? (?:routine (.+)|(.+?) routine)", "routine_remove", (g) => ({ name: g(1) || g(2) })),
  R("(?:please )?(?:repeat(?: that| it| again)?|say (?:that|it) again|come again|what did you (?:just )?say|(?:phir|fir) ?se (?:bolo|batao|kaho|bolna)|dobara (?:bolo|batao)|kya (?:bola|kaha)(?: tumne| apne)?)", "say_again"),
  R("copy (?:that|your answer|the answer|this answer|what you said)|(?:ye|yeh|isko|ise) copy (?:karo|kar do|kardo)", "copy_answer"),
  R("(?:read|tell me|whats|what is)(?: me)? (?:what (?:i|ive|i've|i have) copied|(?:in |on )?(?:my |the )?(?:clipboard|copied text))|what did i copy|(?:jo )?copy (?:kiya|kia)(?: hai)?(?: wo| vo| use)? (?:padho|sunao|batao)", "read_copied", () => ({ how: "aloud" })),
  R("(?:explain|summari[sz]e|translate|fix|answer)(?: me)? (?:what (?:i|ive|i've|i have) copied|(?:my |the )?(?:clipboard|copied text))(?: .*)?", "read_copied", () => ({ how: "explain" })),
  R("(?:put|move|snap|keep|send)(?: the| my)? (.+?)(?: window)? (?:on|to|in|at)(?: the| my)? (left|right)(?: side| half)?(?: of (?:the |my )?screen)?|(.+?) (?:ko )?(left|right|baye|bayen|daye|dayen)(?: side| taraf)?(?: me| mein| par| pe)? (?:karo|kar do|rakho|lagao|le jao)", "place_window", (g, l) => ({ name: g(1) || g(3), where: l(2) || l(4) })),
  R("(?:maximi[sz]e|make)(?: the| my)? (.+?)(?: window)?(?: full ?screen| bigger)|maximi[sz]e(?: the| my)? (.+)|(.+?) (?:ko )?(?:full ?screen|bada) (?:karo|kar do)", "place_window", (g) => ({ name: g(1) || g(2) || g(3), where: "full" })),
  R("minimi[sz]e(?: the| my)? (?!all\\b|everything\\b)(.+)|(.+?) (?:ko )?(?:minimi[sz]e|chhota) (?:karo|kar do)", "place_window", (g) => ({ name: g(1) || g(2), where: "minimise" })),
  R("(?:convert |how much is |whats |what is )?(\\d[\\d ]*(?:\\.\\d+)?) ?([a-z]+(?: dollars?| pounds| sterling)?) (?:in|to|into|equals how many|me|mein|men) ([a-z]+(?: dollars?| pounds| sterling)?)(?: (?:kitna|kitne|kitni)(?: hota| hote| hoti| hua)?(?: hai| hain)?)?", "convert", (g, l) => ({ amount: l(1).trim(), from: l(2), to: l(3) })),
  R("(?:how many) ([a-z]+) (?:are |is )?(?:in|for) (\\d[\\d ]*(?:\\.\\d+)?) ?([a-z]+)", "convert", (g, l) => ({ amount: l(2).trim(), from: l(3), to: l(1) })),
  R("(?:start |begin )?(?:a |my )?(?:focus|pomodoro)(?: mode| time| session| timer)?(?: (?:for )?(\\d+ (?:minutes?|hours?|min)))?|help me focus(?: for (\\d+ (?:minutes?|hours?|min)))?", "focus", (g) => ({ length: g(1) || g(2) || "" })),
  R("(start|begin|stop|end|check|read)(?: the| my| a)? stop ?watch|stop ?watch (start|stop|chalu|band|shuru)" + DO + "|(?:how long|whats|what is)(?: has it been| on(?: the)? stop ?watch| the stop ?watch(?: say)?)", "stopwatch", (g, l) => ({ action: /start|begin|chalu|shuru/.test(l(1) || l(2) || "") ? "start" : /stop|end|band/.test(l(1) || l(2) || "") ? "stop" : "check" })),
  R("(?:flip|toss)(?: a| the)? coin|(?:sikka|coin) (?:uchhalo|uchalo|flip karo|toss karo)|toss karo", "chance", () => ({ what: "coin" })),
  R("(?:roll|throw)(?: a| the)? (?:dice|die)|(?:pasa|dice) (?:pheko|fenko|phenko)", "chance", () => ({ what: "dice" })),
  R("(?:pick|choose|give me|tell me)(?: a| any| random)* number (?:between|from) (\\d+) (?:to|and) (\\d+)", "chance", (g) => ({ what: `${g(1)} to ${g(2)}` })),
  R("(?:choose|pick|decide)(?: one| between| for me)* (.+? (?:or|ya) .+)", "chance", (g) => ({ what: g(1) })),
  R("(?:how much |whats the |what is the )?(?:free |disk |my )*(?:storage|disk space|space)(?: is| do i have)?(?: left| free)?(?: on (?:my |the )?(?:laptop|computer|disk))?|(?:storage|space|jagah) kitn[iae] (?:bachi|bacha|khali|baki)(?: hai)?", "storage"),
  R(`(?:why is (?:my |the )?${LAP} (?:so )?slow|what(?:s| is) (?:slowing|making) (?:my |the )?${LAP}(?: down| slow)?|which app(?:s)? (?:is|are) using (?:the )?(?:most )?memory|${LAP} (?:slow|dhima) kyo?n?u? (?:hai|chal raha hai|ho gaya))`, "whats_slow"),
  R("(?:is (?:the |my )?(?:internet|wifi|net) (?:working|ok|on|slow|down)|am i online|check (?:the |my )?(?:internet|net|connection)|(?:internet|net) (?:chal raha|chal rahi|kaam kar raha)(?: hai)?(?: kya)?)", "internet_check"),
  /* Everyday talk that must work at once, with no key and no internet. */
  TALK(`(?:whats|what is|tell me|say|do you know) my name|who am i|mer[ae] na+m kya${HAI}|main? kaun (?:hun|hu|hoon)`, "me"),
  TALK(`(?:whats|what is) your name|who are you|(?:tumhara|apka|aapka|tera) na+m kya${HAI}|(?:tum|aap|ap|tu) kaun (?:ho|hain|hai)`, "you"),
  TALK("who (?:made|built|created) you|(?:tumhen?|apko|aapko|tujhe) kisa?ne ban[ay]+(?: hai)?", "maker"),
  TALK("(?:what (?:all )?can you do|help(?: me)?|what do you do)|(?:tum|aap|ap) (?:kya kya|kya) kar sak[ae]*te (?:ho|hain)", "can"),
  TALK("(?:hello|hi|hey|namaste|namaskar)(?: dhruv)?", "hello"),
  TALK("how are you(?: doing)?(?: today)?|(?:tum |aap |ap )?kaise (?:ho|hain)(?: tum| aap| ap)?", "how"),
  TALK("(?:thank you|thanks)(?: so much| a lot| very much)?(?: dhruv)?|dhanya?vad|shukriya", "thanks"),
  TALK("good night(?: dhruv)?|shubh ratri", "night"),
  TALK(`(?:tell me |say |tell )?(?:a |another )?joke|(?:ek |koi )?(?:aur )?(?:joke?|chutak[ua]la)${TELL}`, "joke"),
  R("(?:(?:whats|what is|calculate|how much is) )?(\\d+(?:\\.\\d+)?) (plus|minus|times|into|multiplied by|divided by|percent of|x|guna|jod|bhag)(?: by)? (\\d+(?:\\.\\d+)?)(?: kitna hota hai| kitna hai| kya hai)?", "sum", (g, l) => ({ a: l(1), op: l(2), b: l(3) })),
  R(`(?:abhi )?(?:time|samay|taim) (?:kya|kitna) (?:hua|ho gaya|ho raha)${HAI}|(?:what|which) day is (?:it|today)(?: today)?|aj (?:kaun ?sa |kya |kaun ?si )?(?:din|date|det|tarikh)(?: kya)?${HAI}`, "time"),
  R("(?:mujhe )?((?:(?:kal|aj|subah|sham|rat|dopahar)(?: ko)? )*\\S+ (?:minute|minat|minut|min|ghante|ghanta|baje|second|sekand)(?: baad| bad| me| men| mein| par)?) (?:mujhe )?(.+?)(?: ki| ka| ke liye)? (?:yad dil[aiyo]+n?a?|remind (?:karna|karo))", "remind", (g, l) => ({ when: span(l(1)), text: g(2) })),
  R("(.+?) ka (?:timer|taima?r)(?: lagao| laga do| lagado| set karo| chalu karo)?", "timer", (g, l) => ({ length: span(l(1)) })),
  R(`(?:${LAP} (?:ki )?)?(?:battery|bait[ae]?ri|betri) kita?ni(?: bachi| baki)?${HAI}`, "battery"),
  R("skrin(?:a)?sho?t(?: lo| le lo| lelo| khincho)?", "screenshot"),
  R(`${LAP} (?:ko )?lok(?: karo| kar do)?`, "lock_laptop"),
  R("(?:v[a-z]*i|wi)[ -]?(?:ph|f)[a-z]*i(?: ko)? (on|off|band|chalu)" + DO, "radio", (g, l) => ({ which: "wifi", on: /on|chalu/.test(l(1)) })),
  R("(?:gana|gane|music|song)(?: ko)? (?:roko|rok do|band)" + DO, "media", () => ({ action: "pause" })),
  R("(?:aga?la|next) (?:gana|song)" + "(?: chalao| lagao| bajao)?", "media", () => ({ action: "next" })), R("(?:pich+h?a?la|previous) (?:gana|song)(?: chalao| lagao| bajao)?", "media", () => ({ action: "previous" })),
  R("(.+?) (?:ka )?(?:gana|gane|song) (?:chalao|chala do|lagao|laga do|bajao|baja do|sunao|play karo)", "play", (g) => ({ query: g(1), where: "" })),
  R(`(?:aj ki |aj ka |taza )?(?:khabaren|khabren|khabar|samachar|news|nyuz)${TELL}(?: kya hai)?`, "news", () => ({ topic: "" })),
  R("(?:please )?(?:show|turn on|enable|start|give)(?: me)?(?: the| your)? ?(?:subtitles?|captions?|sabt[a-z]*tl?|sabat[a-z]*l)(?: on)?|(?:subtitles?|captions?|sabt[a-z]*tl?|sabat[a-z]*l) (?:on|dikhao|chalu|show|lagao)" + DO, "subtitles", () => ({ on: true })),
  R("(?:hide|turn off|disable|stop|remove)(?: the| your)? ?(?:subtitles?|captions?|sabt[a-z]*tl?|sabat[a-z]*l)(?: off)?|(?:subtitles?|captions?|sabt[a-z]*tl?|sabat[a-z]*l) (?:off|band|hatao|chhupao|mat dikhao)" + DO, "subtitles", () => ({ on: false })),
  R(`(?:${VOL})(?: ko| to| level| at| ki| par)* (\\d+)(?: percent| par| pe)?${DO}`, "set_volume", (g) => ({ level: g(1) })),
  R(`(?:set|make|turn|put)(?: the| my)? ${VOL}(?: to| at)? (\\d+)(?: percent)?`, "set_volume", (g) => ({ level: g(1) })),
  R(`(?:turn |make |set )?(?:it |the |my )?(?:${VOL} )?${UP}(?: (?:the )?${VOL})?${DO}`, "set_volume", () => ({ level: "+10" })),
  R(`(?:turn |make |set )?(?:it |the |my )?(?:${VOL} )?${DOWN}(?: (?:the )?${VOL})?${DO}`, "set_volume", () => ({ level: "-10" })),
  R(`(?:what(?:s| is) the )?${VOL}(?: level| kitna hai| kitni hai)?`, "get_volume"),
  R(`(?:set|make|turn|put)?(?: ?the| ?my)? ?${BRI}(?: ko| to| at)* (\\d+)(?: percent| par| pe)?${DO}`, "set_brightness", (g) => ({ level: g(1) })),
  R(`(?:turn |make )?(?:the |my )?(?:${BRI} ${UP}|${UP}(?: the)? ${BRI}|screen brighter)${DO}`, "set_brightness", () => ({ level: "+15" })),
  R(`(?:turn |make )?(?:the |my )?(?:${BRI} ${DOWN}|${DOWN}(?: the)? ${BRI}|screen darker)${DO}`, "set_brightness", () => ({ level: "-15" })),
  R("(?:mute|mute (?:the )?(?:sound|volume|laptop)|awaz band|avaj band)" + DO, "mute", () => ({ on: true })),
  R("(?:unmute|sound on|awaz chalu|avaj chalu)" + DO, "mute", () => ({ on: false })),
  R("(?:whats |what is |how much |check )?(?:the |my )?(?:laptop )?(?:battery|baitri|betri)(?: is left| level| left| kitni hai| kitna hai)?", "battery"),
  R("(?:take (?:a )?)?(?:screenshot|screen shot|skrinshot)(?: lo| le lo)?" + DO, "screenshot"),
  R("(?:lock (?:the |my )?(?:laptop|computer|pc|screen)|(?:laptop|computer) lock)" + DO, "lock_laptop"),
  R("(?:cancel|stop)(?: the)? (?:shut ?down|restart)|(?:shut ?down|restart) (?:cancel|roko)" + DO, "cancel_power"),
  R(`(?:${SHUT}|turn off|switch off|power off)(?: (?:the|my|this|ni|di|da|d))?(?: windows)?(?: laptop| computer| pc| system| la[a-z]*pt[a-z]*| ladakept| ${LAP})?(?: ko)?(?: now| right now| abhi| please)*${DO}|(?:${LAP}|computer|pc|system)(?: ko)? (?:band|off|oph|${SHUT})${DO}`, "power", () => ({ action: "shutdown" })),
  R("(?:restart|reboot)(?: the| my)?(?: laptop| computer| pc)?" + DO, "power", () => ({ action: "restart" })),
  R("(?:put (?:the |my )?(?:laptop|computer) to sleep|sleep (?:the )?(?:laptop|computer))|" + LAP + "(?: ko)? (?:sleep|sula)(?: mode)?(?: (?:me|mein|par|pe))?(?: dal| laga)?" + DO, "power", () => ({ action: "sleep" })),
  R("(?:turn|switch) (on|off)(?: the| my)? (wi ?fi|bluetooth)", "radio", (g) => ({ which: g(2), on: /on/i.test(g(1)) })),
  R("(?:turn |switch )?(wi ?fi|vai ?fai|bluetooth|blututh) (on|off|band|chalu)" + DO, "radio", (g, l) => ({ which: /b/i.test(l(1)) ? "bluetooth" : "wifi", on: /on|chalu/i.test(l(2)) })),
  R("(?:show (?:me )?(?:the )?desktop|minimi[sz]e (?:all|everything))", "show_desktop"),
  R("(?:whats|what is|what|which)(?: apps| windows)?(?: are| is)? open|list (?:the )?windows", "list_windows"),


  R("(?:send|write) (?:a )?whats ?app(?: message)? to (.+?) (?:saying|that says|that|message) (.+)", "whatsapp_send", (g) => ({ to: g(1), text: g(2) })),
  R("(?:whats ?app|message|text|msg) (.+?) (?:saying|that|ki) (.+)", "whatsapp_send", (g) => ({ to: g(1), text: g(2) })),
  R("(?:send|tell) (.+?) (?:a )?(?:whats ?app )?(?:message|on whats ?app)(?: saying| that)? (.+)", "whatsapp_send", (g) => ({ to: g(1), text: g(2) })),
  R("(.+?) ko (?:whats ?app|vhatsaep|vhatsap|vatsaep|message|mesej|maisej)(?: par| pe| message)*(?: karo| bhejo| bhej do| kar do| likho)(?: ki| ke)? (.+)", "whatsapp_send", (g) => ({ to: g(1), text: g(2) })),
  R("(?:open|launch|start) whats ?app and (?:then )?(video )?(?:call|khol|kol|kaul) (?:to )?(.+)", "whatsapp_call", (g) => ({ to: g(2), video: !!g(1) })),
  R("(?:open|launch|start) whats ?app and (?:then )?(?:send|message|text|tell) (?:a )?(?:message )?(?:to )?(.+?) (?:saying|that) (.+)", "whatsapp_send", (g) => ({ to: g(1), text: g(2) })),
  R("(?:open|launch|start) whats ?app and (?:then )?(?:search|find|open|show)(?: for)? (.+?)(?: (?:on|in)(?: whats ?app)?)?|(?:search|find) (?:for )?(.+?) (?:on|in) whats ?app", "whatsapp_open", (g) => ({ to: g(1) || g(2) })),
  R("(?:make a )?(?:video call|vidiyo kol) (?:to )?(.+?)(?: on whats ?app)?|(.+?) ko (?:video call|vidiyo kol)" + DO, "whatsapp_call", (g) => ({ to: g(1) || g(2), video: true })),
  R("open (?:and |& )?(?:then )?call (.+)|(?:open|find) (.+?) and (?:then )?call(?: (?:her|him|them|it))?", "whatsapp_call", (g) => ({ to: g(1) || g(2) })),
  R("(?:whats ?app )?(?:call|phone|ring) (?:to )?(.+?)(?: on whats ?app)?", "whatsapp_call", (g) => ({ to: g(1) })),
  R("(.+?) ko (?:whats ?app (?:par |pe )?)?(?:call|kol|phone|phon)(?: karo| lagao| laga do| kar do| milao)", "whatsapp_call", (g) => ({ to: g(1) })),
  R("(.+?) (?:ki|ka|ke) (?:whats ?app )?(?:chat|chait|chaet|chet) (?:kholo|khol do|dikhao|open karo)", "whatsapp_open", (g) => ({ to: g(1) })),
  R("open (?:my )?(?:whats ?app )?chat (?:with|of) (.+)|open (.+?)s? (?:whats ?app|chat)(?: on whats ?app)?", "whatsapp_open", (g) => ({ to: g(1) || g(2) })),
  R("(?:check|read|show)(?: me)?(?: my)?(?: new| unread)? (?:e ?mails?|mails?|inbox)|(?:mera |mere )?(?:mail|mel|email|imel) (?:check|dekho|dikhao)" + DO + "|any new (?:e ?)?mails?", "email_check"),
  R("(?:read|summari[sz]e)(?: me)?(?: the)?(?: last)? (?:e ?)?mail from (.+)", "email_read", (g) => ({ from: g(1) })),
  R("(?:send (?:an? )?)?(?:e ?)?mail (?:to )?(.+?)(?: (?:about|with subject) (.+?))? (?:saying|that says) (.+)", "email_send", (g) => ({ to: g(1), subject: g(2) || "Hello", text: g(3) })),
  R("(?:save|add) (?:contact )?([a-z ]+?)(?:s)? (?:number|phone)(?: is| as)? ([\\d ]{8,})|save contact ([a-z ]+?) ([\\d ]{8,})", "save_contact", (g) => ({ name: g(1) || g(3), phone: g(2) || g(4) })),

  R("(?:set (?:a )?)?timer (?:for |of )?(.+)|(?:set|start) (?:a |an )?(.+?) timer|(.+?) ka timer(?: lagao| lagado| set karo)?", "timer", (g) => ({ length: g(1) || g(2) || g(3) })),
  R("(?:remind me|set (?:a )?reminder)(?: to| that| about| for)? (.+?) every ?day (?:at )?(.+)", "remind", (g) => ({ text: g(1), when: `at ${g(2)}`, daily: true })),
  R("remind me every ?day (at .+?) to (.+)", "remind", (g) => ({ when: g(1), text: g(2), daily: true })),
  R("(?:remind me|set (?:a )?reminder)(?: to| that| about)? (.+?) ((?:in|at|by|tomorrow|after|today|tonight)\\b.*\\d.*|in (?:an?|half|one|two|five|ten).*)", "remind", (g) => ({ text: g(1), when: g(2) })),
  R("(?:remind me|set (?:a )?reminder) ((?:in|at|by|tomorrow|after|today).+?) (?:to|that|for|about) (.+)", "remind", (g) => ({ when: g(1), text: g(2) })),
  R("(?:mujhe )?(.*(?:minute|minat|minut|min|ghante|baje|second|sekand)(?: baad| bad| me| mein| par)?) (?:mujhe )?(?:yaad dilana|yad dilana|yaad dilao|yad dilao|remind karna)(?: ki| ke liye)? ?(.*)", "remind", (g, l) => ({ when: l(1), text: g(2) || "your reminder" })),
  R("(?:wake me(?: up)?|set (?:an )?alarm)(?: for)? ((?:at |tomorrow |in )?.+)", "remind", (g) => ({ text: "Wake up", when: /^\d/.test(g(1)) ? `at ${g(1)}` : g(1) })),
  R("(?:show|read|list|what are)(?: me)?(?: my)? reminders|(?:mere )?reminders?(?: batao| dikhao)?", "reminders"),
  R("(?:cancel|delete|remove|stop)(?: the| my)? (?:(all) (?:reminders?|timers?|alarms?)|(?:reminder|timer|alarm)(?: (?:for|to|about) (.+))?|(.+?) (?:reminder|timer|alarm))", "cancel_reminder", (g) => ({ text: g(1) || g(2) || g(3) || "timer" })),
  R("(?:take (?:a )?note|note(?: down)?|write down|make a note)(?: that)? (.+)|(.+) (?:note kar(?:o| lo)|likh lo)", "note", (g) => ({ text: g(1) || g(2) })),
  R("(?:read|show)(?: me)?(?: my)? notes|(?:mere )?notes(?: dikhao| batao)?", "notes"),
  R("(?:whats on|what is on|read|show)(?: me)?(?: my)? (?:to ?do|to do|task)(?: list|s)?|(?:my )?(?:to ?do|to do)(?: list)?", "todos"),
  R("add (.+?) (?:to|in|on) (?:my |the )?(?:to ?do|to do|task)(?: list)?", "todo", (g) => ({ text: g(1) })),
  R("(?:mark|tick)(?: off)? (.+?)(?: as)?(?: done| off)?|i (?:finished|did) (.+)", "todo_done", (g) => ({ text: g(1) || g(2) })),
  R("(?:add|put|schedule) (.+?) (?:to|in|on)(?: my| the)? calendar (.+)|schedule (.+?) ((?:at|on|tomorrow|today) .+)", "calendar_add", (g) => ({ text: g(1) || g(3), when: g(2) || g(4) })),
  R("(?:whats on|what is on|show|read|open)(?: me)?(?: my)? (?:calendar|schedule)(?: today)?|(?:my )?calendar", "calendar"),
  R("(?:give me )?(?:my |the )?(?:morning|daily)(?: summary| brief| update)|good morning|suprabhat|brief me", "morning"),
  R("(?:what(?:s| is)? )?(?:the )?time(?: is it| now)?|(?:k[ie]?ta?ne ba?je(?: hain| hai| hin| hn)?|(?:abhi )?(?:time|samay|taim)(?: kya hai| kya ho raha hai| batao)?)|what(?:s| is) (?:the |todays )?date(?: today)?|aaj(?: ki)? (?:date|tarikh)(?: kya hai)?", "time"),
  R("(?:what(?:s| is) |hows |how is )?(?:the |todays )?weather(?: like)?(?: today| now)?(?: (?:in|at|for) (.+))?|(?:a(?:a|n)?j (?:ka )?)?(?:mausam|mosam)(?: kaisa hai| batao| kya hai)?", "weather", (g) => ({ city: g(1) || "" })),
  R("(?:what(?:s| is) |tell me |read |give me )?(?:the |todays |top |latest )*(?:news|headlines|khabar|khabren|samachar)(?: today)?(?: (?:about|on) (.+))?(?: batao| sunao)?", "news", (g) => ({ topic: g(1) || "" })),

  R("(?:remember|yaad rakho|yad rakho|yaad rakhna|yad rakhna)(?: that| ki)? (.+)", "remember", (g) => ({ fact: g(1) })),
  R("(my city is .+)", "remember", (g) => ({ fact: g(1) })),
  R("(?:no )?(?:my name is) ([\\w]+(?: [\\w]+)?)(?: (?:and )?not .+)?|mera nam ([\\w]+(?: [\\w]+)?) hai", "my_name", (g) => ({ name: g(1) || g(2) })),
  R("forget (?:about |that |everything about )?(.+)|(.+) (?:bhool jao|bhul jao)", "forget", (g) => ({ about: g(1) || g(2) })),
  R("what do you (?:know|remember)(?: about me)?|(?:mere baare me|mere bare men) kya (?:pata|jante) (?:hai|ho)", "what_you_know"),
  R("what did (?:we|i) (?:talk|speak|discuss|say)(?: about)?(?: (.+))?|(?:kal )?(?:hamne|humne) kya baat ki(?: thi)?", "past_talk", (g) => ({ about: (g(1) || "yesterday").replace(/^about /i, "") })),

  R("(?:play|chalao|bajao) (.+?)(?: on (youtube|spotify))?|(.+?) (?:gaana |gana )?(?:bajao|baja do|play karo)", "play", (g) => ({ query: g(1) || g(3), where: (g(2) || "").toLowerCase() })),
  R("(pause|resume|next|previous|skip)(?: (?:the |this )?(?:song|music|video|track))?|(?:agla|next) (?:gaana|gana)|(?:gaana|gana|music) (?:roko|band)" + DO, "media", (g, l) => ({ action: { resume: "play", skip: "next" }[l(1)] || l(1) || "next" })),
  R("(?:search|google|look up)(?: for| google for)? (.+?)(?: on google)?|(.+?) (?:search|sarch|khojo|dhundo)" + DO, "web_search", (g) => ({ query: g(1) || g(2) })),
  R("(?:read|explain|summari[sz]e)(?: this)? (?:page|site|website) (\\S+)", "read_page", (g) => ({ url: g(1) })),

  R("(?:ask|tell) (claude|chat ?gpt|gemini|perplexity|grok|copilot)(?: to| about| that)? (.+)", "ask_ai", (g) => ({ ai: g(1).replace(/ /g, ""), request: g(2) })),
  R("(klaud|claude|chat ?gpt|gemini|jemini) (?:se|ko) (?:pucho|puchho|bolo|kaho)(?: ki)? (.+)", "ask_ai", (g, l) => ({ ai: l(1), request: g(2) })),
  R("open (claude|chat ?gpt|gemini|perplexity|grok|copilot)", "ask_ai", (g) => ({ ai: g(1).replace(/ /g, "") })),
  R("(?:list|show|what are)(?: me)?(?: my)? projects", "projects"),
  R("(?:run|start) (?:my |the )?(?:project (.+)|(.+?) project)", "run_project", (g) => ({ name: g(1) || g(2) })),
  R("open (?:my |the )?(?:project (.+)|(.+?) project)", "open_project", (g) => ({ name: g(1) || g(2) })),
  R("(?:git )?status (?:of|for) (.+?)(?: project)?|what changed in (.+?)(?: project)?", "git_status", (g) => ({ name: g(1) || g(2) })),
  R("push (?:my |the )?(.+?)(?: project)?(?: to github)?", "git_push", (g) => ({ name: g(1) })),

  R("(?:read|what is on|whats on|look at|explain)(?: my| the| this)? screen|(?:screen|skrin) (?:padho|dekho)", "ask_screen", () => ({ question: "" })),
  R("(?:click|press|tap)(?: on)?(?: the)? (enter|tab|escape|save|copy|paste|undo|refresh|backspace|page down|page up)(?: key)?", "press_key", (g) => ({ key: g(1) })),
  R("(?:click|tap)(?: on)?(?: the)? (.+?)(?: button| link)?|(.+?) (?:par|pe) klik" + DO, "click", (g) => ({ name: g(1) || g(2) })),
  R("type (.+)|(.+) type karo", "type_text", (g) => ({ text: g(1) || g(2) })),

  R("(?:find|search for|where is)(?: my| the| a)? ((?:\\S+ ){0,3}(?:resume|cv|biodata|pdf|documents?|photos?|assignment|report|presentation|ppt|certificate|marksheet|ticket))", "find_file", (g) => ({ name: g(1) })),
  R("(?:find|search for|where is)(?: my| the| a)? (?:file (?:called |named )?(.+)|(.+?) file)", "find_file", (g) => ({ name: g(1) || g(2) })),
  R("open(?: my| the)? (?:folder (.+)|(.+?) folder|(downloads|documents|desktop|pictures))", "open_folder", (g) => ({ name: g(1) || g(2) || g(3) })),
  R("open(?: my| the)? (?:file (.+)|(.+?) file|(.+\\.\\w{2,4}))", "open_file", (g) => ({ name: g(1) || g(2) || g(3) })),
  R("(?:read|summari[sz]e|explain)(?: my| the)? (?:file (.+)|(.+?) file|(.+\\.\\w{2,4}))", "read_file", (g) => ({ name: g(1) || g(2) || g(3) })),
  R("(?:delete|remove)(?: my| the)? (?:file (.+)|(.+?) file|(.+\\.\\w{2,4}))", "delete_file", (g) => ({ name: g(1) || g(2) || g(3) })),
  R("rename(?: my| the)?(?: file)? (.+?) (?:to|as) (.+)", "rename_file", (g) => ({ name: g(1), to: g(2) })),
  R("move(?: my| the)?(?: file)? (.+?)(?: file)? to(?: my| the)? (.+?)(?: folder)?", "move_file", (g) => ({ name: g(1), to: g(2) })),
  R("(?:make|create)(?: a| new)* file (?:called |named )?(.+?)(?: (?:saying|with) (.+))?", "make_file", (g) => ({ name: g(1), text: g(2) || "" })),

  R("install (.+)", "install_app", (g) => ({ name: g(1) })),
  R("(?:uninstall|remove) (?:the )?(?:app )?(.+)", "remove_app"),
  R("open (?:the )?(display|sound|wifi|bluetooth|apps|update|battery)? ?settings", "settings_page", (g) => ({ page: (g(1) || "").toLowerCase() })),
  R(`(?:close|quit|exit)(?: the| my)? (.+?)(?: ${W})?|(.+?)(?: ${W})? (?:ko )?(?:band|close)(?: karo| kar do| kardo)`, "close_app", (g) => ({ name: g(1) || g(2) })),
  R("(?:switch|go) to (?:the )?(?!sleep\\b|bed\\b)(.+)", "switch_app", (g) => ({ name: g(1) })),
  R(`(?:open|launch|start)(?: up| the| my)? (.+?)(?: ${W})?(?: please)?|(.+?)(?: ${W})? (?:ko )?${OPEN}${DO}`, "OPEN", (g, l) => ({ name: g(1) || g(2), ...(!l(1) && /chala/.test(l(0)) ? { play: true } : {}) })), // "Kesariya chalao" may be a song.
];


const NAME = "(?:dhruv[a-z]?|dh?rubh|dh?ero[vb]h?|dh?r[uo]+ph|dh?a?ru+ph?|truv|dhru|druv|druva|droov|dhroov|dhruw|dhruve|druve|droove|droof|dhruf|druf|dhrov|drov|dhrob|drub|d-?hruv|d-?hrov|d-?roof|hdhrov|dro|dharo|deharop|dhruvh|dhruo|dhruvu)";
const CALL = "(?:(?:hey|hi|ok|okay|hello|please|are|arey|suno|oye) )*(?:(?:wake up|wakeup|get up|utho|uth|oth|otho|uth jao|utho na|jago|jag jao|jag) )?";
const WAKE = new RegExp(`^${CALL}${NAME}(?: (?:wake up|utho|uth jao|jago|jag jao|suno))?(?: |$)`);
// Names that only sound close. They count when the rest is clearly for him.
const CLOSE = "drew|groove|truth|drove|drift|true|truv|trov|through|throw|draw|tuv|dho|dhayo|dru|the h-?truv|the truv|d8-? ?trub|d ?h ?r ?[ou] ?v|d ?a ?tro[bv]|d-a-trov|d8 trub";
const clean = (t) => t.normalize("NFC").replace(/[“”"!?,;:।؟،۔\u200b-\u200f]|\.(?=\s|$)|(?<=\p{L})['’](?=s\b)/gu, (m) => (/['’]/.test(m) ? "" : " ")).replace(/%/g, " percent").replace(/\s+/g, " ").trim();
/** English words the way Hindi letters spell them, and app names however they were heard. */
const BY_SOUND = { wtsp: "whatsapp", ytb: "youtube", sptf: "spotify" }, SPELT = { opan: "open", opana: "open", kail: "call", kol: "call", slip: "sleep", slipa: "sleep", sarch: "search", sarcha: "search", maisej: "message", mesej: "message", messej: "message", klos: "close", ple: "play", phon: "phone", fon: "phone", taimar: "timer", stop: "stop" };
const spelt = (x, s) => (/[\u0900-\u097F]/.test(x) ? BY_SOUND[sound(x)] || SPELT[s] || s : s);
/** Each word's sound, joined, with a way back to the person's own words. */
function sounded(t) {
  const w = clean(t).split(" "), at = [];
  let s = "";
  for (const x of w) { if (s) s += " "; const start = s.length; s += spelt(x, latin(x).toLowerCase().replace(/ /g, "").replace(/aa+/g, "a")); at.push([start, s.length]); }
  return { s, raw: ([a, b]) => { const i = at.findIndex((r) => r[1] > a), j = at.findLastIndex((r) => r[0] < b); return w.slice(i, j + 1).join(" "); }, rest: (n) => { const i = at.findIndex((r) => r[0] >= n); return i < 0 ? "" : w.slice(i).join(" "); } };
}
/* A name the user chose. Its spelling may come back a little different, so close ones count. */
let mine = "", mineRe = null;
export const nameIs = (n) => { mine = n === "Dhruv" ? "" : norm(n); mineRe = mine && new RegExp(`(^| )${mine.replace(/aa+/g, "a")}(?= |$)`, "g"); };
const near = (a) => { const b = mine.replace(/ /g, ""); if (a === b) return true; if (a[0] !== b[0] && !(b.length > 5)) return false; const n = 1 - lev(a, b) / Math.max(a.length, b.length), s = sound(a); return (b.length > 4 && n >= 0.75) || (s.length > 2 && s === sound(b) && n >= 0.5); };
function ownWake(text) {
  const x = sounded(text), lead = x.s.match(new RegExp(`^${CALL}`))[0].length, w = x.s.slice(lead).split(" "), n = mine.split(" ").length, words = clean(text).split(" ");
  for (const k of [n, n + 1, n - 1]) if (k > 0 && w.length >= k && near(norm(w.slice(0, k).join("")))) { const skip = words.length - w.length + k; return { rest: words.slice(skip).join(" ").replace(/^(?:wake up|utho|suno)$/i, "") }; }
  for (const k of [n, n + 1]) if (w.length > k && near(norm(w.slice(-k).join("")))) { const r = words.slice(0, -k).join(" "); if (/^(?:wake up|wakeup|utho|uth|jago|uth jao|hey|hi|ok|okay|hello)$/.test(x.s.split(" ").slice(0, -k).join(" "))) return { rest: "" }; if (rule(r)) return { rest: r }; }
  return null;
}
/** Is this for Dhruv? Gives back the words after his name. */
/** How the ears spell his name when this person says it, learned in Settings. */
let learned = [];
const plain = (t) => sounded(t).s.replace(/[^a-z0-9]+/g, " ").trim();
/** Is this a likely spelling of his name? Other words must never be learned as his name, or they would open him. The hard sounds have to agree. */
const HARD = { t: "d", p: "b", v: "b", w: "b", f: "b", n: "m", k: "g", q: "g", c: "g", z: "j", s: "j" };
const bones = (t) => plain(t).replace(/ph/g, "f").replace(/h/g, "").replace(/[aeiouy ]/g, "").replace(/./g, (c) => HARD[c] || c).replace(/(.)\1+/g, "$1");
const EVERYDAY = /^(?:run|ran|rain|room|rome|drum|true|tru|drew|drop|from|form|warm|farm|do|the|main|mein|man|men|no|now|new|ram ram)$/;
export function likeName(t) { const a = bones(t), b = bones(mineRe ? mine : "dhruv"), w = plain(t); if (EVERYDAY.test(w) && w !== plain(mineRe ? mine : "dhruv")) return false; return !!a && a[0] === b[0] && (a === b || (b.length > 2 && a.length > 1 && (b.startsWith(a) || lev(a, b) <= 1 && a.length >= b.length))); }
export const learn = (list) => { learned = list.map(String).filter(likeName); };
export const nameLike = (t) => { const s = plain(t).replace(/^(?:hey|hi|ok|okay|wake up|utho|uth) /, ""); return s && s.split(" ").length < 5 && s.length < 24 && !/^(?:hey|hi|ok|okay|yes|no|stop|thank you|you|the|a)$/.test(s) ? s : null; };
export function wake(text) {
  const mine = plain(text).replace(/^(?:hey|hi|ok|okay|wake up|utho|uth|suno) /, ""), own = learned.find((n) => mine === n || mine.startsWith(`${n} `));
  if (own) { const r = afterName(text); if (r || mine === own) return { rest: r }; const w = clean(text).split(" "); if (own.length > 4) return { rest: w.slice(-mine.slice(own.length + 1).split(" ").length).join(" ") }; }
  if (mineRe) return ownWake(text);
  const x = sounded(text), m = x.s.match(WAKE);
  if (m) return { rest: x.rest(m[0].length) };
  // Hindi ears run his name into the words around it: "ओठधरो", "सुनोधरो आवाज़ कम करो", "धो यूट्यूब खोलो".
  if (/^dr(?:oe|oo?|u)[fk]$/.test(x.s) || /^(?:u|o|a)th[ao]? ?(?:dha?ro?|dro)$/.test(x.s) || /^d[aeiou]*h?[aeiou]*r[aeou]+[bpv]$/.test(x.s) || /^dh?r[ou]+[bv]?h?s[uo]no$/.test(x.s)) return { rest: "" };
  const h = x.s.match(/^(?:s[uao]no? ?dh?a?r?o|dho|dro|dhro|dhayo|dharo) /); if (h && x.s.split(" ").length < 7) return { rest: x.rest(h[0].length) };
  const j = x.s.match(/^(?:he|hey|e|o|ai)d[ha]*r[uo]+(?:ph?|f|v|b|w)?a?(?: |$)/); if (j) return { rest: x.rest(j[0].length) }; // "हेदरूफ": hey and his name in one breath.
  const e = x.s.match(new RegExp(`^(.+?) ${NAME}$`));
  if (e) { const r = clean(text).split(" ").slice(0, -1).join(" "); if (/^(wake up|wakeup|utho|uth|jago|uth jao|jag jao)$/.test(e[1])) return { rest: "" }; if (rule(r)) return { rest: r }; }
  const c = x.s.replace(/\./g, " ").replace(/\s+/g, " ").match(new RegExp(`^(${CALL})(?:${CLOSE})(?: |$)`));
  if (c) { const r = afterName(text); if (r || (/(wake|get|uth|oth|jag)/.test(c[1]) && x.s.split(" ").length < 6)) return { rest: r }; }
  return null;
}
/** The request that follows a misheard name: the longest ending that is a command. */
export function afterName(text) { const w = clean(text).split(" "); for (let i = 1; i < Math.min(w.length, 7); i++) { const r = w.slice(i).join(" "), c = commands(r); if (c && c.some((x) => !/^(?:small_talk|sum|relax|cricket|health|undo|personality)$/.test(x.tool))) return r; } return ""; }
/** English ears turn "ध्रुव" into words like "Draw a" or "Drift". Worth hearing once more as Hindi. */
export const maybeHindi = (text) => /^\W*(?:wake up|hey)\b/i.test(text) && text.trim().split(/\s+/).length < 6 ? true : mineRe ? sound(text.trim().split(/\s+/)[0] || "")[0] === sound(mine)[0] : /^\W*(?:hey |he |ok |the |a )?(?:d|dh|t|th)r[a-z]*\b/i.test(text.trim());
/** Only his name, or a call and his name? "Drew", "true" and "through" sound close but lose the v at the end. After "hey" or "wake up" a close word is enough. */
export const lookalike = (t) => /^\W*(?:true|drew|through|threw|throw|draw|drum|dream|drop|group|crew|grew|brew|do|two|the|three)\W*$/i.test(t || "");
export function onlyName(text, taught = true) {
  if (!text) return false; const x = plain(text), call = x.match(/^(?:(?:hey|hi|ok|okay|hello|he|suno|are|arey|wake up(?: to)?|utho|uth|jago) ?)+(?=[dt])/)?.[0] || "", w = x.slice(call.length).replace(/ (?:wake up|utho|jago|suno|sono)$/, "");
  if (taught && learned.includes(w)) return true; if (mineRe) return !!ownWake(text);
  if (!call && lookalike(w)) return false;
  if (w.length > 9 || /^(?:drop|drum|trouble|travel|drag|drug|drugs|truck|trip|trap|troop|tribe|drive|driver)$/.test(w)) return false;
  return /^(?:dh?|t)[aeiou]*h?r[aeiou]+w?(?:[bvf]+t?|gh?|ph)[aeiou]?h?$/.test(w) || (!!call && /^(?:the )?(?:dh?|t)h?r[aeiou]+w?(?:[a-z]{0,2})$/.test(w)) || /^drift$/.test(w);
}
/** His name was heard as a sound at the start. The words only have to agree that it wasn't ordinary talk, like "she drew a picture". */
export function called(text) {
  const x = sounded(text).s, n = x.split(" ").length, r = afterName(text);
  if (r) return { rest: r };
  if (/^(?:i|he|she|we|they|you|it|this|that|my|our|do|did|can|tell|who|main|mein|vo|wo|ye|yeh|ham|hum|tum|aap)\b/.test(x)) return null;
  if (n <= 4) return onlyName(text) ? { rest: "" } : null;
  if (mineRe) return ownWake(text);
  return new RegExp(`^${CALL}(?:${NAME}|${CLOSE})(?: |$)`).test(x) ? { rest: clean(text).split(" ").slice(1).join(" ") } : null;
}
/** What the person really wrote, with its commas, question marks and signs, for words that go to someone else. */
function asWritten(text, part) {
  const src = text.trim().split(/\s+/), all = src.map((w) => clean(digits(w))), want = part.split(" ");
  for (let i = src.length - 1; i >= 0; i--) for (let j = src.length; all[i] && j > i; j--) if (all.slice(i, j).filter(Boolean).join(" ") === part) return src.slice(i, j).join(" ").replace(/^["“,:]+|["”,]+$/g, "");
  return want.length ? part : "";
}
const digits = (t) => t.replace(/(\d),(?=\d{2,3}(?!\d))/g, "$1"); // "20,000" is one number.
export function rule(text) {
  const x = sounded(digits(text).replace(/^(?:can you |could you |will you |please )+/i, "").replace(/ please[.!]?$/i, "").replace(/^(.*\bcall .+?) (?:on|in|now)[.!]?$/i, "$1"));
  for (const [re, tool, args] of RULES) {
    const m = re.exec(x.s);
    if (!m) continue;
    const g = (i) => (m.indices[i] ? x.raw(m.indices[i]) : undefined), l = (i) => m[i];
    const a = args(g, l, text); for (const k of ["text", "request", "fact", "details", "items", "topics", "value"]) if (a[k]) a[k] = asWritten(text, a[k]);
    return { tool, args: a };
  }
  return null;
}
const S = (t) => (mineRe ? sounded(t).s.replace(mineRe, "$1dhruv") : sounded(t).s);
/** "Open WhatsApp and": the person only paused. The rest is still coming. */
export const unfinished = (t) => /\S\s+(?:and|and then|then|aur|phir|और|और फिर|फिर)[\s.,…-]*$/iu.test(t);
/** The sentence stops on a word that needs another one: "call", "because", "मुझे". */
export const trailing = (t) => /(?:^|\s)(?:because|but|so|or|if|to|the|a|an|my|your|of|for|with|from|in|on|at|is|are|that|um+|uh+|like|and|call|message|matlab|kyunki|kyonki|lekin|agar|mujhe|mera|meri|mere|ki|ke|ka|toh?|लेकिन|क्योंकि|मतलब|अगर|मुझे|मेरा|मेरी|मेरे|कि|के|का|की|तो|या)(?:[\s,…-]|\.{2,})*$/iu.test(t);
/** Little sounds that mean "I'm listening, go on". */
export const isHmm = (t) => /^\W*(?:(?:h+m+|m+h*m+|uh ?huh|ok(?:ay)?|right|yeah|yes|achh?a|ha+n?(?: ji)?|ji|wow|nice|cool|oh|हम्म*|हूँ|अच्छा|हाँ|हां|जी|ठीक(?: है)?|ओके)[\s,.!।]*)+$/iu.test(t);
const bare = (t) => String(t).toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
/** Is this only his own voice, come back through the microphone? */
export const sounds = (heard, said) => { const h = bare(heard), s = new Set(bare(said)); return h.length > 0 && s.size > 0 && h.filter((w) => s.has(w)).length / h.length >= (h.length < 3 ? 1 : 0.7); };
/** The name in the answer to "What should I call you?". Empty when they would rather not, null when it was something else. */
export function nameFrom(t) {
  const x = String(t).trim().replace(/[.!?।,"“”]+/g, " ").replace(/\s+/g, " ").trim();
  if (/^(?:skip(?: it)?|no(?: thanks| thank you)?|later|nothing|not now|nahi|baad me(?:in)?|नहीं|बाद में|रहने दो)$/i.test(x)) return "";
  const m = /^(?:(?:hi|hello|ok|okay|well|um|हाँ|हां) )*(?:(?:you can |please |just )*call me|my name(?: is|'s|’s)|(?:i am|i'm|i’m|it's|it’s|this is)|mera na+m|(?:aap )?mujhe|मेरा नाम|(?:आप )?मुझे)\s+(.+?)(?:\s+(?:please|hai|है|bulao|bulaiye|bula sakte ho|kaho|bolo|kehna|बुलाओ|बुलाइए|कहो|कहिए|बोलो|कहना|कहकर बुलाओ))*$/i.exec(x), n = (m ? m[1] : x).trim();
  if (n.split(" ").length > (m ? 7 : 3) || n.length > 60 || !/\p{L}/u.test(n)) return null;
  if (!m && commands(x)) return null;
  return n.replace(/(^|\s)([a-z])/g, (_, a, b) => a + b.toUpperCase());
}
export const joined = (a, b) => `${a.replace(/[\s.,…-]+$/u, "")} ${b}`;
export const trimmed = (t) => t.replace(/(?:\s+(?:and|then|aur|phir|और|फिर))+[\s.,…-]*$/iu, "");
/** Speech models invent these lines out of silence or noise. Nobody said them. */
export const phantom = (t) => /^\W*(?:(?:thank you|thanks)(?: so much| very much)? for (?:watching|listening|viewing)|.*amara\.org.*|subtitles? by .*|(?:please )?(?:like(?:,? share)?,? and )?subscribe.*|(?:see you|i'll see you) in the next video|देखने के लिए (?:धन्यवाद|शुक्रिया)|(?:इस )?वीडियो को (?:लाइक|सब्सक्राइब).*|सब्सक्राइब.*)\W*$/iu.test(t);
const ORDER = [/^(?:the )?(?:first|1st|one|number one|pehl[aei]|pahl[aei])\b|(?:first|pehl[aei]|pahl[aei]) (?:one|wal[aei])|पहल[ाेी]/iu, /second|2nd|number two|dusr[aei]|doosr[aei]|दूसर[ाेी]/iu, /third|3rd|number three|tisr[aei]|teesr[aei]|तीसर[ाेी]/iu, /fourth|4th|number four|chauth[aei]|चौथ[ाेी]/iu];
/** Which of the names he just offered was meant: "the first one", or part of the name. */
export function picked(text, names) {
  if (text.split(/\s+/).length > 7) return null; const i = ORDER.findIndex((r) => r.test(text.trim())); if (i >= 0 && names[i]) return names[i];
  const l = names.map((n) => ({ n, s: Math.max(score(text, n), score(text.replace(/[-.]/g, ""), n.split(" ").slice(1).join(" "))) })).sort((a, b) => b.s - a.s); return l[0].s >= 0.6 && (!l[1] || l[0].s - l[1].s > 0.02) ? l[0].n : null;
}
export const isYes = (t) => /^(?:(?:yes|yas|of course|absolutely|definitely|go for it|bilkul|zarur|jarur|yeah|yep|yup|sure|ok|okay|han|ha|ji|ji han|theek hai|thik hai|do it|go ahead|send it|send|confirm|kar do|karo|bhej do|bhejo|please|dhruv)(?: |$))+$/.test(S(t));
/** "Don't ask me again for this" and "ask me first". What it is about, or "" when only "this" was said. */
export function trust(t) {
  const x = S(t).replace(/[^\p{L}\p{N} ]/gu, "").trim(); if (x.split(" ").length > 24) return null;
  const off = /\b(?:dont|do not|never|stop|no need to|need not|dont need to|without)(?: you)?(?: ever| need to| have to)? ask(?:ing)?\b|\b(?:dont|do not) need (?:my )?permi[sz]+ion|\b(?:puchh?o?|puchh?n[ae]|poochn[ae]|permi[sz]+ion|parmishan)(?: \w+){0,2} (?:mat|nahin?|zarurat nahin?|jarurat nahin?)\b|\b(?:mat|bina|na) (?:puchh?[a-z]*|poochh?[a-z]*|permi[sz]+ion|parmishan)\b|\bjust (?:shut ?down|restart|sleep|do it) when(?:ever)? i (?:say|tell|ask)\b/.test(x);
  const on = !off && /\b(?:always |please )?ask (?:me )?(?:first|before|again|every time|for permi[sz]+ion)\b|\bstart asking\b|\b(?:pehle|paha?le|hamesha)(?: mujha?se| mujh se| mere se)? (?:puchh?|pooch)[a-z]*\b|\bpuchh?[a-z]* (?:karo|ke karo|kar karo)\b/.test(x); if (!off && !on) return null;
  const what = /\b(?:anything|everything|any thing|kuch bhi|sab kuch)\b/.test(x) && !/close|band/.test(x) ? "all" : new RegExp(`\\b(?:${SHUT}|shutting down|shatadaun|(?:turn|turning|switch|switching|power) off)\\b`).test(x) || new RegExp(`${LAP}(?: ko)? band`).test(x) ? "power:shutdown" : /\b(?:restart|reboot|rista)/.test(x) ? "power:restart" : /\bsleep/.test(x) ? "power:sleep" : /\bclos(?:e|ing) (?:every|all)/.test(x) ? "close_all" : /\b(?:wi ?fi|bluetooth)\b/.test(x) ? "radio" : /\b(?:send|sending|message|messages|call|calling|calls|delete|deleting|email|emails|mail|whatsapp|pay|buy|post)\b/.test(x) ? "never" : "";
  return { on: on, what, now: off && /\b(?:without|bina)\b/.test(x) && !/\bwhen(?:ever)?\b/.test(x) && what.startsWith("power:") };
}
/** "Shut down" heard as something close to it. Then he asks, even when he may do it without asking. */
export const unsureOff = (t) => !/\b(?:shut ?down|sh[au]t ?a?daun|shatadaun|turn off|switch off|power off|band|off|oph)\b/.test(S(t));
/** The answer to "Shut down the laptop? Save your work first." People say "it's saved" or "yes, shut it down", and mean yes. */
export const agrees = (t, tool, args = {}) => {
  if (isYes(t)) return true; if (tool !== "power" || isNo(t)) return false; const x = S(t).replace(/[^\p{L}\p{N} ]/gu, "").trim(); if (/\b(?:not|dont|nahi|nahin|mat|but|wait|lekin|cancel|later|baad)\b/.test(x)) return false;
  if (/\b(?:saved|done|did|gaya|gya|diya|liya|chuka|chuki)\b/.test(x) && /^(?:(?:yes|ok|okay|han|ha|ji|its|it|is|i|have|ive|already|all|everything|my|the|work|files?|sab|sabkuch|kam|kaam|sev|save|saved|done|did|ho|gaya|gya|hai|kar|diya|liya|chuka|chuki|hun|now)(?: |$))+$/.test(x)) return true;
  const rest = x.replace(/^(?:(?:yes|yas|yeah|yep|ok|okay|han|ha|ji|please|sure)(?: |$))+/, ""), c = rest && commands(rest); if (rest !== x && c?.length === 1 && c[0].tool === "power" && c[0].args.action === args.action) return true;
  return new RegExp({ shutdown: "^(?:(?:shut|turn|switch) (?:it|this|the laptop|laptop) (?:down|off)|band)" + DO + "(?: now)?$", restart: "^restart (?:it|karo|kar do)(?: now)?$", sleep: "^(?:put it to sleep|sula do|sleep karo)$" }[args.action] || "^$").test(rest);
};
export const isNo = (t) => /^(?:no|wait|hold on|not (?:now|yet)|abhi nahi|ek minute?|nope|nahi|nahin|nah|na|mat|cancel|dont|don't|stop|ruko|rehne do|leave it|never mind|nevermind)(?: .*)?$/.test(S(t));
export const isStop = (t) => /^(?:(?:dhruv|hey|please|ok) )*(?:stop(?: it| talking)?|quiet|be quiet|shut up|chup(?: ho jao| raho)?|ruko|ruk jao|bas|enough)(?: dhruv)?$/.test(S(t));
export const isSleep = (t) => /^(?:(?:please|ok|now) )*(?:g[aou]+ ?l?a?t[aou]+ s[ck]*[ahl]?[aeiy]*l?[aeiy]+pa?|stop listening|dont listen|mute yourself|go away|leave me alone|sunna band(?: karo| kar do)?)(?: now)?(?: dhruv| dh?a?r[a-z]{1,4})?$/.test(S(t).replace(/-/g, " ")) || /^(?:go ?to (?:sleep|slip|slee[pv]e?)|sleep|good ?night|so jao|so ja|thats all|that is all|bye|bye bye|goodbye|shubh ratri|shubhratri|(?:now )?(?:you can )?(?:go to )?sleep(?: now)?)(?: now)?(?: dhruv| dh?a?r[a-z]{1,4})?$/.test(S(t).replace(/-/g, " ").replace(/^go tu /, "go to "));
/** "open chrome and turn the volume down" is two commands, if both halves make sense. */
/* Whole songs and players: "open YouTube and play any song" is one wish, and "play" is often misheard as "clay" or "place". */
const ANY = /^(?:(?:any|eni|eny|some|a|the|koi|koi bhi|kuch|kuchh|ek)\b ?)*(?:good |nice |random |achh?[ai] ?)*(?:songs?|music|gan[ae]|gane|something|sang|song)?$/;
function player(text) {
  const x = S(text).replace(/[.]/g, ""), own = (g) => { const w = clean(text).split(" "), i = x.lastIndexOf(g), a = x.slice(0, i).split(" ").length - 1; return i < 0 ? g : w.slice(a, a + g.split(" ").length).join(" "); }, put = (g, where) => ({ tool: "play", args: { query: ANY.test(S(g)) ? "" : own(g.trim()), where: where || "" } });
  const on = x.match(/^(youtube|spotify) (?:par|pe|per|pr|me|mein|se) (.+?)(?: (?:ka|ke|ki|wala))?(?: (?:gana|gane|gaana|gaane|song|songs))? (?:chalao|chala do|bajao|baja do|lagao|laga do|play karo|sunao|suna do)$/); if (on) return put(on[2], on[1]);
  let m = x.match(/^(?:open|opan|opn|launch|start) (?:up )?(youtube|yutyub|yutyoob|yutub|you tube|spotify|spotiphai|spotifai) (?:(?:and|end|en|an|n|aur|to|on|then|and then) )?(?:\S+ and )?(?:play|clay|place|pley|ple|plays?|chalao) (.+)$/); if (m) return put(m[2], /^s/.test(m[1]) ? "spotify" : "youtube");
  m = x.match(/^(youtube|yutyub|yutub|spotify|spotiphai)(?: ko)? (?:kholo|khol|open|chalu)(?: karo| kar do| do)? (?:aur|or|and) (.+?) (?:chalao|chala do|bajao|baja do|lagao|laga do|play karo|sunao)$/); if (m) return put(m[2].replace(/ (?:gana|gane|song)$/, ""), /^s/.test(m[1]) ? "spotify" : "youtube");
  m = x.match(/^(?:play|clay|place|pley) ((?:any|some|a|the)(?: \S+)? (?:song|songs|music)|music|songs?)(?: on (youtube|spotify))?$/); if (m) return put(m[1], m[2]);
  m = x.match(/^((?:koi(?: bhi)?|kuchh?|ek)(?: achh?a)?(?: sa)?)? ?(?:gana|gane|song|music) (?:chalao|chala do|bajao|baja do|lagao|laga do|sunao|suna do)$/); if (m) return put("");
  return null;
}
/** A command the laptop's own ears can be trusted with: no names in it that could be misheard. */
export const plainCommand = (t) => { const c = commands(t); return !!c && c.every((x) => /^(?:media|set_volume|get_volume|mute|time|battery|screenshot|set_brightness|small_talk|show_desktop|list_windows|lock_laptop|subtitles|say_again|copy_answer|read_copied|storage|whats_slow|internet_check|routines|reminders|notes|todos|calendar|morning)$/.test(x.tool) || (x.tool === "OPEN" && /^(?:youtube|gmail|google|whatsapp|chrome|google chrome|spotify|instagram|notepad|calculator|settings|netflix|brave|github|chatgpt)$/i.test(x.args.name)) || (x.tool === "play" && !x.args.query)); };
const START = /^(?:(?:यार|अरे|भाई|अच्छा|ज़रा|जरा|yaar|yar|arre|arey|bhai|ach+ha|zara|um+|uh+|hmm+|well)[,\s]+)+(?=\S)/iu; // Words people say before the request.
/* "Open YouTube, play Kesariya and dance": the dance comes after the rest. "Dance to the song that's playing" needs no new song. */
const DANCE = "(?:(?:start |now |please )*(?:dance|dancing|vibe|vibing)|(?:dance|dans)(?: (?:karo|karna|kar|karke|shuru karo|start karo|dikhao))+|na+ch?o)(?: (?:to|on|with|for) (?:it|that|this|me|the (?:song|music|beat)|this song|that song))?(?: (?:too|also|please|now|bhi))?";
const NOW = "(?:(?:the |this |that |my |current |same |whatever |whats |what is |what |any |youtube |song |songs |music |video |sound |beat |tune |gana |gane |is |iss |us |ye |yeh |jo |bhi |chal |raha |hai |its |im |i am |i |you |are |playing |play |played |being |on |in |browser |laptop |right |now |here |already |running |thats |which |from |background )*)";
const TAIL = new RegExp(`^(.+?)[ ,]+(?:(?:and|then|aur|or|phir|fir|end|also|start|now) )+${DANCE}$`), HERE = new RegExp(`^(?:(?:please|now|start|just|you) )*(?:dance|dancing|vibe|vibing) (?:to|on|with) ${NOW}$|^${NOW}(?:par|pe|per|pr) ${DANCE}$|^(?:i |im |ive |a |the |this |that |my )?(?:song|songs|music|video|gana|played|playing|started|put|opened)\\b.* (?:so |now |and |then |ab |to )*${DANCE}$`);
function dancing(text) {
  const x = S(text).replace(/[.,!?']/g, "").replace(/\s+/g, " ").trim().replace(/\bd[ae]n[aei]?[cs]+[aei]*(?:n|ng|ing|in)\b/g, "dancing").replace(/\b(?:danc|dans|danas|danasa|dence|dens|danse)\b/g, "dance").replace(/^(?:star|stat|sta?tart|sat[ae]?rat|satart|isatart|sitart) (?=danc)/, "start "); if (!/danc|dans|vib|na+ch?o/.test(x) || /^(?:when|stop|dont|do not|remember|remind|search|how|what|why|tell|message|open .* dance (?:class|video))\b/.test(x)) return null;
  const go = { tool: "dance", args: { on: true } }; if (HERE.test(`${x} `.trimEnd()) || HERE.test(`${x} `)) return [go];
  const m = TAIL.exec(x); if (!m) return null; const words = clean(text).split(" "), head = words.slice(0, m[1].split(" ").length).join(" ").replace(/^(?:open|start) (?:and|then) /i, "");
  const first = commands(head) || commands(head.replace(/^\S+ (?:and|then) /i, "")); return first ? [...first.filter((c) => c.tool !== "dance"), go] : null;
}
/** "व्हाट्सऐप से मम्मी को कॉल करो": the app may be named anywhere in the sentence. */
function onWhatsApp(text) {
  const words = clean(text).split(" "), s = words.map((w) => sounded(w).s), i = s.indexOf("whatsapp"); if (i < 0 || !s.includes("ko") || !/^(?:par|pe|per|pr|se|me|mein)$/.test(s[i + 1] || "")) return null;
  const that = s.findIndex((w) => /^(?:ki|that)$/.test(w)); if (that >= 0 && that < i) return null; // It is part of the message.
  const r = rule([...words.slice(0, i), ...words.slice(i + 2)].join(" ")); return r && /^whatsapp_(?:call|send|open)$/.test(r.tool) ? r : null;
}
/** Said twice because he was slow: "Shut down. Dhruv, shut down." is one request. */
function once(t) { const w = t.trim().split(/\s+/), k = w.map((x) => norm(x)); for (let n = Math.floor(w.length / 2); n > 1; n--) { const x = k.slice(0, n).join(" "); if (x === k.slice(-n).join(" ") && x.length > 5 && k.join(" ").split(x).join(" ").trim().split(/\s+/).length <= 2) return w.slice(0, n).join(" "); } return t; }
/** App names the ears often spell their own way. */
const apps = (t) => String(t).replace(/[^\s.,!?]+/g, (x) => (/[\u0900-\u097F]/.test(x) && /[a-z]/i.test(x) ? latin(x) : x)).replace(/\b(?:wh?[ao]r?t?t?s?[ -]?s?app?|v[ao]ts?app?|whats ap|wh?atsup app)\b/gi, (x) => (/^(?:wasp|wrap|warp|wap|swap|vat)$/i.test(x) ? x : "WhatsApp")).replace(/\b(?:u ?tub[a-z]{0,3}|you tube|yutub[a-z]?|youtub)\b/gi, "YouTube").replace(/\b(?:this |the )?(?:sp?ot+if[iy]|spoti ?f[iy]|fortify)\b/gi, (x) => (/^spotify$/i.test(x) ? x : "Spotify")).replace(/\b(?:en|n|end|in) (?=(?:clay|place|pley|play) (?:any |a |some )?(?:song|music|gana))/gi, "and ").replace(/\b(?:clay|place|pley) (?=(?:any |a |some |the )?(?:songs?|music|gana)\b)/gi, "play ").replace(/\bon (?:rouser|browzer|bro user)\b/gi, "on browser").replace(/^(\W*(?:\S+ ){0,1}?(?:sta?r?t?|stat|start|please|now|lets) )d[ae]n[aei]?[cs]+[aei]*(?:n|ng|in|ing)?(?=\W*$)/i, (_, x) => x.replace(/\b(?:star|stat|sta?tart)\b/i, "start") + "dancing");
/** Notes the ears write about noise, such as [MUSIC PLAYING] or (barking), are not words. */
export const noNoise = (t) => String(t).replace(/\[[^\]]{2,40}\]|\*[^*]{2,30}\*|♪[^♪]*♪?|\((?:[a-z ]{0,20}(?:music|bark|applause|laugh|cough|noise|silence|beep|mumbl|inaudible|sigh|chatter|sound|speak)[a-z ]{0,20})\)/gi, " ").replace(/\s+/g, " ").trim();
export function commands(text) {
  text = once(apps(text));
  const d = dancing(text); if (d) return d;
  text = text.trim().replace(START, "");
  const full = rule(text); if (full && (full.tool === "routine_add" || WHOLE.test(full.tool))) return [full];
  const song = player(text); if (song) return [song];
  const wa = onWhatsApp(text); if (wa) return [wa];
  if (mineRe) { const w = text.trim().split(/\s+/), r = w.length > 1 && near(norm(w.at(-1))) && rule(w.slice(0, -1).join(" ")); if (r && (w.length > 2 || r.tool === "small_talk")) return [r]; }
  const whole = /^(?:open|launch|start|find)\b/i.test(clean(text)) && rule(text);
  if (whole && /^whatsapp_(?:call|send|open)$/.test(whole.tool)) return [whole];
  const parts = clean(digits(text)).split(/ (?:and then|and|then|aur phir|aur|phir|और फिर|और|फिर) /i);
  // "Read that, then put it in a file": a step that leans on the one before is a job for the brain.
  if (parts.length > 1 && parts.slice(1).some((p) => /\b(?:it|that|them|those|the (?:result|answer|summary|list)s?|usko|isko|use|unko)\b|उसको|उसे|इसे|इसको/i.test(p))) return null;
  if (parts.length > 1 && parts.length < 6) { const r = parts.map(rule); if (r.every(Boolean) && !/^(whatsapp_send|email_send|note|remember|type_text|ask_ai|make_file|remind)$/.test(r[0].tool)) return r; }
  const one = rule(text);
  return one ? [one] : null;
}
