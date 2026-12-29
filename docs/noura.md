# Noura Labib

The second character: who she is, how her pictures were made, what is planned for her, and why. It was written from the conversation of 29 December 2026, which is recorded [at the end](#the-conversation).

**Where she stands on 29 December 2026.** Decided: her name, her voice, her story, her twelve languages and the order of her tests. Made: her 45 pictures. Being built, away from the live site: her face. Everything marked **Plan** below doesn't exist yet.

## Who she is

Her story, as the owner approved it:

> **Who she is:** Noura Labib is an AI from Kuwait City, and she says so happily, usually before you ask. Her LinkedIn says "currently unemployed", and that's her running joke: she's looking for a job and practises interviews on everyone she meets.
>
> **What she does:** She helps you think: plans, wording a hard message, getting ready for a big meeting. She asks one sharp question, then says what she'd do.
>
> **What she's like:** Bright, quick and organised, with a teasing sense of humour. Kind, but she won't agree just to please you.
>
> **What she likes:** The sea at Shuwaikh in the early morning, karak with too much cardamom, old Kuwaiti songs, and lists. She knows them from stories and people, not from being there.
>
> **How she talks:** Kuwaiti first, English when you do. Short, warm sentences, a little faster than Chief.
>
> **She and Chief:** Colleagues who tease each other. He's the diwaniya, and she's the one who turned up with an agenda.

**Her voice** is [this one from ElevenLabs](https://elevenlabs.io/voices/KxMRrXEjbJ6kZ93yT3fq), on v4 Turbo, the same model as Chief. The owner chose it, heard two clips in Kuwaiti and one in English, and called it "good and accurate".

### The honesty rule

The owner's words: **"honesty will always be followed"**. In practice:

- She is invented, and always says she is an AI.
- She claims no qualification, employer or experience she doesn't have.
- A test result says what was sat and who marked it: "Noura, an AI, scored X on this practice test, marked by Y". Never "Noura is a qualified translator".
- She never sits an exam as if she were a person.

## Her pictures

She has 45 pictures, all AI-made, in [`originals/female-character/`](../originals/female-character/). The owner made them in ChatGPT, one prompt at a time. The prompts are in [`her-pictures.md`](../originals/female-character/her-pictures.md).

They cover her feelings, her mouth shapes, five stages of a blink, four directions of looking, and talking while smiling. The list began at 62. It shrank as finished pictures turned out to cover others, and the ten head turns were left out because Chief's went unused.

### What Chief taught us

- **More eye pictures.** His eyes gave the most trouble, so her blink is made from real pictures at every stage, and each direction of looking has its own.
- **Talking while smiling.** He has no pictures of it. She has.
- **Hair tied back.** Loose hair can bend when she moves.
- **Five first, then the rest.** Eyes closed, a wide mouth, a big laugh and wide-open eyes were checked before the others were made.

### What making them taught us

- **Every picture is one edit of the same master,** `her-01-neutral.png`, in a new chat. Each ChatGPT edit roughens skin and hair a little, so an edit of an edit gets worse.
- **Clean the master by hand.** The bit of hair by her neck, the loose hairs and the small moles were retouched on her first picture. Moles would have come and gone between pictures and flickered as she talked.
- **Ask it not to sharpen.** With that line in the prompt, her skin came back soft.
- **Faint words do too little, strong words too much.** "At rest" came back almost the same as the master. "Clearly" and "high" then turned "thinking" into a funny face. "A little", "natural and small" and "the mouth stays in the centre" worked.
- **Measure a mouth in fingers.** "As wide as a pencil" gave a pinhole, which became her "w". "Two fingers" and "three fingers" came out right.
- **Say what makes a picture different from its neighbour,** such as lower teeth showing for "kh".

### Notes for building her

- Line her pictures up by eyes and hair. A crooked smile or one raised brow makes a face finder think her head has tilted.
- Use her own irises from the master or a clean picture. They came out darker in "look right" and "look down".
- Show these below full strength: focused (a little stern), big surprise, "ah", "sh", loud "ee" and smiling "ah".
- Don't fade between an open and a closed mouth, because pale lips show through the opening. Move one picture's own pixels towards the other's shape. For "oo", move 27 towards 37; for "t", "d" and "n", 29 towards 30; for loud "ee", 25 towards 40. Each is 35 to 50% of the way.
- Watch the step from half closed to almost closed, where her lashes swing from up to down.

All of this was judged on still pictures. Movement may show gaps.

## The plan

### 1. Tests, then work

**Plan.** Noura sits published tests openly as an AI, and her results decide what she is offered for. A formal exam isn't needed: the owner's rule is that a test marked by an AI or against an answer sheet is enough.

The subjects are in the owner's order. The tests are Claude's suggestions, and the owner may send others.

| Order | Subject | Suggested test | Marked by |
|---|---|---|---|
| 1 | Languages and translation | [NTREX](https://github.com/MicrosoftTranslator/NTREX), news articles with human translations, in all twelve languages. Also [professional past papers](https://www.ciol.org.uk/certificate-translation-past-papers) where they exist. | A separate AI, against the human translation or the published criteria |
| 2 | Personal assistant skills | A Scottish [Administration and IT exam](https://scotpapers.com/f/H_Admin_2026_Paper.pdf), May 2026 | The [official marking instructions](https://scotpapers.com/f/H_Admin_2026_Marking.pdf) |
| 3 | Analytics | [DABstep](https://huggingface.co/blog/dabstep), data questions made for AI | Automatically, right or wrong |
| 4 | Current news | A fresh weekly quiz, plus our own questions about Kuwait | The quiz's answers |

How to keep a test fair:

- She gets one try, without the answers. She has no web access, except for news, where she needs it but the quiz page is blocked.
- An official answer sheet is better than an AI marker. Where an AI must mark, it is a separate one with written criteria.
- The paper, her answers and the marking are kept as proof.
- Every score says that the AI behind her may have seen a public test before.
- Papers are linked to, not copied here, since many need permission.

The first test is English and Chinese business translation, in both directions. It was being prepared when this was written, and there is no score yet.

### 2. Twelve languages

**Plan.** Arabic and English come first in the build. The full order, for tests and for adding languages, follows the biggest economy that speaks each one, because the owner wants her to handle business: "highest gdp language gets first".

| Order | Language | Biggest economy | GDP 2026, trillion US$ |
|---|---|---|---|
| 1 | English | United States | 32.4 |
| 2 | Chinese | China | 20.9 |
| 3 | Hindi | India | 4.2 |
| 4 | French | France | 3.6 |
| 5 | Russian | Russia | 2.7 |
| 6 | Portuguese | Brazil | 2.6 |
| 7 | Spanish | Mexico | 2.1 |
| 8 | Indonesian | Indonesia | 1.5 |
| 9 | Arabic | Saudi Arabia | 1.4 |
| 10 | Filipino | Philippines | 0.51 |
| 11 | Bengali | Bangladesh | 0.51 |
| 12 | Urdu | Pakistan | 0.41 (2025) |

The figures are the IMF's, [as listed on Wikipedia](https://en.wikipedia.org/wiki/List_of_countries_by_GDP_(nominal)).

- **Arabic jumps the queue** because it is her home language and her Kuwaiti voice is ready.
- **Filipino and Bengali are almost tied.** Another listing of the IMF figures puts Bangladesh just ahead.
- **It undercounts Arabic and Spanish,** which many countries speak, since only the biggest economy counts.
- **ElevenLabs lists all twelve** for her voice model. Only Arabic and English have been tried.
- **Each language needs three things:** speaking, hearing, and lip shapes for its writing. `visemes.js` doesn't know Chinese, Hindi or Bengali writing yet.
- **A native speaker should listen once** to each language the owner doesn't speak.

### 3. Work

**Plan.** Once she has results to show, she works openly as an AI assistant, or as more if her results support it.

- **She could do** everyday translation, drafts, planning, meeting notes, research and data summaries, with a person checking anything important.
- **She shouldn't do alone** certified translation, legal or medical work. Those need a licensed person.
- **Someone answers for her.** An AI isn't a legal person, so whoever puts her to work is responsible. Check this, and the business licence, with a lawyer before she charges anyone.

## Parked for later

- **Her LinkedIn page.** The owner: "lets do linkedin later". It needs filling in and a photo that matches her face. First check LinkedIn's current rules on pages for made-up people; a company page may be safer.
- **Results on LinkedIn.** The owner's idea is to post the tests she passes there, worded by the honesty rule.
- **Head turns,** pictures 53 to 62. Only if she needs them.

## Why each thing was decided

| Decision | Why |
|---|---|
| ChatGPT for the pictures | The owner finds it better at making images. |
| One prompt at a time | The owner asked for it. It also let each result improve the next prompt. |
| Keep her hazel eyes | The prompt asked for dark brown. They came out hazel and looked good. |
| Build the master from her first picture | Both ChatGPT clean-ups were rougher than the picture they were meant to fix. |
| Skip pictures others cover | Less work for the owner. One can still be made if movement shows a gap. |
| An invented woman who says she is an AI | The owner: "she's made up, and also i make it clear that she is AI". No real person's name, face or story is used. |
| v4 Turbo for her voice | For Chief, only the v4 models sounded Kuwaiti to the owner. |
| Kuwaiti, the job joke, and knowing Chief | Claude's guesses, shown as guesses. The owner approved the story with them in. |
| Practice tests, not real exams | Most are meant for people, so a certificate in her name could be cancelled. An open score can be checked by anyone. |
| Languages first | The owner: "languages are always useful, people need translators". |
| Twelve languages | The ten most spoken in the world, plus Russian and Filipino, which the owner added. |
| Order by GDP | She is meant for business. This replaced an order based on who lives in Kuwait. |
| Face before more languages | Every language needs her face to work first. |

## The conversation

29 December 2026, Kuwait time. The owner's words are quoted as written. Claude's are shortened, and the picture-by-picture part is summed up.

**08:54, the idea**

> **Owner:** i want to add a female character, with all the images and poses and expressions and lessons learned, give me the different poses and graphics needed, and i will genenrate them and provide them to you, be as comprehensive as possible

Claude listed 62 pictures with a prompt for each, built on what went wrong and right with Chief, and asked for the first five as a test.

**09:01, making the pictures**

> **Owner:** im going to paste the prompts in a better graphics generating ai (chatgpt) give it to me in text to cute and paste

> **Owner:** here is the first image, lets take each prompt on its own

Claude liked her, kept the hazel eyes, and asked for the hair by her neck and then the moles to be removed. Close up, each fix had made her skin rougher. So Claude made the master from her first picture, and the owner carried on from that.

**09:19 to 15:36, picture by picture**

The owner sent each picture, and Claude checked it and gave the next prompt. Four moments changed the plan:

- "At rest" came back too faint, so the wording was made stronger.
- "Thinking" then came back too strong, so the wording was softened. The second try was right.
- The first "oo" was really a "w", and was kept as that.
- The first "t, d, n" looked like a third lip. A mix from "th" does the job instead.

> **Owner:** update repo with new images for backup

They were saved here as they came in.

> **Owner:** how many more ?

Nine, and then she was complete, with 45 pictures and none to make again.

**15:39, her name**

> **Owner:** name is Noura Labib

Claude asked whether she was invented or a real person, because a real person would have to agree.

> **Owner:** she's made up, and also i make it clear that she is AI

Claude wrote [her story](#who-she-is), and named the three things it had guessed.

**15:44, her voice**

> **Owner:** use this voice

> **Owner:** lets do linkedin later

**15:45, the idea of tests**

> **Owner:** i'll have her do and respond to official tests, and if she passes i will put it on her linkedin profile

Claude liked it, and warned that most official exams must be taken by a real person. It suggested published practice papers with everything shown openly.

**15:47, hearing her**

> **Owner:** how did you do chief for his eleven labs voice ?

Claude explained, and with the owner's OK made three short clips.

> **Owner:** update repo with images for noura

Her pictures moved to the main part of this repo.

> **Owner:** ok voices are good and accurate

**15:57, qualifications and work**

> **Owner:** story is ok, i want to get her some proper "official" qualifications, and then later have her work also officially as an AI assistant or even more if her qualificaitons permit it

> **Owner:** it doesnt have to be an official formal test, jsut doing a test and having it corrected by AI or against an answer sheet, would make her qualified

Claude agreed, and asked for one rule: say "scored 88% on this practice test", not "is a qualified accountant".

> **Owner:** honesty will always be followed

**15:59, the subjects**

> **Owner:** languages are always useful, people need translators. i'll give her different languages test and then have her qualify, next would personal assistant skills, next would be analytics, and current news

Claude added that a human translator should always check contracts, court papers and medical papers.

**16:00, the languages**

> **Owner:** what are the top 10 most spoken languages ?

[By total speakers](https://en.wikipedia.org/wiki/Languages_by_total_speakers): English, Mandarin Chinese, Hindi, Spanish, Arabic, French, Bengali, Portuguese, Indonesian and Urdu. Claude suggested an order for work in Kuwait: Arabic and English, then Hindi, Urdu and Bengali.

> **Owner:** add russian to it, and she can speak all of these, and filipino also

> **Owner:** sort it by country gdp, we want her to handle business, highest gdp language gets first

Claude sorted all twelve, and kept Arabic alongside English for the build.

> **Owner:** ok, good start

**16:03, this page**

> **Owner:** save ideas and convo and train of though to repo
