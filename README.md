# Chief

Chief (he also answers to Sherif) is an AI character with a face and a voice. You talk or type to him in a web page, and he answers out loud with moving lips, changing expressions and captions. His own language is everyday Kuwaiti Arabic, and he speaks English, Russian, French and Georgian too, in the same voice.

What he can do:

- **Talk hands-free.** One press opens a conversation that keeps going. He hears your words while you say them, starts on his answer when you pause, and stops when you cut in.
- **Video call you.** Press **Video call** and he rings. Answer, and he fills the screen as if he were holding a phone: he says hello first, his eyes follow you, he smiles when you smile, answers a wave, and wonders where you went if you leave. Say goodbye and he hangs up.
- **Call from an iPhone, the foldable Duo included.** The call fits it folded and open, and goes on when you fold it. For a full screen, open him in Safari, press Share, then Add to Home Screen.
- **Show what he's doing.** A sign says whether he is listening, hearing you, thinking or talking, and turns yellow when he didn't catch you.
- **Be put right.** Tap a word he misheard, pick what you said or type it, and he answers again and listens for that word from then on.
- **Wait and ignore.** He gives you longer when you stop mid-thought, and lets the TV and other people's talk pass. With a TV that never stops he picks your question out of the middle of it. **That was for you** brings him back.
- **Survive a dropped connection.** He carries on from the sentence where it broke, and answers what you said meanwhile.
- **Tell long stories,** putting on a voice for each character.
- **Take a mood:** natural, calm, funny, serious or brief, from the menu or by asking.
- **Speak first.** He greets you the first time, and again after half an hour or more away. If you go quiet for 40 seconds he brings something up once, then keeps you company without a word.
- **Sit in his diwaniya,** and now and then in a parked car, a café or on a balcony, in light that matches the hour where you are. The menu can keep him in one place.
- **Ring you at a time you set,** from the menu or by asking him.
- **Laugh with you** when you laugh.
- **Hear your tone.** He gets a hint when you sound quieter, faster or flatter than your usual.
- **See you,** if you turn the camera on, and **message you first,** if you turn that on. Both start off.
- **Change language.** Ask him to, or pick one in the menu, and he listens for it from then on.
- **Remember you** between visits, in your own browser, or on all your devices if you turn that on. You can see and erase it all.
- **Have a life of his own.** Each day he has new small news, running stories, people around him and opinions he keeps. He asks how your things went too.
- **Look things up**, such as news, weather and scores.
- **Look and sound alive.** He breathes, laughs and sighs aloud, glances away to think, blinks, shifts and nods, reacts to what you are saying, leans on the words he stresses, makes small sounds, and changes his tone with his mood.
- **Run as an app.** Add him to a phone's home screen. The page comes in English and Arabic.

How he should behave, and why, is in [docs/conversation-design.md](docs/conversation-design.md).

A second character, Noura Labib, is being made. Who she is, the plan for her and the conversation behind it are in [docs/noura.md](docs/noura.md).

## How it works

| Path | What it does |
|---|---|
| `public/js/face.js` | The face. Bends and blends 47 photos of Chief in WebGL: eleven moods, 21 mouth shapes, blinking, eye movement and nods. His head turns are kept small, because bigger ones that swapped to photos of him turned pinched his neck and smeared his mouth. It also draws the room, with its steam and moving light. |
| `public/js/visemes.js` | Turns text in his five languages into mouth shapes, and fits them to real sound when there is some. Shapes are held about 120 ms, so his lips don't flutter. |
| `public/js/voice.js` | Speaks a reply sentence by sentence, keeps the lips in step, and times the nods on stressed words. |
| `public/js/persona.js` | Who Chief is: his manner, his Kuwaiti with example chats, his story, and how he uses memory and search. |
| `public/js/brain.js` | Splits a streaming reply into sentences with moods, and picks out the silent notes on what to remember or forget. |
| `public/js/services.js` | Finds what he thinks, speaks and hears with: claude.ai's services, or our own server. Holds the audio player, the microphone, the sense of when you have finished, and the live listening line. |
| `public/assets/rooms/` | His diwaniya at four hours, rendered in 3D by `tools/room.py`, the car, café and balcony by `tools/places.py` (both use `tools/scene.py`), and the matte that cuts him out of his grey photos, from `tools/matte.py`. |
| `public/js/tone.js` | How you sound against your own usual, worked out on your device. |
| `public/js/touch.js` | What every screen shares: press sounds, loading signs, first steps, what is new, and tips. |
| `public/js/line.js` | What a call sounds like: his room, and his voice as a phone would send it. |
| `public/js/phone.js` | The video call: ringing, the screen, its sounds, the hand that holds his phone, and the short things he says to a wave. |
| `public/js/watch.js`, `watch-worker.js` | Notices your smile, wave, thumbs up and where you are, on your own device. Reads only while the camera is on. |
| `public/vendor/mediapipe/` | Google's MediaPipe and its two models, which find faces and hands. Kept here so nothing is fetched from elsewhere, and changed so it no longer reports usage to Google. About 16 MB, loaded the first time the camera is on. |
| `public/js/camera.js` | His eyes: one small picture with each thing you say, only while the camera is on. |
| `public/js/shared.js`, `server/memory.js` | One memory on every device, off until turned on. |
| `public/calls.js`, `server/calls.js` | Messages from him and calls at a time you set: the part that shows them on your device, and the part that knows when. |
| `public/js/rings.js` | The calls he has promised you: the list in the menu, and ringing on time. |
| `public/js/mic-worklet.js` | Cuts the microphone's sound into short pieces. |
| `public/js/languages.js` | The languages he speaks and hears, and how to tell which one a line is in. |
| `public/js/i18n.js` | The page's words in Arabic. |
| `server/words.js` | Kuwaiti words his hearing should expect. Private names go in the page's menu instead. |
| `public/js/app.js` | The conversation: listening, thinking, speaking, interrupting, small sounds, memory and the menu. |
| `server/index.js` | The server for his own site, a Cloudflare Worker. Holds the keys, checks the access code, calls Claude, ElevenLabs and Azure, and sets how each mood sounds. |
| `.github/workflows/voice-check.yml` | Started by hand: says a line in each of his story voices and checks that it is understood. |
| `tools/eye_check.mjs` | Measures his eyes and head against published numbers for real people. Runs before every release. |
| `.github/workflows/try.yml`, `tools/try.mjs` | Started by hand: 15 real replies that show whether he waits, lets the TV pass, keeps it brief and tells full stories. About 10 to 20 cents. |
| `tools/face_check.mjs` | Watches his face through a scripted conversation of about 4,000 moments, and fails if skin folds, his head jumps, his eyes stop matching or his outline breaks. Runs before every update, and a failure keeps it from going live. |
| `tools/turns.py` | Cuts him out of the ten turned photos, matches their colour to the straight ones, and works out how his outline changes on the way there. |
| [`originals/female-character/`](originals/female-character/) | Noura Labib's 45 photos, all AI-made, and the prompts behind them. She isn't on the site yet. |
| `tools/build_face.py` | Turns the photos in `originals/` into `public/assets/` (smaller photos and a face mesh). |

The same page runs in two places:

- **On his own site**, with the server below and his Kuwaiti voice. This is the real Chief.
- **As a claude.ai artifact**, using the viewer's own Claude, voice and microphone. No keys and no server, but he can't search, remember or speak first there.

## Put him on his own site

GitHub tests him and puts him live on Cloudflare Workers with every push to `main` (`.github/workflows/deploy.yml`). Until everything below is ready, the run says what is still needed and stops.

1. Make a Cloudflare account, then an API token from the **Edit Cloudflare Workers** template, for that one account.
2. In this repo, open **Settings**, **Secrets and variables**, **Actions**, and add these repository secrets:

| Name | What it is |
|---|---|
| `CHIEF_CLOUDFLARE_TOKEN` | Lets GitHub put the site on Cloudflare. |
| `ACCESS_CODE` | A long code you make up. Visitors must enter it, so strangers can't spend your credit. Without it Chief stays closed. |
| `ANTHROPIC_API_KEY` | Chief's thinking. From platform.claude.com. |
| `ELEVENLABS_API_KEY` | Main voice, and hearing. The voice is set by its ID at the top of `server/index.js`. Library voices need a paid ElevenLabs plan. |
| `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` | Backup voice, optional: Azure's Kuwaiti Fahed for Arabic, a matching male voice for English. |

Give the ElevenLabs key two permissions: Text to Speech and Speech to Text. Without the second one the browser listens instead, which is weaker in Kuwaiti, and you can't cut in by talking.

One voice is enough. With both, a switch appears in the page's menu, and if one fails the other steps in. Optional settings (`CHIEF_MODEL`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL`, `AZURE_VOICE_AR`, `AZURE_VOICE_EN`) are listed in `.dev.vars.example`.

After changing a secret, run **Put Chief live** again from the **Actions** tab. A run started by hand also tries him out with a few real replies, a search and a spoken line, which costs about 25 cents. Pages that are open but idle pick up the new version by themselves within a minute. A commit with `[skip ci]` in its message doesn't go live by itself. Never put a key in the repo's files or in a chat.

## Privacy

- **What stays with you.** Notes he keeps about you, your own word lists and the conversation are saved in your browser. If you turn on **One memory on all your devices** (Menu, What he knows about you) they are also kept in a Cloudflare Durable Object, which only devices you add with a code can open, until you erase it or a year passes unused. Nothing of it is ever in this repository.
- **What is sent.** While you talk, your words so far go to a small Claude model every few words, so his face can follow, and to tell your words from a TV's when talk goes on without a gap. Your messages and those notes go to Claude so he can answer, with a word or two on how you sounded. With the camera on, so does one small picture for each thing you say; the site keeps none, and Anthropic may keep what it receives for up to 30 days. If you let him message you first, the server keeps your browser's notification address and time zone until you turn it off, and nothing else. For calls at a time you set it keeps those times as well, but not what they are about. What he says goes to ElevenLabs or Azure to be spoken. While you talk, your voice goes straight from the page to ElevenLabs, using a pass that works once, so the page never holds the key. If that line fails, the recording goes through the server instead. Silence isn't sent.
- **Your voice.** To tell you from others he compares pitch, sound and loudness on your device, for as long as the page is open. Only hints such as "another pitch" go to Claude.
- **Your camera.** Your smile, waves and movement are read on your device and never sent.
- **The microphone** turns off when you press Mute, switch tabs, or say nothing for four minutes.
- **Write this repo as if anyone can read it,** whether it is public or private just now. Put names and private words in the page's menu, never in `server/words.js`. The site doesn't need the repo to be public: his address works for anyone who has the access code.

## What he costs to run

Prices as of December 2026. Check them before relying on them.

| What | About |
|---|---|
| His voice (ElevenLabs) | 4 cents per 1,000 characters, in every language |
| Listening (ElevenLabs) | 27 cents per hour of your speech |
| The camera | About a tenth of a cent for each thing you say while it is on. Noticing you is free. |
| A video call | The same as talking to him otherwise. His hello is about 1 to 3 cents, a "hello" to a wave far less. |
| A message from him | About 1 to 3 cents each, once a day at most. Cloudflare's part fits its free plan. |
| A long story | About 15 to 20 cents, nearly all of it his voice. Stopping him stops the cost. |
| His own day | About 3 to 4 cents, once on each day you talk. It is written from what he already knows of your last talk, and kept with his memory of you. |
| Fixing a misheard word | Under 1 cent for the guesses, then a new answer |
| His first reactions | Far less than a cent each. Their sounds are made once per device, about 7 cents. |
| A web search | 7 cents, in the answer that needs it |
| His thinking (Claude) | An estimated 1 to 3 cents for the first answer, then about 1. Starting early means an answer is sometimes thrown away. |

## Change his face

`public/assets/` is made from the AI-generated photos in `originals/`. Those are the only copies, so never change or delete them. To try a different photo, copy the folder, swap the photo in the copy, and build from that:

```
pip install mediapipe==0.10.21 scipy pillow      # Python 3.12 or older
python tools/build_face.py my-copy public/assets
```

That also writes ten files named `turned…png`. Move them out of `public/assets`, put MODNet beside them as `modnet.onnx`, and run `python tools/turns.py <repo>/public/assets` in that folder. This step is needed every time, since it adds to `face.json`.

## Run and test

```
npm install && npx playwright install chromium
cp .dev.vars.example .dev.vars     # fill in, then: npm run dev
npm test                           # stand-ins for every outside service
node tools/face_check.mjs out      # his face through a whole conversation, with a sheet of pictures in out/
node tools/webkit_check.mjs        # by hand, on Linux: records his voice coming out of Safari's engine
```

## When something is wrong

- **No sound:** open **Menu**, **Settings**, **Test sound**. It plays a ding and a line of his voice, then says what worked, which browser it is and which version of the page.
- **He can't hear you on a Mac:** the browser needs permission twice, once for the page and once in System Settings, Privacy & Security, Microphone. Quit and reopen the browser afterwards.
- **He mishears a name, or says a word wrong:** add it in the page's menu.

## Known limits

- In Safari you press **Cut in** to interrupt him, and he makes no small sounds while you talk. Safari's echo cancelling can silence the Mac's sound, so it is off there. The Safari sound fix was tested in Safari's engine on Linux, not on a Mac.
- Tone is measured, not understood: he needs about three turns to learn your usual, and only the words "quieter", "faster" and so on reach him. It works with ElevenLabs listening, not the browser's.
- He doesn't see video: he notices a few things on your device, and Claude gets one still picture with each thing you say. In poor light, or on a slow phone, he may miss a smile or a wave.
- He can't always tell two voices apart, above all two men. He goes mostly by the words, so talk on the TV that sounds like it is meant for him may get an answer.
- The face check catches folds, jumps and mismatched eyes. It missed the dent an older version had under the ear, so look at its pictures after changing his face.
- A laugh is told from other sounds only with ElevenLabs listening. It was tried on laughs in Chief's own voice, not on many people's.
- His messages, and calls while the page is closed, need a browser with push notifications. On iPhone, that means adding him to the Home Screen first.
- With Azure and the Claude voices, lip shapes are estimated from spelling, fitted to the length of the sound. ElevenLabs reports when each letter is said, so its lips are closer.
- His head only turns a little. The ten photos of him turned are kept in `originals/turned/` but not used for now; `WIDEST` in `public/js/face.js` sets how far he may turn. He has no hands.
- His voice must stay on ElevenLabs' v4 models. Flash, Multilingual v2 and v3 turn the same voice into a different man who doesn't sound Kuwaiti.
