// compound-microscope-3d/src/microscope/teardown.ts
import * as THREE from 'three';
import { MicroscopeState, TEARDOWN_STAGES, TeardownStageInfo } from '../types';
import { MicroscopeRig, TURRET_PORT_RADIUS, TURRET_TILT_RAD } from './buildMicroscope';

/** Smooth Hermite interpolation clamped to [0, 1] over [edge0, edge1]. */
export function stageCurve(t: number, edge0: number, edge1: number): number {
  const x = Math.min(1, Math.max(0, (t - edge0) / (edge1 - edge0)));
  return x * x * (3 - 2 * x);
}

/** Return the active teardown stage descriptor for progress t in [0, 1]. */
export function getActiveTeardownStage(t: number): TeardownStageInfo {
  if (t <= 0.015) return TEARDOWN_STAGES[0];
  for (let i = TEARDOWN_STAGES.length - 1; i >= 1; i--) {
    if (t >= TEARDOWN_STAGES[i].start) return TEARDOWN_STAGES[i];
  }
  return TEARDOWN_STAGES[0];
}

/**
 * Applies BOTH working-mode mechanics (focus carriage, stage scan, iris blades,
 * turret rotation, diopter ring, illuminator intensity) AND the staged collision-free
 * disassembly choreography for explode progress t in [0, 1].
 *
 * Strictly staged collision-free teardown sequence:
 *   1. (0.00 -> 0.22) Move objectives & turret aside FIRST: horizontal forward-right (+X, +Z)
 *                     keeping Y strictly between slide top and arm underside, then lift clear (+Y)
 *                     once beyond the arm overhang before radial objective separation.
 *   2. (0.18 -> 0.38) Open slide clips, lift glass slide straight upward (+Y) through the cleared
 *                     optical zone, then glide left (-X) into an unobstructed showcase plane.
 *   3. (0.34 -> 0.56) Withdraw mechanical stage cleanly forward (+Z, slight -X/-Y) and shift the
 *                     Abbe condenser into its own clean left-front column (-X).
 *   4. (0.50 -> 0.74) Open binocular head cover, slide eyepieces, pull focus knobs & arm covers
 *                     to reveal brass rack-and-pinion gears through the machined bore, lift
 *                     illuminator collector bezel, and withdraw rear power panel.
 *   5. (0.70 -> 1.00) Release internal lens groups (objectives, eyepieces, tube lens, condenser),
 *                     binocular prisms, 8-blade iris, turret detent ball & spring, and LED reflector.
 */
export function applyMicroscopeTransforms(rig: MicroscopeRig, state: MicroscopeState): void {
  const t = Math.min(1, Math.max(0, state.explode));
  const workWeight = 1 - stageCurve(t, 0.0, 0.14);

  // =========================================================================
  // WORKING-MODE MECHANICS
  // =========================================================================
  // 1) Focus carriage elevation + synchronized brass rack & pinion + knobs
  const focusTravelY = state.focusMm * 0.032 * workWeight;
  rig.focusCarriageGroup.position.y = focusTravelY;

  const pinionAngle = (state.focusMm * 0.032) / 0.135;
  rig.coarsePinionGear.rotation.x = pinionAngle;
  rig.coarseKnobLeft.rotation.x = pinionAngle;
  rig.coarseKnobRight.rotation.x = pinionAngle;

  const fineAngle = pinionAngle * 4.5;
  rig.fineGearLeft.rotation.x = -fineAngle;
  rig.fineGearRight.rotation.x = -fineAngle;
  rig.fineKnobLeft.rotation.x = fineAngle;
  rig.fineKnobRight.rotation.x = fineAngle;

  // 2) Stage X-Y specimen scan & hanging coaxial stage knobs
  const stageOffX = state.stageXMm * 0.018 * workWeight;
  const stageOffZ = state.stageZMm * 0.018 * workWeight;
  rig.specimenCarriageGroup.position.set(stageOffX, 0.042, stageOffZ);
  rig.stageKnobX.rotation.y = state.stageXMm * 0.65;
  rig.stageKnobY.rotation.y = state.stageZMm * 0.65;

  // 3) Revolving objective turret continuous rotation
  rig.turretSpinGroup.rotation.y = state.turretAngle;

  // 4) Eight-blade iris diaphragm blades + protruding lever
  const irisClosed = 1 - Math.min(1, Math.max(0.12, state.irisAperture));
  const bladeSwing = irisClosed * 0.62;
  for (const pivot of rig.irisBlades) {
    pivot.rotation.y = (pivot.userData.baseAngle as number) - bladeSwing;
  }
  rig.irisLeverGroup.rotation.y = 0.15 + irisClosed * 0.72;

  // 5) Eyepiece diopter rings (-5..+5 D -> ±0.85 rad)
  const diopterRot = (state.diopter / 5) * 0.85;
  rig.eyepieceLeft.diopterRingGroup.rotation.y = diopterRot;
  rig.eyepieceRight.diopterRingGroup.rotation.y = diopterRot * 0.35;

  // 6) Power switch rocker, green status LED, dimmer dial & illuminator glow
  rig.powerSwitchMesh.rotation.x = state.lampOn ? 0.24 : -0.24;
  const lampPower = state.lampOn ? state.lampIntensity : 0;
  rig.materials.powerLedGreen.emissiveIntensity = state.lampOn ? 1.8 : 0.04;
  rig.materials.ledEmitter.emissiveIntensity = state.lampOn ? 0.6 + lampPower * 2.4 : 0.02;
  rig.dimmerKnobMesh.rotation.z = (state.lampIntensity - 0.5) * 2.4;

  const beamFade = (1 - stageCurve(t, 0.02, 0.22)) * lampPower;
  const irisBeamScale = 0.42 + state.irisAperture * 0.58;
  rig.lightBeamMesh.visible = beamFade > 0.01;
  rig.materials.lightBeam.opacity = 0.095 * beamFade * (0.55 + 0.45 * state.irisAperture);
  rig.lightBeamMesh.scale.set(irisBeamScale, 1, irisBeamScale);

  // =========================================================================
  // STAGED COLLISION-FREE TEARDOWN CHOREOGRAPHY
  // =========================================================================

  // --- STAGE 1 (0.00 -> 0.24): Move objectives & turret aside FIRST ---
  // Glide horizontally forward & right first (dY=0 so zero contact with arm lip OR slide),
  // then lift cleanly +Y once beyond the arm overhang so internal objective lenses have huge space!
  const s1TurretOut = stageCurve(t, 0.0, 0.14);
  const s1TurretLift = stageCurve(t, 0.11, 0.23);
  const s1ObjSpread = stageCurve(t, 0.12, 0.25);

  const worldTurretDX = s1TurretOut * 1.14;
  const worldTurretDZ = s1TurretOut * 0.96;
  const worldTurretDY = s1TurretLift * 0.56;

  // Convert desired world (dX, dY, dZ) into turretTiltFrame local coords (rotated by +TURRET_TILT_RAD around X)
  const cosT = Math.cos(TURRET_TILT_RAD);
  const sinT = Math.sin(TURRET_TILT_RAD);
  rig.turretLowerCarrier.position.set(
    worldTurretDX,
    worldTurretDY * cosT + worldTurretDZ * sinT,
    -worldTurretDY * sinT + worldTurretDZ * cosT
  );

  // Objectives unscrew slightly outward radially, then release internal lens doublets in Stage 5
  const s5ObjInternal = stageCurve(t, 0.72, 0.98);
  for (const obj of rig.objectives) {
    obj.socketMount.position.set(0, 0, TURRET_PORT_RADIUS + s1ObjSpread * 0.14);
    obj.unitGroup.position.set(0, -s1ObjSpread * 0.09, 0);

    const lensDrops = [0.18, 0.34, 0.48];
    for (let i = 0; i < obj.lensElements.length; i++) {
      const elem = obj.lensElements[i];
      const baseY = (elem.userData.baseY as number | undefined) ?? elem.position.y;
      if (elem.userData.baseY === undefined) elem.userData.baseY = baseY;
      elem.position.y = baseY - s5ObjInternal * lensDrops[i];
    }
  }

  // --- STAGE 2 (0.17 -> 0.38): Open slide clips & lift glass slide clear ---
  // Slide is independent of stageAssembly so it stays in its clean elevated left showcase plane!
  const s2ClipsOpen = stageCurve(t, 0.17, 0.25);
  const s2SlideLiftY = stageCurve(t, 0.21, 0.33);
  const s2SlideGlideLeft = stageCurve(t, 0.27, 0.4);

  rig.slideClipLeft.rotation.set(-s2ClipsOpen * 0.34, s2ClipsOpen * 0.28, 0);
  rig.slideClipRight.rotation.set(-s2ClipsOpen * 0.34, -s2ClipsOpen * 0.28, 0);

  rig.slideGroup.position.set(
    stageOffX - s2SlideGlideLeft * 1.38,
    1.593 + s2SlideLiftY * 0.62,
    stageOffZ + s2SlideGlideLeft * 0.08
  );
  rig.slideGroup.rotation.set(s2SlideGlideLeft * 0.14, s2SlideGlideLeft * 0.2, 0);

  // --- STAGE 3 (0.34 -> 0.58): Withdraw mechanical stage & Abbe condenser ---
  // Stage slides straight forward (+Z) and slightly down-left so turret (+X, high +Y) never overlaps!
  const s3StageOut = stageCurve(t, 0.34, 0.52);
  const s3StageDrop = stageCurve(t, 0.42, 0.56);
  rig.stageAssembly.position.set(
    -s3StageOut * 0.28,
    1.54 - s3StageDrop * 0.24,
    s3StageOut * 1.16
  );

  // Abbe condenser drops clear of stage underside, then shifts cleanly to its own left column (-X = -1.48)
  const s3CondDrop = stageCurve(t, 0.38, 0.5);
  const s3CondLeft = stageCurve(t, 0.44, 0.58);
  rig.condenserAssembly.position.set(
    -s3CondLeft * 1.48,
    1.24 - s3CondDrop * 0.26,
    s3CondLeft * 0.32
  );

  // --- STAGE 4 (0.50 -> 0.74): Open outer housings, eyepieces, focus knobs & illuminator bezel ---
  const s4HeadLift = stageCurve(t, 0.5, 0.68);
  const s4CoverLift = stageCurve(t, 0.54, 0.72);
  const s4EyepieceOut = stageCurve(t, 0.54, 0.72);
  const s4KnobsOut = stageCurve(t, 0.52, 0.72);
  const s4PowerPanel = stageCurve(t, 0.56, 0.74);

  rig.headAssembly.position.set(0, 2.68 + s4HeadLift * 0.56, 0);
  rig.headCoverGroup.position.set(0, 0.22 + s4CoverLift * 0.6, 0.02 - s4CoverLift * 0.14);

  rig.eyepieceLeft.eyepieceSlide.position.set(0, s4EyepieceOut * 0.38, 0);
  rig.eyepieceRight.eyepieceSlide.position.set(0, s4EyepieceOut * 0.38, 0);

  // Arm inspection covers & coaxial focus knobs withdraw outward along ±X revealing brass gears through the bore!
  rig.armLeftCover.position.set(-0.315 - s4KnobsOut * 0.38, 0.96, -1.14);
  rig.armRightCover.position.set(0.315 + s4KnobsOut * 0.38, 0.96, -1.14);
  rig.coarseKnobLeft.position.set(-0.44 - s4KnobsOut * 0.54, 0.96, -1.14);
  rig.coarseKnobRight.position.set(0.44 + s4KnobsOut * 0.54, 0.96, -1.14);
  rig.fineKnobLeft.position.set(-0.575 - s4KnobsOut * 0.8, 0.96, -1.14);
  rig.fineKnobRight.position.set(0.575 + s4KnobsOut * 0.8, 0.96, -1.14);

  // Illuminator collector bezel lifts out of base recess & shifts right (+X = +0.76) clear of stage & reflector
  const s4BezelLift = stageCurve(t, 0.56, 0.68);
  const s4BezelShift = stageCurve(t, 0.62, 0.76);
  rig.illuminatorBezelGroup.position.set(
    s4BezelShift * 0.82,
    0.42 + s4BezelLift * 0.34,
    s4BezelShift * 0.18
  );

  rig.powerPanelGroup.position.set(0, 0.22, -1.635 - s4PowerPanel * 0.34);

  // --- STAGE 5 (0.70 -> 1.00): Release internal lens elements, prisms, iris, detent & LED reflector ---
  const s5 = stageCurve(t, 0.7, 0.98);

  // 1) Eyepiece internal lens elements telescope cleanly along each eyepiece axis
  for (const ep of [rig.eyepieceLeft, rig.eyepieceRight]) {
    ep.eyecupGroup.position.y = 0.525 + s5 * 0.24;
    ep.diopterRingGroup.position.y = 0.44 + s5 * 0.1;
    ep.internalLenses[0].position.y = 0.08 - s5 * 0.18;
    ep.internalLenses[1].position.y = 0.28;
    ep.internalLenses[2].position.y = 0.51 + s5 * 0.15;
  }

  // 2) Infinity tube lens doublet emerges cleanly between arm neck and lifted binocular head
  rig.tubeLensGroup.position.set(0, 2.58 + s5 * 0.36, 0);

  // 3) Binocular beamsplitter & side reflection prisms separate cleanly above the optical bench
  rig.prismCenter.position.set(0, s5 * 0.18, 0);
  rig.prismLeft.position.set(-0.31 - s5 * 0.18, 0.02 + s5 * 0.16, 0.02);
  rig.prismRight.position.set(0.31 + s5 * 0.18, 0.02 + s5 * 0.16, 0.02);

  // 4) Abbe condenser internal lens doublet & 8-blade iris stack cleanly in their unobstructed left column!
  rig.condenserUpperLens.position.set(0, 0.125 + s5 * 0.28, 0);
  rig.condenserLowerLens.position.set(0, -0.02 - s5 * 0.14, 0);
  rig.irisAssembly.position.set(0, -0.145 - s5 * 0.32, 0);

  // 5) Illuminator field lens lifts above bezel; parabolic LED reflector & PCB rise cleanly out of base well
  rig.illuminatorFieldLens.position.y = 0.035 + s5 * 0.16;
  rig.ledReflectorGroup.position.set(0, 0.21 + s5 * 0.52, 0);
  rig.ledPcbGroup.position.set(0, 0.19 + s5 * 0.2, 0);

  // 6) Turret detent ball & helical spring slide out along their radial bore so both are clearly inspectable
  rig.detentBallGroup.position.set(0, -0.065, 0.215 + s5 * 0.15);
  rig.detentSpringGroup.position.set(0, -0.065, 0.295 + s5 * 0.28);
  rig.detentSpringGroup.scale.set(1, 1, 1 + s5 * 0.22);

  // 7) Subtle rearward focus shaft presentation
  rig.focusShaftGroup.position.set(0, 0.96, -1.14 - s5 * 0.04);
}
