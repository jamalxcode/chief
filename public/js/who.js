// Who this page belongs to. The site's own page is Chief's. /noura is the same page with data-self="noura" on it,
// put there by the server, and keeps everything about its talks under its own name.
export const self = globalThis.document?.documentElement?.dataset?.self === 'noura' ? 'noura' : 'chief';
export const api = path => self === 'chief' ? path : `${path}?self=${self}`;
export const KEEP = self + '.';
