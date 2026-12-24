import {
  Component,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Canvas, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { CITYLINK_CONFIG } from '@/data/citylink';
import type { MenuCategoryId, MenuItemId } from '@/i18n/types';
import { useAtmosphere } from '@/context/AtmosphereContext';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { createHospitalityPBRMaterials } from './textures/hospitalityPBR';
import type { HospitalityPBRMaterials } from './types';
import { MenuDishSculptures } from './models/MenuDishSculptures';
import { ModelSlot } from './ModelSlot';
import { CafeStudioRig } from './CafeStudioRig';

export interface MenuDishCanvasProps {
  category: Exclude<MenuCategoryId, 'all'>;
  dishId?: MenuItemId;
  className?: string;
}

const ORBIT_TARGET: [number, number, number] = [0, 0.055, 0];
const BASE_CAMERA_POS = new THREE.Vector3(0.19, 0.21, 0.42);
const LOOK_TARGET_VEC = new THREE.Vector3(0, 0.055, 0);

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

interface MenuSceneContentProps {
  category: Exclude<MenuCategoryId, 'all'>;
  dishId?: MenuItemId;
  isNight: boolean;
  reducedMotion: boolean;
}

function MenuSceneContent({
  category,
  dishId,
  isNight,
  reducedMotion,
}: MenuSceneContentProps) {
  const gl = useThree((state) => state.gl);
  const size = useThree((state) => state.size);
  const invalidate = useThree((state) => state.invalidate);
  const atmosphereMixRef = useRef<number>(isNight ? 1 : 0);
  const [pbrMaterials, setPbrMaterials] = useState<HospitalityPBRMaterials | null>(null);

  const glbUrl = CITYLINK_CONFIG.assets3d.menuCategoryGlbs[category] ?? null;

  useEffect(() => {
    if (glbUrl !== null) {
      setPbrMaterials(null);
      return;
    }

    const maxAniso = gl.capabilities.getMaxAnisotropy();
    const pbr = createHospitalityPBRMaterials(Math.min(maxAniso, 8));
    setPbrMaterials(pbr.materials);

    return () => {
      setPbrMaterials(null);
      pbr.dispose();
    };
  }, [gl, glbUrl]);

  // Adjust camera radius smoothly on narrow mobile & lg aspect ratios so tasting board corners stay unclipped
  const camera = useThree((state) => state.camera);
  useEffect(() => {
    const aspect = size.width / Math.max(size.height, 1);
    const boost = aspect < 1.35 ? 1 + (1.35 - aspect) * 0.36 : 1;
    camera.position
      .copy(BASE_CAMERA_POS)
      .sub(LOOK_TARGET_VEC)
      .multiplyScalar(boost)
      .add(LOOK_TARGET_VEC);
    camera.lookAt(LOOK_TARGET_VEC);
    invalidate();
  }, [size.width, size.height, camera, invalidate]);

  useEffect(() => {
    invalidate();
  }, [category, dishId, isNight, pbrMaterials, reducedMotion, invalidate]);

  return (
    <>
      {(glbUrl !== null || pbrMaterials !== null) && (
        <CafeStudioRig
          isNight={isNight}
          atmosphereMixRef={atmosphereMixRef}
          reducedMotion={reducedMotion}
        />
      )}

      <OrbitControls
        target={ORBIT_TARGET}
        enableZoom={false}
        enablePan={false}
        enableDamping
        dampingFactor={0.07}
        autoRotate={!reducedMotion}
        autoRotateSpeed={1.15}
        minPolarAngle={Math.PI / 5}
        maxPolarAngle={Math.PI / 2.2}
      />

      {(glbUrl !== null || pbrMaterials !== null) && (
        <ModelSlot
          glbUrl={glbUrl}
          targetSize={0.22}
          fallback={
            pbrMaterials ? (
              <MenuDishSculptures
                materials={pbrMaterials}
                category={category}
                dishId={dishId}
                reducedMotion={reducedMotion}
              />
            ) : null
          }
        />
      )}
    </>
  );
}

export function MenuDishCanvas({
  category,
  dishId,
  className = '',
}: MenuDishCanvasProps) {
  const { isNight } = useAtmosphere();
  const reducedMotion = useReducedMotion();

  const containerRef = useRef<HTMLDivElement | null>(null);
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

  const isRenderingActive = hasEnteredViewport && inViewport && tabVisible;

  return (
    <div
      ref={containerRef}
      className={`relative h-full w-full select-none touch-pan-y cursor-grab active:cursor-grabbing ${className}`}
      aria-label="Interactive 3D CityLink menu dish tasting showcase"
    >
      <CanvasErrorBoundary
        fallback={
          <div className="flex h-full w-full flex-col items-center justify-center rounded-2xl p-6 text-center">
            <span className="font-display text-2xl italic text-[var(--accent-primary)]">
              CityLink
            </span>
            <span className="mt-1.5 font-mono-meta text-[11px] uppercase tracking-[0.14em] text-[var(--ink-muted)]">
              Karimnagar · Craft Kitchen
            </span>
          </div>
        }
      >
        {hasEnteredViewport ? (
          <Canvas
            shadows
            dpr={[1, 1.75]}
            frameloop={isRenderingActive ? (reducedMotion ? 'demand' : 'always') : 'never'}
            camera={{ position: [0.19, 0.21, 0.42], fov: 30, near: 0.03, far: 10 }}
            gl={{
              antialias: true,
              alpha: true,
              powerPreference: 'high-performance',
              toneMapping: THREE.ACESFilmicToneMapping,
              toneMappingExposure: 1.0,
            }}
          >
            <MenuSceneContent
              category={category}
              dishId={dishId}
              isNight={isNight}
              reducedMotion={reducedMotion}
            />
          </Canvas>
        ) : (
          <div className="h-full w-full" aria-hidden="true" />
        )}
      </CanvasErrorBoundary>
    </div>
  );
}
