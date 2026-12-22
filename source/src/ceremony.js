import * as THREE from 'three';
import { castOf, pickLine } from './cast.js';
import { ARRIVE } from './podium.js';

/**
 * The prize-giving, start to finish: everyone is called out for a silly award, last place is
 * handed a giant wooden spoon, the top three arrive, and then they all have to make the winner a
 * cup of tea together. A tap moves it on to the next bit.
 *
 * Each act is a list of [seconds, what happens]. A cue is told whether it is being hurried through
 * (`quick`), when it should only leave the stage as it would have been.
 */
const PLACES = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

export function createCeremony({ standings, localId, podium, party, audio, ui, vibrate, shake }) {
  const n = Math.min(8, standings.length);
  const racer = (rank) => standings[rank - 1];
  const mine = (rank) => racer(rank)?.id === localId;
  const points = (r) => `${r.cupPoints || 0} point${r.cupPoints === 1 ? '' : 's'}`;
  const award = (r) => r.award || { icon: '🍪', title: 'Very Good Sport', text: 'Turned up, raced nicely, gets a biscuit.' };
  /** "You do" or "Karen does" */
  const does = (rank, you, they) => (mine(rank) ? `You ${you}` : `${racer(rank).name} ${they}`);

  const say = (text, sub, big) => ui.ceremonySay(text, sub, big);
  const loud = (rank) => vibrate(mine(rank) ? [40, 50, 40, 50, 120] : 14);
  const showAward = (rank, line) => ui.ceremonyCard(racer(rank), `${PLACES[rank - 1]}, ${points(racer(rank))}`, award(racer(rank)), mine(rank), line);
  const acts = [];

  acts.push([
    [0, (quick) => {
      if (quick) return;
      say('Prize-giving!', 'Please hold your applause. And your biscuits.');
      audio.playShowIntro();
    }],
    [0.5, (quick) => {
      podium.look('wide');
      podium.cheer(1.5, 0.6);
      if (!quick) audio.playCrowd('cheer');
    }],
    [1.9, (quick) => quick || audio.startMenuMusic()],
    [3.4],
  ]);

  // Last place is called first, and leaves with the best prop in the show
  if (n > 3) {
    acts.push([
      [0, (quick) => {
        podium.look('mark');
        podium.call(n);
        if (!quick) say(mine(n) ? 'You had the best view!' : `${racer(n).name} had the best view!`, 'You can see everybody from the back.');
      }],
      [1.6, () => podium.look('spoon')],
      [2.1, (quick) => {
        podium.dropSpoon(quick);
        if (!quick) audio.playBlueShellLaunch();
      }],
      [2.67, (quick) => {
        podium.happy(n);
        podium.cheer(1.5);
        if (quick) return;
        audio.playGag('bell');
        audio.playCrowd('ooh');
        shake(0.35);
        say('THE BIG WOODEN SPOON!', mine(n) ? "Hang on to it. You'll be needed later." : 'Hang on to that. It matters later.');
        party.confetti(podium.mark, 50, 3);
        loud(n);
      }],
      [5, (quick) => {
        podium.look('mark');
        if (quick) return;
        showAward(n);
        audio.playVoice(castOf(racer(n)).voice, 'win');
      }],
      [8],
    ]);
  }
  for (let rank = n - 1; rank > 3; rank--) {
    acts.push([
      [0, () => {
        podium.look('mark');
        podium.call(rank);
      }],
      [0.55, (quick) => {
        podium.happy(rank);
        if (quick) return;
        showAward(rank);
        podium.cheer(1.2);
        audio.playItemAward();
        audio.playVoice(castOf(racer(rank)).voice, 'win', 0.9);
        party.confetti(podium.mark, mine(rank) ? 110 : 36, 3);
        if (mine(rank)) audio.playCrowd('cheer');
        loud(rank);
      }],
      [mine(rank) ? 4.6 : 3.3],
    ]);
  }

  /** The hush, the drums, then `land` once they have touched down. */
  const entrance = (rank, words, roll, arriveAt, land) => [
    [0, (quick) => {
      podium.call(0);
      podium.look('podium');
      podium.hush();
      if (quick) return;
      say(words);
      audio.playDrumroll(roll);
    }],
    [arriveAt, (quick) => podium.arrive(rank, quick)],
    [arriveAt + ARRIVE[rank], (quick) => {
      podium.cheer(rank === 1 ? 2.2 : 1.6, rank === 1 ? 1.1 : 0.7);
      if (quick) return;
      const r = racer(rank);
      say(rank === 1 ? `${r.name.toUpperCase()}!!!` : `${r.name}!`, `${PLACES[rank - 1]} with ${points(r)}`, rank === 1);
      audio.playVoice(castOf(r).voice, 'win');
      audio.playCrowd('cheer');
      party.confetti(podium.spot(rank), rank === 1 ? 150 : 60, 3);
      loud(rank);
      land?.();
    }],
  ];

  if (racer(3)) {
    acts.push([
      ...entrance(3, 'In third place...', 1.1, 0.9, () => {
        audio.playLand(1);
        shake(0.4);
      }),
      [3.9, (quick) => {
        podium.prize(3);
        if (!quick) showAward(3, 'Also wins: one lump of sugar.');
      }],
      [6.6],
    ]);
  }
  if (racer(2)) {
    acts.push([
      ...entrance(2, 'In second place...', 1.2, 1.2, () => audio.playMushroomBounce()),
      [3.8, (quick) => {
        podium.prize(2);
        if (!quick) showAward(2, 'Also wins: a very big biscuit.');
      }],
      [6.6],
    ]);
  }
  acts.push([
    [0, (quick) => quick || audio.stopMusic()],
    [0.1, () => podium.look('champion')],
    ...entrance(1, 'And your champion is...', 2.3, 1.2, () => {
      audio.playFinish(true);
      party.fireworks(new THREE.Vector3(0, 0, -16), 9, { spread: 18, height: 15, power: 13, gap: 0.45 });
    }),
    [0.2, () => podium.callShip()],
    [4.3, (quick) => {
      podium.prize(1);
      podium.look('champion');
      if (!quick) say(mine(1) ? 'You won the cup!' : `${racer(1).name} wins the cup!`, 'And it is a cup of tea.');
    }],
    [7, (quick) => quick || showAward(1, pickLine(racer(1), 'win'))],
    [9.8],
  ].sort((a, b) => a[0] - b[0]));

  // Everybody brought something. Now somebody has to make the tea.
  if (n > 3) {
    acts.push([
      [0, (quick) => {
        podium.look('tea');
        podium.bigCup();
        podium.cheer(0.4, 0.4);
        if (!quick) say(mine(1) ? 'Now to make your tea' : `Now to make ${racer(1).name}'s tea`, 'This is a team effort.');
      }],
      [1.9, (quick) => {
        podium.addSugar();
        if (!quick) say(does(3, 'do the sugar', 'does the sugar'), 'One lump. It is quite a big lump.');
      }],
      [4.3, (quick) => {
        podium.dunk();
        if (!quick) say(does(2, 'do the dunking', 'does the dunking'), 'Easy... easy...');
      }],
      [6, () => podium.hush()],
      [7.2, (quick) => {
        if (quick) return;
        say('THE BISCUIT FELL IN!', 'A moment of silence, please.');
        audio.playCrowd('aww');
        audio.playVoice(castOf(racer(2)).voice, 'lose');
        loud(2);
      }],
      [9.7, (quick) => {
        podium.stir();
        podium.cheer(0.8, 0.8);
        if (quick) return;
        say(mine(n) ? 'Quick! You have the spoon!' : `Quick! ${racer(n).name} has the spoon!`, 'Stir! STIR!');
        audio.playDrumroll(2.5);
        loud(n);
      }],
      [12.3, (quick) => {
        podium.serve();
        podium.frontRow();
        podium.cheer(2.4, 1.1);
        if (quick) return;
        say('PERFECT CUPPA!', does(n, 'saved the tea.', 'saved the tea.'), true);
        audio.playGag('sprout');
        audio.playCrowd('cheer');
        audio.playFinish(true);
        shake(0.6);
        vibrate([60, 60, 60, 60, 140]);
        party.confetti(podium.cupSpot(), 170, 4);
        party.fireworks(new THREE.Vector3(0, 0, -16), 7, { spread: 18, height: 15, power: 13, gap: 0.4 });
      }],
      [15.4],
    ]);
  }

  let act = 0;
  let t = 0;
  let cue = 0;
  let patience = 0; // stops one excited thumb skipping two things

  podium.onPlop = (what) => {
    audio.playPlop();
    if (what === 'sugar') podium.cheer(1);
  };

  function run(until, quick) {
    const cues = acts[act];
    while (cue < cues.length && cues[cue][0] <= until) cues[cue++][1]?.(quick);
  }
  function advance() {
    act++;
    cue = 0;
    t = 0;
  }

  return {
    get done() {
      return act >= acts.length;
    },
    update(dt) {
      patience -= dt;
      if (act >= acts.length) return;
      t += dt;
      run(t, false);
      if (cue >= acts[act].length) advance();
    },
    /** On to the next bit. */
    next() {
      if (patience > 0 || act >= acts.length) return;
      patience = 0.5;
      run(Infinity, true);
      advance();
    },
    skip() {
      while (act < acts.length) {
        run(Infinity, true);
        advance();
      }
    },
  };
}
