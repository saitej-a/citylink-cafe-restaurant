import * as THREE from 'three';
import type { CafePBRMaterials } from '../types';

const TEX_SIZE = 256;

interface RGB {
  r: number;
  g: number;
  b: number;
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

/** Deterministic fast PRNG (Mulberry32) */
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
function hashPeriodic(ix: number, iy: number, periodX: number, periodY: number, seed: number): number {
  const x = ((ix % periodX) + periodX) % periodX;
  const y = ((iy % periodY) + periodY) % periodY;
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/** Seamless tileable 2D value noise over u, v in [0, 1) */
function periodicNoise(u: number, v: number, periodX: number, periodY: number, seed: number): number {
  const fx = u * periodX;
  const fy = v * periodY;
  const ix = Math.floor(fx);
  const iy = Math.floor(fy);
  const tx = fx - ix;
  const ty = fy - iy;

  // Quintic interpolation curve for smooth derivatives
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
    throw new Error('Unable to acquire 2D context for procedural PBR texture generation.');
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

interface PBRMapTriplet {
  albedo: THREE.CanvasTexture;
  roughness: THREE.CanvasTexture;
  bump: THREE.CanvasTexture;
}

function generateStonewareExteriorMaps(
  anisotropy: number,
  textures: THREE.CanvasTexture[],
): PBRMapTriplet {
  const albedoBuf = createCanvasBuffer();
  const roughBuf = createCanvasBuffer();
  const bumpBuf = createCanvasBuffer();

  const clayBase: RGB = { r: 221, g: 210, b: 194 }; // #DDD2C2
  const clayWarm: RGB = { r: 230, g: 220, b: 204 };
  const clayToasted: RGB = { r: 199, g: 185, b: 165 };

  const aData = albedoBuf.imageData.data;
  const rData = roughBuf.imageData.data;
  const bData = bumpBuf.imageData.data;

  // Base kiln clay body + wheel-thrown horizontal micro-rings
  for (let y = 0; y < TEX_SIZE; y += 1) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x += 1) {
      const u = x / TEX_SIZE;
      const idx = (y * TEX_SIZE + x) * 4;

      const macro = periodicFbm(u, v, 4, 4, 4, 101);
      const microGrain = periodicNoise(u, v, 64, 64, 207);
      const wheelRing =
        0.5 +
        0.5 * Math.sin(v * Math.PI * 2 * 22 + periodicNoise(u, v, 6, 12, 311) * 1.4);

      let col = lerpRGB(clayToasted, clayWarm, macro * 0.72 + wheelRing * 0.28);
      col = lerpRGB(col, clayBase, 0.42);
      const grainDelta = (microGrain - 0.5) * 14;

      aData[idx] = clampByte(col.r + grainDelta);
      aData[idx + 1] = clampByte(col.g + grainDelta * 0.94);
      aData[idx + 2] = clampByte(col.b + grainDelta * 0.86);
      aData[idx + 3] = 255;

      // Roughness: bisque ceramic ~0.72 - 0.88 mapped to [0, 255]
      const roughVal = clampByte((0.74 + (1 - macro) * 0.08 + microGrain * 0.09) * 255);
      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;

      // Bump: gentle throwing rings + tactile sand-grog grain
      const bumpVal = clampByte((0.46 + wheelRing * 0.14 + microGrain * 0.34) * 255);
      bData[idx] = bumpVal;
      bData[idx + 1] = bumpVal;
      bData[idx + 2] = bumpVal;
      bData[idx + 3] = 255;
    }
  }

  // Scatter irregular iron mineral flecks with seamless wrap-around
  const rng = createRng(48271);
  const fleckCount = 1150;
  for (let i = 0; i < fleckCount; i += 1) {
    const cx = rng() * TEX_SIZE;
    const cy = rng() * TEX_SIZE;
    const radius = 0.7 + rng() * 1.9;
    const darkness = 0.45 + rng() * 0.55;
    const ir = Math.ceil(radius + 1);

    for (let dy = -ir; dy <= ir; dy += 1) {
      for (let dx = -ir; dx <= ir; dx += 1) {
        const dist = Math.hypot(dx, dy);
        if (dist > radius + 0.8) continue;

        const px = (((Math.floor(cx) + dx) % TEX_SIZE) + TEX_SIZE) % TEX_SIZE;
        const py = (((Math.floor(cy) + dy) % TEX_SIZE) + TEX_SIZE) % TEX_SIZE;
        const idx = (py * TEX_SIZE + px) * 4;

        const falloff = 1 - smoothstep(radius * 0.35, radius + 0.8, dist);
        const w = falloff * darkness;

        aData[idx] = clampByte(lerp(aData[idx], 58, w));
        aData[idx + 1] = clampByte(lerp(aData[idx + 1], 46, w));
        aData[idx + 2] = clampByte(lerp(aData[idx + 2], 38, w));

        // Iron flecks vitrify slightly in kiln (lower roughness, slightly recessed pit)
        rData[idx] = clampByte(lerp(rData[idx], 138, w * 0.65));
        rData[idx + 1] = rData[idx];
        rData[idx + 2] = rData[idx];

        bData[idx] = clampByte(lerp(bData[idx], 76, w * 0.75));
        bData[idx + 1] = bData[idx];
        bData[idx + 2] = bData[idx];
      }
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

function generateStonewareGlazeMaps(
  anisotropy: number,
  textures: THREE.CanvasTexture[],
): PBRMapTriplet {
  const albedoBuf = createCanvasBuffer();
  const roughBuf = createCanvasBuffer();
  const bumpBuf = createCanvasBuffer();

  const glazeCream: RGB = { r: 235, g: 226, b: 212 }; // #EBE2D4
  const glazeWarmPool: RGB = { r: 225, g: 213, b: 196 };

  const aData = albedoBuf.imageData.data;
  const rData = roughBuf.imageData.data;
  const bData = bumpBuf.imageData.data;

  for (let y = 0; y < TEX_SIZE; y += 1) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x += 1) {
      const u = x / TEX_SIZE;
      const idx = (y * TEX_SIZE + x) * 4;

      const pooling = periodicFbm(u, v, 3, 3, 3, 513);
      const microRipple = periodicFbm(u, v, 14, 14, 2, 619);

      const col = lerpRGB(glazeWarmPool, glazeCream, 0.35 + pooling * 0.65);
      aData[idx] = clampByte(col.r);
      aData[idx + 1] = clampByte(col.g);
      aData[idx + 2] = clampByte(col.b);
      aData[idx + 3] = 255;

      // Subtle glossy glaze roughness variation
      const roughVal = clampByte((0.1 + microRipple * 0.08 + (1 - pooling) * 0.03) * 255);
      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;

      // Gentle orange-peel kiln glaze ripple
      const bumpVal = clampByte((0.46 + microRipple * 0.14) * 255);
      bData[idx] = bumpVal;
      bData[idx + 1] = bumpVal;
      bData[idx + 2] = bumpVal;
      bData[idx + 3] = 255;
    }
  }

  // Ultra-sparse submerged mineral pinpoints beneath clearcoat
  const rng = createRng(91827);
  for (let i = 0; i < 140; i += 1) {
    const px = Math.floor(rng() * TEX_SIZE);
    const py = Math.floor(rng() * TEX_SIZE);
    const idx = (py * TEX_SIZE + px) * 4;
    aData[idx] = clampByte(lerp(aData[idx], 130, 0.45));
    aData[idx + 1] = clampByte(lerp(aData[idx + 1], 112, 0.45));
    aData[idx + 2] = clampByte(lerp(aData[idx + 2], 96, 0.45));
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

function generateTravertineMaps(
  anisotropy: number,
  textures: THREE.CanvasTexture[],
): PBRMapTriplet {
  const albedoBuf = createCanvasBuffer();
  const roughBuf = createCanvasBuffer();
  const bumpBuf = createCanvasBuffer();

  const stoneLight: RGB = { r: 222, g: 211, b: 193 };
  const stoneMid: RGB = { r: 216, g: 204, b: 184 }; // #D8CCB8
  const stoneVein: RGB = { r: 196, g: 179, b: 153 }; // #C4B399
  const stoneCavity: RGB = { r: 146, g: 129, b: 106 };

  const aData = albedoBuf.imageData.data;
  const rData = roughBuf.imageData.data;
  const bData = bumpBuf.imageData.data;

  for (let y = 0; y < TEX_SIZE; y += 1) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x += 1) {
      const u = x / TEX_SIZE;
      const idx = (y * TEX_SIZE + x) * 4;

      // Sedimentary horizontal mineral veins warped organically
      const warp = periodicFbm(u, v, 3, 6, 3, 701) * 0.08;
      const bandCoord = v + warp;
      const strata =
        0.5 * periodicNoise(u, bandCoord, 2, 16, 733) +
        0.32 * periodicNoise(u, bandCoord, 4, 32, 751) +
        0.18 * (0.5 + 0.5 * Math.sin(bandCoord * Math.PI * 2 * 9));

      const fineGrain = periodicNoise(u, v, 48, 48, 787);

      // Pitted horizontal travertine pores
      const poreNoise = periodicFbm(u, v, 10, 34, 3, 811);
      const poreMask = smoothstep(0.66, 0.78, poreNoise);

      let col = lerpRGB(stoneVein, stoneMid, smoothstep(0.22, 0.65, strata));
      col = lerpRGB(col, stoneLight, smoothstep(0.62, 0.9, strata) * 0.65);
      col = lerpRGB(col, stoneCavity, poreMask * 0.78);

      const grainJitter = (fineGrain - 0.5) * 10;
      aData[idx] = clampByte(col.r + grainJitter);
      aData[idx + 1] = clampByte(col.g + grainJitter * 0.92);
      aData[idx + 2] = clampByte(col.b + grainJitter * 0.84);
      aData[idx + 3] = 255;

      // Roughness: honed stone (~0.76) with rough porous cavities (~0.96)
      const roughVal = clampByte(
        lerp(0.76 + (1 - strata) * 0.08 + fineGrain * 0.06, 0.97, poreMask) * 255,
      );
      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;

      // Bump: recessed travertine cavities & subtle sedimentary bedding
      const bumpVal = clampByte(lerp(0.62 + strata * 0.18 + fineGrain * 0.1, 0.12, poreMask) * 255);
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
    albedo: createCanvasTexture(albedoBuf.canvas, THREE.SRGBColorSpace, anisotropy, 2, 1, textures),
    roughness: createCanvasTexture(roughBuf.canvas, THREE.NoColorSpace, anisotropy, 2, 1, textures),
    bump: createCanvasTexture(bumpBuf.canvas, THREE.NoColorSpace, anisotropy, 2, 1, textures),
  };
}

function generateAgedBrassMaps(
  anisotropy: number,
  textures: THREE.CanvasTexture[],
): PBRMapTriplet {
  const albedoBuf = createCanvasBuffer();
  const roughBuf = createCanvasBuffer();
  const bumpBuf = createCanvasBuffer();

  const brassCore: RGB = { r: 188, g: 148, b: 84 }; // #BC9454
  const brassPatina: RGB = { r: 152, g: 114, b: 58 };
  const brassHighlight: RGB = { r: 210, g: 173, b: 108 };

  const aData = albedoBuf.imageData.data;
  const rData = roughBuf.imageData.data;
  const bData = bumpBuf.imageData.data;

  for (let y = 0; y < TEX_SIZE; y += 1) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x += 1) {
      const u = x / TEX_SIZE;
      const idx = (y * TEX_SIZE + x) * 4;

      // Anisotropic brushed streaks along U
      const brushFine = periodicNoise(u, v, 4, 192, 907);
      const brushMed = periodicNoise(u, v, 2, 64, 919);
      const patinaCloud = periodicFbm(u, v, 4, 4, 3, 941);

      const streak = brushFine * 0.65 + brushMed * 0.35;
      let col = lerpRGB(brassPatina, brassCore, 0.35 + patinaCloud * 0.65);
      col = lerpRGB(col, brassHighlight, smoothstep(0.55, 0.95, streak) * 0.45);

      aData[idx] = clampByte(col.r);
      aData[idx + 1] = clampByte(col.g);
      aData[idx + 2] = clampByte(col.b);
      aData[idx + 3] = 255;

      // Directional micro-streak roughness (0.20 - 0.38)
      const roughVal = clampByte((0.21 + (1 - streak) * 0.13 + (1 - patinaCloud) * 0.05) * 255);
      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;

      // Fine directional brush relief
      const bumpVal = clampByte((0.4 + streak * 0.36) * 255);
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

function generateEspressoCremaMaps(
  anisotropy: number,
  textures: THREE.CanvasTexture[],
): PBRMapTriplet {
  const albedoBuf = createCanvasBuffer();
  const roughBuf = createCanvasBuffer();
  const bumpBuf = createCanvasBuffer();

  const hazelnut: RGB = { r: 186, g: 117, b: 57 }; // #BA7539
  const caramel: RGB = { r: 148, g: 81, b: 33 };
  const darkRoast: RGB = { r: 71, g: 34, b: 13 }; // #47220D
  const goldenFoam: RGB = { r: 212, g: 149, b: 84 };

  const aData = albedoBuf.imageData.data;
  const rData = roughBuf.imageData.data;
  const bData = bumpBuf.imageData.data;

  for (let y = 0; y < TEX_SIZE; y += 1) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x += 1) {
      const u = x / TEX_SIZE;
      const idx = (y * TEX_SIZE + x) * 4;

      const dx = u - 0.5;
      const dy = v - 0.5;
      const rad = Math.min(1, Math.hypot(dx, dy) * 2);
      const angle = Math.atan2(dy, dx);

      // Organic swirl warp + radial tiger-striping
      const swirlFbm = periodicFbm(u, v, 5, 5, 4, 1103);
      const swirlTheta = angle + rad * 2.4 + (swirlFbm - 0.5) * 1.9;
      const tigerWave =
        0.5 + 0.5 * Math.sin(swirlTheta * 7 + rad * 8.5 + swirlFbm * 4.2);
      const fineBubbles = periodicNoise(u, v, 72, 72, 1151);
      const mediumFoam = periodicFbm(u, v, 18, 18, 2, 1187);

      // Outer edge leans slightly richer/golden, core has deep tiger ribbons
      let col = lerpRGB(darkRoast, caramel, smoothstep(0.18, 0.72, tigerWave));
      col = lerpRGB(col, hazelnut, smoothstep(0.45, 0.92, tigerWave * 0.7 + mediumFoam * 0.3));
      col = lerpRGB(col, goldenFoam, smoothstep(0.75, 0.98, rad) * 0.38);

      // Micro-foam pinpoint speckles
      const bubbleRim = smoothstep(0.76, 0.94, fineBubbles);
      col = lerpRGB(col, goldenFoam, bubbleRim * 0.28);

      aData[idx] = clampByte(col.r);
      aData[idx + 1] = clampByte(col.g);
      aData[idx + 2] = clampByte(col.b);
      aData[idx + 3] = 255;

      // Silky velvety micro-foam roughness
      const roughVal = clampByte((0.26 + (1 - tigerWave) * 0.1 + fineBubbles * 0.12) * 255);
      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;

      // Fine cellular micro-foam bump
      const bumpVal = clampByte((0.42 + mediumFoam * 0.2 + fineBubbles * 0.34) * 255);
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

function generateRoastedBeanMaps(
  anisotropy: number,
  textures: THREE.CanvasTexture[],
): PBRMapTriplet {
  const albedoBuf = createCanvasBuffer();
  const roughBuf = createCanvasBuffer();
  const bumpBuf = createCanvasBuffer();

  const beanCore: RGB = { r: 45, g: 27, b: 18 }; // #2D1B12
  const beanDeep: RGB = { r: 28, g: 16, b: 10 };
  const beanSienna: RGB = { r: 66, g: 38, b: 23 };

  const aData = albedoBuf.imageData.data;
  const rData = roughBuf.imageData.data;
  const bData = bumpBuf.imageData.data;

  for (let y = 0; y < TEX_SIZE; y += 1) {
    const v = y / TEX_SIZE;
    for (let x = 0; x < TEX_SIZE; x += 1) {
      const u = x / TEX_SIZE;
      const idx = (y * TEX_SIZE + x) * 4;

      // Longitudinal fibrous bean hull grain + subtle roast crackle
      const grain = periodicFbm(u, v, 16, 5, 4, 1301);
      const cell = periodicNoise(u, v, 42, 24, 1327);
      const roastMottle = periodicFbm(u, v, 4, 4, 2, 1361);

      let col = lerpRGB(beanDeep, beanCore, smoothstep(0.2, 0.78, grain));
      col = lerpRGB(col, beanSienna, smoothstep(0.55, 0.92, roastMottle) * 0.45);

      aData[idx] = clampByte(col.r);
      aData[idx + 1] = clampByte(col.g);
      aData[idx + 2] = clampByte(col.b);
      aData[idx + 3] = 255;

      // Natural roasted coffee-oil sheen
      const roughVal = clampByte((0.36 + (1 - roastMottle) * 0.1 + cell * 0.08) * 255);
      rData[idx] = roughVal;
      rData[idx + 1] = roughVal;
      rData[idx + 2] = roughVal;
      rData[idx + 3] = 255;

      const bumpVal = clampByte((0.32 + grain * 0.44 + cell * 0.22) * 255);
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

export function disposeCafePBRMaterials(
  materials: CafePBRMaterials,
  textures: readonly THREE.Texture[] = [],
): void {
  const matEntries = Object.values(materials) as THREE.Material[];
  const textureSet = new Set<THREE.Texture>(textures);

  for (const mat of matEntries) {
    const candidate = mat as THREE.MeshStandardMaterial & THREE.MeshPhysicalMaterial;
    if (candidate.map) textureSet.add(candidate.map);
    if (candidate.roughnessMap) textureSet.add(candidate.roughnessMap);
    if (candidate.bumpMap) textureSet.add(candidate.bumpMap);
    mat.dispose();
  }

  for (const tex of textureSet) {
    tex.dispose();
  }
}

export function createCafePBRMaterials(maxAnisotropy = 4): {
  materials: CafePBRMaterials;
  dispose: () => void;
} {
  const anisotropy = Math.max(1, Math.min(8, Math.floor(maxAnisotropy)));
  const textures: THREE.CanvasTexture[] = [];

  const stonewareMaps = generateStonewareExteriorMaps(anisotropy, textures);
  const glazeMaps = generateStonewareGlazeMaps(anisotropy, textures);
  const travertineMaps = generateTravertineMaps(anisotropy, textures);
  const brassMaps = generateAgedBrassMaps(anisotropy, textures);
  const cremaMaps = generateEspressoCremaMaps(anisotropy, textures);
  const beanMaps = generateRoastedBeanMaps(anisotropy, textures);

  const materials: CafePBRMaterials = {
    stonewareExterior: new THREE.MeshStandardMaterial({
      map: stonewareMaps.albedo,
      roughnessMap: stonewareMaps.roughness,
      bumpMap: stonewareMaps.bump,
      bumpScale: 0.0018,
      roughness: 0.78,
      metalness: 0.02,
      envMapIntensity: 0.85,
    }),
    stonewareGlaze: new THREE.MeshPhysicalMaterial({
      map: glazeMaps.albedo,
      roughnessMap: glazeMaps.roughness,
      bumpMap: glazeMaps.bump,
      bumpScale: 0.0005,
      roughness: 0.14,
      metalness: 0.0,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
      ior: 1.52,
      reflectivity: 0.65,
      envMapIntensity: 1.05,
    }),
    travertine: new THREE.MeshStandardMaterial({
      map: travertineMaps.albedo,
      roughnessMap: travertineMaps.roughness,
      bumpMap: travertineMaps.bump,
      bumpScale: 0.0032,
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.75,
    }),
    agedBrass: new THREE.MeshStandardMaterial({
      map: brassMaps.albedo,
      roughnessMap: brassMaps.roughness,
      bumpMap: brassMaps.bump,
      bumpScale: 0.0009,
      metalness: 0.92,
      roughness: 0.28,
      envMapIntensity: 1.15,
    }),
    espressoCrema: new THREE.MeshPhysicalMaterial({
      map: cremaMaps.albedo,
      roughnessMap: cremaMaps.roughness,
      bumpMap: cremaMaps.bump,
      bumpScale: 0.0012,
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 0.35,
      clearcoatRoughness: 0.24,
      ior: 1.38,
      envMapIntensity: 0.95,
    }),
    roastedBean: new THREE.MeshStandardMaterial({
      map: beanMaps.albedo,
      roughnessMap: beanMaps.roughness,
      bumpMap: beanMaps.bump,
      bumpScale: 0.0018,
      roughness: 0.44,
      metalness: 0.02,
      envMapIntensity: 0.95,
    }),
  };

  const dispose = (): void => {
    disposeCafePBRMaterials(materials, textures);
  };

  return { materials, dispose };
}
