#!/usr/bin/env node
/**
 * Free local neural voiceover + word timing generator using Kokoro-82M (`kokoro-js`).
 *
 * Usage:
 *   node scripts/voiceover.mjs --script output/script.json --out output/narration.wav --timing output/timing.json
 *   node scripts/voiceover.mjs --text "First line.|Second line." --out output/narration.wav
 *   node scripts/voiceover.mjs --list-voices
 *
 * script.json format:
 *   {
 *     "voice": "am_michael",
 *     "speed": 1.05,
 *     "lead": 0.25,
 *     "gap": 0.32,
 *     "outro": 1.2,
 *     "lines": [
 *       { "id": "hook", "text": "How big do black holes get?", "gap": 0.3 },
 *       { "id": "earth", "text": "Start with Earth..." }
 *     ]
 *   }
 */
import fs from 'fs';
import path from 'path';

const SR = 24000;
const VOICES = {
  am_michael: 'US male, steady explainer (default)',
  am_puck: 'US male, lively, playful',
  am_fenrir: 'US male, deeper',
  am_onyx: 'US male, low',
  af_heart: 'US female, warm',
  af_bella: 'US female, bright',
  af_nicole: 'US female, soft and close',
  bm_george: 'UK male, documentary',
  bm_fable: 'UK male, storyteller',
  bf_emma: 'UK female, calm',
};

function parseArgs(argv) {
  const opts = {
    script: null,
    text: null,
    out: 'output/narration.wav',
    timing: null,
    voice: null,
    speed: null,
    listVoices: false,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--list-voices') opts.listVoices = true;
    else if (a === '--script') opts.script = argv[++i];
    else if (a === '--text') opts.text = argv[++i];
    else if (a === '--out' || a === '-o') opts.out = argv[++i];
    else if (a === '--timing') opts.timing = argv[++i];
    else if (a === '--voice' || a === '-v') opts.voice = argv[++i];
    else if (a === '--speed' || a === '-s') opts.speed = parseFloat(argv[++i]);
    else throw new Error(`Unknown option: ${a}`);
  }
  return opts;
}

function trimAudio(samples, thr = 0.008) {
  let start = 0;
  while (start < samples.length && Math.abs(samples[start]) <= thr) start++;
  let end = samples.length - 1;
  while (end > start && Math.abs(samples[end]) <= thr) end--;
  if (start >= end) return samples;
  const a = Math.max(0, start - Math.floor(0.012 * SR));
  const b = Math.min(samples.length, end + Math.floor(0.03 * SR));
  return samples.slice(a, b);
}

function writeWav(filePath, floats, sr) {
  const numSamples = floats.length;
  const buf = Buffer.alloc(44 + numSamples * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + numSamples * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(numSamples * 2, 40);
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, floats[i]));
    buf.writeInt16LE(s < 0 ? s * 32768 : s * 32767, 44 + i * 2);
  }
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, buf);
}

const opts = parseArgs(process.argv.slice(2));
if (opts.help) {
  console.log(`Usage:
  node scripts/voiceover.mjs --script output/script.json [--out output/narration.wav] [--timing output/timing.json]
  node scripts/voiceover.mjs --text "Line one.|Line two." [--voice am_michael] [--speed 1.05]
  node scripts/voiceover.mjs --list-voices`);
  process.exit(0);
}
if (opts.listVoices) {
  for (const [k, desc] of Object.entries(VOICES)) console.log(`${k.padEnd(12)} ${desc}`);
  process.exit(0);
}

let cfg;
if (opts.script) {
  cfg = JSON.parse(fs.readFileSync(path.resolve(opts.script), 'utf8'));
} else if (opts.text) {
  const parts = opts.text.split('|').map((s) => s.trim()).filter(Boolean);
  cfg = { lines: parts.map((text, idx) => ({ id: `line_${idx + 1}`, text })) };
} else {
  throw new Error('Provide --script <path.json> or --text "Line 1.|Line 2." (see --help)');
}

const voice = opts.voice || cfg.voice || 'am_michael';
const speed = opts.speed || cfg.speed || 1.05;
const leadSec = cfg.lead ?? 0.25;
const defaultGap = cfg.gap ?? 0.32;
const outroSec = cfg.outro ?? 1.2;

const { KokoroTTS } = await import('kokoro-js');
console.log(`Loading Kokoro-82M (q8, cpu) with voice "${voice}" @ ${speed}x...`);
const tts = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', {
  dtype: 'q8',
  device: 'cpu',
});

const chunks = [new Float32Array(Math.floor(leadSec * SR))];
let cursor = leadSec;
const timings = [];

for (let i = 0; i < cfg.lines.length; i++) {
  const raw = typeof cfg.lines[i] === 'string' ? { text: cfg.lines[i] } : cfg.lines[i];
  const id = raw.id || `line_${i + 1}`;
  const isLast = i === cfg.lines.length - 1;
  const gapAfter = raw.gap ?? raw.gapAfter ?? (isLast ? outroSec : defaultGap);

  const out = await tts.generate(raw.text, { voice, speed });
  const trimmed = trimAudio(out.audio);
  const dur = trimmed.length / SR;
  const start = cursor;
  const end = cursor + dur;

  const words = raw.text.split(/\s+/).filter(Boolean);
  const weights = words.map((w, idx) => {
    const clean = w.replace(/[^a-zA-Z0-9]/g, '').length;
    let extra = 2.5;
    if (w.endsWith(',')) extra += 2.5;
    else if (/[.?!]$/.test(w) && idx < words.length - 1) extra += 4.0;
    return Math.max(1, clean) + extra;
  });
  const totalW = weights.reduce((a, b) => a + b, 0) || 1;
  let wc = start;
  const wordTimings = words.map((w, idx) => {
    const wd = (dur * weights[idx]) / totalW;
    const item = { w, s: Number(wc.toFixed(3)), e: Number((wc + wd * 0.92).toFixed(3)) };
    wc += wd;
    return item;
  });

  timings.push({ id, text: raw.text, start: Number(start.toFixed(3)), end: Number(end.toFixed(3)), words: wordTimings });
  console.log(`${id.padEnd(12)} ${start.toFixed(2)} - ${end.toFixed(2)}  ${raw.text}`);

  chunks.push(trimmed);
  chunks.push(new Float32Array(Math.floor(gapAfter * SR)));
  cursor = end + gapAfter;
}

const totalLen = chunks.reduce((a, c) => a + c.length, 0);
const merged = new Float32Array(totalLen);
let off = 0;
let peak = 0;
for (const c of chunks) {
  for (let i = 0; i < c.length; i++) {
    const v = c[i];
    if (Math.abs(v) > peak) peak = Math.abs(v);
    merged[off++] = v;
  }
}
const norm = peak > 0 ? 0.9 / peak : 1;
for (let i = 0; i < merged.length; i++) merged[i] *= norm;

const outWav = path.resolve(opts.out);
const outTiming = path.resolve(opts.timing || outWav.replace(/\.wav$/i, '.timing.json'));
writeWav(outWav, merged, SR);
const totalDur = Number((merged.length / SR).toFixed(3));
fs.mkdirSync(path.dirname(outTiming), { recursive: true });
fs.writeFileSync(outTiming, JSON.stringify({ duration: totalDur, voice, speed, lines: timings }, null, 2));
console.log(`Saved ${outWav} (${totalDur}s) and ${outTiming}`);
