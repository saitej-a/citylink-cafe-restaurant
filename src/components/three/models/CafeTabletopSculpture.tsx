import { useEffect, useState } from 'react';
import * as THREE from 'three';
import type { CafePBRMaterials } from '../types';
import { CAFE_SCULPTURE_METRICS } from '../types';

export interface CafeTabletopSculptureProps {
  materials: CafePBRMaterials;
  position?: [number, number, number];
  rotation?: [number, number, number];
}

const PLINTH_HEIGHT = 0.018;
const PLINTH_WIDTH = 0.23;
const PLINTH_DEPTH = 0.185;

const CUP_CENTER_X = -0.022;
const CUP_CENTER_Z = -0.004;

export const SCULPTURE_ANCHORS = {
  steamOrigin: [CUP_CENTER_X, CAFE_SCULPTURE_METRICS.steamOriginY, CUP_CENTER_Z] as [
    number,
    number,
    number,
  ],
  cremaRadius: CAFE_SCULPTURE_METRICS.cremaRadius,
  assemblyHeight: CAFE_SCULPTURE_METRICS.assemblyHeight,
} as const;

/**
 * Normalizes LatheGeometry pole normals along Y and welds seam normals at phi = 0 / 2pi
 * so 360-degree stoneware and crema surfaces shade without seam artifacts.
 */
function finalizeLatheNormals(geometry: THREE.BufferGeometry, poleNormalY: 1 | -1): void {
  geometry.computeVertexNormals();
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  if (!pos || !norm) return;

  const poleThresholdSq = 1e-10;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    if (x * x + z * z < poleThresholdSq) {
      norm.setXYZ(i, 0, poleNormalY, 0);
    }
  }

  // Average normals between first and last radial columns (phi = 0 and phi = 2*PI)
  const uv = geometry.attributes.uv;
  if (uv) {
    const startIndices: number[] = [];
    const endIndices: number[] = [];
    for (let i = 0; i < uv.count; i++) {
      const u = uv.getX(i);
      if (u < 1e-5) startIndices.push(i);
      else if (u > 1 - 1e-5) endIndices.push(i);
    }
    const count = Math.min(startIndices.length, endIndices.length);
    for (let k = 0; k < count; k++) {
      const a = startIndices[k];
      const b = endIndices[k];
      const nx = (norm.getX(a) + norm.getX(b)) * 0.5;
      const ny = (norm.getY(a) + norm.getY(b)) * 0.5;
      const nz = (norm.getZ(a) + norm.getZ(b)) * 0.5;
      const len = Math.hypot(nx, ny, nz) || 1;
      norm.setXYZ(a, nx / len, ny / len, nz / len);
      norm.setXYZ(b, nx / len, ny / len, nz / len);
    }
  }

  norm.needsUpdate = true;
}

/**
 * Samples a 2D (r, y) spline curve at `segments` intervals into THREE.Vector2 points.
 */
function sampleRadialSpline(
  anchors: Array<[number, number]>,
  segments: number,
  skipFirst = false,
): THREE.Vector2[] {
  const curve = new THREE.SplineCurve(anchors.map(([r, y]) => new THREE.Vector2(r, y)));
  const sampled = curve.getPoints(segments);
  return skipFirst ? sampled.slice(1) : sampled;
}

/**
 * Evaluates Y along a monotonically increasing-r curve (sorted by r) via linear interpolation.
 */
function evalProfileYAtRadius(points: THREE.Vector2[], rQuery: number): number {
  if (points.length === 0) return PLINTH_HEIGHT;
  if (rQuery <= points[0].x) return points[0].y;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const rMin = Math.min(a.x, b.x);
    const rMax = Math.max(a.x, b.x);
    if (rQuery >= rMin && rQuery <= rMax) {
      const span = b.x - a.x;
      if (Math.abs(span) < 1e-8) return a.y;
      const t = (rQuery - a.x) / span;
      return a.y + t * (b.y - a.y);
    }
  }
  return points[points.length - 1].y;
}

/**
 * Evaluates radius r along a monotonically increasing-y profile at height yQuery.
 */
function evalProfileRadiusAtY(points: THREE.Vector2[], yQuery: number): number {
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const yMin = Math.min(a.y, b.y);
    const yMax = Math.max(a.y, b.y);
    if (yQuery >= yMin && yQuery <= yMax) {
      const span = b.y - a.y;
      if (Math.abs(span) < 1e-8) return a.x;
      const t = (yQuery - a.y) / span;
      return a.x + t * (b.x - a.x);
    }
  }
  return points[points.length - 1].x;
}

/**
 * Builds the beveled architectural travertine plinth resting strictly on y = 0.000
 * with top face strictly at y = 0.018.
 */
function createTravertinePlinthGeometry(): THREE.ExtrudeGeometry {
  const bevelSize = 0.003;
  const bevelThickness = 0.003;
  const extrudeDepth = PLINTH_HEIGHT - 2 * bevelThickness; // 0.012m -> total height = 0.018m

  const halfW = PLINTH_WIDTH * 0.5 - bevelSize;
  const halfD = PLINTH_DEPTH * 0.5 - bevelSize;
  const cornerR = 0.022;

  const shape = new THREE.Shape();
  shape.moveTo(-halfW + cornerR, -halfD);
  shape.lineTo(halfW - cornerR, -halfD);
  shape.quadraticCurveTo(halfW, -halfD, halfW, -halfD + cornerR);
  shape.lineTo(halfW, halfD - cornerR);
  shape.quadraticCurveTo(halfW, halfD, halfW - cornerR, halfD);
  shape.lineTo(-halfW + cornerR, halfD);
  shape.quadraticCurveTo(-halfW, halfD, -halfW, halfD - cornerR);
  shape.lineTo(-halfW, -halfD + cornerR);
  shape.quadraticCurveTo(-halfW, -halfD, -halfW + cornerR, -halfD);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelSegments: 4,
    bevelSize,
    bevelThickness,
    curveSegments: 48,
  });

  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }

  // Apply box/triplanar UVs so top/bottom show stone slab face and sides/bevels carry horizontal strata
  const pos = geo.attributes.position;
  const norm = geo.attributes.normal;
  const uv = geo.attributes.uv;
  if (pos && norm && uv) {
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const ny = Math.abs(norm.getY(i));
      if (ny > 0.65) {
        const u = (x + PLINTH_WIDTH * 0.5) / PLINTH_WIDTH;
        const v = (z + PLINTH_DEPTH * 0.5) / PLINTH_DEPTH;
        uv.setXY(i, THREE.MathUtils.clamp(u, 0, 1), THREE.MathUtils.clamp(v, 0, 1));
      } else {
        const nx = Math.abs(norm.getX(i));
        const nz = Math.abs(norm.getZ(i));
        const horiz = nx > nz ? z / PLINTH_DEPTH + 0.5 : x / PLINTH_WIDTH + 0.5;
        const vert = (y / PLINTH_HEIGHT) * 0.28;
        uv.setXY(i, horiz, vert);
      }
    }
    uv.needsUpdate = true;
  }

  return geo;
}

/**
 * Builds a closed manifold sculpted brushed-brass demitasse spoon (concave oval bowl +
 * curved tapered spine) in local coordinates (x = length [0..0.092], z = width, y = up).
 */
function createDemitasseSpoonGeometry(): THREE.BufferGeometry {
  const length = 0.092;
  const uSegs = 64;
  const vSegs = 24;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const getHalfWidth = (u: number): number => {
    if (u <= 0.34) {
      // Smooth oval spoon bowl peaking at u ~ 0.16
      const t = u / 0.34;
      const oval = Math.sin(Math.PI * Math.pow(t, 0.85));
      return 0.0086 * oval + 0.0018 * Math.pow(t, 3);
    }
    if (u <= 0.44) {
      // Slender neck transition
      const t = (u - 0.34) / 0.1;
      const smooth = t * t * (3 - 2 * t);
      return THREE.MathUtils.lerp(0.0018, 0.0021, smooth);
    }
    // Architectural flared handle tapering gently to rounded tail
    const t = (u - 0.44) / 0.56;
    const flare = Math.sin(Math.PI * Math.pow(t, 0.72));
    return 0.0021 * (1 - t) + 0.0044 * flare;
  };

  const getThickness = (u: number): number => {
    const endPinch = Math.min(1, Math.sqrt(Math.max(0, Math.sin(Math.PI * u)) / 0.18));
    if (u <= 0.34) {
      const t = u / 0.34;
      return THREE.MathUtils.lerp(0.00065, 0.00175, Math.pow(t, 1.3)) * endPinch;
    }
    if (u <= 0.46) {
      return 0.0018 * endPinch;
    }
    const t = (u - 0.46) / 0.54;
    return THREE.MathUtils.lerp(0.0018, 0.0013, t) * endPinch;
  };

  const getSpineY = (u: number): number => {
    // Bowl dips gently downward, neck lifts cleanly over rim, tail settles gracefully
    if (u <= 0.34) {
      const t = u / 0.34;
      return -0.0018 * Math.sin(Math.PI * t);
    }
    const t = (u - 0.34) / 0.66;
    return 0.0016 * Math.sin(Math.PI * t * 0.95) - 0.0025 * Math.pow(t, 2);
  };

  const getBowlDepth = (u: number, xLatNorm: number): number => {
    if (u >= 0.34) return 0;
    const t = u / 0.34;
    const longEnv = Math.sin(Math.PI * t);
    const latEnv = Math.max(0, 1 - xLatNorm * xLatNorm);
    return 0.0029 * longEnv * latEnv;
  };

  for (let iu = 0; iu <= uSegs; iu++) {
    const u = iu / uSegs;
    const xPos = u * length;
    const hw = Math.max(1e-5, getHalfWidth(u));
    const th = getThickness(u);
    const spineY = getSpineY(u);

    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      const phi = v * Math.PI * 2;
      const latCos = Math.cos(phi); // -1..+1 across width
      const vertSin = Math.sin(phi); // +1 top, -1 bottom

      const zPos = hw * latCos;
      const bowlDrop = getBowlDepth(u, latCos);
      // Top surface is concave inside the bowl; bottom surface curves softly convex underneath
      const yOffset =
        vertSin >= 0
          ? 0.5 * th * Math.pow(vertSin, 0.7) - bowlDrop
          : 0.5 * th * -Math.pow(-vertSin, 0.7) - bowlDrop * 0.88;

      positions.push(xPos, spineY + yOffset, zPos);
      uvs.push(u, v);
    }
  }

  const stride = vSegs + 1;
  for (let iu = 0; iu < uSegs; iu++) {
    for (let iv = 0; iv < vSegs; iv++) {
      const a = iu * stride + iv;
      const b = (iu + 1) * stride + iv;
      const c = (iu + 1) * stride + (iv + 1);
      const d = iu * stride + (iv + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  // Weld lateral seam normals between iv = 0 and iv = vSegs
  const norm = geo.attributes.normal;
  const seamVec = new THREE.Vector3();
  for (let iu = 0; iu <= uSegs; iu++) {
    const i0 = iu * stride;
    const i1 = iu * stride + vSegs;
    seamVec
      .set(
        norm.getX(i0) + norm.getX(i1),
        norm.getY(i0) + norm.getY(i1),
        norm.getZ(i0) + norm.getZ(i1),
      )
      .normalize();
    norm.setXYZ(i0, seamVec.x, seamVec.y, seamVec.z);
    norm.setXYZ(i1, seamVec.x, seamVec.y, seamVec.z);
  }
  norm.needsUpdate = true;

  return geo;
}

/**
 * Builds a high-subdivision organic roasted coffee bean with a sculpted S-curved
 * central crease groove, grounded cleanly on y = 0 after applying its resting tilt.
 */
function createCoffeeBeanGeometry(
  lengthRadius: number,
  widthRadius: number,
  heightRadius: number,
  yaw: number,
  tiltX: number,
  tiltZ: number,
): THREE.BufferGeometry {
  const uSegs = 40;
  const vSegs = 40;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= uSegs; iu++) {
    const u = iu / uSegs;
    const theta = u * Math.PI; // 0 (pole -X) to PI (pole +X)
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);

    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      const phi = v * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      // Organic ovoid base
      const x = -lengthRadius * cosT;
      const z = widthRadius * sinT * cosP;
      let y = heightRadius * sinT * sinP;

      // Flatten underside subtly so bean rests naturally, dome top
      if (y < 0) {
        y *= 0.65;
      } else {
        y *= 1.05;
      }

      // Sculpted S-curved central crease along the dorsal/facing side (sinP > 0)
      if (sinP > 0) {
        const xNorm = x / lengthRadius; // -1..+1
        const sCurveCenterZ = 0.00072 * Math.sin(xNorm * Math.PI * 1.15);
        const distFromCrease = Math.abs(z - sCurveCenterZ);
        const axialWindow = Math.pow(Math.max(0, 1 - xNorm * xNorm), 0.7);
        const grooveWidth = 0.00068;
        const grooveDepth = 0.00145 * axialWindow * Math.pow(sinP, 1.5);
        const groove = grooveDepth * Math.exp(-Math.pow(distFromCrease / grooveWidth, 2));

        // Subtle raised ridge bordering each side of the cleft
        const lipOffset = Math.max(0, distFromCrease - grooveWidth * 0.85);
        const lip =
          0.00028 *
          axialWindow *
          Math.pow(sinP, 1.5) *
          Math.exp(-Math.pow(lipOffset / (grooveWidth * 1.1), 2));

        y = y - groove + lip;
      }

      positions.push(x, y, z);
      uvs.push(u, v);
    }
  }

  const stride = vSegs + 1;
  for (let iu = 0; iu < uSegs; iu++) {
    for (let iv = 0; iv < vSegs; iv++) {
      const a = iu * stride + iv;
      const b = (iu + 1) * stride + iv;
      const c = (iu + 1) * stride + (iv + 1);
      const d = iu * stride + (iv + 1);
      indices.push(a, b, d);
      indices.push(b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);

  // Bake unique organic orientation and ground min.y strictly at 0
  const euler = new THREE.Euler(tiltX, yaw, tiltZ, 'YXZ');
  geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(euler));
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  geo.computeVertexNormals();
  return geo;
}

interface CadSculptureBundle {
  plinthGeo: THREE.BufferGeometry;
  saucerExteriorGeo: THREE.BufferGeometry;
  saucerInteriorGeo: THREE.BufferGeometry;
  cupExteriorGeo: THREE.BufferGeometry;
  cupInteriorGeo: THREE.BufferGeometry;
  handleGeo: THREE.BufferGeometry;
  cremaGeo: THREE.BufferGeometry;
  spoonGeo: THREE.BufferGeometry;
  spoonOrigin: [number, number, number];
  spoonQuaternion: THREE.Quaternion;
  bean1Geo: THREE.BufferGeometry;
  bean2Geo: THREE.BufferGeometry;
  bean3Geo: THREE.BufferGeometry;
}

export function CafeTabletopSculpture({
  materials,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
}: CafeTabletopSculptureProps) {
  const [cad, setCad] = useState<CadSculptureBundle | null>(null);

  useEffect(() => {
    // 1. Beveled Travertine Stone Plinth (y = 0.000 .. 0.018)
    const plinthGeo = createTravertinePlinthGeometry();

    // 2. Recessed Ceramic Saucer (72 radial segments)
    // Exterior matte stoneware shell: center underside -> foot ring (y=0.018) -> wing -> rim apex
    const saucerFootInner = new THREE.Vector2(0.0245, 0.018);
    const saucerFootOuter = new THREE.Vector2(0.0275, 0.018);
    const saucerRimApex = new THREE.Vector2(0.0616, 0.0382);

    const saucerExteriorPoints: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.0198),
      new THREE.Vector2(0.012, 0.0196),
      new THREE.Vector2(0.023, 0.019),
      saucerFootInner,
      new THREE.Vector2(0.026, 0.018),
      saucerFootOuter,
      ...sampleRadialSpline(
        [
          [0.0275, 0.018],
          [0.031, 0.0192],
          [0.041, 0.0234],
          [0.0525, 0.0295],
          [0.0604, 0.0348],
          [0.062, 0.0372],
          [saucerRimApex.x, saucerRimApex.y],
        ],
        28,
        true,
      ),
    ];

    const saucerExteriorGeo = new THREE.LatheGeometry(saucerExteriorPoints, 72);
    finalizeLatheNormals(saucerExteriorGeo, -1);

    // Interior glossy glazed dish: rim apex -> rolled lip -> wing -> central cup well floor (y=0.0235)
    const saucerWellFloorY = 0.0235;
    const saucerInteriorPoints: THREE.Vector2[] = [
      ...sampleRadialSpline(
        [
          [saucerRimApex.x, saucerRimApex.y],
          [0.0603, 0.0377],
          [0.052, 0.0338],
          [0.04, 0.0291],
          [0.0288, 0.0256],
          [0.0236, 0.0243],
          [0.0215, saucerWellFloorY],
        ],
        28,
        false,
      ),
      new THREE.Vector2(0.012, saucerWellFloorY),
      new THREE.Vector2(0.0, saucerWellFloorY),
    ];

    const saucerInteriorGeo = new THREE.LatheGeometry(saucerInteriorPoints, 72);
    finalizeLatheNormals(saucerInteriorGeo, 1);

    // 3. Thick-Walled Espresso Cup (72 radial segments, ~0.0045m wall thickness)
    // Foot ring rests squarely on saucerWellFloorY = 0.0235; rim apex at y = 0.1150
    const cupRimApex = new THREE.Vector2(0.03305, CAFE_SCULPTURE_METRICS.assemblyHeight);
    const cupOuterBodyPoints = sampleRadialSpline(
      [
        [0.0198, saucerWellFloorY],
        [0.021, 0.0265],
        [0.024, 0.037],
        [0.0272, 0.053],
        [0.0306, 0.074],
        [0.033, CAFE_SCULPTURE_METRICS.steamOriginY], // 0.0285 + 0.0045 = 0.0330
        [0.0343, 0.1075],
        [0.0352, 0.1128],
        [0.0348, 0.1142],
        [cupRimApex.x, cupRimApex.y],
      ],
      34,
      true,
    );

    const cupExteriorPoints: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.0248),
      new THREE.Vector2(0.011, 0.0246),
      new THREE.Vector2(0.0164, 0.024),
      new THREE.Vector2(0.0172, saucerWellFloorY),
      new THREE.Vector2(0.0185, saucerWellFloorY),
      new THREE.Vector2(0.0198, saucerWellFloorY),
      ...cupOuterBodyPoints,
    ];

    const cupExteriorGeo = new THREE.LatheGeometry(cupExteriorPoints, 72);
    finalizeLatheNormals(cupExteriorGeo, -1);

    // Cup interior glossy glaze meeting rim apex cleanly
    const cupInnerWallPoints = sampleRadialSpline(
      [
        [cupRimApex.x, cupRimApex.y],
        [0.0314, 0.1143],
        [0.0307, 0.1128], // 0.0352 - 0.0307 = 0.0045m wall thickness
        [0.0298, 0.1075],
        [0.02868, CAFE_SCULPTURE_METRICS.steamOriginY + 0.0012],
        [CAFE_SCULPTURE_METRICS.cremaRadius, CAFE_SCULPTURE_METRICS.steamOriginY],
        [0.0262, 0.075],
        [0.0226, 0.055],
        [0.017, 0.041],
        [0.0095, 0.0352],
        [0.0, 0.034],
      ],
      34,
      false,
    );

    const cupInteriorGeo = new THREE.LatheGeometry(cupInnerWallPoints, 72);
    finalizeLatheNormals(cupInteriorGeo, 1);

    // 4. Swept Ergonomic Handle (TubeGeometry 48x20 embedded ~1.6mm into outer cup wall)
    const yHandleTop = 0.101;
    const yHandleBot = 0.048;
    const rOuterTop = evalProfileRadiusAtY(cupOuterBodyPoints, yHandleTop);
    const rOuterMid = evalProfileRadiusAtY(cupOuterBodyPoints, 0.072);
    const rOuterBot = evalProfileRadiusAtY(cupOuterBodyPoints, yHandleBot);

    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(rOuterTop - 0.0016, yHandleTop, 0),
      new THREE.Vector3(rOuterTop + 0.0105, 0.105, 0),
      new THREE.Vector3(rOuterTop + 0.0225, 0.092, 0),
      new THREE.Vector3(rOuterMid + 0.0205, 0.072, 0),
      new THREE.Vector3(rOuterBot + 0.0095, 0.0535, 0),
      new THREE.Vector3(rOuterBot - 0.0016, yHandleBot, 0),
    ]);

    const handleGeo = new THREE.TubeGeometry(handleCurve, 48, 0.0043, 20, false);
    handleGeo.computeVertexNormals();

    // 5. Concave Espresso Crema Meniscus (LatheGeometry 64 radial segments, +0.0012m cling)
    const cremaY = CAFE_SCULPTURE_METRICS.steamOriginY;
    const cremaClingY = cremaY + 0.0012;
    const rInnerAtCling = evalProfileRadiusAtY(cupInnerWallPoints, cremaClingY) - 0.00005;

    const cremaPoints: THREE.Vector2[] = [
      new THREE.Vector2(rInnerAtCling - 0.0002, cremaY - 0.001),
      ...sampleRadialSpline(
        [
          [rInnerAtCling, cremaClingY],
          [rInnerAtCling - 0.0007, cremaY + 0.00075],
          [CAFE_SCULPTURE_METRICS.cremaRadius - 0.0028, cremaY + 0.00032],
          [0.019, cremaY + 0.00009],
          [0.009, cremaY + 0.00002],
          [0.0, cremaY],
        ],
        20,
        false,
      ),
    ];

    const cremaGeo = new THREE.LatheGeometry(cremaPoints, 64);
    finalizeLatheNormals(cremaGeo, 1);

    // Remap crema UVs planarly across the disc so the radial tiger-striping map centers cleanly
    const cremaUv = cremaGeo.attributes.uv;
    const cremaPos = cremaGeo.attributes.position;
    if (cremaUv && cremaPos) {
      const invDiam = 1 / (2 * rInnerAtCling);
      for (let i = 0; i < cremaPos.count; i++) {
        cremaUv.setXY(
          i,
          0.5 + cremaPos.getX(i) * invDiam,
          0.5 + cremaPos.getZ(i) * invDiam,
        );
      }
      cremaUv.needsUpdate = true;
    }

    // 6. Curved Brushed-Brass Demitasse Spoon resting physically on saucer wing & lip
    const spoonGeo = createDemitasseSpoonGeometry();

    // Compute exact two-point physical placement across front-right saucer chord
    // Chord frame relative to cup center: normal n = (cos(a), sin(a)), tangent t = (sin(a), -cos(a))
    const chordAngle = 0.96;
    const dPerp = 0.043;
    const nx = Math.cos(chordAngle);
    const nz = Math.sin(chordAngle);
    const tx = Math.sin(chordAngle);
    const tz = -Math.cos(chordAngle);
    const sStart = -0.036; // bowl tip parameter along chord

    // Sort saucer interior points monotonically in r for accurate surface evaluation
    const saucerTopSorted = [...saucerInteriorPoints].sort((a, b) => a.x - b.x);

    const spoonPosAttr = spoonGeo.attributes.position;
    let yBowlContact = 0;
    let sBowlContact = 0.018;
    let yRimContact = 0;
    let sRimContact = 0.078;

    // Sample spoon underside clearances along bowl zone (x_s < 0.042) and rim zone (x_s > 0.064)
    let bestBowlGap = -Infinity;
    let bestRimGap = -Infinity;

    for (let i = 0; i < spoonPosAttr.count; i++) {
      const lx = spoonPosAttr.getX(i);
      const ly = spoonPosAttr.getY(i);
      const lz = spoonPosAttr.getZ(i);
      const sCoord = sStart + lx;
      const wx = dPerp * nx + sCoord * tx + lz * nx;
      const wz = dPerp * nz + sCoord * tz + lz * nz;
      const rFromCup = Math.hypot(wx, wz);

      if (rFromCup <= saucerRimApex.x + 0.001) {
        const ySaucer = evalProfileYAtRadius(saucerTopSorted, rFromCup);
        const requiredBase = ySaucer - ly;
        if (lx < 0.045 && requiredBase > bestBowlGap) {
          bestBowlGap = requiredBase;
          yBowlContact = requiredBase;
          sBowlContact = lx;
        } else if (lx >= 0.062 && requiredBase > bestRimGap) {
          bestRimGap = requiredBase;
          yRimContact = requiredBase;
          sRimContact = lx;
        }
      }
    }

    const spoonSlope = (yRimContact - yBowlContact) / Math.max(0.01, sRimContact - sBowlContact);
    let spoonYOffset = yBowlContact - spoonSlope * sBowlContact;

    const spoonPitch = Math.atan(spoonSlope);
    const spoonYaw = Math.atan2(-tz, tx);
    const spoonQuaternion = new THREE.Quaternion()
      .setFromAxisAngle(new THREE.Vector3(0, 1, 0), spoonYaw)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), spoonPitch));

    // Final safety pass using the exact quaternion transform against saucer surface
    const vTmp = new THREE.Vector3();
    for (let i = 0; i < spoonPosAttr.count; i++) {
      vTmp
        .set(spoonPosAttr.getX(i), spoonPosAttr.getY(i), spoonPosAttr.getZ(i))
        .applyQuaternion(spoonQuaternion);
      const wx = dPerp * nx + sStart * tx + vTmp.x;
      const wz = dPerp * nz + sStart * tz + vTmp.z;
      const rFromCup = Math.hypot(wx, wz);
      if (rFromCup <= saucerRimApex.x + 0.0012) {
        const ySaucer = evalProfileYAtRadius(saucerTopSorted, rFromCup);
        const ySpoon = spoonYOffset + vTmp.y;
        if (ySpoon < ySaucer) {
          spoonYOffset += ySaucer - ySpoon + 0.00004;
        }
      }
    }

    const spoonOrigin: [number, number, number] = [
      CUP_CENTER_X + dPerp * nx + sStart * tx,
      spoonYOffset,
      CUP_CENTER_Z + dPerp * nz + sStart * tz,
    ];

    // 7. 3 Sculpted Roasted Coffee Beans resting flush on travertine plinth (y = 0.018)
    const bean1Geo = createCoffeeBeanGeometry(0.0054, 0.0039, 0.0025, 0.42, 0.08, -0.05);
    const bean2Geo = createCoffeeBeanGeometry(0.0051, 0.0038, 0.0024, -0.88, -0.06, 0.11);
    const bean3Geo = createCoffeeBeanGeometry(0.0056, 0.004, 0.0026, 1.52, 0.04, 0.08);

    const allGeometries: THREE.BufferGeometry[] = [
      plinthGeo,
      saucerExteriorGeo,
      saucerInteriorGeo,
      cupExteriorGeo,
      cupInteriorGeo,
      handleGeo,
      cremaGeo,
      spoonGeo,
      bean1Geo,
      bean2Geo,
      bean3Geo,
    ];

    setCad({
      plinthGeo,
      saucerExteriorGeo,
      saucerInteriorGeo,
      cupExteriorGeo,
      cupInteriorGeo,
      handleGeo,
      cremaGeo,
      spoonGeo,
      spoonOrigin,
      spoonQuaternion,
      bean1Geo,
      bean2Geo,
      bean3Geo,
    });

    return () => {
      setCad(null);
      for (const geo of allGeometries) {
        geo.dispose();
      }
    };
  }, []);

  if (!cad) return null;

  return (
    <group position={position} rotation={rotation}>
      {/* Beveled Travertine Stone Plinth (y = 0.000 .. 0.018) */}
      <mesh geometry={cad.plinthGeo} material={materials.travertine} castShadow receiveShadow />

      {/* Cup, Saucer, Handle & Espresso Crema Assembly */}
      <group position={[CUP_CENTER_X, 0, CUP_CENTER_Z]}>
        <mesh
          geometry={cad.saucerExteriorGeo}
          material={materials.stonewareExterior}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={cad.saucerInteriorGeo}
          material={materials.stonewareGlaze}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={cad.cupExteriorGeo}
          material={materials.stonewareExterior}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={cad.cupInteriorGeo}
          material={materials.stonewareGlaze}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={cad.handleGeo}
          material={materials.stonewareExterior}
          rotation={[0, -0.35, 0]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={cad.cremaGeo}
          material={materials.espressoCrema}
          receiveShadow
        />
      </group>

      {/* Curved Brushed-Brass Demitasse Spoon resting cleanly on saucer wing & rim */}
      <mesh
        geometry={cad.spoonGeo}
        material={materials.agedBrass}
        position={cad.spoonOrigin}
        quaternion={cad.spoonQuaternion}
        castShadow
        receiveShadow
      />

      {/* 3 Sculpted Roasted Coffee Beans resting flush on plinth top (y = 0.018) */}
      <mesh
        geometry={cad.bean1Geo}
        material={materials.roastedBean}
        position={[0.078, PLINTH_HEIGHT, 0.015]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={cad.bean2Geo}
        material={materials.roastedBean}
        position={[0.094, PLINTH_HEIGHT, 0.03]}
        castShadow
        receiveShadow
      />
      <mesh
        geometry={cad.bean3Geo}
        material={materials.roastedBean}
        position={[0.08, PLINTH_HEIGHT, 0.054]}
        castShadow
        receiveShadow
      />
    </group>
  );
}
