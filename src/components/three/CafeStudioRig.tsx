import { useEffect, useRef, type MutableRefObject } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, Lightformer } from '@react-three/drei';
import { EffectComposer, ToneMapping, Vignette } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';

export interface CafeStudioRigProps {
  isNight: boolean;
  atmosphereMixRef: MutableRefObject<number>;
  reducedMotion?: boolean;
}

// Pre-allocated color constants — zero allocations inside useFrame
// 5400K crisp morning daylight vs. 2700K intimate tungsten bistro
const DAY_KEY_COLOR = new THREE.Color('#FFF7EC');
const NIGHT_KEY_COLOR = new THREE.Color('#FFB86C');

const DAY_FILL_COLOR = new THREE.Color('#EDE6DC');
const NIGHT_FILL_COLOR = new THREE.Color('#5A4333');

const DAY_RIM_COLOR = new THREE.Color('#FFFDF7');
const NIGHT_RIM_COLOR = new THREE.Color('#FFC078');

const DAY_AMBIENT_COLOR = new THREE.Color('#F3ECE1');
const NIGHT_AMBIENT_COLOR = new THREE.Color('#2B1F17');

export function CafeStudioRig({
  isNight,
  atmosphereMixRef,
  reducedMotion = false,
}: CafeStudioRigProps) {
  const invalidate = useThree((state) => state.invalidate);
  const keyLightRef = useRef<THREE.DirectionalLight>(null);
  const fillLightRef = useRef<THREE.DirectionalLight>(null);
  const rimLightRef = useRef<THREE.DirectionalLight>(null);
  const ambientLightRef = useRef<THREE.AmbientLight>(null);

  useEffect(() => {
    invalidate();
  }, [isNight, reducedMotion, invalidate]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const targetMix = isNight ? 1 : 0;

    if (reducedMotion) {
      atmosphereMixRef.current = targetMix;
    } else {
      const damp = 1 - Math.exp(-dt * 3.4);
      atmosphereMixRef.current += (targetMix - atmosphereMixRef.current) * damp;
    }

    const mix = THREE.MathUtils.clamp(atmosphereMixRef.current, 0, 1);

    if (keyLightRef.current) {
      keyLightRef.current.color.copy(DAY_KEY_COLOR).lerp(NIGHT_KEY_COLOR, mix);
      keyLightRef.current.intensity = THREE.MathUtils.lerp(2.35, 1.85, mix);
    }

    if (fillLightRef.current) {
      fillLightRef.current.color.copy(DAY_FILL_COLOR).lerp(NIGHT_FILL_COLOR, mix);
      fillLightRef.current.intensity = THREE.MathUtils.lerp(0.72, 0.42, mix);
    }

    if (rimLightRef.current) {
      rimLightRef.current.color.copy(DAY_RIM_COLOR).lerp(NIGHT_RIM_COLOR, mix);
      rimLightRef.current.intensity = THREE.MathUtils.lerp(1.1, 1.48, mix);
    }

    if (ambientLightRef.current) {
      ambientLightRef.current.color.copy(DAY_AMBIENT_COLOR).lerp(NIGHT_AMBIENT_COLOR, mix);
      ambientLightRef.current.intensity = THREE.MathUtils.lerp(0.32, 0.22, mix);
    }

    state.scene.environmentIntensity = THREE.MathUtils.lerp(0.95, 0.62, mix);
  });

  return (
    <>
      <ambientLight ref={ambientLightRef} intensity={0.32} color="#F3ECE1" />

      {/* Key Studio Softbox Light (5400K Day <-> 2700K Tungsten Night) */}
      <directionalLight
        ref={keyLightRef}
        position={[0.45, 0.68, 0.42]}
        intensity={2.35}
        color="#FFF7EC"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.015}
        shadow-camera-near={0.1}
        shadow-camera-far={2.2}
        shadow-camera-left={-0.32}
        shadow-camera-right={0.32}
        shadow-camera-top={0.32}
        shadow-camera-bottom={-0.32}
      />

      {/* Soft Architectural Bounce Fill */}
      <directionalLight
        ref={fillLightRef}
        position={[-0.55, 0.35, 0.36]}
        intensity={0.72}
        color="#EDE6DC"
      />

      {/* Sculptural Rim Edge Separator */}
      <directionalLight
        ref={rimLightRef}
        position={[-0.28, 0.52, -0.58]}
        intensity={1.1}
        color="#FFFDF7"
      />

      {/* Procedural Studio Softbox Environment (Zero external HDRI) */}
      <Environment resolution={256} frames={1}>
        <group rotation={[-Math.PI / 6, 0, 0]}>
          {/* Overhead Diffused Softbox */}
          <Lightformer
            form="rect"
            intensity={1.75}
            color="#FFF7EC"
            position={[0, 4, 0.5]}
            rotation={[Math.PI / 2, 0, 0]}
            scale={[5, 4, 1]}
          />
          {/* Key-Side Tall Studio Softbox */}
          <Lightformer
            form="rect"
            intensity={2.4}
            color="#FFFDF9"
            position={[4.2, 1.8, 2.6]}
            rotation={[0, -Math.PI / 3, 0]}
            scale={[3.2, 4.5, 1]}
          />
          {/* Opposite Warm-Neutral Fill Card */}
          <Lightformer
            form="rect"
            intensity={0.9}
            color="#E5DDD0"
            position={[-4.5, 1.2, 2.0]}
            rotation={[0, Math.PI / 2.6, 0]}
            scale={[4, 3.5, 1]}
          />
          {/* Crisp Rim Strip for Ceramic & Brass Specular Highlights */}
          <Lightformer
            form="rect"
            intensity={2.8}
            color="#FFE8CC"
            position={[-1.8, 2.6, -4.2]}
            rotation={[0, Math.PI * 0.88, 0]}
            scale={[4.5, 0.8, 1]}
          />
          {/* Subtle Warm Tabletop Bounce */}
          <Lightformer
            form="circle"
            intensity={0.55}
            color="#D9CBB7"
            position={[0, -3.5, 0]}
            rotation={[-Math.PI / 2, 0, 0]}
            scale={[6, 6, 1]}
          />
        </group>
      </Environment>

      {/* Grounded Contact Shadow beneath Travertine Plinth */}
      <ContactShadows
        position={[0, -0.0002, 0]}
        scale={0.55}
        blur={2.4}
        far={0.22}
        resolution={512}
        frames={1}
        opacity={isNight ? 0.55 : 0.42}
        color="#1A130E"
      />

      {/* Restrained Postprocessing with ACES Filmic ToneMapping + Subtle Vignette */}
      <EffectComposer multisampling={0}>
        <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        <Vignette eskil={false} offset={0.24} darkness={0.32} />
      </EffectComposer>
    </>
  );
}
