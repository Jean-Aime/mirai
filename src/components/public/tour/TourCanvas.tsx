"use client";

import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Edges, Html, OrbitControls, Sky, Stars } from "@react-three/drei";
import { Vector3 } from "three";
import type { LightingPreset } from "@/lib/types";
import {
  BASE_Y,
  FLOOR_COUNT,
  FLOOR_HEIGHT,
  LIGHTING_CONFIG,
  sceneUnits,
  type LightingConfig,
  type SceneHotspot,
  type TourUnit,
  type UnitLayout,
  type Vec3,
} from "@/lib/tour";

export interface CameraGoal {
  camera: Vec3;
  target: Vec3;
  nonce: number;
}

export interface TourCanvasProps {
  units: TourUnit[];
  lighting: LightingPreset;
  hotspots: SceneHotspot[];
  bootView: { camera: Vec3; target: Vec3 };
  cameraGoal: CameraGoal | null;
  hoveredUnitId: string | null;
  selectedUnitId: string | null;
  activeHotspotId: string | null;
  onHoverUnit: (id: string | null) => void;
  onSelectUnit: (id: string | null) => void;
  onGoHotspot: (id: string) => void;
  onUserOrbit: () => void;
}

type Preset = LightingConfig;

const TOWER_TOP = BASE_Y + FLOOR_COUNT * FLOOR_HEIGHT;
const CORE_HEIGHT = TOWER_TOP - BASE_Y;

const TREES: { x: number; z: number; s: number }[] = [
  { x: 8.2, z: 5.6, s: 1.05 },
  { x: 11.6, z: 8.2, s: 1.25 },
  { x: 5.4, z: 8.6, s: 0.9 },
  { x: 13.4, z: 4.4, s: 1.1 },
  { x: 15.6, z: 9.6, s: 0.95 },
  { x: -17.6, z: 12.5, s: 0.95 },
  { x: 18.2, z: -8.5, s: 1.1 },
];

// Distant city blocks that frame the tower: [x, z, width, height].
const CITY_BLOCKS: [number, number, number, number][] = [
  [-34, -34, 10, 20],
  [-18, -46, 8, 13],
  [10, -50, 12, 26],
  [30, -36, 9, 17],
  [48, -24, 11, 12],
  [-52, -22, 9, 15],
  [22, -66, 14, 32],
  [-30, -64, 12, 18],
  [-8, -36, 7, 9],
  [40, -52, 10, 22],
];

// ---------------------------------------------------------------------------
// Canvas root
// ---------------------------------------------------------------------------

export default function TourCanvas(props: TourCanvasProps) {
  const { bootView } = props;
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 1.75]}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      camera={{ position: bootView.camera, fov: 42, near: 0.1, far: 800 }}
      onPointerMissed={() => props.onSelectUnit(null)}
    >
      <Scene {...props} />
    </Canvas>
  );
}

function Scene(props: TourCanvasProps) {
  const preset = LIGHTING_CONFIG[props.lighting];

  return (
    <>
      <color attach="background" args={[preset.background]} />
      {preset.sky ? <Sky {...preset.sky} distance={450000} /> : null}
      {preset.stars ? (
        <Stars radius={190} depth={50} count={1600} factor={3.2} saturation={0} fade speed={0.35} />
      ) : null}
      <fog attach="fog" args={[preset.fog.color, preset.fog.near, preset.fog.far]} />

      <hemisphereLight args={[preset.hemi.sky, preset.hemi.ground, preset.hemi.intensity]} />
      <ambientLight color={preset.ambient.color} intensity={preset.ambient.intensity} />
      <directionalLight
        position={preset.key.position}
        color={preset.key.color}
        intensity={preset.key.intensity}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
        shadow-camera-left={-34}
        shadow-camera-right={34}
        shadow-camera-top={38}
        shadow-camera-bottom={-14}
        shadow-camera-near={1}
        shadow-camera-far={170}
      />
      <directionalLight
        position={preset.fill.position}
        color={preset.fill.color}
        intensity={preset.fill.intensity}
      />

      <Site preset={preset} />
      <Tower
        units={props.units}
        lighting={props.lighting}
        preset={preset}
        hoveredUnitId={props.hoveredUnitId}
        selectedUnitId={props.selectedUnitId}
        onHover={props.onHoverUnit}
        onSelect={props.onSelectUnit}
      />
      <AccentLights preset={preset} />
      <Context preset={preset} />
      <Trees preset={preset} />

      <HotspotPins
        hotspots={props.hotspots}
        activeHotspotId={props.activeHotspotId}
        onGoHotspot={props.onGoHotspot}
      />

      <OrbitControls
        makeDefault
        enableDamping
        dampingFactor={0.08}
        minDistance={9}
        maxDistance={130}
        maxPolarAngle={Math.PI / 2 - 0.02}
        onStart={props.onUserOrbit}
      />
      <CameraRig initialTarget={props.bootView.target} goal={props.cameraGoal} />
    </>
  );
}

// ---------------------------------------------------------------------------
// Building: podium, core, roof and one coloured mesh per residence
// ---------------------------------------------------------------------------

function Tower({
  units,
  lighting,
  preset,
  hoveredUnitId,
  selectedUnitId,
  onHover,
  onSelect,
}: {
  units: TourUnit[];
  lighting: LightingPreset;
  preset: Preset;
  hoveredUnitId: string | null;
  selectedUnitId: string | null;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
}) {
  const blocks = useMemo(() => sceneUnits(units), [units]);

  return (
    <group>
      {/* Structural core behind the residence blocks */}
      <mesh position={[0, BASE_Y + CORE_HEIGHT / 2, 0]} castShadow receiveShadow>
        <boxGeometry args={[15.3, CORE_HEIGHT, 8.5]} />
        <meshStandardMaterial color={preset.structure} roughness={0.82} />
      </mesh>

      {blocks.map(({ unit, layout }) => (
        <UnitBlock
          key={unit.id}
          unit={unit}
          layout={layout}
          lighting={lighting}
          preset={preset}
          hovered={hoveredUnitId === unit.id}
          selected={selectedUnitId === unit.id}
          onHover={onHover}
          onSelect={onSelect}
        />
      ))}

      {/* Roof slab */}
      <mesh position={[0, TOWER_TOP + 0.2, 0]} castShadow receiveShadow>
        <boxGeometry args={[16.6, 0.34, 10.4]} />
        <meshStandardMaterial color={preset.structure} roughness={0.72} />
      </mesh>
      {/* Roof terrace on the east half (no penthouse there) */}
      <mesh position={[4.05, TOWER_TOP + 0.42, 0]} receiveShadow>
        <boxGeometry args={[7.8, 0.1, 9.6]} />
        <meshStandardMaterial color={preset.deck} roughness={0.85} />
      </mesh>
      {[5.2, 7.4].map((x) => (
        <group key={x} position={[x, TOWER_TOP + 0.47, -3.6]}>
          <mesh castShadow>
            <boxGeometry args={[1.1, 0.55, 1.1]} />
            <meshStandardMaterial color={preset.structure} roughness={0.8} />
          </mesh>
          <mesh position={[0, 1.05, 0]} castShadow>
            <icosahedronGeometry args={[0.72, 1]} />
            <meshStandardMaterial color={preset.lawn} roughness={0.85} flatShading />
          </mesh>
        </group>
      ))}

      {/* Podium, lobby glazing and arrival canopy */}
      <group>
        <mesh position={[0, BASE_Y / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[17.2, BASE_Y, 10.8]} />
          <meshStandardMaterial color={preset.podium} roughness={0.85} />
        </mesh>
        <mesh position={[0, 1.3, 5.43]}>
          <boxGeometry args={[7.6, 1.95, 0.08]} />
          <meshStandardMaterial
            color={preset.glass.color}
            emissive={preset.glass.emissive}
            emissiveIntensity={preset.glass.emissiveIntensity}
            roughness={0.15}
            metalness={0.5}
          />
        </mesh>
        <mesh position={[0, 2.78, 7.0]} castShadow>
          <boxGeometry args={[6.2, 0.16, 3.4]} />
          <meshStandardMaterial color={preset.structure} roughness={0.6} />
        </mesh>
        {[-2.8, 2.8].map((x) => (
          <mesh key={x} position={[x, 1.35, 8.4]} castShadow>
            <cylinderGeometry args={[0.1, 0.1, 2.7, 12]} />
            <meshStandardMaterial color={preset.structure} roughness={0.6} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

function UnitBlock({
  unit,
  layout,
  lighting,
  preset,
  hovered,
  selected,
  onHover,
  onSelect,
}: {
  unit: TourUnit;
  layout: UnitLayout;
  lighting: LightingPreset;
  preset: Preset;
  hovered: boolean;
  selected: boolean;
  onHover: (id: string | null) => void;
  onSelect: (id: string | null) => void;
}) {
  const [x, y, z] = layout.position;
  const [w, h, d] = layout.size;
  const glass = preset.glass;

  // Glow uses the unit's own status colour, so highlight and selection keep the status hue.
  const night = lighting === "night";
  const emissive = selected || hovered || night ? layout.color : "#000000";
  const emissiveIntensity = selected
    ? night
      ? 0.5
      : 0.32
    : hovered
      ? night
        ? 0.34
        : 0.2
      : night
        ? 0.2
        : 0;

  return (
    <group
      position={[x, y, z]}
      onPointerOver={(e) => {
        e.stopPropagation();
        onHover(unit.id);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        onHover(null);
      }}
      onClick={(e) => {
        e.stopPropagation();
        if (e.delta > 4) return;
        onSelect(unit.id);
      }}
    >
      {/* The residence mesh: named with meshNodeName, coloured with its live status */}
      <mesh name={layout.meshNodeName} userData={{ unitId: unit.id, status: unit.status }} castShadow receiveShadow>
        <boxGeometry args={[w, h, d]} />
        <meshStandardMaterial
          color={layout.color}
          roughness={0.45}
          metalness={0.15}
          emissive={emissive}
          emissiveIntensity={emissiveIntensity}
        />
        {selected ? <Edges color="#F6DE9B" lineWidth={2} threshold={15} /> : null}
      </mesh>

      {/* Glazing strip on the front face */}
      <mesh position={[0, 0.12, d / 2 + 0.03]}>
        <boxGeometry args={[w - 0.9, 1.05, 0.06]} />
        <meshStandardMaterial
          color={glass.color}
          emissive={glass.emissive}
          emissiveIntensity={glass.emissiveIntensity}
          roughness={0.18}
          metalness={0.4}
        />
      </mesh>

      {/* Balcony slab and glass rail */}
      <mesh position={[0, -h / 2 + 0.05, d / 2 + 0.45]} castShadow>
        <boxGeometry args={[w + 0.06, 0.1, 0.86]} />
        <meshStandardMaterial color={preset.structure} roughness={0.7} />
      </mesh>
      <mesh position={[0, -h / 2 + 0.45, d / 2 + 0.86]}>
        <boxGeometry args={[w + 0.06, 0.72, 0.04]} />
        <meshStandardMaterial
          color="#9fd0f2"
          transparent
          opacity={0.22}
          roughness={0.08}
          metalness={0.5}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Site: plot, pool deck, arrival paving, boundary hedges
// ---------------------------------------------------------------------------

function Site({ preset }: { preset: Preset }) {
  return (
    <group>
      {/* Ground */}
      <mesh rotation-x={-Math.PI / 2} position={[0, -0.01, 0]} receiveShadow>
        <circleGeometry args={[190, 64]} />
        <meshStandardMaterial color={preset.ground} roughness={1} />
      </mesh>
      {/* Plot paving */}
      <mesh position={[0, 0.02, 0]} receiveShadow>
        <boxGeometry args={[44, 0.08, 38]} />
        <meshStandardMaterial color={preset.paving} roughness={0.95} />
      </mesh>
      {/* Driveway / arrival court */}
      <mesh position={[0, 0.065, 11]} receiveShadow>
        <boxGeometry args={[11, 0.03, 9.5]} />
        <meshStandardMaterial color={preset.podium} roughness={0.9} />
      </mesh>
      {/* Boundary walls */}
      {[-21.5, 21.5].map((x) => (
        <mesh key={`wx${x}`} position={[x, 0.55, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.5, 1.1, 37]} />
          <meshStandardMaterial color={preset.structure} roughness={0.9} />
        </mesh>
      ))}
      {[-18.5, 18.5].map((z) => (
        <mesh key={`wz${z}`} position={[0, 0.55, z]} castShadow receiveShadow>
          <boxGeometry args={[43.5, 1.1, 0.5]} />
          <meshStandardMaterial color={preset.structure} roughness={0.9} />
        </mesh>
      ))}
      {/* Pool deck and water */}
      <group>
        <mesh position={[-10.6, 0.09, 6.2]} receiveShadow>
          <boxGeometry args={[9.2, 0.16, 6.4]} />
          <meshStandardMaterial color={preset.deck} roughness={0.85} />
        </mesh>
        <mesh position={[-10.9, 0.2, 6.2]}>
          <boxGeometry args={[6.4, 0.08, 3.4]} />
          <meshStandardMaterial
            color={preset.water}
            emissive={preset.waterEmissive}
            emissiveIntensity={preset.waterEmissiveIntensity}
            roughness={0.15}
            metalness={0.35}
          />
        </mesh>
        {[-13.0, -10.9, -8.8].map((x) => (
          <mesh key={x} position={[x, 0.32, 8.4]} castShadow>
            <boxGeometry args={[0.75, 0.22, 1.9]} />
            <meshStandardMaterial color={preset.structure} roughness={0.8} />
          </mesh>
        ))}
      </group>
      {/* Garden lawns */}
      <mesh position={[9.6, 0.08, 7.4]} receiveShadow>
        <cylinderGeometry args={[5.6, 5.6, 0.1, 40]} />
        <meshStandardMaterial color={preset.lawn} roughness={1} />
      </mesh>
      <mesh position={[14.2, 0.08, 2.2]} receiveShadow>
        <cylinderGeometry args={[3.2, 3.2, 0.1, 36]} />
        <meshStandardMaterial color={preset.lawn} roughness={1} />
      </mesh>
      {/* Hedges beside the driveway */}
      {[-6.3, 6.3].map((x) => (
        <mesh key={x} position={[x, 0.42, 9.4]} castShadow receiveShadow>
          <boxGeometry args={[0.9, 0.84, 5.6]} />
          <meshStandardMaterial color={preset.lawn} roughness={0.95} />
        </mesh>
      ))}
      {/* Entrance sign wall */}
      <mesh position={[-8.6, 0.9, 15.5]} castShadow receiveShadow>
        <boxGeometry args={[3.2, 1.8, 0.6]} />
        <meshStandardMaterial color={preset.structure} roughness={0.8} />
      </mesh>
    </group>
  );
}

function Trees({ preset }: { preset: Preset }) {
  return (
    <group>
      {TREES.map((tree, index) => (
        <group key={index} position={[tree.x, 0, tree.z]} scale={tree.s}>
          <mesh position={[0, 1.05, 0]} castShadow>
            <cylinderGeometry args={[0.13, 0.2, 2.1, 7]} />
            <meshStandardMaterial color="#5b4636" roughness={0.9} />
          </mesh>
          <mesh position={[0, 2.95, 0]} castShadow>
            <icosahedronGeometry args={[1.15, 1]} />
            <meshStandardMaterial color={preset.lawn} roughness={0.85} flatShading />
          </mesh>
          <mesh position={[0.35, 3.65, 0.15]} castShadow>
            <icosahedronGeometry args={[0.72, 1]} />
            <meshStandardMaterial color={preset.lawn} roughness={0.85} flatShading />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Context({ preset }: { preset: Preset }) {
  return (
    <group>
      {CITY_BLOCKS.map(([x, z, w, h], index) => (
        <mesh key={index} position={[x, h / 2, z]}>
          <boxGeometry args={[w, h, w]} />
          <meshStandardMaterial color={preset.context} roughness={0.95} />
        </mesh>
      ))}
      {/* Kigali hills on the horizon */}
      <mesh position={[-20, -10, -110]} scale={[1, 0.34, 1]}>
        <sphereGeometry args={[52, 24, 16]} />
        <meshStandardMaterial color={preset.hills} roughness={1} />
      </mesh>
      <mesh position={[55, -12, -120]} scale={[1, 0.3, 1]}>
        <sphereGeometry args={[62, 24, 16]} />
        <meshStandardMaterial color={preset.hills} roughness={1} />
      </mesh>
      <mesh position={[-80, -14, -95]} scale={[1, 0.26, 1]}>
        <sphereGeometry args={[50, 24, 16]} />
        <meshStandardMaterial color={preset.hills} roughness={1} />
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------------------
// Warm lamps: dusk and night only (scaled by the preset)
// ---------------------------------------------------------------------------

function AccentLights({ preset }: { preset: Preset }) {
  if (preset.accentLights <= 0) return null;
  const k = preset.accentLights;
  return (
    <group>
      <pointLight position={[0, 2.6, 7.6]} color="#ffc98a" intensity={95 * k} distance={22} decay={2} />
      <pointLight position={[-10.8, 1.4, 6.2]} color="#57c7e8" intensity={34 * k} distance={15} decay={2} />
      <pointLight position={[-8.6, 3.2, 9.5]} color="#ffb870" intensity={48 * k} distance={16} decay={2} />
      <pointLight position={[8.6, 3.2, 9.5]} color="#ffb870" intensity={48 * k} distance={16} decay={2} />
      <pointLight position={[4, TOWER_TOP + 2.2, 0]} color="#ffd7a0" intensity={50 * k} distance={18} decay={2} />
    </group>
  );
}

// ---------------------------------------------------------------------------
// Hotspot pins at the saved camera targets
// ---------------------------------------------------------------------------

function HotspotPins({
  hotspots,
  activeHotspotId,
  onGoHotspot,
}: {
  hotspots: SceneHotspot[];
  activeHotspotId: string | null;
  onGoHotspot: (id: string) => void;
}) {
  return (
    <>
      {hotspots.map((spot) => {
        const active = activeHotspotId === spot.id;
        return (
          <Html
            key={spot.id}
            position={spot.target}
            center
            zIndexRange={[5, 0]}
            style={{ pointerEvents: "none" }}
          >
            <button
              type="button"
              title={spot.label}
              aria-label={`Go to ${spot.label}`}
              onClick={() => onGoHotspot(spot.id)}
              className={`group pointer-events-auto inline-flex -translate-y-4 items-center gap-1.5 whitespace-nowrap rounded-full border text-[11px] font-semibold shadow-[0_6px_20px_rgba(0,0,0,0.45)] backdrop-blur transition ${
                active
                  ? "border-[#C9A45C] bg-[#C9A45C] px-2.5 py-1 text-[#0A1622]"
                  : "border-[#C9A45C]/70 bg-[#071019]/80 p-1.5 text-white hover:border-[#C9A45C] hover:bg-[#071019]"
              }`}
            >
              <span
                className={`inline-block h-2 w-2 shrink-0 rounded-full ${
                  active ? "bg-[#0A1622]" : "bg-[#C9A45C]"
                }`}
              />
              <span className={active ? "pr-0.5" : "hidden pr-0.5 group-hover:inline group-focus-visible:inline"}>
                {spot.label}
              </span>
            </button>
          </Html>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------------------
// Camera: set the boot target once, then glide to a hotspot when asked
// ---------------------------------------------------------------------------

interface OrbitLike {
  target: Vector3;
  update: () => void;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function CameraRig({ initialTarget, goal }: { initialTarget: Vec3; goal: CameraGoal | null }) {
  const camera = useThree((state) => state.camera);
  const controls = useThree((state) => state.controls) as unknown as OrbitLike | null;
  const booted = useRef(false);
  const lastNonce = useRef(-1);
  const animation = useRef<{
    progress: number;
    fromCamera: Vector3;
    toCamera: Vector3;
    fromTarget: Vector3;
    toTarget: Vector3;
  } | null>(null);

  useEffect(() => {
    if (!controls || booted.current) return;
    booted.current = true;
    controls.target.set(initialTarget[0], initialTarget[1], initialTarget[2]);
    controls.update();
  }, [controls, initialTarget]);

  useEffect(() => {
    if (!controls || !goal || goal.nonce === lastNonce.current) return;
    lastNonce.current = goal.nonce;
    animation.current = {
      progress: 0,
      fromCamera: camera.position.clone(),
      toCamera: new Vector3(...goal.camera),
      fromTarget: controls.target.clone(),
      toTarget: new Vector3(...goal.target),
    };
  }, [goal, controls, camera]);

  useEffect(() => {
    if (!controls) return;
    const stop = () => {
      animation.current = null;
    };
    controls.addEventListener("start", stop);
    return () => controls.removeEventListener("start", stop);
  }, [controls]);

  useFrame((_, delta) => {
    const a = animation.current;
    if (!a || !controls) return;
    a.progress = Math.min(1, a.progress + delta / 1.2);
    const t = easeInOutCubic(a.progress);
    camera.position.lerpVectors(a.fromCamera, a.toCamera, t);
    controls.target.lerpVectors(a.fromTarget, a.toTarget, t);
    controls.update();
    if (a.progress >= 1) animation.current = null;
  });

  return null;
}
