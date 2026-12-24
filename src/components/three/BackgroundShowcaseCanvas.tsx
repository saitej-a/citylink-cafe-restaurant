import {
  Component,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { CameraControls, type CameraControls as CameraControlsType } from '@react-three/drei';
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

interface CameraChoreoState {
  azimuth: number;
  elevation: number;
  radius: number;
  stageOffsetX: number;
  lookY: number;
}

const CHOREO_CYCLES = 3;
const INITIAL_AZIMUTH = 0.45;
const ORBIT_RIGHT_OFFSET_RAD = THREE.MathUtils.degToRad(30);
const ORBIT_AROUND_OFFSET_RAD = THREE.MathUtils.degToRad(315);
const FULL_TURN_RAD = Math.PI * 2;

const INITIAL_CHOREO_STATE: CameraChoreoState = {
  azimuth: INITIAL_AZIMUTH,
  elevation: 0.19,
  radius: 0.53,
  stageOffsetX: -0.04,
  lookY: 0.068,
};

interface BackgroundSceneContentProps {
  isNight: boolean;
  reducedMotion: boolean;
  pointerPosRef: MutableRefObject<{ x: number; y: number }>;
  pointerVelRef: MutableRefObject<{ x: number; y: number }>;
  scrollVelocityRef: MutableRefObject<number>;
  choreoRef: MutableRefObject<CameraChoreoState>;
  lastScrollActivityRef: MutableRefObject<number>;
}

function BackgroundSceneContent({
  isNight,
  reducedMotion,
  pointerPosRef,
  pointerVelRef,
  scrollVelocityRef,
  choreoRef,
  lastScrollActivityRef,
}: BackgroundSceneContentProps) {
  const gl = useThree((state) => state.gl);
  const size = useThree((state) => state.size);

  const controlsRef = useRef<CameraControlsType | null>(null);
  const atmosphereMixRef = useRef<number>(isNight ? 1 : 0);
  const sculptureGroupRef = useRef<THREE.Group>(null);
  const smoothedPointerRef = useRef({ x: 0, y: 0 });
  const idleMixRef = useRef<number>(1);
  const idlePhaseRef = useRef<number>(0);

  // Smoothed camera rig state so transitions between scroll scrub and idle drift feel silky
  const currentRigRef = useRef<CameraChoreoState>({ ...INITIAL_CHOREO_STATE });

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

  // Priority -2 runs before Drei CameraControls' own -1 update(delta),
  // which in turn completes before AmbientLightDapple reads camera.position at priority 0.
  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const camDamp = reducedMotion ? 1 : 1 - Math.exp(-dt * 9.5);
    const pointerDamp = reducedMotion ? 1 : 1 - Math.exp(-dt * 5.0);

    // Smooth pointer parallax & decay pointer velocity for steam deflection
    smoothedPointerRef.current.x +=
      (pointerPosRef.current.x - smoothedPointerRef.current.x) * pointerDamp;
    smoothedPointerRef.current.y +=
      (pointerPosRef.current.y - smoothedPointerRef.current.y) * pointerDamp;

    const velDecay = 1 - Math.exp(-dt * 4.5);
    pointerVelRef.current.x *= 1 - velDecay;
    pointerVelRef.current.y *= 1 - velDecay;

    const target = choreoRef.current;
    const cur = currentRigRef.current;

    const rigDelta =
      Math.abs(target.azimuth - cur.azimuth) +
      Math.abs(target.elevation - cur.elevation) +
      Math.abs(target.radius - cur.radius);

    cur.azimuth += (target.azimuth - cur.azimuth) * camDamp;
    cur.elevation += (target.elevation - cur.elevation) * camDamp;
    cur.radius += (target.radius - cur.radius) * camDamp;
    cur.stageOffsetX += (target.stageOffsetX - cur.stageOffsetX) * camDamp;
    cur.lookY += (target.lookY - cur.lookY) * camDamp;

    // Detect idle state (~360ms after scroll settles)
    const msSinceScroll = performance.now() - lastScrollActivityRef.current;
    const isActivelyScrolling =
      Math.abs(scrollVelocityRef.current) > 0.06 || rigDelta > 0.004 || msSinceScroll < 360;

    const targetIdleMix = reducedMotion ? 0 : isActivelyScrolling ? 0 : 1;
    const idleRate = isActivelyScrolling ? 5.2 : 1.15;
    idleMixRef.current +=
      (targetIdleMix - idleMixRef.current) * (1 - Math.exp(-dt * idleRate));

    if (!reducedMotion && idleMixRef.current > 0.001) {
      idlePhaseRef.current += dt * idleMixRef.current * 0.28;
    }

    const p = idlePhaseRef.current;
    const idleWeight = idleMixRef.current;

    // Slow, non-repeating randomized drift when user is not scrolling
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

    const aspect = size.width / Math.max(size.height, 1);
    const isNarrow = aspect < 0.9;
    const narrowDistanceBoost = aspect < 1.15 ? (1.15 - aspect) * 0.24 : 0;

    // Ensure full travertine plinth & coffee beans stay inside horizontal frustum on narrow portrait phones
    const minHalfW = 0.155;
    const minRadiusForWidth =
      minHalfW / (Math.tan(THREE.MathUtils.degToRad(16)) * Math.max(aspect, 0.35));

    const finalAzimuth =
      cur.azimuth + wanderAzimuth + smoothedPointerRef.current.x * 0.11;
    const finalRadius =
      Math.max(cur.radius + narrowDistanceBoost, minRadiusForWidth) + wanderRadius;
    const finalElevation =
      cur.elevation + wanderElevation - smoothedPointerRef.current.y * 0.022;

    const targetOffsetX = isNarrow ? 0 : cur.stageOffsetX;
    const perpX = Math.cos(finalAzimuth) * targetOffsetX;
    const perpZ = -Math.sin(finalAzimuth) * targetOffsetX;

    let camX: number;
    let camY: number;
    let camZ: number;
    let lookX: number;
    let lookY: number;
    let lookZ: number;

    if (reducedMotion) {
      const staticRadius = Math.max(INITIAL_CHOREO_STATE.radius + narrowDistanceBoost, minRadiusForWidth);
      camX = Math.sin(INITIAL_AZIMUTH) * staticRadius;
      camY = INITIAL_CHOREO_STATE.elevation;
      camZ = Math.cos(INITIAL_AZIMUTH) * staticRadius;
      lookX = 0;
      lookY = INITIAL_CHOREO_STATE.lookY;
      lookZ = 0;
    } else {
      camX = Math.sin(finalAzimuth) * finalRadius + perpX;
      camY = finalElevation;
      camZ = Math.cos(finalAzimuth) * finalRadius + perpZ;
      lookX = perpX;
      lookY = cur.lookY;
      lookZ = perpZ;
    }

    if (controlsRef.current) {
      controlsRef.current.setLookAt(camX, camY, camZ, lookX, lookY, lookZ, false);
    } else {
      state.camera.position.set(camX, camY, camZ);
      state.camera.lookAt(lookX, lookY, lookZ);
    }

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
  }, -2);

  return (
    <>
      <CameraControls ref={controlsRef} makeDefault enabled={false} />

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
  const choreoRef = useRef<CameraChoreoState>({ ...INITIAL_CHOREO_STATE });
  const lastScrollActivityRef = useRef(-1000);

  const [tabVisible, setTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible',
  );

  // Page-wide 3x seamless cycles of the 5-stage GSAP Timeline + ScrollTrigger choreography
  // so every ~33% scroll advances smoothly through:
  // 0–20% Slow dolly-in -> 20–40% Orbit right 30° -> 40–60% Move upward -> 60–80% Orbit around -> 80–100% Dolly-out + reveal
  useEffect(() => {
    if (reducedMotion) {
      choreoRef.current = { ...INITIAL_CHOREO_STATE };
      return;
    }

    const proxy: CameraChoreoState = { ...INITIAL_CHOREO_STATE };

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: '#main-content',
          start: 'top top',
          end: 'bottom bottom',
          scrub: 0.16,
          onUpdate: () => {
            choreoRef.current.azimuth = proxy.azimuth;
            choreoRef.current.elevation = proxy.elevation;
            choreoRef.current.radius = proxy.radius;
            choreoRef.current.stageOffsetX = proxy.stageOffsetX;
            choreoRef.current.lookY = proxy.lookY;
            lastScrollActivityRef.current = performance.now();
          },
        },
      });

      const stageDuration = 0.2 / CHOREO_CYCLES;

      for (let cycle = 0; cycle < CHOREO_CYCLES; cycle += 1) {
        const baseAzimuth = INITIAL_AZIMUTH + cycle * FULL_TURN_RAD;
        const isLastCycle = cycle === CHOREO_CYCLES - 1;

        // 0–20% of cycle: Slow dolly-in toward cup & crema
        tl.to(proxy, {
          radius: 0.34,
          stageOffsetX: -0.024,
          lookY: 0.066,
          duration: stageDuration,
          ease: 'power1.inOut',
        })
          // 20–40% of cycle: Orbit right 30°
          .to(proxy, {
            azimuth: baseAzimuth + ORBIT_RIGHT_OFFSET_RAD,
            stageOffsetX: 0.024,
            duration: stageDuration,
            ease: 'power1.inOut',
          })
          // 40–60% of cycle: Move camera upward (elevated barista angle)
          .to(proxy, {
            elevation: 0.35,
            radius: 0.365,
            stageOffsetX: -0.024,
            lookY: 0.056,
            duration: stageDuration,
            ease: 'power1.inOut',
          })
          // 60–80% of cycle: Orbit around the object
          .to(proxy, {
            azimuth: baseAzimuth + ORBIT_AROUND_OFFSET_RAD,
            elevation: 0.235,
            radius: 0.415,
            stageOffsetX: 0.024,
            lookY: 0.068,
            duration: stageDuration,
            ease: 'power1.inOut',
          })
          // 80–100% of cycle: Dolly-out + seamless full 360° reveal into next cycle
          .to(proxy, {
            azimuth: baseAzimuth + FULL_TURN_RAD,
            radius: isLastCycle ? 0.56 : 0.53,
            elevation: 0.19,
            stageOffsetX: isLastCycle ? 0 : -0.04,
            lookY: isLastCycle ? 0.074 : 0.068,
            duration: stageDuration,
            ease: 'power1.inOut',
          });
      }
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
          camera={{ position: [0.22, 0.195, 0.45], fov: 32, near: 0.03, far: 12 }}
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
            choreoRef={choreoRef}
            lastScrollActivityRef={lastScrollActivityRef}
          />
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}
