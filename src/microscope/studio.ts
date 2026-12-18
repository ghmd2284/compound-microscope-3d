// compound-microscope-3d/src/microscope/studio.ts
import * as THREE from 'three';
import { StudioTheme } from '../types';

export interface StudioRig {
  scene: THREE.Scene;
  keyLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  floorMesh: THREE.Mesh;
  floorMat: THREE.MeshStandardMaterial;
  pedestalRing: THREE.Mesh;
  applyTheme: (theme: StudioTheme) => void;
  dispose: () => void;
}

/**
 * Generates a rich procedural studio photography environment map (softboxes, overhead strip,
 * subtle emerald & lavender specular accent strips so optical glass AR coatings & chrome gleam).
 */
function createStudioEnvironment(
  renderer: THREE.WebGLRenderer,
  theme: StudioTheme
): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  const isDark = theme === 'dark';
  envScene.background = new THREE.Color(isDark ? '#0b0e14' : '#e6eaef');

  const addPanel = (
    w: number,
    h: number,
    color: string,
    intensity: number,
    pos: [number, number, number],
    lookAt: [number, number, number] = [0, 0, 0]
  ) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(...pos);
    mesh.lookAt(...lookAt);
    envScene.add(mesh);
  };

  // Overhead photography softbox
  addPanel(14, 10, '#ffffff', isDark ? 2.4 : 2.2, [0, 10, 1]);
  // Main front-right key softbox
  addPanel(9, 7, '#fff7ed', isDark ? 2.1 : 1.9, [9, 5, 7]);
  // Cool front-left studio fill strip
  addPanel(7, 9, '#dbeafe', isDark ? 1.4 : 1.5, [-9, 4, 6]);
  // Crisp back-left rim strip for chrome edge definition
  addPanel(4, 11, '#e0f2fe', isDark ? 2.6 : 1.6, [-7, 5, -9]);
  // Restrained optical accent strips (subtle emerald & soft violet for coated lens specular glints)
  addPanel(5, 2.2, '#86efac', isDark ? 1.25 : 0.85, [6, 8, -4]);
  addPanel(5, 2.2, '#c4b5fd', isDark ? 1.15 : 0.8, [-6, 8, 2]);
  // Soft bounce floor
  addPanel(24, 24, isDark ? '#1a202c' : '#d8dee6', 0.9, [0, -6, 0]);

  const rt = pmrem.fromScene(envScene, 0.035);
  pmrem.dispose();
  envScene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      (o as THREE.Mesh).geometry.dispose();
      ((o as THREE.Mesh).material as THREE.Material).dispose();
    }
  });
  return rt.texture;
}

/**
 * Radial studio floor texture with subtle vignette & laboratory bench hairline circle.
 */
function createFloorTexture(theme: StudioTheme): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;
  const isDark = theme === 'dark';

  const grad = ctx.createRadialGradient(512, 512, 30, 512, 512, 512);
  if (isDark) {
    grad.addColorStop(0.0, '#1c212c');
    grad.addColorStop(0.32, '#131720');
    grad.addColorStop(0.72, '#0c0f16');
    grad.addColorStop(1.0, '#090b10');
  } else {
    grad.addColorStop(0.0, '#f5f6f8');
    grad.addColorStop(0.4, '#ebeef2');
    grad.addColorStop(0.8, '#e1e5eb');
    grad.addColorStop(1.0, '#d8dde5');
  }
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 1024, 1024);

  // Ultra-subtle concentric studio bench calibration ticks
  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.07)' : 'rgba(51, 65, 85, 0.08)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(512, 512, 168, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = isDark ? 'rgba(148, 163, 184, 0.04)' : 'rgba(51, 65, 85, 0.045)';
  ctx.beginPath();
  ctx.arc(512, 512, 260, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export function createStudio(renderer: THREE.WebGLRenderer, initialTheme: StudioTheme): StudioRig {
  const scene = new THREE.Scene();

  const hemiLight = new THREE.HemisphereLight('#e2ecff', '#1e2430', 0.45);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight('#fff8ef', 2.1);
  keyLight.position.set(4.8, 7.6, 5.2);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 22;
  const d = 4.2;
  keyLight.shadow.camera.left = -d;
  keyLight.shadow.camera.right = d;
  keyLight.shadow.camera.top = d + 1.2;
  keyLight.shadow.camera.bottom = -d + 0.5;
  keyLight.shadow.bias = -0.00045;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const fillLight = new THREE.DirectionalLight('#c9ddf8', 0.85);
  fillLight.position.set(-5.5, 4.2, 3.6);
  scene.add(fillLight);

  const rimLight = new THREE.DirectionalLight('#d8f0ff', 1.35);
  rimLight.position.set(-3.2, 5.4, -5.8);
  scene.add(rimLight);

  // Seamless studio cyclorama floor disk
  const floorMat = new THREE.MeshStandardMaterial({
    roughness: 0.78,
    metalness: 0.08,
  });
  const floorMesh = new THREE.Mesh(new THREE.CircleGeometry(14, 72), floorMat);
  floorMesh.rotation.x = -Math.PI / 2;
  floorMesh.position.y = 0;
  floorMesh.receiveShadow = true;
  scene.add(floorMesh);

  // Subtle recessed laboratory turntable hairline ring around instrument footprint
  const pedestalRing = new THREE.Mesh(
    new THREE.RingGeometry(1.92, 1.945, 72),
    new THREE.MeshBasicMaterial({
      color: '#64748b',
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
    })
  );
  pedestalRing.rotation.x = -Math.PI / 2;
  pedestalRing.position.y = 0.002;
  scene.add(pedestalRing);

  // Pre-build both theme environment maps so theme switch is instantaneous & silky
  const envCache: Record<StudioTheme, THREE.Texture> = {
    dark: createStudioEnvironment(renderer, 'dark'),
    light: createStudioEnvironment(renderer, 'light'),
  };
  const floorTexCache: Record<StudioTheme, THREE.CanvasTexture> = {
    dark: createFloorTexture('dark'),
    light: createFloorTexture('light'),
  };

  const applyTheme = (theme: StudioTheme) => {
    const isDark = theme === 'dark';
    scene.background = new THREE.Color(isDark ? '#090b10' : '#dde2ea');
    scene.fog = new THREE.FogExp2(isDark ? '#090b10' : '#dde2ea', isDark ? 0.042 : 0.036);
    scene.environment = envCache[theme];
    scene.environmentIntensity = isDark ? 0.92 : 0.82;

    floorMat.map = floorTexCache[theme];
    floorMat.roughness = isDark ? 0.76 : 0.86;
    floorMat.metalness = isDark ? 0.12 : 0.03;
    floorMat.needsUpdate = true;

    hemiLight.color.set(isDark ? '#d8e6ff' : '#ffffff');
    hemiLight.groundColor.set(isDark ? '#1a202c' : '#cbd5e1');
    hemiLight.intensity = isDark ? 0.42 : 0.78;

    keyLight.intensity = isDark ? 2.15 : 1.75;
    fillLight.intensity = isDark ? 0.82 : 0.92;
    rimLight.intensity = isDark ? 1.45 : 0.75;

    (pedestalRing.material as THREE.MeshBasicMaterial).color.set(isDark ? '#94a3b8' : '#475569');
    (pedestalRing.material as THREE.MeshBasicMaterial).opacity = isDark ? 0.18 : 0.14;
  };

  applyTheme(initialTheme);

  const dispose = () => {
    envCache.dark.dispose();
    envCache.light.dispose();
    floorTexCache.dark.dispose();
    floorTexCache.light.dispose();
  };

  return {
    scene,
    keyLight,
    fillLight,
    rimLight,
    hemiLight,
    floorMesh,
    floorMat,
    pedestalRing,
    applyTheme,
    dispose,
  };
}
