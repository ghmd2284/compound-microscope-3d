// compound-microscope-3d/src/microscope/textures.ts
import * as THREE from 'three';
import { ObjectiveSpec, SPECIMENS, SpecimenId } from '../types';

function makeCanvas(width: number, height: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor = true,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 8;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Subtle powder-coat orange-peel bump texture for cast laboratory housings.
 */
export function createPowderCoatBumpTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  const img = ctx.createImageData(256, 256);
  const data = img.data;
  // Deterministic PRNG for clean repeatable surface micro-grain
  let seed = 48271;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const grid = new Float32Array(256 * 256);
  for (let i = 0; i < grid.length; i++) {
    grid[i] = rand();
  }
  // Soft 3x3 box blur for authentic fine powder-coat stipple
  for (let y = 0; y < 256; y++) {
    for (let x = 0; x < 256; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const sx = (x + dx + 256) & 255;
          const sy = (y + dy + 256) & 255;
          sum += grid[sy * 256 + sx];
        }
      }
      const v = Math.floor(110 + (sum / 9) * 55);
      const idx = (y * 256 + x) * 4;
      data[idx] = v;
      data[idx + 1] = v;
      data[idx + 2] = v;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return finalizeTexture(canvas, false, 6, 6);
}

/**
 * Fine vertical/diamond knurling bump map for turret collar, objective rings, and thumbscrews.
 */
export function createKnurlBumpTexture(diamond = true): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#404040';
  ctx.fillRect(0, 0, 256, 256);

  if (diamond) {
    ctx.strokeStyle = '#ececec';
    ctx.lineWidth = 3.2;
    const step = 12;
    for (let i = -256; i < 512; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 256, 256);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(i + 256, 0);
      ctx.lineTo(i, 256);
      ctx.stroke();
    }
  } else {
    // Straight axial ribs
    const ribs = 48;
    const w = 256 / ribs;
    for (let i = 0; i < ribs; i++) {
      const x = i * w;
      const grad = ctx.createLinearGradient(x, 0, x + w, 0);
      grad.addColorStop(0, '#222');
      grad.addColorStop(0.5, '#f2f2f2');
      grad.addColorStop(1, '#222');
      ctx.fillStyle = grad;
      ctx.fillRect(x, 0, w, 256);
    }
  }

  return finalizeTexture(canvas, false, 4, 1);
}

/**
 * Tactile ribbed rubber bump map for focus knobs and eyecups.
 */
export function createRubberGripBumpTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#383838';
  ctx.fillRect(0, 0, 512, 128);

  const grooves = 64;
  const gw = 512 / grooves;
  for (let i = 0; i < grooves; i++) {
    const x = i * gw;
    const grad = ctx.createLinearGradient(x, 0, x + gw, 0);
    grad.addColorStop(0.0, '#181818');
    grad.addColorStop(0.28, '#d4d4d4');
    grad.addColorStop(0.72, '#d4d4d4');
    grad.addColorStop(1.0, '#181818');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 10, gw, 108);
  }
  return finalizeTexture(canvas, false, 1, 1);
}

/**
 * Brushed metal subtle anisotropic roughness/bump map.
 */
export function createBrushedMetalTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);
  let seed = 918273;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  for (let y = 0; y < 256; y++) {
    const lum = Math.floor(110 + rand() * 44);
    ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
    ctx.fillRect(0, y, 256, 1);
  }
  return finalizeTexture(canvas, false, 2, 2);
}

/**
 * High-resolution printed chrome objective barrel wrap texture with DIN color band & engravings.
 */
export function createObjectiveBarrelTexture(spec: ObjectiveSpec): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 512);

  // Satin-chrome silver metallic base gradient
  const bg = ctx.createLinearGradient(0, 0, 0, 512);
  bg.addColorStop(0.0, '#d8dde3');
  bg.addColorStop(0.14, '#e9edf2');
  bg.addColorStop(0.5, '#dfe4ea');
  bg.addColorStop(0.86, '#cfd5dc');
  bg.addColorStop(1.0, '#bfc6ce');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle machined horizontal lathe lines
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  for (let y = 0; y < 512; y += 6) {
    ctx.fillRect(0, y, 1024, 1);
  }

  // Upper dark recessed groove line
  ctx.fillStyle = '#2d3138';
  ctx.fillRect(0, 62, 1024, 10);

  // DIN ISO color-coded magnification band
  ctx.fillStyle = spec.bandColor;
  ctx.fillRect(0, 88, 1024, 58);

  // Crisp metallic edge bevels framing color band
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.fillRect(0, 86, 1024, 4);
  ctx.fillRect(0, 146, 1024, 4);

  // Oil immersion black band near nose for 100x
  if (spec.oilImmersion) {
    ctx.fillStyle = '#181a1f';
    ctx.fillRect(0, 392, 1024, 38);
    ctx.fillStyle = '#d4d8de';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('OIL', 256, 419);
    ctx.fillText('OIL', 768, 419);
  }

  // Printed dark-etched technical markings on opposite sides of barrel (readable from front & sides)
  const drawMarkings = (cx: number) => {
    ctx.save();
    ctx.fillStyle = '#14171c';
    ctx.textAlign = 'center';

    ctx.font = '600 22px "Inter", sans-serif';
    ctx.fillText('OPTILAB', cx, 206);

    ctx.font = '700 40px "JetBrains Mono", monospace';
    ctx.fillText(spec.markingTop, cx, 266);

    ctx.font = '500 25px "JetBrains Mono", monospace';
    ctx.fillStyle = '#2c323b';
    ctx.fillText(spec.markingBottom, cx, 314);

    // Subtle fine engraved index bar
    ctx.fillStyle = '#404854';
    ctx.fillRect(cx - 120, 338, 240, 2);
    ctx.restore();
  };

  drawMarkings(256);
  drawMarkings(768);

  return finalizeTexture(canvas, true);
}

/**
 * Etched stage millimeter vernier scale strip texture.
 */
export function createStageScaleTexture(maxMm: number, vertical = false): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(vertical ? 128 : 512, vertical ? 512 : 128);
  ctx.fillStyle = '#20242b';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Brushed inset strip
  ctx.fillStyle = '#2b303a';
  if (vertical) {
    ctx.fillRect(10, 8, 108, 496);
  } else {
    ctx.fillRect(8, 10, 496, 108);
  }

  ctx.strokeStyle = '#e5e9f0';
  ctx.fillStyle = '#e5e9f0';
  ctx.font = '600 24px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const steps = maxMm;
  if (!vertical) {
    const pad = 34;
    const span = 512 - pad * 2;
    for (let i = 0; i <= steps; i++) {
      const x = pad + (i / steps) * span;
      const major = i % 10 === 0;
      const mid = i % 5 === 0;
      const h = major ? 42 : mid ? 28 : 16;
      ctx.lineWidth = major ? 2.6 : 1.5;
      ctx.beginPath();
      ctx.moveTo(x, 12);
      ctx.lineTo(x, 12 + h);
      ctx.stroke();
      if (major) {
        ctx.fillText(String(i), x, 84);
      }
    }
  } else {
    const pad = 34;
    const span = 512 - pad * 2;
    for (let i = 0; i <= steps; i++) {
      const y = pad + (i / steps) * span;
      const major = i % 10 === 0;
      const mid = i % 5 === 0;
      const w = major ? 42 : mid ? 28 : 16;
      ctx.lineWidth = major ? 2.6 : 1.5;
      ctx.beginPath();
      ctx.moveTo(12, y);
      ctx.lineTo(12 + w, y);
      ctx.stroke();
      if (major) {
        ctx.fillText(String(i), 86, y);
      }
    }
  }

  return finalizeTexture(canvas, true);
}

/**
 * Fine focus micrometer ring scale (0..200 µm).
 */
export function createMicrometerRingTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(1024, 128);
  ctx.fillStyle = '#1b1f26';
  ctx.fillRect(0, 0, 1024, 128);

  ctx.strokeStyle = '#e8edf4';
  ctx.fillStyle = '#e8edf4';
  ctx.font = '600 24px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';

  const ticks = 100;
  for (let i = 0; i < ticks; i++) {
    const x = (i / ticks) * 1024;
    const major = i % 10 === 0;
    const mid = i % 5 === 0;
    const h = major ? 44 : mid ? 28 : 16;
    ctx.lineWidth = major ? 2.5 : 1.4;
    ctx.beginPath();
    ctx.moveTo(x, 10);
    ctx.lineTo(x, 10 + h);
    ctx.stroke();
    if (major) {
      ctx.fillText(String(i * 2), x, 94);
    }
  }
  return finalizeTexture(canvas, true);
}

/**
 * Eyepiece diopter ring scale (-5 .. 0 .. +5).
 */
export function createDiopterRingTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#1d2027';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#edf1f7';
  ctx.fillStyle = '#edf1f7';
  ctx.font = '600 28px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';

  // Center 0 mark + -5..+5 range across front half
  for (let d = -5; d <= 5; d++) {
    const x = 256 + d * 36;
    const isZero = d === 0;
    ctx.lineWidth = isZero ? 4 : 2.2;
    ctx.strokeStyle = isZero ? '#38bdf8' : '#e5e9f0';
    ctx.beginPath();
    ctx.moveTo(x, 14);
    ctx.lineTo(x, isZero ? 56 : 42);
    ctx.stroke();

    if (d % 2 === 0 || isZero || Math.abs(d) === 5) {
      ctx.fillStyle = isZero ? '#38bdf8' : '#e5e9f0';
      ctx.fillText(d > 0 ? `+${d}` : String(d), x, 96);
    }
  }
  return finalizeTexture(canvas, true);
}

/**
 * Rear base power panel texture with technical specification nameplate and dimmer markings.
 */
export function createPowerPanelTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 256);
  ctx.fillStyle = '#181b21';
  ctx.fillRect(0, 0, 512, 256);

  // Subtle recessed border frame
  ctx.strokeStyle = '#343b47';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 236);

  // Brushed aluminum spec plate on center
  ctx.fillStyle = '#252a33';
  ctx.fillRect(156, 32, 200, 192);
  ctx.strokeStyle = '#485161';
  ctx.lineWidth = 2;
  ctx.strokeRect(156, 32, 200, 192);

  ctx.fillStyle = '#d8dfe9';
  ctx.font = '600 20px "Inter", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('OPTILAB CM-400', 256, 68);

  ctx.fillStyle = '#9aa5b6';
  ctx.font = '500 14px "JetBrains Mono", monospace';
  ctx.fillText('COMPOUND MICROSCOPE', 256, 94);
  ctx.fillText('100-240V ~ 50/60Hz', 256, 126);
  ctx.fillText('LED 3.0W  5600K CRI95', 256, 150);
  ctx.fillText('SN: OL-2026-0418', 256, 178);
  ctx.fillText('CE  ·  CLASS I OPTICS', 256, 204);

  // Left: POWER label
  ctx.fillStyle = '#cfd7e3';
  ctx.font = '600 16px "JetBrains Mono", monospace';
  ctx.fillText('POWER', 82, 56);
  ctx.fillText('I / O', 82, 212);

  // Right: INTENSITY label
  ctx.fillText('LAMP', 430, 56);
  ctx.fillText('MIN  ·  MAX', 430, 212);

  return finalizeTexture(canvas, true);
}

/**
 * Arm side badge plate ("OPTILAB CM-400").
 */
export function createBrandPlateTexture(): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(512, 128);
  ctx.fillStyle = '#1b1f26';
  ctx.fillRect(0, 0, 512, 128);

  ctx.strokeStyle = '#5a6475';
  ctx.lineWidth = 3;
  ctx.strokeRect(6, 6, 500, 116);

  // Subtle accent line
  ctx.fillStyle = '#3b82f6';
  ctx.fillRect(28, 30, 6, 68);

  ctx.fillStyle = '#f1f5f9';
  ctx.font = '600 38px "Inter", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('OPTILAB', 52, 66);

  ctx.fillStyle = '#94a3b8';
  ctx.font = '500 20px "JetBrains Mono", monospace';
  ctx.fillText('CM-400  ·  INFINITY PLAN', 54, 98);

  return finalizeTexture(canvas, true);
}

/**
 * Dynamic frosted specimen label texture on the glass slide end.
 */
export function createSlideLabelTexture(specimenId: SpecimenId): THREE.CanvasTexture {
  const spec = SPECIMENS.find((s) => s.id === specimenId) ?? SPECIMENS[0];
  const [canvas, ctx] = makeCanvas(256, 256);

  // Cream/white frosted lab slide label paper
  ctx.fillStyle = '#f4f2ec';
  ctx.fillRect(0, 0, 256, 256);

  // Colored specimen border stripe
  ctx.fillStyle = spec.slideAccent;
  ctx.fillRect(0, 0, 256, 28);
  ctx.fillRect(0, 228, 256, 28);

  ctx.strokeStyle = '#c8c3b8';
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 34, 240, 188);

  ctx.fillStyle = '#1a1d24';
  ctx.textAlign = 'center';
  ctx.font = '700 28px "Inter", sans-serif';
  const words = spec.name.split(' ');
  if (words.length > 1) {
    ctx.fillText(words[0], 128, 86);
    ctx.fillText(words.slice(1).join(' '), 128, 120);
  } else {
    ctx.fillText(spec.name, 128, 102);
  }

  ctx.fillStyle = '#475569';
  ctx.font = 'italic 19px Georgia, serif';
  ctx.fillText(spec.latinName, 128, 158);

  ctx.fillStyle = spec.slideAccent;
  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText(spec.stain, 128, 198);

  return finalizeTexture(canvas, true);
}

/**
 * Dynamic semi-transparent specimen mount texture visible under the 3D coverslip.
 */
export function createSlideSpecimenPatchTexture(specimenId: SpecimenId): THREE.CanvasTexture {
  const [canvas, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  if (specimenId === 'onion') {
    // Translucent golden iodine-stained square tissue film
    const grad = ctx.createRadialGradient(128, 128, 14, 128, 128, 105);
    grad.addColorStop(0, 'rgba(218, 162, 62, 0.72)');
    grad.addColorStop(0.75, 'rgba(196, 134, 42, 0.48)');
    grad.addColorStop(1, 'rgba(196, 134, 42, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(16, 16, 224, 224);

    // Subtle cellular grid hint visible even at macro scale
    ctx.strokeStyle = 'rgba(125, 72, 18, 0.42)';
    ctx.lineWidth = 1.6;
    for (let y = 42; y < 214; y += 16) {
      ctx.beginPath();
      ctx.moveTo(42, y);
      ctx.lineTo(214, y);
      ctx.stroke();
    }
    for (let x = 44; x < 214; x += 26) {
      ctx.beginPath();
      ctx.moveTo(x, 42);
      ctx.lineTo(x, 214);
      ctx.stroke();
    }
  } else if (specimenId === 'cheek') {
    // Methylene blue smear cloud with dark stained nuclei dots
    const grad = ctx.createRadialGradient(128, 128, 10, 128, 128, 100);
    grad.addColorStop(0, 'rgba(72, 132, 218, 0.62)');
    grad.addColorStop(0.7, 'rgba(54, 108, 194, 0.35)');
    grad.addColorStop(1, 'rgba(54, 108, 194, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(128, 128, 102, 0, Math.PI * 2);
    ctx.fill();

    let s = 31337;
    const r = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    for (let i = 0; i < 36; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 78;
      const x = 128 + Math.cos(a) * d;
      const y = 128 + Math.sin(a) * d;
      ctx.fillStyle = 'rgba(42, 92, 182, 0.35)';
      ctx.beginPath();
      ctx.arc(x, y, 6 + r() * 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(20, 48, 118, 0.72)';
      ctx.beginPath();
      ctx.arc(x + (r() - 0.5) * 4, y + (r() - 0.5) * 4, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (specimenId === 'spirogyra') {
    // Delicate emerald-green algal filaments under wet-mount coverslip
    const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 108);
    grad.addColorStop(0, 'rgba(142, 212, 162, 0.35)');
    grad.addColorStop(1, 'rgba(142, 212, 162, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 256, 256);

    ctx.strokeStyle = 'rgba(28, 128, 58, 0.82)';
    ctx.lineCap = 'round';
    const filaments = [
      [44, 72, 126, 98, 214, 84],
      [38, 134, 132, 118, 222, 156],
      [52, 186, 136, 166, 206, 198],
      [78, 48, 116, 140, 164, 214],
      [172, 46, 140, 128, 88, 204],
    ];
    for (const [x0, y0, cx, cy, x1, y1] of filaments) {
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.stroke();
    }
  } else {
    // Yeast suspension drop (soft translucent pinkish-ivory cloudy mount)
    const grad = ctx.createRadialGradient(128, 128, 12, 128, 128, 96);
    grad.addColorStop(0, 'rgba(214, 152, 158, 0.66)');
    grad.addColorStop(0.65, 'rgba(196, 130, 138, 0.38)');
    grad.addColorStop(1, 'rgba(196, 130, 138, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(128, 128, 96, 0, Math.PI * 2);
    ctx.fill();

    let s = 7711;
    const r = () => {
      s = (s * 16807) % 2147483647;
      return s / 2147483647;
    };
    ctx.fillStyle = 'rgba(148, 66, 78, 0.55)';
    for (let i = 0; i < 160; i++) {
      const a = r() * Math.PI * 2;
      const d = Math.sqrt(r()) * 82;
      ctx.beginPath();
      ctx.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 1.5 + r() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  return finalizeTexture(canvas, true);
}
