import { DEFAULT_SETTINGS, PRESETS, loadCustomPreset, saveCustomPreset } from "./presets.js";
import { exportAsciiSvg, renderAsciiToCanvas } from "./asciiEngine.js";
import { previewAnimationOnCanvas, recordLiveMotionVideo, recordTypingRevealReel } from "./videoProcessor.js";

const $ = (id) => document.getElementById(id);

const ui = {
  fileInput: $("fileInput"),
  btnUpload: $("btnUpload"),
  btnDropUpload: $("btnDropUpload"),
  btnDemo: $("btnDemo"),
  btnDropDemo: $("btnDropDemo"),
  btnSplit: $("btnSplit"),
  btnReset: $("btnReset"),
  btnCopyTxt: $("btnCopyTxt"),
  btnExportSvg: $("btnExportSvg"),
  btnExportPng: $("btnExportPng"),
  btnSavePreset: $("btnSavePreset"),
  stageWrap: $("stageWrap"),
  previewCanvas: $("previewCanvas"),
  dropOverlay: $("dropOverlay"),
  splitHandle: $("splitHandle"),
  sourceVideo: $("sourceVideo"),
  videoBar: $("videoBar"),
  btnPlayPause: $("btnPlayPause"),
  videoScrub: $("videoScrub"),
  videoTime: $("videoTime"),
  btnGrabFrame: $("btnGrabFrame"),
  exportStatus: $("exportStatus"),
  presetGrid: $("presetGrid"),
  rampMode: $("rampMode"),
  customTextField: $("customTextField"),
  customText: $("customText"),
  colsSlider: $("colsSlider"),
  colsVal: $("colsVal"),
  chkEnhance: $("chkEnhance"),
  chkEdge: $("chkEdge"),
  chkInvert: $("chkInvert"),
  chkGlow: $("chkGlow"),
  contrastSlider: $("contrastSlider"),
  contrastVal: $("contrastVal"),
  brightnessSlider: $("brightnessSlider"),
  brightnessVal: $("brightnessVal"),
  gammaSlider: $("gammaSlider"),
  gammaVal: $("gammaVal"),
  aspectRatio: $("aspectRatio"),
  fitMode: $("fitMode"),
  animStyle: $("animStyle"),
  animDuration: $("animDuration"),
  videoFormat: $("videoFormat"),
  chkWindowFrame: $("chkWindowFrame"),
  chkLineNumbers: $("chkLineNumbers"),
  frameTitle: $("frameTitle"),
  watermarkText: $("watermarkText"),
  bgColor: $("bgColor"),
  fgColor: $("fgColor"),
  btnPreviewAnim: $("btnPreviewAnim"),
  btnTypingReel: $("btnTypingReel"),
  btnRecordVideo: $("btnRecordVideo"),
  btnZoomOut: $("btnZoomOut"),
  btnZoomIn: $("btnZoomIn"),
  btnZoomFit: $("btnZoomFit"),
  zoomVal: $("zoomVal")
};

let settings = { ...DEFAULT_SETTINGS };
let currentSource = null;
let isVideoMode = false;
let splitActive = false;
let splitRatio = 0.5;
let lastGrid = null;
let videoAnimId = null;
let isBusyRecording = false;
let activeObjectUrl = null;
let pendingFrame = false;
let cancelPreviewAnim = null;
let zoomLevel = 1;
let panX = 0;
let panY = 0;

function applyZoom(nextZoom) {
  zoomLevel = Math.max(0.5, Math.min(4, Number(nextZoom.toFixed(2))));
  if (zoomLevel <= 1) {
    panX = 0;
    panY = 0;
  }
  ui.zoomVal.textContent = zoomLevel === 1 ? "Fit" : `${Math.round(zoomLevel * 100)}%`;
  ui.previewCanvas.style.transform = zoomLevel === 1 && panX === 0 && panY === 0
    ? ""
    : `translate(${panX}px, ${panY}px) scale(${zoomLevel})`;
  ui.previewCanvas.style.cursor = zoomLevel > 1 ? "grab" : "default";
}

function setStatus(msg, timeoutMs = 4000) {
  if (!msg) {
    ui.exportStatus.classList.add("hidden");
    return;
  }
  ui.exportStatus.textContent = msg;
  ui.exportStatus.classList.remove("hidden");
  clearTimeout(setStatus._t);
  if (timeoutMs > 0) {
    setStatus._t = setTimeout(() => ui.exportStatus.classList.add("hidden"), timeoutMs);
  }
}

function formatTime(sec) {
  if (!Number.isFinite(sec)) return "00:00";
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function syncControls() {
  ui.rampMode.value = settings.rampMode;
  ui.customText.value = settings.customText;
  ui.customTextField.classList.toggle("hidden", settings.rampMode !== "custom");
  ui.colsSlider.value = settings.cols;
  ui.colsVal.textContent = settings.cols;

  ui.chkEnhance.checked = settings.enhance;
  ui.chkEdge.checked = settings.edge;
  ui.chkInvert.checked = settings.invert;
  ui.chkGlow.checked = settings.glow;

  ui.contrastSlider.value = settings.contrast;
  ui.contrastVal.textContent = Number(settings.contrast).toFixed(2);
  ui.brightnessSlider.value = settings.brightness;
  ui.brightnessVal.textContent = settings.brightness;
  ui.gammaSlider.value = settings.gamma;
  ui.gammaVal.textContent = Number(settings.gamma).toFixed(2);

  ui.aspectRatio.value = settings.aspectRatio;
  ui.fitMode.value = settings.fitMode;
  ui.animStyle.value = settings.animStyle;
  ui.animDuration.value = String(settings.animDuration);
  ui.videoFormat.value = settings.videoFormat;
  ui.chkWindowFrame.checked = settings.windowFrame;
  ui.chkLineNumbers.checked = settings.lineNumbers;
  ui.frameTitle.value = settings.frameTitle;
  ui.watermarkText.value = settings.watermarkText;
  ui.bgColor.value = settings.bgColor;
  ui.fgColor.value = settings.fgColor;

  document.querySelectorAll(".preset-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.presetId === settings.presetId);
  });
}

function renderNow() {
  if (!currentSource || isBusyRecording) return;
  lastGrid = renderAsciiToCanvas(ui.previewCanvas, currentSource, settings, {
    splitRatio: splitActive ? splitRatio : null
  });
}

function scheduleRender() {
  if (pendingFrame) return;
  pendingFrame = true;
  requestAnimationFrame(() => {
    pendingFrame = false;
    renderNow();
  });
}

function renderPresets() {
  ui.presetGrid.innerHTML = "";
  const list = [...PRESETS];
  const saved = loadCustomPreset();
  if (saved) list.push({ id: "mySaved", name: "★ Saved", patch: saved });

  for (const p of list) {
    const btn = document.createElement("button");
    btn.className = "preset-btn";
    btn.textContent = p.name;
    btn.dataset.presetId = p.id;
    btn.addEventListener("click", () => {
      settings = { ...settings, ...p.patch, presetId: p.id };
      syncControls();
      scheduleRender();
    });
    ui.presetGrid.appendChild(btn);
  }
}

function createDemoPortrait() {
  const c = document.createElement("canvas");
  c.width = 720;
  c.height = 900;
  const ctx = c.getContext("2d");

  const bgGrad = ctx.createRadialGradient(360, 320, 40, 360, 450, 560);
  bgGrad.addColorStop(0, "#2b2d42");
  bgGrad.addColorStop(0.6, "#141625");
  bgGrad.addColorStop(1, "#06070d");
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 720, 900);

  const rimGrad = ctx.createRadialGradient(480, 290, 20, 460, 320, 260);
  rimGrad.addColorStop(0, "rgba(56, 189, 248, 0.55)");
  rimGrad.addColorStop(1, "rgba(56, 189, 248, 0)");
  ctx.fillStyle = rimGrad;
  ctx.fillRect(0, 0, 720, 900);

  ctx.fillStyle = "#1e293b";
  ctx.beginPath();
  ctx.moveTo(110, 900);
  ctx.quadraticCurveTo(150, 620, 360, 600);
  ctx.quadraticCurveTo(570, 620, 610, 900);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = "#e2e8f0";
  ctx.beginPath();
  ctx.moveTo(285, 610);
  ctx.lineTo(360, 730);
  ctx.lineTo(435, 610);
  ctx.closePath();
  ctx.fill();

  const neckGrad = ctx.createLinearGradient(300, 460, 420, 620);
  neckGrad.addColorStop(0, "#e2a483");
  neckGrad.addColorStop(1, "#9c6348");
  ctx.fillStyle = neckGrad;
  ctx.fillRect(305, 470, 110, 155);

  const faceGrad = ctx.createRadialGradient(325, 330, 30, 365, 370, 210);
  faceGrad.addColorStop(0, "#ffcfb3");
  faceGrad.addColorStop(0.55, "#d89572");
  faceGrad.addColorStop(1, "#6f3f2b");
  ctx.fillStyle = faceGrad;
  ctx.beginPath();
  ctx.ellipse(360, 355, 132, 168, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.ellipse(360, 240, 146, 95, -0.05, Math.PI, Math.PI * 2);
  ctx.quadraticCurveTo(510, 320, 488, 370);
  ctx.quadraticCurveTo(465, 275, 360, 265);
  ctx.quadraticCurveTo(255, 275, 232, 370);
  ctx.quadraticCurveTo(210, 320, 214, 240);
  ctx.fill();

  ctx.strokeStyle = "#f8fafc";
  ctx.lineWidth = 8;
  ctx.fillStyle = "rgba(14, 165, 233, 0.25)";
  ctx.beginPath();
  ctx.roundRect(262, 318, 82, 50, 12);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(376, 318, 82, 50, 12);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(344, 338);
  ctx.lineTo(376, 338);
  ctx.stroke();

  ctx.fillStyle = "#0f172a";
  ctx.beginPath();
  ctx.arc(303, 343, 10, 0, Math.PI * 2);
  ctx.arc(417, 343, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#ffffff";
  ctx.beginPath();
  ctx.arc(307, 339, 3.5, 0, Math.PI * 2);
  ctx.arc(421, 339, 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = "#8a4f36";
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(360, 355);
  ctx.lineTo(352, 410);
  ctx.lineTo(372, 414);
  ctx.stroke();

  ctx.strokeStyle = "#7c3b29";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(360, 440, 42, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  return c;
}

function stopVideoLoop() {
  if (videoAnimId) {
    cancelAnimationFrame(videoAnimId);
    videoAnimId = null;
  }
}

function startVideoLoop() {
  stopVideoLoop();
  function tick() {
    if (!isVideoMode || ui.sourceVideo.paused || ui.sourceVideo.ended) return;
    renderNow();
    if (ui.sourceVideo.duration) {
      ui.videoScrub.value = (ui.sourceVideo.currentTime / ui.sourceVideo.duration) * 100;
      ui.videoTime.textContent = `${formatTime(ui.sourceVideo.currentTime)} / ${formatTime(ui.sourceVideo.duration)}`;
    }
    videoAnimId = requestAnimationFrame(tick);
  }
  videoAnimId = requestAnimationFrame(tick);
}

function loadDemo() {
  stopVideoLoop();
  ui.sourceVideo.pause();
  isVideoMode = false;
  ui.videoBar.classList.add("hidden");
  ui.btnRecordVideo.disabled = true;
  ui.dropOverlay.classList.add("hidden");
  currentSource = createDemoPortrait();
  renderNow();
}

function handleFile(file) {
  if (!file) return;
  if (activeObjectUrl) URL.revokeObjectURL(activeObjectUrl);
  activeObjectUrl = URL.createObjectURL(file);

  if (file.type.startsWith("video/")) {
    stopVideoLoop();
    isVideoMode = true;
    ui.sourceVideo.src = activeObjectUrl;
    ui.sourceVideo.load();
    ui.sourceVideo.onloadeddata = () => {
      ui.dropOverlay.classList.add("hidden");
      ui.videoBar.classList.remove("hidden");
      ui.btnRecordVideo.disabled = false;
      currentSource = ui.sourceVideo;
      ui.sourceVideo.currentTime = 0;
      ui.videoScrub.value = 0;
      ui.videoTime.textContent = `00:00 / ${formatTime(ui.sourceVideo.duration)}`;
      ui.btnPlayPause.textContent = "▶ Play";
      renderNow();
    };
  } else if (file.type.startsWith("image/")) {
    stopVideoLoop();
    ui.sourceVideo.pause();
    isVideoMode = false;
    ui.videoBar.classList.add("hidden");
    ui.btnRecordVideo.disabled = true;

    const img = new Image();
    img.onload = () => {
      ui.dropOverlay.classList.add("hidden");
      currentSource = img;
      renderNow();
    };
    img.src = activeObjectUrl;
  } else {
    setStatus("Unsupported file type.");
  }
}

function downloadUrl(url, filename) {
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function exportPng() {
  if (!currentSource) return setStatus("Load a photo or video first.");
  renderNow();
  downloadUrl(ui.previewCanvas.toDataURL("image/png"), `trend-pic-${Date.now()}.png`);
  setStatus("PNG saved.");
}

function exportSvg() {
  if (!currentSource) return setStatus("Load a photo or video first.");
  const url = URL.createObjectURL(new Blob([exportAsciiSvg(currentSource, settings)], { type: "image/svg+xml;charset=utf-8" }));
  downloadUrl(url, `trend-pic-${Date.now()}.svg`);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  setStatus("SVG saved.");
}

async function copyAsciiText() {
  if (!lastGrid) return setStatus("Load a photo or video first.");
  try {
    await navigator.clipboard.writeText(lastGrid.text);
    setStatus("ASCII text copied.");
  } catch {
    setStatus("Clipboard blocked by browser.");
  }
}

ui.btnUpload.addEventListener("click", () => ui.fileInput.click());
ui.btnDropUpload.addEventListener("click", () => ui.fileInput.click());
ui.btnDemo.addEventListener("click", loadDemo);
ui.btnDropDemo.addEventListener("click", loadDemo);

ui.fileInput.addEventListener("change", (e) => {
  if (e.target.files?.[0]) {
    handleFile(e.target.files[0]);
    ui.fileInput.value = "";
  }
});

ui.stageWrap.addEventListener("dragover", (e) => {
  e.preventDefault();
  ui.stageWrap.classList.add("drag-over");
});
ui.stageWrap.addEventListener("dragleave", () => ui.stageWrap.classList.remove("drag-over"));
ui.stageWrap.addEventListener("drop", (e) => {
  e.preventDefault();
  ui.stageWrap.classList.remove("drag-over");
  if (e.dataTransfer.files?.[0]) handleFile(e.dataTransfer.files[0]);
});

ui.btnSplit.addEventListener("click", () => {
  splitActive = !splitActive;
  ui.btnSplit.classList.toggle("active", splitActive);
  ui.splitHandle.classList.toggle("hidden", !splitActive);
  if (splitActive) ui.splitHandle.style.left = `${splitRatio * 100}%`;
  scheduleRender();
});

let draggingSplit = false;
ui.splitHandle.addEventListener("mousedown", () => { draggingSplit = true; });
window.addEventListener("mouseup", () => { draggingSplit = false; });
window.addEventListener("mousemove", (e) => {
  if (!draggingSplit || !splitActive) return;
  const rect = ui.previewCanvas.getBoundingClientRect();
  if (rect.width <= 0) return;
  splitRatio = Math.max(0.05, Math.min(0.95, (e.clientX - rect.left) / rect.width));
  const wrapRect = ui.stageWrap.getBoundingClientRect();
  ui.splitHandle.style.left = `${((rect.left + rect.width * splitRatio - wrapRect.left) / wrapRect.width) * 100}%`;
  scheduleRender();
});

ui.btnPlayPause.addEventListener("click", () => {
  if (!isVideoMode) return;
  if (ui.sourceVideo.paused) {
    ui.sourceVideo.play();
    ui.btnPlayPause.textContent = "❚❚ Pause";
    startVideoLoop();
  } else {
    ui.sourceVideo.pause();
    ui.btnPlayPause.textContent = "▶ Play";
    stopVideoLoop();
    scheduleRender();
  }
});

ui.videoScrub.addEventListener("input", () => {
  if (!isVideoMode || !ui.sourceVideo.duration) return;
  ui.sourceVideo.pause();
  ui.btnPlayPause.textContent = "▶ Play";
  stopVideoLoop();
  ui.sourceVideo.currentTime = (Number(ui.videoScrub.value) / 100) * ui.sourceVideo.duration;
});

ui.sourceVideo.addEventListener("seeked", () => {
  if (isVideoMode && ui.sourceVideo.paused) {
    ui.videoTime.textContent = `${formatTime(ui.sourceVideo.currentTime)} / ${formatTime(ui.sourceVideo.duration)}`;
    scheduleRender();
  }
});

ui.btnGrabFrame.addEventListener("click", exportPng);

function bind(el, key, parse = (v) => v, onAfter = null) {
  el.addEventListener("input", () => {
    settings[key] = parse(el.type === "checkbox" ? el.checked : el.value);
    if (onAfter) onAfter();
    scheduleRender();
  });
}

bind(ui.rampMode, "rampMode", (v) => v, () => {
  ui.customTextField.classList.toggle("hidden", settings.rampMode !== "custom");
});
bind(ui.customText, "customText");
bind(ui.colsSlider, "cols", Number, () => { ui.colsVal.textContent = settings.cols; });
bind(ui.chkEnhance, "enhance");
bind(ui.chkEdge, "edge");
bind(ui.chkInvert, "invert");
bind(ui.chkGlow, "glow");
bind(ui.contrastSlider, "contrast", Number, () => { ui.contrastVal.textContent = Number(settings.contrast).toFixed(2); });
bind(ui.brightnessSlider, "brightness", Number, () => { ui.brightnessVal.textContent = settings.brightness; });
bind(ui.gammaSlider, "gamma", Number, () => { ui.gammaVal.textContent = Number(settings.gamma).toFixed(2); });
bind(ui.aspectRatio, "aspectRatio");
bind(ui.fitMode, "fitMode");
bind(ui.animStyle, "animStyle");
bind(ui.animDuration, "animDuration", Number);
bind(ui.videoFormat, "videoFormat");
bind(ui.chkWindowFrame, "windowFrame");
bind(ui.chkLineNumbers, "lineNumbers");
bind(ui.frameTitle, "frameTitle");
bind(ui.watermarkText, "watermarkText");
bind(ui.bgColor, "bgColor");
bind(ui.fgColor, "fgColor", (v) => {
  settings.colorMode = "mono";
  return v;
});

ui.btnReset.addEventListener("click", () => {
  settings = { ...DEFAULT_SETTINGS };
  syncControls();
  scheduleRender();
  setStatus("Reset to defaults.");
});

ui.btnSavePreset.addEventListener("click", () => {
  saveCustomPreset(settings);
  ui.btnZoomIn.addEventListener("click", () => applyZoom(zoomLevel + 0.25));
ui.btnZoomOut.addEventListener("click", () => applyZoom(zoomLevel - 0.25));
ui.btnZoomFit.addEventListener("click", () => applyZoom(1));

ui.stageWrap.addEventListener("wheel", (e) => {
  if (!currentSource) return;
  e.preventDefault();
  applyZoom(zoomLevel + (e.deltaY < 0 ? 0.2 : -0.2));
}, { passive: false });

let panning = false;
let panStartX = 0;
let panStartY = 0;
ui.previewCanvas.addEventListener("mousedown", (e) => {
  if (zoomLevel <= 1 || draggingSplit) return;
  panning = true;
  panStartX = e.clientX - panX;
  panStartY = e.clientY - panY;
  ui.previewCanvas.style.cursor = "grabbing";
});
window.addEventListener("mouseup", () => {
  if (panning) {
    panning = false;
    ui.previewCanvas.style.cursor = zoomLevel > 1 ? "grab" : "default";
  }
});
window.addEventListener("mousemove", (e) => {
  if (!panning) return;
  panX = e.clientX - panStartX;
  panY = e.clientY - panStartY;
  ui.previewCanvas.style.transform = `translate(${panX}px, ${panY}px) scale(${zoomLevel})`;
});

// Init
renderPresets();
  syncControls();
  setStatus("Preset saved.");
});

ui.btnExportPng.addEventListener("click", exportPng);
ui.btnExportSvg.addEventListener("click", exportSvg);
ui.btnCopyTxt.addEventListener("click", copyAsciiText);

ui.btnPreviewAnim.addEventListener("click", () => {
  if (!currentSource || isBusyRecording) return setStatus("Load a photo or video first.");
  if (cancelPreviewAnim) {
    cancelPreviewAnim();
    cancelPreviewAnim = null;
    ui.btnPreviewAnim.textContent = "▶ Preview";
    renderNow();
    return;
  }
  ui.btnPreviewAnim.textContent = "■ Stop";
  cancelPreviewAnim = previewAnimationOnCanvas(ui.previewCanvas, currentSource, settings, () => {
    cancelPreviewAnim = null;
    ui.btnPreviewAnim.textContent = "▶ Preview";
  });
});

ui.btnTypingReel.addEventListener("click", async () => {
  if (!currentSource || isBusyRecording) return setStatus("Load a photo or video first.");
  if (cancelPreviewAnim) {
    cancelPreviewAnim();
    cancelPreviewAnim = null;
    ui.btnPreviewAnim.textContent = "▶ Preview";
  }
  isBusyRecording = true;
  ui.btnPreviewAnim.disabled = true;
  ui.btnTypingReel.disabled = true;
  ui.btnRecordVideo.disabled = true;
  try {
    await recordTypingRevealReel(ui.previewCanvas, currentSource, settings, (s) => setStatus(s, 0));
    setStatus("Animation exported.");
  } catch (err) {
    setStatus(err.message);
  } finally {
    isBusyRecording = false;
    ui.btnPreviewAnim.disabled = false;
    ui.btnTypingReel.disabled = false;
    ui.btnRecordVideo.disabled = !isVideoMode;
    renderNow();
  }
});

ui.btnRecordVideo.addEventListener("click", async () => {
  if (!isVideoMode || isBusyRecording) return;
  isBusyRecording = true;
  stopVideoLoop();
  ui.btnTypingReel.disabled = true;
  ui.btnRecordVideo.disabled = true;
  try {
    await recordLiveMotionVideo(ui.previewCanvas, ui.sourceVideo, settings, (s) => setStatus(s, 0));
    setStatus("Motion video exported.");
  } catch (err) {
    setStatus(err.message);
  } finally {
    isBusyRecording = false;
    ui.btnTypingReel.disabled = false;
    ui.btnRecordVideo.disabled = false;
    ui.btnPlayPause.textContent = "▶ Play";
    renderNow();
  }
});

window.addEventListener("keydown", (e) => {
  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
  if (e.code === "Space" && isVideoMode) {
    e.preventDefault();
    ui.btnPlayPause.click();
  } else if (e.key.toLowerCase() === "s") {
    e.preventDefault();
    exportPng();
  } else if (e.key.toLowerCase() === "c") {
    e.preventDefault();
    copyAsciiText();
  }
});

ui.btnZoomIn.addEventListener("click", () => applyZoom(zoomLevel + 0.25));
ui.btnZoomOut.addEventListener("click", () => applyZoom(zoomLevel - 0.25));
ui.btnZoomFit.addEventListener("click", () => applyZoom(1));

ui.stageWrap.addEventListener("wheel", (e) => {
  if (!currentSource) return;
  e.preventDefault();
  applyZoom(zoomLevel + (e.deltaY < 0 ? 0.2 : -0.2));
}, { passive: false });

let panning = false;
let panStartX = 0;
let panStartY = 0;
ui.previewCanvas.addEventListener("mousedown", (e) => {
  if (zoomLevel <= 1 || draggingSplit) return;
  panning = true;
  panStartX = e.clientX - panX;
  panStartY = e.clientY - panY;
  ui.previewCanvas.style.cursor = "grabbing";
});
window.addEventListener("mouseup", () => {
  if (panning) {
    panning = false;
    ui.previewCanvas.style.cursor = zoomLevel > 1 ? "grab" : "default";
  }
});
window.addEventListener("mousemove", (e) => {
  if (!panning) return;
  panX = e.clientX - panStartX;
  panY = e.clientY - panStartY;
  ui.previewCanvas.style.transform = `translate(${panX}px, ${panY}px) scale(${zoomLevel})`;
});

// Init
renderPresets();
syncControls();
