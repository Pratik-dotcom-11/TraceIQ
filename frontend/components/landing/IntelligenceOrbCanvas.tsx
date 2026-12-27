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
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

/* -------------------------------------------------------------------------- */
/* Reusable Math Helpers (zero GC inside render loop)                          */
/* -------------------------------------------------------------------------- */
const _vecA = new THREE.Vector3();
const _vecB = new THREE.Vector3();
const _colorViolet = new THREE.Color("#8B5CF6");
const _colorIndigo = new THREE.Color("#6366F1");
const _colorCyan = new THREE.Color("#06B6D4");
const _colorLight = new THREE.Color("#E0E7FF");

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
/* Procedural Radial Glow Texture (zero external assets / 404s)                */
/* -------------------------------------------------------------------------- */
function createGlowSpriteTexture(): THREE.CanvasTexture {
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
    gradient.addColorStop(0.22, "rgba(196, 181, 253, 0.85)");
    gradient.addColorStop(0.55, "rgba(6, 182, 212, 0.28)");
    gradient.addColorStop(1, "rgba(8, 11, 20, 0)");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/* -------------------------------------------------------------------------- */
/* Custom GLSL Shaders — Inner Plasma Core & Outer Fresnel Atmosphere          */
/* -------------------------------------------------------------------------- */
const CORE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vPosition;
  varying vec3 vViewDir;

  uniform float uTime;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    float wave = sin(position.x * 3.4 + uTime * 0.9) * cos(position.y * 3.1 - uTime * 0.7) * 0.045;
    float pulse = sin(uTime * 1.15 + position.z * 2.5) * 0.025;
    vec3 displaced = position + normal * (wave + pulse);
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
  uniform vec3 uViolet;
  uniform vec3 uCyan;
  uniform vec3 uIndigo;

  void main() {
    float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 2.4);
    float swirl = 0.5 + 0.5 * sin(vPosition.y * 4.5 + uTime * 0.8 + sin(vPosition.x * 3.2 - uTime * 0.6));
    float energy = 0.5 + 0.5 * cos(vPosition.z * 3.8 - uTime * 0.95);

    vec3 baseCol = mix(uIndigo, uViolet, swirl);
    vec3 glowCol = mix(baseCol, uCyan, fresnel * 0.85 + energy * 0.25);

    float alpha = 0.34 + fresnel * 0.62;
    gl_FragColor = vec4(glowCol * (0.85 + fresnel * 1.35), alpha);
  }
`;

const HALO_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;

  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const HALO_FRAGMENT_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewDir;

  uniform vec3 uViolet;
  uniform vec3 uCyan;
  uniform float uTime;

  void main() {
    float intensity = pow(max(0.68 - dot(normalize(vNormal), normalize(vViewDir)), 0.0), 3.1);
    float shift = 0.5 + 0.5 * sin(uTime * 0.55);
    vec3 col = mix(uViolet, uCyan, shift * 0.65);
    gl_FragColor = vec4(col, intensity * 0.52);
  }
`;

/* -------------------------------------------------------------------------- */
/* Hardware GPU Bloom Pipeline (skipped automatically on software WebGL)       */
/* -------------------------------------------------------------------------- */
function BloomEffect({ enabled }: { enabled: boolean }) {
  const { gl, scene, camera, size } = useThree();
  const composerRef = useRef<EffectComposer | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const composer = new EffectComposer(gl);
    const renderPass = new RenderPass(scene, camera);
    composer.addPass(renderPass);

    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(1, Math.floor(size.width / 2)), Math.max(1, Math.floor(size.height / 2))),
      0.58,
      0.55,
      0.62,
    );
    composer.addPass(bloomPass);
    composerRef.current = composer;

    return () => {
      composer.dispose();
      composerRef.current = null;
    };
  }, [enabled, gl, scene, camera]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!enabled || !composerRef.current) return;
    composerRef.current.setSize(size.width, size.height);
  }, [enabled, size.width, size.height]);

  useFrame(() => {
    if (enabled && composerRef.current) {
      composerRef.current.render();
    }
  }, 1);

  return null;
}

/* -------------------------------------------------------------------------- */
/* Studio RoomEnvironment for crisp metallic orbital ring reflections          */
/* -------------------------------------------------------------------------- */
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

/* -------------------------------------------------------------------------- */
/* Composite Procedural 3D AI Intelligence Orb                                 */
/* -------------------------------------------------------------------------- */
function IntelligenceOrbScene({
  pointerRef,
  reducedMotion,
  isSoftwareGl,
}: {
  pointerRef: React.MutableRefObject<{ x: number; y: number }>;
  reducedMotion: boolean;
  isSoftwareGl: boolean;
}) {
  const rootRef = useRef<THREE.Group>(null);
  const latticeRef = useRef<THREE.LineSegments>(null);
  const ring1Ref = useRef<THREE.Group>(null);
  const ring2Ref = useRef<THREE.Group>(null);
  const ring3Ref = useRef<THREE.Group>(null);
  const nodesRef = useRef<THREE.Points>(null);
  const dustRef = useRef<THREE.Points>(null);
  const { camera } = useThree();

  const glowTexture = useMemo(() => createGlowSpriteTexture(), []);

  // 1. Custom shader materials (inner core + outer halo)
  const coreMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CORE_VERTEX_SHADER,
        fragmentShader: CORE_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uViolet: { value: _colorViolet.clone() },
          uIndigo: { value: _colorIndigo.clone() },
          uCyan: { value: _colorCyan.clone() },
        },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  const haloMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: HALO_VERTEX_SHADER,
        fragmentShader: HALO_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uViolet: { value: _colorViolet.clone() },
          uCyan: { value: _colorCyan.clone() },
        },
        transparent: true,
        depthWrite: false,
        side: THREE.BackSide,
        blending: THREE.AdditiveBlending,
      }),
    [],
  );

  // 2. Interconnected Fibonacci neural node sphere + edges
  const { nodeGeo, linkGeo, dustGeo, ringSatellites } = useMemo(() => {
    const NODE_COUNT = 96;
    const positions = new Float32Array(NODE_COUNT * 3);
    const colors = new Float32Array(NODE_COUNT * 3);
    const pts: THREE.Vector3[] = [];
    const goldenAngle = Math.PI * (3 - Math.sqrt(5));
    const baseRadius = 1.62;

    for (let i = 0; i < NODE_COUNT; i++) {
      const y = 1 - (i / (NODE_COUNT - 1)) * 2;
      const rSlice = Math.sqrt(1 - y * y);
      const theta = goldenAngle * i;
      const jitter = 0.92 + ((i * 37) % 19) * 0.011;
      const x = Math.cos(theta) * rSlice * baseRadius * jitter;
      const z = Math.sin(theta) * rSlice * baseRadius * jitter;
      const yy = y * baseRadius * jitter;

      positions[i * 3] = x;
      positions[i * 3 + 1] = yy;
      positions[i * 3 + 2] = z;
      pts.push(new THREE.Vector3(x, yy, z));

      const mixFactor = i / NODE_COUNT;
      const col = new THREE.Color().copy(_colorViolet).lerp(_colorCyan, mixFactor);
      if (i % 7 === 0) col.lerp(_colorLight, 0.55);
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }

    const nGeo = new THREE.BufferGeometry();
    nGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    nGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));

    // Build neural link segments connecting nearby nodes
    const linkPositions: number[] = [];
    const linkColors: number[] = [];
    const threshold = 0.95;

    for (let i = 0; i < pts.length; i++) {
      let connections = 0;
      for (let j = i + 1; j < pts.length && connections < 4; j++) {
        const dist = pts[i].distanceTo(pts[j]);
        if (dist < threshold) {
          linkPositions.push(pts[i].x, pts[i].y, pts[i].z, pts[j].x, pts[j].y, pts[j].z);
          const cA = new THREE.Color().copy(_colorViolet).lerp(_colorCyan, i / pts.length);
          const cB = new THREE.Color().copy(_colorViolet).lerp(_colorCyan, j / pts.length);
          linkColors.push(cA.r, cA.g, cA.b, cB.r, cB.g, cB.b);
          connections++;
        }
      }
    }

    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute("position", new THREE.Float32BufferAttribute(linkPositions, 3));
    lGeo.setAttribute("color", new THREE.Float32BufferAttribute(linkColors, 3));

    // Ambient floating data dust cloud
    const DUST_COUNT = 220;
    const dustPos = new Float32Array(DUST_COUNT * 3);
    const dustCol = new Float32Array(DUST_COUNT * 3);
    for (let i = 0; i < DUST_COUNT; i++) {
      const u = ((i * 73.13) % 100) / 100;
      const v = ((i * 29.71) % 100) / 100;
      const theta = 2 * Math.PI * u;
      const phi = Math.acos(2 * v - 1);
      const radius = 2.15 + ((i * 41) % 27) * 0.095;
      dustPos[i * 3] = radius * Math.sin(phi) * Math.cos(theta);
      dustPos[i * 3 + 1] = radius * Math.cos(phi);
      dustPos[i * 3 + 2] = radius * Math.sin(phi) * Math.sin(theta);

      const dc = i % 2 === 0 ? _colorViolet : _colorCyan;
      const mixed = new THREE.Color().copy(dc).lerp(_colorLight, 0.28);
      dustCol[i * 3] = mixed.r;
      dustCol[i * 3 + 1] = mixed.g;
      dustCol[i * 3 + 2] = mixed.b;
    }

    const dGeo = new THREE.BufferGeometry();
    dGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
    dGeo.setAttribute("color", new THREE.BufferAttribute(dustCol, 3));

    const satellites = [
      { ringRadius: 2.08, angle: 0.4, color: "#06B6D4" },
      { ringRadius: 2.08, angle: Math.PI + 0.4, color: "#8B5CF6" },
      { ringRadius: 2.38, angle: 1.5, color: "#C4B5FD" },
      { ringRadius: 2.68, angle: 2.9, color: "#22D3EE" },
    ];

    return { nodeGeo: nGeo, linkGeo: lGeo, dustGeo: dGeo, ringSatellites: satellites };
  }, []);

  // Geodesic wireframe core cage
  const wireGeo = useMemo(() => {
    const ico = new THREE.IcosahedronGeometry(1.18, 2);
    const edges = new THREE.EdgesGeometry(ico);
    ico.dispose();
    return edges;
  }, []);

  // Dispose procedural GPU resources cleanly on unmount
  useEffect(() => {
    return () => {
      glowTexture.dispose();
      coreMaterial.dispose();
      haloMaterial.dispose();
      nodeGeo.dispose();
      linkGeo.dispose();
      dustGeo.dispose();
      wireGeo.dispose();
    };
  }, [glowTexture, coreMaterial, haloMaterial, nodeGeo, linkGeo, dustGeo, wireGeo]);

  useFrame((state, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    const elapsed = state.clock.getElapsedTime();
    const speed = reducedMotion ? 0.12 : 1.0;

    coreMaterial.uniforms.uTime.value = elapsed * speed;
    haloMaterial.uniforms.uTime.value = elapsed * speed;

    // Smooth pointer-driven rotation on root orb group
    if (rootRef.current) {
      const targetRotY = pointerRef.current.x * 0.42 + elapsed * 0.14 * speed;
      const targetRotX = -pointerRef.current.y * 0.28 + Math.sin(elapsed * 0.35 * speed) * 0.08;
      rootRef.current.rotation.y = THREE.MathUtils.damp(
        rootRef.current.rotation.y,
        targetRotY,
        3.2,
        delta,
      );
      rootRef.current.rotation.x = THREE.MathUtils.damp(
        rootRef.current.rotation.x,
        targetRotX,
        3.2,
        delta,
      );
      rootRef.current.position.y = Math.sin(elapsed * 0.7 * speed) * 0.09;
    }

    // Counter-rotating geodesic lattice
    if (latticeRef.current) {
      latticeRef.current.rotation.y -= delta * 0.18 * speed;
      latticeRef.current.rotation.z += delta * 0.09 * speed;
    }

    // Orbital ring choreography
    if (ring1Ref.current) {
      ring1Ref.current.rotation.z += delta * 0.28 * speed;
    }
    if (ring2Ref.current) {
      ring2Ref.current.rotation.z -= delta * 0.21 * speed;
    }
    if (ring3Ref.current) {
      ring3Ref.current.rotation.z += delta * 0.14 * speed;
    }

    // Gentle drift of outer nodes & data dust
    if (nodesRef.current) {
      nodesRef.current.rotation.y += delta * 0.08 * speed;
    }
    if (dustRef.current) {
      dustRef.current.rotation.y -= delta * 0.04 * speed;
      dustRef.current.rotation.x += delta * 0.015 * speed;
    }

    // Subtle interactive camera parallax
    _vecA.set(pointerRef.current.x * 0.55, pointerRef.current.y * 0.38, 6.4);
    camera.position.x = THREE.MathUtils.damp(camera.position.x, _vecA.x, 2.4, delta);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, _vecA.y, 2.4, delta);
    _vecB.set(0, 0, 0);
    camera.lookAt(_vecB);
  });

  return (
    <>
      <StudioEnvironment />
      <fogExp2 attach="fog" args={["#080B14", 0.065]} />

      {/* Three-point Violet + Cyan Lighting Rig */}
      <hemisphereLight args={["#C4B5FD", "#0A0F1A", 0.65]} />
      <directionalLight position={[5, 4, 5]} intensity={2.1} color="#A78BFA" />
      <directionalLight position={[-5, -2, 3]} intensity={1.8} color="#22D3EE" />
      <pointLight position={[0, 0, 0]} intensity={2.6} distance={7} color="#8B5CF6" />

      <group ref={rootRef} scale={1.0}>
        {/* 1. Inner pulsing plasma core */}
        <mesh material={coreMaterial}>
          <icosahedronGeometry args={[0.92, 4]} />
        </mesh>

        {/* 2. Solid metallic core nucleus anchor */}
        <mesh>
          <sphereGeometry args={[0.42, 32, 32]} />
          <meshPhysicalMaterial
            color="#0D1220"
            emissive="#6366F1"
            emissiveIntensity={0.85}
            metalness={0.92}
            roughness={0.18}
            clearcoat={1}
          />
        </mesh>

        {/* 3. Counter-rotating geodesic wireframe cage */}
        <lineSegments ref={latticeRef} geometry={wireGeo}>
          <lineBasicMaterial color="#A78BFA" transparent opacity={0.34} />
        </lineSegments>

        {/* 4. Interconnected neural nodes + link edges */}
        <points ref={nodesRef} geometry={nodeGeo}>
          <pointsMaterial
            size={0.12}
            map={glowTexture}
            vertexColors
            transparent
            opacity={0.95}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            sizeAttenuation
          />
        </points>
        <lineSegments geometry={linkGeo}>
          <lineBasicMaterial
            vertexColors
            transparent
            opacity={0.32}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </lineSegments>

        {/* 5. Orbital Ring 1 — Cyan precision torus + orbiting satellites */}
        <group ref={ring1Ref} rotation={[Math.PI / 2.65, 0.35, 0]}>
          <mesh>
            <torusGeometry args={[2.08, 0.014, 16, 128]} />
            <meshPhysicalMaterial
              color="#06B6D4"
              emissive="#06B6D4"
              emissiveIntensity={0.9}
              metalness={0.88}
              roughness={0.18}
            />
          </mesh>
          {ringSatellites.slice(0, 2).map((sat, idx) => (
            <mesh
              key={idx}
              position={[Math.cos(sat.angle) * sat.ringRadius, Math.sin(sat.angle) * sat.ringRadius, 0]}
            >
              <sphereGeometry args={[0.055, 16, 16]} />
              <meshBasicMaterial color={sat.color} />
            </mesh>
          ))}
        </group>

        {/* 6. Orbital Ring 2 — Violet inclined torus */}
        <group ref={ring2Ref} rotation={[Math.PI / 3.2, -0.82, 0.5]}>
          <mesh>
            <torusGeometry args={[2.38, 0.012, 16, 128]} />
            <meshPhysicalMaterial
              color="#8B5CF6"
              emissive="#8B5CF6"
              emissiveIntensity={0.95}
              metalness={0.9}
              roughness={0.2}
            />
          </mesh>
          <mesh position={[Math.cos(1.5) * 2.38, Math.sin(1.5) * 2.38, 0]}>
            <sphereGeometry args={[0.052, 16, 16]} />
            <meshBasicMaterial color="#C4B5FD" />
          </mesh>
        </group>

        {/* 7. Orbital Ring 3 — Outer delicate halo ring */}
        <group ref={ring3Ref} rotation={[-Math.PI / 2.2, 0.2, 0.9]}>
          <mesh>
            <torusGeometry args={[2.68, 0.008, 12, 128]} />
            <meshStandardMaterial
              color="#94A3B8"
              emissive="#06B6D4"
              emissiveIntensity={0.38}
              metalness={0.85}
              roughness={0.35}
              transparent
              opacity={0.58}
            />
          </mesh>
          <mesh position={[Math.cos(2.9) * 2.68, Math.sin(2.9) * 2.68, 0]}>
            <sphereGeometry args={[0.045, 16, 16]} />
            <meshBasicMaterial color="#22D3EE" />
          </mesh>
        </group>

        {/* 8. Outer Fresnel Volumetric Halo Shell */}
        <mesh material={haloMaterial} scale={1.18}>
          <sphereGeometry args={[1.65, 48, 48]} />
        </mesh>

        {/* 9. Floating Ambient Data Particle Field */}
        <points ref={dustRef} geometry={dustGeo}>
          <pointsMaterial
            size={0.055}
            map={glowTexture}
            vertexColors
            transparent
            opacity={0.68}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
            sizeAttenuation
          />
        </points>

        {/* Soft volumetric center corona sprite */}
        <sprite scale={[5.6, 5.6, 1]}>
          <spriteMaterial
            map={glowTexture}
            color="#8B5CF6"
            transparent
            opacity={0.22}
            depthWrite={false}
            blending={THREE.AdditiveBlending}
          />
        </sprite>
      </group>

      {/* Hardware-GPU selective bloom pass */}
      <BloomEffect enabled={!isSoftwareGl} />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Graceful Static / SVG Fallback for non-WebGL or Context-Lost devices        */
/* -------------------------------------------------------------------------- */
function OrbFallback() {
  return (
    <div
      aria-label="TraceIQ AI intelligence orb visual"
      className="relative flex h-full w-full items-center justify-center"
    >
      <div
        aria-hidden="true"
        className="absolute h-72 w-72 rounded-full bg-[radial-gradient(circle,rgba(139,92,246,0.38)_0%,rgba(6,182,212,0.18)_48%,transparent_72%)] blur-2xl"
      />
      <svg
        viewBox="0 0 360 360"
        className="relative h-[88%] max-h-[420px] w-[88%] max-w-[420px]"
        fill="none"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id="fallbackCore" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#E0E7FF" stopOpacity="0.9" />
            <stop offset="35%" stopColor="#8B5CF6" stopOpacity="0.65" />
            <stop offset="72%" stopColor="#06B6D4" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#080B14" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="fallbackRing" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#8B5CF6" />
            <stop offset="100%" stopColor="#06B6D4" />
          </linearGradient>
        </defs>
        <circle cx="180" cy="180" r="96" fill="url(#fallbackCore)" />
        <ellipse
          cx="180"
          cy="180"
          rx="132"
          ry="44"
          transform="rotate(-24 180 180)"
          stroke="url(#fallbackRing)"
          strokeWidth="1.5"
          strokeOpacity="0.8"
        />
        <ellipse
          cx="180"
          cy="180"
          rx="148"
          ry="52"
          transform="rotate(32 180 180)"
          stroke="#8B5CF6"
          strokeWidth="1.2"
          strokeOpacity="0.55"
        />
        <ellipse
          cx="180"
          cy="180"
          rx="162"
          ry="64"
          transform="rotate(-8 180 180)"
          stroke="#06B6D4"
          strokeWidth="1"
          strokeDasharray="4 6"
          strokeOpacity="0.45"
        />
        {[
          [110, 128],
          [246, 118],
          [268, 206],
          [124, 240],
          [180, 96],
          [188, 266],
          [94, 182],
          [272, 160],
        ].map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r={idx % 2 === 0 ? 3.5 : 2.5}
            fill={idx % 2 === 0 ? "#06B6D4" : "#C4B5FD"}
          />
        ))}
      </svg>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* React Error Boundary so WebGL errors never break the landing page           */
/* -------------------------------------------------------------------------- */
class OrbErrorBoundary extends Component<
  { children: ReactNode; fallback: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Gracefully degrade to static orbital visual
  }

  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

/* -------------------------------------------------------------------------- */
/* Public Export — Isolated Mount Wrapper                                      */
/* -------------------------------------------------------------------------- */
export function IntelligenceOrbCanvas() {
  const [capability, setCapability] = useState<GlCapability | null>(null);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const pointerRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    setCapability(detectWebGlCapability());
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReducedMotion(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener("change", onChange);

    const onPointerMove = (event: PointerEvent) => {
      const nx = (event.clientX / Math.max(window.innerWidth, 1)) * 2 - 1;
      const ny = -(event.clientY / Math.max(window.innerHeight, 1)) * 2 + 1;
      pointerRef.current.x = Math.max(-1, Math.min(1, nx));
      pointerRef.current.y = Math.max(-1, Math.min(1, ny));
    };

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    return () => {
      mq.removeEventListener("change", onChange);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  if (!capability || !capability.supported || contextLost) {
    return <OrbFallback />;
  }

  return (
    <OrbErrorBoundary fallback={<OrbFallback />}>
      <div className="relative h-full w-full" aria-label="Interactive 3D AI intelligence orb">
        <Canvas
          camera={{ position: [0, 0, 6.4], fov: 44, near: 0.1, far: 40 }}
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
          <IntelligenceOrbScene
            pointerRef={pointerRef}
            reducedMotion={reducedMotion}
            isSoftwareGl={capability.isSoftwareGl}
          />
        </Canvas>
      </div>
    </OrbErrorBoundary>
  );
}
