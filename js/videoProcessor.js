import {
  computeAsciiGrid,
  getLayoutMetrics,
  getTargetCanvasSize,
  precomputeGridColors,
  renderAsciiToCanvas
} from "./asciiEngine.js";

function pickFormat(preferred = "auto") {
  const mp4Types = [
    "video/mp4;codecs=avc1.42E01E",
    "video/mp4;codecs=h264",
    "video/mp4"
  ];
  const webmTypes = [
    "video/webm;codecs=vp8",
    "video/webm;codecs=vp9",
    "video/webm"
  ];

  const tryList = (list, ext) => {
    for (const mimeType of list) {
      if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(mimeType)) {
        return { mimeType, ext };
      }
    }
    return null;
  };

  if (preferred === "mp4") {
    return tryList(mp4Types, "mp4") || tryList(webmTypes, "webm") || { mimeType: "", ext: "webm" };
  }
  if (preferred === "webm") {
    return tryList(webmTypes, "webm") || tryList(mp4Types, "mp4") || { mimeType: "", ext: "webm" };
  }
  return tryList(mp4Types, "mp4") || tryList(webmTypes, "webm") || { mimeType: "", ext: "webm" };
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function stopStream(stream) {
  if (!stream) return;
  stream.getTracks().forEach((t) => {
    try { t.stop(); } catch {}
  });
}

export function previewAnimationOnCanvas(canvas, source, settings, onDone) {
  const { width, height } = getTargetCanvasSize(source, settings.aspectRatio, settings);
  const m = getLayoutMetrics(width, height, settings, source);
  const cachedGrid = precomputeGridColors(computeAsciiGrid(source, settings, m.artW, m.artH), settings);

  const animDuration = Number(settings.animDuration) || 4500;
  const animMs = Math.max(1500, animDuration - 800);
  const start = performance.now();
  let cancelled = false;

  function step(now) {
    if (cancelled) return;
    const elapsed = now - start;
    const progress = Math.min(1, elapsed / animMs);
    renderAsciiToCanvas(canvas, source, settings, {
      revealProgress: progress,
      animStyle: settings.animStyle,
      cachedGrid
    });
    if (elapsed < animDuration) {
      requestAnimationFrame(step);
    } else {
      renderAsciiToCanvas(canvas, source, settings, { revealProgress: 1, cachedGrid });
      if (onDone) onDone();
    }
  }

  requestAnimationFrame(step);
  return () => { cancelled = true; };
}

export function recordTypingRevealReel(canvas, source, settings, onStatus) {
  return new Promise((resolve, reject) => {
    if (!source) return reject(new Error("No media loaded."));
    if (typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
      return reject(new Error("MediaRecorder not supported in this browser."));
    }

    const { width, height } = getTargetCanvasSize(source, settings.aspectRatio, settings);
    const m = getLayoutMetrics(width, height, settings, source);
    const cachedGrid = precomputeGridColors(computeAsciiGrid(source, settings, m.artW, m.artH), settings);
    const animStyle = settings.animStyle || "typing";

    renderAsciiToCanvas(canvas, source, settings, { revealProgress: 0.01, animStyle, cachedGrid });

    const stream = canvas.captureStream(24);
    const { mimeType, ext } = pickFormat(settings.videoFormat);
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_500_000 })
      : new MediaRecorder(stream);

    const chunks = [];
    let settled = false;
    let rafId = 0;

    const cleanup = () => {
      if (rafId) cancelAnimationFrame(rafId);
      stopStream(stream);
    };

    recorder.ondataavailable = (e) => {
      if (e.data?.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      cleanup();
      if (chunks.length === 0) {
        return reject(new Error("Recorded video was empty."));
      }
      downloadBlob(new Blob(chunks, { type: mimeType || `video/${ext}` }), `trend-${animStyle}-${Date.now()}.${ext}`);
      onStatus(`Animation exported (.${ext})!`);
      resolve();
    };

    recorder.onerror = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err?.error || err || new Error("Recording failed."));
    };

    const totalMs = Number(settings.animDuration) || 4500;
    const animMs = Math.max(1500, totalMs - 800);
    const start = performance.now();

    recorder.start(250);
    onStatus("Recording animation... (0%)");

    function step(now) {
      if (settled) return;
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / animMs);
      renderAsciiToCanvas(canvas, source, settings, { revealProgress: progress, animStyle, cachedGrid });
      onStatus(`Recording animation... (${Math.min(100, Math.round((elapsed / totalMs) * 100))}%)`);

      if (elapsed < totalMs) {
        rafId = requestAnimationFrame(step);
      } else {
        renderAsciiToCanvas(canvas, source, settings, { revealProgress: 1, animStyle, cachedGrid });
        try {
          if (recorder.state !== "inactive") recorder.stop();
        } catch (err) {
          if (!settled) {
            settled = true;
            cleanup();
            reject(err);
          }
        }
        setTimeout(() => {
          if (!settled) {
            settled = true;
            cleanup();
            if (chunks.length > 0) {
              downloadBlob(new Blob(chunks, { type: mimeType || `video/${ext}` }), `trend-${animStyle}-${Date.now()}.${ext}`);
              onStatus(`Animation exported (.${ext})!`);
              resolve();
            } else {
              reject(new Error("Export timed out."));
            }
          }
        }, 2500);
      }
    }

    rafId = requestAnimationFrame(step);
  });
}

export function recordLiveMotionVideo(canvas, videoEl, settings, onStatus) {
  return new Promise((resolve, reject) => {
    if (!videoEl?.src) return reject(new Error("No video loaded."));
    if (typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") {
      return reject(new Error("MediaRecorder not supported in this browser."));
    }

    const wasLooping = videoEl.loop;
    videoEl.loop = false;
    videoEl.pause();
    videoEl.currentTime = 0;

    renderAsciiToCanvas(canvas, videoEl, settings);

    const stream = canvas.captureStream(24);
    const { mimeType, ext } = pickFormat(settings.videoFormat);
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_000_000 })
      : new MediaRecorder(stream);

    const chunks = [];
    let settled = false;
    let stopped = false;

    const cleanup = () => {
      videoEl.loop = wasLooping;
      stopStream(stream);
    };

    recorder.ondataavailable = (e) => {
      if (e.data?.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      if (settled) return;
      settled = true;
      cleanup();
      downloadBlob(new Blob(chunks, { type: mimeType || `video/${ext}` }), `trend-ascii-video-${Date.now()}.${ext}`);
      onStatus(`Motion Video exported (.${ext})!`);
      resolve();
    };

    recorder.onerror = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      reject(err?.error || err || new Error("Recording failed."));
    };

    const finish = () => {
      if (stopped) return;
      stopped = true;
      videoEl.pause();
      if (recorder.state !== "inactive") recorder.stop();
    };

    function drawLoop() {
      if (stopped || settled) return;
      renderAsciiToCanvas(canvas, videoEl, settings);
      const pct = videoEl.duration ? Math.min(100, Math.round((videoEl.currentTime / videoEl.duration) * 100)) : 0;
      onStatus(`Recording Motion Video... (${pct}%)`);
      if (videoEl.ended) finish();
      else requestAnimationFrame(drawLoop);
    }

    videoEl.onended = finish;
    recorder.start(250);
    videoEl.play().then(() => requestAnimationFrame(drawLoop)).catch((err) => {
      finish();
      if (!settled) {
        settled = true;
        cleanup();
        reject(err);
      }
    });
  });
}
