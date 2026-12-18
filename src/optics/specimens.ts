// compound-microscope-3d/src/optics/specimens.ts
import { SpecimenId } from '../types';

/** Fast deterministic hash in [0, 1) from integer coordinates. */
function hash2(ix: number, iy: number, seed = 0): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  n = n ^ (n >>> 16);
  return (n >>> 0) / 4294967296;
}

export interface SpecimenRenderParams {
  ctx: CanvasRenderingContext2D;
  specimen: SpecimenId;
  /** Canvas width & height (square) */
  sizePx: number;
  /** Field-of-view diameter in micrometers */
  fovUm: number;
  /** Optical center on slide in micrometers */
  centerUmX: number;
  centerUmY: number;
  /** Iris contrast boost factor [0..1] (higher when iris is more closed) */
  irisContrastBoost: number;
  /** Time in seconds for subtle wet-mount Brownian motion on yeast/spirogyra */
  timeSec: number;
}

/**
 * Renders resolution-independent brightfield microscopy specimen imagery directly in
 * physical micrometer coordinates so 4x (5000 µm) through 100x (200 µm) stay razor sharp.
 */
export function renderSpecimenField(params: SpecimenRenderParams): void {
  const { ctx, specimen, sizePx, fovUm, centerUmX, centerUmY, irisContrastBoost, timeSec } = params;
  const pxPerUm = sizePx / fovUm;
  const halfFovUm = fovUm * 0.56; // Slight overscan for edge cells

  // Brightfield Köhler background tint calibrated per stain/mount
  let bgBase = '#f4ebd4';
  if (specimen === 'onion') bgBase = '#f5e8c8';
  else if (specimen === 'cheek') bgBase = '#ebf2f8';
  else if (specimen === 'spirogyra') bgBase = '#eff4ee';
  else if (specimen === 'yeast') bgBase = '#f4eded';

  ctx.fillStyle = bgBase;
  ctx.fillRect(0, 0, sizePx, sizePx);

  // Subtle uneven mount medium wash
  const bgGrad = ctx.createRadialGradient(
    sizePx * 0.48,
    sizePx * 0.46,
    sizePx * 0.04,
    sizePx * 0.5,
    sizePx * 0.5,
    sizePx * 0.55
  );
  bgGrad.addColorStop(0, 'rgba(255,255,255,0.22)');
  bgGrad.addColorStop(1, 'rgba(180,170,150,0.08)');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, sizePx, sizePx);

  ctx.save();
  // Transform world micrometers -> canvas pixels (centered)
  ctx.translate(sizePx * 0.5, sizePx * 0.5);
  ctx.scale(pxPerUm, pxPerUm);
  ctx.translate(-centerUmX, -centerUmY);

  switch (specimen) {
    case 'onion':
      drawOnionEpidermis(ctx, centerUmX, centerUmY, halfFovUm, pxPerUm, irisContrastBoost);
      break;
    case 'cheek':
      drawCheekCells(ctx, centerUmX, centerUmY, halfFovUm, pxPerUm, irisContrastBoost);
      break;
    case 'spirogyra':
      drawSpirogyra(ctx, centerUmX, centerUmY, halfFovUm, pxPerUm, irisContrastBoost, timeSec);
      break;
    case 'yeast':
      drawYeast(ctx, centerUmX, centerUmY, halfFovUm, pxPerUm, irisContrastBoost, timeSec);
      break;
  }

  ctx.restore();
}

// ============================================================================
// 1. ONION EPIDERMIS (Allium cepa — Iodine-KI Stained)
// Real cells: ~240 µm × 74 µm elongated brick-like polygonal epidermis
// ============================================================================
function drawOnionEpidermis(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfFov: number,
  pxPerUm: number,
  irisContrast: number
): void {
  const cellW = 235;
  const cellH = 74;

  // Gentle slight tissue sheet tilt (~7 degrees) for natural lab mount feel
  ctx.save();
  ctx.rotate(0.12);

  // Transform bounds to rotated frame
  const cosR = Math.cos(-0.12);
  const sinR = Math.sin(-0.12);
  const rcx = cx * cosR - cy * sinR;
  const rcy = cx * sinR + cy * cosR;
  const span = halfFov * 1.35;

  const colMin = Math.floor((rcx - span) / cellW) - 1;
  const colMax = Math.ceil((rcx + span) / cellW) + 1;
  const rowMin = Math.floor((rcy - span) / cellH) - 1;
  const rowMax = Math.ceil((rcy + span) / cellH) + 1;

  // Keep cell count comfortable at 4x while preserving complete visual density
  const highDetail = pxPerUm > 0.35;
  const ultraDetail = pxPerUm > 1.2;

  const wallAlpha = 0.56 + irisContrast * 0.28;
  const wallWidth = Math.max(1.1 / pxPerUm, 2.8);

  for (let row = rowMin; row <= rowMax; row++) {
    const rowShift = (row & 1) * (cellW * 0.48) + (hash2(row, 19, 1) - 0.5) * 34;

    for (let col = colMin; col <= colMax; col++) {
      const h0 = hash2(col, row, 10);
      const h1 = hash2(col, row, 21);
      const h2 = hash2(col, row, 32);
      const h3 = hash2(col, row, 43);

      const x0 = col * cellW + rowShift;
      const y0 = row * cellH;
      const w = cellW * (0.9 + h0 * 0.22);
      const h = cellH * (0.88 + h1 * 0.22);

      // Subtle organic polygon vertices (6-point tapered plant cell wall)
      const taper = 11 + h2 * 10;
      const jx1 = (hash2(col, row, 51) - 0.5) * 9;
      const jy1 = (hash2(col, row, 52) - 0.5) * 6;
      const jx2 = (hash2(col + 1, row, 51) - 0.5) * 9;
      const jy2 = (hash2(col + 1, row, 52) - 0.5) * 6;

      ctx.beginPath();
      ctx.moveTo(x0 + taper + jx1, y0 + jy1);
      ctx.lineTo(x0 + w - taper + jx2, y0 + jy2);
      ctx.lineTo(x0 + w + jx2, y0 + h * 0.5);
      ctx.lineTo(x0 + w - taper + jx2, y0 + h + jy2);
      ctx.lineTo(x0 + taper + jx1, y0 + h + jy1);
      ctx.lineTo(x0 + jx1, y0 + h * 0.5);
      ctx.closePath();

      // Translucent golden-amber iodine stained cytoplasm tint variation
      const shade = Math.floor(214 + (h3 - 0.5) * 26);
      ctx.fillStyle = `rgba(${shade}, ${Math.floor(shade * 0.8)}, ${Math.floor(shade * 0.44)}, ${0.26 + h0 * 0.14})`;
      ctx.fill();

      // Double-contour cellulose wall: pale refractile outer sheen + crisp amber inner wall
      if (highDetail) {
        ctx.strokeStyle = `rgba(255, 244, 212, ${0.42 + irisContrast * 0.22})`;
        ctx.lineWidth = wallWidth * 1.9;
        ctx.stroke();
      }

      ctx.strokeStyle = `rgba(128, 74, 18, ${wallAlpha})`;
      ctx.lineWidth = wallWidth;
      ctx.stroke();

      // Subtle inner plasma membrane / vacuole contour at 40x & 100x
      if (ultraDetail) {
        ctx.save();
        ctx.strokeStyle = `rgba(165, 112, 42, ${0.24 + irisContrast * 0.18})`;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.roundRect(x0 + 13, y0 + 8, w - 26, h - 16, 10);
        ctx.stroke();

        // Fine cytoplasmic stippling near periphery
        ctx.fillStyle = 'rgba(135, 86, 26, 0.2)';
        for (let g = 0; g < 10; g++) {
          const gx = x0 + 18 + hash2(col * 17 + g, row, 91) * (w - 36);
          const gy = y0 + 10 + hash2(col, row * 19 + g, 92) * (h - 20);
          ctx.beginPath();
          ctx.arc(gx, gy, 1.3 + hash2(g, col, 93) * 1.4, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Prominent iodine-stained ovoid nucleus perched near cell margin
      if (h2 > 0.14) {
        const nucX = x0 + 36 + h0 * (w - 72);
        const nucY = y0 + (h1 > 0.5 ? h * 0.27 : h * 0.73);
        const nucR = 8.5 + h3 * 3.8;

        const nGrad = ctx.createRadialGradient(nucX - nucR * 0.25, nucY - nucR * 0.25, 1, nucX, nucY, nucR);
        nGrad.addColorStop(0, `rgba(164, 96, 24, ${0.72 + irisContrast * 0.18})`);
        nGrad.addColorStop(0.75, `rgba(116, 58, 12, ${0.84 + irisContrast * 0.12})`);
        nGrad.addColorStop(1, 'rgba(92, 46, 10, 0.4)');

        ctx.fillStyle = nGrad;
        ctx.beginPath();
        ctx.ellipse(nucX, nucY, nucR * 1.16, nucR * 0.92, (h0 - 0.5) * 0.5, 0, Math.PI * 2);
        ctx.fill();

        // Dark nucleolus + nuclear envelope at 10x–100x
        if (highDetail) {
          ctx.strokeStyle = `rgba(82, 40, 8, ${0.58 + irisContrast * 0.22})`;
          ctx.lineWidth = Math.max(0.8 / pxPerUm, 1.1);
          ctx.stroke();

          ctx.fillStyle = 'rgba(64, 28, 6, 0.85)';
          ctx.beginPath();
          ctx.arc(nucX + nucR * 0.2, nucY - nucR * 0.1, nucR * 0.28, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // Occasional small trapped air bubble (classic brightfield microscopy realism)
  const bTile = 950;
  const bxMin = Math.floor((rcx - span) / bTile);
  const bxMax = Math.ceil((rcx + span) / bTile);
  const byMin = Math.floor((rcy - span) / bTile);
  const byMax = Math.ceil((rcy + span) / bTile);
  for (let bx = bxMin; bx <= bxMax; bx++) {
    for (let by = byMin; by <= byMax; by++) {
      if (hash2(bx, by, 701) < 0.28) {
        const px = bx * bTile + hash2(bx, by, 702) * bTile;
        const py = by * bTile + hash2(bx, by, 703) * bTile;
        const br = 24 + hash2(bx, by, 704) * 32;
        ctx.save();
        ctx.fillStyle = 'rgba(255, 253, 245, 0.45)';
        ctx.beginPath();
        ctx.arc(px, py, br, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(38, 32, 24, ${0.66 + irisContrast * 0.2})`;
        ctx.lineWidth = Math.max(2.2 / pxPerUm, br * 0.12);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  ctx.restore();
}

// ============================================================================
// 2. HUMAN CHEEK CELLS (Buccal Squamous Epithelium — Methylene Blue Stain)
// Real cells: 55–85 µm irregular thin polygonal squamous sheets + 10 µm dark nucleus
// ============================================================================
function drawCheekCells(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfFov: number,
  pxPerUm: number,
  irisContrast: number
): void {
  const tile = 165;
  const txMin = Math.floor((cx - halfFov) / tile) - 1;
  const txMax = Math.ceil((cx + halfFov) / tile) + 1;
  const tyMin = Math.floor((cy - halfFov) / tile) - 1;
  const tyMax = Math.ceil((cy + halfFov) / tile) + 1;

  const highDetail = pxPerUm > 0.3;
  const ultraDetail = pxPerUm > 1.0;

  for (let ty = tyMin; ty <= tyMax; ty++) {
    for (let tx = txMin; tx <= txMax; tx++) {
      // Natural clumped distribution, guaranteeing a rich central buccal cluster right near (0, 0)
      const nearOrigin = Math.abs(tx) <= 1 && Math.abs(ty) <= 1;
      const clusterSeed = hash2(Math.floor(tx / 2), Math.floor(ty / 2), 300);
      const cellCount = nearOrigin
        ? 2 + (Math.abs(tx + ty) % 2)
        : clusterSeed > 0.28
          ? 1 + Math.floor(hash2(tx, ty, 301) * 3)
          : 0;

      for (let k = 0; k < cellCount; k++) {
        const s = k * 37;
        const px = tx * tile + (0.12 + hash2(tx, ty, 310 + s) * 0.76) * tile;
        const py = ty * tile + (0.12 + hash2(tx, ty, 311 + s) * 0.76) * tile;
        const radius = 29 + hash2(tx, ty, 312 + s) * 18; // 58..94 µm diameter!
        const rot = hash2(tx, ty, 313 + s) * Math.PI * 2;
        const aspect = 0.74 + hash2(tx, ty, 314 + s) * 0.42;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);

        // Irregular organic 9-point squamous plasma membrane contour
        const pts = 9;
        const vx: number[] = [];
        const vy: number[] = [];
        for (let i = 0; i < pts; i++) {
          const a = (i / pts) * Math.PI * 2;
          const rMod = 0.76 + hash2(tx * 13 + i, ty * 17 + k, 320) * 0.42;
          vx.push(Math.cos(a) * radius * rMod);
          vy.push(Math.sin(a) * radius * aspect * rMod);
        }

        ctx.beginPath();
        for (let i = 0; i < pts; i++) {
          const next = (i + 1) % pts;
          const mx = (vx[i] + vx[next]) * 0.5;
          const my = (vy[i] + vy[next]) * 0.5;
          if (i === 0) {
            const prev = pts - 1;
            ctx.moveTo((vx[prev] + vx[0]) * 0.5, (vy[prev] + vy[0]) * 0.5);
          }
          ctx.quadraticCurveTo(vx[i], vy[i], mx, my);
        }
        ctx.closePath();

        // Pale translucent methylene-blue stained cytoplasm
        const stainStrength = 0.22 + hash2(tx, ty, 330 + s) * 0.16 + irisContrast * 0.12;
        ctx.fillStyle = `rgba(98, 154, 224, ${stainStrength})`;
        ctx.fill();

        ctx.strokeStyle = `rgba(38, 86, 162, ${0.42 + irisContrast * 0.28})`;
        ctx.lineWidth = Math.max(0.9 / pxPerUm, 1.35);
        ctx.stroke();

        // Subtle cytoplasmic fold crease line (classic squamous cheek cell signature)
        if (highDetail && hash2(tx, ty, 335 + s) > 0.35) {
          ctx.strokeStyle = `rgba(54, 108, 188, ${0.26 + irisContrast * 0.18})`;
          ctx.lineWidth = Math.max(0.7 / pxPerUm, 1.0);
          ctx.beginPath();
          ctx.moveTo(-radius * 0.58, -radius * 0.25);
          ctx.quadraticCurveTo(0, radius * 0.12, radius * 0.52, -radius * 0.18);
          ctx.stroke();
        }

        // Cytoplasmic micro-granules & oral bacteria specks at 40x & 100x
        if (ultraDetail) {
          ctx.fillStyle = `rgba(34, 72, 146, ${0.26 + irisContrast * 0.18})`;
          for (let g = 0; g < 16; g++) {
            const ga = hash2(tx + g, ty + k, 340) * Math.PI * 2;
            const gd = Math.sqrt(hash2(tx, ty + g * 3, 341)) * radius * 0.68;
            ctx.beginPath();
            ctx.arc(Math.cos(ga) * gd, Math.sin(ga) * gd * aspect, 0.9 + hash2(g, tx, 342) * 1.1, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Dense cobalt-blue oval nucleus (9–13 µm) with dark chromatin dots
        const nx = (hash2(tx, ty, 350 + s) - 0.5) * radius * 0.38;
        const ny = (hash2(tx, ty, 351 + s) - 0.5) * radius * 0.28;
        const nr = 4.8 + hash2(tx, ty, 352 + s) * 2.1;

        const nGrad = ctx.createRadialGradient(nx - nr * 0.25, ny - nr * 0.2, 0.6, nx, ny, nr * 1.2);
        nGrad.addColorStop(0, '#305ea8');
        nGrad.addColorStop(0.7, '#1b3e84');
        nGrad.addColorStop(1, 'rgba(20, 48, 112, 0.72)');

        ctx.fillStyle = nGrad;
        ctx.beginPath();
        ctx.ellipse(nx, ny, nr * 1.22, nr * 0.92, (hash2(tx, ty, 353 + s) - 0.5) * 1.2, 0, Math.PI * 2);
        ctx.fill();

        if (highDetail) {
          ctx.strokeStyle = 'rgba(14, 34, 82, 0.75)';
          ctx.lineWidth = Math.max(0.6 / pxPerUm, 0.85);
          ctx.stroke();

          if (ultraDetail) {
            // Chromatin stippling inside nucleus
            ctx.fillStyle = 'rgba(10, 22, 58, 0.65)';
            for (let c = 0; c < 5; c++) {
              const ca = hash2(tx + c, ty + k, 360) * Math.PI * 2;
              const cd = hash2(tx, ty + c, 361) * nr * 0.6;
              ctx.beginPath();
              ctx.arc(nx + Math.cos(ca) * cd, ny + Math.sin(ca) * cd, 0.85, 0, Math.PI * 2);
              ctx.fill();
            }
          }
        }

        ctx.restore();
      }
    }
  }
}

// ============================================================================
// 3. SPIROGYRA (Spirogyra sp. — Filamentous Freshwater Green Alga)
// Real filaments: 38–46 µm wide, 120–160 µm cylindrical cells, helical ribbon chloroplasts + pyrenoids
// ============================================================================
function drawSpirogyra(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfFov: number,
  pxPerUm: number,
  irisContrast: number,
  timeSec: number
): void {
  // Deterministic family of long gently sweeping filaments across the entire slide
  const filaments = [
    { x0: 0, y0: -55, angle: 0.24, curve: 0.00018, width: 42, cellLen: 138, strands: 2, phase: 0.3 },
    { x0: 85, y0: 92, angle: -0.42, curve: -0.00014, width: 38, cellLen: 126, strands: 1, phase: 1.7 },
    { x0: -210, y0: 210, angle: 0.86, curve: 0.00012, width: 44, cellLen: 148, strands: 2, phase: 2.4 },
    { x0: 360, y0: -280, angle: -1.18, curve: 0.00016, width: 40, cellLen: 132, strands: 2, phase: 0.9 },
    { x0: -520, y0: -410, angle: 0.14, curve: -0.00011, width: 45, cellLen: 152, strands: 1, phase: 4.1 },
    { x0: 640, y0: 460, angle: -0.28, curve: 0.00015, width: 39, cellLen: 130, strands: 2, phase: 3.3 },
    { x0: -880, y0: 320, angle: 0.62, curve: -0.00013, width: 42, cellLen: 144, strands: 2, phase: 5.0 },
    { x0: 1120, y0: -180, angle: -0.78, curve: 0.0001, width: 43, cellLen: 140, strands: 1, phase: 1.1 },
    { x0: -140, y0: -980, angle: 0.35, curve: 0.00012, width: 41, cellLen: 136, strands: 2, phase: 2.8 },
    { x0: 260, y0: 1050, angle: -0.18, curve: -0.00014, width: 44, cellLen: 150, strands: 2, phase: 0.4 },
    { x0: -1420, y0: -780, angle: 0.52, curve: 0.0001, width: 40, cellLen: 135, strands: 1, phase: 3.9 },
    { x0: 1580, y0: 940, angle: -0.58, curve: -0.00012, width: 42, cellLen: 142, strands: 2, phase: 2.0 },
  ];

  // Subtle aquatic micro-drift in wet mount
  const driftX = Math.sin(timeSec * 0.45) * 0.6;
  const driftY = Math.cos(timeSec * 0.38) * 0.5;
  const highDetail = pxPerUm > 0.32;
  const ultraDetail = pxPerUm > 1.0;

  for (let fi = 0; fi < filaments.length; fi++) {
    const f = filaments[fi];
    const cosA = Math.cos(f.angle);
    const sinA = Math.sin(f.angle);

    // Project view center onto filament's local coordinate axis (s along filament, n perpendicular)
    const dx = cx - (f.x0 + driftX);
    const dy = cy - (f.y0 + driftY);
    const sCenter = dx * cosA + dy * sinA;
    const nCenter = -dx * sinA + dy * cosA;

    // Gentle parabolic bow along filament
    const bowAtCenter = f.curve * sCenter * sCenter;
    if (Math.abs(nCenter - bowAtCenter) > halfFov + 380) continue;

    const sStart = sCenter - halfFov - f.cellLen;
    const sEnd = sCenter + halfFov + f.cellLen;
    const segMin = Math.floor(sStart / f.cellLen);
    const segMax = Math.ceil(sEnd / f.cellLen);

    const halfW = f.width * 0.5;

    for (let seg = segMin; seg <= segMax; seg++) {
      const s0 = seg * f.cellLen;
      const s1 = s0 + f.cellLen;
      const sm = (s0 + s1) * 0.5;

      // Local frame tangent at cell midpoint
      const bow = f.curve * sm * sm;
      const slope = 2 * f.curve * sm;
      const localAngle = f.angle + Math.atan(slope);
      const wx = f.x0 + driftX + sm * cosA - bow * sinA;
      const wy = f.y0 + driftY + sm * sinA + bow * cosA;

      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(localAngle);

      const halfL = f.cellLen * 0.5;

      // Mucilaginous hyaline sheath + transparent cylindrical cell body
      ctx.fillStyle = 'rgba(214, 240, 214, 0.44)';
      ctx.fillRect(-halfL, -halfW, f.cellLen, f.width);

      // Draw helical spiral ribbon chloroplasts (back pass first, then front pass!)
      const turns = 2.6 + (hash2(fi, seg, 401) - 0.5) * 0.5;
      const sampleSteps = ultraDetail ? 56 : highDetail ? 34 : 18;
      const ribbonW = f.width * 0.21;

      for (let pass = 0; pass < 2; pass++) {
        // pass 0 = back wall of cylinder (softer translucent green), pass 1 = front wall (vivid emerald!)
        const isFront = pass === 1;
        for (let st = 0; st < f.strands; st++) {
          const strandPhase = f.phase + st * Math.PI + seg * 0.6;
          ctx.strokeStyle = isFront
            ? `rgba(30, 146, 56, ${0.8 + irisContrast * 0.14})`
            : `rgba(88, 178, 98, ${0.42 + irisContrast * 0.12})`;
          ctx.lineWidth = ribbonW;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          let drawing = false;
          for (let i = 0; i <= sampleSteps; i++) {
            const u = i / sampleSteps;
            const x = -halfL + 4 + u * (f.cellLen - 8);
            const theta = strandPhase + u * turns * Math.PI * 2;
            const depth = Math.cos(theta);
            const y = Math.sin(theta) * (halfW - ribbonW * 0.65);

            const matchPass = isFront ? depth >= -0.08 : depth <= 0.08;
            if (matchPass) {
              if (!drawing) {
                ctx.beginPath();
                ctx.moveTo(x, y);
                drawing = true;
              } else {
                ctx.lineTo(x, y);
              }
            } else if (drawing) {
              ctx.stroke();
              drawing = false;
            }
          }
          if (drawing) ctx.stroke();

          // Bright refractile pyrenoid starch bodies along the front chloroplast ribbon!
          if (isFront && highDetail) {
            const pyrenoids = 6;
            for (let p = 0; p < pyrenoids; p++) {
              const u = (p + 0.5) / pyrenoids;
              const theta = strandPhase + u * turns * Math.PI * 2;
              if (Math.cos(theta) < 0.05) continue;
              const px = -halfL + 4 + u * (f.cellLen - 8);
              const py = Math.sin(theta) * (halfW - ribbonW * 0.65);

              ctx.fillStyle = 'rgba(218, 248, 172, 0.88)';
              ctx.beginPath();
              ctx.arc(px, py, 2.3, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = 'rgba(18, 92, 34, 0.72)';
              ctx.lineWidth = 0.8;
              ctx.stroke();
            }
          }
        }
      }

      // Faint central suspended nucleus & cytoplasmic threads visible at 40x & 100x
      if (ultraDetail) {
        ctx.strokeStyle = 'rgba(110, 148, 114, 0.28)';
        ctx.lineWidth = 0.8;
        for (let a = 0; a < 5; a++) {
          const ang = (a / 5) * Math.PI * 2 + seg;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(ang) * halfL * 0.45, Math.sin(ang) * halfW * 0.82);
          ctx.stroke();
        }
        ctx.fillStyle = 'rgba(130, 168, 126, 0.48)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 6.2, 4.8, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(54, 96, 58, 0.5)';
        ctx.lineWidth = 0.85;
        ctx.stroke();
      }

      // Crisp double cellulose side walls & transverse cross-wall septa
      const wallW = Math.max(1.0 / pxPerUm, 2.1);
      ctx.strokeStyle = `rgba(32, 92, 46, ${0.65 + irisContrast * 0.25})`;
      ctx.lineWidth = wallW;
      ctx.strokeRect(-halfL, -halfW, f.cellLen, f.width);

      // Bright inner refractile wall edge
      if (highDetail) {
        ctx.strokeStyle = 'rgba(244, 255, 240, 0.5)';
        ctx.lineWidth = 1.0;
        ctx.strokeRect(-halfL + 2.2, -halfW + 2.2, f.cellLen - 4.4, f.width - 4.4);
      }

      ctx.restore();
    }
  }
}

// ============================================================================
// 4. BAKER'S YEAST (Saccharomyces cerevisiae — Safranin / Brightfield)
// Real cells: 5–9 µm ovoid budding cells with vacuoles & subtle Brownian jiggle!
// ============================================================================
function drawYeast(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  halfFov: number,
  pxPerUm: number,
  irisContrast: number,
  timeSec: number
): void {
  // Adaptive tile density: at 4x (5000 µm), render micro-colony clouds + sample cells;
  // at 10x–100x, render individual 5–9 µm ovoid budding yeast cells cleanly!
  const isOverview = pxPerUm < 0.22; // 4x overview
  const highDetail = pxPerUm > 0.65; // 40x & 100x
  const ultraDetail = pxPerUm > 1.6; // 100x oil immersion

  if (isOverview) {
    // At 4x (5000 µm FOV), 7 µm cells are ~0.7 px — render realistic clustered suspension grains
    const tile = 140;
    const txMin = Math.floor((cx - halfFov) / tile) - 1;
    const txMax = Math.ceil((cx + halfFov) / tile) + 1;
    const tyMin = Math.floor((cy - halfFov) / tile) - 1;
    const tyMax = Math.ceil((cy + halfFov) / tile) + 1;

    for (let ty = tyMin; ty <= tyMax; ty++) {
      for (let tx = txMin; tx <= txMax; tx++) {
        const count = 4 + Math.floor(hash2(tx, ty, 500) * 14);
        const cxCluster = tx * tile + hash2(tx, ty, 501) * tile;
        const cyCluster = ty * tile + hash2(tx, ty, 502) * tile;

        ctx.fillStyle = `rgba(156, 76, 86, ${0.45 + irisContrast * 0.24})`;
        for (let i = 0; i < count; i++) {
          const a = hash2(tx * 11 + i, ty, 503) * Math.PI * 2;
          const d = hash2(tx, ty * 13 + i, 504) * 58;
          ctx.beginPath();
          ctx.arc(cxCluster + Math.cos(a) * d, cyCluster + Math.sin(a) * d, 4.6, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    return;
  }

  const tile = 46;
  const txMin = Math.floor((cx - halfFov) / tile) - 1;
  const txMax = Math.ceil((cx + halfFov) / tile) + 1;
  const tyMin = Math.floor((cy - halfFov) / tile) - 1;
  const tyMax = Math.ceil((cy + halfFov) / tile) + 1;

  for (let ty = tyMin; ty <= tyMax; ty++) {
    for (let tx = txMin; tx <= txMax; tx++) {
      // Natural colony clustering modulation
      const density = hash2(Math.floor(tx / 3), Math.floor(ty / 3), 550);
      const count = density > 0.28 ? 1 + Math.floor(hash2(tx, ty, 551) * 3) : hash2(tx, ty, 552) > 0.72 ? 1 : 0;

      for (let k = 0; k < count; k++) {
        const s = k * 29;
        const h0 = hash2(tx, ty, 560 + s);
        const h1 = hash2(tx, ty, 561 + s);
        const h2 = hash2(tx, ty, 562 + s);
        const h3 = hash2(tx, ty, 563 + s);

        // Realistic gentle Brownian micro-vibration visible at 40x/100x
        const jiggleAmp = ultraDetail ? 0.35 : 0.15;
        const bx = Math.sin(timeSec * (2.6 + h0 * 2.2) + h1 * 12) * jiggleAmp;
        const by = Math.cos(timeSec * (2.3 + h2 * 2.0) + h3 * 12) * jiggleAmp;

        const px = tx * tile + (0.14 + h0 * 0.72) * tile + bx;
        const py = ty * tile + (0.14 + h1 * 0.72) * tile + by;
        const rx = 3.1 + h2 * 1.45; // 6.2–9.1 µm long
        const ry = rx * (0.72 + h3 * 0.16); // Ovoid shape
        const angle = h0 * Math.PI * 2;
        const isBudding = h3 > 0.56;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(angle);

        const drawSingleYeastBody = (ox: number, oy: number, a: number, b: number) => {
          // Subtle bright phase-like diffraction halo when iris is closed
          if (highDetail) {
            ctx.strokeStyle = `rgba(255, 245, 246, ${0.42 + irisContrast * 0.35})`;
            ctx.lineWidth = Math.max(0.8 / pxPerUm, 1.35);
            ctx.beginPath();
            ctx.ellipse(ox, oy, a + 0.65, b + 0.65, 0, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Translucent pale-rose safranin cytoplasm gradient
          const grad = ctx.createRadialGradient(ox - a * 0.25, oy - b * 0.25, a * 0.1, ox, oy, a * 1.1);
          grad.addColorStop(0, 'rgba(246, 224, 226, 0.92)');
          grad.addColorStop(0.72, `rgba(206, 134, 144, ${0.72 + irisContrast * 0.15})`);
          grad.addColorStop(1, `rgba(148, 68, 82, ${0.8 + irisContrast * 0.15})`);

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(ox, oy, a, b, 0, 0, Math.PI * 2);
          ctx.fill();

          // Thick chitinous yeast cell wall
          ctx.strokeStyle = `rgba(118, 44, 58, ${0.68 + irisContrast * 0.25})`;
          ctx.lineWidth = Math.max(0.7 / pxPerUm, 0.85);
          ctx.stroke();

          // Internal translucent vacuole & lipid granule clearly resolved at 100x!
          if (ultraDetail && a > 2.2) {
            ctx.fillStyle = 'rgba(252, 238, 240, 0.62)';
            ctx.beginPath();
            ctx.ellipse(ox - a * 0.18, oy + b * 0.08, a * 0.38, b * 0.36, 0.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(136, 62, 76, 0.36)';
            ctx.lineWidth = 0.35;
            ctx.stroke();

            // Tiny bright refractile lipid droplet
            ctx.fillStyle = 'rgba(255, 250, 250, 0.9)';
            ctx.beginPath();
            ctx.arc(ox + a * 0.36, oy - b * 0.22, a * 0.14, 0, Math.PI * 2);
            ctx.fill();
          }
        };

        // Mother cell
        drawSingleYeastBody(0, 0, rx, ry);

        // Daughter bud emerging from pole (classic Saccharomyces asexual budding!)
        if (isBudding) {
          const budScale = 0.42 + h1 * 0.28;
          const brx = rx * budScale;
          const bry = ry * budScale * 1.05;
          drawSingleYeastBody(rx + brx * 0.72, (h2 - 0.5) * 0.8, brx, bry);
        }

        ctx.restore();
      }
    }
  }
}
