/* camp.js — FIGHT CAMP: twelve coached sessions that build on each other.
 *
 * Every session is five 3-minute rounds with a minute's rest between them:
 *   1 LEARN    the new move, slowly. The coach shows it first, then you copy it.
 *   2 BUILD    the new move goes into short combinations.
 *   3 DEFEND   a block or a duck joins in, always followed by the punch it sets up.
 *   4 MIX      combinations from this and earlier sessions, two of each, in changing order.
 *   5 FINISH   the session's signature combination, faster, with an all-out ending.
 * Halfway through each round you switch stance and do the same again, mirrored, so both sides get equal work.
 *
 * Combinations use the same tokens as exercises.js (J jab, S cross, FH front hook, BU back uppercut, FB block with the front
 * hand, FD duck to the front side, b = to the body, _ = one beat of rest …). They follow how the weight moves:
 *   duck to the front side  → the weight is on the front leg   → front hook or front uppercut
 *   duck to the back side   → the weight is on the back leg    → cross or back uppercut
 *   block with the front arm → the back hand is free → cross;  block with the back arm → front hook
 *
 * In the texts {f} and {b} become "left" / "right": the side of your front and your back hand in the stance you are in.
 * To change a session, edit it here. The round builder is buildCampRound() in index.html; `node tools/check_camp.js` checks it.
 */
(function (root) {
  'use strict';
  const TIP = {      // how each move is done; shown (and spoken) while the coach demonstrates it, one line for each stance
    J: ['Punch straight out from your chin, then straight back.', 'Keep the other glove on your cheek the whole time.'],
    S: ['Turn your back hip and lift your back heel.', 'Let your shoulder come up and cover your chin.'],
    FH: ['Elbow up level with your shoulder, arm bent like an L.', 'Turn your front foot with the punch.'],
    BU: ['Dip a little, then push up with your legs.', 'Keep it short and tight, palm facing you.'],
    FU: ['Bend your knees, then drive the {f} glove up.', 'Short punch. Stop at chin height.'],
    Sb: ['Bend your knees to get low. Do not just reach down.', 'Eyes stay up while you punch low.'],
    FHb: ['Knees bent, elbow in, dig into the ribs.', 'Turn your hip into it, then come back up.'],
    FB: ['Lift that glove to the side of your head, elbow down.', 'Small move. The glove touches your temple.'],
    DK: ['Bend your knees, not your back. Gloves stay up.', 'Just low enough to let the bar pass over you.'],
    FD: ['Bend your knees and lean to that side.', 'Eyes on the coach, gloves on your cheeks.'],
    WV: ['Dip under and come up on the other side, like a U.', 'Let your legs do it. Keep your back straight.'],
    SI: ['Front foot first, then the back foot follows.', 'A small, quick step. Stay balanced.'],
    SB: ['Back foot first, then the front foot follows.', 'Step out with your gloves up.']
  };
  const D = (p, a, b) => ({ p, tips: [a, b || a] });
  const drill = tok => D(tok, TIP[tok][0], TIP[tok][1]);

  const sessions = [
    // ---- Hana: straight punches
    { coach: 'hana', world: 0, name: 'One, two', goal: 'A clean jab and cross.', sign: 'J S',
      learn: ['Two straight punches to start.', [drill('J'), drill('S'), D('J S', 'As the jab comes back, the cross goes out.', 'Both gloves finish at your face.')]],
      build: ['Join them up: one, two.', ['J J', 'J S', 'J S _ J S']],
      defend: ['Cover each side, then answer.', ['FB BB', 'FB BB J S']],
      mix: ['All of it, in any order.', ['J S', 'J J', 'FB BB J S', 'J S _ J S']],
      finish: 'Jab, cross. Fast hands back to your face.' },
    { coach: 'hana', world: 2, name: 'Leave with a jab', goal: 'Finish safely with a third punch.', sign: 'J S J',
      learn: ['One more jab on the end.', [D('S J', 'After the cross, the jab brings you back into your stance.', 'Snap it out as the cross comes home.'), D('J S J', 'Same rhythm all the way: one, two, one.', 'The last jab is as sharp as the first.')]],
      build: ['Three punches, one breath.', ['J J', 'J S J', 'J J _ J S']],
      defend: ['Duck straight down, then answer.', ['DK', 'DK J S', 'J S DK']],
      mix: ['Old and new together.', ['J S J', 'J S', 'DK J S', 'FB BB J S']],
      finish: 'Jab, cross, jab. In and out.' },
    { coach: 'hana', world: 1, name: 'Double jab', goal: 'Two jabs open the door for the cross.', sign: 'J J S',
      learn: ['Double up the jab.', [D('J J', 'The first jab finds the distance. The second one lands.', 'Bring it halfway back, then go again.'), D('J J S', 'Tap, tap, then turn your hip into the cross.', 'Light, light, strong.')]],
      build: ['Two jabs, then power.', ['J J S', 'J S J', 'J J S _ J S']],
      defend: ['Defend, then double jab.', ['FB BB', 'DK J J S', 'J J S DK']],
      mix: ['Everything Hana taught you.', ['J J S', 'J S J', 'DK J S', 'J S', 'FB BB J S']],
      finish: 'Jab, jab, cross. Light, light, strong.' },
    // ---- Akane: the hook
    { coach: 'akane', world: 7, name: 'Meet the hook', goal: 'A level hook behind your jab.', sign: 'J FH',
      learn: ['The {f} hook comes from the hips.', [drill('FH'), D('J FH', 'The jab hides the hook. Same hand, new angle.', 'Pull the jab back, elbow up, turn.')]],
      build: ['Put the hook behind the jab.', ['J FH', 'S FH', 'J J FH']],
      defend: ['Duck {f}, and the hook is loaded.', ['FD FH', 'J S FD FH']],
      mix: ['Hooks and straights.', ['J FH', 'J J S', 'FD FH', 'J S J', 'S FH']],
      finish: 'Jab, hook. Make it snap!' },
    { coach: 'akane', world: 9, name: 'Jab, cross, hook', goal: 'The most famous three punches in boxing.', sign: 'J S FH',
      learn: ['One, two, three.', [D('S FH', 'The cross turns you one way. The hook turns you back.', 'Let your hips swing. Your arms follow.'), D('J S FH', 'Straight, straight, around.', 'Finish with your glove back on your cheek.')]],
      build: ['One, two, three, and a cross to close.', ['S FH', 'J S FH', 'J S FH S']],
      defend: ['Block {b}, hook {f}.', ['BB FH', 'J S BB FH', 'J S FD FH']],
      mix: ['Five combos. Stay sharp.', ['J S FH', 'J J S', 'FD FH', 'J FH', 'BB FH']],
      finish: 'Jab, cross, hook. All fire!' },
    // ---- Ren: do not get hit
    { coach: 'ren', world: 3, name: 'Duck and answer', goal: 'Each duck loads a punch.', sign: 'FD FH BD S',
      learn: ['Slip under, then hit back.', [D('FD FH', TIP.FD[0], 'Ducking {f} puts your weight behind the {f} hook.'), D('BD S', 'Ducking {b} puts your weight behind the cross.', TIP.FD[1])]],
      build: ['Duck, punch. Duck, punch.', ['FD FH', 'BD S', 'FD FH BD S']],
      defend: ['Punch, then make them miss.', ['J S FD FH', 'J J BD S']],
      mix: ['Hit and do not get hit.', ['J S FH', 'FD FH', 'BD S', 'J J S', 'J S FD FH']],
      finish: 'Duck, hook. Duck, cross. Stay calm.' },
    { coach: 'ren', world: 5, name: 'Block and answer', goal: 'A block is only half. Hit back.', sign: 'FB S BB FH',
      learn: ['Catch it, then return it.', [D('FB S', TIP.FB[0], 'Block {f}. Your {b} hand is free, so cross.'), D('BB FH', 'Block {b}. Your {f} hand is free, so hook.', TIP.FB[1])]],
      build: ['Block, punch. Block, punch.', ['FB S', 'BB FH', 'FB S BB FH']],
      defend: ['Punch, block, punch again.', ['J S FB S', 'J J BB FH']],
      mix: ['Read it and answer it.', ['FB S', 'J S FH', 'BB FH', 'FD FH BD S', 'J J S']],
      finish: 'Block, cross, block, hook. No gaps.' },
    // ---- Kai: power
    { coach: 'kai', world: 6, name: 'Uppercuts', goal: 'Power from the legs, up the middle.', sign: 'J BU FH',
      learn: ['Use your legs, not your arm.', [drill('BU'), drill('FU'), D('J BU', 'Jab first, then dip and drive.', 'Heavy legs, loose shoulder.')]],
      build: ['Up the middle, then around.', ['J BU', 'FU S', 'J BU FH']],
      defend: ['You are already low. Come up swinging.', ['BD BU', 'FD FU S', 'J S DK BU']],
      mix: ['Now with everything else.', ['J BU FH', 'J S FH', 'FB S', 'FD FH', 'FU S', 'J J S']],
      finish: 'Jab, uppercut, hook. Big power!' },
    { coach: 'kai', world: 4, name: 'Go to the body', goal: 'Change levels: low, then high.', sign: 'J Sb FH',
      learn: ['Get low with your knees.', [drill('Sb'), drill('FHb'), D('J Sb', 'Jab high, cross low.', 'Look at the head, hit the body.')]],
      build: ['Low, then high.', ['J Sb', 'FHb FH', 'J Sb FH']],
      defend: ['Block, then dig to the ribs.', ['BB FHb FH', 'DK Sb FH']],
      mix: ['High, low, everywhere.', ['J Sb FH', 'J BU FH', 'FB S', 'J S FH', 'BB FHb FH', 'FD FH BD S']],
      finish: 'Jab high, cross low, hook high.' },
    // ---- Zuri: speed and feet
    { coach: 'zuri', world: 8, name: 'Fast hands', goal: 'Longer combos. Loose is fast.', sign: 'J S J S FH',
      learn: ['Relax your shoulders.', [D('J S J S', 'Light and loose. Do not push, just snap.', 'Breathe out on every punch.'), D('J S FH S', 'One, two, hook, cross. Keep turning.', 'Fast hands, quiet feet.')]],
      build: ['Add one punch at a time.', ['J S J S', 'J S FH S', 'J S J S FH']],
      defend: ['Weave under, come up with a hook.', ['WV FH', 'J S WV FH']],
      mix: ['Quick thinking, quick hands.', ['J S FH S', 'J S J S', 'FD FH BD S', 'J BU FH', 'WV FH', 'J Sb FH']],
      finish: 'Five punches, one breath. Go go go!' },
    { coach: 'zuri', world: 2, name: 'In and out', goal: 'Step in, land, and be gone.', sign: 'SI J S SB',
      learn: ['Your feet carry the punch.', [D('SI J', TIP.SI[0], TIP.SI[1]), D('J S SB', 'Punch, then step out before they answer.', TIP.SB[0])]],
      build: ['In, punch, out.', ['SI J S', 'J S SB', 'SI J S SB']],
      defend: ['Step back, let it miss, step in.', ['SB S', 'SB SI J S']],
      mix: ['Hands and feet together.', ['SI J S', 'J S FH S', 'FB S BB FH', 'J Sb FH', 'J S SB', 'FD FH']],
      finish: 'Step in, one, two, step out. Be gone!' },
    // ---- everyone: the title fight
    { coach: 'kai', world: 10, name: 'Title fight', goal: 'One round with every coach. Win them all.', sign: 'J S FH', fight: [
      { coach: 'hana', line: 'Straight and clean.', pool: ['J J S', 'J S J', 'FB BB J S', 'DK J S'], sign: ['J J S'] },
      { coach: 'akane', line: 'Hooks, and plenty of them.', pool: ['J S FH', 'J J FH', 'BB FH', 'J S FD FH', 'J S FH S'], sign: ['J S FH'] },
      { coach: 'ren', line: 'Nothing gets through.', pool: ['FD FH BD S', 'FB S', 'J S FB S', 'BB FH', 'J S FH'], sign: ['FB S BB FH'] },
      { coach: 'kai', line: 'Power, high and low.', pool: ['J BU FH', 'J Sb FH', 'BB FHb FH', 'J S DK BU', 'J S FH'], sign: ['J Sb FH'] },
      { coach: 'zuri', line: 'Last round. All five signatures.', pool: ['SI J S SB', 'J S J S', 'WV FH', 'J S FH S', 'SI J S'], sign: ['J J S', 'J S FH', 'FB S BB FH', 'J Sb FH', 'SI J S SB'] }
    ] }
  ];

  // how each coach talks when you are on a run, and when it is time to push
  const VOICE = {
    hana: { cheer: ['Clean!', 'Nice and straight!', 'Good hands!', 'That is it!'], push: 'Last seconds. Stay clean, stay quick!' },
    akane: { cheer: ['Fire!', 'Love that!', 'Again, again!', 'Sharp!'], push: 'Last seconds! Everything you have!' },
    ren: { cheer: ['Good.', 'Well read.', 'Steady. Very good.', 'Nothing gets past you.'], push: 'Last seconds. Breathe, and finish it.' },
    kai: { cheer: ['Big one!', 'Ha! Strong!', 'I felt that!', 'Yes, champ!'], push: 'Last seconds, champ! Big punches!' },
    zuri: { cheer: ['So quick!', 'Bounce, bounce!', 'Too fast!', 'Dancing!'], push: 'Last seconds! Fast, fast, fast!' }
  };

  const ROUNDS = [['learn', 'Learn'], ['build', 'Build'], ['defend', 'Defend'], ['mix', 'Mix'], ['finish', 'Finish']];
  // one plain list: session → its five rounds
  root.FIGHT_CAMP = {
    WORK: 180, REST: 60, VOICE,
    sessions: sessions.map((s, i) => {
      const n = i + 1, rounds = s.fight
        ? s.fight.map((f, r) => ({ type: 'fight', title: 'Round ' + (r + 1), coach: f.coach, line: f.line, parts: f.pool.map(p => D(p, '')), sign: f.sign }))
        : ROUNDS.map(([type, title]) => ({ type, title, coach: s.coach, line: type === 'finish' ? s.finish : s[type][0], sign: [s.sign],
            parts: type === 'finish' ? [D(s.sign, '')] : s[type][1].map(p => typeof p === 'string' ? D(p, '') : p) }));
      return { n, coach: s.coach, world: s.world, name: s.name, goal: s.goal, sign: s.sign, all: !!s.fight, rounds };
    })
  };
})(typeof window !== 'undefined' ? window : globalThis);
