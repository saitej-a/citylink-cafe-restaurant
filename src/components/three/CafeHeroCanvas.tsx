import {
  Component,
  useEffect,
  useRef,
  useState,
  type MutableRefObject,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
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

export interface CafeHeroCanvasProps {
  /** Optional GSAP ScrollTrigger normalized progress (0..1) for Phase 3 camera orbit */
  scrollProgressRef?: MutableRefObject<number>;
  className?: string;
}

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

interface CafeSceneContentProps {
  isNight: boolean;
  reducedMotion: boolean;
  pointerPosRef: MutableRefObject<{ x: number; y: number }>;
  pointerVelRef: MutableRefObject<{ x: number; y: number }>;
  scrollVelocityRef: MutableRefObject<number>;
  scrollProgressRef?: MutableRefObject<number>;
}

// Pre-allocated lookAt target — zero allocations inside useFrame
const CAMERA_LOOK_TARGET = new THREE.Vector3(0, 0.068, 0);

function CafeSceneContent({
  isNight,
  reducedMotion,
  pointerPosRef,
  pointerVelRef,
  scrollVelocityRef,
  scrollProgressRef,
}: CafeSceneContentProps) {
  const gl = useThree((state) => state.gl);
  const size = useThree((state) => state.size);

  const atmosphereMixRef = useRef<number>(isNight ? 1 : 0);
  const sculptureGroupRef = useRef<THREE.Group>(null);
  const smoothedPointerRef = useRef({ x: 0, y: 0 });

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
    const damp = reducedMotion ? 1 : 1 - Math.exp(-dt * 5.2);

    // Smooth pointer parallax & decay pointer velocity for steam curl deflection
    smoothedPointerRef.current.x +=
      (pointerPosRef.current.x - smoothedPointerRef.current.x) * damp;
    smoothedPointerRef.current.y +=
      (pointerPosRef.current.y - smoothedPointerRef.current.y) * damp;

    const velDecay = 1 - Math.exp(-dt * 4.5);
    pointerVelRef.current.x *= 1 - velDecay;
    pointerVelRef.current.y *= 1 - velDecay;

    const scrollProgress = scrollProgressRef ? scrollProgressRef.current : 0;
    const aspect = size.width / Math.max(size.height, 1);
    const narrowDistanceBoost = aspect < 1.15 ? (1.15 - aspect) * 0.30 : 0;

    // Gentle orbital camera rig reacting to pointer parallax and scroll progress
    const baseAngle = 0.42 + scrollProgress * 0.85 + smoothedPointerRef.current.x * 0.14;
    const radius = 0.46 + narrowDistanceBoost + scrollProgress * 0.05;
    const targetCamX = Math.sin(baseAngle) * radius;
    const targetCamZ = Math.cos(baseAngle) * radius;
    const targetCamY =
      0.215 - smoothedPointerRef.current.y * 0.032 + scrollProgress * 0.065;

    if (reducedMotion) {
      state.camera.position.set(
        Math.sin(0.42) * (0.46 + narrowDistanceBoost),
        0.215,
        Math.cos(0.42) * (0.46 + narrowDistanceBoost),
      );
    } else {
      state.camera.position.x += (targetCamX - state.camera.position.x) * damp;
      state.camera.position.y += (targetCamY - state.camera.position.y) * damp;
      state.camera.position.z += (targetCamZ - state.camera.position.z) * damp;
    }

    state.camera.lookAt(CAMERA_LOOK_TARGET);

    if (sculptureGroupRef.current && !reducedMotion) {
      const targetRotY = smoothedPointerRef.current.x * 0.065;
      sculptureGroupRef.current.rotation.y +=
        (targetRotY - sculptureGroupRef.current.rotation.y) * damp;
    }
  });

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

export function CafeHeroCanvas({ scrollProgressRef, className = '' }: CafeHeroCanvasProps) {
  const { isNight } = useAtmosphere();
  const reducedMotion = useReducedMotion();
  const { scrollVelocityRef } = useSmoothScroll();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerPosRef = useRef({ x: 0, y: 0 });
  const pointerVelRef = useRef({ x: 0, y: 0 });
  const lastPointerRef = useRef<{ x: number; y: number; t: number } | null>(null);

  const [inViewport, setInViewport] = useState(true);
  const [tabVisible, setTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible',
  );

  // Pause WebGL render loop whenever hero canvas scrolls out of viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setInViewport(entry.isIntersecting);
        }
      },
      { threshold: 0.04 },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onVisibility = () => {
      setTabVisible(document.visibilityState === 'visible');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;

    const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;

    pointerPosRef.current.x = THREE.MathUtils.clamp(nx, -1, 1);
    pointerPosRef.current.y = THREE.MathUtils.clamp(ny, -1, 1);

    const now = performance.now();
    if (lastPointerRef.current) {
      const dtSec = Math.max((now - lastPointerRef.current.t) / 1000, 0.008);
      const vx = (nx - lastPointerRef.current.x) / dtSec;
      const vy = (ny - lastPointerRef.current.y) / dtSec;
      pointerVelRef.current.x = THREE.MathUtils.clamp(vx * 0.28, -1.6, 1.6);
      pointerVelRef.current.y = THREE.MathUtils.clamp(vy * 0.28, -1.6, 1.6);
    }
    lastPointerRef.current = { x: nx, y: ny, t: now };
  };

  const handlePointerLeave = () => {
    pointerPosRef.current.x = 0;
    pointerPosRef.current.y = 0;
    lastPointerRef.current = null;
  };

  const isRenderingActive = inViewport && tabVisible;

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative h-full w-full select-none touch-pan-y ${className}`}
      aria-label="Interactive 3D espresso cup and travertine tabletop centerpiece"
    >
      <CanvasErrorBoundary
        fallback={
          <div className="flex h-full w-full flex-col items-center justify-center rounded-2xl p-6 text-center">
            <span className="font-display text-3xl italic text-[var(--accent-primary)]">
              CityLink
            </span>
            <span className="mt-2 font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
              Sapthagiri Colony · Karimnagar
            </span>
          </div>
        }
      >
        <Canvas
          shadows
          dpr={[1, 2]}
          frameloop={isRenderingActive ? 'always' : 'never'}
          camera={{ position: [0.187, 0.215, 0.42], fov: 32, near: 0.03, far: 12 }}
          gl={{
            antialias: true,
            alpha: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.0,
          }}
        >
          <CafeSceneContent
            isNight={isNight}
            reducedMotion={reducedMotion}
            pointerPosRef={pointerPosRef}
            pointerVelRef={pointerVelRef}
            scrollVelocityRef={scrollVelocityRef}
            scrollProgressRef={scrollProgressRef}
          />
        </Canvas>
      </CanvasErrorBoundary>
    </div>
  );
}
