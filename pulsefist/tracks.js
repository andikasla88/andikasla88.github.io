/* tracks.js — the MP3 table for FABLE PULSEFIST.
 *
 * GENERATED FILE. Do not hand-edit: run
 *     python3 tools/analyze_tracks.py
 * after putting your MP3s in music/. The analyser decodes each file with ffmpeg,
 * measures tempo (spectral-flux onsets + autocorrelation), finds the first
 * downbeat of a solid section (`start`, seconds) and counts the usable 4/4 bars
 * that follow it (`bars`).
 *
 * The rows below carry the measured BPMs of the nine reference tracks. Their
 * `start` values are placeholders (0) until the analyser has been run against
 * your own copies of the files. If a file is missing or will not play, the game
 * falls back to the built-in synth score at the same tempo.
 */
window.TRACKS = [
  { id: 'reggae-punchy',   file: 'music/reggae-punchy.mp3',   title: 'Reggae Punchy',   artist: '', genre: 'Reggae',    bpm: 93.10,  start: 0, bars: 38 },
  { id: 'whip',            file: 'music/whip.mp3',            title: 'Whip',            artist: '', genre: 'Hip-hop',   bpm: 94.85,  start: 0, bars: 38 },
  { id: 'smooth-afro',     file: 'music/smooth-afro.mp3',     title: 'Smooth Afro',     artist: '', genre: 'Afrobeat',  bpm: 102.85, start: 0, bars: 38 },
  { id: 'upbeat-rock',     file: 'music/upbeat-rock.mp3',     title: 'Upbeat Rock',     artist: '', genre: 'Rock',      bpm: 103.35, start: 0, bars: 38 },
  { id: 'disco-funk',      file: 'music/disco-funk.mp3',      title: 'Disco Funk',      artist: '', genre: 'Disco',     bpm: 116.80, start: 0, bars: 38 },
  { id: 'disco-diva',      file: 'music/disco-diva.mp3',      title: 'Disco Diva',      artist: '', genre: 'Disco',     bpm: 120.20, start: 0, bars: 38 },
  { id: 'upbeat-2',        file: 'music/upbeat-2.mp3',        title: 'Upbeat 2',        artist: '', genre: 'Pop',       bpm: 120.20, start: 0, bars: 38 },
  { id: 'afrobeat-disco',  file: 'music/afrobeat-disco.mp3',  title: 'Afrobeat Disco',  artist: '', genre: 'Afrobeat',  bpm: 121.60, start: 0, bars: 38 },
  { id: 'brothers-of-old', file: 'music/brothers-of-old.mp3', title: 'Brothers of Old', artist: '', genre: 'Cinematic', bpm: 125.25, start: 0, bars: 38 }
];
