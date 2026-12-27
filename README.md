# Chief

Chief (he also answers to Sherif) is an AI character with a face and a voice. You talk or type to him in a web page, and he answers out loud with moving lips, changing expressions and captions.

## How it works

| Path | What it does |
|---|---|
| `public/js/face.js` | The face. Bends and blends 34 photos of Chief in WebGL: eleven moods, 21 mouth shapes, blinking, eye movement, head turns and nods. |
| `public/js/visemes.js` | Turns text (English or Arabic) into mouth shapes, and fits them to real sound when there is some. |
| `public/js/voice.js` | Speaks a reply sentence by sentence and keeps the lips in step. |
| `public/js/persona.js` | Who Chief is and how he talks. |
| `public/js/brain.js` | Splits a streaming reply into sentences with moods. |
| `public/js/services.js` | Finds what he thinks, speaks and hears with: claude.ai's services, or our own server. |
| `public/js/i18n.js` | The page's words in Arabic. |
| `server/words.js` | Kuwaiti words his hearing should expect. The file is public, so private names go in the page's menu instead. |
| `public/js/app.js` | The conversation: listening, thinking, speaking, interrupting. |
| `server/index.js` | The server for his own site, a Cloudflare Worker. Holds the keys, checks the access code, calls Claude, ElevenLabs and Azure. |
| `tools/build_face.py` | Turns the photos in `originals/` into `public/assets/` (smaller photos and a face mesh). |

The same page runs in two places:

- **As a claude.ai artifact**, using the viewer's own Claude, voice and microphone. No keys, no server.
- **On his own site**, with the server below and a Kuwaiti or ElevenLabs voice.

## Put him on his own site

GitHub tests him and puts him live on Cloudflare Workers with every push to `main` (`.github/workflows/deploy.yml`). Until everything below is ready, the run says what is still needed and stops.

1. Make a Cloudflare account, then an API token from the **Edit Cloudflare Workers** template, for that one account.
2. In this repo, open **Settings**, **Secrets and variables**, **Actions**, and add these repository secrets:

| Name | What it is |
|---|---|
| `CHIEF_CLOUDFLARE_TOKEN` | Lets GitHub put the site on Cloudflare. |
| `ACCESS_CODE` | A long code you make up. Visitors must enter it, so strangers can't spend your credit. Without it Chief stays closed. |
| `ANTHROPIC_API_KEY` | Chief's thinking. From platform.claude.com. |
| `ELEVENLABS_API_KEY` | Main voice: Abu Salem, a Kuwaiti voice from ElevenLabs' Voice Library. Library voices need a paid ElevenLabs plan. |
| `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` | Backup voice, optional: Azure's Kuwaiti Fahed for Arabic, a matching male voice for English. |

If the ElevenLabs key also has the Speech to Text permission, ElevenLabs listens for him, which suits Kuwaiti better and lets you cut in by talking. Otherwise the browser listens.

One voice is enough. With both, a switch appears in the page's panel, and if one fails the other steps in. Optional settings (`CHIEF_MODEL`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL`, `AZURE_VOICE_AR`, `AZURE_VOICE_EN`) are listed in `.dev.vars.example`.

After changing a secret, run **Put Chief live** again from the **Actions** tab. Never put a key in the repo's files or in a chat.

## What he remembers, and what he costs

What he remembers about someone, their own word lists and the conversation stay in that person's browser. They are sent to Claude with each message and are never saved on the server. The page's menu shows the notes and can erase them. A different browser or device starts fresh.

When someone talks, their voice goes straight from the page to ElevenLabs with a pass that works once, so words arrive while they speak. If that fails, the recording goes through the server instead. A web search adds about 7 cents to the answer that needs it.

## Change his face

`public/assets/` is made from the AI-generated photos in `originals/`, which are kept untouched. To change a photo, replace its file there and rebuild:

```
pip install mediapipe==0.10.21 scipy pillow      # Python 3.12 or older
python tools/build_face.py originals public/assets
```

## Run and test

```
npm install && npx playwright install chromium
cp .dev.vars.example .dev.vars     # fill in, then: npm run dev
npm test                           # stand-ins for every outside service
node tools/webkit_check.mjs           # by hand, on Linux: records his voice coming out of Safari's engine
```

## Known limits

- With Azure and the Claude voices, lip shapes are estimated from spelling, fitted to the length of the sound. ElevenLabs reports when each letter is said, so its lips are closer.
- On his own site, voice input uses the browser's speech recognition (Chrome, Edge, Safari), which must be told whether you speak Arabic or English. Typing works everywhere.
- The face looks straight ahead. He turns about half as far as his turned photos do; further than that, an ear would have to hide.
