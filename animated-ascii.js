/*
 * Animated ASCII Portrait
 * ---------------------
 * Turns a photo into ASCII characters on a <canvas> and brings it to life in a
 * cinematic 3D scene: depth-mapped perspective parallax, head turns, asymmetric
 * breathing, swaying hair, blinking eyes that follow your cursor, volumetric
 * lighting, drifting 3D dust & ASCII mist, film grain, and WebM video capture.
 *
 * Plain JavaScript, no libraries, no build step. MIT licensed.
 */
(() => {
  "use strict";

  // ---------- Settings you can tweak ----------
  // Light -> dense. Balanced 2D characters avoid horizontal scanline bars in flat areas;
  // directional strokes (- / | \) are reserved for crisp subpixel contours.
  const RAMP = " .',:;!+r*xo7?%8#@";
  const BG_RAMP = " .,:;";
  const SCRAMBLE = "!<>-_\\/[]{}=+*^?#%@$&01";
  const FONT = "'Courier New', ui-monospace, Menlo, monospace";
  const CHAR_ASPECT = 0.6;             // monospace glyph width / height
  const CHAR_SIZE = 6.5;               // character height in px: smaller = finer detail
  const MIN_ROWS = 56;
  const MAX_ROWS = 190;
  const MAX_GRID_CELLS = 44000;
  const SUB = 3;                       // 3x3 subpixel sampling per character cell
  const REVEAL_SECONDS = 3.2;
  const BAYER_4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];
  const reduceMotionQuery = matchMedia("(prefers-reduced-motion: reduce)");
  let reduceMotion = reduceMotionQuery.matches;
  if (reduceMotionQuery.addEventListener) {
    reduceMotionQuery.addEventListener("change", (e) => { reduceMotion = e.matches; });
  }

  const canvas = document.getElementById("portrait");
  const ctx = canvas.getContext("2d");

  let settings = window.PORTRAIT_SETTINGS || {};
  let activeFace = settings.face || { x: 0.5, y: 0.36, w: 0.16, h: 0.25 };
  let activeEyes = [];
  let theme = localStorage.getItem("ascii-theme") || "dark"; // "dark" | "paper"
  let renderMode = localStorage.getItem("ascii-style") || settings.mode || "crystal"; // "crystal" | "ascii"
  let reelMode = localStorage.getItem("ascii-reel") !== "false"; // 9:16 Reels Studio + 10x Code
  let crystalScene = null;
  let image = null;
  let cells = [];        // every visible character of the portrait
  let grid = [];         // grid[row][col] -> cell or null
  let eyes = [];
  let cols = 0, rows = 0, cellW = 0, cellH = 0, offsetX = 0, offsetY = 0;
  let canvasW = 0, canvasH = 0;
  let stage = { x: 0, y: 0, w: 0, h: 0 };
  let bg = { cols: 0, rows: 0, w: 0, h: 0, fade: null };
  let mouseRadius = 180;
  let grain = null;
  let startTime = performance.now();
  let pauseElapsed = 0;
  let paused = false;
  let rafId = 0;
  let debug = false;
  let recorder = null;
  let recordChunks = [];

  // Mouse: raw position, a smoothed position that glides after it, and a 0..1
  // "presence" that fades in and out so the effect never pops.
  const mouse = { x: 0, y: 0, sx: 0, sy: 0, active: false, presence: 0 };
  const gaze = { x: 0, y: 0 };
  const ripples = [];
  const dust = Array.from({ length: 90 }, () => ({
    x: Math.random(),
    y: Math.random(),
    z: 0.25 + Math.random() * 1.15,
    s: 0.25 + Math.random() * 0.85,
    p: Math.random() * 6.283,
  }));

  // ---------- Helpers ----------
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const easeOut = (x) => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const hash = (a, b, c = 0) => {
    const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const lumRgb = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

  // Is point (x, y) inside the polygon [[x, y], ...]?
  const pointInPoly = (x, y, poly) => {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i], [xj, yj] = poly[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  };

  // Sample image at (cols * SUB) x (rows * SUB) and extract per-cell RGB, alpha,
  // center-weighted luminance, subpixel peak deviation, and Sobel edge gradients.
  function sampleSubpixels() {
    const sw = cols * SUB, sh = rows * SUB;
    const off = document.createElement("canvas");
    off.width = sw; off.height = sh;
    const octx = off.getContext("2d", { willReadFrequently: true });
    octx.imageSmoothingQuality = "high";
    octx.drawImage(image, 0, 0, sw, sh);
    const px = octx.getImageData(0, 0, sw, sh).data;

    const n = cols * rows;
    const cR = new Float32Array(n);
    const cG = new Float32Array(n);
    const cB = new Float32Array(n);
    const cA = new Float32Array(n);
    const cLum = new Float32Array(n);
    const cPeak = new Float32Array(n);
    const cEdgeMag = new Float32Array(n);
    const cEdgeAng = new Float32Array(n);
    const lBlock = new Float32Array(9);
    const KERNEL = [1, 2, 1, 2, 4, 2, 1, 2, 1];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        let wSum = 0, rSum = 0, gSum = 0, bSum = 0, aSum = 0;
        let lumWeighted = 0, lumMin = 1, lumMax = 0;

        for (let sy = 0; sy < SUB; sy++) {
          const py = r * SUB + sy;
          for (let sx = 0; sx < SUB; sx++) {
            const p = (py * sw + (c * SUB + sx)) * 4;
            const kIdx = sy * SUB + sx;
            const a = px[p + 3];
            const k = KERNEL[kIdx];
            const aw = (a / 255) * k;
            const lum = lumRgb(px[p], px[p + 1], px[p + 2]);
            lBlock[kIdx] = lum;
            aSum += a;
            if (aw > 0) {
              rSum += px[p] * aw;
              gSum += px[p + 1] * aw;
              bSum += px[p + 2] * aw;
              wSum += aw;
            }
            lumWeighted += lum * k;
            if (lum < lumMin) lumMin = lum;
            if (lum > lumMax) lumMax = lum;
          }
        }

        const avgA = aSum / 9;
        const avgLum = lumWeighted / 16;
        cA[idx] = avgA;
        cLum[idx] = avgLum;
        if (wSum > 0) {
          cR[idx] = rSum / wSum;
          cG[idx] = gSum / wSum;
          cB[idx] = bSum / wSum;
        }
        const hiDev = lumMax - avgLum;
        const loDev = avgLum - lumMin;
        cPeak[idx] = hiDev >= loDev ? hiDev : -loDev;

        const gx = (lBlock[2] + 2 * lBlock[5] + lBlock[8]) - (lBlock[0] + 2 * lBlock[3] + lBlock[6]);
        const gy = (lBlock[6] + 2 * lBlock[7] + lBlock[8]) - (lBlock[0] + 2 * lBlock[1] + lBlock[2]);
        cEdgeMag[idx] = Math.hypot(gx, gy) * 0.25;
        cEdgeAng[idx] = Math.atan2(gy, gx);
      }
    }
    return { px, sw, sh, cR, cG, cB, cA, cLum, cPeak, cEdgeMag, cEdgeAng };
  }

  // Dynamically distinguish portrait foreground from either an alpha-cutout backdrop
  // or a solid/studio backdrop without eating white clothing touching the bottom edge.
  function detectBackdrop(samples) {
    const { cR, cG, cB, cA, cLum } = samples;
    const n = cols * rows;
    const bgMask = new Uint8Array(n);

    let borderCount = 0, transparentBorder = 0;
    for (let c = 0; c < cols; c++) {
      borderCount++;
      if (cA[c] < 210) transparentBorder++;
    }
    for (let r = 1; r < rows - 1; r++) {
      borderCount += 2;
      if (cA[r * cols] < 210) transparentBorder++;
      if (cA[r * cols + cols - 1] < 210) transparentBorder++;
    }
    const isAlphaCutout = transparentBorder / Math.max(borderCount, 1) > 0.12;

    if (isAlphaCutout) {
      for (let i = 0; i < n; i++) {
        if (cA[i] < 20) bgMask[i] = 1;
      }
      return { bgMask, isAlphaCutout: true, bgLum: 0.96 };
    }

    // Opaque photo: sample top, left, and right border pixels (never bottom center)
    const borderSamples = [];
    for (let c = 0; c < cols; c++) borderSamples.push(c);
    const sideLimit = Math.floor(rows * 0.85);
    for (let r = 1; r < sideLimit; r++) {
      borderSamples.push(r * cols, r * cols + cols - 1);
    }
    const rs = [], gs = [], bs = [];
    for (const i of borderSamples) {
      rs.push(cR[i]); gs.push(cG[i]); bs.push(cB[i]);
    }
    rs.sort((a, b) => a - b); gs.sort((a, b) => a - b); bs.sort((a, b) => a - b);
    const mid = Math.floor(borderSamples.length / 2);
    const bgR = rs[mid], bgG = gs[mid], bgB = bs[mid];
    const bgLum = lumRgb(bgR, bgG, bgB);

    const dists = borderSamples.map((i) => Math.hypot(cR[i] - bgR, cG[i] - bgG, cB[i] - bgB)).sort((a, b) => a - b);
    const bgSpread = dists[Math.floor(dists.length * 0.75)] || 0;
    const isUniform = bgSpread < 45;
    const tol = isUniform ? clamp(Math.max(24, bgSpread * 1.8), 24, 58) : 16;

    // Detect neutral light gray/white or checkerboard backgrounds (common in transparent-preview AVIF/PNGs)
    const isNeutralLight = (i) => {
      const sat = Math.max(cR[i], cG[i], cB[i]) - Math.min(cR[i], cG[i], cB[i]);
      return sat < 16 && Math.abs(cR[i] - cB[i]) < 12 && cLum[i] > 0.75;
    };
    const neutralBorderCount = borderSamples.reduce((acc, i) => acc + (isNeutralLight(i) ? 1 : 0), 0);
    const isCheckerOrWhiteBg = neutralBorderCount / Math.max(borderSamples.length, 1) > 0.65;

    const isBgCell = (i) => {
      if (isCheckerOrWhiteBg && isNeutralLight(i)) return true;
      const d = Math.hypot(cR[i] - bgR, cG[i] - bgG, cB[i] - bgB);
      return d <= tol && Math.abs(cLum[i] - bgLum) <= (isUniform ? 0.22 : 0.11);
    };

    const stack = [];
    const trySeed = (c, r) => {
      const i = r * cols + c;
      if (isBgCell(i)) stack.push(c, r);
    };
    for (let c = 0; c < cols; c++) trySeed(c, 0);
    for (let r = 0; r < rows; r++) { trySeed(0, r); trySeed(cols - 1, r); }
    const cornerSpan = Math.max(2, Math.floor(cols * 0.1));
    for (let c = 0; c < cornerSpan; c++) { trySeed(c, rows - 1); trySeed(cols - 1 - c, rows - 1); }

    while (stack.length) {
      const r = stack.pop(), c = stack.pop();
      if (c < 0 || r < 0 || c >= cols || r >= rows) continue;
      const i = r * cols + c;
      if (bgMask[i] || !isBgCell(i)) continue;
      bgMask[i] = 1;
      const curNeutral = isCheckerOrWhiteBg && isNeutralLight(i);
      for (const [nc, nr] of [[c + 1, r], [c - 1, r], [c, r + 1], [c, r - 1]]) {
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const ni = nr * cols + nc;
        if (bgMask[ni]) continue;
        if (curNeutral && isNeutralLight(ni)) {
          stack.push(nc, nr);
          continue;
        }
        const stepDiff = Math.hypot(cR[ni] - cR[i], cG[ni] - cG[i], cB[ni] - cB[i]);
        if (stepDiff < 20) stack.push(nc, nr);
      }
    }
    return { bgMask, isAlphaCutout: false, bgLum };
  }

  // Estimate face oval, symmetric eye pockets, and shoulder/torso boundary dynamically.
  function analyzeAnatomy(samples, bgMask) {
    const { cR, cG, cB, cLum } = samples;
    let fgMinC = cols, fgMaxC = 0, fgMinR = rows, fgMaxR = 0;
    const rowLeft = new Int32Array(rows).fill(cols);
    const rowRight = new Int32Array(rows).fill(-1);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        if (bgMask[i]) continue;
        if (c < fgMinC) fgMinC = c;
        if (c > fgMaxC) fgMaxC = c;
        if (r < fgMinR) fgMinR = r;
        if (r > fgMaxR) fgMaxR = r;
        if (c < rowLeft[r]) rowLeft[r] = c;
        if (c > rowRight[r]) rowRight[r] = c;
      }
    }

    const fgH = Math.max(1, fgMaxR - fgMinR);
    const rowWidth = new Float32Array(rows);
    for (let r = 0; r < rows; r++) {
      rowWidth[r] = rowRight[r] >= rowLeft[r] ? (rowRight[r] - rowLeft[r] + 1) : 0;
    }

    let skinFoundCount = 0;
    let face = settings.face;
    if (settings.autoDetect || !face) {
      const skinPts = [];
      const upperLimit = fgMinR + fgH * 0.62;
      for (let r = fgMinR; r <= upperLimit && r < rows; r++) {
        for (let c = fgMinC; c <= fgMaxC; c++) {
          const i = r * cols + c;
          if (bgMask[i]) continue;
          const R = cR[i], G = cG[i], B = cB[i], lum = cLum[i];
          const cb = 128 - 0.168736 * R - 0.331264 * G + 0.5 * B;
          const cr = 128 + 0.5 * R - 0.418688 * G - 0.081312 * B;
          if (cb >= 75 && cb <= 130 && cr >= 132 && cr <= 176 && R > B && G >= B - 4 && lum > 0.16 && lum < 0.92) {
            skinPts.push([c, r]);
          }
        }
      }
      skinFoundCount = skinPts.length;

      if (skinPts.length >= 25) {
        let sx = 0, sy = 0;
        for (const [c, r] of skinPts) { sx += c; sy += r; }
        const mx = sx / skinPts.length, my = sy / skinPts.length;
        let vx = 0, vy = 0, count = 0, cx2 = 0, cy2 = 0;
        const maxDx = (fgMaxC - fgMinC) * 0.32;
        const maxDy = fgH * 0.25;
        for (const [c, r] of skinPts) {
          if (Math.abs(c - mx) <= maxDx && Math.abs(r - my) <= maxDy) {
            cx2 += c; cy2 += r; count++;
          }
        }
        const fcx = count ? cx2 / count : mx;
        const fcy = count ? cy2 / count : my;
        for (const [c, r] of skinPts) {
          if (Math.abs(c - fcx) <= maxDx && Math.abs(r - fcy) <= maxDy) {
            vx += (c - fcx) ** 2; vy += (r - fcy) ** 2;
          }
        }
        const stdX = Math.sqrt(vx / Math.max(count, 1));
        const stdY = Math.sqrt(vy / Math.max(count, 1));
        face = {
          x: clamp(fcx / cols, 0.2, 0.8),
          y: clamp(fcy / rows, 0.15, 0.65),
          w: clamp((stdX * 2.05) / cols, 0.09, 0.34),
          h: clamp((stdY * 2.15) / rows, 0.12, 0.36),
        };
      } else {
        face = {
          x: (fgMinC + fgMaxC) / (2 * cols),
          y: (fgMinR + fgH * 0.24) / rows,
          w: clamp(((fgMaxC - fgMinC) * 0.28) / cols, 0.10, 0.30),
          h: clamp((fgH * 0.22) / rows, 0.14, 0.32),
        };
      }
    }

    // Auto-detect symmetric eye centres inside upper-middle face oval only when a face is present
    const hasSkinFace = settings.face || (skinFoundCount >= 25);
    let detectedEyes = Array.isArray(settings.eyes) && settings.eyes.length >= 2 ? settings.eyes : null;
    if (!detectedEyes && hasSkinFace && (settings.autoDetect || !settings.eyes?.length)) {
      const fcx = face.x * cols, fcy = face.y * rows;
      const rx = face.w * cols, ry = face.h * rows;
      const rStart = Math.max(fgMinR, Math.floor(fcy - ry * 0.38));
      const rEnd = Math.min(fgMaxR, Math.ceil(fcy - ry * 0.02));
      const scoreEye = (c, r) => {
        const idx = r * cols + c;
        if (bgMask[idx]) return -1;
        let leftBright = 0, rightBright = 0;
        for (let dc = 1; dc <= 4; dc++) {
          leftBright = Math.max(leftBright, cLum[r * cols + clamp(c - dc, 0, cols - 1)]);
          rightBright = Math.max(rightBright, cLum[r * cols + clamp(c + dc, 0, cols - 1)]);
        }
        const darkCore = clamp(0.45 - cLum[idx], 0, 0.45) / 0.45;
        const scleraContrast = Math.min(leftBright, rightBright);
        const yPrior = 1 - Math.abs(r - (fcy - ry * 0.20)) / Math.max(ry * 0.6, 1);
        return darkCore * (0.25 + scleraContrast) * Math.max(0.2, yPrior);
      };
      // Find the best symmetric eye pair around the face centre
      let bestPairScore = -1, lc = fcx - rx * 0.32, rc = fcx + rx * 0.32, avgR = fcy - ry * 0.20;
      const dMin = Math.max(2, Math.round(rx * 0.18)), dMax = Math.max(dMin + 1, Math.round(rx * 0.50));
      for (let r = rStart; r <= rEnd; r++) {
        for (let d = dMin; d <= dMax; d++) {
          const cL = Math.round(fcx - d), cR = Math.round(fcx + d);
          if (cL < 0 || cR >= cols) continue;
          const s = scoreEye(cL, r) + scoreEye(cR, r);
          if (s > bestPairScore) { bestPairScore = s; lc = cL; rc = cR; avgR = r; }
        }
      }
      const eyeDist = Math.abs(rc - lc) / cols;
      if (eyeDist > 0.04 && eyeDist < 0.30) {
        const avgY = avgR / rows;
        const ew = clamp(eyeDist * 0.40, 0.032, 0.08);
        const eh = clamp(ew * (image.width / image.height) * 0.40, 0.016, 0.045);
        detectedEyes = [
          { x: lc / cols, y: avgY, w: ew, h: eh },
          { x: rc / cols, y: avgY, w: ew, h: eh },
        ];
      }
    }

    // Find where portrait widens from head/neck into shoulders & torso
    const faceBottom = (face.y + face.h * 1.05) * rows;
    const faceWidthCells = face.w * cols * 2;
    let shoulderRow = Math.min(rows - 1, Math.round(faceBottom + rows * 0.06));
    for (let r = Math.max(0, Math.round(faceBottom)); r <= fgMaxR; r++) {
      if (rowWidth[r] > faceWidthCells * 1.28) {
        shoulderRow = r;
        break;
      }
    }
    return { face, detectedEyes: detectedEyes || [], shoulderRow, rowWidth, fgMinR, fgMaxR };
  }

  function getCanvasMetrics() {
    if (reelMode) {
      const W = 720, H = 1280;
      return { W, H, dpr: 1, artH: Math.round(H * 0.64) };
    }
    const W = window.innerWidth, H = window.innerHeight;
    return { W, H, dpr: Math.min(window.devicePixelRatio || 1, 2), artH: H };
  }

  // ---------- Layout: build 3D depth map, normals, and character cells ----------
  function build() {
    document.body.dataset.reel = reelMode ? "true" : "false";
    const { W, H, dpr, artH } = getCanvasMetrics();
    canvasW = W; canvasH = H;
    canvas.width = W * dpr; canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    stage = { x: 0, y: 0, w: W, h: artH };
    if (!image) return;

    const imgAspect = image.width / image.height;
    const portraitH = stage.w >= stage.h
      ? stage.h * (imgAspect > 1 ? 1.0 : 1.08)
      : Math.min(stage.h * 0.92, (stage.w * 0.96) / imgAspect);
    rows = clamp(Math.round(portraitH / CHAR_SIZE), MIN_ROWS, MAX_ROWS);
    cols = Math.round((rows * imgAspect) / CHAR_ASPECT);
    if (rows * cols > MAX_GRID_CELLS) {
      const scale = Math.sqrt(MAX_GRID_CELLS / (rows * cols));
      rows = Math.max(MIN_ROWS, Math.floor(rows * scale));
      cols = Math.round((rows * imgAspect) / CHAR_ASPECT);
    }

    cellH = portraitH / rows;
    cellW = cellH * CHAR_ASPECT;
    offsetX = stage.x + (stage.w - cols * cellW) / 2;
    offsetY = stage.w >= stage.h ? stage.y + stage.h * 0.04 : stage.y + (stage.h - rows * cellH) / 2;
    mouseRadius = Math.max(100, stage.h * 0.16);

    const samples = sampleSubpixels();
    const { bgMask, isAlphaCutout, bgLum } = detectBackdrop(samples);
    const anatomy = analyzeAnatomy(samples, bgMask);
    const { face, detectedEyes, shoulderRow, rowWidth } = anatomy;
    activeFace = face;
    activeEyes = detectedEyes;
    crystalScene = window.CrystalArt ? window.CrystalArt.createCrystalScene(image, samples, bgMask, cols, rows, anatomy) : null;

    const hand = settings.hand && settings.hand.length > 2 ? settings.hand : null;
    const fingers = (settings.fingers || []).map((line) => line.map(([x, y]) => [x * cols, y * rows]));
    const distToLine = (c, r, pts) => {
      let best = 1e9, bestU = 0, total = 0, run = 0;
      for (let i = 1; i < pts.length; i++) total += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
        const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy, len = Math.sqrt(len2);
        const k = clamp(((c - ax) * dx + (r - ay) * dy) / (len2 || 1), 0, 1);
        const d = Math.hypot((ax + dx * k - c) * CHAR_ASPECT, ay + dy * k - r);
        if (d < best) { best = d; bestU = total ? (run + k * len) / total : 0; }
        run += len;
      }
      return [best, bestU];
    };

    const { cR, cG, cB, cA, cLum, cPeak, cEdgeMag, cEdgeAng } = samples;
    const fcx = face.x * cols, fcy = face.y * rows;
    const faceRx = Math.max(1, face.w * cols), faceRy = Math.max(1, face.h * rows);
    const hasCustomBody = Array.isArray(settings.body) && settings.body.length > 0;
    const GAUSS_5 = [1, 4, 6, 4, 1];

    // Distance transform from outer border for subtle feathering & 3D cylindrical depth falloff
    const FEATHER = isAlphaCutout ? Math.max(2, Math.round(10 / cellH)) : Math.max(2, Math.round(16 / cellH));
    const MAX_DIST = Math.max(FEATHER + 4, Math.round(faceRx * 1.4));
    const dist = new Float32Array(cols * rows).fill(MAX_DIST);
    const queue = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      if (bgMask[i]) { dist[i] = 0; queue.push(i); }
      else {
        const edge = Math.min(c + 1, cols - c, r + 1, rows - r);
        if (edge < MAX_DIST) { dist[i] = edge; queue.push(i); }
      }
    }
    for (let q = 0; q < queue.length; q++) {
      const i = queue[q], c = i % cols, r = (i / cols) | 0, d = dist[i] + 1;
      if (d >= MAX_DIST) continue;
      for (const j of [c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1, r > 0 ? i - cols : -1, r < rows - 1 ? i + cols : -1]) {
        if (j >= 0 && dist[j] > d) { dist[j] = d; queue.push(j); }
      }
    }

    cells = [];
    grid = Array.from({ length: rows }, () => new Array(cols).fill(null));
    const zMap = new Float32Array(cols * rows);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c;
        if (bgMask[idx]) continue;

        let sum = 0, wSum = 0;
        for (let dy = -2; dy <= 2; dy++) {
          const nr = r + dy;
          if (nr < 0 || nr >= rows) continue;
          const wy = GAUSS_5[dy + 2];
          for (let dx = -2; dx <= 2; dx++) {
            const nc = c + dx;
            if (nc < 0 || nc >= cols) continue;
            const ni = nr * cols + nc;
            if (bgMask[ni]) continue;
            const w = wy * GAUSS_5[dx + 2];
            sum += cLum[ni] * w;
            wSum += w;
          }
        }
        const localSmooth = wSum > 0 ? sum / wSum : cLum[idx];
        const detail = cLum[idx] - localSmooth;
        const fd = Math.hypot((c - fcx) / faceRx, (r - fcy) / faceRy);
        // Extra crisp detail inside the face oval so eyes, brows, nose, lips & teeth pop
        const inFace = fd < 1.12;
        const detailGain = inFace ? 1.45 : 1.1;
        let lum = clamp(cLum[idx] + detail * detailGain + cPeak[idx] * (inFace ? 0.34 : 0.24), 0, 1);

        const inHand = Boolean(hand && pointInPoly(c / cols, r / rows, hand));
        const onManualBody = hasCustomBody && settings.body.some((poly) => pointInPoly(c / cols, r / rows, poly));
        const onAutoBody = !hasCustomBody && (r >= shoulderRow || (r > fcy + faceRy * 0.35 && Math.abs(c - fcx) < faceRx * 1.18));
        const onBody = onManualBody || onAutoBody;

        // 3D depth map z (0..1): head ellipsoid dome + torso cylinder + luminance relief
        const silDepth = Math.sqrt(clamp(dist[idx] / MAX_DIST, 0, 1));
        const headDome = fd < 1.25 ? Math.sqrt(Math.max(0, 1 - Math.pow(fd / 1.25, 2))) : 0;
        const noseBump = Math.exp(-(Math.pow((c - fcx) / (faceRx * 0.32), 2) + Math.pow((r - (fcy + faceRy * 0.05)) / (faceRy * 0.48), 2))) * 0.16;
        const torsoCurve = r >= shoulderRow ? Math.sqrt(Math.max(0, 1 - Math.pow(clamp((c - fcx) / Math.max(rowWidth[r] * 0.55, 1), -1, 1), 2))) * 0.58 : 0;
        const z = clamp(silDepth * 0.35 + headDome * 0.55 + noseBump + torsoCurve * (1 - headDome * 0.5) + lum * 0.08, 0, 1);
        zMap[idx] = z;

        const headWeight = 1 - 0.65 * smooth(fcy + faceRy * 0.9, shoulderRow + rows * 0.06, r);
        const f = smooth(0, FEATHER, dist[idx]);
        const fade = f * (isAlphaCutout ? clamp(cA[idx] / 255, 0, 1) : 1);

        const cell = {
          c, r,
          baseX: offsetX + c * cellW,
          baseY: offsetY + r * cellH,
          z, nx: 0, ny: 0, nz: 1,
          headWeight,
          inFace,
          R: cR[idx], G: cG[idx], B: cB[idx],
          lum,
          fade,
          edgeMag: cEdgeMag[idx],
          edgeAng: cEdgeAng[idx],
          inHand,
          hair: fd > 1.02 && cLum[idx] < 0.36 && !onBody
            ? clamp((fd - 1.02) * 1.4, 0, 1) * smooth(fcy - faceRy, shoulderRow, r)
            : 0,
          body: r / rows,
          delay: 0.35 + clamp(fd / 3.2, 0, 1) * (REVEAL_SECONDS - 1.1) + hash(c, r) * 0.5,
          seed: hash(r, c, 7),
        };

        if (inHand && fingers.length) {
          let d1 = 1e9, d2 = 1e9, best = -1, along = 0;
          fingers.forEach((line, fi) => {
            const [d, u] = distToLine(c, r, line);
            if (d < d1) { d2 = d1; d1 = d; best = fi; along = u; } else if (d < d2) d2 = d;
          });
          if (d1 < 2.2) {
            cell.finger = best;
            cell.along = along;
            cell.crease = d2 - d1 < 0.6;
            cell.core = d1 < 0.7;
          }
        }
        if (cell.hair) {
          const strand = Math.floor((c + Math.sin(r * 0.08) * 2.5) / 1.5);
          cell.sPhase = hash(strand, 1) * 6.283;
          cell.sSpeed = 0.6 + hash(strand, 2) * 0.8;
          cell.strand = strand;
          cell.windSide = smooth(face.x - 0.05, face.x + 0.3, c / cols);
          const loose = f < 0.9;
          const active = hash(strand, 4) > 0.72 || (loose && hash(strand, 5) > 0.38);
          cell.sAmp = active ? (0.6 + hash(strand, 3) * 0.9) * (0.3 + 0.7 * cell.windSide) : 0.08;
        }
        cells.push(cell);
        grid[r][c] = cell;
      }
    }

    // Compute smooth 3D surface normals from zMap for dynamic volumetric lighting
    for (const k of cells) {
      const c = k.c, r = k.r;
      const zl = zMap[r * cols + Math.max(0, c - 1)];
      const zr = zMap[r * cols + Math.min(cols - 1, c + 1)];
      const zu = zMap[Math.max(0, r - 1) * cols + c];
      const zd = zMap[Math.min(rows - 1, r + 1) * cols + c];
      const nx = (zl - zr) * 2.2, ny = (zu - zd) * 2.2, nz = 0.35;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      k.nx = nx * invLen; k.ny = ny * invLen; k.nz = nz * invLen;
    }

    // Gentle tone stretch across 1.5th..98.5th percentiles
    const toneLums = cells.filter((k) => !k.inHand).map((k) => k.lum).sort((a, b) => a - b);
    if (toneLums.length > 10) {
      const lo = toneLums[Math.floor(toneLums.length * 0.015)] || 0;
      const hi = toneLums[Math.floor(toneLums.length * 0.985)] || 1;
      const span = Math.max(hi - lo, 0.22);
      for (const k of cells) if (!k.inHand) k.lum = clamp((k.lum - lo) / span, 0, 1);
    }

    // Backdrop grid with smooth halo fade around the portrait silhouette.
    bg.h = Math.max(12, cellH * 2.2);
    bg.w = bg.h * CHAR_ASPECT;
    bg.cols = Math.ceil(stage.w / bg.w);
    bg.rows = Math.ceil(stage.h / bg.h);
    bg.fade = new Float32Array(bg.cols * bg.rows);
    for (let r = 0; r < bg.rows; r++) {
      for (let c = 0; c < bg.cols; c++) {
        const gc = Math.floor((stage.x + (c + 0.5) * bg.w - offsetX) / cellW);
        const gr = Math.floor((stage.y + (r + 0.5) * bg.h - offsetY) / cellH);
        if (gr >= 0 && gr < rows && gc >= 0 && gc < cols) {
          bg.fade[r * bg.cols + c] = dist[gr * cols + gc] > 0 ? 0 : 1;
        } else {
          bg.fade[r * bg.cols + c] = 1;
        }
      }
    }
    const halo = new Float32Array(bg.fade);
    for (let r = 0; r < bg.rows; r++) {
      for (let c = 0; c < bg.cols; c++) {
        if (bg.fade[r * bg.cols + c] === 0) continue;
        let near = 0;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const nr = r + dy, nc = c + dx;
          if (nr >= 0 && nr < bg.rows && nc >= 0 && nc < bg.cols && bg.fade[nr * bg.cols + nc] === 0) {
            near = Math.max(near, 1 - Math.hypot(dx, dy) / 3);
          }
        }
        halo[r * bg.cols + c] = clamp(1 - near * 1.15, 0, 1);
      }
    }
    bg.fade = halo;

    addFlyaways(samples, isAlphaCutout, bgLum, shoulderRow);
    applyTheme();
    buildEyes();
  }

  // Flyaway hairs: thin wisps extending beyond the solid hair boundary.
  function addFlyaways(samples, isAlphaCutout, bgLum, shoulderRow) {
    const { px, sw, sh } = samples;
    const dark = new Uint8Array(sw * sh);
    for (let i = 0; i < sw * sh; i++) {
      const j = i * 4;
      const a = px[j + 3];
      if (isAlphaCutout) {
        if (a >= 18 && a < 180 && lumRgb(px[j], px[j + 1], px[j + 2]) < 0.55) dark[i] = 1;
      } else if (a >= 128) {
        if (lumRgb(px[j], px[j + 1], px[j + 2]) < bgLum - 0.24) dark[i] = 1;
      }
    }

    const maxFlyRow = Math.min(rows, shoulderRow);
    for (let r = 0; r < maxFlyRow; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c]) continue;
        let touching = false, nearHair = false;
        for (let y = r - 1; y <= r + 1 && !touching; y++) {
          for (let x = c - 1; x <= c + 1; x++) {
            if (grid[y]?.[x]) { touching = true; break; }
          }
        }
        if (touching) continue;
        for (let y = r - 3; y <= r + 3 && !nearHair; y++) {
          for (let x = c - 3; x <= c + 3; x++) {
            if (grid[y]?.[x]?.hair) { nearHair = true; break; }
          }
        }
        if (!nearHair) continue;

        let n = 0, R = 0, G = 0, B = 0;
        for (let y = r * SUB; y < (r + 1) * SUB; y++) {
          for (let x = c * SUB; x < (c + 1) * SUB; x++) {
            const i = y * sw + x;
            if (dark[i]) { n++; R += px[i * 4]; G += px[i * 4 + 1]; B += px[i * 4 + 2]; }
          }
        }
        const cover = n / (SUB * SUB);
        if (cover < 0.1 || cover > 0.6) continue;

        let m = 0, sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0;
        for (let y = (r - 1) * SUB; y < (r + 2) * SUB; y++) {
          for (let x = (c - 1) * SUB; x < (c + 2) * SUB; x++) {
            if (x < 0 || y < 0 || x >= sw || y >= sh || !dark[y * sw + x]) continue;
            const X = x * CHAR_ASPECT, Y = y;
            m++; sx += X; sy += Y; sxx += X * X; syy += Y * Y; sxy += X * Y;
          }
        }
        if (!m) continue;
        const mx = sx / m, my = sy / m;
        const cxx = sxx / m - mx * mx, cyy = syy / m - my * my, cxy = sxy / m - mx * my;
        const angle = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
        const spread = Math.sqrt((cxx - cyy) ** 2 + 4 * cxy * cxy) / (cxx + cyy + 1e-6);
        let ch = "~";
        if (spread > 0.35) {
          const a = ((angle % Math.PI) + Math.PI) % Math.PI;
          ch = a < Math.PI / 8 || a > (7 * Math.PI) / 8 ? "-" : a < (3 * Math.PI) / 8 ? "\\" : a < (5 * Math.PI) / 8 ? "|" : "/";
        }
        const strand = Math.floor((c + Math.sin(r * 0.08) * 2.5) / 1.5);
        cells.push({
          c, r,
          baseX: offsetX + c * cellW,
          baseY: offsetY + r * cellH,
          z: 0.25, nx: 0, ny: 0, nz: 1,
          headWeight: 1,
          inFace: false,
          R: R / n, G: G / n, B: B / n, lum: 0.28, wisp: ch,
          fade: clamp(cover * 1.9, 0.25, 0.78),
          hair: 1, strand, body: r / rows,
          sPhase: hash(strand, 1) * 6.283, sSpeed: 0.6 + hash(strand, 2) * 0.8,
          sAmp: (0.7 + hash(strand, 3) * 0.8) * (0.4 + 0.6 * smooth(activeFace.x - 0.05, activeFace.x + 0.3, c / cols)),
          delay: 0.4 + (REVEAL_SECONDS - 1.2) + hash(c, r) * 0.6, seed: hash(r, c, 7),
        });
      }
    }
  }

  // Character + colour + precomputed quantized canvas style for every cell.
  function applyTheme() {
    document.body.dataset.theme = theme;
    const dark = theme === "dark";
    for (const cell of cells) {
      const { lum, R, G, B, r: row, c: col, fade, inFace } = cell;
      const bayer = ((BAYER_4[row & 3][col & 3] / 16) - 0.5) * 0.06;
      const tLum = clamp(lum + bayer, 0, 1);

      let ink, ch;
      if (dark) {
        // Keep deep darks (pupils, lashes, brows, nostrils) dark & crisp while lifting skin midtones
        const sLift = tLum < 0.22
          ? tLum * 0.9
          : 0.198 + 0.802 * Math.pow((tLum - 0.22) / 0.78, inFace ? 0.62 : 0.70);
        ink = sLift * (0.35 + 0.65 * fade);
      } else {
        const inv = clamp(1 - lum + bayer, 0, 1);
        ink = Math.pow(inv, inFace ? 0.56 : 0.64) * (0.35 + 0.65 * fade);
      }

      if (cell.wisp) {
        ch = cell.wisp;
      } else if (cell.edgeMag > (inFace ? 0.34 : 0.28) && tLum > 0.12 && tLum < 0.88) {
        const theta = ((cell.edgeAng + Math.PI / 2) % Math.PI + Math.PI) % Math.PI;
        ch = theta < Math.PI / 8 || theta > (7 * Math.PI) / 8 ? "-" : theta < (3 * Math.PI) / 8 ? "\\" : theta < (5 * Math.PI) / 8 ? "|" : "/";
      } else {
        ch = RAMP[clamp(Math.round(ink * (RAMP.length - 1)), 1, RAMP.length - 1)];
      }
      cell.ink = ink;
      cell.ch = ch;

      const grey = (R + G + B) / 3;
      const sat = dark ? 1.15 - smooth(0.80, 0.98, tLum) * 0.25 : 1.15;
      let cr = Math.max(0, grey + (R - grey) * sat);
      let cg = Math.max(0, grey + (G - grey) * sat);
      let cb = Math.max(0, grey + (B - grey) * sat);
      const m = Math.max(cr, cg, cb, 1);
      const darkVal = tLum < 0.20
        ? 24 + tLum * 260
        : 76 + 179 * Math.pow((tLum - 0.20) / 0.80, inFace ? 0.56 : 0.65);
      const value = dark ? darkVal : 172 - ink * 158;
      cr = clamp(Math.round(((cr / m) * value) / 3) * 3, 0, 255);
      cg = clamp(Math.round(((cg / m) * value) / 3) * 3, 0, 255);
      cb = clamp(Math.round(((cb / m) * value) / 3) * 3, 0, 255);
      const qa = Math.round(clamp(fade, 0, 1) * 24) / 24;
      cell.color = `rgb(${cr},${cg},${cb})`;
      cell.style = qa >= 0.98 ? cell.color : `rgba(${cr},${cg},${cb},${qa.toFixed(3)})`;
    }

    grain = document.createElement("canvas");
    grain.width = grain.height = 160;
    const g = grain.getContext("2d");
    const img = g.createImageData(160, 160);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    grain = ctx.createPattern(grain, "repeat");
  }

  // Collect cells inside each eye for realistic blinking and cursor-tracking gaze.
  function buildEyes() {
    const sourceEyes = activeEyes.length ? activeEyes : (settings.eyes || []);
    eyes = sourceEyes.map((e) => {
      const cx = e.x * cols, cy = e.y * rows, rx = Math.max((e.w * cols) / 2, 1.5), ry = Math.max((e.h * rows) / 2, 1.5);
      const list = [];
      for (let r = Math.floor(cy - ry); r <= Math.ceil(cy + ry); r++) {
        for (let c = Math.floor(cx - rx); c <= Math.ceil(cx + rx); c++) {
          const cell = grid[r] && grid[r][c];
          if (!cell) continue;
          const u = (c - cx) / rx, v = (r - cy) / ry;
          if (u * u + v * v <= 1) { cell.eye = { u, v }; list.push(cell); }
        }
      }
      const fallback = { ch: ".", style: theme === "dark" ? "rgb(180,140,110)" : "rgb(90,70,55)" };
      const lid = grid[Math.round(cy - ry - 1.5)]?.[Math.round(cx)] || list[0] || fallback;
      for (const cell of list) cell.eye.lid = lid;
      return { cells: list, cx, cy, rx, ry };
    }).filter((e) => e.cells.length > 0);
  }

  function blinkAmount(t) {
    const period = 4.2;
    const n = Math.floor(t / period);
    const local = t - n * period - hash(n, 3) * 1.5;
    const one = (x) => (x > 0 && x < 0.22 ? Math.sin((x / 0.22) * Math.PI) : 0);
    return Math.max(one(local), hash(n, 9) > 0.7 ? one(local - 0.3) : 0);
  }

  // ---------- Draw one 3D frame ----------
  function frame(now) {
    if (!paused && !document.hidden) rafId = requestAnimationFrame(frame);
    const { W, H, artH } = getCanvasMetrics();
    if (W !== canvasW || H !== canvasH || artH !== stage.h) build();
    const t = paused ? pauseElapsed : (now - startTime) / 1000;
    const motion = calib && !calib.done ? 0 : reduceMotion ? 0.2 : 1;
    const dark = theme === "dark";
    const brandName = settings.brand || localStorage.getItem("ascii-brand") || "gurus.technology";

    ctx.fillStyle = dark ? "#050505" : "#f2f2f2";
    ctx.fillRect(0, 0, W, H);
    if (!cells.length) return;

    mouse.sx += (mouse.x - mouse.sx) * 0.14;
    mouse.sy += (mouse.y - mouse.sy) * 0.14;
    mouse.presence += ((mouse.active ? 1 : 0) - mouse.presence) * 0.06;

    if (renderMode === "crystal" && crystalScene && window.CrystalArt && !(calib && !calib.done)) {
      for (let i = ripples.length - 1; i >= 0; i--) if (t - ripples[i].t > 2.5) ripples.splice(i, 1);
      window.CrystalArt.renderCrystalFrame(ctx, crystalScene, { W, H, stage, t, motion, dark, mouse, ripples, debug, image });
      if (reelMode && window.ReelsStudio) {
        window.ReelsStudio.drawReelsPanel(ctx, W, H, artH, t, renderMode, dark, brandName);
      }
      return;
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(stage.x, stage.y, stage.w, stage.h);
    ctx.clip();

    // 3D camera & head orientation (organic multi-harmonic flow + cursor 3D parallax)
    const face = activeFace || { x: 0.5, y: 0.36, w: 0.16, h: 0.25 };
    const eyeY = eyes.length ? eyes[0].cy / rows : clamp(face.y - face.h * 0.22, 0.1, 0.8);
    const headCx = offsetX + face.x * cols * cellW;
    const headCy = offsetY + face.y * rows * cellH;
    const pres = mouse.presence;

    const idleYaw = (Math.sin(t * 0.43) * 0.65 + Math.sin(t * 0.91 + 1.2) * 0.35) * 0.055;
    const idlePitch = (Math.sin(t * 0.37 + 0.8) * 0.65 + Math.cos(t * 0.77) * 0.35) * 0.035;
    const idleRoll = Math.sin(t * 0.29 + 2.1) * 0.02;
    const lookX = clamp((mouse.sx - headCx) / Math.max(stage.w * 0.42, 1), -1, 1) * pres;
    const lookY = clamp((mouse.sy - headCy) / Math.max(stage.h * 0.42, 1), -1, 1) * pres;

    const yaw = (idleYaw * (1 - pres * 0.45) + lookX * 0.13) * motion;
    const pitch = (idlePitch * (1 - pres * 0.45) - lookY * 0.085) * motion;
    const roll = (idleRoll + lookX * 0.025) * motion;

    drawBackdrop(t, motion, dark, yaw, pitch);

    // Camera pull-back reveal from eyes to full portrait
    const intro = easeOut(t / (REVEAL_SECONDS + 1.6));
    const fy = offsetY + (eyeY + (face.y - eyeY) * intro) * rows * cellH;
    const zoom = (1 + (1 - intro) * 0.75 * motion) *
                 (1 + motion * 0.035 * smooth(REVEAL_SECONDS, REVEAL_SECONDS + 5, t) * (0.5 - 0.5 * Math.cos(t * 0.14)));
    const driftX = Math.sin(t * 0.21) * 6 * motion, driftY = Math.cos(t * 0.17) * 4 * motion;

    // Realistic asymmetric breathing cycle (gentle lift + pause at exhale)
    const bPhase = (t * 1.15) % (Math.PI * 2);
    const breathe = (Math.pow(0.5 - 0.5 * Math.cos(bPhase), 1.35) * 2 - 1) * motion;

    ctx.save();
    ctx.translate(headCx + driftX, fy + driftY);
    ctx.scale(zoom, zoom);
    ctx.translate(-headCx, -fy);

    const toWorld = (sx, sy) => [(sx - headCx - driftX) / zoom + headCx, (sy - fy - driftY) / zoom + fy];
    const [mx, my] = toWorld(mouse.sx, mouse.sy);
    const R = mouseRadius / zoom;

    if (pres > 0.01) {
      const spot = ctx.createRadialGradient(mx, my, 0, mx, my, R * 1.3);
      spot.addColorStop(0, dark ? `rgba(255,255,255,${0.09 * pres})` : `rgba(255,255,255,${0.32 * pres})`);
      spot.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = spot;
      ctx.fillRect(mx - R * 1.3, my - R * 1.3, R * 2.6, R * 2.6);
    }

    // 3D directional key light vector (tracks cursor softly or arcs gently when idle)
    const lAngle = t * 0.35;
    const lxRaw = pres * lookX * 0.75 + (1 - pres * 0.6) * Math.sin(lAngle) * 0.45;
    const lyRaw = pres * lookY * 0.55 - 0.35;
    const lzRaw = 0.85;
    const lNorm = 1 / Math.hypot(lxRaw, lyRaw, lzRaw);
    const lx = lxRaw * lNorm, ly = lyRaw * lNorm, lz = lzRaw * lNorm;

    // Gaze leads head motion with subtle micro-saccades
    const eyeMidX = offsetX + (eyes.length ? eyes.reduce((s, e) => s + e.cx, 0) / eyes.length : face.x * cols) * cellW;
    const eyeMidY = offsetY + (eyes.length ? eyes[0].cy : eyeY * rows) * cellH;
    const wanderX = Math.sin(t * 0.42) * 0.45 + Math.sin(t * 2.3) * 0.06;
    const wanderY = Math.sin(t * 0.31) * 0.22;
    const targetX = wanderX + (clamp((mx - eyeMidX) / 280, -1, 1) - wanderX) * pres;
    const targetY = wanderY + (clamp((my - eyeMidY) / 280, -1, 1) - wanderY) * pres;
    gaze.x += (targetX - gaze.x) * 0.09; gaze.y += (targetY - gaze.y) * 0.09;
    const blink = blinkAmount(t);
    const wind = settings.wind || { x: 1, y: 0 };
    const chestX = offsetX + cols * cellW * 0.5;
    const gazeShiftX = eyes.length ? Math.round(gaze.x * Math.max(1.5, eyes[0].rx * 0.42)) : 0;
    const gazeShiftY = eyes.length ? Math.round(gaze.y * Math.max(1, eyes[0].ry * 0.42)) : 0;

    // 3D perspective parameters
    const focal = Math.max(500, stage.h * 2.2);
    const depthScale = Math.max(60, stage.h * 0.16);

    for (let i = ripples.length - 1; i >= 0; i--) if (t - ripples[i].t > 2.5) ripples.splice(i, 1);
    const rippleWorld = ripples.map((rp) => { const [x, y] = toWorld(rp.x, rp.y); return { x, y, age: t - rp.t }; });

    // Precompute 3D rotation matrices for head (w=1) and torso (w=0.35) once per frame
    const cosYH = Math.cos(yaw), sinYH = Math.sin(yaw);
    const cosPH = Math.cos(pitch), sinPH = Math.sin(pitch);
    const cosRH = Math.cos(roll), sinRH = Math.sin(roll);
    const cosYT = Math.cos(yaw * 0.35), sinYT = Math.sin(yaw * 0.35);
    const cosPT = Math.cos(pitch * 0.35), sinPT = Math.sin(pitch * 0.35);
    const cosRT = Math.cos(roll * 0.35), sinRT = Math.sin(roll * 0.35);

    ctx.font = `bold ${cellH * 1.08}px ${FONT}`;
    ctx.textBaseline = "top";
    ctx.globalAlpha = 1;
    let lastStyle = "";
    const glowing = [];

    for (const cell of cells) {
      const p = (t - cell.delay) / 0.65;
      if (p <= 0) continue;
      let ch = cell.ch, style = cell.style, revealAlpha = 1;
      if (p < 1) {
        revealAlpha = p;
        ch = SCRAMBLE[(Math.floor(t * 30 + cell.seed * 100)) % SCRAMBLE.length];
      }

      // 3D rotation around head/neck pivot with articulated head-vs-torso weight
      const b = (1 - cell.headWeight) / 0.65;
      const cosY = cosYH + (cosYT - cosYH) * b, sinY = sinYH + (sinYT - sinYH) * b;
      const cosP = cosPH + (cosPT - cosPH) * b, sinP = sinPH + (sinPT - sinPH) * b;
      const cosR = cosRH + (cosRT - cosRH) * b, sinR = sinRH + (sinRT - sinRH) * b;

      const dx0 = cell.baseX - headCx;
      const dy0 = cell.baseY - headCy;
      const lower = smooth(0.45, 1, cell.body);
      const dz0 = (cell.z - 0.45) * depthScale + breathe * 10 * lower;

      // Yaw -> Pitch -> Roll
      const x1 = dx0 * cosY - dz0 * sinY;
      const z1 = dx0 * sinY + dz0 * cosY;
      const y2 = dy0 * cosP - z1 * sinP;
      const z2 = dy0 * sinP + z1 * cosP;
      const rx = x1 * cosR - y2 * sinR;
      const ry = x1 * sinR + y2 * cosR;
      const persp = focal / (focal - z2);

      let x = headCx + rx * persp;
      let y = headCy + ry * persp;

      // Volumetric breathing lift & natural shoulder sway
      y -= breathe * 2.8 * lower;
      x += (x - chestX) * 0.006 * breathe * lower + Math.sin(t * 0.52) * 1.3 * lower * motion;

      // Hair sways in 3D wind gusts
      if (cell.hair) {
        const w = cell.hair * motion * cell.sAmp;
        const sp = cell.sSpeed, ph = cell.sPhase;
        const gust = Math.pow(0.5 + 0.5 * Math.sin(t * sp + ph - cell.r * 0.09), 2);
        const flutter = Math.sin(t * sp * 3.1 + cell.r * 0.35 + ph * 2) * 0.25;
        x += (wind.x * gust * 2.2 + flutter) * w * cellW;
        y += (wind.y * gust * 2.2) * w * cellH * 0.6;
      }

      // 3D directional lighting sheen across facial/clothing contours
      let glow = 0;
      if (p >= 1) {
        const ndotl = cell.nx * lx + cell.ny * ly + cell.nz * lz;
        if (ndotl > 0.72) glow = (ndotl - 0.72) * 0.65 * cell.z;
      }

      if (cell.finger !== undefined && p >= 1) {
        if (cell.crease) { ch = ":"; revealAlpha *= 0.5; }
        else {
          if (cell.core) ch = "@";
          const wave = (t * 0.7 - cell.finger * 0.18) % 2.5;
          const glint = 1 - Math.abs(wave * 1.6 - cell.along) * 4;
          glow = Math.max(glow, cell.core ? 0.22 : 0.08, glint > 0 ? glint * 0.85 : 0);
        }
      }

      if (cell.eye && p >= 1) {
        const src = grid[cell.r - gazeShiftY]?.[cell.c - gazeShiftX];
        if (src && src.eye && Math.abs(cell.eye.u) < 0.85) { ch = src.ch; style = src.style; }
        const lidLine = -1 + 2.2 * blink;
        if (cell.eye.v < lidLine - 0.35) { ch = cell.eye.lid.ch; style = cell.eye.lid.style; }
        else if (cell.eye.v < lidLine + 0.35 && blink > 0.05) { ch = "-"; style = dark ? "#2a2a2a" : "#111"; }
      }

      if (pres > 0.01) {
        const dx = x - mx, dy = y - my, d2 = dx * dx + dy * dy;
        if (d2 < R * R) {
          const d = Math.sqrt(d2) || 1;
          const f = Math.pow(1 - d2 / (R * R), 2) * pres;
          const wave = Math.sin(d * 0.09 - t * 6);
          const push = wave * f * 4 * motion;
          x += (dx / d) * push; y += (dy / d) * push;
          glow = Math.max(glow, wave * f * 0.55);
        }
      }

      for (const rp of rippleWorld) {
        const radius = rp.age * 420;
        const rdx = x - rp.x, rdy = y - rp.y, rd = Math.hypot(rdx, rdy);
        const band = 1 - Math.abs(rd - radius) / 50;
        if (band > 0) {
          const k = band * band * (1 - rp.age / 2.5);
          x += (rdx / (rd || 1)) * k * 9; y += (rdy / (rd || 1)) * k * 9;
          glow = Math.max(glow, k * 0.85);
        }
      }

      if (p >= 1 && hash(cell.c, cell.r, Math.floor(t * 4)) > 0.9965) glow = Math.max(glow, 0.5);
      if (ch === " ") continue;

      if (revealAlpha < 0.99) {
        ctx.globalAlpha = revealAlpha;
        ctx.fillStyle = style;
        lastStyle = "";
      } else {
        if (lastStyle === "") ctx.globalAlpha = 1;
        if (style !== lastStyle) { ctx.fillStyle = style; lastStyle = style; }
      }
      ctx.fillText(ch, x, y);
      if (glow > 0.03) glowing.push(ch, x, y, glow * cell.fade);
    }

    ctx.fillStyle = dark ? "#ffffff" : "#000000";
    for (let i = 0; i < glowing.length; i += 4) {
      ctx.globalAlpha = Math.min(1, glowing[i + 3] * 0.68);
      ctx.fillText(glowing[i], glowing[i + 1], glowing[i + 2]);
    }
    ctx.globalAlpha = 1;

    if (debug) {
      ctx.globalAlpha = 0.4;
      ctx.drawImage(image, offsetX, offsetY, cols * cellW, rows * cellH);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "lime"; ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(offsetX + face.x * cols * cellW, offsetY + face.y * rows * cellH, face.w * cols * cellW, face.h * rows * cellH, 0, 0, 6.29);
      for (const e of eyes) {
        ctx.moveTo(offsetX + (e.cx + e.rx) * cellW, offsetY + e.cy * cellH);
        ctx.ellipse(offsetX + e.cx * cellW, offsetY + e.cy * cellH, e.rx * cellW, e.ry * cellH, 0, 0, 6.29);
      }
      for (const poly of settings.body || []) {
        poly.forEach(([hx, hy], i) => ctx[i ? "lineTo" : "moveTo"](offsetX + hx * cols * cellW, offsetY + hy * rows * cellH));
        ctx.closePath();
      }
      for (const line of settings.fingers || []) {
        line.forEach(([hx, hy], i) => ctx[i ? "lineTo" : "moveTo"](offsetX + hx * cols * cellW, offsetY + hy * rows * cellH));
      }
      if (settings.hand) {
        settings.hand.forEach(([hx, hy], i) => ctx[i ? "lineTo" : "moveTo"](offsetX + hx * cols * cellW, offsetY + hy * rows * cellH));
        ctx.closePath();
      }
      ctx.stroke();
    }
    ctx.restore();

    if (dark) drawBloom(W, H);
    drawLens(t, dark);
    ctx.restore();

    if (reelMode && window.ReelsStudio && !(calib && !calib.done)) {
      window.ReelsStudio.drawReelsPanel(ctx, W, H, artH, t, renderMode, dark, brandName);
    }
  }

  // Faint drifting ASCII mist & 3D parallax dust motes behind the portrait.
  function drawBackdrop(t, motion, dark, yaw = 0, pitch = 0) {
    const S = stage;
    ctx.font = `${bg.h * 0.9}px ${FONT}`;
    ctx.textBaseline = "top";
    ctx.fillStyle = dark ? "rgb(185,185,185)" : "rgb(95,95,95)";
    const tm = t * motion;
    const fade = smooth(0, 1.5, t);
    const pxShift = -yaw * 140, pyShift = -pitch * 110;
    for (let r = 0; r < bg.rows; r++) {
      for (let c = 0; c < bg.cols; c++) {
        const bf = bg.fade[r * bg.cols + c];
        if (bf <= 0.02) continue;
        const n = Math.sin(c * 0.09 + tm * 0.35) + Math.sin(r * 0.15 - tm * 0.25 + c * 0.03) +
                  Math.sin((c + r) * 0.05 + tm * 0.2);
        const v = (n + 3) / 6;
        const u = c / bg.cols, w = r / bg.rows;
        const beam = Math.exp(-Math.pow((u - 0.15 - w * 0.55) * 4.2, 2)) * (1 - w * 0.5);
        const level = v * (0.3 + beam * 0.85);
        if (level < 0.28) continue;
        ctx.globalAlpha = fade * bf * clamp((level - 0.28) * (dark ? 0.42 : 0.32), 0, dark ? 0.20 : 0.16);
        ctx.fillText(BG_RAMP[clamp(Math.floor(level * BG_RAMP.length), 1, BG_RAMP.length - 1)], S.x + c * bg.w + pxShift * 0.15, S.y + r * bg.h + pyShift * 0.15);
      }
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = dark ? "rgba(255,255,255,0.32)" : "rgba(0,0,0,0.18)";
    for (const d of dust) {
      const x = S.x + (((d.x + t * 0.004 * d.s + (pxShift * d.z) / Math.max(S.w, 1)) % 1 + 1) % 1) * S.w;
      const y = S.y + (((d.y - t * 0.006 * d.s + (pyShift * d.z) / Math.max(S.h, 1)) % 1 + 1) % 1) * S.h + Math.sin(t * 0.5 + d.p) * 8;
      const sz = d.s * (1.2 + d.z * 0.7);
      ctx.fillRect(x, y, sz, sz);
    }
  }

  // Subtle screen glow on bright glyphs without blurring away minute facial details.
  const bloom = document.createElement("canvas");
  const bctx = bloom.getContext("2d");
  function drawBloom(W, H) {
    const bw = Math.max(1, Math.ceil(W / 4)), bh = Math.max(1, Math.ceil(H / 4));
    if (bloom.width !== bw || bloom.height !== bh) { bloom.width = bw; bloom.height = bh; }
    bctx.save();
    bctx.clearRect(0, 0, bw, bh);
    bctx.filter = "blur(1.5px)";
    bctx.drawImage(canvas, 0, 0, bw, bh);
    bctx.restore();
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha = 0.24;
    ctx.drawImage(bloom, 0, 0, W, H);
    ctx.restore();
  }

  function drawLens(t, dark) {
    const S = stage, cx = S.x + S.w / 2, cy = S.y + S.h / 2;
    const vig = ctx.createRadialGradient(cx, cy, S.h * 0.48, cx, cy, S.w * 0.68);
    vig.addColorStop(0, "rgba(0,0,0,0)");
    vig.addColorStop(1, dark ? "rgba(0,0,0,0.52)" : "rgba(0,0,0,0.22)");
    ctx.fillStyle = vig;
    ctx.fillRect(S.x, S.y, S.w, S.h);

    if (grain) {
      ctx.save();
      ctx.globalAlpha = dark ? 0.04 : 0.05;
      ctx.globalCompositeOperation = "overlay";
      ctx.translate(Math.random() * 160, Math.random() * 160);
      ctx.fillStyle = grain;
      ctx.fillRect(S.x - 160, S.y - 160, S.w + 160, S.h + 160);
      ctx.restore();
    }

    const fadeIn = 1 - smooth(0, 1.1, t);
    if (fadeIn > 0) { ctx.fillStyle = `rgba(0,0,0,${fadeIn})`; ctx.fillRect(S.x, S.y, S.w, S.h); }
  }

  // ---------- Loading photos ----------
  const welcome = document.getElementById("welcome");
  const controls = document.getElementById("controls");
  const btnReel = document.getElementById("btn-reel");
  const btnMode = document.getElementById("btn-mode");
  const btnPause = document.getElementById("btn-pause");
  const btnRecord = document.getElementById("btn-record");
  const toast = document.getElementById("toast");
  const showToast = (html) => { toast.innerHTML = html; toast.hidden = !html; };

  if (btnReel) btnReel.textContent = reelMode ? "Reel" : "Full";
  if (btnMode) btnMode.textContent = renderMode === "crystal" ? "Crystal" : "ASCII";
  if (btnRecord && typeof canvas.captureStream === "function" && typeof MediaRecorder !== "undefined") {
    btnRecord.hidden = false;
  }

  function load(src, newSettings) {
    const img = new Image();
    img.onload = () => {
      image = img;
      if (newSettings) settings = newSettings;
      startTime = performance.now();
      pauseElapsed = 0;
      if (welcome) welcome.hidden = true;
      if (controls) controls.hidden = false;
      build();
      if (paused) frame(performance.now());
    };
    img.src = src;
  }

  function loadFile(file) {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const base = window.PORTRAIT_SETTINGS || {};
      load(reader.result, { autoDetect: true, wind: base.wind });
      showToast("Photo loaded! Press <b>M</b> to toggle Crystal 3D / ASCII 3D, or <b>V</b> to record video.");
      setTimeout(() => { if (!calib) showToast(""); }, 6000);
    };
    reader.readAsDataURL(file);
  }
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => { e.preventDefault(); loadFile(e.dataTransfer.files[0]); });
  const picker = document.getElementById("picker");
  if (picker) picker.addEventListener("change", () => loadFile(picker.files[0]));

  // ---------- Set-up mode (press C): click left eye, right eye, chin ----------
  let calib = null;
  const CALIB_STEPS = [
    "the centre of the eye on the <b>left</b> of the screen",
    "the centre of the eye on the <b>right</b> of the screen",
    "the <b>bottom of the chin</b>",
  ];
  function startCalib() {
    if (!image) return;
    calib = { pts: [] };
    startTime = performance.now() - 60000;
    pauseElapsed = 60;
    if (paused) frame(performance.now());
    showToast(`Set-up 1/3: click ${CALIB_STEPS[0]}. <i>(Esc to cancel)</i>`);
  }
  function calibClick(x, y) {
    calib.pts.push([(x - offsetX) / (cols * cellW), (y - offsetY) / (rows * cellH)]);
    const n = calib.pts.length;
    if (n < 3) { showToast(`Set-up ${n + 1}/3: click ${CALIB_STEPS[n]}.`); return; }
    const [[lx, ly], [rx, ry], [, chinY]] = calib.pts;
    const dx = Math.abs(rx - lx), eyeY = (ly + ry) / 2, aspect = image.width / image.height;
    const r3 = (v) => Math.round(v * 1000) / 1000;
    const ew = r3(dx * 0.45), eh = r3(dx * 0.45 * aspect * 0.42);
    const eyesSet = [{ x: r3(lx), y: r3(ly), w: ew, h: eh }, { x: r3(rx), y: r3(ry), w: ew, h: eh }];
    const faceSet = { x: r3((lx + rx) / 2), y: r3(eyeY + (chinY - eyeY) * 0.25), w: r3(dx), h: r3((chinY - eyeY) * 0.83) };
    settings = Object.assign({}, settings, { eyes: eyesSet, face: faceSet, autoDetect: false });
    calib = null;
    build();
    if (paused) frame(performance.now());
    const code = `eyes: [\n    ${JSON.stringify(eyesSet[0])},\n    ${JSON.stringify(eyesSet[1])}\n  ],\n  face: ${JSON.stringify(faceSet)},`
      .replace(/"(\w+)":/g, "$1: ").replace(/,(?=\w)/g, ", ");
    if (navigator.clipboard) navigator.clipboard.writeText(code).catch(() => {});
    showToast(`Done! Blinking and eye-tracking are on. To keep these, paste into the settings in
      <b>my-portrait.js</b> (or portrait.js), replacing the eyes/face lines:<pre>${code}</pre>
      <i>Press D to check the green shapes. Click anywhere to close.</i>`);
    calib = { done: true };
  }

  // ---------- Controls, Video Capture & Lifecycle ----------
  function togglePause() {
    if (!image) return;
    if (paused) {
      paused = false;
      startTime = performance.now() - pauseElapsed * 1000;
      if (btnPause) btnPause.textContent = "Pause";
      rafId = requestAnimationFrame(frame);
    } else {
      pauseElapsed = (performance.now() - startTime) / 1000;
      paused = true;
      if (btnPause) btnPause.textContent = "Play";
      cancelAnimationFrame(rafId);
      frame(performance.now());
    }
  }

  function toggleReel() {
    reelMode = !reelMode;
    localStorage.setItem("ascii-reel", reelMode ? "true" : "false");
    if (btnReel) btnReel.textContent = reelMode ? "Reel" : "Full";
    build();
    if (paused) frame(performance.now());
  }

  function toggleMode() {
    renderMode = renderMode === "crystal" ? "ascii" : "crystal";
    localStorage.setItem("ascii-style", renderMode);
    if (btnMode) btnMode.textContent = renderMode === "crystal" ? "Crystal" : "ASCII";
    startTime = performance.now();
    pauseElapsed = 0;
    if (paused) frame(performance.now());
  }

  function toggleTheme() {
    theme = theme === "dark" ? "paper" : "dark";
    localStorage.setItem("ascii-theme", theme);
    applyTheme();
    if (paused) frame(performance.now());
  }

  function saveFrame() {
    const out = document.createElement("canvas");
    out.width = canvas.width; out.height = canvas.height;
    out.getContext("2d").drawImage(canvas, 0, 0);
    const a = document.createElement("a");
    a.download = reelMode ? "gurus-technology-reel.png" : "animated-ascii-portrait.png";
    a.href = out.toDataURL("image/png"); a.click();
  }

  function toggleRecord() {
    if (!image || typeof canvas.captureStream !== "function" || typeof MediaRecorder === "undefined") return;
    if (recorder && recorder.state === "recording") {
      recorder.stop();
      return;
    }
    const mime = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"].find((m) => MediaRecorder.isTypeSupported(m)) || "";
    const stream = canvas.captureStream(60);
    recordChunks = [];
    try {
      recorder = mime ? new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 8_000_000 }) : new MediaRecorder(stream);
    } catch {
      return;
    }
    recorder.ondataavailable = (e) => { if (e.data && e.data.size > 0) recordChunks.push(e.data); };
    recorder.onstop = () => {
      if (btnRecord) { btnRecord.textContent = "Record"; btnRecord.classList.remove("recording"); }
      if (controls) controls.classList.remove("auto-hide");
      const blob = new Blob(recordChunks, { type: mime || "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.download = reelMode ? "gurus-technology-reel.webm" : "animated-ascii-portrait.webm";
      a.href = url; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      showToast("Video saved as <b>animated-ascii-portrait.webm</b>.");
      setTimeout(() => { if (!calib) showToast(""); }, 4000);
    };
    if (paused) togglePause();
    startTime = performance.now();
    recorder.start(250);
    if (btnRecord) { btnRecord.textContent = "Stop"; btnRecord.classList.add("recording"); }
    if (controls) controls.classList.add("auto-hide");
    showToast("Recording 60fps 3D video... Press <b>V</b> to stop and download.");
    setTimeout(() => { if (recorder && recorder.state === "recording") showToast(""); }, 2500);
  }

  let hiddenAt = 0;
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      hiddenAt = performance.now();
      cancelAnimationFrame(rafId);
    } else if (!paused) {
      if (hiddenAt) startTime += performance.now() - hiddenAt;
      hiddenAt = 0;
      rafId = requestAnimationFrame(frame);
    }
  });

  if (btnReel) btnReel.addEventListener("click", toggleReel);
  if (btnMode) btnMode.addEventListener("click", toggleMode);
  if (btnPause) btnPause.addEventListener("click", togglePause);
  if (document.getElementById("btn-theme")) document.getElementById("btn-theme").addEventListener("click", toggleTheme);
  if (document.getElementById("btn-calib")) document.getElementById("btn-calib").addEventListener("click", startCalib);
  if (document.getElementById("btn-photo")) document.getElementById("btn-photo").addEventListener("click", () => picker && picker.click());
  if (btnRecord) btnRecord.addEventListener("click", toggleRecord);
  if (document.getElementById("btn-save")) document.getElementById("btn-save").addEventListener("click", saveFrame);

  // ---------- Interaction ----------
  const toCanvasCoords = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return [clientX, clientY];
    return [((clientX - rect.left) / rect.width) * canvasW, ((clientY - rect.top) / rect.height) * canvasH];
  };
  const setMouse = (clientX, clientY) => {
    const [x, y] = toCanvasCoords(clientX, clientY);
    if (!mouse.active && mouse.presence < 0.05) { mouse.sx = x; mouse.sy = y; }
    mouse.x = x; mouse.y = y; mouse.active = true;
  };
  window.addEventListener("pointermove", (e) => setMouse(e.clientX, e.clientY));
  document.addEventListener("pointerleave", () => { mouse.active = false; });
  window.addEventListener("blur", () => { mouse.active = false; });
  window.addEventListener("pointerdown", (e) => {
    if (e.target.closest && e.target.closest("#welcome, #toast pre, #controls")) return;
    if (calib && calib.done) { calib = null; showToast(""); return; }
    const [x, y] = toCanvasCoords(e.clientX, e.clientY);
    if (calib) { calibClick(x, y); return; }
    setMouse(e.clientX, e.clientY);
    ripples.push({ x, y, t: paused ? pauseElapsed : (performance.now() - startTime) / 1000 });
    if (paused) frame(performance.now());
  });
  window.addEventListener("keydown", (e) => {
    if (e.target && e.target.tagName === "INPUT") return;
    const k = e.key.toLowerCase();
    if (k === " ") { e.preventDefault(); togglePause(); }
    if (k === "l") toggleReel();
    if (k === "m") toggleMode();
    if (k === "t") toggleTheme();
    if (k === "s") saveFrame();
    if (k === "v") toggleRecord();
    if (k === "r") { startTime = performance.now(); pauseElapsed = 0; if (paused) frame(performance.now()); }
    if (k === "d") { debug = !debug; if (paused) frame(performance.now()); }
    if (k === "c") startCalib();
    if (k === "escape" && calib) { calib = null; showToast(""); }
  });
  let resizeTimer;
  window.addEventListener("resize", () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { build(); if (paused) frame(performance.now()); }, 150);
  });

  build();
  if (window.PORTRAIT_SRC) load(window.PORTRAIT_SRC);
  else if (welcome) welcome.hidden = false;
  rafId = requestAnimationFrame(frame);
})();
