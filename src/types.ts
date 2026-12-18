// compound-microscope-3d/src/types.ts

export type StudioTheme = 'dark' | 'light';

export type SpecimenId = 'onion' | 'cheek' | 'spirogyra' | 'yeast';

export interface ObjectiveSpec {
  index: number;
  mag: number;
  totalMag: number;
  na: number;
  label: string;
  markingTop: string;
  markingBottom: string;
  bandColor: string;
  oilImmersion: boolean;
  barrelLength: number;
  noseRadius: number;
  /** Real field diameter in micrometers with 10x/FN20 eyepiece */
  fovUm: number;
  /** Parfocal target stage focus offset (mm, centered around 0) */
  optimalFocusMm: number;
  /** Depth of field half-width in mm (tighter at higher NA) */
  dofHalfMm: number;
}

export const OBJECTIVES: ObjectiveSpec[] = [
  {
    index: 0,
    mag: 4,
    totalMag: 40,
    na: 0.1,
    label: '4×',
    markingTop: 'PLAN 4× / 0.10',
    markingBottom: '∞ / 0.17  WD 18.5',
    bandColor: '#d92d20',
    oilImmersion: false,
    barrelLength: 0.34,
    noseRadius: 0.072,
    fovUm: 5000,
    optimalFocusMm: 0.0,
    dofHalfMm: 0.42,
  },
  {
    index: 1,
    mag: 10,
    totalMag: 100,
    na: 0.25,
    label: '10×',
    markingTop: 'PLAN 10× / 0.25',
    markingBottom: '∞ / 0.17  WD 10.6',
    bandColor: '#eab308',
    oilImmersion: false,
    barrelLength: 0.415,
    noseRadius: 0.064,
    fovUm: 2000,
    optimalFocusMm: 0.04,
    dofHalfMm: 0.19,
  },
  {
    index: 2,
    mag: 40,
    totalMag: 400,
    na: 0.65,
    label: '40×',
    markingTop: 'PLAN 40× / 0.65',
    markingBottom: '∞ / 0.17  WD 0.65',
    bandColor: '#2563eb',
    oilImmersion: false,
    barrelLength: 0.485,
    noseRadius: 0.052,
    fovUm: 500,
    optimalFocusMm: -0.03,
    dofHalfMm: 0.068,
  },
  {
    index: 3,
    mag: 100,
    totalMag: 1000,
    na: 1.25,
    label: '100×',
    markingTop: 'PLAN 100× / 1.25',
    markingBottom: '∞ / 0.17  OIL',
    bandColor: '#f3f4f6',
    oilImmersion: true,
    barrelLength: 0.525,
    noseRadius: 0.042,
    fovUm: 200,
    optimalFocusMm: 0.02,
    dofHalfMm: 0.034,
  },
];

export interface SpecimenSpec {
  id: SpecimenId;
  key: string;
  name: string;
  latinName: string;
  stain: string;
  slideTint: string;
  slideAccent: string;
  summary: string;
  recommendedMag: number;
}

export const SPECIMENS: SpecimenSpec[] = [
  {
    id: 'onion',
    key: '1',
    name: 'Onion Epidermis',
    latinName: 'Allium cepa',
    stain: 'Iodine (IKI)',
    slideTint: '#d6a44b',
    slideAccent: '#8d5318',
    summary: 'Translucent brick-like cellulose walls with golden-stained nuclei.',
    recommendedMag: 10,
  },
  {
    id: 'cheek',
    key: '2',
    name: 'Cheek Cells',
    latinName: 'Buccal Epithelium',
    stain: 'Methylene Blue',
    slideTint: '#5c93d6',
    slideAccent: '#1d4485',
    summary: 'Irregular flattened squamous cells with cobalt-stained oval nuclei.',
    recommendedMag: 40,
  },
  {
    id: 'spirogyra',
    key: '3',
    name: 'Spirogyra',
    latinName: 'Spirogyra sp.',
    stain: 'Wet Mount',
    slideTint: '#4ca662',
    slideAccent: '#1d6931',
    summary: 'Filamentous green alga with helical spiral ribbon chloroplasts.',
    recommendedMag: 10,
  },
  {
    id: 'yeast',
    key: '4',
    name: 'Yeast',
    latinName: 'Saccharomyces cerevisiae',
    stain: 'Safranin / Brightfield',
    slideTint: '#c9888b',
    slideAccent: '#8c3e45',
    summary: 'Ovoid budding fungal cells (5–8 µm) best resolved at 40×–100×.',
    recommendedMag: 100,
  },
];

export type InteractivePartKind =
  | 'turret'
  | 'coarseFocus'
  | 'fineFocus'
  | 'stage'
  | 'irisLever'
  | 'diopter'
  | 'eyepiece'
  | 'powerSwitch'
  | 'component';

export interface ComponentDescriptor {
  id: string;
  name: string;
  category: 'exterior' | 'internal';
  minExplodeToLabel: number;
  spec: string;
  description: string;
  interactHint?: string;
}

export interface MicroscopeState {
  theme: StudioTheme;
  explode: number; // 0..1
  targetExplode: number; // 0..1
  autoDemo: boolean;
  spinPaused: boolean;
  showLabels: boolean;
  eyepieceOpen: boolean;
  soundEnabled: boolean;
  lampOn: boolean;
  lampIntensity: number; // 0.15..1.0

  // Working-mode mechanics
  turretAngle: number; // radians, continuous; detent at -index * PI/2
  turretVelocity: number;
  activeObjectiveIndex: number; // 0..3
  focusMm: number; // -2.0 .. +2.0 mm around parfocal plane
  stageXMm: number; // -12 .. +12 mm
  stageZMm: number; // -10 .. +10 mm
  irisAperture: number; // 0.12 (closed) .. 1.0 (fully open)
  diopter: number; // -5 .. +5 diopters
  specimen: SpecimenId;
}

export const INITIAL_STATE: MicroscopeState = {
  theme: 'dark',
  explode: 0,
  targetExplode: 0,
  autoDemo: false,
  spinPaused: true,
  showLabels: false,
  eyepieceOpen: false,
  soundEnabled: true,
  lampOn: true,
  lampIntensity: 0.88,

  turretAngle: -Math.PI / 2, // Start on 10x for crisp instant view
  turretVelocity: 0,
  activeObjectiveIndex: 1,
  focusMm: 0.04, // Sharp on 10x at launch
  stageXMm: 0,
  stageZMm: 0,
  irisAperture: 0.68,
  diopter: 0,
  specimen: 'onion',
};

export interface TeardownStageInfo {
  index: number;
  label: string;
  start: number;
  end: number;
}

export const TEARDOWN_STAGES: TeardownStageInfo[] = [
  { index: 0, label: 'Assembled', start: 0, end: 0.02 },
  { index: 1, label: '1 · Clear Objectives', start: 0.02, end: 0.2 },
  { index: 2, label: '2 · Lift Glass Slide', start: 0.2, end: 0.36 },
  { index: 3, label: '3 · Withdraw Stage & Condenser', start: 0.36, end: 0.56 },
  { index: 4, label: '4 · Open Housings & Focus', start: 0.56, end: 0.74 },
  { index: 5, label: '5 · Internal Optics & Mechanisms', start: 0.74, end: 1.0 },
];
