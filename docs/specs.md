# Design specs

These rules hold for every screen, and are checked before each release. `test/specs.test.mjs` checks what a machine can;
a person or Claude looks at the rest and adds to the log at the end.

**SPEC-1: Sensory feedback**
1. Every primary action triggers immediate haptic, sound or visual feedback within 100ms.
2. Feedback strength matches how important the action is: light taps for minor actions, stronger cues for commits.
3. Users can mute sounds. Haptics follow the system settings.

**SPEC-2: Freshness**
1. Ship something visible, like content, features or polish, at least once a month.
2. Show what's new after an update with a short dismissible note. Never block the user with it.
3. Rotate dynamic content such as tips, featured items or seasonal touches so screens don't go stale.

**SPEC-3: Predictable patterns**
1. Use the platform's standard navigation, gestures and controls. Never redefine a familiar gesture.
2. Icons, labels and button positions stay the same on every screen.
3. Any new interaction needs an on-screen hint and must also be reachable a conventional way.

**SPEC-4: Occupied waiting**
1. Any wait over 300ms shows a loading indicator. Waits over 2s show progress or a step description.
2. Use skeleton screens (grey placeholders shaped like the content), not blank screens or plain spinners.
3. Long tasks can run in the background and notify the user when finished.

**SPEC-5: Minimal choices**
1. Each screen has one primary action and no more than five visible options.
2. Hide rarely used features (used by under 10% of users) behind "More" or settings.
3. Give smart defaults so users can finish their first task without configuring anything.
4. New users get a short onboarding checklist of three to five steps.

**Acceptance check:** before release, check every screen against SPEC-1 to SPEC-5 and log any failures.

## At a release

1. Change `NEWS` in `public/js/touch.js`: a new id, and one line on what is new.
2. Run `npm test`. Look at each screen, folded and open.
3. Add to the log.

## Log

### 28 December 2026

Screens: access code, main, menu, ringing, call, fixing a word.

| Rule | What failed | Now |
|---|---|---|
| 1.1, 1.2 | No button gave a sound or looked pressed | All look pressed at once and tick softly. Those that set something going play two notes |
| 1.3 | Ringing ignored Sound off | Everything keeps to it |
| 2.2 | Nothing said what was new | A one-line note above the talk button, closed with a press, shown once |
| 2.3 | The message box always said the same | A new suggestion each day, some by season |
| 3.2 | On its side, a call's buttons lost their labels | Labels stay |
| 3.3 | Nothing told you about tapping for the buttons or dragging your picture | A hint in the first two calls. The arrow keys move the picture too |
| 4.1 | Checking the code, turning on the camera or messages, and the sound test showed little or nothing | A sign on the button, and words after two seconds. "Still thinking" when he takes long |
| 4.2 | An empty screen while his face loaded, and no placeholders for guessed words | His grey outline, and grey pills |
| 5.1 | Seven things on the main screen, and a menu of about sixteen parts in one list | At most five, and five groups that open one at a time |
| 5.2 | Test sound was on the main screen | In Settings, with Sound. Expressions are under How he is, folded away |
| 5.4 | No first steps | Four, which tick themselves off |

Set aside, and why:

- **1.1, haptics on iPhone.** Safari gives pages no vibration, so there it is sound and looks. Android vibrates.
- **3.2, positions on a call.** On its side the buttons go down the edge, in the same order, because along the bottom they would cover his face.
- **4.1, thinking on a call.** No sign, because a real call has none and being believable comes first. His face and small sounds show it.
- **4.3, long tasks.** Nothing here takes long enough to leave running. His daily message already comes as a notification.
- **5.1, words you said.** Each can be tapped to fix it, but they read as text and aren't counted. With the camera on outside a call its Stop button is a sixth option, kept because turning a camera off must never be hidden.
- **5.2, "under 10% of users".** The site doesn't count what people use, so this is a judgment.

### 28 December 2026, second release

New: the calling screen, Recent calls, One memory on all your devices.

| Rule | What was checked |
|---|---|
| 1.1 | New buttons press and tick like the rest |
| 2.2 | A new line says you can ring him and ask him to wink |
| 3.2 | Cancel sits where Decline does, and the camera button looks as it does in a call |
| 4.1 | Joining, copying and erasing show a sign, and words after two seconds |
| 5.1 | Two choices while calling. The menu's "What he knows about you" folds its new parts away, so at most five show |
| 5.3 | He can be rung with nothing set up. The online memory stays off until chosen |

### 28 December 2026, third release

New: a call at a time you set, three more places, laughing with you.

| Rule | What was checked |
|---|---|
| 1.1 | Setting a call is a weighty press; the rest tick |
| 2.2 | A new line says he can ring at a time, laughs with you and gets about |
| 3.3 | The menu says you can also just ask him to ring, and asking him has a place in the menu |
| 4.1 | Turning the notification on shows a sign while it works |
| 5.1 | Setting a call is folded away until opened, and is then three choices. Where he sits has five; the plain studio made way for the new places |
| 5.3 | The time is filled in already, and he picks where he sits by himself |

### 28 December 2026, fourth release

Fixed after the first real call, with a TV on and the phone on loudspeaker: he talked to the TV and to himself, then no longer answered.

| Rule | What was checked |
|---|---|
| 1.1 | Letting something pass is now said on a call too, at most twice in one |
| 2.2 | A new line says he can tell you from the TV and stays quiet while you are busy |
| 4.1 | Nothing leaves him stuck: every wait has an end, and he says so and listens again |
| 5.1 | No new choices on any screen |

### 28 December 2026, fifth and sixth releases

He answers sooner. Then: a calmer face at rest, feelings that build and fade, a body, light that fits the place, and a life that goes on.

| Rule | What was checked |
|---|---|
| 1.1 | His face shows the first feeling before his first word |
| 2.2 | A new line says he has news of his own, and can be put away |
| 4.1 | His day is written while you talk, and never holds up an answer |
| 5.1 | No new choices on any screen |

### 28 December 2026, seventh release

How he talks: his voice changes with what he says, and he can answer with a look.

| Rule | What was checked |
|---|---|
| 1.1 | A look for an answer shows on his face at once, and he goes on listening |
| 2.2 | A new line says what changed, in English and Arabic |
| 4.1 | The first sentence never waits for a breath |
| 5.1 | No new choices on any screen |

### 28 December 2026, eighth release

On an opened iPhone Duo your camera picture stood sideways, a fault in Safari. He turns it upright by your face.

| Rule | What was checked |
|---|---|
| 3.1 | Your picture stands upright and mirrored on every screen of the call, folded and opened |
| 5.1 | No button for it: it is put right by itself |

### 28 December 2026, ninth release

He reacts the moment you stop talking, while the rest of his answer is on its way. His blink no longer stops at a flat slit: the lid keeps its curve, carries its lashes and opens fast.

| Rule | What was checked |
|---|---|
| 1.1 | Something fitting is heard soon after you stop |
| 2.2 | A new line says what changed, in English and Arabic |
| 4.1 | The wait is filled with him, not with a sign |
| 5.1 | No new choices on any screen |

### 28 December 2026, tenth release

On a call he sits a little off the middle, differently each time, and changes posture every few minutes.

| Rule | What was checked |
|---|---|
| 1.1 | He never shifts while you or he is talking |
| 2.2 | The new line says what changed, in English and Arabic |
| 3.1 | The buttons and your picture stay where they were |
| 5.1 | No new choices on any screen |

### 28 December 2026, eleventh release

He keeps his eyes on you, and an open page moves to a new version by itself.

| Rule | What was checked |
|---|---|
| 2.2 | A new line says what changed, in English and Arabic |
| 3.1 | The page never reloads during a call, a conversation, an open menu or a half-written message |
| 5.1 | No new choices on any screen |

### 28 December 2026, twelfth release

His head goes with his voice, and his eyes are measured against real people's.

| Rule | What was checked |
|---|---|
| 1.1 | His head moves with what is heard, never against it |
| 2.2 | A new line says what changed, in English and Arabic |
| 5.1 | No new choices on any screen |
