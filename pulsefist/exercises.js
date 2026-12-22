/* exercises.js — the scripted exercises behind the stage card's EXERCISE dropdown.
 *
 * The list follows the 30 exercises of Fitness Boxing 2: Rhythm & Exercise. What is taken from published sources:
 *   · the exercise names and their order;
 *   · which punches and moves each exercise uses (e.g. Hook Combo #1 adds the right hook, #2 the left hook);
 *   · how long each exercise runs at its three intensities, in units of 3:05, and how many actions it has (`fb`);
 *   · the shape of a routine: a set with the left foot forward, then the same set mirrored; longer versions repeat the
 *     pair with a bigger combination.
 * What is NOT published anywhere readable is the beat-by-beat order of punches, so the combinations below (`parts`) are
 * written for this game from those facts. If you transcribe a routine from the game or a video, replace `parts` and it
 * will play exactly as written.
 *
 * `fb` — [seconds, actions] for Light, Moderate and Intense. The builder runs the routine for that long (when the music
 * allows) and spaces the combinations so the number of targets does not exceed the published action count.
 *
 * Tokens (stance-relative, separated by spaces):
 *   J  jab (lead straight)        FH  front hook         FU  front uppercut      DK  duck          BL  block
 *   S  straight / cross (rear)    BH  back hook          BU  back uppercut       WV  weave         SI  step in
 *   _  one beat of rest           add b for a body shot: Jb Sb FHb BHb FUb BUb   SW  sway back     SB  step back
 * A punch takes one beat, a body move two. Body shots arrive low. Weave is judged as a duck and sway back as a step
 * back; side steps are not detected, so the Left-Right exercise uses step in / step back.
 */
(function (root) {
  'use strict';
  root.EXERCISES = [
    // ---- basics
    { id: 'straight-1',     level: 'basic',        name: 'Straight Combo #1',        parts: ['J', 'S', 'J S'],                                    fb: [[185, 108], [740, 500], [925, 680]] },
    { id: 'straight-2',     level: 'basic',        name: 'Straight Combo #2',        parts: ['J J', 'J S', 'J J S', 'J S J S'],                   fb: [[370, 212], [555, 396], [740, 596]] },
    { id: 'hook-1',         level: 'basic',        name: 'Hook Combo #1',            parts: ['J S', 'J BH', 'J J BH'],                            fb: [[185, 80], [555, 384], [740, 544]] },
    { id: 'hook-2',         level: 'basic',        name: 'Hook Combo #2',            parts: ['J S', 'FH BH', 'J S FH', 'J S FH BH'],              fb: [[370, 228], [740, 548], [925, 748]] },
    { id: 'upper-1',        level: 'basic',        name: 'Uppercut Combo #1',        parts: ['J S', 'J BU', 'J J BU'],                            fb: [[185, 72], [740, 436], [925, 596]] },
    { id: 'upper-2',        level: 'basic',        name: 'Uppercut Combo #2',        parts: ['J S', 'FU BU', 'J S FU', 'J S FU BU'],              fb: [[370, 200], [740, 508], [925, 688]] },
    { id: 'beginner-1',     level: 'basic',        name: 'Beginner Combo #1',        parts: ['J S', 'J S FH', 'J S BU', 'J S FH BU'],             fb: [[370, 252], [555, 428], [740, 628]] },
    { id: 'beginner-2',     level: 'basic',        name: 'Beginner Combo #2',        parts: ['J S J S', 'FH BH', 'FU BU', 'J S FH BH FU BU'],     fb: [[370, 252], [740, 532], [925, 752]] },
    // ---- intermediate: defence joins the combination
    { id: 'defensive-1',    level: 'intermediate', name: 'Defensive Combo #1',       parts: ['J S', 'DK', 'J S DK', 'DK BU', 'J S DK BU'],        fb: [[370, 236], [555, 380], [740, 560]] },
    { id: 'defensive-2',    level: 'intermediate', name: 'Defensive Combo #2',       parts: ['DK J', 'DK S', 'J S DK', 'J S DK FU BU'],           fb: [[370, 248], [740, 492], [925, 692]] },
    { id: 'weaving-1',      level: 'intermediate', name: 'Weaving Combo #1',         parts: ['J S', 'WV', 'J S WV', 'WV FH', 'J S WV FH'],        fb: [[370, 236], [740, 388], [925, 548]] },
    { id: 'weaving-2',      level: 'intermediate', name: 'Weaving Combo #2',         parts: ['WV FH', 'WV BH', 'J S FH WV', 'J S FH WV BH'],      fb: [[370, 248], [555, 340], [740, 500]] },
    { id: 'triple-1',       level: 'intermediate', name: 'Triple Combo #1',          parts: ['J J J', 'J J S', 'J J J S'],                        fb: [[370, 168], [555, 296], [740, 436]] },
    { id: 'triple-2',       level: 'intermediate', name: 'Triple Combo #2',          parts: ['J S J', 'FH BH FH', 'J S J FH BH FH'],              fb: [[370, 148], [555, 356], [740, 516]] },
    { id: 'intermediate-1', level: 'intermediate', name: 'Intermediate Combo #1',    parts: ['J S', 'J S DK', 'WV WV', 'J S DK WV WV'],           fb: [[370, 344], [740, 540], [925, 740]] },
    { id: 'intermediate-2', level: 'intermediate', name: 'Intermediate Combo #2',    parts: ['J S FH', 'DK BU', 'WV FH', 'J S FH DK BU'],         fb: [[370, 264], [555, 316], [740, 496]] },
    // ---- advanced: body shots, steps, doubles, blocks
    { id: 'body-straight',  level: 'advanced',     name: 'Body Straight Combo',      parts: ['Jb', 'Sb', 'J Jb', 'J S Jb Sb'],                    fb: [[370, 192], [740, 424], [925, 584]] },
    { id: 'body-hook',      level: 'advanced',     name: 'Body Hook Combo',          parts: ['J S', 'FHb', 'FHb FH', 'J S FHb FH'],               fb: [[185, 104], [555, 336], [740, 496]] },
    { id: 'body-upper',     level: 'advanced',     name: 'Body Uppercut Combo',      parts: ['J S', 'BUb', 'FUb BUb', 'J S FUb BUb'],             fb: [[185, 80], [555, 304], [740, 444]] },
    { id: 'front-back',     level: 'advanced',     name: 'Front-Back Step Combo',    parts: ['SI J', 'J SB', 'SI J S', 'SI J S SB'],              fb: [[370, 240], [555, 328], [740, 508]] },
    { id: 'double-1',       level: 'advanced',     name: 'Double Combo #1',          parts: ['J J', 'FHb FH', 'BHb BH', 'J J S FHb FH'],          fb: [[370, 200], [555, 324], [740, 504]] },
    { id: 'double-2',       level: 'advanced',     name: 'Double Combo #2',          parts: ['J J S', 'FH FH', 'BU BU', 'J J S FH FH'],           fb: [[370, 256], [740, 506], [925, 686]] },
    { id: 'block',          level: 'advanced',     name: 'Block Combo',              parts: ['BL', 'BL S', 'J S BL', 'J S BL S FH'],              fb: [[370, 288], [740, 568], [925, 768]] },
    { id: 'sway-back',      level: 'advanced',     name: 'Sway Back Combo',          parts: ['SW', 'SW S', 'J S SW', 'J S SW S'],                 fb: [[185, 96], [740, 518], [925, 738]] },
    { id: 'left-right',     level: 'advanced',     name: 'Left-Right Combo',         parts: ['SI J S', 'SB J S', 'FH BH', 'SI J S FH BH'],        fb: [[370, 192], [555, 398], [740, 618]] },
    { id: 'advanced-1',     level: 'advanced',     name: 'Advanced Combo #1',        parts: ['J S FH', 'BU FH', 'WV FHb FH', 'J S FH BU WV FH'],  fb: [[370, 280], [740, 528], [925, 748]] },
    { id: 'advanced-2',     level: 'advanced',     name: 'Advanced Combo #2',        parts: ['J S WV FH', 'BU FH S', 'DK FHb FH', 'J S WV FH BU FH S'], fb: [[370, 284], [740, 588], [925, 788]] },
    // ---- shape focus
    { id: 'biceps',         level: 'focus',        name: 'Biceps Shape Focus Combo', parts: ['J S J S', 'FU BU FU BU', 'J S FU BU', 'J S J S FU BU'], fb: [[370, 320], [740, 612], [925, 832]] },
    { id: 'waist',          level: 'focus',        name: 'Waist Shape Focus Combo',  parts: ['FH BH', 'FH BH FH BH', 'WV FH BH', 'J S FH BH'],    fb: [[370, 236], [740, 428], [925, 588]] },
    { id: 'hip',            level: 'focus',        name: 'Hip Shape Focus Combo',    parts: ['DK', 'Jb Sb', 'DK FUb BUb', 'J S DK Jb Sb'],        fb: [[370, 320], [740, 524], [925, 744]] }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
