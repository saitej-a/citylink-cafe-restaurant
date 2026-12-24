import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface VolumetricSteamProps {
  origin: [number, number, number];
  radius?: number;
  atmosphereMixRef: MutableRefObject<number>;
  pointerVelRef: MutableRefObject<{ x: number; y: number }>;
  reducedMotion?: boolean;
}

const STEAM_WIDTH = 0.058;
const STEAM_HEIGHT = 0.155;
const DEFAULT_CREMA_RADIUS = 0.0285;
const RIBBON_ANGLES = [0, Math.PI / 3, -Math.PI / 3] as const;
const RIBBON_PHASES = [0.0, 2.0943951, 4.1887902] as const;

const STEAM_VERTEX_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uPhase;
  uniform float uRibbonAngle;
  uniform float uReducedMotion;
  uniform vec2 uPointerVel;

  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewPosition;

  void main() {
    vUv = uv;
    vec3 pos = position;

    float h = uv.y;
    float motionScale = mix(1.0, 0.15, uReducedMotion);
    float t = uTime * motionScale + uPhase;

    // Gentle rising curl displacement that widens subtly as steam ascends
    float curlX = sin(h * 7.2 - t * 1.45 + uPhase) * 0.0055 * smoothstep(0.05, 0.9, h);
    float curlZ = cos(h * 5.8 - t * 1.15 + uPhase * 1.7) * 0.0045 * smoothstep(0.08, 0.95, h);

    // Taper width near base so steam emerges smoothly inside the crema meniscus
    float radialFlare = mix(0.68, 1.24, smoothstep(0.0, 1.0, h));
    pos.x *= radialFlare;

    // Rotate world pointer velocity into this ribbon's local XZ plane so all ribbons sway together
    float cosA = cos(uRibbonAngle);
    float sinA = sin(uRibbonAngle);
    vec2 localWind = vec2(
      uPointerVel.x * cosA - uPointerVel.y * sinA,
      uPointerVel.x * sinA + uPointerVel.y * cosA
    );

    float windWeight = h * h;
    pos.x += curlX + localWind.x * windWeight * 0.042;
    pos.z += curlZ + localWind.y * windWeight * 0.028;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    vViewNormal = normalize(normalMatrix * normal);
    vViewPosition = -mvPosition.xyz;

    gl_Position = projectionMatrix * mvPosition;
  }
`;

const STEAM_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uAtmosphereMix;
  uniform float uPhase;
  uniform float uReducedMotion;

  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewPosition;

  // Compact 2D Simplex Noise (Ashima Arts / Stefan Gustavson)
  vec3 mod289(vec3 x) {
    return x - floor(x * (1.0 / 289.0)) * 289.0;
  }

  vec2 mod289(vec2 x) {
    return x - floor(x * (1.0 / 289.0)) * 289.0;
  }

  vec3 permute(vec3 x) {
    return mod289(((x * 34.0) + 1.0) * x);
  }

  float snoise(vec2 v) {
    const vec4 C = vec4(
      0.211324865405187,
      0.366025403784439,
      -0.577350269189626,
      0.024390243902439
    );
    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = (x0.x > x0.y) ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;

    i = mod289(i);
    vec3 p = permute(
      permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0)
    );

    vec3 m = max(
      0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)),
      0.0
    );
    m = m * m;
    m = m * m;

    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;

    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);

    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * x12.xz + h.yz * x12.yw;
    return 130.0 * dot(m, g);
  }

  float fbm(vec2 p) {
    float val = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      val += amp * snoise(p);
      p = p * 2.04 + vec2(11.3, 7.1);
      amp *= 0.5;
    }
    return val;
  }

  void main() {
    float motionScale = mix(1.0, 0.12, uReducedMotion);
    float t = uTime * motionScale;

    // Rising upward scroll with subtle domain-warped curl wisps
    vec2 baseUv = vec2(vUv.x * 2.1 + uPhase * 0.37, vUv.y * 2.8 - t * 0.42);
    float warpX = fbm(baseUv + vec2(0.0, -t * 0.18));
    float warpY = fbm(baseUv + vec2(4.2, -t * 0.24));

    float wispPrimary = fbm(baseUv + vec2(warpX, warpY) * 0.65);
    float wispFine = snoise(vec2(vUv.x * 4.5 + warpX * 0.8, vUv.y * 5.2 - t * 0.72 + uPhase));

    float density = smoothstep(-0.22, 0.58, wispPrimary * 0.75 + wispFine * 0.25);

    // Soft vertical fade-in above crema meniscus & soft dissipation at top
    float fadeIn = smoothstep(0.0, 0.16, vUv.y);
    float fadeOut = 1.0 - smoothstep(0.38, 1.0, vUv.y);
    float verticalMask = fadeIn * fadeOut;

    // Smooth horizontal bell-curve & edge erosion (clamp base >= 0 for GLSL pow safety)
    float bellX = pow(max(0.0, sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265)), 1.85);
    float horizontalMask = smoothstep(0.04, 0.45, bellX + wispPrimary * 0.12);

    // Soft Fresnel / grazing-angle fade to hide crossed-plane seams at all camera angles
    vec3 n = normalize(vViewNormal);
    vec3 viewDir = normalize(vViewPosition);
    float facing = abs(dot(n, viewDir));
    float fresnelSoft = smoothstep(0.08, 0.68, facing);

    // Morning steam (#FFF8F0) -> golden tungsten evening steam (#FFE4C4), linear RGB
    vec3 daySteam = pow(vec3(1.0, 0.9725, 0.9412), vec3(2.2));
    vec3 nightSteam = pow(vec3(1.0, 0.8941, 0.7686), vec3(2.2));
    vec3 steamColor = mix(daySteam, nightSteam, clamp(uAtmosphereMix, 0.0, 1.0));

    float alpha = density * verticalMask * horizontalMask * fresnelSoft * 0.22;
    if (alpha < 0.002) discard;

    gl_FragColor = vec4(steamColor, alpha);
  }
`;

interface SteamResources {
  geometry: THREE.PlaneGeometry;
  materials: THREE.ShaderMaterial[];
}

export function VolumetricSteam({
  origin,
  radius = DEFAULT_CREMA_RADIUS,
  atmosphereMixRef,
  pointerVelRef,
  reducedMotion = false,
}: VolumetricSteamProps) {
  const smoothedVelRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const elapsedRef = useRef<number>(0);
  const materialsRef = useRef<THREE.ShaderMaterial[]>([]);
  const [resources, setResources] = useState<SteamResources | null>(null);

  useEffect(() => {
    const geometry = new THREE.PlaneGeometry(STEAM_WIDTH, STEAM_HEIGHT, 16, 32);
    const materials = RIBBON_ANGLES.map((angle, index) => {
      return new THREE.ShaderMaterial({
        vertexShader: STEAM_VERTEX_SHADER,
        fragmentShader: STEAM_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.NormalBlending,
        uniforms: {
          uTime: { value: 0 },
          uAtmosphereMix: { value: 0 },
          uPointerVel: { value: new THREE.Vector2(0, 0) },
          uPhase: { value: RIBBON_PHASES[index] },
          uRibbonAngle: { value: angle },
          uReducedMotion: { value: 0 },
        },
      });
    });

    materialsRef.current = materials;
    setResources({ geometry, materials });

    return () => {
      setResources(null);
      materialsRef.current = [];
      geometry.dispose();
      for (const mat of materials) {
        mat.dispose();
      }
    };
  }, []);

  useFrame((_state, delta) => {
    const activeMaterials = materialsRef.current;
    if (activeMaterials.length === 0) return;

    const dt = Math.min(delta, 0.05);
    elapsedRef.current += dt;

    const targetVx = THREE.MathUtils.clamp(pointerVelRef.current.x, -1.2, 1.2);
    const targetVy = THREE.MathUtils.clamp(pointerVelRef.current.y, -1.2, 1.2);
    const damp = 1 - Math.exp(-dt * 5.5);

    smoothedVelRef.current.x += (targetVx - smoothedVelRef.current.x) * damp;
    smoothedVelRef.current.y += (targetVy - smoothedVelRef.current.y) * damp;

    const mixVal = atmosphereMixRef.current;
    const reducedVal = reducedMotion ? 1.0 : 0.0;

    for (let i = 0; i < activeMaterials.length; i += 1) {
      const uniforms = activeMaterials[i].uniforms;
      uniforms.uTime.value = elapsedRef.current;
      uniforms.uAtmosphereMix.value = mixVal;
      uniforms.uReducedMotion.value = reducedVal;
      (uniforms.uPointerVel.value as THREE.Vector2).set(
        smoothedVelRef.current.x,
        smoothedVelRef.current.y,
      );
    }
  });

  if (!resources) return null;

  const radialScale = THREE.MathUtils.clamp(radius / DEFAULT_CREMA_RADIUS, 0.65, 1.5);

  return (
    <group position={origin} scale={[radialScale, 1, radialScale]}>
      {RIBBON_ANGLES.map((angle, index) => (
        <mesh
          key={angle}
          geometry={resources.geometry}
          material={resources.materials[index]}
          position={[0, STEAM_HEIGHT * 0.5, 0]}
          rotation={[0, angle, 0]}
          renderOrder={4}
          frustumCulled={false}
        />
      ))}
    </group>
  );
}
