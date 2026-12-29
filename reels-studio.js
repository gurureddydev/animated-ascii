/*
 * Reels 9:16 Studio & 10x Code Typer
 * ---------------------------------
 * Renders the gurus.technology watermark and a smooth-scrolling 10x-speed
 * syntax-highlighted code panel below the 3D animated art stage.
 */
(() => {
  "use strict";

  const DEFAULT_BRAND = "gurus.technology";
  const TYPING_CHARS_PER_SEC = 165; // ~10x fast cinematic typing speed
  const FONT = "'Courier New', ui-monospace, Menlo, monospace";

  const CRYSTAL_SOURCE = [
    "// 3D Diamond Bloom & Volumetric Specular Engine",
    "const TAU = Math.PI * 2;",
    "function buildBloom3D(pixels, depthMap, scale) {",
    "  const beads = [];",
    "  for (let y = 0; y < pixels.height; y++) {",
    "    for (let x = 0; x < pixels.width; x++) {",
    "      const lum = luminance(pixels, x, y);",
    "      const radial = Math.hypot(nx, ny);",
    "      const z = 0.32 * Math.sqrt(Math.max(0, 1 - radial * radial)) + lum * 0.16;",
    "      const arrive = 0.35 + radial * 1.25 + hash(x, y) * 0.45;",
    "      beads.push({ x: nx, y: ny, z, lum, arrive });",
    "    }",
    "  }",
    "  return beads;",
    "}",
    "",
    "function project3D(pt, yaw, pitch, focal) {",
    "  const cosY = Math.cos(yaw), sinY = Math.sin(yaw);",
    "  const cosP = Math.cos(pitch), sinP = Math.sin(pitch);",
    "  const rx = pt.x * cosY - pt.z * sinY;",
    "  const rz1 = pt.x * sinY + pt.z * cosY;",
    "  const ry = pt.y * cosP - rz1 * sinP;",
    "  const rz = pt.y * sinP + rz1 * cosP;",
    "  const persp = focal / (focal - rz);",
    "  return [rx * persp, ry * persp, rz];",
    "}",
    "",
    "function renderFrame(ctx, beads, t) {",
    "  const yaw = Math.sin(t * 0.55) * 0.20;",
    "  const pitch = Math.sin(t * 0.41) * 0.08;",
    "  const light = normalize(-0.35 + 0.52 * Math.sin(t * 0.85), -0.58, 0.78);",
    "  for (const b of beads) {",
    "    const age = smoothstep(0, 0.75, t - b.arrive);",
    "    if (age <= 0.01) continue;",
    "    const curl = (1 - age) * (1 - age);",
    "    const [sx, sy] = project3D(unfold(b, curl), yaw, pitch, 1400);",
    "    const spec = dot(rotNormal(b, yaw, pitch), light);",
    "    drawBead(ctx, sx, sy, b.color, spec, age);",
    "  }",
    "}",
  ];

  const ASCII_SOURCE = [
    "// 3D Depth-Mapped ASCII Portrait Engine",
    "const RAMP = \" .',:;!+r*xo7?%8#@\";",
    "function sampleSubpixels(img, cols, rows, SUB = 3) {",
    "  const cLum = new Float32Array(cols * rows);",
    "  for (let r = 0; r < rows; r++) {",
    "    for (let c = 0; c < cols; c++) {",
    "      const lum = gaussianBlock(img, c * SUB, r * SUB);",
    "      const gx = sobelX(img, c, r), gy = sobelY(img, c, r);",
    "      cLum[r * cols + c] = clamp(lum + detail * 1.45, 0, 1);",
    "    }",
    "  }",
    "  return cLum;",
    "}",
    "",
    "function projectArticulated3D(cell, yaw, pitch, breathe) {",
    "  const hw = cell.headWeight;",
    "  const cosY = Math.cos(yaw * hw), sinY = Math.sin(yaw * hw);",
    "  const dx = cell.baseX - headCx, dy = cell.baseY - headCy;",
    "  const dz = (cell.z - 0.45) * depthScale + breathe * 10;",
    "  const rx = dx * cosY - dz * sinY;",
    "  const rz = dx * sinY + dz * cosY;",
    "  const persp = focal / (focal - rz);",
    "  return [headCx + rx * persp, headCy + dy * persp];",
    "}",
  ];

  const KEYWORDS = new Set([
    "const", "let", "function", "for", "if", "return", "continue", "of", "new",
  ]);
  const BUILTINS = new Set([
    "Math", "PI", "cos", "sin", "sqrt", "max", "hypot", "Float32Array",
    "smoothstep", "clamp", "luminance", "project3D", "renderFrame",
    "rotNormal", "normalize", "dot", "drawBead", "unfold", "hash",
    "gaussianBlock", "sobelX", "sobelY", "sampleSubpixels", "projectArticulated3D",
  ]);

  function tokenizeLines(lines) {
    return lines.map((line, idx) => {
      const tokens = [];
      let i = 0;
      while (i < line.length) {
        if (line[i] === "/" && line[i + 1] === "/") {
          tokens.push({ text: line.slice(i), color: "#64748b" });
          break;
        }
        if (line[i] === '"' || line[i] === "'") {
          const q = line[i];
          let j = i + 1;
          while (j < line.length && line[j] !== q) {
            if (line[j] === "\\") j++;
            j++;
          }
          tokens.push({ text: line.slice(i, j + 1), color: "#6ee7b7" });
          i = j + 1;
          continue;
        }
        if (/[0-9]/.test(line[i]) && (i === 0 || !/[A-Za-z_]/.test(line[i - 1]))) {
          const m = line.slice(i).match(/^\d+(\.\d+)?/);
          tokens.push({ text: m[0], color: "#fbbf24" });
          i += m[0].length;
          continue;
        }
        if (/[A-Za-z_]/.test(line[i])) {
          const m = line.slice(i).match(/^[A-Za-z_][A-Za-z0-9_]*/);
          const word = m[0];
          const color = KEYWORDS.has(word) ? "#fb7185" : BUILTINS.has(word) ? "#7dd3fc" : "#e2e8f0";
          tokens.push({ text: word, color });
          i += word.length;
          continue;
        }
        const m = line.slice(i).match(/^[^A-Za-z0-9_"']+/);
        const chunk = m ? m[0] : line[i];
        tokens.push({ text: chunk, color: "#94a3b8" });
        i += chunk.length;
      }
      return { num: String(101 + idx), len: line.length, tokens };
    });
  }

  const parsedCrystal = tokenizeLines(CRYSTAL_SOURCE);
  const parsedAscii = tokenizeLines(ASCII_SOURCE);

  let smoothScroll = 0;

  function drawReelsPanel(ctx, W, H, artH, t, mode, dark, brand) {
    const label = brand || DEFAULT_BRAND;
    const panelY = artH;
    const panelH = H - panelY;
    if (panelH < 40) return;

    // Soft transition band from art stage into code panel
    const grad = ctx.createLinearGradient(0, panelY - 36, 0, panelY + 12);
    if (dark) {
      grad.addColorStop(0, "rgba(4,4,6,0)");
      grad.addColorStop(0.75, "rgba(6,7,11,0.92)");
      grad.addColorStop(1, "rgba(6,7,11,1)");
    } else {
      grad.addColorStop(0, "rgba(244,242,244,0)");
      grad.addColorStop(0.75, "rgba(240,240,244,0.94)");
      grad.addColorStop(1, "rgba(240,240,244,1)");
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, panelY - 36, W, 48);

    // Code terminal background
    ctx.fillStyle = dark ? "#06070b" : "#f0f0f4";
    ctx.fillRect(0, panelY, W, panelH);

    // Subtle hairline separator
    ctx.fillStyle = dark ? "rgba(255,255,255,0.09)" : "rgba(0,0,0,0.08)";
    ctx.fillRect(0, panelY, W, 1);

    const padX = Math.round(W * 0.055);
    const brandSize = Math.max(13, Math.round(W * 0.025));

    // Brand handle (gurus.technology) cleanly anchored above the code strip
    ctx.save();
    ctx.font = `bold ${brandSize}px ${FONT}`;
    ctx.textBaseline = "bottom";
    ctx.fillStyle = dark ? "#f1f5f9" : "#18181b";
    ctx.fillText(label, padX, panelY - Math.round(brandSize * 0.65));

    const tag = mode === "crystal" ? "3D bloom • 60fps" : "3D ascii • 60fps";
    ctx.font = `${Math.max(10, Math.round(brandSize * 0.68))}px ${FONT}`;
    ctx.fillStyle = dark ? "#64748b" : "#71717a";
    ctx.textAlign = "right";
    ctx.fillText(tag, W - padX, panelY - Math.round(brandSize * 0.72));
    ctx.restore();

    // 10x speed typing calculation (cycles cleanly after finishing all lines + pause)
    const lines = mode === "crystal" ? parsedCrystal : parsedAscii;
    const totalChars = lines.reduce((sum, l) => sum + l.len + 1, 0);
    const cycleSeconds = totalChars / TYPING_CHARS_PER_SEC + 3.0;
    const localT = t % cycleSeconds;
    const typedBudget = Math.min(totalChars, Math.floor(localT * TYPING_CHARS_PER_SEC));

    // Determine active line & column
    let remaining = typedBudget;
    let activeLine = 0;
    let activeChars = 0;
    for (let i = 0; i < lines.length; i++) {
      const lLen = lines[i].len + 1;
      if (remaining <= lLen) {
        activeLine = i;
        activeChars = Math.min(lines[i].len, remaining);
        break;
      }
      remaining -= lLen;
      activeLine = i;
      activeChars = lines[i].len;
    }

    const codeFontSize = Math.max(10, Math.round(W * 0.0172));
    const lineH = Math.round(codeFontSize * 1.48);
    const codeTop = panelY + 14;
    const visibleLines = Math.max(4, Math.floor((panelH - 22) / lineH));

    const targetScroll = Math.max(0, activeLine - Math.floor(visibleLines * 0.72));
    if (localT < 0.08) smoothScroll = 0;
    smoothScroll += (targetScroll - smoothScroll) * 0.22;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, panelY + 2, W, panelH - 2);
    ctx.clip();

    ctx.font = `${codeFontSize}px ${FONT}`;
    ctx.textBaseline = "top";
    const charW = ctx.measureText("0").width;
    const gutterW = Math.round(charW * 4.2);
    const codeX = padX + gutterW;

    const firstIdx = Math.max(0, Math.floor(smoothScroll) - 1);
    const lastIdx = Math.min(lines.length - 1, firstIdx + visibleLines + 2);

    for (let i = firstIdx; i <= lastIdx; i++) {
      if (i > activeLine) break;
      const y = codeTop + (i - smoothScroll) * lineH;
      if (y + lineH < panelY || y > H) continue;

      const entry = lines[i];
      // Line number
      ctx.fillStyle = dark ? "#475569" : "#94a3b8";
      ctx.fillText(entry.num, padX, y);

      let maxChars = i < activeLine ? entry.len : activeChars;
      let drawn = 0;
      let x = codeX;

      for (const tok of entry.tokens) {
        if (drawn >= maxChars) break;
        const take = Math.min(tok.text.length, maxChars - drawn);
        const slice = tok.text.slice(0, take);
        ctx.fillStyle = dark ? tok.color : "#1e293b";
        ctx.fillText(slice, x, y);
        x += slice.length * charW;
        drawn += take;
      }

      // Glowing typing cursor on the active line
      if (i === activeLine) {
        const blink = 0.45 + 0.55 * Math.abs(Math.sin(t * 7.5));
        ctx.fillStyle = dark ? `rgba(255,170,205,${blink.toFixed(2)})` : `rgba(30,41,59,${blink.toFixed(2)})`;
        ctx.fillRect(x + 1, y + 1, Math.max(2, charW * 0.65), codeFontSize * 1.05);
      }
    }

    ctx.restore();
  }

  window.ReelsStudio = { drawReelsPanel, DEFAULT_BRAND };
})();
