/**
 * THE CAST. Everything about who is racing lives in this one file, so it is the place to
 * change a name, a colour or a joke. `id` must stay as it is (saved games and online rooms use
 * it); everything else is free to edit.
 *
 *   kart    which one-off kart they drive (built in karts.js)
 *   voice   base = pitch in Hz, rate = how fast they babble, wave = tone colour,
 *           bend = how sing-song they are, sig = the noise their kart makes
 *   dance   how they celebrate: spin, wiggle, headbang, bounce, strut, wheelie, flap, dizzy
 *   face    eyes: big, googly, sleepy, cross, tiny, wink   mouth: grin, tongue, teeth, gap, wobble, beam
 *   lines   what they shout. One is picked at random each time.
 */
export const CAST = [
  {
    id: 'karen', name: 'Karen', color: '#e63946', scarf: '#fbbf24', skin: '#fbd3b6', num: 1,
    kart: 'teapot', kartName: 'The Big Brew',
    title: 'Powered entirely by tea',
    bio: 'Has never lost an argument with a kettle.',
    voice: { base: 330, rate: 1.0, wave: 'triangle', bend: 1.25, sig: 'whistle' },
    dance: 'spin', face: { eyes: 'big', mouth: 'beam' },
    lines: {
      pick: ["Kettle's on!", 'Milk first? OUT.'],
      go: ['Tea time is OVER!', 'Hold my biscuit!'],
      hit: ['MY GOOD CUP!', "I've been STEWED!"],
      fire: ['Mind, it’s hot!', 'One lump or two?'],
      pass: ['Ta-ta, treacle!', "You've gone cold!"],
      boost: ['She’s BOILING!', 'Full steam!'],
      fall: ['Dunked!', 'Not like this, digestive!'],
      win: ['Victory is best served with a wee biscuit.', 'Put the kettle on. The big one.'],
      lose: ["I'm no angry. I'm just steeping.", 'I stopped for a brew. Worth it.'],
    },
  },
  {
    id: 'peter', name: 'Peter', color: '#2563eb', scarf: '#f8fafc', skin: '#f5c7a3', num: 2,
    kart: 'bathtub', kartName: 'The Flying Bathtub',
    title: 'Was mid-bath. Still is.',
    bio: 'The duck does the navigating.',
    voice: { base: 118, rate: 0.82, wave: 'sawtooth', bend: 0.9, sig: 'squeak' },
    dance: 'wiggle', face: { eyes: 'googly', mouth: 'grin' },
    lines: {
      pick: ['Who took my towel?', 'Rub-a-dub-VROOM!'],
      go: ['Pull the plug!', 'Duck, steer!'],
      hit: ['SOAP IN MY EYE!', 'Save the duck!'],
      fire: ['Scrub THAT!', 'Bombs aweigh!'],
      pass: ['Squeaky clean overtake!', 'Mind the splash!'],
      boost: ['Hot tap! HOT TAP!', 'Bubbles to maximum!'],
      fall: ['Down the plughole!', 'Glug glug glug!'],
      win: ['I would like to thank my duck.', 'Champion. Slightly wrinkly.'],
      lose: ['The duck was driving.', 'I came for a relaxing soak, actually.'],
    },
  },
  {
    id: 'kian', name: 'Kian', color: '#10b981', scarf: '#ef4444', skin: '#fbd3b6', num: 3,
    kart: 'trolley', kartName: 'Trolley of Doom',
    title: 'Unexpected chaos in the bagging area',
    bio: 'Went in for milk. Came out with two rockets.',
    voice: { base: 250, rate: 1.45, wave: 'square', bend: 1.4, sig: 'rattle' },
    dance: 'headbang', face: { eyes: 'big', mouth: 'teeth' },
    lines: {
      pick: ['CLEAN UP, AISLE EVERYWHERE!', 'It only steers left!'],
      go: ['SPROUTS ARE LOOSE!', 'Black Friday rules!'],
      hit: ['MY SPROUTS!', 'Unexpected item! UNEXPECTED ITEM!'],
      fire: ['Special delivery!', 'Buy one, get BONK free!'],
      pass: ['Express lane, pal!', 'Ten items or FASTER!'],
      boost: ['WHO LIT THE ROCKETS?', 'NO BRAKES! NO REFUNDS!'],
      fall: ['Wrong aisle!', 'Reduced to CLEAR!'],
      win: ['I want my pound coin back. In GOLD.', 'Sprouts for EVERYONE!'],
      lose: ['It was the wonky wheel.', 'I demand to speak to the manager.'],
    },
  },
  {
    id: 'connor', name: 'Connor', color: '#f97316', scarf: '#10b981', skin: '#f3c5a1', num: 4,
    kart: 'coo', kartName: 'The Hairy Coo',
    title: 'Neither of them can see a thing',
    bio: 'Nobody is sure which one is driving.',
    voice: { base: 150, rate: 1.1, wave: 'sawtooth', bend: 1.2, sig: 'moo' },
    dance: 'bounce', face: { eyes: 'googly', mouth: 'tongue' },
    lines: {
      pick: ['Get to the MOO-VER!', 'Haud ma hay!'],
      go: ['STAMPEDE!', "Let's get a MOO-VE on!"],
      hit: ['UDDER DISASTER!', 'Wha tipped ma coo?!'],
      fire: ['Eat grass!', 'Moo-ve it!'],
      pass: ['Beep beep, coo comin through!', 'Nice view o ma tail!'],
      boost: ['FULL HIGHLAND!', 'Hoof doon!'],
      fall: ['Coos cannae fly!', 'MoooOOOooo!'],
      win: ['Legen-DAIRY!', 'Extra hay for the big lad... the coo, I mean.'],
      lose: ["Couldnae see. Fringe in ma eyes.", 'The coo stopped for a snack.'],
    },
  },
  {
    id: 'kara', name: 'Kara', color: '#ec4899', scarf: '#67e8f9', skin: '#fde0c8', num: 5,
    kart: 'flamingo', kartName: 'Flamin-GO',
    title: 'On holiday. In December. In Scotland.',
    bio: 'It is two degrees and the sunglasses are staying on.',
    voice: { base: 410, rate: 1.2, wave: 'triangle', bend: 1.6, sig: 'honk' },
    dance: 'strut', face: { eyes: 'wink', mouth: 'beam' },
    lines: {
      pick: ['Taps aff!', 'Is this the pool?'],
      go: ['Last one there buys the ice cream!', 'Cannonball!'],
      hit: ['Not the inflatable!', "I've got a PUNCTURE!"],
      fire: ['Splash zone!', 'Postcard for you!'],
      pass: ['Enjoy the view, darling!', 'Sunbed is MINE!'],
      boost: ['Main character SPEED!', 'Fabulous AND fast!'],
      fall: ['Belly flop!', 'I cannot swim!'],
      win: ['Obviously.', 'No autographs. OK, some autographs.'],
      lose: ['I was tanning.', 'I peaked too early. At breakfast.'],
    },
  },
  {
    id: 'arryn', name: 'Arryn', color: '#8b5cf6', scarf: '#facc15', skin: '#f6cba9', num: 6,
    kart: 'haggis', kartName: 'The Wild Haggis',
    title: 'Raised by haggis. Probably.',
    bio: 'It bites. So does the haggis.',
    voice: { base: 95, rate: 0.95, wave: 'sawtooth', bend: 1.1, sig: 'growl' },
    dance: 'wheelie', face: { eyes: 'cross', mouth: 'gap' },
    lines: {
      pick: ['It followed me home!', "He's only nibbling!"],
      go: ['RELEASE THE HAGGIS!', 'Dinner is SERVED!'],
      hit: ['BAD haggis!', 'Right in the neeps!'],
      fire: ['Fetch!', 'Chew on THAT!'],
      pass: ['NOM!', 'Smell ya later!'],
      boost: ['It smells GRAVY!', 'Bagpipes at FULL BLAST!'],
      fall: ['Haggis overboard!', "He's no a mountain goat!"],
      win: ['Who is a good haggis? WHO IS?', 'We feast tonight!'],
      lose: ['It ate the map.', 'We stopped for tatties.'],
    },
  },
  {
    id: 'lily', name: 'Lily', color: '#06b6d4', scarf: '#f472b6', skin: '#fde0c8', num: 7,
    kart: 'seagull', kartName: 'The Chip Thief',
    title: 'Wanted in three chippies',
    bio: 'If you can read this, your chips are already gone.',
    voice: { base: 480, rate: 1.5, wave: 'square', bend: 1.5, sig: 'squawk' },
    dance: 'flap', face: { eyes: 'tiny', mouth: 'teeth' },
    lines: {
      pick: ['Are you gonna finish that?', 'MINE!'],
      go: ['CHIPS AHOY!', 'I smell vinegar!'],
      hit: ['SQUAWK!', 'My good feathers!'],
      fire: ['Look out below!', 'Extra sauce!'],
      pass: ['Yoink!', 'Mine now!'],
      boost: ['SALT AND VINEGAR!', 'Fly, you greedy bird!'],
      fall: ['FLAP! FLAP! FLAP!', 'We have WINGS! Use them!'],
      win: ['I will accept my prize in chips.', 'MINE. MINE. MINE.'],
      lose: ['Somebody dropped a pastie. I had to.', 'I will steal your trophy later.'],
    },
  },
  {
    id: 'jade', name: 'Jade', color: '#eab308', scarf: '#dc2626', skin: '#f8cfb1', num: 8,
    kart: 'roundabout', kartName: 'The Big Roundabout',
    title: 'Took the third exit in 2009. Still going.',
    bio: 'There are a lot of roundabouts in Livingston. This is one of them.',
    voice: { base: 220, rate: 0.9, wave: 'triangle', bend: 0.7, sig: 'parp' },
    dance: 'dizzy', face: { eyes: 'sleepy', mouth: 'wobble' },
    lines: {
      pick: ['Give way to the RIGHT!', 'Round we go again!'],
      go: ['Second exit, FULL SPEED!', 'No indicating today!'],
      hit: ['That was NOT your right of way!', 'WHO moved my cones?'],
      fire: ['Roadworks!', 'Expect delays!'],
      pass: ['Merge in turn!', 'You missed your exit!'],
      boost: ['National speed limit? NEVER HEARD OF IT!', 'WHEEEEE!'],
      fall: ['Recalculating!', 'That was not an exit!'],
      win: ['At the next podium, take the first step.', 'I only came out for milk.'],
      lose: ['Seven laps. Of the wrong roundabout.', 'You have arrived. Eventually.'],
    },
  },
];

const byId = new Map(CAST.map((c) => [c.id, c]));

/** Cast entry for a racer or profile; people can rename themselves, so go by `cast`, not name. */
export function castOf(racer) {
  return byId.get(racer?.cast || racer?.rosterId) || CAST[0];
}

/** The fields every racer carries around: into races, results and online rooms. */
export function lookOf(c) {
  return { cast: c.id, name: c.name, color: c.color, hat: 'own', scarf: c.scarf, skin: c.skin, num: c.num };
}

const lastLine = new Map();
/** A line for the moment, never the same one twice running. */
export function pickLine(racer, mood) {
  const c = castOf(racer);
  const pool = c.lines[mood];
  if (!pool?.length) return '';
  const key = `${c.id}|${mood}`;
  let i = Math.floor(Math.random() * pool.length);
  if (pool.length > 1 && i === lastLine.get(key)) i = (i + 1) % pool.length;
  lastLine.set(key, i);
  return pool[i];
}
