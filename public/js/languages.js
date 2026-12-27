// The languages Chief speaks and hears. Shared by the page and the server.
export const EARS = {'ar-KW': 'العربية', 'en-US': 'English', 'ru-RU': 'Русский', 'fr-FR': 'Français', 'ka-GE': 'ქართული'};
export const NAMES = {ar: 'Kuwaiti Arabic', en: 'English', ru: 'Russian', fr: 'French', ka: 'Georgian'};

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
