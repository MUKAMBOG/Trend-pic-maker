import { computeAsciiGrid, getLayoutMetrics, getTargetCanvasSize, renderAsciiToCanvas } from "./asciiEngine.js";

function pickMimeType() {
  for (const type of ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"]) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return "";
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

export function previewAnimationOnCanvas(canvas, source, settings, onDone) {
  const { width, height } = getTargetCanvasSize(source, settings.aspectRatio, settings);
  const m = getLayoutMetrics(width, height, settings, source);
  const cachedGrid = computeAsciiGrid(source, settings, m.artW, m.artH);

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
    const cachedGrid = computeAsciiGrid(source, settings, m.artW, m.artH);
    const animStyle = settings.animStyle || "typing";

    renderAsciiToCanvas(canvas, source, settings, { revealProgress: 0.01, animStyle, cachedGrid });

    const stream = canvas.captureStream(30);
    const mimeType = pickMimeType();
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_000_000 })
      : new MediaRecorder(stream);

    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data?.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      downloadBlob(new Blob(chunks, { type: mimeType || "video/webm" }), `trend-${animStyle}-${Date.now()}.webm`);
      onStatus("Animation exported (.webm)!");
      resolve();
    };

    recorder.onerror = (err) => reject(err);

    const totalMs = Number(settings.animDuration) || 4500;
    const animMs = Math.max(1500, totalMs - 800);
    const start = performance.now();

    recorder.start(100);
    onStatus("Recording animation... (0%)");

    function step(now) {
      const elapsed = now - start;
      const progress = Math.min(1, elapsed / animMs);
      renderAsciiToCanvas(canvas, source, settings, { revealProgress: progress, animStyle, cachedGrid });
      onStatus(`Recording animation... (${Math.min(100, Math.round((elapsed / totalMs) * 100))}%)`);

      if (elapsed < totalMs) {
        requestAnimationFrame(step);
      } else {
        renderAsciiToCanvas(canvas, source, settings, { revealProgress: 1, animStyle, cachedGrid });
        recorder.stop();
      }
    }

    requestAnimationFrame(step);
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

    const stream = canvas.captureStream(30);
    const mimeType = pickMimeType();
    const recorder = mimeType
      ? new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 6_500_000 })
      : new MediaRecorder(stream);

    const chunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data?.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      videoEl.loop = wasLooping;
      downloadBlob(new Blob(chunks, { type: mimeType || "video/webm" }), `trend-ascii-video-${Date.now()}.webm`);
      onStatus("Motion Video exported (.webm)!");
      resolve();
    };

    recorder.onerror = (err) => {
      videoEl.loop = wasLooping;
      reject(err);
    };

    let stopped = false;
    const finish = () => {
      if (stopped) return;
      stopped = true;
      videoEl.pause();
      if (recorder.state !== "inactive") recorder.stop();
    };

    function drawLoop() {
      if (stopped) return;
      renderAsciiToCanvas(canvas, videoEl, settings);
      const pct = videoEl.duration ? Math.min(100, Math.round((videoEl.currentTime / videoEl.duration) * 100)) : 0;
      onStatus(`Recording Motion Video... (${pct}%)`);
      if (videoEl.ended) finish();
      else requestAnimationFrame(drawLoop);
    }

    videoEl.onended = finish;
    recorder.start(100);
    videoEl.play().then(() => requestAnimationFrame(drawLoop)).catch((err) => {
      finish();
      reject(err);
    });
  });
}
