# Chief

Chief (he also answers to Sherif) is an AI character with a face and a voice. You talk or type to him in a web page, and he answers out loud with moving lips, changing expressions and captions.

## How it works

| File | What it does |
|---|---|
| `js/face.js` | The face. Bends and blends the six photos of Chief's expression sheet in WebGL: nine moods, blinking, eye movement, head turns, nods and lip shapes. The mouth talks separately from the mood. |
| `tools/build_face.py` | Turns the expression sheet into `assets/` (six photos and a face mesh). |
| `js/visemes.js` | Turns text (English or Arabic) into timed mouth shapes. |
| `js/voice.js` | Speaks each sentence and keeps the lips in step with it. A new voice service plugs in here. |
| `js/brain.js` | Chief's personality, and the reader that splits a streaming reply into sentences with moods. |
| `js/app.js` | The conversation: listening, thinking, speaking, interrupting. |

The page has no build step and no API keys. Published as a claude.ai artifact, it uses the viewer's own Claude for thinking (`sample`), speech (`tts`) and hearing (`dictation`). Served anywhere else, the face and the browser's voice work, but Chief says he can't think there, because that needs a small server holding an API key.

## The face's photos are not in this repo

This repo is public, so the expression sheet and the `assets/` folder made from it are left out. Build them before running the page:

```
pip install mediapipe==0.10.21 scipy pillow      # Python 3.12 or older
python tools/build_face.py "Expression Sheet.png" assets
```

## Run and test

```
python3 -m http.server      # then open http://localhost:8000
npm install --no-save playwright && npx playwright install chromium
node test/page.test.mjs     # drives the page with stand-ins for Claude, voice and microphone
```

## Known limits

- The voice service gives the page no audio, only its position in each sentence, so lip movement is estimated from spelling.
- The face looks straight ahead. The photos are all front-on, so head turns stay small.
- Talking needs a press for each turn. The microphone and the voice cannot run at the same time.
- Voice input needs Chrome, Edge or the Claude desktop app. Typing works everywhere.
- The Claude voices are not Kuwaiti. See the voice section of the [conversation design](docs/conversation-design.md).
