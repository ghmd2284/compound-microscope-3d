// compound-microscope-3d/src/optics/eyepieceView.ts
import { MicroscopeState, OBJECTIVES, ObjectiveSpec } from '../types';
import { renderSpecimenField } from './specimens';

export interface EyepieceTelemetry {
  objective: ObjectiveSpec;
  sharpness: number; // 0..1
  focusErrorUm: number; // signed microns from sharp focus
  focusDirection: 'sharp' | 'up' | 'down';
  scaleBarUm: number;
  scaleBarLabel: string;
  scaleBarPx: number;
  turretAligned: boolean;
}

const SCALE_CANDIDATES_UM = [1000, 500, 200, 100, 50, 20, 10, 5];

/**
 * Live circular optical eyepiece simulator.
 * Models:
 *  - Objective magnification & real FOV narrowing (5000 / 2000 / 500 / 200 µm)
 *  - Inverted compound-microscope image translation opposite to stage movement
 *  - Focus + diopter defocus blur and contrast washout, scaled by objective depth of field
 *  - Condenser iris darkening + subtle contrast & DOF enhancement when stopping down
 *  - Subtle field-curvature edge softness, eyepiece vignetting, adaptive scale bar,
 *    turret transition aperture blackout, and clear focus sharpness telemetry.
 */
export class EyepieceRenderer {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly sharpBuffer: HTMLCanvasElement;
  private readonly sharpCtx: CanvasRenderingContext2D;
  private readonly edgeBlurBuffer: HTMLCanvasElement;
  private readonly edgeBlurCtx: CanvasRenderingContext2D;
  private readonly sizePx = 560;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.canvas.width = this.sizePx;
    this.canvas.height = this.sizePx;
    this.ctx = canvas.getContext('2d')!;

    this.sharpBuffer = document.createElement('canvas');
    this.sharpBuffer.width = this.sizePx;
    this.sharpBuffer.height = this.sizePx;
    this.sharpCtx = this.sharpBuffer.getContext('2d')!;

    this.edgeBlurBuffer = document.createElement('canvas');
    this.edgeBlurBuffer.width = this.sizePx;
    this.edgeBlurBuffer.height = this.sizePx;
    this.edgeBlurCtx = this.edgeBlurBuffer.getContext('2d')!;
  }

  public render(state: MicroscopeState, timeSec: number): EyepieceTelemetry {
    const size = this.sizePx;
    const half = size * 0.5;
    const radius = half - 2;

    // Determine nearest 90° objective slot & alignment error during turret rotation
    const rawSlot = -state.turretAngle / (Math.PI / 2);
    const nearestSlot = Math.round(rawSlot);
    const wrappedIndex = ((nearestSlot % 4) + 4) % 4;
    const obj = OBJECTIVES[wrappedIndex];

    const angleErrorRad = Math.abs(rawSlot - nearestSlot) * (Math.PI / 2); // 0..PI/4
    const turretAligned = angleErrorRad < 0.08;
    // Aperture transmission drops sharply when turret swings between ports
    const turretShutter = Math.max(0, 1 - Math.pow(angleErrorRad / 0.44, 1.8));
    const turretSweepOffsetPx = (rawSlot - nearestSlot) * size * 1.45;

    // Effective focus offset combining stage elevation, objective parfocal offset, and eyepiece diopter!
    const diopterFocusMm = state.diopter * 0.042;
    const focusErrorMm = state.focusMm - obj.optimalFocusMm + diopterFocusMm;
    const focusErrorUm = focusErrorMm * 1000;

    // Closing the condenser iris slightly deepens DOF & enhances edge contrast while darkening the field
    const irisClosed = 1 - Math.min(1, Math.max(0.12, state.irisAperture));
    const effectiveDofMm = obj.dofHalfMm * (1 + irisClosed * 0.45);
    const defocusRatio = Math.abs(focusErrorMm) / effectiveDofMm;
    const sharpness = Math.exp(-defocusRatio * defocusRatio * 1.25);

    let focusDirection: 'sharp' | 'up' | 'down' = 'sharp';
    if (sharpness < 0.9) {
      focusDirection = focusErrorMm > 0 ? 'down' : 'up';
    }

    // 1) Render razor-sharp micrometer-accurate specimen field into sharpBuffer.
    // Stage motion inversion:
    // Moving slide RIGHT (+stageXMm) moves optical sample center RIGHT (+centerUmX) -> features shift LEFT!
    // Moving slide FORWARD/DOWN (+stageZMm) moves sample center DOWN (+centerUmY) -> features shift UP!
    const stageToUm = 185; // 12 mm stage travel covers ±2220 µm across specimen
    const centerUmX = state.stageXMm * stageToUm;
    const centerUmY = state.stageZMm * stageToUm;

    renderSpecimenField({
      ctx: this.sharpCtx,
      specimen: state.specimen,
      sizePx: size,
      fovUm: obj.fovUm,
      centerUmX,
      centerUmY,
      irisContrastBoost: irisClosed,
      timeSec,
    });

    // 2) Optical imaging pass: apply defocus blur, contrast loss, iris brightness/contrast, and lamp level
    const ctx = this.ctx;
    ctx.save();
    ctx.clearRect(0, 0, size, size);

    // Circular ocular field-stop clip
    ctx.beginPath();
    ctx.arc(half, half, radius, 0, Math.PI * 2);
    ctx.clip();

    // Pure black optical tube interior behind field
    ctx.fillStyle = '#050608';
    ctx.fillRect(0, 0, size, size);

    const lampPower = state.lampOn ? state.lampIntensity : 0;
    // Closing iris darkens illumination cleanly (1.06 wide open -> 0.42 stopped down)
    const irisBrightness = 0.36 + state.irisAperture * 0.7;
    // Closing iris slightly increases contrast (0.94 wide open -> 1.24 stopped down)
    const irisContrastFilter = 0.94 + irisClosed * 0.32;
    // Defocus progressively softens detail (blur up to 14 px) and washes out contrast!
    const defocusBlurPx = Math.min(15, Math.pow(defocusRatio, 1.15) * 4.4);
    const defocusContrastLoss = 1 - Math.min(0.46, defocusRatio * 0.14);

    // Slight darkening when microscope is exploded (light path broken!)
    const explodeTransmission = Math.max(0.06, 1 - state.explode * 1.6);
    const totalBrightness =
      lampPower * irisBrightness * turretShutter * explodeTransmission;

    if (totalBrightness > 0.01) {
      const finalContrast = Math.max(0.45, irisContrastFilter * defocusContrastLoss);
      const blurFilter = defocusBlurPx > 0.15 ? `blur(${defocusBlurPx.toFixed(2)}px) ` : '';

      ctx.save();
      ctx.filter = `${blurFilter}brightness(${totalBrightness.toFixed(3)}) contrast(${finalContrast.toFixed(3)})`;
      ctx.drawImage(this.sharpBuffer, turretSweepOffsetPx * 0.18, 0);
      ctx.restore();

      // 3) Subtle field-curvature peripheral edge softness (real widefield ocular optical signature)
      const edgeBlurAmt = Math.min(18, defocusBlurPx + 2.6);
      this.edgeBlurCtx.clearRect(0, 0, size, size);
      this.edgeBlurCtx.save();
      this.edgeBlurCtx.filter = `blur(${edgeBlurAmt.toFixed(1)}px) brightness(${(totalBrightness * 0.97).toFixed(3)}) contrast(${(finalContrast * 0.96).toFixed(3)})`;
      this.edgeBlurCtx.drawImage(this.sharpBuffer, turretSweepOffsetPx * 0.18, 0);
      this.edgeBlurCtx.restore();

      // Mask center out of edgeBlurBuffer so only the outer 24% field perimeter gets gentle edge softness
      this.edgeBlurCtx.save();
      this.edgeBlurCtx.globalCompositeOperation = 'destination-out';
      const softMask = this.edgeBlurCtx.createRadialGradient(
        half,
        half,
        radius * 0.56,
        half,
        half,
        radius * 0.98
      );
      softMask.addColorStop(0, 'rgba(0,0,0,1)');
      softMask.addColorStop(0.55, 'rgba(0,0,0,0.88)');
      softMask.addColorStop(1, 'rgba(0,0,0,0.0)');
      this.edgeBlurCtx.fillStyle = softMask;
      this.edgeBlurCtx.fillRect(0, 0, size, size);
      this.edgeBlurCtx.restore();

      ctx.drawImage(this.edgeBlurBuffer, 0, 0);

      // Subtle Köhler warm-to-cool radial shading & realistic eyepiece vignetting
      const vig = ctx.createRadialGradient(half, half, radius * 0.52, half, half, radius);
      vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
      vig.addColorStop(0.72, 'rgba(8, 12, 18, 0.08)');
      vig.addColorStop(0.9, 'rgba(6, 9, 14, 0.34)');
      vig.addColorStop(0.98, 'rgba(2, 4, 7, 0.78)');
      vig.addColorStop(1, 'rgba(0, 0, 0, 0.98)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, size, size);

      // Subtle dark circular nosepiece port edge sweeping during turret rotation
      if (!turretAligned) {
        const darkAlpha = Math.min(0.96, 1 - turretShutter);
        ctx.fillStyle = `rgba(3, 5, 8, ${darkAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, size, size);
      }
    }

    // 4) Ultra-fine scientific ocular center pointer / hairline reticle (very restrained)
    ctx.save();
    ctx.strokeStyle =
      totalBrightness > 0.35 ? 'rgba(18, 26, 38, 0.22)' : 'rgba(210, 224, 240, 0.16)';
    ctx.lineWidth = 1;
    // Center micro-gap crosshair
    ctx.beginPath();
    ctx.moveTo(half - 24, half);
    ctx.lineTo(half - 6, half);
    ctx.moveTo(half + 6, half);
    ctx.lineTo(half + 24, half);
    ctx.moveTo(half, half - 24);
    ctx.lineTo(half, half - 6);
    ctx.moveTo(half, half + 6);
    ctx.lineTo(half, half + 24);
    ctx.stroke();
    ctx.restore();

    // 5) Adaptive Calibrated Scale Bar (lower right inside the optical circle)
    const pxPerUm = size / obj.fovUm;
    let chosenUm = SCALE_CANDIDATES_UM[SCALE_CANDIDATES_UM.length - 1];
    for (const candidate of SCALE_CANDIDATES_UM) {
      const px = candidate * pxPerUm;
      if (px >= size * 0.16 && px <= size * 0.32) {
        chosenUm = candidate;
        break;
      }
    }
    const scaleBarPx = chosenUm * pxPerUm;
    const scaleBarLabel = chosenUm >= 1000 ? `${chosenUm / 1000} mm` : `${chosenUm} µm`;

    this.drawScaleBar(ctx, size, scaleBarPx, scaleBarLabel);

    // Crisp ocular field-stop inner shadow ring
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(half, half, radius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();

    return {
      objective: obj,
      sharpness,
      focusErrorUm,
      focusDirection,
      scaleBarUm: chosenUm,
      scaleBarLabel,
      scaleBarPx,
      turretAligned,
    };
  }

  private drawScaleBar(
    ctx: CanvasRenderingContext2D,
    size: number,
    barPx: number,
    label: string
  ): void {
    const padRight = size * 0.22;
    const y = size * 0.84;
    const xEnd = size - padRight;
    const xStart = xEnd - barPx;
    const xMid = (xStart + xEnd) * 0.5;

    ctx.save();
    // Translucent dark optical pill behind scale bar for guaranteed contrast on bright & dark fields
    const pillW = Math.max(barPx + 24, 78);
    const pillX = xMid - pillW * 0.5;
    ctx.fillStyle = 'rgba(10, 14, 22, 0.62)';
    ctx.beginPath();
    ctx.roundRect(pillX, y - 24, pillW, 38, 6);
    ctx.fill();

    // Crisp calibrated scale bar with end ticks
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(xStart, y);
    ctx.lineTo(xEnd, y);
    ctx.moveTo(xStart, y - 5);
    ctx.lineTo(xStart, y + 5);
    ctx.moveTo(xEnd, y - 5);
    ctx.lineTo(xEnd, y + 5);
    ctx.stroke();

    ctx.fillStyle = '#f8fafc';
    ctx.font = '600 12px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, xMid, y - 6);
    ctx.restore();
  }
}
