"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
} from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

export type OrbState = "idle" | "searching" | "analyzing" | "completed" | "error";

/* -------------------------------------------------------------------------- */
/* Reusable Math & Color Helpers (zero GC inside render loop)                 */
/* -------------------------------------------------------------------------- */
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _targetPrimary = new THREE.Color();
const _targetSecondary = new THREE.Color();
const _targetCore = new THREE.Color();

const STATE_PALETTES: Record<
  OrbState,
  {
    primary: string;
    secondary: string;
    core: string;
    speed: number;
    turbulence: number;
    linkOpacity: number;
    scale: number;
  }
> = {
  idle: {
    primary: "#8B5CF6",
    secondary: "#06B6D4",
    core: "#6366F1",
    speed: 0.72,
    turbulence: 0.032,
    linkOpacity: 0.28,
    scale: 1.0,
  },
  searching: {
    primary: "#06B6D4",
    secondary: "#A78BFA",
    core: "#22D3EE",
    speed: 2.55,
    turbulence: 0.085,
    linkOpacity: 0.44,
    scale: 1.06,
  },
  analyzing: {
    primary: "#A78BFA",
    secondary: "#22D3EE",
    core: "#8B5CF6",
    speed: 1.65,
    turbulence: 0.055,
    linkOpacity: 0.68,
    scale: 1.03,
  },
  completed: {
    primary: "#10B981",
    secondary: "#06B6D4",
    core: "#34D399",
    speed: 0.9,
    turbulence: 0.022,
    linkOpacity: 0.36,
    scale: 1.01,
  },
  error: {
    primary: "#F43F5E",
    secondary: "#FB7185",
    core: "#E11D48",
    speed: 0.38,
    turbulence: 0.018,
    linkOpacity: 0.16,
    scale: 0.94,
  },
};

/* -------------------------------------------------------------------------- */
/* Capability Probe — Software WebGL & Hardware Detection                      */
/* -------------------------------------------------------------------------- */
interface GlCapability {
  supported: boolean;
  isSoftwareGl: boolean;
}

function detectWebGlCapability(): GlCapability {
  try {
    const canvas = document.createElement("canvas");
    const gl =
      (canvas.getContext("webgl2") as WebGL2RenderingContext | null) ||
      (canvas.getContext("webgl") as WebGLRenderingContext | null);
    if (!gl) return { supported: false, isSoftwareGl: true };

    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    return { supported: true, isSoftwareGl };
  } catch {
    return { supported: false, isSoftwareGl: true };
  }
}

/* -------------------------------------------------------------------------- */
/* Procedural Radial Glow Texture (zero external 404s)                         */
/* -------------------------------------------------------------------------- */
function createOrbGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const gradient = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    );
    gradient.addColorStop(0, "rgba(248, 250, 252, 1)");
    gradient.addColorStop(0.28, "rgba(196, 181, 253, 0.85)");
    gradient.addColorStop(0.6, "rgba(56, 189, 248, 0.25)");
    gradient.addColorStop(1, "rgba(8, 11, 20, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/* -------------------------------------------------------------------------- */
/* Custom GLSL Core Shader                                                     */
/* -------------------------------------------------------------------------- */
const CORE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying vec3 vViewDir;

  uniform float uTime;
  uniform float uTurbulence;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    float wave = sin(position.x * 3.8 + uTime * 1.4) * cos(position.y * 3.4 - uTime * 1.1) * uTurbulence;
    float ripple = sin(uTime * 1.8 + position.z * 3.2) * (uTurbulence * 0.65);
    vec3 displaced = position + normal * (wave + ripple);
    vec4 mvPos = modelViewMatrix * vec4(displaced, 1.0);
    vPosition = displaced;
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const CORE_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying vec3 vViewDir;

  uniform float uTime;
  uniform vec3 uPrimary;
  uniform vec3 uSecondary;
  uniform vec3 uCore;

  void main() {
    float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 2.3);
    float swirl = 0.5 + 0.5 * sin(vPosition.y * 4.5 + uTime * 0.95 + sin(vPosition.x * 3.1 - uTime * 0.7));
    vec3 baseCol = mix(uCore, uPrimary, swirl);
    vec3 glowCol = mix(baseCol, uSecondary, fresnel * 0.85);
    float alpha = 0.38 + fresnel * 0.58;
    gl_FragColor = vec4(glowCol * (0.9 + fresnel * 1.2), alpha);
  }
`;

function StudioEnvironment() {
  const { gl, scene } = useThree();

  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const room = new RoomEnvironment();
    const envTarget = pmrem.fromScene(room, 0.04);
    scene.environment = envTarget.texture;
    pmrem.dispose();
    room.dispose();

    return () => {
      envTarget.dispose();
      scene.environment = null;
    };
  }, [gl, scene]);

  return null;
}

function DiscoveryOrbScene({
  orbState,
  pointerRef,
  reducedMotion,
}: {
  orbState: OrbState;
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  reducedMotion: boolean;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const latticeRef = useRef<THREE.LineSegments>(null);
  const ring1Ref = useRef<THREE.Group>(null);
  const ring2Ref = useRef<THREE.Group>(null);
  const nodesRef = useRef<THREE.Points>(null);
  const linkMatRef = useRef<THREE.LineBasicMaterial>(null);
  const ring1MatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const ring2MatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const nucleusMatRef = useRef<THREE.MeshPhysicalMaterial>(null);
  const coronaMatRef = useRef<THREE.SpriteMaterial>(null);
  const nodesMatRef = useRef<THREE.PointsMaterial>(null);
  const latticeMatRef = useRef<THREE.LineBasicMaterial>(null);
  const speedRef = useRef(0.72);
  const spinRef = useRef(0);

  const { camera } = useThree();
  const glowTexture = useMemo(() => createOrbGlowTexture(), []);

  const coreMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CORE_VERTEX_SHADER,
        fragmentShader: CORE_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uTurbulence: { value: 0.032 },
          uPrimary: { value: new THREE.Color("#8B5CF6") },
          uSecondary: { value: new THREE.Color("#06B6D4") },
          uCore: { value: new THREE.Color("#6366F1") },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  const { nodeGeo, linkGeo, wireGeo } = useMemo(() => {
    const NODE_COUNT = 72;
    const positions = new Float32Array(NODE_COUNT * 3);
    const pts: THREE.Vector3[] = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const baseRadius = 1.52;

    for (let i = 0; i < NODE_COUNT; i++) {
      const y = 1 - (i / (NODE_COUNT - 1)) * 2;
      const rSlice = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;
      const jitter = 0.92 + ((i * 31) % 17) * 0.011;
      const x = Math.cos(theta) * rSlice * baseRadius * jitter;
      const z = Math.sin(theta) * rSlice * baseRadius * jitter;
      const yy = y * baseRadius * jitter;

      positions[i * 3] = x;
      positions[i * 3 + 1] = yy;
      positions[i * 3 + 2] = z;
      pts.push(new THREE.Vector3(x, yy, z));
    }

    const nGeo = new THREE.BufferGeometry();
    nGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));

    const linkPositions: number[] = [];
    const threshold = 0.96;
    for (let i = 0; i < pts.length; i++) {
      let connections = 0;
      for (let j = i + 1; j < pts.length && connections < 4; j++) {
        if (pts[i].distanceTo(pts[j]) < threshold) {
          linkPositions.push(pts[i].x, pts[i].y, pts[i].z, pts[j].x, pts[j].y, pts[j].z);
          connections++;
        }
      }
    }

    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute("position", new THREE.Float32BufferAttribute(linkPositions, 3));

    const ico = new THREE.IcosahedronGeometry(1.12, 1);
    const wGeo = new THREE.EdgesGeometry(ico);
    ico.dispose();

    return { nodeGeo: nGeo, linkGeo: lGeo, wireGeo: wGeo };
  }, []);

  useEffect(() => {
    return () => {
      glowTexture.dispose();
      coreMaterial.dispose();
      nodeGeo.dispose();
      linkGeo.dispose();
      wireGeo.dispose();
    };
  }, [glowTexture, coreMaterial, nodeGeo, linkGeo, wireGeo]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const elapsed = state.clock.getElapsedTime();
    const cfg = STATE_PALETTES[orbState];
    const motionScale = reducedMotion ? 0.14 : 1.0;

    speedRef.current = THREE.MathUtils.damp(speedRef.current, cfg.speed, 4.0, delta);
    const activeSpeed = speedRef.current * motionScale;
    spinRef.current += delta * 0.24 * activeSpeed;

    _targetPrimary.set(cfg.primary);
    _targetSecondary.set(cfg.secondary);
    _targetCore.set(cfg.core);

    coreMaterial.uniforms.uTime.value += delta * activeSpeed;
    coreMaterial.uniforms.uTurbulence.value = THREE.MathUtils.damp(
      coreMaterial.uniforms.uTurbulence.value,
      cfg.turbulence,
      4.5,
      delta,
    );
    (coreMaterial.uniforms.uPrimary.value as THREE.Color).lerp(_targetPrimary, delta * 4.5);
    (coreMaterial.uniforms.uSecondary.value as THREE.Color).lerp(_targetSecondary, delta * 4.5);
    (coreMaterial.uniforms.uCore.value as THREE.Color).lerp(_targetCore, delta * 4.5);

    if (nodesMatRef.current) {
      nodesMatRef.current.color.lerp(_targetSecondary, delta * 4.5);
    }
    if (linkMatRef.current) {
      linkMatRef.current.color.lerp(_targetPrimary, delta * 4.5);
      linkMatRef.current.opacity = THREE.MathUtils.damp(
        linkMatRef.current.opacity,
        cfg.linkOpacity,
        4.5,
        delta,
      );
    }
    if (latticeMatRef.current) {
      latticeMatRef.current.color.lerp(_targetPrimary, delta * 4.5);
    }
    if (ring1MatRef.current) {
      ring1MatRef.current.color.lerp(_targetSecondary, delta * 4.5);
      ring1MatRef.current.emissive.lerp(_targetSecondary, delta * 4.5);
    }
    if (ring2MatRef.current) {
      ring2MatRef.current.color.lerp(_targetPrimary, delta * 4.5);
      ring2MatRef.current.emissive.lerp(_targetPrimary, delta * 4.5);
    }
    if (nucleusMatRef.current) {
      nucleusMatRef.current.emissive.lerp(_targetCore, delta * 4.5);
    }
    if (coronaMatRef.current) {
      coronaMatRef.current.color.lerp(_targetPrimary, delta * 4.5);
    }

    if (rootRef.current) {
      const targetScale = THREE.MathUtils.damp(rootRef.current.scale.x, cfg.scale, 4.0, delta);
      rootRef.current.scale.setScalar(targetScale);

      const errorTilt = orbState === "error" ? 0.22 : 0;
      const targetRotY = spinRef.current + pointerRef.current.x * 0.38;
      const targetRotX = -pointerRef.current.y * 0.24 + errorTilt;
      rootRef.current.rotation.y = THREE.MathUtils.damp(rootRef.current.rotation.y, targetRotY, 4.0, delta);
      rootRef.current.rotation.x = THREE.MathUtils.damp(rootRef.current.rotation.x, targetRotX, 4.0, delta);
      rootRef.current.position.y = Math.sin(elapsed * 0.9 * motionScale) * 0.06;
    }

    if (latticeRef.current) {
      latticeRef.current.rotation.y -= delta * 0.24 * activeSpeed;
      latticeRef.current.rotation.z += delta * 0.12 * activeSpeed;
    }
    if (ring1Ref.current) {
      ring1Ref.current.rotation.z += delta * 0.42 * activeSpeed;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.z -= delta * 0.31 * activeSpeed;
    }
    if (nodesRef.current) {
      nodesRef.current.rotation.y += delta * 0.16 * activeSpeed;
    }

    _vecA.set(pointerRef.current.x * 0.32, pointerRef.current.y * 0.24, 5.4);
    camera.position.x = THREE.MathUtils.damp(camera.position.x, _vecA.x, 3.0, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, _vecA.y, 3.0, delta);
    _vecB.set(0, 0, 0);
    camera.lookAt(_vecB);
  });

  return (
    <>
      <StudioEnvironment />
      <hemisphereLight args={["#C4B5FD", "#0A0F1A", 0.7]} />
      <directionalLight position={[4, 4, 4]} intensity={2.0} color="#A78BFA" />
      <directionalLight position={[-4, -2, 3]} intensity={1.6} color="#22D3EE" />
      <pointLight position={[0, 0, 0]} intensity={2.4} distance={6} color="#8B5CF6" />

      <group ref={rootRef}>
        <mesh material={coreMaterial}>
          <icosahedronGeometry args={[0.88, 3]} />
        </mesh>

        <mesh>
          <sphereGeometry args={[0.4, 28, 28]} />
          <meshPhysicalMaterial
            ref={nucleusMatRef}
            color="#0D1220"
            emissive="#6366F1"
            emissiveIntensity={0.95}
            metalness={0.9}
            roughness={0.18}
            clearcoat={1}
          />
        </mesh>

        <lineSegments ref={latticeRef} geometry={wireGeo}>
          <lineBasicMaterial ref={latticeMatRef} color="#A78BFA" transparent opacity={0.35} />
        </lineSegments>

        <points ref={nodesRef} geometry={nodeGeo}>
          <pointsMaterial
            ref={nodesMatRef}
            size={0.12}
            map={glowTexture}
            color="#06B6D4"
            transparent
            opacity={0.92}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            sizeAttenuation
          />
        </points>

        <lineSegments geometry={linkGeo}>
          <lineBasicMaterial
            ref={linkMatRef}
            color="#8B5CF6"
            transparent
            opacity={0.28}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </lineSegments>

        <group ref={ring1Ref} rotation={[Math.PI / 2.6, 0.35, 0]}>
          <mesh>
            <torusGeometry args={[1.88, 0.014, 14, 100]} />
            <meshPhysicalMaterial
              ref={ring1MatRef}
              color="#06B6D4"
              emissive="#06B6D4"
              emissiveIntensity={0.9}
              metalness={0.85}
              roughness={0.2}
            />
          </mesh>
          <mesh position={[1.88, 0, 0]}>
            <sphereGeometry args={[0.055, 14, 14]} />
            <meshBasicMaterial color="#E0F2FE" />
          </mesh>
        </group>

        <group ref={ring2Ref} rotation={[Math.PI / 3.1, -0.78, 0.48]}>
          <mesh>
            <torusGeometry args={[2.14, 0.011, 14, 100]} />
            <meshPhysicalMaterial
              ref={ring2MatRef}
              color="#8B5CF6"
              emissive="#8B5CF6"
              emissiveIntensity={0.95}
              metalness={0.88}
              roughness={0.22}
            />
          </mesh>
          <mesh position={[-2.14, 0, 0]}>
            <sphereGeometry args={[0.048, 14, 14]} />
            <meshBasicMaterial color="#EDE9FE" />
          </mesh>
        </group>

        <sprite scale={[4.8, 4.8, 1]}>
          <spriteMaterial
            ref={coronaMatRef}
            map={glowTexture}
            color="#8B5CF6"
            transparent
            opacity={0.22}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </sprite>
      </group>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Graceful SVG Fallback matching current OrbState                             */
/* -------------------------------------------------------------------------- */
function DiscoveryOrbFallback({ orbState }: { orbState: OrbState }) {
  const palette = STATE_PALETTES[orbState];

  return (
    <div className="relative flex h-full w-full items-center justify-center">
      <div
        aria-hidden="true"
        className="h-36 w-36 rounded-full opacity-35 blur-2xl transition-colors duration-300"
        style={{
          background: `radial-gradient(circle, ${palette.primary} 0%, ${palette.secondary} 55%, transparent 75%)`,
        }}
      />
      <svg
        viewBox="0 0 240 240"
        className="absolute h-44 w-44"
        fill="none"
        aria-hidden="true"
      >
        <circle cx="120" cy="120" r="52" fill={palette.core} fillOpacity="0.28" />
        <circle cx="120" cy="120" r="24" fill={palette.primary} fillOpacity="0.65" />
        <ellipse
          cx="120"
          cy="120"
          rx="88"
          ry="30"
          transform="rotate(-24 120 120)"
          stroke={palette.secondary}
          strokeWidth="1.5"
          strokeOpacity="0.85"
        />
        <ellipse
          cx="120"
          cy="120"
          rx="96"
          ry="34"
          transform="rotate(30 120 120)"
          stroke={palette.primary}
          strokeWidth="1.25"
          strokeOpacity="0.65"
        />
      </svg>
    </div>
  );
}

class OrbErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Degrade silently to SVG orb fallback
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export function DiscoveryOrbCanvas({ state }: { state: OrbState }) {
  const [capability, setCapability] = useState<GlCapability | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const pointerRef = useRef({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setCapability(detectWebGlCapability());
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  function handlePointerMove(event: React.PointerEvent<HTMLDivElement>) {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return;
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    pointerRef.current.x = Math.max(-1, Math.min(1, nx));
    pointerRef.current.y = Math.max(-1, Math.min(1, ny));
  }

  function handlePointerLeave() {
    pointerRef.current.x = 0;
    pointerRef.current.y = 0;
  }

  if (!capability || !capability.supported || contextLost) {
    return <DiscoveryOrbFallback orbState={state} />;
  }

  return (
    <OrbErrorBoundary fallback={<DiscoveryOrbFallback orbState={state} />}>
      <div
        ref={containerRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        aria-label={`AI intelligence orb state: ${state}`}
        className="relative h-full w-full"
      >
        <Canvas
          camera={{ position: [0, 0, 5.4], fov: 44, near: 0.1, far: 30 }}
          dpr={capability.isSoftwareGl ? 1 : [1, 2]}
          gl={{
            antialias: !capability.isSoftwareGl,
            alpha: true,
            powerPreference: "high-performance",
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.15,
          }}
          onCreated={({ gl }) => {
            gl.outputColorSpace = THREE.SRGBColorSpace;
            const handleLost = (e: Event) => {
              e.preventDefault();
              setContextLost(true);
            };
            gl.domElement.addEventListener("webglcontextlost", handleLost, false);
          }}
        >
          <DiscoveryOrbScene
            orbState={state}
            pointerRef={pointerRef}
            reducedMotion={reducedMotion}
          />
        </Canvas>
      </div>
    </OrbErrorBoundary>
  );
}
