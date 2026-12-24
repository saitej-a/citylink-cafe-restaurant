import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { HospitalityPBRMaterials } from '../types';

export interface StoryPropsSculptureProps {
  materials: HospitalityPBRMaterials;
  activeChapter: number;
  reducedMotion?: boolean;
}

const PLINTH_HEIGHT = 0.016;
const PLINTH_WIDTH = 0.255;
const PLINTH_DEPTH = 0.195;

type PoleNormalMode = 1 | -1 | 'bottom-neg-top-pos';

/**
 * Normalizes LatheGeometry pole normals along Y and welds seam normals at phi = 0 / 2pi
 * so 360-degree ceramic, glass, and brass surfaces shade without seam artifacts.
 */
function finalizeLatheNormals(geometry: THREE.BufferGeometry, poleMode: PoleNormalMode): void {
  geometry.computeVertexNormals();
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  if (!pos || !norm) return;

  const poleThresholdSq = 1e-10;
  let midPoleY = 0;
  if (poleMode === 'bottom-neg-top-pos') {
    let minPoleY = Infinity;
    let maxPoleY = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      if (x * x + z * z < poleThresholdSq) {
        const y = pos.getY(i);
        if (y < minPoleY) minPoleY = y;
        if (y > maxPoleY) maxPoleY = y;
      }
    }
    midPoleY = (minPoleY + maxPoleY) * 0.5;
  }

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    if (x * x + z * z < poleThresholdSq) {
      const signY =
        poleMode === 'bottom-neg-top-pos' ? (pos.getY(i) <= midPoleY ? -1 : 1) : poleMode;
      norm.setXYZ(i, 0, signY, 0);
    }
  }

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
 * Welds longitudinal seam normals on a TubeGeometry (j = 0 and j = radialSegments).
 */
function finalizeTubeNormals(
  geometry: THREE.BufferGeometry,
  tubularSegments: number,
  radialSegments: number,
): void {
  geometry.computeVertexNormals();
  const norm = geometry.attributes.normal;
  if (!norm) return;
  const stride = radialSegments + 1;
  const seam = new THREE.Vector3();
  for (let i = 0; i <= tubularSegments; i++) {
    const i0 = i * stride;
    const i1 = i * stride + radialSegments;
    if (i1 >= norm.count) break;
    seam
      .set(
        norm.getX(i0) + norm.getX(i1),
        norm.getY(i0) + norm.getY(i1),
        norm.getZ(i0) + norm.getZ(i1),
      )
      .normalize();
    norm.setXYZ(i0, seam.x, seam.y, seam.z);
    norm.setXYZ(i1, seam.x, seam.y, seam.z);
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
 * Applies triplanar/box UVs to an ExtrudeGeometry aligned on XZ with height Y.
 */
function applyBoxTriplanarUVs(
  geometry: THREE.BufferGeometry,
  width: number,
  depth: number,
  height: number,
  verticalScale = 1,
): void {
  const pos = geometry.attributes.position;
  const norm = geometry.attributes.normal;
  const uv = geometry.attributes.uv;
  if (!pos || !norm || !uv) return;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = Math.abs(norm.getY(i));
    if (ny > 0.65) {
      const u = (x + width * 0.5) / Math.max(width, 1e-4);
      const v = (z + depth * 0.5) / Math.max(depth, 1e-4);
      uv.setXY(i, THREE.MathUtils.clamp(u, 0, 1), THREE.MathUtils.clamp(v, 0, 1));
    } else {
      const nx = Math.abs(norm.getX(i));
      const nz = Math.abs(norm.getZ(i));
      const horiz = nx > nz ? z / Math.max(depth, 1e-4) + 0.5 : x / Math.max(width, 1e-4) + 0.5;
      const vert = (y / Math.max(height, 1e-4)) * verticalScale;
      uv.setXY(i, horiz, vert);
    }
  }
  uv.needsUpdate = true;
}

/**
 * Builds the beveled architectural travertine coaster/plinth resting strictly on y = 0.000
 * with top face strictly at y = 0.016.
 */
function createTravertineCoasterGeometry(): THREE.ExtrudeGeometry {
  const bevelSize = 0.003;
  const bevelThickness = 0.003;
  const extrudeDepth = PLINTH_HEIGHT - 2 * bevelThickness;

  const halfW = PLINTH_WIDTH * 0.5 - bevelSize;
  const halfD = PLINTH_DEPTH * 0.5 - bevelSize;
  const cornerR = 0.024;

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
  geo.computeVertexNormals();
  applyBoxTriplanarUVs(geo, PLINTH_WIDTH, PLINTH_DEPTH, PLINTH_HEIGHT, 0.28);

  return geo;
}

/**
 * Creates a chamfered beveled organic ice cube via ExtrudeGeometry, centered at origin.
 */
function createChamferedIceCubeGeometry(size: number, cornerRadius: number): THREE.ExtrudeGeometry {
  const bevel = size * 0.14;
  const half = size * 0.5 - bevel;
  const r = Math.min(cornerRadius, half * 0.65);
  const depth = size - 2 * bevel;

  const shape = new THREE.Shape();
  shape.moveTo(-half + r, -half);
  shape.lineTo(half - r, -half);
  shape.quadraticCurveTo(half, -half, half, -half + r);
  shape.lineTo(half, half - r);
  shape.quadraticCurveTo(half, half, half - r, half);
  shape.lineTo(-half + r, half);
  shape.quadraticCurveTo(-half, half, -half, half - r);
  shape.lineTo(-half, -half + r);
  shape.quadraticCurveTo(-half, -half, -half + r, -half);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize: bevel,
    bevelThickness: bevel,
    curveSegments: 16,
  });

  geo.center();
  geo.computeVertexNormals();
  applyBoxTriplanarUVs(geo, size, size, size, 1);
  return geo;
}

/**
 * Remaps a disc-like LatheGeometry (meniscus) to planar UVs in [0, 1]^2.
 */
function applyPlanarDiscUVs(geometry: THREE.BufferGeometry, outerRadius: number): void {
  const uv = geometry.attributes.uv;
  const pos = geometry.attributes.position;
  if (!uv || !pos) return;
  const invDiam = 1 / Math.max(2 * outerRadius, 1e-4);
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, 0.5 + pos.getX(i) * invDiam, 0.5 + pos.getZ(i) * invDiam);
  }
  uv.needsUpdate = true;
}

interface StoryPropsBundle {
  plinthGeo: THREE.BufferGeometry;

  // Chapter 0: Morning Brews (Pour-over dripper + Glass server carafe + Ceramic crema cup)
  carafeGeo: THREE.BufferGeometry;
  carafeCollarGeo: THREE.BufferGeometry;
  carafeHandleGeo: THREE.BufferGeometry;
  carafeCoffeeGeo: THREE.BufferGeometry;
  dripperExteriorGeo: THREE.BufferGeometry;
  dripperInteriorGeo: THREE.BufferGeometry;
  dripperHandleGeo: THREE.BufferGeometry;
  dripperBloomGeo: THREE.BufferGeometry;
  morningCupExteriorGeo: THREE.BufferGeometry;
  morningCupInteriorGeo: THREE.BufferGeometry;
  morningCupHandleGeo: THREE.BufferGeometry;
  morningCupCremaGeo: THREE.BufferGeometry;

  // Chapter 1: Afternoon Gatherings (Fluted iced-coffee glass + liquid + 3 ice cubes + brass straw)
  icedGlassGeo: THREE.BufferGeometry;
  icedLiquidGeo: THREE.BufferGeometry;
  iceCube1Geo: THREE.BufferGeometry;
  iceCube2Geo: THREE.BufferGeometry;
  iceCube3Geo: THREE.BufferGeometry;
  brassStrawGeo: THREE.BufferGeometry;

  // Chapter 2: Evening Ambience (Pendant dome + filament bulb + dinner plate + carafe)
  pendantDomeGeo: THREE.BufferGeometry;
  pendantSocketGeo: THREE.BufferGeometry;
  pendantStemGeo: THREE.BufferGeometry;
  filamentBulbGeo: THREE.BufferGeometry;
  dinnerPlateExteriorGeo: THREE.BufferGeometry;
  dinnerPlateInteriorGeo: THREE.BufferGeometry;
  eveningCarafeGeo: THREE.BufferGeometry;
  eveningCarafeLiquidGeo: THREE.BufferGeometry;
}

function applyChapterMotion(group: THREE.Group | null, weight: number): void {
  if (!group) return;
  if (weight <= 0.002) {
    group.visible = false;
    return;
  }
  group.visible = true;
  const eased = 1 - Math.pow(1 - weight, 2.2);
  const s = THREE.MathUtils.clamp(eased, 0.001, 1);
  group.scale.setScalar(s);
  group.position.y = PLINTH_HEIGHT + (1 - eased) * 0.018;
}

export function StoryPropsSculpture({
  materials,
  activeChapter,
  reducedMotion = false,
}: StoryPropsSculptureProps) {
  const [cad, setCad] = useState<StoryPropsBundle | null>(null);

  const ch0Ref = useRef<THREE.Group>(null);
  const ch1Ref = useRef<THREE.Group>(null);
  const ch2Ref = useRef<THREE.Group>(null);
  const eveningLightRef = useRef<THREE.PointLight>(null);

  const clampedChapter = Math.max(0, Math.min(2, Math.round(activeChapter)));
  const weightsRef = useRef<[number, number, number]>([
    clampedChapter === 0 ? 1 : 0,
    clampedChapter === 1 ? 1 : 0,
    clampedChapter === 2 ? 1 : 0,
  ]);

  useEffect(() => {
    // 0. Beveled Travertine Coaster Plinth (y = 0.000 .. 0.016)
    const plinthGeo = createTravertineCoasterGeometry();

    // =========================================================================
    // CHAPTER 0: 01 MORNING BREWS (Pour-over server + V-dripper + Crema cup)
    // =========================================================================
    // All local Y coordinates rest cleanly on y = 0 (mounted at y = PLINTH_HEIGHT).
    const carafeOuterWall = sampleRadialSpline(
      [
        [0.023, 0.0],
        [0.03, 0.004],
        [0.042, 0.02],
        [0.0435, 0.038],
        [0.0345, 0.06],
        [0.024, 0.078],
        [0.0243, 0.092],
        [0.0282, 0.103],
        [0.0298, 0.106],
        [0.0286, 0.1075],
      ],
      34,
      true,
    );

    const carafePoints: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.0012),
      new THREE.Vector2(0.015, 0.0009),
      new THREE.Vector2(0.023, 0.0),
      ...carafeOuterWall,
      ...sampleRadialSpline(
        [
          [0.0286, 0.1075],
          [0.0274, 0.1062],
          [0.0258, 0.103],
          [0.0218, 0.092],
          [0.0215, 0.078],
          [0.0318, 0.06],
          [0.0408, 0.038],
          [0.0392, 0.02],
          [0.0265, 0.0062],
          [0.013, 0.0046],
          [0.0, 0.0044],
        ],
        34,
        false,
      ),
    ];

    const carafeGeo = new THREE.LatheGeometry(carafePoints, 72);
    finalizeLatheNormals(carafeGeo, 'bottom-neg-top-pos');

    // Machined brushed-brass collar band around carafe waist
    const collarR1 = evalProfileRadiusAtY(carafeOuterWall, 0.076) + 0.0002;
    const collarR2 = evalProfileRadiusAtY(carafeOuterWall, 0.09) + 0.0002;
    const carafeCollarPoints: THREE.Vector2[] = [
      new THREE.Vector2(collarR1 - 0.0004, 0.076),
      new THREE.Vector2(collarR1 + 0.0012, 0.0765),
      new THREE.Vector2(collarR1 + 0.0014, 0.083),
      new THREE.Vector2(collarR2 + 0.0012, 0.0895),
      new THREE.Vector2(collarR2 - 0.0004, 0.09),
    ];
    const carafeCollarGeo = new THREE.LatheGeometry(carafeCollarPoints, 64);
    finalizeLatheNormals(carafeCollarGeo, 1);

    // Swept glass ear handle embedded ~1.5mm into carafe neck & belly
    const hTopR = evalProfileRadiusAtY(carafeOuterWall, 0.085);
    const hMidR = evalProfileRadiusAtY(carafeOuterWall, 0.056);
    const hBotR = evalProfileRadiusAtY(carafeOuterWall, 0.03);
    const carafeHandleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(hTopR - 0.0015, 0.085, 0),
      new THREE.Vector3(hTopR + 0.014, 0.087, 0),
      new THREE.Vector3(hMidR + 0.021, 0.062, 0),
      new THREE.Vector3(hBotR + 0.013, 0.037, 0),
      new THREE.Vector3(hBotR - 0.0015, 0.03, 0),
    ]);
    const carafeHandleGeo = new THREE.TubeGeometry(carafeHandleCurve, 44, 0.0034, 18, false);
    finalizeTubeNormals(carafeHandleGeo, 44, 18);

    // Brewed coffee pool inside server carafe
    const coffeeLevelY = 0.043;
    const coffeeClingY = coffeeLevelY + 0.001;
    const carafeCoffeePoints: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.0047),
      new THREE.Vector2(0.025, 0.0066),
      new THREE.Vector2(0.0386, 0.02),
      new THREE.Vector2(0.0404, 0.038),
      new THREE.Vector2(0.0391, coffeeClingY),
      new THREE.Vector2(0.038, coffeeLevelY + 0.0005),
      new THREE.Vector2(0.029, coffeeLevelY + 0.0001),
      new THREE.Vector2(0.0, coffeeLevelY),
    ];
    const carafeCoffeeGeo = new THREE.LatheGeometry(carafeCoffeePoints, 64);
    finalizeLatheNormals(carafeCoffeeGeo, 'bottom-neg-top-pos');

    // Stoneware Pour-Over Dripper seated cleanly on carafe lip (collar y = 0.1075, top y = 0.1641)
    const dripperLift = 0.0041;
    const dripperRimApex = new THREE.Vector2(0.045, 0.16 + dripperLift);
    const dripperOuterBody = sampleRadialSpline(
      [
        [0.0315, 0.105 + dripperLift],
        [0.018, 0.107 + dripperLift],
        [0.022, 0.115 + dripperLift],
        [0.03, 0.128 + dripperLift],
        [0.0388, 0.144 + dripperLift],
        [0.0446, 0.1555 + dripperLift],
        [0.0458, 0.1586 + dripperLift],
        [dripperRimApex.x, dripperRimApex.y],
      ],
      30,
      true,
    );
    const dripperExteriorPoints: THREE.Vector2[] = [
      new THREE.Vector2(0.006, 0.1035),
      new THREE.Vector2(0.0195, 0.1035),
      new THREE.Vector2(0.0225, 0.1075),
      new THREE.Vector2(0.0325, 0.1075),
      new THREE.Vector2(0.0332, 0.1086),
      new THREE.Vector2(0.0315, 0.105 + dripperLift),
      ...dripperOuterBody,
    ];
    const dripperExteriorGeo = new THREE.LatheGeometry(dripperExteriorPoints, 72);
    finalizeLatheNormals(dripperExteriorGeo, -1);

    const dripperInteriorPoints: THREE.Vector2[] = [
      ...sampleRadialSpline(
        [
          [dripperRimApex.x, dripperRimApex.y],
          [0.0432, 0.1592 + dripperLift],
          [0.042, 0.157 + dripperLift],
          [0.0355, 0.144 + dripperLift],
          [0.0262, 0.128 + dripperLift],
          [0.0178, 0.1145 + dripperLift],
          [0.0115, 0.1075],
          [0.006, 0.1035],
        ],
        28,
        false,
      ),
    ];
    const dripperInteriorGeo = new THREE.LatheGeometry(dripperInteriorPoints, 72);
    finalizeLatheNormals(dripperInteriorGeo, 1);

    // Swept dripper side handle
    const dTopR = evalProfileRadiusAtY(dripperOuterBody, 0.15 + dripperLift);
    const dBotR = evalProfileRadiusAtY(dripperOuterBody, 0.118 + dripperLift);
    const dripperHandleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(dTopR - 0.0015, 0.15 + dripperLift, 0),
      new THREE.Vector3(dTopR + 0.012, 0.151 + dripperLift, 0),
      new THREE.Vector3(dTopR + 0.016, 0.134 + dripperLift, 0),
      new THREE.Vector3(dBotR + 0.011, 0.12 + dripperLift, 0),
      new THREE.Vector3(dBotR - 0.0015, 0.118 + dripperLift, 0),
    ]);
    const dripperHandleGeo = new THREE.TubeGeometry(dripperHandleCurve, 40, 0.0032, 18, false);
    finalizeTubeNormals(dripperHandleGeo, 40, 18);

    // Coffee bloom mound inside dripper cone
    const bloomRadius = 0.027;
    const bloomPoints = sampleRadialSpline(
      [
        [bloomRadius - 0.0005, 0.127 + dripperLift],
        [bloomRadius, 0.1306 + dripperLift],
        [0.02, 0.1322 + dripperLift],
        [0.01, 0.1338 + dripperLift],
        [0.0, 0.1345 + dripperLift],
      ],
      20,
      false,
    );
    const dripperBloomGeo = new THREE.LatheGeometry(bloomPoints, 64);
    finalizeLatheNormals(dripperBloomGeo, 1);
    applyPlanarDiscUVs(dripperBloomGeo, bloomRadius);

    // Companion Ceramic Crema Cup resting at local y = 0 (crema at y = 0.056 -> world 0.072)
    const mCupRim = new THREE.Vector2(0.0308, 0.066);
    const mCupOuter = sampleRadialSpline(
      [
        [0.019, 0.0],
        [0.0215, 0.006],
        [0.0268, 0.024],
        [0.0305, 0.048],
        [0.0322, 0.061],
        [0.0318, 0.0645],
        [mCupRim.x, mCupRim.y],
      ],
      30,
      true,
    );
    const morningCupExteriorGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0014),
        new THREE.Vector2(0.012, 0.001),
        new THREE.Vector2(0.016, 0.0),
        new THREE.Vector2(0.019, 0.0),
        ...mCupOuter,
      ],
      72,
    );
    finalizeLatheNormals(morningCupExteriorGeo, -1);

    const mCremaY = 0.056;
    const mCremaRadius = 0.0265;
    const mCupInner = sampleRadialSpline(
      [
        [mCupRim.x, mCupRim.y],
        [0.0294, 0.0652],
        [0.0282, 0.0635],
        [0.0269, mCremaY + 0.0012],
        [mCremaRadius, mCremaY],
        [0.0238, 0.036],
        [0.0175, 0.018],
        [0.009, 0.01],
        [0.0, 0.0085],
      ],
      30,
      false,
    );
    const morningCupInteriorGeo = new THREE.LatheGeometry(mCupInner, 72);
    finalizeLatheNormals(morningCupInteriorGeo, 1);

    const mcTopR = evalProfileRadiusAtY(mCupOuter, 0.055);
    const mcBotR = evalProfileRadiusAtY(mCupOuter, 0.018);
    const morningCupHandleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(mcTopR - 0.0015, 0.055, 0),
      new THREE.Vector3(mcTopR + 0.0105, 0.057, 0),
      new THREE.Vector3(mcTopR + 0.0175, 0.042, 0),
      new THREE.Vector3(mcBotR + 0.01, 0.023, 0),
      new THREE.Vector3(mcBotR - 0.0015, 0.018, 0),
    ]);
    const morningCupHandleGeo = new THREE.TubeGeometry(morningCupHandleCurve, 40, 0.0034, 18, false);
    finalizeTubeNormals(morningCupHandleGeo, 40, 18);

    const mCremaClingR = evalProfileRadiusAtY(mCupInner, mCremaY + 0.0012) - 0.00005;
    const morningCupCremaGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(mCremaClingR - 0.0002, mCremaY - 0.001),
        ...sampleRadialSpline(
          [
            [mCremaClingR, mCremaY + 0.0012],
            [mCremaClingR - 0.0008, mCremaY + 0.0006],
            [mCremaRadius - 0.003, mCremaY + 0.0002],
            [0.014, mCremaY + 0.00004],
            [0.0, mCremaY],
          ],
          18,
          false,
        ),
      ],
      64,
    );
    finalizeLatheNormals(morningCupCremaGeo, 1);
    applyPlanarDiscUVs(morningCupCremaGeo, mCremaClingR);

    // =========================================================================
    // CHAPTER 1: 02 AFTERNOON GATHERINGS (Fluted iced glass + ice + brass straw)
    // =========================================================================
    const glassHeight = 0.142;
    const glassPoints: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.0014),
      new THREE.Vector2(0.018, 0.0012),
      new THREE.Vector2(0.027, 0.0),
      ...sampleRadialSpline(
        [
          [0.027, 0.0],
          [0.0298, 0.004],
          [0.0308, 0.02],
          [0.033, 0.058],
          [0.0355, 0.1],
          [0.0378, 0.133],
          [0.0382, 0.14],
          [0.037, glassHeight],
        ],
        38,
        true,
      ),
      ...sampleRadialSpline(
        [
          [0.037, glassHeight],
          [0.0357, 0.14],
          [0.0353, 0.133],
          [0.033, 0.1],
          [0.0303, 0.058],
          [0.0276, 0.022],
          [0.024, 0.014],
          [0.015, 0.0118],
          [0.0, 0.0112],
        ],
        38,
        false,
      ),
    ];

    const icedGlassGeo = new THREE.LatheGeometry(glassPoints, 96);
    // Apply subtle architectural 16-flute vertical ribbing on the outer mid-lower body
    const gPos = icedGlassGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      const x = gPos.getX(i);
      const y = gPos.getY(i);
      const z = gPos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.0285 && y > 0.014 && y < 0.108) {
        const expectedOuterR = 0.0302 + (y / glassHeight) * 0.0078;
        if (r >= expectedOuterR - 0.0012) {
          const fluteWindow =
            THREE.MathUtils.smoothstep(y, 0.014, 0.028) *
            (1 - THREE.MathUtils.smoothstep(y, 0.09, 0.108));
          const phi = Math.atan2(z, x);
          const fluteDelta = 0.00082 * fluteWindow * (0.5 + 0.5 * Math.cos(16 * phi));
          const scale = (r + fluteDelta) / r;
          gPos.setX(i, x * scale);
          gPos.setZ(i, z * scale);
        }
      }
    }
    gPos.needsUpdate = true;
    finalizeLatheNormals(icedGlassGeo, 'bottom-neg-top-pos');

    // Swirled Iced Latte Liquid inside glass (y = 0.0116 .. 0.114)
    const icedLiqTopY = 0.114;
    const icedLiquidPoints: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.0116),
      new THREE.Vector2(0.015, 0.0121),
      new THREE.Vector2(0.0236, 0.0143),
      new THREE.Vector2(0.0272, 0.022),
      new THREE.Vector2(0.0299, 0.058),
      new THREE.Vector2(0.0326, 0.1),
      new THREE.Vector2(0.0335, icedLiqTopY + 0.0012),
      new THREE.Vector2(0.0324, icedLiqTopY + 0.0005),
      new THREE.Vector2(0.023, icedLiqTopY + 0.0001),
      new THREE.Vector2(0.0, icedLiqTopY),
    ];
    const icedLiquidGeo = new THREE.LatheGeometry(icedLiquidPoints, 72);
    finalizeLatheNormals(icedLiquidGeo, 'bottom-neg-top-pos');

    // 3 Chamfered Beveled Ice Cubes
    const iceCube1Geo = createChamferedIceCubeGeometry(0.02, 0.0033);
    const iceCube2Geo = createChamferedIceCubeGeometry(0.0185, 0.0031);
    const iceCube3Geo = createChamferedIceCubeGeometry(0.0175, 0.0029);

    // Bent Brushed-Brass Straw
    const strawCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.012, 0.015, 0.003),
      new THREE.Vector3(-0.004, 0.06, 0.001),
      new THREE.Vector3(0.007, 0.114, 0.0),
      new THREE.Vector3(0.015, 0.15, -0.001),
      new THREE.Vector3(0.024, 0.167, -0.002),
      new THREE.Vector3(0.044, 0.174, -0.003),
    ]);
    const strawTubularSegs = 56;
    const strawRadialSegs = 20;
    const brassStrawGeo = new THREE.TubeGeometry(
      strawCurve,
      strawTubularSegs,
      0.0026,
      strawRadialSegs,
      false,
    );
    finalizeTubeNormals(brassStrawGeo, strawTubularSegs, strawRadialSegs);

    // =========================================================================
    // CHAPTER 2: 03 EVENING AMBIENCE (Brass pendant dome + plate + carafe)
    // =========================================================================
    // Wide Ceramic Dinner Plate (resting on y = 0)
    const dPlateRim = new THREE.Vector2(0.076, 0.015);
    const dinnerPlateExteriorGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0016),
        new THREE.Vector2(0.027, 0.0014),
        new THREE.Vector2(0.043, 0.0),
        new THREE.Vector2(0.047, 0.0),
        ...sampleRadialSpline(
          [
            [0.047, 0.0],
            [0.055, 0.0024],
            [0.066, 0.0078],
            [0.0755, 0.0132],
            [0.077, 0.0144],
            [dPlateRim.x, dPlateRim.y],
          ],
          26,
          true,
        ),
      ],
      72,
    );
    finalizeLatheNormals(dinnerPlateExteriorGeo, -1);

    const dinnerPlateInteriorGeo = new THREE.LatheGeometry(
      [
        ...sampleRadialSpline(
          [
            [dPlateRim.x, dPlateRim.y],
            [0.0744, 0.0145],
            [0.063, 0.0104],
            [0.051, 0.0066],
            [0.041, 0.005],
            [0.0, 0.0048],
          ],
          26,
          false,
        ),
      ],
      72,
    );
    finalizeLatheNormals(dinnerPlateInteriorGeo, 1);

    // Evening Glass Carafe (resting on y = 0)
    const evCarafePoints: THREE.Vector2[] = [
      new THREE.Vector2(0.0, 0.0012),
      new THREE.Vector2(0.018, 0.001),
      new THREE.Vector2(0.023, 0.0),
      ...sampleRadialSpline(
        [
          [0.023, 0.0],
          [0.028, 0.007],
          [0.03, 0.028],
          [0.022, 0.056],
          [0.0155, 0.082],
          [0.017, 0.102],
          [0.0205, 0.115],
          [0.0212, 0.118],
          [0.02, 0.119],
        ],
        34,
        true,
      ),
      ...sampleRadialSpline(
        [
          [0.02, 0.119],
          [0.0188, 0.1178],
          [0.0182, 0.115],
          [0.0146, 0.102],
          [0.0132, 0.082],
          [0.0198, 0.056],
          [0.0276, 0.028],
          [0.0254, 0.007],
          [0.017, 0.0046],
          [0.0, 0.0043],
        ],
        34,
        false,
      ),
    ];
    const eveningCarafeGeo = new THREE.LatheGeometry(evCarafePoints, 72);
    finalizeLatheNormals(eveningCarafeGeo, 'bottom-neg-top-pos');

    const evLiqTop = 0.054;
    const eveningCarafeLiquidGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0046),
        new THREE.Vector2(0.017, 0.0049),
        new THREE.Vector2(0.025, 0.0072),
        new THREE.Vector2(0.0272, 0.028),
        new THREE.Vector2(0.0204, evLiqTop + 0.001),
        new THREE.Vector2(0.0193, evLiqTop + 0.0003),
        new THREE.Vector2(0.011, evLiqTop + 0.0001),
        new THREE.Vector2(0.0, evLiqTop),
      ],
      64,
    );
    finalizeLatheNormals(eveningCarafeLiquidGeo, 'bottom-neg-top-pos');

    // Architectural Spun-Brass Bistro Pendant Dome (local y = 0.1294 .. 0.182)
    // Inner wall descends (dy < 0) then outer wall ascends (dy > 0) for outward LatheGeometry winding
    const pendantDomePoints: THREE.Vector2[] = [
      ...sampleRadialSpline(
        [
          [0.0085, 0.18],
          [0.013, 0.177],
          [0.03, 0.168],
          [0.0475, 0.1545],
          [0.0575, 0.14],
          [0.0612, 0.133],
          [0.0616, 0.131],
          [0.063, 0.1294],
        ],
        28,
        false,
      ),
      ...sampleRadialSpline(
        [
          [0.063, 0.1294],
          [0.0648, 0.1308],
          [0.064, 0.133],
          [0.06, 0.14],
          [0.05, 0.155],
          [0.032, 0.1695],
          [0.0145, 0.1785],
          [0.0095, 0.182],
        ],
        28,
        true,
      ),
    ];
    const pendantDomeGeo = new THREE.LatheGeometry(pendantDomePoints, 72);
    finalizeLatheNormals(pendantDomeGeo, 1);

    // Machined brass socket collar (ascending bottom-to-top for outward winding)
    const pendantSocketGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.164),
        new THREE.Vector2(0.0078, 0.164),
        new THREE.Vector2(0.0095, 0.165),
        new THREE.Vector2(0.0095, 0.1775),
        new THREE.Vector2(0.0115, 0.179),
        new THREE.Vector2(0.0115, 0.184),
        new THREE.Vector2(0.0088, 0.188),
        new THREE.Vector2(0.0078, 0.1965),
        new THREE.Vector2(0.0055, 0.2),
        new THREE.Vector2(0.0, 0.2),
      ],
      64,
    );
    finalizeLatheNormals(pendantSocketGeo, 'bottom-neg-top-pos');

    // Slender brass suspension stem
    const stemCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.198, 0),
      new THREE.Vector3(0, 0.228, 0),
      new THREE.Vector3(0, 0.265, 0),
    ]);
    const pendantStemGeo = new THREE.TubeGeometry(stemCurve, 16, 0.002, 16, false);
    finalizeTubeNormals(pendantStemGeo, 16, 16);

    // Sculpted Glowing Warm Filament Bulb (LatheGeometry teardrop, y = 0.125 .. 0.165)
    const filamentBulbGeo = new THREE.LatheGeometry(
      sampleRadialSpline(
        [
          [0.0, 0.125],
          [0.0068, 0.1265],
          [0.0124, 0.1325],
          [0.014, 0.1415],
          [0.0112, 0.152],
          [0.007, 0.1605],
          [0.006, 0.1645],
          [0.0, 0.165],
        ],
        28,
        false,
      ),
      64,
    );
    finalizeLatheNormals(filamentBulbGeo, 'bottom-neg-top-pos');

    const allGeos: THREE.BufferGeometry[] = [
      plinthGeo,
      carafeGeo,
      carafeCollarGeo,
      carafeHandleGeo,
      carafeCoffeeGeo,
      dripperExteriorGeo,
      dripperInteriorGeo,
      dripperHandleGeo,
      dripperBloomGeo,
      morningCupExteriorGeo,
      morningCupInteriorGeo,
      morningCupHandleGeo,
      morningCupCremaGeo,
      icedGlassGeo,
      icedLiquidGeo,
      iceCube1Geo,
      iceCube2Geo,
      iceCube3Geo,
      brassStrawGeo,
      pendantDomeGeo,
      pendantSocketGeo,
      pendantStemGeo,
      filamentBulbGeo,
      dinnerPlateExteriorGeo,
      dinnerPlateInteriorGeo,
      eveningCarafeGeo,
      eveningCarafeLiquidGeo,
    ];

    setCad({
      plinthGeo,
      carafeGeo,
      carafeCollarGeo,
      carafeHandleGeo,
      carafeCoffeeGeo,
      dripperExteriorGeo,
      dripperInteriorGeo,
      dripperHandleGeo,
      dripperBloomGeo,
      morningCupExteriorGeo,
      morningCupInteriorGeo,
      morningCupHandleGeo,
      morningCupCremaGeo,
      icedGlassGeo,
      icedLiquidGeo,
      iceCube1Geo,
      iceCube2Geo,
      iceCube3Geo,
      brassStrawGeo,
      pendantDomeGeo,
      pendantSocketGeo,
      pendantStemGeo,
      filamentBulbGeo,
      dinnerPlateExteriorGeo,
      dinnerPlateInteriorGeo,
      eveningCarafeGeo,
      eveningCarafeLiquidGeo,
    });

    return () => {
      setCad(null);
      for (const geo of allGeos) {
        geo.dispose();
      }
    };
  }, []);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const damp = reducedMotion ? 1 : 1 - Math.exp(-dt * 6.5);
    const w = weightsRef.current;

    for (let i = 0; i < 3; i++) {
      const target = clampedChapter === i ? 1 : 0;
      w[i] += (target - w[i]) * damp;
      if (Math.abs(target - w[i]) < 0.0005) {
        w[i] = target;
      }
    }

    applyChapterMotion(ch0Ref.current, w[0]);
    applyChapterMotion(ch1Ref.current, w[1]);
    applyChapterMotion(ch2Ref.current, w[2]);

    if (eveningLightRef.current) {
      const lightWeight = w[2];
      eveningLightRef.current.intensity = lightWeight * 1.45;
      eveningLightRef.current.visible = lightWeight > 0.01;
    }
  });

  if (!cad) return null;

  return (
    <group>
      {/* Shared Beveled Travertine Coaster Plinth (y = 0.000 .. 0.016) */}
      <mesh geometry={cad.plinthGeo} material={materials.travertine} castShadow receiveShadow />

      {/* CHAPTER 0: 01 Morning Brews */}
      <group ref={ch0Ref} position={[0, PLINTH_HEIGHT, 0]}>
        <group position={[-0.038, 0, -0.008]}>
          <mesh
            geometry={cad.carafeGeo}
            material={materials.condensationGlass}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={cad.carafeCollarGeo}
            material={materials.agedBrass}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={cad.carafeHandleGeo}
            material={materials.condensationGlass}
            rotation={[0, -0.35, 0]}
            castShadow
            receiveShadow
          />
          <mesh geometry={cad.carafeCoffeeGeo} material={materials.icedLatteLiquid} receiveShadow />

          {/* Pour-Over Dripper seated cleanly on carafe rim */}
          <mesh
            geometry={cad.dripperExteriorGeo}
            material={materials.stonewareExterior}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={cad.dripperInteriorGeo}
            material={materials.stonewareGlaze}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={cad.dripperHandleGeo}
            material={materials.stonewareExterior}
            rotation={[0, -0.35, 0]}
            castShadow
            receiveShadow
          />
          <mesh geometry={cad.dripperBloomGeo} material={materials.espressoCrema} receiveShadow />
        </group>

        {/* Companion Ceramic Crema Cup */}
        <group position={[0.062, 0, 0.022]}>
          <mesh
            geometry={cad.morningCupExteriorGeo}
            material={materials.stonewareExterior}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={cad.morningCupInteriorGeo}
            material={materials.stonewareGlaze}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={cad.morningCupHandleGeo}
            material={materials.stonewareExterior}
            rotation={[0, -0.45, 0]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={cad.morningCupCremaGeo}
            material={materials.espressoCrema}
            receiveShadow
          />
        </group>
      </group>

      {/* CHAPTER 1: 02 Afternoon Gatherings */}
      <group ref={ch1Ref} position={[0, PLINTH_HEIGHT, 0]}>
        <group position={[0, 0, 0]}>
          <mesh
            geometry={cad.icedGlassGeo}
            material={materials.condensationGlass}
            castShadow
            receiveShadow
          />
          <mesh geometry={cad.icedLiquidGeo} material={materials.icedLatteLiquid} receiveShadow />
          <mesh
            geometry={cad.iceCube1Geo}
            material={materials.iceCube}
            position={[-0.011, 0.102, 0.006]}
            rotation={[0.38, 0.52, -0.24]}
          />
          <mesh
            geometry={cad.iceCube2Geo}
            material={materials.iceCube}
            position={[0.012, 0.106, -0.008]}
            rotation={[-0.28, -0.64, 0.41]}
          />
          <mesh
            geometry={cad.iceCube3Geo}
            material={materials.iceCube}
            position={[-0.002, 0.093, -0.012]}
            rotation={[0.52, 0.18, 0.32]}
          />
          <mesh
            geometry={cad.brassStrawGeo}
            material={materials.agedBrass}
            rotation={[0, 0.25, 0]}
            castShadow
            receiveShadow
          />
        </group>
      </group>

      {/* CHAPTER 2: 03 Evening Ambience */}
      <group ref={ch2Ref} position={[0, PLINTH_HEIGHT, 0]}>
        {/* Ceramic Dinner Plate */}
        <group position={[-0.028, 0, 0.01]}>
          <mesh
            geometry={cad.dinnerPlateExteriorGeo}
            material={materials.stonewareExterior}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={cad.dinnerPlateInteriorGeo}
            material={materials.stonewareGlaze}
            castShadow
            receiveShadow
          />
        </group>

        {/* Glass Evening Carafe */}
        <group position={[0.072, 0, -0.026]}>
          <mesh
            geometry={cad.eveningCarafeGeo}
            material={materials.condensationGlass}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={cad.eveningCarafeLiquidGeo}
            material={materials.icedLatteLiquid}
            receiveShadow
          />
        </group>

        {/* Architectural Spun-Brass Pendant Dome & Glowing Warm Filament Bulb */}
        <group position={[-0.012, 0, 0]}>
          <mesh
            geometry={cad.pendantDomeGeo}
            material={materials.agedBrass}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={cad.pendantSocketGeo}
            material={materials.agedBrass}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={cad.pendantStemGeo}
            material={materials.agedBrass}
            castShadow
            receiveShadow
          />
          <mesh geometry={cad.filamentBulbGeo} material={materials.warmFilamentGlow} />
          <pointLight
            ref={eveningLightRef}
            position={[0, 0.129, 0]}
            color="#FFB25E"
            intensity={clampedChapter === 2 ? 1.45 : 0}
            distance={0.65}
            decay={2}
          />
        </group>
      </group>
    </group>
  );
}
