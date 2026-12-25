/* exercises.js — the thirty exercises behind the Exercises screen: extra practice beside Fight Camp (camp.js).
 *
 * Each exercise is a list of short combinations (`parts`). A routine teaches them one at a time, links each to the ones before, and ends in
 * a ZONE where the whole chain repeats. It is played with one foot forward and then mirrored; long versions do that twice, the second time
 * with a bigger combination. The second combination of every basic exercise has blocks (left, then right) or answers a duck with a
 * punch (duck left → left hook), so even the shortest version has some defence.
 *
 * `min`   minutes at Light, Regular and Heavy.
 * `pace`  the most punches and moves a minute at Light; Regular and Heavy allow 10 % and 20 % more. The builder spaces the combinations to stay under it.
 *
 * Tokens (stance-relative, separated by spaces):
 *   J  jab (lead straight)        FH  front hook         FU  front uppercut      DK  duck          FB  block, front hand
 *   S  straight / cross (rear)    BH  back hook          BU  back uppercut       WV  weave         BB  block, back hand
 *   FD duck to the front side     BD  duck to the back side     SW  sway back     SI  step in       SB  step back
 *   _  one beat of rest           add b for a body shot: Jb Sb FHb BHb FUb BUb
 * A punch takes one beat, a body move two. Body shots arrive low. Weave is judged as a duck and sway back as a step back; side steps are
 * not detected.
 *
 * Change a name or a combination here and the game follows. Keep the `id`: saved best scores are stored under it.
 */
(function (root) {
  'use strict';
  root.EXERCISES = [
    // ---- basics: one new idea each
    { id: 'straight-1',     level: 'basic',        name: 'First Steps',            min: [3, 5, 8], pace: 38, parts: ['J S', 'J S FB BB', 'J J S', 'J J S DK'] },
    { id: 'beginner-1',     level: 'basic',        name: 'Four in a Row',          min: [4, 6, 9], pace: 40, parts: ['J S FH', 'J S FB BB', 'J S FH BU', 'J S FH BU DK'] },
    { id: 'straight-2',     level: 'basic',        name: 'Knock Twice',            min: [4, 6, 9], pace: 40, parts: ['J J S', 'J S DK', 'J S J S', 'J S J S FB BB'] },
    { id: 'hook-1',         level: 'basic',        name: 'Back Hand Swing',        min: [3, 6, 8], pace: 38, parts: ['J BH', 'FB BB', 'J J BH', 'J J BH DK'] },
    { id: 'upper-1',        level: 'basic',        name: 'Duck and Rise',          min: [3, 5, 9], pace: 38, parts: ['J BU', 'DK BU', 'J J BU', 'J J BU FB BB'] },
    { id: 'hook-2',         level: 'basic',        name: 'Side to Side',           min: [4, 7, 10], pace: 42, parts: ['FH BH', 'FD FH BD BH', 'J S FH BH', 'J S FH BH FB BB'] },
    { id: 'upper-2',        level: 'basic',        name: 'Low to High',            min: [4, 7, 10], pace: 42, parts: ['FU BU', 'FD FU BD BU', 'J S FU BU', 'J S FU BU FB BB'] },
    { id: 'beginner-2',     level: 'basic',        name: 'All Six Punches',        min: [5, 8, 10], pace: 44, parts: ['J S J S', 'FB BB', 'FH BH FU BU', 'J S FH BH FU BU DK'] },
    // ---- intermediate: defence and longer runs
    { id: 'triple-1',       level: 'intermediate', name: 'Jab Machine',            min: [4, 6, 8], pace: 44, parts: ['J J J', 'J J S', 'J J J S'] },
    { id: 'defensive-1',    level: 'intermediate', name: 'Hit and Hide',           min: [4, 6, 9], pace: 42, parts: ['J S', 'DK', 'J S DK', 'FB BB', 'J S DK BU'] },
    { id: 'intermediate-2', level: 'intermediate', name: 'Answer Back',            min: [4, 6, 9], pace: 44, parts: ['J S FH', 'DK BU', 'WV FH', 'J S FH DK BU'] },
    { id: 'weaving-1',      level: 'intermediate', name: 'Under the Rope',         min: [4, 7, 10], pace: 42, parts: ['J S', 'WV', 'J S WV', 'WV FH', 'J S WV FH'] },
    { id: 'defensive-2',    level: 'intermediate', name: 'Make Them Miss',         min: [4, 7, 10], pace: 44, parts: ['FB S', 'BB FH', 'FD FH BD S', 'J S DK FU BU'] },
    { id: 'triple-2',       level: 'intermediate', name: 'Three and Three',        min: [4, 6, 9], pace: 46, parts: ['J S J', 'FH BH FH', 'J S J FH BH FH'] },
    { id: 'weaving-2',      level: 'intermediate', name: 'Roll and Hook',          min: [5, 7, 10], pace: 42, parts: ['WV FH', 'WV BH', 'J S FH WV', 'J S FH WV BH'] },
    { id: 'intermediate-1', level: 'intermediate', name: 'Never Stand Still',      min: [5, 8, 10], pace: 44, parts: ['J S', 'J S DK', 'WV WV', 'J S DK WV WV'] },
    // ---- advanced: body shots, steps, doubles, blocks that lead somewhere
    { id: 'block',          level: 'advanced',     name: 'Shield and Strike',      min: [4, 7, 10], pace: 46, parts: ['FB BB', 'FB S', 'BB FH', 'J S FB S BB FH'] },
    { id: 'body-straight',  level: 'advanced',     name: 'Straight to the Ribs',   min: [4, 7, 10], pace: 44, parts: ['Jb', 'Sb', 'J Jb', 'J S Jb Sb'] },
    { id: 'body-hook',      level: 'advanced',     name: 'Hook Low, Hook High',    min: [3, 6, 9], pace: 44, parts: ['J S', 'FHb', 'FHb FH', 'J S FHb FH'] },
    { id: 'body-upper',     level: 'advanced',     name: 'Dig Deep',               min: [3, 6, 9], pace: 44, parts: ['J S', 'BUb', 'FUb BUb', 'J S FUb BUb'] },
    { id: 'front-back',     level: 'advanced',     name: 'Quick Feet',             min: [4, 6, 9], pace: 44, parts: ['SI J', 'J SB', 'SI J S', 'SI J S SB'] },
    { id: 'sway-back',      level: 'advanced',     name: 'Lean Back, Fire Back',   min: [3, 6, 10], pace: 44, parts: ['SW', 'SW S', 'J S SW', 'J S SW S'] },
    { id: 'double-1',       level: 'advanced',     name: 'Two From One Side',      min: [5, 7, 9], pace: 46, parts: ['J J', 'FHb FH', 'BHb BH', 'J J S FHb FH'] },
    { id: 'double-2',       level: 'advanced',     name: 'Echo',                   min: [5, 8, 10], pace: 46, parts: ['J J S', 'FH FH', 'BU BU', 'J J S FH FH'] },
    { id: 'left-right',     level: 'advanced',     name: 'Hold Your Ground',       min: [5, 7, 9], pace: 46, parts: ['SI J S', 'SB J S', 'FH BH', 'SI J S FH BH'] },
    { id: 'advanced-1',     level: 'advanced',     name: 'The Long One',           min: [5, 8, 10], pace: 48, parts: ['J S FH', 'BU FH', 'WV FHb FH', 'J S FH BU WV FH'] },
    { id: 'advanced-2',     level: 'advanced',     name: 'Full Toolbox',           min: [5, 8, 12], pace: 50, parts: ['J S WV FH', 'BU FH S', 'DK FHb FH', 'J S WV FH BU FH S'] },
    // ---- focus: one part of the body does most of the work
    { id: 'biceps',         level: 'focus',        name: 'Arm Burner',             min: [5, 8, 10], pace: 54, parts: ['J S J S', 'FU BU FU BU', 'J S FU BU', 'J S J S FU BU'] },
    { id: 'waist',          level: 'focus',        name: 'Twist and Turn',         min: [5, 8, 10], pace: 48, parts: ['FH BH', 'FH BH FH BH', 'WV FH BH', 'J S FH BH'] },
    { id: 'hip',            level: 'focus',        name: 'Leg Day',                min: [5, 8, 10], pace: 46, parts: ['DK', 'Jb Sb', 'DK FUb BUb', 'J S DK Jb Sb'] }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
