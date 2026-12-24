import { useEffect, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { MenuCategoryId, MenuItemId } from '@/i18n/types';
import type { HospitalityPBRMaterials } from '../types';

export interface MenuDishSculpturesProps {
  materials: HospitalityPBRMaterials;
  category: Exclude<MenuCategoryId, 'all'>;
  dishId?: MenuItemId;
  reducedMotion?: boolean;
}

type CategoryKey = Exclude<MenuCategoryId, 'all'>;
type PoleNormalMode = 1 | -1 | 'bottom-neg-top-pos';

const BOARD_HEIGHT = 0.014;
const BOARD_WIDTH = 0.24;
const BOARD_DEPTH = 0.19;

const CATEGORY_KEYS: readonly CategoryKey[] = [
  'espresso-bar',
  'cold-brews',
  'continental-plates',
  'bakery-bites',
] as const;

const DISH_PRESENTATION_YAW: Partial<Record<MenuItemId, number>> = {
  'double-espresso': 0.0,
  'cinnamon-cortado': 0.28,
  'hazelnut-latte': -0.24,
  'filter-kaapi-reserve': 0.48,
  'citylink-cold-coffee': 0.0,
  'orange-zest-tonic': 0.34,
  'biscoff-frappe': -0.32,
  'iced-hibiscus-tea': 0.52,
  'basil-pesto-penne': 0.0,
  'arrabbiata-rigatoni': 0.36,
  'herb-grilled-chicken': -0.28,
  'truffle-mushroom-toast': 0.46,
  'peri-peri-fries': 0.22,
  'pesto-paneer-panini': -0.3,
  'warm-fudge-brownie': 0.0,
};

/**
 * Normalizes LatheGeometry pole normals along Y and welds seam normals at phi = 0 / 2pi.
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

function sampleRadialSpline(
  anchors: Array<[number, number]>,
  segments: number,
  skipFirst = false,
): THREE.Vector2[] {
  const curve = new THREE.SplineCurve(anchors.map(([r, y]) => new THREE.Vector2(r, y)));
  const sampled = curve.getPoints(segments);
  return skipFirst ? sampled.slice(1) : sampled;
}

function evalProfileYAtRadius(points: THREE.Vector2[], rQuery: number): number {
  if (points.length === 0) return 0;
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

/**
 * Merges indexed BufferGeometries (all sharing position, normal, uv attributes) into one watertight BufferGeometry.
 */
function mergeIndexedGeometries(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIndices = 0;
  for (const p of parts) {
    totalVerts += p.attributes.position.count;
    totalIndices += p.index ? p.index.count : p.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vOffset = 0;
  let iOffset = 0;

  for (const p of parts) {
    const pos = p.attributes.position;
    const norm = p.attributes.normal;
    const uv = p.attributes.uv;

    for (let i = 0; i < pos.count; i++) {
      const dst3 = (vOffset + i) * 3;
      const dst2 = (vOffset + i) * 2;
      positions[dst3] = pos.getX(i);
      positions[dst3 + 1] = pos.getY(i);
      positions[dst3 + 2] = pos.getZ(i);
      if (norm) {
        normals[dst3] = norm.getX(i);
        normals[dst3 + 1] = norm.getY(i);
        normals[dst3 + 2] = norm.getZ(i);
      }
      if (uv) {
        uvs[dst2] = uv.getX(i);
        uvs[dst2 + 1] = uv.getY(i);
      }
    }

    if (p.index) {
      for (let i = 0; i < p.index.count; i++) {
        indices[iOffset + i] = p.index.getX(i) + vOffset;
      }
      iOffset += p.index.count;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOffset + i] = i + vOffset;
      }
      iOffset += pos.count;
    }

    vOffset += pos.count;
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

/**
 * Builds the beveled travertine tasting board resting strictly on y = 0.000
 * with top face strictly at y = 0.014.
 */
function createTravertineBoardGeometry(): THREE.ExtrudeGeometry {
  const bevelSize = 0.0028;
  const bevelThickness = 0.0028;
  const extrudeDepth = BOARD_HEIGHT - 2 * bevelThickness;

  const halfW = BOARD_WIDTH * 0.5 - bevelSize;
  const halfD = BOARD_DEPTH * 0.5 - bevelSize;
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
  geo.computeVertexNormals();
  applyBoxTriplanarUVs(geo, BOARD_WIDTH, BOARD_DEPTH, BOARD_HEIGHT, 0.28);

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
    const theta = u * Math.PI;
    const sinT = Math.sin(theta);
    const cosT = Math.cos(theta);

    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      const phi = v * Math.PI * 2;
      const cosP = Math.cos(phi);
      const sinP = Math.sin(phi);

      const x = -lengthRadius * cosT;
      const z = widthRadius * sinT * cosP;
      let y = heightRadius * sinT * sinP;
      y = y < 0 ? y * 0.65 : y * 1.05;

      if (sinP > 0) {
        const xNorm = x / lengthRadius;
        const sCurveCenterZ = 0.00072 * Math.sin(xNorm * Math.PI * 1.15);
        const distFromCrease = Math.abs(z - sCurveCenterZ);
        const axialWindow = Math.pow(Math.max(0, 1 - xNorm * xNorm), 0.7);
        const grooveWidth = 0.00068;
        const grooveDepth = 0.00145 * axialWindow * Math.pow(sinP, 1.5);
        const groove = grooveDepth * Math.exp(-Math.pow(distFromCrease / grooveWidth, 2));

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

  const euler = new THREE.Euler(tiltX, yaw, tiltZ, 'YXZ');
  geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(euler));
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  geo.computeVertexNormals();

  // Weld lateral UV seam normals (iv = 0 / vSegs) and cap poles cleanly
  const norm = geo.attributes.normal;
  const seamVec = new THREE.Vector3();
  const poleVec = new THREE.Vector3();
  for (let iu = 0; iu <= uSegs; iu++) {
    if (iu === 0 || iu === uSegs) {
      poleVec.set(0, 0, 0);
      for (let iv = 0; iv < vSegs; iv++) {
        const idx = iu * stride + iv;
        poleVec.x += norm.getX(idx);
        poleVec.y += norm.getY(idx);
        poleVec.z += norm.getZ(idx);
      }
      if (poleVec.lengthSq() > 1e-8) {
        poleVec.normalize();
        for (let iv = 0; iv <= vSegs; iv++) {
          norm.setXYZ(iu * stride + iv, poleVec.x, poleVec.y, poleVec.z);
        }
      }
      continue;
    }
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
 * Builds a chamfered beveled ice cube via ExtrudeGeometry, centered at origin.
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
 * Builds a watertight curved fluted rigatoni pasta piece using TubeGeometry along an organic
 * CatmullRomCurve3 arc, complete with inner hollow bore and tangent-verified annular end caps.
 */
function createRigatoniPieceGeometry(
  points: THREE.Vector3[],
  outerR = 0.0058,
  innerR = 0.0036,
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const tubularSegs = 26;
  const radialSegs = 24;

  const outerTube = new THREE.TubeGeometry(curve, tubularSegs, outerR, radialSegs, false);
  const innerTube = new THREE.TubeGeometry(curve, tubularSegs, innerR, radialSegs, false);

  // Add subtle longitudinal rigatoni ridge fluting on the outer TubeGeometry
  const oPos = outerTube.attributes.position;
  const stride = radialSegs + 1;
  const centerTmp = new THREE.Vector3();
  const dirTmp = new THREE.Vector3();
  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, centerTmp);
    for (let j = 0; j <= radialSegs; j++) {
      const idx = i * stride + j;
      const phi = (j / radialSegs) * Math.PI * 2;
      const ridge = 0.00032 * Math.cos(phi * 12);
      dirTmp
        .set(oPos.getX(idx), oPos.getY(idx), oPos.getZ(idx))
        .sub(centerTmp)
        .normalize()
        .multiplyScalar(ridge);
      oPos.setXYZ(
        idx,
        oPos.getX(idx) + dirTmp.x,
        oPos.getY(idx) + dirTmp.y,
        oPos.getZ(idx) + dirTmp.z,
      );
    }
  }
  oPos.needsUpdate = true;
  finalizeTubeNormals(outerTube, tubularSegs, radialSegs);

  // Flip winding on innerTube so bore faces inward toward the central lumen
  if (innerTube.index) {
    const arr = innerTube.index.array;
    for (let k = 0; k < arr.length; k += 3) {
      const tmp = arr[k + 1];
      arr[k + 1] = arr[k + 2];
      arr[k + 2] = tmp;
    }
    innerTube.index.needsUpdate = true;
  }
  finalizeTubeNormals(innerTube, tubularSegs, radialSegs);

  // Build annular end-cap rings at start (i = 0) and end (i = tubularSegs)
  const buildEndCap = (ringIdx: number, expectedOutwardDir: THREE.Vector3): THREE.BufferGeometry => {
    const iPos = innerTube.attributes.position;
    const baseRow = ringIdx * stride;
    const capPos: number[] = [];
    const capNorm: number[] = [];
    const capUv: number[] = [];
    const capIdx: number[] = [];

    for (let j = 0; j <= radialSegs; j++) {
      const idx = baseRow + j;
      capPos.push(oPos.getX(idx), oPos.getY(idx), oPos.getZ(idx));
      capNorm.push(expectedOutwardDir.x, expectedOutwardDir.y, expectedOutwardDir.z);
      capUv.push(j / radialSegs, 0);
    }
    for (let j = 0; j <= radialSegs; j++) {
      const idx = baseRow + j;
      capPos.push(iPos.getX(idx), iPos.getY(idx), iPos.getZ(idx));
      capNorm.push(expectedOutwardDir.x, expectedOutwardDir.y, expectedOutwardDir.z);
      capUv.push(j / radialSegs, 1);
    }

    // Check cross product orientation on first quad to guarantee outward winding
    const pOut0 = new THREE.Vector3(capPos[0], capPos[1], capPos[2]);
    const pOut1 = new THREE.Vector3(capPos[3], capPos[4], capPos[5]);
    const pIn0 = new THREE.Vector3(
      capPos[(radialSegs + 1) * 3],
      capPos[(radialSegs + 1) * 3 + 1],
      capPos[(radialSegs + 1) * 3 + 2],
    );
    const e1 = new THREE.Vector3().subVectors(pOut1, pOut0);
    const e2 = new THREE.Vector3().subVectors(pIn0, pOut0);
    const triNormal = new THREE.Vector3().crossVectors(e1, e2);
    const flipWinding = triNormal.dot(expectedOutwardDir) < 0;

    for (let j = 0; j < radialSegs; j++) {
      const a = j;
      const b = j + 1;
      const c = radialSegs + 1 + j + 1;
      const d = radialSegs + 1 + j;
      if (flipWinding) {
        capIdx.push(a, d, b);
        capIdx.push(b, d, c);
      } else {
        capIdx.push(a, b, d);
        capIdx.push(b, c, d);
      }
    }

    const cap = new THREE.BufferGeometry();
    cap.setAttribute('position', new THREE.Float32BufferAttribute(capPos, 3));
    cap.setAttribute('normal', new THREE.Float32BufferAttribute(capNorm, 3));
    cap.setAttribute('uv', new THREE.Float32BufferAttribute(capUv, 2));
    cap.setIndex(capIdx);
    return cap;
  };

  const tStart = curve.getTangentAt(0).negate().normalize();
  const tEnd = curve.getTangentAt(1).normalize();
  const startCap = buildEndCap(0, tStart);
  const endCap = buildEndCap(tubularSegs, tEnd);

  const merged = mergeIndexedGeometries([outerTube, innerTube, startCap, endCap]);
  outerTube.dispose();
  innerTube.dispose();
  startCap.dispose();
  endCap.dispose();
  return merged;
}

/**
 * Builds a sculpted, naturally cupped 3D basil leaf via ExtrudeGeometry leaf contour
 * with smooth organic midrib arch and cross-cupping deformation.
 */
function createCurvedBasilLeafGeometry(
  leafLength: number,
  leafWidth: number,
  cupAmount: number,
): THREE.BufferGeometry {
  const hw = leafWidth * 0.5;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(hw * 0.9, leafLength * 0.14, hw * 1.15, leafLength * 0.52, 0, leafLength);
  shape.bezierCurveTo(-hw * 1.15, leafLength * 0.52, -hw * 0.9, leafLength * 0.14, 0, 0);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.00055,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.00025,
    bevelThickness: 0.00018,
    curveSegments: 20,
  });

  // Orient leaf flat on XZ (length along +X, width along Z, thickness along Y)
  geo.rotateX(-Math.PI / 2);
  geo.rotateY(Math.PI / 2);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = THREE.MathUtils.clamp(x / leafLength, 0, 1);
    const vLat = z / Math.max(hw, 1e-4);

    // Midrib arch + gentle lateral cupping + slight tip curl
    const archY = Math.sin(Math.PI * u) * cupAmount * 0.9 - Math.pow(u, 2.2) * cupAmount * 0.45;
    const cupY = vLat * vLat * cupAmount * 0.7 * Math.sin(Math.PI * u);
    pos.setY(i, y + archY + cupY);

    if (uv) {
      uv.setXY(i, u, 0.5 + vLat * 0.5);
    }
  }
  pos.needsUpdate = true;
  if (uv) uv.needsUpdate = true;

  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a closed-manifold lofted tube section for fork handle/shoulder or individual fork tine.
 */
function buildLoftedClosedSection(
  uMin: number,
  uMax: number,
  uSegs: number,
  vSegs: number,
  getProfile: (u: number) => {
    x: number;
    spineY: number;
    zCenter: number;
    halfWidth: number;
    thickness: number;
    cupDepth: number;
  },
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let iu = 0; iu <= uSegs; iu++) {
    const uNorm = iu / uSegs;
    const u = THREE.MathUtils.lerp(uMin, uMax, uNorm);
    const p = getProfile(u);
    const hw = Math.max(1e-5, p.halfWidth);

    for (let iv = 0; iv <= vSegs; iv++) {
      const v = iv / vSegs;
      const phi = v * Math.PI * 2;
      const latCos = Math.cos(phi);
      const vertSin = Math.sin(phi);

      const zPos = p.zCenter + hw * latCos;
      const cupDrop = p.cupDepth * Math.max(0, 1 - latCos * latCos);
      const yOffset =
        vertSin >= 0
          ? 0.5 * p.thickness * Math.pow(vertSin, 0.72) - cupDrop
          : 0.5 * p.thickness * -Math.pow(-vertSin, 0.72) - cupDrop * 0.88;

      positions.push(p.x, p.spineY + yOffset, zPos);
      uvs.push(uNorm, v);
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
 * Builds a closed-manifold sculpted brushed-brass fork (4 tapered tines + cupped shoulder +
 * curved handle spine) in local coordinates (x = [0..length], z = width, y = up).
 */
function createBrassForkGeometry(length = 0.118): THREE.BufferGeometry {
  const getSpineY = (u: number): number => {
    if (u <= 0.36) {
      const t = u / 0.36;
      return -0.0022 * Math.sin(Math.PI * t);
    }
    const t = (u - 0.36) / 0.64;
    return 0.002 * Math.sin(Math.PI * t * 0.94) - 0.0028 * Math.pow(t, 2);
  };

  // Part 1: Flared cupped shoulder + neck + architectural handle (u = 0.27 .. 1.0)
  const bodyGeo = buildLoftedClosedSection(0.27, 1.0, 48, 22, (u) => {
    const localU = (u - 0.27) / 0.73;
    const endPinch = Math.min(1, Math.sqrt(Math.max(0, Math.sin(Math.PI * localU)) / 0.14));
    let hw = 0.0024;
    let cup = 0;
    let th = 0.0018;

    if (u < 0.39) {
      const t = (u - 0.27) / 0.12;
      const smooth = t * t * (3 - 2 * t);
      hw = THREE.MathUtils.lerp(0.0086, 0.0078, smooth);
      cup = 0.0018 * Math.sin(Math.PI * t);
      th = 0.0016;
    } else if (u < 0.5) {
      const t = (u - 0.39) / 0.11;
      const smooth = t * t * (3 - 2 * t);
      hw = THREE.MathUtils.lerp(0.0078, 0.0022, smooth);
      th = THREE.MathUtils.lerp(0.0016, 0.0019, smooth);
    } else {
      const t = (u - 0.5) / 0.5;
      const flare = Math.sin(Math.PI * Math.pow(t, 0.74));
      hw = 0.0022 * (1 - t) + 0.0046 * flare;
      th = THREE.MathUtils.lerp(0.0019, 0.0013, t);
    }

    return {
      x: u * length,
      spineY: getSpineY(u),
      zCenter: 0,
      halfWidth: hw * endPinch,
      thickness: th * endPinch,
      cupDepth: cup,
    };
  });

  // Part 2: 4 individual tapered tines overlapping cleanly into shoulder (u = 0.0 .. 0.32)
  const tineOffsets = [-0.0054, -0.0018, 0.0018, 0.0054];
  const tineGeos = tineOffsets.map((zOff) =>
    buildLoftedClosedSection(0.0, 0.32, 20, 14, (u) => {
      const t = u / 0.32;
      const tipPinch = Math.min(1, Math.sqrt(Math.max(0, Math.sin(Math.PI * t * 0.96)) / 0.14));
      const rootPinch = t > 0.85 ? 1 - (t - 0.85) * 2.5 : 1;
      const pinch = Math.max(0.02, Math.min(tipPinch, rootPinch));
      const hw = THREE.MathUtils.lerp(0.00055, 0.00115, t) * tipPinch;
      const th = THREE.MathUtils.lerp(0.00055, 0.00145, t) * pinch;
      return {
        x: u * length,
        spineY: getSpineY(u),
        zCenter: zOff * THREE.MathUtils.lerp(0.92, 1.0, t),
        halfWidth: hw,
        thickness: th,
        cupDepth: 0,
      };
    }),
  );

  const allParts = [bodyGeo, ...tineGeos];
  const merged = mergeIndexedGeometries(allParts);
  for (const part of allParts) {
    part.dispose();
  }
  return merged;
}

/**
 * Solves exact two-point physical contact placement for cutlery resting across a dish rim & well.
 */
function solveCutleryChordPlacement(
  cutleryGeo: THREE.BufferGeometry,
  dishInteriorPoints: THREE.Vector2[],
  rimRadius: number,
  dishCenterX: number,
  dishCenterZ: number,
  chordAngle: number,
  dPerp: number,
  sStart: number,
): { origin: [number, number, number]; quaternion: THREE.Quaternion } {
  const nx = Math.cos(chordAngle);
  const nz = Math.sin(chordAngle);
  const tx = Math.sin(chordAngle);
  const tz = -Math.cos(chordAngle);

  const dishTopSorted = [...dishInteriorPoints].sort((a, b) => a.x - b.x);
  const posAttr = cutleryGeo.attributes.position;

  let yBowlContact = 0;
  let sBowlContact = 0.022;
  let yRimContact = 0;
  let sRimContact = 0.088;
  let bestBowlGap = -Infinity;
  let bestRimGap = -Infinity;

  for (let i = 0; i < posAttr.count; i++) {
    const lx = posAttr.getX(i);
    const ly = posAttr.getY(i);
    const lz = posAttr.getZ(i);
    const sCoord = sStart + lx;
    const wx = dPerp * nx + sCoord * tx + lz * nx;
    const wz = dPerp * nz + sCoord * tz + lz * nz;
    const rFromCenter = Math.hypot(wx, wz);

    if (rFromCenter <= rimRadius + 0.0012) {
      const yDish = evalProfileYAtRadius(dishTopSorted, rFromCenter);
      const requiredBase = yDish - ly;
      if (lx < 0.05 && requiredBase > bestBowlGap) {
        bestBowlGap = requiredBase;
        yBowlContact = requiredBase;
        sBowlContact = lx;
      } else if (lx >= 0.068 && requiredBase > bestRimGap) {
        bestRimGap = requiredBase;
        yRimContact = requiredBase;
        sRimContact = lx;
      }
    }
  }

  const slope = (yRimContact - yBowlContact) / Math.max(0.015, sRimContact - sBowlContact);
  let yOffset = yBowlContact - slope * sBowlContact;

  const pitch = Math.atan(slope);
  const yaw = Math.atan2(-tz, tx);
  const quaternion = new THREE.Quaternion()
    .setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw)
    .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), pitch));

  const vTmp = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    vTmp.set(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i)).applyQuaternion(quaternion);
    const wx = dPerp * nx + sStart * tx + vTmp.x;
    const wz = dPerp * nz + sStart * tz + vTmp.z;
    const rFromCenter = Math.hypot(wx, wz);
    if (rFromCenter <= rimRadius + 0.0015) {
      const yDish = evalProfileYAtRadius(dishTopSorted, rFromCenter);
      const yCutlery = yOffset + vTmp.y;
      if (yCutlery < yDish) {
        yOffset += yDish - yCutlery + 0.00005;
      }
    }
  }

  return {
    origin: [dishCenterX + dPerp * nx + sStart * tx, yOffset, dishCenterZ + dPerp * nz + sStart * tz],
    quaternion,
  };
}

/**
 * Builds a chamfered rectangular pastry slab via ExtrudeGeometry with base strictly at y = 0.
 */
function createChamferedSlabGeometry(
  width: number,
  depth: number,
  height: number,
  bevelSize: number,
  cornerRadius: number,
): THREE.ExtrudeGeometry {
  const bevelThickness = Math.min(bevelSize, height * 0.35);
  const extrudeDepth = Math.max(0.0005, height - 2 * bevelThickness);
  const halfW = width * 0.5 - bevelSize;
  const halfD = depth * 0.5 - bevelSize;
  const r = Math.min(cornerRadius, halfW * 0.5, halfD * 0.5);

  const shape = new THREE.Shape();
  shape.moveTo(-halfW + r, -halfD);
  shape.lineTo(halfW - r, -halfD);
  shape.quadraticCurveTo(halfW, -halfD, halfW, -halfD + r);
  shape.lineTo(halfW, halfD - r);
  shape.quadraticCurveTo(halfW, halfD, halfW - r, halfD);
  shape.lineTo(-halfW + r, halfD);
  shape.quadraticCurveTo(-halfW, halfD, -halfW, halfD - r);
  shape.lineTo(-halfW, -halfD + r);
  shape.quadraticCurveTo(-halfW, -halfD, -halfW + r, -halfD);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelSegments: 3,
    bevelSize,
    bevelThickness,
    curveSegments: 24,
  });

  geo.rotateX(-Math.PI / 2);
  geo.computeBoundingBox();
  if (geo.boundingBox) {
    geo.translate(0, -geo.boundingBox.min.y, 0);
  }
  geo.computeVertexNormals();
  applyBoxTriplanarUVs(geo, width, depth, height, 1);
  return geo;
}

interface MenuDishesBundle {
  boardGeo: THREE.BufferGeometry;

  // 1. Espresso Bar
  saucerExteriorGeo: THREE.BufferGeometry;
  saucerInteriorGeo: THREE.BufferGeometry;
  cupExteriorGeo: THREE.BufferGeometry;
  cupInteriorGeo: THREE.BufferGeometry;
  cupHandleGeo: THREE.BufferGeometry;
  cremaGeo: THREE.BufferGeometry;
  bean1Geo: THREE.BufferGeometry;
  bean2Geo: THREE.BufferGeometry;
  bean3Geo: THREE.BufferGeometry;

  // 2. Cold Brews
  coldGlassGeo: THREE.BufferGeometry;
  coldLiquidGeo: THREE.BufferGeometry;
  coldIce1Geo: THREE.BufferGeometry;
  coldIce2Geo: THREE.BufferGeometry;
  coldIce3Geo: THREE.BufferGeometry;
  coldStrawGeo: THREE.BufferGeometry;

  // 3. Continental Plates
  pastaBowlExteriorGeo: THREE.BufferGeometry;
  pastaBowlInteriorGeo: THREE.BufferGeometry;
  rigatoniGeos: THREE.BufferGeometry[];
  basilLeaf1Geo: THREE.BufferGeometry;
  basilLeaf2Geo: THREE.BufferGeometry;
  basilLeaf3Geo: THREE.BufferGeometry;
  pastaForkGeo: THREE.BufferGeometry;
  pastaForkOrigin: [number, number, number];
  pastaForkQuat: THREE.Quaternion;

  // 4. Bakery & Bites
  dessertPlateExteriorGeo: THREE.BufferGeometry;
  dessertPlateInteriorGeo: THREE.BufferGeometry;
  pastryCrustGeo: THREE.BufferGeometry;
  pastryBodyGeo: THREE.BufferGeometry;
  pastryGanacheGeo: THREE.BufferGeometry;
  pastryDrizzleGeo: THREE.BufferGeometry;
  dessertForkGeo: THREE.BufferGeometry;
  dessertForkOrigin: [number, number, number];
  dessertForkQuat: THREE.Quaternion;
}

function applyCategoryMotion(
  group: THREE.Group | null,
  weight: number,
  springScale: number,
  yaw: number,
): void {
  if (!group) return;
  if (weight <= 0.002) {
    group.visible = false;
    return;
  }
  group.visible = true;
  const eased = 1 - Math.pow(1 - weight, 2.2);
  const s = THREE.MathUtils.clamp(eased * springScale, 0.001, 1.08);
  group.scale.setScalar(s);
  group.position.y = BOARD_HEIGHT + (1 - eased) * 0.016;
  group.rotation.y = yaw;
}

export function MenuDishSculptures({
  materials,
  category,
  dishId,
  reducedMotion = false,
}: MenuDishSculpturesProps) {
  const [cad, setCad] = useState<MenuDishesBundle | null>(null);

  const espressoRef = useRef<THREE.Group>(null);
  const coldBrewsRef = useRef<THREE.Group>(null);
  const continentalRef = useRef<THREE.Group>(null);
  const bakeryRef = useRef<THREE.Group>(null);

  const weightsRef = useRef<[number, number, number, number]>([
    category === 'espresso-bar' ? 1 : 0,
    category === 'cold-brews' ? 1 : 0,
    category === 'continental-plates' ? 1 : 0,
    category === 'bakery-bites' ? 1 : 0,
  ]);

  const springAngleRef = useRef<number>(0);
  const springVelRef = useRef<number>(0);
  const springScaleRef = useRef<number>(1);
  const currentYawRef = useRef<number>(0);
  const prevSelectionRef = useRef<string>(`${category}:${dishId ?? ''}`);

  useEffect(() => {
    const key = `${category}:${dishId ?? ''}`;
    if (prevSelectionRef.current !== key) {
      prevSelectionRef.current = key;
      if (!reducedMotion) {
        springAngleRef.current += 0.34;
        springVelRef.current = -1.1;
        springScaleRef.current = 0.91;
      }
    }
  }, [category, dishId, reducedMotion]);

  useEffect(() => {
    const boardGeo = createTravertineBoardGeometry();

    // =========================================================================
    // 1. ESPRESSO BAR (Demitasse cup + saucer + crema + 3 S-creased beans)
    // =========================================================================
    const saucerRimApex = new THREE.Vector2(0.0616, 0.0202);
    const saucerWellFloorY = 0.0055;
    const saucerExteriorGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0018),
        new THREE.Vector2(0.012, 0.0016),
        new THREE.Vector2(0.023, 0.001),
        new THREE.Vector2(0.0245, 0.0),
        new THREE.Vector2(0.0275, 0.0),
        ...sampleRadialSpline(
          [
            [0.0275, 0.0],
            [0.031, 0.0012],
            [0.041, 0.0054],
            [0.0525, 0.0115],
            [0.0604, 0.0168],
            [0.062, 0.0192],
            [saucerRimApex.x, saucerRimApex.y],
          ],
          28,
          true,
        ),
      ],
      72,
    );
    finalizeLatheNormals(saucerExteriorGeo, -1);

    const saucerInteriorGeo = new THREE.LatheGeometry(
      [
        ...sampleRadialSpline(
          [
            [saucerRimApex.x, saucerRimApex.y],
            [0.0603, 0.0197],
            [0.052, 0.0158],
            [0.04, 0.0111],
            [0.0288, 0.0076],
            [0.0236, 0.0063],
            [0.0215, saucerWellFloorY],
          ],
          28,
          false,
        ),
        new THREE.Vector2(0.012, saucerWellFloorY),
        new THREE.Vector2(0.0, saucerWellFloorY),
      ],
      72,
    );
    finalizeLatheNormals(saucerInteriorGeo, 1);

    const cupRimApex = new THREE.Vector2(0.03305, 0.097);
    const cremaY = 0.08;
    const cremaRadius = 0.0285;
    const cupOuterBody = sampleRadialSpline(
      [
        [0.0198, saucerWellFloorY],
        [0.021, 0.0085],
        [0.024, 0.019],
        [0.0272, 0.035],
        [0.0306, 0.056],
        [0.033, cremaY],
        [0.0343, 0.0895],
        [0.0352, 0.0948],
        [0.0348, 0.0962],
        [cupRimApex.x, cupRimApex.y],
      ],
      34,
      true,
    );
    const cupExteriorGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0068),
        new THREE.Vector2(0.011, 0.0066),
        new THREE.Vector2(0.0164, 0.006),
        new THREE.Vector2(0.0172, saucerWellFloorY),
        new THREE.Vector2(0.0198, saucerWellFloorY),
        ...cupOuterBody,
      ],
      72,
    );
    finalizeLatheNormals(cupExteriorGeo, -1);

    const cupInnerWall = sampleRadialSpline(
      [
        [cupRimApex.x, cupRimApex.y],
        [0.0314, 0.0963],
        [0.0307, 0.0948],
        [0.0298, 0.0895],
        [0.02868, cremaY + 0.0012],
        [cremaRadius, cremaY],
        [0.0262, 0.057],
        [0.0226, 0.037],
        [0.017, 0.023],
        [0.0095, 0.0172],
        [0.0, 0.016],
      ],
      34,
      false,
    );
    const cupInteriorGeo = new THREE.LatheGeometry(cupInnerWall, 72);
    finalizeLatheNormals(cupInteriorGeo, 1);

    const hTopR = evalProfileRadiusAtY(cupOuterBody, 0.083);
    const hMidR = evalProfileRadiusAtY(cupOuterBody, 0.054);
    const hBotR = evalProfileRadiusAtY(cupOuterBody, 0.03);
    const handleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(hTopR - 0.0016, 0.083, 0),
      new THREE.Vector3(hTopR + 0.0105, 0.087, 0),
      new THREE.Vector3(hTopR + 0.0225, 0.074, 0),
      new THREE.Vector3(hMidR + 0.0205, 0.054, 0),
      new THREE.Vector3(hBotR + 0.0095, 0.0355, 0),
      new THREE.Vector3(hBotR - 0.0016, 0.03, 0),
    ]);
    const cupHandleGeo = new THREE.TubeGeometry(handleCurve, 48, 0.0042, 20, false);
    finalizeTubeNormals(cupHandleGeo, 48, 20);

    const cremaClingY = cremaY + 0.0012;
    const rInnerAtCling = evalProfileRadiusAtY(cupInnerWall, cremaClingY) - 0.00005;
    const cremaGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(rInnerAtCling - 0.0002, cremaY - 0.001),
        ...sampleRadialSpline(
          [
            [rInnerAtCling, cremaClingY],
            [rInnerAtCling - 0.0007, cremaY + 0.00075],
            [cremaRadius - 0.0028, cremaY + 0.00032],
            [0.019, cremaY + 0.00009],
            [0.009, cremaY + 0.00002],
            [0.0, cremaY],
          ],
          20,
          false,
        ),
      ],
      64,
    );
    finalizeLatheNormals(cremaGeo, 1);
    applyPlanarDiscUVs(cremaGeo, rInnerAtCling);

    const bean1Geo = createCoffeeBeanGeometry(0.0054, 0.0039, 0.0025, 0.42, 0.08, -0.05);
    const bean2Geo = createCoffeeBeanGeometry(0.0051, 0.0038, 0.0024, -0.88, -0.06, 0.11);
    const bean3Geo = createCoffeeBeanGeometry(0.0056, 0.004, 0.0026, 1.52, 0.04, 0.08);

    // =========================================================================
    // 2. COLD BREWS (Fluted iced-coffee glass + liquid + ice + brass straw)
    // =========================================================================
    const glassHeight = 0.118;
    const coldGlassGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0014),
        new THREE.Vector2(0.018, 0.0012),
        new THREE.Vector2(0.0265, 0.0),
        ...sampleRadialSpline(
          [
            [0.0265, 0.0],
            [0.0292, 0.004],
            [0.0302, 0.018],
            [0.0322, 0.048],
            [0.0345, 0.084],
            [0.0366, 0.11],
            [0.037, 0.116],
            [0.0358, glassHeight],
          ],
          36,
          true,
        ),
        ...sampleRadialSpline(
          [
            [0.0358, glassHeight],
            [0.0345, 0.116],
            [0.0341, 0.11],
            [0.0319, 0.084],
            [0.0295, 0.048],
            [0.027, 0.02],
            [0.0236, 0.0135],
            [0.015, 0.0115],
            [0.0, 0.011],
          ],
          36,
          false,
        ),
      ],
      96,
    );
    const cgPos = coldGlassGeo.attributes.position;
    for (let i = 0; i < cgPos.count; i++) {
      const x = cgPos.getX(i);
      const y = cgPos.getY(i);
      const z = cgPos.getZ(i);
      const r = Math.hypot(x, z);
      if (r > 0.028 && y > 0.013 && y < 0.09) {
        const expectedOuterR = 0.0296 + (y / glassHeight) * 0.0072;
        if (r >= expectedOuterR - 0.0012) {
          const fluteWindow =
            THREE.MathUtils.smoothstep(y, 0.013, 0.025) *
            (1 - THREE.MathUtils.smoothstep(y, 0.075, 0.09));
          const phi = Math.atan2(z, x);
          const fluteDelta = 0.00078 * fluteWindow * (0.5 + 0.5 * Math.cos(16 * phi));
          const scale = (r + fluteDelta) / r;
          cgPos.setX(i, x * scale);
          cgPos.setZ(i, z * scale);
        }
      }
    }
    cgPos.needsUpdate = true;
    finalizeLatheNormals(coldGlassGeo, 'bottom-neg-top-pos');

    const coldLiqTopY = 0.094;
    const coldLiquidGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0114),
        new THREE.Vector2(0.015, 0.0118),
        new THREE.Vector2(0.0232, 0.0138),
        new THREE.Vector2(0.0266, 0.02),
        new THREE.Vector2(0.0291, 0.048),
        new THREE.Vector2(0.0315, 0.084),
        new THREE.Vector2(0.0323, coldLiqTopY + 0.0012),
        new THREE.Vector2(0.0312, coldLiqTopY + 0.0005),
        new THREE.Vector2(0.022, coldLiqTopY + 0.0001),
        new THREE.Vector2(0.0, coldLiqTopY),
      ],
      72,
    );
    finalizeLatheNormals(coldLiquidGeo, 'bottom-neg-top-pos');

    const coldIce1Geo = createChamferedIceCubeGeometry(0.019, 0.0031);
    const coldIce2Geo = createChamferedIceCubeGeometry(0.0175, 0.0029);
    const coldIce3Geo = createChamferedIceCubeGeometry(0.0165, 0.0028);

    const coldStrawCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.011, 0.015, 0.003),
      new THREE.Vector3(-0.003, 0.052, 0.001),
      new THREE.Vector3(0.007, 0.094, 0.0),
      new THREE.Vector3(0.015, 0.124, -0.001),
      new THREE.Vector3(0.023, 0.137, -0.002),
      new THREE.Vector3(0.041, 0.142, -0.003),
    ]);
    const coldStrawGeo = new THREE.TubeGeometry(coldStrawCurve, 56, 0.0025, 20, false);
    finalizeTubeNormals(coldStrawGeo, 56, 20);

    // =========================================================================
    // 3. CONTINENTAL PLATES (Hand-thrown pasta bowl + rigatoni + basil + fork)
    // =========================================================================
    const bowlRimApex = new THREE.Vector2(0.0825, 0.042);
    const pastaBowlExteriorGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0018),
        new THREE.Vector2(0.028, 0.0015),
        new THREE.Vector2(0.042, 0.0),
        new THREE.Vector2(0.046, 0.0),
        ...sampleRadialSpline(
          [
            [0.046, 0.0],
            [0.054, 0.003],
            [0.066, 0.011],
            [0.076, 0.023],
            [0.082, 0.035],
            [0.0842, 0.0405],
            [bowlRimApex.x, bowlRimApex.y],
          ],
          32,
          true,
        ),
      ],
      72,
    );
    finalizeLatheNormals(pastaBowlExteriorGeo, -1);

    const bowlInteriorPoints = sampleRadialSpline(
      [
        [bowlRimApex.x, bowlRimApex.y],
        [0.0804, 0.0414],
        [0.0792, 0.0394],
        [0.073, 0.027],
        [0.062, 0.0155],
        [0.047, 0.0086],
        [0.028, 0.0066],
        [0.0, 0.0062],
      ],
      32,
      false,
    );
    const pastaBowlInteriorGeo = new THREE.LatheGeometry(bowlInteriorPoints, 72);
    finalizeLatheNormals(pastaBowlInteriorGeo, 1);

    // 8 curved hollow tubular rigatoni pieces nested cleanly inside the bowl well
    const rigatoniGeos: THREE.BufferGeometry[] = [
      createRigatoniPieceGeometry([
        new THREE.Vector3(-0.028, 0.014, -0.014),
        new THREE.Vector3(-0.012, 0.017, -0.006),
        new THREE.Vector3(0.004, 0.014, 0.002),
      ]),
      createRigatoniPieceGeometry([
        new THREE.Vector3(-0.016, 0.015, 0.014),
        new THREE.Vector3(0.002, 0.018, 0.018),
        new THREE.Vector3(0.02, 0.014, 0.011),
      ]),
      createRigatoniPieceGeometry([
        new THREE.Vector3(0.008, 0.015, -0.022),
        new THREE.Vector3(0.022, 0.019, -0.009),
        new THREE.Vector3(0.032, 0.016, 0.007),
      ]),
      createRigatoniPieceGeometry([
        new THREE.Vector3(-0.036, 0.017, 0.008),
        new THREE.Vector3(-0.024, 0.024, -0.002),
        new THREE.Vector3(-0.009, 0.026, -0.015),
      ]),
      createRigatoniPieceGeometry([
        new THREE.Vector3(-0.006, 0.025, -0.003),
        new THREE.Vector3(0.009, 0.029, 0.006),
        new THREE.Vector3(0.023, 0.024, 0.019),
      ]),
      createRigatoniPieceGeometry([
        new THREE.Vector3(-0.024, 0.021, 0.024),
        new THREE.Vector3(-0.008, 0.025, 0.028),
        new THREE.Vector3(0.009, 0.021, 0.025),
      ]),
      createRigatoniPieceGeometry([
        new THREE.Vector3(0.002, 0.024, -0.018),
        new THREE.Vector3(0.015, 0.028, -0.005),
        new THREE.Vector3(0.019, 0.024, 0.012),
      ]),
      createRigatoniPieceGeometry([
        new THREE.Vector3(-0.019, 0.028, 0.006),
        new THREE.Vector3(-0.004, 0.033, 0.001),
        new THREE.Vector3(0.011, 0.03, -0.009),
      ]),
    ];

    // 3 Sculpted Curved Basil Leaves
    const basilLeaf1Geo = createCurvedBasilLeafGeometry(0.028, 0.016, 0.0042);
    const basilLeaf2Geo = createCurvedBasilLeafGeometry(0.024, 0.014, 0.0036);
    const basilLeaf3Geo = createCurvedBasilLeafGeometry(0.022, 0.013, 0.0032);

    // Sculpted Brushed-Brass Fork resting physically across pasta bowl rim
    const pastaForkGeo = createBrassForkGeometry(0.118);
    const pastaForkPlacement = solveCutleryChordPlacement(
      pastaForkGeo,
      bowlInteriorPoints,
      bowlRimApex.x,
      -0.01,
      0,
      0.86,
      0.048,
      -0.034,
    );

    // =========================================================================
    // 4. BAKERY & BITES (Dessert plate + layered brownie + brushed-brass fork)
    // =========================================================================
    const dessertRimApex = new THREE.Vector2(0.074, 0.0145);
    const dessertPlateExteriorGeo = new THREE.LatheGeometry(
      [
        new THREE.Vector2(0.0, 0.0016),
        new THREE.Vector2(0.026, 0.0014),
        new THREE.Vector2(0.04, 0.0),
        new THREE.Vector2(0.044, 0.0),
        ...sampleRadialSpline(
          [
            [0.044, 0.0],
            [0.052, 0.0022],
            [0.064, 0.0074],
            [0.0734, 0.0128],
            [0.0748, 0.0139],
            [dessertRimApex.x, dessertRimApex.y],
          ],
          26,
          true,
        ),
      ],
      72,
    );
    finalizeLatheNormals(dessertPlateExteriorGeo, -1);

    const dessertPlateInteriorPoints = sampleRadialSpline(
      [
        [dessertRimApex.x, dessertRimApex.y],
        [0.0724, 0.014],
        [0.061, 0.01],
        [0.049, 0.0062],
        [0.039, 0.0046],
        [0.0, 0.0044],
      ],
      26,
      false,
    );
    const dessertPlateInteriorGeo = new THREE.LatheGeometry(dessertPlateInteriorPoints, 72);
    finalizeLatheNormals(dessertPlateInteriorGeo, 1);

    // Chamfered 3-layer Dark-Chocolate Brownie Slice resting cleanly on y = 0.0044
    const pastryCrustGeo = createChamferedSlabGeometry(0.058, 0.044, 0.0055, 0.0014, 0.003);
    const pastryBodyGeo = createChamferedSlabGeometry(0.0565, 0.0425, 0.0115, 0.0016, 0.003);
    const pastryGanacheGeo = createChamferedSlabGeometry(0.058, 0.044, 0.006, 0.002, 0.0035);

    // Piped ganache drizzle ribbon across top of ganache crown
    const drizzleCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.022, 0.0012, -0.013),
      new THREE.Vector3(-0.011, 0.0014, 0.013),
      new THREE.Vector3(0.0, 0.0014, -0.013),
      new THREE.Vector3(0.011, 0.0014, 0.013),
      new THREE.Vector3(0.022, 0.0012, -0.012),
    ]);
    const pastryDrizzleGeo = new THREE.TubeGeometry(drizzleCurve, 44, 0.0013, 14, false);
    finalizeTubeNormals(pastryDrizzleGeo, 44, 14);

    // Brushed-brass dessert fork resting cleanly on dessert plate rim & well
    const dessertForkGeo = createBrassForkGeometry(0.104);
    const dessertForkPlacement = solveCutleryChordPlacement(
      dessertForkGeo,
      dessertPlateInteriorPoints,
      dessertRimApex.x,
      -0.012,
      0.004,
      0.92,
      0.044,
      -0.028,
    );

    const allGeos: THREE.BufferGeometry[] = [
      boardGeo,
      saucerExteriorGeo,
      saucerInteriorGeo,
      cupExteriorGeo,
      cupInteriorGeo,
      cupHandleGeo,
      cremaGeo,
      bean1Geo,
      bean2Geo,
      bean3Geo,
      coldGlassGeo,
      coldLiquidGeo,
      coldIce1Geo,
      coldIce2Geo,
      coldIce3Geo,
      coldStrawGeo,
      pastaBowlExteriorGeo,
      pastaBowlInteriorGeo,
      ...rigatoniGeos,
      basilLeaf1Geo,
      basilLeaf2Geo,
      basilLeaf3Geo,
      pastaForkGeo,
      dessertPlateExteriorGeo,
      dessertPlateInteriorGeo,
      pastryCrustGeo,
      pastryBodyGeo,
      pastryGanacheGeo,
      pastryDrizzleGeo,
      dessertForkGeo,
    ];

    setCad({
      boardGeo,
      saucerExteriorGeo,
      saucerInteriorGeo,
      cupExteriorGeo,
      cupInteriorGeo,
      cupHandleGeo,
      cremaGeo,
      bean1Geo,
      bean2Geo,
      bean3Geo,
      coldGlassGeo,
      coldLiquidGeo,
      coldIce1Geo,
      coldIce2Geo,
      coldIce3Geo,
      coldStrawGeo,
      pastaBowlExteriorGeo,
      pastaBowlInteriorGeo,
      rigatoniGeos,
      basilLeaf1Geo,
      basilLeaf2Geo,
      basilLeaf3Geo,
      pastaForkGeo,
      pastaForkOrigin: pastaForkPlacement.origin,
      pastaForkQuat: pastaForkPlacement.quaternion,
      dessertPlateExteriorGeo,
      dessertPlateInteriorGeo,
      pastryCrustGeo,
      pastryBodyGeo,
      pastryGanacheGeo,
      pastryDrizzleGeo,
      dessertForkGeo,
      dessertForkOrigin: dessertForkPlacement.origin,
      dessertForkQuat: dessertForkPlacement.quaternion,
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
    const damp = reducedMotion ? 1 : 1 - Math.exp(-dt * 7.2);
    const w = weightsRef.current;

    for (let i = 0; i < CATEGORY_KEYS.length; i++) {
      const target = CATEGORY_KEYS[i] === category ? 1 : 0;
      w[i] += (target - w[i]) * damp;
      if (Math.abs(target - w[i]) < 0.0005) {
        w[i] = target;
      }
    }

    // Damped spring-in rotation & scale impulse when category or dishId changes
    const targetYaw = dishId ? (DISH_PRESENTATION_YAW[dishId] ?? 0) : 0;
    if (reducedMotion) {
      springAngleRef.current = 0;
      springVelRef.current = 0;
      springScaleRef.current = 1;
      currentYawRef.current = targetYaw;
    } else {
      const stiffness = 140;
      const damping = 16;
      const accel = -stiffness * springAngleRef.current - damping * springVelRef.current;
      springVelRef.current += accel * dt;
      springAngleRef.current += springVelRef.current * dt;
      springScaleRef.current += (1 - springScaleRef.current) * (1 - Math.exp(-dt * 11));
      currentYawRef.current += (targetYaw - currentYawRef.current) * (1 - Math.exp(-dt * 6.5));
    }

    const activeYaw = currentYawRef.current + springAngleRef.current;
    applyCategoryMotion(espressoRef.current, w[0], springScaleRef.current, activeYaw);
    applyCategoryMotion(coldBrewsRef.current, w[1], springScaleRef.current, activeYaw);
    applyCategoryMotion(continentalRef.current, w[2], springScaleRef.current, activeYaw);
    applyCategoryMotion(bakeryRef.current, w[3], springScaleRef.current, activeYaw);
  });

  if (!cad) return null;

  return (
    <group>
      {/* Shared Beveled Travertine Tasting Board (y = 0.000 .. 0.014) */}
      <mesh geometry={cad.boardGeo} material={materials.travertine} castShadow receiveShadow />

      {/* 1. ESPRESSO BAR */}
      <group ref={espressoRef} position={[0, BOARD_HEIGHT, 0]}>
        <group position={[-0.02, 0, -0.004]}>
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
            geometry={cad.cupHandleGeo}
            material={materials.stonewareExterior}
            rotation={[0, -0.35, 0]}
            castShadow
            receiveShadow
          />
          <mesh geometry={cad.cremaGeo} material={materials.espressoCrema} receiveShadow />
        </group>

        <mesh
          geometry={cad.bean1Geo}
          material={materials.roastedBean}
          position={[0.074, 0, 0.012]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={cad.bean2Geo}
          material={materials.roastedBean}
          position={[0.088, 0, 0.028]}
          castShadow
          receiveShadow
        />
        <mesh
          geometry={cad.bean3Geo}
          material={materials.roastedBean}
          position={[0.072, 0, 0.048]}
          castShadow
          receiveShadow
        />
      </group>

      {/* 2. COLD BREWS */}
      <group ref={coldBrewsRef} position={[0, BOARD_HEIGHT, 0]}>
        <mesh
          geometry={cad.coldGlassGeo}
          material={materials.condensationGlass}
          castShadow
          receiveShadow
        />
        <mesh geometry={cad.coldLiquidGeo} material={materials.icedLatteLiquid} receiveShadow />
        <mesh
          geometry={cad.coldIce1Geo}
          material={materials.iceCube}
          position={[-0.01, 0.084, 0.005]}
          rotation={[0.36, 0.5, -0.22]}
        />
        <mesh
          geometry={cad.coldIce2Geo}
          material={materials.iceCube}
          position={[0.01, 0.088, -0.006]}
          rotation={[-0.26, -0.6, 0.38]}
        />
        <mesh
          geometry={cad.coldIce3Geo}
          material={materials.iceCube}
          position={[-0.002, 0.076, -0.01]}
          rotation={[0.5, 0.2, 0.3]}
        />
        <mesh
          geometry={cad.coldStrawGeo}
          material={materials.agedBrass}
          rotation={[0, 0.22, 0]}
          castShadow
          receiveShadow
        />
      </group>

      {/* 3. CONTINENTAL PLATES */}
      <group ref={continentalRef} position={[0, BOARD_HEIGHT, 0]}>
        <group position={[-0.01, 0, 0]}>
          <mesh
            geometry={cad.pastaBowlExteriorGeo}
            material={materials.stonewareExterior}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={cad.pastaBowlInteriorGeo}
            material={materials.stonewareGlaze}
            castShadow
            receiveShadow
          />

          {cad.rigatoniGeos.map((geo, idx) => (
            <mesh
              key={idx}
              geometry={geo}
              material={materials.pastaRigatoni}
              castShadow
              receiveShadow
            />
          ))}

          <mesh
            geometry={cad.basilLeaf1Geo}
            material={materials.botanicalLeaf}
            position={[-0.014, 0.032, 0.004]}
            rotation={[0.18, 0.65, 0.14]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={cad.basilLeaf2Geo}
            material={materials.botanicalLeaf}
            position={[0.012, 0.031, -0.006]}
            rotation={[-0.14, -2.15, 0.2]}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={cad.basilLeaf3Geo}
            material={materials.botanicalLeaf}
            position={[-0.002, 0.035, -0.014]}
            rotation={[0.22, -0.85, -0.15]}
            castShadow
            receiveShadow
          />
        </group>

        <mesh
          geometry={cad.pastaForkGeo}
          material={materials.agedBrass}
          position={cad.pastaForkOrigin}
          quaternion={cad.pastaForkQuat}
          castShadow
          receiveShadow
        />
      </group>

      {/* 4. BAKERY & BITES */}
      <group ref={bakeryRef} position={[0, BOARD_HEIGHT, 0]}>
        <group position={[-0.012, 0, 0.004]}>
          <mesh
            geometry={cad.dessertPlateExteriorGeo}
            material={materials.stonewareExterior}
            castShadow
            receiveShadow
          />
          <mesh
            geometry={cad.dessertPlateInteriorGeo}
            material={materials.stonewareGlaze}
            castShadow
            receiveShadow
          />

          {/* Layered Chamfered Brownie Slice seated strictly on plate well floor (y = 0.0044) */}
          <group position={[-0.006, 0.0044, -0.002]} rotation={[0, 0.24, 0]}>
            <mesh
              geometry={cad.pastryCrustGeo}
              material={materials.pastaRigatoni}
              position={[0, 0, 0]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={cad.pastryBodyGeo}
              material={materials.roastedBean}
              position={[0, 0.0055, 0]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={cad.pastryGanacheGeo}
              material={materials.pastryGanache}
              position={[0, 0.017, 0]}
              castShadow
              receiveShadow
            />
            <mesh
              geometry={cad.pastryDrizzleGeo}
              material={materials.pastryGanache}
              position={[0, 0.023, 0]}
              castShadow
              receiveShadow
            />
          </group>
        </group>

        <mesh
          geometry={cad.dessertForkGeo}
          material={materials.agedBrass}
          position={cad.dessertForkOrigin}
          quaternion={cad.dessertForkQuat}
          castShadow
          receiveShadow
        />
      </group>
    </group>
  );
}
