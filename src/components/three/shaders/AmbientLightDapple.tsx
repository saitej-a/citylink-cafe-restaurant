import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

export interface AmbientLightDappleProps {
  atmosphereMixRef: MutableRefObject<number>;
  scrollVelocityRef: MutableRefObject<number>;
  reducedMotion?: boolean;
}

const DAPPLE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const DAPPLE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uAtmosphereMix;
  uniform float uScrollVelocity;
  uniform float uScrollOffset;
  uniform float uReducedMotion;

  varying vec2 vUv;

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
    float sum = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 3; i++) {
      sum += amp * snoise(p);
      p = p * 1.92 + vec2(5.2, 3.7);
      amp *= 0.5;
    }
    return sum;
  }

  void main() {
    vec2 centered = vUv - 0.5;
    float motionScale = mix(1.0, 0.1, uReducedMotion);
    float t = uTime * motionScale;

    // Smooth elliptical radial boundary so plane edges never appear
    float edgeDist = length(centered * vec2(0.88, 1.05));
    float boundaryMask = 1.0 - smoothstep(0.16, 0.48, edgeDist);
    if (boundaryMask <= 0.001) discard;

    // Gentle scroll parallax shift
    vec2 parallax = vec2(uScrollVelocity * 0.012, uScrollOffset * 0.035 + uScrollVelocity * 0.024);

    // ------------------------------------------------------------------------
    // DAY: Ultra-subtle leaf-filtered morning sunlight caustics
    // ------------------------------------------------------------------------
    vec2 sunSpace = vec2(
      centered.x * 2.1 + centered.y * 1.15,
      -centered.x * 0.75 + centered.y * 2.4
    ) + parallax;

    float canopyDrift = fbm(sunSpace * 1.35 + vec2(t * 0.045, -t * 0.03));
    float causticA = max(0.0, 1.0 - abs(snoise(sunSpace * 2.2 + vec2(canopyDrift * 0.55 + t * 0.055, t * 0.035))));
    float causticB = max(0.0, 1.0 - abs(snoise(sunSpace * 3.4 - vec2(t * 0.04, canopyDrift * 0.4))));
    float leafDapple = smoothstep(0.32, 0.94, pow(causticA, 1.65) * 0.62 + pow(causticB, 1.85) * 0.38);

    // Warm morning sunbeam diagonal envelope (linear RGB)
    float sunRay = smoothstep(-0.35, 0.35, centered.x * 0.55 + centered.y * 0.7 + 0.12);
    vec3 dayColor = mix(pow(vec3(0.925, 0.847, 0.725), vec3(2.2)), pow(vec3(1.0, 0.969, 0.914), vec3(2.2)), leafDapple);
    float dayAlpha = leafDapple * sunRay * boundaryMask * 0.13;

    // ------------------------------------------------------------------------
    // NIGHT: Warm amber pendant glow with subtle parallax shift
    // ------------------------------------------------------------------------
    vec2 pendantCenter = vec2(0.08, 0.13) - parallax * 0.85;
    float pendantDist = length((centered - pendantCenter) * vec2(0.95, 1.15));
    float pendantHalo = exp(-pendantDist * pendantDist * 8.5);

    vec2 sconceCenter = vec2(-0.18, -0.05) + parallax * 0.45;
    float sconceDist = length((centered - sconceCenter) * vec2(1.1, 1.2));
    float sconceGlow = exp(-sconceDist * sconceDist * 11.0) * 0.45;

    float shimmer = 0.94 + 0.06 * snoise(centered * 3.0 + vec2(0.0, t * 0.18));
    float nightGlow = (pendantHalo + sconceGlow) * shimmer;
    vec3 nightColor = mix(pow(vec3(0.56, 0.31, 0.15), vec3(2.2)), pow(vec3(0.93, 0.69, 0.40), vec3(2.2)), clamp(pendantHalo, 0.0, 1.0));
    float nightAlpha = clamp(nightGlow, 0.0, 1.0) * boundaryMask * 0.16;

    float mixFactor = clamp(uAtmosphereMix, 0.0, 1.0);
    vec3 finalColor = mix(dayColor, nightColor, mixFactor);
    float finalAlpha = mix(dayAlpha, nightAlpha, mixFactor);

    if (finalAlpha < 0.002) discard;
    gl_FragColor = vec4(finalColor, finalAlpha);
  }
`;

interface DappleResources {
  geometry: THREE.PlaneGeometry;
  material: THREE.ShaderMaterial;
}

export function AmbientLightDapple({
  atmosphereMixRef,
  scrollVelocityRef,
  reducedMotion = false,
}: AmbientLightDappleProps) {
  const elapsedRef = useRef<number>(0);
  const smoothedVelRef = useRef<number>(0);
  const scrollOffsetRef = useRef<number>(0);
  const meshRef = useRef<THREE.Mesh>(null);
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);
  const [resources, setResources] = useState<DappleResources | null>(null);

  useEffect(() => {
    const geometry = new THREE.PlaneGeometry(1.5, 1.0, 1, 1);
    const material = new THREE.ShaderMaterial({
      vertexShader: DAPPLE_VERTEX_SHADER,
      fragmentShader: DAPPLE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uAtmosphereMix: { value: 0 },
        uScrollVelocity: { value: 0 },
        uScrollOffset: { value: 0 },
        uReducedMotion: { value: 0 },
      },
    });

    materialRef.current = material;
    setResources({ geometry, material });

    return () => {
      setResources(null);
      materialRef.current = null;
      geometry.dispose();
      material.dispose();
    };
  }, []);

  useFrame((state, delta) => {
    const mat = materialRef.current;
    if (!mat) return;

    const dt = Math.min(delta, 0.05);
    elapsedRef.current += dt;

    const targetVel = THREE.MathUtils.clamp(scrollVelocityRef.current, -2.5, 2.5);
    const damp = 1 - Math.exp(-dt * 4.5);
    smoothedVelRef.current += (targetVel - smoothedVelRef.current) * damp;
    scrollOffsetRef.current += smoothedVelRef.current * dt * (reducedMotion ? 0.08 : 0.35);

    // Keep backdrop smoothly opposite the orbiting camera azimuth
    if (meshRef.current) {
      const yaw = Math.atan2(state.camera.position.x, state.camera.position.z);
      meshRef.current.position.set(-Math.sin(yaw) * 0.34, 0.08, -Math.cos(yaw) * 0.34);
      meshRef.current.rotation.y = yaw;
    }

    const uniforms = mat.uniforms;
    uniforms.uTime.value = elapsedRef.current;
    uniforms.uAtmosphereMix.value = atmosphereMixRef.current;
    uniforms.uScrollVelocity.value = smoothedVelRef.current;
    uniforms.uScrollOffset.value = scrollOffsetRef.current;
    uniforms.uReducedMotion.value = reducedMotion ? 1.0 : 0.0;
  });

  if (!resources) return null;

  return (
    <mesh
      ref={meshRef}
      position={[0, 0.08, -0.34]}
      geometry={resources.geometry}
      material={resources.material}
      renderOrder={-1}
    />
  );
}
