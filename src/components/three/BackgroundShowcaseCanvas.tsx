import {
  Component,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import * as THREE from 'three';
import { CITYLINK_CONFIG } from '@/data/citylink';
import { useAtmosphere } from '@/context/AtmosphereContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useSmoothScroll } from '@/components/providers/SmoothScrollProvider';
import { createCafePBRMaterials } from './textures/proceduralPBR';
import type { CafePBRMaterials } from './types';
import {
  CafeTabletopSculpture,
  SCULPTURE_ANCHORS,
} from './models/CafeTabletopSculpture';
import { ModelSlot } from './ModelSlot';
import { VolumetricSteam } from './shaders/VolumetricSteam';
import { AmbientLightDapple } from './shaders/AmbientLightDapple';
import { CafeStudioRig } from './CafeStudioRig';

gsap.registerPlugin(ScrollTrigger);

interface CanvasErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface CanvasErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<CanvasErrorBoundaryProps, CanvasErrorBoundaryState> {
  state: CanvasErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): CanvasErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface CameraKeyframe {
  t: number;
  azimuth: number;
  elevation: number;
  radius: number;
  /** Normalized screen-horizontal framing offset (shifts lookTarget X so model sits artistically left/right) */
  stageOffsetX: number;
  lookY: number;
}

const SCROLL_KEYFRAMES: readonly CameraKeyframe[] = [
  // 0.00 — Hero: sculpture balanced slightly toward center-right behind asymmetric layout
  { t: 0.0, azimuth: 0.48, elevation: 0.21, radius: 0.47, stageOffsetX: -0.045, lookY: 0.068 },
  // 0.25 — Morning-to-Night Story: smooth orbit grazing the travertine plinth & stoneware lip
  { t: 0.25, azimuth: 1.35, elevation: 0.175, radius: 0.43, stageOffsetX: 0.042, lookY: 0.062 },
  // 0.50 — Menu Showcase: elevated barista close-up revealing espresso crema & brass spoon
  { t: 0.5, azimuth: 2.15, elevation: 0.305, radius: 0.4, stageOffsetX: -0.036, lookY: 0.072 },
  // 0.75 — Space Gallery & Guest Notes: serene side silhouette with tall steam plume
  { t: 0.75, azimuth: 2.98, elevation: 0.195, radius: 0.49, stageOffsetX: 0.034, lookY: 0.074 },
  // 1.00 — Visit & Footer: calm farewell three-quarter angle over beans & brushed handle
  { t: 1.0, azimuth: 3.78, elevation: 0.235, radius: 0.46, stageOffsetX: 0.0, lookY: 0.065 },
];

// Pre-allocated scratch vectors — zero allocations inside useFrame
const CAMERA_LOOK_TARGET = new THREE.Vector3(0, 0.068, 0);

function smoothStepSample(a: number, b: number, u: number): number {
  const s = u * u * (3 - 2 * u);
  return a + (b - a) * s;
}

function sampleScrollKeyframes(progress: number) {
  const p = THREE.MathUtils.clamp(progress, 0, 1);
  let i = 0;
  while (i < SCROLL_KEYFRAMES.length - 2 && p > SCROLL_KEYFRAMES[i + 1].t) {
    i++;
  }
  const k0 = SCROLL_KEYFRAMES[i];
  const k1 = SCROLL_KEYFRAMES[i + 1];
  const span = Math.max(k1.t - k0.t, 0.0001);
  const localT = THREE.MathUtils.clamp((p - k0.t) / span, 0, 1);

  return {
    azimuth: smoothStepSample(k0.azimuth, k1.azimuth, localT),
    elevation: smoothStepSample(k0.elevation, k1.elevation, localT),
    radius: smoothStepSample(k0.radius, k1.radius, localT),
    stageOffsetX: smoothStepSample(k0.stageOffsetX, k1.stageOffsetX, localT),
    lookY: smoothStepSample(k0.lookY, k1.lookY, localT),
  };
}

interface BackgroundSceneContentProps {
  isNight: boolean;
  reducedMotion: boolean;
  pointerPosRef: MutableRefObject<{ x: number; y: number }>;
  pointerVelRef: MutableRefObject<{ x: number; y: number }>;
  scrollVelocityRef: MutableRefObject<number>;
  scrollProgressRef: MutableRefObject<number>;
  lastScrollActivityRef: MutableRefObject<number>;
}

function BackgroundSceneContent({
  isNight,
  reducedMotion,
  pointerPosRef,
  pointerVelRef,
  scrollVelocityRef,
  scrollProgressRef,
  lastScrollActivityRef,
}: BackgroundSceneContentProps) {
  const gl = useThree((state) => state.gl);
  const size = useThree((state) => state.size);

  const atmosphereMixRef = useRef<number>(isNight ? 1 : 0);
  const sculptureGroupRef = useRef<THREE.Group>(null);
  const smoothedPointerRef = useRef({ x: 0, y: 0 });
  const idleMixRef = useRef<number>(1);
  const idlePhaseRef = useRef<number>(0);
  const smoothedScrollRef = useRef<number>(0);

  useEffect(() => {
    idlePhaseRef.current = Math.random() * 12.0;
  }, []);

  const glbUrl = CITYLINK_CONFIG.assets3d.heroCenterpieceGlb;
  const [pbrMaterials, setPbrMaterials] = useState<CafePBRMaterials | null>(null);

  useEffect(() => {
    if (glbUrl !== null) {
      setPbrMaterials(null);
      return;
    }

    const maxAniso = gl.capabilities.getMaxAnisotropy();
    const pbr = createCafePBRMaterials(Math.min(maxAniso, 8));
    setPbrMaterials(pbr.materials);

    return () => {
      setPbrMaterials(null);
      pbr.dispose();
    };
  }, [gl, glbUrl]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const camDamp = reducedMotion ? 1 : 1 - Math.exp(-dt * 4.4);
    const scrollDamp = reducedMotion ? 1 : 1 - Math.exp(-dt * 6.5);

    // Smooth pointer parallax & decay pointer velocity for steam deflection
    smoothedPointerRef.current.x +=
      (pointerPosRef.current.x - smoothedPointerRef.current.x) * camDamp;
    smoothedPointerRef.current.y +=
      (pointerPosRef.current.y - smoothedPointerRef.current.y) * camDamp;

    const velDecay = 1 - Math.exp(-dt * 4.5);
    pointerVelRef.current.x *= 1 - velDecay;
    pointerVelRef.current.y *= 1 - velDecay;

    // Smooth scroll progress
    const targetProgress = scrollProgressRef.current;
    smoothedScrollRef.current += (targetProgress - smoothedScrollRef.current) * scrollDamp;

    // Determine whether user is idle (not actively scrolling)
    const msSinceScroll = performance.now() - lastScrollActivityRef.current;
    const isActivelyScrolling =
      Math.abs(scrollVelocityRef.current) > 0.06 ||
      Math.abs(targetProgress - smoothedScrollRef.current) > 0.002 ||
      msSinceScroll < 360;

    const targetIdleMix = reducedMotion ? 0 : isActivelyScrolling ? 0 : 1;
    const idleRate = isActivelyScrolling ? 5.2 : 1.15;
    idleMixRef.current +=
      (targetIdleMix - idleMixRef.current) * (1 - Math.exp(-dt * idleRate));

    // Advance organic irrational-frequency phase when idle
    if (!reducedMotion && idleMixRef.current > 0.001) {
      idlePhaseRef.current += dt * idleMixRef.current * 0.28;
    }

    const p = idlePhaseRef.current;
    const idleWeight = idleMixRef.current;

    // Non-repeating multi-frequency organic wander using golden & Euler frequency ratios
    const wanderAzimuth =
      idleWeight *
      (Math.sin(p * 1.0) * 0.22 +
        Math.sin(p * 1.61803 + 1.1) * 0.11 +
        Math.cos(p * 2.71828 - 0.8) * 0.05);
    const wanderElevation =
      idleWeight * (Math.sin(p * 1.31 + 0.4) * 0.022 + Math.cos(p * 0.73) * 0.014);
    const wanderRadius =
      idleWeight * (Math.sin(p * 0.87 + 2.1) * 0.026 + Math.cos(p * 1.49) * 0.012);
    const wanderYaw =
      idleWeight * (Math.sin(p * 0.62 + 0.9) * 0.18 + Math.cos(p * 1.19) * 0.09);

    const frame = sampleScrollKeyframes(smoothedScrollRef.current);
    const aspect = size.width / Math.max(size.height, 1);
    const isNarrow = aspect < 0.9;
    const narrowDistanceBoost = aspect < 1.15 ? (1.15 - aspect) * 0.24 : 0;

    // Ensure full travertine plinth & coffee beans stay inside horizontal frustum on narrow portrait phones
    const minHalfW = 0.155;
    const minRadiusForWidth =
      minHalfW / (Math.tan(THREE.MathUtils.degToRad(16)) * Math.max(aspect, 0.35));

    const finalAzimuth =
      frame.azimuth + wanderAzimuth + smoothedPointerRef.current.x * 0.12;
    const finalRadius =
      Math.max(frame.radius + narrowDistanceBoost, minRadiusForWidth) + wanderRadius;
    const finalElevation =
      frame.elevation + wanderElevation - smoothedPointerRef.current.y * 0.024;

    const camX = Math.sin(finalAzimuth) * finalRadius;
    const camZ = Math.cos(finalAzimuth) * finalRadius;

    // Keep centerpiece centered on mobile, gently offset left/right on wide screens
    const targetOffsetX = isNarrow ? 0 : frame.stageOffsetX;
    const perpX = Math.cos(finalAzimuth) * targetOffsetX;
    const perpZ = -Math.sin(finalAzimuth) * targetOffsetX;

    if (reducedMotion) {
      const staticRadius = Math.max(0.47 + narrowDistanceBoost, minRadiusForWidth);
      state.camera.position.set(
        Math.sin(0.48) * staticRadius,
        0.21,
        Math.cos(0.48) * staticRadius,
      );
      CAMERA_LOOK_TARGET.set(0, 0.068, 0);
    } else {
      state.camera.position.x += (camX + perpX - state.camera.position.x) * camDamp;
      state.camera.position.y += (finalElevation - state.camera.position.y) * camDamp;
      state.camera.position.z += (camZ + perpZ - state.camera.position.z) * camDamp;
      CAMERA_LOOK_TARGET.set(perpX, frame.lookY, perpZ);
    }

    state.camera.lookAt(CAMERA_LOOK_TARGET);

    if (sculptureGroupRef.current && !reducedMotion) {
      const targetRotY = wanderYaw + smoothedPointerRef.current.x * 0.075;
      const targetRotX =
        idleWeight * Math.sin(p * 1.13 + 0.5) * 0.025 +
        smoothedPointerRef.current.y * 0.02;
      sculptureGroupRef.current.rotation.y +=
        (targetRotY - sculptureGroupRef.current.rotation.y) * camDamp;
      sculptureGroupRef.current.rotation.x +=
        (targetRotX - sculptureGroupRef.current.rotation.x) * camDamp;
    }
  }, -1);

  return (
    <>
      <CafeStudioRig
        isNight={isNight}
        atmosphereMixRef={atmosphereMixRef}
        reducedMotion={reducedMotion}
      />

      <AmbientLightDapple
        atmosphereMixRef={atmosphereMixRef}
        scrollVelocityRef={scrollVelocityRef}
        reducedMotion={reducedMotion}
      />

      <group ref={sculptureGroupRef} position={[0, 0, 0]}>
        {(glbUrl !== null || pbrMaterials !== null) && (
          <ModelSlot
            glbUrl={glbUrl}
            targetSize={0.24}
            fallback={
              pbrMaterials ? <CafeTabletopSculpture materials={pbrMaterials} /> : null
            }
          />
        )}

        {glbUrl === null && (
          <VolumetricSteam
            origin={SCULPTURE_ANCHORS.steamOrigin}
            radius={SCULPTURE_ANCHORS.cremaRadius}
            atmosphereMixRef={atmosphereMixRef}
            pointerVelRef={pointerVelRef}
            reducedMotion={reducedMotion}
          />
        )}
      </group>
    </>
  );
}

export function BackgroundShowcaseCanvas() {
  const { isNight } = useAtmosphere();
  const reducedMotion = useReducedMotion();
  const { scrollVelocityRef } = useSmoothScroll();

  const pointerPosRef = useRef({ x: 0, y: 0 });
  const pointerVelRef = useRef({ x: 0, y: 0 });
  const lastPointerRef = useRef<{ x: number; y: number; t: number } | null>(null);
  const scrollProgressRef = useRef(0);
  const lastScrollActivityRef = useRef(-1000);

  const [tabVisible, setTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible',
  );

  // Page-wide GSAP ScrollTrigger driving continuous camera choreography
  useEffect(() => {
    if (reducedMotion) {
      scrollProgressRef.current = 0;
      return;
    }

    const ctx = gsap.context(() => {
      ScrollTrigger.create({
        trigger: '#main-content',
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
        onUpdate: (self) => {
          if (Math.abs(self.progress - scrollProgressRef.current) > 0.0002) {
            scrollProgressRef.current = self.progress;
            lastScrollActivityRef.current = performance.now();
          }
        },
      });
    });

    return () => ctx.revert();
  }, [reducedMotion]);

  // Track passive window pointer movement so foreground clicks/scroll are never blocked
  useEffect(() => {
    if (reducedMotion) return;

    const onPointerMove = (e: PointerEvent) => {
      const w = Math.max(window.innerWidth, 1);
      const h = Math.max(window.innerHeight, 1);
      const nx = (e.clientX / w) * 2 - 1;
      const ny = (e.clientY / h) * 2 - 1;

      pointerPosRef.current.x = THREE.MathUtils.clamp(nx, -1, 1);
      pointerPosRef.current.y = THREE.MathUtils.clamp(ny, -1, 1);

      const now = performance.now();
      if (lastPointerRef.current) {
        const dtSec = Math.max((now - lastPointerRef.current.t) / 1000, 0.008);
        const vx = (nx - lastPointerRef.current.x) / dtSec;
        const vy = (ny - lastPointerRef.current.y) / dtSec;
        pointerVelRef.current.x = THREE.MathUtils.clamp(vx * 0.24, -1.4, 1.4);
        pointerVelRef.current.y = THREE.MathUtils.clamp(vy * 0.24, -1.4, 1.4);
      }
      lastPointerRef.current = { x: nx, y: ny, t: now };
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    return () => window.removeEventListener('pointermove', onPointerMove);
  }, [reducedMotion]);

  useEffect(() => {
    const onVisibility = () => {
      setTabVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const frameloop: 'always' | 'demand' | 'never' = !tabVisible
    ? 'never'
    : reducedMotion
      ? 'demand'
      : 'always';

  return (
    <div
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Soft architectural backdrop gradient so foreground editorial typography stays high-contrast */}
      <div
        className="absolute inset-0 z-10 transition-colors duration-700"
        style={{
          background: isNight
            ? 'radial-gradient(circle at 68% 42%, rgba(20, 17, 15, 0.14) 0%, rgba(20, 17, 15, 0.56) 62%, rgba(20, 17, 15, 0.78) 100%)'
            : 'radial-gradient(circle at 68% 42%, rgba(243, 236, 225, 0.16) 0%, rgba(243, 236, 225, 0.54) 62%, rgba(243, 236, 225, 0.76) 100%)',
        }}
      />

      <CanvasErrorBoundary fallback={null}>
        <Canvas
          shadows
          dpr={[1, 1.5]}
          frameloop={frameloop}
          camera={{ position: [0.22, 0.21, 0.42], fov: 32, near: 0.03, far: 12 }}
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.0,
          }}
        >
          <BackgroundSceneContent
            isNight={isNight}
            reducedMotion={reducedMotion}
            pointerPosRef={pointerPosRef}
            pointerVelRef={pointerVelRef}
            scrollVelocityRef={scrollVelocityRef}
            scrollProgressRef={scrollProgressRef}
            lastScrollActivityRef={lastScrollActivityRef}
          />
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}
