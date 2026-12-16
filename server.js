const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const ffmpegPath = require('ffmpeg-static');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const ROOT = __dirname;
const SKILLS_DIR = path.join(ROOT, '.agents', 'skills');

const SAFE_SLUG = /^[a-z0-9-]+$/;
const exportJobs = new Map();

function resolveAllowedAudio(urlPath) {
  if (!urlPath || typeof urlPath !== 'string') return null;
  const clean = urlPath.split('?')[0];
  if (clean.startsWith('/output/')) {
    const outRoot = path.resolve(ROOT, 'output');
    const candidate = path.resolve(outRoot, clean.slice('/output/'.length));
    if (candidate.startsWith(outRoot + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  } else if (clean.startsWith('/faceless-shorts/')) {
    const m = clean.match(/^\/faceless-shorts\/([a-z0-9-]+)\/example\/(.+)$/);
    if (m) {
      const exRoot = path.resolve(SKILLS_DIR, 'faceless-shorts', 'styles', m[1], 'example');
      const candidate = path.resolve(exRoot, m[2]);
      if (candidate.startsWith(exRoot + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        return candidate;
      }
    }
  }
  return null;
}

function parseMotionStylesIndex() {
  const skillMdPath = path.join(SKILLS_DIR, 'motion-styles', 'SKILL.md');
  if (!fs.existsSync(skillMdPath)) return [];
  const raw = fs.readFileSync(skillMdPath, 'utf8');
  const styles = [];
  const rowRe = /^\|\s*(\d+)\s*\|\s*\[`([^`]+)`\]\([^)]+\)\s*\|\s*([^|]+)\|\s*([^|]+)\|\s*([^|]+)\|\s*([^|]+)\|/gm;
  let m;
  while ((m = rowRe.exec(raw)) !== null) {
    styles.push({
      number: m[1].trim(),
      slug: m[2].trim(),
      name: m[3].trim(),
      family: m[4].trim(),
      format: m[5].trim(),
      useFor: m[6].trim(),
    });
  }
  return styles;
}

function extractMotionStyleHtml(slug) {
  if (!SAFE_SLUG.test(slug)) return null;
  const styleMdPath = path.join(SKILLS_DIR, 'motion-styles', 'styles', slug, 'STYLE.md');
  if (!fs.existsSync(styleMdPath)) return null;
  const md = fs.readFileSync(styleMdPath, 'utf8');
  const match = md.match(/REFERENCE SOURCE[\s\S]*?```html\r?\n([\s\S]*?)\r?\n```/);
  if (!match) return null;
  let html = match[1];
  if (!/^\s*<!doctype\s+html>/i.test(html)) {
    html = '<!doctype html>\n' + html;
  }
  return html;
}

function parseFrontmatter(md) {
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return {};
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const idx = line.indexOf(':');
    if (idx > 0) {
      const k = line.slice(0, idx).trim();
      const v = line.slice(idx + 1).trim();
      meta[k] = v;
    }
  }
  return meta;
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/motion-styles', (_req, res) => {
  res.json(parseMotionStylesIndex());
});

app.get('/api/motion-styles/:slug', (req, res) => {
  const { slug } = req.params;
  if (!SAFE_SLUG.test(slug)) return res.status(400).json({ error: 'Invalid slug' });
  const styleMdPath = path.join(SKILLS_DIR, 'motion-styles', 'styles', slug, 'STYLE.md');
  if (!fs.existsSync(styleMdPath)) return res.status(404).json({ error: 'Style not found' });
  const markdown = fs.readFileSync(styleMdPath, 'utf8');
  res.json({ slug, markdown });
});

app.get('/motion-styles/:slug/preview', (req, res) => {
  const { slug } = req.params;
  const html = extractMotionStyleHtml(slug);
  if (!html) return res.status(404).send('Motion style preview not found');
  res.type('text/html; charset=utf-8').send(html);
});

app.get('/api/faceless-shorts', (_req, res) => {
  const stylesRoot = path.join(SKILLS_DIR, 'faceless-shorts', 'styles');
  if (!fs.existsSync(stylesRoot)) return res.json([]);
  const dirs = fs.readdirSync(stylesRoot, { withFileTypes: true }).filter((d) => d.isDirectory());
  const items = dirs.map((d) => {
    const slug = d.name;
    const scriptPath = path.join(stylesRoot, slug, 'example', 'script.json');
    let title = slug;
    let lineCount = 0;
    if (fs.existsSync(scriptPath)) {
      try {
        const script = JSON.parse(fs.readFileSync(scriptPath, 'utf8'));
        title = script.title || slug;
        lineCount = Array.isArray(script.lines) ? script.lines.length : 0;
      } catch {}
    }
    return {
      slug,
      title,
      lineCount,
      hasStyleSheet: fs.existsSync(path.join(stylesRoot, slug, 'style-sheet.png')),
      hasExample: fs.existsSync(path.join(stylesRoot, slug, 'example', 'index.html')),
    };
  });
  res.json(items);
});

function makeSilentWavBuffer() {
  const sampleRate = 24000;
  const numSamples = 2400; // 0.1s silence
  const buf = Buffer.alloc(44 + numSamples * 2);
  buf.write('RIFF', 0);
  buf.writeUInt32LE(36 + numSamples * 2, 4);
  buf.write('WAVE', 8);
  buf.write('fmt ', 12);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(sampleRate, 24);
  buf.writeUInt32LE(sampleRate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write('data', 36);
  buf.writeUInt32LE(numSamples * 2, 40);
  return buf;
}

const SILENT_WAV = makeSilentWavBuffer();

app.get('/favicon.ico', (_req, res) => {
  res.type('image/svg+xml').send(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#141418"/><polygon points="24,18 50,32 24,46" fill="#ffd60a"/></svg>'
  );
});

app.get('/faceless-shorts/:slug/example/data/mix.wav', (req, res) => {
  const { slug } = req.params;
  if (!SAFE_SLUG.test(slug)) return res.status(400).send('Invalid slug');
  const wavPath = path.join(SKILLS_DIR, 'faceless-shorts', 'styles', slug, 'example', 'data', 'mix.wav');
  if (fs.existsSync(wavPath)) {
    return res.sendFile('mix.wav', { root: path.dirname(wavPath), dotfiles: 'allow' });
  }
  res.setHeader('Content-Type', 'audio/wav');
  res.send(SILENT_WAV);
});

app.use('/faceless-shorts/:slug/example', (req, res, next) => {
  const { slug } = req.params;
  if (!SAFE_SLUG.test(slug)) return res.status(400).send('Invalid slug');
  if (req.originalUrl.endsWith('/example')) {
    return res.redirect(301, req.originalUrl + '/');
  }
  const dir = path.join(SKILLS_DIR, 'faceless-shorts', 'styles', slug, 'example');
  if (!fs.existsSync(dir)) return res.status(404).send('Example not found');
  return express.static(dir, { dotfiles: 'allow' })(req, res, next);
});

app.get('/faceless-shorts/:slug/style-sheet.png', (req, res) => {
  const { slug } = req.params;
  if (!SAFE_SLUG.test(slug)) return res.status(400).send('Invalid slug');
  const styleDir = path.join(SKILLS_DIR, 'faceless-shorts', 'styles', slug);
  const img = path.join(styleDir, 'style-sheet.png');
  if (!fs.existsSync(img)) return res.status(404).send('Style sheet not found');
  res.sendFile('style-sheet.png', { root: styleDir, dotfiles: 'allow' });
});

app.get('/api/ai-video-editor/styles', (_req, res) => {
  const idxPath = path.join(SKILLS_DIR, 'ai-video-editor', 'styles', 'index.json');
  if (!fs.existsSync(idxPath)) return res.json([]);
  res.json(JSON.parse(fs.readFileSync(idxPath, 'utf8')));
});

app.get('/api/skills', (_req, res) => {
  if (!fs.existsSync(SKILLS_DIR)) return res.json([]);
  const dirs = fs.readdirSync(SKILLS_DIR, { withFileTypes: true }).filter((d) => d.isDirectory());
  const skills = dirs
    .filter((d) => fs.existsSync(path.join(SKILLS_DIR, d.name, 'SKILL.md')))
    .map((d) => {
      const md = fs.readFileSync(path.join(SKILLS_DIR, d.name, 'SKILL.md'), 'utf8');
      const fm = parseFrontmatter(md);
      return {
        id: d.name,
        name: fm.name || d.name,
        description: fm.description || '',
      };
    });
  res.json(skills);
});

app.get('/api/skills/:name', (req, res) => {
  const { name } = req.params;
  if (!SAFE_SLUG.test(name)) return res.status(400).json({ error: 'Invalid skill name' });
  const mdPath = path.join(SKILLS_DIR, name, 'SKILL.md');
  if (!fs.existsSync(mdPath)) return res.status(404).json({ error: 'Skill not found' });
  res.json({ id: name, markdown: fs.readFileSync(mdPath, 'utf8') });
});

app.get('/api/outputs', (_req, res) => {
  const outDir = path.join(ROOT, 'output');
  if (!fs.existsSync(outDir)) return res.json([]);
  const entries = fs.readdirSync(outDir, { withFileTypes: true });
  const files = [];
  const coveredMp4s = new Set();
  for (const d of entries) {
    if (d.isFile() && d.name.endsWith('.html')) {
      const full = path.join(outDir, d.name);
      const html = fs.readFileSync(full, 'utf8');
      const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
      const metaMatch = html.match(/<p class="meta">([^<]+)<\/p>/i);
      const slug = d.name.replace(/\.html?$/i, '');
      const mp4Name = `${slug}.mp4`;
      const hasMp4 = fs.existsSync(path.join(outDir, mp4Name));
      if (hasMp4) coveredMp4s.add(mp4Name);
      const voMatch = html.match(/\/output\/([a-z0-9._-]+\.wav)/i);
      const audioRel = voMatch && fs.existsSync(path.join(outDir, voMatch[1])) ? voMatch[1] : null;
      files.push({
        file: d.name,
        slug,
        title: titleMatch ? titleMatch[1] : d.name,
        meta: metaMatch ? metaMatch[1] : 'Generated video',
        url: `/output/${encodeURIComponent(d.name)}`,
        mp4Name,
        hasMp4,
        downloadUrl: hasMp4 ? `/api/outputs/download?file=${encodeURIComponent(mp4Name)}` : null,
        audioDownloadUrl: audioRel ? `/api/outputs/download?file=${encodeURIComponent(audioRel)}` : null,
      });
    } else if (d.isDirectory()) {
      const idxPath = path.join(outDir, d.name, 'index.html');
      if (!fs.existsSync(idxPath)) continue;
      const html = fs.readFileSync(idxPath, 'utf8');
      const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
      let meta = 'Faceless Shorts project';
      const scriptPath = path.join(outDir, d.name, 'script.json');
      if (fs.existsSync(scriptPath)) {
        try {
          const sc = JSON.parse(fs.readFileSync(scriptPath, 'utf8'));
          const lineCount = Array.isArray(sc.lines) ? sc.lines.length : 0;
          meta = sc.style === 'blender-3d'
            ? `3D Story Short (Pixar-style WebGL) · 9:16 · ${lineCount} shots · Audio mix`
            : `Faceless Short (${sc.style || 'custom'}) · 9:16 · ${lineCount} shots · Audio mix`;
        } catch {}
      }
      const mp4Name = `${d.name}.mp4`;
      const hasMp4 = fs.existsSync(path.join(outDir, mp4Name));
      if (hasMp4) coveredMp4s.add(mp4Name);
      const mixRel = `${d.name}/data/mix.wav`;
      const hasMix = fs.existsSync(path.join(outDir, mixRel));
      const bundleName = 'blender-markandeya-project.tar.gz';
      const hasBundle = d.name === 'blender-3d-markandeya' && fs.existsSync(path.join(outDir, bundleName));
      files.push({
        file: `${d.name}/`,
        slug: d.name,
        title: titleMatch ? titleMatch[1] : d.name,
        meta,
        url: `/output/${encodeURIComponent(d.name)}/`,
        mp4Name,
        hasMp4,
        downloadUrl: hasMp4 ? `/api/outputs/download?file=${encodeURIComponent(mp4Name)}` : null,
        audioDownloadUrl: hasMix ? `/api/outputs/download?file=${encodeURIComponent(mixRel)}` : null,
        projectBundleUrl: hasBundle ? `/api/outputs/download?file=${encodeURIComponent(bundleName)}` : null,
      });
    }
  }
  for (const d of entries) {
    if (d.isFile() && d.name.endsWith('.mp4') && !coveredMp4s.has(d.name)) {
      const slug = d.name.replace(/\.mp4$/i, '');
      files.push({
        file: d.name,
        slug,
        title: slug,
        meta: 'Rendered MP4 video',
        url: `/output/${encodeURIComponent(d.name)}`,
        mp4Name: d.name,
        hasMp4: true,
        downloadUrl: `/api/outputs/download?file=${encodeURIComponent(d.name)}`,
        audioDownloadUrl: null,
      });
    }
  }
  res.json(files);
});

app.get('/api/outputs/download', (req, res) => {
  const rel = String(req.query.file || '');
  const outRoot = path.resolve(ROOT, 'output');
  const target = path.resolve(outRoot, rel);
  if (!rel || !target.startsWith(outRoot + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
    return res.status(404).send('File not found');
  }
  const safeName = path.basename(target).replace(/[^a-z0-9._-]/gi, '_') || 'video.mp4';
  res.download(target, safeName);
});

const rawOctet = express.raw({ type: 'application/octet-stream', limit: '35mb' });

app.post('/api/export/start', express.json({ limit: '1mb' }), (req, res) => {
  if (!ffmpegPath || !fs.existsSync(ffmpegPath)) {
    return res.status(500).send('ffmpeg binary not available');
  }
  const rawName = path.basename(String(req.body?.fileName || 'video.mp4')).replace(/[^a-z0-9._-]/gi, '-');
  const fileName = rawName.toLowerCase().endsWith('.mp4') ? rawName : `${rawName}.mp4`;
  const fps = Math.max(12, Math.min(60, Number(req.body?.fps) || 24));
  const audioFile = resolveAllowedAudio(req.body?.audioPath);
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vid-export-'));
  const outDir = path.join(ROOT, 'output');
  fs.mkdirSync(outDir, { recursive: true });
  const outPath = path.join(outDir, fileName);
  const tmpOutPath = path.join(tmpDir, fileName);
  const id = crypto.randomUUID();
  exportJobs.set(id, {
    id,
    fileName,
    fps,
    audioFile,
    clientAudioFile: null,
    tmpDir,
    tmpOutPath,
    outPath,
    ff: null,
    donePromise: null,
    stderr: '',
    createdAt: Date.now(),
  });
  res.json({ id, fileName });
});

app.post('/api/export/:id/audio', rawOctet, (req, res) => {
  const job = exportJobs.get(req.params.id);
  if (!job) return res.status(404).send('Export job not found');
  const wavPath = path.join(job.tmpDir, 'sfx.wav');
  fs.writeFileSync(wavPath, req.body);
  job.clientAudioFile = wavPath;
  res.json({ ok: true });
});

app.post('/api/export/:id/begin', (req, res) => {
  const job = exportJobs.get(req.params.id);
  if (!job) return res.status(404).send('Export job not found');
  if (job.ff) return res.json({ ok: true });

  const args = ['-y', '-f', 'image2pipe', '-vcodec', 'mjpeg', '-r', String(job.fps), '-i', 'pipe:0'];
  const inputs = [];
  if (job.clientAudioFile && fs.existsSync(job.clientAudioFile)) inputs.push(job.clientAudioFile);
  if (job.audioFile && fs.existsSync(job.audioFile)) inputs.push(job.audioFile);

  if (inputs.length === 1) {
    args.push('-i', inputs[0], '-map', '0:v', '-map', '1:a');
  } else if (inputs.length === 2) {
    args.push(
      '-i', inputs[0],
      '-i', inputs[1],
      '-filter_complex',
      '[1:a]aformat=channel_layouts=stereo:sample_rates=48000,volume=0.5[bg];[2:a]aformat=channel_layouts=stereo:sample_rates=48000,volume=1.05[vo];[bg][vo]amix=inputs=2:duration=longest:dropout_transition=0:normalize=0,alimiter=limit=0.95[a]',
      '-map', '0:v',
      '-map', '[a]'
    );
  }

  args.push(
    '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2',
    '-c:v', 'libx264',
    '-pix_fmt', 'yuv420p',
    '-crf', '20',
    '-preset', 'veryfast'
  );
  if (inputs.length > 0) {
    args.push('-c:a', 'aac', '-b:a', '192k', '-shortest');
  }
  args.push('-movflags', '+faststart', job.tmpOutPath || job.outPath);

  const ff = spawn(ffmpegPath, args, { stdio: ['pipe', 'ignore', 'pipe'] });
  job.ff = ff;
  job.exited = false;
  job.exitCode = null;
  job.stdinErr = null;
  ff.stdin.on('error', (err) => {
    job.stdinErr = err;
  });
  ff.stderr.on('data', (chunk) => {
    job.stderr = (job.stderr + chunk.toString()).slice(-4000);
  });
  job.donePromise = new Promise((resolve, reject) => {
    ff.on('error', (err) => {
      job.exited = true;
      reject(err);
    });
    ff.on('close', (code) => {
      job.exited = true;
      job.exitCode = code;
      if (code === 0) resolve();
      else reject(new Error(`ffmpeg exited ${code}: ${job.stderr}`));
    });
  });
  res.json({ ok: true });
});

app.post('/api/export/:id/frame', rawOctet, async (req, res) => {
  const job = exportJobs.get(req.params.id);
  if (!job || !job.ff) return res.status(404).send('Export job not ready');
  if (job.exited || job.stdinErr) {
    return res.status(500).send(`ffmpeg stopped early (${job.exitCode}): ${job.stderr || job.stdinErr?.message || ''}`);
  }
  if (!req.body || !req.body.length) return res.json({ ok: true });
  try {
    if (!job.ff.stdin.write(req.body)) {
      await new Promise((resolve, reject) => {
        const onDrain = () => { cleanup(); resolve(); };
        const onErr = (err) => { cleanup(); reject(err); };
        const onClose = () => { cleanup(); reject(new Error(job.stderr || 'ffmpeg closed during frame write')); };
        const cleanup = () => {
          job.ff.stdin.off('drain', onDrain);
          job.ff.stdin.off('error', onErr);
          job.ff.off('close', onClose);
        };
        job.ff.stdin.once('drain', onDrain);
        job.ff.stdin.once('error', onErr);
        job.ff.once('close', onClose);
      });
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).send(String(err));
  }
});

app.post('/api/export/:id/finish', async (req, res) => {
  const job = exportJobs.get(req.params.id);
  if (!job || !job.ff) return res.status(404).send('Export job not ready');
  try {
    if (!job.ff.stdin.destroyed && !job.ff.stdin.writableEnded) {
      job.ff.stdin.end();
    }
    await job.donePromise;
    if (job.tmpOutPath && fs.existsSync(job.tmpOutPath)) {
      fs.copyFileSync(job.tmpOutPath, job.outPath);
    }
    res.json({
      ok: true,
      fileName: job.fileName,
      url: `/output/${encodeURIComponent(job.fileName)}`,
      downloadUrl: `/api/outputs/download?file=${encodeURIComponent(job.fileName)}`,
    });
  } catch (err) {
    console.error('[export] failed:', err);
    res.status(500).send(String(err));
  } finally {
    exportJobs.delete(job.id);
    fs.rmSync(job.tmpDir, { recursive: true, force: true });
  }
});

const OUTPUT_DIR = path.join(ROOT, 'output');
fs.mkdirSync(OUTPUT_DIR, { recursive: true });
app.use('/assets/fonts', express.static(path.join(SKILLS_DIR, 'ai-video-editor', 'assets', 'fonts'), { dotfiles: 'allow' }));
app.use('/vendor/three', express.static(path.join(SKILLS_DIR, 'faceless-shorts', 'styles', 'deep-dive', 'example', 'vendor'), { dotfiles: 'allow' }));
app.use('/output', (req, res, next) => {
  if (req.method === 'GET' && !req.path.endsWith('/')) {
    const cleanRel = decodeURIComponent(req.path).replace(/^\/+/, '');
    const candidate = path.resolve(OUTPUT_DIR, cleanRel);
    if (candidate.startsWith(OUTPUT_DIR + path.sep) && fs.existsSync(candidate) && fs.statSync(candidate).isDirectory()) {
      const qIdx = req.originalUrl.indexOf('?');
      const qs = qIdx >= 0 ? req.originalUrl.slice(qIdx) : '';
      return res.redirect(301, `/output/${cleanRel}/${qs}`);
    }
  }
  return express.static(OUTPUT_DIR, { dotfiles: 'allow' })(req, res, next);
});
app.use(express.static(path.join(ROOT, 'public')));

app.listen(PORT, HOST, () => {
  console.log(`AI Video Skills server listening on http://${HOST}:${PORT}`);
});
