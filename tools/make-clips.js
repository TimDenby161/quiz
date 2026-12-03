// Makes the ready-to-play music clips for questions that have both `audio` and `clip`.
//
//   1. Put the full songs in songs/ (it is git-ignored, so they never get uploaded).
//   2. Run:  node tools/make-clips.js
//
// For each question it writes <clip>.mp3 (the effect, played with the question)
// and <clip>-reveal.mp3 (the plain song, played at the reveal). Needs ffmpeg.

const fs = require("fs");
const path = require("path");
const { execFileSync, spawnSync } = require("child_process");

const root = path.join(__dirname, "..");
global.window = {};
require(path.join(root, "questions.js"));
const QUIZ = window.QUIZ;

const songsDir = path.join(root, "songs");
const songFiles = fs.readdirSync(songsDir).filter((f) => /\.(mp3|m4a|aac|wav|ogg|flac)$/i.test(f));

// same idea as the host's matching, but apostrophes are dropped so "Marys" matches "mary's"
const norm = (s) => String(s).toLowerCase().replace(/['’]/g, "").replace(/&/g, " and ")
  .replace(/[^a-z0-9 ]+/g, " ").replace(/\b(the|a|an)\b/g, " ").replace(/\s+/g, " ").trim();
function fileFor(song) {
  const f = songFiles.find((k) => norm(k.replace(/\.[a-z0-9]+$/i, "")).includes(norm(song)));
  if (!f) throw new Error(`No file in songs/ for "${song}"`);
  return path.join(songsDir, f);
}

const ff = (args) => execFileSync("ffmpeg", ["-hide_banner", "-loglevel", "error", "-y", ...args]);

// where the music actually starts (skips leading silence quieter than -35 dB)
function soundStart(file) {
  const log = spawnSync("ffmpeg", ["-hide_banner", "-t", "60", "-i", file, "-af", "silencedetect=noise=-35dB:d=0.3", "-f", "null", "-"]).stderr.toString();
  const start = log.match(/silence_start: ([\d.]+)/), end = log.match(/silence_end: ([\d.]+)/);
  return start && Number(start[1]) < 0.05 && end ? Number(end[1]) : 0;
}

// one part of a clip: trim + effect, as an ffmpeg filter on input [i]
function partFilter(i, a, file, plain, multi) {
  // effect can be one name or a list, e.g. ["underwater", "reverse"]; rate overrides the chipmunk/slow speed
  const effects = plain ? [] : [].concat(a.effect || []);
  const intro = effects.includes("intro");
  let start = a.start ?? (intro ? 0 : 30);
  if (intro) start += soundStart(file);
  let length = a.length ?? (intro ? 1.5 : 12);
  if (plain) length = multi ? 10 : Math.min(Math.max(length, 12), 15);
  const f = [`atrim=start=${start}:duration=${length}`, "asetpts=PTS-STARTPTS", "aresample=44100"];
  // in a mix, even out each song first so a quiet one isn't drowned
  if (multi) f.push("loudnorm=I=-16:TP=-2", "aresample=44100");
  if (plain && multi) f.push("afade=t=out:st=9.4:d=0.6", "apad=pad_dur=0.8"); // a gap between the songs
  for (const e of effects) {
    if (e === "reverse") f.push("areverse");
    if (e === "chipmunk") f.push(`asetrate=44100*${a.rate || 1.75}`, "aresample=44100");
    if (e === "slow") f.push(`asetrate=44100*${a.rate || 0.6}`, "aresample=44100");
    if (e === "underwater") f.push("lowpass=f=380", "lowpass=f=380", "volume=2.5");
  }
  return `[${i}:a]${f.join(",")}[p${i}]`;
}

function make(parts, out, plain) {
  const files = parts.map((a) => fileFor(a.song));
  const chains = parts.map((a, i) => partFilter(i, a, files[i], plain, parts.length > 1));
  const sep = plain && parts.length > 1; // reveal of a mash-up: each song on its own, one after the other
  const mix = sep
    ? `${parts.map((_, i) => `[p${i}]`).join("")}concat=n=${parts.length}:v=0:a=1,asetpts=N/SR/TB[m]`
    : parts.length > 1
    ? `${parts.map((_, i) => `[p${i}]`).join("")}amix=inputs=${parts.length}:duration=longest:normalize=0,volume=0.6[m]`
    : `[p0]anull[m]`;
  const filter = `${chains.join(";")};${mix};[m]loudnorm=I=-14:TP=-1.5,aresample=44100,afade=t=in:d=0.05,areverse,afade=t=in:d=0.3,areverse[o]`;
  ff([...files.flatMap((f) => ["-i", f]), "-filter_complex", filter, "-map", "[o]", "-ac", "2", "-b:a", "160k", out]);
}

let made = 0;
QUIZ.rounds.forEach((r) => r.questions.forEach((q) => {
  if (!q.audio || !q.clip) return;
  const parts = Array.isArray(q.audio) ? q.audio : [q.audio];
  const base = path.join(root, q.clip);
  fs.mkdirSync(path.dirname(base), { recursive: true });
  make(parts, `${base}.mp3`, false);
  make(parts, `${base}-reveal.mp3`, true);
  console.log(`${q.clip}  ←  ${parts.map((a) => path.basename(fileFor(a.song))).join(" + ")}`);
  made++;
}));
// songs in a match question: each pair's song with a clip gets <clip>.mp3, played plain
function makePlain(a, out) {
  const file = fileFor(a.song), start = a.start ?? 30, length = a.length ?? 25;
  const filter = `[0:a]atrim=start=${start}:duration=${length},asetpts=PTS-STARTPTS,aresample=44100,loudnorm=I=-14:TP=-1.5,aresample=44100,afade=t=in:d=0.3,areverse,afade=t=in:d=1,areverse[o]`;
  ff(["-i", file, "-filter_complex", filter, "-map", "[o]", "-ac", "2", "-b:a", "160k", out]);
  return file;
}
QUIZ.rounds.forEach((r) => r.questions.forEach((q) => {
  if (q.type !== "match") return;
  q.pairs.forEach((p) => {
    const a = p[3];
    if (!a || typeof a !== "object" || !a.clip) return;
    const base = path.join(root, a.clip);
    fs.mkdirSync(path.dirname(base), { recursive: true });
    const file = makePlain(a, `${base}.mp3`);
    console.log(`${a.clip}  ←  ${path.basename(file)}`);
    made++;
  });
}));
console.log(`${made} clips done.`);
