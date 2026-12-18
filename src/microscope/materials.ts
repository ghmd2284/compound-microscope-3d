// compound-microscope-3d/src/microscope/materials.ts
import * as THREE from 'three';
import { OBJECTIVES, SpecimenId } from '../types';
import {
  createBrandPlateTexture,
  createBrushedMetalTexture,
  createDiopterRingTexture,
  createKnurlBumpTexture,
  createMicrometerRingTexture,
  createObjectiveBarrelTexture,
  createPowderCoatBumpTexture,
  createPowerPanelTexture,
  createRubberGripBumpTexture,
  createSlideLabelTexture,
  createSlideSpecimenPatchTexture,
  createStageScaleTexture,
} from './textures';

export interface MicroscopeMaterials {
  powderWhite: THREE.MeshPhysicalMaterial;
  powderCharcoal: THREE.MeshPhysicalMaterial;
  powderAccent: THREE.MeshPhysicalMaterial;
  chrome: THREE.MeshStandardMaterial;
  brushedSteel: THREE.MeshStandardMaterial;
  blackStage: THREE.MeshStandardMaterial;
  anodizedDark: THREE.MeshStandardMaterial;
  knurledDark: THREE.MeshStandardMaterial;
  knurledChrome: THREE.MeshStandardMaterial;
  rubberGrip: THREE.MeshStandardMaterial;
  rubberSmooth: THREE.MeshStandardMaterial;
  brass: THREE.MeshStandardMaterial;
  bronzeDetent: THREE.MeshStandardMaterial;
  bluedIrisBlade: THREE.MeshStandardMaterial;
  opticalGlassGreen: THREE.MeshPhysicalMaterial;
  opticalGlassViolet: THREE.MeshPhysicalMaterial;
  prismGlass: THREE.MeshPhysicalMaterial;
  slideGlass: THREE.MeshPhysicalMaterial;
  reflectorMirror: THREE.MeshStandardMaterial;
  ledEmitter: THREE.MeshStandardMaterial;
  ledPcb: THREE.MeshStandardMaterial;
  powerLedGreen: THREE.MeshStandardMaterial;
  seamDark: THREE.MeshStandardMaterial;
  lightBeam: THREE.MeshBasicMaterial;
  brandPlate: THREE.MeshStandardMaterial;
  powerPanel: THREE.MeshStandardMaterial;
  stageScaleX: THREE.MeshStandardMaterial;
  stageScaleY: THREE.MeshStandardMaterial;
  micrometerRing: THREE.MeshStandardMaterial;
  diopterRing: THREE.MeshStandardMaterial;
  objectiveBarrels: THREE.MeshStandardMaterial[];
  slideLabel: THREE.MeshStandardMaterial;
  slideSpecimen: THREE.MeshStandardMaterial;
  updateSpecimenTextures: (specimen: SpecimenId) => void;
}

export function createMicroscopeMaterials(initialSpecimen: SpecimenId): MicroscopeMaterials {
  const powderBump = createPowderCoatBumpTexture();
  const knurlDiamond = createKnurlBumpTexture(true);
  const knurlRib = createKnurlBumpTexture(false);
  const rubberBump = createRubberGripBumpTexture();
  const brushedTex = createBrushedMetalTexture();

  // Lightly textured pearl-white laboratory powder-coated cast chassis
  const powderWhite = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dfe3e8'),
    metalness: 0.14,
    roughness: 0.44,
    bumpMap: powderBump,
    bumpScale: 0.0045,
    clearcoat: 0.16,
    clearcoatRoughness: 0.38,
  });

  // Textured satin graphite cast metal (base trim, upper optical chassis, dovetail housing)
  const powderCharcoal = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#272b33'),
    metalness: 0.28,
    roughness: 0.52,
    bumpMap: powderBump,
    bumpScale: 0.005,
    clearcoat: 0.08,
    clearcoatRoughness: 0.45,
  });

  // Subtle industrial blue-slate trim accent (Zeiss/Olympus inspired restrained technical accent)
  const powderAccent = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#354052'),
    metalness: 0.32,
    roughness: 0.42,
    bumpMap: powderBump,
    bumpScale: 0.003,
    clearcoat: 0.14,
    clearcoatRoughness: 0.35,
  });

  // Precision machined chrome (objective barrels, ocular tubes, focus shafts, detent ball)
  const chrome = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#eef2f6'),
    metalness: 0.96,
    roughness: 0.13,
    roughnessMap: brushedTex,
  });

  // Brushed stainless steel (slide clips, screws, dovetail rails, coil springs)
  const brushedSteel = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cbd2da'),
    metalness: 0.9,
    roughness: 0.24,
    bumpMap: brushedTex,
    bumpScale: 0.002,
  });

  // Matte hard-anodized ceramic-black stage coating
  const blackStage = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#15171c'),
    metalness: 0.34,
    roughness: 0.48,
    bumpMap: powderBump,
    bumpScale: 0.0022,
  });

  // Satin black anodized optical barrels / condenser body / binocular collars
  const anodizedDark = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1c2028'),
    metalness: 0.68,
    roughness: 0.32,
    roughnessMap: brushedTex,
  });

  // Knurled dark anodized grip rings (turret grip, diopter collar, condenser rings)
  const knurledDark = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1f242c'),
    metalness: 0.62,
    roughness: 0.38,
    bumpMap: knurlDiamond,
    bumpScale: 0.014,
  });

  // Knurled chrome grip rings (objective upper collars, fine focus accent collar, thumbscrews)
  const knurledChrome = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#dde3ea'),
    metalness: 0.94,
    roughness: 0.2,
    bumpMap: knurlRib,
    bumpScale: 0.012,
  });

  // Ribbed black elastomer focus grips & tactile bands
  const rubberGrip = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#181a1e'),
    metalness: 0.02,
    roughness: 0.88,
    bumpMap: rubberBump,
    bumpScale: 0.016,
  });

  // Matte elastomer eyecups & base feet
  const rubberSmooth = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#1a1c20'),
    metalness: 0.02,
    roughness: 0.86,
    bumpMap: powderBump,
    bumpScale: 0.002,
  });

  // Precision machined brass (rack & pinion gears, internal lens spacer barrels)
  const brass = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#cfa048'),
    metalness: 0.91,
    roughness: 0.24,
    roughnessMap: brushedTex,
  });

  // Phosphor bronze for turret detent index plate
  const bronzeDetent = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#b07c45'),
    metalness: 0.88,
    roughness: 0.28,
    roughnessMap: brushedTex,
  });

  // Dark blued spring-steel blades for the 8-blade iris diaphragm
  const bluedIrisBlade = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#232934'),
    metalness: 0.84,
    roughness: 0.3,
  });

  // Optical glass with restrained emerald-green anti-reflection multi-coating
  const opticalGlassGreen = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#dff6ee'),
    metalness: 0.02,
    roughness: 0.04,
    transmission: 0.88,
    ior: 1.52,
    thickness: 0.24,
    reflectivity: 0.72,
    iridescence: 0.68,
    iridescenceIOR: 1.38,
    iridescenceThicknessRange: [280, 390],
    attenuationColor: new THREE.Color('#a6e3cc'),
    attenuationDistance: 1.6,
    transparent: true,
    opacity: 0.96,
  });

  // Optical glass with restrained violet-magenta MgF2 anti-reflection coating
  const opticalGlassViolet = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#eae2fa'),
    metalness: 0.02,
    roughness: 0.04,
    transmission: 0.88,
    ior: 1.54,
    thickness: 0.24,
    reflectivity: 0.74,
    iridescence: 0.72,
    iridescenceIOR: 1.38,
    iridescenceThicknessRange: [390, 520],
    attenuationColor: new THREE.Color('#c8b6f2'),
    attenuationDistance: 1.6,
    transparent: true,
    opacity: 0.96,
  });

  // High-index binocular prism crown/flint glass with subtle green-violet sheen
  const prismGlass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#eef7f8'),
    metalness: 0.05,
    roughness: 0.03,
    transmission: 0.84,
    ior: 1.62,
    thickness: 0.42,
    reflectivity: 0.88,
    iridescence: 0.75,
    iridescenceIOR: 1.4,
    iridescenceThicknessRange: [310, 470],
    attenuationColor: new THREE.Color('#c7ece6'),
    attenuationDistance: 1.8,
    transparent: true,
    opacity: 0.95,
  });

  // Soda-lime microscope glass slide (subtle pale green glass edge tint)
  const slideGlass = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color('#e8f6f0'),
    metalness: 0.0,
    roughness: 0.05,
    transmission: 0.91,
    ior: 1.515,
    thickness: 0.06,
    reflectivity: 0.6,
    iridescence: 0.22,
    iridescenceIOR: 1.35,
    iridescenceThicknessRange: [290, 360],
    transparent: true,
    opacity: 0.92,
  });

  // Parabolic specular aluminum LED reflector
  const reflectorMirror = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#f5f7fa'),
    metalness: 0.99,
    roughness: 0.07,
    side: THREE.DoubleSide,
  });

  // High-CRI warm-daylight LED emitter die
  const ledEmitter = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#fff4d6'),
    emissive: new THREE.Color('#ffefc4'),
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.1,
  });

  // Ceramic MCPCB star substrate inside illuminator
  const ledPcb = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#eceef2'),
    roughness: 0.42,
    metalness: 0.18,
  });

  // Subtle green power indicator LED on rear power panel
  const powerLedGreen = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#22c55e'),
    emissive: new THREE.Color('#22c55e'),
    emissiveIntensity: 1.6,
    roughness: 0.25,
  });

  // Dark panel seams & recessed hex screw sockets
  const seamDark = new THREE.MeshStandardMaterial({
    color: new THREE.Color('#0c0e12'),
    roughness: 0.9,
    metalness: 0.1,
  });

  // Delicate illuminator light cone from collector to condenser/slide
  const lightBeam = new THREE.MeshBasicMaterial({
    color: new THREE.Color('#fff5dc'),
    transparent: true,
    opacity: 0.09,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const brandPlate = new THREE.MeshStandardMaterial({
    map: createBrandPlateTexture(),
    metalness: 0.55,
    roughness: 0.34,
  });

  const powerPanel = new THREE.MeshStandardMaterial({
    map: createPowerPanelTexture(),
    metalness: 0.35,
    roughness: 0.46,
  });

  const stageScaleX = new THREE.MeshStandardMaterial({
    map: createStageScaleTexture(70, false),
    metalness: 0.45,
    roughness: 0.36,
  });

  const stageScaleY = new THREE.MeshStandardMaterial({
    map: createStageScaleTexture(50, true),
    metalness: 0.45,
    roughness: 0.36,
  });

  const micrometerRing = new THREE.MeshStandardMaterial({
    map: createMicrometerRingTexture(),
    metalness: 0.65,
    roughness: 0.3,
  });

  const diopterRing = new THREE.MeshStandardMaterial({
    map: createDiopterRingTexture(),
    metalness: 0.62,
    roughness: 0.34,
  });

  const objectiveBarrels = OBJECTIVES.map((spec) => {
    const tex = createObjectiveBarrelTexture(spec);
    return new THREE.MeshStandardMaterial({
      map: tex,
      metalness: 0.88,
      roughness: 0.18,
    });
  });

  const slideLabel = new THREE.MeshStandardMaterial({
    map: createSlideLabelTexture(initialSpecimen),
    roughness: 0.82,
    metalness: 0.02,
  });

  const slideSpecimen = new THREE.MeshStandardMaterial({
    map: createSlideSpecimenPatchTexture(initialSpecimen),
    transparent: true,
    opacity: 0.92,
    roughness: 0.2,
    metalness: 0.0,
    depthWrite: false,
  });

  const updateSpecimenTextures = (specimen: SpecimenId) => {
    const oldLabel = slideLabel.map;
    const oldPatch = slideSpecimen.map;
    slideLabel.map = createSlideLabelTexture(specimen);
    slideLabel.needsUpdate = true;
    slideSpecimen.map = createSlideSpecimenPatchTexture(specimen);
    slideSpecimen.needsUpdate = true;
    oldLabel?.dispose();
    oldPatch?.dispose();
  };

  return {
    powderWhite,
    powderCharcoal,
    powderAccent,
    chrome,
    brushedSteel,
    blackStage,
    anodizedDark,
    knurledDark,
    knurledChrome,
    rubberGrip,
    rubberSmooth,
    brass,
    bronzeDetent,
    bluedIrisBlade,
    opticalGlassGreen,
    opticalGlassViolet,
    prismGlass,
    slideGlass,
    reflectorMirror,
    ledEmitter,
    ledPcb,
    powerLedGreen,
    seamDark,
    lightBeam,
    brandPlate,
    powerPanel,
    stageScaleX,
    stageScaleY,
    micrometerRing,
    diopterRing,
    objectiveBarrels,
    slideLabel,
    slideSpecimen,
    updateSpecimenTextures,
  };
}
