// What the page needs to know about whoever it belongs to. For Chief most of it stays where it always was, and `??`
// in app.js finds it there.
import {self, KEEP} from './who.js';
import {HER} from './her.js';
import {NOURA, OPENERS} from './noura.js';
import {opening, REMARKS} from './phone.js';

const one = lines => lines[Math.random()*lines.length | 0];
const hold = {'ar-KW': ['لحظة وحدة...', 'ثواني بس.', 'لحظة، راجعة لك.'], 'en-US': REMARKS.hold['en-US']};
const wave = {...REMARKS.wave, 'ar-KW': REMARKS.wave['ar-KW'].filter(l => l !== 'حي الله من جانا!')};
const left = {...REMARKS.left, 'ar-KW': [...REMARKS.left['ar-KW'].filter(l => !/بروحي/.test(l)), 'لا تقول خلصت المقابلة؟'], 'en-US': [...REMARKS.left['en-US'], 'Is the interview over already?']};

const NOURAS = {
  face: HER, openers: OPENERS, topics: NOURA.topics, ears: ['ar-KW', 'en-US'],
  name: /(?<!\p{L})[وف]?نور[ةه](?!\p{L})|\bnou?rah?\b/giu,
  // She has no prayers to say, no guests and no hours to sleep, so her moods and excuses are her own.
  opening(last) { return one(Object.keys(NOURA.openings).filter(o => o !== last)); },
  remarks: {...REMARKS, hold, wave, left},
  busy: {'ar-KW': ['مشغولة شوي، دقايق وأدق عليك.', 'السموحة، ما أقدر أرد الحين. أدق عليك بعد شوي.', 'عطني دقيقة أرتب أفكاري وأدق عليك.'], 'en-US': ['Can’t talk right now. I’ll ring you in a minute.', 'Give me a minute and I’ll ring you.', 'Let me finish one list and I’ll call you back.']},
  quips: {
    'ar-KW': {think: ['إي...', 'اممم...', 'زين...', 'أها...', 'والله...', 'شوف...'], hear: ['إي.', 'أها.', 'إي والله.', 'اهم.'], yes: ['إي والله!', 'يا سلام!', 'بالضبط!'], laugh: ['هههههه', 'ههههه', 'هههههههه', 'هههه، لا عاد!'], wow: ['لا!', 'صج؟', 'شنو؟!'], sad: ['أوف.', 'يا الله.', 'لا حول.']},
    'en-US': {think: ['Hmm...', 'Okay...', 'Right...', 'Well...'], hear: ['Mm-hm.', 'Yeah.', 'Right.', 'Uh-huh.'], yes: ['Exactly!', 'Oh, nice!'], laugh: ['Hahaha!', 'Ahahaha!', 'Haha!', 'Haha, stop!'], wow: ['No!', 'Really?', 'What?!'], sad: ['Oh no.', 'Oof.']},
  },
};
export const WHO = {keep: KEEP, opening, remarks: REMARKS, ...(self === 'noura' && NOURAS)};
