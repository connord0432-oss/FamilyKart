import { KART_COLORS } from './kart.js';
import { CAST, castOf, lookOf, pickLine } from './cast.js';
import { portrait } from './portraits.js';
import qrcode from 'qrcode-generator';
import { TRACK_DEFINITIONS } from './tracks.js';
import { ITEM_CATALOG } from './items.js';
import { PHYSICS } from './physics.js';
import { LIGHT } from './quality.js';
import { viewport } from './viewport.js';
import { buildInviteUrl, sanitizeRoomCode } from './net.js';
import toyshopPhoto from './thumbs/toyshop.jpg?inline';
import sistersPhoto from './thumbs/sisters.jpg?inline';
import dechmontPhoto from './thumbs/dechmont.jpg?inline';

/** In-game photos of each world for the menus. */
const TRACK_PHOTOS = { toyshop: toyshopPhoto, sisters: sistersPhoto, dechmont: dechmontPhoto };

export const GP_POINTS = [15, 12, 10, 8, 6, 4, 2, 1];

const REEL_ORDER = ['cocoa', 'snowball', 'bauble', 'triple_cocoa', 'star', 'sleigh', 'blueshell', 'blizzard', 'sprout'];

export function formatOrdinal(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return `${n}${s[(v - 20) % 10] || s[v] || s[0]}`;
}

function formatOrdinalParts(n) {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return {
    num: String(n),
    suffix: s[(v - 20) % 10] || s[v] || s[0],
  };
}

export function formatRaceTime(sec) {
  const s = Math.max(0, sec || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem.toFixed(2)}`;
}

// ---------------------------------------------------------------------------
// Bespoke High-Craft Vector SVG Icons (Mario Kart–Style Glossy Festive Art)
// Unique IDs per instance prefix keep simultaneous HUD + Reel + Touch SVGs crisp.
// ---------------------------------------------------------------------------
function makeCocoaSvg(p) {
  return `
  <svg viewBox="0 0 80 80" class="mk-item-svg" aria-hidden="true">
    <defs>
      <radialGradient id="${p}-cglow" cx="50%" cy="46%" r="50%">
        <stop offset="0%" stop-color="#fef08a" stop-opacity="0.72"/>
        <stop offset="55%" stop-color="#f97316" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="#f97316" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${p}-cmug" x1="18%" y1="0%" x2="88%" y2="100%">
        <stop offset="0%" stop-color="#ff4d6d"/>
        <stop offset="40%" stop-color="#e11d48"/>
        <stop offset="100%" stop-color="#881337"/>
      </linearGradient>
      <linearGradient id="${p}-cgold" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="45%" stop-color="#f59e0b"/>
        <stop offset="100%" stop-color="#fde047"/>
      </linearGradient>
      <linearGradient id="${p}-ccream" x1="20%" y1="0%" x2="80%" y2="100%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="68%" stop-color="#fef3c7"/>
        <stop offset="100%" stop-color="#cbd5e1"/>
      </linearGradient>
      <linearGradient id="${p}-csteam" x1="0%" y1="100%" x2="0%" y2="0%">
        <stop offset="0%" stop-color="#fde68a" stop-opacity="0.95"/>
        <stop offset="100%" stop-color="#ffffff" stop-opacity="0.2"/>
      </linearGradient>
      <linearGradient id="${p}-ccane" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="100%" stop-color="#fee2e2"/>
      </linearGradient>
    </defs>
    <circle cx="40" cy="44" r="35" fill="url(#${p}-cglow)"/>
    <!-- Golden curling steam -->
    <path d="M25 26 C21 20, 29 14, 24 7" fill="none" stroke="url(#${p}-csteam)" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M36 22 C33 16, 40 12, 37 5" fill="none" stroke="#fef08a" stroke-width="3.2" stroke-linecap="round" opacity="0.92"/>
    <path d="M47 24 C44 18, 52 14, 49 8" fill="none" stroke="url(#${p}-csteam)" stroke-width="3.4" stroke-linecap="round"/>
    <!-- Candy-cane stirrer -->
    <g transform="rotate(24 53 26)">
      <path d="M51 39 L51 16 C51 10, 61 10, 61 16" fill="none" stroke="#1e1b4b" stroke-width="9.5" stroke-linecap="round"/>
      <path d="M51 39 L51 16 C51 10, 61 10, 61 16" fill="none" stroke="url(#${p}-ccane)" stroke-width="5.6" stroke-linecap="round"/>
      <path d="M49 31 L53 28 M49 24 L53 21 M49 17 L54 14 M55 11.5 L59 15" stroke="#e11d48" stroke-width="2.7" stroke-linecap="round"/>
    </g>
    <!-- Mug handle -->
    <path d="M53 41 C66 40, 67 60, 52 60" fill="none" stroke="#1e1b4b" stroke-width="10.5" stroke-linecap="round"/>
    <path d="M53 41 C65 40, 66 60, 52 60" fill="none" stroke="#e11d48" stroke-width="5.6" stroke-linecap="round"/>
    <path d="M56 43.5 C61.5 44, 62 50, 59.5 54" fill="none" stroke="#fda4af" stroke-width="1.9" stroke-linecap="round"/>
    <!-- Mug body -->
    <path d="M16 35 L58 35 L54.5 64 C53.8 70.5, 48.5 73, 37 73 C25.5 73, 20.2 70.5, 19.5 64 Z"
      fill="url(#${p}-cmug)" stroke="#1e1b4b" stroke-width="3.6" stroke-linejoin="round"/>
    <!-- Festive golden stripe band -->
    <path d="M17.8 53 L56.2 53 L55.4 60 L18.6 60 Z" fill="url(#${p}-cgold)" stroke="#78350f" stroke-width="1.3"/>
    <path d="M22 56.5 L26 54 L30 56.5 L34 54 L38 56.5 L42 54 L46 56.5 L50 54 L53 56.5"
      fill="none" stroke="#b91c1c" stroke-width="1.9" stroke-linejoin="round" stroke-linecap="round"/>
    <!-- Mug rim highlight -->
    <rect x="14.5" y="33" width="45" height="6.8" rx="3.4" fill="url(#${p}-cgold)" stroke="#1e1b4b" stroke-width="2.6"/>
    <!-- Swirled whipped cream overflowing -->
    <path d="M16 35 C13 28, 22 24, 28 27 C31 19, 44 17, 47 26 C55 24, 61 29, 57 35 Z"
      fill="url(#${p}-ccream)" stroke="#1e1b4b" stroke-width="3.1" stroke-linejoin="round"/>
    <path d="M24 31 C29 26, 38 25, 48 30" fill="none" stroke="#fde68a" stroke-width="2.2" stroke-linecap="round" opacity="0.8"/>
    <path d="M31 23 C35 19, 42 19, 44 24" fill="none" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>
    <!-- Mini marshmallows -->
    <rect x="20" y="29" width="8.5" height="6" rx="2.4" transform="rotate(-14 24 32)" fill="#fffdf7" stroke="#94a3b8" stroke-width="1.4"/>
    <rect x="43" y="29" width="8" height="5.8" rx="2.3" transform="rotate(11 47 32)" fill="#fffdf7" stroke="#94a3b8" stroke-width="1.4"/>
    <!-- Cocoa drip over front rim -->
    <path d="M29 36 C29 41.5, 33.5 41.5, 33.5 36.8 C34 40, 38.5 39, 39 36" fill="#5c240c" stroke="#1e1b4b" stroke-width="1.6" stroke-linejoin="round"/>
    <!-- Glossy ceramic highlight -->
    <path d="M22.5 43 L24 64" stroke="#ffffff" stroke-width="3.6" stroke-linecap="round" opacity="0.62"/>
    <circle cx="23.5" cy="40" r="1.6" fill="#ffffff" opacity="0.85"/>
    <!-- Little star spark -->
    <path d="M12 18 L14 22 L18 24 L14 26 L12 30 L10 26 L6 24 L10 22 Z" fill="#fef08a"/>
  </svg>`;
}

function makeMiniMug(p, tx, ty, rot, sc) {
  return `
    <g transform="translate(${tx} ${ty}) rotate(${rot}) scale(${sc})">
      <path d="M14 2 C12 -3, 18 -7, 15 -11" fill="none" stroke="#fef08a" stroke-width="2.8" stroke-linecap="round" opacity="0.9"/>
      <path d="M19 10 C27 9, 27 22, 18 22" fill="none" stroke="#1e1b4b" stroke-width="6.5" stroke-linecap="round"/>
      <path d="M19 10 C26 9, 26 22, 18 22" fill="none" stroke="#dc2626" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M-2 7 L21 7 L19 25 C18.5 29, 15 30.5, 9.5 30.5 C4 30.5, 0.5 29, 0 25 Z"
        fill="url(#${p}-tcmug)" stroke="#1e1b4b" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M-0.7 18 L20.2 18 L19.7 22.5 L-0.2 22.5 Z" fill="#fbbf24"/>
      <rect x="-3" y="5.5" width="25" height="4.8" rx="2.4" fill="#fde047" stroke="#1e1b4b" stroke-width="2.1"/>
      <path d="M-2 7 C-3 2, 3 -1, 6 1 C8 -4, 15 -4, 16 1 C20 0, 23 3, 21 7 Z"
        fill="#fffdf7" stroke="#1e1b4b" stroke-width="2.3" stroke-linejoin="round"/>
      <path d="M3 12 L4 24" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" opacity="0.65"/>
    </g>`;
}

function makeTripleCocoaSvg(p) {
  return `
  <svg viewBox="0 0 80 80" class="mk-item-svg" aria-hidden="true">
    <defs>
      <radialGradient id="${p}-tcglow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fef08a" stop-opacity="0.95"/>
        <stop offset="48%" stop-color="#f97316" stop-opacity="0.48"/>
        <stop offset="100%" stop-color="#f97316" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${p}-tcmug" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ff4d6d"/>
        <stop offset="48%" stop-color="#e11d48"/>
        <stop offset="100%" stop-color="#881337"/>
      </linearGradient>
    </defs>
    <!-- Golden boost starburst behind the trio -->
    <circle cx="40" cy="43" r="36" fill="url(#${p}-tcglow)"/>
    <path d="M40 4 L45 20 L61 11 L53 27 L74 28 L57 38 L71 53 L52 50 L50 67 L40 53 L30 67 L28 50 L9 53 L23 38 L6 28 L27 27 L19 11 L35 20 Z"
      fill="#facc15" opacity="0.58"/>
    <!-- Left and right angled mugs -->
    ${makeMiniMug(p, 11, 31, -18, 0.92)}
    ${makeMiniMug(p, 52, 26, 17, 0.92)}
    <!-- Center hero mug -->
    ${makeMiniMug(p, 29, 32, 0, 1.15)}
    <!-- Festive golden boost sparks -->
    <path d="M40 8 L42.5 14 L48.5 16.5 L42.5 19 L40 25 L37.5 19 L31.5 16.5 L37.5 14 Z" fill="#fffbeb" stroke="#f59e0b" stroke-width="1"/>
    <path d="M12 16 L13.8 20 L17.8 21.8 L13.8 23.6 L12 27.6 L10.2 23.6 L6.2 21.8 L10.2 20 Z" fill="#fef08a"/>
    <path d="M68 18 L69.6 21.5 L73.2 23 L69.6 24.5 L68 28 L66.4 24.5 L62.8 23 L66.4 21.5 Z" fill="#fef08a"/>
  </svg>`;
}

function makeSnowballSvg(p) {
  return `
  <svg viewBox="0 0 80 80" class="mk-item-svg" aria-hidden="true">
    <defs>
      <radialGradient id="${p}-sbball" cx="34%" cy="28%" r="68%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="42%" stop-color="#e0f2fe"/>
        <stop offset="76%" stop-color="#7dd3fc"/>
        <stop offset="100%" stop-color="#0284c7"/>
      </radialGradient>
      <radialGradient id="${p}-sbglow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#bae6fd" stop-opacity="0.88"/>
        <stop offset="60%" stop-color="#38bdf8" stop-opacity="0.28"/>
        <stop offset="100%" stop-color="#0284c7" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${p}-sbswoosh" x1="0%" y1="100%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0"/>
        <stop offset="55%" stop-color="#7dd3fc" stop-opacity="0.9"/>
        <stop offset="100%" stop-color="#ffffff" stop-opacity="0.98"/>
      </linearGradient>
    </defs>
    <circle cx="42" cy="40" r="36" fill="url(#${p}-sbglow)"/>
    <!-- Kinetic icy speed swoosh behind ball -->
    <path d="M8 58 C16 68, 42 74, 62 60 C74 51, 76 34, 68 20"
      fill="none" stroke="url(#${p}-sbswoosh)" stroke-width="6.5" stroke-linecap="round"/>
    <path d="M5 42 C10 22, 32 8, 56 12"
      fill="none" stroke="url(#${p}-sbswoosh)" stroke-width="5" stroke-linecap="round"/>
    <path d="M7 51 L22 46 M11 63 L27 56" stroke="#bae6fd" stroke-width="3.2" stroke-linecap="round" opacity="0.85"/>
    <!-- Main crystalline snowball -->
    <circle cx="43" cy="40" r="22.5" fill="url(#${p}-sbball)" stroke="#0f172a" stroke-width="3.8"/>
    <!-- Crystalline geometric ice facets -->
    <path d="M31 28 L44 25 L52 36 L39 42 Z" fill="#ffffff" opacity="0.58"/>
    <path d="M52 36 L61 44 L49 57 L39 42 Z" fill="#38bdf8" opacity="0.34"/>
    <path d="M26 42 L39 42 L35 56 L24 50 Z" fill="#7dd3fc" opacity="0.35"/>
    <path d="M39 42 L49 57 L36 60 Z" fill="#0369a1" opacity="0.24"/>
    <!-- Crisp inner snowflake targeting shine -->
    <g stroke="#0284c7" stroke-width="1.5" stroke-linecap="round" opacity="0.45">
      <line x1="43" y1="30" x2="43" y2="50"/>
      <line x1="34" y1="35" x2="52" y2="45"/>
      <line x1="52" y1="35" x2="34" y2="45"/>
    </g>
    <!-- Glossy specular highlight -->
    <ellipse cx="35" cy="30" rx="7.5" ry="4.5" transform="rotate(-32 35 30)" fill="#ffffff" opacity="0.95"/>
    <circle cx="29" cy="37" r="2.5" fill="#ffffff" opacity="0.8"/>
    <!-- Sharp targeting glints -->
    <path d="M62 12 L64.5 18 L70.5 20.5 L64.5 23 L62 29 L59.5 23 L53.5 20.5 L59.5 18 Z" fill="#ffffff" stroke="#0284c7" stroke-width="1"/>
    <path d="M18 16 L19.8 20 L23.8 21.8 L19.8 23.6 L18 27.6 L16.2 23.6 L12.2 21.8 L16.2 20 Z" fill="#e0f2fe"/>
  </svg>`;
}

function makeBaubleSvg(p) {
  return `
  <svg viewBox="0 0 80 80" class="mk-item-svg" aria-hidden="true">
    <defs>
      <radialGradient id="${p}-bbglow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fda4af" stop-opacity="0.65"/>
        <stop offset="60%" stop-color="#e11d48" stop-opacity="0.22"/>
        <stop offset="100%" stop-color="#e11d48" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${p}-bbruby" cx="34%" cy="32%" r="68%">
        <stop offset="0%" stop-color="#fda4af"/>
        <stop offset="22%" stop-color="#ff2e55"/>
        <stop offset="60%" stop-color="#dc2626"/>
        <stop offset="88%" stop-color="#991b1b"/>
        <stop offset="100%" stop-color="#580b1c"/>
      </radialGradient>
      <linearGradient id="${p}-bbgold" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#fef08a"/>
        <stop offset="40%" stop-color="#f59e0b"/>
        <stop offset="72%" stop-color="#fde047"/>
        <stop offset="100%" stop-color="#b45309"/>
      </linearGradient>
      <clipPath id="${p}-bbclip">
        <circle cx="40" cy="46" r="23.5"/>
      </clipPath>
    </defs>
    <circle cx="40" cy="45" r="34" fill="url(#${p}-bbglow)"/>
    <!-- Gold hanging loop -->
    <circle cx="40" cy="12" r="5.6" fill="none" stroke="#1e1b4b" stroke-width="5.2"/>
    <circle cx="40" cy="12" r="5.6" fill="none" stroke="url(#${p}-bbgold)" stroke-width="2.6"/>
    <!-- Scalloped gold crown cap -->
    <path d="M31 18 L49 18 L51 27.5 C46 30, 34 30, 29 27.5 Z"
      fill="url(#${p}-bbgold)" stroke="#1e1b4b" stroke-width="3.2" stroke-linejoin="round"/>
    <line x1="35" y1="19" x2="34" y2="27" stroke="#fef9c3" stroke-width="1.8" opacity="0.8"/>
    <line x1="45" y1="19" x2="46" y2="27" stroke="#92400e" stroke-width="1.6" opacity="0.65"/>
    <!-- Main mirror-gloss ruby ornament -->
    <circle cx="40" cy="46" r="24" fill="url(#${p}-bbruby)" stroke="#1e1b4b" stroke-width="3.8"/>
    <!-- Golden chevron band clipped to sphere -->
    <g clip-path="url(#${p}-bbclip)">
      <path d="M13 42 Q40 48 67 42 L67 54 Q40 60 13 54 Z" fill="url(#${p}-bbgold)" stroke="#78350f" stroke-width="1.5"/>
      <path d="M14 48 L20 44 L26 49.5 L32 45 L39 50.5 L46 45.5 L53 50 L60 44.5 L66 49"
        fill="none" stroke="#991b1b" stroke-width="2.3" stroke-linejoin="round"/>
      <circle cx="23" cy="42.5" r="1.8" fill="#fef9c3"/>
      <circle cx="40" cy="45" r="2.1" fill="#fef9c3"/>
      <circle cx="57" cy="42.5" r="1.8" fill="#fef9c3"/>
      <circle cx="31" cy="54.5" r="1.7" fill="#fef9c3"/>
      <circle cx="49" cy="54.5" r="1.7" fill="#fef9c3"/>
      <!-- Bottom bounce reflection -->
      <path d="M24 62 C33 68, 49 68, 56 60" fill="none" stroke="#fda4af" stroke-width="3" stroke-linecap="round" opacity="0.45"/>
    </g>
    <!-- Curved studio window glossy highlight -->
    <path d="M24 41 C23 32, 30 27, 36 27.5 C32 31, 29.5 36, 30 41 Z" fill="#ffffff" opacity="0.9"/>
    <ellipse cx="26.5" cy="52" rx="2.6" ry="4.5" transform="rotate(-12 26.5 52)" fill="#ffffff" opacity="0.52"/>
    <!-- Star glint -->
    <path d="M29 29 L31 33.5 L35.5 35.5 L31 37.5 L29 42 L27 37.5 L22.5 35.5 L27 33.5 Z" fill="#fffbeb"/>
    <path d="M62 22 L63.6 25.6 L67.2 27.2 L63.6 28.8 L62 32.4 L60.4 28.8 L56.8 27.2 L60.4 25.6 Z" fill="#fef08a"/>
  </svg>`;
}

function makeStarSvg(p) {
  return `
  <svg viewBox="0 0 80 80" class="mk-item-svg" aria-hidden="true">
    <defs>
      <radialGradient id="${p}-stglow" cx="50%" cy="50%" r="50%">
        <stop offset="0%" stop-color="#fffbeb" stop-opacity="0.98"/>
        <stop offset="40%" stop-color="#facc15" stop-opacity="0.58"/>
        <stop offset="75%" stop-color="#f472b6" stop-opacity="0.24"/>
        <stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${p}-stbody" x1="18%" y1="5%" x2="82%" y2="95%">
        <stop offset="0%" stop-color="#fffef0"/>
        <stop offset="30%" stop-color="#fde047"/>
        <stop offset="68%" stop-color="#facc15"/>
        <stop offset="100%" stop-color="#f97316"/>
      </linearGradient>
      <linearGradient id="${p}-strim" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#f472b6" stop-opacity="0.65"/>
        <stop offset="50%" stop-color="#38bdf8" stop-opacity="0.5"/>
        <stop offset="100%" stop-color="#4ade80" stop-opacity="0.6"/>
      </linearGradient>
    </defs>
    <!-- Prismatic golden aura -->
    <circle cx="40" cy="41" r="38" fill="url(#${p}-stglow)"/>
    <circle cx="40" cy="41" r="29" fill="none" stroke="url(#${p}-strim)" stroke-width="2.5" stroke-dasharray="6 5" opacity="0.72"/>
    <!-- Plump rounded 5-point Christmas Star -->
    <path d="M40 8.5 L49.4 27.6 L70.4 30.6 L55.2 45.4 L58.8 66.4 L40 56.5 L21.2 66.4 L24.8 45.4 L9.6 30.6 L30.6 27.6 Z"
      fill="url(#${p}-stbody)" stroke="#451a03" stroke-width="6.5" stroke-linejoin="round" stroke-linecap="round"/>
    <path d="M40 8.5 L49.4 27.6 L70.4 30.6 L55.2 45.4 L58.8 66.4 L40 56.5 L21.2 66.4 L24.8 45.4 L9.6 30.6 L30.6 27.6 Z"
      fill="url(#${p}-stbody)" stroke="#fef9c3" stroke-width="1.6" stroke-linejoin="round"/>
    <!-- Glossy upper-left plump highlight -->
    <path d="M39.5 14.5 L34.2 29.2 L19.5 31.8" fill="none" stroke="#ffffff" stroke-width="3.4" stroke-linecap="round" opacity="0.82"/>
    <!-- Rosy cheeks -->
    <ellipse cx="28.5" cy="46.5" rx="3.4" ry="2.1" fill="#fb7185" opacity="0.58"/>
    <ellipse cx="51.5" cy="46.5" rx="3.4" ry="2.1" fill="#fb7185" opacity="0.58"/>
    <!-- Cute Nintendo-style glossy eyes -->
    <rect x="31.5" y="33.5" width="5.2" height="12.2" rx="2.6" fill="#1e1b4b"/>
    <rect x="43.3" y="33.5" width="5.2" height="12.2" rx="2.6" fill="#1e1b4b"/>
    <circle cx="33.3" cy="36.8" r="1.75" fill="#ffffff"/>
    <circle cx="45.1" cy="36.8" r="1.75" fill="#ffffff"/>
    <circle cx="34.8" cy="41.8" r="0.9" fill="#fef08a"/>
    <circle cx="46.6" cy="41.8" r="0.9" fill="#fef08a"/>
    <!-- Prismatic twinkle sparkles -->
    <path d="M13 13 L15 17.5 L19.5 19.5 L15 21.5 L13 26 L11 21.5 L6.5 19.5 L11 17.5 Z" fill="#a5f3fc"/>
    <path d="M68 53 L69.8 57 L73.8 58.8 L69.8 60.6 L68 64.6 L66.2 60.6 L62.2 58.8 L66.2 57 Z" fill="#f9a8d4"/>
    <path d="M67 12 L68.5 15 L71.5 16.5 L68.5 18 L67 21 L65.5 18 L62.5 16.5 L65.5 15 Z" fill="#ffffff"/>
  </svg>`;
}

function makeBlueShellSvg(p) {
  return `
  <svg viewBox="0 0 80 80" class="mk-item-svg" aria-hidden="true">
    <defs>
      <radialGradient id="${p}-bsglow" cx="50%" cy="52%" r="50%">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.88"/>
        <stop offset="55%" stop-color="#2563eb" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="#1d4ed8" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="${p}-bsbody" cx="38%" cy="28%" r="68%">
        <stop offset="0%" stop-color="#60a5fa"/>
        <stop offset="35%" stop-color="#2563eb"/>
        <stop offset="78%" stop-color="#1e3a8a"/>
        <stop offset="100%" stop-color="#0c1e5b"/>
      </radialGradient>
      <linearGradient id="${p}-bswing" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="68%" stop-color="#fef3c7"/>
        <stop offset="100%" stop-color="#f59e0b"/>
      </linearGradient>
      <linearGradient id="${p}-bsrim" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="100%" stop-color="#bae6fd"/>
      </linearGradient>
      <linearGradient id="${p}-bsspike" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="72%" stop-color="#e0f2fe"/>
        <stop offset="100%" stop-color="#7dd3fc"/>
      </linearGradient>
    </defs>
    <!-- Icy aura -->
    <ellipse cx="40" cy="48" rx="34" ry="26" fill="url(#${p}-bsglow)"/>
    <!-- Sweeping winged silhouette (left & right) -->
    <path d="M23 41 C12 31, 4 21, 7 15 C13 18, 18 22, 22 25 C11 23, 4 26, 5 33 C11 33, 16 35, 20 37 C11 38, 7 43, 10 49 C15 47, 20 45, 24 44 Z"
      fill="url(#${p}-bswing)" stroke="#0f172a" stroke-width="2.7" stroke-linejoin="round"/>
    <path d="M57 41 C68 31, 76 21, 73 15 C67 18, 62 22, 58 25 C69 23, 76 26, 75 33 C69 33, 64 35, 60 37 C69 38, 73 43, 70 49 C65 47, 60 45, 56 44 Z"
      fill="url(#${p}-bswing)" stroke="#0f172a" stroke-width="2.7" stroke-linejoin="round"/>
    <!-- Snowy white spikes radiating around dome -->
    <path d="M35 24 L40 9.5 L45 24 Z" fill="url(#${p}-bsspike)" stroke="#0f172a" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M21 34 L16 21 L29 28 Z" fill="url(#${p}-bsspike)" stroke="#0f172a" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M59 34 L64 21 L51 28 Z" fill="url(#${p}-bsspike)" stroke="#0f172a" stroke-width="2.6" stroke-linejoin="round"/>
    <!-- Belly / underside -->
    <ellipse cx="40" cy="57" rx="19.5" ry="7.5" fill="#fde68a" stroke="#0f172a" stroke-width="3"/>
    <!-- Iconic sapphire shell dome -->
    <path d="M18 52 C18 32, 27 21.5, 40 21.5 C53 21.5, 62 32, 62 52 Z"
      fill="url(#${p}-bsbody)" stroke="#0f172a" stroke-width="3.6" stroke-linejoin="round"/>
    <!-- Crisp geometric hex plates -->
    <polygon points="40,28 49,33 49,43 40,48 31,43 31,33" fill="none" stroke="#93c5fd" stroke-width="2.1" opacity="0.72"/>
    <line x1="40" y1="22" x2="40" y2="28" stroke="#93c5fd" stroke-width="2" opacity="0.65"/>
    <line x1="31" y1="43" x2="21" y2="49" stroke="#60a5fa" stroke-width="2" opacity="0.6"/>
    <line x1="49" y1="43" x2="59" y2="49" stroke="#60a5fa" stroke-width="2" opacity="0.6"/>
    <!-- Front snowy conical spike -->
    <path d="M35.5 41 L40 28.5 L44.5 41 C42 43, 38 43, 35.5 41 Z"
      fill="url(#${p}-bsspike)" stroke="#0f172a" stroke-width="2.3" stroke-linejoin="round"/>
    <!-- Thick ivory rim collar -->
    <path d="M16 52 Q40 59.5 64 52 C65 55.5, 63 59, 60 59.5 Q40 65 20 59.5 C17 59, 15 55.5, 16 52 Z"
      fill="url(#${p}-bsrim)" stroke="#0f172a" stroke-width="3.1" stroke-linejoin="round"/>
    <!-- Golden sleigh-bell medallion on the front lip -->
    <circle cx="40" cy="59.5" r="5" fill="#facc15" stroke="#451a03" stroke-width="2.1"/>
    <circle cx="40" cy="59.8" r="1.4" fill="#451a03"/>
    <line x1="37" y1="59.8" x2="43" y2="59.8" stroke="#451a03" stroke-width="1.2"/>
    <!-- Shell dome specular highlight -->
    <path d="M24.5 40 C26 32, 31 27, 36 26" fill="none" stroke="#e0f2fe" stroke-width="3" stroke-linecap="round" opacity="0.88"/>
    <path d="M40 66 L41.5 69.5 L45 71 L41.5 72.5 L40 76 L38.5 72.5 L35 71 L38.5 69.5 Z" fill="#7dd3fc"/>
  </svg>`;
}

function makeIdleGiftSvg(p) {
  return `
  <svg viewBox="0 0 80 80" class="mk-item-svg mk-item-idle" aria-hidden="true">
    <defs>
      <linearGradient id="${p}-gbox" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.55"/>
        <stop offset="100%" stop-color="#1e3a8a" stop-opacity="0.45"/>
      </linearGradient>
    </defs>
    <rect x="19" y="30" width="42" height="34" rx="7" fill="url(#${p}-gbox)" stroke="#93c5fd" stroke-width="2.8" stroke-dasharray="4 3"/>
    <rect x="15" y="23" width="50" height="10" rx="4" fill="rgba(147,197,253,0.28)" stroke="#bae6fd" stroke-width="2.5"/>
    <line x1="40" y1="23" x2="40" y2="64" stroke="#fde047" stroke-width="5" opacity="0.62"/>
    <path d="M40 23 C30 10, 21 18, 30 23 Z M40 23 C50 10, 59 18, 50 23 Z" fill="none" stroke="#fde047" stroke-width="3" opacity="0.72"/>
  </svg>`;
}

function makeSleighSvg() {
  return `
  <svg viewBox="0 0 80 80" class="mk-item-svg" aria-hidden="true">
    <circle cx="40" cy="42" r="36" fill="#fecaca" opacity="0.35"/>
    <path d="M14 26 C14 20, 22 19, 24 26 L27 38 L52 38 C58 38, 60 32, 66 32 C71 32, 72 38, 68 41 C63 53, 56 57, 46 57 L30 57 C20 57, 16 48, 14 26 Z"
      fill="#dc2626" stroke="#450a0a" stroke-width="4" stroke-linejoin="round"/>
    <path d="M27 38 L52 38" stroke="#facc15" stroke-width="5" stroke-linecap="round"/>
    <rect x="30" y="22" width="13" height="15" rx="2" fill="#22c55e" stroke="#052e16" stroke-width="3"/>
    <path d="M36.5 22 V37 M30 29 H43" stroke="#fef08a" stroke-width="2.6"/>
    <rect x="43" y="27" width="10" height="10" rx="2" fill="#38bdf8" stroke="#0c4a6e" stroke-width="3"/>
    <path d="M27 57 V66 M49 57 V66" stroke="#a16207" stroke-width="4"/>
    <path d="M13 67 H60 C70 67, 74 60, 70 54" fill="none" stroke="#facc15" stroke-width="5" stroke-linecap="round"/>
    <path d="M22 45 C24 50, 28 51, 33 51" fill="none" stroke="#fca5a5" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}

function makeBlizzardSvg() {
  const arm = '<path d="M40 40 V12 M40 20 L33 14 M40 20 L47 14 M40 28 L34 23 M40 28 L46 23" fill="none"/>';
  const arms = [0, 60, 120, 180, 240, 300].map((a) => `<g transform="rotate(${a} 40 40)">${arm}</g>`).join('');
  return `
  <svg viewBox="0 0 80 80" class="mk-item-svg" aria-hidden="true">
    <circle cx="40" cy="40" r="36" fill="#312e81" opacity="0.55"/>
    <g stroke="#1e1b4b" stroke-width="9" stroke-linecap="round">${arms}</g>
    <g stroke="#e0e7ff" stroke-width="4.4" stroke-linecap="round">${arms}</g>
    <path d="M45 27 L29 44 H40 L34 58 L53 38 H42 Z" fill="#fde047" stroke="#422006" stroke-width="3" stroke-linejoin="round"/>
  </svg>`;
}

function makeSproutSvg(p) {
  return `
  <svg viewBox="0 0 80 80" class="mk-item-svg" aria-hidden="true">
    <defs>
      <radialGradient id="${p}-spr" cx="36%" cy="30%" r="72%">
        <stop offset="0%" stop-color="#ecfccb"/><stop offset="35%" stop-color="#a3e635"/>
        <stop offset="75%" stop-color="#65a30d"/><stop offset="100%" stop-color="#365314"/>
      </radialGradient>
    </defs>
    <g fill="#bef264" stroke="#4d7c0f" stroke-width="2" opacity="0.9">
      <circle cx="13" cy="58" r="8"/><circle cx="67" cy="60" r="9"/><circle cx="66" cy="19" r="6"/>
    </g>
    <path d="M33 66 h14 v8 a3 3 0 0 1 -3 3 h-8 a3 3 0 0 1 -3 -3z" fill="#d9f99d" stroke="#1a2e05" stroke-width="2.5"/>
    <circle cx="40" cy="41" r="27" fill="url(#${p}-spr)" stroke="#1a2e05" stroke-width="3"/>
    <path d="M40 14 C24 22 18 44 34 67 M40 14 C56 22 62 44 46 67 M40 14 V26 M15 36 C24 34 28 26 30 18 M65 36 C56 34 52 26 50 18" fill="none" stroke="#ecfccb" stroke-width="2.6" stroke-linecap="round" opacity="0.85"/>
    <ellipse cx="32" cy="42" rx="4.6" ry="6" fill="#fff"/><ellipse cx="48" cy="42" rx="4.6" ry="6" fill="#fff"/>
    <circle cx="33" cy="44" r="2.6" fill="#1a2e05"/><circle cx="47" cy="44" r="2.6" fill="#1a2e05"/>
    <path d="M32 54 q8 7 16 0" fill="none" stroke="#1a2e05" stroke-width="3" stroke-linecap="round"/>
  </svg>`;
}

export const ITEM_SVGS = {
  sprout: makeSproutSvg,
  sleigh: makeSleighSvg,
  blizzard: makeBlizzardSvg,
  cocoa: makeCocoaSvg,
  triple_cocoa: makeTripleCocoaSvg,
  snowball: makeSnowballSvg,
  bauble: makeBaubleSvg,
  star: makeStarSvg,
  blueshell: makeBlueShellSvg,
};

function renderItemSvg(itemId, uidPrefix = 'hud') {
  const fn = ITEM_SVGS[itemId];
  return fn ? fn(`${uidPrefix}-${itemId}`) : makeIdleGiftSvg(`${uidPrefix}-idle`);
}

function buildSlotReelMarkup() {
  const seq = [...REEL_ORDER, ...REEL_ORDER, REEL_ORDER[0]];
  return seq
    .map((id, idx) => `<div class="item-reel-cell">${renderItemSvg(id, `rl${idx}`)}</div>`)
    .join('');
}

// ---------------------------------------------------------------------------
// Color Contrast Helper for Driver Initial Badges
// ---------------------------------------------------------------------------
function getReadableBadgeText(hexColor) {
  const hex = String(hexColor || '').replace('#', '').trim();
  if (hex.length !== 6) return '#ffffff';
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return '#ffffff';
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.72 ? '#0f172a' : '#ffffff';
}

// ---------------------------------------------------------------------------
// Extract Kart XZ Forward Heading Angle from worldQuat (Local forward = -Z)
// ---------------------------------------------------------------------------
function getRacerHeadingAngle(racer, track) {
  const q = racer?.worldQuat;
  if (q && typeof q.x === 'number' && typeof q.y === 'number' && typeof q.z === 'number' && typeof q.w === 'number') {
    const fx = -2 * (q.x * q.z + q.w * q.y);
    const fz = 2 * (q.x * q.x + q.y * q.y) - 1;
    if (fx * fx + fz * fz > 1e-4) {
      return Math.atan2(fz, fx);
    }
  }
  // Graceful fallback to spline tangent + heading yaw
  const samples = track?.samples;
  if (samples && samples.length > 2 && typeof racer?.t === 'number') {
    const n = samples.length;
    const idx = ((Math.floor(racer.t * n) % n) + n) % n;
    const s = samples[idx];
    if (s?.tangent) {
      return Math.atan2(s.tangent.z, s.tangent.x) + (racer.heading || 0);
    }
  }
  return -Math.PI / 2;
}

// ---------------------------------------------------------------------------
// Bespoke Cartoon SVG Character Portraits, Hats, Mode Icons & Track Art
// ---------------------------------------------------------------------------
const HAT_OPTIONS = [
  { id: 'own', label: 'Own' },
  { id: 'santa', label: 'Santa' },
  { id: 'beanie', label: 'Beanie' },
  { id: 'elf', label: 'Elf' },
  { id: 'antlers', label: 'Antlers' },
];

function renderHatSvgMarkup(hatId, colorHex) {
  if (hatId === 'beanie') {
    return `
      <path d="M19 37 C19 19, 61 19, 61 37 Z" fill="${colorHex}" stroke="#1e1b4b" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M26 24 L29 35 M40 21 L40 35 M54 24 L51 35" stroke="rgba(255,255,255,0.38)" stroke-width="2.4" stroke-linecap="round"/>
      <rect x="16" y="33" width="48" height="10" rx="5" fill="#f8fafc" stroke="#1e1b4b" stroke-width="2.4"/>
      <circle cx="40" cy="14" r="6.8" fill="#fef08a" stroke="#1e1b4b" stroke-width="2.4"/>
      <circle cx="38" cy="12" r="2.1" fill="#ffffff" opacity="0.85"/>`;
  }
  if (hatId === 'elf') {
    return `
      <path d="M17 37 C23 19, 44 9, 62 15 C55 21, 56 30, 62 37 Z" fill="#10b981" stroke="#1e1b4b" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M16 37 L24 30 L32 37 L40 30 L48 37 L56 30 L64 37 L64 41 L16 41 Z" fill="#dc2626" stroke="#1e1b4b" stroke-width="2.1" stroke-linejoin="round"/>
      <circle cx="62" cy="16" r="5.5" fill="#facc15" stroke="#1e1b4b" stroke-width="2.2"/>
      <circle cx="60.5" cy="14.5" r="1.6" fill="#ffffff"/>`;
  }
  if (hatId === 'antlers') {
    return `
      <path d="M27 31 C22 22, 16 17, 13 9 M19 20 L11 19 M21 15 L25 9" fill="none" stroke="#92400e" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M27 31 C22 22, 16 17, 13 9 M19 20 L11 19 M21 15 L25 9" fill="none" stroke="#d97706" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M53 31 C58 22, 64 17, 67 9 M61 20 L69 19 M59 15 L55 9" fill="none" stroke="#92400e" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M53 31 C58 22, 64 17, 67 9 M61 20 L69 19 M59 15 L55 9" fill="none" stroke="#d97706" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M19 36 C25 26, 55 26, 61 36" fill="none" stroke="#b91c1c" stroke-width="6" stroke-linecap="round"/>
      <circle cx="24" cy="30" r="3.6" fill="#22c55e" stroke="#14532d" stroke-width="1.4"/>
      <circle cx="56" cy="30" r="3.6" fill="#22c55e" stroke="#14532d" stroke-width="1.4"/>
      <circle cx="40" cy="27" r="4.2" fill="#ef4444" stroke="#7f1d1d" stroke-width="1.4"/>`;
  }
  // Default: Santa hat
  return `
    <path d="M18 37 C20 18, 43 11, 61 22 C63 23, 64 28, 60 32 L54 36 Z" fill="#dc2626" stroke="#1e1b4b" stroke-width="2.6" stroke-linejoin="round"/>
    <path d="M25 26 C31 19, 41 18, 50 22" fill="none" stroke="#fca5a5" stroke-width="2.4" stroke-linecap="round" opacity="0.65"/>
    <rect x="14" y="33" width="49" height="10" rx="5" fill="#ffffff" stroke="#1e1b4b" stroke-width="2.4"/>
    <circle cx="62" cy="28" r="6.2" fill="#ffffff" stroke="#1e1b4b" stroke-width="2.3"/>`;
}

/** Changing the page costs a phone time even when the new words are the same as the old. */
const shown = new WeakMap();
function setText(el, text) {
  if (!el || shown.get(el) === text) return;
  shown.set(el, text);
  el.textContent = text;
}

function setData(el, key, value) {
  if (el.dataset[key] !== value) el.dataset[key] = value;
}

function driverFace(driver) {
  return `<img class="driver-avatar-svg driver-face" style="--kart:${driver?.color || '#e63946'}" src="${portrait(driver)}" alt="" draggable="false">`;
}

function makeHatIconSvg(hatId, colorHex = '#e63946') {
  return `<svg viewBox="0 0 80 50" class="hat-icon-svg" aria-hidden="true">${renderHatSvgMarkup(hatId, colorHex)}</svg>`;
}

function makeTrackThumbSvg(trackId) {
  return `<img class="track-thumb-svg" src="${TRACK_PHOTOS[trackId] || TRACK_PHOTOS.toyshop}" alt="" draggable="false">`;
}

function makeModeIconSvg(modeId) {
  if (modeId === 'gp') {
    return `
    <svg viewBox="0 0 64 64" class="mode-icon-svg" aria-hidden="true">
      <path d="M18 14 H10 C10 26, 15 31, 22 31 M46 14 H54 C54 26, 49 31, 42 31" fill="none" stroke="#fef08a" stroke-width="5" stroke-linecap="round"/>
      <path d="M18 10 H46 V26 C46 37, 40 43, 32 43 C24 43, 18 37, 18 26 Z" fill="#facc15" stroke="#78350f" stroke-width="3.2" stroke-linejoin="round"/>
      <rect x="28" y="42" width="8" height="9" fill="#f59e0b" stroke="#78350f" stroke-width="2.6"/>
      <rect x="20" y="50" width="24" height="7" rx="3" fill="#fde047" stroke="#78350f" stroke-width="2.6"/>
      <path d="M32 17 L34.2 22 L39.5 22.5 L35.5 26 L36.7 31.2 L32 28.4 L27.3 31.2 L28.5 26 L24.5 22.5 L29.8 22 Z" fill="#fffbeb"/>
    </svg>`;
  }
  if (modeId === 'single') {
    return `
    <svg viewBox="0 0 64 64" class="mode-icon-svg" aria-hidden="true">
      <line x1="16" y1="10" x2="16" y2="56" stroke="#f8fafc" stroke-width="5" stroke-linecap="round"/>
      <path d="M18 12 Q32 7 44 15 Q52 20 56 16 V36 Q48 41 38 35 Q28 29 18 35 Z" fill="#ffffff" stroke="#1e1b4b" stroke-width="3" stroke-linejoin="round"/>
      <rect x="19" y="13" width="11" height="10" fill="#0f172a"/>
      <rect x="40" y="15" width="10" height="9" fill="#0f172a"/>
      <rect x="29" y="23" width="11" height="10" fill="#0f172a"/>
      <path d="M50 40 L52 45 L57 47 L52 49 L50 54 L48 49 L43 47 L48 45 Z" fill="#fde047" stroke="#78350f" stroke-width="1.4"/>
    </svg>`;
  }
  return `
  <svg viewBox="0 0 64 64" class="mode-icon-svg" aria-hidden="true">
    <path d="M14 26 Q32 8 50 26" fill="none" stroke="#bae6fd" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M21 33 Q32 21 43 33" fill="none" stroke="#fde047" stroke-width="4.5" stroke-linecap="round"/>
    <circle cx="22" cy="44" r="8" fill="#ef4444" stroke="#1e1b4b" stroke-width="2.4"/>
    <circle cx="42" cy="44" r="8" fill="#22c55e" stroke="#1e1b4b" stroke-width="2.4"/>
    <circle cx="32" cy="41" r="9.5" fill="#facc15" stroke="#1e1b4b" stroke-width="2.6"/>
    <circle cx="29" cy="40" r="1.4" fill="#1e1b4b"/><circle cx="35" cy="40" r="1.4" fill="#1e1b4b"/>
    <path d="M29 44 Q32 47 35 44" fill="none" stroke="#1e1b4b" stroke-width="1.8" stroke-linecap="round"/>
  </svg>`;
}

/**
 * Manages all menus, Mario Kart 8 HUD updates, Custom Vector SVGs,
 * Item Roulette/Lock-in/Screen FX, Minimap drawing, Touch controls,
 * Family Room Lobby, Results & 3D Podium UI.
 */
export function createUIManager(rootEl, handlers) {
  let minimapCanvas = null;
  let minimapCtx = null;
  let minimapCssW = 0;
  let minimapFor = 0; // the screen width it was measured at
  let minimapCourse = null;
  let minimapDrawnAt = 0;
  let hudEls = {};
  let currentScreen = '';
  let lastBannerKey = '';
  let lastCoinCount = -1;
  let lastToastKey = '';
  let lastRenderedHudItem = undefined;
  let lastRenderedTouchItem = undefined;
  let lastRouletteActive = false;
  let lastItemState = null;
  let lastItemCharges = 0;
  let lastItemUsePulse = null;
  let lockPopTimer = 0;
  let dischargeTimer = 0;
  let screenFlashTimer = 0;
  let flashTimerId = null;
  let lastPlayerRank = 0;
  let rankPopTimer = 0;
  let blizzardTimer = 0;

  function triggerLockInJuice() {
    if (!hudEls.itemBox) return;
    hudEls.itemBox.classList.remove('item-lock-pop');
    void hudEls.itemBox.offsetWidth;
    hudEls.itemBox.classList.add('item-lock-pop');
    clearTimeout(lockPopTimer);
    lockPopTimer = setTimeout(() => {
      hudEls.itemBox?.classList.remove('item-lock-pop');
    }, 620);
  }

  /** Whole-screen white-out when anyone sets off a Blizzard. */
  function flashBlizzard() {
    const fxEl = hudEls.screenFx;
    if (!fxEl) return;
    fxEl.classList.remove('fx-blizzard');
    void fxEl.offsetWidth;
    fxEl.classList.add('fx-blizzard');
    clearTimeout(blizzardTimer);
    blizzardTimer = setTimeout(() => hudEls.screenFx?.classList.remove('fx-blizzard'), 1100);
  }

  function triggerItemDischarge(flashItemType) {
    if (hudEls.itemBox) {
      hudEls.itemBox.classList.remove('item-discharge');
      void hudEls.itemBox.offsetWidth;
      hudEls.itemBox.classList.add('item-discharge');
      clearTimeout(dischargeTimer);
      dischargeTimer = setTimeout(() => {
        hudEls.itemBox?.classList.remove('item-discharge');
      }, 520);
    }
    const fxEl = hudEls.screenFx;
    if (!fxEl) return;
    const isCocoa = flashItemType === 'cocoa' || flashItemType === 'triple_cocoa' || flashItemType === 'sprout';
    const cls = isCocoa
      ? 'fx-cocoa-burst'
      : flashItemType === 'snowball'
      ? 'fx-snowball-burst'
      : flashItemType === 'blueshell'
      ? 'fx-blueshell-burst'
      : flashItemType === 'bauble'
      ? 'fx-bauble-burst'
      : 'fx-cocoa-burst';

    fxEl.classList.remove('fx-cocoa-burst', 'fx-snowball-burst', 'fx-blueshell-burst', 'fx-bauble-burst');
    void fxEl.offsetWidth;
    fxEl.classList.add(cls);
    clearTimeout(screenFlashTimer);
    screenFlashTimer = setTimeout(() => {
      hudEls.screenFx?.classList.remove(cls);
    }, isCocoa ? 720 : 540);
  }

  /** Title card and letterbox while the camera shows off the map. */
  function renderShow({ name, line, tag, canSkip, onSkip }) {
    const el = document.createElement('div');
    el.className = 'show-card';
    el.id = 'show-card';
    el.innerHTML = `
      <div class="show-title">
        <span class="show-tag">${escapeHtml(tag)}</span>
        <b>${escapeHtml(name)}</b>
        <span class="show-line">${escapeHtml(line)}</span>
      </div>
      ${viewport.isSideways() ? '<div class="turn-hint"><i></i><b>Turn your phone sideways</b></div>' : ''}
      ${canSkip ? '<span class="show-skip">Tap to skip ▸▸</span>' : ''}`;
    if (canSkip) el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      onSkip();
    });
    rootEl.classList.add('in-show');
    rootEl.appendChild(el);
  }

  /** The camera has moved on to the grid, so clear the title out of the way. */
  function showGrid() {
    rootEl.querySelector('#show-card')?.classList.add('on-grid');
  }

  function hideShow() {
    rootEl.classList.remove('in-show');
    rootEl.querySelector('#show-card')?.remove();
  }

  /** Full-screen thump: 'final' (red flash) or 'finish' (chequered flag sweep). */
  function slam(kind) {
    const el = document.createElement('div');
    el.className = `slam slam-${kind}`;
    rootEl.appendChild(el);
    if (hudEls.banner) {
      hudEls.banner.classList.add('banner-slam');
      setTimeout(() => hudEls.banner?.classList.remove('banner-slam'), 2600);
    }
    setTimeout(() => el.remove(), 1300);
  }

  let sayTimer = null;
  /** Speech bubble with the speaker's face, tucked under the position card. */
  function say(racer, line, mood) {
    const el = rootEl.querySelector('#hud-say');
    if (!el || !line) return;
    el.innerHTML = `${driverFace(racer)}<span class="say-bubble"><b>${escapeHtml(racer.name)}</b>${escapeHtml(line)}</span>`;
    el.className = `hud-say say-${mood}`;
    void el.offsetWidth;
    el.classList.add('show');
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function renderTitle(state) {
    currentScreen = 'title';
    const {
      profile,
      selectedTrackId,
      speedClass,
      smartSteer,
      muted,
      musicEnabled,
      autoAccel,
      records,
      menuStep = 'home',
      pendingMode = 'gp',
      showHelpModal = false,
      showOptionsModal = false,
      showPostcardsModal = false,
      postcards = {},
      rosterId = 'karen',
      showcaseLine = '',
    } = state;
    const me = castOf(profile);

    const canFullscreen = typeof document !== 'undefined' && Boolean(document.documentElement?.requestFullscreen);
    const easySteerOn = Boolean(smartSteer && autoAccel);
    const easySteerMixed = Boolean(smartSteer) !== Boolean(autoAccel);
    const easySteerLabel = easySteerOn ? 'ON' : easySteerMixed ? 'MIXED' : 'OFF';
    const isGp = pendingMode === 'gp';

    const toolButtons = `
      <div class="icon-row">
        <button class="btn btn-sm" id="btn-open-help" title="How to Play">❓</button>
        ${canFullscreen ? `<button class="btn btn-sm" id="btn-fullscreen" title="Fullscreen">⛶</button>` : ''}
        <button class="btn btn-sm" id="btn-toggle-music" title="Toggle Music">${musicEnabled ? '🎵' : '🔇'}</button>
        <button class="btn btn-sm" id="btn-toggle-mute" title="Toggle Sound">${muted ? '🔇' : '🔊'}</button>
      </div>
    `;

    let innerContent = '';

    if (menuStep === 'home') {
      innerContent = `
        <div class="title-header">
          <div>
            <div class="brand-badge">🎄 Christmas Arcade Kart</div>
            <h1 class="game-title">WEST LOTHIAN CUP</h1>
          </div>
          ${toolButtons}
        </div>

        <button class="racer-banner-btn" id="btn-change-racer">
          <span class="racer-banner-avatar">${driverFace(profile)}</span>
          <span class="racer-banner-info">
            <span class="racer-banner-label">YOUR RACER</span>
            <span class="racer-banner-name">${escapeHtml(profile.name)} <small>• ${me.kartName}</small></span>
          </span>
          <span class="racer-banner-cta">Change ›</span>
        </button>

        <div class="mode-stack">
          <button class="mode-card-lg mode-gp" id="btn-mode-gp">
            <span class="mode-card-icon">${makeModeIconSvg('gp')}</span>
            <span class="mode-card-text">
              <strong>GRAND PRIX</strong>
              <small>3 Races + Trophy Podium!</small>
            </span>
            <span class="mode-arrow">➜</span>
          </button>

          <button class="mode-card-lg mode-single" id="btn-mode-single">
            <span class="mode-card-icon">${makeModeIconSvg('single')}</span>
            <span class="mode-card-text">
              <strong>QUICK RACE</strong>
              <small>Pick 1 Track &amp; Drive!</small>
            </span>
            <span class="mode-arrow">➜</span>
          </button>

          <button class="mode-card-lg mode-lobby" id="btn-mode-lobby">
            <span class="mode-card-icon">${makeModeIconSvg('lobby')}</span>
            <span class="mode-card-text">
              <strong>FAMILY ROOM</strong>
              <small>Play Together Online!</small>
            </span>
            <span class="mode-arrow">➜</span>
          </button>
        </div>

        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap;">
          <button class="btn btn-sm" id="btn-mode-tt" style="flex:1;">⏱ Time Trial</button>
          <button class="btn btn-sm" id="btn-mode-practice" style="flex:1;">🧭 Practice</button>
          <button class="btn btn-sm" id="btn-open-postcards" style="flex:1;">📮 Postcards</button>
        </div>

        <div class="home-bottom-strip">
          <button class="easy-steer-pill ${easySteerOn ? 'active' : ''}" id="btn-easy-steer">
            <span class="easy-star">${easySteerOn ? '⭐' : easySteerMixed ? '◐' : '☆'}</span>
            <span>
              <strong>EASY STEER: ${easySteerLabel}</strong>
              <small>${easySteerMixed ? (smartSteer ? 'Smart Steer on only' : 'Auto-Gas on only') : 'Keeps kids on the road + auto gas!'}</small>
            </span>
          </button>
          <button class="btn btn-sm options-btn" id="btn-open-options">⚙️ Options</button>
        </div>
      `;
    } else if (menuStep === 'driver') {
      const nextLabel = pendingMode === 'home' || pendingMode === 'lobby' ? 'DONE ✓' : 'NEXT ➜';
      innerContent = `
        <div class="step-header">
          <button class="btn btn-sm btn-back" id="btn-menu-back">← BACK</button>
          <div class="step-title-wrap">
            <h2 class="game-title step-heading">WHO IS RACING?</h2>
            ${pendingMode === 'home' || pendingMode === 'lobby' ? '' : '<div class="step-dots"><span class="step-dot active"></span><span class="step-dot"></span></div>'}
          </div>
          ${toolButtons}
        </div>

        <div class="menu-scroll-body">
          <div class="cast-bio" style="--kart:${profile.color}">
            <strong>${me.kartName}</strong>
            <em>${me.title}</em>
            <span>${me.bio}</span>
          </div>

          <div class="driver-grid" id="roster-grid">
            ${CAST.map(
              (m) => `
              <button class="driver-card ${profile.rosterId === m.id ? 'active' : ''}" data-roster="${m.id}">
                <img class="driver-kart" src="${portrait(profile.rosterId === m.id ? profile : lookOf(m), 'kart')}" alt="" draggable="false">
                <span class="driver-name">${m.name}</span>
                ${profile.rosterId === m.id ? '<span class="picked-star">★</span>' : ''}
              </button>
            `
            ).join('')}
          </div>

          <div class="customizer-box">
            <div class="customizer-label">🎩 Pick a Hat</div>
            <div class="hat-row">
              ${HAT_OPTIONS.map(
                (h) => `
                <button class="hat-btn ${(profile.hat || 'own') === h.id ? 'active' : ''}" data-hat="${h.id}">
                  ${h.id === 'own' ? `<img class="hat-icon-svg hat-own" src="${portrait({ ...profile, hat: 'own' })}" alt="">` : makeHatIconSvg(h.id, profile.color)}
                  <span>${h.label}</span>
                </button>
              `
              ).join('')}
            </div>

            <div class="customizer-label">🎨 Paint Your Kart</div>
            <div class="color-swatches-lg" id="color-swatches">
              ${KART_COLORS.map(
                (c) => `
                <button class="swatch-btn-lg ${profile.color === c.hex ? 'active' : ''}"
                  data-color="${c.hex}" title="${c.name}" style="background:${c.hex}"></button>
              `
              ).join('')}
            </div>

            <div class="name-input-row">
              <label for="custom-name-input">✏️ Name:</label>
              <input id="custom-name-input" class="text-input" type="text" inputmode="text" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="12" placeholder="Your name..." value="${escapeHtml(profile.name)}" />
            </div>
          </div>
        </div>

        <div class="menu-footer-bar">
          <button class="btn btn-cta" id="btn-menu-next">${nextLabel}</button>
        </div>
      `;
    } else {
      // menuStep === 'setup'
      const heading = isGp ? '3-RACE GRAND PRIX!' : 'PICK YOUR RACE!';
      const launchLabel = isGp ? '🏆 START CUP!' : '🏁 RACE NOW!';
      innerContent = `
        <div class="step-header">
          <button class="btn btn-sm btn-back" id="btn-menu-back">← BACK</button>
          <div class="step-title-wrap">
            <h2 class="game-title step-heading">${heading}</h2>
            <div class="step-dots"><span class="step-dot done"></span><span class="step-dot active"></span></div>
          </div>
          ${toolButtons}
        </div>

        <div class="menu-scroll-body">
          <div class="customizer-label">1. How Fast?</div>
          <div class="speed-card-row">
            <button class="speed-card ${speedClass === '100cc' ? 'active' : ''}" data-cc="100cc">
              <span class="speed-emoji">🐢</span>
              <strong>EASY</strong>
              <small>Great for Kids</small>
            </button>
            <button class="speed-card ${speedClass === '150cc' ? 'active' : ''}" data-cc="150cc">
              <span class="speed-emoji">🏎️</span>
              <strong>NORMAL</strong>
              <small>Classic Speed</small>
            </button>
            <button class="speed-card ${speedClass === '200cc' ? 'active' : ''}" data-cc="200cc">
              <span class="speed-emoji">🚀</span>
              <strong>FAST!</strong>
              <small>Super Turbo!</small>
            </button>
          </div>

          <div class="customizer-label">${isGp ? '2. Your 3-Track Cup Adventure!' : '2. Pick Your Track!'}</div>
          <div class="track-grid-art" id="track-grid">
            ${TRACK_DEFINITIONS.map((t, idx) => {
              const rec = records?.[`${t.id}_${speedClass}`];
              const isSelected = isGp || selectedTrackId === t.id;
              return `
              <button class="track-card-art ${isSelected ? 'active' : ''}" data-track="${t.id}">
                <div class="track-thumb-wrap">
                  ${makeTrackThumbSvg(t.id, `tcard-${t.id}`)}
                  <span class="track-ribbon ${isGp ? 'gp-ribbon' : ''}">
                    ${isGp ? `RACE ${idx + 1}` : selectedTrackId === t.id ? '✓ PICKED' : t.difficulty}
                  </span>
                </div>
                <div class="track-card-body">
                  <div class="track-card-title">${t.shortName}</div>
                  ${rec?.bestTime > 0 ? `<div class="track-record-tag">🏆 ${escapeHtml(rec.bestTimeDriver || 'Family')} • ${formatRaceTime(rec.bestTime)}</div>` : `<div class="track-card-sub">${t.difficulty}</div>`}
                </div>
              </button>
            `;
            }).join('')}
          </div>
        </div>

        <div class="menu-footer-bar">
          <button class="btn btn-cta ${isGp ? 'btn-cta-gold' : 'btn-cta-go'}" id="btn-launch-race">${launchLabel}</button>
        </div>
      `;
    }

    const helpModalHtml = showHelpModal
      ? `
      <div class="modal-overlay" id="help-modal">
        <div class="modal-card">
          <h2 class="game-title" style="font-size:24px;text-align:center;margin-bottom:10px;">HOW TO PLAY</h2>
          <div class="help-grid">
            <div class="help-tile">
              <div class="help-emoji">⬅️ ➡️</div>
              <strong>Steer</strong>
              <small>Arrows / WASD or slide thumb on mobile!</small>
            </div>
            <div class="help-tile">
              <div class="help-emoji">🔥 ✨</div>
              <strong>Drift Sparks</strong>
              <small>Hold Shift / DRIFT on turns for Blue → Orange → Purple boost!</small>
            </div>
            <div class="help-tile">
              <div class="help-emoji">🍄 🤸</div>
              <strong>Bounce &amp; Flip</strong>
              <small>Tap DRIFT right off ramps &amp; giant mushrooms!</small>
            </div>
            <div class="help-tile">
              <div class="help-emoji">🎁 ⭐</div>
              <strong>Gift Boxes</strong>
              <small>Tap Space / ITEM! Golden boxes give bonus coins!</small>
            </div>
          </div>
          <button class="btn btn-sm" style="width:100%;margin-top:8px;" id="btn-reset-lessons">Replay Driving Tips</button>
          <button class="btn btn-cta btn-cta-go" style="width:100%;margin-top:8px;" id="btn-close-help">GOT IT! 👍</button>
        </div>
      </div>`
      : '';

    const pCards = postcards?.[rosterId] || {};
    const postcardsModalHtml = showPostcardsModal
      ? `
      <div class="modal-overlay" id="postcards-modal">
        <div class="modal-card">
          <h2 class="game-title" style="font-size:24px;text-align:center;margin-bottom:10px;">📮 CHRISTMAS POSTCARDS</h2>
          <div class="help-grid">
            ${TRACK_DEFINITIONS.map((t) => {
              const info = pCards[t.id] || {};
              return `<div class="help-tile" style="opacity:${info.completed ? '1' : '0.5'};">
                <div class="help-emoji">${info.lanternFoil ? '✨🌟' : info.completed ? '🎄' : '🔒'}</div>
                <strong>${escapeHtml(t.shortName)}</strong>
                <small>${info.lanternFoil ? 'Gold stars unlocked!' : info.completed ? 'Light all 3 star gates for gold!' : 'Finish this race to unlock'}</small>
              </div>`;
            }).join('')}
            <div class="help-tile" style="opacity:${pCards.cupWinner ? '1' : '0.5'};">
              <div class="help-emoji">${pCards.cupWinner ? '🏆' : '🔒'}</div>
              <strong>Family Podium</strong>
              <small>${pCards.cupWinner ? 'Grand Prix Champion!' : 'Win Grand Prix to unlock'}</small>
            </div>
            <div class="help-tile" style="opacity:${pCards.scarfUnlocked ? '1' : '0.5'};">
              <div class="help-emoji">${pCards.scarfUnlocked ? '🧣' : '🔒'}</div>
              <strong>Festive Scarf</strong>
              <small>${pCards.scarfUnlocked ? 'Clean lap unlocked!' : 'Finish a clean, rescue-free lap'}</small>
            </div>
          </div>
          <button class="btn btn-cta" style="width:100%;margin-top:12px;" id="btn-close-postcards">DONE ✓</button>
        </div>
      </div>`
      : '';

    const optionsModalHtml = showOptionsModal
      ? `
      <div class="modal-overlay" id="options-modal">
        <div class="modal-card">
          <h2 class="game-title" style="font-size:24px;text-align:center;margin-bottom:10px;">OPTIONS</h2>
          <div class="options-list">
            <button class="opt-row ${smartSteer ? 'on' : ''}" id="opt-smart-steer">
              <span>📡 Smart Steer (Stay on Road)</span>
              <strong>${smartSteer ? 'ON' : 'OFF'}</strong>
            </button>
            <button class="opt-row ${autoAccel ? 'on' : ''}" id="opt-auto-accel">
              <span>⚡ Auto-Gas</span>
              <strong>${autoAccel ? 'ON' : 'OFF'}</strong>
            </button>
            <button class="opt-row ${musicEnabled ? 'on' : ''}" id="opt-music">
              <span>🎵 Music</span>
              <strong>${musicEnabled ? 'ON' : 'OFF'}</strong>
            </button>
            <button class="opt-row ${!muted ? 'on' : ''}" id="opt-sfx">
              <span>🔊 Sound FX</span>
              <strong>${muted ? 'OFF' : 'ON'}</strong>
            </button>
            <button class="opt-row opt-danger" id="btn-reset-records" data-armed="0">
              <span>🗑️ Reset Family Records</span>
              <strong id="reset-rec-lbl">Tap</strong>
            </button>
          </div>
          <button class="btn btn-cta" style="width:100%;margin-top:12px;" id="btn-close-options">DONE ✓</button>
        </div>
      </div>`
      : '';

    const layoutClass =
      menuStep === 'setup'
        ? 'title-setup-layout'
        : `title-showcase-layout step-${menuStep}`;

    rootEl.innerHTML = `
      <div class="screen-backdrop ${layoutClass}">
        <div class="panel-card menu-panel">
          ${innerContent}
        </div>
        ${
          menuStep === 'home' || menuStep === 'driver'
            ? `<div class="showcase-badge">
                <span class="showcase-dot" style="background:${profile.color};"></span>
                <span>${showcaseLine ? `“${escapeHtml(showcaseLine)}”` : `${me.kartName} • ${me.title}`}</span>
              </div>`
            : ''
        }
        ${helpModalHtml}
        ${optionsModalHtml}
        ${postcardsModalHtml}
      </div>
    `;

    // Global toolbar & modal bindings
    rootEl.querySelector('#btn-toggle-mute')?.addEventListener('click', () => handlers.onToggleMute());
    rootEl.querySelector('#btn-toggle-music')?.addEventListener('click', () => handlers.onToggleMusic());
    rootEl.querySelector('#btn-fullscreen')?.addEventListener('click', () => handlers.onToggleFullscreen?.());
    rootEl.querySelector('#btn-open-help')?.addEventListener('click', () => handlers.onToggleHelpModal?.(true));
    rootEl.querySelector('#btn-close-help')?.addEventListener('click', () => handlers.onToggleHelpModal?.(false));
    rootEl.querySelector('#help-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'help-modal') handlers.onToggleHelpModal?.(false);
    });
    rootEl.querySelector('#btn-open-options')?.addEventListener('click', () => handlers.onToggleOptionsModal?.(true));
    rootEl.querySelector('#btn-close-options')?.addEventListener('click', () => handlers.onToggleOptionsModal?.(false));
    rootEl.querySelector('#options-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'options-modal') handlers.onToggleOptionsModal?.(false);
    });

    // Options modal controls
    rootEl.querySelector('#opt-smart-steer')?.addEventListener('click', () => handlers.onToggleSmartSteer(!smartSteer));
    rootEl.querySelector('#opt-auto-accel')?.addEventListener('click', () => handlers.onToggleAutoAccel(!autoAccel));
    rootEl.querySelector('#opt-music')?.addEventListener('click', () => handlers.onToggleMusic());
    rootEl.querySelector('#opt-sfx')?.addEventListener('click', () => handlers.onToggleMute());
    rootEl.querySelector('#btn-reset-records')?.addEventListener('click', (e) => {
      const btn = e.currentTarget;
      if (btn.dataset.armed === '1') {
        handlers.onResetRecords?.();
      } else {
        btn.dataset.armed = '1';
        const lbl = btn.querySelector('#reset-rec-lbl');
        if (lbl) lbl.textContent = 'Tap again!';
        btn.classList.add('armed');
        setTimeout(() => {
          if (btn?.isConnected) {
            btn.dataset.armed = '0';
            btn.classList.remove('armed');
            if (lbl) lbl.textContent = 'Tap';
          }
        }, 3000);
      }
    });

    // Home step bindings
    rootEl.querySelector('#btn-change-racer')?.addEventListener('click', () => handlers.onOpenDriverPicker?.(false));
    rootEl.querySelector('#btn-mode-gp')?.addEventListener('click', () => handlers.onChooseMode?.('gp'));
    rootEl.querySelector('#btn-mode-single')?.addEventListener('click', () => handlers.onChooseMode?.('single'));
    rootEl.querySelector('#btn-mode-tt')?.addEventListener('click', () => handlers.onChooseMode?.('timetrial'));
    rootEl.querySelector('#btn-mode-practice')?.addEventListener('click', () => handlers.onChooseMode?.('practice'));
    rootEl.querySelector('#btn-mode-lobby')?.addEventListener('click', () => handlers.onChooseMode?.('lobby'));
    rootEl.querySelector('#btn-open-postcards')?.addEventListener('click', () => handlers.onTogglePostcardsModal?.(true));
    rootEl.querySelector('#btn-close-postcards')?.addEventListener('click', () => handlers.onTogglePostcardsModal?.(false));
    rootEl.querySelector('#postcards-modal')?.addEventListener('click', (e) => {
      if (e.target.id === 'postcards-modal') handlers.onTogglePostcardsModal?.(false);
    });
    rootEl.querySelector('#btn-reset-lessons')?.addEventListener('click', () => handlers.onResetLessons?.());
    rootEl.querySelector('#btn-easy-steer')?.addEventListener('click', () => handlers.onToggleEasySteer?.());

    // Navigation bindings
    rootEl.querySelector('#btn-menu-back')?.addEventListener('click', () => handlers.onMenuBack?.());
    rootEl.querySelector('#btn-menu-next')?.addEventListener('click', () => handlers.onMenuNext?.());
    rootEl.querySelector('#btn-launch-race')?.addEventListener('click', () => handlers.onLaunchFromSetup?.());

    // Driver step bindings
    rootEl.querySelectorAll('[data-roster]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onSelectRoster(btn.dataset.roster));
    });
    rootEl.querySelectorAll('[data-hat]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onSelectHat?.(btn.dataset.hat));
    });
    rootEl.querySelectorAll('[data-color]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onSelectColor(btn.dataset.color));
    });
    rootEl.querySelector('#custom-name-input')?.addEventListener('input', (e) => handlers.onCustomName(e.target.value));

    // Setup step bindings
    rootEl.querySelectorAll('[data-cc]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onSelectSpeedClass(btn.dataset.cc));
    });
    rootEl.querySelectorAll('[data-track]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onSelectTrack(btn.dataset.track));
    });
  }

  /** Point a phone's camera at it to join. Only useful once the game is on a real web address. */
  function inviteQr(roomCode) {
    if (!/^https?:$/.test(window.location.protocol) || !roomCode) return '';
    const qr = qrcode(0, 'M');
    qr.addData(buildInviteUrl(roomCode));
    qr.make();
    return `<div class="invite-qr">${qr.createSvgTag({ cellSize: 4, margin: 8, scalable: true })}<small>Point a phone camera here</small></div>`;
  }

  function renderLobby(lobbyState) {
    currentScreen = 'lobby';
    const { role, roomCode, players, trackId, speedClass, statusText, statusError, prefillCode, profile, localId } = lobbyState;
    const isConnected = role === 'host' || role === 'guest';
    const aiFillCount = Math.max(0, 8 - (players?.length || 0));

    rootEl.innerHTML = `
      <div class="screen-backdrop">
        <div class="panel-card" style="max-width:660px;">
          <div class="title-header">
            <div>
              <div class="brand-badge">📡 Online Play Together</div>
              <h2 class="game-title" style="font-size:28px;">FAMILY ROOM</h2>
            </div>
            <button class="btn btn-sm btn-back" id="btn-lobby-back">← Back</button>
          </div>

          ${
            !isConnected && profile
              ? `<button class="racer-banner-btn" id="btn-lobby-change-racer" style="margin-bottom:10px;">
                  <span class="racer-banner-avatar">${driverFace(profile)}</span>
                  <span class="racer-banner-info">
                    <span class="racer-banner-label">PLAYING AS</span>
                    <span class="racer-banner-name">${escapeHtml(profile.name)}</span>
                  </span>
                  <span class="racer-banner-cta">Change Racer ›</span>
                </button>`
              : ''
          }

          ${
            !isConnected && prefillCode
              ? `
            <div class="invite-card">
              <b>🎄 You're invited!</b>
              <button class="btn btn-gold btn-huge" id="btn-join-room">🚀 JOIN THE RACE</button>
              <input type="hidden" id="join-code-input" value="${escapeHtml(prefillCode)}" />
              <button class="link-btn" id="btn-host-room">or start a room of your own</button>
            </div>`
              : !isConnected
              ? `
            <div class="lobby-split-grid">
              <div class="hud-pill lobby-action-card">
                <div class="section-label" style="margin-top:0;">Start a Room</div>
                <p style="font-size:12.5px;color:#cbd5e1;margin:0 0 12px;">Create a 4-letter code &amp; invite family on Wi-Fi or mobile.</p>
                <button class="btn btn-primary" style="width:100%;" id="btn-host-room">🎄 Host Room</button>
              </div>
              <div class="hud-pill lobby-action-card">
                <div class="section-label" style="margin-top:0;">Join a Room</div>
                <input id="join-code-input" class="text-input lobby-code-input" type="text" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="4" placeholder="CODE" value="${escapeHtml(prefillCode || '')}" />
                <button class="btn btn-ice" style="width:100%;" id="btn-join-room">🚀 Join Room</button>
              </div>
            </div>
          `
              : !players?.length
              ? `
            <div class="invite-card">
              <div class="knock">🚪</div>
              <b>Knocking on room ${roomCode}...</b>
              <button class="btn btn-sm" id="btn-leave-room">Cancel</button>
            </div>`
              : `
            <div class="room-code-box ${role === 'host' ? 'hosting' : ''}">
              ${role === 'host' ? inviteQr(roomCode) : ''}
              <div>
                <div style="font-size:11px;font-weight:800;color:#93c5fd;text-transform:uppercase;letter-spacing:0.08em;">Room Code</div>
                <div class="room-code-value" id="room-code-display">${roomCode}</div>
              </div>
              <div style="display:flex;gap:8px;flex-wrap:wrap;">
                <button class="btn btn-gold ${role === 'host' ? '' : 'btn-sm'}" id="btn-copy-invite">🔗 Send Invite Link</button>
                <button class="btn btn-sm" id="btn-leave-room">Leave</button>
              </div>
            </div>

            <div class="section-label">${players.length === 1 ? 'Just you so far' : `${players.length} people in`}${aiFillCount ? ` • computer racers fill the other ${aiFillCount}` : ''}</div>
            <div class="lobby-players">
              ${players
                .map(
                  (p, i) => `
                <div class="lobby-slot ${p.id === localId ? 'me' : ''}" ${p.id === localId ? 'id="btn-lobby-change-racer" role="button" tabindex="0"' : ''}>
                  <span class="lobby-avatar">${driverFace(p)}</span>
                  <span>${escapeHtml(p.name)}</span>
                  ${p.id === localId ? '<span class="host-tag swap-tag">SWAP</span>' : p.isHost ? '<span class="host-tag">HOST</span>' : ''}
                </div>
              `
                )
                .join('')}
            </div>

            ${
              role === 'host'
                ? `
              <div class="section-label">Pick a Track (${speedClass})</div>
              <div class="track-grid-art lobby-tracks" style="margin-bottom:12px;">
                ${TRACK_DEFINITIONS.map(
                  (t) => `
                  <button class="track-card-art ${trackId === t.id ? 'active' : ''}" data-lobby-track="${t.id}">
                    <div class="track-thumb-wrap">
                      ${makeTrackThumbSvg(t.id, `lcard-${t.id}`)}
                      <span class="track-ribbon">${trackId === t.id ? '✓ PICKED' : t.difficulty}</span>
                    </div>
                    <div class="track-card-body">
                      <div class="track-card-title">${t.shortName}</div>
                    </div>
                  </button>
                `
                ).join('')}
              </div>
              <div class="results-actions">
                <button class="btn btn-primary" style="flex:1;" id="btn-lobby-start-single">🏁 Start Race</button>
                <button class="btn btn-gold" style="flex:1;" id="btn-lobby-start-gp">🏆 Start 3-Race Cup</button>
              </div>
            `
                : `
              <div class="invite-card"><b>🎉 You're in!</b><span>${escapeHtml(players.find((p) => p.isHost)?.name || 'The host')} will start the race. Turn your phone sideways and get comfy.</span></div>
            `
            }
          `
          }

          ${statusText ? `<div class="status-banner ${statusError ? 'error' : ''}" id="lobby-status">${escapeHtml(statusText)}</div>` : ''}
        </div>
      </div>
    `;

    rootEl.querySelector('#btn-lobby-back')?.addEventListener('click', () => handlers.onLobbyBack());
    rootEl.querySelector('#btn-lobby-change-racer')?.addEventListener('click', () => handlers.onOpenDriverPicker?.(true));
    rootEl.querySelector('#btn-host-room')?.addEventListener('click', () => handlers.onHostRoom());
    rootEl.querySelector('#btn-join-room')?.addEventListener('click', () => {
      const code = sanitizeRoomCode(rootEl.querySelector('#join-code-input')?.value || '');
      handlers.onJoinRoom(code);
    });
    rootEl.querySelector('#btn-leave-room')?.addEventListener('click', () => handlers.onLeaveRoom());
    rootEl.querySelector('#btn-copy-invite')?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const url = buildInviteUrl(roomCode);
      const isCoarse = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      // Prefer native Share Sheet on mobile devices when available
      if (isCoarse && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: 'West Lothian Cup',
            text: `Join my Christmas Kart room: ${roomCode}`,
            url,
          });
          btn.textContent = '✅ Shared!';
          setTimeout(() => {
            if (btn?.isConnected) btn.textContent = '🔗 Send Invite Link';
          }, 1800);
          return;
        } catch (err) {
          if (err && err.name === 'AbortError') return;
        }
      }
      // Reliable clipboard copy with HTTP Wi-Fi textarea fallback
      let copied = false;
      if (navigator.clipboard?.writeText) {
        try {
          await navigator.clipboard.writeText(url);
          copied = true;
        } catch (_) {}
      }
      if (!copied && typeof document !== 'undefined') {
        try {
          const ta = document.createElement('textarea');
          ta.value = url;
          ta.setAttribute('readonly', '');
          ta.style.position = 'fixed';
          ta.style.top = '-9999px';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.focus();
          ta.select();
          ta.setSelectionRange(0, url.length);
          copied = document.execCommand('copy');
          document.body.removeChild(ta);
        } catch (_) {}
      }
      btn.textContent = copied ? '✅ Link Copied!' : `Code: ${roomCode}`;
      setTimeout(() => {
        if (btn?.isConnected) btn.textContent = '🔗 Send Invite Link';
      }, 2000);
    });
    rootEl.querySelectorAll('[data-lobby-track]').forEach((btn) => {
      btn.addEventListener('click', () => handlers.onLobbySelectTrack(btn.dataset.lobbyTrack));
    });
    rootEl.querySelector('#btn-lobby-start-single')?.addEventListener('click', () => handlers.onLobbyStart('single'));
    rootEl.querySelector('#btn-lobby-start-gp')?.addEventListener('click', () => handlers.onLobbyStart('gp'));
  }

  function renderRaceHUD(config) {
    hideShow();
    currentScreen = 'race';
    lastBannerKey = '';
    lastCoinCount = -1;
    lastToastKey = '';
    lastRenderedHudItem = undefined;
    lastRenderedTouchItem = undefined;
    lastRouletteActive = false;
    lastItemState = null;
    lastItemCharges = 0;
    lastItemUsePulse = null;
    clearTimeout(lockPopTimer);
    clearTimeout(dischargeTimer);
    clearTimeout(screenFlashTimer);
    clearTimeout(flashTimerId);
    clearTimeout(rankPopTimer);
    lastPlayerRank = 0;
    minimapCssW = 0;
    minimapCourse = null;
    minimapDrawnAt = 0;

    const { trackName, totalLaps, speedClass, smartSteer, muted, musicEnabled, autoAccel, showTouchControls, input, netRole = 'offline' } =
      config;
    const online = netRole !== 'offline';

    rootEl.innerHTML = `
      <div id="item-screen-fx" class="item-screen-fx" aria-hidden="true"></div>
      <div class="hud-layer">
        <div class="hud-top-row">
          <div class="hud-left-cluster">
            <div class="hud-pill hud-status-card">
              <div class="pos-lap-row">
                <div class="hud-pos" id="hud-pos" data-rank="1"><span class="pos-num">1</span><sup class="pos-suf">st</sup> <small>/ 8</small></div>
                <div class="hud-lap" id="hud-lap">LAP 1/${totalLaps}</div>
              </div>
              <div class="hud-sub-stats">
                <span class="hud-coins" id="hud-coins">🪙 0/10</span>
                <span class="hud-timer" id="hud-timer">0:00.0</span>
                <span class="hud-track-tag">${escapeHtml(trackName)} • ${speedClass}</span>
              </div>
            </div>
            <div class="hud-say" id="hud-say" aria-live="off"></div>
          </div>

          <div class="hud-item-wrap">
            <div class="item-box-frame" id="hud-item-box" data-item="none">
              <div class="item-box-rim" aria-hidden="true"></div>
              <div class="item-box-core">
                <div class="item-slot-reel" id="hud-item-reel" aria-hidden="true">${buildSlotReelMarkup()}</div>
                <span class="item-icon-slot" id="hud-item-icon">${renderItemSvg(null, 'hud')}</span>
              </div>
              <div class="item-lock-stars" aria-hidden="true"></div>
              <div class="item-burst-ring" aria-hidden="true"></div>
              <span class="item-charge-badge hidden" id="hud-item-charges">×3</span>
            </div>
            <div class="item-name-tag hidden" id="hud-item-name"></div>
            <div class="warning-pill hidden" id="hud-warning">⚠️ INCOMING!</div>
            <div class="wrong-way-pill hidden" id="hud-wrong-way">↺ WRONG WAY!</div>
          </div>

          <div class="hud-right-cluster">
            <div class="hud-tools">
              <button class="hud-tool-btn" id="hud-lookback-btn" title="Look Behind (Hold / C)">👀</button>
              <button class="hud-tool-btn ${smartSteer ? 'smart-active' : ''}" id="hud-smart-btn" title="Smart Steering">📡</button>
              <button class="hud-tool-btn ${autoAccel ? 'active' : ''}" id="hud-auto-btn" title="Auto-Accelerate">A</button>
              <button class="hud-tool-btn ${musicEnabled ? 'active' : ''}" id="hud-music-btn" title="Toggle Music">🎵</button>
              <button class="hud-tool-btn" id="hud-mute-btn" title="Toggle Sound">${muted ? '🔇' : '🔊'}</button>
              <button class="hud-tool-btn hud-pause" id="hud-pause-btn" title="Pause">⏸</button>
            </div>
            <div class="minimap-card">
              <canvas id="minimap-canvas" width="220" height="220"></canvas>
            </div>
          </div>
        </div>

        <div class="action-toast hidden" id="action-toast"></div>

        <div class="center-banner hidden" id="center-banner">
          <div class="banner-big" id="banner-big">3</div>
          <div class="banner-sub" id="banner-sub"></div>
          <div class="rocket-rev-wrap hidden" id="rocket-rev-wrap">
            <div class="rocket-rev-fill" id="rocket-rev-fill"></div>
          </div>
        </div>

        <div class="speed-cluster">
          <div class="drift-meter-bg" id="drift-meter-bg">
            <div class="drift-meter-fill" id="drift-meter-fill"></div>
          </div>
          <div class="speed-pill">
            <span class="speed-val" id="hud-speed">0</span>
            <span class="speed-unit">KM/H</span>
          </div>
        </div>

        <div class="touch-controls ${showTouchControls ? '' : 'hidden'}" id="touch-controls">
          <div class="steer-zone" id="steer-zone" aria-label="Steer">
            <div class="steer-pad" id="steer-pad">
              <i class="steer-arrow">◀</i>
              <span class="steer-knob" id="steer-knob"></span>
              <i class="steer-arrow">▶</i>
            </div>
          </div>
          <div class="thumb-zone" id="thumb-zone">
            <button class="touch-btn brake-btn" id="touch-brake" aria-label="Brake or reverse">BRAKE</button>
            <button class="touch-btn gas-btn ${autoAccel ? 'hidden' : ''}" id="touch-gas" aria-label="Accelerate">GAS</button>
            <button class="touch-btn item-btn" id="touch-item" aria-label="Use item" data-item="none">
              <span class="touch-item-icon" id="touch-item-icon">${renderItemSvg(null, 'tch')}</span>
              <span class="touch-charge-badge hidden" id="touch-item-charges">×3</span>
              <span class="lbl" id="touch-item-lbl">ITEM</span>
            </button>
            <button class="touch-btn drift-btn" id="touch-drift" aria-label="Drift or trick">🔥<span class="lbl">DRIFT</span></button>
          </div>
        </div>
      </div>

      <div class="screen-backdrop hidden" id="pause-overlay">
        <div class="panel-card pause-card">
          <h2 class="game-title" style="font-size:30px;margin-bottom:12px;">${online ? 'MENU' : 'PAUSED'}</h2>
          ${online ? '<p style="font-size:13px;margin:0 0 10px;">The race is still running!</p>' : ''}
          <div class="pause-buttons">
            <button class="btn btn-primary" id="btn-resume">▶ Resume Race</button>
            ${netRole === 'guest' ? '' : '<button class="btn btn-ice" id="btn-restart">↻ Restart Track</button>'}
            <div class="pause-options">
              <button class="btn" id="btn-pause-smart">Steering help: ${smartSteer ? 'ON' : 'OFF'}</button>
              <button class="btn" id="btn-pause-auto">Auto-drive: ${autoAccel ? 'ON' : 'OFF'}</button>
              <button class="btn" id="btn-pause-music">Music: ${musicEnabled ? 'ON' : 'OFF'}</button>
              <button class="btn" id="btn-pause-mute">Sound: ${muted ? 'OFF' : 'ON'}</button>
              ${viewport.canTurn() ? `<button class="btn" id="btn-pause-turn">Screen: ${viewport.prefersUpright() ? 'UPRIGHT' : 'SIDEWAYS'}</button>` : ''}
            </div>
            <button class="btn" id="btn-quit-title">🏠 Quit to Title</button>
          </div>
        </div>
      </div>
    `;

    minimapCanvas = rootEl.querySelector('#minimap-canvas');
    minimapCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;

    hudEls = {
      screenFx: rootEl.querySelector('#item-screen-fx'),
      pos: rootEl.querySelector('#hud-pos'),
      lap: rootEl.querySelector('#hud-lap'),
      coins: rootEl.querySelector('#hud-coins'),
      timer: rootEl.querySelector('#hud-timer'),
      itemBox: rootEl.querySelector('#hud-item-box'),
      itemIcon: rootEl.querySelector('#hud-item-icon'),
      itemReel: rootEl.querySelector('#hud-item-reel'),
      itemCharges: rootEl.querySelector('#hud-item-charges'),
      itemName: rootEl.querySelector('#hud-item-name'),
      warning: rootEl.querySelector('#hud-warning'),
      wrongWay: rootEl.querySelector('#hud-wrong-way'),
      toast: rootEl.querySelector('#action-toast'),
      speed: rootEl.querySelector('#hud-speed'),
      driftBg: rootEl.querySelector('#drift-meter-bg'),
      driftFill: rootEl.querySelector('#drift-meter-fill'),
      banner: rootEl.querySelector('#center-banner'),
      bannerBig: rootEl.querySelector('#banner-big'),
      bannerSub: rootEl.querySelector('#banner-sub'),
      revWrap: rootEl.querySelector('#rocket-rev-wrap'),
      revFill: rootEl.querySelector('#rocket-rev-fill'),
      pauseOverlay: rootEl.querySelector('#pause-overlay'),
      muteBtn: rootEl.querySelector('#hud-mute-btn'),
      musicBtn: rootEl.querySelector('#hud-music-btn'),
      autoBtn: rootEl.querySelector('#hud-auto-btn'),
      smartBtn: rootEl.querySelector('#hud-smart-btn'),
      pauseAutoBtn: rootEl.querySelector('#btn-pause-auto'),
      pauseSmartBtn: rootEl.querySelector('#btn-pause-smart'),
      pauseMusicBtn: rootEl.querySelector('#btn-pause-music'),
      pauseMuteBtn: rootEl.querySelector('#btn-pause-mute'),
      pauseTurnBtn: rootEl.querySelector('#btn-pause-turn'),
      touch: rootEl.querySelector('#touch-controls'),
      touchItemBtn: rootEl.querySelector('#touch-item'),
      touchItemIcon: rootEl.querySelector('#touch-item-icon'),
      touchItemCharges: rootEl.querySelector('#touch-item-charges'),
      touchItemLbl: rootEl.querySelector('#touch-item-lbl'),
      touchDriftBtn: rootEl.querySelector('#touch-drift'),
      touchGasBtn: rootEl.querySelector('#touch-gas'),
      touchBrakeBtn: rootEl.querySelector('#touch-brake'),
    };

    hudEls.muteBtn?.addEventListener('click', () => handlers.onToggleMute());
    hudEls.musicBtn?.addEventListener('click', () => handlers.onToggleMusic());
    hudEls.autoBtn?.addEventListener('click', () => handlers.onToggleAutoAccel());
    hudEls.smartBtn?.addEventListener('click', () => handlers.onToggleSmartSteer());
    rootEl.querySelector('#hud-pause-btn')?.addEventListener('click', () => handlers.onTogglePause());
    rootEl.querySelector('#btn-resume')?.addEventListener('click', () => handlers.onTogglePause(false));
    rootEl.querySelector('#btn-restart')?.addEventListener('click', () => handlers.onRestartRace());
    rootEl.querySelector('#btn-quit-title')?.addEventListener('click', () => handlers.onQuitToTitle());
    hudEls.pauseAutoBtn?.addEventListener('click', () => handlers.onToggleAutoAccel());
    hudEls.pauseSmartBtn?.addEventListener('click', () => handlers.onToggleSmartSteer());
    hudEls.pauseMusicBtn?.addEventListener('click', () => handlers.onToggleMusic());
    hudEls.pauseMuteBtn?.addEventListener('click', () => handlers.onToggleMute());
    hudEls.pauseTurnBtn?.addEventListener('click', () => viewport.setUpright(!viewport.prefersUpright()));

    if (input) {
      input.resetTouchBindings?.();
      input.bindSteerZone(rootEl.querySelector('#steer-zone'), rootEl.querySelector('#steer-pad'), rootEl.querySelector('#steer-knob'));
      input.bindThumbZone(rootEl.querySelector('#thumb-zone'), {
        drift: hudEls.touchDriftBtn,
        item: hudEls.touchItemBtn,
        brake: hudEls.touchBrakeBtn,
        gas: hudEls.touchGasBtn,
      });
      // Stops iPhones reading a thumb as a back swipe, a zoom or a long press
      rootEl.querySelector('#touch-controls')?.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false });
      input.bindTouchControl(rootEl.querySelector('#hud-lookback-btn'), 'lookBack');
      // Also make the top-center Item Box directly tappable on touch devices!
      input.bindTouchControl(hudEls.itemBox, 'item');
    }
  }

  function updateHUD(player, racers, track, state) {
    if (currentScreen !== 'race' || !player) return;

    // Position badge with rank-tiered metallic gradient styling + overtake pop
    if (hudEls.pos) {
      const rank = player.rank || 1;
      const parts = formatOrdinalParts(rank);
      const rankBucket = rank === 1 ? '1' : rank === 2 ? '2' : rank === 3 ? '3' : 'other';
      if (rank !== lastPlayerRank) {
        hudEls.pos.dataset.rank = rankBucket;
        hudEls.pos.innerHTML = `<span class="pos-num">${parts.num}</span><sup class="pos-suf">${parts.suffix}</sup> <small>/ ${racers.length}</small>`;
      }
      if (lastPlayerRank > 0 && rank !== lastPlayerRank && !state?.isIntro) {
        hudEls.pos.classList.remove('pos-up', 'pos-down');
        void hudEls.pos.offsetWidth;
        hudEls.pos.classList.add(rank < lastPlayerRank ? 'pos-up' : 'pos-down');
        clearTimeout(rankPopTimer);
        rankPopTimer = setTimeout(() => {
          hudEls.pos?.classList.remove('pos-up', 'pos-down');
        }, 520);
      }
      lastPlayerRank = rank;
    }

    if (hudEls.timer) {
      const tSec = Math.max(0, state?.raceTime || 0);
      const mins = Math.floor(tSec / 60);
      const rem = tSec - mins * 60;
      setText(hudEls.timer, `${mins}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`);
    }

    if (hudEls.lap) {
      const displayLap = Math.min(track.laps, player.lap);
      setText(hudEls.lap, `LAP ${displayLap}/${track.laps}`);
    }

    if (hudEls.coins) {
      const c = player.coins || 0;
      setText(hudEls.coins, `🪙 ${c}/10`);
      if (lastCoinCount >= 0 && c > lastCoinCount) {
        hudEls.coins.classList.add('pop');
        clearTimeout(flashTimerId);
        flashTimerId = setTimeout(() => hudEls.coins?.classList.remove('pop'), 180);
      }
      lastCoinCount = c;
    }

    if (hudEls.speed) {
      const kmh = Math.round(Math.abs(player.speed) * 2.45);
      setText(hudEls.speed, String(kmh));
    }

    // Drift charge bar (sourced strictly from PHYSICS tuning thresholds)
    if (hudEls.driftBg && hudEls.driftFill) {
      if (player.drifting && player.spinTimer <= 0) {
        hudEls.driftBg.classList.add('visible');
        const pct = Math.min(100, (player.driftCharge / PHYSICS.TIER3_TIME) * 100);
        hudEls.driftFill.style.width = `${pct}%`;
        const colors = ['#e0f2fe', '#38bdf8', '#fb923c', '#d946ef'];
        hudEls.driftFill.style.background = colors[player.driftTier] || '#e0f2fe';
      } else {
        hudEls.driftBg.classList.remove('visible');
      }
    }

    // Item Box + Slot-Machine Roulette + Lock-in Pop + Item Use Discharge
    const isRoulette = (player.rouletteTimer || 0) > 0;
    const activeItem = player.item || null;
    const activeCharges = player.itemCharges || 0;

    // Detect explicit itemUsePulse from main.js OR seamless state-diff fallback
    let firedItemType = null;
    const hasExplicitPulse = state && 'itemUsePulse' in state && state.itemUsePulse !== undefined && state.itemUsePulse !== null;
    if (hasExplicitPulse) {
      const pulse = state.itemUsePulse;
      if (typeof pulse === 'boolean') {
        if (pulse && !lastItemUsePulse) firedItemType = state.itemFlashType || lastItemState || 'cocoa';
      } else if (typeof pulse === 'number') {
        if (lastItemUsePulse !== null && pulse > lastItemUsePulse) {
          firedItemType = state.itemFlashType || lastItemState || 'cocoa';
        }
      }
      lastItemUsePulse = pulse;
    } else if (!isRoulette && !lastRouletteActive) {
      if (lastItemState && !activeItem) {
        firedItemType = lastItemState;
      } else if (lastItemState === 'triple_cocoa' && activeItem === 'triple_cocoa' && activeCharges < lastItemCharges) {
        firedItemType = 'triple_cocoa';
      }
    }

    if (firedItemType) {
      triggerItemDischarge(firedItemType);
    }

    if (hudEls.itemBox && hudEls.itemIcon && hudEls.itemName && hudEls.itemCharges) {
      if (isRoulette) {
        const displayId = player.rouletteDisplay && ITEM_SVGS[player.rouletteDisplay] ? player.rouletteDisplay : 'cocoa';
        if (lastRenderedHudItem !== `r:${displayId}`) {
          hudEls.itemIcon.innerHTML = renderItemSvg(displayId, 'hud');
          lastRenderedHudItem = `r:${displayId}`;
        }
        hudEls.itemBox.classList.add('roulette');
        hudEls.itemBox.classList.remove('ready');
        setData(hudEls.itemBox, 'item', 'roulette');
        hudEls.itemCharges.classList.add('hidden');
        hudEls.itemName.classList.remove('hidden');
        hudEls.itemName.classList.add('is-spinning');
        if (hudEls.itemName.dataset.mode !== 'spin') {
          setData(hudEls.itemName, 'mode', 'spin');
          hudEls.itemName.innerHTML = '<span class="prompt-desktop">TAP SPACE / ITEM TO STOP!</span><span class="prompt-mobile">TAP ITEM TO STOP!</span>';
          shown.delete(hudEls.itemName);
        }
      } else if (activeItem) {
        const it = ITEM_CATALOG[activeItem];
        if (lastRenderedHudItem !== activeItem) {
          hudEls.itemIcon.innerHTML = renderItemSvg(activeItem, 'hud');
          lastRenderedHudItem = activeItem;
        }
        hudEls.itemBox.classList.remove('roulette');
        hudEls.itemBox.classList.add('ready');
        setData(hudEls.itemBox, 'item', activeItem);

        // Fire golden starburst lock-in bounce the instant roulette finishes!
        if (lastRouletteActive) {
          triggerLockInJuice();
        }

        if (activeItem === 'triple_cocoa' && activeCharges > 0) {
          setText(hudEls.itemCharges, `×${activeCharges}`);
          hudEls.itemCharges.classList.remove('hidden');
        } else {
          hudEls.itemCharges.classList.add('hidden');
        }
        setText(hudEls.itemName, it ? it.name : '');
        setData(hudEls.itemName, 'mode', 'name');
        hudEls.itemName.classList.remove('hidden', 'is-spinning');
      } else {
        if (lastRenderedHudItem !== 'none') {
          hudEls.itemIcon.innerHTML = renderItemSvg(null, 'hud');
          lastRenderedHudItem = 'none';
        }
        hudEls.itemBox.classList.remove('roulette', 'ready');
        setData(hudEls.itemBox, 'item', 'none');
        hudEls.itemCharges.classList.add('hidden');
        hudEls.itemName.classList.add('hidden');
        hudEls.itemName.classList.remove('is-spinning');
        setData(hudEls.itemName, 'mode', 'none');
      }
    }

    // Mirror active custom SVG icon & charge badge onto mobile #touch-item
    if (hudEls.touchItemBtn && hudEls.touchItemIcon && hudEls.touchItemCharges && hudEls.touchItemLbl) {
      if (isRoulette) {
        const displayId = player.rouletteDisplay && ITEM_SVGS[player.rouletteDisplay] ? player.rouletteDisplay : 'cocoa';
        if (lastRenderedTouchItem !== `r:${displayId}`) {
          hudEls.touchItemIcon.innerHTML = renderItemSvg(displayId, 'tch');
          lastRenderedTouchItem = `r:${displayId}`;
        }
        hudEls.touchItemBtn.classList.add('is-roulette');
        hudEls.touchItemBtn.classList.remove('has-item');
        setData(hudEls.touchItemBtn, 'item', 'roulette');
        hudEls.touchItemCharges.classList.add('hidden');
        setText(hudEls.touchItemLbl, 'STOP!');
      } else if (activeItem) {
        if (lastRenderedTouchItem !== activeItem) {
          hudEls.touchItemIcon.innerHTML = renderItemSvg(activeItem, 'tch');
          lastRenderedTouchItem = activeItem;
        }
        hudEls.touchItemBtn.classList.remove('is-roulette');
        hudEls.touchItemBtn.classList.add('has-item');
        setData(hudEls.touchItemBtn, 'item', activeItem);
        if (activeItem === 'triple_cocoa' && activeCharges > 0) {
          setText(hudEls.touchItemCharges, `×${activeCharges}`);
          hudEls.touchItemCharges.classList.remove('hidden');
        } else {
          hudEls.touchItemCharges.classList.add('hidden');
        }
        setText(hudEls.touchItemLbl, 'USE!');
      } else {
        if (lastRenderedTouchItem !== 'none') {
          hudEls.touchItemIcon.innerHTML = renderItemSvg(null, 'tch');
          lastRenderedTouchItem = 'none';
        }
        hudEls.touchItemBtn.classList.remove('is-roulette', 'has-item');
        setData(hudEls.touchItemBtn, 'item', 'none');
        hudEls.touchItemCharges.classList.add('hidden');
        setText(hudEls.touchItemLbl, 'ITEM');
      }
    }

    lastRouletteActive = isRoulette;
    lastItemState = activeItem;
    lastItemCharges = activeCharges;

    // Full-viewport Christmas Star rainbow-gold prism shimmer border
    if (hudEls.screenFx) {
      const starOn = (player.starTimer || 0) > 0 && !state.paused;
      hudEls.screenFx.classList.toggle('star-prism-active', starOn);
    }

    // Incoming Threat Warning (Snowball / Blue Shell!)
    if (hudEls.warning) {
      if (player.incomingWarning === 'blueshell') {
        setText(hudEls.warning, '🔔 LAST ORDERS INCOMING!');
        hudEls.warning.classList.remove('hidden');
      } else if (player.incomingWarning === 'snowball') {
        setText(hudEls.warning, '⚠️ SNOWBALL INCOMING!');
        hudEls.warning.classList.remove('hidden');
      } else {
        hudEls.warning.classList.add('hidden');
      }
    }

    // Wrong-Way Guard Pill
    if (hudEls.wrongWay) {
      hudEls.wrongWay.classList.toggle('hidden', !(Boolean(player.wrongWay) && !state?.isIntro));
    }

    // Action Toast Popup
    if (hudEls.toast) {
      if (state.toastText) {
        hudEls.toast.classList.remove('hidden');
        if (state.toastText !== lastToastKey) {
          lastToastKey = state.toastText;
          setText(hudEls.toast, state.toastText);
          hudEls.toast.style.animation = 'none';
          void hudEls.toast.offsetWidth;
          hudEls.toast.style.animation = '';
        }
      } else {
        hudEls.toast.classList.add('hidden');
        lastToastKey = '';
      }
    }

    // Center Banner + Rocket Start Rev Bar
    if (hudEls.banner) {
      if (state.bannerText) {
        hudEls.banner.classList.remove('hidden');
        const key = `${state.bannerText}|${state.bannerSub || ''}`;
        if (key !== lastBannerKey) {
          lastBannerKey = key;
          setText(hudEls.bannerBig, state.bannerText);
          setText(hudEls.bannerSub, state.bannerSub || '');
          hudEls.bannerBig.style.animation = 'none';
          void hudEls.bannerBig.offsetWidth;
          hudEls.bannerBig.style.animation = '';
        }
        if (hudEls.revWrap && hudEls.revFill) {
          const showRev = state.isIntro;
          hudEls.revWrap.classList.toggle('hidden', !showRev);
          if (showRev) {
            hudEls.revFill.style.width = `${Math.min(100, Math.round((player.rocketRev || 0) * 100))}%`;
          }
        }
      } else {
        hudEls.banner.classList.add('hidden');
        lastBannerKey = '';
      }
    }

    // Pause Overlay & Tool Toggles
    if (hudEls.pauseOverlay) {
      hudEls.pauseOverlay.classList.toggle('hidden', !state.paused);
    }
    if (hudEls.muteBtn) setText(hudEls.muteBtn, state.muted ? '🔇' : '🔊');
    if (hudEls.musicBtn) hudEls.musicBtn.classList.toggle('active', Boolean(state.musicEnabled));
    if (hudEls.autoBtn) hudEls.autoBtn.classList.toggle('active', Boolean(state.autoAccel));
    if (hudEls.smartBtn) hudEls.smartBtn.classList.toggle('smart-active', Boolean(state.smartSteer));
    if (state.paused) {
      setText(hudEls.pauseAutoBtn, `Auto-drive: ${state.autoAccel ? 'ON' : 'OFF'}`);
      setText(hudEls.pauseSmartBtn, `Steering help: ${state.smartSteer ? 'ON' : 'OFF'}`);
      setText(hudEls.pauseMusicBtn, `Music: ${state.musicEnabled ? 'ON' : 'OFF'}`);
      setText(hudEls.pauseMuteBtn, `Sound: ${state.muted ? 'OFF' : 'ON'}`);
      setText(hudEls.pauseTurnBtn, `Screen: ${viewport.prefersUpright() ? 'UPRIGHT' : 'SIDEWAYS'}`);
    }
    if (hudEls.touchGasBtn) hudEls.touchGasBtn.classList.toggle('hidden', Boolean(state.autoAccel));
    hudEls.touch?.classList.toggle('done', Boolean(player.finished));
    if (hudEls.touchDriftBtn) {
      setData(hudEls.touchDriftBtn, 'tier', player.drifting ? String(player.driftTier || 0) : '');
    }

    // Speed Lines visual kick on boost
    const speedLinesEl = document.getElementById('speed-lines');
    if (speedLinesEl) {
      const boosting = player.boostTimer > 0 || player.starTimer > 0;
      speedLinesEl.classList.toggle('hidden', !boosting || state.paused);
    }

    // The map is redrawn often enough to look live, not on every frame
    const now = performance.now();
    if (now - minimapDrawnAt > (LIGHT ? 90 : 45)) {
      minimapDrawnAt = now;
      drawMinimap(track, racers, player.id, state?.mapEntities || state?.items || null);
    }
  }

  function resolveMinimapPoint(track, pt) {
    if (!pt) return null;
    if (typeof pt.z === 'number' && typeof pt.x === 'number' && track.worldToMinimap) {
      return track.worldToMinimap(pt);
    }
    if (typeof pt.x === 'number' && typeof pt.y === 'number') {
      return pt;
    }
    return null;
  }

  function resolveEntityMinimapPoint(track, entity) {
    if (!entity) return null;
    if (entity.pos && track.worldToMinimap) {
      return track.worldToMinimap(entity.pos);
    }
    if (entity.worldPos && track.worldToMinimap) {
      return track.worldToMinimap(entity.worldPos);
    }
    if (entity.mesh?.position && track.worldToMinimap) {
      return track.worldToMinimap(entity.mesh.position);
    }
    if (entity.basePos && track.worldToMinimap) {
      return track.worldToMinimap(entity.basePos);
    }
    if (typeof entity.x === 'number' && typeof entity.y === 'number') {
      return entity;
    }
    if (typeof entity.t === 'number' && track.samples?.length) {
      const n = track.samples.length;
      const idx = ((Math.floor(entity.t * n) % n) + n) % n;
      const s = track.samples[idx];
      if (s?.pos && track.worldToMinimap) {
        if (s.right && typeof entity.lat === 'number') {
          return track.worldToMinimap({
            x: s.pos.x + s.right.x * entity.lat,
            z: s.pos.z + s.right.z * entity.lat,
          });
        }
        return track.worldToMinimap(s.pos);
      }
    }
    return null;
  }

  function extractMinimapSamples(track) {
    const metaSamples = track.minimapMeta?.samples;
    if (Array.isArray(metaSamples) && metaSamples.length > 2) {
      return metaSamples
        .map((s) => {
          const p = resolveMinimapPoint(track, s);
          if (!p) return null;
          return { x: p.x, y: p.y, surface: s.inTunnel ? 'tunnel' : (s.surface || 'road') };
        })
        .filter(Boolean);
    }
    if (Array.isArray(track.samples) && track.samples.length > 4 && track.worldToMinimap) {
      const out = [];
      const stride = Math.max(1, Math.floor(track.samples.length / 110));
      for (let i = 0; i < track.samples.length; i += stride) {
        const s = track.samples[i];
        const p = track.worldToMinimap(s.pos);
        out.push({ x: p.x, y: p.y, surface: s.surface || 'road' });
      }
      return out;
    }
    if (Array.isArray(track.minimapPoints) && track.minimapPoints.length > 2) {
      return track.minimapPoints.map((p) => ({ x: p.x, y: p.y, surface: p.surface || 'road' }));
    }
    return [];
  }

  function extractShortcuts(track) {
    const raw = track.minimapMeta?.shortcuts;
    if (!Array.isArray(raw) || raw.length === 0) return [];
    const lines = [];
    raw.forEach((sc) => {
      if (Array.isArray(sc)) {
        const pts = sc.map((pt) => resolveMinimapPoint(track, pt)).filter(Boolean);
        if (pts.length >= 2) lines.push(pts);
      } else if (sc && Array.isArray(sc.points)) {
        const pts = sc.points.map((pt) => resolveMinimapPoint(track, pt)).filter(Boolean);
        if (pts.length >= 2) lines.push(pts);
      } else if (sc && Array.isArray(sc.path)) {
        const pts = sc.path.map((pt) => resolveMinimapPoint(track, pt)).filter(Boolean);
        if (pts.length >= 2) lines.push(pts);
      } else if (sc && sc.start && sc.end) {
        const a = resolveMinimapPoint(track, sc.start);
        const b = resolveMinimapPoint(track, sc.end);
        if (a && b) lines.push([a, b]);
      }
    });
    return lines;
  }

  function drawMinimap(track, racers, localId, mapEntities = null) {
    if (!minimapCtx || !minimapCanvas || !track) return;
    let ctx = minimapCtx;

    // Retina / HiDPI crisp canvas backing scale matched to rendered CSS size
    if (!minimapCssW || minimapFor !== viewport.width()) {
      minimapFor = viewport.width();
      minimapCssW = minimapCanvas.offsetWidth || 220;
    }
    const cssSize = minimapCssW;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const targetPx = Math.max(220, Math.round(cssSize * dpr));
    if (minimapCanvas.width !== targetPx || minimapCanvas.height !== targetPx) {
      minimapCanvas.width = targetPx;
      minimapCanvas.height = targetPx;
      minimapCourse = null;
    }

    const w = minimapCanvas.width;
    const h = minimapCanvas.height;
    const pad = w * 0.145;
    const inner = w - pad * 2;
    const nowSec = performance.now() * 0.001;

    ctx.clearRect(0, 0, w, h);

    const toX = (p) => pad + p.x * inner;
    const toY = (p) => pad + p.y * inner;

    // The course itself never changes, so it is drawn once and stamped in after that
    if (minimapCourse && minimapCourse.track === track) {
      ctx.drawImage(minimapCourse.canvas, 0, 0);
    } else if (extractMinimapSamples(track).length > 2) {
      const pts = extractMinimapSamples(track);
      minimapCourse = { track, canvas: document.createElement('canvas') };
      minimapCourse.canvas.width = w;
      minimapCourse.canvas.height = h;
      ctx = minimapCourse.canvas.getContext('2d');
      ctx.save();
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      const traceLoop = () => {
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const x = toX(pts[i]);
          const y = toY(pts[i]);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
      };

      // 1. Soft translucent dark outer shadow for instant contrast on snow or sky
      traceLoop();
      ctx.lineWidth = w * 0.095;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.56)';
      ctx.stroke();

      // 2. Crisp dark rim outline framing the ribbon
      traceLoop();
      ctx.lineWidth = w * 0.072;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.stroke();

      // 3. Color-coded surface segments (road / water / ice / bridge / tunnel / rainbow)
      const surfaceStyle = {
        road: { color: '#f1f5f9', glow: null },
        water: { color: '#06b6d4', glow: 'rgba(6, 182, 212, 0.55)' },
        ice: { color: '#38bdf8', glow: 'rgba(56, 189, 248, 0.45)' },
        bridge: { color: '#f59e0b', glow: 'rgba(245, 158, 11, 0.42)' },
        tunnel: { color: '#e879f9', glow: 'rgba(232, 121, 249, 0.52)' },
        rainbow: { color: '#f472b6', glow: 'rgba(168, 85, 247, 0.50)' },
      };

      const n = pts.length;
      let runStart = 0;
      while (runStart < n) {
        const surf = pts[runStart].surface || 'road';
        let runEnd = runStart + 1;
        while (runEnd < n && (pts[runEnd].surface || 'road') === surf) {
          runEnd++;
        }
        const style = surfaceStyle[surf] || surfaceStyle.road;
        ctx.beginPath();
        ctx.moveTo(toX(pts[runStart]), toY(pts[runStart]));
        for (let k = runStart + 1; k <= runEnd; k++) {
          const idx = k % n;
          ctx.lineTo(toX(pts[idx]), toY(pts[idx]));
        }
        if (style.glow) {
          ctx.lineWidth = w * 0.068;
          ctx.strokeStyle = style.glow;
          ctx.stroke();
        }
        ctx.lineWidth = w * 0.044;
        ctx.strokeStyle = style.color;
        ctx.stroke();
        runStart = runEnd;
      }

      // 4. Delicate glossy centerline sheen for crisp console depth
      traceLoop();
      ctx.lineWidth = Math.max(1.2, w * 0.011);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.36)';
      ctx.stroke();

      // 5. Dashed golden shortcut trails from track.minimapMeta?.shortcuts
      const shortcuts = extractShortcuts(track);
      if (shortcuts.length > 0) {
        shortcuts.forEach((scPts) => {
          ctx.beginPath();
          scPts.forEach((p, idx) => {
            if (idx === 0) ctx.moveTo(toX(p), toY(p));
            else ctx.lineTo(toX(p), toY(p));
          });
          ctx.setLineDash([w * 0.028, w * 0.022]);
          ctx.lineWidth = w * 0.032;
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.stroke();
          ctx.lineWidth = w * 0.018;
          ctx.strokeStyle = '#fbbf24';
          ctx.stroke();
        });
        ctx.setLineDash([]);
      }

      // 5b. Giant Bouncy Mushroom shortcut markers on minimap!
      if (Array.isArray(track.mushrooms) && track.mushrooms.length > 0) {
        track.mushrooms.forEach((m) => {
          const mp = resolveEntityMinimapPoint(track, m);
          if (!mp) return;
          const mx = toX(mp);
          const my = toY(mp);
          ctx.beginPath();
          ctx.arc(mx, my, Math.max(2.6, w * 0.017), 0, Math.PI * 2);
          ctx.fillStyle = m.isGreen ? '#22c55e' : '#ef4444';
          ctx.fill();
          ctx.lineWidth = Math.max(1, w * 0.006);
          ctx.strokeStyle = '#ffffff';
          ctx.stroke();
        });
      }

      // 6. Perpendicular Black-and-White Checkered Start/Finish Bar at t = 0
      const pPrev = pts[n - 1];
      const pStart = pts[0];
      const pNext = pts[1];
      const tx = toX(pNext) - toX(pPrev);
      const ty = toY(pNext) - toY(pPrev);
      const tanAngle = Math.atan2(ty, tx);

      ctx.save();
      ctx.translate(toX(pStart), toY(pStart));
      ctx.rotate(tanAngle + Math.PI / 2);
      const barLen = w * 0.088;
      const barThick = w * 0.034;
      const cols = 6;
      const rows = 2;
      const cellW = barLen / cols;
      const cellH = barThick / rows;

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-barLen / 2 - 1.5, -barThick / 2 - 1.5, barLen + 3, barThick + 3);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#0f172a';
          ctx.fillRect(-barLen / 2 + c * cellW, -barThick / 2 + r * cellH, cellW + 0.3, cellH + 0.3);
        }
      }
      ctx.lineWidth = Math.max(1, w * 0.007);
      ctx.strokeStyle = '#fde047';
      ctx.strokeRect(-barLen / 2 - 1.2, -barThick / 2 - 1.2, barLen + 2.4, barThick + 2.4);
      ctx.restore();

      ctx.restore();
      ctx = minimapCtx;
      ctx.drawImage(minimapCourse.canvas, 0, 0);
    }

    // 7. Tiny gleaming gold diamonds for active Gift Box locations (extra pulsing ring on Double boxes!)
    if (mapEntities?.boxes && Array.isArray(mapEntities.boxes)) {
      const dmSize = Math.max(2.6, w * 0.017);
      const dblPulse = 0.5 + 0.5 * Math.sin(nowSec * 6.5);
      mapEntities.boxes.forEach((box) => {
        if (!box || box.active === false) return;
        const mp = resolveEntityMinimapPoint(track, box);
        if (!mp) return;
        const x = toX(mp);
        const y = toY(mp);
        ctx.save();
        ctx.translate(x, y);
        if (box.isDouble) {
          ctx.beginPath();
          ctx.arc(0, 0, dmSize * (1.85 + dblPulse * 0.65), 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(250, 204, 21, ${0.9 - dblPulse * 0.45})`;
          ctx.lineWidth = Math.max(1.2, w * 0.008);
          ctx.stroke();
        }
        ctx.rotate(Math.PI / 4);
        const sz = box.isDouble ? dmSize * 1.28 : dmSize;
        ctx.fillStyle = box.isDouble ? '#fde047' : '#facc15';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(1, w * 0.006);
        ctx.fillRect(-sz, -sz, sz * 2, sz * 2);
        ctx.strokeRect(-sz, -sz, sz * 2, sz * 2);
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(-sz * 0.42, -sz * 0.42, sz * 0.84, sz * 0.84);
        ctx.restore();
      });
    }

    // 8. Live moving projectiles (streaking cyan Snowball dots)
    if (mapEntities?.projectiles && Array.isArray(mapEntities.projectiles)) {
      const prR = Math.max(2.6, w * 0.019);
      mapEntities.projectiles.forEach((proj) => {
        const mp = resolveEntityMinimapPoint(track, proj);
        if (!mp) return;
        const x = toX(mp);
        const y = toY(mp);
        ctx.save();
        ctx.beginPath();
        ctx.arc(x, y, prR * 1.9, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.36)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, prR, 0, Math.PI * 2);
        ctx.fillStyle = '#e0f2fe';
        ctx.fill();
        ctx.lineWidth = Math.max(1.2, w * 0.009);
        ctx.strokeStyle = '#0284c7';
        ctx.stroke();
        ctx.restore();
      });
    }

    // 9. Pulsing Winged Blue Shells racing toward 1st place!
    if (mapEntities?.blueShells && Array.isArray(mapEntities.blueShells)) {
      const bsPulse = 0.5 + 0.5 * Math.sin(nowSec * 12);
      const bsR = Math.max(4.5, w * 0.029);
      mapEntities.blueShells.forEach((bs) => {
        const mp = resolveEntityMinimapPoint(track, bs);
        if (!mp) return;
        const x = toX(mp);
        const y = toY(mp);
        ctx.save();
        ctx.translate(x, y);
        // Expanding radar ping ring
        ctx.beginPath();
        ctx.arc(0, 0, bsR * (1.25 + bsPulse * 1.15), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(56, 189, 248, ${(1 - bsPulse) * 0.9})`;
        ctx.lineWidth = Math.max(1.4, w * 0.011);
        ctx.stroke();
        // Little flared white-gold wings
        ctx.fillStyle = '#fef9c3';
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = Math.max(1, w * 0.007);
        ctx.beginPath();
        ctx.ellipse(-bsR * 1.05, -bsR * 0.1, bsR * 0.65, bsR * 0.34, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(bsR * 1.05, -bsR * 0.1, bsR * 0.65, bsR * 0.34, 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Sapphire-blue core ring with gold inner glint
        ctx.beginPath();
        ctx.arc(0, 0, bsR, 0, Math.PI * 2);
        ctx.fillStyle = '#2563eb';
        ctx.fill();
        ctx.lineWidth = Math.max(1.6, w * 0.011);
        ctx.strokeStyle = '#facc15';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, bsR * 0.42, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.restore();
      });
    }

    // 10. Color-coded Family Driver Initial Badges (rivals sorted so leaders sit on top)
    const rivals = racers
      .filter((r) => r.id !== localId)
      .sort((a, b) => (b.rank || 99) - (a.rank || 99));
    const badgeR = Math.max(6.8, w * 0.044);

    rivals.forEach((r) => {
      const mp = resolveMinimapPoint(track, r.worldPos ? track.worldToMinimap(r.worldPos) : null);
      if (!mp) return;
      const x = toX(mp);
      const y = toY(mp);
      const col = r.color || '#ef4444';
      const initial = (String(r.name || '?').trim().charAt(0) || '?').toUpperCase();

      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, badgeR, 0, Math.PI * 2);
      ctx.fillStyle = col;
      ctx.fill();
      ctx.lineWidth = Math.max(1.8, w * 0.012);
      ctx.strokeStyle = r.rank === 1 ? '#fde047' : '#0f172a';
      ctx.stroke();

      ctx.font = `900 ${Math.round(badgeR * 1.18)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = getReadableBadgeText(col);
      ctx.fillText(initial, x, y + badgeR * 0.05);
      ctx.restore();
    });

    // 11. Local Player Directional Chevron Arrow rotated to actual 3D world heading!
    const local = racers.find((r) => r.id === localId);
    if (local && local.worldPos && track.worldToMinimap) {
      const mp = track.worldToMinimap(local.worldPos);
      const x = toX(mp);
      const y = toY(mp);
      const angle = getRacerHeadingAngle(local, track);
      const haloPulse = 0.5 + 0.5 * Math.sin(nowSec * 6.5);
      const sz = Math.max(9.5, w * 0.062);

      ctx.save();
      ctx.translate(x, y);

      // Pulsing gold-and-red beacon halo
      ctx.beginPath();
      ctx.arc(0, 0, sz * (1.12 + haloPulse * 0.42), 0, Math.PI * 2);
      ctx.fillStyle = `rgba(250, 204, 21, ${0.32 - haloPulse * 0.14})`;
      ctx.fill();
      ctx.lineWidth = Math.max(1.4, w * 0.01);
      ctx.strokeStyle = `rgba(239, 68, 68, ${0.85 - haloPulse * 0.35})`;
      ctx.stroke();

      // Rotate to world heading (+X tip)
      ctx.rotate(angle);

      // Crisp dark drop shadow under chevron
      ctx.save();
      ctx.translate(0, w * 0.008);
      ctx.beginPath();
      ctx.moveTo(sz * 1.15, 0);
      ctx.lineTo(-sz * 0.85, -sz * 0.82);
      ctx.lineTo(-sz * 0.38, 0);
      ctx.lineTo(-sz * 0.85, sz * 0.82);
      ctx.closePath();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.55)';
      ctx.fill();
      ctx.restore();

      // Bold Mario Kart 8 Gold-Bordered Crimson Directional Chevron
      ctx.beginPath();
      ctx.moveTo(sz * 1.18, 0);
      ctx.lineTo(-sz * 0.86, -sz * 0.84);
      ctx.lineTo(-sz * 0.36, 0);
      ctx.lineTo(-sz * 0.86, sz * 0.84);
      ctx.closePath();
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.lineWidth = Math.max(2, w * 0.014);
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#fef08a';
      ctx.stroke();

      // Specular white highlight along forward edge
      ctx.beginPath();
      ctx.moveTo(sz * 0.9, 0);
      ctx.lineTo(-sz * 0.45, -sz * 0.48);
      ctx.lineTo(-sz * 0.22, 0);
      ctx.closePath();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.fill();

      ctx.restore();
    }
  }

  function renderResults(resultState) {
    hideShow();
    currentScreen = 'results';
    const { trackName, speedClass, racers, localId, isGrandPrix, gpRaceIndex, gpTotals, canAdvance, isRoomHost, newRecord, newBestLap, storyText } = resultState;
    const isLastGpRace = isGrandPrix && gpRaceIndex >= 2;
    const localIdx = racers.findIndex((r) => r.id === localId);
    const localPos = localIdx >= 0 ? localIdx + 1 : racers.length;
    // The winner gloats, and either you or whoever came last makes excuses
    const second = localIdx > 0 ? racers[localIdx] : racers[racers.length - 1];
    const quips = [
      { r: racers[0], line: pickLine(racers[0], 'win'), tag: '1st' },
      { r: second, line: pickLine(second, localIdx > 0 && localPos <= 3 ? 'win' : 'lose'), tag: formatOrdinal(racers.indexOf(second) + 1) },
    ].filter((q) => q.r);
    const rankHero =
      localPos === 1
        ? '🥇 1ST PLACE!'
        : localPos === 2
        ? '🥈 2ND PLACE!'
        : localPos === 3
        ? '🥉 3RD PLACE!'
        : `🏁 ${formatOrdinal(localPos).toUpperCase()} PLACE!`;

    rootEl.innerHTML = `
      <div class="screen-backdrop">
        <div class="panel-card" style="max-width:670px;">
          <div class="title-header">
            <div>
              <div class="brand-badge">${isGrandPrix ? `🏆 Grand Prix (${speedClass}) — Race ${gpRaceIndex + 1} of 3` : `${rankHero} • ${speedClass}`}</div>
              <h2 class="game-title" style="font-size:28px;">${escapeHtml(trackName)}</h2>
              ${storyText ? `<div style="font-size:13px;font-weight:700;color:#fef08a;margin-top:4px;">${escapeHtml(storyText)}</div>` : ''}
              ${
                newRecord || newBestLap
                  ? `<div class="record-banners">
                      ${newRecord ? '<span class="record-banner record-time">🏆 NEW FAMILY TRACK RECORD!</span>' : ''}
                      ${newBestLap ? '<span class="record-banner record-lap">⚡ NEW BEST LAP RECORD!</span>' : ''}
                    </div>`
                  : ''
              }
            </div>
          </div>

          <div class="quip-row">
            ${quips.map(({ r, line, tag }) => `<div class="quip">${driverFace(r)}<span class="say-bubble"><b>${escapeHtml(r.name)} <i>${tag}</i></b>${escapeHtml(line)}</span></div>`).join('')}
          </div>

          <table class="results-table">
            <thead>
              <tr>
                <th>Pos</th>
                <th>Driver</th>
                <th>Time</th>
                <th>Best Lap</th>
                ${isGrandPrix ? '<th>+Pts</th><th>Cup</th>' : ''}
              </tr>
            </thead>
            <tbody>
              ${racers
                .map((r, idx) => {
                  const pos = idx + 1;
                  const ptsEarned = GP_POINTS[idx] || 1;
                  const totalPts = gpTotals?.[r.id] ?? ptsEarned;
                  const posClass = pos <= 3 ? `rank-badge rank-${pos}` : 'rank-badge';
                  return `
                  <tr class="${r.id === localId ? 'is-player' : ''}">
                    <td><span class="${posClass}">${formatOrdinal(pos)}</span></td>
                    <td>
                      <span class="result-face">${driverFace(r)}</span>
                      ${escapeHtml(r.name)}
                    </td>
                    <td>${r.finished && r.finishTime != null ? formatRaceTime(r.finishTime) : (r.classified ? `<span style="color:#94a3b8;">Classified (S${r.lastSector || 1})</span>` : '—')}</td>
                    <td style="color:#93c5fd;">${r.bestLap > 0 ? formatRaceTime(r.bestLap) : '—'}</td>
                    ${isGrandPrix ? `<td style="color:#fde047;">+${ptsEarned}</td><td><strong>${totalPts}</strong></td>` : ''}
                  </tr>
                `;
                })
                .join('')}
            </tbody>
          </table>

          <div class="results-actions">
            ${
              canAdvance
                ? isGrandPrix
                  ? `<button class="btn btn-gold" id="btn-results-next">${isLastGpRace ? '🏆 Prize-giving!' : `➡ Next: ${escapeHtml(TRACK_DEFINITIONS[gpRaceIndex + 1].name)}`}</button>`
                  : `<button class="btn btn-ice" id="${isRoomHost ? 'btn-results-room' : 'btn-results-tracks'}">🗺️ Pick Track</button><button class="btn btn-primary" id="btn-results-rematch">↻ Race Again</button>`
                : `<div class="status-banner" style="margin:0;">Waiting for Host...</div>`
            }
            <button class="btn" id="btn-results-title">🏠 Home</button>
          </div>
        </div>
      </div>
    `;

    rootEl.querySelector('#btn-results-next')?.addEventListener('click', () => handlers.onResultsNext());
    rootEl.querySelector('#btn-results-rematch')?.addEventListener('click', () => handlers.onRestartRace());
    rootEl.querySelector('#btn-results-tracks')?.addEventListener('click', () => handlers.onPickAnotherTrack?.());
    rootEl.querySelector('#btn-results-room')?.addEventListener('click', () => handlers.onBackToRoom?.());
    rootEl.querySelector('#btn-results-title')?.addEventListener('click', () => handlers.onQuitToTitle());
  }

  /** The prize-giving: one big caption at a time, tap to jump to the end. */
  function renderCeremony(onSkip) {
    currentScreen = 'podium';
    rootEl.innerHTML = '<div class="ceremony"><div class="ceremony-text" id="ceremony-text"></div><span class="show-skip">Tap to skip ▸▸</span></div>';
    rootEl.firstElementChild.addEventListener('pointerdown', onSkip);
  }

  function ceremonySay(text, sub = '', big = false) {
    const el = rootEl.querySelector('#ceremony-text');
    if (!el) return;
    el.innerHTML = `<b>${escapeHtml(text)}</b>${sub ? `<span>${escapeHtml(sub)}</span>` : ''}`;
    el.className = 'ceremony-text';
    void el.offsetWidth;
    el.classList.add('pop');
    el.classList.toggle('big', big);
  }

  function renderPodium(topStandings, localId, netRole = 'offline') {
    currentScreen = 'podium';
    const champion = topStandings[0];

    rootEl.innerHTML = `
      <div class="podium-overlay">
        <div class="podium-top-card">
          <div class="brand-badge">🏆 WEST LOTHIAN CUP CHAMPIONS</div>
          <div class="podium-champ-row">
            ${champion ? `<span class="podium-champ-avatar">${driverFace(champion)}</span>` : ''}
            <h2 class="game-title" style="font-size:clamp(24px,calc(4.8 * var(--vw)),38px);margin:0;">
              ${escapeHtml(champion?.name || 'Winner')} Wins the Cup!
            </h2>
          </div>
          ${champion ? `<div class="podium-quote">“${escapeHtml(pickLine(champion, 'win'))}”</div>` : ''}
          <p class="game-subtitle" style="color:#fef08a;font-weight:700;">
            🥇 ${escapeHtml(topStandings[0]?.name || '')} (${topStandings[0]?.cupPoints || 0} pts)
            &nbsp;•&nbsp;
            🥈 ${escapeHtml(topStandings[1]?.name || '')} (${topStandings[1]?.cupPoints || 0} pts)
            &nbsp;•&nbsp;
            🥉 ${escapeHtml(topStandings[2]?.name || '')} (${topStandings[2]?.cupPoints || 0} pts)
          </p>
        </div>

        <div class="award-strip">
          ${[...topStandings]
            .map((r, i) => ({ r, i }))
            .filter(({ r }) => r.award)
            .sort((a, b) => (b.r.id === localId) - (a.r.id === localId))
            .map(({ r, i }) => `
              <div class="award ${r.id === localId ? 'mine' : ''}">
                <span class="award-face">${driverFace(r)}<i>${r.award.icon}</i></span>
                <span><small>${formatOrdinal(i + 1)} ${escapeHtml(r.name)}</small><b>${escapeHtml(r.award.title)}</b>${escapeHtml(r.award.text)}</span>
              </div>`)
            .join('')}
        </div>

        <div class="podium-bottom-bar">
          <div style="font-size:13px;font-weight:700;color:#e0f2fe;">
            ${
              topStandings.slice(0, 3).some((r) => r.id === localId)
                ? '🎉 Merry Christmas! You made the Grand Prix Podium!'
                : '🎄 Great racing! Ready for a festive rematch?'
            }
          </div>
          <div style="display:flex;gap:8px;">
            ${
              netRole === 'host'
                ? '<button class="btn btn-gold" id="btn-podium-room">🎄 Back to Family Room</button>'
                : netRole === 'guest'
                ? '<div class="status-banner" style="margin:0;">Waiting for Host...</div>'
                : '<button class="btn btn-gold" id="btn-podium-gp">🏆 New Grand Prix</button>'
            }
            <button class="btn" id="btn-podium-title">🏠 Title Screen</button>
          </div>
        </div>
      </div>
    `;

    rootEl.querySelector('#btn-podium-gp')?.addEventListener('click', () => handlers.onStartGrandPrix());
    rootEl.querySelector('#btn-podium-room')?.addEventListener('click', () => handlers.onBackToRoom?.());
    rootEl.querySelector('#btn-podium-title')?.addEventListener('click', () => handlers.onQuitToTitle());
  }

  return {
    say,
    renderShow,
    showGrid,
    hideShow,
    slam,
    renderTitle,
    renderLobby,
    renderRaceHUD,
    updateHUD,
    flashBlizzard,
    drawMinimap,
    renderResults,
    renderPodium,
    renderCeremony,
    ceremonySay,
    getCurrentScreen: () => currentScreen,
  };
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
