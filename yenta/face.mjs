// yenta/face.mjs — Yenta's face, drawn from the chosen design (~/god-work/mait/design/v5.html, decided in #mait on
// 2 Dec 2026): the illustrated aunt with a red scarf, round glasses, pearls and mustard earrings. Pure: strings only, no DOM.
// The page draws the SVG once and swaps only the eyes, mouth and hand groups when her mood changes (app.js setMood).
const INK = '#2B2140';
const SKIN = '#F2C9A5';

// MOODS — the five faces of the design: listen (eyes closed in a smile, hand to her ear), nu (raised brows), wink,
// proud (big smile, hands up), talk (open mouth; the page moves it with her voice), and smile (eyes open, a soft smile:
// her face at rest, so she never sits there with her mouth open).
export const MOODS = ['smile', 'listen', 'nu', 'wink', 'proud', 'talk'];

export const EYES = {
  smile: `<circle cx="58" cy="72" r="4" fill="${INK}"/><circle cx="90" cy="72" r="4" fill="${INK}"/>`,
  listen: `<path d="M52 72 Q58 77 64 72" stroke="${INK}" stroke-width="3" fill="none"/><path d="M84 72 Q90 77 96 72" stroke="${INK}" stroke-width="3" fill="none"/>`,
  nu: `<circle cx="58" cy="72" r="4" fill="${INK}"/><circle cx="90" cy="72" r="4" fill="${INK}"/><path d="M50 60 L64 63" stroke="${INK}" stroke-width="3"/><path d="M98 58 L84 63" stroke="${INK}" stroke-width="3"/>`,
  wink: `<circle cx="58" cy="72" r="4" fill="${INK}"/><path d="M84 73 Q90 68 96 73" stroke="${INK}" stroke-width="3" fill="none"/>`,
  proud: `<path d="M52 73 Q58 67 64 73" stroke="${INK}" stroke-width="3" fill="none"/><path d="M84 73 Q90 67 96 73" stroke="${INK}" stroke-width="3" fill="none"/>`,
  talk: `<circle cx="58" cy="72" r="4" fill="${INK}"/><circle cx="90" cy="72" r="4" fill="${INK}"/>`,
};
export const MOUTH = {
  smile: `<path d="M62 94 Q74 103 86 94" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  listen: `<path d="M64 95 Q74 100 84 95" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  nu: `<path d="M64 98 Q74 92 84 98" stroke="${INK}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  wink: `<path d="M58 92 Q74 106 92 92" stroke="${INK}" stroke-width="3" fill="#fff" stroke-linecap="round"/>`,
  proud: `<path d="M56 91 Q74 110 92 91 Z" fill="${INK}"/><path d="M62 93 Q74 99 86 93" stroke="#fff" stroke-width="3" fill="none"/>`,
  talk: `<ellipse id="lips" cx="74" cy="96" rx="8" ry="6" fill="${INK}"/>`,
};
export const HAND = {
  smile: '',
  listen: `<path d="M126 92 Q140 70 128 58" stroke="${SKIN}" stroke-width="13" stroke-linecap="round" fill="none"/>`,
  nu: `<ellipse cx="26" cy="150" rx="13" ry="8" fill="${SKIN}" stroke="${INK}" stroke-width="2.5" transform="rotate(-20 26 150)"/><ellipse cx="122" cy="150" rx="13" ry="8" fill="${SKIN}" stroke="${INK}" stroke-width="2.5" transform="rotate(20 122 150)"/>`,
  wink: `<circle cx="124" cy="146" r="10" fill="${SKIN}" stroke="${INK}" stroke-width="2.5"/><rect x="120" y="122" width="7" height="20" rx="3.5" fill="${SKIN}" stroke="${INK}" stroke-width="2.5"/>`,
  proud: `<circle cx="24" cy="128" r="10" fill="${SKIN}" stroke="${INK}" stroke-width="2.5"/><circle cx="124" cy="128" r="10" fill="${SKIN}" stroke="${INK}" stroke-width="2.5"/>`,
  talk: '',
};

const PEARLS = [...Array(9)].map((_, i) => `<circle cx="${50 + i * 6}" cy="${(124 + Math.sin(i / 8 * Math.PI) * 8).toFixed(1)}" r="3.2" fill="#fff" stroke="${INK}" stroke-width="1.2"/>`).join('');

// yentaSvg — the whole figure in one mood. The head (#yhead) tilts and the eyes (#yeyes) blink in CSS; the groups
// #yeyes, #ymouth and #yhand are the parts a mood change replaces.
export function yentaSvg(mood = 'smile') {
  const m = MOODS.includes(mood) ? mood : 'smile';
  return `<svg viewBox="0 0 148 178" role="img" aria-label="Yenta" class="yenta">
<path d="M14 178 Q16 120 74 114 Q132 120 134 178 Z" fill="#4B6B8A" stroke="${INK}" stroke-width="3"/>
<path d="M60 116 L74 140 L88 116" fill="#fff" stroke="${INK}" stroke-width="2.5"/>
<g id="yhead">
<circle cx="74" cy="76" r="40" fill="${SKIN}" stroke="${INK}" stroke-width="3"/>
<path d="M30 74 Q30 26 74 24 Q118 26 118 74 Q108 46 74 44 Q40 46 30 74Z" fill="#B3262E" stroke="${INK}" stroke-width="3"/><path d="M44 40 l4 4 l-4 4 l-4 -4z M74 32 l4 4 l-4 4 l-4 -4z M104 40 l4 4 l-4 4 l-4 -4z" fill="#E8B33A"/><path d="M114 64 Q134 76 120 98" fill="none" stroke="#B3262E" stroke-width="9" stroke-linecap="round"/>
<g id="yeyes">${EYES[m]}</g>
<circle cx="58" cy="72" r="13" fill="#fff" fill-opacity=".35" stroke="${INK}" stroke-width="3"/><circle cx="90" cy="72" r="13" fill="#fff" fill-opacity=".35" stroke="${INK}" stroke-width="3"/><path d="M71 71 Q74 68 77 71" stroke="${INK}" stroke-width="3" fill="none"/>
<g id="ymouth">${MOUTH[m]}</g>
<circle cx="44" cy="88" r="6" fill="#EE9C8A" opacity=".55"/><circle cx="104" cy="88" r="6" fill="#EE9C8A" opacity=".55"/>
<circle cx="34" cy="88" r="6.5" fill="#E8B33A" stroke="${INK}" stroke-width="2"/><circle cx="114" cy="88" r="6.5" fill="#E8B33A" stroke="${INK}" stroke-width="2"/>
</g>
${PEARLS}<g id="yhand">${HAND[m]}</g></svg>`;
}
