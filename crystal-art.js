/*
 * Crystal Bloom 3D Renderer
 * -------------------------
 * Transforms any uploaded photo into a living 3D luminous diamond-stipple bloom
 * with depth-mapped perspective rotation, radial unfold animation, sweeping
 * 3D specular highlights, floating diamond dust, and 4-point star sparkles.
 */
(() => {
  "use strict";

  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hash = (a, b, c = 0) => {
    const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
    return s - Math.floor(s);
  };

  function createCrystalScene(image, samples, bgMask, cols, rows, anatomy) {
    const { cPeak } = samples;
    const { fgMinR, fgMaxR } = anatomy;
    let fgMinC = cols, fgMaxC = 0;
    for (let r = fgMinR; r <= fgMaxR; r++) {
      for (let c = 0; c < cols; c++) {
        if (!bgMask[r * cols + c]) {
          if (c < fgMinC) fgMinC = c;
          if (c > fgMaxC) fgMaxC = c;
        }
      }
    }

    const imgAspect = image.width / image.height;
    const S_SIZE = 220;
    const sW = imgAspect >= 1 ? S_SIZE : Math.max(84, Math.round(S_SIZE * imgAspect));
    const sH = imgAspect >= 1 ? Math.max(84, Math.round(S_SIZE / imgAspect)) : S_SIZE;
    const off = document.createElement("canvas");
    off.width = sW; off.height = sH;
    const octx = off.getContext("2d", { willReadFrequently: true });
    octx.imageSmoothingQuality = "high";
    octx.drawImage(image, 0, 0, sW, sH);
    const px = octx.getImageData(0, 0, sW, sH).data;

    const uMin = fgMinC / cols, uMax = (fgMaxC + 1) / cols;
    const vMin = fgMinR / rows, vMax = (fgMaxR + 1) / rows;
    const x0 = Math.max(0, Math.floor(uMin * sW)), x1 = Math.min(sW - 1, Math.ceil(uMax * sW));
    const y0 = Math.max(0, Math.floor(vMin * sH)), y1 = Math.min(sH - 1, Math.ceil(vMax * sH));
    const spanX = Math.max(1, x1 - x0), spanY = Math.max(1, y1 - y0);
    const maxSpan = Math.max(spanX, spanY);

    const beads = [];
    const brightAnchors = [];
    let sumR = 0, sumG = 0, sumB = 0, satWeightSum = 0;

    for (let y = y0; y <= y1; y++) {
      const gr = clamp(Math.floor((y / sH) * rows), 0, rows - 1);
      for (let x = x0; x <= x1; x++) {
        const gc = clamp(Math.floor((x / sW) * cols), 0, cols - 1);
        const maskIdx = gr * cols + gc;
        if (bgMask[maskIdx]) continue;

        const p = (y * sW + x) * 4;
        const R = px[p], G = px[p + 1], B = px[p + 2], A = px[p + 3];
        if (A < 24) continue;

        const sat = Math.max(R, G, B) - Math.min(R, G, B);
        const lum = (0.2126 * R + 0.7152 * G + 0.0722 * B) / 255;

        // Normalized [-0.95, 0.95] subject space centered cleanly without any heart enclosure
        const nx = ((x - (x0 + x1) * 0.5) / maxSpan) * 1.9;
        const ny = ((y - (y0 + y1) * 0.5) / maxSpan) * 1.9;

        const detail = cPeak[maskIdx] * 0.42;
        const dLum = clamp(lum + detail, 0, 1);
        const radial = Math.hypot(nx, ny);
        const z = 0.32 * Math.sqrt(Math.max(0, 1 - Math.min(1, radial * 0.75) ** 2)) + dLum * 0.16;

        if (sat > 25) {
          const w = sat / 255;
          sumR += R * w; sumG += G * w; sumB += B * w; satWeightSum += w;
        }

        const grey = (R + G + B) / 3;
        const boost = 1.18;
        const cr = clamp(Math.round(grey + (R - grey) * boost), 0, 255);
        const cg = clamp(Math.round(grey + (G - grey) * boost), 0, 255);
        const cb = clamp(Math.round(grey + (B - grey) * boost), 0, 255);
        const q = (v) => clamp(Math.round(v / 8) * 8, 0, 255);
        const styles = [
          `rgb(${q(cr * 0.90)},${q(cg * 0.90)},${q(cb * 0.90)})`,
          `rgb(${q(cr * 1.02 + 8)},${q(cg * 1.02 + 7)},${q(cb * 1.02 + 8)})`,
          `rgb(${q(cr * 1.08 + 26)},${q(cg * 1.06 + 22)},${q(cb * 1.08 + 26)})`,
        ];

        const jx = (hash(x, y, 1) - 0.5) * 0.005;
        const jy = (hash(x, y, 2) - 0.5) * 0.005;
        const arrive = 0.35 + clamp(radial * 1.25, 0, 1.55) + hash(x, y, 3) * 0.45;

        const bead = {
          x: nx + jx,
          y: ny + jy,
          z,
          nx: nx * 0.58,
          ny: ny * 0.58,
          nz: 0.78,
          styles,
          a: clamp(A / 255, 0.25, 1),
          lum: dLum,
          size: 0.86 + dLum * 0.5 + (sat > 55 ? 0.16 : 0),
          arrive,
          seed: hash(x, y, 9),
          ang: Math.atan2(ny, nx),
        };
        beads.push(bead);

        if (dLum > 0.72 && hash(x, y, 17) > 0.992 && brightAnchors.length < 28) {
          brightAnchors.push({ x: bead.x, y: bead.y, z: bead.z + 0.04, arrive: arrive + 0.3, seed: bead.seed });
        }
      }
    }

    const accent = satWeightSum > 1
      ? [Math.round(sumR / satWeightSum), Math.round(sumG / satWeightSum), Math.round(sumB / satWeightSum)]
      : [235, 145, 175];

    const sparkles = Array.from({ length: 110 }, (_, i) => ({
      x: (hash(i, 41) - 0.5) * 3.0,
      y: (hash(i, 42) - 0.5) * 2.6,
      z: (hash(i, 43) - 0.5) * 1.4,
      size: 0.8 + hash(i, 44) * 1.9,
      phase: hash(i, 45) * TAU,
      speed: 0.5 + hash(i, 46) * 1.1,
    }));

    return { beads, brightAnchors, sparkles, accent };
  }

  function drawStar(ctx, x, y, r, alpha, color = "#ffffff") {
    if (alpha <= 0.02 || r <= 0.2) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.4, 0, TAU);
    ctx.fill();
    const arm = r * 2.4;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(0.7, r * 0.32);
    ctx.beginPath();
    ctx.moveTo(x - arm, y); ctx.lineTo(x + arm, y);
    ctx.moveTo(x, y - arm); ctx.lineTo(x, y + arm);
    ctx.stroke();
    ctx.restore();
  }

  function renderCrystalFrame(ctx, scene, state) {
    const { W, H, stage, t, motion, dark, mouse, ripples, debug, image } = state;
    const S = stage || { x: 0, y: 0, w: W, h: H };
    const { beads, brightAnchors, sparkles, accent } = scene;
    const [ar, ag, ab] = accent;

    ctx.fillStyle = dark ? "#040406" : "#f4f2f4";
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.beginPath();
    ctx.rect(S.x, S.y, S.w, S.h);
    ctx.clip();

    const cxScreen = S.x + S.w * 0.5;
    const cyScreen = S.y + S.h * 0.5;
    const scale = Math.min(S.w * 0.42, S.h * 0.42);
    const focal = scale * 4.2;

    const halo = ctx.createRadialGradient(cxScreen, cyScreen, 0, cxScreen, cyScreen, scale * 1.85);
    halo.addColorStop(0, dark ? `rgba(${ar},${ag},${ab},0.10)` : `rgba(${ar},${ag},${ab},0.08)`);
    halo.addColorStop(0.55, dark ? `rgba(${ar},${ag},${ab},0.03)` : `rgba(${ar},${ag},${ab},0.02)`);
    halo.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(S.x, S.y, S.w, S.h);

    const pres = mouse.presence;
    const lookX = clamp((mouse.sx - cxScreen) / Math.max(S.w * 0.45, 1), -1, 1) * pres;
    const lookY = clamp((mouse.sy - cyScreen) / Math.max(S.h * 0.45, 1), -1, 1) * pres;

    const autoYaw = Math.sin(t * 0.55) * 0.20 + Math.sin(t * 0.23) * 0.07;
    const autoPitch = Math.sin(t * 0.41 + 0.7) * 0.08;
    const bobY = Math.sin(t * 1.05) * 0.018 * motion;

    const yaw = (autoYaw * (1 - pres * 0.4) + lookX * 0.36) * motion;
    const pitch = (autoPitch * (1 - pres * 0.4) - lookY * 0.22) * motion;

    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const cosP = Math.cos(pitch), sinP = Math.sin(pitch);

    const project = (x, y, z) => {
      const rx = x * cosY - z * sinY;
      const rz1 = x * sinY + z * cosY;
      const ry = (y + bobY) * cosP - rz1 * sinP;
      const rz = (y + bobY) * sinP + rz1 * cosP;
      const p = focal / (focal - rz * scale);
      return [cxScreen + rx * scale * p, cyScreen + ry * scale * p, rz, p];
    };

    const rotNormal = (nx, ny, nz) => {
      const rx = nx * cosY - nz * sinY;
      const rz1 = nx * sinY + nz * cosY;
      const ry = ny * cosP - rz1 * sinP;
      const rz = ny * sinP + rz1 * cosP;
      return [rx, ry, rz];
    };

    const swing = 0.52 * Math.sin(t * 0.85);
    const lx0 = -0.35 + swing + lookX * 0.55;
    const ly0 = -0.58 + lookY * 0.35;
    const lz0 = 0.78;
    const lLen = Math.hypot(lx0, ly0, lz0) || 1;
    const lx = lx0 / lLen, ly = ly0 / lLen, lz = lz0 / lLen;

    // 1. Floating 3D diamond dust
    for (const sp of sparkles) {
      const driftY = ((sp.y - t * 0.04 * sp.speed + 1.3) % 2.6 + 2.6) % 2.6 - 1.3;
      const [sx, sy, , p] = project(sp.x, driftY, sp.z);
      const twinkle = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * 2.4 * sp.speed + sp.phase), 3);
      ctx.fillStyle = dark ? `rgba(255,245,250,${0.45 * twinkle})` : `rgba(80,70,85,${0.35 * twinkle})`;
      ctx.fillRect(sx, sy, sp.size * p, sp.size * p);
    }

    // 2. Subject micro-beads with radial bloom & 3D specular light
    const beadSizeBase = Math.max(2.1, scale / 100);
    let lastBeadStyle = "";
    let lastBeadAlpha = -1;

    for (let i = 0; i < beads.length; i++) {
      const b = beads[i];
      const age = smooth(0, 0.75, t - b.arrive);
      if (age <= 0.01) continue;

      const curl = (1 - age) * (1 - age);
      const bx = b.x * (1 - curl * 0.38) + Math.sin(b.ang + curl * 1.4) * curl * 0.08;
      const by = b.y * (1 - curl * 0.38) + curl * 0.08;
      const bz = b.z - curl * 0.20;

      let [sx, sy, , p] = project(bx, by, bz);

      if (pres > 0.01) {
        const dx = sx - mouse.sx, dy = sy - mouse.sy;
        const d2 = dx * dx + dy * dy;
        const rad = Math.max(90, H * 0.15);
        if (d2 < rad * rad) {
          const d = Math.sqrt(d2) || 1;
          const f = (1 - d2 / (rad * rad)) ** 2 * pres;
          const wave = Math.sin(d * 0.08 - t * 5.5) * f * 3.5 * motion;
          sx += (dx / d) * wave; sy += (dy / d) * wave;
        }
      }
      for (const rp of ripples) {
        const ageR = t - rp.t;
        if (ageR < 0 || ageR > 2.2) continue;
        const rdx = sx - rp.x, rdy = sy - rp.y, rd = Math.hypot(rdx, rdy);
        const band = 1 - Math.abs(rd - ageR * 380) / 48;
        if (band > 0) {
          const k = band * band * (1 - ageR / 2.2) * 8;
          sx += (rdx / (rd || 1)) * k; sy += (rdy / (rd || 1)) * k;
        }
      }

      const [rnx, rny, rnz] = rotNormal(b.nx, b.ny, b.nz);
      const spec = rnx * lx + rny * ly + rnz * lz + (b.seed - 0.5) * 0.18;
      const tier = spec > 0.78 ? 2 : spec > 0.54 ? 1 : 0;
      const style = b.styles[tier];
      const qa = Math.round(clamp(age * b.a, 0, 1) * 10) / 10;
      if (qa !== lastBeadAlpha) { ctx.globalAlpha = qa; lastBeadAlpha = qa; }
      if (style !== lastBeadStyle) { ctx.fillStyle = style; lastBeadStyle = style; }
      const sz = b.size * beadSizeBase * p;
      ctx.fillRect(sx - sz * 0.5, sy - sz * 0.5, sz, sz);
    }
    ctx.globalAlpha = 1;

    // 3. Subtle 4-point diamond star glints on bright highlight anchors
    for (const st of brightAnchors) {
      const age = smooth(0, 0.5, t - st.arrive);
      if (age <= 0.01) continue;
      const [sx, sy, , p] = project(st.x, st.y, st.z);
      const twinkle = Math.pow(0.5 + 0.5 * Math.sin(t * 2.5 + st.seed * 19 + yaw * 6), 6);
      if (twinkle > 0.45) {
        drawStar(ctx, sx, sy, (1.4 + twinkle * 2.0) * p, age * twinkle * 0.85, dark ? "#ffffff" : `rgb(${ar},${ag},${ab})`);
      }
    }

    if (dark) {
      const bw = Math.max(1, Math.ceil(W / 4)), bh = Math.max(1, Math.ceil(H / 4));
      if (!scene._bloom) {
        scene._bloom = document.createElement("canvas");
        scene._bctx = scene._bloom.getContext("2d");
      }
      const bloom = scene._bloom, bctx = scene._bctx;
      if (bloom.width !== bw || bloom.height !== bh) { bloom.width = bw; bloom.height = bh; }
      bctx.save();
      bctx.clearRect(0, 0, bw, bh);
      bctx.filter = "blur(2px)";
      bctx.drawImage(ctx.canvas, 0, 0, bw, bh);
      bctx.restore();
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = 0.24;
      ctx.drawImage(bloom, 0, 0, W, H);
      ctx.restore();
    }

    if (debug && image) {
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.drawImage(image, cxScreen - scale * 0.9, cyScreen - scale * 0.9, scale * 1.8, scale * 1.8);
      ctx.restore();
    }
    ctx.restore();
  }

  window.CrystalArt = { createCrystalScene, renderCrystalFrame };
})();
