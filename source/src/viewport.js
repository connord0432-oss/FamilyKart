/**
 * The size and direction the game is drawn in.
 *
 * Races are laid out for a phone held sideways, but iPhones don't let a page turn itself and many
 * people keep rotation locked. So when a race starts on an upright phone the whole game is drawn
 * turned a quarter, and the player just turns the phone. If the phone does rotate the page, the
 * game notices and draws normally.
 */
const KEY = 'wlc_upright';
const isPhone = () =>
  navigator.maxTouchPoints > 0 && window.innerHeight > window.innerWidth && window.innerWidth < 600;

let sideways = false;
let wanted = false;
let upright = false;
let onChange = () => {};
let width = window.innerWidth; // kept here because asking the browser mid-frame is slow
let height = window.innerHeight;
const flippable = []; // media rules about width and height, which swap meaning when turned

try {
  upright = localStorage.getItem(KEY) === '1';
} catch (_) {}

function findMediaRules() {
  for (const sheet of document.styleSheets) {
    let rules;
    try {
      rules = sheet.cssRules;
    } catch (_) {
      continue;
    }
    for (const rule of rules) {
      if (!(rule instanceof CSSMediaRule)) continue;
      const normal = rule.media.mediaText;
      const turned = normal.replace(/width|height|portrait|landscape/g, (w) => ({ width: 'height', height: 'width', portrait: 'landscape', landscape: 'portrait' })[w]);
      if (turned !== normal) flippable.push({ rule, normal, turned });
    }
  }
}

function layout() {
  const next = wanted && !upright && isPhone();
  const app = document.getElementById('app');
  if (next !== sideways) {
    if (!flippable.length) findMediaRules();
    sideways = next;
    flippable.forEach((f) => (f.rule.media.mediaText = sideways ? f.turned : f.normal));
    document.documentElement.classList.toggle('sideways', sideways);
  }
  app.style.width = sideways ? `${window.innerHeight}px` : '';
  app.style.height = sideways ? `${window.innerWidth}px` : '';
  app.style.left = sideways ? `${window.innerWidth}px` : '';
  width = sideways ? window.innerHeight : window.visualViewport?.width || window.innerWidth;
  height = sideways ? window.innerWidth : window.visualViewport?.height || window.innerHeight;
}

export const viewport = {
  start(changed) {
    onChange = changed;
    const refresh = () => {
      layout();
      onChange();
    };
    window.addEventListener('resize', refresh);
    window.visualViewport?.addEventListener('resize', refresh);
    window.addEventListener('orientationchange', () => {
      refresh();
      setTimeout(refresh, 120);
      setTimeout(refresh, 500); // iPhones settle on the final size late
    });
    layout();
  },

  /** Ask for the sideways picture. Does nothing on computers or phones that are already turned. */
  wantSideways(value) {
    if (value === wanted) return;
    wanted = value;
    layout();
    onChange();
  },

  isSideways: () => sideways,
  canTurn: isPhone,
  prefersUpright: () => upright,
  setUpright(value) {
    upright = Boolean(value);
    try {
      localStorage.setItem(KEY, upright ? '1' : '0');
    } catch (_) {}
    layout();
    onChange();
  },

  width: () => width,
  height: () => height,

  /** Where a touch landed, in the game's own left-to-right, top-to-bottom. */
  point(e) {
    return sideways ? { x: e.clientY, y: window.innerWidth - e.clientX } : { x: e.clientX, y: e.clientY };
  },

  /** The middle and size of an element, in the same terms as point(). */
  box(el) {
    const r = el.getBoundingClientRect();
    const c = this.point({ clientX: (r.left + r.right) / 2, clientY: (r.top + r.bottom) / 2 });
    return { ...c, w: sideways ? r.height : r.width, h: sideways ? r.width : r.height };
  },
};
