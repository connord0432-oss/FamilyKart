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
import './menus.css';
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

/** Plain line drawings for buttons, because emoji look different on every phone. */
const ICONS = {
  gear: '<circle cx="12" cy="12" r="3.4"/><path d="M12 2.8v3M12 18.2v3M2.8 12h3M18.2 12h3M5.5 5.5l2.1 2.1M16.4 16.4l2.1 2.1M18.5 5.5l-2.1 2.1M7.6 16.4l-2.1 2.1"/><circle cx="12" cy="12" r="6.6"/>',
  help: '<path d="M8 8.6a4 4 0 1 1 6.2 3.3c-1.5 1-2.2 1.7-2.2 3.3"/><path d="M12 19.6v.1"/>',
  left: '<path d="M14.8 5 8 12l6.8 7"/>',
  right: '<path d="M9.2 5 16 12l-6.8 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  play: '<path d="M8 5.2 18.6 12 8 18.8Z" fill="currentColor"/>',
  pause: '<path d="M8 5.5v13M16 5.5v13"/>',
  restart: '<path d="M5.2 13a7 7 0 1 0 2-6.2L4.6 9.4"/><path d="M4.4 4.6v5h5"/>',
  camera: '<path d="M4 8h4l1.6-2.6h4.8L16 8h4v11H4z"/><circle cx="12" cy="13.2" r="3.2"/>',
  home: '<path d="M4 11.6 12 4.6l8 7"/><path d="M6.4 10.4V19h11.2v-8.6"/>',
  brush: '<path d="M13.5 5.2 18.8 10.5 9.8 19.5 4.5 19.5 4.5 14.2Z"/><path d="M11.2 7.5 16.5 12.8"/>',
  faces: '<circle cx="8" cy="8.5" r="3.2"/><circle cx="16" cy="8.5" r="3.2"/><path d="M2.8 18.5c.6-3 2.6-4.5 5.2-4.5s4.6 1.5 5.2 4.5M14.5 14.1c3.5-.6 6 1 6.7 4.4"/>',
  map: '<path d="M3.5 6.5 9 4.5l6 2 5.5-2v13L15 19.5l-6-2-5.5 2Z"/><path d="M9 4.5v13M15 6.5v13"/>',
};
function icon(name) {
  return `<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
}

/** The loading screen in index.html already has the logo drawn, so borrow it. */
const LOGO = document.querySelector('#splash .logo')?.outerHTML.replaceAll('lg-', 'lh-') || '<h1>West Lothian Cup</h1>';
const logo = () => LOGO;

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

function setStyle(el, key, value) {
  if (el.style[key] !== value) el.style[key] = value;
}

/** Runs a one-shot animation class again from the start. */
function replay(el, cls, others = [cls]) {
  el.classList.remove(...others);
  requestAnimationFrame(() => el.classList.add(cls));
}

/** Drift charge at which each boost begins and ends. */
const DRIFT_STEPS = [0, PHYSICS.TIER1_TIME, PHYSICS.TIER2_TIME, PHYSICS.TIER3_TIME];

/** What coach.js can ask for, in as few words as possible. */
const TIPS = {
  touch: {
    steer: 'Slide your thumb here',
    drift: 'Hold DRIFT and turn',
    release: 'Let go now!',
    item: 'Tap to use it!',
  },
  keys: {
    steer: 'Arrow keys to drive',
    drift: 'Hold SHIFT and turn',
    release: 'Let go of SHIFT now!',
    item: 'Press SPACE to use it!',
  },
};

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
  let blizzardTimer = 0;
  let poppedRank = 0;
  let rankSince = 0;
  let aroundUntil = 0;
  let aroundX = 0;
  let aroundY = 0;
  let lastDrifting = false;
  let lastTier = 0;
  let driftShown = [0, 0, 0];
  let lastTip = '';
  let lastThreat = '';
  let hasTouch = false;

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

  /** People need telling to turn the phone, but not every single race. */
  function turnHint() {
    if (!viewport.isSideways()) return false;
    try {
      const told = Number(localStorage.getItem('wlc_turned')) || 0;
      localStorage.setItem('wlc_turned', String(told + 1));
      return told < 4;
    } catch (_) {
      return true;
    }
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
      ${turnHint() ? '<div class="turn-hint"><i></i><b>Turn your phone</b></div>' : ''}
      ${canSkip ? '<span class="show-skip">Tap to skip</span>' : ''}`;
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

  let openModal = '';
  let cover = null;
  let dressing = false; // the racer screen has two halves: who you are, and what you are wearing
  let menuKey = '';
  let lastTitle = null;

  function renderTitle(state) {
    currentScreen = 'title';
    lastTitle = state;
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
      pendingMode = 'single',
      showHelpModal = false,
      showOptionsModal = false,
      showPostcardsModal = false,
      postcards = {},
      rosterId = 'karen',
      showcaseLine = '',
      isTouchDevice = false,
    } = state;
    const me = castOf(profile);
    const touch = isTouchDevice || LIGHT;
    const isGp = pendingMode === 'gp';
    const picked = TRACK_DEFINITIONS.find((t) => t.id === selectedTrackId) || TRACK_DEFINITIONS[0];
    if (menuStep !== 'driver') dressing = false;

    let page = '';
    if (menuStep === 'home') {
      page = `
        <div class="home-top">
          <button class="round-btn" id="btn-open-options" aria-label="Settings">${icon('gear')}</button>
          <div class="home-logo">${logo()}</div>
          <button class="round-btn" id="btn-open-help" aria-label="How to play">${icon('help')}</button>
        </div>

        <div class="home-racer">
          <div class="home-stage">
            <button class="round-btn" id="btn-racer-prev" aria-label="Previous racer">${icon('left')}</button>
            ${showcaseLine ? `<span class="say-bubble home-say">${escapeHtml(showcaseLine)}</span>` : ''}
            <button class="round-btn" id="btn-racer-next" aria-label="Next racer">${icon('right')}</button>
          </div>
          <button class="nameplate" id="btn-change-racer" style="--kart:${profile.color}">
            <span class="nameplate-face">${driverFace(profile)}</span>
            <span class="nameplate-text"><b>${escapeHtml(profile.name)}</b><small>${me.kartName}</small></span>
            <span class="nameplate-cta">${icon('brush')}</span>
          </button>
        </div>

        <div class="home-go">
          <button class="big-btn is-go" id="btn-mode-go">
            <span class="go-photo">${makeTrackThumbSvg(picked.id)}</span>
            <span class="big-btn-text"><strong>RACE!</strong><small>${escapeHtml(picked.name)}</small></span>
            <span class="go-play">${icon('play')}</span>
          </button>
          <button class="big-btn is-family" id="btn-mode-lobby">
            <span class="big-btn-icon">${makeModeIconSvg('lobby')}</span>
            <span class="big-btn-text"><strong>PLAY TOGETHER</strong><small>Everyone on their own phone</small></span>
          </button>
          <div class="go-row">
            <button class="big-btn is-small is-cup" id="btn-mode-gp">
              <span class="big-btn-icon">${makeModeIconSvg('gp')}</span>
              <span class="big-btn-text"><strong>CUP</strong><small>${TRACK_DEFINITIONS.length} races</small></span>
            </button>
            <button class="big-btn is-small is-maps" id="btn-mode-single">
              <span class="big-btn-icon">${makeModeIconSvg('single')}</span>
              <span class="big-btn-text"><strong>MAPS</strong><small>Pick one</small></span>
            </button>
          </div>
        </div>`;
    } else if (menuStep === 'driver') {
      page = `
        <div class="sheet racer-sheet">
          <div class="sheet-head">
            <button class="round-btn" id="btn-menu-back" aria-label="Back">${icon('left')}</button>
            <h2>${dressing ? 'Dress up!' : 'Pick one!'}</h2>
            <button class="pill-btn" id="btn-dress">${dressing ? `${icon('faces')}<span>Racers</span>` : `${icon('brush')}<span>Dress up</span>`}</button>
          </div>
          ${
            dressing
              ? `
          <div class="dress">
            <label class="name-row"><span>Name</span>
              <input id="custom-name-input" class="text-input" type="text" inputmode="text" autocomplete="off" autocorrect="off" spellcheck="false" maxlength="12" placeholder="Your name" value="${escapeHtml(profile.name)}" />
            </label>
            <div class="hat-row">
              ${HAT_OPTIONS.map(
                (h) => `
                <button class="hat-btn ${(profile.hat || 'own') === h.id ? 'active' : ''}" data-hat="${h.id}">
                  ${h.id === 'own' ? `<img class="hat-icon-svg hat-own" src="${portrait({ ...profile, hat: 'own' })}" alt="">` : makeHatIconSvg(h.id, profile.color)}
                  <span>${h.label}</span>
                </button>`
              ).join('')}
            </div>
            <div class="swatches" id="color-swatches">
              ${KART_COLORS.map((c) => `<button class="swatch ${profile.color === c.hex ? 'active' : ''}" data-color="${c.hex}" aria-label="${c.name}" style="--c:${c.hex}"><i></i></button>`).join('')}
            </div>
          </div>`
              : `
          <div class="driver-grid" id="roster-grid">
            ${CAST.map(
              (m) => `
              <button class="driver-card ${profile.rosterId === m.id ? 'active' : ''}" data-roster="${m.id}">
                <img class="driver-kart" src="${portrait(profile.rosterId === m.id ? profile : lookOf(m), 'kart')}" alt="" draggable="false">
                <span class="driver-name">${m.name}</span>
              </button>`
            ).join('')}
          </div>
          <div class="cast-bio" style="--kart:${profile.color}"><b>${me.kartName}</b><span>${me.bio}</span></div>`
          }
          <button class="big-btn is-go is-plain" id="btn-menu-next"><strong>${dressing ? 'LOOKING GOOD!' : "THAT'S ME!"}</strong></button>
        </div>`;
    } else {
      const speeds = [
        ['100cc', '🐢', 'Easy'],
        ['150cc', '🏎️', 'Normal'],
        ['200cc', '🚀', 'Fast'],
      ];
      const modes = [
        ['single', 'Race'],
        ['timetrial', 'Time trial'],
        ['practice', 'Practice'],
      ];
      page = `
        <div class="sheet map-sheet ${isGp ? 'is-cup' : ''}">
          <div class="sheet-head">
            <button class="round-btn" id="btn-menu-back" aria-label="Back">${icon('left')}</button>
            <h2>${isGp ? `${TRACK_DEFINITIONS.length}-race cup` : 'Tap a map!'}</h2>
          </div>
          <div class="seg speed-seg">
            ${speeds.map(([cc, emoji, label]) => `<button class="${speedClass === cc ? 'active' : ''}" data-cc="${cc}"><i>${emoji}</i>${label}</button>`).join('')}
          </div>
          <div class="map-grid" id="track-grid">
            ${TRACK_DEFINITIONS.map((t, idx) => {
              const rec = records?.[`${t.id}_${speedClass}`];
              const tag = isGp ? 'div' : 'button';
              return `
              <${tag} class="map-card" ${isGp ? '' : `data-track="${t.id}" ${t.id === picked.id ? 'id="btn-launch-race"' : ''}`}>
                ${makeTrackThumbSvg(t.id)}
                ${isGp ? `<span class="map-num">${idx + 1}</span>` : `<span class="map-play">${icon('play')}</span>`}
                <span class="map-name"><b>${escapeHtml(t.name)}</b><small>${rec?.bestTime > 0 ? `🏆 ${escapeHtml(rec.bestTimeDriver || 'Family')} ${formatRaceTime(rec.bestTime)}` : `<i class="stars">${t.difficulty}</i>`}</small></span>
              </${tag}>`;
            }).join('')}
          </div>
          ${
            isGp
              ? '<button class="big-btn is-cup is-plain" id="btn-launch-race"><strong>START THE CUP!</strong></button>'
              : `<div class="seg mode-seg">${modes.map(([id, label]) => `<button class="${pendingMode === id ? 'active' : ''}" data-mode="${id}">${label}</button>`).join('')}</div>`
          }
        </div>`;
    }

    let modal = '';
    if (showHelpModal) modal = helpMarkup(touch);
    else if (showOptionsModal) {
      const canFullscreen = Boolean(document.documentElement?.requestFullscreen);
      const row = (id, label, on) => `<button class="opt-row ${on ? 'on' : ''}" id="${id}" role="switch" aria-checked="${Boolean(on)}"><span>${label}</span><i class="switch"></i></button>`;
      modal = `
        <div class="modal-overlay" id="options-modal">
          <div class="sheet modal-card">
            <div class="sheet-head"><h2>Settings</h2><button class="round-btn" id="btn-close-options" aria-label="Close">${icon('close')}</button></div>
            <div class="options-list">
              ${row('opt-smart-steer', 'Steering help', smartSteer)}
              ${row('opt-auto-accel', 'Drives by itself', autoAccel)}
              ${row('opt-music', 'Music', musicEnabled)}
              ${row('opt-sfx', 'Sound', !muted)}
              ${viewport.canTurn() ? row('opt-turn', 'Sideways races', !viewport.prefersUpright()) : ''}
              ${canFullscreen ? row('btn-fullscreen', 'Full screen', document.fullscreenElement) : ''}
              <button class="opt-row" id="btn-open-postcards"><span>Postcards</span>${icon('right')}</button>
              <button class="opt-row" id="btn-reset-lessons"><span>Show the tips again</span>${icon('restart')}</button>
              <button class="opt-row opt-danger" id="btn-reset-records" data-armed="0"><span id="reset-rec-lbl">Wipe best times</span>${icon('close')}</button>
            </div>
          </div>
        </div>`;
    } else if (showPostcardsModal) {
      const cards = postcards?.[rosterId] || {};
      const card = (got, art, title, text) => `<div class="help-tile ${got ? '' : 'is-locked'}"><div class="help-emoji">${got ? art : '🔒'}</div><strong>${escapeHtml(title)}</strong><small>${text}</small></div>`;
      modal = `
        <div class="modal-overlay" id="postcards-modal">
          <div class="sheet modal-card">
            <div class="sheet-head"><h2>Postcards</h2><button class="round-btn" id="btn-close-postcards" aria-label="Close">${icon('close')}</button></div>
            <div class="help-grid is-postcards">
              ${TRACK_DEFINITIONS.map((t) => {
                const info = cards[t.id] || {};
                return card(info.completed, info.lanternFoil ? '🌟' : '🎄', t.shortName, info.lanternFoil ? 'Gold stars!' : info.completed ? 'Light 3 star gates for gold' : 'Finish this race');
              }).join('')}
              ${card(cards.cupWinner, '🏆', 'Podium', cards.cupWinner ? 'Cup champion!' : 'Win a cup')}
              ${card(cards.scarfUnlocked, '🧣', 'Scarf', cards.scarfUnlocked ? 'Clean lap!' : 'Do a lap without falling off')}
            </div>
          </div>
        </div>`;
    }

    // Only slide things in when the page changes, not every time a button on it is tapped
    const key = `${menuStep}${dressing}`;
    const modalKey = modal ? modal.slice(0, 80) : '';
    const enter = key !== menuKey;
    menuKey = key;
    rootEl.innerHTML = `<div class="menu page-${menuStep} ${enter ? 'enter' : ''} ${modalKey && modalKey !== openModal ? 'modal-enter' : ''}">${page}${modal}</div>`;
    openModal = modalKey;

    const on = (sel, fn) => rootEl.querySelector(sel)?.addEventListener('click', fn);
    const each = (sel, fn) => rootEl.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => fn(b)));
    const again = () => lastTitle && renderTitle(lastTitle);

    // Home
    const step = (by) => {
      const at = CAST.findIndex((m) => m.id === profile.rosterId);
      handlers.onSelectRoster(CAST[(at + by + CAST.length) % CAST.length].id);
    };
    on('#btn-racer-prev', () => step(-1));
    on('#btn-racer-next', () => step(1));
    on('#btn-change-racer', () => handlers.onOpenDriverPicker?.(false));
    on('#btn-mode-go', () => handlers.onChooseMode('go'));
    on('#btn-mode-gp', () => handlers.onChooseMode('gp'));
    on('#btn-mode-single', () => handlers.onChooseMode('single'));
    on('#btn-mode-lobby', () => handlers.onChooseMode('lobby'));

    // Racer
    on('#btn-dress', () => {
      dressing = !dressing;
      again();
    });
    on('#btn-menu-back', () => {
      if (!dressing) return handlers.onMenuBack();
      dressing = false;
      again();
    });
    on('#btn-menu-next', () => handlers.onMenuNext());
    each('[data-roster]', (b) => handlers.onSelectRoster(b.dataset.roster));
    each('[data-hat]', (b) => handlers.onSelectHat(b.dataset.hat));
    each('[data-color]', (b) => handlers.onSelectColor(b.dataset.color));
    rootEl.querySelector('#custom-name-input')?.addEventListener('input', (e) => handlers.onCustomName(e.target.value));

    // Maps
    each('[data-cc]', (b) => handlers.onSelectSpeedClass(b.dataset.cc));
    each('[data-mode]', (b) => handlers.onChooseMode(b.dataset.mode));
    each('[data-track]', (b) => (b.id === 'btn-launch-race' ? handlers.onLaunchFromSetup() : handlers.onSelectTrack(b.dataset.track)));
    if (isGp) on('#btn-launch-race', () => handlers.onLaunchFromSetup());

    // Settings, help and postcards
    on('#btn-open-help', () => handlers.onToggleHelpModal(true));
    on('#btn-close-help', () => handlers.onToggleHelpModal(false));
    on('#btn-open-options', () => handlers.onToggleOptionsModal(true));
    on('#btn-close-options', () => handlers.onToggleOptionsModal(false));
    on('#btn-open-postcards', () => {
      handlers.onToggleOptionsModal(false);
      handlers.onTogglePostcardsModal(true);
    });
    on('#btn-close-postcards', () => handlers.onTogglePostcardsModal(false));
    for (const [id, close] of [['help-modal', 'onToggleHelpModal'], ['options-modal', 'onToggleOptionsModal'], ['postcards-modal', 'onTogglePostcardsModal']]) {
      on(`#${id}`, (e) => e.target.id === id && handlers[close](false));
    }
    on('#opt-smart-steer', () => handlers.onToggleSmartSteer(!smartSteer));
    on('#opt-auto-accel', () => handlers.onToggleAutoAccel(!autoAccel));
    on('#opt-music', () => handlers.onToggleMusic());
    on('#opt-sfx', () => handlers.onToggleMute());
    on('#opt-turn', () => {
      viewport.setUpright(!viewport.prefersUpright());
      again();
    });
    on('#btn-fullscreen', () => handlers.onToggleFullscreen());
    on('#btn-reset-lessons', (e) => {
      handlers.onResetLessons();
      e.currentTarget.classList.add('on');
      e.currentTarget.firstElementChild.textContent = 'Tips are back!';
    });
    on('#btn-reset-records', (e) => {
      const btn = e.currentTarget;
      if (btn.dataset.armed === '1') return handlers.onResetRecords();
      btn.dataset.armed = '1';
      btn.classList.add('armed');
      btn.firstElementChild.textContent = 'Sure? Tap again';
      setTimeout(() => {
        btn.dataset.armed = '0';
        btn.classList.remove('armed');
        btn.firstElementChild.textContent = 'Wipe best times';
      }, 3000);
    });
  }

  /** Four moving pictures of the controls, so nobody has to read to get going. */
  function helpMarkup(touch) {
    const tiles = touch
      ? [
          ['<div class="demo demo-steer"><i></i></div>', 'Steer', 'Left thumb, anywhere. You drive by yourself.'],
          ['<div class="demo demo-drift"><i>DRIFT</i></div>', 'Drift', 'Hold it, turn, then let go for a boost.'],
          [`<div class="demo demo-item"><i>${renderItemSvg('snowball', 'hlp')}</i></div>`, 'Item', 'Drive through a present, then tap ITEM.'],
          ['<div class="demo demo-jump"><i>🏎️</i></div>', 'Stunt', 'Tap DRIFT as you leave a ramp.'],
        ]
      : [
          ['<div class="demo"><kbd>←</kbd><kbd>→</kbd></div>', 'Steer', 'Arrow keys or A and D. Hold ↑ to go.'],
          ['<div class="demo"><kbd>Shift</kbd></div>', 'Drift', 'Hold it, turn, then let go for a boost.'],
          ['<div class="demo"><kbd>Space</kbd></div>', 'Item', 'Drive through a present, then press it.'],
          ['<div class="demo demo-jump"><i>🏎️</i></div>', 'Stunt', 'Press Shift as you leave a ramp.'],
        ];
    return `
      <div class="modal-overlay" id="help-modal">
        <div class="sheet modal-card">
          <div class="sheet-head"><h2>How to play</h2></div>
          <div class="help-grid">
            ${tiles.map(([art, title, text]) => `<div class="help-tile">${art}<strong>${title}</strong><small>${text}</small></div>`).join('')}
          </div>
          <button class="big-btn is-go is-plain" id="btn-close-help"><strong>GOT IT!</strong></button>
        </div>
      </div>`;
  }

  /** The picture of a map, up the moment it is chosen, while the phone builds the real thing. */
  function showCover(trackId) {
    const t = TRACK_DEFINITIONS.find((d) => d.id === trackId) || TRACK_DEFINITIONS[0];
    cover?.remove();
    cover = document.createElement('div');
    cover.className = 'cover';
    cover.innerHTML = `
      ${makeTrackThumbSvg(t.id)}
      <div class="show-title"><span class="show-tag">Get ready!</span><b>${escapeHtml(t.name)}</b><span class="show-line">${escapeHtml(t.subtitle)}</span></div>
      <i class="cover-wheel"></i>`;
    rootEl.parentElement.appendChild(cover);
  }

  function hideCover() {
    const old = cover;
    cover = null;
    if (!old) return;
    old.classList.add('gone');
    setTimeout(() => old.remove(), 400);
  }

  /** The loading screen in index.html has done its job. */
  function liftSplash() {
    const el = document.getElementById('splash');
    if (!el) return;
    el.classList.add('gone');
    setTimeout(() => el.remove(), 400);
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
      <div class="menu page-lobby">
        <div class="sheet lobby-sheet ${isConnected && players?.length ? `is-${role}` : ''}">
          <div class="sheet-head">
            <button class="round-btn" id="btn-lobby-back" aria-label="Back">${icon('left')}</button>
            <h2>Family room</h2>
          </div>

          ${
            !isConnected && profile
              ? `<button class="nameplate" id="btn-lobby-change-racer" style="--kart:${profile.color}">
                  <span class="nameplate-face">${driverFace(profile)}</span>
                  <span class="nameplate-text"><b>${escapeHtml(profile.name)}</b><small>${castOf(profile).kartName}</small></span>
                  <span class="nameplate-cta">${icon('brush')}</span>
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
              <button class="big-btn is-go" id="btn-host-room">
                <span class="big-btn-icon">${makeModeIconSvg('lobby')}</span>
                <span class="big-btn-text"><strong>START A ROOM</strong><small>Then send everyone the link</small></span>
              </button>
              <div class="lobby-action-card">
                <div class="section-label">Got a code?</div>
                <input id="join-code-input" class="text-input lobby-code-input" type="text" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="4" placeholder="CODE" value="${escapeHtml(prefillCode || '')}" />
                <button class="btn btn-ice" id="btn-join-room">Join</button>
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
                <div class="section-label">Room code</div>
                <div class="room-code-value" id="room-code-display">${roomCode}</div>
              </div>
              <div class="room-buttons">
                <button class="btn btn-gold ${role === 'host' ? '' : 'btn-sm'}" id="btn-copy-invite">🔗 Send Invite Link</button>
                <button class="btn btn-sm" id="btn-leave-room">Leave</button>
              </div>
            </div>

            <div class="section-label">${players.length === 1 ? 'Just you so far' : `${players.length} people in`}${aiFillCount ? ` • computer racers fill the other ${aiFillCount}` : ''}</div>
            <div class="lobby-players">
              ${players
                .map(
                  (p, i) => `
                <div class="lobby-slot ${p.id === localId ? 'me' : ''} ${p.away ? 'is-away' : ''}" ${p.id === localId ? 'id="btn-lobby-change-racer" role="button" tabindex="0"' : ''}>
                  <span class="lobby-avatar">${driverFace(p)}</span>
                  <span class="lobby-name">${escapeHtml(p.name)}</span>
                  ${p.away ? '<span class="host-tag away-tag">AWAY</span>' : p.id === localId ? '<span class="host-tag swap-tag">SWAP</span>' : p.isHost ? '<span class="host-tag">HOST</span>' : ''}
                </div>
              `
                )
                .join('')}
            </div>

            ${
              role === 'host'
                ? `
              <div class="lobby-tracks">
                ${TRACK_DEFINITIONS.map(
                  (t) => `
                  <button class="map-card ${trackId === t.id ? 'active' : ''}" data-lobby-track="${t.id}">
                    ${makeTrackThumbSvg(t.id)}
                    <span class="map-name"><b>${t.shortName}</b></span>
                  </button>
                `
                ).join('')}
              </div>
              <div class="results-actions">
                <button class="big-btn is-go is-plain" id="btn-lobby-start-single"><strong>START!</strong></button>
                <button class="big-btn is-cup is-plain" id="btn-lobby-start-gp"><strong>3-RACE CUP</strong></button>
              </div>
            `
                : `
              <div class="invite-card"><b>🎉 You're in!</b><span>${escapeHtml(players.find((p) => p.isHost)?.name || 'The host')} will start the race. <span class="turn-line">Turn your phone sideways and get comfy.</span></span></div>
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
    lastPlayerRank = 0;
    poppedRank = 0;
    aroundUntil = 0;
    aroundX = 0;
    aroundY = 0;
    lastDrifting = false;
    lastTier = 0;
    driftShown = [0, 0, 0];
    lastTip = '';
    lastThreat = '';
    minimapCssW = 0;
    minimapCourse = null;
    minimapDrawnAt = 0;

    const { trackName, totalLaps, speedClass, smartSteer, muted, musicEnabled, autoAccel, showTouchControls, input, netRole = 'offline', solo = false } =
      config;
    const online = netRole !== 'offline';
    hasTouch = Boolean(showTouchControls);

    rootEl.innerHTML = `
      <div id="item-screen-fx" class="item-screen-fx" aria-hidden="true"></div>
      <div class="hud-layer ${solo ? 'is-solo' : ''}">
        <div class="hud-top-row">
          <div class="hud-left-cluster">
            <div class="hud-status-card">
              <div class="hud-pos" id="hud-pos" data-rank="1"><span class="pos-num">1</span><sup class="pos-suf">st</sup></div>
              <div class="hud-chips">
                <span class="hud-chip hud-lap" id="hud-lap">LAP 1/${totalLaps}</span>
                <span class="hud-chip hud-coins" id="hud-coins"><i class="coin"></i><b id="hud-coin-count">0</b></span>
                <span class="hud-chip hud-timer" id="hud-timer">0:00.0</span>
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
          </div>

          <div class="hud-right-cluster">
            <div class="hud-tools">
              <button class="hud-tool-btn" id="hud-lookback-btn" title="Look Behind (Hold / C)">👀</button>
              <button class="hud-tool-btn ${smartSteer ? 'smart-active' : ''}" id="hud-smart-btn" title="Smart Steering">📡</button>
              <button class="hud-tool-btn ${autoAccel ? 'active' : ''}" id="hud-auto-btn" title="Auto-Accelerate">A</button>
              <button class="hud-tool-btn ${musicEnabled ? 'active' : ''}" id="hud-music-btn" title="Toggle Music">🎵</button>
              <button class="hud-tool-btn" id="hud-mute-btn" title="Toggle Sound">${muted ? '🔇' : '🔊'}</button>
              <button class="hud-tool-btn hud-pause" id="hud-pause-btn" aria-label="Pause">${icon('pause')}</button>
            </div>
            <div class="minimap-card">
              <canvas id="minimap-canvas" width="220" height="220"></canvas>
            </div>
          </div>
        </div>

        <div class="hud-danger hidden" id="hud-danger"></div>
        <div class="hud-low">
          <div class="warning-pill hidden" id="hud-warning"></div>
          <div class="action-toast hidden" id="action-toast"></div>
        </div>
        <div class="wrong-way-pill hidden" id="hud-wrong-way">${icon('restart')} WRONG WAY!</div>

        <!-- Rides along with the player's kart, where their eyes already are -->
        <div class="hud-around" id="hud-around">
          <div class="drift-meter" id="drift-meter-bg" data-tier="0"><i><b></b></i><i><b></b></i><i><b></b></i></div>
          <div class="rank-pop" id="hud-rank-pop"></div>
          <div class="item-pop" id="hud-item-pop"></div>
        </div>

        <div class="hud-tip" id="hud-tip"></div>

        <div class="center-banner hidden" id="center-banner">
          <div class="banner-big" id="banner-big">3</div>
          <div class="banner-sub" id="banner-sub"></div>
          <div class="rocket-rev-wrap hidden" id="rocket-rev-wrap">
            <div class="rocket-rev-fill" id="rocket-rev-fill"></div>
          </div>
        </div>

        <div class="speed-cluster">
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

      <div class="menu page-pause hidden" id="pause-overlay">
        <div class="sheet pause-card">
          <div class="sheet-head"><h2>${online ? 'Menu' : 'Paused'}</h2>${online ? '<span class="pause-note">The race is still on!</span>' : ''}</div>
          <button class="big-btn is-go is-plain" id="btn-resume"><strong>KEEP RACING!</strong></button>
          <div class="pause-row">
            ${netRole === 'guest' ? '' : `<button class="pill-btn" id="btn-restart">${icon('restart')}<span>Start again</span></button>`}
            <button class="pill-btn" id="btn-quit-title">${icon('home')}<span>Home</span></button>
          </div>
          <div class="options-list">
            ${[
              ['btn-pause-smart', 'Steering help'],
              ['btn-pause-auto', 'Drives by itself'],
              ['btn-pause-music', 'Music'],
              ['btn-pause-mute', 'Sound'],
              ...(viewport.canTurn() ? [['btn-pause-turn', 'Sideways races']] : []),
            ]
              .map(([id, label]) => `<button class="opt-row" id="${id}" role="switch"><span>${label}</span><i class="switch"></i></button>`)
              .join('')}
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
      coinCount: rootEl.querySelector('#hud-coin-count'),
      danger: rootEl.querySelector('#hud-danger'),
      around: rootEl.querySelector('#hud-around'),
      drift: rootEl.querySelector('#drift-meter-bg'),
      driftFills: [...rootEl.querySelectorAll('#drift-meter-bg b')],
      rankPop: rootEl.querySelector('#hud-rank-pop'),
      itemPop: rootEl.querySelector('#hud-item-pop'),
      tip: rootEl.querySelector('#hud-tip'),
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
      layer: rootEl.querySelector('.hud-layer'),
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

    const now = performance.now();

    // Place, top left, and a pop beside the kart once a change has stuck for a moment
    const rank = player.rank || 1;
    if (hudEls.pos && rank !== lastPlayerRank) {
      const parts = formatOrdinalParts(rank);
      hudEls.pos.dataset.rank = String(Math.min(rank, 4));
      hudEls.pos.innerHTML = `<span class="pos-num">${parts.num}</span><sup class="pos-suf">${parts.suffix}</sup>`;
      if (lastPlayerRank > 0 && !state?.isIntro) replay(hudEls.pos, rank < lastPlayerRank ? 'pos-up' : 'pos-down', ['pos-up', 'pos-down']);
      lastPlayerRank = rank;
      rankSince = now;
    }
    if (rank !== poppedRank && now - rankSince > 350) {
      if (poppedRank > 0 && state?.raceTime > 3 && !player.finished) {
        hudEls.rankPop.textContent = `${rank < poppedRank ? '▲' : '▼'} ${formatOrdinal(rank)}`;
        replay(hudEls.rankPop, rank < poppedRank ? 'go-up' : 'go-down', ['go-up', 'go-down']);
        aroundUntil = now + 1400;
      }
      poppedRank = rank;
    }

    if (hudEls.timer) {
      const tSec = Math.max(0, state?.raceTime || 0);
      const mins = Math.floor(tSec / 60);
      const rem = tSec - mins * 60;
      setText(hudEls.timer, `${mins}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`);
    }

    if (hudEls.lap) {
      const last = player.lap >= track.laps;
      setText(hudEls.lap, last && track.laps > 1 ? 'FINAL LAP' : `LAP ${player.lap}/${track.laps}`);
      setData(hudEls.lap, 'last', last ? '1' : '');
    }

    if (hudEls.coins) {
      const c = player.coins || 0;
      setText(hudEls.coinCount, String(c));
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

    // Drift charge: three bars under the kart, one for each size of boost
    const drifting = Boolean(player.drifting) && !(player.spinTimer > 0);
    if (drifting !== lastDrifting) {
      lastDrifting = drifting;
      hudEls.drift.classList.toggle('visible', drifting);
      if (!drifting && lastTier) aroundUntil = now + 300;
    }
    if (drifting) {
      const tier = player.driftTier || 0;
      if (tier !== lastTier) {
        lastTier = tier;
        setData(hudEls.drift, 'tier', String(tier));
        if (tier) replay(hudEls.drift, 'tier-up');
      }
      for (let i = 0; i < 3; i++) {
        const from = DRIFT_STEPS[i];
        const full = Math.round(20 * Math.min(1, Math.max(0, (player.driftCharge - from) / (DRIFT_STEPS[i + 1] - from))));
        if (full === driftShown[i]) continue;
        driftShown[i] = full;
        hudEls.driftFills[i].style.transform = `scaleX(${full / 20})`;
      }
    } else if (lastTier) {
      lastTier = 0;
      setData(hudEls.drift, 'tier', '0');
    }

    // The things around the kart follow it, but only while there is something to see
    if (state?.kartAt && (drifting || now < aroundUntil)) {
      const x = Math.round((0.5 + 0.5 * Math.max(-0.3, Math.min(0.12, state.kartAt.x))) * viewport.width()); // clear of the buttons
      const y = Math.round((0.5 - 0.5 * Math.max(-0.45, Math.min(0.2, state.kartAt.y))) * viewport.height());
      if (Math.abs(x - aroundX) > 1 || Math.abs(y - aroundY) > 1) {
        aroundX = x;
        aroundY = y;
        hudEls.around.style.transform = `translate(${x}px, ${y}px)`;
      }
    }

    if (hudEls.tip && (state.tip || '') !== lastTip) {
      lastTip = state.tip || '';
      setData(hudEls.touch, 'tip', lastTip); // rings the button the tip is about
      setData(hudEls.tip, 'at', lastTip);
      if (lastTip) {
        hudEls.tip.textContent = TIPS[hasTouch ? 'touch' : 'keys'][lastTip];
        replay(hudEls.tip, 'show');
      } else hudEls.tip.classList.remove('show');
    }
    // During the countdown the button to hold glows when it is time to hold it
    setData(hudEls.touch, 'rev', state.isIntro && !lastTip && (state.bannerText === '2' || state.bannerText === '1') ? '1' : '');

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
          hudEls.itemPop.innerHTML = `${renderItemSvg(activeItem, 'pop')}<b>${escapeHtml(it?.name || '')}</b>`;
          replay(hudEls.itemPop, 'show');
          aroundUntil = now + 1500;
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

    // Something is coming up behind: red glow along the bottom edge, and what it is
    const threat = player.finished ? '' : player.incomingWarning || '';
    if (hudEls.warning && threat !== lastThreat) {
      lastThreat = threat;
      if (threat) hudEls.warning.innerHTML = `${renderItemSvg(threat, 'wrn')}<b>${threat === 'blueshell' ? 'LAST ORDERS BELL!' : 'SNOWBALL BEHIND!'}</b>`;
      hudEls.warning.classList.toggle('hidden', !threat);
      hudEls.danger.classList.toggle('hidden', !threat);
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
          // Only the countdown and the finish get the middle of the screen. Laps go in the sky.
          setData(hudEls.banner, 'kind', state.isIntro || state.bannerText === 'GO!' ? 'count' : player.finished ? 'finish' : 'lap');
          hudEls.bannerBig.style.animation = 'none';
          void hudEls.bannerBig.offsetWidth;
          hudEls.bannerBig.style.animation = '';
        }
        if (hudEls.revWrap && hudEls.revFill) {
          const showRev = state.isIntro;
          hudEls.revWrap.classList.toggle('hidden', !showRev);
          if (showRev) {
            setStyle(hudEls.revFill, 'transform', `scaleX(${Math.round(Math.min(1, player.rocketRev || 0) * 40) / 40})`);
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
      const flip = (el, on) => el && el.classList.toggle('on', Boolean(on));
      flip(hudEls.pauseAutoBtn, state.autoAccel);
      flip(hudEls.pauseSmartBtn, state.smartSteer);
      flip(hudEls.pauseMusicBtn, state.musicEnabled);
      flip(hudEls.pauseMuteBtn, !state.muted);
      flip(hudEls.pauseTurnBtn, !viewport.prefersUpright());
    }
    if (hudEls.touchGasBtn) hudEls.touchGasBtn.classList.toggle('hidden', Boolean(state.autoAccel));
    hudEls.layer?.classList.toggle('done', Boolean(player.finished));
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
    const { trackName, racers, localId, isGrandPrix, gpRaceIndex, gpTotals, canAdvance, isRoomHost, newRecord, newBestLap, storyText, hostName } = resultState;
    const isLastGpRace = isGrandPrix && gpRaceIndex >= TRACK_DEFINITIONS.length - 1;
    const localIdx = racers.findIndex((r) => r.id === localId);
    const localPos = localIdx >= 0 ? localIdx + 1 : racers.length;
    const me = racers[localIdx];
    // You get the last word, unless somebody else won
    const quips = [racers[0], me].filter((r, i, all) => r && all.indexOf(r) === i);
    const place = formatOrdinalParts(localPos);
    const total = (r) => gpTotals?.[r.id] ?? 0;
    const cupLeader = isGrandPrix ? Math.max(...racers.map(total)) : 0;
    const extra = [
      newRecord ? '🏆 New record!' : '',
      newBestLap ? '⚡ Best lap ever!' : '',
      storyText ? escapeHtml(storyText) : '',
    ].filter(Boolean).slice(0, 2);

    const next = isLastGpRace ? 'PRIZE-GIVING!' : isGrandPrix ? `NEXT: ${escapeHtml(TRACK_DEFINITIONS[gpRaceIndex + 1].shortName).toUpperCase()}` : '';
    const buttons = !canAdvance
      ? `<div class="status-banner">${escapeHtml(hostName || 'The host')} picks what is next...</div>`
      : isGrandPrix
      ? `<button class="big-btn is-cup is-plain" id="btn-results-next"><strong>${next}</strong></button>`
      : isRoomHost
      ? `<button class="big-btn is-go is-plain" id="btn-results-room"><strong>PICK NEXT RACE</strong></button>
         <button class="pill-btn is-stack" id="btn-results-rematch">${icon('restart')}<span>Again</span></button>`
      : `<button class="big-btn is-go is-plain" id="btn-results-nextmap"><strong>NEXT MAP</strong></button>
         <button class="pill-btn is-stack" id="btn-results-rematch">${icon('restart')}<span>Again</span></button>
         <button class="pill-btn is-stack" id="btn-results-tracks">${icon('map')}<span>Maps</span></button>`;

    rootEl.innerHTML = `
      <div class="menu page-results enter">
        <div class="sheet results-sheet">
          <div class="results-you">
            <div class="results-where">${isGrandPrix ? `Race ${gpRaceIndex + 1} of ${TRACK_DEFINITIONS.length}` : escapeHtml(trackName)}</div>
            <div class="results-place" data-rank="${Math.min(localPos, 4)}"><b>${place.num}</b><sup>${place.suffix}</sup>${localPos <= 3 ? `<i>${['🥇', '🥈', '🥉'][localPos - 1]}</i>` : ''}</div>
            ${extra.length ? `<div class="results-story">${extra.map((t) => `<span>${t}</span>`).join('')}</div>` : ''}
            <div class="quip-row">
              ${quips.map((r) => `<div class="quip">${driverFace(r)}<span class="say-bubble">${escapeHtml(pickLine(r, racers.indexOf(r) < 3 ? 'win' : 'lose'))}</span></div>`).join('')}
            </div>
            <div class="results-actions">
              ${buttons}
              <button class="pill-btn is-stack" id="btn-results-title">${icon('home')}<span>Home</span></button>
            </div>
          </div>
          <ol class="standings">
            ${racers
              .map((r, i) => {
                const time = r.finished && r.finishTime != null ? formatRaceTime(r.finishTime) : r.classified ? 'Still racing' : '';
                return `
              <li class="${r.id === localId ? 'is-me' : ''}" style="--i:${i};--kart:${r.color}">
                <span class="st-pos" data-rank="${Math.min(i + 1, 4)}">${i + 1}</span>
                <span class="st-face">${driverFace(r)}</span>
                <span class="st-name">${escapeHtml(r.name)}</span>
                <span class="st-time">${time}</span>
                ${isGrandPrix ? `<span class="st-plus">+${GP_POINTS[i] || 1}</span><span class="st-total">${total(r) === cupLeader ? '👑' : ''}<b>${total(r)}</b></span>` : `<span class="st-lap">${r.bestLap > 0 ? `lap ${formatRaceTime(r.bestLap)}` : ''}</span>`}
              </li>`;
              })
              .join('')}
          </ol>
        </div>
      </div>
    `;

    rootEl.querySelector('#btn-results-next')?.addEventListener('click', () => handlers.onResultsNext());
    rootEl.querySelector('#btn-results-nextmap')?.addEventListener('click', () => handlers.onNextMap());
    rootEl.querySelector('#btn-results-rematch')?.addEventListener('click', () => handlers.onRestartRace());
    rootEl.querySelector('#btn-results-tracks')?.addEventListener('click', () => handlers.onPickAnotherTrack?.());
    rootEl.querySelector('#btn-results-room')?.addEventListener('click', () => handlers.onBackToRoom?.());
    rootEl.querySelector('#btn-results-title')?.addEventListener('click', () => handlers.onQuitToTitle());
  }

  /** The prize-giving: one caption or award at a time. Tap for the next, or jump to the end. */
  function renderCeremony(onNext, onSkip) {
    currentScreen = 'podium';
    rootEl.innerHTML = '<div class="ceremony"><div class="ceremony-text" id="ceremony-text"></div><span class="ceremony-hint">Tap for next</span><button class="ceremony-skip" id="btn-ceremony-skip">Skip</button></div>';
    rootEl.firstElementChild.addEventListener('pointerdown', (e) => !e.target.closest('button') && onNext());
    rootEl.querySelector('#btn-ceremony-skip').addEventListener('click', onSkip);
  }

  function popCeremony(html, kind = '') {
    const el = rootEl.querySelector('#ceremony-text');
    if (!el) return;
    el.innerHTML = html;
    el.className = 'ceremony-text';
    void el.offsetWidth;
    el.className = `ceremony-text pop ${kind}`;
  }

  function ceremonySay(text, sub = '', big = false) {
    popCeremony(`<b>${escapeHtml(text)}</b>${sub ? `<span>${escapeHtml(sub)}</span>` : ''}`, big ? 'big' : '');
  }

  /** Somebody's award, across the bottom of the picture. */
  function ceremonyCard(r, place, award, isMe, extra = '') {
    popCeremony(`
      <div class="prize ${isMe ? 'mine' : ''}" style="--kart:${r.color}">
        <span class="award-face">${driverFace(r)}<i>${award.icon}</i></span>
        <span class="prize-text"><small>${escapeHtml(r.name)}, ${escapeHtml(place)}${isMe ? '<em>YOU!</em>' : ''}</small><strong>${escapeHtml(award.title)}</strong><span>${escapeHtml(award.text)}</span>${extra ? `<q>${escapeHtml(extra)}</q>` : ''}</span>
      </div>`, 'has-card');
  }

  function renderPodium(topStandings, localId, netRole = 'offline', hostName = '', { photo, cheese } = {}) {
    currentScreen = 'podium';
    const champion = topStandings[0];
    const me = topStandings.findIndex((r) => r.id === localId);
    const job = ['', '2nd! Biscuits are your thing.', '3rd! Sweet as sugar.'][me] ?? (me === topStandings.length - 1 ? 'You saved the tea. Keep the spoon.' : `You came ${formatOrdinal(me + 1)}, and got a prize.`);
    const awards = topStandings.map((r, i) => ({ r, i })).filter(({ r }) => r.award);
    const half = Math.ceil(awards.length / 2);
    const card = ({ r, i }) => `
      <div class="award ${r.id === localId ? 'mine' : ''}" style="--i:${i};--kart:${r.color}">
        <span class="award-face">${driverFace(r)}<i>${r.award.icon}</i></span>
        <span class="award-text"><small>${formatOrdinal(i + 1)} ${escapeHtml(r.name)}, ${r.cupPoints || 0} pts</small><b>${escapeHtml(r.award.title)}</b><span>${escapeHtml(r.award.text)}</span></span>
      </div>`;

    rootEl.innerHTML = `
      <div class="menu page-podium enter">
        <div class="podium-champ">
          <b>${me === 0 ? 'You won the cup!' : `${escapeHtml(champion?.name || 'Somebody')} wins the cup!`}</b>
          ${champion ? `<span class="say-bubble">${escapeHtml(me > 0 ? job : pickLine(champion, 'win'))}</span>` : ''}
        </div>
        <div class="award-col">${awards.slice(0, half).map(card).join('')}</div>
        <div class="award-col is-right">${awards.slice(half).map(card).join('')}</div>
        <div class="podium-actions">
          ${
            netRole === 'host'
              ? '<button class="big-btn is-go is-plain" id="btn-podium-room"><strong>BACK TO THE ROOM</strong></button>'
              : netRole === 'guest'
              ? `<div class="status-banner">${escapeHtml(hostName || 'The host')} picks what is next...</div>`
              : '<button class="big-btn is-cup is-plain" id="btn-podium-gp"><strong>ANOTHER CUP!</strong></button>'
          }
          <button class="pill-btn is-stack" id="btn-podium-photo">${icon('camera')}<span>Photo</span></button>
          <button class="pill-btn is-stack" id="btn-podium-title">${icon('home')}<span>Home</span></button>
        </div>
        <div class="photo-call"></div>
      </div>
    `;

    rootEl.querySelector('#btn-podium-gp')?.addEventListener('click', () => handlers.onStartGrandPrix());
    rootEl.querySelector('#btn-podium-room')?.addEventListener('click', () => handlers.onBackToRoom?.());
    rootEl.querySelector('#btn-podium-title')?.addEventListener('click', () => handlers.onQuitToTitle());

    // Everybody in, cards out of the way, and hold still long enough for a screenshot
    const page = rootEl.querySelector('.page-podium');
    // On a phone the cards only have room for the title until you tap one
    page.querySelectorAll('.award').forEach((el) => el.addEventListener('click', () => {
      const open = el.classList.contains('open');
      page.querySelectorAll('.award.open').forEach((o) => o.classList.remove('open'));
      el.classList.toggle('open', !open);
    }));
    const call = page.querySelector('.photo-call');
    let timers = [];
    page.querySelector('#btn-podium-photo').addEventListener('click', () => {
      page.classList.remove('enter');
      page.classList.add('is-photo');
      photo?.(true);
      timers = ['3', '2', '1', 'SAY SPROUTS!'].map((text, i) => setTimeout(() => {
        call.innerHTML = `<b>${text}</b>`;
      }, 500 + i * 800));
      timers.push(setTimeout(() => {
        call.innerHTML = '<i></i><small>Take a screenshot! Tap to go back.</small>';
        cheese?.();
      }, 3900));
    });
    call.addEventListener('click', () => {
      timers.forEach(clearTimeout);
      call.innerHTML = '';
      page.classList.remove('is-photo');
      photo?.(false);
    });
  }

  return {
    showCover,
    hideCover,
    liftSplash,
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
    ceremonyCard,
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
