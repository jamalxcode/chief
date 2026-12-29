// The languages Chief speaks and hears. Shared by the page and the server.
export const EARS = {'ar-KW': 'العربية', 'en-US': 'English', 'ru-RU': 'Русский', 'fr-FR': 'Français', 'ka-GE': 'ქართული'};
export const NAMES = {ar: 'Kuwaiti Arabic', en: 'English', ru: 'Russian', fr: 'French', ka: 'Georgian'};

// The rest of Noura's twelve. She has no Georgian.
export const HERS = {'en-US': EARS['en-US'], 'zh-CN': '中文', 'hi-IN': 'हिन्दी', 'fr-FR': EARS['fr-FR'], 'ru-RU': EARS['ru-RU'], 'pt-BR': 'Português', 'es-ES': 'Español', 'id-ID': 'Indonesia', 'ar-KW': EARS['ar-KW'], 'fil-PH': 'Filipino', 'bn-BD': 'বাংলা', 'ur-PK': 'اردو'};
Object.assign(NAMES, {zh: 'Mandarin Chinese', hi: 'Hindi', pt: 'Portuguese', es: 'Spanish', id: 'Indonesian', fil: 'Filipino', bn: 'Bengali', ur: 'Urdu'});
// The short name of one: fil for fil-PH. Its first two letters would be Finnish.
export const codeOf = l => l.split('-')[0].toLowerCase();

// Which of her twelve a line is in. Latin letters are shared by six, so there small words decide.
const SMALL = {
  es: /[¿¡ñ]|(?<!\p{L})(?:el|los|las|es|está|estoy|buen[oa]s|una|por|para|con|qué|cómo|muy|pero|hola|gracias|sí|yo|tú|usted|del|y|mi|hoy|tengo|quiero)(?!\p{L})/giu,
  pt: /[ãõ]|(?<!\p{L})(?:o|os|as|é|está|estou|uma|um|por|para|com|você|não|bom|boa|bem|tudo|muito|mas|olá|oi|obrigad[oa]|sim|eu|do|da|e|meu|minha|hoje|tenho|quero)(?!\p{L})/giu,
  fr: /[èêàùçœî]|(?<!\p{L})(?:je|tu|il|elle|nous|vous|est|les|des|une|un|pas|le|la|et|que|qui|dans|pour|avec|mais|oui|bonjour|salut|merci|ça|quoi)(?!\p{L})/giu,
  id: /(?<!\p{L})(?:yang|dan|di|ini|itu|saya|aku|kamu|anda|tidak|nggak|apa|ada|bisa|untuk|dengan|dari|sudah|akan|kita|halo|terima|kasih|besok|bagaimana|gimana|kabar|mau|selamat)(?!\p{L})/giu,
  fil: /(?<!\p{L})(?:ang|ng|mga|sa|ko|mo|ako|ikaw|ka|siya|hindi|oo|na|po|kumusta|kamusta|salamat|ano|paano|bukas|naman|lang|ba|yung|kasi|gusto|may|ay|magandang?)(?!\p{L})/giu,
  en: /(?<!\p{L})(?:the|is|are|a|an|and|of|to|in|you|it|i|we|for|with|what|how|my|that|this|do|can|hello|hi|hey|thanks|yes|no|me)(?!\p{L})/giu,
};
// Urdu has letters no Arabic word uses, and small words of its own. Its k, y and two-eyed h are no proof: Kuwaiti
// is sometimes written down with those too. Then it is whichever was spoken last, and Arabic if that isn't known.
const URDU = /[ٹڈڑںےہ]|(?<!\p{L})(?:آپ|اور|کیا|کی|کا|کو|کر|ابھی|بھی|تھا|تھی)(?!\p{L})/gu;
export function tongueOf(text, last) {
  const count = re => text.match(re)?.length ?? 0;
  const by = {arabic: count(/\p{Script=Arabic}/gu), ru: count(/\p{Script=Cyrillic}/gu), zh: count(/\p{Script=Han}/gu)*2, hi: count(/\p{Script=Devanagari}/gu), bn: count(/\p{Script=Bengali}/gu), latin: count(/\p{Script=Latin}/gu)*.5};
  const [best] = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  if (best === 'arabic' && by.arabic) return count(URDU) > by.arabic*.03 || last === 'ur' && count(/[ھکی]/g) > by.arabic*.12 ? 'ur' : 'ar';
  if (best !== 'latin' && by[best]) return best;
  const [[top, most]] = Object.entries(SMALL).map(([l, re]) => [l, count(re)]).sort((a, b) => b[1] - a[1] || (b[0] === 'en') - (a[0] === 'en'));
  return most ? top : 'en';
}

// Which of them a line is in, by its letters. Mixed lines go by whichever there is more of, with
// Latin counting half, since Arabic and the rest often carry English words.
export function languageOf(text) {
  const count = re => text.match(re)?.length ?? 0;
  const by = {ar: count(/\p{Script=Arabic}/gu), ru: count(/\p{Script=Cyrillic}/gu), ka: count(/\p{Script=Georgian}/gu), latin: count(/\p{Script=Latin}/gu)*.5};
  const [best] = Object.entries(by).sort((a, b) => b[1] - a[1])[0];
  if (best !== 'latin' && by[best]) return best;
  const french = count(/[éèêàùçœî]|\b(?:je|tu|il|elle|nous|vous|est|les|des|une|un|pas|le|la|et|que|qui|dans|pour|avec|mais|oui|bonjour|salut|merci|ça|quoi)\b/giu);
  return french > Math.max(1, text.split(/\s+/).length*.2) ? 'fr' : 'en';
}
