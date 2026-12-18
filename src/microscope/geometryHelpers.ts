// compound-microscope-3d/src/microscope/geometryHelpers.ts
import * as THREE from 'three';

/**
 * Create a precision-turned biconvex, plano-convex, or meniscus optical lens via LatheGeometry.
 * Centered at Y = 0, optical axis along Y.
 */
export function createOpticalLensGeometry(
  radius: number,
  edgeThickness: number,
  topDome: number,
  bottomDome: number,
  radialSegments = 40
): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const halfEdge = edgeThickness * 0.5;
  const steps = 14;

  // Bottom surface: center (r=0) -> edge (r=radius)
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const r = radius * u;
    const y = -halfEdge - bottomDome * (1 - u * u);
    pts.push(new THREE.Vector2(r, y));
  }

  // Outer cylindrical bevel edge
  pts.push(new THREE.Vector2(radius, halfEdge));

  // Top surface: edge (r=radius) -> center (r=0)
  for (let i = steps; i >= 0; i--) {
    const u = i / steps;
    const r = radius * u;
    const y = halfEdge + topDome * (1 - u * u);
    pts.push(new THREE.Vector2(r, y));
  }

  const geo = new THREE.LatheGeometry(pts, radialSegments);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a machined toothed brass spur gear centered at origin, axis along Z.
 */
export function createSpurGearGeometry(
  pitchRadius: number,
  teeth: number,
  thickness: number,
  boreRadius = 0.02
): THREE.ExtrudeGeometry {
  const addendum = (pitchRadius * 2 * Math.PI) / (teeth * 4.2);
  const dedendum = addendum * 1.18;
  const rOuter = pitchRadius + addendum;
  const rRoot = Math.max(boreRadius + 0.015, pitchRadius - dedendum);

  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.18;
    const a2 = a0 + step * 0.3;
    const a3 = a0 + step * 0.52;
    const a4 = a0 + step * 0.64;

    const p0x = Math.cos(a0) * rRoot;
    const p0y = Math.sin(a0) * rRoot;
    if (i === 0) {
      shape.moveTo(p0x, p0y);
    } else {
      shape.lineTo(p0x, p0y);
    }
    shape.lineTo(Math.cos(a1) * rRoot, Math.sin(a1) * rRoot);
    shape.lineTo(Math.cos(a2) * rOuter, Math.sin(a2) * rOuter);
    shape.lineTo(Math.cos(a3) * rOuter, Math.sin(a3) * rOuter);
    shape.lineTo(Math.cos(a4) * rRoot, Math.sin(a4) * rRoot);
  }
  shape.closePath();

  if (boreRadius > 0.002) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, boreRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: Math.min(0.004, thickness * 0.12),
    bevelSize: Math.min(0.003, thickness * 0.08),
    bevelSegments: 2,
    curveSegments: 12,
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a vertical toothed brass focusing rack (teeth pointing toward -Z, rail along Y).
 */
export function createToothedRackGeometry(
  height: number,
  width: number,
  backDepth: number,
  toothDepth: number,
  toothCount: number
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const halfH = height * 0.5;
  const pitch = height / toothCount;

  // Profile in YZ plane (mapped as X=depth, Y=height before rotation)
  shape.moveTo(0, -halfH);
  shape.lineTo(backDepth, -halfH);

  for (let i = 0; i < toothCount; i++) {
    const y0 = -halfH + i * pitch;
    const y1 = y0 + pitch * 0.22;
    const y2 = y0 + pitch * 0.36;
    const y3 = y0 + pitch * 0.64;
    const y4 = y0 + pitch * 0.78;
    shape.lineTo(backDepth, y1);
    shape.lineTo(backDepth + toothDepth, y2);
    shape.lineTo(backDepth + toothDepth, y3);
    shape.lineTo(backDepth, y4);
  }
  shape.lineTo(backDepth, halfH);
  shape.lineTo(0, halfH);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.002,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -width * 0.5);
  // Rotate so X is width, Y is height, +Z is teeth direction (or flip to -Z)
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a precision helical coil spring along the Y axis.
 */
export function createHelicalSpringGeometry(
  coilRadius: number,
  wireRadius: number,
  height: number,
  turns: number,
  tubularSegments = 96
): THREE.TubeGeometry {
  class HelixCurve extends THREE.Curve<THREE.Vector3> {
    constructor() {
      super();
    }
    public getPoint(t: number, optionalTarget = new THREE.Vector3()): THREE.Vector3 {
      const angle = t * turns * Math.PI * 2;
      const y = (t - 0.5) * height;
      return optionalTarget.set(Math.cos(angle) * coilRadius, y, Math.sin(angle) * coilRadius);
    }
  }
  const curve = new HelixCurve();
  const geo = new THREE.TubeGeometry(curve, tubularSegments, wireRadius, 10, false);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a curved crescent iris diaphragm blade pivoted at local (0, 0, 0).
 * Thin blade in XZ plane so rotation around Y opens and closes the aperture.
 */
export function createIrisBladeGeometry(
  outerRadius: number,
  innerArcRadius: number,
  thickness = 0.0045
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  // Pivot is at (0, 0). Blade extends cleanly along a sweeping crescent arc.
  const len = outerRadius * 1.15;
  const w = outerRadius * 0.34;
  shape.moveTo(-w * 0.35, -w * 0.25);
  shape.quadraticCurveTo(len * 0.35, -w * 0.58, len, -w * 0.08);
  shape.quadraticCurveTo(len * 1.05, w * 0.24, len * 0.72, w * 0.42);
  shape.quadraticCurveTo(len * 0.32, innerArcRadius * 0.28, -w * 0.12, w * 0.36);
  shape.quadraticCurveTo(-w * 0.42, w * 0.14, -w * 0.35, -w * 0.25);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.0008,
    bevelSize: 0.0008,
    bevelSegments: 1,
    curveSegments: 18,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a 45-45-90 triangular optical prism centered near its centroid.
 */
export function createRightAnglePrismGeometry(leg: number, width: number): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const h = leg * 0.5;
  shape.moveTo(-h, -h);
  shape.lineTo(h, -h);
  shape.lineTo(-h, h);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: width,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
  });
  geo.translate(0, 0, -width * 0.5);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a realistic socket-head hex cap screw oriented along +Y (head on top).
 */
export function createHexScrewMesh(
  headRadius: number,
  headHeight: number,
  material: THREE.Material,
  recessMaterial: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const head = new THREE.Mesh(
    new THREE.CylinderGeometry(headRadius, headRadius * 0.96, headHeight, 18),
    material
  );
  head.position.y = headHeight * 0.5;
  group.add(head);

  const hexSocket = new THREE.Mesh(
    new THREE.CylinderGeometry(headRadius * 0.48, headRadius * 0.48, headHeight * 0.25, 6),
    recessMaterial
  );
  hexSocket.position.y = headHeight * 0.94;
  group.add(hexSocket);

  return group;
}

/**
 * Create a rounded rectangular plate with an optional circular central optical aperture hole.
 */
export function createRoundedPlateWithHole(
  width: number,
  depth: number,
  thickness: number,
  cornerRadius: number,
  holeRadius = 0,
  holeOffsetX = 0,
  holeOffsetZ = 0
): THREE.ExtrudeGeometry {
  const hw = width * 0.5;
  const hd = depth * 0.5;
  const r = Math.min(cornerRadius, hw * 0.45, hd * 0.45);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hd);
  shape.lineTo(hw - r, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + r);
  shape.lineTo(hw, hd - r);
  shape.quadraticCurveTo(hw, hd, hw - r, hd);
  shape.lineTo(-hw + r, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - r);
  shape.lineTo(-hw, -hd + r);
  shape.quadraticCurveTo(-hw, -hd, -hw + r, -hd);

  if (holeRadius > 0.001) {
    const hole = new THREE.Path();
    // Shape Y maps to -Z after rotateX(-PI/2)
    hole.absarc(holeOffsetX, -holeOffsetZ, holeRadius, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: Math.min(0.009, thickness * 0.18),
    bevelSize: Math.min(0.008, thickness * 0.15),
    bevelSegments: 3,
    curveSegments: 24,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Create a notched circular bronze detent index plate with 4 radial V-grooves at 90 deg.
 */
export function createDetentDiscGeometry(
  radius: number,
  thickness: number,
  notchDepth = 0.026,
  boreRadius = 0.06
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  const samples = 96;
  for (let i = 0; i <= samples; i++) {
    const angle = (i / samples) * Math.PI * 2;
    // 4 V-notches at 0, 90, 180, 270 degrees
    const mod = ((angle % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2);
    const distFromDetent = Math.min(mod, Math.PI / 2 - mod);
    const notchHalfWidth = 0.14;
    let r = radius;
    if (distFromDetent < notchHalfWidth) {
      const k = 1 - distFromDetent / notchHalfWidth;
      r -= notchDepth * k;
    }
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const hole = new THREE.Path();
  hole.absarc(0, 0, boreRadius, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.002,
    bevelSegments: 2,
  });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, -thickness * 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}
