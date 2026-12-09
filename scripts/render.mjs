#!/usr/bin/env node
/**
 * Render any `motion-styles` HTML file (exposing window.seek, window.DURATION, window.scoreSound, window.SFX)
 * into an H.264 + AAC MP4 using headless Chrome (`playwright-core`) and `ffmpeg` (`ffmpeg-static` or system PATH).
 *
 * Usage:
 *   node scripts/render.mjs output/my-video.html
 *   node scripts/render.mjs output/my-video.html --vo output/narration.wav --out output/my-video.mp4 --fps 30
 */
import fs from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { execFileSync, spawn } from 'child_process';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);

function parseArgs(argv) {
  const opts = { html: null, out: null, vo: null, fps: 30, chrome: process.env.CHROME || null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') opts.help = true;
    else if (a === '--out' || a === '-o') opts.out = argv[++i];
    else if (a === '--vo') opts.vo = argv[++i];
    else if (a === '--fps') opts.fps = parseInt(argv[++i], 10);
    else if (a === '--chrome') opts.chrome = argv[++i];
    else if (!a.startsWith('-') && !opts.html) opts.html = a;
    else throw new Error(`Unknown argument: ${a}`);
  }
  return opts;
}

function findFfmpeg() {
  try {
    const p = require('ffmpeg-static');
    if (p && fs.existsSync(p)) return p;
  } catch {}
  try {
    execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return 'ffmpeg';
  } catch {}
  throw new Error('ffmpeg not found. Run `npm install` (for ffmpeg-static) or install ffmpeg on PATH.');
}

function findChrome(explicit) {
  if (explicit && fs.existsSync(explicit)) return explicit;
  const candidates = process.platform === 'darwin'
    ? [
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
        '/Applications/Chromium.app/Contents/MacOS/Chromium',
        '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
      ]
    : process.platform === 'win32'
      ? [
          'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
          'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
        ]
      : [
          '/usr/bin/google-chrome',
          '/usr/bin/google-chrome-stable',
          '/usr/bin/chromium',
          '/usr/bin/chromium-browser',
          '/snap/bin/chromium',
        ];
  for (const p of candidates) {
    if (fs.existsSync(p)) return p;
  }
  return null;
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
  buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24);
  buf.writeUInt32LE(sr * 4, 28);
  buf.writeUInt16LE(4, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(numSamples * 2, 40);
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, floats[i]));
    buf.writeInt16LE(s < 0 ? s * 32768 : s * 32767, 44 + i * 2);
  }
  fs.writeFileSync(filePath, buf);
}

const opts = parseArgs(process.argv.slice(2));
if (opts.help || !opts.html) {
  console.log(`Usage:
  node scripts/render.mjs <input.html> [--out <output.mp4>] [--vo <narration.wav>] [--fps 30] [--chrome <path>]`);
  process.exit(opts.help ? 0 : 1);
}

const htmlPath = path.resolve(opts.html);
if (!fs.existsSync(htmlPath)) throw new Error(`HTML file not found: ${htmlPath}`);
const outMp4 = path.resolve(opts.out || htmlPath.replace(/\.html?$/i, '.mp4'));
const voPath = opts.vo ? path.resolve(opts.vo) : null;
if (voPath && !fs.existsSync(voPath)) throw new Error(`Voiceover file not found: ${voPath}`);

const ffmpegPath = findFfmpeg();
const chromePath = findChrome(opts.chrome);
const { chromium } = await import('playwright-core');

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'video-render-'));
const sfxWav = path.join(tmpDir, 'sfx.wav');

const htmlDir = path.dirname(htmlPath);
const server = http.createServer((req, res) => {
  const reqPath = (req.url || '/').split('?')[0];
  const target = reqPath === '/' ? htmlPath : path.join(htmlDir, reqPath.replace(/^\/+/, ''));
  if (!target.startsWith(htmlDir) || !fs.existsSync(target) || fs.statSync(target).isDirectory()) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const ext = path.extname(target).toLowerCase();
  const mime = ext === '.html' ? 'text/html; charset=utf-8' : ext === '.wav' ? 'audio/wav' : ext === '.js' ? 'application/javascript' : 'application/octet-stream';
  res.writeHead(200, { 'Content-Type': mime });
  fs.createReadStream(target).pipe(res);
});

await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;

const launchOpts = {
  headless: true,
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
};
if (chromePath) launchOpts.executablePath = chromePath;

const browser = await chromium.launch(launchOpts);

try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1400 } });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__ready === true && typeof window.seek === 'function', { timeout: 30000 });

  const duration = await page.evaluate(() => window.DURATION);
  const totalFrames = Math.ceil(duration * opts.fps);
  console.log(`Rendering ${totalFrames} frames (${duration}s @ ${opts.fps}fps) -> ${outMp4}`);

  const hasVo = !!voPath;
  const audioB64 = await page.evaluate(async (vo) => {
    const res = await window.SFX.render(window.scoreSound, window.DURATION, 48000, { voiceover: vo });
    const bytes = new Uint8Array(res.inter.buffer);
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }, hasVo);
  const rawAudio = Buffer.from(audioB64, 'base64');
  writeWav(sfxWav, new Float32Array(rawAudio.buffer, rawAudio.byteOffset, rawAudio.byteLength / 4), 48000);

  const ffArgs = ['-y', '-f', 'image2pipe', '-vcodec', 'png', '-r', String(opts.fps), '-i', 'pipe:0', '-i', sfxWav];
  if (voPath) {
    ffArgs.push(
      '-i', voPath,
      '-filter_complex',
      '[1:a]volume=0.5[bg];[2:a]aformat=channel_layouts=stereo:sample_rates=48000,volume=1.05[vo];[bg][vo]amix=inputs=2:duration=longest:dropout_transition=0:normalize=0,alimiter=limit=0.95[a]',
      '-map', '0:v',
      '-map', '[a]'
    );
  }
  ffArgs.push(
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-crf', '18',
    '-preset', 'medium',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-shortest',
    '-movflags', '+faststart',
    outMp4
  );

  fs.mkdirSync(path.dirname(outMp4), { recursive: true });
  const ff = spawn(ffmpegPath, ffArgs, { stdio: ['pipe', 'inherit', 'inherit'] });
  const ffDone = new Promise((resolve, reject) => {
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`))));
    ff.on('error', reject);
  });

  for (let i = 0; i < totalFrames; i++) {
    const t = i / opts.fps;
    const dataUrl = await page.evaluate((time) => {
      window.seek(time);
      const cvs = document.getElementById('stage') || document.querySelector('canvas');
      return cvs.toDataURL('image/png');
    }, t);
    const png = Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64');
    if (!ff.stdin.write(png)) {
      await new Promise((r) => ff.stdin.once('drain', r));
    }
    if ((i + 1) % 150 === 0 || i + 1 === totalFrames) {
      console.log(`Frame ${i + 1}/${totalFrames}`);
    }
  }
  ff.stdin.end();
  await ffDone;
  console.log(`Done: ${outMp4}`);
} finally {
  await browser.close();
  server.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
