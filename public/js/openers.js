// His first reactions, said the moment you stop, while the rest of his answer is on its way. Their sound is made once
// and kept on your device. A small, quick model says what kind of moment it is; see /api/open. None of them answers a
// question or promises anything, since what follows is written without knowing which it was.
export const MOMENTS = {
  good: {mood: 'smile', when: 'good news or a success of theirs'}, bad: {mood: 'concern', when: 'trouble, bad news, a loss of a job or money, sadness'}, ill: {mood: 'concern', when: 'they or someone close is ill or hurt'},
  tired: {mood: 'soft', when: 'they are tired, busy, fed up with something ordinary such as work or traffic'}, shock: {mood: 'surprised', when: 'something really surprising, neither good nor bad'}, funny: {mood: 'laugh', when: 'a joke or a funny mishap'},
  opinion: {mood: 'thinking', when: 'they ask what he thinks, prefers or would advise'}, self: {mood: 'smile', when: 'they ask him how he is. Never when they say how they are themselves'}, hello: {mood: 'smile', when: 'a greeting and nothing else'}, thanks: {mood: 'soft', when: 'they thank him'},
  pleasant: {mood: 'smile', when: 'they tell of something pleasant or everyday they did or plan'},
};
export const OPENERS = {
  ar: {
    good: ['يا سلام، خوش خبر!', 'لا عاد! والله فرحتني.', 'كفو والله، تستاهل!', 'الله الله، شهالأخبار الحلوة!'], bad: ['أوف... الله يعينك.', 'لا حول... والله ما تستاهل.', 'يا ربي، شهالحالة.'], ill: ['سلامات، ما تشوف شر.', 'لا، سلامات والله.'],
    tired: ['إي والله، حاس فيك.', 'أوف، الله يعطيك العافية.', 'ذبحونا والله!'], shock: ['لا عاد! صج والله؟', 'لا تقول!', 'شنو شنو؟ يا معوّد!'], funny: ['هههه، لا هذي قوية!', 'هههه، مو صاحين والله!', 'هههه، يا حليلك والله.'],
    opinion: ['والله شوف...', 'اممم، خل أفكر فيها...', 'هذي يبيلها تفكير...', 'بصراحة؟'], self: ['والله الحمد لله، ماشي الحال.', 'الحمد لله، بخير والله.'], hello: ['هلا والله، هلا!', 'يا هلا ومرحبا!'], thanks: ['أفا عليك، ولو.', 'ولو، ما بينا هالكلام.'],
    pleasant: ['أحلى شي والله.', 'يا سلام عليك.', 'أها، زين زين.'],
  },
  en: {
    good: ['Oh, that’s great news!', 'No way, good for you!', 'Ah, I love that.'], bad: ['Oof... that’s rough.', 'Oh no. I’m sorry.'], ill: ['Oh no, get well soon.', 'Ah, that’s no fun.'], tired: ['Ah, I hear you.', 'Yeah, I get that.'],
    shock: ['Wait, seriously?', 'No! You’re kidding.'], funny: ['Haha, oh that’s good.', 'Haha, unbelievable!'], opinion: ['Well, look...', 'Hmm, let me think...', 'Honestly?'], self: ['I’m good, thank God.', 'Can’t complain.'], hello: ['Hey, hey!', 'Hey, there you are.'], thanks: ['Ah, come on, anytime.'],
    pleasant: ['Ah, nice.', 'Oh, lovely.'],
  },
};
