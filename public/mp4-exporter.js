// Browser-to-MP4 deterministic video exporter for Faceless Shorts (window.OP) and Motion Styles (window.seek).
function encodeFloat32StereoWav(interleaved, sampleRate) {
  const numSamples = interleaved.length;
  const buf = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buf);
  const writeStr = (off, s) => { for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i)); };
  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);
  let off = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, interleaved[i]));
    view.setInt16(off, s < 0 ? s * 32768 : s * 32767, true);
    off += 2;
  }
  return new Blob([buf], { type: 'audio/wav' });
}

function resolveUrl(base, rel) {
  try {
    return new URL(rel, base).pathname;
  } catch {
    return rel;
  }
}

export function triggerFileDownload(url, fileName) {
  const a = document.createElement('a');
  a.href = url;
  if (fileName) a.download = fileName;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

export async function exportVideoToMp4({
  videoUrl,
  outputName,
  fps = 24,
  quality = 0.9,
  existingWindow = null,
  onProgress = () => {},
}) {
  let iframe = null;
  let win = existingWindow;

  try {
    if (!win) {
      onProgress({ phase: 'loading', pct: 2, text: 'Loading video renderer...' });
      iframe = document.createElement('iframe');
      const u = new URL(videoUrl, location.origin);
      u.searchParams.set('capture', '1');
      iframe.src = u.pathname + u.search;
      iframe.style.cssText = 'position:fixed;left:-9999px;top:0;width:1080px;height:1920px;border:0;opacity:0;pointer-events:none;';
      document.body.appendChild(iframe);
      await new Promise((resolve, reject) => {
        iframe.onload = resolve;
        iframe.onerror = () => reject(new Error('Failed to load video page'));
      });
      win = iframe.contentWindow;
    }

    // Wait for either window.OP (Faceless Shorts) or window.seek (Motion Styles)
    const deadline = Date.now() + 25000;
    let mode = null;
    while (Date.now() < deadline) {
      if (win.OP?.bootError) throw new Error(win.OP.bootError);
      if (win.OP?.ready) { mode = 'op'; break; }
      if (win.__ready === true && typeof win.seek === 'function') { mode = 'seek'; break; }
      await new Promise((r) => setTimeout(r, 80));
    }
    if (!mode) throw new Error('Video engine did not finish initializing');

    const doc = win.document;
    try { await doc.fonts.ready; } catch {}

    const duration = mode === 'op' ? win.OP.duration() : win.DURATION;
    const canvas = mode === 'op'
      ? doc.getElementById('cv') || doc.querySelector('canvas')
      : doc.getElementById('stage') || doc.querySelector('canvas');
    if (!canvas) throw new Error('Canvas element not found');

    const totalFrames = Math.max(1, Math.ceil(duration * fps));
    const pageUrl = new URL(videoUrl, location.origin).href;

    let audioPath = null;
    if (mode === 'op') {
      audioPath = resolveUrl(pageUrl, 'data/mix.wav');
    } else if (win.VO_SRC) {
      audioPath = resolveUrl(pageUrl, win.VO_SRC);
    }

    let sfxBlob = null;
    if (mode === 'seek' && win.SFX && typeof win.scoreSound === 'function') {
      onProgress({ phase: 'audio', pct: 6, text: 'Rendering soundtrack...' });
      const res = await win.SFX.render(win.scoreSound, duration, 48000, { voiceover: !!audioPath });
      sfxBlob = encodeFloat32StereoWav(res.inter, 48000);
    }

    onProgress({ phase: 'start', pct: 10, text: 'Starting MP4 encoder...' });
    const startRes = await fetch('/api/export/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: outputName,
        fps,
        audioPath,
        hasClientAudio: !!sfxBlob,
      }),
    });
    if (!startRes.ok) throw new Error(await startRes.text());
    const { id } = await startRes.json();

    if (sfxBlob) {
      onProgress({ phase: 'audio', pct: 12, text: 'Uploading soundtrack...' });
      const audioRes = await fetch(`/api/export/${encodeURIComponent(id)}/audio`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: sfxBlob,
      });
      if (!audioRes.ok) throw new Error(await audioRes.text());
    }

    const beginRes = await fetch(`/api/export/${encodeURIComponent(id)}/begin`, { method: 'POST' });
    if (!beginRes.ok) throw new Error(await beginRes.text());

    const drawFrame = (t) => (mode === 'op' ? win.OP.draw(t) : win.seek(t));
    const toJpegBytes = (cvs) =>
      new Promise((resolve, reject) => {
        cvs.toBlob((blob) => {
          if (!blob) return reject(new Error('Failed to encode canvas frame'));
          blob.arrayBuffer().then((ab) => resolve(new Uint8Array(ab)), reject);
        }, 'image/jpeg', quality);
      });

    const BATCH = 12;
    let batch = [];
    const flushBatch = async () => {
      if (!batch.length) return;
      const totalLen = batch.reduce((s, a) => s + a.byteLength, 0);
      const joined = new Uint8Array(totalLen);
      let off = 0;
      for (const arr of batch) {
        joined.set(arr, off);
        off += arr.byteLength;
      }
      batch = [];
      const res = await fetch(`/api/export/${encodeURIComponent(id)}/frame`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: joined,
      });
      if (!res.ok) throw new Error(await res.text());
    };

    for (let i = 0; i < totalFrames; i++) {
      const t = Math.min(duration - 1e-4, i / fps);
      drawFrame(t);
      const bytes = await toJpegBytes(canvas);
      batch.push(bytes);
      if (batch.length >= BATCH || i === totalFrames - 1) {
        await flushBatch();
      }
      if (i % 6 === 0 || i === totalFrames - 1) {
        const pct = 14 + Math.round(((i + 1) / totalFrames) * 82);
        onProgress({
          phase: 'frames',
          pct,
          frame: i + 1,
          totalFrames,
          text: `Rendering MP4: ${pct}% (${i + 1}/${totalFrames} frames)`,
        });
      }
    }

    onProgress({ phase: 'finalize', pct: 98, text: 'Finalizing MP4 file...' });
    const finRes = await fetch(`/api/export/${encodeURIComponent(id)}/finish`, { method: 'POST' });
    if (!finRes.ok) throw new Error(await finRes.text());
    const fin = await finRes.json();
    onProgress({ phase: 'done', pct: 100, text: 'MP4 ready! Downloading...', ...fin });
    triggerFileDownload(fin.downloadUrl, fin.fileName);
    return fin;
  } finally {
    if (iframe) iframe.remove();
  }
}
