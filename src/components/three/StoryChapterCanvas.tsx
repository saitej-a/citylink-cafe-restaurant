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
import { useAtmosphere } from '@/context/AtmosphereContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { createHospitalityPBRMaterials } from './textures/hospitalityPBR';
import type { HospitalityPBRMaterials } from './types';
import { StoryPropsSculpture } from './models/StoryPropsSculpture';
import { VolumetricSteam } from './shaders/VolumetricSteam';
import { CafeStudioRig } from './CafeStudioRig';

export interface StoryChapterCanvasProps {
  activeChapter: number;
  className?: string;
}

interface CanvasErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface CanvasErrorBoundaryState {
  hasError: boolean;
}

class CanvasErrorBoundary extends Component<
  CanvasErrorBoundaryProps,
  CanvasErrorBoundaryState
> {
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

interface ChapterCameraPreset {
  angle: number;
  radius: number;
  height: number;
  lookY: number;
}

const CHAPTER_CAMERA_PRESETS: readonly [
  ChapterCameraPreset,
  ChapterCameraPreset,
  ChapterCameraPreset,
] = [
  { angle: 0.36, radius: 0.52, height: 0.225, lookY: 0.078 },
  { angle: 0.56, radius: 0.55, height: 0.215, lookY: 0.068 },
  { angle: 0.22, radius: 0.53, height: 0.205, lookY: 0.084 },
];

// Pre-allocated mutable vectors/colors — zero allocations inside useFrame
const CAMERA_LOOK_TARGET = new THREE.Vector3(0, 0.076, 0);
const AFTERNOON_GLOW_COLOR = new THREE.Color('#FFD29D');
const STEAM_ORIGIN: [number, number, number] = [0.062, 0.072, 0.022];

interface StorySceneContentProps {
  activeChapter: number;
  isNight: boolean;
  reducedMotion: boolean;
  pointerPosRef: MutableRefObject<{ x: number; y: number }>;
  pointerVelRef: MutableRefObject<{ x: number; y: number }>;
}

function StorySceneContent({
  activeChapter,
  isNight,
  reducedMotion,
  pointerPosRef,
  pointerVelRef,
}: StorySceneContentProps) {
  const gl = useThree((state) => state.gl);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);

  const clampedChapter = Math.max(0, Math.min(2, Math.floor(activeChapter)));
  const chapterNightShift = isNight || clampedChapter === 2;

  const atmosphereMixRef = useRef<number>(chapterNightShift ? 1 : 0);
  const sculptureGroupRef = useRef<THREE.Group>(null);
  const afternoonSunRef = useRef<THREE.DirectionalLight>(null);
  const smoothedPointerRef = useRef({ x: 0, y: 0 });
  const smoothedLookYRef = useRef<number>(CHAPTER_CAMERA_PRESETS[clampedChapter].lookY);
  const [pbrMaterials, setPbrMaterials] = useState<HospitalityPBRMaterials | null>(null);

  useEffect(() => {
    const maxAniso = gl.capabilities.getMaxAnisotropy();
    const pbr = createHospitalityPBRMaterials(Math.min(maxAniso, 8));
    setPbrMaterials(pbr.materials);

    return () => {
      setPbrMaterials(null);
      pbr.dispose();
    };
  }, [gl]);

  useEffect(() => {
    invalidate();
  }, [clampedChapter, chapterNightShift, pbrMaterials, reducedMotion, invalidate]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const damp = reducedMotion ? 1 : 1 - Math.exp(-dt * 4.6);

    smoothedPointerRef.current.x +=
      (pointerPosRef.current.x - smoothedPointerRef.current.x) * damp;
    smoothedPointerRef.current.y +=
      (pointerPosRef.current.y - smoothedPointerRef.current.y) * damp;

    const velDecay = 1 - Math.exp(-dt * 4.5);
    pointerVelRef.current.x *= 1 - velDecay;
    pointerVelRef.current.y *= 1 - velDecay;

    const preset = CHAPTER_CAMERA_PRESETS[clampedChapter];
    const aspect = size.width / Math.max(size.height, 1);
    const narrowDistanceBoost = aspect < 1.35 ? (1.35 - aspect) * 0.24 : 0;

    const pointerAngleOffset = reducedMotion ? 0 : smoothedPointerRef.current.x * 0.12;
    const pointerYOffset = reducedMotion ? 0 : smoothedPointerRef.current.y * 0.026;

    const targetAngle = preset.angle + pointerAngleOffset;
    const targetRadius = preset.radius + narrowDistanceBoost;
    const targetCamX = Math.sin(targetAngle) * targetRadius;
    const targetCamZ = Math.cos(targetAngle) * targetRadius;
    const targetCamY = preset.height - pointerYOffset;

    if (reducedMotion) {
      state.camera.position.set(targetCamX, targetCamY, targetCamZ);
      smoothedLookYRef.current = preset.lookY;
    } else {
      state.camera.position.x += (targetCamX - state.camera.position.x) * damp;
      state.camera.position.y += (targetCamY - state.camera.position.y) * damp;
      state.camera.position.z += (targetCamZ - state.camera.position.z) * damp;
      smoothedLookYRef.current += (preset.lookY - smoothedLookYRef.current) * damp;
    }

    CAMERA_LOOK_TARGET.set(0, smoothedLookYRef.current, 0);
    state.camera.lookAt(CAMERA_LOOK_TARGET);

    if (sculptureGroupRef.current) {
      if (reducedMotion) {
        sculptureGroupRef.current.rotation.y = 0;
      } else {
        const targetRotY = smoothedPointerRef.current.x * 0.055;
        sculptureGroupRef.current.rotation.y +=
          (targetRotY - sculptureGroupRef.current.rotation.y) * damp;
      }
    }

    // Subtle warm afternoon courtyard sunlight accent during Chapter 1
    if (afternoonSunRef.current) {
      const targetAfternoonIntensity = clampedChapter === 1 && !isNight ? 0.62 : 0.0;
      afternoonSunRef.current.intensity +=
        (targetAfternoonIntensity - afternoonSunRef.current.intensity) * damp;
    }
  });

  return (
    <>
      {pbrMaterials && (
        <CafeStudioRig
          isNight={chapterNightShift}
          atmosphereMixRef={atmosphereMixRef}
          reducedMotion={reducedMotion}
        />
      )}

      <directionalLight
        ref={afternoonSunRef}
        position={[0.62, 0.44, -0.25]}
        intensity={0}
        color={AFTERNOON_GLOW_COLOR}
      />

      <group ref={sculptureGroupRef} position={[0, 0, 0]}>
        {pbrMaterials && (
          <StoryPropsSculpture
            materials={pbrMaterials}
            activeChapter={clampedChapter}
            reducedMotion={reducedMotion}
          />
        )}

        <group visible={clampedChapter === 0}>
          <VolumetricSteam
            origin={STEAM_ORIGIN}
            radius={0.0265}
            atmosphereMixRef={atmosphereMixRef}
            pointerVelRef={pointerVelRef}
            reducedMotion={reducedMotion}
          />
        </group>
      </group>
    </>
  );
}

export function StoryChapterCanvas({
  activeChapter,
  className = '',
}: StoryChapterCanvasProps) {
  const { isNight } = useAtmosphere();
  const reducedMotion = useReducedMotion();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const pointerPosRef = useRef({ x: 0, y: 0 });
  const pointerVelRef = useRef({ x: 0, y: 0 });
  const lastPointerRef = useRef<{ x: number; y: number; t: number } | null>(null);

  const [hasEnteredViewport, setHasEnteredViewport] = useState(false);
  const [inViewport, setInViewport] = useState(false);
  const [tabVisible, setTabVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState === 'visible',
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setHasEnteredViewport(true);
      setInViewport(true);
      return;
    }

    const mountObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting) {
          setHasEnteredViewport(true);
          mountObserver.disconnect();
        }
      },
      { rootMargin: '120px', threshold: 0 },
    );

    const activeObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry) {
          setInViewport(entry.isIntersecting);
        }
      },
      { threshold: 0.04 },
    );

    mountObserver.observe(el);
    activeObserver.observe(el);

    return () => {
      mountObserver.disconnect();
      activeObserver.disconnect();
    };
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

  const isRenderingActive = hasEnteredViewport && inViewport && tabVisible;

  return (
    <div
      ref={containerRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`relative h-full w-full select-none touch-pan-y ${className}`}
      aria-label="Interactive 3D CityLink story chapter tabletop stage"
    >
      <CanvasErrorBoundary
        fallback={
          <div className="flex h-full w-full flex-col items-center justify-center rounded-2xl p-6 text-center">
            <span className="font-display text-2xl italic text-[var(--accent-primary)]">
              CityLink
            </span>
            <span className="mt-1.5 font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
              Sapthagiri Colony · Karimnagar
            </span>
          </div>
        }
      >
        {hasEnteredViewport ? (
          <Canvas
            shadows
            dpr={[1, 1.75]}
            frameloop={isRenderingActive ? (reducedMotion ? 'demand' : 'always') : 'never'}
            camera={{ position: [0.18, 0.225, 0.49], fov: 32, near: 0.03, far: 12 }}
            gl={{
              antialias: true,
              alpha: true,
              powerPreference: 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.0,
            }}
          >
            <StorySceneContent
              activeChapter={activeChapter}
              isNight={isNight}
              reducedMotion={reducedMotion}
              pointerPosRef={pointerPosRef}
              pointerVelRef={pointerVelRef}
            />
          </Canvas>
        ) : (
          <div className="h-full w-full" aria-hidden="true" />
        )}
      </CanvasErrorBoundary>
    </div>
  );
}
