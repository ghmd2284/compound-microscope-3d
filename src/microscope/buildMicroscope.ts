// compound-microscope-3d/src/microscope/buildMicroscope.ts
import * as THREE from 'three';
import {
  ComponentDescriptor,
  InteractivePartKind,
  OBJECTIVES,
  SpecimenId,
} from '../types';
import {
  createDetentDiscGeometry,
  createHelicalSpringGeometry,
  createHexScrewMesh,
  createIrisBladeGeometry,
  createOpticalLensGeometry,
  createRightAnglePrismGeometry,
  createRoundedPlateWithHole,
  createSpurGearGeometry,
  createToothedRackGeometry,
} from './geometryHelpers';
import { createMicroscopeMaterials, MicroscopeMaterials } from './materials';

export const TURRET_TILT_RAD = (18 * Math.PI) / 180;
export const TURRET_PORT_RADIUS = 0.28;
export const OBJECTIVE_MOUNT_Y = 2.18;
export const TURRET_HUB_Y = OBJECTIVE_MOUNT_Y + TURRET_PORT_RADIUS * Math.sin(TURRET_TILT_RAD);
export const TURRET_HUB_Z = -TURRET_PORT_RADIUS * Math.cos(TURRET_TILT_RAD);
export const EYEPIECE_INCLINE_RAD = (58 * Math.PI) / 180; // 32° above horizontal toward +Z

export interface ObjectiveRig {
  index: number;
  socketPivot: THREE.Group;
  socketMount: THREE.Group;
  unitGroup: THREE.Group; // Moves radially / axially on teardown
  barrelGroup: THREE.Group; // Outer chrome barrel + markings
  internalGroup: THREE.Group; // Brass cell + lens elements
  lensElements: THREE.Object3D[];
}

export interface EyepieceRig {
  side: 'left' | 'right';
  tubePivot: THREE.Group;
  eyepieceSlide: THREE.Group;
  outerSleeve: THREE.Group;
  diopterRingGroup: THREE.Group;
  eyecupGroup: THREE.Group;
  internalLenses: THREE.Object3D[];
}

export interface LabelAnchor {
  descriptor: ComponentDescriptor;
  object: THREE.Object3D;
  localOffset: THREE.Vector3;
}

export interface MicroscopeRig {
  root: THREE.Group;
  materials: MicroscopeMaterials;

  // Main assemblies
  baseGroup: THREE.Group;
  powerPanelGroup: THREE.Group;
  powerSwitchMesh: THREE.Mesh;
  powerLedMesh: THREE.Mesh;
  dimmerKnobMesh: THREE.Mesh;

  illuminatorBezelGroup: THREE.Group;
  illuminatorFieldLens: THREE.Object3D;
  ledReflectorGroup: THREE.Group;
  ledPcbGroup: THREE.Group;
  lightBeamMesh: THREE.Mesh;

  armGroup: THREE.Group;
  armLeftCover: THREE.Group;
  armRightCover: THREE.Group;

  // Rack & pinion focusing
  focusRackMesh: THREE.Mesh;
  coarsePinionGear: THREE.Mesh;
  fineGearLeft: THREE.Mesh;
  fineGearRight: THREE.Mesh;
  focusShaftGroup: THREE.Group;
  coarseKnobLeft: THREE.Group;
  coarseKnobRight: THREE.Group;
  fineKnobLeft: THREE.Group;
  fineKnobRight: THREE.Group;

  // Focus carriage, stage & slide
  focusCarriageGroup: THREE.Group;
  stageAssembly: THREE.Group;
  specimenCarriageGroup: THREE.Group;
  stageKnobX: THREE.Mesh;
  stageKnobY: THREE.Mesh;
  slideClipLeft: THREE.Group;
  slideClipRight: THREE.Group;
  slideGroup: THREE.Group;

  // Abbe condenser & 8-blade iris
  condenserAssembly: THREE.Group;
  condenserOuterGroup: THREE.Group;
  condenserUpperLens: THREE.Group;
  condenserLowerLens: THREE.Group;
  irisAssembly: THREE.Group;
  irisBlades: THREE.Group[];
  irisLeverGroup: THREE.Group;

  // Rotating turret, detent & objectives
  turretMasterGroup: THREE.Group;
  turretTiltFrame: THREE.Group;
  detentUpperFlange: THREE.Group;
  detentBallGroup: THREE.Group;
  detentSpringGroup: THREE.Group;
  turretLowerCarrier: THREE.Group;
  turretSpinGroup: THREE.Group;
  detentDiscMesh: THREE.Mesh;
  objectives: ObjectiveRig[];

  // Tube lens & binocular head
  tubeLensGroup: THREE.Group;
  headAssembly: THREE.Group;
  headBaseGroup: THREE.Group;
  headCoverGroup: THREE.Group;
  prismsGroup: THREE.Group;
  prismCenter: THREE.Group;
  prismLeft: THREE.Group;
  prismRight: THREE.Group;
  eyepieceLeft: EyepieceRig;
  eyepieceRight: EyepieceRig;

  // Lookup registries for raycasting, hover highlight, and labels
  componentGroups: Map<string, THREE.Object3D>;
  descriptors: Map<string, ComponentDescriptor>;
  labelAnchors: LabelAnchor[];
}

function tagTree(
  obj: THREE.Object3D,
  componentId: string,
  interactiveKind: InteractivePartKind = 'component'
): void {
  obj.traverse((child) => {
    if (!child.userData.componentId) {
      child.userData.componentId = componentId;
    }
    if (!child.userData.interactiveKind || interactiveKind !== 'component') {
      child.userData.interactiveKind = interactiveKind;
    }
    if ((child as THREE.Mesh).isMesh) {
      const m = child as THREE.Mesh;
      if (m.material && !(m.material as THREE.MeshBasicMaterial).blending) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    }
  });
}

export function buildMicroscope(initialSpecimen: SpecimenId): MicroscopeRig {
  const materials = createMicroscopeMaterials(initialSpecimen);
  const root = new THREE.Group();
  root.name = 'CompoundMicroscopeRoot';

  const componentGroups = new Map<string, THREE.Object3D>();
  const descriptors = new Map<string, ComponentDescriptor>();
  const labelAnchors: LabelAnchor[] = [];

  const registerComponent = (
    desc: ComponentDescriptor,
    group: THREE.Object3D,
    labelOffset: THREE.Vector3,
    interactiveKind: InteractivePartKind = 'component'
  ) => {
    descriptors.set(desc.id, desc);
    componentGroups.set(desc.id, group);
    tagTree(group, desc.id, interactiveKind);
    labelAnchors.push({
      descriptor: desc,
      object: group,
      localOffset: labelOffset,
    });
  };

  // =========================================================================
  // 1. WEIGHTED BASE & REAR POWER PANEL
  // =========================================================================
  const baseGroup = new THREE.Group();
  baseGroup.name = 'WeightedBase';
  root.add(baseGroup);

  // Sculpted ergonomic tapered cast base silhouette in XZ plane
  const baseShape = new THREE.Shape();
  baseShape.moveTo(-0.74, -1.04); // Front-left (+Z maps to -Y before rotation)
  baseShape.quadraticCurveTo(0, -1.16, 0.74, -1.04); // Gently curved front lip
  baseShape.quadraticCurveTo(0.92, -0.98, 0.96, -0.42);
  baseShape.lineTo(1.04, 1.32); // Rear-right (-Z)
  baseShape.quadraticCurveTo(1.04, 1.56, 0.8, 1.6);
  baseShape.lineTo(-0.8, 1.6);
  baseShape.quadraticCurveTo(-1.04, 1.56, -1.04, 1.32);
  baseShape.lineTo(-0.96, -0.42);
  baseShape.quadraticCurveTo(-0.92, -0.98, -0.74, -1.04);

  // Circular illuminator recessed well hole centered at optical axis (0, 0)
  const illumHole = new THREE.Path();
  illumHole.absarc(0, 0, 0.255, 0, Math.PI * 2, true);
  baseShape.holes.push(illumHole);

  const baseGeo = new THREE.ExtrudeGeometry(baseShape, {
    depth: 0.27,
    bevelEnabled: true,
    bevelThickness: 0.036,
    bevelSize: 0.035,
    bevelSegments: 5,
    curveSegments: 28,
  });
  baseGeo.rotateX(-Math.PI / 2);
  const baseMainMesh = new THREE.Mesh(baseGeo, materials.powderWhite);
  baseMainMesh.position.y = 0.085;
  baseGroup.add(baseMainMesh);

  // Weighted dark cast under-chassis plate
  const underShape = new THREE.Shape();
  underShape.moveTo(-0.68, -0.98);
  underShape.quadraticCurveTo(0, -1.08, 0.68, -0.98);
  underShape.lineTo(0.96, 1.34);
  underShape.quadraticCurveTo(0.96, 1.52, 0.76, 1.54);
  underShape.lineTo(-0.76, 1.54);
  underShape.quadraticCurveTo(-0.96, 1.52, -0.96, 1.34);
  underShape.closePath();

  const underGeo = new THREE.ExtrudeGeometry(underShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  underGeo.rotateX(-Math.PI / 2);
  const underMesh = new THREE.Mesh(underGeo, materials.powderCharcoal);
  underMesh.position.y = 0.04;
  baseGroup.add(underMesh);

  // Subtle cast seam trim stripe around the mid-waist of the base
  const baseSeamMesh = new THREE.Mesh(
    new THREE.BoxGeometry(2.09, 0.008, 0.6),
    materials.seamDark
  );
  baseSeamMesh.position.set(0, 0.085, -1.12);
  baseGroup.add(baseSeamMesh);

  // Upper charcoal deck saddle beneath arm & around illuminator
  const deckGeo = createRoundedPlateWithHole(1.52, 1.98, 0.052, 0.22, 0.265, 0, 0.22);
  const deckMesh = new THREE.Mesh(deckGeo, materials.powderCharcoal);
  deckMesh.position.set(0, 0.39, -0.22);
  baseGroup.add(deckMesh);

  // Four low-profile vibration-damping rubber feet resting flush at Y = 0.00
  const footGeo = new THREE.CylinderGeometry(0.115, 0.13, 0.042, 24);
  const footPositions: [number, number][] = [
    [-0.72, 0.86],
    [0.72, 0.86],
    [-0.84, -1.36],
    [0.84, -1.36],
  ];
  for (const [fx, fz] of footPositions) {
    const foot = new THREE.Mesh(footGeo, materials.rubberSmooth);
    foot.position.set(fx, 0.021, fz);
    baseGroup.add(foot);
  }

  // Four socket-head hex cap screws securing the base top deck
  const baseScrewPos: [number, number][] = [
    [-0.64, 0.62],
    [0.64, 0.62],
    [-0.66, -1.04],
    [0.66, -1.04],
  ];
  for (const [sx, sz] of baseScrewPos) {
    const screw = createHexScrewMesh(0.024, 0.016, materials.brushedSteel, materials.seamDark);
    screw.position.set(sx, 0.415, sz);
    baseGroup.add(screw);
  }

  // Internal machined aluminum illuminator heat-sink cavity in base floor
  const heatsinkGroup = new THREE.Group();
  const hsFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(0.255, 0.255, 0.05, 32),
    materials.anodizedDark
  );
  hsFloor.position.set(0, 0.12, 0);
  heatsinkGroup.add(hsFloor);
  for (let i = 0; i < 8; i++) {
    const fin = new THREE.Mesh(
      new THREE.BoxGeometry(0.018, 0.14, 0.08),
      materials.brushedSteel
    );
    const a = (i / 8) * Math.PI * 2;
    fin.position.set(Math.cos(a) * 0.21, 0.19, Math.sin(a) * 0.21);
    fin.rotation.y = -a;
    heatsinkGroup.add(fin);
  }
  baseGroup.add(heatsinkGroup);

  // Rear Power Panel (recessed at back face Z = -1.62)
  const powerPanelGroup = new THREE.Group();
  powerPanelGroup.position.set(0, 0.22, -1.635);
  baseGroup.add(powerPanelGroup);

  const panelPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.92, 0.24, 0.036),
    materials.anodizedDark
  );
  powerPanelGroup.add(panelPlate);

  const panelFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 0.21),
    materials.powerPanel
  );
  panelFace.position.z = -0.0195;
  panelFace.rotation.y = Math.PI;
  powerPanelGroup.add(panelFace);

  // Corner retaining screws on power panel
  for (const sx of [-0.42, 0.42]) {
    for (const sy of [-0.085, 0.085]) {
      const sc = createHexScrewMesh(0.013, 0.01, materials.brushedSteel, materials.seamDark);
      sc.rotation.x = -Math.PI / 2;
      sc.position.set(sx, sy, -0.018);
      powerPanelGroup.add(sc);
    }
  }

  // Clickable rocker power switch (left side when viewed from rear -> +X in world)
  const switchBezel = new THREE.Mesh(
    new THREE.BoxGeometry(0.095, 0.11, 0.025),
    materials.seamDark
  );
  switchBezel.position.set(0.29, 0, -0.02);
  powerPanelGroup.add(switchBezel);

  const powerSwitchMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.072, 0.086, 0.035),
    new THREE.MeshStandardMaterial({
      color: '#b91c1c',
      roughness: 0.42,
      metalness: 0.12,
    })
  );
  powerSwitchMesh.position.set(0.29, 0, -0.032);
  powerSwitchMesh.rotation.x = 0.24;
  powerPanelGroup.add(powerSwitchMesh);

  // Green power status LED
  const powerLedMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.016, 16, 16),
    materials.powerLedGreen
  );
  powerLedMesh.position.set(0.21, 0.045, -0.024);
  powerPanelGroup.add(powerLedMesh);

  // Dimmer intensity rotary knob (right side when viewed from rear -> -X in world)
  const dimmerKnobMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.048, 0.052, 0.055, 24),
    materials.knurledDark
  );
  dimmerKnobMesh.rotation.x = Math.PI / 2;
  dimmerKnobMesh.position.set(-0.29, 0, -0.042);
  powerPanelGroup.add(dimmerKnobMesh);

  const dimmerDot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.007, 0.007, 0.008, 12),
    materials.chrome
  );
  dimmerDot.position.set(0, -0.028, -0.028);
  dimmerKnobMesh.add(dimmerDot);

  // IEC AC power receptacle pins on rear-side
  const iecBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.075, 0.02),
    materials.seamDark
  );
  iecBox.position.set(-0.4, -0.02, -0.02);
  powerPanelGroup.add(iecBox);
  for (const [px, py] of [
    [-0.025, -0.01],
    [0.025, -0.01],
    [0, 0.015],
  ]) {
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.016, 0.026), materials.brass);
    pin.position.set(-0.4 + px, -0.02 + py, -0.024);
    powerPanelGroup.add(pin);
  }

  registerComponent(
    {
      id: 'base',
      name: 'Weighted Base',
      category: 'exterior',
      minExplodeToLabel: 0,
      spec: 'Die-cast aluminum · 4.2 kg',
      description:
        'Vibration-damped weighted foundation housing the LED illuminator, heat sink, and rear power panel.',
    },
    baseGroup,
    new THREE.Vector3(-0.98, 0.22, 0.55)
  );

  registerComponent(
    {
      id: 'powerPanel',
      name: 'Power Panel',
      category: 'exterior',
      minExplodeToLabel: 0.45,
      spec: '100–240V~ · 3W LED Dimmer',
      description:
        'Rear electrical module with rocker mains switch, green status indicator, IEC inlet, and stepless lamp rheostat.',
      interactHint: 'Click rocker switch to toggle illuminator power',
    },
    powerPanelGroup,
    new THREE.Vector3(0, 0.14, -0.14),
    'powerSwitch'
  );

  // =========================================================================
  // 2. ILLUMINATOR: PARABOLIC LED REFLECTOR + COLLECTOR FIELD LENS
  // =========================================================================
  const ledPcbGroup = new THREE.Group();
  ledPcbGroup.position.set(0, 0.19, 0);
  root.add(ledPcbGroup);

  const pcbHex = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 0.018, 6),
    materials.ledPcb
  );
  ledPcbGroup.add(pcbHex);

  // Copper solder pads on star PCB
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.006, 0.018), materials.brass);
    pad.position.set(Math.cos(a) * 0.072, 0.01, Math.sin(a) * 0.072);
    pad.rotation.y = -a;
    ledPcbGroup.add(pad);
  }

  const ledDie = new THREE.Mesh(
    new THREE.BoxGeometry(0.044, 0.014, 0.044),
    materials.ledEmitter
  );
  ledDie.position.y = 0.015;
  ledPcbGroup.add(ledDie);

  const ledReflectorGroup = new THREE.Group();
  ledReflectorGroup.position.set(0, 0.21, 0);
  root.add(ledReflectorGroup);

  // Parabolic mirror cup via LatheGeometry
  const reflPts: THREE.Vector2[] = [];
  for (let i = 0; i <= 16; i++) {
    const u = i / 16;
    const r = 0.046 + 0.155 * Math.pow(u, 0.62);
    const y = u * 0.155;
    reflPts.push(new THREE.Vector2(r, y));
  }
  // Outer thick lip
  reflPts.push(new THREE.Vector2(0.216, 0.155));
  reflPts.push(new THREE.Vector2(0.216, 0.135));
  reflPts.push(new THREE.Vector2(0.14, 0.0));
  const reflectorMesh = new THREE.Mesh(
    new THREE.LatheGeometry(reflPts, 36),
    materials.reflectorMirror
  );
  ledReflectorGroup.add(reflectorMesh);

  registerComponent(
    {
      id: 'ledReflector',
      name: 'LED Reflector & Emitter',
      category: 'internal',
      minExplodeToLabel: 0.62,
      spec: '5600K CRI-95 · Parabolic Al',
      description:
        'High-CRI daylight SMD emitter seated at the focal point of a specular parabolic aluminum collimator cup.',
    },
    ledReflectorGroup,
    new THREE.Vector3(0.22, 0.08, 0.12)
  );

  // Illuminator collector bezel + coated field lens
  const illuminatorBezelGroup = new THREE.Group();
  illuminatorBezelGroup.position.set(0, 0.42, 0);
  root.add(illuminatorBezelGroup);

  const bezelOuter = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.275, 0.11, 40, 1, true),
    materials.anodizedDark
  );
  illuminatorBezelGroup.add(bezelOuter);

  const bezelTopRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.23, 0.032, 16, 40),
    materials.knurledDark
  );
  bezelTopRing.rotation.x = Math.PI / 2;
  bezelTopRing.position.y = 0.052;
  illuminatorBezelGroup.add(bezelTopRing);

  const bezelChromeTrim = new THREE.Mesh(
    new THREE.TorusGeometry(0.205, 0.01, 12, 40),
    materials.chrome
  );
  bezelChromeTrim.rotation.x = Math.PI / 2;
  bezelChromeTrim.position.y = 0.068;
  illuminatorBezelGroup.add(bezelChromeTrim);

  const illuminatorFieldLens = new THREE.Mesh(
    createOpticalLensGeometry(0.195, 0.022, 0.028, 0.012, 40),
    materials.opticalGlassGreen
  );
  illuminatorFieldLens.position.y = 0.035;
  illuminatorBezelGroup.add(illuminatorFieldLens);

  registerComponent(
    {
      id: 'illuminator',
      name: 'Illuminator & Field Lens',
      category: 'exterior',
      minExplodeToLabel: 0,
      spec: 'Köhler Collector · AR Coated',
      description:
        'Anodized collector bezel with anti-reflection coated field lens projecting even illumination into the condenser.',
    },
    illuminatorBezelGroup,
    new THREE.Vector3(0.28, 0.05, 0.18)
  );

  // Translucent optical light beam between illuminator and condenser/slide
  const lightBeamMesh = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.185, 1.06, 32, 1, true),
    materials.lightBeam
  );
  lightBeamMesh.position.set(0, 1.01, 0);
  lightBeamMesh.castShadow = false;
  lightBeamMesh.receiveShadow = false;
  root.add(lightBeamMesh);

  // =========================================================================
  // 3. SWEPT CAST ARM (C-FRAME) & REMOVABLE SIDE INSPECTION PLATES
  // =========================================================================
  const armGroup = new THREE.Group();
  armGroup.name = 'MicroscopeArm';
  root.add(armGroup);

  // Sculpted C-frame arm profile in YZ plane (shape X -> -Z after rotateY(-PI/2))
  // Wait: if we draw shape with x = Z_world, y = Y_world, then rotateY(-PI/2) maps shapeX -> +Z, shapeZ -> -X?
  // Verify exact rotation: rotateY(-PI/2): x' = -z, z' = +x!
  // Let's check: (x, y, z) rotated around Y by -90 deg:
  // x' = x*cos(-90) + z*sin(-90) = -z
  // z' = -x*sin(-90) + z*cos(-90) = +x
  // YES! So shape X = exact world Z!
  const armShape = new THREE.Shape();
  // Start at bottom-front of arm foot (Z = -0.82, Y = 0.38)
  armShape.moveTo(-0.84, 0.38);
  // Rise vertically along front dovetail mount face
  armShape.lineTo(-0.96, 0.56);
  armShape.lineTo(-0.96, 2.02);
  // Arch smoothly forward into upper optical overhang above nosepiece
  armShape.quadraticCurveTo(-0.92, 2.28, -0.58, 2.34);
  armShape.lineTo(0.24, 2.34);
  armShape.quadraticCurveTo(0.32, 2.34, 0.32, 2.48);
  armShape.lineTo(0.32, 2.58);
  armShape.lineTo(-0.34, 2.66);
  // Swept ergonomic upper shoulder curving cleanly to rear spine
  armShape.bezierCurveTo(-0.86, 2.68, -1.32, 2.48, -1.52, 2.02);
  // Graceful C-curve spine down to base rear
  armShape.bezierCurveTo(-1.72, 1.54, -1.66, 0.92, -1.52, 0.38);
  armShape.closePath();

  // Authentic ergonomic carrying cutout pocket through upper-mid arm
  const gripHole = new THREE.Path();
  gripHole.moveTo(-1.14, 1.38);
  gripHole.bezierCurveTo(-1.14, 1.72, -1.16, 1.98, -1.28, 2.04);
  gripHole.bezierCurveTo(-1.42, 2.06, -1.48, 1.82, -1.46, 1.48);
  gripHole.bezierCurveTo(-1.44, 1.24, -1.32, 1.18, -1.22, 1.22);
  gripHole.quadraticCurveTo(-1.14, 1.26, -1.14, 1.38);
  armShape.holes.push(gripHole);

  // Precision machined through-bore gearbox bay (sealed by removable side covers when assembled;
  // reveals the meshing brass rack-and-pinion & fine-focus reduction gear train when disassembled!)
  const gearboxHole = new THREE.Path();
  gearboxHole.absarc(-1.15, 0.94, 0.215, 0, Math.PI * 2, true);
  armShape.holes.push(gearboxHole);

  const armDepth = 0.54;
  const armGeo = new THREE.ExtrudeGeometry(armShape, {
    depth: armDepth,
    bevelEnabled: true,
    bevelThickness: 0.048,
    bevelSize: 0.044,
    bevelSegments: 5,
    curveSegments: 32,
  });
  armGeo.translate(0, 0, -armDepth * 0.5);
  armGeo.rotateY(-Math.PI / 2); // shapeX -> +Z, thickness -> X!
  const armBodyMesh = new THREE.Mesh(armGeo, materials.powderWhite);
  armGroup.add(armBodyMesh);

  // Machined steel inner gearbox sleeve ring lining the through-bore
  const gearboxLiner = new THREE.Mesh(
    new THREE.CylinderGeometry(0.225, 0.225, 0.56, 36, 1, true),
    materials.anodizedDark
  );
  gearboxLiner.rotation.z = Math.PI / 2;
  gearboxLiner.position.set(0, 0.94, -1.15);
  armGroup.add(gearboxLiner);

  // Machined steel front vertical dovetail guideway rail on front of arm
  const railBack = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 1.26, 0.048),
    materials.anodizedDark
  );
  railBack.position.set(0, 1.32, -0.94);
  armGroup.add(railBack);

  for (const sx of [-0.125, 0.125]) {
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.046, 1.22, 0.056),
      materials.brushedSteel
    );
    rail.position.set(sx, 1.32, -0.915);
    armGroup.add(rail);
  }

  // Casting seam groove accent along upper shoulder & base collar
  const shoulderSeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.64, 0.01, 0.56),
    materials.seamDark
  );
  shoulderSeam.position.set(0, 2.34, -0.22);
  armGroup.add(shoulderSeam);

  // Upper optical neck collar receiving binocular head
  const neckCollar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.285, 0.305, 0.12, 40),
    materials.anodizedDark
  );
  neckCollar.position.set(0, 2.6, 0);
  armGroup.add(neckCollar);

  const neckChromeRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.26, 0.26, 0.032, 40),
    materials.chrome
  );
  neckChromeRing.position.set(0, 2.665, 0);
  armGroup.add(neckChromeRing);

  // Brand nameplates on both sides of the upper arm
  for (const side of [-1, 1]) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.14, 0.52), materials.brandPlate);
    plate.position.set(side * 0.322, 2.48, -0.28);
    armGroup.add(plate);
  }

  // Socket-head hex screws along the arm front flange
  for (const sx of [-0.21, 0.21]) {
    for (const sy of [0.64, 1.98]) {
      const sc = createHexScrewMesh(0.018, 0.014, materials.brushedSteel, materials.seamDark);
      sc.rotation.x = Math.PI / 2;
      sc.position.set(sx, sy, -0.92);
      armGroup.add(sc);
    }
  }

  // Removable Left & Right Arm Side Inspection Covers (slide outward in stage 4 to reveal gears!)
  const makeArmCover = (side: -1 | 1): THREE.Group => {
    const cover = new THREE.Group();
    const plate = new THREE.Mesh(
      new THREE.CylinderGeometry(0.26, 0.27, 0.042, 36),
      materials.powderCharcoal
    );
    plate.rotation.z = Math.PI / 2;
    cover.add(plate);

    const trimRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.255, 0.012, 12, 36),
      materials.brushedSteel
    );
    trimRing.rotation.y = Math.PI / 2;
    trimRing.position.x = side * 0.018;
    cover.add(trimRing);

    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      const sc = createHexScrewMesh(0.014, 0.01, materials.brushedSteel, materials.seamDark);
      sc.rotation.z = -side * (Math.PI / 2);
      sc.position.set(side * 0.021, Math.sin(a) * 0.205, Math.cos(a) * 0.205);
      cover.add(sc);
    }

    cover.position.set(side * 0.315, 0.96, -1.14);
    root.add(cover);
    return cover;
  };

  const armLeftCover = makeArmCover(-1);
  const armRightCover = makeArmCover(1);

  registerComponent(
    {
      id: 'arm',
      name: 'Curved Stand Arm',
      category: 'exterior',
      minExplodeToLabel: 0,
      spec: 'Powder-coated C-Frame · Dovetail',
      description:
        'Rigid powder-coated structural spine carrying the dovetail focus rail, focusing gearbox, nosepiece mount, and optical head.',
    },
    armGroup,
    new THREE.Vector3(-0.36, 1.85, -1.52)
  );

  // =========================================================================
  // 4. RACK-AND-PINION FOCUSING MECHANISM & COAXIAL FOCUS KNOBS
  // =========================================================================
  const focusShaftGroup = new THREE.Group();
  focusShaftGroup.position.set(0, 0.96, -1.14);
  root.add(focusShaftGroup);

  // Main through-shaft (stainless steel)
  const mainShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.044, 0.88, 24),
    materials.brushedSteel
  );
  mainShaft.rotation.z = Math.PI / 2;
  focusShaftGroup.add(mainShaft);

  // Bronze bearings flanking the shaft
  for (const bx of [-0.24, 0.24]) {
    const bushing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.072, 0.072, 0.045, 24),
      materials.bronzeDetent
    );
    bushing.rotation.z = Math.PI / 2;
    bushing.position.x = bx;
    focusShaftGroup.add(bushing);
  }

  // Primary brass coarse pinion gear meshing with the vertical stage rack!
  // Gear axis is X (geometry default is Z, so rotateY(PI/2))
  const coarsePinionGear = new THREE.Mesh(
    createSpurGearGeometry(0.135, 18, 0.13, 0.045),
    materials.brass
  );
  coarsePinionGear.rotation.y = Math.PI / 2;
  focusShaftGroup.add(coarsePinionGear);

  // Secondary brass fine-focus reduction gears flanking the main pinion
  const fineGearLeft = new THREE.Mesh(
    createSpurGearGeometry(0.095, 24, 0.042, 0.025),
    materials.brass
  );
  fineGearLeft.rotation.y = Math.PI / 2;
  fineGearLeft.position.set(-0.15, -0.145, -0.13);
  focusShaftGroup.add(fineGearLeft);

  const fineGearRight = new THREE.Mesh(
    createSpurGearGeometry(0.095, 24, 0.042, 0.025),
    materials.brass
  );
  fineGearRight.rotation.y = Math.PI / 2;
  fineGearRight.position.set(0.15, -0.145, -0.13);
  focusShaftGroup.add(fineGearRight);

  // Drive pinion coupled to fine gears on main shaft
  for (const fx of [-0.15, 0.15]) {
    const driveGear = new THREE.Mesh(
      createSpurGearGeometry(0.072, 14, 0.042, 0.044),
      materials.brass
    );
    driveGear.rotation.y = Math.PI / 2;
    driveGear.position.set(fx, 0, 0);
    coarsePinionGear.add(driveGear);
  }

  // Layshaft pin holding the fine reduction gears
  const layShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.024, 0.024, 0.44, 18),
    materials.chrome
  );
  layShaft.rotation.z = Math.PI / 2;
  layShaft.position.set(0, -0.145, -0.13);
  focusShaftGroup.add(layShaft);

  registerComponent(
    {
      id: 'rackAndPinion',
      name: 'Rack-and-Pinion Focus Drive',
      category: 'internal',
      minExplodeToLabel: 0.56,
      spec: 'Machined Brass · 2 µm / div',
      description:
        'Precision brass spur pinion and fine-reduction gear train meshing with the vertical toothed focusing rack.',
    },
    focusShaftGroup,
    new THREE.Vector3(0, -0.26, -0.16)
  );

  // Coaxial Coarse & Fine Focus Knobs (Left & Right sides)
  const makeCoarseKnob = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(side * 0.44, 0.96, -1.14);

    // Torque tension ring (inner collar)
    const tensionRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.19, 0.21, 0.052, 36),
      materials.anodizedDark
    );
    tensionRing.rotation.z = Math.PI / 2;
    tensionRing.position.x = -side * 0.075;
    g.add(tensionRing);

    // Main coarse wheel housing
    const wheel = new THREE.Mesh(
      new THREE.CylinderGeometry(0.225, 0.225, 0.115, 44),
      materials.powderCharcoal
    );
    wheel.rotation.z = Math.PI / 2;
    g.add(wheel);

    // Tactile ribbed black rubber outer focus grip band
    const rubberBand = new THREE.Mesh(
      new THREE.CylinderGeometry(0.233, 0.233, 0.092, 48, 1, true),
      materials.rubberGrip
    );
    rubberBand.rotation.z = Math.PI / 2;
    g.add(rubberBand);

    // Brushed chrome chamfer bevel on outer rim
    const trim = new THREE.Mesh(
      new THREE.TorusGeometry(0.218, 0.011, 12, 40),
      materials.chrome
    );
    trim.rotation.y = Math.PI / 2;
    trim.position.x = side * 0.056;
    g.add(trim);

    root.add(g);
    return g;
  };

  const makeFineKnob = (side: -1 | 1): THREE.Group => {
    const g = new THREE.Group();
    g.position.set(side * 0.575, 0.96, -1.14);

    // Printed micrometer graduation collar (0..200 µm)
    const scaleDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.142, 0.146, 0.056, 40, 1, true),
      materials.micrometerRing
    );
    scaleDrum.rotation.z = Math.PI / 2;
    scaleDrum.position.x = -side * 0.032;
    g.add(scaleDrum);

    // Knurled chrome ring
    const knurlRing = new THREE.Mesh(
      new THREE.CylinderGeometry(0.138, 0.138, 0.048, 40),
      materials.knurledChrome
    );
    knurlRing.rotation.z = Math.PI / 2;
    knurlRing.position.x = side * 0.012;
    g.add(knurlRing);

    // Tactile ribbed rubber fingertip cap
    const rubberTip = new THREE.Mesh(
      new THREE.CylinderGeometry(0.125, 0.132, 0.052, 36),
      materials.rubberGrip
    );
    rubberTip.rotation.z = Math.PI / 2;
    rubberTip.position.x = side * 0.048;
    g.add(rubberTip);

    // Recessed center cap badge
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.088, 0.088, 0.012, 28),
      materials.anodizedDark
    );
    cap.rotation.z = Math.PI / 2;
    cap.position.x = side * 0.072;
    g.add(cap);

    root.add(g);
    return g;
  };

  const coarseKnobLeft = makeCoarseKnob(-1);
  const coarseKnobRight = makeCoarseKnob(1);
  const fineKnobLeft = makeFineKnob(-1);
  const fineKnobRight = makeFineKnob(1);

  registerComponent(
    {
      id: 'coarseFocus',
      name: 'Coaxial Coarse Focus',
      category: 'exterior',
      minExplodeToLabel: 0,
      spec: 'Rubber Grip · 37 mm / rev',
      description:
        'Ribbed elastomer coarse focusing drum driving the rack-and-pinion carriage for rapid focus acquisition.',
      interactHint: 'Drag up/down to focus · Hold Shift for fine precision',
    },
    coarseKnobRight,
    new THREE.Vector3(0.08, 0.28, 0.04),
    'coarseFocus'
  );
  tagTree(coarseKnobLeft, 'coarseFocus', 'coarseFocus');

  registerComponent(
    {
      id: 'fineFocus',
      name: 'Coaxial Fine Focus',
      category: 'exterior',
      minExplodeToLabel: 0,
      spec: '0–200 µm Scale · Knurled',
      description:
        'Concentric micrometer-graduated fine focus knob with planetary reduction for critical 40× and 100× depth of field.',
      interactHint: 'Drag up/down for precision micron focus',
    },
    fineKnobRight,
    new THREE.Vector3(0.18, -0.22, 0.08),
    'fineFocus'
  );
  tagTree(fineKnobLeft, 'fineFocus', 'fineFocus');

  // =========================================================================
  // 5. VERTICAL FOCUS CARRIAGE, BRASS RACK, MECHANICAL STAGE & GLASS SLIDE
  // =========================================================================
  const focusCarriageGroup = new THREE.Group();
  focusCarriageGroup.name = 'FocusCarriage';
  root.add(focusCarriageGroup);

  // Dovetail slider block riding the arm's front guideway
  const carriageBlock = new THREE.Mesh(
    new THREE.BoxGeometry(0.36, 0.72, 0.12),
    materials.powderCharcoal
  );
  carriageBlock.position.set(0, 1.24, -0.84);
  focusCarriageGroup.add(carriageBlock);

  // Brass toothed vertical focusing rack (mounted behind carriage, teeth facing -Z into pinion!)
  const focusRackMesh = new THREE.Mesh(
    createToothedRackGeometry(0.92, 0.11, 0.042, 0.038, 18),
    materials.brass
  );
  focusRackMesh.position.set(0, 1.12, -0.94);
  focusCarriageGroup.add(focusRackMesh);

  // Cantilevered stage support arms extending forward from carriage under the stage
  for (const sx of [-0.36, 0.36]) {
    const strut = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.09, 0.76),
      materials.powderCharcoal
    );
    strut.position.set(sx, 1.44, -0.44);
    focusCarriageGroup.add(strut);
  }
  const crossBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.09, 0.14),
    materials.powderCharcoal
  );
  crossBar.position.set(0, 1.44, -0.74);
  focusCarriageGroup.add(crossBar);

  // Mechanical Stage Assembly (withdraws cleanly +Z during teardown stage 3!)
  const stageAssembly = new THREE.Group();
  stageAssembly.name = 'MechanicalStage';
  stageAssembly.position.set(0, 1.54, 0);
  focusCarriageGroup.add(stageAssembly);

  // Black ceramic-coated anodized stage plate (1.42 x 1.28) with circular aperture centered at (0, 0, 0)!
  // Note: plate centered at Z = -0.06 so holeOffsetZ = +0.06 puts the hole at EXACTLY Z = 0!
  const stagePlateGeo = createRoundedPlateWithHole(1.42, 1.28, 0.068, 0.09, 0.225, 0, 0.06);
  const stagePlateMesh = new THREE.Mesh(stagePlateGeo, materials.blackStage);
  stagePlateMesh.position.set(0, 0, -0.06);
  stageAssembly.add(stagePlateMesh);

  // Subtle brushed aluminum inner aperture bevel ring
  const apertureRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.228, 0.008, 12, 40),
    materials.brushedSteel
  );
  apertureRing.rotation.x = Math.PI / 2;
  apertureRing.position.set(0, 0.036, 0);
  stageAssembly.add(apertureRing);

  // Printed X-axis vernier ruler strip along rear stage margin
  const scaleXMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.02, 0.012, 0.115),
    materials.stageScaleX
  );
  scaleXMesh.position.set(-0.08, 0.04, -0.58);
  stageAssembly.add(scaleXMesh);

  // Printed Y-axis vernier ruler strip along right stage edge
  const scaleYMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.115, 0.012, 0.96),
    materials.stageScaleY
  );
  scaleYMesh.position.set(0.61, 0.04, -0.04);
  stageAssembly.add(scaleYMesh);

  // Four corner recessed hex screws on the stage deck
  for (const sx of [-0.62, 0.48]) {
    for (const sz of [-0.61, 0.49]) {
      const sc = createHexScrewMesh(0.016, 0.01, materials.brushedSteel, materials.seamDark);
      sc.position.set(sx, 0.035, sz);
      stageAssembly.add(sc);
    }
  }

  // Hanging Coaxial X/Y Stage Translation Knobs beneath right-front of stage
  const stageKnobsGroup = new THREE.Group();
  stageKnobsGroup.position.set(0.62, -0.04, 0.36);
  stageAssembly.add(stageKnobsGroup);

  const stageDropRod = new THREE.Mesh(
    new THREE.CylinderGeometry(0.034, 0.034, 0.34, 24),
    materials.chrome
  );
  stageDropRod.position.y = -0.17;
  stageKnobsGroup.add(stageDropRod);

  const stageKnobY = new THREE.Mesh(
    new THREE.CylinderGeometry(0.088, 0.092, 0.11, 32),
    materials.knurledDark
  );
  stageKnobY.position.y = -0.19;
  stageKnobsGroup.add(stageKnobY);

  const stageKnobX = new THREE.Mesh(
    new THREE.CylinderGeometry(0.068, 0.072, 0.115, 32),
    materials.knurledDark
  );
  stageKnobX.position.y = -0.32;
  stageKnobsGroup.add(stageKnobX);

  const stageKnobCap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.056, 0.016, 24),
    materials.chrome
  );
  stageKnobCap.position.y = -0.38;
  stageKnobsGroup.add(stageKnobCap);

  // Moving X/Y Specimen Carriage Cradle + Spring-Loaded Curved Slide Clips
  const specimenCarriageGroup = new THREE.Group();
  specimenCarriageGroup.position.set(0, 0.042, 0);
  stageAssembly.add(specimenCarriageGroup);

  // Rear precision guide bar riding across stage X
  const cradleBackRail = new THREE.Mesh(
    new THREE.BoxGeometry(1.06, 0.024, 0.052),
    materials.brushedSteel
  );
  cradleBackRail.position.set(-0.04, 0.012, -0.22);
  specimenCarriageGroup.add(cradleBackRail);

  // Vernier reading pointer tab over X scale
  const xPointer = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.018, 0.28),
    materials.anodizedDark
  );
  xPointer.position.set(-0.04, 0.012, -0.38);
  specimenCarriageGroup.add(xPointer);

  // Left fixed stop-bracket cradling the slide
  const cradleLeftStop = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.022, 0.31),
    materials.brushedSteel
  );
  cradleLeftStop.position.set(-0.445, 0.011, -0.02);
  specimenCarriageGroup.add(cradleLeftStop);

  // Spring-loaded curved steel slide clips (pivot cleanly open during teardown stage 2!)
  const makeSlideClip = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.34, 0.024, -0.21);

    // Pivot stud
    const stud = new THREE.Mesh(
      new THREE.CylinderGeometry(0.022, 0.022, 0.026, 18),
      materials.chrome
    );
    pivot.add(stud);

    // Spring-steel curved holding finger extending forward over slide edge
    const clipCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.01, 0),
      new THREE.Vector3(-side * 0.02, 0.028, 0.08),
      new THREE.Vector3(-side * 0.04, 0.018, 0.16),
      new THREE.Vector3(-side * 0.055, 0.011, 0.23),
      new THREE.Vector3(-side * 0.06, 0.022, 0.27),
    ]);
    const clipFinger = new THREE.Mesh(
      new THREE.TubeGeometry(clipCurve, 24, 0.0085, 8, false),
      materials.brushedSteel
    );
    pivot.add(clipFinger);

    // Knurled finger lever tab at rear of clip
    const lever = new THREE.Mesh(
      new THREE.BoxGeometry(0.036, 0.014, 0.085),
      materials.chrome
    );
    lever.position.set(side * 0.025, 0.012, -0.042);
    pivot.add(lever);

    specimenCarriageGroup.add(pivot);
    return pivot;
  };

  const slideClipLeft = makeSlideClip(-1);
  const slideClipRight = makeSlideClip(1);

  registerComponent(
    {
      id: 'stage',
      name: 'Mechanical X-Y Stage',
      category: 'exterior',
      minExplodeToLabel: 0,
      spec: 'Hard-Anodized · Vernier 0.1 mm',
      description:
        'Ceramic-black stage deck with etched X/Y vernier scales, spring-loaded slide clips, and hanging coaxial translation knobs.',
      interactHint: 'Drag stage horizontally to scan the specimen slide',
    },
    stageAssembly,
    new THREE.Vector3(0.76, 0.08, 0.24),
    'stage'
  );

  // =========================================================================
  // 6. GLASS MICROSCOPE SLIDE + COVERSLIP + LIVE SPECIMEN PATCH
  // Parented to focusCarriageGroup (parallel to stageAssembly) so Stage 2 lifts
  // the slide cleanly independent of Stage 3 stage withdrawal!
  // =========================================================================
  const slideGroup = new THREE.Group();
  slideGroup.name = 'GlassSlide';
  // Seated flush on stage surface (stage Y=1.54 + carriage 0.042 + 0.011 = 1.593)
  slideGroup.position.set(0, 1.593, 0);
  focusCarriageGroup.add(slideGroup);

  const slideBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.015, 0.275),
    materials.slideGlass
  );
  slideGroup.add(slideBase);

  // Subtle green soda-lime bevel edge highlight strip
  const slideEdge = new THREE.Mesh(
    new THREE.BoxGeometry(0.844, 0.012, 0.279),
    new THREE.MeshBasicMaterial({
      color: '#9ee8cf',
      transparent: true,
      opacity: 0.16,
      wireframe: false,
    })
  );
  slideGroup.add(slideEdge);

  // Frosted specimen paper label on left end of slide (updates live with specimen!)
  const labelPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.225, 0.258),
    materials.slideLabel
  );
  labelPlate.rotation.x = -Math.PI / 2;
  labelPlate.position.set(-0.29, 0.0085, 0);
  slideGroup.add(labelPlate);

  // Dynamic stained specimen patch directly on optical axis (X = 0, Z = 0)
  const specimenPatch = new THREE.Mesh(
    new THREE.PlaneGeometry(0.21, 0.21),
    materials.slideSpecimen
  );
  specimenPatch.rotation.x = -Math.PI / 2;
  specimenPatch.position.set(0, 0.0086, 0);
  slideGroup.add(specimenPatch);

  // Thin square glass coverslip over specimen patch
  const coverslip = new THREE.Mesh(
    new THREE.BoxGeometry(0.23, 0.004, 0.23),
    materials.slideGlass
  );
  coverslip.position.set(0, 0.0108, 0);
  slideGroup.add(coverslip);

  registerComponent(
    {
      id: 'slide',
      name: 'Prepared Glass Slide',
      category: 'exterior',
      minExplodeToLabel: 0,
      spec: '75 × 25 mm · 0.17 mm Coverslip',
      description:
        'Beveled soda-lime slide with frosted specimen label and coverslip mount. Updates dynamically when switching specimens.',
      interactHint: 'Drag to pan specimen across the optical axis',
    },
    slideGroup,
    new THREE.Vector3(-0.34, 0.12, 0.14),
    'stage'
  );

  // =========================================================================
  // 7. ABBE CONDENSER & EIGHT-BLADE IRIS DIAPHRAGM
  // =========================================================================
  const condenserAssembly = new THREE.Group();
  condenserAssembly.name = 'AbbeCondenserAssembly';
  condenserAssembly.position.set(0, 1.24, 0);
  focusCarriageGroup.add(condenserAssembly);

  // Condenser mounting ring carrier arm
  const condenserOuterGroup = new THREE.Group();
  condenserAssembly.add(condenserOuterGroup);

  const condCylinder = new THREE.Mesh(
    new THREE.CylinderGeometry(0.235, 0.248, 0.28, 40, 1, true),
    materials.anodizedDark
  );
  condCylinder.position.y = 0.02;
  condenserOuterGroup.add(condCylinder);

  const condTopRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.215, 0.022, 14, 40),
    materials.anodizedDark
  );
  condTopRim.rotation.x = Math.PI / 2;
  condTopRim.position.y = 0.155;
  condenserOuterGroup.add(condTopRim);

  const condBottomRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.235, 0.02, 14, 40),
    materials.knurledDark
  );
  condBottomRim.rotation.x = Math.PI / 2;
  condBottomRim.position.y = -0.115;
  condenserOuterGroup.add(condBottomRim);

  // Twin brass/chrome condenser centering thumbscrews
  for (const ang of [-Math.PI * 0.26, Math.PI * 0.26]) {
    const thumb = new THREE.Group();
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016, 0.016, 0.13, 16),
      materials.brushedSteel
    );
    shaft.rotation.x = Math.PI / 2;
    shaft.position.z = 0.065;
    thumb.add(shaft);

    const head = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036, 0.036, 0.048, 22),
      materials.knurledChrome
    );
    head.rotation.x = Math.PI / 2;
    head.position.z = 0.13;
    thumb.add(head);

    thumb.position.set(Math.sin(ang) * 0.235, 0.06, Math.cos(ang) * 0.235);
    thumb.rotation.y = ang;
    condenserOuterGroup.add(thumb);
  }

  // Condenser Internal Lens Doublet (emerge in stage 5!)
  const condenserUpperLens = new THREE.Group();
  condenserUpperLens.position.set(0, 0.125, 0);
  condenserAssembly.add(condenserUpperLens);

  const upperLensBrass = new THREE.Mesh(
    new THREE.TorusGeometry(0.158, 0.014, 12, 36),
    materials.brass
  );
  upperLensBrass.rotation.x = Math.PI / 2;
  condenserUpperLens.add(upperLensBrass);

  const upperLensGlass = new THREE.Mesh(
    createOpticalLensGeometry(0.152, 0.022, 0.072, 0.004, 40),
    materials.opticalGlassGreen
  );
  condenserUpperLens.add(upperLensGlass);

  const condenserLowerLens = new THREE.Group();
  condenserLowerLens.position.set(0, -0.02, 0);
  condenserAssembly.add(condenserLowerLens);

  const lowerLensBrass = new THREE.Mesh(
    new THREE.TorusGeometry(0.205, 0.014, 12, 36),
    materials.brass
  );
  lowerLensBrass.rotation.x = Math.PI / 2;
  condenserLowerLens.add(lowerLensBrass);

  const lowerLensGlass = new THREE.Mesh(
    createOpticalLensGeometry(0.198, 0.028, 0.048, 0.036, 40),
    materials.opticalGlassViolet
  );
  condenserLowerLens.add(lowerLensGlass);

  registerComponent(
    {
      id: 'condenser',
      name: 'Abbe Condenser (NA 1.25)',
      category: 'exterior',
      minExplodeToLabel: 0,
      spec: '2-Element NA 1.25 · Centerable',
      description:
        'Sub-stage Abbe optical condenser doublet focusing a crisp cone of light onto the specimen plane.',
    },
    condenserOuterGroup,
    new THREE.Vector3(-0.34, 0.04, 0.14)
  );

  // Eight-Blade Iris Diaphragm Assembly
  const irisAssembly = new THREE.Group();
  irisAssembly.name = 'IrisDiaphragm';
  irisAssembly.position.set(0, -0.145, 0);
  condenserAssembly.add(irisAssembly);

  const irisHousingRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.228, 0.022, 14, 44),
    materials.brass
  );
  irisHousingRing.rotation.x = Math.PI / 2;
  irisAssembly.add(irisHousingRing);

  const irisTopCap = new THREE.Mesh(
    new THREE.RingGeometry(0.195, 0.242, 44),
    materials.anodizedDark
  );
  irisTopCap.rotation.x = -Math.PI / 2;
  irisTopCap.position.y = 0.02;
  irisAssembly.add(irisTopCap);

  // 8 overlapping blued-steel crescent blades arranged on precision pivot pins
  const irisBlades: THREE.Group[] = [];
  const bladeGeo = createIrisBladeGeometry(0.185, 0.13, 0.0045);
  const pinGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.024, 10);
  const pivotRadius = 0.195;

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const pivot = new THREE.Group();
    pivot.position.set(Math.cos(ang) * pivotRadius, (i % 2) * 0.0038 - 0.002, Math.sin(ang) * pivotRadius);
    // Base azimuth aligning each crescent tangent around the ring
    pivot.userData.baseAngle = -ang + Math.PI * 0.56;
    pivot.rotation.y = pivot.userData.baseAngle;

    const blade = new THREE.Mesh(bladeGeo, materials.bluedIrisBlade);
    pivot.add(blade);

    const pin = new THREE.Mesh(pinGeo, materials.brass);
    pivot.add(pin);

    irisAssembly.add(pivot);
    irisBlades.push(pivot);
  }

  // Draggable protruding knurled iris aperture lever
  const irisLeverGroup = new THREE.Group();
  irisAssembly.add(irisLeverGroup);

  const leverArm = new THREE.Mesh(
    new THREE.CylinderGeometry(0.012, 0.014, 0.22, 14),
    materials.chrome
  );
  leverArm.rotation.x = Math.PI / 2;
  leverArm.position.set(0, 0, 0.31);
  irisLeverGroup.add(leverArm);

  const leverTip = new THREE.Mesh(
    new THREE.CylinderGeometry(0.032, 0.028, 0.056, 20),
    materials.knurledDark
  );
  leverTip.rotation.x = Math.PI / 2;
  leverTip.position.set(0, 0, 0.42);
  irisLeverGroup.add(leverTip);

  // Invisible generous hit capsule around lever tip for effortless dragging
  const leverHit = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 12, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  leverHit.position.set(0, 0, 0.41);
  irisLeverGroup.add(leverHit);

  registerComponent(
    {
      id: 'iris',
      name: 'Eight-Blade Iris Diaphragm',
      category: 'internal',
      minExplodeToLabel: 0,
      spec: '8 Blued-Steel Blades · NA 0.12–1.0',
      description:
        'Overlapping precision steel iris blades regulating illumination cone angle, brightness, contrast, and depth of field.',
      interactHint: 'Drag iris lever left/right to open or close aperture',
    },
    irisAssembly,
    new THREE.Vector3(0.32, -0.05, 0.32),
    'irisLever'
  );

  // =========================================================================
  // 8. FOUR-POSITION ROTATING OBJECTIVE TURRET + DETENT BALL & SPRING
  // =========================================================================
  const turretMasterGroup = new THREE.Group();
  turretMasterGroup.name = 'TurretMaster';
  turretMasterGroup.position.set(0, TURRET_HUB_Y, TURRET_HUB_Z);
  root.add(turretMasterGroup);

  const turretTiltFrame = new THREE.Group();
  turretTiltFrame.rotation.x = TURRET_TILT_RAD;
  turretMasterGroup.add(turretTiltFrame);

  // Fixed upper mounting flange + detent ball & spring housing
  const detentUpperFlange = new THREE.Group();
  detentUpperFlange.position.set(0, 0.085, 0);
  turretTiltFrame.add(detentUpperFlange);

  const upperFlangeDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(0.34, 0.36, 0.065, 44),
    materials.powderCharcoal
  );
  detentUpperFlange.add(upperFlangeDisc);

  // Center hardened spindle post
  const spindle = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.056, 0.24, 24),
    materials.chrome
  );
  spindle.position.y = -0.11;
  detentUpperFlange.add(spindle);

  // Brass radial detent bore sleeve on the fixed flange (+Z local)
  const detentBore = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.044, 0.14, 20),
    materials.brass
  );
  detentBore.rotation.x = Math.PI / 2;
  detentBore.position.set(0, -0.065, 0.275);
  detentUpperFlange.add(detentBore);

  // Turret Detent Ball (polished hardened steel)
  const detentBallGroup = new THREE.Group();
  detentBallGroup.position.set(0, -0.065, 0.215);
  detentUpperFlange.add(detentBallGroup);

  const detentBallMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.032, 24, 24),
    materials.chrome
  );
  detentBallGroup.add(detentBallMesh);

  // Turret Detent Helical Spring (sits right behind the ball inside/protruding from bore)
  const detentSpringGroup = new THREE.Group();
  detentSpringGroup.position.set(0, -0.065, 0.295);
  detentUpperFlange.add(detentSpringGroup);

  const detentSpringMesh = new THREE.Mesh(
    createHelicalSpringGeometry(0.025, 0.0055, 0.11, 7.5, 96),
    materials.brushedSteel
  );
  detentSpringMesh.rotation.x = Math.PI / 2;
  detentSpringGroup.add(detentSpringMesh);

  const detentCapScrew = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.024, 18),
    materials.brass
  );
  detentCapScrew.rotation.x = Math.PI / 2;
  detentCapScrew.position.z = 0.068;
  detentSpringGroup.add(detentCapScrew);

  registerComponent(
    {
      id: 'turretDetent',
      name: 'Turret Detent Ball & Spring',
      category: 'internal',
      minExplodeToLabel: 0.45,
      spec: 'Steel Ball · 90° V-Groove Bronze',
      description:
        'Spring-loaded steel ball bearing engaging 90-degree V-notches on a bronze index plate for repeatable objective alignment.',
    },
    detentBallGroup,
    new THREE.Vector3(0.18, 0.02, 0.12)
  );

  // Lower rotating carrier (translates forward+down cleanly on teardown to unveil detent!)
  const turretLowerCarrier = new THREE.Group();
  turretTiltFrame.add(turretLowerCarrier);

  const turretSpinGroup = new THREE.Group();
  turretSpinGroup.name = 'TurretSpin';
  turretLowerCarrier.add(turretSpinGroup);

  // Notched bronze 4-position detent index disc rotating with turret!
  const detentDiscMesh = new THREE.Mesh(
    createDetentDiscGeometry(0.21, 0.036, 0.026, 0.06),
    materials.bronzeDetent
  );
  detentDiscMesh.position.y = 0.02;
  turretSpinGroup.add(detentDiscMesh);

  // Main stepped nosepiece body
  const turretDrum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.39, 0.425, 0.095, 56),
    materials.anodizedDark
  );
  turretDrum.position.y = -0.04;
  turretSpinGroup.add(turretDrum);

  // Tactile knurled outer grip ring around the revolving nosepiece
  const turretKnurl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.432, 0.432, 0.062, 64, 1, true),
    materials.knurledDark
  );
  turretKnurl.position.y = -0.042;
  turretSpinGroup.add(turretKnurl);

  // Chrome chamfer accent ring
  const turretAccentRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.41, 0.01, 12, 56),
    materials.chrome
  );
  turretAccentRing.rotation.x = Math.PI / 2;
  turretAccentRing.position.y = -0.088;
  turretSpinGroup.add(turretAccentRing);

  // Lower sloped turret dish
  const turretDish = new THREE.Mesh(
    new THREE.CylinderGeometry(0.39, 0.25, 0.075, 48),
    materials.powderCharcoal
  );
  turretDish.position.y = -0.115;
  turretSpinGroup.add(turretDish);

  // Build all 4 Objectives (4x, 10x, 40x, 100x) spaced at exact 90° intervals!
  const objectives: ObjectiveRig[] = [];

  for (const spec of OBJECTIVES) {
    const socketPivot = new THREE.Group();
    socketPivot.rotation.y = spec.index * (Math.PI / 2);
    turretSpinGroup.add(socketPivot);

    // CRITICAL ALIGNMENT:
    // Placed at (0, 0, TURRET_PORT_RADIUS) with rotation.x = -TURRET_TILT_RAD
    // When turretSpinGroup.rotation.y === -spec.index * PI/2,
    // World position of socketMount = (0, OBJECTIVE_MOUNT_Y, 0), axis = EXACT (0, -1, 0)!
    const socketMount = new THREE.Group();
    socketMount.position.set(0, 0, TURRET_PORT_RADIUS);
    socketMount.rotation.x = -TURRET_TILT_RAD;
    socketPivot.add(socketMount);

    // Threaded socket boss collar on nosepiece
    const socketBoss = new THREE.Mesh(
      new THREE.CylinderGeometry(0.116, 0.112, 0.045, 32),
      materials.anodizedDark
    );
    socketBoss.position.y = 0.01;
    socketMount.add(socketBoss);

    const unitGroup = new THREE.Group();
    socketMount.add(unitGroup);

    // Outer chrome barrel group
    const barrelGroup = new THREE.Group();
    unitGroup.add(barrelGroup);

    const len = spec.barrelLength;
    const bodyRadius = 0.102;
    const upperCollarH = 0.055;
    const noseH = len * 0.26;
    const mainH = Math.max(0.14, len - upperCollarH - noseH);

    // RMS brass mounting thread shoulder (visible when objective unscrews!)
    const rmsThread = new THREE.Mesh(
      new THREE.CylinderGeometry(0.082, 0.082, 0.042, 28),
      materials.brass
    );
    rmsThread.position.y = 0.016;
    barrelGroup.add(rmsThread);

    // Upper knurled chrome grip collar
    const objKnurl = new THREE.Mesh(
      new THREE.CylinderGeometry(bodyRadius * 1.04, bodyRadius * 1.04, upperCollarH, 36),
      materials.knurledChrome
    );
    objKnurl.position.y = -upperCollarH * 0.5;
    barrelGroup.add(objKnurl);

    // Main printed chrome barrel cylinder with DIN magnification color band & technical markings
    const mainBarrel = new THREE.Mesh(
      new THREE.CylinderGeometry(bodyRadius, bodyRadius * 0.99, mainH, 40, 1, true),
      materials.objectiveBarrels[spec.index]
    );
    mainBarrel.position.y = -upperCollarH - mainH * 0.5;
    barrelGroup.add(mainBarrel);

    // Chrome taper transition + chamfered nose cone
    const noseCone = new THREE.Mesh(
      new THREE.CylinderGeometry(bodyRadius * 0.98, spec.noseRadius, noseH, 36, 1, true),
      materials.chrome
    );
    noseCone.position.y = -upperCollarH - mainH - noseH * 0.5;
    barrelGroup.add(noseCone);

    // Black optical baffle end rim
    const noseEndRing = new THREE.Mesh(
      new THREE.RingGeometry(spec.noseRadius * 0.52, spec.noseRadius, 32),
      materials.anodizedDark
    );
    noseEndRing.rotation.x = Math.PI / 2;
    noseEndRing.position.y = -len;
    barrelGroup.add(noseEndRing);

    // Internal Optical Lens Group (brass optical cell + 3 coated glass doublets — revealed in stage 5!)
    const internalGroup = new THREE.Group();
    unitGroup.add(internalGroup);

    const lensElements: THREE.Object3D[] = [];
    const lensConfigs = [
      { y: -len + 0.018, r: spec.noseRadius * 0.58, edge: 0.016, top: 0.016, bot: 0.012, mat: materials.opticalGlassViolet },
      { y: -upperCollarH - mainH * 0.58, r: bodyRadius * 0.68, edge: 0.022, top: 0.022, bot: 0.018, mat: materials.opticalGlassGreen },
      { y: -upperCollarH - mainH * 0.16, r: bodyRadius * 0.72, edge: 0.024, top: 0.018, bot: 0.02, mat: materials.opticalGlassViolet },
    ];

    for (const lc of lensConfigs) {
      const elemGroup = new THREE.Group();
      elemGroup.position.y = lc.y;

      const spacer = new THREE.Mesh(
        new THREE.TorusGeometry(lc.r + 0.008, 0.0085, 10, 32),
        materials.brass
      );
      spacer.rotation.x = Math.PI / 2;
      elemGroup.add(spacer);

      const glass = new THREE.Mesh(
        createOpticalLensGeometry(lc.r, lc.edge, lc.top, lc.bot, 32),
        lc.mat
      );
      elemGroup.add(glass);

      internalGroup.add(elemGroup);
      lensElements.push(elemGroup);
    }

    objectives.push({
      index: spec.index,
      socketPivot,
      socketMount,
      unitGroup,
      barrelGroup,
      internalGroup,
      lensElements,
    });
  }

  registerComponent(
    {
      id: 'turret',
      name: '4-Position Objective Turret',
      category: 'exterior',
      minExplodeToLabel: 0,
      spec: '4× / 10× / 40× / 100× Plan',
      description:
        'Quadruple revolving nosepiece with knurled grip, 90° click detents, DIN color-coded chrome barrels, and multi-element internal lens groups.',
      interactHint: 'Drag turret left/right to rotate objectives into the optical axis',
    },
    turretSpinGroup,
    new THREE.Vector3(0.46, -0.06, 0.2),
    'turret'
  );

  // Label anchor for internal objective lens elements (visible when exploded)
  registerComponent(
    {
      id: 'objectiveLenses',
      name: 'Internal Objective Lens Groups',
      category: 'internal',
      minExplodeToLabel: 0.72,
      spec: 'Plan Achromat · Multi-AR Coated',
      description:
        'Stacked cemented doublets and brass spacer cells corrected for chromatic aberration and flat-field infinity imaging.',
    },
    objectives[0].internalGroup,
    new THREE.Vector3(0.24, -0.32, 0.14),
    'turret'
  );

  // =========================================================================
  // 9. INFINITY TUBE LENS DOUBLET (REVEALED BETWEEN ARM & HEAD)
  // =========================================================================
  const tubeLensGroup = new THREE.Group();
  tubeLensGroup.position.set(0, 2.58, 0);
  root.add(tubeLensGroup);

  const tubeLensCell = new THREE.Mesh(
    new THREE.CylinderGeometry(0.188, 0.188, 0.068, 36, 1, true),
    materials.brass
  );
  tubeLensGroup.add(tubeLensCell);

  const tubeLensRim = new THREE.Mesh(
    new THREE.TorusGeometry(0.188, 0.012, 12, 36),
    materials.brass
  );
  tubeLensRim.rotation.x = Math.PI / 2;
  tubeLensRim.position.y = 0.032;
  tubeLensGroup.add(tubeLensRim);

  const tubeLensGlass = new THREE.Mesh(
    createOpticalLensGeometry(0.176, 0.036, 0.032, 0.024, 40),
    materials.opticalGlassGreen
  );
  tubeLensGroup.add(tubeLensGlass);

  registerComponent(
    {
      id: 'tubeLens',
      name: 'Infinity Tube Lens Doublet',
      category: 'internal',
      minExplodeToLabel: 0.65,
      spec: 'f = 180 mm · Cemented Doublet',
      description:
        'Precision achromatic tube lens converging parallel infinity-corrected rays from the objective onto the eyepiece intermediate plane.',
    },
    tubeLensGroup,
    new THREE.Vector3(-0.34, 0.02, 0.08)
  );

  // =========================================================================
  // 10. BINOCULAR HEAD, INTERNAL PRISMS & DUAL EYEPIECES WITH DIOPTER RING
  // =========================================================================
  const headAssembly = new THREE.Group();
  headAssembly.name = 'BinocularHead';
  headAssembly.position.set(0, 2.68, 0);
  root.add(headAssembly);

  // Lower optical bench chassis + dovetail rotation collar
  const headBaseGroup = new THREE.Group();
  headAssembly.add(headBaseGroup);

  const dovetailRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.275, 0.275, 0.08, 40),
    materials.anodizedDark
  );
  dovetailRing.position.y = 0.04;
  headBaseGroup.add(dovetailRing);

  // Head lock thumbscrew on right side
  const headThumbShaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.018, 0.018, 0.14, 16),
    materials.chrome
  );
  headThumbShaft.rotation.z = Math.PI / 2;
  headThumbShaft.position.set(0.32, 0.04, 0);
  headBaseGroup.add(headThumbShaft);

  const headThumbKnob = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.044, 0.052, 24),
    materials.knurledChrome
  );
  headThumbKnob.rotation.z = Math.PI / 2;
  headThumbKnob.position.set(0.395, 0.04, 0);
  headBaseGroup.add(headThumbKnob);

  // Optical prism floor bench (wide Siedentopf tray)
  const prismBench = new THREE.Mesh(
    createRoundedPlateWithHole(0.92, 0.64, 0.12, 0.14, 0.16, 0, -0.02),
    materials.powderCharcoal
  );
  prismBench.position.set(0, 0.13, 0.02);
  headBaseGroup.add(prismBench);

  // Internal Binocular Prisms Assembly (revealed when upper cover lifts!)
  const prismsGroup = new THREE.Group();
  prismsGroup.position.set(0, 0.3, 0.02);
  headAssembly.add(prismsGroup);

  // Central beamsplitter cube with diagonal silvered beamsplitter plane
  const prismCenter = new THREE.Group();
  prismsGroup.add(prismCenter);

  const bsCube = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), materials.prismGlass);
  prismCenter.add(bsCube);

  // Partially silvered diagonal beamsplitter film inside cube
  const bsFilm = new THREE.Mesh(
    new THREE.PlaneGeometry(0.32, 0.232),
    new THREE.MeshStandardMaterial({
      color: '#bfe8f2',
      metalness: 0.95,
      roughness: 0.06,
      transparent: true,
      opacity: 0.45,
      side: THREE.DoubleSide,
    })
  );
  bsFilm.rotation.y = Math.PI / 4;
  prismCenter.add(bsFilm);

  // Precision anodized prism mounting cradle beneath cube
  const bsBracket = new THREE.Mesh(
    new THREE.BoxGeometry(0.27, 0.028, 0.27),
    materials.anodizedDark
  );
  bsBracket.position.y = -0.132;
  prismCenter.add(bsBracket);

  // Left & Right 45-45-90 reflection prisms steering split beams into the twin ocular tubes
  const makeSidePrism = (side: -1 | 1): THREE.Group => {
    const pg = new THREE.Group();
    pg.position.set(side * 0.31, 0.02, 0.02);

    const pMesh = new THREE.Mesh(
      createRightAnglePrismGeometry(0.22, 0.19),
      materials.prismGlass
    );
    pMesh.rotation.y = side === -1 ? Math.PI * 0.5 : -Math.PI * 0.5;
    pMesh.rotation.z = side === -1 ? Math.PI * 0.25 : -Math.PI * 0.25;
    pg.add(pMesh);

    const clamp = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.028, 0.24),
      materials.brass
    );
    clamp.position.y = -0.13;
    pg.add(clamp);

    prismsGroup.add(pg);
    return pg;
  };

  const prismLeft = makeSidePrism(-1);
  const prismRight = makeSidePrism(1);

  registerComponent(
    {
      id: 'binocularPrisms',
      name: 'Binocular Prism Assembly',
      category: 'internal',
      minExplodeToLabel: 0.56,
      spec: 'BAK-4 Beamsplitter + Roof Prisms',
      description:
        'High-index coated optical glass beamsplitter cube and paired deflection prisms routing equal light to both eyepieces.',
    },
    prismsGroup,
    new THREE.Vector3(-0.46, 0.16, 0.04)
  );

  // Contoured Powder-Coated Upper Binocular Head Cover (lifts cleanly upward in stage 4!)
  const headCoverGroup = new THREE.Group();
  headCoverGroup.position.set(0, 0.22, 0.02);
  headAssembly.add(headCoverGroup);

  // Sculpted clamshell profile extruded along X
  const coverShape = new THREE.Shape();
  coverShape.moveTo(-0.32, 0);
  coverShape.lineTo(0.32, 0);
  coverShape.quadraticCurveTo(0.35, 0.18, 0.26, 0.31);
  coverShape.quadraticCurveTo(0.02, 0.39, -0.22, 0.32);
  coverShape.quadraticCurveTo(-0.34, 0.26, -0.32, 0);

  const coverGeo = new THREE.ExtrudeGeometry(coverShape, {
    depth: 0.86,
    bevelEnabled: true,
    bevelThickness: 0.042,
    bevelSize: 0.036,
    bevelSegments: 4,
    curveSegments: 24,
  });
  coverGeo.translate(0, 0, -0.43);
  coverGeo.rotateY(-Math.PI / 2); // shapeX -> +Z, width -> X
  const coverMesh = new THREE.Mesh(coverGeo, materials.powderWhite);
  headCoverGroup.add(coverMesh);

  // Subtle dark center seam accent + rear cover retaining hex screws
  const coverSeam = new THREE.Mesh(
    new THREE.BoxGeometry(0.01, 0.34, 0.62),
    materials.seamDark
  );
  coverSeam.position.set(0, 0.21, 0);
  headCoverGroup.add(coverSeam);

  for (const sx of [-0.34, 0.34]) {
    const sc = createHexScrewMesh(0.016, 0.012, materials.brushedSteel, materials.seamDark);
    sc.rotation.x = -Math.PI / 2;
    sc.position.set(sx, 0.16, -0.35);
    headCoverGroup.add(sc);
  }

  // Twin inclined fixed ocular tube bases seamlessly bridged from headBaseGroup into eyepieces
  for (const side of [-1, 1]) {
    const collarPivot = new THREE.Group();
    collarPivot.position.set(side * 0.31, 0.25, 0.2);
    collarPivot.rotation.x = EYEPIECE_INCLINE_RAD;

    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.142, 0.155, 0.22, 36),
      materials.powderCharcoal
    );
    collar.position.y = 0.09;
    collarPivot.add(collar);

    const trim = new THREE.Mesh(
      new THREE.TorusGeometry(0.143, 0.009, 10, 32),
      materials.chrome
    );
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.2;
    collarPivot.add(trim);

    headBaseGroup.add(collarPivot);
  }

  registerComponent(
    {
      id: 'binocularHead',
      name: 'Binocular Head',
      category: 'exterior',
      minExplodeToLabel: 0,
      spec: 'Siedentopf 30° · 360° Swivel',
      description:
        'Inclined binocular observation head housing the beamsplitter and deflection prisms for fatigue-free dual-eye viewing.',
    },
    headCoverGroup,
    new THREE.Vector3(-0.52, 0.32, -0.1)
  );

  // Twin WF10x/20 Eyepieces with Rotatable Diopter Rings, Rubber Eyecups, and Internal Lens Groups
  const buildEyepiece = (side: 'left' | 'right'): EyepieceRig => {
    const sign = side === 'left' ? -1 : 1;
    const tubePivot = new THREE.Group();
    tubePivot.position.set(sign * 0.31, 0.39, 0.3);
    tubePivot.rotation.x = EYEPIECE_INCLINE_RAD;
    headAssembly.add(tubePivot);

    const eyepieceSlide = new THREE.Group();
    tubePivot.add(eyepieceSlide);

    // Outer ocular barrel + chrome lower insert
    const outerSleeve = new THREE.Group();
    eyepieceSlide.add(outerSleeve);

    const lowerChromeTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.118, 0.118, 0.28, 36, 1, true),
      materials.chrome
    );
    lowerChromeTube.position.y = 0.08;
    outerSleeve.add(lowerChromeTube);

    const midAnodizedTube = new THREE.Mesh(
      new THREE.CylinderGeometry(0.132, 0.126, 0.22, 36, 1, true),
      materials.anodizedDark
    );
    midAnodizedTube.position.y = 0.31;
    outerSleeve.add(midAnodizedTube);

    // White reference zero-dot on tube right below diopter ring
    const zeroDot = new THREE.Mesh(
      new THREE.SphereGeometry(0.01, 12, 12),
      materials.powderWhite
    );
    zeroDot.position.set(0, 0.355, 0.133);
    outerSleeve.add(zeroDot);

    // Rotatable Diopter Adjustment Ring (printed -5..0..+5 scale + knurled grip!)
    const diopterRingGroup = new THREE.Group();
    diopterRingGroup.position.y = 0.44;
    eyepieceSlide.add(diopterRingGroup);

    const diopterScaleDrum = new THREE.Mesh(
      new THREE.CylinderGeometry(0.144, 0.144, 0.082, 40, 1, true),
      materials.diopterRing
    );
    diopterScaleDrum.rotation.y = -Math.PI / 2; // Align '0' scale mark facing front/viewer
    diopterRingGroup.add(diopterScaleDrum);

    const diopterKnurl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.15, 0.15, 0.056, 44),
      materials.knurledDark
    );
    diopterKnurl.position.y = 0.064;
    diopterRingGroup.add(diopterKnurl);

    // Flared Rubber Eyecup (LatheGeometry soft conical flange)
    const eyecupGroup = new THREE.Group();
    eyecupGroup.position.y = 0.525;
    eyepieceSlide.add(eyecupGroup);

    const cupPts = [
      new THREE.Vector2(0.124, 0.0),
      new THREE.Vector2(0.144, 0.0),
      new THREE.Vector2(0.152, 0.045),
      new THREE.Vector2(0.172, 0.105),
      new THREE.Vector2(0.168, 0.138),
      new THREE.Vector2(0.146, 0.145),
      new THREE.Vector2(0.134, 0.115),
      new THREE.Vector2(0.112, 0.05),
      new THREE.Vector2(0.112, 0.0),
    ];
    const cupMesh = new THREE.Mesh(
      new THREE.LatheGeometry(cupPts, 40),
      materials.rubberSmooth
    );
    eyecupGroup.add(cupMesh);

    // Internal Eyepiece Lens Group (field lens, blackened field-stop baffle, cemented eye lens)
    const internalLenses: THREE.Object3D[] = [];

    // 1) Lower Field Lens
    const fieldLensGroup = new THREE.Group();
    fieldLensGroup.position.y = 0.08;
    const fieldBrass = new THREE.Mesh(
      new THREE.TorusGeometry(0.104, 0.009, 10, 32),
      materials.brass
    );
    fieldBrass.rotation.x = Math.PI / 2;
    fieldLensGroup.add(fieldBrass);
    fieldLensGroup.add(
      new THREE.Mesh(
        createOpticalLensGeometry(0.098, 0.022, 0.024, 0.01, 36),
        materials.opticalGlassGreen
      )
    );
    eyepieceSlide.add(fieldLensGroup);
    internalLenses.push(fieldLensGroup);

    // 2) Field Stop Baffle Aperture Ring
    const fieldStop = new THREE.Group();
    fieldStop.position.y = 0.28;
    const stopRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.096, 0.015, 10, 32),
      materials.anodizedDark
    );
    stopRing.rotation.x = Math.PI / 2;
    fieldStop.add(stopRing);
    eyepieceSlide.add(fieldStop);
    internalLenses.push(fieldStop);

    // 3) Upper Eye Lens Doublet (visible looking down into eyecup!)
    const eyeLensGroup = new THREE.Group();
    eyeLensGroup.position.y = 0.51;
    const eyeBrass = new THREE.Mesh(
      new THREE.TorusGeometry(0.114, 0.01, 10, 32),
      materials.brass
    );
    eyeBrass.rotation.x = Math.PI / 2;
    eyeLensGroup.add(eyeBrass);
    eyeLensGroup.add(
      new THREE.Mesh(
        createOpticalLensGeometry(0.108, 0.026, 0.02, 0.028, 36),
        materials.opticalGlassViolet
      )
    );
    eyepieceSlide.add(eyeLensGroup);
    internalLenses.push(eyeLensGroup);

    // Tag eyecup & barrel for clicking to open eyepiece view, and diopter ring specifically for dragging!
    tagTree(outerSleeve, 'eyepieces', 'eyepiece');
    tagTree(eyecupGroup, 'eyepieces', 'eyepiece');
    tagTree(fieldLensGroup, 'eyepieces', 'eyepiece');
    tagTree(eyeLensGroup, 'eyepieces', 'eyepiece');
    tagTree(diopterRingGroup, 'diopterRing', 'diopter');

    return {
      side,
      tubePivot,
      eyepieceSlide,
      outerSleeve,
      diopterRingGroup,
      eyecupGroup,
      internalLenses,
    };
  };

  const eyepieceLeft = buildEyepiece('left');
  const eyepieceRight = buildEyepiece('right');

  // Register eyepiece and diopter descriptors
  descriptors.set('eyepieces', {
    id: 'eyepieces',
    name: 'WF10×/20 Eyepieces',
    category: 'exterior',
    minExplodeToLabel: 0,
    spec: '10× Widefield · FN 20 · Rubber Eyecups',
    description:
      'High-eyepoint widefield oculars with soft elastomer eyecups and multi-coated internal field and eye lens groups.',
    interactHint: 'Click either eyepiece to open live circular eyepiece view',
  });
  componentGroups.set('eyepieces', eyepieceRight.eyepieceSlide);
  labelAnchors.push({
    descriptor: descriptors.get('eyepieces')!,
    object: eyepieceRight.eyecupGroup,
    localOffset: new THREE.Vector3(0.24, 0.14, 0.08),
  });

  descriptors.set('diopterRing', {
    id: 'diopterRing',
    name: 'Eyepiece Diopter Ring',
    category: 'exterior',
    minExplodeToLabel: 0,
    spec: '±5 Diopter Compensation',
    description:
      'Knurled ocular focus collar compensating for inter-eye refractive differences so both eyes remain parfocal.',
    interactHint: 'Drag left/right to rotate diopter ring (±5 D)',
  });
  componentGroups.set('diopterRing', eyepieceLeft.diopterRingGroup);
  labelAnchors.push({
    descriptor: descriptors.get('diopterRing')!,
    object: eyepieceLeft.diopterRingGroup,
    localOffset: new THREE.Vector3(-0.24, 0.04, 0.1),
  });

  return {
    root,
    materials,
    baseGroup,
    powerPanelGroup,
    powerSwitchMesh,
    powerLedMesh,
    dimmerKnobMesh,
    illuminatorBezelGroup,
    illuminatorFieldLens,
    ledReflectorGroup,
    ledPcbGroup,
    lightBeamMesh,
    armGroup,
    armLeftCover,
    armRightCover,
    focusRackMesh,
    coarsePinionGear,
    fineGearLeft,
    fineGearRight,
    focusShaftGroup,
    coarseKnobLeft,
    coarseKnobRight,
    fineKnobLeft,
    fineKnobRight,
    focusCarriageGroup,
    stageAssembly,
    specimenCarriageGroup,
    stageKnobX,
    stageKnobY,
    slideClipLeft,
    slideClipRight,
    slideGroup,
    condenserAssembly,
    condenserOuterGroup,
    condenserUpperLens,
    condenserLowerLens,
    irisAssembly,
    irisBlades,
    irisLeverGroup,
    turretMasterGroup,
    turretTiltFrame,
    detentUpperFlange,
    detentBallGroup,
    detentSpringGroup,
    turretLowerCarrier,
    turretSpinGroup,
    detentDiscMesh,
    objectives,
    tubeLensGroup,
    headAssembly,
    headBaseGroup,
    headCoverGroup,
    prismsGroup,
    prismCenter,
    prismLeft,
    prismRight,
    eyepieceLeft,
    eyepieceRight,
    componentGroups,
    descriptors,
    labelAnchors,
  };
}
