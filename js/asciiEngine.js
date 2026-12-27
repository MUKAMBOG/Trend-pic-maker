import { RAMPS } from "./presets.js";

const sampleCanvas = document.createElement("canvas");
const sampleCtx = sampleCanvas.getContext("2d", { willReadFrequently: true });
const glowCanvas = document.createElement("canvas");
const glowCtx = glowCanvas.getContext("2d");

function getSourceDims(source) {
  if (!source) return { width: 1080, height: 1080 };
  if (source instanceof HTMLVideoElement) {
    return { width: source.videoWidth || 1080, height: source.videoHeight || 1080 };
  }
  return {
    width: source.naturalWidth || source.width || 1080,
    height: source.naturalHeight || source.height || 1080
  };
}

export function getTargetCanvasSize(source, aspectRatio) {
  const { width: sw, height: sh } = getSourceDims(source);
  if (aspectRatio === "9:16") return { width: 1080, height: 1920 };
  if (aspectRatio === "4:5") return { width: 1080, height: 1350 };
  if (aspectRatio === "1:1") return { width: 1080, height: 1080 };

  const scale = 1280 / Math.max(sw, sh);
  return {
    width: Math.max(400, Math.round(sw * scale)),
    height: Math.max(400, Math.round(sh * scale))
  };
}

function drawSourceCover(ctx, source, dx, dy, dw, dh) {
  const { width: sw, height: sh } = getSourceDims(source);
  const srcRatio = sw / sh;
  const dstRatio = dw / dh;
  let sx = 0, sy = 0, sWidth = sw, sHeight = sh;

  if (srcRatio > dstRatio) {
    sWidth = sh * dstRatio;
    sx = (sw - sWidth) / 2;
  } else if (srcRatio < dstRatio) {
    sHeight = sw / dstRatio;
    sy = (sh - sHeight) / 2;
  }

  ctx.drawImage(source, sx, sy, sWidth, sHeight, dx, dy, dw, dh);
}

export function computeAsciiGrid(source, settings, artWidth, artHeight) {
  const cols = Math.max(24, Math.min(240, Number(settings.cols) || 110));
  const rows = Math.max(12, Math.round(cols * (artHeight / artWidth) * 0.56));

  sampleCanvas.width = cols;
  sampleCanvas.height = rows;
  sampleCtx.clearRect(0, 0, cols, rows);
  drawSourceCover(sampleCtx, source, 0, 0, cols, rows);

  const data = sampleCtx.getImageData(0, 0, cols, rows).data;
  const total = cols * rows;
  const lumas = new Float32Array(total);

  let minL = 255;
  let maxL = 0;

  for (let i = 0; i < total; i++) {
    const off = i * 4;
    const lum = 0.2126 * data[off] + 0.7152 * data[off + 1] + 0.0722 * data[off + 2];
    lumas[i] = lum;
    if (lum < minL) minL = lum;
    if (lum > maxL) maxL = lum;
  }

  if (settings.enhance && maxL - minL > 18) {
    const invSpan = 255 / (maxL - minL);
    for (let i = 0; i < total; i++) {
      lumas[i] = (lumas[i] - minL) * invSpan;
    }
  }

  let edgeLumas = null;
  if (settings.edge) {
    edgeLumas = new Float32Array(total);
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const idx = y * cols + x;
        const gx =
          -lumas[idx - cols - 1] + lumas[idx - cols + 1] -
          2 * lumas[idx - 1] + 2 * lumas[idx + 1] -
          lumas[idx + cols - 1] + lumas[idx + cols + 1];
        const gy =
          -lumas[idx - cols - 1] - 2 * lumas[idx - cols] - lumas[idx - cols + 1] +
          lumas[idx + cols - 1] + 2 * lumas[idx + cols] + lumas[idx + cols + 1];
        const mag = Math.sqrt(gx * gx + gy * gy) * 0.9;
        edgeLumas[idx] = mag > 255 ? 255 : mag;
      }
    }
  }

  const contrast = Number(settings.contrast) || 1.0;
  const brightness = Number(settings.brightness) || 0;
  const gamma = Number(settings.gamma) || 1.0;
  const invGamma = gamma !== 1.0 ? 1 / gamma : 1.0;
  const ramp = RAMPS[settings.rampMode] || RAMPS.standard;
  const rampMax = ramp.length - 1;
  const isCustom = settings.rampMode === "custom";
  const phrase = settings.customText?.length ? settings.customText : "CODE ART ";
  const phraseLen = phrase.length;

  const rArr = new Uint8Array(total);
  const gArr = new Uint8Array(total);
  const bArr = new Uint8Array(total);
  const lumOut = new Uint8Array(total);
  const lines = new Array(rows);

  for (let y = 0; y < rows; y++) {
    let rowStr = "";
    const rowBase = y * cols;
    for (let x = 0; x < cols; x++) {
      const idx = rowBase + x;
      const off = idx * 4;

      let l = (edgeLumas ? edgeLumas[idx] : lumas[idx]);
      l = (l - 128) * contrast + 128 + brightness;
      if (l < 0) l = 0;
      else if (l > 255) l = 255;

      if (invGamma !== 1.0) l = Math.pow(l / 255, invGamma) * 255;
      if (settings.invert) l = 255 - l;

      const byteL = l < 0 ? 0 : l > 255 ? 255 : l | 0;
      lumOut[idx] = byteL;
      rArr[idx] = data[off];
      gArr[idx] = data[off + 1];
      bArr[idx] = data[off + 2];

      if (isCustom) {
        rowStr += byteL < 26 ? " " : phrase[idx % phraseLen];
      } else {
        rowStr += ramp[((byteL / 255) * rampMax + 0.5) | 0];
      }
    }
    lines[y] = rowStr;
  }

  return {
    cols,
    rows,
    r: rArr,
    g: gArr,
    b: bArr,
    lum: lumOut,
    lines,
    text: lines.join("\n")
  };
}

function cellColor(grid, idx, settings) {
  if (settings.colorMode === "truecolor") {
    const r = grid.r[idx];
    const g = grid.g[idx];
    const b = grid.b[idx];
    if (settings.rampMode === "custom") {
      const a = Math.max(0.22, grid.lum[idx] / 255);
      return `rgba(${r},${g},${b},${a.toFixed(2)})`;
    }
    return `rgb(${r},${g},${b})`;
  }
  if (settings.colorMode === "duotone") {
    const t = grid.lum[idx] / 255;
    const r = (236 * (1 - t) + 34 * t) | 0;
    const g = (72 * (1 - t) + 211 * t) | 0;
    const b = (153 * (1 - t) + 238 * t) | 0;
    return `rgb(${r},${g},${b})`;
  }
  return settings.fgColor || "#e4e4e7";
}

function drawCharacters(ctx, grid, settings, layout, revealProgress) {
  const { artX, artY, cellW, cellH, fontSize, gutterW, winX, artPad } = layout;
  const { cols, rows, lines } = grid;
  const totalChars = cols * rows;
  const maxDrawIdx = Math.floor(totalChars * revealProgress);
  const isMono = settings.colorMode === "mono";

  ctx.font = `700 ${fontSize.toFixed(2)}px "JetBrains Mono", "Fira Code", Consolas, monospace`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";

  if (gutterW > 0) {
    ctx.fillStyle = "rgba(161, 161, 170, 0.35)";
    ctx.font = `500 ${Math.max(6, fontSize * 0.8).toFixed(1)}px Consolas, monospace`;
    for (let y = 0; y < rows && y * cols < maxDrawIdx; y++) {
      ctx.fillText(String(y + 1).padStart(3, "0"), winX + artPad, artY + y * cellH);
    }
    ctx.font = `700 ${fontSize.toFixed(2)}px "JetBrains Mono", "Fira Code", Consolas, monospace`;
  }

  if (isMono) {
    ctx.fillStyle = settings.fgColor || "#e4e4e7";
    for (let y = 0; y < rows; y++) {
      const rowStart = y * cols;
      if (rowStart >= maxDrawIdx) break;
      const limit = Math.min(cols, maxDrawIdx - rowStart);
      const lineText = limit === cols ? lines[y] : lines[y].slice(0, limit);
      if (lineText.trim()) {
        ctx.fillText(lineText, artX, artY + y * cellH);
      }
    }
  } else {
    let lastColor = "";
    for (let y = 0; y < rows; y++) {
      const rowStart = y * cols;
      if (rowStart >= maxDrawIdx) break;
      const limit = Math.min(cols, maxDrawIdx - rowStart);
      const drawY = artY + y * cellH;
      const line = lines[y];

      for (let x = 0; x < limit; x++) {
        const ch = line[x];
        if (ch === " ") continue;
        const c = cellColor(grid, rowStart + x, settings);
        if (c !== lastColor) {
          ctx.fillStyle = c;
          lastColor = c;
        }
        ctx.fillText(ch, artX + x * cellW, drawY);
      }
    }
  }

  if (revealProgress < 1 && maxDrawIdx < totalChars) {
    const cy = Math.floor(maxDrawIdx / cols);
    const cx = maxDrawIdx % cols;
    if (((Date.now() / 220) | 0) % 2 === 0) {
      ctx.fillStyle = settings.fgColor || "#10b981";
      ctx.fillRect(artX + cx * cellW, artY + cy * cellH, Math.max(3, cellW), Math.max(4, cellH));
    }
  }
}

export function getLayoutMetrics(width, height, settings) {
  const hasFrame = Boolean(settings.windowFrame);
  const pad = hasFrame ? Math.round(width * 0.035) : Math.round(width * 0.015);
  const headerH = hasFrame ? Math.round(Math.max(36, width * 0.036)) : 0;
  const footerPad = settings.watermarkText ? Math.round(width * 0.032) : 0;
  const winX = pad;
  const winY = pad;
  const winW = width - pad * 2;
  const winH = height - pad * 2;
  const artPad = hasFrame ? Math.round(width * 0.018) : 0;
  const gutterW = (hasFrame && settings.lineNumbers) ? Math.round(width * 0.045) : 0;
  return {
    hasFrame,
    headerH,
    winX,
    winY,
    winW,
    winH,
    artPad,
    gutterW,
    artX: winX + artPad + gutterW,
    artY: winY + headerH + artPad,
    artW: winW - artPad * 2 - gutterW,
    artH: winH - headerH - artPad * 2 - footerPad
  };
}

export function renderAsciiToCanvas(canvas, source, settings, options = {}) {
  const { width, height } = getTargetCanvasSize(source, settings.aspectRatio);
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext("2d");
  const bg = settings.bgColor || "#070709";
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const m = getLayoutMetrics(width, height, settings);

  if (m.hasFrame) {
    ctx.save();
    ctx.fillStyle = bg;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(m.winX, m.winY, m.winW, m.winH, 14);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "rgba(255, 255, 255, 0.04)";
    ctx.beginPath();
    ctx.roundRect(m.winX, m.winY, m.winW, m.headerH, [14, 14, 0, 0]);
    ctx.fill();

    const dotY = m.winY + m.headerH / 2;
    const dotR = Math.max(5, Math.round(m.headerH * 0.16));
    const dotStart = m.winX + Math.round(m.headerH * 0.55);
    ["#ef4444", "#eab308", "#22c55e"].forEach((c, idx) => {
      ctx.fillStyle = c;
      ctx.beginPath();
      ctx.arc(dotStart + idx * (dotR * 2.8), dotY, dotR, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.fillStyle = "rgba(244, 244, 245, 0.7)";
    ctx.font = `600 ${Math.round(m.headerH * 0.38)}px "JetBrains Mono", Consolas, monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(settings.frameTitle || "portrait.py", m.winX + m.winW / 2, dotY);
    ctx.restore();
  }

  const grid = options.cachedGrid || computeAsciiGrid(source, settings, m.artW, m.artH);
  const cellW = m.artW / grid.cols;
  const cellH = m.artH / grid.rows;
  const fontSize = Math.max(6, cellH * 1.05);
  const drawLayout = { ...m, cellW, cellH, fontSize };
  const reveal = options.revealProgress !== undefined ? options.revealProgress : 1;

  if (settings.glow) {
    if (glowCanvas.width !== width || glowCanvas.height !== height) {
      glowCanvas.width = width;
      glowCanvas.height = height;
    }
    glowCtx.clearRect(0, 0, width, height);
    drawCharacters(glowCtx, grid, settings, drawLayout, reveal);

    ctx.save();
    ctx.filter = "blur(6px)";
    ctx.globalAlpha = 0.75;
    ctx.drawImage(glowCanvas, 0, 0);
    ctx.restore();
    ctx.drawImage(glowCanvas, 0, 0);
  } else {
    drawCharacters(ctx, grid, settings, drawLayout, reveal);
  }

  if (settings.watermarkText?.trim()) {
    ctx.save();
    ctx.fillStyle = "rgba(244, 244, 245, 0.55)";
    ctx.font = `600 ${Math.max(12, Math.round(width * 0.018))}px "JetBrains Mono", Consolas, monospace`;
    ctx.textAlign = "right";
    ctx.textBaseline = "bottom";
    ctx.fillText(settings.watermarkText.trim(), m.winX + m.winW - m.artPad, m.winY + m.winH - Math.round(m.artPad * 0.6));
    ctx.restore();
  }

  if (typeof options.splitRatio === "number") {
    const splitX = Math.round(width * options.splitRatio);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, splitX, height);
    ctx.clip();
    drawSourceCover(ctx, source, 0, 0, width, height);
    ctx.restore();
  }

  return grid;
}

export function exportAsciiSvg(source, settings) {
  const { width, height } = getTargetCanvasSize(source, settings.aspectRatio);
  const grid = computeAsciiGrid(source, settings, width, height);
  const { cols, rows, lines } = grid;
  const cellW = width / cols;
  const cellH = height / rows;
  const fontSize = (cellH * 1.05).toFixed(2);
  const bg = settings.bgColor || "#070709";
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">`,
    `<rect width="100%" height="100%" fill="${bg}"/>`,
    `<g font-family="JetBrains Mono, Consolas, monospace" font-weight="700" font-size="${fontSize}">`
  ];

  for (let y = 0; y < rows; y++) {
    const py = (y * cellH + cellH * 0.85).toFixed(2);
    const line = lines[y];
    for (let x = 0; x < cols; x++) {
      const ch = line[x];
      if (ch === " ") continue;
      const px = (x * cellW).toFixed(2);
      parts.push(`<text x="${px}" y="${py}" fill="${cellColor(grid, y * cols + x, settings)}">${esc(ch)}</text>`);
    }
  }

  parts.push("</g></svg>");
  return parts.join("\n");
}
