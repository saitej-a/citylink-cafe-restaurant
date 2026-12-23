import { Component, Suspense, useEffect, useState } from 'react';
import type { ErrorInfo, ReactNode } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

export interface ModelSlotProps {
  glbUrl: string | null;
  targetSize?: number;
  fallback: ReactNode;
  position?: [number, number, number];
}

interface ModelErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface ModelErrorBoundaryState {
  hasError: boolean;
}

class ModelErrorBoundary extends Component<ModelErrorBoundaryProps, ModelErrorBoundaryState> {
  state: ModelErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ModelErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Fallback procedural geometry renders cleanly when a custom GLB fails to load.
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

interface LoadedGlbModelProps {
  url: string;
  targetSize: number;
}

function disposeMaterial(material: THREE.Material): void {
  material.dispose();
}

function LoadedGlbModel({ url, targetSize }: LoadedGlbModelProps) {
  // Draco + Meshopt enabled via drei's useGLTF extension flags
  const gltf = useGLTF(url, true, true);
  const [wrapper, setWrapper] = useState<THREE.Group | null>(null);

  useEffect(() => {
    const cloned = gltf.scene.clone(true);
    const geometriesToDispose: THREE.BufferGeometry[] = [];
    const materialsToDispose: THREE.Material[] = [];

    cloned.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;

        if (obj.geometry) {
          const clonedGeo = obj.geometry.clone();
          obj.geometry = clonedGeo;
          geometriesToDispose.push(clonedGeo);
        }

        if (Array.isArray(obj.material)) {
          const clonedMats = obj.material.map((m) => {
            const c = m.clone();
            materialsToDispose.push(c);
            return c;
          });
          obj.material = clonedMats;
        } else if (obj.material) {
          const clonedMat = obj.material.clone();
          obj.material = clonedMat;
          materialsToDispose.push(clonedMat);
        }
      }
    });

    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxExtent = Math.max(size.x, size.y, size.z);
    const uniformScale = maxExtent > 1e-6 ? targetSize / maxExtent : 1;

    const rootGroup = new THREE.Group();
    rootGroup.add(cloned);
    rootGroup.scale.setScalar(uniformScale);
    rootGroup.position.set(
      -center.x * uniformScale,
      -box.min.y * uniformScale,
      -center.z * uniformScale,
    );

    setWrapper(rootGroup);

    return () => {
      setWrapper(null);
      for (const geo of geometriesToDispose) {
        geo.dispose();
      }
      for (const mat of materialsToDispose) {
        disposeMaterial(mat);
      }
    };
  }, [gltf.scene, targetSize]);

  if (!wrapper) return null;

  return <primitive object={wrapper} />;
}

export function ModelSlot({
  glbUrl,
  targetSize = 0.24,
  fallback,
  position = [0, 0, 0],
}: ModelSlotProps) {
  if (glbUrl === null) {
    return <group position={position}>{fallback}</group>;
  }

  return (
    <group position={position}>
      <ModelErrorBoundary key={glbUrl} fallback={fallback}>
        <Suspense fallback={fallback}>
          <LoadedGlbModel url={glbUrl} targetSize={targetSize} />
        </Suspense>
      </ModelErrorBoundary>
    </group>
  );
}
