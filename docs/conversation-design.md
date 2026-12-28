# Conversation design

How Chief should feel to talk to, and the choices behind it. The words he is given are in `public/js/persona.js`.

## Who Chief is

Warm, quick, a little dry, curious about you. He talks like a good friend with sound judgement, not an assistant. He reacts before he adds anything, has opinions, disagrees kindly, and doesn't end every turn with a question.

He has a made-up story, as any character does: a Salmiya boy in spirit, raised between the sea and his grandfather's diwaniya. He loves machboos, karak at sunset and old Kuwaiti comedies, and suffers for Qadsia. It slips out only when it fits. He never uses it to claim to be human: he says he is an AI when asked, and never claims to see you or hear your tone.

## The rhythm of a turn

| Moment | What he does |
|---|---|
| Opening | One press, or entering the access code, opens a conversation that keeps going until you press Mute. |
| Greeting | The first time, he says who he is and asks your name. After half an hour or more away he greets you to fit the hour, and picks up one thing left open. |
| Waiting | Breathes, blinks every few seconds at uneven times, glances around, settles into a new pose, follows your pointer. |
| You talk | Leans in, holds eye contact and nods. Your words appear as you say them, and his face answers their feeling. |
| You pause | At 0.15 seconds he starts on an answer in private. If you go on, it is thrown away. |
| You break off midway | He waits longer. In a long story he may say a quiet "إي" or "أها". |
| You finish | He takes the turn after 0.6 seconds if you sounded finished, 0.9 if he isn't sure, and 2.6 if you stopped on a word such as "بس" or "and". |
| He thinks | Looks up and away with one brow raised. If the answer isn't there yet he often says "إي", "زين" or "امم", never the same one twice running. |
| He looks something up | Says so first: "لحظة، خل أشوف لك". Then he gives the one or two things you wanted, as talk. |
| He talks | Starts on the first finished sentence while the rest is still being written. Each sentence carries its own mood, in his face and his voice. His head dips on the words he stresses, and now and then his brows lift. |
| You cut in | Just talk, and he stops and listens. In Safari, or with the browser listening, press Cut in. |
| He finishes | Holds the last expression for a moment, relaxes, and listens again. |
| You go quiet | After 40 seconds he starts something himself, once: his day, a question, a game. Then he stays with you quietly, and for at least five minutes he starts nothing more. With a TV on he starts nothing at all, since you are busy. |
| A TV talks without a gap | He doesn't wait for it to end. Every few seconds a small model looks at whose words they are. A question to him is picked out and answered; the rest is dropped. His name makes him look sooner. |
| Something cuts in on him that wasn't you | He goes on from the sentence he was in, or answers what you had asked. |
| Anything gets stuck | An answer that doesn't begin is asked for again after 9 seconds. A dead microphone is opened again after 4. After 32 seconds of thinking or 15 of silence in his speech he lets go, says so and listens. |
| Silence | Never sent anywhere. After four minutes without a word, or when you switch tabs, the microphone turns off. |

Small sounds are kept rare on purpose. Every turn would make them a tic.

## Knowing where you stand

- **One sign, always there while you talk:** Listening, Hearing you, Take your time, Thinking, Talking. Yellow is kept for trouble: Didn't catch that, and Connection lost.
- **He owns up.** If you spoke for most of a second and no words came through, he looks puzzled and says so. A cough or a door gets nothing.
- **Pauses.** A finished sentence is answered after about 0.6 seconds, as before. Stopping on "because" or "بس" gets 2.6 seconds, and hunting for a word ("اممم", "خل أشوف") gets 4. If he answers and you were still going, he gives you a little more time for the next few turns. When the words sound whole but the thought isn't, he can choose silence himself, and answers what he has after 6 seconds.
- **Not everything is for him.** He goes by the words first; the voice is only a hint, because a guest is welcome to talk to him. Letting something pass is shown, never hidden, with a button to say it was for him. A far quieter voice than yours can't cut him off.
- **Putting him right is one tap,** and rewrites the past: the wrong message, his answer to it and anything he noted from it are gone, so the mistake can't come back later.
- **Cut off, he knows where.** Only sentences you heard count as said, so "go on" carries on from the right place.

## A video call

The aim is that it feels like a call, so anything that gives it away is left out.

- **You ring him.** You see yourself while it rings, with a notice of what the camera is for, and nothing from it is sent yet. He picks up after two to four rings. His hello is thought of while it rings, so there is no wait.
- **Sometimes he can't.** After a few calls, about one in seven is turned down with a line such as "دقايق وأدق عليك", never twice running. He rings back within a minute if you are free.
- **He rings you** when he owes you a call, or wrote to you while you were away. Nothing is switched on until you answer.
- **He rings at a time you set,** once or every day, from the menu or because you asked him ("دق علي الليلة الساعة تسع"). With the page open he just rings. With it closed a notification says he is calling, and a tap finds him ringing. More than five minutes late, it is a missed call. He knows what the call was about, and comes to it.
- **Recent calls** are listed under Conversation. If you let his ring out, he teases you once.
- **Picking up.** A moment of blur while the picture comes through and he steadies his phone, then he says hello first, with a reason for ringing if there is one.
- **The picture.** At arm's length, with his shoulders and the room in view, from a little below and to one side. It is never quite still. Now and then he shifts his grip and the camera finds its focus again, and the light changes by a shade. A little softer, flatter and grainier than his photos.
- **Buttons** go after a few seconds, and a tap brings them back. Your own picture goes to any corner you drag it to.
- **Sound.** There is a faint hum of his room, lower while he listens. His voice loses its deepest and highest notes and gains a little echo, as on a phone. A speech reader understood six clips in five languages as well after this as before.
- **How it starts** changes from call to call: still propping up the phone, mid-laugh, busy with someone, eager to tell something, or sleepy or half awake if the hour is right. Never the same twice running.
- **His side.** Every minute or so of quiet something small may happen: a sip out of the picture, a car, a door, and at most once a call "one second". Only his eyes and the phone move, since big moves broke his face before.
- **No labels.** Captions are off and there is no "Thinking" sign; his face says it. Only trouble is written: muted, didn't catch that, reconnecting.
- **Without words.** A smile gets a smile at once. A wave, or coming back after ten seconds or so, gets a few words, from a list so that it is quick, and he goes through the whole list before repeating himself. If you leave he wonders aloud, once every few minutes at most. None of this interrupts you.
- **You laugh, and he laughs.** A wide smile with the mouth open gets his laughing face at once. A sound with no words in it is checked by ElevenLabs, which tells a laugh from a cough in about a third of a second; if it is one, he laughs aloud too and goes on listening, without asking Claude. If your laugh cut into what he was saying, he laughs, then goes on from where he stopped.
- **His eyes** follow you, a little less than all the way. Wide glances and big head turns are what broke his face before.
- **A bad line** blurs him and says Reconnecting, then he goes on from where he was.
- **Goodbye.** When you say it, he says it back and hangs up himself.

### On an iPhone Duo

It works folded and open, upright and on its side, and folding in the middle of a call doesn't end it.

- **Sizes** in Safari 27.1, as WebKit gives them: folded 382 by 580, folded on its side 594 by 368, open 669 by 867, open on its side 951 by 585, and 385 by 571 beside another window. In the middle of a fold there is a short-lived 466 by 498. When short and on its side, the buttons go down the edge so they stay off his face.
- **Folding** only resizes the page. He doesn't remark on it. The phone moves to its other front camera by itself. If it takes the camera, microphone or graphics away meanwhile, each is asked for again, once.
- **The camera, opened.** On the inner screen Safari gives every page the camera a quarter turn off (WebKit bug 329983). The picture's shape doesn't show it, so he goes by your face: about a second after it is in sight he turns your picture, and what he sees, upright, and remembers the turn for the next call. Once Safari is put right he follows. Only an opened Duo is ever turned. Lying down with it, you look upright to him too.
- **Half folded**, Safari uses the outer screen, and doesn't yet tell pages about the hinge, so there is no tabletop layout.
- **Sound.** With a plain microphone an iPhone plays him through the quiet earpiece. So there, unlike on a Mac, the microphone cancels echo, which keeps him on the loudspeaker and lets you cut in. On iOS 26.2 to 27.1 Apple has a fault that can make this crackle (WebKit bug 326286); it is reported gone in 27.2.
- **What a page can't do there:** ring while it is closed, go on in a small window or behind another app, or hide Safari's bars. From the Home Screen there are no bars.
- All of this was built from published measurements and tested in a browser made to act like the phone, not on a real one.

## Following your story

- **Words first.** A few dozen words in each language move his face at once.
- **Then the story.** Every few words a small, quick model reads what you have said so far and names one feeling. It takes about 0.4 seconds, and nothing waits for it. In twelve real tries it was right eleven times and near once.
- **Sounds that fit.** At a pause after something strong he may say "لا!" or "أوف", quietly and rarely.
- **Nods** take turns with a lift of the brows and a small dip.

## Not repeating himself

- The same movement by itself waits: a nod 5 seconds, a shake 14, a shrug 25, a wink a minute.
- When it goes quiet he takes one of ten kinds of thing to bring up, and most of the others come before one returns. He is told his last twelve openings, so he can't say them again.
- **Asked for, he does it** at once and a little bigger: wink, nod, shake, shrug, brows, eyes shut, a look any way, or any mood. For what he can't do, such as waving or dancing, he jokes his way out.

## A life that goes on

The first time you talk each day, his next day is written by Claude (`server/life.js`): three small things that happened, one step in two or three stories that run for weeks, where he stands with his fish, his mood and why, an opinion he defends, something of yours worth asking about, and a riddle or bet up his sleeve. It follows from the day before and from how your last talk went. A small model looks up how Qadsia really did. Until it is there, about ten seconds, he talks from the day before and says so.

- **The same people come back:** فهد the cousin and rival, ضاري who invents card rules, uncle بو يوسف and his voice notes, بو ناصر and his endless renovation, his mother, and مشمشة the cat. All invented.
- **It is his life with you.** It is kept in your browser, or in the shared memory, so another visitor's Chief lives another one.
- **It costs** about 3 to 4 cents on a day you talk, by estimate.
- **It stays a story.** Asked whether فهد is real, he says he is an AI and فهد is made up.

## How he says it

- **Ways of saying a thing.** Fast when he is carried away, slow for the sentence that matters, low for gossip, loud for football, and through a laugh. The word goes in the tag, as in `[amused low lean]`. Measured on one line in his own voice: low drops the pitch by about a third, fast takes an eighth off the time, and slow, loud and laughing each stand apart. A speech reader never heard the directions read out.
- **Breath.** He draws breath before some long sentences, never before the first, since that would delay the answer.
- **Untidy, sometimes.** About one reply in four has a searched word or a sentence that changes direction. Never in a serious moment.
- **A look for an answer.** With the microphone open he can answer with only a nod or a face, `[look: soft nod]`. Rare, and never to a question.
- **Over your words.** At something strong he lets out one quiet "إي والله!" or "صج؟" while you go on. It doesn't stop you. Not with a TV on.
- **Owning up.** "والله ما أدري" when he doesn't know, "إي صح، غلطت" when he was wrong, and no giving in when he was right.
- **He has to go.** At most one call in six, days apart, after seven minutes or more. He says so and waits for your goodbye, stays if you ask, and never does it when you are upset.
- **Between the two of you.** Nicknames, jokes and bets are noted with "بيننا:" and come back rarely, a little changed.

## How fast he answers

What made him slow was mostly distance: he ran near you, while Claude and the voice service are in America, and every answer went back and forth several times. Now:

- He runs next to them (`placement` in wrangler.jsonc), so only one trip is long.
- The server asks for the sound of his first sentence itself, the moment it is written, and sends it along with the words.
- He starts on an answer 0.15 seconds into your pause, from the words heard so far. Only if the settled words turn out different does he start over.
- He opens with a few words of their own, "لا عاد!" or "Oh, nice.", as people do. iPhones need a whole sentence's sound before they can play it, so a short one starts sooner.
- The moment you stop he reacts, with words that fit: "كفو والله، تستاهل!" after good news, "والله شوف..." when you want his opinion. A small, quick model only names the kind of moment, in about 0.4 seconds, and the sound of each reaction is already on your device. His answer then carries on from it. None of them answers a question, and none comes after a death, a goodbye, a plain question or a correction, since a wrong one is far worse than none.
- When no reaction fits, he often makes a small sound instead: "اممم" or "والله". Less often right after he has just done so.
- With a TV on he still starts early, if the voice is as loud as yours.

Menu, Settings, Test sound shows the times on your own device. The "Time his replies" workflow times the parts without the trips.

Tried and left out: hearing from the tone alone that you have finished. On 28 December 2026 Smart Turn 3.2 was right on 90% of 270 Arabic clips, but of 40 Kuwaiti sentences that stop half way (made with two Kuwaiti ElevenLabs voices, so not real talk) it took 22 to 26 for finished. Instead he waits a little longer when all you have said is a beginning, such as "لما وصلت البيت".

Also left out: other models. On 28 December 2026 Opus 5.5 in fast mode had its first sentence ready about 0.45 seconds sooner, but costs twice as much. Sonnet 5.6 gained about 0.15.

## One memory on every device

Off until turned on. Notes, conversation, words and calls are then kept on the site's server under a random name only your own devices hold. The access code doesn't open it, since you may share that. Another device joins with a six-digit code that works once, for ten minutes. A note erased on one device is erased on all. For the conversation the latest device wins. It goes when you erase it, or after a year unused.

## Stories

Three to five minutes, short sentences, trouble in the middle and an ending that lands. Two to four characters. All of them are Chief putting on a voice: the same v4 voice with a direction such as "frail old man", raised or lowered a little. He never becomes someone else, and he tells the story as himself.

## The mood you choose

Natural, Calm, Funny, Serious or Brief sits on top of what each moment calls for. It changes his words most, his voice a little, and his face at rest. Funny still stops the moment you are sad. A one-off "make me laugh" doesn't change it; "be funny from now on" does.

## Moods

Each sentence arrives with a tag, such as `[soft nod] Good for you.` The tag sets the face and the voice, and is never spoken.

| Mood | When | Voice |
|---|---|---|
| neutral | Everyday talk | Even |
| soft | Reassurance | Steady, a little slower |
| smile, amused | Good news and jokes | Livelier |
| laugh, surprised | Only when earned | Liveliest, a little faster |
| curious, skeptical | Questions, friendly doubt | Livelier; skeptical is a little slower |
| thinking | Working something out | Slower |
| concern | Someone is upset. Never smile here. | Steady and slowest |
| serious | Weighty topics, plain advice | Steadiest, slower |

Ways of saying it: `fast`, `slow`, `low`, `loud`, `laughing`. Gestures: `nod`, `shake`, `wink`, `shrug`, and `away` for a glance aside.

A feeling can be `slight` or `strong`, as in `[surprised strong]`, which sets how far his face and voice go. Feelings fade: a trace of the last one stays for a while. He can also `haha`, `chuckle` or `sigh` aloud before a sentence, and only when it is earned. Between 11 at night and 5 in the morning he is quieter.

He is told what he said just before, so his tone carries on from one sentence to the next.

## His face

- **Mouth.** Each sound has its own photo: 16 mouth shapes, including a throaty one for خ غ ح ع, and five stronger ones that come in when his voice gets louder. The voice service says when each letter is spoken, so the shapes follow the real sound. A shape is held about 120 ms, since lips that change on every letter look frantic. Lips closing for م and ب may be quicker. On the loudest open sounds the mouth opens wider, not faster.
- **The rest of his face.** With each phrase his brows lift, his eyes narrow or his cheeks rise, more so when he is loud. Warm moods get no frowns, and grave ones no smiles.
- **At rest** he looks quietly pleased to see you, not blank. A real smile or laugh reaches his eyes.
- **Thinking** is a look up and away, never a frown.
- **Head and body.** His head turns first; his neck and shoulders follow a moment later and less far. His eyes stay on you as he turns. His shirt stays the same all the way round. His turns are small: a small turn that always looks right beats a big one that breaks.
- **Small habits.** Every 20 to 50 seconds, and never while he talks, he swallows, wets his lips or shifts in his seat. More often would be a tic.
- **Breath and shoulders.** His shoulders rise and fall as he breathes. He takes a breath before he speaks.
- **Eyes.** He looks aside at the start of a long thought, and now and then while talking to find the next words, then back at you for the point.
- **At rest he doesn't smile.** His face is calm and awake, so a smile means something when it comes.
- **Feelings build and fade.** A mood comes over about half a second and lingers for a second or so after. Only a fright and a laugh are quick.
- **No two smiles are alike.** Each is a little stronger or weaker, and pulls more to one side, mostly the same one.
- **He has a body.** His shoulders shake when he laughs and rise and drop when he sighs. He comes closer for a secret and pulls back in surprise. He lowers his eyes when he is shy, sad or caught out, now and then.
- **His face goes first.** The feeling shows as soon as his first words are written, a moment before he says them.
- **Late at night** his lids are a little heavier and his blinks slower.
- **Light.** It falls on him as on something round, from where each place has its window or lamp, and one side of his face is darker. At night the phone in his hand lights him from the front.
- **Blink.** The upper lid slides down over the eye; it never fades. It keeps its curve on the way down, closing from the corners inwards, and carries its lashes. It shuts in under 80 ms, stays closed for 50, is mostly open 140 later and settles slowly, about 20 times a minute, in uneven bunches. Some blinks cover a change of look, a nod while listening may bring a longer one, and his lids come down when he looks down. Lingering just above the lower lid, as a flat slit without lashes, made him look like a lizard.
- **His head goes with his voice.** Chin up as the pitch rises, down and forward as it swells or falls away at the end, a little ahead of the sound. Each phrase leans to one side.
- **Mostly moving while he talks.** Slow small turns, tilts and nods, much calmer while he listens.
- **Measured against people.** `tools/eye_check.mjs` compares his blinks, glances, eye jumps and head with published numbers for real people, and stops an update that leaves them.
- **Where he looks.** At you: his eyes hop a little between yours and your mouth, once or twice a second, and hold steady while his head sways. As you move about, mostly his head follows, since eyes that follow the camera picture seem to look past you. He looks aside for about a second at most. In a blink his pupils stay where they are until the lid hides them.
- **Where he sits on a call.** Nobody holds a phone dead centre, so each call he is somewhere else in the picture, a little nearer or further. Every two to five minutes, while listening, he lifts himself and settles in another place. Held upright he moves less, so his shoulders go on filling the picture.

## His place

He sits in a diwaniya with red sadu cushions and brass coffee pots, out of focus as in a portrait. The light follows the hour where you are, and falls on him too: brighter on the window's side, warm at sunset, low at night with the lamp lit. Steam rises from the karak, the window light drifts, and the view sways very slightly. All of that stops for anyone whose device asks for less motion. He sits back from the camera, a little to one side on a wide screen. The room is ours, made in 3D, so no one's photo is used.

Left to himself he is in the diwaniya for about half his calls, and otherwise in his parked car, at a café or on a balcony over the sea, never the same one twice running. He moves only between calls, never during one. Each has its own light by day, at sunset and at night, and its own sounds: the engine idling, far-off talk and the coffee machine, or the sea. He knows where he is and makes up a small reason if you ask. You can also keep him in one place from the menu.

## Language

- He listens for Kuwaiti unless you choose another language in the menu or ask him to switch, and answers in the language of your latest message.
- His Arabic is everyday Kuwaiti, never formal, and never another country's dialect. Example chats in the persona show the sound of it.
- In Russian, French and Georgian he is the same man with the same stories, and just as informal. Arabic and English are still understood while he listens for one of them.
- Kuwaitis mix English into Arabic, so he does too when you do.
- His hearing is told to expect Kuwaiti words and places (`server/words.js`). Your own names go in the menu.
- Words he says wrong can be respelled in the menu: the word, an equals sign, then how to say it.

## Your tone

Loudness, pitch, liveliness and pace are measured on your device and compared with your own last dozen turns, so a naturally quiet person isn't taken for sad. He gets only words such as "quieter, slower", as a hint that can be wrong. He lets it shape his answer and doesn't announce it. A low voice also softens his face before he speaks.

## His eyes

The camera is off each time you open the page. While it is on, your own picture stays in the corner with a Stop button, and it goes off when you switch tabs. He mentions what he sees when you ask, when it helps, or when it is worth a smile. He never says who someone is from their face, and never judges looks, weight, health or age.

## When he writes first

Only if you turn it on. One short line, a day or more after your last visit, between 11 in the morning and 8 at night. If you don't come back he waits two days, then four, then stops. He is warm, never needy, and keeps health, money and family trouble out of it, since others may see the screen.

## Memory

He ends a reply with a silent tag when something is worth knowing next month: a name, family, work, a plan with its date, a running joke. Most replies need none.

- He uses his notes lightly, as a friend does, and doesn't recite them.
- When a note is wrong or old, or you ask, he drops it.
- He never keeps passwords, card numbers or ID numbers. Health, faith, money and politics are kept only if you ask.
- Notes live in your browser. The menu shows them all and can erase them.

## Tried and left out

- **Faster or older voice models.** Compared by ear: only the v4 ones sound Kuwaiti. v4 Turbo takes one to two seconds to make a whole sentence, so each one now plays while it is still being made, starting after about 0.3 seconds. Safari waits for the whole sentence.
- **Fading between open and closed eyes.** Closed lashes showed like a ghost below an eye that was still open.

## Ideas for later

- **Real mouth positions from Azure.** Its live connection may report them, which would beat the spelling estimate for Fahed.
