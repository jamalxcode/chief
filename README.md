# Chief

Chief (he also answers to Sherif) is an AI character with a face and a voice. You talk or type to him in a web page, and he answers out loud with moving lips, changing expressions and captions.

## How it works

| Path | What it does |
|---|---|
| `public/js/face.js` | The face. Bends and blends the six photos of Chief's expression sheet in WebGL: nine moods, blinking, eye movement, head turns, nods and lip shapes. |
| `public/js/visemes.js` | Turns text (English or Arabic) into mouth shapes, and fits them to real sound when there is some. |
| `public/js/voice.js` | Speaks a reply sentence by sentence and keeps the lips in step. |
| `public/js/persona.js` | Who Chief is and how he talks. |
| `public/js/brain.js` | Splits a streaming reply into sentences with moods. |
| `public/js/services.js` | Finds what he thinks, speaks and hears with: claude.ai's services, or our own server. |
| `public/js/app.js` | The conversation: listening, thinking, speaking, interrupting. |
| `server/index.js` | The server for his own site, a Cloudflare Worker. Holds the keys, checks the access code, calls Claude, ElevenLabs and Azure. |
| `tools/build_face.py` | Turns the expression sheet into `public/assets/` (six photos and a face mesh). |

The same page runs in two places:

- **As a claude.ai artifact**, using the viewer's own Claude, voice and microphone. No keys, no server.
- **On his own site**, with the server below and a Kuwaiti or ElevenLabs voice.

## Put him on his own site

The host is Cloudflare Workers.

1. The photos in `public/assets/` must be in the repo Cloudflare builds from. They are left out while this repo is public (see below).
2. In the Cloudflare dashboard, open **Workers & Pages**, create an application, import this repo, and keep the name `chief` and the suggested deploy command (`npx wrangler deploy`).
3. In the `chief` Worker, open **Settings**, then **Variables and Secrets**, and add these with the type **Secret**:

| Name | What it is |
|---|---|
| `ACCESS_CODE` | A long code you make up. Visitors must enter it, so strangers can't spend your credit. Without it Chief stays closed. |
| `ANTHROPIC_API_KEY` | Chief's thinking. From platform.claude.com. |
| `ELEVENLABS_API_KEY` | Main voice: Abu Salem, a Kuwaiti voice from ElevenLabs' Voice Library. Library voices need a paid ElevenLabs plan. |
| `AZURE_SPEECH_KEY`, `AZURE_SPEECH_REGION` | Backup voice, optional: Azure's Kuwaiti Fahed for Arabic, a matching male voice for English. |

One voice is enough. With both, a switch appears in the page's panel, and if one fails the other steps in. Optional settings (`CHIEF_MODEL`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL`, `AZURE_VOICE_AR`, `AZURE_VOICE_EN`) are listed in `.dev.vars.example`.

Never put a key in this repo or in a chat.

## The face's photos are not in this repo

This repo is public, so the expression sheet and `public/assets/` are left out. To build them:

```
pip install mediapipe==0.10.21 scipy pillow      # Python 3.12 or older
python tools/build_face.py "Expression Sheet.png" public/assets
```

## Run and test

```
npm install && npx playwright install chromium
cp .dev.vars.example .dev.vars     # fill in, then: npm run dev
npm test                           # stand-ins for every outside service; needs public/assets
```

## Known limits

- With Azure and the Claude voices, lip shapes are estimated from spelling, fitted to the length of the sound. ElevenLabs reports when each letter is said, so its lips are closer.
- Talking needs a press for each turn.
- On his own site, voice input uses the browser's speech recognition (Chrome, Edge, Safari), which must be told whether you speak Arabic or English. Typing works everywhere.
- The face looks straight ahead. The photos are all front-on, so head turns stay small.
