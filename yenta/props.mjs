// yenta/props.mjs — the little drawing Yenta holds up beside her on each screen of the short form (Oren, #mait,
// 9 Dec 2026: "many more drawings in our style, so the screens feel inviting and fun"). Same hand as face.mjs: ink
// outline 3, flat cream / red / mustard / blue. One drawing per screen, one focal point (calm design). Pure strings.
const INK = '#2B2140';
const RED = '#B3262E';
const MUS = '#E8B33A';
const BLUE = '#4B6B8A';
const S = `stroke="${INK}" stroke-width="3" stroke-linejoin="round"`;
const S2 = `stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"`;
const HEART = 'M40 66 C12 47 14 22 30 24 C36 25 40 30 40 35 C40 30 44 25 50 24 C66 22 68 47 40 66Z';
const flame = (x, y) => `<circle cx="${x}" cy="${y + 4}" r="10" fill="${MUS}" opacity=".25"/><path d="M${x} ${y - 6} Q${x + 6} ${y + 2} ${x} ${y + 7} Q${x - 6} ${y + 2} ${x} ${y - 6}Z" fill="${MUS}" ${S2}/>`;

export const PROPS = {
  // a name tag
  name: `<rect x="8" y="18" width="64" height="48" rx="8" fill="${RED}" ${S}/><path d="${HEART}" fill="#fff" transform="translate(30 17) scale(.25)"/><rect x="14" y="38" width="52" height="22" rx="4" fill="#fff" ${S2}/><path d="M22 51 Q28 43 33 50 T45 49 T58 47" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
  // a birthday cake
  age: `${flame(28, 16)}${flame(40, 13)}${flame(52, 16)}<rect x="25.5" y="26" width="5" height="16" rx="2" fill="${BLUE}" ${S2}/><rect x="37.5" y="23" width="5" height="19" rx="2" fill="#fff" ${S2}/><rect x="49.5" y="26" width="5" height="16" rx="2" fill="${BLUE}" ${S2}/><rect x="14" y="42" width="52" height="26" rx="6" fill="#fff" ${S}/><path d="M14 50 Q20 57 26 50 Q32 57 38 50 Q44 57 50 50 Q56 57 62 50 L66 50" stroke="${RED}" stroke-width="5" fill="none" stroke-linecap="round"/><rect x="8" y="66" width="64" height="7" rx="3.5" fill="${MUS}" ${S2}/>`,
  // two hearts
  who: `<path d="${HEART}" fill="${MUS}" ${S} transform="translate(26 -6) scale(.7)"/><path d="${HEART}" fill="${RED}" ${S} transform="translate(-6 8) scale(.9)"/>`,
  // an hourglass
  range: `<path d="M26 14 Q26 34 40 40 Q26 46 26 66 H54 Q54 46 40 40 Q54 34 54 14Z" fill="#fff" ${S}/><path d="M31 22 H49 Q47 33 40 36 Q33 33 31 22Z" fill="${MUS}"/><path d="M30 64 Q40 50 50 64Z" fill="${MUS}"/><path d="M20 12 H60 M20 68 H60" stroke="${BLUE}" stroke-width="6" stroke-linecap="round"/><path d="M20 12 H60 M20 68 H60" stroke="${INK}" stroke-width="1.5" stroke-linecap="round" fill="none" opacity=".4"/>`,
  // a map pin by the sea
  area: `<path d="M6 72 Q14 66 22 72 T38 72 T54 72 T70 72" stroke="${BLUE}" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M40 66 C24 46 18 38 18 30 A22 22 0 0 1 62 30 C62 38 56 46 40 66Z" fill="${RED}" ${S}/><circle cx="40" cy="30" r="8" fill="#fff" ${S2}/>`,
  // a suitcase
  stay: `<path d="M31 26 V18 Q31 14 35 14 H45 Q49 14 49 18 V26" fill="none" ${S}/><rect x="10" y="26" width="60" height="42" rx="7" fill="${MUS}" ${S}/><path d="M25 27 V67 M55 27 V67" stroke="${RED}" stroke-width="5"/><circle cx="40" cy="46" r="6" fill="#fff" ${S2}/><circle cx="20" cy="70" r="3.5" fill="${INK}"/><circle cx="60" cy="70" r="3.5" fill="${INK}"/>`,
  // a ring
  status: `<circle cx="40" cy="50" r="19" fill="none" stroke="${INK}" stroke-width="11"/><circle cx="40" cy="50" r="19" fill="none" stroke="${MUS}" stroke-width="6"/><path d="M29 22 L35 13 H45 L51 22 L40 33Z" fill="#CFE6F5" ${S2}/><path d="M29 22 H51 M35 13 L40 22 L45 13" stroke="${INK}" stroke-width="1.5" fill="none"/><path d="M63 12 l2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2z" fill="${MUS}" stroke="${INK}" stroke-width="1.5"/>`,
  // a teddy bear
  kids: `<circle cx="27" cy="17" r="7" fill="#C68B59" ${S2}/><circle cx="53" cy="17" r="7" fill="#C68B59" ${S2}/><ellipse cx="40" cy="58" rx="19" ry="16" fill="#C68B59" ${S}/><ellipse cx="40" cy="60" rx="9" ry="8" fill="#F2D3B0"/><circle cx="40" cy="30" r="16" fill="#C68B59" ${S}/><ellipse cx="40" cy="36" rx="7" ry="5" fill="#F2D3B0"/><circle cx="34" cy="27" r="2.5" fill="${INK}"/><circle cx="46" cy="27" r="2.5" fill="${INK}"/><circle cx="40" cy="34" r="2.5" fill="${INK}"/><path d="M33 46 L40 50 L47 46 L47 52 L40 48 L33 52Z" fill="${RED}" stroke="${INK}" stroke-width="1.5"/>`,
  // a pram
  wantKids: `<path d="M64 40 L68 24 H75" stroke="${INK}" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M12 40 A28 28 0 0 1 40 12 V40Z" fill="${RED}" ${S}/><path d="M12 40 H64 Q62 60 38 60 Q16 60 12 40Z" fill="${BLUE}" ${S}/><circle cx="24" cy="67" r="7" fill="#fff" ${S2}/><circle cx="54" cy="67" r="7" fill="#fff" ${S2}/>`,
  // Shabbat candles
  jewish: `${flame(29, 17)}${flame(51, 17)}<rect x="24" y="26" width="10" height="36" rx="2" fill="#fff" ${S2}/><rect x="46" y="26" width="10" height="36" rx="2" fill="#fff" ${S2}/><path d="M20 62 H38 L35 70 H23Z M42 62 H60 L57 70 H45Z" fill="${MUS}" ${S2}/>`,
  // a Star of David
  partnerJewish: `<circle cx="40" cy="40" r="32" fill="${MUS}" opacity=".22"/><path d="M40 10 L66 55 H14Z M40 70 L14 25 H66Z" fill="none" stroke="${INK}" stroke-width="9" stroke-linejoin="round"/><path d="M40 10 L66 55 H14Z M40 70 L14 25 H66Z" fill="none" stroke="${BLUE}" stroke-width="4.5" stroke-linejoin="round"/>`,
  // a coffee cup and its steam (a gentle way to ask about smoking)
  smoking: `<path d="M30 26 Q24 18 30 12 M42 26 Q36 18 42 12" stroke="#A89F95" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M14 32 H56 V52 Q56 68 35 68 Q14 68 14 52Z" fill="#fff" ${S}/><path d="M56 38 Q68 38 68 47 Q68 56 56 55" fill="none" ${S}/><path d="M14 42 H56" stroke="${RED}" stroke-width="5"/><rect x="8" y="68" width="58" height="6" rx="3" fill="${MUS}" ${S2}/>`,
  // a camera
  photo: `<path d="M28 24 L32 15 H48 L52 24" fill="${BLUE}" ${S}/><rect x="8" y="24" width="64" height="44" rx="8" fill="${BLUE}" ${S}/><circle cx="40" cy="46" r="14" fill="#fff" ${S}/><circle cx="40" cy="46" r="6" fill="${INK}"/><circle cx="37" cy="43" r="2" fill="#fff"/><rect x="56" y="30" width="9" height="6" rx="2" fill="${MUS}" stroke="${INK}" stroke-width="1.5"/>`,
  // a padlock
  hide: `<path d="M26 38 V27 A14 14 0 0 1 54 27 V38" fill="none" stroke="${INK}" stroke-width="7"/><path d="M26 38 V27 A14 14 0 0 1 54 27 V38" fill="none" stroke="#A89F95" stroke-width="3"/><rect x="16" y="36" width="48" height="36" rx="8" fill="${MUS}" ${S}/><circle cx="40" cy="51" r="4.5" fill="${INK}"/><rect x="38" y="53" width="4" height="10" rx="2" fill="${INK}"/>`,
  // a speech bubble with a heart
  oneThing: `<path d="M12 12 H68 Q72 12 72 16 V50 Q72 54 68 54 H36 L22 68 V54 H12 Q8 54 8 50 V16 Q8 12 12 12Z" fill="#fff" ${S}/><path d="${HEART}" fill="${RED}" ${S2} transform="translate(22 6.5) scale(.45)"/>`,
  // the end: a party popper
  end: `<path d="M12 72 L28 32 L50 54Z" fill="${MUS}" ${S}/><path d="M18 58 L36 66 M23 45 L44 58" stroke="${RED}" stroke-width="4"/><rect x="48" y="14" width="7" height="7" rx="1.5" fill="${RED}" transform="rotate(20 51 17)"/><circle cx="64" cy="30" r="4" fill="${BLUE}"/><rect x="36" y="8" width="6" height="6" rx="1.5" fill="${MUS}" stroke="${INK}" stroke-width="1"/><circle cx="66" cy="50" r="3.5" fill="${MUS}" stroke="${INK}" stroke-width="1"/><path d="M40 26 Q48 18 44 10 M56 40 Q66 38 72 42" stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"/>`,
};

// propSvg — the drawing for one screen ('end' for the last), or '' for a screen without one.
export function propSvg(id) {
  const p = PROPS[id];
  return p ? `<svg viewBox="0 0 80 80" class="prop" aria-hidden="true">${p}</svg>` : '';
}
