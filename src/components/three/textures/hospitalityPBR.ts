import * as THREE from 'three';
import type { HospitalityPBRMaterials } from '../types';
import { createCafePBRMaterials } from './proceduralPBR';

const TEX_SIZE = 256;

interface RGB {
  r: number;
  g: number;
  b: number;
}

interface PBRMapTriplet {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerpRGB(a: RGB, b: RGB, t: number): RGB {
  const k = clamp01(t);
  return {
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
  };
}

/** Deterministic Mulberry32 PRNG */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Periodic 2D integer hash returning [0, 1] for seamless tileable noise */
function hashPeriodic(
  ix: number,
  iy: number,
  periodX: number,
  periodY: number,
  seed: number,
): number {
  const x = ((ix % periodX) + periodX) % periodX;
  const y = ((iy % periodY) + periodY) % periodY;
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Seamless tileable 2D value noise over u, v in [0, 1) */
function periodicNoise(
  u: number,
  v: number,
  periodX: number,
  periodY: number,
  seed: number,
): number {
  const fx = u * periodX;
  const fy = v * periodY;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;

  const sx = tx * tx * tx * (tx * (tx * 6 - 15) + 10);
  const sy = ty * ty * ty * (ty * (ty * 6 - 15) + 10);

  const n00 = hashPeriodic(ix, iy, periodX, periodY, seed);
  const n10 = hashPeriodic(ix + 1, iy, periodX, periodY, seed);
  const n01 = hashPeriodic(ix, iy + 1, periodX, periodY, seed);
  const n11 = hashPeriodic(ix + 1, iy + 1, periodX, periodY, seed);

  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

/** Multi-octave seamless tileable FBM in [0, 1] */
function periodicFbm(
  u: number,
  v: number,
  basePeriodX: number,
  basePeriodY: number,
  octaves: number,
  seed: number,
): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let px = basePeriodX;
  let py = basePeriodY;

  for (let i = 0; i < octaves; i += 1) {
    sum += amp * periodicNoise(u, v, px, py, seed + i * 1013);
    norm += amp;
    amp *= 0.5;
    px *= 2;
    py *= 2;
  }

  return sum / norm;
}

function createCanvasBuffer(): {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  imageData: ImageData;
} {
  const canvas = document.createElement('canvas');
  canvas.width = TEX_SIZE;
  canvas.height = TEX_SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to acquire 2D context for hospitality PBR texture generation.');
  }
  const imageData = ctx.createImageData(TEX_SIZE, TEX_SIZE);
  return { canvas, ctx, imageData };
}

function createCanvasTexture(
  canvas: HTMLCanvasElement,
  colorSpace: THREE.ColorSpace,
  anisotropy: number,
  repeatX: number,
  repeatY: number,
  textures: THREE.CanvasTexture[],
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  textures.push(tex);
  return tex;
}

function generateCondensationGlassMaps(
  anisotropy: number,
  textures: THREE.CanvasTexture[],
): { roughness: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const roughBuf = createCanvasBuffer();
  const bumpBuf = createCanvasBuffer();

  const rData = roughBuf.imageData.data;
  const bData = bumpBuf.imageData.data;

  // Chilled mist haze base over clear glass
  for (let y = 0; y < TEX_SIZE; y += 1) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x += 1) {
      const u = x / TEX_SIZE;
      const idx = (y * TEX_SIZE + x) * 4;

      const mist = periodicFbm(u, v, 4, 4, 3, 2101);
      const chillGrad = smoothstep(0.15, 0.9, mist);

      // Roughness: crisp dry glass (~0.04) to soft chilled mist (~0.24)
      const roughVal = clampByte((0.04 + chillGrad * 0.2) * 255);
      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;

      // Neutral base bump
      const baseBump = clampByte((0.22 + mist * 0.06) * 255);
      bData[idx] = baseBump;
      bData[idx + 1] = baseBump;
      bData[idx + 2] = baseBump;
      bData[idx + 3] = 255;
    }
  }

  // Scatter micro-droplet beads with seamless wrap-around and subtle vertical elongation
  const rng = createRng(73915);
  const dropletCount = 460;
  for (let i = 0; i < dropletCount; i += 1) {
    const cx = rng() * TEX_SIZE;
    const cy = rng() * TEX_SIZE;
    const radius = 1.1 + Math.pow(rng(), 2.1) * 4.4;
    const stretchY = radius > 3.2 ? 1.32 : 1.08;
    const irX = Math.ceil(radius + 1);
    const irY = Math.ceil(radius * stretchY + 1);

    for (let dy = -irY; dy <= irY; dy += 1) {
      for (let dx = -irX; dx <= irX; dx += 1) {
        const dist = Math.hypot(dx, dy / stretchY);
        if (dist > radius) continue;

        const normR = dist / radius;
        const dome = Math.sqrt(Math.max(0, 1 - normR * normR));
        const px = (((Math.floor(cx) + dx) % TEX_SIZE) + TEX_SIZE) % TEX_SIZE;
        const py = (((Math.floor(cy) + dy) % TEX_SIZE) + TEX_SIZE) % TEX_SIZE;
        const idx = (py * TEX_SIZE + px) * 4;

        // Water bead is glossy (ultra-low roughness) & raised in bump map
        const targetRough = clampByte(lerp(rData[idx], 8, dome * 0.92));
        rData[idx] = targetRough;
        rData[idx + 1] = targetRough;
        rData[idx + 2] = targetRough;

        const targetBump = Math.max(bData[idx], clampByte((0.28 + dome * 0.72) * 255));
        bData[idx] = targetBump;
        bData[idx + 1] = targetBump;
        bData[idx + 2] = targetBump;
      }
    }
  }

  roughBuf.ctx.putImageData(roughBuf.imageData, 0, 0);
  bumpBuf.ctx.putImageData(bumpBuf.imageData, 0, 0);

  return {
    roughness: createCanvasTexture(roughBuf.canvas, THREE.NoColorSpace, anisotropy, 2, 2, textures),
    bump: createCanvasTexture(bumpBuf.canvas, THREE.NoColorSpace, anisotropy, 2, 2, textures),
  };
}

function generateIcedLatteLiquidMaps(
  anisotropy: number,
  textures: THREE.CanvasTexture[],
): PBRMapTriplet {
  const albedoBuf = createCanvasBuffer();
  const roughBuf = createCanvasBuffer();
  const bumpBuf = createCanvasBuffer();

  const espressoDark: RGB = { r: 62, g: 33, b: 18 };
  const caramelRibbon: RGB = { r: 158, g: 94, b: 48 };
  const milkCream: RGB = { r: 229, g: 210, b: 184 };
  const oatFoam: RGB = { r: 240, g: 228, b: 208 };

  const aData = albedoBuf.imageData.data;
  const rData = roughBuf.imageData.data;
  const bData = bumpBuf.imageData.data;

  for (let y = 0; y < TEX_SIZE; y += 1) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x += 1) {
      const u = x / TEX_SIZE;
      const idx = (y * TEX_SIZE + x) * 4;

      const warpU = periodicFbm(u, v, 3, 3, 3, 3101);
      const warpV = periodicFbm(u, v, 4, 4, 3, 3167);
      const swirl =
        0.5 +
        0.5 *
          Math.sin(
            (u + warpU * 0.42) * Math.PI * 2 * 2 +
              (v + warpV * 0.35) * Math.PI * 2 * 3,
          );
      const milkPlume = periodicFbm(u + warpU * 0.14, v + warpV * 0.14, 5, 5, 3, 3203);
      const microBubble = periodicNoise(u, v, 48, 48, 3251);

      let col = lerpRGB(espressoDark, caramelRibbon, smoothstep(0.2, 0.72, swirl));
      col = lerpRGB(col, milkCream, smoothstep(0.42, 0.85, milkPlume));
      col = lerpRGB(col, oatFoam, smoothstep(0.75, 0.96, milkPlume * 0.7 + swirl * 0.3) * 0.65);

      aData[idx] = clampByte(col.r);
      aData[idx + 1] = clampByte(col.g);
      aData[idx + 2] = clampByte(col.b);
      aData[idx + 3] = 255;

      const roughVal = clampByte((0.14 + milkPlume * 0.06 + microBubble * 0.04) * 255);
      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;

      const bumpVal = clampByte((0.46 + swirl * 0.16 + microBubble * 0.18) * 255);
      bData[idx] = bumpVal;
      bData[idx + 1] = bumpVal;
      bData[idx + 2] = bumpVal;
      bData[idx + 3] = 255;
    }
  }

  albedoBuf.ctx.putImageData(albedoBuf.imageData, 0, 0);
  roughBuf.ctx.putImageData(roughBuf.imageData, 0, 0);
  bumpBuf.ctx.putImageData(bumpBuf.imageData, 0, 0);

  return {
    albedo: createCanvasTexture(albedoBuf.canvas, THREE.SRGBColorSpace, anisotropy, 1, 1, textures),
    roughness: createCanvasTexture(roughBuf.canvas, THREE.NoColorSpace, anisotropy, 1, 1, textures),
    bump: createCanvasTexture(bumpBuf.canvas, THREE.NoColorSpace, anisotropy, 1, 1, textures),
  };
}

function generateIceCubeMaps(
  anisotropy: number,
  textures: THREE.CanvasTexture[],
): PBRMapTriplet {
  const albedoBuf = createCanvasBuffer();
  const roughBuf = createCanvasBuffer();
  const bumpBuf = createCanvasBuffer();

  const iceCore: RGB = { r: 222, g: 236, b: 242 };
  const iceFrost: RGB = { r: 244, g: 249, b: 252 };

  const aData = albedoBuf.imageData.data;
  const rData = roughBuf.imageData.data;
  const bData = bumpBuf.imageData.data;

  for (let y = 0; y < TEX_SIZE; y += 1) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x += 1) {
      const u = x / TEX_SIZE;
      const idx = (y * TEX_SIZE + x) * 4;

      const facetA = periodicFbm(u, v, 4, 4, 3, 4109);
      const fracture = 1 - Math.abs(periodicNoise(u, v, 10, 10, 4139) * 2 - 1);
      const frostGrain = periodicNoise(u, v, 36, 36, 4177);

      const frostMask = smoothstep(0.55, 0.92, fracture * 0.65 + facetA * 0.35);
      const col = lerpRGB(iceCore, iceFrost, frostMask);

      aData[idx] = clampByte(col.r);
      aData[idx + 1] = clampByte(col.g);
      aData[idx + 2] = clampByte(col.b);
      aData[idx + 3] = 255;

      const roughVal = clampByte((0.08 + frostMask * 0.16 + frostGrain * 0.08) * 255);
      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;

      const bumpVal = clampByte((0.36 + facetA * 0.32 + fracture * 0.24) * 255);
      bData[idx] = bumpVal;
      bData[idx + 1] = bumpVal;
      bData[idx + 2] = bumpVal;
      bData[idx + 3] = 255;
    }
  }

  albedoBuf.ctx.putImageData(albedoBuf.imageData, 0, 0);
  roughBuf.ctx.putImageData(roughBuf.imageData, 0, 0);
  bumpBuf.ctx.putImageData(bumpBuf.imageData, 0, 0);

  return {
    albedo: createCanvasTexture(albedoBuf.canvas, THREE.SRGBColorSpace, anisotropy, 1, 1, textures),
    roughness: createCanvasTexture(roughBuf.canvas, THREE.NoColorSpace, anisotropy, 1, 1, textures),
    bump: createCanvasTexture(bumpBuf.canvas, THREE.NoColorSpace, anisotropy, 1, 1, textures),
  };
}

function generatePastryGanacheMaps(
  anisotropy: number,
  textures: THREE.CanvasTexture[],
): PBRMapTriplet {
  const albedoBuf = createCanvasBuffer();
  const roughBuf = createCanvasBuffer();
  const bumpBuf = createCanvasBuffer();

  const cocoaDeep: RGB = { r: 38, g: 21, b: 14 };
  const ganacheSatin: RGB = { r: 64, g: 36, b: 23 };
  const roastedCrumb: RGB = { r: 86, g: 49, b: 31 };

  const aData = albedoBuf.imageData.data;
  const rData = roughBuf.imageData.data;
  const bData = bumpBuf.imageData.data;

  for (let y = 0; y < TEX_SIZE; y += 1) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x += 1) {
      const u = x / TEX_SIZE;
      const idx = (y * TEX_SIZE + x) * 4;

      const swirl = periodicFbm(u, v, 4, 4, 3, 5101);
      const crumb = periodicFbm(u, v, 18, 18, 3, 5147);
      const microPore = periodicNoise(u, v, 54, 54, 5189);

      let col = lerpRGB(cocoaDeep, ganacheSatin, smoothstep(0.25, 0.78, swirl));
      col = lerpRGB(col, roastedCrumb, smoothstep(0.62, 0.92, crumb) * 0.45);

      aData[idx] = clampByte(col.r);
      aData[idx + 1] = clampByte(col.g);
      aData[idx + 2] = clampByte(col.b);
      aData[idx + 3] = 255;

      // Satin ganache sheen with slightly drier baked crumb speckles
      const roughVal = clampByte((0.2 + (1 - swirl) * 0.1 + crumb * 0.12) * 255);
      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;

      const bumpVal = clampByte((0.38 + swirl * 0.28 + microPore * 0.24) * 255);
      bData[idx] = bumpVal;
      bData[idx + 1] = bumpVal;
      bData[idx + 2] = bumpVal;
      bData[idx + 3] = 255;
    }
  }

  albedoBuf.ctx.putImageData(albedoBuf.imageData, 0, 0);
  roughBuf.ctx.putImageData(roughBuf.imageData, 0, 0);
  bumpBuf.ctx.putImageData(bumpBuf.imageData, 0, 0);

  return {
    albedo: createCanvasTexture(albedoBuf.canvas, THREE.SRGBColorSpace, anisotropy, 2, 2, textures),
    roughness: createCanvasTexture(roughBuf.canvas, THREE.NoColorSpace, anisotropy, 2, 2, textures),
    bump: createCanvasTexture(bumpBuf.canvas, THREE.NoColorSpace, anisotropy, 2, 2, textures),
  };
}

function generatePastaRigatoniMaps(
  anisotropy: number,
  textures: THREE.CanvasTexture[],
): PBRMapTriplet {
  const albedoBuf = createCanvasBuffer();
  const roughBuf = createCanvasBuffer();
  const bumpBuf = createCanvasBuffer();

  const semolinaWarm: RGB = { r: 224, g: 180, b: 108 };
  const pastaToasted: RGB = { r: 204, g: 152, b: 84 };
  const tomatoGlaze: RGB = { r: 182, g: 76, b: 44 };
  const herbFleck: RGB = { r: 62, g: 82, b: 46 };

  const aData = albedoBuf.imageData.data;
  const rData = roughBuf.imageData.data;
  const bData = bumpBuf.imageData.data;

  for (let y = 0; y < TEX_SIZE; y += 1) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x += 1) {
      const u = x / TEX_SIZE;
      const idx = (y * TEX_SIZE + x) * 4;

      // Extruded bronze-die rigatoni flutes along U
      const ridgeWarp = periodicNoise(u, v, 4, 8, 6101) * 0.04;
      const ridge = 0.5 + 0.5 * Math.sin((u + ridgeWarp) * Math.PI * 2 * 20);
      const saucePool = periodicFbm(u, v, 5, 5, 3, 6143);
      const herbNoise = periodicNoise(u, v, 42, 42, 6197);
      const semolinaGrain = periodicNoise(u, v, 56, 56, 6221);

      let col = lerpRGB(pastaToasted, semolinaWarm, ridge * 0.72 + semolinaGrain * 0.28);
      const sauceMask = smoothstep(0.46, 0.78, saucePool * 0.75 + (1 - ridge) * 0.25);
      col = lerpRGB(col, tomatoGlaze, sauceMask * 0.68);

      const herbMask = smoothstep(0.84, 0.94, herbNoise);
      col = lerpRGB(col, herbFleck, herbMask * 0.85);

      aData[idx] = clampByte(col.r);
      aData[idx + 1] = clampByte(col.g);
      aData[idx + 2] = clampByte(col.b);
      aData[idx + 3] = 255;

      // Sauce pools are glossier (0.28); semolina ridges are matte (0.54)
      const roughVal = clampByte(
        lerp(0.48 + semolinaGrain * 0.1, 0.26, sauceMask) * 255,
      );
      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;

      const bumpVal = clampByte((0.26 + ridge * 0.56 + semolinaGrain * 0.14) * 255);
      bData[idx] = bumpVal;
      bData[idx + 1] = bumpVal;
      bData[idx + 2] = bumpVal;
      bData[idx + 3] = 255;
    }
  }

  albedoBuf.ctx.putImageData(albedoBuf.imageData, 0, 0);
  roughBuf.ctx.putImageData(roughBuf.imageData, 0, 0);
  bumpBuf.ctx.putImageData(bumpBuf.imageData, 0, 0);

  return {
    albedo: createCanvasTexture(albedoBuf.canvas, THREE.SRGBColorSpace, anisotropy, 2, 2, textures),
    roughness: createCanvasTexture(roughBuf.canvas, THREE.NoColorSpace, anisotropy, 2, 2, textures),
    bump: createCanvasTexture(bumpBuf.canvas, THREE.NoColorSpace, anisotropy, 2, 2, textures),
  };
}

function generateBotanicalLeafMaps(
  anisotropy: number,
  textures: THREE.CanvasTexture[],
): PBRMapTriplet {
  const albedoBuf = createCanvasBuffer();
  const roughBuf = createCanvasBuffer();
  const bumpBuf = createCanvasBuffer();

  const basilDeep: RGB = { r: 44, g: 68, b: 40 };
  const oliveMid: RGB = { r: 68, g: 98, b: 54 };
  const veinPale: RGB = { r: 98, g: 128, b: 74 };

  const aData = albedoBuf.imageData.data;
  const rData = roughBuf.imageData.data;
  const bData = bumpBuf.imageData.data;

  for (let y = 0; y < TEX_SIZE; y += 1) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x += 1) {
      const u = x / TEX_SIZE;
      const idx = (y * TEX_SIZE + x) * 4;

      // Central midrib + chevron lateral leaf veins
      const distCenter = Math.abs(u - 0.5);
      const midrib = 1 - smoothstep(0.012, 0.04, distCenter);
      const lateralPhase = (v * 7 + distCenter * 4.5) * Math.PI * 2;
      const lateralVein = smoothstep(0.72, 0.96, 0.5 + 0.5 * Math.sin(lateralPhase)) * 0.55;
      const leafMottle = periodicFbm(u, v, 5, 5, 3, 7103);
      const cellGrain = periodicNoise(u, v, 44, 44, 7151);

      const veinFactor = clamp01(Math.max(midrib, lateralVein));
      let col = lerpRGB(basilDeep, oliveMid, 0.35 + leafMottle * 0.65);
      col = lerpRGB(col, veinPale, veinFactor * 0.65);

      aData[idx] = clampByte(col.r);
      aData[idx + 1] = clampByte(col.g);
      aData[idx + 2] = clampByte(col.b);
      aData[idx + 3] = 255;

      const roughVal = clampByte((0.46 + (1 - leafMottle) * 0.14 + cellGrain * 0.08) * 255);
      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;

      const bumpVal = clampByte((0.36 + veinFactor * 0.42 + cellGrain * 0.18) * 255);
      bData[idx] = bumpVal;
      bData[idx + 1] = bumpVal;
      bData[idx + 2] = bumpVal;
      bData[idx + 3] = 255;
    }
  }

  albedoBuf.ctx.putImageData(albedoBuf.imageData, 0, 0);
  roughBuf.ctx.putImageData(roughBuf.imageData, 0, 0);
  bumpBuf.ctx.putImageData(bumpBuf.imageData, 0, 0);

  return {
    albedo: createCanvasTexture(albedoBuf.canvas, THREE.SRGBColorSpace, anisotropy, 1, 1, textures),
    roughness: createCanvasTexture(roughBuf.canvas, THREE.NoColorSpace, anisotropy, 1, 1, textures),
    bump: createCanvasTexture(bumpBuf.canvas, THREE.NoColorSpace, anisotropy, 1, 1, textures),
  };
}

function generateWarmFilamentMaps(
  anisotropy: number,
  textures: THREE.CanvasTexture[],
): { roughness: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const roughBuf = createCanvasBuffer();
  const bumpBuf = createCanvasBuffer();

  const rData = roughBuf.imageData.data;
  const bData = bumpBuf.imageData.data;

  for (let y = 0; y < TEX_SIZE; y += 1) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x += 1) {
      const u = x / TEX_SIZE;
      const idx = (y * TEX_SIZE + x) * 4;

      const coil = 0.5 + 0.5 * Math.sin((u * 28 + v * 2) * Math.PI * 2);
      const roughVal = clampByte((0.2 + coil * 0.12) * 255);
      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;

      const bumpVal = clampByte((0.35 + coil * 0.55) * 255);
      bData[idx] = bumpVal;
      bData[idx + 1] = bumpVal;
      bData[idx + 2] = bumpVal;
      bData[idx + 3] = 255;
    }
  }

  roughBuf.ctx.putImageData(roughBuf.imageData, 0, 0);
  bumpBuf.ctx.putImageData(bumpBuf.imageData, 0, 0);

  return {
    roughness: createCanvasTexture(roughBuf.canvas, THREE.NoColorSpace, anisotropy, 2, 1, textures),
    bump: createCanvasTexture(bumpBuf.canvas, THREE.NoColorSpace, anisotropy, 2, 1, textures),
  };
}

export function createHospitalityPBRMaterials(maxAnisotropy = 4): {
  materials: HospitalityPBRMaterials;
  dispose: () => void;
} {
  const anisotropy = Math.max(1, Math.min(8, Math.floor(maxAnisotropy)));
  const base = createCafePBRMaterials(anisotropy);
  const extendedTextures: THREE.CanvasTexture[] = [];

  const condensationMaps = generateCondensationGlassMaps(anisotropy, extendedTextures);
  const icedLatteMaps = generateIcedLatteLiquidMaps(anisotropy, extendedTextures);
  const iceCubeMaps = generateIceCubeMaps(anisotropy, extendedTextures);
  const pastryMaps = generatePastryGanacheMaps(anisotropy, extendedTextures);
  const pastaMaps = generatePastaRigatoniMaps(anisotropy, extendedTextures);
  const botanicalMaps = generateBotanicalLeafMaps(anisotropy, extendedTextures);
  const filamentMaps = generateWarmFilamentMaps(anisotropy, extendedTextures);

  const extendedMaterials = {
    condensationGlass: new THREE.MeshPhysicalMaterial({
      color: '#F7FAFB',
      roughnessMap: condensationMaps.roughness,
      bumpMap: condensationMaps.bump,
      bumpScale: 0.0011,
      transmission: 0.68,
      roughness: 0.09,
      metalness: 0.0,
      ior: 1.49,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      thickness: 0.018,
      envMapIntensity: 1.2,
    }),
    icedLatteLiquid: new THREE.MeshPhysicalMaterial({
      map: icedLatteMaps.albedo,
      roughnessMap: icedLatteMaps.roughness,
      bumpMap: icedLatteMaps.bump,
      bumpScale: 0.0006,
      roughness: 0.18,
      metalness: 0.0,
      clearcoat: 0.6,
      clearcoatRoughness: 0.14,
      ior: 1.35,
      envMapIntensity: 1.0,
    }),
    iceCube: new THREE.MeshPhysicalMaterial({
      map: iceCubeMaps.albedo,
      roughnessMap: iceCubeMaps.roughness,
      bumpMap: iceCubeMaps.bump,
      bumpScale: 0.0012,
      roughness: 0.16,
      metalness: 0.0,
      clearcoat: 0.9,
      clearcoatRoughness: 0.08,
      ior: 1.31,
      transmission: 0,
      transparent: false,
      envMapIntensity: 1.18,
    }),
    pastryGanache: new THREE.MeshPhysicalMaterial({
      map: pastryMaps.albedo,
      roughnessMap: pastryMaps.roughness,
      bumpMap: pastryMaps.bump,
      bumpScale: 0.0016,
      roughness: 0.28,
      metalness: 0.0,
      clearcoat: 0.55,
      clearcoatRoughness: 0.2,
      ior: 1.42,
      envMapIntensity: 0.95,
    }),
    pastaRigatoni: new THREE.MeshStandardMaterial({
      map: pastaMaps.albedo,
      roughnessMap: pastaMaps.roughness,
      bumpMap: pastaMaps.bump,
      bumpScale: 0.0022,
      roughness: 0.42,
      metalness: 0.0,
      envMapIntensity: 0.88,
    }),
    botanicalLeaf: new THREE.MeshStandardMaterial({
      map: botanicalMaps.albedo,
      roughnessMap: botanicalMaps.roughness,
      bumpMap: botanicalMaps.bump,
      bumpScale: 0.0014,
      roughness: 0.54,
      metalness: 0.0,
      envMapIntensity: 0.82,
    }),
    warmFilamentGlow: new THREE.MeshStandardMaterial({
      color: '#FFE0AE',
      emissive: '#FFA94D',
      emissiveIntensity: 2.0,
      roughness: 0.25,
      roughnessMap: filamentMaps.roughness,
      bumpMap: filamentMaps.bump,
      bumpScale: 0.0005,
      metalness: 0.15,
    }),
  };

  const materials: HospitalityPBRMaterials = {
    ...base.materials,
    ...extendedMaterials,
  };

  const dispose = (): void => {
    base.dispose();

    const textureSet = new Set<THREE.Texture>(extendedTextures);
    const matList = Object.values(extendedMaterials) as THREE.Material[];
    for (const mat of matList) {
      const candidate = mat as THREE.MeshStandardMaterial & THREE.MeshPhysicalMaterial;
      if (candidate.map) textureSet.add(candidate.map);
      if (candidate.roughnessMap) textureSet.add(candidate.roughnessMap);
      if (candidate.bumpMap) textureSet.add(candidate.bumpMap);
      mat.dispose();
    }

    for (const tex of textureSet) {
      tex.dispose();
    }
  };

  return { materials, dispose };
}
