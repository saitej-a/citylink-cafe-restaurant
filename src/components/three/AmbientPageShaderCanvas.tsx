import {
  Component,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { useAtmosphere } from '@/context/AtmosphereContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSmoothScroll } from '@/components/providers/SmoothScrollProvider';

interface BackdropErrorBoundaryProps {
  children: ReactNode;
}

interface BackdropErrorBoundaryState {
  hasError: boolean;
}

class BackdropErrorBoundary extends Component<
  BackdropErrorBoundaryProps,
  BackdropErrorBoundaryState
> {
  state: BackdropErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): BackdropErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return null;
    }
    return this.props.children;
  }
}

const BACKDROP_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const BACKDROP_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform float uAtmosphereMix;
  uniform float uScrollVelocity;
  uniform float uScrollProgress;
  uniform float uAspect;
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
      p = p * 1.94 + vec2(4.7, 3.3);
      amp *= 0.5;
    }
    return sum;
  }

  void main() {
    vec2 centered = vUv - 0.5;
    float safeAspect = max(uAspect, 0.5);
    vec2 aspectUv = vec2(centered.x * safeAspect, centered.y);

    float motionScale = mix(1.0, 0.0, uReducedMotion);
    float t = uTime * motionScale;

    float scrollShift = uScrollProgress * 0.42;
    float velShift = uScrollVelocity * 0.028;

    // ------------------------------------------------------------------------
    // DAY: Architectural courtyard leaf-filtered sunlight caustics
    // ------------------------------------------------------------------------
    vec2 sunSpace = vec2(
      aspectUv.x * 1.45 + aspectUv.y * 0.85,
      -aspectUv.x * 0.55 + aspectUv.y * 1.65 - scrollShift * 0.65 - velShift
    );

    float canopyDrift = fbm(sunSpace * 1.15 + vec2(t * 0.032, -t * 0.022));
    float causticA = max(
      0.0,
      1.0 - abs(snoise(sunSpace * 1.85 + vec2(canopyDrift * 0.48 + t * 0.038, t * 0.024)))
    );
    float causticB = max(
      0.0,
      1.0 - abs(snoise(sunSpace * 2.9 - vec2(t * 0.028, canopyDrift * 0.35)))
    );

    float leafDapple = smoothstep(
      0.34,
      0.95,
      pow(max(0.0, causticA), 1.65) * 0.62 + pow(max(0.0, causticB), 1.85) * 0.38
    );

    // Diagonal morning sunbeam envelope drifting gently across scroll sections
    float beamCoord = aspectUv.x * 0.42 + aspectUv.y * 0.62 + 0.14 - scrollShift * 0.25;
    float sunBeam = smoothstep(-0.42, 0.42, beamCoord);
    float edgeVignette = 1.0 - smoothstep(0.32, 0.92, length(centered * vec2(1.05, 1.0)));

    vec3 dayShadowTint = pow(max(vec3(0.0), vec3(0.91, 0.82, 0.68)), vec3(2.2));
    vec3 daySunTint = pow(max(vec3(0.0), vec3(1.0, 0.965, 0.895)), vec3(2.2));
    vec3 dayColor = mix(dayShadowTint, daySunTint, leafDapple);
    float dayAlpha = leafDapple * sunBeam * (0.45 + 0.55 * edgeVignette) * 0.115;

    // ------------------------------------------------------------------------
    // NIGHT: Warm tungsten bistro pendant & sconce glow
    // ------------------------------------------------------------------------
    vec2 pendantA = vec2(0.26 * safeAspect, 0.24 - mod(scrollShift * 0.35, 0.48)) + vec2(0.0, velShift * 0.6);
    float distA = length(aspectUv - pendantA);
    float haloA = exp(-distA * distA * 5.2);

    vec2 pendantB = vec2(-0.24 * safeAspect, -0.14 + cos(uScrollProgress * 3.14159) * 0.16) - vec2(0.0, velShift * 0.45);
    float distB = length(aspectUv - pendantB);
    float haloB = exp(-distB * distB * 6.8) * 0.68;

    float filamentBreath = 0.94 + 0.06 * snoise(aspectUv * 2.2 + vec2(0.0, t * 0.15));
    float nightGlow = clamp((haloA + haloB) * filamentBreath, 0.0, 1.0);

    vec3 nightAmberDeep = pow(max(vec3(0.0), vec3(0.58, 0.31, 0.14)), vec3(2.2));
    vec3 nightTungstenCore = pow(max(vec3(0.0), vec3(0.95, 0.70, 0.40)), vec3(2.2));
    vec3 nightColor = mix(nightAmberDeep, nightTungstenCore, clamp(haloA, 0.0, 1.0));
    float nightAlpha = nightGlow * 0.135;

    float mixFactor = clamp(uAtmosphereMix, 0.0, 1.0);
    vec3 finalColor = mix(dayColor, nightColor, mixFactor);
    float finalAlpha = clamp(mix(dayAlpha, nightAlpha, mixFactor), 0.0, 0.14);

    if (finalAlpha < 0.002) discard;
    gl_FragColor = vec4(finalColor, finalAlpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

interface BackdropResources {
  geometry: THREE.PlaneGeometry;
  material: THREE.ShaderMaterial;
}

interface BackdropQuadProps {
  isNight: boolean;
  reducedMotion: boolean;
  scrollVelocityRef: MutableRefObject<number>;
  scrollProgressRef: MutableRefObject<number>;
}

function AmbientBackdropQuad({
  isNight,
  reducedMotion,
  scrollVelocityRef,
  scrollProgressRef,
}: BackdropQuadProps) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);

  const elapsedRef = useRef<number>(0);
  const atmosphereMixRef = useRef<number>(isNight ? 1 : 0);
  const smoothedVelRef = useRef<number>(0);
  const smoothedScrollRef = useRef<number>(0);
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);
  const [resources, setResources] = useState<BackdropResources | null>(null);

  useEffect(() => {
    const geometry = new THREE.PlaneGeometry(2, 2, 1, 1);
    const material = new THREE.ShaderMaterial({
      vertexShader: BACKDROP_VERTEX_SHADER,
      fragmentShader: BACKDROP_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uAtmosphereMix: { value: isNight ? 1.0 : 0.0 },
        uScrollVelocity: { value: 0 },
        uScrollProgress: { value: scrollProgressRef.current },
        uAspect: { value: size.width / Math.max(size.height, 1) },
        uReducedMotion: { value: reducedMotion ? 1.0 : 0.0 },
      },
    });

    materialRef.current = material;
    setResources({ geometry, material });

    return () => {
      materialRef.current = null;
      setResources(null);
      geometry.dispose();
      material.dispose();
    };
    // Allocate shaders once per mount/StrictMode cycle; uniforms update smoothly in useFrame
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Paint updated static frame when frameloop === 'never' (reducedMotion or paused)
  useEffect(() => {
    const mat = materialRef.current;
    if (!mat || !reducedMotion) return;

    atmosphereMixRef.current = isNight ? 1 : 0;
    const uniforms = mat.uniforms;
    uniforms.uAtmosphereMix.value = atmosphereMixRef.current;
    uniforms.uScrollProgress.value = scrollProgressRef.current;
    uniforms.uAspect.value = size.width / Math.max(size.height, 1);
    uniforms.uReducedMotion.value = 1.0;
    gl.render(scene, camera);
  }, [isNight, reducedMotion, gl, scene, camera, size.width, size.height, scrollProgressRef, resources]);

  useFrame((state, delta) => {
    const mat = materialRef.current;
    if (!mat) return;

    const dt = Math.min(delta, 0.05);
    elapsedRef.current += dt;

    const targetMix = isNight ? 1 : 0;
    if (reducedMotion) {
      atmosphereMixRef.current = targetMix;
    } else {
      const mixDamp = 1 - Math.exp(-dt * 3.4);
      atmosphereMixRef.current += (targetMix - atmosphereMixRef.current) * mixDamp;
    }

    const velDamp = 1 - Math.exp(-dt * 4.5);
    const targetVel = THREE.MathUtils.clamp(scrollVelocityRef.current, -2.5, 2.5);
    smoothedVelRef.current += (targetVel - smoothedVelRef.current) * velDamp;

    const scrollDamp = 1 - Math.exp(-dt * 6.0);
    smoothedScrollRef.current +=
      (scrollProgressRef.current - smoothedScrollRef.current) * scrollDamp;

    const uniforms = mat.uniforms;
    uniforms.uTime.value = elapsedRef.current;
    uniforms.uAtmosphereMix.value = atmosphereMixRef.current;
    uniforms.uScrollVelocity.value = smoothedVelRef.current;
    uniforms.uScrollProgress.value = smoothedScrollRef.current;
    uniforms.uAspect.value = state.size.width / Math.max(state.size.height, 1);
    uniforms.uReducedMotion.value = reducedMotion ? 1.0 : 0.0;
  });

  if (!resources) return null;

  return (
    <mesh
      geometry={resources.geometry}
      material={resources.material}
      frustumCulled={false}
    />
  );
}

export function AmbientPageShaderCanvas() {
  const { isNight } = useAtmosphere();
  const reducedMotion = useReducedMotion();
  const { scrollVelocityRef } = useSmoothScroll();

  const scrollProgressRef = useRef<number>(0);
  const [tabVisible, setTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible',
  );

  useEffect(() => {
    const updateScrollProgress = () => {
      const doc = document.documentElement;
      const scrollable = Math.max(1, doc.scrollHeight - window.innerHeight);
      scrollProgressRef.current = THREE.MathUtils.clamp(window.scrollY / scrollable, 0, 1);
    };

    updateScrollProgress();
    window.addEventListener('scroll', updateScrollProgress, { passive: true });
    window.addEventListener('resize', updateScrollProgress, { passive: true });

    return () => {
      window.removeEventListener('scroll', updateScrollProgress);
      window.removeEventListener('resize', updateScrollProgress);
    };
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      setTabVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0"
      aria-hidden="true"
    >
      <BackdropErrorBoundary>
        <Canvas
          dpr={[1, 1.5]}
          frameloop={!reducedMotion && tabVisible ? 'always' : 'never'}
          gl={{
            antialias: false,
            alpha: true,
            depth: false,
            stencil: false,
            powerPreference: 'low-power',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.0,
          }}
        >
          <AmbientBackdropQuad
            isNight={isNight}
            reducedMotion={reducedMotion}
            scrollVelocityRef={scrollVelocityRef}
            scrollProgressRef={scrollProgressRef}
          />
        </Canvas>
      </BackdropErrorBoundary>
    </div>
  );
}
