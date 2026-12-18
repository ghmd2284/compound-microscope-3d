// compound-microscope-3d/src/main.ts
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import './ui/styles.css';
import {
  ComponentDescriptor,
  INITIAL_STATE,
  InteractivePartKind,
  MicroscopeState,
  OBJECTIVES,
  SPECIMENS,
  SpecimenId,
} from './types';
import { buildMicroscope, MicroscopeRig } from './microscope/buildMicroscope';
import { applyMicroscopeTransforms } from './microscope/teardown';
import { createStudio } from './microscope/studio';
import { MechanicalAudio } from './audio/mechanicalAudio';
import { EyepieceRenderer } from './optics/eyepieceView';
import { createHud } from './ui/hud';

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

const viewportRoot = document.getElementById('viewport-root')!;
const labelsLayer = document.getElementById('labels-layer')!;
const hudRoot = document.getElementById('hud-root')!;

// ============================================================================
// STATE & SUBSYSTEMS
// ============================================================================
const state: MicroscopeState = { ...INITIAL_STATE };
const audio = new MechanicalAudio();

// Renderer
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  alpha: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.06;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
viewportRoot.appendChild(renderer.domElement);

// Studio scene & lighting
const studio = createStudio(renderer, state.theme);

// Camera & OrbitControls — full instrument framed cleanly from rubber feet to eyecups
const camera = new THREE.PerspectiveCamera(
  38,
  window.innerWidth / window.innerHeight,
  0.08,
  60
);
camera.position.set(3.85, 2.82, 5.05);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0, 1.78, -0.1);
controls.enableDamping = true;
controls.dampingFactor = 0.065;
controls.minDistance = 1.9;
controls.maxDistance = 13.5;
controls.maxPolarAngle = Math.PI * 0.492;
controls.minPolarAngle = 0.14;
controls.update();

// Build 3D Compound Microscope
const rig: MicroscopeRig = buildMicroscope(state.specimen);
studio.scene.add(rig.root);

// ============================================================================
// TURRET DAMPED 90° DETENT ENGINE
// ============================================================================
let turretTargetDetentSlot = -state.activeObjectiveIndex; // angle = slot * (PI/2)
let turretManualDragging = false;
let turretHasExplicitTarget = false;
let lastDetentSlotAnnounced = -state.activeObjectiveIndex;

function commandObjectiveSlot(targetIndex: number): void {
  // Choose shortest angular path to desired objective index (0..3)
  const currentSlot = Math.round(state.turretAngle / (Math.PI / 2));
  const currentMod = (((-currentSlot) % 4) + 4) % 4;
  let delta = targetIndex - currentMod;
  if (delta > 2) delta -= 4;
  if (delta < -2) delta += 4;

  turretTargetDetentSlot = currentSlot - delta;
  turretHasExplicitTarget = true;
  state.activeObjectiveIndex = targetIndex;
}

function stepTurretPhysics(dt: number): void {
  const stepAngle = Math.PI / 2;

  if (!turretManualDragging) {
    // If user didn't command an explicit slot, lock onto nearest 90° detent using momentum
    if (!turretHasExplicitTarget) {
      const projectedAngle = state.turretAngle + state.turretVelocity * 0.12;
      turretTargetDetentSlot = Math.round(projectedAngle / stepAngle);
    }

    const targetAngle = turretTargetDetentSlot * stepAngle;
    const error = targetAngle - state.turretAngle;

    // Critically-damped mechanical detent spring
    const stiffness = 62;
    const damping = 14.2;
    const accel = error * stiffness - state.turretVelocity * damping;
    state.turretVelocity += accel * dt;
    state.turretAngle += state.turretVelocity * dt;

    if (Math.abs(error) < 0.0012 && Math.abs(state.turretVelocity) < 0.006) {
      state.turretAngle = targetAngle;
      state.turretVelocity = 0;
      turretHasExplicitTarget = false;
    }
  }

  // Detect crossing into a new 90° detent notch -> fire crisp mechanical click!
  const nearestSlot = Math.round(state.turretAngle / stepAngle);
  const distToNotch = Math.abs(state.turretAngle - nearestSlot * stepAngle);
  if (nearestSlot !== lastDetentSlotAnnounced && distToNotch < 0.14) {
    lastDetentSlotAnnounced = nearestSlot;
    const newIndex = (((-nearestSlot) % 4) + 4) % 4;
    state.activeObjectiveIndex = newIndex;
    audio.playDetentClick(0.95);
  }
}

// ============================================================================
// SUBTLE HOVER HIGHLIGHTING (NON-DESTRUCTIVE PER-COMPONENT EMISSIVE TINT)
// ============================================================================
let hoveredComponentId: string | null = null;
const highlightBackup = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();

function clearHoverHighlight(): void {
  for (const [mesh, origMat] of highlightBackup.entries()) {
    const cur = mesh.material;
    mesh.material = origMat;
    if (Array.isArray(cur)) {
      cur.forEach((m) => m.dispose());
    } else if (cur !== origMat) {
      cur.dispose();
    }
  }
  highlightBackup.clear();
}

function applyHoverHighlight(componentId: string | null): void {
  if (componentId === hoveredComponentId) return;
  clearHoverHighlight();
  hoveredComponentId = componentId;

  // Update label highlight classes
  for (const [id, el] of labelElements.entries()) {
    el.classList.toggle('hovered', id === componentId);
  }

  if (!componentId) {
    hud.setHoveredComponent(null);
    return;
  }

  const desc = rig.descriptors.get(componentId) ?? null;
  hud.setHoveredComponent(desc);

  // Apply very subtle cool emissive sheen on hovered component meshes
  const tintColor = state.theme === 'dark' ? new THREE.Color('#38bdf8') : new THREE.Color('#0284c7');
  rig.root.traverse((obj) => {
    if (!(obj as THREE.Mesh).isMesh) return;
    const mesh = obj as THREE.Mesh;
    if (mesh.userData.componentId !== componentId) return;
    if (!mesh.visible) return;
    const mat = mesh.material;
    if (Array.isArray(mat)) return;
    if ((mat as THREE.MeshBasicMaterial).isMeshBasicMaterial) return;
    const std = mat as THREE.MeshStandardMaterial;
    if (!('emissive' in std)) return;

    const cloned = std.clone();
    cloned.emissive = std.emissive.clone().lerp(tintColor, 0.35);
    cloned.emissiveIntensity = Math.max(std.emissiveIntensity, 0.16);
    highlightBackup.set(mesh, mat);
    mesh.material = cloned;
  });
}

// ============================================================================
// HUD & LIVE EYEPIECE RENDERER
// ============================================================================
function cancelAutoDemo(): void {
  if (state.autoDemo) {
    state.autoDemo = false;
  }
}

const hud = createHud(hudRoot, {
  onThemeToggle: () => {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    studio.applyTheme(state.theme);
  },
  onExplodeInput: (val) => {
    cancelAutoDemo();
    state.targetExplode = clamp(val, 0, 1);
    state.explode = state.targetExplode;
  },
  onAssembleClick: () => {
    cancelAutoDemo();
    state.targetExplode = 0;
  },
  onExplodeClick: () => {
    cancelAutoDemo();
    state.targetExplode = 1;
  },
  onAutoDemoToggle: () => {
    state.autoDemo = !state.autoDemo;
    if (state.autoDemo) {
      demoClock = 0;
      state.spinPaused = false;
    }
  },
  onSpinToggle: () => {
    cancelAutoDemo();
    state.spinPaused = !state.spinPaused;
  },
  onLabelsToggle: () => {
    state.showLabels = !state.showLabels;
  },
  onEyepieceToggle: (open) => {
    state.eyepieceOpen = open !== undefined ? open : !state.eyepieceOpen;
  },
  onSoundToggle: () => {
    state.soundEnabled = !state.soundEnabled;
    audio.setEnabled(state.soundEnabled);
    if (state.soundEnabled) audio.playMicroTick(1600, 0.05);
  },
  onLampToggle: () => {
    state.lampOn = !state.lampOn;
    audio.playSwitchClick(state.lampOn);
  },
  onObjectiveSelect: (idx) => {
    cancelAutoDemo();
    commandObjectiveSlot(idx);
  },
  onSpecimenSelect: (id: SpecimenId) => {
    cancelAutoDemo();
    if (state.specimen !== id) {
      state.specimen = id;
      rig.materials.updateSpecimenTextures(id);
      audio.playMicroTick(1400, 0.045);
    }
  },
  onFocusChange: (focusMm) => {
    cancelAutoDemo();
    state.focusMm = clamp(focusMm, -1.6, 1.6);
  },
  onIrisChange: (iris) => {
    cancelAutoDemo();
    state.irisAperture = clamp(iris, 0.12, 1.0);
  },
  onDiopterChange: (diopter) => {
    cancelAutoDemo();
    state.diopter = clamp(diopter, -5, 5);
  },
  onEyepieceDragPan: (dxPx, dyPx) => {
    cancelAutoDemo();
    // Dragging image right (+dxPx) shifts specimen right on screen -> requires moving stage LEFT (-stageXMm)
    // Scale proportionally to current objective FOV so panning feels uniform across 4x..100x!
    const obj = OBJECTIVES[state.activeObjectiveIndex];
    const umPerPx = obj.fovUm / 320;
    const mmPerPx = umPerPx / 185;
    state.stageXMm = clamp(state.stageXMm - dxPx * mmPerPx, -12, 12);
    state.stageZMm = clamp(state.stageZMm - dyPx * mmPerPx, -10, 10);
  },
  onEyepieceWheelFocus: (deltaY, fine) => {
    cancelAutoDemo();
    const step = fine ? 0.008 : 0.045;
    const dir = deltaY > 0 ? -1 : 1;
    state.focusMm = clamp(state.focusMm + dir * step, -1.6, 1.6);
    if (fine) audio.playMicroTick(2100, 0.03);
  },
});

const eyepieceRenderer = new EyepieceRenderer(hud.eyepieceCanvas);

// ============================================================================
// FLOATING 3D COMPONENT LABELS
// ============================================================================
const labelElements = new Map<string, HTMLButtonElement>();

for (const anchor of rig.labelAnchors) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = `comp-label ${anchor.descriptor.category}`;
  btn.innerHTML = `<span class="dot"></span><span>${anchor.descriptor.name}</span>`;
  btn.style.display = 'none';
  btn.addEventListener('mouseenter', () => applyHoverHighlight(anchor.descriptor.id));
  btn.addEventListener('mouseleave', () => applyHoverHighlight(null));
  btn.addEventListener('click', () => {
    if (anchor.descriptor.id === 'eyepieces') {
      state.eyepieceOpen = true;
    } else if (anchor.descriptor.id === 'powerPanel') {
      state.lampOn = !state.lampOn;
      audio.playSwitchClick(state.lampOn);
    }
  });
  labelsLayer.appendChild(btn);
  labelElements.set(anchor.descriptor.id, btn);
}

const tempVec = new THREE.Vector3();

function updateComponentLabels(): void {
  if (!state.showLabels) {
    for (const el of labelElements.values()) {
      if (el.style.display !== 'none') el.style.display = 'none';
    }
    return;
  }

  const w = window.innerWidth;
  const h = window.innerHeight;

  for (const anchor of rig.labelAnchors) {
    const el = labelElements.get(anchor.descriptor.id)!;
    const visibleAtExplode = state.explode >= anchor.descriptor.minExplodeToLabel;
    if (!visibleAtExplode) {
      el.style.display = 'none';
      continue;
    }

    tempVec.copy(anchor.localOffset);
    anchor.object.localToWorld(tempVec);
    tempVec.project(camera);

    if (tempVec.z > 1 || tempVec.z < -1) {
      el.style.display = 'none';
      continue;
    }

    const sx = (tempVec.x * 0.5 + 0.5) * w;
    const sy = (-tempVec.y * 0.5 + 0.5) * h;

    // Keep labels off HUD top/bottom dock margins cleanly
    if (sx < 40 || sx > w - 40 || sy < 56 || sy > h - 158) {
      el.style.display = 'none';
      continue;
    }

    el.style.display = 'inline-flex';
    el.style.left = `${sx.toFixed(1)}px`;
    el.style.top = `${sy.toFixed(1)}px`;
  }
}

// ============================================================================
// DIRECT 3D WORKING-MODE INTERACTIONS (RAYCASTING + DRAG HANDLERS)
// ============================================================================
const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();

interface ActiveDrag {
  kind: InteractivePartKind;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  moved: boolean;
  diopterAccum: number;
}

let activeDrag: ActiveDrag | null = null;
const camRight = new THREE.Vector3();
const camForwardFlat = new THREE.Vector3();

function raycastMicroscope(clientX: number, clientY: number): {
  componentId: string | null;
  interactiveKind: InteractivePartKind;
} {
  const rect = renderer.domElement.getBoundingClientRect();
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;

  raycaster.setFromCamera(pointerNdc, camera);
  const hits = raycaster.intersectObjects(rig.root.children, true);

  for (const hit of hits) {
    const obj = hit.object;
    if (!obj.visible) continue;
    // Ignore translucent light cone
    if (obj === rig.lightBeamMesh) continue;
    const compId = obj.userData.componentId as string | undefined;
    const kind = (obj.userData.interactiveKind as InteractivePartKind | undefined) ?? 'component';
    if (compId) {
      return { componentId: compId, interactiveKind: kind };
    }
  }
  return { componentId: null, interactiveKind: 'component' };
}

function isDraggableWorkingPart(kind: InteractivePartKind): boolean {
  if (kind === 'eyepiece' || kind === 'powerSwitch') return true;
  if (state.explode > 0.08) return false; // Working-mode mechanical drags active when assembled
  return (
    kind === 'turret' ||
    kind === 'coarseFocus' ||
    kind === 'fineFocus' ||
    kind === 'stage' ||
    kind === 'irisLever' ||
    kind === 'diopter'
  );
}

renderer.domElement.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  cancelAutoDemo();

  const hit = raycastMicroscope(e.clientX, e.clientY);
  if (isDraggableWorkingPart(hit.interactiveKind)) {
    activeDrag = {
      kind: hit.interactiveKind,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: false,
      diopterAccum: 0,
    };

    // For eyepiece & powerSwitch we allow orbiting if user drags, clicking if tap!
    if (hit.interactiveKind !== 'eyepiece' && hit.interactiveKind !== 'powerSwitch') {
      controls.enabled = false;
      renderer.domElement.setPointerCapture(e.pointerId);
      if (hit.interactiveKind === 'turret') {
        turretManualDragging = true;
        turretHasExplicitTarget = false;
      }
    }
  }
});

renderer.domElement.addEventListener('pointermove', (e) => {
  if (activeDrag) {
    const dx = e.clientX - activeDrag.lastX;
    const dy = e.clientY - activeDrag.lastY;
    const totalMove = Math.hypot(e.clientX - activeDrag.startX, e.clientY - activeDrag.startY);
    if (totalMove > 5) activeDrag.moved = true;
    activeDrag.lastX = e.clientX;
    activeDrag.lastY = e.clientY;

    if (activeDrag.kind === 'turret') {
      const deltaAngle = dx * 0.011;
      state.turretAngle += deltaAngle;
      state.turretVelocity = clamp(deltaAngle * 42, -11, 11);
      const obj = OBJECTIVES[state.activeObjectiveIndex];
      hud.setDragBadge(`Turret: ${obj.markingTop} (${obj.totalMag}×)`);
      return;
    }

    if (activeDrag.kind === 'coarseFocus' || activeDrag.kind === 'fineFocus') {
      const isFine = activeDrag.kind === 'fineFocus' || e.shiftKey;
      const sensitivity = isFine ? 0.0012 : 0.0085;
      state.focusMm = clamp(state.focusMm - dy * sensitivity, -1.6, 1.6);
      if (isFine && Math.abs(dy) > 1.5) audio.playMicroTick(2100, 0.028);
      const um = Math.round(state.focusMm * 1000);
      hud.setDragBadge(
        `${isFine ? 'Fine Focus' : 'Coarse Focus (Shift: Fine)'}: ${um >= 0 ? '+' : ''}${um} µm`
      );
      return;
    }

    if (activeDrag.kind === 'stage') {
      // Project screen drag cleanly into world horizontal XZ axes matching camera view
      camera.getWorldDirection(camForwardFlat);
      camForwardFlat.y = 0;
      if (camForwardFlat.lengthSq() > 1e-4) camForwardFlat.normalize();
      camRight.crossVectors(camForwardFlat, THREE.Object3D.DEFAULT_UP).normalize();

      const scale = 0.065;
      const worldDX = camRight.x * dx * scale - camForwardFlat.x * dy * scale;
      const worldDZ = camRight.z * dx * scale - camForwardFlat.z * dy * scale;

      state.stageXMm = clamp(state.stageXMm + worldDX, -12, 12);
      state.stageZMm = clamp(state.stageZMm + worldDZ, -10, 10);
      hud.setDragBadge(
        `Stage Scan: X ${state.stageXMm.toFixed(1)} mm · Y ${state.stageZMm.toFixed(1)} mm`
      );
      return;
    }

    if (activeDrag.kind === 'irisLever') {
      state.irisAperture = clamp(state.irisAperture - dx * 0.0042, 0.12, 1.0);
      hud.setDragBadge(`Condenser Iris: ${Math.round(state.irisAperture * 100)}%`);
      return;
    }

    if (activeDrag.kind === 'diopter') {
      const deltaD = dx * 0.032;
      state.diopter = clamp(state.diopter + deltaD, -5, 5);
      activeDrag.diopterAccum += Math.abs(deltaD);
      if (activeDrag.diopterAccum > 0.35) {
        activeDrag.diopterAccum = 0;
        audio.playMicroTick(1750, 0.035);
      }
      hud.setDragBadge(
        `Eyepiece Diopter: ${state.diopter > 0 ? '+' : ''}${state.diopter.toFixed(1)} D`
      );
      return;
    }
    return;
  }

  // Hover detection when not dragging
  const hit = raycastMicroscope(e.clientX, e.clientY);
  applyHoverHighlight(hit.componentId);

  if (isDraggableWorkingPart(hit.interactiveKind)) {
    renderer.domElement.style.cursor =
      hit.interactiveKind === 'eyepiece' || hit.interactiveKind === 'powerSwitch'
        ? 'pointer'
        : 'grab';
  } else {
    renderer.domElement.style.cursor = 'default';
  }
});

const finishDrag = (e?: PointerEvent) => {
  if (!activeDrag) return;
  const finished = activeDrag;
  activeDrag = null;

  if (finished.kind === 'turret') {
    turretManualDragging = false;
  }
  if (!finished.moved) {
    if (finished.kind === 'eyepiece') {
      state.eyepieceOpen = !state.eyepieceOpen;
      audio.playMicroTick(1500, 0.04);
    } else if (finished.kind === 'powerSwitch') {
      state.lampOn = !state.lampOn;
      audio.playSwitchClick(state.lampOn);
    }
  }

  controls.enabled = true;
  hud.setDragBadge(null);
  if (e) {
    try {
      renderer.domElement.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }
};

renderer.domElement.addEventListener('pointerup', finishDrag);
renderer.domElement.addEventListener('pointercancel', finishDrag);
renderer.domElement.addEventListener('pointerleave', () => {
  if (!activeDrag) applyHoverHighlight(null);
});

// ============================================================================
// KEYBOARD CONTROLS
// ============================================================================
window.addEventListener('keydown', (e) => {
  const tag = (e.target as HTMLElement | null)?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

  const key = e.key.toLowerCase();

  // Specimen selection: 1..4
  if (key === '1' || key === '2' || key === '3' || key === '4') {
    const idx = Number(key) - 1;
    const spec = SPECIMENS[idx];
    if (spec) {
      cancelAutoDemo();
      state.specimen = spec.id;
      rig.materials.updateSpecimenTextures(spec.id);
      audio.playMicroTick(1400, 0.045);
      hud.setDragBadge(`Specimen: ${spec.name} (${spec.stain})`);
      window.setTimeout(() => {
        if (!activeDrag) hud.setDragBadge(null);
      }, 1200);
    }
    return;
  }

  // Focus controls: W/S or ArrowUp/ArrowDown (Shift = fine adjustment modifier)
  if (key === 'w' || (e.key === 'ArrowUp' && !e.altKey)) {
    e.preventDefault();
    cancelAutoDemo();
    const step = e.shiftKey ? 0.01 : 0.075;
    state.focusMm = clamp(state.focusMm + step, -1.6, 1.6);
    if (e.shiftKey) audio.playMicroTick(2100, 0.03);
    return;
  }
  if (key === 's' || (e.key === 'ArrowDown' && !e.altKey)) {
    e.preventDefault();
    cancelAutoDemo();
    const step = e.shiftKey ? 0.01 : 0.075;
    state.focusMm = clamp(state.focusMm - step, -1.6, 1.6);
    if (e.shiftKey) audio.playMicroTick(2000, 0.03);
    return;
  }

  // Stage scan: A/D or ArrowLeft/ArrowRight, and Alt+ArrowUp/Down
  if (key === 'a' || e.key === 'ArrowLeft') {
    e.preventDefault();
    cancelAutoDemo();
    state.stageXMm = clamp(state.stageXMm - 0.55, -12, 12);
    return;
  }
  if (key === 'd' || e.key === 'ArrowRight') {
    e.preventDefault();
    cancelAutoDemo();
    state.stageXMm = clamp(state.stageXMm + 0.55, -12, 12);
    return;
  }
  if (e.altKey && e.key === 'ArrowUp') {
    e.preventDefault();
    cancelAutoDemo();
    state.stageZMm = clamp(state.stageZMm - 0.55, -10, 10);
    return;
  }
  if (e.altKey && e.key === 'ArrowDown') {
    e.preventDefault();
    cancelAutoDemo();
    state.stageZMm = clamp(state.stageZMm + 0.55, -10, 10);
    return;
  }

  // Condenser Iris adjustment: I/K or =/-
  if (key === 'i' || e.key === '=' || e.key === '+') {
    e.preventDefault();
    cancelAutoDemo();
    state.irisAperture = clamp(state.irisAperture + 0.05, 0.12, 1.0);
    return;
  }
  if (key === 'k' || e.key === '-' || e.key === '_') {
    e.preventDefault();
    cancelAutoDemo();
    state.irisAperture = clamp(state.irisAperture - 0.05, 0.12, 1.0);
    return;
  }

  // Eyepiece view toggle: E / Escape
  if (key === 'e') {
    e.preventDefault();
    state.eyepieceOpen = !state.eyepieceOpen;
    return;
  }
  if (e.key === 'Escape') {
    state.eyepieceOpen = false;
    hud.toggleShortcuts(false);
    return;
  }

  // Turret rotate: [ / ]
  if (e.key === ']') {
    cancelAutoDemo();
    commandObjectiveSlot((state.activeObjectiveIndex + 1) % 4);
    return;
  }
  if (e.key === '[') {
    cancelAutoDemo();
    commandObjectiveSlot((state.activeObjectiveIndex + 3) % 4);
    return;
  }

  // Teardown / Labels / Spin / Theme / Shortcuts
  if (key === 'x') {
    cancelAutoDemo();
    state.targetExplode = state.targetExplode > 0.5 ? 0 : 1;
    return;
  }
  if (key === 'l') {
    state.showLabels = !state.showLabels;
    return;
  }
  if (key === 'p') {
    cancelAutoDemo();
    state.spinPaused = !state.spinPaused;
    return;
  }
  if (key === 't') {
    state.theme = state.theme === 'dark' ? 'light' : 'dark';
    studio.applyTheme(state.theme);
    return;
  }
  if (e.key === '?') {
    hud.toggleShortcuts();
  }
});

// ============================================================================
// AUTOMATIC DEMONSTRATION CHOREOGRAPHY
// ============================================================================
let demoClock = 0;
let demoPhaseObj = -1;

function stepAutoDemo(dt: number): void {
  if (!state.autoDemo) return;
  demoClock = (demoClock + dt) % 24;

  if (demoClock < 4.5) {
    // Showcase assembled instrument & click turret to 40x
    state.targetExplode = 0;
    if (demoClock > 1.2 && demoPhaseObj !== 2) {
      demoPhaseObj = 2;
      commandObjectiveSlot(2);
    }
    state.irisAperture = 0.65 + Math.sin(demoClock * 1.4) * 0.25;
  } else if (demoClock < 13.5) {
    // Smooth staged teardown 0 -> 100%
    const p = (demoClock - 4.5) / 9.0;
    state.targetExplode = clamp(p, 0, 1);
    state.explode = state.targetExplode;
  } else if (demoClock < 17.5) {
    // Hold full exploded view so user can admire internal optics & mechanisms
    state.targetExplode = 1;
    state.irisAperture = 0.52 + Math.sin(demoClock * 2.2) * 0.36; // Animate 8-blade iris live while exposed!
  } else if (demoClock < 23.0) {
    // Smooth reassembly 100% -> 0%
    const p = 1 - (demoClock - 17.5) / 5.5;
    state.targetExplode = clamp(p, 0, 1);
    state.explode = state.targetExplode;
  } else {
    state.targetExplode = 0;
    if (demoPhaseObj !== 1) {
      demoPhaseObj = 1;
      commandObjectiveSlot(1);
    }
  }
}

// ============================================================================
// RESIZE & ANIMATION LOOP
// ============================================================================
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
let elapsedSec = 0;

function animate(): void {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, clock.getDelta());
  elapsedSec += dt;

  // 1) Auto demo or smooth explode/assemble interpolation
  if (state.autoDemo) {
    stepAutoDemo(dt);
  } else {
    const diff = state.targetExplode - state.explode;
    if (Math.abs(diff) > 0.0005) {
      const speed = 1.65;
      const step = Math.sign(diff) * Math.min(Math.abs(diff), dt * speed);
      state.explode = clamp(state.explode + step, 0, 1);
    } else {
      state.explode = state.targetExplode;
    }
  }

  // 2) Turret damped detent physics
  stepTurretPhysics(dt);

  // 3) Optional gentle studio turntable orbit when Spin is active and user isn't dragging
  if (!state.spinPaused && !activeDrag) {
    const offset = camera.position.clone().sub(controls.target);
    const angle = dt * 0.24;
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const nx = offset.x * cosA - offset.z * sinA;
    const nz = offset.x * sinA + offset.z * cosA;
    offset.x = nx;
    offset.z = nz;
    camera.position.copy(controls.target).add(offset);
  }

  // 4) Apply all working-mode & staged teardown 3D transforms
  applyMicroscopeTransforms(rig, state);

  // 5) Render 3D studio viewport
  controls.update();
  renderer.render(studio.scene, camera);

  // 6) Project floating component labels
  updateComponentLabels();

  // 7) Render circular eyepiece optical simulation when open
  if (state.eyepieceOpen) {
    const telemetry = eyepieceRenderer.render(state, elapsedSec);
    hud.syncEyepieceTelemetry(telemetry, state);
  }

  // 8) Sync HUD controls
  hud.syncState(state);
}

// Initial transform & start
applyMicroscopeTransforms(rig, state);
hud.syncState(state);
animate();

// Diagnostic bridge for automated visual/optical/alignment verification
(window as unknown as Record<string, unknown>).__MICROSCOPE_DEBUG__ = {
  state,
  rig,
  camera,
  controls,
  setExplode: (v: number) => {
    state.autoDemo = false;
    state.explode = clamp(v, 0, 1);
    state.targetExplode = state.explode;
    applyMicroscopeTransforms(rig, state);
  },
  setObjectiveImmediate: (idx: number) => {
    state.activeObjectiveIndex = idx;
    state.turretAngle = -idx * (Math.PI / 2);
    state.turretVelocity = 0;
    turretTargetDetentSlot = -idx;
    lastDetentSlotAnnounced = -idx;
    applyMicroscopeTransforms(rig, state);
  },
  setSpecimen: (id: SpecimenId) => {
    state.specimen = id;
    rig.materials.updateSpecimenTextures(id);
  },
  setTheme: (theme: 'dark' | 'light') => {
    state.theme = theme;
    studio.applyTheme(theme);
  },
  setCamera: (x: number, y: number, z: number, tx = 0, ty = 1.56, tz = -0.08) => {
    camera.position.set(x, y, z);
    controls.target.set(tx, ty, tz);
    controls.update();
  },
  measureActiveObjectiveAxis: () => {
    rig.root.updateMatrixWorld(true);
    const obj = rig.objectives[state.activeObjectiveIndex];
    const mountWorld = new THREE.Vector3();
    obj.socketMount.getWorldPosition(mountWorld);
    const axisWorld = new THREE.Vector3(0, -1, 0)
      .transformDirection(obj.socketMount.matrixWorld)
      .normalize();
    return {
      index: state.activeObjectiveIndex,
      mag: OBJECTIVES[state.activeObjectiveIndex].label,
      mountX: Number(mountWorld.x.toFixed(5)),
      mountY: Number(mountWorld.y.toFixed(5)),
      mountZ: Number(mountWorld.z.toFixed(5)),
      axisX: Number(axisWorld.x.toFixed(5)),
      axisY: Number(axisWorld.y.toFixed(5)),
      axisZ: Number(axisWorld.z.toFixed(5)),
    };
  },
  measureStageClearances: () => {
    rig.root.updateMatrixWorld(true);
    const boxOf = (o: THREE.Object3D) => new THREE.Box3().setFromObject(o);
    const turretBox = boxOf(rig.turretLowerCarrier);
    const slideBox = boxOf(rig.slideGroup);
    const stageBox = boxOf(rig.stageAssembly);
    const condenserBox = boxOf(rig.condenserAssembly);
    const illumBox = boxOf(rig.illuminatorBezelGroup);
    return {
      explode: Number(state.explode.toFixed(2)),
      turretMinY: Number(turretBox.min.y.toFixed(4)),
      turretMinX: Number(turretBox.min.x.toFixed(4)),
      slideMaxY: Number(slideBox.max.y.toFixed(4)),
      slideMaxX: Number(slideBox.max.x.toFixed(4)),
      stageMaxY: Number(stageBox.max.y.toFixed(4)),
      stageMaxZ: Number(stageBox.max.z.toFixed(4)),
      condenserMaxX: Number(condenserBox.max.x.toFixed(4)),
      turretIntersectsSlide: turretBox.intersectsBox(slideBox),
      turretIntersectsStage: turretBox.intersectsBox(stageBox),
      turretIntersectsCondenser: turretBox.intersectsBox(condenserBox),
      stageIntersectsSlide: stageBox.intersectsBox(slideBox),
      condenserIntersectsStage: state.explode > 0.56 ? condenserBox.intersectsBox(stageBox) : false,
      illumIntersectsStage: state.explode > 0.65 ? illumBox.intersectsBox(stageBox) : false,
    };
  },
};
