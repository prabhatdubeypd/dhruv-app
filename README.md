<img src="brand/icon.svg" width="72" alt="Dhruv" />

# Dhruv

**[Download Dhruv for Windows 11](https://github.com/prabhatdubeypd/dhruv-app/releases/latest/download/Dhruv-Setup.exe)**

A voice assistant for Windows 11 that lives on your own laptop. Say "Dhruv" or "उठो ध्रुव", then ask in English, Hindi or Hinglish. He appears in the middle of the screen, gold while he listens and blue while he thinks, and folds away when he is done.

Made by **Prabhat Creatives**. Also see [PIP Lab](https://lab.prabhatdubey.com) and the [portfolio](https://prabhatdubey.com).

## How to use him

1. **Install.** Open `Dhruv-Setup.exe`. Windows may show "protected your PC", because the app is new and not signed. Press **More info**, then **Run anyway**.
2. **Let him get ready.** The first time, he downloads his ears and voice, about 370 MB. If the internet drops, press Try again and he carries on. About 2 GB more comes later in the background.
3. **Say "Dhruv", or clap twice.** He asks what to call you: type any name, or press Start and tell him. From now on he waits near the clock.

| Say | Or in Hindi |
| --- | --- |
| Open YouTube | यूट्यूब खोलो |
| Call Mummy | मम्मी को कॉल करो |
| Message Rahul that I'm late | राहुल को मैसेज करो कि मैं लेट हूँ |
| Volume down | आवाज़ कम करो |
| Remind me to drink water in 20 minutes | 20 मिनट में पानी पीने की याद दिलाना |
| Show subtitles, hide subtitles | सबटाइटल दिखाओ |
| Stop | रुको |

Longer jobs work too: "Find three good laptop bags under two thousand rupees, write a comparison in a file, and email it to Rahul."

### Make him smarter

Simple commands need nothing more. Longer jobs, live facts and sharper hearing need a key from an AI company. Groq has a free one:

1. Sign in at [console.groq.com/keys](https://console.groq.com/keys) and press Create API Key.
2. Right-click Dhruv near the clock and press Settings.
3. Under Smart brain choose Groq, paste the key and press Save. You set a monthly limit there.

### Connect your email

Without this, he opens Gmail with the email written and you press Send. To let him read and send it, turn on 2-Step Verification in Google, make an [app password](https://myaccount.google.com/apppasswords), and save it in Settings under Email. Never use your normal password.

### Talk naturally

Take your time: he waits until you finish. Start talking while he speaks and he goes quiet and listens. A small "hmm" or "accha" lets him carry on. Two claps or a whistle wake him, and send him back to sleep. Both can be turned off in Settings, under Home.

### Give him another name

Say "I'll call you Jarvis", or open Settings, Home, and type any name. He wakes to that one from then on. Names with two or more sounds work best.

### Teach him a routine

Say "When I say movie time, open YouTube and volume 60". After that, "movie time" does both.

### Stop, mute or remove him

Say "stop" to quiet him. Right-click him near the clock to mute the microphone, stop him starting with Windows, or quit. To remove him, use Windows Settings, Apps.

### If something goes wrong

- **He doesn't answer to his name.** A grey icon near the clock means the microphone is off. Check Windows Settings, Privacy, Microphone, and allow desktop apps. In his Settings, "His name in your voice" teaches him how you say it. Ctrl+Alt+G calls him without speaking.
- **He can't find someone in WhatsApp.** Install WhatsApp from the Microsoft Store, sign in, and say the name the way it is saved.
- **He says a job needs the smart brain.** Add a key as above. If the free limit is used up, wait a little.


## What he can do

- **Laptop:** apps, windows, volume, brightness, screenshots, Wi-Fi, Bluetooth, lock, shut down
- **People:** WhatsApp messages and calls to anyone in your WhatsApp, and email
- **Files:** find, open, read, make, rename, move, recycle
- **Handy:** windows side by side, units and money, focus timer, stopwatch, read or explain what you copied, repeat or copy his answer, disk space, what is slowing the laptop
- **Every day:** reminders, timers, notes, to-do, calendar, weather, news, music, a greeting when the laptop starts
- **Work:** open and run projects, Git status and push, hand a request to Claude, ChatGPT and others
- **Screen:** read the window in front, click, type
- **Memory:** facts, people and past talks, which you can see, change and erase

He asks before he sends, calls, deletes, installs, clicks, types or changes a setting. In a long job he asks once for each app he needs to click in, and again for anything that sends, buys or deletes. He never types passwords or makes payments.

## Privacy

Waiting for his name, speaking and memory all run on the laptop. Words that aren't for him are dropped, not saved. With an online key, your questions go to that company, and with exact hearing on, so does your voice after his name. Files, email and your screen stay on the laptop unless you allow them. Keys are locked with your Windows account.

## For developers

You need Windows 11 and [Node](https://nodejs.org) 22.13 or newer.

```bash
npm install
npm run setup      # free speech and AI files, once
npm run build
npm start
npm test
npm run installer  # makes release/Dhruv-Setup.exe
```

`app` is the background app and pop-up, `server` is Dhruv, `server/skills` is what he can do, `server/jobs.js` runs long jobs, `web` is what you see, `site` is his website, `brand` is his logo.

Built on Whisper (MIT), Silero VAD (MIT), Omnilingual ASR (Apache 2.0), Supertonic 3 voice (OpenRAIL-M), Qwen 3.5 (Apache 2.0), sherpa-onnx (Apache 2.0), three.js, React and Electron. The rules and notices are in [licences](licences/NOTICES.txt).

Dhruv's own code is open under the [GPL 3.0](LICENSE), because the speech package contains eSpeak NG, which uses it.
